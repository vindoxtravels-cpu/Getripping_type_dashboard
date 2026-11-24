/* Tests for the virality score: it must separate a strong script from a weak one and explain itself. */
const fs = require("fs");
const src = fs.readFileSync(__dirname + "/../app.js", "utf8");
const a = src.indexOf("  function virality(sc) {"),
  b = src.indexOf("  const scoreClass = ");
const words = (t) =>
  String(t || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
const mmss = (s) =>
  Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0");
const Tools = require("../tools.js");
let reels = [];
const make = (liveReels) =>
  new Function(
    "words",
    "wps",
    "mmss",
    "Tools",
    "liveReels",
    src.slice(a, b) + "; return virality;",
  )(words, () => 2.6, mmss, Tools, liveReels);
let fail = 0;
const ok = (c, m) => {
  console.log((c ? "ok   " : "FAIL ") + m);
  if (!c) fail++;
};
const virality = make(() => reels);
const strong = {
  blocks: [
    { type: "hook", text: "You are losing $50k a month on free trials." },
    {
      type: "body",
      text: "Every free user costs real money in tokens and compute.",
    },
    {
      type: "body",
      text: "So that is not a trial, you are paying them to try your product.",
    },
    {
      type: "body",
      text: "Instead, charge from day one and refund anyone who is not happy.",
    },
    {
      type: "body",
      text: "Do that and your churn drops while your revenue is real.",
    },
    {
      type: "body",
      text: "Three founders I know did this last year and doubled their margin.",
    },
    {
      type: "comment",
      text: 'Want the exact playbook? Comment "PLAYBOOK" and follow for more.',
    },
  ],
  style: { pace: "Balanced" },
};
const weak = {
  blocks: [
    {
      type: "body",
      text: "So hey guys today in this video I want to talk about some stuff that I think is kind of interesting and maybe you will like it",
    },
  ],
  style: { pace: "Balanced" },
};
const s = virality(strong),
  w = virality(weak);
console.log(
  "strong",
  s.score,
  JSON.stringify(s.parts.map((p) => p.got + "/" + p.max)),
  "weak",
  w.score,
);
ok(
  s.score >= 80 && s.score <= 96,
  "a tight script with a number, a turn and a keyword call to action scores 80 or more (" +
    s.score +
    ")",
);
ok(
  w.score <= 40,
  "a rambling script with no hook scores 40 or less (" + w.score + ")",
);
ok(
  s.parts.reduce((n, p) => n + p.max, 0) === 100,
  "the parts add up to 100 points",
);
ok(
  s.parts.every((p) => p.got >= 0 && p.got <= p.max),
  "no part goes over its maximum",
);
ok(
  s.pred === null && s.conf === "structure only",
  "without your reels it says it is structure only and predicts no views",
);
ok(
  w.fixes.length >= 4 && w.fixes[0].pts >= w.fixes[w.fixes.length - 1].pts,
  "fixes come biggest first",
);
/* with reels: hooks with a number did much better, so a numbered hook moves up and a views range appears */
reels = Array.from({ length: 12 }, (_, i) => ({
  views: 1000 + i * 100,
  likes: i % 2 ? 90 : 10,
  comments: 5,
  shares: 5,
  saves: 5,
  caption: i % 2 ? "5 ways to win" : "Thoughts on things",
}));
const withData = make(() => reels)(strong);
console.log(
  "with reels",
  withData.score,
  withData.conf,
  JSON.stringify(withData.pred),
  withData.calib,
);
ok(
  withData.calib.length > 0 && /number/i.test(withData.calib[0]),
  "hook features that worked on your reels are named (" +
    withData.calib.join("; ") +
    ")",
);
ok(
  withData.pred &&
    withData.pred.lo < withData.pred.hi &&
    withData.conf === "medium",
  "with 12 reels it predicts a views range at medium confidence",
);
process.exit(fail ? 1 : 0);
