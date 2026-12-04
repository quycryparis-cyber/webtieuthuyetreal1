/**
 * ============================================================================
 * 📄 ĐĂNGSCAMMER — PAPER DEWARP ENGINE v2 (AN TOÀN TUYỆT ĐỐI CHO GIẤY PHẲNG)
 * (modules/dangscammer/paperDewarpEngine.js)
 * ============================================================================
 * Phiên bản v190 sửa triệt để lỗi làm phồng cong (∩) giấy kẻ ô phẳng (như vở Hòa Bình):
 *   1. Theo dõi pha vi bước liền kề (Adjacent-Strip Incremental Tracking, ±2px/bước)
 *      với tương quan Pearson chuẩn hóa trung bình 0 -> KHÔNG BAO GIỜ trượt chu kỳ ô ly!
 *   2. Yêu cầu ngưỡng cong thực (>= 1.6% chiều cao trang) + độ khớp đa thức R² >= 0.72
 *      và bỏ phép bóp trụ ngang làm cong đường kẻ dọc.
 *   3. CHỐT CHẶN KIỂM CHỨNG ĐỘ THẲNG TRƯỚC VS SAU BẮT BUỘC:
 *      Đo độ sắc nét thẳng hàng ngang của ảnh gốc vs ảnh nắn phẳng thử.
 *      CHỈ chấp nhận áp dụng khi ảnh sau nắn THẲNG HƠN ÍT NHẤT +15%!
 *      Nếu ảnh vốn đã phẳng (hoặc cải thiện < 15%), giữ nguyên 100% ảnh gốc phẳng!
 * ============================================================================
 */
