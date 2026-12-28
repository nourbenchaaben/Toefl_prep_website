/* Browser client for the optional same-origin AI endpoint.
   No provider credential is stored here. Responses/recordings are sent only
   after the learner explicitly activates an AI feedback button. */
const AIFeedback = (() => {
  const endpoint = (typeof window !== "undefined" && window.TOEFL_AI_ENDPOINT) || "/api/ai-feedback";

  class AIError extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
    }
  }

  async function request(payload, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || 90_000);
    let response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
    } catch (error) {
      if (error && error.name === "AbortError") throw new AIError("AI_TIMEOUT", "The AI request took too long. Please try again.");
      throw new AIError("AI_UNAVAILABLE", "AI feedback is unavailable on this host. Your local self-check is still available.");
    } finally {
      clearTimeout(timer);
    }
    let data;
    try { data = await response.json(); } catch (error) {
      throw new AIError("AI_UNAVAILABLE", "AI feedback is not configured correctly on this host. Your local self-check is still available.");
    }
    if (!response.ok || !data || data.ok === false) {
      throw new AIError(data && data.code ? data.code : "AI_ERROR", data && data.error ? data.error : "AI feedback failed. Please try again.");
    }
    return data;
  }

  function requestWriting(input) {
    return request({
      action: "writing",
      taskType: input.taskType,
      prompt: input.prompt,
      response: input.response
    }, 90_000);
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      if (!blob) { reject(new AIError("NO_RECORDING", "Record a response before requesting AI feedback.")); return; }
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        const comma = result.indexOf(",");
        resolve(comma >= 0 ? result.slice(comma + 1) : result);
      };
      reader.onerror = () => reject(new AIError("AUDIO_READ_ERROR", "The recording could not be read. Please record it again."));
      reader.readAsDataURL(blob);
    });
  }

  async function requestSpeaking(input) {
    if (!input.recording || !input.recording.blob) throw new AIError("NO_RECORDING", "Record a response before requesting AI feedback.");
    const audioBase64 = await blobToBase64(input.recording.blob);
    return request({
      action: "speaking",
      taskType: input.taskType,
      prompt: input.prompt,
      audioBase64: audioBase64,
      mimeType: input.recording.mimeType || input.recording.blob.type || "audio/webm",
      durationMs: input.recording.durationMs || 0
    }, 150_000);
  }

  return { requestWriting: requestWriting, requestSpeaking: requestSpeaking, blobToBase64: blobToBase64, AIError: AIError };
})();

if (typeof window !== "undefined") window.AIFeedback = AIFeedback;
