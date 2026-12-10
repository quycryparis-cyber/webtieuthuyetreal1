/**
 * ============================================================================
 * ✒️ PERFECT-FREEHAND MINI (MIT-Compatible Standalone Pressure Stroke Outliner)
 * (modules/dangluoicheptay/vendor/perfectFreehandMini.js)
 * ============================================================================
 * Zero-dependency, ~3 KB standalone pressure-sensitive stroke polygon outliner
 * inspired by Steve Ruiz's `perfect-freehand` algorithm (MIT).
 * Turns an array of centerline stroke points [{x, y, pressure?}] into a smooth
 * variable-width closed outline polygon with natural ballpoint entry/exit taper.
 * ============================================================================
 */
(function initPerfectFreehandMini(globalScope) {
  'use strict';

  const NS = (globalScope.NoirStudio = globalScope.NoirStudio || {});

  function dist(a, b) {
    return Math.hypot(b.x - a.x, b.y - a.y);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function getStroke(rawPoints, options = {}) {
    if (!Array.isArray(rawPoints) || rawPoints.length === 0) return [];
    const size = Number(options.size) || 2.4;
    const thinning = options.thinning != null ? Number(options.thinning) : 0.42;
    const smoothing = options.smoothing != null ? Number(options.smoothing) : 0.45;
    const streamline = options.streamline != null ? Number(options.streamline) : 0.45;
    const taperStart = Number(options.taperStart ?? size * 1.4);
    const taperEnd = Number(options.taperEnd ?? size * 1.8);
    const simulatePressure = options.simulatePressure !== false;

    const pts = [];
    for (let i = 0; i < rawPoints.length; i += 1) {
      const p = rawPoints[i];
      const px = Array.isArray(p) ? Number(p[0]) : Number(p?.x);
      const py = Array.isArray(p) ? Number(p[1]) : Number(p?.y);
      if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
      const prRaw = Array.isArray(p) ? Number(p[2] ?? 0.5) : Number(p?.pressure ?? p?.p ?? 0.5);
      pts.push({ x: px, y: py, pressure: Number.isFinite(prRaw) ? prRaw : 0.5 });
    }
    if (pts.length === 0) return [];

    if (pts.length === 1) {
      const r = size * 0.45;
      const circle = [];
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        circle.push([pts[0].x + Math.cos(a) * r, pts[0].y + Math.sin(a) * r]);
      }
      return circle;
    }

    // 1. Streamline smoothing & cumulative length
    const tStream = 0.15 + (1 - Math.max(0, Math.min(1, streamline))) * 0.85;
    const streamPts = [{ x: pts[0].x, y: pts[0].y, pressure: pts[0].pressure, d: 0, run: 0 }];
    let totalLen = 0;
    for (let i = 1; i < pts.length; i += 1) {
      const prev = streamPts[streamPts.length - 1];
      const nx = lerp(prev.x, pts[i].x, tStream);
      const ny = lerp(prev.y, pts[i].y, tStream);
      const d = dist(prev, { x: nx, y: ny });
      if (d < 0.05 && i < pts.length - 1) continue;
      totalLen += d;
      streamPts.push({ x: nx, y: ny, pressure: pts[i].pressure, d, run: totalLen });
    }
    if (streamPts.length < 2) {
      streamPts.push({ x: pts[pts.length - 1].x + 0.2, y: pts[pts.length - 1].y + 0.2, pressure: 0.5, d: 0.28, run: 0.28 });
      totalLen = 0.28;
    }

    // 2. Left & right outline points using velocity-simulated pressure + entry/exit taper
    const leftPts = [];
    const rightPts = [];
    let prevPressure = streamPts[0].pressure;
    const minR = Math.max(0.18, size * 0.16);

    for (let i = 0; i < streamPts.length; i += 1) {
      const curr = streamPts[i];
      const prev = streamPts[Math.max(0, i - 1)];
      const next = streamPts[Math.min(streamPts.length - 1, i + 1)];
      let tx = next.x - prev.x;
      let ty = next.y - prev.y;
      const tLen = Math.hypot(tx, ty) || 1;
      tx /= tLen;
      ty /= tLen;
      const nx = -ty;
      const ny = tx;

      let pressure = curr.pressure;
      if (simulatePressure) {
        const speedNorm = Math.min(1, curr.d / Math.max(1.2, size * 2.4));
        const rp = Math.min(1, 1 - speedNorm * 0.65);
        pressure = lerp(prevPressure, rp, 0.32 + (1 - smoothing) * 0.25);
        prevPressure = pressure;
      }

      let radius = size * (0.5 - thinning * (0.5 - pressure));
      if (taperStart > 0 && curr.run < taperStart) {
        const ts = Math.max(0.18, curr.run / taperStart);
        radius *= ts;
      }
      const rem = totalLen - curr.run;
      if (taperEnd > 0 && rem < taperEnd) {
        const te = Math.max(0.14, rem / taperEnd);
        radius *= te;
      }
      radius = Math.max(minR, radius);

      leftPts.push([curr.x + nx * radius, curr.y + ny * radius]);
      rightPts.push([curr.x - nx * radius, curr.y - ny * radius]);
    }

    return [...leftPts, ...rightPts.reverse()];
  }

  function drawStrokeOutline(ctx, rawPoints, options = {}) {
    const poly = getStroke(rawPoints, options);
    if (!poly.length) return;
    ctx.beginPath();
    ctx.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i += 1) {
      const prev = poly[i - 1];
      const cur = poly[i];
      const mx = (prev[0] + cur[0]) * 0.5;
      const my = (prev[1] + cur[1]) * 0.5;
      ctx.quadraticCurveTo(prev[0], prev[1], mx, my);
    }
    ctx.closePath();
    ctx.fill();
  }

  const api = Object.freeze({ getStroke, drawStrokeOutline, version: '1.2.2-mini' });
  NS.perfectFreehand = api;
  globalScope.PerfectFreehandMini = api;
})(typeof window !== 'undefined' ? window : globalThis);
