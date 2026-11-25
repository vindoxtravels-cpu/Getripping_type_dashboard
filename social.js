/* Posting to Instagram, LinkedIn, Facebook and X through the same Composio connection used for Insights.
 * Nothing here runs until you press Post or Schedule on a finished video. The video gets a temporary public link first
 * (the networks fetch it from there), then each network's own Composio tool publishes it.
 */
(() => {
  "use strict";
  const PLATFORMS = [
    { id: "instagram", name: "Instagram", toolkit: "instagram", note: "Reel" },
    {
      id: "linkedin",
      name: "LinkedIn",
      toolkit: "linkedin",
      note: "Video post",
    },
    {
      id: "facebook",
      name: "Facebook Page",
      toolkit: "facebook",
      note: "Page video",
    },
    {
      id: "twitter",
      name: "X (Twitter)",
      toolkit: "twitter",
      note: "Post with a link to the video",
    },
  ];
  const HOSTED = !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const MEDIA =
    (HOSTED
      ? ""
      : "https://getripping-type-dashboard.vindoxtravels.workers.dev") +
    "/api/media";
  let conn = {}; // toolkit -> [{ id, name, igId }]
  let loaded = false;

  /** Which accounts are connected for each network (one question to Composio). */
  async function refresh() {
    if (!IG.signedIn()) {
      conn = {};
      loaded = false;
      return conn;
    }
    const out = await IG.tool("COMPOSIO_SEARCH_TOOLS", {
      queries: [
        { use_case: "Post a video reel to Instagram" },
        { use_case: "Post a video to LinkedIn" },
        { use_case: "Post a video to a Facebook page" },
        { use_case: "Post to X Twitter" },
      ],
      session: { generate_id: true },
    });
    const body = out.data || out;
    conn = {};
    (body.toolkit_connection_statuses || []).forEach((t) => {
      conn[String(t.toolkit).toLowerCase()] = (t.accounts || [])
        .filter((a) => !a.status || String(a.status).toUpperCase() === "ACTIVE")
        .map((a) => ({
          id: a.id,
          name:
            (a.user_info && (a.user_info.username || a.user_info.name)) ||
            a.alias ||
            a.id,
          igId: a.user_info && a.user_info.id ? String(a.user_info.id) : "",
        }));
    });
    loaded = true;
    return conn;
  }
  const accountsOf = (toolkit) => conn[toolkit] || [];
  /** A link that connects one more network (the network's own sign-in page). */
  async function connectLink(toolkit) {
    let out;
    try {
      out = await IG.tool("COMPOSIO_MANAGE_CONNECTIONS", {
        toolkits: [{ name: toolkit, action: "add" }],
      });
    } catch (e) {
      out = await IG.tool("COMPOSIO_MANAGE_CONNECTIONS", {
        toolkits: [toolkit],
      });
    }
    const url = IG.findUrl(out);
    if (!url)
      throw new Error(
        "Composio gave no link. It may already be connected: press Check again.",
      );
    return url;
  }
  /** Is video hosting switched on for this site? true / false, or null when it could not be checked. */
  let hostSeen = null;
  async function hostReady() {
    if (hostSeen && Date.now() - hostSeen.at < 60000) return hostSeen.ok;
    let ok = null;
    try {
      const r = await fetch(MEDIA, { cache: "no-store" }),
        j = await r.json();
      ok = r.ok && typeof j.ready === "boolean" ? j.ready : null;
    } catch (e) {
      ok = null;
    }
    hostSeen = { ok, at: Date.now() };
    return ok;
  }
  /** The finished video, put somewhere the networks can fetch it. */
  async function host(blob, ext) {
    let res;
    try {
      res = await fetch(MEDIA, {
        method: "POST",
        headers: {
          "content-type":
            blob.type && /^video\//.test(blob.type)
              ? blob.type.split(";")[0]
              : ext === "mp4"
                ? "video/mp4"
                : "video/webm",
        },
        body: blob,
      });
    } catch (e) {
      throw new Error(
        "Could not upload the video to get a public link. Check your connection.",
      );
    }
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.url)
      throw new Error(j.error || "Could not make a public link for the video.");
    return j.url;
  }
  const deepFind = (o, test, depth = 0) => {
    if (!o || depth > 8) return null;
    if (typeof o === "string") return test(null, o) ? o : null;
    if (typeof o !== "object") return null;
    for (const [k, v] of Object.entries(o)) {
      if (
        (typeof v === "string" || typeof v === "number") &&
        test(k, String(v))
      )
        return String(v);
      const f = deepFind(v, test, depth + 1);
      if (f) return f;
    }
    return null;
  };
  const must = (r, what) => {
    if (!r || !r.ok) throw new Error((r && r.error) || what + " failed.");
    return r.data;
  };
  const trim = (t, n) => (t.length > n ? t.slice(0, n - 1) + "…" : t);

  /** Publish to one network. job: { caption, title, videoUrl, account }. Returns a short note about where it went. */
  async function publish(platform, job) {
    const acc =
      accountsOf(platform).find((a) => a.id === job.account) ||
      accountsOf(platform)[0];
    if (!acc) throw new Error("Connect " + platform + " first.");
    if (platform === "instagram") {
      const igId = acc.igId || "me";
      const [c] = await IG.exec(
        [
          {
            tool: "INSTAGRAM_POST_IG_USER_MEDIA",
            args: {
              ig_user_id: igId,
              video_url: job.videoUrl,
              caption: job.caption.replace(/#/g, "%23"),
              media_type: "REELS",
              share_to_feed: true,
            },
          },
        ],
        acc.id,
      );
      const creation = deepFind(
        must(c, "Instagram could not take the video"),
        (k, v) => (k === "id" || k === "creation_id") && /^\d+$/.test(v),
      );
      if (!creation)
        throw new Error("Instagram did not return a container for the video.");
      const [p] = await IG.exec(
        [
          {
            tool: "INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH",
            args: {
              ig_user_id: igId,
              creation_id: creation,
              max_wait_seconds: 150,
            },
          },
        ],
        acc.id,
      );
      must(p, "Instagram could not publish the reel");
      return "Posted as a reel to @" + acc.name;
    }
    if (platform === "linkedin") {
      const [u] = await IG.exec(
        [{ tool: "LINKEDIN_UPLOAD_VIDEO", args: { video_url: job.videoUrl } }],
        acc.id,
      );
      const urn = deepFind(
        must(u, "LinkedIn could not take the video"),
        (k, v) => /^urn:li:video:/.test(v),
      );
      if (!urn) throw new Error("LinkedIn did not return the video.");
      const [p] = await IG.exec(
        [
          {
            tool: "LINKEDIN_CREATE_VIDEO_POST",
            args: {
              video_urn: urn,
              commentary: trim(job.caption, 3000),
              title: trim(job.title, 400),
              visibility: "PUBLIC",
            },
          },
        ],
        acc.id,
      );
      must(p, "LinkedIn could not publish the post");
      return "Posted to LinkedIn";
    }
    if (platform === "facebook") {
      const [l] = await IG.exec(
        [{ tool: "FACEBOOK_LIST_MANAGED_PAGES", args: {} }],
        acc.id,
      );
      const data = must(l, "Facebook could not list your pages");
      const list = Array.isArray(data) ? data : data.data || data.pages || [];
      const page =
        (Array.isArray(list) ? list : []).find((x) => x && x.id) || null;
      const pid = page
        ? String(page.id)
        : deepFind(data, (k, v) => k === "id" && /^\d+$/.test(v));
      if (!pid)
        throw new Error(
          "No Facebook Page found. This only works for Pages you manage.",
        );
      const [p] = await IG.exec(
        [
          {
            tool: "FACEBOOK_CREATE_VIDEO_POST",
            args: {
              page_id: pid,
              file_url: job.videoUrl,
              description: job.caption,
              title: trim(job.title, 100),
              published: true,
            },
          },
        ],
        acc.id,
      );
      must(p, "Facebook could not publish the video");
      return (
        "Posted to your Facebook Page" +
        (page && page.name ? " " + page.name : "")
      );
    }
    if (platform === "twitter") {
      const text =
        trim(job.caption.replace(/\s+/g, " ").trim(), 250 - 24) +
        " " +
        job.videoUrl;
      const [p] = await IG.exec(
        [{ tool: "TWITTER_CREATION_OF_A_POST", args: { text } }],
        acc.id,
      );
      must(p, "X could not publish the post");
      return "Posted to X with a link to the video";
    }
    throw new Error("Unknown network.");
  }
  window.Social = {
    PLATFORMS,
    refresh,
    loaded: () => loaded,
    accountsOf,
    connectLink,
    host,
    hostReady,
    publish,
  };
})();
