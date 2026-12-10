/**
 * ============================================================================
 * 🎨 MOD 56 — PAINT STUDIO: QUẢN LÝ NHIỀU LỚP (LAYERS PRO) (v223)
 * (modules/paint/paintLayers.js)
 * ============================================================================
 * - 14 Blend Modes phần cứng Canvas 2D, Opacity 0–100%
 * - Khóa vùng đã tô (Alpha Lock), Cắt theo lớp dưới (Clipping Mask), Lớp nét chuẩn (Reference)
 * - Xả lớp ẩn thành PNG Blob + `canvas.width = 0; canvas.height = 0` khi có `bi:ram-pressure`
 * ============================================================================
 */
(function initBiPaintLayers(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const Paint = (NS.paintModules = NS.paintModules || {});

  let layerSeq = 1;
  function makeLayerId() {
    layerSeq += 1;
    return `layer_${Date.now().toString(36)}_${layerSeq}`;
  }

  function createCanvas(w, h) {
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w));
    cv.height = Math.max(1, Math.round(h));
    return cv;
  }

  async function canvasToPngBlob(cv) {
    return new Promise((resolve) => {
      try {
        cv.toBlob((b) => resolve(b), 'image/png');
      } catch (_e) {
        resolve(null);
      }
    });
  }

  async function drawBlobOnCanvas(cv, blob) {
    if (!cv || !blob) return false;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
    try {
      if (typeof createImageBitmap === 'function') {
        const bmp = await createImageBitmap(blob);
        ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
        try { bmp.close(); } catch (_e) {}
        return true;
      }
      const url = URL.createObjectURL(blob);
      await new Promise((resolve) => {
        const im = new Image();
        im.onload = () => { ctx.drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url); resolve(); };
        im.onerror = () => { URL.revokeObjectURL(url); resolve(); };
        im.src = url;
      });
      return true;
    } catch (_e) {
      return false;
    }
  }

  class PaintLayerManager {
    constructor(state) {
      this.state = state;
      this.layers = []; // Bottom-to-top: layers[0] là lớp dưới cùng
      this.activeLayerId = '';
      this._clipScratch = null;
    }

    initFresh(w, h) {
      this.disposeAllCanvases();
      this.layers = [];
      const layerWord = Paint.i18n?.tr?.('Lớp') || 'Lớp';
      const base = this._createLayerObj(`${layerWord} 1`, w, h);
      this.layers.push(base);
      this.activeLayerId = base.id;
      return base;
    }

    _createLayerObj(name, w, h, meta = {}) {
      const cv = createCanvas(w, h);
      const layerWord = Paint.i18n?.tr?.('Lớp') || 'Lớp';
      return {
        id: meta.id || makeLayerId(),
        name: String(name || `${layerWord} ${this.layers.length + 1}`),
        canvas: cv,
        visible: meta.visible !== false,
        locked: Boolean(meta.locked),
        alphaLock: Boolean(meta.alphaLock),
        clippingMask: Boolean(meta.clippingMask),
        isReference: Boolean(meta.isReference),
        opacity: Number.isFinite(Number(meta.opacity)) ? Math.max(0, Math.min(1, Number(meta.opacity))) : 1.0,
        blendMode: String(meta.blendMode || 'source-over'),
        dehydratedBlob: null,
        dirty: true,
      };
    }

    getActiveLayer() {
      return this.layers.find((l) => l.id === this.activeLayerId) || this.layers[this.layers.length - 1] || null;
    }

    getActiveIndex() {
      const idx = this.layers.findIndex((l) => l.id === this.activeLayerId);
      return idx >= 0 ? idx : Math.max(0, this.layers.length - 1);
    }

    getLayerById(id) {
      return this.layers.find((l) => l.id === id) || null;
    }

    getReferenceLayer() {
      return this.layers.find((l) => l.isReference && l.visible) || null;
    }

    canAddLayer() {
      return this.layers.length < this.state.getMaxLayers();
    }

    addLayer(name = '', insertAboveActive = true, meta = {}) {
      const maxL = this.state.getMaxLayers();
      if (this.layers.length >= maxL) {
        return { ok: false, reason: `Đã chạm giới hạn tối đa ${maxL} lớp an toàn cho bộ nhớ máy này. Hãy gộp bớt lớp cũ nhé!` };
      }
      const gov = NS.ramGovernor || global.BiRamGovernor;
      const perBytes = Paint.stateUtils.estimateLayerBytes(this.state.width, this.state.height);
      if (gov && !gov.acquire(`mod56_paint_layer_${this.layers.length + 1}`, 'mod56_paint', perBytes)) {
        return { ok: false, reason: 'Máy đã gần đầy bộ nhớ cho khổ tranh lớn này. Bạn hãy gộp bớt lớp cũ hoặc giảm kích thước tranh để vẽ mượt hơn.' };
      }
      const layerWord = Paint.i18n?.tr?.('Lớp') || 'Lớp';
      const layer = this._createLayerObj(name || `${layerWord} ${this.layers.length + 1}`, this.state.width, this.state.height, meta);
      const idx = this.getActiveIndex();
      if (insertAboveActive && idx >= 0 && idx < this.layers.length) {
        this.layers.splice(idx + 1, 0, layer);
      } else {
        this.layers.push(layer);
      }
      this.activeLayerId = layer.id;
      return { ok: true, layer };
    }

    duplicateLayer(id) {
      const src = this.getLayerById(id) || this.getActiveLayer();
      if (!src) return { ok: false, reason: 'Không tìm thấy lớp.' };
      const copyWord = Paint.i18n?.tr?.('Bản sao') || 'Bản sao';
      const res = this.addLayer(`${src.name} (${copyWord})`, true, {
        visible: src.visible,
        opacity: src.opacity,
        blendMode: src.blendMode,
        alphaLock: src.alphaLock,
        clippingMask: src.clippingMask,
      });
      if (!res.ok) return res;
      if (src.canvas && src.canvas.width > 0) {
        res.layer.canvas.getContext('2d').drawImage(src.canvas, 0, 0);
      } else if (src.dehydratedBlob) {
        res.layer.dehydratedBlob = src.dehydratedBlob;
      }
      res.layer.dirty = true;
      return res;
    }

    deleteLayer(id) {
      if (this.layers.length <= 1) return { ok: false, reason: 'Cần giữ lại ít nhất 1 lớp vẽ.' };
      const idx = this.layers.findIndex((l) => l.id === id);
      if (idx < 0) return { ok: false, reason: 'Không tìm thấy lớp.' };
      const [removed] = this.layers.splice(idx, 1);
      try {
        if (removed.canvas) { removed.canvas.width = 0; removed.canvas.height = 0; }
      } catch (_e) {}
      if (this.activeLayerId === id) {
        this.activeLayerId = this.layers[Math.max(0, idx - 1)].id;
      }
      return { ok: true, removed };
    }

    moveLayer(id, delta) {
      const idx = this.layers.findIndex((l) => l.id === id);
      const next = idx + delta;
      if (idx < 0 || next < 0 || next >= this.layers.length) return false;
      const [item] = this.layers.splice(idx, 1);
      this.layers.splice(next, 0, item);
      return true;
    }

    async mergeDown(id) {
      const idx = this.layers.findIndex((l) => l.id === id);
      if (idx <= 0) return { ok: false, reason: 'Không có lớp bên dưới để gộp.' };
      const top = this.layers[idx];
      const bot = this.layers[idx - 1];
      await this.ensureLayerHydrated(top);
      await this.ensureLayerHydrated(bot);
      const bctx = bot.canvas.getContext('2d');
      bctx.save();
      bctx.globalAlpha = top.opacity;
      bctx.globalCompositeOperation = top.clippingMask ? 'source-atop' : (top.blendMode || 'source-over');
      bctx.drawImage(top.canvas, 0, 0);
      bctx.restore();
      bot.dirty = true;
      this.deleteLayer(top.id);
      this.activeLayerId = bot.id;
      return { ok: true, mergedInto: bot };
    }

    async ensureLayerHydrated(layer) {
      if (!layer) return false;
      if (layer.canvas && layer.canvas.width === this.state.width && layer.canvas.height === this.state.height) {
        return true;
      }
      if (!layer.canvas) layer.canvas = createCanvas(this.state.width, this.state.height);
      layer.canvas.width = this.state.width;
      layer.canvas.height = this.state.height;
      if (layer.dehydratedBlob) {
        await drawBlobOnCanvas(layer.canvas, layer.dehydratedBlob);
        layer.dehydratedBlob = null;
      }
      return true;
    }

    async dehydrateHiddenLayers() {
      let count = 0;
      for (const l of this.layers) {
        if (!l.visible && l.canvas && l.canvas.width > 0) {
          l.dehydratedBlob = await canvasToPngBlob(l.canvas);
          l.canvas.width = 0;
          l.canvas.height = 0;
          count += 1;
        }
      }
      return count;
    }

    disposeAllCanvases() {
      for (const l of this.layers) {
        try {
          if (l.canvas) { l.canvas.width = 0; l.canvas.height = 0; }
        } catch (_e) {}
      }
      if (this._clipScratch) {
        try { this._clipScratch.width = 0; this._clipScratch.height = 0; } catch (_e) {}
        this._clipScratch = null;
      }
    }

    /**
     * Vẽ danh sách lớp con [startIdx..endIdx] lên targetCtx, hỗ trợ đầy đủ 14 Blend Modes & Clipping Mask!
     */
    compositeRange(targetCtx, startIdx, endIdx, liveBuffer = null, liveLayerId = '', liveIsEraser = false) {
      const w = this.state.width;
      const h = this.state.height;
      let i = Math.max(0, startIdx);
      const last = Math.min(this.layers.length - 1, endIdx);

      while (i <= last) {
        const base = this.layers[i];
        // Thu thập nhóm Clipping Mask nằm ngay phía trên base
        const clippedChildren = [];
        let j = i + 1;
        while (j <= last && this.layers[j].clippingMask) {
          clippedChildren.push(this.layers[j]);
          j += 1;
        }

        if (base.visible && base.canvas && base.canvas.width > 0) {
          const hasLiveOnBase = Boolean(liveBuffer && liveLayerId === base.id);
          const hasVisibleClip = clippedChildren.some((c) => c.visible && c.canvas && c.canvas.width > 0);

          if (!hasVisibleClip && !hasLiveOnBase) {
            targetCtx.save();
            targetCtx.globalAlpha = base.opacity;
            targetCtx.globalCompositeOperation = base.blendMode || 'source-over';
            targetCtx.drawImage(base.canvas, 0, 0);
            targetCtx.restore();
          } else {
            // Dùng scratch canvas để ghép base + live + chuỗi Clipping Mask chuẩn xác 100%
            if (!this._clipScratch) this._clipScratch = createCanvas(w, h);
            if (this._clipScratch.width !== w || this._clipScratch.height !== h) {
              this._clipScratch.width = w;
              this._clipScratch.height = h;
            }
            const sctx = this._clipScratch.getContext('2d');
            sctx.clearRect(0, 0, w, h);
            sctx.globalCompositeOperation = 'source-over';
            sctx.globalAlpha = 1;
            sctx.drawImage(base.canvas, 0, 0);

            if (hasLiveOnBase) {
              sctx.save();
              sctx.globalCompositeOperation = liveIsEraser
                ? 'destination-out'
                : (base.alphaLock ? 'source-atop' : 'source-over');
              sctx.drawImage(liveBuffer, 0, 0);
              sctx.restore();
            }

            for (const child of clippedChildren) {
              if (!child.visible || !child.canvas || child.canvas.width <= 0) continue;
              sctx.save();
              sctx.globalAlpha = child.opacity;
              sctx.globalCompositeOperation = 'source-atop';
              sctx.drawImage(child.canvas, 0, 0);
              if (liveBuffer && liveLayerId === child.id) {
                sctx.globalCompositeOperation = liveIsEraser ? 'destination-out' : 'source-atop';
                sctx.drawImage(liveBuffer, 0, 0);
              }
              sctx.restore();
            }

            targetCtx.save();
            targetCtx.globalAlpha = base.opacity;
            targetCtx.globalCompositeOperation = base.blendMode || 'source-over';
            targetCtx.drawImage(this._clipScratch, 0, 0);
            targetCtx.restore();
          }
        }
        i = j;
      }
    }

    /**
     * Kết xuất toàn bộ tranh (gồm lớp nền + tất cả lớp hiện) sang 1 Canvas phẳng
     */
    renderFlattened(includeBg = true, removeWhiteBg = false) {
      const w = this.state.width;
      const h = this.state.height;
      const out = createCanvas(w, h);
      const ctx = out.getContext('2d');
      if (includeBg && !removeWhiteBg) {
        drawPaperBackground(ctx, w, h, this.state.bgType, this.state.bgColor);
      }
      this.compositeRange(ctx, 0, this.layers.length - 1);
      if (removeWhiteBg) {
        const img = ctx.getImageData(0, 0, w, h);
        const d = img.data;
        for (let k = 0; k < d.length; k += 4) {
          if (d[k] > 238 && d[k + 1] > 238 && d[k + 2] > 238) {
            d[k + 3] = 0;
          }
        }
        ctx.putImageData(img, 0, 0);
      }
      return out;
    }

    /**
     * Đổi kích thước / cắt / xoay / lật toàn bộ các lớp
     */
    async transformAllLayers(mode, opts = {}) {
      const oldW = this.state.width;
      const oldH = this.state.height;
      let newW = oldW;
      let newH = oldH;
      if (mode === 'resize') {
        newW = Math.max(32, Math.min(this.state.budget.maxDim, Math.round(opts.width || oldW)));
        newH = Math.max(32, Math.min(this.state.budget.maxDim, Math.round(opts.height || oldH)));
      } else if (mode === 'crop' && opts.rect) {
        newW = Math.max(32, Math.round(opts.rect.w));
        newH = Math.max(32, Math.round(opts.rect.h));
      } else if (mode === 'rotate_cw' || mode === 'rotate_ccw') {
        newW = oldH;
        newH = oldW;
      }

      for (const l of this.layers) {
        await this.ensureLayerHydrated(l);
        const nextCv = createCanvas(newW, newH);
        const nctx = nextCv.getContext('2d');
        if (mode === 'resize') {
          if (opts.resample !== false) {
            nctx.drawImage(l.canvas, 0, 0, oldW, oldH, 0, 0, newW, newH);
          } else {
            // Neo theo lưới 9 điểm (anchorX/Y: 0, 0.5, 1)
            const ax = Number.isFinite(Number(opts.anchorX)) ? Number(opts.anchorX) : 0.5;
            const ay = Number.isFinite(Number(opts.anchorY)) ? Number(opts.anchorY) : 0.5;
            const dx = Math.round((newW - oldW) * ax);
            const dy = Math.round((newH - oldH) * ay);
            nctx.drawImage(l.canvas, dx, dy);
          }
        } else if (mode === 'crop' && opts.rect) {
          const r = opts.rect;
          nctx.drawImage(l.canvas, r.x, r.y, r.w, r.h, 0, 0, newW, newH);
        } else if (mode === 'flip_h') {
          nctx.translate(newW, 0); nctx.scale(-1, 1); nctx.drawImage(l.canvas, 0, 0);
        } else if (mode === 'flip_v') {
          nctx.translate(0, newH); nctx.scale(1, -1); nctx.drawImage(l.canvas, 0, 0);
        } else if (mode === 'rotate_cw') {
          nctx.translate(newW, 0); nctx.rotate(Math.PI / 2); nctx.drawImage(l.canvas, 0, 0);
        } else if (mode === 'rotate_ccw') {
          nctx.translate(0, newH); nctx.rotate(-Math.PI / 2); nctx.drawImage(l.canvas, 0, 0);
        } else if (mode === 'rotate_180') {
          nctx.translate(newW, newH); nctx.rotate(Math.PI); nctx.drawImage(l.canvas, 0, 0);
        }
        l.canvas.width = 0;
        l.canvas.height = 0;
        l.canvas = nextCv;
        l.dirty = true;
      }

      this.state.width = newW;
      this.state.height = newH;
      this.state.emit('resize', { width: newW, height: newH });
    }
  }

  function drawPaperBackground(ctx, w, h, bgType, bgColor = '#ffffff') {
    if (bgType === 'transparent') return;
    ctx.save();
    ctx.fillStyle = bgType === 'color' ? (bgColor || '#ffffff') : (bgType === 'grid' ? '#fdfbf4' : '#ffffff');
    ctx.fillRect(0, 0, w, h);
    if (bgType === 'grid') {
      const step = 32;
      ctx.strokeStyle = 'rgba(56, 130, 210, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = step; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
      for (let y = step; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
      ctx.stroke();
    }
    ctx.restore();
  }

  Paint.layers = Object.freeze({
    PaintLayerManager,
    drawPaperBackground,
    canvasToPngBlob,
    drawBlobOnCanvas,
  });
})(typeof window !== 'undefined' ? window : globalThis);
