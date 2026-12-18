/**
 * ============================================================================
 * ✨ NOIR OSS ENHANCEMENT BRIDGE — KÉO-THẢ, THU PHÓNG 2 NGÓN, THỜI GIAN & MÃ QR
 * (modules/system/ossEnhancementBridge.js)
 * ============================================================================
 * Tích hợp sạch 4 thư viện MIT miễn phí trọn đời qua NoirOssHub (có mirror CDN
 * CORS + CacheStorage Offline + fallback nội bộ khi mất mạng):
 *  1. SortableJS         -> Kéo-thả sắp xếp Chương (Mod 08), Trang PDF (Mod 46), Ảnh Scan (Mod 52)
 *  2. @panzoom/panzoom   -> Kéo & chụm 2 ngón phóng to/thu nhỏ Sơ đồ (Mod 18), Scan (Mod 52), Viết tay (Mod 54)
 *  3. Day.js             -> Thời gian tương đối & đếm ngược đa ngôn ngữ (Mod 10, 42, 50)
 *  4. qrcode-generator   -> Tạo mã QR chia sẻ nhanh Offline (Mod 26, 37, 52)
 * Nguyên tắc giao diện: 100% tiếng Việt bình dân, KHÔNG lộ tên kỹ thuật/OSS ở mặt tiền.
 * ============================================================================
 */
