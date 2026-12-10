/**
 * ============================================================================
 * 🎨 MOD 56 — PAINT STUDIO: BỘ THU NHẬP LIỆU ĐA NỀN TẢNG (v223)
 * (modules/paint/paintInput.js)
 * ============================================================================
 * - getCoalescedEvents() bắt nét mượt 120–240Hz
 * - Bút Stylus: đọc pressure + Palm Rejection tự khóa cảm ứng ngón tay khi phát hiện bút
 * - Mobile Touch: 2 ngón Zoom/Pan/Rotate (hủy nét tạm trong 40ms tránh chấm thừa),
 *   gõ 2 ngón Hoàn tác, gõ 3 ngón Làm lại, chạm giữ 450ms Hút màu kính lúp 4×
 * - Desktop: Space Pan, Alt Eyedropper, Ctrl+Z/Y/C/V/X/S, X đổi màu, [/] cỡ cọ
 * ============================================================================
 */
(function initBiPaintInput(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const Paint = (NS.paintModules = NS.paintModules || {});

  class PaintInputController {
    constructor(state, engine, callbacks = {}) {
      this.state = state;
      this.engine = engine;
      this.cb = callbacks;
      this.el = null;

      this._pointers = new Map();
      this._seenPen = false;
      this._spaceDown = false;
      this._altDown = false;
      this._mode = 'idle'; // idle | draw | pan | gesture2 | shape | select | crop | float_drag | float_resize | eyedrop
      this._strokeStartedAt = 0;
      this._tapMaxFingers = 0;
      this._tapStartedAt = 0;
      this._tapMoved = false;
      this._holdEyedropTimer = null;
      this._panStart = null;
      this._gestureStart = null;
      this._floatDragStart = null;

      this._onPointerDown = this._handlePointerDown.bind(this);
      this._onPointerMove = this._handlePointerMove.bind(this);
      this._onPointerUp = this._handlePointerUp.bind(this);
      this._onWheel = this._handleWheel.bind(this);
      this._onKeyDown = this._handleKeyDown.bind(this);
      this._onKeyUp = this._handleKeyUp.bind(this);
    }

    attach(targetEl) {
      this.detach();
      this.el = targetEl;
      if (!this.el) return;
      this.el.style.touchAction = 'none';
      this.el.addEventListener('pointerdown', this._onPointerDown);
      this.el.addEventListener('pointermove', this._onPointerMove);
      this.el.addEventListener('pointerup', this._onPointerUp);
      this.el.addEventListener('pointercancel', this._onPointerUp);
      this.el.addEventListener('wheel', this._onWheel, { passive: false });
      global.addEventListener('keydown', this._onKeyDown);
      global.addEventListener('keyup', this._onKeyUp);
    }

    detach() {
      if (this._holdEyedropTimer) { clearTimeout(this._holdEyedropTimer); this._holdEyedropTimer = null; }
      if (this.el) {
        this.el.removeEventListener('pointerdown', this._onPointerDown);
        this.el.removeEventListener('pointermove', this._onPointerMove);
        this.el.removeEventListener('pointerup', this._onPointerUp);
        this.el.removeEventListener('pointercancel', this._onPointerUp);
        this.el.removeEventListener('wheel', this._onWheel);
        this.el = null;
      }
      global.removeEventListener('keydown', this._onKeyDown);
      global.removeEventListener('keyup', this._onKeyUp);
      this._pointers.clear();
    }

    _clearHoldTimer() {
      if (this._holdEyedropTimer) { clearTimeout(this._holdEyedropTimer); this._holdEyedropTimer = null; }
    }

    async _handlePointerDown(ev) {
      if (!this.el) return;
      if (ev.pointerType === 'pen') this._seenPen = true;
      // Palm Rejection: nếu đã dùng bút stylus và 1 ngón chạm đơn lẻ khi đang vẽ -> chặn nhầm lòng bàn tay
      if (ev.pointerType === 'touch' && this._seenPen && this._pointers.size === 0 && this._mode === 'draw') {
        return;
      }

      ev.preventDefault();
      try { this.el.setPointerCapture?.(ev.pointerId); } catch (_e) {}
      this._pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, startX: ev.clientX, startY: ev.clientY, type: ev.pointerType });

      if (this._pointers.size === 1) {
        this._tapStartedAt = Date.now();
        this._tapMaxFingers = 1;
        this._tapMoved = false;
      } else {
        this._tapMaxFingers = Math.max(this._tapMaxFingers, this._pointers.size);
        this._clearHoldTimer();
        // Nếu ngón thứ 2 chạm xuống trong 40–160ms đầu -> hủy nét vẽ tạm để KHÔNG để lại chấm mực thừa!
        if (this._mode === 'draw' && Date.now() - this._strokeStartedAt < 180) {
          this.engine.cancelStroke();
        }
        if (this._pointers.size === 2) {
          this._startTwoFingerGesture();
        }
        return;
      }

      const pt = this.engine.screenToCanvas(ev.clientX, ev.clientY);
      const isMiddle = ev.button === 1;
      const isRight = ev.button === 2;

      // 1. Kéo khung nhìn (Space / chuột giữa / công cụ bàn tay)
      if (this._spaceDown || isMiddle || this.state.tool === 'pan') {
        this._mode = 'pan';
        this._panStart = { x: ev.clientX, y: ev.clientY, panX: this.state.panX, panY: this.state.panY };
        return;
      }

      // 2. Hút màu nhanh (Alt + click / nút hông bút / công cụ Eyedropper)
      if (this._altDown || isRight || this.state.tool === 'eyedropper') {
        this._mode = 'eyedrop';
        this._updateEyedropper(ev.clientX, ev.clientY, pt);
        return;
      }

      // 3. Nếu đang có Khung nổi biến đổi (Dán ảnh / Vùng chọn): kiểm tra kéo di chuyển hoặc co giãn góc
      if (this.engine.floatingSession) {
        const fs = this.engine.floatingSession;
        const cornerThreshold = 22 / Math.max(0.25, this.state.zoom);
        const nearBR = Math.hypot(pt.x - (fs.x + fs.w), pt.y - (fs.y + fs.h)) < cornerThreshold;
        const inside = pt.x >= fs.x && pt.x <= fs.x + fs.w && pt.y >= fs.y && pt.y <= fs.y + fs.h;
        if (nearBR) {
          this._mode = 'float_resize';
          this._floatDragStart = { px: pt.x, py: pt.y, x: fs.x, y: fs.y, w: fs.w, h: fs.h };
          return;
        }
        if (inside) {
          this._mode = 'float_drag';
          this._floatDragStart = { px: pt.x, py: pt.y, x: fs.x, y: fs.y, w: fs.w, h: fs.h };
          return;
        }
      }

      // 4. Đổ màu thông minh
      if (this.state.tool === 'fill') {
        await this.engine.applySmartFillAt(pt.x, pt.y);
        return;
      }

      // 5. Chèn chữ Text -> mở hộp nhập văn bản trực quan tại tọa độ bấm
      if (this.state.tool === 'text') {
        this.cb.onPlaceText?.(pt.x, pt.y);
        return;
      }

      // 6. Hình khối 2D
      if (this.state.tool === 'shape') {
        this._mode = 'shape';
        this.engine.shapePreview = { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y, constrainRatio: ev.shiftKey || this.state.shapeLockRatio };
        return;
      }

      // 7. Chọn vùng (Chữ nhật / Lasso)
      if (this.state.tool === 'select_rect' || this.state.tool === 'select_lasso') {
        this._mode = 'select';
        this.engine.selection = this.state.tool === 'select_rect'
          ? { kind: 'rect', startX: pt.x, startY: pt.y, rect: { x: pt.x, y: pt.y, w: 0, h: 0 } }
          : { kind: 'lasso', points: [{ x: pt.x, y: pt.y }], rect: { x: pt.x, y: pt.y, w: 1, h: 1 } };
        return;
      }

      // 8. Cắt khung Crop
      if (this.state.tool === 'crop') {
        this._mode = 'crop';
        this.engine.cropRect = { startX: pt.x, startY: pt.y, x: pt.x, y: pt.y, w: 0, h: 0 };
        return;
      }

      // 9. Vẽ tự do (Cọ / Bút chì / Tẩy) + Chạm giữ 450ms Hút màu trên cảm ứng
      this._mode = 'draw';
      this._strokeStartedAt = Date.now();
      if (ev.pointerType === 'touch') {
        this._clearHoldTimer();
        const holdX = ev.clientX, holdY = ev.clientY;
        this._holdEyedropTimer = setTimeout(() => {
          if (this._mode === 'draw' && !this._tapMoved && this._pointers.size === 1) {
            this.engine.cancelStroke();
            this._mode = 'eyedrop';
            this._updateEyedropper(holdX, holdY, pt);
          }
        }, 450);
      }
      const pressure = ev.pointerType === 'pen' && ev.pressure > 0 ? ev.pressure : 0.5;
      await this.engine.beginStroke({ x: pt.x, y: pt.y, pressure, t: ev.timeStamp || Date.now() }, ev.pointerType === 'pen');
    }

    _handlePointerMove(ev) {
      const pt = this.engine.screenToCanvas(ev.clientX, ev.clientY);
      if (ev.pointerType === 'mouse') {
        this.engine.cursorPreview = pt;
        if (this._mode === 'idle') this.engine.requestFullRender();
      }

      const tracked = this._pointers.get(ev.pointerId);
      if (!tracked) return;
      if (Math.hypot(ev.clientX - tracked.startX, ev.clientY - tracked.startY) > 10) {
        this._tapMoved = true;
        this._clearHoldTimer();
      }
      tracked.x = ev.clientX;
      tracked.y = ev.clientY;

      if (this._mode === 'gesture2' && this._pointers.size >= 2) {
        this._updateTwoFingerGesture();
        return;
      }
      if (this._mode === 'pan' && this._panStart) {
        this.state.panX = this._panStart.panX + (ev.clientX - this._panStart.x);
        this.state.panY = this._panStart.panY + (ev.clientY - this._panStart.y);
        this.engine.requestFullRender();
        return;
      }
      if (this._mode === 'eyedrop') {
        this._updateEyedropper(ev.clientX, ev.clientY, pt);
        return;
      }
      if (this._mode === 'float_drag' && this.engine.floatingSession && this._floatDragStart) {
        this.engine.floatingSession.x = Math.round(this._floatDragStart.x + (pt.x - this._floatDragStart.px));
        this.engine.floatingSession.y = Math.round(this._floatDragStart.y + (pt.y - this._floatDragStart.py));
        this.engine.requestFullRender();
        return;
      }
      if (this._mode === 'float_resize' && this.engine.floatingSession && this._floatDragStart) {
        const dx = pt.x - this._floatDragStart.px;
        const dy = pt.y - this._floatDragStart.py;
        const nw = Math.max(24, Math.round(this._floatDragStart.w + dx));
        const nh = ev.shiftKey
          ? Math.max(24, Math.round(nw * (this._floatDragStart.h / Math.max(1, this._floatDragStart.w))))
          : Math.max(24, Math.round(this._floatDragStart.h + dy));
        this.engine.floatingSession.w = nw;
        this.engine.floatingSession.h = nh;
        this.engine.requestFullRender();
        return;
      }
      if (this._mode === 'shape' && this.engine.shapePreview) {
        this.engine.shapePreview.x1 = pt.x;
        this.engine.shapePreview.y1 = pt.y;
        this.engine.shapePreview.constrainRatio = ev.shiftKey || this.state.shapeLockRatio;
        const lctx = this.engine.liveBuffer.getContext('2d');
        lctx.clearRect(0, 0, this.state.width, this.state.height);
        Paint.tools.draw2DShape(lctx, this.state.shapeType, this.engine.shapePreview.x0, this.engine.shapePreview.y0, pt.x, pt.y, {
          strokeColor: this.state.primaryColor,
          fillColor: this.state.secondaryColor,
          lineWidth: this.state.brushSize,
          opacity: this.state.brushOpacity,
          mode: this.state.shapeMode,
          dashed: this.state.shapeDashed,
          constrainRatio: this.engine.shapePreview.constrainRatio,
        });
        this.engine.requestFullRender();
        return;
      }
      if (this._mode === 'select' && this.engine.selection) {
        if (this.engine.selection.kind === 'rect') {
          const sx = this.engine.selection.startX;
          const sy = this.engine.selection.startY;
          this.engine.selection.rect = { x: Math.min(sx, pt.x), y: Math.min(sy, pt.y), w: Math.abs(pt.x - sx), h: Math.abs(pt.y - sy) };
        } else {
          this.engine.selection.points.push({ x: pt.x, y: pt.y });
          const xs = this.engine.selection.points.map((p) => p.x);
          const ys = this.engine.selection.points.map((p) => p.y);
          const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
          this.engine.selection.rect = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
        }
        this.engine.requestFullRender();
        return;
      }
      if (this._mode === 'crop' && this.engine.cropRect) {
        const sx = this.engine.cropRect.startX;
        const sy = this.engine.cropRect.startY;
        this.engine.cropRect.x = Math.max(0, Math.min(sx, pt.x));
        this.engine.cropRect.y = Math.max(0, Math.min(sy, pt.y));
        this.engine.cropRect.w = Math.min(this.state.width - this.engine.cropRect.x, Math.abs(pt.x - sx));
        this.engine.cropRect.h = Math.min(this.state.height - this.engine.cropRect.y, Math.abs(pt.y - sy));
        this.engine.requestFullRender();
        return;
      }
      if (this._mode === 'draw') {
        const evList = typeof ev.getCoalescedEvents === 'function' ? ev.getCoalescedEvents() : [ev];
        const samples = (evList.length ? evList : [ev]).map((ce) => {
          const p = this.engine.screenToCanvas(ce.clientX, ce.clientY);
          return {
            x: p.x,
            y: p.y,
            pressure: ce.pointerType === 'pen' && ce.pressure > 0 ? ce.pressure : 0.5,
            t: ce.timeStamp || Date.now(),
          };
        });
        this.engine.extendStroke(samples);
      }
    }

    async _handlePointerUp(ev) {
      this._clearHoldTimer();
      this._pointers.delete(ev.pointerId);

      // Gõ nhanh 2 ngón = Hoàn tác; Gõ nhanh 3 ngón = Làm lại (<240ms, không kéo)
      if (this._pointers.size === 0 && !this._tapMoved && Date.now() - this._tapStartedAt < 250) {
        if (this._tapMaxFingers === 2) {
          this.engine.cancelStroke();
          this._mode = 'idle';
          this.cb.onUndo?.();
          return;
        }
        if (this._tapMaxFingers >= 3) {
          this.engine.cancelStroke();
          this._mode = 'idle';
          this.cb.onRedo?.();
          return;
        }
      }

      if (this._mode === 'draw' && this._pointers.size === 0) {
        this.engine.endStroke();
      } else if (this._mode === 'eyedrop') {
        this.engine.eyedropperLoupe = null;
        this.engine.requestFullRender();
      } else if (this._mode === 'shape' && this.engine.shapePreview) {
        const layer = this.engine.layers.getActiveLayer();
        if (layer && !layer.locked) {
          await this.engine.layers.ensureLayerHydrated(layer);
          const lctx = layer.canvas.getContext('2d');
          const w = this.state.width, h = this.state.height;
          const before = lctx.getImageData(0, 0, w, h);
          lctx.save();
          if (layer.alphaLock) lctx.globalCompositeOperation = 'source-atop';
          lctx.drawImage(this.engine.liveBuffer, 0, 0);
          lctx.restore();
          const after = lctx.getImageData(0, 0, w, h);
          this.engine.history.pushRectStep(layer.id, { x: 0, y: 0, w, h }, before, after, w * h, 'Vẽ hình khối');
          layer.dirty = true;
          this.state.dirty = true;
          this.state.totalStrokes += 1;
          this.state.emit('stroke-end', { totalStrokes: this.state.totalStrokes });
        }
        this.engine.liveBuffer.getContext('2d').clearRect(0, 0, this.state.width, this.state.height);
        this.engine.shapePreview = null;
        this.engine.requestFullRender();
      } else if (this._mode === 'select' && this.engine.selection) {
        if (this.engine.selection.rect.w < 4 || this.engine.selection.rect.h < 4) {
          this.engine.selection = null;
        }
        this.state.emit('selection', this.engine.selection);
        this.engine.requestFullRender();
      } else if (this._mode === 'crop' && this.engine.cropRect) {
        this.state.emit('crop-ready', this.engine.cropRect);
      }

      if (this._pointers.size === 0) {
        this._mode = 'idle';
        this._panStart = null;
        this._gestureStart = null;
        this._floatDragStart = null;
      }
    }

    _updateEyedropper(clientX, clientY, pt) {
      const rect = this.el.getBoundingClientRect();
      const hex = this.engine.sampleColorAt(pt.x, pt.y, true);
      this.state.setPrimaryColor(hex);
      this.engine.eyedropperLoupe = {
        screenX: clientX - rect.left,
        screenY: clientY - rect.top,
        canvasX: pt.x,
        canvasY: pt.y,
        hex,
      };
      this.engine.requestFullRender();
    }

    _startTwoFingerGesture() {
      const pts = Array.from(this._pointers.values());
      if (pts.length < 2) return;
      this._mode = 'gesture2';
      const [a, b] = pts;
      this._gestureStart = {
        dist: Math.max(10, Math.hypot(b.x - a.x, b.y - a.y)),
        angle: Math.atan2(b.y - a.y, b.x - a.x),
        midX: (a.x + b.x) / 2,
        midY: (a.y + b.y) / 2,
        zoom: this.state.zoom,
        panX: this.state.panX,
        panY: this.state.panY,
        rot: this.state.rotationRad,
      };
    }

    _updateTwoFingerGesture() {
      const pts = Array.from(this._pointers.values());
      if (pts.length < 2 || !this._gestureStart) return;
      const [a, b] = pts;
      const dist = Math.max(10, Math.hypot(b.x - a.x, b.y - a.y));
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;

      this.state.zoom = Math.max(0.1, Math.min(16, this._gestureStart.zoom * (dist / this._gestureStart.dist)));
      this.state.panX = this._gestureStart.panX + (midX - this._gestureStart.midX);
      this.state.panY = this._gestureStart.panY + (midY - this._gestureStart.midY);
      if (!this.state.lockRotation) {
        this.state.rotationRad = this._gestureStart.rot + (ang - this._gestureStart.angle);
      }
      this.state.emit('viewport', { zoom: this.state.zoom });
      this.engine.requestFullRender();
    }

    _handleWheel(ev) {
      ev.preventDefault();
      if (ev.shiftKey && !this.state.lockRotation) {
        this.state.rotationRad += (ev.deltaY > 0 ? 1 : -1) * (Math.PI / 36);
      } else {
        const factor = ev.deltaY < 0 ? 1.12 : 0.89;
        this.state.zoom = Math.max(0.1, Math.min(16, this.state.zoom * factor));
      }
      this.state.emit('viewport', { zoom: this.state.zoom });
      this.engine.requestFullRender();
    }

    _handleKeyDown(ev) {
      const tag = String(ev.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || ev.target?.isContentEditable) return;

      if (ev.code === 'Space') { this._spaceDown = true; ev.preventDefault(); return; }
      if (ev.key === 'Alt') { this._altDown = true; return; }

      const k = String(ev.key || '').toLowerCase();
      const mod = ev.ctrlKey || ev.metaKey;
      if (mod && k === 'z' && !ev.shiftKey) { ev.preventDefault(); this.cb.onUndo?.(); return; }
      if (mod && (k === 'y' || (k === 'z' && ev.shiftKey))) { ev.preventDefault(); this.cb.onRedo?.(); return; }
      if (mod && k === 'c') { ev.preventDefault(); this.cb.onCopy?.(); return; }
      if (mod && k === 'x') { ev.preventDefault(); this.cb.onCut?.(); return; }
      if (mod && k === '0') { ev.preventDefault(); this.engine.fitCanvasToViewport(); return; }
      if (mod && k === '1') { ev.preventDefault(); this.state.zoom = 1; this.state.panX = 0; this.state.panY = 0; this.state.emit('viewport', { zoom: 1 }); this.engine.requestFullRender(); return; }
      if (!mod && k === 'x') { this.state.swapColors(); return; }
      if (!mod && k === '[') { this.state.set({ brushSize: Math.max(1, this.state.brushSize - 2) }, 'tool'); return; }
      if (!mod && k === ']') { this.state.set({ brushSize: Math.min(300, this.state.brushSize + 2) }, 'tool'); return; }
      if (!mod && k === 'b') { this.state.set({ tool: 'brush' }, 'tool'); return; }
      if (!mod && k === 'e') { this.state.set({ tool: 'eraser' }, 'tool'); return; }
      if (!mod && k === 'g') { this.state.set({ tool: 'fill' }, 'tool'); return; }
      if (!mod && k === 'i') { this.state.set({ tool: 'eyedropper' }, 'tool'); return; }
      if (k === 'escape') {
        if (this.engine.floatingSession) this.engine.cancelFloatingSession();
        else if (this.engine.selection) { this.engine.selection = null; this.engine.requestFullRender(); }
        else if (this.engine.cropRect) { this.engine.cropRect = null; this.engine.requestFullRender(); }
      }
    }

    _handleKeyUp(ev) {
      if (ev.code === 'Space') this._spaceDown = false;
      if (ev.key === 'Alt') this._altDown = false;
    }
  }

  Paint.input = Object.freeze({
    PaintInputController,
  });
})(typeof window !== 'undefined' ? window : globalThis);
