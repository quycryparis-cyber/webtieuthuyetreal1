/**
 * ============================================================================
 * 💡 BI GLOBAL TOOLTIP ENGINE v226 — CHÚ THÍCH 1 GIÂY TOÀN APP (MOD 1–56)
 * (modules/ui/globalTooltipEngine.js)
 * ============================================================================
 * Kiến trúc đồng thuận 4 vòng /PhanBienGemini (Gemini Neon · Cao):
 *  1. 1 thẻ DOM duy nhất `#bi-global-tooltip` + 1 thanh đáy Mobile `#bi-mobile-tip-bar`,
 *     chỉ gắn đúng 5 bộ lắng nghe ủy thác cấp `document` (0 listener rác, 0 lag DOM).
 *  2. Phân giải 3 tầng phủ 100% nút / menu thả xuống / pill trạng thái của 56 module:
 *     - Tầng 1: `data-bi-tip-title` + `data-bi-tip-desc` (hoặc `data-noir-tooltip-*`)
 *     - Tầng 2: Từ điển nén `modules/i18n/tooltips/tips_{lang}.json` (<= 25 KB gzip,
 *               nạp lười qua `requestIdleCallback`, luôn chỉ giữ đúng 1 ngôn ngữ trong RAM!)
 *     - Tầng 3: Kế thừa `title` / `aria-label` + ngữ cảnh vùng chứa (tạm ẩn `title` gốc
 *               khi di chuột để không trùng bong bóng vàng mặc định của trình duyệt).
 *  3. Desktop thông minh: `1000 ms` cho nút đầu (`COLD_DELAY`), rút còn `250 ms` khi di
 *     sang nút kế cận trong `500 ms` (`WARM_WINDOW`). Tự né góc phải trên `64×64px` (nút Đóng).
 *  4. Mobile 2 lớp an toàn tuyệt đối (0 chạm nhầm / 0 che tầm nhìn):
 *     - Lớp 1: Nút `?` nhỏ trên Header (mặc định TẮT) — bật lên thì chạm bất kỳ nút nào
 *       sẽ hiện Tên + Mô tả 1 dòng ở thanh đáy `52px` mà KHÔNG kích hoạt lệnh nút.
 *     - Lớp 2: Chạm giữ `750 ms` CHỈ trên nút thanh công cụ (bỏ qua Canvas/Editor),
 *       hủy tức thì nếu trượt `> 8 px` hoặc cuộn trang, bật `suppressNextClick` khi nhấc tay.
 * ============================================================================
 */
