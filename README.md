# TOEFL 2026 Trainer

A mobile-friendly preparation site for the **redesigned TOEFL iBT format used from January 21, 2026**. It covers all 12 official task types with original, unofficial practice material and a TOEFL-test-like interface.

The frontend remains static. Optional Writing and Speaking AI feedback uses a same-origin backend when the host configures one; local corrections and self-ratings continue to work without it.

## Run the static site locally

```bash
python3 -m http.server 8000 --bind 0.0.0.0
# open http://localhost:8000
```

There is no build step and no frontend runtime dependency. On a static-only host, AI requests are unavailable and the local self-check remains available. Microphone recording requires HTTPS or localhost.

### Optional local AI server

Node.js 22 is recommended. The zero-dependency `server.js` serves the same static files and adapts `/api/ai-feedback` to the Netlify handler.

```bash
cp .env.example .env
# Edit .env locally and supply the backend provider credential.
# This shell command loads the file; server.js does not auto-load it.
set -a
. ./.env
set +a
npm run dev
# open http://localhost:8000
```

On other shells/operating systems, provide the same variables through the environment instead. Never commit `.env`, put a provider key in frontend JavaScript, or paste a credential into chat. The local server blocks dotfiles, Git data, backend code, and tests from static requests.

## Study flow

1. **Initial level test** — `exam.html?mode=placement`
   - Reuses the existing question bank with detailed directions and module timers (about 26 minutes maximum).
   - Samples 11 task types and produces a baseline percentage/practice level for each section.
   - Reading and Listening are machine-checked. Writing and Speaking use self-ratings unless optional AI feedback is explicitly requested at review.
   - Results recommend the next three guided lessons.

2. **Guided practice and lessons** — `index.html#practice`
   - All 12 lessons use `exam.html?mode=practice&skill=…&lesson=…`.
   - Objective responses receive an immediate correction, expected answer, and task-specific TOEFL tip. The module timer pauses while feedback is open.
   - Writing and Speaking retain an untimed local self-check and offer optional, explicitly consented AI review when configured.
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
   - Results provide an unofficial practice grade/level, section comparisons with the baseline, corrections, and improvement recommendations. Up to 20 final attempts are saved.

The unlock thresholds are configurable study goals in `js/store.js`; they are not ETS rules.

## Optional AI feedback

AI review is **unofficial, AI-assisted feedback**, not an official ETS score, band conversion, or complete measure of language ability. AI can make mistakes; compare its comments with the prompt and official rubrics.

### Writing

- After the timed response, the untimed review shows a separate consent button for each saved response.
- Nothing is sent until that button is activated. The selected response and its prompt go to the configured backend and then to the chat-completions provider.
- Feedback can include a normalized 0–5 rating, criterion comments, strengths, corrections, tips, and an optional suggested rewrite.
- When AI ratings are available they inform the unofficial practice estimate. Otherwise the existing self-rating is used. In a multi-response task, each response uses its own AI rating or the self-rating fallback.

### Speaking transcription and assessment

- Record and stop a response, then explicitly approve each recording at the untimed review screen. Microphone denial or an unavailable recorder leaves the spoken-answer/self-check fallback intact.
- The selected audio Blob is encoded in the browser and sent to the same-origin backend for transcription. The transcript, prompt, and self-reported duration are then sent for assessment.
- Listen and Repeat also receives a deterministic transcript word-match estimate, combined with the AI rating on the backend. Interview feedback focuses on transcript evidence such as relevance, development, grammar, and vocabulary.
- **This is not complete acoustic or pronunciation analysis.** Duration is metadata supplied by the recorder, not an independent fluency measurement.
- AI ratings inform the unofficial practice estimate when present; local repetition/interview self-ratings remain the fallback.

### Privacy and provider costs

Avoid passwords, health details, addresses, and other sensitive information in responses and recordings. Only content you explicitly approve is uploaded; the analyzer itself never uploads data. Provider retention and privacy terms apply after upload, and transcription/chat usage may incur costs.

During an active attempt, full responses, recordings, and detailed AI reviews remain in memory. If you explicitly choose **Save and exit**, they are serialized into a local checkpoint in `localStorage`; recordings become local data URLs and are restored as Blobs on resume. Scores, objective corrections, attempt history, and an `aiUsed` boolean are persisted separately. Nothing is uploaded by the checkpoint itself.

