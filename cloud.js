/* Getting a video from the cloud: a direct link, a Dropbox or Google Drive share link, or a public GitHub repository.
 * GitHub's own files can be read straight from the browser. Other hosts do not allow that, so the deployed site's
 * server fetches them for you (only from a short list of hosts, and only up to 150 MB; see worker.js).
 */
(() => {
  "use strict";
  const VIDEO_RE = /\.(mp4|mov|webm|m4v)$/i;
  const MAX = 150 * 1024 * 1024;
  class CloudError extends Error {
    constructor(m) {
      super(m);
      this.name = "CloudError";
    }
  }
  const nameOf = (u) => {
    try {
      const p = decodeURIComponent(new URL(u).pathname.split("/").pop() || "");
      return p || "video.mp4";
    } catch (e) {
      return "video.mp4";
    }
  };
  /** What a pasted address is: { kind: "file", url, name } or { kind: "repo", owner, repo, ref, path }. */
  function parse(input) {
    let s = String(input || "").trim();
    if (!s) throw new CloudError("Paste a link first.");
    if (!/^https?:\/\//i.test(s)) s = "https://" + s;
    let u;
    try {
      u = new URL(s);
    } catch (e) {
      throw new CloudError("That does not look like a web address.");
    }
    if (u.protocol !== "https:") throw new CloudError("Use an https link.");
    const host = u.hostname.replace(/^www\./, ""),
      parts = u.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    if (host === "github.com" && parts.length >= 2) {
      const [owner, repo0] = parts,
        repo = repo0.replace(/\.git$/, "");
      const mode = parts[2];
      if ((mode === "blob" || mode === "raw") && parts.length > 4) {
        const ref = parts[3],
          path = parts.slice(4).join("/");
        return {
          kind: "file",
          url: `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${path.split("/").map(encodeURIComponent).join("/")}`,
          name: parts[parts.length - 1],
        };
      }
      if (mode === "releases" && parts[3] === "download")
        return {
          kind: "file",
          url: u.toString(),
          name: parts[parts.length - 1],
        };
      return {
        kind: "repo",
        owner,
        repo,
        ref: mode === "tree" ? parts[3] || "" : "",
        path: mode === "tree" ? parts.slice(4).join("/") : "",
      };
    }
    if (host === "dropbox.com") {
      u.hostname = "www.dropbox.com";
      u.searchParams.set("dl", "1");
      return { kind: "file", url: u.toString(), name: nameOf(u.toString()) };
    }
    if (host === "drive.google.com") {
      const m = u.pathname.match(/\/file\/d\/([^/]+)/),
        id = m ? m[1] : u.searchParams.get("id");
      if (id)
        return {
          kind: "file",
          url: `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`,
          name: "google-drive-video.mp4",
        };
      throw new CloudError(
        "Share the Drive file as a link (Anyone with the link) and paste that link.",
      );
    }
    return { kind: "file", url: u.toString(), name: nameOf(u.toString()) };
  }
  /** Videos in a public GitHub repository: [{ path, size, url }]. */
  async function listRepo(owner, repo, ref, path) {
    const api = (p) =>
      fetch("https://api.github.com" + p, {
        headers: { accept: "application/vnd.github+json" },
      });
    let r;
    try {
      if (!ref) {
        r = await api(`/repos/${owner}/${repo}`);
        if (r.status === 404)
          throw new CloudError(
            "That repository was not found, or it is private. Only public repositories can be read.",
          );
        if (r.status === 403)
          throw new CloudError(
            "GitHub is limiting requests from this connection. Wait a few minutes, or paste a direct link to the video file.",
          );
        if (!r.ok)
          throw new CloudError("GitHub did not answer (" + r.status + ").");
        ref = (await r.json()).default_branch || "main";
      }
      r = await api(
        `/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
      );
    } catch (e) {
      if (e instanceof CloudError) throw e;
      throw new CloudError("Could not reach GitHub. Check your connection.");
    }
    if (r.status === 404)
      throw new CloudError("That branch or folder was not found.");
    if (r.status === 403)
      throw new CloudError(
        "GitHub is limiting requests from this connection. Try again in a few minutes.",
      );
    if (!r.ok)
      throw new CloudError("GitHub did not answer (" + r.status + ").");
    const j = await r.json(),
      prefix = path ? path.replace(/\/?$/, "/") : "";
    return (j.tree || [])
      .filter(
        (f) =>
          f.type === "blob" &&
          VIDEO_RE.test(f.path) &&
          f.path.startsWith(prefix),
      )
      .map((f) => ({
        path: f.path,
        name: f.path.split("/").pop(),
        size: f.size || 0,
        url: `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${f.path.split("/").map(encodeURIComponent).join("/")}`,
      }))
      .sort((a, b) => a.path.localeCompare(b.path));
  }
  const TYPES = {
    mp4: "video/mp4",
    m4v: "video/mp4",
    mov: "video/quicktime",
    webm: "video/webm",
  };
  /** Download a video into a File, with progress (0 to 1). */
  async function fetchVideo(url, name, onProgress) {
    const tryFetch = async (u) => {
      const r = await fetch(u);
      if (!r.ok)
        throw new CloudError(
          "The link answered with an error (" + r.status + ").",
        );
      return r;
    };
    let res;
    const direct = /^https:\/\/raw\.githubusercontent\.com\//.test(url);
    try {
      res = await tryFetch(url);
    } catch (e) {
      if (e instanceof CloudError) throw e;
      /* the host does not allow other sites to read it: ask this site's server to fetch it */
      try {
        res = await tryFetch("/api/fetch?url=" + encodeURIComponent(url));
      } catch (e2) {
        throw e2 instanceof CloudError && !direct
          ? e2
          : new CloudError(
              "Could not download that link. For Dropbox and Google Drive, share it so anyone with the link can view it. You can also upload the file instead.",
            );
      }
    }
    const type = (res.headers.get("content-type") || "")
        .split(";")[0]
        .trim()
        .toLowerCase(),
      total = +res.headers.get("content-length") || 0;
    if (/^text\/html/.test(type))
      throw new CloudError(
        "That link opens a web page, not a video file. Use a direct link to the file (for Google Drive: share as Anyone with the link, and keep it under 100 MB).",
      );
    if (total > MAX) throw new CloudError("That video is over 150 MB.");
    const chunks = [];
    let got = 0;
    if (res.body && res.body.getReader) {
      const rd = res.body.getReader();
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        chunks.push(value);
        got += value.length;
        if (got > MAX) throw new CloudError("That video is over 150 MB.");
        if (onProgress && total) onProgress(got / total);
      }
    } else {
      const b = await res.blob();
      chunks.push(b);
      got = b.size;
    }
    const ext = (/\.([a-z0-9]+)$/i.exec(name || "") || [])[1];
    const ft = /^video\//.test(type)
      ? type
      : TYPES[(ext || "").toLowerCase()] || "video/mp4";
    return new File(chunks, name || "video.mp4", { type: ft });
  }
  window.Cloud = { VIDEO_RE, CloudError, parse, listRepo, fetchVideo };
})();
