/**
 * ============================================================================
 * 📦 PACKS LOADER: scripts/local-i18n-studio/packsLoader.mjs
 * ============================================================================
 * Nạp an toàn 5 tệp ngôn ngữ `i18n_lang_*.js` trong sandbox Node `vm` và trích
 * xuất luôn các luật regex động tích hợp trong `mod30` để scanner đối chiếu
 * khớp 100% hành vi runtime của `NS.i18n.translateText()`.
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { types as utilTypes } from 'node:util';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const STUDIO_DIR = __dirname;
export const CODE_ROOT = path.resolve(__dirname, '..', '..');

export const LANG_CODES = Object.freeze(['en', 'zh-CN', 'zh-TW', 'ko', 'ja']);

export const LANG_META = Object.freeze({
  en: { file: 'i18n_lang_en.js', label: 'English (EN)', flag: '🇺🇸', nllb: 'eng_Latn' },
  'zh-CN': { file: 'i18n_lang_zh_cn.js', label: '简体中文 (zh-CN)', flag: '🇨🇳', nllb: 'zho_Hans' },
  'zh-TW': { file: 'i18n_lang_zh_tw.js', label: '繁體中文 (zh-TW)', flag: '🇹🇼', nllb: 'zho_Hant' },
  ko: { file: 'i18n_lang_ko.js', label: '한국어 (KO)', flag: '🇰🇷', nllb: 'kor_Hang' },
  ja: { file: 'i18n_lang_ja.js', label: '日本語 (JA)', flag: '🇯🇵', nllb: 'jpn_Jpan' },
});

export function normalizeUiText(raw) {
  return String(raw ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Trích xuất các biểu thức regex động nằm bên trong `translateText()` của mod30
 * (các câu lệnh `norm.match(/^...$/)`) để scanner không báo nhầm các chuỗi động
 * đã được mod30 xử lý sẵn.
 */
function extractMod30InlineRegexes(codeRoot) {
  const mod30Path = path.join(codeRoot, 'mod30_master_bootloader_and_integrity_guard.js');
  if (!fs.existsSync(mod30Path)) return [];
  const src = fs.readFileSync(mod30Path, 'utf8');
  const startIdx = src.indexOf('translateText(rawText');
  const endIdx = src.indexOf('if (Array.isArray(pack.patterns))', startIdx > 0 ? startIdx : 0);
  if (startIdx < 0 || endIdx < 0) return [];
  const slice = src.slice(startIdx, endIdx);
  const regexes = [];
  const reFinder = /norm\.match\(\s*(\/(?:\\.|[^\/\r\n])+\/[gimsuy]*)\s*\)/g;
  let m;
  while ((m = reFinder.exec(slice)) !== null) {
    try {
      const lit = m[1];
      const lastSlash = lit.lastIndexOf('/');
      const body = lit.slice(1, lastSlash);
      const flags = lit.slice(lastSlash + 1);
      regexes.push(new RegExp(body, flags));
    } catch (_e) {
      // Ignore unparseable edge regex
    }
  }
  return regexes;
}

/**
 * Nạp toàn bộ 5 gói ngôn ngữ từ đĩa vào sandbox `vm` sạch.
 */
