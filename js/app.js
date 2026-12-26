/* Dashboard — Duolingo-style skill paths */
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
    $("#global-progress").textContent = `${done}/${Store.allLessonsCount()} lessons`;
  }

  function nodeHTML(lesson, done, idx) {
    const ring = done ? "node-done" : (idx === 0 ? "node-active" : "");
    const starCount = done ? Store.state.done[lesson.id].stars : 0;
    const stars = done ? `<span class="node-stars">${"★".repeat(starCount)}</span>` : "";
    const check = done ? '<span class="node-check">✓</span>' : "";
    return `<a class="node ${ring}" href="lesson.html?skill=${SKILL_ID}&lesson=${lesson.id}" title="${lesson.title}">
      <span class="node-icon">${done ? "" : lesson.icon}${check}</span>
      ${stars}
    </a>`;
  }

  let SKILL_ID = null;
  function renderSkill(skillId) {
    SKILL_ID = skillId;
    const meta = SKILL_META[skillId];
    const skill = CONTENT[skillId];
    const wrap = document.createElement("section");
    wrap.className = "unit";
    const done = Store.skillProgress(skillId);
    wrap.innerHTML = `
      <div class="unit-banner" style="--accent:${meta.color}">
        <div class="unit-info">
          <h3>${meta.icon} ${meta.name}</h3>
          <p>${meta.time} on the real test · ${meta.items} · ${meta.note}</p>
        </div>
        <div class="unit-progress">${done.done}/${done.total}</div>
      </div>
      <div class="unit-path">
        ${skill.lessons.map((l, i) => `
          <div class="node-wrap side-${i % 3}">
            <div class="node-label"><b>${l.title}</b><span>${l.subtitle} · +${l.xp} XP</span></div>
            ${nodeHTML(l, Store.lessonDone(l.id), i)}
          </div>`).join("")}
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
    if (confirm("Reset all progress (XP, streak, stars)?")) { Store.reset(); location.reload(); }
  });

  renderHeaderNav();
  renderStats();
  SKILL_ORDER.forEach(renderSkill);
})();
