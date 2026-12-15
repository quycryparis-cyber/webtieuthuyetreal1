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
import crypto from 'node:crypto';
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
  if (entryName.startsWith('.')) return false;
  if (entryName.includes('.drive-conflict-')) return false;
  if (isDir) return !EXCLUDED_DIRS.has(entryName);
  if (EXCLUDED_FILES.has(entryName)) return false;
  const ext = path.extname(entryName).toLowerCase();
  if (EXCLUDED_EXTS.has(ext)) return false;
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

function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return {
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    size: buf.byteLength,
  };
}

function auditOssCatalogAtBuild() {
  const hubPath = path.join(ROOT_DIR, 'modules', 'oss-hub', 'ossRuntimeHub.js');
  if (!fs.existsSync(hubPath)) return { ok: true, count: 0 };
  const src = fs.readFileSync(hubPath, 'utf8');
  const clustersBlockMatch = src.match(/const OSS_CLUSTERS = Object\.freeze\(\[([\s\S]*?)\]\);/);
  const validClusters = new Set();
  if (clustersBlockMatch) {
    for (const m of clustersBlockMatch[1].matchAll(/id:\s*['"]([^'"]+)['"]/g)) {
      validClusters.add(m[1]);
    }
  }
  const catalogStart = src.indexOf('const OSS_LIBRARY_CATALOG = Object.freeze([');
  const catalogEnd = src.indexOf('const LIB_ID_ALIASES', catalogStart);
  const catalogSrc = catalogStart >= 0 && catalogEnd > catalogStart ? src.slice(catalogStart, catalogEnd) : '';

  const errors = [];
  let libCount = 0;
  for (const m of catalogSrc.matchAll(/clusterId:\s*['"]([^'"]+)['"]/g)) {
    libCount += 1;
    if (validClusters.size > 0 && !validClusters.has(m[1])) {
      errors.push(`Invalid clusterId "${m[1]}" (not in OSS_CLUSTERS: ${Array.from(validClusters).join(', ')})`);
    }
  }
  for (const m of catalogSrc.matchAll(/primary:\s*['"](\.\/[^'"]+)['"]/g)) {
    const localRel = m[1].replace(/^\.\//, '');
    if (!fs.existsSync(path.join(ROOT_DIR, localRel))) {
      errors.push(`Missing local OSS asset: ${m[1]}`);
    }
  }
  if (/budoux@0\.7\.0\/dist\/budoux\.min\.js/.test(catalogSrc)) {
    errors.push('Detected broken 404 URL budoux@0.7.0/dist/budoux.min.js');
  }
  if (errors.length > 0) {
    throw new Error(`[prepare-dist] OSS Build Audit FAILED:\n  - ${errors.join('\n  - ')}`);
  }
  return { ok: true, count: libCount, clusters: validClusters.size };
}

function writeVersionManifest() {
  let version = 'v219';
  let versionNum = 219;
  try {
    const idxHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
    const m = idxHtml.match(/__BI_APP_VERSION__\s*=\s*['"]?v?(\d+)/) || idxHtml.match(/\bv(\d{3,})\b/);
    if (m) {
      versionNum = parseInt(m[1], 10);
      version = `v${versionNum}`;
    }
  } catch (_e) {}
  const assets = collectWebAssetUrls(ROOT_DIR).sort();
  const files = {};
  const fileSizes = {};
  let totalBytes = 0;
  for (const rel of assets) {
    const abs = path.join(ROOT_DIR, rel.replace(/^\.\//, ''));
    if (!fs.existsSync(abs)) continue;
    const { sha256, size } = sha256File(abs);
    files[rel] = sha256;
    fileSizes[rel] = size;
    totalBytes += size;
  }
  const ossAudit = auditOssCatalogAtBuild();
  const payload = {
    version,
    versionNum,
    schemaVersion: 2,
    cacheName: `bi-novel-studio-pwa-${version}`,
    builtAt: new Date().toISOString(),
    assetCount: assets.length,
    totalBytes,
    ossCatalogAudited: ossAudit.count,
    assets,
    files,
    fileSizes,
    changelogVi: [
      'Đợt 1 v241 — Phá trần bóp RAM 1300 MB & tăng tốc song song thật Giọng Đăng: tính ngân sách RAM động theo RAM trống thực tế (3.2–6.5 GB trên PC 16 GB), mở Pool đa luồng OpenVoice v2, xóa deadlock retry kép phía Client và gộp 1 WebSocket/câu chống cắt kết nối 1006 từ Microsoft.',
      'Khôi phục 100% chất giọng mẫu trong trẻo (diệt lỗi ồm tiếng): cấm đẩy giọng nam sang gTTS nữ, khóa cao độ gốc sạch (+0Hz), chỉ trích src_se từ câu neo 7 giây, tự nâng cấp speaker_embedding_ov2.pth sang bộ 3 vector sạch v241 và tắt tăng bass gây ồm.',
      'Ra mắt trình chạy nền 0-.bat BiNovelVoiceEngine.exe (khay hệ thống Windows, 0 cửa sổ CMD đen, tự bật cùng máy), ẩn hoàn toàn .bat trên Mobile (dùng Cloud GPU/Tunnel), xóa sổ thư mục ảo OPFS (00_App_Dang/piper) thay bằng Thư mục hệ thống thật (Desktop Explorer/Finder + Android SAF BiRealFolderPlugin.java) và sửa triệt để lỗi tải hồ sơ Web App iOS (.mobileconfig đúng MIME application/x-apple-aspen-config).',
    ],
  };
  fs.writeFileSync(path.join(ROOT_DIR, 'version.json'), JSON.stringify(payload, null, 2) + '\n', 'utf8');
  return payload;
}

const verPayload = writeVersionManifest();
fs.rmSync(DIST_DIR, { recursive: true, force: true });
const copiedFiles = copyRecursive(ROOT_DIR, DIST_DIR);
console.log(`✅ [prepare-dist] Đã sinh version.json (${verPayload.version}, ${verPayload.assetCount} assets) & đóng gói sạch ${copiedFiles} tệp runtime vào: ${DIST_DIR}`);
