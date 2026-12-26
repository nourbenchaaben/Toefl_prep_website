# 🦉 TOEFL 2026 Trainer

A Duolingo-style practice site for the **redesigned TOEFL iBT (from January 21, 2026)**.
All **12 official task types** across the four sections, in short gamified lessons with XP,
streaks, daily goals and star ratings.

## Live preview

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Static site — no build step, no dependencies needed to run.

## Lessons (mirrors the official 2026 format)

| Section | Task types covered |
| --- | --- |
| 📖 Reading | Complete the Words · Read in Daily Life · Read an Academic Passage |
| 🎧 Listening | Listen & Choose a Response · Listen to a Conversation · Listen to an Announcement · Listen to an Academic Talk |
| ✍️ Writing | Build a Sentence · Write an Email (7-min timer) · Write for an Academic Discussion (10-min timer, 100+ words) |
| 🗣️ Speaking | Listen & Repeat (7 sentences) · Take an Interview (4 × 45 s) |

Content follows the official ETS task specifications and the four official ETS lesson plans
(Reading / Listening / Speaking / Writing) — same instructions, timing, question styles and
scoring criteria. Practice items are original, written in the official style.

## Features

- Duolingo-style skill paths, unit banners, lesson nodes with ★ ratings
- XP, daily goal bar, day streak (saved in `localStorage`)
- Immediate feedback with explanations, mistakes counter, stars per lesson (replays earn half XP)
- Listening lessons use real recorded audio (`audio/*.mp3`); prompts elsewhere use the browser's
  speech synthesis, with graceful transcript fallback when audio is unavailable
- Speaking lessons record your voice with `MediaRecorder` and let you compare + self-rate on the
  official 0–5 band descriptors
- `guide.html` — the 2026 format, scoring (1–6 band scale) and ETS strategies
- `resources.html` — official ETS resources, rubrics and your Drive resource folder

## Structure

```
index.html            dashboard with skill paths
lesson.html           lesson player (all 12 task types)
guide.html            test format & scoring guide
resources.html        curated official resources
css/style.css         Duolingo-inspired UI
js/content.js         all lesson data (12 task types)
js/app.js             dashboard rendering
js/lesson.js          lesson engine (MCQ, word completion, sentence builder, timers, recording)
js/store.js           localStorage progress store
js/audio.js           mp3 clips + speech synthesis + recording helpers
audio/*.mp3           recorded voice clips (student + professor voices)
tests/smoke.js        jsdom end-to-end smoke tests (npm i jsdom, then node tests/smoke.js)
```

## Sources

- ETS Updated TOEFL iBT Test Overview (2026) and official lesson-plan PDFs
- The user's resource Drive folder (practice tests, audio, rubrics)
