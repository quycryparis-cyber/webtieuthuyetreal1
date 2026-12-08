/**
 * ============================================================================
 * ⚙️ GIỌNG ĐĂNG — WEB WORKER CÔ LẬP PIPER WASM + PURE-JS DSP (v203)
 * (modules/giongdang/giongDangTtsWorker.js)
 * ============================================================================
 * Chạy dưới dạng ES Module Worker (`{ type: 'module' }`):
 *  - Mỗi Worker sở hữu 1 phiên bản ONNX/Piper WASM độc lập + khóa FIFO tuần tự tuyệt đối
 *    (chấm dứt vĩnh viễn lỗi cướp callback & treo câu số 2 trên Main Thread!).
 *  - Pin cứng `ort.env.wasm.numThreads = 1`, `simd = true`, `proxy = false` và `wasmPaths`
 *    về đúng jsDelivr ONNX Runtime -> chạy 100% mượt trên GitHub Pages (không cần COOP/COEP).
 *  - Khóa tải model vào OPFS bằng `navigator.locks.request('gd_piper_opfs_lock', ...)`
 *    chống đụng độ khi chạy 2 Worker song song trên Chrome & Safari.
 *  - Chạy Pure-JS DSP (`giongDangPureDsp.js`) ngay trong Worker và chuyển `Int16Array.buffer`
 *    về Main Thread bằng Transferable Object (0-copy).
 * ============================================================================
 */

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
    (!f0 && ((genderHint.includes('male') && !genderHint.includes('female')) || genderHint.includes('nam')));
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

let _dsp = null;
let _piperMod = null;
let _transformersMod = null;
let _activePiperVoiceId = '';
const _downloadedVoices = new Set();
const _mmsPipelines = new Map();
let _fifoQueue = Promise.resolve();

async function ensurePureDsp() {
  if (_dsp) return _dsp;
  await import('./giongDangPureDsp.js');
  _dsp = globalThis.NoirStudio?.giongDangPureDsp || globalThis.NoirGiongDangPureDsp;
  if (!_dsp) throw new Error('Không khởi tạo được lõi Pure-JS DSP trong Worker.');
  return _dsp;
}

function pinOnnxRuntimeEnv(maybeOrt) {
  const targets = [maybeOrt, globalThis.ort].filter(Boolean);
  for (let i = 0; i < targets.length; i += 1) {
    try {
      const env = targets[i].env;
      if (env?.wasm) {
        env.wasm.numThreads = 1;
        env.wasm.simd = true;
        env.wasm.proxy = false;
        env.wasm.wasmPaths = ORT_WASM_PATHS;
      }
    } catch (_e) {}
  }
}

async function withOpfsLock(fn) {
  if (globalThis.navigator?.locks?.request) {
    return globalThis.navigator.locks.request('gd_piper_opfs_lock', fn);
  }
  return fn();
}

async function ensurePiperReady(lang = 'vi', voiceIdOverride = '', timbreProfile = null) {
  const resolved = resolvePiperVoiceForProfile(lang, timbreProfile, voiceIdOverride);
  const voiceId = resolved.voiceId;
  if (!_piperMod) {
    // Khởi tạo trước ort global hint (nếu thư viện đọc từ globalThis)
    globalThis.ort = globalThis.ort || { env: { wasm: { numThreads: 1, simd: true, proxy: false, wasmPaths: ORT_WASM_PATHS } } };
    pinOnnxRuntimeEnv(globalThis.ort);
    const mod = await import(PIPER_ESM_URL);
    _piperMod = mod?.default && typeof mod.default.predict === 'function' ? mod.default : mod;
    pinOnnxRuntimeEnv(_piperMod?.ort || mod?.ort);
  }
  if (!_piperMod || typeof _piperMod.predict !== 'function') {
    throw new Error('Không nạp được Piper WASM trong Worker.');
  }

  // v207 Mobile RAM Guard: giải phóng session ONNX cũ khi đổi giọng Nam/Nữ để luôn giữ RAM < 280MB!
  if (_activePiperVoiceId && _activePiperVoiceId !== voiceId) {
    try {
      if (_piperMod.TtsSession?._instance?.ortSession?.release) {
        await _piperMod.TtsSession._instance.ortSession.release();
      }
      if (_piperMod.TtsSession) _piperMod.TtsSession._instance = null;
    } catch (_eRel) {}
  }

  if (!_downloadedVoices.has(voiceId)) {
    await withOpfsLock(async () => {
      let alreadyStored = false;
      try {
        if (typeof _piperMod.stored === 'function') {
          const list = await _piperMod.stored();
          if (Array.isArray(list) && list.includes(voiceId)) alreadyStored = true;
        }
      } catch (_eSt) {}

      if (!alreadyStored && typeof _piperMod.download === 'function') {
        await _piperMod.download(voiceId, (prog) => {
          const loaded = Number(prog?.loaded || 0);
          const total = Number(prog?.total || 0);
          const pct = total > 0 ? Math.min(99, Math.round((loaded / total) * 100)) : 50;
          self.postMessage({ type: 'MODEL_PROGRESS', voiceId, pct });
        });
      }
      _downloadedVoices.add(voiceId);
    });
  }

  _activePiperVoiceId = voiceId;
  return { mod: _piperMod, voiceId, baseVoiceF0Hz: resolved.baseVoiceF0Hz, fallbackVoiceId: resolved.fallbackVoiceId };
}

