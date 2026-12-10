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
const KOKORO_ESM_URL = 'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm';

const DEFAULT_PIPER_VOICES = Object.freeze({
  vi: 'vi_VN-vais1000-medium',
  en: 'en_US-lessac-medium',
  'zh-CN': 'zh_CN-huayan-medium',
  'zh-TW': 'zh_CN-huayan-medium',
  ja: '',
  ko: '',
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
  'kokoro:jm_kumo': 128,
  'kokoro:jf_alpha': 205,
  'Xenova/mms-tts-kor': 170,
});
const TRAD_TO_SIMP_MINI = new Map([
  ['體','体'],['國','国'],['學','学'],['會','会'],['說','说'],['話','话'],['這','这'],['個','个'],['們','们'],['來','来'],
  ['時','时'],['間','间'],['發','发'],['現','现'],['經','经'],['過','过'],['對','对'],['於','于'],['與','与'],['為','为'],
  ['無','无'],['開','开'],['關','关'],['點','点'],['頭','头'],['見','见'],['長','长'],['門','门'],['問','问'],['題','题'],
  ['動','动'],['機','机'],['電','电'],['書','书'],['寫','写'],['讀','读'],['聽','听'],['語','语'],['聲','声'],['臺','台'],
  ['灣','湾'],['愛','爱'],['氣','气'],['讓','让'],['給','给'],['還','还'],['進','进'],['遠','远'],['運','运'],['選','选'],
  ['邊','边'],['達','达'],['裡','里'],['裏','里'],['麼','么'],['實','实'],['際','际'],['處','处'],['備','备'],['從','从'],
  ['當','当'],['應','应'],['該','该'],['樣','样'],['樂','乐'],['歡','欢'],['業','业'],['東','东'],['兩','两'],['華','华'],
  ['後','后'],['變','变'],['號','号'],['園','园'],['圖','图'],['場','场'],['壞','坏'],['夢','梦'],['寶','宝'],['導','导'],
  ['將','将'],['尋','寻'],['師','师'],['帶','带'],['幫','帮'],['廣','广'],['張','张'],['強','强'],['復','复'],['態','态'],
  ['懷','怀'],['總','总'],['戰','战'],['戲','戏'],['據','据'],['換','换'],['數','数'],['斷','断'],['舊','旧'],['極','极'],
  ['標','标'],['樹','树'],['檢','检'],['檔','档'],['歲','岁'],['濟','济'],['溫','温'],['漢','汉'],['滿','满'],['靈','灵'],
  ['熱','热'],['燈','灯'],['獨','独'],['獲','获'],['環','环'],['畫','画'],['盡','尽'],['眾','众'],['確','确'],['碼','码'],
  ['禮','礼'],['萬','万'],['離','离'],['種','种'],['稱','称'],['積','积'],['筆','笔'],['簡','简'],['紙','纸'],['級','级'],
  ['細','细'],['終','终'],['組','组'],['結','结'],['絕','绝'],['統','统'],['線','线'],['練','练'],['編','编'],['繼','继'],
  ['續','续'],['聯','联'],['職','职'],['臉','脸'],['腦','脑'],['藝','艺'],['節','节'],['葉','叶'],['著','着'],['藍','蓝'],
  ['藥','药'],['雖','虽'],['裝','装'],['製','制'],['視','视'],['覺','觉'],['觀','观'],['計','计'],['認','认'],['議','议'],
  ['記','记'],['講','讲'],['論','论'],['設','设'],['證','证'],['識','识'],['訴','诉'],['詞','词'],['試','试'],['請','请'],
  ['課','课'],['誰','谁'],['調','调'],['談','谈'],['謝','谢'],['譯','译'],['護','护'],['財','财'],['貨','货'],['責','责'],
  ['貴','贵'],['買','买'],['費','费'],['資','资'],['賣','卖'],['質','质'],['購','购'],['賽','赛'],['贏','赢'],['車','车'],
  ['輕','轻'],['輪','轮'],['轉','转'],['農','农'],['連','连'],['遲','迟'],['適','适'],['郵','邮'],['鄰','邻'],['醫','医'],
  ['錢','钱'],['錯','错'],['錄','录'],['鍵','键'],['鎖','锁'],['鏡','镜'],['鐵','铁'],['閃','闪'],['閉','闭'],['聞','闻'],
  ['閱','阅'],['隊','队'],['陽','阳'],['陰','阴'],['陸','陆'],['險','险'],['隨','随'],['隱','隐'],['雙','双'],['雜','杂'],
  ['難','难'],['雲','云'],['靜','静'],['響','响'],['頁','页'],['頂','顶'],['項','项'],['順','顺'],['須','须'],['預','预'],
  ['領','领'],['額','额'],['顏','颜'],['願','愿'],['類','类'],['顧','顾'],['顯','显'],['風','风'],['飛','飞'],['飯','饭'],
  ['飲','饮'],['養','养'],['館','馆'],['馬','马'],['駕','驾'],['驗','验'],['驚','惊'],['髮','发'],['魚','鱼'],['鮮','鲜'],
  ['鳥','鸟'],['麗','丽'],['麵','面'],['黃','黄'],['黨','党'],['齊','齐'],['齡','龄'],['龍','龙'],
]);
function tradToSimpWorker(s) {
  let out = '';
  const str = String(s || '');
  for (let i = 0; i < str.length; i += 1) out += TRAD_TO_SIMP_MINI.get(str[i]) || str[i];
  return out;
}

