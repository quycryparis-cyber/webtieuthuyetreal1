/**
 * ============================================================================
 * 🎨 MOD 56 — PAINT STUDIO: TRẠNG THÁI & QUỸ RAM ĐỘNG <= 65% TRẦN 1/12 (v223)
 * (modules/paint/paintState.js)
 * ============================================================================
 */
(function initBiPaintState(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const Paint = (NS.paintModules = NS.paintModules || {});
  const MB = 1024 * 1024;
  const RECENT_COLORS_KEY = 'bi_paint_recent_colors_v1';

  const MS_PAINT_PALETTE = Object.freeze([
    '#000000', '#464646', '#787878', '#990030', '#ed1c24', '#ff7f27', '#fff200',
    '#22b14c', '#00a2e8', '#3f48cc', '#a349a4', '#b97a57', '#ffaec9', '#ffc90e',
    '#ffffff', '#dcdcdc', '#b4b4b4', '#880015', '#ff4d6d', '#ffa94d', '#efe4b0',
    '#b5e61d', '#99d9ea', '#7092be', '#c8bfe7', '#d9a066', '#ffd6e0', '#fff7cc',
  ]);

  function computeDevicePaintBudget() {
    const gov = NS.ramGovernor || global.BiRamGovernor || null;
    const ua = String(global.navigator?.userAgent || '');
    const isIOS = gov ? Boolean(gov.isIOS) : /iPhone|iPad|iPod/i.test(ua);
    const isMobile = gov ? Boolean(gov.isMobile) : (isIOS || /Android|Mobile/i.test(ua));
    const ramGB = Number(gov?.deviceRamGB || global.navigator?.deviceMemory || (isMobile ? 4 : 8));
    const hardLimitMB = gov?.hardLimitBytes
      ? Math.round(gov.hardLimitBytes / MB)
      : Math.floor(Math.min((ramGB * 1024) / 12, isIOS ? 260 : isMobile ? 384 : 1365));

    // Ma trận 4 phân khúc đồng thuận Vòng 4 & 5: ngân sách Mod 56 <= 65% quỹ 1/12 RAM!
    if (isIOS) {
      return { tier: 'ios', hardLimitMB, budgetMB: Math.min(165, Math.round(hardLimitMB * 0.65)), maxDim: 1536, undoBudgetMB: 35 };
    }
    if (isMobile || ramGB <= 4) {
      return { tier: 'mobile_4g', hardLimitMB, budgetMB: Math.min(210, Math.round(hardLimitMB * 0.65)), maxDim: 2048, undoBudgetMB: 45 };
    }
    if (ramGB <= 10) {
      return { tier: 'pc_8g', hardLimitMB, budgetMB: Math.min(440, Math.round(hardLimitMB * 0.65)), maxDim: 3072, undoBudgetMB: 110 };
    }
    return { tier: 'pc_16g', hardLimitMB, budgetMB: Math.min(880, Math.round(hardLimitMB * 0.65)), maxDim: 4096, undoBudgetMB: 220 };
  }

  function estimateLayerBytes(w, h) {
    // M_layer ≈ 1.5 * W * H * 4 = 6 * W * H (tính cả GPU backing store trình duyệt)
    return Math.max(65536, Math.round(6 * Math.max(16, w) * Math.max(16, h)));
  }

  function computeMaxLayersForSize(w, h, budgetObj = null) {
    const b = budgetObj || computeDevicePaintBudget();
    const layerBytes = estimateLayerBytes(w, h);
    const budgetBytes = b.budgetMB * MB;
    const undoBytes = b.undoBudgetMB * MB;
    const overheadBytes = 4 * layerBytes; // Display + Below + Above + Live
    const rawMax = Math.floor((budgetBytes - undoBytes - overheadBytes) / layerBytes);
    return Math.max(3, Math.min(32, rawMax));
  }

  class PaintStateStore {
    constructor() {
      this._listeners = new Map();
      this.budget = computeDevicePaintBudget();
      this.projectId = '';
      this.projectTitle = Paint.i18n?.tr?.('Bản vẽ mới') || 'Bản vẽ mới';
      this.width = this.budget.tier === 'ios' ? 1024 : 1080;
      this.height = this.budget.tier === 'ios' ? 768 : 1080;
      this.bgType = 'white'; // 'white' | 'transparent' | 'grid' | 'color'
      this.bgColor = '#ffffff';

      // Công cụ & Cọ
      this.tool = 'brush'; // brush | pencil | eraser | fill | eyedropper | select_rect | select_lasso | shape | text | crop | pan
      this.brushType = 'ballpoint';
      this.brushSize = 8;
      this.brushOpacity = 1.0;
      this.eraserHard = false;
      this.eraserUseBrush = false;
      this.stabilizer = this.budget.tier === 'ios' || this.budget.tier === 'mobile_4g' ? 35 : 22; // 0..100%
      this.quickShapeEnabled = true;

      // Màu sắc
      this.primaryColor = '#1e293b';
      this.secondaryColor = '#ffffff';
      this.recentColors = this._loadRecentColors();

      // Đổ màu thông minh
      this.fillTolerance = 24; // 0..100
      this.fillExpand = 1; // 0 | 1 | 2 px
      this.fillSampleAll = true;
      this.fillUseReference = true;

      // Hình khối & Văn bản & Chọn vùng
      this.shapeType = 'rect';
      this.shapeMode = 'stroke'; // stroke | fill | both
      this.shapeDashed = false;
      this.shapeLockRatio = false;
      this.selectTransparentBg = false;
      this.textFont = 'Be Vietnam Pro';
      this.textSize = 36;
      this.textBold = true;
      this.textItalic = false;
      this.textUnderline = false;
      this.textAlign = 'left';
      this.textBgTransparent = true;
      this.textOutline = false;
      this.textOutlineColor = '#ffffff';

      // Đối xứng & Lưới
      this.symmetryMode = 'none'; // none | vertical | horizontal | quad | kaleidoscope
      this.symmetryAxes = 8; // 6 | 8 | 12
      this.symmetryMirror = true;
      this.symmetryCx = 0.5; // normalized 0..1
      this.symmetryCy = 0.5;
      this.gridVisible = false;
      this.gridSize = 32;
      this.ruleOfThirds = false;
      this.pixelGridAuto = true;

      // Viewport Zoom / Pan / Rotate
      this.zoom = 1.0;
      this.panX = 0;
      this.panY = 0;
      this.rotationRad = 0;
      this.lockRotation = false;

      // Reference Window & Timelapse
      this.referenceOpen = false;
      this.referenceDataUrl = '';
      this.timelapseEnabled = true;
      this.totalStrokes = 0;
      this.dirty = false;
      this.lastSavedAt = 0;
    }

    _loadRecentColors() {
      try {
        const raw = global.localStorage?.getItem?.(RECENT_COLORS_KEY);
        const arr = raw ? JSON.parse(raw) : null;
        if (Array.isArray(arr) && arr.length) return arr.slice(0, 16);
      } catch (_e) {}
      return ['#1e293b', '#ef4444', '#f59e0b', '#10b981', '#0ea5e9', '#6366f1', '#ec4899', '#ffffff'];
    }

    pushRecentColor(hex) {
      const clean = String(hex || '').trim().toLowerCase();
      if (!/^#[0-9a-f]{6}$/i.test(clean)) return;
      this.recentColors = [clean, ...this.recentColors.filter((c) => c.toLowerCase() !== clean)].slice(0, 16);
      try { global.localStorage?.setItem?.(RECENT_COLORS_KEY, JSON.stringify(this.recentColors)); } catch (_e) {}
      this.emit('color', { primaryColor: this.primaryColor, recentColors: this.recentColors });
    }

    setPrimaryColor(hex) {
      if (!hex) return;
      this.primaryColor = hex;
      this.pushRecentColor(hex);
    }

    swapColors() {
      const tmp = this.primaryColor;
      this.primaryColor = this.secondaryColor;
      this.secondaryColor = tmp;
      this.emit('color', { primaryColor: this.primaryColor, secondaryColor: this.secondaryColor });
    }

    refreshBudget() {
      this.budget = computeDevicePaintBudget();
      return this.budget;
    }

    getMaxLayers() {
      return computeMaxLayersForSize(this.width, this.height, this.budget);
    }

    estimateTotalBytes(layerCount) {
      const per = estimateLayerBytes(this.width, this.height);
      return (layerCount + 4) * per;
    }

    on(event, fn) {
      if (!this._listeners.has(event)) this._listeners.set(event, new Set());
      this._listeners.get(event).add(fn);
      return () => this._listeners.get(event)?.delete(fn);
    }

    emit(event, payload) {
      const set = this._listeners.get(event);
      if (!set) return;
      for (const fn of set) {
        try { fn(payload); } catch (_e) {}
      }
    }

    set(patch = {}, eventName = 'change') {
      Object.assign(this, patch);
      this.emit(eventName, patch);
      if (eventName !== 'change') this.emit('change', patch);
    }
  }

  Paint.stateUtils = Object.freeze({
    MS_PAINT_PALETTE,
    computeDevicePaintBudget,
    estimateLayerBytes,
    computeMaxLayersForSize,
    PaintStateStore,
  });
})(typeof window !== 'undefined' ? window : globalThis);
