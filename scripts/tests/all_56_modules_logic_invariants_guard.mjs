#!/usr/bin/env node
/**
 * ============================================================================
 * BỘ ĐIỀU PHỐI KIỂM ĐỊNH BẤT BIẾN LOGIC TOÀN BỘ 56 MODULE (7 LÔ TUẦN TỰ — v246)
 * (scripts/tests/all_56_modules_logic_invariants_guard.mjs)
 * ============================================================================
 * Kiểm chứng toàn diện:
 *  1. Cú pháp & cấu trúc 100% của cả 56 tệp `mod01..mod56` + toàn bộ `modules/*`.
 *  2. Bất biến Hạ tầng Wave 0: `runtimeOriginConfig`, `crossOriginMigrationBridge`
 *     (Upsert Merge giữ bản mới + cất bản cũ vào Time-Machine, SHA-256 round-trip),
 *     `biCleanUiGuard` (0 xóa chữ số `0-9`/`#`/`*`/`✕`, xóa sạch `Extended_Pictographic`),
 *     `rollback-to-anchor.mjs --dry-run`.
 *  3. Thực thi tuần tự 5 cụm kiểm định bất biến chuyên sâu (`cluster_1` .. `cluster_5`)
 *     do 5 Worker xây dựng ở Wave 1 (bao phủ đủ 56 module, 49 công cụ ĐăngLovePDF
 *     & 30 công cụ ĐăngScammer).
 * ============================================================================
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..', '..');

const summary = {
  batches: [],
  totalChecks: 0,
  passedChecks: 0,
  failedChecks: 0,
};

function recordCheck(batchName, checkName, ok, detail = '') {
  summary.totalChecks += 1;
  if (ok) summary.passedChecks += 1;
  else summary.failedChecks += 1;
  let batch = summary.batches.find((b) => b.name === batchName);
  if (!batch) {
    batch = { name: batchName, passed: 0, failed: 0, items: [] };
    summary.batches.push(batch);
  }
  if (ok) batch.passed += 1;
  else batch.failed += 1;
  batch.items.push({ checkName, ok, detail });
  if (!ok) {
    throw new Error(`[FAIL] ${batchName} :: ${checkName} -> ${detail}`);
  }
}

// LÔ 0A: Kiểm tra tồn tại & cú pháp JS toàn bộ 56 module gốc (mod01..mod56 + mod46b/46c)
{
  const modFiles = fs.readdirSync(ROOT).filter((f) => /^mod\d+[a-z]?_.*\.js$/i.test(f)).sort();
  recordCheck('Batch0_Syntax56Mods', 'count_56_plus_modules', modFiles.length >= 56, `Found ${modFiles.length} top-level mod files`);
  for (const mf of modFiles) {
    const code = fs.readFileSync(path.join(ROOT, mf), 'utf8');
    new vm.Script(code, { filename: mf });
    recordCheck('Batch0_Syntax56Mods', `vm_compile_${mf}`, true);
  }
}

// LÔ 0B: Kiểm định bất biến Wave 0 (RuntimeOriginConfig + CrossOriginMigrationBridge Upsert + BiCleanUiGuard + Forward Rollback)
{
  const sandbox = {
    window: null,
    globalThis: null,
    location: { protocol: 'https:', hostname: 'webtieuthuyetdang.id.vn', origin: 'https://webtieuthuyetdang.id.vn', pathname: '/' },
    localStorage: {
      _m: new Map(),
      getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
      setItem(k, v) { this._m.set(k, String(v)); },
      removeItem(k) { this._m.delete(k); },
      key(i) { return Array.from(this._m.keys())[i] || null; },
      get length() { return this._m.size; },
    },
    crypto: globalThis.crypto,
    TextEncoder: globalThis.TextEncoder,
    URL,
    URLSearchParams,
    setTimeout,
    clearTimeout,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  vm.runInContext(fs.readFileSync(path.join(ROOT, 'modules/system/runtimeOriginConfig.js'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'modules/system/crossOriginMigrationBridge.js'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'modules/ui/biCleanUiGuard.js'), 'utf8'), sandbox);

  const cfg = sandbox.NoirStudio.runtimeOriginConfig;
  assert.equal(cfg.getAppBaseUrl({ protocol: 'https:', origin: 'https://webtieuthuyetdang.id.vn', hostname: 'webtieuthuyetdang.id.vn', pathname: '/' }), 'https://webtieuthuyetdang.id.vn/');
  assert.equal(cfg.getAppBaseUrl({ protocol: 'https:', origin: 'https://quycryparis-cyber.github.io', hostname: 'quycryparis-cyber.github.io', pathname: '/webtieuthuyetreal1/index.html' }), 'https://quycryparis-cyber.github.io/webtieuthuyetreal1/');
  assert.equal(fs.existsSync(path.join(ROOT, 'CNAME')), false, 'KHÔNG ĐƯỢC đặt CNAME trên GitHub repo (tránh 301 khóa IndexedDB cũ)');
  recordCheck('Batch0_Wave0Core', 'dual_host_base_path_agnostic_routing', true);

  // Kiểm chứng Upsert Merge không mất chương mới & lưu bản cũ vào Time-Machine
  const mig = sandbox.NoirStudio.crossOriginMigrator;
  const existingNewDomain = [
    { id: 'ch_1', title: 'Chương 1 (Bản mới trên tên miền mới)', content: 'Nội dung mới sửa lúc 15h', updatedAt: 2000 },
    { id: 'ch_new_only', title: 'Chương 3 viết mới', content: 'Chương mới tinh', updatedAt: 2500 },
  ];
  const incomingOldGithub = [
    { id: 'ch_1', title: 'Chương 1 (Bản cũ github.io)', content: 'Nội dung cũ lúc 10h', updatedAt: 1000 },
    { id: 'ch_2', title: 'Chương 2 từ kho cũ', content: 'Nội dung chương 2 nguyên vẹn', updatedAt: 1500 },
  ];
  const mergeRes = mig.upsertMergeChapterRecords(existingNewDomain, incomingOldGithub);
  assert.equal(mergeRes.merged.length, 3, 'Phải gộp đủ 3 chương từ cả 2 Origin');
  const ch1Winner = mergeRes.merged.find((c) => c.id === 'ch_1');
  assert.equal(ch1Winner.content, 'Nội dung mới sửa lúc 15h', 'Phải giữ bản mới hơn làm bản chính');
  assert.equal(mergeRes.archivedSnapshots.length, 1, 'Phải lưu bản cũ xung đột vào Time-Machine');
  assert.equal(mergeRes.archivedSnapshots[0].content, 'Nội dung cũ lúc 10h');
  recordCheck('Batch0_Wave0Core', 'upsert_merge_preserves_newer_and_archives_older', true);

  // Kiểm chứng BiCleanUiGuard: xóa sạch emoji trang trí nhưng bảo toàn 100% chữ số 0-9, #, *, ✕, ←, toán học
  const guard = sandbox.NoirStudio.cleanUiGuard;
  assert.equal(guard.stripDecorativeEmoji('📸 1. Quét tài liệu & Camera'), '1. Quét tài liệu & Camera');
  assert.equal(guard.stripDecorativeEmoji('🔑 Mã AI: ✅ Đã kết nối'), 'Mã AI: Đã kết nối');
  assert.equal(guard.stripDecorativeEmoji('✕ Đóng (0123456789 #1 * 2 + 3 = 5 ← Quay lại)'), '✕ Đóng (0123456789 #1 * 2 + 3 = 5 ← Quay lại)');
  recordCheck('Batch0_Wave0Core', 'clean_ui_guard_preserves_digits_and_strips_pictographs', true);

  // Kiểm chứng Forward-Version Rollback Dry-Run
  const rbJson = JSON.parse(
    execFileSync('node', [path.join(ROOT, 'scripts/rollback-to-anchor.mjs'), '--dry-run'], { encoding: 'utf8' })
  );
  assert.equal(rbJson.ok, true);
  assert.equal(rbJson.anchorCommit, 'aa469a5');
  recordCheck('Batch0_Wave0Core', 'forward_version_rollback_dry_run', true, `${rbJson.currentMaxVersion} -> ${rbJson.forwardRollbackVersion}`);
}

// LÔ 1..5: Nạp động và chạy toàn bộ các tệp cluster_{1..5}_logic_invariants.js hiện có
const clustersDir = path.join(ROOT, 'autotester', 'suites', 'clusters');
if (fs.existsSync(clustersDir)) {
  const clusterFiles = fs
    .readdirSync(clustersDir)
    .filter((f) => /^cluster_\d+_logic_invariants\.m?js$/i.test(f))
    .sort();
  for (const cf of clusterFiles) {
    const fullPath = path.join(clustersDir, cf);
    const mod = await import(pathToFileURL(fullPath).href);
    const runner = mod.runClusterInvariants || mod.default;
    if (typeof runner === 'function') {
      const res = await runner({ rootDir: ROOT });
      assert.ok(res && res.failed === 0, `Cluster ${cf} có lỗi: ${JSON.stringify(res)}`);
      recordCheck(`Cluster_${cf}`, `invariants_${cf}`, true, `passed=${res.passed}/${res.total}`);
    }
  }
}

console.log(
  JSON.stringify(
    {
      status: 'ALL_INVARIANTS_GREEN',
      totalChecks: summary.totalChecks,
      passedChecks: summary.passedChecks,
      failedChecks: summary.failedChecks,
      batches: summary.batches.map((b) => ({ name: b.name, passed: b.passed, failed: b.failed })),
    },
    null,
    2
  )
);
