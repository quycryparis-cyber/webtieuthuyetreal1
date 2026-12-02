#!/usr/bin/env node
/**
 * ============================================================================
 * 🔍 BỘ QUÉT CHỖ CHƯA DỊCH TOÀN DỰ ÁN: scripts/local-i18n-studio/scanner.mjs
 * ============================================================================
 * - Dùng `acorn` (AST parser) + bộ phân tích HTML quét toàn bộ:
 *   `index.html`, `danglovepdf.html`, `miscFunHub.js`, `mod01`→`mod54`, `modules/**\/*.js`
 *   (bỏ qua tuyệt đối `dist-app/`, `node_modules/`, `autotester/`, `scripts/`, comment).
 * - Đối chiếu trực tiếp với cả bảng `exact`, `promptExact`, mảng `patterns`,
 *   `promptPatterns` trong 5 tệp `i18n_lang_*.js` và các regex động của `mod30`.
 * - Kết hợp `franc` + bộ kiểm tra tập ký tự (Việt / Hanzi / Hangul / Kana) +
 *   `opencc-js` (cn -> twp) để phát hiện đủ 3 loại vấn đề:
 *     1. Chuỗi tiếng Việt chưa có bản dịch (kèm đúng tên file + số dòng).
 *     2. Lệch khóa giữa 5 tệp ngôn ngữ (EN / zh-CN / zh-TW / KO / JA).
 *     3. Bản dịch nghi ngờ sai ngôn ngữ hoặc còn sót từ tiếng Việt / Giản thể ở zh-TW.
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as acorn from 'acorn';
import { franc } from 'franc';
import * as OpenCC from 'opencc-js';
import {
  CODE_ROOT,
  LANG_CODES,
  LANG_META,
  loadAllPacks,
  normalizeUiText,
  checkCoverageAllLangs,
} from './packsLoader.mjs';

const twpConverter = OpenCC.Converter({ from: 'cn', to: 'twp' });

// Các thư mục & tệp bị loại trừ hoàn toàn khỏi phạm vi quét
const EXCLUDED_DIRS = new Set([
  'dist-app',
  'node_modules',
  'autotester',
  'scripts',
  'electron',
  'android',
  'ios',
  'release',
  '.git',
  '.github',
  '.vscode',
  'assets',
]);

const EXCLUDED_FILES = new Set([
  'noir_studio_unified.js', // file legacy cũ không dùng
  'sw.js',
  'i18n_lang_en.js',
  'i18n_lang_zh_cn.js',
  'i18n_lang_zh_tw.js',
  'i18n_lang_ko.js',
  'i18n_lang_ja.js',
]);

const TRANSLATABLE_ATTRS = new Set([
  'placeholder',
  'title',
  'aria-label',
  'data-noir-hover-title',
]);

const SKIPPED_HTML_TAGS = new Set([
  'script',
  'style',
  'noscript',
  'svg',
  'code',
  'pre',
  'template',
]);

// Ký tự dấu tiếng Việt đặc thù (không nhầm với tiếng Anh/Pháp như Cliché, Café, Résumé)
const VI_STRONG_CHAR_RE =
  /[ăâđêôơưĂÂĐÊÔƠƯằắẳẵặầấẩẫậềếểễệồốổỗộờớởỡợừứửữựạảãẻẽẹỉĩịọỏõủũụỳýỷỹỵẰẮẲẴẶẦẤẨẪẬỀẾỂỄỆỒỐỔỖỘỜỚỞỠỢỪỨỬỮỰẠẢÃẺẼẸỈĨỊỌỎÕỦŨỤỲÝỶỸỴ]/;

const VI_ALL_DIACRITIC_RE =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/;

// Từ điển tiếng Việt phổ biến có dấu đơn (à, á, è, é, ì, í, ò, ó, ù, ú, ý)
const VI_SINGLE_ACCENT_WORD_RE =
  /\b(và|của|là|có|không|từ|vào|với|các|này|đó|cho|mà|đã|sẽ|làm|xóa|tải|lưu|mở|đóng|tìm|chính|khác|mới|nhiều|tất|cả|hết|hơn|nhất|rất|nên|cần|bấm|nhấn|chọn|nhập|xem|tạo|thêm|sửa|gửi|nhận|báo|cáo|tóm|tắt|chú|thích|bài|viết|sách|trang|dòng|mục|nhóm|tính|năng|hướng|dẫn|máy|tính|nhạc|phim|ảnh|vàng|giá|bán|mua|lãi|suất|lịch|ngày|tháng|năm|giờ|phút|giây|tối|sáng|chiều|mưa|nắng|gió|khí|mát|nóng|lạnh|tốt|xấu|nhanh|chậm|nhỏ|lớn|ngắn|dài|trên|dưới|trái|phải|giữa|trong|ngoài|trước|sau)\b/i;

// Danh sách tên thương hiệu / tên riêng / địa danh / tên nhân vật mẫu được phép giữ nguyên trong bản dịch
const BRAND_PROPER_NOUN_RE =
  /(?:Bi's Novel Writing Studio|Bi Novel Studio|ĐăngLườiChépTay|ĐăngLovePDF|ĐăngScammer|Mai Hải Đăng|Hải Đăng|Đăng|Cốc Cốc|Nhã Nam|Việt Nam|Tiếng Việt|Hà Nội|Đà Nẵng|Hồ Chí Minh|TP\.?\s*HCM|Sài Gòn|Huế|Hải Phòng|Cần Thơ|Phú Quốc|Đà Lạt|Nha Trang|Vũng Tàu|Nghệ An|Thanh Hóa|Bình Dương|Đồng Nai|Việt Nam Đồng|VNĐ|Đồng|Phở|Bánh Mì|Áo Dài|Tết|VietQR|TPBank|SJC|PNJ|DOJI|Mi Hồng|Bảo Tín Minh Châu|Việt|Lịch Âm|Âm Lịch|São Paulo|Lâm Phong|Trần Minh Khôi|Minh Khôi|Lệ Băng|Bé Miu|Giáo sư Hoàng|SaLưới)/gi;

// Tên biến hằng nội bộ chứa từ điển NLP tiếng Việt / từ sáo rỗng / văn bản mẫu (không phải chuỗi UI)
const IGNORED_LEXICON_VAR_RE =
  /(?:CLICHE|LEXICON|STOPWORDS|RAG_DICTIONARY|ABBREVIATIONS|DIACRITIC_MAP|SAMPLE_DEFAULT_TEXT|DEMO_CHAPTER|MOCK_PROSE|BANNED_PHRASE|VN_NLP)/i;

// Các hàm/phương thức không bao giờ chứa chuỗi UI hiển thị cho người dùng
const IGNORED_CALL_NAMES = new Set([
  'log',
  'warn',
  'error',
  'info',
  'debug',
  'trace',
  'table',
  'group',
  'groupCollapsed',
  'groupEnd',
  'time',
  'timeEnd',
  'assert',
  'querySelector',
  'querySelectorAll',
  'getElementById',
  'getElementsByClassName',
  'getElementsByTagName',
  'closest',
  'matches',
  'addEventListener',
  'removeEventListener',
  'getAttribute',
  'removeAttribute',
  'hasAttribute',
  'getItem',
  'setItem',
  'removeItem',
  'createElement',
  'createElementNS',
  'setProperty',
  'getPropertyValue',
  'match',
  'test',
  'exec',
]);

const IGNORED_ASSIGN_PROPS = new Set([
  'className',
  'id',
  'href',
  'src',
  'type',
  'name',
  'accept',
  'rel',
  'target',
  'download',
  'method',
  'action',
  'cssText',
  'fontFamily',
  'background',
  'backgroundColor',
  'color',
  'border',
  'display',
  'transform',
  'transition',
  'gridTemplateColumns',
  'animation',
]);

export function decodeHtmlEntities(str) {
  if (!str || !str.includes('&')) return str;
  const named = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&apos;': "'",
    '&nbsp;': ' ',
    '&times;': '×',
    '&rarr;': '→',
    '&larr;': '←',
    '&uarr;': '↑',
    '&darr;': '↓',
    '&mdash;': '—',
    '&ndash;': '–',
    '&hellip;': '…',
    '&middot;': '·',
    '&bull;': '•',
    '&copy;': '©',
    '&deg;': '°',
    '&plusmn;': '±',
    '&le;': '≤',
    '&ge;': '≥',
    '&ne;': '≠',
  };
  return str
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp|times|rarr|larr|uarr|darr|mdash|ndash|hellip|middot|bull|copy|deg|plusmn|le|ge|ne|#39);/gi, (m) => named[m.toLowerCase()] ?? m)
    .replace(/&#(\d+);/g, (_, num) => {
      const cp = Number(num);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : _;
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : _;
    });
}

export function hasVietnameseContent(text) {
  const s = normalizeUiText(text);
  if (!s || s.length < 2) return false;
  if (!VI_ALL_DIACRITIC_RE.test(s)) return false;

  // Loại bỏ URL, code, CSS selector, dữ liệu thuần số
  if (/^https?:\/\/\S+$/i.test(s)) return false;
  if (/^[.#][a-zA-Z0-9_-]+/.test(s) && !/\s/.test(s)) return false;
  if (/^(?:rgba?|hsla?|linear-gradient|radial-gradient|calc)\(/i.test(s)) return false;

  // Bỏ qua nếu toàn bộ chỉ còn là tên thương hiệu / tên riêng (VD: "ĐăngLovePDF", "Tiếng Việt")
  const stripped = s.replace(BRAND_PROPER_NOUN_RE, '').replace(/[\d\s.,:/+\-–—•·|()[\]{}<>%?!@#$%^&*=~`"';\\⚡📄✨🔥📌🎯🛡️🤖🔍💾🌐⭐🎬🎵📊📈📉💡✅❌⚠️🔒🔓]/g, '').trim();
  if (!stripped) return false;

  if (VI_STRONG_CHAR_RE.test(stripped)) return true;
  if (VI_SINGLE_ACCENT_WORD_RE.test(s)) return true;
  return false;
}

/**
 * Kiểm tra xem chuỗi có phải code kỹ thuật / prompt hệ thống nội bộ khổng lồ
 * không nằm trong nhóm UI tĩnh tiêu chuẩn hay không.
 */
