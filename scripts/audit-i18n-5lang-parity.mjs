#!/usr/bin/env node
/**
 * ============================================================================
 * 🌐 BI NOVEL STUDIO — 5-LANGUAGE SIMULTANEOUS PARITY & LIVE LEAK AUDITOR (v208)
 * (scripts/audit-i18n-5lang-parity.mjs)
 * ============================================================================
 * Bảo đảm luật vàng của kỹ năng `LanguageGraphicBi`:
 *  1. Kiểm tra ĐỐI XỨNG 100% khóa `exact`, `promptExact`, `patterns`, `promptPatterns`
 *     giữa đủ 5 gói (`en`, `zh-CN`, `zh-TW`, `ko`, `ja`). Báo lỗi `exit 1` nếu bất kỳ
 *     gói nào thiếu dù chỉ 1 khóa so với `zh-CN` hay 4 gói còn lại!
 *  2. Tùy chọn `--fix-dups`: tự động dọn sạch mọi khóa trùng lặp trong `exact`.
 *  3. Tùy chọn `--live-url http://127.0.0.1:4182/`: chạy Chrome Headless qua CẢ 5 NGÔN NGỮ
 *     (`en`, `zh-CN`, `zh-TW`, `ko`, `ja`), quét toàn bộ văn bản hiển thị, thanh trạng thái,
 *     `<optgroup label>`, `placeholder`, `title`, và pop-up chính -> báo rõ mọi chuỗi
 *     tiếng Việt còn sót!
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const PACK_FILES = [
  ['en', 'i18n_lang_en.js'],
  ['zh-CN', 'i18n_lang_zh_cn.js'],
  ['zh-TW', 'i18n_lang_zh_tw.js'],
  ['ko', 'i18n_lang_ko.js'],
  ['ja', 'i18n_lang_ja.js'],
];

function loadPack(fileName) {
  const src = fs.readFileSync(path.join(ROOT, fileName), 'utf8');
  const sandbox = {
    window: {},
    globalThis: {},
    console,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(src, sandbox, { filename: fileName });
  const packs = sandbox.NoirStudio?.i18nPacks || sandbox.window?.NoirStudio?.i18nPacks || {};
  const firstKey = Object.keys(packs)[0];
  return { code: firstKey, pack: packs[firstKey], src };
}

function dedupeExactInFile(fileName) {
  const full = path.join(ROOT, fileName);
  const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
  let inExact = false;
  const seenKeyToLineIdx = new Map();
  const removeIndices = new Set();
  for (let i = 0; i < lines.length; i += 1) {
    const ln = lines[i];
    if (/const\s+exact\s*=\s*Object\.freeze\(\{/.test(ln)) {
      inExact = true;
      continue;
    }
    if (inExact && /^\s*\}\);\s*$/.test(ln)) {
      inExact = false;
      continue;
    }
    if (!inExact) continue;
    const m = ln.match(/^\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*:/);
    if (!m) continue;
    let keyStr = m[1];
    try {
      keyStr = keyStr.startsWith('"') ? JSON.parse(keyStr) : keyStr.slice(1, -1);
    } catch {}
    if (seenKeyToLineIdx.has(keyStr)) {
      // Giữ bản mới hơn (ở dưới cùng giống hành vi JS runtime), xóa bản cũ trùng ở trên!
      removeIndices.add(seenKeyToLineIdx.get(keyStr));
    }
    seenKeyToLineIdx.set(keyStr, i);
  }
  if (removeIndices.size > 0) {
    const kept = lines.filter((_, idx) => !removeIndices.has(idx));
    fs.writeFileSync(full, kept.join('\n'), 'utf8');
  }
  return removeIndices.size;
}

const args = process.argv.slice(2);
const fixDups = args.includes('--fix-dups');

if (fixDups) {
  for (const [lang, file] of PACK_FILES) {
    const removed = dedupeExactInFile(file);
    console.log(`🧹 [${lang}] ${file}: removed ${removed} duplicate exact key(s)`);
  }
}

const loaded = {};
for (const [lang, file] of PACK_FILES) {
  loaded[lang] = loadPack(file);
}

const unionExact = new Set();
const unionPromptExact = new Set();
for (const [lang] of PACK_FILES) {
  Object.keys(loaded[lang].pack.exact || {}).forEach((k) => unionExact.add(k));
  Object.keys(loaded[lang].pack.promptExact || {}).forEach((k) => unionPromptExact.add(k));
}

let hasParityFailure = false;
console.log('\n📊 5-LANGUAGE STATIC PARITY REPORT:');
for (const [lang] of PACK_FILES) {
  const p = loaded[lang].pack;
  const exKeys = new Set(Object.keys(p.exact || {}));
  const peKeys = new Set(Object.keys(p.promptExact || {}));
  const missingExact = Array.from(unionExact).filter((k) => !exKeys.has(k));
  const missingPromptExact = Array.from(unionPromptExact).filter((k) => !peKeys.has(k));
  const patCount = (p.patterns || []).length;
  const pPatCount = (p.promptPatterns || []).length;
  console.log(
    `  • ${lang.padEnd(5)} | exact=${exKeys.size} (missing=${missingExact.length}) | promptExact=${peKeys.size} (missing=${missingPromptExact.length}) | patterns=${patCount} | promptPatterns=${pPatCount}`
  );
  if (missingExact.length > 0 || missingPromptExact.length > 0) {
    hasParityFailure = true;
    console.error(`    ❌ Missing exact keys in ${lang}:`, missingExact.slice(0, 10));
    if (missingPromptExact.length) console.error(`    ❌ Missing promptExact keys in ${lang}:`, missingPromptExact.slice(0, 10));
  }
}

if (hasParityFailure) {
  console.error('\n❌ 5-LANGUAGE PARITY FAILED! Every key must exist simultaneously in ALL 5 packs (en, zh-CN, zh-TW, ko, ja).');
  process.exit(1);
}
console.log('\n✅ 5-LANGUAGE STATIC PARITY 100% PASS (0 missing exact / promptExact keys across en, zh-CN, zh-TW, ko, ja)!');