(function initBiGlobalTooltipEngine(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const COLD_DELAY_MS = 1000;
  const WARM_DELAY_MS = 250;
  const WARM_WINDOW_MS = 500;
  const LONG_PRESS_MS = 750;
  const MOVE_CANCEL_PX = 8;

  const INTERACTIVE_SELECTOR = [
    'button',
    '[role="button"]',
    '[role="menuitem"]',
    '[role="tab"]',
    'a[href]',
    'label[data-bi-tip-title]',
    'input[data-bi-tip-title]',
    'select[data-bi-tip-title]',
    '.status-pill',
    '[data-bi-tip-title]',
    '[data-noir-tooltip-title]',
  ].join(',');

  const LANG_TO_FILE = Object.freeze({
    vi: 'vi',
    en: 'en',
    'zh-CN': 'zh_cn',
    'zh-TW': 'zh_tw',
    ko: 'ko',
    ja: 'ja',
  });

  const GENERIC_DESC_BY_LANG = Object.freeze({
    vi: {
      open: 'Mở nhanh chức năng và bảng tùy chọn tương ứng ngay trên màn hình',
      toggle: 'Bật hoặc tắt trạng thái hoạt động của chức năng này',
      action: 'Thực hiện thao tác nhanh cho chức năng đang hiển thị trên nút',
      close: 'Đóng khung cửa sổ hoặc bảng tùy chọn hiện tại và quay lại màn hình trước',
      peekHint: 'Chế độ xem chú thích (?): Chạm nút bất kỳ để xem tên & chức năng (bấm ? lần nữa để tắt)',
      peekOff: 'Đóng thanh chú thích',
    },
    en: {
      open: 'Open this feature panel and its controls directly on screen',
      toggle: 'Turn this feature or display option on or off',
      action: 'Run the quick action shown on this button',
      close: 'Close the current dialog or panel and return to the previous screen',
      peekHint: 'Tooltip Peek (?): Tap any button to read its name & purpose (tap ? again to exit)',
      peekOff: 'Close tooltip bar',
    },
    'zh-CN': {
      open: '直接在屏幕上打开该功能面板及配套选项',
      toggle: '开启或关闭此功能及显示状态',
      action: '执行该按钮对应的快捷操作',
      close: '关闭当前窗口或面板并返回上一界面',
      peekHint: '提示浏览模式 (?)：点击任意按钮查看名称与功能（再次点击 ? 关闭）',
      peekOff: '关闭提示栏',
    },
    'zh-TW': {
      open: '直接在螢幕上開啟此功能面板與相關選項',
      toggle: '開啟或關閉此功能或顯示狀態',
      action: '執行此按鈕對應的快捷操作',
      close: '關閉目前視窗或面板並返回上一畫面',
      peekHint: '提示瀏覽模式 (?)：點按任意按鈕查看名稱與功能（再按 ? 關閉）',
      peekOff: '關閉提示列',
    },
    ko: {
      open: '이 기능 패널과 세부 설정을 화면에 바로 엽니다',
      toggle: '이 기능 또는 표시 옵션을 켜거나 끕니다',
      action: '버튼에 표시된 빠른 작업을 실행합니다',
      close: '현재 창이나 패널을 닫고 이전 화면으로 돌아갑니다',
      peekHint: '도움말 모드 (?): 아무 버튼이나 누르면 이름과 기능을 확인합니다 (?를 다시 눌러 종료)',
      peekOff: '도움말 바 닫기',
    },
    ja: {
      open: 'この機能パネルと操作メニューを画面上に開きます',
      toggle: 'この機能や表示設定のオン・オフを切り替えます',
      action: 'ボタンに表示されたクイック操作を実行します',
      close: '現在のウィンドウやパネルを閉じて前の画面に戻ります',
      peekHint: 'ヒント閲覧モード (?)：任意のボタンをタップして名称と機能を確認（? を再タップで終了）',
      peekOff: 'ヒントバーを閉じる',
    },
  });

  function getActiveLang() {
    try {
      const l = String(NS.i18n?.currentLang || NS.i18n?.getCurrentLang?.() || 'vi');
      if (LANG_TO_FILE[l]) return l;
    } catch (_e) {}
    return 'vi';
  }

  function tr(text) {
    const raw = String(text || '').trim();
    if (!raw) return '';
    try {
      if (NS.i18n && typeof NS.i18n.translateText === 'function') {
        return NS.i18n.translateText(raw, getActiveLang());
      }
    } catch (_e) {}
    return raw;
  }

  function cleanLabel(raw) {
    return String(raw || '')
      .replace(/\s+/g, ' ')
      .replace(/^[\s•·▾▸►▶◀◄✕✖×]+|[\s▾▸]+$/g, '')
      .trim();
  }

  function stripEmojiPrefix(raw) {
    return String(raw || '')
      .replace(/^[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\u200D\s]+/gu, '')
      .trim();
  }

  class BiGlobalTooltipEngine {
    constructor() {
      this._catalog = null;
      this._catalogLang = '';
      this._catalogLoading = null;
      this._tipEl = null;
      this._barEl = null;
      this._hoverTarget = null;
      this._hoverTimer = null;
      this._lastHideAt = 0;
      this._isTipVisible = false;
      this._peekMode = false;
      this._lpTimer = null;
      this._lpStart = null;
      this._lpTarget = null;
      this._suppressNextClickUntil = 0;
      this._barAutoHideTimer = null;
      this._installed = false;
    }

    init() {
      if (this._installed || typeof document === 'undefined') return this;
      this._installed = true;
      this._ensureDomNodes();
      this._bindDelegatedEvents();
      this._bindHeaderPeekButton();
      this._scheduleIdleCatalogLoad(getActiveLang());

      // Tự động nạp lại gói JSON đúng ngôn ngữ mới khi người dùng đổi ngôn ngữ giao diện
      global.addEventListener('i18n:changed', () => {
        this.hideDesktopTooltip();
        const nextLang = getActiveLang();
        if (nextLang !== this._catalogLang) {
          this.loadCatalogForLang(nextLang);
        }
        if (this._peekMode) {
          const g = GENERIC_DESC_BY_LANG[nextLang] || GENERIC_DESC_BY_LANG.vi;
          this.showMobileBar('?', g.peekHint, false);
        }
      });

      return this;
    }

    _ensureDomNodes() {
      if (!document.getElementById('bi-global-tooltip')) {
        const el = document.createElement('div');
        el.id = 'bi-global-tooltip';
        el.setAttribute('role', 'tooltip');
        el.setAttribute('aria-hidden', 'true');
        el.setAttribute('data-noir-skip-stack', 'true');
        el.setAttribute('data-i18n-ignore', 'true');
        el.innerHTML = '<div class="bi-tip-title"></div><div class="bi-tip-desc"></div>';
        document.body.appendChild(el);
        this._tipEl = el;
      } else {
        this._tipEl = document.getElementById('bi-global-tooltip');
      }

      if (!document.getElementById('bi-mobile-tip-bar')) {
        const bar = document.createElement('div');
        bar.id = 'bi-mobile-tip-bar';
        bar.setAttribute('role', 'status');
        bar.setAttribute('aria-live', 'polite');
        bar.setAttribute('data-noir-skip-stack', 'true');
        bar.setAttribute('data-i18n-ignore', 'true');
        bar.innerHTML =
          '<div class="min-w-0 flex-1">' +
          '  <div id="bi-mobile-tip-title" class="text-xs font-bold text-sky-300 truncate"></div>' +
          '  <div id="bi-mobile-tip-desc" class="text-[11px] text-zinc-200 leading-snug line-clamp-2"></div>' +
          '</div>' +
          '<button type="button" id="bi-mobile-tip-bar-close" data-bi-tip-self="1" class="shrink-0 min-w-[36px] min-h-[36px] px-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-xs font-bold text-zinc-100 cursor-pointer">✕</button>';
        document.body.appendChild(bar);
        bar.querySelector('#bi-mobile-tip-bar-close')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.setPeekMode(false);
          this.hideMobileBar();
        });
        this._barEl = bar;
      } else {
        this._barEl = document.getElementById('bi-mobile-tip-bar');
      }
    }

    _scheduleIdleCatalogLoad() {
      const run = () => {
        const cur = getActiveLang();
        if (this._catalogLang !== cur || !this._catalog) {
          this.loadCatalogForLang(cur);
        }
      };
      if (typeof global.requestIdleCallback === 'function') {
        global.requestIdleCallback(run, { timeout: 1500 });
      } else {
        setTimeout(run, 350);
      }
    }

    async loadCatalogForLang(lang) {
      const norm = LANG_TO_FILE[lang] ? lang : 'vi';
      if (this._catalogLang === norm && this._catalog) return this._catalog;
      if (this._catalogLoading && this._catalogLoading.lang === norm) {
        return this._catalogLoading.promise;
      }
      const fileSlug = LANG_TO_FILE[norm] || 'vi';
      const url = `modules/i18n/tooltips/tips_${fileSlug}.json?v=v226`;
      const promise = (async () => {
        try {
          const resp = await fetch(url, { cache: 'force-cache' });
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const data = await resp.json();
          // Chỉ giữ ĐÚNG 1 ngôn ngữ trong RAM
          this._catalog = data && typeof data === 'object' ? data : {};
          this._catalogLang = norm;
          return this._catalog;
        } catch (_e) {
          this._catalog = this._catalog || {};
          return this._catalog;
        } finally {
          if (this._catalogLoading && this._catalogLoading.lang === norm) {
            this._catalogLoading = null;
          }
        }
      })();
      this._catalogLoading = { lang: norm, promise };
      return promise;
    }

    _bindHeaderPeekButton() {
      const bindBtn = () => {
        const btn = document.getElementById('btn-header-tooltip-peek');
        if (!btn || btn.dataset.biPeekBound === '1') return;
        btn.dataset.biPeekBound = '1';
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.setPeekMode(!this._peekMode);
        });
      };
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindBtn, { once: true });
      } else {
        bindBtn();
      }
    }

    setPeekMode(active) {
      this._peekMode = Boolean(active);
      document.body.classList.toggle('bi-tip-peek-active', this._peekMode);
      const btn = document.getElementById('btn-header-tooltip-peek');
      if (btn) btn.setAttribute('aria-pressed', this._peekMode ? 'true' : 'false');
      if (this._peekMode) {
        const g = GENERIC_DESC_BY_LANG[getActiveLang()] || GENERIC_DESC_BY_LANG.vi;
        this.showMobileBar('?', g.peekHint, false);
      } else {
        this.hideMobileBar();
      }
    }

    _lookupCatalog(el) {
      const cat = this._catalog;
      if (!cat) return null;
      const byId = cat.byId || cat;
      const byLabel = cat.byLabel || null;

      const candidateKeys = [];
      if (el.id) candidateKeys.push(el.id);
      const atId = el.getAttribute('data-at-id');
      if (atId) candidateKeys.push(atId);
      const m56Tool = el.getAttribute('data-m56-tool');
      if (m56Tool) candidateKeys.push(`m56_tool_${m56Tool}`);
      const m56Menu = el.getAttribute('data-m56-menu');
      if (m56Menu) candidateKeys.push(`m56_menu_${m56Menu}`);
      const m56Dd = el.getAttribute('data-m56-dd-action');
      if (m56Dd) candidateKeys.push(`m56_dd_${m56Dd}`);
      const subhubId = el.getAttribute('data-subhub-card-id');
      if (subhubId) candidateKeys.push(`hub_card_${subhubId}`);
      const tabId = el.getAttribute('data-s14-tab');
      if (tabId) candidateKeys.push(`tab_${tabId}`);

      for (let i = 0; i < candidateKeys.length; i += 1) {
        const entry = byId[candidateKeys[i]];
        if (Array.isArray(entry) && entry.length >= 2 && entry[0] && entry[1]) {
          return { title: String(entry[0]), desc: String(entry[1]), source: 'catalog_id' };
        }
      }

      if (byLabel) {
        const rawTxt = cleanLabel(el.textContent || '');
        const stripped = stripEmojiPrefix(rawTxt);
        const candidates = [rawTxt, stripped].filter(Boolean);
        for (let i = 0; i < candidates.length; i += 1) {
          const entry = byLabel[candidates[i]];
          if (Array.isArray(entry) && entry.length >= 2 && entry[0] && entry[1]) {
            return { title: String(entry[0]), desc: String(entry[1]), source: 'catalog_label' };
          }
        }
      }
      return null;
    }

    _inferFallbackDesc(el, title) {
      const lang = getActiveLang();
      const g = GENERIC_DESC_BY_LANG[lang] || GENERIC_DESC_BY_LANG.vi;
      const lower = String(title || '').toLowerCase();
      const idLow = String(el.id || '').toLowerCase();

      if (/đóng|close|关闭|關閉|닫기|閉じる|^✕$|^×$/.test(lower) || /close/.test(idLow)) {
        return g.close;
      }
      if (/bật|tắt|toggle|chế độ|mode|hiển thị|ẩn|show|hide/.test(lower)) {
        return g.toggle;
      }
      // Tìm tiêu đề hộp thoại hoặc vùng chứa gần nhất để tạo mô tả cụ thể, phổ thông
      let ctxHeading = '';
      try {
        const container = el.closest('[role="dialog"], section, header, nav, aside, .rounded-2xl');
        const h = container?.querySelector('h1, h2, h3, [id$="-title"], .font-extrabold');
        const hTxt = cleanLabel(h?.textContent || '');
        if (hTxt && hTxt.length >= 3 && hTxt.length <= 48 && hTxt !== title) {
          ctxHeading = hTxt;
        }
      } catch (_e) {}

      if (ctxHeading && lang === 'vi') {
        return `Thao tác "${title}" trong khu vực ${ctxHeading}`;
      }
      if (el.getAttribute('aria-haspopup') === 'menu' || el.getAttribute('aria-haspopup') === 'listbox') {
        return g.open;
      }
      if (lang === 'vi' && title.length >= 2) {
        return `Bấm để thực hiện chức năng "${title}" ngay tại màn hình hiện tại`;
      }
      return g.action;
    }

    /**
     * Phân giải Tên + Mô tả chuẩn cho MỌI nút/menu/pill across 56 modules (3 tầng).
     * Dùng chung bởi cả runtime Tooltip và AutoTester Tooltip Coverage Gate!
     */
    resolveTooltip(el) {
      if (!el || el.nodeType !== 1) return null;

      // Tầng 1: Thuộc tính tường minh data-bi-tip-* hoặc data-noir-tooltip-*
      const t1Title = cleanLabel(
        el.getAttribute('data-bi-tip-title') || el.getAttribute('data-noir-tooltip-title') || ''
      );
      const t1Desc = cleanLabel(
        el.getAttribute('data-bi-tip-desc') || el.getAttribute('data-noir-tooltip-desc') || ''
      );
      if (t1Title && t1Desc) {
        return { title: tr(t1Title), desc: tr(t1Desc), source: 'attr' };
      }

      // Tầng 2: Tra bảng nén BI_TOOLTIP_CATALOG theo ngôn ngữ hiện hành (luôn đồng bộ tr() nếu vừa đổi ngôn ngữ!)
      const activeLang = getActiveLang();
      if (this._catalogLang && this._catalogLang !== activeLang) {
        this.loadCatalogForLang(activeLang);
      }
      const fromCat = this._lookupCatalog(el);
      if (fromCat) {
        return {
          title: this._catalogLang === activeLang ? fromCat.title : tr(fromCat.title),
          desc: this._catalogLang === activeLang ? fromCat.desc : tr(fromCat.desc),
          source: fromCat.source,
        };
      }

      // Tầng 3: Kế thừa title gốc / aria-label / nhãn hiển thị của nút
      const origTitle = cleanLabel(
        el.getAttribute('data-bi-orig-title') || el.getAttribute('title') || ''
      );
      const ariaLabel = cleanLabel(el.getAttribute('aria-label') || '');
      const textLabel = cleanLabel(el.textContent || '');

      let title = t1Title || stripEmojiPrefix(textLabel) || textLabel || ariaLabel || origTitle;
      let desc = t1Desc || '';

      if (!desc && origTitle) {
        // Nếu title gốc dạng "Tên — Mô tả" hoặc "Tên: Mô tả"
        const sepMatch = origTitle.match(/^(.{2,42}?)\s*[—–:\-]\s*(.{8,})$/);
        if (sepMatch) {
          if (!t1Title) title = cleanLabel(sepMatch[1]);
          desc = cleanLabel(sepMatch[2]);
        } else if (origTitle.length >= 10 && origTitle.toLowerCase() !== title.toLowerCase()) {
          desc = origTitle;
        }
      }

      if (!desc && ariaLabel && ariaLabel.length >= 10 && ariaLabel.toLowerCase() !== title.toLowerCase()) {
        desc = ariaLabel;
      }

      // Chuẩn hóa tiêu đề nếu nút chỉ có biểu tượng ngắn
      if (!title || title.length < 2) {
        title = origTitle || ariaLabel || textLabel || el.id || 'Chức năng';
      }
      if (title.length > 56) {
        if (!desc) desc = title;
        title = title.slice(0, 52).trim() + '…';
      }

      const translatedTitle = tr(title);
      let translatedDesc = desc ? tr(desc) : this._inferFallbackDesc(el, translatedTitle);
      if (translatedDesc.length < 10) {
        translatedDesc = this._inferFallbackDesc(el, translatedTitle);
      }
      if (translatedDesc.length > 165) {
        translatedDesc = translatedDesc.slice(0, 161).trim() + '…';
      }

      return { title: translatedTitle, desc: translatedDesc, source: t1Title || origTitle ? 'inherited' : 'auto' };
    }

    _findInteractiveTarget(node) {
      if (!node || node.nodeType !== 1) return null;
      if (node.closest('#bi-global-tooltip, #bi-mobile-tip-bar')) return null;
      const hit = node.closest(INTERACTIVE_SELECTOR);
      if (!hit) return null;
      if (hit.getAttribute('data-bi-tip-ignore') === '1') return null;
      return hit;
    }

    _isSafeToolbarForLongPress(el) {
      if (!el) return false;
      // Tuyệt đối KHÔNG kích hoạt long-press trên vùng vẽ Canvas, trình soạn thảo, ô nhập liệu
      if (el.closest('#m56-viewport, canvas, textarea, [contenteditable="true"]')) {
        // Riêng các nút thanh thao tác nổi bên trong viewport thì vẫn an toàn
        if (!el.closest('#m56-floating-bar, #m56-selection-bar, #m56-crop-bar, #m56-ref-header')) {
          return false;
        }
      }
      return Boolean(
        el.closest('header, nav, aside, [role="toolbar"], [role="menu"], .noir-hub-card-minimal, #m56-topbar') ||
          el.matches('button[data-bi-tip-title], button[data-m56-tool], button[data-m56-menu]')
      );
    }

    _suppressNativeTitle(el) {
      if (!el || !el.hasAttribute('title')) return;
      const t = el.getAttribute('title');
      if (t) {
        el.setAttribute('data-bi-orig-title', t);
        el.removeAttribute('title');
      }
    }

    _restoreNativeTitle(el) {
      if (!el || !el.hasAttribute('data-bi-orig-title')) return;
      if (!el.hasAttribute('title')) {
        el.setAttribute('title', el.getAttribute('data-bi-orig-title') || '');
      }
    }

    _positionDesktopTooltip(targetEl) {
      const tip = this._tipEl;
      if (!tip || !targetEl) return;
      const rect = targetEl.getBoundingClientRect();
      const vw = global.innerWidth || 1280;
      const vh = global.innerHeight || 800;

      // Đo kích thước thật trước khi đặt tọa độ
      tip.style.left = '-9999px';
      tip.style.top = '-9999px';
      tip.setAttribute('data-open', '1');
      const tipW = tip.offsetWidth || 240;
      const tipH = tip.offsetHeight || 58;

      let left = rect.left + rect.width / 2 - tipW / 2;
      left = Math.max(8, Math.min(left, vw - tipW - 8));

      let top = rect.bottom + 8;
      if (top + tipH > vh - 8 && rect.top - 8 - tipH >= 8) {
        top = rect.top - 8 - tipH;
      } else if (top + tipH > vh - 8) {
        top = Math.max(8, vh - tipH - 8);
      }

      // Quy tắc bất khả xâm phạm góc phải trên 64×64px (nút ✕ Đóng)
      const overlapsCloseZone = left + tipW > vw - 68 && top < 68;
      if (overlapsCloseZone) {
        if (vw - 72 - tipW >= 8) {
          left = vw - 72 - tipW;
        } else {
          top = Math.min(vh - tipH - 8, 72);
        }
      }

      tip.style.left = `${Math.round(left)}px`;
      tip.style.top = `${Math.round(top)}px`;
    }

    showDesktopTooltip(targetEl) {
      if (!targetEl || !targetEl.isConnected) return;
      const info = this.resolveTooltip(targetEl);
      if (!info) return;
      this._ensureDomNodes();
      const titleEl = this._tipEl.querySelector('.bi-tip-title');
      const descEl = this._tipEl.querySelector('.bi-tip-desc');
      if (titleEl) titleEl.textContent = info.title;
      if (descEl) descEl.textContent = info.desc;
      this._tipEl.setAttribute('aria-hidden', 'false');
      this._positionDesktopTooltip(targetEl);
      this._isTipVisible = true;
    }

    hideDesktopTooltip() {
      if (this._hoverTimer) {
        clearTimeout(this._hoverTimer);
        this._hoverTimer = null;
      }
      if (this._isTipVisible) {
        this._lastHideAt = Date.now();
        this._isTipVisible = false;
      }
      if (this._tipEl) {
        this._tipEl.removeAttribute('data-open');
        this._tipEl.setAttribute('aria-hidden', 'true');
      }
    }

    showMobileBar(title, desc, autoHide = true) {
      this._ensureDomNodes();
      const tEl = this._barEl.querySelector('#bi-mobile-tip-title');
      const dEl = this._barEl.querySelector('#bi-mobile-tip-desc');
      if (tEl) tEl.textContent = String(title || '');
      if (dEl) dEl.textContent = String(desc || '');
      this._barEl.setAttribute('data-open', '1');
      if (this._barAutoHideTimer) {
        clearTimeout(this._barAutoHideTimer);
        this._barAutoHideTimer = null;
      }
      if (autoHide) {
        this._barAutoHideTimer = setTimeout(() => {
          if (!this._peekMode) this.hideMobileBar();
        }, 4500);
      }
    }

    hideMobileBar() {
      if (this._barAutoHideTimer) {
        clearTimeout(this._barAutoHideTimer);
        this._barAutoHideTimer = null;
      }
      if (this._barEl) this._barEl.removeAttribute('data-open');
    }

    _cancelLongPress() {
      if (this._lpTimer) {
        clearTimeout(this._lpTimer);
        this._lpTimer = null;
      }
      this._lpStart = null;
      this._lpTarget = null;
    }

    _bindDelegatedEvents() {
      // 1. pointerover (Desktop hover 1s cold / 250ms warm)
      document.addEventListener(
        'pointerover',
        (ev) => {
          if (ev.pointerType === 'touch') return;
          if (typeof window.matchMedia === 'function' && !window.matchMedia('(hover: hover)').matches) return;
          const target = this._findInteractiveTarget(ev.target);
          if (!target) return;
          if (target === this._hoverTarget) return;
          if (this._hoverTarget) this._restoreNativeTitle(this._hoverTarget);
          this._hoverTarget = target;
          this._suppressNativeTitle(target);
          if (this._hoverTimer) clearTimeout(this._hoverTimer);
          const isWarm = this._isTipVisible || Date.now() - this._lastHideAt <= WARM_WINDOW_MS;
          const delay = isWarm ? WARM_DELAY_MS : COLD_DELAY_MS;
          this._hoverTimer = setTimeout(() => {
            if (this._hoverTarget === target && target.isConnected) {
              this.showDesktopTooltip(target);
            }
          }, delay);
        },
        { passive: true }
      );

      // 2. pointerout
      document.addEventListener(
        'pointerout',
        (ev) => {
          if (ev.pointerType === 'touch') return;
          if (!this._hoverTarget) return;
          const rel = ev.relatedTarget;
          if (rel && this._hoverTarget.contains(rel)) return;
          this._restoreNativeTitle(this._hoverTarget);
          this._hoverTarget = null;
          this.hideDesktopTooltip();
        },
        { passive: true }
      );

      // 3. pointerdown (hide desktop tooltip + Mobile safe 750ms toolbar long-press)
      document.addEventListener(
        'pointerdown',
        (ev) => {
          this.hideDesktopTooltip();
          this._cancelLongPress();
          if (ev.pointerType !== 'touch' || this._peekMode) return;
          const target = this._findInteractiveTarget(ev.target);
          if (!target || !this._isSafeToolbarForLongPress(target)) return;
          this._lpStart = { x: ev.clientX, y: ev.clientY };
          this._lpTarget = target;
          this._lpTimer = setTimeout(() => {
            if (!this._lpTarget || !this._lpTarget.isConnected) return;
            const info = this.resolveTooltip(this._lpTarget);
            if (info) {
              this.showMobileBar(info.title, info.desc, true);
              this._suppressNextClickUntil = Date.now() + 550;
            }
            this._lpTimer = null;
          }, LONG_PRESS_MS);
        },
        { passive: true }
      );

      // Mobile move/up/cancel guards (>8px drift cancels long-press immediately!)
      document.addEventListener(
        'pointermove',
        (ev) => {
          if (!this._lpStart) return;
          if (
            Math.abs(ev.clientX - this._lpStart.x) > MOVE_CANCEL_PX ||
            Math.abs(ev.clientY - this._lpStart.y) > MOVE_CANCEL_PX
          ) {
            this._cancelLongPress();
          }
        },
        { passive: true }
      );
      document.addEventListener('pointerup', () => this._cancelLongPress(), { passive: true });
      document.addEventListener('pointercancel', () => this._cancelLongPress(), { passive: true });

      // 4. click capture (Mobile `?` Peek Mode interception + suppressNextClick after long-press)
      document.addEventListener(
        'click',
        (ev) => {
          if (Date.now() < this._suppressNextClickUntil) {
            this._suppressNextClickUntil = 0;
            ev.preventDefault();
            ev.stopPropagation();
            return;
          }
          if (!this._peekMode) return;
          if (ev.target?.closest?.('#btn-header-tooltip-peek, #bi-mobile-tip-bar')) return;
          const target = this._findInteractiveTarget(ev.target);
          if (!target) return;
          ev.preventDefault();
          ev.stopPropagation();
          const info = this.resolveTooltip(target);
          if (info) this.showMobileBar(info.title, info.desc, false);
        },
        true
      );

      // 5. focusin (keyboard accessibility) + scroll capture (hide immediately on scroll)
      document.addEventListener(
        'focusin',
        (ev) => {
          if (ev.target?.matches?.(':focus-visible')) {
            const target = this._findInteractiveTarget(ev.target);
            if (target) this.showDesktopTooltip(target);
          }
        },
        { passive: true }
      );
      document.addEventListener(
        'scroll',
        () => {
          this.hideDesktopTooltip();
          this._cancelLongPress();
        },
        { capture: true, passive: true }
      );
    }
  }

  const engine = new BiGlobalTooltipEngine();
  global.BiGlobalTooltip = engine;
  NS.globalTooltip = engine;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => engine.init(), { once: true });
  } else {
    engine.init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
