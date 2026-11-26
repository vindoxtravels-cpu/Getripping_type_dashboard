/* Reads the EDITING STYLE of a reference video, measured on this device (nothing is uploaded): how fast it cuts, how much
 * it moves, where its captions sit, its colours and how its sound is edited. styleFrom() turns the measurements into the
 * settings the renderer already understands (pace, transition, camera, caption animation and place, sound cues, graphics).
 * It describes a style; it never copies the reference's pictures, words or audio.
 */
(() => {
  "use strict";
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const median = (a) => {
    if (!a.length) return 0;
    const s = [...a].sort((x, y) => x - y);
    return s[Math.floor(s.length / 2)];
  };

  /** Cut times from the change between neighbouring sampled frames. diffs[i] is the change from sample i-1 to i. */
  function cutsFrom(times, diffs) {
    const body = diffs.slice(1);
    if (body.length < 3) return [];
    const med = median(body),
      mad = median(body.map((d) => Math.abs(d - med))),
      thr = Math.max(22, med + 6 * Math.max(mad, 1));
    const cuts = [];
    for (let i = 1; i < diffs.length; i++) {
      if (diffs[i] >= thr && (!cuts.length || times[i] - cuts[cuts.length - 1] >= 0.4))
        cuts.push(times[i]);
    }
    return cuts;
  }
  /** How much the picture moves inside a shot (0 still .. 255), ignoring the cuts. */
  function motionFrom(times, diffs, cuts) {
    const set = new Set(cuts),
      v = [];
    for (let i = 1; i < diffs.length; i++) if (!set.has(times[i])) v.push(diffs[i]);
    if (!v.length) return 0;
    return v.reduce((a, b) => a + b, 0) / v.length;
  }

  /** A caption BOX: a wide, light bar with dark text in it, somewhere in the lower two thirds. lum(x,y) is the brightness of a
   * pixel (0..255) on a w x h frame. Returns the box's centre as a share of the height, or null. */
  function findCaptionBox(lum, w, h) {
    const rows = [];
    for (let y = 0; y < h; y++) {
      let white = 0;
      for (let x = 0; x < w; x++) if (lum(x, y) > 232) white++;
      rows.push(white / w);
    }
    let y = Math.floor(h * 0.45);
    const end = Math.floor(h * 0.95);
    while (y < end) {
      if (rows[y] >= 0.55) {
        let z = y;
        while (z < h && rows[z] >= 0.55) z++;
        const len = z - y,
          above = rows[Math.max(0, y - 2)],
          below = rows[Math.min(h - 1, z + 1)];
        /* a bar, not a whole light background: 4 to 14% of the height, with something other than white above and below */
        if (len >= h * 0.04 && len <= h * 0.14 && above < 0.55 && below < 0.55) {
          let dark = 0,
            n = 0;
          for (let r = y; r < z; r++)
            for (let x = 0; x < w; x++) {
              n++;
              if (lum(x, r) < 110) dark++;
            }
          if (dark / n > 0.012) return (y + z) / 2 / h;
        }
        y = z;
      } else y++;
    }
    return null;
  }
  /** How the sound is edited. audio: mono Float32Array. */
  function audioStyle(audio, sr) {
    const hop = Math.floor(sr * 0.05),
      n = Math.floor(audio.length / hop);
    if (n < 20) return null;
    const env = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = i * hop; j < (i + 1) * hop; j += 3) s += audio[j] * audio[j];
      env[i] = Math.sqrt(s / (hop / 3));
    }
    const sorted = Float32Array.from(env).sort(),
      p10 = sorted[Math.floor(n * 0.1)],
      p90 = sorted[Math.floor(n * 0.9)];
    if (!(p90 > 0.003)) return { silent: true };
    const thr = Math.max(0.004, p90 * 0.15);
    let speech = 0,
      run = 0,
      pauses = 0;
    for (let i = 0; i < n; i++) {
      if (env[i] > thr) {
        speech++;
        if (run * 0.05 >= 0.35) pauses++;
        run = 0;
      } else run++;
    }
    /* sudden loud starts: hits, whooshes, impacts */
    let impacts = 0,
      lastAt = -9;
    for (let i = 6; i < n; i++) {
      let prev = 0;
      for (let k = i - 6; k < i - 1; k++) prev += env[k];
      prev /= 5;
      if (env[i] > p90 * 0.8 && env[i] > prev * 3.5 && i * 0.05 - lastAt >= 0.4) {
        impacts++;
        lastAt = i * 0.05;
      }
    }
    const mins = (n * 0.05) / 60;
    return {
      speech: speech / n, // share of the time something is audible
      pauses: Math.round(pauses / Math.max(0.2, mins)), // quiet gaps (0.35 s or more) per minute
      impactsPerMin: Math.round((impacts / Math.max(0.2, mins)) * 10) / 10,
      bed: p10 / p90 > 0.22, // something keeps playing between the words: music or ambience
      loud: Math.round(p90 * 1000) / 1000,
    };
  }

  const hex = (r, g, b) =>
    "#" + [r, g, b].map((x) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, "0")).join("");
  const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

  /** Turn measurements into renderer settings. m: { duration, cuts[], motion, palette[], bright, captionBand, audio } */
  function styleFrom(m, themes) {
    const dur = Math.max(1, m.duration || 1),
      shots = (m.cuts || []).length + 1,
      shotLen = dur / shots,
      cutsPerMin = Math.round(((shots - 1) / dur) * 600) / 10;
    /* things moving inside a shot (cards, counters, text) count as pace too, not only cuts */
    const act = m.activity || 0,
      rate = cutsPerMin + 30 * Math.max(0, act - 0.3);
    const pace = shotLen < 1.8 || rate >= 30 ? "Punchy" : shotLen < 4 || rate >= 14 ? "Balanced" : "Calm";
    const transition =
      shotLen < 1.2 ? "whip" : shotLen < 2.5 ? "zoom" : shotLen < 5 || act > 0.5 ? "slide" : "morph";
    const motion = m.motion || 0,
      camera =
        shotLen < 1.5
          ? "punch"
          : motion >= 12
            ? "handheld"
            : motion >= 4
              ? "push"
              : "breathe";
    const caption = pace === "Punchy" ? "pop" : pace === "Balanced" ? "spring" : "rise";
    const pos = m.captionBand || null;
    const a = m.audio && !m.audio.silent ? m.audio : null;
    const sfx = !!(shotLen < 3 || (a && a.impactsPerMin >= 5));
    const out = {
      shots,
      shotLen: Math.round(shotLen * 10) / 10,
      cutsPerMin,
      pace,
      transition,
      camera,
      caption,
      captionPos: pos, // top | center | bottom | null (no burnt-in captions found)
      captionBox: !!m.captionBox,
      captionY: m.captionY == null ? null : m.captionY,
      activity: act,
      alternate: (m.bgSwitches || 0) >= 2,
      sfx,
      gfxsfx: sfx ? 1 : 0,
      graphic: shotLen < 3 ? "scene" : "auto",
      musicBed: a ? a.bed : null,
      pausesPerMin: a ? a.pauses : null,
      palette: m.palette || [],
      bright: m.bright == null ? null : Math.round(m.bright),
      theme: null,
    };
    if (themes && out.palette.length) {
      const want = rgbOf(out.palette[0]);
      let best = null;
      themes.forEach((t) => {
        if (!/^#[0-9a-f]{6}$/i.test(t.bg || "")) return;
        const c = rgbOf(t.bg),
          d = Math.hypot(c[0] - want[0], c[1] - want[1], c[2] - want[2]);
        if (!best || d < best.d) best = { d, name: t.name };
      });
      if (best) out.theme = best.name;
    }
    out.notes = [
      `Cuts every ${out.shotLen} s (${cutsPerMin} a minute): ${pace.toLowerCase()} pace, ${transition} transitions.`,
      motion >= 12
        ? "Lots of movement inside the shots: handheld feel."
        : motion >= 4
          ? "Steady push-ins inside the shots."
          : "Calm, slow-moving shots.",
      act > 0.5 ? "Something is always moving inside the scenes: cards, counters and text animate in place." : null,
      m.bgSwitches >= 2 ? `Scenes take turns between light and dark backgrounds (${m.bgSwitches} changes).` : null,
      pos
        ? `Captions sit ${m.captionBox ? "in a light box" : ""} ${pos === "center" ? "in the middle" : "at the " + pos}${m.captionY ? " (about " + Math.round(m.captionY * 100) + "% down)" : ""}.`.replace("  ", " ")
        : "No burnt-in captions found.",
      a
        ? `Sound: ${a.bed ? "music or ambience under the voice" : "voice with little underneath"}, ${a.impactsPerMin} hits a minute, ${a.pauses} pauses a minute.`
        : "Sound was not read.",
    ].filter(Boolean);
    return out;
  }

  const seek = (v, t) =>
    new Promise((res, rej) => {
      const done = () => {
        clearTimeout(timer);
        v.removeEventListener("seeked", done);
        res();
      };
      const timer = setTimeout(() => {
        v.removeEventListener("seeked", done);
        rej(new Error("The video stopped responding while reading it."));
      }, 8000);
      v.addEventListener("seeked", done);
      v.currentTime = t;
    });

  /** Measure a video file. onProgress(0..1). */
  async function analyze(file, onProgress) {
    const url = URL.createObjectURL(file),
      v = document.createElement("video");
    v.muted = true;
    v.preload = "auto";
    v.playsInline = true;
    v.src = url;
    try {
      await new Promise((res, rej) => {
        v.onloadedmetadata = res;
        v.onerror = () => rej(new Error("This browser can’t read that video. Try an MP4 (H.264) or WebM file."));
      });
      if (v.duration === Infinity) {
        await seek(v, 1e7).catch(() => {});
        await seek(v, 0).catch(() => {});
      }
      const dur = v.duration;
      if (!isFinite(dur) || dur <= 0) throw new Error("Could not read the length of that video.");
      const lim = Math.min(dur, 120),
        step = Math.max(0.25, lim / 240),
        W0 = 40,
        H0 = Math.max(16, Math.round((40 * (v.videoHeight || 1280)) / (v.videoWidth || 720))),
        BW = 120,
        BH = Math.max(60, Math.round((120 * (v.videoHeight || 1280)) / (v.videoWidth || 720)));
      const c0 = document.createElement("canvas"),
        c1 = document.createElement("canvas");
      c0.width = W0;
      c0.height = H0;
      c1.width = BW;
      c1.height = BH;
      const x0 = c0.getContext("2d", { willReadFrequently: true }),
        x1 = c1.getContext("2d", { willReadFrequently: true });
      const times = [],
        diffs = [],
        hist = new Map(),
        band = { top: 0, center: 0, bottom: 0 },
        boxes = [],
        strip = [];
      let prev = null,
        bright = 0,
        frames = 0,
        bandFrames = 0;
      for (let t = 0; t < lim - 0.05; t += step) {
        await seek(v, t);
        x0.drawImage(v, 0, 0, W0, H0);
        const px = x0.getImageData(0, 0, W0, H0).data;
        let d = 0,
          lum = 0;
        for (let k = 0; k < px.length; k += 4) {
          if (prev) d += Math.abs(px[k] - prev[k]) + Math.abs(px[k + 1] - prev[k + 1]) + Math.abs(px[k + 2] - prev[k + 2]);
          lum += 0.3 * px[k] + 0.59 * px[k + 1] + 0.11 * px[k + 2];
          const q = ((px[k] >> 5) << 6) | ((px[k + 1] >> 5) << 3) | (px[k + 2] >> 5),
            sat = Math.max(px[k], px[k + 1], px[k + 2]) - Math.min(px[k], px[k + 1], px[k + 2]);
          hist.set(q, (hist.get(q) || 0) + 1 + sat / 64);
        }
        const npx = px.length / 4;
        /* the brightness of the top strip tells light scenes from dark ones */
        let sl = 0,
          sn = 0;
        for (let y = 0; y < Math.max(1, Math.floor(H0 * 0.12)); y++)
          for (let x = 0; x < W0; x++) {
            const k = (y * W0 + x) * 4;
            sl += 0.3 * px[k] + 0.59 * px[k + 1] + 0.11 * px[k + 2];
            sn++;
          }
        strip.push(sl / sn);
        times.push(t);
        diffs.push(prev ? d / npx / 3 : 0);
        bright += lum / npx;
        frames++;
        prev = px;
        /* captions: bright text next to darker pixels, counted in three bands, on every 3rd sample */
        if (frames % 3 === 1) {
          x1.drawImage(v, 0, 0, BW, BH);
          const b = x1.getImageData(0, 0, BW, BH).data,
            L = (x, y) => {
              const i = (y * BW + x) * 4;
              return 0.3 * b[i] + 0.59 * b[i + 1] + 0.11 * b[i + 2];
            };
          boxes.push(findCaptionBox(L, BW, BH));
          const bands = { top: [0.08, 0.28], center: [0.38, 0.62], bottom: [0.62, 0.9] };
          for (const [name, [a, z]] of Object.entries(bands)) {
            let hits = 0,
              total = 0;
            for (let y = Math.floor(BH * a); y < Math.floor(BH * z); y++)
              for (let x = 3; x < BW - 3; x++) {
                total++;
                const l = L(x, y);
                if (l > 225 && (L(x - 3, y) < 150 || L(x + 3, y) < 150)) hits++;
              }
            band[name] += hits / total;
          }
          bandFrames++;
        }
        if (onProgress) onProgress((t / lim) * 0.8);
      }
      const cuts = cutsFrom(times, diffs),
        motion = motionFrom(times, diffs, cuts);
      /* palette: the most common distinct colours */
      const top = [...hist.entries()].sort((p, q) => q[1] - p[1]),
        palette = [];
      for (const [q] of top) {
        const c = hex(((q >> 6) & 7) * 36 + 18, ((q >> 3) & 7) * 36 + 18, (q & 7) * 36 + 18),
          rgb = rgbOf(c);
        if (palette.every((p) => Math.hypot(...rgbOf(p).map((x, i) => x - rgb[i])) > 70)) palette.push(c);
        if (palette.length >= 4) break;
      }
      /* the band with clearly the most text-like edges */
      const scores = Object.entries(band).map(([k, s]) => [k, s / Math.max(1, bandFrames)]),
        best = scores.sort((p, q) => q[1] - p[1])[0],
        second = scores[1][1];
      let captionBand = best && best[1] > 0.004 && best[1] > second * 1.6 ? best[0] : null;
      /* a caption box (light bar, dark text) wins when it is there in a good share of the frames */
      const found = boxes.filter((b) => b != null),
        captionBox = found.length >= Math.max(3, boxes.length * 0.2),
        captionY = captionBox ? Math.round(median(found) * 100) / 100 : null;
      if (captionBox) captionBand = captionY < 0.33 ? "top" : captionY < 0.62 ? "center" : "bottom";
      /* how much is always moving (cards, text, counters), even without a cut */
      const activity = diffs.length > 1 ? diffs.slice(1).filter((d) => d > 5).length / (diffs.length - 1) : 0;
      /* light and dark scenes taking turns */
      let side = null,
        bgSwitches = 0;
      for (const s of strip) {
        const now = s > 150 ? "light" : s < 110 ? "dark" : side;
        if (side && now && now !== side) bgSwitches++;
        side = now || side;
      }
      /* the sound (skipped for very big files) */
      let audio = null;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC && file.size < 160 * 1024 * 1024) {
        const ac = new AC();
        try {
          const buf = await ac.decodeAudioData(await file.arrayBuffer());
          audio = audioStyle(buf.getChannelData(0), buf.sampleRate);
        } catch (e) {
          audio = null;
        } finally {
          if (ac.close) ac.close();
        }
      }
      if (onProgress) onProgress(1);
      return {
        duration: Math.round(dur * 10) / 10,
        cuts: cuts.map((c) => Math.round(c * 10) / 10),
        motion: Math.round(motion * 10) / 10,
        palette,
        bright: frames ? bright / frames : null,
        captionBand,
        captionBox,
        captionY,
        activity: Math.round(activity * 100) / 100,
        bgSwitches,
        audio,
        looked: Math.round(lim),
      };
    } finally {
      URL.revokeObjectURL(url);
      v.removeAttribute("src");
      v.load();
    }
  }
  window.RefStyle = { analyze, styleFrom, cutsFrom, motionFrom, audioStyle, findCaptionBox };
})();