function classifyCandidate(text, kind) {
  const norm = normalizeUiText(text);
  // Prompt dài nhiều câu (> 280 ký tự) thường đi qua translatePromptFrame hoặc là mẫu văn học/dữ liệu mẫu
  if (norm.length > 280) return 'long-prompt-or-sample';
  if (kind === 'js-template-dynamic') return 'dynamic-template';
  return 'ui-static';
}

function lineNumberAt(str, idx) {
  let line = 1;
  for (let i = 0; i < idx && i < str.length; i++) {
    if (str.charCodeAt(i) === 10) line++;
  }
  return line;
}

/**
 * Bộ phân tích HTML gọn nhẹ có theo dõi chính xác số dòng + bỏ qua thẻ excluded
 * khớp sát `NS.i18n.excludedSelector` và `NS.i18n.translatableAttrs`.
 */
export function extractFromHtml(htmlSource, baseLine = 1, kindPrefix = 'html') {
  const results = [];
  if (!htmlSource || typeof htmlSource !== 'string') return results;

  // Thay comment bằng khoảng trắng giữ nguyên số dòng
  const cleaned = htmlSource.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));

  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)\/?>/g;
  const skipStack = [];
  let lastIndex = 0;
  let match;

  while ((match = tagRe.exec(cleaned)) !== null) {
    const tagStart = match.index;
    const fullTag = match[0];
    const tagName = match[1].toLowerCase();
    const attrsRaw = match[2] || '';
    const isClosing = fullTag.startsWith('</');
    const isSelfClosing = fullTag.endsWith('/>') || /^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i.test(tagName);

    // 1. Lấy text node nằm trước thẻ hiện tại
    if (tagStart > lastIndex && skipStack.length === 0) {
      const rawChunk = cleaned.slice(lastIndex, tagStart);
      const decoded = decodeHtmlEntities(rawChunk);
      const norm = normalizeUiText(decoded);
      if (norm && hasVietnameseContent(norm)) {
        const line = baseLine + lineNumberAt(cleaned, lastIndex) - 1;
        results.push({
          text: norm,
          line,
          kind: norm.includes('__EXPR__') ? 'js-template-dynamic' : `${kindPrefix}-text`,
        });
      }
    }

    // 2. Xử lý skip stack (script/style/svg/code/pre/template/data-i18n-ignore)
    if (isClosing) {
      if (skipStack.length > 0 && skipStack[skipStack.length - 1] === tagName) {
        skipStack.pop();
      }
    } else {
      const hasIgnoreAttr = /\bdata-i18n-ignore\b|\bdata-user-manuscript\s*=\s*["']true["']/i.test(attrsRaw);
      const shouldSkipBody = SKIPPED_HTML_TAGS.has(tagName) || hasIgnoreAttr;

      // Trích xuất các thuộc tính dịch được (nếu phần tử không bị data-i18n-ignore)
      if (!hasIgnoreAttr && skipStack.length === 0 && attrsRaw) {
        const attrRe = /\b([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
        let am;
        while ((am = attrRe.exec(attrsRaw)) !== null) {
          const attrName = am[1].toLowerCase();
          if (!TRANSLATABLE_ATTRS.has(attrName)) continue;
          const attrVal = normalizeUiText(decodeHtmlEntities(am[2] ?? am[3] ?? ''));
          if (attrVal && hasVietnameseContent(attrVal)) {
            const line = baseLine + lineNumberAt(cleaned, tagStart) - 1;
            results.push({
              text: attrVal,
              line,
              kind: attrVal.includes('__EXPR__') ? 'js-template-dynamic' : `${kindPrefix}-attr:${attrName}`,
            });
          }
        }
      }

      if (shouldSkipBody && !isSelfClosing) {
        skipStack.push(tagName);
      }
    }

    lastIndex = tagRe.lastIndex;
  }

  // Phần text dư sau thẻ cuối cùng (đặc biệt cho JS HTML fragment)
  if (lastIndex < cleaned.length && skipStack.length === 0) {
    const tail = normalizeUiText(decodeHtmlEntities(cleaned.slice(lastIndex)));
    if (tail && hasVietnameseContent(tail)) {
      const line = baseLine + lineNumberAt(cleaned, lastIndex) - 1;
      results.push({
        text: tail,
        line,
        kind: tail.includes('__EXPR__') ? 'js-template-dynamic' : `${kindPrefix}-text`,
      });
    }
  }

  return results;
}

/**
 * Thu thập tất cả tệp nguồn cần quét trong `Code/Code true/`.
 */
export function collectTargetFiles(codeRoot = CODE_ROOT) {
  const files = [];

  // HTML root files
  for (const htmlName of ['index.html', 'danglovepdf.html']) {
    const p = path.join(codeRoot, htmlName);
    if (fs.existsSync(p)) {
      files.push({ relPath: htmlName, fullPath: p, ext: '.html' });
    }
  }

  // Root JS files: miscFunHub.js & mod01..mod54+
  for (const entry of fs.readdirSync(codeRoot, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    if (!entry.name.endsWith('.js')) continue;
    if (EXCLUDED_FILES.has(entry.name)) continue;
    if (/\.example\.js$/i.test(entry.name)) continue;
    if (entry.name === 'miscFunHub.js' || /^mod\d+_/i.test(entry.name)) {
      files.push({
        relPath: entry.name,
        fullPath: path.join(codeRoot, entry.name),
        ext: '.js',
      });
    }
  }

  // Recursive modules/**/*.js
  const modulesDir = path.join(codeRoot, 'modules');
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (EXCLUDED_DIRS.has(entry.name)) continue;
        walk(path.join(dir, entry.name));
      } else if (entry.isFile() && entry.name.endsWith('.js')) {
        if (EXCLUDED_FILES.has(entry.name) || /\.example\.js$/i.test(entry.name)) continue;
        const full = path.join(dir, entry.name);
        const rel = path.relative(codeRoot, full).replace(/\\/g, '/');
        files.push({ relPath: rel, fullPath: full, ext: '.js' });
      }
    }
  }
  walk(modulesDir);

  files.sort((a, b) => a.relPath.localeCompare(b.relPath));
  return files;
}