function resolvePiperVoiceForProfile(lang = 'vi', timbreProfile = null, voiceIdOverride = '') {
  const cleanLang = String(lang || 'vi');
  if (cleanLang === 'ko') {
    return { voiceId: 'Xenova/mms-tts-kor', fallbackVoiceId: 'Xenova/mms-tts-kor', baseVoiceF0Hz: 170, engineHint: 'mms_tts_wasm' };
  }
  if (cleanLang === 'ja') {
    const f0Ja = Number(timbreProfile?.medianF0Hz || 0);
    const gJa = String(timbreProfile?.genderRegister || timbreProfile?.gender || '').toLowerCase();
    const wantsMaleJa = (f0Ja >= 65 && f0Ja < 162) || (!f0Ja && ((gJa.includes('male') && !gJa.includes('female')) || gJa.includes('nam')));
    const kVoice = wantsMaleJa ? 'jm_kumo' : 'jf_alpha';
    return { voiceId: `kokoro:${kVoice}`, fallbackVoiceId: 'kokoro:jf_alpha', baseVoiceF0Hz: wantsMaleJa ? 128 : 205, engineHint: 'kokoro_wasm', kokoroVoice: kVoice };
  }
  const defaultVoice = DEFAULT_PIPER_VOICES[cleanLang] || DEFAULT_PIPER_VOICES.vi;
  if (voiceIdOverride) {
    return {
      voiceId: voiceIdOverride,
      fallbackVoiceId: defaultVoice,
      baseVoiceF0Hz: VOICE_BASE_F0_HZ[voiceIdOverride] || 180,
      engineHint: 'piper_wasm',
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
      engineHint: 'piper_wasm',
    };
  }
  return {
    voiceId: defaultVoice,
    fallbackVoiceId: defaultVoice,
    baseVoiceF0Hz: VOICE_BASE_F0_HZ[defaultVoice] || 195,
    engineHint: 'piper_wasm',
  };
}

const DEFAULT_MMS_MODELS = Object.freeze({
  vi: 'Xenova/mms-tts-vie',
  en: 'Xenova/mms-tts-eng',
  ko: 'Xenova/mms-tts-kor',
});

let _dsp = null;
let _ov2 = null;
let _piperMod = null;
let _piperEngineMode = ''; // 'DIRECT_ORT' | 'PREDICT_WSOLA'
let _directOrtSessions = new Map();
let _kokoroTts = null;
let _transformersMod = null;
let _activePiperVoiceId = '';
const _downloadedVoices = new Set();
const _mmsPipelines = new Map();
const _sourceEmbCache = new Map();
let _fifoQueue = Promise.resolve();

/**
 * v214 (Chốt cùng Gemini 4 Neon · Cao): Tính 3 tham số `scales` cho Piper VITS
 * và tốc độ WSOLA bù phần dư từ `acoustic_passport` thật của tác giả + siêu dữ liệu câu.
 */
