/**
 * ============================================================================
 * 🎨 MOD 56 — PAINT STUDIO: ĐỘNG CƠ 60FPS DIRTY-RECT & COMPOSITOR (v223)
 * (modules/paint/paintEngine.js)
 * ============================================================================
 * - 3 tầng bộ đệm: Below-Active Cache, Active + Live Stroke Buffer, Above-Active Cache
 * - Dirty-Rect Rendering + rAF throttling giữ 60fps trên khung 2048×2048
 * - Floating Transform Session (cho Dán ảnh Clipboard & Vùng chọn chữ nhật / Lasso)
 * - Khóa tích hợp RamGovernor (`acquire`, `release`, `bi:ram-pressure`, `bi:mod56-dehydrated`)
 * ============================================================================
 */
(function initBiPaintEngine(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const Paint = (NS.paintModules = NS.paintModules || {});

  function clampRect(r, maxW, maxH) {
    const x = Math.max(0, Math.floor(r.x));
    const y = Math.max(0, Math.floor(r.y));
    const x2 = Math.min(maxW, Math.ceil(r.x + r.w));
    const y2 = Math.min(maxH, Math.ceil(r.y + r.h));
    return { x, y, w: Math.max(0, x2 - x), h: Math.max(0, y2 - y) };
  }

  class PaintCanvasEngine {
    constructor(state, layers, history) {
      this.state = state;
      this.layers = layers;
      this.history = history;

      this.viewportEl = null;
      this.displayCanvas = null;
      this.overlayCanvas = null;

      // 3 tầng đệm Offscreen/Canvas
      this.belowCache = document.createElement('canvas');
      this.aboveCache = document.createElement('canvas');
      this.liveBuffer = document.createElement('canvas');
      this.composedCanvas = document.createElement('canvas');
      this._cachesDirty = true;

      // Phiên vẽ đang chạy
      this._strokeActive = false;
      this._strokePoints = [];
      this._stabilizer = null;
      this._strokeDirtyRect = null;
      this._strokeBeforeRect = null;
      this._quickShapeTimer = null;
      this._quickShapeLocked = null;
      this._lastMoveTs = 0;

      // Phiên vẽ hình khối / cắt / chọn vùng / khung nổi biến đổi (Paste / Selection)
      this.shapePreview = null; // { x0, y0, x1, y1, constrainRatio }
      this.selection = null;    // { kind: 'rect'|'lasso', rect, points }
      this.floatingSession = null; // { canvas, x, y, w, h, rotation, flipH, flipV, sourceKind }
      this.cropRect = null;
      this.eyedropperLoupe = null; // { screenX, screenY, canvasX, canvasY, hex }
      this.cursorPreview = null;   // { x, y }

      this._rafId = 0;
      this._pendingDirtyRect = null;
      this._fullRepaintNeeded = true;
      this._ramPressureHandler = null;
      this._onStrokeCommittedCb = null;
    }

    mount(viewportEl, displayCanvas, overlayCanvas) {
      this.viewportEl = viewportEl;
      this.displayCanvas = displayCanvas;
      this.overlayCanvas = overlayCanvas;
      this._syncInternalBufferSizes();
      this.resizeDisplayToViewport();
      this.fitCanvasToViewport();
      this._bindRamPressure();
      this.requestFullRender();
    }

    _bindRamPressure() {
      if (this._ramPressureHandler) return;
      this._ramPressureHandler = async () => {
        try {
          Paint.brushes.clearBrushStampCache();
          await this.layers.dehydrateHiddenLayers();
          await this.history.compressForRamPressure();
          this._cachesDirty = true;
          this.requestFullRender();
        } catch (_e) {}
      };
      global.addEventListener('bi:ram-pressure', this._ramPressureHandler);
    }

    _syncInternalBufferSizes() {
      const w = this.state.width;
      const h = this.state.height;
      [this.belowCache, this.aboveCache, this.liveBuffer, this.composedCanvas].forEach((cv) => {
        if (cv.width !== w || cv.height !== h) {
          cv.width = w;
          cv.height = h;
        }
      });
      this._cachesDirty = true;
      const gov = NS.ramGovernor || global.BiRamGovernor;
      gov?.forceAcquire?.('mod56_paint_core', 'mod56_paint', this.state.estimateTotalBytes(this.layers.layers.length));
    }

    resizeDisplayToViewport() {
      if (!this.viewportEl || !this.displayCanvas || !this.overlayCanvas) return;
      const rect = this.viewportEl.getBoundingClientRect();
      const dpr = Math.min(2, global.devicePixelRatio || 1);
      const vw = Math.max(200, Math.round(rect.width));
      const vh = Math.max(200, Math.round(rect.height));
      if (this.displayCanvas.width !== Math.round(vw * dpr) || this.displayCanvas.height !== Math.round(vh * dpr)) {
        this.displayCanvas.width = Math.round(vw * dpr);
        this.displayCanvas.height = Math.round(vh * dpr);
        this.overlayCanvas.width = Math.round(vw * dpr);
        this.overlayCanvas.height = Math.round(vh * dpr);
      }
      this._displayCssW = vw;
      this._displayCssH = vh;
      this._dpr = dpr;
      this.requestFullRender();
    }

    fitCanvasToViewport() {
      const vw = this._displayCssW || this.viewportEl?.clientWidth || 800;
      const vh = this._displayCssH || this.viewportEl?.clientHeight || 600;
      const pad = vw < 640 ? 22 : 48;
      const scale = Math.min((vw - pad) / this.state.width, (vh - pad) / this.state.height, 1.0);
      this.state.zoom = Math.max(0.1, Math.min(16, Number(scale.toFixed(3))));
      this.state.panX = 0;
      this.state.panY = 0;
      this.state.rotationRad = 0;
      this.state.emit('viewport', { zoom: this.state.zoom });
      this.requestFullRender();
    }

    screenToCanvas(clientX, clientY) {
      const rect = this.displayCanvas.getBoundingClientRect();
      const sx = clientX - rect.left - rect.width / 2 - this.state.panX;
      const sy = clientY - rect.top - rect.height / 2 - this.state.panY;
      const cosR = Math.cos(-this.state.rotationRad);
      const sinR = Math.sin(-this.state.rotationRad);
      const rx = sx * cosR - sy * sinR;
      const ry = sx * sinR + sy * cosR;
      return {
        x: rx / this.state.zoom + this.state.width / 2,
        y: ry / this.state.zoom + this.state.height / 2,
      };
    }

    canvasToScreen(cx, cy) {
      const vw = this._displayCssW || this.displayCanvas?.clientWidth || 800;
      const vh = this._displayCssH || this.displayCanvas?.clientHeight || 600;
      const dx = (cx - this.state.width / 2) * this.state.zoom;
      const dy = (cy - this.state.height / 2) * this.state.zoom;
      const cosR = Math.cos(this.state.rotationRad);
      const sinR = Math.sin(this.state.rotationRad);
      return {
        x: vw / 2 + this.state.panX + (dx * cosR - dy * sinR),
        y: vh / 2 + this.state.panY + (dx * sinR + dy * cosR),
      };
    }

    invalidateLayerCaches() {
      this._cachesDirty = true;
      this.requestFullRender();
    }

    requestFullRender() {
      this._fullRepaintNeeded = true;
      this._scheduleRaf();
    }

    requestDirtyRender(rect) {
      if (!rect) return this.requestFullRender();
      if (!this._pendingDirtyRect) {
        this._pendingDirtyRect = { ...rect };
      } else {
        const minX = Math.min(this._pendingDirtyRect.x, rect.x);
        const minY = Math.min(this._pendingDirtyRect.y, rect.y);
        const maxX = Math.max(this._pendingDirtyRect.x + this._pendingDirtyRect.w, rect.x + rect.w);
        const maxY = Math.max(this._pendingDirtyRect.y + this._pendingDirtyRect.h, rect.y + rect.h);
        this._pendingDirtyRect = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
      }
      this._scheduleRaf();
    }

    _scheduleRaf() {
      if (this._rafId) return;
      this._rafId = global.requestAnimationFrame(() => {
        this._rafId = 0;
        this._renderFrame();
      });
    }

    _rebuildLayerCaches() {
      const w = this.state.width;
      const h = this.state.height;
      const activeIdx = this.layers.getActiveIndex();
      const bctx = this.belowCache.getContext('2d');
      bctx.clearRect(0, 0, w, h);
      Paint.layers.drawPaperBackground(bctx, w, h, this.state.bgType, this.state.bgColor);
      if (activeIdx > 0) {
        this.layers.compositeRange(bctx, 0, activeIdx - 1);
      }
      const actx = this.aboveCache.getContext('2d');
      actx.clearRect(0, 0, w, h);
      if (activeIdx + 1 < this.layers.layers.length) {
        this.layers.compositeRange(actx, activeIdx + 1, this.layers.layers.length - 1);
      }
      this._cachesDirty = false;
    }

    _renderFrame() {
      if (!this.displayCanvas || !this.overlayCanvas) return;
      this._syncInternalBufferSizes();
      if (this._cachesDirty) this._rebuildLayerCaches();

      const w = this.state.width;
      const h = this.state.height;
      const cctx = this.composedCanvas.getContext('2d');
      const dirty = this._fullRepaintNeeded ? { x: 0, y: 0, w, h } : clampRect(this._pendingDirtyRect || { x: 0, y: 0, w, h }, w, h);
      this._fullRepaintNeeded = false;
      this._pendingDirtyRect = null;

      if (dirty.w > 0 && dirty.h > 0) {
        cctx.save();
        cctx.beginPath();
        cctx.rect(dirty.x, dirty.y, dirty.w, dirty.h);
        cctx.clip();
        cctx.clearRect(dirty.x, dirty.y, dirty.w, dirty.h);

        // 1. Lớp đệm dưới
        cctx.drawImage(this.belowCache, dirty.x, dirty.y, dirty.w, dirty.h, dirty.x, dirty.y, dirty.w, dirty.h);

        // 2. Lớp đang thao tác + Live Stroke Buffer
        const activeIdx = this.layers.getActiveIndex();
        const activeLayer = this.layers.getActiveLayer();
        const hasLive = this._strokeActive || Boolean(this.shapePreview);
        const liveIsEraser = this.state.tool === 'eraser';
        if (activeLayer) {
          this.layers.compositeRange(cctx, activeIdx, activeIdx, hasLive ? this.liveBuffer : null, activeLayer.id, liveIsEraser);
        }

        // 3. Khung nổi biến đổi (Dán ảnh Clipboard / Vùng chọn đang kéo)
        if (this.floatingSession?.canvas) {
          const fs = this.floatingSession;
          cctx.save();
          cctx.translate(fs.x + fs.w / 2, fs.y + fs.h / 2);
          if (fs.rotation) cctx.rotate(fs.rotation);
          cctx.scale(fs.flipH ? -1 : 1, fs.flipV ? -1 : 1);
          cctx.drawImage(fs.canvas, -fs.w / 2, -fs.h / 2, fs.w, fs.h);
          cctx.restore();
        }

        // 4. Lớp đệm trên
        cctx.drawImage(this.aboveCache, dirty.x, dirty.y, dirty.w, dirty.h, dirty.x, dirty.y, dirty.w, dirty.h);
        cctx.restore();
      }

      // Vẽ ra Viewport Display Canvas (áp ma trận Zoom/Pan/Rotate + nền ca-rô trong suốt)
      const dctx = this.displayCanvas.getContext('2d');
      const dpr = this._dpr || 1;
      const vw = this._displayCssW || this.displayCanvas.width / dpr;
      const vh = this._displayCssH || this.displayCanvas.height / dpr;
      dctx.save();
      dctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dctx.clearRect(0, 0, vw, vh);
      dctx.translate(vw / 2 + this.state.panX, vh / 2 + this.state.panY);
      if (this.state.rotationRad) dctx.rotate(this.state.rotationRad);
      dctx.scale(this.state.zoom, this.state.zoom);
      dctx.translate(-w / 2, -h / 2);

      // Nền ca-rô biểu thị vùng trong suốt
      dctx.fillStyle = '#1e293b';
      dctx.fillRect(-2, -2, w + 4, h + 4);
      if (this.state.bgType === 'transparent') {
        const sq = Math.max(8, Math.round(16 / Math.max(0.25, this.state.zoom)));
        dctx.fillStyle = '#e2e8f0';
        dctx.fillRect(0, 0, w, h);
        dctx.fillStyle = '#cbd5e1';
        for (let cy = 0; cy < h; cy += sq) {
          for (let cx = ((cy / sq) % 2) * sq; cx < w; cx += sq * 2) {
            dctx.fillRect(cx, cy, Math.min(sq, w - cx), Math.min(sq, h - cy));
          }
        }
      }
      dctx.imageSmoothingEnabled = this.state.zoom < 4.0;
      dctx.drawImage(this.composedCanvas, 0, 0);
      dctx.restore();

      // Vẽ lớp UI Overlay (Lưới, Đối xứng, Vùng chọn, Khung nổi, Kính lúp hút màu, Vòng cọ)
      this._renderOverlay(vw, vh, dpr);
    }

    _renderOverlay(vw, vh, dpr) {
      const octx = this.overlayCanvas.getContext('2d');
      octx.save();
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);
      octx.clearRect(0, 0, vw, vh);

      const toScreen = (cx, cy) => this.canvasToScreen(cx, cy);
      Paint.symmetry.drawSymmetryAndGridOverlay(octx, this.state, toScreen);

      // Đường viền vùng chọn (Selection / Lasso)
      if (this.selection) {
        octx.save();
        octx.strokeStyle = '#38bdf8';
        octx.lineWidth = 1.6;
        octx.setLineDash([6, 4]);
        octx.beginPath();
        if (this.selection.kind === 'rect' && this.selection.rect) {
          const r = this.selection.rect;
          const p0 = toScreen(r.x, r.y);
          const p1 = toScreen(r.x + r.w, r.y);
          const p2 = toScreen(r.x + r.w, r.y + r.h);
          const p3 = toScreen(r.x, r.y + r.h);
          octx.moveTo(p0.x, p0.y); octx.lineTo(p1.x, p1.y); octx.lineTo(p2.x, p2.y); octx.lineTo(p3.x, p3.y); octx.closePath();
        } else if (this.selection.points?.length > 1) {
          const pts = this.selection.points;
          const s0 = toScreen(pts[0].x, pts[0].y);
          octx.moveTo(s0.x, s0.y);
          for (let i = 1; i < pts.length; i += 1) {
            const sp = toScreen(pts[i].x, pts[i].y);
            octx.lineTo(sp.x, sp.y);
          }
          octx.closePath();
        }
        octx.stroke();
        octx.restore();
      }

      // Khung nổi biến đổi (8 tay cầm + tay cầm xoay phía trên)
      if (this.floatingSession) {
        const fs = this.floatingSession;
        const p0 = toScreen(fs.x, fs.y);
        const p2 = toScreen(fs.x + fs.w, fs.y + fs.h);
        const bw = p2.x - p0.x;
        const bh = p2.y - p0.y;
        octx.save();
        octx.strokeStyle = '#10b981';
        octx.lineWidth = 2;
        octx.setLineDash([5, 4]);
        octx.strokeRect(p0.x, p0.y, bw, bh);
        octx.setLineDash([]);
        const handles = [
          [p0.x, p0.y], [p0.x + bw / 2, p0.y], [p2.x, p0.y],
          [p2.x, p0.y + bh / 2], [p2.x, p2.y], [p0.x + bw / 2, p2.y],
          [p0.x, p2.y], [p0.x, p0.y + bh / 2],
        ];
        handles.forEach(([hx, hy]) => {
          octx.fillStyle = '#ffffff';
          octx.strokeStyle = '#059669';
          octx.lineWidth = 2;
          octx.beginPath();
          octx.arc(hx, hy, 5.5, 0, Math.PI * 2);
          octx.fill();
          octx.stroke();
        });
        octx.restore();
      }

      // Khung cắt ảnh Crop
      if (this.cropRect) {
        const cr = this.cropRect;
        const p0 = toScreen(cr.x, cr.y);
        const p2 = toScreen(cr.x + cr.w, cr.y + cr.h);
        octx.save();
        octx.fillStyle = 'rgba(0,0,0,0.45)';
        octx.fillRect(0, 0, vw, Math.max(0, p0.y));
        octx.fillRect(0, p2.y, vw, Math.max(0, vh - p2.y));
        octx.fillRect(0, p0.y, Math.max(0, p0.x), Math.max(0, p2.y - p0.y));
        octx.fillRect(p2.x, p0.y, Math.max(0, vw - p2.x), Math.max(0, p2.y - p0.y));
        octx.strokeStyle = '#f59e0b';
        octx.lineWidth = 2;
        octx.strokeRect(p0.x, p0.y, p2.x - p0.x, p2.y - p0.y);
        octx.restore();
      }

      // Kính lúp Hút màu 4× (Eyedropper Loupe)
      if (this.eyedropperLoupe) {
        const lp = this.eyedropperLoupe;
        const lx = Math.max(54, Math.min(vw - 54, lp.screenX));
        const ly = Math.max(66, lp.screenY - 68);
        octx.save();
        octx.beginPath();
        octx.arc(lx, ly, 42, 0, Math.PI * 2);
        octx.clip();
        octx.imageSmoothingEnabled = false;
        octx.drawImage(this.composedCanvas, lp.canvasX - 10, lp.canvasY - 10, 21, 21, lx - 42, ly - 42, 84, 84);
        octx.restore();
        octx.save();
        octx.strokeStyle = lp.hex || '#ffffff';
        octx.lineWidth = 7;
        octx.beginPath(); octx.arc(lx, ly, 42, 0, Math.PI * 2); octx.stroke();
        octx.strokeStyle = '#0f172a';
        octx.lineWidth = 1.5;
        octx.beginPath(); octx.arc(lx, ly, 45.5, 0, Math.PI * 2); octx.stroke();
        octx.strokeRect(lx - 3, ly - 3, 6, 6);
        octx.restore();
      }

      // Vòng đầu cọ trên Desktop
      if (this.cursorPreview && (this.state.tool === 'brush' || this.state.tool === 'pencil' || this.state.tool === 'eraser')) {
        const sp = toScreen(this.cursorPreview.x, this.cursorPreview.y);
        const rad = Math.max(2, (this.state.brushSize * this.state.zoom) / 2);
        octx.save();
        octx.strokeStyle = 'rgba(255,255,255,0.88)';
        octx.lineWidth = 1.4;
        octx.beginPath(); octx.arc(sp.x, sp.y, rad, 0, Math.PI * 2); octx.stroke();
        octx.strokeStyle = 'rgba(15,23,42,0.65)';
        octx.lineWidth = 0.8;
        octx.beginPath(); octx.arc(sp.x, sp.y, rad + 1, 0, Math.PI * 2); octx.stroke();
        octx.restore();
      }

      octx.restore();
    }

    // ------------------------------------------------------------------------
    // VÒNG ĐỜI VẼ NÉT (STROKE LIFECYCLE) + QUICKSHAPE + DIRTY-RECT UNDO
    // ------------------------------------------------------------------------
    async beginStroke(pt, hasStylusPressure = false) {
      const layer = this.layers.getActiveLayer();
      if (!layer || layer.locked || !layer.visible) return false;
      await this.layers.ensureLayerHydrated(layer);

      this._strokeActive = true;
      this._hasStylusPressure = hasStylusPressure;
      this._quickShapeLocked = null;
      this._stabilizer = new Paint.brushes.OneEuroStrokeStabilizer(this.state.stabilizer);
      const filtered = this._stabilizer.process(pt);
      this._strokePoints = [filtered];
      this._lastMoveTs = Date.now();

      const lctx = this.liveBuffer.getContext('2d');
      lctx.clearRect(0, 0, this.state.width, this.state.height);

      // Chụp full vùng lớp hiện tại chỉ khi cần Smudge, còn cọ thường sẽ chụp đúng dirtyRect trước lúc chốt!
      this._smudgeBeforeFull = this.state.brushType === 'smudge' && this.state.tool === 'brush'
        ? layer.canvas.getContext('2d').getImageData(0, 0, this.state.width, this.state.height)
        : null;

      this._expandDirtyFromPoint(filtered);
      this._redrawLiveStroke();
      return true;
    }

    extendStroke(rawPts) {
      if (!this._strokeActive || !rawPts?.length) return;
      const layer = this.layers.getActiveLayer();
      const isSmudge = this.state.tool === 'brush' && this.state.brushType === 'smudge';

      for (const raw of rawPts) {
        const pt = this._stabilizer ? this._stabilizer.process(raw) : raw;
        const prev = this._strokePoints[this._strokePoints.length - 1];
        const dist = prev ? Math.hypot(pt.x - prev.x, pt.y - prev.y) : 99;
        if (dist < 0.8) continue;
        this._strokePoints.push(pt);
        this._expandDirtyFromPoint(pt);

        if (isSmudge && prev && layer?.canvas) {
          const branches0 = Paint.symmetry.expandPointSymmetry(prev, this.state);
          const branches1 = Paint.symmetry.expandPointSymmetry(pt, this.state);
          const lctx = layer.canvas.getContext('2d');
          for (let b = 0; b < branches0.length; b += 1) {
            Paint.brushes.applySmudgeSegment(lctx, branches0[b], branches1[b], this.state.brushSize, this.state.brushOpacity);
          }
        }
        if (dist > 3.5) {
          this._lastMoveTs = Date.now();
          this._resetQuickShapeTimer();
        }
      }

      if (!isSmudge) {
        this._redrawLiveStroke();
      } else {
        this.requestDirtyRender(this._strokeDirtyRect);
      }
    }

    _resetQuickShapeTimer() {
      if (this._quickShapeTimer) clearTimeout(this._quickShapeTimer);
      if (!this.state.quickShapeEnabled || this.state.tool !== 'brush' || this.state.brushType === 'smudge') return;
      this._quickShapeTimer = setTimeout(() => {
        if (!this._strokeActive || this._strokePoints.length < 6) return;
        const detected = Paint.tools.detectQuickShape(this._strokePoints);
        if (detected) {
          this._quickShapeLocked = detected;
          this._redrawLiveStroke();
          this.state.emit('quickshape', detected);
        }
      }, 450);
    }

    _expandDirtyFromPoint(pt) {
      const pad = Math.max(12, Math.ceil(this.state.brushSize * 1.45 + 10));
      const syms = Paint.symmetry.expandPointSymmetry(pt, this.state);
      for (const s of syms) {
        const r = { x: s.x - pad, y: s.y - pad, w: pad * 2, h: pad * 2 };
        if (!this._strokeDirtyRect) {
          this._strokeDirtyRect = r;
        } else {
          const minX = Math.min(this._strokeDirtyRect.x, r.x);
          const minY = Math.min(this._strokeDirtyRect.y, r.y);
          const maxX = Math.max(this._strokeDirtyRect.x + this._strokeDirtyRect.w, r.x + r.w);
          const maxY = Math.max(this._strokeDirtyRect.y + this._strokeDirtyRect.h, r.y + r.h);
          this._strokeDirtyRect = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
        }
      }
    }

    _redrawLiveStroke() {
      const lctx = this.liveBuffer.getContext('2d');
      lctx.clearRect(0, 0, this.state.width, this.state.height);
      if (this._quickShapeLocked) {
        Paint.tools.renderQuickShape(lctx, this._quickShapeLocked, {
          color: this.state.primaryColor,
          size: this.state.brushSize,
          opacity: this.state.brushOpacity,
        });
        this._strokeDirtyRect = { x: 0, y: 0, w: this.state.width, h: this.state.height };
        this.requestFullRender();
        return;
      }

      const paths = Paint.symmetry.expandStrokePaths(this._strokePoints, this.state);
      const isEraser = this.state.tool === 'eraser';
      const brushType = this.state.tool === 'pencil' ? 'pencil' : this.state.brushType;
      for (const pathPts of paths) {
        Paint.brushes.renderFreehandPath(lctx, pathPts, {
          brushType,
          size: this.state.brushSize,
          color: isEraser ? '#000000' : this.state.primaryColor,
          opacity: isEraser ? 1.0 : this.state.brushOpacity,
          isEraser,
          eraserHard: this.state.eraserHard,
          hasStylusPressure: this._hasStylusPressure,
        });
      }
      this.requestDirtyRender(this._strokeDirtyRect);
    }

    cancelStroke() {
      if (this._quickShapeTimer) { clearTimeout(this._quickShapeTimer); this._quickShapeTimer = null; }
      if (!this._strokeActive) return;
      this._strokeActive = false;
      this._strokePoints = [];
      this._quickShapeLocked = null;
      this._strokeDirtyRect = null;
      if (this._smudgeBeforeFull) {
        const layer = this.layers.getActiveLayer();
        layer?.canvas?.getContext('2d').putImageData(this._smudgeBeforeFull, 0, 0);
        this._smudgeBeforeFull = null;
      }
      this.liveBuffer.getContext('2d').clearRect(0, 0, this.state.width, this.state.height);
      this.requestFullRender();
    }

    endStroke() {
      if (this._quickShapeTimer) { clearTimeout(this._quickShapeTimer); this._quickShapeTimer = null; }
      if (!this._strokeActive) return;
      this._strokeActive = false;

      const layer = this.layers.getActiveLayer();
      if (!layer || !layer.canvas || !this._strokeDirtyRect) {
        this.cancelStroke();
        return;
      }

      const rect = clampRect(this._strokeDirtyRect, this.state.width, this.state.height);
      const lctx = layer.canvas.getContext('2d');
      const isSmudge = this.state.tool === 'brush' && this.state.brushType === 'smudge';

      if (rect.w > 0 && rect.h > 0) {
        if (isSmudge && this._smudgeBeforeFull) {
          const afterFull = lctx.getImageData(0, 0, this.state.width, this.state.height);
          this.history.pushRectStep(layer.id, { x: 0, y: 0, w: this.state.width, h: this.state.height }, this._smudgeBeforeFull, afterFull, this.state.width * this.state.height, 'Làm nhòe');
          this._smudgeBeforeFull = null;
        } else {
          // Diff-Rect Snapshot: chỉ chụp đúng vùng thay đổi!
          const beforeData = lctx.getImageData(rect.x, rect.y, rect.w, rect.h);
          lctx.save();
          if (this.state.tool === 'eraser') {
            lctx.globalCompositeOperation = 'destination-out';
          } else if (layer.alphaLock) {
            lctx.globalCompositeOperation = 'source-atop';
          } else {
            lctx.globalCompositeOperation = 'source-over';
          }
          lctx.drawImage(this.liveBuffer, rect.x, rect.y, rect.w, rect.h, rect.x, rect.y, rect.w, rect.h);
          lctx.restore();
          const afterData = lctx.getImageData(rect.x, rect.y, rect.w, rect.h);
          this.history.pushRectStep(layer.id, rect, beforeData, afterData, this.state.width * this.state.height, this.state.tool === 'eraser' ? 'Tẩy' : 'Vẽ nét');
        }
        layer.dirty = true;
        this.state.totalStrokes += 1;
        this.state.dirty = true;
      }

      this.liveBuffer.getContext('2d').clearRect(0, 0, this.state.width, this.state.height);
      this._strokePoints = [];
      this._quickShapeLocked = null;
      this._strokeDirtyRect = null;
      this.requestDirtyRender(rect);
      this.state.emit('stroke-end', { totalStrokes: this.state.totalStrokes });
      if (typeof this._onStrokeCommittedCb === 'function') this._onStrokeCommittedCb();
    }

    // ------------------------------------------------------------------------
    // ĐỔ MÀU THÔNG MINH, HÚT MÀU, CHÈN HÌNH & KHUNG NỔI BIẾN ĐỔI
    // ------------------------------------------------------------------------
    async applySmartFillAt(cx, cy) {
      const layer = this.layers.getActiveLayer();
      if (!layer || layer.locked || !layer.visible) return false;
      await this.layers.ensureLayerHydrated(layer);
      const w = this.state.width;
      const h = this.state.height;
      const lctx = layer.canvas.getContext('2d');
      const targetImg = lctx.getImageData(0, 0, w, h);
      const beforeClone = new ImageData(new Uint8ClampedArray(targetImg.data), w, h);

      let sampleImg = targetImg;
      const refLayer = this.state.fillUseReference ? this.layers.getReferenceLayer() : null;
      if (refLayer && refLayer.id !== layer.id && refLayer.canvas?.width > 0) {
        sampleImg = refLayer.canvas.getContext('2d').getImageData(0, 0, w, h);
      } else if (this.state.fillSampleAll) {
        if (this._cachesDirty) this._rebuildLayerCaches();
        this._renderFrame();
        sampleImg = this.composedCanvas.getContext('2d').getImageData(0, 0, w, h);
      }

      const res = Paint.tools.smartScanlineFloodFill(sampleImg, targetImg, cx, cy, this.state.primaryColor, {
        tolerance: this.state.fillTolerance,
        expand: this.state.fillExpand,
        alphaLock: layer.alphaLock,
      });
      if (!res.changed) return false;

      lctx.putImageData(targetImg, 0, 0);
      const dr = res.dirtyRect;
      const beforeSlice = new ImageData(w, h);
      beforeSlice.data.set(beforeClone.data);
      // Cắt đúng dirtyRect để tiết kiệm RAM Undo!
      const bCv = document.createElement('canvas'); bCv.width = w; bCv.height = h;
      bCv.getContext('2d').putImageData(beforeSlice, 0, 0);
      const bCrop = bCv.getContext('2d').getImageData(dr.x, dr.y, dr.w, dr.h);
      bCv.width = 0; bCv.height = 0;
      const aCrop = lctx.getImageData(dr.x, dr.y, dr.w, dr.h);

      this.history.pushRectStep(layer.id, dr, bCrop, aCrop, w * h, 'Đổ màu');
      layer.dirty = true;
      this.state.dirty = true;
      this.state.totalStrokes += 1;
      this.requestDirtyRender(dr);
      this.state.emit('stroke-end', { totalStrokes: this.state.totalStrokes });
      return true;
    }

    sampleColorAt(cx, cy, allLayers = true) {
      const ix = Math.max(0, Math.min(this.state.width - 1, Math.round(cx)));
      const iy = Math.max(0, Math.min(this.state.height - 1, Math.round(cy)));
      const src = allLayers ? this.composedCanvas : (this.layers.getActiveLayer()?.canvas || this.composedCanvas);
      if (!src || src.width <= 0) return this.state.primaryColor;
      const px = src.getContext('2d').getImageData(ix, iy, 1, 1).data;
      return Paint.tools.rgbToHex(px[0], px[1], px[2]);
    }

    startFloatingImage(sourceCanvas, sourceKind = 'paste') {
      if (!sourceCanvas) return;
      const sw = sourceCanvas.width;
      const sh = sourceCanvas.height;
      // Tự co vừa khung vẽ nếu ảnh dán lớn hơn canvas
      const fitScale = Math.min(1, (this.state.width * 0.85) / Math.max(1, sw), (this.state.height * 0.85) / Math.max(1, sh));
      const dw = Math.max(16, Math.round(sw * fitScale));
      const dh = Math.max(16, Math.round(sh * fitScale));
      this.floatingSession = {
        canvas: sourceCanvas,
        origW: sw,
        origH: sh,
        x: Math.round((this.state.width - dw) / 2),
        y: Math.round((this.state.height - dh) / 2),
        w: dw,
        h: dh,
        rotation: 0,
        flipH: false,
        flipV: false,
        sourceKind,
      };
      this.state.emit('floating', this.floatingSession);
      this.requestFullRender();
    }

    async commitFloatingSession(asNewLayer = false) {
      const fs = this.floatingSession;
      if (!fs?.canvas) return false;
      let targetLayer = this.layers.getActiveLayer();
      if (asNewLayer) {
        const added = this.layers.addLayer(fs.sourceKind === 'paste' ? 'Ảnh dán' : 'Vùng chọn', true);
        if (!added.ok) return false;
        targetLayer = added.layer;
      }
      if (!targetLayer || targetLayer.locked) return false;
      await this.layers.ensureLayerHydrated(targetLayer);
      const lctx = targetLayer.canvas.getContext('2d');
      const w = this.state.width;
      const h = this.state.height;
      const beforeData = lctx.getImageData(0, 0, w, h);

      lctx.save();
      lctx.translate(fs.x + fs.w / 2, fs.y + fs.h / 2);
      if (fs.rotation) lctx.rotate(fs.rotation);
      lctx.scale(fs.flipH ? -1 : 1, fs.flipV ? -1 : 1);
      lctx.drawImage(fs.canvas, -fs.w / 2, -fs.h / 2, fs.w, fs.h);
      lctx.restore();

      const afterData = lctx.getImageData(0, 0, w, h);
      this.history.pushRectStep(targetLayer.id, { x: 0, y: 0, w, h }, beforeData, afterData, w * h, asNewLayer ? 'Dán lớp mới' : 'Dán ảnh');
      targetLayer.dirty = true;
      fs.canvas.width = 0;
      fs.canvas.height = 0;
      this.floatingSession = null;
      this.state.dirty = true;
      this.invalidateLayerCaches();
      this.state.emit('floating', null);
      this.state.emit('layers', this.layers.layers);
      return true;
    }

    cancelFloatingSession() {
      if (this.floatingSession?.canvas) {
        this.floatingSession.canvas.width = 0;
        this.floatingSession.canvas.height = 0;
      }
      this.floatingSession = null;
      this.state.emit('floating', null);
      this.requestFullRender();
    }

    async extractSelectionToFloating(cutFromLayer = false) {
      const sel = this.selection;
      const layer = this.layers.getActiveLayer();
      if (!sel || !layer?.canvas) return false;
      await this.layers.ensureLayerHydrated(layer);
      const r = sel.rect ? clampRect(sel.rect, this.state.width, this.state.height) : null;
      if (!r || r.w < 2 || r.h < 2) return false;

      const tmp = document.createElement('canvas');
      tmp.width = r.w;
      tmp.height = r.h;
      const tctx = tmp.getContext('2d');
      if (sel.kind === 'lasso' && sel.points?.length > 2) {
        tctx.save();
        tctx.beginPath();
        tctx.moveTo(sel.points[0].x - r.x, sel.points[0].y - r.y);
        for (let i = 1; i < sel.points.length; i += 1) tctx.lineTo(sel.points[i].x - r.x, sel.points[i].y - r.y);
        tctx.closePath();
        tctx.clip();
        tctx.drawImage(layer.canvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
        tctx.restore();
      } else {
        tctx.drawImage(layer.canvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
      }

      if (this.state.selectTransparentBg) {
        const [sr, sg, sb] = Paint.tools.parseHexColorRgba(this.state.secondaryColor);
        const img = tctx.getImageData(0, 0, r.w, r.h);
        const d = img.data;
        for (let k = 0; k < d.length; k += 4) {
          if (Math.abs(d[k] - sr) + Math.abs(d[k + 1] - sg) + Math.abs(d[k + 2] - sb) < 42) d[k + 3] = 0;
        }
        tctx.putImageData(img, 0, 0);
      }

      if (cutFromLayer && !layer.locked) {
        const lctx = layer.canvas.getContext('2d');
        const before = lctx.getImageData(r.x, r.y, r.w, r.h);
        lctx.save();
        if (sel.kind === 'lasso' && sel.points?.length > 2) {
          lctx.beginPath();
          lctx.moveTo(sel.points[0].x, sel.points[0].y);
          for (let i = 1; i < sel.points.length; i += 1) lctx.lineTo(sel.points[i].x, sel.points[i].y);
          lctx.closePath();
          lctx.clip();
        }
        lctx.clearRect(r.x, r.y, r.w, r.h);
        lctx.restore();
        const after = lctx.getImageData(r.x, r.y, r.w, r.h);
        this.history.pushRectStep(layer.id, r, before, after, this.state.width * this.state.height, 'Cắt vùng chọn');
        layer.dirty = true;
      }

      this.selection = null;
      this.floatingSession = {
        canvas: tmp, origW: r.w, origH: r.h, x: r.x, y: r.y, w: r.w, h: r.h,
        rotation: 0, flipH: false, flipV: false, sourceKind: 'selection',
      };
      this.state.emit('floating', this.floatingSession);
      this.requestFullRender();
      return true;
    }

    /**
     * Xả cạn toàn bộ Canvas & GPU backing store về 0×0 (Dehydrate-Before-Allocate theo đồng thuận Vòng 5!)
     */
    dehydrateAndReleaseRam() {
      if (this._rafId) { global.cancelAnimationFrame(this._rafId); this._rafId = 0; }
      if (this._quickShapeTimer) { clearTimeout(this._quickShapeTimer); this._quickShapeTimer = null; }
      if (this._ramPressureHandler) {
        global.removeEventListener('bi:ram-pressure', this._ramPressureHandler);
        this._ramPressureHandler = null;
      }
      this.cancelFloatingSession();
      Paint.brushes.clearBrushStampCache();
      this.layers.disposeAllCanvases();
      this.history.clear();
      [this.belowCache, this.aboveCache, this.liveBuffer, this.composedCanvas, this.displayCanvas, this.overlayCanvas].forEach((cv) => {
        try { if (cv) { cv.width = 0; cv.height = 0; } } catch (_e) {}
      });
      const gov = NS.ramGovernor || global.BiRamGovernor;
      gov?.releaseBucket?.('mod56_paint');
      try {
        global.dispatchEvent(new CustomEvent('bi:mod56-dehydrated', { detail: { ts: Date.now() } }));
      } catch (_e) {}
    }
  }

  Paint.engine = Object.freeze({
    PaintCanvasEngine,
  });
})(typeof window !== 'undefined' ? window : globalThis);
