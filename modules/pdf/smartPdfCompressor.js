/**
 * ============================================================================
 * 🗜️ ĐĂNGLOVEPDF — ĐỘNG CƠ NÉN PDF THÔNG MINH 3 TẦNG CHUẨN ILOVEPDF (v239)
 * (modules/pdf/smartPdfCompressor.js)
 * ============================================================================
 * Giải quyết triệt để lỗi phình dung lượng (20 MB -> 80 MB) của cách vẽ mù trang:
 *  - Tầng 1 (In-Place Structural + Image XObject Recompression):
 *      + Giữ nguyên 100% chữ vector, font chữ, tìm kiếm Ctrl+F, sao chép chữ & link!
 *      + Dọn sạch rác cấu trúc (/Metadata XMP thừa, /Thumb, /PieceInfo Adobe/Word).
 *      + Nén Flate mức 9 mọi Content Stream chưa nén & bật Object Streams (PDF 1.5+).
 *      + Quét từng ảnh /Image XObject (/DCTDecode & /FlateDecode kể cả PNG Predictor):
 *        hạ độ phân giải & tái nén JPEG theo 3 mức (Nhẹ / Vừa / Cực đại), chỉ ghi đè
 *        khi ảnh mới NHỎ HƠN ít nhất 6% (ảnh đã tối ưu JBIG2/CCITT/JPEG nhỏ giữ nguyên!).
 *  - Tầng 2 (Adaptive Budget-Guided Raster Fallback — CHỈ khi cần & được phép):
 *      + Chỉ kích hoạt cho PDF scan / bản vẽ vector quá nặng khi Tầng 1 giảm < 12%
 *        và người dùng cho phép ép nén sâu ở mức Vừa / Cực đại.
 *      + Tự tính ngân sách byte/trang & chỉ dùng JPEG chuẩn (cấm embedPng phình stream!).
 *  - Tầng 3 (Zero-Bloat Guarantee — Cam kết toán học 0% phình file):
 *      + Luôn so sánh Tầng 1 vs Tầng 2 vs File gốc và chọn bản NHỎ NHẤT (<= file gốc)!
 * ============================================================================
 */
