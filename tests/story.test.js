/* Story brief -> production blueprint. Run: node tests/story.test.js */
const mem = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
global.window = { URL };
global.localStorage = mem();
global.sessionStorage = mem();
global.location = { hostname: "studio.workers.dev", origin: "https://studio.workers.dev", pathname: "/", search: "", assign() {} };
global.history = { replaceState() {} };
global.Helper = { session: async () => ({ available: false }), info: () => null, call: async () => { throw new Error("no helper"); } };
let sent = null,
  reply = "";
global.fetch = async (url, init = {}) => {
  sent = { url: String(url), body: init.body ? JSON.parse(init.body) : null };
  return new Response(JSON.stringify({ content: [{ type: "text", text: reply }], choices: [{ message: { content: reply } }] }), { status: 200 });
};
require("../ai.js");
const AI = global.window.AI;
let fail = 0;
const t = (name, ok, extra) => {
  console.log((ok ? "ok   " : "FAIL ") + name + (ok ? "" : "   " + (extra || "")));
  if (!ok) fail++;
};

(async () => {
  const bp = AI.blueprintFrom(
    {
      title: "Scholarship or loan",
      facts: [{ text: "Scholarships do not have to be repaid", origin: "user" }, { text: "Something else", origin: "made up" }, { text: "" }],
      scenes: [
        { purpose: "hook", dialogue: "Scholarship or education loan: which one is right for you?", seconds: 3, graphic: "comparison", keywords: ["scholarship", "nothing"], motif: "coin", sfx: ["pop", { what: "whoosh" }], character: { use: true, position: "left", action: "points" } },
        { purpose: "pause", dialogue: "", visual: "A slow zoom on a campus", seconds: 1.5, graphic: "bogus", motif: "nonsense" },
        { purpose: "explain", dialogue: "A scholarship is money you never have to pay back, and an education loan is money you borrow and repay with interest over many years.", seconds: 2 },
      ],
    },
    { wps: 2.6 },
  );
  t("keeps only real scenes and gives them ids", bp.scenes.length === 3 && bp.scenes[2].id === "s3");
  t("a silent scene is marked", bp.scenes[1].silent === true && bp.scenes[1].dialogue === "");
  t("keywords must be in the dialogue", bp.scenes[0].keywords.join() === "scholarship");
  t("bad graphic and motif are dropped", bp.scenes[1].graphic === "none" && bp.scenes[1].motif === "");
  t("sfx ideas are cleaned", bp.scenes[0].sfx.join() === "pop,whoosh");
  t("character position is checked", bp.scenes[0].character.use && bp.scenes[0].character.position === "left");
  t("times run on from each other", bp.scenes[1].start === bp.scenes[0].end && bp.scenes[2].start === bp.scenes[1].end && bp.duration === bp.scenes[2].end);
  t("words that cannot fit the time are flagged and given more time", bp.scenes[2].tooLong === true && bp.scenes[2].seconds > 2);
  t("an unknown fact origin becomes unverified", bp.facts[1].origin === "unverified" && bp.facts.length === 2);

  /* the request carries the brief and the rules, and nothing invented comes back as sourced */
  reply = JSON.stringify({ title: "x", scenes: [{ purpose: "hook", dialogue: "Hello there", seconds: 2 }] });
  AI.setKey("sk-ant-test", undefined, false);
  AI.setMode("key");
  const out = await AI.story({ brief: { hook: "My hook", storyline: "My story", audience: "students", tone: "friendly", duration: 30, cta: "Follow" }, material: "Visa fee is X" });
  const prompt = JSON.stringify(sent.body);
  t("the hook, storyline and material are sent", /My hook/.test(prompt) && /My story/.test(prompt) && /Visa fee is X/.test(prompt) && /SOURCE MATERIAL/.test(prompt));
  t("it forbids invented facts", /Never invent/.test(prompt));
  t("it comes back as a blueprint", out.scenes.length === 1 && out.scenes[0].dialogue === "Hello there");
  await AI.story({ brief: { hook: "h" }, material: "" });
  t("without material it says nothing was researched", /do not claim anything was researched/.test(JSON.stringify(sent.body)));
  let err = null;
  try {
    await AI.story({ brief: {} });
  } catch (e) {
    err = e;
  }
  t("an empty brief is refused", err && /hook, a storyline or a topic/.test(err.message));
  reply = JSON.stringify({ scenes: [{ purpose: "context", dialogue: "A new take.", seconds: 2 }] });
  const one = await AI.storyScene({ brief: { hook: "h" }, blueprint: bp, index: 2, instruction: "shorter" });
  t("one scene can be rewritten alone", one.dialogue === "A new take." && /Rewrite ONLY scene 3/.test(JSON.stringify(sent.body)));
  process.exit(fail ? 1 : 0);
})();
