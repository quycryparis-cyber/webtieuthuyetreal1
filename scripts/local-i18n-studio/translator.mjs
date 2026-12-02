/**
 * ============================================================================
 * 🤖 BỘ DỊCH THÔ OFFLINE 2 LÕI 100% MIỄN PHÍ: scripts/local-i18n-studio/translator.mjs
 * ============================================================================
 * - Lõi 1 (Ưu tiên cao nhất khi máy có Ollama): Ollama Local LLM
 *   (`qwen2.5:7b` / `qwen2.5:3b` / `gemma3`, Apache-2.0) tại `127.0.0.1:11434`.
 * - Lõi 2 (Thuần Node.js — không cần Ollama/Python): `@huggingface/transformers`
 *   với mô hình `Xenova/nllb-200-distilled-600M` (ONNX cục bộ trong `.cache/`).
 * - Lá Chắn Token (`protectTokens` / `restoreTokens`): bảo vệ tuyệt đối Emoji,
 *   biến `$1`/`${...}`/`%s`, thẻ HTML và tên thương hiệu (`Bi`, `ĐăngLovePDF`,
 *   `ĐăngScammer`, `ĐăngLườiChépTay`, `Mai Hải Đăng`, `VietQR`...).
 * - Hậu xử lý chuẩn Phồn thể Đài Loan bằng `opencc-js` (`cn` -> `twp` & `t` -> `twp`).
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import * as OpenCC from 'opencc-js';
import { STUDIO_DIR, LANG_CODES, LANG_META } from './packsLoader.mjs';

export const OLLAMA_HOST = process.env.OLLAMA_HOST || 'http://127.0.0.1:11434';
export const NLLB_MODEL_ID = 'Xenova/nllb-200-distilled-600M';
export const MODEL_CACHE_DIR = path.join(STUDIO_DIR, '.cache');

const cnToTwp = OpenCC.Converter({ from: 'cn', to: 'twp' });
const tToTwp = OpenCC.Converter({ from: 't', to: 'twp' });

// Danh sách thương hiệu & thuật ngữ cố định được bảo vệ nguyên vẹn
const PROTECTED_BRANDS = [
  "Bi's Novel Writing Studio",
  'Bi Novel Studio',
  'ĐăngLườiChépTay',
  'ĐăngLovePDF',
  'ĐăngScammer',
  'Mai Hải Đăng',
  'Story Bible',
  'AutoTester',
  'LocalStorage',
  'IndexedDB',
  'NotebookLM',
  'VietQR',
  'TPBank',
  'Pomodoro',
  'YouTube',
  'Gemini',
  'WhatsApp',
  'TikTok',
  'Cốc Cốc',
  'Nhã Nam',
  'WaveSurfer',
  'Chart.js',
  'Mermaid',
  'AirPrint',
  'Wi-Fi',
  'DOCX',
  'XLSX',
  'EPUB',
  'WebP',
  'HTML',
  'JSON',
  'PDF',
  'SVG',
  'PNG',
  'JPG',
  'MP3',
  'MP4',
  'OCR',
  'AQI',
  'PM2.5',
  'RSI',
  'UV',
  'QR',
  'AI',
];

const PREFERRED_OLLAMA_MODELS = [
  /^qwen2\.5:7b/i,
  /^qwen2\.5:14b/i,
  /^qwen2\.5:3b/i,
  /^qwen2\.5/i,
  /^gemma3:12b/i,
  /^gemma3:4b/i,
  /^gemma3/i,
  /^qwen3/i,
  /^llama3/i,
];

const BI_STUDIO_GLOSSARY = `
Fixed terminology for "Bi Novel Studio" UI localization:
- Keep exact brand names untouched: Bi, Bi Novel Studio, ĐăngLovePDF, ĐăngScammer, ĐăngLườiChépTay, Mai Hải Đăng, Đăng, Story Bible, AutoTester, Pomodoro, VietQR, Gemini, YouTube.
- Chương = Chapter (en) / 章节 (zh-CN) / 章節 (zh-TW) / 챕터 (ko) / 章 (ja)
- Bản thảo = Manuscript (en) / 手稿 (zh-CN) / 手稿 (zh-TW) / 원고 (ko) / 原稿 (ja)
- Phục bút = Foreshadowing / Clue (en) / 伏笔 (zh-CN) / 伏筆 (zh-TW) / 복선 (ko) / 伏線 (ja)
- Tác giả = Author (en) / 作者 (zh-CN) / 作者 (zh-TW) / 작가 (ko) / 作者 (ja)
- Bác sĩ App = App Doctor (en) / 应用医生 (zh-CN) / 應用醫生 (zh-TW) / 앱 닥터 (ko) / アプリ診断 (ja)
- Chế độ = Mode (en) / 模式 (zh-CN) / 模式 (zh-TW) / 모드 (ko) / モード (ja)
- Kho lưu trữ = Vault (en) / 资料库 (zh-CN) / 資料庫 (zh-TW) / 보관함 (ko) / 保管庫 (ja)
- Use natural, concise native UI phrasing suitable for everyday students & writers.
- NEVER modify or drop placeholders like [[T0]], [[V0]], [[E0]], [[B0]], $1, or HTML tags.
`.trim();

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const LEADING_EMOJI_RE =
  /^((?:[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\u200D]|[\u{1F1E6}-\u{1F1FF}]{2})+\s*)/u;
const TRAILING_EMOJI_RE =
  /(\s*(?:[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\u200D]|[\u{1F1E6}-\u{1F1FF}]{2})+)$/u;
const INLINE_EMOJI_RE =
  /(?:[\u{1F1E6}-\u{1F1FF}]{2}|[\p{Extended_Pictographic}\u2600-\u27BF](?:\uFE0F|\u200D[\p{Extended_Pictographic}\u2600-\u27BF])*)/gu;
const HTML_TAG_RE = /<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s+[^>]*)?\/?>/g;
const VARIABLE_RE = /\$\{[^}]+\}|\{\{[^}]+\}\}|\$[1-9]\d?|%[sdif]|\{\d+\}|__EXPR__/g;

const BRAND_PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${PROTECTED_BRANDS.map(escapeRegex).join('|')}|Đăng|Bi)(?![\\p{L}\\p{N}])`,
  'gu'
);

/**
 * Lá chắn đóng băng Emoji, biến $1/${...}, thẻ HTML và tên thương hiệu trước khi dịch.
 */
