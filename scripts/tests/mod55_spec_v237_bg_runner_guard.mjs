#!/usr/bin/env node
/**
 * ============================================================================
 * 🛡️ GATE G12 & TEST MATRIX VERIFICATION GUARD (v237 — Wave 4)
 * (scripts/tests/mod55_spec_v237_bg_runner_guard.mjs)
 * ============================================================================
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

function loadInContext(relPath, ctx) {
  const code = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  vm.runInContext(code, ctx, { filename: relPath });
}

async function main() {
  // 1. Verify Android Native Java Plugin line count (< 180 lines) & 0 third-party deps
  const svcJava = fs.readFileSync(path.join(ROOT, 'scripts/android-native/BiBackgroundService.java'), 'utf8');
  const plgJava = fs.readFileSync(path.join(ROOT, 'scripts/android-native/BiBackgroundPlugin.java'), 'utf8');
  const totalJavaLines = svcJava.split(/\r?\n/).length + plgJava.split(/\r?\n/).length;
  assert.ok(totalJavaLines < 180, `Expected < 180 total Java lines, got ${totalJavaLines}`);
  assert.ok(svcJava.includes('FOREGROUND_SERVICE_TYPE_DATA_SYNC'), 'Missing DATA_SYNC FGS type');
  assert.ok(svcJava.includes('FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK'), 'Missing MEDIA_PLAYBACK FGS type');
  assert.ok(svcJava.includes('PARTIAL_WAKE_LOCK'), 'Missing PARTIAL_WAKE_LOCK');
  assert.ok(plgJava.includes('@CapacitorPlugin(name = "BiBackground")'), 'Missing @CapacitorPlugin');
  assert.ok(plgJava.includes('resumeTimers()'), 'Missing webView.resumeTimers()');

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  for (const k of Object.keys(allDeps)) {
    assert.ok(!/foreground-service|background-mode|background-runner/i.test(k), `Unexpected 3rd-party bg npm dep: ${k}`);
  }

  // 2. Dry-run scripts/patch-android-bg-service.mjs on a temp mock Capacitor android/ tree
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bi-android-patch-'));
  try {
    const pkgDir = path.join(tmpDir, 'app/src/main/java/com/maihaidang/binovelstudio');
    fs.mkdirSync(pkgDir, { recursive: true });
    fs.writeFileSync(
      path.join(pkgDir, 'MainActivity.java'),
      'package com.maihaidang.binovelstudio;\nimport com.getcapacitor.BridgeActivity;\npublic class MainActivity extends BridgeActivity {}\n',
      'utf8'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'app/src/main/AndroidManifest.xml'),
      '<?xml version="1.0" encoding="utf-8"?>\n<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n    <application android:label="Bi">\n    </application>\n</manifest>\n',
      'utf8'
    );
    execFileSync(process.execPath, [path.join(ROOT, 'scripts/patch-android-bg-service.mjs'), tmpDir], { stdio: 'pipe' });
    assert.ok(fs.existsSync(path.join(pkgDir, 'BiBackgroundService.java')), 'BiBackgroundService.java not copied');
    assert.ok(fs.existsSync(path.join(pkgDir, 'BiBackgroundPlugin.java')), 'BiBackgroundPlugin.java not copied');
    const mainJava = fs.readFileSync(path.join(pkgDir, 'MainActivity.java'), 'utf8');
    assert.ok(mainJava.includes('registerPlugin(BiBackgroundPlugin.class);'), 'MainActivity did not register BiBackgroundPlugin');
    const manifest = fs.readFileSync(path.join(tmpDir, 'app/src/main/AndroidManifest.xml'), 'utf8');
    for (const req of [
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
      'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.WAKE_LOCK',
      'android:name=".BiBackgroundService"',
      'android:foregroundServiceType="dataSync|mediaPlayback"',
    ]) {
      assert.ok(manifest.includes(req), `Patched AndroidManifest.xml missing ${req}`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/build-apps.yml'), 'utf8');
  assert.ok(wf.includes('node scripts/patch-android-bg-service.mjs android'), 'build-apps.yml missing patch-android-bg-service.mjs');

  // 3. Test BiBackgroundRunner 4-Layer Acquisition & Hard < 500ms Release Discipline (Gate G12)
  const counters = {
    wakeAcquire: 0,
    wakeRelease: 0,
    webLockAcquire: 0,
    webLockRelease: 0,
    audioCreate: 0,
    audioClose: 0,
    workerCreate: 0,
    workerTerminate: 0,
    workerTimerFires: 0,
    fgsStart: 0,
    fgsUpdate: 0,
    fgsStop: 0,
  };

  class MockWorker {
    constructor(url) {
      this.url = url;
      counters.workerCreate += 1;
      this._timers = new Map();
    }
    postMessage(msg) {
      if (msg.cmd === 'setTimeout') {
        const h = setTimeout(() => {
          counters.workerTimerFires += 1;
          this.onmessage?.({ data: { type: 'fire', id: msg.id } });
        }, Math.min(20, msg.delayMs || 0));
        this._timers.set(msg.id, h);
      } else if (msg.cmd === 'clearAll') {
        for (const h of this._timers.values()) clearTimeout(h);
        this._timers.clear();
      }
    }
    terminate() {
      for (const h of this._timers.values()) clearTimeout(h);
      this._timers.clear();
      counters.workerTerminate += 1;
    }
  }

  class MockAudioContext {
    constructor() {
      counters.audioCreate += 1;
      this.state = 'running';
      this.destination = {};
    }
    createGain() { return { gain: { value: 1 }, connect() {} }; }
    createConstantSource() { return { connect() {}, start() {}, stop() {}, disconnect() {} }; }
    close() { counters.audioClose += 1; this.state = 'closed'; return Promise.resolve(); }
  }

  let currentUA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0';
  let capNative = true;
  let capPlat = 'android';

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    Date,
    Math,
    performance,
    Promise,
    Map,
    Set,
    Array,
    Object,
    JSON,
    Number,
    String,
    Boolean,
    Uint8Array,
    Int16Array,
    ArrayBuffer,
    Blob,
    Worker: MockWorker,
    AudioContext: MockAudioContext,
    navigator: {
      get userAgent() { return currentUA; },
      maxTouchPoints: 0,
      wakeLock: {
        request: async () => {
          counters.wakeAcquire += 1;
          return {
            addEventListener() {},
            release: async () => { counters.wakeRelease += 1; },
          };
        },
      },
      locks: {
        request: (_name, _opts, cb) => {
          counters.webLockAcquire += 1;
          return Promise.resolve(cb()).finally(() => {
            counters.webLockRelease += 1;
          });
        },
      },
    },
    Capacitor: {
      isNativePlatform: () => capNative,
      getPlatform: () => capPlat,
      Plugins: {
        BiBackground: {
          startService: async () => { counters.fgsStart += 1; return { ok: true }; },
          updateProgress: async () => { counters.fgsUpdate += 1; return { ok: true }; },
          stopService: async () => { counters.fgsStop += 1; return { ok: true }; },
        },
      },
    },
    NoirStudio: {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);

  loadInContext('modules/giongdang/giongDangJobVault.js', ctx);
  loadInContext('modules/core/biBackgroundRunner.js', ctx);
  loadInContext('modules/giongdang/giongDangLanguagePicker.js', ctx);
  loadInContext('modules/giongdang/giongDangAiScriptAssistant.js', ctx);

  const bg = sandbox.NoirStudio.biBackgroundRunner;
  assert.ok(bg, 'BiBackgroundRunner not exported');

  // Platform profile checks (Android Native, iOS Safari PWA, Desktop)
  assert.equal(bg.getPlatformProfile().tier, 'native_fgs');
  capNative = false;
  capPlat = '';
  currentUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';
  const iosProfile = bg.getPlatformProfile();
  assert.equal(iosProfile.tier, 'ios_checkpoint');
  assert.ok(iosProfile.noticeText.includes('Checkpoint'), 'iOS honest notice should mention Checkpoint');
  currentUA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0';
  assert.equal(bg.getPlatformProfile().tier, 'desktop_4layer');

  // Re-enable Android Native plugin mock for full 4-layer lifecycle test
  capNative = true;
  capPlat = 'android';

  const t1 = bg.beginTask({ id: 'task_a', moduleId: 'mod54', title: 'PDF Export', totalSteps: 5 });
  const t2 = bg.beginTask({ id: 'task_b', moduleId: 'mod46', title: 'OCR Scan', totalSteps: 3 });
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(counters.wakeAcquire, 1, 'WakeLock should acquire once for overlapping tasks');
  assert.equal(counters.webLockAcquire, 1, 'WebLock should acquire once');
  assert.equal(counters.audioCreate, 1, 'Silent audio should acquire once');
  assert.equal(counters.fgsStart, 1, 'Android FGS should start once');

  // Worker timer bridge check while task active
  await bg.sleep(10);
  assert.ok(counters.workerTimerFires >= 1, 'Worker timer bridge did not fire during active task');

  // Checkpoint persistence check
  bg.updateTask('task_a', { doneSteps: 3, totalSteps: 5, statusText: '3/5', forceCheckpoint: true, checkpointPayload: { page: 3 } });
  const cp = await bg.getCheckpoint('task_a');
  assert.ok(cp && cp.doneSteps === 3, 'Checkpoint was not persisted to Vault v3');

  // Finish task A -> resources MUST remain held because task B is still active
  bg.endTask('task_a', { status: 'completed', clearCheckpoint: true });
  assert.equal(counters.fgsStop, 0, 'FGS must not stop while task_b is active');
  assert.equal(counters.wakeRelease, 0, 'WakeLock must not release while task_b is active');

  // Finish task B -> ALL resources MUST release in < 500ms!
  bg.endTask('task_b', { status: 'completed', clearCheckpoint: true });
  await new Promise((r) => setTimeout(r, 20));
  const diag = bg.getDiagnostics();
  assert.equal(diag.activeCount, 0);
  assert.equal(diag.wakeLockHeld, false);
  assert.equal(diag.webLockHeld, false);
  assert.equal(diag.silentAudioActive, false);
  assert.equal(diag.timerWorkerActive, false);
  assert.equal(diag.androidFgsActive, false);
  assert.ok(diag.lastReleaseDurationMs < 500, `Release took too long: ${diag.lastReleaseDurationMs}ms`);
  assert.equal(counters.wakeRelease, 1);
  assert.equal(counters.webLockRelease, 1);
  assert.equal(counters.audioClose, 1);
  assert.equal(counters.workerTerminate, 1);
  assert.equal(counters.fgsStop, 1);

  // Exception safety via runTask(): throw inside task must still release 100% of resources
  let caughtErr = false;
  try {
    await bg.runTask({ id: 'task_err', moduleId: 'mod37', title: 'Drive Fail Test', totalSteps: 2 }, async (taskCtx) => {
      await taskCtx.sleep(5);
      throw new Error('simulated_network_drop');
    });
  } catch (_e) {
    caughtErr = true;
  }
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(caughtErr, 'runTask should rethrow error');
  assert.equal(bg.getDiagnostics().activeCount, 0, 'runTask leaked active task on error');
  assert.equal(bg.getDiagnostics().androidFgsActive, false, 'runTask leaked FGS on error');
  assert.equal(counters.fgsStop, 2, 'FGS did not stop after runTask throw');

  // 4. Verify all heavy-task module integrations exist in source
  const wiredFiles = [
    'modules/giongdang/giongDangJobVault.js',
    'modules/giongdang/giongDangJobOrchestrator.js',
    'modules/giongdang/giongDangVoiceJobsDrawer.js',
    'modules/dangluoicheptay/handwritingEngine.js',
    'mod54_dangluoicheptay_studio.js',
    'mod46_danglovepdf_and_doc_converter.js',
    'modules/pdf/universalSmartConverter.js',
    'mod26_pdf_docx_epub_custom_book_exporter.js',
    'modules/lang-learning/engines/langLearningEngine.js',
    'mod37_workspace_export_and_gdrive_sync.js',
    'modules/paint/paintTimelapse.js',
  ];
  for (const rel of wiredFiles) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(src.includes('biBackgroundRunner'), `Missing BiBackgroundRunner wiring in ${rel}`);
  }

  // 5. Test Matrix Scenario 1 (6-language detection) & Scenario 2 (18,000-word manuscript split)
  const picker = sandbox.NoirStudio.giongDangLangPicker;
  const aiAssist = sandbox.NoirStudio.giongDangAiScript;
  const samples6 = {
    vi: 'Trời mưa tầm tã trên con đường cũ, ánh đèn vàng hắt bóng dài lặng lẽ.',
    'zh-CN': '今天天气很好，我们在图书馆里认真讨论人工智能的发展前景。',
    'zh-TW': '臺灣的夜市裡充滿各種傳統美食與熱鬧的燈火，讓人流連忘返。',
    en: 'The midnight express thundered across the iron bridge under a silver crescent moon.',
    ja: '静かな夜に桜の花びらがゆっくりと風に乗って舞い落ちている。',
    ko: '고요한 새벽 공기를 마시며 오래된 서점 앞을 천천히 걸어갔다.',
  };
  for (const [lang, txt] of Object.entries(samples6)) {
    const det = picker.detectPrimaryLanguage(txt);
    assert.equal(det.lang, lang, `6-lang matrix mismatch for ${lang}: got ${det.lang}`);
  }
  assert.equal(picker.LANGUAGES_6.length, 6, 'Must have exactly 6 supported languages');
  assert.ok(!picker.LANGUAGES_6.some((l) => l.code === 'fr'), 'French must NOT be in supported languages');

  // 18,000+ words (~552 sentences) stress split
  const onePara =
    'Đêm đã về khuya trên sườn đồi phủ sương mờ, gió thổi qua hàng thông vi vu như lời thì thầm từ quá khứ xa xăm. ' +
    '“Khoan đã, cậu có nghe thấy tiếng bước chân phía sau cánh cửa gỗ kia không?” Minh khẽ hỏi, tay siết chặt cán đèn pin. ' +
    'Lan gật đầu bình tĩnh đáp: “Đừng hoảng loạn, cứ bước chậm thôi và giữ ánh sáng chiếu sát mặt đất nhé.” ';
  const bigDoc = Array.from({ length: 245 }, () => onePara).join('\n\n');
  const wordCount = aiAssist.countWordsMultilingual(bigDoc, 'vi');
  assert.ok(wordCount >= 18000, `Expected >= 18000 words, got ${wordCount}`);
  const parts = aiAssist.splitIntoSentenceSafeParts(bigDoc, 'vi', 1800);
  assert.ok(parts.length >= 9, `Expected >= 9 parts for 18k words, got ${parts.length}`);
  const joinedWords = parts.reduce((acc, p) => acc + aiAssist.countWordsMultilingual(p.rawText, 'vi'), 0);
  assert.equal(joinedWords, wordCount, 'Word loss detected in 18,000-word split');
  for (const p of parts) {
    const openQ = (p.rawText.match(/“/g) || []).length;
    const closeQ = (p.rawText.match(/”/g) || []).length;
    assert.equal(openQ, closeQ, `Broken dialogue quote in part ${p.partIndex}`);
  }

  console.log(
    `[Gate G12 & Test Matrix] PASS | javaLines=${totalJavaLines} (<180) | releaseMs=${diag.lastReleaseDurationMs}ms (<500ms) | wiredModules=${wiredFiles.length} | 18kWords=${wordCount} -> ${parts.length} parts (0% loss, 0% broken quotes)`
  );
  console.log('ALL_WAVE4_V237_QA_GATE_G12_AND_MATRIX_100_PASS');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
