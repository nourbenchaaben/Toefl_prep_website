/* Placement and final-mock content.
   Placement reuses the original lesson bank. The final adds new reading material,
   sentence-selection questions, two-stage module routing, and test-style directions.
   All items are original practice material and are not official ETS test content. */

const examLesson = (skill, id) => CONTENT[skill].lessons.find(lesson => lesson.id === id);

function examPassage(title, text) {
  return {
    title: title,
    paragraphs: text.split(/\n\n+/).map(paragraph => {
      const sentences = paragraph.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [paragraph];
      return sentences.map(sentence => sentence.trim()).filter(Boolean);
    })
  };
}

function existingWordsTask(id, textIndex) {
  const lesson = examLesson("reading", "read-words");
  const text = lesson.texts[textIndex || 0];
  const html = text.html.replace(/<b class='cw' data-a='([^']+)'>([^<]+)<\/b>/g, (match, answer, visible) => {
    const prefix = visible.replace(/_+$/, "");
    const suffix = answer.slice(prefix.length);
    return `<span class="exam-word" data-answer="${suffix}">${prefix}</span>`;
  });
  return {
    id: id,
    type: "complete-words",
    title: "Fill in the missing letters in the paragraph",
    instruction: "Type the missing letters. Read the whole sentence before you guess.",
    html: html
  };
}

function existingDailyTask(id, textIndex, questionCount) {
  const lesson = examLesson("reading", "read-daily");
  const text = lesson.texts[textIndex];
  return {
    id: id,
    type: "reading",
    title: text.kind === "email" ? "Read an email" : "Read in daily life",
    passage: { title: text.title, html: text.html },
    questions: text.questions.slice(0, questionCount || text.questions.length).map(q => Object.assign({ type: "mcq" }, q))
  };
}

function existingAcademicTask(id, questionCount) {
  const lesson = examLesson("reading", "read-academic");
  const passage = lesson.passages[0];
  return {
    id: id,
    type: "reading",
    title: passage.title,
    passage: examPassage(passage.title, passage.text),
    questions: passage.questions.slice(0, questionCount || passage.questions.length).map(q => Object.assign({ type: "mcq" }, q))
  };
}

function existingChooseTask(id, count) {
  const lesson = examLesson("listening", "listen-choose");
  return {
    id: id,
    type: "listen-choose",
    title: "Choose the best response",
    items: lesson.items.slice(0, count || lesson.items.length).map((item, index) => Object.assign({ id: id + "-" + index }, item))
  };
}

function existingListeningTask(id, lessonId, questionCount) {
  const lesson = examLesson("listening", lessonId);
  return {
    id: id,
    type: "listening",
    title: lesson.title,
    audio: lesson.audio,
    transcript: lesson.transcript,
    avatar: lessonId === "listen-talk" ? "🧑‍🏫" : lessonId === "listen-announcement" ? "📢" : "👥",
    questions: lesson.questions.slice(0, questionCount || lesson.questions.length).map(q => Object.assign({ type: "mcq" }, q))
  };
}

function existingBuildTask(id, count) {
  const lesson = examLesson("writing", "build-sentence");
  return {
    id: id,
    type: "build-sentence",
    title: "Make an appropriate sentence",
    items: lesson.items.slice(0, count || lesson.items.length).map((item, index) => Object.assign({ id: id + "-" + index }, item))
  };
}

function existingEmailTask(id, taskIndex, to, subject) {
  const task = examLesson("writing", "write-email").tasks[taskIndex];
  return {
    id: id,
    type: "email",
    title: "Write an email",
    situation: task.situation,
    bullets: task.bullets,
    to: to,
    subject: subject,
    sample: task.sample
  };
}

function existingDiscussionTask(id, taskIndex) {
  const task = examLesson("writing", "write-discussion").tasks[taskIndex];
  return {
    id: id,
    type: "discussion",
    title: "Write for an Academic Discussion",
    course: task.course,
    professor: task.professor,
    question: task.question,
    posts: task.posts,
    sample: task.sample
  };
}

