/**
 * ============================================================================
 * 🔄 ĐĂNGLOVEPDF — TRÌNH CHUYỂN ĐỔI ĐỊNH DẠNG 2 CỘT THÔNG MINH (ĐA TỆP)
 * (modules/pdf/universalSmartConverter.js)
 * ============================================================================
 * Thay thế hoàn toàn ma trận 11 card rối mắt trong mục "2. Chuyển đổi qua lại":
 *   - Cột Trái: Tải 1 hoặc NHIỀU tệp cùng lúc (+ nút Thêm tệp mới), tự động
 *     nhận diện định dạng nguồn chính xác.
 *   - Cột Phải: Trình đơn thả xuống liệt kê TẤT CẢ các định dạng chuyển đổi
 *     khả dụng cho từng tệp, SẮP XẾP THEO MỨC ĐỘ PHỔ BIẾN THÔNG DỤNG nhất!
 *   - 100% xử lý cục bộ trên máy, tự động đóng gói .ZIP khi xuất >= 2 tệp.
 * ============================================================================
 */
(function initUniversalSmartConverter(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const escHtml = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const fmtBytes = (n) => {
    const b = Number(n) || 0;
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  };

  /**
   * Bản đồ TẤT CẢ định dạng đích khả dụng từ mỗi định dạng nguồn — SẮP XẾP THEO ĐỘ PHỔ BIẾN!
   */
  const CONVERSION_MATRIX = Object.freeze({
    docx: [
      { id: 'pdf', label: 'PDF (.pdf) — Phổ biến nhất', ext: 'pdf' },
      { id: 'txt', label: 'Văn bản thuần (.txt)', ext: 'txt' },
      { id: 'html', label: 'Trang Web (.html)', ext: 'html' },
      { id: 'md', label: 'Markdown (.md)', ext: 'md' },
      { id: 'epub', label: 'Sách điện tử (.epub)', ext: 'epub' },
      { id: 'pptx', label: 'Slide PowerPoint (.pptx)', ext: 'pptx' },
    ],
    pdf: [
      { id: 'docx', label: 'Word (.docx) — Phổ biến nhất', ext: 'docx' },
      { id: 'jpg', label: 'Ảnh sắc nét (.jpg)', ext: 'jpg' },
      { id: 'png', label: 'Ảnh độ nét cao (.png)', ext: 'png' },
      { id: 'xlsx', label: 'Excel quét bảng (.xlsx)', ext: 'xlsx' },
      { id: 'pptx', label: 'Slide PowerPoint (.pptx)', ext: 'pptx' },
      { id: 'webp', label: 'Ảnh siêu nhẹ (.webp)', ext: 'webp' },
      { id: 'txt', label: 'Văn bản thuần (.txt)', ext: 'txt' },
      { id: 'md', label: 'Markdown (.md)', ext: 'md' },
      { id: 'epub', label: 'Sách điện tử (.epub)', ext: 'epub' },
      { id: 'csv', label: 'Bảng dữ liệu (.csv)', ext: 'csv' },
      { id: 'json', label: 'Dữ liệu cấu trúc (.json)', ext: 'json' },
    ],
    xlsx: [
      { id: 'pdf', label: 'PDF (.pdf) — Phổ biến nhất', ext: 'pdf' },
      { id: 'csv', label: 'Bảng dữ liệu (.csv)', ext: 'csv' },
      { id: 'json', label: 'Dữ liệu JSON (.json)', ext: 'json' },
      { id: 'html', label: 'Bảng Trang Web (.html)', ext: 'html' },
      { id: 'docx', label: 'Word (.docx)', ext: 'docx' },
    ],
    xls: [
      { id: 'pdf', label: 'PDF (.pdf) — Phổ biến nhất', ext: 'pdf' },
      { id: 'xlsx', label: 'Excel mới (.xlsx)', ext: 'xlsx' },
      { id: 'csv', label: 'Bảng dữ liệu (.csv)', ext: 'csv' },
      { id: 'json', label: 'Dữ liệu JSON (.json)', ext: 'json' },
      { id: 'docx', label: 'Word (.docx)', ext: 'docx' },
    ],
    csv: [
      { id: 'xlsx', label: 'Excel (.xlsx) — Phổ biến nhất', ext: 'xlsx' },
      { id: 'pdf', label: 'PDF (.pdf)', ext: 'pdf' },
      { id: 'json', label: 'Dữ liệu JSON (.json)', ext: 'json' },
      { id: 'html', label: 'Bảng Trang Web (.html)', ext: 'html' },
      { id: 'docx', label: 'Word (.docx)', ext: 'docx' },
    ],
    pptx: [
      { id: 'pdf', label: 'PDF (.pdf) — Phổ biến nhất', ext: 'pdf' },
      { id: 'docx', label: 'Word (.docx)', ext: 'docx' },
      { id: 'txt', label: 'Văn bản thuần (.txt)', ext: 'txt' },
    ],
    jpg: [
      { id: 'pdf', label: 'PDF (.pdf) — Phổ biến nhất', ext: 'pdf' },
      { id: 'png', label: 'Ảnh PNG không nén (.png)', ext: 'png' },
      { id: 'webp', label: 'Ảnh WEBP siêu nhẹ (.webp)', ext: 'webp' },
      { id: 'docx', label: 'Word nhận diện chữ OCR (.docx)', ext: 'docx' },
      { id: 'txt', label: 'Văn bản nhận diện chữ OCR (.txt)', ext: 'txt' },
    ],
    png: [
      { id: 'pdf', label: 'PDF (.pdf) — Phổ biến nhất', ext: 'pdf' },
      { id: 'jpg', label: 'Ảnh JPG gọn nhẹ (.jpg)', ext: 'jpg' },
      { id: 'webp', label: 'Ảnh WEBP siêu nhẹ (.webp)', ext: 'webp' },
      { id: 'docx', label: 'Word nhận diện chữ OCR (.docx)', ext: 'docx' },
      { id: 'txt', label: 'Văn bản nhận diện chữ OCR (.txt)', ext: 'txt' },
    ],
    webp: [
      { id: 'pdf', label: 'PDF (.pdf) — Phổ biến nhất', ext: 'pdf' },
      { id: 'jpg', label: 'Ảnh JPG phổ biến (.jpg)', ext: 'jpg' },
      { id: 'png', label: 'Ảnh PNG nét cao (.png)', ext: 'png' },
      { id: 'docx', label: 'Word nhận diện chữ OCR (.docx)', ext: 'docx' },
      { id: 'txt', label: 'Văn bản nhận diện chữ OCR (.txt)', ext: 'txt' },
    ],
    bmp: [
      { id: 'pdf', label: 'PDF (.pdf) — Phổ biến nhất', ext: 'pdf' },
      { id: 'jpg', label: 'Ảnh JPG phổ biến (.jpg)', ext: 'jpg' },
      { id: 'png', label: 'Ảnh PNG nét cao (.png)', ext: 'png' },
      { id: 'webp', label: 'Ảnh WEBP nhẹ (.webp)', ext: 'webp' },
    ],
    txt: [
      { id: 'pdf', label: 'PDF (.pdf) — Phổ biến nhất', ext: 'pdf' },
      { id: 'docx', label: 'Word (.docx)', ext: 'docx' },
      { id: 'html', label: 'Trang Web (.html)', ext: 'html' },
      { id: 'md', label: 'Markdown (.md)', ext: 'md' },
      { id: 'epub', label: 'Sách điện tử (.epub)', ext: 'epub' },
    ],
    md: [
      { id: 'pdf', label: 'PDF (.pdf) — Phổ biến nhất', ext: 'pdf' },
      { id: 'docx', label: 'Word (.docx)', ext: 'docx' },
      { id: 'html', label: 'Trang Web (.html)', ext: 'html' },
      { id: 'txt', label: 'Văn bản thuần (.txt)', ext: 'txt' },
      { id: 'epub', label: 'Sách điện tử (.epub)', ext: 'epub' },
    ],
    html: [
      { id: 'pdf', label: 'PDF (.pdf) — Phổ biến nhất', ext: 'pdf' },
      { id: 'docx', label: 'Word (.docx)', ext: 'docx' },
      { id: 'md', label: 'Markdown (.md)', ext: 'md' },
      { id: 'txt', label: 'Văn bản thuần (.txt)', ext: 'txt' },
    ],
    epub: [
      { id: 'pdf', label: 'PDF (.pdf) — Phổ biến nhất', ext: 'pdf' },
      { id: 'docx', label: 'Word (.docx)', ext: 'docx' },
      { id: 'txt', label: 'Văn bản thuần (.txt)', ext: 'txt' },
      { id: 'html', label: 'Trang Web (.html)', ext: 'html' },
    ],
    svg: [
      { id: 'png', label: 'Ảnh PNG nét cao (.png) — Phổ biến nhất', ext: 'png' },
      { id: 'pdf', label: 'PDF (.pdf)', ext: 'pdf' },
      { id: 'jpg', label: 'Ảnh JPG (.jpg)', ext: 'jpg' },
      { id: 'webp', label: 'Ảnh WEBP (.webp)', ext: 'webp' },
    ],
    eml: [
      { id: 'pdf', label: 'PDF (.pdf) — Phổ biến nhất', ext: 'pdf' },
      { id: 'docx', label: 'Word (.docx)', ext: 'docx' },
      { id: 'txt', label: 'Văn bản thuần (.txt)', ext: 'txt' },
    ],
    cbz: [
      { id: 'pdf', label: 'PDF (.pdf) — Phổ biến nhất', ext: 'pdf' },
    ],
    json: [
      { id: 'xlsx', label: 'Excel (.xlsx) — Phổ biến nhất', ext: 'xlsx' },
      { id: 'csv', label: 'Bảng dữ liệu (.csv)', ext: 'csv' },
      { id: 'pdf', label: 'PDF (.pdf)', ext: 'pdf' },
      { id: 'txt', label: 'Văn bản thuần (.txt)', ext: 'txt' },
    ],
  });

  function detectFileFormat(file) {
    const name = String(file?.name || '').toLowerCase();
    const m = name.match(/\.([a-z0-9]{2,6})$/);
    let ext = m ? m[1] : '';
    if (ext === 'jpeg') ext = 'jpg';
    if (ext === 'htm') ext = 'html';
    if (ext === 'markdown') ext = 'md';
    if (CONVERSION_MATRIX[ext]) return ext;
    const mime = String(file?.type || '').toLowerCase();
    if (mime.includes('pdf')) return 'pdf';
    if (mime.includes('wordprocessingml')) return 'docx';
    if (mime.includes('spreadsheetml')) return 'xlsx';
    if (mime.includes('presentationml')) return 'pptx';
    if (mime.includes('jpeg')) return 'jpg';
    if (mime.includes('png')) return 'png';
    if (mime.includes('webp')) return 'webp';
    if (mime.includes('svg')) return 'svg';
    if (mime.includes('csv')) return 'csv';
    if (mime.includes('html')) return 'html';
    if (mime.includes('json')) return 'json';
    if (mime.includes('text/')) return 'txt';
    return ext || 'txt';
  }

  function getSupportedTargetsForFormat(srcFmt) {
    const k = String(srcFmt || '').toLowerCase();
    return CONVERSION_MATRIX[k] || CONVERSION_MATRIX.txt;
  }

  function stripExt(name) {
    return String(name || 'tai_lieu').replace(/\.[^.]+$/, '');
  }

  async function ensureLib(id, globalCheck) {
    if (globalCheck()) return true;
    if (NS.ossHub?.ensureLoaded) {
      await NS.ossHub.ensureLoaded(id).catch(() => {});
    }
    if (globalCheck()) return true;
    const dlp = NS.dangLovePdf;
    if (id === 'pdf_lib' && dlp?.ensurePdfLib) await dlp.ensurePdfLib().catch(() => {});
    if (id === 'pdf_js' && dlp?.ensurePdfJs) await dlp.ensurePdfJs().catch(() => {});
    if (id === 'jszip' && dlp?.ensureJsZip) await dlp.ensureJsZip().catch(() => {});
    if (id === 'mammoth' && dlp?.ensureMammoth) await dlp.ensureMammoth().catch(() => {});
    if (id === 'xlsx' && dlp?.ensureXlsx) await dlp.ensureXlsx().catch(() => {});
    if (id === 'pptxgenjs' && dlp?.ensurePptxGen) await dlp.ensurePptxGen().catch(() => {});
    return globalCheck();
  }

  async function linesToPdfBlob(lines, title) {
    if (typeof NS.dangLovePdf?.renderLinesToVietnamesePdfBlob === 'function') {
      return NS.dangLovePdf.renderLinesToVietnamesePdfBlob(lines, title);
    }
    await ensureLib('pdf_lib', () => Boolean(global.PDFLib));
    const doc = await global.PDFLib.PDFDocument.create();
    const cv = document.createElement('canvas');
    cv.width = 1240;
    cv.height = 1754;
    const ctx = cv.getContext('2d');
    const perPage = 44;
    const arr = Array.isArray(lines) && lines.length ? lines : ['(Trống)'];
    for (let i = 0; i < arr.length; i += perPage) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.fillStyle = '#111827';
      ctx.font = '500 24px "Be Vietnam Pro", Arial, sans-serif';
      const slice = arr.slice(i, i + perPage);
      slice.forEach((ln, idx) => ctx.fillText(String(ln || '').slice(0, 96), 72, 96 + idx * 36));
      const jpgBytes = await (await fetch(cv.toDataURL('image/jpeg', 0.92))).arrayBuffer();
      const jpgImg = await doc.embedJpg(jpgBytes);
      const page = doc.addPage([595.28, 841.89]);
      page.drawImage(jpgImg, { x: 0, y: 0, width: 595.28, height: 841.89 });
    }
    const bytes = await doc.save();
    return new Blob([bytes], { type: 'application/pdf' });
  }

  async function paragraphsToDocxBlob(paragraphs, title) {
    if (typeof NS.dangLovePdf?.buildDocxBlobFromParagraphs === 'function') {
      return NS.dangLovePdf.buildDocxBlobFromParagraphs(paragraphs, title);
    }
    if (typeof NS.ossCluster2Pdf?.buildRealDocxBlob === 'function') {
      return NS.ossCluster2Pdf.buildRealDocxBlob(paragraphs, title);
    }
    return new Blob([paragraphs.join('\n\n')], { type: 'text/plain;charset=utf-8' });
  }

  async function chaptersToEpubBlob(title, paragraphs) {
    if (typeof NS.dangLovePdfPro?.buildEpubBlobFromChapters === 'function') {
      return NS.dangLovePdfPro.buildEpubBlobFromChapters(title, [{ title, paragraphs }]);
    }
    await ensureLib('jszip', () => Boolean(global.JSZip));
    const zip = new global.JSZip();
    zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
    zip.file('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
    const bodyHtml = paragraphs.map((p) => `<p>${escHtml(p)}</p>`).join('\n');
    zip.file('OEBPS/ch1.xhtml', `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${escHtml(title)}</title></head><body><h1>${escHtml(title)}</h1>${bodyHtml}</body></html>`);
    zip.file('OEBPS/content.opf', `<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${escHtml(title)}</dc:title><dc:language>vi</dc:language></metadata><manifest><item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="ch1"/></spine></package>`);
    return zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
  }

  async function linesToPptxBlob(title, lines) {
    await ensureLib('pptxgenjs', () => Boolean(global.PptxGenJS));
    if (!global.PptxGenJS) throw new Error('Không tải được thư viện PptxGenJS.');
    const pptx = new global.PptxGenJS();
    pptx.layout = 'LAYOUT_16x9';
    const perSlide = 10;
    const clean = lines.filter((l) => String(l || '').trim());
    const total = Math.max(1, Math.ceil(clean.length / perSlide));
    for (let s = 0; s < total; s++) {
      const slide = pptx.addSlide();
      slide.addText(s === 0 ? title : `${title} (${s + 1}/${total})`, {
        x: 0.5, y: 0.35, w: 9, h: 0.6, fontSize: 22, bold: true, color: '1e293b',
      });
      const body = clean.slice(s * perSlide, (s + 1) * perSlide).join('\n');
      slide.addText(body || '(Trống)', {
        x: 0.5, y: 1.15, w: 9, h: 4.1, fontSize: 14, color: '334155', valign: 'top',
      });
    }
    return pptx.write({ outputType: 'blob' });
  }

  async function rasterizeImageFileToBlob(file, targetExt) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = url;
      });
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, img.naturalWidth || img.width || 1200);
      cv.height = Math.max(1, img.naturalHeight || img.height || 900);
      const ctx = cv.getContext('2d');
      if (targetExt === 'jpg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cv.width, cv.height);
      }
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      const mime = targetExt === 'png' ? 'image/png' : targetExt === 'webp' ? 'image/webp' : 'image/jpeg';
      const outBlob = await new Promise((resolve) => cv.toBlob((b) => resolve(b), mime, 0.92));
      cv.width = 1;
      cv.height = 1;
      return outBlob;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function imagesToSinglePdfBlob(files) {
    await ensureLib('pdf_lib', () => Boolean(global.PDFLib));
    const doc = await global.PDFLib.PDFDocument.create();
    for (const file of files) {
      const jpgBlob = await rasterizeImageFileToBlob(file, 'jpg');
      const buf = await jpgBlob.arrayBuffer();
      const emb = await doc.embedJpg(buf);
      const isLand = emb.width > emb.height * 1.1;
      const pw = isLand ? 841.89 : 595.28;
      const ph = isLand ? 595.28 : 841.89;
      const margin = 20;
      const scale = Math.min((pw - margin * 2) / emb.width, (ph - margin * 2) / emb.height);
      const dw = emb.width * scale;
      const dh = emb.height * scale;
      const pg = doc.addPage([pw, ph]);
      pg.drawImage(emb, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
    }
    const bytes = await doc.save();
    return new Blob([bytes], { type: 'application/pdf' });
  }

  async function convertSingleItem(item) {
    const { file, srcFmt, targetFmt } = item;
    const base = stripExt(file.name);
    const outName = `${base}.${targetFmt}`;

    // 1. Ảnh -> Ảnh / PDF / OCR
    if (['jpg', 'png', 'webp', 'bmp', 'svg'].includes(srcFmt)) {
      if (targetFmt === 'pdf') {
        const blob = await imagesToSinglePdfBlob([file]);
        return [{ name: outName, blob }];
      }
      if (['png', 'jpg', 'webp'].includes(targetFmt)) {
        const blob = await rasterizeImageFileToBlob(file, targetFmt);
        return [{ name: outName, blob }];
      }
      if (targetFmt === 'docx' || targetFmt === 'txt') {
        await ensureLib('tesseract_js', () => Boolean(global.Tesseract));
        let txt = '';
        if (global.Tesseract?.recognize) {
          const res = await global.Tesseract.recognize(file, 'vie+eng');
          txt = String(res?.data?.text || '').trim();
        }
        if (!txt) txt = '(Không nhận diện được chữ từ ảnh này)';
        if (targetFmt === 'txt') return [{ name: outName, blob: new Blob([txt], { type: 'text/plain;charset=utf-8' }) }];
        const blob = await paragraphsToDocxBlob(txt.split(/\n+/), base);
        return [{ name: outName, blob }];
      }
    }

    // 2. Word (.DOCX) -> PDF / TXT / HTML / MD / EPUB / PPTX
    if (srcFmt === 'docx') {
      await ensureLib('mammoth', () => Boolean(global.mammoth));
      const ab = await file.arrayBuffer();
      if (targetFmt === 'html') {
        const h = (await global.mammoth.convertToHtml({ arrayBuffer: ab }))?.value || '';
        return [{ name: outName, blob: new Blob([`<!doctype html><html lang="vi"><meta charset="utf-8"><title>${escHtml(base)}</title><body>${h}</body></html>`], { type: 'text/html;charset=utf-8' }) }];
      }
      const raw = (await global.mammoth.extractRawText({ arrayBuffer: ab }))?.value || '';
      const lines = raw.split(/\r?\n/);
      if (targetFmt === 'txt') return [{ name: outName, blob: new Blob([raw], { type: 'text/plain;charset=utf-8' }) }];
      if (targetFmt === 'md') {
        const h = (await global.mammoth.convertToHtml({ arrayBuffer: ab }))?.value || '';
        const md = global.TurndownService ? new global.TurndownService().turndown(h) : raw;
        return [{ name: outName, blob: new Blob([md], { type: 'text/markdown;charset=utf-8' }) }];
      }
      if (targetFmt === 'epub') return [{ name: outName, blob: await chaptersToEpubBlob(base, lines.filter(Boolean)) }];
      if (targetFmt === 'pptx') return [{ name: outName, blob: await linesToPptxBlob(base, lines) }];
      return [{ name: outName, blob: await linesToPdfBlob(lines, base) }];
    }

    // 3. PDF -> DOCX / JPG / PNG / WEBP / XLSX / CSV / PPTX / TXT / MD / EPUB / JSON
    if (srcFmt === 'pdf') {
      await ensureLib('pdf_js', () => Boolean(global.pdfjsLib));
      const ab = await file.arrayBuffer();
      const pdf = await global.pdfjsLib.getDocument({ data: new Uint8Array(ab) }).promise;
      try {
        if (['jpg', 'png', 'webp'].includes(targetFmt)) {
          const mime = targetFmt === 'png' ? 'image/png' : targetFmt === 'webp' ? 'image/webp' : 'image/jpeg';
          const outputs = [];
          for (let p = 1; p <= pdf.numPages; p++) {
            const page = await pdf.getPage(p);
            const cv = document.createElement('canvas');
            try {
              const vp = page.getViewport({ scale: 2.0 });
              cv.width = vp.width;
              cv.height = vp.height;
              const ctx = cv.getContext('2d');
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, cv.width, cv.height);
              await page.render({ canvasContext: ctx, viewport: vp }).promise;
              const blob = await new Promise((res) => cv.toBlob(res, mime, 0.92));
              outputs.push({ name: `${base}_trang_${p}.${targetFmt}`, blob });
            } finally {
              cv.width = 1;
              cv.height = 1;
              try { page?.cleanup?.(); } catch (_eCl) {}
            }
          }
          return outputs;
        }

        if (targetFmt === 'pptx') {
          await ensureLib('pptxgenjs', () => Boolean(global.PptxGenJS));
          const pptx = new global.PptxGenJS();
          pptx.layout = 'LAYOUT_16x9';
          for (let p = 1; p <= pdf.numPages; p++) {
            const page = await pdf.getPage(p);
            const cv = document.createElement('canvas');
            try {
              const vp = page.getViewport({ scale: 1.5 });
              cv.width = vp.width;
              cv.height = vp.height;
              const ctx = cv.getContext('2d');
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, cv.width, cv.height);
              await page.render({ canvasContext: ctx, viewport: vp }).promise;
              const slide = pptx.addSlide();
              slide.addImage({ data: cv.toDataURL('image/jpeg', 0.88), x: 0.2, y: 0.2, w: 9.6, h: 5.2, sizing: { type: 'contain', w: 9.6, h: 5.2 } });
            } finally {
              cv.width = 1;
              cv.height = 1;
              try { page?.cleanup?.(); } catch (_eCl2) {}
            }
          }
          return [{ name: outName, blob: await pptx.write({ outputType: 'blob' }) }];
        }

        // Extract text lines & rows for DOCX / TXT / MD / EPUB / XLSX / CSV / JSON
        const allParas = [];
        const allRows = [];
        const jsonPages = [];
        for (let p = 1; p <= pdf.numPages; p++) {
          const page = await pdf.getPage(p);
          try {
            const tc = await page.getTextContent();
            const byY = new Map();
            for (const it of tc.items || []) {
              const y = Math.round((it.transform?.[5] || 0) / 8) * 8;
              if (!byY.has(y)) byY.set(y, []);
              byY.get(y).push({ x: it.transform?.[4] || 0, s: it.str || '' });
            }
            const ys = Array.from(byY.keys()).sort((a, b) => b - a);
            const pageLines = [];
            for (const y of ys) {
              const cells = byY.get(y).sort((a, b) => a.x - b.x);
              const line = cells.map((c) => c.s).join(' ').replace(/\s+/g, ' ').trim();
              if (line) {
                pageLines.push(line);
                allParas.push(line);
                allRows.push(cells.map((c) => c.s.trim()).filter(Boolean));
              }
            }
            jsonPages.push({ page: p, lines: pageLines });
          } finally {
            try { page?.cleanup?.(); } catch (_eCl3) {}
          }
        }

        if (targetFmt === 'txt') return [{ name: outName, blob: new Blob([allParas.join('\n')], { type: 'text/plain;charset=utf-8' }) }];
        if (targetFmt === 'md') return [{ name: outName, blob: new Blob([`# ${base}\n\n${allParas.join('\n\n')}`], { type: 'text/markdown;charset=utf-8' }) }];
        if (targetFmt === 'json') return [{ name: outName, blob: new Blob([JSON.stringify({ title: base, pages: jsonPages }, null, 2)], { type: 'application/json;charset=utf-8' }) }];
        if (targetFmt === 'epub') return [{ name: outName, blob: await chaptersToEpubBlob(base, allParas) }];
        if (targetFmt === 'csv') {
          const csv = '\uFEFF' + allRows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
          return [{ name: outName, blob: new Blob([csv], { type: 'text/csv;charset=utf-8' }) }];
        }
        if (targetFmt === 'xlsx') {
          await ensureLib('xlsx', () => Boolean(global.XLSX));
          const wb = global.XLSX.utils.book_new();
          const ws = global.XLSX.utils.aoa_to_sheet(allRows.length ? allRows : [['(Không tìm thấy bảng trong PDF)']]);
          global.XLSX.utils.book_append_sheet(wb, ws, 'DuLieuPDF');
          const outBuf = global.XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
          return [{ name: outName, blob: new Blob([outBuf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) }];
        }
        return [{ name: outName, blob: await paragraphsToDocxBlob(allParas, base) }];
      } finally {
        try { await pdf?.cleanup?.(); } catch (_ePdfCl) {}
        try { await pdf?.destroy?.(); } catch (_ePdfDes) {}
      }
    }

    // 4. Bảng tính (XLSX / XLS / CSV / JSON)
    if (['xlsx', 'xls', 'csv', 'json'].includes(srcFmt)) {
      await ensureLib('xlsx', () => Boolean(global.XLSX));
      let wb;
      if (srcFmt === 'json') {
        const parsed = JSON.parse(await file.text());
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        wb = global.XLSX.utils.book_new();
        global.XLSX.utils.book_append_sheet(wb, global.XLSX.utils.json_to_sheet(arr), 'Sheet1');
      } else {
        wb = global.XLSX.read(await file.arrayBuffer(), { type: 'array' });
      }
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      if (targetFmt === 'xlsx') {
        const outBuf = global.XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        return [{ name: outName, blob: new Blob([outBuf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) }];
      }
      if (targetFmt === 'csv') {
        const csv = '\uFEFF' + global.XLSX.utils.sheet_to_csv(firstSheet);
        return [{ name: outName, blob: new Blob([csv], { type: 'text/csv;charset=utf-8' }) }];
      }
      if (targetFmt === 'json') {
        const js = JSON.stringify(global.XLSX.utils.sheet_to_json(firstSheet), null, 2);
        return [{ name: outName, blob: new Blob([js], { type: 'application/json;charset=utf-8' }) }];
      }
      if (targetFmt === 'html') {
        const h = global.XLSX.utils.sheet_to_html(firstSheet);
        return [{ name: outName, blob: new Blob([h], { type: 'text/html;charset=utf-8' }) }];
      }
      const rows = global.XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
      const lines = rows.map((r) => (Array.isArray(r) ? r.join(' | ') : String(r)));
      if (targetFmt === 'txt') return [{ name: outName, blob: new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }) }];
      if (targetFmt === 'docx') return [{ name: outName, blob: await paragraphsToDocxBlob(lines, base) }];
      return [{ name: outName, blob: await linesToPdfBlob(lines, base) }];
    }

    // 5. PowerPoint (.PPTX) -> PDF / DOCX / TXT
    if (srcFmt === 'pptx') {
      await ensureLib('jszip', () => Boolean(global.JSZip));
      const zip = await global.JSZip.loadAsync(await file.arrayBuffer());
      const slidePaths = Object.keys(zip.files).filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k)).sort();
      const lines = [];
      for (let i = 0; i < slidePaths.length; i++) {
        const xml = await zip.files[slidePaths[i]].async('string');
        const texts = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map((m) => m[1]);
        lines.push(`--- Slide ${i + 1} ---`, ...texts, '');
      }
      if (targetFmt === 'txt') return [{ name: outName, blob: new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }) }];
      if (targetFmt === 'docx') return [{ name: outName, blob: await paragraphsToDocxBlob(lines, base) }];
      return [{ name: outName, blob: await linesToPdfBlob(lines, base) }];
    }

    // 6. EPUB -> PDF / DOCX / TXT / HTML
    if (srcFmt === 'epub') {
      await ensureLib('jszip', () => Boolean(global.JSZip));
      const zip = await global.JSZip.loadAsync(await file.arrayBuffer());
      const htmlFiles = Object.keys(zip.files).filter((k) => /\.(xhtml|html|htm)$/i.test(k)).sort();
      const paras = [];
      let rawHtml = '';
      for (const hf of htmlFiles) {
        const s = await zip.files[hf].async('string');
        rawHtml += s + '\n';
        const div = document.createElement('div');
        div.innerHTML = s;
        const txt = String(div.innerText || div.textContent || '').trim();
        if (txt) paras.push(...txt.split(/\n+/).map((l) => l.trim()).filter(Boolean));
      }
      if (targetFmt === 'html') return [{ name: outName, blob: new Blob([rawHtml], { type: 'text/html;charset=utf-8' }) }];
      if (targetFmt === 'txt') return [{ name: outName, blob: new Blob([paras.join('\n\n')], { type: 'text/plain;charset=utf-8' }) }];
      if (targetFmt === 'docx') return [{ name: outName, blob: await paragraphsToDocxBlob(paras, base) }];
      return [{ name: outName, blob: await linesToPdfBlob(paras, base) }];
    }

    // 7. CBZ -> PDF
    if (srcFmt === 'cbz') {
      await ensureLib('jszip', () => Boolean(global.JSZip));
      const zip = await global.JSZip.loadAsync(await file.arrayBuffer());
      const imgPaths = Object.keys(zip.files).filter((k) => /\.(jpg|jpeg|png|webp)$/i.test(k)).sort();
      const imgFiles = [];
      for (const p of imgPaths) {
        const b = await zip.files[p].async('blob');
        imgFiles.push(new File([b], p));
      }
      return [{ name: outName, blob: await imagesToSinglePdfBlob(imgFiles) }];
    }

    // 8. TXT / MD / HTML / EML -> PDF / DOCX / HTML / MD / EPUB / TXT
    const rawText = await file.text();
    let plainText = rawText;
    if (srcFmt === 'html') {
      const div = document.createElement('div');
      div.innerHTML = rawText;
      plainText = String(div.innerText || div.textContent || '').trim();
    }
    const lines = plainText.split(/\r?\n/);
    if (targetFmt === 'txt') return [{ name: outName, blob: new Blob([plainText], { type: 'text/plain;charset=utf-8' }) }];
    if (targetFmt === 'md') {
      const md = srcFmt === 'html' && global.TurndownService ? new global.TurndownService().turndown(rawText) : plainText;
      return [{ name: outName, blob: new Blob([md], { type: 'text/markdown;charset=utf-8' }) }];
    }
    if (targetFmt === 'html') {
      const htmlDoc = `<!doctype html><html lang="vi"><meta charset="utf-8"><title>${escHtml(base)}</title><body style="font-family:sans-serif;max-width:820px;margin:2rem auto;line-height:1.6;">${lines.map((l) => `<p>${escHtml(l)}</p>`).join('')}</body></html>`;
      return [{ name: outName, blob: new Blob([htmlDoc], { type: 'text/html;charset=utf-8' }) }];
    }
    if (targetFmt === 'epub') return [{ name: outName, blob: await chaptersToEpubBlob(base, lines.filter(Boolean)) }];
    if (targetFmt === 'docx') return [{ name: outName, blob: await paragraphsToDocxBlob(lines, base) }];
    return [{ name: outName, blob: await linesToPdfBlob(lines, base) }];
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  }

  class UniversalSmartConverterModal {
    constructor() {
      this.items = [];
      this.outputs = [];
      this.mergeImagesToSinglePdf = true;
      this.isConverting = false;
      this.statusMsg = '';
      this.onBack = null;
    }

    openModal(opts = {}) {
      this.onBack = typeof opts.onBack === 'function' ? opts.onBack : () => NS.cardHub?.openDangLovePdf7GroupsModal?.();
      this.statusMsg = '';

      let modal = document.getElementById('modal-universal-smart-converter');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-universal-smart-converter';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('data-at-id', 'modal-universal-smart-converter');
        modal.className = 'fixed inset-0 z-[2147483120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto';
        document.body.appendChild(modal);
      }
      modal.classList.remove('hidden');
      NS.modalStack?.bringToFront?.(modal);
      this.render(modal);
    }

    closeModal() {
      const modal = document.getElementById('modal-universal-smart-converter');
      if (modal) modal.classList.add('hidden');
    }

    addFiles(fileList) {
      const incoming = Array.from(fileList || []);
      for (const f of incoming) {
        const srcFmt = detectFileFormat(f);
        const targets = getSupportedTargetsForFormat(srcFmt);
        this.items.push({
          id: `conv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          file: f,
          srcFmt,
          targetFmt: targets[0]?.id || 'pdf',
          status: 'ready',
          error: '',
        });
      }
      this.outputs = [];
      const modal = document.getElementById('modal-universal-smart-converter');
      if (modal) this.render(modal);
    }

    async runConvertAll() {
      if (!this.items.length || this.isConverting) return;
      this.isConverting = true;
      this.outputs = [];
      this.statusMsg = 'Đang chuyển đổi tệp ngay trên máy của bạn...';
      const modal = document.getElementById('modal-universal-smart-converter');
      if (modal) this.render(modal);
      const bg = NS.biBackgroundRunner || global.BiBackgroundRunner;
      const bgTask = bg?.beginTask?.({
        id: `usc_convert_${Date.now()}`,
        moduleId: 'mod46_smart_converter',
        title: 'Chuyển đổi định dạng thông minh',
        totalSteps: Math.max(1, this.items.length),
        keepAudioAlive: false,
      });

      try {
        // Nếu có >= 2 ảnh cùng chọn đích PDF & bật gộp -> gộp thành 1 PDF duy nhất gọn gàng
        const imgToPdfItems = this.mergeImagesToSinglePdf
          ? this.items.filter((it) => ['jpg', 'png', 'webp', 'bmp'].includes(it.srcFmt) && it.targetFmt === 'pdf')
          : [];
        const mergedIds = new Set(imgToPdfItems.length >= 2 ? imgToPdfItems.map((it) => it.id) : []);

        if (mergedIds.size >= 2) {
          const mergedBlob = await imagesToSinglePdfBlob(imgToPdfItems.map((it) => it.file));
          this.outputs.push({ name: `Gop_${imgToPdfItems.length}_Anh.pdf`, blob: mergedBlob, srcName: `${imgToPdfItems.length} ảnh` });
          imgToPdfItems.forEach((it) => { it.status = 'done'; });
        }

        for (let i = 0; i < this.items.length; i++) {
          const it = this.items[i];
          if (mergedIds.has(it.id)) continue;
          it.status = 'working';
          it.error = '';
          this.statusMsg = `Đang chuyển đổi (${i + 1}/${this.items.length}): ${it.file.name} → .${it.targetFmt.toUpperCase()}...`;
          if (bgTask) bg.updateTask(bgTask.id, { doneSteps: i + 1, totalSteps: this.items.length, statusText: this.statusMsg, checkpointPayload: { file: it.file.name, index: i + 1 } });
          if (modal) this.render(modal);
          try {
            const resList = await convertSingleItem(it);
            for (const out of resList) {
              this.outputs.push({ ...out, srcName: it.file.name });
            }
            it.status = 'done';
          } catch (err) {
            it.status = 'error';
            it.error = err?.message || 'Lỗi chuyển đổi định dạng này.';
          }
        }
        this.statusMsg = this.outputs.length
          ? `Hoàn tất! Đã tạo ${this.outputs.length} tệp kết quả sẵn sàng tải về.`
          : 'Chưa tạo được tệp nào. Kiểm tra thông báo lỗi ở từng tệp.';
      } finally {
        if (bgTask) bg.endTask(bgTask.id, { status: 'completed', clearCheckpoint: true });
        this.isConverting = false;
        if (modal) this.render(modal);
      }
    }

    async downloadAllZip() {
      if (this.outputs.length < 2) return;
      await ensureLib('jszip', () => Boolean(global.JSZip));
      const zip = new global.JSZip();
      for (const out of this.outputs) {
        zip.file(out.name, out.blob);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      triggerDownload(blob, `DangLovePDF_ChuyenDoi_${Date.now()}.zip`);
    }

    render(modal) {
      const tr = (s) => (NS.i18n?.translateText ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      const imgToPdfCount = this.items.filter((it) => ['jpg', 'png', 'webp', 'bmp'].includes(it.srcFmt) && it.targetFmt === 'pdf').length;

      modal.innerHTML = `
        <div class="my-auto w-full max-w-5xl rounded-2xl border border-violet-500/40 bg-zinc-950 text-zinc-100 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
          <!-- Header cố định 3 cột căn giữa với nút Quay lại 7 Nhóm ĐăngLovePDF & Đóng -->
          <div class="px-4 py-3 border-b border-zinc-800 bg-zinc-900/95 bns-modal-header-bar shrink-0">
            <div class="flex items-center justify-start">
              <button type="button" id="btn-usc-back" data-at-id="usc-btn-back" class="px-4 py-2 min-h-[48px] rounded-xl bg-emerald-950 hover:bg-emerald-800 border border-emerald-500/45 text-emerald-200 text-xs sm:text-sm font-bold cursor-pointer inline-flex items-center justify-center text-center shrink-0">← ${escHtml(tr('7 Nhóm ĐăngLovePDF'))}</button>
            </div>
            <h2 class="text-sm sm:text-base font-bold text-violet-200 text-center" data-bi-tip-title="${escHtml(tr('Chuyển Đổi Định Dạng Thông Minh (Đa Tệp)'))}" data-bi-tip-desc="${escHtml(tr('Tải 1 hoặc nhiều tệp lên — tự nhận diện định dạng & hiển thị mọi định dạng chuyển đổi theo độ phổ biến.'))}">${escHtml(tr('Chuyển Đổi Định Dạng Thông Minh (Đa Tệp)'))}</h2>
            <div class="flex items-center justify-end">
              <button type="button" id="btn-usc-close" data-at-expect="closes:#modal-universal-smart-converter" class="px-4 py-2 min-h-[48px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-bold cursor-pointer inline-flex items-center justify-center text-center shrink-0">✕ ${escHtml(tr('Đóng'))}</button>
            </div>
          </div>

          <!-- Thân 2 Cột: Trái (Tệp nguồn đã tải) | Phải (Chọn định dạng đích & Kết quả) -->
          <div class="flex-1 min-h-0 overflow-y-auto p-3.5 grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            <!-- CỘT TRÁI: TỆP NGƯỜI DÙNG ĐÃ TẢI LÊN -->
            <div class="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3.5 flex flex-col gap-3">
              <h3 class="text-xs sm:text-sm font-bold text-emerald-300 text-center w-full">${escHtml(tr('Tệp nguồn đã tải lên'))} (${this.items.length})</h3>
              <div class="flex flex-wrap items-center justify-center gap-2">
                <label class="px-4 py-2 min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold cursor-pointer inline-flex items-center justify-center text-center gap-1 shadow">
                  <span>+ ${escHtml(tr('Thêm tệp mới'))}</span>
                  <input type="file" id="inp-usc-files" multiple accept=".pdf,.docx,.xlsx,.xls,.csv,.pptx,.jpg,.jpeg,.png,.webp,.bmp,.txt,.md,.html,.htm,.epub,.svg,.eml,.cbz,.json" class="hidden" />
                </label>
                ${this.items.length ? `<button type="button" id="btn-usc-clear-all" class="px-4 py-2 min-h-[48px] rounded-xl bg-zinc-800 hover:bg-rose-700 text-zinc-300 hover:text-white text-xs sm:text-sm font-bold cursor-pointer inline-flex items-center justify-center text-center">${escHtml(tr('Xóa'))}</button>` : ''}
              </div>

              <div id="usc-dropzone" class="rounded-xl border-[1.5px] border-dashed border-violet-500/45 bg-zinc-950/75 px-4 py-4 text-center cursor-pointer hover:border-emerald-400/70 transition-colors">
                <div class="text-xs sm:text-sm font-bold text-zinc-200">${escHtml(tr('Kéo thả nhiều tệp vào đây hoặc bấm để chọn từ máy'))}</div>
                <div class="text-[11px] text-zinc-400 mt-1">${escHtml(tr('DOCX · PDF · XLSX · CSV · PPTX · Ảnh · TXT · MD · HTML · EPUB · SVG · EML · CBZ · JSON'))}</div>
              </div>

              <div class="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                ${this.items.length
                  ? this.items.map((it) => `
                    <div class="p-2.5 rounded-xl border border-zinc-800 bg-zinc-950/90 flex items-center justify-between gap-2">
                      <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-1.5">
                          <span class="px-1.5 py-0.5 rounded bg-violet-500/25 border border-violet-400/40 text-violet-200 text-[10px] font-bold uppercase shrink-0">${escHtml(it.srcFmt)}</span>
                          <span class="text-xs font-bold text-zinc-100 truncate" title="${escHtml(it.file.name)}">${escHtml(it.file.name)}</span>
                        </div>
                        <div class="text-[10.5px] text-zinc-400 mt-0.5">${fmtBytes(it.file.size)} · ${it.status === 'done' ? '<span class="text-emerald-400 font-bold">Xong</span>' : it.status === 'error' ? `<span class="text-rose-400">${escHtml(it.error)}</span>` : escHtml(tr('Sẵn sàng chuyển đổi'))}</div>
                      </div>
                      <button type="button" data-usc-remove="${escHtml(it.id)}" class="px-3 py-2 min-h-[48px] rounded-lg bg-zinc-800 hover:bg-rose-600 text-zinc-300 hover:text-white text-xs font-bold cursor-pointer inline-flex items-center justify-center shrink-0">✕</button>
                    </div>
                  `).join('')
                  : `<div class="p-4 text-center text-xs text-zinc-500">${escHtml(tr('Chưa có tệp nào.'))}</div>`}
              </div>
            </div>

            <!-- CỘT PHẢI: CHỌN ĐỊNH DẠNG CHUYỂN ĐỔI & TẢI KẾT QUẢ -->
            <div class="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3.5 flex flex-col gap-3">
              <h3 class="text-xs sm:text-sm font-bold text-violet-200 text-center w-full">${escHtml(tr('Tệp sau chuyển đổi & Định dạng đích'))}</h3>
              ${this.outputs.length >= 2 ? `<div class="flex justify-center"><button type="button" id="btn-usc-dl-zip" class="px-4 py-2 min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs sm:text-sm font-bold cursor-pointer inline-flex items-center justify-center text-center">${escHtml(tr('Tải tất cả (.ZIP)'))}</button></div>` : ''}

              ${this.items.length ? `
                <div class="space-y-2 max-h-[250px] overflow-y-auto pr-1">
                  ${this.items.map((it) => {
                    const targets = getSupportedTargetsForFormat(it.srcFmt);
                    return `
                      <div class="p-2.5 rounded-xl border border-zinc-800 bg-zinc-950/90 space-y-1.5">
                        <div class="flex items-center justify-between gap-2 text-[11px]">
                          <span class="font-bold text-zinc-200 truncate">${escHtml(it.file.name)}</span>
                          <span class="text-emerald-300 font-bold shrink-0">${escHtml(it.srcFmt.toUpperCase())} →</span>
                        </div>
                        <select data-usc-target="${escHtml(it.id)}" class="w-full px-3 py-2 min-h-[48px] rounded-xl bg-zinc-900 border border-violet-500/45 text-xs font-bold text-zinc-100">
                          ${targets.map((t) => `<option value="${escHtml(t.id)}" ${t.id === it.targetFmt ? 'selected' : ''}>${escHtml(tr(t.label))}</option>`).join('')}
                        </select>
                      </div>
                    `;
                  }).join('')}
                </div>

                ${imgToPdfCount >= 2 ? `
                  <label class="flex items-center justify-center gap-2 text-xs text-emerald-200 bg-emerald-950/30 border border-emerald-500/35 rounded-xl p-3 cursor-pointer text-center">
                    <input type="checkbox" id="chk-usc-merge-imgs" ${this.mergeImagesToSinglePdf ? 'checked' : ''} class="accent-emerald-500 w-4 h-4" />
                    <span>${escHtml(tr('Gộp tất cả ảnh thành 1 file PDF duy nhất'))}</span>
                  </label>
                ` : ''}

                <button type="button" id="btn-usc-run" data-at-id="usc-btn-run" ${this.isConverting ? 'disabled' : ''} class="w-full py-3 min-h-[48px] rounded-xl bg-gradient-to-r from-violet-600 to-emerald-600 hover:from-violet-500 hover:to-emerald-500 disabled:opacity-50 text-white text-sm font-bold cursor-pointer shadow-lg inline-flex items-center justify-center text-center">
                  ${this.isConverting ? escHtml(tr('Đang chuyển đổi...')) : `${escHtml(tr('Chuyển Đổi Ngay'))} (${this.items.length} ${escHtml(tr('tệp'))})`}
                </button>
              ` : `
                <div class="flex-1 flex flex-col items-center justify-center p-5 text-center rounded-xl border border-dashed border-zinc-800 text-xs text-zinc-400">
                  <div class="font-bold text-zinc-200">${escHtml(tr('Tự động gợi ý mọi định dạng chuyển đổi'))}</div>
                </div>
              `}

              ${this.statusMsg ? `<div class="text-xs font-bold text-center text-emerald-300">${escHtml(this.statusMsg)}</div>` : ''}

              ${this.outputs.length ? `
                <div class="space-y-2 border-t border-zinc-800 pt-2.5 max-h-[220px] overflow-y-auto">
                  <div class="text-[11px] font-bold text-amber-300 text-center">${escHtml(tr('Kết quả sẵn sàng tải xuống'))} (${this.outputs.length})</div>
                  ${this.outputs.map((out, idx) => `
                    <div class="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/40 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <div class="text-xs font-bold text-emerald-200 truncate">${escHtml(out.name)}</div>
                        <div class="text-[10px] text-zinc-400">${fmtBytes(out.blob?.size || 0)}</div>
                      </div>
                      <button type="button" data-usc-dl="${idx}" class="px-4 py-2 min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer inline-flex items-center justify-center text-center shrink-0">${escHtml(tr('Tải về'))}</button>
                    </div>
                  `).join('')}
                </div>
              ` : ''}
            </div>
          </div>
        </div>
      `;

      modal.querySelector('#btn-usc-close')?.addEventListener('click', () => this.closeModal());
      modal.querySelector('#btn-usc-back')?.addEventListener('click', () => {
        this.closeModal();
        if (typeof this.onBack === 'function') this.onBack();
      });
      const fileInput = modal.querySelector('#inp-usc-files');
      fileInput?.addEventListener('change', (ev) => {
        if (ev.target.files?.length) this.addFiles(ev.target.files);
      });
      const dz = modal.querySelector('#usc-dropzone');
      dz?.addEventListener('click', () => fileInput?.click());
      dz?.addEventListener('dragover', (ev) => { ev.preventDefault(); dz.classList.add('border-emerald-400'); });
      dz?.addEventListener('dragleave', () => dz.classList.remove('border-emerald-400'));
      dz?.addEventListener('drop', (ev) => {
        ev.preventDefault();
        dz.classList.remove('border-emerald-400');
        if (ev.dataTransfer?.files?.length) this.addFiles(ev.dataTransfer.files);
      });
      modal.querySelector('#btn-usc-clear-all')?.addEventListener('click', () => {
        this.items = [];
        this.outputs = [];
        this.statusMsg = '';
        this.render(modal);
      });
      modal.querySelectorAll('[data-usc-remove]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const rid = btn.getAttribute('data-usc-remove');
          this.items = this.items.filter((x) => x.id !== rid);
          this.outputs = [];
          this.render(modal);
        });
      });
      modal.querySelectorAll('[data-usc-target]').forEach((sel) => {
        sel.addEventListener('change', () => {
          const id = sel.getAttribute('data-usc-target');
          const found = this.items.find((x) => x.id === id);
          if (found) found.targetFmt = sel.value;
          this.render(modal);
        });
      });
      modal.querySelector('#chk-usc-merge-imgs')?.addEventListener('change', (ev) => {
        this.mergeImagesToSinglePdf = Boolean(ev.target.checked);
      });
      modal.querySelector('#btn-usc-run')?.addEventListener('click', () => this.runConvertAll());
      modal.querySelector('#btn-usc-dl-zip')?.addEventListener('click', () => this.downloadAllZip());
      modal.querySelectorAll('[data-usc-dl]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-usc-dl'));
          const out = this.outputs[idx];
          if (out?.blob) triggerDownload(out.blob, out.name);
        });
      });
    }
  }

  async function convertSingleFileToPdfBytes(file) {
    const srcFmt = detectFileFormat(file);
    if (srcFmt === 'pdf') {
      return new Uint8Array(await file.arrayBuffer());
    }
    const res = await convertSingleItem({ file, srcFmt, targetFmt: 'pdf' });
    const first = Array.isArray(res) ? res[0] : res;
    if (!first?.blob) throw new Error(`Không thể chuyển ${file?.name || 'tệp'} sang PDF.`);
    return new Uint8Array(await first.blob.arrayBuffer());
  }

  const instance = new UniversalSmartConverterModal();
  const api = {
    CONVERSION_MATRIX,
    detectFileFormat,
    getSupportedTargetsForFormat,
    convertSingleFileToPdfBytes,
    openModal: (opts) => instance.openModal(opts),
    closeModal: () => instance.closeModal(),
    instance,
  };

  NS.universalSmartConverter = api;
  global.NoirUniversalSmartConverter = api;
})(typeof window !== 'undefined' ? window : globalThis);
