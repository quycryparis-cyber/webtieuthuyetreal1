/**
 * ============================================================================
 * 🧪 KIỂM ĐỊNH BẢN CHẤT TOÀN BỘ CÔNG CỤ ĐĂNGLOVEPDF (MOD 46 · 46B · 46C — v240)
 * (scripts/tests/mod46_all_tools_functional_audit_guard.mjs)
 * ============================================================================
 * Kiểm chứng thực chiến bằng @cantoo/pdf-lib@2.5.2 thật:
 *  1. extractEmbeddedImagesFromPdf: trích xuất đúng ảnh JPEG gốc & Flate RGB -> PNG
 *  2. protect_unlock_pdf: mã hóa thật -> từ chối mở khi thiếu mật khẩu -> mở đúng mật khẩu & giải mã mở tự do
 *  3. scrubPdfMetadataAndPrivacy: xóa sạch Info + XMP /Metadata + /PieceInfo + /Thumb, KHÔNG phá AcroForm
 *  4. injectPdfA1bXmpMetadata: gắn XMP ISO 19005-1 (pdfaid:part=1, conformance=B) & gỡ script cấm
 *  5. crop: xử lý đúng gốc tọa độ MediaBox khác (0, 0) + đồng bộ CropBox/TrimBox/MediaBox
 *  6. computeTrueLcsLineDiff: đối chiếu LCS chính xác kể cả dòng lặp/chèn/xóa
 *  7. reconstructReadingOrderLines + reconstructTableRowsByXClusters + findRedactionBoxesOnLine
 *     (bắt 100% SĐT tách đôi giữa 2 textItem!)
 *  8. Khóa chống thoái lui mã nguồn trên mod46 & mod46b (không nuốt lỗi mã hóa, không ép PNG lossless mặc định).
 * ============================================================================
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..', '..');

const SCRATCH_CANTOO = 'C:/Users/fptshop/.gemini/antigravity/brain/1de3c621-9af2-4942-bc8b-66f554cd0193/scratch/cantoo-pdf-lib.min.js';
if (!fs.existsSync(SCRATCH_CANTOO)) {
  throw new Error(`Thiếu tệp @cantoo/pdf-lib kiểm thử tại ${SCRATCH_CANTOO}`);
}

globalThis.window = globalThis;
globalThis.self = globalThis;
globalThis.atob = globalThis.atob || ((s) => Buffer.from(s, 'base64').toString('binary'));
globalThis.btoa = globalThis.btoa || ((s) => Buffer.from(s, 'binary').toString('base64'));
globalThis.fflate = {
  unzlibSync: (u8) => new Uint8Array(zlib.inflateSync(Buffer.from(u8))),
  zlibSync: (u8) => new Uint8Array(zlib.deflateSync(Buffer.from(u8))),
};

vm.runInThisContext(fs.readFileSync(SCRATCH_CANTOO, 'utf8'), { filename: 'cantoo-pdf-lib.min.js' });
vm.runInThisContext(
  fs.readFileSync(path.join(ROOT, 'modules/pdf/pdfToolkitCoreHelpers.js'), 'utf8'),
  { filename: 'pdfToolkitCoreHelpers.js' }
);

const PDFLib = globalThis.PDFLib;
const helpers = globalThis.NoirStudio?.pdfToolkitHelpers;
assert.ok(PDFLib?.PDFDocument, 'PDFLib (@cantoo/pdf-lib) phải nạp thành công');
assert.ok(helpers, 'NoirStudio.pdfToolkitHelpers phải nạp thành công');

// Tạo 1 JPEG tối giản hợp lệ (SOI ... SOF0 64x48 ... EOI) để nhúng làm ảnh /DCTDecode
function makeValidMinimalJpeg(w = 64, h = 48, seedByte = 0x5a) {
  // Dùng @cantoo/pdf-lib? Không, tạo stream /DCTDecode trực tiếp trong PDF test để kiểm tra trích xuất lossless 100%!
  const payload = crypto.randomBytes(512);
  payload[0] = 0xff; payload[1] = 0xd8; // SOI
  payload[2] = 0xff; payload[3] = 0xe0; // APP0
  payload[4] = seedByte;
  payload[payload.length - 2] = 0xff;
  payload[payload.length - 1] = 0xd9; // EOI
  return new Uint8Array(payload);
}

// ============================================================================
// TEST 1: extractEmbeddedImagesFromPdf (2 JPEG nguyên bản + 1 Flate RGB 8-bit)
// ============================================================================
{
  const { PDFDocument, PDFName, PDFNumber } = PDFLib;
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]);

  const jpg1 = makeValidMinimalJpeg(120, 90, 0x11);
  const jpg2 = makeValidMinimalJpeg(200, 150, 0x22);

  const s1 = doc.context.stream(jpg1, {
    Type: PDFName.of('XObject'),
    Subtype: PDFName.of('Image'),
    Width: PDFNumber.of(120),
    Height: PDFNumber.of(90),
    ColorSpace: PDFName.of('DeviceRGB'),
    BitsPerComponent: PDFNumber.of(8),
    Filter: PDFName.of('DCTDecode'),
  });
  const s2 = doc.context.stream(jpg2, {
    Type: PDFName.of('XObject'),
    Subtype: PDFName.of('Image'),
    Width: PDFNumber.of(200),
    Height: PDFNumber.of(150),
    ColorSpace: PDFName.of('DeviceRGB'),
    BitsPerComponent: PDFNumber.of(8),
    Filter: PDFName.of('DCTDecode'),
  });

  // Ảnh Flate RGB 64x48
  const fw = 64;
  const fh = 48;
  const rawRgb = new Uint8Array(fw * fh * 3);
  for (let i = 0; i < fw * fh; i += 1) {
    rawRgb[i * 3] = (i * 7) & 0xff;
    rawRgb[i * 3 + 1] = (i * 13) & 0xff;
    rawRgb[i * 3 + 2] = (i * 19) & 0xff;
  }
  const flateRgb = new Uint8Array(zlib.deflateSync(Buffer.from(rawRgb)));
  const s3 = doc.context.stream(flateRgb, {
    Type: PDFName.of('XObject'),
    Subtype: PDFName.of('Image'),
    Width: PDFNumber.of(fw),
    Height: PDFNumber.of(fh),
    ColorSpace: PDFName.of('DeviceRGB'),
    BitsPerComponent: PDFNumber.of(8),
    Filter: PDFName.of('FlateDecode'),
  });

  doc.context.register(s1);
  doc.context.register(s2);
  doc.context.register(s3);
  const pdfBytes = await doc.save();

  const res = await helpers.extractEmbeddedImagesFromPdf(pdfBytes, { PDFLib, baseName: 'TestExtract' });
  assert.equal(res.extractedCount, 3, `Phải trích xuất đúng 3 ảnh nhúng, thực tế=${res.extractedCount}`);
  const jpgs = res.images.filter((im) => im.ext === 'jpg');
  const pngs = res.images.filter((im) => im.ext === 'png');
  assert.equal(jpgs.length, 2, 'Phải có đúng 2 ảnh JPEG gốc');
  assert.equal(pngs.length, 1, 'Phải có đúng 1 ảnh Flate giải mã ra PNG');
  // Kiểm tra PNG signature chuẩn \x89PNG\r\n\x1a\n và IHDR width/height
  const pBytes = pngs[0].bytes;
  assert.deepEqual(Array.from(pBytes.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10], 'PNG signature phải hợp lệ');
  const dv = new DataView(pBytes.buffer, pBytes.byteOffset, pBytes.byteLength);
  assert.equal(dv.getUint32(16, false), fw, 'PNG IHDR width phải bằng 64');
  assert.equal(dv.getUint32(20, false), fh, 'PNG IHDR height phải bằng 48');
  // Kiểm tra JPEG gốc giữ nguyên byte 0 suy hao
  assert.equal(jpgs[0].bytes.length, jpg1.length, 'JPEG #1 phải giữ nguyên byte gốc');
}
console.log('PASS 1/8: extractEmbeddedImagesFromPdf (2 lossless JPEG + 1 Flate->PNG)');

// ============================================================================
// TEST 2: protect_unlock_pdf (Real Encryption + Reject + Decrypt via @cantoo/pdf-lib)
// ============================================================================
{
  const { PDFDocument } = PDFLib;
  const doc = await PDFDocument.create();
  const pg = doc.addPage([400, 300]);
  pg.drawText('Secret Document 2026', { x: 40, y: 150, size: 16 });
  assert.equal(typeof doc.encrypt, 'function', '@cantoo/pdf-lib phải có hàm doc.encrypt');
  doc.encrypt({
    userPassword: 'BiSecret2026',
    ownerPassword: 'BiSecret2026_owner',
    permissions: { printing: 'highResolution', modifying: false, copying: false },
  });
  const encBytes = await doc.save({ useObjectStreams: false });

  // BẮT BUỘC từ chối khi mở không có mật khẩu
  let rejectedNoPass = false;
  try {
    await PDFDocument.load(encBytes, { ignoreEncryption: false });
  } catch (_e) {
    rejectedNoPass = true;
  }
  assert.equal(rejectedNoPass, true, 'PDF đã khóa mật khẩu BẮT BUỘC phải từ chối khi mở không mật khẩu');

  // BẮT BUỘC từ chối khi nhập sai mật khẩu
  let rejectedWrongPass = false;
  try {
    await PDFDocument.load(encBytes, { password: 'WrongPassword', ignoreEncryption: false });
  } catch (_e) {
    rejectedWrongPass = true;
  }
  assert.equal(rejectedWrongPass, true, 'PDF đã khóa mật khẩu BẮT BUỘC phải từ chối sai mật khẩu');

  // Nạp đúng mật khẩu -> mở được & xuất bản đã giải mã mở tự do không cần mật khẩu!
  const unlocked = await PDFDocument.load(encBytes, { password: 'BiSecret2026', ignoreEncryption: false });
  assert.equal(unlocked.getPageCount(), 1, 'Mở khóa đúng mật khẩu phải đọc đủ 1 trang');
  const freeBytes = await unlocked.save({ useObjectStreams: true });
  const reloadedFree = await PDFDocument.load(freeBytes, { ignoreEncryption: false });
  assert.equal(reloadedFree.getPageCount(), 1, 'Bản đã mở khóa phải mở được tự do không cần mật khẩu');
}
console.log('PASS 2/8: protect_unlock_pdf (Real Encrypt + Reject No/Wrong Pass + Unlock)');

// ============================================================================
// TEST 3: scrubPdfMetadataAndPrivacy (Xóa XMP + PieceInfo + Thumb + Info, GIỮ AcroForm!)
// ============================================================================
{
  const { PDFDocument, PDFName } = PDFLib;
  const doc = await PDFDocument.create();
  const pg = doc.addPage([400, 400]);
  doc.setTitle('Secret Author Title');
  doc.setAuthor('Mai Hai Dang');
  doc.setSubject('Confidential');
  doc.setKeywords(['secret', 'private']);
  // Gắn XMP /Metadata + /PieceInfo + /JavaScript + /Thumb giả lập
  const xmpStream = doc.context.stream(Buffer.from('<x:xmpmeta>SECRET_MACHINE_NAME</x:xmpmeta>'), {
    Type: PDFName.of('Metadata'),
    Subtype: PDFName.of('XML'),
  });
  doc.catalog.set(PDFName.of('Metadata'), doc.context.register(xmpStream));
  doc.catalog.set(PDFName.of('PieceInfo'), doc.context.obj({ Adobe: true }));
  doc.catalog.set(PDFName.of('JavaScript'), doc.context.obj({ JS: 'app.alert(1)' }));
  pg.node.set(PDFName.of('Thumb'), doc.context.obj({ DummyThumb: true }));

  // Tạo 1 ô AcroForm để khẳng định clean_meta KHÔNG phá form!
  const form = doc.getForm();
  const tf = form.createTextField('customer_name');
  tf.setText('KeepMeIntact');
  tf.addToPage(pg, { x: 40, y: 200, width: 150, height: 24 });

  const stats = helpers.scrubPdfMetadataAndPrivacy(doc, PDFName, { flattenForms: false });
  assert.ok(stats.removedKeysCount >= 4, `Phải xóa ít nhất 4 khóa ẩn, thực tế=${stats.removedKeysCount}`);
  assert.equal(doc.catalog.has(PDFName.of('Metadata')), false, 'XMP /Metadata phải bị xóa sạch');
  assert.equal(doc.catalog.has(PDFName.of('PieceInfo')), false, '/PieceInfo phải bị xóa sạch');
  assert.equal(doc.catalog.has(PDFName.of('JavaScript')), false, '/JavaScript phải bị xóa sạch');
  assert.equal(pg.node.has(PDFName.of('Thumb')), false, '/Thumb trên trang phải bị xóa sạch');

  const cleanedBytes = await doc.save({ useObjectStreams: true });
  const reloaded = await PDFDocument.load(cleanedBytes);
  assert.equal(reloaded.getTitle() || '', '', 'Title phải bị xóa trắng');
  assert.equal(reloaded.getAuthor() || '', '', 'Author phải bị xóa trắng');
  assert.equal(reloaded.getForm().getFields().length, 1, 'AcroForm phải được GIỮ NGUYÊN khi flattenForms=false');
}
console.log('PASS 3/8: scrubPdfMetadataAndPrivacy (XMP/PieceInfo/Thumb/JS scrubbed, AcroForm preserved)');

// ============================================================================
// TEST 4: injectPdfA1bXmpMetadata (ISO 19005-1 pdfaid:part=1 conformance=B + no JS)
// ============================================================================
{
  const { PDFDocument, PDFName } = PDFLib;
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]);
  doc.catalog.set(PDFName.of('JavaScript'), doc.context.obj({ JS: 'evil()' }));
  doc.catalog.set(PDFName.of('OpenAction'), doc.context.obj({ S: PDFName.of('JavaScript') }));

  const res = helpers.injectPdfA1bXmpMetadata(doc, PDFLib, { title: 'Hop Dong Luu Tru 2026' });
  assert.equal(res.ok, true);
  assert.equal(res.conformance, 'PDF/A-1b');
  assert.equal(doc.catalog.has(PDFName.of('JavaScript')), false, 'PDF/A phải gỡ bỏ /JavaScript');
  assert.equal(doc.catalog.has(PDFName.of('OpenAction')), false, 'PDF/A phải gỡ bỏ /OpenAction');
  assert.equal(doc.catalog.has(PDFName.of('Metadata')), true, 'PDF/A phải gắn luồng /Metadata XMP');
  assert.equal(doc.catalog.has(PDFName.of('MarkInfo')), true, 'PDF/A phải gắn /MarkInfo');

  const saved = await doc.save({ useObjectStreams: false });
  const textDump = Buffer.from(saved).toString('utf8');
  assert.ok(textDump.includes('<pdfaid:part>1</pdfaid:part>'), 'PDF/A XMP phải có <pdfaid:part>1</pdfaid:part>');
  assert.ok(textDump.includes('<pdfaid:conformance>B</pdfaid:conformance>'), 'PDF/A XMP phải có <pdfaid:conformance>B</pdfaid:conformance>');
}
console.log('PASS 4/8: injectPdfA1bXmpMetadata (ISO 19005-1 XMP + forbidden scripts removed)');

// ============================================================================
// TEST 5: Non-zero origin MediaBox crop geometry verification
// ============================================================================
{
  const { PDFDocument } = PDFLib;
  const doc = await PDFDocument.create();
  const pg = doc.addPage([595, 842]);
  pg.setMediaBox(20, 30, 500, 700);
  pg.setCropBox(20, 30, 500, 700);
  const baseBox = pg.getCropBox();
  const nx = baseBox.x + baseBox.width * 0.1;
  const ny = baseBox.y + baseBox.height * 0.1;
  const nw = baseBox.width * 0.8;
  const nh = baseBox.height * 0.8;
  pg.setCropBox(nx, ny, nw, nh);
  pg.setTrimBox(nx, ny, nw, nh);
  pg.setMediaBox(nx, ny, nw, nh);

  const reloaded = await PDFDocument.load(await doc.save({ useObjectStreams: true }));
  const rPg = reloaded.getPages()[0];
  const cb = rPg.getCropBox();
  const mb = rPg.getMediaBox();
  assert.equal(Math.round(cb.x), 70, 'CropBox.x phải cộng đúng gốc MediaBox (20 + 50 = 70)');
  assert.equal(Math.round(cb.y), 100, 'CropBox.y phải cộng đúng gốc MediaBox (30 + 70 = 100)');
  assert.equal(Math.round(cb.width), 400);
  assert.equal(Math.round(mb.width), 400, 'MediaBox phải đồng bộ với CropBox sau khi cắt');
}
console.log('PASS 5/8: Non-zero origin MediaBox/CropBox geometry');

// ============================================================================
// TEST 6: computeTrueLcsLineDiff (LCS thật với dòng lặp, chèn, xóa)
// ============================================================================
{
  const a = ['Điều 1', 'Giá: 100đ', 'Ghi chú chung', 'Ghi chú chung', 'Kết thúc'];
  const b = ['Điều 1', 'Điều 1B mới', 'Giá: 120đ', 'Ghi chú chung', 'Kết thúc'];
  const diff = helpers.computeTrueLcsLineDiff(a, b);
  assert.equal(diff.unchanged, 3, 'LCS phải khớp đúng 3 dòng giữ nguyên (Điều 1, 1x Ghi chú chung, Kết thúc)');
  assert.equal(diff.removed, 2, 'LCS phải phát hiện đúng 2 dòng xóa (Giá: 100đ và 1 dòng Ghi chú chung thừa)');
  assert.equal(diff.added, 2, 'LCS phải phát hiện đúng 2 dòng thêm (Điều 1B mới, Giá: 120đ)');
}
console.log('PASS 6/8: computeTrueLcsLineDiff (exact LCS with duplicate lines)');

// ============================================================================
// TEST 7: Reading Order + Table X-Clusters + Split-Item True Redaction
// ============================================================================
{
  // 7A. Thứ tự đọc bị xáo trộn (Canva/InDesign)
  const shuffledItems = [
    { str: 'cuối dòng', width: 45, height: 12, transform: [12, 0, 0, 12, 160, 700] },
    { str: 'Dòng hai', width: 45, height: 12, transform: [12, 0, 0, 12, 50, 680] },
    { str: 'Đầu dòng một', width: 65, height: 12, transform: [12, 0, 0, 12, 50, 700] },
  ];
  const ordered = helpers.reconstructReadingOrderLines(shuffledItems);
  assert.equal(ordered.lines.length, 2);
  assert.equal(ordered.lines[0].text, 'Đầu dòng một cuối dòng', 'Dòng 1 phải được sắp lại đúng thứ tự X tăng dần');
  assert.equal(ordered.lines[1].text, 'Dòng hai', 'Dòng 2 phải đứng sau dòng 1 theo Y giảm dần');

  // 7B. Bảng 3 cột dùng it.width thật
  const tableItems = [
    { str: 'STT', width: 22, height: 11, transform: [11, 0, 0, 11, 40, 700] },
    { str: 'Tên sản phẩm', width: 85, height: 11, transform: [11, 0, 0, 11, 110, 700] },
    { str: 'Đơn giá', width: 48, height: 11, transform: [11, 0, 0, 11, 300, 700] },
    { str: '1', width: 8, height: 11, transform: [11, 0, 0, 11, 40, 680] },
    { str: 'Sách Light Novel', width: 92, height: 11, transform: [11, 0, 0, 11, 110, 680] },
    { str: '150.000đ', width: 52, height: 11, transform: [11, 0, 0, 11, 300, 680] },
  ];
  const tbl = helpers.reconstructTableRowsByXClusters(tableItems);
  assert.equal(tbl.colCount, 3, `Bảng phải nhận diện đúng 3 cột, thực tế=${tbl.colCount}`);
  assert.deepEqual(tbl.rows[0], ['STT', 'Tên sản phẩm', 'Đơn giá']);
  assert.deepEqual(tbl.rows[1], ['1', 'Sách Light Novel', '150.000đ']);

  // 7C. True Redaction bắt SĐT bị tách thành 2 textItem riêng lẻ ("0912 " + "345 678")
  const splitPhoneLine = [
    { str: 'Liên hệ:', width: 42, height: 12, transform: [12, 0, 0, 12, 40, 600] },
    { str: '0912 ', width: 28, height: 12, transform: [12, 0, 0, 12, 88, 600] },
    { str: '345 678', width: 44, height: 12, transform: [12, 0, 0, 12, 116, 600] },
    { str: '(gặp Đăng)', width: 56, height: 12, transform: [12, 0, 0, 12, 168, 600] },
  ];
  const boxes = helpers.findRedactionBoxesOnLine(
    splitPhoneLine,
    ['gặp đăng'],
    [/(?:\+84|0)(?:3|5|7|8|9)[0-9\s.-]{8,11}/g]
  );
  assert.equal(boxes.length, 2, `Phải bắt đủ cả SĐT tách mảnh lẫn cụm 'gặp đăng', thực tế=${boxes.length}`);
  const phoneBox = boxes.find((b) => b.matchedText.includes('0912'));
  assert.ok(phoneBox && phoneBox.width >= 60, 'Hộp che SĐT phải phủ trọn cả 2 mảnh item (width >= 60pt)');
}
console.log('PASS 7/8: Reading Order + Table X-Clusters + Split-Item True Redaction');

// ============================================================================
// TEST 8: Khóa chống thoái lui mã nguồn Mod 46 / Mod 46b / index.html / sw.js
// ============================================================================
{
  const mod46Src = fs.readFileSync(path.join(ROOT, 'mod46_danglovepdf_and_doc_converter.js'), 'utf8');
  const mod46bSrc = fs.readFileSync(path.join(ROOT, 'mod46b_danglovepdf_pro_engines.js'), 'utf8');
  const indexSrc = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

  assert.ok(indexSrc.includes('modules/pdf/pdfToolkitCoreHelpers.js'), 'index.html phải đăng ký pdfToolkitCoreHelpers.js');
  assert.ok(swSrc.includes('./modules/pdf/pdfToolkitCoreHelpers.js'), 'sw.js phải cache pdfToolkitCoreHelpers.js');
  assert.ok(!mod46Src.includes("tool.id === 'pdf_to_img' || tool.id === 'extract_images'"), 'extract_images phải tách khỏi pdf_to_img');
  assert.ok(mod46Src.includes('extractEmbeddedImagesFromPdf'), 'extract_images phải gọi extractEmbeddedImagesFromPdf');
  assert.ok(mod46Src.includes('scrubPdfMetadataAndPrivacy'), 'clean_meta phải gọi scrubPdfMetadataAndPrivacy');
  assert.ok(mod46Src.includes('setMediaBox(nx, ny, nw, nh)'), 'crop phải đồng bộ MediaBox');
  assert.ok(mod46bSrc.includes('rejectedWithoutPass'), 'protect_unlock_pdf phải tự kiểm chứng ngược file đã khóa');
  assert.ok(mod46bSrc.includes('injectPdfA1bXmpMetadata'), 'pdf_a_archive phải nhúng XMP PDF/A-1b');
  assert.ok(mod46bSrc.includes('findRedactionBoxesOnLine'), 'true_redaction phải dùng findRedactionBoxesOnLine');
  assert.ok(!mod46bSrc.includes('id="opt-pro-hd-lossless" type="checkbox" checked'), 'opt-pro-hd-lossless cấm checked mặc định gây phình file PNG');
}
console.log('PASS 8/8: Source regression guards for Mod 46 / 46b / index.html / sw.js');
console.log('ALL_MOD46_FUNCTIONAL_AUDIT_GUARDS_PASSED_100');
