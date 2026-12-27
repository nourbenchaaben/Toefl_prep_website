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

function seedState(unlocked) {
  const done = {};
  if (unlocked) lessonIds.forEach(id => { done[id] = { stars: 2, attempts: 1, skill: "reading" }; });
  return {
    version: 2,
    xp: 0,
    streak: { count: 0, last: null },
    daily: { date: null, xp: 0 },
    done: done,
    dailyGoal: 50,
    placement: unlocked ? {
      completed: true, completedAt: "2026-12-26T00:00:00.000Z", attempts: 1,
      scores: { reading: 50, listening: 50, writing: 50, speaking: 50 }, overall: 50, level: "Developing"
    } : { completed: false, completedAt: null, attempts: 0, scores: null, overall: null, level: null },
    finalMock: { attempts: [] }
  };
}

async function openExam(mode, unlocked) {
  const virtualConsole = new VirtualConsole(); // jsdom intentionally has no media playback.
  const dom = await JSDOM.fromFile("/home/user/Toefl_prep_website/exam.html", {
    url: "http://localhost:8000/exam.html?mode=" + mode,
    resources: "usable",
    runScripts: "dangerously",
    pretendToBeVisual: true,
    virtualConsole: virtualConsole,
    beforeParse(window) {
      window.localStorage.setItem("toefl_trainer_v1", JSON.stringify(seedState(unlocked)));
      window.confirm = () => true;
    }
  });
  await sleep(650);
  return dom;
}

async function playPerfectExam(dom, mode) {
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
  };

  const tasks = [];
  w.EXAM_CONTENT[mode].sections.forEach(section => section.modules.forEach(module => {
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

    const skip = doc.querySelector(".exam-speaking-actions .exam-secondary:not(.hidden)");
    if (skip) await click(skip);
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
  console.log("\n[1] Store readiness and best-star retention");
  {
    const dom = new JSDOM("<body></body>", { url: "http://localhost:8000/", runScripts: "outside-only" });
    const w = dom.window;
    w.eval(fs.readFileSync("js/content.js", "utf8") + "\n;window.__data = { CONTENT, SKILL_ORDER };");
    w.eval(fs.readFileSync("js/store.js", "utf8") + "\n;window.__store = Store;");
    const store = w.__store;
    ok(!store.readiness().unlocked, "final starts locked");
    store.recordPlacement({ reading: 50, listening: 50, writing: 50, speaking: 50 }, 50, "Developing");
    lessonIds.forEach(id => store.completeLesson("reading", id, 10, 1));
    ok(store.readiness().unlocked, "placement + 2 stars in all 12 lessons unlocks final");
    ok(store.overallMastery() === 80, "2 stars in every lesson displays 80% mastery");
    store.completeLesson("reading", "read-words", 10, 5);
    ok(store.lessonStars("read-words") === 2 && store.state.done["read-words"].lastStars === 1, "worse replay keeps best stars but records latest attempt");
    store.completeLesson("writing", "write-email", 10, 0, 0);
    ok(store.state.done["write-email"].lastStars === 1, "a poor productive self-check lowers the latest earned stars");
    store.completeLesson("writing", "write-email", 10, 0, 1);
    ok(store.lessonStars("write-email") === 3, "a strong productive self-check can improve best mastery");
    store.reset();
    store.recordPlacement({ reading: 80, listening: 20, writing: 70, speaking: 60 }, 58, "Developing");
    ok(store.recommendedLessons()[0].skill === "listening", "weakest baseline section is recommended first");
    ["listen-choose", "listen-conversation", "listen-announcement", "listen-talk"].forEach(id => store.completeLesson("listening", id, 10, 0));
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
    ok(result.doc.querySelectorAll(".exam-recommendations li").length === 3, "three recommended lessons shown");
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

  console.log("\n[5] Module timer expires and collects the attempt");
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

  console.log("\n" + (failures ? failures + " FAILURES" : "ALL EXAM TESTS PASSED"));
  process.exit(failures ? 1 : 0);
})().catch(error => { console.error(error); process.exit(1); });
