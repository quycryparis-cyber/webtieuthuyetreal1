/**
 * ============================================================================
 * 📦 SCRIPT ĐÓNG GÓI TÀI NGUYÊN SẠCH: scripts/prepare-dist.mjs
 * ============================================================================
 * Gom toàn bộ file runtime từ thư mục gốc `Code true/` sang `dist-app/`,
 * tự động loại trừ tuyệt đối `.git`, `.github`, `.bat`, `node_modules`,
 * `_studio_workspace_state.json`, `dist-app`, `release`, `android`, `ios`,
 * `electron`, `scripts` và các file cấu hình build.
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist-app');

const EXCLUDED_DIRS = new Set([
  '.git',
  '.github',
  '.vscode',
  '.cache',
  '.backups',
  'node_modules',
  'dist-app',
  'release',
  'android',
  'ios',
  'electron',
  'scripts',
]);

const EXCLUDED_FILES = new Set([
  '_studio_workspace_state.json',
  'package.json',
  'package-lock.json',
  'capacitor.config.json',
  '.gitignore',
]);

const EXCLUDED_EXTS = new Set(['.bat', '.cmd', '.ps1', '.tmp', '.log', '.bak']);

function shouldInclude(entryName, isDir) {
  if (isDir) return !EXCLUDED_DIRS.has(entryName);
  if (EXCLUDED_FILES.has(entryName)) return false;
  const ext = path.extname(entryName).toLowerCase();
  if (EXCLUDED_EXTS.has(ext)) return false;
  if (entryName.startsWith('.')) return false;
  return true;
}

function copyRecursive(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const isDir = entry.isDirectory();
    if (!shouldInclude(entry.name, isDir)) continue;
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (isDir) {
      count += copyRecursive(srcPath, dstPath);
    } else {
      fs.copyFileSync(srcPath, dstPath);
      count += 1;
    }
  }
  return count;
}

function collectWebAssetUrls(baseDir, curDir = baseDir, out = []) {
  for (const entry of fs.readdirSync(curDir, { withFileTypes: true })) {
    const isDir = entry.isDirectory();
    if (!shouldInclude(entry.name, isDir)) continue;
    const full = path.join(curDir, entry.name);
    if (isDir) {
      if (entry.name === 'downloads') continue;
      collectWebAssetUrls(baseDir, full, out);
    } else {
      const ext = path.extname(entry.name).toLowerCase();
      if (['.html', '.js', '.mjs', '.css', '.json'].includes(ext) && entry.name !== 'version.json') {
        const rel = './' + path.relative(baseDir, full).replace(/\\/g, '/');
        out.push(rel);
      }
    }
  }
  return out;
}

function writeVersionManifest() {
  let version = 'v212';
  let versionNum = 212;
  try {
    const idxHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
    const m = idxHtml.match(/__BI_APP_VERSION__\s*=\s*['"]?v?(\d+)/) || idxHtml.match(/\bv(\d{3,})\b/);
    if (m) {
      versionNum = parseInt(m[1], 10);
      version = `v${versionNum}`;
    }
  } catch (_e) {}
  const assets = collectWebAssetUrls(ROOT_DIR).sort();
  const payload = {
    version,
    versionNum,
    cacheName: `bi-novel-studio-pwa-${version}`,
    builtAt: new Date().toISOString(),
    assetCount: assets.length,
    assets,
    changelogVi: [
      'Bổ sung Bộ điều phối trần cứng bộ nhớ (≤ 1/12 RAM máy) & vá triệt để 7 lỗ rò RAM (Vault, Time-Machine, Undo, Position Picker ảo hóa < 250 node, Canvas A4, Pomodoro, Sidecar Singleton) diệt lỗi Aw, Snap! Out of Memory.',
      'Tái cấu trúc 7 cụm giao diện sang chuẩn Card Grid & Khung nổi 2 bước (Kết nối AI, Đồng bộ 2 bước xóa gói web độc lập, Kho phiên bản 3 thẻ, Tiện ích ngoại tuyến 5 thẻ, Xưởng tài liệu 2 thẻ, Pomodoro 2 thẻ, và Trình đơn thả xuống 4 tab Chế độ Chi Tiết).',
      'Nâng cấp trọn bộ Giọng Đăng 6 ngôn ngữ: giữ liền cụm giờ/từ ghép, tự khớp tốc độ tác giả & nhấn trọng âm mượt mà trên cả PC lẫn Điện thoại.',
    ],
  };
  fs.writeFileSync(path.join(ROOT_DIR, 'version.json'), JSON.stringify(payload, null, 2) + '\n', 'utf8');
  return payload;
}

const verPayload = writeVersionManifest();
fs.rmSync(DIST_DIR, { recursive: true, force: true });
const copiedFiles = copyRecursive(ROOT_DIR, DIST_DIR);
console.log(`✅ [prepare-dist] Đã sinh version.json (${verPayload.version}, ${verPayload.assetCount} assets) & đóng gói sạch ${copiedFiles} tệp runtime vào: ${DIST_DIR}`);
