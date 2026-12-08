/**
 * ============================================================================
 * 🧬 GIỌNG ĐĂNG — LÕI CHUYỂN MÀU GIỌNG THẬT OPENVOICE V2 ONNX TRÊN TRÌNH DUYỆT (v208)
 * (modules/giongdang/giongDangOpenVoiceOnnx.js)
 * ============================================================================
 * 100% Mã nguồn mở · Chạy trực tiếp trên Điện thoại & Máy tính (0 cần .bat · 0 API Key):
 *  - Tải 1 lần & lưu vĩnh viễn vào Cache Storage (`gd-openvoice-v2-onnx-v1`):
 *      1) `tone_extract.onnx` (Speaker Encoder -> vector 256 chiều từ tệp mẫu .wav thật)
 *      2) `tone_color.onnx`   (Tone Color Converter -> phủ màu giọng thật lên bất kỳ
 *                              ngôn ngữ nào: VI, EN, ZH-CN, ZH-TW, KO, JA ở 22,050 Hz!)
 *  - Nguồn OSS công khai (có tự động chuyển gương dự phòng):
 *      • https://huggingface.co/Hinotsuba/OpenVoice-ONNX-v2/resolve/main/
 *      • https://huggingface.co/Q-P1NG/openvoice-v2-onnx/resolve/main/
 *  - Bảo vệ RAM Mobile: tự kiểm tra `navigator.deviceMemory` (< 3GB tự nhường về Delta-EQ
 *    + Cepstral Formant đã vá, không bao giờ làm văng trình duyệt!).
 * ============================================================================
 */
