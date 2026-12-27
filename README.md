# 🦉 TOEFL 2026 Trainer

A mobile-friendly static practice site for the **redesigned TOEFL iBT (from January 21, 2026)**.
It combines a Duolingo-style lesson path with a placement check and a test-style final mock.
All 12 official task types are covered with original, unofficial practice material.

## Run locally

```bash
python3 -m http.server 8000 --bind 0.0.0.0
# open http://localhost:8000
```

There is no build step and no runtime dependency. Microphone recording requires HTTPS or localhost;
the site can otherwise be used with its spoken-answer and self-check fallbacks.

## Study flow

1. **Placement check** — `exam.html?mode=placement`
   - Reuses the existing lesson question bank with shorter module timers (about 26 minutes maximum).
   - Samples 11 task types and produces a baseline percentage/level for each section.
   - Reading and Listening are auto-scored. Writing and Speaking use clearly labeled self-ratings;
     this static site does not claim to provide AI scoring or an official ETS band.
   - Results recommend the next three lessons.

2. **Targeted practice** — `index.html#practice-section`
   - The dashboard orders recommendations using the placement baseline, current section mastery, and stars;
     mastered sections move down the queue as you improve.
   - All original 12 lessons remain available for free practice.
   - XP, streaks, daily goals, and best-star mastery are saved in `localStorage`.
   - A replay cannot lower a previously earned best star rating. Mastery displays 1★ = 60%, 2★ = 80%,
     and 3★ = 100%; productive-lesson self-checks also affect the latest earned stars.

3. **Realistic final mock** — `exam.html?mode=final`
   - Unlocks after placement **and at least 2 stars in every one of the 12 lessons**.
   - Uses the official section order: Reading → Listening → Writing → Speaking.
   - Uses the official 90-minute base timing (30 + 29 + 23 + 8), with a shortened Reading/Listening
     item set and full Writing/Speaking task counts.
   - Reading and Listening have two modules; Module 1 performance routes Module 2 to a standard or
     challenge variant. Modules cannot be revisited.
   - Includes inline word blanks, email and academic-passage layouts, sentence selection, one-play
     audio, drag-or-tap sentence building, writing word counts, and speaking response timers.
   - Results compare each section with the placement baseline and save up to 20 attempts.

The final mock is an **unofficial simulation**, not an ETS test and not an official 1–6 band-score
predictor. Written responses and recordings stay in memory during the attempt; only scores and
attempt history are persisted. No responses are uploaded.

## Lessons (mirrors the official 2026 format)

| Section | Task types covered |
| --- | --- |
| 📖 Reading | Complete the Words · Read in Daily Life · Read an Academic Passage |
| 🎧 Listening | Listen & Choose a Response · Listen to a Conversation · Listen to an Announcement · Listen to an Academic Talk |
| ✍️ Writing | Build a Sentence · Write an Email · Write for an Academic Discussion |
| 🗣️ Speaking | Listen & Repeat · Take an Interview |

Content follows the official ETS task specifications and lesson plans. Official ETS guidance confirms
that Listening notes are allowed; some third-party videos incorrectly say otherwise.

## Features

- Three-step dashboard with placement status, recommended lesson, mastery bars, and final-mock lock
- Duolingo-style skill paths, unit banners, lesson nodes, XP, streaks, and daily goals
- Immediate lesson feedback with explanations and best-star retention
- Real recorded MP3 listening clips plus browser speech synthesis and transcript fallbacks
- Speaking practice with `MediaRecorder`, playback, response timers, and rubric self-checks
- Test-style exam chrome, module countdowns, adaptive routing, and mobile single-column layouts
- `guide.html` — format, scoring, strategies, and study-flow explanation
- `resources.html` — official ETS resources, rubrics, and the resource folder

## Structure

```
index.html             dashboard + 3-step journey + skill paths
exam.html              placement/final exam shell
lesson.html            gamified lesson player (all 12 task types)
guide.html             test format & scoring guide
resources.html         curated official resources
css/style.css          Duolingo-inspired dashboard and lesson UI
css/exam.css           quiet test-style exam UI and mobile layouts
js/content.js          original lesson data (12 task types)
js/exam-content.js     placement/final modules, variants, and answer keys
js/app.js              dashboard rendering and recommendations
js/store.js            versioned localStorage progress/results store
js/lesson.js           lesson engine
js/exam.js             exam engine, timers, routing, scoring, and results
js/audio.js            MP3, speech synthesis, and recording helpers
audio/*.mp3            recorded student/professor clips, including talk-2.mp3
tests/smoke.js         original lesson/dashboard smoke tests
tests/exam.js          full placement/final e2e and unlock/adaptivity tests
```

## Tests

With the local server running on port 8000:

```bash
npm ci
node tests/smoke.js
node tests/exam.js
```

The exam suite plays both exams end-to-end with perfect answers, verifies challenge-module routing,
checks the unlock rule and best-star retention, and validates saved results.

## Sources

- ETS Updated TOEFL iBT Test Overview (2026) and official lesson-plan PDFs
- ETS Teacher FAQ for multistage adaptive testing and Listening note-taking rules
- The user's resource Drive folder (practice tests, audio, rubrics)
- The user-provided walkthrough video/screenshots for visual and task-flow inspiration