(function initBiSmartPdfCompressor(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const COMPRESS_PRESETS = Object.freeze({
    light: Object.freeze({
      id: 'light',
      labelVi: 'Nén nhẹ (Đẹp rõ nét)',
      maxImgDim: 1800,
      jpegQuality: 0.80,
      rasterScale: 1.25,
      rasterQuality: 0.72,
      targetRatio: 0.80,
      minImgBytes: 12288,
      autoGrayscaleDetect: false,
    }),
    medium: Object.freeze({
      id: 'medium',
      labelVi: 'Nén vừa (Khuyên dùng)',
      maxImgDim: 1350,
      jpegQuality: 0.65,
      rasterScale: 1.05,
      rasterQuality: 0.56,
      targetRatio: 0.55,
      minImgBytes: 8192,
      autoGrayscaleDetect: true,
    }),
    strong: Object.freeze({
      id: 'strong',
      labelVi: 'Nén cực đại (Nhẹ nhất)',
      maxImgDim: 1024,
      jpegQuality: 0.45,
      rasterScale: 0.82,
      rasterQuality: 0.38,
      targetRatio: 0.35,
      minImgBytes: 6144,
      autoGrayscaleDetect: true,
    }),
  });

  const PREFLIGHT_WINDOW_BYTES = 65536; // 64KB

  function _bytesToLatin1Window(u8) {
    if (!u8 || !u8.byteLength) return '';
    if (typeof TextDecoder !== 'undefined') {
      try {
        return new TextDecoder('latin1').decode(u8);
      } catch (_eTd) {}
    }
    let s = '';
    const CHUNK = 8192;
    for (let i = 0; i < u8.length; i += CHUNK) {
      const sub = u8.subarray(i, Math.min(u8.length, i + CHUNK));
      let part = '';
      for (let j = 0; j < sub.length; j += 1) part += String.fromCharCode(sub[j]);
      s += part;
    }
    return s;
  }

  function preflightValidatePdfBytes(u8, { allowEncrypted = false } = {}) {
    if (typeof NS.pdfToolkitHelpers?.preflightValidatePdfBytes === 'function') {
      return NS.pdfToolkitHelpers.preflightValidatePdfBytes(u8, { allowEncrypted });
    }
    let bytes;
    if (u8 instanceof Uint8Array) {
      bytes = u8;
    } else if (u8 instanceof ArrayBuffer || ArrayBuffer.isView(u8)) {
      bytes = ArrayBuffer.isView(u8)
        ? new Uint8Array(u8.buffer, u8.byteOffset, u8.byteLength)
        : new Uint8Array(u8);
    } else if (Array.isArray(u8)) {
      bytes = new Uint8Array(u8);
    } else {
      bytes = new Uint8Array(0);
    }

    const totalLen = bytes.byteLength;
    const headLen = Math.min(totalLen, PREFLIGHT_WINDOW_BYTES);
    const headStr = _bytesToLatin1Window(bytes.subarray(0, headLen));
    const headerOffset = headStr.indexOf('%PDF-');
    if (totalLen < 8 || headerOffset === -1) {
      return {
        ok: false,
        code: 'INVALID_PDF_HEADER',
        isEncrypted: false,
        scannedHeadBytes: headLen,
        scannedTailBytes: 0,
        message: 'Tệp không có chữ ký định dạng %PDF- hợp lệ trong 64KB đầu tiên.',
      };
    }

    const tailStart = Math.max(0, totalLen - PREFLIGHT_WINDOW_BYTES);
    const tailSlice = tailStart === 0 && totalLen <= PREFLIGHT_WINDOW_BYTES
      ? null
      : bytes.subarray(tailStart, totalLen);
    const tailStr = tailSlice ? _bytesToLatin1Window(tailSlice) : '';
    const encryptRe = /\/Encrypt(?![A-Za-z0-9_])/;
    const isEncrypted = encryptRe.test(headStr) || (tailStr ? encryptRe.test(tailStr) : false);

    if (isEncrypted && !allowEncrypted) {
      return {
        ok: false,
        code: 'ENCRYPTED_PDF',
        isEncrypted: true,
        headerOffset,
        scannedHeadBytes: headLen,
        scannedTailBytes: tailSlice ? tailSlice.byteLength : headLen,
        message: 'Tệp PDF đang được bảo vệ bằng mật khẩu (/Encrypt). Vui lòng mở khóa trước khi xử lý.',
      };
    }

    return {
      ok: true,
      code: 'OK',
      isEncrypted,
      headerOffset,
      scannedHeadBytes: headLen,
      scannedTailBytes: tailSlice ? tailSlice.byteLength : headLen,
      message: 'OK',
    };
  }

  function _getZlibInflate() {
    if (global.fflate?.unzlibSync) return (u8) => global.fflate.unzlibSync(u8);
    if (global.pako?.inflate) return (u8) => global.pako.inflate(u8);
    return null;
  }

  function _getZlibDeflate() {
    if (global.fflate?.zlibSync) return (u8) => global.fflate.zlibSync(u8, { level: 9 });
    if (global.pako?.deflate) return (u8) => global.pako.deflate(u8, { level: 9 });
    return null;
  }

  function _dataUrlToUint8(dataUrl) {
    const idx = String(dataUrl || '').indexOf(',');
    const b64 = idx >= 0 ? dataUrl.slice(idx + 1) : String(dataUrl || '');
    if (typeof atob === 'function') {
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
      return out;
    }
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(b64, 'base64'));
    }
    return new Uint8Array(0);
  }

  function _pdfNameToString(val) {
    if (!val) return '';
    if (typeof val.asString === 'function') return val.asString();
    if (typeof val.decodeText === 'function') return val.decodeText();
    return String(val);
  }

  function _pdfNumberValue(val) {
    if (val == null) return 0;
    if (typeof val.asNumber === 'function') return val.asNumber();
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
  }

  function _resolvePdfObj(context, val) {
    if (!val) return null;
    try {
      if (typeof context?.lookup === 'function') return context.lookup(val);
    } catch (_e) {}
    return val;
  }

  function _getFilterNames(dict, context, PDFName) {
    const fObj = _resolvePdfObj(context, dict.get(PDFName.of('Filter')));
    if (!fObj) return [];
    if (typeof fObj.size === 'function' && typeof fObj.get === 'function') {
      const arr = [];
      for (let i = 0; i < fObj.size(); i += 1) {
        arr.push(_pdfNameToString(_resolvePdfObj(context, fObj.get(i))));
      }
      return arr;
    }
    return [_pdfNameToString(fObj)];
  }

  function _unpredictPngRows(raw, width, height, bpp) {
    const rowBytes = width * bpp;
    const stride = rowBytes + 1;
    if (raw.length < stride * height) return null;
    const out = new Uint8Array(rowBytes * height);

    const paeth = (a, b, c) => {
      const p = a + b - c;
      const pa = Math.abs(p - a);
      const pb = Math.abs(p - b);
      const pc = Math.abs(p - c);
      if (pa <= pb && pa <= pc) return a;
      if (pb <= pc) return b;
      return c;
    };

    for (let y = 0; y < height; y += 1) {
      const filterType = raw[y * stride];
      const srcOff = y * stride + 1;
      const dstOff = y * rowBytes;
      const prevOff = (y - 1) * rowBytes;
      for (let x = 0; x < rowBytes; x += 1) {
        const cur = raw[srcOff + x];
        const left = x >= bpp ? out[dstOff + x - bpp] : 0;
        const up = y > 0 ? out[prevOff + x] : 0;
        const upLeft = y > 0 && x >= bpp ? out[prevOff + x - bpp] : 0;
        let v = cur;
        if (filterType === 1) v = (cur + left) & 0xff;
        else if (filterType === 2) v = (cur + up) & 0xff;
        else if (filterType === 3) v = (cur + ((left + up) >> 1)) & 0xff;
        else if (filterType === 4) v = (cur + paeth(left, up, upLeft)) & 0xff;
        out[dstOff + x] = v;
      }
    }
    return out;
  }

  function _checkNearlyGrayscale(rgba, sampleStep = 16) {
    let diffSum = 0;
    let count = 0;
    for (let i = 0; i < rgba.length; i += 4 * sampleStep) {
      const r = rgba[i];
      const g = rgba[i + 1];
      const b = rgba[i + 2];
      diffSum += Math.abs(r - g) + Math.abs(g - b);
      count += 1;
    }
    return count > 0 && diffSum / count < 7.5;
  }

  async function _reencodeJpegViaBrowserCanvas(srcBitmapOrRgba, srcW, srcH, opts) {
    if (typeof document === 'undefined') return null;
    const maxDim = Math.max(256, Number(opts.maxImgDim) || 1350);
    const quality = Math.max(0.28, Math.min(0.92, Number(opts.jpegQuality) || 0.65));
    const scale = Math.min(1, maxDim / Math.max(1, srcW, srcH));
    const tw = Math.max(16, Math.round(srcW * scale));
    const th = Math.max(16, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d', { willReadFrequently: Boolean(opts.autoGrayscaleDetect || opts.forceGrayscale) });
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, tw, th);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (srcBitmapOrRgba instanceof Uint8ClampedArray) {
      const tmp = document.createElement('canvas');
      tmp.width = srcW;
      tmp.height = srcH;
      const tctx = tmp.getContext('2d');
      tctx.putImageData(new ImageData(srcBitmapOrRgba, srcW, srcH), 0, 0);
      ctx.drawImage(tmp, 0, 0, tw, th);
      tmp.width = 1;
      tmp.height = 1;
    } else {
      ctx.drawImage(srcBitmapOrRgba, 0, 0, tw, th);
    }

    let isGray = false;
    if (opts.forceGrayscale || opts.autoGrayscaleDetect) {
      try {
        const im = ctx.getImageData(0, 0, tw, th);
        if (opts.forceGrayscale || _checkNearlyGrayscale(im.data, 12)) {
          isGray = true;
          const d = im.data;
          for (let i = 0; i < d.length; i += 4) {
            const luma = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0;
            d[i] = luma;
            d[i + 1] = luma;
            d[i + 2] = luma;
          }
          ctx.putImageData(im, 0, 0);
        }
      } catch (_eG) {}
    }

    const jpgUrl = canvas.toDataURL('image/jpeg', quality);
    const bytes = _dataUrlToUint8(jpgUrl);
    canvas.width = 1;
    canvas.height = 1;
    if (!bytes || bytes.length < 64) return null;
    return { bytes, width: tw, height: th, isGray };
  }

  async function _decodeJpegBytesToBitmap(jpegBytes) {
    if (typeof createImageBitmap === 'function' && typeof Blob !== 'undefined') {
      try {
        const bmp = await createImageBitmap(new Blob([jpegBytes], { type: 'image/jpeg' }));
        return { source: bmp, close: () => { try { bmp.close?.(); } catch (_e) {} } };
      } catch (_eBmp) {}
    }
    if (typeof Image !== 'undefined' && typeof URL !== 'undefined' && typeof Blob !== 'undefined') {
      const url = URL.createObjectURL(new Blob([jpegBytes], { type: 'image/jpeg' }));
      try {
        const img = await new Promise((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = reject;
          el.src = url;
        });
        return { source: img, close: () => { try { URL.revokeObjectURL(url); } catch (_e) {} } };
      } catch (_eImg) {
        try { URL.revokeObjectURL(url); } catch (_e) {}
      }
    }
    return null;
  }

  /**
   * Tầng 1: Tái nén cấu trúc & ảnh XObject TẠI CHỖ (giữ nguyên 100% chữ vector, font, link!).
   */
  async function compressPdfInPlace(origBytes, options = {}) {
    const pdfLib = options.pdfLib || global.PDFLib;
    if (!pdfLib?.PDFDocument) {
      throw new Error('Thiếu thư viện PDFLib để nén PDF.');
    }
    const { PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFDict } = pdfLib;
    const level = COMPRESS_PRESETS[options.level] ? options.level : 'medium';
    const preset = COMPRESS_PRESETS[level];
    const onProgress = typeof options.onProgress === 'function' ? options.onProgress : () => {};
    const customImageReencoder = typeof options.reencodeImageFn === 'function' ? options.reencodeImageFn : null;
    const isCancelled = typeof options.isCancelled === 'function' ? options.isCancelled : () => false;

    const pdfDoc = await PDFDocument.load(origBytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    const ctx = pdfDoc.context;

    // 1. Dọn rác cấu trúc (Metadata XMP nặng, PieceInfo Adobe/Word, Thumbnails ẩn từng trang)
    let strippedJunkCount = 0;
    try {
      const catalog = pdfDoc.catalog;
      if (catalog) {
        for (const junkKey of ['Metadata', 'PieceInfo']) {
          const k = PDFName.of(junkKey);
          if (catalog.has(k)) {
            catalog.delete(k);
            strippedJunkCount += 1;
          }
        }
      }
      const pages = pdfDoc.getPages();
      for (let i = 0; i < pages.length; i += 1) {
        const pNode = pages[i].node;
        for (const junkKey of ['Thumb', 'PieceInfo', 'Metadata']) {
          const k = PDFName.of(junkKey);
          if (pNode && pNode.has(k)) {
            pNode.delete(k);
            strippedJunkCount += 1;
          }
        }
      }
    } catch (_eMeta) {}

    // 2. Quét toàn bộ Indirect Objects để (a) nén Flate Content Streams chưa nén và (b) tái nén ảnh XObject
    const indirectEntries = ctx.enumerateIndirectObjects();
    const imageTargets = [];
    const inflateFn = _getZlibInflate();
    const deflateFn = _getZlibDeflate();
    let streamsFlated = 0;

    for (let i = 0; i < indirectEntries.length; i += 1) {
      const [ref, obj] = indirectEntries[i];
      const isRawStream = obj && obj.dict && (obj instanceof PDFRawStream || (obj.contents && typeof obj.contents.length === 'number'));
      if (!isRawStream) continue;
      const dict = obj.dict;
      const subtype = _pdfNameToString(_resolvePdfObj(ctx, dict.get(PDFName.of('Subtype'))));
      const rawContents = obj.contents;
      if (!rawContents || rawContents.length === 0) continue;

      if (subtype === '/Image') {
        const isMask = String(dict.get(PDFName.of('ImageMask')) || '') === 'true';
        const hasSoftMask = dict.has(PDFName.of('SMask')) || dict.has(PDFName.of('Mask'));
        const bpc = _pdfNumberValue(_resolvePdfObj(ctx, dict.get(PDFName.of('BitsPerComponent')))) || 8;
        if (isMask || hasSoftMask || bpc !== 8 || rawContents.length < preset.minImgBytes) continue;
        imageTargets.push({ ref, obj, dict });
      } else if (!dict.has(PDFName.of('Filter')) && deflateFn && rawContents.length >= 512) {
        // Nén Flate mức 9 các Content Stream / Object Stream chưa nén
        try {
          const compressed = deflateFn(rawContents);
          if (compressed && compressed.length < rawContents.length * 0.92) {
            dict.set(PDFName.of('Filter'), PDFName.of('FlateDecode'));
            dict.set(PDFName.of('Length'), PDFNumber.of(compressed.length));
            ctx.assign(ref, PDFRawStream.of(dict, compressed));
            streamsFlated += 1;
          }
        } catch (_eDef) {}
      }
    }

    let imagesRecompressed = 0;
    let totalImageBytesSaved = 0;

    for (let idx = 0; idx < imageTargets.length; idx += 1) {
      if (isCancelled()) return null;
      const { ref, obj, dict } = imageTargets[idx];
      const oldBytes = obj.contents;
      const w = _pdfNumberValue(_resolvePdfObj(ctx, dict.get(PDFName.of('Width'))));
      const h = _pdfNumberValue(_resolvePdfObj(ctx, dict.get(PDFName.of('Height'))));
      if (w < 32 || h < 32) continue;

      onProgress(
        10 + Math.round(((idx + 1) / Math.max(1, imageTargets.length)) * 62),
        `Đang tối ưu ảnh nhúng ${idx + 1}/${imageTargets.length} (giữ 100% chữ gốc)...`
      );

      const filters = _getFilterNames(dict, ctx, PDFName);
      const primaryFilter = filters.length === 1 ? filters[0] : '';
      const csObj = _resolvePdfObj(ctx, dict.get(PDFName.of('ColorSpace')));
      const csName = _pdfNameToString(csObj);

      let reencoded = null;

      try {
        if (customImageReencoder) {
          reencoded = await customImageReencoder({
            bytes: oldBytes,
            width: w,
            height: h,
            filter: primaryFilter,
            colorSpace: csName,
            preset,
            forceGrayscale: Boolean(options.forceGrayscale),
          });
        } else if (primaryFilter === '/DCTDecode' && (csName === '/DeviceRGB' || csName === '/DeviceGray' || csName === '')) {
          const dec = await _decodeJpegBytesToBitmap(oldBytes);
          if (dec) {
            try {
              reencoded = await _reencodeJpegViaBrowserCanvas(dec.source, w, h, {
                maxImgDim: preset.maxImgDim,
                jpegQuality: preset.jpegQuality,
                autoGrayscaleDetect: preset.autoGrayscaleDetect,
                forceGrayscale: Boolean(options.forceGrayscale),
              });
            } finally {
              dec.close();
            }
          }
        } else if (
          (primaryFilter === '/FlateDecode' || primaryFilter === '') &&
          (csName === '/DeviceRGB' || csName === '/DeviceGray')
        ) {
          let pixelData = oldBytes;
          if (primaryFilter === '/FlateDecode') {
            if (!inflateFn) continue;
            pixelData = inflateFn(oldBytes);
          }
          const bpp = csName === '/DeviceGray' ? 1 : 3;
          const dpObj = _resolvePdfObj(ctx, dict.get(PDFName.of('DecodeParms')));
          const predictor = dpObj && typeof dpObj.get === 'function'
            ? _pdfNumberValue(_resolvePdfObj(ctx, dpObj.get(PDFName.of('Predictor'))))
            : 1;
          if (predictor >= 10 && predictor <= 15) {
            pixelData = _unpredictPngRows(pixelData, w, h, bpp);
          }
          if (pixelData && pixelData.length >= w * h * bpp) {
            const rgba = new Uint8ClampedArray(w * h * 4);
            if (bpp === 3) {
              for (let p = 0, q = 0; p < w * h * 3; p += 3, q += 4) {
                rgba[q] = pixelData[p];
                rgba[q + 1] = pixelData[p + 1];
                rgba[q + 2] = pixelData[p + 2];
                rgba[q + 3] = 255;
              }
            } else {
              for (let p = 0, q = 0; p < w * h; p += 1, q += 4) {
                const v = pixelData[p];
                rgba[q] = v;
                rgba[q + 1] = v;
                rgba[q + 2] = v;
                rgba[q + 3] = 255;
              }
            }
            reencoded = await _reencodeJpegViaBrowserCanvas(rgba, w, h, {
              maxImgDim: preset.maxImgDim,
              jpegQuality: preset.jpegQuality,
              autoGrayscaleDetect: preset.autoGrayscaleDetect,
              forceGrayscale: Boolean(options.forceGrayscale) || csName === '/DeviceGray',
            });
          }
        }
      } catch (_eImg) {
        reencoded = null;
      }

      // LUẬT BẤT BIẾN TỪNG ẢNH: Chỉ thay thế nếu nhỏ hơn ít nhất 6%!
      if (reencoded?.bytes && reencoded.bytes.length > 64 && reencoded.bytes.length < oldBytes.length * 0.94) {
        const newDict = PDFDict ? dict.clone(ctx) : dict;
        newDict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
        newDict.set(PDFName.of('Width'), PDFNumber.of(reencoded.width));
        newDict.set(PDFName.of('Height'), PDFNumber.of(reencoded.height));
        newDict.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
        newDict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
        newDict.delete(PDFName.of('DecodeParms'));
        newDict.set(PDFName.of('Length'), PDFNumber.of(reencoded.bytes.length));
        ctx.assign(ref, PDFRawStream.of(newDict, reencoded.bytes));
        totalImageBytesSaved += oldBytes.length - reencoded.bytes.length;
        imagesRecompressed += 1;
      }
    }

    onProgress(78, 'Đang đóng gói nén cấu trúc PDF (Object Streams)...');
    const savedBytes = await pdfDoc.save({
      useObjectStreams: true,
      addDefaultPage: false,
      objectsPerTick: 100,
    });

    return {
      bytes: savedBytes instanceof Uint8Array ? savedBytes : new Uint8Array(savedBytes),
      imagesScanned: imageTargets.length,
      imagesRecompressed,
      totalImageBytesSaved,
      streamsFlated,
      strippedJunkCount,
      preservedVectorText: true,
    };
  }

  /**
   * Tầng 2: Nén thích ứng từng trang theo ngân sách byte (CHỈ chạy khi được phép & Tầng 1 giảm < 12%).
   * TUYỆT ĐỐI chỉ dùng Canvas JPEG — CẤM embedPng phình stream!
   */
  async function compressPdfAdaptiveRaster(origBytes, options = {}) {
    const pdfjsLib = options.pdfjsLib || global.pdfjsLib;
    const pdfLib = options.pdfLib || global.PDFLib;
    if (!pdfjsLib?.getDocument || !pdfLib?.PDFDocument || typeof document === 'undefined') {
      return null;
    }
    const { PDFDocument } = pdfLib;
    const level = COMPRESS_PRESETS[options.level] ? options.level : 'medium';
    const preset = COMPRESS_PRESETS[level];
    const onProgress = typeof options.onProgress === 'function' ? options.onProgress : () => {};
    const isCancelled = typeof options.isCancelled === 'function' ? options.isCancelled : () => false;

    const pdfDoc = await pdfjsLib.getDocument({ data: origBytes.slice() }).promise;
    try {
      const numPages = pdfDoc.numPages || 1;
      const targetBytesPerPage = (origBytes.length * preset.targetRatio) / numPages;
      let curScale = preset.rasterScale;
      let curQual = preset.rasterQuality;

      const outDoc = await PDFDocument.create();
      let accBytes = 0;

      for (let i = 1; i <= numPages; i += 1) {
        if (isCancelled()) return null;
        onProgress(
          78 + Math.round((i / numPages) * 18),
          `Đang nén sâu thích ứng trang ${i}/${numPages}...`
        );
        const page = await pdfDoc.getPage(i);
        let canvas = null;
        let jpgBytes = null;
        let pageW = 595.28;
        let pageH = 841.89;
        try {
          const baseVp = page.getViewport({ scale: 1 });
          pageW = baseVp.width;
          pageH = baseVp.height;
          const renderVp = page.getViewport({ scale: curScale });
          const maxCap = preset.maxImgDim;
          const capRatio = Math.min(1, maxCap / Math.max(1, renderVp.width, renderVp.height));
          const tw = Math.max(32, Math.round(renderVp.width * capRatio));
          const th = Math.max(32, Math.round(renderVp.height * capRatio));

          canvas = document.createElement('canvas');
          canvas.width = tw;
          canvas.height = th;
          const ctx2d = canvas.getContext('2d', { willReadFrequently: Boolean(options.forceGrayscale) });
          if (!ctx2d) return null;
          ctx2d.fillStyle = '#ffffff';
          ctx2d.fillRect(0, 0, tw, th);
          const finalVp = page.getViewport({ scale: curScale * capRatio });
          await page.render({ canvasContext: ctx2d, viewport: finalVp }).promise;

          if (options.forceGrayscale) {
            const im = ctx2d.getImageData(0, 0, tw, th);
            const d = im.data;
            for (let k = 0; k < d.length; k += 4) {
              const g = (0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2]) | 0;
              d[k] = g;
              d[k + 1] = g;
              d[k + 2] = g;
            }
            ctx2d.putImageData(im, 0, 0);
          }

          jpgBytes = _dataUrlToUint8(canvas.toDataURL('image/jpeg', curQual));
          // Nếu trang đầu vượt ngân sách đích > 20%, hạ chất lượng nhẹ ngay để bảo đảm nhỏ hơn gốc!
          if (i <= 2 && jpgBytes.length > targetBytesPerPage * 1.2 && curQual > 0.34) {
            curQual = Math.max(0.32, Number((curQual - 0.14).toFixed(2)));
            curScale = Math.max(0.72, Number((curScale * 0.88).toFixed(2)));
            jpgBytes = _dataUrlToUint8(canvas.toDataURL('image/jpeg', curQual));
          }
        } finally {
          if (canvas) {
            canvas.width = 1;
            canvas.height = 1;
          }
          try { page?.cleanup?.(); } catch (_ePageClean) {}
        }

        accBytes += jpgBytes.length;
        // Thoát sớm nếu tổng byte raster đã vượt 96% kích thước file gốc (khỏi phí thời gian!)
        if (accBytes > origBytes.length * 0.96) {
          return null;
        }

        const emb = await outDoc.embedJpg(jpgBytes);
        const np = outDoc.addPage([pageW, pageH]);
        np.drawImage(emb, { x: 0, y: 0, width: pageW, height: pageH });
      }

      const saved = await outDoc.save({ useObjectStreams: true, addDefaultPage: false, objectsPerTick: 100 });
      return saved instanceof Uint8Array ? saved : new Uint8Array(saved);
    } finally {
      try { await pdfDoc?.cleanup?.(); } catch (_eDocClean) {}
      try { await pdfDoc?.destroy?.(); } catch (_eDocDestroy) {}
    }
  }

  /**
   * Điểm vào chính chuẩn iLovePDF 3 tầng + Chốt chặn Zero-Bloat Guarantee (0% phình file!).
   */
  async function compressPdf(inputBytes, options = {}) {
    const origBytes = inputBytes instanceof Uint8Array ? inputBytes : new Uint8Array(inputBytes || []);
    const origSize = origBytes.byteLength;
    const preflight = preflightValidatePdfBytes(origBytes, { allowEncrypted: Boolean(options.allowEncrypted) });
    if (!preflight.ok) {
      const err = new Error(preflight.message);
      err.code = preflight.code;
      err.preflight = preflight;
      throw err;
    }

    const level = COMPRESS_PRESETS[options.level] ? options.level : 'medium';
    const preserveVectorText = options.preserveVectorText !== false;
    const allowRasterFallback = Boolean(options.allowRasterFallback) || !preserveVectorText;
    const onProgress = typeof options.onProgress === 'function' ? options.onProgress : () => {};

    const gov = NS.ramGovernor || global.BiRamGovernor || null;
    const leaseId = `pdf_compress_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const estBytes = Math.max(4 * 1024 * 1024, Math.round(origSize * 2.1));
    const hardLimitBytes = Number(gov?.hardLimitBytes) || Math.floor(((8 * 1024) / 12) * 1024 * 1024);
    try {
      gov?.requestBudget?.('pdf_batch_export', Math.max(16, Math.ceil(estBytes / (1024 * 1024))));
    } catch (_eBudget) {}
    const leaseGranted = gov?.acquire ? Boolean(gov.acquire(leaseId, 'pdf_compress', estBytes)) : true;
    const underRamCeilingForRaster = leaseGranted && estBytes <= hardLimitBytes * 0.75;

    onProgress(5, 'Đang phân tích cấu trúc và ảnh nhúng bên trong PDF...');

    try {
      // TẦNG 1: Tái nén cấu trúc & ảnh XObject TẠI CHỖ (luôn chạy đầu tiên, giữ 100% chữ gốc!)
      let tier1 = null;
      try {
        tier1 = await compressPdfInPlace(origBytes, { ...options, level });
      } catch (_eT1) {
        tier1 = null;
      }

      let bestBytes = origBytes;
      let modeUsed = 'original_already_optimal';
      let preservedVector = true;
      const imagesScanned = tier1?.imagesScanned || 0;
      const imagesRecompressed = tier1?.imagesRecompressed || 0;

      if (tier1?.bytes && tier1.bytes.byteLength > 0 && tier1.bytes.byteLength < bestBytes.byteLength) {
        bestBytes = tier1.bytes;
        modeUsed = 'in_place_xobject_vector';
        preservedVector = true;
      }

      const tier1SavedPct = origSize > 0 ? ((origSize - bestBytes.byteLength) / origSize) * 100 : 0;

      // TẦNG 2: CHỈ chạy nếu được phép (mức Vừa/Mạnh + bật Ép nén sâu hoặc bỏ giữ chữ gốc), dưới trần 1/12 RAM VÀ Tầng 1 giảm < 12%
      if (allowRasterFallback && underRamCeilingForRaster && (level !== 'light' || !preserveVectorText) && tier1SavedPct < 12) {
        const tier2Bytes = await compressPdfAdaptiveRaster(origBytes, { ...options, level });
        if (tier2Bytes && tier2Bytes.byteLength > 0 && tier2Bytes.byteLength < bestBytes.byteLength * 0.96) {
          bestBytes = tier2Bytes;
          modeUsed = 'adaptive_budget_raster';
          preservedVector = false;
        }
      }

      // TẦNG 3: ZERO-BLOAT GUARANTEE — Tuyệt đối không bao giờ trả file lớn hơn file gốc!
      const alreadyOptimal = bestBytes === origBytes || bestBytes.byteLength >= origSize;
      if (alreadyOptimal) {
        bestBytes = origBytes;
        modeUsed = 'original_already_optimal';
        preservedVector = true;
      }

      const outSize = bestBytes.byteLength;
      const savedBytes = Math.max(0, origSize - outSize);
      const savedPct = origSize > 0 ? Number(((savedBytes / origSize) * 100).toFixed(1)) : 0;

      onProgress(100, alreadyOptimal ? 'Tệp gốc đã tối ưu tối đa — giữ nguyên bản gốc.' : `Nén xong! Giảm ${savedPct}% dung lượng.`);

      return {
        bytes: bestBytes,
        origBytes: origSize,
        outBytes: outSize,
        savedBytes,
        savedPct,
        modeUsed,
        level,
        imagesScanned,
        imagesRecompressed,
        preservedVectorText: preservedVector,
        alreadyOptimal,
      };
    } finally {
      try { gov?.release?.(leaseId); } catch (_eRel) {}
    }
  }

  const api = Object.freeze({
    COMPRESS_PRESETS,
    preflightValidatePdfBytes,
    compressPdfInPlace,
    compressPdfAdaptiveRaster,
    compressPdf,
  });

  NS.smartPdfCompressor = api;
  global.BiSmartPdfCompressor = api;
})(typeof window !== 'undefined' ? window : globalThis);