Set provider usage/spending limits and monitor usage. `AI_ALLOWED_ORIGIN` and request-size limits reduce casual abuse but are not a substitute for quotas, monitoring, accounts, or durable rate limiting; this lightweight endpoint does not include those account controls.

## Save, exit, and resume

Use the **✕ Save and exit** button during an attempt. The confirmation explains exactly what will be stored locally. After confirmation, the site saves completed answers, unfinished Writing/review drafts, recordings, AI reviews, adaptive routes, corrections, and the remaining module time in this browser. **The timer pauses while you are away.** The currently open objective/Speaking question restarts; an open correction and Writing/review screens restore their saved state.

The dashboard shows the latest checkpoint with **Resume** and **Discard** actions. The exam welcome screen also offers Resume. Starting a new attempt asks before replacing its existing checkpoint. Finishing an attempt removes its checkpoint; Reset progress clears all checkpoints. If browser storage is full or a recording cannot be read, the site keeps you in the attempt and shows an error instead of redirecting and silently losing work.

This checkpoint is created by the explicit Save and exit action. Closing or reloading the browser tab is not a guaranteed save; use Save and exit first. Local checkpoints can contain sensitive practice content and audio, so use Discard or Reset on a shared device.

## Backend configuration

Copy `.env.example` for local use or set the variables in the hosting provider’s environment UI:

| Variable | Purpose |
| --- | --- |
| `AI_API_KEY` | Required backend provider credential; never shipped to the browser. |
| `AI_API_BASE` | OpenAI-compatible API base; defaults to `https://api.openai.com/v1`. |
| `AI_MODEL` | Chat assessment model; use a model supported by the configured provider. |
| `AI_TRANSCRIPTION_MODEL` | Audio transcription or audio-capable chat model. |
| `AI_TRANSCRIPTION_MODE` | `audio_transcriptions` or `chat_input_audio`. Leave unset for automatic selection; Google AI Studio bases use `chat_input_audio`. |
| `AI_JSON_MODE` | `json_object` by default; set `off` only for a compatible provider that cannot use JSON mode. |
| `AI_ALLOWED_ORIGIN` | Recommended exact site origin, without a trailing slash. Leave unset only for local same-origin testing. |
| `PORT` | Optional local server port; defaults to `8000`. |

The default OpenAI transcription mode requires `/audio/transcriptions`. Assessment always uses `/chat/completions`; Gemini chat-audio mode also uses that route for transcription. No live provider verification is performed by the test suite.

For Netlify, `netlify.toml` publishes the static root, registers `netlify/functions`, and routes `/api/ai-feedback` to the function. Set the environment variables in Netlify before enabling AI for users. GitHub Pages and other static-only hosts retain the non-AI fallback.

### Google Gemini

Google’s OpenAI-compatible documentation demonstrates audio input through `/chat/completions` with an `input_audio` content part, rather than the OpenAI `/audio/transcriptions` route. The backend automatically selects this `chat_input_audio` mode when `AI_API_BASE` has the host `generativelanguage.googleapis.com`. It can also be selected explicitly.

Example settings (the model names are documentation examples, not a guarantee of availability for every key):

```dotenv
AI_API_BASE=https://generativelanguage.googleapis.com/v1beta/openai/
AI_MODEL=gemini-3.5-flash-lite
AI_TRANSCRIPTION_MODEL=gemini-3.5-flash-lite
AI_TRANSCRIPTION_MODE=chat_input_audio
AI_JSON_MODE=json_object
```

Set `AI_MODEL` and `AI_TRANSCRIPTION_MODEL` to models available to your key that support the required chat, JSON, and audio features. Do not use an OpenAI `gpt-*` transcription model with the Google base URL. For Google Gemini base URLs, chat requests omit `temperature`, `top_p`, and `top_k`; other providers retain the existing `temperature: 0.2` default. This follows Google’s guidance for Gemini 3.5 and newer models without relying on brittle model-alias detection. Google labels its OpenAI-library compatibility as beta; a live request with your key is still required to verify the configuration. If transcription succeeds but assessment fails, check `AI_MODEL` and `AI_JSON_MODE` separately.

