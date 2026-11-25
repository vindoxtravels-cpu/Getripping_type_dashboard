/* Cloudflare Worker for the deployed VVISA Studio: it serves the static app and relays Composio's OAuth sign-in
 * requests. Composio's sign-in server doesn't allow browsers to read its replies directly, so these two calls
 * (register this site as a public client, exchange a code for a token) go through here. The relay holds no secret and
 * no API key: it forwards a fixed set of fields to one fixed address, only for this site's own pages.
 */
const UPSTREAM = {
  register: "https://login.composio.dev/oauth2/register",
  token: "https://login.composio.dev/oauth2/token",
};
const TOKEN_FIELDS = [
  "grant_type",
  "code",
  "redirect_uri",
  "client_id",
  "code_verifier",
  "refresh_token",
];

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });

async function relay(req, url) {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const origin = req.headers.get("origin");
  if (
    origin !== url.origin ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return json({ error: "Forbidden" }, 403);
  const text = await req.text();
  if (text.length > 4000) return json({ error: "Request too large" }, 413);
  const kind = url.pathname.replace("/api/oauth/", "");
  let upstream;
  if (kind === "register") {
    let b;
    try {
      b = JSON.parse(text);
    } catch (e) {
      return json({ error: "Bad request" }, 400);
    }
    const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris : [];
    if (
      !uris.length ||
      !uris.every((u) => String(u).startsWith(url.origin + "/"))
    )
      return json({ error: "Redirect addresses must be on this site." }, 400);
    upstream = await fetch(UPSTREAM.register, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: String(b.client_name || "VVISA Studio").slice(0, 60),
        redirect_uris: uris,
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      }),
    });
  } else if (kind === "token") {
    const p = new URLSearchParams(text),
      out = new URLSearchParams();
    TOKEN_FIELDS.forEach((k) => p.has(k) && out.set(k, p.get(k)));
    if (
      !["authorization_code", "refresh_token"].includes(out.get("grant_type"))
    )
      return json({ error: "unsupported_grant_type" }, 400);
    if (
      out.has("redirect_uri") &&
      !out.get("redirect_uri").startsWith(url.origin + "/")
    )
      return json({ error: "Redirect address must be on this site." }, 400);
    upstream = await fetch(UPSTREAM.token, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: out,
    });
  } else return json({ error: "Not found" }, 404);
  const body = await upstream.text();
  return new Response(body, {
    status: upstream.status,
    headers: {
      "content-type":
        upstream.headers.get("content-type") || "application/json",
      "cache-control": "no-store",
    },
  });
}

/* Verba TTS (https://suryatk.in/verba-tts) hands out a session id with a plain POST, but its server does not let other
 * sites read the reply. This relay makes that one call and returns just the id; the audio itself then streams straight
 * from Verba to the browser over a WebSocket. Nothing is stored and no key is involved. */
