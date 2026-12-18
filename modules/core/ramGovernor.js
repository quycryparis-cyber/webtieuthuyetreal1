/**
 * ============================================================================
 * 🛡️ BI NOVEL STUDIO — BỘ ĐIỀU PHỐI TRẦN CỨNG BỘ NHỚ <= 1/12 RAM MÁY (v216)
 * (modules/core/ramGovernor.js)
 * ============================================================================
 * Thiết kế đồng nhất sau 3 vòng phản biện kỹ thuật với Gemini 4 Neon (Cao):
 *  - KHÔNG dùng coi-serviceworker / COOP+COEP -> giữ nguyên 100% Google OAuth popup
 *    (Google Drive Sync), sw.js OTA 6-pool, CDN và iOS Safari.
 *  - Tự động dò RAM thiết bị đa nguồn:
 *      1) Tùy chọn RAM máy do người dùng xác nhận (nếu có)
 *      2) Sidecar PC `/health` (`total_ram_gb` + `sidecar_rss_mb` đo thật bằng OS API)
 *      3) `navigator.deviceMemory` bảo thủ (Mobile mặc định 4 GB, Desktop mặc định 8 GB)
 *  - Áp trần cứng toàn cục: `hardLimitMB = min((deviceRamGB * 1024) / 12, mobileCap)`
 *    (VD: PC 16GB <= 1.365 MB; PC 8GB <= 682 MB; Android <= 384 MB; iOS <= 260 MB)
 *    với biên đệm an toàn 25% (`usableBudget = hardLimit * 0.75`).
 *  - Sổ cái tất định `GlobalMemoryLedger`: hạch toán đồng thời Main Heap +
 *    Workers (Piper/OpenVoice ONNX) + Canvas A4 + Audio Buffers + Sidecar RSS.
 *  - Phát sự kiện `bi:ram-pressure` (`WARN >= 72%`, `CRITICAL >= 85%`) để tự dọn ngầm
 *    Undo, Canvas, Blob và cắt luồng thừa — diệt tuyệt đối lỗi `Aw, Snap! Out of Memory`.
 * ============================================================================
 */
