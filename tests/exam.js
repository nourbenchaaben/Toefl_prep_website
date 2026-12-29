/* End-to-end tests for placement, unlock rules, adaptive final mock, and results. */
const { JSDOM, VirtualConsole } = require("jsdom");
const fs = require("fs");
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let failures = 0;

function ok(condition, message) {
  if (condition) console.log("  ✓ " + message);
  else { failures++; console.log("  ✗ FAIL: " + message); }
}

const lessonIds = [
  "read-words", "read-daily", "read-academic",
  "listen-choose", "listen-conversation", "listen-announcement", "listen-talk",
  "build-sentence", "write-email", "write-discussion",
  "speak-repeat", "speak-interview"
];

function skillForLesson(id) {
  if (id.startsWith("read-")) return "reading";
  if (id.startsWith("listen-")) return "listening";
  if (id.startsWith("build-") || id.startsWith("write-")) return "writing";
  return "speaking";
}

function seedState(unlocked) {
  const done = {};
  if (unlocked) lessonIds.forEach(id => { done[id] = { stars: 2, bestScore: 80, lastScore: 80, attempts: 1, skill: skillForLesson(id) }; });
  const baseline = { reading: 50, listening: 50, writing: 50, speaking: 50 };
  return {
    version: 3,
    done: done,
    placement: unlocked ? {
      completed: true, completedAt: "2026-12-26T00:00:00.000Z", attempts: 1,
      scores: baseline, overall: 50, level: "Developing"
    } : { completed: false, completedAt: null, attempts: 0, scores: null, overall: null, level: null },
    practice: { attempts: [] },
    mocks: { attempts: unlocked ? [{ mode: "mock", date: "2026-12-26T01:00:00.000Z", scores: baseline, overall: 50, level: "Developing", corrections: [] }] : [] },
    finalMock: { attempts: [] },
    corrections: []
  };
}

async function openExam(mode, unlocked, extraQuery, options) {
  const virtualConsole = new VirtualConsole(); // jsdom intentionally has no media playback.
  const dom = await JSDOM.fromFile("/home/user/Toefl_prep_website/exam.html", {
    url: "http://localhost:8000/exam.html?mode=" + mode + (extraQuery || ""),
    resources: "usable",
    runScripts: "dangerously",
    pretendToBeVisual: true,
    virtualConsole: virtualConsole,
    beforeParse(window) {
      window.localStorage.setItem("toefl_trainer_v1", JSON.stringify(seedState(unlocked)));
      if (options && options.checkpoint) window.localStorage.setItem(options.checkpointKey, options.checkpoint);
      window.__confirmMessages = [];
      window.confirm = message => { window.__confirmMessages.push(message); return !(options && options.cancelConfirm); };
      window.alert = message => { window.__lastAlert = message; };
      // jsdom has no media pipeline. Explicitly exercise the app's failure fallback.
      window.HTMLMediaElement.prototype.play = function () { return Promise.reject(new Error("Audio unavailable in jsdom")); };
      window.HTMLMediaElement.prototype.pause = function () {};
    }
  });
  await sleep(650);
  if (options && options.mockAI) {
    dom.window.__aiCalls = { writing: [], speaking: [] };
    const feedback = () => ({
      overall: 4,
      summary: "Mock AI summary",
      criteria: [{ label: "Task completion", score: 4, feedback: "Mock criterion feedback" }],
      strengths: ["Mock strength"],
      corrections: [{ original: "Mock original", suggestion: "Mock suggestion", explanation: "Mock explanation" }],
      tips: ["Mock improvement tip"],
      improvedResponse: "Mock improved response"
    });
    dom.window.AIFeedback.requestWriting = async input => {
      dom.window.__aiCalls.writing.push(input);
      return { ok: true, feedback: feedback() };
    };
    dom.window.AIFeedback.requestSpeaking = async input => {
      dom.window.__aiCalls.speaking.push(input);
      return {
        ok: true, transcription: "Mock transcription", feedback: feedback(),
        repeatAccuracy: input.taskType === "repeat" ? 80 : undefined,
        delivery: { durationSeconds: 1.2, limit: "This is not a complete acoustic or pronunciation analysis." }
      };
    };
  }
  if (options && options.mockRecording) {
    dom.window.AudioKit.startRecording = async () => ({
      stop: async () => ({
        url: "blob:mock-recording",
        blob: new dom.window.Blob(["mock audio"], { type: "audio/webm" }),
        mimeType: "audio/webm",
        durationMs: 1200
      })
    });
  }
  if (options && options.recordingError) {
    dom.window.AudioKit.startRecording = async () => { throw new Error("denied"); };
  }
  return dom;
}