export function protectTokens(rawText) {
  let text = String(rawText ?? '');
  let leadPrefix = '';
  let trailSuffix = '';

  const leadMatch = text.match(LEADING_EMOJI_RE);
  if (leadMatch) {
    leadPrefix = leadMatch[1];
    text = text.slice(leadPrefix.length);
  }

  const trailMatch = text.match(TRAILING_EMOJI_RE);
  if (trailMatch && trailMatch[1].length < text.length) {
    trailSuffix = trailMatch[1];
    text = text.slice(0, text.length - trailSuffix.length);
  }

  const tokens = new Map();
  let counters = { T: 0, V: 0, E: 0, B: 0 };

  const mask = (prefix, regex) => {
    text = text.replace(regex, (m) => {
      const id = `[[${prefix}${counters[prefix]++}]]`;
      tokens.set(id, m);
      return id;
    });
  };

  mask('T', HTML_TAG_RE);
  mask('V', VARIABLE_RE);
  mask('E', INLINE_EMOJI_RE);
  mask('B', BRAND_PATTERN);

  return {
    original: String(rawText ?? ''),
    maskedBody: text,
    leadPrefix,
    trailSuffix,
    tokens,
  };
}

/**
 * Khôi phục nguyên vẹn các token đã đóng băng và kiểm tra tính toàn vẹn.
 */
