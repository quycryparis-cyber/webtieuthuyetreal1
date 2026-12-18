#!/usr/bin/env node
/**
 * ============================================================================
 * QUÉT PHÂN TÍCH CÚ PHÁP 3 NHÓM BIỂU TƯỢNG PICTOGRAPHIC & TRÍCH XUẤT TOOL REGISTRY
 * (scripts/clean-ui-pictographics-ast.mjs)
 * ============================================================================
 * Sinh 2 tệp sự thật cho Wave 1 & Wave 2:
 *  1. `scripts/tests/ast_predicate_audit.json`:
 *     - Nhóm A (`exempt_regex_or_nlp`): các dòng chứa RegExp literal hoặc kho ngữ liệu NLP/từ vựng.
 *     - Nhóm B (`danger_predicates`): các dòng có `.includes`, `.startsWith`, `.endsWith`,
 *       `.indexOf`, `.split`, `===`, `!==`, `case ` chứa ký tự `Extended_Pictographic`
 *       (CẤM xóa mù nếu chưa đổi điều kiện sang `dataset` / mã trạng thái!).
 *     - Nhóm C (`safe_ui_literals_by_file`): thống kê số dòng chuỗi UI thuần túy có thể làm sạch an toàn.
 *  2. `scripts/tests/tool_registry_manifest.json`:
 *     - Trích xuất chính xác toàn bộ danh sách mã công cụ (Tool IDs) của Cụm 3 ĐăngLovePDF
 *       và Mod 52 ĐăngScammer để khóa kiểm định bao phủ 1-đối-1.
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const PICTO_RE = /\p{Extended_Pictographic}/u;
const EXCLUDED_DIRS = new Set(['node_modules', 'dist-app', '.git', 'vendor', 'android', 'ios', 'release']);
const NLP_EXEMPT_FILES = new Set([
  'modules/lang-learning/data/syncedUiVocabManifest.js',
  'i18n_lang_en.js',
  'i18n_lang_ja.js',
  'i18n_lang_ko.js',
  'i18n_lang_zh_cn.js',
  'i18n_lang_zh_tw.js',
]);

function walkJsAndHtml(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.isDirectory()) {
      if (EXCLUDED_DIRS.has(ent.name) || ent.name.startsWith('.')) continue;
      walkJsAndHtml(path.join(dir, ent.name), out);
    } else if (/\.(?:js|html)$/i.test(ent.name)) {
      out.push(path.join(dir, ent.name));
    }
  }
  return out;
}

const files = walkJsAndHtml(ROOT);
const exemptRegexOrNlp = [];
const dangerPredicates = [];
const safeUiCounts = {};

const PREDICATE_RE = /(?:\.(?:includes|startsWith|endsWith|indexOf|split|replace)\s*\(|===|!==|\bcase\s+['"`])/;
const REGEX_LINE_RE = /(?:new\s+RegExp\s*\(|\/[^/\n]+\/[gimsuy]*\.(?:test|exec)\s*\(|DECORATIVE_|EMOJI_RE|PICTO_RE)/;

for (const full of files) {
  const rel = path.relative(ROOT, full).replace(/\\/g, '/');
  if (rel.startsWith('autotester/') || rel.startsWith('scripts/')) continue;
  const content = fs.readFileSync(full, 'utf8');
  if (!PICTO_RE.test(content)) continue;

  if (NLP_EXEMPT_FILES.has(rel)) {
    exemptRegexOrNlp.push({ file: rel, reason: 'nlp_or_i18n_dictionary_pack' });
    continue;
  }

  const lines = content.split(/\r?\n/);
  let safeCount = 0;
  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx];
    if (!PICTO_RE.test(line)) continue;
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*') || trimmed.startsWith('<!--')) {
      continue;
    }
    if (REGEX_LINE_RE.test(trimmed)) {
      exemptRegexOrNlp.push({ file: rel, line: idx + 1, snippet: trimmed.slice(0, 120) });
    } else if (PREDICATE_RE.test(trimmed)) {
      dangerPredicates.push({ file: rel, line: idx + 1, snippet: trimmed.slice(0, 140) });
    } else {
      safeCount += 1;
    }
  }
  if (safeCount > 0) safeUiCounts[rel] = safeCount;
}

// Trích xuất Tool IDs của Mod 46 (ĐăngLovePDF) và Mod 52 (ĐăngScammer)
function extractToolIdsFromSource(relFiles, filterFn) {
  const found = new Map();
  for (const rel of relFiles) {
    const p = path.join(ROOT, rel);
    if (!fs.existsSync(p)) continue;
    const src = fs.readFileSync(p, 'utf8');
    const re = /\{\s*id:\s*['"]([a-z0-9_]+)['"]\s*,\s*(?:groupId:\s*['"]([a-z0-9_]+)['"]\s*,\s*)?(?:icon:\s*['"][^'"]*['"]\s*,\s*)?(?:name|title):\s*['"]([^'"]+)['"]/gi;
    let m;
    while ((m = re.exec(src)) !== null) {
      const id = m[1];
      const name = m[3];
      if (filterFn && !filterFn(id, name, rel)) continue;
      if (!found.has(id)) {
        found.set(id, { id, name, source: rel });
      }
    }
  }
  return Array.from(found.values());
}

const pdfTools = extractToolIdsFromSource(
  [
    'mod46_danglovepdf_and_doc_converter.js',
    'mod46b_danglovepdf_pro_engines.js',
    'mod46c_danglovepdf_studio_editor_and_viewer.js',
  ],
  (id) => !['organize', 'convert', 'ebook_study', 'forms_sign', 'ocr_ai', 'optimize_repair', 'security', 'all'].includes(id)
);

const scammerTools = extractToolIdsFromSource(
  ['mod52_dangscammer_camscanner_studio.js'],
  (id) =>
    !['g1_capture', 'g2_import', 'g3_convert', 'g4_edit', 'g5_smart', 'original', 'magic_pro', 'bw_sharp', 'gray_soft', 'warm_book', 'remove_shadow'].includes(id)
);

fs.mkdirSync(path.join(ROOT, 'scripts', 'tests'), { recursive: true });

const auditOutPath = path.join(ROOT, 'scripts', 'tests', 'ast_predicate_audit.json');
fs.writeFileSync(
  auditOutPath,
  `${JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      dangerPredicateCount: dangerPredicates.length,
      exemptRegexOrNlpCount: exemptRegexOrNlp.length,
      totalFilesWithSafeUiPictographs: Object.keys(safeUiCounts).length,
      dangerPredicates,
      exemptRegexOrNlp: exemptRegexOrNlp.slice(0, 120),
      safeUiCounts,
    },
    null,
    2
  )}\n`,
  'utf8'
);

const manifestOutPath = path.join(ROOT, 'scripts', 'tests', 'tool_registry_manifest.json');
fs.writeFileSync(
  manifestOutPath,
  `${JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      dangLovePdfToolCount: pdfTools.length,
      dangScammerToolCount: scammerTools.length,
      dangLovePdfTools: pdfTools,
      dangScammerTools: scammerTools,
    },
    null,
    2
  )}\n`,
  'utf8'
);

console.log(
  JSON.stringify(
    {
      ok: true,
      dangerPredicates: dangerPredicates.length,
      safeUiFiles: Object.keys(safeUiCounts).length,
      dangLovePdfToolCount: pdfTools.length,
      dangScammerToolCount: scammerTools.length,
    },
    null,
    2
  )
);
