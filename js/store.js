/* Progress store — localStorage backed.
   Version 2 adds placement results, best lesson mastery, and final-mock attempts
   while preserving XP/streak data from the original site. */
const Store = (() => {
  const KEY = "toefl_trainer_v1";
  const DAY = 24 * 60 * 60 * 1000;

  function defaults() {
    return {
      version: 2,
      xp: 0,
      streak: { count: 0, last: null },
      daily: { date: null, xp: 0 },
      done: {},
      dailyGoal: 50,
      placement: { completed: false, completedAt: null, attempts: 0, scores: null, overall: null, level: null },
      finalMock: { attempts: [] }
    };
  }

  function load() {
    const base = defaults();
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (!saved || typeof saved !== "object") return base;
      const merged = Object.assign(base, saved);
      merged.streak = Object.assign({ count: 0, last: null }, saved.streak || {});
      merged.daily = Object.assign({ date: null, xp: 0 }, saved.daily || {});
      merged.done = saved.done && typeof saved.done === "object" ? saved.done : {};
      merged.placement = Object.assign(base.placement, saved.placement || {});
      merged.finalMock = Object.assign({ attempts: [] }, saved.finalMock || {});
      if (!Array.isArray(merged.finalMock.attempts)) merged.finalMock.attempts = [];
      merged.version = 2;
      return merged;
    } catch (e) {
      return base;
    }
  }

  function save(state) {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  let state = load();

  function today() { return new Date().toISOString().slice(0, 10); }
  function yesterday() { return new Date(Date.now() - DAY).toISOString().slice(0, 10); }
  function starsFor(mistakes, selfAverage) {
    const objectiveStars = mistakes <= 0 ? 3 : mistakes <= 2 ? 2 : 1;
    // Productive lessons optionally include a 0–1 self-check average. Objective
    // lessons omit it and retain the original mistake-based behavior.
    if (selfAverage === null || selfAverage === undefined || Number.isNaN(Number(selfAverage))) return objectiveStars;
    const self = Math.max(0, Math.min(1, Number(selfAverage)));
    const combined = Math.round((objectiveStars / 3 * 100) * 0.4 + self * 100 * 0.6);
    return combined >= 85 ? 3 : combined >= 65 ? 2 : 1;
  }

  function touchStreak() {
    if (state.streak.last !== today()) {
      state.streak.count = state.streak.last === yesterday() ? state.streak.count + 1 : 1;
      state.streak.last = today();
    }
  }

  function addXP(xp) {
    state.xp += xp;
    if (state.daily.date !== today()) state.daily = { date: today(), xp: 0 };
    state.daily.xp += xp;
    touchStreak();
  }

  function completeLesson(skillId, lessonId, xp, mistakes, selfAverage) {
    const previous = state.done[lessonId];
    const first = !previous;
    const earnedStars = starsFor(mistakes, selfAverage);
    const bestStars = Math.max(earnedStars, previous ? (previous.stars || 0) : 0);
    const attempts = (previous ? (previous.attempts || 1) : 0) + 1;
    if (!first) xp = Math.max(5, Math.round(xp / 2)); // replay earns half XP, minimum 5

    state.done[lessonId] = {
      skill: skillId,
      date: today(),
      stars: bestStars,
      lastStars: earnedStars,
      mistakes: mistakes,
      attempts: attempts,
      mastery: masteryForStars(bestStars)
    };
    addXP(xp);
    save(state);
    return { xpEarned: xp, firstTime: first, stars: earnedStars, bestStars: bestStars };
  }

  function recordPlacement(scores, overall, level) {
    state.placement = {
      completed: true,
      completedAt: new Date().toISOString(),
      attempts: (state.placement.attempts || 0) + 1,
      scores: Object.assign({}, scores),
      overall: overall,
      level: level
    };
    addXP(30);
    save(state);
    return state.placement;
  }

  function recordFinalMock(scores, overall, level) {
    const attempt = {
      date: new Date().toISOString(),
      scores: Object.assign({}, scores),
      overall: overall,
      level: level
    };
    state.finalMock.attempts.push(attempt);
    // Keep storage bounded; the most recent 20 attempts are enough for progress history.
    if (state.finalMock.attempts.length > 20) state.finalMock.attempts = state.finalMock.attempts.slice(-20);
    addXP(100);
    save(state);
    return attempt;
  }

  function lessonDone(id) { return !!state.done[id]; }
  function lessonStars(id) { return state.done[id] ? (state.done[id].stars || 0) : 0; }
  function masteryForStars(stars) { return [0, 60, 80, 100][stars] || 0; }

  function skillProgress(skillId) {
    const lessons = (CONTENT[skillId] || { lessons: [] }).lessons;
    const done = lessons.filter(l => lessonDone(l.id)).length;
    return { done: done, total: lessons.length };
  }

  function sectionMastery(skillId) {
    const lessons = (CONTENT[skillId] || { lessons: [] }).lessons;
    if (!lessons.length) return 0;
    const mastery = lessons.reduce((sum, lesson) => sum + masteryForStars(lessonStars(lesson.id)), 0);
    return Math.round(mastery / lessons.length);
  }

  function overallMastery() {
    return Math.round(SKILL_ORDER.reduce((sum, skill) => sum + sectionMastery(skill), 0) / SKILL_ORDER.length);
  }

  function totalLessonsDone() { return Object.keys(state.done).length; }
  function allLessonsCount() { return SKILL_ORDER.reduce((n, k) => n + CONTENT[k].lessons.length, 0); }

  function readiness() {
    const lessons = SKILL_ORDER.reduce((all, skill) => all.concat(CONTENT[skill].lessons.map(l => ({ skill: skill, lesson: l }))), []);
    const qualified = lessons.filter(entry => lessonStars(entry.lesson.id) >= 2).length;
    const placementDone = !!state.placement.completed;
    return {
      placementDone: placementDone,
      qualified: qualified,
      total: lessons.length,
      unlocked: placementDone && qualified === lessons.length,
      mastery: overallMastery()
    };
  }

  function recommendedLessons() {
    const baseline = state.placement.scores || {};
    const entries = SKILL_ORDER.reduce((all, skill) => all.concat(CONTENT[skill].lessons.map(lesson => ({ skill: skill, lesson: lesson }))), []);
    const needFor = skill => {
      const baselineScore = baseline[skill] == null ? 50 : baseline[skill];
      // Current mastery matters most, while the baseline preserves the initial diagnosis.
      return (100 - sectionMastery(skill)) * 0.65 + (100 - baselineScore) * 0.35;
    };
    return entries.sort((a, b) => {
      const needDelta = needFor(b.skill) - needFor(a.skill);
      if (needDelta) return needDelta;
      const starDelta = lessonStars(a.lesson.id) - lessonStars(b.lesson.id);
      if (starDelta) return starDelta;
      return SKILL_ORDER.indexOf(a.skill) - SKILL_ORDER.indexOf(b.skill);
    });
  }

  function reset() { state = defaults(); save(state); }

  return {
    get state() { return state; },
    completeLesson,
    recordPlacement,
    recordFinalMock,
    lessonDone,
    lessonStars,
    skillProgress,
    sectionMastery,
    overallMastery,
    totalLessonsDone,
    allLessonsCount,
    readiness,
    recommendedLessons,
    reset
  };
})();
