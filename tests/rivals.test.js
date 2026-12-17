/* Tests for the Compete page's logic: reading Composio replies, weekly numbers, ranking, saved weeks and Meta ad
 * results. Run: node tests/rivals.test.js */
const R = require("../rivals.js");
let fail = 0;
const ok = (c, m) => {
  console.log((c ? "ok   " : "FAIL ") + m);
  if (!c) fail++;
};
const DAY = 86400000;
const NOW = Date.parse("2026-12-17T12:00:00Z");
const ago = (d) => new Date(NOW - d * DAY).toISOString();
const post = (d, likes, comments, views) => ({
  code: "c" + d,
  created_at: ago(d),
  like_count: likes,
  comment_count: comments,
  ig_play_count: views,
});

/* reading replies */
const prof = R.parseProfile({
  data: {
    user: {
      username: "atlys",
      full_name: "Atlys",
      follower_count: 320306,
      timeline_media_count: 661,
    },
  },
});
ok(
  prof.followers === 320306 && prof.handle === "atlys",
  "profile: followers and handle",
);
ok(R.parseProfile({}) === null, "an empty profile reply is no profile");
const posts = R.parsePosts({ items: [post(1, 10, 2, 500), { code: "x" }] });
ok(
  posts.length === 1 && posts[0].likes === 10 && posts[0].views === 500,
  "posts: a post without a date is dropped",
);
ok(
  R.parseAds({ items: [{}, {}, { is_active: false }], has_more: true })
    .count === 2,
  "ads: only active ads count",
);
ok(
  R.parseAds({ items: [], has_more: true }).more === true,
  "ads: more than one page is flagged",
);

/* weekly numbers */
const weekly = R.parsePosts({
  items: [
    post(400, 900, 50, null), // pinned and old: left out
    post(0.2, 0, 0, null), // under a day old: left out of engagement
    post(1, 10, 0, 100),
    post(3, 20, 0, 300),
    post(6, 30, 0, 200),
    post(9, 40, 0, null),
  ],
});
const s = R.stats(weekly, 1000, NOW);
ok(s.perWeek === 4, "posts a week counts the last 7 days");
ok(s.estimate === false, "a full week is not an estimate");
ok(
  Math.abs(s.engagement - 2.5) < 1e-9,
  "engagement is average likes + comments over followers",
);
ok(s.views === 200, "average views uses posts that have views");
const busy = R.parsePosts({
  items: [0.1, 0.3, 0.5, 0.7, 0.9, 1.1, 1.3, 1.5, 1.7, 2].map((d) =>
    post(d, 5, 0, null),
  ),
});
const b = R.stats(busy, 100, NOW);
ok(
  b.estimate === true && b.perWeek === 35,
  "posting many times a day: the week is worked out from 2 days (~35)",
);
ok(
  R.stats([], 100, NOW).perWeek === null,
  "no posts at all: posts a week is unknown",
);
ok(
  R.stats(weekly, 0, NOW).engagement === null,
  "no followers: no engagement rate",
);

/* ranking */
const rows = [
  { id: "me", own: true, followers: 240, engagement: 4, ads: 5 },
  { id: "a", followers: 320000, engagement: 0.03, ads: 30 },
  { id: "b", followers: 13000, engagement: null, ads: 8 },
];
const rk = R.rank(rows, "engagement");
ok(rk[0].id === "me" && rk[0].place === 1, "rank: highest first");
ok(
  rk[2].id === "b" && rk[2].place === null,
  "rank: missing values go last with no place",
);
const st = R.standing(rows, "me");
ok(
  st.followers.place === 3 && st.followers.of === 3,
  "standing: you are 3rd of 3 on followers",
);
ok(
  st.engagement.place === 1 && st.engagement.of === 2,
  "standing: 1st of 2 on engagement",
);

/* weeks */
ok(
  R.weekKey(Date.parse("2026-12-17T12:00:00Z")) === "2026-W51",
  "17 Dec 2026 is week 51",
);
ok(
  R.weekKey(Date.parse("2027-01-01T12:00:00Z")) === "2026-W53",
  "1 Jan 2027 belongs to 2026's last week",
);
ok(
  R.weekKey(Date.parse("2026-12-21T00:30:00Z")) === "2026-W52",
  "a Monday starts a new week",
);
let h = R.remember({}, [{ id: "a", followers: 100, ads: 3 }], NOW - 7 * DAY);
h = R.remember(h, [{ id: "a", followers: 130, ads: 5 }], NOW);
const lw = R.lastWeek(h, NOW);
ok(lw && lw.rows.a.followers === 100, "last week's numbers are kept");
ok(R.change(130, lw.rows.a.followers) === 30, "change since last week");
ok(R.change(130, null) === null, "no change without last week");
let many = {};
for (let i = 0; i < 15; i++)
  many = R.remember(many, [{ id: "a", followers: i }], NOW - i * 7 * DAY);