function existingRepeatTask(id, count) {
  const lesson = examLesson("speaking", "speak-repeat");
  return {
    id: id,
    type: "listen-repeat",
    title: "Listen and repeat only once",
    scenario: "You are learning to welcome visitors at a university orientation event. Listen to the guide and repeat each sentence exactly.",
    visual: "🧭",
    sentences: lesson.sentences.slice(0, count || lesson.sentences.length)
  };
}

function existingInterviewTask(id, count) {
  const lesson = examLesson("speaking", "speak-interview");
  return {
    id: id,
    type: "interview",
    title: "Please answer the interviewer's questions",
    scenario: lesson.scenario,
    questions: lesson.questions.slice(0, count || lesson.questions.length),
    avatar: "👩‍💼"
  };
}

const writingReview = id => ({
  id: id,
  type: "writing-self",
  title: "Practice self-check — not part of the official test",
  items: [
    { id: "email", label: "Write an Email", hint: "Consider grammar, vocabulary, tone, organization, and whether you covered every required point." },
    { id: "discussion", label: "Academic Discussion", hint: "Consider your position, supporting example, response to classmates, language accuracy, and contribution." }
  ]
});

const speakingReview = (id, lessonId) => ({
  id: id,
  type: "speaking-self",
  title: "Speaking review — AI option and self-check",
  lessonId: lessonId || "all",
  hint: lessonId === "speak-repeat"
    ? "Request transcription and word-match feedback for any recorded sentence, or use the repetition ratings you already entered."
    : "Request transcription and assessment for any recorded answer, or use your own rubric ratings. AI feedback is optional and unofficial."
});

/* ---------- New final-mock reading material ---------- */
const finalWords = {
  id: "final-read-words",
  type: "complete-words",
  title: "Fill in the missing letters in the paragraph",
  instruction: "Type the missing letters. The first sentence is intact; use context for the rest.",
  html: "City trees do far more than decorate a street. Their leaves <span class='exam-word' data-answer='ture'>cap</span> dust and <span class='exam-word' data-answer='orb'>abs</span> some airborne <span class='exam-word' data-answer='utants'>poll</span>, while their roots help rainwater <span class='exam-word' data-answer='ak'>so</span> into the soil. During hot afternoons, a mature canopy can make a pavement feel <span class='exam-word' data-answer='arkably'>rem</span> cooler. Yet trees also need careful <span class='exam-word' data-answer='ning'>plan</span>. A species that <span class='exam-word' data-answer='ives'>thr</span> in one climate may struggle in another, and roots can <span class='exam-word' data-answer='age'>dam</span> pipes when they search for water. City planners therefore <span class='exam-word' data-answer='ect'>sel</span> species according to local conditions and leave enough space for growth. When these needs are considered early, trees can reduce energy use, support wildlife, and make <span class='exam-word' data-answer='borhoods'>neigh</span> healthier for everyone."
};

const finalDaily = {
  id: "final-read-email",
  type: "reading",
  title: "Read an email",
  passage: {
    title: "Community Center volunteer update",
    html: "<div class='mailcard exam-mailcard'><div class='mail-head'><b>To:</b> Saturday volunteers<br><b>From:</b> Community Center &lt;volunteer@center.org&gt;<br><b>Date:</b> 08/14/2026<br><b>Subject:</b> Orientation moved to Room 2</div><p>Hello everyone,</p><p>Thank you for volunteering at Saturday's community fair. The orientation will now begin at <b>9:30 a.m. in Room 2</b> instead of the main hall. Please bring your volunteer badge and a refillable water bottle.</p><p>If you cannot attend the orientation, watch the short briefing on our website before Friday evening. You will still need to check in at the welcome desk when you arrive.</p><p>We look forward to working with you.</p><p>Community Center Team</p></div>"
  },
  questions: [
    {
      type: "mcq",
      q: "What is the main purpose of this email?",
      options: ["To cancel the community fair", "To explain a change to volunteer orientation", "To ask volunteers to pay for badges", "To announce a new water bottle sale"],
      answer: 1
    },
    {
      type: "mcq",
      q: "What must a volunteer do if they miss the orientation?",
      options: ["Watch the online briefing before Friday evening", "Attend the main hall instead", "Bring a second water bottle", "Check in before Friday"],
      answer: 0
    }
  ]
};

