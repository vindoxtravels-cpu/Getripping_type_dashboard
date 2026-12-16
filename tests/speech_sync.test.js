/* Edits on your own video follow its speech: script lines, words, graphics and the card/full-screen zoom.
 * Run: node tests/speech_sync.test.js */
global.window = global;
global.document = {
  createElement: () => ({ getContext: () => null, style: {} }),
  addEventListener() {},
  baseURI: "http://localhost/",
};
global.navigator = { userAgent: "" };
const T = require("../tools.js");
require("../captions.js");
require("../video.js");
const RV = global.ReelVideo;
let fail = 0;
const t = (name, ok, extra) => {
  console.log(
    (ok ? "ok   " : "FAIL ") + name + (ok ? "" : "   " + (extra || "")),
  );
  if (!ok) fail++;
};
const near = (a, b, e) => Math.abs(a - b) <= e;

/* the words the speech model heard, each with its own time */
const heard = [];
const say = (text, a, gap) => {
  text
    .split(" ")
    .forEach((w, i) =>
      heard.push({ w, a: a + i * gap, b: a + i * gap + gap * 0.8 }),
    );
};
say("I moved to Canada in 2019", 0.5, 0.35); // 0.5 .. 2.25
say("and my first job paid 18 dollars an hour", 4.0, 0.3); // 4.0 .. 6.7 (a long pause before)
say("today I run my own company", 9.0, 0.4); // 9.0 .. 11.4

/* 1. the script is exactly what was said: every word takes its own time */
{
  const lines = T.alignScript(
    [
      T.words("I moved to Canada in 2019"),
      T.words("and my first job paid 18 dollars an hour"),
      T.words("today I run my own company"),
    ],
    heard,
  );
  t(
    "exact script: line starts are when they are said",
    near(lines[0].start, 0.5, 1e-6) &&
      near(lines[1].start, 4.0, 1e-6) &&
      near(lines[2].start, 9.0, 1e-6),
    JSON.stringify(lines.map((l) => l.start)),
  );
  t(
    "exact script: every word heard",
    lines.every((l) => l.heard === l.at.length),
  );
  t(
    "exact script: '18' lands when it is said",
    near(lines[1].at[5].a, 4.0 + 5 * 0.3, 1e-6),
  );
}

/* 2. the script was edited: two lines merged, words fixed, a word added, a line split */
{
  const lines = T.alignScript(
    [
      T.words("I moved to Canada in 2019, and my first job paid $18 an hour."),
      T.words("Today,"),
      T.words("I run my OWN company!"),
    ],
    heard,
  );
  t(
    "merged line starts with its first word",
    near(lines[0].start, 0.5, 1e-6),
    lines[0].start,
  );
  t(
    "merged line ends with its last word, after the pause",
    near(lines[0].end, 4.0 + 8 * 0.3 + 0.24, 0.01),
    lines[0].end,
  );
  const w = T.words(
    "I moved to Canada in 2019, and my first job paid $18 an hour.",
  );
  const i18 = w.indexOf("$18");
  t(
    "a changed word ($18 for 18) still lands on its time",
    near(lines[0].at[i18].a, 4.0 + 5 * 0.3, 1e-6),
    lines[0].at[i18].a,
  );
  t(
    "split line: 'Today,' comes in when today is said",
    near(lines[1].start, 9.0, 1e-6),
    lines[1].start,
  );
  t(
    "split line: the rest comes in with 'I'",
    near(lines[2].start, 9.4, 1e-6),
    lines[2].start,
  );
  t(
    "lines stay in order",
    lines[0].start < lines[1].start && lines[1].start < lines[2].start,
  );
}

/* 3. words that were never said share the time between their neighbours, in order */
{
  const lines = T.alignScript(
    [T.words("I moved to sunny Canada in 2019")],
    heard,
  );
  const at = lines[0].at.map((x) => x.a);
  t(
    "an unheard word sits between its neighbours",
    at[3] >= at[2] && at[3] <= at[4],
    JSON.stringify(at),
  );
  t("heard count leaves out the unheard word", lines[0].heard === 6);
}

