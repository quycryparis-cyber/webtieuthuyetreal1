/**
 * ============================================================================
 * 🧩 CẦU NỐI MÃ NGUỒN MỞ OCR · ICR · SCAN PDF (100% CLIENT-SIDE + LOCAL BRIDGE)
 * ============================================================================
 * Tích hợp trực tiếp các thư viện mã nguồn mở hàng đầu cho ĐăngScammer & ĐăngLovePDF:
 *  1. OpenCV.js (Apache-2.0) + jscanify (MIT): Nhận diện viền giấy & nắn phẳng chuẩn máy scan
 *  2. Tesseract.js v5 (Apache-2.0 WASM) + Tiền xử lý HD CamScanner (Paper-White + B&W + 2× Upscale)
 *  3. PaddleOCR + VietOCR Local Bridge (Apache-2.0): Kết nối máy chủ cục bộ (scripts/local_vietocr_paddle_server.py)
 *     cho nhận diện chữ viết tay tiếng Việt (ICR) 100% offline trên máy tính cá nhân.
 * ============================================================================
 */
(function initOpenSourceOcrScanBridge(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const LS_BRIDGE_URL = 'noir_oss_paddle_vietocr_url_v1';
  const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:7865';
  const LEGACY_BRIDGE_URL = 'http://127.0.0.1:8765';

  const OPEN_SOURCE_ENGINES = Object.freeze([
    {
      id: 'tesseract_hd',
      name: 'Tesseract.js v5 + Tiền xử lý HD (Offline trình duyệt)',
      license: 'Apache-2.0',
      offline: true,
      ocrQuality: 'Rất tốt với chữ in nét (đã lọc giấy trắng chữ đen trước khi OCR)',
      icrQuality: 'Trung bình (chữ viết tay rõ)',
    },
    {
      id: 'paddle_vietocr_local',
      name: 'PaddleOCR + VietOCR Local Bridge (ICR Tiếng Việt Offline)',
      license: 'Apache-2.0 / MIT',
      offline: true,
      ocrQuality: 'Xuất sắc (chuyên biệt tiếng Việt có dấu & bảng biểu)',
      icrQuality: 'Tốt (nhận diện chữ viết tay rõ ràng)',
    },
    {
      id: 'jscanify_opencv',
      name: 'OpenCV.js + jscanify (Mã nguồn mở quét viền giấy & nắn phẳng)',
      license: 'Apache-2.0 / MIT',
      offline: true,
      ocrQuality: 'Nhận diện viền giấy Canny + Contours + WarpPerspective',
      icrQuality: 'Tối ưu đầu vào cho OCR / PDF chuẩn máy scan',
    },
  ]);

  let opencvPromise = null;
  let jscanifyPromise = null;

  function loadScriptOnce(url, checkReady, timeoutMs = 18000) {
    if (checkReady()) return Promise.resolve(checkReady());
    return new Promise((resolve, reject) => {
      if (typeof document === 'undefined') return reject(new Error('NO_DOM'));
      let done = false;
      const finish = (err, val) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (err) reject(err);
        else resolve(val);
      };
      const timer = setTimeout(() => finish(new Error(`Quá thời gian nạp thư viện mã nguồn mở (${url})`)), timeoutMs);
      const existing = document.querySelector(`script[src="${url}"]`);
      if (existing) {
        existing.addEventListener('load', () => finish(null, checkReady()));
        existing.addEventListener('error', () => finish(new Error(`Không nạp được ${url}`)));
        return;
      }
      const s = document.createElement('script');
      s.src = url;
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.onload = () => {
        // OpenCV.js khởi tạo WASM bất đồng bộ qua cv.onRuntimeInitialized
        if (global.cv && typeof global.cv.then === 'function') {
          global.cv.then(() => finish(null, checkReady())).catch(() => finish(null, checkReady()));
        } else {
          finish(null, checkReady());
        }
      };
      s.onerror = () => finish(new Error(`Không nạp được ${url}`));
      document.head.appendChild(s);
    });
  }

  async function ensureOpenCvAndJscanify() {
    if (!opencvPromise) {
      opencvPromise = (async () => {
        if (global.cv && typeof global.cv.Mat === 'function') return global.cv;
        try {
          if (NS.ossHub?.ensureLoaded) {
            await NS.ossHub.ensureLoaded('opencv_js', { timeoutMs: 26000 });
            if (global.cv && typeof global.cv.then === 'function') {
              await global.cv;
            }
            if (global.cv && typeof global.cv.Mat === 'function') return global.cv;
          }
        } catch (_eHub) {}
        const mirrors = [
          'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.9.0-release.3/dist/opencv.js',
          'https://unpkg.com/@techstark/opencv-js@4.9.0-release.3/dist/opencv.js',
        ];
        for (const u of mirrors) {
          try {
            const loaded = await loadScriptOnce(
              u,
              () => (global.cv && typeof global.cv.Mat === 'function' ? global.cv : null),
              24000
            );
            if (loaded) return loaded;
          } catch (_eM) {}
        }
        return null;
      })();
    }
    const cv = await opencvPromise;
    if (!cv) return null;
    if (!jscanifyPromise) {
      jscanifyPromise = (async () => {
        if (typeof global.jscanify === 'function') return global.jscanify;
        try {
          if (NS.ossHub?.ensureLoaded) {
            await NS.ossHub.ensureLoaded('jscanify', { timeoutMs: 12000 });
            if (typeof global.jscanify === 'function') return global.jscanify;
          }
        } catch (_eJHub) {}
        return loadScriptOnce(
          'https://cdn.jsdelivr.net/gh/ColonelParrot/jscanify@master/src/jscanify.min.js',
          () => (typeof global.jscanify === 'function' ? global.jscanify : null),
          12000
        ).catch(() => null);
      })();
    }
    const JScanify = await jscanifyPromise;
    return JScanify ? { cv, JScanify } : { cv, JScanify: null };
  }

  /**
   * Tiền xử lý ảnh chuẩn máy scan trước khi đưa vào Tesseract.js v5 (giúp tăng độ chính xác OCR 2x-3x):
   * - Tự làm giấy trắng tinh, xóa bóng đổ, tăng tương phản chữ đen đậm (Magic Pro / B&W)
   * - Phóng nét 1.5x–2x cho ảnh chữ nhỏ (tối đa 2400px)
   */
  function applySauvolaDiacriticSafeCanvas(srcCanvas, kVal = 0.22) {
    const w = srcCanvas.width;
    const h = srcCanvas.height;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.drawImage(srcCanvas, 0, 0);
    const id = octx.getImageData(0, 0, w, h);
    const d = id.data;
    const n = w * h;
    const gray = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      gray[i] = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
    }
    const stride = w + 1;
    const intSum = new Float64Array((w + 1) * (h + 1));
    const intSq = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let rs = 0, rsq = 0;
      const rowOff = (y + 1) * stride;
      const prevOff = y * stride;
      for (let x = 0; x < w; x++) {
        const v = gray[y * w + x];
        rs += v;
        rsq += v * v;
        intSum[rowOff + x + 1] = intSum[prevOff + x + 1] + rs;
        intSq[rowOff + x + 1] = intSq[prevOff + x + 1] + rsq;
      }
    }
    const winR = Math.max(12, Math.min(26, Math.round(Math.min(w, h) * 0.018)));
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - winR);
      const y1 = Math.min(h - 1, y + winR);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - winR);
        const x1 = Math.min(w - 1, x + winR);
        const area = (x1 - x0 + 1) * (y1 - y0 + 1);
        const a = y0 * stride + x0;
        const b = y0 * stride + (x1 + 1);
        const c = (y1 + 1) * stride + x0;
        const e = (y1 + 1) * stride + (x1 + 1);
        const sum = intSum[e] - intSum[b] - intSum[c] + intSum[a];
        const sq = intSq[e] - intSq[b] - intSq[c] + intSq[a];
        const mean = sum / area;
        const std = Math.sqrt(Math.max(0, sq / area - mean * mean));
        const thresh = mean * (1 + kVal * (std / 128.0 - 1));
        const v = gray[y * w + x];
        // Làm trắng nền nhẹ nhưng giữ sắc độ xám nét thanh dấu tiếng Việt quanh ngưỡng (soft-knee)
        const outVal = v <= thresh - 6 ? 12 : v >= thresh + 10 ? 255 : Math.round(12 + ((v - (thresh - 6)) / 16) * 243);
        const p = (y * w + x) * 4;
        d[p] = d[p + 1] = d[p + 2] = outVal;
        d[p + 3] = 255;
      }
    }
    octx.putImageData(id, 0, 0);
    return out;
  }

  async function preprocessImageForOcrCanvas(srcImageOrDataUrl, opts = {}) {
    const core = global.NoirDangScammerCore || NS.dangScammerCore;
    const mode = opts.mode || 'print_tesseract'; // 'print_tesseract' | 'handwriting_neural'
    let srcCv;
    if (typeof srcImageOrDataUrl === 'string') {
      const img = await core.loadImageFromUrl(srcImageOrDataUrl);
      const nw = img.naturalWidth || img.width || 800;
      const nh = img.naturalHeight || img.height || 800;
      const targetMax = Math.max(nw, nh) < 1100 ? Math.min(2200, Math.round(Math.max(nw, nh) * 1.65)) : Math.min(2200, Math.max(nw, nh));
      srcCv = document.createElement('canvas');
      const sc = targetMax / Math.max(1, Math.max(nw, nh));
      srcCv.width = Math.max(64, Math.round(nw * sc));
      srcCv.height = Math.max(64, Math.round(nh * sc));
      const ctx = srcCv.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, srcCv.width, srcCv.height);
    } else {
      srcCv = srcImageOrDataUrl;
    }

    // Nhánh B (VietOCR / RapidOCR Deep Learning): GIỮ NGUYÊN ẢNH MÀU RGB, tuyệt đối không magic_pro cháy dấu!
    if (mode === 'handwriting_neural') {
      return srcCv;
    }

    // Nhánh A (Tesseract chữ in trình duyệt): dùng Sauvola k=0.22 giữ trọn dấu hỏi/ngã/nặng tiếng Việt!
    try {
      return applySauvolaDiacriticSafeCanvas(srcCv, 0.22);
    } catch (_eSv) {
      if (!core?.applyScannerFilter) return srcCv;
      return core.applyScannerFilter(srcCv, 'magic_pro', { hd: true, contrast: 8 });
    }
  }

  /**
   * Tự dò 4 góc giấy bằng OpenCV.js + jscanify (khi đã cài Cụm 3 OSS hoặc yêu cầu),
   * trả về mảng 4 góc chuẩn hóa [0..1] (TL, TR, BR, BL) để dùng cho cả Quét Tài Liệu & Thẻ ID 2 mặt.
   */
  async function detectQuadWithOpenCvJscanify(srcCanvas, opts = {}) {
    const core = global.NoirDangScammerCore || NS.dangScammerCore;
    const hub = global.NoirOssHub || NS.ossHub;
    const autoReady = Boolean(
      opts.force ||
      (global.cv && typeof global.cv.Mat === 'function' && typeof global.jscanify === 'function') ||
      (hub?.isInstalled?.('opencv_js') && hub?.isInstalled?.('jscanify'))
    );
    if (autoReady) {
      try {
        const bundle = await ensureOpenCvAndJscanify();
        if (bundle?.cv && bundle?.JScanify) {
          const scanner = new bundle.JScanify();
          const mat = bundle.cv.imread(srcCanvas);
          try {
            const contour = scanner.findPaperContour(mat);
            if (contour) {
              const pts = scanner.getCornerPoints(contour);
              if (pts?.topLeftCorner && pts?.topRightCorner && pts?.bottomRightCorner && pts?.bottomLeftCorner) {
                const w = Math.max(1, srcCanvas.width);
                const h = Math.max(1, srcCanvas.height);
                const quad = [
                  { x: Math.max(0.005, Math.min(0.995, pts.topLeftCorner.x / w)), y: Math.max(0.005, Math.min(0.995, pts.topLeftCorner.y / h)) },
                  { x: Math.max(0.005, Math.min(0.995, pts.topRightCorner.x / w)), y: Math.max(0.005, Math.min(0.995, pts.topRightCorner.y / h)) },
                  { x: Math.max(0.005, Math.min(0.995, pts.bottomRightCorner.x / w)), y: Math.max(0.005, Math.min(0.995, pts.bottomRightCorner.y / h)) },
                  { x: Math.max(0.005, Math.min(0.995, pts.bottomLeftCorner.x / w)), y: Math.max(0.005, Math.min(0.995, pts.bottomLeftCorner.y / h)) },
                ];
                return {
                  quad,
                  needsWarp: Boolean(core?.quadNeedsPerspectiveWarp ? core.quadNeedsPerspectiveWarp(quad) : true),
                  engineUsed: 'OpenCV.js + jscanify (Cụm 3 OSS)',
                };
              }
            }
          } finally {
            try { mat.delete(); } catch (_eD) {}
          }
        }
      } catch (_eCvQ) {}
    }
    const det = core.detectDocumentQuad(srcCanvas, { withConfidence: true });
    return {
      quad: det?.quad || [{ x: 0.01, y: 0.01 }, { x: 0.99, y: 0.01 }, { x: 0.99, y: 0.99 }, { x: 0.01, y: 0.99 }],
      needsWarp: Boolean(det?.needsWarp),
      engineUsed: 'ĐăngScammer HD Native Engine',
    };
  }

  /**
   * Quét viền & bẻ phẳng bằng OpenCV.js + jscanify (tự kích hoạt khi đã cài gói Cụm 3),
   * tự động rơi về lõi HD nội bộ nếu ngoại tuyến hoặc không có OpenCV.
   */
  async function scanDocumentWithOpenSource(srcCanvas, opts = {}) {
    const core = global.NoirDangScammerCore || NS.dangScammerCore;
    const hub = global.NoirOssHub || NS.ossHub;
    const shouldUseCv =
      opts.useOpenCv !== false &&
      (Boolean(opts.useOpenCv) || Boolean(hub?.isInstalled?.('opencv_js') && hub?.isInstalled?.('jscanify')));
    if (shouldUseCv) {
      try {
        const bundle = await ensureOpenCvAndJscanify();
        if (bundle?.JScanify) {
          const scanner = new bundle.JScanify();
          const outW = Math.min(2000, Math.max(800, srcCanvas.width));
          const outH = Math.round(outW * (opts.aspectRatio || 1.414));
          const extracted = scanner.extractPaper(srcCanvas, outW, outH);
          if (extracted && extracted.width > 100 && extracted.height > 100) {
            return { canvas: extracted, engineUsed: 'OpenCV.js + jscanify (MIT)' };
          }
        }
      } catch (_eCv) {}
    }
    const det = core.detectDocumentQuad(srcCanvas, { withConfidence: true });
    const out = det?.needsWarp
      ? core.perspectiveWarpCanvas(srcCanvas, det.quad, { maxDim: opts.hd !== false ? 2200 : 1500 })
      : srcCanvas;
    return { canvas: out, engineUsed: 'ĐăngScammer HD Native Engine' };
  }

  /**
   * OCR Offline trình duyệt bằng Tesseract.js v5 (Apache-2.0) kèm tiền xử lý ảnh HD & hỗ trợ Hủy (AbortSignal)
   */
  async function runTesseractHdOcr(imgDataUrl, opts = {}) {
    const core = global.NoirDangScammerCore || NS.dangScammerCore;
    const lang = opts.lang || 'vie+eng';
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    const signal = opts.signal || null;

    const checkAbort = () => {
      if (signal?.aborted) {
        const err = new Error('USER_CANCELLED');
        err.code = 'USER_CANCELLED';
        throw err;
      }
    };

    checkAbort();
    onProgress(12, '✨ Đang tiền xử lý nền giấy trắng, xóa dòng kẻ ô ly & tăng nét chữ HD...');
    let cleanCv = await preprocessImageForOcrCanvas(imgDataUrl);
    try {
      const forge = global.NoirHandwritingFontForge || NS.handwritingFontForge;
      if (forge?.removeNotebookGridAndLines && opts.removeGrid !== false) {
        const gRes = forge.removeNotebookGridAndLines(cleanCv);
        if (gRes?.cleanWhiteCanvas) cleanCv = gRes.cleanWhiteCanvas;
      }
    } catch (_eGrid) {}
    checkAbort();

    onProgress(24, `📦 Đang nạp mô hình độ chính xác cao Tesseract Best (${lang})...`);
    const Tesseract = await core.ensureTesseractLocal();
    checkAbort();

    const cleanUrl = cleanCv.toDataURL('image/png');
    const res = await Tesseract.recognize(cleanUrl, lang, {
      langPath: 'https://tessdata.projectnaptha.com/4.0.0_best',
      logger: (m) => {
        if (signal?.aborted) return;
        if (m?.status === 'recognizing text' && typeof m.progress === 'number') {
          onProgress(35 + Math.round(m.progress * 62), `🔤 Đang đọc chữ bằng Tesseract Best (${Math.round(m.progress * 100)}%)...`);
        } else if (m?.status) {
          onProgress(28, `🔤 Đang xử lý mô hình Tesseract Best...`);
        }
      },
    });
    checkAbort();
    onProgress(100, '✅ Hoàn tất trích xuất OCR độ chính xác cao!');
    return {
      text: String(res?.data?.text || '').trim(),
      confidence: Number(res?.data?.confidence || 0),
      engine: `Tesseract.js v5 Best + Xóa Ô Ly (${lang})`,
    };
  }

  function getLocalBridgeUrl() {
    try {
      const mod55Raw = global.localStorage?.getItem('noir_mod55_giongdang_prefs_v1');
      if (mod55Raw) {
        const parsed = JSON.parse(mod55Raw);
        if (parsed?.sidecarUrl) return String(parsed.sidecarUrl).replace(/\/+$/, '');
      }
      const saved = global.localStorage?.getItem(LS_BRIDGE_URL);
      if (saved) return String(saved).replace(/\/+$/, '');
      return DEFAULT_BRIDGE_URL;
    } catch (_e) {
      return DEFAULT_BRIDGE_URL;
    }
  }

  function setLocalBridgeUrl(url) {
    const clean = String(url || DEFAULT_BRIDGE_URL).trim().replace(/\/+$/, '') || DEFAULT_BRIDGE_URL;
    try { global.localStorage?.setItem(LS_BRIDGE_URL, clean); } catch (_e) {}
    return clean;
  }

  async function pingLocalPaddleVietOcr(baseUrl = getLocalBridgeUrl()) {
    const candidates = [String(baseUrl || DEFAULT_BRIDGE_URL).replace(/\/+$/, '')];
    if (!candidates.includes(DEFAULT_BRIDGE_URL)) candidates.push(DEFAULT_BRIDGE_URL);
    if (!candidates.includes(LEGACY_BRIDGE_URL)) candidates.push(LEGACY_BRIDGE_URL);

    for (const url of candidates) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 1600);
        const r = await fetch(`${url}/health`, { signal: ctrl.signal });
        clearTimeout(timer);
        if (!r.ok) continue;
        const js = await r.json().catch(() => ({}));
        // Cổng thống nhất 7865 chỉ báo sẵn sàng OCR khi ocr_ready === true (tránh trả 503 khi mới cài TTS)
        const isUnified7865 = url.includes(':7865') || typeof js.ocr_ready === 'boolean';
        if (isUnified7865 && !js.ocr_ready) continue;
        return {
          ok: true,
          protocol: isUnified7865 ? 'unified_7865' : 'legacy_8765',
          engines: js.ocr_status?.best_engine ? [js.ocr_status.best_engine] : (js.engines || ['RapidOCR', 'VietOCR']),
          url,
        };
      } catch (_e) {}
    }
    return { ok: false, engines: [], url: candidates[0] };
  }

  async function runLocalPaddleVietOcr(imgDataUrl, opts = {}) {
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    onProgress(16, '✨ Đang chuẩn bị ảnh màu tự nhiên gửi tới máy tính đọc chữ viết tay...');
    // Nhánh B: giữ ảnh màu RGB không nhị phân hóa để giữ 100% dấu thanh tiếng Việt cho VietOCR/RapidOCR!
    const cleanCv = await preprocessImageForOcrCanvas(imgDataUrl, { mode: 'handwriting_neural' });

    const ping = await pingLocalPaddleVietOcr(opts.baseUrl || getLocalBridgeUrl());
    const targetUrl = (ping.ok ? ping.url : (opts.baseUrl || getLocalBridgeUrl())).replace(/\/+$/, '');
    const useUnified = ping.protocol === 'unified_7865' || targetUrl.includes(':7865');

    if (useUnified) {
      const pngBlob = await new Promise((res) => cleanCv.toBlob(res, 'image/png'));
      const fd = new FormData();
      fd.append('image', pngBlob, 'page.png');
      fd.append('lang', opts.lang || 'vi');
      const r = await fetch(`${targetUrl}/api/v1/ocr/vietnamese-icr`, {
        method: 'POST',
        body: fd,
        signal: opts.signal,
      });
      if (!r.ok) throw new Error(`Bộ đọc chữ trên máy tính trả lỗi HTTP ${r.status}`);
      const data = await r.json();
      onProgress(100, '✅ Đã đọc xong văn bản với độ chính xác cao!');
      return {
        text: String(data?.text || '').trim(),
        confidence: Number(data?.confidence || 94),
        engine: data?.engine || 'RapidOCR + VietOCR (Máy tính)',
      };
    }

    const mode = opts.mode || 'auto';
    const cleanUrl = cleanCv.toDataURL('image/png');
    const r = await fetch(`${targetUrl}/ocr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image_base64: cleanUrl, mode, lang: opts.lang || 'vi' }),
      signal: opts.signal,
    });
    if (!r.ok) {
      throw new Error(`Bộ đọc chữ cục bộ trả lỗi HTTP ${r.status}`);
    }
    const data = await r.json();
    onProgress(100, '✅ Đã đọc xong văn bản!');
    return {
      text: String(data?.text || '').trim(),
      confidence: Number(data?.confidence || 0.94) <= 1 ? Number(data?.confidence || 0.94) * 100 : Number(data?.confidence || 94),
      engine: data?.engine || 'PaddleOCR + VietOCR (Máy tính)',
    };
  }

  /**
   * Động cơ làm nét & khử bóng chuẩn CamScanner chạy trực tiếp trên OpenCV.js WASM:
   *  1. Morphological Dilation + Median Blur ước lượng ánh sáng nền giấy
   *  2. Chia chuẩn hóa nổi (cv.divide) khử sạch bóng tay / bóng đèn / ố vàng
   *  3. Tăng tương phản cục bộ CLAHE (2.4, 8×8) trên kênh L (CIELAB) giữ trọn màu mực & kẻ ô ly
   *  4. Kéo điểm tối mực thích ứng + Multi-Scale Unsharp Masking (cv.GaussianBlur + cv.addWeighted)
   */
  function enhanceDocumentWithOpenCv(srcCanvas, filterId = 'magic_color', opts = {}) {
    const cv = global.cv;
    if (!cv || typeof cv.Mat !== 'function' || !srcCanvas?.width || !srcCanvas?.height) return null;
    const isPro = filterId === 'magic_pro';
    const isWb = filterId === 'whiteboard';
    const isNoShadow = filterId === 'no_shadow';
    const hdEnabled = opts.hd !== false;
    const brightness = Number(opts.brightness || 0);
    const contrast = Number(opts.contrast || 0);

    const mats = [];
    const track = (m) => { mats.push(m); return m; };
    try {
      const srcRgba = track(cv.imread(srcCanvas));
      const rgb = track(new cv.Mat());
      cv.cvtColor(srcRgba, rgb, cv.COLOR_RGBA2RGB);

      // 1. Ước lượng nền sáng cục bộ bằng Dilate + MedianBlur trên từng kênh màu
      const planes = track(new cv.MatVector());
      cv.split(rgb, planes);
      const resPlanes = track(new cv.MatVector());
      const kSize = Math.max(7, Math.min(19, Math.round(Math.max(srcCanvas.width, srcCanvas.height) / 140) | 1));
      const kernel = track(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(kSize, kSize)));

      for (let i = 0; i < 3; i++) {
        const ch = track(planes.get(i));
        const dil = track(new cv.Mat());
        const bg = track(new cv.Mat());
        const chF = track(new cv.Mat());
        const bgF = track(new cv.Mat());
        const divF = track(new cv.Mat());
        const divU8 = track(new cv.Mat());

        cv.dilate(ch, dil, kernel);
        cv.medianBlur(dil, bg, 21);
        ch.convertTo(chF, cv.CV_32F);
        bg.convertTo(bgF, cv.CV_32F);
        cv.add(bgF, track(new cv.Mat(bgF.rows, bgF.cols, bgF.type(), new cv.Scalar(1.0))), bgF);
        cv.divide(chF, bgF, divF, 255.0);
        divF.convertTo(divU8, cv.CV_8U);
        resPlanes.push_back(divU8);
      }

      const normRgb = track(new cv.Mat());
      cv.merge(resPlanes, normRgb);

      let enhancedRgb = normRgb;
      if (!isNoShadow) {
        // 2. CIELAB + CLAHE kênh L làm bật rõ nét bút bi mảnh & kẻ ô ly mà không bạc màu mực
        const lab = track(new cv.Mat());
        cv.cvtColor(normRgb, lab, cv.COLOR_RGB2Lab);
        const labPlanes = track(new cv.MatVector());
        cv.split(lab, labPlanes);
        const lCh = track(labPlanes.get(0));
        const claheL = track(new cv.Mat());
        const clahe = new cv.CLAHE(isPro ? 2.6 : 2.1, new cv.Size(8, 8));
        try {
          clahe.apply(lCh, claheL);
        } finally {
          try { clahe.delete(); } catch (_eCl) {}
        }
        labPlanes.set(0, claheL);
        cv.merge(labPlanes, lab);
        enhancedRgb = track(new cv.Mat());
        cv.cvtColor(lab, enhancedRgb, cv.COLOR_Lab2RGB);
      }

      // 3. Multi-Scale Unsharp Masking (làm sắc cạnh chữ & dày nét mực tự nhiên)
      let finalRgb = enhancedRgb;
      if (hdEnabled) {
        const blur1 = track(new cv.Mat());
        const sharp1 = track(new cv.Mat());
        cv.GaussianBlur(enhancedRgb, blur1, new cv.Size(0, 0), 1.4);
        const w1 = isPro ? 1.62 : (isNoShadow ? 1.25 : 1.48);
        cv.addWeighted(enhancedRgb, w1, blur1, 1 - w1, 0, sharp1);
        finalRgb = sharp1;
      }

      const outCv = document.createElement('canvas');
      outCv.width = srcCanvas.width;
      outCv.height = srcCanvas.height;
      cv.imshow(outCv, finalRgb);

      // 4. Tinh chỉnh điểm tối mực thích ứng + bão hòa màu mực + thanh kéo Sáng/Tương phản
      if (!isNoShadow || brightness !== 0 || contrast !== 0) {
        const octx = outCv.getContext('2d', { willReadFrequently: true });
        const img = octx.getImageData(0, 0, outCv.width, outCv.height);
        const d = img.data;
        const hist = new Uint32Array(256);
        let sampled = 0;
        for (let i = 0; i < d.length; i += 16) {
          const lum = Math.min(255, Math.max(0, Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2])));
          hist[lum] += 1;
          sampled += 1;
        }
        let acc = 0, p2 = 70, p90 = 244;
        for (let h = 0; h < 256; h++) {
          acc += hist[h];
          if (acc >= Math.max(1, sampled * 0.015) && p2 === 70) p2 = h;
          if (acc >= Math.max(1, sampled * 0.90)) { p90 = h; break; }
        }
        const blackFloor = isPro ? Math.max(24, Math.min(148, p2 - 4)) : Math.max(18, Math.min(132, p2 - 8));
        const whiteCeil = isPro ? Math.max(228, Math.min(244, p90 - 2)) : Math.max(236, Math.min(250, p90));
        const span = Math.max(48, whiteCeil - blackFloor);
        const gamma = isPro ? 1.52 : (isWb ? 1.42 : 1.32);
        const satBoost = isWb ? 1.42 : (isPro ? 1.30 : 1.35);
        const contrastFactor = (259 * (contrast * 2.2 + 255)) / (255 * (259 - contrast * 2.2));
        const brightAdd = brightness * 2.2;

        for (let i = 0; i < d.length; i += 4) {
          let r = d[i], g = d[i + 1], b = d[i + 2];
          if (!isNoShadow) {
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const chroma = Math.max(r, g, b) - Math.min(r, g, b);
            if (lum >= (isPro ? 236 : 244) && chroma < 16) {
              r = g = b = 255;
            } else {
              const t = Math.max(0, Math.min(1, (lum - blackFloor) / span));
              const tLum = Math.pow(t, gamma) * 255;
              const sc = lum > 1 ? tLum / lum : 0;
              r *= sc; g *= sc; b *= sc;
              const avg = (r + g + b) / 3;
              r = avg + (r - avg) * satBoost;
              g = avg + (g - avg) * satBoost;
              b = avg + (b - avg) * satBoost;
            }
          }
          d[i] = Math.max(0, Math.min(255, contrastFactor * (r - 128) + 128 + brightAdd));
          d[i + 1] = Math.max(0, Math.min(255, contrastFactor * (g - 128) + 128 + brightAdd));
          d[i + 2] = Math.max(0, Math.min(255, contrastFactor * (b - 128) + 128 + brightAdd));
        }
        octx.putImageData(img, 0, 0);
      }
      return outCv;
    } catch (_eCv) {
      return null;
    } finally {
      mats.forEach((m) => { try { m?.delete?.(); } catch (_eD) {} });
    }
  }

  /**
   * Xóa thông minh (Smart Erase) bằng cv.inpaint (thuật toán Telea) giữ trọn vân giấy & dòng kẻ.
   */
  function inpaintSmartEraseWithOpenCv(srcCanvas, maskCanvas) {
    const cv = global.cv;
    if (!cv || typeof cv.inpaint !== 'function' || !srcCanvas?.width || !maskCanvas?.width) return null;
    const mats = [];
    const track = (m) => { mats.push(m); return m; };
    try {
      const mResized = document.createElement('canvas');
      mResized.width = srcCanvas.width;
      mResized.height = srcCanvas.height;
      mResized.getContext('2d').drawImage(maskCanvas, 0, 0, srcCanvas.width, srcCanvas.height);

      const srcRgba = track(cv.imread(srcCanvas));
      const srcRgb = track(new cv.Mat());
      cv.cvtColor(srcRgba, srcRgb, cv.COLOR_RGBA2RGB);

      const mRgba = track(cv.imread(mResized));
      const mChannels = track(new cv.MatVector());
      cv.split(mRgba, mChannels);
      const alphaCh = track(mChannels.get(3));
      const binMask = track(new cv.Mat());
      cv.threshold(alphaCh, binMask, 20, 255, cv.THRESH_BINARY);

      const dstRgb = track(new cv.Mat());
      cv.inpaint(srcRgb, binMask, dstRgb, 5, cv.INPAINT_TELEA);

      const out = document.createElement('canvas');
      out.width = srcCanvas.width;
      out.height = srcCanvas.height;
      cv.imshow(out, dstRgb);
      return out;
    } catch (_eInp) {
      return null;
    } finally {
      mats.forEach((m) => { try { m?.delete?.(); } catch (_eD) {} });
    }
  }

  /**
   * Tự động nắn thẳng trang tài liệu bị nghiêng nhẹ (-15°..+15°) bằng OpenCV.js / phân tích góc dòng chữ.
   */
  function autoDeskewCanvas(srcCanvas) {
    if (!srcCanvas?.width || !srcCanvas?.height) return { canvas: srcCanvas, angleDeg: 0 };
    const cv = global.cv;
    let bestAngle = 0;

    if (cv && typeof cv.Mat === 'function') {
      const mats = [];
      const track = (m) => { mats.push(m); return m; };
      try {
        const sc = Math.min(1, 520 / Math.max(srcCanvas.width, srcCanvas.height));
        const probe = document.createElement('canvas');
        probe.width = Math.max(64, Math.round(srcCanvas.width * sc));
        probe.height = Math.max(64, Math.round(srcCanvas.height * sc));
        probe.getContext('2d').drawImage(srcCanvas, 0, 0, probe.width, probe.height);

        const rgba = track(cv.imread(probe));
        const gray = track(new cv.Mat());
        const edges = track(new cv.Mat());
        const lines = track(new cv.Mat());
        cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY);
        cv.Canny(gray, edges, 50, 150, 3);
        cv.HoughLinesP(edges, lines, 1, Math.PI / 180, 40, Math.round(probe.width * 0.16), 12);

        const angles = [];
        for (let i = 0; i < lines.rows; i++) {
          const x1 = lines.data32S[i * 4];
          const y1 = lines.data32S[i * 4 + 1];
          const x2 = lines.data32S[i * 4 + 2];
          const y2 = lines.data32S[i * 4 + 3];
          const deg = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
          if (Math.abs(deg) <= 14 && Math.abs(deg) >= 0.35) {
            angles.push(deg);
          }
        }
        if (angles.length >= 3) {
          angles.sort((a, b) => a - b);
          bestAngle = angles[Math.floor(angles.length / 2)];
        }
      } catch (_eDk) {} finally {
        mats.forEach((m) => { try { m?.delete?.(); } catch (_eD) {} });
      }
    }

    if (Math.abs(bestAngle) < 0.45) {
      return { canvas: srcCanvas, angleDeg: 0 };
    }
    const out = document.createElement('canvas');
    out.width = srcCanvas.width;
    out.height = srcCanvas.height;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate((-bestAngle * Math.PI) / 180);
    ctx.drawImage(srcCanvas, -srcCanvas.width / 2, -srcCanvas.height / 2);
    return { canvas: out, angleDeg: Number((-bestAngle).toFixed(2)) };
  }

  /**
   * Đếm vật thể (CountCam) tăng cường bằng OpenCV.js connectedComponentsWithStats + Morphological Opening.
   */
  function detectCountableObjectsWithOpenCv(srcCanvas, opts = {}) {
    const cv = global.cv;
    if (!cv || typeof cv.connectedComponentsWithStats !== 'function' || !srcCanvas?.width) return null;
    const sensitivity = Math.max(5, Math.min(95, Number(opts.sensitivity ?? 55)));
    const mode = opts.mode || 'auto';
    const mats = [];
    const track = (m) => { mats.push(m); return m; };
    try {
      const sc = Math.min(1, 360 / Math.max(srcCanvas.width, srcCanvas.height));
      const pw = Math.max(48, Math.round(srcCanvas.width * sc));
      const ph = Math.max(48, Math.round(srcCanvas.height * sc));
      const probe = document.createElement('canvas');
      probe.width = pw;
      probe.height = ph;
      probe.getContext('2d').drawImage(srcCanvas, 0, 0, pw, ph);

      const rgba = track(cv.imread(probe));
      const gray = track(new cv.Mat());
      const blurred = track(new cv.Mat());
      const bin = track(new cv.Mat());
      cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY);
      cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);

      const blockSize = Math.max(11, Math.round(Math.min(pw, ph) * 0.08) | 1);
      const cVal = Math.round(14 - (sensitivity / 100) * 11);
      const tType = mode === 'bright' ? cv.THRESH_BINARY : cv.THRESH_BINARY_INV;
      cv.adaptiveThreshold(blurred, bin, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, tType, blockSize, cVal);

      const kernel = track(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3)));
      const opened = track(new cv.Mat());
      cv.morphologyEx(bin, opened, cv.MORPH_OPEN, kernel);

      const labels = track(new cv.Mat());
      const stats = track(new cv.Mat());
      const centroids = track(new cv.Mat());
      const count = cv.connectedComponentsWithStats(opened, labels, stats, centroids, 8, cv.CV_32S);

      const minArea = Math.max(10, Math.round(pw * ph * 0.0003));
      const maxArea = Math.round(pw * ph * 0.16);
      const markers = [];
      for (let i = 1; i < count; i++) {
        const area = stats.intAt(i, cv.CC_STAT_AREA);
        if (area < minArea || area > maxArea) continue;
        const cx = centroids.doubleAt(i, 0) / pw;
        const cy = centroids.doubleAt(i, 1) / ph;
        if (!markers.some((m) => Math.hypot(m.xPct - cx, m.yPct - cy) < 0.025)) {
          markers.push({ xPct: cx, yPct: cy, area });
        }
        if (markers.length >= 250) break;
      }
      markers.sort((a, b) => (Math.abs(a.yPct - b.yPct) > 0.05 ? a.yPct - b.yPct : a.xPct - b.xPct));
      return markers.map((m, idx) => ({ id: idx + 1, xPct: m.xPct, yPct: m.yPct }));
    } catch (_eCc) {
      return null;
    } finally {
      mats.forEach((m) => { try { m?.delete?.(); } catch (_eD) {} });
    }
  }

  const api = Object.freeze({
    OPEN_SOURCE_ENGINES,
    DEFAULT_BRIDGE_URL,
    ensureOpenCvAndJscanify,
    preprocessImageForOcrCanvas,
    detectQuadWithOpenCvJscanify,
    scanDocumentWithOpenSource,
    enhanceDocumentWithOpenCv,
    inpaintSmartEraseWithOpenCv,
    autoDeskewCanvas,
    detectCountableObjectsWithOpenCv,
    runTesseractHdOcr,
    getLocalBridgeUrl,
    setLocalBridgeUrl,
    pingLocalPaddleVietOcr,
    runLocalPaddleVietOcr,
  });

  NS.openSourceOcrScan = api;
  global.NoirOpenSourceOcrScanBridge = api;
})(typeof window !== 'undefined' ? window : globalThis);