function getCalleeName(callee) {
  if (!callee) return '';
  if (callee.type === 'Identifier') return callee.name;
  if (callee.type === 'MemberExpression') {
    const obj = callee.object?.type === 'Identifier' ? callee.object.name : '';
    const prop = !callee.computed && callee.property?.type === 'Identifier' ? callee.property.name : '';
    return obj ? `${obj}.${prop}` : prop;
  }
  return '';
}

function getMethodName(callee) {
  if (!callee) return '';
  if (callee.type === 'Identifier') return callee.name;
  if (callee.type === 'MemberExpression' && !callee.computed && callee.property?.type === 'Identifier') {
    return callee.property.name;
  }
  return '';
}

/**
 * Quét một file JS bằng AST `acorn`, bỏ qua hoàn toàn comment, `console.*`,
 * CSS/selector, định danh kỹ thuật và lớp dịch nội bộ của `mod30`.
 */
function extractFromJsAst(src, relPath) {
  let ast;
  try {
    ast = acorn.parse(src, {
      ecmaVersion: 'latest',
      sourceType: 'script',
      locations: true,
      allowHashBang: true,
      allowReturnOutsideFunction: true,
    });
  } catch (_eScript) {
    try {
      ast = acorn.parse(src, {
        ecmaVersion: 'latest',
        sourceType: 'module',
        locations: true,
        allowHashBang: true,
      });
    } catch (eMod) {
      return { items: [], parseError: eMod.message };
    }
  }

  const isMod30 = relPath === 'mod30_master_bootloader_and_integrity_guard.js';
  const items = [];

  function pushStringCandidate(rawVal, line, kind) {
    if (typeof rawVal !== 'string' || !rawVal.trim()) return;
    // Nếu là chuỗi HTML fragment -> phân tích HTML để tách đúng text node & attribute
    if (/<[a-zA-Z][a-zA-Z0-9-]*[\s>\/]/.test(rawVal) && /<\/[a-zA-Z]|\/?>/.test(rawVal)) {
      const htmlHits = extractFromHtml(rawVal, line, 'js-html');
      for (const h of htmlHits) {
        items.push(h);
      }
      return;
    }
    const norm = normalizeUiText(rawVal);
    if (!norm || !hasVietnameseContent(norm)) return;
    items.push({ text: norm, line, kind });
  }

  function walk(node, parent, parentKey) {
    if (!node || typeof node !== 'object') return;

    // Bỏ qua hoàn toàn định nghĩa bảng dịch nội bộ trong mod30
    if (isMod30) {
      if (node.type === 'VariableDeclarator' && node.id?.name === 'STUDIO_LOCALE_RULES') return;
      if (node.type === 'MethodDefinition' && node.key?.name === 'translateText') return;
      if (node.type === 'ClassDeclaration' && node.id?.name === 'BiI18nController') return;
      if (node.type === 'ClassExpression' && node.id?.name === 'BiI18nController') return;
    }

    // Bỏ qua các hằng từ điển NLP tiếng Việt / từ sáo rỗng / stopword / văn bản mẫu
    if (node.type === 'VariableDeclarator' && node.id?.type === 'Identifier') {
      if (IGNORED_LEXICON_VAR_RE.test(node.id.name)) return;
    }

    // Bỏ qua console.* và các lời gọi thuần kỹ thuật
    if (node.type === 'CallExpression' || node.type === 'NewExpression') {
      const fullName = getCalleeName(node.callee);
      const methodName = getMethodName(node.callee);
      if (fullName.startsWith('console.')) return;
      if (IGNORED_CALL_NAMES.has(methodName)) return;
      if (methodName === 'setAttribute' && Array.isArray(node.arguments) && node.arguments.length >= 2) {
        const attrArg = node.arguments[0];
        if (attrArg?.type === 'Literal' && typeof attrArg.value === 'string') {
          if (!TRANSLATABLE_ATTRS.has(attrArg.value.toLowerCase())) return;
          // Chỉ duyệt tham số giá trị thứ 2
          walk(node.arguments[1], node, 'arguments');
          return;
        }
      }
    }

    // Bỏ qua gán thuộc tính CSS / kỹ thuật (style.*, className, id, href, src...)
    if (node.type === 'AssignmentExpression') {
      const left = node.left;
      if (left?.type === 'MemberExpression' && !left.computed && left.property?.type === 'Identifier') {
        if (IGNORED_ASSIGN_PROPS.has(left.property.name)) return;
        if (left.object?.type === 'MemberExpression' && left.object.property?.name === 'style') return;
      }
    }

    // Bỏ qua key của object literal (chỉ lấy value)
    if (parent?.type === 'Property' && parentKey === 'key' && !parent.computed) return;

    // Bỏ qua các lệnh so sánh kỹ thuật `===` / `!==` / `case` (VD: `if (status === 'Đang chạy')`)
    if (parent?.type === 'BinaryExpression' && ['===', '!==', '==', '!='].includes(parent.operator)) {
      if (node.type === 'Literal') return;
    }
    if (parent?.type === 'SwitchCase' && parentKey === 'test') return;

    // Trích xuất Literal chuỗi
    if (node.type === 'Literal' && typeof node.value === 'string') {
      pushStringCandidate(node.value, node.loc?.start?.line || 1, 'js-string');
      return;
    }

    // Trích xuất TemplateLiteral
    if (node.type === 'TemplateLiteral') {
      const line = node.loc?.start?.line || 1;
      if (!node.expressions || node.expressions.length === 0) {
        const cooked = node.quasis.map((q) => q.value.cooked ?? q.value.raw ?? '').join('');
        pushStringCandidate(cooked, line, 'js-template-static');
        return;
      }

      // Template có nội suy ${...}
      const joined = node.quasis
        .map((q, idx) => (q.value.cooked ?? q.value.raw ?? '') + (idx < node.expressions.length ? '__EXPR__' : ''))
        .join('');

      if (/<[a-zA-Z][a-zA-Z0-9-]*[\s>\/]/.test(joined) && /<\/[a-zA-Z]|\/?>/.test(joined)) {
        const htmlHits = extractFromHtml(joined, line, 'js-html');
        for (const h of htmlHits) {
          items.push(h);
        }
      } else {
        const norm = normalizeUiText(joined);
        if (norm && hasVietnameseContent(norm.replace(/__EXPR__/g, ' '))) {
          items.push({ text: norm, line, kind: 'js-template-dynamic' });
        }
      }

      // Vẫn duyệt sâu vào bên trong các biểu thức `${cond ? 'A' : 'B'}`
      for (const expr of node.expressions) {
        walk(expr, node, 'expressions');
      }
      return;
    }

    // Duyệt toàn bộ con của node AST
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'range') continue;
      const val = node[key];
      if (Array.isArray(val)) {
        for (const child of val) {
          if (child && typeof child.type === 'string') walk(child, node, key);
        }
      } else if (val && typeof val.type === 'string') {
        walk(val, node, key);
      }
    }
  }

  walk(ast, null, null);
  return { items, parseError: null };
}

