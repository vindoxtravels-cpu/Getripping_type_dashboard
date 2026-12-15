/* Day plan style: a day-by-day plan on cream grid paper, like the "14-day visa plan" reel.
 * Chunky glossy 3D bars, a header with a rolling DAY counter, a D1…Dn tracker that plants a flag on every day the
 * script reaches, a giant faint day number behind everything, black captions with a black box on the key words,
 * its own motion sounds, and music that dips under the voice.
 *
 * Any script drives it. analyse() reads the days out of the words ("Day 3", "day three", "14-day plan"); a script
 * without days becomes steps. Claude can add a better heading, graphic and items for each line (AI.dayplan in ai.js);
 * without Claude the words pick them. video.js calls draw() for every frame and cues() for the sounds when the theme
 * has `dayplan: true`. Pure functions of time: the preview and the recording match frame for frame.
 */
(() => {
  "use strict";
  const W = 720,
    H = 1280;
  const FONT = 'Inter, "SF Pro Display", "Helvetica Neue", Arial, sans-serif';
  const INK = "#18181a",
    SOFT = "#7a766d",
    MUTED = "#a39d90",
    ORANGE = "#e0622c",
    TEAL = "#1a9e94",
    PINK = "#e22e7a",
    BLK = "#26262b",
    GREEN = "#1fa45a",
    CARD = "#fcfaf6";
  const PAL = [BLK, ORANGE, TEAL, PINK, ORANGE, TEAL];
  const X0 = 73,
    X1 = 647,
    TRACK_Y = 930;
  const KINDS = ["calendar", "bars", "chart", "docs", "talk", "bar", "cta"];

  /* ---------- small helpers ---------- */
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const eoc = (k) => 1 - Math.pow(1 - clamp(k), 3);
  const eio = (k) => {
    k = clamp(k);
    return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  };
  const eob = (k, s = 1.7) => {
    k = clamp(k);
    return 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2);
  };
  const key = (w) =>
    String(w)
      .toLowerCase()
      .replace(/[^a-z0-9$%₹€£]/g, "");
  const pad2 = (n) => String(Math.max(0, Math.round(n))).padStart(2, "0");
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16),
      f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
    return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }
  function rr(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  const font = (size, weight = "900") =>
    `${weight} ${Math.round(size)}px ${FONT}`;

  /* ---------- reading the script ---------- */
  const NUMW = {
    zero: 0,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19,
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    sixty: 60,
  };
  const ORD = {
    first: 1,
    second: 2,
    third: 3,
    fourth: 4,
    fifth: 5,
    sixth: 6,
    seventh: 7,
    eighth: 8,
    ninth: 9,
    tenth: 10,
  };
  const NUM_RE =
    "(\\d{1,3}|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty)(?:[- ](one|two|three|four|five|six|seven|eight|nine))?";
  function toNum(a, b) {
    if (a == null) return null;
    const n = /^\d+$/.test(a) ? +a : NUMW[a.toLowerCase()];
    if (n == null) return null;
    return n + (b ? NUMW[b.toLowerCase()] || 0 : 0);
  }
  /** The day a line is about: "Day 3", "day three", "D5", "on the first day". null when it names none. */
  function dayIn(text) {
    const t = String(text || "").toLowerCase();
    let m = t.match(new RegExp("\\bday\\s*#?\\s*" + NUM_RE + "\\b"));
    if (m) return toNum(m[1], m[2]);
    m = t.match(/\bd(\d{1,2})\b/);
    if (m) return +m[1];
    m = t.match(
      /\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+day\b/,
    );
    if (m) return ORD[m[1]];
    return null;
  }
  /** How long the whole plan is, when a line says so: "14-day", "30 days", "two weeks", "a week". */
  function spanIn(text) {
    const t = String(text || "").toLowerCase();
    let m = t.match(new RegExp("\\b" + NUM_RE + "[- ]days?\\b"));
    if (m) return toNum(m[1], m[2]);
    m = t.match(new RegExp("\\b" + NUM_RE + "[- ]weeks?\\b"));
    if (m) return (toNum(m[1], m[2]) || 0) * 7;
    if (/\b(a|one) week\b/.test(t)) return 7;
    return null;
  }
  const FILL = new Set(
    "a an the and or but so then now just also your you you're my our to of on in at for with from by is are be it this that these those day".split(
      " ",
    ),
  );
  /** A short heading for a line: the words after "Day N:" or the first few that carry meaning. */
  function headingOf(text, max = 4) {
    let t = String(text || "");
    const m = t.match(
      new RegExp("\\bday\\s*#?\\s*" + NUM_RE + "\\b\\s*[:,.\\-–—]?\\s*", "i"),
    );
    if (m && t.slice(m.index + m[0].length).trim())
      t = t.slice(m.index + m[0].length);
    const toks = t.replace(/["“”]/g, "").split(/\s+/).filter(Boolean),
      out = [];
    let started = false;
    for (const raw of toks) {
      const w = raw.replace(/[^\p{L}\p{N}'₹$%-]/gu, "");
      if (w && (started || !FILL.has(w.toLowerCase()))) {
        started = true;
        out.push(w);
      }
      if (out.length >= max || (started && /[.:;!?,]$/.test(raw))) break;
    }
    while (
      out.length > 1 &&
      (FILL.has(out[out.length - 1].toLowerCase()) || out.join(" ").length > 26)
    )
      out.pop();
    /* one word is too little: a short first clause reads better whole ("You file") */
    const first = t.split(/[.:;!?,]/)[0].trim();
    if (
      out.length === 1 &&
      first.split(/\s+/).length <= 3 &&
      first.length <= 26
    )
      return first.toUpperCase();
    return out.join(" ").toUpperCase().slice(0, 30);
  }
  const VERB_RE =
    /^(check|confirm|pull|write|prove|keep|do|get|book|pick|choose|make|add|bring|gather|collect|prepare|print|sign|upload|submit|pay|file|carry|show|include|fill|save|plan|list|apply|scan|update|renew|buy|open|call|email|send|find|research|practi[cs]e)\s+/i;
  /** The heading of a day: its first clause when it fits, else the verb and what it acts on ("Pull bank statements"). */
  function labelOf(text) {
    const t = String(text || "").replace(
      new RegExp("^\\s*day\\s*#?\\s*" + NUM_RE + "\\b\\s*[:,.\\-–—]?\\s*", "i"),
      "",
    );
    const clause = t
      .split(/[.:;!?,]|\s(?:until|before|so|because|then)\s/i)[0]
      .replace(/["“”]/g, "")
      .trim();
    if (clause && clause.length <= 28 && clause.split(/\s+/).length >= 2)
      return clause.toUpperCase();
    const v = clause.match(VERB_RE),
      topic = topicOf(t);
    if (v && topic.split(" ").length >= 2)
      return (v[1] + " " + topic).toUpperCase();
    return headingOf(text);
  }
  /** What a day is about, in two words, for the overview: "Confirm the exact visa type." -> "Visa type". */
  function topicOf(text) {
    let t = String(text || "").replace(
      new RegExp("^\\s*day\\s*#?\\s*" + NUM_RE + "\\b\\s*[:,.\\-–—]?", "i"),
      "",
    );
    t = t.split(
      /[.:;!?,]|\s(?:until|before|so|because|that|and write|and)\s/i,
    )[0];
    const ws = t
      .replace(/["“”]/g, "")
      .split(/\s+/)
      .map((w) => w.replace(/[^\p{L}\p{N}'₹$%-]/gu, ""))
      .filter((w) => w && !FILL.has(w.toLowerCase()));
    if (ws.length > 1 && VERB_RE.test(ws[0] + " ")) ws.shift();
    const two = ws.slice(-2).join(" ").toLowerCase();
    return two ? two.charAt(0).toUpperCase() + two.slice(1) : "";
  }
  const UNIT_RE =
    /(?:(₹|\brs\.?|\$|€|£)\s?)?\b(\d[\d,.]*|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty)\b(?:\s?(%|k\b|lakhs?\b|lacs?\b|crores?\b|months?\b|weeks?\b|years?\b|hours?\b|minutes?\b|days?\b|pages?\b|documents?\b|times\b))?/gi;
  /** A number the line is really about (not its day): "six months", "₹3 lakh", "90%". */
  function figureIn(text, day) {
    let best = null;
    String(text || "").replace(UNIT_RE, (all, cur, n, unit, at) => {
      const before = String(text)
        .slice(Math.max(0, at - 5), at)
        .toLowerCase();
      if (/day\s*$/.test(before)) return all; // "day 3" is the day, not a figure
      const v = /^\d/.test(n)
        ? parseFloat(n.replace(/,/g, ""))
        : NUMW[n.toLowerCase()];
      if (v == null || !isFinite(v)) return all;
      if (!cur && !unit) return all;
      if (unit && /^days?$/i.test(unit) && (v === day || /-/.test(all)))
        return all;
      if (!best)
        best = {
          value: v,
          prefix: cur ? (/rs/i.test(cur) ? "₹" : cur) : "",
          unit: unit ? unit.toLowerCase() : "",
        };
      return all;
    });
    return best;
  }
  const DOC_RE =
    /\b(passport|bank statements?|statements?|letters?|cover letter|documents?|forms?|certificates?|tickets?|bookings?|insurance|photos?|payslips?|salary slips?|itr|tax returns?|invitation|itinerary|visa)\b/gi;
  const TALK_RE =
    /\b(interview|officer|practi[cs]e|answer|question|ask|asks|say it|out loud|speak)\b/i;
  const PRON_RE = /^(i|you|we|they|he|she|it|that|this|there|here)('\w+)?\b/i;
  /** A list the line names: "passport, bank statements and a cover letter". */
  function listIn(text) {
    let t = String(text || "").replace(
      new RegExp("^\\s*day\\s*#?\\s*" + NUM_RE + "\\b\\s*[:,.\\-–—]?", "i"),
      "",
    );
    const c = t.indexOf(":");
    if (c > 0 && c < t.length - 4) t = t.slice(c + 1);
    /* the sentence with the most commas holds the list ("Prove you'll come back. Job letter, leave approval, ...") */
    const sents = t.split(/(?<=[.!?])\s+/).filter((x) => x.trim());
    if (sents.length > 1)
      t = sents.reduce((a, b) =>
        (b.match(/,/g) || []).length > (a.match(/,/g) || []).length ? b : a,
      );
    const parts = t
      .split(/,|;|\band\b|\bor\b|\bplus\b/i)
      .map((x) =>
        x
          .replace(/^[\s\-–—]*(?:a|an|the|your|my)\s+/i, "")
          .replace(/[.!?"“”]+$/g, "")
          .trim(),
      )
      .filter((x) => x && x.split(/\s+/).length <= 3);
    if (parts.some((x) => PRON_RE.test(x))) return null; // "You file, calm and ready" is a sentence, not a list
    if (
      parts.length &&
      VERB_RE.test(parts[0]) &&
      parts[0].split(/\s+/).length > 1
    )
      parts[0] = parts[0]
        .replace(VERB_RE, "")
        .replace(/^(?:a|an|the|your|my)\s+/i, ""); // "Check your name" -> "name"
    return parts.length >= 3
      ? parts.slice(0, 5).map((x) => x.charAt(0).toUpperCase() + x.slice(1))
      : null;
  }
  function docsIn(text) {
    const seen = new Set(),
      out = [];
    String(text || "").replace(DOC_RE, (w) => {
      const k = w.toLowerCase().replace(/s$/, "");
      if (!seen.has(k)) {
        seen.add(k);
        out.push(w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
      }
      return w;
    });
    return out;
  }

  /** Read the days, headings and graphics of every line once per plan (cached on the plan). */
  function analyse(p) {
    if (p._dp) return p._dp;
    const ai =
      (p.dayplan && Array.isArray(p.dayplan.lines) && p.dayplan.lines) || [];
    const byKey = new Map(),
      order = [];
    p.scenes.forEach((s) => {
      const k =
        s.type === "outro" ? "outro" : s.bi != null ? s.bi : "s" + s.index;
      let L = byKey.get(k);
      if (!L) {
        L = {
          key: k,
          bi: s.bi,
          type: s.type,
          text: "",
          start: s.start,
          end: s.start + s.dur,
          words: [],
          scenes: [],
        };
        byKey.set(k, L);
        order.push(L);
      }
      L.scenes.push(s);
      L.text += (L.text ? " " : "") + s.text;
      L.end = Math.max(L.end, s.start + s.dur);
      (s.ws || []).forEach((w, i) =>
        L.words.push({ w, k: key(w), t: s.start + (s.at ? s.at[i] : 0) }),
      );
    });
    const plan = (L) =>
      L.bi != null && ai[L.bi] && typeof ai[L.bi] === "object"
        ? ai[L.bi]
        : null;
    /* days */
    let maxDay = 0,
      span = spanIn(p.title) || 0;
    order.forEach((L, i) => {
      const c = plan(L);
      const d =
        c && Number.isFinite(+c.day) && c.day !== "" && c.day !== null
          ? Math.round(+c.day)
          : dayIn(L.text);
      L.said = d != null && d >= 0 ? Math.min(d, 99) : null;
      if (L.said != null) maxDay = Math.max(maxDay, L.said);
      if (i < 2 && L.type !== "outro")
        span = Math.max(span, spanIn(L.text) || 0);
    });
    const stepMode = maxDay === 0;
    let total;
    if (stepMode) {
      const steps = order.filter((L) => L.type === "body");
      total = Math.max(2, steps.length);
      let n = 0;
      order.forEach((L) => {
        if (L.type === "body") L.day = ++n;
        else L.day = L.type === "hook" ? 0 : total;
      });
    } else {
      total = clamp(Math.max(maxDay, span), 2, 60);
      let cur = 0;
      order.forEach((L) => {
        if (L.said != null) cur = Math.min(L.said, total);
        else if (L.type === "comment" || L.type === "outro") cur = total;
        L.day = cur;
      });
    }
    /* the line that announces the plan ("Here's the 14-day plan") lists the days that follow */
    order.forEach((L, i) => {
      const sp =
        !stepMode &&
        i > 0 &&
        i < 3 &&
        L.said == null &&
        L.type === "body" &&
        spanIn(L.text);
      L.intro = sp && !plan(L) ? sp : 0;
    });
    /* headings, graphics, items */
    order.forEach((L, i) => {
      const c = plan(L) || {};
      L.prev = i ? order[i - 1].day : L.day;
      L.label = String(c.label || "")
        .trim()
        .toUpperCase()
        .slice(0, 30);
      if (!L.label) {
        if (L.type === "outro") L.label = "FOLLOW FOR MORE";
        else if (L.type === "comment") {
          const m = L.text.match(/comment\s+["“”']?([A-Za-z0-9]+)/i);
          L.label = m ? `COMMENT "${m[1].toUpperCase()}"` : "YOUR NEXT STEP";
        } else if (L.intro) L.label = `THE ${L.intro}-DAY PLAN`;
        else if (i === 0 && !stepMode && span && !order.some((o) => o.intro))
          L.label = `THE ${span}-DAY PLAN`;
        else if (i === 0)
          L.label = headingOf(L.text, 3) || headingOf(p.title, 5) || "THE PLAN";
        else if (i === 0 && p.title)
          L.label = headingOf(p.title, 5) || "THE PLAN";
        else
          L.label =
            labelOf(L.text) ||
            (stepMode ? "STEP " + pad2(L.day) : "DAY " + pad2(L.day));
      }
      const items = Array.isArray(c.items)
        ? c.items
            .map((x) => String(x).trim().slice(0, 22))
            .filter(Boolean)
            .slice(0, 5)
        : [];
      const fig =
        c.value != null && isFinite(+c.value)
          ? {
              value: +c.value,
              prefix: String(c.prefix || "").slice(0, 3),
              unit: String(c.unit || "").slice(0, 12),
            }
          : figureIn(L.text, L.said);
      let kind = KINDS.includes(c.kind) ? c.kind : null;
      const list = listIn(L.text),
        docs = docsIn(L.text);
      if (L.type === "outro") kind = "end";
      else if (!kind) {
        if (L.type === "comment") kind = "cta";
        else if (L.intro) kind = "bars";
        else if (i === 0 && !stepMode && total <= 31) kind = "calendar";
        else if (fig && fig.value > 0 && fig.value <= 1e7) kind = "chart";
        else if (docs.length >= 2) kind = "docs";
        else if (list) kind = "bars";
        else if (TALK_RE.test(L.text)) kind = "talk";
        else kind = "bar";
      }
      L.kind = kind;
      L.fig = fig;
      L.items = items.length
        ? items
        : kind === "docs"
          ? docs.slice(0, 3)
          : kind === "bars"
            ? list || [L.label]
            : [];
      if (L.intro && !items.length)
        L.items = order
          .slice(i + 1)
          .filter((o) => o.said != null && o.type === "body")
          .slice(0, 5)
          .map((o) => topicOf(o.text))
          .filter(Boolean);
      if (kind === "docs" && L.items.length < 2)
        L.items = (L.items.length ? L.items : ["Passport"])
          .concat(["Application"])
          .slice(0, 3);
      if (kind === "bars" && !L.items.length) L.items = [L.label];
      L.keyword =
        (L.text.match(/comment\s+["“”']?([A-Za-z0-9]+)/i) || [])[1] || "";
      L.t0 = L.start + 0.05;
      /* when each item comes in: as its first word is said, or one after another */
      L.at = L.items.map((it, j) => {
        const k0 = key(String(it).split(/\s+/)[0]);
        const hit =
          k0 &&
          L.words.find(
            (w) => w.k === k0 || (k0.length > 3 && w.k.startsWith(k0)),
          );
        if (L.intro) return L.t0 + 0.3 + j * 0.3; // the overview names days that are said later
        return hit ? Math.max(L.t0, hit.t - 0.12) : L.t0 + 0.15 + j * 0.2;
      });
      for (let j = 1; j < L.at.length; j++)
        if (L.at[j] < L.at[j - 1] + 0.12) L.at[j] = L.at[j - 1] + 0.12;
      const figWord =
        fig && L.words.find((w) => /\d/.test(w.w) || NUMW[w.k] === fig.value);
      L.figAt = figWord ? Math.max(L.t0, figWord.t - 0.1) : L.t0 + 0.3;
      /* the words the captions mark in black: the figure, the listed items, the comment word and the plan's length */
      L.hot = new Set();
      if (fig)
        L.words.forEach((w, j) => {
          if (/\d/.test(w.w) || NUMW[w.k] === fig.value) {
            L.hot.add(w.k);
            const nx = L.words[j + 1];
            if (
              nx &&
              fig.unit &&
              nx.k.startsWith(key(fig.unit).replace(/s$/, ""))
            )
              L.hot.add(nx.k);
          }
        });
      if (!L.intro)
        L.items.forEach((it) =>
          String(it)
            .split(/\s+/)
            .forEach((w) => key(w).length > 2 && L.hot.add(key(w))),
        );
      if (L.keyword) L.hot.add(key(L.keyword));
      L.words.forEach(
        (w) =>
          /^(\d+|[a-z]+)-days?$/.test(
            w.w.toLowerCase().replace(/[^a-z0-9-]/g, ""),
          ) && L.hot.add(w.k),
      );
      const kw = L.keyword && L.words.find((w) => w.k === key(L.keyword));
      L.kwAt = kw ? kw.t : L.t0 + 0.6;
    });
    return (p._dp = {
      order,
      total,
      stepMode,
      word: stepMode ? "STEP" : "DAY",
      byKey,
    });
  }
  function lineOf(D, s) {
    return (
      D.byKey.get(
        s.type === "outro" ? "outro" : s.bi != null ? s.bi : "s" + s.index,
      ) || D.order[0]
    );
  }

  /* ---------- drawing kit ---------- */
  let GRID = null;
  function paper(ctx) {
    if (!GRID && typeof document !== "undefined" && document.createElement) {
      try {
        const c = document.createElement("canvas");
        c.width = W;
        c.height = H;
        drawPaper(c.getContext("2d"));
        GRID = c;
      } catch (e) {
        GRID = false;
      }
    }
    if (GRID) ctx.drawImage(GRID, 0, 0);
    else drawPaper(ctx);
  }
  function drawPaper(ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#f3f0e8");
    g.addColorStop(1, "#e4ded2");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (let x = 0; x <= W; x += 16) {
      ctx.fillStyle =
        x % 80 ? "rgba(170,158,135,.16)" : "rgba(150,136,110,.26)";
      ctx.fillRect(x, 0, 1, H);
    }
    for (let y = 0; y <= H; y += 16) {
      ctx.fillStyle =
        y % 80 ? "rgba(170,158,135,.16)" : "rgba(150,136,110,.26)";
      ctx.fillRect(0, y, W, 1);
    }
    const v = ctx.createRadialGradient(
      W / 2,
      H * 0.47,
      200,
      W / 2,
      H * 0.47,
      900,
    );
    v.addColorStop(0, "rgba(255,255,255,0)");
    v.addColorStop(1, "rgba(90,70,40,.16)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
  }
  /** A chunky glossy 3D bar: darker underside for thickness, light gloss band, ruler ticks, soft shadow. */
  function bar3d(ctx, x, y, w, h, color, o = {}) {
    if (w < 6) return;
    const d = o.depth == null ? 11 : o.depth,
      r = Math.min(12, h / 2);
    ctx.save();
    ctx.shadowColor = "rgba(70,45,20,.28)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = shade(color, 0.62);
    rr(ctx, x, y + d, w, h, r);
    ctx.fill();
    ctx.restore();
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, shade(color, 1.2));
    g.addColorStop(1, shade(color, 0.9));
    ctx.fillStyle = g;
    rr(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.save();
    rr(ctx, x, y, w, h, r);
    ctx.clip();
    ctx.fillStyle = "rgba(255,255,255,.22)";
    ctx.fillRect(x, y + h * 0.1, w, h * 0.12);
    if (o.ticks !== false) {
      ctx.fillStyle = shade(color, 0.78);
      for (let tx = x + 20; tx < x + w - 14; tx += 15)
        ctx.fillRect(
          tx,
          y + h - 8 - ((tx - x) % 75 < 15 ? 6 : 0),
          1.5,
          8 + ((tx - x) % 75 < 15 ? 6 : 0),
        );
    }
    ctx.restore();
  }
  /** A vertical 3D column for charts. */
  function col3d(ctx, x, y, w, h, color) {
    if (h < 2) return;
    const d = 9;
    ctx.save();
    ctx.shadowColor = "rgba(70,45,20,.25)";
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = shade(color, 0.66);
    rr(ctx, x + d * 0.6, y - d * 0.6, w, h, 7);
    ctx.fill();
    ctx.restore();
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, shade(color, 1.18));
    g.addColorStop(1, shade(color, 0.92));
    ctx.fillStyle = g;
    rr(ctx, x, y, w, h, 7);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.25)";
    rr(ctx, x + 4, y + 4, w - 8, Math.min(8, h - 6), 4);
    ctx.fill();
  }
  function card(ctx, x, y, w, h, r = 18, fill = CARD) {
    ctx.save();
    ctx.shadowColor = "rgba(60,40,20,.22)";
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = fill;
    rr(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.restore();
  }
  function fitText(ctx, str, size, maxW, weight = "800") {
    let s = size;
    ctx.font = font(s, weight);
    while (s > 12 && ctx.measureText(str).width > maxW) {
      s -= 1;
      ctx.font = font(s, weight);
    }
    return s;
  }
  function tabCard(ctx, x, y, w, h, title, sub, k) {
    if (k <= 0.01) return;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(k, k);
    ctx.translate(-w / 2, -h / 2);
    card(ctx, 0, 0, w, h, 14);
    ctx.fillStyle = INK;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    fitText(ctx, title, sub ? 21 : 23, w - 30, "800");
    ctx.fillText(title, 16, sub ? h * 0.4 : h / 2 + 1);
    if (sub) {
      ctx.font = font(12, "600");
      ctx.fillStyle = SOFT;
      ctx.fillText(sub, 16, h * 0.72);
    }
    ctx.restore();
  }
  function check(ctx, cx, cy, r, k) {
    if (k <= 0.01) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(eob(k, 2.2), eob(k, 2.2));
    ctx.fillStyle = GREEN;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = r * 0.28;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, 0);
    ctx.lineTo(-r * 0.1, r * 0.38);
    ctx.lineTo(r * 0.5, -r * 0.35);
    ctx.stroke();
    ctx.restore();
  }
  function person(ctx, cx, cy, r, color, ring) {
    ctx.save();
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, 6.3);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, 6.3);
    ctx.clip();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.18, r * 0.32, 0, 6.3);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.72, r * 0.62, r * 0.5, 0, 0, 6.3);
    ctx.fill();
    ctx.restore();
  }
  /* odometer digits that roll from one number to the next */
  function rolling(ctx, from, to, k, x, y, size, color, align) {
    const a = pad2(from),
      b = pad2(to);
    ctx.font = font(size, "800");
    const w = ctx.measureText(b).width,
      x0 = align === "right" ? x - w : x;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 - 4, y - size * 0.95, w + 8, size * 1.2);
    ctx.clip();
    ctx.fillStyle = color;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    if (a === b || k >= 1) ctx.fillText(b, x0, y);
    else {
      const e = eio(k);
      ctx.fillText(a, x0, y - size * 1.15 * e);
      ctx.fillText(b, x0, y + size * 1.15 * (1 - e));
    }
    ctx.restore();
    return w;
  }

  /* ---------- the graphic of each line (drawn in a 720 × 470 band from y 220) ---------- */
  const G = {};
  /* calendar: a tile for every day of the plan, filling one after another */
  G.calendar = (ctx, L, t, D) => {
    const n = D.total,
      cols = Math.min(7, n),
      rows = Math.ceil(n / cols),
      tile = Math.min(62, Math.floor(440 / rows) - 10),
      gap = 9,
      cw = cols * tile + (cols - 1) * gap + 44,
      ch = rows * tile + (rows - 1) * gap + 84,
      x = (W - cw) / 2,
      y = 440 - ch / 2,
      k = eoc((t - L.t0) / 0.35);
    ctx.save();
    ctx.globalAlpha *= k;
    ctx.translate(0, (1 - k) * 40);
    card(ctx, x, y, cw, ch, 22);
    ctx.fillStyle = SOFT;
    ctx.font = font(17, "800");
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      D.stepMode
        ? `${n} STEPS`
        : n % 7 === 0 && n <= 28
          ? `${n / 7 === 1 ? "ONE" : ["TWO", "THREE", "FOUR"][n / 7 - 2]} WEEK${n > 7 ? "S" : ""}`
          : `${n} DAYS`,
      W / 2,
      y + 30,
    );
    const step = Math.min(0.07, 1.2 / n);
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / cols),
        c = i % cols,
        tx = x + 22 + c * (tile + gap),
        ty = y + 56 + r * (tile + gap),
        on = t - (L.t0 + 0.35 + i * step),
        pk = on > 0 ? 1 + 0.14 * (1 - eoc(on / 0.15)) : 1;
      ctx.save();
      ctx.translate(tx + tile / 2, ty + tile / 2);
      ctx.scale(pk, pk);
      if (on > 0) {
        ctx.fillStyle = shade(ORANGE, 0.7);
        rr(ctx, -tile / 2, -tile / 2 + 4, tile, tile, 9);
        ctx.fill();
        ctx.fillStyle = ORANGE;
      } else {
        ctx.fillStyle = "#ebe6dc";
      }
      rr(ctx, -tile / 2, -tile / 2, tile, tile, 9);
      ctx.fill();
      ctx.fillStyle = on > 0 ? "#fff" : "#9a9489";
      ctx.font = font(tile * 0.36, "800");
      ctx.fillText(String(i + 1), 0, 1);
      ctx.restore();
    }
    ctx.restore();
  };
  /* bars: one chunky bar per item, sliding in from the left with its tab card */
  G.bars = (ctx, L, t) => {
    const n = L.items.length,
      h = n > 4 ? 52 : 60,
      gap = n > 4 ? 18 : 24,
      y0 = 440 - (n * h + (n - 1) * gap) / 2;
    L.items.forEach((it, i) => {
      const dt = t - L.at[i];
      if (dt < 0) return;
      const k = eoc(dt / 0.42),
        xe = 330 - i * 22 + (i % 2) * 30,
        xr = -40 + (xe + 40) * k,
        y = y0 + i * (h + gap);
      bar3d(ctx, -40, y, xr + 40, h, PAL[i % PAL.length]);
      tabCard(
        ctx,
        xr - 50,
        y - 3,
        250,
        h + 6,
        it,
        null,
        eob((dt - 0.18) / 0.3),
      );
    });
  };
  /* bar: one big bar that grows while the line is said, with the heading on its card and a tick at the end */
  G.bar = (ctx, L, t) => {
    const dt = t - L.t0,
      span = Math.max(0.6, L.end - L.t0 - 0.4),
      grow = eoc(dt / 0.45) * 0.55 + 0.45 * eio(dt / span),
      y = 380,
      h = 96,
      xr = -40 + (W - 120 + 40) * clamp(grow);
    ctx.fillStyle = "rgba(120,100,70,.12)";
    rr(ctx, 40, y + 140, W - 80, 26, 13);
    ctx.fill();
    bar3d(ctx, -40, y, xr + 40, h, L.color || ORANGE);
    tabCard(
      ctx,
      Math.min(xr - 260, W - 330),
      y - 70,
      280,
      64,
      L.label.charAt(0) + L.label.slice(1).toLowerCase(),
      null,
      eob((dt - 0.25) / 0.3),
    );
    const pk = clamp((dt - 0.3) / span);
    ctx.fillStyle = ORANGE;
    rr(ctx, 40, y + 140, (W - 80) * pk, 26, 13);
    ctx.fill();
    check(
      ctx,
      Math.min(W - 70, xr - 30),
      y + h / 2,
      24,
      (t - (L.end - 0.55)) / 0.25,
    );
  };
  /* chart: six columns climbing with a counter for the figure the line says */
  G.chart = (ctx, L, t) => {
    const f = L.fig || { value: 0, unit: "", prefix: "" },
      k = eoc((t - L.t0) / 0.3),
      x = 90,
      y = 250,
      w = 540,
      h = 380;
    ctx.save();
    ctx.globalAlpha *= k;
    ctx.translate(0, (1 - k) * 30);
    card(ctx, x, y, w, h, 22);
    ctx.fillStyle = SOFT;
    ctx.font = font(15, "800");
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(L.label.slice(0, 22), x + 24, y + 38);
    const n = f.unit.startsWith("month")
        ? Math.min(12, Math.max(3, Math.round(f.value)))
        : 6,
      cw = (w - 60) / n - 12,
      base = y + h - 46;
    for (let i = 0; i < n; i++) {
      const dt = t - (L.figAt + i * 0.09),
        hh = (120 + ((i * 37) % 70) + i * 14) * eob(dt / 0.4, 1.2);
      col3d(
        ctx,
        x + 30 + i * (cw + 12),
        base - Math.max(0, hh),
        cw,
        Math.max(0, hh),
        ORANGE,
      );
    }
    const ck = clamp((t - L.figAt) / 0.9),
      v = f.value * eoc(ck),
      shown =
        f.value >= 100
          ? Math.round(v).toLocaleString("en-IN")
          : f.value % 1
            ? v.toFixed(1)
            : String(Math.round(v));
    ctx.textAlign = "right";
    ctx.fillStyle = ORANGE;
    ctx.font = font(46, "900");
    const unit = f.unit ? " " + f.unit : "";
    ctx.font = font(18, "800");
    const uw = ctx.measureText(unit).width;
    ctx.fillText(unit, x + w - 24, y + 46);
    ctx.font = font(46, "900");
    ctx.fillText((f.prefix || "") + shown, x + w - 24 - uw, y + 50);
    ctx.restore();
  };
  /* docs: document cards that land one after another, the last one gets a green tick */
  G.docs = (ctx, L, t) => {
    const n = L.items.length,
      cw = 190,
      chh = 250;
    L.items.forEach((it, i) => {
      const dt = t - L.at[i];
      if (dt < 0) return;
      const k = eob(dt / 0.4, 1.5),
        cx = W / 2 + (i - (n - 1) / 2) * 172,
        cy = 440 + (i % 2) * 18,
        rot = (i - (n - 1) / 2) * 0.07;
      ctx.save();
      ctx.translate(cx, cy + (1 - clamp(k)) * 120);
      ctx.rotate(rot);
      ctx.scale(Math.max(0.01, k), Math.max(0.01, k));
      card(ctx, -cw / 2, -chh / 2, cw, chh, 14);
      ctx.fillStyle = i % 2 ? "#1f2d5c" : "#17224a";
      rr(ctx, -cw / 2, -chh / 2, cw, 46, 14);
      ctx.fill();
      ctx.fillRect(-cw / 2, -chh / 2 + 30, cw, 16);
      ctx.fillStyle = "#fff";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      fitText(ctx, it, 18, cw - 28, "800");
      ctx.fillText(it, -cw / 2 + 14, -chh / 2 + 23);
      for (let r = 0; r < 4; r++) {
        ctx.fillStyle = r === 0 ? "#dcebdc" : "#ece7de";
        rr(
          ctx,
          -cw / 2 + 14,
          -chh / 2 + 62 + r * 44,
          cw - 28 - (r % 2) * 40,
          30,
          8,
        );
        ctx.fill();
      }
      ctx.restore();
    });
    const last = L.at[n - 1] || L.t0;
    check(
      ctx,
      W / 2 + ((n - 1) / 2) * 172 + 70,
      440 - 110,
      22,
      (t - last - 0.5) / 0.25,
    );
  };
  /* talk: you and the officer, a microphone and a voice wave that moves while the line is said */
  G.talk = (ctx, L, t) => {
    const k1 = eob((t - L.t0) / 0.35),
      k2 = eob((t - L.t0 - 0.2) / 0.35),
      k3 = eob((t - L.t0 - 0.4) / 0.35);
    const pill = (txt, x, y, bg) => {
      ctx.font = font(15, "800");
      const w = ctx.measureText(txt).width + 26;
      ctx.fillStyle = bg;
      rr(ctx, x - w / 2, y - 15, w, 30, 15);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(txt, x, y + 1);
    };
    [
      [160, k1, "#5b5e68", "#e3e1dc", "OFFICER", INK],
      [560, k3, ORANGE, "#f6d9c8", "YOU", ORANGE],
    ].forEach(([x, k, c, ring, lab, pc]) => {
      if (k <= 0.01) return;
      ctx.save();
      ctx.translate(x, 330);
      ctx.scale(k, k);
      person(ctx, 0, 0, 62, c, ring);
      pill(lab, 0, 84, pc);
      ctx.restore();
    });
    if (k2 > 0.01) {
      ctx.save();
      ctx.translate(W / 2, 320);
      ctx.scale(k2, k2);
      ctx.fillStyle = INK;
      rr(ctx, -20, -54, 40, 72, 20);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, -4, 34, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.fillRect(-3, 30, 6, 22);
      ctx.fillRect(-22, 50, 44, 6);
      ctx.restore();
    }
    const talking = L.words.some((w) => t >= w.t && t < w.t + 0.35);
    for (let i = 0; i < 11; i++) {
      const a = talking
          ? 0.35 + 0.65 * Math.abs(Math.sin(t * 9 + i * 1.7))
          : 0.2,
        hh = 46 * a * clamp((t - L.t0 - 0.3) / 0.3);
      ctx.fillStyle = ORANGE;
      rr(ctx, W / 2 - 150 + i * 28, 460 - hh / 2, 10, Math.max(4, hh), 5);
      ctx.fill();
    }
    const qk = (t - L.t0 - 0.7) / 0.3;
    if (qk > 0) {
      bar3d(ctx, -40, 540, 40 + 300 * eoc(qk), 58, ORANGE);
      tabCard(
        ctx,
        280,
        537,
        250,
        64,
        L.label.charAt(0) + L.label.slice(1).toLowerCase(),
        null,
        eob(qk - 0.4),
      );
      check(ctx, 560, 569, 20, (t - L.end + 0.5) / 0.25);
    }
  };
  /* cta: a brand card with the offer and the comment keyword */
  G.cta = (ctx, L, t, D, api) => {
    const k = eob((t - L.t0) / 0.4, 1.4),
      x = 90,
      y = 250,
      w = 540,
      h = 380;
    if (k <= 0.01) return;
    ctx.save();
    ctx.translate(W / 2, y + h / 2);
    ctx.scale(k, k);
    ctx.translate(-W / 2, -(y + h / 2));
    card(ctx, x, y, w, h, 24);
    ctx.fillStyle = ORANGE;
    ctx.beginPath();
    ctx.arc(x + 46, y + 48, 20, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = font(20, "900");
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      (api.handle || "V").replace(/^@/, "").charAt(0).toUpperCase(),
      x + 46,
      y + 49,
    );
    ctx.fillStyle = INK;
    ctx.textAlign = "left";
    ctx.font = font(22, "800");
    ctx.fillText(
      "@" + String(api.handle || "yourbrand").replace(/^@/, ""),
      x + 78,
      y + 49,
    );
    const offer =
        L.items[0] ||
        (D.stepMode ? `Your ${D.total}-step plan` : `Your ${D.total}-day plan`),
      ok = eoc((t - L.t0 - 0.3) / 0.4);
    bar3d(ctx, x + 40, y + 110, (w - 80) * ok, 76, ORANGE, { ticks: false });
    if (ok > 0.6) {
      ctx.fillStyle = "#fff";
      fitText(ctx, offer, 26, w - 140, "900");
      ctx.fillText(offer, x + 64, y + 150);
    }
    const kk = eob((t - L.kwAt + 0.1) / 0.35, 2);
    if (kk > 0.01 && L.keyword) {
      ctx.save();
      ctx.translate(W / 2, y + 280);
      ctx.scale(kk, kk);
      const txt = "Comment " + L.keyword.toUpperCase();
      ctx.font = font(30, "900");
      const tw = ctx.measureText(txt).width + 56;
      ctx.fillStyle = shade(INK, 1);
      rr(ctx, -tw / 2, -32, tw, 64, 32);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.fillText(txt, 0, 2);
      ctx.restore();
    } else if (!L.keyword)
      check(ctx, W / 2, y + 285, 30, (t - L.t0 - 0.8) / 0.3);
  };
  /* end: the handle on a card, the plan done */
  G.end = (ctx, L, t, D, api) => {
    const k = eob((t - L.t0) / 0.4, 1.6);
    if (k <= 0.01) return;
    ctx.save();
    ctx.translate(W / 2, 440);
    ctx.scale(k, k);
    card(ctx, -230, -80, 460, 160, 80);
    ctx.fillStyle = ORANGE;
    ctx.beginPath();
    ctx.arc(-150, 0, 52, 0, 6.3);
    ctx.fill();
    check(ctx, -150, 0, 30, (t - L.t0 - 0.3) / 0.3);
    ctx.fillStyle = INK;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const h = "@" + String(api.handle || "yourbrand").replace(/^@/, "");
    fitText(ctx, h, 34, 250, "900");
    ctx.fillText(h, -80, 2);
    ctx.restore();
  };

  /* ---------- header, tracker, numeral, captions ---------- */
  function header(ctx, L, t, D) {
    ctx.fillStyle = INK;
    ctx.fillRect(X0, 168, X1 - X0, 4);
    const k = eoc((t - L.start) / 0.25);
    ctx.save();
    ctx.globalAlpha *= k;
    ctx.fillStyle = INK;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    fitText(ctx, L.label, 22, 380, "800");
    ctx.fillText(L.label, X0, 205 + (1 - k) * 12);
    ctx.restore();
    const rk = (t - L.start - 0.02) / 0.32,
      w = rolling(ctx, L.prev, L.day, rk, X1, 205, 22, INK, "right");
    ctx.font = font(22, "800");
    ctx.fillStyle = INK;
    ctx.textAlign = "right";
    ctx.fillText(D.word, X1 - w - 8, 205);
  }
  function tracker(ctx, t, D, handle) {
    let dpos = 0;
    D.order.forEach((L) => {
      if (t >= L.start) dpos = lerp(L.prev, L.day, eio((t - L.start) / 0.5));
    });
    const n = D.total,
      ax = X0 + 14,
      bx = X1 - 14,
      xOf = (d) => lerp(ax, bx, (d - 1) / Math.max(1, n - 1)),
      y = TRACK_Y,
      fx = dpos >= 1 ? xOf(Math.min(dpos, n)) : X0 + 4;
    ctx.fillStyle = "#cdc6b8";
    ctx.fillRect(X0, y - 2, X1 - X0, 4);
    ctx.fillStyle = INK;
    ctx.fillRect(X0, y - 3, fx - X0, 6);
    if (dpos > 1) {
      ctx.fillStyle = ORANGE;
      ctx.fillRect(ax, y - 3, fx - ax, 6);
    }
    const every = n <= 8 ? 1 : n <= 16 ? 2 : Math.ceil(n / 7);
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    for (let d = 1; d <= n; d += every) {
      ctx.fillStyle = Math.abs(dpos - d) < 0.6 ? INK : MUTED;
      ctx.font = font(15, "800");
      ctx.fillText((D.stepMode ? "S" : "D") + d, xOf(d), y + 30);
    }
    const days = new Set(
      D.order.map((L) => L.day).filter((d) => d >= 1 && d < n),
    );
    days.forEach((d) => {
      const pk = clamp((dpos - d + 0.05) / 0.4);
      if (pk <= 0) return;
      const x = xOf(d),
        e = eob(pk, 2),
        top = y - 34 * e;
      ctx.fillStyle = INK;
      ctx.fillRect(x - 1, top, 2, y - top);
      ctx.fillStyle = ORANGE;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + 20 * e, top + 6 * e);
      ctx.lineTo(x, top + 12 * e);
      ctx.closePath();
      ctx.fill();
    });
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.35)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = "#1c1c20";
    ctx.beginPath();
    ctx.arc(fx, y, 14, 0, 6.3);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#6e6e76";
    ctx.beginPath();
    ctx.arc(fx - 4, y - 4, 5, 0, 6.3);
    ctx.fill();
    ctx.font = font(15, "600");
    ctx.fillStyle = "#85806f";
    ctx.textAlign = "left";
    ctx.fillText(
      "@" + String(handle || "yourbrand").replace(/^@/, ""),
      X0,
      y + 54,
    );
    ctx.textAlign = "right";
    const r = Math.round(dpos);
    ctx.fillText(
      dpos >= 0.5
        ? `${D.stepMode ? "Step" : "Day"} ${Math.min(r, n)} of ${n}`
        : "Your plan",
      X1,
      y + 54,
    );
  }
  function numeral(ctx, t, D) {
    let cur = null,
      prev = null;
    D.order.forEach((L) => {
      if (t >= L.start) {
        prev = cur;
        cur = L;
      }
    });
    if (!cur) cur = D.order[0];
    const show = (L) => pad2(L.day > 0 ? L.day : D.total);
    const draw = (txt, a, dy) => {
      if (a <= 0.01) return;
      ctx.save();
      ctx.globalAlpha *= a;
      ctx.font = font(760, "900");
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "rgba(120,100,70,.10)";
      ctx.fillText(txt, -26, H + 70 + dy + 6);
      ctx.fillStyle = "rgba(255,255,255,.42)";
      ctx.fillText(txt, -32, H + 70 + dy - 3);
      ctx.fillStyle = "rgba(236,231,220,.55)";
      ctx.fillText(txt, -30, H + 70 + dy);
      ctx.restore();
    };
    const k = eoc((t - cur.start) / 0.5),
      a = show(cur),
      b = prev ? show(prev) : a;
    if (a === b || k >= 1) draw(a, 1, 0);
    else {
      draw(b, 1 - k, -60 * k);
      draw(a, k, 80 * (1 - k));
    }
  }
  /** Captions: big black words, left-aligned, the key words in a black box; each word pops in as it is said. */
  function captions(ctx, s, t, api, L) {
    if (!s.ws || !s.ws.length) return;
    const st = t - s.start,
      chars = s.ws.reduce((a, w) => a + w.length + 1, 0),
      maxW = X1 - X0;
    const hot = (w) =>
      (s.emph && api.wordKey && s.emph.has(api.wordKey(w))) ||
      (!(s.emph && s.emph.size) && L && L.hot && L.hot.has(key(w))) ||
      /^[$€£₹]?\d[\d,.]*[kKmM%]?[.,!?]?$|^[A-Z]{3,}[.,!?]?$/.test(w) ||
      (s.type === "outro" && /^@/.test(w));
    let size = chars <= 14 ? 74 : chars <= 26 ? 64 : 56,
      lines,
      sp;
    for (;;) {
      ctx.font = font(size, "900");
      sp = ctx.measureText(" ").width;
      lines = [];
      let cur = [],
        cw = 0;
      s.ws.forEach((w, i) => {
        const ww = ctx.measureText(w).width,
          room = ww + (hot(w) ? size * 0.22 : 0);
        if (cur.length && cw + sp + room > maxW) {
          lines.push(cur);
          cur = [];
          cw = 0;
        }
        cw += (cur.length ? sp : 0) + room;
        cur.push({ i, w, ww });
      });
      if (cur.length) lines.push(cur);
      if (lines.length <= 3 || size <= 40) break;
      size -= 6;
    }
    const lh = size * 1.04,
      y0 = Math.min(
        TRACK_Y - 70 - (lines.length - 1) * lh,
        lines.length === 1 ? 800 : 785 - (lines.length - 2) * lh * 0.3,
      ),
      fade = clamp((s.dur - st) / 0.08);
    ctx.save();
    ctx.globalAlpha *= fade;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    lines.forEach((ln, li) => {
      let x = X0;
      const y = y0 + li * lh;
      ln.forEach(({ i, w, ww }) => {
        const h = hot(w);
        if (h && x > X0) x += size * 0.1;
        const dt = st - (s.at ? s.at[i] : 0);
        if (dt >= 0) {
          const sc = 1 + 0.3 * (1 - eob(dt / 0.16, 2.4)),
            a = clamp(dt / 0.05),
            yo = 12 * (1 - eoc(dt / 0.16)),
            cx = x + ww / 2,
            cy = y - size * 0.34;
          ctx.save();
          ctx.globalAlpha *= a;
          ctx.translate(cx, cy + yo);
          ctx.scale(sc, sc);
          ctx.translate(-cx, -cy);
          ctx.font = font(size, "900");
          if (h) {
            const mk = eoc(dt / 0.14),
              mw = (ww + size * 0.24) * mk;
            if (mw > 4) {
              ctx.fillStyle = INK;
              rr(
                ctx,
                x - size * 0.12,
                y - size * 0.84,
                mw,
                size * 1.0,
                size * 0.14,
              );
              ctx.fill();
            }
            ctx.fillStyle = "#fff";
          } else ctx.fillStyle = INK;
          ctx.fillText(w, x, y);
          ctx.restore();
        }
        x += ww + sp + (h ? size * 0.12 : 0);
      });
    });
    ctx.restore();
  }

  /** One frame of the Day plan style. `api` = { wordKey, handle } from video.js. */
  function draw(ctx, p, tt, api = {}) {
    const t = clamp(tt, 0, p.duration - 0.001),
      D = analyse(p),
      s =
        p.scenes.find((sc) => t >= sc.start && t < sc.start + sc.dur) ||
        p.scenes[p.scenes.length - 1],
      L = lineOf(D, s),
      li = D.order.indexOf(L),
      prev = li > 0 ? D.order[li - 1] : null;
    api = Object.assign({ handle: p.handle }, api);
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    paper(ctx);
    numeral(ctx, t, D);
    /* the old line's graphic slides away while the new one comes in */
    const out = prev ? clamp((t - L.start) / 0.25) : 1;
    if (prev && out < 1 && G[prev.kind]) {
      ctx.save();
      ctx.globalAlpha *= 1 - out;
      ctx.translate(-80 * eoc(out), 0);
      try {
        G[prev.kind](ctx, prev, Math.min(t, prev.end), D, api);
      } catch (e) {
        /* a bad frame must not stop the video */
      }
      ctx.restore();
    }
    if (G[L.kind]) {
      const z = 1 + 0.025 * clamp((t - L.start) / Math.max(1, L.end - L.start));
      ctx.save();
      ctx.translate(W / 2, 440);
      ctx.scale(z, z);
      ctx.translate(-W / 2, -440);
      try {
        G[L.kind](ctx, L, t, D, api);
      } catch (e) {
        if (!draw.warned) console.error("Day plan graphic failed:", e);
        draw.warned = true;
      }
      ctx.restore();
    }
    header(ctx, L, t, D);
    tracker(ctx, t, D, api.handle);
    captions(ctx, s, t, api, L);
    ctx.restore();
  }

  /** The motion sounds: a whoosh between lines, a click as the day counter rolls, a pop for every flag, and the
   * entrance sounds of each graphic, on the moment it moves. Same cue kinds as scheduleCues() in video.js. */
  function cues(p, vol = 1) {
    const D = analyse(p),
      out = [],
      g = (x) => x * vol,
      push = (c) => out.push(Object.assign(c, { g: g(c.g) }));
    D.order.forEach((L, i) => {
      if (i > 0) push({ t: L.start, kind: "whoosh", g: 0.06 });
      if (L.day !== L.prev) {
        push({ t: L.start + 0.04, kind: "click", f: 900, g: 0.1 });
        push({ t: L.start + 0.16, kind: "click", f: 1100, g: 0.08 });
        if (L.day >= 1 && L.day < D.total)
          push({ t: L.start + 0.42, kind: "pop", f: 420, g: 0.16 });
      }
      if (L.kind === "calendar") {
        const step = Math.min(0.07, 1.2 / D.total);
        for (let j = 0; j < D.total; j += Math.max(1, Math.round(D.total / 14)))
          push({
            t: L.t0 + 0.35 + j * step,
            kind: "click",
            f: 480 * Math.pow(1.05, j),
            g: 0.09,
          });
      } else if (L.kind === "bars") {
        L.at.forEach((a, j) => {
          push({ t: a, kind: "swish", g: 0.04 });
          push({ t: a + 0.2, kind: "pop", f: 360 + j * 60, g: 0.15 });
        });
      } else if (L.kind === "bar") {
        push({ t: L.t0, kind: "swish", g: 0.05 });
        push({ t: L.t0 + 0.3, kind: "pop", f: 380, g: 0.16 });
        push({ t: L.end - 0.5, kind: "sparkle", g: 0.08 });
      } else if (L.kind === "chart") {
        for (let j = 0; j < 8; j++)
          push({
            t: L.figAt + j * 0.11,
            kind: "click",
            f: 520 * Math.pow(1.09, j),
            g: 0.1,
          });
        push({ t: L.figAt + 0.95, kind: "hit", g: 0.2 });
      } else if (L.kind === "docs") {
        L.at.forEach((a, j) =>
          push({ t: a + 0.1, kind: "pop", f: 330 + j * 70, g: 0.17 }),
        );
        push({
          t: (L.at[L.at.length - 1] || L.t0) + 0.5,
          kind: "sparkle",
          g: 0.1,
        });
      } else if (L.kind === "talk") {
        push({ t: L.t0 + 0.05, kind: "pop", f: 340, g: 0.15 });
        push({ t: L.t0 + 0.45, kind: "pop", f: 460, g: 0.15 });
        push({ t: L.end - 0.5, kind: "sparkle", g: 0.08 });
      } else if (L.kind === "cta") {
        push({ t: L.t0 + 0.05, kind: "pop", f: 360, g: 0.18 });
        push({ t: L.t0 + 0.35, kind: "swish", g: 0.05 });
        push({ t: L.kwAt, kind: "ching", g: 0.12 });
      } else if (L.kind === "end")
        push({ t: L.t0 + 0.1, kind: "hit", g: 0.24 });
    });
    return out
      .filter((c) => c.t >= 0 && c.t < p.duration)
      .sort((a, b) => a.t - b.t);
  }

  /** Music that dips under the voice: reads how loud the voice is every 20 ms and moves `param` (a gain) between
   * `hi` (no one speaking) and `lo` (voice), quick down, slow back up. `at` = the context time the voice starts,
   * `offset` = how far into the voice that is (for a preview started part-way). */
  function duckPoints(buf, o = {}) {
    const lo = o.lo == null ? 0.3 : o.lo,
      hi = o.hi == null ? 1 : o.hi,
      offset = o.offset || 0,
      sr = buf.sampleRate,
      win = Math.max(1, Math.floor(sr * 0.02)),
      ch = [];
    for (let c = 0; c < Math.min(2, buf.numberOfChannels); c++)
      ch.push(buf.getChannelData(c));
    const n = Math.floor(buf.length / win),
      rms = new Float32Array(n);
    let peak = 0;
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = i * win; j < (i + 1) * win; j++) {
        let v = 0;
        for (const d of ch) v += d[j];
        v /= ch.length;
        sum += v * v;
      }
      rms[i] = Math.sqrt(sum / win);
      peak = Math.max(peak, rms[i]);
    }
    const thr = Math.max(0.004, peak * 0.08),
      hold = Math.round(0.35 / 0.02),
      pts = [];
    let last = null,
      quiet = hold;
    for (let i = 0; i < n; i++) {
      quiet = rms[i] > thr ? 0 : quiet + 1;
      const v = quiet < hold ? lo : hi,
        time = i * 0.02 - offset;
      if (v !== last) {
        if (time >= 0 || last === null) pts.push({ t: Math.max(0, time), v });
        else pts[0] = { t: 0, v };
        last = v;
      }
    }
    if (!pts.length) pts.push({ t: 0, v: hi });
    if (pts[pts.length - 1].v !== hi)
      pts.push({ t: Math.max(0, n * 0.02 - offset) + 0.05, v: hi });
    return pts;
  }
  function duck(param, buf, o = {}) {
    const at = o.at || 0,
      pts = duckPoints(buf, o);
    let cur = at;
    param.setValueAtTime(pts[0].v, at);
    for (let i = 1; i < pts.length; i++) {
      const down = pts[i].v < pts[i - 1].v,
        t1 = at + pts[i].t,
        start = Math.max(cur, t1 - (down ? 0.03 : 0)),
        end = Math.max(start + 0.01, t1 + (down ? 0.03 : 0.35));
      param.setValueAtTime(pts[i - 1].v, start);
      param.linearRampToValueAtTime(pts[i].v, end);
      cur = end;
    }
    return pts;
  }

  /** Which script a Claude day plan was made for: any changed line needs a new one. */
  const keyOf = (sc) =>
    "dayplan|" +
    (sc.blocks || []).map((b) => String(b.text || "").trim()).join("|");

  const api = {
    draw,
    cues,
    analyse,
    duck,
    duckPoints,
    keyOf,
    dayIn,
    spanIn,
    headingOf,
    figureIn,
    listIn,
    docsIn,
    topicOf,
    labelOf,
    KINDS,
  };
  if (typeof window !== "undefined") window.DayPlan = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
