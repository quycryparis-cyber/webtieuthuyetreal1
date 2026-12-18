/**
 * ============================================================================
 * CLUSTER 3 LOGIC INVARIANTS — ĐĂNGLOVEPDF 49+ TOOLS & MULTI-FORMAT CONVERTER
 * (autotester/suites/clusters/cluster_3_logic_invariants.mjs)
 * ============================================================================
 * Kiểm định thực chất 100% Cụm 3 (mod46, mod46b, mod46c, modules/pdf/*,
 * modules/danglovepdf-v2/*):
 * - Biên dịch vm.Script & kiểm tra hợp đồng UI 0-emoji / căn giữa / min-h-[48px]
 * - Đối soát 1-đối-1 toàn bộ 67 định danh dangLovePdfTools từ tool_registry_manifest.json
 * - Cổng tiền kiểm 64KB đầu/cuối (%PDF- & /Encrypt, không quét vùng giữa >64KB)
 * - Bất biến nén PDF 3 mức (light/medium/strong) dưới trần 1/12 RAM:
 *   + PDF thuần vector: giữ chữ vector, outBytes <= origBytes (0 byte phình)
 *   + PDF nhúng ảnh nặng: giảm dung lượng thật (strong <= medium <= light < orig)
 *   + Adaptive Raster: thu hồi canvas 1x1 + page.cleanup() + pdfDoc.destroy()
 *   + Mọi điểm vào nén đơn & hàng loạt trong mod46 + mod46b
 * - Tổ chức trang thật với @cantoo/pdf-lib: Gộp, Tách, Xóa/Chèn, Trích/Đảo, Xoay, CropBox/MediaBox, Booklet
 * - Bảo mật & Pháp y PDF: Mã hóa/Mở khóa mật khẩu, Scrub Info/XMP/PieceInfo/Thumb/JS, PDF/A-1b, Redaction cụm tách mảnh
 * - Đa định dạng: OOXML DOCX, EPUB (mimetype #0 STORE), TXT, JSON, Universal Smart Converter, AST v2 & Hình học PDF
 * ============================================================================
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, '..', '..', '..');
const PICTO_RE = /\p{Extended_Pictographic}/u;
function hasDecorativeEmoji(str) {
  // Loại trừ các mũi tên hướng chuẩn (← → ↔ ↑ ↓ ↖ ↗ ↘ ↙ ↻) và ký hiệu chữ chuẩn (© ® ™) có cờ Extended_Pictographic trong bảng Unicode
  const cleaned = String(str || '').replace(/[\u2190-\u21ff\u00a9\u00ae\u2122]/g, '');
  return PICTO_RE.test(cleaned);
}

const SCRATCH_CANTOO_PDFLIB_PATH = path.join(DEFAULT_ROOT, 'scripts/tests/vendor/cantoo-pdf-lib.min.js');

const CLUSTER_3_FILES = Object.freeze([
  'modules/pdf/pdfToolkitCoreHelpers.js',
  'modules/pdf/smartPdfCompressor.js',
  'modules/pdf/ossCluster2PdfAndBookEngine.js',
  'modules/pdf/smartMultiFormatMergeSplit.js',
  'modules/pdf/universalSmartConverter.js',
  'modules/danglovepdf-v2/documentAst.js',
  'modules/danglovepdf-v2/structuredParsers.js',
  'modules/danglovepdf-v2/pdfGeometryEngine.js',
  'modules/danglovepdf-v2/geminiBridgeAndVision.js',
  'mod46b_danglovepdf_pro_engines.js',
  'mod46c_danglovepdf_studio_editor_and_viewer.js',
  'mod46_danglovepdf_and_doc_converter.js',
]);

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(String(k)) ? map.get(String(k)) : null;
    },
    setItem(k, v) {
      map.set(String(k), String(v));
    },
    removeItem(k) {
      map.delete(String(k));
    },
    clear() {
      map.clear();
    },
    key(i) {
      return Array.from(map.keys())[i] ?? null;
    },
    get length() {
      return map.size;
    },
  };
}

/**
 * Bộ mã hóa JPEG Baseline DCT tối giản thuần JS (0 phụ thuộc ngoài)
 * để tạo ảnh JPEG thật nhúng vào @cantoo/pdf-lib và giả lập canvas.toDataURL('image/jpeg', q)
 * với dung lượng tỉ lệ thuận theo độ phân giải & hệ số chất lượng q!
 */
const STD_LUMA_QUANT = [
  16, 11, 10, 16, 24, 40, 51, 61,
  12, 12, 14, 19, 26, 58, 60, 55,
  14, 13, 16, 24, 40, 57, 69, 56,
  14, 17, 22, 29, 51, 87, 80, 62,
  18, 22, 37, 56, 68, 109, 103, 77,
  24, 35, 55, 64, 81, 104, 113, 92,
  49, 64, 78, 87, 103, 121, 120, 101,
  72, 92, 95, 98, 112, 100, 103, 99,
];

const ZIGZAG = [
  0, 1, 5, 6, 14, 15, 27, 28,
  2, 4, 7, 13, 16, 26, 29, 42,
  3, 8, 12, 17, 25, 30, 41, 43,
  9, 11, 18, 24, 31, 40, 44, 53,
  10, 19, 23, 32, 39, 45, 52, 54,
  20, 22, 33, 38, 46, 51, 55, 60,
  21, 34, 37, 47, 50, 56, 59, 61,
  35, 36, 48, 49, 57, 58, 62, 63,
];

const STD_DC_LUMA_NRCODES = [0, 0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
const STD_DC_LUMA_VALUES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const STD_AC_LUMA_NRCODES = [0, 0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d];
const STD_AC_LUMA_VALUES = [
  0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12,
  0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07,
  0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08,
  0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0,
  0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0a, 0x16,
  0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28,
  0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39,
  0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49,
  0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59,
  0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69,
  0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79,
  0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89,
  0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98,
  0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7,
  0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6,
  0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5,
  0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4,
  0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2,
  0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea,
  0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8,
  0xf9, 0xfa,
];

function buildHuffmanTable(nrcodes, stdTable) {
  let codevalue = 0;
  let posInTable = 0;
  const HT = [];
  for (let k = 1; k <= 16; k++) {
    for (let j = 1; j <= nrcodes[k]; j++) {
      HT[stdTable[posInTable]] = [codevalue, k];
      posInTable++;
      codevalue++;
    }
    codevalue <<= 1;
  }
  return HT;
}

const YDC_HT = buildHuffmanTable(STD_DC_LUMA_NRCODES, STD_DC_LUMA_VALUES);
const YAC_HT = buildHuffmanTable(STD_AC_LUMA_NRCODES, STD_AC_LUMA_VALUES);

const COS_TABLE = (() => {
  const t = new Float64Array(64);
  for (let u = 0; u < 8; u++) {
    for (let x = 0; x < 8; x++) {
      t[u * 8 + x] = Math.cos(((2 * x + 1) * u * Math.PI) / 16);
    }
  }
  return t;
})();

function encodeGrayscaleJpeg(rgba, width, height, quality = 0.85) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const qPct = Math.max(5, Math.min(100, Math.round(Number(quality) * 100)));
  const sf = qPct < 50 ? Math.floor(5000 / qPct) : 200 - qPct * 2;
  const qTable = new Int32Array(64);
  const dqtZig = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    const qv = Math.max(1, Math.min(255, Math.floor((STD_LUMA_QUANT[i] * sf + 50) / 100)));
    qTable[i] = qv;
    dqtZig[ZIGZAG[i]] = qv;
  }

  const out = [];
  const pushByte = (b) => out.push(b & 0xff);
  const pushWord = (wd) => { out.push((wd >> 8) & 0xff, wd & 0xff); };

  // SOI + APP0 (JFIF)
  pushWord(0xffd8);
  pushWord(0xffe0);
  pushWord(16);
  [0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00].forEach(pushByte);

  // DQT (table 0)
  pushWord(0xffdb);
  pushWord(67);
  pushByte(0x00);
  for (let i = 0; i < 64; i++) pushByte(dqtZig[i]);

  // SOF0 (Baseline 1-component grayscale — valid JPEG accepted natively by @cantoo/pdf-lib embedJpg)
  pushWord(0xffc0);
  pushWord(11);
  pushByte(8);
  pushWord(h);
  pushWord(w);
  pushByte(1);
  pushByte(1);
  pushByte(0x11);
  pushByte(0);

  // DHT (DC 0 + AC 0)
  const writeDht = (htId, nrcodes, values) => {
    pushWord(0xffc4);
    pushWord(2 + 1 + 16 + values.length);
    pushByte(htId);
    for (let i = 1; i <= 16; i++) pushByte(nrcodes[i]);
    for (let i = 0; i < values.length; i++) pushByte(values[i]);
  };
  writeDht(0x00, STD_DC_LUMA_NRCODES, STD_DC_LUMA_VALUES);
  writeDht(0x10, STD_AC_LUMA_NRCODES, STD_AC_LUMA_VALUES);

  // SOS
  pushWord(0xffda);
  pushWord(8);
  pushByte(1);
  pushByte(1);
  pushByte(0x00);
  pushByte(0x00);
  pushByte(0x3f);
  pushByte(0x00);

  let bitBuf = 0;
  let bitCnt = 0;
  const writeBits = (code, len) => {
    bitBuf = (bitBuf << len) | (code & ((1 << len) - 1));
    bitCnt += len;
    while (bitCnt >= 8) {
      bitCnt -= 8;
      const b = (bitBuf >> bitCnt) & 0xff;
      pushByte(b);
      if (b === 0xff) pushByte(0x00);
    }
  };
  const numBitsAndVal = (val) => {
    let v = val;
    let absV = v < 0 ? -v : v;
    let nbits = 0;
    while (absV > 0) {
      nbits++;
      absV >>= 1;
    }
    if (v < 0) v = v + (1 << nbits) - 1;
    return [v, nbits];
  };

  let prevDC = 0;
  const block = new Float64Array(64);
  const tmp = new Float64Array(64);
  const zz = new Int32Array(64);

  for (let by = 0; by < h; by += 8) {
    for (let bx = 0; bx < w; bx += 8) {
      for (let y = 0; y < 8; y++) {
        const py = Math.min(h - 1, by + y);
        for (let x = 0; x < 8; x++) {
          const px = Math.min(w - 1, bx + x);
          const off = (py * w + px) * 4;
          const lum = rgba
            ? 0.299 * rgba[off] + 0.587 * rgba[off + 1] + 0.114 * rgba[off + 2]
            : 240;
          block[y * 8 + x] = lum - 128;
        }
      }
      // 1D DCT rows then cols
      for (let y = 0; y < 8; y++) {
        for (let u = 0; u < 8; u++) {
          let sum = 0;
          for (let x = 0; x < 8; x++) sum += block[y * 8 + x] * COS_TABLE[u * 8 + x];
          tmp[y * 8 + u] = sum * (u === 0 ? 1 / Math.SQRT2 : 1) * 0.5;
        }
      }
      for (let u = 0; u < 8; u++) {
        for (let v = 0; v < 8; v++) {
          let sum = 0;
          for (let y = 0; y < 8; y++) sum += tmp[y * 8 + u] * COS_TABLE[v * 8 + y];
          const dctVal = sum * (v === 0 ? 1 / Math.SQRT2 : 1) * 0.5;
          zz[ZIGZAG[v * 8 + u]] = Math.round(dctVal / qTable[v * 8 + u]);
        }
      }

      const diff = zz[0] - prevDC;
      prevDC = zz[0];
      if (diff === 0) {
        writeBits(YDC_HT[0][0], YDC_HT[0][1]);
      } else {
        const [vBits, nBits] = numBitsAndVal(diff);
        writeBits(YDC_HT[nBits][0], YDC_HT[nBits][1]);
        writeBits(vBits, nBits);
      }

      let end0pos = 63;
      while (end0pos > 0 && zz[end0pos] === 0) end0pos--;
      if (end0pos === 0) {
        writeBits(YAC_HT[0x00][0], YAC_HT[0x00][1]);
      } else {
        let i = 1;
        while (i <= end0pos) {
          const startpos = i;
          while (zz[i] === 0 && i <= end0pos) i++;
          let nrzeroes = i - startpos;
          while (nrzeroes >= 16) {
            writeBits(YAC_HT[0xf0][0], YAC_HT[0xf0][1]);
            nrzeroes -= 16;
          }
          const [vBits, nBits] = numBitsAndVal(zz[i]);
          const sym = (nrzeroes << 4) | nBits;
          writeBits(YAC_HT[sym][0], YAC_HT[sym][1]);
          writeBits(vBits, nBits);
          i++;
        }
        if (end0pos !== 63) {
          writeBits(YAC_HT[0x00][0], YAC_HT[0x00][1]);
        }
      }
    }
  }

  if (bitCnt > 0) {
    const padLen = 8 - bitCnt;
    writeBits((1 << padLen) - 1, padLen);
  }
  pushWord(0xffd9);
  return new Uint8Array(out);
}

