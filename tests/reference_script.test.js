/* A reference video must become a script of its lines (jokes for comedy), not a summary. Run: node tests/reference_script.test.js */
let failed = 0;
const check = (n, ok, d = "") => {
  console.log((ok ? "ok   " : "FAIL ") + n + (ok ? "" : "  " + d));
  if (!ok) failed++;
};
const store = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
};
global.window = { URL };
global.localStorage = store();
global.sessionStorage = store();
global.location = {
  hostname: "studio.workers.dev",
  origin: "https://studio.workers.dev",
  pathname: "/",
  search: "",
  assign: () => {},
};
global.history = { replaceState: () => {} };
global.Helper = {
  session: async () => ({ available: false }),
  info: () => null,
  call: async () => {
    throw new Error("no helper");
  },
};
const prompts = [];
global.fetch = async (url, init = {}) => {
  url = String(url);
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
  if (url.endsWith("/api/v1/key")) return json({ data: {} });
  if (url.endsWith("/api/v1/models"))
    return json({
      data: [
        {
          id: "x/vision",
          name: "V",
          created: 1,
          architecture: { input_modalities: ["text", "image"] },
        },
      ],
    });
  if (url.endsWith("/api/v1/chat/completions")) {
    const body = JSON.parse(init.body);
    prompts.push(JSON.stringify(body.messages));
    return json({
      choices: [
        {
          message: {
            content:
              '{"title":"T","hook":"He says it is fine.","body":["It is not fine."],"comment":"","breakdown":[],"style":{},"notes":"n"}',
          },
        },
      ],
    });
  }
  return json({}, 404);
};
require("../ai.js");
const AI = window.AI;
(async () => {
  await AI.orSetKey("sk-or-v1-goodkey00000");
  AI.setOrModel("x/vision");
  const base = {
    frames: [{ t: 0, jpeg: "AAAA" }],
    transcript: {
      segments: [{ start: 0, end: 2, text: "Sir, this is a Wendy's." }],
    },
    caption: "",
    duration: 12,
    rewrite: false,
    themes: ["Minimal"],
    fx: {},
    niche: "",
  };
  await AI.reelToScript(Object.assign({}, base, { humour: true }));
  const comedy = prompts.pop();
  check(
    "comedy mode asks for the jokes, beat by beat, with a punchline",
    /COMEDY/.test(comedy) &&
      /punchline/.test(comedy) &&
      /NOT a summary/.test(comedy),
  );
  check(
    "the real speech is sent along with the frames",
    /this is a Wendy/.test(comedy),
  );
  await AI.reelToScript(Object.assign({}, base, { humour: false }));
  const plain = prompts.pop();
  check(
    "other formats are also told never to describe the video",
    /never a description or summary/.test(plain) && !/COMEDY/.test(plain),
  );
  await AI.fromReference({
    reference: { caption: "A setup", views: 10 },
    topic: "",
    niche: "",
    humour: true,
  });
  check(
    "making one like a comedy reel asks for jokes, not a summary",
    /This is COMEDY/.test(prompts.pop()),
  );
  console.log(
    failed ? `\n${failed} failed` : "\nall reference-script checks passed",
  );
  process.exit(failed ? 1 : 0);
})();
