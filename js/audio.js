/* Audio helpers: mp3 clips, browser speech synthesis, microphone recording */

const AudioKit = (() => {
  let currentClip = null;

  /* ---------- MP3 clips (the 10 recorded voice files) ---------- */
  function playClip(src, onend, onerror) {
    stopAll();
    currentClip = new Audio(src);
    if (onend) currentClip.addEventListener("ended", onend);
    return currentClip.play().then(() => true).catch(() => {
      // Legacy practice lessons provide only onend and should continue on error.
      // Exam mode provides onerror so a failed clip is never marked as heard.
      if (onerror) onerror();
      else if (onend) onend();
      return false;
    });
  }

  function stopClip() {
    if (currentClip) { currentClip.pause(); currentClip.currentTime = 0; currentClip = null; }
  }

  /* ---------- Browser speech synthesis (prompt voices) ---------- */
  let voicesReady = [];
  function getVoices() {
    return new Promise((resolve) => {
      const v = speechSynthesis.getVoices();
      if (v && v.length) return resolve(v);
      voicesReady.push(resolve);
      speechSynthesis.onvoiceschanged = () => {
        voicesReady.forEach(fn => fn(speechSynthesis.getVoices()));
        voicesReady = [];
      };
      setTimeout(() => resolve(speechSynthesis.getVoices() || []), 800);
    });
  }

  async function pickVoice(gender) {
    const voices = await getVoices();
    const en = voices.filter(v => /^en([-_]|$)/i.test(v.lang));
    const pool = en.length ? en : voices;
    const femaleHints = ["female", "samantha", "victoria", "karen", "moira", "tessa", "fiona", "zira", "jenny", "aria", "sonia"];
    const maleHints = ["male", "daniel", "alex", "fred", "george", "david", "ryan", "guy", "james", "rishi"];
    const hints = gender === "male" ? maleHints : femaleHints;
    for (const h of hints) {
      const hit = pool.find(v => v.name.toLowerCase().includes(h));
      if (hit) return hit;
    }
    return pool[0] || null;
  }

  async function speak(text, opts = {}) {
    stopAll();
    if (!("speechSynthesis" in window)) return false;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.rate = opts.rate || 1;
    u.pitch = opts.pitch || 1;
    const v = await pickVoice(opts.gender || "female");
    if (v) u.voice = v;
    return new Promise((resolve) => {
      u.onend = () => resolve(true);
      u.onerror = () => resolve(false);
      speechSynthesis.speak(u);
    });
  }

  function stopSpeak() { try { speechSynthesis.cancel(); } catch (e) {} }

  function stopAll() { stopClip(); stopSpeak(); }

  /* ---------- Microphone recording ---------- */
  async function startRecording(maxMs, onTick) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
      throw new Error("unavailable");
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      throw new Error("denied");
    }
    const rec = new MediaRecorder(stream);
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.start();
    let ticks = 0;
    const timer = setInterval(() => { ticks++; if (onTick) onTick(ticks); }, 1000);
    const stopped = new Promise((resolve) => {
      rec.onstop = () => {
        clearInterval(timer);
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        resolve(URL.createObjectURL(blob));
      };
    });
    const hardStop = setTimeout(() => { if (rec.state !== "inactive") rec.stop(); }, maxMs);
    return {
      stop() {
        clearTimeout(hardStop);
        if (rec.state !== "inactive") rec.stop();
        return stopped;
      }
    };
  }

  return { playClip, stopClip, speak, stopSpeak, stopAll, startRecording };
})();