async function tap(w, target) {
  const node = typeof target === "string" ? w.document.querySelector(target) : target;
  if (!node) throw new Error("Missing element to tap: " + target);
  node.dispatchEvent(new w.Event("click", { bubbles: true }));
  await sleep(35);
}

async function beginExam(w) {
  await tap(w, "#exam-start");
  await tap(w, "#exam-next");
}

async function nextWithFeedback(w) {
  await tap(w, "#exam-next");
  const feedback = w.document.querySelector(".practice-feedback .primary-button");
  if (feedback) await tap(w, feedback);
}

function readCheckpoint(w) {
  const prefix = "toefl_attempt_checkpoint_v1:";
  const checkpoints = [];
  for (let index = 0; index < w.localStorage.length; index++) {
    const key = w.localStorage.key(index);
    if (!key || !key.startsWith(prefix)) continue;
    const raw = w.localStorage.getItem(key);
    try { checkpoints.push({ key: key, raw: raw, checkpoint: JSON.parse(raw) }); } catch (e) {}
  }
  checkpoints.sort((a, b) => String(b.checkpoint.savedAt).localeCompare(String(a.checkpoint.savedAt)));
  return checkpoints[0] || null;
}

async function playPerfectExam(dom, mode, practice, options) {
  const w = dom.window;
  const doc = w.document;
  const click = async node => {
    if (!node) throw new Error("Missing element to click");
    node.dispatchEvent(new w.Event("click", { bubbles: true }));
    await sleep(25);
  };
  const next = async () => {
    const button = doc.querySelector("#exam-next");
    if (!button || button.disabled) throw new Error("Continue disabled: " + doc.querySelector("#exam-stage").textContent.replace(/\s+/g, " ").slice(0, 180));
    await click(button);
    const feedbackContinue = doc.querySelector(".practice-feedback .primary-button");
    if (feedbackContinue) await click(feedbackContinue);
  };

  const exam = mode === "practice" ? w.buildPracticeExam(practice.skill, practice.lesson) : w.EXAM_CONTENT[mode];
  const tasks = [];
  exam.sections.forEach(section => section.modules.forEach(module => {
    tasks.push(...module.tasks);
    if (module.variantTasks) Object.values(module.variantTasks).forEach(variant => tasks.push(...variant));
  }));
  const questions = new Map();
  const chooseItems = [];
  const buildItems = new Map();
  tasks.forEach(task => {
    (task.questions || []).forEach(question => questions.set(question.q, question));
    if (task.type === "listen-choose") chooseItems.push(...task.items);
    if (task.type === "build-sentence") task.items.forEach(item => buildItems.set(item.prompt, item));
  });

  await click(doc.querySelector("#exam-start"));
  let seen = "";
  for (let step = 0; step < 240; step++) {
    if (doc.querySelector(".exam-results")) {
      return { seen: seen, saved: JSON.parse(w.localStorage.getItem("toefl_trainer_v1")), doc: doc };
    }
    seen += " " + doc.querySelector("#exam-stage").textContent.replace(/\s+/g, " ");

    if (options && options.ai) {
      const available = [...doc.querySelectorAll(".ai-feedback-panel button")].filter(button => !button.disabled && !button.textContent.includes("received"));
      const buttons = options.partialAI ? available.slice(0, 1) : available;
      if (buttons.length) {
        for (const button of buttons) {
          await click(button);
          await sleep(10);
        }
        seen += " " + doc.querySelector("#exam-stage").textContent.replace(/\s+/g, " ");
        if (options.partialAI) w.__partialAIBlocked = doc.querySelector("#exam-next").disabled;
        if (!options.aiFails && !options.partialAI) {
          await next();
          continue;
        }
      }
    }

    const wordInputs = [...doc.querySelectorAll(".exam-letter-input")];
    if (wordInputs.length) {
      wordInputs.forEach(input => { input.value = input.parentElement.dataset.answer; });
      await next();
      continue;
    }

    const questionText = doc.querySelector(".exam-question") ? doc.querySelector(".exam-question").textContent.trim() : "";
    const question = questions.get(questionText);
    const sentence = doc.querySelector(".exam-sentence");
    if (sentence && question) {
      await click(doc.querySelector(`.exam-sentence[data-index="${question.answer}"]`));
      await next();
      continue;
    }

    const audio = doc.querySelector(".exam-audio-button");
    if (audio && !audio.disabled) { await click(audio); await sleep(80); }

    const radios = [...doc.querySelectorAll(".exam-option input")];
    if (radios.length) {
      let answerIndex = question ? question.answer : null;
      if (answerIndex === null || answerIndex === undefined) {
        const optionTexts = [...doc.querySelectorAll(".exam-option span")].map(node => node.textContent);
        const item = chooseItems.find(candidate => candidate.options.length === optionTexts.length && candidate.options.every((option, index) => option === optionTexts[index]));
        if (!item) throw new Error("Could not identify listening choices: " + optionTexts.join(" | "));
        answerIndex = item.answer;
      }
      radios[answerIndex].checked = true;
      radios[answerIndex].dispatchEvent(new w.Event("change", { bubbles: true }));
      await sleep(15);
      await next();
      continue;
    }

    const buildPrompt = doc.querySelector(".exam-build-bubble");
    if (buildPrompt) {
      const item = buildItems.get(buildPrompt.textContent.trim());
      if (!item) throw new Error("Could not identify sentence item: " + buildPrompt.textContent);
      for (const token of item.answer) {
        const bankToken = [...doc.querySelectorAll(".exam-token-bank .exam-token")].find(node => node.textContent === token);
        if (!bankToken) throw new Error("Missing token " + token);
        await click(bankToken);
      }
      await next();
      continue;
    }

    const textarea = doc.querySelector(".exam-write-box");
    if (textarea) {
      const discussion = doc.querySelector(".exam-title").textContent.includes("Discussion");
      textarea.value = discussion ? Array.from({ length: 110 }, (_, index) => "word" + index).join(" ") : "Dear team, this is a complete practice email with a clear request and all required details. Best regards, Nour";
      textarea.dispatchEvent(new w.Event("input", { bubbles: true }));
      await next();
      continue;
    }

    if (options && options.recordingError) {
      const record = doc.querySelector(".exam-record-button:not(.hidden)");
      if (record) {
        await click(record);
        await sleep(10);
        seen += " " + doc.querySelector("#exam-stage").textContent.replace(/\s+/g, " ");
      }
    } else if (options && options.mockRecording) {
      const record = doc.querySelector(".exam-record-button:not(.hidden)");
      if (record) {
        await click(record);
        await sleep(10);
        const stop = doc.querySelector(".exam-stop-button:not(.hidden)");
        if (!stop) throw new Error("Stop recording button did not appear");
        await click(stop);
        await sleep(10);
      }
    } else {
      const skip = doc.querySelector(".exam-speaking-actions .exam-secondary:not(.hidden)");
      if (skip) await click(skip);
    }
    const rateButtons = [...doc.querySelectorAll(".exam-rate-button")];
    if (rateButtons.length) {
      await click(rateButtons[rateButtons.length - 1]); // Perfect repetition.
      await next();
      continue;
    }
    const selects = [...doc.querySelectorAll(".exam-self-item select")];
    if (selects.length) {
      selects.forEach(select => { select.value = "5"; select.dispatchEvent(new w.Event("change", { bubbles: true })); });
      await sleep(15);
      await next();
      continue;
    }
    await next();
  }
  throw new Error("Exam did not finish within 240 steps");
}

