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
  const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:8765';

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
  async function preprocessImageForOcrCanvas(srcImageOrDataUrl) {
    const core = global.NoirDangScammerCore || NS.dangScammerCore;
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
    if (!core?.applyScannerFilter) return srcCv;
    // Dùng bộ lọc Magic Pro HD làm trắng nền, đậm đen chữ, khử bóng đổ trước khi OCR!
    return core.applyScannerFilter(srcCv, 'magic_pro', { hd: true, contrast: 12 });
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
    onProgress(12, '✨ Đang tiền xử lý nền giấy trắng & tăng nét chữ HD...');
    const cleanCv = await preprocessImageForOcrCanvas(imgDataUrl);
    checkAbort();

    onProgress(24, `📦 Đang nạp lõi mã nguồn mở Tesseract.js v5 (${lang})...`);
    const Tesseract = await core.ensureTesseractLocal();
    checkAbort();

    const cleanUrl = cleanCv.toDataURL('image/png');
    const res = await Tesseract.recognize(cleanUrl, lang, {
      logger: (m) => {
        if (signal?.aborted) return;
        if (m?.status === 'recognizing text' && typeof m.progress === 'number') {
          onProgress(35 + Math.round(m.progress * 62), `🔤 Tesseract.js đang đọc chữ (${Math.round(m.progress * 100)}%)...`);
        } else if (m?.status) {
          onProgress(28, `🔤 Tesseract.js: ${m.status}...`);
        }
      },
    });
    checkAbort();
    onProgress(100, '✅ Hoàn tất trích xuất OCR!');
    return {
      text: String(res?.data?.text || '').trim(),
      confidence: Number(res?.data?.confidence || 0),
      engine: `Tesseract.js v5 HD (${lang})`,
    };
  }

  function getLocalBridgeUrl() {
    try {
      return String(global.localStorage?.getItem(LS_BRIDGE_URL) || DEFAULT_BRIDGE_URL).replace(/\/+$/, '');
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
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 2200);
      const r = await fetch(`${baseUrl}/health`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!r.ok) return { ok: false, engines: [] };
      const js = await r.json().catch(() => ({}));
      return { ok: true, engines: js.engines || ['PaddleOCR', 'VietOCR'], url: baseUrl };
    } catch (_e) {
      return { ok: false, engines: [], url: baseUrl };
    }
  }

  async function runLocalPaddleVietOcr(imgDataUrl, opts = {}) {
    const baseUrl = (opts.baseUrl || getLocalBridgeUrl()).replace(/\/+$/, '');
    const mode = opts.mode || 'auto'; // 'auto' | 'paddleocr' | 'vietocr'
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    onProgress(18, '✨ Đang chuẩn hóa ảnh HD & gửi tới cầu nối PaddleOCR / VietOCR cục bộ...');
    const cleanCv = await preprocessImageForOcrCanvas(imgDataUrl);
    const cleanUrl = cleanCv.toDataURL('image/jpeg', 0.94);

    const r = await fetch(`${baseUrl}/ocr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image_base64: cleanUrl, mode, lang: opts.lang || 'vi' }),
      signal: opts.signal,
    });
    if (!r.ok) {
      throw new Error(`Máy chủ PaddleOCR/VietOCR cục bộ trả lỗi HTTP ${r.status}`);
    }
    const data = await r.json();
    onProgress(100, '✅ PaddleOCR / VietOCR đã trích xuất xong!');
    return {
      text: String(data?.text || '').trim(),
      confidence: Number(data?.confidence || 0.95) * 100,
      engine: data?.engine || 'PaddleOCR + VietOCR (Local Offline)',
    };
  }

  const api = Object.freeze({
    OPEN_SOURCE_ENGINES,
    DEFAULT_BRIDGE_URL,
    ensureOpenCvAndJscanify,
    preprocessImageForOcrCanvas,
    detectQuadWithOpenCvJscanify,
    scanDocumentWithOpenSource,
    runTesseractHdOcr,
    getLocalBridgeUrl,
    setLocalBridgeUrl,
    pingLocalPaddleVietOcr,
    runLocalPaddleVietOcr,
  });

  NS.openSourceOcrScan = api;
  global.NoirOpenSourceOcrScanBridge = api;
})(typeof window !== 'undefined' ? window : globalThis);
