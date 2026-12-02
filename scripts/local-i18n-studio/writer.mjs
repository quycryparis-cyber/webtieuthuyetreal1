/**
 * ============================================================================
 * 💾 BỘ GHI AN TOÀN VÀO 5 TỆP i18n_lang_*.js: scripts/local-i18n-studio/writer.mjs
 * ============================================================================
 * - Tự động sao lưu cả 5 tệp vào `scripts/local-i18n-studio/.backups/<timestamp>/`
 *   trước khi ghi bất kỳ byte nào.
 * - Dò đúng anchor đóng khối `const exact = Object.freeze({ ... });` (đứng ngay
 *   trước `const promptExact = Object.freeze({`).
 * - Cập nhật tại chỗ (in-place) nếu khóa đã tồn tại, hoặc chèn mới gọn gàng
 *   không bao giờ tạo khóa trùng lặp hay thiếu dấu phẩy.
 * - Tự chạy `node --check` cho cả 5 tệp ngay sau khi ghi; nếu BẤT KỲ tệp nào
 *   lỗi cú pháp, lập tức ROLLBACK toàn bộ 5 tệp từ bản sao lưu!
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { CODE_ROOT, STUDIO_DIR, LANG_CODES, LANG_META } from './packsLoader.mjs';

export const BACKUPS_DIR = path.join(STUDIO_DIR, '.backups');

function timestampStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/**
 * Xác định biên đầu-cuối chính xác của khối `const exact = Object.freeze({ ... });`
 */
function findExactBlockBounds(sourceText, fileName) {
  const openMarker = 'const exact = Object.freeze({';
  const promptMarker = 'const promptExact = Object.freeze({';

  const openIdx = sourceText.indexOf(openMarker);
  if (openIdx < 0) {
    throw new Error(`[writer] Không tìm thấy anchor mở "${openMarker}" trong ${fileName}`);
  }
  const promptIdx = sourceText.indexOf(promptMarker, openIdx);
  if (promptIdx < 0) {
    throw new Error(`[writer] Không tìm thấy anchor "${promptMarker}" trong ${fileName}`);
  }

  // Tìm dòng đóng `  });` cuối cùng trước `const promptExact`
  const between = sourceText.slice(openIdx, promptIdx);
  const closeRel = between.lastIndexOf('\n  });');
  if (closeRel < 0) {
    throw new Error(`[writer] Không tìm thấy anchor đóng "  });" của khối exact trong ${fileName}`);
  }

  return {
    openBodyStart: openIdx + openMarker.length,
    closeLineStart: openIdx + closeRel + 1, // bắt đầu tại `  });`
  };
}

/**
 * Cập nhật hoặc chèn danh sách cặp `{ key: value }` vào nội dung 1 tệp `i18n_lang_*.js`.
 */
function patchSinglePackContent(sourceText, entriesMap, fileName) {
  const eol = sourceText.includes('\r\n') ? '\r\n' : '\n';
  const { openBodyStart, closeLineStart } = findExactBlockBounds(sourceText, fileName);

  const head = sourceText.slice(0, openBodyStart);
  let body = sourceText.slice(openBodyStart, closeLineStart);
  const tail = sourceText.slice(closeLineStart);

  const bodyLines = body.split(/\r?\n/);

  // Lập chỉ mục các khóa đã tồn tại theo dạng `    "key": "val",`
  const existingLineIdx = new Map();
  for (let i = 0; i < bodyLines.length; i++) {
    const m = bodyLines[i].match(/^(\s*)("(?:\\.|[^"\\])*")\s*:\s*("(?:\\.|[^"\\])*")\s*,?\s*$/);
    if (m) {
      try {
        const parsedKey = JSON.parse(m[2]);
        existingLineIdx.set(parsedKey, i);
      } catch (_e) {
        // Bỏ qua dòng không chuẩn JSON
      }
    }
  }

  let updatedCount = 0;
  let insertedCount = 0;
  const newLinesToAppend = [];

  for (const [k, v] of Object.entries(entriesMap)) {
    if (typeof k !== 'string' || !k.trim()) continue;
    if (typeof v !== 'string' || !v.trim()) continue;

    const formattedLine = `    ${JSON.stringify(k)}: ${JSON.stringify(v)},`;

    if (existingLineIdx.has(k)) {
      const idx = existingLineIdx.get(k);
      if (bodyLines[idx].trim() !== formattedLine.trim()) {
        bodyLines[idx] = formattedLine;
        updatedCount++;
      }
    } else {
      newLinesToAppend.push(formattedLine);
      insertedCount++;
    }
  }

  if (updatedCount === 0 && insertedCount === 0) {
    return { content: sourceText, updatedCount: 0, insertedCount: 0 };
  }

  // Đảm bảo dòng dữ liệu cuối cùng trước khi chèn có dấu phẩy kết thúc
  if (newLinesToAppend.length > 0) {
    for (let i = bodyLines.length - 1; i >= 0; i--) {
      const trimmed = bodyLines[i].trim();
      if (!trimmed || trimmed.startsWith('//')) continue;
      if (!trimmed.endsWith(',') && !trimmed.endsWith('{')) {
        bodyLines[i] = `${bodyLines[i]},`;
      }
      break;
    }

    // Xóa các dòng trống ở cuối mảng trước khi chèn để không tạo khoảng trắng thừa
    while (bodyLines.length > 0 && bodyLines[bodyLines.length - 1].trim() === '') {
      bodyLines.pop();
    }

    bodyLines.push(...newLinesToAppend);
    bodyLines.push(''); // xuống dòng trước `  });`
  }

  const nextContent = head + bodyLines.join(eol) + tail;
  return {
    content: nextContent,
    updatedCount,
    insertedCount,
  };
}

