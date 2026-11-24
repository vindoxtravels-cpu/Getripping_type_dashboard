/* How big a compressed video will be, for 1, 2 and 3 GB sources. Run: node tests/compress.test.js */
global.window = {};
const C = require("../compress.js");
let fail = 0;
const ok = (c, m) => {
  console.log((c ? "ok   " : "FAIL ") + m);
  if (!c) fail++;
};
const mk = (gb, secs, w, h, fps, audio = true) => ({
  name: "x.mp4",
  size: gb * 1e9,
  duration: secs,
  width: w,
  height: h,
  fps,
  frames: secs * fps,
  rotation: 0,
  bitrate: (gb * 1e9 * 8) / secs - 128000,
  audio: audio
    ? { codec: "mp4a.40.2", aac: true, channels: 2, sampleRate: 48000 }
    : null,
});
/* a 2 GB 4K phone video of 12 minutes */
const big = mk(2, 720, 3840, 2160, 30);
const p = ["smaller", "balanced", "best"].map((k) =>
  C.planFor(big, k, "original"),
);
ok(
  p[0].bytes < p[1].bytes && p[1].bytes <= p[2].bytes,
  "smaller < balanced <= best (best can be held back by what the original had)",
);
ok(
  p.every((x) => x.bytes < big.size),
  "every preset makes it smaller",
);
ok(
  p[1].width === 3840 && p[1].height === 2160 && !p[1].scale,
  "original keeps the picture size",
);
const p1080 = C.planFor(big, "balanced", "1080");
ok(
  p1080.width === 1920 &&
    p1080.height === 1080 &&
    p1080.scale &&
    p1080.bytes < p[1].bytes,
  "1080p scales a 4K picture down and is smaller still",
);
const portrait = C.planFor(mk(1, 300, 1080, 1920, 30), "balanced", "720");
ok(
  portrait.width === 720 && portrait.height === 1280,
  "a portrait video scales on its long side",
);
ok(
  [p1080, portrait].every((x) => x.width % 2 === 0 && x.height % 2 === 0),
  "sizes are even numbers",
);
/* a file that is already small is never made bigger */
const small = mk(0.05, 60, 1920, 1080, 30);
const ps = C.planFor(small, "best", "original");
ok(
  ps.bytes <= small.size,
  "an already small file does not grow (" +
    Math.round(ps.bytes / 1e6) +
    " of " +
    Math.round(small.size / 1e6) +
    " MB)",
);
ok(ps.bitrate >= 250000, "the bitrate never goes below a floor");
/* a 3 GB 1080p file */
const three = C.planFor(mk(3, 1500, 1920, 1080, 30), "balanced", "original");
ok(
  three.saved > 0.4,
  "3 GB at 1080p saves more than 40% (" +
    Math.round(three.saved * 100) +
    "%, about " +
    Math.round(three.bytes / 1e6) +
    " MB)",
);
const noAudio = C.planFor(
  mk(1, 100, 1280, 720, 30, false),
  "balanced",
  "original",
);
ok(noAudio.bytes > 0, "a video with no sound still plans");
console.log(
  "estimates:",
  p.map((x) => Math.round(x.bytes / 1e6) + " MB").join(" / "),
);
process.exit(fail ? 1 : 0);