/**
 * Đánh giá chất lượng bản dịch hiện có trong 5 tệp `i18n_lang_*.js`
 * bằng `franc` + kiểm tra tập ký tự + `opencc-js` (`cn` -> `twp`).
 */
function auditExistingPackQuality(loaded) {
  const keyDrift = [];
  const suspectValues = [];

  // 1. Lệch khóa (Key Drift) trên bảng `exact`
  const allExactKeys = new Set();
  for (const code of LANG_CODES) {
    for (const k of Object.keys(loaded.packs[code].exact || {})) {
      allExactKeys.add(k);
    }
  }

  for (const key of allExactKeys) {
    const missingIn = [];
    const values = {};
    for (const code of LANG_CODES) {
      const exactObj = loaded.packs[code].exact || {};
      if (Object.prototype.hasOwnProperty.call(exactObj, key)) {
        values[code] = exactObj[key];
      } else {
        missingIn.push(code);
        values[code] = null;
      }
    }
    if (missingIn.length > 0) {
      keyDrift.push({
        key,
        section: 'exact',
        missingIn,
        values,
      });
    }
  }

  // 2. Kiểm tra bản dịch nghi ngờ sai ngôn ngữ / sót tiếng Việt / sót Giản thể ở zh-TW
  const hanziRe = /\p{Script=Han}/u;
  const hangulRe = /\p{Script=Hangul}/u;
  const jpScriptRe = /\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Han}/u;

  for (const code of LANG_CODES) {
    const exactObj = loaded.packs[code].exact || {};
    const zhCnExact = loaded.packs['zh-CN'].exact || {};

    for (const [key, val] of Object.entries(exactObj)) {
      if (typeof val !== 'string' || !val.trim()) continue;
      const cleanVal = val.replace(BRAND_PROPER_NOUN_RE, '').trim();
      const cleanKey = key.replace(BRAND_PROPER_NOUN_RE, '').trim();
      const reasons = [];

      // (a) Trùng hệt tiếng Việt gốc
      if (val.trim() === key.trim() && VI_STRONG_CHAR_RE.test(cleanKey)) {
        reasons.push('same_as_vi_key');
      }

      // (b) Còn sót ký tự tiếng Việt đặc thù
      if (VI_STRONG_CHAR_RE.test(cleanVal)) {
        reasons.push('vietnamese_chars_leaked');
      }

      // (c) Kiểm tra tập ký tự đích cho nhóm CJK (chỉ kiểm tra nếu chuỗi gốc có >= 2 từ mang dấu tiếng Việt thật)
      const viWordCount = cleanKey.split(/\s+/).filter((w) => VI_ALL_DIACRITIC_RE.test(w)).length;
      const lettersOnly = cleanVal.replace(/[^a-zA-Z\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]/gu, '');
      if (viWordCount >= 2 && lettersOnly.length >= 8) {
        if ((code === 'zh-CN' || code === 'zh-TW') && !hanziRe.test(cleanVal)) {
          reasons.push('missing_hanzi');
        } else if (code === 'ko' && !hangulRe.test(cleanVal)) {
          reasons.push('missing_hangul');
        } else if (code === 'ja' && !jpScriptRe.test(cleanVal)) {
          reasons.push('missing_japanese_script');
        }
      }

      // (d) Kiểm tra chuẩn Phồn thể Đài Loan cho zh-TW bằng opencc-js
      if (code === 'zh-TW' && hanziRe.test(val)) {
        const expectedTw = twpConverter(val);
        const cnVal = zhCnExact[key];
        if (expectedTw !== val && cnVal && val === cnVal) {
          reasons.push('zh_tw_not_converted_to_taiwan_trad');
        }
      }

      // (e) Dùng franc kiểm tra chuỗi dài (>= 35 chữ cái) phát hiện sót nguyên câu tiếng Việt
      if (lettersOnly.length >= 35 && !reasons.includes('vietnamese_chars_leaked')) {
        const detected = franc(cleanVal, { minLength: 25 });
        if (detected === 'vie') {
          reasons.push('franc_detected_vietnamese');
        }
      }

      if (reasons.length > 0) {
        suspectValues.push({
          key,
          lang: code,
          value: val,
          reasons,
          suggestedTw: code === 'zh-TW' && reasons.includes('zh_tw_not_converted_to_taiwan_trad')
            ? twpConverter(val)
            : undefined,
        });
      }
    }
  }

  return { keyDrift, suspectValues };
}