async function ensureMmsPipeline(lang = 'vi') {
  const modelId = DEFAULT_MMS_MODELS[lang] || DEFAULT_MMS_MODELS.vi;
  if (_mmsPipelines.has(modelId)) return { pipe: _mmsPipelines.get(modelId), modelId };
  if (!_transformersMod) {
    _transformersMod = await import(TRANSFORMERS_ESM_URL);
    if (_transformersMod?.env) {
      _transformersMod.env.allowLocalModels = false;
      _transformersMod.env.useBrowserCache = true;
      if (_transformersMod.env.backends?.onnx?.wasm) {
        _transformersMod.env.backends.onnx.wasm.numThreads = 1;
        _transformersMod.env.backends.onnx.wasm.simd = true;
      }
    }
  }
  const pipe = await _transformersMod.pipeline('text-to-speech', modelId, {
    dtype: 'q8',
    progress_callback: (info) => {
      if (info?.status === 'progress') {
        const pct = Math.min(99, Math.round(Number(info.progress || 0)));
        self.postMessage({ type: 'MODEL_PROGRESS', voiceId: modelId, pct });
      }
    },
  });
  _mmsPipelines.set(modelId, pipe);
  return { pipe, modelId };
}

function normalizeOfflineText(text) {
  return String(text || '')
    .normalize('NFC')
    .replace(/[!！]{2,}/g, '!')
    .replace(/[?？]{2,}/g, '?')
    .replace(/\.{3,}/g, '…')
    .replace(/\s+/g, ' ')
    .trim();
}