const standardAcademic = existingAcademicTask("final-read-academic-standard", 5);
const standardFlatSentences = standardAcademic.passage.paragraphs.reduce((all, paragraph) => all.concat(paragraph), []);
standardAcademic.questions[1] = {
  type: "sentence",
  paragraph: 0,
  q: "Click on the sentence in paragraph 1 that explains why city temperatures stay high after sunset.",
  answer: standardFlatSentences.findIndex(sentence => sentence.includes("release the stored heat slowly"))
};

const challengePassage = examPassage("Why Cities Plant Tiny Forests", "City governments are turning small, overlooked spaces into dense pockets of woodland. These tiny forests can fit beside schools, behind apartment buildings, or along busy roads. Their compact size makes them useful where a traditional park would never fit, but their value comes from the variety of native plants growing close together.\n\nThe plants cool their surroundings in two ways. Their leaves shade the ground, and evaporation from leaves releases water vapor that absorbs heat. Just as important, the layered vegetation gives insects, birds, and soil organisms places to feed and shelter. Researchers caution that these benefits are not automatic: the wrong species, polluted soil, or too little water can leave a new forest struggling.\n\nMaintenance also changes as a tiny forest matures. During the first two years, volunteers may need to remove invasive weeds and water the young plants. Later, the canopy closes and the forest usually needs less care. City officials therefore see the early years as an investment rather than a finished project. If residents help monitor the site, a small patch of land can become a lasting refuge without requiring the space or budget of a full-sized park.");
const challengeFlatSentences = challengePassage.paragraphs.reduce((all, paragraph) => all.concat(paragraph), []);
const challengeAcademic = {
  id: "final-read-academic-challenge",
  type: "reading",
  title: challengePassage.title,
  passage: challengePassage,
  questions: [
    {
      type: "mcq",
      q: "The word ‘compact’ in paragraph 1 is closest in meaning to",
      options: ["sparse", "dense", "temporary", "expensive"],
      answer: 1
    },
    {
      type: "mcq",
      q: "According to paragraph 1, why are tiny forests useful?",
      options: ["They require no maintenance", "They fit where a traditional park would not", "They contain only one native species", "They replace the need for apartment buildings"],
      answer: 1
    },
    {
      type: "sentence",
      paragraph: 1,
      q: "Click on the sentence in paragraph 2 that describes a process absorbing heat.",
      answer: challengeFlatSentences.findIndex(sentence => sentence.includes("absorbs heat"))
    },
    {
      type: "mcq",
      q: "Why does the author mention polluted soil and too little water?",
      options: ["To show that the benefits depend on growing conditions", "To argue that cities should stop planting trees", "To compare tiny forests with traditional parks", "To explain why insects avoid native plants"],
      answer: 0
    },
    {
      type: "mcq",
      q: "All of the following are stated about tiny forests EXCEPT:",
      options: ["They can support insects and birds", "They may need watering during their first two years", "They usually need less care after the canopy closes", "They need no care during their first two years"],
      answer: 3
    }
  ]
};

