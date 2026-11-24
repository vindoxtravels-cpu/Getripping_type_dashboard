/* Compress big videos in the browser, with the computer's own video encoder (WebCodecs), so a 1, 2 or 3 GB file does not
 * have to be uploaded anywhere and is not loaded into memory: it is read in pieces, re-encoded at a bitrate chosen for the
 * picture size, and written out piece by piece (straight to a file you choose, in Chrome and Edge). The sound is copied
 * untouched. Reads MP4 and MOV (H.264 or H.265 pictures, AAC sound). mp4box.js reads the file and mp4-muxer writes the
 * result; both load from jsDelivr when first needed.
 */
(() => {
  "use strict";
  const LIBS = [
    [
      "MP4Box",
      "https://cdn.jsdelivr.net/npm/mp4box@0.5.2/dist/mp4box.all.min.js",
    ],
    [
      "Mp4Muxer",
      "https://cdn.jsdelivr.net/npm/mp4-muxer@5.1.3/build/mp4-muxer.min.js",
    ],
  ];
  /* the bitrate for a 1080p, 30 frames a second picture at each quality */
  const PRESETS = {
    smaller: {
      name: "Smaller file",
      mbps: 3.4,
      note: "About a third of the size. Fine for sharing.",
    },
    balanced: {
      name: "Balanced",
      mbps: 5.6,
      note: "Looks the same to most eyes at a much smaller size.",
    },
    best: {
      name: "Best quality",
      mbps: 8.7,
      note: "Very close to the original. Larger file.",
    },
  };
  const SIZES = { original: 0, 1080: 1920, 720: 1280 };
  class CompressError extends Error {
    constructor(m, info) {
      super(m);
      this.name = "CompressError";
      Object.assign(this, info || {});
    }
  }
  const loading = {};
  function loadScript(name, url) {
    if (window[name]) return Promise.resolve();
    if (loading[name]) return loading[name];
    return (loading[name] = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = url;
      s.onload = () =>
        window[name]
          ? res()
          : rej(new CompressError("A video library did not start."));
      s.onerror = () => {
        delete loading[name];
        rej(
          new CompressError(
            "Could not load a video library. Check your connection and try again.",
          ),
        );
      };
      document.head.appendChild(s);
    }));
  }
  const libs = () => Promise.all(LIBS.map(([n, u]) => loadScript(n, u)));
  const supported = () =>
    typeof VideoDecoder === "function" &&
    typeof VideoEncoder === "function" &&
    typeof EncodedVideoChunk === "function";
  /** Wait until the decoder or the encoder has worked through some of its queue. Timers are slowed down when the tab is
   * in the background, so this listens for the codecs' own "dequeue" events and only falls back to a timer. */
  const queued = (dec, enc, limit) =>
    dec.decodeQueueSize > limit || enc.encodeQueueSize > limit;
  const room = (dec, enc) =>
    new Promise((res) => {
      let done = false;
      const fin = () => {
        if (done) return;
        done = true;
        dec.removeEventListener("dequeue", fin);
        enc.removeEventListener("dequeue", fin);
        res();
      };
      dec.addEventListener("dequeue", fin);
      enc.addEventListener("dequeue", fin);
      setTimeout(fin, 200);
    });
  const even = (n) => Math.max(2, Math.round(n / 2) * 2);

  /** Reads the file's header (not the whole file) and describes it. Returns { file, mp4, info, video, audio }. */
  async function open(file) {
    await libs();
    const mp4 = MP4Box.createFile();
    let ready = null,
      err = null;
    mp4.onReady = (i) => (ready = i);
    mp4.onError = (e) => (err = e);
    /* the header is usually at the start; when it is at the end, mp4box says where to read next */
    let pos = 0,
      guard = 0;
    const CH = 4 << 20;
    while (!ready && !err && pos < file.size && guard++ < 4000) {
      const buf = await file
        .slice(pos, Math.min(file.size, pos + CH))
        .arrayBuffer();
      buf.fileStart = pos;
      const next = mp4.appendBuffer(buf);
      pos =
        typeof next === "number" && next > pos ? next : pos + buf.byteLength;
    }
    if (err || !ready)
      throw new CompressError(
        "This file is not an MP4 or MOV video this browser can read. Convert it to MP4 first (HandBrake, or ffmpeg).",
      );
    const v = ready.videoTracks[0],
      a = ready.audioTracks[0];
    if (!v) throw new CompressError("There is no picture in this file.");
    const trak = mp4.getTrackById(v.id),
      m = (trak.tkhd && trak.tkhd.matrix) || [],
      rotation =
        m[0] === 0 && m[1] > 0
          ? 90
          : m[0] < 0
            ? 180
            : m[0] === 0 && m[1] < 0
              ? 270
              : 0;
    const dur = ready.duration / ready.timescale,
      w = v.video.width,
      h = v.video.height,
      fps = v.nb_samples / (v.duration / v.timescale) || 30,
      audioBits = a ? a.bitrate || 128000 : 0;
    const info = {
      name: file.name,
      size: file.size,
      duration: dur,
      width: w,
      height: h,
      rotation,
      fps: Math.max(1, Math.min(120, fps)),
      codec: v.codec,
      frames: v.nb_samples,
      bitrate: Math.max(0, (file.size * 8) / dur - audioBits),
      audio: a
        ? {
            codec: a.codec,
            sampleRate: a.audio.sample_rate,
            channels: a.audio.channel_count,
            aac: /^mp4a\.40/.test(a.codec),
          }
        : null,
    };
    return { file, mp4, info, video: v, audio: a };
  }
  /** What a preset and a size would give: the picture size, the bitrate and the file size to expect. */
  function planFor(info, presetId, sizeId) {
    const p = PRESETS[presetId] || PRESETS.balanced,
      cap = SIZES[sizeId] || 0,
      long = Math.max(info.width, info.height),
      k = cap && long > cap ? cap / long : 1,
      width = even(info.width * k),
      height = even(info.height * k);
    /* the bitrate a 1080p, 30 frames a second picture needs, scaled to this picture: bigger pictures need less for each pixel */
    let bitrate =
      p.mbps *
      1e6 *
      Math.pow((width * height) / 2073600, 0.75) *
      Math.pow(info.fps / 30, 0.6);
    /* never ask for more than the original had: that would only make the file bigger */
    if (info.bitrate) bitrate = Math.min(bitrate, info.bitrate * 0.9);
    bitrate = Math.max(250000, Math.round(bitrate));
    const audio = info.audio && info.audio.aac ? 128000 : 0;
    const bytes = Math.round(((bitrate + audio) * info.duration) / 8);
    return {
      preset: presetId,
      width,
      height,
      bitrate,
      bytes,
      scale: k !== 1,
      saved: Math.max(0, 1 - bytes / info.size),
    };
  }
  const avcDescription = (mp4, track) => {
    const trak = mp4.getTrackById(track.id);
    for (const e of trak.mdia.minf.stbl.stsd.entries) {
      const box = e.avcC || e.hvcC;
      if (box) {
        const s = new DataStream(undefined, 0, DataStream.BIG_ENDIAN);
        box.write(s);
        return new Uint8Array(s.buffer, 8);
      }
    }
    return undefined;
  };
  const aacConfig = (mp4, track) => {
    try {
      const e = mp4.getTrackById(track.id).mdia.minf.stbl.stsd.entries[0];
      return new Uint8Array(e.esds.esd.descs[0].descs[0].data);
    } catch (x) {
      return undefined;
    }
  };

  /** Encode the file. opt: { handle (a file the user picked to save to), onProgress(0..1, info), signal }.
   * Resolves { blob } (kept in memory) or { saved: true, bytes } (written to the chosen file). */
  async function run(opened, plan, opt) {
    opt = opt || {};
    if (!supported())
      throw new CompressError(
        "This browser cannot compress video. Use Chrome, Edge or a recent Safari.",
      );
    const { mp4, info, video, audio } = opened,
      file = opened.file,
      t0 = performance.now();
    /* the encoder: H.264 High profile, with a level high enough for the picture size */
    const level =
      Math.max(plan.width, plan.height) > 2560
        ? "50"
        : Math.max(plan.width, plan.height) > 1920
          ? "34"
          : "2a";
    const encCfg = (accel) => ({
      codec: "avc1.6400" + level,
      width: plan.width,
      height: plan.height,
      bitrate: plan.bitrate,
      framerate: Math.round(info.fps),
      hardwareAcceleration: accel,
      latencyMode: "quality",
      bitrateMode: "variable",
      avc: { format: "avc" },
    });
    let cfg = null;
    for (const accel of ["prefer-hardware", "no-preference"]) {
      const c = encCfg(accel),
        r = await VideoEncoder.isConfigSupported(c).catch(() => null);
      if (r && r.supported) {
        cfg = c;
        break;
      }
    }
    if (!cfg)
      throw new CompressError(
        "This browser's video encoder cannot make a " +
          plan.width +
          "×" +
          plan.height +
          " H.264 file.",
      );
    const decCfg = {
      codec: video.codec,
      codedWidth: video.video.width,
      codedHeight: video.video.height,
      description: avcDescription(mp4, video),
    };
    const ds = await VideoDecoder.isConfigSupported(decCfg).catch(() => null);
    if (!ds || !ds.supported)
      throw new CompressError(
        "This browser cannot read this video's picture format (" +
          video.codec +
          "). H.264 and, on some computers, H.265 work.",
      );
    /* where the result goes */
    let writable = null,
      target;
    if (opt.handle) {
      writable = await opt.handle.createWritable();
      target = new Mp4Muxer.StreamTarget({
        onData: (data, position) =>
          writable.write({ type: "write", data, position }),
        chunked: true,
        chunkSize: 1 << 24,
      });
    } else {
      if (plan.bytes > 1.6e9)
        throw new CompressError(
          "The result would be about " +
            (plan.bytes / 1e9).toFixed(1) +
            " GB, too big to hold in memory. Use Chrome or Edge, which can save it straight to a file.",
        );
      target = new Mp4Muxer.ArrayBufferTarget();
    }
    const keepAudio = !!(audio && info.audio && info.audio.aac);
    const muxer = new Mp4Muxer.Muxer({
      target,
      video: {
        codec: "avc",
        width: plan.width,
        height: plan.height,
        frameRate: Math.round(info.fps),
        rotation: info.rotation,
      },
      audio: keepAudio
        ? {
            codec: "aac",
            numberOfChannels: info.audio.channels,
            sampleRate: info.audio.sampleRate,
          }
        : undefined,
      fastStart: opt.handle ? false : "in-memory",
      firstTimestampBehavior: "offset",
    });
    let failed = null,
      encoded = 0,
      aborted = false;
    const encoder = new VideoEncoder({
      output: (chunk, meta) => {
        try {
          muxer.addVideoChunk(chunk, meta);
        } catch (e) {
          failed = failed || e;
        }
      },
      error: (e) => (failed = e),
    });
    encoder.configure(cfg);
    const scaler = plan.scale
        ? new OffscreenCanvas(plan.width, plan.height)
        : null,
      sctx = scaler ? scaler.getContext("2d") : null,
      keyEvery = Math.max(1, Math.round(info.fps * 2));
    let n = 0;
    const decoder = new VideoDecoder({
      output: (frame) => {
        try {
          let f = frame;
          if (scaler) {
            sctx.drawImage(frame, 0, 0, plan.width, plan.height);
            f = new VideoFrame(scaler, {
              timestamp: frame.timestamp,
              duration: frame.duration || undefined,
            });
            frame.close();
          }
          encoder.encode(f, { keyFrame: n++ % keyEvery === 0 });
          f.close();
          encoded++;
        } catch (e) {
          failed = e;
        }
      },
      error: (e) => (failed = e),
    });
    decoder.configure(decCfg);
    /* the file is read in pieces; mp4box hands back the pictures and the sound as they arrive */
    const queue = [];
    mp4.onSamples = (id, user, samples) =>
      samples.forEach((s) => queue.push([id, s]));
    mp4.setExtractionOptions(video.id, null, { nbSamples: 60 });
    if (keepAudio) mp4.setExtractionOptions(audio.id, null, { nbSamples: 200 });
    let pos = 0;
    const sk = mp4.seek(0, true); // seek first, then start: starting first would hand over the first pictures twice
    if (sk && typeof sk.offset === "number") pos = sk.offset;
    mp4.start();
    const aacDesc = keepAudio ? aacConfig(mp4, audio) : undefined;
    let firstAudio = true;
    const drain = async () => {
      while (queue.length) {
        if (failed) throw failed;
        if (opt.signal && opt.signal.aborted) {
          aborted = true;
          return;
        }
        while (queued(decoder, encoder, 24)) await room(decoder, encoder);
        const [id, s] = queue.shift(),
          ts = (s.cts * 1e6) / s.timescale,
          du = (s.duration * 1e6) / s.timescale;
        if (id === video.id) {
          decoder.decode(
            new EncodedVideoChunk({
              type: s.is_sync ? "key" : "delta",
              timestamp: ts,
              duration: du,
              data: s.data,
            }),
          );
          if (s.number % 40 === 0) {
            mp4.releaseUsedSamples(id, s.number);
            if (opt.onProgress)
              opt.onProgress(
                Math.min(0.99, encoded / Math.max(1, info.frames)),
                {
                  fps: encoded / Math.max(0.1, (performance.now() - t0) / 1000),
                  done: encoded,
                  of: info.frames,
                },
              );
          }
        } else {
          const meta = firstAudio
            ? {
                decoderConfig: {
                  codec: "mp4a.40.2",
                  numberOfChannels: info.audio.channels,
                  sampleRate: info.audio.sampleRate,
                  description: aacDesc,
                },
              }
            : undefined;
          firstAudio = false;
          muxer.addAudioChunkRaw(
            s.data,
            s.is_sync ? "key" : "delta",
            ts,
            du,
            meta,
          );
          if (s.number % 200 === 0) mp4.releaseUsedSamples(id, s.number);
        }
      }
    };
    try {
      const CH = 8 << 20;
      while (pos < file.size && !aborted) {
        const buf = await file
          .slice(pos, Math.min(file.size, pos + CH))
          .arrayBuffer();
        buf.fileStart = pos;
        mp4.appendBuffer(buf); // its answer is where the next box starts, which skips the picture data: read in order instead
        pos += buf.byteLength;
        await drain();
      }
      mp4.flush();
      await drain();
      if (!aborted) {
        await decoder.flush();
        await encoder.flush();
        if (failed) throw failed;
        muxer.finalize();
      }
    } catch (e) {
      aborted = true;
      try {
        decoder.close();
      } catch (x) {
        /* closed */
      }
      try {
        encoder.close();
      } catch (x) {
        /* closed */
      }
      if (writable) await writable.abort().catch(() => {});
      throw e instanceof CompressError
        ? e
        : new CompressError(
            "Compressing stopped: " + (e && e.message ? e.message : e),
          );
    }
    try {
      decoder.close();
      encoder.close();
    } catch (x) {
      /* closed */
    }
    if (aborted) {
      if (writable) await writable.abort().catch(() => {});
      throw new CompressError("Cancelled.", { cancelled: true });
    }
    if (opt.onProgress)
      opt.onProgress(1, {
        fps: encoded / Math.max(0.1, (performance.now() - t0) / 1000),
        done: encoded,
        of: info.frames,
      });
    const secs = (performance.now() - t0) / 1000;
    if (writable) {
      await writable.close();
      return { saved: true, frames: encoded, seconds: secs };
    }
    return {
      blob: new Blob([target.buffer], { type: "video/mp4" }),
      bytes: target.buffer.byteLength,
      frames: encoded,
      seconds: secs,
    };
  }
  const API = { PRESETS, SIZES, supported, open, planFor, run, CompressError };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else window.Compress = API;
})();