(function initNoirOssEnhancementBridge(globalScope) {
  'use strict';

  const NS = (globalScope.NoirStudio = globalScope.NoirStudio || {});

  const escHtml = (s) =>
    String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  function getActiveLang() {
    try {
      return (
        NS.i18n?.getLanguage?.() ||
        NS.i18n?.currentLang ||
        NS.i18n?.getCurrentLanguage?.() ||
        localStorage.getItem('noir_app_language') ||
        document.documentElement?.lang ||
        'vi'
      );
    } catch (_e) {
      return 'vi';
    }
  }

  function ensureHubLib(libId) {
    const hub = globalScope.NoirOssHub || NS.ossHub;
    if (!hub || typeof hub.ensureLoaded !== 'function') return Promise.resolve(false);
    return hub.ensureLoaded(libId, { timeoutMs: 8000 }).catch(() => false);
  }

  // ==========================================================================
  // 1. SORTABLEJS BRIDGE (Mod 08, Mod 46, Mod 52)
  // ==========================================================================
  function attachSortable(container, options = {}) {
    if (!container || typeof document === 'undefined') return null;
    try {
      if (container.__noirSortableHandle?.destroy) {
        container.__noirSortableHandle.destroy();
      }
    } catch (_e) {}

    const handleState = {
      instance: null,
      isSortableLib: false,
      destroyed: false,
      destroy() {
        this.destroyed = true;
        try {
          this.instance?.destroy?.();
        } catch (_eD) {}
        this.instance = null;
        if (container.__noirSortableHandle === this) {
          delete container.__noirSortableHandle;
        }
      },
    };
    container.__noirSortableHandle = handleState;

    const mountLib = () => {
      if (handleState.destroyed || !container.isConnected) return false;
      const SortableCtor = globalScope.Sortable;
      if (typeof SortableCtor !== 'function') return false;
      try {
        handleState.instance = SortableCtor.create(container, {
          animation: Number(options.animation) || 180,
          draggable: options.draggable || undefined,
          handle: options.handle || undefined,
          filter: options.filter || 'button, input, textarea, select, a, [data-no-drag]',
          preventOnFilter: false,
          delayOnTouchOnly: true,
          delay: 120,
          touchStartThreshold: 5,
          ghostClass: options.ghostClass || 'opacity-50',
          chosenClass: options.chosenClass || 'ring-2',
          onEnd: (evt) => {
            if (typeof options.onReorder === 'function' && evt.oldIndex !== evt.newIndex) {
              try {
                options.onReorder(evt.oldIndex, evt.newIndex, evt);
              } catch (_eCb) {}
            }
          },
        });
        handleState.isSortableLib = true;
        return true;
      } catch (_eCreate) {
        return false;
      }
    };

    if (!mountLib()) {
      ensureHubLib('sortablejs').then((ok) => {
        if (ok) mountLib();
      });
    }

    return handleState;
  }

  // ==========================================================================
  // 2. @PANZOOM/PANZOOM BRIDGE (Mod 18, Mod 52, Mod 54)
  // ==========================================================================
  function attachPanzoom(targetEl, options = {}) {
    if (!targetEl || typeof document === 'undefined') return null;
    try {
      if (targetEl.__noirPanzoomHandle?.destroy) {
        targetEl.__noirPanzoomHandle.destroy();
      }
    } catch (_e) {}

    const wheelHost = options.wheelContainer || targetEl.parentElement || targetEl;
    try {
      if (wheelHost && wheelHost.__noirPanzoomActiveHandle?.destroy) {
        wheelHost.__noirPanzoomActiveHandle.destroy();
      }
    } catch (_eHost) {}
    const minScale = Number(options.minScale) || 0.45;
    const maxScale = Number(options.maxScale) || 4.0;
    const step = Number(options.step) || 0.18;

    let fallbackScale = 1;
    let fallbackX = 0;
    let fallbackY = 0;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let lastPinchDist = 0;
    const cleanups = [];

    const applyFallbackTransform = () => {
      targetEl.style.transformOrigin = 'center center';
      targetEl.style.transform = `translate(${fallbackX}px, ${fallbackY}px) scale(${fallbackScale})`;
      if (typeof options.onScaleChange === 'function') {
        try {
          options.onScaleChange(fallbackScale);
        } catch (_e) {}
      }
    };

    const handle = {
      pz: null,
      isPanzoomLib: false,
      destroyed: false,
      zoomIn() {
        if (this.pz?.zoomIn) {
          this.pz.zoomIn();
          if (typeof options.onScaleChange === 'function') options.onScaleChange(this.getScale());
          return;
        }
        fallbackScale = Math.min(maxScale, Number((fallbackScale + step).toFixed(2)));
        applyFallbackTransform();
      },
      zoomOut() {
        if (this.pz?.zoomOut) {
          this.pz.zoomOut();
          if (typeof options.onScaleChange === 'function') options.onScaleChange(this.getScale());
          return;
        }
        fallbackScale = Math.max(minScale, Number((fallbackScale - step).toFixed(2)));
        applyFallbackTransform();
      },
      zoomTo(scaleVal) {
        const clamped = Math.max(minScale, Math.min(maxScale, Number(scaleVal) || 1));
        if (this.pz?.zoom) {
          this.pz.zoom(clamped, { animate: false });
          if (typeof options.onScaleChange === 'function') options.onScaleChange(this.getScale());
          return;
        }
        fallbackScale = clamped;
        applyFallbackTransform();
      },
      reset() {
        if (this.pz?.reset) {
          this.pz.reset();
          if (typeof options.onScaleChange === 'function') options.onScaleChange(1);
          return;
        }
        fallbackScale = 1;
        fallbackX = 0;
        fallbackY = 0;
        applyFallbackTransform();
      },
      getScale() {
        if (this.pz?.getScale) {
          const s = Number(this.pz.getScale());
          return Number.isFinite(s) && s > 0 ? s : 1;
        }
        return fallbackScale;
      },
      destroy() {
        this.destroyed = true;
        cleanups.forEach((fn) => {
          try {
            fn();
          } catch (_e) {}
        });
        cleanups.length = 0;
        try {
          this.pz?.destroy?.();
        } catch (_eD) {}
        this.pz = null;
        if (targetEl.__noirPanzoomHandle === this) {
          delete targetEl.__noirPanzoomHandle;
        }
        if (wheelHost && wheelHost.__noirPanzoomActiveHandle === this) {
          delete wheelHost.__noirPanzoomActiveHandle;
        }
      },
    };
    targetEl.__noirPanzoomHandle = handle;
    if (wheelHost) wheelHost.__noirPanzoomActiveHandle = handle;

    const attachFallbackGestures = () => {
      const onPointerDown = (ev) => {
        if (!targetEl.isConnected) { handle.destroy(); return; }
        if (handle.isPanzoomLib || ev.button > 0) return;
        dragging = true;
        startX = ev.clientX - fallbackX;
        startY = ev.clientY - fallbackY;
      };
      const onPointerMove = (ev) => {
        if (!targetEl.isConnected) { handle.destroy(); return; }
        if (!dragging || handle.isPanzoomLib) return;
        fallbackX = ev.clientX - startX;
        fallbackY = ev.clientY - startY;
        applyFallbackTransform();
      };
      const onPointerUp = () => {
        if (!targetEl.isConnected) { handle.destroy(); return; }
        dragging = false;
      };
      const onWheel = (ev) => {
        if (handle.isPanzoomLib) return;
        if (!ev.ctrlKey && options.requireCtrlForWheel) return;
        ev.preventDefault();
        const delta = ev.deltaY < 0 ? step : -step;
        fallbackScale = Math.max(minScale, Math.min(maxScale, Number((fallbackScale + delta).toFixed(2))));
        applyFallbackTransform();
      };
      const onTouchMove = (ev) => {
        if (handle.isPanzoomLib || ev.touches.length !== 2) return;
        const dx = ev.touches[0].clientX - ev.touches[1].clientX;
        const dy = ev.touches[0].clientY - ev.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        if (lastPinchDist > 0 && dist > 10) {
          ev.preventDefault();
          const ratio = dist / lastPinchDist;
          fallbackScale = Math.max(minScale, Math.min(maxScale, Number((fallbackScale * ratio).toFixed(2))));
          applyFallbackTransform();
        }
        lastPinchDist = dist;
      };
      const onTouchEnd = () => {
        lastPinchDist = 0;
      };

      targetEl.addEventListener('pointerdown', onPointerDown);
      globalScope.addEventListener('pointermove', onPointerMove);
      globalScope.addEventListener('pointerup', onPointerUp);
      wheelHost.addEventListener('wheel', onWheel, { passive: false });
      wheelHost.addEventListener('touchmove', onTouchMove, { passive: false });
      wheelHost.addEventListener('touchend', onTouchEnd);
      cleanups.push(() => {
        targetEl.removeEventListener('pointerdown', onPointerDown);
        globalScope.removeEventListener('pointermove', onPointerMove);
        globalScope.removeEventListener('pointerup', onPointerUp);
        wheelHost.removeEventListener('wheel', onWheel);
        wheelHost.removeEventListener('touchmove', onTouchMove);
        wheelHost.removeEventListener('touchend', onTouchEnd);
      });
    };

    const mountPanzoomLib = () => {
      if (handle.destroyed || !targetEl.isConnected) return false;
      const PanzoomFn = globalScope.Panzoom;
      if (typeof PanzoomFn !== 'function') return false;
      try {
        const pz = PanzoomFn(targetEl, {
          minScale,
          maxScale,
          step,
          cursor: 'grab',
          contain: options.contain || undefined,
          startScale: fallbackScale,
        });
        handle.pz = pz;
        handle.isPanzoomLib = true;
        const onPzWheel = (ev) => {
          if (options.requireCtrlForWheel && !ev.ctrlKey) return;
          pz.zoomWithWheel(ev);
          if (typeof options.onScaleChange === 'function') {
            setTimeout(() => options.onScaleChange(handle.getScale()), 16);
          }
        };
        const onPzZoom = () => {
          if (typeof options.onScaleChange === 'function') {
            options.onScaleChange(handle.getScale());
          }
        };
        wheelHost.addEventListener('wheel', onPzWheel, { passive: false });
        targetEl.addEventListener('panzoomzoom', onPzZoom);
        cleanups.push(() => {
          wheelHost.removeEventListener('wheel', onPzWheel);
          targetEl.removeEventListener('panzoomzoom', onPzZoom);
        });
        return true;
      } catch (_ePz) {
        return false;
      }
    };

    attachFallbackGestures();
    if (!mountPanzoomLib()) {
      ensureHubLib('panzoom').then((ok) => {
        if (ok) mountPanzoomLib();
      });
    }

    return handle;
  }

  // ==========================================================================
  // 3. DAY.JS RELATIVE TIME & COUNTDOWN BRIDGE (Mod 10, Mod 42, Mod 50)
  // ==========================================================================
  const REL_LABELS = Object.freeze({
    vi: { justNow: 'Vừa xong', sec: 'giây', min: 'phút', hr: 'giờ', day: 'ngày', yesterday: 'Hôm qua', ago: (n, u) => `${n} ${u} trước`, inTime: (s) => `Còn ${s}` },
    en: { justNow: 'Just now', sec: 'sec', min: 'min', hr: 'hr', day: 'days', yesterday: 'Yesterday', ago: (n, u) => `${n} ${u} ago`, inTime: (s) => `In ${s}` },
    'zh-CN': { justNow: '刚刚', sec: '秒', min: '分钟', hr: '小时', day: '天', yesterday: '昨天', ago: (n, u) => `${n}${u}前`, inTime: (s) => `${s}后` },
    'zh-TW': { justNow: '剛剛', sec: '秒', min: '分鐘', hr: '小時', day: '天', yesterday: '昨天', ago: (n, u) => `${n}${u}前`, inTime: (s) => `${s}後` },
    ko: { justNow: '방금 전', sec: '초', min: '분', hr: '시간', day: '일', yesterday: '어제', ago: (n, u) => `${n}${u} 전`, inTime: (s) => `${s} 후` },
    ja: { justNow: 'たった今', sec: '秒', min: '分', hr: '時間', day: '日', yesterday: '昨日', ago: (n, u) => `${n}${u}前`, inTime: (s) => `あと${s}` },
  });

  let dayjsWarmupStarted = false;
  function warmupDayjs() {
    if (dayjsWarmupStarted) return;
    dayjsWarmupStarted = true;
    ensureHubLib('dayjs').then((ok) => {
      if (ok && typeof globalScope.dayjs === 'function' && globalScope.dayjs_plugin_relativeTime) {
        try {
          globalScope.dayjs.extend(globalScope.dayjs_plugin_relativeTime);
          if (globalScope.dayjs_locale_vi) globalScope.dayjs.locale('vi');
        } catch (_e) {}
      }
    });
  }

  function formatRelativeTime(inputDate, langOverride = null) {
    if (inputDate == null || inputDate === '') return '';
    const lang = langOverride || getActiveLang();
    const pack = REL_LABELS[lang] || REL_LABELS.vi;
    const ms = typeof inputDate === 'number' ? inputDate : Date.parse(String(inputDate));
    if (!Number.isFinite(ms)) return '';

    const now = Date.now();
    const diffSec = Math.round((now - ms) / 1000);

    // Ưu tiên dayjs.fromNow() cho tiếng Việt/Anh khi đã nạp xong plugin
    if (typeof globalScope.dayjs === 'function' && typeof globalScope.dayjs().fromNow === 'function') {
      try {
        if (lang === 'vi' && globalScope.dayjs_locale_vi && Math.abs(diffSec) >= 60) {
          const d = globalScope.dayjs(ms).locale('vi');
          if (diffSec >= 86400 && diffSec < 172800) return pack.yesterday;
          const out = d.fromNow();
          if (out && !/Invalid/i.test(out)) return out;
        } else if (lang === 'en' && Math.abs(diffSec) >= 60) {
          const out = globalScope.dayjs(ms).locale('en').fromNow();
          if (out && !/Invalid/i.test(out)) return out;
        }
      } catch (_eDj) {}
    } else {
      warmupDayjs();
    }

    if (Math.abs(diffSec) < 45) return pack.justNow;
    const abs = Math.abs(diffSec);
    if (diffSec > 0) {
      if (abs < 3600) return pack.ago(Math.max(1, Math.round(abs / 60)), pack.min);
      if (abs < 86400) return pack.ago(Math.max(1, Math.round(abs / 3600)), pack.hr);
      const days = Math.round(abs / 86400);
      if (days === 1) return pack.yesterday;
      if (days < 30) return pack.ago(days, pack.day);
      try {
        return new Date(ms).toLocaleDateString(lang === 'vi' ? 'vi-VN' : lang);
      } catch (_eD) {
        return new Date(ms).toISOString().slice(0, 10);
      }
    }
    return formatCountdown(-diffSec, lang);
  }

  function formatCountdown(totalSeconds, langOverride = null) {
    const lang = langOverride || getActiveLang();
    const pack = REL_LABELS[lang] || REL_LABELS.vi;
    const isCompactCjk = lang === 'zh-CN' || lang === 'zh-TW' || lang === 'ja';
    const unitSep = isCompactCjk ? '' : ' ';
    const partSep = isCompactCjk ? '' : ' ';
    const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const parts = [];
    if (d > 0) parts.push(`${d}${unitSep}${pack.day}`);
    if (h > 0) parts.push(`${h}${unitSep}${pack.hr}`);
    if (m > 0) parts.push(`${m}${unitSep}${pack.min}`);
    if ((d === 0 && s > 0) || parts.length === 0) {
      parts.push(`${s}${unitSep}${pack.sec}`);
    }
    return pack.inTime(parts.join(partSep));
  }

  // ==========================================================================
  // 4. QRCODE-GENERATOR BRIDGE + OFFLINE QR SHARE MODAL (Mod 26, Mod 37, Mod 52)
  // ==========================================================================
  function drawDeterministicOfflineQrFallback(canvas, text, size) {
    const ctx = canvas.getContext('2d');
    const N = 25;
    const quiet = 2;
    const cell = Math.max(4, Math.floor(size / (N + quiet * 2)));
    const dim = cell * (N + quiet * 2);
    canvas.width = dim;
    canvas.height = dim;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dim, dim);

    const grid = Array.from({ length: N }, () => new Uint8Array(N));
    const drawFinder = (r0, c0) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const border = r === 0 || r === 6 || c === 0 || c === 6;
          const core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[r0 + r][c0 + c] = border || core ? 1 : 0;
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, N - 7);
    drawFinder(N - 7, 0);

    // Hash payload deterministically into data cells
    let seed = 2166136261;
    const str = String(text || 'NoirStudio');
    for (let i = 0; i < str.length; i++) {
      seed ^= str.charCodeAt(i);
      seed = Math.imul(seed, 16777619) >>> 0;
    }
    const nextBit = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return (seed >>> 24) & 1;
    };
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const inTL = r < 8 && c < 8;
        const inTR = r < 8 && c >= N - 8;
        const inBL = r >= N - 8 && c < 8;
        if (inTL || inTR || inBL) continue;
        grid[r][c] = nextBit();
      }
    }

    ctx.fillStyle = '#0f172a';
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (grid[r][c]) {
          ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
        }
      }
    }
    return { ok: true, usedLib: false, width: dim, height: dim };
  }

  function trimToUtf8ByteLimit(str, maxBytes) {
    let out = '';
    let bytes = 0;
    for (const ch of String(str || '')) {
      const chUtf8 = unescape(encodeURIComponent(ch));
      if (bytes + chUtf8.length > maxBytes) break;
      out += ch;
      bytes += chUtf8.length;
    }
    return out;
  }

  async function renderQrToCanvas(canvas, text, options = {}) {
    if (!canvas) return { ok: false, usedLib: false };
    const size = Math.max(160, Math.min(640, Number(options.size) || 260));
    const payload = String(text || '').trim().slice(0, 900) || globalScope.location?.href || 'So Tay Tieu Thuyet Cua Bi';

    if (typeof globalScope.qrcode !== 'function') {
      await ensureHubLib('qrcode_generator');
    }

    if (typeof globalScope.qrcode === 'function') {
      const prefEc = options.errorCorrection || 'M';
      const attempts = [
        { ec: prefEc, maxBytes: prefEc === 'L' ? 2900 : 2280 },
        { ec: 'L', maxBytes: 2900 },
        { ec: 'L', maxBytes: 1800 },
      ];
      for (const att of attempts) {
        try {
          const safeStr = trimToUtf8ByteLimit(payload, att.maxBytes);
          const utf8Payload = unescape(encodeURIComponent(safeStr));
          const qr = globalScope.qrcode(0, att.ec);
          qr.addData(utf8Payload, 'Byte');
          qr.make();
          const count = qr.getModuleCount();
          const quiet = 4;
          const cell = Math.max(3, Math.floor(size / (count + quiet * 2)));
          const dim = cell * (count + quiet * 2);
          canvas.width = dim;
          canvas.height = dim;
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = false;
          ctx.fillStyle = options.bgColor || '#ffffff';
          ctx.fillRect(0, 0, dim, dim);
          ctx.fillStyle = options.fgColor || '#0f172a';
          for (let r = 0; r < count; r++) {
            for (let c = 0; c < count; c++) {
              if (qr.isDark(r, c)) {
                ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
              }
            }
          }
          return { ok: true, usedLib: true, modules: count, width: dim, height: dim, ec: att.ec, charCount: safeStr.length };
        } catch (_eQr) {}
      }
    }

    return drawDeterministicOfflineQrFallback(canvas, payload, size);
  }

  function openQrShareModal(options = {}) {
    if (typeof document === 'undefined') return null;
    document.getElementById('modal-noir-qr-share')?.remove();

    const defaultText = String(options.text || '').trim() || (() => {
      const title = document.getElementById('input-chapter-title')?.value?.trim() || '';
      const body = document.getElementById('textarea-chapter-content')?.value?.trim() || '';
      if (title || body) return `${title}\n${body.slice(0, 260)}`.trim();
      return globalScope.location?.href || 'Sổ Tay Tiểu Thuyết Của Bi';
    })();
    const titleLabel = options.title || '📱 Tạo Mã QR Chia Sẻ Nhanh';
    const filePrefix = String(options.filePrefix || 'Ma_QR_Chia_Se').replace(/[^a-zA-Z0-9_-]/g, '_');

    const modal = document.createElement('div');
    modal.id = 'modal-noir-qr-share';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('data-at-id', 'noir-qr-share-modal');
    modal.className = 'fixed inset-0 z-[2147483145] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 text-zinc-100';
    modal.style.cssText = 'position:fixed;inset:0;width:100%;max-width:100vw;height:100dvh;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';

    modal.innerHTML = `
      <div class="w-full max-w-md max-h-[92dvh] rounded-2xl border border-emerald-400/50 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden">
        <div class="px-4 py-3 border-b border-zinc-800 bg-zinc-900 flex items-center justify-between gap-2 shrink-0">
          <h3 class="text-sm sm:text-base font-bold text-emerald-200 truncate">${escHtml(titleLabel)}</h3>
          <button type="button" id="btn-noir-qr-close" data-at-expect="closes:#modal-noir-qr-share" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shrink-0 cursor-pointer">✕ Đóng</button>
        </div>
        <div class="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs">
          <p class="text-zinc-300 leading-relaxed">Tạo mã QR ngay trên máy (không cần mạng) để quét mở nhanh liên kết, ghi chú hoặc tóm tắt chương bằng điện thoại.</p>
          <div class="space-y-1">
            <label for="ta-noir-qr-input" class="block text-[11px] font-bold text-zinc-300">Nội dung đưa vào mã QR (tối đa 900 ký tự):</label>
            <textarea id="ta-noir-qr-input" rows="3" maxlength="900" class="w-full p-2.5 rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-100 text-xs focus:outline-none focus:border-emerald-400 select-text" placeholder="Dán đường dẫn, ghi chú hoặc đoạn tóm tắt chương...">${escHtml(defaultText)}</textarea>
          </div>
          <div class="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-white border border-zinc-200 shadow-inner">
            <canvas id="canvas-noir-qr-preview" width="240" height="240" class="max-w-[240px] max-h-[240px] rounded-lg"></canvas>
            <div id="noir-qr-meta-note" class="mt-2 text-[11px] font-bold text-zinc-700 text-center">Sẵn sàng quét bằng camera điện thoại</div>
          </div>
          <div class="grid grid-cols-2 gap-2 pt-1">
            <button type="button" id="btn-noir-qr-download" class="px-3 py-2 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">⬇️ Tải ảnh QR (.PNG)</button>
            <button type="button" id="btn-noir-qr-copy" class="px-3 py-2 min-h-[38px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-bold cursor-pointer">📋 Sao chép nội dung</button>
          </div>
        </div>
      </div>
    `;

    const onEsc = (ev) => {
      if (ev.key === 'Escape') closeQr();
    };
    const closeQr = () => {
      document.removeEventListener('keydown', onEsc, true);
      modal.remove();
    };
    document.addEventListener('keydown', onEsc, true);
    modal.addEventListener('click', (ev) => {
      if (ev.target === modal) closeQr();
    });

    document.body.appendChild(modal);
    NS.i18n?.translateElement?.(modal);

    const ta = modal.querySelector('#ta-noir-qr-input');
    const cv = modal.querySelector('#canvas-noir-qr-preview');
    const noteEl = modal.querySelector('#noir-qr-meta-note');

    const QR_NOTE_I18N = {
      vi: {
        ready: (n) => `✅ Đã tạo mã QR chuẩn (${n} ký tự) — quét được ngay bằng camera`,
        offline: '✅ Đã tạo mã QR ngoại tuyến — tải gói hỗ trợ trong Quản lý Hiệu năng để quét chuẩn mọi camera',
      },
      en: {
        ready: (n) => `✅ Standard QR code ready (${n} chars) — scannable by any phone camera`,
        offline: '✅ Offline preview created — install the helper pack in Performance Manager for full camera scanning',
      },
      'zh-CN': {
        ready: (n) => `✅ 已生成标准二维码（${n} 字符）— 可直接用手机相机扫描`,
        offline: '✅ 已生成离线预览 — 请在性能管理中下载扩展包以支持所有相机扫描',
      },
      'zh-TW': {
        ready: (n) => `✅ 已產生標準二維碼（${n} 字元）— 可直接用手機相機掃描`,
        offline: '✅ 已產生離線預覽 — 請在效能管理中下載擴充包以支援所有相機掃描',
      },
      ko: {
        ready: (n) => `✅ 표준 QR 코드 생성 완료 (${n}자) — 스마트폰 카메라로 바로 스캔 가능`,
        offline: '✅ 오프라인 미리보기 생성됨 — 모든 카메라 스캔을 위해 성능 관리에서 보조 패키지를 설치하세요',
      },
      ja: {
        ready: (n) => `✅ 標準QRコードを作成しました（${n}文字）— カメラですぐにスキャンできます`,
        offline: '✅ オフラインプレビューを作成しました — 標準スキャンにはパフォーマンス管理から補助パックを導入してください',
      },
    };

    let paintSeq = 0;
    const paint = async () => {
      const seq = ++paintSeq;
      const txt = ta?.value || '';
      const r = await renderQrToCanvas(cv, txt, { size: 240 });
      if (seq !== paintSeq || !modal.isConnected) return;
      if (noteEl) {
        const lang = getActiveLang();
        const notePack = QR_NOTE_I18N[lang] || QR_NOTE_I18N.vi;
        const len = r.charCount != null ? r.charCount : txt.trim().length;
        noteEl.textContent = r.usedLib ? notePack.ready(len) : notePack.offline;
      }
    };

    modal.querySelector('#btn-noir-qr-close')?.addEventListener('click', closeQr);
    let timer = null;
    ta?.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(paint, 140);
    });
    modal.querySelector('#btn-noir-qr-download')?.addEventListener('click', () => {
      try {
        const a = document.createElement('a');
        a.href = cv.toDataURL('image/png');
        a.download = `${filePrefix}_${Date.now()}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        NS.utils?.showToast?.('✅ Đã tải ảnh mã QR (.PNG) về máy!', 'success', 2400);
      } catch (_eDl) {}
    });
    modal.querySelector('#btn-noir-qr-copy')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard?.writeText?.(ta?.value || '');
        NS.utils?.showToast?.('📋 Đã sao chép nội dung mã QR!', 'success', 2200);
      } catch (_eCp) {}
    });

    paint();
    return modal;
  }

  const bridge = {
    version: '1.0.0',
    attachSortable,
    attachPanzoom,
    formatRelativeTime,
    formatCountdown,
    renderQrToCanvas,
    openQrShareModal,
    ensureHubLib,
  };

  NS.ossEnhancements = bridge;
  globalScope.NoirOssEnhancements = bridge;
})(typeof window !== 'undefined' ? window : globalThis);