const challengeTalk = {
  id: "final-listen-talk-challenge",
  type: "listening",
  title: "Listen to a talk about biology",
  audio: "audio/talk-2.mp3",
  avatar: "🧑‍🏫",
  transcript: [["Professor", "Today I want to examine how mycorrhizal fungi change the way trees respond to drought. These fungi grow around and inside plant roots. In exchange for sugars made during photosynthesis, the fungi extend the root system with fine filaments that can reach water in tiny soil pores. But this partnership is not always beneficial. When water is plentiful, a tree may give the fungus more carbon than it gains in nutrients. Researchers therefore describe the relationship as a balance that shifts with conditions. In a recent experiment, seedlings connected to fungal networks kept their leaves open longer during a dry week. However, the effect differed among species. Next, we will consider whether these networks can help forests recover after fire."]],
  questions: [
    {
      type: "mcq",
      q: "What is the main topic of the talk?",
      options: ["How fungi influence trees during drought", "How trees make sugars in their leaves", "Why forest fires destroy fungal networks", "How to plant trees in tiny soil pores"],
      answer: 0
    },
    {
      type: "mcq",
      q: "Why does the speaker mention sugars made during photosynthesis?",
      options: ["To explain what the tree provides to the fungus", "To show that fungi cannot survive near roots", "To compare photosynthesis with digestion", "To describe how trees respond to fire"],
      answer: 0
    },
    {
      type: "mcq",
      q: "What does the speaker imply about the partnership when water is plentiful?",
      options: ["It always increases tree growth", "Its costs can be greater than its benefits", "It stops the fungus from extending roots", "It prevents trees from making sugars"],
      answer: 1
    },
    {
      type: "mcq",
      q: "What will the speaker most likely discuss next?",
      options: ["The chemistry of photosynthesis", "How to identify different soil pores", "Whether fungal networks aid recovery after fire", "Why seedlings keep their leaves open"],
      answer: 2
    }
  ]
};

/* ---------- Placement: existing resource bank, shorter timers ---------- */
const placementExam = {
  id: "placement",
  title: "Placement Check",
  subtitle: "Find your starting level",
  description: "A shorter baseline drawn from the existing lesson bank. Your results create a recommended practice order; they are not an official TOEFL score.",
  disclaimer: "Unofficial placement only. Reading and Listening are auto-scored. Writing and Speaking offer optional AI feedback on the untimed review screens when a backend is configured; otherwise your own rubric ratings are used. Responses and recordings are sent only after you explicitly tap an AI feedback button.",
  sections: [
    {
      id: "reading",
      title: "Reading",
      intro: "Read each text and answer the questions. You can move at your own pace within the module timer.",
      modules: [{ id: "placement-reading", title: "Reading · Placement module", seconds: 300, tasks: [
        existingWordsTask("placement-read-words", 0),
        existingDailyTask("placement-read-email", 1, 2),
        existingAcademicTask("placement-read-academic", 3)
      ] }]
    },
    {
      id: "listening",
      title: "Listening",
      intro: "Audio plays once. You may take notes on paper. Answer the questions after each recording.",
      modules: [{ id: "placement-listening", title: "Listening · Placement module", seconds: 300, tasks: [
        existingChooseTask("placement-choose", 2),
        existingListeningTask("placement-conversation", "listen-conversation", 2),
        existingListeningTask("placement-announcement", "listen-announcement", 1)
      ] }]
    },
    {
      id: "writing",
      title: "Writing",
      intro: "Complete the sentence, email, and discussion tasks. Each timed module ends automatically when time expires.",
      modules: [
        { id: "placement-build", title: "Writing · Build a Sentence", seconds: 120, tasks: [existingBuildTask("placement-build-sentences", 3)] },
        { id: "placement-email", title: "Writing · Write an Email", seconds: 240, tasks: [existingEmailTask("placement-email-task", 0, "Club Coordinator", "Saturday camping trip")] },
        { id: "placement-discussion", title: "Writing · Academic Discussion", seconds: 360, tasks: [existingDiscussionTask("placement-discussion-task", 0)] },
        { id: "placement-writing-review", title: "Writing · Practice self-check", seconds: 0, practiceOnly: true, tasks: [writingReview("placement-writing-self")] }
      ]
    },
    {
      id: "speaking",
      title: "Speaking",
      intro: "Allow microphone access if you want to record. If recording is unavailable, respond aloud and use the self-check.",
      modules: [
        { id: "placement-repeat", title: "Speaking · Listen & Repeat", seconds: 90, tasks: [existingRepeatTask("placement-repeat-task", 3)] },
        { id: "placement-interview", title: "Speaking · Take an Interview", seconds: 120, tasks: [existingInterviewTask("placement-interview-task", 2)] },
        { id: "placement-speaking-review", title: "Speaking · Practice self-check", seconds: 0, practiceOnly: true, tasks: [speakingReview("placement-speaking-self")] }
      ]
    }
  ]
};

