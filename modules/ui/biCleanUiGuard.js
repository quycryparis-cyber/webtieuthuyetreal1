/**
 * ============================================================================
 * BI CLEAN UI GUARD v246 — KHỬ BIỂU TƯỢNG TRANG TRÍ 2 TẦNG & BẢO VỆ IME 60FPS
 * (modules/ui/biCleanUiGuard.js)
 * ============================================================================
 * Nâng cấp theo Frozen Architecture v246:
 *  1. Sử dụng `/\p{Extended_Pictographic}/gu` + dọn Variation Selector `\uFE0F`/`\u200D`
 *     (TUYỆT ĐỐI KHÔNG dùng `\p{Emoji}` nên giữ nguyên 100% chữ số `0–9`, `#`, `*`,
 *     dấu `✕`, `×`, `+`, `-`, `←`, `→`, `▾`, `▴`, ký hiệu toán học & chữ Việt/CJK).
 *  2. Quét `TreeWalker(NodeFilter.SHOW_TEXT)` bao phủ toàn bộ `div`, `span`, `p`,
 *     `button`, `h1..h6`, `label`, `summary`, `option`, `badge`, `toast` + theo dõi
 *     cả `characterData: true` để chặn mọi emoji gán động qua JS (`📸`, `🔑`, `✅`, `💻`, `✨`, `💡`).
 *  3. Khóa bảo vệ bộ gõ tiếng Việt/CJK IME (`compositionstart` / `compositionend`) +
 *     gom lô `requestAnimationFrame` với ngân sách `<= 2ms/frame` giữ mượt 60fps.
 *  4. Miễn trừ tuyệt đối các vùng sáng tác & studio kỹ thuật (`#novel-editor`,
 *     `#focus-editor-textarea`, Casio `mod45`, Paint `mod56`, `[data-preserve-glyphs="true"]`,
 *     `[data-ui-density="compact-raw"]`).
 * ============================================================================
 */
