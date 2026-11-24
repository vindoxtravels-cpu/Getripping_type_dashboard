/* Carousel slides follow the captions of a video. Run: node tests/carousel.test.js */
const fs = require("fs");
const src = fs.readFileSync(__dirname + "/../app.js", "utf8");
const a = src.indexOf("  function slidesFor(sc) {"),
  b = src.indexOf("  function hooksFor(sc) {");
const words = (t) =>
  String(t || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
const slidesFor = new Function(
  "words",
  src.slice(a, b) + "; return slidesFor;",
)(words);
let fail = 0;
const ok = (c, m) => {
  console.log((c ? "ok   " : "FAIL ") + m);
  if (!c) fail++;
};
const lines =
  "So here is the thing about pricing. Most founders charge too little. They are afraid of losing the first customers. But the first customers are the ones who pay the least anyway. Raise your price by twenty percent this week. Watch who leaves and who stays. The ones who stay are your real market. Do that for a month and your revenue will tell you the truth. Then keep raising it until someone complains. That is where your price lives. Comment PRICE if you want the full playbook.".split(
    /(?<=\.)\s/,
  );
const sc = {
  title: "My video",
  blocks: lines.map((t, i) => ({ type: i ? "body" : "hook", text: t })),
  captions: lines.map((_, i) => ({ start: i * 3, end: i * 3 + 2.5 })),
};
const s = slidesFor(sc);
console.log(
  s.length,
  "slides",
  s.map((x) => (x.cover ? "COVER: " : x.n + ": ") + x.text.slice(0, 40)),
);
ok(
  s[0].cover && s[0].text.length > 0 && s[0].text !== "My video",
  "the cover uses the first line when the video has no real title",
);
ok(
  s.length >= 4 && s.length <= 9,
  "a long talk becomes 3 to 8 slides plus a cover (" + s.length + ")",
);
ok(
  s
    .slice(1)
    .map((x) => x.text)
    .join(" ")
    .replace(/\s+/g, " ") === lines.join(" ").replace(/\s+/g, " "),
  "the slides carry every caption line, in order, and nothing else",
);
ok(
  s
    .slice(1)
    .every((x) => words(x.text).length >= 6 && words(x.text).length <= 45),
  "every slide is a few sentences, not a word and not a wall",
);
const plain = slidesFor({
  title: "T",
  blocks: [
    { type: "hook", text: "Hook" },
    { type: "body", text: "One" },
    { type: "body", text: "Two" },
  ],
  style: {},
});
ok(
  plain.length === 3 && plain[0].cover,
  "a script with no captions still gets one slide per body line",
);
process.exit(fail ? 1 : 0);
