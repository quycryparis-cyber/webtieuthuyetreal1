/**
 * ============================================================================
 * 🎨 MOD 56 — PAINT STUDIO: LỊCH SỬ HOÀN TÁC 3 TẦNG (DIFF-RECT + BLOB) (v223)
 * (modules/paint/paintHistory.js)
 * ============================================================================
 * Tiết kiệm 90%+ RAM so với lưu full ImageData:
 *  - Tầng 1: Lưu đúng vùng `dirtyRect` (before/after ImageData) cho 10 bước gần nhất (<5ms).
 *  - Tầng 2: Nén nền thành Blob WebP/PNG từ bước thứ 11 trở đi hoặc mọi thao tác lớn (>40% tranh).
 *  - Tầng 3: Tự cắt tỉa FIFO theo ngân sách `undoBudgetMB` & nén khẩn cấp khi có `bi:ram-pressure`.
 * ============================================================================
 */
(function initBiPaintHistory(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const Paint = (NS.paintModules = NS.paintModules || {});
  const MB = 1024 * 1024;

  async function imageDataToCompressedBlob(imgData) {
    if (!imgData) return null;
    try {
      if (typeof OffscreenCanvas === 'function') {
        const oc = new OffscreenCanvas(imgData.width, imgData.height);
        oc.getContext('2d').putImageData(imgData, 0, 0);
        try {
          return await oc.convertToBlob({ type: 'image/webp', quality: 0.96 });
        } catch (_eW) {
          return await oc.convertToBlob({ type: 'image/png' });
        }
      }
      const cv = document.createElement('canvas');
      cv.width = imgData.width;
      cv.height = imgData.height;
      cv.getContext('2d').putImageData(imgData, 0, 0);
      const blob = await new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));
      cv.width = 0;
      cv.height = 0;
      return blob;
    } catch (_e) {
      return null;
    }
  }

  async function drawBlobToCtxRect(ctx, blob, rect) {
    if (!ctx || !blob || !rect) return false;
    try {
      const bmp = typeof createImageBitmap === 'function' ? await createImageBitmap(blob) : null;
      if (bmp) {
        ctx.clearRect(rect.x, rect.y, rect.w, rect.h);
        ctx.drawImage(bmp, rect.x, rect.y, rect.w, rect.h);
        try { bmp.close(); } catch (_e) {}
        return true;
      }
      const url = URL.createObjectURL(blob);
      await new Promise((resolve) => {
        const im = new Image();
        im.onload = () => {
          ctx.clearRect(rect.x, rect.y, rect.w, rect.h);
          ctx.drawImage(im, rect.x, rect.y, rect.w, rect.h);
          URL.revokeObjectURL(url);
          resolve();
        };
        im.onerror = () => { URL.revokeObjectURL(url); resolve(); };
        im.src = url;
      });
      return true;
    } catch (_e) {
      return false;
    }
  }

  class PaintHistoryStack {
    constructor(maxBudgetMB = 45) {
      this.maxBudgetBytes = Math.max(16, Number(maxBudgetMB || 45)) * MB;
      this.maxSteps = 50;
      this.hotRawLimit = 10;
      this.undoStack = [];
      this.redoStack = [];
    }

    setBudgetMB(mb) {
      this.maxBudgetBytes = Math.max(16, Number(mb || 45)) * MB;
      this._enforceBudget();
    }

    getEstimatedBytes() {
      let sum = 0;
      for (const st of this.undoStack) sum += st.byteSize || 0;
      for (const st of this.redoStack) sum += st.byteSize || 0;
      return sum;
    }

    canUndo() { return this.undoStack.length > 0; }
    canRedo() { return this.redoStack.length > 0; }

    /**
     * Ghi nhận 1 bước thay đổi trên đúng vùng `rect` của 1 lớp (Diff-Rect)
     */
    pushRectStep(layerId, rect, beforeData, afterData, canvasArea = 0, label = 'Vẽ nét') {
      if (!layerId || !rect || rect.w <= 0 || rect.h <= 0) return;
      const byteSize = (beforeData?.data?.byteLength || 0) + (afterData?.data?.byteLength || 0);
      const step = {
        kind: 'rect',
        layerId,
        rect: { x: rect.x, y: rect.y, w: rect.w, h: rect.h },
        beforeData,
        afterData,
        beforeBlob: null,
        afterBlob: null,
        byteSize,
        label,
        ts: Date.now(),
      };
      this.undoStack.push(step);
      this.redoStack = [];

      // Nén nền nếu vùng sửa lớn > 40% diện tích tranh hoặc vượt quá 10 bước nóng
      const areaRatio = canvasArea > 0 ? (rect.w * rect.h) / canvasArea : 0;
      if (areaRatio > 0.4) {
        this._compressStepAsync(step);
      }
      if (this.undoStack.length > this.hotRawLimit) {
        const coldIdx = this.undoStack.length - 1 - this.hotRawLimit;
        if (coldIdx >= 0) this._compressStepAsync(this.undoStack[coldIdx]);
      }
      this._enforceBudget();
    }

    /**
     * Ghi nhận thao tác cấu trúc (thêm/xóa/gộp/xoay lớp) bằng callback hoàn tác/làm lại gọn
     */
    pushStructuralStep(label, undoFn, redoFn, estBytes = 131072) {
      this.undoStack.push({
        kind: 'structural',
        label,
        undoFn,
        redoFn,
        byteSize: estBytes,
        ts: Date.now(),
      });
      this.redoStack = [];
      this._enforceBudget();
    }

    async _compressStepAsync(step) {
      if (!step || step.kind !== 'rect' || step._compressing || (!step.beforeData && !step.afterData)) return;
      step._compressing = true;
      try {
        const [bBlob, aBlob] = await Promise.all([
          step.beforeData ? imageDataToCompressedBlob(step.beforeData) : Promise.resolve(step.beforeBlob),
          step.afterData ? imageDataToCompressedBlob(step.afterData) : Promise.resolve(step.afterBlob),
        ]);
        if (bBlob && aBlob) {
          step.beforeBlob = bBlob;
          step.afterBlob = aBlob;
          step.beforeData = null;
          step.afterData = null;
          step.byteSize = (bBlob.size || 0) + (aBlob.size || 0);
        }
      } catch (_e) {
      } finally {
        step._compressing = false;
      }
    }

    _enforceBudget() {
      while (this.undoStack.length > this.maxSteps) {
        this.undoStack.shift();
      }
      while (this.undoStack.length > 2 && this.getEstimatedBytes() > this.maxBudgetBytes) {
        if (this.redoStack.length > 0) this.redoStack.shift();
        else this.undoStack.shift();
      }
    }

    async compressForRamPressure() {
      this.redoStack = [];
      const keepHot = 3;
      const tasks = [];
      for (let i = 0; i < Math.max(0, this.undoStack.length - keepHot); i += 1) {
        if (this.undoStack[i]?.kind === 'rect' && this.undoStack[i].beforeData) {
          tasks.push(this._compressStepAsync(this.undoStack[i]));
        }
      }
      await Promise.allSettled(tasks);
      this._enforceBudget();
    }

    async undo(layerManager) {
      if (!this.undoStack.length) return null;
      const step = this.undoStack.pop();
      this.redoStack.push(step);
      if (step.kind === 'structural') {
        await step.undoFn?.();
        return step;
      }
      const layer = layerManager.getLayerById(step.layerId);
      if (!layer) return step;
      await layerManager.ensureLayerHydrated(layer);
      const ctx = layer.canvas.getContext('2d');
      if (step.beforeData) {
        ctx.putImageData(step.beforeData, step.rect.x, step.rect.y);
      } else if (step.beforeBlob) {
        await drawBlobToCtxRect(ctx, step.beforeBlob, step.rect);
      }
      layer.dirty = true;
      return step;
    }

    async redo(layerManager) {
      if (!this.redoStack.length) return null;
      const step = this.redoStack.pop();
      this.undoStack.push(step);
      if (step.kind === 'structural') {
        await step.redoFn?.();
        return step;
      }
      const layer = layerManager.getLayerById(step.layerId);
      if (!layer) return step;
      await layerManager.ensureLayerHydrated(layer);
      const ctx = layer.canvas.getContext('2d');
      if (step.afterData) {
        ctx.putImageData(step.afterData, step.rect.x, step.rect.y);
      } else if (step.afterBlob) {
        await drawBlobToCtxRect(ctx, step.afterBlob, step.rect);
      }
      layer.dirty = true;
      return step;
    }

    clear() {
      this.undoStack = [];
      this.redoStack = [];
    }
  }

  Paint.history = Object.freeze({
    PaintHistoryStack,
  });
})(typeof window !== 'undefined' ? window : globalThis);