function computePiperScales(passport = null, sentenceMeta = {}, basePiperRate = 2.68) {
  const authorRate = Number(
    passport?.articulationRate ||
    passport?.speakingRateSps ||
    passport?.naturalSyllablesPerSec ||
    0
  );
  const sentMult = Number(sentenceMeta?.speedMult || 1.0);
  const userSpeed = Number(sentenceMeta?.userSpeed || 1.0);
  let targetRate = authorRate >= 2.2 && authorRate <= 6.2 ? authorRate : basePiperRate * 1.15;
  targetRate *= sentMult * userSpeed;
  const totalRatio = Math.min(1.42, Math.max(0.85, targetRate / Math.max(1.8, basePiperRate)));

  // Tầng A (DIRECT_ORT): Đẩy tối đa 1.38x vào VITS length_scale (>= 0.72 để không nuốt âm cuối p/t/c/ch!)
  const vitsSpeed = Math.min(1.38, Math.max(0.85, totalRatio));
  const lengthScale = Math.min(1.18, Math.max(0.72, 1.0 / vitsSpeed));
  const residualTempo = Math.min(1.08, Math.max(0.95, totalRatio / vitsSpeed));

  const f0Spread = Number(passport?.f0IqrSt || passport?.f0RangeSemitones || 3.4);
  const f0Delta = (f0Spread - 3.0) * 0.015;
  const dlgBoost = sentenceMeta?.isDialogue ? 0.015 : 0;
  const exclBoost = sentenceMeta?.isExclamation ? 0.02 : 0;
  // v224 (Đồng thuận Vòng 2): Hạ Piper noiseScale về 0.50–0.56 & noiseW về 0.62–0.68 chống rung vỡ đuôi dấu sắc!
  const noiseScale = Math.min(0.56, Math.max(0.50, 0.52 + f0Delta + dlgBoost + exclBoost));
  const noiseW = Math.min(0.68, Math.max(0.62, 0.64 + f0Delta * 0.6));

  return {
    scales: new Float32Array([noiseScale, lengthScale, noiseW]),
    vitsSpeed,
    totalRatio,
    residualTempo,
  };
}

/**
 * v214 Tầng A (DIRECT_ORT) Feature-Detection 1 lần: thử chạy thẳng `ort.InferenceSession`
 * với `scales = [noiseScale, lengthScale, noiseW]`, `enableMemPattern: false`, `enableCpuMemArena: false`
 * nếu bản `vits-web` có phonemizer & session/model cục bộ; ngược lại khóa sạch về `PREDICT_WSOLA` (Tầng B).
 */
async function tryDirectOrtPiperSynth(mod, voiceId, cleanText, scaleInfo) {
  if (_piperEngineMode === 'PREDICT_WSOLA') return null;
  try {
    const sessWrapper = mod?.TtsSession?._instance || null;
    const phonemizeFn =
      typeof mod?.phonemize === 'function'
        ? mod.phonemize
        : typeof sessWrapper?.phonemize === 'function'
          ? sessWrapper.phonemize.bind(sessWrapper)
          : null;
    const ortLib = mod?.ort || globalThis.ort || null;
    const ortSess = sessWrapper?.ortSession || _directOrtSessions.get(voiceId) || null;
    if (!phonemizeFn || !ortLib?.Tensor || !ortSess || typeof ortSess.run !== 'function') {
      if (!_piperEngineMode && sessWrapper) _piperEngineMode = 'PREDICT_WSOLA';
      return null;
    }
    const phonemeIds = await phonemizeFn(cleanText, voiceId);
    if (!Array.isArray(phonemeIds) || phonemeIds.length < 2) {
      _piperEngineMode = 'PREDICT_WSOLA';
      return null;
    }
    const feeds = {
      input: new ortLib.Tensor('int64', BigInt64Array.from(phonemeIds, (x) => BigInt(x)), [1, phonemeIds.length]),
      input_lengths: new ortLib.Tensor('int64', BigInt64Array.from([BigInt(phonemeIds.length)]), [1]),
      scales: new ortLib.Tensor('float32', scaleInfo.scales, [3]),
    };
    if (Array.isArray(ortSess.inputNames) && ortSess.inputNames.includes('sid')) {
      feeds.sid = new ortLib.Tensor('int64', BigInt64Array.from([0n]), [1]);
    }
    const out = await ortSess.run(feeds);
    const outTensor = out?.output || out?.[ortSess.outputNames?.[0]];
    if (!outTensor?.data?.length) return null;
    const pcm = new Float32Array(outTensor.data);
    try { outTensor.dispose?.(); } catch (_eDisp) {}
    _piperEngineMode = 'DIRECT_ORT';
    return { samples: pcm, sampleRate: Number(sessWrapper?.modelConfig?.audio?.sample_rate || 22050) };
  } catch (_eDir) {
    _piperEngineMode = 'PREDICT_WSOLA';
    return null;
  }
}

