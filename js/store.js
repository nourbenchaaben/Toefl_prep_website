/* Local progress store for the TOEFL-style study flow.
   Version 3 stores numeric lesson scores, separate practice/mock/final attempts,
   and correction history. Legacy star and final-result data remain readable. */
const Store = (() => {
  const KEY = "toefl_trainer_v1";

  function defaults() {
    return {
      version: 3,
      done: {},
      placement: { completed: false, completedAt: null, attempts: 0, scores: null, overall: null, level: null, corrections: [], aiUsed: false },
      practice: { attempts: [] },
      mocks: { attempts: [] },
      finalMock: { attempts: [] },
      corrections: []
    };
  }

  function load() {
    const base = defaults();
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (!saved || typeof saved !== "object") return base;
      const merged = Object.assign(base, saved);
      merged.done = saved.done && typeof saved.done === "object" ? saved.done : {};
      merged.placement = Object.assign({ completed: false, completedAt: null, attempts: 0, scores: null, overall: null, level: null, corrections: [], aiUsed: false }, saved.placement || {});
      merged.practice = Object.assign({ attempts: [] }, saved.practice || {});
      merged.mocks = Object.assign({ attempts: [] }, saved.mocks || {});
      merged.finalMock = Object.assign({ attempts: [] }, saved.finalMock || {});
      ["practice", "mocks", "finalMock"].forEach(key => {
        if (!Array.isArray(merged[key].attempts)) merged[key].attempts = [];
      });
      merged.corrections = Array.isArray(saved.corrections) ? saved.corrections : [];
      merged.version = 3;
      // Migrate the former single finalMock result without discarding it.
      if (!merged.finalMock.attempts.length && typeof merged.finalMock.overall === "number") {
        merged.finalMock.attempts.push({
          date: merged.finalMock.completedAt || new Date().toISOString(),
          scores: Object.assign({}, merged.finalMock.scores || {}),
          overall: merged.finalMock.overall,
          level: merged.finalMock.level,
          corrections: []
        });
      }
      // Gamified fields from version 2 are deliberately not carried forward.
      delete merged.xp;
      delete merged.streak;
      delete merged.daily;
      delete merged.dailyGoal;
      return merged;
    } catch (e) { return base; }
  }

  function save(state) {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  let state = load();
  function today() { return new Date().toISOString().slice(0, 10); }
  function masteryForStars(stars) { return [0, 60, 80, 100][stars] || 0; }

  function lessonScore(id) {
    const entry = state.done[id];
    if (!entry) return null;
    if (typeof entry.bestScore === "number") return entry.bestScore;
    if (typeof entry.lastScore === "number") return entry.lastScore;
    if (typeof entry.score === "number") return entry.score;
    return entry.stars ? masteryForStars(entry.stars) : null;
  }

  function lessonDone(id) { return !!state.done[id]; }

  function recordPracticeResult(skillId, lessonId, result) {
    const previous = state.done[lessonId];
    const score = Math.max(0, Math.min(100, Math.round(result.overall == null ? (result.scores[skillId] || 0) : result.overall)));
    const previousBest = previous ? lessonScore(lessonId) : null;
    const bestScore = previousBest === null ? score : Math.max(score, previousBest);
    const attempts = (previous ? (previous.attempts || 0) : 0) + 1;
    const corrections = Array.isArray(result.corrections) ? result.corrections.slice(0, 30) : [];
    state.done[lessonId] = {
      skill: skillId,
      date: today(),
      bestScore: bestScore,
      lastScore: score,
      attempts: attempts,
      mastery: bestScore,
      corrections: corrections
    };
    const attempt = {
      date: new Date().toISOString(), skillId: skillId, lessonId: lessonId,
      score: score, overall: score, scores: Object.assign({}, result.scores), level: result.level,
      corrections: corrections, aiUsed: !!result.aiUsed
    };
    state.practice.attempts.push(attempt);
    if (state.practice.attempts.length > 60) state.practice.attempts = state.practice.attempts.slice(-60);
    corrections.forEach(correction => {
      state.corrections.unshift(Object.assign({ date: attempt.date, skillId: skillId, lessonId: lessonId }, correction));
    });
    if (state.corrections.length > 80) state.corrections = state.corrections.slice(0, 80);
    save(state);
    return attempt;
  }

  function recordPlacement(scores, overall, level, corrections, aiUsed) {
    state.placement = {
      completed: true, completedAt: new Date().toISOString(),
      attempts: (state.placement.attempts || 0) + 1,
      scores: Object.assign({}, scores), overall: overall, level: level,
      corrections: Array.isArray(corrections) ? corrections.slice(0, 30) : [], aiUsed: !!aiUsed
    };
    save(state);
    return state.placement;
  }

  function recordMock(mode, scores, overall, level, corrections, aiUsed) {
    const attempt = {
      mode: mode, date: new Date().toISOString(), scores: Object.assign({}, scores),
      overall: overall, level: level,
      corrections: Array.isArray(corrections) ? corrections.slice(0, 30) : [], aiUsed: !!aiUsed
    };
    state.mocks.attempts.push(attempt);
    if (state.mocks.attempts.length > 20) state.mocks.attempts = state.mocks.attempts.slice(-20);
    save(state);
    return attempt;
  }

  function recordFinalMock(scores, overall, level, corrections, aiUsed) {
    const attempt = {
      date: new Date().toISOString(), scores: Object.assign({}, scores), overall: overall, level: level,
      corrections: Array.isArray(corrections) ? corrections.slice(0, 30) : [], aiUsed: !!aiUsed
    };
    // Top-level fields keep older result bookmarks and data readers compatible.
    state.finalMock.completed = true;
    state.finalMock.completedAt = attempt.date;
    state.finalMock.scores = Object.assign({}, scores);
    state.finalMock.overall = overall;
    state.finalMock.level = level;
    state.finalMock.aiUsed = !!aiUsed;
    state.finalMock.attempts.push(attempt);
    if (state.finalMock.attempts.length > 20) state.finalMock.attempts = state.finalMock.attempts.slice(-20);
    save(state);
    return attempt;
  }

  function allLessons() {
    return SKILL_ORDER.reduce((all, skill) => all.concat(CONTENT[skill].lessons.map(lesson => ({ skill: skill, lesson: lesson }))), []);
  }

  function skillProgress(skillId) {
    const lessons = (CONTENT[skillId] || { lessons: [] }).lessons;
    const done = lessons.filter(lesson => lessonDone(lesson.id)).length;
    return { done: done, total: lessons.length };
  }

  function sectionMastery(skillId) {
    const lessons = (CONTENT[skillId] || { lessons: [] }).lessons;
    if (!lessons.length) return 0;
    return Math.round(lessons.reduce((sum, lesson) => sum + (lessonScore(lesson.id) || 0), 0) / lessons.length);
  }

  function overallMastery() {
    return Math.round(SKILL_ORDER.reduce((sum, skill) => sum + sectionMastery(skill), 0) / SKILL_ORDER.length);
  }

  function totalLessonsDone() { return allLessons().filter(entry => lessonDone(entry.lesson.id)).length; }
  function allLessonsCount() { return allLessons().length; }

  function readiness() {
    const lessons = allLessons();
    const completed = lessons.filter(entry => lessonDone(entry.lesson.id)).length;
    const qualified = lessons.filter(entry => (lessonScore(entry.lesson.id) || 0) >= 70).length;
    const placementDone = !!state.placement.completed;
    const mockDone = state.mocks.attempts.length > 0;
    const mockUnlocked = placementDone && completed >= 4;
    const finalUnlocked = placementDone && qualified === lessons.length && mockDone;
    return {
      placementDone: placementDone, completed: completed, qualified: qualified, total: lessons.length,
      mockDone: mockDone, mockUnlocked: mockUnlocked, mockAttempts: state.mocks.attempts.length,
      unlocked: finalUnlocked, finalUnlocked: finalUnlocked, mastery: overallMastery()
    };
  }

  function recommendedLessons() {
    const baseline = state.placement.scores || {};
    const needFor = skill => {
      const baselineScore = baseline[skill] == null ? 50 : baseline[skill];
      return (100 - sectionMastery(skill)) * 0.65 + (100 - baselineScore) * 0.35;
    };
    return allLessons().sort((a, b) => {
      const needDelta = needFor(b.skill) - needFor(a.skill);
      if (needDelta) return needDelta;
      const scoreDelta = (lessonScore(a.lesson.id) || 0) - (lessonScore(b.lesson.id) || 0);
      if (scoreDelta) return scoreDelta;
      return SKILL_ORDER.indexOf(a.skill) - SKILL_ORDER.indexOf(b.skill);
    });
  }

  function reset() {
    if (typeof AttemptStore !== "undefined") AttemptStore.clear();
    state = defaults();
    save(state);
  }

  return {
    get state() { return state; },
    recordPracticeResult, recordPlacement, recordMock, recordFinalMock,
    lessonDone, lessonScore, skillProgress, sectionMastery, overallMastery,
    totalLessonsDone, allLessonsCount, readiness, recommendedLessons, reset
  };
})();