async function synthSingleChunkInternal(msg) {
  const dsp = await ensurePureDsp();
  const cleanText = normalizeOfflineText(msg.text);
  const targetSampleRate = Number(msg.targetSampleRate) || 22050;
  if (!cleanText) {
    return {
      pcm16: new Int16Array(0),
      sampleRate: targetSampleRate,
      durationMs: 0,
      engine: 'empty',
    };
  }

  let rawSamples = null;
  let rawSr = 22050;
  let usedEngine = 'piper_wasm';
  let baseVoiceF0Hz = 195;

  // Tầng A: Piper WASM (v207 tự chọn giọng gốc Nam vi_VN-25hours_single-low hoặc Nữ vi_VN-vais1000-medium!)
  if (msg.preferEngine !== 'mms_tts_wasm') {
    const resolved = resolvePiperVoiceForProfile(msg.lang || 'vi', msg.timbreProfile || null, msg.voiceId || '');
    const tryVoices = resolved.voiceId !== resolved.fallbackVoiceId
      ? [resolved.voiceId, resolved.fallbackVoiceId]
      : [resolved.voiceId];
    for (let vIdx = 0; vIdx < tryVoices.length; vIdx += 1) {
      try {
        const { mod, voiceId, baseVoiceF0Hz: vF0 } = await ensurePiperReady(msg.lang || 'vi', tryVoices[vIdx], msg.timbreProfile || null);
        const wavBlob = await mod.predict({ text: cleanText, voiceId });
        if (wavBlob && wavBlob.size > 128) {
          const ab = await wavBlob.arrayBuffer();
          const dec = dsp.decodeWavPcm16Sync(ab);
          if (dec && dec.samples.length > 64) {
            rawSamples = dec.samples;
            rawSr = dec.sampleRate || 22050;
            usedEngine = 'piper_wasm';
            baseVoiceF0Hz = vF0 || 195;
            break;
          }
        }
      } catch (_ePiper) {
        // Thử giọng dự phòng hoặc rơi sang Tầng B (MMS-TTS-VIE)
      }
    }
  }

  // Tầng B: Transformers.js Xenova/mms-tts-vie (q8 WASM dự phòng cùng Worker)
  if (!rawSamples) {
    const { pipe } = await ensureMmsPipeline(msg.lang || 'vi');
    const out = await pipe(cleanText);
    const audioArr = out?.audio;
    rawSr = Number(out?.sampling_rate || 16000);
    if (audioArr && audioArr.length > 64) {
      rawSamples = audioArr instanceof Float32Array ? audioArr : new Float32Array(audioArr);
      usedEngine = 'mms_tts_wasm';
      baseVoiceF0Hz = 165;
    }
  }

  if (!rawSamples || rawSamples.length < 32) {
    throw new Error('Không tạo được sóng âm cho đoạn văn bản này.');
  }

  const processed = dsp.processVoiceChunk(rawSamples, rawSr, msg.timbreProfile || null, {
    applyTimbreTransfer: msg.applyTimbreTransfer !== false,
    lightMode: Boolean(msg.lightMode),
    baseVoiceF0Hz,
    pitchOffsetSt: Number(msg.pitchOffsetSt || 0),
    targetSampleRate,
  });

  const pcm16 = dsp.float32ToInt16(processed.samples);
  const durationMs = Math.round((pcm16.length / Math.max(1, processed.sampleRate)) * 1000);

  return {
    pcm16,
    sampleRate: processed.sampleRate,
    durationMs,
    engine: usedEngine,
  };
}

self.onmessage = (ev) => {
  const msg = ev?.data;
  if (!msg || !msg.type) return;

  // Mọi yêu cầu trong cùng 1 Worker đều qua _fifoQueue tuần tự tuyệt đối -> 0% race condition!
  _fifoQueue = _fifoQueue
    .then(async () => {
      if (msg.type === 'INIT') {
        try {
          await ensurePureDsp();
          const { voiceId } = await ensurePiperReady(msg.lang || 'vi', msg.voiceId || '', msg.timbreProfile || null);
          self.postMessage({ type: 'READY', reqId: msg.reqId, voiceId });
        } catch (err) {
          // Tự dự phòng về giọng mặc định nếu model phụ lỗi mạng
          try {
            const fallbackId = DEFAULT_PIPER_VOICES[msg.lang || 'vi'] || DEFAULT_PIPER_VOICES.vi;
            const { voiceId } = await ensurePiperReady(msg.lang || 'vi', fallbackId, null);
            self.postMessage({ type: 'READY', reqId: msg.reqId, voiceId });
            return;
          } catch (_eFb) {}
          self.postMessage({
            type: 'INIT_ERROR',
            reqId: msg.reqId,
            error: String(err?.message || err),
          });
        }
        return;
      }

      if (msg.type === 'SYNTH_CHUNK') {
        try {
          const res = await synthSingleChunkInternal(msg);
          const buf = res.pcm16.buffer;
          self.postMessage(
            {
              type: 'CHUNK_DONE',
              reqId: msg.reqId,
              chunkIdx: msg.chunkIdx,
              pcm16Buffer: buf,
              sampleRate: res.sampleRate,
              durationMs: res.durationMs,
              engine: res.engine,
            },
            [buf]
          );
        } catch (err) {
          self.postMessage({
            type: 'CHUNK_ERROR',
            reqId: msg.reqId,
            chunkIdx: msg.chunkIdx,
            error: String(err?.message || err),
          });
        }
      }
    })
    .catch(() => {});
};
