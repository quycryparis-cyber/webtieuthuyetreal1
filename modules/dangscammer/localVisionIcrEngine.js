/**
 * ============================================================================
 * 👁️ LOCAL VISION ICR & OCR ENGINE (100% CODE + CV + OSS — ZERO AI REQUIRED!)
 * File: modules/dangscammer/localVisionIcrEngine.js
 * ============================================================================
 * Xử lý ảnh chữ viết tay / trang vở ô ly / bảng biểu hoàn toàn bằng mã nguồn &
 * công cụ mã nguồn mở tích hợp (KHÔNG đẩy thẳng ảnh thô lên AI!):
 *   1. Tiền xử lý ĐăngScammer (bẻ phẳng 4 góc + Magic Pro khử bóng đổ)
 *   2. Xóa sạch lưới ô ly / kẻ ngang / lề đỏ bằng HandwritingFontForge / OpenCV
 *   3. Phân đoạn từng dòng chữ (Horizontal Ink Projection) + phóng nét 2×
 *   4. Nhận diện đa lõi mã nguồn mở:
 *      - Lõi 1: Tự phát hiện máy chủ cục bộ PaddleOCR + VietOCR (127.0.0.1:8765)
 *      - Lõi 2: Transformers.js TrOCR ONNX (Xenova/trocr-small-handwritten, WebGPU/WASM)
 *      - Lõi 3: Tesseract.js v5 Line-by-Line (PSM 7) + Hậu xử lý chính tả & bảng số Việt
 * ============================================================================
 */
