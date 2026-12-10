/**
 * ============================================================================
 * 🎨 MOD 56 — PAINT STUDIO: THƯỚC ĐỐI XỨNG (SYMMETRY) & LƯỚI VẼ (v223)
 * (modules/paint/paintSymmetry.js)
 * ============================================================================
 * - 4 chế độ đối xứng: Dọc, Ngang, Tứ giác, Kính vạn hoa (6 / 8 / 12 trục)
 * - Lưới kẻ tùy chỉnh (16–128px), lưới quy tắc 1/3 và Lưới điểm ảnh khi >= 800%
 * ============================================================================
 */
(function initBiPaintSymmetry(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const Paint = (NS.paintModules = NS.paintModules || {});

  function expandPointSymmetry(pt, state) {
    const mode = state?.symmetryMode || 'none';
    if (mode === 'none') return [pt];
    const cx = (Number(state.symmetryCx ?? 0.5)) * state.width;
    const cy = (Number(state.symmetryCy ?? 0.5)) * state.height;
    const { x, y, pressure, t } = pt;

    if (mode === 'vertical') {
      return [pt, { x: 2 * cx - x, y, pressure, t }];
    }
    if (mode === 'horizontal') {
      return [pt, { x, y: 2 * cy - y, pressure, t }];
    }
    if (mode === 'quad') {
      return [
        pt,
        { x: 2 * cx - x, y, pressure, t },
        { x, y: 2 * cy - y, pressure, t },
        { x: 2 * cx - x, y: 2 * cy - y, pressure, t },
      ];
    }
    if (mode === 'kaleidoscope') {
      const n = Math.max(4, Math.min(16, Number(state.symmetryAxes || 8)));
      const dx = x - cx;
      const dy = y - cy;
      const out = [];
      for (let k = 0; k < n; k += 1) {
        const ang = (Math.PI * 2 * k) / n;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        out.push({
          x: cx + dx * cosA - dy * sinA,
          y: cy + dx * sinA + dy * cosA,
          pressure,
          t,
        });
        if (state.symmetryMirror) {
          // Phản chiếu gương trong từng cánh hoa
          const mx = -dx;
          out.push({
            x: cx + mx * cosA - dy * sinA,
            y: cy + mx * sinA + dy * cosA,
            pressure,
            t,
          });
        }
      }
      return out;
    }
    return [pt];
  }

  function expandStrokePaths(rawPoints, state) {
    if (!rawPoints || !rawPoints.length) return [];
    const firstExp = expandPointSymmetry(rawPoints[0], state);
    const branchCount = firstExp.length;
    if (branchCount === 1) return [rawPoints];
    const branches = Array.from({ length: branchCount }, () => []);
    for (let i = 0; i < rawPoints.length; i += 1) {
      const exp = expandPointSymmetry(rawPoints[i], state);
      for (let b = 0; b < branchCount; b += 1) {
        branches[b].push(exp[b]);
      }
    }
    return branches;
  }

  function drawSymmetryAndGridOverlay(ctx, state, canvasToScreen) {
    if (!ctx || !state) return;
    const w = state.width;
    const h = state.height;

    // 1. Lưới kẻ (Grid Overlay)
    if (state.gridVisible) {
      const step = Math.max(8, Math.min(256, Number(state.gridSize || 32)));
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = step; gx < w; gx += step) {
        const p0 = canvasToScreen(gx, 0);
        const p1 = canvasToScreen(gx, h);
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
      }
      for (let gy = step; gy < h; gy += step) {
        const p0 = canvasToScreen(0, gy);
        const p1 = canvasToScreen(w, gy);
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 2. Lưới quy tắc 1/3 (căn bố cục bìa truyện)
    if (state.ruleOfThirds) {
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      [1 / 3, 2 / 3].forEach((r) => {
        const vx0 = canvasToScreen(w * r, 0);
        const vx1 = canvasToScreen(w * r, h);
        ctx.moveTo(vx0.x, vx0.y); ctx.lineTo(vx1.x, vx1.y);
        const hy0 = canvasToScreen(0, h * r);
        const hy1 = canvasToScreen(w, h * r);
        ctx.moveTo(hy0.x, hy0.y); ctx.lineTo(hy1.x, hy1.y);
      });
      ctx.stroke();
      ctx.restore();
    }

    // 3. Lưới điểm ảnh (Pixel Grid tự động bật khi phóng to >= 800%)
    if (state.pixelGridAuto && state.zoom >= 8.0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 0.7;
      const maxLines = 160;
      const pTopLeft = canvasToScreen(0, 0);
      const stepPx = state.zoom;
      if (stepPx >= 7) {
        ctx.beginPath();
        const startX = Math.max(0, Math.floor(-pTopLeft.x / stepPx));
        const endX = Math.min(w, startX + maxLines);
        const startY = Math.max(0, Math.floor(-pTopLeft.y / stepPx));
        const endY = Math.min(h, startY + maxLines);
        for (let gx = startX; gx <= endX; gx += 1) {
          const p0 = canvasToScreen(gx, startY);
          const p1 = canvasToScreen(gx, endY);
          ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y);
        }
        for (let gy = startY; gy <= endY; gy += 1) {
          const p0 = canvasToScreen(startX, gy);
          const p1 = canvasToScreen(endX, gy);
          ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Trục Đối Xứng (Symmetry Axes)
    if (state.symmetryMode && state.symmetryMode !== 'none') {
      const cx = (state.symmetryCx ?? 0.5) * w;
      const cy = (state.symmetryCy ?? 0.5) * h;
      const center = canvasToScreen(cx, cy);
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
      ctx.setLineDash([7, 5]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (state.symmetryMode === 'vertical' || state.symmetryMode === 'quad') {
        const a = canvasToScreen(cx, 0);
        const b = canvasToScreen(cx, h);
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      }
      if (state.symmetryMode === 'horizontal' || state.symmetryMode === 'quad') {
        const a = canvasToScreen(0, cy);
        const b = canvasToScreen(w, cy);
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      }
      if (state.symmetryMode === 'kaleidoscope') {
        const n = Math.max(4, Math.min(16, Number(state.symmetryAxes || 8)));
        const rad = Math.hypot(w, h);
        for (let k = 0; k < n; k += 1) {
          const ang = (Math.PI * 2 * k) / n;
          const pEnd = canvasToScreen(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad);
          ctx.moveTo(center.x, center.y);
          ctx.lineTo(pEnd.x, pEnd.y);
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#f43f5e';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(center.x, center.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  Paint.symmetry = Object.freeze({
    expandPointSymmetry,
    expandStrokePaths,
    drawSymmetryAndGridOverlay,
  });
})(typeof window !== 'undefined' ? window : globalThis);
