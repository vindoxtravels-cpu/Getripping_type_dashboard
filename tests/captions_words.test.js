/* Caption lines follow the voice. Run: node tests/captions_words.test.js */
global.window = global;
require("../captions.js");
const { wordLines, snapLines } = global.Captions;
let fail = 0;
const t = (name, ok, extra) => {
  console.log(
    (ok ? "ok   " : "FAIL ") + name + (ok ? "" : "   " + (extra || "")),
  );
  if (!ok) fail++;
};
const near = (a, b, e) => Math.abs(a - b) <= e;

/* words with their own times become lines of up to 5 words, cut at pauses and full stops */
{
  const w = (text, a, b) => ({ text: " " + text, timestamp: [a, b] });
  const lines = wordLines(
    [
      w("First", 0, 0.3),
      w("we", 0.3, 0.5),
      w("open", 0.5, 0.8),
      w("it.", 0.8, 1),
      w("Then", 5, 5.3),
      w("close", 5.3, 5.7),
    ],
    8,
  );
  t(
    "splits at a full stop",
    lines[0].text === "First we open it.",
    JSON.stringify(lines),
  );
  t("splits at a pause", lines.length === 2 && lines[1].text === "Then close");
  t(
    "keeps the word times",
    near(lines[1].start, 5, 0.01) && near(lines[1].end, 5.7, 0.01),
  );
  const loop = wordLines(
    Array.from({ length: 8 }, (_, i) => w("hey", i * 0.3, i * 0.3 + 0.3)),
    5,
  );
  t(
    "drops a word said over and over",
    loop
      .map((l) => l.text)
      .join(" ")
      .split(" ").length <= 4,
  );
}

/* a line the model puts too early is moved onto where the voice really starts */
{
  const sr = 16000,
    audio = new Float32Array(sr * 12);
  for (let i = 10 * sr; i < 11.5 * sr; i++) audio[i] = 0.2 * Math.sin(i / 7);
  const out = snapLines([{ start: 8.3, end: 12.2, text: "late voice" }], audio);
  t(
    "starts when the voice starts",
    near(out[0].start, 10, 0.1),
    JSON.stringify(out),
  );
  t(
    "ends when the voice stops",
    near(out[0].end, 11.5, 0.1),
    JSON.stringify(out),
  );
  const same = snapLines([{ start: 10.1, end: 11.4, text: "x" }], audio);
  t(
    "leaves a line that is right",
    near(same[0].start, 10.1, 0.05) && near(same[0].end, 11.4, 0.05),
  );
  const sil = snapLines(
    [{ start: 1, end: 2, text: "x" }],
    new Float32Array(sr * 3),
  );
  t("silent audio is left alone", sil[0].start === 1);
}
process.exit(fail ? 1 : 0);
