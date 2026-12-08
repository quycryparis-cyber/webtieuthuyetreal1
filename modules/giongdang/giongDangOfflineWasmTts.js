/**
 * ============================================================================
 * 🧩 GIỌNG ĐĂNG — LÕI OSS NEURAL TTS TIẾNG VIỆT OFFLINE TRÊN TRÌNH DUYỆT (v192)
 * (modules/giongdang/giongDangOfflineWasmTts.js)
 * ============================================================================
 * 100% Mã nguồn mở · 0 API Key · 0 cần .BAT · Đọc bài dài vô hạn trên Web & Mobile!
 * Kiến trúc 2 tầng WASM/ONNX (tải 1 lần lưu bền vào OPFS / Cache trình duyệt):
 *   - Tầng A: Piper VITS WebAssembly (`@diffusionstudio/vits-web@1.0.3`,
 *             mô hình Tiếng Việt `vi_VN-vais1000-medium`, chuẩn 6 thanh điệu).
 *   - Tầng B: Transformers.js ONNX (`@huggingface/transformers@3`,
 *             Meta `Xenova/mms-tts-vie` q8 ~38MB, thuần WASM dự phòng).
 * Sau khi sinh sóng giọng Tiếng Việt sạch 100% Offline, đưa thẳng qua bộ
 * `giongDangBrowserVoiceTransfer` (TD-PSOLA + 10-Band Formant EQ + Breath)
 * để áp chính thông số giọng của người dùng từ gói `.giongdang.zip`!
 * ============================================================================
 */
