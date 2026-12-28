/* Audio helpers: MP3 clips, mobile-friendly speech synthesis, and recording. */
const AudioKit = (() => {
  let currentClip = null;
  let currentUtterance = null;
  let cancelCurrentSpeech = null;
  let cachedVoices = [];

  function synthesis() {
    return typeof window !== "undefined" && window.speechSynthesis ? window.speechSynthesis : null;
  }

  function refreshVoices() {
    const synth = synthesis();
    if (!synth) return [];
    try { cachedVoices = synth.getVoices() || []; } catch (e) { cachedVoices = []; }
    return cachedVoices;
  }

  const initialSynth = synthesis();
  if (initialSynth) {
    refreshVoices();
    if (initialSynth.addEventListener) initialSynth.addEventListener("voiceschanged", refreshVoices);
    else initialSynth.onvoiceschanged = refreshVoices;
  }

  /* ---------- MP3 clips ---------- */
  function playClip(src, onend, onerror) {
    stopAll();
    let completed = false;
    const clip = new Audio(src);
    currentClip = clip;
    clip.preload = "auto";
    clip.playsInline = true;
    clip.setAttribute("playsinline", "");
    const failed = () => {
      if (completed) return;
      completed = true;
      if (onerror) onerror();
    };
    clip.addEventListener("ended", () => {
      if (completed) return;
      completed = true;
      if (onend) onend();
    });
    clip.addEventListener("error", failed);
    let playback;
    try { playback = clip.play(); } catch (e) { failed(); return Promise.resolve(false); }
    return Promise.resolve(playback).then(() => true).catch(() => { failed(); return false; });
  }

  function stopClip() {
    if (!currentClip) return;
    const clip = currentClip;
    currentClip = null;
    try { clip.pause(); clip.currentTime = 0; } catch (e) {}
  }

  /* ---------- Browser speech synthesis ----------
     speak() is invoked directly by a user tap. Voice selection and speak()
     happen synchronously; awaiting voiceschanged here can lose mobile user
     activation and leave the button stuck on "Playing". */
  function pickVoice(gender) {
    const voices = refreshVoices();
    const en = voices.filter(voice => /^en([-_]|$)/i.test(voice.lang || ""));
    const pool = en.length ? en : voices;
    const femaleHints = ["female", "samantha", "victoria", "karen", "moira", "tessa", "fiona", "zira", "jenny", "aria", "sonia"];
    const maleHints = ["male", "daniel", "alex", "fred", "george", "david", "ryan", "guy", "james", "rishi"];
    const hints = gender === "male" ? maleHints : femaleHints;
    for (const hint of hints) {
      const hit = pool.find(voice => (voice.name || "").toLowerCase().includes(hint));
      if (hit) return hit;
    }
    return pool[0] || null;
  }

  function speak(text, opts) {
    const options = opts || {};
    stopAll();
    const synth = synthesis();
    if (!synth || typeof window.SpeechSynthesisUtterance === "undefined" || !String(text || "").trim()) return Promise.resolve(false);
    return new Promise(resolve => {
      const utterance = new window.SpeechSynthesisUtterance(String(text));
      let finished = false;
      let watchdog = null;
      let cancel = null;
      const done = value => {
        if (finished) return;
        finished = true;
        if (watchdog) clearTimeout(watchdog);
        if (currentUtterance === utterance) currentUtterance = null;
        if (cancelCurrentSpeech === cancel) cancelCurrentSpeech = null;
        resolve(value);
      };
      cancel = () => done(false);
      currentUtterance = utterance;
      cancelCurrentSpeech = cancel;
      utterance.lang = options.lang || "en-US";
      utterance.rate = options.rate || 1;
      utterance.pitch = options.pitch || 1;
      const voice = pickVoice(options.gender || "female");
      if (voice) utterance.voice = voice;
      utterance.onend = () => done(true);
      utterance.onerror = () => done(false);
      // Generous watchdog for browsers that never dispatch end/error.
      watchdog = setTimeout(() => {
        try { synth.cancel(); } catch (e) {}
        done(false);
      }, Math.max(5000, Math.min(90_000, 3000 + String(text).length * 120 / utterance.rate)));
      try {
        if (synth.paused && synth.resume) synth.resume();
        // Do not await anything before this call: mobile user activation matters.
        synth.speak(utterance);
      } catch (e) { done(false); }
    });
  }

  function stopSpeak() {
    const cancel = cancelCurrentSpeech;
    const hadSpeech = !!currentUtterance || !!cancel;
    cancelCurrentSpeech = null;
    currentUtterance = null;
    if (cancel) cancel();
    const synth = synthesis();
    if (synth && hadSpeech) try { synth.cancel(); } catch (e) {}
  }

  function stopAll() { stopClip(); stopSpeak(); }

  /* ---------- Microphone recording ---------- */
  async function startRecording(maxMs, onTick) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
      throw new Error("unavailable");
    }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { throw new Error("denied"); }

    const preferred = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4", "audio/webm"]
      .find(type => typeof MediaRecorder.isTypeSupported !== "function" || MediaRecorder.isTypeSupported(type));
    let recorder;
    try { recorder = preferred ? new MediaRecorder(stream, { mimeType: preferred }) : new MediaRecorder(stream); }
    catch (e) {
      try { recorder = new MediaRecorder(stream); }
      catch (secondError) { stream.getTracks().forEach(track => track.stop()); throw new Error("unavailable"); }
    }

    const chunks = [];
    const startedAt = Date.now();
    let ticks = 0;
    let timer = null;
    let hardStop = null;
    let resolveStopped;
    let rejectStopped;
    const stopped = new Promise((resolve, reject) => { resolveStopped = resolve; rejectStopped = reject; });
    const cleanup = () => {
      if (timer) clearInterval(timer);
      if (hardStop) clearTimeout(hardStop);
      timer = null;
      hardStop = null;
      stream.getTracks().forEach(track => track.stop());
    };
    recorder.ondataavailable = event => { if (event.data && event.data.size) chunks.push(event.data); };
    recorder.onerror = () => { cleanup(); rejectStopped(new Error("recording")); };
    recorder.onstop = () => {
      cleanup();
      try {
        const mimeType = recorder.mimeType || (chunks[0] && chunks[0].type) || "audio/webm";
        const blob = new Blob(chunks, { type: mimeType });
        if (!blob.size) { rejectStopped(new Error("empty")); return; }
        resolveStopped({
          url: URL.createObjectURL(blob),
          blob: blob,
          mimeType: blob.type || mimeType,
          durationMs: Date.now() - startedAt
        });
      } catch (e) { rejectStopped(new Error("recording")); }
    };

    const stop = () => {
      if (recorder.state === "inactive") return stopped;
      try { recorder.stop(); } catch (e) { cleanup(); rejectStopped(new Error("recording")); }
      return stopped;
    };

    try {
      recorder.start(250);
      timer = setInterval(() => { ticks++; if (onTick) onTick(ticks); }, 1000);
      hardStop = setTimeout(stop, maxMs);
    } catch (e) {
      cleanup();
      throw new Error("unavailable");
    }
    return { stop: stop };
  }

  return { playClip: playClip, stopClip: stopClip, speak: speak, stopSpeak: stopSpeak, stopAll: stopAll, startRecording: startRecording };
})();

if (typeof window !== "undefined") window.AudioKit = AudioKit;