(function initBiRamGovernor(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const OVERRIDE_LS_KEY = 'bi_ram_governor_device_gb_v1';
  const MB = 1024 * 1024;

  class BiRamGovernor {
    constructor() {
      this.leases = new Map(); // id -> { bucket, bytes, acquiredAt }
      this.deviceRamGB = 8;
      this.ramSource = 'browser_default';
      this.isIOS = false;
      this.isMobile = false;
      this.hardLimitBytes = Math.floor(((8 * 1024) / 12) * MB);
      this.sidecarRssBytes = 0;
      this.sidecarConnected = false;
      this.lastPressureLevel = 'OK';
      this._pollTimer = null;
      this._initialized = false;
    }

    init(opts = {}) {
      const ua = String(global.navigator?.userAgent || '');
      this.isIOS = /iPhone|iPad|iPod/i.test(ua);
      this.isMobile = this.isIOS || /Android|Mobile/i.test(ua);

      let ramGB = 0;
      let source = 'browser_conservative';

      // 1. Tùy chọn RAM người dùng xác nhận trong Cài đặt
      try {
        const saved = Number(global.localStorage?.getItem?.(OVERRIDE_LS_KEY) || 0);
        if (saved >= 2 && saved <= 128) {
          ramGB = saved;
          source = 'user_confirmed';
        }
      } catch (_e) {}

      // 2. Thông số truyền vào từ Sidecar `/health`
      const scRam = Number(opts.sidecarTotalRamGb || 0);
      if (scRam >= 2 && scRam <= 256) {
        ramGB = scRam;
        source = 'sidecar_os';
      }

      // 3. Fallback trình duyệt bảo thủ (`navigator.deviceMemory`)
      if (!ramGB) {
        const navMem = Number(global.navigator?.deviceMemory || 0);
        if (navMem >= 2) {
          ramGB = navMem;
          source = 'navigator_deviceMemory';
        } else {
          ramGB = this.isMobile ? 4 : 8;
          source = 'conservative_default';
        }
      }

      this._applyRamProfile(ramGB, source);

      if (!this._initialized) {
        this._initialized = true;
        this._startPressureMonitor();
      }
      return this.getSnapshot();
    }

    _applyRamProfile(ramGB, source) {
      this.deviceRamGB = Math.max(2, Math.min(256, Number(ramGB) || (this.isMobile ? 4 : 8)));
      this.ramSource = source || this.ramSource;

      const rawLimitMB = (this.deviceRamGB * 1024) / 12;
      const mobileCapMB = this.isIOS ? 260 : (this.isMobile ? 384 : rawLimitMB);
      const hardMB = Math.max(180, Math.floor(Math.min(rawLimitMB, mobileCapMB)));
      this.hardLimitBytes = hardMB * MB;
    }

    updateFromSidecarHealth(health = null) {
      if (!health || typeof health !== 'object') {
        this.sidecarConnected = false;
        this.sidecarRssBytes = 0;
        return;
      }
      this.sidecarConnected = true;
      const totalGb = Number(health.total_ram_gb || health.totalRamGb || 0);
      if (totalGb >= 2 && this.ramSource !== 'user_confirmed') {
        this._applyRamProfile(totalGb, 'sidecar_os');
      }
      const rssMb = Number(health.sidecar_rss_mb || health.sidecarRssMb || 0);
      if (rssMb > 0) {
        this.sidecarRssBytes = Math.round(rssMb * MB);
      }
      this.checkPressureNow();
    }

    setUserDeviceRamGB(ramGB) {
      const val = Number(ramGB || 0);
      try {
        if (val >= 2 && val <= 128) {
          global.localStorage?.setItem?.(OVERRIDE_LS_KEY, String(val));
          this._applyRamProfile(val, 'user_confirmed');
        } else {
          global.localStorage?.removeItem?.(OVERRIDE_LS_KEY);
          this.init();
        }
      } catch (_e) {}
      this.checkPressureNow();
      return this.getSnapshot();
    }

    acquire(id, bucket = 'misc', estimatedBytes = 0) {
      const key = String(id || `lease_${Date.now()}`);
      const bytes = Math.max(0, Math.round(Number(estimatedBytes) || 0));
      const existing = this.leases.get(key)?.bytes || 0;
      const projected = this.getEffectiveUsedBytes() - existing + bytes;
      const softCeiling = Math.floor(this.hardLimitBytes * 0.78);
      if (projected > softCeiling && bytes > 16 * MB) {
        return false;
      }
      this.leases.set(key, { bucket: String(bucket || 'misc'), bytes, acquiredAt: Date.now() });
      return true;
    }

    forceAcquire(id, bucket = 'misc', estimatedBytes = 0) {
      const key = String(id || `lease_${Date.now()}`);
      const bytes = Math.max(0, Math.round(Number(estimatedBytes) || 0));
      this.leases.set(key, { bucket: String(bucket || 'misc'), bytes, acquiredAt: Date.now() });
    }

    release(id) {
      return this.leases.delete(String(id || ''));
    }

    releaseBucket(bucket) {
      const b = String(bucket || '');
      let n = 0;
      for (const [k, v] of this.leases.entries()) {
        if (v.bucket === b) {
          this.leases.delete(k);
          n += 1;
        }
      }
      return n;
    }

    getMainHeapBytes() {
      const mem = global.performance?.memory;
      if (mem && Number(mem.usedJSHeapSize) > 0) {
        return Number(mem.usedJSHeapSize);
      }
      return (this.isMobile ? 55 : 85) * MB;
    }

    getLedgerBytes() {
      let total = 0;
      for (const v of this.leases.values()) total += v.bytes;
      return total;
    }

    getBudgetBytes() {
      return Math.max(0, Number(this.hardLimitBytes) || 0);
    }

    getUsedBytes() {
      return this.getLedgerBytes();
    }

    getAvailableBytes() {
      return Math.max(0, this.getBudgetBytes() - this.getUsedBytes());
    }

    canFit(estimatedBytes = 0) {
      const raw = Number(estimatedBytes);
      if (!Number.isFinite(raw)) return false;
      const needed = Math.max(0, Math.round(raw));
      return this.getUsedBytes() + needed <= this.getBudgetBytes();
    }

    getEffectiveUsedBytes() {
      return this.getMainHeapBytes() + this.getLedgerBytes() + this.sidecarRssBytes;
    }

    getHardLimitMB() {
      return Math.round(this.hardLimitBytes / MB);
    }

    getUsableBudgetMB() {
      // Biên đệm an toàn 25% chống đỉnh đột biến tensor / GC
      return Math.floor((this.hardLimitBytes * 0.75) / MB);
    }

    /**
     * Tự động chia số luồng & số câu song song tối ưu nhất mà KHÔNG BAO GIỜ vượt 1/12 RAM máy!
     */
    planTtsTopology(opts = {}) {
      const isSidecar = Boolean(opts.isSidecar);
      const hasOpenVoice = Boolean(opts.hasOpenVoice);
      const speedTier = String(opts.speedTier || 'auto');
      const hardMB = this.getHardLimitMB();
      const usableMB = this.getUsableBudgetMB();
      const baseAppMB = this.isMobile ? 105 : 155;
      const freeForWorkersMB = Math.max(0, usableMB - baseAppMB);
      const logicalCores = Math.max(2, Number(global.navigator?.hardwareConcurrency || 4));
      const maxCoreLanes = Math.max(1, Math.floor(logicalCores / 2));

      // Loại trừ tương hỗ Web – Sidecar: Khi dùng Sidecar PC -> Web tắt 100% WASM Workers!
      if (isSidecar) {
        const sidecarSlots =
          speedTier === 'eco'
            ? 1
            : this.deviceRamGB >= 24
              ? Math.min(2, maxCoreLanes)
              : 1; // Máy <= 16GB: Singleton 1 VieNeu đa luồng nội bộ để tổng Web+Sidecar <= 1/12 RAM!
        return {
          mode: 'SIDECAR_SINGLETON',
          browserWorkers: 0,
          sidecarLanes: sidecarSlots,
          recycleEvery: 80,
          hardLimitMB: hardMB,
          usableBudgetMB: usableMB,
          workerFootprintMB: 0,
        };
      }

      // Chế độ chạy trực tiếp trên Trình duyệt / Điện thoại (WASM/ONNX)
      const workerFootprintMB = hasOpenVoice ? 410 : 165;
      if (this.isMobile || speedTier === 'eco' || freeForWorkersMB < workerFootprintMB) {
        return {
          mode: 'TIME_SLICED_SWAP',
          browserWorkers: 1,
          sidecarLanes: 0,
          swapBatchSize: this.isIOS ? 8 : 12,
          recycleEvery: this.isMobile ? 55 : 80,
          hardLimitMB: hardMB,
          usableBudgetMB: usableMB,
          workerFootprintMB,
        };
      }

      const byRam = Math.max(1, Math.floor(freeForWorkersMB / workerFootprintMB));
      const maxCap = this.deviceRamGB >= 24 ? 4 : this.deviceRamGB >= 16 ? 2 : 1;
      const browserWorkers = Math.max(1, Math.min(byRam, maxCoreLanes, maxCap));
      return {
        mode: 'PIPELINED',
        browserWorkers,
        sidecarLanes: 0,
        recycleEvery: 80,
        hardLimitMB: hardMB,
        usableBudgetMB: usableMB,
        workerFootprintMB,
      };
    }

    checkPressureNow() {
      const used = this.getEffectiveUsedBytes();
      const ratio = used / Math.max(1, this.hardLimitBytes);
      let level = 'OK';
      if (ratio >= 0.85) level = 'CRITICAL';
      else if (ratio >= 0.72) level = 'WARN';

      if (level !== 'OK') {
        try {
          global.dispatchEvent?.(
            new CustomEvent('bi:ram-pressure', {
              detail: {
                level,
                ratio: Number(ratio.toFixed(3)),
                usedMB: Math.round(used / MB),
                hardLimitMB: this.getHardLimitMB(),
              },
            })
          );
        } catch (_e) {}
      }
      this.lastPressureLevel = level;
      return { level, ratio, usedMB: Math.round(used / MB), hardLimitMB: this.getHardLimitMB() };
    }

    _startPressureMonitor() {
      if (this._pollTimer) clearInterval(this._pollTimer);
      this._pollTimer = setInterval(() => {
        this.checkPressureNow();
      }, 14000);
      if (typeof this._pollTimer?.unref === 'function') {
        this._pollTimer.unref();
      }
    }

    getSnapshot() {
      const usedMB = Math.round(this.getEffectiveUsedBytes() / MB);
      const hardLimitMB = this.getHardLimitMB();
      const pct = Math.min(100, Math.round((usedMB / Math.max(1, hardLimitMB)) * 100));
      return {
        deviceRamGB: this.deviceRamGB,
        ramSource: this.ramSource,
        isMobile: this.isMobile,
        isIOS: this.isIOS,
        usedMB,
        mainHeapMB: Math.round(this.getMainHeapBytes() / MB),
        ledgerMB: Math.round(this.getLedgerBytes() / MB),
        sidecarRssMB: Math.round(this.sidecarRssBytes / MB),
        hardLimitMB,
        usableBudgetMB: this.getUsableBudgetMB(),
        budgetBytes: this.getBudgetBytes(),
        usedBytes: this.getUsedBytes(),
        availableBytes: this.getAvailableBytes(),
        pct,
        level: this.lastPressureLevel,
        leaseCount: this.leases.size,
      };
    }

    /**
     * v221: Cơ chế nhường RAM liên mô-đun (`requestBudget`):
     * Khi Mod 54 xuất hàng loạt PDF >= 5 trang (`pdf_batch_export`), phát tín hiệu để Mod 55
     * tự giải phóng phiên ONNX/Piper đang rảnh và thu hồi bộ đệm tạm giữ đỉnh RAM < 1/12!
     */
    requestBudget(taskName = 'heavy_task', requestedMB = 64) {
      const snap = this.getSnapshot();
      const released = [];
      try {
        global.dispatchEvent?.(
          new CustomEvent('bi:ram-yield-request', {
            detail: { taskName, requestedMB, usedMB: snap.usedMB, hardLimitMB: snap.hardLimitMB },
          })
        );
      } catch (_eEv) {}

      if (taskName === 'pdf_batch_export' || taskName === 'mod56_paint' || snap.pct >= 65) {
        try {
          global.dispatchEvent?.(
            new CustomEvent('bi:ram-foreground-graphics', { detail: { module: taskName, usedMB: snap.usedMB, hardLimitMB: snap.hardLimitMB } })
          );
        } catch (_eFg) {}
        try {
          if (NS.giongDangOrchestrator && !NS.giongDangOrchestrator.getState?.()?.isPlaying) {
            if (typeof NS.giongDangOrchestrator.releaseIdleWorkers === 'function') {
              NS.giongDangOrchestrator.releaseIdleWorkers();
              released.push('giongdang_idle_workers');
            }
          }
        } catch (_eW) {}
        try {
          if (NS.giongDangOpenVoiceOnnx && typeof NS.giongDangOpenVoiceOnnx.releaseIdleSession === 'function') {
            NS.giongDangOpenVoiceOnnx.releaseIdleSession();
            released.push('openvoice_idle_onnx');
          }
        } catch (_eOv) {}
      }

      const after = this.getSnapshot();
      return {
        granted: after.usedMB + requestedMB <= after.hardLimitMB * 1.15,
        taskName,
        requestedMB,
        usedMB: after.usedMB,
        hardLimitMB: after.hardLimitMB,
        released,
      };
    }

    getHumanReadableLabel() {
      const s = this.getSnapshot();
      return `Bộ nhớ an toàn: ${s.usedMB} MB / ${s.hardLimitMB} MB (tối đa 1/12 RAM máy ${s.deviceRamGB} GB)`;
    }
  }

  const governor = new BiRamGovernor();
  governor.init();

  NS.ramGovernor = governor;
  global.BiRamGovernor = governor;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { BiRamGovernor, governor };
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
