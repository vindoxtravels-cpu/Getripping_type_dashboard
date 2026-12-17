/* Compete: your Instagram and Meta ads next to the visa consultancies you compete with, week by week, and what your
 * own Meta ads brought in. Pure logic only (no DOM), so tests/rivals.test.js can check it; app.js draws the page.
 *
 * Where the numbers come from (all through Composio, signed in as you, nothing through our Worker):
 *  - Followers, posts per week, engagement and views: ScrapeCreators' public Instagram profile and posts tools.
 *  - Active ads: ScrapeCreators' copy of Meta's public Ad Library, by Facebook Page id.
 *  - Your spend, leads and cost per lead: Meta's own insights for your ad account (the metaads toolkit), read only.
 *  - Site visits: no tool here gives them, so you type them in with where they came from (Similarweb, Semrush, …).
 * Each refresh is saved as that week's snapshot, so next week shows the change.
 */
(() => {
  "use strict";
  const DAY = 86400000;

  /* Indian visa consultancies running Meta ads in India on 17 Dec 2026 (Ad Library search for "visa consultant",
   * "schengen visa" and "visitor visa"), chosen for tourist and visit visas, the part of the market V-Visa sells in.
   * Everyone can change the list in the app; this is only where it starts. */
  const STARTERS = [
    {
      name: "Atlys",
      ig: "atlys",
      pageId: "109060671022070",
      why: "Online visa app selling the same tourist visas (Schengen, UK, Dubai) with heavy Meta ads",
    },
    {
      name: "Easy Visa Consultants",
      ig: "easyvisaconsultants",
      pageId: "440143152764212",
      why: "Tourist and study visas, posts several reels a day, large following",
    },
    {
      name: "Akash Immigrations",
      ig: "akashimmigrations",
      pageId: "2168626393460933",
      why: "Visitor visa approval stories, the same kind of proof content you post",
    },
    {
      name: "Y-Axis",
      ig: "yaxisoverseas",
      pageId: "176561792197869",
      why: "The biggest overseas consultancy brand; the benchmark for reach",
    },
    {
      name: "Gloviso",
      ig: "glovisotravels",
      pageId: "135565456307297",
      why: "Delhi tourist visa experts (USA, UK, Europe), close to your size and offer",
    },
    {
      name: "The Visa Street",
      ig: "thevisastreet",
      pageId: "104905085947984",
      why: "Visitor visa ads for Schengen and Australia aimed at first-time travellers",
    },
    {
      name: "Travanya",
      ig: "travanya.india",
      pageId: "150058135471047",
      why: "Travel agency with visa ads; shows what a travel brand spends on visas",
    },
    {
      name: "Oneway Visa Consultant",
      ig: "",
      pageId: "102114799282245",
      why: "Most active visa advertiser in the search (13 ads); no public Instagram found",
    },
  ];
  const PRICE = 0.001; // US$ per ScrapeCreators call on Composio's instant account, Dec 2026

  /* ---------- reading Composio replies ---------- */
  const num = (v) => {
    const n = typeof v === "string" ? parseFloat(v) : v;
    return typeof n === "number" && isFinite(n) ? n : null;
  };
  const inner = (d) => (d && d.data && d.data.user ? d.data : d) || {};
  /** SCRAPECREATORS_GET_INSTAGRAM_PROFILE → { handle, name, followers, posts } */
  function parseProfile(d) {
    const u = inner(d).user || {};
    if (!u.username) return null;
    return {
      handle: u.username,
      name: u.full_name || u.username,
      followers: num(u.follower_count),
      posts: num(u.timeline_media_count),
      avatar: u.profile_pic_url || "",
    };
  }
  /** SCRAPECREATORS_LIST_INSTAGRAM_USER_POSTS → [{ code, t, likes, comments, views }] */
  function parsePosts(d) {
    const items = (d && (d.items || (d.data && d.data.items))) || [];
    return items
      .map((p) => {
        const t = p.created_at
          ? Date.parse(p.created_at)
          : num(p.taken_at)
            ? p.taken_at * 1000
            : null;
        return {
          code: p.code || "",
          t,
          likes: num(p.like_count) || 0,
          comments: num(p.comment_count) || 0,
          views: num(p.ig_play_count) || num(p.play_count),
        };
      })
      .filter((p) => p.t);
  }
  /** SCRAPECREATORS_LIST_FACEBOOK_COMPANY_ADS → { count, more } (one page holds up to 30 ads) */
  function parseAds(d) {
    const items = (d && (d.items || (d.data && d.data.items))) || [];
    const active = items.filter((a) => a.is_active !== false);
    return { count: active.length, more: !!(d && d.has_more) };
  }

  /* ---------- the weekly numbers ---------- */
  /** Followers, posts per week, engagement and average views from one page of recent posts.
   *  Pinned posts come first and are old, so anything more than 30 days old is left out. When all the posts we have
   *  are newer than a week and fill the page (accounts that post many times a day), posts per week is worked out from their spread and
   *  marked as an estimate. Engagement leaves out posts under a day old when there are enough others. */
  function stats(posts, followers, now = Date.now()) {
    const recent = (posts || [])
      .filter((p) => p.t <= now && now - p.t <= 30 * DAY)
      .sort((a, b) => b.t - a.t);
    let perWeek = null,
      estimate = false;
    if (recent.length) {
      const oldest = recent[recent.length - 1].t;
      /* a short page (under 10 posts) that doesn't reach back a week is simply all they posted */
      if (
        now - oldest >= 7 * DAY ||
        recent.length < (posts || []).length ||
        recent.length < 10
      )
        perWeek = recent.filter((p) => now - p.t <= 7 * DAY).length;
      else {
        const span = Math.max((now - oldest) / DAY, 1);
        perWeek = Math.round((recent.length / span) * 7);
        estimate = true;
      }
    } else if (posts && posts.length) perWeek = 0;
    const settled = recent.filter((p) => now - p.t >= DAY);
    const use = settled.length >= 3 ? settled : recent;
    const avg = (xs) =>
      xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null;
    const inter = avg(use.map((p) => p.likes + p.comments));
    const views = use.filter((p) => p.views != null).map((p) => p.views);
    const best = use.slice().sort((a, b) => b.likes - a.likes)[0] || null;
    return {
      followers: followers == null ? null : followers,
      perWeek,
      estimate,
      engagement:
        inter == null || !followers ? null : (inter / followers) * 100,
      interactions: inter == null ? null : Math.round(inter),
      views: views.length ? Math.round(avg(views)) : null,
      sample: use.length,
      best: best && best.code ? best.code : "",
    };
  }

  /* ---------- ranking ---------- */
  const METRICS = [
    { key: "followers", label: "Followers", up: true },
    { key: "perWeek", label: "Posts / week", up: true },
    { key: "engagement", label: "Engagement", up: true },
    { key: "views", label: "Avg views", up: true },
    { key: "ads", label: "Active ads", up: true },
    { key: "visits", label: "Site visits / mo", up: true },
  ];
  /** Rows sorted by one metric (missing values last), each with its place. */
  function rank(rows, key) {
    const has = rows.filter((r) => r[key] != null),
      none = rows.filter((r) => r[key] == null);
    has.sort((a, b) => b[key] - a[key]);
    return [...has, ...none].map((r, i) => ({
      ...r,
      place: r[key] == null ? null : i + 1,
    }));
  }
  /** Where you stand on every metric: { key: { place, of } }. */
  function standing(rows, ownId) {
    const out = {};
    METRICS.forEach((m) => {
      const r = rank(rows, m.key),
        me = r.find((x) => x.id === ownId);
      out[m.key] = {
        place: me ? me.place : null,
        of: r.filter((x) => x.place != null).length,
      };
    });
    return out;
  }

  /* ---------- weeks and history ---------- */
  /** ISO week as "2026-W51" (weeks start on Monday). */
  function weekKey(t) {
    const d = new Date(t);
    const day = d.getUTCDay() || 7;
    const thu = new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 4 - day),
    );
    const y = thu.getUTCFullYear();
    const w = Math.ceil(((thu - Date.UTC(y, 0, 1)) / DAY + 1) / 7);
    return y + "-W" + String(w).padStart(2, "0");
  }
  /** Save this week's numbers. History is { "2026-W51": { at, rows: { id: {...} } } }, newest 12 weeks kept. */
  function remember(history, rows, now = Date.now()) {
    const h = Object.assign({}, history || {}),
      k = weekKey(now);
    const keep = {};
    rows.forEach((r) => {
      keep[r.id] = {};
      METRICS.forEach((m) => {
        if (r[m.key] != null) keep[r.id][m.key] = r[m.key];
      });
    });
    h[k] = {
      at: now,
      rows: Object.assign({}, (h[k] && h[k].rows) || {}, keep),
    };
    Object.keys(h)
      .sort()
      .slice(0, -12)
      .forEach((x) => delete h[x]);
    return h;
  }
  /** The latest saved week before this one, for the "vs last week" change. */
  function lastWeek(history, now = Date.now()) {
    const k = weekKey(now),
      ks = Object.keys(history || {})
        .filter((x) => x < k)
        .sort();
    return ks.length ? history[ks[ks.length - 1]] : null;
  }
  const change = (now, then) =>
    now == null || then == null ? null : now - then;

  /* ---------- your Meta ad results ---------- */
  const LEAD_TYPES = [
    "lead",
    "onsite_conversion.lead_grouped",
    "leadgen_grouped",
    "offsite_conversion.fb_pixel_lead",
  ];
  const CHAT_TYPE = "onsite_conversion.messaging_conversation_started_7d";
  const actionOf = (row, types) => {
    const list = (row && row.actions) || [];
    for (const t of types) {
      const a = list.find((x) => x.action_type === t);
      if (a) return num(a.value) || 0;
    }
    return 0;
  };
  /** METAADS_GET_INSIGHTS rows (level ad) → per ad and in total: spend, leads, chats, cost per lead. */
  function results(rows) {
    const list = ((rows && (rows.data || rows)) || []).filter(
      (r) => r && typeof r === "object",
    );
    const ads = list.map((r) => {
      const spend = num(r.spend) || 0,
        leads = actionOf(r, LEAD_TYPES),
        chats = actionOf(r, [CHAT_TYPE]);
      return {
        id: r.ad_id || r.campaign_id || "",
        name: r.ad_name || r.campaign_name || r.date_start || "Ad",
        campaign: r.campaign_name || "",
        day: r.date_start || "",
        spend,
        impressions: num(r.impressions) || 0,
        clicks: num(r.clicks) || 0,
        leads,
        chats,
        cpl: leads ? spend / leads : null,
      };
    });
    const total = ads.reduce(
      (t, a) => ({
        spend: t.spend + a.spend,
        impressions: t.impressions + a.impressions,
        clicks: t.clicks + a.clicks,
        leads: t.leads + a.leads,
        chats: t.chats + a.chats,
      }),
      { spend: 0, impressions: 0, clicks: 0, leads: 0, chats: 0 },
    );
    total.cpl = total.leads ? total.spend / total.leads : null;
    total.ctr = total.impressions
      ? (total.clicks / total.impressions) * 100
      : null;
    ads.sort((a, b) =>
      a.cpl == null ? 1 : b.cpl == null ? -1 : a.cpl - b.cpl,
    );
    return { ads, total };
  }
  /** Ad accounts from METAADS_GET_AD_ACCOUNTS → [{ id: "act_…", name, currency }] */
  function adAccounts(d) {
    const list =
      (d && (d.data || d.ad_accounts || d.accounts || d.items)) || [];
    return (Array.isArray(list) ? list : [])
      .map((a) => ({
        id: String(a.id || a.account_id || "").replace(/^(?!act_)/, "act_"),
        name: a.name || a.account_name || "",
        currency: a.currency || "",
      }))
      .filter((a) => /^act_\d+$/.test(a.id));
  }

  /* ---------- what a refresh asks for ---------- */
  /** The tool calls for one refresh. Each one costs about PRICE on Composio's instant account. */
  function plan(list) {
    const calls = [];
    (list || []).forEach((c) => {
      if (c.ig) {
        calls.push({
          id: c.id,
          what: "profile",
          tool: "SCRAPECREATORS_GET_INSTAGRAM_PROFILE",
          args: { handle: c.ig, trim: true },
        });
        calls.push({
          id: c.id,
          what: "posts",
          tool: "SCRAPECREATORS_LIST_INSTAGRAM_USER_POSTS",
          args: { handle: c.ig },
        });
      }
      if (c.pageId)
        calls.push({
          id: c.id,
          what: "ads",
          tool: "SCRAPECREATORS_LIST_FACEBOOK_COMPANY_ADS",
          args: { page_id: c.pageId, status: "ACTIVE", country: "IN" },
        });
    });
    return calls;
  }
  const cost = (list) => plan(list).length * PRICE;
  /** Turn the replies of one refresh into table rows. */
  function collect(list, calls, replies, now = Date.now()) {
    const by = {};
    calls.forEach((c, i) => {
      const r = replies[i] || {};
      (by[c.id] = by[c.id] || {})[c.what] = r;
    });
    return (list || []).map((c) => {
      const got = by[c.id] || {},
        errs = [];
      const prof =
        got.profile && got.profile.ok ? parseProfile(got.profile.data) : null;
      if (got.profile && !got.profile.ok)
        errs.push(got.profile.error || "Profile not found");
      const posts =
        got.posts && got.posts.ok ? parsePosts(got.posts.data) : null;
      if (got.posts && !got.posts.ok)
        errs.push(got.posts.error || "Posts not found");
      const ads = got.ads && got.ads.ok ? parseAds(got.ads.data) : null;
      if (got.ads && !got.ads.ok) errs.push(got.ads.error || "Ads not found");
      const s = posts ? stats(posts, prof && prof.followers, now) : {};
      return {
        id: c.id,
        name: c.name,
        ig: c.ig,
        own: !!c.own,
        followers: prof ? prof.followers : null,
        perWeek: s.perWeek == null ? null : s.perWeek,
        estimate: !!s.estimate,
        engagement: s.engagement == null ? null : s.engagement,
        views: s.views == null ? null : s.views,
        best: s.best || "",
        ads: ads ? ads.count : null,
        adsMore: ads ? ads.more : false,
        visits: c.visits == null ? null : c.visits,
        visitsSource: c.visitsSource || "",
        error: errs.join(" · "),
      };
    });
  }

  /* ---------- the competitor list ---------- */
  const slug = (s) =>
    String(s || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "x";
  /** "@name", an instagram.com link or a bare handle → handle. */
  function handleOf(s) {
    const t = String(s || "").trim();
    const m = t.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
    const h = (m ? m[1] : t).replace(/^@/, "");
    return /^[A-Za-z0-9._]{1,30}$/.test(h) ? h.toLowerCase() : "";
  }
  /** A Facebook Page id, or the id in an Ad Library link (view_all_page_id=…). */
  function pageIdOf(s) {
    const t = String(s || "").trim();
    const m = t.match(/view_all_page_id=(\d+)/) || t.match(/^(\d{6,20})$/);
    return m ? m[1] : "";
  }
  function starterList(ownHandles) {
    const own = (ownHandles || []).filter(Boolean).map((h, i) => ({
      id: "own-" + slug(h),
      name: "@" + h,
      ig: h,
      pageId: "",
      own: true,
      why: i ? "Your account" : "Your main account",
    }));
    return own.concat(STARTERS.map((c) => ({ id: slug(c.name), ...c })));
  }

  const fmtMoney = (v, cur = "INR") =>
    v == null
      ? "n/a"
      : (cur === "INR" ? "₹" : cur + " ") +
        (v >= 100 ? Math.round(v).toLocaleString("en-IN") : v.toFixed(2));

  const api = {
    STARTERS,
    METRICS,
    PRICE,
    parseProfile,
    parsePosts,
    parseAds,
    stats,
    rank,
    standing,
    weekKey,
    remember,
    lastWeek,
    change,
    results,
    adAccounts,
    plan,
    cost,
    collect,
    handleOf,
    pageIdOf,
    starterList,
    slug,
    fmtMoney,
  };
  if (typeof window !== "undefined") window.Rivals = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
