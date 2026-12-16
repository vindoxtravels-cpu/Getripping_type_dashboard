/* Tests for the Day plan style: reading days, headings, figures and lists from a script, the plan of a video,
 * the sounds, and when the music ducks under the voice. Run: node tests/dayplan.test.js */
const D = require("../dayplan.js");
let fail = 0;
const ok = (c, m) => {
  console.log((c ? "ok   " : "FAIL ") + m);
  if (!c) fail++;
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* reading the script */
ok(D.dayIn("Day one. Confirm the visa type.") === 1, "day one is day 1");
ok(D.dayIn("Day 13: practise out loud") === 13, "Day 13 is day 13");
ok(D.dayIn("Day twenty-one, you fly") === 21, "day twenty-one is day 21");
ok(D.dayIn("on the third day, call them") === 3, "the third day is day 3");
ok(D.dayIn("Pick the right visa") === null, "a line with no day has none");
ok(D.spanIn("The 14-day visa plan") === 14, "a 14-day plan is 14 days long");
ok(D.spanIn("Two weeks. That's all it takes.") === 14, "two weeks is 14 days");
ok(
  D.spanIn("Here's the exact fourteen-day plan") === 14,
  "a fourteen-day plan is 14 days long",
);
ok(
  eq(D.figureIn("Day 3: Pull six months of bank statements.", 3), {
    value: 6,
    prefix: "",
    unit: "months",
  }),
  "six months is the figure, not day 3",
);
ok(
  eq(D.figureIn("Save ₹2 lakh before you apply"), {
    value: 2,
    prefix: "₹",
    unit: "lakh",
  }),
  "₹2 lakh is a figure",
);
ok(
  D.figureIn("Your phone has someone else on it") === null,
  "no figure hides inside words",
);
ok(
  eq(D.listIn("Day one: pick the right visa, tourist, business or student."), [
    "Tourist",
    "Business",
    "Student",
  ]),
  "a list after a colon",
);
ok(
  eq(
    D.listIn(
      "Day nine. Prove you'll come back. Job letter, leave approval, property, family.",
    ),
    ["Job letter", "Leave approval", "Property", "Family"],
  ),
  "the list is read from the sentence that holds it",
);
ok(
  eq(D.listIn("Day five. Check your name, birth date and passport number."), [
    "Name",
    "Birth date",
    "Passport number",
  ]),
  "the verb is not part of the first item",
);
ok(
  D.listIn("Day fourteen. You file, calm and ready.") === null,
  "a sentence with commas is not a list",
);
ok(
  D.headingOf("Day 13: practise your interview answers out loud.") ===
    "PRACTISE YOUR INTERVIEW",
  "a heading is the first words that matter",
);
ok(
  D.labelOf(
    "Day one. Confirm the exact visa type. The wrong category can sink everything.",
  ) === "CONFIRM THE EXACT VISA TYPE",
  "a short first clause is the heading",
);
ok(
  D.labelOf(
    "Day three. Pull six months of bank statements, and write it down.",
  ) === "PULL BANK STATEMENTS",
  "a long clause becomes verb and topic",
);
ok(
  D.topicOf("Day seven. Write your own cover letter.") === "Cover letter",
  "the topic of a day",
);

/* the plan of a whole video */
const lines = [
  [
    "hook",
    "Two weeks. That's all it takes to turn a weak visa file into a strong one.",
  ],
  [
    "body",
    "Here's the exact fourteen-day plan I'd follow before any tourist or student visa.",
  ],
  ["body", "Day one. Confirm the exact visa type."],
  ["body", "Day three. Pull six months of bank statements."],
  [
    "body",
    "Day nine. Prove you'll come back. Job letter, leave approval, property, family.",
  ],
  ["body", "Day thirteen. Do a mock interview."],
  ["comment", "Comment PLAN and I'll send you the checklist."],
];
let t = 0;
const scenes = lines.map(([type, text], bi) => {
  const ws = text.split(/\s+/),
    dur = 3;
  const s = {
    type,
    text,
    ws,
    bi,
    index: bi,
    start: t,
    dur,
    at: ws.map((_, i) => 0.1 + (i * 2.5) / ws.length),
    emph: new Set(),
  };
  t += dur;
  return s;
});
scenes.push({
  type: "outro",
  text: "Follow @me",
  ws: ["Follow", "@me"],
  index: scenes.length,
  start: t,
  dur: 1.5,
  at: [0.1, 0.5],
  emph: new Set(),
});
const p = {
  scenes,
  duration: t + 1.5,
  title: "The 14-day visa plan",
  handle: "me",
  dayplan: null,
};
const A = D.analyse(p);
ok(A.total === 14 && !A.stepMode, "a 14-day plan with days named");
ok(
  eq(
    A.order.map((L) => L.day),
    [0, 0, 1, 3, 9, 13, 14, 14],
  ),
  "each line knows its day; the comment and outro are the last day",
);
ok(
  A.order[1].intro === 14 &&
    A.order[1].kind === "bars" &&
    A.order[1].label === "THE 14-DAY PLAN",
  "the line that announces the plan lists what comes",
);
ok(
  eq(A.order[1].items, [
    "Visa type",
    "Bank statements",
    "Come back",
    "Mock interview",
  ]),
  "the overview names the days that follow",
);
ok(A.order[0].kind === "calendar", "the hook shows the calendar");
ok(
  A.order[3].kind === "chart" && A.order[3].fig.value === 6,
  "a line with a figure shows a chart",
);
ok(
  A.order[4].kind === "bars" && A.order[4].items.length === 4,
  "a line with a list shows bars",
);
ok(A.order[5].kind === "talk", "an interview line shows the conversation");
ok(
  A.order[6].kind === "cta" && A.order[6].keyword === "PLAN",
  "the comment line asks for its word",
);
ok(A.order[7].kind === "end", "the outro closes");
ok(
  A.order[3].hot.has("six") && A.order[3].hot.has("months"),
  "the figure is marked in the captions",
);
ok(
  A.order.every((L) => L.at.every((x, j) => j === 0 || x > L.at[j - 1])),
  "items come in one after another",
);
/* Claude's plan wins over the guesses, but only where it says something */
const p2 = Object.assign({}, p, {
  _dp: null,
  scenes: p.scenes.map((s) => Object.assign({}, s)),
  dayplan: {
    lines: [
      null,
      null,
      {
        label: "Pick the right visa",
        kind: "bars",
        items: ["Tourist", "Student"],
      },
    ],
  },
});
const B = D.analyse(p2);
ok(
  B.order[2].label === "PICK THE RIGHT VISA" &&
    B.order[2].kind === "bars" &&
    eq(B.order[2].items, ["Tourist", "Student"]),
  "Claude's heading, graphic and items are used",
);
ok(B.order[3].kind === "chart", "lines Claude left out keep the guesses");
/* a plan with no days becomes steps */
const p3 = {
  scenes: [
    "How to pack light",
    "Roll your clothes",
    "One pair of shoes",
    "Wear the heavy jacket",
  ].map((text, i) => ({
    type: i ? "body" : "hook",
    text,
    ws: text.split(" "),
    bi: i,
    index: i,
    start: i * 2,
    dur: 2,
    at: [0.1],
    emph: new Set(),
  })),
  duration: 8,
  title: "Pack light",
  dayplan: null,
};
const S = D.analyse(p3);
ok(
  S.stepMode &&
    S.word === "STEP" &&
    eq(
      S.order.map((L) => L.day),
      [0, 1, 2, 3],
    ),
  "a script without days counts steps",
);

/* sounds */
const cues = D.cues(p);
ok(
  Array.isArray(cues) && cues.length > 10,
  cues.length + " sounds for a 7-line plan",
);
const KIND = ["click", "pop", "ching", "sparkle", "swish", "hit", "whoosh"];
ok(
  cues.every(
    (c) => KIND.includes(c.kind) && c.t >= 0 && c.t <= p.duration && c.g > 0,
  ),
  "every sound is a known kind, inside the video, and audible",
);
ok(
  cues.filter((c) => c.kind === "whoosh").length >= 6,
  "a whoosh between lines",
);

/* the music ducks under the voice */
const SR = 8000;
const voice = new Float32Array(SR * 4); // 1 s speech, 1.5 s quiet, 1 s speech, 0.5 s quiet
for (let i = 0; i < voice.length; i++) {
  const s = i / SR;
  if (s < 1 || (s >= 2.5 && s < 3.5)) voice[i] = 0.3 * Math.sin(i * 0.3);
}
const buf = {
  sampleRate: SR,
  duration: 4,
  length: voice.length,
  numberOfChannels: 1,
  getChannelData: () => voice,
};
const pts = D.duckPoints(buf);
ok(
  pts.length >= 4,
  pts.length + " changes of level for two stretches of speech",
);
ok(
  pts[0].t === 0 &&
    pts[0].v === 0.3 &&
    pts[1].v === 1 &&
    pts[1].t >= 1 &&
    pts[1].t <= 1.5,
  "low from the start, back up just after the first second",
);
const ev = [];
const param = {
  setValueAtTime: (v, at) => ev.push(["set", v, at]),
  linearRampToValueAtTime: (v, at) => ev.push(["ramp", v, at]),
  cancelScheduledValues: () => {},
};
D.duck(param, buf, { at: 0, hi: 1, lo: 0.3 });
ok(ev.length > 2, "the music level is scheduled");
ok(
  ev.every((e, i) => i === 0 || e[2] >= ev[i - 1][2]),
  "the level changes in time order",
);
const lvl = (time) => {
  let v = ev[0][1];
  for (const e of ev) if (e[2] <= time) v = e[1];
  return v;
};
ok(
  lvl(0.5) <= 0.31 && lvl(2) >= 0.99 && lvl(3) <= 0.31,
  "low while the voice speaks, back up in the pause",
);

console.log(fail ? fail + " failed" : "all good");
process.exit(fail ? 1 : 0);