export function loadAllPacks(codeRoot = CODE_ROOT) {
  const sandbox = {
    window: null,
    globalThis: null,
    NoirStudio: { i18nPacks: {} },
    console,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const packFilePaths = {};
  for (const code of LANG_CODES) {
    const fileName = LANG_META[code].file;
    const fullPath = path.join(codeRoot, fileName);
    packFilePaths[code] = fullPath;
    const codeText = fs.readFileSync(fullPath, 'utf8');
    vm.runInNewContext(codeText, sandbox, { filename: fileName });
  }

  const packs = {};
  const lowerExactMaps = {};
  const stats = {};

  for (const code of LANG_CODES) {
    const pack = sandbox.NoirStudio.i18nPacks[code];
    if (!pack) {
      throw new Error(`Không nạp được gói ngôn ngữ "${code}" từ ${packFilePaths[code]}`);
    }
    packs[code] = pack;

    const lowerMap = Object.create(null);
    const exactObj = pack.exact || {};
    for (const [k, v] of Object.entries(exactObj)) {
      const lk = normalizeUiText(k).toLowerCase();
      if (lk && !Object.prototype.hasOwnProperty.call(lowerMap, lk)) {
        lowerMap[lk] = { key: k, value: v };
      }
    }
    lowerExactMaps[code] = lowerMap;

    stats[code] = {
      file: LANG_META[code].file,
      exactCount: Object.keys(exactObj).length,
      promptExactCount: Object.keys(pack.promptExact || {}).length,
      patternsCount: Array.isArray(pack.patterns) ? pack.patterns.length : 0,
      promptPatternsCount: Array.isArray(pack.promptPatterns) ? pack.promptPatterns.length : 0,
    };
  }

  const mod30Regexes = extractMod30InlineRegexes(codeRoot);

  return {
    codeRoot,
    packs,
    packFilePaths,
    lowerExactMaps,
    mod30Regexes,
    stats,
  };
}

/**
 * Kiểm tra một chuỗi nguồn tiếng Việt có được 1 gói ngôn ngữ cụ thể dịch hay không
 * (khớp chính xác logic của `NS.i18n.translateText` + `translatePromptFrame`).
 */
export function matchInPack(rawText, langCode, loaded) {
  const pack = loaded.packs[langCode];
  if (!pack) return { matched: false, via: 'none', value: null };

  const core = String(rawText ?? '').trim();
  const norm = normalizeUiText(core);
  if (!norm) return { matched: true, via: 'empty', value: '' };

  const exactMap = pack.exact || {};
  if (Object.prototype.hasOwnProperty.call(exactMap, core)) {
    return { matched: true, via: 'exact', value: exactMap[core], key: core };
  }
  if (Object.prototype.hasOwnProperty.call(exactMap, norm)) {
    return { matched: true, via: 'exact-norm', value: exactMap[norm], key: norm };
  }

  const lowerNorm = norm.toLowerCase();
  const lowerHit = loaded.lowerExactMaps[langCode]?.[lowerNorm];
  if (lowerHit) {
    return { matched: true, via: 'exact-lower', value: lowerHit.value, key: lowerHit.key };
  }

  const promptExact = pack.promptExact || {};
  if (Object.prototype.hasOwnProperty.call(promptExact, core)) {
    return { matched: true, via: 'promptExact', value: promptExact[core], key: core };
  }
  if (Object.prototype.hasOwnProperty.call(promptExact, norm)) {
    return { matched: true, via: 'promptExact', value: promptExact[norm], key: norm };
  }

  for (const rx of loaded.mod30Regexes) {
    rx.lastIndex = 0;
    if (rx.test(norm)) {
      return { matched: true, via: 'mod30-dynamic', value: null };
    }
  }

  if (Array.isArray(pack.patterns)) {
    for (const rule of pack.patterns) {
      if (!rule || !utilTypes.isRegExp(rule[0])) continue;
      rule[0].lastIndex = 0;
      if (rule[0].test(norm)) {
        return { matched: true, via: 'pattern', value: null };
      }
    }
  }

  if (Array.isArray(pack.promptPatterns)) {
    for (const rule of pack.promptPatterns) {
      if (!rule || !utilTypes.isRegExp(rule[0])) continue;
      rule[0].lastIndex = 0;
      if (rule[0].test(norm)) {
        return { matched: true, via: 'promptPattern', value: null };
      }
    }
  }

  return { matched: false, via: 'none', value: null };
}

/**
 * Kiểm tra độ phủ của một chuỗi tiếng Việt trên cả 5 ngôn ngữ.
 */
export function checkCoverageAllLangs(rawText, loaded) {
  const coveredBy = [];
  const missingIn = [];
  const values = {};
  const viaMap = {};

  for (const code of LANG_CODES) {
    const res = matchInPack(rawText, code, loaded);
    viaMap[code] = res.via;
    values[code] = res.value ?? null;
    if (res.matched) {
      coveredBy.push(code);
    } else {
      missingIn.push(code);
    }
  }

  return {
    fullyCovered: missingIn.length === 0,
    coveredBy,
    missingIn,
    values,
    viaMap,
  };
}