/* ---------- Final: official section order/timing, shortened item set ---------- */
const finalExam = {
  id: "final",
  title: "Realistic Final Mock",
  subtitle: "Reading → Listening → Writing → Speaking",
  description: "A test-style simulation with module timers and adaptive second modules. Reading and Listening use a shortened item set with the official base section times; Writing and Speaking include the full task counts.",
  disclaimer: "This is an unofficial practice simulation, not an ETS test. It does not produce an official 1–6 band score. Writing and Speaking use self-ratings unless you explicitly request optional AI feedback on the untimed review screens. Responses and recordings are not uploaded without that explicit action.",
  sections: [
    {
      id: "reading",
      title: "Reading",
      intro: "Reading has two modules. Your Module 1 performance selects the standard or challenge academic passage in Module 2. You cannot go back after continuing.",
      modules: [
        { id: "final-reading-1", title: "Reading · Module 1", seconds: 600, tasks: [finalWords] },
        { id: "final-reading-2", title: "Reading · Module 2", seconds: 1200, tasks: [finalDaily], variantTasks: { standard: [standardAcademic], challenge: [challengeAcademic] } }
      ]
    },
    {
      id: "listening",
      title: "Listening",
      intro: "Listening has two modules. Audio plays once, and you may take notes on paper. Module 1 performance selects the Module 2 academic talk.",
      modules: [
        { id: "final-listening-1", title: "Listening · Module 1", seconds: 840, tasks: [
          existingChooseTask("final-choose", 4),
          existingListeningTask("final-conversation", "listen-conversation", 2)
        ] },
        { id: "final-listening-2", title: "Listening · Module 2", seconds: 900, tasks: [existingListeningTask("final-announcement", "listen-announcement", 2)], variantTasks: {
          standard: [existingListeningTask("final-listen-talk-standard", "listen-talk", 4)],
          challenge: [challengeTalk]
        } }
      ]
    },
    {
      id: "writing",
      title: "Writing",
      intro: "Writing is linear. Build 10 sentences, write one email, and contribute to one academic discussion. Review your work before continuing.",
      modules: [
        { id: "final-build", title: "Writing · Build a Sentence", seconds: 360, tasks: [existingBuildTask("final-build-sentences", 10)] },
        { id: "final-email", title: "Writing · Write an Email", seconds: 420, tasks: [existingEmailTask("final-email-task", 1, "Course Support Team", "Unit 4 videos and assignment deadline")] },
        { id: "final-discussion", title: "Writing · Academic Discussion", seconds: 600, tasks: [existingDiscussionTask("final-discussion-task", 1)] },
        { id: "final-writing-review", title: "Writing · Practice self-check", seconds: 0, practiceOnly: true, tasks: [writingReview("final-writing-self")] }
      ]
    },
    {
      id: "speaking",
      title: "Speaking",
      intro: "Speaking is linear. Repeat 7 sentences and answer 4 interview questions. There is no preparation time; use the response timers.",
      modules: [
        { id: "final-repeat", title: "Speaking · Listen & Repeat", seconds: 240, tasks: [existingRepeatTask("final-repeat-task", 7)] },
        { id: "final-interview", title: "Speaking · Take an Interview", seconds: 240, tasks: [existingInterviewTask("final-interview-task", 4)] },
        { id: "final-speaking-review", title: "Speaking · Practice self-check", seconds: 0, practiceOnly: true, tasks: [speakingReview("final-speaking-self")] }
      ]
    }
  ]
};

/* ---------- Guided lessons and separate mock tests ---------- */
function guidedReview(skillId, lessonId, prefix) {
  if (skillId === "writing") {
    const isEmail = lessonId === "write-email";
    return {
      id: prefix + "-review",
      type: "writing-self",
      title: "Review your writing — correction and self-check",
      items: [{
        id: isEmail ? "email" : "discussion",
        label: isEmail ? "Write an Email" : "Academic Discussion",
        hint: isEmail ? "Check the greeting, required points, request, closing, grammar, and tone." : "Check your position, classmate reference, example, contribution, and language accuracy."
      }]
    };
  }
  if (skillId === "speaking") return speakingReview(prefix + "-review", lessonId);
  return null;
}