ok(Object.keys(many).length === 12, "only 12 weeks are kept");

/* Meta ad results */
const ins = {
  data: [
    {
      ad_id: "1",
      ad_name: "USA_poster_form",
      campaign_name: "Leads",
      spend: "102.88",
      clicks: "9",
      impressions: "302",
      actions: [
        { action_type: "lead", value: "1" },
        { action_type: "onsite_conversion.lead_grouped", value: "1" },
      ],
    },
    {
      ad_id: "2",
      ad_name: "Refusal_poster_form",
      spend: "116.63",
      clicks: "24",
      impressions: "485",
      actions: [
        { action_type: "lead", value: "5" },
        {
          action_type: "onsite_conversion.messaging_conversation_started_7d",
          value: "4",
        },
      ],
    },
    {
      ad_id: "3",
      ad_name: "No leads yet",
      spend: "10",
      clicks: "0",
      impressions: "50",
    },
  ],
};
const res = R.results(ins);
ok(
  res.total.leads === 6,
  "leads are counted once per ad, not once per lead type",
);
ok(Math.abs(res.total.spend - 229.51) < 1e-9, "spend adds up");
ok(res.ads[0].name === "Refusal_poster_form", "cheapest lead first");
ok(res.ads[2].cpl === null, "an ad with no leads has no cost per lead");
ok(res.total.chats === 4, "WhatsApp chats are counted");
ok(Math.abs(res.total.cpl - 229.51 / 6) < 1e-9, "cost per lead overall");
const accts = R.adAccounts({
  data: [
    { id: "act_1529492882233016", name: "V-Visa", currency: "INR" },
    { account_id: "42" },
    { name: "bad" },
  ],
});
ok(
  accts.length === 2 && accts[1].id === "act_42",
  "ad accounts: ids get act_ in front, bad rows are dropped",
);

/* refresh plan */
const list = R.starterList(["virtualvisa_ai"]);
ok(
  list[0].own && list[0].ig === "virtualvisa_ai",
  "your own account comes first",
);
ok(
  list.length === R.STARTERS.length + 1,
  "starter list: you plus the suggested competitors",
);
const calls = R.plan(list);
const one =
  list.filter((c) => c.ig).length * 2 + list.filter((c) => c.pageId).length;
ok(
  calls.length === one,
  "two Instagram calls per handle, one ads call per Page",
);
ok(
  calls.every((c) => /^SCRAPECREATORS_/.test(c.tool)),
  "a refresh only reads public data",
);
ok(Math.abs(R.cost(list) - one * R.PRICE) < 1e-12, "cost is calls × price");
const replies = calls.map((c) =>
  c.what === "profile"
    ? {
        ok: true,
        data: {
          data: { user: { username: c.args.handle, follower_count: 1000 } },
        },
      }
    : c.what === "posts"
      ? {
          ok: true,
          data: { items: [post(2, 10, 0, 100), post(4, 30, 0, 300)] },
        }
      : c.args.page_id === "102114799282245"
        ? { ok: false, error: "Page not found" }
        : { ok: true, data: { items: [{}, {}], has_more: false } },
);
const got = R.collect(list, calls, replies, NOW);
ok(
  got[0].followers === 1000 && got[0].perWeek === 2 && got[0].engagement === 2,
  "collect: your numbers",
);
ok(got.find((r) => r.id === "atlys").ads === 2, "collect: active ads");
const ow = got.find((r) => r.id === "oneway-visa-consultant");
ok(
  ow.followers === null && /Page not found/.test(ow.error),
  "collect: a failed call shows its reason, not a zero",
);

/* typing */
ok(
  R.handleOf("https://www.instagram.com/Atlys/?hl=en") === "atlys",
  "handle from an Instagram link",
);
ok(R.handleOf("@virtualvisa_ai") === "virtualvisa_ai", "handle from @name");
ok(R.handleOf("not a handle!") === "", "rubbish is no handle");
ok(
  R.pageIdOf(
    "https://www.facebook.com/ads/library/?active_status=active&view_all_page_id=109060671022070",
  ) === "109060671022070",
  "Page id from an Ad Library link",
);
ok(R.pageIdOf("109060671022070") === "109060671022070", "a bare Page id");
ok(R.pageIdOf("atlys") === "", "a name is no Page id");
ok(R.fmtMoney(31.25) === "₹31.25" && R.fmtMoney(1234.4) === "₹1,234", "rupees");

console.log(fail ? `\n${fail} failed` : "\nall Compete checks passed");
process.exit(fail ? 1 : 0);
