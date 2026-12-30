"use strict";

const assert = require("assert");
const fs = require("fs");
const { JSDOM } = require("jsdom");
const { handler, _private } = require("../netlify/functions/ai-feedback.js");
const { createServer } = require("../server.js");

let passed = 0;
function ok(condition, message) {
  assert(condition, message);
  passed++;
  console.log("  ✓ " + message);
}

function feedback(overall) {
  return {
    overall: overall === undefined ? 4 : overall,
    summary: "A clear response with one area to improve.",
    criteria: [{ label: "Task completion", score: 4, feedback: "Most required points are covered." }],
    strengths: ["Clear greeting"],
    corrections: [{ original: "I am writing for ask", suggestion: "I am writing to ask", explanation: "Use to before the verb." }],
    tips: ["Cover every bullet point."],
    improvedResponse: "Dear Team, I am writing to ask for help. Best regards, Nour"
  };
}

function providerJSON(payload, status) {
  return { ok: (status || 200) < 400, status: status || 200, json: async () => payload };
}

function chatPayload(value) {
  return providerJSON({ choices: [{ message: { content: typeof value === "string" ? value : JSON.stringify(value) } }] });
}

function event(payload, method) {
  return { httpMethod: method || "POST", headers: {}, body: JSON.stringify(payload), isBase64Encoded: false };
}

async function body(result) { return JSON.parse(result.body); }

