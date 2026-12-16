/* Auto captions: turns the speech in your video into timed caption lines, in this browser.
 * It runs a small Whisper speech model (Transformers.js) on your device: the sound of your video is never uploaded.
 * The library and the model (about 40 MB for English, 80 MB for other languages) download once from jsDelivr and
 * Hugging Face and are kept by the browser afterwards.
 */
(() => {
  "use strict";
  const LIB =
    "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2/dist/transformers.min.js";
  const MODELS = {
    en: ["Xenova/whisper-tiny.en", "English"],
    multi: ["Xenova/whisper-base", "Hindi, Kannada, Tamil, Telugu and others"],
  };
  /* Spoken languages. "whisper" is the name Whisper expects; null lets it listen and decide. */
  const LANGS = [
    { id: "en", name: "English", whisper: null },
    { id: "hi", name: "Hindi · हिन्दी", whisper: "hindi" },
    {
      id: "hinglish",
      name: "Hinglish · Hindi in English letters",
      whisper: "hindi",
      latin: true,
    },
    { id: "hien", name: "Hindi + English mixed", whisper: null },
    { id: "kn", name: "Kannada · ಕನ್ನಡ", whisper: "kannada" },
    { id: "te", name: "Telugu · తెలుగు", whisper: "telugu" },
    { id: "ta", name: "Tamil · தமிழ்", whisper: "tamil" },
    { id: "ml", name: "Malayalam · മലയാളം", whisper: "malayalam" },
    {
      id: "multi",
      name: "Another language (it listens and decides)",
      whisper: null,
    },
  ];
  const langOf = (id) =>
    LANGS.find((l) => l.id === (id === "other" ? "multi" : id)) || LANGS[0];
  /** The Whisper model for a language and an accuracy. Quick is small and fast; Accurate reads Indian languages well. */
  function modelFor(lang, quality) {
    const q = quality || (lang === "en" ? "fast" : "accurate");
    if (lang === "en")
      return q === "fast" ? "Xenova/whisper-tiny.en" : "Xenova/whisper-base.en";
    return q === "fast" ? "Xenova/whisper-base" : "Xenova/whisper-small";
  }
  const MAX_WORDS = 7;
  class CaptionError extends Error {
    constructor(m, info) {
      super(m);
      this.name = "CaptionError";
      Object.assign(this, info || {});
    }
  }
  let lib = null;
  const pipes = {};

  async function getLib() {
    if (lib) return lib;
    try {
      /* with several threads the speech engine starts workers from this file, and a browser only starts a worker from this
         site's own origin, so a copy of the library is served from this site (vendor/). If that fails, the CDN copy runs on one thread. */
      lib = await import(
        /* webpackIgnore: true */ new URL(
          "vendor/transformers.min.js",
          document.baseURI,
        ).href
      );
    } catch (e1) {
      try {
        lib = await import(/* webpackIgnore: true */ LIB);
        lib.env.backends.onnx.wasm.numThreads = 1;
      } catch (e) {
        throw new CaptionError(
          "Could not load the speech model library. Check your connection and try again.",
        );
      }
    }
    /* on the deployed site the model files come through this site's own server (Hugging Face does not answer it directly) */
    if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) {
      lib.env.remoteHost = location.origin + "/api/hf/";
      lib.env.remotePathTemplate = "{model}/resolve/{revision}/";
    }
    return lib;
  }
  async function getPipe(kind, onStatus) {
    if (pipes[kind]) return pipes[kind];
    const T = await getLib();
    const files = {};
    let best = 0;
    pipes[kind] = T.pipeline(
      "automatic-speech-recognition",
      MODELS[kind] ? MODELS[kind][0] : kind,
      {
        progress_callback: (p) => {
          if (!onStatus) return;
          if (p.status === "progress" && p.file) {
            files[p.file] = p;
            const all = Object.values(files),
              loaded = all.reduce((a, f) => a + (f.loaded || 0), 0),
              total = all.reduce((a, f) => a + (f.total || 0), 0);
            best = Math.max(best, total ? loaded / total : 0);
            onStatus(
              "Downloading the speech model… " + Math.round(best * 100) + "%",
            );
          } else if (p.status === "ready") onStatus("Listening to your video…");
        },
      },
    ).catch(async (e) => {
      /* if starting threads is what failed, run on one thread rather than not at all */
      if (
        /worker|thread|SharedArrayBuffer/i.test(String(e && e.message)) &&
        lib.env.backends.onnx.wasm.numThreads !== 1
      ) {
        lib.env.backends.onnx.wasm.numThreads = 1;
        delete pipes[kind];
        return getPipe(kind, onStatus);
      }
      delete pipes[kind];
      throw new CaptionError(
        "Could not load the speech model (" +
          (e && e.message ? e.message : e) +
          "). Check your connection and try again.",
      );
    });
    return pipes[kind];
  }
  /** 16 kHz mono samples of a video or audio file's sound. */
  async function toMono16k(source) {
    if (source instanceof AudioBuffer) return resample(source);
    let buf;
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    try {
      buf = await ac.decodeAudioData(await source.arrayBuffer());
    } catch (e) {
      throw new CaptionError(
        "This video has no sound this browser can read, so there is nothing to caption.",
      );
    } finally {
      if (ac.close) ac.close();
    }
    return resample(buf);
  }
  async function resample(buf) {
    const off = new OfflineAudioContext(
        1,
        Math.max(1, Math.ceil(buf.duration * 16000)),
        16000,
      ),
      src = off.createBufferSource();
    src.buffer = buf;
    src.connect(off.destination);
    src.start();
    return (await off.startRendering()).getChannelData(0);
  }
  /** One word said over and over is the model getting stuck, not speech: keep it once. */
  const deLoop = (t) =>
    String(t || "").replace(/(^|\s)(\S+)(?:\s+\2){3,}(?=\s|$)/g, "$1$2");
  const noise = (t) => /^[\[(<*♪].*[\])>*♪]$/.test(t.trim()) || !t.trim();
  /** Whisper's phrases cut into caption lines of a few words, each with its share of the time. */
  function toLines(chunks, total) {
    const out = [];
    chunks.forEach((c, i) => {
      const text = String(c.text || "")
        .replace(/\s+/g, " ")
        .trim();
      if (noise(text)) return;
      const start = c.timestamp && c.timestamp[0] != null ? c.timestamp[0] : 0,
        next =
          chunks[i + 1] &&
          chunks[i + 1].timestamp &&
          chunks[i + 1].timestamp[0],
        end =
          c.timestamp && c.timestamp[1] != null
            ? c.timestamp[1]
            : next != null
              ? next
              : total;
      const ws = text.split(" "),
        n = Math.max(1, Math.ceil(ws.length / MAX_WORDS)),
        per = Math.ceil(ws.length / n),
        weight = ws.reduce((a, w) => a + w.length + 1, 0);
      let used = 0;
      for (let k = 0; k < n; k++) {
        const part = ws.slice(k * per, (k + 1) * per);
        if (!part.length) continue;
        const w0 = used,
          w1 = used + part.reduce((a, w) => a + w.length + 1, 0);
        used = w1;
        out.push({
          start: start + ((end - start) * w0) / weight,
          end: start + ((end - start) * w1) / weight,
          text: part.join(" "),
        });
      }
    });
    return out;
  }
  /** Caption lines built from single words that each carry their own time, so a line shows when its words are said.
   * A line ends at 5 words, at a full stop or comma, or at a pause. */
  const LINE_WORDS = 5;
  function wordLines(chunks, total) {
    const ws = chunks
      .map((c) => ({
        w: String(c.text || "")
          .replace(/\s+/g, " ")
          .trim(),
        a: c.timestamp && c.timestamp[0],
        b: c.timestamp && c.timestamp[1],
      }))
      .filter((x) => x.w && !noise(x.w) && x.a != null)
      .filter(
        (x, i, all) =>
          !(i >= 3 && [1, 2, 3].every((k) => all[i - k].w === x.w)), // one word said over and over is the model stuck
      );
    ws.forEach((x, i) => {
      const nx = ws[i + 1];
      if (x.b == null || x.b < x.a) x.b = nx ? nx.a : total;
      if (nx && x.b > nx.a) x.b = Math.max(x.a + 0.05, nx.a); // words never overlap
    });
    const out = [];
    let cur = [];
    const flush = () => {
      if (!cur.length) return;
      out.push({
        start: cur[0].a,
        end: cur[cur.length - 1].b,
        text: cur.map((x) => x.w).join(" "),
        words: cur.map((x) => ({ w: x.w, a: x.a, b: x.b })), // each word's own time: the edits land on it
      });
      cur = [];
    };
    ws.forEach((x, i) => {
      cur.push(x);
      const nx = ws[i + 1],
        gap = nx ? nx.a - x.b : 9;
      if (
        cur.length >= LINE_WORDS ||
        gap > 0.55 ||
        (cur.length >= 2 && /[.,;:!?।]$/.test(x.w))
      )
        flush();
    });
    flush();
    return out;
  }
  /** A line's words stay inside the line after its start and end were moved onto the sound, in order, never overlapping. */
  function fitWords(l) {
    if (!l.words || !l.words.length) return l;
    const n = l.words.length;
    let t = l.start;
    l.words = l.words.map((x, i) => {
      const room = l.end - 0.05 * (n - 1 - i); // leave each later word a sliver
      const a = Math.min(Math.max(x.a, t), room),
        b = Math.min(Math.max(x.b != null ? x.b : a + 0.2, a + 0.05), l.end);
      t = Math.min(b, room + 0.05);
      return { w: x.w, a: +a.toFixed(3), b: +b.toFixed(3) };
    });
    l.words[0].a = l.start; // the first word starts when the line starts
    return l;
  }
  /** The model's word times can be a second early or late next to a pause. Each line's start and end are moved onto the
   * real sound: a line starts when the voice starts and ends when it stops. audio is 16 kHz mono. */
  function snapLines(lines, audio) {
    const HOP = 320, // 20 ms
      n = Math.floor(audio.length / HOP);
    if (n < 10 || !lines.length) return lines;
    const env = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = i * HOP; j < (i + 1) * HOP; j += 4) s += audio[j] * audio[j];
      env[i] = Math.sqrt(s / (HOP / 4));
    }
    const sorted = Float32Array.from(env).sort(),
      loud = sorted[Math.floor(n * 0.9)],
      thr = Math.max(0.004, loud * 0.12);
    if (!(loud > 0.01)) return lines;
    const voiced = (i) => i >= 0 && i < n && env[i] > thr,
      at = (t) => Math.max(0, Math.min(n - 1, Math.round(t / 0.02)));
    const out = lines.map((l) => {
      let a = at(l.start),
        b = at(l.end);
      /* starts in silence: move to where the voice begins (within 2.5 s) */
      if (!voiced(a) && !voiced(a + 1) && !voiced(a + 2)) {
        for (let k = a; k < Math.min(n, a + 125, b); k++)
          if (voiced(k) && voiced(k + 1) && voiced(k + 2)) {
            a = k;
            break;
          }
      }
      /* ends in silence: move back to the last sound (within 2.5 s) */
      if (!voiced(b) && !voiced(b - 1) && !voiced(b - 2)) {
        for (let k = b; k > Math.max(a, b - 125); k--)
          if (voiced(k) && voiced(k - 1) && voiced(k - 2)) {
            b = k + 1;
            break;
          }
      }
      return Object.assign({}, l, {
        start: a * 0.02,
        end: Math.max(a * 0.02 + 0.2, b * 0.02),
      });
    });
    /* keep the lines in order without overlap */
    for (let i = 1; i < out.length; i++)
      if (out[i].start < out[i - 1].end) {
        const mid = (out[i].start + out[i - 1].end) / 2;
        out[i - 1].end = Math.max(out[i - 1].start + 0.1, mid);
        out[i].start = Math.max(out[i - 1].end, out[i].start);
      }
    out.forEach(fitWords);
    return out;
  }
  /** Timed caption lines for a video/audio file: [{ start, end, text }]. */
  async function transcribe(source, opt) {
    opt = opt || {};
    const status = opt.onStatus || (() => {});
    status("Reading the sound of your video…");
    const audio = await toMono16k(source);
    if (!audio.length || audio.every((x) => Math.abs(x) < 1e-4))
      throw new CaptionError(
        "This video is silent, so there is nothing to caption.",
      );
    const L = langOf(opt.lang),
      model = modelFor(L.id, opt.quality),
      english = /\.en$/.test(model);
    const asr = await getPipe(model, status);
    status("Listening to your video…");
    let res;
    const args = {
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: true,
    };
    try {
      args.no_repeat_ngram_size = 5; // stops the loop where the model repeats one word until the end
      args.return_timestamps = "word"; // each word has its own time, so captions follow the voice
      if (!english) {
        args.task = opt.out === "english" ? "translate" : "transcribe"; // an English-only model takes no task
        if (L.whisper) args.language = L.whisper;
      }
      try {
        res = await asr(audio, args);
        if (
          !res ||
          !(res.chunks || []).some((c) => c.timestamp && c.timestamp[0] != null)
        )
          throw new Error("no word times");
      } catch (e1) {
        /* a model without word times: fall back to a time for each phrase */
        args.return_timestamps = true;
        res = await asr(audio, args);
      }
    } catch (e) {
      throw new CaptionError(
        "The speech model could not read that audio (" +
          (e && e.message ? e.message : e) +
          ").",
      );
    }
    /* Hinglish, or "English letters" for any Indian language: the same words written the way people type them */
    const latin =
      !english &&
      opt.out !== "english" &&
      (L.latin || opt.out === "latin") &&
      window.Indic;
    const chunks = (res.chunks || []).map((k) =>
      latin ? Object.assign({}, k, { text: window.Indic.romanise(k.text) }) : k,
    );
    const byWord = args.return_timestamps === "word";
    const lines = byWord
      ? snapLines(
          wordLines(
            chunks.map((k) => Object.assign({}, k, { text: k.text })),
            audio.length / 16000,
          ),
          audio,
        )
      : toLines(
          chunks.map((k) => Object.assign({}, k, { text: deLoop(k.text) })),
          audio.length / 16000,
        );
    /* loudness of each line, ranked 0 to 1 against the others: used to pick bold or calm graphics */
    const rms = lines.map((l) => {
      const a = Math.floor(l.start * 16000),
        b = Math.min(audio.length, Math.ceil(l.end * 16000));
      let sum = 0,
        n = 0;
      for (let i = a; i < b; i += 8) {
        sum += audio[i] * audio[i];
        n++;
      }
      return n ? Math.sqrt(sum / n) : 0;
    });
    const sorted = [...rms].sort((x, y) => x - y);
    lines.forEach((l, i) => {
      l.energy =
        sorted.length > 1 ? sorted.indexOf(rms[i]) / (sorted.length - 1) : 0.5;
    });
    if (!lines.length)
      throw new CaptionError(
        "No speech was found in this video. If it is not English, choose the other language option.",
      );
    return lines;
  }
  /** Scene timings that make one scene per caption line and cover the whole video. */
  function timings(lines, total) {
    const n = lines.length,
      b = lines.map((l, i) => (i === 0 ? 0 : Math.max(0, l.start)));
    for (let i = 1; i < n; i++) b[i] = Math.max(b[i], b[i - 1] + 0.3);
    b.push(Math.max(total, b[n - 1] + 0.6));
    return lines.map((l, i) => {
      const dur = b[i + 1] - b[i];
      return {
        dur,
        from: Math.max(0, Math.min(l.start - b[i], dur - 0.3)),
        to: Math.max(0.3, Math.min(l.end - b[i], dur)),
      };
    });
  }
  window.Captions = {
    deLoop,
    MODELS,
    LANGS,
    langOf,
    modelFor,
    CaptionError,
    transcribe,
    toLines,
    wordLines,
    snapLines,
    fitWords,
    timings,
  };
})();
