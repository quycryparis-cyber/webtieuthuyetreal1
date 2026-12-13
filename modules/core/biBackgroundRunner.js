/**
 * ============================================================================
 * 🛡️ BI BACKGROUND RUNNER — BỘ CHẠY NỀN 4 LỚP TOÀN APP (v237)
 * (modules/core/biBackgroundRunner.js)
 * ============================================================================
 * SPEC-BNS-MOD55-BG-v230 · Gate G12:
 *   - Lớp 1: Nhận diện hàng đợi Python tự trị (127.0.0.1:7865 / state.sqlite).
 *   - Lớp 2: Dedicated Timer Worker (`biBgTimerWorker.js`) + Web Lock +
 *            Screen Wake Lock + Silent Web Audio Keep-Alive (0.0001 gain).
 *   - Lớp 3: Bridge Capacitor Native Android Foreground Service
 *            (`window.Capacitor.Plugins.BiBackground`).
 *   - Lớp 4: Auto-Checkpoint vào IndexedDB v3 (`app_bg_checkpoints`) +
 *            Huy hiệu năng lực nền tảng trung thực (Desktop / Android FGS vs
 *            iOS Safari PWA).
 *   - KỶ LUẬT NHẢ TÀI NGUYÊN CỨNG (Gate G12): Ngay khi `activeTasks.size === 0`,
 *     lập tức nhả sạch Wake Lock, Web Lock, Silent Audio, Worker Timer và
 *     Android Foreground Service trong < 500 ms (trần cứng < 1.000 ms).
 * ============================================================================
 */
