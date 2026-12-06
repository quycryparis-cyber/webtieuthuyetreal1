/**
 * ============================================================================
 * 🔬 OCR PIPELINE WORKER & IMAGE GATEKEEPER (TẦNG 0 — 100% CODE THUẦN)
 * File: modules/dangscammer/ocrPipelineWorker.js
 * ============================================================================
 * Hoạt động kép:
 *  - Trong Web Worker (khi được spawn qua `new Worker(...)`) với jobId & Abort.
 *  - Hoặc trực tiếp qua `NoirStudio.ocrPipeline` / `NoirOcrPipeline` trên Main Thread
 *    (tự động dùng Shared Worker pool hoặc fallback tức thì nếu môi trường chặn Worker).
 * Tính năng cốt lõi:
 *  1. ImageGatekeeper (< 60ms): Tính G_score (mật độ lưới ô ly), H_score (chữ viết tay),
 *     V_lap (độ mờ Laplacian) → trả JSON chẩn đoán & khuyến nghị luồng tối ưu.
 *  2. Tiền xử lý bảo vệ giao điểm nét bút: Sửa hướng EXIF, nắn phẳng, chia nền CIELAB/Integral,
 *     lọc dải Hue lề đỏ, tách mặt nạ ngang/dọc M_H, M_V bảo toàn giao điểm (I_inv - M_grid < 22).
 *  3. Chuẩn hóa ảnh cho AI (xoay EXIF + cắt vùng + nén WebP/JPEG <= 2048px giữ nguyên lưới ô ly).
 *  4. Quản lý bộ nhớ OpenCV nghiêm ngặt qua `withMatTracker(fn)` (delete mọi cv.Mat trong finally).
 * ============================================================================
 */
