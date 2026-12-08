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

const DEFAULT_MMS_MODELS = Object.freeze({
  vi: 'Xenova/mms-tts-vie',
  en: 'Xenova/mms-tts-eng',
});

let _dsp = null;
let _piperMod = null;
let _transformersMod = null;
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

async function ensurePiperReady(lang = 'vi', voiceIdOverride = '') {
  const voiceId = voiceIdOverride || DEFAULT_PIPER_VOICES[lang] || DEFAULT_PIPER_VOICES.vi;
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

  return { mod: _piperMod, voiceId };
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

  // Tầng A: Piper WASM (ưu tiên tốc độ & độ rõ 6 thanh điệu)
  if (msg.preferEngine !== 'mms_tts_wasm') {
    try {
      const { mod, voiceId } = await ensurePiperReady(msg.lang || 'vi', msg.voiceId || '');
      const wavBlob = await mod.predict({ text: cleanText, voiceId });
      if (wavBlob && wavBlob.size > 128) {
        const ab = await wavBlob.arrayBuffer();
        const dec = dsp.decodeWavPcm16Sync(ab);
        if (dec && dec.samples.length > 64) {
          rawSamples = dec.samples;
          rawSr = dec.sampleRate || 22050;
          usedEngine = 'piper_wasm';
        }
      }
    } catch (_ePiper) {
      // Rơi sang Tầng B (MMS-TTS-VIE)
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
    }
  }

  if (!rawSamples || rawSamples.length < 32) {
    throw new Error('Không tạo được sóng âm cho đoạn văn bản này.');
  }

  const processed = dsp.processVoiceChunk(rawSamples, rawSr, msg.timbreProfile || null, {
    applyTimbreTransfer: msg.applyTimbreTransfer !== false,
    lightMode: Boolean(msg.lightMode),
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
          const { voiceId } = await ensurePiperReady(msg.lang || 'vi', msg.voiceId || '');
          self.postMessage({ type: 'READY', reqId: msg.reqId, voiceId });
        } catch (err) {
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
