/* Explicit, on-device checkpoints for resumable exam attempts.
   Nothing is written until the learner chooses Save and exit. Recordings are
   serialized locally so they remain available for playback/AI review after resume. */
const AttemptStore = (() => {
  const PREFIX = "toefl_attempt_checkpoint_v1:";
  const VERSION = 1;

  function identity(mode, skillId, lessonId) {
    return [mode || "placement", skillId || "", lessonId || ""].join(":");
  }

  function storageKey(id) { return PREFIX + encodeURIComponent(id); }

  function valid(checkpoint) {
    return checkpoint && typeof checkpoint === "object" && checkpoint.version === VERSION &&
      typeof checkpoint.id === "string" && checkpoint.answers && typeof checkpoint.answers === "object" && !Array.isArray(checkpoint.answers);
  }

  function read(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const checkpoint = JSON.parse(raw);
      return valid(checkpoint) ? checkpoint : null;
    } catch (e) { return null; }
  }

  function get(id) { return read(storageKey(id)); }

  function latest() {
    const checkpoints = [];
    try {
      for (let index = 0; index < localStorage.length; index++) {
        const key = localStorage.key(index);
        if (!key || !key.startsWith(PREFIX)) continue;
        const checkpoint = read(key);
        if (checkpoint) checkpoints.push(checkpoint);
      }
    } catch (e) { return null; }
    checkpoints.sort((a, b) => String(b.savedAt || "").localeCompare(String(a.savedAt || "")));
    return checkpoints[0] || null;
  }

  function remove(id) {
    try { localStorage.removeItem(storageKey(id)); } catch (e) {}
  }

  function clear() {
    const keys = [];
    try {
      for (let index = 0; index < localStorage.length; index++) {
        const key = localStorage.key(index);
        if (key && key.startsWith(PREFIX)) keys.push(key);
      }
      keys.forEach(key => localStorage.removeItem(key));
    } catch (e) {}
  }

  function urlFor(checkpoint) {
    const mode = encodeURIComponent(checkpoint.mode || "placement");
    if (checkpoint.mode === "practice") {
      return "exam.html?mode=practice&skill=" + encodeURIComponent(checkpoint.skillId || "") +
        "&lesson=" + encodeURIComponent(checkpoint.lessonId || "") + "&resume=1";
    }
    return "exam.html?mode=" + mode + "&resume=1";
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("The recording could not be read for local saving."));
      reader.readAsDataURL(blob);
    });
  }

  function dataUrlToBlob(dataUrl, fallbackType) {
    const match = /^data:([^,]*?),(.*)$/s.exec(String(dataUrl || ""));
    if (!match || !match[1].includes(";base64")) throw new Error("The saved recording is invalid.");
    const metadata = match[1].split(";");
    const mimeType = metadata.shift() || fallbackType || "application/octet-stream";
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
    return new Blob([bytes], { type: mimeType });
  }

  async function serializeAnswers(answers) {
    const serialized = {};
    for (const [key, answer] of Object.entries(answers || {})) {
      const copy = JSON.parse(JSON.stringify(answer, (name, value) => name === "blob" ? undefined : value));
      const recording = answer && answer.recording;
      if (copy.recording) {
        delete copy.recording.blob;
        delete copy.recording.url;
      }
      if (recording && recording.blob) {
        const dataUrl = await blobToDataUrl(recording.blob);
        copy.recording = {
          dataUrl: dataUrl,
          mimeType: recording.mimeType || recording.blob.type || "audio/webm",
          durationMs: Number(recording.durationMs) || 0
        };
      }
      serialized[key] = copy;
    }
    return serialized;
  }

  async function save(checkpoint) {
    const payload = Object.assign({}, checkpoint, {
      version: VERSION,
      savedAt: new Date().toISOString(),
      answers: await serializeAnswers(checkpoint.answers)
    });
    payload.answerCount = Object.keys(payload.answers).length;
    try {
      localStorage.setItem(storageKey(payload.id), JSON.stringify(payload));
    } catch (e) {
      throw new Error("CHECKPOINT_STORAGE_FULL");
    }
    return payload;
  }

  function hydrate(checkpoint) {
    if (!valid(checkpoint)) throw new Error("CHECKPOINT_INVALID");
    const hydrated = JSON.parse(JSON.stringify(checkpoint));
    Object.values(hydrated.answers).forEach(answer => {
      const recording = answer && answer.recording;
      if (!recording || !recording.dataUrl) return;
      const blob = dataUrlToBlob(recording.dataUrl, recording.mimeType);
      answer.recording = {
        blob: blob,
        mimeType: recording.mimeType || blob.type || "audio/webm",
        durationMs: Number(recording.durationMs) || 0
      };
    });
    return hydrated;
  }

  return { identity, get, latest, remove, clear, urlFor, save, hydrate, blobToDataUrl, dataUrlToBlob };
})();

if (typeof window !== "undefined") window.AttemptStore = AttemptStore;
