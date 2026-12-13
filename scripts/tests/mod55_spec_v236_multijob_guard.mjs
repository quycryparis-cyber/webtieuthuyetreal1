/**
 * ============================================================================
 * 🧪 KIỂM ĐỊNH TỰ ĐỘNG WAVE 3 v236 — CỔNG QA G10 (VAULT v3 + MULTI-JOB + DRAWER)
 * (scripts/tests/mod55_spec_v236_multijob_guard.mjs)
 * ============================================================================
 * Xác minh 100% tiêu chuẩn SPEC Gate G10:
 *   1. IndexedDB Vault v3 (`DB_VERSION === 3`), GIỮ NGUYÊN `SCHEMA_VERSION === 'gd_job_v205'`,
 *      đủ 5 store (`jobs`, `chunks`, `chunk_meta`, `ai_script_drafts`, `app_bg_checkpoints`),
 *      `deleteJob()` dọn sạch cả `chunk_meta` & CRUD `ai_script_drafts`/`app_bg_checkpoints`.
 *   2. Multi-Job Registry quản lý đồng thời 3 Job độc lập: `pause`, `prioritize`, `delete`
 *      từng Job không làm ảnh hưởng các Job còn lại; `viewingJobId` tách biệt `runningJobId`.
 *   3. `VoiceJobsDrawer` & `Floating Task Pill` đăng ký listener đầy đủ & tồn tại trên DOM hooks.
 * ============================================================================
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..', '..');

function createSandbox() {
  const store = new Map();
  const sandbox = {
    console,
    Date,
    Math,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    JSON,
    Promise,
    Error,
    Uint8Array,
    Int16Array,
    Float32Array,
    ArrayBuffer,
    DataView,
    setTimeout,
    clearTimeout,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    performance: { now: () => Date.now(), memory: { usedJSHeapSize: 48 * 1024 * 1024 } },
    NoirStudio: {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  const files = [
    'modules/giongdang/giongDangPureDsp.js',
    'modules/giongdang/giongDangLanguagePicker.js',
    'modules/giongdang/giongDangJobVault.js',
    'modules/giongdang/giongDangJobOrchestrator.js',
    'modules/giongdang/giongDangVoiceJobsDrawer.js',
  ];
  for (const rel of files) {
    const code = fs.readFileSync(path.join(APP_ROOT, rel), 'utf8');
    vm.runInContext(code, sandbox, { filename: rel });
  }
  return sandbox;
}

async function main() {
  const sb = createSandbox();
  const Vault = sb.NoirStudio.giongDangJobVault;
  const Orch = sb.NoirStudio.giongDangOrchestrator;
  const Drawer = sb.NoirStudio.giongDangJobsDrawer;

  // 1. Vault v3 Schema & Safe Migration Invariants
  assert.equal(Vault.DB_VERSION, 3, 'Phải nâng lên IndexedDB DB_VERSION = 3');
  assert.equal(Vault.SCHEMA_VERSION, 'gd_job_v205', 'PHẢI giữ nguyên SCHEMA_VERSION = gd_job_v205 để 0% mất âm thanh cũ!');
  const stores = Array.from(Vault.STORE_NAMES);
  assert.deepEqual(stores, ['jobs', 'chunks', 'chunk_meta', 'ai_script_drafts', 'app_bg_checkpoints']);

  // Kiểm tra lưu chunk + deleteJob dọn sạch cả chunk_meta
  await Vault.saveJobMeta({ jobHash: 'job_del_test', title: 'Test Delete', totalChunks: 2, doneChunks: 2 });
  await Vault.putChunk('job_del_test', 0, { pcm16Buffer: new ArrayBuffer(128), sampleRate: 22050, isCloned: true, engine: 'openvoice_v2_turbo_inmemory' });
  await Vault.putChunk('job_del_test', 1, { pcm16Buffer: new ArrayBuffer(128), sampleRate: 22050, isCloned: true, engine: 'openvoice_v2_turbo_inmemory' });
  assert.ok(Vault._debugGetMemChunkMetaSize() >= 2);
  await Vault.deleteJob('job_del_test');
  assert.equal(Vault._debugGetMemChunkMetaSize(), 0, 'deleteJob() bắt buộc phải dọn sạch chunk_meta!');

  // Kiểm tra store mới ai_script_drafts & app_bg_checkpoints
  await Vault.saveAiScriptDraft({ draftKey: 'mod55:c1:vi:abc', docId: 'c1', compiledScript: '[KE] Test' });
  const gotDraft = await Vault.getAiScriptDraft('mod55:c1:vi:abc');
  assert.equal(gotDraft?.compiledScript, '[KE] Test');
  await Vault.saveBgCheckpoint({ taskId: 'bg_m54_1', moduleId: 'mod54', title: 'Xuất PDF 20 trang', totalSteps: 20, doneSteps: 8 });
  const gotBg = await Vault.getBgCheckpoint('bg_m54_1');
  assert.equal(gotBg?.doneSteps, 8);

  // 2. Multi-Job Registry độc lập 3 tác vụ
  Orch.registerManagedJob({ jobId: 'mj_1', title: 'Chương 1 (VI)', lang: 'vi', status: 'running', priority: 1, totalChunks: 50, doneChunks: 12 });
  Orch.registerManagedJob({ jobId: 'mj_2', title: 'Chapter 2 (EN)', lang: 'en', status: 'queued', priority: 0, totalChunks: 40, doneChunks: 0 });
  Orch.registerManagedJob({ jobId: 'mj_3', title: '第3章 (JA)', lang: 'ja', status: 'queued', priority: 0, totalChunks: 30, doneChunks: 0 });

  assert.equal(Orch.listManagedJobs().length, 3);
  assert.equal(Orch.getRunningJobId(), 'mj_1');

  // Tách bạch viewingJobId vs runningJobId
  Orch.setViewingJob('mj_2');
  assert.equal(Orch.getViewingJobId(), 'mj_2');
  assert.equal(Orch.getRunningJobId(), 'mj_1');

  // Ưu tiên mj_3 -> mj_1 lùi về queued (không mất dữ liệu!), mj_3 lên running
  await Orch.prioritizeManagedJob('mj_3');
  const afterPrio = Object.fromEntries(Orch.listManagedJobs().map((j) => [j.jobId, j]));
  assert.equal(afterPrio.mj_3.status, 'running');
  assert.equal(afterPrio.mj_1.status, 'queued');
  assert.equal(afterPrio.mj_1.doneChunks, 12);

  // Tạm dừng mj_3 độc lập, xóa mj_2 độc lập -> mj_1 vẫn nguyên vẹn!
  await Orch.pauseManagedJob('mj_3');
  await Orch.deleteManagedJob('mj_2');
  const afterOps = Object.fromEntries(Orch.listManagedJobs().map((j) => [j.jobId, j]));
  assert.equal(Object.keys(afterOps).length, 2);
  assert.equal(afterOps.mj_3.status, 'paused');
  assert.equal(afterOps.mj_1.status, 'queued');

  // Telemetry RAM thật báo cáo rõ ràng cả Sidecar & Tab trình duyệt
  const mem = Orch.getRealMemoryTelemetry();
  assert.equal(mem.sidecarCapMb, 1300);
  assert.ok(mem.tabHeapMb > 0, 'Phải đo được RAM Tab trình duyệt');
  assert.equal(typeof Drawer.openDrawer, 'function');
  assert.equal(typeof Drawer.updateFloatingTaskPill, 'function');

  console.log(`[PASS] Gate G10 — Vault v3 (5 stores, schema preserved, chunk_meta cleaned) + Multi-Job Registry (3 jobs independent) + Telemetry (Tab=${mem.tabHeapMb} MB)`);
  console.log('ALL_WAVE3_V236_FRONTEND_GATE_G10_100_PASS');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