/* 4. spelled-out numbers match digits, and a script with nothing in common is spread over the speech in order */
{
  const l = T.alignScript(
    [T.words("paid eighteen dollars")],
    [
      { w: "paid", a: 1, b: 1.2 },
      { w: "18", a: 1.3, b: 1.5 },
      { w: "dollars", a: 1.6, b: 2 },
    ],
  );
  t("'eighteen' matches '18'", l[0].heard === 3);
  const none = T.alignScript([T.words("xx yy"), T.words("zz")], heard);
  t(
    "nothing in common: still in order inside the speech",
    none[0].start >= heard[0].a &&
      none[1].start > none[0].start &&
      none[1].end <= heard[heard.length - 1].b + 1e-6,
  );
}

/* 5. caption lines keep their words' times, inside the line */
{
  const w = (text, a, b) => ({ text: " " + text, timestamp: [a, b] });
  const lines = global.Captions.wordLines(
    [w("Visa", 1, 1.3), w("refused", 1.3, 1.9), w("again.", 1.9, 2.4)],
    4,
  );
  t(
    "a caption line carries its words",
    lines[0].words &&
      lines[0].words.length === 3 &&
      lines[0].words[1].a === 1.3,
    JSON.stringify(lines[0]),
  );
  const f = global.Captions.fitWords({
    start: 1.5,
    end: 2.3,
    words: [
      { w: "a", a: 1.0, b: 1.4 },
      { w: "b", a: 1.6, b: 2.0 },
      { w: "c", a: 2.1, b: 2.9 },
    ],
  });
  t(
    "words are fitted into a moved line",
    f.words[0].a === 1.5 &&
      f.words[2].b <= 2.3 &&
      f.words.every((x, i) => i === 0 || x.a >= f.words[i - 1].a),
    JSON.stringify(f.words),
  );
}

/* 6. the video planner shows each word when it is said, and the graphic waits for its word */
{
  const sc = {
    title: "t",
    blocks: [
      { type: "hook", text: "I moved to Canada in 2019" },
      { type: "body", text: "and my first job paid 18 dollars an hour" },
      { type: "body", text: "today I run my own company" },
    ],
    style: { theme: RV.THEMES[0].name, fx: { graphic: "scene" } },
  };
  const al = T.alignScript(
    sc.blocks.map((b) => T.words(b.text)),
    heard,
  );
  const tm = global.Captions.timings(al, 12);
  let t0 = 0;
  tm.forEach((x, i) => {
    x.at = al[i].at.map((w) => w.a - t0);
    t0 += x.dur;
  });
  const p = RV.plan(sc, {
    footage: { url: "x", duration: 12, reframe: "mixed" },
    timings: tm,
    noOutro: true,
  });
  const s1 = p.scenes[1];
  t(
    "scene 2 starts when its first word is said",
    near(s1.start, 4.0, 1e-6),
    s1.start,
  );
  t(
    "'18' shows when it is said, not spread by letters",
    near(s1.start + s1.at[5], 5.5, 1e-6),
    s1.start + s1.at[5],
  );
  t(
    "long pause: the last word of a line is not pulled early",
    near(p.scenes[0].start + p.scenes[0].at[5], 2.25, 1e-6),
  );
  /* the frame follows the words: the hook is full screen, the line with a number becomes the card */
  t(
    "hook is full screen",
    p.scenes[0].footMode === "full",
    p.scenes.map((s) => s.footMode).join(","),
  );
  t(
    "the line with a number shrinks to the card",
    p.scenes[1].footMode === "card",
    p.scenes.map((s) => s.footMode).join(","),
  );
  const again = RV.plan(sc, {
    footage: { url: "x", duration: 12, reframe: "mixed" },
    timings: tm,
    noOutro: true,
  });
  t(
    "same script, same frames (no dice)",
    again.scenes.map((s) => s.footMode).join() ===
      p.scenes.map((s) => s.footMode).join(),
  );
  const sc2 = JSON.parse(JSON.stringify(sc));
  sc2.title = "a different title";
  const other = RV.plan(sc2, {
    footage: { url: "x", duration: 12, reframe: "mixed" },
    timings: tm,
    noOutro: true,
  });
  t(
    "a different title does not reshuffle the zooms",
    other.scenes.map((s) => s.footMode).join() ===
      p.scenes.map((s) => s.footMode).join(),
  );
}