(function initPaperDewarpEngine(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  function solve3x3(A, b) {
    const M = [
      [A[0][0], A[0][1], A[0][2], b[0]],
      [A[1][0], A[1][1], A[1][2], b[1]],
      [A[2][0], A[2][1], A[2][2], b[2]],
    ];
    for (let col = 0; col < 3; col++) {
      let piv = col;
      for (let r = col + 1; r < 3; r++) {
        if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
      }
      if (Math.abs(M[piv][col]) < 1e-9) return null;
      if (piv !== col) {
        const tmp = M[col];
        M[col] = M[piv];
        M[piv] = tmp;
      }
      const div = M[col][col];
      for (let c = col; c < 4; c++) M[col][c] /= div;
      for (let r = 0; r < 3; r++) {
        if (r === col) continue;
        const f = M[r][col];
        for (let c = col; c < 4; c++) M[r][c] -= f * M[col][c];
      }
    }
    return [M[0][3], M[1][3], M[2][3]];
  }

  function fitQuadraticWithR2(points) {
    if (!Array.isArray(points) || points.length < 7) return { coeffs: [0, 0, 0], r2: 0 };
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0;
    let sy = 0, suy = 0, su2y = 0;
    for (let i = 0; i < points.length; i++) {
      const u = points[i].u;
      const y = points[i].y;
      const u2 = u * u;
      s0 += 1;
      s1 += u;
      s2 += u2;
      s3 += u2 * u;
      s4 += u2 * u2;
      sy += y;
      suy += u * y;
      su2y += u2 * y;
    }
    const coeffs = solve3x3(
      [
        [s0, s1, s2],
        [s1, s2, s3],
        [s2, s3, s4],
      ],
      [sy, suy, su2y]
    );
    if (!coeffs) return { coeffs: [0, 0, 0], r2: 0 };
    const meanY = sy / s0;
    let ssTot = 0;
    let ssRes = 0;
    for (let i = 0; i < points.length; i++) {
      const u = points[i].u;
      const y = points[i].y;
      const pred = coeffs[0] + coeffs[1] * u + coeffs[2] * u * u;
      ssTot += (y - meanY) * (y - meanY);
      ssRes += (y - pred) * (y - pred);
    }
    const r2 = ssTot > 1e-9 ? Math.max(0, 1 - ssRes / ssTot) : 0;
    return { coeffs, r2 };
  }

  /**
   * Đo chỉ số thẳng hàng ngang (Horizontal Line Alignment Sharpness):
   * Khi các dòng chữ/kẻ ngang thực sự thẳng song song trục X, tổng gradient dọc chiếu theo từng hàng Y
   * sẽ có phương sai (độ tương phản đỉnh-đáy) RẤT CAO. Nếu bị cong (∩ hoặc ∪), năng lượng bị nhòe sang
   * các hàng kế bên làm chỉ số này giảm mạnh!
   */
  function computeHorizontalAlignmentScore(gray, W, H) {
    const x0 = Math.max(2, Math.round(W * 0.08));
    const x1 = Math.min(W - 3, Math.round(W * 0.92));
    const y0 = Math.max(2, Math.round(H * 0.08));
    const y1 = Math.min(H - 3, Math.round(H * 0.92));
    const rows = Math.max(1, y1 - y0);
    const cols = Math.max(1, x1 - x0);
    const proj = new Float32Array(rows);
    let mean = 0;
    for (let y = y0; y < y1; y++) {
      let s = 0;
      const rowOff = y * W;
      for (let x = x0; x < x1; x++) {
        s += Math.abs(gray[rowOff + x + W] - gray[rowOff + x - W]);
      }
      const v = s / cols;
      proj[y - y0] = v;
      mean += v;
    }
    mean /= rows;
    let variance = 0;
    for (let i = 0; i < rows; i++) {
      const d = proj[i] - mean;
      variance += d * d;
    }
    return variance / rows;
  }

  function canvasToProbeGray(srcCanvas, maxProbeW = 320) {
    const W = srcCanvas.width;
    const H = srcCanvas.height;
    const pW = Math.min(maxProbeW, W);
    const pH = Math.max(64, Math.round((H / W) * pW));
    const cv = document.createElement('canvas');
    cv.width = pW;
    cv.height = pH;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(srcCanvas, 0, 0, pW, pH);
    const d = ctx.getImageData(0, 0, pW, pH).data;
    const gray = new Float32Array(pW * pH);
    for (let i = 0, k = 0; i < d.length; i += 4, k++) {
      gray[k] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    }
    return { gray, pW, pH };
  }

  function applyVerticalRemapGray(gray, W, H, topPoly, botPoly, strength) {
    const out = new Float32Array(W * H);
    const [, t1, t2] = topPoly;
    const [, b1, b2] = botPoly;
    const maxY = H - 1.001;
    for (let y = 0; y < H; y++) {
      const v = y / Math.max(1, H - 1);
      const c1 = (t1 * (1 - v) + b1 * v) * strength * H;
      const c2 = (t2 * (1 - v) + b2 * v) * strength * H;
      const rowBase = y * W;
      for (let x = 0; x < W; x++) {
        const u = (x / Math.max(1, W - 1)) * 2 - 1;
        // Bù theo hàm ngược dấu của độ võng thực đo được: sy = y + c1*u + c2*(u^2 - 0.35)
        let sy = y + c1 * u + c2 * (u * u - 0.35);
        if (sy < 0) sy = 0;
        else if (sy > maxY) sy = maxY;
        const y0 = sy | 0;
        const fy = sy - y0;
        out[rowBase + x] = gray[y0 * W + x] * (1 - fy) + gray[(y0 + 1) * W + x] * fy;
      }
    }
    return out;
  }

  /**
   * Ước lượng trường độ cong bằng Theo Dõi Pha Vi Bước Liền Kề (±2px/dải, Pearson chuẩn hóa trung bình 0)
   * -> Miễn nhiễm 100% với lỗi trượt chu kỳ ô ly trên vở kẻ ngang / giấy caro!
   */
  function estimatePageCurvatureField(srcCanvas) {
    const W = srcCanvas?.width || 0;
    const H = srcCanvas?.height || 0;
    if (W < 96 || H < 96) {
      return { curved: false, topSagNorm: 0, botSagNorm: 0, maxSagNorm: 0, r2: 0, topPoly: [0, 0, 0], botPoly: [0, 0, 0] };
    }

    const { gray, pW, pH } = canvasToProbeGray(srcCanvas, 320);

    const numCols = 22;
    const colStart = Math.round(pW * 0.08);
    const colEnd = Math.round(pW * 0.92);
    const colStep = (colEnd - colStart) / Math.max(1, numCols - 1);
    const halfW = Math.max(2, Math.floor(colStep * 0.55));

    const buildStrip = (xc, y0, y1) => {
      const xA = Math.max(1, Math.round(xc - halfW));
      const xB = Math.min(pW - 2, Math.round(xc + halfW));
      const len = Math.max(8, y1 - y0);
      const prof = new Float32Array(len);
      for (let y = y0; y < y1; y++) {
        let sum = 0;
        const off = y * pW;
        for (let x = xA; x <= xB; x++) {
          sum += Math.abs(gray[off + x + pW] - gray[off + x - pW]);
        }
        prof[y - y0] = sum / Math.max(1, xB - xA + 1);
      }
      return prof;
    };

    // Tương quan Pearson chuẩn hóa trung bình 0 với dịch chuyển cực nhỏ ±2px (không thể nhảy sang ô ly kế!)
    const bestAdjacentStep = (pA, pB, maxStep = 2) => {
      const n = Math.min(pA.length, pB.length);
      const pearsonAt = (sh) => {
        let sumA = 0, sumB = 0, cnt = 0;
        for (let i = maxStep; i < n - maxStep; i++) {
          sumA += pA[i];
          sumB += pB[i + sh];
          cnt++;
        }
        if (cnt < 8) return 0;
        const mA = sumA / cnt;
        const mB = sumB / cnt;
        let num = 0, dA = 0, dB = 0;
        for (let i = maxStep; i < n - maxStep; i++) {
          const da = pA[i] - mA;
          const db = pB[i + sh] - mB;
          num += da * db;
          dA += da * da;
          dB += db * db;
        }
        return dA > 1e-4 && dB > 1e-4 ? num / Math.sqrt(dA * dB) : 0;
      };

      const scores = new Float32Array(maxStep * 2 + 1);
      for (let sh = -maxStep; sh <= maxStep; sh++) {
        scores[sh + maxStep] = pearsonAt(sh);
      }
      const score0 = scores[maxStep];
      let bestSh = 0;
      let bestScore = score0;
      for (let sh = -maxStep; sh <= maxStep; sh++) {
        if (sh === 0) continue;
        const sc = scores[sh + maxStep];
        if (sc > bestScore + 0.008) {
          bestScore = sc;
          bestSh = sh;
        }
      }
      if (bestScore < 0.62) return { step: 0, confidence: bestScore };
      // Nội suy đỉnh parabol dưới mức 1 pixel (sub-pixel) giúp tích phân mượt độ cong nhẹ mà vẫn không nhảy ô ly
      let subStep = bestSh;
      const bi = bestSh + maxStep;
      if (bi > 0 && bi < scores.length - 1) {
        const sPrev = scores[bi - 1];
        const sCur = scores[bi];
        const sNext = scores[bi + 1];
        const denom = sPrev - 2 * sCur + sNext;
        if (denom < -1e-5) {
          const delta = Math.max(-0.5, Math.min(0.5, (0.5 * (sPrev - sNext)) / denom));
          // Chống nhiễu nhỏ trên trang phẳng hoàn toàn
          if (bestSh !== 0 || Math.abs(delta) >= 0.08) {
            subStep = bestSh + delta;
          }
        }
      }
      return { step: subStep, confidence: bestScore };
    };

    const trackBandPoly = (y0, y1) => {
      const strips = [];
      const us = [];
      for (let c = 0; c < numCols; c++) {
        const xc = colStart + c * colStep;
        strips.push(buildStrip(xc, y0, y1));
        us.push((xc / pW) * 2 - 1);
      }
      const mid = Math.floor(numCols / 2);
      const cumShift = new Float32Array(numCols);
      // Tích phân dần từ giữa sang phải
      for (let c = mid; c < numCols - 1; c++) {
        const r = bestAdjacentStep(strips[c], strips[c + 1], 2);
        cumShift[c + 1] = cumShift[c] + r.step;
      }
      // Tích phân dần từ giữa sang trái
      for (let c = mid; c > 0; c--) {
        const r = bestAdjacentStep(strips[c], strips[c - 1], 2);
        cumShift[c - 1] = cumShift[c] + r.step;
      }
      const pts = [];
      for (let c = 0; c < numCols; c++) {
        pts.push({ u: us[c], y: cumShift[c] / pH });
      }
      return fitQuadraticWithR2(pts);
    };

    const topFit = trackBandPoly(Math.round(pH * 0.08), Math.round(pH * 0.46));
    const botFit = trackBandPoly(Math.round(pH * 0.54), Math.round(pH * 0.92));

    const clampC = (v, lim) => Math.max(-lim, Math.min(lim, Number(v) || 0));
    const safeTop = [0, clampC(topFit.coeffs[1], 0.025), clampC(topFit.coeffs[2], 0.08)];
    const safeBot = [0, clampC(botFit.coeffs[1], 0.025), clampC(botFit.coeffs[2], 0.08)];
    const topSagNorm = Math.abs(safeTop[2]);
    const botSagNorm = Math.abs(safeBot[2]);
    const maxSagNorm = Math.max(topSagNorm, botSagNorm);
    const minR2 = Math.min(topFit.r2, botFit.r2);
    const maxR2 = Math.max(topFit.r2, botFit.r2);

    // Chỉ coi là cong thật khi độ võng >= 1.6% chiều cao trang VÀ đường cong khớp rất mượt (R² >= 0.72)
    const candidateCurved = maxSagNorm >= 0.016 && maxR2 >= 0.72;

    // CHỐT CHẶN KIỂM CHỨNG ĐỘ THẲNG TRƯỚC VS SAU TRÊN ẢNH THĂM DÒ:
    let straightnessGainPct = 0;
    let verified = false;
    if (candidateCurved) {
      const beforeScore = computeHorizontalAlignmentScore(gray, pW, pH);
      if (beforeScore > 1e-4) {
        // Thử cả 2 dấu (+1 và -1) rồi chọn phương án thực sự làm THẲNG hàng ngang rõ rệt nhất!
        const tryPos = applyVerticalRemapGray(gray, pW, pH, safeTop, safeBot, 1.0);
        const scorePos = computeHorizontalAlignmentScore(tryPos, pW, pH);
        const negTop = [0, -safeTop[1], -safeTop[2]];
        const negBot = [0, -safeBot[1], -safeBot[2]];
        const tryNeg = applyVerticalRemapGray(gray, pW, pH, negTop, negBot, 1.0);
        const scoreNeg = computeHorizontalAlignmentScore(tryNeg, pW, pH);

        if (scoreNeg > scorePos) {
          safeTop[1] = negTop[1];
          safeTop[2] = negTop[2];
          safeBot[1] = negBot[1];
          safeBot[2] = negBot[2];
        }
        const bestAfter = Math.max(scorePos, scoreNeg);
        straightnessGainPct = Number((((bestAfter - beforeScore) / beforeScore) * 100).toFixed(1));
        // BẮT BUỘC phải thẳng hơn ít nhất +15% mới chấp nhận biến dạng! (Giấy phẳng luôn đạt <= 0% -> giữ nguyên 100%!)
        verified = straightnessGainPct >= 15.0;
      }
    }

    return {
      curved: verified,
      candidateCurved,
      topSagNorm: Number(topSagNorm.toFixed(4)),
      botSagNorm: Number(botSagNorm.toFixed(4)),
      maxSagNorm: Number(maxSagNorm.toFixed(4)),
      r2: Number(maxR2.toFixed(3)),
      minR2: Number(minR2.toFixed(3)),
      straightnessGainPct,
      topPoly: safeTop,
      botPoly: safeBot,
    };
  }

  /**
   * Tự động duỗi phẳng tờ giấy cong/lồi với BẢO VỆ TUYỆT ĐỐI CHO GIẤY PHẲNG:
   * - Giấy phẳng -> trả thẳng ảnh gốc (`applied: false`, 0% biến dạng phồng cong!).
   * - Giấy cong thật (đã kiểm chứng thẳng hơn >= +15%) -> nắn phẳng bằng OpenCV.js `cv.remap` hoặc Pure-JS!
   */
  function dewarpCurvedPageCanvas(srcCanvas, opts = {}) {
    if (!srcCanvas || !srcCanvas.width || !srcCanvas.height) {
      return { canvas: srcCanvas, applied: false, engine: 'none', curvature: null };
    }
    const strength = Math.max(0.25, Math.min(1.3, Number(opts.strength) || 1.0));
    const curvature = opts.curvature || estimatePageCurvatureField(srcCanvas);
    if (!curvature.curved && !opts.forceEvenIfSmall) {
      return { canvas: srcCanvas, applied: false, engine: 'flat_verified_passthrough', curvature };
    }

    const W = srcCanvas.width;
    const H = srcCanvas.height;
    const [, t1, t2] = curvature.topPoly;
    const [, b1, b2] = curvature.botPoly;

    // TẦNG 1: OpenCV.js WASM (`cv.remap` INTER_CUBIC) — chỉ hiệu chỉnh trục Y để giữ thẳng tuyệt đối mọi đường kẻ dọc!
    if (global.cv && typeof global.cv.remap === 'function' && typeof global.cv.imread === 'function') {
      let srcMat = null, dstMat = null, mapX = null, mapY = null;
      try {
        const cv = global.cv;
        srcMat = cv.imread(srcCanvas);
        dstMat = new cv.Mat();
        mapX = new cv.Mat(H, W, cv.CV_32FC1);
        mapY = new cv.Mat(H, W, cv.CV_32FC1);
        const mxData = mapX.data32F;
        const myData = mapY.data32F;

        for (let y = 0; y < H; y++) {
          const v = y / Math.max(1, H - 1);
          const c1 = (t1 * (1 - v) + b1 * v) * strength;
          const c2 = (t2 * (1 - v) + b2 * v) * strength;
          const rowBase = y * W;
          for (let x = 0; x < W; x++) {
            const u = (x / Math.max(1, W - 1)) * 2 - 1;
            const dyNorm = c1 * u + c2 * (u * u - 0.35);
            mxData[rowBase + x] = x;
            myData[rowBase + x] = Math.max(0, Math.min(H - 1, y + dyNorm * H));
          }
        }
        cv.remap(srcMat, dstMat, mapX, mapY, cv.INTER_CUBIC, cv.BORDER_REPLICATE, new cv.Scalar());
        const outCv = document.createElement('canvas');
        outCv.width = W;
        outCv.height = H;
        cv.imshow(outCv, dstMat);
        return { canvas: outCv, applied: true, engine: 'opencv_remap_cubic', curvature };
      } catch (_eCv) {
        // Fallback Pure-JS
      } finally {
        try { srcMat?.delete(); } catch (_e) {}
        try { dstMat?.delete(); } catch (_e) {}
        try { mapX?.delete(); } catch (_e) {}
        try { mapY?.delete(); } catch (_e) {}
      }
    }

    // TẦNG 2: Pure-JS Vertical Bilinear Unwarper siêu nhanh (0 phụ thuộc ngoài, giữ 100% đường kẻ dọc thẳng tắp)
    const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
    const srcImg = sctx.getImageData(0, 0, W, H);
    const srcD = srcImg.data;
    const outCv = document.createElement('canvas');
    outCv.width = W;
    outCv.height = H;
    const octx = outCv.getContext('2d');
    const dstImg = octx.createImageData(W, H);
    const dstD = dstImg.data;

    const uArr = new Float32Array(W);
    const u2Arr = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      const u = (x / Math.max(1, W - 1)) * 2 - 1;
      uArr[x] = u;
      u2Arr[x] = u * u - 0.35;
    }

    const maxY = H - 1.001;
    for (let y = 0; y < H; y++) {
      const v = y / Math.max(1, H - 1);
      const c1 = (t1 * (1 - v) + b1 * v) * strength * H;
      const c2 = (t2 * (1 - v) + b2 * v) * strength * H;
      const dstRow = y * W * 4;
      for (let x = 0; x < W; x++) {
        let sy = y + c1 * uArr[x] + c2 * u2Arr[x];
        if (sy < 0) sy = 0;
        else if (sy > maxY) sy = maxY;

        const y0 = sy | 0;
        const fy = sy - y0;
        const w0 = 1 - fy;
        const i0 = (y0 * W + x) * 4;
        const i1 = i0 + W * 4;
        const di = dstRow + x * 4;

        dstD[di] = srcD[i0] * w0 + srcD[i1] * fy;
        dstD[di + 1] = srcD[i0 + 1] * w0 + srcD[i1 + 1] * fy;
        dstD[di + 2] = srcD[i0 + 2] * w0 + srcD[i1 + 2] * fy;
        dstD[di + 3] = 255;
      }
    }
    octx.putImageData(dstImg, 0, 0);
    return { canvas: outCv, applied: true, engine: 'pure_js_verified_dewarp', curvature };
  }

  const api = Object.freeze({
    computeHorizontalAlignmentScore,
    estimatePageCurvatureField,
    dewarpCurvedPageCanvas,
  });

  NS.paperDewarpEngine = api;
  global.NoirPaperDewarpEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
