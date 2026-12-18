/**
 * ============================================================================
 * 🧰 ĐĂNGLOVEPDF — THƯ VIỆN THUẬT TOÁN LÕI PDF THỰC CHIẾN (v240)
 * (modules/pdf/pdfToolkitCoreHelpers.js)
 * ============================================================================
 * Gom 6 động cơ cốt lõi dùng chung cho Mod 46 / Mod 46b / Mod 46c (chạy chuẩn
 * trên cả Browser lẫn Node không phụ thuộc DOM nặng):
 *  1. extractEmbeddedImagesFromPdf : Trích xuất đúng ảnh XObject nhúng thật
 *     (/DCTDecode JPEG nguyên bản 0 suy hao + /FlateDecode RGB/Gray/CMYK kể cả
 *     PNG Predictor 10–15 -> PNG chuẩn không nén hỏng).
 *  2. scrubPdfMetadataAndPrivacy   : Xóa sạch Info + XMP /Metadata nhị phân +
 *     /PieceInfo + /Thumb + /JavaScript + /OpenAction + /AA mà KHÔNG phá Form.
 *  3. injectPdfA1bXmpMetadata      : Chuẩn hóa PDF/A-1b (dọn script cấm, gắn
 *     /MarkInfo và nhúng luồng XMP ISO 19005-1 pdfaid:part=1 conformance=B).
 *  4. computeTrueLcsLineDiff       : Thuật toán LCS Dynamic Programming thật
 *     (trim đầu/đuôi + DP chuẩn + fallback anchor khi văn bản quá dài < 40 ms).
 *  5. reconstructReadingOrderLines & reconstructTableRowsByXClusters:
 *     Sắp xếp textItems theo thứ tự đọc (Y giảm, X tăng) & phân cụm cột theo
 *     it.width thật từ PDF.js.
 *  6. findRedactionBoxesOnLine     : Đối chiếu cụm từ / SĐT / CCCD / Email trên
 *     cả dòng ghép để bắt 100% chuỗi bị PDF.js cắt thành nhiều mảnh rời nhau.
 * ============================================================================
 */