/* 7. the Studio's planner (app.js speechPlan): an edited script with a different number of lines, and a cut */
{
  const fs = require("fs"),
    app = fs.readFileSync(__dirname + "/../app.js", "utf8");
  const part = (from, to) => app.slice(app.indexOf(from), app.indexOf(to));
  const speechPlan = new Function(
    "Tools",
    "Captions",
    part("  function mapOut(", "  const footageFor = ") +
      part("  function speechPlan(", "  const planFor = ") +
      "; return speechPlan;",
  )(T, global.Captions);
  const caps = [
    { start: 0.5, end: 2.25, energy: 0.2, words: heard.slice(0, 6) },
    { start: 4.0, end: 6.7, energy: 0.9, words: heard.slice(6, 15) },
    { start: 9.0, end: 11.4, energy: 0.5, words: heard.slice(15) },
  ];
  const sc = {
    blocks: [
      {
        type: "hook",
        text: "I moved to Canada in 2019, and my first job paid $18 an hour.",
      },
      { type: "body", text: "Today," },
      { type: "body", text: "I run my OWN company!" },
      { type: "comment", text: "" },
    ],
    captions: caps,
  };
  const sp = speechPlan(sc, { duration: 12, rate: 1, keep: null });
  t(
    "edited script (3 lines, 3 captions, different split) is timed",
    !!sp && sp.timings.length === 3,
  );
  const starts = [];
  let acc = 0;
  sp.timings.forEach((x) => {
    starts.push(acc + x.from);
    acc += x.dur;
  });
  t(
    "each edited line comes in when it is said",
    near(starts[0], 0.5, 1e-6) &&
      near(starts[1], 9.0, 1e-6) &&
      near(starts[2], 9.4, 1e-6),
    JSON.stringify(starts),
  );
  t(
    "per-word times are passed on",
    sp.timings[0].at.length === T.words(sc.blocks[0].text).length,
  );
  t(
    "energy comes from the caption it overlaps most",
    sp.energies && sp.energies[2] === 0.5,
  );
  const two = speechPlan(
    {
      blocks: sc.blocks.slice(0, 2).concat([
        { type: "body", text: "I run my OWN company!" },
        { type: "body", text: "Follow for part two" },
      ]),
      captions: caps,
    },
    { duration: 12, rate: 1, keep: null },
  );
  t(
    "a line that was never said still gets a place after the others",
    two.timings.length === 4 && two.timings[3].dur > 0.2,
  );
  /* the pause between 2.3 s and 3.9 s is cut: everything after it moves earlier by the cut */
  const cut = speechPlan(
    {
      blocks: [
        { type: "hook", text: "I moved to Canada in 2019" },
        { type: "body", text: "and my first job paid 18 dollars an hour" },
      ],
      captions: caps.slice(0, 2),
    },
    {
      duration: 8.1,
      rate: 1,
      keep: [
        [0, 2.3, 0],
        [3.9, 9.6, 0],
      ],
    },
  );
  const c1 = cut.timings[0].dur + cut.timings[1].from;
  t(
    "with a cut, the second line comes in at its new time",
    near(c1, 2.3 + (4.0 - 3.9), 1e-6),
    c1,
  );
}
if (fail) {
  console.log(fail + " failed");
  process.exitCode = 1;
}