(function initBiCleanUiGuard(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  // Extended_Pictographic chỉ bắt hình tượng trang trí (KHÔNG bắt chữ số 0-9, #, *, ✕, ←, →, ▾, ▴, ký hiệu toán học)
  let DECORATIVE_PICTO_RE;
  try {
    DECORATIVE_PICTO_RE = /(?:\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?)*)|[\u{1F1E6}-\u{1F1FF}]{2}/gu;
  } catch (_eRe) {
    DECORATIVE_PICTO_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu;
  }

  const PROTECTED_ANCESTOR_SEL = [
    '#bi-global-tooltip',
    '#bi-mobile-tip-bar',
    '#novel-editor',
    '#focus-editor-textarea',
    '.novel-content',
    '#mod27-chat-messages',
    '#mod27-dual-chat-log',
    '#modal-mod45-calculator',
    '#fx570-calc-root',
    '#mod54-preview-stage',
    '.bi-keep-emoji',
    '[data-bi-keep-emoji="true"]',
    '[data-preserve-glyphs="true"]',
    '[data-ui-density="compact-raw"]',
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

  let _imeComposing = false;

  function stripDecorativeEmoji(text) {
    if (!text || typeof text !== 'string') return text;
    DECORATIVE_PICTO_RE.lastIndex = 0;
    if (!DECORATIVE_PICTO_RE.test(text)) return text;
    DECORATIVE_PICTO_RE.lastIndex = 0;
    let cleaned = text
      .replace(DECORATIVE_PICTO_RE, '')
      .replace(/[\uFE0F\uFE0E\u200D]/g, '')
      .replace(/[ \t]{2,}/g, ' ');
    // Xóa khoảng trắng mồ côi đầu chuỗi do gỡ icon đầu nhãn ("📸 1. Quét" -> "1. Quét")
    if (/^\s+\S/.test(cleaned) && !/^\s/.test(text)) {
      cleaned = cleaned.replace(/^\s+/, '');
    } else if (DECORATIVE_PICTO_RE.test(text.slice(0, 4))) {
      cleaned = cleaned.replace(/^\s+/, '');
    }
    DECORATIVE_PICTO_RE.lastIndex = 0;
    return cleaned;
  }

  function _isProtectedElement(el) {
    if (!el || el.nodeType !== 1 || typeof el.closest !== 'function') return true;
    return Boolean(el.closest(PROTECTED_ANCESTOR_SEL));
  }

  function _cleanSingleTextNode(textNode) {
    if (!textNode || textNode.nodeType !== 3) return false;
    const parent = textNode.parentElement;
    if (!parent || _isProtectedElement(parent)) return false;
    const raw = textNode.nodeValue;
    if (!raw || !raw.trim()) return false;
    const cleaned = stripDecorativeEmoji(raw);
    if (cleaned === raw) return false;

    const trimmed = cleaned.trim();
    if (!trimmed) {
      // Nếu phần tử cha chỉ là 1 span/div đóng vai trò icon trang trí cạnh nhãn chữ -> ẩn gọn phần tử icon
      const tag = parent.tagName;
      const parentHasSiblings = Boolean(parent.parentElement && parent.parentElement.children.length > 1);
      if ((tag === 'SPAN' || tag === 'DIV' || tag === 'I') && parent.children.length === 0 && parentHasSiblings) {
        parent.classList.add('hidden');
        parent.setAttribute('aria-hidden', 'true');
        textNode.nodeValue = '';
        return true;
      }
      // Nếu cả một nút bấm chỉ có đúng 1 emoji duy nhất và không có chữ nào khác -> giữ nguyên để nút không bị mất nhãn bấm!
      const hostBtn = parent.closest('button, a[role="button"], [role="menuitem"]');
      if (hostBtn) {
        const hostStripped = stripDecorativeEmoji(hostBtn.textContent || '').trim();
        if (!hostStripped) return false;
      }
      textNode.nodeValue = '';
      return true;
    }

    textNode.nodeValue = cleaned;
    return true;
  }

  function _hideVerboseGrayDescriptions(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return 0;
    let count = 0;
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
      if (_isProtectedElement(descEl) || descEl.classList.contains('hidden')) return;
      if (descEl.hasAttribute('data-bi-keep-desc')) return;
      if (descEl.id && /(status|count|progress|metric|value|ram|path|name|badge|timer|eta|size|error|warn)/i.test(descEl.id)) return;
      const descText = stripDecorativeEmoji(descEl.textContent || '').trim();
      const hostBtn = descEl.closest('button, label, [role="button"]');
      if (hostBtn && descText && !hostBtn.getAttribute('data-bi-tip-desc') && !hostBtn.getAttribute('data-noir-tooltip-desc')) {
        hostBtn.setAttribute('data-bi-tip-desc', descText);
      }
      descEl.classList.add('hidden');
      count += 1;
    });
    return count;
  }

  function cleanUiElementTree(root) {
    if (!root || typeof document === 'undefined' || _imeComposing) return 0;
    if (root.nodeType === 3) {
      return _cleanSingleTextNode(root) ? 1 : 0;
    }
    if (root.nodeType !== 1 || _isProtectedElement(root)) return 0;

    let touched = 0;
    if (typeof document.createTreeWalker === 'function') {
      const walker = document.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */, null);
      const textNodes = [];
      let cur = walker.nextNode();
      while (cur) {
        textNodes.push(cur);
        cur = walker.nextNode();
      }
      for (let i = 0; i < textNodes.length; i += 1) {
        if (_cleanSingleTextNode(textNodes[i])) touched += 1;
      }
    }
    touched += _hideVerboseGrayDescriptions(root);
    return touched;
  }

  function installCleanUiObserver() {
    if (typeof document === 'undefined' || !document.body || global.__biCleanUiGuardInstalled) return;
    global.__biCleanUiGuardInstalled = true;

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

    document.addEventListener('compositionstart', () => {
      _imeComposing = true;
    }, true);
    document.addEventListener('compositionend', () => {
      _imeComposing = false;
      scheduleFlush();
    }, true);

    cleanUiElementTree(document.body);

    const pendingQueue = [];
    const pendingSet = new Set();
    let rafId = null;

    function enqueueNode(n) {
      if (!n || pendingSet.has(n)) return;
      if (n.nodeType === 1 && _isProtectedElement(n)) return;
      if (n.nodeType === 3 && (!n.parentElement || _isProtectedElement(n.parentElement))) return;
      pendingSet.add(n);
      pendingQueue.push(n);
    }

    function flushTimeSliced() {
      rafId = null;
      if (_imeComposing) return;
      const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
      const BUDGET_MS = 2.2;
      while (pendingQueue.length > 0) {
        const node = pendingQueue.shift();
        pendingSet.delete(node);
        if (node && node.isConnected) {
          cleanUiElementTree(node);
        }
        const elapsed = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) - t0;
        if (elapsed >= BUDGET_MS && pendingQueue.length > 0) {
          scheduleFlush();
          return;
        }
      }
    }

    function scheduleFlush() {
      if (rafId !== null || pendingQueue.length === 0 || _imeComposing) return;
      const sched = typeof global.requestAnimationFrame === 'function'
        ? global.requestAnimationFrame
        : (fn) => setTimeout(fn, 16);
      rafId = sched(flushTimeSliced);
    }

    const obs = new MutationObserver((mutations) => {
      for (let i = 0; i < mutations.length; i += 1) {
        const m = mutations[i];
        if (m.type === 'characterData') {
          enqueueNode(m.target);
        } else if (m.type === 'childList') {
          for (let j = 0; j < m.addedNodes.length; j += 1) {
            const n = m.addedNodes[j];
            if (n && (n.nodeType === 1 || n.nodeType === 3)) enqueueNode(n);
          }
        }
      }
      if (pendingQueue.length > 0) scheduleFlush();
    });

    obs.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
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