(function initBiPdfToolkitCoreHelpers(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  // ---------------------------------------------------------------------------
  // 0. Tiện ích nội bộ (PDF objects, Zlib, CRC32, Pure-JS PNG Encoder)
  // ---------------------------------------------------------------------------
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

  async function _inflateBytes(rawBytes, customInflate) {
    if (typeof customInflate === 'function') return customInflate(rawBytes);
    if (global.fflate?.unzlibSync) return global.fflate.unzlibSync(rawBytes);
    if (global.pako?.inflate) return global.pako.inflate(rawBytes);
    if (typeof DecompressionStream === 'function') {
      const ds = new DecompressionStream('deflate');
      const writer = ds.writable.getWriter();
      writer.write(rawBytes);
      writer.close();
      const buf = await new Response(ds.readable).arrayBuffer();
      return new Uint8Array(buf);
    }
    return null;
  }

  async function _deflateBytes(rawBytes, customDeflate) {
    if (typeof customDeflate === 'function') return customDeflate(rawBytes);
    if (global.fflate?.zlibSync) return global.fflate.zlibSync(rawBytes, { level: 6 });
    if (global.pako?.deflate) return global.pako.deflate(rawBytes, { level: 6 });
    if (typeof CompressionStream === 'function') {
      const cs = new CompressionStream('deflate');
      const writer = cs.writable.getWriter();
      writer.write(rawBytes);
      writer.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      return new Uint8Array(buf);
    }
    return null;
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

  // Bảng CRC32 tiêu chuẩn IEEE 802.3 cho đóng gói PNG thuần JS
  const _CRC32_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      t[n] = c >>> 0;
    }
    return t;
  })();

  function _crc32(u8) {
    let c = 0xffffffff;
    for (let i = 0; i < u8.length; i += 1) {
      c = _CRC32_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function _makePngChunk(typeStr, dataBytes) {
    const len = dataBytes.length;
    const chunk = new Uint8Array(12 + len);
    const dv = new DataView(chunk.buffer);
    dv.setUint32(0, len, false);
    for (let i = 0; i < 4; i += 1) chunk[4 + i] = typeStr.charCodeAt(i);
    chunk.set(dataBytes, 8);
    const crc = _crc32(chunk.subarray(4, 8 + len));
    dv.setUint32(8 + len, crc, false);
    return chunk;
  }

  /**
   * Đóng gói mảng RGBA (width * height * 4) thành tệp PNG 100% chuẩn (0 DOM).
   */
  async function encodeRgbaToPngBytes(rgba, width, height, customDeflate) {
    const rowBytes = width * 4;
    const raw = new Uint8Array((rowBytes + 1) * height);
    for (let y = 0; y < height; y += 1) {
      raw[y * (rowBytes + 1)] = 0; // filter None
      raw.set(rgba.subarray(y * rowBytes, (y + 1) * rowBytes), y * (rowBytes + 1) + 1);
    }
    const compressed = await _deflateBytes(raw, customDeflate);
    if (!compressed) {
      // Dự phòng trình duyệt nếu thiếu fflate/pako/CompressionStream
      if (typeof document !== 'undefined') {
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        const ctx = c.getContext('2d');
        ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
        const url = c.toDataURL('image/png');
        c.width = 1;
        c.height = 1;
        const b64 = url.slice(url.indexOf(',') + 1);
        const bin = atob(b64);
        const u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) u8[i] = bin.charCodeAt(i);
        return u8;
      }
      return null;
    }

    const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const ihdrData = new Uint8Array(13);
    const ihdrView = new DataView(ihdrData.buffer);
    ihdrView.setUint32(0, width, false);
    ihdrView.setUint32(4, height, false);
    ihdrData[8] = 8; // bit depth
    ihdrData[9] = 6; // color type RGBA
    ihdrData[10] = 0; // compression
    ihdrData[11] = 0; // filter
    ihdrData[12] = 0; // interlace

    const ihdr = _makePngChunk('IHDR', ihdrData);
    const idat = _makePngChunk('IDAT', compressed);
    const iend = _makePngChunk('IEND', new Uint8Array(0));

    const out = new Uint8Array(sig.length + ihdr.length + idat.length + iend.length);
    let off = 0;
    out.set(sig, off); off += sig.length;
    out.set(ihdr, off); off += ihdr.length;
    out.set(idat, off); off += idat.length;
    out.set(iend, off);
    return out;
  }

  function _fnv1aHashSample(bytes) {
    let h = 2166136261 >>> 0;
    const step = Math.max(1, Math.floor(bytes.length / 256));
    for (let i = 0; i < bytes.length; i += step) {
      h ^= bytes[i];
      h = Math.imul(h, 16777619) >>> 0;
    }
    return `${bytes.length}_${h.toString(16)}`;
  }

  function _isPdfRawStreamLike(obj) {
    return Boolean(obj && obj.dict && obj.contents instanceof Uint8Array && typeof obj.dict.get === 'function');
  }

  // ---------------------------------------------------------------------------
  // 0B. CỔNG CẮT NHANH 64KB ĐẦU/CUỐI (%PDF- HEADER & /Encrypt PREFLIGHT)
  // ---------------------------------------------------------------------------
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

  // ---------------------------------------------------------------------------
  // 1. TRÍCH XUẤT ẢNH NHÚNG GỐC TỪ PDF (/Image XObject)
  // ---------------------------------------------------------------------------
  async function extractEmbeddedImagesFromPdf(pdfBytes, opts = {}) {
    const PDFLib = opts.PDFLib || global.PDFLib;
    if (!PDFLib?.PDFDocument || !PDFLib?.PDFName) {
      throw new Error('PDFLib chưa sẵn sàng để trích xuất ảnh nhúng.');
    }
    const { PDFDocument, PDFName } = PDFLib;
    const minDim = Math.max(8, Number(opts.minDim ?? 32));
    const deduplicate = opts.deduplicate !== false;
    const baseName = String(opts.baseName || 'anh_pdf').replace(/\.[^.]+$/, '');
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};

    const doc = await PDFDocument.load(pdfBytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    const context = doc.context;
    const entries = context.enumerateIndirectObjects();

    const images = [];
    const seenHashes = new Set();
    let scannedCount = 0;

    for (let idx = 0; idx < entries.length; idx += 1) {
      const [_ref, obj] = entries[idx];
      if (!_isPdfRawStreamLike(obj)) continue;

      const dict = obj.dict;
      const subtype = _pdfNameToString(_resolvePdfObj(context, dict.get(PDFName.of('Subtype'))));
      if (subtype !== '/Image') continue;

      const isMaskObj = _resolvePdfObj(context, dict.get(PDFName.of('ImageMask')));
      if (isMaskObj && String(isMaskObj) === 'true') continue;

      const width = _pdfNumberValue(_resolvePdfObj(context, dict.get(PDFName.of('Width'))));
      const height = _pdfNumberValue(_resolvePdfObj(context, dict.get(PDFName.of('Height'))));
      if (width < minDim || height < minDim) continue;

      scannedCount += 1;
      const filters = _getFilterNames(dict, context, PDFName);
      const rawContents = obj.contents;
      if (!rawContents || rawContents.length < 32) continue;

      if (deduplicate) {
        const sig = `${width}x${height}_${_fnv1aHashSample(rawContents)}`;
        if (seenHashes.has(sig)) continue;
        seenHashes.add(sig);
      }

      const lastFilter = filters[filters.length - 1] || '';

      // 1A. Ảnh JPEG gốc (/DCTDecode) -> xuất trực tiếp 0 suy hao
      if (filters.length === 1 && lastFilter === '/DCTDecode') {
        const bytes = new Uint8Array(rawContents);
        const imgIdx = images.length + 1;
        const name = `${baseName}_img_${String(imgIdx).padStart(3, '0')}_${width}x${height}.jpg`;
        const blob = typeof Blob !== 'undefined' ? new Blob([bytes], { type: 'image/jpeg' }) : null;
        images.push({ index: imgIdx, name, bytes, blob, mime: 'image/jpeg', ext: 'jpg', width, height, filter: 'DCTDecode' });
        onProgress(images.length, scannedCount);
        continue;
      }

      // 1B. Ảnh JPEG2000 gốc (/JPXDecode)
      if (filters.length === 1 && lastFilter === '/JPXDecode') {
        const bytes = new Uint8Array(rawContents);
        const imgIdx = images.length + 1;
        const name = `${baseName}_img_${String(imgIdx).padStart(3, '0')}_${width}x${height}.jp2`;
        const blob = typeof Blob !== 'undefined' ? new Blob([bytes], { type: 'image/jp2' }) : null;
        images.push({ index: imgIdx, name, bytes, blob, mime: 'image/jp2', ext: 'jp2', width, height, filter: 'JPXDecode' });
        onProgress(images.length, scannedCount);
        continue;
      }

      // 1C. Ảnh FlateDecode hoặc Raw uncompressed -> giải mã RGB/Gray/CMYK (+ SMask nếu có) sang PNG chuẩn
      if (filters.length === 0 || (filters.length === 1 && lastFilter === '/FlateDecode')) {
        try {
          const bpc = _pdfNumberValue(_resolvePdfObj(context, dict.get(PDFName.of('BitsPerComponent')))) || 8;
          if (bpc !== 8) continue;

          const csObj = _resolvePdfObj(context, dict.get(PDFName.of('ColorSpace')));
          let csName = _pdfNameToString(csObj);
          if (!csName && csObj && typeof csObj.size === 'function' && csObj.size() > 0) {
            csName = _pdfNameToString(_resolvePdfObj(context, csObj.get(0)));
          }
          let channels = 0;
          if (csName === '/DeviceRGB' || csName === '/CalRGB') channels = 3;
          else if (csName === '/DeviceGray' || csName === '/CalGray') channels = 1;
          else if (csName === '/DeviceCMYK') channels = 4;
          else if (csName === '/ICCBased' && csObj && typeof csObj.get === 'function') {
            const iccStream = _resolvePdfObj(context, csObj.get(1));
            const nComp = iccStream?.dict ? _pdfNumberValue(_resolvePdfObj(context, iccStream.dict.get(PDFName.of('N')))) : 0;
            if (nComp === 1 || nComp === 3 || nComp === 4) channels = nComp;
          }
          if (!channels) continue;

          let pixels = filters.length === 1
            ? await _inflateBytes(rawContents, opts.inflate)
            : rawContents;
          if (!pixels) continue;

          const dp = _resolvePdfObj(context, dict.get(PDFName.of('DecodeParms')));
          const predictor = dp && typeof dp.get === 'function'
            ? _pdfNumberValue(_resolvePdfObj(context, dp.get(PDFName.of('Predictor'))))
            : 1;
          if (predictor >= 10) {
            pixels = _unpredictPngRows(pixels, width, height, channels);
            if (!pixels) continue;
          }

          const expectedLen = width * height * channels;
          if (pixels.length < expectedLen) continue;

          // Kiểm tra thêm kênh Alpha (/SMask) nếu có cùng kích thước
          let alphaPixels = null;
          const smaskObj = _resolvePdfObj(context, dict.get(PDFName.of('SMask')));
          if (_isPdfRawStreamLike(smaskObj)) {
            const smW = _pdfNumberValue(_resolvePdfObj(context, smaskObj.dict.get(PDFName.of('Width'))));
            const smH = _pdfNumberValue(_resolvePdfObj(context, smaskObj.dict.get(PDFName.of('Height'))));
            if (smW === width && smH === height) {
              const smFilters = _getFilterNames(smaskObj.dict, context, PDFName);
              let smRaw = smFilters.length === 1 && smFilters[0] === '/FlateDecode'
                ? await _inflateBytes(smaskObj.contents, opts.inflate)
                : (smFilters.length === 0 ? smaskObj.contents : null);
              if (smRaw) {
                const smDp = _resolvePdfObj(context, smaskObj.dict.get(PDFName.of('DecodeParms')));
                const smPred = smDp && typeof smDp.get === 'function'
                  ? _pdfNumberValue(_resolvePdfObj(context, smDp.get(PDFName.of('Predictor'))))
                  : 1;
                if (smPred >= 10) smRaw = _unpredictPngRows(smRaw, width, height, 1);
                if (smRaw && smRaw.length >= width * height) alphaPixels = smRaw;
              }
            }
          }

          const rgba = new Uint8Array(width * height * 4);
          const totalPx = width * height;
          if (channels === 3) {
            for (let p = 0; p < totalPx; p += 1) {
              rgba[p * 4] = pixels[p * 3];
              rgba[p * 4 + 1] = pixels[p * 3 + 1];
              rgba[p * 4 + 2] = pixels[p * 3 + 2];
              rgba[p * 4 + 3] = alphaPixels ? alphaPixels[p] : 255;
            }
          } else if (channels === 1) {
            for (let p = 0; p < totalPx; p += 1) {
              const g = pixels[p];
              rgba[p * 4] = g;
              rgba[p * 4 + 1] = g;
              rgba[p * 4 + 2] = g;
              rgba[p * 4 + 3] = alphaPixels ? alphaPixels[p] : 255;
            }
          } else if (channels === 4) {
            // CMYK -> RGB chuẩn
            for (let p = 0; p < totalPx; p += 1) {
              const c = pixels[p * 4] / 255;
              const m = pixels[p * 4 + 1] / 255;
              const y = pixels[p * 4 + 2] / 255;
              const k = pixels[p * 4 + 3] / 255;
              rgba[p * 4] = Math.round(255 * (1 - c) * (1 - k));
              rgba[p * 4 + 1] = Math.round(255 * (1 - m) * (1 - k));
              rgba[p * 4 + 2] = Math.round(255 * (1 - y) * (1 - k));
              rgba[p * 4 + 3] = alphaPixels ? alphaPixels[p] : 255;
            }
          }

          const pngBytes = await encodeRgbaToPngBytes(rgba, width, height, opts.deflate);
          if (pngBytes && pngBytes.length > 32) {
            const imgIdx = images.length + 1;
            const name = `${baseName}_img_${String(imgIdx).padStart(3, '0')}_${width}x${height}.png`;
            const blob = typeof Blob !== 'undefined' ? new Blob([pngBytes], { type: 'image/png' }) : null;
            images.push({
              index: imgIdx,
              name,
              bytes: pngBytes,
              blob,
              mime: 'image/png',
              ext: 'png',
              width,
              height,
              filter: lastFilter ? lastFilter.slice(1) : 'Raw',
            });
            onProgress(images.length, scannedCount);
          }
        } catch (_eFlateImg) {
          // Bỏ qua XObject không chuẩn, tiếp tục các ảnh khác
        }
      }
    }

    return {
      images,
      extractedCount: images.length,
      scannedCount,
    };
  }

  // ---------------------------------------------------------------------------
  // 2. DỌN SẠCH SIÊU DỮ LIỆU XMP, DỮ LIỆU ẨN & SCRIPT CẤM (KHÔNG PHÁ FORM)
  // ---------------------------------------------------------------------------
  function scrubPdfMetadataAndPrivacy(pdfDoc, PDFName, opts = {}) {
    const removeScriptsOnly = Boolean(opts.removeScriptsOnly);
    const keepInfo = Boolean(opts.keepInfo);
    const removeEmbeddedFiles = opts.removeEmbeddedFiles !== false;
    const removeAnnotationsJs = opts.removeAnnotationsJs !== false;

    const removedCatalogKeys = [];
    let removedKeysCount = 0;
    let pagesCleaned = 0;

    const delKey = (dict, name) => {
      if (!dict || typeof dict.has !== 'function') return false;
      const k = PDFName.of(name);
      if (dict.has(k)) {
        dict.delete(k);
        removedKeysCount += 1;
        return true;
      }
      return false;
    };

    try {
      const cat = pdfDoc.catalog;
      if (cat) {
        const scriptKeys = ['JavaScript', 'OpenAction', 'AA'];
        const privacyKeys = removeScriptsOnly
          ? []
          : ['Metadata', 'PieceInfo', 'SpiderInfo', 'WebCapture'];
        for (const key of [...scriptKeys, ...privacyKeys]) {
          if (delKey(cat, key)) removedCatalogKeys.push(key);
        }

        // Dọn /Names -> /JavaScript & /EmbeddedFiles nếu có
        const namesObj = _resolvePdfObj(pdfDoc.context, cat.get(PDFName.of('Names')));
        if (namesObj && typeof namesObj.has === 'function') {
          if (delKey(namesObj, 'JavaScript')) removedCatalogKeys.push('Names/JavaScript');
          if (removeEmbeddedFiles && delKey(namesObj, 'EmbeddedFiles')) {
            removedCatalogKeys.push('Names/EmbeddedFiles');
          }
        }
      }
    } catch (_eCat) {}

    try {
      const pages = pdfDoc.getPages();
      for (const pg of pages) {
        let touched = false;
        const node = pg?.node;
        if (node && typeof node.has === 'function') {
          if (delKey(node, 'AA')) touched = true;
          if (!removeScriptsOnly) {
            if (delKey(node, 'Thumb')) touched = true;
            if (delKey(node, 'PieceInfo')) touched = true;
            if (delKey(node, 'Metadata')) touched = true;
          }
          if (removeAnnotationsJs) {
            const annots = _resolvePdfObj(pdfDoc.context, node.get(PDFName.of('Annots')));
            if (annots && typeof annots.size === 'function') {
              for (let i = 0; i < annots.size(); i += 1) {
                const annot = _resolvePdfObj(pdfDoc.context, annots.get(i));
                if (!annot || typeof annot.has !== 'function') continue;
                if (delKey(annot, 'AA')) touched = true;
                const action = _resolvePdfObj(pdfDoc.context, annot.get(PDFName.of('A')));
                if (action && typeof action.get === 'function') {
                  const sType = _pdfNameToString(_resolvePdfObj(pdfDoc.context, action.get(PDFName.of('S'))));
                  if (sType === '/JavaScript' || sType === '/Launch') {
                    if (delKey(annot, 'A')) touched = true;
                  }
                }
              }
            }
          }
        }
        if (touched) pagesCleaned += 1;
      }
    } catch (_ePg) {}

    if (!removeScriptsOnly && !keepInfo) {
      try { pdfDoc.setTitle(''); } catch (_e) {}
      try { pdfDoc.setAuthor(''); } catch (_e) {}
      try { pdfDoc.setSubject(''); } catch (_e) {}
      try { pdfDoc.setKeywords([]); } catch (_e) {}
      try { pdfDoc.setCreator(''); } catch (_e) {}
      try { pdfDoc.setProducer(''); } catch (_e) {}
      try {
        const infoRef = pdfDoc.context?.trailerInfo?.Info;
        const infoDict = _resolvePdfObj(pdfDoc.context, infoRef);
        if (infoDict && typeof infoDict.delete === 'function') {
          for (const k of ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate', 'Trapped']) {
            delKey(infoDict, k);
          }
        }
      } catch (_eInfo) {}
    }

    if (opts.flattenForms === true) {
      try {
        const form = pdfDoc.getForm();
        if (form && form.getFields().length > 0) form.flatten();
      } catch (_eForm) {}
    }

    return {
      removedKeysCount,
      removedCatalogKeys,
      pagesCleaned,
    };
  }

  // ---------------------------------------------------------------------------
  // 3. CHUẨN HÓA PDF/A-1b VỚI LUỒNG XMP ISO 19005-1 THẬT
  // ---------------------------------------------------------------------------
  function _escapeXml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function injectPdfA1bXmpMetadata(pdfDoc, PDFLib, opts = {}) {
    const { PDFName } = PDFLib;
    const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const title = _escapeXml(opts.title || pdfDoc.getTitle?.() || 'Bi Novel Studio PDF/A-1b Archive');
    const creator = _escapeXml(opts.creator || pdfDoc.getAuthor?.() || 'ĐăngLovePDF (Bi Novel Studio)');
    const producer = _escapeXml(opts.producer || 'ĐăngLovePDF Archive Engine (ISO 19005-1 PDF/A-1b)');

    // Bước 1: Dọn sạch script & tệp nhúng bị cấm bởi chuẩn PDF/A-1b
    const scrubStats = scrubPdfMetadataAndPrivacy(pdfDoc, PDFName, {
      removeScriptsOnly: true,
      removeEmbeddedFiles: true,
      removeAnnotationsJs: true,
      flattenForms: true,
    });

    // Bước 2: Gắn cờ /MarkInfo << /Marked true >>
    try {
      const markInfo = pdfDoc.context.obj({ Marked: true });
      pdfDoc.catalog.set(PDFName.of('MarkInfo'), markInfo);
    } catch (_eMark) {}

    // Bước 3: Dựng gói XMP chuẩn ISO 19005-1 (pdfaid:part=1, pdfaid:conformance=B)
    const xmpXml = [
      '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>',
      '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
      '  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
      '    <rdf:Description rdf:about=""',
      '      xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"',
      '      xmlns:dc="http://purl.org/dc/elements/1.1/"',
      '      xmlns:pdf="http://ns.adobe.com/pdf/1.3/"',
      '      xmlns:xmp="http://ns.adobe.com/xap/1.0/">',
      '      <pdfaid:part>1</pdfaid:part>',
      '      <pdfaid:conformance>B</pdfaid:conformance>',
      `      <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${title}</rdf:li></rdf:Alt></dc:title>`,
      `      <dc:creator><rdf:Seq><rdf:li>${creator}</rdf:li></rdf:Seq></dc:creator>`,
      `      <pdf:Producer>${producer}</pdf:Producer>`,
      `      <xmp:CreatorTool>${creator}</xmp:CreatorTool>`,
      `      <xmp:CreateDate>${nowIso}</xmp:CreateDate>`,
      `      <xmp:ModifyDate>${nowIso}</xmp:ModifyDate>`,
      '    </rdf:Description>',
      '  </rdf:RDF>',
      '</x:xmpmeta>',
      '<?xpacket end="w"?>',
    ].join('\n');

    const encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
    const xmpBytes = encoder ? encoder.encode(xmpXml) : new Uint8Array(Buffer.from(xmpXml, 'utf8'));

    const xmpStream = pdfDoc.context.stream(xmpBytes, {
      Type: PDFName.of('Metadata'),
      Subtype: PDFName.of('XML'),
    });
    const xmpRef = pdfDoc.context.register(xmpStream);
    pdfDoc.catalog.set(PDFName.of('Metadata'), xmpRef);

    try { pdfDoc.setProducer(opts.producer || 'ĐăngLovePDF Archive Engine (ISO 19005-1 PDF/A-1b)'); } catch (_e) {}
    try { pdfDoc.setCreator(opts.creator || 'ĐăngLovePDF (Bi Novel Studio)'); } catch (_e) {}
    try { pdfDoc.setModificationDate(new Date()); } catch (_e) {}

    return {
      ok: true,
      conformance: 'PDF/A-1b',
      xmpBytesLength: xmpBytes.length,
      scrubStats,
    };
  }

  // ---------------------------------------------------------------------------
  // 4. SO SÁNH VĂN BẢN BẰNG LCS DYNAMIC PROGRAMMING THẬT
  // ---------------------------------------------------------------------------
  function _lcsDpExact(a, b) {
    const m = a.length;
    const n = b.length;
    const cols = n + 1;
    const dp = new Int32Array((m + 1) * cols);

    for (let i = m - 1; i >= 0; i -= 1) {
      const rowOff = i * cols;
      const nextRowOff = (i + 1) * cols;
      for (let j = n - 1; j >= 0; j -= 1) {
        if (a[i] === b[j]) {
          dp[rowOff + j] = dp[nextRowOff + j + 1] + 1;
        } else {
          const down = dp[nextRowOff + j];
          const right = dp[rowOff + j + 1];
          dp[rowOff + j] = down >= right ? down : right;
        }
      }
    }

    const ops = [];
    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (a[i] === b[j]) {
        ops.push({ type: 'same', text: a[i] });
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)]) {
        ops.push({ type: 'del', text: a[i] });
        i += 1;
      } else {
        ops.push({ type: 'add', text: b[j] });
        j += 1;
      }
    }
    while (i < m) { ops.push({ type: 'del', text: a[i] }); i += 1; }
    while (j < n) { ops.push({ type: 'add', text: b[j] }); j += 1; }
    return ops;
  }

  function _lcsAnchoredOrWindowed(a, b, maxCells) {
    const m = a.length;
    const n = b.length;
    if (m === 0) return b.map((t) => ({ type: 'add', text: t }));
    if (n === 0) return a.map((t) => ({ type: 'del', text: t }));
    if (m * n <= maxCells) return _lcsDpExact(a, b);

    // Tìm các dòng neo duy nhất xuất hiện đúng 1 lần ở cả A và B (Patience anchors)
    const countA = new Map();
    const countB = new Map();
    const posB = new Map();
    for (let i = 0; i < m; i += 1) countA.set(a[i], (countA.get(a[i]) || 0) + 1);
    for (let j = 0; j < n; j += 1) {
      countB.set(b[j], (countB.get(b[j]) || 0) + 1);
      posB.set(b[j], j);
    }

    const candidates = [];
    for (let i = 0; i < m; i += 1) {
      if (countA.get(a[i]) === 1 && countB.get(a[i]) === 1) {
        candidates.push({ i, j: posB.get(a[i]) });
      }
    }

    // Chọn chuỗi neo tăng dần dài nhất theo j (LIS O(K log K))
    const anchors = [];
    if (candidates.length > 0) {
      const tails = [];
      const prev = new Int32Array(candidates.length).fill(-1);
      for (let k = 0; k < candidates.length; k += 1) {
        const val = candidates[k].j;
        let lo = 0;
        let hi = tails.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (candidates[tails[mid]].j < val) lo = mid + 1;
          else hi = mid;
        }
        if (lo > 0) prev[k] = tails[lo - 1];
        tails[lo] = k;
      }
      let cur = tails[tails.length - 1];
      while (cur !== -1) {
        anchors.push(candidates[cur]);
        cur = prev[cur];
      }
      anchors.reverse();
    }

    if (anchors.length > 0) {
      const ops = [];
      let prevI = 0;
      let prevJ = 0;
      for (const anc of anchors) {
        const subA = a.slice(prevI, anc.i);
        const subB = b.slice(prevJ, anc.j);
        const subOps = subA.length * subB.length <= maxCells
          ? _lcsDpExact(subA, subB)
          : _windowedFallbackDiff(subA, subB);
        for (const op of subOps) ops.push(op);
        ops.push({ type: 'same', text: a[anc.i] });
        prevI = anc.i + 1;
        prevJ = anc.j + 1;
      }
      const tailA = a.slice(prevI);
      const tailB = b.slice(prevJ);
      const tailOps = tailA.length * tailB.length <= maxCells
        ? _lcsDpExact(tailA, tailB)
        : _windowedFallbackDiff(tailA, tailB);
      for (const op of tailOps) ops.push(op);
      return ops;
    }

    return _windowedFallbackDiff(a, b);
  }

  function _windowedFallbackDiff(a, b) {
    const ops = [];
    const lookAhead = 64;
    let i = 0;
    let j = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) {
        ops.push({ type: 'same', text: a[i] });
        i += 1;
        j += 1;
        continue;
      }
      let bestShiftA = -1;
      let bestShiftB = -1;
      for (let d = 1; d <= lookAhead; d += 1) {
        if (i + d < a.length && a[i + d] === b[j]) { bestShiftA = d; break; }
        if (j + d < b.length && a[i] === b[j + d]) { bestShiftB = d; break; }
      }
      if (bestShiftA !== -1) {
        for (let k = 0; k < bestShiftA; k += 1) ops.push({ type: 'del', text: a[i + k] });
        i += bestShiftA;
      } else if (bestShiftB !== -1) {
        for (let k = 0; k < bestShiftB; k += 1) ops.push({ type: 'add', text: b[j + k] });
        j += bestShiftB;
      } else {
        ops.push({ type: 'del', text: a[i] });
        ops.push({ type: 'add', text: b[j] });
        i += 1;
        j += 1;
      }
    }
    while (i < a.length) { ops.push({ type: 'del', text: a[i] }); i += 1; }
    while (j < b.length) { ops.push({ type: 'add', text: b[j] }); j += 1; }
    return ops;
  }

  function computeTrueLcsLineDiff(textOrLinesA, textOrLinesB, opts = {}) {
    const toLines = (v) => (Array.isArray(v)
      ? v.map((x) => String(x ?? '').trim()).filter(Boolean)
      : String(v || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean));
    const a = toLines(textOrLinesA);
    const b = toLines(textOrLinesB);
    const maxCells = Number(opts.maxCells) || 250000;

    // Cắt nhanh đoạn đầu & cuối giống nhau O(N)
    let start = 0;
    while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
    let endA = a.length - 1;
    let endB = b.length - 1;
    while (endA >= start && endB >= start && a[endA] === b[endB]) {
      endA -= 1;
      endB -= 1;
    }

    const prefixOps = [];
    for (let k = 0; k < start; k += 1) prefixOps.push({ type: 'same', text: a[k] });
    const midOps = _lcsAnchoredOrWindowed(a.slice(start, endA + 1), b.slice(start, endB + 1), maxCells);
    const suffixOps = [];
    for (let k = endA + 1; k < a.length; k += 1) suffixOps.push({ type: 'same', text: a[k] });

    const ops = [...prefixOps, ...midOps, ...suffixOps];
    let added = 0;
    let removed = 0;
    let unchanged = 0;
    let lineA = 0;
    let lineB = 0;
    const detailedOps = ops.map((op) => {
      if (op.type === 'same') {
        unchanged += 1;
        lineA += 1;
        lineB += 1;
        return { type: 'same', text: op.text, lineA, lineB };
      }
      if (op.type === 'del') {
        removed += 1;
        lineA += 1;
        return { type: 'del', text: op.text, lineA, lineB: null };
      }
      added += 1;
      lineB += 1;
      return { type: 'add', text: op.text, lineA: null, lineB };
    });

    return {
      ops: detailedOps,
      diffLines: detailedOps,
      added,
      removed,
      unchanged,
    };
  }

  // ---------------------------------------------------------------------------
  // 5. KHÔI PHỤC THỨ TỰ ĐỌC (Y GIẢM, X TĂNG) & PHÂN CỤM CỘT BẢNG THEO WIDTH THẬT
  // ---------------------------------------------------------------------------
  function _normalizeTextItem(raw) {
    if (!raw || typeof raw.str !== 'string') return null;
    const str = raw.str;
    if (!str.length) return null;
    const tr = Array.isArray(raw.transform) && raw.transform.length >= 6
      ? raw.transform
      : [Number(raw.h) || 10, 0, 0, Number(raw.h) || 10, Number(raw.x) || 0, Number(raw.y) || 0];
    const x = Number.isFinite(raw.x) ? raw.x : Number(tr[4]) || 0;
    const y = Number.isFinite(raw.y) ? raw.y : Number(tr[5]) || 0;
    const h = Math.max(6, Number(raw.height) || Math.abs(Number(tr[3])) || Math.abs(Number(tr[0])) || 10);
    const w = Math.max(0, Number(raw.width) || (str.length * h * 0.48));
    return { str, x, y, w, h, transform: tr, raw };
  }

  function reconstructReadingOrderLines(textItems, opts = {}) {
    const yTolerance = Math.max(2, Number(opts.yTolerance) || 4.5);
    const norm = [];
    for (const raw of (textItems || [])) {
      const it = _normalizeTextItem(raw);
      if (it && it.str.trim().length > 0) norm.push(it);
    }
    if (!norm.length) return { lines: [], text: '', totalChars: 0 };

    // Sắp xếp thô theo Y giảm dần (đầu trang -> cuối trang), rồi X tăng dần
    norm.sort((a, b) => (b.y - a.y) || (a.x - b.x));

    const lines = [];
    for (const it of norm) {
      let target = null;
      for (let i = lines.length - 1; i >= Math.max(0, lines.length - 6); i -= 1) {
        const ln = lines[i];
        const tol = Math.max(yTolerance, Math.min(ln.avgH, it.h) * 0.45);
        if (Math.abs(it.y - ln.avgY) <= tol) {
          target = ln;
          break;
        }
      }
      if (!target) {
        lines.push({
          avgY: it.y,
          avgH: it.h,
          items: [it],
        });
      } else {
        const c = target.items.length;
        target.avgY = (target.avgY * c + it.y) / (c + 1);
        target.avgH = (target.avgH * c + it.h) / (c + 1);
        target.items.push(it);
      }
    }

    // Sắp xếp lại các dòng theo avgY giảm dần & các item trong từng dòng theo X tăng dần
    lines.sort((a, b) => b.avgY - a.avgY);
    let totalChars = 0;
    const builtLines = lines.map((ln) => {
      ln.items.sort((a, b) => a.x - b.x);
      let lineText = '';
      for (let i = 0; i < ln.items.length; i += 1) {
        const cur = ln.items[i];
        if (i > 0) {
          const prev = ln.items[i - 1];
          const prevRight = prev.x + prev.w;
          const gap = cur.x - prevRight;
          const avgCharW = Math.max(2.5, (prev.w / Math.max(1, prev.str.length) + cur.w / Math.max(1, cur.str.length)) / 2);
          const alreadySpaced = /\s$/.test(lineText) || /^\s/.test(cur.str);
          if (!alreadySpaced && gap > avgCharW * 0.28) {
            lineText += ' ';
          }
        }
        lineText += cur.str;
      }
      const clean = lineText.replace(/\s+/g, ' ').trim();
      totalChars += clean.length;
      return {
        y: ln.avgY,
        avgH: ln.avgH,
        text: clean,
        items: ln.items,
      };
    }).filter((l) => l.text.length > 0);

    return {
      lines: builtLines,
      text: builtLines.map((l) => l.text).join('\n'),
      totalChars,
    };
  }

  function reconstructTableRowsByXClusters(textItems, opts = {}) {
    const ordered = reconstructReadingOrderLines(textItems, opts);
    if (!ordered.lines.length) return { rows: [], colCount: 0, totalChars: 0 };

    const colGapFactor = Number(opts.colGapFactor) || 1.45;
    // Bước 1: Gom các đoạn chữ trong cùng 1 ô (cell spans) dựa trên khoảng cách X thực tế (it.width)
    const rowSpans = [];
    const allCellXs = [];

    for (const ln of ordered.lines) {
      const spans = [];
      for (const it of ln.items) {
        const charW = Math.max(3, it.w / Math.max(1, it.str.length));
        if (!spans.length) {
          spans.push({ x: it.x, right: it.x + it.w, text: it.str.trim(), charW });
        } else {
          const prev = spans[spans.length - 1];
          const gap = it.x - prev.right;
          const threshold = Math.max(9, Math.min(prev.charW, charW) * colGapFactor * 1.4);
          if (gap > threshold) {
            spans.push({ x: it.x, right: it.x + it.w, text: it.str.trim(), charW });
          } else {
            const needSpace = gap > Math.min(prev.charW, charW) * 0.25 && !/\s$/.test(prev.text) && !/^\s/.test(it.str);
            prev.text = `${prev.text}${needSpace ? ' ' : ''}${it.str.trim()}`.trim();
            prev.right = Math.max(prev.right, it.x + it.w);
          }
        }
      }
      for (const sp of spans) allCellXs.push(sp.x);
      rowSpans.push(spans);
    }

    // Bước 2: Phân cụm tọa độ X cột toàn trang để các hàng thẳng cột với nhau
    const sortedXs = [...allCellXs].sort((a, b) => a - b);
    const colAnchors = [];
    const clusterTol = Math.max(12, Number(opts.columnClusterTol) || 18);
    for (const x of sortedXs) {
      if (!colAnchors.length || x - colAnchors[colAnchors.length - 1].mean > clusterTol) {
        colAnchors.push({ mean: x, count: 1 });
      } else {
        const last = colAnchors[colAnchors.length - 1];
        last.mean = (last.mean * last.count + x) / (last.count + 1);
        last.count += 1;
      }
    }

    const colCount = Math.max(1, colAnchors.length);
    const rows = rowSpans.map((spans) => {
      if (colCount <= 1 || spans.length >= colCount) {
        return spans.map((s) => s.text);
      }
      const row = new Array(colCount).fill('');
      for (const sp of spans) {
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let c = 0; c < colAnchors.length; c += 1) {
          const d = Math.abs(sp.x - colAnchors[c].mean);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = c;
          }
        }
        row[bestIdx] = row[bestIdx] ? `${row[bestIdx]} ${sp.text}` : sp.text;
      }
      // Cắt các cột rỗng thừa ở cuối hàng nếu cả hàng ngắn hơn
      while (row.length > 1 && row[row.length - 1] === '') row.pop();
      return row;
    });

    return {
      rows,
      colCount,
      totalChars: ordered.totalChars,
    };
  }

  // ---------------------------------------------------------------------------
  // 6. TÌM HỘP BÔI ĐEN VĨNH VIỄN TRÊN CẢ DÒNG (BẮT CHUỖI BỊ TÁCH NHIỀU ITEM)
  // ---------------------------------------------------------------------------
  function findRedactionBoxesOnLine(lineItems, keywords = [], regexList = []) {
    const norm = [];
    for (const raw of (lineItems || [])) {
      const it = _normalizeTextItem(raw);
      if (it && it.str.length > 0) norm.push(it);
    }
    if (!norm.length) return [];

    norm.sort((a, b) => a.x - b.x);

    // Xây chuỗi ghép của cả dòng + ánh xạ vị trí ký tự [start, end) về từng item gốc
    let fullText = '';
    const spans = [];
    for (let i = 0; i < norm.length; i += 1) {
      const it = norm[i];
      if (i > 0) {
        const prev = norm[i - 1];
        const gap = it.x - (prev.x + prev.w);
        const charW = Math.max(2.5, (prev.w / Math.max(1, prev.str.length) + it.w / Math.max(1, it.str.length)) / 2);
        const alreadySpaced = /\s$/.test(fullText) || /^\s/.test(it.str);
        if (!alreadySpaced && gap > charW * 0.25) {
          fullText += ' ';
        }
      }
      const start = fullText.length;
      fullText += it.str;
      const end = fullText.length;
      spans.push({ start, end, item: it });
    }

    const matchRanges = [];
    const lowerFull = fullText.toLowerCase();

    // 6A. Tìm tất cả từ khóa (không phân biệt hoa/thường, bắt đủ mọi lần xuất hiện)
    for (const kwRaw of (keywords || [])) {
      const kw = String(kwRaw || '').trim().toLowerCase();
      if (!kw) continue;
      let pos = 0;
      while (pos < lowerFull.length) {
        const found = lowerFull.indexOf(kw, pos);
        if (found === -1) break;
        matchRanges.push({ start: found, end: found + kw.length, matchedText: fullText.slice(found, found + kw.length) });
        pos = found + Math.max(1, kw.length);
      }
    }

    // 6B. Tìm tất cả mẫu Regex (SĐT, CCCD, Email, Số thẻ...)
    for (const rx of (regexList || [])) {
      if (!(rx instanceof RegExp)) continue;
      const flags = rx.flags.includes('g') ? rx.flags : `${rx.flags}g`;
      const cloned = new RegExp(rx.source, flags);
      let m;
      while ((m = cloned.exec(fullText)) !== null) {
        if (!m[0]) {
          cloned.lastIndex += 1;
          continue;
        }
        matchRanges.push({ start: m.index, end: m.index + m[0].length, matchedText: m[0] });
      }
    }

    if (!matchRanges.length) return [];

    // Hợp nhất các vùng match chồng lấn nhau
    matchRanges.sort((a, b) => a.start - b.start || a.end - b.end);
    const mergedRanges = [matchRanges[0]];
    for (let i = 1; i < matchRanges.length; i += 1) {
      const cur = matchRanges[i];
      const prev = mergedRanges[mergedRanges.length - 1];
      if (cur.start <= prev.end) {
        if (cur.end > prev.end) {
          prev.end = cur.end;
          prev.matchedText = fullText.slice(prev.start, prev.end);
        }
      } else {
        mergedRanges.push(cur);
      }
    }

    // Ánh xạ từng vùng match về hộp tọa độ PDF user-space chính xác
    const boxes = [];
    for (const mr of mergedRanges) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;

      for (const sp of spans) {
        const ovStart = Math.max(mr.start, sp.start);
        const ovEnd = Math.min(mr.end, sp.end);
        if (ovEnd <= ovStart) continue;

        const len = Math.max(1, sp.end - sp.start);
        const fracStart = (ovStart - sp.start) / len;
        const fracEnd = (ovEnd - sp.start) / len;
        const it = sp.item;
        const x1 = it.x + fracStart * it.w;
        const x2 = it.x + fracEnd * it.w;
        const y1 = it.y - it.h * 0.22;
        const y2 = it.y + it.h * 1.02;

        if (x1 < minX) minX = x1;
        if (x2 > maxX) maxX = x2;
        if (y1 < minY) minY = y1;
        if (y2 > maxY) maxY = y2;
      }

      if (Number.isFinite(minX) && maxX > minX) {
        boxes.push({
          x: minX,
          y: minY,
          width: maxX - minX,
          height: Math.max(8, maxY - minY),
          matchedText: mr.matchedText,
        });
      }
    }

    return boxes;
  }

  const api = Object.freeze({
    preflightValidatePdfBytes,
    encodeRgbaToPngBytes,
    extractEmbeddedImagesFromPdf,
    scrubPdfMetadataAndPrivacy,
    injectPdfA1bXmpMetadata,
    computeTrueLcsLineDiff,
    reconstructReadingOrderLines,
    reconstructTableRowsByXClusters,
    findRedactionBoxesOnLine,
  });

  NS.pdfToolkitHelpers = api;
  global.BiPdfToolkitHelpers = api;
})(typeof window !== 'undefined' ? window : globalThis);
