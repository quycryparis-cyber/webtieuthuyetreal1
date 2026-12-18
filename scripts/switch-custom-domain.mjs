#!/usr/bin/env node
/**
 * ============================================================================
 * CÔNG CỤ CHUYỂN ĐỔI TÊN MIỀN CHÍNH THỨC 1 LỆNH (v246)
 * (scripts/switch-custom-domain.mjs)
 * ============================================================================
 * Cách dùng:
 *   node scripts/switch-custom-domain.mjs --domain https://webtieuthuyetdang.id.vn
 *   node scripts/switch-custom-domain.mjs --domain https://webtieuthuyetdang.pages.dev --set-apk-server
 *
 * Lưu ý kiến trúc Dual-Host:
 *   KHÔNG tạo file `CNAME` trong kho GitHub Pages trừ khi truyền `--write-github-cname`,
 *   nhằm giữ `https://quycryparis-cyber.github.io/webtieuthuyetreal1/` trả `200 OK`
 *   (không bị `HTTP 301` khóa mất kho `IndexedDB` cũ và không làm văng Android APK v245).
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
function readArg(flag, fallback = '') {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? String(args[idx + 1]).trim() : fallback;
}
const hasFlag = (flag) => args.includes(flag);

const rawDomain = readArg('--domain', 'https://webtieuthuyetdang.id.vn');
const parsed = new URL(rawDomain.startsWith('http') ? rawDomain : `https://${rawDomain}`);
const canonicalOrigin = parsed.origin;
const canonicalBasePath = parsed.pathname.endsWith('/') ? parsed.pathname : `${parsed.pathname}/`;
const canonicalUrl = `${canonicalOrigin}${canonicalBasePath}`;
const canonicalHost = parsed.hostname;
const dryRun = hasFlag('--dry-run');
const setApkServer = hasFlag('--set-apk-server');

const touched = [];

// 1. modules/system/runtimeOriginConfig.js
{
  const p = path.join(ROOT, 'modules', 'system', 'runtimeOriginConfig.js');
  if (fs.existsSync(p)) {
    let txt = fs.readFileSync(p, 'utf8');
    txt = txt
      .replace(/const PRIMARY_CANONICAL_ORIGIN = '[^']+';/, `const PRIMARY_CANONICAL_ORIGIN = '${canonicalOrigin}';`)
      .replace(/const PRIMARY_CANONICAL_URL = '[^']+';/, `const PRIMARY_CANONICAL_URL = '${canonicalUrl}';`);
    if (!dryRun) fs.writeFileSync(p, txt, 'utf8');
    touched.push('modules/system/runtimeOriginConfig.js');
  }
}

// 2. capacitor.config.json (luôn mở rộng allowNavigation cho cả miền mới, *.pages.dev và github.io)
{
  const p = path.join(ROOT, 'capacitor.config.json');
  if (fs.existsSync(p)) {
    const cap = JSON.parse(fs.readFileSync(p, 'utf8'));
    cap.server = cap.server || {};
    if (setApkServer) {
      cap.server.url = canonicalUrl;
    }
    const nav = new Set(Array.isArray(cap.server.allowNavigation) ? cap.server.allowNavigation : []);
    nav.add(canonicalHost);
    nav.add(`*.${canonicalHost}`);
    nav.add('webtieuthuyetdang.id.vn');
    nav.add('*.webtieuthuyetdang.id.vn');
    nav.add('webtieuthuyetdang.pages.dev');
    nav.add('*.pages.dev');
    nav.add('webtieuthuyetdang.dpdns.org');
    nav.add('quycryparis-cyber.github.io');
    nav.add('*.github.io');
    cap.server.allowNavigation = Array.from(nav);
    if (!dryRun) fs.writeFileSync(p, `${JSON.stringify(cap, null, 2)}\n`, 'utf8');
    touched.push('capacitor.config.json');
  }
}

// 3. scripts/generate-ios-mobileconfig.mjs & scripts/build-pc-installers.mjs (khi khóa --lock-installers)
if (hasFlag('--lock-installers')) {
  const iosP = path.join(ROOT, 'scripts', 'generate-ios-mobileconfig.mjs');
  if (fs.existsSync(iosP)) {
    let txt = fs.readFileSync(iosP, 'utf8');
    txt = txt.replace(/const LIVE_URL = '[^']+';/, `const LIVE_URL = '${canonicalUrl}';`);
    if (!dryRun) fs.writeFileSync(iosP, txt, 'utf8');
    touched.push('scripts/generate-ios-mobileconfig.mjs');
  }
  const pcP = path.join(ROOT, 'scripts', 'build-pc-installers.mjs');
  if (fs.existsSync(pcP)) {
    let txt = fs.readFileSync(pcP, 'utf8');
    txt = txt.replace(/const LIVE_URL = '[^']+';/, `const LIVE_URL = '${canonicalUrl}?app=pc';`);
    if (!dryRun) fs.writeFileSync(pcP, txt, 'utf8');
    touched.push('scripts/build-pc-installers.mjs');
  }
}

console.log(
  JSON.stringify(
    {
      ok: true,
      dryRun,
      canonicalOrigin,
      canonicalUrl,
      setApkServer,
      githubCnameCreated: false,
      touched,
    },
    null,
    2
  )
);
