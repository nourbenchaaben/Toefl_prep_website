/* Backward-compatible bookmark redirect. Lesson delivery lives in exam.js so
   every practice task uses the same directions, timer, and correction flow. */
(() => {
  "use strict";
  const params = new URLSearchParams(location.search);
  const skill = params.get("skill");
  const lesson = params.get("lesson");
  const target = skill && lesson
    ? `exam.html?mode=practice&skill=${encodeURIComponent(skill)}&lesson=${encodeURIComponent(lesson)}`
    : "index.html#practice";
  const fallback = document.getElementById("lesson-fallback");
  if (fallback) fallback.href = target;
  location.replace(target);
})();
