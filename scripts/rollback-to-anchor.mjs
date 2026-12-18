#!/usr/bin/env node
/**
 * ============================================================================
 * KHÔI PHỤC KHẨN CẤP TIẾN PHIÊN BẢN 1 LỆNH (FORWARD-VERSION ROLLBACK — v246)
 * (scripts/rollback-to-anchor.mjs)
 * ============================================================================
 * Hoàn nguyên toàn bộ mã nguồn về thẻ neo an toàn `pre-v246-anchor` (`aa469a5`),
 * NHƯNG tự động nâng đơn điệu số hiệu phiên bản lên `V_max + 1` trong `package.json`,
 * `sw.js`, `index.html` và `version.json` để cơ chế Delta OTA của thiết bị đã mở `v246`
 * tự động tải bản sạch về thay thế (không bị kẹt cache phiên bản thấp hơn!).
 *
 * Hỗ trợ kiểm định an toàn:
 *   node scripts/rollback-to-anchor.mjs --dry-run
 *   node scripts/rollback-to-anchor.mjs --anchor pre-v246-anchor --apply
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run') || !args.includes('--apply');
const anchorIdx = args.indexOf('--anchor');
const anchor = anchorIdx >= 0 && args[anchorIdx + 1] ? args[anchorIdx + 1] : 'pre-v246-anchor';

function readCurrentMaxVersion() {
  let maxV = 245;
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const m = String(pkg.version || '').match(/^(\d+)/);
    if (m) maxV = Math.max(maxV, Number(m[1]));
  } catch (_e) {}
  try {
    const ver = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8'));
    const vNum = Number(ver.versionNum || String(ver.version || '').replace(/\D+/g, '') || 0);
    if (vNum) maxV = Math.max(maxV, vNum);
  } catch (_e) {}
  return maxV;
}

const anchorCommit = execFileSync('git', ['-C', ROOT, 'rev-parse', '--short', anchor], { encoding: 'utf8' }).trim();
const currentMaxV = readCurrentMaxVersion();
const nextForwardVersionNum = currentMaxV + 1;
const nextForwardTag = `v${nextForwardVersionNum}`;

if (dryRun) {
  console.log(
    JSON.stringify(
      {
        ok: true,
        mode: 'dry-run',
        anchor,
        anchorCommit,
        currentMaxVersion: `v${currentMaxV}`,
        forwardRollbackVersion: nextForwardTag,
        forwardCacheName: `bi-novel-studio-pwa-${nextForwardTag}`,
      },
      null,
      2
    )
  );
  process.exit(0);
}

// Thực thi thật khi có cờ --apply
execFileSync('git', ['-C', ROOT, 'checkout', anchor, '--', '.'], { stdio: 'inherit' });

const pkgPath = path.join(ROOT, 'package.json');
if (fs.existsSync(pkgPath)) {
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  pkg.version = `${nextForwardVersionNum}.0.0`;
  fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
}

const swPath = path.join(ROOT, 'sw.js');
if (fs.existsSync(swPath)) {
  let sw = fs.readFileSync(swPath, 'utf8');
  sw = sw.replace(/bi-novel-studio-pwa-v\d+/g, `bi-novel-studio-pwa-${nextForwardTag}`);
  fs.writeFileSync(swPath, sw, 'utf8');
}

execFileSync('node', [path.join(ROOT, 'scripts', 'prepare-dist.mjs')], { stdio: 'inherit' });
console.log(`ROLLBACK_APPLIED_CLEANLY: ${anchor} (${anchorCommit}) -> ${nextForwardTag}`);
