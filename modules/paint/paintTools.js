/**
 * ============================================================================
 * 🎨 MOD 56 — PAINT STUDIO: CÔNG CỤ LÕI (FLOOD FILL, QUICKSHAPE, 12 SHAPES,
 *    EYEDROPPER, SELECTION/LASSO & TEXT) (v223)
 * (modules/paint/paintTools.js)
 * ============================================================================
 */
(function initBiPaintTools(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const Paint = (NS.paintModules = NS.paintModules || {});

  function parseHexColorRgba(hex) {
    const clean = String(hex || '#000000').replace('#', '');
    const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
    const n = parseInt(full.slice(0, 6), 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
  }

  function rgbToHex(r, g, b) {
    const to2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return `#${to2(r)}${to2(g)}${to2(b)}`;
  }

  /**
   * 1. SMART SCANLINE FLOOD FILL (Uint32Array + Int32Array stack, phi đệ quy)
   *    - Độ loang màu (Tolerance 0..100) dùng bình phương khoảng cách (0 Math.sqrt!)
   *    - Giãn mép chống viền răng cưa trắng (Expand 0 | 1 | 2 px Morphological Dilation)
   *    - Hỗ trợ lấy biên từ Lớp nét chuẩn (Reference Layer) hoặc ảnh gộp!
   */
  function smartScanlineFloodFill(sampleImgData, targetImgData, startX, startY, fillHex, opts = {}) {
    const w = sampleImgData.width;
    const h = sampleImgData.height;
    const sx = Math.round(startX);
    const sy = Math.round(startY);
    if (sx < 0 || sx >= w || sy < 0 || sy >= h) return { changed: false };

    const tol = Math.max(0, Math.min(100, Number(opts.tolerance ?? 24)));
    const expandPx = Math.max(0, Math.min(2, Math.round(Number(opts.expand ?? 1))));
    const tolSq = Math.round((tol * 4.41) * (tol * 4.41));

    const sData = sampleImgData.data;
    const tData = targetImgData.data;
    const tU32 = new Uint32Array(tData.buffer);
    const [fr, fg, fb, fa] = parseHexColorRgba(fillHex);
    const fillPack = ((fa << 24) | (fb << 16) | (fg << 8) | fr) >>> 0;

    const p0 = (sy * w + sx) * 4;
    const r0 = sData[p0], g0 = sData[p0 + 1], b0 = sData[p0 + 2], a0 = sData[p0 + 3];

    // Nếu điểm bấm đã cùng màu trên cùng lớp đích (và tolerance thấp) -> bỏ qua
    if (sampleImgData === targetImgData && r0 === fr && g0 === fg && b0 === fb && a0 === fa) {
      return { changed: false };
    }

    const mask = new Uint8Array(w * h);
    const stack = new Int32Array(w * h * 2);
    let sp = 0;

    const matches = (pos) => {
      if (mask[pos]) return false;
      const o = pos * 4;
      const dr = sData[o] - r0;
      const dg = sData[o + 1] - g0;
      const db = sData[o + 2] - b0;
      const da = sData[o + 3] - a0;
      return (dr * dr + dg * dg + db * db + da * da) <= tolSq;
    };

    stack[sp++] = sx;
    stack[sp++] = sy;

    let minX = sx, maxX = sx, minY = sy, maxY = sy;
    let filledCount = 0;

    while (sp > 0) {
      const y = stack[--sp];
      let x = stack[--sp];
      const row = y * w;
      if (mask[row + x] || !matches(row + x)) continue;

      let lx = x;
      while (lx > 0 && matches(row + lx - 1)) lx -= 1;
      let rx = x;
      while (rx < w - 1 && matches(row + rx + 1)) rx += 1;

      if (lx < minX) minX = lx;
      if (rx > maxX) maxX = rx;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      let spanAbove = false;
      let spanBelow = false;
      for (let cx = lx; cx <= rx; cx += 1) {
        const pos = row + cx;
        mask[pos] = 1;
        filledCount += 1;

        if (y > 0) {
          const upMatch = matches(pos - w);
          if (!spanAbove && upMatch) {
            if (sp + 2 < stack.length) { stack[sp++] = cx; stack[sp++] = y - 1; }
            spanAbove = true;
          } else if (spanAbove && !upMatch) {
            spanAbove = false;
          }
        }
        if (y < h - 1) {
          const dnMatch = matches(pos + w);
          if (!spanBelow && dnMatch) {
            if (sp + 2 < stack.length) { stack[sp++] = cx; stack[sp++] = y + 1; }
            spanBelow = true;
          } else if (spanBelow && !dnMatch) {
            spanBelow = false;
          }
        }
      }
    }

    if (filledCount === 0) return { changed: false };

    // Anti-Halo Expand (Morphological Dilation 1–2px chống viền răng cưa trắng!)
    let finalMask = mask;
    if (expandPx > 0) {
      minX = Math.max(0, minX - expandPx);
      minY = Math.max(0, minY - expandPx);
      maxX = Math.min(w - 1, maxX + expandPx);
      maxY = Math.min(h - 1, maxY + expandPx);
      for (let pass = 0; pass < expandPx; pass += 1) {
        const nextMask = new Uint8Array(finalMask);
        for (let y = minY; y <= maxY; y += 1) {
          const row = y * w;
          for (let x = minX; x <= maxX; x += 1) {
            const p = row + x;
            if (finalMask[p]) continue;
            if (
              (x > 0 && finalMask[p - 1]) ||
              (x < w - 1 && finalMask[p + 1]) ||
              (y > 0 && finalMask[p - w]) ||
              (y < h - 1 && finalMask[p + w])
            ) {
              nextMask[p] = 1;
            }
          }
        }
        finalMask = nextMask;
      }
    }

    // Ghi màu đích bằng Uint32Array (hỗ trợ cả Alpha Lock nếu bật!)
    const alphaLock = Boolean(opts.alphaLock);
    for (let y = minY; y <= maxY; y += 1) {
      const row = y * w;
      for (let x = minX; x <= maxX; x += 1) {
        const pos = row + x;
        if (!finalMask[pos]) continue;
        if (alphaLock && tData[pos * 4 + 3] === 0) continue;
        tU32[pos] = fillPack;
      }
    }

    return {
      changed: true,
      filledCount,
      dirtyRect: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 },
    };
  }

  /**
   * 2. QUICKSHAPE DETECTOR (giữ yên 0.45s -> tự nắn Đường thẳng, Hình tròn, Elip, Tam giác, Chữ nhật)
   */
  function rdpSimplify(pts, eps) {
    if (pts.length <= 2) return pts.slice();
    const first = pts[0];
    const last = pts[pts.length - 1];
    const dx = last.x - first.x;
    const dy = last.y - first.y;
    const lenSq = dx * dx + dy * dy || 1e-6;
    let maxDist = 0;
    let idx = 0;
    for (let i = 1; i < pts.length - 1; i += 1) {
      const t = Math.max(0, Math.min(1, ((pts[i].x - first.x) * dx + (pts[i].y - first.y) * dy) / lenSq));
      const px = first.x + t * dx;
      const py = first.y + t * dy;
      const dist = Math.hypot(pts[i].x - px, pts[i].y - py);
      if (dist > maxDist) { maxDist = dist; idx = i; }
    }
    if (maxDist > eps) {
      const left = rdpSimplify(pts.slice(0, idx + 1), eps);
      const right = rdpSimplify(pts.slice(idx), eps);
      return left.slice(0, -1).concat(right);
    }
    return [first, last];
  }

  function detectQuickShape(points) {
    if (!points || points.length < 5) return null;
    let totalLen = 0;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < points.length; i += 1) {
      const p = points[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      if (i > 0) totalLen += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y);
    }
    if (totalLen < 24) return null;

    const p0 = points[0];
    const pn = points[points.length - 1];
    const endDist = Math.hypot(pn.x - p0.x, pn.y - p0.y);

    // 1. Đường thẳng: max độ lệch vuông góc < 4.5% tổng chiều dài
    if (endDist > totalLen * 0.86) {
      let maxDev = 0;
      const dx = pn.x - p0.x, dy = pn.y - p0.y;
      const lenSq = dx * dx + dy * dy || 1;
      for (let i = 1; i < points.length - 1; i += 1) {
        const t = ((points[i].x - p0.x) * dx + (points[i].y - p0.y) * dy) / lenSq;
        const dev = Math.hypot(points[i].x - (p0.x + t * dx), points[i].y - (p0.y + t * dy));
        if (dev > maxDev) maxDev = dev;
      }
      if (maxDev / totalLen < 0.055) {
        return { kind: 'line', x0: p0.x, y0: p0.y, x1: pn.x, y1: pn.y };
      }
    }

    // 2. Hình khép kín (Tròn / Elip / Tam giác / Chữ nhật)
    const diag = Math.hypot(maxX - minX, maxY - minY);
    if (endDist < totalLen * 0.30 && diag >= 20) {
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const rx = Math.max(4, (maxX - minX) / 2);
      const ry = Math.max(4, (maxY - minY) / 2);
      // Kiểm tra Elip / Hình tròn
      let sumU = 0, sumU2 = 0;
      for (const p of points) {
        const u = Math.sqrt(((p.x - cx) / rx) ** 2 + ((p.y - cy) / ry) ** 2);
        sumU += u;
        sumU2 += u * u;
      }
      const meanU = sumU / points.length;
      const stdU = Math.sqrt(Math.max(0, sumU2 / points.length - meanU * meanU));
      if (stdU < 0.145) {
        const ratio = rx / ry;
        if (ratio >= 0.84 && ratio <= 1.18) {
          const r = (rx + ry) / 2;
          return { kind: 'circle', cx, cy, rx: r, ry: r };
        }
        return { kind: 'ellipse', cx, cy, rx, ry };
      }

      // Kiểm tra Đa giác (Tam giác / Chữ nhật) qua Ramer-Douglas-Peucker
      const simp = rdpSimplify(points, diag * 0.055);
      // Bỏ đỉnh cuối nếu trùng đỉnh đầu
      const verts = simp.length > 2 && Math.hypot(simp[0].x - simp[simp.length - 1].x, simp[0].y - simp[simp.length - 1].y) < diag * 0.22
        ? simp.slice(0, -1)
        : simp;
      if (verts.length === 3) {
        return { kind: 'polygon', vertices: verts };
      }
      if (verts.length === 4) {
        return { kind: 'rect', x: minX, y: minY, w: maxX - minX, h: maxY - minY };
      }
    }
    return null;
  }

  function renderQuickShape(ctx, qShape, opts = {}) {
    if (!ctx || !qShape) return;
    ctx.save();
    ctx.strokeStyle = opts.color || '#1e293b';
    ctx.lineWidth = Math.max(1.5, Number(opts.size || 6));
    ctx.globalAlpha = Math.max(0.05, Math.min(1, Number(opts.opacity ?? 1)));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (qShape.kind === 'line') {
      ctx.moveTo(qShape.x0, qShape.y0);
      ctx.lineTo(qShape.x1, qShape.y1);
    } else if (qShape.kind === 'circle' || qShape.kind === 'ellipse') {
      ctx.ellipse(qShape.cx, qShape.cy, qShape.rx, qShape.ry, 0, 0, Math.PI * 2);
    } else if (qShape.kind === 'rect') {
      ctx.rect(qShape.x, qShape.y, qShape.w, qShape.h);
    } else if (qShape.kind === 'polygon' && qShape.vertices?.length >= 3) {
      ctx.moveTo(qShape.vertices[0].x, qShape.vertices[0].y);
      for (let i = 1; i < qShape.vertices.length; i += 1) ctx.lineTo(qShape.vertices[i].x, qShape.vertices[i].y);
      ctx.closePath();
    }
    ctx.stroke();
    ctx.restore();
  }

  /**
   * 3. 12 HÌNH KHỐI 2D MS PAINT CHUẨN (Stroke / Fill / Both + Dashed + Shift-Constrain)
   */
  function draw2DShape(ctx, shapeType, x0, y0, x1, y1, opts = {}) {
    if (!ctx) return;
    let dx = x1 - x0;
    let dy = y1 - y0;
    if (opts.constrainRatio) {
      if (shapeType === 'line' || shapeType === 'curve') {
        const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
        const len = Math.hypot(dx, dy);
        dx = Math.cos(ang) * len;
        dy = Math.sin(ang) * len;
        x1 = x0 + dx;
        y1 = y0 + dy;
      } else {
        const s = Math.max(Math.abs(dx), Math.abs(dy));
        dx = Math.sign(dx || 1) * s;
        dy = Math.sign(dy || 1) * s;
        x1 = x0 + dx;
        y1 = y0 + dy;
      }
    }

    const left = Math.min(x0, x1);
    const top = Math.min(y0, y1);
    const w = Math.abs(x1 - x0);
    const h = Math.abs(y1 - y0);
    const cx = left + w / 2;
    const cy = top + h / 2;

    ctx.save();
    ctx.globalAlpha = Math.max(0.05, Math.min(1, Number(opts.opacity ?? 1)));
    ctx.strokeStyle = opts.strokeColor || '#1e293b';
    ctx.fillStyle = opts.fillColor || '#ffffff';
    ctx.lineWidth = Math.max(1, Number(opts.lineWidth || 4));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (opts.dashed) ctx.setLineDash([Math.max(6, ctx.lineWidth * 2.5), Math.max(4, ctx.lineWidth * 1.8)]);

    ctx.beginPath();
    if (shapeType === 'line') {
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
    } else if (shapeType === 'curve') {
      const c1x = opts.c1x ?? (x0 + (x1 - x0) * 0.33);
      const c1y = opts.c1y ?? (y0 - Math.min(80, Math.hypot(dx, dy) * 0.28));
      const c2x = opts.c2x ?? (x0 + (x1 - x0) * 0.67);
      const c2y = opts.c2y ?? (y1 + Math.min(80, Math.hypot(dx, dy) * 0.28));
      ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, x1, y1);
    } else if (shapeType === 'rect') {
      ctx.rect(left, top, w, h);
    } else if (shapeType === 'round_rect') {
      const r = Math.min(24, w * 0.22, h * 0.22);
      ctx.moveTo(left + r, top);
      ctx.arcTo(left + w, top, left + w, top + h, r);
      ctx.arcTo(left + w, top + h, left, top + h, r);
      ctx.arcTo(left, top + h, left, top, r);
      ctx.arcTo(left, top, left + w, top, r);
      ctx.closePath();
    } else if (shapeType === 'ellipse') {
      ctx.ellipse(cx, cy, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
    } else if (shapeType === 'triangle') {
      ctx.moveTo(cx, top); ctx.lineTo(left + w, top + h); ctx.lineTo(left, top + h); ctx.closePath();
    } else if (shapeType === 'right_triangle') {
      ctx.moveTo(left, top); ctx.lineTo(left + w, top + h); ctx.lineTo(left, top + h); ctx.closePath();
    } else if (shapeType === 'diamond') {
      ctx.moveTo(cx, top); ctx.lineTo(left + w, cy); ctx.lineTo(cx, top + h); ctx.lineTo(left, cy); ctx.closePath();
    } else if (shapeType === 'pentagon' || shapeType === 'hexagon') {
      const sides = shapeType === 'pentagon' ? 5 : 6;
      for (let i = 0; i < sides; i += 1) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / sides;
        const px = cx + Math.cos(a) * (w / 2);
        const py = cy + Math.sin(a) * (h / 2);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (shapeType === 'star') {
      const spikes = 5;
      for (let i = 0; i < spikes * 2; i += 1) {
        const rX = (i % 2 === 0 ? 0.5 : 0.21) * w;
        const rY = (i % 2 === 0 ? 0.5 : 0.21) * h;
        const a = -Math.PI / 2 + (i * Math.PI) / spikes;
        const px = cx + Math.cos(a) * rX;
        const py = cy + Math.sin(a) * rY;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (shapeType === 'arrow') {
      const headW = w * 0.42;
      const bodyH = h * 0.42;
      const bodyTop = cy - bodyH / 2;
      const bodyBot = cy + bodyH / 2;
      ctx.moveTo(left, bodyTop);
      ctx.lineTo(left + w - headW, bodyTop);
      ctx.lineTo(left + w - headW, top);
      ctx.lineTo(left + w, cy);
      ctx.lineTo(left + w - headW, top + h);
      ctx.lineTo(left + w - headW, bodyBot);
      ctx.lineTo(left, bodyBot);
      ctx.closePath();
    } else if (shapeType === 'speech_bubble') {
      const bh = h * 0.76;
      const r = Math.min(20, w * 0.18, bh * 0.25);
      ctx.moveTo(left + r, top);
      ctx.lineTo(left + w - r, top);
      ctx.quadraticCurveTo(left + w, top, left + w, top + r);
      ctx.lineTo(left + w, top + bh - r);
      ctx.quadraticCurveTo(left + w, top + bh, left + w - r, top + bh);
      ctx.lineTo(left + w * 0.44, top + bh);
      ctx.lineTo(left + w * 0.22, top + h);
      ctx.lineTo(left + w * 0.28, top + bh);
      ctx.lineTo(left + r, top + bh);
      ctx.quadraticCurveTo(left, top + bh, left, top + bh - r);
      ctx.lineTo(left, top + r);
      ctx.quadraticCurveTo(left, top, left + r, top);
      ctx.closePath();
    }

    const mode = opts.mode || 'stroke';
    if (shapeType !== 'line' && shapeType !== 'curve' && (mode === 'fill' || mode === 'both')) {
      ctx.fill();
    }
    if (mode === 'stroke' || mode === 'both' || shapeType === 'line' || shapeType === 'curve') {
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * 4. CHÈN CHỮ (TEXT TOOL): đa dòng, đậm/nghiêng/gạch chân, căn lề, nền chữ & viền chữ (outline)
   */
  function drawFormattedText(ctx, text, x, y, opts = {}) {
    if (!ctx || !String(text || '').trim()) return { x, y, w: 0, h: 0 };
    const lines = String(text).split(/\r?\n/);
    const fontSize = Math.max(10, Math.min(240, Number(opts.fontSize || 36)));
    const fontFamily = opts.fontFamily || 'Be Vietnam Pro, sans-serif';
    const fontStyle = `${opts.italic ? 'italic ' : ''}${opts.bold ? '700 ' : '400 '}${fontSize}px "${fontFamily}", sans-serif`;
    const lineHeight = Math.round(fontSize * 1.32);

    ctx.save();
    ctx.font = fontStyle;
    ctx.textBaseline = 'top';
    ctx.textAlign = opts.align || 'left';

    let maxW = 0;
    for (const ln of lines) {
      const m = ctx.measureText(ln).width;
      if (m > maxW) maxW = m;
    }
    const totalH = lines.length * lineHeight;
    const pad = Math.round(fontSize * 0.22);
    const boxLeft = opts.align === 'center' ? x - maxW / 2 - pad : (opts.align === 'right' ? x - maxW - pad : x - pad);

    if (!opts.bgTransparent && opts.bgColor) {
      ctx.fillStyle = opts.bgColor;
      ctx.fillRect(boxLeft, y - pad * 0.5, maxW + pad * 2, totalH + pad);
    }

    lines.forEach((ln, idx) => {
      const ly = y + idx * lineHeight;
      if (opts.outline) {
        ctx.lineWidth = Math.max(2, fontSize * 0.11);
        ctx.strokeStyle = opts.outlineColor || '#ffffff';
        ctx.lineJoin = 'round';
        ctx.strokeText(ln, x, ly);
      }
      ctx.fillStyle = opts.color || '#1e293b';
      ctx.fillText(ln, x, ly);
      if (opts.underline) {
        const lw = ctx.measureText(ln).width;
        const ux = opts.align === 'center' ? x - lw / 2 : (opts.align === 'right' ? x - lw : x);
        ctx.fillRect(ux, ly + fontSize * 1.05, lw, Math.max(1.5, fontSize * 0.065));
      }
    });
    ctx.restore();
    return {
      x: Math.floor(boxLeft - 4),
      y: Math.floor(y - pad - 4),
      w: Math.ceil(maxW + pad * 2 + 8),
      h: Math.ceil(totalH + pad + 12),
    };
  }

  Paint.tools = Object.freeze({
    smartScanlineFloodFill,
    detectQuickShape,
    renderQuickShape,
    draw2DShape,
    drawFormattedText,
    parseHexColorRgba,
    rgbToHex,
  });
})(typeof window !== 'undefined' ? window : globalThis);
