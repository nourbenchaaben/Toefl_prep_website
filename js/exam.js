/* Level test, guided lessons, mocks, and final-test engine.
   A static, local-only player with module timers, two-stage routing, test-style
   renderers, guided corrections, productive-task self-ratings, and optional consented AI review. */
(() => {
  "use strict";

  const params = new URLSearchParams(location.search);
  const requestedMode = params.get("mode") || (params.get("skill") && params.get("lesson") ? "practice" : "placement");
  const mode = ["placement", "practice", "mock", "mock2", "final"].includes(requestedMode) ? requestedMode : "placement";
  const exam = mode === "practice" ? buildPracticeExam(params.get("skill"), params.get("lesson")) : EXAM_CONTENT[mode];
  const $ = selector => document.querySelector(selector);
  const stage = $("#exam-stage");
  const top = $("#exam-top");
  const footer = $("#exam-footer");
  const progressTrack = $("#exam-progress-track");
  const progressFill = $("#exam-progress-fill");
  const nextBtn = $("#exam-next");
  const progressLabel = $("#exam-progress-label");
  const timerEl = $("#exam-timer");
  const timeLabel = $("#exam-time-label");

  if (!exam) { location.href = "index.html"; return; }
  const activeSkills = exam.activeSkills || exam.sections.map(section => section.id);
  const attemptId = AttemptStore.identity(mode, exam.skillId, exam.lessonId);

  const modules = [];
  exam.sections.forEach((section, sectionIndex) => {
    section.modules.forEach((module, moduleIndex) => {
      modules.push({ section: section, sectionIndex: sectionIndex, module: module, moduleIndex: moduleIndex, screens: null, route: null });
    });
  });

  let answers = {};
  let moduleIndex = 0;
  let screenIndex = 0;
  let current = null;
  let currentEntry = null;
  let moduleTimer = null;
  let moduleDeadline = 0;
  let remaining = 0;
  let transitioning = false;
  let started = false;
  let finished = false;
  let practiceCorrections = [];
  let feedbackActive = false;
  let viewState = "welcome";
  let resumeDraft = null;

  function el(tag, className, html) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (html !== undefined) node.innerHTML = html;
    return node;
  }

  function clearStage() { stage.innerHTML = ""; }
  function showChrome() {
    top.classList.remove("hidden");
    footer.classList.remove("hidden");
    progressTrack.classList.remove("hidden");
  }
  function hideChrome() {
    top.classList.add("hidden");
    footer.classList.add("hidden");
    progressTrack.classList.add("hidden");
  }
  function formatTime(seconds) {
    const safe = Math.max(0, seconds);
    return String(Math.floor(safe / 60)).padStart(2, "0") + ":" + String(safe % 60).padStart(2, "0");
  }
  function setNext(label, disabled) {
    nextBtn.textContent = label || "Continue";
    nextBtn.disabled = !!disabled;
  }
  function announce(text) { $("#exam-announcer").textContent = text; }

  function modeLabel() {
    return ({ placement: "Level test", practice: "Guided lesson", mock: "Mock test 1", mock2: "Mock test 2", final: "Final test" })[mode] || "TOEFL practice";
  }

  function updateTop(entry) {
    $("#exam-mode-badge").textContent = modeLabel();
    $("#exam-section-label").textContent = entry.section.title;
    $("#exam-module-label").textContent = entry.module.title;
  }

  function updateTimer() {
    timerEl.textContent = formatTime(remaining);
    timerEl.classList.toggle("low", remaining <= 60 && remaining > 0);
  }

  function stopModuleTimer() {
    if (moduleTimer) clearInterval(moduleTimer);
    moduleTimer = null;
    moduleDeadline = 0;
  }

  function syncRemaining() {
    if (moduleDeadline) remaining = Math.max(0, Math.ceil((moduleDeadline - Date.now()) / 1000));
    return remaining;
  }

  function moduleTick() {
    syncRemaining();
    updateTimer();
    if (remaining <= 0) {
      stopModuleTimer();
      if (!transitioning && !feedbackActive) {
        transitioning = true;
        finishModule(true);
        transitioning = false;
      }
    }
  }

  function armModuleTimer() {
    // Use a wall-clock deadline so background-tab throttling cannot extend the exam.
    moduleDeadline = Date.now() + remaining * 1000;
    moduleTimer = setInterval(moduleTick, 250);
  }

  function startModuleTimer() {
    stopModuleTimer();
    if (!currentEntry.module.seconds) {
      timeLabel.textContent = "Practice only";
      timerEl.textContent = "Untimed";
      timerEl.classList.remove("low");
      return;
    }
    remaining = currentEntry.module.seconds;
    timeLabel.textContent = "Time remaining";
    updateTimer();
    armModuleTimer();
  }

  function pauseModuleTimer() {
    if (moduleTimer) clearInterval(moduleTimer);
    moduleTimer = null;
    moduleDeadline = 0;
    if (currentEntry && currentEntry.module.seconds) timeLabel.textContent = "Paused for correction";
  }

  function resumeModuleTimer() {
    if (!currentEntry || !currentEntry.module.seconds || remaining <= 0 || feedbackActive) return;
    timeLabel.textContent = "Time remaining";
    updateTimer();
    armModuleTimer();
  }

  function record(screen, result) {
    answers[screen.key] = Object.assign({
      key: screen.key,
      moduleId: screen.moduleId,
      sectionId: screen.sectionId,
      taskId: screen.taskId,
      kind: screen.kind
    }, result);
  }

  function collectCurrent() {
    if (!current || current.collected) return;
    current.collected = true;
    try { current.collect(); } catch (e) { console.error("Could not collect answer", e); }
  }

  function cleanupCurrent() {
    if (!current || current.cleaned) return;
    current.cleaned = true;
    try { current.cleanup(); } catch (e) { console.error("Could not clean up screen", e); }
  }

  function correctionFor(screen) {
    const answer = answers[screen.key];
    if (!answer || !answer.possible) return null;
    let expected = "";
    let given = "No answer";
    let wordErrors = null;
    if (screen.kind === "sentence") {
      const question = screen.question;
      const sentences = screen.task.passage.paragraphs.reduce((all, paragraph) => all.concat(paragraph), []);
      expected = sentences[question.answer] || "Selected sentence";
      given = typeof answer.response === "number" ? sentences[answer.response] || "No answer" : "No answer";
    } else if (screen.kind === "mcq") {
      const question = screen.question;
      expected = question.options[question.answer];
      given = typeof answer.response === "number" ? question.options[answer.response] : "No answer";
    } else if (["choose", "build"].includes(screen.kind)) {
      const item = screen.item;
      expected = screen.kind === "build" ? item.answer.join(" ") : item.options[item.answer];
      if (screen.kind === "build") given = Array.isArray(answer.response) ? answer.response.join(" ") : "No answer";
      else given = typeof answer.response === "number" ? item.options[answer.response] : "No answer";
    } else if (screen.kind === "words") {
      const passage = document.createElement("div");
      passage.innerHTML = screen.task.html;
      const responses = Array.isArray(answer.response) ? answer.response : [];
      const reviews = Array.from(passage.querySelectorAll(".exam-word")).map((word, index) => ({
        prefix: word.textContent,
        expected: word.dataset.answer || "",
        given: String(responses[index] === undefined || responses[index] === null ? "" : responses[index]).trim()
      }));
      expected = reviews.map(review => review.expected).join(", ");
      given = responses.length ? responses.join(", ") : "No answer";
      wordErrors = reviews.filter(review => review.given.toLowerCase() !== review.expected.toLowerCase());
    }
    const correction = {
      taskId: exam.lessonId || officialTaskKey(screen.task),
      title: screen.task.title,
      correct: answer.correct === answer.possible,
      expected: expected,
      given: given
    };
    if (wordErrors) correction.wordErrors = wordErrors;
    return correction;
  }

  function showPracticeFeedback(screen) {
    const feedback = correctionFor(screen);
    const wordsReviewed = screen.kind === "words" && reviewWordsInParagraph(screen);
    feedbackActive = true;
    pauseModuleTimer();
    nextBtn.disabled = true;
    const panel = document.createElement("section");
    panel.className = "practice-feedback";
    panel.setAttribute("role", "status");
    const heading = document.createElement("h3");
    heading.textContent = !feedback ? "Response saved" : feedback.correct ? "Correct" : "Review this correction";
    const result = document.createElement("p");
    result.className = !feedback ? "" : feedback.correct ? "feedback-correct" : "feedback-incorrect";
    result.textContent = !feedback
      ? "Compare your response with the directions and self-check. Optional AI review is available later; this local step does not assign a language score."
      : feedback.correct
        ? "Good work. Check the tip, then continue."
        : wordsReviewed
          ? "Review the red endings in the paragraph. Your answer is struck through; the corrected ending follows the arrow."
          : "Your answer: " + feedback.given + (feedback.expected ? " · Expected: " + feedback.expected : "");
    const tip = document.createElement("p");
    tip.className = "feedback-tip";
    tip.textContent = "TOEFL tip: " + PerformanceAnalyzer.taskTip(exam.lessonId || screen.task.type);
    const cont = document.createElement("button");
    cont.type = "button";
    cont.className = "primary-button";
    cont.textContent = "Continue lesson";
    cont.addEventListener("click", () => {
      if (feedback) practiceCorrections.push(feedback);
      panel.remove();
      feedbackActive = false;
      nextBtn.disabled = false;
      cleanupCurrent();
      const isLast = screenIndex >= currentEntry.screens.length - 1;
      if (!isLast) resumeModuleTimer();
      transitioning = true;
      if (!isLast) {
        screenIndex++;
        showScreen();
      } else {
        finishModule(false);
      }
      transitioning = false;
    });
    panel.append(heading, result, tip, cont);
    $("#exam-stage").appendChild(panel);
    cont.focus();
  }

  function handleNext() {
    if (!current || nextBtn.disabled || transitioning || feedbackActive) return;
    if (!current.validate()) return;
    transitioning = true;
    collectCurrent();
    const screen = current.screen;
    const needsFeedback = mode === "practice" && !["writing-self", "speaking-self", "listen", "interview-intro"].includes(screen.kind);
    if (needsFeedback) {
      transitioning = false;
      showPracticeFeedback(screen);
      return;
    }
    cleanupCurrent();
    if (screenIndex < currentEntry.screens.length - 1) {
      screenIndex++;
      showScreen();
    } else {
      finishModule(false);
    }
    transitioning = false;
  }

  function prepareScreen(screen) {
    current = {
      screen: screen,
      collected: false,
      cleaned: false,
      collect: () => {},
      validate: () => true,
      cleanup: () => { AudioKit.stopAll(); }
    };
    nextBtn.onclick = handleNext;
  }

  function entryScore(entry) {
    const results = Object.values(answers).filter(answer => answer.moduleId === entry.module.id && answer.possible > 0);
    const possible = results.reduce((sum, answer) => sum + answer.possible, 0);
    const correct = results.reduce((sum, answer) => sum + (answer.correct || 0), 0);
    return possible ? correct / possible : 0;
  }

  function expandTasks(tasks, entry) {
    const screens = [];
    const base = { moduleId: entry.module.id, sectionId: entry.section.id };
    tasks.forEach(task => {
      const taskBase = Object.assign({ taskId: task.id, task: task }, base);
      const add = (kind, suffix, extra) => {
        const screen = Object.assign({ kind: kind, key: entry.module.id + ":" + task.id + ":" + suffix }, taskBase, extra || {});
        screens.push(screen);
      };
      switch (task.type) {
        case "complete-words":
          add("words", "text");
          break;
        case "reading":
          task.questions.forEach((question, index) => add(question.type === "sentence" ? "sentence" : "mcq", "q" + index, { question: question, questionIndex: index }));
          break;
        case "listen-choose":
          task.items.forEach((item, index) => add("choose", "i" + index, { item: item, itemIndex: index }));
          break;
        case "listening":
          add("listen", "audio", { counts: false });
          task.questions.forEach((question, index) => add("mcq", "q" + index, { question: question, questionIndex: index }));
          break;
        case "build-sentence":
          task.items.forEach((item, index) => add("build", "i" + index, { item: item, itemIndex: index }));
          break;
        case "email":
          add("email", "response");
          break;
        case "discussion":
          add("discussion", "response");
          break;
        case "listen-repeat":
          task.sentences.forEach((sentence, index) => add("repeat", "s" + index, { sentence: sentence, sentenceIndex: index }));
          break;
        case "interview":
          add("interview-intro", "intro", { counts: false });
          task.questions.forEach((question, index) => add("interview", "q" + index, { question: question, questionIndex: index }));
          break;
        case "writing-self":
          add("writing-self", "review", { counts: false });
          break;
        case "speaking-self":
          add("speaking-self", "review", { counts: false });
          break;
      }
    });
    return screens;
  }

  function prepareEntry(entry) {
    if (entry.screens) return;
    let tasks = entry.module.tasks.slice();
    if (entry.module.variantTasks) {
      const index = modules.indexOf(entry);
      const previous = index > 0 ? modules[index - 1] : null;
      const computedRoute = previous && previous.section.id === entry.section.id && entryScore(previous) >= 0.60 ? "challenge" : "standard";
      const route = ["standard", "challenge"].includes(entry.route) ? entry.route : computedRoute;
      entry.route = route;
      tasks = tasks.concat(entry.module.variantTasks[route] || []);
    }
    entry.screens = expandTasks(tasks, entry);
  }

  function updateProgress() {
    const screens = currentEntry.screens;
    const screen = screens[screenIndex];
    const counted = screens.filter(item => item.counts !== false);
    const position = counted.indexOf(screen);
    if (screen.counts === false) {
      progressLabel.textContent = screen.kind === "listen" ? "Listen once" : screen.kind === "interview-intro" ? "Interview directions" : "Practice self-check";
    } else if (["words", "email", "discussion"].includes(screen.kind)) {
      progressLabel.textContent = screen.task.title;
    } else {
      progressLabel.textContent = `Question ${position + 1} of ${counted.length}`;
    }
    progressFill.style.width = ((screenIndex + 1) / screens.length * 100) + "%";
  }

  function showScreen() {
    viewState = "screen";
    cleanupCurrent();
    const screen = currentEntry.screens[screenIndex];
    prepareScreen(screen);
    clearStage();
    showChrome();
    updateTop(currentEntry);
    updateProgress();
    document.title = (screen.task.title || currentEntry.section.title) + " · TOEFL Trainer";
    announce(screen.task.title || currentEntry.section.title);

    switch (screen.kind) {
      case "words": renderWords(screen); break;
      case "mcq":
      case "sentence": renderMCQ(screen); break;
      case "choose": renderChoose(screen); break;
      case "listen": renderListen(screen); break;
      case "build": renderBuild(screen); break;
      case "email": renderEmail(screen); break;
      case "discussion": renderDiscussion(screen); break;
      case "repeat": renderRepeat(screen); break;
      case "interview-intro": renderInterviewIntro(screen); break;
      case "interview": renderInterview(screen); break;
      case "writing-self": renderWritingSelf(screen); break;
      case "speaking-self": renderSpeakingSelf(screen); break;
      default: setNext("Continue", false);
    }
    if (resumeDraft && resumeDraft.key === screen.key && ["email", "discussion"].includes(screen.kind)) {
      const textarea = stage.querySelector(".exam-write-box");
      if (textarea) {
        textarea.value = resumeDraft.response || "";
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
    resumeDraft = null;
  }

  function taskDirections(task) {
    return ({
      "complete-words": "Read the whole paragraph. Type only the missing letters for each blank; use context, tense, and word form. " + (task.instruction || ""),
      reading: "Read the passage and answer every question. Use the question to locate evidence. If a question asks you to select a sentence, click one sentence in the stated paragraph.",
      "listen-choose": "Listen to each short statement or question once, then choose the most appropriate response from the four options. You must play the audio before continuing.",
      listening: "Listen to the recording once; it cannot be replayed. You may take notes on paper. Continue to the questions only after the audio ends or the fallback appears.",
      "build-sentence": "Read the prompt, then tap the words in a grammatical order to build an appropriate reply. Use every word exactly once and check the subject and verb.",
      email: "Write an email for the situation. Include a suitable greeting and closing, cover every bullet point, and make any requested action clear. The word count is a guide.",
      discussion: "Read the professor’s question and both classmate posts. Write your own contribution of at least 100 words, state your position, refer to a classmate, and give a specific example.",
      "listen-repeat": "Listen to each sentence once, then repeat it exactly with clear rhythm and intonation. Allow microphone access or use the spoken-answer fallback, then complete the self-rating.",
      interview: "Listen to each interviewer question once. There is no preparation time; answer directly with a reason and example within the 45-second response timer.",
      "writing-self": "This untimed website self-check is not an official test screen. Compare your response with the prompt and rate each listed criterion honestly.",
      "speaking-self": "This untimed website self-check is not an official test screen. Rate clarity, fluency, vocabulary, grammar, and topic development honestly."
    })[task.type] || "Read the directions and complete the task before continuing.";
  }

  function showDirection() {
    viewState = "directions";
    resumeDraft = null;
    cleanupCurrent();
    stopModuleTimer();
    current = null;
    currentEntry = modules[moduleIndex];
    prepareEntry(currentEntry);
    clearStage();
    showChrome();
    updateTop(currentEntry);
    progressFill.style.width = "0%";
    progressLabel.textContent = "Directions";
    timeLabel.textContent = currentEntry.module.seconds ? "Module time" : "Practice only";
    timerEl.textContent = currentEntry.module.seconds ? formatTime(currentEntry.module.seconds) : "Untimed";
    timerEl.classList.remove("low");

    const card = el("section", "exam-direction-card");
    card.appendChild(el("div", "exam-direction-section", currentEntry.section.title));
    card.appendChild(el("h1", "", currentEntry.module.title));
    const intro = currentEntry.moduleIndex === 0 ? currentEntry.section.intro : "Continue when you are ready. Once you begin, you cannot return to the previous module.";
    card.appendChild(el("p", "", intro));
    card.appendChild(el("h2", "exam-directions-heading", "Exercise directions"));
    const list = el("ul", "exam-direction-list exam-task-directions");
    const directedTasks = [...new Map(currentEntry.screens.map(screen => [screen.task.id, screen.task])).values()];
    directedTasks.forEach(task => {
      const item = el("li");
      item.appendChild(el("strong", "", task.title + ": "));
      item.appendChild(document.createTextNode(taskDirections(task)));
      list.appendChild(item);
    });
    card.appendChild(list);
    const notes = {
      reading: "Unanswered items are scored as incorrect when time expires. Read each question before searching the passage.",
      listening: "Each recording plays only once. Notes on paper are allowed; do not refresh or leave during audio.",
      writing: "Cover every required point. The review screen offers optional AI feedback or a self-rating; both are unofficial website additions.",
      speaking: "There is no preparation time. Allow microphone access or use the fallback; each prompt plays once. Optional AI transcription and assessment are available at review."
    };
    if (notes[currentEntry.section.id]) card.appendChild(el("p", "exam-note", notes[currentEntry.section.id]));
    if (currentEntry.module.variantTasks) card.appendChild(el("p", "exam-route-note", "Your second module has been selected from your Module 1 performance."));
    if (currentEntry.module.practiceOnly) card.appendChild(el("div", "exam-disclaimer", "This untimed review is added by the practice website. It is not part of the official TOEFL test. Optional AI feedback and self-ratings are unofficial; content is sent only when you tap an AI button."));
    stage.appendChild(card);
    setNext(currentEntry.module.seconds ? "Start module" : "Start self-check", false);
    nextBtn.onclick = () => { nextBtn.disabled = true; startModule(currentEntry); };
  }

  function startModule(entry, resume) {
    currentEntry = entry;
    prepareEntry(entry);
    screenIndex = resume && Number.isInteger(resume.screenIndex) ? Math.max(0, Math.min(entry.screens.length - 1, resume.screenIndex)) : 0;
    showChrome();
    if (resume) {
      stopModuleTimer();
      if (!entry.module.seconds) {
        remaining = 0;
        timeLabel.textContent = "Practice only";
        timerEl.textContent = "Untimed";
        timerEl.classList.remove("low");
      } else {
        const savedRemaining = Number(resume.remaining);
        remaining = Math.max(1, Math.min(entry.module.seconds, Number.isFinite(savedRemaining) ? Math.ceil(savedRemaining) : entry.module.seconds));
        timeLabel.textContent = "Time remaining · resumed";
        updateTimer();
        armModuleTimer();
      }
    } else startModuleTimer();
    showScreen();
  }

  function collectUnansweredScreens() {
    if (!currentEntry || !currentEntry.screens) return;
    currentEntry.screens.forEach(screen => {
      if (answers[screen.key]) return;
      const base = { correct: 0, possible: 0, answered: false, response: null };
      if (["mcq", "sentence", "choose", "build"].includes(screen.kind)) base.possible = 1;
      if (screen.kind === "words") base.possible = (screen.task.html.match(/class=["']exam-word["']/g) || []).length;
      if (screen.kind === "repeat") { base.self = 0; base.taskType = "repeat"; base.prompt = screen.sentence; base.recording = null; }
      if (screen.kind === "interview") { base.taskType = "interview"; base.prompt = screen.question; base.recording = null; }
      if (screen.kind === "email" || screen.kind === "discussion") {
        base.response = ""; base.words = 0; base.taskType = screen.kind; base.prompt = writingPrompt(screen.task);
      }
      if (screen.kind === "writing-self") base.selfRatings = {};
      if (screen.kind === "speaking-self") base.selfRatings = {};
      record(screen, base);
    });
  }

  function finishModule(timedOut) {
    viewState = "moduleComplete";
    feedbackActive = false;
    collectCurrent();
    if (timedOut) collectUnansweredScreens();
    cleanupCurrent();
    stopModuleTimer();
    current = null;
    const entry = currentEntry;
    const isLast = moduleIndex >= modules.length - 1;
    const nextEntry = isLast ? null : modules[moduleIndex + 1];
    clearStage();
    showChrome();
    updateTop(entry);
    timeLabel.textContent = timedOut ? "Time expired" : "Module complete";
    timerEl.textContent = "--:--";
    timerEl.classList.remove("low");
    progressLabel.textContent = "Module complete";
    progressFill.style.width = "100%";

    const card = el("section", "exam-direction-card");
    card.appendChild(el("div", "exam-direction-section", entry.section.title));
    card.appendChild(el("h1", "", timedOut ? "Time is up" : isLast ? "You have reached the end" : nextEntry.section.id !== entry.section.id ? entry.section.title + " complete" : "Module complete"));
    card.appendChild(el("p", "", timedOut
      ? "Your current answer was collected. Continue to the next module; you cannot return to this one."
      : isLast ? "Continue to view your unofficial practice results." : nextEntry.section.id !== entry.section.id ? "The next section is " + nextEntry.section.title + ". Read the directions before you begin." : "Continue to the next module when you are ready."));
    stage.appendChild(card);
    setNext(isLast ? "View results" : "Continue", false);
    nextBtn.onclick = () => {
      nextBtn.disabled = true;
      if (isLast) finishExam();
      else { moduleIndex++; showDirection(); }
    };
  }

  /* ---------- shared renderers ---------- */
  function transcriptElement(transcript) {
    const box = el("div", "exam-transcript");
    if (Array.isArray(transcript)) {
      transcript.forEach(line => {
        if (Array.isArray(line)) box.appendChild(el("p", "", "<b>" + line[0] + ":</b> " + line[1]));
        else box.appendChild(el("p", "", line));
      });
    } else if (transcript) box.appendChild(el("p", "", transcript));
    return box;
  }

  function createOncePlayer(options) {
    const state = { attempted: false, done: false, failed: false, active: true };
    const button = el("button", "exam-audio-button", "▶ Play audio once");
    button.type = "button";
    const status = el("div", "exam-audio-status", options.note || "The recording can be played only once.");
    const changed = () => { if (state.active && options.onChange) options.onChange(); };
    const succeeded = () => {
      if (!state.active || state.failed || state.done) return;
      state.done = true;
      button.textContent = "✓ Played once";
      status.textContent = "Recording complete. Continue when you are ready.";
      if (options.onDone) options.onDone();
      changed();
    };
    const failed = () => {
      if (!state.active || state.failed || state.done) return;
      state.failed = true;
      button.textContent = "⚠ Audio unavailable";
      status.textContent = "The audio could not be played. Use the displayed fallback or tell a proctor on the real test.";
      if (options.onFail) options.onFail();
      changed();
    };
    button.addEventListener("click", async () => {
      if (state.attempted || !state.active) return;
      state.attempted = true;
      button.disabled = true;
      button.textContent = "🔊 Playing…";
      status.textContent = "Playing once — listen carefully.";
      if (options.onStart) options.onStart();
      try {
        if (options.src) {
          const result = await AudioKit.playClip(options.src, succeeded, failed);
          if (result === false) failed();
        } else {
          const ok = await AudioKit.speak(options.tts || "", { gender: options.gender || "female", rate: options.rate || 0.97 });
          if (ok) succeeded(); else failed();
        }
      } catch (e) { failed(); }
    });
    return {
      state: state,
      button: button,
      status: status,
      cleanup: () => { state.active = false; AudioKit.stopAll(); }
    };
  }

  function buildPassage(passage, sentenceQuestion, onSentence) {
    const box = el("article", "exam-passage");
    if (passage.title) box.appendChild(el("h2", "exam-passage-title", passage.title));
    if (passage.html) {
      const content = el("div", "", passage.html);
      box.appendChild(content);
      return box;
    }
    let flatIndex = 0;
    (passage.paragraphs || []).forEach((sentences, paragraphIndex) => {
      const paragraph = el("p");
      sentences.forEach(sentence => {
        const index = flatIndex++;
        if (sentenceQuestion && sentenceQuestion.paragraph === paragraphIndex) {
          const button = el("button", "exam-sentence", sentence + " ");
          button.type = "button";
          button.dataset.index = index;
          button.addEventListener("click", () => onSentence(index, button));
          paragraph.appendChild(button);
        } else {
          paragraph.appendChild(el("span", "exam-static-sentence", sentence + " "));
        }
      });
      box.appendChild(paragraph);
    });
    return box;
  }

  function renderMCQ(screen) {
    const task = screen.task;
    const question = screen.question;
    let selected = null;
    stage.appendChild(el("h1", "exam-title", task.title));
    const split = el("div", "exam-split" + (task.type === "listening" ? " listening-split" : ""));
    const left = el("div");
    const right = el("section", "exam-question-panel");

    if (task.passage) {
      left.appendChild(buildPassage(task.passage, screen.kind === "sentence" ? question : null, (index, button) => {
        selected = index;
        stage.querySelectorAll(".exam-sentence").forEach(node => node.classList.remove("selected"));
        button.classList.add("selected");
        setNext("Continue", false);
      }));
    } else if (task.type === "listening") {
      const person = el("div", "exam-person-zone");
      person.appendChild(el("div", "exam-person small", task.avatar || "🎧"));
      person.appendChild(el("p", "exam-once-note", "The recording has already been played once. You may use paper notes."));
      left.appendChild(person);
    }
    right.appendChild(el("div", "exam-question", question.q));

    if (screen.kind === "sentence") {
      right.appendChild(el("p", "exam-instruction", "Select one sentence in the passage, then continue."));
      const status = el("p", "exam-note", "No sentence selected.");
      right.appendChild(status);
      const originalSelect = left.querySelector(".exam-sentence");
      // Update the status through the same delegated click path.
      left.addEventListener("click", event => {
        if (event.target.classList.contains("exam-sentence")) status.textContent = "Sentence selected. You can change it before continuing.";
      });
      if (!originalSelect) status.textContent = "No selectable sentence was found in this passage.";
    } else {
      const options = el("div", "exam-options");
      question.options.forEach((option, index) => {
        const label = el("label", "exam-option");
        const radio = el("input");
        radio.type = "radio";
        radio.name = screen.key;
        radio.value = index;
        radio.addEventListener("change", () => {
          selected = index;
          options.querySelectorAll(".exam-option").forEach(node => node.classList.remove("selected"));
          label.classList.add("selected");
          setNext("Continue", false);
        });
        label.appendChild(radio);
        label.appendChild(el("span", "", option));
        options.appendChild(label);
      });
      right.appendChild(options);
    }

    split.appendChild(left);
    split.appendChild(right);
    stage.appendChild(split);
    setNext("Continue", true);
    current.validate = () => selected !== null;
    current.collect = () => record(screen, {
      correct: selected !== null && selected === question.answer ? 1 : 0,
      possible: 1,
      answered: selected !== null,
      response: selected
    });
  }

  function reviewWordsInParagraph(screen) {
    const answer = answers[screen.key];
    const passage = stage.querySelector(".exam-words-passage");
    if (!answer || !Array.isArray(answer.response) || !passage) return false;
    const words = Array.from(passage.querySelectorAll(".exam-word"));
    if (!words.length || words.length !== answer.response.length) return false;
    words.forEach((word, index) => {
      const expected = word.dataset.answer || "";
      const given = String(answer.response[index] === undefined || answer.response[index] === null ? "" : answer.response[index]).trim();
      const isCorrect = given.toLowerCase() === expected.toLowerCase();
      const input = word.querySelector(".exam-letter-input");
      // Keep the collector's referenced input synchronized during a resumed review.
      if (input) {
        input.value = given;
        input.remove();
      }
      word.classList.add("exam-word-reviewed");
      const review = el("span", "exam-word-review " + (isCorrect ? "is-correct" : "is-incorrect"));
      if (isCorrect) {
        review.textContent = expected;
      } else {
        const visual = el("span", "exam-word-visual");
        visual.setAttribute("aria-hidden", "true");
        visual.append(
          el("span", "exam-word-given", given || "blank"),
          el("span", "exam-word-arrow", " → "),
          el("span", "exam-word-expected", expected)
        );
        review.appendChild(visual);
        review.appendChild(el("span", "exam-sr-only", " Your answer: " + (given || "blank") + ". Correct ending: " + expected + "."));
        review.title = "Your answer: " + (given || "blank") + " · Correct ending: " + expected;
      }
      word.appendChild(review);
    });
    return true;
  }

  function renderWords(screen) {
    const task = screen.task;
    const wrap = el("section", "exam-words-wrap");
    wrap.appendChild(el("h1", "exam-title", task.title));
    wrap.appendChild(el("p", "exam-subtitle", task.instruction));
    const passage = el("div", "exam-words-passage", task.html);
    wrap.appendChild(passage);
    stage.appendChild(wrap);
    const inputs = [];
    passage.querySelectorAll(".exam-word").forEach(word => {
      const answer = word.dataset.answer || "";
      const input = el("input", "exam-letter-input");
      input.type = "text";
      input.autocomplete = "off";
      input.autocapitalize = "off";
      input.spellcheck = false;
      input.maxLength = Math.max(1, answer.length);
      input.style.width = Math.max(42, answer.length * 10 + 18) + "px";
      input.setAttribute("aria-label", "Missing letters after " + word.textContent);
      word.appendChild(input);
      inputs.push({ input: input, answer: answer });
    });
    setNext("Continue", false);
    current.collect = () => {
      const values = inputs.map(item => item.input.value.trim());
      const correct = inputs.reduce((sum, item, index) => sum + (values[index].toLowerCase() === item.answer.toLowerCase() ? 1 : 0), 0);
      record(screen, { correct: correct, possible: inputs.length, answered: values.some(Boolean), response: values });
    };
  }

  function renderChoose(screen) {
    const task = screen.task;
    const item = screen.item;
    let selected = null;
    let player;
    stage.appendChild(el("h1", "exam-title", task.title));
    const split = el("div", "exam-split listening-split");
    const person = el("div", "exam-person-zone");
    person.appendChild(el("div", "exam-person", item.avatar || "🧑‍🎓"));
    const right = el("section", "exam-question-panel");
    right.appendChild(el("div", "exam-question", "Choose the most appropriate response."));
    const options = el("div", "exam-options");

    function updateNext() {
      setNext("Continue", !(selected !== null && player && (player.state.done || player.state.failed)));
    }
    item.options.forEach((option, index) => {
      const label = el("label", "exam-option");
      const radio = el("input");
      radio.type = "radio";
      radio.name = screen.key;
      radio.value = index;
      radio.addEventListener("change", () => {
        selected = index;
        options.querySelectorAll(".exam-option").forEach(node => node.classList.remove("selected"));
        label.classList.add("selected");
        updateNext();
      });
      label.appendChild(radio);
      label.appendChild(el("span", "", option));
      options.appendChild(label);
    });
    right.appendChild(options);
    player = createOncePlayer({
      src: item.audio,
      tts: item.tts,
      transcript: item.transcript,
      gender: item.gender || "male",
      onChange: updateNext,
      onFail: () => { if (item.transcript) person.appendChild(transcriptElement(item.transcript)); }
    });
    person.appendChild(player.button);
    person.appendChild(player.status);
    split.appendChild(person);
    split.appendChild(right);
    stage.appendChild(split);
    updateNext();
    current.validate = () => selected !== null && (player.state.done || player.state.failed);
    current.collect = () => record(screen, {
      correct: selected !== null && selected === item.answer ? 1 : 0,
      possible: 1,
      answered: selected !== null,
      response: selected
    });
    current.cleanup = player.cleanup;
  }

  function renderListen(screen) {
    const task = screen.task;
    let player;
    const card = el("section", "exam-listen-card");
    card.appendChild(el("h1", "exam-title", task.title));
    card.appendChild(el("div", "exam-person", task.avatar || "🎧"));
    card.appendChild(el("p", "exam-instruction", "Listen to the recording. It plays once; you may take notes on paper."));
    function updateNext() { setNext("Continue to questions", !(player && (player.state.done || player.state.failed))); }
    player = createOncePlayer({
      src: task.audio,
      tts: task.tts || (Array.isArray(task.transcript) ? task.transcript.map(line => Array.isArray(line) ? line[1] : line).join(" ") : task.transcript),
      gender: "male",
      rate: 0.98,
      onChange: updateNext,
      onFail: () => { card.appendChild(transcriptElement(task.transcript)); }
    });
    card.appendChild(player.button);
    card.appendChild(player.status);
    stage.appendChild(card);
    updateNext();
    current.validate = () => player.state.done || player.state.failed;
    current.collect = () => record(screen, { correct: 0, possible: 0, answered: player.state.done });
    current.cleanup = player.cleanup;
  }

  function renderBuild(screen) {
    const item = screen.item;
    const placed = [];
    stage.appendChild(el("h1", "exam-title", screen.task.title));
    const wrap = el("section", "exam-build-wrap");
    const prompt = el("div", "exam-build-prompt");
    prompt.appendChild(el("div", "exam-build-avatar", "🧑‍🎓"));
    prompt.appendChild(el("div", "exam-build-bubble", item.prompt));
    wrap.appendChild(prompt);
    const answerZone = el("div", "exam-answer-zone");
    answerZone.setAttribute("aria-label", "Your sentence");
    const bank = el("div", "exam-token-bank");
    bank.setAttribute("aria-label", "Word bank");
    wrap.appendChild(answerZone);
    wrap.appendChild(bank);
    wrap.appendChild(el("p", "exam-build-help", "Drag words or tap them to place them. Tap a placed word to return it."));
    stage.appendChild(wrap);

    function makeToken(token, index, isPlaced) {
      const button = el("button", "exam-token" + (isPlaced ? " placed" : ""), token);
      button.type = "button";
      button.draggable = true;
      button.dataset.index = index;
      button.addEventListener("click", () => {
        if (isPlaced) placed.splice(placed.indexOf(index), 1);
        else if (!placed.includes(index)) placed.push(index);
        renderTokens();
      });
      button.addEventListener("dragstart", event => {
        if (event.dataTransfer) {
          event.dataTransfer.setData("text/plain", String(index));
          event.dataTransfer.effectAllowed = "move";
        }
        button.classList.add("dragging");
      });
      button.addEventListener("dragend", () => button.classList.remove("dragging"));
      return button;
    }

    function renderTokens() {
      answerZone.innerHTML = "";
      bank.innerHTML = "";
      placed.forEach(index => answerZone.appendChild(makeToken(item.tokens[index], index, true)));
      item.tokens.forEach((token, index) => { if (!placed.includes(index)) bank.appendChild(makeToken(token, index, false)); });
      setNext("Continue", placed.length !== item.tokens.length);
    }

    answerZone.addEventListener("dragover", event => { event.preventDefault(); });
    answerZone.addEventListener("drop", event => {
      event.preventDefault();
      const index = Number(event.dataTransfer ? event.dataTransfer.getData("text/plain") : NaN);
      if (Number.isInteger(index) && item.tokens[index] !== undefined && !placed.includes(index)) { placed.push(index); renderTokens(); }
    });
    bank.addEventListener("dragover", event => { event.preventDefault(); });
    bank.addEventListener("drop", event => {
      event.preventDefault();
      const index = Number(event.dataTransfer ? event.dataTransfer.getData("text/plain") : NaN);
      if (placed.includes(index)) { placed.splice(placed.indexOf(index), 1); renderTokens(); }
    });
    renderTokens();
    current.validate = () => placed.length === item.tokens.length;
    current.collect = () => {
      const built = placed.map(index => item.tokens[index]);
      const correct = built.length === item.answer.length && built.every((token, index) => token === item.answer[index]);
      record(screen, { correct: correct ? 1 : 0, possible: 1, answered: built.length > 0, response: built });
    };
  }

  function wordCount(value) { return value.trim() ? value.trim().split(/\s+/).length : 0; }

  function writingPrompt(task) {
    if (task.type === "discussion") {
      return {
        course: task.course,
        professor: task.professor,
        question: task.question,
        posts: (task.posts || []).map(post => ({ name: post.name, text: post.text }))
      };
    }
    return { situation: task.situation, bullets: task.bullets || [], to: task.to, subject: task.subject };
  }

  function writingResponse(screen, discussion) {
    const task = screen.task;
    stage.appendChild(el("h1", "exam-title", task.title));
    const split = el("div", "exam-split");
    const prompt = el("section", "exam-writing-prompt");
    const response = el("section", "exam-response-card");
    if (!discussion) {
      prompt.appendChild(el("h3", "", "Your situation"));
      prompt.appendChild(el("p", "", task.situation));
      prompt.appendChild(el("h3", "", "In your email, do the following:"));
      const list = el("ul");
      task.bullets.forEach(bullet => list.appendChild(el("li", "", bullet)));
      prompt.appendChild(list);
      prompt.appendChild(el("p", "exam-instruction", "Use a greeting, a clear request, and a closing. Aim for a concise, complete response."));
    } else {
      prompt.appendChild(el("h3", "", task.course));
      const prof = el("div", "exam-prof-question");
      prof.appendChild(el("b", "", "👩‍🏫 " + task.professor));
      prof.appendChild(el("p", "", task.question));
      prompt.appendChild(prof);
      task.posts.forEach((post, index) => {
        const row = el("div", "exam-discussion-post");
        row.appendChild(el("div", "exam-post-avatar", index === 0 ? "🧑‍🎓" : "👩‍🎓"));
        const body = el("div");
        body.appendChild(el("b", "", post.name));
        body.appendChild(el("p", "", post.text));
        row.appendChild(body);
        prompt.appendChild(row);
      });
      prompt.appendChild(el("p", "exam-instruction", "Express and support your opinion and make a contribution. An effective response contains at least 100 words."));
    }

    const meta = el("div", "exam-response-meta");
    meta.innerHTML = discussion
      ? "<b>To:</b> Class discussion<br><b>Subject:</b> Your response"
      : "<b>To:</b> " + task.to + "<br><b>Subject:</b> " + task.subject;
    response.appendChild(meta);
    response.appendChild(el("div", "exam-write-toolbar", "<span>Cut</span><span>Paste</span><span>Word Count</span>"));
    const textarea = el("textarea", "exam-write-box");
    textarea.placeholder = discussion ? "Write your discussion post here…" : "Write your email here…";
    textarea.setAttribute("aria-label", discussion ? "Your discussion response" : "Your email response");
    response.appendChild(textarea);
    const count = el("div", "exam-word-count", "Word Count: 0");
    response.appendChild(count);
    response.appendChild(el("p", "exam-instruction ai-review-note", "Optional AI feedback is available on the untimed review screen. Nothing is sent unless you explicitly tap the AI feedback button."));
    textarea.addEventListener("input", () => {
      const words = wordCount(textarea.value);
      count.textContent = "Word Count: " + words + (discussion && words < 100 ? " · aim for at least 100" : discussion ? " ✓" : "");
      count.classList.toggle("ok", discussion && words >= 100);
    });
    split.appendChild(prompt);
    split.appendChild(response);
    stage.appendChild(split);
    setNext("Submit and continue", false);
    current.collect = () => record(screen, {
      correct: 0,
      possible: 0,
      answered: !!textarea.value.trim(),
      response: textarea.value,
      words: wordCount(textarea.value),
      taskType: discussion ? "discussion" : "email",
      prompt: writingPrompt(task)
    });
  }

  function renderEmail(screen) { writingResponse(screen, false); }
  function renderDiscussion(screen) { writingResponse(screen, true); }

  function responseClock(seconds) {
    const box = el("div", "exam-response-time hidden");
    box.appendChild(el("div", "exam-response-head", "RESPONSE TIME"));
    const clock = el("div", "exam-response-clock", formatTime(seconds));
    box.appendChild(clock);
    return { box: box, clock: clock };
  }

  function renderRepeat(screen) {
    const task = screen.task;
    let player;
    let recorder = null;
    let stopTimer = null;
    let lastUrl = null;
    let recording = null;
    let selfRating = null;
    let answered = false;
    let alive = true;
    let ratingBuilt = false;
    const layout = el("section", "exam-speaking-layout");
    layout.appendChild(el("h1", "exam-title", task.title));
    if (screen.sentenceIndex === 0) layout.appendChild(el("p", "exam-scenario", task.scenario));
    layout.appendChild(el("div", "exam-repeat-visual", task.visual || "🗣️"));
    const status = el("p", "exam-instruction", "Listen once, then repeat the sentence exactly. The 10-second response timer starts when you tap Record.");
    layout.appendChild(status);
    const clock = responseClock(10);
    layout.appendChild(clock.box);
    const actions = el("div", "exam-speaking-actions");
    const recordBtn = el("button", "exam-record-button hidden", "🎙 Record response");
    recordBtn.type = "button";
    const stopBtn = el("button", "exam-secondary exam-stop-button hidden", "Stop recording");
    stopBtn.type = "button";
    const skipBtn = el("button", "exam-secondary hidden", "Continue without recording");
    skipBtn.type = "button";
    actions.appendChild(recordBtn);
    actions.appendChild(stopBtn);
    actions.appendChild(skipBtn);
    layout.appendChild(actions);
    const playback = el("div");
    layout.appendChild(playback);
    const rating = el("div", "exam-self-rating hidden");
    rating.appendChild(el("p", "exam-instruction", "Practice self-check: how closely did you repeat the sentence?"));
    layout.appendChild(rating);
    const transcript = el("div", "hidden");
    layout.appendChild(transcript);

    function showResponse() {
      if (!alive) return;
      clock.box.classList.remove("hidden");
      recordBtn.classList.remove("hidden");
      skipBtn.classList.remove("hidden");
    }
    function showRating() {
      if (!alive) return;
      answered = true;
      recordBtn.classList.add("hidden");
      stopBtn.classList.add("hidden");
      skipBtn.classList.add("hidden");
      rating.classList.remove("hidden");
      if (ratingBuilt) return;
      ratingBuilt = true;
      [["Missed", 0], ["Close", 1], ["Perfect", 2]].forEach(pair => {
        const button = el("button", "exam-rate-button", pair[0]);
        button.type = "button";
        button.addEventListener("click", () => {
          selfRating = pair[1];
          rating.querySelectorAll(".exam-rate-button").forEach(node => node.classList.remove("selected"));
          button.classList.add("selected");
          setNext("Continue", false);
        });
        rating.appendChild(button);
      });
    }
    async function stopRecording() {
      if (!recorder) return;
      const activeRecorder = recorder;
      recorder = null;
      if (stopTimer) clearTimeout(stopTimer);
      stopTimer = null;
      try {
        const saved = await activeRecorder.stop();
        if (!alive) {
          if (saved && saved.url && URL.revokeObjectURL) URL.revokeObjectURL(saved.url);
          return;
        }
        recording = typeof saved === "string" ? { url: saved, blob: null, mimeType: "", durationMs: 0 } : saved;
        lastUrl = recording.url;
        answered = true;
        stopBtn.classList.add("hidden");
        status.textContent = "✓ Response recorded. Play it back, request AI feedback at review, or rate your repetition.";
        playback.innerHTML = "";
        const audio = el("audio", "exam-playback");
        audio.controls = true;
        audio.src = lastUrl;
        playback.appendChild(audio);
        showRating();
      } catch (e) {
        if (alive) {
          stopBtn.classList.add("hidden");
          status.textContent = "Recording could not be saved. Respond aloud and continue with the self-check.";
          showRating();
        }
      }
    }

    player = createOncePlayer({
      tts: screen.sentence,
      gender: "female",
      rate: 0.95,
      onDone: showResponse,
      onFail: () => {
        transcript.innerHTML = "";
        transcript.appendChild(transcriptElement(screen.sentence));
        transcript.classList.remove("hidden");
        showResponse();
      }
    });
    layout.insertBefore(player.button, clock.box);
    layout.insertBefore(player.status, clock.box);
    stage.appendChild(layout);

    recordBtn.addEventListener("click", async () => {
      if (recorder || !alive) return;
      recordBtn.disabled = true;
      status.textContent = "Requesting microphone…";
      try {
        recorder = await AudioKit.startRecording(10000, tick => { if (alive) clock.clock.textContent = formatTime(Math.max(0, 10 - tick)); });
        if (!alive) { recorder.stop(); return; }
        status.textContent = "● Recording… repeat the sentence now.";
        recordBtn.classList.add("hidden");
        stopBtn.classList.remove("hidden");
        skipBtn.classList.add("hidden");
        stopTimer = setTimeout(stopRecording, 10200);
      } catch (e) {
        recordBtn.classList.add("hidden");
        stopBtn.classList.add("hidden");
        skipBtn.classList.add("hidden");
        status.textContent = "🎤 Microphone unavailable — repeat aloud, then rate yourself.";
        showRating();
      }
    });
    stopBtn.addEventListener("click", stopRecording);
    skipBtn.addEventListener("click", () => { status.textContent = "Respond aloud, then complete the practice self-check."; showRating(); });
    setNext("Continue", true);
    current.validate = () => selfRating !== null;
    current.collect = () => record(screen, {
      correct: 0, possible: 0, answered: answered, self: selfRating === null ? 0 : selfRating,
      sentenceIndex: screen.sentenceIndex, taskType: "repeat", prompt: screen.sentence,
      recording: recording && recording.blob ? { blob: recording.blob, mimeType: recording.mimeType, durationMs: recording.durationMs } : null
    });
    current.cleanup = () => {
      alive = false;
      if (stopTimer) clearTimeout(stopTimer);
      if (recorder) { try { recorder.stop(); } catch (e) {} recorder = null; }
      player.cleanup();
      if (lastUrl && URL.revokeObjectURL) URL.revokeObjectURL(lastUrl);
    };
  }

  function renderInterviewIntro(screen) {
    const task = screen.task;
    const card = el("section", "exam-direction-card");
    card.appendChild(el("h1", "", task.title));
    card.appendChild(el("h2", "exam-passage-title", task.scenario.title));
    card.appendChild(el("p", "", task.scenario.text));
    card.appendChild(el("p", "", "The interviewer will ask " + task.questions.length + " questions. You have up to 45 seconds for each answer. Start speaking naturally; there is no preparation time."));
    stage.appendChild(card);
    setNext("Start interview", false);
    current.collect = () => record(screen, { correct: 0, possible: 0, answered: true });
  }

  function renderInterview(screen) {
    const task = screen.task;
    let player;
    let recorder = null;
    let stopTimer = null;
    let lastUrl = null;
    let recording = null;
    let answered = false;
    let alive = true;
    const layout = el("section", "exam-speaking-layout");
    layout.appendChild(el("h1", "exam-title", task.title));
    const video = el("div", "exam-video-frame", task.avatar || "👩‍💼");
    layout.appendChild(video);
    const status = el("p", "exam-instruction", "Listen to the question once, then answer naturally. You may finish before the 45-second limit.");
    layout.appendChild(status);
    const clock = responseClock(45);
    layout.appendChild(clock.box);
    const actions = el("div", "exam-speaking-actions");
    const recordBtn = el("button", "exam-record-button hidden", "🎙 Record answer");
    recordBtn.type = "button";
    const stopBtn = el("button", "exam-secondary exam-stop-button hidden", "Stop recording");
    stopBtn.type = "button";
    const skipBtn = el("button", "exam-secondary hidden", "Answer aloud / skip recording");
    skipBtn.type = "button";
    actions.appendChild(recordBtn); actions.appendChild(stopBtn); actions.appendChild(skipBtn);
    layout.appendChild(actions);
    const playback = el("div");
    layout.appendChild(playback);
    const transcript = el("div", "hidden");
    layout.appendChild(transcript);

    function showResponse() {
      if (!alive) return;
      clock.box.classList.remove("hidden");
      recordBtn.classList.remove("hidden");
      skipBtn.classList.remove("hidden");
    }
    async function stopRecording() {
      if (!recorder) return;
      const activeRecorder = recorder;
      recorder = null;
      if (stopTimer) clearTimeout(stopTimer);
      stopTimer = null;
      try {
        const saved = await activeRecorder.stop();
        if (!alive) {
          if (saved && saved.url && URL.revokeObjectURL) URL.revokeObjectURL(saved.url);
          return;
        }
        recording = typeof saved === "string" ? { url: saved, blob: null, mimeType: "", durationMs: 0 } : saved;
        lastUrl = recording.url;
        answered = true;
        status.textContent = "✓ Answer recorded. Continue, or request transcription and AI feedback at review.";
        recordBtn.classList.add("hidden");
        stopBtn.classList.add("hidden");
        skipBtn.classList.add("hidden");
        playback.innerHTML = "";
        const audio = el("audio", "exam-playback");
        audio.controls = true;
        audio.src = lastUrl;
        playback.appendChild(audio);
        setNext("Continue", false);
      } catch (e) {
        if (alive) {
          answered = true;
          stopBtn.classList.add("hidden");
          status.textContent = "Recording could not be saved. Continue with your spoken answer.";
          setNext("Continue", false);
        }
      }
    }

    player = createOncePlayer({
      tts: screen.question,
      gender: "male",
      rate: 0.98,
      onDone: () => { showResponse(); video.classList.remove("speaking"); },
      onFail: () => {
        transcript.innerHTML = "";
        transcript.appendChild(transcriptElement(screen.question));
        transcript.classList.remove("hidden");
        showResponse();
        video.classList.remove("speaking");
      },
      onStart: () => video.classList.add("speaking"),
      onChange: () => { if (player && (player.state.done || player.state.failed)) video.classList.remove("speaking"); }
    });
    layout.insertBefore(player.button, clock.box);
    layout.insertBefore(player.status, clock.box);
    stage.appendChild(layout);

    recordBtn.addEventListener("click", async () => {
      if (recorder || !alive) return;
      recordBtn.disabled = true;
      status.textContent = "Requesting microphone…";
      try {
        recorder = await AudioKit.startRecording(45000, tick => { if (alive) clock.clock.textContent = formatTime(Math.max(0, 45 - tick)); });
        if (!alive) { recorder.stop(); return; }
        status.textContent = "● Recording… answer the question now.";
        recordBtn.classList.add("hidden");
        stopBtn.classList.remove("hidden");
        skipBtn.classList.add("hidden");
        stopTimer = setTimeout(stopRecording, 45200);
      } catch (e) {
        answered = true;
        recordBtn.classList.add("hidden");
        skipBtn.classList.add("hidden");
        status.textContent = "🎤 Microphone unavailable — answer aloud, then continue.";
        setNext("Continue", false);
      }
    });
    stopBtn.addEventListener("click", stopRecording);
    skipBtn.addEventListener("click", () => {
      answered = true;
      recordBtn.classList.add("hidden");
      skipBtn.classList.add("hidden");
      status.textContent = "Answer aloud, then continue to the next question.";
      setNext("Continue", false);
    });
    setNext("Continue", true);
    current.validate = () => answered;
    current.collect = () => record(screen, {
      correct: 0, possible: 0, answered: answered, questionIndex: screen.questionIndex,
      taskType: "interview", prompt: screen.question,
      recording: recording && recording.blob ? { blob: recording.blob, mimeType: recording.mimeType, durationMs: recording.durationMs } : null
    });
    current.cleanup = () => {
      alive = false;
      if (stopTimer) clearTimeout(stopTimer);
      if (recorder) { try { recorder.stop(); } catch (e) {} recorder = null; }
      player.cleanup();
      if (lastUrl && URL.revokeObjectURL) URL.revokeObjectURL(lastUrl);
    };
  }

  const ratingLabels = ["0 — No ratable response", "1 — Limited", "2 — Basic", "3 — Developing", "4 — Effective", "5 — Highly effective"];
  function ratingSelect(id) {
    const select = el("select");
    select.id = id;
    const placeholder = el("option", "", "Choose a rating");
    placeholder.value = "";
    select.appendChild(placeholder);
    ratingLabels.forEach((label, value) => {
      const option = el("option", "", label);
      option.value = value;
      select.appendChild(option);
    });
    return select;
  }

  function renderAIResult(result, kind) {
    const feedback = result.feedback || {};
    const card = el("article", "ai-feedback-result");
    const head = el("div", "ai-feedback-head");
    head.appendChild(el("h4", "", kind === "writing" ? "AI writing feedback" : "AI Speaking feedback"));
    if (typeof feedback.overall === "number") head.appendChild(el("span", "ai-overall", feedback.overall + "/5"));
    card.appendChild(head);
    card.appendChild(el("p", "ai-unofficial", "AI-assisted and unofficial — not an official ETS score. AI can make mistakes; compare this feedback with the prompt and official rubrics."));
    if (feedback.summary) card.appendChild(el("p", "", feedback.summary));
    if (result.transcription) {
      const transcript = el("details", "ai-transcript");
      transcript.appendChild(el("summary", "", "Show AI transcription"));
      transcript.appendChild(el("p", "", result.transcription));
      card.appendChild(transcript);
    }
    if (typeof result.repeatAccuracy === "number") card.appendChild(el("p", "ai-accuracy", "Word-match estimate: " + result.repeatAccuracy + "%. This deterministic comparison supplements the AI rating for Listen and Repeat."));
    if (result.delivery) card.appendChild(el("p", "fine-print", "Recorded duration: " + result.delivery.durationSeconds + " seconds. " + result.delivery.limit));
    if (Array.isArray(feedback.criteria) && feedback.criteria.length) {
      const criteria = el("div", "ai-criteria");
      feedback.criteria.forEach(criterion => {
        const row = el("div", "ai-criterion");
        row.appendChild(el("strong", "", criterion.label + (typeof criterion.score === "number" ? ": " + criterion.score + "/5" : "")));
        if (criterion.feedback) row.appendChild(el("p", "", criterion.feedback));
        criteria.appendChild(row);
      });
      card.appendChild(criteria);
    }
    if (Array.isArray(feedback.strengths) && feedback.strengths.length) {
      card.appendChild(el("h5", "", "Strengths"));
      const list = el("ul");
      feedback.strengths.forEach(item => list.appendChild(el("li", "", item)));
      card.appendChild(list);
    }
    if (Array.isArray(feedback.corrections) && feedback.corrections.length) {
      card.appendChild(el("h5", "", "Corrections"));
      feedback.corrections.forEach(correction => {
        const row = el("div", "ai-correction");
        if (correction.original) row.appendChild(el("p", "", "Original: " + correction.original));
        if (correction.suggestion) row.appendChild(el("p", "", "Suggestion: " + correction.suggestion));
        if (correction.explanation) row.appendChild(el("p", "", correction.explanation));
        card.appendChild(row);
      });
    }
    if (Array.isArray(feedback.tips) && feedback.tips.length) {
      card.appendChild(el("h5", "", "What to improve next"));
      const list = el("ul");
      feedback.tips.forEach(item => list.appendChild(el("li", "", item)));
      card.appendChild(list);
    }
    if (feedback.improvedResponse) {
      const rewrite = el("details", "ai-rewrite");
      rewrite.appendChild(el("summary", "", "Show AI-suggested rewrite"));
      rewrite.appendChild(el("p", "", feedback.improvedResponse));
      card.appendChild(rewrite);
    }
    card.appendChild(el("p", "fine-print", "When AI feedback is available, its 0–5 rating is used for this unofficial practice estimate. Otherwise, your self-rating is used."));
    return card;
  }

  function createAIPanel(config) {
    const answer = config.answer;
    const kind = config.kind;
    const panel = el("section", "ai-feedback-panel");
    panel.appendChild(el("h4", "", config.label));
    const hasResponse = kind === "writing" ? !!(answer && answer.response && answer.response.trim()) : !!(answer && answer.recording && answer.recording.blob);
    const note = kind === "writing"
      ? "Sends this writing response to the configured AI provider only when you tap. Provider usage may incur costs."
      : "Sends this recording for transcription and assessment only when you tap. Avoid sensitive information; provider usage may incur costs.";
    panel.appendChild(el("p", "ai-privacy-note", note));
    const button = el("button", "exam-secondary ai-feedback-button", kind === "writing" ? "Send response for AI feedback" : "Send recording for transcription & AI feedback");
    button.type = "button";
    const status = el("div", "ai-feedback-status", hasResponse ? "Optional. Your local self-check remains available if AI is not configured." : kind === "writing" ? "No written response was saved for this task." : "No recording was saved. Use the local self-check or record the response next time.");
    const hasExisting = !!(answer && answer.aiResult && answer.aiFeedback);
    button.disabled = !hasResponse || hasExisting;
    panel.appendChild(button);
    panel.appendChild(status);
    if (hasExisting) {
      button.textContent = "✓ AI feedback received";
      status.textContent = "Restored from this device's saved attempt. This feedback was not sent again.";
      panel.appendChild(renderAIResult(answer.aiResult, kind));
    }
    if (!hasResponse || hasExisting) return panel;
    button.addEventListener("click", async () => {
      if (button.disabled) return;
      button.disabled = true;
      button.textContent = kind === "writing" ? "Requesting AI writing feedback…" : "Uploading for transcription & assessment…";
      status.classList.remove("error");
      status.textContent = kind === "writing" ? "Sending only this response for AI feedback…" : "Sending only this recording for transcription and assessment…";
      try {
        const result = kind === "writing"
          ? await AIFeedback.requestWriting({ taskType: config.taskType, prompt: answer.prompt, response: answer.response })
          : await AIFeedback.requestSpeaking({ taskType: config.taskType, prompt: answer.prompt, recording: answer.recording });
        answer.aiFeedback = result.feedback;
        answer.aiResult = result;
        if (config.onSuccess) config.onSuccess(result);
        button.textContent = "✓ AI feedback received";
        status.textContent = "Feedback received. Review it critically before using the rating.";
        panel.appendChild(renderAIResult(result, kind));
      } catch (error) {
        button.disabled = false;
        button.textContent = "Try AI feedback again";
        status.classList.add("error");
        status.textContent = (error && error.message ? error.message : "AI feedback failed.") + " Your response and local self-check are still available.";
      }
    });
    return panel;
  }

  function renderWritingSelf(screen) {
    const task = screen.task;
    const saved = answers[screen.key];
    const ratings = Object.assign({}, saved && saved.selfRatings ? saved.selfRatings : {});
    const written = Object.values(answers).filter(answer => ["email", "discussion"].includes(answer.kind));
    const nextLabel = mode === "practice" ? "View lesson results" : "Continue to Speaking";
    const hasAI = itemId => {
      const related = written.filter(answer => answer.kind === itemId);
      return related.length > 0 && related.every(answer => answer.aiFeedback && Number.isFinite(answer.aiFeedback.overall));
    };
    const ready = item => (ratings[item.id] !== null && ratings[item.id] !== undefined) || hasAI(item.id);
    const updateNext = () => setNext(nextLabel, !task.items.every(ready));
    stage.appendChild(el("h1", "exam-title", task.title));
    stage.appendChild(el("p", "exam-subtitle", "Optional AI feedback is available below. If you do not request it or AI is unavailable, your own rubric rating is used. All ratings are unofficial."));
    const card = el("section", "exam-self-card");
    task.items.forEach(item => {
      const box = el("div", "exam-self-item");
      box.appendChild(el("h3", "", item.label));
      box.appendChild(el("p", "", item.hint));
      const related = written.filter(answer => answer.kind === item.id);
      if (related.length) {
        related.forEach((answer, index) => box.appendChild(createAIPanel({
          answer: answer, kind: "writing", taskType: item.id,
          label: item.label + " · response " + (index + 1), onSuccess: updateNext
        })));
      } else {
        box.appendChild(createAIPanel({ answer: null, kind: "writing", taskType: item.id, label: item.label }));
      }
      const label = el("label", "", "Fallback self-rating (used when AI feedback is unavailable)");
      label.htmlFor = screen.key + "-" + item.id;
      box.appendChild(label);
      const select = ratingSelect(label.htmlFor);
      if (ratings[item.id] !== null && ratings[item.id] !== undefined) select.value = String(ratings[item.id]);
      select.addEventListener("change", () => {
        ratings[item.id] = select.value === "" ? null : Number(select.value);
        updateNext();
      });
      box.appendChild(select);
      box.appendChild(el("div", "exam-rubric-scale", "<span>0</span><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span>"));
      card.appendChild(box);
    });
    stage.appendChild(card);
    updateNext();
    current.validate = () => task.items.every(ready);
    current.collect = () => record(screen, { correct: 0, possible: 0, answered: true, selfRatings: Object.assign({}, ratings) });
  }

  function renderSpeakingSelf(screen) {
    const task = screen.task;
    const spoken = Object.values(answers).filter(answer => ["repeat", "interview"].includes(answer.kind));
    const interview = spoken.filter(answer => answer.kind === "interview");
    const saved = answers[screen.key];
    let rating = saved && saved.selfRatings && Number.isFinite(saved.selfRatings.interview) ? saved.selfRatings.interview : null;
    const nextLabel = mode === "practice" ? "View lesson results" : "View results";
    const hasAI = () => interview.length > 0 && interview.every(answer => answer.aiFeedback && Number.isFinite(answer.aiFeedback.overall));
    const updateNext = () => setNext(nextLabel, interview.length > 0 && rating === null && !hasAI());
    stage.appendChild(el("h1", "exam-title", task.title));
    stage.appendChild(el("p", "exam-subtitle", "Request AI transcription and assessment only for recordings you choose to send. Local self-ratings remain available as a fallback; all AI feedback is unofficial."));
    const card = el("section", "exam-self-card");
    spoken.forEach((answer, index) => {
      const box = el("div", "exam-self-item");
      const number = answer.taskType === "repeat" ? (answer.sentenceIndex || 0) + 1 : (answer.questionIndex || 0) + 1;
      const label = (answer.taskType === "repeat" ? "Listen and Repeat" : "Interview") + " · response " + (number || index + 1);
      box.appendChild(createAIPanel({
        answer: answer, kind: "speaking", taskType: answer.taskType, label: label, onSuccess: updateNext
      }));
      card.appendChild(box);
    });
    if (!spoken.length) card.appendChild(el("p", "exam-note", "No Speaking responses were saved in this attempt."));
    if (interview.length) {
      const box = el("div", "exam-self-item");
      const label = el("label", "", "Fallback overall interview rating (used when AI feedback is unavailable)");
      label.htmlFor = screen.key + "-interview";
      box.appendChild(label);
      box.appendChild(el("p", "", "Consider all interview answers together. Listen & Repeat ratings were entered after each sentence."));
      const select = ratingSelect(label.htmlFor);
      if (rating !== null) select.value = String(rating);
      select.addEventListener("change", () => {
        rating = select.value === "" ? null : Number(select.value);
        updateNext();
      });
      box.appendChild(select);
      box.appendChild(el("div", "exam-rubric-scale", "<span>0</span><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span>"));
      card.appendChild(box);
    }
    stage.appendChild(card);
    updateNext();
    current.validate = () => interview.length === 0 || rating !== null || hasAI();
    current.collect = () => record(screen, {
      correct: 0, possible: 0, answered: true,
      selfRatings: interview.length ? { interview: rating } : {}
    });
  }

  /* ---------- scoring + results ---------- */
  function levelFor(score) {
    if (score >= 85) return "Advanced";
    if (score >= 70) return "High intermediate";
    if (score >= 55) return "Intermediate";
    if (score >= 40) return "Developing";
    return "Foundation";
  }

  function objectiveRatio(results) {
    const possible = results.reduce((sum, result) => sum + (result.possible || 0), 0);
    const correct = results.reduce((sum, result) => sum + (result.correct || 0), 0);
    return { possible: possible, correct: correct, ratio: possible ? correct / possible : null };
  }

  function productiveAverage(items, selfRating) {
    const fallback = Number.isFinite(selfRating) ? selfRating : null;
    if (!items.length) return fallback;
    const ratings = items.map(item => item.aiFeedback && Number.isFinite(item.aiFeedback.overall) ? item.aiFeedback.overall : fallback).filter(rating => rating !== null);
    return ratings.length ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length : null;
  }

  function computeScores() {
    const results = Object.values(answers);
    const scores = {};
    ["reading", "listening"].forEach(skill => {
      const objective = objectiveRatio(results.filter(result => result.sectionId === skill && result.possible > 0));
      scores[skill] = objective.ratio === null ? 0 : Math.round(objective.ratio * 100);
    });

    const writingResults = results.filter(result => result.sectionId === "writing");
    const build = objectiveRatio(writingResults.filter(result => result.kind === "build"));
    const writingSelf = writingResults.find(result => result.kind === "writing-self");
    let writingWeighted = 0;
    let writingWeight = 0;
    if (build.ratio !== null) { writingWeighted += build.ratio * 100 * 0.4; writingWeight += 0.4; }
    ["email", "discussion"].forEach(taskId => {
      const selfRating = writingSelf && writingSelf.selfRatings ? writingSelf.selfRatings[taskId] : null;
      const rating = productiveAverage(writingResults.filter(result => result.kind === taskId), selfRating);
      if (rating !== null && rating !== undefined) {
        const weight = 0.3;
        writingWeighted += rating / 5 * 100 * weight;
        writingWeight += weight;
      }
    });
    scores.writing = writingWeight ? Math.round(writingWeighted / writingWeight) : 0;

    const speakingResults = results.filter(result => result.sectionId === "speaking");
    const repeats = speakingResults.filter(result => result.kind === "repeat");
    const speakingSelf = speakingResults.find(result => result.kind === "speaking-self");
    let speakingWeighted = 0;
    let speakingWeight = 0;
    if (repeats.length) {
      const repeatAverage = repeats.reduce((sum, result) => {
        const aiRating = result.aiFeedback && Number.isFinite(result.aiFeedback.overall) ? result.aiFeedback.overall / 5 * 2 : null;
        return sum + (aiRating !== null ? aiRating : (result.self || 0));
      }, 0) / repeats.length;
      speakingWeighted += repeatAverage / 2 * 100 * 0.5;
      speakingWeight += 0.5;
    }
    const selfInterviewRating = speakingSelf && speakingSelf.selfRatings ? speakingSelf.selfRatings.interview : null;
    const interviewRating = productiveAverage(speakingResults.filter(result => result.kind === "interview"), selfInterviewRating);
    if (interviewRating !== null && interviewRating !== undefined) {
      speakingWeighted += interviewRating / 5 * 100 * 0.5;
      speakingWeight += 0.5;
    }
    scores.speaking = speakingWeight ? Math.round(speakingWeighted / speakingWeight) : 0;

    Object.keys(scores).forEach(skill => { if (!activeSkills.includes(skill)) delete scores[skill]; });
    const gradedSkills = activeSkills.filter(skill => Object.prototype.hasOwnProperty.call(scores, skill));
    const overall = Math.round(gradedSkills.reduce((sum, skill) => sum + scores[skill], 0) / Math.max(1, gradedSkills.length));
    const aiUsed = results.some(result => result.aiFeedback && Number.isFinite(result.aiFeedback.overall));
    return { scores: scores, overall: overall, level: levelFor(overall), aiUsed: aiUsed };
  }

  function recommendationsFor(scores) {
    const needFor = skill => (100 - Store.sectionMastery(skill)) * 0.65 + (100 - (scores[skill] == null ? 50 : scores[skill])) * 0.35;
    return SKILL_ORDER.reduce((all, skill) => all.concat(CONTENT[skill].lessons.map(lesson => ({ skill: skill, lesson: lesson }))), []).sort((a, b) => {
      const delta = needFor(b.skill) - needFor(a.skill);
      return delta || (Store.lessonScore(a.lesson.id) || 0) - (Store.lessonScore(b.lesson.id) || 0);
    });
  }

  function renderResults(result, stored) {
    hideChrome();
    stopModuleTimer();
    cleanupCurrent();
    current = null;
    started = false;
    clearStage();
    const wrap = el("section", "exam-results");
    const resultName = ({ placement: "Level test", practice: "Guided lesson", mock: "Mock test 1", mock2: "Mock test 2", final: "Final test" })[mode];
    const header = el("header", "exam-results-header");
    header.appendChild(el("div", "exam-eyebrow", resultName + " complete"));
    header.appendChild(el("h1", "", mode === "placement" ? "Your starting level" : mode === "final" ? "Your final grade and level" : "Your practice results"));
    header.appendChild(el("p", "", mode === "placement" ? "Use this baseline to choose your practice order. Retake it later if you want a fresh starting point." : mode === "final" ? "Compare your final result with the level-test baseline and use the corrections below for your next study plan." : "Review the corrections and TOEFL tips, then continue with the recommended practice."));
    const overall = el("div", "exam-overall");
    overall.appendChild(el("b", "", result.overall + "%"));
    overall.appendChild(el("span", "", result.level + " · unofficial practice level" + (result.aiUsed ? " · includes AI-assisted ratings" : "")));
    header.appendChild(overall);
    wrap.appendChild(header);

    const grid = el("div", "exam-score-grid");
    activeSkills.forEach(skill => {
      const score = result.scores[skill] || 0;
      const card = el("article", "exam-score-card");
      const head = el("div", "exam-score-head");
      head.appendChild(el("h3", "", SKILL_META[skill].icon + " " + SKILL_META[skill].name));
      head.appendChild(el("b", "", score + "%"));
      card.appendChild(head);
      card.appendChild(el("div", "exam-score-level", levelFor(score)));
      const track = el("div", "exam-score-track");
      const fill = el("div", "exam-score-fill");
      fill.style.width = score + "%";
      track.appendChild(fill);
      card.appendChild(track);
      const baseline = Store.state.placement.scores;
      if (mode !== "placement" && mode !== "practice" && baseline && baseline[skill] != null) {
        const delta = score - baseline[skill];
        card.appendChild(el("div", "exam-comparison", `Placement ${baseline[skill]}% · ${delta >= 0 ? "+" : ""}${delta} points`));
      }
      grid.appendChild(card);
    });
    wrap.appendChild(grid);

    const recommendations = recommendationsFor(result.scores).filter(entry => mode !== "practice" || entry.skill === exam.skillId).slice(0, 3);
    const recBox = el("section", "exam-recommendations");
    recBox.appendChild(el("h2", "", mode === "placement" ? "Your recommended practice order" : "What to practice next"));
    const list = el("ol");
    recommendations.forEach(entry => {
      const item = el("li");
      const link = el("a", "exam-link", SKILL_META[entry.skill].name + " · " + entry.lesson.title);
      link.href = `exam.html?mode=practice&skill=${entry.skill}&lesson=${entry.lesson.id}`;
      item.appendChild(link);
      const score = Store.lessonScore(entry.lesson.id);
      item.appendChild(el("span", "", score === null ? " — Not started" : ` — Best lesson score ${score}%`));
      list.appendChild(item);
    });
    recBox.appendChild(list);
    wrap.appendChild(recBox);

    const analysis = PerformanceAnalyzer.analyze(Store.state, stored ? null : result);
    const analysisBox = el("section", "exam-recommendations performance-analysis");
    analysisBox.appendChild(el("h2", "", "On-device performance analysis"));
    analysisBox.appendChild(el("p", "", analysis.summary + (analysis.delta === null ? "" : ` Latest full-test change from baseline: ${analysis.delta >= 0 ? "+" : ""}${analysis.delta} points.`)));
    const tipList = el("ul");
    analysis.tips.forEach(text => tipList.appendChild(el("li", "", text)));
    analysisBox.appendChild(tipList);
    analysisBox.appendChild(el("p", "exam-disclaimer", "This analyzer is rule-based and separate from optional AI feedback. Neither source is an official ETS grade or band prediction."));
    wrap.appendChild(analysisBox);

    const corrections = result.corrections || [];
    if (corrections.length) {
      const correctionBox = el("section", "exam-recommendations correction-review");
      correctionBox.appendChild(el("h2", "", "Correction review"));
      corrections.slice(0, 12).forEach(correction => {
        const item = el("article", "correction-item");
        item.appendChild(el("h3", "", (correction.correct ? "✓ " : "↻ ") + correction.title));
        if (!correction.correct && Array.isArray(correction.wordErrors) && correction.wordErrors.length) {
          const reviewLine = el("p", "exam-results-word-corrections");
          correction.wordErrors.forEach((error, index) => {
            if (index) reviewLine.appendChild(document.createTextNode("; "));
            const review = el("span", "exam-results-word-correction");
            review.appendChild(document.createTextNode(error.prefix));
            review.appendChild(el("span", "exam-word-given", error.given || "blank"));
            review.appendChild(el("span", "exam-word-arrow", " → "));
            review.appendChild(el("span", "exam-word-expected", error.expected));
            review.title = "Your answer: " + error.prefix + (error.given || "blank") + " · Correct word: " + error.prefix + error.expected;
            reviewLine.appendChild(review);
          });
          item.appendChild(reviewLine);
          item.appendChild(el("p", "fine-print", "Only the corrected endings are shown in red; your answer is struck through."));
        } else if (!correction.correct) {
          item.appendChild(el("p", "", "Your answer: " + correction.given + (correction.expected ? " · Expected: " + correction.expected : "")));
        }
        item.appendChild(el("p", "feedback-tip", "TOEFL tip: " + PerformanceAnalyzer.taskTip(correction.taskId)));
        correctionBox.appendChild(item);
      });
      wrap.appendChild(correctionBox);
    }

    const aiAnswers = stored ? [] : Object.values(answers).filter(answer => answer.aiResult);
    if (aiAnswers.length) {
      const aiBox = el("section", "exam-recommendations ai-results-review");
      aiBox.appendChild(el("h2", "", "AI feedback from this attempt"));
      aiBox.appendChild(el("p", "fine-print", "Expand a response to review its AI feedback. Responses, recordings, and AI reviews stay in memory during the attempt. If you choose Save and exit, they are stored only in this browser until you finish, discard, replace, or reset the checkpoint."));
      aiAnswers.forEach((answer, index) => {
        const details = el("details", "ai-result-summary");
        const rating = answer.aiFeedback && Number.isFinite(answer.aiFeedback.overall) ? " · " + answer.aiFeedback.overall + "/5" : "";
        details.appendChild(el("summary", "", (answer.taskType || answer.kind) + " · response " + (index + 1) + rating));
        details.appendChild(renderAIResult(answer.aiResult, answer.sectionId === "writing" ? "writing" : "speaking"));
        aiBox.appendChild(details);
      });
      wrap.appendChild(aiBox);
    }
    wrap.appendChild(el("div", "exam-disclaimer", exam.disclaimer + " Percentages are practice indicators, not converted ETS scores."));

    const actions = el("div", "exam-results-actions");
    if (recommendations.length) {
      const start = el("a", "exam-next", mode === "placement" ? "Start recommended practice" : "Practice a recommended lesson");
      start.href = `exam.html?mode=practice&skill=${recommendations[0].skill}&lesson=${recommendations[0].lesson.id}`;
      actions.appendChild(start);
    }
    const home = el("a", mode === "placement" ? "exam-secondary" : "exam-next", "Back to study plan");
    home.href = "index.html";
    actions.appendChild(home);
    const retake = el("a", "exam-secondary", "Retake " + resultName.toLowerCase());
    retake.href = "exam.html?mode=" + mode + (mode === "practice" ? `&skill=${exam.skillId}&lesson=${exam.lessonId}` : "");
    actions.appendChild(retake);
    if (["mock", "mock2"].includes(mode) && Store.readiness().finalUnlocked) {
      const finalLink = el("a", "exam-next", "Continue to final test");
      finalLink.href = "exam.html?mode=final";
      actions.appendChild(finalLink);
    }
    wrap.appendChild(actions);
    stage.appendChild(wrap);
    document.title = "Results · TOEFL Trainer";
    announce("Exam results ready");
  }

  function finishExam() {
    if (finished) return;
    viewState = "results";
    resumeDraft = null;
    finished = true;
    collectCurrent();
    cleanupCurrent();
    stopModuleTimer();
    const result = computeScores();
    result.corrections = mode === "practice" ? practiceCorrections.slice() : correctionsForResults();
    if (mode === "practice") result.skillId = exam.skillId;
    if (mode === "placement") {
      result.isBaseline = true;
      Store.recordPlacement(result.scores, result.overall, result.level, result.corrections, result.aiUsed);
    } else if (mode === "practice") Store.recordPracticeResult(exam.skillId, exam.lessonId, result);
    else if (mode === "final") Store.recordFinalMock(result.scores, result.overall, result.level, result.corrections, result.aiUsed);
    else Store.recordMock(mode, result.scores, result.overall, result.level, result.corrections, result.aiUsed);
    AttemptStore.remove(attemptId);
    renderResults(result, false);
  }

  function allTasks() {
    const tasks = [];
    exam.sections.forEach(section => section.modules.forEach(module => {
      tasks.push.apply(tasks, module.tasks || []);
      if (module.variantTasks) Object.values(module.variantTasks).forEach(variant => tasks.push.apply(tasks, variant));
    }));
    return tasks;
  }

  function officialTaskKey(task) {
    if (task.type === "complete-words") return "read-words";
    if (task.type === "reading") return task.id.includes("academic") ? "read-academic" : "read-daily";
    if (task.type === "listening") {
      if (task.id.includes("conversation")) return "listen-conversation";
      if (task.id.includes("announcement")) return "listen-announcement";
      return "listen-talk";
    }
    return ({
      "listen-choose": "listen-choose",
      "build-sentence": "build-sentence",
      email: "write-email",
      discussion: "write-discussion",
      "listen-repeat": "speak-repeat",
      interview: "speak-interview"
    })[task.type] || task.type;
  }

  function correctionsForResults() {
    const corrections = [];
    modules.forEach(entry => (entry.screens || []).forEach(screen => {
      const answer = answers[screen.key];
      if (!answer || !answer.possible) return;
      const correction = correctionFor(screen);
      if (correction) corrections.push(correction);
    }));
    return corrections;
  }

  function renderLocked() {
    hideChrome();
    clearStage();
    const readiness = Store.readiness();
    const isFinal = mode === "final";
    const wrap = el("section", "exam-welcome");
    const card = el("div", "exam-welcome-card");
    card.appendChild(el("div", "exam-eyebrow", isFinal ? "Step 4 · Final test" : "Step 3 · Mock tests"));
    card.appendChild(el("h1", "", isFinal ? "Complete your preparation first" : "Build your baseline first"));
    card.appendChild(el("p", "exam-welcome-lead", isFinal ? "The final test unlocks after the level test, at least one mock, and a best score of 70% or higher in every lesson. These are website study goals, not official ETS requirements." : "Mock tests unlock after the level test and four completed guided lessons. You can keep practicing and retake lessons to improve your scores."));
    const list = el("ul", "exam-lock-list");
    list.appendChild(el("li", "", (readiness.placementDone ? "✓" : "○") + " Level test completed"));
    if (isFinal) {
      list.appendChild(el("li", "", (readiness.mockDone ? "✓" : "○") + " At least one mock test completed"));
      list.appendChild(el("li", "", (readiness.qualified === readiness.total ? "✓" : "○") + ` Lessons with a best score of 70%+: ${readiness.qualified}/${readiness.total}`));
    } else {
      list.appendChild(el("li", "", (readiness.completed >= 4 ? "✓" : "○") + ` Guided lessons completed: ${Math.min(readiness.completed, 4)}/4`));
    }
    card.appendChild(list);
    const actions = el("div", "exam-welcome-actions");
    const practice = el("a", "exam-next", "Go to guided practice");
    practice.href = "index.html#practice";
    actions.appendChild(practice);
    const home = el("a", "exam-secondary", "Dashboard");
    home.href = "index.html";
    actions.appendChild(home);
    card.appendChild(actions);
    wrap.appendChild(card);
    stage.appendChild(wrap);
  }

  function showWelcome() {
    started = false;
    finished = false;
    feedbackActive = false;
    resumeDraft = null;
    viewState = "welcome";
    hideChrome();
    stopModuleTimer();
    cleanupCurrent();
    current = null;
    clearStage();
    const readiness = Store.readiness();
    if ((mode === "final" && !readiness.finalUnlocked) || (["mock", "mock2"].includes(mode) && !readiness.mockUnlocked)) { renderLocked(); return; }
    if (mode === "placement" && params.get("view") === "results" && Store.state.placement.completed) {
      renderResults(Store.state.placement, true);
      return;
    }
    const saved = AttemptStore.get(attemptId);
    const tasks = allTasks().filter(task => !["writing-self", "speaking-self"].includes(task.type));
    const taskTypes = new Set(tasks.map(officialTaskKey));
    const seconds = exam.sections.reduce((sum, section) => sum + section.modules.reduce((moduleSum, module) => moduleSum + (module.seconds || 0), 0), 0);
    const wrap = el("section", "exam-welcome");
    const card = el("div", "exam-welcome-card");
    const stepLabel = ({ placement: "Step 1 · Baseline", practice: "Step 2 · Guided lesson", mock: "Step 3 · Mock test", mock2: "Step 3 · Mock test", final: "Step 4 · Final test" })[mode];
    card.appendChild(el("div", "exam-eyebrow", stepLabel));
    card.appendChild(el("h1", "", exam.title));
    card.appendChild(el("p", "exam-welcome-lead", exam.description));
    const facts = el("div", "exam-facts");
    [[String(activeSkills.length), activeSkills.length === 1 ? "skill" : "sections"], [seconds ? String(Math.round(seconds / 60)) + " min" : "Untimed", "maximum timed modules"], [String(taskTypes.size), taskTypes.size === 1 ? "task type" : "task types"]].forEach(fact => {
      const box = el("div", "exam-fact");
      box.appendChild(el("b", "", fact[0]));
      box.appendChild(el("span", "", fact[1]));
      facts.appendChild(box);
    });
    card.appendChild(facts);
    card.appendChild(el("div", "exam-disclaimer", exam.disclaimer));
    if (saved) {
      const note = el("p", "exam-note");
      note.textContent = "Saved on this device: " + (saved.answerCount || 0) + " completed answers" +
        (saved.savedAt ? " · " + new Date(saved.savedAt).toLocaleString() : "") +
        ". The timer is paused until you resume. Starting new replaces this checkpoint.";
      card.appendChild(note);
    }
    const actions = el("div", "exam-welcome-actions");
    const startLabel = ({ placement: "Begin level test", practice: "Begin guided lesson", mock: "Begin mock test 1", mock2: "Begin mock test 2", final: "Begin final test" })[mode];
    const start = el("button", "exam-next", saved ? "Start new attempt" : startLabel);
    start.type = "button";
    start.id = "exam-start";
    start.addEventListener("click", startExam);
    actions.appendChild(start);
    if (saved) {
      const resume = el("button", "exam-secondary", "Resume saved attempt");
      resume.type = "button";
      resume.id = "exam-resume";
      resume.addEventListener("click", resumeExam);
      actions.insertBefore(resume, start);
    }
    if (mode === "placement" && Store.state.placement.completed) {
      const view = el("a", "exam-secondary", "View latest results");
      view.href = "exam.html?mode=placement&view=results";
      actions.appendChild(view);
    }
    const home = el("a", "exam-secondary", "Back to dashboard");
    home.href = "index.html";
    actions.appendChild(home);
    card.appendChild(actions);
    wrap.appendChild(card);
    stage.appendChild(wrap);
    document.title = exam.title + " · TOEFL Trainer";
    if (saved && params.get("resume") === "1") resumeExam();
  }

  function startExam() {
    if (started) return;
    if (AttemptStore.get(attemptId) && !confirm("Start a new attempt and replace the saved checkpoint for this exam? Your saved answers in that checkpoint will be removed.")) return;
    AttemptStore.remove(attemptId);
    answers = {};
    practiceCorrections = [];
    feedbackActive = false;
    resumeDraft = null;
    modules.forEach(entry => { entry.screens = null; entry.route = null; });
    moduleIndex = 0;
    screenIndex = 0;
    finished = false;
    started = true;
    showDirection();
  }

  function buildCheckpoint() {
    if (!currentEntry) throw new Error("CHECKPOINT_INVALID");
    let draft = null;
    if (viewState === "screen" && current) {
      if (feedbackActive) collectCurrent();
      else {
        try { current.collect(); } catch (e) { console.error("Could not collect the current draft", e); }
      }
    }
    const savedAnswers = Object.assign({}, answers);
    if (viewState === "screen" && current && !feedbackActive) {
      const key = current.screen.key;
      const kind = current.screen.kind;
      const restorable = ["email", "discussion", "writing-self", "speaking-self"].includes(kind);
      if (["email", "discussion"].includes(kind) && answers[key]) {
        draft = { key: key, response: answers[key].response || "" };
      }
      // Most renderers intentionally restart the open question. Writing and
      // review screens restore their saved draft/ratings instead.
      if (!restorable) delete savedAnswers[key];
    }
    let savedRemaining = remaining;
    if (viewState === "directions") savedRemaining = currentEntry.module.seconds || 0;
    if (viewState === "moduleComplete") savedRemaining = 0;
    const routes = {};
    modules.forEach(entry => { if (entry.route) routes[entry.module.id] = entry.route; });
    return {
      id: attemptId,
      mode: mode,
      skillId: exam.skillId || "",
      lessonId: exam.lessonId || "",
      title: exam.title,
      modeTitle: modeLabel(),
      view: viewState,
      moduleIndex: moduleIndex,
      screenIndex: screenIndex,
      remaining: Math.max(0, Math.ceil(savedRemaining || 0)),
      resumeFeedback: viewState === "screen" && feedbackActive,
      draft: draft,
      routes: routes,
      answers: savedAnswers,
      practiceCorrections: practiceCorrections.slice()
    };
  }

  async function saveAndExit() {
    if (!started || finished) { location.href = "index.html"; return; }
    const message = "Save and exit this attempt? Completed answers, writing, recordings, and AI reviews will be stored only in this browser so you can resume. The timer pauses while you are away. The currently open question restarts unless its correction is open or it is a writing/review screen.";
    if (!confirm(message)) return;
    const quit = $("#exam-quit");
    const nextWasDisabled = nextBtn.disabled;
    const wasTransitioning = transitioning;
    quit.disabled = true;
    nextBtn.disabled = true;
    transitioning = true;
    syncRemaining();
    stopModuleTimer();
    try {
      await AttemptStore.save(buildCheckpoint());
      cleanupCurrent();
      location.href = "index.html";
    } catch (e) {
      quit.disabled = false;
      nextBtn.disabled = nextWasDisabled;
      transitioning = wasTransitioning;
      if (!feedbackActive && viewState === "screen") resumeModuleTimer();
      alert("This attempt could not be saved because browser storage is full or a recording could not be read. You are still in the attempt. Free some browser storage and try Save and exit again.");
    }
  }

  function resumeExam() {
    const saved = AttemptStore.get(attemptId);
    if (!saved) { showWelcome(); return; }
    let checkpoint;
    try { checkpoint = AttemptStore.hydrate(saved); }
    catch (e) {
      alert("The saved attempt could not be read. Its checkpoint has been kept so you can free storage or discard it from the dashboard.");
      return;
    }
    answers = checkpoint.answers || {};
    practiceCorrections = Array.isArray(checkpoint.practiceCorrections) ? checkpoint.practiceCorrections.slice() : [];
    modules.forEach(entry => {
      entry.screens = null;
      entry.route = checkpoint.routes && ["standard", "challenge"].includes(checkpoint.routes[entry.module.id]) ? checkpoint.routes[entry.module.id] : null;
    });
    moduleIndex = Number.isInteger(checkpoint.moduleIndex) ? Math.max(0, Math.min(modules.length - 1, checkpoint.moduleIndex)) : 0;
    currentEntry = modules[moduleIndex];
    prepareEntry(currentEntry);
    screenIndex = Number.isInteger(checkpoint.screenIndex) ? Math.max(0, Math.min(currentEntry.screens.length - 1, checkpoint.screenIndex)) : 0;
    remaining = Math.max(0, Number(checkpoint.remaining) || 0);
    resumeDraft = checkpoint.draft || null;
    feedbackActive = false;
    transitioning = false;
    finished = false;
    started = true;
    current = null;
    const view = ["screen", "directions", "moduleComplete"].includes(checkpoint.view) ? checkpoint.view : "directions";
    if (view === "moduleComplete") {
      finishModule(false);
    } else if (view === "directions") {
      showDirection();
    } else {
      const restoreFeedback = !!checkpoint.resumeFeedback;
      startModule(currentEntry, { screenIndex: screenIndex, remaining: remaining });
      if (restoreFeedback && current) showPracticeFeedback(current.screen);
    }
  }

  $("#exam-quit").addEventListener("click", saveAndExit);

  // Small read-only helpers are useful for smoke tests and future maintenance.
  if (typeof window !== "undefined") window.ExamUtils = { formatTime: formatTime, levelFor: levelFor };
  showWelcome();
})();
