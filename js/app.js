/* Dashboard — study journey + Duolingo-style skill paths */
(() => {
  const $ = (s) => document.querySelector(s);

  function todayKey() { return new Date().toISOString().slice(0, 10); }

  function renderStats() {
    const st = Store.state;
    $("#stat-xp").textContent = st.xp;
    $("#stat-streak").textContent = st.streak.count;
    const todayXP = st.daily.date === todayKey() ? st.daily.xp : 0;
    $("#goal-fill").style.width = Math.min(100, 100 * todayXP / st.dailyGoal) + "%";
    $("#goal-label").textContent = st.daily.date === todayKey()
      ? `${todayXP} / ${st.dailyGoal} XP today`
      : `0 / ${st.dailyGoal} XP today`;
    const done = Store.totalLessonsDone();
    $("#global-progress").textContent = `${done}/${Store.allLessonsCount()}`;
  }

  function renderJourney() {
    const readiness = Store.readiness();
    const placement = Store.state.placement;
    const mastery = Store.overallMastery();
    const recommended = Store.recommendedLessons()[0];

    $("#mastery-label").textContent = mastery + "%";
    $("#mastery-fill").style.width = mastery + "%";

    if (placement.completed) {
      $("#placement-status").textContent = "Completed";
      $("#placement-card").classList.add("step-complete");
      $("#placement-meta").textContent = `${placement.overall}% · ${placement.level} · ${placement.attempts} attempt${placement.attempts === 1 ? "" : "s"}`;
      $("#placement-action").textContent = "View placement results";
      $("#placement-action").href = "exam.html?mode=placement&view=results";
    }

    $("#practice-status").textContent = !readiness.placementDone ? "Complete step 1" : readiness.unlocked ? "Ready for final" : "In progress";
    $("#practice-meta").textContent = readiness.placementDone
      ? `Baseline ${placement.overall}% · ${readiness.qualified}/${readiness.total} lessons at 2★+`
      : "Take placement to personalize this path";
    if (recommended) {
      $("#practice-action").href = `lesson.html?skill=${recommended.skill}&lesson=${recommended.lesson.id}`;
      $("#practice-action").textContent = readiness.placementDone ? "Start recommended lesson" : "Choose a lesson";
    }

    const finalAction = $("#final-action");
    if (readiness.unlocked) {
      $("#final-status").textContent = "Unlocked";
      $("#final-card").classList.add("step-unlocked");
      $("#final-requirements").textContent = "All requirements met · about 90 minutes · unofficial practice score";
      finalAction.textContent = Store.state.finalMock.attempts.length ? "Retake final mock" : "Start final mock";
      finalAction.href = "exam.html?mode=final";
      finalAction.setAttribute("aria-disabled", "false");
    } else {
      $("#final-requirements").textContent = !readiness.placementDone
        ? "First complete the placement check"
        : `${readiness.qualified}/${readiness.total} lessons at 2★+ · ${readiness.total - readiness.qualified} still to qualify`;
      finalAction.textContent = "Final mock locked";
      finalAction.setAttribute("aria-disabled", "true");
    }

    $("#practice-summary").textContent = readiness.placementDone
      ? `Recommendations adapt to your ${placement.overall}% baseline and current mastery · earn 2★+ in every lesson to unlock the final`
      : "All 12 official task types · replay any lesson to improve your stars";
  }

  function nodeHTML(skillId, lesson, done, active, recommended) {
    const ring = done ? "node-done" : active ? "node-active" : "";
    const starCount = done ? Store.lessonStars(lesson.id) : 0;
    const stars = done ? `<span class="node-stars">${"★".repeat(starCount)}</span>` : "";
    const check = done ? '<span class="node-check">✓</span>' : "";
    return `<a class="node ${ring} ${recommended ? "node-recommended" : ""}" href="lesson.html?skill=${skillId}&lesson=${lesson.id}" title="${lesson.title}">
      <span class="node-icon">${done ? "" : lesson.icon}${check}</span>
      ${stars}
    </a>`;
  }

  function renderSkill(skillId, recommended) {
    const meta = SKILL_META[skillId];
    const skill = CONTENT[skillId];
    const wrap = document.createElement("section");
    wrap.className = "unit";
    const done = Store.skillProgress(skillId);
    const activeLesson = skill.lessons.find(l => !Store.lessonDone(l.id)) || skill.lessons[0];
    const mastery = Store.sectionMastery(skillId);
    wrap.innerHTML = `
      <div class="unit-banner" style="--accent:${meta.color}">
        <div class="unit-info">
          <h3>${meta.icon} ${meta.name}</h3>
          <p>${meta.time} on the real test · ${meta.items} · ${meta.note}</p>
        </div>
        <div class="unit-progress">${done.done}/${done.total} · ${mastery}%</div>
      </div>
      <div class="unit-path">
        ${skill.lessons.map((l, i) => {
          const isRecommended = recommended && recommended.skill === skillId && recommended.lesson.id === l.id;
          return `<div class="node-wrap side-${i % 3}">
            <div class="node-label"><b>${l.title}</b><span>${l.subtitle} · +${l.xp} XP</span>${isRecommended ? '<span class="rec-flag">Recommended next</span>' : ""}</div>
            ${nodeHTML(skillId, l, Store.lessonDone(l.id), activeLesson && activeLesson.id === l.id, isRecommended)}
          </div>`;
        }).join("")}
      </div>`;
    $("#skills").appendChild(wrap);
  }

  function renderHeaderNav() {
    const page = location.pathname.endsWith("guide.html") ? "guide"
      : location.pathname.endsWith("resources.html") ? "resources" : "home";
    document.querySelectorAll("[data-page]").forEach(a => {
      a.classList.toggle("on", a.dataset.page === page);
    });
  }

  $("#reset-link").addEventListener("click", (e) => {
    e.preventDefault();
    if (confirm("Reset all progress, including XP, placement results, lesson stars, and final-mock attempts?")) {
      Store.reset();
      location.reload();
    }
  });

  $("#final-action").addEventListener("click", (e) => {
    if (e.currentTarget.getAttribute("aria-disabled") === "true") {
      e.preventDefault();
      $("#practice-section").scrollIntoView({ behavior: "smooth" });
    }
  });

  renderHeaderNav();
  renderStats();
  renderJourney();
  const recommended = Store.recommendedLessons()[0];
  SKILL_ORDER.forEach(skill => renderSkill(skill, recommended));
})();