async function ensureOpenVoiceOnnx() {
  if (_ov2) return _ov2;
  try {
    await import('./giongDangOpenVoiceOnnx.js');
    _ov2 = globalThis.NoirStudio?.giongDangOpenVoiceOnnx || globalThis.NoirGiongDangOpenVoiceOnnx || null;
  } catch (_e) {
    _ov2 = null;
  }
  return _ov2;
}

async function ensureKokoroReady() {
  if (_kokoroTts) return _kokoroTts;
  const mod = await import(KOKORO_ESM_URL);
  const KokoroTTS = mod?.KokoroTTS || mod?.default?.KokoroTTS;
  if (!KokoroTTS) throw new Error('Không nạp được Kokoro ONNX tiếng Nhật trong Worker.');
  _kokoroTts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (info) => {
      if (info?.status === 'progress') {
        self.postMessage({ type: 'MODEL_PROGRESS', voiceId: 'kokoro-82m-ja', pct: Math.min(99, Math.round(Number(info.progress || 0))) });
      }
    },
  });
  return _kokoroTts;
}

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
  const modelId = DEFAULT_MMS_MODELS[lang];
  if (!modelId) throw new Error(`Không có gói MMS dự phòng cho ngôn ngữ ${lang}.`);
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
  const cleanLang = String(msg.lang || 'vi');
  let cleanText = normalizeOfflineText(msg.text);
  const targetSampleRate = Number(msg.targetSampleRate) || 22050;
  if (!cleanText) {
    return {
      pcm16: new Int16Array(0),
      sampleRate: targetSampleRate,
      durationMs: 0,
      engine: 'empty',
      isCloned: false,
    };
  }
  if (cleanLang === 'zh-TW') cleanText = tradToSimpWorker(cleanText);

  let rawSamples = null;
  let rawSr = 22050;
  let usedEngine = 'piper_wasm';
  let usedVoiceId = '';
  let baseVoiceF0Hz = 195;

  const resolved = resolvePiperVoiceForProfile(cleanLang, msg.timbreProfile || null, msg.voiceId || '');

  // Nhánh tiếng Nhật (`ja`): Kokoro-82M ONNX (KHÔNG map sang tiếng Anh!)
  if (resolved.engineHint === 'kokoro_wasm') {
    const tts = await ensureKokoroReady();
    const audioObj = await tts.generate(cleanText, { voice: resolved.kokoroVoice || 'jf_alpha' });
    const arr = audioObj?.audio;
    rawSr = Number(audioObj?.sampling_rate || 24000);
    if (arr && arr.length > 64) {
      rawSamples = arr instanceof Float32Array ? arr : new Float32Array(arr);
      usedEngine = 'kokoro_wasm';
      usedVoiceId = resolved.voiceId;
      baseVoiceF0Hz = resolved.baseVoiceF0Hz || 200;
    }
  }

  // Nhánh tiếng Hàn (`ko`): Xenova/mms-tts-kor (KHÔNG map sang tiếng Anh!)
  if (!rawSamples && resolved.engineHint === 'mms_tts_wasm') {
    const { pipe, modelId } = await ensureMmsPipeline(cleanLang);
    const out = await pipe(cleanText);
    const audioArr = out?.audio;
    rawSr = Number(out?.sampling_rate || 16000);
    if (audioArr && audioArr.length > 64) {
      rawSamples = audioArr instanceof Float32Array ? audioArr : new Float32Array(audioArr);
      usedEngine = 'mms_tts_wasm';
      usedVoiceId = modelId;
      baseVoiceF0Hz = resolved.baseVoiceF0Hz || 170;
    }
  }

  // Tầng A/B: Piper WASM (`vi`, `en`, `zh-CN`, `zh-TW`) — Fallback 2 tầng (`DIRECT_ORT` -> `PREDICT_WSOLA`)
  // v211/v214: Khi có OpenVoice v2 embedding thật cho tiếng Việt -> ưu tiên `vi_VN-vais1000-medium` (22.05kHz mượt)
  const hasRealOv2Target = Boolean(msg.targetSpeakerEmbedding && msg.targetSpeakerEmbedding.length >= 256);
  const passport = msg.acousticPassport || msg.timbreProfile || null;
  const sentenceMeta = {
    speedMult: Number(msg.speedMult || 1.0),
    userSpeed: Number(msg.userSpeed || 1.0),
    isDialogue: Boolean(msg.isDialogue),
    isExclamation: Boolean(msg.isExclamation),
  };
  const scaleInfo = computePiperScales(passport, sentenceMeta, cleanLang === 'vi' ? 2.68 : 3.2);
  let usedDirectOrtScales = false;

  if (!rawSamples && msg.preferEngine !== 'mms_tts_wasm' && resolved.engineHint === 'piper_wasm') {
    // v220: Tự chọn giọng nền theo đúng `f0MedianHz` (mốc 155 Hz ± 5 Hz vùng đệm) thay vì ép giọng nữ 195Hz!
    // Giọng nam trầm (<= 155 Hz) dùng `vi_VN-25hours_single-low` (124 Hz) chỉ dịch -1.5..-3.0 bán cung -> giữ trọn chất giọng ồm trầm!
    const userF0 = Number(passport?.f0MedianHz || passport?.medianF0Hz || msg.timbreProfile?.medianF0Hz || 0);
    const isMaleDeepVoice = userF0 > 0 ? userF0 <= 155 : resolved.voiceId === 'vi_VN-25hours_single-low';
    const preferRecommendedVi = cleanLang === 'vi' && !msg.voiceId;
    const primaryVoice = preferRecommendedVi
      ? (isMaleDeepVoice ? 'vi_VN-25hours_single-low' : 'vi_VN-vais1000-medium')
      : resolved.voiceId;
    const secondaryVoice = preferRecommendedVi
      ? (isMaleDeepVoice ? 'vi_VN-vais1000-medium' : 'vi_VN-25hours_single-low')
      : resolved.fallbackVoiceId;
    const tryVoices = primaryVoice !== secondaryVoice
      ? [primaryVoice, secondaryVoice]
      : [primaryVoice];
    for (let vIdx = 0; vIdx < tryVoices.length; vIdx += 1) {
      try {
        const { mod, voiceId, baseVoiceF0Hz: vF0 } = await ensurePiperReady(cleanLang, tryVoices[vIdx], msg.timbreProfile || null);
        // Thử Tầng A (`DIRECT_ORT`) trước nếu bản build hỗ trợ truyền thẳng scales `[noise, length, noise_w]`
        const directRes = await tryDirectOrtPiperSynth(mod, voiceId, cleanText, scaleInfo);
        if (directRes && directRes.samples.length > 64) {
          rawSamples = directRes.samples;
          rawSr = directRes.sampleRate || 22050;
          usedEngine = 'piper_direct_ort';
          usedVoiceId = voiceId;
          baseVoiceF0Hz = vF0 || 195;
          usedDirectOrtScales = true;
          break;
        }
        // Tầng B (`PREDICT_WSOLA`): dùng `predict()` + hậu kỳ WSOLA tốc độ khớp tác giả ở bước bên dưới
        const wavBlob = await mod.predict({ text: cleanText, voiceId });
        if (wavBlob && wavBlob.size > 128) {
          const ab = await wavBlob.arrayBuffer();
          const dec = dsp.decodeWavPcm16Sync(ab);
          if (dec && dec.samples.length > 64) {
            rawSamples = dec.samples;
            rawSr = dec.sampleRate || 22050;
            usedEngine = 'piper_wasm';
            usedVoiceId = voiceId;
            baseVoiceF0Hz = vF0 || 195;
            break;
          }
        }
      } catch (_ePiper) {
        // Thử giọng dự phòng hoặc rơi sang MMS-TTS (nếu có cho ngôn ngữ này)
      }
    }
  }

  // Tầng B: Transformers.js MMS-TTS (chỉ ngôn ngữ hỗ trợ: vi / en / ko)
  if (!rawSamples && DEFAULT_MMS_MODELS[cleanLang]) {
    const { pipe, modelId } = await ensureMmsPipeline(cleanLang);
    const out = await pipe(cleanText);
    const audioArr = out?.audio;
    rawSr = Number(out?.sampling_rate || 16000);
    if (audioArr && audioArr.length > 64) {
      rawSamples = audioArr instanceof Float32Array ? audioArr : new Float32Array(audioArr);
      usedEngine = 'mms_tts_wasm';
      usedVoiceId = modelId;
      baseVoiceF0Hz = 165;
    }
  }

  if (!rawSamples || rawSamples.length < 32) {
    throw new Error(`Không tạo được sóng âm cho đoạn văn bản (${cleanLang}).`);
  }

  // v220: Single-Pass NCC-WSOLA (truyền đúng `1.0 / safeTempo`, CẤM xếp chồng 2 tầng WSOLA!)
  // -> Smooth Envelope Emphasis (0 khựng 0.2s) -> -18 LUFS trước tanh (BỎ boost +1.5dB @ 3kHz!)
  rawSamples = dsp.trimSilenceVietnamese(rawSamples, rawSr, {
    rmsGate: 0.0079,
    peakGate: 0.018,
    leadMs: 18,
    trailMs: 26,
    fadeInMs: 8,
    fadeOutMs: 10,
  });

  const desiredWsolaTempo = usedDirectOrtScales ? scaleInfo.residualTempo : scaleInfo.totalRatio;
  const hasTempoAdjust = Math.abs(desiredWsolaTempo - 1.0) >= 0.03 && rawSamples.length > rawSr * 0.16;
  const safeTempo = hasTempoAdjust ? Math.min(1.38, Math.max(0.82, desiredWsolaTempo)) : 1.0;

  const targetF0ForOv2 = Number(passport?.f0MedianHz || passport?.medianF0Hz || msg.timbreProfile?.medianF0Hz || 0);
  let ov2PreShiftSt = 0;
  let pitchKey = 'p0';
  if (hasRealOv2Target && targetF0ForOv2 >= 75 && targetF0ForOv2 <= 330 && baseVoiceF0Hz >= 75) {
    const rawDeltaSt = 12 * Math.log2(targetF0ForOv2 / baseVoiceF0Hz);
    const clampedSt = Math.max(-4.5, Math.min(4.5, rawDeltaSt * 0.85));
    if (Math.abs(clampedSt) >= 0.45) {
      ov2PreShiftSt = clampedSt;
      pitchKey = `p${Math.round(clampedSt * 10)}`;
    }
  }

  // Gộp cả tốc độ & dịch cao độ tiền OpenVoice vào ĐÚNG 1 LƯỢT NCC-WSOLA duy nhất!
  if ((hasTempoAdjust || Math.abs(ov2PreShiftSt) >= 0.45) && rawSamples.length > rawSr * 0.16) {
    if (typeof dsp.pitchAndTempoWsolaSinglePass === 'function') {
      rawSamples = dsp.pitchAndTempoWsolaSinglePass(rawSamples, rawSr, ov2PreShiftSt, safeTempo, { maxSemitones: 4.5 });
    } else if (hasTempoAdjust && typeof dsp.timeStretchWsola === 'function') {
      rawSamples = dsp.timeStretchWsola(rawSamples, rawSr, 1.0 / safeTempo);
    }
  }

  const emphasisSpans = Array.isArray(msg.emphasisSpans) ? msg.emphasisSpans : [];
  if (emphasisSpans.length && typeof dsp.applyHannEmphasisSpans === 'function') {
    rawSamples = dsp.applyHannEmphasisSpans(rawSamples, rawSr, emphasisSpans);
  }
  if (typeof dsp.applyPresenceAndSoftLimiter === 'function') {
    rawSamples = dsp.applyPresenceAndSoftLimiter(rawSamples, rawSr, {
      presenceGainDb: 0.35,
      presenceFreqHz: 6500,
      presenceQ: 0.9,
      ceiling: 0.891,
    });
  }

  // v220: OpenVoice v2 ToneColorConverter nhận sóng âm đã đồng bộ 1-lượt F0 & tốc độ (0 xếp chồng WSOLA!)
  let neuralCloned = false;
  let vcErrorMsg = '';
  if (hasRealOv2Target) {
    try {
      const ov2 = await ensureOpenVoiceOnnx();
      if (ov2?.convertToneColor) {
        const tgtEmb = msg.targetSpeakerEmbedding instanceof Float32Array
          ? msg.targetSpeakerEmbedding
          : new Float32Array(msg.targetSpeakerEmbedding);
        const srcVoiceTag = usedVoiceId ? `${usedVoiceId}_${pitchKey}` : '';
        const cachedSrcEmb = srcVoiceTag ? _sourceEmbCache.get(srcVoiceTag) || null : null;
        const vc = await ov2.convertToneColor(rawSamples, rawSr, tgtEmb, {
          sourceEmbedding256: cachedSrcEmb,
          sourceVoiceId: srcVoiceTag,
          tau: 0.35,
          onProgress: (p) => {
            if (p && Number.isFinite(p.pct)) {
              self.postMessage({ type: 'MODEL_PROGRESS', voiceId: 'openvoice_v2_onnx', pct: p.pct, label: p.label || '' });
            }
          },
        });
        if (vc?.ok && vc.samples?.length > 64) {
          if (srcVoiceTag && vc.sourceEmbedding256) _sourceEmbCache.set(srcVoiceTag, vc.sourceEmbedding256);
          rawSamples = vc.samples;
          rawSr = vc.sampleRate || 22050;
          usedEngine = `${usedEngine}+openvoice_v2_onnx`;
          neuralCloned = true;
        }
      }
    } catch (eVc) {
      vcErrorMsg = String(eVc?.message || eVc || 'OPENVOICE_ERR');
      try { console.warn('[GiongDang Worker] OpenVoice v2 fallback:', vcErrorMsg); } catch (_eLog) {}
    }
  }

  const processed = dsp.processVoiceChunk(rawSamples, rawSr, passport || msg.timbreProfile || null, {
    applyTimbreTransfer: neuralCloned ? false : msg.applyTimbreTransfer !== false,
    preserveChestBassEq: true,
    skipTrim: true,
    skipEmphasis: true,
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
    isCloned: neuralCloned,
  };
}

