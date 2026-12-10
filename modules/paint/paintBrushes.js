/**
 * ============================================================================
 * 🎨 MOD 56 — PAINT STUDIO: ĐỘNG CƠ 7 CỌ ĐA CHẤT LIỆU + BỘ LỌC 1-EURO (v223)
 * (modules/paint/paintBrushes.js)
 * ============================================================================
 * - 1-Euro Filter (Casiez et al.): lọc rung mạnh khi kéo chậm, bám sát khi kéo nhanh!
 * - Tái sử dụng `NoirPerfectFreehand` (~3.5 KB MIT) cục bộ cho Bút bi, Bút máy, Dạ quang.
 * - 7 chất liệu cọ + Bút chì sắc nét (pixel-crisp) + Tẩy mềm/cứng.
 * ============================================================================
 */
(function initBiPaintBrushes(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const Paint = (NS.paintModules = NS.paintModules || {});

  /**
   * Bộ lọc 1-Euro 1D — chống run tay tự thích ứng theo vận tốc di chuyển
   */
  class OneEuroScalar {
    constructor(minCutoff = 1.2, beta = 0.04, dCutoff = 1.0) {
      this.minCutoff = minCutoff;
      this.beta = beta;
      this.dCutoff = dCutoff;
      this.xPrev = null;
      this.dxPrev = 0;
      this.tPrev = null;
    }
    _alpha(cutoff, dt) {
      const tau = 1.0 / (2 * Math.PI * Math.max(0.001, cutoff));
      return 1.0 / (1.0 + tau / Math.max(0.0005, dt));
    }
    filter(val, tMs) {
      if (this.xPrev === null) {
        this.xPrev = val;
        this.dxPrev = 0;
        this.tPrev = tMs;
        return val;
      }
      const dt = Math.max(0.001, (tMs - this.tPrev) / 1000);
      this.tPrev = tMs;
      const dx = (val - this.xPrev) / dt;
      const aD = this._alpha(this.dCutoff, dt);
      const dxHat = aD * dx + (1 - aD) * this.dxPrev;
      this.dxPrev = dxHat;
      const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
      const aX = this._alpha(cutoff, dt);
      const xHat = aX * val + (1 - aX) * this.xPrev;
      this.xPrev = xHat;
      return xHat;
    }
  }

  class OneEuroStrokeStabilizer {
    constructor(strengthPct = 25) {
      const s = Math.max(0, Math.min(100, Number(strengthPct) || 0)) / 100;
      this.enabled = s >= 0.02;
      // strength=0 -> hầu như không lọc; strength=100 -> lọc cực mượt
      const minCutoff = 6.5 - s * 5.8; // 6.5 -> 0.7 Hz
      const beta = 0.14 - s * 0.125;   // 0.14 -> 0.015
      this.fx = new OneEuroScalar(minCutoff, beta, 1.2);
      this.fy = new OneEuroScalar(minCutoff, beta, 1.2);
    }
    process(pt) {
      if (!this.enabled) return pt;
      const t = Number(pt.t || Date.now());
      return {
        x: this.fx.filter(pt.x, t),
        y: this.fy.filter(pt.y, t),
        pressure: pt.pressure ?? 0.5,
        t,
      };
    }
  }

  function hexToRgba(hex, alpha = 1) {
    const clean = String(hex || '#000000').replace('#', '');
    const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
    const n = parseInt(full.slice(0, 6), 16) || 0;
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
  }

  // Bộ đệm họa tiết cọ hạt (tự giải phóng khi nhận bi:ram-pressure!)
  const stampCache = new Map();
  function clearBrushStampCache() {
    for (const cv of stampCache.values()) {
      try { cv.width = 0; cv.height = 0; } catch (_e) {}
    }
    stampCache.clear();
  }

  function getGrainStamp(color, size) {
    const bucketSz = Math.max(8, Math.min(128, Math.round(size / 4) * 4));
    const key = `grain:${color}:${bucketSz}`;
    if (stampCache.has(key)) return stampCache.get(key);
    if (stampCache.size > 16) clearBrushStampCache();
    const cv = document.createElement('canvas');
    cv.width = bucketSz;
    cv.height = bucketSz;
    const c = cv.getContext('2d');
    const half = bucketSz / 2;
    let seed = bucketSz * 131 + 7919;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    c.fillStyle = color;
    const dots = Math.min(280, Math.max(36, Math.round(bucketSz * 3.8)));
    for (let i = 0; i < dots; i += 1) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * (half * 0.92);
      const px = half + Math.cos(ang) * rad;
      const py = half + Math.sin(ang) * rad;
      c.globalAlpha = (1 - rad / half) * (0.28 + rand() * 0.55);
      c.fillRect(px, py, Math.max(1, bucketSz * 0.07), Math.max(1, bucketSz * 0.07));
    }
    stampCache.set(key, cv);
    return cv;
  }

  /**
   * Vẽ toàn bộ 1 đường nét (hoặc đoạn nét) lên Live Stroke Canvas theo đúng chất liệu cọ
   */
  function renderFreehandPath(ctx, points, opts = {}) {
    if (!ctx || !points || !points.length) return;
    const brushType = opts.brushType || 'ballpoint';
    const size = Math.max(1, Number(opts.size || 8));
    const color = opts.color || '#1e293b';
    const opacity = Math.max(0.02, Math.min(1, Number(opts.opacity ?? 1.0)));
    const isEraser = Boolean(opts.isEraser);

    ctx.save();
    if (isEraser) {
      ctx.globalCompositeOperation = 'source-over';
    } else if (brushType === 'highlighter') {
      ctx.globalCompositeOperation = 'multiply';
    }

    // 1. Bút chì pixel-crisp (MS Paint classic)
    if (brushType === 'pencil' && !isEraser) {
      ctx.fillStyle = color;
      ctx.globalAlpha = opacity;
      const r = Math.max(1, Math.round(size));
      for (let i = 0; i < points.length; i += 1) {
        const p0 = i > 0 ? points[i - 1] : points[i];
        const p1 = points[i];
        const dist = Math.max(1, Math.ceil(Math.hypot(p1.x - p0.x, p1.y - p0.y)));
        for (let s = 0; s <= dist; s += 1) {
          const u = s / dist;
          const bx = Math.round(p0.x + (p1.x - p0.x) * u - r / 2);
          const by = Math.round(p0.y + (p1.y - p0.y) * u - r / 2);
          ctx.fillRect(bx, by, r, r);
        }
      }
      ctx.restore();
      return;
    }

    // 2. Bút bi, Bút máy thanh đậm, Bút dạ quang, Tẩy cứng -> tái sử dụng `NoirPerfectFreehand` (~3.5KB MIT)
    const pf = global.NoirPerfectFreehand || NS.perfectFreehand || null;
    if (pf?.getStroke && (brushType === 'ballpoint' || brushType === 'calligraphy' || brushType === 'highlighter' || isEraser)) {
      const pfInput = points.map((p) => ({ x: p.x, y: p.y, pressure: p.pressure ?? 0.5 }));
      const outline = pf.getStroke(pfInput, {
        size: Math.max(1.5, size),
        thinning: brushType === 'calligraphy' ? 0.72 : (brushType === 'highlighter' ? 0.08 : (isEraser ? 0.05 : 0.34)),
        smoothing: 0.45,
        streamline: 0.32,
        taperStart: brushType === 'calligraphy' ? size * 1.4 : (brushType === 'ballpoint' ? size * 0.4 : 0),
        taperEnd: brushType === 'calligraphy' ? size * 1.8 : (brushType === 'ballpoint' ? size * 0.55 : 0),
        simulatePressure: !opts.hasStylusPressure,
      });
      if (outline && outline.length >= 3) {
        if (isEraser && !opts.eraserHard) {
          ctx.shadowColor = color;
          ctx.shadowBlur = Math.max(2, size * 0.35);
        }
        ctx.fillStyle = isEraser ? color : hexToRgba(color, brushType === 'highlighter' ? Math.min(0.45, opacity) : opacity);
        if (typeof pf.drawOutlinePolygon === 'function') {
          pf.drawOutlinePolygon(ctx, outline, true);
        } else {
          const px = (pt) => (Array.isArray(pt) ? pt[0] : pt.x);
          const py = (pt) => (Array.isArray(pt) ? pt[1] : pt.y);
          ctx.beginPath();
          const n = outline.length;
          const x0 = px(outline[0]);
          const y0 = py(outline[0]);
          ctx.moveTo(x0, y0);
          for (let i = 0; i < n; i += 1) {
            const pA = outline[i];
            const pB = outline[(i + 1) % n];
            const ax = px(pA), ay = py(pA);
            const bx = px(pB), by = py(pB);
            ctx.quadraticCurveTo(ax, ay, (ax + bx) * 0.5, (ay + by) * 0.5);
          }
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        return;
      }
    }

    // 3. Cọ kết cấu: Bút chì than (Graphite), Màu nước (Watercolor), Bình xịt (Airbrush)
    const step = Math.max(1.2, size * (brushType === 'airbrush' ? 0.25 : 0.18));
    if (brushType === 'graphite') {
      const stamp = getGrainStamp(color, size);
      ctx.globalAlpha = opacity;
      _walkInterpolated(points, step, (x, y, pr) => {
        const d = Math.max(2, size * (0.65 + pr * 0.65));
        ctx.drawImage(stamp, x - d / 2, y - d / 2, d, d);
      });
    } else if (brushType === 'watercolor') {
      // Màu nước: tâm trong loang, viền hơi đậm đọng mực
      _walkInterpolated(points, Math.max(2, size * 0.22), (x, y, pr) => {
        const r = Math.max(2, (size * (0.65 + pr * 0.55)) / 2);
        const grad = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
        grad.addColorStop(0, hexToRgba(color, opacity * 0.14));
        grad.addColorStop(0.72, hexToRgba(color, opacity * 0.22));
        grad.addColorStop(0.94, hexToRgba(color, opacity * 0.34));
        grad.addColorStop(1, hexToRgba(color, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (brushType === 'airbrush') {
      _walkInterpolated(points, Math.max(2, size * 0.24), (x, y, pr) => {
        const r = Math.max(3, (size * (0.7 + pr * 0.5)) / 2);
        const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, hexToRgba(color, opacity * 0.28));
        grad.addColorStop(0.55, hexToRgba(color, opacity * 0.11));
        grad.addColorStop(1, hexToRgba(color, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      });
    } else {
      // Fallback mượt chuẩn Canvas 2D
      ctx.strokeStyle = hexToRgba(color, opacity);
      ctx.lineWidth = size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i += 1) {
        const prev = points[i - 1];
        const cur = points[i];
        ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + cur.x) / 2, (prev.y + cur.y) / 2);
      }
      ctx.lineTo(points[points.length - 1].x, points[points.length - 1].y);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Cọ làm nhòe (Smudge): kéo hòa trộn màu trực tiếp từ lớp hoạt động
   */
  function applySmudgeSegment(layerCtx, p0, p1, size, strength = 0.55) {
    if (!layerCtx || !p0 || !p1) return;
    const r = Math.max(3, Math.round(size / 2));
    const d = r * 2;
    const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    const steps = Math.max(1, Math.min(28, Math.ceil(dist / Math.max(2, r * 0.35))));
    const tmp = document.createElement('canvas');
    tmp.width = d;
    tmp.height = d;
    const tctx = tmp.getContext('2d');
    const srcCv = layerCtx.canvas;
    for (let i = 0; i < steps; i += 1) {
      const u0 = i / steps;
      const u1 = (i + 1) / steps;
      const sx = p0.x + (p1.x - p0.x) * u0;
      const sy = p0.y + (p1.y - p0.y) * u0;
      const dx = p0.x + (p1.x - p0.x) * u1;
      const dy = p0.y + (p1.y - p0.y) * u1;
      tctx.clearRect(0, 0, d, d);
      tctx.save();
      tctx.beginPath();
      tctx.arc(r, r, r, 0, Math.PI * 2);
      tctx.clip();
      tctx.drawImage(srcCv, sx - r, sy - r, d, d, 0, 0, d, d);
      tctx.restore();
      layerCtx.save();
      layerCtx.globalAlpha = Math.max(0.12, Math.min(0.85, strength));
      layerCtx.drawImage(tmp, dx - r, dy - r);
      layerCtx.restore();
    }
    tmp.width = 0;
    tmp.height = 0;
  }

  function _walkInterpolated(points, step, cb) {
    if (!points.length) return;
    if (points.length === 1) {
      cb(points[0].x, points[0].y, points[0].pressure ?? 0.5);
      return;
    }
    let acc = 0;
    cb(points[0].x, points[0].y, points[0].pressure ?? 0.5);
    for (let i = 1; i < points.length; i += 1) {
      const p0 = points[i - 1];
      const p1 = points[i];
      const segLen = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      if (segLen < 0.01) continue;
      let d = step - acc;
      while (d <= segLen) {
        const u = d / segLen;
        cb(
          p0.x + (p1.x - p0.x) * u,
          p0.y + (p1.y - p0.y) * u,
          (p0.pressure ?? 0.5) + ((p1.pressure ?? 0.5) - (p0.pressure ?? 0.5)) * u
        );
        d += step;
      }
      acc = segLen - (d - step);
    }
  }

  Paint.brushes = Object.freeze({
    OneEuroStrokeStabilizer,
    renderFreehandPath,
    applySmudgeSegment,
    clearBrushStampCache,
    hexToRgba,
  });
})(typeof window !== 'undefined' ? window : globalThis);