/**
 * Chạy quét toàn dự án và trả về đối tượng báo cáo đầy đủ.
 */
export function scanProject(codeRoot = CODE_ROOT) {
  const startedAt = Date.now();
  const loaded = loadAllPacks(codeRoot);
  const files = collectTargetFiles(codeRoot);

  const uniqueStatic = new Map();
  const uniqueDynamic = new Map();
  const uniqueLongPrompt = new Map();
  const fileStats = [];
  const parseErrors = [];

  let totalRawOccurrences = 0;

  for (const f of files) {
    const src = fs.readFileSync(f.fullPath, 'utf8');
    let extracted = [];
    if (f.ext === '.html') {
      extracted = extractFromHtml(src, 1, 'html');
    } else {
      const res = extractFromJsAst(src, f.relPath);
      extracted = res.items;
      if (res.parseError) {
        parseErrors.push({ file: f.relPath, error: res.parseError });
      }
    }

    let fileStaticMissing = 0;
    let fileStaticCovered = 0;
    let fileDynamicMissing = 0;

    for (const item of extracted) {
      totalRawOccurrences++;
      const bucket = classifyCandidate(item.text, item.kind);

      if (bucket === 'dynamic-template') {
        // Thử thay __EXPR__ bằng mẫu số & chữ để xem patterns/mod30 có khớp sẵn không
        const probeNum = item.text.replace(/__EXPR__/g, '12');
        const probeText = item.text.replace(/__EXPR__/g, 'Demo');
        const covNum = checkCoverageAllLangs(probeNum, loaded);
        const covText = checkCoverageAllLangs(probeText, loaded);
        if (covNum.fullyCovered || covText.fullyCovered) continue;

        fileDynamicMissing++;
        if (!uniqueDynamic.has(item.text)) {
          uniqueDynamic.set(item.text, {
            text: item.text,
            bucket,
            missingIn: covNum.missingIn,
            occurrences: [],
          });
        }
        const rec = uniqueDynamic.get(item.text);
        if (rec.occurrences.length < 10) {
          rec.occurrences.push({ file: f.relPath, line: item.line, kind: item.kind });
        }
        continue;
      }

      const cov = checkCoverageAllLangs(item.text, loaded);
      if (cov.fullyCovered) {
        fileStaticCovered++;
        continue;
      }

      if (bucket === 'long-prompt-or-sample') {
        if (!uniqueLongPrompt.has(item.text)) {
          uniqueLongPrompt.set(item.text, {
            text: item.text,
            bucket,
            missingIn: cov.missingIn,
            values: cov.values,
            occurrences: [],
          });
        }
        const rec = uniqueLongPrompt.get(item.text);
        if (rec.occurrences.length < 5) {
          rec.occurrences.push({ file: f.relPath, line: item.line, kind: item.kind });
        }
        continue;
      }

      fileStaticMissing++;
      if (!uniqueStatic.has(item.text)) {
        uniqueStatic.set(item.text, {
          text: item.text,
          bucket,
          missingIn: cov.missingIn,
          coveredBy: cov.coveredBy,
          values: cov.values,
          occurrences: [],
        });
      }
      const rec = uniqueStatic.get(item.text);
      if (rec.occurrences.length < 15) {
        rec.occurrences.push({ file: f.relPath, line: item.line, kind: item.kind });
      }
    }

    fileStats.push({
      file: f.relPath,
      extractedCount: extracted.length,
      coveredCount: fileStaticCovered,
      missingStaticCount: fileStaticMissing,
      missingDynamicCount: fileDynamicMissing,
    });
  }

  const untranslated = Array.from(uniqueStatic.values()).sort((a, b) => {
    const fa = a.occurrences[0]?.file || '';
    const fb = b.occurrences[0]?.file || '';
    if (fa !== fb) return fa.localeCompare(fb);
    return (a.occurrences[0]?.line || 0) - (b.occurrences[0]?.line || 0);
  });

  const dynamicTemplates = Array.from(uniqueDynamic.values()).sort((a, b) =>
    (a.occurrences[0]?.file || '').localeCompare(b.occurrences[0]?.file || '')
  );

  const longPrompts = Array.from(uniqueLongPrompt.values());

  const { keyDrift, suspectValues } = auditExistingPackQuality(loaded);

  // Thống kê thiếu theo từng ngôn ngữ
  const missingByLang = {};
  for (const code of LANG_CODES) {
    missingByLang[code] = {
      untranslated: untranslated.filter((u) => u.missingIn.includes(code)).length,
      keyDrift: keyDrift.filter((d) => d.missingIn.includes(code)).length,
      suspectValues: suspectValues.filter((s) => s.lang === code).length,
    };
  }

  return {
    scannedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    summary: {
      filesScanned: files.length,
      parseErrorsCount: parseErrors.length,
      totalRawOccurrences,
      untranslatedCount: untranslated.length,
      dynamicTemplatesCount: dynamicTemplates.length,
      longPromptsCount: longPrompts.length,
      keyDriftCount: keyDrift.length,
      suspectValuesCount: suspectValues.length,
      packStats: loaded.stats,
      missingByLang,
    },
    parseErrors,
    fileStats,
    untranslated,
    keyDrift,
    suspectValues,
    dynamicTemplates,
    longPrompts,
  };
}

