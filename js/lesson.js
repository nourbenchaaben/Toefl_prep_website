/* Lesson player — renders one lesson based on ?skill=&lesson= */
(() => {
  const params = new URLSearchParams(location.search);
  const skillId = params.get("skill");
  const lessonId = params.get("lesson");
  const skill = CONTENT[skillId];
  const lesson = skill && skill.lessons.find(l => l.id === lessonId);

  if (!lesson) { location.href = "index.html"; return; }

  const meta = SKILL_META[skillId];
  document.documentElement.style.setProperty("--accent", meta.color);

  const $ = (sel) => document.querySelector(sel);
  const stage = $("#stage");
  const fill = $("#progress-fill");
  const label = $("#progress-label");
  const chip = $("#task-chip");

  let mistakes = 0;
  // Productive tasks add 0–1 self-check ratings; objective lessons leave this empty.
  const selfRatings = [];
  let unit = 0;
  let unitsTotal = 1;
  let doneUnits = 0;

  function setProgress(done, total) { doneUnits = done; unitsTotal = total; label.textContent = `${done}/${total}`; fill.style.width = (total ? (100 * done / total) : 0) + "%"; }
  function bumpProgress() { setProgress(Math.min(doneUnits + 1, unitsTotal), unitsTotal); }
  function countUnits(n) { unit = n; setProgress(0, n); }

  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }
  const shuffle = (a) => a.slice().sort(() => Math.random() - 0.5);

  /* ------------------------------------------------ MCQ engine */
  function renderMCQ(q, onDone, mediaBuilder) {
    stage.innerHTML = "";
    const card = el("div", "card");
    if (mediaBuilder) { const m = el("div", "media-zone"); mediaBuilder(m); card.appendChild(m); }
    const qel = el("h3", "q-text", q.q);
    card.appendChild(qel);
    const opts = el("div", "options");
    q.options.forEach((opt, i) => {
      const b = el("button", "opt", opt);
      b.addEventListener("click", () => {
        if (opts.classList.contains("locked")) return;
        if (i === q.answer) {
          opts.classList.add("locked");
          b.classList.add("correct");
          showExplain(q.explain);
          setTimeout(() => { bumpProgress(); onDone(); }, 1100);
        } else {
          mistakes++;
          b.classList.add("wrong", "shake");
          setTimeout(() => b.classList.remove("shake"), 400);
          opts.classList.add("miss");
        }
      });
      opts.appendChild(b);
    });
    card.appendChild(opts);
    const exp = el("div", "explain hidden");
    card.appendChild(exp);
    stage.appendChild(card);
  }

  function showExplain(text) {
    const exp = stage.querySelector(".explain");
    if (!exp) return;
    exp.innerHTML = `<b>Why?</b> ${text}`;
    exp.classList.remove("hidden");
  }

  function audioZone(sources, note) {
    // sources: array of {src} or {tts, gender}; note: hint text
    const zone = el("div", "audio-panel");
    const btn = el("button", "btn-audio", "▶ Play audio");
    const tip = el("p", "audio-note", note || "");
    btn.addEventListener("click", () => {
      btn.disabled = true;
      btn.textContent = "🔊 Playing…";
      const playNext = (i) => {
        if (i >= sources.length) {
          btn.textContent = "↻ Replay (practice only)";
          btn.disabled = false;
          return;
        }
        const s = sources[i];
        if (s.src) AudioKit.playClip(s.src, () => playNext(i + 1));
        else AudioKit.speak(s.tts, { gender: s.gender || "male" }).then(() => playNext(i + 1));
      };
      playNext(0);
    });
    zone.appendChild(btn);
    if (note) zone.appendChild(tip);
    return zone;
  }

  /* ------------------------------------------------ type renderers */

  function buildSteps() {
    const steps = [];
    switch (lesson.type) {

      case "complete-words": {
        const totalBlanks = lesson.texts.reduce((n, t) => n + (t.html.match(/class='cw'/g) || []).length, 0);
        countUnits(totalBlanks);
        lesson.texts.forEach((text, ti) => {
          steps.push(() => renderCompleteWords(text, ti, () => advanceStep()));
        });
        break;
      }

      case "daily-life":
      case "academic-passage": {
        const src = lesson.type === "daily-life" ? lesson.texts : lesson.passages;
        const totalQs = src.reduce((n, t) => n + t.questions.length, 0);
        countUnits(totalQs);
        src.forEach((t) => {
          t.questions.forEach((q) => {
            steps.push(() => renderMCQ(q, () => advanceStep(), (m) => {
              m.appendChild(el("div", "textcard", `
                <div class="textcard-title">${t.title || ""}</div>
                ${t.text ? `<p class="passage">${t.text.replace(/\n\n/g, "</p><p class='passage'>")}</p>` : t.html}`));
            }));
          });
        });
        break;
      }

      case "listen-choose": {
        countUnits(lesson.items.length);
        lesson.items.forEach((item) => {
          steps.push(() => renderMCQ({ q: "Choose the most appropriate response:", options: item.options, answer: item.answer, explain: item.explain },
            () => advanceStep(),
            (m) => m.appendChild(audioZone([{ src: item.audio }], "🎧 On the real test, audio plays only once."))));
        });
        break;
      }

      case "listen-conversation":
      case "listen-announcement":
      case "listen-talk": {
        countUnits(lesson.questions.length);
        lesson.questions.forEach((q, qi) => {
          steps.push(() => renderMCQ(q, () => advanceStep(), (m) => {
            m.appendChild(audioZone([{ src: lesson.audio }], "🎧 Plays once on the real test — notes allowed."));
            if (qi === lesson.questions.length - 1) {
              const tr = el("details", "transcript");
              tr.innerHTML = "<summary>Show transcript</summary>" +
                lesson.transcript.map(([who, line]) => `<p><b>${who}:</b> ${line}</p>`).join("");
              m.appendChild(tr);
            }
          }));
        });
        break;
      }

      case "build-sentence": {
        countUnits(lesson.items.length);
        lesson.items.forEach((item) => {
          steps.push(() => renderBuildSentence(item, () => advanceStep()));
        });
        break;
      }

      case "email": {
        countUnits(lesson.tasks.length * 2);
        lesson.tasks.forEach((task) => {
          steps.push(() => renderEmail(task, () => advanceStep()));
          steps.push(() => renderSelfCheck(task, () => advanceStep()));
        });
        break;
      }

      case "discussion": {
        countUnits(lesson.tasks.length * 2);
        lesson.tasks.forEach((task) => {
          steps.push(() => renderDiscussion(task, () => advanceStep()));
          steps.push(() => renderSelfCheck(task, () => advanceStep()));
        });
        break;
      }

      case "listen-repeat": {
        countUnits(lesson.sentences.length);
        lesson.sentences.forEach((sentence) => {
          steps.push(() => renderListenRepeat(sentence, () => advanceStep()));
        });
        break;
      }

      case "interview": {
        countUnits(lesson.questions.length + 1);
        steps.push(() => renderIntroScenario(() => advanceStep()));
        lesson.questions.forEach((q) => {
          steps.push(() => renderInterviewQ(q, () => advanceStep()));
        });
        steps.push(() => renderRubric(() => finish()));
        break;
      }
    }
    return steps;
  }

  /* --- Complete the Words --- */
  function renderCompleteWords(text, ti, onDone) {
    stage.innerHTML = "";
    const card = el("div", "card");
    card.appendChild(el("div", "textcard-title", `Text ${ti + 1}: ${text.title}`));
    card.appendChild(el("p", "cw-note", "Type the missing letters for the highlighted word, then press Check."));
    const passage = el("div", "passage cw-passage", text.html);
    card.appendChild(passage);
    const blanks = Array.from(passage.querySelectorAll(".cw"));
    const row = el("div", "cw-row");
    const input = el("input", "cw-input");
    input.setAttribute("autocomplete", "off");
    input.setAttribute("autocapitalize", "off");
    const check = el("button", "btn-primary", "Check");
    const reveal = el("button", "btn-ghost hidden", "Show answer");
    const msg = el("div", "cw-msg");
    row.appendChild(input); row.appendChild(check); row.appendChild(reveal);
    card.appendChild(row); card.appendChild(msg);
    stage.appendChild(card);

    let bi = 0;
    let wrongHere = 0;
    const activate = () => {
      if (bi >= blanks.length) return;
      blanks.forEach(b => b.classList.remove("active"));
      blanks[bi].classList.add("active");
      input.value = "";
      input.focus();
      reveal.classList.add("hidden");
      wrongHere = 0;
      msg.textContent = "";
    };
    const advance = () => {
      bumpProgress();
      bi++;
      if (bi >= blanks.length) {
        card.appendChild(el("p", "done-note", "✅ Text complete!"));
        setTimeout(onDone, 800);
      } else activate();
    };
    const doCheck = () => {
      const target = blanks[bi].getAttribute("data-a");
      if (input.value.trim().toLowerCase() === target.toLowerCase()) {
        blanks[bi].textContent = target;
        blanks[bi].classList.remove("active");
        blanks[bi].classList.add("done");
        msg.textContent = "";
        advance();
      } else {
        mistakes++;
        wrongHere++;
        msg.textContent = "Not quite — read the sentence again for meaning.";
        input.classList.add("shake");
        setTimeout(() => input.classList.remove("shake"), 400);
        if (wrongHere >= 2) reveal.classList.remove("hidden");
      }
    };
    check.addEventListener("click", doCheck);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") doCheck(); });
    reveal.addEventListener("click", () => {
      const target = blanks[bi].getAttribute("data-a");
      blanks[bi].textContent = target;
      blanks[bi].classList.remove("active");
      blanks[bi].classList.add("done", "revealed");
      advance();
    });
    activate();
  }

  /* --- Build a Sentence --- */
  function renderBuildSentence(item, onDone) {
    stage.innerHTML = "";
    const card = el("div", "card");
    card.appendChild(el("p", "bs-lead", "Make an appropriate sentence:"));
    const bubble = el("div", "bubble", item.prompt);
    card.appendChild(bubble);
    const answer = el("div", "bs-answer");
    const bank = el("div", "bs-bank");
    const status = el("div", "bs-status");
    const actions = el("div", "row-actions");
    const check = el("button", "btn-primary", "Check");
    const clear = el("button", "btn-ghost", "Clear");
    check.disabled = true;
    actions.appendChild(check); actions.appendChild(clear);
    card.appendChild(answer); card.appendChild(bank); card.appendChild(actions); card.appendChild(status);
    stage.appendChild(card);

    const placed = [];
    const bankTokens = shuffle(item.tokens);
    const render = () => {
      answer.innerHTML = ""; bank.innerHTML = "";
      item.tokens.forEach((tok, i) => {
        if (placed.includes(i)) return;
        const b = el("button", "token", tok);
        b.addEventListener("click", () => { placed.push(i); render(); });
        bank.appendChild(b);
      });
      placed.forEach((i) => {
        const b = el("button", "token placed", item.tokens[i]);
        b.addEventListener("click", () => { placed.splice(placed.indexOf(i), 1); render(); });
        answer.appendChild(b);
      });
      check.disabled = placed.length !== item.tokens.length;
    };
    render();

    clear.addEventListener("click", () => { placed.length = 0; status.textContent = ""; render(); });
    check.addEventListener("click", () => {
      const built = placed.map(i => item.tokens[i]);
      const ok = built.length === item.answer.length && built.every((t, k) => t === item.answer[k]);
      if (ok) {
        bank.innerHTML = "";
        answer.classList.add("good");
        status.textContent = "✓ Correct!";
        setTimeout(() => { bumpProgress(); onDone(); }, 900);
      } else {
        mistakes++;
        answer.classList.add("bad", "shake");
        status.textContent = "✗ Not yet — try a different order.";
        setTimeout(() => { answer.classList.remove("bad", "shake"); }, 600);
      }
    });
  }

  /* --- Email task --- */
  function renderEmail(task, onDone) {
    stage.innerHTML = "";
    const card = el("div", "card");
    card.appendChild(el("span", "taskchip", task.kind === "academic" ? "Academic setting" : "Social setting"));
    card.appendChild(el("p", "bs-lead", "Your email task"));
    card.appendChild(el("p", "situation", task.situation));
    const ul = el("ul", "bullets");
    task.bullets.forEach(b => ul.appendChild(el("li", "", b)));
    card.appendChild(ul);

    const timer = el("div", "timer", "07:00");
    const ta = el("textarea", "write-box");
    ta.rows = 12;
    ta.placeholder = "Write your email here. Use complete sentences.";
    const wc = el("div", "wc", "0 words");
    const row = el("div", "row-actions");
    const submit = el("button", "btn-primary", "Submit email");
    row.appendChild(submit);
    card.appendChild(timer); card.appendChild(ta); card.appendChild(wc); card.appendChild(row);
    stage.appendChild(card);

    ta.addEventListener("input", () => {
      const n = ta.value.trim() ? ta.value.trim().split(/\s+/).length : 0;
      wc.textContent = n + " words";
    });

    let secs = 420;
    const iv = setInterval(() => {
      secs--;
      const m = String(Math.floor(secs / 60)).padStart(2, "0");
      const s = String(secs % 60).padStart(2, "0");
      timer.textContent = `${m}:${s}`;
      timer.classList.toggle("low", secs <= 60);
      if (secs <= 0) { clearInterval(iv); submit.click(); }
    }, 1000);

    submit.addEventListener("click", () => {
      clearInterval(iv);
      AudioKit.stopAll();
      bumpProgress();
      onDone();
    }, { once: true });
  }

  /* --- Academic Discussion task --- */
  function renderDiscussion(task, onDone) {
    stage.innerHTML = "";
    const card = el("div", "card");
    card.appendChild(el("div", "textcard-title", `${task.course}`));
    const prof = el("div", "post prof");
    prof.innerHTML = `<div class="post-who">👩‍🏫 ${task.professor}</div><p>${task.question}</p>`;
    card.appendChild(prof);
    task.posts.forEach(p => {
      const d = el("div", "post");
      d.innerHTML = `<div class="post-who" style="color:${p.color}">💬 ${p.name}</div><p>${p.text}</p>`;
      card.appendChild(d);
    });
    card.appendChild(el("p", "bs-lead", "Write your own post. Express and support your opinion — add something new (at least 100 words)."));

    const timer = el("div", "timer", "10:00");
    const ta = el("textarea", "write-box");
    ta.rows = 10;
    ta.placeholder = "Type your discussion post here…";
    const wc = el("div", "wc", "0 words");
    const row = el("div", "row-actions");
    const submit = el("button", "btn-primary", "Post response");
    row.appendChild(submit);
    card.appendChild(timer); card.appendChild(ta); card.appendChild(wc); card.appendChild(row);
    stage.appendChild(card);

    ta.addEventListener("input", () => {
      const n = ta.value.trim() ? ta.value.trim().split(/\s+/).length : 0;
      wc.textContent = n + " words" + (n < 100 ? " — aim for at least 100" : " ✓");
      wc.classList.toggle("ok", n >= 100);
    });

    let secs = 600;
    const iv = setInterval(() => {
      secs--;
      const m = String(Math.floor(secs / 60)).padStart(2, "0");
      const s = String(secs % 60).padStart(2, "0");
      timer.textContent = `${m}:${s}`;
      timer.classList.toggle("low", secs <= 60);
      if (secs <= 0) { clearInterval(iv); submit.click(); }
    }, 1000);

    submit.addEventListener("click", () => {
      clearInterval(iv);
      bumpProgress();
      onDone();
    }, { once: true });
  }

  /* --- shared self-check + sample --- */
  function renderSelfCheck(task, onDone) {
    stage.innerHTML = "";
    const card = el("div", "card");
    card.appendChild(el("h3", "q-text", "Check your response"));
    card.appendChild(el("p", "hint-text", "On the real test, this task is scored by AI on language use, topic development, and how well you cover every point. Rate yourself honestly:"));
    const items = task.bullets || [
      "I expressed and supported a clear opinion",
      "I responded to at least one classmate's point",
      "I added a new idea to the discussion"
    ];
    const list = el("div", "checklist");
    items.forEach((b) => {
      const row = el("label", "checkrow");
      row.innerHTML = `<input type="checkbox"> <span>${b}</span>`;
      list.appendChild(row);
    });
    if (task.kind === "academic" || !task.kind) {
      list.appendChild(Object.assign(el("label", "checkrow"), { innerHTML: `<input type="checkbox"><span>I used a range of grammar and vocabulary accurately</span>` }));
    }
    card.appendChild(list);

    const details = el("details", "sample");
    details.innerHTML = `<summary>View a strong response</summary><pre class="sample-text">${task.sample.replace(/</g, "&lt;")}</pre>`;
    card.appendChild(details);

    const row = el("div", "row-actions");
    const next = el("button", "btn-primary", "Continue");
    row.appendChild(next);
    card.appendChild(row);
    stage.appendChild(card);
    next.addEventListener("click", () => {
      const boxes = Array.from(list.querySelectorAll("input[type='checkbox']"));
      const checked = boxes.filter(box => box.checked).length;
      selfRatings.push(boxes.length ? checked / boxes.length : 0);
      bumpProgress();
      onDone();
    });
  }

  /* --- Listen & Repeat --- */
  function renderListenRepeat(sentence, onDone) {
    stage.innerHTML = "";
    const card = el("div", "card");
    card.appendChild(el("p", "hint-text", "Listen once, then repeat the sentence aloud, exactly as you heard it."));

    const play = el("button", "btn-audio", "▶ Hear the sentence");
    const rec = el("button", "btn-primary hidden", "🎙 Hold nothing — just tap to record");
    rec.textContent = "🎙 Record your repetition";
    const recStatus = el("p", "rec-status");
    const mine = el("button", "btn-ghost hidden", "▶ Play my recording");
    const reveal = el("button", "btn-ghost hidden", "Show the sentence");
    const rate = el("div", "rate-row hidden");
    const transcript = el("p", "transcript-line hidden", sentence);
    card.appendChild(play); card.appendChild(rec); card.appendChild(recStatus);
    card.appendChild(mine); card.appendChild(reveal); card.appendChild(rate); card.appendChild(transcript);
    stage.appendChild(card);

    let recorder = null, lastUrl = null;
    play.addEventListener("click", async () => {
      play.disabled = true;
      play.textContent = "🔊 Playing…";
      const ok = await AudioKit.speak(sentence, { gender: "female", rate: 0.95 });
      play.textContent = ok ? "✓ Played — repeat it now!" : "⚠ Audio unavailable — read the sentence below";
      if (!ok) { transcript.classList.remove("hidden"); showRate(); }
      play.disabled = false;
      play.classList.add("played");
      rec.classList.remove("hidden");
    });

    rec.addEventListener("click", async () => {
      if (recorder) return;
      try {
        recStatus.textContent = "● Recording… (max 12 s)";
        recorder = await AudioKit.startRecording(12000, (t) => { recStatus.textContent = `● Recording… ${t} s (max 12 s)`; });
      } catch (e) {
        recStatus.textContent = e.message === "denied"
          ? "🎤 Microphone unavailable — say the sentence aloud anyway, then rate yourself."
          : "🎤 Recording is not supported here — say the sentence aloud, then rate yourself.";
        rec.classList.add("hidden");
        reveal.classList.remove("hidden");
        showRate();
        return;
      }
      rec.disabled = true;
      setTimeout(async () => {
        lastUrl = await recorder.stop();
        recorder = null;
        recStatus.textContent = "✓ Recorded";
        rec.disabled = false;
        rec.textContent = "🎙 Record again";
        mine.classList.remove("hidden");
        mine.onclick = () => { new Audio(lastUrl).play(); };
        reveal.classList.remove("hidden");
        showRate();
      }, 12100);
    });

    reveal.addEventListener("click", () => {
      transcript.classList.remove("hidden");
      showRate();
    });

    function showRate() {
      rate.classList.remove("hidden");
      rate.innerHTML = "";
      [["Perfect ✓", 0, 1], ["Close ~", 0, 0.5], ["Missed ✗", 1, 0]].forEach(([labelText, miss, score]) => {
        const b = el("button", "opt small", labelText);
        b.addEventListener("click", () => {
          if (miss) mistakes++;
          selfRatings.push(score);
          bumpProgress();
          onDone();
        });
        rate.appendChild(b);
      });
    }
  }

  /* --- Interview --- */
  function renderIntroScenario(onDone) {
    stage.innerHTML = "";
    const card = el("div", "card");
    card.appendChild(el("div", "textcard-title", lesson.scenario.title));
    card.appendChild(el("p", "situation", lesson.scenario.text));
    card.appendChild(el("p", "hint-text", "The interviewer will ask four questions. You have 45 seconds for each answer. Speak naturally — don't rush, don't stop."));
    const row = el("div", "row-actions");
    const b = el("button", "btn-primary", "Start interview");
    row.appendChild(b); card.appendChild(row);
    stage.appendChild(card);
    b.addEventListener("click", onDone);
  }

  function renderInterviewQ(question, onDone) {
    stage.innerHTML = "";
    const card = el("div", "card");
    const play = el("button", "btn-audio", "▶ Hear the question");
    const rec = el("button", "btn-primary hidden", "🎙 Record your answer (45 s)");
    const recStatus = el("p", "rec-status");
    const mine = el("button", "btn-ghost hidden", "▶ Play my answer");
    const next = el("button", "btn-primary hidden", "Next question");
    card.appendChild(play); card.appendChild(rec); card.appendChild(recStatus);
    card.appendChild(mine); card.appendChild(next);
    stage.appendChild(card);

    let recorder = null, lastUrl = null;
    play.addEventListener("click", async () => {
      play.disabled = true;
      play.textContent = "🔊 Interviewer speaking…";
      const ok = await AudioKit.speak(question, { gender: "male", rate: 0.98 });
      play.textContent = ok ? "✓ Question played" : "⚠ Audio unavailable";
      play.disabled = false;
      if (ok) rec.classList.remove("hidden");
      else {
        card.insertBefore(el("p", "transcript-line", question), rec);
        rec.classList.remove("hidden");
      }
    });

    rec.addEventListener("click", async () => {
      if (recorder) return;
      try {
        recStatus.textContent = "● Recording… (max 45 s)";
        recorder = await AudioKit.startRecording(45000, (t) => {
          if (t % 5 === 0) recStatus.textContent = `● Recording… ${t} s`;
        });
      } catch (e) {
        recStatus.textContent = "🎤 Recording unavailable — answer aloud anyway.";
        rec.classList.add("hidden");
        next.classList.remove("hidden");
        // The Next question handler records progress once, just like recorded answers.
        return;
      }
      rec.disabled = true;
      const stopAt = setTimeout(async () => {
        lastUrl = await recorder.stop();
        recorder = null;
        recStatus.textContent = "✓ 45 s — answer recorded";
        mine.classList.remove("hidden");
        mine.onclick = () => { new Audio(lastUrl).play(); };
        next.classList.remove("hidden");
      }, 45100);
      rec.textContent = "🎙 Recording…";
      rec.onclick = () => {
        clearTimeout(stopAt);
        (async () => {
          lastUrl = await recorder.stop();
          recorder = null;
          recStatus.textContent = "✓ Answer recorded";
          mine.classList.remove("hidden");
          mine.onclick = () => { new Audio(lastUrl).play(); };
          next.classList.remove("hidden");
        })();
      };
    });

    next.addEventListener("click", () => { bumpProgress(); onDone(); }, { once: true });
  }

  /* --- Interview rubric self-score --- */
  function renderRubric(onDone) {
    stage.innerHTML = "";
    const card = el("div", "card");
    card.appendChild(el("h3", "q-text", "Score yourself (0–5 scale)"));
    card.appendChild(el("p", "hint-text", "Like the real Speaking section, responses are rated on delivery, language use, and topic development."));
    lesson.rubric.forEach(r => {
      card.appendChild(el("div", "rubric-row", `<b>${r.band}</b> — ${r.desc}`));
    });
    const sel = el("select", "band-select");
    const placeholder = el("option", "", "Choose your rating");
    placeholder.value = "";
    sel.appendChild(placeholder);
    for (let b = 5; b >= 0; b--) {
      const o = el("option", "", `${b} / 5`);
      o.value = b;
      sel.appendChild(o);
    }
    sel.value = "";
    card.appendChild(el("p", "hint-text", "Your estimated band:"));
    card.appendChild(sel);
    const row = el("div", "row-actions");
    const fin = el("button", "btn-primary", "Finish lesson");
    fin.disabled = true;
    row.appendChild(fin); card.appendChild(row);
    stage.appendChild(card);
    sel.addEventListener("change", () => { fin.disabled = sel.value === ""; });
    fin.addEventListener("click", () => {
      if (sel.value === "") return;
      selfRatings.push(Number(sel.value) / 5);
      onDone();
    }, { once: true });
  }

  /* ------------------------------------------------ finish */
  function finish() {
    AudioKit.stopAll();
    const selfAverage = selfRatings.length ? selfRatings.reduce((sum, score) => sum + score, 0) / selfRatings.length : null;
    const res = Store.completeLesson(skillId, lessonId, lesson.xp, mistakes, selfAverage);
    const stars = res.stars;
    chip.textContent = "Lesson complete";
    setProgress(unitsTotal, unitsTotal);
    stage.innerHTML = "";
    const card = el("div", "card finish");
    card.appendChild(el("div", "finish-stars", "★".repeat(stars) + `<span class="dim">` + "★".repeat(3 - stars) + "</span>"));
    card.appendChild(el("h2", "", "Lesson complete!"));
    card.appendChild(el("p", "finish-xp", `+${res.xpEarned} XP ${res.firstTime ? "" : "(replay)"}`));
    const feedback = selfAverage !== null && selfAverage < 0.75
      ? `Self-check average: ${Math.round(selfAverage * 100)}% — review the rubric and replay to improve your mastery.`
      : mistakes === 0
        ? "Perfect run — no mistakes. That's exactly how the real section feels."
        : `${mistakes} mistake${mistakes > 1 ? "s" : ""} — replay the lesson to go for 3 stars.`;
    card.appendChild(el("p", "hint-text", feedback));
    const row = el("div", "row-actions center");
    const lessons = skill.lessons;
    const li = lessons.findIndex(l => l.id === lessonId);
    if (li < lessons.length - 1) {
      const nx = lessons[li + 1];
      const bNext = el("a", "btn-primary", `Next: ${nx.title}`);
      bNext.href = `lesson.html?skill=${skillId}&lesson=${nx.id}`;
      row.appendChild(bNext);
    }
    const bHome = el("a", "btn-ghost", "Back to path");
    bHome.href = "index.html";
    row.appendChild(bHome);
    card.appendChild(row);
    stage.appendChild(card);
    updateHeaderStats();
  }

  /* ------------------------------------------------ header stats */
  function updateHeaderStats() {
    const set = (sel, v) => { const n = $(sel); if (n) n.textContent = v; };
    set("#stat-xp", Store.state.xp);
    set("#stat-streak", Store.state.streak.count);
    set("#stat-days", Store.state.daily.date === new Date().toISOString().slice(0, 10) ? Store.state.daily.xp : 0);
  }

  /* ------------------------------------------------ boot */
  chip.textContent = `${meta.icon} ${meta.name} · ${lesson.title}`;
  $("#lesson-sub").textContent = lesson.subtitle;
  updateHeaderStats();

  stage.innerHTML = "";
  const introCard = el("div", "card intro");
  introCard.appendChild(el("h2", "", lesson.title));
  introCard.appendChild(el("p", "hint-text", lesson.intro));
  const row = el("div", "row-actions center");
  const start = el("button", "btn-primary big", "Start");
  row.appendChild(start);
  introCard.appendChild(row);
  stage.appendChild(introCard);

  const steps = buildSteps();
  let i = 0;
  function advanceStep() { i++; if (i < steps.length) steps[i](); else finish(); }
  start.addEventListener("click", () => { steps[0](); });

  $("#quit").addEventListener("click", () => {
    if (confirm("Leave the lesson? Progress in this lesson will be lost.")) location.href = "index.html";
  });
})();