(async () => {
  console.log("\n[1] Store readiness, separate attempts, and best-score retention");
  {
    const dom = new JSDOM("<body></body>", { url: "http://localhost:8000/", runScripts: "outside-only" });
    const w = dom.window;
    w.eval(fs.readFileSync("js/content.js", "utf8") + "\n;window.__data = { CONTENT, SKILL_ORDER };");
    w.eval(fs.readFileSync("js/store.js", "utf8") + "\n;window.__store = Store;");
    const store = w.__store;
    const scores = { reading: 50, listening: 50, writing: 50, speaking: 50 };
    const recordLesson = (id, score) => {
      const skill = skillForLesson(id);
      store.recordPracticeResult(skill, id, { scores: { [skill]: score }, overall: score, level: "Intermediate", corrections: [] });
    };
    ok(!store.readiness().finalUnlocked, "final starts locked");
    store.recordPlacement(scores, 50, "Developing");
    lessonIds.slice(0, 4).forEach(id => recordLesson(id, 80));
    ok(store.readiness().mockUnlocked && !store.readiness().finalUnlocked, "placement + four lessons unlocks mocks but not final");
    lessonIds.slice(4).forEach(id => recordLesson(id, 80));
    ok(!store.readiness().finalUnlocked, "all lesson goals alone do not unlock final without a mock");
    store.recordMock("mock", scores, 50, "Developing", []);
    ok(store.readiness().finalUnlocked, "placement + lesson goals + mock unlocks final");
    recordLesson("read-words", 40);
    ok(store.lessonScore("read-words") === 80 && store.state.done["read-words"].lastScore === 40, "worse replay keeps best score and records latest score");
    ok(store.state.practice.attempts.length === 13 && store.state.mocks.attempts.length === 1, "practice and mock attempts are stored separately");
    store.recordFinalMock(scores, 50, "Developing", []);
    ok(store.state.finalMock.attempts.length === 1 && store.state.finalMock.completed, "final attempt saves new and legacy-readable fields");
    store.reset();
    store.recordPlacement({ reading: 80, listening: 20, writing: 70, speaking: 60 }, 58, "Developing");
    ok(store.recommendedLessons()[0].skill === "listening", "weakest baseline section is recommended first");
    ["listen-choose", "listen-conversation", "listen-announcement", "listen-talk"].forEach(id => recordLesson(id, 100));
    ok(store.recommendedLessons()[0].skill !== "listening", "mastered section moves down the recommendation queue");
    dom.window.close();
  }

  console.log("\n[2] Fresh final mock is locked");
  {
    const dom = await openExam("final", false);
    ok(dom.window.document.querySelector(".exam-lock-list") !== null, "locked requirements shown");
    ok(dom.window.document.querySelector("#exam-start") === null, "locked exam cannot be started");
    dom.window.close();
  }

  console.log("\n[3] Full placement flow");
  {
    const dom = await openExam("placement", false);
    const welcome = dom.window.document.querySelector("#exam-stage").textContent;
    ok(welcome.includes("11") && welcome.includes("task types"), "placement covers 11 sampled task types");
    const result = await playPerfectExam(dom, "placement");
    ok(result.doc.querySelectorAll(".exam-score-card").length === 4, "four placement section scores shown");
    ok(result.saved.placement.completed && result.saved.placement.overall === 100, "perfect placement saves 100% baseline");
    ok(result.saved.placement.corrections.length > 0, "placement corrections are saved for later result views");
    ok(result.doc.querySelectorAll(".exam-recommendations ol li").length === 3, "three recommended lessons shown");
    dom.window.close();
  }

  console.log("\n[4] Full adaptive final mock");
  {
    const dom = await openExam("final", true);
    const welcome = dom.window.document.querySelector("#exam-stage").textContent;
    ok(welcome.includes("90 min"), "official 90-minute base timing shown");
    ok(welcome.includes("12") && welcome.includes("task types"), "all 12 final task types shown");
    const result = await playPerfectExam(dom, "final");
    ok(result.seen.includes("Why Cities Plant Tiny Forests"), "strong Reading Module 1 routes to challenge passage");
    ok(result.seen.includes("Listen to a talk about biology"), "strong Listening Module 1 routes to challenge talk");
    ok(result.saved.finalMock.attempts.length === 1, "final attempt saved");
    const attempt = result.saved.finalMock.attempts[0];
    ok(attempt.overall === 100 && Object.values(attempt.scores).every(score => score === 100), "perfect final produces 100% in all four practice indicators");
    ok(result.doc.querySelectorAll(".exam-comparison").length === 4, "all sections compare against placement baseline");
    dom.window.close();
  }

  console.log("\n[5] Full mock test is separate from the final");
  {
    const dom = await openExam("mock", true);
    const welcome = dom.window.document.querySelector("#exam-stage").textContent;
    ok(welcome.includes("Mock Test 1") && welcome.includes("90 min"), "mock welcome shows its identity and timing");
    const result = await playPerfectExam(dom, "mock");
    ok(result.saved.mocks.attempts.length === 2 && result.saved.mocks.attempts[1].overall === 100, "mock attempt saves its own score");
    ok(result.saved.finalMock.attempts.length === 0, "mock does not save as a final attempt");
    ok(result.doc.querySelectorAll(".correction-item").length > 0, "mock results include correction review");
    dom.window.close();
  }

  console.log("\n[6] Every guided lesson plays in the test-format player");
  for (const id of lessonIds) {
    const skill = skillForLesson(id);
    const dom = await openExam("practice", false, `&skill=${skill}&lesson=${id}`);
    const result = await playPerfectExam(dom, "practice", { skill: skill, lesson: id });
    const attempt = result.saved.practice.attempts[0];
    ok(attempt && attempt.lessonId === id && attempt.score === 100, `${id} completes with a saved 100% practice indicator`);
    ok(result.doc.querySelectorAll(".exam-score-card").length === 1, `${id} grades only its own skill`);
    dom.window.close();
  }

  console.log("\n[7] Guided correction shows the answer and pauses the timer");
  {
    const dom = await openExam("practice", false, "&skill=reading&lesson=read-daily");
    const w = dom.window;
    const doc = w.document;
    const click = async node => { node.dispatchEvent(new w.Event("click", { bubbles: true })); await sleep(30); };
    await click(doc.querySelector("#exam-start"));
    ok(doc.querySelector(".exam-task-directions") && doc.querySelector(".exam-task-directions").textContent.includes("Read the passage"), "task-specific directions appear before the timed module starts");
    await click(doc.querySelector("#exam-next"));
    const radios = [...doc.querySelectorAll(".exam-option input")];
    const lesson = w.CONTENT.reading.lessons.find(item => item.id === "read-daily");
    const correct = lesson.texts[0].questions[0].answer;
    const wrong = (correct + 1) % radios.length;
    radios[wrong].checked = true;
    radios[wrong].dispatchEvent(new w.Event("change", { bubbles: true }));
    await sleep(20);
    await click(doc.querySelector("#exam-next"));
    const feedback = doc.querySelector(".practice-feedback");
    ok(feedback && feedback.textContent.includes("Expected:"), "incorrect guided answer shows the expected correction");
    ok(doc.querySelector("#exam-time-label").textContent.includes("Paused"), "correction pauses the module timer");
    const pausedAt = doc.querySelector("#exam-timer").textContent;
    await sleep(1100);
    ok(doc.querySelector("#exam-timer").textContent === pausedAt, "countdown does not advance while correction is open");
    await click(feedback.querySelector(".primary-button"));
    ok(!doc.querySelector(".practice-feedback") && doc.querySelectorAll(".exam-option input").length > 0, "continue dismisses feedback and advances once");
    dom.window.close();
  }

  console.log("\n[8] Module timer expires and collects the attempt");
  {
    const dom = await openExam("placement", false);
    const w = dom.window;
    const doc = w.document;
    w.EXAM_CONTENT.placement.sections[0].modules[0].seconds = 1;
    doc.querySelector("#exam-start").dispatchEvent(new w.Event("click", { bubbles: true }));
    await sleep(30);
    doc.querySelector("#exam-next").dispatchEvent(new w.Event("click", { bubbles: true }));
    await sleep(1400);
    ok(doc.querySelector("#exam-stage").textContent.includes("Time is up"), "wall-clock deadline shows the timeout transition");
    doc.querySelector("#exam-next").dispatchEvent(new w.Event("click", { bubbles: true }));
    await sleep(40);
    ok(doc.querySelector("#exam-section-label").textContent === "Listening", "timeout advances to the next section");
    dom.window.close();
  }

  console.log("\n[9] Optional AI feedback and Speaking transcription");
  for (const mode of ["write-email", "write-discussion"]) {
    const dom = await openExam("practice", false, "&skill=writing&lesson=" + mode, { mockAI: true });
    const w = dom.window;
    const doc = w.document;
    const result = await playPerfectExam(dom, "practice", { skill: "writing", lesson: mode }, { ai: true });
    ok(w.__aiCalls.writing.length > 0 && w.__aiCalls.writing.every(call => call.response.length >= 20), mode + " sends explicit Writing requests with learner text");
    ok(result.seen.includes("Mock AI summary") && result.seen.includes("Mock improvement tip"), mode + " displays AI feedback without hiding local review");
    const attempts = result.saved.practice.attempts.filter(attempt => attempt.lessonId === mode);
    ok(attempts && attempts.length && attempts[attempts.length - 1].aiUsed === true && attempts[attempts.length - 1].score === 80, mode + " saves AI usage and uses the mocked 4/5 rating as 80%");
    dom.window.close();
  }
  for (const mode of ["speak-interview", "speak-repeat"]) {
    const dom = await openExam("practice", false, "&skill=speaking&lesson=" + mode, { mockAI: true, mockRecording: true });
    const w = dom.window;
    const doc = w.document;
    const result = await playPerfectExam(dom, "practice", { skill: "speaking", lesson: mode }, { ai: true, mockRecording: true });
    const expected = mode === "speak-interview" ? 4 : 7;
    ok(w.__aiCalls.speaking.length === expected, mode + " requests transcription for " + expected + " recordings (received " + w.__aiCalls.speaking.length + ")");
    ok(w.__aiCalls.speaking.length > 0 && w.__aiCalls.speaking.every(call => call.recording && call.recording.blob && call.recording.durationMs > 0), mode + " sends recording audio and duration metadata");
    ok(result.seen.includes("Mock transcription") && result.seen.includes("not a complete acoustic"), mode + " displays transcription and assessment limits");
    const attempts = result.saved.practice.attempts.filter(attempt => attempt.lessonId === mode);
    ok(attempts && attempts.length && attempts[attempts.length - 1].aiUsed === true && attempts[attempts.length - 1].score === 80, mode + " saves AI usage and uses the mocked 4/5 rating as 80%");
    dom.window.close();
  }

  console.log("\n[10] AI and microphone failures retain local fallbacks");
  {
    const dom = await openExam("practice", false, "&skill=writing&lesson=write-email", { mockAI: true });
    const w = dom.window;
    w.AIFeedback.requestWriting = async () => { throw new w.AIFeedback.AIError("AI_NOT_CONFIGURED", "AI is not configured for this test"); };
    const result = await playPerfectExam(dom, "practice", { skill: "writing", lesson: "write-email" }, { ai: true, aiFails: true });
    const attempt = result.saved.practice.attempts[0];
    ok(result.seen.includes("AI is not configured for this test") && result.seen.includes("local self-check"), "Writing AI failure explains the error and preserves the local self-check");
    ok(attempt && attempt.aiUsed === false && attempt.score === 100, "Writing self-rating completes the attempt after AI failure without marking AI usage");
    dom.window.close();
  }
  {
    const dom = await openExam("practice", false, "&skill=speaking&lesson=speak-interview", { recordingError: true });
    const result = await playPerfectExam(dom, "practice", { skill: "speaking", lesson: "speak-interview" }, { recordingError: true });
    const attempt = result.saved.practice.attempts[0];
    ok(result.seen.includes("Microphone unavailable") && result.seen.includes("answer aloud"), "microphone denial offers the spoken-answer fallback");
    ok(attempt && attempt.aiUsed === false && attempt.score === 100, "Speaking self-rating completes the attempt without a recording or AI usage");
    dom.window.close();
  }

  console.log("\n[11] Mixed AI consent and self-rating fallback");
  {
    const dom = await openExam("practice", false, "&skill=writing&lesson=write-email", { mockAI: true });
    const w = dom.window;
    const result = await playPerfectExam(dom, "practice", { skill: "writing", lesson: "write-email" }, { ai: true, partialAI: true });
    const attempt = result.saved.practice.attempts[0];
    ok(w.__aiCalls.writing.length === 1 && w.__partialAIBlocked === true, "partial Writing AI consent keeps Continue locked until every response has AI or a self-rating");
    ok(attempt && attempt.aiUsed === true && attempt.score === 90, "mixed Writing feedback averages the AI 4/5 and fallback self-rating 5/5 without dropping either response");
    dom.window.close();
  }

  console.log("\n[12] Save and exit creates resumable local checkpoints");
  {
    const dom = await openExam("practice", false, "&skill=writing&lesson=write-email");
    const w = dom.window;
    await beginExam(w);
    const textarea = w.document.querySelector(".exam-write-box");
    textarea.value = "My unfinished email draft is saved when I exit.";
    textarea.dispatchEvent(new w.Event("input", { bubbles: true }));
    await tap(w, "#exam-quit");
    await sleep(120);
    const saved = readCheckpoint(w);
    ok(saved && w.__confirmMessages[0].includes("Save and exit") && w.__confirmMessages[0].includes("timer pauses"), "exit asks to save locally and explains that the timer pauses");
    const written = saved && Object.values(saved.checkpoint.answers).find(answer => answer.kind === "email");
    ok(written && written.response === textarea.value && saved.checkpoint.draft.response === textarea.value, "an unfinished Writing draft is included in the checkpoint");
    ok(saved.checkpoint.view === "screen" && saved.checkpoint.remaining > 0, "checkpoint preserves the active screen and remaining time");
    const raw = saved.raw, key = saved.key;
    dom.window.close();

    const resumed = await openExam("practice", false, "&skill=writing&lesson=write-email", { checkpoint: raw, checkpointKey: key });
    ok(resumed.window.document.querySelector("#exam-resume") !== null, "exam welcome offers the saved attempt");
    await tap(resumed.window, "#exam-resume");
    await sleep(60);
    ok(resumed.window.document.querySelector(".exam-write-box").value === textarea.value, "resume restores the unfinished Writing draft");
    ok(resumed.window.document.querySelector("#exam-time-label").textContent.includes("resumed"), "resume restores the paused module timer");
    resumed.window.close();
  }

  {
    const dom = await openExam("practice", false, "&skill=reading&lesson=read-academic");
    const w = dom.window;
    await beginExam(w);
    let radio = w.document.querySelector(".exam-option input");
    radio.checked = true;
    radio.dispatchEvent(new w.Event("change", { bubbles: true }));
    await nextWithFeedback(w);
    await tap(w, "#exam-quit");
    await sleep(120);
    const saved = readCheckpoint(w);
    ok(saved && saved.checkpoint.answerCount === 1 && saved.checkpoint.screenIndex === 1, "completed objective answers are saved while only the open question restarts");
    ok(saved.checkpoint.practiceCorrections.length === 1, "checkpoint preserves guided corrections");
    const raw = saved.raw, key = saved.key;
    dom.window.close();

    const resumed = await openExam("practice", false, "&skill=reading&lesson=read-academic", { checkpoint: raw, checkpointKey: key });
    await tap(resumed.window, "#exam-resume");
    await sleep(60);
    const doc = resumed.window.document;
    ok(doc.querySelector("#exam-progress-label").textContent.includes("Question 2") && [...doc.querySelectorAll(".exam-option input")].every(input => !input.checked), "resume returns to the open question with a fresh answer state");
    radio = doc.querySelector(".exam-option input");
    radio.checked = true;
    radio.dispatchEvent(new resumed.window.Event("change", { bubbles: true }));
    await nextWithFeedback(resumed.window);
    await tap(resumed.window, "#exam-quit");
    await sleep(120);
    const savedAgain = readCheckpoint(resumed.window);
    ok(savedAgain && savedAgain.checkpoint.answerCount === 2 && savedAgain.checkpoint.practiceCorrections.length === 2, "answers completed before and after resume accumulate without loss");
    resumed.window.close();
  }

  {
    const dom = await openExam("practice", false, "&skill=reading&lesson=read-academic");
    const w = dom.window;
    await beginExam(w);
    const radio = w.document.querySelector(".exam-option input");
    radio.checked = true;
    radio.dispatchEvent(new w.Event("change", { bubbles: true }));
    await tap(w, "#exam-next");
    ok(w.document.querySelector(".practice-feedback") !== null, "guided correction is open before exit");
    await tap(w, "#exam-quit");
    await sleep(120);
    const saved = readCheckpoint(w);
    ok(saved && saved.checkpoint.resumeFeedback === true && saved.checkpoint.answerCount === 1, "an open correction and its answer are saved");
    const raw = saved.raw, key = saved.key;
    dom.window.close();

    const resumed = await openExam("practice", false, "&skill=reading&lesson=read-academic", { checkpoint: raw, checkpointKey: key });
    await tap(resumed.window, "#exam-resume");
    await sleep(60);
    ok(resumed.window.document.querySelector(".practice-feedback") !== null, "resume restores the open correction instead of discarding it");
    await tap(resumed.window, ".practice-feedback .primary-button");
    ok(resumed.window.document.querySelector("#exam-progress-label").textContent.includes("Question 2"), "continuing a restored correction advances exactly once");
    resumed.window.close();
  }

  {
    const dom = await openExam("practice", false, "&skill=speaking&lesson=speak-interview", { mockRecording: true });
    const w = dom.window;
    await beginExam(w);
    await nextWithFeedback(w); // Interview directions.
    await tap(w, ".exam-audio-button");
    await tap(w, ".exam-record-button:not(.hidden)");
    await tap(w, ".exam-stop-button:not(.hidden)");
    await nextWithFeedback(w);
    await tap(w, "#exam-quit");
    await sleep(180);
    const saved = readCheckpoint(w);
    const recordings = saved ? Object.values(saved.checkpoint.answers).filter(answer => answer.kind === "interview" && answer.recording) : [];
    ok(recordings.length === 1 && recordings[0].recording.dataUrl.includes(";base64,"), "a completed Speaking recording is saved locally while the open question restarts");
    const raw = saved.raw, key = saved.key;
    dom.window.close();

    const resumed = await openExam("practice", false, "&skill=speaking&lesson=speak-interview", { checkpoint: raw, checkpointKey: key, mockRecording: true });
    await tap(resumed.window, "#exam-resume");
    await sleep(60);
    await tap(resumed.window, "#exam-quit");
    await sleep(180);
    const savedAgain = readCheckpoint(resumed.window);
    const restored = savedAgain ? Object.values(savedAgain.checkpoint.answers).find(answer => answer.kind === "interview" && answer.recording) : null;
    ok(restored && restored.recording.dataUrl.includes(";base64,"), "a hydrated recording survives resume and a subsequent save");
    resumed.window.close();
  }

  console.log("\n[13] Save cancellation and storage failures do not discard work");
  {
    const dom = await openExam("practice", false, "&skill=writing&lesson=write-email", { cancelConfirm: true });
    const w = dom.window;
    await beginExam(w);
    await tap(w, "#exam-quit");
    await sleep(60);
    ok(readCheckpoint(w) === null && w.document.querySelector(".exam-write-box") !== null, "cancelling Save and exit keeps the attempt open without creating a checkpoint");
    dom.window.close();
  }
  {
    const dom = await openExam("practice", false, "&skill=writing&lesson=write-email");
    const w = dom.window;
    await beginExam(w);
    const textarea = w.document.querySelector(".exam-write-box");
    textarea.value = "This draft must survive a storage error.";
    textarea.dispatchEvent(new w.Event("input", { bubbles: true }));
    const originalSetItem = w.Storage.prototype.setItem;
    w.Storage.prototype.setItem = function () { throw new Error("quota"); };
    await tap(w, "#exam-quit");
    await sleep(80);
    w.Storage.prototype.setItem = originalSetItem;
    ok(w.__lastAlert && w.__lastAlert.includes("could not be saved") && !w.document.querySelector("#exam-quit").disabled, "storage failure shows an error and re-enables Save and exit");
    ok(w.document.querySelector(".exam-write-box").value === textarea.value && readCheckpoint(w) === null, "storage failure leaves the current draft intact instead of redirecting");
    dom.window.close();
  }

  console.log("\n[14] Complete the Words corrects inline instead of listing every answer");
  {
    const dom = await openExam("practice", false, "&skill=reading&lesson=read-words");
    const w = dom.window;
    const doc = w.document;
    await beginExam(w);
    const inputs = [...doc.querySelectorAll(".exam-letter-input")];
    const wrongIndex = inputs.findIndex(input => input.parentElement.dataset.answer === "ach");
    inputs.forEach((input, index) => {
      input.value = index === wrongIndex ? "ick" : input.parentElement.dataset.answer;
    });
    await tap(w, "#exam-next");
    const feedback = doc.querySelector(".practice-feedback");
    const incorrect = doc.querySelectorAll(".exam-word-review.is-incorrect");
    const given = doc.querySelector(".exam-word-given");
    const expected = doc.querySelector(".exam-word-expected");
    ok(wrongIndex >= 0 && inputs.length === 10 && incorrect.length === 1, "only the actual honeybee paragraph mistake is marked inline");
    ok(given && expected && given.textContent === "ick" && expected.textContent === "ach", "the paragraph shows the learner's ending and the corrected ending together");
    ok(doc.querySelectorAll(".exam-word-review.is-correct").length === inputs.length - 1 && doc.querySelectorAll(".exam-letter-input").length === 0, "correct endings become normal paragraph text and inputs leave review mode");
    ok(feedback && !feedback.textContent.includes("Expected:") && !feedback.textContent.includes("Your answer:") && feedback.textContent.includes("red endings in the paragraph"), "the correction card no longer repeats full answer and expected lists");
    const givenColor = given ? w.getComputedStyle(given).color : "";
    ok((givenColor === "rgb(179, 38, 30)" || givenColor === "#b3261e") && given && w.getComputedStyle(given).textDecorationLine.includes("line-through"), "the incorrect inline ending is red and struck through");
    await tap(w, "#exam-quit");
    await sleep(120);
    const saved = readCheckpoint(w);
    const savedAnswer = saved ? Object.values(saved.checkpoint.answers).find(answer => answer.kind === "words") : null;
    ok(savedAnswer && savedAnswer.response[wrongIndex] === "ick" && saved.checkpoint.resumeFeedback, "saving an open inline review preserves the original response");
    const raw = saved.raw, key = saved.key;
    dom.window.close();

    const resumed = await openExam("practice", false, "&skill=reading&lesson=read-words", { checkpoint: raw, checkpointKey: key });
    await tap(resumed.window, "#exam-resume");
    await sleep(60);
    const resumedDoc = resumed.window.document;
    ok(resumedDoc.querySelectorAll(".exam-word-review.is-incorrect").length === 1 && resumedDoc.querySelector(".exam-word-given").textContent === "ick" && resumedDoc.querySelector(".exam-word-expected").textContent === "ach", "resume restores the same inline paragraph correction");
    await tap(resumed.window, "#exam-quit");
    await sleep(120);
    const savedAgain = readCheckpoint(resumed.window);
    const answerAgain = savedAgain ? Object.values(savedAgain.checkpoint.answers).find(answer => answer.kind === "words") : null;
    ok(answerAgain && answerAgain.response[wrongIndex] === "ick", "saving again after resume does not erase the reviewed answer");
    resumed.window.close();
  }

  console.log("\n[15] Results summarize word mistakes inline without full answer lists");
  {
    const dom = await openExam("practice", false, "&skill=reading&lesson=read-words");
    const w = dom.window;
    const doc = w.document;
    await beginExam(w);
    const answerCurrent = async wrong => {
      const inputs = [...doc.querySelectorAll(".exam-letter-input")];
      inputs.forEach(input => {
        const expected = input.parentElement.dataset.answer;
        input.value = wrong && expected === "ach" ? "ick" : expected;
      });
      await tap(w, "#exam-next");
    };
    await answerCurrent(true);
    await tap(w, ".practice-feedback .primary-button");
    await answerCurrent(false);
    await tap(w, ".practice-feedback .primary-button");
    await tap(w, "#exam-next");
    const item = doc.querySelector(".correction-item");
    const review = item ? item.querySelector(".exam-results-word-correction") : null;
    ok(doc.querySelector(".exam-results") && review, "results retain an inline correction for the actual word mistake");
    ok(review && review.querySelector(".exam-word-given").textContent === "ick" && review.querySelector(".exam-word-expected").textContent === "ach", "results show only the incorrect ending and its correction");
    ok(item && !item.textContent.includes("Your answer:") && !item.textContent.includes("Expected:") && item.textContent.includes("Only the corrected endings"), "results no longer repeat the complete given and expected arrays");
    dom.window.close();
  }

  console.log("\n" + (failures ? failures + " FAILURES" : "ALL EXAM TESTS PASSED"));
  process.exit(failures ? 1 : 0);
})().catch(error => { console.error(error); process.exit(1); });
