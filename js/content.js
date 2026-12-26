/* TOEFL 2026 Trainer — lesson content
   Format follows the official ETS task specifications (updated TOEFL iBT, Jan 21 2026)
   and the official ETS lesson plans. Practice items are original, written in the same style. */

const SKILL_ORDER = ["reading", "listening", "writing", "speaking"];

const SKILL_META = {
  reading:    { name: "Reading",    icon: "📖", color: "#58cc02", time: "~30 min", items: "50 items", note: "Two-stage adaptive" },
  listening:  { name: "Listening",  icon: "🎧", color: "#1cb0f6", time: "~29 min", items: "47 items", note: "Two-stage adaptive" },
  writing:    { name: "Writing",    icon: "✍️", color: "#ce82ff", time: "~23 min", items: "12 items", note: "Linear" },
  speaking:   { name: "Speaking",   icon: "🗣️", color: "#ff9600", time: "~8 min",  items: "11 items", note: "AI scored" }
};

const CONTENT = {

  /* ============================== READING ============================== */
  reading: {
    lessons: [

      {
        id: "read-words",
        title: "Complete the Words",
        subtitle: "Type the missing letters",
        icon: "🔤",
        xp: 20,
        type: "complete-words",
        intro: "A short academic paragraph appears. The second half of some words has been removed. Read for meaning, then type the missing letters for each word.",
        texts: [
          {
            title: "The Honeybee Colony",
            html: "The honeybee has fascinated scientists for centuries. Bees live together in large groups called <b class='cw' data-a='colonies'>col____</b>, where each member performs a specific job. Worker bees are <b class='cw' data-a='responsible'>respons____</b> for collecting <b class='cw' data-a='nectar'>nec____</b>, the sweet liquid found inside <b class='cw' data-a='flowers'>flo____</b>. Nectar is carried back to the hive in a special <b class='cw' data-a='stomach'>stom____</b> and then passed from bee to bee until it <b class='cw' data-a='gradually'>gradu____</b> turns into honey. Honey serves as the colony's main source of <b class='cw' data-a='energy'>ener____</b> during the winter months. Scientists have <b class='cw' data-a='discovered'>discov____</b> that bees <b class='cw' data-a='communicate'>communic____</b> the location of food through a complex dance — a finding that changed how we <b class='cw' data-a='understand'>underst____</b> animal behavior."
          },
          {
            title: "The Printing Press",
            html: "Before the printing press was invented, books were copied <b class='cw' data-a='entirely'>ent____</b> by hand. This process was slow and <b class='cw' data-a='expensive'>expen____</b>, so only the wealthy could <b class='cw' data-a='afford'>aff____</b> to own more than a few books. In the fifteenth century, Johannes Gutenberg developed a system of movable metal <b class='cw' data-a='letters'>let____</b> that could be reused again and again. For the first time, printers were able to <b class='cw' data-a='produce'>produ____</b> hundreds of copies in weeks rather than years. Ideas began to spread faster than ever before, and <b class='cw' data-a='scientific'>scient____</b> progress accelerated across Europe. <b class='cw' data-a='literacy'>Liter____</b> rates rose as books became cheaper, and <b class='cw' data-a='knowledge'>knowl____</b> that had once belonged to a few scholars was now <b class='cw' data-a='available'>avail____</b> to ordinary readers. Historians consider Gutenberg's press one of the most <b class='cw' data-a='influential'>influ____</b> inventions in human history."
          }
        ]
      },

      {
        id: "read-daily",
        title: "Read in Daily Life",
        subtitle: "Notices, emails & messages",
        icon: "📬",
        xp: 15,
        type: "daily-life",
        intro: "You will see short texts people read every day: notices, emails and text messages. Answer 2–3 questions about each one.",
        texts: [
          {
            kind: "notice",
            title: "City Public Library — Holiday Schedule",
            html: "<div class='notice'><h4>📚 CITY PUBLIC LIBRARY</h4><p class='notice-sub'>Holiday Schedule · December 20 – January 5</p><ul><li>Open <b>9 a.m. – 5 p.m.</b> · <b>Sundays closed</b></li><li>Storytime (ages 4–7) now starts at <b>10:30 a.m.</b></li><li>Book-return drop: <b>open 24 hours</b>, next to the main entrance</li><li>Second floor <b>closed for renovation</b></li><li>Late fees <b>waived until January 15</b></li></ul></div>",
            questions: [
              {
                q: "What is the main purpose of this notice?",
                options: [
                  "To invite children to sign up for storytime",
                  "To inform readers about changed services during the holidays",
                  "To announce that the library is closing permanently",
                  "To encourage readers to pay their late fees early"
                ],
                answer: 1,
                explain: "The notice lists holiday hours, a new storytime time, and renovation news — its purpose is to inform readers about changes."
              },
              {
                q: "According to the notice, which of these is possible?",
                options: [
                  "Returning a book at midnight",
                  "Attending storytime on a Sunday",
                  "Visiting the second floor in December",
                  "Borrowing without ever paying a late fee"
                ],
                answer: 0,
                explain: "The book-return drop is open 24 hours, so a book can be returned at night. Sundays are closed, the second floor is under renovation, and fees are only waived until January 15."
              }
            ]
          },
          {
            kind: "email",
            title: "Email from your professor",
            html: "<div class='mailcard'><div class='mail-head'><b>From:</b> Dr. Elena Marsh &lt;e.marsh@westgate.edu&gt;<br><b>To:</b> All Chemistry 201 students<br><b>Subject:</b> Thursday lab moved to Friday</div><p>Dear students,</p><p>Because the ventilation system is being inspected, this week's lab cannot take place on Thursday afternoon as planned. The lab will instead run on <b>Friday from 2 to 5 p.m. in Room 118</b>.</p><p>If the Friday time creates a serious conflict with another class, <b>email me before Wednesday evening</b> and we will arrange a make-up session.</p><p>Please bring your lab notebooks. The safety quiz at the start of the session <b>will still count toward your grade</b>.</p><p>— Dr. Marsh</p></div>",
            questions: [
              {
                q: "Why was the lab session rescheduled?",
                options: [
                  "Room 118 was already booked on Thursday",
                  "The professor has a conflict on Thursday",
                  "The ventilation system is being inspected",
                  "Students asked for more time to prepare"
                ],
                answer: 2,
                explain: "The first sentence gives the reason: the ventilation system is being inspected."
              },
              {
                q: "What does Dr. Marsh ask students with a conflict to do?",
                options: [
                  "Skip the lab and study at home",
                  "Email her before Wednesday evening",
                  "Take the safety quiz online instead",
                  "Come to the lab an hour early on Friday"
                ],
                answer: 1,
                explain: "\"If the Friday time creates a serious conflict… email me before Wednesday evening.\""
              },
              {
                q: "What will happen to the safety quiz?",
                options: [
                  "It will be canceled this week",
                  "It will move to next week",
                  "It will still count toward the grade",
                  "It will become optional"
                ],
                answer: 2,
                explain: "The email states the quiz \"will still count toward your grade\"."
              }
            ]
          },
          {
            kind: "chat",
            title: "Text messages",
            html: "<div class='chat'><div class='msg in'><b>Sam:</b> u still selling ur bike??</div><div class='msg out'><b>Alex:</b> yep. 90 and it's urs</div><div class='msg in'><b>Sam:</b> does it have lights?</div><div class='msg out'><b>Alex:</b> front one works. back one needs battery</div><div class='msg in'><b>Sam:</b> can u hold it till friday? i get paid then</div><div class='msg out'><b>Alex:</b> sure. if i get another offer b4 then i'll text u</div><div class='msg in'><b>Sam:</b> fair enough 👍</div></div>",
            questions: [
              {
                q: "What has Alex agreed to do?",
                options: [
                  "Fix the rear light before Friday",
                  "Keep the bike for Sam until Friday",
                  "Lower the price to eighty dollars",
                  "Deliver the bike to Sam's house"
                ],
                answer: 1,
                explain: "\"sure. if i get another offer b4 then i'll text u\" — Alex agrees to hold the bike until Friday."
              },
              {
                q: "What does \"b4\" mean in Alex's message?",
                options: ["Before", "By four o'clock", "For four days", "Floor 4"],
                answer: 0,
                explain: "In texting shorthand, \"b4\" stands for \"before\"."
              },
              {
                q: "What should Sam keep in mind?",
                options: [
                  "The price could rise after Friday",
                  "The front light is broken",
                  "Alex may sell the bike to someone else first",
                  "Payment must be made in cash only"
                ],
                answer: 2,
                explain: "Alex says \"if i get another offer b4 then i'll text u\" — the bike might be sold to another buyer before Friday."
              }
            ]
          }
        ]
      },

      {
        id: "read-academic",
        title: "Read an Academic Passage",
        subtitle: "1 passage · 5 questions",
        icon: "🎓",
        xp: 25,
        type: "academic-passage",
        intro: "You will see an academic passage of about 200 words — like the expository texts used on the real test — followed by five questions. No background knowledge is needed.",
        passages: [
          {
            title: "Urban Heat Islands",
            text: "On a hot summer day, the air above a large city can be several degrees warmer than the air over the countryside just a few kilometers away. Scientists call this difference the urban heat island effect. The cause lies in the materials cities are built from. Concrete, asphalt, and dark rooftops absorb sunlight during the day and release the stored heat slowly at night, so city temperatures stay high long after sunset. Green spaces, by contrast, cool the air through a process called evapotranspiration, in which water evaporating from leaves carries heat away, much like sweating cools the human body.\n\nHeat islands do more than make summer afternoons uncomfortable. Higher temperatures increase the demand for air conditioning, which raises energy use and pollution. Warm air also traps pollutants near the ground, worsening air quality. Cities around the world are testing solutions. Some install reflective roofs that bounce sunlight back into the sky. Others plant trees along streets or build green roofs covered with vegetation. Studies in several cities suggest that even a modest increase in greenery can lower peak summer temperatures by two or three degrees — a small change that could meaningfully reduce heat-related illness.",
            questions: [
              {
                q: "What is the passage mainly about?",
                options: [
                  "Why cities are warmer than nearby rural areas and how the effect can be reduced",
                  "How air conditioning changed life in large cities",
                  "The history of building materials from concrete to glass",
                  "Why people are moving from rural areas into cities"
                ],
                answer: 0,
                explain: "The passage explains the cause of the urban heat island effect, its consequences, and the solutions cities are testing."
              },
              {
                q: "According to the passage, why do city temperatures stay high after sunset?",
                options: [
                  "Because traffic continues to produce heat at night",
                  "Because building materials release stored heat slowly",
                  "Because air conditioning units run all night",
                  "Because warm air rises from underground parking"
                ],
                answer: 1,
                explain: "Concrete, asphalt, and dark rooftops \"release the stored heat slowly at night.\""
              },
              {
                q: "Why does the author compare evapotranspiration to sweating?",
                options: [
                  "To show that plants are similar to animals",
                  "To explain how evaporation carries heat away and cools the air",
                  "To suggest that cities should build public swimming pools",
                  "To prove that green spaces make people uncomfortable"
                ],
                answer: 1,
                explain: "\"much like sweating cools the human body\" — the comparison explains the cooling mechanism."
              },
              {
                q: "What can be inferred about planting trees along city streets?",
                options: [
                  "It is more expensive than installing reflective roofs",
                  "It is a solution some cities are already trying",
                  "It cools the air mainly by blocking the wind",
                  "It increases the demand for air conditioning"
                ],
                answer: 1,
                explain: "\"Others plant trees along streets…\" — tree planting is listed among the solutions cities are testing right now."
              },
              {
                q: "What does the passage suggest about a modest increase in city greenery?",
                options: [
                  "It could noticeably reduce heat-related illness",
                  "It would eliminate air pollution completely",
                  "It has no measurable effect on temperature",
                  "It makes summer afternoons more uncomfortable"
                ],
                answer: 0,
                explain: "The final sentence: a two- or three-degree drop \"could meaningfully reduce heat-related illness.\""
              }
            ]
          }
        ]
      }
    ]
  },

  /* ============================== LISTENING ============================== */
  listening: {
    lessons: [

      {
        id: "listen-choose",
        title: "Listen & Choose a Response",
        subtitle: "4 items · pick the best reply",
        icon: "💬",
        xp: 15,
        type: "listen-choose",
        intro: "You will hear a short question or statement. On the real test, audio plays ONCE and you cannot read it. Choose the most appropriate response.",
        items: [
          {
            audio: "audio/lcr-1.mp3",
            options: [
              "Economics is my favorite class this semester.",
              "It's closed on Sundays, but you can order the textbook online tonight.",
              "The textbook costs about sixty dollars new.",
              "My economics class meets in the science building."
            ],
            answer: 1,
            explain: "The speaker asks whether the bookstore is open on Sunday because a textbook is needed. The best reply answers the question and offers a solution."
          },
          {
            audio: "audio/lcr-2.mp3",
            options: [
              "The lecture hall is next to the cafeteria.",
              "I usually take notes on paper, not on a laptop.",
              "Try the lost-and-found in the student center — someone has probably turned it in.",
              "Laptops are expensive to repair these days."
            ],
            answer: 2,
            explain: "The speaker is worried about a laptop left behind. Only the lost-and-found suggestion responds to \"What am I supposed to do now?\""
          },
          {
            audio: "audio/lcr-3.mp3",
            options: [
              "No worries — we saved you a seat. We're still on the first page of the review sheet.",
              "The bridge is made of steel and concrete.",
              "You should take the elevator next time.",
              "Accidents are against university rules."
            ],
            answer: 0,
            explain: "The speaker apologizes for being late. The natural response reassures them and describes what the group is doing."
          },
          {
            audio: "audio/lcr-4.mp3",
            options: [
              "Thursday is the fourth day of the week.",
              "Not at all — as long as I get it before Friday's meeting.",
              "I don't know how to write a report.",
              "The draft is twelve pages long."
            ],
            answer: 1,
            explain: "The speaker asks permission to send the draft a day late. \"Would you mind…?\" is answered with \"Not at all\" plus a condition."
          }
        ]
      },

      {
        id: "listen-conversation",
        title: "Listen to a Conversation",
        subtitle: "1 dialogue · 2 questions",
        icon: "👥",
        xp: 20,
        type: "listen-conversation",
        intro: "You will hear a short conversation between two speakers. On the real test it plays ONCE — you may take notes. Then answer two questions.",
        audio: "audio/conv-1.mp3",
        transcript: [
          ["Student", "Excuse me, is this where I sign up for a group study room in the library?"],
          ["Staff", "Yes, it is. You can book a room online up to a week in advance, but honestly, they go very quickly during final exams."],
          ["Student", "Oh no. My presentation is this Friday, and my group still needs somewhere to rehearse with a projector."],
          ["Staff", "Then I'd book one for tomorrow evening. There's a cancellation list as well, but tomorrow morning the schedule is usually wide open."]
        ],
        questions: [
          {
            q: "What does the student want to do?",
            options: [
              "Borrow a projector for the weekend",
              "Sign up for a final exam room",
              "Rehearse a presentation with her group",
              "Reserve a space for a club meeting"
            ],
            answer: 2,
            explain: "\"My presentation is this Friday, and my group still needs somewhere to rehearse with a projector.\""
          },
          {
            q: "What does the staff member suggest?",
            options: [
              "Booking a room for tomorrow evening",
              "Waiting on the cancellation list only",
              "Asking a professor for a classroom",
              "Moving the presentation to next week"
            ],
            answer: 0,
            explain: "\"Then I'd book one for tomorrow evening.\" The cancellation list is mentioned as an extra option, not the main suggestion."
          }
        ]
      },

      {
        id: "listen-announcement",
        title: "Listen to an Announcement",
        subtitle: "Campus announcement · 3 questions",
        icon: "📢",
        xp: 20,
        type: "listen-announcement",
        intro: "You will hear an announcement like those made in academic settings. It plays ONCE on the real test. Listen for times, places, and changes.",
        audio: "audio/ann-1.mp3",
        transcript: [
          ["Announcer", "Good morning, everyone. This is a reminder for students in the field biology course. Our trip to the coastal research station leaves Saturday at seven a.m. from the east parking lot, so please arrive fifteen minutes early. Bring rubber boots, a water bottle, and a packed lunch — we will return around four in the afternoon. If it rains on Saturday, the trip will be postponed to the following weekend, so check your university email on Friday evening for a confirmation message."]
        ],
        questions: [
          {
            q: "When should students arrive at the east parking lot?",
            options: ["At 7:15 a.m.", "By 6:45 a.m.", "At 4:00 p.m.", "By Friday evening"],
            answer: 1,
            explain: "The bus leaves at 7:00 a.m. and students should \"arrive fifteen minutes early\" — that is 6:45 a.m."
          },
          {
            q: "What will happen if it rains on Saturday?",
            options: [
              "The trip will be shortened",
              "The trip will move to Room 118",
              "The trip will be postponed to the following weekend",
              "The trip will be canceled for the term"
            ],
            answer: 2,
            explain: "\"If it rains on Saturday, the trip will be postponed to the following weekend.\""
          },
          {
            q: "What does the speaker ask students to do on Friday evening?",
            options: [
              "Pack their lunch for the trip",
              "Check their email for a confirmation",
              "Return their rubber boots",
              "Confirm their seat with the driver"
            ],
            answer: 1,
            explain: "\"…check your university email on Friday evening for a confirmation message.\""
          }
        ]
      },

      {
        id: "listen-talk",
        title: "Listen to an Academic Talk",
        subtitle: "Psychology talk · 4 questions",
        icon: "🎓",
        xp: 25,
        type: "listen-talk",
        intro: "You will hear a short academic talk (100–250 words) from a field such as psychology, history, or life science. It plays ONCE on the real test. Then answer four questions.",
        audio: "audio/talk-1.mp3",
        transcript: [
          ["Professor", "Today we'll look at how the mind recovers from long periods of concentration. When you focus on a difficult task — say, studying for an exam — your attention eventually wears out. Psychologists call this mental fatigue. One way to restore attention is through what researchers call soft fascination. Soft fascination happens when your surroundings hold your attention effortlessly — watching clouds drift across the sky, or leaves moving in the wind. Because the scene is gentle, part of your mind stays free to wander, and that is exactly what allows it to recharge. Hard fascination is different. A fast-paced video game or a tense movie also captures your attention, but so completely that the brain gets no room to rest at all. So while both feel engaging, only soft fascination seems to restore your ability to concentrate. Next week we'll test this idea with a small experiment right here on campus."]
        ],
        questions: [
          {
            q: "What is the main topic of the talk?",
            options: [
              "How the mind recovers from mental fatigue",
              "How to design better video games",
              "Why exams cause stress for students",
              "How weather affects mood on campus"
            ],
            answer: 0,
            explain: "The talk opens with recovery from concentration and develops the ideas of soft and hard fascination."
          },
          {
            q: "Why does the speaker mention a video game?",
            options: [
              "To compare two kinds of games",
              "To introduce the idea of mental fatigue",
              "As an example of hard fascination",
              "To encourage students to relax more often"
            ],
            answer: 2,
            explain: "\"A fast-paced video game or a tense movie also captures your attention, but so completely that the brain gets no room to rest\" — that is hard fascination."
          },
          {
            q: "Which of these is an example of soft fascination?",
            options: [
              "Watching leaves move in the wind",
              "Playing a fast-paced game",
              "Studying for an exam",
              "Watching a tense movie"
            ],
            answer: 0,
            explain: "The speaker's examples of soft fascination are \"watching clouds drift… or leaves moving in the wind.\""
          },
          {
            q: "What does the speaker say will happen next week?",
            options: [
              "The class will visit a neuroscience lab",
              "Students will take part in a small campus experiment",
              "The professor will assign a paper on attention",
              "There will be a quiz on mental fatigue"
            ],
            answer: 1,
            explain: "\"Next week we'll test this idea with a small experiment right here on campus.\""
          }
        ]
      }
    ]
  },

  /* ============================== WRITING ============================== */
  writing: {
    lessons: [

      {
        id: "build-sentence",
        title: "Build a Sentence",
        subtitle: "10 items · order the words",
        icon: "🧩",
        xp: 20,
        type: "build-sentence",
        intro: "You see one intact sentence, then a reply with its words in the wrong order. Tap the words to build a grammatical sentence that responds naturally.",
        items: [
          { prompt: "How was your first week at the research lab?",
            tokens: ["turned out", "The", "helped with", "I", "experiments", "better than expected"],
            answer: ["The", "experiments", "I", "helped with", "turned out", "better than expected"] },
          { prompt: "Why are you taking the statistics course online?",
            tokens: ["fit my work schedule", "section", "that", "was offered remotely", "The only"],
            answer: ["The only", "section", "that", "fit my work schedule", "was offered remotely"] },
          { prompt: "What did the guest speaker discuss?",
            tokens: ["How", "renewable energy", "has changed", "farming", "in her region"],
            answer: ["How", "renewable energy", "has changed", "farming", "in her region"] },
          { prompt: "Are you joining the study group this semester?",
            tokens: ["are held", "the meetings", "Only if", "somewhere near", "the science library"],
            answer: ["Only if", "the meetings", "are held", "somewhere near", "the science library"] },
          { prompt: "Did the professor extend the deadline?",
            tokens: ["submissions", "on the last day", "Yes", "are now due", "of the month"],
            answer: ["Yes", "submissions", "are now due", "on the last day", "of the month"] },
          { prompt: "Who is giving the tour of the new engineering building?",
            tokens: ["One of", "who designed", "the students", "the solar panel system"],
            answer: ["One of", "the students", "who designed", "the solar panel system"] },
          { prompt: "What was your roommate's reaction to the news?",
            tokens: ["so excited", "She", "was", "that she called", "her parents", "immediately"],
            answer: ["She", "was", "so excited", "that she called", "her parents", "immediately"] },
          { prompt: "Where should we meet before the concert?",
            tokens: ["at the café", "Let's", "coffee", "grab", "across from", "the main gate"],
            answer: ["Let's", "grab", "coffee", "at the café", "across from", "the main gate"] },
          { prompt: "Do you think the field trip is worth the extra fee?",
            tokens: ["make the concepts", "visits to real laboratories", "Absolutely", "easier to remember", "because"],
            answer: ["Absolutely", "because", "visits to real laboratories", "make the concepts", "easier to remember"] },
          { prompt: "What happened after the fire alarm went off during the exam?",
            tokens: ["gathered outside", "Everyone", "while", "was checked", "the building", "from top to bottom"],
            answer: ["Everyone", "gathered outside", "while", "the building", "was checked", "from top to bottom"] }
        ]
      },

      {
        id: "write-email",
        title: "Write an Email",
        subtitle: "2 scenarios · 7 min each",
        icon: "📧",
        xp: 15,
        type: "email",
        intro: "You get a real-life scenario. Write an email that covers every required point. You have 7 minutes per email on the real test — the timer is on.",
        tasks: [
          {
            kind: "social",
            situation: "You recently joined the university hiking club. This weekend the club is organizing a two-day camping trip to Blue Ridge Park, but you can only attend on Saturday.",
            bullets: [
              "Introduce yourself briefly",
              "Explain that you can join only on Saturday",
              "Ask whether transportation from campus is provided"
            ],
            sample: "Dear Ms. Alvarez,\n\nMy name is Karim, and I joined the hiking club last week after seeing your table at the activities fair. I am writing about this weekend's camping trip to Blue Ridge Park.\n\nI would love to take part, but I have a family commitment on Sunday, so I can only join the group on Saturday. Is it still worth coming for the first day? I would be happy to help set up the campsite in the morning.\n\nAlso, could you let me know whether transportation from campus is provided? If not, I can probably share a ride with other members.\n\nThank you very much, and I look forward to hearing from you.\n\nBest regards,\nKarim"
          },
          {
            kind: "academic",
            situation: "You are enrolled in an online course. The video lectures for Unit 4 will not play on your laptop, and the assignment is due in three days.",
            bullets: [
              "Describe the technical problem",
              "Explain that the deadline is close",
              "Ask them to confirm whether the deadline can be extended"
            ],
            sample: "Dear Course Support Team,\n\nI am writing about a technical problem with Unit 4 of Introduction to Statistics. When I open any video lecture in this unit, the player shows a black screen and the audio never starts. I have tried two different browsers and restarted my laptop, but nothing has worked.\n\nBecause I cannot watch the lectures, I have not been able to begin the Unit 4 assignment, which is due in three days. I am worried that I will not finish it on time without access to the material.\n\nCould you please look into the problem and confirm whether the deadline can be extended until the videos are fixed? I would also appreciate any advice for accessing the lectures on another device.\n\nThank you for your help.\n\nSincerely,\nNour"
          }
        ]
      },

      {
        id: "write-discussion",
        title: "Write for an Academic Discussion",
        subtitle: "2 prompts · 10 min each · 100+ words",
        icon: "🗨️",
        xp: 25,
        type: "discussion",
        intro: "A professor posts a question in an online class discussion, and two classmates have already replied. Write your own post: express and support your opinion, and add something new to the discussion. Minimum 100 words.",
        tasks: [
          {
            course: "Economics 210 — City & Society",
            professor: "Professor Okafor",
            question: "This week we discussed whether cities should charge drivers a fee to enter the city center during rush hour. Some economists say the fee reduces traffic and pollution; others argue it unfairly burdens lower-income workers who cannot avoid driving. In your view, is a city-center fee a good idea? Why or why not?",
            posts: [
              { name: "Maria", color: "#1cb0f6", text: "I support the fee. In cities that use it, traffic drops quickly, and the money can improve buses and trains — which helps exactly the workers the critics worry about. If public transport becomes cheaper and more frequent, driving into the center becomes a choice, not a necessity." },
              { name: "Tom", color: "#ff9600", text: "I disagree with Maria. My uncle works night shifts in a warehouse outside the city, and buses do not run at that hour. For families like his, the fee is just an extra tax on people who already have the fewest options. I think cities should fix public transport first, then talk about fees." }
            ],
            sample: "I see strong points on both sides, but I side with Tom: a city-center fee should come after public transport is ready, not before. Maria is right that the fee reduces traffic — cities that use it report cleaner air and faster buses. However, a fee is only fair if people have a real alternative. For workers with early or late shifts, like Tom's uncle, buses and trains are limited, so the fee would punish them for something they cannot control. My suggestion is a phased approach. In the first year, the city could invest fee revenue in night bus routes and discounted transit passes, and charge only the highest-emission vehicles. Once service improves everywhere, the fee could expand to all drivers. That way, the policy reduces traffic without asking the people with the fewest options to pay first. Fairness and efficiency can support each other if the order is right."
          },
          {
            course: "Education 101 — How We Learn",
            professor: "Professor Lindqvist",
            question: "Many universities are replacing final exams with a series of smaller projects spread through the semester. Supporters say this reduces stress and measures learning more fairly. Critics say students stay less focused without a big deadline. Which approach do you think is better for learning? Why?",
            posts: [
              { name: "Lena", color: "#1cb0f6", text: "Projects are clearly better. With a final exam, you can cram everything the week before and forget it a month later. Smaller projects force you to return to the material again and again, and you get feedback after each one, so you can correct mistakes while the course is still running." },
              { name: "David", color: "#ff9600", text: "I'm not convinced. In my experience, projects without a clear deadline just pile up at the end of the term anyway — and then everyone is stressed in December regardless. An exam at least sets one clear date, and preparing for it gives you a complete picture of the whole course." }
            ],
            sample: "Both posts helped me decide, but I think the best design combines the two ideas. Lena is right that spaced projects produce deeper learning: returning to material several times, with feedback between attempts, is exactly what memory research recommends. David's concern, though, is realistic — in my own program, three 'small' projects once all collapsed into one horrible December week. The solution is not to abandon projects but to give each one a firm, separate deadline, as David suggests. For example, a course could have four projects due every three weeks, each covering one unit, plus a short reflective quiz. Students then face a steady rhythm instead of a single high-pressure night, and professors see problems early enough to help. In short, I support replacing final exams with projects — but only when the schedule spreads the workload as promised. The goal is less stress and more learning, and a well-designed project schedule achieves both."
          }
        ]
      }
    ]
  },

  /* ============================== SPEAKING ============================== */
  speaking: {
    lessons: [

      {
        id: "speak-repeat",
        title: "Listen & Repeat",
        subtitle: "7 sentences · repeat exactly",
        icon: "🔁",
        xp: 15,
        type: "listen-repeat",
        intro: "You will hear seven sentences from a campus scenario. On the real test each one plays ONCE and you have 8–12 seconds to repeat it exactly. Listen, then repeat aloud.",
        sentences: [
          "Welcome to the orientation session.",
          "The career fair begins on the third floor.",
          "Professor Reyes studies ancient trade routes.",
          "Your housing application is due by Friday.",
          "The library closes earlier during the summer term.",
          "Several students asked whether the seminar will be recorded.",
          "Because the lab was being renovated, the experiment was moved to another building."
        ]
      },

      {
        id: "speak-interview",
        title: "Take an Interview",
        subtitle: "4 questions · 45 sec each",
        icon: "🎤",
        xp: 25,
        type: "interview",
        intro: "You take part in a simulated interview, like the Virtual Interview task on the real test. Answer each question in a natural, steady voice. You have 45 seconds per question.",
        scenario: {
          title: "Campus Research Study — Learning Habits",
          text: "A researcher from the university's education department is interviewing students about how they learn best. This recording will be used in a study on study habits."
        },
        questions: [
          "To start, can you tell me a little about yourself and what you are studying?",
          "Describe a time when you had to learn something difficult. What did you do, and what was the result?",
          "Some students prefer to study alone, while others like working in groups. Which works better for you, and why?",
          "Finally, if the university could make one change to improve learning on campus, what would you recommend, and why?"
        ],
        rubric: [
          { band: 5, desc: "Speech is clear and fluid; ideas are fully developed with effective vocabulary and grammar; minor errors never block meaning." },
          { band: 4, desc: "Speech is generally clear with some hesitation; ideas are well developed; grammar and vocabulary are mostly accurate." },
          { band: 3, desc: "Speech is mostly understandable but noticeably limited; ideas are relevant but not fully developed; frequent small errors." },
          { band: 2, desc: "Ideas are hard to follow; responses are short and general; errors often interfere with meaning." },
          { band: 1, desc: "Very little relevant language; long pauses; response is incomplete or off topic." }
        ]
      }
    ]
  }
};

/* expose for tests + cross-script access */
if (typeof window !== "undefined") {
  window.CONTENT = CONTENT;
  window.SKILL_META = SKILL_META;
  window.SKILL_ORDER = SKILL_ORDER;
}

