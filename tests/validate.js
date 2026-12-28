/* Static local-file, audio, task-schema, and answer-key validation. */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const ROOT = path.resolve(__dirname, "..");
const errors = [];
let taskCount = 0;
const audioFiles = new Set();

function fail(message) { errors.push(message); }
function exists(file) { return fs.existsSync(path.resolve(ROOT, file)); }
function checkAudio(file, label) {
  if (!file) return;
  if (!file.startsWith("audio/")) { fail(`${label}: unexpected audio path ${file}`); return; }
  audioFiles.add(file);
  if (!exists(file)) fail(`${label}: missing audio ${file}`);
}

// Local HTML links and assets.
const htmlFiles = fs.readdirSync(ROOT).filter(file => file.endsWith(".html"));
htmlFiles.forEach(file => {
  const html = fs.readFileSync(path.join(ROOT, file), "utf8");
  const attribute = /(?:href|src)=["']([^"']+)["']/g;
  let match;
  while ((match = attribute.exec(html))) {
    const url = match[1].trim();
    if (!url || /^(?:https?:)?\/\//.test(url) || /^(?:#|mailto:|data:|javascript:)/.test(url)) continue;
    const local = url.split(/[?#]/)[0];
    if (local && !exists(local)) fail(`${file}: missing local target ${local}`);
  }
});

// Local CSS assets, resolved relative to the stylesheet.
fs.readdirSync(path.join(ROOT, "css")).filter(file => file.endsWith(".css")).forEach(file => {
  const css = fs.readFileSync(path.join(ROOT, "css", file), "utf8");
  const urlPattern = /url\(["']?([^"')]+)["']?\)/g;
  let match;
  while ((match = urlPattern.exec(css))) {
    const url = match[1].trim();
    if (!url || /^(?:https?:)?\/\//.test(url) || /^(?:data:|#)/.test(url)) continue;
    const local = path.join("css", url.split(/[?#]/)[0]);
    if (!exists(local)) fail(`css/${file}: missing asset ${url}`);
  }
});

// Load the real content in one VM script, matching classic browser script scope.
const sandbox = { window: {}, console };
vm.createContext(sandbox);
const source = ["js/content.js", "js/exam-content.js"].map(file => fs.readFileSync(path.join(ROOT, file), "utf8")).join("\n");
vm.runInContext(source + "\n;this.__data = { CONTENT, SKILL_ORDER, EXAM_CONTENT, buildPracticeExam };", sandbox, { filename: "combined-content.js" });
const { CONTENT, SKILL_ORDER, EXAM_CONTENT, buildPracticeExam } = sandbox.__data;

function validOptionQuestion(question, label, passage) {
  if (!question || typeof question.q !== "string" || !question.q.trim()) { fail(`${label}: missing question text`); return; }
  if (question.type === "sentence") {
    if (!passage || !Array.isArray(passage.paragraphs)) { fail(`${label}: sentence question has no paragraphs`); return; }
    const sentences = passage.paragraphs.reduce((all, paragraph) => all.concat(paragraph), []);
    if (!Number.isInteger(question.answer) || question.answer < 0 || question.answer >= sentences.length) fail(`${label}: invalid sentence answer index`);
    return;
  }
  if (!Array.isArray(question.options) || question.options.length < 2) { fail(`${label}: invalid options`); return; }
  if (!Number.isInteger(question.answer) || question.answer < 0 || question.answer >= question.options.length) fail(`${label}: invalid MCQ answer index`);
}

function validateTask(task, label) {
  if (!task || typeof task.type !== "string" || typeof task.id !== "string") { fail(`${label}: invalid task`); return; }
  taskCount++;
  const at = `${label}/${task.id}`;
  switch (task.type) {
    case "complete-words": {
      const answers = [...String(task.html || "").matchAll(/data-answer=["']([^"']+)["']/g)].map(match => match[1]);
      if (!answers.length || answers.some(answer => !answer.trim())) fail(`${at}: missing word answers`);
      break;
    }
    case "reading":
      if (!task.passage) fail(`${at}: missing passage`);
      if (!Array.isArray(task.questions) || !task.questions.length) fail(`${at}: missing questions`);
      (task.questions || []).forEach((question, index) => validOptionQuestion(question, `${at}/question-${index}`, task.passage));
      break;
    case "listen-choose":
      if (!Array.isArray(task.items) || !task.items.length) fail(`${at}: missing response items`);
      (task.items || []).forEach((item, index) => {
        validOptionQuestion({ q: item.transcript || item.tts || "Response item", options: item.options, answer: item.answer }, `${at}/item-${index}`);
        checkAudio(item.audio, `${at}/item-${index}`);
        if (!item.audio && !item.tts && !item.transcript) fail(`${at}/item-${index}: no audio or fallback`);
      });
      break;
    case "listening":
      checkAudio(task.audio, at);
      if (!task.audio && !task.tts && !task.transcript) fail(`${at}: no audio or fallback`);
      if (!Array.isArray(task.questions) || !task.questions.length) fail(`${at}: missing questions`);
      (task.questions || []).forEach((question, index) => validOptionQuestion(question, `${at}/question-${index}`, task.passage));
      break;
    case "build-sentence":
      if (!Array.isArray(task.items) || !task.items.length) fail(`${at}: missing sentence items`);
      (task.items || []).forEach((item, index) => {
        if (!Array.isArray(item.tokens) || !Array.isArray(item.answer) || !item.answer.length) { fail(`${at}/item-${index}: invalid tokens/answer`); return; }
        const tokens = item.tokens.slice().sort();
        const answer = item.answer.slice().sort();
        if (JSON.stringify(tokens) !== JSON.stringify(answer)) fail(`${at}/item-${index}: answer must use every token exactly once`);
      });
      break;
    case "email":
      if (!task.situation || !Array.isArray(task.bullets) || task.bullets.length < 3 || !task.sample) fail(`${at}: incomplete email prompt`);
      break;
    case "discussion":
      if (!task.question || !Array.isArray(task.posts) || task.posts.length < 2 || !task.sample) fail(`${at}: incomplete discussion prompt`);
      break;
    case "listen-repeat":
      if (!Array.isArray(task.sentences) || !task.sentences.length || task.sentences.some(sentence => typeof sentence !== "string" || !sentence.trim())) fail(`${at}: invalid repeat sentences`);
      break;
    case "interview":
      // Interview prompts are open spoken responses, not MCQs.
      if (!Array.isArray(task.questions) || !task.questions.length || task.questions.some(question => typeof question !== "string" || !question.trim())) fail(`${at}: invalid interview prompts`);
      break;
    case "writing-self":
      if (!Array.isArray(task.items) || !task.items.length) fail(`${at}: missing writing self-check`);
      break;
    case "speaking-self":
      if (!task.hint) fail(`${at}: missing speaking self-check hint`);
      break;
    default:
      fail(`${at}: unknown task type ${task.type}`);
  }
}

function validateExam(exam, label) {
  if (!exam || !Array.isArray(exam.sections) || !exam.sections.length) { fail(`${label}: invalid exam`); return; }
  exam.sections.forEach(section => {
    if (!Array.isArray(section.modules) || !section.modules.length) fail(`${label}/${section.id}: missing modules`);
    (section.modules || []).forEach(module => {
      (module.tasks || []).forEach(task => validateTask(task, label));
      Object.values(module.variantTasks || {}).forEach(tasks => tasks.forEach(task => validateTask(task, label)));
    });
  });
}

if (SKILL_ORDER.length !== 4) fail(`Expected four skills, got ${SKILL_ORDER.length}`);
const lessonIds = new Set();
SKILL_ORDER.forEach(skill => {
  const lessons = CONTENT[skill] && CONTENT[skill].lessons;
  if (!Array.isArray(lessons) || !lessons.length) { fail(`Missing content for ${skill}`); return; }
  lessons.forEach(lesson => {
    if (lessonIds.has(lesson.id)) fail(`Duplicate lesson id ${lesson.id}`);
    lessonIds.add(lesson.id);
    const practice = buildPracticeExam(skill, lesson.id);
    if (!practice) { fail(`Could not build guided lesson ${lesson.id}`); return; }
    if (practice.activeSkills.length !== 1 || practice.activeSkills[0] !== skill) fail(`${lesson.id}: guided lesson must grade only ${skill}`);
    validateExam(practice, `practice/${lesson.id}`);
  });
});
if (lessonIds.size !== 12) fail(`Expected 12 unique lessons, got ${lessonIds.size}`);
["placement", "mock", "mock2", "final"].forEach(mode => {
  if (!EXAM_CONTENT[mode]) fail(`Missing exam mode ${mode}`);
  else validateExam(EXAM_CONTENT[mode], mode);
});

// Also check every raw content audio reference, including unused alternates.
function walkAudio(value, label) {
  if (!value || typeof value !== "object") return;
  Object.keys(value).forEach(key => {
    if (key === "audio" && typeof value[key] === "string") checkAudio(value[key], label);
    else walkAudio(value[key], label);
  });
}
walkAudio(CONTENT, "content");

if (errors.length) {
  console.error(errors.join("\n"));
  console.error(`\n${errors.length} VALIDATION ERROR(S)`);
  process.exit(1);
}
console.log(`ALL LOCAL LINKS, AUDIO PATHS, TASK SCHEMAS, AND ANSWER KEYS VALID (${taskCount} task instances, ${audioFiles.size} audio files, ${htmlFiles.length} HTML pages)`);