(function initLocalVisionIcrEngine(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  let trocrPipelinePromise = null;

  function yieldFrame() {
    return new Promise((r) => setTimeout(r, 0));
  }

  /**
   * Tiền xử lý chuyên sâu cho ảnh viết tay trên vở ô ly / giấy kiểm tra:
   * Bẻ phẳng -> Lọc Magic Pro -> Xóa sạch đường kẻ ô ly & lề đỏ -> Phóng nét 1.75x
   */
  async function preprocessHandwritingForIcr(inputSource, opts = {}) {
    const core = global.NoirDangScammerCore || NS.dangScammerCore;
    const forge = global.NoirHandwritingFontForge || NS.handwritingFontForge;
    const pipeline = global.NoirOcrPipeline || NS.ocrPipeline;

    let rawCv = null;
    if (typeof HTMLCanvasElement !== 'undefined' && inputSource instanceof HTMLCanvasElement) {
      rawCv = inputSource;
    } else if (typeof inputSource === 'string' && core?.loadImageFromUrl) {
      const img = await core.loadImageFromUrl(inputSource);
      const nw = img.naturalWidth || img.width || 900;
      const nh = img.naturalHeight || img.height || 1200;
      // E03: Tự động downscale ảnh > 16MP xuống tối đa 2048px chiều lớn để bảo vệ RAM
      const mp = (nw * nh) / 1e6;
      const maxCap = mp > 16 ? 2048 : 2200;
      const maxDim = Math.max(1400, Math.min(maxCap, Math.round(Math.max(nw, nh) * (Math.max(nw, nh) < 1100 ? 1.65 : 1))));
      const sc = maxDim / Math.max(1, Math.max(nw, nh));
      rawCv = document.createElement('canvas');
      rawCv.width = Math.max(64, Math.round(nw * sc));
      rawCv.height = Math.max(64, Math.round(nh * sc));
      const ctx = rawCv.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, rawCv.width, rawCv.height);
    } else if ((typeof File !== 'undefined' && inputSource instanceof File) || (typeof Blob !== 'undefined' && inputSource instanceof Blob)) {
      const objUrl = URL.createObjectURL(inputSource);
      try {
        return await preprocessHandwritingForIcr(objUrl, opts);
      } finally {
        try { URL.revokeObjectURL(objUrl); } catch (_e) {}
      }
    }

    if (!rawCv) throw new Error('Không thể đọc ảnh đầu vào cho bộ nhận diện thị giác.');

    let gatekeeper = null;
    if (pipeline?.analyzeImageGatekeeper) {
      try { gatekeeper = await pipeline.analyzeImageGatekeeper(rawCv); } catch (_eGk) {}
    }

    let stepCv = rawCv;
    let stepsLog = [];
    if (forge?.preprocessViaDangScammer && opts.skipDewarp !== true) {
      const pre = forge.preprocessViaDangScammer(rawCv, { filterId: 'magic_pro', maxDim: 1800 });
      stepCv = pre.canvas || rawCv;
      stepsLog.push(pre.engineUsed);
    } else if (core?.applyScannerFilter) {
      stepCv = core.applyScannerFilter(rawCv, 'magic_pro', { hd: true, contrast: 12 });
      stepsLog.push('ĐăngScammer Magic Pro HD');
    }

    // Ưu tiên Protected Grid Eraser (cứu điểm giao M_grid & lề đỏ CIELAB)
    if (pipeline?.eraseNotebookGridProtected && opts.removeGrid !== false) {
      const prot = await pipeline.eraseNotebookGridProtected(stepCv, { eraseGrid: true, maxDim: 1920 });
      stepsLog.push(`${prot.gridEngine} (lọc bảo vệ ${prot.gridRemovedCount}px ô ly)`);
      return {
        cleanWhiteCanvas: prot.canvas,
        cleanAlphaCanvas: prot.canvas,
        inkMask: null,
        previewUrl: prot.previewUrl,
        gridRemovedCount: prot.gridRemovedCount,
        gatekeeper,
        stepsLog,
      };
    }

    if (forge?.removeNotebookGridAndLines && opts.removeGrid !== false) {
      const gridRes = forge.removeNotebookGridAndLines(stepCv);
      stepsLog.push(`${gridRes.gridEngine} (đã lọc ${gridRes.gridRemovedCount} điểm ô ly)`);
      return {
        cleanWhiteCanvas: gridRes.cleanWhiteCanvas,
        cleanAlphaCanvas: gridRes.cleanAlphaCanvas,
        inkMask: gridRes.inkMask,
        previewUrl: gridRes.previewCleanWhiteUrl,
        gridRemovedCount: gridRes.gridRemovedCount,
        gatekeeper,
        stepsLog,
      };
    }

    return {
      cleanWhiteCanvas: stepCv,
      cleanAlphaCanvas: stepCv,
      inkMask: null,
      previewUrl: stepCv.toDataURL('image/jpeg', 0.9),
      gridRemovedCount: 0,
      gatekeeper,
      stepsLog,
    };
  }

  /**
   * Phân đoạn từng dòng chữ viết tay từ ảnh đã xóa sạch ô ly bằng Horizontal Ink Projection.
   * Trả về mảng các dòng { canvas, y0, y1, x0, x1, hasColumns } có đệm lề trắng sạch & phóng nét 2x.
   */
  function segmentHandwrittenLines(cleanWhiteCanvas, inkMask = null) {
    const W = cleanWhiteCanvas.width;
    const H = cleanWhiteCanvas.height;
    const ctx = cleanWhiteCanvas.getContext('2d', { willReadFrequently: true });
    const d = ctx.getImageData(0, 0, W, H).data;

    const rowCounts = new Uint32Array(H);
    for (let y = 0; y < H; y++) {
      let c = 0;
      const rowOff = y * W;
      for (let x = 0; x < W; x++) {
        const isInk = inkMask
          ? inkMask[rowOff + x] === 1
          : (0.299 * d[(rowOff + x) * 4] + 0.587 * d[(rowOff + x) * 4 + 1] + 0.114 * d[(rowOff + x) * 4 + 2]) < 195;
        if (isInk) c++;
      }
      rowCounts[y] = c;
    }

    const rowThresh = Math.max(4, Math.round(W * 0.0055));
    const rawBands = [];
    let inBand = false;
    let startY = 0;
    for (let y = 0; y < H; y++) {
      if (rowCounts[y] >= rowThresh) {
        if (!inBand) { inBand = true; startY = y; }
      } else if (inBand) {
        inBand = false;
        if (y - startY >= 8) rawBands.push({ y0: startY, y1: y });
      }
    }
    if (inBand && H - startY >= 8) rawBands.push({ y0: startY, y1: H - 1 });

    // Gộp các dải dấu tiếng Việt (dấu sắc/hỏi/nặng/mũ) nằm sát thân chữ (< 7px)
    const mergedBands = [];
    for (const b of rawBands) {
      const prev = mergedBands[mergedBands.length - 1];
      if (prev && b.y0 - prev.y1 <= Math.max(6, Math.round(H * 0.0045)) && (b.y1 - prev.y0) < H * 0.12) {
        prev.y1 = b.y1;
      } else {
        mergedBands.push({ ...b });
      }
    }

    const lines = [];
    const pad = 12;
    for (const band of mergedBands) {
      if (band.y1 - band.y0 < 10) continue;
      // Tìm biên trái/phải thực sự của dòng chữ
      let minX = W, maxX = 0;
      for (let y = band.y0; y <= band.y1; y++) {
        const rowOff = y * W;
        for (let x = 0; x < W; x++) {
          const isInk = inkMask
            ? inkMask[rowOff + x] === 1
            : (0.299 * d[(rowOff + x) * 4] + 0.587 * d[(rowOff + x) * 4 + 1] + 0.114 * d[(rowOff + x) * 4 + 2]) < 195;
          if (isInk) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
          }
        }
      }
      if (maxX <= minX + 6) continue;
      const sx = Math.max(0, minX - 6);
      const sy = Math.max(0, band.y0 - 4);
      const sw = Math.min(W - sx, maxX - minX + 12);
      const sh = Math.min(H - sy, band.y1 - band.y0 + 8);
      const scale = sh < 44 ? 2 : 1.5;

      const lineCv = document.createElement('canvas');
      lineCv.width = Math.round(sw * scale) + pad * 2;
      lineCv.height = Math.round(sh * scale) + pad * 2;
      const lctx = lineCv.getContext('2d');
      lctx.fillStyle = '#ffffff';
      lctx.fillRect(0, 0, lineCv.width, lineCv.height);
      lctx.imageSmoothingEnabled = true;
      lctx.imageSmoothingQuality = 'high';
      lctx.drawImage(cleanWhiteCanvas, sx, sy, sw, sh, pad, pad, Math.round(sw * scale), Math.round(sh * scale));

      lines.push({ canvas: lineCv, x0: sx, y0: sy, x1: sx + sw, y1: sy + sh });
    }

    return lines;
  }

  /**
   * Hậu xử lý thuần Code làm sạch kết quả OCR/ICR chữ viết tay tiếng Việt & bảng công thức:
   * - Xóa ký tự rác thừa do ô ly sót lại (`| | |`, `___`, `~~~`)
   * - Chuẩn hóa khoảng trắng, số thập phân Việt (`65,95`), mã câu trắc nghiệm (`1b 2a...`)
   */
  function postProcessHandwrittenText(rawText) {
    return String(rawText || '')
      .replace(/[|~`^_]{2,}/g, ' ')
      .replace(/^\s*[|._\-—]+\s*$/gm, '')
      .replace(/(\d)\s*,\s*(\d)/g, '$1,$2')
      .replace(/[ \t]{2,}/g, '  ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  /**
   * Khởi tạo bộ đọc Deep Learning TrOCR ONNX trên trình duyệt qua @huggingface/transformers (tải lười khi bật chế độ Deep ICR)
   */
  async function ensureTrOcrPipeline(onProgress) {
    if (trocrPipelinePromise) return trocrPipelinePromise;
    trocrPipelinePromise = (async () => {
      const hub = global.NoirOssHub || NS.ossHub;
      if (!global.transformers && hub?.ensureLoaded) {
        onProgress?.(22, '📦 Đang nạp lõi Transformers.js (ONNX WebGPU/WASM)...');
        await hub.ensureLoaded('transformers_js', { timeoutMs: 22000 });
      }
      const tf = global.transformers || global.Transformers;
      if (!tf?.pipeline) {
        throw new Error('Trình duyệt chưa nạp được Transformers.js ONNX.');
      }
      // E02: Ép single-thread WASM khi thiếu crossOriginIsolated (SharedArrayBuffer không bật trên static host)
      try {
        if (!global.crossOriginIsolated && tf.env?.backends?.onnx?.wasm) {
          tf.env.backends.onnx.wasm.numThreads = 1;
        }
      } catch (_eWasm) {}
      onProgress?.(36, '🧠 Đang tải mô hình TrOCR chữ viết tay cục bộ (chỉ tải 1 lần, lần sau chạy Offline)...');
      const pipe = await tf.pipeline('image-to-text', 'Xenova/trocr-small-handwritten', {
        progress_callback: (p) => {
          if (p && typeof p.progress === 'number') {
            onProgress?.(36 + Math.round(p.progress * 0.25), `🧠 Đang tải mô hình TrOCR ONNX (${Math.round(p.progress)}%)...`);
          }
        },
      });
      return pipe;
    })();
    try {
      return await trocrPipelinePromise;
    } catch (err) {
      trocrPipelinePromise = null;
      throw err;
    }
  }

  /**
   * ĐỘNG CƠ ICR / OCR CHỮ VIẾT TAY THUẦN CODE + OSS (0 GỌI AI CLOUD!)
   * opts: {
   *   engineMode: 'auto' | 'tesseract_line' | 'trocr_onnx' | 'local_vietocr',
   *   lang: 'vie+eng',
   *   signal: AbortSignal,
   *   onProgress: (pct, msg) => void
   * }
   */
  async function recognizeHandwritingLocally(inputSource, opts = {}) {
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    const signal = opts.signal || null;
    const engineMode = opts.engineMode || 'auto';
    // SRS Rule: mặc định chỉ dùng Tiếng Việt ('vie') để chặn triệt để nhiễu ảo giác chữ Anh ('Cheese', 'easing')!
    const lang = opts.lang || 'vie';
    const post = global.NoirViSpellViterbi || NS.viSpellViterbi;
    const finalizeWithViterbi = (rawTxt, wordConfMap = {}) => {
      const cleanRaw = postProcessHandwrittenText(rawTxt);
      if (post?.processOcrText) {
        const res = post.processOcrText(cleanRaw, { wordConfidences: wordConfMap });
        return { text: res.text || cleanRaw, tokens: res.tokens || [], lowConfidenceCount: res.lowConfidenceCount || 0 };
      }
      return { text: cleanRaw, tokens: [], lowConfidenceCount: 0 };
    };
    const checkAbort = () => {
      if (signal?.aborted) throw new Error('USER_CANCELLED');
    };

    checkAbort();
    onProgress(8, '📷 Bước 1/4: Chuyển qua ĐăngScammer bẻ phẳng & xóa sạch lưới ô ly...');
    await yieldFrame();
    const prep = await preprocessHandwritingForIcr(inputSource, {
      removeGrid: opts.removeGrid !== false,
      skipDewarp: opts.skipDewarp === true,
    });
    checkAbort();

    // 1. Ưu tiên máy chủ cục bộ VietOCR + PaddleOCR (cổng thống nhất 7865 từ Mo_Giong_Dang_Local_GPU.bat hoặc 8765)
    const ossBridge = global.NoirOssOcrScanBridge || NS.ossOcrBridge;
    const unifiedSidecarUrl = (() => {
      try {
        const raw = global.localStorage?.getItem('noir_mod55_giongdang_prefs_v1') || global.localStorage?.getItem('mod55_giongdang_prefs_v1');
        if (raw) return String(JSON.parse(raw).sidecarUrl || 'http://127.0.0.1:7865').replace(/\/+$/, '');
      } catch (_e) {}
      return 'http://127.0.0.1:7865';
    })();

    if (engineMode === 'auto' || engineMode === 'local_vietocr') {
      // 1a. Thử cổng thống nhất 7865 (VietOCR vgg_transformer + RapidOCR/PaddleOCR)
      try {
        const probeCtrl = new AbortController();
        const pt = setTimeout(() => probeCtrl.abort(), 1400);
        const hRes = await fetch(`${unifiedSidecarUrl}/health`, { signal: probeCtrl.signal });
        clearTimeout(pt);
        if (hRes.ok) {
          const hJson = await hRes.json().catch(() => ({}));
          if (hJson?.ocr_ready) {
            onProgress(35, '🚀 Đang gửi ảnh rõ nét tới máy tính để đọc chữ viết tay chính xác cao...');
            const neuralCanvas = prep.warpedColorCanvas || prep.deskewedCanvas || prep.cleanWhiteCanvas;
            const imgBlob = await new Promise((res) => neuralCanvas.toBlob(res, 'image/png'));
            const fd = new FormData();
            fd.append('image', imgBlob, 'page.png');
            fd.append('lang', 'vi');
            const ocrRes = await fetch(`${unifiedSidecarUrl}/api/v1/ocr/vietnamese-icr`, {
              method: 'POST',
              body: fd,
              signal,
            });
            if (ocrRes.ok) {
              const oj = await ocrRes.json();
              if (oj?.ok && oj?.text) {
                const vRes = finalizeWithViterbi(oj.text);
                onProgress(100, '✅ Hoàn tất nhận diện chữ viết tay bằng VietOCR + PaddleOCR Local!');
                return {
                  text: vRes.text,
                  tokens: vRes.tokens,
                  lowConfidenceCount: vRes.lowConfidenceCount,
                  gatekeeper: prep.gatekeeper,
                  confidence: Number(oj.confidence || 95),
                  engineUsed: oj.engine || 'VietOCR + PaddleOCR Local (95%+)',
                  lineCount: String(oj.text).split('\n').filter(Boolean).length,
                  preprocessedPreviewUrl: prep.previewUrl,
                  gridRemovedCount: prep.gridRemovedCount,
                  stepsLog: prep.stepsLog,
                };
              }
            }
          }
        }
      } catch (_eUni) {}

      // 1b. Dự phòng cổng 8765 cũ nếu người dùng chạy script bridge riêng
      if (ossBridge?.pingLocalPaddleVietOcr) {
        const ping = await ossBridge.pingLocalPaddleVietOcr().catch(() => ({ ok: false }));
        if (ping?.ok) {
          onProgress(35, '🚀 Phát hiện máy chủ VietOCR + PaddleOCR trên máy — đang nhận diện Offline...');
          const localRes = await ossBridge.runLocalPaddleVietOcr(prep.cleanWhiteCanvas.toDataURL('image/png'), {
            mode: 'vietocr',
            lang: 'vi',
            signal,
            onProgress,
          });
          return {
            text: postProcessHandwrittenText(localRes.text),
            confidence: localRes.confidence || 92,
            engineUsed: localRes.engine || 'VietOCR + PaddleOCR Local (Offline)',
            lineCount: (localRes.text || '').split('\n').filter(Boolean).length,
            preprocessedPreviewUrl: prep.previewUrl,
            gridRemovedCount: prep.gridRemovedCount,
            stepsLog: prep.stepsLog,
          };
        }
      }
    }

    onProgress(24, '✂️ Bước 2/4: Đang cắt từng dòng chữ viết tay bằng Thị giác Máy tính...');
    await yieldFrame();
    const lines = segmentHandwrittenLines(prep.cleanWhiteCanvas, prep.inkMask);
    checkAbort();

    // 2. Chế độ Deep Learning TrOCR ONNX ngay trên trình duyệt (khi người dùng chọn trocr_onnx)
    if (engineMode === 'trocr_onnx') {
      try {
        const pipe = await ensureTrOcrPipeline(onProgress);
        checkAbort();
        const targetLines = lines.length ? lines.slice(0, 40) : [{ canvas: prep.cleanWhiteCanvas }];
        const outLines = [];
        for (let i = 0; i < targetLines.length; i++) {
          checkAbort();
          onProgress(62 + Math.round(((i + 1) / targetLines.length) * 34), `🧠 TrOCR ONNX đang đọc dòng ${i + 1}/${targetLines.length}...`);
          const res = await pipe(targetLines[i].canvas.toDataURL('image/png'));
          const txt = String(res?.[0]?.generated_text || '').trim();
          if (txt) outLines.push(txt);
        }
        onProgress(100, '✅ Hoàn tất đọc chữ viết tay bằng TrOCR ONNX cục bộ!');
        return {
          text: postProcessHandwrittenText(outLines.join('\n')),
          confidence: 84,
          engineUsed: 'OpenCV Grid Eraser + Transformers.js TrOCR ONNX (WebGPU/WASM)',
          lineCount: targetLines.length,
          preprocessedPreviewUrl: prep.previewUrl,
          gridRemovedCount: prep.gridRemovedCount,
          stepsLog: prep.stepsLog,
        };
      } catch (errTr) {
        if (errTr?.message === 'USER_CANCELLED') throw errTr;
        // Nếu mạng chặn tải model ONNX -> tự động dự phòng sang Tesseract Line-by-Line bên dưới
      }
    }

    // 3. Chế độ Tesseract.js v5 Line-by-Line (PSM 7 cho từng dòng đã xóa ô ly + PSM 6 toàn trang sạch)
    const core = global.NoirDangScammerCore || NS.dangScammerCore;
    if (!core?.ensureTesseractLocal) {
      throw new Error('Không tìm thấy bộ đọc chữ cục bộ Tesseract.js.');
    }
    onProgress(32, `📦 Bước 3/4: Đang khởi tạo bộ đọc chữ nội bộ (${lang}) cho ${lines.length || 1} dòng...`);
    const Tesseract = await core.ensureTesseractLocal();
    checkAbort();

    // Nếu ảnh có từ 2 đến 32 dòng rõ ràng -> đọc từng dòng bằng worker tái sử dụng (nhanh + chính xác hơn toàn trang!)
    let finalText = '';
    let avgConf = 0;
    let usedModeLabel = '';

    const TESS_BEST_LANG_PATH = 'https://tessdata.projectnaptha.com/4.0.0_best';

    if (lines.length >= 2 && lines.length <= 32 && typeof Tesseract.createWorker === 'function') {
      let worker = null;
      try {
        worker = await Tesseract.createWorker(lang, 1, {
          langPath: TESS_BEST_LANG_PATH,
          logger: () => {},
        });
        await worker.setParameters({
          tessedit_pageseg_mode: '7', // Single text line!
          preserve_interword_spaces: '1',
        });
        const texts = [];
        const wordConfMap = {};
        let confSum = 0;
        let confCnt = 0;
        for (let i = 0; i < lines.length; i++) {
          checkAbort();
          onProgress(
            38 + Math.round(((i + 1) / lines.length) * 56),
            `🔤 Bước 4/4: Đang nhận diện dòng viết tay ${i + 1}/${lines.length} bằng Tesseract Best (0 gọi AI)...`
          );
          const r = await worker.recognize(lines[i].canvas.toDataURL('image/png'));
          const t = postProcessHandwrittenText(r?.data?.text || '');
          const c = Number(r?.data?.confidence || 0);
          if (Array.isArray(r?.data?.words)) {
            for (const w of r.data.words) {
              const wt = String(w?.text || '').trim().toLowerCase();
              if (wt) wordConfMap[wt] = Number(w.confidence || c);
            }
          }
          if (t) {
            texts.push(t);
            confSum += c;
            confCnt++;
          }
        }
        const vRes = finalizeWithViterbi(texts.join('\n'), wordConfMap);
        finalText = vRes.text;
        var viterbiTokens = vRes.tokens;
        var viterbiLowCount = vRes.lowConfidenceCount;
        avgConf = confCnt > 0 ? Math.round(confSum / confCnt) : 0;
        usedModeLabel = `ĐăngScammer + Xóa Ô Ly + Tesseract Best 4.0 (${lang} · ${lines.length} dòng · 0-AI)`;
      } finally {
        try { await worker?.terminate?.(); } catch (_eTerm) {}
      }
    }

    // Dự phòng nếu phân dòng quá ít/quá nhiều hoặc kết quả quá ngắn -> chạy toàn trang ĐÃ XÓA Ô LY
    if (!finalText || finalText.length < 12) {
      checkAbort();
      onProgress(60, '🔤 Đang nhận diện toàn trang đã xóa sạch lưới ô ly (0 gọi AI)...');
      const fullRes = await Tesseract.recognize(prep.cleanWhiteCanvas.toDataURL('image/png'), lang, {
        logger: (m) => {
          if (m?.status === 'recognizing text' && typeof m.progress === 'number') {
            onProgress(60 + Math.round(m.progress * 36), `🔤 Đang đọc trang viết tay (${Math.round(m.progress * 100)}%)...`);
          }
        },
      });
      const wordConfFull = {};
      if (Array.isArray(fullRes?.data?.words)) {
        for (const w of fullRes.data.words) {
          const wt = String(w?.text || '').trim().toLowerCase();
          if (wt) wordConfFull[wt] = Number(w.confidence || 0);
        }
      }
      const vFull = finalizeWithViterbi(fullRes?.data?.text || '', wordConfFull);
      finalText = vFull.text;
      viterbiTokens = vFull.tokens;
      viterbiLowCount = vFull.lowConfidenceCount;
      avgConf = Math.round(Number(fullRes?.data?.confidence || 0));
      usedModeLabel = `ĐăngScammer + Xóa Ô Ly + Tesseract.js v5 HD (${lang} · 0-AI)`;
    }

    onProgress(100, '✅ Đã nhận diện xong 100% bằng Code & Công cụ mã nguồn mở!');
    return {
      text: finalText,
      tokens: typeof viterbiTokens !== 'undefined' ? viterbiTokens : [],
      lowConfidenceCount: typeof viterbiLowCount !== 'undefined' ? viterbiLowCount : 0,
      gatekeeper: prep.gatekeeper,
      confidence: avgConf,
      engineUsed: usedModeLabel,
      lineCount: lines.length || (finalText ? finalText.split('\n').length : 0),
      preprocessedPreviewUrl: prep.previewUrl,
      gridRemovedCount: prep.gridRemovedCount,
      stepsLog: prep.stepsLog,
    };
  }

  const api = Object.freeze({
    preprocessHandwritingForIcr,
    segmentHandwrittenLines,
    postProcessHandwrittenText,
    recognizeHandwritingLocally,
  });

  NS.localVisionIcr = api;
  global.NoirLocalVisionIcr = api;
})(typeof window !== 'undefined' ? window : globalThis);
