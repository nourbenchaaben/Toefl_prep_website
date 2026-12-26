/* Progress store — localStorage backed */
const Store = (() => {
  const KEY = "toefl_trainer_v1";
  const DAY = 24 * 60 * 60 * 1000;

  function defaults() {
    return { xp: 0, streak: { count: 0, last: null }, daily: { date: null, xp: 0 }, done: {}, dailyGoal: 50 };
  }

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && typeof s === "object") return Object.assign(defaults(), s);
    } catch (e) {}
    return defaults();
  }

  function save(state) {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  let state = load();

  function today() { return new Date().toISOString().slice(0, 10); }
  function yesterday() { return new Date(Date.now() - DAY).toISOString().slice(0, 10); }

  function completeLesson(skillId, lessonId, xp, mistakes) {
    const first = !state.done[lessonId];
    state.done[lessonId] = { skill: skillId, date: today(), stars: starsFor(mistakes), mistakes: mistakes };
    if (!first) xp = Math.max(5, Math.round(xp / 2)); // replay earns half XP, minimum 5

    state.xp += xp;
    if (state.daily.date !== today()) state.daily = { date: today(), xp: 0 };
    state.daily.xp += xp;

    if (state.streak.last !== today()) {
      state.streak.count = (state.streak.last === yesterday()) ? state.streak.count + 1 : 1;
      state.streak.last = today();
    }
    save(state);
    return { xpEarned: xp, firstTime: first };
  }

  function starsFor(mistakes) {
    if (mistakes <= 0) return 3;
    if (mistakes <= 2) return 2;
    return 1;
  }

  function lessonDone(id) { return !!state.done[id]; }
  function skillProgress(skillId) {
    const lessons = (CONTENT[skillId] || { lessons: [] }).lessons;
    const done = lessons.filter(l => lessonDone(l.id)).length;
    return { done, total: lessons.length };
  }
  function totalLessonsDone() { return Object.keys(state.done).length; }
  function allLessonsCount() { return SKILL_ORDER.reduce((n, k) => n + CONTENT[k].lessons.length, 0); }

  function reset() { state = defaults(); save(state); }

  return { get state() { return state; }, completeLesson, lessonDone, skillProgress, totalLessonsDone, allLessonsCount, reset };
})();