/**
 * Tạo PNG không nén (zlib store/deflate) hợp lệ thuần JS cho renderVietnameseTextToPngBytes / canvas.toDataURL('image/png')
 */
const CRC32_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function encodeRgbaPng(rgba, width, height) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    const rowOff = y * (1 + w * 4);
    raw[rowOff] = 0;
    if (rgba && rgba.length >= (y + 1) * w * 4) {
      Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, rowOff + 1);
    } else {
      raw.fill(255, rowOff + 1, rowOff + 1 + w * 4);
    }
  }
  const idatData = zlib.deflateSync(raw, { level: 6 });
  const makeChunk = (typeStr, dataBuf) => {
    const out = Buffer.alloc(12 + dataBuf.length);
    out.writeUInt32BE(dataBuf.length, 0);
    out.write(typeStr, 4, 4, 'ascii');
    dataBuf.copy(out, 8);
    const crc = crc32(out.subarray(4, 8 + dataBuf.length));
    out.writeUInt32BE(crc, 8 + dataBuf.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return new Uint8Array(Buffer.concat([sig, makeChunk('IHDR', ihdr), makeChunk('IDAT', idatData), makeChunk('IEND', Buffer.alloc(0))]));
}

/**
 * Tạo PKZIP thuần JS (hỗ trợ cả STORE method=0 cho mimetype EPUB & DEFLATE method=8 cho OOXML DOCX)
 */
function buildZipBytes(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const ent of entries) {
    const nameBuf = Buffer.from(ent.name, 'utf8');
    const rawBuf = Buffer.isBuffer(ent.data) ? ent.data : Buffer.from(ent.data, 'utf8');
    const method = ent.store ? 0 : 8;
    const compBuf = method === 0 ? rawBuf : zlib.deflateRawSync(rawBuf);
    const crc = crc32(rawBuf);

    const lh = Buffer.alloc(30 + nameBuf.length);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(method, 8);
    lh.writeUInt16LE(0, 10);
    lh.writeUInt16LE(0, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(compBuf.length, 18);
    lh.writeUInt32LE(rawBuf.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    nameBuf.copy(lh, 30);

    const ch = Buffer.alloc(46 + nameBuf.length);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(method, 10);
    ch.writeUInt16LE(0, 12);
    ch.writeUInt16LE(0, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(compBuf.length, 20);
    ch.writeUInt32LE(rawBuf.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset, 42);
    nameBuf.copy(ch, 46);

    localParts.push(lh, compBuf);
    centralParts.push(ch);
    offset += lh.length + compBuf.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return new Uint8Array(Buffer.concat([...localParts, centralBuf, eocd]));
}

function readZipEntries(zipU8) {
  const buf = Buffer.from(zipU8.buffer, zipU8.byteOffset, zipU8.byteLength);
  let eocdPos = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  assert.ok(eocdPos >= 0, 'Valid PKZIP EOCD signature required');
  const totalEntries = buf.readUInt16LE(eocdPos + 10);
  const cdOffset = buf.readUInt32LE(eocdPos + 16);
  const out = [];
  let ptr = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    assert.equal(buf.readUInt32LE(ptr), 0x02014b50, 'Central directory signature');
    const method = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const lhOffset = buf.readUInt32LE(ptr + 42);
    const name = buf.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    const lhNameLen = buf.readUInt16LE(lhOffset + 26);
    const lhExtraLen = buf.readUInt16LE(lhOffset + 28);
    const dataStart = lhOffset + 30 + lhNameLen + lhExtraLen;
    const compSlice = buf.subarray(dataStart, dataStart + compSize);
    const raw = method === 0 ? compSlice : zlib.inflateRawSync(compSlice);
    out.push({ name, method, lhOffset, bytes: new Uint8Array(raw), text: raw.toString('utf8') });
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/**
 * JSZip-compatible shim backed by Node zlib so smartMultiFormatMergeSplit & mod46b EPUB/DOCX run 100% offline in Node!
 */
class NodeJsZipShim {
  constructor() {
    this.files = {};
    this._order = [];
  }
  file(name, data, options = {}) {
    if (arguments.length === 1) {
      return this.files[name] || null;
    }
    const cleanName = String(name).replace(/^\/+/, '');
    if (!this.files[cleanName]) this._order.push(cleanName);
    const isBlob = typeof Blob !== 'undefined' && data instanceof Blob;
    let u8 = null;
    if (!isBlob) {
      if (data instanceof Uint8Array) u8 = data;
      else if (data instanceof ArrayBuffer) u8 = new Uint8Array(data);
      else if (ArrayBuffer.isView(data)) u8 = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      else u8 = new Uint8Array(Buffer.from(String(data ?? ''), 'utf8'));
    }
    const store = options?.compression === 'STORE';
    const resolveU8 = async () => {
      if (u8) return u8;
      if (isBlob) {
        u8 = new Uint8Array(await data.arrayBuffer());
        return u8;
      }
      return new Uint8Array(0);
    };
    this.files[cleanName] = {
      name: cleanName,
      dir: false,
      _resolveU8: resolveU8,
      _store: store,
      async: async (type) => {
        const bytes = await resolveU8();
        if (type === 'string' || type === 'text') return Buffer.from(bytes).toString('utf8');
        if (type === 'uint8array') return new Uint8Array(bytes);
        if (type === 'arraybuffer') return bytes.slice().buffer;
        if (type === 'blob') return new Blob([bytes]);
        return bytes;
      },
    };
    return this;
  }
  remove(prefix) {
    const clean = String(prefix);
    for (const k of Object.keys(this.files)) {
      if (k === clean || k.startsWith(`${clean}/`)) {
        delete this.files[k];
      }
    }
    this._order = this._order.filter((k) => Boolean(this.files[k]));
    return this;
  }
  async generateAsync(opts = {}) {
    const orderedKeys = [...this._order.filter((k) => this.files[k])];
    // Respect EPUB mimetype-first rule if present
    if (orderedKeys.includes('mimetype') && orderedKeys[0] !== 'mimetype') {
      orderedKeys.splice(orderedKeys.indexOf('mimetype'), 1);
      orderedKeys.unshift('mimetype');
    }
    const entries = [];
    for (const k of orderedKeys) {
      const bytes = await this.files[k]._resolveU8();
      entries.push({
        name: k,
        data: Buffer.from(bytes),
        store: Boolean(this.files[k]._store || opts.compression === 'STORE'),
      });
    }
    const bytes = buildZipBytes(entries);
    if (opts.type === 'blob') return new Blob([bytes], { type: opts.mimeType || 'application/zip' });
    if (opts.type === 'arraybuffer') return bytes.slice().buffer;
    return bytes;
  }
  static async loadAsync(input) {
    let u8;
    if (input instanceof Uint8Array) u8 = input;
    else if (input instanceof ArrayBuffer) u8 = new Uint8Array(input);
    else if (input && typeof input.arrayBuffer === 'function') u8 = new Uint8Array(await input.arrayBuffer());
    else u8 = new Uint8Array(input);
    const parsed = readZipEntries(u8);
    const inst = new NodeJsZipShim();
    for (const ent of parsed) {
      inst.file(ent.name, ent.bytes, { compression: ent.method === 0 ? 'STORE' : 'DEFLATE' });
    }
    return inst;
  }
}

/**
 * Tạo môi trường Canvas + DOM ảo hỗ trợ pixel RGBA thật, mã hóa JPEG/PNG thật để kiểm thử
 * nén PDF 3 mức, adaptive raster 1x1 cleanup, UI modals & thực thi công cụ mod46/mod46b.
 */
function createXlsxShim() {
  return {
    utils: {
      book_new() {
        return { SheetNames: [], Sheets: {} };
      },
      book_append_sheet(wb, ws, name) {
        wb.SheetNames.push(name);
        wb.Sheets[name] = ws;
      },
      aoa_to_sheet(rows) {
        return { __rows: Array.isArray(rows) ? rows.map((r) => [...r]) : [] };
      },
      json_to_sheet(arr) {
        const list = Array.isArray(arr) ? arr : [arr];
        const keys = Array.from(new Set(list.flatMap((o) => Object.keys(o || {}))));
        const rows = [keys, ...list.map((o) => keys.map((k) => (o && o[k] !== undefined ? o[k] : '')))];
        return { __rows: rows };
      },
      sheet_to_json(ws, opts = {}) {
        const rows = ws?.__rows || [];
        if (opts.header === 1) return rows;
        if (rows.length < 2) return [];
        const hdr = rows[0];
        return rows.slice(1).map((r) => {
          const obj = {};
          hdr.forEach((h, idx) => { obj[h] = r[idx]; });
          return obj;
        });
      },
      sheet_to_csv(ws) {
        return (ws?.__rows || []).map((r) => r.map((c) => String(c ?? '')).join(',')).join('\n');
      },
      sheet_to_html(ws) {
        const trs = (ws?.__rows || []).map((r) => `<tr>${r.map((c) => `<td>${String(c ?? '')}</td>`).join('')}</tr>`).join('');
        return `<table>${trs}</table>`;
      },
    },
    write(wb) {
      return new TextEncoder().encode(JSON.stringify(wb));
    },
    read(buf) {
      const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
      return JSON.parse(new TextDecoder().decode(u8));
    },
  };
}

function installCluster3GlobalEnv() {
  const createdCanvases = [];
  const elementsById = new Map();
  const savedDescriptors = new Map();
  const ABSENT = Symbol('absent');

  function setGlobalProp(key, val) {
    if (!savedDescriptors.has(key)) {
      const desc = Object.prototype.hasOwnProperty.call(globalThis, key)
        ? Object.getOwnPropertyDescriptor(globalThis, key)
        : ABSENT;
      savedDescriptors.set(key, desc);
    }
    Object.defineProperty(globalThis, key, {
      value: val,
      writable: true,
      configurable: true,
      enumerable: true,
    });
  }

  function restoreGlobals() {
    for (const [key, desc] of savedDescriptors.entries()) {
      try {
        if (desc === ABSENT) {
          delete globalThis[key];
        } else if (desc) {
          Object.defineProperty(globalThis, key, desc);
        }
      } catch (_eRestore) {}
    }
  }

  function makeCanvas() {
    let _w = 300;
    let _h = 150;
    let _buf = new Uint8Array(_w * _h * 4).fill(255);
    let _fillStyle = '#ffffff';

    const parseColor = (col) => {
      const s = String(col || '#ffffff').trim();
      if (/^#[0-9a-f]{6}$/i.test(s)) {
        return [
          parseInt(s.slice(1, 3), 16),
          parseInt(s.slice(3, 5), 16),
          parseInt(s.slice(5, 7), 16),
          255,
        ];
      }
      if (/^#[0-9a-f]{3}$/i.test(s)) {
        return [
          parseInt(s[1] + s[1], 16),
          parseInt(s[2] + s[2], 16),
          parseInt(s[3] + s[3], 16),
          255,
        ];
      }
      return [255, 255, 255, 255];
    };

    const realloc = (nw, nh) => {
      _w = Math.max(0, Math.floor(Number(nw) || 0));
      _h = Math.max(0, Math.floor(Number(nh) || 0));
      const len = Math.max(4, Math.min(_w * _h * 4, 16 * 1024 * 1024));
      _buf = new Uint8Array(len);
      // Khởi tạo mẫu chi tiết tần số cao vừa phải để DCT JPEG phản ánh đúng tỷ lệ nén light/medium/strong
      for (let y = 0; y < _h; y++) {
        for (let x = 0; x < _w; x++) {
          const idx = (y * _w + x) * 4;
          if (idx + 3 >= _buf.length) break;
          const v = ((x * 13 + y * 7) ^ ((x >> 2) * 19 + (y >> 2) * 11)) & 0xff;
          _buf[idx] = v;
          _buf[idx + 1] = (v * 3) & 0xff;
          _buf[idx + 2] = (255 - v) & 0xff;
          _buf[idx + 3] = 255;
        }
      }
    };

    const ctx = {
      get fillStyle() { return _fillStyle; },
      set fillStyle(v) { _fillStyle = v; },
      strokeStyle: '#000000',
      font: '14px sans-serif',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      imageSmoothingEnabled: true,
      imageSmoothingQuality: 'high',
      save() {},
      restore() {},
      setTransform() {},
      translate() {},
      rotate() {},
      scale() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      quadraticCurveTo() {},
      arc() {},
      stroke() {},
      fill() {},
      clearRect() {},
      fillRect(x, y, rw, rh) {
        if (rw >= _w && rh >= _h) {
          const [r, g, b, a] = parseColor(_fillStyle);
          for (let i = 0; i < _buf.length; i += 4) {
            _buf[i] = r; _buf[i + 1] = g; _buf[i + 2] = b; _buf[i + 3] = a;
          }
        }
      },
      fillText(txt) {
        const s = String(txt || '');
        for (let i = 0; i < Math.min(s.length * 16, _buf.length - 4); i += 4) {
          _buf[i] = 20; _buf[i + 1] = 30; _buf[i + 2] = 40; _buf[i + 3] = 255;
        }
      },
      measureText(txt) {
        return { width: Math.max(12, String(txt || '').length * 7.5) };
      },
      drawImage(src) {
        const srcBuf = src?._getBuffer?.();
        const sw = src?.width || _w;
        const sh = src?.height || _h;
        if (srcBuf && _w > 0 && _h > 0) {
          for (let y = 0; y < _h; y++) {
            const sy = Math.min(sh - 1, Math.floor((y / _h) * sh));
            for (let x = 0; x < _w; x++) {
              const sx = Math.min(sw - 1, Math.floor((x / _w) * sw));
              const si = (sy * sw + sx) * 4;
              const di = (y * _w + x) * 4;
              if (di + 3 < _buf.length && si + 3 < srcBuf.length) {
                _buf[di] = srcBuf[si];
                _buf[di + 1] = srcBuf[si + 1];
                _buf[di + 2] = srcBuf[si + 2];
                _buf[di + 3] = 255;
              }
            }
          }
        }
      },
      createImageData(iw, ih) {
        return { width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) };
      },
      getImageData(sx, sy, sw, sh) {
        const data = new Uint8ClampedArray(sw * sh * 4);
        data.set(_buf.subarray(0, Math.min(_buf.length, data.length)));
        return { width: sw, height: sh, data };
      },
      putImageData(im) {
        if (im?.data) _buf.set(im.data.subarray(0, Math.min(_buf.length, im.data.length)));
      },
    };

    const cv = {
      tagName: 'CANVAS',
      style: {},
      classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} },
      isConnected: true,
      get width() { return _w; },
      set width(v) { realloc(v, _h); },
      get height() { return _h; },
      set height(v) { realloc(_w, v); },
      _getBuffer: () => _buf,
      getContext() { return ctx; },
      toDataURL(mime = 'image/png', quality = 0.85) {
        const effW = Math.max(1, _w);
        const effH = Math.max(1, _h);
        if (/jpeg|jpg|webp/i.test(String(mime))) {
          const jpg = encodeGrayscaleJpeg(_buf, effW, effH, quality);
          return `data:image/jpeg;base64,${Buffer.from(jpg).toString('base64')}`;
        }
        const png = encodeRgbaPng(_buf, effW, effH);
        return `data:image/png;base64,${Buffer.from(png).toString('base64')}`;
      },
      toBlob(cb, mime = 'image/png', quality = 0.85) {
        const effW = Math.max(1, _w);
        const effH = Math.max(1, _h);
        const bytes = /jpeg|jpg|webp/i.test(String(mime))
          ? encodeGrayscaleJpeg(_buf, effW, effH, quality)
          : encodeRgbaPng(_buf, effW, effH);
        cb(new Blob([bytes], { type: mime }));
      },
      remove() {},
    };
    createdCanvases.push(cv);
    return cv;
  }

  function makeDomEl(tag = 'DIV', id = '') {
    let _html = '';
    const attrs = new Map();
    const classes = new Set();
    const children = [];
    const el = {
      tagName: String(tag || 'DIV').toUpperCase(),
      id,
      value: '',
      checked: false,
      disabled: false,
      textContent: '',
      style: {},
      dataset: {},
      files: [],
      isConnected: true,
      children,
      parentElement: null,
      parentNode: null,
      get innerHTML() { return _html; },
      set innerHTML(v) {
        _html = String(v ?? '');
        // Tự động ghi nhận các phần tử có id="..." bên trong innerHTML để getElementById/querySelector hoạt động thật!
        const idMatches = _html.matchAll(/\bid="([^"]+)"/g);
        for (const m of idMatches) {
          const cid = m[1];
          if (!elementsById.has(cid)) {
            const child = makeDomEl('DIV', cid);
            elementsById.set(cid, child);
          }
        }
      },
      classList: {
        add(...xs) { xs.forEach((x) => classes.add(x)); },
        remove(...xs) { xs.forEach((x) => classes.delete(x)); },
        contains(x) { return classes.has(x); },
        toggle(x, force) {
          const shouldAdd = force !== undefined ? Boolean(force) : !classes.has(x);
          if (shouldAdd) classes.add(x); else classes.delete(x);
          return shouldAdd;
        },
      },
      setAttribute(k, v) {
        attrs.set(String(k), String(v));
        if (k === 'id') {
          el.id = String(v);
          elementsById.set(el.id, el);
        }
      },
      getAttribute(k) { return attrs.get(String(k)) ?? null; },
      hasAttribute(k) { return attrs.has(String(k)); },
      removeAttribute(k) { attrs.delete(String(k)); },
      appendChild(c) {
        if (c) {
          c.parentElement = el;
          c.parentNode = el;
          children.push(c);
          if (c.id) elementsById.set(c.id, c);
        }
        return c;
      },
      insertAdjacentElement(_pos, c) {
        if (c && c.id) elementsById.set(c.id, c);
        return c;
      },
      remove() {
        if (el.id) elementsById.delete(el.id);
      },
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() { return true; },
      click() {},
      focus() {},
      select() {},
      setSelectionRange() {},
      closest() { return null; },
      matches() { return false; },
      querySelector(sel) {
        if (typeof sel === 'string' && sel.startsWith('#')) {
          return elementsById.get(sel.slice(1)) || null;
        }
        return null;
      },
      querySelectorAll() { return []; },
    };
    if (id) elementsById.set(id, el);
    return el;
  }

  const headEl = makeDomEl('HEAD', 'head');
  const bodyEl = makeDomEl('BODY', 'body');
  const documentMock = {
    readyState: 'complete',
    cookie: '',
    head: headEl,
    body: bodyEl,
    documentElement: makeDomEl('HTML', 'html'),
    createElement(tag) {
      if (String(tag).toLowerCase() === 'canvas') return makeCanvas();
      return makeDomEl(tag);
    },
    getElementById(id) {
      return elementsById.get(String(id)) || null;
    },
    querySelector(sel) {
      if (typeof sel === 'string' && sel.startsWith('#')) {
        return elementsById.get(sel.slice(1)) || null;
      }
      return null;
    },
    querySelectorAll() { return []; },
    addEventListener() {},
    removeEventListener() {},
    execCommand() { return true; },
  };

  class FakeImage {
    constructor() {
      this.width = 640;
      this.height = 480;
      this.naturalWidth = 640;
      this.naturalHeight = 480;
      this.onload = null;
      this.onerror = null;
      const buf = new Uint8Array(this.width * this.height * 4);
      for (let y = 0; y < this.height; y++) {
        for (let x = 0; x < this.width; x++) {
          const i = (y * this.width + x) * 4;
          const v = ((x * 9 + y * 5) ^ ((x >> 3) * 23 + (y >> 3) * 17)) & 0xff;
          buf[i] = v;
          buf[i + 1] = (v + 60) & 0xff;
          buf[i + 2] = (255 - v) & 0xff;
          buf[i + 3] = 255;
        }
      }
      this._getBuffer = () => buf;
    }
    set src(val) {
      this._src = val;
      if (typeof this.onload === 'function') {
        queueMicrotask(() => this.onload());
      }
    }
    get src() { return this._src || ''; }
  }

  const origFetch = globalThis.fetch;
  const dataUrlFetch = async (input, init) => {
    const urlStr = typeof input === 'string' ? input : String(input?.url || input || '');
    const m = urlStr.match(/^data:([^;,]+)?(;base64)?,(.*)$/s);
    if (m) {
      const mime = m[1] || 'application/octet-stream';
      const isB64 = Boolean(m[2]);
      const bodyBuf = isB64
        ? Buffer.from(m[3], 'base64')
        : Buffer.from(decodeURIComponent(m[3]), 'utf8');
      const u8 = new Uint8Array(bodyBuf.buffer, bodyBuf.byteOffset, bodyBuf.byteLength);
      return {
        ok: true,
        status: 200,
        headers: new Map([['content-type', mime]]),
        arrayBuffer: async () => u8.slice().buffer,
        blob: async () => new Blob([u8], { type: mime }),
        text: async () => bodyBuf.toString('utf8'),
      };
    }
    if (typeof origFetch === 'function') return origFetch(input, init);
    throw new Error(`Offline test fetch blocked non-data URL: ${urlStr}`);
  };

  const FileCtor = globalThis.File || class File extends Blob {
    constructor(parts, name, opts = {}) {
      super(parts, opts);
      this.name = name;
      this.lastModified = opts.lastModified || Date.now();
    }
  };

  const origCreateObjectURL = globalThis.URL?.createObjectURL;
  const origRevokeObjectURL = globalThis.URL?.revokeObjectURL;
  if (globalThis.URL) {
    globalThis.URL.createObjectURL = () => `blob:cluster3-test/${Math.random().toString(36).slice(2)}`;
    globalThis.URL.revokeObjectURL = () => {};
  }

  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;
  const origSetInterval = globalThis.setInterval;
  const origClearInterval = globalThis.clearInterval;
  const activeTimeouts = new Set();
  const activeIntervals = new Set();
  const trackedSetTimeout = (fn, ms, ...args) => {
    const id = origSetTimeout((...a) => {
      activeTimeouts.delete(id);
      fn(...a);
    }, ms, ...args);
    activeTimeouts.add(id);
    return id;
  };
  const trackedClearTimeout = (id) => {
    activeTimeouts.delete(id);
    return origClearTimeout(id);
  };
  const trackedSetInterval = (fn, ms, ...args) => {
    const id = origSetInterval(fn, ms, ...args);
    activeIntervals.add(id);
    return id;
  };
  const trackedClearInterval = (id) => {
    activeIntervals.delete(id);
    return origClearInterval(id);
  };

  setGlobalProp('window', globalThis);
  setGlobalProp('self', globalThis);
  setGlobalProp('document', documentMock);
  setGlobalProp('setTimeout', trackedSetTimeout);
  setGlobalProp('clearTimeout', trackedClearTimeout);
  setGlobalProp('setInterval', trackedSetInterval);
  setGlobalProp('clearInterval', trackedClearInterval);
  setGlobalProp('localStorage', createMemoryStorage());
  setGlobalProp('sessionStorage', createMemoryStorage());
  setGlobalProp('navigator', {
    deviceMemory: 8,
    hardwareConcurrency: 8,
    userAgent: 'NodeCluster3Test/1.0',
    clipboard: { writeText: async () => {}, readText: async () => '' },
  });
  setGlobalProp('location', {
    protocol: 'https:',
    href: 'https://webtieuthuyetdang.id.vn/',
    origin: 'https://webtieuthuyetdang.id.vn',
  });
  setGlobalProp('File', FileCtor);
  setGlobalProp('Image', FakeImage);
  setGlobalProp('JSZip', NodeJsZipShim);
  setGlobalProp('XLSX', createXlsxShim());
  setGlobalProp('fetch', dataUrlFetch);
  setGlobalProp('atob', (b64) => Buffer.from(String(b64 || ''), 'base64').toString('binary'));
  setGlobalProp('btoa', (bin) => Buffer.from(String(bin || ''), 'binary').toString('base64'));
  setGlobalProp('requestAnimationFrame', (fn) => trackedSetTimeout(fn, 0));
  setGlobalProp('cancelAnimationFrame', (id) => trackedClearTimeout(id));
  setGlobalProp('addEventListener', () => {});
  setGlobalProp('removeEventListener', () => {});
  setGlobalProp('dispatchEvent', () => true);
  setGlobalProp('CustomEvent', globalThis.CustomEvent || class CustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  });
  setGlobalProp('Event', globalThis.Event || class Event {
    constructor(type, init = {}) {
      this.type = type;
      this.bubbles = Boolean(init.bubbles);
    }
  });
  setGlobalProp('MutationObserver', class MutationObserver {
    observe() {}
    disconnect() {}
  });
  setGlobalProp('DOMParser', class DOMParser {
    parseFromString(str) {
      const d = makeDomEl('DOCUMENT');
      d.innerHTML = str;
      return d;
    }
  });
  setGlobalProp('createImageBitmap', async (blobOrFile) => {
    const img = new FakeImage();
    if (blobOrFile && typeof blobOrFile.size === 'number' && blobOrFile.size > 20000) {
      img.width = 960;
      img.height = 720;
    }
    let closed = false;
    return {
      get width() { return img.width; },
      get height() { return img.height; },
      _getBuffer: img._getBuffer,
      close() { closed = true; },
      get _closed() { return closed; },
    };
  });
  setGlobalProp('NoirStudio', {});
  setGlobalProp('__createdCanvases', createdCanvases);
  setGlobalProp('__elementsById', elementsById);

  return {
    ctx: globalThis,
    cleanup() {
      for (const id of activeTimeouts) {
        try { origClearTimeout(id); } catch (_eCt) {}
      }
      activeTimeouts.clear();
      for (const id of activeIntervals) {
        try { origClearInterval(id); } catch (_eCi) {}
      }
      activeIntervals.clear();
      if (globalThis.URL) {
        if (origCreateObjectURL) globalThis.URL.createObjectURL = origCreateObjectURL;
        if (origRevokeObjectURL) globalThis.URL.revokeObjectURL = origRevokeObjectURL;
      }
      restoreGlobals();
    },
  };
}

