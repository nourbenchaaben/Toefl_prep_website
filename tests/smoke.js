/* Dashboard, analyzer, and local-store smoke tests for the TOEFL-style flow. */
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

async function openDashboard(saved, checkpoint) {
  const virtualConsole = new VirtualConsole();
  const dom = await JSDOM.fromFile("/home/user/Toefl_prep_website/index.html", {
    url: "http://localhost:8000/index.html",
    resources: "usable",
    runScripts: "dangerously",
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(window) {
      if (saved) window.localStorage.setItem("toefl_trainer_v1", JSON.stringify(saved));
      if (checkpoint) window.localStorage.setItem(checkpoint.key, checkpoint.raw);
      window.confirm = () => true;
      window.HTMLElement.prototype.scrollIntoView = () => {};
    }
  });
  await sleep(450);
  return dom;
}

function loadScripts(window, scripts) {
  const source = scripts.map(file => fs.readFileSync(file, "utf8")).join("\n");
  window.eval(source + "\n;window.__store = typeof Store !== 'undefined' ? Store : null; window.__analyzer = typeof PerformanceAnalyzer !== 'undefined' ? PerformanceAnalyzer : null;");
}

(async () => {
  console.log("\n[1] Fresh TOEFL-style dashboard");
  {
    const dom = await openDashboard(null);
    const doc = dom.window.document;
    ok(doc.querySelectorAll(".lesson-row").length === 12, "12 guided lessons rendered");
    ok(doc.querySelectorAll(".skill-group").length === 4, "four skill groups rendered");
    ok(doc.querySelectorAll(".journey-grid .journey-card").length === 4, "level, practice, mock, and final steps are distinct");
    ok(doc.querySelectorAll(".lesson-row a[href*='mode=practice']").length === 12, "every lesson opens the test-format player");
    ok(doc.querySelector("#global-progress").textContent === "0/12 lessons", "lesson progress uses scores rather than XP");
    ok(doc.querySelector(".mock-action").getAttribute("aria-disabled") === "true" && doc.querySelector("#final-action").getAttribute("aria-disabled") === "true", "mock and final begin locked with explained requirements");
    ok(!doc.body.textContent.includes("XP") && !doc.body.textContent.includes("streak") && !doc.body.textContent.includes("🦉"), "rejected gamified dashboard content is absent");
    ok(doc.querySelector("#analysis-panel") !== null, "optional performance analysis is available");
    ok(doc.querySelector("#resume-panel").classList.contains("hidden"), "fresh dashboard has no saved-attempt checkpoint");
    dom.window.close();
  }

  console.log("\n[2] Saved dashboard status and optional analysis");
  {
    const done = {};
    lessonIds.forEach(id => { done[id] = { bestScore: 80, lastScore: 80, stars: 2, attempts: 1 }; });
    const scores = { reading: 80, listening: 80, writing: 80, speaking: 80 };
    const dom = await openDashboard({
      version: 3,
      done,
      placement: { completed: true, attempts: 1, scores: { reading: 60, listening: 60, writing: 60, speaking: 60 }, overall: 60, level: "Intermediate" },
      practice: { attempts: [] },
      mocks: { attempts: [{ mode: "mock", date: "2026-12-26T01:00:00.000Z", scores, overall: 80, level: "High intermediate", corrections: [] }] },
      finalMock: { attempts: [{ date: "2026-12-26T02:00:00.000Z", scores, overall: 88, level: "Advanced", corrections: [{ taskId: "listen-talk", title: "Academic talk", correct: false, given: "A", expected: "B" }] }] },
      corrections: []
    });
    const doc = dom.window.document;
    ok(doc.querySelector("#global-progress").textContent === "12/12 lessons", "saved lesson progress is loaded");
    ok(doc.querySelector("#mock-status").textContent.includes("1 completed"), "mock attempt count is shown");
    ok(doc.querySelector("#final-action").getAttribute("aria-disabled") === "false" && doc.querySelector("#final-status").textContent === "Completed", "unlocked final and latest result are shown");
    ok(doc.querySelector("#final-requirements").textContent.includes("88%"), "latest final grade and level are summarized");
    const details = doc.querySelector("#analysis-panel");
    details.open = true;
    details.dispatchEvent(new dom.window.Event("toggle"));
    await sleep(30);
    const analysis = doc.querySelector("#analysis-content").textContent;
    ok(analysis.includes("Your current performance") && analysis.includes("+28 points"), "analysis compares the latest full test with baseline");
    ok(analysis.includes("Recent corrections") && analysis.includes("Expected: B"), "saved final corrections appear in dashboard analysis");
    ok(analysis.includes("analyzer itself does not upload responses") && analysis.includes("Optional AI review is separate") && analysis.includes("official ETS"), "analysis limits and separate AI consent are stated clearly");
    dom.window.close();
  }

  console.log("\n[3] Score-based store and correction history");
  {
    const dom = new JSDOM("<body></body>", { url: "http://localhost:8000/", runScripts: "outside-only" });
    const w = dom.window;
    loadScripts(w, ["js/content.js", "js/store.js"]);
    const store = w.__store;
    store.recordPlacement({ reading: 80, listening: 40, writing: 70, speaking: 60 }, 63, "Intermediate");
    const correction = { taskId: "read-words", title: "Complete the Words", correct: false, given: "xyz", expected: "ing" };
    store.recordPracticeResult("reading", "read-words", { scores: { reading: 90 }, overall: 90, level: "Advanced", corrections: [correction] });
    ok(!store.state.xp && store.state.practice.attempts.length === 1, "new flow saves practice without XP fields or awards");
    ok(store.lessonScore("read-words") === 90 && store.state.corrections.length === 1, "lesson score and correction history are saved");
    store.recordPracticeResult("reading", "read-words", { scores: { reading: 40 }, overall: 40, level: "Foundation", corrections: [] });
    ok(store.lessonScore("read-words") === 90 && store.state.done["read-words"].lastScore === 40, "best score is retained while latest score remains visible in data");
    store.recordMock("mock", { reading: 85, listening: 55, writing: 75, speaking: 65 }, 70, "High intermediate", [correction]);
    store.recordFinalMock({ reading: 90, listening: 60, writing: 80, speaking: 70 }, 75, "High intermediate", []);
    ok(store.state.mocks.attempts.length === 1 && store.state.finalMock.attempts.length === 1, "mock and final histories remain separate");
    dom.window.close();
  }

  console.log("\n[4] Legacy saved data remains readable");
  {
    const dom = new JSDOM("<body></body>", { url: "http://localhost:8000/", runScripts: "outside-only" });
    const w = dom.window;
    w.localStorage.setItem("toefl_trainer_v1", JSON.stringify({
      version: 2,
      done: { "read-words": { stars: 2, attempts: 1 } },
      placement: { completed: true, attempts: 1, scores: { reading: 50 }, overall: 50, level: "Developing" },
      finalMock: { completed: true, completedAt: "2026-12-20T00:00:00.000Z", scores: { reading: 72 }, overall: 72, level: "High intermediate" }
    }));
    loadScripts(w, ["js/content.js", "js/store.js"]);
    ok(w.__store.lessonScore("read-words") === 80, "legacy star mastery migrates to a readable lesson score");
    ok(w.__store.state.finalMock.attempts.length === 1 && w.__store.state.finalMock.attempts[0].overall === 72, "legacy final result migrates into attempt history");
    dom.window.close();
  }

  console.log("\n[5] Transparent on-device performance analyzer");
  {
    const dom = new JSDOM("<body></body>", { url: "http://localhost:8000/", runScripts: "outside-only" });
    const w = dom.window;
    loadScripts(w, ["js/content.js", "js/store.js", "js/analyzer.js"]);
    const store = w.__store;
    const analyzer = w.__analyzer;
    ok(!analyzer.analyze(store.state).hasData, "empty state clearly has no performance data");
    store.recordPlacement({ reading: 80, listening: 40, writing: 70, speaking: 60 }, 63, "Intermediate");
    store.state.placement.completedAt = "2026-12-26T00:00:00.000Z";
    const baselineAnalysis = analyzer.analyze(store.state);
    ok(baselineAnalysis.overall === 63 && baselineAnalysis.delta === null, "initial baseline is not mislabeled as an improvement delta");
    store.recordMock("mock", { reading: 85, listening: 55, writing: 75, speaking: 65 }, 70, "High intermediate", []);
    store.state.mocks.attempts[0].date = "2026-12-26T01:00:00.000Z";
    const analysis = analyzer.analyze(store.state);
    ok(analysis.weakest === "listening" && analysis.delta === 7, "analyzer identifies the weakest latest section and full-test change");
    ok(analysis.tips.some(tip => tip.includes("transitions")), "weakest-skill feedback includes an actionable Listening strategy");
    store.recordPracticeResult("reading", "read-words", { scores: { reading: 90 }, overall: 90, level: "Advanced", corrections: [] });
    store.state.practice.attempts[0].date = "2026-12-26T02:00:00.000Z";
    const mixedAnalysis = analyzer.analyze(store.state);
    ok(mixedAnalysis.sectionScores.listening.latest === 55 && mixedAnalysis.delta === 7, "a newer single-skill lesson preserves other latest section scores and the full-test trend");
    ok(analyzer.taskTip("write-email").includes("greeting") && analyzer.levelFor(85) === "Advanced", "task tips and practice levels are deterministic");
    dom.window.close();
  }

  console.log("\n[6] Old lesson bookmarks use the new player");
  {
    const redirect = fs.readFileSync("js/lesson.js", "utf8");
    const lessonPage = fs.readFileSync("lesson.html", "utf8");
    ok(redirect.includes("mode=practice") && redirect.includes("location.replace"), "legacy lesson URLs redirect to guided exam mode");
    ok(!lessonPage.includes("js/app.js") && lessonPage.includes("js/lesson.js"), "old gamified lesson dashboard is no longer loaded");
  }

  console.log("\n[7] Dashboard resumes or discards a saved attempt");
  {
    const id = "practice:writing:write-email";
    const key = "toefl_attempt_checkpoint_v1:" + encodeURIComponent(id);
    const raw = JSON.stringify({
      version: 1, id: id, mode: "practice", skillId: "writing", lessonId: "write-email",
      title: "Write an Email", modeTitle: "Guided lesson", savedAt: "2026-12-26T03:00:00.000Z",
      view: "screen", moduleIndex: 0, screenIndex: 0, remaining: 300, answerCount: 1,
      answers: { draft: { kind: "email", response: "Saved draft" } }
    });
    const dom = await openDashboard(null, { key: key, raw: raw });
    const doc = dom.window.document;
    ok(!doc.querySelector("#resume-panel").classList.contains("hidden") && doc.querySelector("#resume-title").textContent.includes("Write an Email"), "dashboard displays the latest saved attempt");
    ok(doc.querySelector("#resume-action").href.includes("resume=1") && doc.querySelector("#resume-action").href.includes("lesson=write-email"), "dashboard Resume links to the exact saved lesson");
    doc.querySelector("#resume-discard").dispatchEvent(new dom.window.Event("click", { bubbles: true }));
    await sleep(30);
    ok(doc.querySelector("#resume-panel").classList.contains("hidden") && dom.window.localStorage.getItem(key) === null, "dashboard Discard removes only the saved checkpoint");
    dom.window.close();
  }

  console.log("\n[8] Netlify badge moves bottom-left and clears the sticky exam controls");
  {
    const dom = new JSDOM("<!doctype html><html><head></head><body class='exam-body'><footer class='exam-footer' id='exam-footer'><span class='exam-progress-label'>Question 1</span><button class='exam-next' id='exam-next'>Continue</button></footer><iframe id='nl-badge-frame' style='position:fixed;left:auto;right:0;bottom:0;width:212px;height:64px;z-index:2147483647'></iframe></body></html>", {
      url: "https://toeflprepproject.netlify.app/exam.html",
      pretendToBeVisual: true
    });
    const doc = dom.window.document;
    const style = doc.createElement("style");
    style.textContent = fs.readFileSync("css/style.css", "utf8") + "\n" + fs.readFileSync("css/exam.css", "utf8");
    doc.head.appendChild(style);
    const frame = doc.querySelector("#nl-badge-frame");
    const frameStyle = dom.window.getComputedStyle(frame);
    const footerStyle = dom.window.getComputedStyle(doc.querySelector("#exam-footer"));
    const clearance = parseFloat(frameStyle.bottom);
    const footerHeight = parseFloat(footerStyle.minHeight);
    const viewportHeight = 600;
    ok(frame.style.bottom === "0px" && clearance === 82, "exam styles override the badge's inline bottom offset");
    ok(frameStyle.left === "12px" && frameStyle.right === "auto", "badge moves to the bottom-left instead of covering Continue on the right");
    ok(viewportHeight - clearance <= viewportHeight - footerHeight, "badge and sticky Continue footer occupy disjoint vertical space");
    ok(frameStyle.display !== "none" && frameStyle.pointerEvents !== "none", "Netlify attribution remains visible and clickable");
    dom.window.close();
  }

  console.log("\n[9] Dashboard keeps Complete the Words corrections compact and inline");
  {
    const correction = {
      taskId: "read-words", title: "Fill in the missing letters in the paragraph", correct: false,
      given: "onies, ible, tar, wers, ick, ally, gy, ered, ate, and",
      expected: "onies, ible, tar, wers, ach, ally, gy, ered, ate, and",
      wordErrors: [{ prefix: "stom", given: "ick", expected: "ach" }]
    };
    const scores = { reading: 50, listening: 50, writing: 50, speaking: 50 };
    const dom = await openDashboard({
      version: 3,
      done: {},
      placement: { completed: true, completedAt: "2026-12-26T00:00:00.000Z", attempts: 1, scores: scores, overall: 50, level: "Developing", corrections: [] },
      practice: { attempts: [{ date: "2026-12-26T04:00:00.000Z", skillId: "reading", lessonId: "read-words", score: 90, overall: 90, scores: { reading: 90 }, level: "Advanced", corrections: [correction], aiUsed: false }] },
      mocks: { attempts: [] }, finalMock: { attempts: [] }, corrections: [correction]
    });
    const doc = dom.window.document;
    const details = doc.querySelector("#analysis-panel");
    details.open = true;
    details.dispatchEvent(new dom.window.Event("toggle"));
    await sleep(30);
    const item = doc.querySelector(".recent-corrections .correction-item");
    const review = item ? item.querySelector(".exam-results-word-correction") : null;
    const given = review ? review.querySelector(".exam-word-given") : null;
    ok(review && given && given.textContent === "ick" && review.querySelector(".exam-word-expected").textContent === "ach", "dashboard shows only the actual inline word mistake");
    ok(item && !item.textContent.includes("Your answer:") && !item.textContent.includes("Expected:"), "dashboard does not repeat the saved full answer arrays");
    ok(given && dom.window.getComputedStyle(given).color === "rgb(179, 38, 30)", "dashboard loads the shared red correction styling");
    dom.window.close();
  }

  console.log("\n" + (failures ? failures + " FAILURES" : "ALL SMOKE TESTS PASSED"));
  process.exit(failures ? 1 : 0);
})().catch(error => { console.error(error); process.exit(1); });
