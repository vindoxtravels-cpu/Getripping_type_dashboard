/* VVISA Studio video engine.
 * One canvas renderer draws every frame, so the live preview and the recorded file always match.
 * record() captures the canvas (and an optional voice-over + synthesized beat) with MediaRecorder.
 */
(() => {
  "use strict";
  const W = 720,
    H = 1280;
  const FONT = 'Inter, "SF Pro Display", "Helvetica Neue", Arial, sans-serif';

  /* name, background, text, accent, second accent, motion style */
  const T = (name, bg, fg, ac, ac2, style, extra) =>
    Object.assign({ name, bg, fg, ac, ac2, style }, extra || {});
  /* Templates add a "look" (drawn decoration) and optionally a typeface. To add a template: append a T(...) line and,
   * if it needs its own decoration, a case in drawLook(). */
  const SERIF = 'Georgia, "Times New Roman", serif';
  const MONO = '"SF Mono", Menlo, Consolas, monospace';
  const THEMES = [
    T("Minimal", "#f6f6f3", "#161616", "#e4572e", "#161616", "dots", {
      look: "minimal",
    }),
    /* deep purple with light rays; with Alternate on, every other scene turns light, like an explainer reel */
    T("Explainer", "#3b1f8f", "#f2f8e0", "#ff5a7e", "#c6ff5a", "rays"),
    T("Stick Humour", "#1b1f3a", "#ffd93b", "#ff5a5f", "#22d3ee", "dots", {
      face: ["900", FONT],
    }),
    T("Glass", "#0f0c29", "#ffffff", "#8b5cf6", "#22d3ee", "orbs", {
      look: "glass",
    }),
    T("Terminal", "#010409", "#c9d1d9", "#3fb950", "#58a6ff", "grid", {
      look: "term",
      face: ["700", MONO],
    }),
    T("Sticky Notes", "#f4efe6", "#2b2b2b", "#e8590c", "#ff9aa2", "dots", {
      look: "notes",
      face: ["800", '"Bradley Hand", "Comic Sans MS", "Segoe Print", cursive'],
    }),
    T("Aurora", "#0b0b1a", "#ffffff", "#8b5cf6", "#22d3ee", "orbs"),
    T("Software / SaaS", "#0b1020", "#ffffff", "#3b5bff", "#22d3ee", "grid"),
    T("Neon", "#07000f", "#ffffff", "#ff2bd6", "#22d3ee", "scan", {
      look: "neon",
    }),
    T("Sci-fi HUD", "#020b12", "#bff7ff", "#00b8d4", "#7cffcb", "grid", {
      look: "hud",
      face: ["700", MONO],
    }),
    T("Comic book", "#fff3c4", "#111111", "#e5372b", "#2563eb", "dots", {
      look: "comic",
      face: ["900", FONT],
    }),
    T("Blueprint", "#0b3b8c", "#ffffff", "#4aa8ff", "#ffffff", "grid"),
    T("Retro 80s", "#1a0633", "#ffffff", "#ff7a00", "#ff2bd6", "rays"),
    T("Chalkboard", "#1f2b24", "#f1f1e6", "#c9a400", "#9be3b6", "dots"),
    T("Whiteboard", "#fafafa", "#1b1b1b", "#2563eb", "#e11d48", "waves"),
    T("Pixel art", "#14141f", "#ffffff", "#22c55e", "#f59e0b", "confetti"),
    T("Claymation", "#f3d9c4", "#3b2416", "#c2410c", "#2563eb", "orbs"),
    T("Paper cutouts", "#efe6d6", "#2a2118", "#c0392b", "#0f766e", "confetti"),
    T(
      "Markers and pencils",
      "#fffdf6",
      "#222222",
      "#ea580c",
      "#2563eb",
      "waves",
    ),
    T("Editorial", "#f4f1ea", "#111111", "#b91c1c", "#111111", "dots"),
    T("Glossy 3D", "#0d1b2a", "#ffffff", "#0ea5e9", "#a78bfa", "orbs"),
    T("Cinematic 3D", "#050505", "#f5f5f5", "#d97706", "#ef4444", "rays"),
    T("Luxury", "#0c0a08", "#f3e7c9", "#c9a227", "#f3e7c9", "rays", {
      look: "luxury",
      face: ["italic 600", SERIF],
    }),
    T("Brutalist", "#ffffff", "#000000", "#ffe500", "#2b4bff", "scan", {
      look: "brutal",
      face: ["900", FONT],
    }),
    T("Collage", "#d8b98f", "#1e1e1e", "#f5c518", "#e11d48", "confetti", {
      look: "collage",
      face: ["800", SERIF],
    }),
    T("Watercolour", "#f6f1fb", "#2d2340", "#8b5cf6", "#f472b6", "orbs", {
      look: "wash",
      face: ["italic 500", SERIF],
    }),
    T("Newsroom", "#0f172a", "#ffffff", "#dc2626", "#f8fafc", "scan", {
      look: "news",
      face: ["900", FONT],
    }),
    T("Vaporwave", "#2b0f3a", "#ffffff", "#14b8a6", "#f472b6", "waves", {
      look: "vapor",
      face: ["700", FONT],
    }),
    T("Hand-drawn", "#fbfaf5", "#222222", "#0284c7", "#f59e0b", "dots"),
    T("Cartoon", "#ffe8f0", "#1a1a1a", "#e11d48", "#2563eb", "confetti"),
    T("UI", "#f8fafc", "#0f172a", "#6366f1", "#ec4899", "grid"),
    /* a day-by-day plan on cream grid paper: 3D bars, rolling DAY counter, D1…Dn tracker (drawn by dayplan.js) */
    T("Day plan", "#efeae0", "#18181a", "#e0622c", "#26262b", "grid", {
      dayplan: true,
      face: ["900", FONT],
    }),
  ];
  const themeByName = (n) => THEMES.find((t) => t.name === n) || null;

  /* What kind of video you are making. Each format narrows the template list. */
  const FORMATS = [
    { id: "all", name: "All styles", hint: "Every template", themes: null },
    {
      id: "faceless",
      name: "Faceless",
      hint: "Text and motion only, no presenter",
      themes: [
        "Day plan",
        "Glass",
        "Terminal",
        "Minimal",
        "Aurora",
        "Software / SaaS",
        "Neon",
        "Glossy 3D",
        "Cinematic 3D",
        "Sci-fi HUD",
        "Luxury",
        "UI",
        "Editorial",
      ],
    },
    {
      id: "humour",
      name: "Cartoon humour",
      hint: "Your cartoon clips (beach, metro, street…) with captions and graphics",
      themes: ["Stick Humour", "Comic book", "Cartoon", "Pixel art"],
      clips: true,
    },
    {
      id: "motion",
      name: "Motion graphics",
      hint: "A finished animated illustration for every line, in the look of each template",
      themes: [
        "UI",
        "Claymation",
        "Paper cutouts",
        "Markers and pencils",
        "Chalkboard",
        "Comic book",
        "Pixel art",
        "Retro 80s",
        "Software / SaaS",
        "Aurora",
        "Minimal",
        "Glass",
        "Blueprint",
        "Luxury",
      ],
    },
    {
      id: "comic",
      name: "Comic & cartoon",
      hint: "Bold, drawn and playful",
      themes: [
        "Comic book",
        "Cartoon",
        "Hand-drawn",
        "Markers and pencils",
        "Pixel art",
        "Claymation",
      ],
    },
    {
      id: "explainer",
      name: "Explainer",
      hint: "Teach one idea step by step",
      themes: [
        "Day plan",
        "Explainer",
        "Terminal",
        "Sticky Notes",
        "Whiteboard",
        "Blueprint",
        "Chalkboard",
        "Markers and pencils",
        "UI",
        "Software / SaaS",
        "Minimal",
      ],
    },
    {
      id: "cinematic",
      name: "Cinematic",
      hint: "Moody, premium, slow reveals",
      themes: [
        "Glass",
        "Cinematic 3D",
        "Luxury",
        "Glossy 3D",
        "Aurora",
        "Minimal",
      ],
    },
    {
      id: "news",
      name: "News & editorial",
      hint: "Headlines, tickers, hard type",
      themes: ["Newsroom", "Editorial", "Brutalist", "Minimal", "Blueprint"],
    },
    {
      id: "craft",
      name: "Collage & craft",
      hint: "Paper, paint and tape",
      themes: [
        "Sticky Notes",
        "Collage",
        "Paper cutouts",
        "Watercolour",
        "Claymation",
        "Hand-drawn",
        "Chalkboard",
      ],
    },
    {
      id: "retro",
      name: "Retro & neon",
      hint: "Arcade, synth and sci-fi",
      themes: ["Neon", "Retro 80s", "Vaporwave", "Sci-fi HUD", "Pixel art"],
    },
  ];
  const formatById = (id) => FORMATS.find((f) => f.id === id) || FORMATS[0];
  const themesFor = (id) => {
    const f = formatById(id);
    return f.themes
      ? f.themes.map(themeByName).filter(Boolean)
      : THEMES.slice();
  };

  /* ---------- effects ---------- */
  const DEFAULT_FX = {
    caption: "pop",
    transition: "ring",
    camera: "push",
    particles: "sparkles",
    glow: true,
    grain: false,
    chroma: false,
    motifs: true,
    vignette: false,
    scanlines: false,
    leak: false,
    bars: false,
    shine: false,
    crt: false,
    vhs: false,
    scratch: false,
    look: "none",
    orbit: "none",
    speed: 1,
    layout: "center",
    mark: "pill",
    annot: "none",
    graphic: "none",
    labels: true,
    progress: true,
    gshuffle: 0,
    mood: "auto",
    sfx: false,
    gfxsfx: 0,
    alternate: false,
    clipfit: "crop",
    outline: false,
    clips: true,
  };
  /* a whole-picture look (print or screen style), one at a time */
  const LOOKS = [
    "none",
    "dither",
    "halftone",
    "riso",
    "pixel",
    "thermal",
    "duotone",
    "xray",
  ];
  const ORBITS = ["none", "flags", "icons", "dots"];
  const FX_OPTIONS = {
    clipfit: ["crop", "full"],
    layout: ["center", "top", "bottom"],
    mark: ["pill", "underline", "circle", "strike", "stamp", "tag"],
    annot: ["none", "reticle", "radar", "marks"],
    graphic: ["none", "auto", "scene", "designed"],
    mood: ["auto", "tech", "lofi", "chip", "synth", "funk", "cine"],
    orbit: ORBITS,
    look: LOOKS,
    caption: [
      "pop",
      "type",
      "slide",
      "bounce",
      "glitch",
      "wave",
      "blur",
      "flip",
      "rise",
      "spring",
      "scramble",
      "stamp",
      "slice",
    ],
    transition: [
      "ring",
      "zoom",
      "slide",
      "flash",
      "glitch",
      "wipe",
      "spin",
      "blinds",
      "iris",
      "whip",
      "burn",
      "pixels",
      "morph",
    ],
    camera: [
      "push",
      "drift",
      "shake",
      "still",
      "zoomout",
      "orbit",
      "pulse",
      "handheld",
      "dutch",
      "breathe",
      "punch",
    ],
    particles: [
      "none",
      "sparkles",
      "confetti",
      "bokeh",
      "rain",
      "snow",
      "stars",
      "embers",
      "matrix",
      "dust",
      "flow",
      "squares",
    ],
  };
  /* on/off effects layered over the picture */
  const SWITCHES = [
    ["motifs", "Scene icons"],
    ["glow", "Glow"],
    ["chroma", "Color fringe"],
    ["grain", "Film grain"],
    ["vignette", "Vignette"],
    ["scanlines", "Scan lines"],
    ["leak", "Light leak"],
    ["shine", "Shine sweep"],
    ["bars", "Cinema bars"],
    ["crt", "CRT screen"],
    ["vhs", "VHS tape"],
    ["scratch", "Film scratches"],
    ["alternate", "Alternate light and dark"],
    ["capbox", "Caption in a white box"],
    ["labels", "Scene labels and @handle"],
    ["progress", "Progress bar"],
    ["sfx", "Sound design"],
    ["outline", "Text outline"],
    ["clips", "Use my clips"],
  ];
  const OFF = {
    glow: false,
    grain: false,
    chroma: false,
    motifs: true,
    vignette: false,
    scanlines: false,
    leak: false,
    bars: false,
    shine: false,
    crt: false,
    vhs: false,
    scratch: false,
    look: "none",
    layout: "center",
    mark: "pill",
    annot: "none",
    graphic: "none",
    labels: true,
    progress: true,
    gshuffle: 0,
    mood: "auto",
    sfx: false,
    gfxsfx: 0,
    alternate: false,
    capbox: false,
    clipfit: "crop",
    outline: false,
  };
  const PRESETS = {
    Clean: Object.assign({}, OFF, {
      caption: "pop",
      transition: "zoom",
      camera: "still",
      particles: "none",
    }),
    Hype: Object.assign({}, OFF, {
      caption: "bounce",
      transition: "flash",
      camera: "shake",
      particles: "confetti",
      glow: true,
      chroma: true,
      shine: true,
    }),
    Cinematic: Object.assign({}, OFF, {
      caption: "type",
      transition: "slide",
      camera: "drift",
      particles: "bokeh",
      glow: true,
      grain: true,
      motifs: false,
    }),
    Glitch: Object.assign({}, OFF, {
      caption: "glitch",
      transition: "glitch",
      camera: "shake",
      particles: "sparkles",
      glow: true,
      grain: true,
      chroma: true,
    }),
    Dreamy: Object.assign({}, OFF, {
      caption: "blur",
      transition: "spin",
      camera: "orbit",
      particles: "bokeh",
      glow: true,
      vignette: true,
      leak: true,
    }),
    "Retro VHS": Object.assign({}, OFF, {
      caption: "wave",
      transition: "blinds",
      camera: "pulse",
      particles: "stars",
      glow: true,
      grain: true,
      chroma: true,
      crt: true,
      vhs: true,
    }),
    Epic: Object.assign({}, OFF, {
      caption: "flip",
      transition: "wipe",
      camera: "zoomout",
      particles: "embers",
      glow: true,
      vignette: true,
      bars: true,
      shine: true,
    }),
    "Silent Film": Object.assign({}, OFF, {
      caption: "type",
      transition: "iris",
      camera: "breathe",
      particles: "dust",
      look: "duotone",
      scratch: true,
      grain: true,
      vignette: true,
      motifs: false,
    }),
    Zine: Object.assign({}, OFF, {
      caption: "stamp",
      transition: "whip",
      camera: "dutch",
      particles: "none",
      look: "riso",
      grain: true,
    }),
    Terminal: Object.assign({}, OFF, {
      caption: "scramble",
      transition: "glitch",
      camera: "still",
      particles: "matrix",
      glow: true,
      crt: true,
    }),
    "Pop Print": Object.assign({}, OFF, {
      caption: "stamp",
      transition: "burn",
      camera: "pulse",
      particles: "confetti",
      look: "halftone",
    }),
    "1-bit": Object.assign({}, OFF, {
      caption: "slice",
      transition: "iris",
      camera: "handheld",
      particles: "none",
      look: "dither",
      motifs: false,
    }),
    Thermal: Object.assign({}, OFF, {
      caption: "blur",
      transition: "flash",
      camera: "handheld",
      particles: "flow",
      look: "thermal",
      motifs: false,
    }),
    "Cartoon humour": Object.assign({}, OFF, {
      layout: "bottom",
      outline: true,
      caption: "bounce",
      mark: "underline",
      camera: "still",
      transition: "whip",
      particles: "none",
      motifs: false,
      clipfit: "crop",
    }),
    "Motion graphics": Object.assign({}, OFF, {
      layout: "top",
      caption: "blur",
      camera: "push",
      transition: "morph",
      particles: "none",
      mark: "underline",
      graphic: "designed", // Claude draws each idea; lines it did not draw use the scene graphics
      sfx: true,
      gfxsfx: 0,
      alternate: false,
    }),
    "Annotated explainer": Object.assign({}, OFF, {
      layout: "top",
      mark: "underline",
      caption: "rise",
      camera: "punch",
      transition: "slide",
      particles: "none",
      annot: "marks",
      alternate: true,
    }),
    "Radar scan": Object.assign({}, OFF, {
      layout: "top",
      mark: "circle",
      caption: "type",
      camera: "breathe",
      transition: "pixels",
      particles: "none",
      annot: "radar",
      alternate: true,
    }),
    "Proof stamp": Object.assign({}, OFF, {
      layout: "top",
      mark: "stamp",
      caption: "spring",
      camera: "punch",
      transition: "wipe",
      particles: "none",
      annot: "reticle",
    }),
    Winter: Object.assign({}, OFF, {
      caption: "rise",
      transition: "wipe",
      camera: "drift",
      particles: "snow",
      vignette: true,
      leak: true,
    }),
  };
  const MOTIFS = [
    "globe",
    "chart",
    "coin",
    "flame",
    "bolt",
    "target",
    "clock",
    "heart",
    "check",
  ];
  const MOTIF_WORDS = [
    [
      "globe",
      /countr(y|ies)|abroad|world|global|international|nation|study abroad|travel|visa|immigra|passport|embassy|flag/i,
    ],
    [
      "coin",
      /money|\$|cash|price|pricing|paid|pay|profit|cost|dollar|income|revenue|budget|free|expensive|cheap/i,
    ],
    [
      "chart",
      /grow|growth|scale|sales|mrr|users|traffic|views|followers|numbers|data|increase|results|double|triple/i,
    ],
    ["flame", /fire|viral|hot|trend|burn|winning|best|killing|obsessed/i],
    [
      "bolt",
      /fast|instant|quick|speed|minutes|automat|\bai\b|agent|powerful|boost/i,
    ],
    [
      "target",
      /goal|niche|audience|focus|target|customers?|competitor|strategy|aim/i,
    ],
    [
      "clock",
      /time|hour|day|week|month|year|deadline|today|tomorrow|later|wait/i,
    ],
    ["heart", /love|favorite|fans|community|loyal|care|trust|enjoy/i],
    [
      "check",
      /do this|fix|solution|works|proof|instead|steps?|simple|easy|here's/i,
    ],
  ];
  function autoMotif(text, type) {
    if (type === "comment" || type === "outro") return null;
    const hit = MOTIF_WORDS.find(([, re]) => re.test(text));
    if (hit) return hit[0];
    return type === "hook" ? "flame" : null;
  }

  /* ---------- helpers ---------- */
  let HAS_LOOK = false,
    TOP_LAYOUT = false,
    BOTTOM_LAYOUT = false,
    CAP_Y = null, // where you dragged the captions on your own video: fractions of the frame
    CAP_X = 0.5,
    CAP_OFF = false,
    CARD_CAP = null; // captions sitting on top of the video card: { maxW, maxH, cy }
  let FACE = ["800", FONT];
  const faceFont = (size) => `${FACE[0]} ${size}px ${FACE[1]}`;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
  const easeOutBack = (x) => {
    const c1 = 1.70158,
      c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  };
  const easeOutBounce = (x) => {
    const n = 7.5625,
      d = 2.75;
    if (x < 1 / d) return n * x * x;
    if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
    if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
    return n * (x -= 2.625 / d) * x + 0.984375;
  };
  const frac = (x) => x - Math.floor(x);
  const rnd = (n) => frac(Math.sin(n * 127.1 + 311.7) * 43758.5453);
  /* spring and smooth value noise, adapted from Lemo-Opuscar core/lib.js (MIT, Lemomo / LemoLab): see THIRD_PARTY.md */
  const spring = (t, k = 7, z = 0.35) => {
    t = Math.max(0, t);
    return (
      1 - Math.exp(-z * k * t) * Math.cos(k * Math.sqrt(1 - z * z) * t * 1.6)
    );
  };
  const vnoise = (x) => {
    const i = Math.floor(x),
      f = x - i,
      u = f * f * (3 - 2 * f);
    return rnd(i) + (rnd(i + 1) - rnd(i)) * u;
  };
  const rgb = (hex) => {
    const h = hex.replace("#", "");
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  };
  const rgba = (hex, a) => {
    const [r, g, b] = rgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  };
  const lum = (hex) => {
    const [r, g, b] = rgb(hex).map((v) => v / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const words = (t) => String(t).trim().match(/\S+/g) || [];
  const hashStr = (s) => {
    let h = 7;
    for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 2147483647;
    return h || 1;
  };
  const wordKey = (w) => w.toLowerCase().replace(/[^a-z0-9$%]/g, "");
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function star(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
  }
  function strokePoly(ctx, pts, prog) {
    let total = 0;
    for (let i = 1; i < pts.length; i++)
      total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    let left = total * prog;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    let end = pts[0];
    for (let i = 1; i < pts.length && left > 0; i++) {
      const [ax, ay] = pts[i - 1],
        [bx, by] = pts[i],
        len = Math.hypot(bx - ax, by - ay),
        k = Math.min(1, left / len);
      end = [ax + (bx - ax) * k, ay + (by - ay) * k];
      ctx.lineTo(end[0], end[1]);
      left -= len;
    }
    ctx.stroke();
    return end;
  }

  /* ---------- designed scenes: Claude draws a set for each idea, the app animates it on the spoken words ----------
   * sc.design = { sets: [ { lines: [block indices], bg: "light"|"dark", label, numeral, layers: [...], acts: [...] } ] }
   * Layers sit on a 720 x 760 stage under the captions. A layer is an SVG drawing Claude made for this idea, or a
   * counter, text, arrow or bar the app draws itself. Each layer comes in on the word it belongs to, keeps moving
   * gently while it is on screen, and acts (counts, pulses, shakes, moves, bursts...) on later words. A set stays on
   * screen for all its lines, so the picture builds up with the speech instead of cutting to a new template. */
  const STAGE_Y = 400,
    STAGE_H = 760,
    DESIGN_IN = ["pop", "drop", "slide-left", "slide-right", "rise", "zoom", "flip", "spin", "stamp", "wipe", "draw", "fade"],
    DESIGN_OUT = ["fade", "shrink", "up", "down", "left", "right"],
    DESIGN_IDLE = ["none", "float", "bob", "sway", "pulse", "spin"],
    DESIGN_ACTS = ["pulse", "shake", "jump", "spin", "move", "scale", "dim", "undim", "highlight", "count", "burst", "focus", "unfocus", "hide"],
    DESIGN_IMG = new Map(); // the SVG drawings, rasterised once: key -> { canvas, pad, scale } (or { failed })
  const dnum = (v, d, a = -1e4, b = 1e4) => (typeof v === "number" && isFinite(v) ? clamp(v, a, b) : d);
  const HEX = /^#[0-9a-f]{6}$/i;
  /** Only a plain drawing gets through: no scripts, event handlers, foreign HTML or outside links. */
  function cleanSvg(svg) {
    let s = String(svg || "").slice(0, 60000);
    if (!/^\s*<svg[\s>]/i.test(s) || !/<\/svg>\s*$/i.test(s)) return "";
    s = s
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
      .replace(/<(script|foreignObject|iframe|image|use|a|animate\w*|set)\b[^>]*\/?>/gi, "")
      .replace(/<\/(a|use|image)>/gi, "")
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/\s(xlink:)?href\s*=\s*("(?!#)[^"]*"|'(?!#)[^']*')/gi, "")
      .replace(/url\(\s*['"]?(?!#)[^)]*\)/gi, "none")
      .replace(/@import[^;]*;?/gi, "");
    if (!/xmlns=/.test(s)) s = s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    return s;
  }
  /** Where a word is said, in seconds from the start of the video. "word#2" is its second time in the set. */
  function wordTime(set, at) {
    if (typeof at === "number" && isFinite(at)) return set.t0 + Math.max(0, at);
    const m = String(at || "").match(/^(.*?)(?:#(\d+))?$/),
      k = wordKey(m[1] || ""),
      nth = Math.max(1, +(m[2] || 1));
    if (!k) return null;
    let seen = 0;
    for (const w of set.words) if (w.k === k || (k.length > 3 && w.k.startsWith(k))) if (++seen === nth) return w.t;
    return null;
  }
  /** Tie Claude's design to the timed scenes: every set learns when each of its words is said. */
  function attachDesign(scenes, design, theme) {
    const sets = design && Array.isArray(design.sets) ? design.sets : [];
    const byLine = new Map();
    sets.slice(0, 20).forEach((raw, si) => {
      if (!raw || typeof raw !== "object" || !Array.isArray(raw.lines)) return;
      const lines = raw.lines.map(Number).filter((n) => Number.isInteger(n));
      const own = scenes.filter((s) => lines.includes(s.bi) && !byLine.has(s.bi) && s.type !== "outro");
      if (!own.length) return;
      const set = {
        n: si,
        bg: raw.bg === "light" || raw.bg === "dark" ? raw.bg : null,
        label: String(raw.label || "").slice(0, 48).toUpperCase(),
        numeral: String(raw.numeral || "").slice(0, 4),
        t0: own[0].start,
        t1: own[own.length - 1].start + own[own.length - 1].dur,
        words: [],
      };
      own.forEach((s) => {
        byLine.set(s.bi, set);
        s.ws.forEach((w, i) => set.words.push({ k: wordKey(w), t: s.start + s.at[i] }));
        s.set = set;
      });
      let order = 0;
      const at = (a, lead) => {
        const t = a == null || a === "start" ? null : wordTime(set, a);
        return t == null ? set.t0 + 0.12 + 0.14 * order++ : Math.max(set.t0, t - lead);
      };
      set.layers = (Array.isArray(raw.layers) ? raw.layers : []).slice(0, 14).map((L, li) => {
        if (!L || typeof L !== "object") return null;
        const type = ["svg", "text", "counter", "arrow", "bar"].includes(L.type) ? L.type : L.svg ? "svg" : null;
        if (!type) return null;
        const inn = L.in || {},
          out = L.out || null,
          l = {
            id: String(L.id || "l" + li),
            type,
            x: dnum(L.x, 360, -200, 920),
            y: dnum(L.y, 380, -200, STAGE_H + 200),
            w: dnum(L.w, 300, 10, 900),
            h: dnum(L.h, 300, 10, 1000),
            rot: dnum(L.rot, 0, -180, 180) * (Math.PI / 180),
            z: dnum(L.z, li, -10, 50),
            idle: DESIGN_IDLE.includes(L.idle) ? L.idle : "float",
            enter: DESIGN_IN.includes(inn.fx) ? inn.fx : type === "arrow" ? "draw" : type === "bar" ? "wipe" : "pop",
            edur: dnum(inn.dur, 0.5, 0.15, 1.5),
            tIn: at(inn.at, 0.12),
            tOut: out && out.at != null ? wordTime(set, out.at) : null,
            exit: out && DESIGN_OUT.includes(out.fx) ? out.fx : "fade",
            color: L.color,
            shadow: L.shadow !== false,
            acts: [],
            li,
          };
        if (type === "svg") {
          l.svg = cleanSvg(L.svg);
          if (!l.svg) return null;
          l.key = hashStr(l.svg) + ":" + Math.round(l.w) + "x" + Math.round(l.h) + (l.shadow ? "s" : "");
        } else if (type === "text") {
          l.text = String(L.text || "").slice(0, 40);
          l.size = dnum(L.size, 64, 14, 220);
          l.weight = String(L.weight || "900").replace(/[^0-9a-z]/gi, "") || "900";
          l.box = L.box === true ? "ac" : typeof L.box === "string" ? L.box : null;
          l.align = ["left", "right"].includes(L.align) ? L.align : "center";
        } else if (type === "counter") {
          l.from = dnum(L.from, 0, -1e9, 1e9);
          l.to = dnum(L.to, l.from, -1e9, 1e9);
          l.prefix = String(L.prefix || "").slice(0, 6);
          l.suffix = String(L.suffix || "").slice(0, 12);
          l.label = String(L.label || "").slice(0, 30);
          l.size = dnum(L.size, 150, 30, 360);
          l.box = L.box === false ? null : typeof L.box === "string" ? L.box : "ac";
          const c = L.count || {};
          l.cAt = c.at != null ? wordTime(set, c.at) : null;
          if (l.cAt == null) l.cAt = l.tIn + 0.25;
          l.cDur = dnum(c.dur, 1, 0.2, 4);
          l.steps = [];
        } else if (type === "arrow") {
          const f = Array.isArray(L.from) ? L.from : [200, 300],
            t2 = Array.isArray(L.to) ? L.to : [500, 300];
          l.from = [dnum(f[0], 200), dnum(f[1], 300)];
          l.to = [dnum(t2[0], 500), dnum(t2[1], 300)];
          l.bend = dnum(L.bend, 0.25, -1, 1);
          l.lw = dnum(L.width, 12, 2, 40);
          l.idle = "none";
        } else if (type === "bar") {
          l.value = dnum(L.value, 1, 0, 1);
          l.label = String(L.label || "").slice(0, 30);
          l.idle = "none";
        }
        return l;
      }).filter(Boolean);
      const byId = new Map(set.layers.map((l) => [l.id, l]));
      set.acts = [];
      (Array.isArray(raw.acts) ? raw.acts : []).slice(0, 30).forEach((a) => {
        if (!a || !DESIGN_ACTS.includes(a.do)) return;
        const t = wordTime(set, a.at);
        if (t == null) return;
        const l = byId.get(String(a.id || ""));
        if (!l && !["focus", "unfocus", "burst"].includes(a.do)) return;
        const act = {
          t: t - 0.05,
          do: a.do,
          to: a.to,
          k: a.do === "focus" ? dnum(a.scale, 1.25, 1, 2) : dnum(a.scale, 1.15, 0.5, 3),
        };
        if (a.do === "count" && l && l.type === "counter") l.steps.push({ t: act.t, to: dnum(a.to, l.to, -1e9, 1e9), dur: dnum(a.dur, 0.7, 0.15, 3) });
        else if (a.do === "hide" && l) {
          l.tOut = act.t;
          if (DESIGN_OUT.includes(a.fx)) l.exit = a.fx;
        } else if (a.do === "focus" || a.do === "unfocus") set.acts.push(Object.assign(act, { l }));
        else if (a.do === "burst") set.acts.push(Object.assign(act, { l, at: Array.isArray(a.to) ? a.to : null }));
        else if (l) l.acts.push(act);
      });
      set.layers.forEach((l) => l.acts.sort((a, b) => a.t - b.t));
      set.layers.sort((a, b) => a.z - b.z || a.li - b.li);
    });
    return byLine.size;
  }
  /** Turn each SVG drawing into a picture once (with its soft shadow baked in), so drawing a frame stays cheap. */
  function loadSvg(svg) {
    if (window.ReelVideo && window.ReelVideo.loadSvg) return window.ReelVideo.loadSvg(svg); // test harness hook
    return new Promise((ok, bad) => {
      const img = new Image(),
        url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      img.onload = () => {
        ok(img);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        bad(new Error("bad drawing"));
      };
      img.src = url;
    });
  }
  async function prepareDesign(p) {
    const jobs = [];
    const seen = new Set();
    p.scenes.forEach((s) => {
      if (!s.set || seen.has(s.set)) return;
      seen.add(s.set);
      s.set.layers.forEach((l) => {
        if (l.type !== "svg" || DESIGN_IMG.has(l.key)) return;
        const rec = { busy: true };
        DESIGN_IMG.set(l.key, rec);
        const k = 1.5, // a little sharper than the video, so a zoom stays crisp
          pad = l.shadow ? 60 : 4,
          w = Math.round(l.w * k),
          h = Math.round(l.h * k),
          svg = l.svg.replace(/<svg\b([^>]*)>/i, (m, a) => {
            a = a.replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/gi, "");
            if (!/viewBox/i.test(a)) a += ` viewBox="0 0 ${l.w} ${l.h}"`;
            return `<svg${a} width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet">`;
          });
        jobs.push(
          loadSvg(svg)
            .then((img) => {
              const c = document.createElement("canvas");
              c.width = w + pad * 2;
              c.height = h + pad * 2;
              const x = c.getContext("2d");
              if (l.shadow) {
                x.shadowColor = "rgba(15,20,40,0.28)";
                x.shadowBlur = 36;
                x.shadowOffsetY = 22;
              }
              x.drawImage(img, pad, pad, w, h);
              Object.assign(rec, { canvas: c, pad: pad / k, scale: k, busy: false });
            })
            .catch(() => Object.assign(rec, { failed: true, busy: false })),
        );
      });
    });
    await Promise.all(jobs);
    return jobs.length;
  }
  /* how far an entrance has got (0 to 1, may overshoot) and how it moves the layer */
  function enterPose(l, k) {
    const e = clamp(k),
      o = { dx: 0, dy: 0, s: 1, sx: 1, r: 0, a: 1, clip: null };
    const back = easeOutBack(e),
      cub = easeOutCubic(e);
    switch (l.enter) {
      case "pop":
        o.s = 0.2 + 0.8 * back;
        o.a = clamp(e * 4);
        break;
      case "drop":
        o.dy = -(1 - easeOutBounce(e)) * 520;
        o.a = clamp(e * 5);
        break;
      case "slide-left":
        o.dx = (1 - back) * 720;
        break;
      case "slide-right":
        o.dx = -(1 - back) * 720;
        break;
      case "rise":
        o.dy = (1 - back) * 260;
        o.a = clamp(e * 3);
        break;
      case "zoom":
        o.s = 2.4 - 1.4 * cub;
        o.a = clamp(e * 2.5);
        break;
      case "flip":
        o.sx = Math.max(0.02, Math.abs(Math.cos((1 - back) * Math.PI * 0.5)));
        o.a = clamp(e * 4);
        break;
      case "spin":
        o.r = -(1 - cub) * Math.PI;
        o.s = 0.3 + 0.7 * back;
        o.a = clamp(e * 4);
        break;
      case "stamp":
        o.s = 1 + 1.3 * Math.pow(1 - clamp(e * 1.6), 2);
        o.a = clamp(e * 6);
        o.r = (1 - clamp(e * 1.6)) * 0.25;
        break;
      case "wipe":
      case "draw":
        o.clip = cub;
        break;
      default:
        o.a = cub;
    }
    return o;
  }
  function exitPose(l, k) {
    const e = easeOutCubic(clamp(k)),
      o = { dx: 0, dy: 0, s: 1, a: 1 - e };
    if (l.exit === "shrink") o.s = 1 - e * 0.9;
    else if (l.exit === "up") o.dy = -e * 300;
    else if (l.exit === "down") o.dy = e * 300;
    else if (l.exit === "left") o.dx = -e * 720;
    else if (l.exit === "right") o.dx = e * 720;
    return o;
  }
  const dcol = (c, th, d) =>
    c === "ac" ? th.ac : c === "ac2" ? th.ac2 : c === "fg" ? th.fg : c === "bg" ? th.bg : HEX.test(c || "") ? c : d;
  /** The counter rolls its digits like an odometer as the number changes. */
  function drawCounter(ctx, l, t, th) {
    let v = l.from;
    const steps = [{ t: l.cAt, to: l.to, dur: l.cDur }].concat(l.steps).sort((a, b) => a.t - b.t);
    for (const st of steps) {
      if (t < st.t) break;
      const k = clamp((t - st.t) / st.dur);
      v = v + (st.to - v) * (k >= 1 ? 1 : 1 - Math.pow(1 - k, 2.2));
      if (k < 1) break;
    }
    const neg = v < 0,
      av = Math.abs(v),
      top = Math.max(Math.abs(l.from), Math.abs(l.to), ...l.steps.map((s) => Math.abs(s.to)), 1),
      places = Math.floor(Math.log10(top)) + 1,
      size = l.size,
      font = `900 ${size}px ${FONT}`;
    ctx.font = font;
    const cw = ctx.measureText("8").width * 1.02,
      pre = (neg ? "-" : "") + l.prefix,
      pw = pre ? ctx.measureText(pre).width : 0;
    ctx.font = `900 ${size * 0.42}px ${FONT}`;
    const sw = l.suffix ? ctx.measureText(l.suffix).width + size * 0.08 : 0;
    const lineH = size * 1.05,
      digitsW = cw * places,
      totalW = pw + digitsW + sw,
      fg = dcol(l.color, th, l.box ? "#ffffff" : th.fg);
    ctx.font = `800 ${size * 0.2}px ${FONT}`;
    const lw = l.label ? ctx.measureText(l.label.toUpperCase()).width : 0,
      bw = Math.max(totalW, lw) + size * 0.6;
    keepOn(ctx, l, bw);
    if (l.box) {
      const bh = lineH + size * 0.35 + (l.label ? size * 0.32 : 0),
        c = dcol(l.box, th, th.ac);
      const g = ctx.createLinearGradient(0, -bh / 2, 0, bh / 2);
      g.addColorStop(0, shade(c, 0.18));
      g.addColorStop(1, shade(c, -0.18));
      ctx.fillStyle = shade(c, -0.38); // the thick lower edge that makes it look solid
      rr(ctx, -bw / 2, -bh / 2 + size * 0.1, bw, bh, size * 0.28);
      ctx.fill();
      ctx.fillStyle = g;
      rr(ctx, -bw / 2, -bh / 2, bw, bh, size * 0.28);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      rr(ctx, -bw / 2 + size * 0.12, -bh / 2 + size * 0.08, bw - size * 0.24, bh * 0.28, size * 0.2);
      ctx.fill();
    }
    const y0 = l.label ? -size * 0.14 : 0;
    let x = -totalW / 2;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = fg;
    ctx.font = font;
    if (pre) {
      ctx.fillText(pre, x, y0);
      x += pw;
    }
    const whole = Math.floor(av + 1e-6),
      f = av - whole;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 4, y0 - lineH * 0.52, digitsW + 8, lineH * 1.04);
    ctx.clip();
    for (let i = 0; i < places; i++) {
      const p = places - 1 - i,
        base = Math.pow(10, p),
        d = Math.floor(whole / base) % 10,
        nx = (d + 1) % 10,
        roll = p === 0 ? f : whole % base === base - 1 ? f : 0,
        lead = whole < base && p > 0,
        cx = x + i * cw + cw / 2;
      ctx.textAlign = "center";
      if (!lead) ctx.fillText(String(d), cx, y0 - roll * lineH);
      if (roll > 0 && !(lead && nx === 0)) ctx.fillText(String(nx), cx, y0 + (1 - roll) * lineH);
    }
    ctx.restore();
    if (l.suffix) {
      ctx.textAlign = "left";
      ctx.font = `900 ${size * 0.42}px ${FONT}`;
      ctx.fillText(l.suffix, x + digitsW + size * 0.08, y0 + size * 0.2);
    }
    if (l.label) {
      ctx.textAlign = "center";
      ctx.font = `800 ${size * 0.2}px ${FONT}`;
      ctx.globalAlpha *= 0.85;
      ctx.fillText(l.label.toUpperCase(), 0, y0 + lineH * 0.62);
    }
  }
  /** nudge a layer sideways so its full width stays on screen (Claude places it by its centre) */
  function keepOn(ctx, l, bw) {
    const half = bw / 2,
      x0 = l.x - half,
      x1 = l.x + half;
    if (bw > W - 40) return;
    if (x0 < 20) ctx.translate(20 - x0, 0);
    else if (x1 > W - 20) ctx.translate(W - 20 - x1, 0);
  }
  /** lighten (k > 0) or darken (k < 0) a colour */
  function shade(hex, k) {
    const c = rgb(hex).map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }
  /** pixel squares that fly out from a point (the moment something lands) */
  function drawBurst(ctx, x, y, k, th, seed) {
    if (k <= 0 || k >= 1) return;
    const e = easeOutCubic(k);
    for (let i = 0; i < 14; i++) {
      const a = rnd(seed + i) * Math.PI * 2,
        d = 60 + 170 * rnd(seed + i * 3) * e,
        sz = 10 + 12 * rnd(seed + i * 7);
      ctx.globalAlpha = (1 - k) * 0.95;
      ctx.fillStyle = i % 3 === 0 ? th.ac2 : th.ac;
      ctx.fillRect(x + Math.cos(a) * d - sz / 2, y + Math.sin(a) * d - sz / 2, sz * (1 - k * 0.5), sz * (1 - k * 0.5));
    }
    ctx.globalAlpha = 1;
  }
  /** Draw the set that belongs to this moment: its big background numeral, its label and every layer that has come in. */
  function drawDesigned(ctx, p, s, t, th) {
    const set = s.set,
      T = t - set.t0,
      ink = th.fg;
    ctx.save();
    /* camera: a slow push across the whole set, and a move in on a layer when Claude asked for focus */
    let cz = 1 + 0.045 * clamp(T / Math.max(1, set.t1 - set.t0)),
      cx = 360,
      cy = STAGE_H / 2;
    for (const a of set.acts) {
      if (a.do !== "focus" && a.do !== "unfocus") continue;
      const k = easeOutCubic(clamp((t - a.t) / 0.6));
      if (k <= 0) break;
      const tx = a.do === "focus" && a.l ? a.l.x : 360,
        ty = a.do === "focus" && a.l ? a.l.y : STAGE_H / 2,
        tz = a.do === "focus" ? a.k : 1;
      cx += (tx - cx) * k * 0.6;
      cy += (ty - cy) * k * 0.6;
      cz += (tz + 0.045 - cz) * k;
    }
    ctx.translate(0, STAGE_Y);
    /* the giant faint numeral behind everything */
    if (set.numeral) {
      const k = easeOutCubic(clamp(T / 0.7));
      ctx.save();
      ctx.globalAlpha = 0.07 * k;
      ctx.fillStyle = ink;
      ctx.font = `900 ${set.numeral.length > 2 ? 360 : 560}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.translate(380 + Math.sin(t * 0.3) * 10, STAGE_H * 0.46);
      ctx.scale(1.15 - 0.15 * k, 1.15 - 0.15 * k);
      ctx.fillText(set.numeral, 0, 0);
      ctx.restore();
    }
    ctx.translate(360, STAGE_H / 2);
    ctx.scale(cz, cz);
    ctx.translate(-cx, -cy);
    set.layers.forEach((l, i) => {
      if (t < l.tIn) return;
      const ko = l.tOut != null && t >= l.tOut ? (t - l.tOut) / 0.35 : 0;
      if (ko >= 1) return;
      const ki = (t - l.tIn) / l.edur,
        e = enterPose(l, ki),
        x = exitPose(l, ko),
        ph = i * 1.7 + set.n;
      let dx = e.dx + x.dx,
        dy = e.dy + x.dy,
        sc = e.s * x.s,
        r = l.rot + e.r,
        a = e.a * x.a;
      /* gentle motion while it stays on screen, so nothing ever freezes */
      const live = clamp(ki - 1);
      if (l.idle === "float") dy += Math.sin(t * 1.6 + ph) * 7 * live;
      else if (l.idle === "bob") dy += Math.sin(t * 2.6 + ph) * 14 * live;
      else if (l.idle === "sway") r += Math.sin(t * 1.3 + ph) * 0.05 * live;
      else if (l.idle === "pulse") sc *= 1 + Math.sin(t * 3 + ph) * 0.025 * live;
      else if (l.idle === "spin") r += (t - l.tIn) * 0.6;
      /* what it does on later words */
      let mx = 0,
        my = 0,
        glow = 0,
        dimv = 1;
      for (const ac of l.acts) {
        const d = t - ac.t;
        if (d < 0) break;
        if (ac.do === "pulse") sc *= 1 + 0.18 * Math.sin(Math.min(1, d / 0.35) * Math.PI);
        else if (ac.do === "shake") dx += d < 0.45 ? Math.sin(d * 70) * 16 * (1 - d / 0.45) : 0;
        else if (ac.do === "jump") dy -= d < 0.5 ? Math.sin((d / 0.5) * Math.PI) * 70 : 0;
        else if (ac.do === "spin") r += easeOutCubic(clamp(d / 0.6)) * Math.PI * 2;
        else if (ac.do === "move" && Array.isArray(ac.to)) {
          const k = easeOutBack(clamp(d / 0.55));
          mx += (dnum(ac.to[0], l.x) - l.x - mx) * k; // from wherever an earlier move left it
          my += (dnum(ac.to[1], l.y) - l.y - my) * k;
        } else if (ac.do === "scale") sc *= 1 + (dnum(ac.to, 1.3, 0.2, 3) - 1) * easeOutBack(clamp(d / 0.45));
        else if (ac.do === "dim") dimv += (0.35 - dimv) * clamp(d / 0.3);
        else if (ac.do === "undim") dimv += (1 - dimv) * clamp(d / 0.3);
        else if (ac.do === "highlight") glow = Math.max(glow, clamp(d / 0.25) * (d < 1.4 ? 1 : Math.max(0, 1 - (d - 1.4) / 0.4)));
      }
      a *= dimv;
      if (a <= 0.003) return;
      ctx.save();
      ctx.globalAlpha = clamp(a);
      ctx.translate(l.x + dx + mx, l.y + dy + my);
      ctx.rotate(r);
      ctx.scale(sc * e.sx, sc);
      if (glow > 0) {
        ctx.save();
        ctx.globalAlpha = clamp(a) * glow;
        ctx.strokeStyle = th.ac;
        ctx.lineWidth = 8;
        rr(ctx, -l.w / 2 - 18, -l.h / 2 - 18, l.w + 36, l.h + 36, 30);
        ctx.stroke();
        ctx.restore();
      }
      if (e.clip != null && e.clip < 1 && l.type !== "arrow" && l.type !== "bar") {
        ctx.beginPath();
        ctx.rect(-l.w / 2 - 70, -l.h / 2 - 70, (l.w + 140) * e.clip, l.h + 140);
        ctx.clip();
      }
      if (l.type === "svg") {
        const img = DESIGN_IMG.get(l.key);
        if (img && img.canvas) ctx.drawImage(img.canvas, -l.w / 2 - img.pad, -l.h / 2 - img.pad, l.w + img.pad * 2, l.h + img.pad * 2);
      } else if (l.type === "text") {
        ctx.font = `${l.weight} ${l.size}px ${FONT}`;
        ctx.textBaseline = "middle";
        ctx.textAlign = l.align;
        if (l.align === "center") keepOn(ctx, l, ctx.measureText(l.text).width + l.size * 0.8);
        if (l.box) {
          const tw = ctx.measureText(l.text).width,
            bx = l.align === "left" ? -l.size * 0.35 : l.align === "right" ? -tw - l.size * 0.35 : -tw / 2 - l.size * 0.35;
          ctx.fillStyle = dcol(l.box, th, th.ac);
          rr(ctx, bx, -l.size * 0.66, tw + l.size * 0.7, l.size * 1.32, l.size * 0.22);
          ctx.fill();
        }
        ctx.fillStyle = dcol(l.color, th, l.box ? "#ffffff" : ink);
        ctx.fillText(l.text, 0, l.size * 0.04);
      } else if (l.type === "counter") drawCounter(ctx, l, t, th);
      else if (l.type === "bar") {
        const k = e.clip == null ? 1 : e.clip,
          c = dcol(l.color, th, th.ac);
        ctx.fillStyle = rgba(ink, 0.1);
        rr(ctx, -l.w / 2, -l.h / 2, l.w, l.h, l.h / 2);
        ctx.fill();
        ctx.fillStyle = c;
        rr(ctx, -l.w / 2, -l.h / 2, Math.max(l.h, l.w * l.value * k), l.h, l.h / 2);
        ctx.fill();
        if (l.label) {
          ctx.fillStyle = ink;
          ctx.font = `800 ${Math.max(18, l.h * 0.55)}px ${FONT}`;
          ctx.textAlign = "left";
          ctx.textBaseline = "bottom";
          ctx.fillText(l.label.toUpperCase(), -l.w / 2, -l.h / 2 - 10);
        }
      }
      ctx.restore();
      if (l.type === "arrow" && t >= l.tIn) {
        const k = easeOutCubic(clamp(ki)),
          [x0, y0] = l.from,
          [x1, y1] = l.to,
          mxp = (x0 + x1) / 2 - (y1 - y0) * l.bend,
          myp = (y0 + y1) / 2 + (x1 - x0) * l.bend,
          q = (u) => [
            (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * mxp + u * u * x1,
            (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * myp + u * u * y1,
          ];
        ctx.save();
        ctx.globalAlpha = clamp(x.a);
        ctx.strokeStyle = dcol(l.color, th, th.ac);
        ctx.lineWidth = l.lw;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        for (let u = 0; u <= k + 1e-6; u += 0.04) {
          const [px, py] = q(Math.min(u, k));
          if (u === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        if (k > 0.85) {
          const [ax, ay] = q(k),
            [bx, by] = q(Math.max(0, k - 0.05)),
            ang = Math.atan2(ay - by, ax - bx),
            hl = l.lw * 2.6;
          ctx.beginPath();
          ctx.moveTo(ax + Math.cos(ang - 2.5) * hl, ay + Math.sin(ang - 2.5) * hl);
          ctx.lineTo(ax, ay);
          ctx.lineTo(ax + Math.cos(ang + 2.5) * hl, ay + Math.sin(ang + 2.5) * hl);
          ctx.stroke();
        }
        ctx.restore();
      }
    });
    /* bursts: on a layer's "stamp" entrance, and wherever Claude asked for one */
    set.layers.forEach((l, i) => {
      if (l.enter === "stamp") drawBurst(ctx, l.x, l.y, (t - l.tIn - l.edur * 0.55) / 0.6, th, set.n * 31 + i * 7);
    });
    set.acts.forEach((a, i) => {
      if (a.do !== "burst") return;
      const pt = a.at ? [dnum(a.at[0], 360), dnum(a.at[1], 380)] : a.l ? [a.l.x, a.l.y] : [360, 380];
      drawBurst(ctx, pt[0], pt[1], (t - a.t) / 0.7, th, set.n * 53 + i * 11);
    });
    ctx.restore();
    /* the set's label, low on the screen, like a chapter heading */
    if (set.label && s.type !== "comment" && s.type !== "outro") {
      const k = easeOutCubic(clamp((T - 0.15) / 0.5));
      ctx.save();
      ctx.globalAlpha = k;
      ctx.translate(-(1 - k) * 40, 0);
      ctx.fillStyle = th.ac;
      ctx.fillRect(48, H - 150, 14, 14);
      ctx.fillStyle = rgba(ink, 0.72);
      ctx.font = `800 21px ${FONT}`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      if ("letterSpacing" in ctx) ctx.letterSpacing = "3px";
      ctx.fillText(set.label, 74, H - 142);
      ctx.restore();
    }
  }
  /** Sounds for a designed set: a pop or a swish as each layer lands, ticks while a counter rolls. */
  function designCuesOf(p) {
    const out = [],
      seen = new Set();
    p.scenes.forEach((s) => {
      const set = s.set;
      if (!set || seen.has(set)) return;
      seen.add(set);
      set.layers.forEach((l, i) => {
        const v = 0.9 + 0.2 * rnd(set.n * 17 + i),
          t = l.tIn + l.edur * (l.enter === "drop" ? 0.4 : 0.15);
        if (["slide-left", "slide-right", "zoom", "spin"].includes(l.enter)) out.push({ t: l.tIn, kind: "whoosh", g: 0.05 });
        else if (l.enter === "stamp") out.push({ t, kind: "hit", g: 0.26 });
        else out.push({ t, kind: "pop", f: 320 * v, g: 0.18 });
        if (l.type === "counter")
          [{ t: l.cAt, dur: l.cDur }].concat(l.steps).forEach((st) => {
            const n = Math.max(3, Math.min(10, Math.round(st.dur * 9)));
            for (let j = 0; j < n; j++)
              out.push({ t: st.t + (j * st.dur) / n, kind: "click", f: 520 * Math.pow(1.07, j), g: 0.1 });
          });
        l.acts.forEach((a) => {
          if (a.do === "shake" || a.do === "highlight") out.push({ t: a.t, kind: "hit", g: 0.18 });
          else if (a.do === "pulse" || a.do === "jump") out.push({ t: a.t, kind: "pop", f: 420 * v, g: 0.14 });
        });
      });
    });
    return out;
  }

  /* ---------- plan: turn a script into timed scenes ---------- */
  /* ---------- beats: a long line is cut into short pieces (about 1 to 2 seconds each), each with its own graphic,
   * so the picture changes with what is being said, at the pace of a fast reel. Claude's pieces are used when it gave them. */
  const BEAT_BREAK =
    /^(and|but|so|because|then|or|until|when|if|which|while|before|after|instead|without)$/i;
  const BEAT_GLUE =
    /^(a|an|the|your|my|our|their|his|her|its|this|these|those|of|for|to|at|in|on|by|with|from|is|are|be|must|can|will|not|no|just|very|least|more)$/i;
  function beatCuts(s, wps) {
    const n = s.ws.length,
      bp = s.beats;
    if (bp) {
      /* Claude's pieces, in its own words; a word or two off (punctuation, a dropped "the") is scaled to the line */
      const counts = bp.map((b) => words(String((b && b.text) || "")).length),
        sum = counts.reduce((a, c) => a + c, 0);
      if (bp.length > 1 && counts.every((c) => c > 0) && Math.abs(sum - n) <= 3) {
        const cuts = [];
        let a = 0,
          acc = 0;
        counts.forEach((c, k) => {
          acc += c;
          const b = k === counts.length - 1 ? n : Math.round((acc * n) / sum);
          if (b > a) {
            cuts.push({ a, b, plan: bp[k] });
            a = b;
          }
        });
        if (cuts.length) cuts[cuts.length - 1].b = n;
        return cuts;
      }
    }
    const max = Math.max(4, Math.round(wps * 2)); // about two seconds of speech
    if (n <= Math.round(max * 1.4)) return [{ a: 0, b: n, plan: bp && bp[0] }];
    const parts = Math.ceil(n / max),
      size = n / parts,
      cuts = [];
    let a = 0;
    for (let k = 1; k < parts; k++) {
      if (n - a <= Math.round(max * 1.4)) break; // what is left is short enough for one beat
      const ideal = Math.max(a + 3, Math.round(k * size));
      let best = -1,
        score = -1e9;
      for (let j = Math.max(a + 2, ideal - 3); j <= Math.min(n - 2, ideal + 3); j++) {
        const prev = s.ws[j - 1],
          sc =
            (/[.,!?;:]$/.test(prev) ? 3 : 0) +
            (BEAT_BREAK.test(s.ws[j].replace(/[^\w']/g, "")) ? 2 : 0) -
            (/\d$/.test(prev) ? 4 : 0) - // keep "28 days" together
            (BEAT_GLUE.test(prev.replace(/[^\w']/g, "")) ? 3 : 0) - // never end a beat on "the"
            Math.abs(j - ideal) * 0.5;
        if (sc > score) {
          score = sc;
          best = j;
        }
      }
      if (best <= a || best >= n) continue;
      cuts.push({ a, b: best });
      a = best;
    }
    cuts.push({ a, b: n });
    if (bp) cuts.forEach((c, k) => (c.plan = bp[Math.min(k, bp.length - 1)]));
    return cuts;
  }
  /** What Claude asked for in one piece: its graphic, small graphics, the word it lands on, how it comes in. */
  function applyPlan(s, pl) {
    if (!pl || typeof pl !== "object") return;
    const w = {};
    if (pl.graphic && GFX_IDS.includes(pl.graphic)) w.gfx = pl.graphic;
    if (Array.isArray(pl.small))
      w.small = pl.small.filter((x) => GFX_IDS.includes(x)).slice(0, 2);
    if (pl.focus) w.focus = String(pl.focus).slice(0, 40);
    if (pl.enter && ENTERS.includes(pl.enter)) w.enter = pl.enter;
    s.want = Object.assign({}, s.want || {}, w);
  }
  /** Cut every long spoken line into beats. The words keep their timing; each beat gets its own picture. */
  function splitBeats(scenes, wps, fx) {
    const out = [];
    scenes.forEach((s) => {
      const cuts =
        s.type === "outro" || s.type === "comment" || s.clip || s.pres || s.speech || !s.ws.length
          ? null
          : beatCuts(s, wps);
      if (!cuts || cuts.length < 2) {
        if (cuts && cuts[0] && cuts[0].plan) applyPlan(s, cuts[0].plan);
        out.push(s);
        return;
      }
      const offs = cuts.map((c, k) => (k === 0 ? 0 : Math.max(0.3, s.at[c.a] - 0.08)));
      cuts.forEach((c, k) => {
        const from = offs[k],
          to = k + 1 < cuts.length ? offs[k + 1] : s.dur,
          ws = s.ws.slice(c.a, c.b);
        const b = Object.assign({}, s, {
          text: ws.join(" "),
          ws,
          start: s.start + from,
          dur: Math.max(0.3, to - from),
          at: s.at.slice(c.a, c.b).map((x) => Math.max(0.02, x - from)),
          part: k,
          parts: cuts.length,
        });
        ["gfx", "scene", "comp", "layout"].forEach((x) => delete b[x]);
        if (c.plan) applyPlan(b, c.plan);
        out.push(b);
      });
    });
    out.forEach((s, i) => (s.index = i));
    if (fx.graphic === "auto")
      out.forEach((s) => {
        if (!s.clip && s.type !== "outro" && s.gfx === undefined) graphicOf(s);
      });
    return out;
  }
  /** When a scene's graphic should land: just before the word it is about is said (Claude's focus word, a number,
   * a marked word, or the key word). Scenes without such a word start as before. */
  function landAt(s, sc) {
    if (!s.at || !s.ws || !s.ws.length) return 0.1;
    const key = (w) => wordKey(String(w)) || String(w).toLowerCase();
    let idx = -1;
    const focus = s.want && s.want.focus ? words(s.want.focus).map(key) : [];
    if (focus.length) idx = s.ws.findIndex((w) => focus.includes(key(w)));
    if (idx < 0) idx = s.ws.findIndex((w) => /\d/.test(w));
    if (idx < 0 && s.emph) idx = s.ws.findIndex((w) => s.emph.has(wordKey(w)));
    if (idx < 0 && sc && sc.key)
      idx = s.ws.findIndex((w) => key(w) === key(sc.key));
    if (idx < 0 || s.at[idx] == null) return s.speech ? clamp(s.at[0] - 0.1, 0.1, s.dur * 0.5) : 0.1;
    /* over your own video a line is one scene: its graphic waits for the very word, however far into the line it is said */
    if (s.speech) return clamp(s.at[idx] - 0.15, 0.1, Math.max(0.1, s.dur - 0.6));
    return clamp(s.at[idx] - 0.15, 0.1, Math.max(0.1, Math.min(0.4, s.dur * 0.3)));
  }

  function plan0(sc, o = {}) {
    const theme = themeByName(sc.style && sc.style.theme) || THEMES[0];
    const fx = Object.assign({}, DEFAULT_FX, (sc.style && sc.style.fx) || {});
    const wps = o.wps || 2.6,
      dir = Array.isArray(sc.dir) ? sc.dir : [];
    const blocks = sc.blocks
      .map((b, i) => ({ type: b.type, text: b.text, i }))
      .filter((b) => b.text.trim());
    let scenes = blocks.map((b) => {
      const ws = words(b.text),
        d = dir[b.i] || {};
      const motif = fx.motifs
        ? MOTIFS.includes(d.motif)
          ? d.motif
          : d.motif === "none"
            ? null
            : autoMotif(b.text, b.type)
        : null;
      return {
        type: b.type,
        bi: b.i, // which line of the script (a designed set covers some lines)
        text: b.text.trim(),
        ws,
        dur: Math.max(1.2, ws.length / wps + 0.3),
        motif,
        clip: o.clips && o.clips[b.i] && o.clips[b.i].url ? o.clips[b.i] : null,
        pres: o.pres && o.pres[b.i] && o.pres[b.i].url ? o.pres[b.i] : null, // a presenter clip in the corner for this scene
        emph: new Set((d.emphasis || []).map((x) => wordKey(String(x)))),
        beats: Array.isArray(d.beats) && d.beats.length ? d.beats.slice(0, 5) : null, // Claude's plan for this line
        want: d.gfx && GFX_IDS.includes(d.gfx) ? { gfx: d.gfx } : null,
      };
    });
    if (!scenes.length) {
      const t = o.footage ? "" : sc.title || "Your idea"; // over your own video there is nothing to say until the captions exist
      scenes = [
        {
          type: "hook",
          text: t,
          ws: words(t),
          dur: 2.5,
          motif: fx.motifs ? "flame" : null,
          emph: new Set(),
        },
      ];
    }
    if (o.energies && o.energies.length === scenes.length)
      scenes.forEach((s, i) => (s.energy = o.energies[i]));
    if (o.timings && o.timings.length === scenes.length)
      scenes.forEach((s, i) => {
        s.dur = Math.max(0.3, o.timings[i].dur);
        s.speech = { from: o.timings[i].from, to: o.timings[i].to }; // timed to the words in your own video
        const at = o.timings[i].at;
        if (Array.isArray(at) && at.length === s.ws.length && at.every((x) => isFinite(x)))
          s.speech.at = at.slice(); // when each word is said, from the speech itself
      });
    else if (o.sceneDurations && o.sceneDurations.length === scenes.length)
      scenes.forEach((s, i) => {
        s.dur = Math.max(1, o.sceneDurations[i]);
      }); // timed to the real speech
    else {
      const base = scenes.reduce((a, s) => a + s.dur, 0);
      const target = o.audioDuration
          ? Math.max(o.audioDuration, 1)
          : base * 1.04,
        k = target / base;
      scenes.forEach((s) => {
        s.dur *= k;
      });
    }
    const handle = o.handle || "yourbrand";
    scenes.forEach((s) => {
      if (fx.graphic === "auto" && !s.clip) graphicOf(s);
    });
    if (!o.noOutro)
      scenes.push({
        type: "outro",
        text: `Follow @${handle}`,
        ws: words(`Follow @${handle}`),
        dur: 1.5,
        motif: null,
        emph: new Set(),
      });
    let t = 0,
      bodyN = 0;
    if (fx.graphic === "auto" && scenes.length)
      graphicOf(scenes[scenes.length - 1]);
    scenes.forEach((s, i) => {
      s.index = i;
      s.start = t;
      t += s.dur;
      if (s.type === "body") s.n = ++bodyN;
      const lead = s.speech ? s.speech.from : 0.1,
        tail = s.type === "outro" ? 0.25 : 0.3,
        span = s.speech
          ? Math.max(0.3, s.speech.to - s.speech.from)
          : Math.max(0.4, s.dur - lead - tail);
      const chars = s.ws.map((w) => w.length + 2),
        sum = chars.reduce((a, c) => a + c, 0);
      let acc = 0;
      s.at =
        s.speech && s.speech.at
          ? s.speech.at.map((a) => clamp(a, 0, Math.max(0, s.dur - 0.05))) // each word shows when it is said
          : chars.map((c) => {
              const a = lead + (span * acc) / sum;
              acc += c;
              return a;
            });
      const m =
        s.type === "comment" &&
        s.text.match(/comment\s+["“”']?([A-Za-z0-9]+)/i);
      s.keyword = m ? m[1].toUpperCase() : null;
    });
    /* designed scenes: Claude's sets learn when each of their words is said (lines without a set use the scene graphics) */
    const designed = fx.graphic === "designed" && !o.footage && sc.design ? attachDesign(scenes, sc.design, theme) : 0;
    /* faceless videos: long lines become short beats (your own footage keeps one scene per caption line) */
    if (!o.footage && !o.timings) scenes = splitBeats(scenes, wps, fx);
    return {
      theme,
      fx,
      scenes,
      duration: t,
      handle,
      title: sc.title,
      footage: o.footage || null,
      designed, // how many lines have a designed set
      /* Claude's heading, graphic and items for each line of a Day plan (only while the script is unchanged) */
      dayplan:
        theme.dayplan && sc.dayplan && window.DayPlan && sc.dayplan.key === window.DayPlan.keyOf(sc)
          ? sc.dayplan
          : null,
      seed: hashStr(sc.title + "|" + sc.blocks.map((b) => b.text).join("|")),
    };
  }

  /** How each scene shows your own video: full screen, as a card (graphics above it), or hidden (graphics only).
   * Mixed follows what is said: the picture shrinks to a card when a line has something to show (a number, a comparison,
   * steps, money, countries, years, a rating), goes graphics-only for a forceful line with a number or a comparison, and is
   * full screen on the hook and on plain talking. A line too short to settle keeps the frame it had, so the zoom never
   * flickers, and a long stretch of one frame changes on the next line said with force. */
  function footModesOf(p) {
    const f = p.footage,
      n = p.scenes.length,
      gfx = p.fx.graphic === "scene" || p.fx.graphic === "designed";
    const r = (f && f.reframe) || "full";
    let prev = "",
      run = 0;
    return p.scenes.map((s, i) => {
      let m = "full";
      if (r === "card") m = "card";
      else if (r === "mixed") {
        const said = s.text && s.text.trim(),
          sc = said && gfx ? sceneOf(s) : null,
          en = s.energy == null ? 0.5 : s.energy,
          data =
            !!sc &&
            !!(
              sc.num ||
              sc.compare ||
              (sc.items && sc.items.length >= 3) ||
              /\d/.test(sc.money || "") ||
              sc.flags.length ||
              sc.years.length >= 2 ||
              sc.showRating
            ),
          strong = !!sc && (sc.num || sc.compare) && en > 0.66;
        if (!said || s.type === "outro" || i === 0 || !gfx) m = "full";
        else if (strong && n > 3 && prev !== "graphics") m = "graphics";
        else if (data) m = "card";
        else if (run >= 3 && en > 0.55) m = prev === "full" ? "card" : "full";
        else m = prev === "card" && run < 2 ? "card" : "full";
        /* too short to settle: keep the frame the line before had */
        if (i > 0 && s.dur < 1.4 && prev && m !== prev) m = prev;
      }
      run = m === prev ? run + 1 : 1;
      prev = m;
      return m;
    });
  }
  function plan(sc, o = {}) {
    const p = plan0(sc, o);
    if (p.footage) {
      p.footage = Object.assign({}, p.footage, {
        gfx: p.fx.graphic === "scene" || p.fx.graphic === "designed",
      });
      footModesOf(p).forEach((m, i) => (p.scenes[i].footMode = m));
    }
    return p;
  }
  /* ---------- text layout (cached per scene) ---------- */
  function layout(ctx, s) {
    if (s.layout) return s.layout;
    const maxW = CARD_CAP
        ? CARD_CAP.maxW
        : TOP_LAYOUT
          ? W - 150
          : BOTTOM_LAYOUT
            ? W - 90
            : W - 130,
      maxH = CARD_CAP
        ? CARD_CAP.maxH
        : CAP_Y != null
          ? 330
          : TOP_LAYOUT
            ? 330
            : BOTTOM_LAYOUT
              ? 300
              : s.motif || s.gfx
                ? 620
                : 800,
      cy = CARD_CAP
        ? CARD_CAP.cy
        : CAP_Y != null
          ? H * CAP_Y
          : TOP_LAYOUT
            ? 300
            : BOTTOM_LAYOUT
              ? H * 0.8
              : s.motif || s.gfx || HAS_LOOK
                ? H * 0.58
                : H * 0.46;
    let size = CARD_CAP
        ? 54
        : TOP_LAYOUT
          ? 56
          : BOTTOM_LAYOUT
            ? 70
            : s.type === "hook" || s.type === "outro"
              ? 100
              : 84,
      lines,
      lh,
      space;
    for (;;) {
      ctx.font = faceFont(size);
      space = ctx.measureText(" ").width;
      lines = [];
      let cur = [],
        curW = 0;
      s.ws.forEach((w, i) => {
        const ww = ctx.measureText(w).width;
        if (cur.length && curW + space + ww > maxW) {
          lines.push({ items: cur, w: curW });
          cur = [];
          curW = 0;
        }
        curW += (cur.length ? space : 0) + ww;
        cur.push({ i, w, ww });
      });
      if (cur.length) lines.push({ items: cur, w: curW });
      lh = size * 1.16;
      if (
        (lines.length * lh <= maxH && lines.length <= 9) ||
        size <= (TOP_LAYOUT ? 30 : 40)
      )
        break;
      size -= 4;
    }
    const blockH = lines.length * lh,
      y0 = cy - blockH / 2 + size * 0.9,
      shiftX = CARD_CAP || CAP_Y == null ? 0 : (CAP_X - 0.5) * W;
    lines.forEach((ln, li) => {
      let x = Math.max(
        28,
        Math.min(W - 28 - ln.w, (W - ln.w) / 2 + shiftX),
      ); // never past the edge of the frame
      ln.items.forEach((it) => {
        it.x = x;
        it.y = y0 + li * lh;
        x += it.ww + space;
      });
    });
    return (s.layout = { size, lh, lines, blockH, y0 });
  }

  /* ---------- animated backgrounds (all pure functions of time) ---------- */
  function drawBg(ctx, p, t, s) {
    const th = p.theme,
      light = lum(th.bg) > 0.6,
      tint = s.index % 2 ? th.ac2 : th.ac;
    ctx.fillStyle = th.bg;
    ctx.fillRect(-20, -20, W + 40, H + 40);
    const a = light ? 0.55 : 1;
    switch (th.style) {
      case "orbs":
        for (let k = 0; k < 3; k++) {
          const cx =
            W * (0.15 + 0.7 * frac(k * 0.37 + p.seed * 0.001)) +
            Math.sin(t * 0.45 + k * 2.1) * 130;
          const cy = H * (0.2 + 0.28 * k) + Math.cos(t * 0.38 + k) * 150,
            r = 520;
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
          g.addColorStop(0, rgba(k === 1 ? th.ac2 : tint, 0.5 * a));
          g.addColorStop(1, rgba(tint, 0));
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, W, H);
        }
        break;
      case "grid":
        {
          ctx.strokeStyle = rgba(th.fg, 0.07);
          ctx.lineWidth = 1.5;
          const off = (t * 50) % 80;
          ctx.beginPath();
          for (let y = -80 + off; y < H; y += 80) {
            ctx.moveTo(0, y);
            ctx.lineTo(W, y);
          }
          for (let x = 0; x < W; x += 80) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, H);
          }
          ctx.stroke();
          const g = ctx.createRadialGradient(
            W / 2,
            H * 0.95,
            0,
            W / 2,
            H * 0.95,
            720,
          );
          g.addColorStop(0, rgba(tint, 0.45 * a));
          g.addColorStop(1, rgba(tint, 0));
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, W, H);
        }
        break;
      case "rays":
        ctx.save();
        ctx.translate(W / 2, H * 0.45);
        for (let i = 0; i < 14; i++) {
          const ang = (i * Math.PI * 2) / 14 + t * 0.15;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(ang) * 1700, Math.sin(ang) * 1700);
          ctx.lineTo(Math.cos(ang + 0.13) * 1700, Math.sin(ang + 0.13) * 1700);
          ctx.closePath();
          ctx.fillStyle = rgba(i % 2 ? th.ac2 : tint, 0.13 * a);
          ctx.fill();
        }
        ctx.restore();
        break;
      case "rays": {
        /* light rays turning slowly from the top of the screen, with a few drifting rings */
        ctx.save();
        ctx.translate(W / 2, H * 0.3);
        const n = 14,
          rot = t * 0.05;
        for (let i = 0; i < n; i++) {
          const a0 = rot + (i / n) * Math.PI * 2,
            a1 = a0 + (Math.PI * 2) / n / 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a0) * 1600, Math.sin(a0) * 1600);
          ctx.lineTo(Math.cos(a1) * 1600, Math.sin(a1) * 1600);
          ctx.closePath();
          ctx.fillStyle = rgba(th.fg, light ? 0.07 : 0.06);
          ctx.fill();
        }
        ctx.restore();
        for (let k = 0; k < 7; k++) {
          const x = W * frac(k * 0.37 + p.seed * 0.0007),
            y = H * (0.1 + 0.8 * frac(k * 0.61 + 0.3 + t * 0.012 * (k % 2 ? 1 : -1))),
            r = 16 + (k % 3) * 10;
          ctx.strokeStyle = rgba(th.fg, 0.12);
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, 6.3);
          ctx.stroke();
        }
        break;
      }
      case "dots":
        for (let y = 24; y < H; y += 48)
          for (let x = 24; x < W; x += 48) {
            const r =
              3 + 6 * (0.5 + 0.5 * Math.sin(x * 0.012 + y * 0.009 - t * 1.7));
            ctx.fillStyle = rgba(tint, 0.2 * a);
            ctx.beginPath();
            ctx.arc(x, y, r, 0, 6.3);
            ctx.fill();
          }
        break;
      case "scan":
        {
          ctx.fillStyle = rgba(th.fg, 0.035);
          for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 2);
          const by = ((t * 240) % (H + 260)) - 130,
            g = ctx.createLinearGradient(0, by - 130, 0, by + 130);
          g.addColorStop(0, rgba(tint, 0));
          g.addColorStop(0.5, rgba(tint, 0.22 * a));
          g.addColorStop(1, rgba(tint, 0));
          ctx.fillStyle = g;
          ctx.fillRect(0, by - 130, W, 260);
          const gl = Math.floor(t * 8);
          for (let k = 0; k < 4; k++) {
            const r = rnd(gl * 7 + k);
            if (r > 0.55) {
              ctx.fillStyle = rgba(th.ac2, 0.12 * a);
              ctx.fillRect(
                0,
                r * H,
                W * (0.2 + rnd(gl + k) * 0.6),
                10 + rnd(k + gl * 3) * 26,
              );
            }
          }
        }
        break;
      case "waves":
        for (let k = 0; k < 4; k++) {
          ctx.beginPath();
          ctx.moveTo(0, H);
          for (let x = 0; x <= W; x += 12)
            ctx.lineTo(
              x,
              H * 0.72 +
                k * 64 +
                Math.sin(x * 0.011 + t * 1.2 + k * 1.3) * (34 + k * 6),
            );
          ctx.lineTo(W, H);
          ctx.closePath();
          ctx.fillStyle = rgba(k % 2 ? th.ac2 : tint, (0.12 + 0.04 * k) * a);
          ctx.fill();
        }
        break;
      case "confetti":
        for (let i = 0; i < 44; i++) {
          const sx = rnd(i + 1),
            sy = rnd(i + 50),
            sp = 40 + rnd(i + 90) * 90,
            size = 10 + rnd(i + 7) * 14;
          const x = sx * W + Math.sin(t * 0.8 + i) * 36,
            y = ((sy * H + t * sp) % (H + 80)) - 40;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(t * (rnd(i + 3) - 0.5) * 3 + i);
          ctx.fillStyle = rgba(
            i % 3 === 0 ? th.ac2 : i % 3 === 1 ? tint : th.fg,
            i % 3 === 2 ? 0.1 : 0.4 * a,
          );
          ctx.fillRect(-size / 2, -size / 4, size, size / 2);
          ctx.restore();
        }
        break;
    }
    const v = ctx.createRadialGradient(
      W / 2,
      H / 2,
      H * 0.3,
      W / 2,
      H / 2,
      H * 0.75,
    );
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, light ? "rgba(0,0,0,.08)" : "rgba(0,0,0,.4)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
  }

  /* ---------- particles ---------- */
  /* ---------- template looks: decoration and a live countdown that give each template its look ---------- */
  /* Numbers in a scene's text become stat tiles: "312 sign-ups at $29 a month" → 312 SIGN-UPS, $29 A. */
  function statsOf(s) {
    if (s.stats) return s.stats;
    const out = [],
      re = /([$€£]?\d[\d,]*(?:\.\d+)?(?:\s?%|[kKmMx]\b)?)/g,
      skip = /^(a|an|the|of|per|in|to|and|for|at|on|is|are|was|by)$/i;
    let m;
    while ((m = re.exec(s.text)) && out.length < 3) {
      const rest = s.text
        .slice(m.index + m[1].length)
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w.replace(/[^A-Za-z-]/g, ""))
        .filter(Boolean);
      const lab = rest.find((w) => !skip.test(w)) || "";
      out.push({ v: m[1].trim(), l: lab.toUpperCase().slice(0, 10) });
    }
    return (s.stats = out);
  }
  const clockText = (sec) => {
    const n = Math.max(0, Math.ceil(sec));
    return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
  };
  function num(ctx, text, x, y, size, color, align, family, weight) {
    ctx.save();
    ctx.font = `${weight || "800"} ${size}px ${family || FONT}`;
    ctx.textAlign = align || "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }
  function halftone(ctx, cx, cy, r, color, step) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, 6.3);
    ctx.clip();
    ctx.fillStyle = color;
    for (let y = cy - r; y <= cy + r; y += step)
      for (let x = cx - r; x <= cx + r; x += step) {
        const d = Math.hypot(x - cx, y - cy) / r;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.4, (step / 2) * (1 - d * 0.6)), 0, 6.3);
        ctx.fill();
      }
    ctx.restore();
  }
  function ring(ctx, cx, cy, r, color, width, frac0) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + 6.2832 * frac0);
    ctx.stroke();
    ctx.restore();
  }
  function label(ctx, text, x, y, size, color, align, font, spacing) {
    ctx.save();
    ctx.font = `700 ${size}px ${font || MONO}`;
    ctx.textAlign = align || "left";
    ctx.textBaseline = "alphabetic";
    if (spacing && "letterSpacing" in ctx) ctx.letterSpacing = spacing + "px";
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }
  function ticker(ctx, text, y, h, t, bg, fg, size, speed) {
    ctx.save();
    ctx.fillStyle = bg;
    ctx.fillRect(0, y, W, h);
    ctx.beginPath();
    ctx.rect(0, y, W, h);
    ctx.clip();
    ctx.font = `700 ${size}px ${MONO}`;
    ctx.fillStyle = fg;
    ctx.textBaseline = "middle";
    const unit = text + "     ",
      w = ctx.measureText(unit).width || 1,
      off = (t * speed) % w;
    for (let x = -off; x < W; x += w) ctx.fillText(unit, x, y + h / 2);
    ctx.restore();
  }
  /* The decoration and centrepiece (a live countdown) that give each template its look. Drawn behind the words. */
  function drawLook(ctx, p, t, s) {
    const th = p.theme,
      look = th.look;
    if (!look) return;
    const n = p.scenes.length,
      idx = s.index,
      no =
        String(idx + 1).padStart(2, "0") + " / " + String(n).padStart(2, "0"),
      handle = "@" + p.handle,
      left = p.duration - t,
      clock = clockText(left),
      done = clamp(t / p.duration),
      stats = statsOf(s),
      cx = W / 2,
      cy = 262;
    ctx.save();
    ctx.textAlign = "left";
    switch (look) {
      case "minimal": {
        num(ctx, clock, cx, cy, 190, rgba(th.fg, 0.92), "center", FONT, "200");
        label(
          ctx,
          "REMAINING",
          cx,
          cy + 112,
          20,
          rgba(th.fg, 0.45),
          "center",
          MONO,
          6,
        );
        ctx.fillStyle = th.ac;
        ctx.fillRect(cx - 28, cy + 134, 56, 5);
        label(ctx, no, 56, H - 150, 22, rgba(th.fg, 0.5), "left", MONO, 3);
        stats.forEach((st, i) => {
          const x = 56 + i * 210;
          ctx.fillStyle = rgba(th.fg, 0.15);
          ctx.fillRect(x, H - 330, 1.5, 90);
          num(ctx, st.v, x + 18, H - 300, 44, th.fg, "left", FONT, "300");
          label(
            ctx,
            st.l,
            x + 18,
            H - 252,
            16,
            rgba(th.fg, 0.5),
            "left",
            MONO,
            3,
          );
        });
        break;
      }
      case "luxury": {
        ctx.strokeStyle = rgba(th.ac, 0.85);
        ctx.lineWidth = 2;
        ctx.strokeRect(34, 34, W - 68, H - 68);
        ctx.strokeStyle = rgba(th.ac, 0.4);
        ctx.lineWidth = 1;
        ctx.strokeRect(50, 50, W - 100, H - 100);
        [
          [34, 34],
          [W - 34, 34],
          [34, H - 34],
          [W - 34, H - 34],
        ].forEach(([x, y]) => {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = th.ac;
          ctx.fillRect(-7, -7, 14, 14);
          ctx.restore();
        });
        label(
          ctx,
          "· EXCLUSIVE ·",
          cx,
          118,
          22,
          rgba(th.ac, 0.9),
          "center",
          SERIF,
          8,
        );
        /* gold clock face */
        const r = 104;
        const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, r);
        g.addColorStop(0, "#1a1408");
        g.addColorStop(1, "#0c0a08");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, 6.3);
        ctx.fill();
        ring(ctx, cx, cy, r, th.ac, 4, 1);
        ring(ctx, cx, cy, r - 12, rgba(th.ac, 0.4), 1.5, 1);
        for (let i = 0; i < 60; i++) {
          const a = (i / 60) * 6.2832,
            l = i % 5 ? 6 : 14;
          ctx.strokeStyle = rgba(th.ac, i % 5 ? 0.5 : 0.95);
          ctx.lineWidth = i % 5 ? 1 : 2.5;
          ctx.beginPath();
          ctx.moveTo(cx + Math.sin(a) * (r - 14), cy - Math.cos(a) * (r - 14));
          ctx.lineTo(
            cx + Math.sin(a) * (r - 14 - l),
            cy - Math.cos(a) * (r - 14 - l),
          );
          ctx.stroke();
        }
        ring(ctx, cx, cy, r - 6, "#d94b3d", 5, 1 - done);
        num(ctx, clock, cx, cy - 4, 56, th.fg, "center", SERIF, "italic 600");
        label(
          ctx,
          "MINUTES",
          cx,
          cy + 34,
          14,
          rgba(th.ac, 0.85),
          "center",
          SERIF,
          5,
        );
        if (idx > 0) {
          ctx.fillStyle = "#b3261e";
          ctx.beginPath();
          ctx.arc(W - 120, cy + 70, 34, 0, 6.3);
          ctx.fill();
          ctx.strokeStyle = "#f3e7c9";
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(W - 136, cy + 70);
          ctx.lineTo(W - 124, cy + 82);
          ctx.lineTo(W - 102, cy + 56);
          ctx.stroke();
        }
        stats.forEach((st, i) => {
          const y = H - 320 + i * 44;
          ctx.strokeStyle = rgba(th.ac, 0.35);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(110, y + 12);
          ctx.lineTo(W - 110, y + 12);
          ctx.stroke();
          label(
            ctx,
            st.l || "FIGURE",
            110,
            y,
            22,
            rgba(th.fg, 0.75),
            "left",
            SERIF,
            3,
          );
          label(ctx, st.v, W - 110, y, 28, th.ac, "right", SERIF, 1);
        });
        break;
      }
      case "brutal": {
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, W, 14);
        ctx.fillRect(0, H - 14, W, 14);
        ctx.fillRect(0, 0, 14, H);
        ctx.fillRect(W - 14, 0, 14, H);
        ticker(
          ctx,
          `IDEA_${String(idx + 1).padStart(2, "0")}.TXT /// LIVE TEST /// ${handle.toUpperCase()} ///`,
          14,
          36,
          t,
          th.ac2,
          "#fff",
          18,
          60,
        );
        /* yellow sticky with the hook */
        ctx.save();
        ctx.translate(210, cy + 4);
        ctx.rotate(-0.04);
        ctx.fillStyle = "#000";
        ctx.fillRect(-150 + 8, -80 + 8, 300, 160);
        ctx.fillStyle = th.ac;
        ctx.fillRect(-150, -80, 300, 160);
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 5;
        ctx.strokeRect(-150, -80, 300, 160);
        const hook = p.scenes[0].text.toUpperCase().split(/\s+/).slice(0, 8);
        for (let i = 0; i < 4; i++) {
          const line = hook.slice(i * 2, i * 2 + 2).join(" ");
          if (line)
            num(ctx, line, -130, -52 + i * 38, 30, "#000", "left", FONT, "900");
        }
        ctx.restore();
        /* blue countdown box */
        ctx.fillStyle = "#000";
        ctx.fillRect(402 + 8, cy - 40 + 8, 262, 110);
        ctx.fillStyle = "#fff";
        ctx.fillRect(402, cy - 40, 262, 110);
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 5;
        ctx.strokeRect(402, cy - 40, 262, 110);
        num(ctx, clock, 533, cy + 16, 84, th.ac2, "center", MONO, "700");
        ctx.fillStyle = th.ac2;
        ctx.fillRect(402, cy + 70, 262 * (1 - done), 6);
        /* data table */
        const rows = stats.length ? stats : [{ v: no, l: "SCENE" }];
        rows.forEach((st, i) => {
          const y = H - 330 + i * 52;
          ctx.fillStyle = "#fff";
          ctx.fillRect(56, y, W - 112, 52);
          ctx.strokeStyle = "#000";
          ctx.lineWidth = 4;
          ctx.strokeRect(56, y, W - 112, 52);
          label(ctx, st.l || "VALUE", 76, y + 35, 22, "#000", "left", MONO, 2);
          ctx.fillStyle = i === rows.length - 1 ? "#ff3b00" : "#000";
          ctx.fillRect(W - 230, y, 174, 52);
          label(ctx, st.v, W - 143, y + 36, 28, "#fff", "center", MONO, 1);
        });
        ctx.save();
        ctx.translate(W - 120, H - 400);
        ctx.rotate(0.2 + Math.sin(t * 1.4) * 0.05);
        ctx.fillStyle = th.ac2;
        ctx.beginPath();
        ctx.arc(0, 0, 54, 0, 6.3);
        ctx.fill();
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 4;
        ctx.stroke();
        label(ctx, "NO CODE", 0, -4, 20, "#fff", "center", MONO, 1);
        label(ctx, "YET.", 0, 22, 20, "#fff", "center", MONO, 1);
        ctx.restore();
        break;
      }
      case "collage": {
        const wob = Math.sin(t * 0.7) * 0.006;
        ctx.save();
        ctx.translate(cx, H * 0.58);
        ctx.rotate(-0.03 + wob);
        ctx.fillStyle = "rgba(0,0,0,0.18)";
        ctx.fillRect(-W * 0.43 + 10, -H * 0.2 + 12, W * 0.86, H * 0.4);
        ctx.fillStyle = "#f7f1e6";
        ctx.fillRect(-W * 0.43, -H * 0.2, W * 0.86, H * 0.4);
        ctx.restore();
        /* halftone circle with the countdown */
        ctx.fillStyle = "#f7f1e6";
        ctx.beginPath();
        ctx.arc(cx, cy, 112, 0, 6.3);
        ctx.fill();
        halftone(ctx, cx, cy, 108, "rgba(30,30,30,0.5)", 9);
        ctx.fillStyle = "#f7f1e6";
        ctx.beginPath();
        ctx.arc(cx, cy, 70, 0, 6.3);
        ctx.fill();
        ctx.strokeStyle = th.fg;
        ctx.lineWidth = 3;
        ctx.stroke();
        num(ctx, clock, cx, cy + 2, 54, th.fg, "center", SERIF, "800");
        [
          [90, 150, -0.5],
          [W - 90, 150, 0.5],
          [90, H - 170, 0.45],
        ].forEach(([x, y, r]) => {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(r);
          ctx.fillStyle = "rgba(245,197,24,0.78)";
          ctx.fillRect(-60, -16, 120, 32);
          ctx.restore();
        });
        stats.forEach((st, i) => {
          ctx.save();
          ctx.translate(150 + i * 200, H - 300 + (i % 2) * 14);
          ctx.rotate((i - 1) * 0.07);
          ctx.fillStyle = "#222";
          ctx.fillRect(-88 + 5, -34 + 5, 176, 68);
          ctx.fillStyle = [th.ac, "#fff", th.ac2][i % 3];
          ctx.fillRect(-88, -34, 176, 68);
          num(
            ctx,
            st.v,
            0,
            -6,
            34,
            i % 3 === 2 ? "#fff" : "#1e1e1e",
            "center",
            SERIF,
            "800",
          );
          label(
            ctx,
            st.l,
            0,
            24,
            14,
            i % 3 === 2 ? "#fff" : "#444",
            "center",
            SERIF,
            2,
          );
          ctx.restore();
        });
        label(
          ctx,
          "FIG. " + (idx + 1),
          60,
          H - 100,
          22,
          th.fg,
          "left",
          SERIF,
          2,
        );
        break;
      }
      case "wash": {
        /* stamp ring with the countdown */
        ctx.strokeStyle = rgba(th.ac, 0.65);
        ctx.lineWidth = 4;
        ctx.setLineDash([3, 9]);
        ctx.beginPath();
        ctx.arc(cx, cy, 112, 0, 6.3);
        ctx.stroke();
        ctx.setLineDash([]);
        const wg = ctx.createRadialGradient(cx, cy, 10, cx, cy, 100);
        wg.addColorStop(0, rgba(th.ac2, 0.5));
        wg.addColorStop(1, rgba(th.ac, 0.12));
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.arc(cx, cy, 100, 0, 6.3);
        ctx.fill();
        ring(ctx, cx, cy, 100, rgba(th.ac, 0.85), 5, 1 - done);
        num(ctx, clock, cx, cy, 62, th.fg, "center", SERIF, "italic 500");
        ctx.strokeStyle = rgba(th.ac2, 0.7);
        ctx.lineWidth = 7;
        ctx.lineCap = "round";
        ctx.beginPath();
        for (let x = 80; x <= W - 80; x += 8) {
          const y = H * 0.83 + Math.sin(x * 0.045 + t * 1.3) * 9;
          if (x === 80) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        stats.forEach((st, i) => {
          const x = 120 + i * 220,
            y = H - 320 + (i % 2) * 22;
          num(
            ctx,
            st.v,
            x,
            y,
            40,
            rgba(th.fg, 0.9),
            "center",
            SERIF,
            "italic 500",
          );
          ctx.strokeStyle = rgba(i % 2 ? th.ac2 : th.ac, 0.7);
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(x - 60, y + 30);
          ctx.quadraticCurveTo(x, y + 40, x + 60, y + 28);
          ctx.stroke();
          label(
            ctx,
            st.l.toLowerCase(),
            x,
            y + 60,
            18,
            rgba(th.fg, 0.6),
            "center",
            SERIF,
            1,
          );
        });
        for (let i = 0; i < 40; i++) {
          ctx.fillStyle = rgba(th.fg, 0.05 + rnd(i) * 0.06);
          ctx.fillRect(rnd(i + 5) * W, rnd(i + 9) * H, 2, 2);
        }
        break;
      }
      case "news": {
        const pulse = 0.55 + 0.45 * Math.sin(t * 5);
        ctx.fillStyle = th.ac;
        ctx.fillRect(48, 128, 124, 46);
        ctx.fillStyle = rgba("#ffffff", pulse);
        ctx.beginPath();
        ctx.arc(72, 151, 7, 0, 6.3);
        ctx.fill();
        label(ctx, "LIVE", 90, 161, 28, "#fff", "left", FONT, 1);
        label(
          ctx,
          "BREAKING",
          W - 48,
          161,
          24,
          rgba("#fff", 0.7),
          "right",
          MONO,
          3,
        );
        /* countdown card */
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(48, 205, 250, 150);
        label(ctx, "COUNTDOWN", 66, 238, 18, "#475569", "left", MONO, 3);
        ctx.fillStyle = th.ac;
        ctx.fillRect(66, 254, 214, 84);
        num(ctx, clock, 173, 297, 70, "#fff", "center", FONT, "900");
        /* stat boxes */
        const boxes = stats.length ? stats : [{ v: no, l: "SCENE" }];
        boxes.forEach((st, i) => {
          const x = 326 + i * 118;
          ctx.fillStyle = "#f8fafc";
          ctx.fillRect(x, 205, 108, 150);
          ctx.fillStyle = th.ac;
          ctx.fillRect(x, 205, 108, 6);
          num(
            ctx,
            st.v,
            x + 54,
            280,
            st.v.length > 4 ? 28 : 36,
            "#0f172a",
            "center",
            FONT,
            "900",
          );
          label(ctx, st.l, x + 54, 330, 15, "#475569", "center", MONO, 2);
        });
        ctx.fillStyle = th.ac;
        ctx.fillRect(0, H - 290, W, 64);
        label(
          ctx,
          "BREAKING · " + no,
          40,
          H - 248,
          28,
          "#fff",
          "left",
          FONT,
          2,
        );
        ticker(
          ctx,
          `${handle.toUpperCase()} • FULL STORY IN THE CAPTION • FOLLOW FOR MORE •`,
          H - 226,
          56,
          t,
          "#f8fafc",
          "#0f172a",
          22,
          90,
        );
        break;
      }
      case "hud": {
        ctx.strokeStyle = th.ac;
        ctx.lineWidth = 4;
        const L = 70,
          m = 44;
        [
          [m, m, 1, 1],
          [W - m, m, -1, 1],
          [m, H - m, 1, -1],
          [W - m, H - m, -1, -1],
        ].forEach(([x, y, dx, dy]) => {
          ctx.beginPath();
          ctx.moveTo(x + dx * L, y);
          ctx.lineTo(x, y);
          ctx.lineTo(x, y + dy * L);
          ctx.stroke();
        });
        const sy = ((t * 260) % (H - 2 * m)) + m;
        const g = ctx.createLinearGradient(0, sy - 30, 0, sy);
        g.addColorStop(0, rgba(th.ac, 0));
        g.addColorStop(1, rgba(th.ac, 0.22));
        ctx.fillStyle = g;
        ctx.fillRect(m, sy - 30, W - 2 * m, 30);
        label(
          ctx,
          "HUD // " + no,
          72,
          150,
          20,
          rgba(th.ac2, 0.9),
          "left",
          MONO,
          2,
        );
        label(
          ctx,
          "T+" + t.toFixed(1) + "s",
          W - 72,
          150,
          20,
          rgba(th.ac2, 0.9),
          "right",
          MONO,
          2,
        );
        /* T-minus ring */
        ctx.setLineDash([10, 14]);
        ctx.lineDashOffset = -t * 30;
        ctx.strokeStyle = rgba(th.ac, 0.55);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, 118, 0, 6.3);
        ctx.stroke();
        ctx.setLineDash([]);
        ring(ctx, cx, cy, 100, rgba(th.ac, 0.25), 8, 1);
        ring(ctx, cx, cy, 100, th.ac2, 8, 1 - done);
        label(
          ctx,
          "T-MINUS",
          cx,
          cy - 34,
          16,
          rgba(th.ac2, 0.9),
          "center",
          MONO,
          4,
        );
        num(ctx, clock, cx, cy + 8, 56, th.fg, "center", MONO, "700");
        label(
          ctx,
          "SEC " + String(Math.ceil(left)).padStart(3, "0"),
          cx,
          cy + 56,
          14,
          rgba(th.ac, 0.9),
          "center",
          MONO,
          3,
        );
        /* signal bars */
        const bars = stats.length ? stats.length * 3 : 8;
        for (let i = 0; i < bars; i++) {
          const h = 30 + 70 * (0.5 + 0.5 * Math.sin(t * 2 + i * 1.3 + idx));
          ctx.fillStyle = rgba(i % 3 === 0 ? th.ac2 : th.ac, 0.75);
          ctx.fillRect(90 + i * 26, H - 190 - h, 16, h);
        }
        stats.forEach((st, i) => {
          const x = W - 90 - (stats.length - i) * 150;
          label(
            ctx,
            st.l || "VALUE",
            x,
            H - 250,
            14,
            rgba(th.ac2, 0.8),
            "left",
            MONO,
            2,
          );
          num(ctx, st.v, x, H - 215, 34, th.fg, "left", MONO, "700");
        });
        break;
      }
      case "comic": {
        /* thick panel border, halftone corners, a starburst with the countdown, speech-bubble stats */
        ctx.strokeStyle = "#111";
        ctx.lineWidth = 16;
        ctx.strokeRect(18, 18, W - 36, H - 36);
        halftone(ctx, 0, 0, 260, "rgba(229,55,43,0.35)", 14);
        halftone(ctx, W, H, 300, "rgba(37,99,235,0.3)", 14);
        const spikes = 14,
          pulse = 1 + 0.04 * Math.sin(t * 6);
        ctx.beginPath();
        for (let i = 0; i < spikes * 2; i++) {
          const a = (i / (spikes * 2)) * 6.2832 + t * 0.2,
            r = (i % 2 ? 100 : 142) * pulse;
          ctx[i ? "lineTo" : "moveTo"](
            cx + Math.cos(a) * r,
            cy + Math.sin(a) * r,
          );
        }
        ctx.closePath();
        ctx.fillStyle = "#111";
        ctx.save();
        ctx.translate(7, 7);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = th.ac;
        ctx.fill();
        ctx.strokeStyle = "#111";
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.save();
        ctx.lineWidth = 9;
        ctx.strokeStyle = "#111";
        ctx.font = `900 72px ${FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.strokeText(clock, cx, cy + 2);
        ctx.fillStyle = "#fff";
        ctx.fillText(clock, cx, cy + 2);
        ctx.restore();
        label(ctx, "TICK TOCK!", cx, cy - 96, 22, "#111", "center", FONT, 3);
        stats.forEach((st, i) => {
          const x = 130 + i * 230,
            y = H - 320 + (i % 2) * 20;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate((i - 1) * 0.05);
          ctx.fillStyle = "#111";
          rr(ctx, -92 + 6, -44 + 6, 184, 88, 22);
          ctx.fill();
          ctx.fillStyle = "#fff";
          rr(ctx, -92, -44, 184, 88, 22);
          ctx.fill();
          ctx.strokeStyle = "#111";
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-30, 44);
          ctx.lineTo(-52, 74);
          ctx.lineTo(-4, 44);
          ctx.fillStyle = "#fff";
          ctx.fill();
          ctx.stroke();
          num(ctx, st.v, 0, -8, 40, "#111", "center", FONT, "900");
          label(ctx, st.l, 0, 30, 16, "#444", "center", FONT, 2);
          ctx.restore();
        });
        break;
      }
      case "neon": {
        /* glowing tube frame, neon digits, outlined pills */
        const glow = (color, blur) => {
          ctx.shadowColor = color;
          ctx.shadowBlur = blur;
        };
        ctx.save();
        glow(th.ac, 24);
        ctx.strokeStyle = th.ac;
        ctx.lineWidth = 6;
        rr(ctx, 40, 40, W - 80, H - 80, 46);
        ctx.stroke();
        glow(th.ac2, 18);
        ctx.strokeStyle = th.ac2;
        ctx.lineWidth = 3;
        rr(ctx, 60, 60, W - 120, H - 120, 34);
        ctx.stroke();
        const flick = 0.85 + 0.15 * Math.sin(t * 17) * Math.sin(t * 3.1);
        ctx.globalAlpha = flick;
        glow(th.ac, 30);
        ctx.font = `800 120px ${FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.strokeStyle = th.ac;
        ctx.lineWidth = 5;
        ctx.strokeText(clock, cx, cy);
        ctx.fillStyle = rgba("#ffffff", 0.9);
        ctx.fillText(clock, cx, cy);
        ctx.globalAlpha = 1;
        glow(th.ac2, 14);
        ctx.strokeStyle = th.ac2;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx - 120, cy + 86);
        ctx.lineTo(cx - 120 + 240 * (1 - done), cy + 86);
        ctx.stroke();
        stats.forEach((st, i) => {
          const x = 70 + i * 205,
            c = i % 2 ? th.ac2 : th.ac;
          glow(c, 14);
          ctx.strokeStyle = c;
          ctx.lineWidth = 3.5;
          rr(ctx, x, H - 330, 190, 104, 28);
          ctx.stroke();
          ctx.shadowBlur = 0;
          num(ctx, st.v, x + 95, H - 292, 38, "#fff", "center", FONT, "800");
          label(ctx, st.l, x + 95, H - 246, 15, c, "center", MONO, 3);
        });
        ctx.restore();
        break;
      }
      case "glass": {
        /* drifting colour orbs under frosted-glass cards */
        [
          [th.ac, 0.4, 0.28, 280],
          [th.ac2, 0.7, 0.62, 320],
          ["#f472b6", 0.2, 0.82, 240],
        ].forEach(([c, fx, fy, r], i) => {
          const x = W * fx + Math.sin(t * 0.5 + i * 2) * 60,
            y = H * fy + Math.cos(t * 0.4 + i) * 70,
            g = ctx.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, rgba(c, 0.55));
          g.addColorStop(1, rgba(c, 0));
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, W, H);
        });
        const card = (x, y, w, h, r, a) => {
          rr(ctx, x, y, w, h, r);
          ctx.fillStyle = `rgba(255,255,255,${a})`;
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.28)";
          ctx.lineWidth = 2;
          ctx.stroke();
          const g = ctx.createLinearGradient(x, y, x, y + h * 0.5);
          g.addColorStop(0, "rgba(255,255,255,0.16)");
          g.addColorStop(1, "rgba(255,255,255,0)");
          rr(ctx, x, y, w, h * 0.5, r);
          ctx.fillStyle = g;
          ctx.fill();
        };
        card(60, 190, W - 120, 140, 40, 0.1);
        num(ctx, clock, cx, 262, 96, "#fff", "center", FONT, "700");
        label(
          ctx,
          "REMAINING",
          cx,
          312,
          16,
          "rgba(255,255,255,0.6)",
          "center",
          MONO,
          6,
        );
        ctx.fillStyle = rgba(th.ac2, 0.9);
        rr(ctx, 100, 336, (W - 200) * (1 - done), 6, 3);
        ctx.fill();
        card(48, 392, W - 96, 560, 54, 0.06);
        stats.forEach((st, i) => {
          const x = 60 + i * 206;
          card(x, H - 330, 190, 110, 30, 0.12);
          num(ctx, st.v, x + 95, H - 290, 40, "#fff", "center", FONT, "700");
          label(
            ctx,
            st.l,
            x + 95,
            H - 244,
            15,
            "rgba(255,255,255,0.65)",
            "center",
            MONO,
            3,
          );
        });
        break;
      }
      case "term": {
        /* a terminal window running the countdown */
        const x0 = 40,
          y0 = 130,
          w0 = W - 80,
          h0 = H - 340;
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        rr(ctx, x0 + 8, y0 + 10, w0, h0, 22);
        ctx.fill();
        ctx.fillStyle = "#0d1117";
        rr(ctx, x0, y0, w0, h0, 22);
        ctx.fill();
        ctx.strokeStyle = "#30363d";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#161b22";
        ctx.fillRect(x0 + 1, y0 + 1, w0 - 2, 52);
        ["#ff5f56", "#ffbd2e", "#27c93f"].forEach((c, i) => {
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.arc(x0 + 34 + i * 30, y0 + 27, 9, 0, 6.3);
          ctx.fill();
        });
        label(
          ctx,
          "~/studio — zsh",
          cx,
          y0 + 34,
          20,
          "#8b949e",
          "center",
          MONO,
          1,
        );
        label(
          ctx,
          "$ countdown --remaining",
          x0 + 30,
          y0 + 100,
          22,
          "#8b949e",
          "left",
          MONO,
          1,
        );
        num(ctx, clock, x0 + 30, cy + 30, 110, th.ac, "left", MONO, "700");
        label(
          ctx,
          "progress " +
            "█".repeat(Math.round(done * 16)) +
            "░".repeat(16 - Math.round(done * 16)),
          x0 + 30,
          cy + 120,
          20,
          th.ac2,
          "left",
          MONO,
          0,
        );
        stats.forEach((st, i) => {
          label(
            ctx,
            `> ${(st.l || "value").toLowerCase()} = ${st.v}`,
            x0 + 30,
            y0 + h0 - 110 + i * 34,
            24,
            i % 2 ? th.ac2 : th.fg,
            "left",
            MONO,
            0,
          );
        });
        if (Math.floor(t * 2) % 2 === 0) {
          ctx.fillStyle = th.ac;
          ctx.fillRect(x0 + 30, y0 + h0 - 38, 14, 26);
        }
        break;
      }
      case "notes": {
        /* grid paper with pinned sticky notes */
        ctx.strokeStyle = "rgba(60,90,160,0.12)";
        ctx.lineWidth = 1.5;
        for (let x = 0; x <= W; x += 48) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, H);
          ctx.stroke();
        }
        for (let y = 0; y <= H; y += 48) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(W, y);
          ctx.stroke();
        }
        const note = (x, y, w, h, rot, color) => {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(rot + Math.sin(t * 0.8 + x) * 0.006);
          ctx.fillStyle = "rgba(0,0,0,0.16)";
          ctx.fillRect(-w / 2 + 6, -h / 2 + 9, w, h);
          ctx.fillStyle = color;
          ctx.fillRect(-w / 2, -h / 2, w, h);
          ctx.fillStyle = "rgba(0,0,0,0.05)";
          ctx.fillRect(-w / 2, h / 2 - 22, w, 22);
          ctx.fillStyle = "#e11d48";
          ctx.beginPath();
          ctx.arc(0, -h / 2 + 12, 9, 0, 6.3);
          ctx.fill();
          ctx.restore();
        };
        note(cx, cy + 6, 300, 190, -0.03, "#ffd43b");
        num(
          ctx,
          clock,
          cx,
          cy + 14,
          96,
          th.fg,
          "center",
          th.face ? th.face[1] : FONT,
          "800",
        );
        ctx.strokeStyle = "#e11d48";
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.ellipse(
          cx,
          cy + 14,
          130,
          62,
          -0.04,
          0,
          6.3 * clamp((t - s.start) / 0.8, 0, 1),
        );
        ctx.stroke();
        stats.forEach((st, i) => {
          const colors = [th.ac2, "#8ecae6", "#b5e48c"];
          note(120 + i * 240, H - 290, 200, 130, (i - 1) * 0.07, colors[i % 3]);
          ctx.save();
          ctx.translate(120 + i * 240, H - 290);
          ctx.rotate((i - 1) * 0.07);
          num(
            ctx,
            st.v,
            0,
            -6,
            44,
            "#2b2b2b",
            "center",
            th.face ? th.face[1] : FONT,
            "800",
          );
          label(
            ctx,
            st.l.toLowerCase(),
            0,
            40,
            18,
            "#444",
            "center",
            th.face ? th.face[1] : FONT,
            1,
          );
          ctx.restore();
        });
        break;
      }
      case "vapor": {
        const hy = H * 0.7,
          sg = ctx.createLinearGradient(0, hy - 360, 0, hy);
        sg.addColorStop(0, "#ffd166");
        sg.addColorStop(1, "#f472b6");
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, W, hy);
        ctx.clip();
        ctx.fillStyle = sg;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.arc(cx, hy - 20, 250, 0, 6.3);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = "#1b0a28";
        ctx.fillRect(0, hy, W, H - hy);
        ctx.strokeStyle = rgba(th.ac, 0.8);
        ctx.lineWidth = 2;
        for (let i = -8; i <= 8; i++) {
          ctx.beginPath();
          ctx.moveTo(cx + i * 22, hy);
          ctx.lineTo(cx + i * 150, H);
          ctx.stroke();
        }
        for (let k = 0; k < 8; k++) {
          const f = frac(k / 8 + t * 0.18),
            y = hy + f * f * (H - hy);
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(W, y);
          ctx.stroke();
        }
        /* title bar and the countdown window */
        ctx.fillStyle = "#c0c0d8";
        ctx.fillRect(40, 130, W - 80, 44);
        ctx.fillStyle = th.ac2;
        ctx.fillRect(40, 130, W - 80, 6);
        label(ctx, "validate.exe", 60, 162, 22, "#1b0a28", "left", MONO, 1);
        ["#f472b6", "#14b8a6", "#fde047"].forEach((c, i) => {
          ctx.fillStyle = c;
          ctx.fillRect(W - 60 - i * 30, 142, 20, 20);
        });
        ctx.fillStyle = "#c0c0d8";
        ctx.fillRect(cx - 130, 200, 260, 120);
        ctx.fillStyle = "#1b0a28";
        ctx.fillRect(cx - 120, 212, 240, 96);
        num(ctx, clock, cx, 262, 76, th.ac, "center", MONO, "700");
        /* VALIDATED dialog on later scenes */
        if (idx > 0) {
          const y = hy + 70;
          ctx.fillStyle = "#c0c0d8";
          ctx.fillRect(cx - 190, y, 380, 110);
          ctx.fillStyle = th.ac;
          ctx.fillRect(cx - 190, y, 380, 26);
          label(
            ctx,
            "VALIDATED",
            cx - 176,
            y + 19,
            16,
            "#fff",
            "left",
            MONO,
            2,
          );
          ctx.fillStyle = "#14b8a6";
          ctx.beginPath();
          ctx.arc(cx - 140, y + 68, 22, 0, 6.3);
          ctx.fill();
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(cx - 150, y + 68);
          ctx.lineTo(cx - 142, y + 77);
          ctx.lineTo(cx - 128, y + 58);
          ctx.stroke();
          const txt = stats.map((x) => x.v).join(" · ") || "ALL SYSTEMS GO";
          label(
            ctx,
            txt.slice(0, 24),
            cx - 100,
            y + 76,
            20,
            "#1b0a28",
            "left",
            MONO,
            1,
          );
        }
        break;
      }
    }
    ctx.restore();
  }

  function drawParticles(ctx, p, t, st) {
    const th = p.theme,
      kind = p.fx.particles;
    if (kind === "none") return;
    if (kind === "sparkles") {
      for (let i = 0; i < 18; i++) {
        const x = rnd(i + 1) * W,
          y = (((rnd(i + 40) * H - t * (30 + rnd(i + 9) * 50)) % H) + H) % H,
          tw = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.7);
        ctx.fillStyle = rgba(i % 2 ? th.ac2 : th.fg, 0.25 + 0.55 * tw);
        star(ctx, x, y, 5 + rnd(i + 3) * 12 * tw);
      }
    } else if (kind === "confetti") {
      if (st > 1.6) return;
      const e = easeOutCubic(clamp(st / 1.3)),
        fade = 1 - clamp((st - 0.9) / 0.7);
      for (let i = 0; i < 34; i++) {
        const ang = rnd(i + 5) * 6.283,
          dist = (140 + rnd(i + 70) * 420) * e,
          x = W / 2 + Math.cos(ang) * dist,
          y = H * 0.46 + Math.sin(ang) * dist * 0.8 + e * e * 120;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(st * (rnd(i) - 0.5) * 12);
        ctx.fillStyle = rgba([th.ac, th.ac2, th.fg][i % 3], 0.9 * fade);
        ctx.fillRect(-7, -3.5, 14, 7);
        ctx.restore();
      }
    } else if (kind === "squares") {
      for (let i = 0; i < 26; i++) {
        const sz = 14 + rnd(i + 3) * 30,
          x = rnd(i + 1) * W + Math.sin(t * 0.4 + i) * 26,
          y =
            ((((rnd(i + 40) * H - t * (14 + rnd(i + 9) * 26)) % (H + 80)) +
              H +
              80) %
              (H + 80)) -
            40;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * (rnd(i + 5) - 0.5) * 0.9 + i);
        ctx.fillStyle = rgba(i % 2 ? th.ac : th.ac2, 0.16 + 0.22 * rnd(i + 12));
        ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
        ctx.restore();
      }
    } else if (kind === "matrix") {
      ctx.save();
      ctx.font = `700 22px ${MONO}`;
      ctx.textBaseline = "top";
      const GL = "01ABCDEF<>/\\{}[]#$%&*+=アイウエオカキクケコ",
        cols = 26,
        cw = W / cols;
      for (let c = 0; c < cols; c++) {
        const sp = 140 + rnd(c + 3) * 260,
          len = 8 + Math.floor(rnd(c + 9) * 10),
          head = (t * sp + rnd(c + 1) * H * 2) % (H + len * 26);
        for (let j = 0; j < len; j++) {
          const y = head - j * 26;
          if (y < -26 || y > H) continue;
          const ch =
            GL[
              Math.floor(
                rnd(c * 31 + j * 7 + Math.floor(t * (j ? 4 : 12))) * GL.length,
              )
            ];
          ctx.fillStyle =
            j === 0 ? rgba(th.fg, 0.9) : rgba(th.ac, 0.55 * (1 - j / len));
          ctx.fillText(ch, c * cw + 6, y);
        }
      }
      ctx.restore();
    } else if (kind === "dust") {
      for (let i = 0; i < 50; i++) {
        const z = rnd(i + 3),
          x =
            (rnd(i + 1) * W + Math.sin(t * 0.3 + i) * 30 + t * (6 + z * 14)) %
            W,
          y = (((rnd(i + 40) * H - t * (8 + z * 18)) % H) + H) % H,
          r = 1 + z * 3.2,
          g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
        g.addColorStop(0, rgba(th.fg, 0.1 + 0.35 * z));
        g.addColorStop(1, rgba(th.fg, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r * 3, 0, 6.3);
        ctx.fill();
      }
    } else if (kind === "flow") {
      ctx.lineCap = "round";
      for (let i = 0; i < 70; i++) {
        const x = rnd(i + 1) * W + Math.sin(t * 0.5 + i) * 30,
          y = rnd(i + 40) * H + Math.cos(t * 0.4 + i * 1.3) * 30,
          ang =
            (vnoise(x * 0.004 + t * 0.15 + i * 0.01) +
              vnoise(y * 0.004 - t * 0.1 + 50)) *
            Math.PI *
            2,
          len = 34 + rnd(i + 7) * 40;
        ctx.strokeStyle = rgba(
          i % 3 ? th.ac2 : th.fg,
          0.16 + 0.26 * rnd(i + 5),
        );
        ctx.lineWidth = 2 + rnd(i + 11) * 2.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(
          x + Math.cos(ang) * len * 0.6,
          y + Math.sin(ang) * len * 0.6 + 10,
          x + Math.cos(ang) * len,
          y + Math.sin(ang) * len,
        );
        ctx.stroke();
      }
    } else if (kind === "rain") {
      ctx.lineCap = "round";
      for (let i = 0; i < 70; i++) {
        const sp = 900 + rnd(i + 3) * 500,
          x = ((rnd(i + 1) * (W + 300) + t * 160) % (W + 300)) - 150,
          y = ((rnd(i + 40) * H + t * sp) % (H + 120)) - 60;
        ctx.strokeStyle = rgba(i % 3 ? th.fg : th.ac2, 0.22 + rnd(i + 9) * 0.2);
        ctx.lineWidth = 2 + rnd(i + 7) * 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 14, y + 46);
        ctx.stroke();
      }
    } else if (kind === "snow") {
      for (let i = 0; i < 60; i++) {
        const sp = 40 + rnd(i + 3) * 90,
          x = rnd(i + 1) * W + Math.sin(t * 0.8 + i) * 34,
          y = ((rnd(i + 40) * H + t * sp) % (H + 40)) - 20,
          r = 2.5 + rnd(i + 7) * 6;
        ctx.fillStyle = rgba(th.fg, 0.3 + rnd(i + 5) * 0.5);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 6.3);
        ctx.fill();
      }
    } else if (kind === "stars") {
      for (let i = 0; i < 80; i++) {
        const tw = 0.3 + 0.7 * Math.abs(Math.sin(t * (1 + rnd(i + 3) * 2) + i));
        ctx.fillStyle = rgba(i % 4 ? th.fg : th.ac2, 0.2 + 0.6 * tw);
        ctx.beginPath();
        ctx.arc(
          rnd(i + 1) * W,
          rnd(i + 40) * H,
          1.2 + rnd(i + 8) * 2.2,
          0,
          6.3,
        );
        ctx.fill();
      }
      const k = frac(t / 2.4);
      if (k < 0.3) {
        const e = k / 0.3,
          x = W * 0.9 - e * W * 0.7,
          y = H * 0.12 + e * H * 0.22;
        const g = ctx.createLinearGradient(x, y, x + 150, y - 60);
        g.addColorStop(0, rgba(th.fg, 0.9 * (1 - e)));
        g.addColorStop(1, rgba(th.fg, 0));
        ctx.strokeStyle = g;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 150, y - 60);
        ctx.stroke();
      }
    } else if (kind === "embers") {
      for (let i = 0; i < 40; i++) {
        const sp = 50 + rnd(i + 3) * 110,
          y = H - (((rnd(i + 40) * H + t * sp) % (H + 60)) - 30),
          x = rnd(i + 1) * W + Math.sin(t * 1.3 + i * 2) * 40,
          life = clamp(y / H),
          r = 2 + rnd(i + 7) * 5;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
        g.addColorStop(0, rgba(i % 2 ? th.ac : "#ffb347", 0.9 * life));
        g.addColorStop(1, rgba(th.ac, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r * 3, 0, 6.3);
        ctx.fill();
      }
    } else if (kind === "bokeh") {
      for (let i = 0; i < 12; i++) {
        const r = 34 + rnd(i + 2) * 70,
          x = rnd(i + 11) * W + Math.sin(t * 0.3 + i) * 40,
          y =
            ((((rnd(i + 21) * H - t * (12 + rnd(i) * 22)) % (H + 140)) +
              H +
              140) %
              (H + 140)) -
            70;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rgba(i % 2 ? th.ac2 : th.ac, 0.2));
        g.addColorStop(1, rgba(th.ac, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 6.3);
        ctx.fill();
      }
    }
  }

  /* ---------- orbiting chips (flags, icons or dots) turning clockwise around the scene icon ---------- */
  const COUNTRIES = [
    ["US", /\b(usa|u\.s\.a?\.?|united states|america|american)\b/i],
    ["GB", /\b(uk|u\.k\.|united kingdom|britain|british|england)\b/i],
    ["CA", /\bcanad(a|ian)\b/i],
    ["AU", /\baustrali(a|an)\b/i],
    ["DE", /\bgerman(y|)\b/i],
    ["FR", /\bfrance\b|\bfrench\b/i],
    ["IN", /\bindia\b|\bindian\b/i],
    ["IE", /\bireland\b|\birish\b/i],
    ["NZ", /\bnew zealand\b/i],
    ["SG", /\bsingapore\b/i],
    ["AE", /\buae\b|\bdubai\b|\bemirates\b/i],
    ["NL", /\bnetherlands\b|\bdutch\b|\bholland\b/i],
    ["SE", /\bsweden\b|\bswedish\b/i],
    ["CH", /\bswitzerland\b|\bswiss\b/i],
    ["MY", /\bmalaysia(n|)\b/i],
    ["NP", /\bnepal(i|ese|)\b/i],
    ["PK", /\bpakistan(i|)\b/i],
    ["LK", /\bsri lanka(n|)\b/i],
    ["BD", /\bbangladesh(i|)\b/i],
    ["JP", /\bjapan(ese|)\b/i],
    ["CN", /\bchina\b|\bchinese\b/i],
    ["KR", /\bkorea(n|)\b/i],
    ["TH", /\bthailand\b|\bthai\b/i],
    ["ID", /\bindonesia(n|)\b/i],
    ["PH", /\bphilippines\b|\bfilipino\b/i],
    ["ZA", /\bsouth africa(n|)\b/i],
    ["BR", /\bbrazil(ian|)\b/i],
    ["IT", /\bitaly\b|\bitalian\b/i],
    ["ES", /\bspain\b|\bspanish\b/i],
    ["SA", /\bsaudi\b/i],
    ["IT", /\bitaly\b|\bitalian\b/i],
    ["ES", /\bspain\b|\bspanish\b/i],
    ["JP", /\bjapan(ese)?\b/i],
    ["KR", /\bkorea(n)?\b/i],
    ["CN", /\bchina\b|\bchinese\b/i],
    ["MX", /\bmexic(o|an)\b/i],
    ["BR", /\bbrazil(ian)?\b/i],
    ["ZA", /\bsouth africa\b/i],
    ["FI", /\bfinland\b|\bfinnish\b/i],
    ["NO", /\bnorway\b|\bnorwegian\b/i],
    ["DK", /\bdenmark\b|\bdanish\b/i],
    ["PT", /\bportugal\b|\bportuguese\b/i],
    ["MY", /\bmalaysia\b/i],
    ["TH", /\bthailand\b/i],
    ["TR", /\bturk(ey|ish)\b/i],
    ["SA", /\bsaudi\b/i],
    ["QA", /\bqatar\b/i],
    ["PL", /\bpoland\b|\bpolish\b/i],
    ["RU", /\brussia(n)?\b/i],
    ["AT", /\baustria\b/i],
    ["BE", /\bbelgium\b/i],
    ["HU", /\bhungary\b/i],
  ];
  const flagOf = (iso) =>
    String.fromCodePoint(
      ...[...iso].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65),
    );
  const ICONS = ["💰", "📈", "🔥", "⚡", "🎯", "⏰", "❤️", "✅", "🌍"];
  function orbitItems(p) {
    if (p._orbit) return p._orbit;
    const text = p.scenes.map((sc) => sc.text).join(" \n ");
    const found = COUNTRIES.map(([iso, re]) => ({ iso, at: text.search(re) }))
      .filter((x) => x.at >= 0)
      .sort((a, b) => a.at - b.at)
      .slice(0, 8)
      .map((x) => flagOf(x.iso));
    return (p._orbit = { flags: found, icons: ICONS.slice(0, 6) });
  }
  /** phase "back" draws the half that passes behind the icon, "front" the half in front of it */
  function drawOrbit(ctx, p, ta, stx, phase) {
    const kind = p.fx.orbit;
    if (!kind || kind === "none") return;
    const th = p.theme,
      it = orbitItems(p);
    let items =
      kind === "flags"
        ? it.flags.length
          ? it.flags
          : it.icons
        : kind === "icons"
          ? it.icons
          : Array.from({ length: 6 }, () => "");
    const n = items.length,
      cx = W / 2,
      cy = TOP_LAYOUT ? H * 0.58 : H * 0.22,
      rx = TOP_LAYOUT ? 250 : 255,
      ry = TOP_LAYOUT ? 190 : 150,
      e = easeOutCubic(clamp(stx / 0.6)),
      w = 0.7; // radians per second: one turn in about 9 s
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = ta * w + (i * 6.2832) / n,
        depth = (Math.sin(a) + 1) / 2, // 1 = nearest the viewer
        front = Math.sin(a) > 0;
      if ((phase === "front") !== front) continue;
      const x = cx + Math.cos(a) * rx * e,
        y = cy + Math.sin(a) * ry * e,
        r = (30 + depth * 16) * e;
      ctx.save();
      ctx.globalAlpha *= 0.55 + depth * 0.45;
      ctx.shadowColor = "rgba(0,0,0,0.3)";
      ctx.shadowBlur = 14;
      ctx.fillStyle =
        kind === "dots"
          ? [th.ac, th.ac2, th.fg][i % 3]
          : lum(th.bg) > 0.5
            ? "#fff"
            : "rgba(255,255,255,0.94)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 6.3);
      ctx.fill();
      ctx.shadowBlur = 0;
      if (kind !== "dots") {
        ctx.strokeStyle = rgba(th.ac, 0.5);
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.font = `${Math.round(r * 1.15)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
        ctx.fillStyle = "#111";
        ctx.fillText(items[i], x, y + r * 0.06);
      }
      ctx.restore();
    }
    /* a faint track the chips run on */
    if (phase === "back") {
      ctx.strokeStyle = rgba(th.fg, 0.08);
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 12]);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * e, ry * e, 0, 0, 6.2832);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- annotations drawn over the visual area: a target reticle, a radar sweep, red marks ---------- */
  function drawAnnot(ctx, p, s, ta, stx) {
    const kind = p.fx.annot;
    if (!kind || kind === "none") return;
    const th = p.theme,
      cx = W / 2,
      cy = TOP_LAYOUT ? H * 0.58 : H * 0.24,
      R = TOP_LAYOUT ? 230 : 120,
      red = "#ef4444";
    ctx.save();
    ctx.lineCap = "round";
    if (kind === "reticle") {
      const e = easeOutCubic(clamp(stx / 0.5)),
        k = 2.2 - 1.2 * e;
      ctx.translate(cx, cy);
      ctx.scale(k, k);
      ctx.globalAlpha *= clamp(stx / 0.2);
      ctx.strokeStyle = red;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.55, 0, 6.3);
      ctx.stroke();
      ctx.save();
      ctx.rotate(ta * 0.6);
      ctx.setLineDash([14, 12]);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.82, 0, 6.3);
      ctx.stroke();
      ctx.restore();
      ctx.lineWidth = 4;
      [0, 1, 2, 3].forEach((q) => {
        const a = (q * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * R * 0.38, Math.sin(a) * R * 0.38);
        ctx.lineTo(Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.72);
        ctx.stroke();
      });
      ctx.fillStyle = rgba(red, 0.7 + 0.3 * Math.sin(ta * 6));
      ctx.beginPath();
      ctx.arc(0, 0, 7 + 3 * Math.sin(ta * 6), 0, 6.3);
      ctx.fill();
      if (e >= 1 && Math.floor(ta * 3) % 2 === 0) {
        ctx.font = `700 ${Math.round(R * 0.11)}px ${MONO}`;
        ctx.textAlign = "center";
        ctx.fillStyle = red;
        ctx.fillText("TARGET LOCKED", 0, R * 1.02);
      }
    } else if (kind === "radar") {
      ctx.translate(cx, cy);
      ctx.globalAlpha *= clamp(stx / 0.3);
      ctx.strokeStyle = rgba(th.fg, 0.2);
      ctx.lineWidth = 2;
      for (let i = 1; i <= 4; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, ((R * i) / 4) * 1.05, 0, 6.3);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-R * 1.05, 0);
      ctx.lineTo(R * 1.05, 0);
      ctx.moveTo(0, -R * 1.05);
      ctx.lineTo(0, R * 1.05);
      ctx.stroke();
      const ang = ta * 2.2;
      for (let k = 0; k < 28; k++) {
        ctx.fillStyle = rgba(th.ac, 0.34 * (1 - k / 28));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, R * 1.05, ang - (k + 1) * 0.05, ang - k * 0.05);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = th.ac;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ang) * R * 1.05, Math.sin(ang) * R * 1.05);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const ba = rnd(i + 3) * 6.2832,
          br = R * (0.25 + rnd(i + 9) * 0.7),
          since = (((ang - ba) % 6.2832) + 6.2832) % 6.2832,
          al = Math.max(0, 1 - since / 3);
        if (al <= 0) continue;
        ctx.fillStyle = rgba(th.ac2, al);
        ctx.beginPath();
        ctx.arc(Math.cos(ba) * br, Math.sin(ba) * br, 8, 0, 6.3);
        ctx.fill();
      }
    } else if (kind === "marks") {
      const n = Math.max(
        2,
        Math.min(
          5,
          s.ws.filter((w) => /^[$€£]?\d|^[A-Z]{3,}/.test(w)).length + 2,
        ),
      );
      for (let i = 0; i < n; i++) {
        const at = 0.3 + i * 0.45,
          pop = spring(clamp((stx - at) / 0.5));
        if (stx < at) continue;
        const a = i * 2.4 + s.index * 0.9,
          x = cx + Math.cos(a) * R * 1.1,
          y = cy + Math.sin(a) * R * 0.85,
          z = 24 + (i % 3) * 8;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(pop, pop);
        ctx.strokeStyle = red;
        ctx.lineWidth = 9;
        if (i % 2) {
          ctx.beginPath();
          ctx.moveTo(-z, -z);
          ctx.lineTo(z, z);
          ctx.moveTo(z, -z);
          ctx.lineTo(-z, z);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.ellipse(0, 0, z * 1.5, z, -0.2, 0, 6.3);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    ctx.restore();
  }

  /* ---------- animated icons that match each scene ---------- */
  /* ---------- Motion graphics: Remotion-style graphics built from the script's own words ----------
   * Follows the Motion Design skill's rules: the subject sits dead centre, something is always moving, every scene
   * change is a shape that grows or shrinks into the next one, text rises from blurred to sharp, and moves ease out
   * fast then slow. graphicOf() reads a scene's line and picks a graphic; drawGraphic() animates it. */
  const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
  const NUM_RE = /([$€£]?)(\d[\d,]*(?:\.\d+)?)\s*(%|[kKmMbB]\b|[xX]\b)?/;
  const GROWTH_RE =
    /grow|growth|scale|sales|mrr|users|traffic|views|followers|increase|results|double|triple|rise|climb|up\b|more\b|boost|revenue|profit/i;
  const shortWords = (str, n, fromEnd) => {
    const w = words(str).map((x) => x.replace(/^[^\w$€£%]+|[^\w%]+$/g, ""));
    const keep = w.filter(Boolean);
    const out = (fromEnd ? keep.slice(-n) : keep.slice(0, n)).join(" ");
    return out.replace(
      /(\s+(with|than|they|the|a|an|and|to|of|in|is|are))+$/i,
      "",
    );
  };
  /** Which graphic suits this line: { kind: stat | compare | steps | bars | flow, ... } or null. */
  function graphicOf(s) {
    if (s.gfx !== undefined) return s.gfx;
    const t = s.text;
    let g = null;
    if (s.type === "outro") g = { kind: "end" };
    else {
      let m = null,
        val = NaN;
      for (const mm of t.matchAll(new RegExp(NUM_RE.source, "g"))) {
        const v = parseFloat(mm[2].replace(/,/g, ""));
        if (mm[1] || mm[3] || (v >= 10 && !(v >= 1900 && v <= 2100))) {
          m = mm;
          val = v;
          break;
        }
      }
      const strong = !!m;
      const cmp = t.split(
        /\b(?:vs\.?|versus|instead of|rather than|compared to|but)\b/i,
      );
      const items = t
        .split(/[,;]|\band\b|\bthen\b|\bnext\b|\bfinally\b|\.\s+/i)
        .map((x) => shortWords(x, 4))
        .filter((x) => x.length > 1);
      if (cmp.length === 2 && cmp[0].trim() && cmp[1].trim())
        g = {
          kind: "compare",
          a: shortWords(cmp[0], 3, true),
          b: shortWords(cmp[1], 3),
        };
      else if (strong) {
        const after = t
            .slice(m.index + m[0].length)
            .replace(/^[\s,.]*(?:in|of|a|an|the|with|for)\b\s*/i, ""),
          rest = shortWords(after, 3).length > 1 ? after : t.replace(m[0], " ");
        g = {
          kind: "stat",
          value: val,
          pre: m[1] || "",
          suf: (m[3] || "").toLowerCase() === "x" ? "x" : m[3] || "",
          ring: m[3] === "%" ? clamp(val / 100) : 0.78,
          label: shortWords(rest, 3).toUpperCase(),
        };
      } else if (
        /\b(step|steps|first|second|third|then|next|finally)\b/i.test(t) &&
        items.length >= 2
      )
        g = { kind: "steps", items: items.slice(0, 3) };
      else if (GROWTH_RE.test(t))
        g = { kind: "bars", label: shortWords(t.replace(NUM_RE, " "), 3) };
      else if (items.length >= 3)
        g = { kind: "steps", items: items.slice(0, 3) };
      else g = { kind: "flow" };
    }
    s.gfx = g;
    return g;
  }
  function gText(ctx, str, x, y, size, color, align, weight) {
    ctx.font = `${weight || 800} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align || "center";
    ctx.textBaseline = "middle";
    ctx.fillText(str, x, y);
  }
  /** Fit one line of text to a width by shrinking it. */
  function fitSize(ctx, str, size, maxW, weight) {
    ctx.font = `${weight || 800} ${size}px ${FONT}`;
    const w = ctx.measureText(str).width;
    return w > maxW ? Math.floor((size * maxW) / w) : size;
  }
  function drawGraphic(ctx, p, s, ta, stx, th) {
    const g = graphicOf(s);
    if (!g) return;
    const cx = W / 2,
      big = TOP_LAYOUT,
      cy = big ? H * 0.62 : H * 0.25,
      k = big ? 1 : 0.55,
      e = easeOutCubic(clamp(stx / 0.7)),
      fg = th.fg;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(k, k);
    ctx.globalAlpha *= clamp(stx / 0.2);
    if ("filter" in ctx && e < 1)
      ctx.filter = `blur(${((1 - e) * 14).toFixed(1)}px)`;
    if (g.kind === "stat") {
      const R = 190,
        prog = easeOutExpo(clamp((stx - 0.1) / 1.3));
      ctx.lineCap = "round";
      ctx.strokeStyle = rgba(fg, 0.12);
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, 6.3);
      ctx.stroke();
      ctx.strokeStyle = th.ac;
      ctx.beginPath();
      ctx.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + 6.2832 * g.ring * prog);
      ctx.stroke();
      ctx.save();
      ctx.rotate(ta * 0.4);
      ctx.strokeStyle = rgba(th.ac2, 0.55);
      ctx.lineWidth = 3;
      ctx.setLineDash([2, 16]);
      ctx.beginPath();
      ctx.arc(0, 0, R + 34, 0, 6.3);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = rgba(th.ac, 0.1);
      ctx.beginPath();
      ctx.arc(0, 0, R - 24, 0, 6.3);
      ctx.fill();
      const v = g.value * easeOutExpo(clamp((stx - 0.1) / 1.1)),
        str =
          g.pre +
          (g.value % 1 ? v.toFixed(1) : Math.round(v).toLocaleString("en-US")) +
          g.suf;
      const sz = fitSize(ctx, str, 128, 2 * (R - 40));
      gText(ctx, str, 0, -6, sz, fg, "center", 900);
      if (g.label)
        gText(
          ctx,
          g.label,
          0,
          R + 78,
          34,
          rgba(fg, 0.7 * clamp((stx - 0.5) / 0.4)),
          "center",
          800,
        );
    } else if (g.kind === "bars") {
      const n = 5,
        bw = 72,
        gap = 30,
        x0 = -(n * bw + (n - 1) * gap) / 2,
        base = 150,
        seed = hashStr(s.text),
        hs = [];
      for (let i = 0; i < n; i++)
        hs.push(70 + (i / (n - 1)) * 190 + rnd(seed + i) * 40);
      ctx.strokeStyle = rgba(fg, 0.25);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x0 - 24, base);
      ctx.lineTo(-x0 + 24, base);
      ctx.stroke();
      const tops = [];
      for (let i = 0; i < n; i++) {
        const gr = easeOutCubic(clamp((stx - 0.1 - i * 0.14) / 0.7)),
          h = hs[i] * gr + Math.sin(ta * 1.6 + i) * 4 * gr,
          x = x0 + i * (bw + gap);
        ctx.fillStyle = i === n - 1 ? th.ac : rgba(th.ac, 0.38);
        rr(ctx, x, base - h, bw, h, 14);
        ctx.fill();
        tops.push([x + bw / 2, base - h - 26]);
      }
      const lp = clamp((stx - 0.5) / 0.9);
      if (lp > 0) {
        ctx.strokeStyle = th.ac2;
        ctx.lineWidth = 7;
        ctx.lineJoin = "round";
        strokePoly(ctx, tops, lp);
        const last = Math.min(n - 1, Math.floor(lp * (n - 1) + 0.001)),
          pt = tops[last];
        ctx.fillStyle = th.ac2;
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], 13, 0, 6.3);
        ctx.fill();
      }
      if (g.label)
        gText(
          ctx,
          g.label.toUpperCase(),
          0,
          base + 62,
          32,
          rgba(fg, 0.7 * clamp((stx - 0.5) / 0.4)),
          "center",
          800,
        );
    } else if (g.kind === "compare") {
      const cw = 270,
        ch = 340,
        slide = (1 - e) * 220;
      const card = (x, label, win) => {
        ctx.save();
        ctx.translate(x, Math.sin(ta * 1.3 + (win ? 1.6 : 0)) * 6);
        ctx.fillStyle = win ? th.ac : rgba(fg, 0.09);
        rr(ctx, -cw / 2, -ch / 2, cw, ch, 36);
        ctx.fill();
        if (!win) {
          ctx.strokeStyle = rgba(fg, 0.25);
          ctx.lineWidth = 3;
          ctx.stroke();
        }
        const mk = easeOutBack(clamp((stx - 0.5) / 0.4)),
          mc = win ? (lum(th.ac) > 0.62 ? "#111" : "#fff") : "#ef4444";
        ctx.save();
        ctx.translate(0, -ch / 2 + 78);
        ctx.scale(mk, mk);
        ctx.strokeStyle = mc;
        ctx.lineWidth = 14;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        if (win) {
          ctx.moveTo(-30, 2);
          ctx.lineTo(-8, 26);
          ctx.lineTo(34, -26);
        } else {
          ctx.moveTo(-26, -26);
          ctx.lineTo(26, 26);
          ctx.moveTo(26, -26);
          ctx.lineTo(-26, 26);
        }
        ctx.stroke();
        ctx.restore();
        const ws = (label || (win ? "better" : "before")).split(" ");
        ws.forEach((w, i) => {
          const sz = fitSize(ctx, w.toUpperCase(), 46, cw - 40, 900);
          gText(
            ctx,
            w.toUpperCase(),
            0,
            34 + (i - (ws.length - 1) / 2) * 56,
            sz,
            win ? mc : fg,
            "center",
            900,
          );
        });
        ctx.restore();
      };
      card(-160 - slide, g.a, false);
      card(160 + slide, g.b, true);
      const vs = easeOutBack(clamp((stx - 0.3) / 0.4));
      ctx.save();
      ctx.scale(vs, vs);
      ctx.fillStyle = th.ac2;
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, 6.3);
      ctx.fill();
      gText(
        ctx,
        "VS",
        0,
        2,
        34,
        lum(th.ac2) > 0.62 ? "#111" : "#fff",
        "center",
        900,
      );
      ctx.restore();
    } else if (g.kind === "steps") {
      const n = g.items.length,
        rowH = 150,
        y0 = (-(n - 1) * rowH) / 2,
        cur = Math.min(
          n - 1,
          Math.floor(stx / Math.max(0.5, (s.dur - 0.4) / n)),
        );
      const lp = clamp((stx - 0.2) / (0.35 * n));
      ctx.strokeStyle = rgba(fg, 0.2);
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-230, y0);
      ctx.lineTo(-230, y0 + (n - 1) * rowH);
      ctx.stroke();
      ctx.strokeStyle = th.ac;
      ctx.beginPath();
      ctx.moveTo(-230, y0);
      ctx.lineTo(-230, y0 + (n - 1) * rowH * lp);
      ctx.stroke();
      g.items.forEach((it, i) => {
        const a = easeOutCubic(clamp((stx - 0.15 - i * 0.3) / 0.5)),
          on = i === cur;
        ctx.save();
        ctx.globalAlpha *= a;
        if ("filter" in ctx && a < 1)
          ctx.filter = `blur(${((1 - a) * 10).toFixed(1)}px)`;
        ctx.translate(0, y0 + i * rowH + (1 - a) * 40);
        ctx.fillStyle = on ? rgba(th.ac, 0.22) : rgba(fg, 0.07);
        rr(ctx, -300, -52, 600, 104, 30);
        ctx.fill();
        if (on) {
          ctx.strokeStyle = th.ac;
          ctx.lineWidth = 4;
          ctx.stroke();
        }
        ctx.fillStyle = on ? th.ac : rgba(fg, 0.35);
        ctx.beginPath();
        ctx.arc(-230, 0, 34, 0, 6.3);
        ctx.fill();
        gText(
          ctx,
          String(i + 1),
          -230,
          2,
          40,
          lum(th.ac) > 0.62 && on ? "#111" : "#fff",
          "center",
          900,
        );
        const txt = it.charAt(0).toUpperCase() + it.slice(1),
          sz = fitSize(ctx, txt, 44, 420, 800);
        gText(ctx, txt, -172, 2, sz, fg, "left", 800);
        ctx.restore();
      });
    } else if (g.kind === "end") {
      /* end card: the shape settles into a centred disc with the account's initial, a ring pulsing out from it */
      const pulse = (ta * 0.9) % 1,
        m2 = easeOutCubic(clamp(stx / 0.8)),
        rad = 120 * (1 - 0.0 * m2);
      ctx.strokeStyle = rgba(th.ac, 0.45 * (1 - pulse));
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, rad + pulse * 130, 0, 6.3);
      ctx.stroke();
      const gr = ctx.createLinearGradient(-rad, -rad, rad, rad);
      gr.addColorStop(0, th.ac);
      gr.addColorStop(1, th.ac2);
      ctx.fillStyle = gr;
      rr(ctx, -rad, -rad, 2 * rad, 2 * rad, rad * (1 - 0.55 * (1 - m2)));
      ctx.fill();
      const ini =
        (p.handle || "@").replace(/^@/, "").charAt(0).toUpperCase() || "@";
      gText(
        ctx,
        ini,
        0,
        4,
        120,
        lum(th.ac) > 0.62 ? "#111" : "#fff",
        "center",
        900,
      );
    } else {
      /* flow: one shape that keeps morphing between a circle and a rounded square, with a ring and satellites */
      const size = 250 * (0.9 + 0.1 * e),
        m = 0.5 + 0.5 * Math.sin(ta * 1.1),
        rad = size * (0.5 - 0.32 * m);
      ctx.save();
      ctx.rotate(ta * 0.3);
      const gr = ctx.createLinearGradient(
        -size / 2,
        -size / 2,
        size / 2,
        size / 2,
      );
      gr.addColorStop(0, th.ac);
      gr.addColorStop(1, th.ac2);
      ctx.fillStyle = gr;
      rr(ctx, -size / 2, -size / 2, size, size, rad);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.rotate(-ta * 0.2);
      ctx.strokeStyle = rgba(th.ac, 0.45);
      ctx.lineWidth = 4;
      ctx.setLineDash([6, 14]);
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.82, 0, 6.3);
      ctx.stroke();
      ctx.restore();
      for (let i = 0; i < 3; i++) {
        const a = ta * 0.8 + (i * 6.2832) / 3;
        ctx.fillStyle = i % 2 ? th.ac2 : th.ac;
        ctx.beginPath();
        ctx.arc(
          Math.cos(a) * size * 0.82,
          Math.sin(a) * size * 0.82,
          13,
          0,
          6.3,
        );
        ctx.fill();
      }
      const STOP =
          /^(this|that|with|from|have|will|your|they|them|then|than|what|when|just|into|about|every|which|there|their|would|could|should|really|because|instead|more|most|some|much|very|like|here|only)$/i,
        key = (g.key =
          g.key ||
          s.ws
            .map((w) => w.replace(/[^\w$%]/g, ""))
            .filter((w) => w.length >= 4 && !STOP.test(w))
            .sort((a, b) => b.length - a.length)[0] ||
          "");
      if (key) {
        const ka = easeOutCubic(clamp((stx - 0.25) / 0.5)),
          up = key.toUpperCase(),
          ksz = fitSize(ctx, up, 64, size * 0.8, 900);
        ctx.save();
        ctx.globalAlpha *= ka;
        gText(
          ctx,
          up,
          0,
          4 + (1 - ka) * 16,
          ksz,
          lum(th.ac) > 0.62 ? "#111" : "#fff",
          "center",
          900,
        );
        ctx.restore();
      }
    }
    ctx.restore();
  }
  /* ---------- Scene composer: one finished illustration per script line, in the look of each template ----------
   * Like the reference frames: a note card with the line's idea, a dial (a time, a number, or a countdown), a check
   * that draws on, stat chips, and props that belong to the style (hills and a sun for paper, a pencil for markers,
   * a pixel hero, a neon sun). Everything is derived from the line's own words and animates continuously. */
  const SKIN_OF = {
    UI: "ui",
    Claymation: "clay",
    "Paper cutouts": "paper",
    "Markers and pencils": "marker",
    Chalkboard: "chalk",
    "Comic book": "comic",
    "Pixel art": "pixel",
    "Retro 80s": "retro",
  };
  const SKINS = {
    ui: {
      note: "#ffffff",
      ink: "#0f172a",
      chips: ["#eef2ff", "#fdf2f8", "#ecfdf5"],
      dial: "#ffffff",
      ring: "#6366f1",
      ok: "#22c55e",
      font: FONT,
    },
    clay: {
      note: "#f4d58a",
      ink: "#3b2416",
      chips: ["#6d8bff", "#ff8a65", "#9b8cff"],
      chipInk: "#fff",
      dial: "#f9f1e7",
      ring: "#d9533a",
      ok: "#4caf6a",
      font: FONT,
    },
    paper: {
      note: "#f8e08e",
      ink: "#2a2118",
      chips: ["#fffaf0", "#fffaf0", "#fffaf0"],
      dial: "#f6f1e6",
      ring: "#c0392b",
      ok: "#0f766e",
      font: FONT,
    },
    marker: {
      note: "#fff3a3",
      ink: "#1b1b1b",
      chips: [null, null, null],
      dial: null,
      ring: "#2563eb",
      ok: "#22a35a",
      font: '"Bradley Hand", "Comic Sans MS", "Segoe Print", cursive',
    },
    chalk: {
      note: null,
      ink: "#f1f1e6",
      chips: [null, null, null],
      dial: null,
      ring: "#f1f1e6",
      ok: "#9be3b6",
      font: '"Bradley Hand", "Comic Sans MS", "Segoe Print", cursive',
    },
    comic: {
      note: "#ffffff",
      ink: "#111111",
      chips: ["#ffffff", "#fde047", "#bfdbfe"],
      dial: "#ffffff",
      ring: "#111111",
      ok: "#16a34a",
      font: 'Impact, "Arial Black", ' + FONT,
    },
    pixel: {
      note: "#1f3a1a",
      ink: "#bbf7d0",
      chips: ["#1f3a1a", "#1f3a1a", "#1f3a1a"],
      dial: "#14270f",
      ring: "#22c55e",
      ok: "#22c55e",
      font: MONO,
    },
    retro: {
      note: "rgba(30,0,70,.85)",
      ink: "#ffffff",
      chips: [null, null, null],
      dial: "rgba(30,0,70,.85)",
      ring: "#22d3ee",
      ok: "#2de2e6",
      font: FONT,
    },
  };
  const NUMW = {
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
    twelve: 12,
    fifteen: 15,
    twenty: 20,
    thirty: 30,
    sixty: 60,
  };
  const SCENE_STOP =
    /^(this|that|with|from|have|will|your|they|them|then|than|what|when|just|into|about|every|which|there|their|would|could|should|really|because|instead|more|most|some|much|very|like|here|only|giving|being|doing|going|making)$/i;
  const pop = (stx, d, len) => easeOutBack(clamp((stx - d) / (len || 0.45)));
  function wob(seed, amp) {
    return (rnd(seed) - 0.5) * 2 * amp;
  }
  function roughRect(ctx, x, y, w, h, seed, amp) {
    const pts = [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
      [x, y],
    ];
    ctx.beginPath();
    pts.forEach((p, i) => {
      const q = [p[0] + wob(seed + i, amp), p[1] + wob(seed + i + 9, amp)];
      if (i) ctx.lineTo(q[0], q[1]);
      else ctx.moveTo(q[0], q[1]);
    });
  }
  /** A surface (card, chip, panel) in the style of the template. fill may be null for outline-only styles. */
  function surf(ctx, id, x, y, w, h, fill, th, seed) {
    ctx.save();
    if (id === "ui") {
      ctx.shadowColor = "rgba(15,23,42,.18)";
      ctx.shadowBlur = 26;
      ctx.shadowOffsetY = 10;
      ctx.fillStyle = fill || "#fff";
      rr(ctx, x, y, w, h, 20);
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (id === "clay") {
      ctx.fillStyle = "rgba(60,30,10,.22)";
      rr(ctx, x + 2, y + 10, w, h, 34);
      ctx.fill();
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, fill);
      g.addColorStop(1, rgba(fill, 0.85));
      ctx.fillStyle = g;
      rr(ctx, x, y, w, h, 34);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.5)";
      ctx.lineWidth = 4;
      rr(ctx, x + 5, y + 5, w - 10, h - 10, 30);
      ctx.stroke();
    } else if (id === "paper") {
      ctx.fillStyle = "rgba(0,0,0,.2)";
      rr(ctx, x + 5, y + 7, w, h, 6);
      ctx.fill();
      ctx.fillStyle = fill;
      rr(ctx, x, y, w, h, 6);
      ctx.fill();
    } else if (id === "marker") {
      if (fill) {
        ctx.fillStyle = fill;
        rr(ctx, x, y, w, h, 4);
        ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,.18)";
        ctx.lineWidth = 2;
        for (let i = 0; i < w + h; i += 12) {
          ctx.beginPath();
          ctx.moveTo(x + Math.min(i, w), y + Math.max(0, i - w));
          ctx.lineTo(x + Math.max(0, i - h), y + Math.min(i, h));
          ctx.stroke();
        }
      }
      ctx.strokeStyle = "#1b1b1b";
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      roughRect(ctx, x, y, w, h, seed, 2.5);
      ctx.stroke();
      roughRect(ctx, x, y, w, h, seed + 40, 2.5);
      ctx.stroke();
    } else if (id === "chalk") {
      ctx.strokeStyle = "rgba(241,241,230,.85)";
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 3]);
      roughRect(ctx, x, y, w, h, seed, 2);
      ctx.stroke();
    } else if (id === "comic") {
      ctx.fillStyle = "#111";
      ctx.fillRect(x + 7, y + 7, w, h);
      ctx.fillStyle = fill || "#fff";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "#111";
      ctx.lineWidth = 5;
      ctx.strokeRect(x, y, w, h);
    } else if (id === "pixel") {
      ctx.fillStyle = "rgba(0,0,0,.55)";
      ctx.fillRect(x + 6, y + 6, w, h);
      ctx.fillStyle = fill || "#1f3a1a";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "#22c55e";
      ctx.lineWidth = 4;
      ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
    } else if (id === "retro") {
      ctx.fillStyle = fill || "rgba(30,0,70,.8)";
      rr(ctx, x, y, w, h, 12);
      ctx.fill();
      ctx.shadowColor = seed % 2 ? "#ff2bd6" : "#22d3ee";
      ctx.shadowBlur = 16;
      ctx.strokeStyle = seed % 2 ? "#ff2bd6" : "#22d3ee";
      ctx.lineWidth = 3;
      rr(ctx, x, y, w, h, 12);
      ctx.stroke();
    } else {
      ctx.fillStyle = fill || rgba(th.fg, 0.08);
      rr(ctx, x, y, w, h, 22);
      ctx.fill();
      ctx.strokeStyle = rgba(th.fg, 0.2);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }
  function sText(ctx, str, x, y, size, color, align, font, weight, maxW) {
    let sz = size;
    ctx.font = `${weight || 800} ${sz}px ${font}`;
    if (maxW) {
      const w = ctx.measureText(str).width;
      if (w > maxW) {
        sz = Math.floor((sz * maxW) / w);
        ctx.font = `${weight || 800} ${sz}px ${font}`;
      }
    }
    ctx.fillStyle = color;
    ctx.textAlign = align || "center";
    ctx.textBaseline = "middle";
    ctx.fillText(str, x, y);
  }
  function drawProps(ctx, id, sk, th, ta, stx, sc) {
    const rise = easeOutCubic(clamp(stx / 0.8));
    ctx.save();
    ctx.globalAlpha *= rise;
    if (id === "paper") {
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(610, 950 + Math.sin(ta) * 4, 56, 0, 6.3);
      ctx.fill();
      [
        ["#8bc34a", 1060, 0.012, 0],
        ["#5aa469", 1110, 0.016, 1.7],
      ].forEach(([c, y, f, ph]) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 20)
          ctx.lineTo(x, y + Math.sin(x * f * 3 + ph + ta * 0.2) * 22);
        ctx.lineTo(W, H);
        ctx.fill();
      });
    } else if (id === "clay") {
      ctx.fillStyle = "#c9a37a";
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 20)
        ctx.lineTo(x, 1080 + Math.sin(x * 0.012) * 14);
      ctx.lineTo(W, H);
      ctx.fill();
      ctx.fillStyle = "rgba(60,30,10,.12)";
      for (let i = 0; i < 40; i++) {
        ctx.beginPath();
        ctx.arc(
          rnd(i) * W,
          1100 + rnd(i + 50) * 170,
          3 + rnd(i + 9) * 4,
          0,
          6.3,
        );
        ctx.fill();
      }
      ctx.fillStyle = th.ac2;
      ctx.beginPath();
      ctx.arc(560, 1020 + Math.sin(ta * 1.3) * 5, 44, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.35)";
      ctx.beginPath();
      ctx.arc(545, 1004 + Math.sin(ta * 1.3) * 5, 14, 0, 6.3);
      ctx.fill();
    } else if (id === "marker") {
      ctx.save();
      ctx.translate(250, 1030);
      ctx.rotate(-0.28 + Math.sin(ta * 0.8) * 0.02);
      ctx.fillStyle = "#facc15";
      ctx.fillRect(-190, -16, 300, 32);
      ctx.fillStyle = "#e8b878";
      ctx.beginPath();
      ctx.moveTo(110, -16);
      ctx.lineTo(160, 0);
      ctx.lineTo(110, 16);
      ctx.fill();
      ctx.fillStyle = "#222";
      ctx.beginPath();
      ctx.moveTo(145, -5);
      ctx.lineTo(160, 0);
      ctx.lineTo(145, 5);
      ctx.fill();
      ctx.fillStyle = "#f472b6";
      ctx.fillRect(-190, -16, 36, 32);
      ctx.restore();
      ctx.save();
      ctx.translate(520, 1090);
      ctx.rotate(-0.42);
      ctx.fillStyle = "#f1f1ee";
      ctx.fillRect(-100, -22, 190, 44);
      ctx.fillStyle = "#16a34a";
      ctx.fillRect(90, -20, 56, 40);
      ctx.fillStyle = "#111";
      ctx.fillRect(-100, -22, 190, 10);
      ctx.restore();
    } else if (id === "chalk") {
      ctx.fillStyle = "#6b4a2b";
      ctx.fillRect(0, 1170, W, 40);
      ctx.fillStyle = "#4b3320";
      ctx.fillRect(0, 1210, W, 70);
      [
        ["#f1f1e6", 230],
        ["#facc15", 290],
        ["#f9a8d4", 350],
      ].forEach(([c, x]) => {
        ctx.fillStyle = c;
        rr(ctx, x, 1150, 48, 18, 6);
        ctx.fill();
      });
    } else if (id === "comic") {
      const k = 1 + Math.sin(ta * 2.4) * 0.03;
      ctx.save();
      ctx.translate(360, 1040);
      ctx.scale(k, k);
      ctx.rotate(Math.sin(ta * 0.9) * 0.05);
      ctx.fillStyle = "#ef4444";
      ctx.strokeStyle = "#111";
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * 6.2832,
          r = i % 2 ? 70 : 135;
        ctx.lineTo(Math.cos(a) * r * 1.35, Math.sin(a) * r * 0.9);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      sText(
        ctx,
        sc.key || "WOW!",
        360,
        1040,
        54,
        "#fff",
        "center",
        sk.font,
        900,
        200,
      );
    } else if (id === "pixel") {
      ctx.fillStyle = "#22c55e";
      ctx.fillRect(0, 1130, W, 30);
      ctx.fillStyle = "#7c4a1d";
      ctx.fillRect(0, 1160, W, 120);
      ctx.fillStyle = "#5e3814";
      for (let x = 0; x < W; x += 48)
        ctx.fillRect(x, 1190 + ((x / 48) % 2) * 30, 24, 24);
      const hx = 120 + ((ta * 40) % 480),
        by = 1130;
      ctx.fillStyle = "#facc15";
      ctx.fillRect(hx, by - 72, 36, 36);
      ctx.fillStyle = "#3b82f6";
      ctx.fillRect(hx - 6, by - 36, 48, 30);
      ctx.fillStyle = "#111";
      ctx.fillRect(hx + 6 + ((ta * 6) % 2 < 1 ? 0 : 12), by - 6, 12, 12);
      ctx.fillStyle = "#e5e7eb";
      [
        [80, 960],
        [460, 990],
      ].forEach(([x, y]) => {
        ctx.fillRect(x, y, 90, 24);
        ctx.fillRect(x + 20, y - 22, 50, 24);
      });
    } else if (id === "retro") {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 880, W, 270);
      ctx.clip();
      const g = ctx.createLinearGradient(0, 900, 0, 1150);
      g.addColorStop(0, "#ffd000");
      g.addColorStop(1, "#ff2bd6");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(360, 1040, 150, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = "#1a0633";
      for (let i = 0; i < 6; i++)
        ctx.fillRect(
          200,
          1040 + i * 22 + ((ta * 10) % 22) * 0,
          320,
          4 + i * 2.4,
        );
      ctx.restore();
      ctx.strokeStyle = "#ff2bd6";
      ctx.lineWidth = 2.5;
      ctx.shadowColor = "#ff2bd6";
      ctx.shadowBlur = 8;
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(360 + i * 14, 1150);
        ctx.lineTo(360 + i * 130, H);
        ctx.stroke();
      }
      for (let i = 0; i < 6; i++) {
        const y = 1150 + Math.pow((i + ((ta * 0.5) % 1)) / 6, 2) * 130;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
    } else if (id === "ui") {
      const cx = 470 + Math.sin(ta * 0.9) * 30,
        cy = 905 + Math.cos(ta * 0.7) * 10;
      ctx.fillStyle = "#0f172a";
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + 4, cy + 32);
      ctx.lineTo(cx + 12, cy + 24);
      ctx.lineTo(cx + 22, cy + 40);
      ctx.lineTo(cx + 30, cy + 35);
      ctx.lineTo(cx + 20, cy + 20);
      ctx.lineTo(cx + 32, cy + 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawCheck(ctx, id, sk, th, cx, cy, S, stx) {
    const p = clamp(stx / 0.6),
      pts = [
        [-0.42, 0.02],
        [-0.12, 0.34],
        [0.46, -0.36],
      ].map((q) => [q[0] * S, q[1] * S]);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineCap = ctx.lineJoin = "round";
    if (id === "ui" || id === "paper") {
      ctx.fillStyle = sk.ok;
      ctx.beginPath();
      ctx.arc(0, 0, S * 0.62, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = S * 0.14;
      strokePoly(ctx, pts, p);
    } else if (id === "pixel") {
      ctx.fillStyle = sk.ok;
      const sq = S * 0.18,
        cells = [
          [-2, 0],
          [-1, 1],
          [0, 2],
          [1, 1],
          [2, 0],
          [3, -1],
          [4, -2],
        ];
      cells.forEach(([a, b], i) => {
        if (i / cells.length <= p)
          ctx.fillRect((a - 1.5) * sq, (b - 1) * sq, sq, sq);
      });
    } else {
      if (id === "comic") {
        ctx.strokeStyle = "#111";
        ctx.lineWidth = S * 0.3;
        strokePoly(ctx, pts, p);
      }
      if (id === "retro") {
        ctx.shadowColor = sk.ok;
        ctx.shadowBlur = 18;
      }
      ctx.strokeStyle = sk.ok;
      ctx.lineWidth =
        id === "clay" ? S * 0.26 : id === "comic" ? S * 0.18 : S * 0.15;
      strokePoly(ctx, pts, p);
      if (id === "clay") {
        ctx.strokeStyle = "rgba(255,255,255,.35)";
        ctx.lineWidth = S * 0.06;
        ctx.translate(-S * 0.04, -S * 0.06);
        strokePoly(ctx, pts, p);
      }
    }
    ctx.restore();
  }
  /* ---------- the graphics a user can tick on or off; each draws itself into any rectangle ---------- */
  const GFX = [
    ["counter", "Counting number", "hero"],
    ["donut", "Donut chart", "hero"],
    ["bars", "Bar chart", "hero"],
    ["trend", "Trend line", "hero"],
    ["steps", "Numbered steps", "hero"],
    ["process", "Process flow", "hero"],
    ["compare", "Versus cards", "hero"],
    ["people", "People grid", "hero"],
    ["callout", "Big callout", "hero"],
    ["flow", "Morphing shape", "hero"],
    ["isoblocks", "3D blocks", "hero"],
    ["headline", "Big headline", "hero"],
    ["timeline", "Timeline", "hero"],
    ["flags", "Country flags", "hero"],
    ["money", "Money stack", "hero"],
    ["gauge", "Gauge", "hero"],
    ["wordcloud", "Word cloud", "hero"],
    ["note", "Note card", "small"],
    ["check", "Check mark", "small"],
    ["chips", "Stat chips", "small"],
    ["meter", "Meters", "small"],
    ["checklist", "Checklist", "small"],
    ["stars", "Star rating", "small"],
    ["icon", "Icon", "small"],
    ["quote", "Quote", "small"],
    ["tag", "Tag", "small"],
    ["postcard", "Post card", "small"],
    ["lowerthird", "Lower third", "small"],
    ["calendar", "Calendar", "small"],
    ["reactions", "Reactions", "small"],
    ["props", "Style props", "bg"],
  ];
  const GFX_IDS = GFX.map((g) => g[0]);
  const GFX_HERO = GFX.filter((g) => g[2] === "hero").map((g) => g[0]);
  const GFX_SMALL = GFX.filter((g) => g[2] === "small").map((g) => g[0]);
  const gset = (fx) =>
    Array.isArray(fx.gset) && fx.gset.length
      ? fx.gset.filter((x) => GFX_IDS.includes(x))
      : GFX_IDS;
  /** What a line gives the graphics: numbers, a split for versus, steps, growth, key words. */
  function sceneOf(s) {
    if (s.scene) return s.scene;
    const t = s.text,
      cl = t.replace(/[^\w$%.,'\s-]/g, ""),
      ws = s.ws.map((w) => w.replace(/[^\w$%]/g, ""));
    let kIdx = -1,
      kLen = 0;
    ws.forEach((w, i) => {
      if (w.length >= 4 && !SCENE_STOP.test(w) && w.length > kLen) {
        kLen = w.length;
        kIdx = i;
      }
    });
    const from = Math.max(0, (kIdx < 0 ? 0 : kIdx) - 1),
      note = s.ws
        .slice(from, from + 4)
        .join(" ")
        .replace(/[.,!?;:]+$/, "");
    let num = null;
    const tm = cl.match(
      /(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|sixty)\s*(minutes?|mins?|hours?|days?|weeks?|months?|years?|seconds?|secs?)/i,
    );
    const g = graphicOf(s);
    if (g && g.kind === "stat")
      num = {
        value: g.value,
        pre: g.pre,
        suf: g.suf,
        frac: g.suf === "%" ? g.ring : 0.78,
        label: g.label || "",
      };
    else if (tm) {
      const n = NUMW[tm[1].toLowerCase()] || +tm[1];
      num = {
        value: n,
        pre: "",
        suf: "",
        frac: 0.7,
        label: tm[2].toUpperCase(),
      };
    }
    const chips = statsOf(s)
      .slice(0, 3)
      .map((x) => ({ v: x.v, l: x.l }));
    const keys = ws
      .filter((w) => w.length >= 4 && !SCENE_STOP.test(w))
      .sort((a, b) => b.length - a.length);
    for (let i = 0; chips.length < 3 && i < keys.length; i++)
      if (!chips.some((c) => c.l.toLowerCase() === keys[i].toLowerCase()))
        chips.push({ v: "★", l: keys[i].toUpperCase().slice(0, 12) });
    const items = t
      .split(/[,;]|\band\b|\bthen\b|\bnext\b|\bfinally\b|\.\s+/i)
      .map((x) => shortWords(x, 4))
      .filter((x) => x.length > 1)
      .slice(0, 3);
    const cmp = t.split(
      /\b(?:vs\.?|versus|instead of|rather than|compared to|but|not)\b/i,
    );
    const compare =
      cmp.length >= 2 && cmp[0].trim() && cmp[1].trim()
        ? { a: shortWords(cmp[0], 3, true), b: shortWords(cmp[1], 3) }
        : null;
    const quote = shortWords(
      s.ws.slice(Math.max(0, from - 1), from + 6).join(" "),
      6,
    );
    const rt = cl.match(/\b([1-5](?:\.\d)?)\s*(?:\/\s*5|stars?|\u2605)/i);
    const MONTHS =
        /\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/i,
      years = (t.match(/\b(19|20)\d{2}\b/g) || []).slice(0, 4),
      flags = COUNTRIES.filter(([, re]) => re.test(t))
        .map(([iso]) => iso)
        .filter((iso, i, a) => a.indexOf(iso) === i)
        .slice(0, 4),
      mon = t.match(MONTHS),
      day = (t.match(/\b([12]?\d|3[01])\b/) || [])[1],
      wordsAll = [
        ...new Set(
          ws
            .filter((w) => w.length >= 4 && !SCENE_STOP.test(w))
            .map((w) => w.toUpperCase()),
        ),
      ].slice(0, 9),
      money =
        (t.match(/[$\u20B9\u20AC\u00A3]\s?\d[\d,.]*\s?[kKmM]?/) || [])[0] ||
        (/\b(money|cash|price|fee|paid|cost|salary|income|rich|earn)/i.test(t)
          ? "MONEY"
          : "");
    return (s.scene = {
      years,
      flags,
      money,
      words: wordsAll,
      month: mon ? mon[1].toUpperCase().slice(0, 3) : "",
      day: day || "",
      period:
        (t.match(/\b(day|week|month|year|deadline|today|tomorrow)\b/i) ||
          [])[1] || "",
      text: t,
      headline: t
        .replace(/[.!?]+$/, "")
        .toUpperCase()
        .split(/\s+/)
        .slice(0, 8),
      rating: rt
        ? Math.min(5, +rt[1])
        : /rating|review|rated|stars?|love|best|favou?rite/i.test(t)
          ? 4.8
          : 0,
      showRating: !!rt,
      people:
        /people|users?|customers?|audience|followers?|everyone|team|nurses|students|creators|community|founders|friends/i.test(
          t,
        ),
      process: /step|then|first|finally|process|workflow|how to|next/i.test(t),
      motif: s.motif || autoMotif(t, s.type) || null,
      note: note || shortWords(t, 4),
      idea: "Idea #" + (s.index + 1),
      num,
      chips,
      items: items.length >= 2 ? items : null,
      compare,
      quote,
      grow: GROWTH_RE.test(t),
      key: kIdx < 0 ? "" : ws[kIdx].toUpperCase(),
      keys: keys.slice(0, 3).map((x) => x.toUpperCase()),
    });
  }
  /** Where the graphics sit: each layout is one big slot and up to two small ones. */
  const LAYOUTS = [
    {
      n: "top",
      wide: true,
      hero: [50, 490, 620, 270],
      smalls: [
        [50, 800, 290, 250],
        [380, 800, 290, 250],
      ],
    },
    {
      n: "bottom",
      wide: true,
      hero: [50, 780, 620, 270],
      smalls: [
        [50, 490, 290, 250],
        [380, 490, 290, 250],
      ],
    },
    {
      n: "left",
      hero: [50, 490, 290, 560],
      smalls: [
        [380, 490, 290, 265],
        [380, 785, 290, 265],
      ],
    },
    {
      n: "right",
      hero: [380, 490, 290, 560],
      smalls: [
        [50, 490, 290, 265],
        [50, 785, 290, 265],
      ],
    },
    { n: "full", wide: true, hero: [50, 490, 620, 560], smalls: [] },
    {
      n: "wide",
      wide: true,
      hero: [50, 490, 620, 340],
      smalls: [[50, 860, 620, 190]],
    },
  ];
  const ENTERS = ["pop", "left", "right", "up", "drop", "flip", "zoom"];
  /** Which graphics this scene uses and where: different from the scene before, and different for every script. */
  function composeOf(p, s) {
    if (s.comp) return s.comp;
    const on = gset(p.fx),
      sc = sceneOf(s),
      prev = s.index > 0 ? composeOf(p, p.scenes[s.index - 1]) : null,
      sd =
        (p.seed +
          (p.fx.gshuffle || 0) * 977 +
          s.index * 131 +
          hashStr(s.text)) >>>
        0,
      i = s.index;
    const heroOk = (h) =>
      on.includes(h) &&
      (h !== "counter" || sc.num) &&
      (h !== "steps" || sc.items) &&
      (h !== "process" || sc.items) &&
      (h !== "compare" || sc.compare) &&
      (h !== "timeline" || sc.years.length >= 2 || sc.items) &&
      (h !== "flags" || sc.flags.length) &&
      (h !== "money" || sc.money) &&
      (h !== "gauge" || sc.num || sc.rating) &&
      (h !== "wordcloud" || sc.words.length >= 4) &&
      (h !== "headline" || s.text.trim());
    const want = [];
    if (sc.num && sc.num.suf === "%") want.push("donut");
    if (sc.num) want.push("counter");
    if (sc.compare) want.push("compare");
    if (sc.grow) want.push("bars", "trend");
    if (sc.items && sc.items.length >= 3 && sc.process) want.push("process");
    if (sc.items) want.push("steps");
    if (sc.people) want.push("people");
    if (sc.flags.length) want.push("flags");
    if (sc.money) want.push("money");
    if (sc.years.length >= 2) want.push("timeline");
    if (sc.rating || (sc.num && sc.num.suf === "%")) want.push("gauge");
    /* how loud and forceful the speaker is in this line (0 to 1): strong lines get the bold graphics */
    const en = s.energy == null ? 0.5 : s.energy;
    if (en > 0.66) want.unshift("callout", "headline", "counter");
    else if (en < 0.33) want.push("wordcloud", "timeline", "steps");
    if (s.type === "hook") want.push("headline", "callout");
    if (
      /system|world|city|build|market|industry|syllabus|course|school|college|map|plan/i.test(
        s.text,
      )
    )
      want.push("isoblocks");
    const pool = GFX_HERO.filter(heroOk),
      fresh = (h) => !prev || prev.hero !== h,
      freshPool = pool.filter(fresh);
    const asked =
      s.want && s.want.gfx && heroOk(s.want.gfx) && (!s.part || fresh(s.want.gfx))
        ? s.want.gfx
        : null;
    const hero =
      asked ||
      want.find((h) => heroOk(h) && fresh(h)) ||
      freshPool[sd % Math.max(1, freshPool.length)] ||
      pool[0] ||
      null;
    const smallPool = GFX_SMALL.filter((x) => on.includes(x)),
      used = prev ? prev.smalls : [],
      prefer = [];
    if (sc.chips.length && sc.chips[0].v !== "\u2605") prefer.push("chips");
    if (sc.rating) prefer.push("stars");
    if (sc.items) prefer.push("checklist");
    if (sc.motif) prefer.push("icon");
    if (/said|says|tweet|post|wrote|reads|quote|according/i.test(s.text))
      prefer.unshift("postcard");
    if (s.index === 0 || /my name|i am|i'm|this is|meet/i.test(s.text))
      prefer.unshift("lowerthird");
    if (sc.month || sc.period) prefer.push("calendar");
    if (en > 0.6 || /love|best|great|amazing|win|fire|wow/i.test(s.text))
      prefer.push("reactions");
    if (s.type !== "hook") prefer.push("check");
    const cand = smallPool.filter((x) => !used.includes(x)),
      rest = (cand.length >= 2 ? cand : smallPool).slice(),
      smalls = [];
    ((s.want && s.want.small) || []).forEach((x) => {
      if (smallPool.includes(x) && !smalls.includes(x) && smalls.length < 2)
        smalls.push(x);
    });
    prefer.forEach((x) => {
      if (
        rest.includes(x) &&
        smalls.length < 2 &&
        !smalls.includes(x) &&
        !used.includes(x) &&
        rnd(sd + smalls.length + prefer.indexOf(x)) > 0.25
      )
        smalls.push(x);
    });
    for (let k = 0; smalls.length < 2 && k < rest.length; k++) {
      const x = rest[(sd + k) % rest.length];
      if (!smalls.includes(x)) smalls.push(x);
    }
    /* a layout that is not the last one, and one that fits the big graphic */
    let lays = LAYOUTS.map((l, k) => k).filter((k) => !prev || prev.lay !== k);
    if (hero === "compare") lays = lays.filter((k) => LAYOUTS[k].wide);
    if (!hero) lays = [0];
    const lay = lays[sd % lays.length] || 0,
      L = LAYOUTS[lay];
    const slots = [];
    if (hero) slots.push([hero, ...L.hero]);
    if (hero)
      L.smalls.forEach((r, k) => smalls[k] && slots.push([smalls[k], ...r]));
    else {
      smalls
        .slice(0, 2)
        .forEach((k, n) => slots.push([k, 50, 500 + n * 280, 620, 260]));
    }
    const enters = slots.map(
      (_, k) => ENTERS[(sd + k * 3 + i) % ENTERS.length],
    );
    if (s.want && s.want.enter && enters.length) enters[0] = s.want.enter;
    return (s.comp = { hero, smalls, lay, slots, enters });
  }
  const sceneEase = (stx, d, len) =>
    easeOutBack(clamp((stx - d) / (len || 0.45)));
  /** Draw one graphic into the rectangle (x, y, w, h). */
  function drawModule(ctx, kind, id, sk, th, x, y, w, h, ta, stx, s, sc, seed) {
    const ink = sk.ink,
      cx = x + w / 2,
      cy = y + h / 2;
    if (kind === "note") {
      surf(ctx, id, x, y, w, h, sk.note, th, seed);
      sText(
        ctx,
        sc.idea,
        cx,
        y + h * 0.17,
        Math.max(14, h * 0.1),
        rgba(ink, 0.6),
        "center",
        sk.font,
        800,
        w - 30,
      );
      const lines = [];
      let cur = "";
      sc.note.split(" ").forEach((wd) => {
        if ((cur + " " + wd).trim().length > 14 && cur) {
          lines.push(cur);
          cur = wd;
        } else cur = (cur + " " + wd).trim();
      });
      if (cur) lines.push(cur);
      const fs = Math.min(34, h * 0.17);
      lines
        .slice(0, 3)
        .forEach((ln, i2, a) =>
          sText(
            ctx,
            ln,
            cx,
            cy + h * 0.08 + (i2 - (a.length - 1) / 2) * fs * 1.2,
            fs,
            ink,
            "center",
            sk.font,
            800,
            w - 30,
          ),
        );
    } else if (kind === "check") {
      drawCheck(ctx, id, sk, th, cx, cy, Math.min(w, h) * 0.78, stx - 0.35);
    } else if (kind === "chips") {
      sc.chips.forEach((c, i2) => {
        const e = easeOutCubic(clamp((stx - 0.3 - i2 * 0.14) / 0.5)),
          ch = Math.min(60, (h - 16) / 3),
          yy = y + i2 * (ch + 10),
          fill = sk.chips[i2 % 3],
          label =
            c.v === "★"
              ? "★ " + c.l.toLowerCase()
              : c.v +
                (/^\$|^[€£]/.test(c.v) && /^(MO|YR|DAY|WK|HR|MIN)$/.test(c.l)
                  ? "/"
                  : " ") +
                c.l.toLowerCase();
        ctx.save();
        ctx.globalAlpha *= e;
        ctx.translate((1 - e) * 80 + Math.sin(ta * 1.2 + i2) * 3, 0);
        surf(ctx, id, x, yy, w, ch, fill, th, seed + i2 * 5);
        sText(
          ctx,
          label,
          cx,
          yy + ch / 2 + 1,
          Math.min(30, ch * 0.52),
          sk.chipInk && fill ? sk.chipInk : ink,
          "center",
          sk.font,
          800,
          w - 26,
        );
        if (id === "marker") {
          ctx.strokeStyle = "#dc2626";
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(x + 18, yy + ch - 6);
          ctx.lineTo(x + w - 18, yy + ch - 4);
          ctx.stroke();
        }
        ctx.restore();
      });
    } else if (kind === "meter") {
      surf(ctx, id, x, y, w, h, sk.note, th, seed);
      const labels = sc.keys.length ? sc.keys : ["IDEA", "IMPACT", "SPEED"];
      labels.slice(0, 3).forEach((lb, i2) => {
        const yy = y + 22 + i2 * ((h - 34) / 3),
          f =
            (0.45 + rnd(seed + i2 * 3) * 0.5) *
            easeOutCubic(clamp((stx - 0.3 - i2 * 0.15) / 0.8));
        sText(
          ctx,
          lb,
          x + 18,
          yy + 10,
          Math.min(20, h * 0.09),
          rgba(ink, 0.85),
          "left",
          sk.font,
          800,
          w - 36,
        );
        ctx.fillStyle = rgba(ink, 0.15);
        const bw = w - 36;
        if (id === "pixel" || id === "comic")
          ctx.fillRect(x + 18, yy + 26, bw, 14);
        else {
          rr(ctx, x + 18, yy + 26, bw, 14, 7);
          ctx.fill();
        }
        ctx.fillStyle = [sk.ring, sk.ok, th.ac2][i2 % 3];
        if (id === "pixel" || id === "comic")
          ctx.fillRect(x + 18, yy + 26, bw * f, 14);
        else {
          rr(ctx, x + 18, yy + 26, Math.max(14, bw * f), 14, 7);
          ctx.fill();
        }
      });
    } else if (kind === "quote") {
      surf(ctx, id, x, y, w, h, sk.note, th, seed);
      sText(
        ctx,
        "“",
        x + 34,
        y + 44,
        Math.min(90, h * 0.4),
        rgba(sk.ring, 0.9),
        "center",
        sk.font,
        900,
      );
      const lines = [];
      let cur = "";
      sc.quote.split(" ").forEach((wd) => {
        if ((cur + " " + wd).trim().length > 15 && cur) {
          lines.push(cur);
          cur = wd;
        } else cur = (cur + " " + wd).trim();
      });
      if (cur) lines.push(cur);
      const fs = Math.min(30, h * 0.15);
      lines
        .slice(0, 3)
        .forEach((ln, i2, a) =>
          sText(
            ctx,
            ln,
            cx + 8,
            cy + 12 + (i2 - (a.length - 1) / 2) * fs * 1.2,
            fs,
            ink,
            "center",
            sk.font,
            800,
            w - 44,
          ),
        );
    } else if (kind === "tag") {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.1 + Math.sin(ta * 1.1) * 0.03);
      const tw = w * 0.92,
        th2 = Math.min(h * 0.5, 110);
      surf(
        ctx,
        id,
        -tw / 2,
        -th2 / 2,
        tw,
        th2,
        sk.chips[1] || sk.note,
        th,
        seed,
      );
      ctx.fillStyle = rgba(ink, 0.5);
      ctx.beginPath();
      ctx.arc(-tw / 2 + 22, 0, 7, 0, 6.3);
      ctx.fill();
      sText(
        ctx,
        sc.key || "KEY",
        8,
        2,
        Math.min(44, th2 * 0.5),
        sk.chipInk && sk.chips[1] ? sk.chipInk : ink,
        "center",
        sk.font,
        900,
        tw - 70,
      );
      ctx.restore();
    } else if (kind === "counter") {
      const n = sc.num || { value: 0, pre: "", suf: "", frac: 0.7, label: "" };
      surf(ctx, id, x, y, w, h, sk.note, th, seed);
      const v = n.value * easeOutExpo(clamp((stx - 0.2) / 1.1)),
        str =
          n.pre +
          (n.value % 1 ? v.toFixed(1) : Math.round(v).toLocaleString("en-US")) +
          n.suf;
      sText(
        ctx,
        str,
        cx,
        cy - h * 0.08,
        Math.min(h * 0.5, 120),
        ink,
        "center",
        sk.font,
        900,
        w - 50,
      );
      if (n.label)
        sText(
          ctx,
          n.label,
          cx,
          cy + h * 0.27,
          Math.min(26, h * 0.1),
          rgba(ink, 0.65),
          "center",
          sk.font,
          800,
          w - 50,
        );
      const bx = x + 30,
        bw = w - 60,
        by = y + h - 30;
      ctx.fillStyle = rgba(ink, 0.15);
      ctx.fillRect(bx, by, bw, 10);
      ctx.fillStyle = sk.ring;
      ctx.fillRect(
        bx,
        by,
        bw * clamp(n.frac) * easeOutCubic(clamp((stx - 0.2) / 1.2)),
        10,
      );
    } else if (kind === "bars") {
      surf(ctx, id, x, y, w, h, sk.note, th, seed);
      const n = 6,
        pad = 30,
        bw = (w - pad * 2) / n - 12,
        base = y + h - 34;
      const tops = [];
      for (let i2 = 0; i2 < n; i2++) {
        const hh =
            (h - 90) *
            (0.28 + (i2 / (n - 1)) * 0.62 + (rnd(seed + i2) - 0.5) * 0.14) *
            easeOutCubic(clamp((stx - 0.25 - i2 * 0.1) / 0.6)),
          bx = x + pad + i2 * (bw + 12);
        ctx.fillStyle = i2 === n - 1 ? sk.ok : rgba(sk.ring, 0.6);
        if (id === "pixel" || id === "comic" || id === "chalk")
          ctx.fillRect(bx, base - hh, bw, hh);
        else {
          rr(ctx, bx, base - hh, bw, hh, 8);
          ctx.fill();
        }
        tops.push([bx + bw / 2, base - hh - 14]);
      }
      ctx.strokeStyle = th.ac2;
      ctx.lineWidth = 5;
      ctx.lineJoin = "round";
      strokePoly(ctx, tops, clamp((stx - 0.7) / 0.9));
    } else if (kind === "trend") {
      surf(ctx, id, x, y, w, h, sk.note, th, seed);
      ctx.strokeStyle = rgba(ink, 0.12);
      ctx.lineWidth = 2;
      for (let i2 = 1; i2 < 4; i2++) {
        ctx.beginPath();
        ctx.moveTo(x + 24, y + (h * i2) / 4);
        ctx.lineTo(x + w - 24, y + (h * i2) / 4);
        ctx.stroke();
      }
      const pts = [];
      for (let i2 = 0; i2 < 7; i2++)
        pts.push([
          x + 34 + (i2 / 6) * (w - 68),
          y +
            h -
            34 -
            (h - 80) *
              (0.12 + (i2 / 6) * 0.7 + (rnd(seed + i2 * 2) - 0.4) * 0.16),
        ]);
      const pr = clamp((stx - 0.3) / 1.2);
      ctx.strokeStyle = sk.ring;
      ctx.lineWidth = 8;
      ctx.lineCap = ctx.lineJoin = "round";
      strokePoly(ctx, pts, pr);
      const k2 = Math.min(
          pts.length - 1,
          Math.floor(pr * (pts.length - 1) + 0.001),
        ),
        pt = pts[k2];
      ctx.fillStyle = sk.ok;
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], 12, 0, 6.3);
      ctx.fill();
    } else if (kind === "steps") {
      const its = sc.items || [sc.note];
      const rh = (h - 12 * (its.length - 1)) / its.length;
      its.forEach((it, i2) => {
        const e = easeOutCubic(clamp((stx - 0.2 - i2 * 0.25) / 0.5)),
          yy = y + i2 * (rh + 12);
        ctx.save();
        ctx.globalAlpha *= e;
        ctx.translate(-(1 - e) * 60, 0);
        surf(
          ctx,
          id,
          x,
          yy,
          w,
          rh,
          sk.chips[i2 % 3] || sk.note,
          th,
          seed + i2 * 4,
        );
        ctx.fillStyle = sk.ring;
        ctx.beginPath();
        ctx.arc(x + 44, yy + rh / 2, Math.min(26, rh * 0.36), 0, 6.3);
        ctx.fill();
        sText(
          ctx,
          String(i2 + 1),
          x + 44,
          yy + rh / 2 + 1,
          Math.min(30, rh * 0.42),
          "#fff",
          "center",
          sk.font,
          900,
        );
        const txt = it.charAt(0).toUpperCase() + it.slice(1);
        sText(
          ctx,
          txt,
          x + 84,
          yy + rh / 2 + 1,
          Math.min(34, rh * 0.42),
          sk.chipInk && sk.chips[i2 % 3] ? sk.chipInk : ink,
          "left",
          sk.font,
          800,
          w - 110,
        );
        ctx.restore();
      });
    } else if (kind === "compare") {
      const cmp = sc.compare || { a: "before", b: "after" },
        cw = (w - 70) / 2,
        e = easeOutCubic(clamp((stx - 0.15) / 0.6));
      [
        [x - (1 - e) * 120, cmp.a, false],
        [x + cw + 70 + (1 - e) * 120, cmp.b, true],
      ].forEach(([xx, lab, win]) => {
        surf(
          ctx,
          id,
          xx,
          y,
          cw,
          h,
          win ? sk.chips[1] || sk.note : sk.note,
          th,
          seed + (win ? 7 : 0),
        );
        ctx.save();
        ctx.translate(xx + cw / 2, y + h * 0.3);
        ctx.strokeStyle = win ? sk.ok : "#ef4444";
        ctx.lineWidth = 12;
        ctx.lineCap = ctx.lineJoin = "round";
        const m = Math.min(26, h * 0.12);
        ctx.beginPath();
        if (win) {
          ctx.moveTo(-m, 0);
          ctx.lineTo(-m * 0.3, m * 0.8);
          ctx.lineTo(m, -m * 0.8);
        } else {
          ctx.moveTo(-m, -m);
          ctx.lineTo(m, m);
          ctx.moveTo(m, -m);
          ctx.lineTo(-m, m);
        }
        ctx.stroke();
        ctx.restore();
        sText(
          ctx,
          (lab || (win ? "after" : "before")).toUpperCase(),
          xx + cw / 2,
          y + h * 0.66,
          Math.min(36, h * 0.16),
          sk.chipInk && sk.chips[1] && win ? sk.chipInk : ink,
          "center",
          sk.font,
          900,
          cw - 24,
        );
      });
      const vs = sceneEase(stx, 0.4, 0.4);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(Math.max(0.01, vs), Math.max(0.01, vs));
      ctx.fillStyle = th.ac2;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, 6.3);
      ctx.fill();
      sText(ctx, "VS", 0, 2, 26, "#fff", "center", sk.font, 900);
      ctx.restore();
    } else if (kind === "callout") {
      const e = sceneEase(stx, 0.1, 0.5),
        word = sc.key || sc.note.toUpperCase();
      ctx.save();
      ctx.translate(cx, cy + Math.sin(ta * 1.2) * 4);
      ctx.rotate(-0.05 + Math.sin(ta * 0.8) * 0.02);
      ctx.scale(Math.max(0.01, e), Math.max(0.01, e));
      if (id === "comic") {
        ctx.fillStyle = "#ef4444";
        ctx.strokeStyle = "#111";
        ctx.lineWidth = 6;
        ctx.beginPath();
        for (let i2 = 0; i2 < 26; i2++) {
          const a = (i2 / 26) * 6.2832,
            r = i2 % 2 ? 0.52 : 1;
          ctx.lineTo(Math.cos(a) * r * w * 0.5, Math.sin(a) * r * h * 0.5);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        sText(
          ctx,
          word,
          0,
          2,
          Math.min(64, h * 0.26),
          "#fff",
          "center",
          sk.font,
          900,
          w * 0.5,
        );
      } else {
        const bw = w * 0.9,
          bh = Math.min(h * 0.62, 150);
        surf(
          ctx,
          id,
          -bw / 2,
          -bh / 2,
          bw,
          bh,
          sk.chips[1] || sk.note || rgba(th.ac, 0.9),
          th,
          seed,
        );
        sText(
          ctx,
          word,
          0,
          2,
          Math.min(76, bh * 0.52),
          id === "chalk" || id === "retro" || id === "pixel"
            ? ink
            : sk.chipInk && sk.chips[1]
              ? sk.chipInk
              : ink,
          "center",
          sk.font,
          900,
          bw - 50,
        );
      }
      ctx.restore();
    } else if (kind === "isoblocks") {
      /* isometric blocks rising from a dashed floor, with a ball rolling between them */
      const cols = 4,
        rowsN = 3,
        tw = Math.min(
          ((w * 0.92) / (cols + rowsN)) * 1.0,
          ((h * 0.9) / (cols + rowsN)) * 2,
        ),
        th2 = tw / 2,
        ox = cx - ((cols - rowsN) * tw) / 4,
        oy = y + h * 0.3,
        sh = (c, f) => {
          const [r, g, b] = rgb(c);
          return `rgb(${Math.round(r * f)},${Math.round(g * f)},${Math.round(b * f)})`;
        },
        base = lum(th.fg) > 0.5 ? "#d9d9d9" : "#3a3a3a";
      const P = (i, j, z) => [
        ox + ((i - j) * tw) / 2,
        oy + ((i + j) * th2) / 2 - z,
      ];
      ctx.save();
      ctx.strokeStyle = rgba(th.fg, 0.35);
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 7]);
      for (let i2 = 0; i2 <= cols; i2++) {
        const a2 = P(i2, 0, 0),
          b2 = P(i2, rowsN, 0);
        ctx.beginPath();
        ctx.moveTo(a2[0], a2[1]);
        ctx.lineTo(b2[0], b2[1]);
        ctx.stroke();
      }
      for (let j2 = 0; j2 <= rowsN; j2++) {
        const a2 = P(0, j2, 0),
          b2 = P(cols, j2, 0);
        ctx.beginPath();
        ctx.moveTo(a2[0], a2[1]);
        ctx.lineTo(b2[0], b2[1]);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      const cells = [];
      for (let i2 = 0; i2 < cols; i2++)
        for (let j2 = 0; j2 < rowsN; j2++) cells.push([i2, j2]);
      cells.sort((p1, p2) => p1[0] + p1[1] - (p2[0] + p2[1]));
      const hot = Math.floor(rnd(seed) * cells.length);
      cells.forEach(([i2, j2], idx) => {
        const hh =
            th2 *
              (0.5 + rnd(seed + i2 * 7 + j2 * 13) * 2.2) *
              easeOutCubic(clamp((stx - 0.1 - (i2 + j2) * 0.09) / 0.7)) +
            Math.sin(ta * 1.4 + i2 * 0.8 + j2) * 3,
          col = idx === hot ? th.ac : base,
          s0 = 0.86;
        if (hh < 1) return;
        const a2 = P(i2 + (1 - s0) / 2, j2 + (1 - s0) / 2, hh),
          bTop = P(i2 + (1 - s0) / 2 + s0, j2 + (1 - s0) / 2, hh),
          cTop = P(i2 + (1 - s0) / 2 + s0, j2 + (1 - s0) / 2 + s0, hh),
          dTop = P(i2 + (1 - s0) / 2, j2 + (1 - s0) / 2 + s0, hh),
          bBot = P(i2 + (1 - s0) / 2 + s0, j2 + (1 - s0) / 2, 0),
          cBot = P(i2 + (1 - s0) / 2 + s0, j2 + (1 - s0) / 2 + s0, 0),
          dBot = P(i2 + (1 - s0) / 2, j2 + (1 - s0) / 2 + s0, 0);
        const face = (pts, c) => {
          ctx.fillStyle = c;
          ctx.beginPath();
          pts.forEach((q, k2) =>
            k2 ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]),
          );
          ctx.closePath();
          ctx.fill();
        };
        face([dTop, cTop, cBot, dBot], sh(col, 0.62)); // left face
        face([bTop, cTop, cBot, bBot], sh(col, 0.8)); // right face
        face([a2, bTop, cTop, dTop], sh(col, 1)); // top face
      });
      /* a ball rolling along the front of the floor */
      const bt = (ta * 0.35) % 1,
        bp = P(bt * cols, rowsN + 0.35, 14);
      ctx.fillStyle = "#fff";
      ctx.shadowColor = "rgba(0,0,0,.4)";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(bp[0], bp[1], 13, 0, 6.3);
      ctx.fill();
      ctx.restore();
    } else if (kind === "headline") {
      /* a big two-line headline: the first half plain, the second half in the accent colour */
      const ws = sc.headline,
        e2 = easeOutCubic(clamp(stx / 0.6)),
        lines2 = [
          ws.slice(0, Math.ceil(ws.length / 2)).join(" "),
          ws.slice(Math.ceil(ws.length / 2)).join(" "),
        ].filter(Boolean),
        fs0 = Math.min(h * 0.3, 96);
      ctx.save();
      lines2.forEach((ln, i2) => {
        const sz = fitSize(ctx, ln, fs0, w - 30, 900),
          yy = cy + (i2 - (lines2.length - 1) / 2) * sz * 1.18,
          a2 = easeOutCubic(clamp((stx - i2 * 0.25) / 0.5));
        ctx.globalAlpha *= a2;
        if ("filter" in ctx && a2 < 1)
          ctx.filter = `blur(${((1 - a2) * 12).toFixed(1)}px)`;
        sText(
          ctx,
          ln,
          cx,
          yy + (1 - e2) * 24,
          sz,
          i2 === lines2.length - 1 && lines2.length > 1 ? "#ef4444" : sk.ink,
          "center",
          sk.font,
          900,
          w - 30,
        );
        ctx.restore();
        ctx.save();
      });
      ctx.restore();
    } else if (kind === "postcard") {
      /* a social post: avatar, name, a tick, the line itself and a row of numbers */
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,.35)";
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 10;
      ctx.fillStyle = "#ffffff";
      rr(ctx, x, y, w, h, 18);
      ctx.fill();
      ctx.restore();
      const pad = Math.max(14, w * 0.05),
        av = Math.min(34, h * 0.14);
      const g3 = ctx.createLinearGradient(
        x + pad,
        y + pad,
        x + pad + av * 2,
        y + pad + av * 2,
      );
      g3.addColorStop(0, th.ac);
      g3.addColorStop(1, th.ac2);
      ctx.fillStyle = g3;
      ctx.beginPath();
      ctx.arc(x + pad + av, y + pad + av, av, 0, 6.3);
      ctx.fill();
      const hn = String(sc.handle || "yourbrand").replace(/^@/, "");
      sText(
        ctx,
        hn.charAt(0).toUpperCase(),
        x + pad + av,
        y + pad + av + 1,
        av * 1.1,
        "#fff",
        "center",
        FONT,
        900,
      );
      sText(
        ctx,
        hn,
        x + pad + av * 2 + 10,
        y + pad + av * 0.75,
        Math.min(20, h * 0.085),
        "#111",
        "left",
        FONT,
        800,
        w * 0.6,
      );
      ctx.fillStyle = "#1d9bf0";
      ctx.beginPath();
      ctx.arc(
        x + pad + av * 2 + 18 + Math.min(w * 0.4, ctx.measureText(hn).width),
        y + pad + av * 0.75,
        7,
        0,
        6.3,
      );
      ctx.fill();
      sText(
        ctx,
        "@" + hn,
        x + pad + av * 2 + 10,
        y + pad + av * 1.4,
        Math.min(16, h * 0.07),
        "#6b7280",
        "left",
        FONT,
        600,
        w * 0.6,
      );
      const lines3 = [];
      let cur2 = "";
      String(sc.text || sc.note)
        .split(" ")
        .forEach((wd) => {
          if ((cur2 + " " + wd).trim().length > Math.max(18, w / 14) && cur2) {
            lines3.push(cur2);
            cur2 = wd;
          } else cur2 = (cur2 + " " + wd).trim();
        });
      if (cur2) lines3.push(cur2);
      const fs3 = Math.min(26, h * 0.1),
        ty0 = y + pad + av * 2 + 18;
      lines3
        .slice(
          0,
          Math.max(2, Math.floor((h - av * 2 - pad * 3 - 28) / (fs3 * 1.25))),
        )
        .forEach((ln, i2) => {
          const a3 = easeOutCubic(clamp((stx - 0.2 - i2 * 0.12) / 0.4));
          ctx.save();
          ctx.globalAlpha *= a3;
          sText(
            ctx,
            ln,
            x + pad,
            ty0 + i2 * fs3 * 1.25 + fs3 * 0.5,
            fs3,
            "#111",
            "left",
            FONT,
            600,
            w - pad * 2,
          );
          ctx.restore();
        });
      sText(
        ctx,
        "♥      ↻      ➤",
        x + pad,
        y + h - pad * 0.9,
        Math.min(15, h * 0.065),
        "#6b7280",
        "left",
        FONT,
        600,
        w - pad * 2,
      );
    } else if (kind === "timeline") {
      /* a line with milestones: years from the words, or the steps, or the key words */
      const pts = (sc.years.length >= 2 ? sc.years : sc.items || sc.keys).slice(
          0,
          4,
        ),
        n = Math.max(2, pts.length),
        x0 = x + 50,
        x1 = x + w - 50,
        yy = cy,
        prog = easeOutCubic(clamp((stx - 0.1) / 1.2));
      ctx.lineCap = "round";
      ctx.strokeStyle = rgba("#ffffff", 0.25);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(x0, yy);
      ctx.lineTo(x1, yy);
      ctx.stroke();
      ctx.strokeStyle = th.ac;
      ctx.beginPath();
      ctx.moveTo(x0, yy);
      ctx.lineTo(x0 + (x1 - x0) * prog, yy);
      ctx.stroke();
      pts.forEach((lab, i2) => {
        const px = x0 + ((x1 - x0) * i2) / Math.max(1, pts.length - 1),
          on2 = prog >= i2 / Math.max(1, pts.length - 1) - 0.001,
          up = i2 % 2 === 0;
        ctx.fillStyle = on2 ? th.ac : "#6b7280";
        ctx.beginPath();
        ctx.arc(px, yy, on2 ? 15 : 11, 0, 6.3);
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 4;
        ctx.stroke();
        const txt = String(lab).toUpperCase().slice(0, 14),
          sz = Math.min(
            34,
            ((x1 - x0) / (n * 0.62 * Math.max(4, txt.length))) * 6,
          );
        ctx.font = `900 ${Math.max(18, sz)}px ${sk.font}`;
        const tw = ctx.measureText(txt).width + 24;
        ctx.save();
        ctx.globalAlpha *= on2 ? 1 : 0.35;
        ctx.fillStyle = "rgba(0,0,0,.55)";
        rr(ctx, px - tw / 2, yy + (up ? -68 : 28), tw, 44, 12);
        ctx.fill();
        sText(
          ctx,
          txt,
          px,
          yy + (up ? -46 : 50),
          Math.max(18, sz),
          "#fff",
          "center",
          sk.font,
          900,
          tw,
        );
        ctx.restore();
      });
    } else if (kind === "flags") {
      const fl = sc.flags.length ? sc.flags : ["IN"],
        n = fl.length,
        d = Math.min(h * 0.62, (w - 40) / n - 24, 150);
      fl.forEach((iso, i2) => {
        const px = cx + (i2 - (n - 1) / 2) * (d + 28),
          e2 = easeOutBack(clamp((stx - 0.1 - i2 * 0.18) / 0.5)),
          bob = Math.sin(ta * 1.5 + i2) * 5;
        ctx.save();
        ctx.translate(px, cy + bob);
        ctx.scale(Math.max(0.01, e2), Math.max(0.01, e2));
        ctx.shadowColor = "rgba(0,0,0,.35)";
        ctx.shadowBlur = 18;
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(0, 0, d / 2, 0, 6.3);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.font = `${Math.round(d * 0.62)}px ${FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#000";
        ctx.fillText(flagOf(iso), 0, 3);
        ctx.restore();
        sText(
          ctx,
          iso,
          px,
          cy + d / 2 + 26,
          24,
          "#fff",
          "center",
          sk.font,
          900,
        );
      });
    } else if (kind === "money") {
      /* stacks of coins growing, with the amount said in the line */
      const stacks = 4,
        cw = Math.min(70, (w - 80) / (stacks + 1)),
        base = y + h * 0.78;
      for (let i2 = 0; i2 < stacks; i2++) {
        const cxx = x + w * 0.2 + (i2 * (w * 0.6)) / (stacks - 1),
          cnt = Math.round(
            (2 + i2 * 2) * easeOutCubic(clamp((stx - 0.1 - i2 * 0.15) / 0.7)),
          );
        for (let k2 = 0; k2 < cnt; k2++) {
          const cyy = base - k2 * 11 + Math.sin(ta * 2 + i2) * 1.5;
          const g2 = ctx.createLinearGradient(cxx - cw / 2, 0, cxx + cw / 2, 0);
          g2.addColorStop(0, "#b8860b");
          g2.addColorStop(0.5, "#ffd54a");
          g2.addColorStop(1, "#b8860b");
          ctx.fillStyle = g2;
          ctx.beginPath();
          ctx.ellipse(cxx, cyy, cw / 2, 9, 0, 0, 6.3);
          ctx.fill();
          ctx.fillStyle = "#e0a800";
          ctx.fillRect(cxx - cw / 2, cyy, cw, 11);
          ctx.beginPath();
          ctx.ellipse(cxx, cyy + 11, cw / 2, 9, 0, 0, Math.PI);
          ctx.fill();
        }
      }
      const amt = sc.money === "MONEY" ? "" : sc.money;
      if (amt) {
        ctx.save();
        ctx.fillStyle = "rgba(0,0,0,.55)";
        const aw = Math.min(w - 40, 260);
        rr(ctx, cx - aw / 2, y + 4, aw, 62, 16);
        ctx.fill();
        sText(
          ctx,
          amt.toUpperCase(),
          cx,
          y + 36,
          44,
          "#ffd54a",
          "center",
          sk.font,
          900,
          aw - 24,
        );
        ctx.restore();
      }
    } else if (kind === "gauge") {
      surf(ctx, id, x, y, w, h, sk.note, th, seed);
      const R = Math.min(w * 0.38, h * 0.62),
        gx = cx,
        gy = y + h * 0.72,
        val = sc.rating
          ? sc.rating / 5
          : sc.num
            ? sc.num.suf === "%"
              ? sc.num.frac
              : 0.7
            : 0.7,
        pr = easeOutCubic(clamp((stx - 0.2) / 1.1)) * val;
      ctx.lineCap = "round";
      ctx.lineWidth = R * 0.22;
      ctx.strokeStyle = rgba(sk.ink, 0.15);
      ctx.beginPath();
      ctx.arc(gx, gy, R, Math.PI, 0);
      ctx.stroke();
      const g3 = ctx.createLinearGradient(gx - R, 0, gx + R, 0);
      g3.addColorStop(0, "#ef4444");
      g3.addColorStop(0.5, "#f59e0b");
      g3.addColorStop(1, "#22c55e");
      ctx.strokeStyle = g3;
      ctx.beginPath();
      ctx.arc(gx, gy, R, Math.PI, Math.PI + Math.PI * pr);
      ctx.stroke();
      const ang = Math.PI + Math.PI * pr;
      ctx.strokeStyle = sk.ink;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + Math.cos(ang) * R * 0.78, gy + Math.sin(ang) * R * 0.78);
      ctx.stroke();
      ctx.fillStyle = sk.ink;
      ctx.beginPath();
      ctx.arc(gx, gy, 11, 0, 6.3);
      ctx.fill();
      const lab = sc.rating
        ? sc.rating.toFixed(1) + " / 5"
        : sc.num
          ? sc.num.pre + sc.num.value + sc.num.suf
          : "";
      if (lab)
        sText(
          ctx,
          lab,
          gx,
          gy + R * 0.34,
          Math.min(40, R * 0.34),
          sk.ink,
          "center",
          sk.font,
          900,
          R * 1.6,
        );
    } else if (kind === "wordcloud") {
      /* the line's own key words drifting about, the strongest one big and in colour */
      const ws2 = sc.words.slice(0, 8),
        cols = 3,
        rowsN = Math.ceil(ws2.length / cols);
      ws2.forEach((wd, i2) => {
        const col = i2 % cols,
          row = Math.floor(i2 / cols),
          big = i2 === 0,
          sz = big ? Math.min(54, h * 0.24) : Math.min(30, h * 0.14),
          px =
            x + ((col + 0.5) * w) / cols + Math.sin(ta * 0.9 + i2 * 1.7) * 10,
          py = y + ((row + 0.5) * h) / rowsN + Math.cos(ta * 0.8 + i2) * 7,
          a2 = easeOutCubic(clamp((stx - 0.1 - i2 * 0.1) / 0.5));
        ctx.save();
        ctx.globalAlpha *= a2;
        ctx.font = `900 ${sz}px ${sk.font}`;
        const tw = Math.min(w / cols - 6, ctx.measureText(wd).width + 26);
        ctx.fillStyle = big ? th.ac : "rgba(0,0,0,.5)";
        rr(ctx, px - tw / 2, py - sz * 0.72, tw, sz * 1.45, sz * 0.4);
        ctx.fill();
        sText(
          ctx,
          wd,
          px,
          py + 1,
          sz,
          big && lum(th.ac) > 0.62 ? "#111" : "#fff",
          "center",
          sk.font,
          900,
          tw - 14,
        );
        ctx.restore();
      });
    } else if (kind === "lowerthird") {
      /* a TV-style name bar sliding in from the left */
      const e2 = easeOutCubic(clamp((stx - 0.05) / 0.6)),
        bh = Math.min(h * 0.6, 92),
        by2 = cy - bh / 2,
        bw = (w - 10) * e2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, by2 - 6, bw + 6, bh + 12);
      ctx.clip();
      ctx.fillStyle = "rgba(10,10,14,.78)";
      rr(ctx, x, by2, w - 10, bh, 14);
      ctx.fill();
      ctx.fillStyle = th.ac;
      rr(ctx, x, by2, 16, bh, 8);
      ctx.fill();
      sText(
        ctx,
        sc.handle ? "@" + sc.handle : "",
        x + 34,
        by2 + bh * 0.3,
        Math.min(18, bh * 0.2),
        rgba("#ffffff", 0.7),
        "left",
        sk.font,
        800,
        w - 60,
      );
      sText(
        ctx,
        sc.note,
        x + 34,
        by2 + bh * 0.68,
        Math.min(34, bh * 0.38),
        "#fff",
        "left",
        sk.font,
        900,
        w - 60,
      );
      ctx.restore();
    } else if (kind === "calendar") {
      const cw2 = Math.min(w * 0.8, h * 0.9),
        ch2 = cw2 * 0.95,
        cx0 = cx - cw2 / 2,
        cy0 = cy - ch2 / 2,
        e2 = easeOutBack(clamp((stx - 0.1) / 0.5));
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(Math.max(0.01, e2), Math.max(0.01, e2));
      ctx.translate(-cx, -cy);
      ctx.shadowColor = "rgba(0,0,0,.35)";
      ctx.shadowBlur = 20;
      ctx.fillStyle = "#fff";
      rr(ctx, cx0, cy0, cw2, ch2, 18);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ef4444";
      ctx.beginPath();
      ctx.moveTo(cx0, cy0 + 40);
      ctx.lineTo(cx0, cy0 + 18);
      ctx.quadraticCurveTo(cx0, cy0, cx0 + 18, cy0);
      ctx.lineTo(cx0 + cw2 - 18, cy0);
      ctx.quadraticCurveTo(cx0 + cw2, cy0, cx0 + cw2, cy0 + 18);
      ctx.lineTo(cx0 + cw2, cy0 + 40);
      ctx.closePath();
      ctx.fill();
      sText(
        ctx,
        sc.month ||
          String(sc.period || "DAY")
            .toUpperCase()
            .slice(0, 8),
        cx,
        cy0 + 21,
        Math.min(24, ch2 * 0.15),
        "#fff",
        "center",
        FONT,
        900,
        cw2 - 20,
      );
      sText(
        ctx,
        String(sc.day || s.index + 1),
        cx,
        cy0 + 40 + (ch2 - 40) / 2,
        Math.min(80, ch2 * 0.5),
        "#111",
        "center",
        FONT,
        900,
        cw2 - 24,
      );
      ctx.restore();
    } else if (kind === "reactions") {
      /* hearts, fire and claps floating up, more of them when the speaker is loud */
      const em = ["❤️", "🔥", "👏", "💯", "🙌"],
        n = 5 + Math.round((s.energy == null ? 0.5 : s.energy) * 5);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let i2 = 0; i2 < n; i2++) {
        const ph =
            (ta * (0.25 + rnd(seed + i2) * 0.2) + rnd(seed + i2 * 3)) % 1,
          px =
            x +
            w * (0.12 + 0.76 * rnd(seed + i2 * 5)) +
            Math.sin(ph * 9 + i2) * 12,
          py = y + h * (1.05 - ph * 1.15);
        ctx.save();
        ctx.globalAlpha *= Math.min(1, ph * 6) * Math.min(1, (1 - ph) * 3);
        ctx.font = `${Math.round(34 + rnd(seed + i2 * 7) * 26)}px ${FONT}`;
        ctx.fillText(em[i2 % em.length], px, py);
        ctx.restore();
      }
    } else if (kind === "donut") {
      surf(ctx, id, x, y, w, h, sk.note, th, seed);
      const R = Math.min(w, h) * 0.3,
        frac =
          sc.num && sc.num.suf === "%" ? sc.num.frac : 0.3 + rnd(seed) * 0.55,
        pr = easeOutCubic(clamp((stx - 0.2) / 1.1));
      ctx.lineWidth = R * 0.34;
      ctx.lineCap = id === "pixel" ? "butt" : "round";
      ctx.strokeStyle = rgba(ink, 0.14);
      ctx.beginPath();
      ctx.arc(cx, cy - h * 0.04, R, 0, 6.3);
      ctx.stroke();
      ctx.strokeStyle = sk.ring;
      ctx.beginPath();
      ctx.arc(
        cx,
        cy - h * 0.04,
        R,
        -Math.PI / 2,
        -Math.PI / 2 + 6.2832 * frac * pr,
      );
      ctx.stroke();
      ctx.strokeStyle = th.ac2;
      ctx.lineWidth = R * 0.12;
      ctx.beginPath();
      ctx.arc(
        cx,
        cy - h * 0.04,
        R * 0.62,
        -Math.PI / 2,
        -Math.PI / 2 + 6.2832 * (1 - frac) * pr * 0.6,
      );
      ctx.stroke();
      sText(
        ctx,
        Math.round(frac * 100 * pr) + "%",
        cx,
        cy - h * 0.04,
        R * 0.62,
        ink,
        "center",
        sk.font,
        900,
        R * 1.2,
      );
      sText(
        ctx,
        sc.num && sc.num.label ? sc.num.label : sc.key || sc.note.toUpperCase(),
        cx,
        y + h - 26,
        Math.min(22, h * 0.08),
        rgba(ink, 0.7),
        "center",
        sk.font,
        800,
        w - 30,
      );
    } else if (kind === "process") {
      const its = (sc.items || sc.keys || [sc.note]).slice(0, 3),
        horiz = w > h * 1.2,
        n = its.length;
      its.forEach((it, i2) => {
        const e = easeOutCubic(clamp((stx - 0.2 - i2 * 0.3) / 0.5)),
          bw = horiz ? (w - 60) / n : w,
          bh = horiz ? h : (h - 50) / n,
          bx = horiz ? x + i2 * (bw + 30) : x,
          by = horiz ? y : y + i2 * (bh + 25);
        ctx.save();
        ctx.globalAlpha *= e;
        surf(
          ctx,
          id,
          bx,
          by,
          bw,
          bh,
          sk.chips[i2 % 3] || sk.note,
          th,
          seed + i2 * 4,
        );
        ctx.fillStyle = sk.ring;
        ctx.beginPath();
        ctx.arc(bx + bw / 2, by + bh * 0.3, Math.min(24, bh * 0.14), 0, 6.3);
        ctx.fill();
        sText(
          ctx,
          String(i2 + 1),
          bx + bw / 2,
          by + bh * 0.3 + 1,
          26,
          "#fff",
          "center",
          sk.font,
          900,
        );
        const txt = it.charAt(0).toUpperCase() + it.slice(1);
        sText(
          ctx,
          txt,
          bx + bw / 2,
          by + bh * 0.68,
          Math.min(30, bh * 0.15),
          sk.chipInk && sk.chips[i2 % 3] ? sk.chipInk : ink,
          "center",
          sk.font,
          800,
          bw - 22,
        );
        ctx.restore();
        if (i2 < n - 1) {
          const ax = horiz ? bx + bw + 15 : x + w / 2,
            ay = horiz ? y + h / 2 : by + bh + 12,
            pulse = 0.6 + 0.4 * Math.sin(ta * 4 + i2);
          ctx.fillStyle = rgba(sk.ring, pulse);
          ctx.beginPath();
          if (horiz) {
            ctx.moveTo(ax - 9, ay - 14);
            ctx.lineTo(ax + 9, ay);
            ctx.lineTo(ax - 9, ay + 14);
          } else {
            ctx.moveTo(ax - 14, ay - 8);
            ctx.lineTo(ax, ay + 8);
            ctx.lineTo(ax + 14, ay - 8);
          }
          ctx.fill();
        }
      });
    } else if (kind === "people") {
      surf(ctx, id, x, y, w, h, sk.note, th, seed);
      const cols = w > 400 ? 6 : 4,
        rowsN = h > 400 ? 5 : 2,
        total = cols * rowsN,
        lit = Math.round(total * (0.3 + rnd(seed) * 0.4)),
        cw = (w - 40) / cols,
        ch = (h - 80) / rowsN;
      for (let k = 0; k < total; k++) {
        const col = k % cols,
          row = Math.floor(k / cols),
          px = x + 20 + col * cw + cw / 2,
          py = y + 28 + row * ch + ch / 2,
          e = easeOutBack(clamp((stx - 0.2 - k * 0.04) / 0.4)),
          on2 = k < lit && stx > 0.4 + k * 0.04,
          r = Math.min(cw, ch) * 0.2;
        ctx.save();
        ctx.translate(px, py);
        ctx.scale(Math.max(0.01, e), Math.max(0.01, e));
        ctx.fillStyle = on2 ? sk.ring : rgba(ink, 0.22);
        ctx.beginPath();
        ctx.arc(0, -r * 1.1, r, 0, 6.3);
        ctx.fill();
        rr(ctx, -r * 1.2, -r * 0.1, r * 2.4, r * 1.9, r * 0.8);
        ctx.fill();
        ctx.restore();
      }
      sText(
        ctx,
        sc.key || sc.note.toUpperCase(),
        cx,
        y + h - 26,
        Math.min(22, h * 0.07),
        rgba(ink, 0.75),
        "center",
        sk.font,
        800,
        w - 30,
      );
    } else if (kind === "checklist") {
      surf(ctx, id, x, y, w, h, sk.note, th, seed);
      const its = (
          sc.items ||
          sc.keys.map((k) => k.toLowerCase()) || [sc.note]
        ).slice(0, 4),
        rh = (h - 30) / Math.max(1, its.length);
      its.forEach((it, i2) => {
        const yy = y + 18 + i2 * rh + rh / 2,
          tk = clamp((stx - 0.3 - i2 * 0.35) / 0.35),
          bs = Math.min(30, rh * 0.5);
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 20, yy - bs / 2, bs, bs);
        if (tk > 0) {
          ctx.strokeStyle = sk.ok;
          ctx.lineWidth = 5;
          ctx.lineCap = ctx.lineJoin = "round";
          strokePoly(
            ctx,
            [
              [x + 20 + bs * 0.2, yy],
              [x + 20 + bs * 0.45, yy + bs * 0.3],
              [x + 20 + bs * 1.05, yy - bs * 0.5],
            ],
            tk,
          );
        }
        sText(
          ctx,
          it.charAt(0).toUpperCase() + it.slice(1),
          x + 20 + bs + 14,
          yy + 1,
          Math.min(26, rh * 0.42),
          tk >= 1 ? ink : rgba(ink, 0.55),
          "left",
          sk.font,
          800,
          w - bs - 60,
        );
      });
    } else if (kind === "stars") {
      surf(ctx, id, x, y, w, h, sk.note, th, seed);
      const val = sc.rating || 4.8,
        sr = Math.min(w / 12, h * 0.16),
        pr = easeOutCubic(clamp((stx - 0.2) / 1.0)) * val;
      for (let k = 0; k < 5; k++) {
        const sx2 = cx + (k - 2) * sr * 2.3,
          fill = clamp(pr - k);
        ctx.save();
        ctx.translate(sx2, cy - h * 0.06);
        const sp = (r2) => {
          ctx.beginPath();
          for (let q = 0; q < 10; q++) {
            const a2 = -Math.PI / 2 + (q * Math.PI) / 5,
              rr2 = q % 2 ? r2 * 0.45 : r2;
            ctx.lineTo(Math.cos(a2) * rr2, Math.sin(a2) * rr2);
          }
          ctx.closePath();
        };
        ctx.fillStyle = rgba(ink, 0.15);
        sp(sr);
        ctx.fill();
        ctx.save();
        sp(sr);
        ctx.clip();
        ctx.fillStyle = "#fbbf24";
        ctx.fillRect(-sr, -sr, sr * 2 * fill, sr * 2);
        ctx.restore();
        ctx.restore();
      }
      sText(
        ctx,
        sc.showRating ? val.toFixed(1) + " / 5" : sc.key || "LOVED",
        cx,
        y + h - 30,
        Math.min(30, h * 0.14),
        ink,
        "center",
        sk.font,
        900,
        w - 30,
      );
    } else if (kind === "icon") {
      surf(ctx, id, x, y, w, h, sk.note, th, seed);
      drawMotif(
        ctx,
        sc.motif || "bolt",
        cx,
        cy,
        Math.min(w, h) * 0.7,
        stx,
        ta,
        { ...th, fg: ink },
      );
    } else if (kind === "flow") {
      const size = Math.min(h, w) * 0.78,
        m = 0.5 + 0.5 * Math.sin(ta * 1.1),
        rad = size * (0.5 - 0.32 * m),
        e = easeOutCubic(clamp(stx / 0.7));
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(0.7 + 0.3 * e, 0.7 + 0.3 * e);
      ctx.save();
      ctx.rotate(ta * 0.3);
      const gr = ctx.createLinearGradient(
        -size / 2,
        -size / 2,
        size / 2,
        size / 2,
      );
      gr.addColorStop(0, th.ac);
      gr.addColorStop(1, th.ac2);
      ctx.fillStyle = gr;
      rr(ctx, -size / 2, -size / 2, size, size, rad);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = rgba(th.ac, 0.45);
      ctx.lineWidth = 4;
      ctx.setLineDash([6, 14]);
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.78, 0, 6.3);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let i2 = 0; i2 < 3; i2++) {
        const a = ta * 0.8 + (i2 * 6.2832) / 3;
        ctx.fillStyle = i2 % 2 ? th.ac2 : th.ac;
        ctx.beginPath();
        ctx.arc(
          Math.cos(a) * size * 0.78,
          Math.sin(a) * size * 0.78,
          11,
          0,
          6.3,
        );
        ctx.fill();
      }
      sText(
        ctx,
        sc.key || sc.note.toUpperCase(),
        0,
        3,
        Math.min(52, size * 0.2),
        "#fff",
        "center",
        sk.font,
        900,
        size * 0.8,
      );
      ctx.restore();
    }
  }
  function drawScene(ctx, p, s, ta, stx, th) {
    const id = SKIN_OF[th.name] || "flat",
      sk = SKINS[id] || {
        note: rgba(th.fg, 0.08),
        ink: th.fg,
        chips: [null, null, null],
        ring: th.ac,
        ok: th.ac,
        font: FONT,
      },
      sc = sceneOf(s),
      comp = composeOf(p, s),
      seed = s.index * 7 + 3,
      on = gset(p.fx),
      handle = (sc.handle = p.handle),
      left = s.dur - stx,
      exit = clamp(1 - left / 0.28);
    if (!s.text.trim()) return; // nothing said yet (captions not written): just the video
    ctx.save();
    const fmode = p.footage ? s.footMode || "full" : null;
    if (p.fx.capbox && !p.footage) {
      /* the box takes the lower part of the screen: the graphics are fitted into the space above it */
      const top = 150,
        k = Math.min(1.1, (H * 0.66 - 105 - top) / 560);
      ctx.translate(W / 2, top);
      ctx.scale(k, k);
      ctx.translate(-W / 2, -490);
    } else if (fmode === "card") {
      /* graphics in the space above the video card */
      const c = footCard(p.footage),
        top = 110,
        k = Math.max(0.3, (c.y - 30 - top) / 560);
      ctx.translate(W / 2, top);
      ctx.scale(k, k);
      ctx.translate(-W / 2, -490);
    } else if (fmode === "full") {
      /* where the graphics sit: you can pin them to the top, middle or bottom; Auto keeps them clear of the captions */
      const gp = p.footage.gpos || "auto",
        pos = p.fx.layout;
      if (gp === "top") ctx.translate(0, -360);
      else if (gp === "middle") ctx.translate(0, -130);
      else if (gp === "bottom") ctx.translate(0, 100);
      else if (pos === "bottom") ctx.translate(0, -330);
      else if (pos === "center") {
        ctx.translate(W / 2, 130);
        ctx.scale(0.62, 0.62);
        ctx.translate(-W / 2, -490);
      }
    }
    if (p.footage) {
      /* size, and a gentle swell on the lines the speaker says with force */
      const gs = p.footage.gsize || 1,
        en = s.energy == null ? 0.5 : s.energy,
        sw = gs * (1 + 0.03 * en * Math.sin(ta * 2.2));
      ctx.translate(W / 2, 770);
      ctx.scale(sw, sw);
      ctx.translate(-W / 2, -770);
    }
    ctx.globalAlpha *=
      (1 - exit) *
      (p.footage
        ? Math.max(
            0.2,
            Math.min(
              1,
              p.footage.opacitySet
                ? (p.footage.opacity || 80) / 100
                : fmode === "full"
                  ? 0.8
                  : 1,
            ),
          )
        : 1);
    ctx.translate(0, -exit * 24);
    if (on.includes("props") && !p.footage)
      drawProps(ctx, id, sk, th, ta, stx, sc);
    const land = landAt(s, sc),
      enterLen = Math.max(0.25, Math.min(0.55, s.dur * 0.3)),
      mtx = Math.max(0, stx - (land - 0.1)); // the graphic's own animation starts when it lands
    comp.slots.forEach(([k, x, y, w, h], i) => {
      const d = land + i * (s.dur < 2 ? 0.12 : 0.2),
        raw = clamp((stx - d) / enterLen),
        e = easeOutCubic(raw),
        kind = comp.enters[i];
      ctx.save();
      ctx.translate(x + w / 2, y + h / 2 + Math.sin(ta * 1.1 + i) * 3);
      if (kind === "pop") {
        const q = Math.max(0.01, easeOutBack(raw));
        ctx.scale(q, q);
        ctx.rotate((1 - e) * (i % 2 ? 0.25 : -0.25));
      } else if (kind === "left") ctx.translate(-(1 - e) * 720, 0);
      else if (kind === "right") ctx.translate((1 - e) * 720, 0);
      else if (kind === "up") ctx.translate(0, (1 - e) * 560);
      else if (kind === "drop")
        ctx.translate(0, -(1 - easeOutBounce(raw)) * 560);
      else if (kind === "flip")
        ctx.scale(Math.max(0.02, Math.abs(Math.cos((1 - e) * 1.5))), 1);
      else {
        const q = 1.7 - 0.7 * e;
        ctx.scale(q, q);
        ctx.globalAlpha *= e;
      }
      ctx.translate(-(x + w / 2), -(y + h / 2));
      drawModule(ctx, k, id, sk, th, x, y, w, h, ta, mtx, s, sc, seed + i * 11);
      ctx.restore();
    });
    ctx.restore();
  }
  /** The shape-morph scene change: a disc of accent colour that fills the frame, then shrinks into the graphic. */
  function drawMorphIn(ctx, p, s, stx, th) {
    if (stx >= 0.6) return;
    const cy = TOP_LAYOUT ? H * 0.62 : H * 0.25,
      k = easeOutCubic(clamp(stx / 0.6)),
      r = 1150 * (1 - k) + 0;
    ctx.save();
    ctx.fillStyle = th.ac;
    ctx.beginPath();
    ctx.arc(W / 2, cy, r, 0, 6.3);
    ctx.fill();
    ctx.restore();
  }
  function drawMotif(ctx, name, cx, cy, size, st, t, th) {
    const e = easeOutBack(clamp(st / 0.5)),
      a = clamp(st / 0.25),
      r = size / 2,
      prog = clamp((st - 0.12) / 0.8);
    ctx.save();
    ctx.translate(cx, cy + Math.sin(t * 2) * 8);
    ctx.scale(e, e);
    ctx.globalAlpha *= a;
    ctx.lineWidth = size * 0.065;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.5);
    g.addColorStop(0, rgba(th.ac, 0.35));
    g.addColorStop(1, rgba(th.ac, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.5, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = th.ac;
    ctx.fillStyle = th.ac;
    switch (name) {
      case "globe": {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, 6.3);
        ctx.clip();
        const og = ctx.createRadialGradient(
          -r * 0.3,
          -r * 0.3,
          r * 0.1,
          0,
          0,
          r,
        );
        og.addColorStop(0, "#6fd6ff");
        og.addColorStop(1, "#1a6fd0");
        ctx.fillStyle = og;
        ctx.fillRect(-r, -r, 2 * r, 2 * r);
        const rot = t * 0.35;
        ctx.fillStyle = "#37c26f";
        for (let i = 0; i < 7; i++) {
          const x = (((rnd(i + 1) * 2.6 + rot) % 2.6) - 1.3) * r,
            y = (rnd(i + 20) - 0.5) * r * 1.4,
            w = r * (0.22 + rnd(i + 40) * 0.3);
          ctx.beginPath();
          ctx.ellipse(
            x,
            y,
            w,
            w * (0.6 + rnd(i + 5) * 0.5),
            rnd(i) * 3,
            0,
            6.3,
          );
          ctx.fill();
        }
        const sh = ctx.createRadialGradient(
          -r * 0.35,
          -r * 0.35,
          r * 0.2,
          0,
          0,
          r * 1.05,
        );
        sh.addColorStop(0, "rgba(255,255,255,0.28)");
        sh.addColorStop(0.55, "rgba(255,255,255,0)");
        sh.addColorStop(1, "rgba(0,20,60,0.45)");
        ctx.fillStyle = sh;
        ctx.fillRect(-r, -r, 2 * r, 2 * r);
        ctx.restore();
        ctx.strokeStyle = rgba(th.fg, 0.35);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, 6.3);
        ctx.stroke();
        break;
      }
      case "chart":
        {
          ctx.strokeStyle = rgba(th.fg, 0.45);
          strokePoly(
            ctx,
            [
              [-r, -r * 0.8],
              [-r, r * 0.8],
              [r, r * 0.8],
            ],
            1,
          );
          ctx.strokeStyle = th.ac;
          const pts = [
            [-r * 0.9, r * 0.55],
            [-r * 0.45, r * 0.15],
            [-r * 0.1, r * 0.35],
            [r * 0.35, -r * 0.25],
            [r * 0.85, -r * 0.7],
          ];
          const end = strokePoly(ctx, pts, prog);
          ctx.fillStyle = th.ac2;
          ctx.beginPath();
          ctx.arc(end[0], end[1], size * 0.06, 0, 6.3);
          ctx.fill();
        }
        break;
      case "coin":
        {
          ctx.save();
          ctx.scale(Math.max(0.12, Math.abs(Math.cos(t * 2.4))), 1);
          ctx.fillStyle = th.ac;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.85, 0, 6.3);
          ctx.fill();
          ctx.strokeStyle = rgba("#ffffff", 0.5);
          ctx.lineWidth = size * 0.04;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.68, 0, 6.3);
          ctx.stroke();
          ctx.fillStyle = lum(th.ac) > 0.6 ? "#111" : "#fff";
          ctx.font = `800 ${size * 0.6}px ${FONT}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("$", 0, size * 0.03);
          ctx.restore();
        }
        break;
      case "flame":
        {
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.bezierCurveTo(
            r * 0.2,
            -r * 0.5,
            r * 0.9,
            -r * 0.1,
            r * 0.7,
            r * 0.4,
          );
          ctx.bezierCurveTo(
            r * 0.55,
            r * 0.85,
            -r * 0.55,
            r * 0.85,
            -r * 0.7,
            r * 0.4,
          );
          ctx.bezierCurveTo(-r * 0.85, -r * 0.05, -r * 0.25, -r * 0.35, 0, -r);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = th.ac2;
          ctx.save();
          ctx.scale(0.55, 0.55 + 0.04 * Math.sin(t * 9));
          ctx.translate(0, r * 0.45);
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.bezierCurveTo(
            r * 0.2,
            -r * 0.5,
            r * 0.9,
            -r * 0.1,
            r * 0.7,
            r * 0.4,
          );
          ctx.bezierCurveTo(
            r * 0.55,
            r * 0.85,
            -r * 0.55,
            r * 0.85,
            -r * 0.7,
            r * 0.4,
          );
          ctx.bezierCurveTo(-r * 0.85, -r * 0.05, -r * 0.25, -r * 0.35, 0, -r);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        break;
      case "bolt":
        ctx.beginPath();
        [
          [r * 0.25, -r],
          [-r * 0.6, r * 0.1],
          [-r * 0.05, r * 0.1],
          [-r * 0.3, r],
          [r * 0.65, -r * 0.2],
          [r * 0.08, -r * 0.2],
        ].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.fill();
        break;
      case "target":
        {
          [0.9, 0.6, 0.3].forEach((k, i) => {
            ctx.beginPath();
            ctx.arc(0, 0, r * k * (0.9 + 0.1 * Math.sin(t * 3 - i)), 0, 6.3);
            ctx.strokeStyle = i % 2 ? th.ac2 : th.ac;
            ctx.stroke();
          });
          ctx.fillStyle = th.ac;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.1, 0, 6.3);
          ctx.fill();
        }
        break;
      case "clock":
        {
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.85, 0, 6.3);
          ctx.stroke();
          ctx.strokeStyle = th.ac2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(
            Math.cos(t * 4 - 1.57) * r * 0.6,
            Math.sin(t * 4 - 1.57) * r * 0.6,
          );
          ctx.stroke();
          ctx.strokeStyle = th.ac;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(
            Math.cos(t * 0.33 - 1.57) * r * 0.38,
            Math.sin(t * 0.33 - 1.57) * r * 0.38,
          );
          ctx.stroke();
        }
        break;
      case "heart":
        {
          const k = 1 + 0.07 * Math.sin(t * 6);
          ctx.scale(k, k);
          ctx.beginPath();
          ctx.moveTo(0, r * 0.8);
          ctx.bezierCurveTo(
            -r * 1.2,
            r * 0.1,
            -r * 0.7,
            -r * 0.9,
            0,
            -r * 0.35,
          );
          ctx.bezierCurveTo(r * 0.7, -r * 0.9, r * 1.2, r * 0.1, 0, r * 0.8);
          ctx.fill();
        }
        break;
      case "check":
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.9, 0, 6.3);
        ctx.stroke();
        ctx.strokeStyle = th.ac2;
        ctx.lineWidth = size * 0.09;
        strokePoly(
          ctx,
          [
            [-r * 0.4, 0],
            [-r * 0.1, r * 0.32],
            [r * 0.45, -r * 0.3],
          ],
          prog,
        );
        break;
    }
    ctx.restore();
  }

  /* ---------- CRT / VHS post-processing (WebGL2, adapted from Lemo-Opuscar, see crt.js) ---------- */
  let CRT = null,
    CRT_CV = null,
    CRT_FAIL = false;
  function crtPass(ctx, t, fx) {
    if (CRT_FAIL || !window.CRTPost) return;
    try {
      if (!CRT) {
        CRT_CV = document.createElement("canvas");
        CRT_CV.width = W;
        CRT_CV.height = H;
        CRT = window.CRTPost.makePost(CRT_CV);
      }
      const burst = fx.vhs
        ? Math.min(
            1,
            Math.pow(Math.max(0, Math.sin(t * 1.7)), 12) +
              (frac(t / 3.7) < 0.08 ? 0.8 : 0),
          )
        : 0;
      CRT.render(ctx.canvas, null, Math.floor(t * 30), null, {
        power: fx.crt ? clamp(t / 0.6) : 1,
        scan: fx.crt ? 0.18 : 0,
        grille: fx.crt ? 0.06 : 0,
        corner: fx.crt ? 0.28 : 0.08,
        glow: 0.3,
        bleed: fx.vhs ? 7 : 0,
        rshift: fx.vhs ? 2 : 0,
        noiseA: fx.vhs ? 0.035 : 0.01,
        track: burst * 0.8,
      });
      ctx.drawImage(CRT_CV, 0, 0, W, H);
    } catch (e) {
      CRT_FAIL = true; // no WebGL2 here: leave the picture as it is
    }
  }
  const crtSupported = () => !!(window.CRTPost && window.CRTPost.supported());

  /* ---------- film looks (WebGL2, see post.js) ---------- */
  let FILM = null,
    FILM_CV = null,
    FILM_FAIL = false;
  const hex3 = (h) => rgb(h).map((v) => v / 255);
  function lookPass(ctx, p, t, fx) {
    if (FILM_FAIL || !window.FilmPost) return;
    try {
      if (!FILM) {
        FILM_CV = document.createElement("canvas");
        FILM_CV.width = W;
        FILM_CV.height = H;
        FILM = window.FilmPost.make(FILM_CV);
      }
      const th = p.theme,
        dark = lum(th.bg) < 0.5;
      let a = hex3(th.bg),
        b = hex3(th.fg),
        paper = [1, 1, 1];
      if (fx.look === "riso") {
        a = hex3(th.ac);
        b = hex3(th.ac2 === th.ac ? "#2563eb" : th.ac2);
        paper = hex3(dark ? "#f1e9d8" : th.bg);
      } else if (fx.look === "duotone" && dark) b = hex3(th.ac);
      FILM.render(ctx.canvas, fx.look, Math.floor(t * 30), {
        dark,
        inkA: a,
        inkB: b,
        paper,
      });
      ctx.drawImage(FILM_CV, 0, 0, W, H);
    } catch (e) {
      FILM_FAIL = true; // no WebGL2 here: leave the picture as it is
    }
  }
  const lookSupported = () =>
    !!(window.FilmPost && window.FilmPost.supported());

  /* ---------- your own video clips as the scene background (see clips.js) ---------- */
  const CLIPV = new Map(),
    CLIP_ON = new Set();
  function clipEl(s) {
    const key = s.index + "|" + s.clip.url;
    let v = CLIPV.get(key);
    if (!v) {
      v = document.createElement("video");
      v.muted = true;
      v.defaultMuted = true;
      v.playsInline = true;
      v.preload = "auto";
      v.src = s.clip.url;
      CLIPV.set(key, v);
    }
    return v;
  }
  /** Draw the scene's clip, kept in step with the scene's clock. Returns false while the clip is not ready. */
  function drawClip(ctx, s, st, fit) {
    const v = clipEl(s),
      c = s.clip,
      end = Math.max(c.start + 1, c.usable || v.duration || 5);
    CLIP_ON.add(v);
    if (v.readyState < 2) return false;
    const span = Math.max(0.5, end - c.start - 0.1);
    const want = c.start + (st % span);
    if (Math.abs(v.currentTime - want) > 0.35) {
      try {
        v.currentTime = want;
      } catch (e) {
        /* not seekable yet */
      }
    }
    if (v.paused) v.play().catch(() => {});
    const vw = v.videoWidth || 720,
      vh = v.videoHeight || 1280,
      z = fit === "crop" ? 1.4 : 1,
      k = Math.max(W / vw, H / vh) * z,
      dw = vw * k,
      dh = vh * k;
    /* crop mode drops the burnt-in captions at the bottom and the title at the top */
    ctx.drawImage(
      v,
      (W - dw) / 2,
      fit === "crop" ? -0.15 * H : (H - dh) / 2,
      dw,
      dh,
    );
    return true;
  }
  const clipsEnd = () => {
    CLIPV.forEach((v) => {
      if (!CLIP_ON.has(v) && !v.paused) v.pause();
    });
    CLIP_ON.clear();
  };
  /** Free the video elements of clips that are no longer used (after a render, or when the script changes). */
  const clipsRelease = () => {
    CLIPV.forEach((v) => {
      v.pause();
      v.removeAttribute("src");
      v.load();
    });
    CLIPV.clear();
  };

  /* ---------- a presenter: one of your cartoon clips in a corner, in for the scenes that need it ---------- */
  const PRESV = new Map(),
    PRES_ON = new Set();
  function presEl(c) {
    let v = PRESV.get(c.url);
    if (!v) {
      v = document.createElement("video");
      v.muted = true;
      v.defaultMuted = true;
      v.playsInline = true;
      v.preload = "auto";
      v.loop = false;
      v.src = c.url;
      PRESV.set(c.url, v);
    }
    return v;
  }
  /** The presenter for this scene: pops in, bobs a little, drops out. Never over the caption box. */
  function drawPresenter(ctx, s, st) {
    const c = s.pres;
    if (!c) return;
    const v = presEl(c);
    PRES_ON.add(v);
    const kin = easeOutBack(clamp(st / 0.45)),
      kout = clamp((st - (s.dur - 0.25)) / 0.25),
      k = kin * (1 - kout);
    if (k <= 0.02 || v.readyState < 2) return;
    const span = Math.max(0.5, (c.usable || v.duration || 5) - (c.start || 0) - 0.1),
      want = (c.start || 0) + (st % span);
    if (Math.abs(v.currentTime - want) > 0.4 && !v.seeking) {
      try {
        v.currentTime = want;
      } catch (e) {
        /* not seekable yet */
      }
    }
    if (v.paused) v.play().catch(() => {});
    const size = 300,
      side = c.side || "right",
      cx = side === "left" ? 36 + size / 2 : side === "center" ? W / 2 : W - 36 - size / 2,
      cy = H - 48 - size / 2 + (1 - Math.min(1, kin)) * size * 0.7 + Math.sin(st * 2.4) * 4,
      r = (size / 2) * Math.max(0.01, k);
    const vw = v.videoWidth || 720,
      vh = v.videoHeight || 1280,
      sc = Math.max((r * 2) / vw, (r * 2) / vh);
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.35)";
    ctx.shadowBlur = 26;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(cx, cy, r + 7, 0, 6.3);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, 6.3);
    ctx.clip();
    ctx.drawImage(v, cx - (vw * sc) / 2, cy - (vh * sc) / 2 - r * 0.12, vw * sc, vh * sc);
    ctx.restore();
  }
  const presEnd = () => {
    PRESV.forEach((v) => {
      if (!PRES_ON.has(v) && !v.paused) v.pause();
    });
    PRES_ON.clear();
  };
  const presRelease = () => {
    PRESV.forEach((v) => {
      v.pause();
      v.removeAttribute("src");
      v.load();
    });
    PRESV.clear();
  };

  /* ---------- your own footage: plays underneath the whole video, the graphics sit on top of it ---------- */
  const FOOT = new Map();
  let HOLD = false, // the preview is paused or being scrubbed: the footage stays on the exact frame
    FOOT_SOUND = false; // the preview plays the footage's own sound
  function footEl(f) {
    let e = FOOT.get(f.url);
    if (!e) {
      const el = document.createElement("video");
      el.muted = true;
      el.defaultMuted = true;
      el.playsInline = true;
      el.preload = "auto";
      el.src = f.url;
      e = { v: el, src: null, on: false };
      FOOT.set(f.url, e);
    }
    return e;
  }
  /** Draw the footage for time t. Always returns true (black while it loads). */
  /** The video card: a rounded square (or tall) frame low on the screen, with the graphics above it. */
  function footCard(f) {
    const tall = f && f.shape === "tall",
      w = tall ? 520 : 590,
      h = tall ? 700 : 590;
    return {
      x: (W - w) / 2,
      y: f && f.gfx === false ? Math.round((H - h) / 2) + 40 : H - h - 110,
      w,
      h,
      r: 36,
    };
  }
  const FULL_RECT = { x: 0, y: 0, w: W, h: H, r: 0 };
  /** Where the video sits (and how visible it is) in each kind of scene. */
  function footTarget(f, mode) {
    const c = footCard(f);
    if (mode === "card") return { rect: c, a: 1 };
    if (mode === "graphics")
      return {
        rect: {
          x: c.x + c.w * 0.05,
          y: c.y + c.h * 0.05,
          w: c.w * 0.9,
          h: c.h * 0.9,
          r: c.r,
        },
        a: 0,
      };
    return { rect: FULL_RECT, a: 1 };
  }
  const lerp = (a, b, k) => a + (b - a) * k;
  /** Draw the footage for time t. The picture glides between full screen, card and hidden at each scene change. */
  /** Where in the original video the output second t falls, when parts of it are cut out: keep = [[from, to], ...]. */
  function srcSeg(keep, t) {
    let acc = 0;
    for (const k of keep) {
      if (t < acc + (k[1] - k[0])) return [k[0] + (t - acc), k[2] || 0];
      acc += k[1] - k[0];
    }
    const last = keep[keep.length - 1];
    return last ? [Math.max(last[0], last[1] - 0.05), last[2] || 0] : [0, 0];
  }
  const keepLen = (keep) => keep.reduce((a, k) => a + (k[1] - k[0]), 0);
  function drawFootage(ctx, p, t, fx, s, st) {
    const f = p.footage,
      rate = f.rate || 1, // playback speed of your own video: output second t is source second t * rate
      seg = f.keep && f.keep.length ? srcSeg(f.keep, t * rate) : null,
      cur = seg && f.clips && f.clips[seg[1]] ? f.clips[seg[1]] : f, // videos joined end to end each have their own player
      e = footEl(cur),
      v = e.v,
      dur = v.duration && isFinite(v.duration) ? v.duration : cur.duration || 1,
      want = seg ? seg[0] : (t * rate + (f.start || 0)) % dur,
      mode = (s && s.footMode) || "full",
      prevM =
        s && s.index > 0 ? p.scenes[s.index - 1].footMode || "full" : mode;
    e.on = true;
    const dark = lum(p.theme.bg) < 0.25 ? p.theme.bg : "#050505";
    ctx.fillStyle = mode === "full" && prevM === "full" ? "#000" : dark;
    ctx.fillRect(0, 0, W, H);
    const ready = v.readyState >= 2 && !v.seeking;
    if (HOLD) {
      /* paused or scrubbing: show exactly this frame */
      if (!v.paused) v.pause();
      if (!v.seeking && Math.abs(v.currentTime - want) > 0.02) {
        try {
          v.currentTime = want;
        } catch (x) {
          /* not seekable yet */
        }
      }
    } else if (v.paused || v.ended) v.play().catch(() => {});
    v.muted = !FOOT_SOUND || HOLD;
    /* stay in step with the clock without jumping: a little faster or slower for small drift, a seek only for big drift */
    let drift = want - v.currentTime;
    if (!f.keep && dur > 2 && drift < -dur / 2) drift += dur; // the clock wrapped round the end
    /* the next joined video gets ready a moment early, so there is no black frame when it takes over */
    if (seg && f.clips && f.clips.length > 1) {
      const nx = srcSeg(f.keep, (t + 1.5) * rate);
      if (nx[1] !== seg[1] && f.clips[nx[1]]) {
        const e2 = footEl(f.clips[nx[1]]);
        e2.on = false;
        if (!e2.v.seeking && Math.abs(e2.v.currentTime - nx[0]) > 0.3) {
          try {
            e2.v.currentTime = nx[0];
          } catch (x) {
            /* not seekable yet */
          }
        }
      }
    }
    if (HOLD) {
      /* seeking is handled above */
    } else if (Math.abs(drift) > 0.45 || v.ended) {
      if (!e.seekAt || performance.now() - e.seekAt > 800) {
        e.seekAt = performance.now();
        try {
          v.currentTime = want;
        } catch (x) {
          /* not seekable yet */
        }
      }
    } else {
      const r = FOOT_SOUND
        ? drift > 0.3
          ? 1.05
          : drift < -0.3
            ? 0.95
            : 1 // with sound on, speed changes are kept tiny so the voice does not warble
        : drift > 0.12
          ? 1.1
          : drift < -0.12
            ? 0.9
            : 1;
      const pr = Math.max(0.25, Math.min(4, r * rate));
      if (v.playbackRate !== pr) v.playbackRate = pr;
    }
    /* keep a recent picture: if the video stalls or seeks, this is shown instead of a black hole */
    const nowMs = performance.now();
    if (ready && (!e.snap || nowMs - (e.snapAt || 0) > 200)) {
      const sw = Math.min(v.videoWidth || W, 540),
        shh = Math.round(sw * ((v.videoHeight || H) / (v.videoWidth || W)));
      if (!e.snap) e.snap = document.createElement("canvas");
      if (e.snap.width !== sw || e.snap.height !== shh) {
        e.snap.width = sw;
        e.snap.height = shh;
      }
      try {
        e.snap.getContext("2d").drawImage(v, 0, 0, sw, shh);
        e.snapAt = nowMs;
      } catch (x) {
        /* not drawable yet */
      }
    }
    const src = ready ? v : e.snap && e.snap.width ? e.snap : null;
    if (!src) return true;
    const to = footTarget(f, mode),
      from = footTarget(f, prevM),
      k = st < 0.5 && prevM !== mode ? easeOutCubic(st / 0.5) : 1,
      R = {
        x: lerp(from.rect.x, to.rect.x, k),
        y: lerp(from.rect.y, to.rect.y, k),
        w: lerp(from.rect.w, to.rect.w, k),
        h: lerp(from.rect.h, to.rect.h, k),
        r: lerp(from.rect.r, to.rect.r, k),
      },
      alpha = lerp(from.a, to.a, k);
    if (alpha < 0.02) return true;
    const vw = v.videoWidth || src.width || W,
      vh = v.videoHeight || src.height || H,
      zoom = f.zoom || 1,
      contain = fx.clipfit === "full" && mode === "full" && prevM === "full",
      sc0 = contain
        ? Math.min(R.w / vw, R.h / vh)
        : Math.max(R.w / vw, R.h / vh) * zoom,
      dw = vw * sc0,
      dh = vh * sc0;
    /* the focus point of the picture stays where you put it as the frame grows and shrinks */
    const fxp = f.fx == null ? 0.5 : f.fx,
      fyp = f.fy == null ? 0.4 : f.fy;
    const dx = contain
        ? R.x + (R.w - dw) / 2
        : Math.min(R.x, Math.max(R.x + R.w - dw, R.x + R.w / 2 - fxp * dw)),
      dy = contain
        ? R.y + (R.h - dh) / 2
        : Math.min(R.y, Math.max(R.y + R.h - dh, R.y + R.h / 2 - fyp * dh));
    ctx.save();
    ctx.globalAlpha *= alpha;
    if (R.r > 0.5 || R.w < W - 1) {
      ctx.fillStyle = "rgba(0,0,0,.35)";
      rr(ctx, R.x - 6, R.y - 4, R.w + 12, R.h + 14, R.r + 6);
      ctx.fill();
    }
    ctx.beginPath();
    if (R.r > 0.5) rr(ctx, R.x, R.y, R.w, R.h, R.r);
    else ctx.rect(R.x, R.y, R.w, R.h);
    ctx.clip();
    ctx.drawImage(src, dx, dy, dw, dh);
    if (f.scrim > 0) {
      ctx.fillStyle = `rgba(0,0,0,${Math.min(0.8, f.scrim / 100)})`;
      ctx.fillRect(R.x, R.y, R.w, R.h);
    }
    ctx.restore();
    if (R.r > 0.5) {
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.strokeStyle = "rgba(255,255,255,.9)";
      ctx.lineWidth = 5;
      rr(ctx, R.x, R.y, R.w, R.h, R.r);
      ctx.stroke();
      ctx.restore();
    }
    return true;
  }
  const footPause = () =>
    FOOT.forEach((e) => {
      e.on = false;
      e.v.pause();
    });
  const footSweep = () =>
    FOOT.forEach((e) => {
      if (!e.on && !e.v.paused) e.v.pause();
      e.on = false;
    });
  function footRelease() {
    FOOT.forEach((e) => {
      e.v.pause();
      e.v.removeAttribute("src");
      e.v.load();
    });
    FOOT.clear();
  }
  /** The footage's own sound, one AudioBuffer for each video (null where a video has no sound the browser can read). */
  async function footAudioBuffer(ac, p) {
    const list =
        p.footage.clips && p.footage.clips.length
          ? p.footage.clips
          : [p.footage],
      out = [];
    for (const c of list) {
      try {
        out.push(
          await ac.decodeAudioData(await (await fetch(c.url)).arrayBuffer()),
        );
      } catch (x) {
        out.push(null);
      }
    }
    return out.some(Boolean) ? out : null;
  }
  /** Play it into the recording from the audio clock (the same moment the picture starts), looping if the video is short. */
  function footAudioStart(ac, dest, p, bufs, duck) {
    const g = ac.createGain();
    g.gain.value = duck ? 0.3 : 0.8;
    g.connect(dest);
    const rate = p.footage.rate || 1;
    if (p.footage.keep && p.footage.keep.length) {
      /* cut or joined videos: play each kept part one after the other */
      let at = 0;
      p.footage.keep.forEach(([a, b, j]) => {
        const buf = bufs[j || 0];
        if (buf) {
          const s2 = ac.createBufferSource();
          s2.buffer = buf;
          s2.connect(g);
          s2.playbackRate.value = rate;
          s2.start(ac.currentTime + at / rate, a, Math.max(0.05, b - a));
        }
        at += b - a;
      });
      return null;
    }
    const src = ac.createBufferSource(),
      buf = bufs[0];
    if (!buf) return null;
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = rate;
    src.connect(g);
    src.start(0, (p.footage.start || 0) % Math.max(0.1, buf.duration));
    return src;
  }

  /* ---------- one frame ---------- */
  /* every other scene in the opposite colours (light and dark scenes taking turns) */
  const invertTheme = (th) => Object.assign({}, th, { bg: th.fg, fg: th.bg });
  function draw(ctx, p, tt) {
    const real = p.theme;
    try {
      drawFrame(ctx, p, tt);
    } finally {
      p.theme = real; // a scene may have drawn with swapped colours
      clipsEnd();
      presEnd();
      footSweep();
    }
  }
  /* how far through its shot the camera is: a designed set is one long shot, so the push does not restart on each line */
  const camK = (s, t, st) =>
    s.set ? clamp((t - s.set.t0) / Math.max(0.5, s.set.t1 - s.set.t0)) : st / s.dur;
  /** The Day plan style draws the whole frame itself (dayplan.js), except over your own video. */
  const dayPlanOn = (p) => !!(p.theme && p.theme.dayplan && !p.footage && window.DayPlan);
  function drawFrame(ctx, p, tt) {
    if (dayPlanOn(p)) {
      window.DayPlan.draw(ctx, p, tt, { wordKey, handle: p.handle });
      return;
    }
    const t = clamp(tt, 0, p.duration - 0.001),
      fx = p.fx;
    let th = p.theme,
      light = lum(th.bg) > 0.6;
    HAS_LOOK = !!th.look;
    /* over your own video the captions go where you put them (top, middle or bottom); the graphics make room */
    TOP_LAYOUT = fx.layout === "top" || ((fx.graphic === "scene" || fx.graphic === "designed") && !p.footage);
    BOTTOM_LAYOUT = fx.layout === "bottom";
    FACE = th.face || ["800", FONT];
    const s =
      p.scenes.find((sc) => t >= sc.start && t < sc.start + sc.dur) ||
      p.scenes[p.scenes.length - 1];
    /* over your own video: the captions follow the scene's frame (on the card, or where you put them) */
    CARD_CAP = null;
    CAP_Y = p.footage && p.footage.capY != null ? p.footage.capY : null;
    CAP_X = p.footage && p.footage.capX != null ? p.footage.capX : 0.5;
    CAP_OFF = !!(p.footage && p.footage.capOff);
    const fm = p.footage ? s.footMode || "full" : null;
    if (fm === "card") {
      const c = footCard(p.footage);
      TOP_LAYOUT = false;
      BOTTOM_LAYOUT = false;
      CARD_CAP = { maxW: c.w - 70, maxH: 220, cy: c.y + 95 };
    } else if (fm === "graphics") {
      TOP_LAYOUT = true;
      BOTTOM_LAYOUT = false;
    }
    if (fx.capbox && !CARD_CAP && !p.footage) {
      /* captions in a white box low on the screen; the graphics get the space above it */
      TOP_LAYOUT = false;
      BOTTOM_LAYOUT = false;
      CARD_CAP = { maxW: W - 150, maxH: 200, cy: H * 0.66 };
    }
    /* a designed set can ask for a light or a dark background; the template's own background style stays */
    const flip = s.set && s.set.bg && (s.set.bg === "light") !== light;
    if ((fx.alternate && s.index % 2 === 1 && !s.set) || flip) {
      p.theme = invertTheme(p.theme);
      th = p.theme;
      light = lum(th.bg) > 0.6;
      HAS_LOOK = !!th.look;
      FACE = th.face || ["800", FONT];
    }
    const st = t - s.start,
      fnum = Math.floor(t * 30);
    /* speed: 1x to 2x runs the effects faster; -1x to -2x runs them backwards (spin the other way, drift the other way).
     * Ambient motion uses ta (offset so it stays positive while running backwards); entrances use stx. */
    const sp =
        typeof fx.speed === "number" && isFinite(fx.speed)
          ? Math.max(-2, Math.min(2, fx.speed))
          : 1,
      sa = Math.max(0.25, Math.abs(sp)),
      ta = 1000 + t * sp,
      stx = st * sa;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0; // the previous frame leaves these changed

    /* camera */
    let zoom = 1,
      tx = 0,
      ty = 0,
      crot = 0;
    if (fx.camera === "punch") {
      let bump = 0;
      s.ws.forEach((w, i) => {
        if (
          s.emph.has(wordKey(w)) ||
          /^[$€£]?\d[\d,.]*[kKmM%]?[.,!?]?$|^[A-Z]{3,}[.,!?]?$/.test(w)
        ) {
          const d = st - s.at[i];
          if (d >= 0) bump += Math.pow(Math.max(0, 1 - d / 0.4), 2) * 0.07;
        }
      });
      zoom = 1.02 + Math.min(0.12, bump);
    } else if (fx.camera === "dutch") {
      crot = 0.07 + Math.sin(ta * 0.4) * 0.012;
      tx = Math.sin(ta * 0.5) * 8;
      zoom = 1.14;
    } else if (fx.camera === "breathe")
      zoom = 1.03 + 0.035 * Math.sin(ta * 1.1);
    else if (fx.camera === "handheld") {
      tx = (vnoise(ta * 1.3) - 0.5) * 26;
      ty = (vnoise(ta * 1.1 + 50) - 0.5) * 20;
      crot = (vnoise(ta * 0.9 + 100) - 0.5) * 0.02;
      zoom = 1.05;
    } else if (fx.camera === "zoomout") zoom = 1.08 - 0.06 * camK(s, t, st);
    else if (fx.camera === "orbit") {
      crot = Math.sin(ta * 0.5) * 0.014;
      tx = Math.sin(ta * 0.7) * 10;
      zoom = 1.05;
    } else if (fx.camera === "pulse")
      zoom =
        1 + 0.02 * Math.pow(Math.max(0, Math.sin(ta * Math.PI * 2 * 2)), 3);
    else if (fx.camera === "push") zoom = 1 + 0.045 * camK(s, t, st);
    else if (fx.camera === "drift") {
      tx = Math.sin(ta * 0.6) * 14;
      ty = Math.cos(ta * 0.5) * 10;
      zoom = 1.04;
    } else if (fx.camera === "shake") {
      tx = (rnd(fnum) - 0.5) * 7;
      ty = (rnd(fnum + 99) - 0.5) * 7;
      zoom = 1.015;
    }
    if (fx.scratch) {
      tx += (vnoise(t * 8) - 0.5) * 4; // gate weave
      ty += (vnoise(t * 7 + 30) - 0.5) * 4;
    }
    /* transition (first moments of each scene) */
    /* the lines of one designed set flow on without a new transition */
    const inSet =
      fx.graphic === "designed" && s.set && s.index > 0 && p.scenes[s.index - 1].set === s.set;
    const te = inSet ? 1 : easeOutCubic(clamp(stx / 0.45));
    let tzoom = 1,
      tdx = 0,
      trot = 0;
    if (fx.transition === "spin") {
      trot = (1 - te) * 0.22;
      tzoom = 1 + 0.25 * (1 - te);
    } else if (fx.transition === "zoom") tzoom = 1 + 0.32 * (1 - te);
    else if (fx.transition === "slide") tdx = (1 - te) * W * 0.7;
    else if (fx.transition === "whip") tdx = -(1 - te) * W * 0.8;
    else if (fx.transition === "glitch" && stx < 0.3 && !inSet)
      tdx = (rnd(fnum * 3 + s.index) - 0.5) * 36;

    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(crot + trot);
    ctx.scale(zoom * (trot ? tzoom : 1), zoom * (trot ? tzoom : 1));
    ctx.translate(-W / 2 + tx, -H / 2 + ty);
    const foot = p.footage ? drawFootage(ctx, p, t, fx, s, st) : false;
    if (
      !foot &&
      !(s.clip && fx.clips !== false && drawClip(ctx, s, st, fx.clipfit))
    )
      drawBg(ctx, p, ta, s);
    if (!foot && !TOP_LAYOUT && !s.clip && !(fx.graphic === "auto" && s.gfx))
      drawLook(ctx, p, t, s); // the templates' centrepieces would sit on top of a top caption
    if (fx.transition === "ring" && stx < 0.7 && !inSet) {
      const k = easeOutCubic(stx / 0.7);
      ctx.strokeStyle = rgba(th.ac, 0.5 * (1 - k));
      ctx.lineWidth = 10 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(W / 2, H * 0.46, 80 + k * 520, 0, 6.3);
      ctx.stroke();
    }
    drawOrbit(ctx, p, ta, stx, "back");
    if (!p.footage) drawParticles(ctx, p, ta, stx);
    const designed = fx.graphic === "designed" && !s.clip && !p.footage && s.set,
      scene =
        (fx.graphic === "scene" || (fx.graphic === "designed" && !(p.designed && s.type === "outro"))) &&
        !s.clip &&
        !designed,
      gfx = fx.graphic === "auto" && !s.clip && graphicOf(s);
    const sameSet = designed && s.index > 0 && p.scenes[s.index - 1].set === s.set;
    if (fx.transition === "morph" && !foot && !s.part && !sameSet)
      drawMorphIn(ctx, p, s, stx, th); // beats of one line flow on without the full-screen wipe
    if (scene) {
      ctx.save();
      try {
        drawScene(ctx, p, s, ta, stx, th);
      } catch (e) {
        /* a bad frame must not stop the video */
        if (!drawFrame.warned) console.error("Graphic failed:", e);
        drawFrame.warned = true;
      }
      ctx.restore();
    }
    if (designed) {
      ctx.save();
      try {
        drawDesigned(ctx, p, s, t, th);
      } catch (e) {
        if (!drawFrame.warned) console.error("Designed scene failed:", e);
        drawFrame.warned = true;
      }
      ctx.restore();
    }
    if (gfx) {
      ctx.save();
      try {
        drawGraphic(ctx, p, s, ta, stx, th);
      } catch (e) {
        /* a bad frame must not stop the video */
      }
      ctx.restore();
    }
    if (s.motif && !th.look && !s.clip && !gfx && !scene && !designed)
      drawMotif(
        ctx,
        s.motif,
        W / 2,
        TOP_LAYOUT ? H * 0.58 : H * 0.22,
        TOP_LAYOUT ? 250 : 190,
        stx,
        ta,
        th,
      );
    drawOrbit(ctx, p, ta, stx, "front");
    drawAnnot(ctx, p, s, ta, stx);
    ctx.restore();

    /* text group */
    const L = layout(ctx, s),
      exit = clamp((st - (s.dur - 0.22)) / 0.22);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(crot + trot);
    ctx.scale(zoom * tzoom, zoom * tzoom);
    ctx.translate(-W / 2 + tx + tdx, -H / 2 + ty - exit * 26);
    ctx.globalAlpha = 1 - exit;
    ctx.font = faceFont(L.size);
    ctx.textBaseline = "alphabetic";
    let cur = -1;
    s.at.forEach((a, i) => {
      if (st >= a) cur = i;
    });
    if (CARD_CAP) {
      th = Object.assign({}, th, { fg: "#0b0b0b", ac: "#e5372b" });
      light = true;
      L.lines.forEach((ln) => {
        const first = ln.items[0],
          last = ln.items[ln.items.length - 1];
        if (!first || CAP_OFF) return;
        const ba = clamp((st - s.at[first.i]) / 0.15); // a line's label appears with its first word
        if (ba <= 0) return;
        ctx.save();
        ctx.globalAlpha *= ba;
        ctx.shadowColor = "rgba(0,0,0,.35)";
        ctx.shadowBlur = 18;
        ctx.fillStyle = "rgba(255,255,255,.97)";
        rr(
          ctx,
          first.x - 24,
          first.y - L.size * 0.95,
          last.x + last.ww - first.x + 48,
          L.size * 1.32,
          16,
        );
        ctx.fill();
        ctx.restore();
      });
    }
    const pillTxt = lum(th.ac) > 0.62 ? "#111" : "#fff";
    L.lines.forEach((ln, li) =>
      ln.items.forEach((it) => {
        const tw = (st - s.at[it.i]) * sa;
        if (tw < 0 || CAP_OFF) return;
        let sliceDx = 0,
          sc = 1,
          sy = 1,
          blurPx = 0,
          ox = 0,
          oy = 0,
          a = clamp(tw / 0.12),
          str = it.w;
        switch (fx.caption) {
          case "type":
            str = it.w.slice(
              0,
              Math.max(1, Math.ceil(it.w.length * clamp(tw / 0.22))),
            );
            a = 1;
            break;
          case "slide":
            ox = (1 - easeOutCubic(clamp(tw / 0.3))) * (li % 2 ? 150 : -150);
            break;
          case "bounce":
            oy = -(1 - easeOutBounce(clamp(tw / 0.55))) * 150;
            break;
          case "glitch":
            break;
          case "wave": {
            const e = easeOutCubic(clamp(tw / 0.35));
            oy = (1 - e) * 60 + Math.sin(t * 4 + it.i * 0.9) * 9;
            break;
          }
          case "blur": {
            const e = easeOutCubic(clamp(tw / 0.45));
            blurPx = (1 - e) * 14;
            sc = 1.12 - 0.12 * e;
            break;
          }
          case "flip": {
            const e = easeOutBack(clamp(tw / 0.4));
            sy = Math.max(0.02, e);
            break;
          }
          case "scramble": {
            const k = clamp(tw / 0.45),
              GL = "#%&@$01<>/\\|{}[]*+=~";
            str = [...it.w]
              .map((ch, j) =>
                tw > 0.45 || j / it.w.length < k
                  ? ch
                  : GL[Math.floor(rnd(fnum * 3 + j + it.i * 7) * GL.length)],
              )
              .join("");
            a = 1;
            break;
          }
          case "stamp": {
            const e = easeOutCubic(clamp(tw / 0.16));
            sc = 2.6 - 1.6 * e;
            a = clamp(tw / 0.05);
            if (tw < 0.22) {
              ox = (rnd(fnum + it.i) - 0.5) * 14 * (1 - tw / 0.22);
              oy = (rnd(fnum + it.i + 9) - 0.5) * 14 * (1 - tw / 0.22);
            }
            break;
          }
          case "slice":
            sliceDx = (1 - easeOutCubic(clamp(tw / 0.35))) * 160;
            a = clamp(tw / 0.08);
            break;
          case "spring": {
            const e = spring(tw / 0.55);
            sc = 0.5 + 0.5 * e;
            oy = (1 - e) * 46;
            a = clamp(tw / 0.1);
            break;
          }
          case "rise": {
            const e = easeOutCubic(clamp(tw / 0.5));
            oy = (1 - e) * 70;
            a = clamp(tw / 0.3);
            break;
          }
          default: {
            const e = easeOutBack(clamp(tw / 0.3));
            sc = 0.7 + 0.3 * e;
            oy = (1 - e) * 30;
          }
        }
        const cx = it.x + it.ww / 2,
          cy = it.y - L.size * 0.34,
          isLast = it.i === s.ws.length - 1;
        const active =
          it.i === cur && s.type !== "outro"
            ? isLast
              ? 1 - clamp((st - s.at[it.i] - 0.5) / 0.5)
              : 1
            : 0;
        ctx.save();
        ctx.globalAlpha *= a;
        ctx.translate(cx + ox, cy + oy);
        ctx.scale(sc, sc * sy);
        ctx.translate(-cx, -cy);
        if (blurPx > 0.3 && "filter" in ctx)
          ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
        const markKind = fx.mark || "pill",
          isEmph =
            s.emph.has(wordKey(it.w)) ||
            /^[$€£]?\d[\d,.]*[kKmM%]?[.,!?]?$|^[A-Z]{3,}[.,!?]?$/.test(it.w);
        let skipText = false;
        if (markKind !== "pill" && isEmph && s.type !== "outro") {
          const mp = clamp(tw / 0.35),
            bx = it.x,
            by = it.y,
            bw = it.ww,
            red = "#ef4444";
          ctx.save();
          ctx.lineCap = "round";
          if (markKind === "underline") {
            ctx.strokeStyle = th.ac;
            ctx.lineWidth = Math.max(5, L.size * 0.12);
            const n = Math.max(2, Math.floor(bw / 40)),
              y0 = by + L.size * 0.14;
            ctx.beginPath();
            ctx.moveTo(bx, y0);
            for (let q = 1; q <= n; q++) {
              if (q / n > mp) break;
              ctx.lineTo(bx + (bw * q) / n, y0 + (q % 2 ? 4 : -3));
            }
            ctx.stroke();
          } else if (markKind === "circle") {
            ctx.strokeStyle = red;
            ctx.lineWidth = Math.max(4, L.size * 0.09);
            ctx.beginPath();
            ctx.ellipse(
              bx + bw / 2,
              by - L.size * 0.32,
              bw / 2 + 22,
              L.size * 0.68,
              -0.05,
              -Math.PI / 2,
              -Math.PI / 2 + 6.4 * mp,
            );
            ctx.stroke();
          } else if (markKind === "strike") {
            ctx.strokeStyle = red;
            ctx.lineWidth = Math.max(5, L.size * 0.1);
            ctx.beginPath();
            ctx.moveTo(bx - 8, by - L.size * 0.3);
            ctx.lineTo(bx - 8 + (bw + 16) * mp, by - L.size * 0.3 + 2);
            ctx.stroke();
          } else if (markKind === "stamp") {
            const e = easeOutBack(clamp(tw / 0.22)),
              label = it.w.toUpperCase().replace(/[.,!?]+$/, "");
            ctx.translate(bx + bw / 2, by - L.size * 0.3);
            ctx.rotate(-0.1);
            ctx.scale(
              1 + (1 - Math.min(1, e)) * 1.2,
              1 + (1 - Math.min(1, e)) * 1.2,
            );
            ctx.font = faceFont(L.size * 0.95);
            const w2 = ctx.measureText(label).width + 36;
            ctx.strokeStyle = red;
            ctx.lineWidth = 6;
            rr(ctx, -w2 / 2, -L.size * 0.62, w2, L.size * 1.1, 10);
            ctx.stroke();
            ctx.fillStyle = red;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(label, 0, 0);
            skipText = true;
          } else if (markKind === "tag") {
            const e = spring(clamp(tw / 0.45)),
              label = "✕ " + it.w.toLowerCase().replace(/[.,!?]+$/, "");
            ctx.translate(bx + bw / 2, by - L.size * 1.15);
            ctx.scale(e, e);
            ctx.font = `700 ${Math.round(L.size * 0.5)}px ${FONT}`;
            const w2 = ctx.measureText(label).width + 30;
            ctx.fillStyle = red;
            rr(ctx, -w2 / 2, -L.size * 0.3, w2, L.size * 0.62, L.size * 0.31);
            ctx.fill();
            ctx.fillStyle = "#fff";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(label, 0, 1);
          }
          ctx.restore();
        }
        if (active > 0.01 && markKind === "pill") {
          ctx.fillStyle = rgba(th.ac, active);
          rr(
            ctx,
            it.x - 14,
            it.y - L.size * 0.9,
            it.ww + 28,
            L.size * 1.08,
            18,
          );
          ctx.fill();
        }
        const emph =
          s.emph.has(wordKey(it.w)) ||
          /^[$€£]?\d[\d,.]*[kKmM%]?[.,!?]?$|^[A-Z]{3,}[.,!?]?$/.test(it.w);
        if (fx.chroma || (fx.caption === "glitch" && tw < 0.3)) {
          const j =
            fx.caption === "glitch" && tw < 0.3
              ? (rnd(fnum + it.i * 5) - 0.5) * 16 + 4
              : 3.5;
          ctx.fillStyle = "rgba(255,40,90,.6)";
          ctx.fillText(str, it.x - j, it.y);
          ctx.fillStyle = "rgba(30,220,255,.6)";
          ctx.fillText(str, it.x + j, it.y);
        }
        if (fx.glow && !light) {
          ctx.shadowColor = rgba(th.ac, 0.85);
          ctx.shadowBlur = 22;
        }
        ctx.fillStyle =
          active > 0.5 && markKind === "pill"
            ? pillTxt
            : emph || s.type === "outro"
              ? th.ac
              : th.fg;
        if (fx.outline && !CARD_CAP) {
          ctx.save();
          ctx.lineJoin = "round";
          ctx.lineWidth = Math.max(6, L.size * 0.2);
          ctx.strokeStyle = "#000";
          ctx.shadowBlur = 0;
          ctx.strokeText(str, it.x, it.y);
          ctx.restore();
        }
        if (sliceDx > 0.5) {
          const top = it.y - L.size * 1.2,
            mid = it.y - L.size * 0.32,
            x0 = it.x - 40 - sliceDx,
            w0 = it.ww + 80 + 2 * sliceDx;
          ctx.save();
          ctx.beginPath();
          ctx.rect(x0, top, w0, mid - top);
          ctx.clip();
          ctx.fillText(str, it.x - sliceDx, it.y);
          ctx.restore();
          ctx.save();
          ctx.beginPath();
          ctx.rect(x0, mid, w0, L.size);
          ctx.clip();
          ctx.fillText(str, it.x + sliceDx, it.y);
          ctx.restore();
        } else if (!skipText) ctx.fillText(str, it.x, it.y);
        if ("filter" in ctx) ctx.filter = "none";
        ctx.restore();
      }),
    );
    ctx.restore();

    /* call-to-action chip */
    if (s.keyword && st > 0.5) {
      const e = easeOutBack(clamp((st - 0.5) / 0.4)),
        pulse = 1 + 0.04 * Math.sin(st * 6),
        y = L.y0 + L.blockH - L.lh * 0.4 + 90;
      ctx.save();
      ctx.translate(
        W / 2,
        fx.graphic === "scene" || fx.graphic === "designed" ? H - 150 : Math.min(y, H - 260),
      );
      ctx.scale(e * pulse, e * pulse);
      ctx.font = `800 40px ${FONT}`;
      const label = `Comment “${s.keyword}”`,
        w = ctx.measureText(label).width + 80;
      ctx.shadowColor = rgba(th.ac, 0.6);
      ctx.shadowBlur = 36;
      ctx.fillStyle = th.ac;
      rr(ctx, -w / 2, -42, w, 84, 42);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = pillTxt;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, 0, 2);
      ctx.restore();
    }

    /* overlays */
    if (fx.transition === "flash" && stx < 0.24) {
      ctx.fillStyle = `rgba(255,255,255,${0.8 * (1 - stx / 0.24)})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (fx.transition === "glitch" && stx < 0.3)
      for (let k = 0; k < 6; k++) {
        const r = rnd(fnum * 5 + k + s.index);
        ctx.fillStyle = rgba(k % 2 ? th.ac2 : th.ac, 0.45);
        ctx.fillRect(0, r * H, W, 6 + rnd(k + fnum) * 30);
      }
    if (fx.transition === "pixels" && stx < 0.6) {
      const k = stx / 0.6,
        cols = 8,
        rows = 14,
        cw = W / cols,
        ch = H / rows;
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const q = rnd(r * 31 + c * 7 + s.index * 97);
          if (k >= q * 0.9 + 0.05) continue; // each square disappears at its own moment
          ctx.fillStyle =
            (r + c) % 3 === 0
              ? th.ac
              : (r + c) % 3 === 1
                ? th.fg
                : rgba(th.fg, 0.85);
          ctx.fillRect(c * cw, r * ch, cw + 1, ch + 1);
        }
    }
    if (fx.transition === "iris" && stx < 0.55) {
      const k = easeOutCubic(stx / 0.55),
        R = Math.max(1, (Math.hypot(W, H) / 2) * k);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.arc(W / 2, H * 0.5, R, 0, 6.2832, true);
      ctx.fillStyle = th.bg;
      ctx.fill("evenodd");
      ctx.restore();
    }
    if (fx.transition === "whip" && stx < 0.4) {
      const k = stx / 0.4;
      for (let i = 0; i < 12; i++) {
        const y = rnd(i + s.index * 5) * H,
          h = 36 + rnd(i + 3) * 130,
          x = (-1 + k * 2.2) * W * (0.6 + rnd(i) * 0.8),
          g = ctx.createLinearGradient(x - W * 0.8, 0, x, 0);
        g.addColorStop(0, rgba(i % 2 ? th.ac2 : th.ac, 0));
        g.addColorStop(1, rgba(i % 2 ? th.ac2 : th.ac, 0.5 * (1 - k)));
        ctx.fillStyle = g;
        ctx.fillRect(x - W * 0.8, y, W * 0.8, h);
      }
    }
    if (fx.transition === "burn" && stx < 0.45) {
      const k = stx / 0.45,
        a = Math.pow(1 - k, 1.6),
        bx = W * (0.3 + 0.4 * rnd(s.index + 1)),
        by = H * (0.2 + 0.5 * rnd(s.index + 7)),
        g = ctx.createRadialGradient(bx, by, 0, bx, by, H * (0.5 + k * 0.5));
      g.addColorStop(0, `rgba(255,200,90,${0.9 * a})`);
      g.addColorStop(0.5, `rgba(255,90,20,${0.5 * a})`);
      g.addColorStop(1, "rgba(255,40,0,0)");
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (fx.transition === "wipe" && stx < 0.5) {
      const k = easeOutCubic(stx / 0.5),
        x = -W * 0.4 + k * W * 1.8;
      ctx.save();
      ctx.fillStyle = th.ac;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + W * 0.45, 0);
      ctx.lineTo(x + W * 0.45 - 220, H);
      ctx.lineTo(x - 220, H);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = rgba(th.ac2, 0.9);
      ctx.fillRect(x + W * 0.45 - 40, 0, 0, 0);
      ctx.restore();
    }
    if (s.pres && !CAP_OFF) drawPresenter(ctx, s, st);
    if (fx.transition === "blinds" && stx < 0.5) {
      const k = clamp(stx / 0.5),
        n = 9,
        h = H / n;
      ctx.fillStyle = th.bg;
      for (let i = 0; i < n; i++) {
        const local = clamp(k * 1.6 - i * 0.06),
          hh = h * (1 - local);
        if (hh > 0.5) ctx.fillRect(0, i * h, W, hh);
      }
    }
    if (fx.leak) {
      const x = ((t * 0.12) % 1.6) * W - W * 0.3;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const g = ctx.createLinearGradient(x - 260, 0, x + 260, H * 0.6);
      g.addColorStop(0, "rgba(255,150,60,0)");
      g.addColorStop(0.5, "rgba(255,120,80,0.2)");
      g.addColorStop(1, "rgba(255,60,120,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (fx.shine) {
      const k = clamp(stx / 1.2);
      if (k < 1) {
        const x = -300 + k * (W + 600);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const g = ctx.createLinearGradient(x - 120, 0, x + 120, 0);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(0.5, "rgba(255,255,255,0.16)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.translate(W / 2, H / 2);
        ctx.rotate(0.35);
        ctx.translate(-W / 2, -H / 2);
        ctx.fillRect(x - 120, -H, 240, H * 3);
        ctx.restore();
      }
    }
    if (fx.scratch) {
      const f = Math.floor(t * 12),
        g = Math.floor(t * 24);
      ctx.save();
      ctx.fillStyle =
        rnd(f + 3) > 0.5
          ? `rgba(255,255,255,${0.03 + rnd(f) * 0.05})`
          : `rgba(0,0,0,${0.04 + rnd(f + 1) * 0.06})`;
      ctx.fillRect(0, 0, W, H);
      for (let k = 0; k < 3; k++) {
        if (rnd(f * 3 + k) < 0.45) continue;
        const x = rnd(f * 7 + k * 13) * W,
          y0 = rnd(f + k) * H * 0.6,
          len = H * (0.25 + rnd(f + k * 5) * 0.6);
        ctx.strokeStyle = `rgba(255,255,255,${0.18 + rnd(f + k * 2) * 0.25})`;
        ctx.lineWidth = 1 + rnd(f + k) * 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y0);
        ctx.lineTo(x + (rnd(f + k * 9) - 0.5) * 6, y0 + len);
        ctx.stroke();
      }
      for (let i = 0; i < 22; i++) {
        ctx.fillStyle = i % 3 ? "rgba(0,0,0,.45)" : "rgba(255,255,255,.55)";
        ctx.beginPath();
        ctx.arc(
          rnd(g * 5 + i) * W,
          rnd(g * 11 + i + 40) * H,
          0.8 + rnd(g + i * 3) * 3,
          0,
          6.3,
        );
        ctx.fill();
      }
      if (rnd(f + 99) > 0.7) {
        const hx = rnd(f + 5) * W,
          hy = rnd(f + 6) * H;
        ctx.strokeStyle = "rgba(0,0,0,.5)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.bezierCurveTo(hx + 20, hy - 10, hx + 30, hy + 25, hx + 55, hy + 8);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (fx.scanlines) {
      ctx.fillStyle = "rgba(0,0,0,0.13)";
      for (let y = Math.floor(t * 20) % 4; y < H; y += 4)
        ctx.fillRect(0, y, W, 1.6);
    }
    if (fx.vignette) {
      const g = ctx.createRadialGradient(
        W / 2,
        H / 2,
        H * 0.28,
        W / 2,
        H / 2,
        H * 0.72,
      );
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,0.55)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    if (fx.bars) {
      const e = easeOutCubic(clamp(t / 0.6)),
        bh = 92 * e;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, bh);
      ctx.fillRect(0, H - bh, W, bh);
    }
    if (fx.grain) {
      const f = Math.floor(t * 24);
      for (let i = 0; i < 240; i++) {
        ctx.fillStyle = i % 2 ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.09)";
        ctx.fillRect(rnd(f * 7 + i) * W, rnd(f * 13 + i + 3) * H, 2.5, 2.5);
      }
    }

    /* chrome: label, handle, progress */
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    const label =
      s.type === "hook"
        ? "HOOK"
        : s.type === "body"
          ? `LINE ${s.n}`
          : s.type === "comment"
            ? "CALL TO ACTION"
            : "";
    /* over your own video the scene labels and @handle only show when you switch them on */
    const showLabels =
      fx.labels !== false && (!p.footage || p.footage.labels === true);
    if (label && !s.clip && showLabels) {
      ctx.font = `700 24px ${FONT}`;
      const w = ctx.measureText(label).width + 40,
        e = easeOutCubic(clamp(stx / 0.35));
      ctx.save();
      ctx.globalAlpha = e;
      ctx.translate(0, (1 - e) * -14);
      ctx.fillStyle = rgba(th.ac, 0.2);
      rr(ctx, 56, 70, w, 52, 26);
      ctx.fill();
      ctx.strokeStyle = rgba(th.ac, 0.55);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = th.fg;
      ctx.fillText(label, 76, 97);
      ctx.restore();
    }
    if (showLabels) {
      ctx.font = `600 26px ${FONT}`;
      ctx.fillStyle = rgba(th.fg, 0.7);
      ctx.textAlign = "right";
      ctx.fillText(`@${p.handle}`, W - 56, 97);
    }
    if (fx.progress !== false) {
      const by = H - 96,
        total = W - 112;
      if (p.scenes.length > 14) {
        /* a long video: one bar (hundreds of segments would slow every frame down) */
        ctx.fillStyle = rgba(th.fg, 0.16);
        rr(ctx, 56, by, total, 8, 4);
        ctx.fill();
        ctx.fillStyle = th.ac;
        rr(ctx, 56, by, Math.max(8, (total * t) / p.duration), 8, 4);
        ctx.fill();
      } else {
        let x = 56;
        const gap = 6;
        p.scenes.forEach((sc) => {
          const w = (total * sc.dur) / p.duration - gap;
          ctx.fillStyle = rgba(th.fg, 0.16);
          rr(ctx, x, by, Math.max(4, w), 8, 4);
          ctx.fill();
          const f = clamp((t - sc.start) / sc.dur);
          if (f > 0) {
            ctx.fillStyle = th.ac;
            rr(ctx, x, by, Math.max(8, w * f), 8, 4);
            ctx.fill();
          }
          x += w + gap;
        });
      }
    }
    if (t < 0.25) {
      ctx.fillStyle = `rgba(0,0,0,${1 - t / 0.25})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (fx.look && fx.look !== "none") {
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      lookPass(ctx, p, t, fx);
    }
    if (fx.crt || fx.vhs) {
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      crtPass(ctx, t, fx);
    }
  }

  /* ---------- live preview: plays, pauses and scrubs frame by frame; can play the video's own sound and the music ---------- */
  function preview(canvas, p, o = {}) {
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d"),
      total = p.duration + 0.6, // a short gap, then it loops
      FPS = 30;
    let raf = 0,
      alive = true,
      pos = o.start || 0, // where the video is, in seconds
      playing = o.paused ? false : true,
      lastNow = performance.now(),
      lastDraw = 0,
      dirty = true,
      scrubbing = false,
      ac = null,
      tickCb = null;
    prepareDesign(p)
      .then((n) => {
        if (n) dirty = true; // redraw once the designed drawings are ready
      })
      .catch(() => {});
    const sound = { orig: !!o.orig, music: !!o.music };
    const stopAudio = () => {
      if (ac) {
        try {
          ac.close();
        } catch (e) {
          /* already closed */
        }
        ac = null;
      }
    };
    /* the music (and a voice-over, if there is one) start from where the video is; the footage's own sound is its video element */
    const startAudio = () => {
      stopAudio();
      FOOT_SOUND = sound.orig && !!p.footage;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC || !playing || scrubbing) return;
      const wantMusic = sound.music,
        wantVoice = !!o.audioBuffer;
      if (!wantMusic && !wantVoice) return;
      try {
        ac = new AC();
        if (ac.resume) ac.resume();
        if (wantVoice) {
          const s = ac.createBufferSource(),
            g = ac.createGain();
          s.buffer = o.audioBuffer;
          g.gain.value = 1;
          s.connect(g);
          g.connect(ac.destination);
          if (pos < o.audioBuffer.duration) s.start(0, pos);
        }
        if (wantMusic) {
          const mo = musicOut(ac, ac.destination, p, wantVoice ? o.audioBuffer : null, ac.currentTime, pos);
          scheduleBeat(
            ac,
            mo.dest,
            Math.max(3, p.duration - pos),
            wantVoice || (sound.orig && p.footage) ? mo.vol : 0.16,
            p.seed,
            moodOf(p.theme, p.fx.mood),
          );
        }
      } catch (e) {
        stopAudio();
      }
    };
    const emit = () => {
      if (tickCb) tickCb(Math.min(pos, p.duration), playing);
    };
    const loop = () => {
      if (!alive) return;
      const now = performance.now(),
        dt = Math.min(0.5, (now - lastNow) / 1000); // a tab that was asleep does not leap ahead
      lastNow = now;
      if (playing && !scrubbing) {
        pos += dt;
        if (pos >= total) {
          pos = 0; // loops
          startAudio();
        }
        dirty = true;
      }
      /* with footage the picture is drawn about 33 times a second at most; paused, only when something changed */
      if (p.footage ? now - lastDraw < 30 : false) {
        raf = requestAnimationFrame(loop);
        return;
      }
      if ((!playing || scrubbing) && !dirty && !(p.footage && now - lastDraw > 150)) {
        raf = requestAnimationFrame(loop);
        return;
      }
      lastDraw = now;
      dirty = false;
      HOLD = !playing || scrubbing;
      try {
        draw(ctx, p, Math.min(pos, p.duration - 0.001));
      } catch (e) {
        if (!loop.warned) console.error("Preview frame failed:", e);
        loop.warned = true;
      } finally {
        HOLD = false;
      }
      emit();
      raf = requestAnimationFrame(loop);
    };
    FOOT_SOUND = sound.orig && !!p.footage;
    loop();
    if (playing && (sound.music || o.audioBuffer)) startAudio();
    const api = {
      stop() {
        alive = false;
        cancelAnimationFrame(raf);
        stopAudio();
        FOOT_SOUND = false;
        HOLD = false;
        footPause();
      },
      duration: p.duration,
      fps: FPS,
      time: () => Math.min(pos, p.duration),
      isPlaying: () => playing,
      onTick(cb) {
        tickCb = cb;
        emit();
      },
      play() {
        if (pos >= p.duration) pos = 0;
        playing = true;
        lastNow = performance.now();
        dirty = true;
        startAudio();
        emit();
      },
      pause() {
        playing = false;
        stopAudio();
        FOOT_SOUND = false;
        dirty = true;
        emit();
      },
      toggle() {
        playing ? api.pause() : api.play();
      },
      /** Jump to a time. While scrubbing, sound waits until the scrub ends. */
      seek(t, live) {
        pos = Math.max(0, Math.min(p.duration - 0.001, t));
        dirty = true;
        scrubbing = !!live;
        if (!live) {
          lastNow = performance.now();
          if (playing) startAudio();
        } else {
          stopAudio();
          FOOT_SOUND = false;
        }
        emit();
      },
      /** One frame at a time (or a few seconds): pauses first. */
      step(secs) {
        if (playing) api.pause();
        pos = Math.max(0, Math.min(p.duration - 0.001, pos + secs));
        dirty = true;
        emit();
      },
      setSound(next) {
        if (next.orig != null) sound.orig = !!next.orig;
        if (next.music != null) sound.music = !!next.music;
        FOOT_SOUND = sound.orig && !!p.footage && playing && !scrubbing;
        if (playing) startAudio();
      },
    };
    return api;
  }

  /* ---------- sound design (from the Motion Design skill's sound rules) ----------
   * Cues come from the same timings that drive the animation, so sound and picture always agree. Whooshes only for
   * movement; a shape-morph or a cut gets a soft pop; a rising tonal click lands on each step; subtle, never repeated
   * identically (pitch and level vary). */
  function cuesOf(p) {
    const out = [],
      gfxOn = p.fx.graphic === "auto",
      move = ["slide", "whip", "spin", "zoom"].includes(p.fx.transition);
    p.scenes.forEach((s, si) => {
      const t0 = s.start,
        v = 0.9 + 0.2 * rnd(p.seed + si);
      if (si > 0) {
        if (move) out.push({ t: t0, kind: "whoosh", g: 0.05 });
        else out.push({ t: t0, kind: "pop", f: 300 * v, g: 0.22 });
      }
      if (s.set) return; // a designed set has its own sounds
      const sceneMode = p.fx.graphic === "scene" || p.fx.graphic === "designed";
      if (sceneMode && p.fx.gfxsfx > 0) return;
      if (sceneMode) {
        const t1 = t0 + landAt(s, sceneOf(s)) - 0.1;
        out.push({ t: t1 + 0.1, kind: "pop", f: 340 * v, g: 0.2 });
        out.push({ t: t1 + 0.25, kind: "pop", f: 260 * v, g: 0.16 });
        out.push({ t: t1 + 0.65, kind: "hit", g: 0.22 });
        for (let i = 0; i < 3; i++)
          out.push({
            t: t1 + 0.5 + i * 0.14,
            kind: "click",
            f: 520 * Math.pow(1.19, i),
            g: 0.12,
          });
        return;
      }
      const g = gfxOn && graphicOf(s);
      if (!g) {
        if (s.type === "outro") out.push({ t: t0 + 0.1, kind: "hit", g: 0.3 });
        return;
      }
      if (g.kind === "stat") {
        for (let i = 0; i < 9; i++)
          out.push({
            t: t0 + 0.1 + i * 0.12,
            kind: "click",
            f: 520 * Math.pow(1.09, i),
            g: 0.1,
          });
        out.push({ t: t0 + 1.35, kind: "hit", g: 0.3 });
      } else if (g.kind === "bars") {
        for (let i = 0; i < 5; i++)
          out.push({
            t: t0 + 0.2 + i * 0.14,
            kind: "click",
            f: 480 * Math.pow(1.122, i),
            g: 0.14,
          });
        out.push({ t: t0 + 1.2, kind: "pop", f: 520, g: 0.18 });
      } else if (g.kind === "compare") {
        out.push({ t: t0 + 0.3, kind: "pop", f: 380 * v, g: 0.22 });
        out.push({ t: t0 + 0.55, kind: "click", f: 700, g: 0.14 });
        out.push({ t: t0 + 0.7, kind: "click", f: 940, g: 0.14 });
      } else if (g.kind === "steps") {
        g.items.forEach((x, i) =>
          out.push({
            t: t0 + 0.15 + i * 0.3,
            kind: "click",
            f: 520 * Math.pow(1.19, i),
            g: 0.16,
          }),
        );
      } else out.push({ t: t0 + 0.2, kind: "hit", g: 0.2 });
    });
    return out.filter((c) => c.t < p.duration);
  }
  /** A sound for each graphic on screen, from the same composition that draws it: ticks for numbers, a coin for money,
   * pops for flags and people, a swish for headlines and callouts. */
  function gfxCuesOf(p) {
    const out = [],
      vol = p.fx.gfxsfx || 1;
    if (p.fx.graphic !== "scene" && p.fx.graphic !== "designed") return out;
    p.scenes.forEach((s, si) => {
      if (!s.text || !s.text.trim() || s.set) return;
      const comp = composeOf(p, s),
        t0 = s.start + landAt(s, sceneOf(s)) + 0.02,
        v = 0.92 + 0.16 * rnd(p.seed + si * 3),
        sc = sceneOf(s),
        g = (x) => x * vol;
      if (!comp || !comp.hero) {
        out.push({ t: t0, kind: "pop", f: 330 * v, g: g(0.16) });
        return;
      }
      const h = comp.hero,
        tick = (n, f0, step, gap, gn) => {
          for (let i = 0; i < n; i++)
            out.push({
              t: t0 + 0.1 + i * gap,
              kind: "click",
              f: f0 * Math.pow(step, i),
              g: g(gn),
            });
        };
      if (["counter", "gauge", "meter", "donut"].includes(h)) {
        tick(8, 520, 1.09, 0.12, 0.1);
        out.push({ t: t0 + 1.25, kind: "hit", g: g(0.24) });
      } else if (["bars", "trend"].includes(h)) {
        tick(5, 480, 1.122, 0.14, 0.13);
        out.push({ t: t0 + 1.15, kind: "pop", f: 520, g: g(0.16) });
      } else if (["steps", "process", "checklist", "timeline"].includes(h)) {
        const n = Math.min(
          5,
          (sc.items && sc.items.length) || (sc.years && sc.years.length) || 3,
        );
        tick(n, 520, 1.19, 0.3, 0.15);
      } else if (["flags", "people", "chips", "stars"].includes(h)) {
        for (let i = 0; i < 4; i++)
          out.push({
            t: t0 + 0.12 + i * 0.17,
            kind: "pop",
            f: (360 + i * 70) * v,
            g: g(0.17),
          });
        out.push({ t: t0 + 0.85, kind: "sparkle", g: g(0.1) });
      } else if (h === "money") {
        for (let i = 0; i < 3; i++)
          out.push({ t: t0 + 0.15 + i * 0.22, kind: "ching", g: g(0.13) });
      } else if (h === "reactions") {
        for (let i = 0; i < 5; i++)
          out.push({
            t: t0 + 0.1 + i * 0.13 + rnd(p.seed + i + si) * 0.05,
            kind: "pop",
            f: (500 + rnd(p.seed + i * 5 + si) * 400) * v,
            g: g(0.1),
          });
      } else if (["compare", "flow", "isoblocks"].includes(h)) {
        out.push({ t: t0, kind: "swish", g: g(0.05) });
        out.push({ t: t0 + 0.3, kind: "pop", f: 380 * v, g: g(0.2) });
        out.push({ t: t0 + 0.55, kind: "click", f: 760, g: g(0.13) });
      } else {
        out.push({ t: t0, kind: "swish", g: g(0.05) });
        out.push({ t: t0 + 0.18, kind: "pop", f: 310 * v, g: g(0.2) });
      }
      (comp.smalls || []).slice(0, 2).forEach((x, k) =>
        out.push({
          t: t0 + 0.4 + k * 0.2,
          kind: "pop",
          f: (600 + k * 160) * v,
          g: g(0.09),
        }),
      );
    });
    return out.filter((c) => c.t < p.duration);
  }
  function scheduleCues(ac, dest, p) {
    const master = ac.createGain(),
      now = ac.currentTime;
    master.gain.value = 0.9;
    master.connect(dest);
    const nb = ac.createBuffer(
        1,
        Math.floor(ac.sampleRate * 0.6),
        ac.sampleRate,
      ),
      d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const tone = (time, f0, f1, len, g, type) => {
      const o = ac.createOscillator(),
        gn = ac.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(f0, time);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), time + len);
      gn.gain.setValueAtTime(0.0001, time);
      gn.gain.exponentialRampToValueAtTime(g, time + 0.004);
      gn.gain.exponentialRampToValueAtTime(0.0001, time + len);
      o.connect(gn);
      gn.connect(master);
      o.start(time);
      o.stop(time + len + 0.02);
    };
    const list = dayPlanOn(p)
      ? window.DayPlan.cues(p, p.fx.gfxsfx > 0 ? p.fx.gfxsfx / 0.6 : 1) // the Day plan's own motion sounds
      : (p.fx.sfx ? cuesOf(p) : []).concat(
          p.fx.gfxsfx > 0 ? gfxCuesOf(p) : [],
          p.fx.sfx || p.fx.gfxsfx > 0 ? designCuesOf(p) : [],
        );
    list.forEach((c) => {
      const t = now + c.t;
      if (c.kind === "click") tone(t, c.f, c.f * 0.98, 0.16, c.g, "triangle");
      else if (c.kind === "pop") tone(t, c.f, c.f * 0.35, 0.14, c.g);
      else if (c.kind === "ching") {
        tone(t, 1568, 1560, 0.3, c.g, "triangle");
        tone(t + 0.07, 2093, 2080, 0.4, c.g * 0.8, "triangle");
      } else if (c.kind === "sparkle") {
        [1320, 1760, 2349].forEach((f, i) =>
          tone(t + i * 0.06, f, f * 1.01, 0.22, c.g, "sine"),
        );
      } else if (c.kind === "swish") {
        const s = ac.createBufferSource(),
          f = ac.createBiquadFilter(),
          gn = ac.createGain();
        s.buffer = nb;
        f.type = "highpass";
        f.frequency.setValueAtTime(1200, t);
        f.frequency.exponentialRampToValueAtTime(6000, t + 0.22);
        gn.gain.setValueAtTime(0.0001, t);
        gn.gain.exponentialRampToValueAtTime(c.g, t + 0.08);
        gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
        s.connect(f);
        f.connect(gn);
        gn.connect(master);
        s.start(t);
        s.stop(t + 0.28);
      } else if (c.kind === "hit") {
        tone(t, 130, 42, 0.5, c.g * 1.4);
        tone(t, 880, 860, 0.12, c.g * 0.3, "triangle");
      } else if (c.kind === "whoosh") {
        const s = ac.createBufferSource(),
          f = ac.createBiquadFilter(),
          gn = ac.createGain();
        s.buffer = nb;
        f.type = "bandpass";
        f.Q.value = 0.8;
        f.frequency.setValueAtTime(500, t);
        f.frequency.exponentialRampToValueAtTime(4200, t + 0.35);
        gn.gain.setValueAtTime(0.0001, t);
        gn.gain.exponentialRampToValueAtTime(c.g, t + 0.15);
        gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
        s.connect(f);
        f.connect(gn);
        gn.connect(master);
        s.start(t);
        s.stop(t + 0.45);
      }
    });
  }

  /* ---------- synthesized background beat ---------- */
  /* ---------- background music: a small synthesized band whose style follows the template ----------
   * Each mood has a tempo, a chord loop, drums, bass, a chord pad and a plucked line. The key changes with the script,
   * there is a riser into every fourth bar, and it fades out at the end. All made in the browser, nothing downloaded. */
  const MOODS = {
    tech: {
      bpm: 100,
      prog: [0, 5, 3, 4],
      minor: false,
      drums: "four",
      bass: "sine",
      pad: "triangle",
      arp: "triangle",
      rate: 2,
    },
    lofi: {
      bpm: 76,
      prog: [0, 3, 5, 4],
      minor: false,
      seventh: true,
      drums: "lofi",
      bass: "sine",
      pad: "sine",
      arp: "triangle",
      rate: 1,
      swing: true,
    },
    chip: {
      bpm: 128,
      prog: [0, 5, 3, 4],
      minor: false,
      drums: "chip",
      bass: "square",
      pad: "square",
      arp: "square",
      rate: 4,
      quiet: true,
    },
    synth: {
      bpm: 106,
      prog: [0, 8, 3, 10],
      minor: true,
      drums: "four",
      bass: "sawtooth",
      pad: "sawtooth",
      arp: "sawtooth",
      rate: 2,
    },
    funk: {
      bpm: 112,
      prog: [0, 5, 0, 7],
      minor: false,
      drums: "funk",
      bass: "triangle",
      pad: "triangle",
      arp: "square",
      rate: 2,
      quiet: true,
    },
    cine: {
      bpm: 68,
      prog: [0, 8, 5, 7],
      minor: true,
      drums: "soft",
      bass: "sine",
      pad: "sawtooth",
      arp: "sine",
      rate: 1,
    },
  };
  const MOOD_OF = {
    "Pixel art": "chip",
    "Retro 80s": "synth",
    Vaporwave: "synth",
    Neon: "synth",
    "Sci-fi HUD": "synth",
    "Comic book": "funk",
    Cartoon: "funk",
    "Stick Humour": "funk",
    Claymation: "lofi",
    "Paper cutouts": "lofi",
    "Markers and pencils": "lofi",
    Chalkboard: "lofi",
    "Hand-drawn": "lofi",
    Whiteboard: "lofi",
    "Sticky Notes": "lofi",
    Watercolour: "lofi",
    Collage: "lofi",
    "Cinematic 3D": "cine",
    Luxury: "cine",
    Glass: "cine",
    Aurora: "cine",
    Editorial: "cine",
    "Day plan": "tech",
  };
  const moodOf = (th, pick) =>
    pick && MOODS[pick] ? pick : (th && MOOD_OF[th.name]) || "tech";
  function scheduleBeat(ac, dest, dur, vol, seed, moodName) {
    const M = MOODS[moodName] || MOODS.tech,
      now = ac.currentTime,
      t0 = now + 0.08,
      spb = 60 / M.bpm,
      bar = spb * 4,
      key = 55 * Math.pow(2, (seed % 7) / 12);
    const master = ac.createGain(),
      comp = ac.createDynamicsCompressor();
    const V = vol * (M.gain || 2.2);
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(V, now + 1.2);
    master.gain.setValueAtTime(V, now + Math.max(1.3, dur - 1.6));
    master.gain.linearRampToValueAtTime(0.0001, now + dur);
    master.connect(comp);
    comp.connect(dest);
    const nb = ac.createBuffer(
        1,
        Math.floor(ac.sampleRate * 1.5),
        ac.sampleRate,
      ),
      nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const q = M.quiet ? 0.6 : 1;
    const note = (time, f, len, g, type, lp) => {
      const o = ac.createOscillator(),
        gn = ac.createGain();
      let out = gn;
      o.type = type || "sine";
      o.frequency.setValueAtTime(f, time);
      gn.gain.setValueAtTime(0.0001, time);
      gn.gain.exponentialRampToValueAtTime(
        Math.max(0.0002, g),
        time + Math.min(0.03, len * 0.3),
      );
      gn.gain.exponentialRampToValueAtTime(0.0001, time + len);
      o.connect(gn);
      if (lp) {
        const fl = ac.createBiquadFilter();
        fl.type = "lowpass";
        fl.frequency.value = lp;
        gn.connect(fl);
        out = fl;
      }
      out.connect(master);
      o.start(time);
      o.stop(time + len + 0.05);
    };
    const kick = (t, g) => {
      const o = ac.createOscillator(),
        gn = ac.createGain();
      o.frequency.setValueAtTime(160, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      gn.gain.setValueAtTime(g, t);
      gn.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(gn);
      gn.connect(master);
      o.start(t);
      o.stop(t + 0.32);
    };
    const noise = (t, f, len, g, type) => {
      const s2 = ac.createBufferSource(),
        fl = ac.createBiquadFilter(),
        gn = ac.createGain();
      s2.buffer = nb;
      fl.type = type || "highpass";
      fl.frequency.value = f;
      gn.gain.setValueAtTime(g, t);
      gn.gain.exponentialRampToValueAtTime(0.001, t + len);
      s2.connect(fl);
      fl.connect(gn);
      gn.connect(master);
      s2.start(t);
      s2.stop(t + len + 0.02);
    };
    const total = Math.ceil(dur / bar);
    for (let b = 0; b < total; b++) {
      const tb = t0 + b * bar,
        root = key * Math.pow(2, M.prog[b % M.prog.length] / 12),
        third = M.minor ? 3 : 4,
        tones = [0, third, 7]
          .concat(M.seventh ? [11] : [])
          .map((st) => root * Math.pow(2, st / 12));
      /* chord pad, one long chord per bar, a little detuned so it breathes */
      if (b > 0 || M.drums === "soft")
        tones.slice(0, 3).forEach((f, k) => {
          note(
            tb,
            f * 4,
            bar * 1.05,
            0.05 * q,
            M.pad,
            M.pad === "sawtooth" ? 900 : 2400,
          );
          note(tb, f * 4.008, bar * 1.05, 0.035 * q, M.pad, 1800);
        });
      /* bass */
      for (let k = 0; k < 4; k++) {
        const t = tb + k * spb;
        if (M.drums === "funk") {
          if (k === 0 || k === 2)
            note(
              t + (k === 2 ? spb * 0.5 : 0),
              root * 2,
              spb * 0.45,
              0.24,
              M.bass,
              600,
            );
          if (k === 3)
            note(t + spb * 0.5, root * 3, spb * 0.3, 0.18, M.bass, 600);
        } else if (M.drums !== "soft" || k === 0)
          note(
            t,
            root * (k === 2 && M.bass === "square" ? 2 : 1),
            spb * 0.9,
            0.24,
            M.bass,
            500,
          );
      }
      /* drums, from the second bar */
      if (b >= 1 && M.drums !== "soft")
        for (let k = 0; k < 8; k++) {
          const t = tb + k * (spb / 2) + (M.swing && k % 2 ? spb * 0.12 : 0),
            on = k % 2 === 0;
          if (M.drums === "four" && on) kick(t, 0.8 * q);
          if (M.drums === "lofi" && (k === 0 || k === 5)) kick(t, 0.7);
          if (M.drums === "chip" && (k === 0 || k === 4)) kick(t, 0.5);
          if (M.drums === "funk" && (k === 0 || k === 3 || k === 6))
            kick(t, 0.7);
          if ((k === 2 || k === 6) && M.drums !== "four")
            noise(
              t,
              M.drums === "chip" ? 2500 : 1200,
              0.16,
              0.34 * q,
              "bandpass",
            );
          if (M.drums === "four" && (k === 2 || k === 6))
            noise(t, 1500, 0.14, 0.3, "bandpass");
          noise(
            t + (on ? 0 : 0.0),
            7500,
            on ? 0.05 : 0.03,
            (on ? 0.16 : 0.1) * q,
          );
        }
      /* plucked line */
      const steps = 4 * M.rate;
      for (let k = 0; k < steps; k++) {
        if (b === 0 && k < steps / 2) continue;
        const idx = [0, 1, 2, 1, 2, 3, 2, 1][(k + b) % 8] % tones.length,
          oct = k % 4 === 3 ? 8 : 4,
          t = tb + (k * bar) / steps;
        if (rnd(seed + b * 17 + k) < 0.78)
          note(t, tones[idx] * oct, (bar / steps) * 0.9, 0.09 * q, M.arp, 3200);
      }
      /* riser into every fourth bar */
      if (b % 4 === 3) {
        const s2 = ac.createBufferSource(),
          fl = ac.createBiquadFilter(),
          gn = ac.createGain();
        s2.buffer = nb;
        fl.type = "bandpass";
        fl.Q.value = 1.2;
        fl.frequency.setValueAtTime(400, tb);
        fl.frequency.exponentialRampToValueAtTime(7000, tb + bar);
        gn.gain.setValueAtTime(0.0001, tb);
        gn.gain.exponentialRampToValueAtTime(0.22 * q, tb + bar * 0.95);
        gn.gain.linearRampToValueAtTime(0.0001, tb + bar);
        s2.connect(fl);
        fl.connect(gn);
        gn.connect(master);
        s2.start(tb);
        s2.stop(tb + Math.min(1.45, bar));
      }
      if (b % 4 === 0 && b > 0) kick(tb, 0.95);
    }
  }
  /** Play the background music for a script's style for a few seconds, so it can be chosen by ear. */
  function hear(p, secs) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ac = new AC();
    if (ac.resume) ac.resume();
    const len = secs || 14;
    scheduleBeat(
      ac,
      ac.destination,
      len,
      0.16,
      p.seed,
      moodOf(p.theme, p.fx.mood),
    );
    const t = setTimeout(() => ac.close && ac.close(), (len + 0.5) * 1000);
    return {
      stop() {
        clearTimeout(t);
        try {
          ac.close();
        } catch (e) {
          /* already closed */
        }
      },
    };
  }
  function supported() {
    return (
      typeof MediaRecorder !== "undefined" &&
      !!HTMLCanvasElement.prototype.captureStream
    );
  }
  function pickMime() {
    const c = [
      "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
      "video/mp4;codecs=avc1",
      "video/mp4",
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ];
    return c.find((m) => MediaRecorder.isTypeSupported(m)) || "";
  }
  /** Where the music goes. The Day plan style plays it louder and dips it under the voice (dayplan.js reads when the voice
   * speaks); every other style keeps the music low under a voice-over, as before. */
  function musicOut(ac, dest, p, voiceBuf, at, offset) {
    if (!voiceBuf || !dayPlanOn(p)) return { dest, vol: voiceBuf ? 0.05 : 0.16 };
    const g = ac.createGain();
    g.connect(dest);
    window.DayPlan.duck(g.gain, voiceBuf, { at, offset: offset || 0, hi: 1, lo: 0.3 });
    return { dest: g, vol: 0.13 };
  }
  /** Mix all the sound of the video (its own sound, the voice-over, the graphic sounds and the music) into ONE buffer, ahead of
   * time and faster than real time. The recording then only plays that one buffer, so nothing depends on dozens of sounds being
   * started on time while the picture is being drawn: a busy or sleepy tab cannot drop the sound part-way through. */
  async function bakeAudio(p, o, footBuf) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC || p.duration > 420) return null;
    const sr = 48000,
      oc = new OAC(2, Math.ceil((p.duration + 0.5) * sr), sr),
      dest = oc.destination;
    if (o.audioBuffer) {
      const s = oc.createBufferSource(),
        g = oc.createGain();
      s.buffer = o.audioBuffer;
      g.gain.value = 1;
      s.connect(g);
      g.connect(dest);
      s.start(0);
    }
    if (footBuf) footAudioStart(oc, dest, p, footBuf, !!o.audioBuffer);
    if (p.fx.sfx || p.fx.gfxsfx > 0) scheduleCues(oc, dest, p);
    if (o.music !== false) {
      const mo = musicOut(oc, dest, p, o.audioBuffer, 0);
      scheduleBeat(
        oc,
        mo.dest,
        p.duration,
        o.audioBuffer || (p.footage && p.footage.sound) ? mo.vol : 0.16,
        p.seed,
        moodOf(p.theme, p.fx.mood),
      );
    }
    return await oc.startRendering();
  }
  async function record(p, o = {}) {
    if (!supported())
      throw new Error(
        "This browser cannot record video. Use Chrome, Edge, Firefox or Safari 14.1+.",
      );
    await prepareDesign(p).catch(() => {}); // Claude's drawings are ready before the first frame
    const fps = o.fps || 30,
      canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    draw(ctx, p, 0);
    const stream = canvas.captureStream(fps);
    let ac = null,
      dest = null,
      voice = null;
    const wantAudio =
        !!o.audioBuffer ||
        o.music !== false ||
        !!p.fx.sfx ||
        p.fx.gfxsfx > 0 ||
        !!(p.footage && p.footage.sound),
      AC = window.AudioContext || window.webkitAudioContext;
    if (wantAudio && AC) {
      try {
        ac = new AC({ latencyHint: "playback" }); // bigger audio buffers: a busy page does not make the sound stutter
      } catch (e) {
        ac = new AC();
      }
      if (ac.resume) await ac.resume();
      dest = ac.createMediaStreamDestination();
      dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
      if (o.audioBuffer) {
        voice = ac.createBufferSource();
        voice.buffer = o.audioBuffer;
        const g = ac.createGain();
        g.gain.value = 1;
        voice.connect(g);
        g.connect(dest);
      }
    }
    /* decode the video's sound before anything starts, so it begins exactly with the picture */
    const footBuf =
      ac && dest && p.footage && p.footage.sound
        ? await footAudioBuffer(ac, p)
        : null;
    /* all the sound mixed ahead of time (falls back to starting every sound live if that is not possible) */
    let baked = null;
    if (ac && dest) {
      try {
        baked = await bakeAudio(p, o, footBuf);
      } catch (e) {
        baked = null;
      }
    }
    const mime = pickMime();
    const rec = new MediaRecorder(
      stream,
      mime ? { mimeType: mime, videoBitsPerSecond: 5e6 } : undefined,
    );
    const chunks = [];
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size) chunks.push(e.data);
    };
    const stopped = new Promise((res, rej) => {
      rec.onstop = res;
      rec.onerror = (e) => rej(e.error || new Error("Recorder error"));
    });
    let finished = false,
      aborted = false,
      raf = 0,
      iv = 0,
      last = -1e9;
    const t0 = performance.now(),
      frameMs = 1000 / fps;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearInterval(iv);
      cancelAnimationFrame(raf);
      try {
        if (rec.state !== "inactive") rec.stop();
      } catch (e) {
        /* already stopped */
      }
    };
    const step = () => {
      if (finished) return;
      const now = performance.now();
      if (now - last < frameMs - 3) return;
      last = now;
      if (ac && ac.state === "suspended") ac.resume();
      const t = (now - t0) / 1000;
      draw(ctx, p, Math.min(t, p.duration - 0.001));
      if (o.onFrame) o.onFrame(canvas);
      if (o.onProgress) o.onProgress(Math.min(1, t / p.duration), t);
      if (t >= p.duration + 0.15) finish();
    };
    if (o.signal)
      o.signal.addEventListener("abort", () => {
        aborted = true;
        finish();
      });
    rec.start(200);
    if (p.footage) {
      const k0 = p.footage.keep && p.footage.keep[0],
        fe = footEl(
          k0 && p.footage.clips && p.footage.clips[k0[2] || 0]
            ? p.footage.clips[k0[2] || 0]
            : p.footage,
        );
      try {
        fe.v.currentTime = k0 ? k0[0] : p.footage.start || 0;
      } catch (x) {
        /* not seekable yet */
      }
      fe.v.play().catch(() => {});
    }
    let mix = null;
    if (baked) {
      mix = ac.createBufferSource();
      mix.buffer = baked;
      mix.connect(dest);
      mix.start(); // the picture and the sound start together
    } else {
      if (footBuf) footAudioStart(ac, dest, p, footBuf, !!voice);
      if (voice) voice.start(); // same moment as the video clock
      if (ac && dest && (p.fx.sfx || p.fx.gfxsfx > 0))
        scheduleCues(ac, dest, p);
      if (ac && dest && o.music !== false) {
        const mo = musicOut(ac, dest, p, o.audioBuffer, ac.currentTime);
        scheduleBeat(
          ac,
          mo.dest,
          p.duration,
          o.audioBuffer || (p.footage && p.footage.sound) ? mo.vol : 0.16,
          p.seed,
          moodOf(p.theme, p.fx.mood),
        );
      }
    }
    const loop = () => {
      step();
      if (!finished) raf = requestAnimationFrame(loop);
    };
    loop();
    iv = setInterval(step, Math.floor(frameMs / 2)); // backup clock: keeps full frame rate when requestAnimationFrame is paused
    await stopped;
    stream.getTracks().forEach((tr) => tr.stop());
    if (voice && !baked) {
      try {
        voice.stop();
      } catch (e) {
        /* ended */
      }
    }
    if (mix) {
      try {
        mix.stop();
      } catch (e) {
        /* ended */
      }
    }
    if (ac && ac.close) ac.close();
    footRelease(); // the footage's sound is tied to this recording, so it gets a fresh player next time
    if (aborted) throw new Error("aborted");
    const type = rec.mimeType || mime || "video/webm";
    return {
      blob: new Blob(chunks, { type }),
      mime: type,
      ext: type.startsWith("video/mp4") ? "mp4" : "webm",
      duration: p.duration,
    };
  }

  window.ReelVideo = {
    THEMES,
    FORMATS,
    formatById,
    themesFor,
    themeByName,
    DEFAULT_FX,
    FX_OPTIONS,
    SWITCHES,
    clipsRelease,
    presRelease,
    crtSupported,
    lookSupported,
    PRESETS,
    MOTIFS,
    plan,
    hear,
    moodOf,
    scheduleBeat,
    GFX,
    cuesOf,
    draw,
    preview,
    record,
    supported,
    prepare: prepareDesign,
    /* what Claude may use when it designs the scenes (see attachDesign) */
    DESIGN: { stage: [W, STAGE_H], enters: DESIGN_IN, exits: DESIGN_OUT, idles: DESIGN_IDLE, acts: DESIGN_ACTS },
    W,
    H,
  };
})();