## Optional on-device performance analysis

The dashboard’s **Optional performance analysis** panel identifies the weakest current skill, full-test change from baseline, recent corrections, a recommended lesson, and actionable strategies. `js/analyzer.js` uses transparent rules on the device and does not itself upload data. It is separate from optional AI review; neither source is an official ETS grade or a 1–6 band prediction.

All scores, percentages, levels, and AI-assisted ratings are unofficial practice indicators.

## Prompt audio and recording

Listening clips use the supplied MP3 files and play once. Speaking prompts use browser speech synthesis started synchronously from the Play tap, with voice selection, cancellation, error handling, and a watchdog. If audio cannot play, a transcript fallback appears; that fallback does not replace the requirement to test audible prompts.

Automated audio tests verify speech-start calls, cancellation, media events, and recording Blobs. They cannot prove that a phone or browser produces audible sound. Verify prompt listening, one-play behavior, microphone permission, recording playback, and mobile layout on the target device after publishing.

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
index.html                 four-step dashboard, lesson scores, and optional analysis
exam.html                  shared level/practice/mock/final exam shell
lesson.html                backward-compatible redirect to guided practice
guide.html                 format, study-flow, scoring, privacy, and strategy guide
resources.html             official ETS resources, Drive folder, and visual references
css/style.css              responsive dashboard and shared pages
css/exam.css               test player, AI review, corrections, and mobile layouts
js/content.js              original lesson data for all 12 task types
js/exam-content.js         level/mock/final modules and guided-lesson builder
js/app.js                  dashboard rendering and recommendations
js/analyzer.js             optional on-device, rule-based performance analysis
js/store.js                versioned localStorage scores, attempts, and corrections
js/attempts.js             explicit local save/resume checkpoints, including recordings
js/exam.js                 timers, routing, scoring, consent, feedback, and results
js/ai.js                   same-origin browser AI client; no provider credential
js/audio.js                MP3, speech synthesis, and recording helpers
server.js                  optional local static server and AI adapter
netlify/functions/         server-side provider handler
netlify.toml               Netlify static/function routing
audio/*.mp3                recorded listening clips
tests/                     validator, smoke, mocked AI, audio, and exam suites
```

## Tests

```bash
npm ci
npm test
```

Or run the suites separately:

```bash
npm run test:validate
npm run test:smoke
npm run test:attempts
npm run test:ai
npm run test:audio
npm run test:exam
```

The validator checks local links, audio paths, task schemas, and answer keys. The smoke suite covers the dashboard, resume/discard card, analyzer, and legacy-data migration. The checkpoint suite covers local recording serialization/restoration, latest-attempt selection, deletion, corrupted data, and quota errors; exam tests also cover Writing drafts, objective answers, corrections, timers, and Speaking recording round trips. The AI suite runs Writing checks before Speaking checks and uses mocked provider responses for validation, normalization, transcription, word matching, browser payloads, error fallbacks, and the local server. The audio suite uses browser mocks. The exam suite plays the level test, a mock, the adaptive final, and every guided lesson end-to-end, including no-AI fallbacks and explicitly requested AI review.

These tests require no AI credential and make no live provider calls. They do not verify real provider behavior, deployment, microphone hardware, or audible speech on a physical device. No deployment is performed by the test command.

## Publish for phone use

The frontend can be hosted as static files on GitHub Pages, Netlify, or another HTTPS static host. For GitHub Pages, publish the repository root from the desired branch under **Settings → Pages → Build and deployment → Deploy from a branch**. The project URL is:

`https://nourbenchaaben.github.io/Toefl_prep_website/`

Use HTTPS for microphone recording on a phone. For AI on Netlify, configure the backend environment and exact allowed origin before publishing. After deployment, verify audio playback, recording permissions, consent/fallback behavior, and the mobile layout on the target device.

## Sources

- ETS Updated TOEFL iBT Test Overview and official Reading/Listening/Writing/Speaking lesson plans and rubrics
- ETS Teacher FAQ and official Listening guidance for adaptive modules and note-taking
- The supplied Google Drive resource folder
- The user-provided walkthrough video/screenshots for visual and task-flow inspiration