(function initGiongDangOpenVoiceOnnx(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const CACHE_NAME = 'gd-openvoice-v2-onnx-v1';
  const ORT_ESM_URL = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/ort.min.mjs';
  const ORT_WASM_PATHS = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/';
  const MODEL_MIRRORS = Object.freeze([
    'https://huggingface.co/Hinotsuba/OpenVoice-ONNX-v2/resolve/main/',
    'https://huggingface.co/Q-P1NG/openvoice-v2-onnx/resolve/main/',
  ]);

  const SAMPLE_RATE = 22050;
  const N_FFT = 1024;
  const HOP_LENGTH = 256;
  const SPEC_BINS = N_FFT / 2 + 1; // 513

  let _ort = null;
  let _extractSession = null;
  let _convertSession = null;
  let _loadingPromise = null;
  let _lastError = '';
  const _embeddingCache = new Map(); // profileId -> Float32Array(256)
  const _hannWindow = (() => {
    const w = new Float32Array(N_FFT);
    for (let i = 0; i < N_FFT; i += 1) {
      w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N_FFT);
    }
    return w;
  })();

  function canRunNeuralVcOnDevice(opts = {}) {
    if (opts.force === true) return { ok: true, reason: 'forced' };
    const mem = Number(global.navigator?.deviceMemory || 0);
    if (mem > 0 && mem < 3) {
      return { ok: false, reason: 'LOW_RAM_DEVICE', deviceMemoryGb: mem };
    }
    if (typeof WebAssembly === 'undefined') {
      return { ok: false, reason: 'NO_WASM' };
    }
    return { ok: true, reason: 'ok', deviceMemoryGb: mem || 4 };
  }

  function fftRadix2(re, im) {
    const n = re.length;
    let j = 0;
    for (let i = 1; i < n; i += 1) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (-2 * Math.PI) / len;
      const wRe = Math.cos(ang);
      const wIm = Math.sin(ang);
      const half = len >> 1;
      for (let i = 0; i < n; i += len) {
        let curRe = 1;
        let curIm = 0;
        for (let k = 0; k < half; k += 1) {
          const uRe = re[i + k];
          const uIm = im[i + k];
          const vRe = re[i + k + half] * curRe - im[i + k + half] * curIm;
          const vIm = re[i + k + half] * curIm + im[i + k + half] * curRe;
          re[i + k] = uRe + vRe;
          im[i + k] = uIm + vIm;
          re[i + k + half] = uRe - vRe;
          im[i + k + half] = uIm - vIm;
          const nextRe = curRe * wRe - curIm * wIm;
          curIm = curRe * wIm + curIm * wRe;
          curRe = nextRe;
        }
      }
    }
  }

  function resampleLinearTo22k(samples, srcSr) {
    if (!samples || !samples.length) return new Float32Array(0);
    const sr = Number(srcSr) || SAMPLE_RATE;
    if (Math.abs(sr - SAMPLE_RATE) < 40) return samples;
    const dsp = NS.giongDangPureDsp;
    if (dsp?.resampleCubicCatmullRom && SAMPLE_RATE > sr) {
      return dsp.resampleCubicCatmullRom(samples, sr, SAMPLE_RATE);
    }
    const outLen = Math.max(1, Math.round((samples.length * SAMPLE_RATE) / sr));
    const out = new Float32Array(outLen);
    const ratio = (samples.length - 1) / Math.max(1, outLen - 1);
    for (let i = 0; i < outLen; i += 1) {
      const pos = i * ratio;
      const i0 = Math.floor(pos);
      const i1 = Math.min(samples.length - 1, i0 + 1);
      const f = pos - i0;
      out[i] = samples[i0] * (1 - f) + samples[i1] * f;
    }
    return out;
  }

  /**
   * Tính phổ biên độ STFT chuẩn OpenVoice v2 (n_fft=1024, hop=256, center=True reflect pad)
   * Trả về cả 2 chiều bố trí bộ nhớ:
   *  - framesFirst: Float32Array [frames * 513] -> input của `tone_extract.onnx` ([1, frames, 513])
   *  - binsFirst:   Float32Array [513 * frames] -> input của `tone_color.onnx`   ([1, 513, frames])
   */
  function computeStftMagnitude(samples22k) {
    const pad = N_FFT >> 1; // 512
    const srcLen = samples22k.length;
    const padded = new Float32Array(srcLen + pad * 2);
    for (let i = 0; i < pad; i += 1) {
      const idxL = Math.min(srcLen - 1, pad - i);
      const idxR = Math.max(0, srcLen - 2 - i);
      padded[i] = samples22k[idxL] || 0;
      padded[pad + srcLen + i] = samples22k[idxR] || 0;
    }
    padded.set(samples22k, pad);

    const frames = Math.max(1, Math.floor((padded.length - N_FFT) / HOP_LENGTH) + 1);
    const framesFirst = new Float32Array(frames * SPEC_BINS);
    const binsFirst = new Float32Array(SPEC_BINS * frames);
    const re = new Float32Array(N_FFT);
    const im = new Float32Array(N_FFT);

    for (let t = 0; t < frames; t += 1) {
      const offset = t * HOP_LENGTH;
      for (let i = 0; i < N_FFT; i += 1) {
        re[i] = (padded[offset + i] || 0) * _hannWindow[i];
        im[i] = 0;
      }
      fftRadix2(re, im);
      const rowBase = t * SPEC_BINS;
      for (let k = 0; k < SPEC_BINS; k += 1) {
        const mag = Math.sqrt(re[k] * re[k] + im[k] * im[k] + 1e-6);
        framesFirst[rowBase + k] = mag;
        binsFirst[k * frames + t] = mag;
      }
    }
    return { frames, framesFirst, binsFirst };
  }

  async function loadOrtRuntime() {
    if (_ort) return _ort;
    if (global.ort && typeof global.ort.InferenceSession?.create === 'function') {
      _ort = global.ort;
    } else {
      const mod = await import(ORT_ESM_URL);
      _ort = mod?.default?.InferenceSession ? mod.default : mod;
    }
    if (_ort?.env?.wasm) {
      _ort.env.wasm.numThreads = 1;
      _ort.env.wasm.simd = true;
      _ort.env.wasm.proxy = false;
      _ort.env.wasm.wasmPaths = ORT_WASM_PATHS;
    }
    return _ort;
  }

  async function fetchCachedModelArrayBuffer(fileName, onProgress = null) {
    let cache = null;
    try {
      if (global.caches?.open) cache = await global.caches.open(CACHE_NAME);
    } catch (_eC) {}

    for (let m = 0; m < MODEL_MIRRORS.length; m += 1) {
      const url = MODEL_MIRRORS[m] + fileName;
      try {
        if (cache) {
          const cached = await cache.match(url);
          if (cached && cached.ok) {
            return await cached.arrayBuffer();
          }
        }
        const resp = await fetch(url, { mode: 'cors', credentials: 'omit' });
        if (!resp.ok) continue;
        const total = Number(resp.headers.get('content-length') || 0);
        let buf;
        if (resp.body && typeof resp.body.getReader === 'function' && total > 0 && typeof onProgress === 'function') {
          const reader = resp.body.getReader();
          const chunks = [];
          let received = 0;
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              received += value.byteLength;
              const pct = Math.min(99, Math.round((received / total) * 100));
              onProgress({ fileName, pct, loaded: received, total });
            }
          }
          const merged = new Uint8Array(received);
          let off = 0;
          for (let i = 0; i < chunks.length; i += 1) {
            merged.set(chunks[i], off);
            off += chunks[i].byteLength;
          }
          buf = merged.buffer;
        } else {
          buf = await resp.arrayBuffer();
        }
        if (buf.byteLength < 65536) continue;
        if (cache) {
          try {
            await cache.put(url, new Response(buf.slice(0), { headers: { 'Content-Type': 'application/octet-stream' } }));
          } catch (_ePut) {}
        }
        return buf;
      } catch (_eFetch) {
        // Thử gương dự phòng kế tiếp
      }
    }
    throw new Error(`Không tải được tệp lõi màu giọng ${fileName}.`);
  }

  async function ensureSessionsReady(onProgress = null, opts = {}) {
    const cap = canRunNeuralVcOnDevice(opts);
    if (!cap.ok) throw new Error(cap.reason);
    if (_extractSession && _convertSession) {
      return { ort: _ort, extractSession: _extractSession, convertSession: _convertSession };
    }
    if (_loadingPromise) return _loadingPromise;

    _loadingPromise = (async () => {
      try {
        const ort = await loadOrtRuntime();
        const sessionOpts = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
        if (typeof onProgress === 'function') {
          onProgress({ pct: 5, label: '📥 Đang tải bộ học màu giọng thật (1/2) — chỉ tải 1 lần, lưu trên máy...' });
        }
        const extractBuf = await fetchCachedModelArrayBuffer('tone_extract.onnx', (p) => {
          if (typeof onProgress === 'function') {
            onProgress({ pct: Math.max(5, Math.round(p.pct * 0.25)), label: `📥 Đang tải bộ trích màu giọng thật (${p.pct}%)...` });
          }
        });
        _extractSession = await ort.InferenceSession.create(extractBuf, sessionOpts);

        if (typeof onProgress === 'function') {
          onProgress({ pct: 30, label: '📥 Đang tải bộ chuyển đổi màu giọng thật (2/2) — chỉ tải 1 lần...' });
        }
        const convertBuf = await fetchCachedModelArrayBuffer('tone_color.onnx', (p) => {
          if (typeof onProgress === 'function') {
            onProgress({ pct: 30 + Math.round(p.pct * 0.68), label: `📥 Đang tải bộ chuyển màu giọng thật (${p.pct}%)...` });
          }
        });
        _convertSession = await ort.InferenceSession.create(convertBuf, sessionOpts);
        _lastError = '';
        if (typeof onProgress === 'function') {
          onProgress({ pct: 100, label: '✅ Đã sẵn sàng lõi chuyển màu giọng thật trên thiết bị!' });
        }
        return { ort, extractSession: _extractSession, convertSession: _convertSession };
      } catch (err) {
        _lastError = String(err?.message || err);
        throw err;
      } finally {
        _loadingPromise = null;
      }
    })();

    return _loadingPromise;
  }

  async function extractToneEmbeddingFromPcm(samples, sampleRate, onProgress = null) {
    const { ort, extractSession } = await ensureSessionsReady(onProgress);
    const pcm22k = resampleLinearTo22k(samples, sampleRate);
    // Giới hạn 18 giây sạch nhất để trích embedding nhanh & nhẹ RAM trên Mobile
    const maxLen = SAMPLE_RATE * 18;
    const clipped = pcm22k.length > maxLen ? pcm22k.subarray(0, maxLen) : pcm22k;
    const { frames, framesFirst } = computeStftMagnitude(clipped);
    const inputName = extractSession.inputNames?.[0] || 'input';
    const tensor = new ort.Tensor('float32', framesFirst, [1, frames, SPEC_BINS]);
    const outMap = await extractSession.run({ [inputName]: tensor });
    const outName = extractSession.outputNames?.[0] || 'tone_embedding';
    const outTensor = outMap[outName] || Object.values(outMap)[0];
    const data = outTensor?.data;
    if (!data || data.length < 256) throw new Error('Vector màu giọng không hợp lệ.');
    return new Float32Array(data.subarray(0, 256));
  }

  function loadStoredEmbedding(profileId) {
    if (!profileId) return null;
    if (_embeddingCache.has(profileId)) return _embeddingCache.get(profileId);
    try {
      const raw = global.localStorage?.getItem(`gd_ov2_emb_${profileId}`);
      if (!raw) return null;
      const arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.length === 256) {
        const f32 = new Float32Array(arr);
        _embeddingCache.set(profileId, f32);
        return f32;
      }
    } catch (_e) {}
    return null;
  }

  function saveStoredEmbedding(profileId, emb) {
    if (!profileId || !emb || emb.length < 256) return;
    const f32 = emb instanceof Float32Array ? emb : new Float32Array(emb.slice(0, 256));
    _embeddingCache.set(profileId, f32);
    try {
      global.localStorage?.setItem(`gd_ov2_emb_${profileId}`, JSON.stringify(Array.from(f32, (v) => Number(v.toFixed(5)))));
    } catch (_e) {}
  }

  async function extractSpeakerEmbeddingFromClips(clips = [], opts = {}) {
    const profileId = String(opts.profileId || '');
    if (profileId && !opts.forceRecompute) {
      const cached = loadStoredEmbedding(profileId);
      if (cached) return { ok: true, embedding: cached, fromCache: true };
    }
    const validClips = (Array.isArray(clips) ? clips : []).filter((c) => c && (c.blob || c.audioBlob));
    if (!validClips.length) {
      return { ok: false, reason: 'Chưa có tệp thu âm mẫu (.wav) của người dùng để trích màu giọng.' };
    }
    const decodeFn = NS.giongDangBrowserTransfer?.decodeAudioBlobToMono;
    if (typeof decodeFn !== 'function') {
      return { ok: false, reason: 'Thiếu bộ giải mã âm thanh.' };
    }
    // Chọn tối đa 3 clip sạch nhất (tổng <= 16 giây) rồi ghép lại để trích vector đại diện sắc nét nhất
    const sorted = validClips.slice().sort((a, b) => Number(b.durationSec || 0) - Number(a.durationSec || 0)).slice(0, 3);
    const parts = [];
    let totalLen = 0;
    const capSamples = SAMPLE_RATE * 16;
    for (let i = 0; i < sorted.length && totalLen < capSamples; i += 1) {
      const blob = sorted[i].blob || sorted[i].audioBlob;
      const dec = await decodeFn(blob);
      if (dec?.samples?.length > 1000) {
        const s22 = resampleLinearTo22k(dec.samples, dec.sampleRate || SAMPLE_RATE);
        const take = Math.min(s22.length, capSamples - totalLen);
        parts.push(s22.subarray(0, take));
        totalLen += take;
      }
    }
    if (totalLen < 2000) return { ok: false, reason: 'Mẫu thu âm quá ngắn.' };
    const merged = new Float32Array(totalLen);
    let off = 0;
    for (let i = 0; i < parts.length; i += 1) {
      merged.set(parts[i], off);
      off += parts[i].length;
    }
    const emb = await extractToneEmbeddingFromPcm(merged, SAMPLE_RATE, opts.onProgress || null);
    if (profileId) saveStoredEmbedding(profileId, emb);
    return { ok: true, embedding: emb, fromCache: false };
  }

  /**
   * Chuyển đổi màu giọng thật OpenVoice v2 ONNX:
   * Giữ nguyên phát âm/ngữ điệu của 6 ngôn ngữ (VI/EN/ZH-CN/ZH-TW/KO/JA) từ nguồn TTS,
   * phủ đúng màu giọng 256 chiều của người dùng!
   */
  async function convertToneColor(sourceSamples, sourceSampleRate, targetEmbedding256, opts = {}) {
    if (!sourceSamples || sourceSamples.length < 512) {
      return { ok: false, reason: 'EMPTY_SOURCE' };
    }
    if (!targetEmbedding256 || targetEmbedding256.length < 256) {
      return { ok: false, reason: 'MISSING_TARGET_EMBEDDING' };
    }
    const { ort, convertSession } = await ensureSessionsReady(opts.onProgress || null, opts);
    const src22k = resampleLinearTo22k(sourceSamples, sourceSampleRate);
    const { frames, framesFirst, binsFirst } = computeStftMagnitude(src22k);

    // 1. Trích màu giọng nền nguồn (tái sử dụng nếu caller đã cache theo voiceId)
    let srcEmb = opts.sourceEmbedding256 || null;
    if (!srcEmb || srcEmb.length < 256) {
      srcEmb = await extractToneEmbeddingFromPcm(src22k, SAMPLE_RATE, null);
    }

    // 2. Ghép các tensor đầu vào khớp tên input thực tế của model ONNX
    const inputNames = convertSession.inputNames || [];
    const feeds = {};
    const tauVal = Number.isFinite(Number(opts.tau)) ? Number(opts.tau) : 0.35;

    for (let i = 0; i < inputNames.length; i += 1) {
      const name = inputNames[i];
      const lower = name.toLowerCase();
      if (lower.includes('len')) {
        feeds[name] = new ort.Tensor('int64', BigInt64Array.from([BigInt(frames)]), [1]);
      } else if (lower.includes('tau')) {
        feeds[name] = new ort.Tensor('float32', Float32Array.from([tauVal]), [1]);
      } else if (lower.includes('src') || lower.includes('source')) {
        feeds[name] = new ort.Tensor('float32', srcEmb instanceof Float32Array ? srcEmb : new Float32Array(srcEmb), [1, 256, 1]);
      } else if (lower.includes('tgt') || lower.includes('target')) {
        feeds[name] = new ort.Tensor('float32', targetEmbedding256 instanceof Float32Array ? targetEmbedding256 : new Float32Array(targetEmbedding256), [1, 256, 1]);
      } else {
        // Primary spectrogram tensor: [1, 513, frames]
        feeds[name] = new ort.Tensor('float32', binsFirst, [1, SPEC_BINS, frames]);
      }
    }

    const outMap = await convertSession.run(feeds);
    const outTensor = Object.values(outMap)[0];
    const wav = outTensor?.data;
    if (!wav || wav.length < 256) {
      return { ok: false, reason: 'EMPTY_CONVERTED_AUDIO' };
    }
    const outSamples = new Float32Array(wav.length);
    for (let i = 0; i < wav.length; i += 1) {
      const v = wav[i];
      outSamples[i] = Number.isFinite(v) ? Math.max(-0.99, Math.min(0.99, v)) : 0;
    }
    return {
      ok: true,
      samples: outSamples,
      sampleRate: SAMPLE_RATE,
      sourceEmbedding256: srcEmb,
      engine: 'openvoice_v2_onnx',
      isCloned: true,
    };
  }

  function getStatus() {
    return {
      ready: Boolean(_extractSession && _convertSession),
      cachedProfiles: _embeddingCache.size,
      lastError: _lastError,
      deviceCap: canRunNeuralVcOnDevice(),
      sampleRate: SAMPLE_RATE,
      mirrors: MODEL_MIRRORS,
    };
  }

  const api = Object.freeze({
    SAMPLE_RATE,
    N_FFT,
    HOP_LENGTH,
    SPEC_BINS,
    canRunNeuralVcOnDevice,
    computeStftMagnitude,
    ensureSessionsReady,
    extractToneEmbeddingFromPcm,
    extractSpeakerEmbeddingFromClips,
    loadStoredEmbedding,
    saveStoredEmbedding,
    convertToneColor,
    getStatus,
  });

  NS.giongDangOpenVoiceOnnx = api;
  global.NoirGiongDangOpenVoiceOnnx = api;
})(typeof window !== 'undefined' ? window : globalThis);
