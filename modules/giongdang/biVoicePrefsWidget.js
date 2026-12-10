/**
 * ============================================================================
 * 🎛️ BI VOICE PREFS — NGUỒN CHÂN LÝ ĐỒNG BỘ TỐC ĐỘ & ĐỘ NHẤN NHÁ TOÀN APP (v225)
 * (modules/giongdang/biVoicePrefsWidget.js)
 * ============================================================================
 * Đồng thuận Vòng 1 /PhanBienGemini (Gemini Neon · Cao):
 *  - ⚡ Tốc độ đọc: 0.60x – 1.80x (bước 0.05x, mặc định 1.05x — Chậm rãi / Vừa tai / Nhanh gọn)
 *  - 🎭 Độ nhấn nhá: 0% – 100% (bước 5%, mặc định 60% — Êm đều / Tự nhiên / Kịch tính)
 *    Một biến E ∈ [0, 1] điều khiển đồng bộ dải động RMS (2.0 -> 5.5 dB), tốc độ lướt từ nối
 *    (1.00 -> 1.24x), lực nhấn từ khóa (0 -> +3.5 dB) và mật độ hơi thở vi mô.
 *  - Lưu bền vững `localStorage['bi_voice_prefs_v2']`, phát sự kiện `bi:voice-prefs-changed`
 *    và nạp nóng (hot-apply) vào chunk kế tiếp tại Mod 55, VoiceControlHub, Viết tập trung & Mod 51!
 * ============================================================================
 */
(function initBiVoicePrefsWidget(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const STORAGE_KEY = 'bi_voice_prefs_v2';

  function clamp(v, lo, hi) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo;
  }

  function loadPrefs() {
    try {
      const raw = global.localStorage?.getItem?.(STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        return {
          speed: Number(clamp(p.speed ?? 1.05, 0.60, 1.80).toFixed(2)),
          emphasis: Math.round(clamp(p.emphasis ?? 60, 0, 100) / 5) * 5,
        };
      }
    } catch (_e) {}
    return { speed: 1.05, emphasis: 60 };
  }

  const state = loadPrefs();
  const listeners = new Set();

  function getSpeedLabel(sp) {
    if (sp <= 0.85) return 'Chậm rãi';
    if (sp >= 1.25) return 'Nhanh gọn';
    return 'Vừa tai';
  }

  function getEmphasisLabel(emp) {
    if (emp <= 25) return 'Êm đều';
    if (emp >= 75) return 'Kịch tính';
    return 'Tự nhiên';
  }

  function persistAndNotify(source = 'user') {
    try {
      global.localStorage?.setItem?.(STORAGE_KEY, JSON.stringify(state));
    } catch (_e) {}
    const detail = {
      speed: state.speed,
      emphasis: state.emphasis,
      emphasisNormalized: Number((state.emphasis / 100).toFixed(2)),
      source,
    };
    listeners.forEach((fn) => {
      try { fn(detail); } catch (_eL) {}
    });
    try {
      global.dispatchEvent?.(new CustomEvent('bi:voice-prefs-changed', { detail }));
    } catch (_eEv) {}
    // Đồng bộ trực tiếp với bộ điều phối đọc liền mạch đang chạy (hot-apply cho chunk kế tiếp!)
    try {
      NS.giongDangOrchestrator?.setSpeed?.(state.speed);
      if (NS.giongDang?.prefs) {
        NS.giongDang.prefs.speed = state.speed;
        NS.giongDang.prefs.emphasis = state.emphasis;
      }
    } catch (_eSync) {}
    syncAllMountedWidgets();
  }

  function syncAllMountedWidgets() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-bi-vp-speed-range]').forEach((el) => {
      if (Number(el.value) !== state.speed) el.value = String(state.speed);
    });
    document.querySelectorAll('[data-bi-vp-speed-val]').forEach((el) => {
      el.textContent = `${state.speed.toFixed(2)}x`;
    });
    document.querySelectorAll('[data-bi-vp-emp-range]').forEach((el) => {
      if (Number(el.value) !== state.emphasis) el.value = String(state.emphasis);
    });
    document.querySelectorAll('[data-bi-vp-emp-val]').forEach((el) => {
      el.textContent = `${state.emphasis}%`;
    });
  }

  function tr(text) {
    return NS.i18n?.translateText ? NS.i18n.translateText(text, NS.i18n.currentLang) : text;
  }

  function renderCompactControlsHtml(prefix = 'bvp') {
    return `
      <div class="bi-voice-prefs-bar flex flex-wrap items-center gap-2.5 px-2.5 py-2 rounded-xl border border-violet-500/35 bg-zinc-900/90 text-xs" data-bi-voice-prefs-widget="${prefix}">
        <label class="flex items-center gap-1.5 min-w-[165px] flex-1">
          <span class="whitespace-nowrap font-bold text-cyan-300" title="${tr('Điều chỉnh tốc độ đọc liền mạch (0.60x – 1.80x)')}">⚡ ${tr('Tốc độ đọc')}:</span>
          <input type="range" min="0.60" max="1.80" step="0.05" value="${state.speed.toFixed(2)}" data-bi-vp-speed-range class="flex-1 min-w-[70px] accent-cyan-400 cursor-pointer" />
          <span data-bi-vp-speed-val class="font-mono font-bold text-cyan-200 w-11 text-right shrink-0">${state.speed.toFixed(2)}x</span>
        </label>
        <label class="flex items-center gap-1.5 min-w-[165px] flex-1">
          <span class="whitespace-nowrap font-bold text-amber-300" title="${tr('Điều chỉnh độ nhấn nhá, dải cảm xúc và hơi thở tự nhiên (0% – 100%)')}">🎭 ${tr('Độ nhấn nhá')}:</span>
          <input type="range" min="0" max="100" step="5" value="${state.emphasis}" data-bi-vp-emp-range class="flex-1 min-w-[70px] accent-amber-400 cursor-pointer" />
          <span data-bi-vp-emp-val class="font-mono font-bold text-amber-200 w-10 text-right shrink-0">${state.emphasis}%</span>
        </label>
      </div>
    `;
  }

  function bindControls(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('[data-bi-vp-speed-range]').forEach((inp) => {
      if (inp.dataset.biVpBound === '1') return;
      inp.dataset.biVpBound = '1';
      inp.addEventListener('input', () => {
        api.setSpeed(Number(inp.value), 'slider');
      });
    });
    rootEl.querySelectorAll('[data-bi-vp-emp-range]').forEach((inp) => {
      if (inp.dataset.biVpBound === '1') return;
      inp.dataset.biVpBound = '1';
      inp.addEventListener('input', () => {
        api.setEmphasis(Number(inp.value), 'slider');
      });
    });
  }

  const api = Object.freeze({
    getSpeed: () => state.speed,
    getEmphasis: () => state.emphasis,
    getEmphasisNormalized: () => Number((state.emphasis / 100).toFixed(2)),
    getSpeedLabel,
    getEmphasisLabel,
    setSpeed(val, source = 'api') {
      state.speed = Number(clamp(val, 0.60, 1.80).toFixed(2));
      persistAndNotify(source);
      return state.speed;
    },
    setEmphasis(val, source = 'api') {
      state.emphasis = Math.round(clamp(val, 0, 100) / 5) * 5;
      persistAndNotify(source);
      return state.emphasis;
    },
    subscribe(fn) {
      if (typeof fn === 'function') listeners.add(fn);
      return () => listeners.delete(fn);
    },
    renderCompactControlsHtml,
    bindControls,
    syncAllMountedWidgets,
  });

  global.BiVoicePrefs = api;
  NS.biVoicePrefs = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
