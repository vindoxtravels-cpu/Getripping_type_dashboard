/* Tests for trim, cuts and splitting a long video into shorts. The functions live inside app.js, so they are lifted out of it here. */
const fs = require("fs");
const src = fs.readFileSync(__dirname + "/../app.js", "utf8");
const grab = (start, end) => {
  const a = src.indexOf(start),
    b = src.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error("could not find " + start);
  return src.slice(a, b);
};
const code =
  grab("  function keepOfF(f, dur) {", "  const footageFor") +
  grab("  const mergeCuts = ", "  /** Cut the quiet stretches") +
  grab("  /** Cut a long video into shorts", "  function videoTimelineHtml");
let uidN = 0;
const env = {
  ClipStore: { loaded: () => [{ id: "v1", duration: 200 }] },
  uid: () => "id" + ++uidN,
  normalizeScript: (x) => x,
  mmss: (s) => Math.round(s) + "s",
};
const fn = new Function(
  ...Object.keys(env),
  code +
    "; return { keepOfF, keepLen, mapOut, srcOut, mergeCuts, splitIntoShorts };",
)(...Object.values(env));
let fail = 0;
const ok = (c, m) => {
  console.log((c ? "ok   " : "FAIL ") + m);
  if (!c) fail++;
};
const near = (a, b) => Math.abs(a - b) < 1e-6;

let keep = fn.keepOfF({}, 100);
ok(
  keep.length === 1 && keep[0][0] === 0 && keep[0][1] === 100,
  "no trim or cuts keeps everything",
);
keep = fn.keepOfF(
  {
    trim: { a: 10, b: 90 },
    cuts: [
      { a: 20, b: 30 },
      { a: 25, b: 40 },
      { a: 95, b: 99 },
    ],
  },
  100,
);
ok(
  JSON.stringify(keep) ===
    JSON.stringify([
      [10, 20],
      [40, 90],
    ]),
  "trim and overlapping cuts merge into kept parts " + JSON.stringify(keep),
);
ok(near(fn.keepLen(keep), 60), "kept length adds up");
ok(
  near(fn.mapOut(keep, 5), 0) &&
    near(fn.mapOut(keep, 15), 5) &&
    near(fn.mapOut(keep, 30), 10) &&
    near(fn.mapOut(keep, 50), 20),
  "source times map to output times",
);
ok(
  near(fn.srcOut(keep, 5), 15) &&
    near(fn.srcOut(keep, 10), 40) &&
    near(fn.srcOut(keep, 20), 50),
  "output times map back to the source",
);
const m = fn.mergeCuts([
  { a: 5, b: 6, k: "a" },
  { a: 5.5, b: 8, k: "b" },
  { a: 20, b: 20.01, k: "tiny" },
]);
ok(
  m.length === 1 && m[0].b === 8,
  "cuts that overlap merge and tiny ones drop",
);

/* a 200 s video with a caption line every 5 s */
const caps = [],
  blocks = [];
for (let i = 0; i < 40; i++) {
  caps.push({ start: i * 5, end: i * 5 + 4, energy: 0.5 });
  blocks.push({ type: i ? "body" : "hook", text: "line " + i });
}
const sc = {
  id: "s",
  title: "Long talk",
  footage: { id: "v1", cuts: [] },
  captions: caps,
  blocks,
  style: {},
  prod: {},
};
const parts = fn.splitIntoShorts(sc, 60);
ok(
  parts.length === 4,
  "200 s at 60 s a part makes 4 parts (" + parts.length + ")",
);
ok(
  parts.every(
    (p) =>
      p.footage.trim.b - p.footage.trim.a <= 70 &&
      p.footage.trim.b - p.footage.trim.a >= 30,
  ),
  "each part is near the length asked",
);
ok(
  near(parts[0].footage.trim.a, 0) && parts[3].footage.trim.b > 190,
  "the parts cover the whole video",
);
ok(
  parts.every(
    (p, i) =>
      !i ||
      near(p.footage.trim.a, parts[i - 1].footage.trim.b) ||
      Math.abs(p.footage.trim.a - parts[i - 1].footage.trim.b) < 1.5,
  ),
  "each part starts where the last ended",
);
ok(
  parts.reduce((n, p) => n + p.captions.length, 0) === 40,
  "every caption line lands in exactly one part",
);
ok(
  parts.every(
    (p) => p.blocks.length === p.captions.length && p.blocks[0].type === "hook",
  ),
  "each part opens on a hook and keeps lines and captions paired",
);
ok(
  new Set(parts.map((p) => p.id)).size === 4 &&
    parts[1].title.includes("part 2 of 4"),
  "parts have their own ids and titles",
);
let err = "";
try {
  fn.splitIntoShorts(
    Object.assign({}, sc, { footage: { id: "v1", trim: { a: 0, b: 40 } } }),
    60,
  );
} catch (e) {
  err = e.message;
}
ok(/already fits/.test(err), "a short video is not split");
process.exit(fail ? 1 : 0);