export function restoreTokens(translatedBody, shield) {
  let out = String(translatedBody ?? '').trim();
  const missingTokens = [];

  // Khôi phục chịu lỗi khoảng trắng quanh dấu ngoặc (thường gặp với SentencePiece/NLLB)
  out = out.replace(/\[\[\s*([TVEB])\s*(\d+)\s*\]\]/gi, (_, prefix, idx) => {
    const key = `[[${prefix.toUpperCase()}${idx}]]`;
    return shield.tokens.has(key) ? shield.tokens.get(key) : _;
  });

  // Kiểm tra các token còn sót chưa được trả lại
  for (const [id, orig] of shield.tokens.entries()) {
    if (!out.includes(orig)) {
      missingTokens.push({ id, orig });
    }
  }

  // Giữ đúng khoảng trắng sau emoji đầu dòng nếu bản gốc có
  let full = `${shield.leadPrefix}${out}${shield.trailSuffix}`;
  // Dọn khoảng trắng đôi thừa
  full = full.replace(/[ \t]{2,}/g, ' ').trim();

  return {
    text: full,
    missingTokens,
  };
}

/**
 * Chuẩn hóa chữ & từ vựng Phồn thể Đài Loan chuẩn (VD: 软件->軟體, 网络->網路, 文件->檔案)
 * có bảo vệ token/thương hiệu nguyên vẹn.
 */
export function normalizeToTaiwanTraditional(text) {
  if (typeof text !== 'string' || !text.trim()) return text;
  const shield = protectTokens(text);
  // Chuyển qua cả cn->twp lẫn t->twp để xử lý tốt cả nguồn Giản thể và Phồn thể phổ thông
  const step1 = cnToTwp(shield.maskedBody);
  const step2 = tToTwp(step1);
  return restoreTokens(step2, shield).text;
}

/**
 * Tự động dò Ollama cục bộ (`http://127.0.0.1:11434/api/tags`).
 */