(function initGiongDangOfflineWasmTts(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const PIPER_ESM_URL = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/vits-web@1.0.3/+esm';
  const ORT_WASM_PATHS = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/';
  const TRANSFORMERS_ESM_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3/+esm';
  const DEFAULT_PIPER_VOICES = Object.freeze({
    vi: 'vi_VN-vais1000-medium',
    en: 'en_US-lessac-medium',
    'zh-CN': 'zh_CN-huayan-medium',
    'zh-TW': 'zh_CN-huayan-medium',
    ja: 'en_US-lessac-medium',
    ko: 'en_US-lessac-medium',
  });
  const MALE_PIPER_VOICES = Object.freeze({
    vi: 'vi_VN-25hours_single-low',
    en: 'en_US-ryan-medium',
  });
  const VOICE_BASE_F0_HZ = Object.freeze({
    'vi_VN-25hours_single-low': 124,
    'vi_VN-vais1000-medium': 195,
    'en_US-ryan-medium': 120,
    'en_US-lessac-medium': 190,
    'zh_CN-huayan-medium': 200,
  });

  function resolvePiperVoiceForProfile(lang = 'vi', timbreProfile = null, voiceIdOverride = '') {
    const cleanLang = String(lang || 'vi');
    const defaultVoice = DEFAULT_PIPER_VOICES[cleanLang] || DEFAULT_PIPER_VOICES.vi;
    if (voiceIdOverride) {
      return {
        voiceId: voiceIdOverride,
        fallbackVoiceId: defaultVoice,
        baseVoiceF0Hz: VOICE_BASE_F0_HZ[voiceIdOverride] || 180,
      };
    }
    const f0 = Number(timbreProfile?.medianF0Hz || 0);
    const genderHint = String(timbreProfile?.genderRegister || timbreProfile?.gender || '').toLowerCase();
    const wantsMale =
      (f0 >= 65 && f0 < 162) ||
      (!f0 && (genderHint.includes('male') && !genderHint.includes('female') || genderHint.includes('nam')));
    if (wantsMale && MALE_PIPER_VOICES[cleanLang]) {
      const maleId = MALE_PIPER_VOICES[cleanLang];
      return {
        voiceId: maleId,
        fallbackVoiceId: defaultVoice,
        baseVoiceF0Hz: VOICE_BASE_F0_HZ[maleId] || 124,
      };
    }
    return {
      voiceId: defaultVoice,
      fallbackVoiceId: defaultVoice,
      baseVoiceF0Hz: VOICE_BASE_F0_HZ[defaultVoice] || 195,
    };
  }
  const DEFAULT_MMS_MODELS = Object.freeze({
    vi: 'Xenova/mms-tts-vie',
    en: 'Xenova/mms-tts-eng',
  });

  let _piperMod = null;
  let _piperLoading = null;
  const _downloadedPiperVoices = new Set();

  let _transformersMod = null;
  const _mmsPipelines = new Map();
  let _lastStatus = { ready: false, engine: 'none', voiceId: '', downloadedPct: 0 };
  // v203: Khóa FIFO tuần tự tuyệt đối cho Piper/MMS WASM trên Main Thread -> chấm dứt vĩnh viễn lỗi treo câu số 2!
  let _predictFifoMutex = Promise.resolve();

  function withOpfsLock(fn) {
    if (global.navigator?.locks?.request) {
      return global.navigator.locks.request('gd_piper_opfs_lock', fn);
    }
    return fn();
  }

  function normalizeTextForOfflineTts(rawText) {
    return String(rawText || '')
      .normalize('NFC')
      .replace(/[!！]{2,}/g, '!')
      .replace(/[?？]{2,}/g, '?')
      .replace(/\.{3,}/g, '…')
      .replace(/\s+/g, ' ')
      .trim();
  }

  async function decodeWavBlobToFloat32(blob) {
    const ab = await blob.arrayBuffer();
    if (NS.giongDangBrowserTransfer?.decodeAudioBlobToMono) {
      const dec = await NS.giongDangBrowserTransfer.decodeAudioBlobToMono(blob);
      if (dec?.samples?.length) return { samples: dec.samples, sampleRate: dec.sampleRate || 22050 };
    }
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return { samples: new Float32Array(0), sampleRate: 22050 };
    const ctx = new AudioCtx();
    try {
      const buf = await ctx.decodeAudioData(ab.slice(0));
      const ch = buf.getChannelData(0);
      const copy = new Float32Array(ch.length);
      copy.set(ch);
      return { samples: copy, sampleRate: buf.sampleRate || 22050 };
    } finally {
      try { await ctx.close(); } catch (_eC) {}
    }
  }

  async function loadPiperModule() {
    if (_piperMod) return _piperMod;
    if (_piperLoading) return _piperLoading;
    try {
      global.ort = global.ort || { env: { wasm: { numThreads: 1, simd: true, proxy: false, wasmPaths: ORT_WASM_PATHS } } };
      if (global.ort?.env?.wasm) {
        global.ort.env.wasm.numThreads = 1;
        global.ort.env.wasm.simd = true;
        global.ort.env.wasm.proxy = false;
        global.ort.env.wasm.wasmPaths = ORT_WASM_PATHS;
      }
    } catch (_eOrt) {}
    _piperLoading = import(PIPER_ESM_URL)
      .then((mod) => {
        _piperMod = mod?.default && typeof mod.default.predict === 'function' ? mod.default : mod;
        try {
          const ortObj = _piperMod?.ort || mod?.ort;
          if (ortObj?.env?.wasm) {
            ortObj.env.wasm.numThreads = 1;
            ortObj.env.wasm.simd = true;
            ortObj.env.wasm.proxy = false;
            ortObj.env.wasm.wasmPaths = ORT_WASM_PATHS;
          }
        } catch (_eO2) {}
        return _piperMod;
      })
      .catch((err) => {
        _piperLoading = null;
        throw err;
      });
    return _piperLoading;
  }

  async function ensurePiperVoiceDownloaded(lang = 'vi', onProgress = null, voiceIdOverride = '', timbreProfile = null) {
    const resolved = resolvePiperVoiceForProfile(lang, timbreProfile, voiceIdOverride);
    const voiceId = resolved.voiceId;
    const mod = await loadPiperModule();
    if (!mod || typeof mod.predict !== 'function') {
      throw new Error('Không nạp được thư viện đọc tiếng Việt trên máy.');
    }

    if (!_downloadedPiperVoices.has(voiceId)) {
      await withOpfsLock(async () => {
        let alreadyStored = false;
        try {
          if (typeof mod.stored === 'function') {
            const list = await mod.stored();
            if (Array.isArray(list) && list.includes(voiceId)) alreadyStored = true;
          }
        } catch (_eSt) {}

        if (!alreadyStored && typeof mod.download === 'function') {
          await mod.download(voiceId, (prog) => {
            const loaded = Number(prog?.loaded || 0);
            const total = Number(prog?.total || 0);
            const pct = total > 0 ? Math.min(99, Math.round((loaded / total) * 100)) : 50;
            _lastStatus = { ready: false, engine: 'piper_wasm', voiceId, downloadedPct: pct };
            if (typeof onProgress === 'function') {
              onProgress({
                pct,
                label: `📥 Đang tải gói đọc tiếng Việt ngoại tuyến — ${pct}% (chỉ tải 1 lần, dùng mãi mãi không cần mạng)...`,
              });
            }
          });
        }
        _downloadedPiperVoices.add(voiceId);
      });
    }
    _lastStatus = { ready: true, engine: 'piper_wasm', voiceId, downloadedPct: 100 };
    return { mod, voiceId, baseVoiceF0Hz: resolved.baseVoiceF0Hz, fallbackVoiceId: resolved.fallbackVoiceId };
  }

  async function ensureMmsPipeline(lang = 'vi', onProgress = null) {
    const modelId = DEFAULT_MMS_MODELS[lang] || DEFAULT_MMS_MODELS.vi;
    if (_mmsPipelines.has(modelId)) return { pipe: _mmsPipelines.get(modelId), modelId };
    if (!_transformersMod) {
      _transformersMod = await import(TRANSFORMERS_ESM_URL);
      if (_transformersMod?.env) {
        _transformersMod.env.allowLocalModels = false;
        _transformersMod.env.useBrowserCache = true;
      }
    }
    const pipe = await _transformersMod.pipeline('text-to-speech', modelId, {
      dtype: 'q8',
      progress_callback: (info) => {
        if (typeof onProgress === 'function' && info?.status === 'progress') {
          const pct = Math.min(99, Math.round(Number(info.progress || 0)));
          _lastStatus = { ready: false, engine: 'mms_tts_wasm', voiceId: modelId, downloadedPct: pct };
          onProgress({
            pct,
            label: `📥 Đang tải gói đọc dự phòng (${pct}%) — chỉ tải 1 lần...`,
          });
        }
      },
    });
    _mmsPipelines.set(modelId, pipe);
    _lastStatus = { ready: true, engine: 'mms_tts_wasm', voiceId: modelId, downloadedPct: 100 };
    return { pipe, modelId };
  }

  async function predownloadOfflineModel(lang = 'vi', onProgress = null, timbreProfile = null) {
    try {
      const res = await ensurePiperVoiceDownloaded(lang, onProgress, '', timbreProfile);
      return { ok: true, engine: 'piper_wasm', voiceId: res.voiceId, baseVoiceF0Hz: res.baseVoiceF0Hz };
    } catch (errPiper) {
      try {
        const fallback = resolvePiperVoiceForProfile(lang, null, '').voiceId;
        const resFb = await ensurePiperVoiceDownloaded(lang, onProgress, fallback, null);
        return { ok: true, engine: 'piper_wasm', voiceId: resFb.voiceId, baseVoiceF0Hz: resFb.baseVoiceF0Hz };
      } catch (_eFb) {}
      try {
        const mms = await ensureMmsPipeline(lang, onProgress);
        return { ok: true, engine: 'mms_tts_wasm', voiceId: mms.modelId, baseVoiceF0Hz: 165 };
      } catch (errMms) {
        return {
          ok: false,
          reason: `Chưa tải được gói đọc ngoại tuyến (${errPiper?.message || errMms?.message || 'Lỗi mạng'}).`,
        };
      }
    }
  }

  /**
   * Tổng hợp 1 câu/đoạn văn bằng OSS Neural TTS 100% Offline trên trình duyệt (0 API Key!)
   * v207: Tự chọn giọng gốc Nam (vi_VN-25hours_single-low) hoặc Nữ (vi_VN-vais1000-medium) theo medianF0Hz!
   */
  function synthesizeSentenceOffline({ text, lang = 'vi', timbreProfile = null, voiceId: voiceIdOverride = '', onProgress = null } = {}) {
    const runTask = async () => {
      const cleanText = normalizeTextForOfflineTts(text);
      if (!cleanText) return { ok: false, errorCode: 'EMPTY_TEXT', reason: 'Đoạn văn trống.' };

      const resolved = resolvePiperVoiceForProfile(lang, timbreProfile, voiceIdOverride);
      const tryVoices = resolved.voiceId !== resolved.fallbackVoiceId
        ? [resolved.voiceId, resolved.fallbackVoiceId]
        : [resolved.voiceId];

      // Tầng A: Piper VITS WASM (Nam vi_VN-25hours_single-low / Nữ vi_VN-vais1000-medium)
      for (let vIdx = 0; vIdx < tryVoices.length; vIdx += 1) {
        const candId = tryVoices[vIdx];
        try {
          const { mod, voiceId, baseVoiceF0Hz } = await ensurePiperVoiceDownloaded(lang, onProgress, candId, timbreProfile);
          const wavBlob = await mod.predict({ text: cleanText, voiceId });
          if (wavBlob && wavBlob.size > 200) {
            const dec = await decodeWavBlobToFloat32(wavBlob);
            if (dec.samples && dec.samples.length > 100) {
              return { ok: true, samples: dec.samples, sampleRate: dec.sampleRate, engine: 'piper_wasm', voiceId, baseVoiceF0Hz };
            }
          }
        } catch (_ePiper) {
          // Thử giọng dự phòng tiếp theo hoặc rơi sang Tầng B (MMS-TTS-VIE)
        }
      }

      // Tầng B: Transformers.js MMS-TTS-VIE (ONNX q8 thuần WASM)
      try {
        const { pipe, modelId } = await ensureMmsPipeline(lang, onProgress);
        const out = await pipe(cleanText);
        const audioArr = out?.audio;
        const sr = Number(out?.sampling_rate || 16000);
        if (audioArr && audioArr.length > 100) {
          const f32 = audioArr instanceof Float32Array ? audioArr : new Float32Array(audioArr);
          return { ok: true, samples: f32, sampleRate: sr, engine: 'mms_tts_wasm', voiceId: modelId };
        }
      } catch (errMms) {
        return {
          ok: false,
          errorCode: 'OFFLINE_WASM_ERROR',
          reason: `Trình duyệt này chưa hỗ trợ đọc ngoại tuyến: ${errMms?.message || errMms}`,
        };
      }

      return { ok: false, errorCode: 'EMPTY_AUDIO', reason: 'Gói đọc ngoại tuyến không tạo ra âm thanh.' };
    };

    const queued = _predictFifoMutex.then(runTask, runTask);
    _predictFifoMutex = queued.catch(() => {});
    return queued;
  }

  async function isVoiceCached(lang = 'vi') {
    const voiceId = DEFAULT_PIPER_VOICES[lang] || DEFAULT_PIPER_VOICES.vi;
    if (_downloadedPiperVoices.has(voiceId)) return true;
    try {
      const mod = await loadPiperModule();
      if (typeof mod?.stored === 'function') {
        const list = await mod.stored();
        if (Array.isArray(list) && list.includes(voiceId)) {
          _downloadedPiperVoices.add(voiceId);
          return true;
        }
      }
    } catch (_e) {}
    return false;
  }

  const api = Object.freeze({
    PIPER_ESM_URL,
    TRANSFORMERS_ESM_URL,
    DEFAULT_PIPER_VOICES,
    MALE_PIPER_VOICES,
    VOICE_BASE_F0_HZ,
    DEFAULT_MMS_MODELS,
    resolvePiperVoiceForProfile,
    normalizeTextForOfflineTts,
    predownloadOfflineModel,
    synthesizeSentenceOffline,
    isVoiceCached,
    getStatus: () => ({ ..._lastStatus }),
  });

  NS.giongDangOfflineWasm = api;
  global.NoirGiongDangOfflineWasm = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
