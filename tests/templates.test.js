/* Every template must be a complete, valid, good script. Run: node tests/templates.test.js */
const fs = require("fs");
const T = require("../templates.js");
const video = fs.readFileSync(__dirname + "/../video.js", "utf8"),
  app = fs.readFileSync(__dirname + "/../app.js", "utf8");
const themes = [...video.matchAll(/\bT\("([^"]+)"/g)].map((m) => m[1]);
const gfx = [
  ...video
    .slice(
      video.indexOf("const GFX = ["),
      video.indexOf("const GFX = [") + 4000,
    )
    .matchAll(/\["([a-z0-9]+)", "[^"]+", "(?:hero|small|bg)"\]/g),
].map((m) => m[1]);
const presets = [
  ...video
    .slice(video.indexOf("const PRESETS = {"))
    .matchAll(/^ {4}"?([A-Za-z ]+)"?: Object\.assign\(\{\}, OFF/gm),
].map((m) => m[1]);
const moods = ["tech", "lofi", "chip", "synth", "funk", "cine", "off"];
const formats = [
  "all",
  "faceless",
  "humour",
  "motion",
  "comic",
  "explainer",
  "cinematic",
  "news",
  "craft",
  "retro",
];
const words = (t) =>
  String(t || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
const a = app.indexOf("  function virality(sc) {"),
  b = app.indexOf("  const scoreClass = ");
const mmss = (s) =>
  Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0");
const virality = new Function(
  "words",
  "wps",
  "mmss",
  "Tools",
  "liveReels",
  app.slice(a, b) + "; return virality;",
)(
  words,
  () => 2.6,
  mmss,
  require("../tools.js"),
  () => [],
);
let fail = 0;
const ok = (c, m) => {
  if (!c) {
    console.log("FAIL " + m);
    fail++;
  }
};
console.log(
  themes.length +
    " themes, " +
    gfx.length +
    " graphics, " +
    presets.length +
    " presets known",
);
ok(
  themes.length > 20 && gfx.length > 25 && presets.length > 10,
  "the lists of themes, graphics and presets were read from video.js",
);
const ids = new Set();
T.LIST.forEach((t) => {
  const n = t.name;
  ok(!ids.has(t.id), n + ": id is unique");
  ids.add(t.id);
  ok(themes.includes(t.theme), n + ": theme " + t.theme + " exists");
  ok(
    !t.preset || presets.includes(t.preset),
    n + ": preset " + t.preset + " exists",
  );
  ok(
    Array.isArray(t.gfx) ? t.gfx.every((g) => gfx.includes(g)) : t.gfx === null,
    n + ": graphics exist",
  );
  ok(moods.includes(t.mood), n + ": mood exists");
  ok(
    t.fits.length && t.fits.every((f) => formats.includes(f)),
    n + ": fits real formats",
  );
  ok(T.CATS.includes(t.cat), n + ": category is listed");
  /* every {blank} in the lines is a field, and every field is used */
  const lines = t.kind === "video" ? t.sample : t.blocks,
    used = new Set(
      lines.flatMap(([, x]) => [...x.matchAll(/\{(\w+)\}/g)].map((m) => m[1])),
    );
  ok(
    [...used].every((k) => t.fields.some((f) => f.k === k)),
    n + ": every blank has a field",
  );
  ok(
    t.fields.every((f) => used.has(f.k)),
    n + ": every field is used",
  );
  const bl = T.blocksOf(t);
  ok(
    bl[0].type === "hook" && bl[bl.length - 1].type === "comment",
    n + ": starts on a hook and ends on a comment line",
  );
  ok(
    bl.every((x) => x.text.trim() && !/[{}]/.test(x.text)),
    n + ": no blank is left unfilled",
  );
  ok(
    words(bl[0].text).length <= 16,
    n + ": the hook is short (" + words(bl[0].text).length + " words)",
  );
  ok(
    bl.slice(1, -1).every((x) => words(x.text).length <= 22),
    n + ": every line is one idea",
  );
  /* typed words replace the examples, blank ones fall back to them */
  const f0 = t.fields[0];
  if (f0) {
    ok(
      T.blocksOf(t, { [f0.k]: "ZZTOP" }).some((x) => x.text.includes("ZZTOP")),
      n + ": typed words appear in the script",
    );
    ok(
      T.blocksOf(t, { [f0.k]: "  " })[0].text === bl[0].text,
      n + ": a blank field falls back to its example",
    );
  }
  /* a template is a good script: the score rewards the same things people look for */
  const v = virality({ blocks: bl, style: { pace: t.pace || "Balanced" } });
  if (!/^(Hinglish|Hindi)$/.test(t.lang) && t.kind !== "video")
    ok(v.score >= 70, n + ": scores " + v.score + ", it should be 70 or more");
});
ok(
  T.LIST.filter((t) => t.kind === "video").length === 3,
  "three templates are for your own video",
);
ok(
  T.LIST.some((t) => t.lang === "Hinglish") &&
    T.LIST.some((t) => t.lang === "Hindi"),
  "there are Hinglish and Hindi templates",
);
console.log(
  T.LIST.length +
    " templates checked" +
    (fail ? ", " + fail + " problems" : ", all good"),
);
process.exit(fail ? 1 : 0);