async function verbaSession(req, url) {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (
    req.headers.get("origin") !== url.origin ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return json({ error: "Forbidden" }, 403);
  const up = await fetch("https://verba-tts.suryatk.in/api/sessions", {
    method: "POST",
  });
  let j = null;
  try {
    j = await up.json();
  } catch (e) {
    /* not json */
  }
  if (!up.ok || !j || !/^[0-9a-f]{16,128}$/.test(String(j.id)))
    return json({ error: "Verba TTS is not available right now." }, 502);
  return json({ id: j.id });
}

/* Fetches a video link for the browser when the host does not let other sites read it (Dropbox, Google Drive, GitHub
 * release files). Only a short list of hosts, every redirect is checked against it, https only, at most 150 MB, and
 * only for this site's own pages. Nothing is stored. */
const FETCH_HOSTS = [
  /^github\.com$/,
  /^raw\.githubusercontent\.com$/,
  /^objects\.githubusercontent\.com$/,
  /^release-assets\.githubusercontent\.com$/,
  /^(www\.)?dropbox\.com$/,
  /(^|\.)dropboxusercontent\.com$/,
  /^drive\.google\.com$/,
  /^drive\.usercontent\.google\.com$/,
  /(^|\.)googleusercontent\.com$/,
];
const FETCH_MAX = 150 * 1024 * 1024;
const hostOk = (u) =>
  u.protocol === "https:" && FETCH_HOSTS.some((re) => re.test(u.hostname));
async function fetchRelay(req, url) {
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  const origin = req.headers.get("origin");
  if (
    (origin && origin !== url.origin) ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return json({ error: "Forbidden" }, 403);
  let target;
  try {
    target = new URL(url.searchParams.get("url") || "");
  } catch (e) {
    return json({ error: "Bad address" }, 400);
  }
  let up = null;
  for (let hop = 0; hop < 6; hop++) {
    if (!hostOk(target))
      return json({ error: "That host is not allowed." }, 400);
    up = await fetch(target.toString(), {
      redirect: "manual",
      headers: { "user-agent": "VVISA-Studio" },
    });
    if (up.status >= 300 && up.status < 400 && up.headers.get("location")) {
      try {
        target = new URL(up.headers.get("location"), target);
      } catch (e) {
        return json({ error: "Bad redirect" }, 502);
      }
      continue;
    }
    break;
  }
  if (!up || !up.ok || !up.body)
    return json({ error: "The link answered with an error." }, 502);
  const len = +up.headers.get("content-length") || 0;
  if (len > FETCH_MAX)
    return json({ error: "That video is over 150 MB." }, 413);
  let seen = 0;
  const cap = new TransformStream({
    transform(chunk, ctl) {
      seen += chunk.byteLength;
      if (seen > FETCH_MAX) ctl.error(new Error("too large"));
      else ctl.enqueue(chunk);
    },
  });
  const h = new Headers({
    "content-type":
      up.headers.get("content-type") || "application/octet-stream",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  if (len) h.set("content-length", String(len));
  return new Response(up.body.pipeThrough(cap), { status: 200, headers: h });
}

/* The speech model for auto captions lives on Hugging Face, which does not answer requests from this site's address.
 * This relay passes the model files through (only the Whisper speech models, only GET, redirects checked against
 * Hugging Face's own hosts) and lets the browser keep them for a year. */
const HF_PATH =
  /^\/api\/hf\/((?:Xenova|onnx-community)\/whisper-[\w.-]+)\/resolve\/([\w.-]+)\/(.+)$/;
const HF_HOSTS = [
  /^huggingface\.co$/,
  /(^|\.)huggingface\.co$/,
  /(^|\.)hf\.co$/,
];
async function hfRelay(req, url) {
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (req.headers.get("sec-fetch-site") === "cross-site")
    return json({ error: "Forbidden" }, 403);
  const m = HF_PATH.exec(url.pathname);
  if (!m || m[3].includes("..")) return json({ error: "Not found" }, 404);
  let target = new URL(
    `https://huggingface.co/${m[1]}/resolve/${m[2]}/${m[3]}`,
  );
  let up = null;
  for (let hop = 0; hop < 6; hop++) {
    if (
      target.protocol !== "https:" ||
      !HF_HOSTS.some((re) => re.test(target.hostname))
    )
      return json({ error: "That host is not allowed." }, 400);
    up = await fetch(target.toString(), {
      redirect: "manual",
      headers: { "user-agent": "VVISA-Studio" },
    });
    if (up.status >= 300 && up.status < 400 && up.headers.get("location")) {
      target = new URL(up.headers.get("location"), target);
      continue;
    }
    break;
  }
  if (!up || !up.ok || !up.body)
    return json(
      { error: "The model file was not found." },
      up && up.status === 404 ? 404 : 502,
    );
  const h = new Headers({
    "content-type":
      up.headers.get("content-type") || "application/octet-stream",
    "cache-control": "public, max-age=31536000, immutable",
    "x-content-type-options": "nosniff",
  });
  const len = up.headers.get("content-length");
  if (len) h.set("content-length", len);
  return new Response(up.body, { status: 200, headers: h });
}

/* A finished video needs a public link before Instagram, LinkedIn or Facebook will fetch it. POST /api/media stores it
 * in the MEDIA bucket (when one is bound) for a few days and answers with its link; GET /m/<id> serves it back. */
const MEDIA_MAX = 100 * 1024 * 1024,
  MEDIA_DAYS = 7;
const mediaCors = (req) => {
  const o = req.headers.get("origin") || "";
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)
    ? {
        "access-control-allow-origin": o,
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "content-type",
        vary: "origin",
      }
    : {};
};
async function mediaUpload(req, url, env) {
  const cors = mediaCors(req);
  if (req.method === "OPTIONS")
    return new Response(null, { status: 204, headers: cors });
  /* GET tells the page whether posting to networks can work at all, before anything is scheduled */
  if (req.method === "GET")
    return new Response(
      JSON.stringify({ ready: !!env.MEDIA, maxMB: MEDIA_MAX / 1048576 }),
      {
        headers: Object.assign(
          { "content-type": "application/json", "cache-control": "no-store" },
          cors,
        ),
      },
    );
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const origin = req.headers.get("origin");
  if (origin !== url.origin && !cors["access-control-allow-origin"])
    return json({ error: "Forbidden" }, 403);
  if (!env.MEDIA)
    return json(
      {
        error:
          "Video hosting is not set up on this site yet (it needs a MEDIA storage bucket).",
      },
      501,
    );
  const type = (req.headers.get("content-type") || "").split(";")[0];
  if (!/^video\/(mp4|webm|quicktime)$/.test(type))
    return json({ error: "Only video files can be uploaded." }, 415);
  const len = +req.headers.get("content-length") || 0;
  if (!len || len > MEDIA_MAX)
    return json(
      { error: "The video is larger than " + MEDIA_MAX / 1048576 + " MB." },
      413,
    );
  const id =
    crypto.randomUUID().replace(/-/g, "") +
    (type === "video/webm" ? ".webm" : ".mp4");
  await env.MEDIA.put(id, req.body, {
    httpMetadata: { contentType: type },
    customMetadata: { exp: String(Date.now() + MEDIA_DAYS * 864e5) },
  });
  return new Response(
    JSON.stringify({ url: url.origin + "/m/" + id, days: MEDIA_DAYS }),
    {
      headers: Object.assign(
        { "content-type": "application/json", "cache-control": "no-store" },
        cors,
      ),
    },
  );
}
async function mediaGet(req, url, env) {
  if (!env.MEDIA) return json({ error: "Not found" }, 404);
  const id = url.pathname.slice(3);
  if (!/^[a-f0-9]{32}\.(mp4|webm)$/.test(id))
    return json({ error: "Not found" }, 404);
  const head = await env.MEDIA.head(id);
  if (!head) return json({ error: "Not found" }, 404);
  if (+(head.customMetadata && head.customMetadata.exp) < Date.now()) {
    await env.MEDIA.delete(id);
    return json({ error: "This link has expired." }, 410);
  }
  const obj = await env.MEDIA.get(id, { range: req.headers });
  const h = new Headers({
    "content-type": head.httpMetadata.contentType || "video/mp4",
    "accept-ranges": "bytes",
    "cache-control": "public, max-age=3600",
    "x-content-type-options": "nosniff",
  });
  if (obj.range && obj.range.offset != null) {
    const end =
      (obj.range.length != null
        ? obj.range.offset + obj.range.length
        : head.size) - 1;
    h.set("content-range", `bytes ${obj.range.offset}-${end}/${head.size}`);
    h.set("content-length", String(end - obj.range.offset + 1));
    return new Response(req.method === "HEAD" ? null : obj.body, {
      status: 206,
      headers: h,
    });
  }
  h.set("content-length", String(head.size));
  return new Response(req.method === "HEAD" ? null : obj.body, {
    status: 200,
    headers: h,
  });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/api/media") {
      try {
        return await mediaUpload(req, url, env);
      } catch (e) {
        return json({ error: "Could not store the video." }, 502);
      }
    }
    if (url.pathname.startsWith("/m/")) {
      try {
        return await mediaGet(req, url, env);
      } catch (e) {
        return json({ error: "Could not read the video." }, 502);
      }
    }
    if (url.pathname.startsWith("/api/hf/")) {
      try {
        return await hfRelay(req, url);
      } catch (e) {
        return json({ error: "Could not fetch the model file." }, 502);
      }
    }
    if (url.pathname === "/api/fetch") {
      try {
        return await fetchRelay(req, url);
      } catch (e) {
        return json({ error: "Could not fetch that link." }, 502);
      }
    }
    if (url.pathname === "/api/verba/session") {
      try {
        return await verbaSession(req, url);
      } catch (e) {
        return json({ error: "Verba TTS is not available right now." }, 502);
      }
    }
    if (url.pathname.startsWith("/api/oauth/")) {
      try {
        return await relay(req, url);
      } catch (e) {
        return json({ error: "The sign-in relay failed. Try again." }, 502);
      }
    }
    if (url.pathname.startsWith("/api/"))
      return json({ error: "Not found" }, 404);
    return env.ASSETS.fetch(req);
  },
};
