/* Reference editing style. Run: node tests/refstyle.test.js */
global.window = global;
require("../refstyle.js");
const { cutsFrom, motionFrom, audioStyle, styleFrom } = global.RefStyle;
let fail = 0;
const t = (name, ok, extra) => {
  console.log((ok ? "ok   " : "FAIL ") + name + (ok ? "" : "   " + (extra || "")));
  if (!ok) fail++;
};

/* cuts: a steady picture with three jumps */
{
  const times = Array.from({ length: 40 }, (_, i) => i * 0.5),
    diffs = times.map((_, i) => (i === 0 ? 0 : 2 + (i % 3)));
  [8, 17, 30].forEach((i) => (diffs[i] = 90));
  const cuts = cutsFrom(times, diffs);
  t("finds the three cuts", cuts.length === 3 && cuts[0] === 4 && cuts[2] === 15, JSON.stringify(cuts));
  t("a calm picture has no cuts", cutsFrom(times, times.map(() => 3)).length === 0);
  const m = motionFrom(times, diffs, cuts);
  t("motion ignores the cuts", m > 2 && m < 5, String(m));
}

/* sound: voice bursts with a music bed vs voice alone */
{
  const sr = 8000,
    mk = (bed) => {
      const a = new Float32Array(sr * 30);
      for (let i = 0; i < a.length; i++) a[i] = bed * Math.sin(i / 3);
      for (const s of [2, 8, 14, 20, 26])
        for (let i = s * sr; i < (s + 2) * sr; i++) a[i] += 0.3 * Math.sin(i / 5);
      return a;
    };
  const dry = audioStyle(mk(0), sr),
    wet = audioStyle(mk(0.12), sr);
  t("voice alone has no bed", dry && dry.bed === false, JSON.stringify(dry));
  t("a bed under the voice is noticed", wet && wet.bed === true, JSON.stringify(wet));
  t("counts the hits", dry.impactsPerMin >= 8, JSON.stringify(dry));
  t("counts the pauses", dry.pauses >= 6, JSON.stringify(dry));
  t("silence is reported", audioStyle(new Float32Array(sr * 30), sr).silent === true);
}

/* mapping */
{
  const themes = [
    { name: "Minimal", bg: "#f6f6f3" },
    { name: "Glass", bg: "#0f0c29" },
  ];
  const fast = styleFrom(
    { duration: 30, cuts: Array.from({ length: 29 }, (_, i) => i + 1), motion: 14, palette: ["#101030"], captionBand: "center", audio: { impactsPerMin: 9, bed: true, pauses: 4 } },
    themes,
  );
  t("fast cuts: punchy, whip, punch-in", fast.pace === "Punchy" && fast.transition === "whip" && fast.camera === "punch", JSON.stringify(fast));
  t("sound cues on for a fast edit", fast.sfx === true && fast.gfxsfx === 1);
  t("caption place and theme follow the reference", fast.captionPos === "center" && fast.theme === "Glass");
  const slow = styleFrom({ duration: 40, cuts: [20], motion: 1, palette: ["#f0f0ee"], captionBand: null, audio: { impactsPerMin: 0, bed: false, pauses: 6 } }, themes);
  t("slow edit: calm, morph, no cues", slow.pace === "Calm" && slow.transition === "morph" && slow.sfx === false, JSON.stringify(slow));
  t("no burnt-in captions is said", slow.captionPos === null && /No burnt-in/.test(slow.notes.join(" ")));
  t("light picture picks the light theme", slow.theme === "Minimal");
}
/* a caption box: a light bar with dark text on a dark background; not a fully light picture */
{
  const w = 60, h = 100;
  const mk = (bg, box) => (x, y) => {
    if (box && y >= 70 && y <= 77) return x % 7 === 0 ? 40 : 250; // bar with dark text strokes
    return bg;
  };
  const found = global.RefStyle.findCaptionBox(mk(60, true), w, h);
  t("finds the caption box and where it is", found !== null && found > 0.7 && found < 0.78, String(found));
  t("no box on a plain picture", global.RefStyle.findCaptionBox(mk(60, false), w, h) === null);
  t("a fully light picture is not a box", global.RefStyle.findCaptionBox(() => 250, w, h) === null);
}
process.exit(fail ? 1 : 0);