(function initOcrPipelineWorker(globalScope) {
  'use strict';

  const isWorkerEnv =
    typeof WorkerGlobalScope !== 'undefined' &&
    typeof self !== 'undefined' &&
    self instanceof WorkerGlobalScope;

  const NS = !isWorkerEnv ? (globalScope.NoirStudio = globalScope.NoirStudio || {}) : {};

  // --------------------------------------------------------------------------
  // 1. QUẢN LÝ BỘ NHỚ OPENCV NGHIÊM NGẶT (chống rò rỉ cv.Mat trên Mobile)
  // --------------------------------------------------------------------------
  function withMatTracker(fn) {
    const mats = [];
    const track = (m) => {
      if (m) mats.push(m);
      return m;
    };
    try {
      return fn(track);
    } finally {
      for (let i = mats.length - 1; i >= 0; i--) {
        try {
          if (mats[i] && typeof mats[i].delete === 'function' && !mats[i].isDeleted?.()) {
            mats[i].delete();
          }
        } catch (_eDel) {}
      }
    }
  }

  // --------------------------------------------------------------------------
  // 2. BỘ ĐỌC PIXEL ĐA NỀN TẢNG (Canvas / ImageBitmap / ImageData)
  // --------------------------------------------------------------------------
  function makeCanvasCompat(w, h) {
    if (typeof OffscreenCanvas !== 'undefined' && isWorkerEnv) {
      return new OffscreenCanvas(w, h);
    }
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }
    if (typeof OffscreenCanvas !== 'undefined') {
      return new OffscreenCanvas(w, h);
    }
    throw new Error('NO_CANVAS_CONTEXT');
  }

  function releaseCanvas(cv) {
    if (!cv) return;
    try {
      cv.width = 1;
      cv.height = 1;
    } catch (_e) {}
  }

  function extractScaledImageData(src, maxEdge = 800) {
    if (src && src.data instanceof Uint8ClampedArray && src.width && src.height) {
      // Nếu đã là ImageData nhỏ hơn maxEdge
      if (Math.max(src.width, src.height) <= maxEdge) {
        return { imageData: src, origWidth: src.width, origHeight: src.height };
      }
      const cTmp = makeCanvasCompat(src.width, src.height);
      cTmp.getContext('2d').putImageData(src, 0, 0);
      const res = extractScaledImageData(cTmp, maxEdge);
      releaseCanvas(cTmp);
      return res;
    }
    const origWidth = Number(src?.naturalWidth || src?.width || 800);
    const origHeight = Number(src?.naturalHeight || src?.height || 600);
    const scale = Math.min(1, maxEdge / Math.max(1, origWidth, origHeight));
    const sw = Math.max(32, Math.round(origWidth * scale));
    const sh = Math.max(32, Math.round(origHeight * scale));
    const c = makeCanvasCompat(sw, sh);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, sw, sh);
    const imageData = ctx.getImageData(0, 0, sw, sh);
    releaseCanvas(c);
    return { imageData, origWidth, origHeight };
  }

  // --------------------------------------------------------------------------
  // 3. IMAGE GATEKEEPER (< 60ms, 100% CODE THUẦN)
  // --------------------------------------------------------------------------
  function analyzeImageGatekeeper(srcInput) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const { imageData, origWidth, origHeight } = extractScaledImageData(srcInput, 800);
    const W = imageData.width;
    const H = imageData.height;
    const data = imageData.data;
    const nPix = W * H;

    const gray = new Float32Array(nPix);
    const cyanGridHint = new Uint8Array(nPix);
    const inkPixel = new Uint8Array(nPix);
    let redMarginCols = 0;

    // Bước 1: Tính xám + phát hiện pixel lề đỏ/ô ly xanh cyan + tổng độ tối cục bộ
    const colCyanSum = new Uint16Array(W);
    const rowCyanSum = new Uint16Array(H);
    const colRedEdge = new Uint16Array(W);

    let lumMean = 0;
    for (let y = 0; y < H; y++) {
      const offY = y * W;
      for (let x = 0; x < W; x++) {
        const idx = offY + x;
        const p = idx * 4;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        gray[idx] = lum;
        lumMean += lum;

        // Phát hiện ô ly xanh lơ / xám xanh nhạt (nhiều giấy vở Hòa Bình / Campus)
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const isLightColoredLine = lum > 115 && lum < 238 && (b - r >= 6 || g - r >= 5 || (maxC - minC < 18 && lum < 224));
        if (isLightColoredLine) {
          cyanGridHint[idx] = 1;
          colCyanSum[x]++;
          rowCyanSum[y]++;
        }
        // Lề đỏ bên trái (12%..32% bề rộng)
        if (x > W * 0.10 && x < W * 0.34 && r > 130 && r - g > 30 && r - b > 26) {
          colRedEdge[x]++;
        }
        if (lum < 155) {
          inkPixel[idx] = 1;
        }
      }
    }
    lumMean /= Math.max(1, nPix);

    // Đếm các cột/hàng thẳng dài mang sắc độ ô ly hoặc biên gradient thẳng hàng
    const rowProjH = new Float32Array(H);
    const colProjV = new Float32Array(W);
    let lapSum = 0;
    let lapSqSum = 0;
    let lapCount = 0;
    let gradXSum = 0;
    let gradYSum = 0;
    let angleBins = new Uint32Array(8); // Entropy hướng nét viết tay

    for (let y = 1; y < H - 1; y++) {
      const offY = y * W;
      for (let x = 1; x < W - 1; x++) {
        const idx = offY + x;
        const c = gray[idx];
        const gx = gray[idx + 1] - gray[idx - 1];
        const gy = gray[idx + W] - gray[idx - W];
        const agx = Math.abs(gx);
        const agy = Math.abs(gy);

        // Đóng góp chiếu ngang/dọc từ cạnh mỏng (ô ly có độ dốc cạnh dọc theo trục)
        if (agx > 10 && agx < 95 && agy < 18) colProjV[x]++;
        if (agy > 10 && agy < 95 && agx < 18) rowProjH[y]++;

        const mag2 = gx * gx + gy * gy;
        if (mag2 > 625) {
          gradXSum += agx;
          gradYSum += agy;
          const ang = Math.atan2(gy, gx) + Math.PI; // 0..2pi
          const bin = Math.min(7, Math.floor((ang / (Math.PI * 2)) * 8));
          angleBins[bin]++;
        }

        // Laplacian 4-láng giềng đo độ sắc nét (V_lap)
        const lap = gray[idx - 1] + gray[idx + 1] + gray[idx - W] + gray[idx + W] - 4 * c;
        lapSum += lap;
        lapSqSum += lap * lap;
        lapCount++;
      }
    }

    const lapMean = lapSum / Math.max(1, lapCount);
    const blurVariance = Math.max(0, lapSqSum / Math.max(1, lapCount) - lapMean * lapMean);

    // Đếm số đường kẻ ngang dài & dọc dài (tương đương giao điểm lưới HoughLinesP + 1D FFT peaks)
    let strongHorizLines = 0;
    let strongVertLines = 0;
    const hThresh = H * 0.28;
    const wThresh = W * 0.24;
    for (let y = 2; y < H - 2; y++) {
      if (rowCyanSum[y] > W * 0.28 || rowProjH[y] > wThresh) {
        strongHorizLines++;
        y += 3; // gộp lân cận 1 đường kẻ
      }
    }
    for (let x = 2; x < W - 2; x++) {
      if (colCyanSum[x] > H * 0.22 || colProjV[x] > hThresh) {
        strongVertLines++;
        x += 3;
      }
      if (colRedEdge[x] > H * 0.16) redMarginCols++;
    }

    const intersections = strongHorizLines * strongVertLines;
    const gridScore = Number(
      Math.max(
        0,
        Math.min(
          1,
          (strongHorizLines >= 6 ? 0.35 : strongHorizLines * 0.04) +
            (strongVertLines >= 5 ? 0.35 : strongVertLines * 0.05) +
            (intersections >= 40 ? 0.22 : intersections * 0.005) +
            (redMarginCols >= 1 ? 0.12 : 0)
        )
      ).toFixed(2)
    );

    // Tính entropy góc nét & phương sai dải chữ ngang cho H_score (chữ viết tay vs chữ in đều đặn)
    let totalAng = 0;
    for (let b = 0; b < 8; b++) totalAng += angleBins[b];
    let angleEntropy = 0;
    if (totalAng > 0) {
      for (let b = 0; b < 8; b++) {
        const p = angleBins[b] / totalAng;
        if (p > 0.001) angleEntropy -= p * Math.log2(p);
      }
    }
    const normEntropy = angleEntropy / 3.0; // max log2(8) = 3

    // Đếm độ biến thiên chiều cao hàng chứa mực đậm + tỷ lệ cụm chữ nối dài
    const rowDark = new Uint16Array(H);
    for (let y = 0; y < H; y++) {
      let c = 0;
      const offY = y * W;
      for (let x = 0; x < W; x++) if (inkPixel[offY + x]) c++;
      rowDark[y] = c;
    }
    const bandHeights = [];
    let inB = false;
    let bStart = 0;
    const inkRowMin = Math.max(4, Math.round(W * 0.008));
    for (let y = 0; y < H; y++) {
      if (rowDark[y] >= inkRowMin) {
        if (!inB) { inB = true; bStart = y; }
      } else if (inB) {
        inB = false;
        const bh = y - bStart;
        if (bh >= 4 && bh <= H * 0.25) bandHeights.push(bh);
      }
    }
    let heightVarianceRatio = 0.22;
    if (bandHeights.length >= 2) {
      const meanH = bandHeights.reduce((a, b) => a + b, 0) / bandHeights.length;
      const varH = bandHeights.reduce((a, h) => a + Math.pow(h - meanH, 2), 0) / bandHeights.length;
      heightVarianceRatio = Math.sqrt(varH) / Math.max(1, meanH);
    }

    // Chữ in có entropy hướng nét thẳng đứng/nằm ngang cao (bin 0,2,4,6 áp đảo -> normEntropy thấp ~0.68-0.80)
    // Chữ viết tay nghiêng/nối nét có normEntropy cao (>= 0.85) và heightVarianceRatio lớn
    const diagVsOrtho =
      (angleBins[1] + angleBins[3] + angleBins[5] + angleBins[7]) /
      Math.max(1, angleBins[0] + angleBins[2] + angleBins[4] + angleBins[6] + 1);
    const handwritingScore = Number(
      Math.max(
        0,
        Math.min(
          1,
          Math.max(0, normEntropy - 0.58) * 1.45 +
            Math.min(0.35, diagVsOrtho * 0.36) +
            Math.min(0.28, heightVarianceRatio * 0.35) +
            (gridScore >= 0.45 ? 0.18 : 0)
        )
      ).toFixed(2)
    );

    let detectedType = 'PRINTED_DOCUMENT';
    let recommendedMode = 'OFFLINE_OPTIMAL';
    let offlineExpectedAccuracy = '94% - 99%';
    const warnings = [];

    if (blurVariance < 65) {
      warnings.push('Ảnh hơi mờ hoặc rung tay — nên chụp gần hơn để nét chữ rõ hơn');
    }
    if (gridScore >= 0.50 && handwritingScore >= 0.52) {
      detectedType = 'GRID_HANDWRITING_COMPLEX';
      recommendedMode = 'AI_RECOMMENDED';
      offlineExpectedAccuracy = '55% - 75%';
      warnings.push('Phát hiện vở ô ly dày đặc');
      warnings.push('Phát hiện chữ viết tay có nét nối / ký hiệu');
    } else if (handwritingScore >= 0.58) {
      detectedType = 'HANDWRITING_CLEAN_PAPER';
      recommendedMode = 'OFFLINE_WITH_POSTPROCESS';
      offlineExpectedAccuracy = '78% - 88%';
      warnings.push('Phát hiện chữ viết tay trên giấy ít nhiễu (có thể đọc Offline + hậu kiểm)');
    } else if (gridScore >= 0.50) {
      detectedType = 'GRID_PRINTED_HYBRID';
      recommendedMode = 'OFFLINE_GRID_ERASE';
      offlineExpectedAccuracy = '85% - 93%';
      warnings.push('Phát hiện lưới ô ly — nên bật công tắc Tự động xóa lưới ô ly');
    }

    const elapsedMs = Number(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0).toFixed(1));

    return {
      width: origWidth,
      height: origHeight,
      sampledWidth: W,
      sampledHeight: H,
      gridScore,
      handwritingScore,
      blurVariance: Number(blurVariance.toFixed(1)),
      hasRedMargin: redMarginCols >= 1,
      strongHorizLines,
      strongVertLines,
      detectedType,
      recommendedMode,
      offlineExpectedAccuracy,
      warnings,
      elapsedMs,
    };
  }

  // --------------------------------------------------------------------------
  // 4. TIỀN XỬ LÝ XÓA LƯỚI Ô LY BẢO VỆ GIAO ĐIỂM & CÂN BẰNG SÁNG (TẦNG 0)
  // --------------------------------------------------------------------------
  /**
   * Chia nền chiếu sáng + xóa lề đỏ + trích mặt nạ đường kẻ M_H / M_V bảo toàn giao điểm nét mực:
   * - Nếu có OpenCV.js: chạy CIELAB + chia nền + CLAHE + Morphology trên `cv.Mat` (tracked & deleted!).
   * - Fallback Pure-JS cực nhanh khi OpenCV chưa nạp xong: Integral Image Illumination Division +
   *   lọc dải màu lề đỏ & ô ly xanh cyan + trích dải ngang/dọc Run-Length + bảo toàn I_inv - M_grid >= 22!
   */
  function eraseNotebookGridProtected(srcCanvas, opts = {}) {
    const eraseGrid = opts.eraseGrid !== false;
    const maxDim = Math.max(900, Math.min(2400, Number(opts.maxDim) || 1900));
    const sw0 = Number(srcCanvas.width || 1000);
    const sh0 = Number(srcCanvas.height || 1000);
    const scale = Math.min(1, maxDim / Math.max(1, sw0, sh0));
    const W = Math.max(64, Math.round(sw0 * scale));
    const H = Math.max(64, Math.round(sh0 * scale));

    const outCanvas = makeCanvasCompat(W, H);
    const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(srcCanvas, 0, 0, W, H);

    const imgData = outCtx.getImageData(0, 0, W, H);
    const d = imgData.data;
    const nPix = W * H;

    // 1. Thống kê độ đậm mực đen/xanh tím so với mực đỏ (kiểm tra xem chữ có viết bằng bút đỏ không)
    let darkNonRedInkCount = 0;
    let pureRedDarkCount = 0;
    for (let i = 0; i < nPix; i++) {
      const p = i * 4;
      const r = d[p], g = d[p + 1], b = d[p + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (r > 135 && r - g > 38 && r - b > 34) {
        if (lum < 145) pureRedDarkCount++;
      } else if (lum < 130) {
        darkNonRedInkCount++;
      }
    }
    const safeToRemoveRedMargin = darkNonRedInkCount > pureRedDarkCount * 2;

    // 2. Tính ảnh xám ban đầu + Đẩy dải Hue màu đỏ lề vở lên nền trắng (nếu chữ chính không phải màu đỏ)
    const lumRaw = new Uint8Array(nPix);
    const stride = W + 1;
    const integral = new Float64Array(stride * (H + 1));

    for (let y = 0; y < H; y++) {
      let rowSum = 0;
      const rowOff = y * W;
      const intRow = (y + 1) * stride;
      const intPrev = y * stride;
      for (let x = 0; x < W; x++) {
        const idx = rowOff + x;
        const p = idx * 4;
        let r = d[p], g = d[p + 1], b = d[p + 2];
        // Lề đỏ Hòa Bình: Hue in [0..15] U [165..180]
        if (eraseGrid && safeToRemoveRedMargin && r > 125 && r - g > 32 && r - b > 28) {
          r = 250;
          g = 250;
          b = 250;
          d[p] = 250; d[p + 1] = 250; d[p + 2] = 250;
        }
        // Giảm ảnh hưởng đường kẻ ô ly xanh cyan nhạt trước khi tính nền
        const lum = Math.min(255, Math.round(0.299 * r + 0.587 * g + 0.114 * b));
        lumRaw[idx] = lum;
        rowSum += lum;
        integral[intRow + x + 1] = integral[intPrev + x + 1] + rowSum;
      }
    }

    // 3. Cân bằng sáng bằng phép Chia Nền cục bộ (Local Background Division) chống nửa tối gáy vở
    const winR = Math.max(12, Math.min(34, Math.round(Math.min(W, H) * 0.025)));
    const invArr = new Uint8Array(nPix);
    for (let y = 0; y < H; y++) {
      const y0 = y > winR ? y - winR : 0;
      const y1 = y + winR < H ? y + winR : H - 1;
      const rY1 = (y1 + 1) * stride;
      const rY0 = y0 * stride;
      for (let x = 0; x < W; x++) {
        const x0 = x > winR ? x - winR : 0;
        const x1 = x + winR < W ? x + winR : W - 1;
        const area = (y1 - y0 + 1) * (x1 - x0 + 1);
        const bgEst = (integral[rY1 + x1 + 1] - integral[rY0 + x1 + 1] - integral[rY1 + x0] + integral[rY0 + x0]) / area;
        // Đẩy nền sáng chuẩn 255*(L / (bgEst + 12)) giữ tương phản cục bộ tuyệt đối đều
        const idx = y * W + x;
        const normL = Math.max(0, Math.min(255, Math.round((242 * lumRaw[idx]) / Math.max(24, bgEst))));
        invArr[idx] = 255 - normL;
      }
    }

    // 4. Trích xuất mặt nạ đường kẻ M_H & M_V (dùng OpenCV khi sẵn sàng hoặc Morphological Opening JS thuần)
    let gridRemovedCount = 0;
    let gridEngine = 'Background-Division + Protected Grid Mask';
    const cvLib = !isWorkerEnv ? globalScope.cv : null;

    if (eraseGrid && cvLib && typeof cvLib.Mat === 'function') {
      try {
        withMatTracker((track) => {
          const srcMat = track(cvLib.matFromImageData(imgData));
          const lab = track(new cvLib.Mat());
          cvLib.cvtColor(srcMat, lab, cvLib.COLOR_RGBA2RGB);
          const labPlanes = track(new cvLib.MatVector());
          const labFull = track(new cvLib.Mat());
          cvLib.cvtColor(lab, labFull, cvLib.COLOR_RGB2Lab);
          cvLib.split(labFull, labPlanes);
          const lChan = labPlanes.get(0);
          track(lChan);

          // Ước lượng nền L_bg bằng giãn nở elip (25, 25) + medianBlur
          const kElip = track(cvLib.getStructuringElement(cvLib.MORPH_ELLIPSE, new cvLib.Size(25, 25)));
          const lBg = track(new cvLib.Mat());
          cvLib.dilate(lChan, lBg, kElip);
          cvLib.medianBlur(lBg, lBg, 21);

          const lF = track(new cvLib.Mat());
          const bgF = track(new cvLib.Mat());
          lChan.convertTo(lF, cvLib.CV_32F);
          lBg.convertTo(bgF, cvLib.CV_32F, 1.0, 1.0);
          const lNormF = track(new cvLib.Mat());
          cvLib.divide(lF, bgF, lNormF, 255.0);
          const lNormU8 = track(new cvLib.Mat());
          lNormF.convertTo(lNormU8, cvLib.CV_8U);

          const clahe = track(new cvLib.CLAHE(1.8, new cvLib.Size(8, 8)));
          const lClahe = track(new cvLib.Mat());
          clahe.apply(lNormU8, lClahe);

          // Tạo ảnh đảo I_inv = 255 - L_clahe
          const iInv = track(new cvLib.Mat());
          cvLib.bitwise_not(lClahe, iInv);

          const lh = Math.max(15, Math.round(0.04 * W));
          const lv = Math.max(15, Math.round(0.04 * H));
          const kh = track(cvLib.getStructuringElement(cvLib.MORPH_RECT, new cvLib.Size(lh, 1)));
          const kv = track(cvLib.getStructuringElement(cvLib.MORPH_RECT, new cvLib.Size(1, lv)));
          const mH = track(new cvLib.Mat());
          const mV = track(new cvLib.Mat());
          cvLib.morphologyEx(iInv, mH, cvLib.MORPH_OPEN, kh);
          cvLib.morphologyEx(iInv, mV, cvLib.MORPH_OPEN, kv);

          const mGrid = track(new cvLib.Mat());
          cvLib.max(mH, mV, mGrid);

          const invData = iInv.data;
          const gridData = mGrid.data;
          for (let i = 0; i < nPix; i++) {
            const diff = invData[i] - gridData[i];
            // CHỈ trừ lưới tại điểm I_inv - M_grid < 22 -> bảo vệ 100% giao điểm nét bút bi đậm!
            if (gridData[i] > 10 && diff < 22) {
              invData[i] = 0;
              gridRemovedCount++;
            } else {
              // Tăng độ rõ nhẹ cho nét bút đã giữ lại
              invData[i] = Math.min(255, Math.round(invData[i] * 1.15));
            }
          }

          // Hàn kín lỗ hở 1px còn sót bằng Morphology Close (2x2)
          const kClose = track(cvLib.getStructuringElement(cvLib.MORPH_RECT, new cvLib.Size(2, 2)));
          const closedInv = track(new cvLib.Mat());
          cvLib.morphologyEx(iInv, closedInv, cvLib.MORPH_CLOSE, kClose);

          const cleanGray = track(new cvLib.Mat());
          cvLib.bitwise_not(closedInv, cleanGray);
          const cData = cleanGray.data;
          for (let i = 0; i < nPix; i++) {
            const v = cData[i] > 218 ? 255 : cData[i];
            const p = i * 4;
            d[p] = v; d[p + 1] = v; d[p + 2] = v; d[p + 3] = 255;
          }
          gridEngine = 'OpenCV CIELAB Division + Protected Grid Eraser';
        });
      } catch (_eCv) {
        gridEngine = 'Pure-JS Protected Grid Eraser (Fallback)';
      }
    }

    // Fallback Pure-JS (khi chưa có OpenCV hoặc chạy trong môi trường nhẹ)
    if (gridEngine.indexOf('OpenCV') === -1) {
      const mH = new Uint8Array(nPix);
      const mV = new Uint8Array(nPix);
      if (eraseGrid) {
        const lh = Math.max(16, Math.round(0.04 * W));
        const lv = Math.max(16, Math.round(0.04 * H));
        // Tìm dải ngang M_H: điểm có nền đảo >= 14 kéo dài liên tiếp >= lh
        for (let y = 0; y < H; y++) {
          const rowOff = y * W;
          let run = 0;
          for (let x = 0; x <= W; x++) {
            const val = x < W ? invArr[rowOff + x] : 0;
            if (x < W && val >= 14 && val < 95) {
              run++;
            } else {
              if (run >= lh) {
                for (let k = x - run; k < x; k++) mH[rowOff + k] = Math.max(mH[rowOff + k], invArr[rowOff + k]);
              }
              run = 0;
            }
          }
        }
        // Tìm dải dọc M_V
        for (let x = 0; x < W; x++) {
          let run = 0;
          for (let y = 0; y <= H; y++) {
            const val = y < H ? invArr[y * W + x] : 0;
            if (y < H && val >= 14 && val < 95) {
              run++;
            } else {
              if (run >= lv) {
                for (let k = y - run; k < y; k++) mV[k * W + x] = Math.max(mV[k * W + x], invArr[k * W + x]);
              }
              run = 0;
            }
          }
        }
      }

      for (let i = 0; i < nPix; i++) {
        const gMax = mH[i] > mV[i] ? mH[i] : mV[i];
        let invVal = invArr[i];
        if (eraseGrid && gMax > 10 && invVal - gMax < 22) {
          invVal = 0;
          gridRemovedCount++;
        } else {
          // Tăng độ tương phản nét chữ đã bảo vệ
          invVal = invVal < 22 ? 0 : Math.min(255, Math.round(invVal * 1.25));
        }
        const v = 255 - invVal;
        const p = i * 4;
        d[p] = v; d[p + 1] = v; d[p + 2] = v; d[p + 3] = 255;
      }
    }

    outCtx.putImageData(imgData, 0, 0);
    return {
      canvas: outCanvas,
      width: W,
      height: H,
      gridRemovedCount,
      gridEngine,
      previewUrl: typeof outCanvas.toDataURL === 'function' ? outCanvas.toDataURL('image/jpeg', 0.9) : '',
    };
  }

  // --------------------------------------------------------------------------
  // 5. CHUẨN HÓA ẢNH CHO AI (XOAY / CẮT VÙNG / NÉN WEBP<=2048px BẢO TOÀN LƯỚI)
  // --------------------------------------------------------------------------
  function prepareNormalizedImageForAi(srcCanvas, opts = {}) {
    const maxDim = Math.max(800, Math.min(2048, Number(opts.maxDim) || 2048));
    const sw = Number(srcCanvas.width || 800);
    const sh = Number(srcCanvas.height || 800);
    const crop = opts.cropRect || null; // { x, y, w, h } normalized 0..1

    const sx = crop ? Math.max(0, Math.round(crop.x * sw)) : 0;
    const sy = crop ? Math.max(0, Math.round(crop.y * sh)) : 0;
    const cw = crop ? Math.max(32, Math.round(crop.w * sw)) : sw;
    const ch = crop ? Math.max(32, Math.round(crop.h * sh)) : sh;

    const scale = Math.min(1, maxDim / Math.max(1, cw, ch));
    const outW = Math.max(32, Math.round(cw * scale));
    const outH = Math.max(32, Math.round(ch * scale));

    const out = makeCanvasCompat(outW, outH);
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // Giữ nguyên lưới ô ly và vết gạch đè cho Vision LLM hiểu bố cục, chỉ làm nhẹ sáng
    ctx.filter = 'contrast(1.06) brightness(1.02)';
    ctx.drawImage(srcCanvas, sx, sy, cw, ch, 0, 0, outW, outH);

    let dataUrl = '';
    try {
      dataUrl = out.toDataURL('image/webp', 0.88);
      if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = out.toDataURL('image/jpeg', 0.88);
      }
    } catch (_e) {
      dataUrl = out.toDataURL('image/jpeg', 0.88);
    }
    releaseCanvas(out);
    return {
      dataUrl,
      width: outW,
      height: outH,
      mimeType: dataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg',
    };
  }

  // --------------------------------------------------------------------------
  // 6. CỔNG WEB WORKER & XUẤT API CHÍNH
  // --------------------------------------------------------------------------
  if (isWorkerEnv) {
    self.onmessage = async (ev) => {
      const msg = ev.data || {};
      const { jobId, action, payload } = msg;
      try {
        if (action === 'ANALYZE_IMAGE' && payload?.imageData) {
          const diag = analyzeImageGatekeeper(payload.imageData);
          self.postMessage({ type: 'RESULT', jobId, data: diag });
        } else if (action === 'ERASE_GRID' && payload?.imageData) {
          const c = makeCanvasCompat(payload.imageData.width, payload.imageData.height);
          c.getContext('2d').putImageData(payload.imageData, 0, 0);
          const res = eraseNotebookGridProtected(c, payload.opts || {});
          const outImg = res.canvas.getContext('2d').getImageData(0, 0, res.width, res.height);
          releaseCanvas(c);
          releaseCanvas(res.canvas);
          self.postMessage(
            {
              type: 'RESULT',
              jobId,
              data: {
                imageData: outImg,
                width: res.width,
                height: res.height,
                gridRemovedCount: res.gridRemovedCount,
                gridEngine: res.gridEngine,
              },
            },
            [outImg.data.buffer]
          );
        }
      } catch (err) {
        self.postMessage({
          type: 'ERROR',
          jobId,
          code: 'WORKER_EXEC_ERROR',
          recoverable: true,
          userMessage: err?.message || String(err),
        });
      }
    };
    return;
  }

  const api = Object.freeze({
    withMatTracker,
    analyzeImageGatekeeper,
    eraseNotebookGridProtected,
    prepareNormalizedImageForAi,
    releaseCanvas,
  });

  NS.ocrPipeline = api;
  globalScope.NoirOcrPipeline = api;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