/**
 * Chạy `node --check` kiểm tra cú pháp 1 tệp JS.
 */
export function runNodeCheck(filePath) {
  try {
    execFileSync(process.execPath, ['--check', filePath], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { ok: true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: (err.stderr || err.message || String(err)).toString().trim(),
    };
  }
}

/**
 * Ghi hàng loạt các bản dịch dạng:
 * `rows = [{ key: "Tiếng Việt", translations: { en: "...", "zh-CN": "...", "zh-TW": "...", ko: "...", ja: "..." } }]`
 * vào cả 5 tệp `i18n_lang_*.js`, kèm sao lưu + `node --check` + tự rollback nếu lỗi.
 */
export function writeTranslationsToPacks(rows, codeRoot = CODE_ROOT) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      ok: true,
      backupDir: null,
      summary: {},
      nodeChecks: {},
      totalInserted: 0,
      totalUpdated: 0,
    };
  }

  // Gom thay đổi theo từng ngôn ngữ
  const perLang = {};
  for (const code of LANG_CODES) perLang[code] = {};

  for (const row of rows) {
    if (!row || typeof row.key !== 'string' || !row.key.trim()) continue;
    const tr = row.translations || {};
    for (const code of LANG_CODES) {
      const val = tr[code];
      if (typeof val === 'string' && val.trim()) {
        perLang[code][row.key] = val.trim();
      }
    }
  }

  // 1. Tạo sao lưu cả 5 tệp trước khi ghi
  const backupDir = path.join(BACKUPS_DIR, timestampStamp());
  fs.mkdirSync(backupDir, { recursive: true });
  const backups = {};
  for (const code of LANG_CODES) {
    const fileName = LANG_META[code].file;
    const srcPath = path.join(codeRoot, fileName);
    const bakPath = path.join(backupDir, fileName);
    fs.copyFileSync(srcPath, bakPath);
    backups[code] = { srcPath, bakPath, fileName };
  }

  // 2. Ghi từng tệp & tổng hợp thống kê
  const summary = {};
  let totalInserted = 0;
  let totalUpdated = 0;

  try {
    for (const code of LANG_CODES) {
      const { srcPath, fileName } = backups[code];
      const original = fs.readFileSync(srcPath, 'utf8');
      const { content, insertedCount, updatedCount } = patchSinglePackContent(
        original,
        perLang[code],
        fileName
      );
      if (insertedCount > 0 || updatedCount > 0) {
        fs.writeFileSync(srcPath, content, 'utf8');
      }
      summary[code] = { file: fileName, insertedCount, updatedCount };
      totalInserted += insertedCount;
      totalUpdated += updatedCount;
    }

    // 3. Chạy `node --check` 5/5 tệp ngôn ngữ
    const nodeChecks = {};
    const failed = [];
    for (const code of LANG_CODES) {
      const check = runNodeCheck(backups[code].srcPath);
      nodeChecks[code] = { file: backups[code].fileName, ...check };
      if (!check.ok) failed.push(`${backups[code].fileName}: ${check.error}`);
    }

    if (failed.length > 0) {
      // Rollback toàn bộ 5 tệp từ bản sao lưu
      for (const code of LANG_CODES) {
        fs.copyFileSync(backups[code].bakPath, backups[code].srcPath);
      }
      throw new Error(`Lỗi cú pháp node --check (đã tự động khôi phục 5 tệp gốc):\n${failed.join('\n')}`);
    }

    return {
      ok: true,
      backupDir,
      summary,
      nodeChecks,
      totalInserted,
      totalUpdated,
    };
  } catch (err) {
    // Đảm bảo rollback nếu phát sinh bất kỳ ngoại lệ nào giữa chừng
    for (const code of LANG_CODES) {
      if (backups[code] && fs.existsSync(backups[code].bakPath)) {
        fs.copyFileSync(backups[code].bakPath, backups[code].srcPath);
      }
    }
    throw err;
  }
}
