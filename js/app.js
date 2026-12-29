/* Simple TOEFL-style dashboard: level test → guided lessons → mocks → final. */
(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function practiceUrl(skillId, lessonId) {
    return `exam.html?mode=practice&skill=${encodeURIComponent(skillId)}&lesson=${encodeURIComponent(lessonId)}`;
  }

  function renderStats() {
    const done = Store.totalLessonsDone();
    $("#global-progress").textContent = `${done}/${Store.allLessonsCount()} lessons`;
  }

  let latestCheckpoint = null;

  function renderResume() {
    const panel = $("#resume-panel");
    const saved = AttemptStore.latest();
    latestCheckpoint = saved;
    panel.classList.toggle("hidden", !saved);
    if (!saved) return;
    $("#resume-title").textContent = "Resume: " + (saved.title || saved.modeTitle || "saved attempt");
    const when = saved.savedAt ? new Date(saved.savedAt).toLocaleString() : "recently";
    $("#resume-meta").textContent = (saved.modeTitle || "Practice attempt") + " · " + (saved.answerCount || 0) +
      " completed answers · Saved " + when + ". Your timer is paused; the open question restarts unless its correction is open.";
    $("#resume-action").href = AttemptStore.urlFor(saved);
  }

  function setLocked(link, locked) {
    link.setAttribute("aria-disabled", locked ? "true" : "false");
    link.classList.toggle("is-locked", locked);
  }

  function renderJourney() {
    const readiness = Store.readiness();
    const placement = Store.state.placement;
    const recommended = Store.recommendedLessons()[0];
    const done = Store.totalLessonsDone();
    $("#mastery-label").textContent = `${done}/${readiness.total}`;
    $("#mastery-fill").style.width = (done / readiness.total * 100) + "%";

    if (placement.completed) {
      $("#placement-status").textContent = "Completed";
      $("#placement-card").classList.add("step-complete");
      $("#placement-meta").textContent = `${placement.overall}% · ${placement.level} · ${placement.attempts} attempt${placement.attempts === 1 ? "" : "s"}`;
      $("#placement-action").textContent = "View level-test results";
      $("#placement-action").href = "exam.html?mode=placement&view=results";
    }

    $("#practice-status").textContent = readiness.finalUnlocked ? "Preparation complete" : done ? "In progress" : "Guided lessons";
    $("#practice-meta").textContent = readiness.placementDone
      ? `${readiness.qualified}/${readiness.total} lessons have a best score of 70%+. Recommended: ${recommended.lesson.title}.`
      : "Take the level test to personalize the order, or choose any lesson below.";
    if (recommended) {
      $("#practice-action").href = practiceUrl(recommended.skill, recommended.lesson.id);
      $("#practice-action").textContent = readiness.placementDone ? "Start recommended lesson" : "Start first lesson";
    }

    const mockUnlocked = readiness.mockUnlocked;
    $("#mock-status").textContent = mockUnlocked ? (readiness.mockAttempts ? `${readiness.mockAttempts} completed` : "Unlocked") : "Locked";
    $("#mock-card").classList.toggle("step-unlocked", mockUnlocked);
    $("#mock-requirements").textContent = mockUnlocked
      ? "Choose either mock. Each attempt is saved separately for comparison."
      : !readiness.placementDone ? "Complete the level test first; four guided lessons also unlock mocks." : `Complete ${Math.max(0, 4 - readiness.completed)} more guided lesson${4 - readiness.completed === 1 ? "" : "s"} to unlock.`;
    document.querySelectorAll(".mock-action").forEach(link => {
      setLocked(link, !mockUnlocked);
      const number = link.dataset.mock === "mock2" ? "2" : "1";
      link.textContent = `Mock test ${number}`;
    });

    const finalUnlocked = readiness.finalUnlocked;
    const finalAttempts = Store.state.finalMock.attempts;
    const latestFinal = finalAttempts[finalAttempts.length - 1];
    $("#final-status").textContent = finalUnlocked ? (latestFinal ? "Completed" : "Unlocked") : "Locked";
    $("#final-card").classList.toggle("step-unlocked", finalUnlocked);
    $("#final-card").classList.toggle("step-complete", !!latestFinal);
    $("#final-requirements").textContent = latestFinal
      ? `Latest final: ${latestFinal.overall}% · ${latestFinal.level}. Retake it or review your analysis below.`
      : finalUnlocked ? "All study goals met · about 90 minutes · unofficial practice grade." : !readiness.placementDone ? "Complete the level test first." : `${readiness.qualified}/${readiness.total} lessons at 70%+ · ${readiness.mockDone ? "mock completed" : "one mock still needed"}.`;
    $("#final-action").textContent = latestFinal ? "Retake final test" : finalUnlocked ? "Start final test" : "Final test locked";
    setLocked($("#final-action"), !finalUnlocked);

    $("#practice-summary").textContent = readiness.placementDone
      ? `Recommendations use your ${placement.overall}% baseline and current lesson scores · replay any lesson to improve`
      : "All 12 task types · timed directions · correction after each response · best score saved";
  }

  function renderSkill(skillId, recommended) {
    const meta = SKILL_META[skillId];
    const skill = CONTENT[skillId];
    const progress = Store.skillProgress(skillId);
    const section = el("section", "skill-group");
    section.style.setProperty("--accent", meta.color);
    const header = el("header", "skill-header");
    const heading = el("div");
    heading.appendChild(el("h3", "", meta.name));
    heading.appendChild(el("p", "", `${meta.time} on the real test · ${meta.items} · ${meta.note}`));
    header.appendChild(heading);
    header.appendChild(el("span", "skill-progress", `${progress.done}/${progress.total} completed · ${Store.sectionMastery(skillId)}% average`));
    section.appendChild(header);

    const list = el("div", "lesson-list");
    skill.lessons.forEach(lesson => {
      const score = Store.lessonScore(lesson.id);
      const isRecommended = recommended && recommended.skill === skillId && recommended.lesson.id === lesson.id;
      const row = el("article", "lesson-row" + (isRecommended ? " recommended" : ""));
      const info = el("div", "lesson-info");
      const titleLine = el("div", "lesson-title-line");
      titleLine.appendChild(el("h4", "", lesson.title));
      if (isRecommended) titleLine.appendChild(el("span", "rec-flag", "Recommended next"));
      info.appendChild(titleLine);
      info.appendChild(el("p", "", lesson.subtitle));
      row.appendChild(info);
      row.appendChild(el("span", "lesson-score", score === null ? "Not started" : `Best ${score}%`));
      const link = el("a", score === null ? "btn-primary" : "btn-secondary", score === null ? "Start lesson" : "Practice again");
      link.href = practiceUrl(skillId, lesson.id);
      link.setAttribute("aria-label", `${score === null ? "Start" : "Practice again"}: ${lesson.title}`);
      row.appendChild(link);
      list.appendChild(row);
    });
    section.appendChild(list);
    $("#skills").appendChild(section);
  }

  function renderAnalysis() {
    const box = $("#analysis-content");
    box.innerHTML = "";
    const analysis = PerformanceAnalyzer.analyze(Store.state);
    if (!analysis.hasData) {
      box.appendChild(el("p", "", "Complete the level test or a lesson to see your weakest skill, progress from baseline, and personalized practice tips."));
    } else {
      box.appendChild(el("h2", "", "Your current performance"));
      box.appendChild(el("p", "analysis-summary", analysis.summary + (analysis.overall === null ? "" : ` Latest practice indicator: ${analysis.overall}% · ${analysis.level}.`) + (analysis.delta === null ? "" : ` Latest full-test change from baseline: ${analysis.delta >= 0 ? "+" : ""}${analysis.delta} points.`)));
      if (analysis.recommended) {
        const link = el("a", "btn-primary", "Practice " + analysis.recommended.lesson.title);
        link.href = practiceUrl(analysis.recommended.skill, analysis.recommended.lesson.id);
        box.appendChild(link);
      }
      box.appendChild(el("h3", "", "Improvement tips"));
      const tips = el("ul", "analysis-tips");
      analysis.tips.forEach(tip => tips.appendChild(el("li", "", tip)));
      box.appendChild(tips);
      if (analysis.corrections.length) {
        box.appendChild(el("h3", "", "Recent corrections"));
        const corrections = el("div", "recent-corrections");
        analysis.corrections.forEach(correction => {
          const item = el("article", "correction-item");
          item.appendChild(el("h4", "", (correction.correct ? "✓ " : "↻ ") + correction.title));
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
          } else if (!correction.correct) {
            item.appendChild(el("p", "", "Your answer: " + correction.given + (correction.expected ? " · Expected: " + correction.expected : "")));
          }
          item.appendChild(el("p", "feedback-tip", "TOEFL tip: " + PerformanceAnalyzer.taskTip(correction.taskId)));
          corrections.appendChild(item);
        });
        box.appendChild(corrections);
      }
    }
    box.appendChild(el("p", "fine-print", "Optional on-device analysis uses transparent rules and saved results only; the analyzer itself does not upload responses. Optional AI review is separate and requires your explicit tap. Neither source is an official ETS grade or band prediction."));
  }

  function renderHeaderNav() {
    const page = location.pathname.endsWith("guide.html") ? "guide" : location.pathname.endsWith("resources.html") ? "resources" : "home";
    document.querySelectorAll("[data-page]").forEach(link => link.classList.toggle("on", link.dataset.page === page));
  }

  $("#resume-discard").addEventListener("click", () => {
    if (!latestCheckpoint) return;
    if (!confirm("Discard this saved attempt? Its completed answers, writing, recordings, and AI reviews will be removed from this browser.")) return;
    AttemptStore.remove(latestCheckpoint.id);
    renderResume();
  });

  $("#reset-link").addEventListener("click", event => {
    event.preventDefault();
    if (confirm("Reset all level-test, lesson, mock, final-test, correction history, and saved attempt checkpoints on this device?")) {
      Store.reset();
      location.reload();
    }
  });

  document.querySelectorAll(".mock-action, #final-action").forEach(link => {
    link.addEventListener("click", event => {
      if (link.getAttribute("aria-disabled") !== "true") return;
      event.preventDefault();
      const target = Store.readiness().placementDone ? $("#practice") : $("#placement-card");
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  $("#analysis-panel").addEventListener("toggle", event => {
    if (event.target.open) renderAnalysis();
  });

  renderHeaderNav();
  renderResume();
  renderStats();
  renderJourney();
  const recommended = Store.recommendedLessons()[0];
  SKILL_ORDER.forEach(skill => renderSkill(skill, recommended));
})();