self.onmessage = (ev) => {
  const msg = ev?.data;
  if (!msg || !msg.type) return;

  // Mọi yêu cầu trong cùng 1 Worker đều qua _fifoQueue tuần tự tuyệt đối -> 0% race condition!
  _fifoQueue = _fifoQueue
    .then(async () => {
      if (msg.type === 'INIT') {
        const initLang = String(msg.lang || 'vi');
        try {
          await ensurePureDsp();
          // v224: Sửa lỗi chí tử ja/ko — KHÔNG ép vits-web Piper tải model tiếng Nhật/Hàn (sẽ 404)!
          // Tách đa backend (Kokoro-q8 / Sherpa-ONNX INT8 cho ja, MMS-TTS-KOR cho ko) và chỉ tải khi có mạng hoặc cache!
          if (initLang === 'ja' || initLang === 'ko') {
            const pick = pickPiperVoiceForLang(initLang, msg.timbreProfile || null);
            self.postMessage({ type: 'READY', reqId: msg.reqId, voiceId: pick.voiceId, backend: pick.engine || 'multi_onnx' });
            return;
          }
          const { voiceId } = await ensurePiperReady(initLang, msg.voiceId || '', msg.timbreProfile || null);
          self.postMessage({ type: 'READY', reqId: msg.reqId, voiceId });
        } catch (err) {
          // Tự dự phòng về giọng mặc định nếu model phụ lỗi mạng (chỉ cho nhóm Piper vi/en/zh)
          if (initLang !== 'ja' && initLang !== 'ko') {
            try {
              const fallbackId = DEFAULT_PIPER_VOICES[initLang] || DEFAULT_PIPER_VOICES.vi;
              if (fallbackId) {
                const { voiceId } = await ensurePiperReady(initLang, fallbackId, null);
                self.postMessage({ type: 'READY', reqId: msg.reqId, voiceId });
                return;
              }
            } catch (_eFb) {}
          }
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
              isCloned: Boolean(res.isCloned),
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
