/**
 * ============================================================================
 * 🎨 MODULE 56: PAINT STUDIO — XƯỞNG VẼ PAINT ĐA NỀN TẢNG (v223)
 * (mod56_paint_studio.js)
 * ============================================================================
 * Thiết kế đồng thuận 5 vòng PhanBienGemini với Gemini Neon · Cao:
 *  - Thẻ Card Grid `id: 'learn_paint'` trong Tab 3 `3. Học Tập & Thế Giới Xung Quanh`.
 *  - Nạp lười (lazy-load) sạch 11 module con trong `modules/paint/` (0 CDN mới, 0 link 404).
 *  - 100% tính năng MS Paint chuẩn + 9 tính năng Premium (Layers 14 Blend Modes +
 *    Alpha Lock + Clipping Mask, 1-Euro Filter Stabilizer, QuickShape, Smart Flood Fill
 *    Tolerance + Expand 1–2px + Reference Layer, Symmetry 4 chế độ, 7 cọ đa chất liệu,
 *    Cửa sổ ảnh mẫu, 7 bộ lọc màu nhanh, Timelapse Replay).
 *  - Copy/Paste đa nền tảng, Kho Dự Án `BiPaintVault_v1` (IndexedDB), `.bipaint` ZIP (`fflate`),
 *    khóa trần `RAM <= 65%` quỹ `1/12` + xả cạn Canvas `0×0` (Dehydrate-Before-Allocate)
 *    khi đóng hoặc gửi tranh thẳng sang Mod 54 ĐăngLườiChépTay / Minh họa truyện!
 * ============================================================================
 */