export async function probeOllama(host = OLLAMA_HOST) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);
  try {
    const res = await fetch(`${host}/api/tags`, { signal: controller.signal });
    if (!res.ok) {
      return { available: false, host, models: [], recommendedModel: null, reason: `HTTP ${res.status}` };
    }
    const data = await res.json();
    const models = Array.isArray(data.models) ? data.models.map((m) => m.name).filter(Boolean) : [];
    let recommendedModel = null;
    for (const rx of PREFERRED_OLLAMA_MODELS) {
      const hit = models.find((name) => rx.test(name));
      if (hit) {
        recommendedModel = hit;
        break;
      }
    }
    if (!recommendedModel && models.length > 0) recommendedModel = models[0];
    return {
      available: models.length > 0,
      running: true,
      host,
      models,
      recommendedModel,
      reason: models.length > 0 ? 'ready' : 'Ollama đang chạy nhưng chưa kéo model nào (chạy: ollama pull qwen2.5:7b)',
    };
  } catch (err) {
    return {
      available: false,
      running: false,
      host,
      models: [],
      recommendedModel: null,
      reason: err?.name === 'AbortError' ? 'Timeout kết nối Ollama (127.0.0.1:11434)' : 'Chưa cài hoặc chưa bật Ollama cục bộ',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Kiểm tra trạng thái bộ nhớ đệm ONNX cục bộ của Lõi 2 (NLLB-200).
 */
export function getNllbStatus() {
  const cachedExists =
    fs.existsSync(MODEL_CACHE_DIR) &&
    fs.readdirSync(MODEL_CACHE_DIR).some((n) => /xenova|nllb/i.test(n));
  return {
    available: true,
    modelId: NLLB_MODEL_ID,
    cacheDir: MODEL_CACHE_DIR,
    cachedLocally: cachedExists,
    loadedInMemory: Boolean(cachedNllbPipeline),
  };
}

// ============================================================================
// LÕI 1: OLLAMA LOCAL LLM (qwen2.5:7b / qwen2.5:3b / gemma3)
// ============================================================================
async function translateBatchWithOllama({
  items,
  targetLangs,
  model,
  host = OLLAMA_HOST,
  signal,
  onProgress,
}) {
  const results = {};
  const batchSize = 8;
  const total = items.length;
  let completed = 0;

  for (let start = 0; start < items.length; start += batchSize) {
    if (signal?.aborted) throw new Error('CANCELLED');
    const chunk = items.slice(start, start + batchSize);

    const shields = chunk.map((it) => protectTokens(it.key));
    const payloadObj = {};
    chunk.forEach((it, idx) => {
      payloadObj[String(idx)] = {
        vi: shields[idx].maskedBody,
        ctx: it.context || 'UI label',
      };
    });

    const langListStr = targetLangs.join(', ');
    const systemPrompt = [
      'You are an expert UI/UX software localizer translating Vietnamese UI strings for "Bi Novel Studio".',
      BI_STUDIO_GLOSSARY,
      `Translate every entry into these exact target language codes: [${langListStr}].`,
      'Return ONLY a valid JSON object where each top-level key is the entry index ("0", "1", ...), and its value is an object mapping each target language code to the translated string.',
      'Preserve every placeholder token like [[T0]], [[V0]], [[E0]], [[B0]] verbatim.',
    ].join('\n');

    onProgress?.({
      stage: 'translating',
      engine: 'ollama',
      model,
      current: completed,
      total,
      percent: Math.round((completed / Math.max(1, total)) * 100),
      currentKey: chunk[0].key,
    });

    const res = await fetch(`${host}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        model,
        stream: false,
        format: 'json',
        options: { temperature: 0.15 },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: JSON.stringify(payloadObj) },
        ],
      }),
    });

    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      throw new Error(`Ollama HTTP ${res.status}: ${errTxt.slice(0, 200)}`);
    }

    const data = await res.json();
    const rawContent = data?.message?.content || '{}';
    let parsed = {};
    try {
      parsed = JSON.parse(rawContent);
    } catch (_e) {
      const m = rawContent.match(/\{[\s\S]*\}/);
      if (m) parsed = JSON.parse(m[0]);
    }

    chunk.forEach((it, idx) => {
      const row = parsed[String(idx)] || {};
      const shield = shields[idx];
      const outLangs = {};
      const warnings = [];

      for (const lang of targetLangs) {
        let rawTr = typeof row[lang] === 'string' ? row[lang] : '';
        if (!rawTr && lang === 'zh-TW' && typeof row['zh-CN'] === 'string') {
          rawTr = row['zh-CN'];
        }
        if (rawTr) {
          const restored = restoreTokens(rawTr, shield);
          let finalVal = restored.text;
          if (lang === 'zh-TW') {
            finalVal = normalizeToTaiwanTraditional(finalVal);
          }
          outLangs[lang] = finalVal;
          if (restored.missingTokens.length > 0) {
            warnings.push(`${lang}: thiếu token ${restored.missingTokens.map((t) => t.orig).join(', ')}`);
          }
        }
      }

      results[it.key] = { translations: outLangs, warnings };
    });

    completed += chunk.length;
    onProgress?.({
      stage: 'translating',
      engine: 'ollama',
      model,
      current: completed,
      total,
      percent: Math.round((completed / Math.max(1, total)) * 100),
      currentKey: chunk[chunk.length - 1].key,
    });
  }

  return results;
}

// ============================================================================
// LÕI 2: @huggingface/transformers (Xenova/nllb-200-distilled-600M ONNX)
// ============================================================================
let cachedNllbPipeline = null;

async function getNllbPipeline(onProgress) {
  if (cachedNllbPipeline) return cachedNllbPipeline;

  fs.mkdirSync(MODEL_CACHE_DIR, { recursive: true });
  onProgress?.({
    stage: 'loading_model',
    engine: 'nllb',
    model: NLLB_MODEL_ID,
    current: 0,
    total: 100,
    percent: 2,
    message: `Đang nạp mô hình ONNX cục bộ (${NLLB_MODEL_ID})... Lần đầu sẽ tự tải về .cache/ (~600MB) rồi chạy 100% Offline.`,
  });

  const { pipeline, env } = await import('@huggingface/transformers');
  env.cacheDir = MODEL_CACHE_DIR;
  env.allowLocalModels = true;
  env.allowRemoteModels = true;

  cachedNllbPipeline = await pipeline('translation', NLLB_MODEL_ID, {
    dtype: 'q8',
    progress_callback: (info) => {
      if (info && typeof info.progress === 'number') {
        onProgress?.({
          stage: 'loading_model',
          engine: 'nllb',
          model: NLLB_MODEL_ID,
          current: Math.round(info.progress),
          total: 100,
          percent: Math.min(99, Math.round(info.progress)),
          message: `Đang tải/nạp tệp mô hình: ${info.file || NLLB_MODEL_ID} (${Math.round(info.progress)}%)`,
        });
      }
    },
  });

  return cachedNllbPipeline;
}

async function translateBatchWithNllb({
  items,
  targetLangs,
  signal,
  onProgress,
}) {
  const translator = await getNllbPipeline(onProgress);
  const results = {};

  // Nếu có cả zh-CN và zh-TW, ta có thể dịch zho_Hant trực tiếp rồi chuẩn hóa opencc twp
  const totalSteps = items.length * targetLangs.length;
  let stepDone = 0;

  for (const item of items) {
    if (signal?.aborted) throw new Error('CANCELLED');
    const shield = protectTokens(item.key);
    const outLangs = {};
    const warnings = [];

    for (const lang of targetLangs) {
      if (signal?.aborted) throw new Error('CANCELLED');
      const tgtCode = LANG_META[lang]?.nllb;
      if (!tgtCode) continue;

      onProgress?.({
        stage: 'translating',
        engine: 'nllb',
        model: NLLB_MODEL_ID,
        current: stepDone,
        total: totalSteps,
        percent: Math.round((stepDone / Math.max(1, totalSteps)) * 100),
        currentKey: item.key,
        currentLang: lang,
      });

      let translatedText = '';
      if (!shield.maskedBody.trim()) {
        translatedText = '';
      } else {
        const out = await translator(shield.maskedBody, {
          src_lang: 'vie_Latn',
          tgt_lang: tgtCode,
          max_new_tokens: 256,
        });
        translatedText = Array.isArray(out) ? out[0]?.translation_text || '' : out?.translation_text || '';
      }

      const restored = restoreTokens(translatedText, shield);
      let finalVal = restored.text;
      if (lang === 'zh-TW') {
        finalVal = normalizeToTaiwanTraditional(finalVal);
      }
      outLangs[lang] = finalVal;
      if (restored.missingTokens.length > 0) {
        warnings.push(`${lang}: thiếu token ${restored.missingTokens.map((t) => t.orig).join(', ')}`);
      }

      stepDone++;
    }

    results[item.key] = { translations: outLangs, warnings };
  }

  onProgress?.({
    stage: 'done',
    engine: 'nllb',
    model: NLLB_MODEL_ID,
    current: totalSteps,
    total: totalSteps,
    percent: 100,
  });

  return results;
}

/**
 * Cổng dịch thống nhất: tự chọn Lõi 1 (Ollama) nếu có hoặc dùng Lõi 2 (NLLB-200 ONNX).
 */
export async function translateOffline({
  items,
  targetLangs = LANG_CODES,
  engine = 'auto', // 'auto' | 'ollama' | 'nllb'
  ollamaModel = null,
  signal = null,
  onProgress = null,
}) {
  if (!Array.isArray(items) || items.length === 0) {
    return { engineUsed: engine, modelUsed: null, results: {} };
  }

  let selectedEngine = engine;
  let chosenOllamaModel = ollamaModel;

  if (selectedEngine === 'auto' || selectedEngine === 'ollama') {
    const probe = await probeOllama();
    if (probe.available) {
      selectedEngine = 'ollama';
      chosenOllamaModel = chosenOllamaModel || probe.recommendedModel;
    } else if (selectedEngine === 'ollama') {
      throw new Error(`Không thể dùng Lõi 1 (Ollama): ${probe.reason}`);
    } else {
      selectedEngine = 'nllb';
    }
  }

  if (selectedEngine === 'ollama') {
    const results = await translateBatchWithOllama({
      items,
      targetLangs,
      model: chosenOllamaModel,
      signal,
      onProgress,
    });
    return {
      engineUsed: 'ollama',
      modelUsed: chosenOllamaModel,
      results,
    };
  }

  const results = await translateBatchWithNllb({
    items,
    targetLangs,
    signal,
    onProgress,
  });
  return {
    engineUsed: 'nllb',
    modelUsed: NLLB_MODEL_ID,
    results,
  };
}