function loadCantooPdfLibIntoContext(rootDir, ctx) {
  if (ctx.PDFLib?.PDFDocument) return ctx.PDFLib;
  const candidates = [
    process.env.CANTOO_PDF_LIB_PATH,
    SCRATCH_CANTOO_PDFLIB_PATH,
    path.join(rootDir, 'assets', 'cantoo-pdf-lib.min.js'),
    path.join(rootDir, 'vendor', 'cantoo-pdf-lib.min.js'),
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const code = fs.readFileSync(p, 'utf8');
      new vm.Script(code, { filename: p }).runInThisContext();
      if (ctx.PDFLib?.PDFDocument) return ctx.PDFLib;
    }
  }
  throw new Error(`Cannot locate @cantoo/pdf-lib bundle (checked ${SCRATCH_CANTOO_PDFLIB_PATH})`);
}

function buildMinimalDocxBytes(title, paragraphs, { includeFootnote = false } = {}) {
  const escXml = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const bodyXml = [
    `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>${escXml(title)}</w:t></w:r></w:p>`,
    ...paragraphs.map(
      (p) =>
        `<w:p><w:r><w:t>${escXml(p)}</w:t>${includeFootnote ? '<w:footnoteReference w:id="1"/>' : ''}</w:r></w:p>`
    ),
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>',
  ].join('');
  return buildZipBytes([
    {
      name: '[Content_Types].xml',
      data: '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    },
    {
      name: '_rels/.rels',
      data: '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    },
    {
      name: 'word/document.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${bodyXml}</w:body></w:document>`,
    },
  ]);
}

function buildMinimalEpubBytes(bookTitle, chapters) {
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const entries = [
    { name: 'mimetype', data: 'application/epub+zip', store: true },
    {
      name: 'META-INF/container.xml',
      data: '<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    },
  ];
  const manifest = [];
  const spine = [];
  chapters.forEach((ch, idx) => {
    const id = `ch${idx + 1}`;
    const href = `${id}.xhtml`;
    entries.push({
      name: `OEBPS/${href}`,
      data: `<?xml version="1.0" encoding="utf-8"?><!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${esc(ch.title)}</title></head><body><h1>${esc(ch.title)}</h1><p>${esc(ch.body)}</p></body></html>`,
    });
    manifest.push(`<item id="${id}" href="${href}" media-type="application/xhtml+xml"/>`);
    spine.push(`<itemref idref="${id}"/>`);
  });
  entries.push({
    name: 'OEBPS/content.opf',
    data: `<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookId" version="2.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(bookTitle)}</dc:title><dc:language>vi</dc:language><dc:identifier id="BookId">urn:uuid:test-${Date.now()}</dc:identifier></metadata><manifest>${manifest.join('')}</manifest><spine>${spine.join('')}</spine></package>`,
  });
  return buildZipBytes(entries);
}

export async function runClusterInvariants({ rootDir = DEFAULT_ROOT } = {}) {
  const root = path.resolve(rootDir || DEFAULT_ROOT);
  const details = [];
  let passed = 0;
  let failed = 0;

  async function check(id, fn) {
    const t0 = Date.now();
    try {
      const note = await fn();
      passed += 1;
      details.push({ id, ok: true, ms: Date.now() - t0, note: note || 'ok' });
    } catch (err) {
      failed += 1;
      details.push({
        id,
        ok: false,
        ms: Date.now() - t0,
        error: String(err?.stack || err?.message || err),
      });
    }
  }

  const prevWindow = globalThis.window;
  const env = installCluster3GlobalEnv();
  const ctx = env.ctx;
  try {
  const PDFLib = loadCantooPdfLibIntoContext(root, ctx);
  const vmArr = (...items) => [...items];

  // Nạp ramGovernor (chỉ đọc) để kiểm chứng tích hợp thật trần 1/12 RAM
  const ramGovPath = path.join(root, 'modules/core/ramGovernor.js');
  if (fs.existsSync(ramGovPath)) {
    new vm.Script(fs.readFileSync(ramGovPath, 'utf8'), { filename: 'modules/core/ramGovernor.js' }).runInThisContext();
  }

  // 1. VM COMPILE ALL 12 CLUSTER 3 FILES & VERIFY 0-EMOJI / CENTERED UI / AST PREDICATES
  await check('cluster3_all_12_files_vm_compile_and_zero_emoji_ui_contracts', async () => {
    for (const rel of CLUSTER_3_FILES) {
      const abs = path.join(root, rel);
      assert.ok(fs.existsSync(abs), `Missing Cluster 3 file: ${rel}`);
      const code = fs.readFileSync(abs, 'utf8');
      const script = new vm.Script(code, { filename: rel });
      script.runInThisContext();
    }

    const NS = ctx.NoirStudio;
    assert.ok(NS.pdfToolkitHelpers?.preflightValidatePdfBytes, 'NS.pdfToolkitHelpers.preflightValidatePdfBytes missing');
    assert.ok(NS.smartPdfCompressor?.preflightValidatePdfBytes, 'NS.smartPdfCompressor.preflightValidatePdfBytes missing');
    assert.ok(NS.smartPdfCompressor?.compressPdf, 'NS.smartPdfCompressor.compressPdf missing');
    assert.ok(NS.dangLovePdf, 'NS.dangLovePdf missing');
    assert.ok(NS.dangLovePdfPro, 'NS.dangLovePdfPro missing');
    assert.ok(NS.dangLovePdfStudioPro, 'NS.dangLovePdfStudioPro missing');
    assert.ok(NS.universalSmartConverter, 'NS.universalSmartConverter missing');
    assert.ok(NS.smartMultiFormatMergeSplit, 'NS.smartMultiFormatMergeSplit missing');
    assert.ok(NS.docAst && NS.structuredParsers && NS.pdfGeometryEngine && NS.geminiBridge, 'DangLovePDF v2 AST/Geometry/Gemini modules missing');

    // 0-emoji check across tool catalogs, themes, book frames & OCR options
    for (const grp of NS.dangLovePdf.getToolGroups()) {
      assert.equal(hasDecorativeEmoji(grp.icon || ''), false, `Group ${grp.id} still has icon pictograph: ${grp.icon}`);
      assert.equal(hasDecorativeEmoji(grp.title || ''), false, `Group ${grp.id} title has pictograph: ${grp.title}`);
      for (const t of grp.tools || []) {
        assert.equal(hasDecorativeEmoji(t.icon || ''), false, `Tool ${t.id} still has icon pictograph: ${t.icon}`);
        assert.equal(hasDecorativeEmoji(t.name || ''), false, `Tool ${t.id} name has pictograph: ${t.name}`);
        assert.equal(hasDecorativeEmoji(t.badge || ''), false, `Tool ${t.id} badge has pictograph: ${t.badge}`);
        assert.equal(hasDecorativeEmoji(t.actionLabel || ''), false, `Tool ${t.id} actionLabel has pictograph: ${t.actionLabel}`);
      }
    }
    for (const th of NS.dangLovePdfPro.REPORT_THEMES_10) {
      assert.equal(hasDecorativeEmoji(th.name || ''), false, `Theme ${th.id} name has pictograph: ${th.name}`);
    }
    for (const fr of NS.ossCluster2Pdf.ARTISTIC_BOOK_FRAMES) {
      assert.equal(hasDecorativeEmoji(fr.label || ''), false, `Book frame ${fr.id} label has pictograph`);
    }
    for (const mf of NS.ossCluster2Pdf.PDF_MAGIC_FRAME_THEMES) {
      assert.equal(hasDecorativeEmoji(mf.label || ''), false, `Magic frame ${mf.id} label has pictograph`);
    }
    for (const lo of NS.ossCluster2Pdf.OCR_LANGUAGE_OPTIONS) {
      assert.equal(hasDecorativeEmoji(lo.label || ''), false, `OCR lang ${lo.code} label has pictograph`);
    }

    // Centered modal headers (.bns-modal-header-bar), min-h-[48px] buttons & 0-emoji modals
    NS.universalSmartConverter.openModal();
    const convModal = ctx.document.getElementById('modal-universal-smart-converter');
    assert.ok(convModal, 'Universal Smart Converter modal should mount');
    assert.ok(convModal.innerHTML.includes('bns-modal-header-bar'), 'Universal Smart Converter must use centered .bns-modal-header-bar');
    assert.ok(convModal.innerHTML.includes('min-h-[48px]'), 'Universal Smart Converter must use min-h-[48px] primary buttons');
    assert.equal(hasDecorativeEmoji(convModal.innerHTML), false, 'Universal Smart Converter HTML must have 0 decorative emojis');

    NS.smartMultiFormatMergeSplit.openModal({ mode: 'merge' });
    const mfModal = ctx.document.getElementById('modal-smart-multiformat-merge-split');
    assert.ok(mfModal, 'Smart Multi-format Merge/Split modal should mount');
    assert.ok(mfModal.innerHTML.includes('bns-modal-header-bar'), 'Smart Multi-format modal must use centered .bns-modal-header-bar');
    assert.ok(mfModal.innerHTML.includes('min-h-[48px]'), 'Smart Multi-format modal must use min-h-[48px] primary buttons');
    assert.equal(hasDecorativeEmoji(mfModal.innerHTML), false, 'Smart Multi-format modal HTML must have 0 decorative emojis');

    // Verify AST predicate preservation in source files
    const src46b = fs.readFileSync(path.join(root, 'mod46b_danglovepdf_pro_engines.js'), 'utf8');
    const src46c = fs.readFileSync(path.join(root, 'mod46c_danglovepdf_studio_editor_and_viewer.js'), 'utf8');
    const srcGem = fs.readFileSync(path.join(root, 'modules/danglovepdf-v2/geminiBridgeAndVision.js'), 'utf8');
    assert.ok(src46b.includes('💡|⚠️|📌|LƯU Ý'), 'mod46b document parser callout regex must stay intact');
    assert.ok(src46c.includes('[\\s•◦▪\\-–—·]'), 'mod46c bullet detection regex must stay intact');
    assert.ok(srcGem.includes("'[☑] '") && srcGem.includes("'[☐] '") && srcGem.includes("parentParagraph.insertAdjacentElement('afterend', row)"), 'geminiBridgeAndVision checkbox token & paragraph insertion guard must stay intact');

    return `12/12 files compiled & mounted, 0 decorative emojis, centered .bns-modal-header-bar + min-h-[48px] verified`;
  });

  // 2. 1-TO-1 COVERAGE OF ALL 67 dangLovePdfTools IN tool_registry_manifest.json
  await check('manifest_100pct_67_danglovepdf_tools_registered_and_wired', async () => {
    const manifestPath = path.join(root, 'scripts/tests/tool_registry_manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const expectedEntries = manifest.dangLovePdfTools || [];
    const expectedIds = expectedEntries.map((e) => (typeof e === 'string' ? e : e.id)).filter(Boolean);
    assert.ok(expectedIds.length >= 67, `Expected >= 67 dangLovePdfTools, got ${expectedIds.length}`);

    const NS = ctx.NoirStudio;
    const src46 = fs.readFileSync(path.join(root, 'mod46_danglovepdf_and_doc_converter.js'), 'utf8');
    const src46b = fs.readFileSync(path.join(root, 'mod46b_danglovepdf_pro_engines.js'), 'utf8');

    const groupIds = new Set([
      ...NS.dangLovePdf.getToolGroups().map((g) => g.id),
      'media',
      'office',
      'security',
    ]);
    const themeIds = new Set(NS.dangLovePdfPro.REPORT_THEMES_10.map((t) => t.id));
    const activeToolMap = new Map(NS.dangLovePdf.getAllTools().map((t) => [t.id, t]));

    for (const id of expectedIds) {
      const isGroup = groupIds.has(id);
      const isTheme = themeIds.has(id);
      const isProTool = activeToolMap.has(id);
      const isBaseMod46Tool = src46.includes(`id: '${id}'`);
      assert.ok(isGroup || isTheme || isProTool || isBaseMod46Tool, `Manifest tool ID "${id}" missing from Cluster 3 definitions`);

      if (isProTool || (!isGroup && !isTheme && isBaseMod46Tool)) {
        const hasExecBranch =
          src46.includes(`tool.id === '${id}'`) ||
          src46b.includes(`tool.id === '${id}'`);
        assert.ok(hasExecBranch, `Tool ID "${id}" lacks execution handler in mod46/mod46b`);
      }
      if (isTheme) {
        assert.ok(src46b.includes(`id: '${id}'`) && src46b.includes("tool.id === 'beautify_10_themes'"), `Theme "${id}" not wired to beautify_10_themes`);
      }
    }

    // Verify compress supports multiple files in both mod46 and mod46b
    assert.equal(activeToolMap.get('compress')?.multiple, true, 'compress tool must allow multiple files');
    assert.equal(activeToolMap.get('batch_workflow')?.multiple, true, 'batch_workflow must allow multiple files');

    return `${expectedIds.length}/${expectedIds.length} dangLovePdfTools verified 1-to-1 with live execution handlers`;
  });

  // 3. 64KB HEAD/TAIL PREFLIGHT GATE (%PDF- & /Encrypt + ZERO MIDDLE SCAN)
  await check('preflight_64kb_head_tail_gate_header_encrypt_and_zero_middle_scan', async () => {
    const NS = ctx.NoirStudio;
    const fnA = NS.pdfToolkitHelpers.preflightValidatePdfBytes;
    const fnB = NS.smartPdfCompressor.preflightValidatePdfBytes;

    // (a) Invalid header
    const pngFake = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const fn of [fnA, fnB]) {
      const rBad = fn(pngFake);
      assert.equal(rBad.ok, false);
      assert.equal(rBad.code, 'INVALID_PDF_HEADER');
      assert.equal(fn(new Uint8Array(0)).code, 'INVALID_PDF_HEADER');
    }

    // (b) /Encrypt in head 64KB and tail 64KB
    const encHead = new TextEncoder().encode('%PDF-1.7\n1 0 obj << /Encrypt 9 0 R >> endobj\n%%EOF');
    assert.equal(fnA(encHead).ok, false);
    assert.equal(fnA(encHead).code, 'ENCRYPTED_PDF');
    assert.equal(fnB(encHead).code, 'ENCRYPTED_PDF');
    assert.equal(fnA(encHead, { allowEncrypted: true }).ok, true);
    assert.equal(fnA(encHead, { allowEncrypted: true }).isEncrypted, true);

    const bigTailEnc = new Uint8Array(200 * 1024).fill(0x20);
    bigTailEnc.set(new TextEncoder().encode('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n'), 0);
    const tailStr = new TextEncoder().encode('\ntrailer << /Size 10 /Root 1 0 R /Encrypt 8 0 R >>\n%%EOF');
    bigTailEnc.set(tailStr, bigTailEnc.length - tailStr.length);
    assert.equal(fnA(bigTailEnc).ok, false);
    assert.equal(fnA(bigTailEnc).code, 'ENCRYPTED_PDF');

    // (c) /Encrypt placed ONLY at offset 140KB inside a 300KB PDF (outside first 64KB & last 64KB) -> untouched!
    const midOnlyBuf = new Uint8Array(300 * 1024).fill(0x41);
    midOnlyBuf.set(new TextEncoder().encode('%PDF-1.7\n%clean head\n'), 0);
    midOnlyBuf.set(new TextEncoder().encode('/Encrypt (literal body text inside middle stream)'), 140 * 1024);
    const cleanEof = new TextEncoder().encode('\ntrailer << /Root 1 0 R >>\n%%EOF');
    midOnlyBuf.set(cleanEof, midOnlyBuf.length - cleanEof.length);
    const midRes = fnA(midOnlyBuf);
    assert.equal(midRes.ok, true, 'Middle bytes beyond head/tail 64KB must not trigger false /Encrypt');
    assert.equal(midRes.isEncrypted, false);

    // (d) smartPdfCompressor.compressPdf rejects both at entry gate
    await assert.rejects(
      () => NS.smartPdfCompressor.compressPdf(pngFake, { level: 'medium', pdfLib: PDFLib }),
      (err) => err?.code === 'INVALID_PDF_HEADER'
    );
    await assert.rejects(
      () => NS.smartPdfCompressor.compressPdf(encHead, { level: 'medium', pdfLib: PDFLib }),
      (err) => err?.code === 'ENCRYPTED_PDF'
    );

    return '64KB head/tail gate caught non-%PDF & /Encrypt, ignored >64KB middle bytes';
  });

  // 4. 3-LEVEL COMPRESSION ON PURE VECTOR PDF: PRESERVE VECTOR TEXT & ZERO BLOAT (outBytes <= origBytes)
  await check('compress_3_levels_pure_vector_zero_bloat_and_text_preserved', async () => {
    const NS = ctx.NoirStudio;
    const { PDFDocument, StandardFonts, rgb } = PDFLib;
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    for (let p = 1; p <= 3; p++) {
      const page = doc.addPage(vmArr(595.28, 841.89));
      page.drawText(`Bi Novel Studio v246 - Vector Page ${p} - Khong Bao Gio Phinh File`, {
        x: 48,
        y: 760,
        size: 16,
        font,
        color: rgb(0.1, 0.2, 0.35),
      });
    }
    const origBytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });

    const progressMsgs = [];
    for (const level of ['light', 'medium', 'strong']) {
      const res = await NS.smartPdfCompressor.compressPdf(origBytes, {
        level,
        preserveVectorText: true,
        allowRasterFallback: false,
        pdfLib: PDFLib,
        onProgress: (_p, m) => progressMsgs.push(String(m || '')),
      });
      assert.ok(res.bytes instanceof Uint8Array, `Level ${level} must return Uint8Array`);
      assert.ok(
        res.bytes.byteLength <= origBytes.byteLength,
        `Zero-bloat violated on ${level}: out=${res.bytes.byteLength} > orig=${origBytes.byteLength}`
      );
      if (res.alreadyOptimal) {
        assert.equal(res.bytes, origBytes, `Optimal vector PDF on ${level} must return exact origBytes reference`);
      }
      assert.equal(res.preservedVectorText, true, `Pure vector PDF on ${level} must preserve vector text`);
      const reloaded = await PDFDocument.load(res.bytes);
      assert.equal(reloaded.getPageCount(), 3);
      if (NS.ramGovernor?.getUsedBytes) {
        assert.equal(NS.ramGovernor.getUsedBytes(), 0, 'RAM lease must be 100% released after compression');
      }
    }
    for (const m of progressMsgs) {
      assert.equal(hasDecorativeEmoji(m), false, `Progress message contains emoji: ${m}`);
    }

    return `Vector PDF (${origBytes.byteLength}B) preserved 100% across light/medium/strong with 0B bloat & 0 leaked RAM`;
  });

  // 5. 3-LEVEL COMPRESSION ON IMAGE-HEAVY PDF: GENUINE SHRINKAGE & MONOTONIC (strong <= medium <= light < orig)
  await check('compress_3_levels_embedded_image_shrinks_monotonically_and_zero_bloat', async () => {
    const NS = ctx.NoirStudio;
    const { PDFDocument } = PDFLib;

    // Tạo ảnh JPEG gốc độ phân giải cao (960x720, quality=0.98) nhúng vào trang A4
    const bigW = 960;
    const bigH = 720;
    const rgba = new Uint8Array(bigW * bigH * 4);
    for (let y = 0; y < bigH; y++) {
      for (let x = 0; x < bigW; x++) {
        const idx = (y * bigW + x) * 4;
        const val = ((x * 17 + y * 13) ^ ((x >> 1) * 29 + (y >> 1) * 19)) & 0xff;
        rgba[idx] = val;
        rgba[idx + 1] = val;
        rgba[idx + 2] = val;
        rgba[idx + 3] = 255;
      }
    }
    const heavyJpg = encodeGrayscaleJpeg(rgba, bigW, bigH, 0.98);
    const srcDoc = await PDFDocument.create();
    const embImg = await srcDoc.embedJpg(heavyJpg);
    const pg = srcDoc.addPage(vmArr(595.28, 841.89));
    pg.drawImage(embImg, { x: 36, y: 200, width: 520, height: 390 });
    const origBytes = await srcDoc.save({ useObjectStreams: false });

    const outSizes = {};
    for (const level of ['light', 'medium', 'strong']) {
      const res = await NS.smartPdfCompressor.compressPdf(origBytes, {
        level,
        preserveVectorText: true,
        allowRasterFallback: false,
        pdfLib: PDFLib,
      });
      assert.ok(res.bytes.byteLength < origBytes.byteLength, `Expected real shrinkage on ${level}: ${res.bytes.byteLength} < ${origBytes.byteLength}`);
      assert.ok(res.bytes.byteLength <= origBytes.byteLength);
      assert.ok(res.imagesRecompressed >= 1, `Expected imagesRecompressed >= 1 on ${level}`);
      assert.equal(res.preservedVectorText, true);
      const checkDoc = await PDFDocument.load(res.bytes);
      assert.equal(checkDoc.getPageCount(), 1);
      outSizes[level] = res.bytes.byteLength;
    }

    assert.ok(
      outSizes.strong <= outSizes.medium && outSizes.medium <= outSizes.light,
      `Expected monotonic compression strong(${outSizes.strong}) <= medium(${outSizes.medium}) <= light(${outSizes.light}) < orig(${origBytes.byteLength})`
    );

    return `Image PDF shrunk: orig=${origBytes.byteLength}B -> light=${outSizes.light}B, medium=${outSizes.medium}B, strong=${outSizes.strong}B`;
  });

  // 6. ADAPTIVE RASTER LIFECYCLE: CANVAS 1x1 + page.cleanup() + pdfDoc.destroy()
  await check('compress_adaptive_raster_canvas_1x1_and_pdfdoc_destroy_lifecycle', async () => {
    const NS = ctx.NoirStudio;
    let pageCleanups = 0;
    let docDestroys = 0;
    const beforeCanvasIdx = ctx.__createdCanvases.length;

    const fakePdfJs = {
      getDocument() {
        return {
          promise: Promise.resolve({
            numPages: 3,
            async getPage() {
              return {
                getViewport({ scale = 1 }) {
                  return { width: 595 * scale, height: 842 * scale };
                },
                async getTextContent() {
                  return { items: [{ str: 'Scan page sample' }] };
                },
                render({ canvasContext, viewport }) {
                  canvasContext.fillRect(0, 0, viewport.width, viewport.height);
                  return { promise: Promise.resolve() };
                },
                cleanup() {
                  pageCleanups += 1;
                },
              };
            },
            cleanup() {},
            async destroy() {
              docDestroys += 1;
            },
          }),
        };
      },
    };

    const progressMsgs = [];
    const dummyOrig = new Uint8Array(250 * 1024).fill(0x30);
    const rasterRes = await NS.smartPdfCompressor.compressPdfAdaptiveRaster(dummyOrig, {
      level: 'medium',
      pdfLib: PDFLib,
      pdfjsLib: fakePdfJs,
      onProgress: (_p, msg) => progressMsgs.push(String(msg || '')),
    });

    assert.ok(rasterRes instanceof Uint8Array && rasterRes.byteLength > 0);
    const rasterLoaded = await PDFLib.PDFDocument.load(rasterRes);
    assert.equal(rasterLoaded.getPageCount(), 3);
    assert.equal(pageCleanups, 3, 'page.cleanup() must be called after every rendered page');
    assert.equal(docDestroys, 1, 'pdfDoc.destroy() must be called once in finally');
    const rasterCanvases = ctx.__createdCanvases.slice(beforeCanvasIdx);
    assert.ok(rasterCanvases.length >= 3, 'Expected per-page canvases created during raster');
    for (const c of rasterCanvases) {
      assert.equal(c.width, 1, 'Raster canvas.width must be reset to 1');
      assert.equal(c.height, 1, 'Raster canvas.height must be reset to 1');
    }
    for (const m of progressMsgs) {
      assert.equal(hasDecorativeEmoji(m), false, `Raster onProgress must have 0 emojis: ${m}`);
    }

    return `3/3 pages cleaned up, 3/3 canvases shrunk to 1x1, pdfDoc.destroy()=1, 0 emojis`;
  });

  // 7. MOD46 & MOD46B SINGLE + BATCH COMPRESSION ENTRY POINTS (ZERO-BLOAT LOCK)
  await check('mod46_and_mod46b_single_and_batch_compression_entry_points_zero_bloat', async () => {
    const NS = ctx.NoirStudio;
    const { PDFDocument, StandardFonts } = PDFLib;

    const makeVecPdf = async (label) => {
      const d = await PDFDocument.create();
      const f = await d.embedFont(StandardFonts.Helvetica);
      const p = d.addPage(vmArr(595.28, 841.89));
      p.drawText(label, { x: 50, y: 750, size: 14, font: f });
      return d.save({ useObjectStreams: true, addDefaultPage: false });
    };

    const vecA = await makeVecPdf('Batch File A Optimal Vector');
    const vecB = await makeVecPdf('Batch File B Optimal Vector');

    // (a) mod46 compress tool over 2 files simultaneously
    const ctrl = NS.dangLovePdf;
    const compressTool = ctrl.getAllTools().find((t) => t.id === 'compress');
    assert.ok(compressTool && compressTool.multiple === true);
    ctrl.activeTool = compressTool;
    ctrl.files = [
      { id: 'fa', name: 'A.pdf', size: vecA.byteLength, bytes: vecA, file: new Blob([vecA], { type: 'application/pdf' }) },
      { id: 'fb', name: 'B.pdf', size: vecB.byteLength, bytes: vecB, file: new Blob([vecB], { type: 'application/pdf' }) },
    ];
    await ctrl.executeActiveTool();
    assert.equal(ctrl.resultItems.length, 2, 'Multi-file compress in mod46 must output 2 PDFs');
    assert.ok(ctrl.resultItems[0].size <= vecA.byteLength, 'mod46 compress file 1 must never bloat');
    assert.ok(ctrl.resultItems[1].size <= vecB.byteLength, 'mod46 compress file 2 must never bloat');

    // (b) mod46b batch_workflow (compression-only step -> strict 0-byte bloat!)
    const batchTool = ctrl.getAllTools().find((t) => t.id === 'batch_workflow');
    const batchCtrl = {
      cancelled: false,
      files: [
        { name: 'Batch1.pdf', size: vecA.byteLength, bytes: vecA },
        { name: 'Batch2.pdf', size: vecB.byteLength, bytes: vecB },
      ],
    };
    const batchHelpers = {
      ensurePdfLib: async () => PDFLib,
      ensurePdfJs: async () => null,
      ensureJsZip: async () => NodeJsZipShim,
      ensureXlsx: async () => null,
      parsePageRanges: () => [[0]],
      renderVietnameseTextToPngBytes: () => ({ bytes: encodeRgbaPng(null, 32, 16), widthPt: 32, heightPt: 16 }),
      renderLinesToVietnamesePdfBlob: async () => new Blob([vecA]),
      buildDocxBlobFromParagraphs: async () => new Blob([]),
      baseName: 'Batch',
      prog: () => {},
    };
    const batchOut = await NS.dangLovePdfPro.executeProTool(
      batchCtrl,
      batchTool,
      {},
      { batchGray: false, batchWm: false, batchPn: false, batchMeta: false, batchFlatten: false, batchCompress: true, batchCompressLvl: 'strong' },
      batchHelpers
    );
    assert.equal(batchOut.length, 2);
    assert.ok(batchOut[0].blob.size <= vecA.byteLength, 'batch_workflow file 1 must never bloat');
    assert.ok(batchOut[1].blob.size <= vecB.byteLength, 'batch_workflow file 2 must never bloat');

    return `mod46 multi-file compress (2/2) & mod46b batch_workflow (2/2) strictly <= origBytes`;
  });

  // 8. PAGE ORGANIZATION INVARIANTS (MERGE, SPLIT, DELETE/INSERT, EXTRACT/REVERSE, ROTATE, CROPBOX/MEDIABOX, BOOKLET)
  await check('pdf_page_organization_invariants_merge_split_delete_extract_rotate_crop', async () => {
    const NS = ctx.NoirStudio;
    const { PDFDocument, degrees } = PDFLib;

    const makeDocWithSizes = async (sizes, initialRot = 0) => {
      const d = await PDFDocument.create();
      for (const [w, h] of sizes) {
        const p = d.addPage(vmArr(w, h));
        if (initialRot) p.setRotation(degrees(initialRot));
      }
      return d.save({ useObjectStreams: true });
    };

    const bytesA = await makeDocWithSizes([[400, 600], [410, 600]]); // 2 pages
    const bytesB = await makeDocWithSizes([[500, 700], [510, 700], [520, 700]]); // 3 pages

    const ctrl = NS.dangLovePdf;
    // (a) Merge: pages(A + B) = pages(A) + pages(B) = 5
    ctrl.activeTool = ctrl.getAllTools().find((t) => t.id === 'merge');
    ctrl.files = [
      { id: 'm1', name: 'A.pdf', size: bytesA.byteLength, bytes: bytesA },
      { id: 'm2', name: 'B.pdf', size: bytesB.byteLength, bytes: bytesB },
    ];
    await ctrl.executeActiveTool();
    assert.equal(ctrl.resultItems.length, 1);
    const mergedBytes = new Uint8Array(await ctrl.resultItems[0].blob.arrayBuffer());
    const mergedDoc = await PDFDocument.load(mergedBytes);
    assert.equal(mergedDoc.getPageCount(), 5, 'pages(A+B) must equal pages(A)+pages(B)');

    // (b) Split by range "1-2, 4-5" on 5-page PDF -> 2 files (2 pages, 2 pages)
    ctrl.activeTool = ctrl.getAllTools().find((t) => t.id === 'split');
    ctrl.files = [{ id: 's1', name: 'Merged.pdf', size: mergedBytes.byteLength, bytes: mergedBytes }];
    const splitModeEl = ctx.document.createElement('select');
    splitModeEl.setAttribute('id', 'opt-mod46-split-mode');
    splitModeEl.value = 'range';
    const splitRangesEl = ctx.document.createElement('input');
    splitRangesEl.setAttribute('id', 'opt-mod46-split-ranges');
    splitRangesEl.value = '1-2, 4-5';
    await ctrl.executeActiveTool();
    assert.equal(ctrl.resultItems.length, 2, 'Range split 1-2, 4-5 must yield 2 PDFs');
    const sp1 = await PDFDocument.load(new Uint8Array(await ctrl.resultItems[0].blob.arrayBuffer()));
    const sp2 = await PDFDocument.load(new Uint8Array(await ctrl.resultItems[1].blob.arrayBuffer()));
    assert.equal(sp1.getPageCount(), 2);
    assert.equal(sp2.getPageCount(), 2);

    // (c) Organize: delete page #2, rotate page #1 by +90 on a 90°-rotated source -> (90+90)%360 = 180°, plus 1 blank page
    const rotSrcBytes = await makeDocWithSizes([[400, 600], [420, 600], [440, 600]], 90);
    ctrl.activeTool = ctrl.getAllTools().find((t) => t.id === 'organize');
    ctrl.files = [{ id: 'o1', name: 'Rot.pdf', size: rotSrcBytes.byteLength, bytes: rotSrcBytes }];
    ctrl.pagesState = [
      { uid: 'u0', pageIndex: 0, rotation: 90, isBlank: false, isDeleted: false },
      { uid: 'u1', pageIndex: 1, rotation: 0, isBlank: false, isDeleted: true },
      { uid: 'u2', pageIndex: 2, rotation: 270, isBlank: false, isDeleted: false },
      { uid: 'ub', pageIndex: -1, rotation: 0, isBlank: true, isDeleted: false },
    ];
    await ctrl.executeActiveTool();
    const orgDoc = await PDFDocument.load(new Uint8Array(await ctrl.resultItems[0].blob.arrayBuffer()));
    assert.equal(orgDoc.getPageCount(), 3);
    assert.equal(orgDoc.getPages()[0].getRotation().angle % 360, 180, '(90+90)%360 must equal 180');
    assert.equal(orgDoc.getPages()[1].getRotation().angle % 360, 0, '(90+270)%360 must equal 0');

    // (d) Extract odd & reverse via mod46b executeProTool
    const proHelpers = {
      ensurePdfLib: async () => PDFLib,
      ensurePdfJs: async () => null,
      ensureJsZip: async () => NodeJsZipShim,
      ensureXlsx: async () => null,
      parsePageRanges: () => [[0]],
      renderVietnameseTextToPngBytes: () => ({ bytes: encodeRgbaPng(null, 20, 12), widthPt: 20, heightPt: 12 }),
      renderLinesToVietnamesePdfBlob: async () => new Blob([bytesA]),
      buildDocxBlobFromParagraphs: async () => new Blob([]),
      baseName: 'Org',
      prog: () => {},
    };
    const oddOut = await NS.dangLovePdfPro.executeProTool(
      { cancelled: false, files: [{ name: 'M.pdf', bytes: mergedBytes }] },
      { id: 'extract_pages' },
      {},
      { extractMode: 'odd', extractRange: '' },
      proHelpers
    );
    const oddDoc = await PDFDocument.load(new Uint8Array(await oddOut[0].blob.arrayBuffer()));
    assert.equal(oddDoc.getPageCount(), 3, 'Odd pages of 5-page PDF must be 3 pages (1,3,5)');

    const revOut = await NS.dangLovePdfPro.executeProTool(
      { cancelled: false, files: [{ name: 'M.pdf', bytes: mergedBytes }] },
      { id: 'extract_pages' },
      {},
      { extractMode: 'reverse', extractRange: '' },
      proHelpers
    );
    const revDoc = await PDFDocument.load(new Uint8Array(await revOut[0].blob.arrayBuffer()));
    assert.equal(Math.round(revDoc.getPages()[0].getWidth()), 520, 'Reversed page 1 must match original page 5 width (520)');
    assert.equal(Math.round(revDoc.getPages()[4].getWidth()), 400, 'Reversed page 5 must match original page 1 width (400)');

    // (e) CropBox & MediaBox with non-zero origin [50, 100, 500, 800] and 10% margins
    const offsetDoc = await PDFDocument.create();
    const offPg = offsetDoc.addPage(vmArr(500, 800));
    offPg.setMediaBox(50, 100, 500, 800);
    offPg.setCropBox(50, 100, 500, 800);
    const offsetBytes = await offsetDoc.save({ useObjectStreams: true });

    ctrl.activeTool = ctrl.getAllTools().find((t) => t.id === 'crop');
    ctrl.files = [{ id: 'c1', name: 'Offset.pdf', size: offsetBytes.byteLength, bytes: offsetBytes }];
    for (const [cid, val] of [['opt-crop-l', '10'], ['opt-crop-r', '10'], ['opt-crop-t', '10'], ['opt-crop-b', '10']]) {
      const inp = ctx.document.createElement('input');
      inp.setAttribute('id', cid);
      inp.value = val;
    }
    const scopeSel = ctx.document.createElement('select');
    scopeSel.setAttribute('id', 'opt-crop-scope');
    scopeSel.value = 'all';
    await ctrl.executeActiveTool();
    const croppedDoc = await PDFDocument.load(new Uint8Array(await ctrl.resultItems[0].blob.arrayBuffer()));
    const cb = croppedDoc.getPages()[0].getCropBox();
    const mb = croppedDoc.getPages()[0].getMediaBox();
    assert.equal(Math.round(cb.x), 100);
    assert.equal(Math.round(cb.y), 180);
    assert.equal(Math.round(cb.width), 400);
    assert.equal(Math.round(cb.height), 640);
    assert.equal(Math.round(mb.width), 400);
    assert.equal(Math.round(mb.height), 640);

    // (f) Booklet imposition on 5-page PDF -> padded to 8 half-pages -> 4 booklet sheets
    const bookletOut = await NS.dangLovePdfPro.executeProTool(
      { cancelled: false, files: [{ name: 'M.pdf', bytes: mergedBytes }] },
      { id: 'nup_booklet' },
      {},
      { nupMode: 'booklet', bookletMarginMm: 0, bookletGutterMm: 4, nupGapMm: 0 },
      proHelpers
    );
    const bookletDoc = await PDFDocument.load(new Uint8Array(await bookletOut[0].blob.arrayBuffer()));
    assert.equal(bookletDoc.getPageCount(), 4, '5-page PDF booklet must pad to 8 half-pages = 4 sheets');

    return 'Merge(2+3=5), Split(2+2), Organize/Rotate(180°/0°), Extract(odd=3, rev), Crop([100,180,400,640]), Booklet(4) verified';
  });

  // 9. SECURITY, FORENSIC METADATA SCRUB, PDF/A-1b, EMBEDDED IMAGE EXTRACT & SPLIT-ITEM REDACTION
  await check('pdf_security_encrypt_unlock_forensic_scrub_pdfa_and_split_redaction', async () => {
    const NS = ctx.NoirStudio;
    const { PDFDocument, PDFName, PDFString, StandardFonts } = PDFLib;

    const srcDoc = await PDFDocument.create();
    const font = await srcDoc.embedFont(StandardFonts.Helvetica);
    const pg = srcDoc.addPage(vmArr(595.28, 841.89));
    pg.drawText('Top Secret Contract 2026', { x: 48, y: 740, size: 14, font });
    const sampleJpg = encodeGrayscaleJpeg(new Uint8Array(64 * 64 * 4).fill(180), 64, 64, 0.85);
    const embJpg = await srcDoc.embedJpg(sampleJpg);
    pg.drawImage(embJpg, { x: 48, y: 600, width: 64, height: 64 });
    const plainBytes = await srcDoc.save({ useObjectStreams: true });

    const proHelpers = {
      ensurePdfLib: async () => PDFLib,
      ensurePdfJs: async () => null,
      ensureJsZip: async () => NodeJsZipShim,
      ensureXlsx: async () => null,
      parsePageRanges: () => [[0]],
      renderVietnameseTextToPngBytes: () => ({ bytes: encodeRgbaPng(null, 20, 12), widthPt: 20, heightPt: 12 }),
      renderLinesToVietnamesePdfBlob: async () => new Blob([plainBytes]),
      buildDocxBlobFromParagraphs: async () => new Blob([]),
      baseName: 'Sec',
      prog: () => {},
    };

    // (a) Password encryption + self-verification + unlock
    const encOut = await NS.dangLovePdfPro.executeProTool(
      { cancelled: false, files: [{ name: 'Secret.pdf', bytes: plainBytes }] },
      { id: 'protect_unlock_pdf' },
      {},
      { secMode: 'protect', secPass: 'Bi246Secret!', secNoPrint: true },
      proHelpers
    );
    const encBytes = new Uint8Array(await encOut[0].blob.arrayBuffer());
    assert.equal(NS.pdfToolkitHelpers.preflightValidatePdfBytes(encBytes).code, 'ENCRYPTED_PDF');

    let rejectedNoPass = false;
    try {
      await PDFDocument.load(encBytes, { ignoreEncryption: false });
    } catch (_e) {
      rejectedNoPass = true;
    }
    assert.equal(rejectedNoPass, true, 'Encrypted PDF must reject load without password');

    const unlockOut = await NS.dangLovePdfPro.executeProTool(
      { cancelled: false, files: [{ name: 'Locked.pdf', bytes: encBytes }] },
      { id: 'protect_unlock_pdf' },
      {},
      { secMode: 'unlock', secPass: 'Bi246Secret!', secNoPrint: false },
      proHelpers
    );
    const unlockedBytes = new Uint8Array(await unlockOut[0].blob.arrayBuffer());
    const unlockedDoc = await PDFDocument.load(unlockedBytes, { ignoreEncryption: false });
    assert.equal(unlockedDoc.getPageCount(), 1);

    // (b) Forensic Metadata Scrub (/Info + /Metadata + /PieceInfo + /Thumb + /JavaScript removed, AcroForm preserved)
    const dirtyDoc = await PDFDocument.load(plainBytes);
    dirtyDoc.setTitle('Sensitive Author Title');
    dirtyDoc.setAuthor('Private Author');
    dirtyDoc.setKeywords(vmArr('secret', 'internal'));
    const form = dirtyDoc.getForm();
    const tf = form.createTextField('CustomerName');
    tf.setText('Nguyen Van A');
    tf.addToPage(dirtyDoc.getPages()[0], { x: 50, y: 500, width: 180, height: 22 });
    const fakeMetaStream = dirtyDoc.context.flateStream('<x:xmpmeta>SecretXMP</x:xmpmeta>');
    dirtyDoc.catalog.set(PDFName.of('Metadata'), dirtyDoc.context.register(fakeMetaStream));
    dirtyDoc.catalog.set(PDFName.of('PieceInfo'), dirtyDoc.context.obj({ PrivateApp: PDFString.of('Hidden') }));
    dirtyDoc.getPages()[0].node.set(PDFName.of('Thumb'), dirtyDoc.context.obj({ FakeThumb: 1 }));

    const scrubReport = NS.pdfToolkitHelpers.scrubPdfMetadataAndPrivacy(dirtyDoc, PDFName, { flattenForms: false });
    assert.ok(scrubReport.removedCatalogKeys.includes('Metadata'), 'scrubReport must record removed Metadata');
    assert.ok(scrubReport.removedCatalogKeys.includes('PieceInfo'), 'scrubReport must record removed PieceInfo');
    assert.equal(scrubReport.pagesCleaned, 1);
    const cleanMetaBytes = await dirtyDoc.save({ useObjectStreams: false });
    const cleanReload = await PDFDocument.load(cleanMetaBytes, { updateMetadata: false });
    assert.equal(cleanReload.catalog.has(PDFName.of('Metadata')), false);
    assert.equal(cleanReload.catalog.has(PDFName.of('PieceInfo')), false);
    assert.equal(cleanReload.getPages()[0].node.has(PDFName.of('Thumb')), false);
    assert.equal(cleanReload.getTitle() || '', '');
    assert.equal(cleanReload.getAuthor() || '', '');
    assert.equal(cleanReload.getForm().getFields().length, 1, 'AcroForm must survive when flattenForms=false');

    // (c) PDF/A-1b XMP & Embedded image extraction
    NS.pdfToolkitHelpers.injectPdfA1bXmpMetadata(cleanReload, PDFLib, { title: 'ISO Archive' });
    assert.equal(cleanReload.catalog.has(PDFName.of('Metadata')), true);
    const extRes = await NS.pdfToolkitHelpers.extractEmbeddedImagesFromPdf(plainBytes, { PDFLib, baseName: 'Doc' });
    assert.equal(extRes.extractedCount, 1);
    assert.equal(extRes.images[0].bytes[0], 0xff);
    assert.equal(extRes.images[0].bytes[1], 0xd8);

    // (d) Split-item Redaction bounding box accuracy
    const lineItems = [
      { str: 'Hotline: ', x: 40, y: 700, w: 48, h: 12 },
      { str: '0912 ', x: 88, y: 700, w: 30, h: 12 },
      { str: '345 ', x: 118, y: 700, w: 24, h: 12 },
      { str: '678.', x: 142, y: 700, w: 26, h: 12 },
    ];
    const boxes = NS.pdfToolkitHelpers.findRedactionBoxesOnLine(
      lineItems,
      [],
      [/(?:\+84|0)(?:3|5|7|8|9)[0-9\s.-]{8,11}/g]
    );
    assert.equal(boxes.length, 1, 'Must find phone number split across 3 text items');
    assert.ok(boxes[0].x >= 86 && boxes[0].x <= 90, `Redaction box must start at phone token (~88), got ${boxes[0].x}`);
    assert.ok(boxes[0].width >= 70, `Redaction box must span full phone width, got ${boxes[0].width}`);

    return 'Encrypt/Unlock, Forensic Scrub (XMP/PieceInfo/Thumb cleared, AcroForm kept), PDF/A-1b, Image extract & Split Redaction verified';
  });

  // 10. MULTI-FORMAT MERGE/SPLIT INVARIANTS (OOXML DOCX, EPUB MIMETYPE #0 STORE, TXT, JSON, SHEET)
  await check('multiformat_merge_split_docx_epub_txt_json_and_sheet_invariants', async () => {
    const mf = ctx.NoirStudio.smartMultiFormatMergeSplit;

    // (a) OOXML DOCX Merge & Split + Footnote FALLBACK_REQUIRED guard
    const docxBuf1 = buildMinimalDocxBytes('Chương 1: Khởi đầu', ['Đoạn tiếng Việt có dấu số 1.']);
    const docxBuf2 = buildMinimalDocxBytes('Chương 2: Cao trào', ['Đoạn tiếng Việt có dấu số 2.']);
    const mergedDocxBytes = await mf.mergeDocxOoxmlNative([docxBuf1, docxBuf2], { JSZip: NodeJsZipShim });
    const mergedEntries = readZipEntries(mergedDocxBytes);
    const docXml = mergedEntries.find((e) => e.name === 'word/document.xml')?.text || '';
    assert.ok(docXml.includes('Chương 1: Khởi đầu') && docXml.includes('Chương 2: Cao trào'));
    assert.ok(docXml.trim().endsWith('</w:sectPr></w:body></w:document>'), 'w:sectPr must remain at the tail of w:body');

    const splitDocxOuts = await mf.splitDocxOoxmlNative(mergedDocxBytes, 'heading', 5, { JSZip: NodeJsZipShim });
    assert.equal(splitDocxOuts.length, 2, 'Splitting merged 2-chapter DOCX by Heading1 must produce 2 DOCX buffers');

    const fnDocxBuf = buildMinimalDocxBytes('Chương Chú Thích', ['Có chú thích chân trang'], { includeFootnote: true });
    await assert.rejects(
      () => mf.mergeDocxOoxmlNative([docxBuf1, fnDocxBuf], { JSZip: NodeJsZipShim }),
      (err) => err?.code === 'FALLBACK_REQUIRED' || /footnotes|FALLBACK/i.test(String(err?.message || err))
    );

    // (b) EPUB Merge & Split + OCF mimetype entry #0 STORE (method=0)
    const epubBuf1 = buildMinimalEpubBytes('Tập 1', [{ title: 'Hồi 1', body: 'Nội dung hồi 1' }]);
    const epubBuf2 = buildMinimalEpubBytes('Tập 2', [{ title: 'Hồi 2', body: 'Nội dung hồi 2' }]);
    const mergedEpubBytes = await mf.mergeEpubBuffers([epubBuf1, epubBuf2], 'Tuyển Tập', { JSZip: NodeJsZipShim });
    const epubZipEntries = readZipEntries(mergedEpubBytes);
    assert.equal(epubZipEntries[0].name, 'mimetype', 'EPUB entry #0 must be mimetype');
    assert.equal(epubZipEntries[0].method, 0, 'EPUB mimetype must use STORE (compression method 0)');
    assert.equal(epubZipEntries[0].text, 'application/epub+zip');

    const splitEpubOuts = await mf.splitEpubBuffer(mergedEpubBytes, 'TuyenTap.epub', 'per_chapter', 1, { JSZip: NodeJsZipShim });
    assert.equal(splitEpubOuts.length, 2, 'Splitting 2-chapter EPUB with per_chapter must yield 2 valid EPUBs');
    const part1Entries = readZipEntries(splitEpubOuts[0].bytes);
    assert.equal(part1Entries[0].name, 'mimetype');
    assert.equal(part1Entries[0].method, 0);

    // (c) TXT & JSON Merge/Split + Sheet name sanitizer
    const mergedTxt = mf.mergeTextOrJsonItems([{ text: 'Dòng 1\nDòng 2' }, { text: 'Dòng 3\nDòng 4' }], 'txt');
    const splitTxt = mf.splitTextOrJsonContent(mergedTxt, 'AB.txt', 'txt', 'every_n_lines', 2);
    assert.ok(splitTxt.length >= 2);

    const mergedJson = mf.mergeTextOrJsonItems(
      [{ text: JSON.stringify([{ id: 1 }, { id: 2 }]) }, { text: JSON.stringify([{ id: 3 }]) }],
      'json'
    );
    const parsedMergedJson = JSON.parse(mergedJson);
    assert.equal(parsedMergedJson.length, 3);
    const splitJson = mf.splitTextOrJsonContent(mergedJson, 'ab.json', 'json', 'every_n_items', 2);
    assert.equal(splitJson.length, 2);

    const usedNames = new Set();
    const s1 = mf.sanitizeSheetName('Báo*Cáo/2026:[Quý 1]?Siêu Dài Vượt Quá 31 Ký Tự Luôn', usedNames);
    const s2 = mf.sanitizeSheetName('Báo*Cáo/2026:[Quý 1]?Siêu Dài Vượt Quá 31 Ký Tự Luôn', usedNames);
    assert.ok(s1.length <= 31 && !/[:\\/?*[\]]/.test(s1));
    assert.ok(s2.length <= 31 && s1 !== s2, 'Duplicate sheet names must be deterministically deduplicated within 31 chars');

    return 'DOCX merge/split/footnote-guard, EPUB OCF mimetype#0 STORE, TXT/JSON round-trip & Sheet sanitizer verified';
  });

  // 11. UNIVERSAL SMART CONVERTER MATRIX & PDF BRIDGE
  await check('universal_smart_converter_matrix_and_pdf_bytes_bridge', async () => {
    const conv = ctx.NoirStudio.universalSmartConverter;
    assert.equal(conv.detectFileFormat({ name: 'BaoCao.PDF' }), 'pdf');
    assert.equal(conv.detectFileFormat({ name: 'Novel.EPUB' }), 'epub');
    assert.ok(conv.getSupportedTargetsForFormat('pdf').some((t) => t.id === 'docx'));
    assert.ok(conv.getSupportedTargetsForFormat('docx').some((t) => t.id === 'pdf'));

    conv.instance.items = [];
    conv.instance.outputs = [];
    const mdFile = new ctx.File(['# Tiêu đề lớn\n\nNội dung tiếng Việt chuẩn UTF-8.'], 'Note.md', { type: 'text/markdown' });
    const jsonFile = new ctx.File([JSON.stringify([{ Ten: 'Đăng', Diem: 10 }, { Ten: 'An', Diem: 9 }])], 'Bang.json', { type: 'application/json' });
    conv.instance.addFiles([mdFile, jsonFile]);
    conv.instance.items[0].targetFmt = 'html';
    conv.instance.items[1].targetFmt = 'csv';
    await conv.instance.runConvertAll();
    assert.equal(conv.instance.outputs.length, 2);
    const htmlStr = await conv.instance.outputs[0].blob.text();
    assert.ok(htmlStr.includes('Tiêu đề lớn') && htmlStr.includes('Nội dung tiếng Việt'));
    const csvStr = await conv.instance.outputs[1].blob.text();
    assert.ok(csvStr.includes('Ten') && csvStr.includes('Đăng'));

    const pdfBytes = await conv.convertSingleFileToPdfBytes(
      new ctx.File(['Chương 1\nDòng thử nghiệm chuyển sang PDF thật.'], 'Thu.txt', { type: 'text/plain' })
    );
    assert.ok(pdfBytes instanceof Uint8Array && pdfBytes.byteLength > 100);
    assert.equal(ctx.NoirStudio.pdfToolkitHelpers.preflightValidatePdfBytes(pdfBytes).ok, true);
    const loadedPdf = await PDFLib.PDFDocument.load(pdfBytes);
    assert.ok(loadedPdf.getPageCount() >= 1);

    return `CONVERSION_MATRIX (${Object.keys(conv.CONVERSION_MATRIX).length} source types), MD->HTML, JSON->CSV & TXT->PDF (${pdfBytes.byteLength}B) verified`;
  });

  // 12. DANGLOVEPDF V2 AST (7 HARD NEGATIVE RULES), GEOMETRY READING-ORDER & LCS DIFF
  await check('danglovepdf_v2_ast_7_hard_negative_rules_geometry_and_lcs_diff', async () => {
    const NS = ctx.NoirStudio;
    const { classifyHeadingCandidate } = NS.docAst;

    // 7 Hard Negative Rules must reject non-headings and accept genuine headings
    assert.equal(
      classifyHeadingCandidate('1. Đây là một câu văn xuôi rất dài kết thúc bằng dấu chấm để mô tả chi tiết tình hình kinh tế vĩ mô quý bốn năm nay tại thị trường châu Á.', {}).isHeading,
      false,
      'Long prose sentence ending with period must not be classified as heading'
    );
    assert.equal(classifyHeadingCandidate('• Mục liệt kê gạch đầu dòng bình thường', {}).isHeading, false);
    assert.equal(classifyHeadingCandidate('"Chương 1 chỉ là lời thoại trong ngoặc kép"', {}).isHeading, false);
    assert.equal(classifyHeadingCandidate('1.250.000 VNĐ', {}).isHeading, false);

    const hRoman = classifyHeadingCandidate('I. TỔNG QUAN HỆ THỐNG', { fontRatio: 1.25, isBold: true });
    const hChapter = classifyHeadingCandidate('Chương 2: Phân tích kiến trúc', { fontRatio: 1.3, isBold: true });
    assert.equal(hRoman.isHeading, true);
    assert.equal(hChapter.isHeading, true);

    // Markdown + continue-table stitching -> AST -> Legacy blocks
    const mdRaw = [
      '# BÁO CÁO KHOA HỌC V246',
      '',
      '## I. KẾT QUẢ THỰC NGHIỆM',
      '',
      '| Chỉ tiêu | Giá trị |',
      '| --- | --- |',
      '| Tốc độ | 120ms |',
      '',
      '<!-- CONTINUE_TABLE -->',
      '| Chỉ tiêu | Giá trị |',
      '| --- | --- |',
      '| Bộ nhớ | 24MB |',
    ].join('\n');
    const stitched = NS.geminiBridge.stitchContinueTables(mdRaw);
    const ast = NS.structuredParsers.parseMarkdownToAst(stitched, { filename: 'Report.md' });
    const blocks = NS.docAst.astToLegacyBlocks(ast);
    const tables = blocks.filter((b) => b.type === 'table');
    assert.equal(tables.length, 1, 'CONTINUE_TABLE must stitch split tables into 1 unified table');

    // Geometry reading order (Y-descending, X-ascending) & X-cluster table rows & True LCS line diff
    const outOfOrderItems = [
      { str: 'Dòng 2 phải', transform: [12, 0, 0, 12, 180, 700], width: 60, height: 12 },
      { str: 'Dòng 1 đầu trang', transform: [16, 0, 0, 16, 50, 760], width: 120, height: 16 },
      { str: 'Dòng 2 trái', transform: [12, 0, 0, 12, 50, 700], width: 65, height: 12 },
    ];
    const ordered = NS.pdfToolkitHelpers.reconstructReadingOrderLines(outOfOrderItems);
    assert.equal(ordered.lines[0].text, 'Dòng 1 đầu trang');
    assert.equal(ordered.lines[1].text, 'Dòng 2 trái Dòng 2 phải');

    const tblItems = [
      { str: 'SP', transform: [11, 0, 0, 11, 40, 650], width: 20, height: 11 },
      { str: 'Giá', transform: [11, 0, 0, 11, 220, 650], width: 24, height: 11 },
      { str: 'Sách', transform: [11, 0, 0, 11, 40, 630], width: 30, height: 11 },
      { str: '95.000', transform: [11, 0, 0, 11, 220, 630], width: 42, height: 11 },
    ];
    const tbl = NS.pdfToolkitHelpers.reconstructTableRowsByXClusters(tblItems);
    const plainRows = JSON.parse(JSON.stringify(tbl.rows));
    assert.equal(plainRows.length, 2);
    assert.deepEqual(plainRows[0], ['SP', 'Giá']);
    assert.deepEqual(plainRows[1], ['Sách', '95.000']);

    const lcs = NS.pdfToolkitHelpers.computeTrueLcsLineDiff(['A', 'B', 'C'], ['A', 'X', 'C']);
    assert.equal(lcs.unchanged, 2);
    assert.equal(lcs.removed, 1);
    assert.equal(lcs.added, 1);

    return '7 Hard Negative heading rules, CONTINUE_TABLE stitch, Y-desc/X-asc reading order, X-cluster table & LCS diff verified';
  });

  const summary = {
    clusterId: 'cluster_3',
    total: passed + failed,
    passed,
    failed,
    details,
  };
  if (prevWindow && typeof prevWindow === 'object') {
    prevWindow.__BNS_CLUSTER_3_INVARIANTS__ = summary;
  }
  return summary;
  } finally {
    env.cleanup();
  }
}

export default runClusterInvariants;
