/**
 * ============================================================================
 * 🖋️ HANDWRITING FONT FORGE & NOTEBOOK GRID ERASER (MOD 54 — 100% CLIENT-SIDE)
 * File: modules/dangluoicheptay/handwritingFontForge.js
 * ============================================================================
 * Đường ống Thị giác Máy tính nâng cao cho ĐăngLườiChépTay:
 *  1. Tiền xử lý trung gian qua ĐăngScammer (bẻ phẳng 4 góc + khử bóng Magic Pro)
 *  2. Xóa sạch lưới ô ly, dòng kẻ ngang & vạch lề đỏ bằng OpenCV Morphology /
 *     Pure-JS Projection Line Eraser (giữ trọn nét bút giao cắt qua dòng kẻ!)
 *  3. Trích xuất kho ký tự thật (Multi-Variant Glyph Pool) từ ảnh vở viết tay
 *     hoặc Bảng Mẫu Chữ Việt 1 trang (72 ô có 4 dấu định vị góc)
 *  4. Vector hóa bằng ImageTracerJS & biên dịch thành tệp Font .TTF thật bằng
 *     opentype.js — lưu vĩnh viễn trên máy & tải về dùng cho Word/Canva!
 * ============================================================================
 */
(function initHandwritingFontForge(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const GUIDED_SHEET_CHARS = [
    'a', 'ă', 'â', 'b', 'c', 'd', 'đ', 'e', 'ê', 'g', 'h', 'i',
    'k', 'l', 'm', 'n', 'o', 'ô', 'ơ', 'p', 'q', 'r', 's', 't',
    'u', 'ư', 'v', 'x', 'y', 'f', 'j', 'w', 'z', '0', '1', '2',
    '3', '4', '5', '6', '7', '8', '9', 'A', 'Ă', 'Â', 'B', 'C',
    'D', 'Đ', 'E', 'Ê', 'G', 'H', 'I', 'K', 'L', 'M', 'N', 'O',
    'Ô', 'Ơ', 'P', 'Q', 'R', 'S', 'T', 'U', 'Ư', 'V', 'X', 'Y',
  ];

  async function ensureImageTracerLoaded() {
    if (global.ImageTracer && typeof global.ImageTracer.imagedataToSVG === 'function') {
      return global.ImageTracer;
    }
    const hub = global.NoirOssHub || NS.ossHub;
    if (hub?.ensureLoaded) {
      try {
        await hub.ensureLoaded('imagetracer_js', { timeoutMs: 12000 });
      } catch (_e) {}
    }
    return global.ImageTracer && typeof global.ImageTracer.imagedataToSVG === 'function' ? global.ImageTracer : null;
  }

  async function ensureOpentypeLoaded() {
    if (global.opentype && typeof global.opentype.Font === 'function') return global.opentype;
    const hub = global.NoirOssHub || NS.ossHub;
    if (hub?.ensureLoaded) {
      try {
        await hub.ensureLoaded('opentype_js', { timeoutMs: 12000 });
      } catch (_e) {}
    }
    return global.opentype && typeof global.opentype.Font === 'function' ? global.opentype : null;
  }

  /**
   * Bước 1: Chuyển đổi trung gian qua lõi ĐăngScammer (tự bẻ phẳng 4 góc + lọc Magic Pro sáng sạch)
   */
  function preprocessViaDangScammer(srcCanvas, opts = {}) {
    const core = global.NoirDangScammerCore || NS.dangScammerCore;
    if (!srcCanvas || !srcCanvas.width || !srcCanvas.height) return { canvas: srcCanvas, warped: false, engineUsed: 'Raw Canvas' };
    let working = srcCanvas;
    let warped = false;
    try {
      if (core?.detectDocumentQuad && core?.perspectiveWarpCanvas && opts.skipWarp !== true) {
        const det = core.detectDocumentQuad(srcCanvas, { probeSize: 220, withConfidence: true });
        if (det?.needsWarp && det.confidence >= 0.72 && det.quad) {
          working = core.perspectiveWarpCanvas(srcCanvas, det.quad, { maxDim: Math.max(1200, Number(opts.maxDim) || 1400) });
          warped = true;
        }
      }
      if (core?.applyScannerFilter) {
        // Dùng Magic Color / Magic Pro giữ nguyên độ đậm mực bút bi & đẩy nền giấy lên trắng sạch
        working = core.applyScannerFilter(working, opts.filterId || 'magic_pro', { hd: true, contrast: 8 });
      }
      return {
        canvas: working,
        warped,
        engineUsed: warped ? 'ĐăngScammer Auto-Dewarp + Magic Pro HD' : 'ĐăngScammer Magic Pro HD',
      };
    } catch (_eScam) {
      return { canvas: srcCanvas, warped: false, engineUsed: 'Native Canvas' };
    }
  }

  /**
   * Bước 2: Xóa sạch lưới ô ly, dòng kẻ ngang, kẻ dọc & lề đỏ trên trang vở
   * - Kết hợp lọc sắc độ lề đỏ/ô ly xanh nhạt + OpenCV Morphological Line Subtraction
   *   (hoặc Pure-JS Run-Length Line Detector khi OpenCV chưa tải)
   * - Bảo toàn tuyệt đối nét mực bút giao cắt qua đường kẻ!
   */
  function removeNotebookGridAndLines(srcCanvas, opts = {}) {
    const W = srcCanvas.width;
    const H = srcCanvas.height;
    const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, W, H);
    const d = imgData.data;
    const nPix = W * H;

    // 1. Tạo bản đồ độ tối (inkScore) sau khi lọc bỏ lề đỏ & ô ly màu sáng
    const lumArr = new Uint8Array(nPix);
    const isRedMargin = new Uint8Array(nPix);
    const inkMask = new Uint8Array(nPix);

    // Tính thống kê độ sáng cục bộ nhanh bằng Integral Image (O(1)/pixel)
    const stride = W + 1;
    const integral = new Float64Array(stride * (H + 1));
    for (let y = 0; y < H; y++) {
      let rowSum = 0;
      const rowOff = y * W;
      const intRow = (y + 1) * stride;
      const intPrev = y * stride;
      for (let x = 0; x < W; x++) {
        const p = (rowOff + x) * 4;
        const r = d[p], g = d[p + 1], b = d[p + 2];
        const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
        lumArr[rowOff + x] = lum;
        // Lề đỏ truyền thống của vở học sinh (đỏ nổi trội rõ so với xanh lá & xanh dương)
        if (r > 130 && r - g > 36 && r - b > 32) {
          isRedMargin[rowOff + x] = 1;
        }
        rowSum += lum;
        integral[intRow + x + 1] = integral[intPrev + x + 1] + rowSum;
      }
    }

    const winR = Math.max(9, Math.min(20, Math.round(Math.min(W, H) * 0.022)));
    for (let y = 0; y < H; y++) {
      const y0 = y > winR ? y - winR : 0;
      const y1 = y + winR < H ? y + winR : H - 1;
      const rY1 = (y1 + 1) * stride;
      const rY0 = y0 * stride;
      const rowOff = y * W;
      const hSpan = y1 - y0 + 1;
      for (let x = 0; x < W; x++) {
        const idx = rowOff + x;
        if (isRedMargin[idx]) continue;
        const x0 = x > winR ? x - winR : 0;
        const x1 = x + winR < W ? x + winR : W - 1;
        const area = (x1 - x0 + 1) * hSpan;
        const localMean = (integral[rY1 + x1 + 1] - integral[rY0 + x1 + 1] - integral[rY1 + x0] + integral[rY0 + x0]) / area;
        const lum = lumArr[idx];
        // Mực & đường kẻ ô ly mờ đều đậm hơn nền giấy trắng cục bộ (lum < 238 bắt trọn cả đường kẻ xanh nhạt 1px!)
        if (lum < localMean - 11 && lum < 238) {
          inkMask[idx] = 1;
        }
      }
    }

    let gridRemovedCount = 0;
    let gridEngine = 'Pure-JS Run-Length Grid Eraser';
    const gridMask = new Uint8Array(nPix);

    // 2A. Ưu tiên OpenCV.js Morphological Line Detection (bắt cực chuẩn cả ô ly hơi nghiêng!)
    const cv = global.cv;
    if (cv && typeof cv.Mat === 'function' && typeof cv.morphologyEx === 'function') {
      const mats = [];
      const track = (m) => { mats.push(m); return m; };
      try {
        const binMat = track(new cv.Mat(H, W, cv.CV_8UC1));
        for (let i = 0; i < nPix; i++) binMat.data[i] = inkMask[i] ? 255 : 0;

        const hLen = Math.max(26, Math.round(W / 14));
        const vLen = Math.max(26, Math.round(H / 14));
        const hKernel = track(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(hLen, 1)));
        const vKernel = track(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(1, vLen)));

        const hLines = track(new cv.Mat());
        const vLines = track(new cv.Mat());
        cv.morphologyEx(binMat, hLines, cv.MORPH_OPEN, hKernel);
        cv.morphologyEx(binMat, vLines, cv.MORPH_OPEN, vKernel);

        // Nới nhẹ 1px để bắt trọn viền mờ của dòng kẻ ô ly
        const dilK = track(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3)));
        const linesUnion = track(new cv.Mat());
        cv.bitwise_or(hLines, vLines, linesUnion);
        const linesDil = track(new cv.Mat());
        cv.dilate(linesUnion, linesDil, dilK);

        const ld = linesDil.data;
        for (let i = 0; i < nPix; i++) {
          if (ld[i] > 127) gridMask[i] = 1;
        }
        gridEngine = 'OpenCV.js Morphological Grid Eraser';
      } catch (_eCvGrid) {
        // rơi sang Pure-JS bên dưới
      } finally {
        mats.forEach((m) => { try { m.delete(); } catch (_eD) {} });
      }
    }

    // 2B. Pure-JS Run-Length Grid Detector (chạy siêu nhanh kể cả khi chưa nạp OpenCV WASM!)
    if (gridEngine === 'Pure-JS Run-Length Grid Eraser') {
      const minHRun = Math.max(28, Math.round(W * 0.085));
      const minVRun = Math.max(28, Math.round(H * 0.065));

      // Quét đoạn ngang liên tục (cho phép đứt quãng 1px)
      for (let y = 0; y < H; y++) {
        const rowOff = y * W;
        let x = 0;
        while (x < W) {
          if (!inkMask[rowOff + x]) { x++; continue; }
          let end = x;
          let gap = 0;
          while (end < W) {
            if (inkMask[rowOff + end]) { gap = 0; end++; }
            else if (gap < 2 && end + 1 < W && inkMask[rowOff + end + 1]) { gap++; end++; }
            else break;
          }
          if (end - x >= minHRun) {
            for (let k = x; k < end; k++) {
              // Chỉ đánh dấu là đường kẻ nếu phía trên hoặc phía dưới mảnh (độ dày <= 3px)
              const above = y >= 2 ? inkMask[(y - 2) * W + k] : 0;
              const below = y + 2 < H ? inkMask[(y + 2) * W + k] : 0;
              if (!(above && below)) gridMask[rowOff + k] = 1;
            }
          }
          x = end + 1;
        }
      }

      // Quét đoạn dọc liên tục
      for (let x = 0; x < W; x++) {
        let y = 0;
        while (y < H) {
          if (!inkMask[y * W + x]) { y++; continue; }
          let end = y;
          let gap = 0;
          while (end < H) {
            if (inkMask[end * W + x]) { gap = 0; end++; }
            else if (gap < 2 && end + 1 < H && inkMask[(end + 1) * W + x]) { gap++; end++; }
            else break;
          }
          if (end - y >= minVRun) {
            for (let k = y; k < end; k++) {
              const left = x >= 2 ? inkMask[k * W + (x - 2)] : 0;
              const right = x + 2 < W ? inkMask[k * W + (x + 2)] : 0;
              if (!(left && right)) gridMask[k * W + x] = 1;
            }
          }
          y = end + 1;
        }
      }
    }

    // 3. Xóa đường kẻ NHƯNG bảo vệ giao điểm có nét bút thật (mực bút đậm hơn đường kẻ ô ly rõ rệt!)
    // Tính độ tối trung vị của điểm trên lưới vs điểm mực ngoài lưới
    let gridLumSum = 0, gridLumCnt = 0;
    let strokeLumSum = 0, strokeLumCnt = 0;
    for (let i = 0; i < nPix; i++) {
      if (!inkMask[i]) continue;
      if (gridMask[i]) { gridLumSum += lumArr[i]; gridLumCnt++; }
      else { strokeLumSum += lumArr[i]; strokeLumCnt++; }
    }
    const avgGridLum = gridLumCnt > 20 ? gridLumSum / gridLumCnt : 175;
    const avgStrokeLum = strokeLumCnt > 20 ? strokeLumSum / strokeLumCnt : 95;
    // Ngưỡng nhận biết điểm giao cắt giữa nét bút và đường kẻ
    const preserveStrokeLum = Math.min(avgGridLum - 14, (avgGridLum + avgStrokeLum) * 0.54);

    const cleanInkMask = new Uint8Array(nPix);
    for (let y = 1; y < H - 1; y++) {
      const rowOff = y * W;
      for (let x = 1; x < W - 1; x++) {
        const idx = rowOff + x;
        if (!inkMask[idx]) continue;
        if (gridMask[idx]) {
          // Kiểm tra xem có nét chữ đậm đi qua điểm này không (2 phía đối diện đều có nét mực ngoài lưới)
          const hasVertCross = (inkMask[idx - W] && !gridMask[idx - W]) || (inkMask[idx + W] && !gridMask[idx + W]);
          const hasHorzCross = (inkMask[idx - 1] && !gridMask[idx - 1]) || (inkMask[idx + 1] && !gridMask[idx + 1]);
          if (lumArr[idx] <= preserveStrokeLum && (hasVertCross || hasHorzCross)) {
            cleanInkMask[idx] = 1;
          } else {
            gridRemovedCount++;
          }
        } else {
          cleanInkMask[idx] = 1;
        }
      }
    }

    // 4. Lọc bỏ các hạt nhiễu rời rạc nhỏ (1-2px) sau khi xóa lưới
    const denoisedMask = new Uint8Array(nPix);
    for (let y = 1; y < H - 1; y++) {
      const rowOff = y * W;
      for (let x = 1; x < W - 1; x++) {
        const idx = rowOff + x;
        if (!cleanInkMask[idx]) continue;
        const nb =
          cleanInkMask[idx - 1] + cleanInkMask[idx + 1] +
          cleanInkMask[idx - W] + cleanInkMask[idx + W] +
          cleanInkMask[idx - W - 1] + cleanInkMask[idx - W + 1] +
          cleanInkMask[idx + W - 1] + cleanInkMask[idx + W + 1];
        if (nb >= 2) denoisedMask[idx] = 1;
      }
    }

    // 5. Dựng 2 canvas đầu ra: nền trắng chữ đậm (cho OCR/Xem đối chiếu) & nền trong suốt (cho cắt Glyph)
    const cleanWhiteCv = document.createElement('canvas');
    cleanWhiteCv.width = W;
    cleanWhiteCv.height = H;
    const cwCtx = cleanWhiteCv.getContext('2d');
    const cwImg = cwCtx.createImageData(W, H);
    const cwd = cwImg.data;

    const cleanAlphaCv = document.createElement('canvas');
    cleanAlphaCv.width = W;
    cleanAlphaCv.height = H;
    const caCtx = cleanAlphaCv.getContext('2d');
    const caImg = caCtx.createImageData(W, H);
    const cad = caImg.data;

    for (let i = 0; i < nPix; i++) {
      const p = i * 4;
      if (denoisedMask[i]) {
        const r = d[p], g = d[p + 1], b = d[p + 2];
        const lum = lumArr[i];
        // Làm đậm nhẹ nét mực cho sắc rõ
        const boost = lum < 140 ? 0.85 : 0.92;
        const nr = Math.max(0, Math.round(r * boost));
        const ng = Math.max(0, Math.round(g * boost));
        const nb = Math.max(0, Math.round(b * boost));
        const alpha = Math.max(115, Math.min(255, Math.round((238 - lum) * 1.65)));

        cwd[p] = nr; cwd[p + 1] = ng; cwd[p + 2] = nb; cwd[p + 3] = 255;
        cad[p] = nr; cad[p + 1] = ng; cad[p + 2] = nb; cad[p + 3] = alpha;
      } else {
        cwd[p] = 255; cwd[p + 1] = 255; cwd[p + 2] = 255; cwd[p + 3] = 255;
        cad[p] = 0; cad[p + 1] = 0; cad[p + 2] = 0; cad[p + 3] = 0;
      }
    }
    cwCtx.putImageData(cwImg, 0, 0);
    caCtx.putImageData(caImg, 0, 0);

    return {
      cleanWhiteCanvas: cleanWhiteCv,
      cleanAlphaCanvas: cleanAlphaCv,
      inkMask: denoisedMask,
      gridRemovedCount,
      gridEngine,
      previewCleanWhiteUrl: cleanWhiteCv.toDataURL('image/jpeg', 0.88),
      previewCleanAlphaUrl: cleanAlphaCv.toDataURL('image/png'),
    };
  }

  /**
   * Đo tỷ lệ hình học chữ thật (cao/rộng, độ nghiêng, độ mảnh nét) từ cleanInkMask đã xóa sạch ô ly
   */
  function measureTrueHandwritingGeometry(cleanAlphaCanvas, inkMask) {
    const W = cleanAlphaCanvas.width;
    const H = cleanAlphaCanvas.height;
    const visited = new Uint8Array(W * H);
    const queue = new Int32Array(Math.min(W * H, 260000));
    const boxes = [];

    for (let y = 1; y < H - 1; y += 2) {
      for (let x = 1; x < W - 1; x += 2) {
        const st = y * W + x;
        if (!inkMask[st] || visited[st]) continue;
        let qh = 0, qt = 0;
        visited[st] = 1;
        queue[qt++] = st;
        let minX = x, maxX = x, minY = y, maxY = y;
        while (qh < qt && qt < queue.length - 8) {
          const p = queue[qh++];
          const px = p % W;
          const py = (p - px) / W;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
          if (px > 0 && inkMask[p - 1] && !visited[p - 1]) { visited[p - 1] = 1; queue[qt++] = p - 1; }
          if (px < W - 1 && inkMask[p + 1] && !visited[p + 1]) { visited[p + 1] = 1; queue[qt++] = p + 1; }
          if (py > 0 && inkMask[p - W] && !visited[p - W]) { visited[p - W] = 1; queue[qt++] = p - W; }
          if (py < H - 1 && inkMask[p + W] && !visited[p + W]) { visited[p + W] = 1; queue[qt++] = p + W; }
        }
        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        if (qt >= 14 && bw >= 4 && bh >= 6 && bw <= W * 0.25 && bh <= H * 0.16) {
          boxes.push({ x: minX, y: minY, w: bw, h: bh, area: qt, ratio: bw / Math.max(1, bh) });
        }
      }
    }

    if (!boxes.length) {
      return { glyphAspectRatio: 0.78, scaleX: 0.92, medianGlyphH: 26, componentCount: 0, boxes: [] };
    }
    const sortedH = boxes.map((b) => b.h).sort((a, b) => a - b);
    const sortedR = boxes.map((b) => b.ratio).sort((a, b) => a - b);
    const medianGlyphH = sortedH[Math.floor(sortedH.length * 0.55)] || 26;
    const medianRatio = sortedR[Math.floor(sortedR.length * 0.5)] || 0.78;
    // Chữ hẹp/cao như chữ sinh viên Việt (ratio ~0.55–0.72) -> thu gọn chiều ngang scaleX để giống nét chữ thật!
    const scaleX = Number(Math.max(0.74, Math.min(1.18, medianRatio / 0.82)).toFixed(2));
    return {
      glyphAspectRatio: Number(medianRatio.toFixed(2)),
      scaleX,
      medianGlyphH,
      componentCount: boxes.length,
      boxes,
    };
  }

  /**
   * Bước 3A: Trích xuất kho ký tự thật (Multi-Variant Glyph Pool) từ trang vở tự do
   * Dùng Tesseract.js `symbols` trên ảnh ĐÃ XÓA SẠCH Ô LY để nhận biết chính xác từng chữ cái
   * của người dùng (a, b, c, ế, ộ, 0-9...) và lưu thành sprite trong suốt (tối đa 3 biến thể/chữ)!
   */
  async function extractRealGlyphPoolFromCleanPage(cleanWhiteCanvas, cleanAlphaCanvas, opts = {}) {
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    const signal = opts.signal || null;
    const core = global.NoirDangScammerCore || NS.dangScammerCore;
    const glyphPool = {}; // { 'a': [canvas1, canvas2], ... }
    let totalExtracted = 0;

    if (!core?.ensureTesseractLocal) {
      return { glyphPool, uniqueCharCount: 0, totalExtracted: 0, engineUsed: 'Geometry-Only' };
    }

    try {
      onProgress(76, 'Đang nhận diện & cắt từng chữ cái viết tay thật từ ảnh đã xóa ô ly...');
      const Tesseract = await core.ensureTesseractLocal();
      if (signal?.aborted) throw new Error('USER_CANCELLED');

      const res = await Tesseract.recognize(cleanWhiteCanvas.toDataURL('image/png'), opts.lang || 'vie+eng', {
        logger: (m) => {
          if (m?.status === 'recognizing text' && typeof m.progress === 'number') {
            onProgress(76 + Math.round(m.progress * 14), `Đang tách mẫu chữ viết tay thật (${Math.round(m.progress * 100)}%)...`);
          }
        },
      });
      if (signal?.aborted) throw new Error('USER_CANCELLED');

      const symbols = res?.data?.symbols || [];
      const W = cleanAlphaCanvas.width;
      const H = cleanAlphaCanvas.height;

      for (const sym of symbols) {
        const ch = String(sym?.text || '').normalize('NFC').trim();
        const conf = Number(sym?.confidence || 0);
        const bb = sym?.bbox;
        if (!ch || Array.from(ch).length !== 1 || conf < 72 || !bb) continue;
        if (!/[0-9A-Za-zÀ-ỹ]/.test(ch)) continue;

        const pad = 2;
        const gx = Math.max(0, Math.floor(bb.x0) - pad);
        const gy = Math.max(0, Math.floor(bb.y0) - pad);
        const gw = Math.min(W - gx, Math.ceil(bb.x1 - bb.x0) + pad * 2);
        const gh = Math.min(H - gy, Math.ceil(bb.y1 - bb.y0) + pad * 2);
        const aspect = gw / Math.max(1, gh);
        if (gw < 7 || gh < 10 || gw > W * 0.14 || gh > H * 0.12 || aspect < 0.22 || aspect > 1.65) continue;

        const poolArr = (glyphPool[ch] = glyphPool[ch] || []);
        if (poolArr.length >= 3) continue;

        const cellCv = document.createElement('canvas');
        cellCv.width = gw;
        cellCv.height = gh;
        const cctx = cellCv.getContext('2d', { willReadFrequently: true });
        cctx.drawImage(cleanAlphaCanvas, gx, gy, gw, gh, 0, 0, gw, gh);
        // Kiểm tra mật độ nét mực sạch (loại bỏ hạt nhiễu mờ hoặc khối đen bệt)
        const data = cctx.getImageData(0, 0, gw, gh).data;
        let inkPix = 0;
        for (let k = 3; k < data.length; k += 4) if (data[k] > 95) inkPix++;
        const fillRatio = inkPix / Math.max(1, gw * gh);
        if (inkPix >= 16 && fillRatio >= 0.06 && fillRatio <= 0.68) {
          poolArr.push(cellCv);
          totalExtracted++;
        }
      }

      return {
        glyphPool,
        uniqueCharCount: Object.keys(glyphPool).length,
        totalExtracted,
        engineUsed: 'ĐăngScammer + OpenCV Grid Eraser + Tesseract Symbol Extractor',
      };
    } catch (err) {
      if (err?.message === 'USER_CANCELLED') throw err;
      return { glyphPool, uniqueCharCount: 0, totalExtracted: 0, engineUsed: 'Geometry-Only (Fallback)' };
    }
  }

  /**
   * Tạo Bảng Mẫu Chữ Việt 1 Trang A4 (72 ô chữ + 4 dấu định vị góc) để người dùng in viết hoặc viết tay trực tiếp
   */
  function generateGuidedVietnameseSheetCanvas() {
    const W = 1240;
    const H = 1754;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // 4 Dấu vuông định vị góc giúp ĐăngScammer tự bẻ phẳng 100% chuẩn xác
    const mk = 42;
    const pad = 34;
    const corners = [
      [pad, pad],
      [W - pad - mk, pad],
      [W - pad - mk, H - pad - mk],
      [pad, H - pad - mk],
    ];
    ctx.fillStyle = '#0f172a';
    corners.forEach(([cx, cy]) => {
      ctx.fillRect(cx, cy, mk, mk);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx + 9, cy + 9, mk - 18, mk - 18);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(cx + 15, cy + 15, mk - 30, mk - 30);
    });

    // Tiêu đề hướng dẫn
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 28px "Be Vietnam Pro", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BẢNG MẪU TẠO FONT CHỮ VIẾT TAY TIẾNG VIỆT — ĐĂNGLƯỜICHÉPTAY', W / 2, 74);
    ctx.fillStyle = '#475569';
    ctx.font = '500 18px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText('Viết đúng mỗi chữ cái vào giữa ô bên dưới bằng bút mực đậm (tránh chạm viền), sau đó chụp ảnh nạp lại để tạo tệp .TTF thật của bạn!', W / 2, 108);

    const cols = 8;
    const rows = 9; // 72 ô
    const gridX = 88;
    const gridY = 148;
    const gridW = W - gridX * 2;
    const gridH = H - gridY - 96;
    const cellW = gridW / cols;
    const cellH = gridH / rows;

    ctx.textAlign = 'left';
    for (let i = 0; i < GUIDED_SHEET_CHARS.length; i++) {
      const ch = GUIDED_SHEET_CHARS[i];
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = gridX + c * cellW;
      const y = gridY + r * cellH;

      // Viền ô màu xanh rất nhạt để OpenCV lọc sạch dễ dàng
      ctx.strokeStyle = '#93c5fd';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x + 4, y + 4, cellW - 8, cellH - 8);

      // Dải tiêu đề chữ mẫu trên cùng ô
      ctx.fillStyle = '#eff6ff';
      ctx.fillRect(x + 5, y + 5, cellW - 10, 28);
      ctx.fillStyle = '#1d4ed8';
      ctx.font = '700 18px "Be Vietnam Pro", Arial, sans-serif';
      ctx.fillText(ch, x + 12, y + 25);

      // Đường cơ sở chấm mờ giúp người viết căn đều chân chữ
      ctx.save();
      ctx.strokeStyle = '#bfdbfe';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x + 12, y + cellH * 0.74);
      ctx.lineTo(x + cellW - 12, y + cellH * 0.74);
      ctx.stroke();
      ctx.restore();
    }

    return cv;
  }

  /**
   * Trích từng ô chữ viết tay từ ảnh Bảng Mẫu 72 ô đã chụp (qua ĐăngScammer bẻ phẳng trước!)
   */
  function sliceGuidedSheetToGlyphMap(rawCanvas) {
    const pre = preprocessViaDangScammer(rawCanvas, { filterId: 'magic_pro', maxDim: 1600 });
    const cv = pre.canvas;
    const W = cv.width;
    const H = cv.height;
    const clean = removeNotebookGridAndLines(cv);
    const alphaCv = clean.cleanAlphaCanvas;

    const cols = 8;
    const rows = 9;
    const gridX = W * (88 / 1240);
    const gridY = H * (148 / 1754);
    const gridW = W - gridX * 2;
    const gridH = H - gridY - H * (96 / 1754);
    const cellW = gridW / cols;
    const cellH = gridH / rows;

    const glyphPool = {};
    let extractedCount = 0;

    for (let i = 0; i < GUIDED_SHEET_CHARS.length; i++) {
      const ch = GUIDED_SHEET_CHARS[i];
      const r = Math.floor(i / cols);
      const c = i % cols;
      // Bỏ phần tiêu đề chữ mẫu (24% trên cùng ô) & viền 10%
      const sx = Math.floor(gridX + c * cellW + cellW * 0.1);
      const sy = Math.floor(gridY + r * cellH + cellH * 0.27);
      const sw = Math.max(12, Math.floor(cellW * 0.8));
      const sh = Math.max(12, Math.floor(cellH * 0.66));

      const cellCv = document.createElement('canvas');
      cellCv.width = sw;
      cellCv.height = sh;
      const gctx = cellCv.getContext('2d', { willReadFrequently: true });
      gctx.drawImage(alphaCv, sx, sy, sw, sh, 0, 0, sw, sh);

      const gd = gctx.getImageData(0, 0, sw, sh).data;
      let minX = sw, maxX = 0, minY = sh, maxY = 0, cnt = 0;
      for (let yy = 0; yy < sh; yy++) {
        for (let xx = 0; xx < sw; xx++) {
          if (gd[(yy * sw + xx) * 4 + 3] > 80) {
            cnt++;
            if (xx < minX) minX = xx;
            if (xx > maxX) maxX = xx;
            if (yy < minY) minY = yy;
            if (yy > maxY) maxY = yy;
          }
        }
      }
      if (cnt >= 16 && maxX > minX + 2 && maxY > minY + 3) {
        const trimW = maxX - minX + 4;
        const trimH = maxY - minY + 4;
        const tight = document.createElement('canvas');
        tight.width = trimW;
        tight.height = trimH;
        tight.getContext('2d').drawImage(cellCv, Math.max(0, minX - 2), Math.max(0, minY - 2), trimW, trimH, 0, 0, trimW, trimH);
        glyphPool[ch] = [tight];
        extractedCount++;
      }
    }

    return {
      glyphPool,
      extractedCount,
      cleanPreviewUrl: clean.previewCleanWhiteUrl,
      engineUsed: `${pre.engineUsed} + ${clean.gridEngine}`,
    };
  }

  /**
   * Bước 4: Biên dịch kho Glyph thành tệp Font .TTF thật bằng ImageTracerJS + opentype.js!
   */
  async function compileGlyphPoolToTtfBuffer(glyphPool, fontFamilyName = 'ChuVietTayCuaToi') {
    const entries = Object.entries(glyphPool || {}).filter(([, arr]) => Array.isArray(arr) && arr.length > 0);
    if (!entries.length) return null;

    const [ImageTracer, ot] = await Promise.all([ensureImageTracerLoaded(), ensureOpentypeLoaded()]);
    if (!ImageTracer || !ot) return null;

    const unitsPerEm = 1000;
    const ascender = 800;
    const descender = -200;

    // v187: TUYỆT ĐỐI KHÔNG vẽ hình chữ nhật đen đặc cho .notdef (diệt tận gốc lỗi ô vuông đen tofu!)
    const notdefPath = new ot.Path();

    const glyphs = [
      new ot.Glyph({ name: '.notdef', unicode: 0, advanceWidth: 320, path: notdefPath }),
      new ot.Glyph({ name: 'space', unicode: 32, advanceWidth: 320, path: new ot.Path() }),
    ];

    const traceOpts = {
      ltres: 1.2,
      qtres: 1.2,
      pathomit: 6,
      rightangleenhance: false,
      colorsampling: 0,
      numberofcolors: 2,
      colorquantcycles: 1,
      pal: [
        { r: 0, g: 0, b: 0, a: 255 },
        { r: 255, g: 255, b: 255, a: 255 },
      ],
    };

    const usedUnicodes = new Set([0, 32]);

    for (const [ch, canvases] of entries) {
      const codePoint = ch.codePointAt(0);
      if (!codePoint || codePoint > 0xffff || usedUnicodes.has(codePoint)) continue;
      const srcCv = canvases[0];
      if (!srcCv || !srcCv.width || !srcCv.height) continue;

      // Vẽ nét chữ đen đặc trên nền trắng 96x96 để ImageTracer quét đường bao siêu chuẩn
      const boxSize = 96;
      const work = document.createElement('canvas');
      work.width = boxSize;
      work.height = boxSize;
      const wctx = work.getContext('2d', { willReadFrequently: true });
      wctx.fillStyle = '#ffffff';
      wctx.fillRect(0, 0, boxSize, boxSize);

      const scaleFit = Math.min((boxSize - 12) / srcCv.width, (boxSize - 12) / srcCv.height);
      const dw = Math.max(8, Math.round(srcCv.width * scaleFit));
      const dh = Math.max(8, Math.round(srcCv.height * scaleFit));
      const ox = Math.round((boxSize - dw) / 2);
      const oy = Math.round((boxSize - dh) / 2);
      wctx.drawImage(srcCv, ox, oy, dw, dh);

      const idata = wctx.getImageData(0, 0, boxSize, boxSize);
      const px = idata.data;
      for (let i = 0; i < px.length; i += 4) {
        const isDark = (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) < 210;
        px[i] = px[i + 1] = px[i + 2] = isDark ? 0 : 255;
        px[i + 3] = 255;
      }

      try {
        const traced = ImageTracer.imagedataToTracedata(idata, traceOpts);
        // Layer 0 tương ứng màu đen (nét chữ)
        const inkPaths = traced?.layers?.[0] || [];
        if (!inkPaths.length) continue;

        const targetH = /[A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂĐĨŨƠƯ0-9bdfhklt]/.test(ch) ? 680 : 500;
        const yBase = /[gjpqy]/.test(ch) ? -140 : 0;
        const unitScale = targetH / Math.max(1, dh);
        const otPath = new ot.Path();

        for (const pObj of inkPaths) {
          const segs = pObj?.segments || [];
          if (segs.length < 3) continue;
          const mapX = (vx) => Math.round((vx - ox) * unitScale + 50);
          const mapY = (vy) => Math.round((oy + dh - vy) * unitScale + yBase);
          otPath.moveTo(mapX(segs[0].x1), mapY(segs[0].y1));
          for (const seg of segs) {
            if (seg.type === 'L') {
              otPath.lineTo(mapX(seg.x2), mapY(seg.y2));
            } else if (seg.type === 'Q') {
              otPath.quadraticCurveTo(mapX(seg.x2), mapY(seg.y2), mapX(seg.x3), mapY(seg.y3));
            }
          }
          otPath.closePath();
        }

        if (otPath.commands.length >= 4) {
          const adv = Math.max(280, Math.min(820, Math.round(dw * unitScale + 115)));
          glyphs.push(new ot.Glyph({
            name: `uni${codePoint.toString(16).toUpperCase().padStart(4, '0')}`,
            unicode: codePoint,
            advanceWidth: adv,
            path: otPath,
          }));
          usedUnicodes.add(codePoint);
        }
      } catch (_eTrace) {}
    }

    if (glyphs.length <= 2) return null;

    const cleanFam = String(fontFamilyName || 'ChuVietTayCuaToi').replace(/[^A-Za-z0-9]/g, '').slice(0, 28) || 'ChuVietTayCuaToi';
    const font = new ot.Font({
      familyName: cleanFam,
      styleName: 'Regular',
      unitsPerEm,
      ascender,
      descender,
      glyphs,
    });
    const buffer = font.toArrayBuffer();
    return {
      buffer,
      blob: new Blob([buffer], { type: 'font/ttf' }),
      familyName: cleanFam,
      glyphCount: glyphs.length - 2,
      supportedChars: glyphs.slice(2).map((g) => String.fromCodePoint(g.unicode)),
      hasZeroTofuNotdef: true,
    };
  }

  /**
   * Bộ 45 ô tinh gọn (1 trang A4): 29 chữ gốc Việt + 5 dấu thanh + 10 chữ số + dấu phẩy
   * → Kết hợp bộ ghép dấu NFD tự tạo đủ 134 ký tự tiếng Việt có dấu bằng đúng mực thật!
   */
  const COMPACT_45_VI_SLOTS = Object.freeze([
    'a', 'ă', 'â', 'b', 'c', 'd', 'đ', 'e', 'ê',
    'g', 'h', 'i', 'k', 'l', 'm', 'n', 'o', 'ô',
    'ơ', 'p', 'q', 'r', 's', 't', 'u', 'ư', 'v',
    'x', 'y', '´', '`', '̉', '˜', '.', '0', '1',
    '2', '3', '4', '5', '6', '7', '8', '9', ',',
  ]);

  const TONE_MARK_SLOT_LABELS = Object.freeze({
    '´': 'Dấu sắc',
    '`': 'Dấu huyền',
    '̉': 'Dấu hỏi',
    '˜': 'Dấu ngã',
    '.': 'Dấu nặng',
  });

  const EXTENDED_UPPER_PUNCT_SLOTS = [
    'A','Ă','Â','B','C','D','Đ','E','Ê',
    'G','H','I','K','L','M','N','O','Ô',
    'Ơ','P','Q','R','S','T','U','Ư','V',
    'X','Y','?','!',':',';','-','(',')','/','%'
  ];

  /**
   * Phân rã mọi ký tự tiếng Việt (NFC/NFD) thành { baseChar, baseAscii, shapeMark, toneMark, isUpper, isCrossbarD, hasTopShape, isDotlessI }
   * để động cơ Mực Thật 2 lớp ghép chính xác 134 ký tự tiếng Việt (cả hoa & thường)!
   */
  function decomposeVietnameseNfd(ch) {
    const raw = String(ch || '');
    if (!raw) return { baseChar: '', baseAscii: '', shapeMark: '', toneMark: '', isUpper: false, isCrossbarD: false, hasTopShape: false, isDotlessI: false, marks: [] };
    const isUpper = raw !== raw.toLowerCase() && raw === raw.toUpperCase();
    const lower = raw.toLowerCase();
    if (lower === 'đ') {
      return { baseChar: 'đ', baseAscii: 'd', shapeMark: 'bar', toneMark: '', isUpper, isCrossbarD: true, hasTopShape: false, isDotlessI: false, marks: ['bar'] };
    }
    const nfd = lower.normalize('NFD');
    const baseAscii = nfd[0] || lower;
    const marks = Array.from(nfd.slice(1));
    let shapeMark = '';
    let toneMark = '';
    for (const m of marks) {
      if (m === '\u0302') shapeMark = 'circumflex'; // â, ê, ô
      else if (m === '\u0306') shapeMark = 'breve'; // ă
      else if (m === '\u031b') shapeMark = 'horn'; // ơ, ư
      else if (m === '\u0301') toneMark = 'acute'; // sắc
      else if (m === '\u0300') toneMark = 'grave'; // huyền
      else if (m === '\u0309') toneMark = 'hook'; // hỏi
      else if (m === '\u0303') toneMark = 'tilde'; // ngã
      else if (m === '\u0323') toneMark = 'dot'; // nặng
    }
    let baseChar = baseAscii;
    if (shapeMark === 'circumflex') baseChar = (baseAscii + '\u0302').normalize('NFC');
    else if (shapeMark === 'breve') baseChar = (baseAscii + '\u0306').normalize('NFC');
    else if (shapeMark === 'horn') baseChar = (baseAscii + '\u031b').normalize('NFC');
    const hasTopShape = shapeMark === 'circumflex' || shapeMark === 'breve';
    const isDotlessI = baseAscii === 'i' && Boolean(toneMark) && toneMark !== 'dot';
    return { baseChar, baseAscii, shapeMark, toneMark, isUpper, isCrossbarD: false, hasTopShape, isDotlessI, marks };
  }

  /**
   * Tạo Tờ Mẫu 45 Ô Tiếng Việt (1 Trang A4 — to rõ, có 4 mốc góc định vị, viết trong 2 phút!)
   */
  function generateCompact45VietnameseSheetCanvas() {
    const W = 1240;
    const H = 1754;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // 4 mốc đen góc (fiducial markers)
    ctx.fillStyle = '#111827';
    const mk = 34;
    ctx.fillRect(36, 36, mk, mk);
    ctx.fillRect(W - 36 - mk, 36, mk, mk);
    ctx.fillRect(36, H - 36 - mk, mk, mk);
    ctx.fillRect(W - 36 - mk, H - 36 - mk, mk, mk);

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 30px "Be Vietnam Pro", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TỜ MẪU 45 Ô TIẾNG VIỆT — ĐĂNGLƯỜICHÉPTAY v187', W / 2, 74);
    ctx.font = '500 18px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText('Viết tay vào 45 ô bên dưới (29 chữ gốc + 5 dấu thanh + số 0–9) → Tự ghép đủ 134 chữ Việt bằng mực thật!', W / 2, 108);

    const cols = 9;
    const rows = 5;
    const gridX = 72;
    const gridY = 148;
    const gridW = W - 144;
    const gridH = H - 235;
    const cellW = gridW / cols;
    const cellH = gridH / rows;

    for (let i = 0; i < COMPACT_45_VI_SLOTS.length; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = gridX + c * cellW;
      const y = gridY + r * cellH;
      const ch = COMPACT_45_VI_SLOTS[i];

      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x + 5, y + 5, cellW - 10, cellH - 10);

      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(x + 6, y + 6, cellW - 12, 36);
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 20px "Be Vietnam Pro", Arial, sans-serif';
      ctx.textAlign = 'center';
      const lbl = TONE_MARK_SLOT_LABELS[ch] ? `${ch} (${TONE_MARK_SLOT_LABELS[ch].replace('Dấu ', '')})` : ch;
      ctx.fillText(lbl, x + cellW / 2, y + 30);

      // Đường kẻ cơ sở mờ dẫn hướng
      ctx.strokeStyle = '#cbd5e1';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x + 12, y + cellH - 46);
      ctx.lineTo(x + cellW - 12, y + cellH - 46);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '500 15px "Be Vietnam Pro", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Mẹo: Dùng bút bi/bút nước đậm nét, chụp thẳng ánh sáng đều, tải vào Bước 1 của ĐăngLườiChépTay (0 ô vuông lỗi).', W / 2, H - 36);
    return cv;
  }

  /**
   * Cắt ảnh chụp Tờ Mẫu 45 Ô Tiếng Việt thành kho glyph mực thật (tự xóa khung & dòng dẫn hướng)
   */
  async function sliceCompact45SheetToGlyphMap(imgOrCanvas) {
    const pre = await preprocessViaDangScammer(imgOrCanvas);
    const clean = await removeNotebookGridAndLines(pre.canvas);
    const inkCv = clean.cleanAlphaCanvas || clean.cleanInkCanvas || pre.canvas;
    const W = inkCv.width;
    const H = inkCv.height;

    const cols = 9;
    const rows = 5;
    const gridX = Math.round(W * (72 / 1240));
    const gridY = Math.round(H * (148 / 1754));
    const gridW = Math.round(W * ((1240 - 144) / 1240));
    const gridH = Math.round(H * ((1754 - 235) / 1754));
    const cellW = gridW / cols;
    const cellH = gridH / rows;

    const glyphPool = {};
    let extractedCount = 0;

    for (let i = 0; i < COMPACT_45_VI_SLOTS.length; i++) {
      const ch = COMPACT_45_VI_SLOTS[i];
      const r = Math.floor(i / cols);
      const c = i % cols;
      const sx = Math.round(gridX + c * cellW + cellW * 0.11);
      const sy = Math.round(gridY + r * cellH + cellH * 0.22);
      const sw = Math.max(12, Math.round(cellW * 0.78));
      const sh = Math.max(12, Math.round(cellH * 0.70));

      const cellCv = document.createElement('canvas');
      cellCv.width = sw;
      cellCv.height = sh;
      const cctx = cellCv.getContext('2d', { willReadFrequently: true });
      cctx.drawImage(inkCv, sx, sy, sw, sh, 0, 0, sw, sh);

      const d = cctx.getImageData(0, 0, sw, sh).data;
      let minX = sw, minY = sh, maxX = 0, maxY = 0, cnt = 0;
      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          if (d[(y * sw + x) * 4 + 3] > 60) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
            cnt++;
          }
        }
      }
      if (cnt >= 10 && maxX > minX + 1 && maxY > minY + 1) {
        const trimW = maxX - minX + 4;
        const trimH = maxY - minY + 4;
        const tight = document.createElement('canvas');
        tight.width = trimW;
        tight.height = trimH;
        tight.getContext('2d').drawImage(cellCv, Math.max(0, minX - 2), Math.max(0, minY - 2), trimW, trimH, 0, 0, trimW, trimH);
        glyphPool[ch] = [tight];
        extractedCount++;
      }
    }

    return {
      glyphPool,
      extractedCount,
      totalSlots: COMPACT_45_VI_SLOTS.length,
      cleanPreviewUrl: clean.previewCleanWhiteUrl,
      engineUsed: `${pre.engineUsed} + ${clean.gridEngine}`,
    };
  }

  /**
   * Tô màu lại 1 glyph canvas trong suốt theo màu mực + chỉnh độ đậm nét bút (boldness: 0.6..2.2)
   */
  function tintGlyphCanvas(srcCanvas, hexColor, boldness = 1.0) {
    if (!srcCanvas || !srcCanvas.width || !srcCanvas.height) return srcCanvas;
    const h = String(hexColor || '#1b3fa0').replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
    const tr = parseInt(full.slice(0, 2), 16) || 27;
    const tg = parseInt(full.slice(2, 4), 16) || 63;
    const tb = parseInt(full.slice(4, 6), 16) || 160;
    const bold = Math.max(0.5, Math.min(2.5, Number(boldness) || 1.0));

    const pad = bold > 1.08 ? Math.min(4, Math.ceil((bold - 1.0) * 2.4)) : 0;
    const out = document.createElement('canvas');
    out.width = srcCanvas.width + pad * 2;
    out.height = srcCanvas.height + pad * 2;
    const ctx = out.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(srcCanvas, pad, pad);
    if (bold > 1.08) {
      const shift = Math.min(2.8, (bold - 1.0) * 1.85);
      ctx.globalAlpha = Math.min(0.95, 0.45 + (bold - 1.0) * 0.48);
      const dirs = [
        [shift, 0],
        [-shift * 0.85, 0],
        [0, shift * 0.9],
        [0, -shift * 0.75],
      ];
      if (bold > 1.45) {
        dirs.push(
          [shift * 0.75, shift * 0.75],
          [-shift * 0.75, shift * 0.75],
          [shift * 0.75, -shift * 0.75],
          [-shift * 0.75, -shift * 0.75]
        );
      }
      for (const [dx, dy] of dirs) {
        ctx.drawImage(srcCanvas, pad + dx, pad + dy);
      }
      ctx.globalAlpha = 1;
    }
    const img = ctx.getImageData(0, 0, out.width, out.height);
    const d = img.data;
    const alphaScale = bold < 0.92 ? Math.max(0.45, bold * 0.88) : Math.min(1.4, 0.95 + bold * 0.2);
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 18) {
        d[i] = tr;
        d[i + 1] = tg;
        d[i + 2] = tb;
        d[i + 3] = Math.min(255, Math.round(d[i + 3] * alphaScale));
      }
    }
    ctx.putImageData(img, 0, 0);
    return out;
  }

  /**
   * Bộ Tờ Mẫu A4 & Bảng Vẽ Chữ Tay Chuẩn 6 Ngôn Ngữ (v188):
   * Mỗi ngôn ngữ có bộ chữ cái / nét đặc trưng riêng + cỡ lưới khoa học!
   */
  const LANGUAGE_SHEET_PRESETS = Object.freeze({
    vi: {
      code: 'vi',
      flag: '🇻🇳',
      label: 'Tiếng Việt (45 ô NFD → 134 chữ)',
      cols: 9,
      rows: 5,
      fileName: 'To_Mau_45_O_Tieng_Viet_DangLuoiChepTay_A4.png',
      title: 'TỜ MẪU 45 Ô TIẾNG VIỆT — NFD MỰC THẬT (ĐỦ 134 CHỮ VIỆT)',
      subtitle: 'Viết 29 chữ cái + 5 dấu thanh + 0–9 bằng bút bi/gel đậm rồi chụp ảnh tải lên Bước 1.',
      fallbackFont: 'Patrick Hand',
      slots: COMPACT_45_VI_SLOTS,
    },
    en: {
      code: 'en',
      flag: '🇬🇧',
      label: 'English (66 Latin Slots A–Z / a–z / 0–9)',
      cols: 11,
      rows: 6,
      fileName: 'English_66_Handwriting_Sheet_A4.png',
      title: 'ENGLISH 66-SLOT HANDWRITING SHEET (A–Z · a–z · 0–9)',
      subtitle: 'Write each letter naturally inside the box, then snap a photo and upload in Step 1.',
      fallbackFont: 'Caveat',
      slots: Object.freeze([
        'a','b','c','d','e','f','g','h','i','j','k',
        'l','m','n','o','p','q','r','s','t','u','v',
        'w','x','y','z','A','B','C','D','E','F','G',
        'H','I','J','K','L','M','N','O','P','Q','R',
        'S','T','U','V','W','X','Y','Z','0','1','2',
        '3','4','5','6','7','8','9','.',',','!','?',
      ]),
    },
    ko: {
      code: 'ko',
      flag: '🇰🇷',
      label: '한국어 (40 Jamo Hangul & Số)',
      cols: 8,
      rows: 5,
      fileName: 'Korean_40_Hangul_Handwriting_Sheet_A4.png',
      title: '한국어 40칸 손글씨 템플릿 (자음 · 모음 · 숫자)',
      subtitle: '각 칸에 자연스럽게 손글씨를 적은 뒤 사진을 찍어 1단계에 업로드하세요.',
      fallbackFont: 'Nanum Pen Script',
      slots: Object.freeze([
        'ㄱ','ㄴ','ㄷ','ㄹ','ㅁ','ㅂ','ㅅ','ㅇ',
        'ㅈ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ','ㅏ','ㅑ',
        'ㅓ','ㅕ','ㅗ','ㅛ','ㅜ','ㅠ','ㅡ','ㅣ',
        '가','나','다','라','마','바','사','아',
        '0','1','2','3','4','5','6','7',
      ]),
    },
    ja: {
      code: 'ja',
      flag: '🇯🇵',
      label: '日本語 (54 Hiragana · Dấu · Số)',
      cols: 9,
      rows: 6,
      fileName: 'Japanese_54_Hiragana_Handwriting_Sheet_A4.png',
      title: '日本語 54マス 手書きシート (ひらがな・濁点・数字)',
      subtitle: '各マスに丁寧に書いて撮影し、ステップ1でアップロードしてください。',
      fallbackFont: 'Yomogi',
      slots: Object.freeze([
        'あ','い','う','え','お','か','き','く','け',
        'こ','さ','し','す','せ','そ','た','ち','つ',
        'て','と','な','に','ぬ','ね','の','は','ひ',
        'ふ','へ','ほ','ま','み','む','め','も','や',
        'ゆ','よ','ら','り','る','れ','ろ','わ','を',
        'ん','゛','゜','。','、','0','1','2','3',
      ]),
    },
    'zh-CN': {
      code: 'zh-CN',
      flag: '🇨🇳',
      label: '简体中文 (48 Nét & Chữ Giản Thể)',
      cols: 8,
      rows: 6,
      fileName: 'Chinese_Simplified_48_Handwriting_Sheet_A4.png',
      title: '简体中文 48格 手写字模板 (基本笔画与高频字)',
      subtitle: '请在方格内用深色笔自然书写后拍照，上传至第1步即可提取您的手写风格。',
      fallbackFont: 'Long Cang',
      slots: Object.freeze([
        '一','丨','丿','丶','的','是','不','了',
        '在','人','有','我','他','这','个','们',
        '中','来','上','大','为','和','国','地',
        '到','以','说','时','要','就','出','会',
        '可','也','你','对','生','能','而','子',
        '0','1','2','3','4','5','。','，',
      ]),
    },
    'zh-TW': {
      code: 'zh-TW',
      flag: '🇹🇼',
      label: '繁體中文 (48 Nét & Chữ Phồn Thể)',
      cols: 8,
      rows: 6,
      fileName: 'Chinese_Traditional_48_Handwriting_Sheet_A4.png',
      title: '繁體中文 48格 手寫字範本 (基本筆畫與高頻字)',
      subtitle: '請在方格內用深色筆自然書寫後拍照，上傳至第1步即可提取您的手寫風格。',
      fallbackFont: 'LXGW WenKai TC',
      slots: Object.freeze([
        '一','丨','丿','丶','的','是','不','了',
        '在','人','有','我','他','這','個','們',
        '中','來','上','大','為','和','國','地',
        '到','以','說','時','要','就','出','會',
        '可','也','你','對','生','能','而','子',
        '0','1','2','3','4','5','。','，',
      ]),
    },
  });

  function getLanguageSheetPreset(langCode = 'vi') {
    return LANGUAGE_SHEET_PRESETS[langCode] || LANGUAGE_SHEET_PRESETS.vi;
  }

  function generateLanguageSheetCanvas(langCode = 'vi') {
    const preset = getLanguageSheetPreset(langCode);
    if (preset.code === 'vi') return generateCompact45VietnameseSheetCanvas();

    const W = 1240;
    const H = 1754;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // 4 dấu định vị góc cho tự động bẻ phẳng ĐăngScammer
    ctx.fillStyle = '#0f172a';
    const m = 34;
    const ms = 26;
    ctx.fillRect(m, m, ms, ms);
    ctx.fillRect(W - m - ms, m, ms, ms);
    ctx.fillRect(m, H - m - ms, ms, ms);
    ctx.fillRect(W - m - ms, H - m - ms, ms, ms);

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 26px "Be Vietnam Pro", "Noto Sans SC", "Noto Sans TC", "Noto Sans JP", "Noto Sans KR", sans-serif';
    ctx.fillText(preset.title, 80, 74);
    ctx.fillStyle = '#475569';
    ctx.font = '500 17px "Be Vietnam Pro", "Noto Sans SC", "Noto Sans TC", "Noto Sans JP", "Noto Sans KR", sans-serif';
    ctx.fillText(preset.subtitle, 80, 108);

    const cols = preset.cols;
    const rows = preset.rows;
    const gridX = 72;
    const gridY = 148;
    const gridW = W - 144;
    const gridH = H - 235;
    const cellW = gridW / cols;
    const cellH = gridH / rows;

    for (let i = 0; i < preset.slots.length; i++) {
      const ch = preset.slots[i];
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = gridX + c * cellW;
      const y = gridY + r * cellH;
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x, y, cellW, cellH);

      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(x + 1, y + 1, cellW - 2, 28);
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 19px "Be Vietnam Pro", "Noto Sans SC", "Noto Sans TC", "Noto Sans JP", "Noto Sans KR", sans-serif';
      ctx.fillText(ch, x + 10, y + 21);

      ctx.strokeStyle = '#e2e8f0';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x + 8, y + cellH * 0.78);
      ctx.lineTo(x + cellW - 8, y + cellH * 0.78);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    return cv;
  }

  async function sliceLanguageSheetToGlyphMap(imgOrCanvas, langCode = 'vi') {
    const preset = getLanguageSheetPreset(langCode);
    if (preset.code === 'vi') return sliceCompact45SheetToGlyphMap(imgOrCanvas);

    const pre = await preprocessViaDangScammer(imgOrCanvas);
    const clean = await removeNotebookGridAndLines(pre.canvas);
    const inkCv = clean.cleanAlphaCanvas || clean.cleanInkCanvas || pre.canvas;
    const W = inkCv.width;
    const H = inkCv.height;
    const cols = preset.cols;
    const rows = preset.rows;
    const gridX = Math.round(W * (72 / 1240));
    const gridY = Math.round(H * (148 / 1754));
    const gridW = Math.round(W * ((1240 - 144) / 1240));
    const gridH = Math.round(H * ((1754 - 235) / 1754));
    const cellW = gridW / cols;
    const cellH = gridH / rows;

    const glyphPool = {};
    let extractedCount = 0;
    for (let i = 0; i < preset.slots.length; i++) {
      const ch = preset.slots[i];
      const r = Math.floor(i / cols);
      const c = i % cols;
      const sx = Math.round(gridX + c * cellW + cellW * 0.1);
      const sy = Math.round(gridY + r * cellH + cellH * 0.22);
      const sw = Math.max(12, Math.round(cellW * 0.8));
      const sh = Math.max(12, Math.round(cellH * 0.7));
      const cellCv = document.createElement('canvas');
      cellCv.width = sw;
      cellCv.height = sh;
      const cctx = cellCv.getContext('2d', { willReadFrequently: true });
      cctx.drawImage(inkCv, sx, sy, sw, sh, 0, 0, sw, sh);
      const d = cctx.getImageData(0, 0, sw, sh).data;
      let minX = sw, minY = sh, maxX = 0, maxY = 0, cnt = 0;
      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          if (d[(y * sw + x) * 4 + 3] > 60) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
            cnt++;
          }
        }
      }
      if (cnt >= 10 && maxX > minX + 1 && maxY > minY + 1) {
        const trimW = maxX - minX + 4;
        const trimH = maxY - minY + 4;
        const tight = document.createElement('canvas');
        tight.width = trimW;
        tight.height = trimH;
        tight.getContext('2d').drawImage(cellCv, Math.max(0, minX - 2), Math.max(0, minY - 2), trimW, trimH, 0, 0, trimW, trimH);
        glyphPool[ch] = [tight];
        extractedCount++;
      }
    }
    return {
      glyphPool,
      extractedCount,
      totalSlots: preset.slots.length,
      cleanPreviewUrl: clean.previewCleanWhiteUrl,
      engineUsed: `${pre.engineUsed} + ${clean.gridEngine}`,
      langCode: preset.code,
    };
  }

  const api = Object.freeze({
    GUIDED_SHEET_CHARS,
    COMPACT_45_VI_SLOTS,
    EXTENDED_UPPER_PUNCT_SLOTS,
    LANGUAGE_SHEET_PRESETS,
    TONE_MARK_SLOT_LABELS,
    getLanguageSheetPreset,
    decomposeVietnameseNfd,
    ensureImageTracerLoaded,
    ensureOpentypeLoaded,
    preprocessViaDangScammer,
    removeNotebookGridAndLines,
    measureTrueHandwritingGeometry,
    extractRealGlyphPoolFromCleanPage,
    generateGuidedVietnameseSheetCanvas,
    generateCompact45VietnameseSheetCanvas,
    generateLanguageSheetCanvas,
    sliceGuidedSheetToGlyphMap,
    sliceCompact45SheetToGlyphMap,
    sliceLanguageSheetToGlyphMap,
    compileGlyphPoolToTtfBuffer,
    tintGlyphCanvas,
  });

  NS.handwritingFontForge = api;
  global.NoirHandwritingFontForge = api;
})(typeof window !== 'undefined' ? window : globalThis);