function buildPracticeExam(skillId, lessonId) {
  const lesson = examLesson(skillId, lessonId);
  if (!lesson) return null;
  const prefix = "guided-" + lessonId;
  let modules = [];
  const module = (suffix, seconds, tasks) => ({ id: prefix + "-" + suffix, title: lesson.title + " · Timed practice", seconds: seconds, tasks: tasks });
  switch (lessonId) {
    case "read-words":
      modules = [module("words", 600, lesson.texts.map((text, index) => existingWordsTask(prefix + "-words-" + index, index)))];
      break;
    case "read-daily":
      modules = [module("daily", 900, lesson.texts.map((text, index) => existingDailyTask(prefix + "-daily-" + index, index)))];
      break;
    case "read-academic":
      modules = [module("academic", 600, [existingAcademicTask(prefix + "-academic", 5)])];
      break;
    case "listen-choose":
      modules = [module("choose", 480, [existingChooseTask(prefix + "-choose", 4)])];
      break;
    case "listen-conversation":
    case "listen-announcement":
    case "listen-talk":
      modules = [module("listening", lessonId === "listen-talk" ? 600 : 480, [existingListeningTask(prefix + "-listening", lessonId)])];
      break;
    case "build-sentence":
      modules = [module("build", 360, [existingBuildTask(prefix + "-build", 10)])];
      break;
    case "write-email":
      modules = lesson.tasks.map((task, index) => module("email-" + index, 420, [existingEmailTask(prefix + "-email-" + index, index, index === 0 ? "Club Coordinator" : "Course Support Team", index === 0 ? "Saturday camping trip" : "Unit 4 videos and assignment deadline")]));
      break;
    case "write-discussion":
      modules = lesson.tasks.map((task, index) => module("discussion-" + index, 600, [existingDiscussionTask(prefix + "-discussion-" + index, index)]));
      break;
    case "speak-repeat":
      modules = [module("repeat", 240, [existingRepeatTask(prefix + "-repeat", 7)])];
      break;
    case "speak-interview":
      modules = [module("interview", 240, [existingInterviewTask(prefix + "-interview", 4)])];
      break;
  }
  const review = guidedReview(skillId, lessonId, prefix);
  if (review) modules.push({ id: prefix + "-review-module", title: "Correction and self-check", seconds: 0, practiceOnly: true, tasks: [review] });
  return {
    id: "practice",
    practice: true,
    skillId: skillId,
    lessonId: lessonId,
    activeSkills: [skillId],
    title: lesson.title + " — Guided practice",
    subtitle: "TOEFL-format lesson with corrections",
    description: "Read the directions, complete the timed tasks, and review a correction and a TOEFL-specific tip after every response. The timer pauses while you read feedback.",
    disclaimer: "Guided practice only. Objective corrections and performance analysis are rule-based and on-device. Writing and Speaking offer optional AI feedback on the untimed review screen when configured; otherwise self-ratings are used. Nothing is sent without your explicit AI button. AI feedback is not an official ETS result.",
    sections: [{ id: skillId, title: SKILL_META[skillId].name, intro: lesson.intro, modules: modules }]
  };
}

function makeMockExam(number) {
  return Object.assign({}, finalExam, {
    id: "mock" + number,
    mockNumber: number,
    title: "Mock Test " + number,
    subtitle: "Timed practice before the final test",
    description: "A full TOEFL-style mock with directions, module timers, adaptive Reading and Listening, and a correction review at the end. Use it to measure progress before the final test.",
    disclaimer: "Unofficial mock test. Reading and Listening use a shortened item set with official base section times. Writing and Speaking use self-ratings unless you explicitly request optional AI feedback at review. This is not an official ETS score.",
    sections: finalExam.sections,
    activeSkills: SKILL_ORDER.slice()
  });
}

const EXAM_CONTENT = { placement: placementExam, final: finalExam, mock: makeMockExam(1), mock2: makeMockExam(2) };
if (typeof window !== "undefined") {
  window.EXAM_CONTENT = EXAM_CONTENT;
  window.buildPracticeExam = buildPracticeExam;
}
