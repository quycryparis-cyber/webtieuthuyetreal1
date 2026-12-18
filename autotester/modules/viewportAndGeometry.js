/**
 * ============================================================================
 * 📐 AUTOTESTER v2.0 MODULE 2: MULTI-VIEWPORT, GEOMETRY & VISUAL REGRESSION
 * (autotester/modules/viewportAndGeometry.js — Spec Part 4 + Mobile/Desktop Audit)
 * ============================================================================
 * - 8 Standard Breakpoints: 320, 375, 414, 768, 1024, 1280, 1440, 1920px.
 * - Modal & Toolbar Close/Action Control Auditor (catches off-screen, clipped,
 *   or missing close/open/download buttons on every Mobile & Desktop screen!).
 * - Sweep-and-Prune AABB Element Collision Detection (O(n log n)).
 * - 5-Point Multi-Axis Hit-Testing (center + 4 corners inset 15%).
 * - Text Clipping, Single-Line Range Wrapping, Broken/Distorted Media & Fonts.
 * - 200% Text Zoom Resilience Audit.
 * - Client-Side Visual Regression Engine (Canvas + YIQ Perceptual Diff + IndexedDB).
 * ============================================================================
 */
(function initAutoTesterViewportGeometry(globalScope) {
  'use strict';

  const AT = (globalScope.__NoirAutoTesterNS = globalScope.__NoirAutoTesterNS || {});

  const VIEWPORT_MATRIX = Object.freeze([
    { id: 'mobile_xs', label: 'Mobile XS (320×568)', width: 320, height: 568, group: 'mobile' },
    { id: 'mobile_std', label: 'Mobile Std (375×812)', width: 375, height: 812, group: 'mobile' },
    { id: 'mobile_lg', label: 'Mobile Plus (414×896)', width: 414, height: 896, group: 'mobile' },
    { id: 'tablet_v', label: 'Tablet Portrait (768×1024)', width: 768, height: 1024, group: 'tablet' },
    { id: 'tablet_h', label: 'Tablet Landscape (1024×768)', width: 1024, height: 768, group: 'tablet' },
    { id: 'desktop_hd', label: 'Desktop HD (1280×800)', width: 1280, height: 800, group: 'desktop' },
    { id: 'desktop_wide', label: 'Desktop Wide (1440×900)', width: 1440, height: 900, group: 'desktop' },
    { id: 'desktop_fhd', label: 'Desktop FHD (1920×1080)', width: 1920, height: 1080, group: 'desktop' },
  ]);

  function selectorOf(el) {
    if (!el || !el.tagName) return 'unknown';
    if (el.getAttribute?.('data-at-id')) return `[data-at-id="${el.getAttribute('data-at-id')}"]`;
    if (el.id) return `#${el.id}`;
    const cls = String(el.className || '').trim().split(/\s+/).filter((c) => c && !/^(hover:|focus:|sm:|md:|lg:)/.test(c)).slice(0, 2).join('.');
    return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}`;
  }

  function rectObj(r) {
    return {
      x: Math.round(r.left),
      y: Math.round(r.top),
      width: Math.round(r.width),
      height: Math.round(r.height),
    };
  }

  function isVisibleEl(el, win) {
    if (!el || !el.isConnected) return false;
    if (el.closest?.('[data-autotester-ui="true"]')) return false;
    if (el.closest?.('.hidden, [hidden], .sr-only')) return false;
    const st = (win || globalScope).getComputedStyle(el);
    if (!st || st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 1 && r.height >= 1;
  }

  // --------------------------------------------------------------------------
  // 1. MULTI-WIDTH EXTENSION FOR AT.viewportSim (Supports all 8 Breakpoints)
  // --------------------------------------------------------------------------
  function applyViewportWidth(width, height, label = '') {
    const sim = AT.viewportSim;
    if (!sim) return { width: window.innerWidth, height: window.innerHeight };
    const w = Math.max(320, Number(width) || 1280);
    const h = Math.max(480, Number(height) || 800);
    const baseMode = w < 768 ? 'mobile' : 'desktop';
    sim.apply(baseMode);
    sim._customWidth = w;
    sim._customHeight = h;
    sim._customLabel = label || `${w}x${h}`;

    // Override width/height getters & dynamic CSS box cleanly for exact breakpoint
    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, get: () => w });
      Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => h });
    } catch (_e) {}

    let stEl = document.getElementById('at-sim-viewport-style');
    if (!stEl) {
      stEl = document.createElement('style');
      stEl.id = 'at-sim-viewport-style';
      stEl.setAttribute('data-autotester-ui', 'true');
      document.head.appendChild(stEl);
    }
    const borderColor = w < 768 ? '#10b981' : w < 1200 ? '#f59e0b' : '#38bdf8';
    stEl.textContent = `
      html[data-at-sim-viewport] {
        width: ${w}px !important; max-width: ${w}px !important; min-width: ${w}px !important;
        margin: 0 auto !important; outline: 3px solid ${borderColor} !important; overflow-x: clip !important;
      }
      html[data-at-sim-viewport] body {
        width: ${w}px !important; max-width: ${w}px !important; min-width: ${w}px !important;
        position: relative !important; contain: layout !important;
      }
      html[data-at-sim-viewport] .fixed:not([data-autotester-ui="true"]):not([data-autotester-ui="true"] *),
      html[data-at-sim-viewport] [role="dialog"]:not([data-autotester-ui="true"]) {
        width: ${w}px !important;
        max-width: ${w}px !important;
        left: 0 !important;
        right: 0 !important;
        margin-left: auto !important;
        margin-right: auto !important;
      }
      html[data-at-sim-viewport] [role="dialog"].fixed:not([data-autotester-ui="true"]),
      html[data-at-sim-viewport] [aria-modal="true"].fixed:not([data-autotester-ui="true"]) {
        height: ${h}px !important;
        max-height: ${h}px !important;
      }
      html[data-at-sim-viewport] [role="dialog"].fixed:not([data-autotester-ui="true"]) > div,
      html[data-at-sim-viewport] [aria-modal="true"].fixed:not([data-autotester-ui="true"]) > div {
        max-height: ${Math.max(420, h - 16)}px !important;
      }
      html[data-at-sim-viewport] #modal-mod52-dangscammer-studio > div,
      html[data-at-sim-viewport] #modal-mod46-danglovepdf-studio > div,
      html[data-at-sim-viewport] #modal-mod54-dangluoicheptay > div {
        height: ${h}px !important;
        max-height: ${h}px !important;
      }
    `;
    document.documentElement.setAttribute('data-at-sim-viewport', String(w));
    try { sim._syncCssMediaRules?.(w); } catch (_e) {}
    try { window.dispatchEvent(new Event('resize')); } catch (_e) {}
    return { width: w, height: h, mode: baseMode, label: sim._customLabel };
  }

  function restoreViewportWidth() {
    document.documentElement.removeAttribute('data-at-sim-viewport');
    document.getElementById('at-sim-viewport-style')?.remove();
    if (AT.viewportSim) {
      AT.viewportSim._customWidth = null;
      AT.viewportSim._customHeight = null;
      AT.viewportSim._customLabel = '';
      AT.viewportSim.restore();
    }
  }

  // --------------------------------------------------------------------------
  // 2. 5-POINT MULTI-AXIS HIT-TESTING (Spec §4.3)
  // --------------------------------------------------------------------------
  function multiPointHitTest(el, doc = document) {
    if (!el || !el.isConnected) return { ok: false, occludedPoints: 5, blocker: 'detached' };
    const win = doc.defaultView || globalScope;
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return { ok: true, skipped: true, occludedPoints: 0, blocker: '' };

    const vw = AT.viewportSim?._customWidth || AT.viewportSim?.getWidth?.() || win.innerWidth || 1024;
    const vh = AT.viewportSim?._customHeight || AT.viewportSim?.getHeight?.() || win.innerHeight || 768;

    const ix = Math.max(1, rect.width * 0.15);
    const iy = Math.max(1, rect.height * 0.15);
    const pts = [
      [rect.left + rect.width / 2, rect.top + rect.height / 2],
      [rect.left + ix, rect.top + iy],
      [rect.right - ix, rect.top + iy],
      [rect.left + ix, rect.bottom - iy],
      [rect.right - ix, rect.bottom - iy],
    ];

    const restore = AT.hideAutotesterUiTemp ? AT.hideAutotesterUiTemp(doc) : () => {};
    let occluded = 0;
    let firstBlocker = '';
    let tested = 0;

    try {
      for (const [x, y] of pts) {
        if (x < 1 || y < 1 || x > vw - 1 || y > vh - 1) continue;
        tested += 1;
        const stack = typeof doc.elementsFromPoint === 'function'
          ? doc.elementsFromPoint(x, y)
          : (doc.elementFromPoint ? [doc.elementFromPoint(x, y)].filter(Boolean) : []);
        const top = stack.find((node) => node && !node.closest?.('[data-autotester-ui="true"]'));
        if (top && top !== el && !el.contains(top) && !top.contains(el)) {
          occluded += 1;
          if (!firstBlocker) firstBlocker = selectorOf(top);
        }
      }
    } finally {
      restore();
    }

    return {
      ok: occluded === 0 || (tested > 0 && occluded < tested && occluded <= 1),
      fullyOccluded: tested > 0 && occluded === tested,
      partiallyOccluded: occluded > 1 && occluded < tested,
      occludedPoints: occluded,
      testedPoints: tested,
      blocker: firstBlocker,
    };
  }

  // --------------------------------------------------------------------------
  // 3. MODAL & TOOLBAR MISSING / CLIPPED CLOSE-OPEN BUTTON AUDITOR
  //    (Directly prevents regressions like mobile clipped "✕ Đóng" / "⬇️ Tải PDF")
  // --------------------------------------------------------------------------
  function auditModalAndToolbarControls(doc = document, vwOverride = null, vhOverride = null, label = '') {
    const win = doc.defaultView || globalScope;
    const vw = vwOverride || AT.viewportSim?._customWidth || AT.viewportSim?.getWidth?.() || win.innerWidth || 1024;
    const vh = vhOverride || AT.viewportSim?._customHeight || AT.viewportSim?.getHeight?.() || win.innerHeight || 768;
    const rootLeft = doc.body?.getBoundingClientRect?.().left || 0;
    const issues = [];

    // A. Inspect every visible top-level modal/dialog/overlay (excluding full-screen onboarding gate & nested sub-bars)
    const modalSelector = '[role="dialog"], [aria-modal="true"], [id^="modal-"], [id$="-modal"], [id*="preview-modal"]';
    const modals = Array.from(doc.querySelectorAll(modalSelector)).filter((m) => {
      if (m.id === 'app-entry-connection-gate') return false;
      if (m.parentElement?.closest?.(modalSelector)) return false;
      if (!isVisibleEl(m, win)) return false;
      const r = m.getBoundingClientRect();
      return r.width >= 180 && r.height >= 120;
    });

    const closeNameRe = /(đóng|close|thoát|exit|hủy|cancel|✕|×|✖)/i;
    for (const modal of modals) {
      const mSel = selectorOf(modal);
      const buttons = Array.from(modal.querySelectorAll('button, a[href], [role="button"]')).filter((b) => isVisibleEl(b, win));
      const closeBtns = buttons.filter((b) => {
        const txt = `${b.textContent || ''} ${b.getAttribute('aria-label') || ''} ${b.id || ''} ${b.getAttribute('data-at-expect') || ''}`;
        return closeNameRe.test(txt) || /close|dismiss/i.test(b.id || '');
      });

      if (closeBtns.length === 0) {
        issues.push({
          code: 'ERR_MODAL_CONTROL_MISSING',
          severity: 'P0',
          pillar: 'visual',
          selector: mSel,
          rect: rectObj(modal.getBoundingClientRect()),
          techDetail: `${label || `${vw}x${vh}`}: Hộp thoại ${mSel} đang mở nhưng không có nút Đóng (✕) hiển thị trong vùng nhìn.`,
        });
      }

      // Check every action/close button inside modal header/controls is strictly unclipped inside [0, vw]
      const findHorizontalScrollRail = (el) => {
        let cur = el.parentElement;
        while (cur && cur !== modal && cur !== doc.body) {
          const st = win.getComputedStyle(cur);
          if (/(auto|scroll)/.test(st?.overflowX || '') || cur.classList?.contains('noir-m-auto-rail') || cur.classList?.contains('noir-m-scroll-x') || cur.classList?.contains('overflow-x-auto')) {
            return cur;
          }
          cur = cur.parentElement;
        }
        return null;
      };

      for (const btn of buttons) {
        const txt = `${btn.textContent || ''} ${btn.getAttribute('aria-label') || ''} ${btn.id || ''} ${btn.getAttribute('data-at-expect') || ''}`;
        const isCloseBtn = closeNameRe.test(txt) || /close|dismiss/i.test(btn.id || '');
        const scrollRail = !isCloseBtn ? findHorizontalScrollRail(btn) : null;

        const targetEl = scrollRail || btn;
        const tr = targetEl.getBoundingClientRect();
        const relLeft = tr.left - rootLeft;
        const relRight = tr.right - rootLeft;
        const clippedByViewport = relRight > vw + 2 || relLeft < -2;

        // Check clipping by any ancestor with overflow-x: hidden/clip outside the scroll rail itself
        let clippedByAncestor = '';
        let p = targetEl.parentElement;
        while (p && p !== modal.parentElement && p !== doc.body) {
          const pst = win.getComputedStyle(p);
          if (/(hidden|clip)/.test(pst.overflowX)) {
            const pr = p.getBoundingClientRect();
            if (tr.right > pr.right + 2 || tr.left < pr.left - 2) {
              clippedByAncestor = selectorOf(p);
              break;
            }
          }
          p = p.parentElement;
        }

        const br = btn.getBoundingClientRect();
        const plainTxt = (btn.textContent || '').trim();
        const verticalSquish = Boolean(scrollRail && plainTxt.length >= 5 && br.height > 78 && br.width < 48);
        const squishedInRail = Boolean(scrollRail && (br.height < 22 || br.width < 22 || verticalSquish));
        if (clippedByViewport || clippedByAncestor || squishedInRail) {
          issues.push({
            code: 'ERR_MODAL_CONTROL_CLIPPED',
            severity: 'P0',
            pillar: 'visual',
            selector: selectorOf(btn),
            rect: rectObj(br),
            techDetail: `${label || `${vw}x${vh}`}: Nút "${(btn.textContent || btn.id || '').trim().slice(0, 32)}" (${selectorOf(btn)}) trong ${mSel} ${verticalSquish ? `bị bóp xếp chữ dọc (${Math.round(br.width)}x${Math.round(br.height)}px)` : `bị cắt/vượt mép màn hình (right=${Math.round(br.right - rootLeft)}px / vw=${vw}px${clippedByAncestor ? `, bị cắt bởi ${clippedByAncestor}` : ''})`}.`,
          });
        }
      }

      // Check modal inner shell is not scroll-trapped (overflow-y: hidden clipping children without an inner overflow-y-auto body)
      const innerShell = modal.firstElementChild;
      if (innerShell && innerShell.tagName === 'DIV') {
        const ish = win.getComputedStyle(innerShell);
        const isClippedVert = /(hidden|clip)/.test(ish.overflowY || '') && innerShell.scrollHeight > innerShell.clientHeight + 24;
        const hasScrollableDesc = Array.from(innerShell.querySelectorAll('*')).some((el) => {
          const st = win.getComputedStyle(el);
          return /(auto|scroll)/.test(st.overflowY || '') && el.clientHeight > 60;
        });
        if (isClippedVert && !hasScrollableDesc) {
          issues.push({
            code: 'ERR_MODAL_CONTROL_CLIPPED',
            severity: 'P0',
            pillar: 'visual',
            selector: mSel,
            rect: rectObj(innerShell.getBoundingClientRect()),
            techDetail: `${label || `${vw}x${vh}`}: Hộp thoại ${mSel} bị khóa cuộn dọc (overflow-y:hidden cắt nội dung ${innerShell.scrollHeight}px > ${innerShell.clientHeight}px mà không có thân cuộn overflow-y-auto).`,
          });
        }
      }
    }

    // B. Check primary page header/nav toggle & open/close buttons across viewport width
    const navButtons = Array.from(doc.querySelectorAll('header button, nav button, [data-s14-tab]')).filter((b) => isVisibleEl(b, win));
    for (const btn of navButtons) {
      const inScroll = btn.closest('.overflow-x-auto, [style*="overflow-x: auto"], [style*="overflow-x:auto"]');
      if (inScroll) continue;
      const br = btn.getBoundingClientRect();
      const relLeft = br.left - rootLeft;
      const relRight = br.right - rootLeft;
      if (relRight > vw + 3 || relLeft < -3) {
        issues.push({
          code: 'ERR_MODAL_CONTROL_CLIPPED',
          severity: 'P0',
          pillar: 'visual',
          selector: selectorOf(btn),
          rect: rectObj(br),
          techDetail: `${label || `${vw}x${vh}`}: Nút điều hướng "${(btn.textContent || btn.id || '').trim().slice(0, 28)}" (${selectorOf(btn)}) bị đẩy vượt khung hình (right=${Math.round(relRight)}px > ${vw}px).`,
        });
      }
    }

    return issues;
  }

  // --------------------------------------------------------------------------
  // 4. SWEEP-AND-PRUNE AABB ELEMENT COLLISION DETECTION (Spec §4.2)
  // --------------------------------------------------------------------------
  function sweepAndPruneCollisions(doc = document, vwOverride = null, vhOverride = null) {
    const win = doc.defaultView || globalScope;
    const vw = vwOverride || AT.viewportSim?._customWidth || AT.viewportSim?.getWidth?.() || win.innerWidth || 1024;
    const vh = vhOverride || AT.viewportSim?._customHeight || AT.viewportSim?.getHeight?.() || win.innerHeight || 768;

    // If an active fullscreen modal is open, only check elements inside the topmost modal to prevent false collisions with dimmed background
    const openModals = Array.from(doc.querySelectorAll('[role="dialog"], [aria-modal="true"]')).filter((m) => isVisibleEl(m, win));
    const scopeRoot = openModals.length ? openModals[openModals.length - 1] : doc;

    const raw = Array.from(scopeRoot.querySelectorAll('button, a[href], input:not([type="hidden"]), select, [role="button"], [role="tab"]'));
    const boxes = [];
    for (let i = 0; i < Math.min(raw.length, 320); i++) {
      const el = raw[i];
      if (!isVisibleEl(el, win)) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
      if (r.width < 8 || r.height < 8) continue;
      boxes.push({ el, top: r.top, bottom: r.bottom, left: r.left, right: r.right, area: r.width * r.height, rect: r });
    }

    // Sort by top edge for O(n log n) Sweep-and-Prune
    boxes.sort((a, b) => a.top - b.top);
    const active = [];
    const collisions = [];

    for (const cur of boxes) {
      // Prune ended Y intervals
      for (let i = active.length - 1; i >= 0; i--) {
        if (active[i].bottom <= cur.top + 1) active.splice(i, 1);
      }
      for (const other of active) {
        if (cur.el.contains(other.el) || other.el.contains(cur.el)) continue;
        // Skip intentionally overlapping elements inside different fixed z-index layers unless both are fixed docks
        const ix = Math.min(cur.right, other.right) - Math.max(cur.left, other.left);
        const iy = Math.min(cur.bottom, other.bottom) - Math.max(cur.top, other.top);
        if (ix > 4 && iy > 4) {
          const interArea = ix * iy;
          const minArea = Math.min(cur.area, other.area);
          if (interArea >= 48 && interArea / Math.max(1, minArea) >= 0.18) {
            collisions.push({
              code: 'ERR_ELEMENT_COLLISION',
              severity: 'P1',
              pillar: 'visual',
              selector: `${selectorOf(other.el)}, ${selectorOf(cur.el)}`,
              rect: rectObj(cur.rect),
              overlapPx: `${Math.round(ix)}x${Math.round(iy)}px`,
              techDetail: `Va chạm AABB: ${selectorOf(other.el)} đè lên ${selectorOf(cur.el)} (${Math.round(ix)}×${Math.round(iy)}px).`,
            });
            if (collisions.length >= 12) return collisions;
          }
        }
      }
      active.push(cur);
    }
    return collisions;
  }

  // --------------------------------------------------------------------------
  // 5. TEXT CLIPPING, SINGLE-LINE RANGE WRAPPING & MEDIA/FONT AUDIT (Spec §4.3)
  // --------------------------------------------------------------------------
  function auditTextClippingAndMedia(doc = document) {
    const win = doc.defaultView || globalScope;
    const clippingIssues = [];
    const mediaIssues = [];
    const fontIssues = [];

    // Text clipping on overflow:hidden buttons/badges without tooltip/truncate title
    const candidates = doc.querySelectorAll('button, [role="button"], [role="tab"], h1, h2, h3');
    for (let i = 0; i < Math.min(candidates.length, 260); i++) {
      const el = candidates[i];
      if (!isVisibleEl(el, win)) continue;
      const st = win.getComputedStyle(el);
      if ((st.overflowX === 'hidden' || st.overflowX === 'clip') && el.clientWidth > 12 && el.scrollWidth > el.clientWidth + 6) {
        const hasTooltip = Boolean(el.getAttribute('title') || el.getAttribute('aria-label') || st.textOverflow === 'ellipsis');
        if (!hasTooltip) {
          clippingIssues.push({
            code: 'WARN_TEXT_CLIPPED',
            severity: 'P2',
            pillar: 'visual',
            selector: selectorOf(el),
            rect: rectObj(el.getBoundingClientRect()),
            techDetail: `Cắt chữ không có ellipsis/tooltip tại ${selectorOf(el)} (scrollWidth=${el.scrollWidth}px > clientWidth=${el.clientWidth}px).`,
          });
        }
      }

      // Single-line Range wrapping check on compact toolbar buttons
      if (el.tagName === 'BUTTON' && el.closest('header, nav') && st.whiteSpace !== 'nowrap' && el.firstChild?.nodeType === 3) {
        try {
          const txt = (el.textContent || '').trim();
          if (txt.length >= 2 && txt.length <= 24) {
            const range = doc.createRange();
            range.selectNodeContents(el);
            const rects = Array.from(range.getClientRects()).filter((r) => r.width > 2 && r.height > 2);
            const distinctLines = new Set(rects.map((r) => Math.round(r.top / 6)));
            if (distinctLines.size >= 3) {
              clippingIssues.push({
                code: 'WARN_TOOLBAR_LINE_WRAP',
                severity: 'P2',
                pillar: 'visual',
                selector: selectorOf(el),
                rect: rectObj(el.getBoundingClientRect()),
                techDetail: `Nút thanh công cụ "${txt}" gãy thành ${distinctLines.size} dòng gây méo thanh điều hướng.`,
              });
            }
          }
        } catch (_eRng) {}
      }
      if (clippingIssues.length >= 10) break;
    }

    // Broken & distorted images
    const imgs = doc.querySelectorAll('img');
    for (let i = 0; i < imgs.length; i++) {
      const im = imgs[i];
      if (!isVisibleEl(im, win)) continue;
      if (im.complete && im.naturalWidth === 0 && im.getAttribute('src')) {
        mediaIssues.push({
          code: 'ERR_BROKEN_IMAGE',
          severity: 'P1',
          pillar: 'visual',
          selector: selectorOf(im),
          rect: rectObj(im.getBoundingClientRect()),
          techDetail: `Ảnh hỏng (naturalWidth=0): ${String(im.getAttribute('src') || '').slice(0, 90)}`,
        });
      } else if (im.naturalWidth > 0 && im.naturalHeight > 0) {
        const st = win.getComputedStyle(im);
        if (!/cover|contain|scale-down/i.test(st.objectFit || '')) {
          const r = im.getBoundingClientRect();
          if (r.width >= 24 && r.height >= 24) {
            const natRatio = im.naturalWidth / im.naturalHeight;
            const renRatio = r.width / r.height;
            const distortion = Math.abs(natRatio - renRatio) / Math.max(0.01, natRatio);
            if (distortion > 0.18) {
              mediaIssues.push({
                code: 'WARN_DISTORTED_IMAGE',
                severity: 'P2',
                pillar: 'visual',
                selector: selectorOf(im),
                rect: rectObj(r),
                techDetail: `Ảnh biến dạng tỷ lệ ${Math.round(distortion * 100)}% (gốc ${im.naturalWidth}x${im.naturalHeight} vs vẽ ${Math.round(r.width)}x${Math.round(r.height)}).`,
              });
            }
          }
        }
      }
    }

    // Empty visible SVGs
    const svgs = doc.querySelectorAll('svg');
    let emptySvgCount = 0;
    for (let i = 0; i < svgs.length; i++) {
      const s = svgs[i];
      if (s.closest?.('[data-autotester-ui="true"]') || s.closest?.('.hidden')) continue;
      const st = win.getComputedStyle(s);
      if (st.display === 'none' || st.visibility === 'hidden') continue;
      const r = s.getBoundingClientRect();
      if (r.width === 0 && r.height === 0 && s.children.length === 0) emptySvgCount += 1;
    }
    if (emptySvgCount > 0) {
      mediaIssues.push({
        code: 'WARN_EMPTY_SVG',
        severity: 'P2',
        pillar: 'visual',
        selector: 'svg',
        techDetail: `Phát hiện ${emptySvgCount} phần tử SVG rỗng kích thước 0×0.`,
      });
    }

    // document.fonts status
    try {
      if (doc.fonts && typeof doc.fonts.forEach === 'function') {
        doc.fonts.forEach((f) => {
          if (f.status === 'error') {
            fontIssues.push({
              code: 'ERR_FONT_LOAD_FAILED',
              severity: 'P1',
              pillar: 'visual',
              selector: 'head',
              techDetail: `Phông chữ "${f.family}" (${f.weight}) không tải được (status=error).`,
            });
          }
        });
      }
    } catch (_eF) {}

    return { clippingIssues, mediaIssues, fontIssues };
  }

  // --------------------------------------------------------------------------
  // 6. 200% TEXT ZOOM RESILIENCE AUDIT (Spec §4.1)
  // --------------------------------------------------------------------------
  async function auditTextZoom200(doc = document) {
    const st = doc.createElement('style');
    st.id = 'at-zoom-200-probe-style';
    st.setAttribute('data-autotester-ui', 'true');
    st.textContent = 'html { font-size: 200% !important; }';
    doc.head.appendChild(st);
    await new Promise((r) => setTimeout(r, 45));
    try {
      const vw = AT.viewportSim?._customWidth || AT.viewportSim?.getWidth?.() || (doc.defaultView?.innerWidth || 1280);
      const docOverflow = (doc.documentElement?.scrollWidth || vw) - vw;
      const clippedModals = auditModalAndToolbarControls(doc, vw, doc.defaultView?.innerHeight || 800, `Zoom 200% (${vw}px)`);
      return {
        ok: docOverflow <= 24 && clippedModals.length === 0,
        overflowPx: Math.max(0, Math.round(docOverflow)),
        clippedCount: clippedModals.length,
        sample: clippedModals[0]?.techDetail || '',
      };
    } finally {
      st.remove();
      await new Promise((r) => setTimeout(r, 20));
    }
  }

  // --------------------------------------------------------------------------
  // 6B. SCROLL-X RAIL BLOAT, TOUCH TARGET & FONT POLICY AUDITOR (AutoTester v2.2)
  // --------------------------------------------------------------------------
  function auditScrollRailsAndFontHygiene(doc = document, vwOverride = null, label = '') {
    const win = doc.defaultView || globalScope;
    const vw = vwOverride || AT.viewportSim?._customWidth || AT.viewportSim?.getWidth?.() || win.innerWidth || 1280;
    const issues = [];

    // 1. Kiểm tra thanh .noir-m-scroll-x / .noir-m-auto-rail không làm phình khung cha vượt viewport
    const rails = Array.from(doc.querySelectorAll('.noir-m-scroll-x, .noir-m-auto-rail'));
    for (const rail of rails) {
      if (!isVisibleEl(rail, win)) continue;
      const rRect = rail.getBoundingClientRect();
      const parent = rail.parentElement;
      const pRect = parent ? parent.getBoundingClientRect() : null;
      if (rRect.width > vw + 4 || (pRect && pRect.width > vw + 4)) {
        issues.push({
          code: 'ERR_MOBILE_OVERFLOW',
          severity: 'P1',
          pillar: 'visual',
          selector: selectorOf(rail),
          rect: rectObj(rRect),
          techDetail: `${label || `${vw}px`}: Thanh cuộn ngang ${selectorOf(rail)} làm phình khung cha (${Math.round(Math.max(rRect.width, pRect?.width || 0))}px > ${vw}px).`,
        });
        if (issues.length >= 4) break;
      }
    }

    // 2. Kiểm tra quy chuẩn Font bất biến: cấm Segoe UI & giữ font-weight <= 700 trên bề mặt OSS mới
    try {
      const bodyFont = String(win.getComputedStyle(doc.body)?.fontFamily || '');
      if (/^\s*['"]?Segoe UI/i.test(bodyFont)) {
        issues.push({
          code: 'ERR_FONT_POLICY_VIOLATION',
          severity: 'P1',
          pillar: 'visual',
          selector: 'body',
          techDetail: `${label || `${vw}px`}: Font chính đang dùng Segoe UI (${bodyFont.slice(0, 60)}) — vi phạm quy chuẩn Be Vietnam Pro.`,
        });
      }
      const ossNodes = doc.querySelectorAll(
        '#mod21-oss-waveform-card, #mod22-oss-bg-optimizer-card, #mod42-oss-weather-charts-host, #mod49-oss-pro-charts-studio, #mod49-oss-clean-news-widget, #modal-noir-oss-prompt, #noir-oss-corner-popup'
      );
      for (const box of ossNodes) {
        if (!isVisibleEl(box, win)) continue;
        const sampleEls = box.querySelectorAll('h2, h3, h4, button, span');
        for (let i = 0; i < Math.min(sampleEls.length, 30); i++) {
          const el = sampleEls[i];
          if (!isVisibleEl(el, win)) continue;
          const st = win.getComputedStyle(el);
          if (/^\s*['"]?Segoe UI/i.test(st.fontFamily || '')) {
            issues.push({
              code: 'ERR_FONT_POLICY_VIOLATION',
              severity: 'P1',
              pillar: 'visual',
              selector: selectorOf(el),
              techDetail: `${label || `${vw}px`}: Phần tử ${selectorOf(el)} dùng font cấm Segoe UI.`,
            });
            break;
          }
          const fw = Number(st.fontWeight);
          if (Number.isFinite(fw) && fw > 700) {
            issues.push({
              code: 'ERR_FONT_POLICY_VIOLATION',
              severity: 'P2',
              pillar: 'visual',
              selector: selectorOf(el),
              techDetail: `${label || `${vw}px`}: Phần tử OSS ${selectorOf(el)} có font-weight=${fw} (> 700).`,
            });
            break;
          }
        }
      }
    } catch (_eFont) {}

    // 3. Quét chống tái phát nhãn kỹ thuật / badge OSS thừa trên mặt tiền (AutoTester v3.0 · Nguyên tắc 4)
    const jargonIssues = auditCleanFrontUiJargon(doc, label || `${vw}px`);
    if (jargonIssues.length) issues.push(...jargonIssues);

    return issues;
  }

  // --------------------------------------------------------------------------
  // 6C. AUTOTESTER v3.0 NEW GEOMETRY & UI DETECTORS (7-DETECTOR SUITE PART 1)
  //   1) ERR_SQUISHED_VERTICAL_TEXT (P0)
  //   2) ERR_MODAL_UNSCROLLABLE_CLIPPED (P0)
  //   3) ERR_CROWDED_TOOLBAR (P1)
  //   4) ERR_DIAGRAM_SVG_CLIPPED (P1)
  //   6) ERR_JARGON_OR_STATUS_CLUTTER_EXPOSED (P1)
  // --------------------------------------------------------------------------
  AT.v3ReportData = AT.v3ReportData || {
    viewportMatrix: [],
    layoutDefects: [],
    i18nPopupSweep: [],
    securityAndOss: {
      ossEngines: { axe: 'pending', pixelmatch: 'pending', fastCheck: 'pending' },
      catalogTotal: 0,
      catalogValid: 0,
      badUrls: [],
      corruptedStateOk: true,
      jargonCount: 0,
      axeViolations: 0,
      securityFindings: 0,
    },
  };

  function countTextLinesInElement(el, doc, lineHeightPx) {
    const rects = [];
    try {
      const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const val = String(node.nodeValue || '').trim();
        if (val.length > 0) {
          const range = doc.createRange();
          range.selectNodeContents(node);
          const list = range.getClientRects();
          for (let i = 0; i < list.length; i++) {
            const r = list[i];
            if (r.width >= 1 && r.height >= 4) rects.push(r);
          }
        }
        node = walker.nextNode();
      }
    } catch (_eRng) {}
    if (!rects.length) return 0;
    const tol = Math.max(5, (lineHeightPx || 16) * 0.48);
    const tops = rects.map((r) => r.top).sort((a, b) => a - b);
    let lines = 1;
    let curTop = tops[0];
    for (let i = 1; i < tops.length; i++) {
      if (tops[i] - curTop > tol) {
        lines += 1;
        curTop = tops[i];
      }
    }
    return lines;
  }

  // Detector 1: ERR_SQUISHED_VERTICAL_TEXT — Bắt sống chữ ngắn xếp dọc từng ký tự trên Mobile (320/375/414px)
  function auditSquishedVerticalText(doc = document, vwOverride = null, label = '') {
    const win = doc.defaultView || globalScope;
    const vw = vwOverride || AT.viewportSim?._customWidth || AT.viewportSim?.getWidth?.() || win.innerWidth || 1024;
    if (vw > 430) return [];
    const issues = [];
    const seen = new Set();

    const openModals = Array.from(doc.querySelectorAll('[role="dialog"], [aria-modal="true"]')).filter((m) => isVisibleEl(m, win));
    const scope = openModals.length ? openModals[openModals.length - 1] : doc;
    const nodes = scope.querySelectorAll('button, [role="button"], [role="tab"], a[href], [data-s14-tab]');

    for (let i = 0; i < Math.min(nodes.length, 320); i++) {
      const el = nodes[i];
      if (!isVisibleEl(el, win)) continue;
      if (el.closest?.('#modal-fx570-calc, [id*="fx570"], [data-at-ignore-squish="true"]')) continue;
      // Bỏ qua card chọn tính năng lớn có chứa nhiều đoạn mô tả (<p>, <ul>)
      if (el.querySelector('p, ul, ol, h2, h3')) continue;

      const txt = String(el.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt.length < 2 || txt.length > 24) continue;
      const alnumLen = txt.replace(/[^\p{L}\p{N}]/gu, '').length;
      if (alnumLen < 2) continue; // Bỏ qua nút chỉ có biểu tượng 1 ký tự

      const br = el.getBoundingClientRect();
      if (br.width < 4 || br.height < 12) continue;

      const st = win.getComputedStyle(el);
      const fontSize = parseFloat(st.fontSize) || 12;
      const parsedLh = parseFloat(st.lineHeight);
      const lineHeight = Number.isFinite(parsedLh) && parsedLh > 0 ? parsedLh : fontSize * 1.35;
      const lineCount = countTextLinesInElement(el, doc, lineHeight);

      // Điều kiện P0:
      // (a) Nhãn ngắn <= 24 ký tự nhưng bị bóp gãy thành >= 3 dòng dọc (width < 115px)
      // (b) Hoặc width < 58px VÀ height > 2.6 * lineHeight (với >= 4 ký tự chữ/số — điển hình Flash/Tắt, Tự/lọc/HD, Thành/Word)
      const is3PlusLines = lineCount >= 3 && br.width < 115;
      const isNarrowTall = br.width < 58 && br.height > lineHeight * 2.6 && alnumLen >= 4 && lineCount >= 2;

      if (is3PlusLines || isNarrowTall) {
        const sel = selectorOf(el);
        const key = `${sel}::${txt}`;
        if (seen.has(key)) continue;
        seen.add(key);
        issues.push({
          code: 'ERR_SQUISHED_VERTICAL_TEXT',
          severity: 'P0',
          pillar: 'visual',
          selector: sel,
          rect: rectObj(br),
          viewport: label || `${vw}px`,
          techDetail: `${label || `${vw}px`}: Nút/tab "${txt}" (${sel}) bị bóp xếp chữ dọc (${lineCount} dòng, ${Math.round(br.width)}×${Math.round(br.height)}px, lineHeight=${Math.round(lineHeight)}px).`,
        });
        if (issues.length >= 8) break;
      }
    }
    return issues;
  }

  // Detector 2: ERR_MODAL_UNSCROLLABLE_CLIPPED — Hộp thoại bị cắt mất nút/thẻ phía dưới nhưng không có tổ tiên cuộn dọc
  function auditModalUnscrollableClipped(doc = document, vwOverride = null, vhOverride = null, label = '') {
    const win = doc.defaultView || globalScope;
    const vw = vwOverride || AT.viewportSim?._customWidth || AT.viewportSim?.getWidth?.() || win.innerWidth || 1024;
    const vh = vhOverride || AT.viewportSim?._customHeight || AT.viewportSim?.getHeight?.() || win.innerHeight || 768;
    const issues = [];

    const modalSelector = '[role="dialog"], [aria-modal="true"], [id^="modal-"], [id$="-modal"], [id*="preview-modal"]';
    const modals = Array.from(doc.querySelectorAll(modalSelector)).filter((m) => {
      if (m.id === 'app-entry-connection-gate') return false;
      if (m.parentElement?.closest?.(modalSelector)) return false;
      if (!isVisibleEl(m, win)) return false;
      const r = m.getBoundingClientRect();
      return r.width >= 180 && r.height >= 120;
    });

    const hasWorkingVerticalScroll = (el, modalRoot) => {
      let cur = el.parentElement;
      while (cur && cur !== doc.body && cur !== doc.documentElement) {
        const st = win.getComputedStyle(cur);
        if (/(auto|scroll)/.test(st?.overflowY || '')) {
          const cr = cur.getBoundingClientRect();
          // Khung cuộn thật sự cuộn được nếu nó cao >= 60px, có nội dung tràn và đáy khung không bị cắt vượt màn hình quá nhiều
          if (cur.clientHeight >= 60 && cur.scrollHeight > cur.clientHeight + 2 && cr.top < vh - 20) {
            return true;
          }
        }
        if (cur === modalRoot) break;
        cur = cur.parentElement;
      }
      const mst = win.getComputedStyle(modalRoot);
      if (/(auto|scroll)/.test(mst?.overflowY || '') && modalRoot.scrollHeight > modalRoot.clientHeight + 2) {
        return true;
      }
      return false;
    };

    for (const modal of modals) {
      const mSel = selectorOf(modal);
      const mr = modal.getBoundingClientRect();
      const visibleBottom = Math.min(vh, mr.bottom);

      // Kiểm tra từng nút / thẻ tương tác con bị đẩy khuất dưới đáy modal/màn hình mà không có tổ tiên cuộn dọc
      const children = Array.from(modal.querySelectorAll('button, a[href], [role="button"], input:not([type="hidden"]), [data-tool-id], [data-action]'))
        .filter((c) => isVisibleEl(c, win));
      let foundClippedChild = false;
      for (const child of children) {
        const cr = child.getBoundingClientRect();
        if (cr.width < 12 || cr.height < 12) continue;
        if (cr.bottom > visibleBottom + 6 || cr.top >= visibleBottom - 2) {
          if (!hasWorkingVerticalScroll(child, modal)) {
            foundClippedChild = true;
            const cSel = selectorOf(child);
            const cLabel = String(child.textContent || child.id || '').replace(/\s+/g, ' ').trim().slice(0, 42);
            issues.push({
              code: 'ERR_MODAL_UNSCROLLABLE_CLIPPED',
              severity: 'P0',
              pillar: 'visual',
              selector: cSel,
              rect: rectObj(cr),
              viewport: label || `${vw}×${vh}`,
              techDetail: `${label || `${vw}×${vh}`}: Phần tử "${cLabel}" (${cSel}) trong ${mSel} bị khuất dưới đáy (bottom=${Math.round(cr.bottom)}px > visibleBottom=${Math.round(visibleBottom)}px) nhưng không có tổ tiên cuộn dọc (overflow-y:auto|scroll).`,
            });
            break;
          }
        }
      }

      // Kiểm tra trực tiếp vỏ trong modal bị cắt dọc không cuộn được
      if (!foundClippedChild && modal.firstElementChild && modal.firstElementChild.tagName === 'DIV') {
        const inner = modal.firstElementChild;
        const ist = win.getComputedStyle(inner);
        const ir = inner.getBoundingClientRect();
        const innerOverflowHidden = /(hidden|clip)/.test(ist.overflowY || '');
        const innerExceeds = inner.scrollHeight > inner.clientHeight + 16 || ir.bottom > vh + 8;
        if (innerExceeds && (innerOverflowHidden || ir.bottom > vh + 8)) {
          const modalScrolls = /(auto|scroll)/.test(win.getComputedStyle(modal).overflowY || '');
          const innerScrolls = /(auto|scroll)/.test(ist.overflowY || '');
          const hasScrollableBody = Array.from(inner.querySelectorAll('*')).some((el) => {
            const st = win.getComputedStyle(el);
            return /(auto|scroll)/.test(st.overflowY || '') && el.clientHeight >= 60 && el.scrollHeight > el.clientHeight + 2;
          });
          if (!modalScrolls && !innerScrolls && !hasScrollableBody) {
            issues.push({
              code: 'ERR_MODAL_UNSCROLLABLE_CLIPPED',
              severity: 'P0',
              pillar: 'visual',
              selector: mSel,
              rect: rectObj(ir),
              viewport: label || `${vw}×${vh}`,
              techDetail: `${label || `${vw}×${vh}`}: Hộp thoại ${mSel} tràn chiều cao (${inner.scrollHeight}px > ${inner.clientHeight}px / vh=${vh}px) và bị khóa cuộn dọc (thiếu overflow-y-auto).`,
            });
          }
        }
      }
    }

    return issues;
  }

  // Detector 3: ERR_CROWDED_TOOLBAR — Khung/hàng nút cứng (không wrap, không scroll ngang) nhồi >= 5 nút trên Mobile (<= 414px)
  function auditCrowdedToolbars(doc = document, vwOverride = null, label = '') {
    const win = doc.defaultView || globalScope;
    const vw = vwOverride || AT.viewportSim?._customWidth || AT.viewportSim?.getWidth?.() || win.innerWidth || 1024;
    if (vw > 414) return [];
    const issues = [];
    const seenContainers = new Set();

    const openModals = Array.from(doc.querySelectorAll('[role="dialog"], [aria-modal="true"]')).filter((m) => isVisibleEl(m, win));
    const scope = openModals.length ? openModals[openModals.length - 1] : doc;
    const containers = scope.querySelectorAll('div, nav, header, footer, [role="toolbar"]');

    for (let i = 0; i < Math.min(containers.length, 380); i++) {
      const box = containers[i];
      if (!isVisibleEl(box, win)) continue;
      if (box.closest?.('#modal-fx570-calc, [id*="fx570"], [data-at-ignore-crowded="true"]')) continue;
      const st = win.getComputedStyle(box);
      const isFlexRowNoWrap = st.display.includes('flex') && st.flexDirection.startsWith('row') && st.flexWrap === 'nowrap';
      const gridCols = st.display.includes('grid')
        ? String(st.gridTemplateColumns || '').trim().split(/\s+/).filter((t) => t && t !== 'none').length
        : 0;
      const isRigidGrid = st.display.includes('grid') && gridCols >= 5;
      if (!isFlexRowNoWrap && !isRigidGrid) continue;

      // Bỏ qua nếu chính khung hoặc khung bao gần nhất hỗ trợ cuộn ngang (overflow-x: auto|scroll)
      if (/(auto|scroll)/.test(st.overflowX || '') || box.classList?.contains('noir-m-scroll-x') || box.classList?.contains('noir-m-auto-rail')) continue;
      if (box.parentElement && (/(auto|scroll)/.test(win.getComputedStyle(box.parentElement).overflowX || '') || box.parentElement.classList?.contains('noir-m-scroll-x'))) continue;

      const brBox = box.getBoundingClientRect();
      if (brBox.width < 120 || brBox.height > 150) continue;

      // Lấy các nút con trực tiếp (hoặc bọc 1 cấp) nằm cùng 1 hàng ngang
      const directBtns = Array.from(box.children)
        .map((ch) => (ch.matches?.('button, [role="button"], [role="tab"], a[href]') ? ch : ch.querySelector?.(':scope > button, :scope > [role="button"]')))
        .filter((b) => b && isVisibleEl(b, win));

      if (directBtns.length < 5) continue;

      // Chỉ tính nút có nhãn chữ (bỏ qua bàn phím biểu tượng 1 ký tự hoặc ô chọn màu thuần)
      const labeledBtns = directBtns.filter((b) => {
        const clean = String(b.textContent || '').replace(/[^\p{L}\p{N}]/gu, '');
        return clean.length >= 2;
      });
      if (labeledBtns.length < 5) continue;

      // Gom các nút cùng 1 dải Y
      const rects = labeledBtns.map((b) => ({ el: b, r: b.getBoundingClientRect() })).sort((a, b) => a.r.left - b.r.left);
      const firstTop = rects[0].r.top;
      const sameRow = rects.filter((x) => Math.abs(x.r.top - firstTop) <= 26);
      if (sameRow.length < 5) continue;

      const minWidth = Math.min(...sameRow.map((x) => x.r.width));
      let minGap = Infinity;
      for (let k = 0; k < sameRow.length - 1; k++) {
        minGap = Math.min(minGap, sameRow[k + 1].r.left - sameRow[k].r.right);
      }
      const overflowsContainer = sameRow[sameRow.length - 1].r.right > brBox.right + 2;

      if (minWidth < 52 || minGap < 2 || overflowsContainer) {
        const sel = selectorOf(box);
        if (seenContainers.has(sel)) continue;
        seenContainers.add(sel);
        const sampleLabels = sameRow.slice(0, 5).map((x) => `"${String(x.el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 14)}"`).join(', ');
        issues.push({
          code: 'ERR_CROWDED_TOOLBAR',
          severity: 'P1',
          pillar: 'visual',
          selector: sel,
          rect: rectObj(brBox),
          viewport: label || `${vw}px`,
          techDetail: `${label || `${vw}px`}: Khung ${sel} nhồi cứng ${sameRow.length} nút không wrap/không scroll ngang (nút nhỏ nhất=${Math.round(minWidth)}px, khe hở=${Number.isFinite(minGap) ? Math.round(minGap) : 0}px): ${sampleLabels}.`,
        });
        if (issues.length >= 6) break;
      }
    }

    return issues;
  }

  // Detector 4: ERR_DIAGRAM_SVG_CLIPPED — Sơ đồ <svg> (Mermaid/Cytoscape/Đồ thị) & <canvas> bị tràn/cắt mép trái-phải
  function auditDiagramSvgClipped(doc = document, vwOverride = null, label = '') {
    const win = doc.defaultView || globalScope;
    const vw = vwOverride || AT.viewportSim?._customWidth || AT.viewportSim?.getWidth?.() || win.innerWidth || 1024;
    const issues = [];

    const openModals = Array.from(doc.querySelectorAll('[role="dialog"], [aria-modal="true"]')).filter((m) => isVisibleEl(m, win));
    const scope = openModals.length ? openModals[openModals.length - 1] : doc;
    const mediaNodes = scope.querySelectorAll('svg, canvas');

    for (let i = 0; i < Math.min(mediaNodes.length, 160); i++) {
      const el = mediaNodes[i];
      if (!isVisibleEl(el, win)) continue;
      const st = win.getComputedStyle(el);
      // Bỏ qua canvas nền toàn màn hình trang trí (fixed + pointer-events: none)
      if (el.tagName === 'CANVAS' && st.position === 'fixed' && st.pointerEvents === 'none') continue;

      const er = el.getBoundingClientRect();
      // Chỉ soi sơ đồ/đồ thị thật (>= 80×60px), bỏ qua icon nhỏ 16–24px
      if (er.width < 80 || er.height < 60) continue;

      let hasScrollableX = false;
      let clippedParent = null;
      let clipDetail = '';
      let p = el.parentElement;
      while (p && p !== doc.body && p !== doc.documentElement) {
        const pst = win.getComputedStyle(p);
        if (/(auto|scroll)/.test(pst.overflowX || '')) {
          hasScrollableX = true;
          break;
        }
        if (/(hidden|clip)/.test(pst.overflowX || '')) {
          const pr = p.getBoundingClientRect();
          if (er.left < pr.left - 2 || er.right > pr.right + 2) {
            clippedParent = p;
            const leftCut = Math.max(0, Math.round(pr.left - er.left));
            const rightCut = Math.max(0, Math.round(er.right - pr.right));
            clipDetail = `trái -${leftCut}px, phải -${rightCut}px bởi ${selectorOf(p)} (${Math.round(er.width)}px > ${Math.round(pr.width)}px)`;
            break;
          }
        }
        p = p.parentElement;
      }

      if (!hasScrollableX && (clippedParent || er.width > vw + 4)) {
        const sel = selectorOf(el);
        issues.push({
          code: 'ERR_DIAGRAM_SVG_CLIPPED',
          severity: 'P1',
          pillar: 'visual',
          selector: sel,
          rect: rectObj(er),
          viewport: label || `${vw}px`,
          techDetail: `${label || `${vw}px`}: Sơ đồ/biểu đồ <${el.tagName.toLowerCase()}> (${sel}) bị tràn/cắt mép ${clipDetail || `(width=${Math.round(er.width)}px > vw=${vw}px không có cuộn ngang)`}.`,
        });
        if (issues.length >= 6) break;
      }
    }

    return issues;
  }

  const FORBIDDEN_FRONT_UI_JARGON_RX =
    /(Cụm\s*\d+\s*OSS|Động cơ Cụm|Động cơ OSS|Nâng cấp WaveSurfer|Nâng cấp Cụm|Nâng cấp MathJS|Nâng cấp Chart\.js|Nâng cấp TradingView|Cài diff-match-patch|diff-match-patch|Cropper\.js|perfect-freehand|Searchable PDF|DESMOS LOCAL|Tin Tức Sạch \(RSS\)|Biểu Đồ Nến 60FPS|Trợ lý Prompt OSS|Diff Ký Tự OSS|Mạng Nhân Vật \(Cytoscape\)|MediaSession\s*Ready|Nền Đang Kích Hoạt|Sẵn sàng phát nền|Chart\.js Đang Bật|Chế độ Nền nhẹ \(Canvas\)|Canvas Nến Nhật Nội Bộ|Lightweight Charts 60FPS|DOMPurify \+ Marked|Bộ lọc XSS Nội bộ|fallback-svg|\bWASM\b|INVEST_INTEL_SYNC_V2|WISDOM_20MIN_SYNC_V1|Khóa 0% bịa đặt SHA-256|Phiên âm OSS|Human Jitter|Pseudo-Fullscreen|Glass UI|\bONIST\b|\bOSINT\b|Đã đồng bộ [A-Z0-9_]{3,})/i;

  function auditHeaderButtonOverlap(rootDoc = document, vw = 375, label = 'header_overlap') {
    const doc = rootDoc || document;
    const win = doc.defaultView || window;
    const issues = [];
    try {
      // v247: Kiểm tra trực tiếp thanh Header chính (#s14-master-top-nav) & thanh Chế Độ Khách (#mod41-guest-top-banner)
      const masterHdr = doc.getElementById('s14-master-top-nav');
      const gateOpen = (() => {
        const g = doc.getElementById('app-entry-connection-gate');
        if (!g) return false;
        const gs = win.getComputedStyle(g);
        return gs.display !== 'none' && gs.visibility !== 'hidden' && !g.classList.contains('hidden');
      })();
      if (masterHdr && !gateOpen) {
        const mst = win.getComputedStyle(masterHdr);
        if (mst && mst.display !== 'none' && mst.visibility !== 'hidden') {
          const mhr = masterHdr.getBoundingClientRect();
          const brandPill = doc.getElementById('brand-autosave-pill');
          const rightCtrls = doc.getElementById('header-top-right-controls');
          if (brandPill) {
            const bpr = brandPill.getBoundingClientRect();
            if (bpr.height > 10 && bpr.top < -1) {
              issues.push({
                code: 'ERR_MASTER_HEADER_TOP_CLIPPED',
                severity: 'P0',
                pillar: 'visual',
                selector: '#brand-autosave-pill',
                viewport: label,
                techDetail: `${label}: Khối tên web & đồng hồ (#brand-autosave-pill) bị tràn cắt lên khỏi mép trên màn hình (top=${Math.round(bpr.top)}px < 0) tại ${vw}px`,
              });
            }
          }
          if (rightCtrls) {
            const rcr = rightCtrls.getBoundingClientRect();
            if (rcr.height > 10 && rcr.bottom > mhr.bottom + 3) {
              issues.push({
                code: 'ERR_MASTER_HEADER_BOTTOM_OVERFLOW',
                severity: 'P0',
                pillar: 'visual',
                selector: '#header-top-right-controls',
                viewport: label,
                techDetail: `${label}: Cụm nút góc phải (#header-top-right-controls, bottom=${Math.round(rcr.bottom)}px) tràn ra ngoài đáy #s14-master-top-nav (bottom=${Math.round(mhr.bottom)}px) tại ${vw}px`,
              });
            }
          }
          const guestBanner = doc.getElementById('mod41-guest-mode-banner') || doc.getElementById('mod41-guest-top-banner');
          if (guestBanner && !guestBanner.classList.contains('hidden')) {
            const gbs = win.getComputedStyle(guestBanner);
            if (gbs && gbs.display !== 'none' && gbs.visibility !== 'hidden') {
              const gbr = guestBanner.getBoundingClientRect();
              if (gbr.height > 10 && gbr.top < mhr.bottom - 2) {
                issues.push({
                  code: 'ERR_GUEST_BANNER_OVERLAPS_HEADER',
                  severity: 'P0',
                  pillar: 'visual',
                  selector: '#mod41-guest-top-banner',
                  viewport: label,
                  techDetail: `${label}: Thanh Chế Độ Khách (#mod41-guest-top-banner, top=${Math.round(gbr.top)}px) đè lên #s14-master-top-nav (bottom=${Math.round(mhr.bottom)}px) tại ${vw}px`,
                });
              }
            }
          }
        }
      }

      const dialogs = doc.querySelectorAll('[role="dialog"]');
      for (const dlg of dialogs) {
        if (!dlg || !dlg.isConnected) continue;
        if (dlg.closest?.('#at-root, #at-root-container, [data-autotester-ui="true"]')) continue;
        const st = win.getComputedStyle(dlg);
        if (!st || st.display === 'none' || st.visibility === 'hidden') continue;
        const dr = dlg.getBoundingClientRect();
        if (dr.width < 120 || dr.height < 120) continue;
        const hdr = dlg.querySelector('header, [class*="border-b"]');
        if (!hdr) continue;
        const hr = hdr.getBoundingClientRect();
        if (hr.height < 24 || hr.height > 140) continue;
        const btns = Array.from(hdr.querySelectorAll('button')).filter((b) => {
          const bs = win.getComputedStyle(b);
          if (!bs || bs.display === 'none' || bs.visibility === 'hidden') return false;
          const r = b.getBoundingClientRect();
          return r.width >= 20 && r.height >= 20;
        });
        const badges = Array.from(hdr.querySelectorAll('h2, h3, span[class*="rounded-full"]')).filter((t) => {
          if (t.closest('button')) return false;
          const ts = win.getComputedStyle(t);
          if (!ts || ts.display === 'none' || ts.visibility === 'hidden') return false;
          const r = t.getBoundingClientRect();
          return r.width >= 16 && r.height >= 12;
        });
        for (const b of btns) {
          const br = b.getBoundingClientRect();
          for (const t of badges) {
            const tr = t.getBoundingClientRect();
            const ox = Math.min(br.right, tr.right) - Math.max(br.left, tr.left);
            const oy = Math.min(br.bottom, tr.bottom) - Math.max(br.top, tr.top);
            if (ox > 8 && oy > 8) {
              issues.push({
                code: 'ERR_HEADER_BUTTON_OVERLAP',
                severity: 'P1',
                pillar: 'visual',
                selector: selectorOf(b),
                viewport: label,
                techDetail: `${label}: Nút "${String(b.textContent || '').trim().slice(0, 24)}" đè lên tiêu đề/badge "${String(t.textContent || '').trim().slice(0, 32)}" (${Math.round(ox)}×${Math.round(oy)}px) tại ${vw}px`,
              });
              break;
            }
          }
          if (issues.length >= 4) break;
        }
      }
    } catch (_eHov) {}
    return issues;
  }

  function auditCleanFrontUiJargon(rootDoc = document, label = 'front_ui') {
    const doc = rootDoc || document;
    const win = doc.defaultView || window;
    const issues = [];
    try {
      const nodes = doc.querySelectorAll('button, span, h1, h2, h3, h4, p, summary, label, a, div');
      for (const el of nodes) {
        if (!el || !el.isConnected) continue;
        // Bỏ qua AutoTester shell, Mod 47 (Quản lý Hiệu năng & Thư viện OSS), bài báo tin tức, lịch sử phiên bản và phần tử ẩn
        if (
          el.closest?.(
            '#at-root, #at-root-container, [data-autotester-ui="true"], [data-at-shell], [id*="mod47"], [id*="perf-ram"], #modal-tutorial-changelog-az, article, [data-at-allow-jargon="true"], [aria-hidden="true"]'
          )
        ) {
          continue;
        }
        // Với thẻ <div>, chỉ kiểm tra nếu có text trực tiếp (tránh khớp trùng container lớn)
        if (el.tagName === 'DIV') {
          const hasDirectText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && String(n.nodeValue || '').trim().length >= 3);
          if (!hasDirectText) continue;
        }
        const st = win.getComputedStyle(el);
        if (!st || st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;

        // Chỉ kiểm tra direct text của chính phần tử lá hoặc phần tử gọn (< 220 ký tự) để tránh khớp giả cả container
        const txt = String(el.textContent || '').replace(/\s+/g, ' ').trim();
        if (!txt || txt.length > 220) continue;
        const m = txt.match(FORBIDDEN_FRONT_UI_JARGON_RX);
        if (m) {
          issues.push({
            code: 'ERR_JARGON_OR_STATUS_CLUTTER_EXPOSED',
            severity: 'P1',
            pillar: 'visual',
            selector: selectorOf(el),
            viewport: label,
            techDetail: `${label}: Phát hiện nhãn dev/trạng thái thừa trên mặt tiền (${m[0]}) tại ${selectorOf(el)}: "${txt.slice(0, 90)}"`,
          });
          if (issues.length >= 6) break;
        }
      }
    } catch (_eJargon) {}
    return issues;
  }

  // --------------------------------------------------------------------------
  // 7. FULL MULTI-VIEWPORT SWEEP (All 8 Mobile / Tablet / Desktop Breakpoints)
  // --------------------------------------------------------------------------
  async function runMultiViewportAudit(breakpoints = null, opts = {}) {
    const list = Array.isArray(breakpoints) && breakpoints.length
      ? breakpoints.map((b) => (typeof b === 'number' ? VIEWPORT_MATRIX.find((x) => x.width === b) || { id: `vp_${b}`, label: `${b}px`, width: b, height: b < 768 ? 812 : 900, group: b < 768 ? 'mobile' : 'desktop' } : b))
      : VIEWPORT_MATRIX;

    const prevMode = AT.viewportSim?.mode || 'real';
    const report = [];
    const allIssues = [];
    const layoutDefects = [];

    try {
      for (const bp of list) {
        applyViewportWidth(bp.width, bp.height, bp.label);
        await AT.sleep(opts.delayMs || 35);

        const visualFindings = AT.visualAuditor?.scanCurrentScreen ? AT.visualAuditor.scanCurrentScreen(bp.label) : [];
        const modalIssues = auditModalAndToolbarControls(document, bp.width, bp.height, bp.label);
        const railFontIssues = auditScrollRailsAndFontHygiene(document, bp.width, bp.label);
        const squishedIssues = auditSquishedVerticalText(document, bp.width, bp.label);
        const unscrollIssues = auditModalUnscrollableClipped(document, bp.width, bp.height, bp.label);
        const crowdedIssues = auditCrowdedToolbars(document, bp.width, bp.label);
        const diagramIssues = auditDiagramSvgClipped(document, bp.width, bp.label);
        const headerOverlapIssues = auditHeaderButtonOverlap(document, bp.width, bp.label);
        const collisions = sweepAndPruneCollisions(document, bp.width, bp.height);

        const bpIssues = [
          ...modalIssues,
          ...squishedIssues,
          ...unscrollIssues,
          ...crowdedIssues,
          ...diagramIssues,
          ...headerOverlapIssues,
          ...railFontIssues,
          ...collisions,
          ...visualFindings.map((f) => ({ ...f, viewport: bp.label })),
        ];
        layoutDefects.push(...squishedIssues, ...unscrollIssues, ...crowdedIssues, ...diagramIssues, ...headerOverlapIssues);

        report.push({
          id: bp.id,
          label: bp.label,
          width: bp.width,
          height: bp.height,
          group: bp.group,
          issueCount: bpIssues.length,
          modalControlIssues: modalIssues.length,
          squishedIssues: squishedIssues.length,
          unscrollableIssues: unscrollIssues.length,
          crowdedToolbarIssues: crowdedIssues.length,
          diagramClipIssues: diagramIssues.length,
          railFontIssues: railFontIssues.length,
          collisionIssues: collisions.length,
          overflowIssues: visualFindings.filter((x) => x.code === 'ERR_MOBILE_OVERFLOW').length,
        });
        allIssues.push(...bpIssues);
      }
    } finally {
      restoreViewportWidth();
      if (prevMode && prevMode !== 'real') AT.viewportSim?.apply?.(prevMode);
    }

    AT.v3ReportData.viewportMatrix = report.slice();
    AT.v3ReportData.layoutDefects = layoutDefects.slice(0, 24);

    return {
      testedViewports: report.length,
      matrix: report,
      issues: allIssues,
      layoutDefects,
      passedAll: allIssues.filter((i) => (i.severity || 'P1') === 'P0').length === 0,
    };
  }

  // --------------------------------------------------------------------------
  // 8. CLIENT-SIDE VISUAL REGRESSION ENGINE (pixelmatch OSS + YIQ Fallback — v3.0)
  // --------------------------------------------------------------------------
  class ClientVisualRegressionEngine {
    constructor() {
      this.dbName = '__at_visual_baselines_v2__';
      this.storeName = 'snapshots';
      this.lastEngine = 'internal-yiq-aa';
    }

    _openDb() {
      return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') return resolve(null);
        const req = indexedDB.open(this.dbName, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(this.storeName)) {
            db.createObjectStore(this.storeName, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }

    // Rasterize lightweight geometric layout map of visible blocks onto a 160×120 Canvas (100% CORS-safe, zero taint!)
    captureLayoutRaster(container = document.body, w = 160, h = 120) {
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, w, h);

      const vw = AT.viewportSim?._customWidth || window.innerWidth || 1280;
      const vh = AT.viewportSim?._customHeight || window.innerHeight || 800;
      const sx = w / Math.max(1, vw);
      const sy = h / Math.max(1, vh);

      const els = (container || document.body).querySelectorAll('header, nav, section:not(.hidden), button, [role="dialog"]:not(.hidden), h1, h2, canvas');
      for (let i = 0; i < Math.min(els.length, 280); i++) {
        const el = els[i];
        if (!isVisibleEl(el, window)) continue;
        const r = el.getBoundingClientRect();
        if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
        const st = getComputedStyle(el);
        ctx.fillStyle = st.backgroundColor && st.backgroundColor !== 'rgba(0, 0, 0, 0)' ? st.backgroundColor : '#27272a';
        ctx.fillRect(Math.max(0, r.left * sx), Math.max(0, r.top * sy), Math.max(1, r.width * sx), Math.max(1, r.height * sy));
        if (el.tagName === 'BUTTON' || el.tagName === 'H1' || el.tagName === 'H2') {
          ctx.strokeStyle = st.color || '#f4f4f5';
          ctx.strokeRect(Math.max(0, r.left * sx), Math.max(0, r.top * sy), Math.max(1, r.width * sx), Math.max(1, r.height * sy));
        }
      }
      return { width: w, height: h, data: Array.from(ctx.getImageData(0, 0, w, h).data) };
    }

    // Pixelmatch OSS (anti-aliased YIQ pixel diff) with automatic internal YIQ fallback
    computeYiqDiff(snapA, snapB, threshold = 0.14) {
      if (!snapA || !snapB || snapA.width !== snapB.width || snapA.height !== snapB.height) {
        return { engine: this.lastEngine, diffPixels: 0, totalPixels: 1, diffRatio: 0, diffBox: null };
      }
      const w = snapA.width;
      const h = snapA.height;
      const totalPixels = w * h;

      // Ưu tiên dùng thư viện OSS pixelmatch khi đã nạp lười
      const pmFn = typeof globalScope.pixelmatch === 'function' ? globalScope.pixelmatch : null;
      if (pmFn) {
        try {
          const imgA = snapA.data instanceof Uint8Array || snapA.data instanceof Uint8ClampedArray ? snapA.data : new Uint8Array(snapA.data);
          const imgB = snapB.data instanceof Uint8Array || snapB.data instanceof Uint8ClampedArray ? snapB.data : new Uint8Array(snapB.data);
          const out = new Uint8Array(w * h * 4);
          const diffPixels = pmFn(imgA, imgB, out, w, h, {
            threshold,
            includeAA: false,
            diffColor: [255, 0, 0],
            diffMask: true,
          });
          let minX = w, minY = h, maxX = 0, maxY = 0;
          if (diffPixels > 0) {
            for (let y = 0; y < h; y++) {
              for (let x = 0; x < w; x++) {
                const i = (y * w + x) * 4;
                if (out[i] === 255 && out[i + 1] === 0 && out[i + 2] === 0 && out[i + 3] > 0) {
                  if (x < minX) minX = x;
                  if (y < minY) minY = y;
                  if (x > maxX) maxX = x;
                  if (y > maxY) maxY = y;
                }
              }
            }
          }
          this.lastEngine = 'pixelmatch@6.0.0';
          if (AT.v3ReportData?.securityAndOss?.ossEngines) {
            AT.v3ReportData.securityAndOss.ossEngines.pixelmatch = 'pixelmatch@6.0.0';
          }
          return {
            engine: 'pixelmatch@6.0.0',
            diffPixels,
            totalPixels,
            diffRatio: Number((diffPixels / Math.max(1, totalPixels)).toFixed(4)),
            diffBox: diffPixels > 0 && maxX >= minX ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null,
          };
        } catch (_ePm) {}
      }

      // Fallback nội bộ: YIQ Perceptual Color Space Pixel Diff
      const a = snapA.data;
      const b = snapB.data;
      const maxDelta = 35215 * threshold * threshold;
      let diffPixels = 0;
      let minX = w, minY = h, maxX = 0, maxY = 0;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const dr = a[i] - b[i];
          const dg = a[i + 1] - b[i + 1];
          const db = a[i + 2] - b[i + 2];
          if (dr === 0 && dg === 0 && db === 0) continue;
          const dy = dr * 0.29889531 + dg * 0.58662247 + db * 0.11448223;
          const di = dr * 0.59597799 - dg * 0.27417610 - db * 0.32180189;
          const dq = dr * 0.21147017 - dg * 0.52261711 + db * 0.31114694;
          const delta = 0.5053 * dy * dy + 0.299 * di * di + 0.1957 * dq * dq;
          if (delta > maxDelta) {
            diffPixels += 1;
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }

      this.lastEngine = 'internal-yiq-aa';
      if (AT.v3ReportData?.securityAndOss?.ossEngines && AT.v3ReportData.securityAndOss.ossEngines.pixelmatch === 'pending') {
        AT.v3ReportData.securityAndOss.ossEngines.pixelmatch = 'internal-yiq-aa (fallback)';
      }
      const diffRatio = Number((diffPixels / Math.max(1, totalPixels)).toFixed(4));
      return {
        engine: 'internal-yiq-aa',
        diffPixels,
        totalPixels,
        diffRatio,
        diffBox: diffPixels > 0 ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null,
      };
    }

    async saveBaseline(key, snap) {
      try {
        const db = await this._openDb();
        if (!db) return false;
        await new Promise((resolve, reject) => {
          const tx = db.transaction(this.storeName, 'readwrite');
          tx.objectStore(this.storeName).put({ key, snap, updatedAt: Date.now() });
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        });
        db.close();
        return true;
      } catch (_e) {
        return false;
      }
    }

    async loadBaseline(key) {
      try {
        const db = await this._openDb();
        if (!db) return null;
        const rec = await new Promise((resolve, reject) => {
          const tx = db.transaction(this.storeName, 'readonly');
          const req = tx.objectStore(this.storeName).get(key);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
        });
        db.close();
        return rec?.snap || null;
      } catch (_e) {
        return null;
      }
    }

    async compareWithBaseline(key = 'main_screen') {
      if (AT.ossQaRuntime?.ensurePixelmatch) {
        try { await AT.ossQaRuntime.ensurePixelmatch(); } catch (_ePmLoad) {}
      }
      const current = this.captureLayoutRaster(document.body);
      if (!current) return { hasBaseline: false, engine: this.lastEngine, diffRatio: 0, diffBox: null };
      const baseline = await this.loadBaseline(key);
      if (!baseline) {
        await this.saveBaseline(key, current);
        return { hasBaseline: false, initializedBaseline: true, engine: this.lastEngine, diffRatio: 0, diffBox: null };
      }
      const diff = this.computeYiqDiff(baseline, current);
      return { hasBaseline: true, ...diff };
    }
  }

  AT.VIEWPORT_MATRIX = VIEWPORT_MATRIX;
  AT.viewportGeometry = {
    VIEWPORT_MATRIX,
    selectorOf,
    applyViewportWidth,
    restoreViewportWidth,
    multiPointHitTest,
    auditModalAndToolbarControls,
    auditScrollRailsAndFontHygiene,
    auditSquishedVerticalText,
    auditModalUnscrollableClipped,
    auditCrowdedToolbars,
    auditDiagramSvgClipped,
    auditCleanFrontUiJargon,
    sweepAndPruneCollisions,
    auditTextClippingAndMedia,
    auditTextZoom200,
    runMultiViewportAudit,
  };
  AT.visualRegression = new ClientVisualRegressionEngine();
})(typeof window !== 'undefined' ? window : globalThis);
