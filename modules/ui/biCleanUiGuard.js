/**
 * ============================================================================
 * 🧼 BI CLEAN UI GUARD — GIAO DIỆN TỐI GIẢN 0-ICON & 0-MÔ TẢ XÁM (v242)
 * (modules/ui/biCleanUiGuard.js)
 * ============================================================================
 * Thực thi nhất quán luật giao diện tối giản trên toàn bộ 56 module:
 *  1. Lọc sạch 100% emoji / icon trang trí khỏi nút bấm, thẻ chức năng, tiêu đề
 *     cửa sổ nổi, nhãn checkbox, badge và mục trình đơn (GIỮ NGUYÊN dấu ✕ đóng,
 *     ký hiệu toán học, nội dung truyện người dùng soạn và Tooltip nổi sau 1 giây).
 *  2. Tự ẩn các dòng mô tả chức năng màu xám mang phong cách AI trong thẻ chức năng,
 *     nhãn checkbox và đầu cửa sổ nổi (chuyển sang `data-bi-tip-desc` nếu nút cha
 *     chưa có chú thích 1 giây để giữ trọn 100% Tooltip khi rê chuột/giữ chạm).
 * ============================================================================
 */
(function initBiCleanUiGuard(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  // Chỉ khớp nhóm emoji / biểu tượng trang trí UI (KHÔNG chạm ✕, ×, +, -, ←, →, ▾, ▴, số học, toán học, chữ CJK/Việt)
  const DECORATIVE_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{2704}\u{2708}-\u{2712}\u{2714}\u{2716}\u{2728}\u{2733}-\u{2734}\u{2744}\u{2747}\u{274C}\u{274E}\u{2753}-\u{2757}\u{2764}\u{27A1}\u{2B05}-\u{2B07}\u{2B1B}-\u{2B1C}\u{2B50}\u{2B55}\u{231A}-\u{231B}\u{23E9}-\u{23F3}\u{23F8}-\u{23FA}\u{25AA}-\u{25AB}\u{25FB}-\u{25FE}\u{2614}-\u{2615}\u{2648}-\u{2653}\u{267F}\u{2693}\u{26A1}\u{26AA}-\u{26AB}\u{26BD}-\u{26BE}\u{26C4}-\u{26C5}\u{26CE}\u{26D4}\u{26EA}\u{26F2}-\u{26F5}\u{26FA}\u{26FD}\u{2705}\u{270A}-\u{270D}\u{270F}\u{FE0F}\u{200D}]/gu;

  const PROTECTED_ANCESTOR_SEL = [
    '#bi-global-tooltip',
    '#bi-mobile-tip-bar',
    '#novel-editor',
    '#focus-editor-textarea',
    '.novel-content',
    '.bi-keep-emoji',
    '[data-bi-keep-emoji="true"]',
    '[contenteditable="true"]',
    'textarea',
    'input',
    'pre',
    'code',
    'svg',
    'canvas',
    'script',
    'style',
  ].join(',');

  const UI_STRIP_TARGET_SEL = [
    'button',
    'a[role="button"]',
    '[role="tab"]',
    '[role="menuitem"]',
    'h1',
    'h2',
    'h3',
    'h4',
    'label',
    'summary',
    'option',
    '.noir-hub-card-minimal',
    '[data-subhub-card-id]',
    '[data-nested-card-id]',
  ].join(',');

  function stripDecorativeEmoji(text) {
    if (!text || typeof text !== 'string') return text;
    if (!DECORATIVE_EMOJI_RE.test(text)) return text;
    DECORATIVE_EMOJI_RE.lastIndex = 0;
    const cleaned = text.replace(DECORATIVE_EMOJI_RE, '').replace(/^\s+/, (m) => (text.startsWith(' ') ? ' ' : '')).replace(/\s{2,}/g, ' ');
    return cleaned;
  }

  function _isProtected(node) {
    if (!node) return true;
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el || typeof el.closest !== 'function') return true;
    return Boolean(el.closest(PROTECTED_ANCESTOR_SEL));
  }

  function cleanUiElementTree(root) {
    if (!root || typeof document === 'undefined') return 0;
    let touched = 0;

    // 1. Gỡ icon/emoji trang trí khỏi nút, thẻ, tiêu đề, checkbox label, option
    const targets = [];
    if (root.nodeType === 1 && typeof root.matches === 'function' && root.matches(UI_STRIP_TARGET_SEL)) {
      targets.push(root);
    }
    if (typeof root.querySelectorAll === 'function') {
      root.querySelectorAll(UI_STRIP_TARGET_SEL).forEach((el) => targets.push(el));
    }

    for (const el of targets) {
      if (_isProtected(el)) continue;

      // Xóa span chỉ chứa đúng 1 emoji trang trí bên trong nút / thẻ / tiêu đề
      el.querySelectorAll('span, div').forEach((child) => {
        if (child.children.length > 0 || _isProtected(child)) return;
        const raw = (child.textContent || '').trim();
        if (!raw) return;
        const stripped = stripDecorativeEmoji(raw).trim();
        if (raw !== stripped) {
          if (!stripped) {
            // Nếu cả span chỉ là icon trang trí (trừ nút X đóng) -> ẩn gọn
            child.classList.add('hidden');
            child.setAttribute('aria-hidden', 'true');
            touched += 1;
          } else {
            child.textContent = stripped;
            touched += 1;
          }
        }
      });

      // Dọn text node trực tiếp trong nút / tiêu đề / option
      for (const childNode of Array.from(el.childNodes)) {
        if (childNode.nodeType !== 3) continue;
        const val = childNode.nodeValue || '';
        const cleaned = stripDecorativeEmoji(val);
        if (cleaned !== val) {
          const trimmed = cleaned.trim();
          // Không bao giờ làm nút mất toàn bộ nhãn nếu toàn nút chỉ có 1 emoji duy nhất
          if (trimmed || el.children.length > 0) {
            childNode.nodeValue = cleaned;
            touched += 1;
          }
        }
      }
    }

    // 1b. Ẩn các khối div/span hero cỡ lớn chỉ chứa đúng 1 emoji trang trí (VD: ✂️, 📂, 📁, ✨ trên đầu dropzone/modal)
    if (typeof root.querySelectorAll === 'function') {
      root.querySelectorAll('div.text-5xl, div.text-4xl, div.text-3xl, div.text-2xl, span.text-4xl, span.text-3xl, span.text-2xl').forEach((heroIcon) => {
        if (heroIcon.children.length > 0 || _isProtected(heroIcon) || heroIcon.classList.contains('hidden')) return;
        const raw = (heroIcon.textContent || '').trim();
        if (!raw) return;
        const stripped = stripDecorativeEmoji(raw).trim();
        if (raw !== stripped && !stripped) {
          heroIcon.classList.add('hidden');
          heroIcon.setAttribute('aria-hidden', 'true');
          touched += 1;
        }
      });
    }

    // 2. Ẩn các dòng mô tả chức năng màu xám (card button, checkbox label, modal header) — giữ nguyên bộ đếm & trạng thái sống
    if (typeof root.querySelectorAll === 'function') {
      const descSelector = [
        '.noir-hub-card-minimal > p',
        '[data-bi-ui-desc="true"]',
        '[role="dialog"] > div > div:first-child p.text-zinc-400',
        '[role="dialog"] > div > div:first-child p.text-zinc-300',
        'button p.text-zinc-400',
        'button p.text-zinc-300',
        'button p.text-slate-400',
        'label p.text-zinc-400',
        'label span.block.text-zinc-400',
      ].join(', ');
      root.querySelectorAll(descSelector).forEach((descEl) => {
        if (_isProtected(descEl) || descEl.classList.contains('hidden')) return;
        if (descEl.hasAttribute('data-bi-keep-desc')) return;
        if (descEl.id && /(status|count|progress|metric|value|ram|path|name|badge|timer|eta|size|error|warn)/i.test(descEl.id)) return;
        const descText = (descEl.textContent || '').trim();
        const hostBtn = descEl.closest('button, label, [role="button"]');
        if (hostBtn && descText && !hostBtn.getAttribute('data-bi-tip-desc') && !hostBtn.getAttribute('data-noir-tooltip-desc')) {
          hostBtn.setAttribute('data-bi-tip-desc', descText);
        }
        descEl.classList.add('hidden');
        touched += 1;
      });
    }

    return touched;
  }

  function installCleanUiObserver() {
    if (typeof document === 'undefined' || !document.body || global.__biCleanUiGuardInstalled) return;
    global.__biCleanUiGuardInstalled = true;

    // CSS bổ trợ giữ nút/thẻ cân đối khi bỏ icon & mô tả
    if (!document.getElementById('bi-clean-ui-v242-style')) {
      const style = document.createElement('style');
      style.id = 'bi-clean-ui-v242-style';
      style.textContent = `
        .noir-hub-card-minimal > p,
        [data-bi-ui-desc="true"] {
          display: none !important;
        }
      `;
      document.head.appendChild(style);
    }

    cleanUiElementTree(document.body);

    let pendingNodes = new Set();
    let rafTimer = null;
    const flush = () => {
      rafTimer = null;
      const list = Array.from(pendingNodes);
      pendingNodes.clear();
      for (const n of list) {
        if (n && n.isConnected) cleanUiElementTree(n);
      }
    };

    const obs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'childList') {
          m.addedNodes.forEach((n) => {
            if (n && n.nodeType === 1 && !_isProtected(n)) pendingNodes.add(n);
          });
        }
      }
      if (pendingNodes.size > 0 && !rafTimer) {
        rafTimer = setTimeout(flush, 60);
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', installCleanUiObserver, { once: true });
    } else {
      installCleanUiObserver();
    }
  }

  const api = Object.freeze({
    stripDecorativeEmoji,
    cleanUiElementTree,
    installCleanUiObserver,
  });

  NS.cleanUiGuard = api;
  global.BiCleanUiGuard = api;
})(typeof window !== 'undefined' ? window : globalThis);