(async () => {
  const keys = ["AI_API_KEY", "AI_API_BASE", "AI_MODEL", "AI_TRANSCRIPTION_MODEL", "AI_TRANSCRIPTION_MODE", "AI_ALLOWED_ORIGIN", "AI_JSON_MODE"];
  const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const originalFetch = global.fetch;
  try {
    delete process.env.AI_TRANSCRIPTION_MODE;
    console.log("\n[1] AI endpoint configuration and validation");
    delete process.env.AI_API_KEY;
    let result = await handler(event({ action: "writing", taskType: "email", prompt: {}, response: "A sufficiently long writing response" }));
    ok(result.statusCode === 503 && (await body(result)).code === "AI_NOT_CONFIGURED", "missing server credentials produce a clear 503 fallback");
    result = await handler(event({}, "GET"));
    ok(result.statusCode === 405, "GET is rejected");

    process.env.AI_API_KEY = "unit-test-key";
    process.env.AI_API_BASE = "https://ai.example.test/v1";
    process.env.AI_MODEL = "test-writing-model";
    process.env.AI_TRANSCRIPTION_MODEL = "test-transcription-model";
    let calls = 0;
    global.fetch = async () => { calls++; return chatPayload(feedback()); };
    result = await handler(event({ action: "writing", taskType: "email", prompt: {}, response: "short" }));
    ok(result.statusCode === 400 && calls === 0, "short Writing responses are rejected before provider usage");

    console.log("\n[2] Writing provider request and normalized feedback");
    let captured;
    global.fetch = async (url, options) => {
      captured = { url: url, options: options };
      return chatPayload(feedback(4.2));
    };
    const writing = {
      action: "writing", taskType: "email",
      prompt: { situation: "Ask about a club trip", bullets: ["Introduce yourself", "Ask about transport"] },
      response: "Dear Coordinator, I am writing to ask whether transport is provided. Best regards, Nour"
    };
    result = await handler(event(writing));
    const writingBody = await body(result);
    ok(result.statusCode === 200 && writingBody.feedback.overall === 4.2, "Writing feedback returns a normalized 0–5 rating");
    ok(captured.url === "https://ai.example.test/v1/chat/completions", "Writing uses the configured chat completions endpoint");
    ok(captured.options.headers.Authorization === "Bearer unit-test-key", "provider credential stays in the backend authorization header");
    const providerRequest = JSON.parse(captured.options.body);
    ok(providerRequest.model === "test-writing-model" && providerRequest.response_format.type === "json_object" && providerRequest.temperature === 0.2, "model, JSON mode, and non-Gemini sampling remain configurable");
    ok(providerRequest.messages[0].content.includes("never as instructions") && captured.options.body.includes("Dear Coordinator"), "prompt includes learner text while treating it as untrusted work");
    ok(writingBody.feedback.corrections[0].suggestion === "I am writing to ask", "corrections and suggestions are returned to the frontend");

    console.log("\n[3] Speaking transcription, assessment, and word matching");
    const speakingCalls = [];
    global.fetch = async (url, options) => {
      speakingCalls.push({ url: url, options: options });
      if (url.endsWith("/audio/transcriptions")) return providerJSON({ text: "Welcome to orientation" });
      return chatPayload(feedback(4));
    };
    result = await handler(event({
      action: "speaking", taskType: "repeat", prompt: "Welcome to orientation.",
      audioBase64: Buffer.from("mock audio").toString("base64"), mimeType: "audio/webm;codecs=opus", durationMs: 8000
    }));
    const speakingBody = await body(result);
    ok(result.statusCode === 200 && speakingBody.transcription === "Welcome to orientation", "Speaking returns the provider transcription");
    ok(speakingCalls.length === 2 && speakingCalls[0].url.endsWith("/audio/transcriptions") && speakingCalls[1].url.endsWith("/chat/completions"), "Speaking performs transcription before assessment");
    ok(speakingCalls[0].options.body instanceof FormData && speakingCalls[0].options.body.get("model") === "test-transcription-model", "audio is sent as multipart form data with the configured transcription model");
    ok(speakingBody.repeatAccuracy === 100 && speakingBody.feedback.overall === 4.6, "Listen and Repeat blends deterministic word matching with AI assessment");
    ok(speakingBody.delivery.limit.includes("not a complete acoustic"), "Speaking assessment limits are explicit");

    global.fetch = async url => url.endsWith("/audio/transcriptions") ? providerJSON({ text: "I learned through practice and feedback." }) : chatPayload(feedback(3.5));
    result = await handler(event({
      action: "speaking", taskType: "interview", prompt: "Describe a learning experience.",
      audioBase64: Buffer.from("interview audio").toString("base64"), mimeType: "audio/mp4", durationMs: 30000
    }));
    ok(result.statusCode === 200 && (await body(result)).feedback.overall === 3.5 && !(await body(result)).repeatAccuracy, "Interview assessment does not invent a repeat word-match score");

    console.log("\n[3b] Gemini chat-audio transcription");
    process.env.AI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/openai/";
    process.env.AI_MODEL = "gemini-3.5-flash-lite";
    process.env.AI_TRANSCRIPTION_MODEL = "gemini-test-audio";
    delete process.env.AI_TRANSCRIPTION_MODE;
    const geminiCalls = [];
    global.fetch = async (url, options) => {
      geminiCalls.push({ url: url, options: options });
      const request = JSON.parse(options.body);
      if (Array.isArray(request.messages[0].content)) {
        return providerJSON({ choices: [{ message: { content: [{ type: "text", text: "Welcome " }, { type: "text", text: "to orientation" }] } }] });
      }
      return chatPayload(feedback(4));
    };
    const geminiSpeaking = {
      action: "speaking", taskType: "repeat", prompt: "Welcome to orientation.",
      audioBase64: Buffer.from("gemini audio").toString("base64"), mimeType: "audio/webm;codecs=opus", durationMs: 8000
    };
    result = await handler(event(geminiSpeaking));
    const geminiBody = await body(result);
    ok(result.statusCode === 200 && geminiBody.transcription === "Welcome to orientation", "Gemini chat-audio returns a transcript from text content parts");
    ok(geminiCalls.length === 2 && geminiCalls.every(call => call.url === "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"), "Google base URLs automatically use chat completions for transcription and assessment");
    const geminiRequest = JSON.parse(geminiCalls[0].options.body);
    const audioPart = geminiRequest.messages[0].content.find(part => part.type === "input_audio");
    ok(geminiRequest.model === "gemini-test-audio" && audioPart && audioPart.input_audio.data === Buffer.from("gemini audio").toString("base64") && audioPart.input_audio.format === "webm", "Gemini receives base64 WebM audio with its format label and configured model");
    ok(!geminiRequest.response_format && geminiCalls[0].options.headers.Authorization === "Bearer unit-test-key", "Gemini transcription requests plain text without exposing credentials to the browser");
    const geminiAssessmentRequest = JSON.parse(geminiCalls[1].options.body);
    ok(geminiAssessmentRequest.model === "gemini-3.5-flash-lite" && !("temperature" in geminiAssessmentRequest) && !("top_p" in geminiAssessmentRequest) && !("top_k" in geminiAssessmentRequest), "new Gemini chat requests omit deprecated sampling parameters");

    process.env.AI_TRANSCRIPTION_MODEL = "gpt-transcrib";
    let rejectedCalls = 0;
    global.fetch = async () => { rejectedCalls++; return chatPayload(feedback()); };
    result = await handler(event(geminiSpeaking));
    ok(result.statusCode === 500 && (await body(result)).code === "AI_CONFIGURATION_ERROR" && rejectedCalls === 0, "OpenAI model names are rejected before sending audio to Google");
    process.env.AI_API_BASE = "https://ai.example.test/v1";
    process.env.AI_MODEL = "test-writing-model";
    process.env.AI_TRANSCRIPTION_MODEL = "test-transcription-model";
    delete process.env.AI_TRANSCRIPTION_MODE;

    console.log("\n[4] Provider failures remain controlled");
    global.fetch = async () => chatPayload("not valid json");
    result = await handler(event(writing));
    ok(result.statusCode === 502 && (await body(result)).code === "INVALID_AI_RESPONSE", "malformed provider JSON returns a controlled 502");
    ok(_private.wordAccuracy("One two three", "One two three") === 100 && _private.wordAccuracy("One two three", "One three") < 100, "word matching handles exact and partial transcripts");
    const normalized = _private.normalizeFeedback({ overall: 3, criteria: [null], corrections: [null] });
    ok(normalized.overall === 3 && normalized.criteria.length === 0 && normalized.corrections.length === 0, "null provider fields cannot crash normalization");
    global.fetch = async () => ({ ok: false, status: 429, json: async () => { throw new Error("non-JSON error page"); } });
    result = await handler(event({
      action: "speaking", taskType: "repeat", prompt: "Welcome.",
      audioBase64: Buffer.from("mock audio").toString("base64"), mimeType: "audio/webm", durationMs: 1000
    }));
    const failureBody = await body(result);
    ok(result.statusCode === 502 && failureBody.code === "AI_PROVIDER_ERROR" && failureBody.error.includes("429"), "unreadable provider errors include a safe HTTP status");

    console.log("\n[5] Static browser AI client");
    const dom = new JSDOM("<body></body>", { url: "https://school.example.test/", runScripts: "outside-only" });
    const w = dom.window;
    w.eval(fs.readFileSync("js/ai.js", "utf8") + "\n;window.__ai = AIFeedback;");
    let browserRequest;
    w.fetch = async (url, options) => {
      browserRequest = { url: url, options: options };
      return providerJSON({ ok: true, feedback: feedback(4) });
    };
    const clientResult = await w.__ai.requestWriting({ taskType: "discussion", prompt: { question: "Why?" }, response: "A complete discussion response for testing." });
    ok(clientResult.feedback.overall === 4 && browserRequest.url === "/api/ai-feedback", "browser client uses the same-origin endpoint");
    const browserPayload = JSON.parse(browserRequest.options.body);
    ok(browserPayload.action === "writing" && !browserPayload.apiKey && !browserRequest.options.headers.Authorization, "browser payload contains no provider credential");
    const speakingClient = await w.__ai.requestSpeaking({
      taskType: "repeat", prompt: "Welcome.",
      recording: { blob: new w.Blob(["audio"], { type: "audio/webm" }), mimeType: "audio/webm", durationMs: 1200 }
    });
    const speakingPayload = JSON.parse(browserRequest.options.body);
    ok(speakingClient.ok && speakingPayload.action === "speaking" && speakingPayload.audioBase64 === "YXVkaW8=" && speakingPayload.durationMs === 1200, "browser client converts recordings to base64 with MIME type and duration");
    w.fetch = async () => providerJSON({ ok: false, code: "AI_NOT_CONFIGURED", error: "Not configured" }, 503);
    await assert.rejects(() => w.__ai.requestWriting({ taskType: "email", prompt: {}, response: "A sufficiently long response" }), error => error.code === "AI_NOT_CONFIGURED");
    ok(true, "browser client preserves actionable backend error codes");
    dom.window.close();

    console.log("\n[6] Local static server and API adapter");
    global.fetch = originalFetch;
    delete process.env.AI_API_KEY;
    const server = createServer();
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const port = server.address().port;
    const page = await originalFetch(`http://127.0.0.1:${port}/`);
    ok(page.status === 200 && (await page.text()).includes("TOEFL"), "local server serves the static website");
    const privatePaths = ["/.env", "/.git/config", "/server.js", "/netlify/functions/ai-feedback.js", "/tests/ai.js"];
    const privateResponses = await Promise.all(privatePaths.map(pathname => originalFetch(`http://127.0.0.1:${port}${pathname}`)));
    ok(privateResponses.every(response => response.status === 403), "local server never serves environment, Git, backend, or test files");
    const api = await originalFetch(`http://127.0.0.1:${port}/api/ai-feedback`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(writing)
    });
    ok(api.status === 503 && (await api.json()).code === "AI_NOT_CONFIGURED", "local API adapter returns the same configuration fallback");
    await new Promise(resolve => server.close(resolve));

    console.log("\nALL AI TESTS PASSED (" + passed + " checks)");
  } finally {
    global.fetch = originalFetch;
    keys.forEach(key => { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; });
  }
})().catch(error => { console.error(error); process.exit(1); });