(function initMod56PaintStudio(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const MODAL_ID = 'modal-mod56-paint';
  const SUB_SCRIPTS = [
    'modules/paint/paintI18n.js',
    'modules/paint/paintState.js',
    'modules/paint/paintSymmetry.js',
    'modules/paint/paintBrushes.js',
    'modules/paint/paintFilters.js',
    'modules/paint/paintHistory.js',
    'modules/paint/paintLayers.js',
    'modules/paint/paintTools.js',
    'modules/paint/paintEngine.js',
    'modules/paint/paintInput.js',
    'modules/paint/paintClipboard.js',
    'modules/paint/paintVault.js',
    'modules/paint/paintTimelapse.js',
    'modules/paint/paintUI.js',
  ];

  let _loadedPromise = null;

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-m56-src="${src}"]`);
      if (existing && existing.dataset.loaded === '1') return resolve();
      const s = document.createElement('script');
      s.src = `${src}?v=v226`;
      s.dataset.m56Src = src;
      s.onload = () => { s.dataset.loaded = '1'; resolve(); };
      s.onerror = () => reject(new Error(`Không nạp được ${src}`));
      document.head.appendChild(s);
    });
  }

  async function ensurePaintModulesLoaded() {
    if (NS.paintModules?.ui && NS.paintModules?.engine && NS.paintModules?.vault) return NS.paintModules;
    if (!_loadedPromise) {
      _loadedPromise = (async () => {
        for (const src of SUB_SCRIPTS) {
          await loadScriptOnce(src);
        }
        return NS.paintModules;
      })().catch((err) => {
        _loadedPromise = null;
        throw err;
      });
    }
    return _loadedPromise;
  }

  class Mod56PaintStudioController {
    constructor() {
      this.isOpen = false;
      this.modalEl = null;
      this.state = null;
      this.layers = null;
      this.history = null;
      this.engine = null;
      this.input = null;
      this._autosaveTimer = null;
      this._pasteListener = null;
      this._resizeListener = null;
      this._visListener = null;
      this._prevCtrlS = null;
      this._activeMobileSheet = '';
    }

    async open(opts = {}) {
      if (this.isOpen && this.modalEl) {
        NS.modalStack?.bringToFront?.(this.modalEl);
        return this;
      }
      const Paint = await ensurePaintModulesLoaded();
      const tr = Paint.i18n.tr;

      // Nhường RAM liên mô-đun (Vòng 5): báo Mod 55 hạ tải nền nếu đang chạy
      try {
        global.dispatchEvent(new CustomEvent('bi:ram-foreground-graphics', { detail: { module: 'mod56_paint' } }));
      } catch (_e) {}

      this.state = new Paint.stateUtils.PaintStateStore();
      this.layers = new Paint.layers.PaintLayerManager(this.state);
      this.history = new Paint.history.PaintHistoryStack(this.state.budget.undoBudgetMB);
      this.engine = new Paint.engine.PaintCanvasEngine(this.state, this.layers, this.history);

      // Khởi tạo hoặc mở lại dự án gần nhất
      const lastId = opts.fresh ? '' : await Paint.vault.getLastActiveProjectId();
      if (lastId) {
        const res = await Paint.vault.loadProjectInto(lastId, this.state, this.layers, this.history);
        if (!res.ok) this.layers.initFresh(this.state.width, this.state.height);
      } else {
        this.layers.initFresh(this.state.width, this.state.height);
      }

      document.getElementById(MODAL_ID)?.remove();
      const modal = document.createElement('div');
      modal.id = MODAL_ID;
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', tr('Xưởng Vẽ Paint'));
      modal.setAttribute('data-at-id', 'modal-mod56-paint');
      modal.style.zIndex = 'var(--z-studio-modal, 2147483100)';
      modal.className = 'fixed inset-0 w-[100dvw] h-[100dvh] bg-zinc-950 overflow-hidden';
      modal.innerHTML = Paint.ui.buildMainStudioHtml(this.state);
      document.body.appendChild(modal);
      this.modalEl = modal;
      this.isOpen = true;
      NS.modalStack?.bringToFront?.(modal);

      const viewportEl = modal.querySelector('#m56-viewport');
      const displayCv = modal.querySelector('#m56-display-canvas');
      const overlayCv = modal.querySelector('#m56-overlay-canvas');
      this.engine.mount(viewportEl, displayCv, overlayCv);

      this.input = new Paint.input.PaintInputController(this.state, this.engine, {
        onUndo: () => this.undo(),
        onRedo: () => this.redo(),
        onCopy: () => this.copyToClipboard(),
        onCut: () => this.cutSelection(),
        onPlaceText: (cx, cy) => this.openTextDialog(cx, cy),
      });
      this.input.attach(displayCv);

      this._wireStateSubscriptions();
      this._wireTopAndRailEvents();
      this._refreshSidePanels();
      this._attachGlobalHooks();

      try { NS.i18n?.translateElement?.(modal); } catch (_e) {}
      NS.sessionVault?.captureLiveStateSync?.({ activeModalStudio: MODAL_ID });
      return this;
    }

    async close(opts = {}) {
      if (!this.isOpen) return;
      if (this._autosaveTimer) { clearTimeout(this._autosaveTimer); this._autosaveTimer = null; }
      if (!opts.skipSave && this.state && this.layers && (this.state.dirty || this.state.totalStrokes > 0)) {
        try { await NS.paintModules.vault.saveProject(this.state, this.layers); } catch (_e) {}
      }
      this._detachGlobalHooks();
      this.input?.detach?.();
      this.engine?.dehydrateAndReleaseRam?.();
      this.modalEl?.remove();
      this.modalEl = null;
      this.isOpen = false;
      this.input = null;
      this.engine = null;
      this.layers = null;
      this.history = null;
      this.state = null;
    }

    _attachGlobalHooks() {
      this._pasteListener = (ev) => {
        if (!this.isOpen || !this.engine) return;
        NS.paintModules.clipboard.handlePasteEvent(ev, this.engine).then((ok) => {
          if (ok) this.showToast('📋 Đã dán ảnh thành khung nổi — kéo chỉnh rồi bấm Dán!');
        });
      };
      global.addEventListener('paste', this._pasteListener);

      this._resizeListener = () => { this.engine?.resizeDisplayToViewport?.(); };
      global.addEventListener('resize', this._resizeListener);

      this._visListener = () => {
        if (document.visibilityState === 'hidden' && this.state?.dirty) {
          NS.paintModules.vault.saveProject(this.state, this.layers).catch(() => {});
        }
      };
      document.addEventListener('visibilitychange', this._visListener);
      global.addEventListener('pagehide', this._visListener);

      // Ưu tiên phím Ctrl+S lưu BiPaintVault + đồng bộ siêu dữ liệu khi modal Paint đang mở (Vòng 5)
      this._prevCtrlS = global.__BI_CTRL_S_OVERRIDE__;
      global.__BI_CTRL_S_OVERRIDE__ = (ev) => {
        if (!this.isOpen) return false;
        ev.preventDefault();
        this.saveNow(true);
        return true;
      };
    }

    _detachGlobalHooks() {
      if (this._pasteListener) { global.removeEventListener('paste', this._pasteListener); this._pasteListener = null; }
      if (this._resizeListener) { global.removeEventListener('resize', this._resizeListener); this._resizeListener = null; }
      if (this._visListener) {
        document.removeEventListener('visibilitychange', this._visListener);
        global.removeEventListener('pagehide', this._visListener);
        this._visListener = null;
      }
      if (this._escDropdownHandler) { global.removeEventListener('keydown', this._escDropdownHandler); this._escDropdownHandler = null; }
      global.__BI_CTRL_S_OVERRIDE__ = this._prevCtrlS || null;
    }

    closeTopDropdown() {
      this._activeDropdownMenu = '';
      const bd = this.modalEl?.querySelector('#m56-dropdown-portal-backdrop');
      if (bd) bd.classList.add('hidden');
      this.modalEl?.querySelectorAll('[data-m56-menu]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
    }

    openTopDropdown(menuId, triggerBtn) {
      const m = this.modalEl;
      if (!m) return;
      const Paint = NS.paintModules;
      const tr = Paint.i18n.tr;
      const esc = Paint.ui.esc;
      const def = Paint.ui.TOP_MENUS?.[menuId];
      if (!def) return;

      const bd = m.querySelector('#m56-dropdown-portal-backdrop');
      const portal = m.querySelector('#m56-dropdown-portal');
      if (!bd || !portal) return;

      this._activeDropdownMenu = menuId;
      m.querySelectorAll('[data-m56-menu]').forEach((b) => {
        b.setAttribute('aria-expanded', b.getAttribute('data-m56-menu') === menuId ? 'true' : 'false');
      });

      const isMobile = (global.innerWidth || 1024) <= 480;
      const headerHtml = isMobile
        ? `<div class="px-2.5 py-2 mb-1 border-b border-zinc-800 flex items-center justify-between"><span class="text-xs font-extrabold text-cyan-300">${def.icon} ${esc(tr(def.label))}</span><button type="button" id="m56-dd-sheet-close" class="px-2.5 py-1 rounded-lg bg-zinc-800 text-[11px] font-bold text-zinc-200 cursor-pointer">✕ ${esc(tr('Đóng'))}</button></div>`
        : '';

      portal.innerHTML = `
        ${headerHtml}
        <div class="flex flex-col gap-0.5">
          ${def.items.map((item) => {
            const activeBadge =
              (item.id === 'grid' && this.state.gridVisible) || (item.id === 'reference' && this.state.referenceOpen)
                ? `<span class="ml-auto px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/50 text-[10px] text-emerald-300 font-bold">ON</span>`
                : '';
            return `
              <button
                type="button"
                role="menuitem"
                data-m56-dd-action="${item.id}"
                data-bi-tip-title="${esc(tr(item.label))}"
                data-bi-tip-desc="${esc(tr(item.desc))}"
                class="w-full px-3 py-2 min-h-[38px] rounded-xl text-left hover:bg-zinc-800 active:bg-zinc-700 text-xs font-bold text-zinc-100 flex items-center gap-2 cursor-pointer transition"
              ><span class="text-sm shrink-0">${item.icon}</span><span class="truncate">${esc(tr(item.label))}</span>${activeBadge}</button>
            `;
          }).join('')}
        </div>
      `;

      // Reset inline positioning before measuring
      portal.style.left = '';
      portal.style.right = '';
      portal.style.top = '';
      portal.style.bottom = '';
      portal.style.width = '';
      portal.style.maxHeight = '';
      bd.classList.remove('hidden');

      if (isMobile) {
        // Mobile (<= 480px): Bottom Action Sheet gọn, dễ chạm, không bao giờ tràn 375px
        portal.style.left = '8px';
        portal.style.right = '8px';
        portal.style.bottom = '8px';
        portal.style.maxHeight = '60dvh';
      } else {
        // Desktop (> 480px): Collision-Aware Portal Positioning (cách mép >= 8px, tự lật lên nếu gần đáy)
        const vw = global.innerWidth || 1280;
        const vh = global.innerHeight || 800;
        const btnRect = triggerBtn?.getBoundingClientRect?.() || { left: 8, bottom: 52, top: 8 };
        portal.style.width = `${Math.min(290, vw - 16)}px`;
        portal.style.maxHeight = `${Math.max(200, vh - 68)}px`;
        const menuW = portal.offsetWidth || 270;
        const menuH = portal.offsetHeight || 240;
        const clampedLeft = Math.max(8, Math.min(btnRect.left, vw - menuW - 8));
        portal.style.left = `${Math.round(clampedLeft)}px`;
        if (btnRect.bottom + 6 + menuH > vh - 8 && btnRect.top - 6 - menuH >= 8) {
          portal.style.top = `${Math.round(btnRect.top - 6 - menuH)}px`;
        } else {
          portal.style.top = `${Math.round(Math.min(btnRect.bottom + 6, Math.max(8, vh - menuH - 8)))}px`;
        }
      }

      portal.querySelector('#m56-dd-sheet-close')?.addEventListener('click', () => this.closeTopDropdown());
      portal.querySelectorAll('[data-m56-dd-action]').forEach((itemBtn) => {
        itemBtn.addEventListener('click', () => {
          const act = itemBtn.getAttribute('data-m56-dd-action');
          this.closeTopDropdown();
          this._runTopMenuAction(act);
        });
      });
      try { NS.i18n?.translateElement?.(portal); } catch (_e) {}
    }

    async _runTopMenuAction(actionId) {
      const m = this.modalEl;
      if (!m) return;
      if (actionId === 'new') return this.openNewCanvasModal();
      if (actionId === 'gallery') return this.openGalleryModal();
      if (actionId === 'rename') return this.openRenameModal();
      if (actionId === 'import') return this.triggerLocalImageImport();
      if (actionId === 'export') return this.openExportAndBridgeModal();
      if (actionId === 'paste') {
        const res = await NS.paintModules.clipboard.pasteFromClipboardButton(this.engine, () => this.triggerLocalImageImport());
        if (res.ok) this.showToast('📋 Đã dán ảnh thành khung nổi!');
        else if (res.reason) this.showToast(res.reason, 2800);
        return;
      }
      if (actionId === 'copy') return this.copyToClipboard();
      if (actionId === 'crop') {
        this.state.set({ tool: 'crop' }, 'tool');
        this.showToast('✂️ Kéo chọn khung muốn cắt trực tiếp trên tranh!', 2000);
        return;
      }
      if (actionId === 'resize') return this.openResizeModal();
      if (actionId === 'flip_h' || actionId === 'flip_v' || actionId === 'rotate_cw' || actionId === 'rotate_ccw') {
        await this.layers.transformAllLayers(actionId);
        this.engine.invalidateLayerCaches();
        this.engine.fitCanvasToViewport();
        this._refreshLayersPanelOnly();
        this.showToast('🔄 Đã xoay / lật toàn tranh!', 1400);
        return;
      }
      if (actionId === 'symmetry') return this.openSymmetryModal();
      if (actionId === 'grid') {
        this.state.gridVisible = !this.state.gridVisible;
        this.engine.requestFullRender();
        this.showToast(this.state.gridVisible ? '# Đã bật lưới kẻ' : '# Đã tắt lưới kẻ', 1200);
        return;
      }
      if (actionId === 'filters') return this.openFiltersModal();
      if (actionId === 'reference') {
        this.state.referenceOpen = !this.state.referenceOpen;
        m.querySelector('#m56-ref-window')?.classList.toggle('hidden', !this.state.referenceOpen);
        return;
      }
      if (actionId === 'timelapse') return this.openTimelapseModal();
      if (actionId === 'zoom_fit') return this.engine.fitCanvasToViewport();
    }

    openRenameModal() {
      const tr = NS.paintModules.i18n.tr;
      const esc = NS.paintModules.ui.esc;
      const dlg = this._showSubModal('Đổi tên bản vẽ', `
        <div class="space-y-2.5">
          <label class="block text-xs font-bold text-zinc-300">${esc(tr('Nhập tên mới cho bản vẽ:'))}</label>
          <input id="m56-rename-inp" type="text" value="${esc(this.state.projectTitle)}" class="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-sm font-bold text-amber-200 outline-none focus:border-amber-400" />
          <div class="flex justify-end gap-2 pt-1">
            <button type="button" id="m56-rename-cancel" class="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 font-bold cursor-pointer">${esc(tr('Hủy'))}</button>
            <button type="button" id="m56-rename-ok" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">✅ ${esc(tr('Lưu tên mới'))}</button>
          </div>
        </div>
      `, 'max-w-sm');
      if (!dlg) return;
      const inp = dlg.body.querySelector('#m56-rename-inp');
      inp?.focus?.();
      inp?.select?.();
      const applyRename = () => {
        const next = String(inp?.value || '').trim();
        if (next) {
          this.state.projectTitle = next;
          this.state.dirty = true;
          const topInp = this.modalEl?.querySelector('#m56-project-title');
          if (topInp) topInp.value = next;
          this.scheduleAutosave();
          this.showToast(`✏️ ${tr('Đã đổi tên bản vẽ!')}`, 1500);
        }
        dlg.close();
      };
      dlg.body.querySelector('#m56-rename-cancel')?.addEventListener('click', () => dlg.close());
      dlg.body.querySelector('#m56-rename-ok')?.addEventListener('click', applyRename);
      inp?.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') applyRename(); });
    }

    showToast(msg, durationMs = 2200) {
      const el = this.modalEl?.querySelector('#m56-toast');
      if (!el) return;
      el.textContent = NS.paintModules.i18n.tr(msg);
      el.classList.remove('hidden');
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => el.classList.add('hidden'), durationMs);
    }

    scheduleAutosave() {
      if (this._autosaveTimer) clearTimeout(this._autosaveTimer);
      this._autosaveTimer = setTimeout(() => {
        this._autosaveTimer = null;
        if (this.isOpen && this.state?.dirty) {
          NS.paintModules.vault.saveProject(this.state, this.layers).catch(() => {});
        }
      }, 3000);
    }

    async saveNow(showMsg = true) {
      if (!this.state || !this.layers) return;
      await NS.paintModules.vault.saveProject(this.state, this.layers);
      try { NS.saveFullAppStateNow?.('mod56_paint_save'); } catch (_e) {}
      if (showMsg) this.showToast('✅ Đã lưu dự án tranh an toàn trên máy!');
    }

    async undo() {
      const step = await this.history?.undo(this.layers);
      if (step) {
        this.engine.invalidateLayerCaches();
        this.showToast(`↩️ Hoàn tác: ${step.label || ''}`, 1200);
      }
    }

    async redo() {
      const step = await this.history?.redo(this.layers);
      if (step) {
        this.engine.invalidateLayerCaches();
        this.showToast(`↪️ Làm lại: ${step.label || ''}`, 1200);
      }
    }

    async copyToClipboard() {
      const res = await NS.paintModules.clipboard.copyCanvasToClipboard(this.engine, (blob) => this.openCopyFallbackModal(blob));
      if (res.ok) this.showToast('📋 Đã sao chép hình ảnh vào bộ nhớ tạm!');
    }

    async cutSelection() {
      if (this.engine?.selection) {
        await this.copyToClipboard();
        await this.engine.extractSelectionToFloating(true);
        this.engine.cancelFloatingSession();
        this.showToast('✂️ Đã cắt vùng chọn!');
      } else {
        await this.copyToClipboard();
      }
    }

    _wireStateSubscriptions() {
      this.state.on('color', () => {
        const sp = this.modalEl?.querySelector('#m56-swatch-primary');
        const ss = this.modalEl?.querySelector('#m56-swatch-secondary');
        const dot = this.modalEl?.querySelector('#m56-mob-color-dot');
        if (sp) sp.style.background = this.state.primaryColor;
        if (ss) ss.style.background = this.state.secondaryColor;
        if (dot) dot.style.background = this.state.primaryColor;
        this._refreshColorPanelOnly();
      });
      this.state.on('tool', () => {
        this.modalEl?.querySelectorAll('[data-m56-tool]').forEach((b) => {
          const act = b.getAttribute('data-m56-tool') === this.state.tool;
          b.classList.toggle('border-cyan-400', act);
          b.classList.toggle('bg-cyan-500/25', act);
          b.classList.toggle('text-white', act);
        });
        const szR = this.modalEl?.querySelector('#m56-mob-size-rng');
        const szL = this.modalEl?.querySelector('#m56-mob-size-lbl');
        if (szR) szR.value = String(this.state.brushSize);
        if (szL) szL.textContent = String(this.state.brushSize);
        this._refreshToolPanelOnly();
      });
      this.state.on('viewport', ({ zoom }) => {
        const zl = this.modalEl?.querySelector('#m56-zoom-label');
        if (zl) zl.textContent = `${Math.round((zoom || 1) * 100)}%`;
      });
      this.state.on('floating', (fs) => {
        this.modalEl?.querySelector('#m56-floating-bar')?.classList.toggle('hidden', !fs);
      });
      this.state.on('selection', (sel) => {
        this.modalEl?.querySelector('#m56-selection-bar')?.classList.toggle('hidden', !sel);
      });
      this.state.on('crop-ready', (cr) => {
        this.modalEl?.querySelector('#m56-crop-bar')?.classList.toggle('hidden', !cr || cr.w < 10 || cr.h < 10);
      });
      this.state.on('quickshape', (qs) => {
        this.showToast(`✨ Đã tự nắn hình chuẩn (${qs.kind})!`, 1400);
      });
      this.state.on('stroke-end', ({ totalStrokes }) => {
        this.scheduleAutosave();
        if (totalStrokes > 0 && totalStrokes % 4 === 0) {
          NS.paintModules.timelapse.captureMilestoneFrame(this.state, this.layers).catch(() => {});
        }
      });
    }

    _wireTopAndRailEvents() {
      const m = this.modalEl;
      if (!m) return;
      const q = (s) => m.querySelector(s);

      q('#m56-btn-close')?.addEventListener('click', () => this.close());
      q('#m56-btn-undo')?.addEventListener('click', () => this.undo());
      q('#m56-btn-redo')?.addEventListener('click', () => this.redo());
      q('#m56-btn-save')?.addEventListener('click', () => this.saveNow(true));
      q('#m56-btn-zoom-fit')?.addEventListener('click', () => this.engine.fitCanvasToViewport());
      q('#m56-project-title')?.addEventListener('input', (ev) => {
        this.state.projectTitle = ev.target.value;
        this.state.dirty = true;
      });
      q('#m56-btn-swap-colors-rail')?.addEventListener('click', () => this.state.swapColors());

      // v226: 3 Trình đơn thả xuống (📁 Tệp · ✂️ Sửa · ✨ Tiện ích) + Collision-Aware Portal Positioning & Mobile Bottom Action Sheet
      m.querySelectorAll('[data-m56-menu]').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const menuId = btn.getAttribute('data-m56-menu');
          if (this._activeDropdownMenu === menuId) {
            this.closeTopDropdown();
          } else {
            this.openTopDropdown(menuId, btn);
          }
        });
      });
      const ddBd = q('#m56-dropdown-portal-backdrop');
      ddBd?.addEventListener('click', (ev) => {
        if (ev.target === ddBd) this.closeTopDropdown();
      });
      this._escDropdownHandler = (ev) => {
        if (ev.key === 'Escape' && this._activeDropdownMenu) this.closeTopDropdown();
      };
      global.addEventListener('keydown', this._escDropdownHandler);

      // Cột trái Desktop: chọn công cụ
      m.querySelectorAll('[data-m56-tool]').forEach((b) => {
        b.addEventListener('click', () => {
          this.state.set({ tool: b.getAttribute('data-m56-tool') }, 'tool');
        });
      });

      // Mobile Left Edge Sliders (Procreate-style)
      q('#m56-mob-size-rng')?.addEventListener('input', (ev) => {
        const v = Number(ev.target.value) || 6;
        this.state.brushSize = v;
        const lbl = q('#m56-mob-size-lbl');
        if (lbl) lbl.textContent = String(v);
      });
      q('#m56-mob-op-rng')?.addEventListener('input', (ev) => {
        const pct = Number(ev.target.value) || 100;
        this.state.brushOpacity = pct / 100;
        const lbl = q('#m56-mob-op-lbl');
        if (lbl) lbl.textContent = `${pct}%`;
      });
      q('#m56-mob-eyedrop-btn')?.addEventListener('click', () => {
        this.state.set({ tool: 'eyedropper' }, 'tool');
        this.showToast('💉 Chạm vào điểm màu bất kỳ trên tranh để hút màu!', 1800);
      });

      // Thanh thao tác Khung nổi (Floating Transform)
      q('#m56-fl-orig')?.addEventListener('click', () => {
        if (!this.engine.floatingSession) return;
        this.engine.floatingSession.w = this.engine.floatingSession.origW;
        this.engine.floatingSession.h = this.engine.floatingSession.origH;
        this.engine.requestFullRender();
      });
      q('#m56-fl-fliph')?.addEventListener('click', () => {
        if (!this.engine.floatingSession) return;
        this.engine.floatingSession.flipH = !this.engine.floatingSession.flipH;
        this.engine.requestFullRender();
      });
      q('#m56-fl-flipv')?.addEventListener('click', () => {
        if (!this.engine.floatingSession) return;
        this.engine.floatingSession.flipV = !this.engine.floatingSession.flipV;
        this.engine.requestFullRender();
      });
      q('#m56-fl-rot')?.addEventListener('click', () => {
        if (!this.engine.floatingSession) return;
        this.engine.floatingSession.rotation += Math.PI / 2;
        this.engine.requestFullRender();
      });
      q('#m56-fl-commit-cur')?.addEventListener('click', () => {
        this.engine.commitFloatingSession(false).then(() => { this._refreshLayersPanelOnly(); this.scheduleAutosave(); });
      });
      q('#m56-fl-commit-new')?.addEventListener('click', () => {
        this.engine.commitFloatingSession(true).then(() => { this._refreshLayersPanelOnly(); this.scheduleAutosave(); });
      });
      q('#m56-fl-cancel')?.addEventListener('click', () => this.engine.cancelFloatingSession());

      // Thanh thao tác Vùng chọn
      q('#m56-sel-move')?.addEventListener('click', () => this.engine.extractSelectionToFloating(true));
      q('#m56-sel-dup')?.addEventListener('click', () => this.engine.extractSelectionToFloating(false));
      q('#m56-sel-copy')?.addEventListener('click', () => this.copyToClipboard());
      q('#m56-sel-clear')?.addEventListener('click', async () => {
        await this.engine.extractSelectionToFloating(true);
        this.engine.cancelFloatingSession();
      });
      q('#m56-sel-cancel')?.addEventListener('click', () => {
        this.engine.selection = null;
        this.state.emit('selection', null);
        this.engine.requestFullRender();
      });

      // Thanh cắt ảnh Crop
      q('#m56-crop-apply')?.addEventListener('click', async () => {
        const cr = this.engine.cropRect;
        if (!cr || cr.w < 16 || cr.h < 16) return;
        await this.layers.transformAllLayers('crop', { rect: cr });
        this.engine.cropRect = null;
        this.state.emit('crop-ready', null);
        this.engine.invalidateLayerCaches();
        this.engine.fitCanvasToViewport();
        this._refreshLayersPanelOnly();
        this.showToast(`✂️ Đã cắt khung tranh còn ${this.state.width}×${this.state.height}px!`);
      });
      q('#m56-crop-cancel')?.addEventListener('click', () => {
        this.engine.cropRect = null;
        this.state.emit('crop-ready', null);
        this.engine.requestFullRender();
      });

      // Reference Window (Ảnh mẫu + hút màu trực tiếp + kéo thả vị trí)
      q('#m56-ref-close')?.addEventListener('click', () => {
        this.state.referenceOpen = false;
        q('#m56-ref-window')?.classList.add('hidden');
      });
      q('#m56-ref-file')?.addEventListener('change', async (ev) => {
        const f = ev.target.files?.[0];
        ev.target.value = '';
        if (!f) return;
        const cv = await NS.paintModules.clipboard.blobToCanvas(f);
        const rcv = q('#m56-ref-canvas');
        if (cv && rcv) {
          rcv.width = cv.width;
          rcv.height = cv.height;
          rcv.getContext('2d').drawImage(cv, 0, 0);
          cv.width = 0; cv.height = 0;
          rcv.classList.remove('hidden');
          q('#m56-ref-empty')?.classList.add('hidden');
        }
      });
      q('#m56-ref-canvas')?.addEventListener('click', (ev) => {
        const rcv = q('#m56-ref-canvas');
        if (!rcv || rcv.width <= 0) return;
        const rect = rcv.getBoundingClientRect();
        const px = Math.floor(((ev.clientX - rect.left) / rect.width) * rcv.width);
        const py = Math.floor(((ev.clientY - rect.top) / rect.height) * rcv.height);
        const d = rcv.getContext('2d').getImageData(px, py, 1, 1).data;
        const hex = NS.paintModules.tools.rgbToHex(d[0], d[1], d[2]);
        this.state.setPrimaryColor(hex);
        this.showToast(`💉 Đã hút màu ${hex} từ ảnh mẫu!`, 1400);
      });

      // Mobile Bottom Pill Bar & Bottom-Sheet
      m.querySelectorAll('[data-m56-sheet]').forEach((btn) => {
        btn.addEventListener('click', () => this.openMobileSheet(btn.getAttribute('data-m56-sheet')));
      });
      q('#m56-sheet-close')?.addEventListener('click', () => this.closeMobileSheet());
      q('#m56-mobile-sheet-backdrop')?.addEventListener('click', (ev) => {
        if (ev.target === q('#m56-mobile-sheet-backdrop')) this.closeMobileSheet();
      });
    }

    _refreshSidePanels() {
      this._refreshColorPanelOnly();
      this._refreshToolPanelOnly();
      this._refreshLayersPanelOnly();
    }

    _refreshColorPanelOnly() {
      const host = this.modalEl?.querySelector('#m56-desk-color-panel');
      if (host) {
        host.innerHTML = NS.paintModules.ui.renderColorPanelHtml(this.state);
        this._bindColorPanel(host);
      }
      if (this._activeMobileSheet === 'colors') {
        const sb = this.modalEl?.querySelector('#m56-sheet-body');
        if (sb) { sb.innerHTML = NS.paintModules.ui.renderColorPanelHtml(this.state); this._bindColorPanel(sb); }
      }
    }

    _refreshToolPanelOnly() {
      const host = this.modalEl?.querySelector('#m56-desk-tool-panel');
      if (host) {
        host.innerHTML = NS.paintModules.ui.renderToolSettingsHtml(this.state);
        this._bindToolPanel(host);
      }
      if (this._activeMobileSheet === 'brushes') {
        this.openMobileSheet('brushes');
      }
    }

    _refreshLayersPanelOnly() {
      const host = this.modalEl?.querySelector('#m56-desk-layers-panel');
      if (host) {
        host.innerHTML = NS.paintModules.ui.renderLayersPanelHtml(this.state, this.layers);
        this._bindLayersPanel(host);
      }
      if (this._activeMobileSheet === 'layers') {
        const sb = this.modalEl?.querySelector('#m56-sheet-body');
        if (sb) { sb.innerHTML = NS.paintModules.ui.renderLayersPanelHtml(this.state, this.layers); this._bindLayersPanel(sb); }
      }
    }

    _bindColorPanel(container) {
      container.querySelectorAll('[data-m56-pick-color]').forEach((b) => {
        b.addEventListener('click', () => this.state.setPrimaryColor(b.getAttribute('data-m56-pick-color')));
      });
      container.querySelector('#m56-inp-primary-color')?.addEventListener('input', (ev) => this.state.setPrimaryColor(ev.target.value));
      container.querySelector('#m56-inp-secondary-color')?.addEventListener('input', (ev) => {
        this.state.secondaryColor = ev.target.value;
        this.state.emit('color', {});
      });
      container.querySelector('#m56-btn-swap-colors')?.addEventListener('click', () => this.state.swapColors());
    }

    _bindToolPanel(container) {
      container.querySelectorAll('[data-m56-brush]').forEach((b) => {
        b.addEventListener('click', () => {
          const bid = b.getAttribute('data-m56-brush');
          const preset = NS.paintModules.i18n.BRUSH_PRESETS.find((x) => x.id === bid);
          this.state.set({
            tool: bid === 'pencil' ? 'pencil' : 'brush',
            brushType: bid,
            ...(preset ? { brushSize: preset.defaultSize, brushOpacity: preset.defaultOpacity } : {}),
          }, 'tool');
        });
      });
      container.querySelector('#m56-rng-size')?.addEventListener('input', (ev) => {
        this.state.brushSize = Number(ev.target.value) || 6;
        const l = container.querySelector('#m56-lbl-size'); if (l) l.textContent = `${this.state.brushSize}px`;
      });
      container.querySelector('#m56-rng-op')?.addEventListener('input', (ev) => {
        const pct = Number(ev.target.value) || 100;
        this.state.brushOpacity = pct / 100;
        const l = container.querySelector('#m56-lbl-op'); if (l) l.textContent = `${pct}%`;
      });
      container.querySelector('#m56-rng-stab')?.addEventListener('input', (ev) => {
        this.state.stabilizer = Number(ev.target.value) || 0;
        const l = container.querySelector('#m56-lbl-stab'); if (l) l.textContent = `${this.state.stabilizer}%`;
      });
      container.querySelector('#m56-chk-eraser-hard')?.addEventListener('change', (ev) => { this.state.eraserHard = Boolean(ev.target.checked); });
      container.querySelector('#m56-chk-quickshape')?.addEventListener('change', (ev) => { this.state.quickShapeEnabled = Boolean(ev.target.checked); });
      container.querySelector('#m56-rng-tol')?.addEventListener('input', (ev) => {
        this.state.fillTolerance = Number(ev.target.value) || 0;
        const l = container.querySelector('#m56-lbl-tol'); if (l) l.textContent = String(this.state.fillTolerance);
      });
      container.querySelector('#m56-rng-exp')?.addEventListener('input', (ev) => {
        this.state.fillExpand = Number(ev.target.value) || 0;
        const l = container.querySelector('#m56-lbl-exp'); if (l) l.textContent = `+${this.state.fillExpand}px`;
      });
      container.querySelector('#m56-chk-fill-ref')?.addEventListener('change', (ev) => { this.state.fillUseReference = Boolean(ev.target.checked); });
      container.querySelector('#m56-chk-fill-all')?.addEventListener('change', (ev) => { this.state.fillSampleAll = Boolean(ev.target.checked); });
      container.querySelectorAll('[data-m56-shape]').forEach((b) => {
        b.addEventListener('click', () => this.state.set({ shapeType: b.getAttribute('data-m56-shape') }, 'tool'));
      });
      container.querySelectorAll('[data-m56-shape-mode]').forEach((b) => {
        b.addEventListener('click', () => this.state.set({ shapeMode: b.getAttribute('data-m56-shape-mode') }, 'tool'));
      });
      container.querySelector('#m56-chk-shape-dash')?.addEventListener('change', (ev) => { this.state.shapeDashed = Boolean(ev.target.checked); });
      container.querySelector('#m56-chk-shape-ratio')?.addEventListener('change', (ev) => { this.state.shapeLockRatio = Boolean(ev.target.checked); });
      container.querySelector('#m56-rng-txtsz')?.addEventListener('input', (ev) => {
        this.state.textSize = Number(ev.target.value) || 36;
        const l = container.querySelector('#m56-lbl-txtsz'); if (l) l.textContent = `${this.state.textSize}px`;
      });
      container.querySelector('#m56-chk-txt-bold')?.addEventListener('change', (ev) => { this.state.textBold = Boolean(ev.target.checked); });
      container.querySelector('#m56-chk-txt-italic')?.addEventListener('change', (ev) => { this.state.textItalic = Boolean(ev.target.checked); });
      container.querySelector('#m56-chk-txt-outline')?.addEventListener('change', (ev) => { this.state.textOutline = Boolean(ev.target.checked); });
      container.querySelector('#m56-chk-sel-trans')?.addEventListener('change', (ev) => { this.state.selectTransparentBg = Boolean(ev.target.checked); });
      container.querySelectorAll('[data-m56-canvas-op]').forEach((b) => {
        b.addEventListener('click', async () => {
          await this.layers.transformAllLayers(b.getAttribute('data-m56-canvas-op'));
          this.engine.invalidateLayerCaches();
          this.engine.fitCanvasToViewport();
          this._refreshLayersPanelOnly();
        });
      });
      container.querySelector('#m56-btn-open-resize')?.addEventListener('click', () => this.openResizeModal());
    }

    _bindLayersPanel(container) {
      container.querySelector('#m56-layer-add')?.addEventListener('click', () => {
        const res = this.layers.addLayer();
        if (!res.ok) { this.showToast(`⚠️ ${res.reason}`, 3200); return; }
        this.engine.invalidateLayerCaches();
        this._refreshLayersPanelOnly();
        this.scheduleAutosave();
      });
      container.querySelector('#m56-layer-blend')?.addEventListener('change', (ev) => {
        const l = this.layers.getActiveLayer();
        if (l) { l.blendMode = ev.target.value; this.engine.invalidateLayerCaches(); this.scheduleAutosave(); }
      });
      container.querySelector('#m56-layer-op-rng')?.addEventListener('input', (ev) => {
        const l = this.layers.getActiveLayer();
        const pct = Number(ev.target.value);
        if (l) {
          l.opacity = Math.max(0, Math.min(1, pct / 100));
          const lb = container.querySelector('#m56-layer-op-lbl'); if (lb) lb.textContent = `${pct}%`;
          this.engine.invalidateLayerCaches();
        }
      });
      container.querySelector('#m56-layer-alphalock')?.addEventListener('change', (ev) => {
        const l = this.layers.getActiveLayer();
        if (l) { l.alphaLock = Boolean(ev.target.checked); this._refreshLayersPanelOnly(); }
      });
      container.querySelector('#m56-layer-clip')?.addEventListener('change', (ev) => {
        const l = this.layers.getActiveLayer();
        if (l) { l.clippingMask = Boolean(ev.target.checked); this.engine.invalidateLayerCaches(); this._refreshLayersPanelOnly(); }
      });
      container.querySelector('#m56-layer-ref')?.addEventListener('change', (ev) => {
        const l = this.layers.getActiveLayer();
        if (l) {
          const on = Boolean(ev.target.checked);
          this.layers.layers.forEach((x) => { x.isReference = false; });
          l.isReference = on;
          this._refreshLayersPanelOnly();
        }
      });
      container.querySelector('#m56-bg-type-sel')?.addEventListener('change', (ev) => {
        this.state.bgType = ev.target.value;
        this.engine.invalidateLayerCaches();
        this.scheduleAutosave();
      });
      container.querySelectorAll('[data-m56-select-layer]').forEach((row) => {
        row.addEventListener('click', (ev) => {
          if (ev.target.closest('button')) return;
          this.layers.activeLayerId = row.getAttribute('data-m56-select-layer');
          this.engine.invalidateLayerCaches();
          this._refreshLayersPanelOnly();
        });
      });
      container.querySelectorAll('[data-m56-layer-vis]').forEach((b) => {
        b.addEventListener('click', async () => {
          const l = this.layers.getLayerById(b.getAttribute('data-m56-layer-vis'));
          if (!l) return;
          l.visible = !l.visible;
          if (l.visible) await this.layers.ensureLayerHydrated(l);
          this.engine.invalidateLayerCaches();
          this._refreshLayersPanelOnly();
        });
      });
      container.querySelectorAll('[data-m56-layer-up]').forEach((b) => {
        b.addEventListener('click', () => { this.layers.moveLayer(b.getAttribute('data-m56-layer-up'), 1); this.engine.invalidateLayerCaches(); this._refreshLayersPanelOnly(); });
      });
      container.querySelectorAll('[data-m56-layer-dn]').forEach((b) => {
        b.addEventListener('click', () => { this.layers.moveLayer(b.getAttribute('data-m56-layer-dn'), -1); this.engine.invalidateLayerCaches(); this._refreshLayersPanelOnly(); });
      });
      container.querySelectorAll('[data-m56-layer-dup]').forEach((b) => {
        b.addEventListener('click', () => {
          const r = this.layers.duplicateLayer(b.getAttribute('data-m56-layer-dup'));
          if (!r.ok) this.showToast(`⚠️ ${r.reason}`, 3000);
          else { this.engine.invalidateLayerCaches(); this._refreshLayersPanelOnly(); }
        });
      });
      container.querySelectorAll('[data-m56-layer-merge]').forEach((b) => {
        b.addEventListener('click', async () => {
          const r = await this.layers.mergeDown(b.getAttribute('data-m56-layer-merge'));
          if (!r.ok) this.showToast(`⚠️ ${r.reason}`, 2400);
          else { this.engine.invalidateLayerCaches(); this._refreshLayersPanelOnly(); }
        });
      });
      container.querySelectorAll('[data-m56-layer-del]').forEach((b) => {
        b.addEventListener('click', () => {
          const r = this.layers.deleteLayer(b.getAttribute('data-m56-layer-del'));
          if (!r.ok) this.showToast(`⚠️ ${r.reason}`, 2400);
          else { this.engine.invalidateLayerCaches(); this._refreshLayersPanelOnly(); }
        });
      });
    }

    openMobileSheet(sheetId) {
      const m = this.modalEl;
      if (!m) return;
      const Paint = NS.paintModules;
      const tr = Paint.i18n.tr;
      const esc = Paint.ui.esc;
      this._activeMobileSheet = sheetId;
      const bd = m.querySelector('#m56-mobile-sheet-backdrop');
      const title = m.querySelector('#m56-sheet-title');
      const body = m.querySelector('#m56-sheet-body');
      bd?.classList.remove('hidden');

      if (sheetId === 'brushes') {
        title.textContent = `🖌️ ${tr('Cọ vẽ & Tẩy')}`;
        body.innerHTML = `
          <div class="flex gap-1.5">
            <button type="button" data-m56-mob-pick-tool="brush" class="flex-1 py-2 rounded-xl border font-bold ${this.state.tool === 'brush' ? 'border-cyan-400 bg-cyan-500/20' : 'border-zinc-700 bg-zinc-950'}">🖌️ ${esc(tr('Cọ vẽ'))}</button>
            <button type="button" data-m56-mob-pick-tool="pencil" class="flex-1 py-2 rounded-xl border font-bold ${this.state.tool === 'pencil' ? 'border-cyan-400 bg-cyan-500/20' : 'border-zinc-700 bg-zinc-950'}">✏️ ${esc(tr('Bút chì'))}</button>
            <button type="button" data-m56-mob-pick-tool="eraser" class="flex-1 py-2 rounded-xl border font-bold ${this.state.tool === 'eraser' ? 'border-rose-400 bg-rose-500/20' : 'border-zinc-700 bg-zinc-950'}">🧽 ${esc(tr('Tẩy'))}</button>
          </div>
          ${Paint.ui.renderToolSettingsHtml(this.state)}
        `;
        body.querySelectorAll('[data-m56-mob-pick-tool]').forEach((b) => b.addEventListener('click', () => {
          this.state.set({ tool: b.getAttribute('data-m56-mob-pick-tool') }, 'tool');
        }));
        this._bindToolPanel(body);
      } else if (sheetId === 'tools') {
        title.textContent = `🔷 ${tr('Bộ công cụ Paint')}`;
        body.innerHTML = `
          <div class="grid grid-cols-3 gap-1.5">
            ${Paint.ui.TOOL_ITEMS.map((t) => `
              <button type="button" data-m56-mob-tool="${t.id}" class="p-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 cursor-pointer ${this.state.tool === t.id ? 'border-cyan-400 bg-cyan-500/25 text-white' : 'border-zinc-800 bg-zinc-950 text-zinc-200'}"><span>${t.icon}</span><span>${esc(tr(t.label))}</span></button>
            `).join('')}
          </div>
          ${Paint.ui.renderToolSettingsHtml(this.state)}
        `;
        body.querySelectorAll('[data-m56-mob-tool]').forEach((b) => b.addEventListener('click', () => {
          this.state.set({ tool: b.getAttribute('data-m56-mob-tool') }, 'tool');
          this.openMobileSheet('tools');
        }));
        this._bindToolPanel(body);
      } else if (sheetId === 'colors') {
        title.textContent = `🎨 ${tr('Bảng màu')}`;
        body.innerHTML = Paint.ui.renderColorPanelHtml(this.state);
        this._bindColorPanel(body);
      } else if (sheetId === 'layers') {
        title.textContent = `📚 ${tr('Quản lý nhiều lớp')}`;
        body.innerHTML = Paint.ui.renderLayersPanelHtml(this.state, this.layers);
        this._bindLayersPanel(body);
      } else {
        title.textContent = `⚙️ ${tr('Tính năng mở rộng')}`;
        body.innerHTML = `
          <div class="grid grid-cols-2 gap-2">
            <button type="button" id="m56-mob-new" class="p-2.5 rounded-xl bg-zinc-800 font-bold">📄 ${esc(tr('Tạo tranh mới'))}</button>
            <button type="button" id="m56-mob-copy" class="p-2.5 rounded-xl bg-zinc-800 font-bold">📑 ${esc(tr('Sao chép tranh'))}</button>
            <button type="button" id="m56-mob-sym" class="p-2.5 rounded-xl bg-zinc-800 font-bold">🪞 ${esc(tr('Thước đối xứng'))}</button>
            <button type="button" id="m56-mob-grid" class="p-2.5 rounded-xl bg-zinc-800 font-bold"># ${esc(tr('Bật / Tắt lưới'))}</button>
            <button type="button" id="m56-mob-flt" class="p-2.5 rounded-xl bg-zinc-800 font-bold">✨ ${esc(tr('Chỉnh màu nhanh'))}</button>
            <button type="button" id="m56-mob-ref" class="p-2.5 rounded-xl bg-zinc-800 font-bold">🖼️ ${esc(tr('Cửa sổ ảnh mẫu'))}</button>
            <button type="button" id="m56-mob-tl" class="p-2.5 rounded-xl bg-zinc-800 font-bold">🎬 ${esc(tr('Phát lại quá trình vẽ'))}</button>
            <button type="button" id="m56-mob-fit" class="p-2.5 rounded-xl bg-zinc-800 font-bold">🔍 ${esc(tr('Vừa màn hình'))}</button>
          </div>
        `;
        body.querySelector('#m56-mob-new')?.addEventListener('click', () => { this.closeMobileSheet(); this.openNewCanvasModal(); });
        body.querySelector('#m56-mob-copy')?.addEventListener('click', () => { this.closeMobileSheet(); this.copyToClipboard(); });
        body.querySelector('#m56-mob-sym')?.addEventListener('click', () => { this.closeMobileSheet(); this.openSymmetryModal(); });
        body.querySelector('#m56-mob-grid')?.addEventListener('click', () => { this.state.gridVisible = !this.state.gridVisible; this.engine.requestFullRender(); this.closeMobileSheet(); });
        body.querySelector('#m56-mob-flt')?.addEventListener('click', () => { this.closeMobileSheet(); this.openFiltersModal(); });
        body.querySelector('#m56-mob-ref')?.addEventListener('click', () => { this.state.referenceOpen = !this.state.referenceOpen; m.querySelector('#m56-ref-window')?.classList.toggle('hidden', !this.state.referenceOpen); this.closeMobileSheet(); });
        body.querySelector('#m56-mob-tl')?.addEventListener('click', () => { this.closeMobileSheet(); this.openTimelapseModal(); });
        body.querySelector('#m56-mob-fit')?.addEventListener('click', () => { this.engine.fitCanvasToViewport(); this.closeMobileSheet(); });
      }
      try { NS.i18n?.translateElement?.(body); } catch (_e) {}
    }

    closeMobileSheet() {
      this._activeMobileSheet = '';
      this.modalEl?.querySelector('#m56-mobile-sheet-backdrop')?.classList.add('hidden');
    }

    // ------------------------------------------------------------------------
    // HỘP THOẠI CON: KHO DỰ ÁN, TẠO MỚI, ĐỐI XỨNG, CHỈNH MÀU, CHÈN CHỮ, XUẤT/GỬI
    // ------------------------------------------------------------------------
    _showSubModal(title, innerHtml, maxWidth = 'max-w-lg') {
      const host = this.modalEl?.querySelector('#m56-submodal-host');
      if (!host) return null;
      const tr = NS.paintModules.i18n.tr;
      const esc = NS.paintModules.ui.esc;
      host.innerHTML = `
        <div id="m56-submodal-bd" class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3">
          <div class="w-full ${maxWidth} max-h-[86dvh] rounded-2xl border border-cyan-500/45 bg-zinc-900 text-zinc-100 shadow-2xl flex flex-col overflow-hidden">
            <div class="px-4 py-3 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between gap-2 shrink-0">
              <div class="font-bold text-sm text-cyan-300 truncate">${esc(tr(title))}</div>
              <button type="button" id="m56-sub-close" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0">✕ ${esc(tr('Đóng'))}</button>
            </div>
            <div id="m56-sub-body" class="flex-1 min-h-0 overflow-y-auto p-4 text-xs space-y-3">${innerHtml}</div>
          </div>
        </div>
      `;
      const bd = host.querySelector('#m56-submodal-bd');
      const closeFn = () => { host.innerHTML = ''; };
      bd.querySelector('#m56-sub-close')?.addEventListener('click', closeFn);
      bd.addEventListener('click', (ev) => { if (ev.target === bd) closeFn(); });
      try { NS.i18n?.translateElement?.(bd); } catch (_e) {}
      return { root: bd, body: bd.querySelector('#m56-sub-body'), close: closeFn };
    }

    async openGalleryModal() {
      const projects = await NS.paintModules.vault.listProjects();
      const tr = NS.paintModules.i18n.tr;
      const esc = NS.paintModules.ui.esc;
      const thumbUrls = [];
      const cardsHtml = projects.length
        ? projects.map((p) => {
            const url = p.thumbnailBlob ? URL.createObjectURL(p.thumbnailBlob) : '';
            if (url) thumbUrls.push(url);
            const dateStr = new Date(p.updatedAt || Date.now()).toLocaleString('vi-VN');
            return `
              <div class="rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden flex flex-col">
                <div class="h-32 bg-zinc-900 flex items-center justify-center overflow-hidden cursor-pointer" data-m56-open-proj="${p.id}">
                  ${url ? `<img src="${url}" class="max-w-full max-h-full object-contain" alt="${esc(p.title)}" />` : '<span class="text-2xl">🎨</span>'}
                </div>
                <div class="p-2.5 space-y-1.5">
                  <div class="font-bold text-xs text-amber-200 truncate">${esc(p.title)}</div>
                  <div class="text-[10px] text-zinc-400">${p.width}×${p.height} · ${(p.layersMeta || []).length} ${esc(tr('lớp'))} · ${esc(dateStr)}</div>
                  <div class="flex flex-wrap gap-1 pt-1">
                    <button type="button" data-m56-open-proj="${p.id}" class="flex-1 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer">${esc(tr('Mở vẽ tiếp'))}</button>
                    <button type="button" data-m56-dup-proj="${p.id}" class="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-bold cursor-pointer" title="${esc(tr('Nhân bản'))}">📑</button>
                    <button type="button" data-m56-del-proj="${p.id}" class="px-2 py-1 rounded-lg bg-rose-950 hover:bg-rose-700 text-rose-200 text-[11px] font-bold cursor-pointer" title="${esc(tr('Xóa'))}">🗑️</button>
                  </div>
                </div>
              </div>
            `;
          }).join('')
        : `<div class="col-span-full py-10 text-center text-zinc-400">${esc(tr('Chưa có dự án tranh nào được lưu. Hãy vẽ và bấm Lưu để lưu vào kho!'))}</div>`;

      const sub = this._showSubModal('🗂️ Kho Dự Án Tranh Đã Vẽ', `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <button type="button" id="m56-gal-new" class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">➕ ${esc(tr('Tạo tranh mới'))}</button>
          <label class="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer inline-flex items-center gap-1">
            📂 ${esc(tr('Mở tệp .bipaint / Ảnh'))}
            <input id="m56-gal-import" type="file" accept=".bipaint,.json,image/*" class="hidden" />
          </label>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">${cardsHtml}</div>
      `, 'max-w-3xl');
      if (!sub) return;

      const origClose = sub.close;
      const cleanClose = () => { thumbUrls.forEach((u) => URL.revokeObjectURL(u)); origClose(); };
      sub.root.querySelector('#m56-sub-close')?.addEventListener('click', cleanClose);

      sub.body.querySelector('#m56-gal-new')?.addEventListener('click', () => { cleanClose(); this.openNewCanvasModal(); });
      sub.body.querySelector('#m56-gal-import')?.addEventListener('change', async (ev) => {
        const f = ev.target.files?.[0];
        if (!f) return;
        if (f.type.startsWith('image/')) {
          const cv = await NS.paintModules.clipboard.blobToCanvas(f);
          if (cv) { this.engine.startFloatingImage(cv, 'import'); cleanClose(); }
        } else {
          try {
            await NS.paintModules.vault.importProjectArchiveFile(f, this.state, this.layers, this.history);
            this.engine.invalidateLayerCaches();
            this.engine.fitCanvasToViewport();
            this._refreshSidePanels();
            const ti = this.modalEl?.querySelector('#m56-project-title'); if (ti) ti.value = this.state.projectTitle;
            cleanClose();
            this.showToast('✅ Đã nhập dự án .bipaint đầy đủ các lớp!');
          } catch (err) {
            this.showToast(`❌ Lỗi mở tệp: ${err?.message || err}`, 3200);
          }
        }
      });
      sub.body.querySelectorAll('[data-m56-open-proj]').forEach((b) => {
        b.addEventListener('click', async () => {
          const id = b.getAttribute('data-m56-open-proj');
          await NS.paintModules.vault.saveProject(this.state, this.layers).catch(() => {});
          await NS.paintModules.vault.loadProjectInto(id, this.state, this.layers, this.history);
          this.engine.invalidateLayerCaches();
          this.engine.fitCanvasToViewport();
          this._refreshSidePanels();
          const ti = this.modalEl?.querySelector('#m56-project-title'); if (ti) ti.value = this.state.projectTitle;
          cleanClose();
          this.showToast(`🎨 Đã mở "${this.state.projectTitle}"!`);
        });
      });
      sub.body.querySelectorAll('[data-m56-dup-proj]').forEach((b) => {
        b.addEventListener('click', async () => {
          await NS.paintModules.vault.duplicateProject(b.getAttribute('data-m56-dup-proj'));
          cleanClose();
          this.openGalleryModal();
        });
      });
      sub.body.querySelectorAll('[data-m56-del-proj]').forEach((b) => {
        b.addEventListener('click', async () => {
          if (!global.confirm(tr('Xóa vĩnh viễn dự án tranh này?'))) return;
          await NS.paintModules.vault.deleteProject(b.getAttribute('data-m56-del-proj'));
          cleanClose();
          this.openGalleryModal();
        });
      });
    }

    openNewCanvasModal() {
      const tr = NS.paintModules.i18n.tr;
      const esc = NS.paintModules.ui.esc;
      const maxDim = this.state.budget.maxDim;
      const sub = this._showSubModal('📄 Tạo Khung Vẽ Mới', `
        <label class="block space-y-1"><span class="font-bold text-amber-200">${esc(tr('Tên bản vẽ:'))}</span><input id="m56-new-title" type="text" value="${esc(tr('Bản vẽ mới'))}" class="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 font-bold" /></label>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          ${NS.paintModules.i18n.CANVAS_PRESETS.map((p) => `
            <button type="button" data-m56-preset-w="${Math.min(maxDim, p.w)}" data-m56-preset-h="${Math.min(maxDim, p.h)}" class="p-2.5 rounded-xl border border-zinc-700 bg-zinc-950 hover:border-cyan-400 text-left font-bold cursor-pointer">${esc(tr(p.label))}</button>
          `).join('')}
        </div>
        <div class="grid grid-cols-2 gap-2">
          <label class="block space-y-1"><span>${esc(tr('Chiều rộng (px)'))}</span><input id="m56-new-w" type="number" min="64" max="${maxDim}" value="${Math.min(maxDim, 1080)}" class="w-full px-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 font-mono" /></label>
          <label class="block space-y-1"><span>${esc(tr('Chiều cao (px)'))}</span><input id="m56-new-h" type="number" min="64" max="${maxDim}" value="${Math.min(maxDim, 1080)}" class="w-full px-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 font-mono" /></label>
        </div>
        <label class="block space-y-1"><span>${esc(tr('Màu nền ban đầu:'))}</span>
          <select id="m56-new-bg" class="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 font-bold">
            <option value="white">${esc(tr('Giấy trắng tinh'))}</option>
            <option value="transparent">${esc(tr('Nền trong suốt (PNG)'))}</option>
            <option value="grid">${esc(tr('Giấy kẻ ô ly học tập'))}</option>
          </select>
        </label>
        <div class="text-[11px] text-zinc-400">${esc(tr('Giới hạn độ phân giải an toàn cho máy này:'))} <b>${maxDim}×${maxDim}px</b> (${esc(tr('tránh giật lag bộ nhớ'))}).</div>
        <button type="button" id="m56-new-confirm" class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">✅ ${esc(tr('Tạo tranh mới ngay'))}</button>
      `);
      if (!sub) return;
      sub.body.querySelectorAll('[data-m56-preset-w]').forEach((b) => {
        b.addEventListener('click', () => {
          sub.body.querySelector('#m56-new-w').value = b.getAttribute('data-m56-preset-w');
          sub.body.querySelector('#m56-new-h').value = b.getAttribute('data-m56-preset-h');
        });
      });
      sub.body.querySelector('#m56-new-confirm')?.addEventListener('click', async () => {
        if (this.state.dirty) await NS.paintModules.vault.saveProject(this.state, this.layers).catch(() => {});
        const nw = Math.max(64, Math.min(maxDim, Number(sub.body.querySelector('#m56-new-w').value) || 1080));
        const nh = Math.max(64, Math.min(maxDim, Number(sub.body.querySelector('#m56-new-h').value) || 1080));
        this.state.projectId = NS.paintModules.vault.makeProjectId();
        this.state.projectTitle = String(sub.body.querySelector('#m56-new-title').value || 'Bản vẽ mới').trim();
        this.state.width = nw;
        this.state.height = nh;
        this.state.bgType = sub.body.querySelector('#m56-new-bg').value || 'white';
        this.state.totalStrokes = 0;
        this.layers.initFresh(nw, nh);
        this.history.clear();
        this.engine.invalidateLayerCaches();
        this.engine.fitCanvasToViewport();
        const ti = this.modalEl?.querySelector('#m56-project-title'); if (ti) ti.value = this.state.projectTitle;
        this._refreshSidePanels();
        sub.close();
        this.showToast(`📄 Đã tạo khung tranh mới ${nw}×${nh}px!`);
      });
    }

    openSymmetryModal() {
      const tr = NS.paintModules.i18n.tr;
      const esc = NS.paintModules.ui.esc;
      const sub = this._showSubModal('🪞 Thước Đối Xứng & Lưới Căn Bố Cục', `
        <div class="grid grid-cols-2 gap-2">
          ${[['none', 'Tắt đối xứng'], ['vertical', 'Đối xứng dọc'], ['horizontal', 'Đối xứng ngang'], ['quad', 'Tứ giác (4 góc)'], ['kaleidoscope', 'Kính vạn hoa']].map(([id, lb]) => `
            <button type="button" data-m56-sym="${id}" class="py-2 rounded-xl border font-bold cursor-pointer ${this.state.symmetryMode === id ? 'border-rose-400 bg-rose-500/25 text-white' : 'border-zinc-700 bg-zinc-950'}">${esc(tr(lb))}</button>
          `).join('')}
        </div>
        <label class="block space-y-1"><span>${esc(tr('Số trục kính vạn hoa:'))}</span>
          <select id="m56-sym-axes" class="w-full px-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 font-bold">
            ${[6, 8, 12].map((n) => `<option value="${n}" ${this.state.symmetryAxes === n ? 'selected' : ''}>${n} ${esc(tr('trục'))}</option>`).join('')}
          </select>
        </label>
        <div class="flex flex-wrap gap-3 pt-1">
          <label class="inline-flex items-center gap-1.5 cursor-pointer"><input id="m56-sym-grid" type="checkbox" ${this.state.gridVisible ? 'checked' : ''} /><span>${esc(tr('Hiện lưới ô vuông'))}</span></label>
          <label class="inline-flex items-center gap-1.5 cursor-pointer"><input id="m56-sym-thirds" type="checkbox" ${this.state.ruleOfThirds ? 'checked' : ''} /><span>${esc(tr('Lưới quy tắc 1/3 (bố cục bìa)'))}</span></label>
        </div>
      `);
      if (!sub) return;
      sub.body.querySelectorAll('[data-m56-sym]').forEach((b) => b.addEventListener('click', () => {
        this.state.symmetryMode = b.getAttribute('data-m56-sym');
        this.engine.requestFullRender();
        sub.close();
      }));
      sub.body.querySelector('#m56-sym-axes')?.addEventListener('change', (ev) => { this.state.symmetryAxes = Number(ev.target.value) || 8; this.engine.requestFullRender(); });
      sub.body.querySelector('#m56-sym-grid')?.addEventListener('change', (ev) => { this.state.gridVisible = Boolean(ev.target.checked); this.engine.requestFullRender(); });
      sub.body.querySelector('#m56-sym-thirds')?.addEventListener('change', (ev) => { this.state.ruleOfThirds = Boolean(ev.target.checked); this.engine.requestFullRender(); });
    }

    async openFiltersModal() {
      const layer = this.layers.getActiveLayer();
      if (!layer || layer.locked) { this.showToast('⚠️ Lớp hiện tại đang bị khóa!'); return; }
      await this.layers.ensureLayerHydrated(layer);
      const lctx = layer.canvas.getContext('2d');
      const w = this.state.width, h = this.state.height;
      const origData = lctx.getImageData(0, 0, w, h);
      const params = { brightness: 0, contrast: 0, saturation: 0, hueShift: 0, blur: 0, grayscale: false, invert: false };
      let applied = false;

      const tr = NS.paintModules.i18n.tr;
      const esc = NS.paintModules.ui.esc;
      const sub = this._showSubModal('✨ Chỉnh Màu & Làm Mờ Nhanh', `
        <label class="block space-y-0.5"><div class="flex justify-between"><span>${esc(tr('Độ sáng'))}</span><b id="m56-f-br-v">0</b></div><input id="m56-f-br" type="range" min="-100" max="100" value="0" class="w-full accent-amber-400" /></label>
        <label class="block space-y-0.5"><div class="flex justify-between"><span>${esc(tr('Độ tương phản'))}</span><b id="m56-f-ct-v">0</b></div><input id="m56-f-ct" type="range" min="-100" max="100" value="0" class="w-full accent-cyan-400" /></label>
        <label class="block space-y-0.5"><div class="flex justify-between"><span>${esc(tr('Độ rực màu'))}</span><b id="m56-f-st-v">0</b></div><input id="m56-f-st" type="range" min="-100" max="100" value="0" class="w-full accent-emerald-400" /></label>
        <label class="block space-y-0.5"><div class="flex justify-between"><span>${esc(tr('Đổi tông màu'))}</span><b id="m56-f-hu-v">0°</b></div><input id="m56-f-hu" type="range" min="-180" max="180" value="0" class="w-full accent-fuchsia-400" /></label>
        <label class="block space-y-0.5"><div class="flex justify-between"><span>${esc(tr('Làm mờ mịn'))}</span><b id="m56-f-bl-v">0px</b></div><input id="m56-f-bl" type="range" min="0" max="12" value="0" class="w-full accent-sky-400" /></label>
        <div class="flex gap-2">
          <button type="button" id="m56-f-gray" class="flex-1 py-2 rounded-xl border border-zinc-700 bg-zinc-950 font-bold cursor-pointer">⬛ ${esc(tr('Đen trắng'))}</button>
          <button type="button" id="m56-f-inv" class="flex-1 py-2 rounded-xl border border-zinc-700 bg-zinc-950 font-bold cursor-pointer">🌓 ${esc(tr('Đảo màu'))}</button>
        </div>
        <button type="button" id="m56-f-apply" class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">✅ ${esc(tr('Áp dụng lên lớp này'))}</button>
      `);
      if (!sub) return;

      const preview = () => {
        const res = NS.paintModules.filters.applyFiltersToImageData(origData, params);
        lctx.putImageData(res, 0, 0);
        this.engine.requestFullRender();
      };
      const restoreIfCancelled = () => {
        if (!applied) {
          lctx.putImageData(origData, 0, 0);
          this.engine.requestFullRender();
        }
      };
      sub.root.querySelector('#m56-sub-close')?.addEventListener('click', restoreIfCancelled);
      sub.root.addEventListener('click', (ev) => { if (ev.target === sub.root) restoreIfCancelled(); });

      const wireRng = (id, lbl, key, suffix = '') => {
        sub.body.querySelector(id)?.addEventListener('input', (ev) => {
          params[key] = Number(ev.target.value) || 0;
          const l = sub.body.querySelector(lbl); if (l) l.textContent = `${params[key]}${suffix}`;
          preview();
        });
      };
      wireRng('#m56-f-br', '#m56-f-br-v', 'brightness');
      wireRng('#m56-f-ct', '#m56-f-ct-v', 'contrast');
      wireRng('#m56-f-st', '#m56-f-st-v', 'saturation');
      wireRng('#m56-f-hu', '#m56-f-hu-v', 'hueShift', '°');
      wireRng('#m56-f-bl', '#m56-f-bl-v', 'blur', 'px');
      sub.body.querySelector('#m56-f-gray')?.addEventListener('click', (ev) => { params.grayscale = !params.grayscale; ev.currentTarget.classList.toggle('border-emerald-400', params.grayscale); preview(); });
      sub.body.querySelector('#m56-f-inv')?.addEventListener('click', (ev) => { params.invert = !params.invert; ev.currentTarget.classList.toggle('border-amber-400', params.invert); preview(); });
      sub.body.querySelector('#m56-f-apply')?.addEventListener('click', () => {
        applied = true;
        const afterData = lctx.getImageData(0, 0, w, h);
        this.history.pushRectStep(layer.id, { x: 0, y: 0, w, h }, origData, afterData, w * h, 'Chỉnh màu');
        layer.dirty = true;
        this.state.dirty = true;
        this.scheduleAutosave();
        sub.close();
        this.showToast('✨ Đã áp dụng bộ lọc màu!');
      });
    }

    openTextDialog(cx, cy) {
      const tr = NS.paintModules.i18n.tr;
      const esc = NS.paintModules.ui.esc;
      const sub = this._showSubModal('🔤 Chèn Văn Bản Lên Tranh', `
        <textarea id="m56-txt-inp" rows="3" placeholder="${esc(tr('Nhập nội dung chữ muốn chèn...'))}" class="w-full p-2.5 rounded-xl bg-zinc-950 border border-zinc-700 text-sm text-zinc-100 outline-none focus:border-amber-400"></textarea>
        <div class="grid grid-cols-2 gap-2">
          <select id="m56-txt-font" class="px-2.5 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 font-bold">
            <option value="Be Vietnam Pro">Be Vietnam Pro</option>
            <option value="Georgia">Georgia (Chữ truyện)</option>
            <option value="Patrick Hand">Patrick Hand (Viết tay)</option>
            <option value="Arial">Arial</option>
          </select>
          <select id="m56-txt-align" class="px-2.5 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 font-bold">
            <option value="left">${esc(tr('Căn trái'))}</option>
            <option value="center">${esc(tr('Căn giữa'))}</option>
            <option value="right">${esc(tr('Căn phải'))}</option>
          </select>
        </div>
        <button type="button" id="m56-txt-ok" class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">✅ ${esc(tr('Chèn chữ vào tranh'))}</button>
      `);
      if (!sub) return;
      sub.body.querySelector('#m56-txt-inp')?.focus();
      sub.body.querySelector('#m56-txt-ok')?.addEventListener('click', async () => {
        const val = String(sub.body.querySelector('#m56-txt-inp')?.value || '').trim();
        if (!val) return;
        const layer = this.layers.getActiveLayer();
        if (!layer || layer.locked) return;
        await this.layers.ensureLayerHydrated(layer);
        const lctx = layer.canvas.getContext('2d');
        const w = this.state.width, h = this.state.height;
        const before = lctx.getImageData(0, 0, w, h);
        NS.paintModules.tools.drawFormattedText(lctx, val, cx, cy, {
          fontSize: this.state.textSize,
          fontFamily: sub.body.querySelector('#m56-txt-font').value,
          align: sub.body.querySelector('#m56-txt-align').value,
          bold: this.state.textBold,
          italic: this.state.textItalic,
          underline: this.state.textUnderline,
          color: this.state.primaryColor,
          bgColor: this.state.secondaryColor,
          bgTransparent: this.state.textBgTransparent,
          outline: this.state.textOutline,
          outlineColor: this.state.textOutlineColor,
        });
        const after = lctx.getImageData(0, 0, w, h);
        this.history.pushRectStep(layer.id, { x: 0, y: 0, w, h }, before, after, w * h, 'Chèn chữ');
        layer.dirty = true;
        this.state.dirty = true;
        this.engine.requestFullRender();
        this.scheduleAutosave();
        sub.close();
      });
    }

    openResizeModal() {
      const tr = NS.paintModules.i18n.tr;
      const esc = NS.paintModules.ui.esc;
      const maxDim = this.state.budget.maxDim;
      const sub = this._showSubModal('📐 Đổi Kích Thước Khung Tranh', `
        <div class="grid grid-cols-2 gap-2">
          <label class="block space-y-1"><span>${esc(tr('Chiều rộng (px)'))}</span><input id="m56-rs-w" type="number" min="64" max="${maxDim}" value="${this.state.width}" class="w-full px-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 font-mono" /></label>
          <label class="block space-y-1"><span>${esc(tr('Chiều cao (px)'))}</span><input id="m56-rs-h" type="number" min="64" max="${maxDim}" value="${this.state.height}" class="w-full px-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 font-mono" /></label>
        </div>
        <label class="inline-flex items-center gap-2 cursor-pointer"><input id="m56-rs-resample" type="checkbox" checked class="accent-cyan-400" /><span>${esc(tr('Co giãn toàn bộ nét vẽ theo khung mới (bỏ tích = chỉ mở rộng giấy)'))}</span></label>
        <button type="button" id="m56-rs-ok" class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">✅ ${esc(tr('Áp dụng kích thước mới'))}</button>
      `);
      if (!sub) return;
      sub.body.querySelector('#m56-rs-ok')?.addEventListener('click', async () => {
        const nw = Math.max(64, Math.min(maxDim, Number(sub.body.querySelector('#m56-rs-w').value) || this.state.width));
        const nh = Math.max(64, Math.min(maxDim, Number(sub.body.querySelector('#m56-rs-h').value) || this.state.height));
        const resample = Boolean(sub.body.querySelector('#m56-rs-resample').checked);
        await this.layers.transformAllLayers('resize', { width: nw, height: nh, resample });
        this.engine.invalidateLayerCaches();
        this.engine.fitCanvasToViewport();
        this._refreshLayersPanelOnly();
        sub.close();
        this.showToast(`📐 Đã đổi khung tranh thành ${nw}×${nh}px!`);
      });
    }

    async openTimelapseModal() {
      const frames = await NS.paintModules.timelapse.loadFrames(this.state.projectId);
      const tr = NS.paintModules.i18n.tr;
      const esc = NS.paintModules.ui.esc;
      if (!frames.length) {
        this.showToast('🎬 Hãy vẽ thêm vài nét để hệ thống tự ghi lại quá trình vẽ!', 2400);
        return;
      }
      const sub = this._showSubModal(`🎬 Phát Lại Quá Trình Vẽ (${frames.length} khung)`, `
        <div class="rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center p-2">
          <canvas id="m56-tl-cv" class="max-w-full max-h-[48dvh] rounded-lg"></canvas>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <button type="button" id="m56-tl-play" class="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer">▶️ ${esc(tr('Phát'))}</button>
            <select id="m56-tl-spd" class="px-2 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 font-bold">
              <option value="2">1×</option><option value="4" selected>2×</option><option value="8">4×</option><option value="16">8×</option>
            </select>
          </div>
          <button type="button" id="m56-tl-webm" class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer">💾 ${esc(tr('Tải video ngắn'))}</button>
        </div>
      `, 'max-w-2xl');
      if (!sub) return;
      const cv = sub.body.querySelector('#m56-tl-cv');
      let idx = 0, playing = true, timer = null;
      const drawIdx = async (i) => {
        const fr = frames[i];
        if (!fr) return;
        const bmp = await createImageBitmap(fr.blob);
        cv.width = bmp.width; cv.height = bmp.height;
        cv.getContext('2d').drawImage(bmp, 0, 0);
        bmp.close();
      };
      const tick = async () => {
        if (!playing || !document.body.contains(cv)) return;
        await drawIdx(idx);
        idx = (idx + 1) % frames.length;
        const fps = Number(sub.body.querySelector('#m56-tl-spd')?.value || 4) * 2;
        timer = setTimeout(tick, Math.round(1000 / fps));
      };
      tick();
      sub.body.querySelector('#m56-tl-play')?.addEventListener('click', () => {
        playing = !playing;
        if (playing) tick();
      });
      sub.body.querySelector('#m56-tl-webm')?.addEventListener('click', async () => {
        const res = await NS.paintModules.timelapse.exportWebmVideo(frames, 8);
        if (res.ok && res.blob) this._downloadBlob(res.blob, `${this._safeName()}_timelapse.webm`);
        else this.showToast(`⚠️ ${res.reason}`, 3000);
      });
      sub.root.querySelector('#m56-sub-close')?.addEventListener('click', () => { playing = false; clearTimeout(timer); });
    }

    openExportAndBridgeModal() {
      const tr = NS.paintModules.i18n.tr;
      const esc = NS.paintModules.ui.esc;
      const sub = this._showSubModal('📤 Nhập / Xuất Ảnh & Kết Nối Ứng Dụng', `
        <div class="space-y-2">
          <div class="font-bold text-cyan-300">⬇️ ${esc(tr('Tải tranh về máy'))}</div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button type="button" data-m56-exp="png" class="py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold cursor-pointer">PNG (Rõ nét)</button>
            <button type="button" data-m56-exp="jpg" class="py-2 rounded-xl bg-sky-700 hover:bg-sky-600 text-white font-bold cursor-pointer">JPG (Nhẹ)</button>
            <button type="button" data-m56-exp="webp" class="py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white font-bold cursor-pointer">WebP</button>
            <button type="button" data-m56-exp="bipaint" class="py-2 rounded-xl bg-indigo-700 hover:bg-indigo-600 text-white font-bold cursor-pointer">.bipaint (${esc(tr('Đủ lớp'))})</button>
          </div>
          <label class="inline-flex items-center gap-1.5 text-[11px] cursor-pointer"><input id="m56-exp-trans" type="checkbox" ${this.state.bgType === 'transparent' ? 'checked' : ''} class="accent-cyan-400" /><span>${esc(tr('Giữ nền trong suốt khi xuất PNG / WebP'))}</span></label>
        </div>

        <div class="pt-2 border-t border-zinc-800 space-y-2">
          <div class="font-bold text-amber-300">📂 ${esc(tr('Nhập ảnh hoặc dự án từ máy'))}</div>
          <label class="w-full py-2.5 rounded-xl border border-zinc-700 bg-zinc-950 hover:border-amber-400 text-center font-bold block cursor-pointer">
            🖼️ ${esc(tr('Chọn ảnh PNG / JPG / WebP / SVG hoặc tệp .bipaint'))}
            <input id="m56-imp-file" type="file" accept="image/*,.svg,.bipaint,.json" class="hidden" />
          </label>
        </div>

        <div class="pt-2 border-t border-zinc-800 space-y-2">
          <div class="font-bold text-emerald-300">🔗 ${esc(tr('Gửi trực tiếp sang công cụ khác trong Bi Novel Studio'))}</div>
          <label class="inline-flex items-center gap-1.5 text-[11px] cursor-pointer"><input id="m56-bridge-rmwhite" type="checkbox" checked class="accent-emerald-400" /><span>${esc(tr('Tách nền trắng để ghép mượt lên trang vở viết tay'))}</span></label>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button type="button" id="m56-bridge-mod54" class="py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold cursor-pointer">✍️ ${esc(tr('Gửi sang ĐăngLườiChépTay'))}</button>
            <button type="button" id="m56-bridge-cover" class="py-2.5 px-3 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-bold cursor-pointer">📖 ${esc(tr('Chèn làm ảnh bìa / minh họa truyện'))}</button>
          </div>
        </div>
      `, 'max-w-xl');
      if (!sub) return;

      sub.body.querySelectorAll('[data-m56-exp]').forEach((b) => {
        b.addEventListener('click', async () => {
          const fmt = b.getAttribute('data-m56-exp');
          const keepTrans = Boolean(sub.body.querySelector('#m56-exp-trans')?.checked);
          if (fmt === 'bipaint') {
            const { blob, ext } = await NS.paintModules.vault.exportProjectArchiveBlob(this.state, this.layers);
            this._downloadBlob(blob, `${this._safeName()}.${ext}`);
            this.showToast(`💾 Đã xuất tệp dự án .${ext}!`);
            return;
          }
          const flat = this.layers.renderFlattened(!keepTrans || fmt === 'jpg');
          const mime = fmt === 'jpg' ? 'image/jpeg' : (fmt === 'webp' ? 'image/webp' : 'image/png');
          const blob = await new Promise((res) => flat.toBlob((bl) => res(bl), mime, 0.92));
          flat.width = 0; flat.height = 0;
          if (blob) {
            this._downloadBlob(blob, `${this._safeName()}.${fmt}`);
            this.showToast(`⬇️ Đã tải ảnh .${fmt.toUpperCase()}!`);
          }
        });
      });

      sub.body.querySelector('#m56-imp-file')?.addEventListener('change', async (ev) => {
        const f = ev.target.files?.[0];
        if (!f) return;
        if (f.name.endsWith('.bipaint') || f.name.endsWith('.json')) {
          await NS.paintModules.vault.importProjectArchiveFile(f, this.state, this.layers, this.history);
          this.engine.invalidateLayerCaches();
          this.engine.fitCanvasToViewport();
          this._refreshSidePanels();
          sub.close();
          this.showToast('✅ Đã nhập tệp dự án .bipaint!');
        } else {
          const cv = await NS.paintModules.clipboard.blobToCanvas(f);
          if (cv) { this.engine.startFloatingImage(cv, 'import'); sub.close(); }
        }
      });

      // Cầu nối 1: Gửi sang Mod 54 ĐăngLườiChépTay (Dehydrate-Before-Allocate theo đồng thuận Vòng 5!)
      sub.body.querySelector('#m56-bridge-mod54')?.addEventListener('click', async () => {
        const rmWhite = Boolean(sub.body.querySelector('#m56-bridge-rmwhite')?.checked);
        const flat = this.layers.renderFlattened(!rmWhite, rmWhite);
        const w = flat.width, h = flat.height;
        const title = this.state.projectTitle;
        const blob = await new Promise((res) => flat.toBlob((bl) => res(bl), 'image/png'));
        flat.width = 0; flat.height = 0;
        sub.close();
        // Lưu dự án -> Xả cạn 100% Canvas Paint về 0×0 -> Phát bi:mod56-dehydrated -> Mở Mod 54!
        await this.close();
        if (blob) {
          global.dispatchEvent(new CustomEvent('bi:mod54:attach-drawing', { detail: { blob, width: w, height: h, title } }));
          if (typeof NS.dangLuoiChepTay?.open === 'function') NS.dangLuoiChepTay.open();
          else if (typeof NS.dangLuoiChepTay?.openStudio === 'function') NS.dangLuoiChepTay.openStudio();
        }
      });

      // Cầu nối 2: Chèn làm ảnh bìa / minh họa truyện
      sub.body.querySelector('#m56-bridge-cover')?.addEventListener('click', async () => {
        const flat = this.layers.renderFlattened(true);
        const dataUrl = flat.toDataURL('image/webp', 0.9);
        const blob = await new Promise((res) => flat.toBlob((bl) => res(bl), 'image/webp', 0.9));
        flat.width = 0; flat.height = 0;
        try {
          global.dispatchEvent(new CustomEvent('bi:novel:attach-illustration', {
            detail: { blob, dataUrl, title: this.state.projectTitle, width: this.state.width, height: this.state.height },
          }));
          // Lưu thêm vào kho ảnh bìa nếu có
          const existing = JSON.parse(global.localStorage?.getItem?.('noir_mode6_cover_gallery_v1') || '[]');
          if (Array.isArray(existing)) {
            existing.unshift({ id: `paint_${Date.now()}`, name: `${this.state.projectTitle} (Paint)`, dataUrl, createdAt: Date.now() });
            global.localStorage?.setItem?.('noir_mode6_cover_gallery_v1', JSON.stringify(existing.slice(0, 24)));
          }
        } catch (_e) {}
        sub.close();
        this.showToast('📖 Đã gửi tranh vào kho ảnh bìa & minh họa truyện!', 2800);
      });
    }

    openCopyFallbackModal(blob) {
      const url = URL.createObjectURL(blob);
      const sub = this._showSubModal('📑 Sao Chép Hình Ảnh (Nhấn Giữ / Chuột Phải)', `
        <div class="text-zinc-300">Trình duyệt đang giới hạn sao chép tự động — bạn hãy nhấn giữ (hoặc chuột phải) vào ảnh bên dưới rồi chọn <b>Sao chép hình ảnh</b>:</div>
        <div class="p-2 rounded-xl bg-zinc-950 border border-zinc-800 flex justify-center"><img src="${url}" class="max-h-[45dvh] rounded-lg" /></div>
      `);
      sub?.root?.querySelector('#m56-sub-close')?.addEventListener('click', () => URL.revokeObjectURL(url));
    }

    triggerLocalImageImport() {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*';
      inp.onchange = async () => {
        const f = inp.files?.[0];
        if (!f) return;
        const cv = await NS.paintModules.clipboard.blobToCanvas(f);
        if (cv) this.engine.startFloatingImage(cv, 'paste');
      };
      inp.click();
    }

    _safeName() {
      return String(this.state?.projectTitle || 'BiPaint').replace(/[^a-zA-Z0-9À-ỹ_-]+/g, '_').slice(0, 48) || 'BiPaint';
    }

    _downloadBlob(blob, filename) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
  }

  const controller = new Mod56PaintStudioController();
  NS.paintStudio = controller;
  NS.mod56 = controller;
  global.Mod56PaintStudio = controller;

  if (typeof NS.registerModule === 'function') {
    NS.registerModule('mod56', controller);
  }
})(typeof window !== 'undefined' ? window : globalThis);
