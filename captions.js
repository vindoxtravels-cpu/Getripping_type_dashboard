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
    try {
      const args = {
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: true,
      };
      args.no_repeat_ngram_size = 5; // stops the loop where the model repeats one word until the end
      if (!english) {
        args.task = opt.out === "english" ? "translate" : "transcribe"; // an English-only model takes no task
        if (L.whisper) args.language = L.whisper;
      }
      res = await asr(audio, args);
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
    const lines = toLines(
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
    timings,
  };
})();
