/**
 * ============================================================================
 * ⚙️ CLUSTER 6 OSS HELPER — MATHJS (MOD 45) & CJK PHONETICS (MOD 51 / MOD 53)
 * (modules/system/ossCluster6Helper.js — v170.0)
 * ============================================================================
 * Kết nối trực tiếp NoirOssHub (Chặng 1) vào Cụm 6:
 *  - mathjs + KaTeX cho Mod 45 (Casio FX-570VN Plus & Desmos)
 *  - wanakana (Nhật), pinyin-pro (Trung), hangul-js (Hàn) cho Mod 51 & Mod 53
 * ============================================================================
 */
(function initNoirOssCluster6Helper(globalScope) {
  'use strict';

  const NS = (globalScope.NoirStudio = globalScope.NoirStudio || {});

  function getHub() {
    return globalScope.NoirOssHub || NS.ossHub || null;
  }

  // ==================== 1. MATHJS + KATEX (MOD 45) ====================
  function isMathOssInstalled() {
    const hub = getHub();
    return Boolean(hub?.isInstalled?.('mathjs'));
  }

  async function ensureMathOssLoaded() {
    const hub = getHub();
    if (!hub) return false;
    if (globalScope.math?.evaluate) return true;
    if (!hub.isInstalled('mathjs')) return false;
    try {
      await hub.ensureLoaded('mathjs');
      if (hub.isInstalled('katex') && !globalScope.katex) {
        await hub.ensureLoaded('katex').catch(() => false);
      }
      return Boolean(globalScope.math?.evaluate);
    } catch (_e) {
      return false;
    }
  }

  function evaluateWithMathJs(expr, opts = {}) {
    const m = globalScope.math;
    if (!m || typeof m.evaluate !== 'function') return null;
    const raw = String(expr || '').trim();
    if (!raw) return null;

    // Chuẩn hóa ký hiệu máy tính Casio sang cú pháp mathjs
    let normalized = raw
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .replace(/π/g, 'pi')
      .replace(/√\(/g, 'sqrt(');

    // Hỗ trợ đạo hàm ký hiệu dạng d/dx(...)
    const derivMatch = normalized.match(/^d\/dx\s*\((.+)\)$/i);
    if (derivMatch && typeof m.derivative === 'function') {
      const d = m.derivative(derivMatch[1], 'x');
      return { ok: true, engine: 'mathjs_symbolic', text: d.toString(), numeric: NaN };
    }

    const res = m.evaluate(normalized, opts.scope || {});
    const formatted = typeof m.format === 'function' ? m.format(res, { precision: 10 }) : String(res);
    const num = typeof res === 'number' && Number.isFinite(res) ? res : NaN;
    return { ok: true, engine: 'mathjs', text: formatted, numeric: num, raw: res };
  }

  function promptMathOssUpgrade(onInstalled) {
    const hub = getHub();
    if (!hub?.promptFeatureUpgrade) return Promise.resolve({ status: 'no_hub' });
    return hub.promptFeatureUpgrade({
      featureId: 'mod45_mathjs_katex',
      featureName: 'Casio FX-570 & Toán nâng cao (mathjs + KaTeX)',
      libIds: ['mathjs', 'katex'],
      headline: '🧮 Nâng cấp Casio FX-570 với động cơ mathjs + KaTeX Offline?',
      benefit: 'Cài đặt mathjs & KaTeX (miễn phí trọn đời) để giải ma trận, số phức, đạo hàm ký hiệu (d/dx), thống kê nâng cao và hiển thị công thức LaTeX sắc nét ngay cả khi không có Internet.',
      onInstalled: async (res) => {
        await ensureMathOssLoaded();
        if (typeof onInstalled === 'function') await onInstalled(res);
      },
    });
  }

  // ==================== 2. CJK PHONETICS OFFLINE (MOD 51 & 53) ====================
  function mapLangToOssLibId(langCode) {
    const lc = String(langCode || '').toLowerCase();
    if (lc.startsWith('ja')) return 'wanakana';
    if (lc.startsWith('zh')) return 'pinyin_pro';
    if (lc.startsWith('ko')) return 'hangul_js';
    return '';
  }

  function isAnyCjkPhoneticInstalled() {
    const hub = getHub();
    if (!hub) return false;
    return hub.isInstalled('wanakana') || hub.isInstalled('pinyin_pro') || hub.isInstalled('hangul_js');
  }

  async function ensureLangPhoneticsLoaded(langCode) {
    const hub = getHub();
    if (!hub) return false;
    const ids = langCode
      ? [mapLangToOssLibId(langCode)].filter(Boolean)
      : ['wanakana', 'pinyin_pro', 'hangul_js'];
    let any = false;
    for (const id of ids) {
      if (hub.isInstalled(id)) {
        try {
          await hub.ensureLoaded(id);
          any = true;
        } catch (_e) {}
      }
    }
    return any;
  }

  function getOfflinePhonetic(langCode, text) {
    const raw = String(text || '').trim();
    if (!raw || raw === '—') return '';
    const lc = String(langCode || '').toLowerCase();

    try {
      // Tiếng Nhật: wanakana (Romaji từ Hiragana/Katakana)
      if ((lc.startsWith('ja') || /[\u3040-\u30ff]/.test(raw)) && globalScope.wanakana?.toRomaji) {
        const romaji = globalScope.wanakana.toRomaji(raw);
        if (romaji && romaji !== raw) return `Romaji: ${romaji}`;
      }
      // Tiếng Trung (Giản thể / Phồn thể): pinyin-pro (Pinyin chuẩn thanh điệu)
      if ((lc.startsWith('zh') || /[\u4e00-\u9fff]/.test(raw)) && globalScope.pinyinPro?.pinyin) {
        const py = globalScope.pinyinPro.pinyin(raw, { toneType: 'symbol' });
        if (py && py !== raw) return `Pinyin: ${py}`;
      }
      // Tiếng Hàn: hangul-js (tách nguyên âm / phụ âm Jamo)
      if ((lc.startsWith('ko') || /[\uac00-\ud7af]/.test(raw)) && globalScope.Hangul?.disassemble) {
        const jamo = globalScope.Hangul.disassemble(raw, true);
        if (Array.isArray(jamo) && jamo.length) {
          const pretty = jamo.map((grp) => (Array.isArray(grp) ? grp.join('·') : String(grp))).join(' ');
          return `Jamo: ${pretty}`;
        }
      }
    } catch (_e) {}
    return '';
  }

  function promptLangPhoneticsUpgrade(onInstalled) {
    const hub = getHub();
    if (!hub?.promptFeatureUpgrade) return Promise.resolve({ status: 'no_hub' });
    return hub.promptFeatureUpgrade({
      featureId: 'mod51_53_cjk_phonetics',
      featureName: 'Phiên âm Nhật / Trung / Hàn 100% Offline',
      libIds: ['wanakana', 'pinyin_pro', 'hangul_js'],
      headline: '🗣️ Bật phiên âm Nhật / Trung / Hàn 100% Offline (wanakana · pinyin-pro · hangul-js)?',
      benefit: 'Tải 3 gói ngôn ngữ siêu nhẹ (~220 KB, MIT) để tự động hiển thị Romaji tiếng Nhật, Pinyin chuẩn thanh điệu tiếng Trung và cấu tạo Jamo tiếng Hàn ngay trong Flashcard & Trình Dịch mà không cần Internet.',
      onInstalled: async (res) => {
        await ensureLangPhoneticsLoaded();
        if (typeof onInstalled === 'function') await onInstalled(res);
      },
    });
  }

  const helper = {
    isMathOssInstalled,
    ensureMathOssLoaded,
    evaluateWithMathJs,
    promptMathOssUpgrade,
    mapLangToOssLibId,
    isAnyCjkPhoneticInstalled,
    ensureLangPhoneticsLoaded,
    getOfflinePhonetic,
    promptLangPhoneticsUpgrade,
  };

  globalScope.NoirOssCluster6 = helper;
  NS.ossCluster6 = helper;
})(typeof window !== 'undefined' ? window : globalThis);