(function initBiBackgroundRunner(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const _activeTasks = new Map();
  const _listeners = new Set();
  const _pendingTimerCallbacks = new Map();

  let _timerSeq = 1;
  let _timerWorker = null;
  let _timerWorkerFailed = false;
  let _wakeLockSentinel = null;
  let _webLockRelease = null;
  let _webLockHeld = false;
  let _silentAudioCtx = null;
  let _silentAudioSource = null;
  let _androidFgsActive = false;
  let _lastAndroidUpdateTs = 0;
  let _lastReleaseDurationMs = 0;
  let _totalReleases = 0;
  let _visibilityHooked = false;

  function _tr(s) {
    return typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || '');
  }

  function _getNativePlugin() {
    return global.Capacitor?.Plugins?.BiBackground || null;
  }

  function _getVault() {
    return NS.giongDangJobVault || global.NoirGiongDangJobVault || null;
  }

  function getPlatformProfile() {
    const ua = String(global.navigator?.userAgent || '');
    const cap = global.Capacitor;
    const isNative = Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
    const capPlatform = isNative && typeof cap.getPlatform === 'function' ? String(cap.getPlatform() || '').toLowerCase() : '';
    const isIosUa = /iPad|iPhone|iPod/i.test(ua) || (ua.includes('Macintosh') && Number(global.navigator?.maxTouchPoints || 0) > 1);
    const isAndroidUa = /Android/i.test(ua);
    const hasNativeFgs = Boolean(_getNativePlugin() && typeof _getNativePlugin().startService === 'function');
    const supportsWakeLock = Boolean(global.navigator?.wakeLock && typeof global.navigator.wakeLock.request === 'function');
    const supportsWebLocks = Boolean(global.navigator?.locks && typeof global.navigator.locks.request === 'function');
    const supportsWorkerTimer = typeof global.Worker === 'function';

    if (capPlatform === 'android' || (isNative && hasNativeFgs)) {
      return {
        platform: 'android_capacitor',
        tier: 'native_fgs',
        badgeLabel: _tr('Android Native · Chạy nền chuẩn (Foreground Service)'),
        badgeTone: 'emerald',
        noticeText: _tr('Ứng dụng đang dùng dịch vụ chạy nền gốc của Android (hiển thị tiến độ trên thanh thông báo).'),
        supportsNativeFgs: hasNativeFgs,
        supportsWakeLock,
        supportsWebLocks,
        supportsWorkerTimer,
      };
    }
    if (capPlatform === 'ios' || isIosUa) {
      return {
        platform: capPlatform === 'ios' ? 'ios_capacitor' : 'ios_safari_pwa',
        tier: 'ios_checkpoint',
        badgeLabel: _tr('iOS Safari/PWA · Tự lưu Checkpoint từng bước'),
        badgeTone: 'amber',
        noticeText: _tr('iOS giới hạn tác vụ chạy ngầm trên trình duyệt; hãy giữ sáng màn hình khi xuất nặng — app tự lưu Checkpoint để tiếp tục nếu bị tạm ngưng.'),
        supportsNativeFgs: false,
        supportsWakeLock,
        supportsWebLocks,
        supportsWorkerTimer,
      };
    }
    if (isAndroidUa) {
      return {
        platform: 'android_web',
        tier: 'web_keepalive',
        badgeLabel: _tr('Android Web · Worker + WakeLock'),
        badgeTone: 'sky',
        noticeText: _tr('Đang bật giữ tiến độ bằng Worker & WakeLock. Cài bản APK để giữ CPU chạy nền khi tắt màn hình.'),
        supportsNativeFgs: false,
        supportsWakeLock,
        supportsWebLocks,
        supportsWorkerTimer,
      };
    }
    return {
      platform: 'desktop_web',
      tier: 'desktop_4layer',
      badgeLabel: _tr('PC / Desktop · Chạy nền 4 lớp (Trạm PC + Worker + WakeLock)'),
      badgeTone: 'cyan',
      noticeText: _tr('Giữ nhịp xử lý mượt ngay cả khi chuyển tab hoặc thu nhỏ cửa sổ.'),
      supportsNativeFgs: hasNativeFgs,
      supportsWakeLock,
      supportsWebLocks,
      supportsWorkerTimer,
    };
  }

  function _emitChange() {
    const snapshot = listActiveTasks();
    const diag = getDiagnostics();
    for (const fn of _listeners) {
      try { fn(snapshot, diag); } catch (_e) {}
    }
  }

  function _ensureTimerWorker() {
    if (_timerWorker || _timerWorkerFailed || typeof global.Worker !== 'function') return _timerWorker;
    try {
      const workerUrl = 'modules/core/biBgTimerWorker.js';
      const w = new global.Worker(workerUrl);
      w.onmessage = (evt) => {
        const d = evt && evt.data;
        if (!d || !d.id) return;
        const cb = _pendingTimerCallbacks.get(d.id);
        if (!cb) return;
        if (d.type === 'fire') {
          _pendingTimerCallbacks.delete(d.id);
          try { cb(); } catch (_e) {}
        } else if (d.type === 'tick') {
          try { cb(); } catch (_e) {}
        }
      };
      w.onerror = () => {
        _timerWorkerFailed = true;
        try { w.terminate(); } catch (_e) {}
        _timerWorker = null;
        // Giải phóng ngay các lời hứa đang đợi để không bao giờ treo
        for (const [id, cb] of Array.from(_pendingTimerCallbacks.entries())) {
          _pendingTimerCallbacks.delete(id);
          try { setTimeout(cb, 0); } catch (_e2) {}
        }
      };
      _timerWorker = w;
    } catch (_eW) {
      _timerWorkerFailed = true;
      _timerWorker = null;
    }
    return _timerWorker;
  }

  function _terminateTimerWorker() {
    for (const [id, cb] of Array.from(_pendingTimerCallbacks.entries())) {
      _pendingTimerCallbacks.delete(id);
      try { setTimeout(cb, 0); } catch (_e) {}
    }
    if (_timerWorker) {
      try { _timerWorker.postMessage({ cmd: 'clearAll' }); } catch (_e1) {}
      try { _timerWorker.terminate(); } catch (_e2) {}
      _timerWorker = null;
    }
  }

  /**
   * Hẹn giờ không bị bóp khi tab ẩn (dùng Dedicated Worker khi có tác vụ chạy nền).
   */
  function sleep(ms = 0) {
    const delay = Math.max(0, Number(ms) || 0);
    const w = _activeTasks.size > 0 ? _ensureTimerWorker() : null;
    if (!w) {
      return new Promise((resolve) => setTimeout(resolve, delay));
    }
    const id = _timerSeq++;
    return new Promise((resolve) => {
      _pendingTimerCallbacks.set(id, resolve);
      try {
        w.postMessage({ cmd: 'setTimeout', id, delayMs: delay });
      } catch (_e) {
        _pendingTimerCallbacks.delete(id);
        setTimeout(resolve, delay);
      }
    });
  }

  function yieldTick() {
    return sleep(0);
  }

  function _acquireWebLock() {
    if (_webLockHeld) return;
    if (!global.navigator?.locks || typeof global.navigator.locks.request !== 'function') return;
    _webLockHeld = true;
    try {
      global.navigator.locks.request('bi_novel_bg_runner_lock', { mode: 'exclusive' }, () => {
        return new Promise((resolve) => {
          if (_activeTasks.size === 0) {
            _webLockHeld = false;
            resolve();
            return;
          }
          _webLockRelease = () => {
            _webLockRelease = null;
            _webLockHeld = false;
            resolve();
          };
        });
      }).catch(() => {
        _webLockHeld = false;
        _webLockRelease = null;
      });
    } catch (_e) {
      _webLockHeld = false;
      _webLockRelease = null;
    }
  }

  function _releaseWebLock() {
    if (typeof _webLockRelease === 'function') {
      try { _webLockRelease(); } catch (_e) {}
    }
    _webLockRelease = null;
    _webLockHeld = false;
  }

  async function _acquireWakeLock() {
    if (_wakeLockSentinel) return;
    if (!global.navigator?.wakeLock || typeof global.navigator.wakeLock.request !== 'function') return;
    try {
      const sentinel = await global.navigator.wakeLock.request('screen');
      if (_activeTasks.size === 0) {
        try { await sentinel.release(); } catch (_eR) {}
        return;
      }
      _wakeLockSentinel = sentinel;
      if (typeof sentinel.addEventListener === 'function') {
        sentinel.addEventListener('release', () => {
          if (_wakeLockSentinel === sentinel) _wakeLockSentinel = null;
        });
      }
    } catch (_e) {
      _wakeLockSentinel = null;
    }
  }

  function _releaseWakeLock() {
    const sentinel = _wakeLockSentinel;
    _wakeLockSentinel = null;
    if (sentinel && typeof sentinel.release === 'function') {
      try {
        const p = sentinel.release();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_e) {}
    }
  }

  function _acquireSilentAudio() {
    if (_silentAudioCtx) return;
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (typeof AudioCtx !== 'function') return;
    try {
      const ctx = new AudioCtx();
      const gain = ctx.createGain();
      // Mức cực nhỏ 0.0001 (hoàn toàn không nghe thấy, đủ giữ hàng đợi audio không ngủ)
      gain.gain.value = 0.0001;
      const src = typeof ctx.createConstantSource === 'function'
        ? ctx.createConstantSource()
        : ctx.createOscillator();
      if (src.frequency) src.frequency.value = 20;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        ctx.resume().catch(() => {});
      }
      _silentAudioCtx = ctx;
      _silentAudioSource = src;
    } catch (_e) {
      _silentAudioCtx = null;
      _silentAudioSource = null;
    }
  }

  function _releaseSilentAudio() {
    const src = _silentAudioSource;
    const ctx = _silentAudioCtx;
    _silentAudioSource = null;
    _silentAudioCtx = null;
    if (src) {
      try { src.stop(); } catch (_e1) {}
      try { src.disconnect(); } catch (_e2) {}
    }
    if (ctx) {
      try {
        const p = typeof ctx.close === 'function' ? ctx.close() : null;
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_e3) {}
    }
  }

  function _startAndroidFgs(task) {
    const plugin = _getNativePlugin();
    if (!plugin || typeof plugin.startService !== 'function') return;
    _androidFgsActive = true;
    _lastAndroidUpdateTs = Date.now();
    try {
      const p = plugin.startService({
        title: String(task?.title || _tr('Sổ Tay Tiểu Thuyết Bi — Đang xử lý nền')),
        body: String(task?.statusText || _tr('Đang xử lý tác vụ, vui lòng chờ...')),
        progress: Math.max(0, Math.min(100, Math.round(Number(task?.progressPct || 0)))),
        max: 100,
        indeterminate: !Number(task?.totalSteps || 0),
      });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_e) {}
  }

  function _updateAndroidFgs(task) {
    if (!_androidFgsActive) return;
    const now = Date.now();
    if (now - _lastAndroidUpdateTs < 400) return;
    _lastAndroidUpdateTs = now;
    const plugin = _getNativePlugin();
    if (!plugin || typeof plugin.updateProgress !== 'function') return;
    try {
      const p = plugin.updateProgress({
        title: String(task?.title || _tr('Sổ Tay Tiểu Thuyết Bi — Đang xử lý nền')),
        body: String(task?.statusText || `${task?.doneSteps || 0}/${task?.totalSteps || 1}`),
        progress: Math.max(0, Math.min(100, Math.round(Number(task?.progressPct || 0)))),
        max: 100,
      });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_e) {}
  }

  function _stopAndroidFgs() {
    if (!_androidFgsActive) return;
    _androidFgsActive = false;
    const plugin = _getNativePlugin();
    if (!plugin || typeof plugin.stopService !== 'function') return;
    try {
      const p = plugin.stopService();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_e) {}
  }

  function _hookVisibilityOnce() {
    if (_visibilityHooked || typeof document === 'undefined') return;
    _visibilityHooked = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && _activeTasks.size > 0 && !_wakeLockSentinel) {
        _acquireWakeLock();
      }
    });
  }

  function _acquireAllLayers(firstTask) {
    _hookVisibilityOnce();
    _ensureTimerWorker();
    _acquireWebLock();
    _acquireWakeLock();
    if (firstTask && firstTask.keepAudioAlive !== false) {
      _acquireSilentAudio();
    }
    _startAndroidFgs(firstTask);
  }

  /**
   * Gate G12: Nhả sạch 100% tài nguyên (Wake Lock, Web Lock, Silent Audio,
   * Timer Worker, Android Foreground Service) trong < 500 ms khi không còn tác vụ.
   */
  function _releaseAllLayers() {
    const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    _releaseWakeLock();
    _releaseWebLock();
    _releaseSilentAudio();
    _terminateTimerWorker();
    _stopAndroidFgs();
    const t1 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    _lastReleaseDurationMs = Math.max(0, Number((t1 - t0).toFixed(2)));
    _totalReleases += 1;
  }

  async function saveCheckpoint(taskId, data = {}) {
    const vault = _getVault();
    if (!vault || typeof vault.saveBgCheckpoint !== 'function') return null;
    try {
      return await vault.saveBgCheckpoint({
        taskId: String(taskId),
        moduleId: String(data.moduleId || 'generic'),
        title: String(data.title || 'Tác vụ nền'),
        status: String(data.status || 'running'),
        totalSteps: Number(data.totalSteps || 1),
        doneSteps: Number(data.doneSteps || 0),
        payloadJson: typeof data.payloadJson === 'string' ? data.payloadJson : JSON.stringify(data.payload || {}),
      });
    } catch (_e) {
      return null;
    }
  }

  async function getCheckpoint(taskId) {
    const vault = _getVault();
    if (!vault || typeof vault.getBgCheckpoint !== 'function') return null;
    try { return await vault.getBgCheckpoint(String(taskId)); } catch (_e) { return null; }
  }

  async function listCheckpoints(moduleId = '') {
    const vault = _getVault();
    if (!vault || typeof vault.listBgCheckpoints !== 'function') return [];
    try { return await vault.listBgCheckpoints(moduleId); } catch (_e) { return []; }
  }

  async function clearCheckpoint(taskId) {
    const vault = _getVault();
    if (!vault || typeof vault.deleteBgCheckpoint !== 'function') return;
    try { await vault.deleteBgCheckpoint(String(taskId)); } catch (_e) {}
  }

  function beginTask(meta = {}) {
    const id = String(meta.id || `bg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    const wasEmpty = _activeTasks.size === 0;
    const task = {
      id,
      moduleId: String(meta.moduleId || 'app'),
      title: String(meta.title || _tr('Đang xử lý tác vụ nền')),
      statusText: String(meta.statusText || _tr('Đang khởi chạy...')),
      totalSteps: Math.max(1, Number(meta.totalSteps || 1)),
      doneSteps: Math.max(0, Number(meta.doneSteps || 0)),
      progressPct: Math.max(0, Math.min(100, Number(meta.progressPct || 0))),
      keepAudioAlive: meta.keepAudioAlive !== false,
      persistCheckpoint: meta.persistCheckpoint !== false,
      cancelled: false,
      startedAt: Date.now(),
      updatedAt: Date.now(),
      _lastCpTs: 0,
    };
    _activeTasks.set(id, task);
    if (wasEmpty) {
      _acquireAllLayers(task);
    } else {
      _updateAndroidFgs(task);
    }
    if (task.persistCheckpoint) {
      saveCheckpoint(id, {
        moduleId: task.moduleId,
        title: task.title,
        status: 'running',
        totalSteps: task.totalSteps,
        doneSteps: task.doneSteps,
        payload: meta.checkpointPayload || {},
      });
    }
    _emitChange();
    return task;
  }

  function updateTask(id, patch = {}) {
    const task = _activeTasks.get(String(id));
    if (!task) return null;
    if (patch.title !== undefined) task.title = String(patch.title);
    if (patch.statusText !== undefined) task.statusText = String(patch.statusText);
    if (patch.totalSteps !== undefined) task.totalSteps = Math.max(1, Number(patch.totalSteps) || 1);
    if (patch.doneSteps !== undefined) task.doneSteps = Math.max(0, Number(patch.doneSteps) || 0);
    if (patch.progressPct !== undefined) {
      task.progressPct = Math.max(0, Math.min(100, Math.round(Number(patch.progressPct) || 0)));
    } else {
      task.progressPct = Math.max(0, Math.min(100, Math.round((task.doneSteps / Math.max(1, task.totalSteps)) * 100)));
    }
    task.updatedAt = Date.now();
    _updateAndroidFgs(task);

    if (task.persistCheckpoint && (patch.forceCheckpoint || task.updatedAt - task._lastCpTs >= 1000 || task.doneSteps >= task.totalSteps)) {
      task._lastCpTs = task.updatedAt;
      saveCheckpoint(task.id, {
        moduleId: task.moduleId,
        title: task.title,
        status: 'running',
        totalSteps: task.totalSteps,
        doneSteps: task.doneSteps,
        payload: patch.checkpointPayload || {},
      });
    }
    _emitChange();
    return task;
  }

  function cancelTask(id) {
    const task = _activeTasks.get(String(id));
    if (task) task.cancelled = true;
    _emitChange();
  }

  function endTask(id, opts = {}) {
    const key = String(id);
    const task = _activeTasks.get(key);
    _activeTasks.delete(key);
    if (task && task.persistCheckpoint) {
      if (opts.clearCheckpoint !== false) {
        clearCheckpoint(key);
      } else {
        saveCheckpoint(key, {
          moduleId: task.moduleId,
          title: task.title,
          status: String(opts.status || 'paused'),
          totalSteps: task.totalSteps,
          doneSteps: task.doneSteps,
          payload: opts.checkpointPayload || {},
        });
      }
    }
    if (_activeTasks.size === 0) {
      _releaseAllLayers();
    }
    _emitChange();
  }

  /**
   * Wrapper chuẩn cho mọi tác vụ nặng toàn app:
   * đảm bảo `endTask()` luôn chạy trong `finally` kể cả khi throw lỗi.
   */
  async function runTask(meta, asyncFn) {
    const task = beginTask(meta);
    const ctx = {
      taskId: task.id,
      sleep,
      yieldTick,
      isCancelled: () => Boolean(task.cancelled),
      update: (doneSteps, totalSteps, statusText, checkpointPayload) =>
        updateTask(task.id, { doneSteps, totalSteps, statusText, checkpointPayload }),
      saveCheckpoint: (payload) =>
        saveCheckpoint(task.id, {
          moduleId: task.moduleId,
          title: task.title,
          status: 'running',
          totalSteps: task.totalSteps,
          doneSteps: task.doneSteps,
          payload,
        }),
    };
    let failed = false;
    try {
      return await asyncFn(ctx);
    } catch (err) {
      failed = true;
      throw err;
    } finally {
      endTask(task.id, {
        status: failed ? 'paused' : 'completed',
        clearCheckpoint: !failed && meta?.clearCheckpointOnFinish !== false,
      });
    }
  }

  function listActiveTasks() {
    return Array.from(_activeTasks.values()).map((t) => ({
      id: t.id,
      moduleId: t.moduleId,
      title: t.title,
      statusText: t.statusText,
      doneSteps: t.doneSteps,
      totalSteps: t.totalSteps,
      progressPct: t.progressPct,
      cancelled: t.cancelled,
      startedAt: t.startedAt,
      updatedAt: t.updatedAt,
    }));
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    _listeners.add(listener);
    return () => _listeners.delete(listener);
  }

  function getDiagnostics() {
    return {
      activeCount: _activeTasks.size,
      wakeLockHeld: Boolean(_wakeLockSentinel),
      webLockHeld: Boolean(_webLockHeld),
      silentAudioActive: Boolean(_silentAudioCtx),
      timerWorkerActive: Boolean(_timerWorker),
      androidFgsActive: Boolean(_androidFgsActive),
      lastReleaseDurationMs: _lastReleaseDurationMs,
      totalReleases: _totalReleases,
      platform: getPlatformProfile(),
    };
  }

  const api = Object.freeze({
    VERSION: 'v237-4layer-bg',
    getPlatformProfile,
    beginTask,
    updateTask,
    cancelTask,
    endTask,
    runTask,
    sleep,
    yieldTick,
    listActiveTasks,
    subscribe,
    saveCheckpoint,
    getCheckpoint,
    listCheckpoints,
    clearCheckpoint,
    getDiagnostics,
  });

  NS.biBackgroundRunner = api;
  global.BiBackgroundRunner = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : window));