// CLI entrypoint
const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const outIdx = args.indexOf('--out');
  const outPath = outIdx >= 0 ? args[outIdx + 1] : null;

  const report = scanProject(CODE_ROOT);

  if (outPath) {
    fs.writeFileSync(path.resolve(outPath), JSON.stringify(report, null, 2), 'utf8');
  }

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    const s = report.summary;
    console.log(`\n🔍 LOCAL i18n SCANNER — HOÀN TẤT TRONG ${report.durationMs}ms`);
    console.log(`   • Số tệp đã quét          : ${s.filesScanned} (Lỗi parse AST: ${s.parseErrorsCount})`);
    console.log(`   • Chuỗi UI chưa dịch      : ${s.untranslatedCount}`);
    console.log(`   • Mẫu động (\${...}) chưa phủ: ${s.dynamicTemplatesCount}`);
    console.log(`   • Lệch khóa giữa 5 gói    : ${s.keyDriftCount}`);
    console.log(`   • Bản dịch nghi ngờ lỗi   : ${s.suspectValuesCount}`);
    console.log('   • Chi tiết theo ngôn ngữ  :');
    for (const code of LANG_CODES) {
      const m = s.missingByLang[code];
      const ps = s.packStats[code];
      console.log(
        `     - ${LANG_META[code].flag} ${code.padEnd(5)} | exact=${ps.exactCount} | chưa dịch=${m.untranslated} | lệch khóa=${m.keyDrift} | nghi ngờ=${m.suspectValues}`
      );
    }
    if (outPath) {
      console.log(`   • Đã lưu báo cáo JSON tại : ${path.resolve(outPath)}`);
    }
  }
}
