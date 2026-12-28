"use strict";

const assert = require("assert");
const fs = require("fs");
const { JSDOM } = require("jsdom");
const source = fs.readFileSync("js/audio.js", "utf8");
let passed = 0;

function ok(condition, message) {
  assert(condition, message);
  passed++;
  console.log("  ✓ " + message);
}

function audioWindow(setup) {
  const dom = new JSDOM("<body></body>", { url: "https://school.example.test/", runScripts: "outside-only", pretendToBeVisual: true });
  if (setup) setup(dom.window);
  dom.window.eval(source + "\n;window.__audio = AudioKit;");
  return dom;
}

(async () => {
  console.log("\n[1] Speech starts synchronously from the user gesture");
  {
    let speakCalled = false;
    let utterance = null;
    let voices = [];
    const dom = audioWindow(w => {
      w.speechSynthesis = {
        paused: false,
        getVoices: () => voices,
        addEventListener: () => {},
        speak: value => { speakCalled = true; utterance = value; },
        cancel: () => {},
        resume: () => {}
      };
      w.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    });
    const pending = dom.window.__audio.speak("Welcome to the orientation session.", { gender: "male", rate: 0.95 });
    ok(speakCalled, "speechSynthesis.speak is called before any voice-loading wait");
    ok(utterance && utterance.lang === "en-US" && utterance.rate === 0.95, "utterance language and rate are configured");
    voices = [{ name: "Daniel", lang: "en-GB" }];
    const second = dom.window.__audio.speak("A second prompt", { gender: "male" });
    ok(utterance.voice && utterance.voice.name === "Daniel", "currently available voices are used without delaying playback");
    ok(await pending === false, "starting a new prompt cancels the previous utterance cleanly");
    utterance.onend();
    ok(await second === true, "utterance end resolves successful playback");
    dom.window.close();
  }

  console.log("\n[2] Speech cancellation and unsupported browsers");
  {
    let utterance;
    let cancellations = 0;
    const dom = audioWindow(w => {
      w.speechSynthesis = {
        getVoices: () => [], addEventListener: () => {},
        speak: value => { utterance = value; }, cancel: () => { cancellations++; }, resume: () => {}
      };
      w.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    });
    const pending = dom.window.__audio.speak("Cancel this prompt");
    dom.window.__audio.stopAll();
    ok(await pending === false && cancellations === 1, "stopping speech cancels audio and resolves the pending request");
    dom.window.close();
  }
  {
    const dom = audioWindow(null);
    ok(await dom.window.__audio.speak("No synthesis available") === false, "unsupported speech synthesis returns a fallback result");
    dom.window.close();
  }

  console.log("\n[3] MP3 completion and playback errors");
  {
    const instances = [];
    const dom = audioWindow(w => {
      w.Audio = class {
        constructor(src) { this.src = src; this.handlers = {}; instances.push(this); }
        addEventListener(name, callback) { this.handlers[name] = callback; }
        setAttribute() {}
        play() { return Promise.resolve(); }
        pause() {}
      };
    });
    let ended = 0;
    let failed = 0;
    const playing = dom.window.__audio.playClip("audio/test.mp3", () => { ended++; }, () => { failed++; });
    ok(await playing === true, "MP3 play promise resolves");
    instances[0].handlers.error();
    ok(failed === 1 && ended === 0, "an MP3 error event invokes the failure callback");
    dom.window.__audio.playClip("audio/test-2.mp3", () => { ended++; }, () => { failed++; });
    instances[1].handlers.ended();
    ok(ended === 1 && failed === 1, "an MP3 ended event invokes completion exactly once");
    dom.window.close();
  }

  console.log("\n[4] Recording returns audio data for playback and transcription");
  {
    let trackStops = 0;
    const dom = audioWindow(w => {
      const stream = { getTracks: () => [{ stop: () => { trackStops++; } }] };
      Object.defineProperty(w.navigator, "mediaDevices", { configurable: true, value: { getUserMedia: async () => stream } });
      w.MediaRecorder = class {
        static isTypeSupported(type) { return type === "audio/webm;codecs=opus"; }
        constructor(stream, options) { this.state = "inactive"; this.mimeType = options.mimeType; }
        start() { this.state = "recording"; }
        stop() {
          if (this.state === "inactive") return;
          this.state = "inactive";
          this.ondataavailable({ data: new w.Blob(["audio"], { type: this.mimeType }) });
          setTimeout(() => this.onstop(), 0);
        }
      };
      w.URL.createObjectURL = () => "blob:mock-recording";
      w.URL.revokeObjectURL = () => {};
    });
    const recorder = await dom.window.__audio.startRecording(10000, () => {});
    const saved = await recorder.stop();
    ok(saved.url === "blob:mock-recording" && saved.blob.size === 5, "recording returns a playable URL and non-empty Blob");
    ok(saved.mimeType.includes("audio/webm") && Number.isFinite(saved.durationMs), "recording preserves MIME type and duration for transcription");
    ok(trackStops === 1, "microphone tracks stop after recording");
    dom.window.close();
  }

  console.log("\n[5] Microphone denial is actionable");
  {
    const dom = audioWindow(w => {
      Object.defineProperty(w.navigator, "mediaDevices", { configurable: true, value: { getUserMedia: async () => { throw new Error("denied"); } } });
      w.MediaRecorder = class {};
    });
    await assert.rejects(() => dom.window.__audio.startRecording(1000, () => {}), /denied/);
    ok(true, "microphone denial rejects so the exam can offer its spoken-answer fallback");
    dom.window.close();
  }

  console.log("\nALL AUDIO TESTS PASSED (" + passed + " checks; real-device audibility still requires manual verification)");
})().catch(error => { console.error(error); process.exit(1); });
