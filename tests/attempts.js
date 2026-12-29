"use strict";

const assert = require("assert");
const fs = require("fs");
const { JSDOM } = require("jsdom");

let passed = 0;
function ok(condition, message) {
  assert(condition, message);
  passed++;
  console.log("  ✓ " + message);
}

(async () => {
  const dom = new JSDOM("<body></body>", { url: "https://school.example.test/", runScripts: "outside-only" });
  const w = dom.window;
  w.eval(fs.readFileSync("js/attempts.js", "utf8") + "\n;window.__attempts = AttemptStore;");
  const store = w.__attempts;

  console.log("\n[1] Explicit local checkpoint serialization");
  const id = store.identity("practice", "writing", "write-email");
  const checkpoint = {
    id: id,
    mode: "practice",
    skillId: "writing",
    lessonId: "write-email",
    title: "Write an Email",
    modeTitle: "Guided lesson",
    view: "screen",
    moduleIndex: 0,
    screenIndex: 1,
    remaining: 320,
    answers: {
      objective: { kind: "mcq", response: 2, correct: 1, possible: 1 },
      writing: {
        kind: "email", response: "A saved writing draft",
        aiFeedback: { overall: 4 }, aiResult: { ok: true, feedback: { overall: 4, summary: "Saved AI review" } }
      },
      speaking: {
        kind: "interview",
        recording: {
          blob: new w.Blob(["mock audio"], { type: "audio/webm" }),
          mimeType: "audio/webm", durationMs: 1200, url: "blob:temporary-url"
        }
      }
    }
  };
  const saved = await store.save(checkpoint);
  ok(saved.answerCount === 3 && saved.version === 1 && saved.savedAt, "save stores version, timestamp, and completed-answer count");
  const raw = w.localStorage.getItem("toefl_attempt_checkpoint_v1:" + encodeURIComponent(id));
  ok(raw.includes("data:audio/webm;base64,") && !raw.includes("blob:temporary-url"), "recordings are serialized locally without temporary blob URLs");
  ok(store.get(id).answers.writing.response === "A saved writing draft" && store.get(id).answers.writing.aiResult.feedback.summary === "Saved AI review", "writing drafts and AI reviews survive local serialization");

  console.log("\n[2] Resume hydration and dashboard discovery");
  const hydrated = store.hydrate(store.get(id));
  ok(hydrated.answers.speaking.recording.blob.size === 10 && hydrated.answers.speaking.recording.durationMs === 1200, "saved audio hydrates to a Blob with its duration");
  ok(!hydrated.answers.speaking.recording.dataUrl && !hydrated.answers.speaking.recording.url, "hydration removes serialized and temporary URL fields");
  const url = store.urlFor(saved);
  ok(url.includes("mode=practice") && url.includes("skill=writing") && url.includes("lesson=write-email") && url.includes("resume=1"), "resume URL identifies the exact guided lesson");
  ok(store.latest().id === id, "dashboard can discover the latest saved attempt");

  console.log("\n[3] Replacement, discard, and invalid data");
  await new Promise(resolve => setTimeout(resolve, 10));
  const secondId = store.identity("mock", "", "");
  await store.save({ id: secondId, mode: "mock", title: "Mock Test 1", view: "directions", answers: {} });
  ok(store.latest().id === secondId, "latest returns the most recently saved checkpoint");
  store.remove(id);
  ok(store.get(id) === null && store.latest().id === secondId, "discard removes only the selected attempt");
  w.localStorage.setItem("toefl_attempt_checkpoint_v1:broken", "not json");
  ok(store.latest().id === secondId, "corrupted checkpoint data is ignored safely");
  store.clear();
  ok(store.latest() === null, "reset clears every saved attempt checkpoint");

  console.log("\n[4] Quota errors are explicit");
  const originalSetItem = w.Storage.prototype.setItem;
  w.Storage.prototype.setItem = function () { throw new Error("quota"); };
  await assert.rejects(() => store.save(checkpoint), /CHECKPOINT_STORAGE_FULL/);
  w.Storage.prototype.setItem = originalSetItem;
  ok(true, "storage quota failure rejects so the exam can remain open instead of losing progress");

  dom.window.close();
  console.log("\nALL ATTEMPT CHECKPOINT TESTS PASSED (" + passed + " checks)");
})().catch(error => { console.error(error); process.exit(1); });
