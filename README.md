# TOEFL 2026 Trainer

A mobile-friendly, static preparation site for the **redesigned TOEFL iBT format used from January 21, 2026**. It covers all 12 official task types with original, unofficial practice material and a simple TOEFL-test-like interface.

## Run locally

```bash
python3 -m http.server 8000 --bind 0.0.0.0
# open http://localhost:8000
```

There is no build step and no runtime dependency. Microphone recording requires HTTPS or localhost; spoken-answer and self-check fallbacks remain available when recording or audio playback is unavailable.

## Study flow

1. **Initial level test** — `exam.html?mode=placement`
   - Reuses the existing question bank with detailed directions and module timers (about 26 minutes maximum).
   - Samples 11 task types and produces a baseline percentage/practice level for each section.
   - Reading and Listening are machine-checked. Writing and Speaking use clearly labeled self-ratings.
   - Results recommend the next three guided lessons.

2. **Guided practice and lessons** — `index.html#practice`
   - All 12 lessons use `exam.html?mode=practice&skill=…&lesson=…`, not the rejected gamified lesson path.
   - Objective responses receive an immediate correction, expected answer, and task-specific TOEFL tip. The module timer pauses while feedback is open.
   - Writing and Speaking show a response-saved message and an untimed self-check; the site does not claim automatic essay or speech scoring.
   - Recommendations use the baseline and current numeric lesson scores. A replay retains the best score while saving the latest attempt and corrections.
   - Old `lesson.html?skill=…&lesson=…` bookmarks redirect to the same guided player.

3. **Mock tests** — `exam.html?mode=mock` and `exam.html?mode=mock2`
   - Unlock after the level test and four completed guided lessons.
   - Use the official section order, module timers, and two-stage adaptive Reading/Listening.
   - Corrections and performance analysis appear after submission, keeping the timed attempt uninterrupted.
   - Mock attempts are saved separately from guided lessons and the final.

4. **Final test** — `exam.html?mode=final`
   - Unlocks after the level test, at least one mock, and a best score of at least 70% in every lesson. These are website study goals, not official ETS requirements.
   - Uses Reading → Listening → Writing → Speaking and the 90-minute base timing (30 + 29 + 23 + 8), with shortened Reading/Listening item sets and full Writing/Speaking task counts.
   - Module 1 performance routes Reading and Listening Module 2 to a standard or challenge variant. Modules cannot be revisited.
   - Results provide a final unofficial practice grade/level, section comparisons with the baseline, corrections, and improvement recommendations. Up to 20 final attempts are saved.

The unlock thresholds are configurable study goals in `js/store.js`; they are not ETS rules.

## Optional performance analysis

The dashboard’s **Optional performance analysis** panel identifies the weakest current skill, full-test change from baseline, recent corrections, a recommended lesson, and actionable strategies. `js/analyzer.js` uses transparent rules on the device. It does not upload data and is **not AI essay/speech scoring, an official ETS grade, or a 1–6 band prediction**.

All results are unofficial practice indicators. Written responses and recordings stay in memory during an attempt; only scores, objective corrections, and attempt history are persisted in `localStorage`. No responses are uploaded.

## Official format covered

| Section | Task types |
| --- | --- |
| Reading | Complete the Words · Read in Daily Life · Read an Academic Passage |
| Listening | Listen and Choose a Response · Listen to a Conversation · Listen to an Announcement · Listen to an Academic Talk |
| Writing | Build a Sentence · Write an Email · Write for an Academic Discussion |
| Speaking | Listen and Repeat · Take an Interview |

Content follows official ETS task specifications and lesson plans. Official ETS guidance confirms that Listening notes are allowed; audio in this trainer plays once. The supplied walkthrough video is a visual reference only, and ETS documentation overrides conflicting third-party rules.

## Project structure

```text
index.html             four-step dashboard, lesson scores, and optional analysis
exam.html              shared level/practice/mock/final exam shell
lesson.html            backward-compatible redirect to guided practice
guide.html             format, study-flow, scoring, and strategy guide
resources.html         official ETS resources, Drive folder, and visual references
css/style.css          simple responsive dashboard and shared pages
css/exam.css           test-style player, corrections, and mobile layouts
js/content.js          original lesson data for all 12 task types
js/exam-content.js     level/mock/final modules and guided-lesson builder
js/app.js              dashboard rendering and recommendations
js/analyzer.js         optional on-device, rule-based performance analysis
js/store.js            versioned localStorage scores, attempts, and corrections
js/exam.js             timers, directions, routing, scoring, feedback, and results
js/lesson.js           old-bookmark redirect
js/audio.js            MP3, speech synthesis, and recording helpers
audio/*.mp3            recorded listening clips
tests/validate.js      local links, audio, task schemas, and answer keys
tests/smoke.js         dashboard, analyzer, and data-migration tests
tests/exam.js          full level/mock/final and all-12-guided-lesson e2e tests
```

## Tests

```bash
npm ci
npm test
```

Or run the suites separately:

```bash
node tests/smoke.js
node tests/exam.js
```

The validator checks local links, audio paths, task schemas, and answer keys. The smoke suite covers the dashboard, analyzer, and legacy-data migration. The exam suite plays the level test, a mock, the adaptive final, and every guided lesson end-to-end. It also verifies separate attempt storage, score-based unlocks, best-score retention, correction display, timer pausing, timeout collection, and challenge-module routing.

## Publish for phone use

The site can be hosted as static files on GitHub Pages, Netlify, or another HTTPS static host. For GitHub Pages, publish the repository root from the desired branch under **Settings → Pages → Build and deployment → Deploy from a branch**. The project URL is:

`https://nourbenchaaben.github.io/Toefl_prep_website/`

No deployment is performed by the test command. Use HTTPS for microphone recording on a phone, and verify audio playback, recording permissions, and the mobile layout on the target device after publishing.

## Sources

- ETS Updated TOEFL iBT Test Overview and official Reading/Listening/Writing/Speaking lesson plans and rubrics
- ETS Teacher FAQ and official Listening guidance for adaptive modules and note-taking
- The supplied Google Drive resource folder
- The user-provided walkthrough video/screenshots for visual and task-flow inspiration
