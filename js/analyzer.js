/* On-device, rule-based performance analysis.
   This is intentionally not presented as AI scoring: it analyzes saved practice
   indicators and gives transparent TOEFL strategy feedback without uploading data. */
const PerformanceAnalyzer = (() => {
  const SECTION_TIPS = {
    reading: "Read the question first, then scan only the part of the passage needed for the answer. Do not memorize every detail.",
    listening: "Listen for meaning and transitions—however, therefore, for example—rather than trying to remember every word.",
    writing: "Answer every required point first, then reserve the final minute for grammar, punctuation, and clarity.",
    speaking: "Answer directly, give a reason, and add a short example. Avoid long silent pauses and try not to be cut off."
  };

  const TASK_TIPS = {
    "read-words": "For Complete the Words, read the whole sentence and check the word form, tense, and context before typing the ending.",
    "read-daily": "For Read in Daily Life, skim for who, what, when, and where. Read the question before searching the email or notice.",
    "read-academic": "For an academic passage, track the main claim and paragraph function. Use the question to locate evidence instead of rereading everything.",
    "listen-choose": "Choose the reply that answers the actual question naturally. Eliminate replies that are merely related to the topic.",
    "listen-conversation": "In conversations, listen for a change of plan, a problem, and the action each speaker agrees to take.",
    "listen-announcement": "In announcements, expect one important change: note the new time, place, route, or required action.",
    "listen-talk": "In academic talks, identify the main claim, supporting examples, and transition words. No background knowledge is required.",
    "build-sentence": "For Build a Sentence, find the subject and verb first. If the prompt ends with a question mark, look for a question starter such as does, what, or would.",
    "write-email": "For an email, use a suitable greeting, state the reason immediately, cover every bullet, make a clear request, and close politely.",
    "write-discussion": "For the discussion, reference a classmate’s idea, state your own position, and support it with a brief specific example. Aim for at least 100 words.",
    "speak-repeat": "For Listen and Repeat, mimic the exact words, rhythm, and intonation. Speak clearly instead of rushing or mumbling.",
    "speak-interview": "For the interview, use opinion → reason → example. Start promptly and keep speaking naturally until the response timer ends."
  };

  function levelFor(score) {
    if (score >= 85) return "Advanced";
    if (score >= 70) return "High intermediate";
    if (score >= 55) return "Intermediate";
    if (score >= 40) return "Developing";
    return "Foundation";
  }

  function attemptHistory(state) {
    const finals = state.finalMock && Array.isArray(state.finalMock.attempts) ? state.finalMock.attempts : [];
    const mocks = state.mocks && Array.isArray(state.mocks.attempts) ? state.mocks.attempts : [];
    const practice = state.practice && Array.isArray(state.practice.attempts) ? state.practice.attempts : [];
    const placement = state.placement && state.placement.completed ? [{
      date: state.placement.completedAt,
      scores: state.placement.scores || {},
      overall: state.placement.overall,
      level: state.placement.level,
      corrections: state.placement.corrections || [],
      isBaseline: true
    }] : [];
    return finals.concat(mocks, practice, placement).filter(Boolean).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  }

  function analyze(state, currentResult) {
    const baseline = state.placement && state.placement.scores ? state.placement.scores : {};
    const attempts = currentResult ? [currentResult].concat(attemptHistory(state)) : attemptHistory(state);
    const latest = attempts[0] || null;
    const hasBaseline = !!(state.placement && state.placement.completed);
    const hasLatest = attempts.length > 0;
    const sectionScores = {};
    SKILL_ORDER.forEach(skill => {
      const mastery = typeof Store !== "undefined" ? Store.sectionMastery(skill) : 0;
      const baselineScore = baseline[skill];
      const latestEntry = attempts.find(attempt => attempt.scores && typeof attempt.scores[skill] === "number");
      const latestScore = latestEntry ? latestEntry.scores[skill] : null;
      sectionScores[skill] = {
        baseline: typeof baselineScore === "number" ? baselineScore : null,
        latest: latestScore,
        mastery: mastery
      };
    });
    const candidates = SKILL_ORDER.filter(skill => sectionScores[skill].latest !== null || sectionScores[skill].baseline !== null || sectionScores[skill].mastery > 0);
    const weakest = candidates.sort((a, b) => {
      const scoreA = sectionScores[a].latest !== null ? sectionScores[a].latest : sectionScores[a].baseline !== null ? sectionScores[a].baseline : sectionScores[a].mastery;
      const scoreB = sectionScores[b].latest !== null ? sectionScores[b].latest : sectionScores[b].baseline !== null ? sectionScores[b].baseline : sectionScores[b].mastery;
      return scoreA - scoreB;
    })[0] || null;
    const baselineOverall = state.placement && typeof state.placement.overall === "number" ? state.placement.overall : null;
    const latestOverall = latest && typeof latest.overall === "number" ? latest.overall : latest && typeof latest.score === "number" ? latest.score : null;
    const overall = latestOverall === null ? baselineOverall : latestOverall;
    const latestFullTest = attempts.find(attempt => !attempt.skillId && !attempt.isBaseline && typeof attempt.overall === "number");
    const delta = latestFullTest && baselineOverall !== null ? latestFullTest.overall - baselineOverall : null;
    const recommendations = typeof Store !== "undefined" && Store.recommendedLessons ? Store.recommendedLessons() : [];
    const recommended = (weakest ? recommendations.find(entry => entry.skill === weakest) : null) || recommendations[0] || null;
    const tips = [];
    if (weakest) tips.push(SECTION_TIPS[weakest]);
    if (recommended && recommended.lesson) tips.push(TASK_TIPS[recommended.lesson.id] || SECTION_TIPS[recommended.skill]);
    if (!tips.length) tips.push("Start with the timed level test. Your results will unlock a personalized practice order and specific corrections.");
    tips.push("Review every correction before moving on. On the real test, Reading and Listening are adaptive; Writing and Speaking are linear.");
    const correctionAttempt = currentResult && Array.isArray(currentResult.corrections) ? currentResult : attempts.find(attempt => Array.isArray(attempt.corrections) && attempt.corrections.length);
    const corrections = correctionAttempt ? correctionAttempt.corrections : (state.corrections || []);
    return {
      hasData: hasBaseline || hasLatest,
      hasBaseline: hasBaseline,
      sectionScores: sectionScores,
      weakest: weakest,
      overall: overall,
      baselineOverall: baselineOverall,
      delta: delta,
      level: overall === null ? null : levelFor(overall),
      recommended: recommended,
      tips: tips.slice(0, 4),
      corrections: corrections.slice(0, 6),
      summary: weakest ? `${SKILL_META[weakest].name} is the current priority.` : "Complete the level test to begin your analysis."
    };
  }

  return { analyze: analyze, levelFor: levelFor, taskTip: id => TASK_TIPS[id] || "", sectionTip: id => SECTION_TIPS[id] || "" };
})();

if (typeof window !== "undefined") window.PerformanceAnalyzer = PerformanceAnalyzer;
