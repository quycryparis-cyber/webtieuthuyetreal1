/**
 * ============================================================================
 * SMART MULTI-FORMAT MERGE & SPLIT ENGINE (v243)
 * (modules/pdf/smartMultiFormatMergeSplit.js)
 * ============================================================================
 * Mở từ nút "Định dạng khác" ngay dưới nút "Chọn tệp từ máy tính" ở Gộp/Tách PDF.
 * Tự động nhận diện 18+ định dạng tệp và thực thi:
 *  - Gộp thông minh (Native giữ định dạng gốc hoặc hợp nhất tuần tự sang PDF khi trộn loại):
 *      • DOCX: OOXML Native Body+Relationship Merge (giữ >90% style/bảng/ảnh,
 *        6 chốt chặn Word/Google Docs, tự fallback khi gặp charts/SmartArt/footnotes)
 *      • XLSX/XLS/CSV: SheetJS gộp trang tính (tên <=31 ký tự sạch ký tự cấm) hoặc nối bảng
 *      • PPTX: trích slide dựng lại sạch bằng PptxGenJS hoặc gộp PDF
 *      • EPUB: đổi tiền tố thư mục b1/, b2/, hợp nhất manifest/spine, mimetype STORE #0
 *      • Ảnh (JPG/PNG/WEBP/BMP) & CBZ: gộp thành PDF hoặc CBZ
 *      • TXT/MD/HTML/JSON: nối sạch hoặc hợp nhất mảng/object JSON
 *      • Trộn nhiều định dạng: chạy tuần tự for...of qua universalSmartConverter -> PDF
 *  - Tách thông minh theo từng loại tệp (0 jargon, xuất tệp đơn hoặc .ZIP).
 * ============================================================================
 */
(function initSmartMultiFormatMergeSplit(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const MIME_BY_EXT = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    bmp: 'image/bmp',
    svg: 'image/svg+xml',
  };

  const SPLIT_MODES_BY_FORMAT = Object.freeze({
    pdf: [
      { id: 'per_page', label: 'Tách từng trang' },
      { id: 'ranges', label: 'Theo khoảng trang (1-3, 5)' },
      { id: 'every_n', label: 'Chia đều mỗi N trang' },
    ],
    docx: [
      { id: 'pagebreak', label: 'Theo ngắt trang' },
      { id: 'heading', label: 'Theo tiêu đề mục lớn' },
      { id: 'every_n', label: 'Chia đều mỗi N đoạn' },
    ],
    xlsx: [
      { id: 'per_sheet', label: 'Tách từng trang tính (Sheet)' },
      { id: 'every_n_rows', label: 'Chia đều mỗi N dòng' },
    ],
    xls: [
      { id: 'per_sheet', label: 'Tách từng trang tính (Sheet)' },
      { id: 'every_n_rows', label: 'Chia đều mỗi N dòng' },
    ],
    csv: [
      { id: 'every_n_rows', label: 'Chia đều mỗi N dòng' },
    ],
    pptx: [
      { id: 'per_slide', label: 'Tách từng trang chiếu' },
      { id: 'ranges', label: 'Theo khoảng trang (1-4, 5-8)' },
    ],
    epub: [
      { id: 'per_chapter', label: 'Tách từng chương' },
      { id: 'every_n_chapters', label: 'Gom nhóm mỗi N chương' },
    ],
    txt: [
      { id: 'heading', label: 'Theo dòng tiêu đề (#, ##)' },
      { id: 'every_n_lines', label: 'Chia đều mỗi N dòng' },
      { id: 'blank_para', label: 'Theo đoạn trống' },
    ],
    md: [
      { id: 'heading', label: 'Theo dòng tiêu đề (#, ##)' },
      { id: 'every_n_lines', label: 'Chia đều mỗi N dòng' },
      { id: 'blank_para', label: 'Theo đoạn trống' },
    ],
    html: [
      { id: 'heading', label: 'Theo tiêu đề mục lớn' },
      { id: 'every_n_lines', label: 'Chia đều mỗi N dòng' },
    ],
    json: [
      { id: 'every_n_items', label: 'Chia đều mỗi N mục (danh sách)' },
      { id: 'by_keys', label: 'Tách theo từng nhóm khóa chính' },
    ],
    cbz: [
      { id: 'ranges', label: 'Theo khoảng trang ảnh (1-5, 6-10)' },
      { id: 'every_n_pages', label: 'Chia đều mỗi N trang thành từng tập' },
    ],
  });

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtBytes(n) {
    const v = Number(n) || 0;
    if (v < 1024) return `${v} B`;
    if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
    return `${(v / (1024 * 1024)).toFixed(2)} MB`;
  }

  function stripExt(name) {
    return String(name || 'tai_lieu').replace(/\.[^.]+$/, '');
  }

  function detectFormat(file) {
    if (NS.universalSmartConverter?.detectFileFormat) {
      return NS.universalSmartConverter.detectFileFormat(file);
    }
    const name = String(file?.name || '').toLowerCase();
    const ext = name.includes('.') ? name.split('.').pop() : '';
    if (ext === 'jpeg') return 'jpg';
    if (ext === 'htm') return 'html';
    if (ext) return ext;
    return 'txt';
  }

  function sanitizeSheetName(rawName, usedSet) {
    let base = String(rawName || 'Sheet')
      .replace(/[:\\/?*\[\]]/g, '_')
      .replace(/^'+|'+$/g, '')
      .trim();
    if (!base) base = 'Sheet';
    base = base.slice(0, 31);
    if (!usedSet) return base;
    let candidate = base;
    let idx = 2;
    while (usedSet.has(candidate.toLowerCase())) {
      const suffix = `_${idx++}`;
      candidate = base.slice(0, Math.max(1, 31 - suffix.length)) + suffix;
    }
    usedSet.add(candidate.toLowerCase());
    return candidate;
  }

  function parseRangeString(rangeStr, totalCount) {
    const maxN = Math.max(1, Number(totalCount) || 1);
    const parts = String(rangeStr || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const groups = [];
    for (const p of parts) {
      const m = /^(\d+)\s*-\s*(\d+)$/.exec(p);
      if (m) {
        let a = Math.max(1, Math.min(maxN, Number(m[1])));
        let b = Math.max(1, Math.min(maxN, Number(m[2])));
        if (a > b) [a, b] = [b, a];
        const arr = [];
        for (let i = a; i <= b; i++) arr.push(i - 1);
        if (arr.length) groups.push(arr);
      } else if (/^\d+$/.test(p)) {
        const n = Math.max(1, Math.min(maxN, Number(p)));
        groups.push([n - 1]);
      }
    }
    if (!groups.length) {
      for (let i = 0; i < maxN; i++) groups.push([i]);
    }
    return groups;
  }

  async function ensureJsZipLib(injected) {
    if (injected) return injected;
    if (global.JSZip) return global.JSZip;
    if (NS.ossHub?.ensureLoaded) {
      await NS.ossHub.ensureLoaded('jszip');
      if (global.JSZip) return global.JSZip;
    }
    throw new Error('Không nạp được thư viện JSZip.');
  }

  async function ensurePdfLib(injected) {
    if (injected) return injected;
    if (global.PDFLib) return global.PDFLib;
    if (NS.ossHub?.ensureLoaded) {
      await NS.ossHub.ensureLoaded('pdf_lib');
      if (global.PDFLib) return global.PDFLib;
    }
    throw new Error('Không nạp được thư viện PDF-Lib.');
  }

  async function ensureXlsxLib(injected) {
    if (injected) return injected;
    if (global.XLSX) return global.XLSX;
    if (NS.ossHub?.ensureLoaded) {
      await NS.ossHub.ensureLoaded('sheetjs_xlsx');
      if (global.XLSX) return global.XLSX;
    }
    throw new Error('Không nạp được thư viện SheetJS.');
  }

  async function ensurePptxGenLib(injected) {
    if (injected) return injected;
    if (global.PptxGenJS) return global.PptxGenJS;
    if (NS.ossHub?.ensureLoaded) {
      await NS.ossHub.ensureLoaded('pptxgenjs');
      if (global.PptxGenJS) return global.PptxGenJS;
    }
    throw new Error('Không nạp được thư viện PptxGenJS.');
  }

  /* ========================================================================= */
  /* 1. OOXML NATIVE DOCX MERGE & SPLIT (6 CHỐT CHẶN WORD & GOOGLE DOCS)       */
  /* ========================================================================= */
  function ensureXmlDecl(xmlText) {
    const cleaned = String(xmlText || '').replace(/^\uFEFF/, '').replace(/^<\?xml[^>]*\?>\s*/i, '');
    return `${XML_DECL}\n${cleaned}`;
  }

  function extractRootTagAndAttrs(xmlText, tagName) {
    const re = new RegExp(`<${tagName}\\b([^>]*)>`, 'i');
    const m = re.exec(xmlText);
    if (!m) return null;
    return { fullMatch: m[0], attrsStr: m[1], index: m.index };
  }

  function parseXmlAttributes(attrsStr) {
    const map = new Map();
    const re = /([A-Za-z0-9_:-]+)\s*=\s*"([^"]*)"/g;
    let m;
    while ((m = re.exec(attrsStr || '')) !== null) {
      map.set(m[1], m[2]);
    }
    return map;
  }

  function mergeDocumentRootNamespaces(doc1Xml, secondaryDocXmls) {
    const root1 = extractRootTagAndAttrs(doc1Xml, 'w:document');
    if (!root1) return doc1Xml;
    const attrs1 = parseXmlAttributes(root1.attrsStr);
    const ignorableSet = new Set(
      String(attrs1.get('mc:Ignorable') || '')
        .split(/\s+/)
        .filter(Boolean)
    );

    for (const xml of secondaryDocXmls) {
      const rootK = extractRootTagAndAttrs(xml, 'w:document');
      if (!rootK) continue;
      const attrsK = parseXmlAttributes(rootK.attrsStr);
      for (const [k, v] of attrsK.entries()) {
        if (k.startsWith('xmlns:') && !attrs1.has(k)) {
          attrs1.set(k, v);
        } else if (k === 'mc:Ignorable') {
          String(v || '')
            .split(/\s+/)
            .filter(Boolean)
            .forEach((p) => ignorableSet.add(p));
        }
      }
    }

    if (ignorableSet.size > 0) {
      attrs1.set('mc:Ignorable', Array.from(ignorableSet).join(' '));
    }

    const rebuiltAttrs = Array.from(attrs1.entries())
      .map(([k, v]) => `${k}="${v}"`)
      .join(' ');
    const replacement = `<w:document ${rebuiltAttrs}>`;
    return doc1Xml.slice(0, root1.index) + replacement + doc1Xml.slice(root1.index + root1.fullMatch.length);
  }

  function extractBodyInnerAndSectPr(docXml) {
    const bodyMatch = /<w:body\b[^>]*>([\s\S]*?)<\/w:body>/i.exec(docXml);
    if (!bodyMatch) return { inner: '', sectPr: '' };
    const fullInner = bodyMatch[1];
    const sectPrIdx = fullInner.lastIndexOf('<w:sectPr');
    if (sectPrIdx === -1) return { inner: fullInner, sectPr: '' };
    const sectPrEnd = fullInner.indexOf('</w:sectPr>', sectPrIdx);
    if (sectPrEnd === -1) return { inner: fullInner, sectPr: '' };
    return {
      inner: fullInner.slice(0, sectPrIdx),
      sectPr: fullInner.slice(sectPrIdx, sectPrEnd + '</w:sectPr>'.length),
    };
  }

  function stripSecondaryHeaderFooterRefs(bodyInner) {
    return String(bodyInner || '')
      .replace(/<w:headerReference\b[^>]*\/>/gi, '')
      .replace(/<w:footerReference\b[^>]*\/>/gi, '');
  }

  function remapSecondaryXmlIds(xmlFragment, docIdx, relPrefix, idCounters) {
    let out = stripSecondaryHeaderFooterRefs(xmlFragment);

    // Remap r:embed / r:id / r:link -> m{k}_rId...
    out = out.replace(/(\b(?:r:embed|r:id|r:link)\s*=\s*")([^"]+)(")/g, (_, pre, val, post) => {
      return `${pre}${relPrefix}${val}${post}`;
    });

    // Re-index wp:docPr/@id globally unique
    out = out.replace(/(<wp:docPr\b[^>]*\bid\s*=\s*")(\d+)(")/g, (_, pre, _oldId, post) => {
      idCounters.docPr += 1;
      return `${pre}${idCounters.docPr}${post}`;
    });

    // Re-index w:bookmarkStart & w:bookmarkEnd w:id using a per-file map so pairs stay matched
    const bmMap = new Map();
    const mapBmId = (oldId) => {
      if (!bmMap.has(oldId)) {
        idCounters.bookmark += 1;
        bmMap.set(oldId, String(idCounters.bookmark));
      }
      return bmMap.get(oldId);
    };
    out = out.replace(/(<w:bookmark(?:Start|End)\b[^>]*\bw:id\s*=\s*")([^"]+)(")/g, (_, pre, oldId, post) => {
      return `${pre}${mapBmId(oldId)}${post}`;
    });

    // Offset w:numId w:val by docIdx * 1000
    const numOffset = docIdx * 1000;
    out = out.replace(/(<w:numId\b[^>]*\bw:val\s*=\s*")(\d+)(")/g, (_, pre, oldVal, post) => {
      const n = Number(oldVal);
      return `${pre}${n > 0 ? n + numOffset : 0}${post}`;
    });

    return out;
  }

  function checkDocxUnsupportedSecondaryFeatures(zip, docXml) {
    const fileNames = Object.keys(zip.files || {});
    if (fileNames.some((n) => /^word\/charts\//i.test(n))) {
      return 'word/charts';
    }
    if (fileNames.some((n) => /^word\/diagrams\//i.test(n))) {
      return 'word/diagrams';
    }
    if (/<w:altChunk\b/i.test(docXml)) {
      return 'w:altChunk';
    }
    if (/<w:(?:footnoteReference|endnoteReference)\b/i.test(docXml)) {
      return 'footnotes/endnotes';
    }
    return null;
  }

  function ensureContentTypesExtensions(contentTypesXml, extensionsSet) {
    let xml = String(contentTypesXml || '');
    for (const ext of extensionsSet) {
      const lower = String(ext || '').toLowerCase();
      const mime = MIME_BY_EXT[lower];
      if (!mime) continue;
      const existsRe = new RegExp(`Extension\\s*=\\s*"${lower}"`, 'i');
      if (!existsRe.test(xml)) {
        xml = xml.replace(/<\/Types>/i, `<Default Extension="${lower}" ContentType="${mime}"/></Types>`);
      }
    }
    return ensureXmlDecl(xml);
  }

  function mergeStylesXml(styles1Xml, stylesKXml) {
    if (!styles1Xml || !stylesKXml) return styles1Xml;
    const existingIds = new Set();
    const idRe = /<w:style\b[^>]*\bw:styleId\s*=\s*"([^"]+)"/gi;
    let m;
    while ((m = idRe.exec(styles1Xml)) !== null) {
      existingIds.add(m[1]);
    }
    const styleBlockRe = /<w:style\b[\s\S]*?<\/w:style>/gi;
    const toAppend = [];
    while ((m = styleBlockRe.exec(stylesKXml)) !== null) {
      const block = m[0];
      const sidMatch = /\bw:styleId\s*=\s*"([^"]+)"/i.exec(block);
      if (sidMatch && !existingIds.has(sidMatch[1])) {
        existingIds.add(sidMatch[1]);
        toAppend.push(block);
      }
    }
    if (!toAppend.length) return styles1Xml;
    return ensureXmlDecl(styles1Xml.replace(/<\/w:styles>/i, `${toAppend.join('')}</w:styles>`));
  }

  function mergeNumberingXml(num1Xml, numKXml, docIdx) {
    if (!numKXml) return num1Xml;
    const offset = docIdx * 1000;
    const abstractBlocks = [];
    const numBlocks = [];
    const absRe = /<w:abstractNum\b[\s\S]*?<\/w:abstractNum>/gi;
    let m;
    while ((m = absRe.exec(numKXml)) !== null) {
      abstractBlocks.push(
        m[0].replace(/(\bw:abstractNumId\s*=\s*")(\d+)(")/g, (_, pre, v, post) => `${pre}${Number(v) + offset}${post}`)
      );
    }
    const numRe = /<w:num\b[\s\S]*?<\/w:num>/gi;
    while ((m = numRe.exec(numKXml)) !== null) {
      let blk = m[0].replace(/(\bw:numId\s*=\s*")(\d+)(")/g, (_, pre, v, post) => `${pre}${Number(v) + offset}${post}`);
      blk = blk.replace(/(<w:abstractNumId\b[^>]*\bw:val\s*=\s*")(\d+)(")/g, (_, pre, v, post) => `${pre}${Number(v) + offset}${post}`);
      numBlocks.push(blk);
    }
    if (!num1Xml) {
      return ensureXmlDecl(
        `<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${abstractBlocks.join('')}${numBlocks.join('')}</w:numbering>`
      );
    }
    let merged = num1Xml;
    if (abstractBlocks.length) {
      const firstNumPos = merged.search(/<w:num\b/i);
      if (firstNumPos > -1) {
        merged = merged.slice(0, firstNumPos) + abstractBlocks.join('') + merged.slice(firstNumPos);
      } else {
        merged = merged.replace(/<\/w:numbering>/i, `${abstractBlocks.join('')}</w:numbering>`);
      }
    }
    if (numBlocks.length) {
      merged = merged.replace(/<\/w:numbering>/i, `${numBlocks.join('')}</w:numbering>`);
    }
    return ensureXmlDecl(merged);
  }

  async function mergeDocxOoxmlNative(docxBuffers, options = {}) {
    if (!Array.isArray(docxBuffers) || docxBuffers.length < 2) {
      throw new Error('Cần ít nhất 2 tệp .docx để gộp.');
    }
    const JSZip = await ensureJsZipLib(options.JSZip);
    const baseZip = await JSZip.loadAsync(docxBuffers[0]);
    const doc1File = baseZip.file('word/document.xml');
    if (!doc1File) throw new Error('Tệp .docx đầu tiên thiếu word/document.xml.');

    let doc1Xml = await doc1File.async('string');
    let rels1Xml = baseZip.file('word/_rels/document.xml.rels')
      ? await baseZip.file('word/_rels/document.xml.rels').async('string')
      : `${XML_DECL}\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;
    let styles1Xml = baseZip.file('word/styles.xml') ? await baseZip.file('word/styles.xml').async('string') : null;
    let num1Xml = baseZip.file('word/numbering.xml') ? await baseZip.file('word/numbering.xml').async('string') : null;
    let contentTypesXml = baseZip.file('[Content_Types].xml') ? await baseZip.file('[Content_Types].xml').async('string') : '';

    // Find max existing wp:docPr id and bookmark id in file 1
    const idCounters = { docPr: 100, bookmark: 100 };
    let m;
    const docPrRe = /<wp:docPr\b[^>]*\bid\s*=\s*"(\d+)"/g;
    while ((m = docPrRe.exec(doc1Xml)) !== null) {
      idCounters.docPr = Math.max(idCounters.docPr, Number(m[1]) || 0);
    }
    const bmRe = /<w:bookmark(?:Start|End)\b[^>]*\bw:id\s*=\s*"(\d+)"/g;
    while ((m = bmRe.exec(doc1Xml)) !== null) {
      idCounters.bookmark = Math.max(idCounters.bookmark, Number(m[1]) || 0);
    }

    const baseBody = extractBodyInnerAndSectPr(doc1Xml);
    const mergedBodyParts = [baseBody.inner];
    const secondaryDocXmls = [];
    const addedMediaExts = new Set();
    const addedRels = [];

    for (let k = 1; k < docxBuffers.length; k++) {
      const zipK = await JSZip.loadAsync(docxBuffers[k]);
      const docKFile = zipK.file('word/document.xml');
      if (!docKFile) continue;
      const docKXml = await docKFile.async('string');

      const unsupportedReason = checkDocxUnsupportedSecondaryFeatures(zipK, docKXml);
      if (unsupportedReason) {
        const err = new Error(`Tệp #${k + 1} chứa cấu trúc đặc biệt (${unsupportedReason}), chuyển sang chế độ gộp an toàn.`);
        err.code = 'FALLBACK_REQUIRED';
        err.reason = unsupportedReason;
        throw err;
      }

      secondaryDocXmls.push(docKXml);
      const relPrefix = `m${k + 1}_`;

      // Copy & remap relationships + media
      const relsKFile = zipK.file('word/_rels/document.xml.rels');
      if (relsKFile) {
        const relsKXml = await relsKFile.async('string');
        const relTagRe = /<Relationship\b([^>]*)\/>/gi;
        while ((m = relTagRe.exec(relsKXml)) !== null) {
          const attrs = parseXmlAttributes(m[1]);
          const id = attrs.get('Id');
          const type = attrs.get('Type') || '';
          const target = attrs.get('Target') || '';
          const targetMode = attrs.get('TargetMode') || '';
          if (!id || !target) continue;

          // Only merge media & external hyperlinks safely (skip styles/numbering/header/footer/settings/theme)
          const isImage = /\/image$/i.test(type) || /^media\//i.test(target);
          const isExternalLink = /\/hyperlink$/i.test(type) && targetMode.toLowerCase() === 'external';
          if (isImage) {
            const cleanTarget = target.replace(/^\/+/, '');
            const srcPath = cleanTarget.startsWith('word/') ? cleanTarget : `word/${cleanTarget}`;
            const mediaEntry = zipK.file(srcPath);
            if (mediaEntry) {
              const fileName = cleanTarget.split('/').pop();
              const newMediaName = `${relPrefix}${fileName}`;
              const newTarget = `media/${newMediaName}`;
              const mediaBytes = await mediaEntry.async('uint8array');
              baseZip.file(`word/${newTarget}`, mediaBytes);
              const ext = fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : '';
              if (ext) addedMediaExts.add(ext);
              addedRels.push(
                `<Relationship Id="${relPrefix}${id}" Type="${type}" Target="${newTarget}"/>`
              );
            }
          } else if (isExternalLink) {
            addedRels.push(
              `<Relationship Id="${relPrefix}${id}" Type="${type}" Target="${target}" TargetMode="External"/>`
            );
          }
        }
      }

      if (zipK.file('word/styles.xml')) {
        styles1Xml = mergeStylesXml(styles1Xml, await zipK.file('word/styles.xml').async('string'));
      }
      if (zipK.file('word/numbering.xml')) {
        num1Xml = mergeNumberingXml(num1Xml, await zipK.file('word/numbering.xml').async('string'), k);
      }

      const bodyK = extractBodyInnerAndSectPr(docKXml);
      const remappedK = remapSecondaryXmlIds(bodyK.inner, k, relPrefix, idCounters);
      if (options.insertPageBreak !== false) {
        mergedBodyParts.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
      }
      mergedBodyParts.push(remappedK);
    }

    // Reassemble document.xml with merged namespaces & declaration
    doc1Xml = mergeDocumentRootNamespaces(doc1Xml, secondaryDocXmls);
    const newBody = `<w:body>${mergedBodyParts.join('')}${baseBody.sectPr}</w:body>`;
    doc1Xml = doc1Xml.replace(/<w:body\b[^>]*>[\s\S]*?<\/w:body>/i, () => newBody);
    baseZip.file('word/document.xml', ensureXmlDecl(doc1Xml));

    if (addedRels.length) {
      rels1Xml = rels1Xml.replace(/<\/Relationships>/i, `${addedRels.join('')}</Relationships>`);
      baseZip.file('word/_rels/document.xml.rels', ensureXmlDecl(rels1Xml));
    }
    if (styles1Xml) {
      baseZip.file('word/styles.xml', ensureXmlDecl(styles1Xml));
    }
    if (num1Xml) {
      baseZip.file('word/numbering.xml', ensureXmlDecl(num1Xml));
      if (!/numbering\.xml/i.test(rels1Xml)) {
        rels1Xml = rels1Xml.replace(
          /<\/Relationships>/i,
          `<Relationship Id="rIdBiNum9999" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>`
        );
        baseZip.file('word/_rels/document.xml.rels', ensureXmlDecl(rels1Xml));
      }
    }
    if (contentTypesXml && addedMediaExts.size > 0) {
      baseZip.file('[Content_Types].xml', ensureContentTypesExtensions(contentTypesXml, addedMediaExts));
    }

    return baseZip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }

  function extractTopLevelBodyNodes(bodyInner) {
    // Parse direct children <w:p ...>...</w:p>, <w:tbl ...>...</w:tbl>, <w:sdt ...>...</w:sdt>
    const nodes = [];
    const src = String(bodyInner || '');
    let pos = 0;
    const len = src.length;
    while (pos < len) {
      const start = src.indexOf('<w:', pos);
      if (start === -1) break;
      const tagMatch = /^<w:([A-Za-z0-9_-]+)\b/.exec(src.slice(start));
      if (!tagMatch) {
        pos = start + 3;
        continue;
      }
      const tag = tagMatch[1];
      const openEnd = src.indexOf('>', start);
      if (openEnd === -1) break;
      if (src[openEnd - 1] === '/') {
        nodes.push(src.slice(start, openEnd + 1));
        pos = openEnd + 1;
        continue;
      }
      // Track nesting for same tag name
      let depth = 1;
      let scan = openEnd + 1;
      const openTokenRe = new RegExp(`<(\\/)?w:${tag}\\b([^>]*)>`, 'g');
      openTokenRe.lastIndex = scan;
      let tm;
      let closeEnd = -1;
      while ((tm = openTokenRe.exec(src)) !== null) {
        const isClosing = Boolean(tm[1]);
        const isSelfClosing = /\/\s*$/.test(tm[2] || '');
        if (isClosing) {
          depth -= 1;
        } else if (!isSelfClosing) {
          depth += 1;
        }
        if (depth === 0) {
          closeEnd = openTokenRe.lastIndex;
          break;
        }
      }
      if (closeEnd === -1) {
        nodes.push(src.slice(start));
        break;
      }
      nodes.push(src.slice(start, closeEnd));
      pos = closeEnd;
    }
    return nodes;
  }

  async function splitDocxOoxmlNative(docxBuffer, splitMode = 'pagebreak', param = 5, options = {}) {
    const JSZip = await ensureJsZipLib(options.JSZip);
    const srcZip = await JSZip.loadAsync(docxBuffer);
    const docFile = srcZip.file('word/document.xml');
    if (!docFile) throw new Error('Tệp .docx thiếu word/document.xml.');
    const docXml = await docFile.async('string');
    const { inner, sectPr } = extractBodyInnerAndSectPr(docXml);
    const nodes = extractTopLevelBodyNodes(inner);
    if (!nodes.length) return [new Uint8Array(docxBuffer)];

    const chunks = [];
    if (splitMode === 'pagebreak') {
      let cur = [];
      for (const n of nodes) {
        const hasBreak = /<w:br\b[^>]*w:type\s*=\s*"page"/i.test(n) || /<w:lastRenderedPageBreak\b/i.test(n);
        if (hasBreak && cur.length) {
          // Strip standalone page break paragraph if it has no text
          const cleanedNode = n.replace(/<w:br\b[^>]*w:type\s*=\s*"page"[^>]*\/>/gi, '');
          chunks.push(cur);
          cur = /<w:t\b/i.test(cleanedNode) || /<w:drawing\b/i.test(cleanedNode) ? [cleanedNode] : [];
        } else {
          cur.push(n);
        }
      }
      if (cur.length) chunks.push(cur);
    } else if (splitMode === 'heading') {
      let cur = [];
      for (const n of nodes) {
        const isHeading = /<w:pStyle\b[^>]*w:val\s*=\s*"(?:Heading[12]|Title|TieuDe)/i.test(n);
        if (isHeading && cur.length) {
          chunks.push(cur);
          cur = [n];
        } else {
          cur.push(n);
        }
      }
      if (cur.length) chunks.push(cur);
    } else {
      const step = Math.max(1, Number(param) || 5);
      for (let i = 0; i < nodes.length; i += step) {
        chunks.push(nodes.slice(i, i + step));
      }
    }

    if (chunks.length <= 1) return [new Uint8Array(docxBuffer)];

    const relsXml = srcZip.file('word/_rels/document.xml.rels')
      ? await srcZip.file('word/_rels/document.xml.rels').async('string')
      : '';
    const relIdToTarget = new Map();
    const relRe = /<Relationship\b([^>]*)\/>/gi;
    let rm;
    while ((rm = relRe.exec(relsXml)) !== null) {
      const attrs = parseXmlAttributes(rm[1]);
      if (attrs.get('Id') && attrs.get('Target')) {
        relIdToTarget.set(attrs.get('Id'), attrs.get('Target'));
      }
    }

    const outBuffers = [];
    for (const chunkNodes of chunks) {
      const cloneZip = await JSZip.loadAsync(docxBuffer);
      const chunkBodyXml = chunkNodes.join('');
      const newDocXml = docXml.replace(/<w:body\b[^>]*>[\s\S]*?<\/w:body>/i, () => `<w:body>${chunkBodyXml}${sectPr}</w:body>`);
      cloneZip.file('word/document.xml', ensureXmlDecl(newDocXml));

      // Prune unreferenced word/media/* entries to keep split DOCX lean
      const referencedMedia = new Set();
      const refRe = /\b(?:r:embed|r:id|r:link)\s*=\s*"([^"]+)"/g;
      let rf;
      while ((rf = refRe.exec(chunkBodyXml)) !== null) {
        const tgt = relIdToTarget.get(rf[1]);
        if (tgt && /^media\//i.test(tgt)) referencedMedia.add(`word/${tgt}`);
      }
      for (const fname of Object.keys(cloneZip.files)) {
        if (/^word\/media\//i.test(fname) && !referencedMedia.has(fname)) {
          cloneZip.remove(fname);
        }
      }

      outBuffers.push(await cloneZip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }));
    }
    return outBuffers;
  }

  /* ========================================================================= */
  /* 2. SPREADSHEET (XLSX / XLS / CSV) MERGE & SPLIT                           */
  /* ========================================================================= */
  async function mergeSpreadsheetBuffers(items, options = {}) {
    const XLSX = await ensureXlsxLib(options.XLSX);
    const outWb = XLSX.utils.book_new();
    const usedNames = new Set();

    if (options.concatRows) {
      const mergedRows = [];
      let headerSaved = false;
      for (const item of items) {
        const wb = XLSX.read(item.bytes, { type: 'array' });
        for (const sName of wb.SheetNames) {
          const rows = XLSX.utils.sheet_to_json(wb.Sheets[sName], { header: 1 });
          if (!rows.length) continue;
          if (!headerSaved) {
            mergedRows.push(...rows);
            headerSaved = true;
          } else {
            mergedRows.push(...rows.slice(1));
          }
        }
      }
      const ws = XLSX.utils.aoa_to_sheet(mergedRows.length ? mergedRows : [['']]);
      XLSX.utils.book_append_sheet(outWb, ws, sanitizeSheetName('TongHop', usedNames));
    } else {
      for (const item of items) {
        const wb = XLSX.read(item.bytes, { type: 'array' });
        const filePrefix = stripExt(item.name);
        for (const sName of wb.SheetNames) {
          const desired = wb.SheetNames.length === 1 ? `${filePrefix}` : `${filePrefix}_${sName}`;
          const safeName = sanitizeSheetName(desired, usedNames);
          XLSX.utils.book_append_sheet(outWb, wb.Sheets[sName], safeName);
        }
      }
    }
    return new Uint8Array(XLSX.write(outWb, { type: 'array', bookType: 'xlsx' }));
  }

  async function splitSpreadsheetBuffer(bytes, fileName, splitMode = 'per_sheet', rowsPerFile = 100, options = {}) {
    const XLSX = await ensureXlsxLib(options.XLSX);
    const wb = XLSX.read(bytes, { type: 'array' });
    const base = stripExt(fileName);
    const results = [];

    if (splitMode === 'per_sheet' && wb.SheetNames.length >= 1) {
      for (const sName of wb.SheetNames) {
        const subWb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(subWb, wb.Sheets[sName], sanitizeSheetName(sName));
        const outBytes = new Uint8Array(XLSX.write(subWb, { type: 'array', bookType: 'xlsx' }));
        results.push({ name: `${base}_${sanitizeSheetName(sName)}.xlsx`, bytes: outBytes, mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      }
      return results;
    }

    const step = Math.max(1, Number(rowsPerFile) || 100);
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
    if (!rows.length) return results;
    const header = rows[0];
    const dataRows = rows.slice(1);
    const totalChunks = Math.max(1, Math.ceil(dataRows.length / step));
    for (let i = 0; i < totalChunks; i++) {
      const partRows = [header, ...dataRows.slice(i * step, (i + 1) * step)];
      const subWb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(subWb, XLSX.utils.aoa_to_sheet(partRows), sanitizeSheetName(`Phan_${i + 1}`));
      const outBytes = new Uint8Array(XLSX.write(subWb, { type: 'array', bookType: 'xlsx' }));
      results.push({ name: `${base}_phan_${i + 1}.xlsx`, bytes: outBytes, mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    }
    return results;
  }

  /* ========================================================================= */
  /* 3. EPUB MERGE & SPLIT (MIMETYPE ENTRY #0, STORE LEVEL 0)                  */
  /* ========================================================================= */
  async function extractEpubChapters(zip) {
    const containerXml = zip.file('META-INF/container.xml') ? await zip.file('META-INF/container.xml').async('string') : '';
    const opfMatch = /full-path\s*=\s*"([^"]+)"/i.exec(containerXml);
    const opfPath = opfMatch ? opfMatch[1] : Object.keys(zip.files).find((f) => /\.opf$/i.test(f)) || '';
    const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
    const opfXml = opfPath && zip.file(opfPath) ? await zip.file(opfPath).async('string') : '';

    const manifest = new Map();
    const itemRe = /<item\b([^>]*)\/?>/gi;
    let m;
    while ((m = itemRe.exec(opfXml)) !== null) {
      const attrs = parseXmlAttributes(m[1]);
      if (attrs.get('id') && attrs.get('href')) {
        manifest.set(attrs.get('id'), {
          href: attrs.get('href'),
          mediaType: attrs.get('media-type') || 'application/xhtml+xml',
        });
      }
    }

    const chapters = [];
    const spineRe = /<itemref\b([^>]*)\/?>/gi;
    while ((m = spineRe.exec(opfXml)) !== null) {
      const attrs = parseXmlAttributes(m[1]);
      const idref = attrs.get('idref');
      const info = manifest.get(idref);
      if (!info) continue;
      const fullPath = `${opfDir}${info.href}`.replace(/\/+/g, '/');
      const entry = zip.file(fullPath) || zip.file(decodeURIComponent(fullPath));
      if (!entry) continue;
      const xhtml = await entry.async('string');
      const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(xhtml) || /<h[12][^>]*>([\s\S]*?)<\/h[12]>/i.exec(xhtml);
      const title = titleMatch ? titleMatch[1].replace(/<[^>]+>/g, '').trim() : `Chương ${chapters.length + 1}`;
      chapters.push({ title, xhtml, href: info.href });
    }
    return chapters;
  }

  async function buildValidEpubBytes(bookTitle, chapters, options = {}) {
    const JSZip = await ensureJsZipLib(options.JSZip);
    const zip = new JSZip();
    // STRICT EPUB SPEC: entry #0 MUST be 'mimetype' with STORE (compressionMethod === 0)
    zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
    zip.file(
      'META-INF/container.xml',
      `${XML_DECL}\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
      { compression: 'DEFLATE' }
    );

    const manifestItems = [
      '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    ];
    const spineItems = [];
    const navLis = [];

    chapters.forEach((ch, idx) => {
      const id = `ch_${idx + 1}`;
      const href = `b${ch.bookIdx || 1}/ch_${idx + 1}.xhtml`;
      manifestItems.push(`<item id="${id}" href="${href}" media-type="application/xhtml+xml"/>`);
      spineItems.push(`<itemref idref="${id}"/>`);
      navLis.push(`<li><a href="${href}">${escHtml(ch.title || `Chương ${idx + 1}`)}</a></li>`);
      zip.file(`OEBPS/${href}`, ch.xhtml, { compression: 'DEFLATE' });
    });

    const navXhtml = `${XML_DECL}\n<!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><meta charset="utf-8"/><title>${escHtml(bookTitle)}</title></head><body><nav epub:type="toc"><h1>${escHtml(bookTitle)}</h1><ol>${navLis.join('')}</ol></nav></body></html>`;
    zip.file('OEBPS/nav.xhtml', navXhtml, { compression: 'DEFLATE' });

    const opfXml = `${XML_DECL}\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:bi-novel-${Date.now()}</dc:identifier><dc:title>${escHtml(bookTitle)}</dc:title><dc:language>vi</dc:language></metadata><manifest>${manifestItems.join('')}</manifest><spine>${spineItems.join('')}</spine></package>`;
    zip.file('OEBPS/content.opf', opfXml, { compression: 'DEFLATE' });

    return zip.generateAsync({ type: 'uint8array' });
  }

  async function mergeEpubBuffers(buffers, bookTitle = 'Ebook_Gop', options = {}) {
    const JSZip = await ensureJsZipLib(options.JSZip);
    const allChapters = [];
    for (let i = 0; i < buffers.length; i++) {
      const z = await JSZip.loadAsync(buffers[i]);
      const chs = await extractEpubChapters(z);
      chs.forEach((c) => allChapters.push({ ...c, bookIdx: i + 1 }));
    }
    return buildValidEpubBytes(bookTitle, allChapters, { JSZip });
  }

  async function splitEpubBuffer(buffer, fileName, splitMode = 'per_chapter', groupN = 1, options = {}) {
    const JSZip = await ensureJsZipLib(options.JSZip);
    const z = await JSZip.loadAsync(buffer);
    const chs = await extractEpubChapters(z);
    const base = stripExt(fileName);
    const step = splitMode === 'every_n_chapters' ? Math.max(1, Number(groupN) || 2) : 1;
    const outputs = [];
    for (let i = 0; i < chs.length; i += step) {
      const slice = chs.slice(i, i + step);
      const partIdx = Math.floor(i / step) + 1;
      const bytes = await buildValidEpubBytes(`${base} - Phần ${partIdx}`, slice, { JSZip });
      outputs.push({ name: `${base}_phan_${partIdx}.epub`, bytes, mime: 'application/epub+zip' });
    }
    return outputs;
  }

  /* ========================================================================= */
  /* 4. TXT / MD / HTML / JSON MERGE & SPLIT                                   */
  /* ========================================================================= */
  function mergeTextOrJsonItems(items, fmt) {
    if (fmt === 'json') {
      const parsed = items.map((it) => JSON.parse(it.text));
      if (parsed.every((p) => Array.isArray(p))) {
        return JSON.stringify(parsed.flat(), null, 2);
      }
      if (parsed.every((p) => p && typeof p === 'object' && !Array.isArray(p))) {
        return JSON.stringify(Object.assign({}, ...parsed), null, 2);
      }
      return JSON.stringify(parsed, null, 2);
    }
    if (fmt === 'html') {
      const bodies = items.map((it) => {
        const m = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(it.text);
        return m ? m[1] : it.text;
      });
      return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"/><title>Tài liệu gộp</title></head><body>${bodies.join('\n<hr/>\n')}</body></html>`;
    }
    return items.map((it) => it.text.trimEnd()).join('\n\n---\n\n');
  }

  function splitTextOrJsonContent(text, fileName, fmt, splitMode, param) {
    const base = stripExt(fileName);
    const outputs = [];
    const enc = new TextEncoder();

    if (fmt === 'json') {
      const data = JSON.parse(text);
      if (splitMode === 'by_keys' && data && typeof data === 'object' && !Array.isArray(data)) {
        for (const [k, v] of Object.entries(data)) {
          outputs.push({
            name: `${base}_${k.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`,
            bytes: enc.encode(JSON.stringify({ [k]: v }, null, 2)),
            mime: 'application/json',
          });
        }
        return outputs;
      }
      const arr = Array.isArray(data) ? data : Object.entries(data).map(([k, v]) => ({ [k]: v }));
      const step = Math.max(1, Number(param) || 50);
      for (let i = 0; i < arr.length; i += step) {
        const idx = Math.floor(i / step) + 1;
        outputs.push({
          name: `${base}_phan_${idx}.json`,
          bytes: enc.encode(JSON.stringify(arr.slice(i, i + step), null, 2)),
          mime: 'application/json',
        });
      }
      return outputs;
    }

    let chunks = [];
    if (splitMode === 'heading') {
      if (fmt === 'html') {
        chunks = text.split(/(?=<h[12]\b)/i).map((s) => s.trim()).filter(Boolean);
      } else {
        chunks = text.split(/\n(?=#{1,3}\s+)/).map((s) => s.trim()).filter(Boolean);
      }
    } else if (splitMode === 'blank_para') {
      chunks = text.split(/\r?\n\s*\r?\n+/).map((s) => s.trim()).filter(Boolean);
    } else {
      const lines = text.split(/\r?\n/);
      const step = Math.max(1, Number(param) || 100);
      for (let i = 0; i < lines.length; i += step) {
        chunks.push(lines.slice(i, i + step).join('\n'));
      }
    }
    const ext = fmt === 'md' ? 'md' : fmt === 'html' ? 'html' : 'txt';
    const mime = fmt === 'html' ? 'text/html' : 'text/plain;charset=utf-8';
    chunks.forEach((c, idx) => {
      outputs.push({ name: `${base}_phan_${idx + 1}.${ext}`, bytes: enc.encode(c), mime });
    });
    return outputs;
  }

  /* ========================================================================= */
  /* 5. PPTX, PDF, IMAGES, CBZ & MIXED-FORMAT SEQUENTIAL PIPELINES             */
  /* ========================================================================= */
  async function extractPptxSlidesText(pptxBytes, JSZip) {
    const z = await JSZip.loadAsync(pptxBytes);
    const slideFiles = Object.keys(z.files)
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => Number(a.match(/(\d+)/)[1]) - Number(b.match(/(\d+)/)[1]));
    const slides = [];
    for (const sf of slideFiles) {
      const xml = await z.file(sf).async('string');
      const texts = [];
      const re = /<a:t[^>]*>([\s\S]*?)<\/a:t>/gi;
      let m;
      while ((m = re.exec(xml)) !== null) {
        const t = m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
        if (t) texts.push(t);
      }
      slides.push(texts);
    }
    return slides;
  }

  async function buildPptxFromSlidesText(slidesList, options = {}) {
    const PptxGenJS = await ensurePptxGenLib(options.PptxGenJS);
    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_16x9';
    for (const texts of slidesList) {
      const slide = pptx.addSlide();
      const title = texts[0] || '';
      const body = texts.slice(1).join('\n');
      if (title) {
        slide.addText(title, { x: 0.6, y: 0.5, w: 8.8, h: 1.0, fontSize: 22, bold: true, color: '1F2937' });
      }
      if (body) {
        slide.addText(body, { x: 0.6, y: 1.6, w: 8.8, h: 3.6, fontSize: 14, color: '374151', valign: 'top' });
      }
    }
    const blob = await pptx.write({ outputType: 'blob' });
    return new Uint8Array(await blob.arrayBuffer());
  }

  async function mergeMixedFilesToPdfSequential(files, onProgress) {
    const PDFLib = await ensurePdfLib();
    const outDoc = await PDFLib.PDFDocument.create();
    const converter = NS.universalSmartConverter;

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (typeof onProgress === 'function') onProgress(i + 1, files.length, f.name);
      let pdfBytes = null;
      const fmt = detectFormat(f);
      if (fmt === 'pdf') {
        pdfBytes = new Uint8Array(await f.arrayBuffer());
      } else if (converter?.convertSingleFileToPdfBytes) {
        pdfBytes = await converter.convertSingleFileToPdfBytes(f);
      } else {
        throw new Error(`Chưa hỗ trợ chuyển đổi định dạng ${fmt.toUpperCase()} sang PDF.`);
      }
      const srcDoc = await PDFLib.PDFDocument.load(pdfBytes, { ignoreEncryption: true });
      const indices = srcDoc.getPageIndices();
      // Copy in batches of 20 pages to stay under 1/12 RAM cap
      for (let p = 0; p < indices.length; p += 20) {
        const batch = indices.slice(p, p + 20);
        const copied = await outDoc.copyPages(srcDoc, batch);
        copied.forEach((pg) => outDoc.addPage(pg));
      }
      pdfBytes = null;
    }
    return new Uint8Array(await outDoc.save());
  }

  async function splitPdfBytes(pdfBytes, fileName, splitMode, param) {
    const PDFLib = await ensurePdfLib();
    const srcDoc = await PDFLib.PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    const total = srcDoc.getPageCount();
    const base = stripExt(fileName);
    let groups = [];
    if (splitMode === 'ranges') {
      groups = parseRangeString(param, total);
    } else if (splitMode === 'every_n') {
      const step = Math.max(1, Number(param) || 2);
      for (let i = 0; i < total; i += step) {
        const g = [];
        for (let j = i; j < Math.min(total, i + step); j++) g.push(j);
        groups.push(g);
      }
    } else {
      for (let i = 0; i < total; i++) groups.push([i]);
    }

    const outputs = [];
    for (let idx = 0; idx < groups.length; idx++) {
      const partDoc = await PDFLib.PDFDocument.create();
      const copied = await partDoc.copyPages(srcDoc, groups[idx]);
      copied.forEach((pg) => partDoc.addPage(pg));
      outputs.push({
        name: `${base}_phan_${idx + 1}.pdf`,
        bytes: new Uint8Array(await partDoc.save()),
        mime: 'application/pdf',
      });
    }
    return outputs;
  }

  async function splitCbzBuffer(cbzBytes, fileName, splitMode, param, options = {}) {
    const JSZip = await ensureJsZipLib(options.JSZip);
    const z = await JSZip.loadAsync(cbzBytes);
    const imgNames = Object.keys(z.files)
      .filter((k) => !z.files[k].dir && /\.(jpe?g|png|webp|bmp|gif)$/i.test(k))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const base = stripExt(fileName);
    const total = imgNames.length;
    if (!total) return [];

    let groups = [];
    if (splitMode === 'ranges') {
      groups = parseRangeString(param, total);
    } else {
      const step = Math.max(1, Number(param) || 10);
      for (let i = 0; i < total; i += step) {
        const g = [];
        for (let j = i; j < Math.min(total, i + step); j++) g.push(j);
        groups.push(g);
      }
    }
    const outputs = [];
    for (let idx = 0; idx < groups.length; idx++) {
      const partZip = new JSZip();
      for (const imgIdx of groups[idx]) {
        const nm = imgNames[imgIdx];
        partZip.file(nm, await z.file(nm).async('uint8array'));
      }
      outputs.push({
        name: `${base}_tap_${idx + 1}.cbz`,
        bytes: await partZip.generateAsync({ type: 'uint8array', compression: 'STORE' }),
        mime: 'application/vnd.comicbook+zip',
      });
    }
    return outputs;
  }

  function triggerDownloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 800);
  }

  /* ========================================================================= */
  /* 6. GIAO DIỆN MODAL GỘP / TÁCH ĐA ĐỊNH DẠNG THÔNG MINH (CLEAN UI v243)     */
  /* ========================================================================= */
  class SmartMultiFormatMergeSplitModal {
    constructor() {
      this.mode = 'merge'; // 'merge' | 'split'
      this.files = [];
      this.outputs = [];
      this.statusMsg = '';
      this.isRunning = false;
      this.mergeTarget = 'auto'; // 'auto' | 'pdf' | 'cbz' | 'xlsx_rows'
      this.splitMode = '';
      this.splitParam = '2';
      this.onBack = null;
    }

    openModal(options = {}) {
      this.mode = options.mode === 'split' ? 'split' : 'merge';
      this.onBack = typeof options.onBack === 'function' ? options.onBack : null;
      this.files = [];
      this.outputs = [];
      this.statusMsg = '';
      this.isRunning = false;
      this.mergeTarget = 'auto';
      this.splitMode = '';
      this.splitParam = '2';

      let modal = document.getElementById('modal-smart-multiformat-merge-split');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-smart-multiformat-merge-split';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('data-at-id', 'modal-smart-multiformat-merge-split');
        modal.className = 'fixed inset-0 z-[2147483585] bg-black/85 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto';
        document.body.appendChild(modal);
      }
      modal.classList.remove('hidden');
      this.render(modal);
    }

    closeModal() {
      const modal = document.getElementById('modal-smart-multiformat-merge-split');
      if (modal) modal.classList.add('hidden');
      this.files = [];
      this.outputs = [];
    }

    addFiles(fileList) {
      const arr = Array.from(fileList || []);
      if (this.mode === 'split' && arr.length) {
        const f = arr[0];
        const fmt = detectFormat(f);
        this.files = [{ id: `mf_${Date.now()}`, file: f, fmt }];
        const modes = SPLIT_MODES_BY_FORMAT[fmt] || SPLIT_MODES_BY_FORMAT.pdf;
        this.splitMode = modes[0]?.id || 'per_page';
        this.splitParam = this.splitMode === 'ranges' ? '1-2, 3-4' : this.splitMode === 'every_n_rows' ? '100' : '2';
      } else {
        for (const f of arr) {
          this.files.push({
            id: `mf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            file: f,
            fmt: detectFormat(f),
          });
        }
      }
      this.outputs = [];
      this.statusMsg = '';
      const modal = document.getElementById('modal-smart-multiformat-merge-split');
      if (modal) this.render(modal);
    }

    getDetectedMergeStrategy() {
      if (!this.files.length) return { kind: 'none', label: '' };
      const fmts = Array.from(new Set(this.files.map((x) => x.fmt)));
      const allImages = fmts.every((f) => ['jpg', 'png', 'webp', 'bmp'].includes(f));
      const allSpread = fmts.every((f) => ['xlsx', 'xls', 'csv'].includes(f));
      const allText = fmts.every((f) => ['txt', 'md'].includes(f));
      if (fmts.length === 1) {
        const f = fmts[0];
        if (f === 'docx') return { kind: 'docx', label: 'Gộp gốc .DOCX (Giữ định dạng Word)' };
        if (f === 'pdf') return { kind: 'pdf', label: 'Gộp gốc .PDF' };
        if (f === 'epub') return { kind: 'epub', label: 'Gộp gốc .EPUB (Chuẩn sách điện tử)' };
        if (f === 'pptx') return { kind: 'pptx', label: 'Gộp gốc .PPTX' };
        if (f === 'html') return { kind: 'html', label: 'Gộp gốc .HTML' };
        if (f === 'json') return { kind: 'json', label: 'Gộp gốc .JSON' };
      }
      if (allSpread) return { kind: 'xlsx', label: 'Gộp bảng tính .XLSX' };
      if (allImages) return { kind: 'images', label: 'Gộp ảnh thành PDF hoặc CBZ' };
      if (allText) return { kind: 'text', label: `Gộp văn bản .${fmts[0].toUpperCase()}` };
      return { kind: 'mixed_pdf', label: `Trộn ${fmts.map((x) => x.toUpperCase()).join(' + ')} → Gộp chung sang .PDF` };
    }

    async execute() {
      if (!this.files.length || this.isRunning) return;
      const modal = document.getElementById('modal-smart-multiformat-merge-split');
      this.isRunning = true;
      this.outputs = [];
      this.statusMsg = this.mode === 'merge' ? 'Đang xử lý gộp tệp...' : 'Đang xử lý tách tệp...';
      if (modal) this.render(modal);

      try {
        if (this.mode === 'merge') {
          if (this.files.length < 2) throw new Error('Vui lòng chọn ít nhất 2 tệp để gộp.');
          const strat = this.getDetectedMergeStrategy();
          const forcePdf = this.mergeTarget === 'pdf';

          if (!forcePdf && strat.kind === 'docx') {
            try {
              const bufs = [];
              for (const item of this.files) bufs.push(new Uint8Array(await item.file.arrayBuffer()));
              const merged = await mergeDocxOoxmlNative(bufs);
              this.outputs = [{ name: `Gop_Word_${Date.now()}.docx`, blob: new Blob([merged], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }) }];
              this.statusMsg = 'Đã gộp sạch tệp .DOCX (giữ nguyên định dạng gốc).';
            } catch (eFallback) {
              if (eFallback?.code === 'FALLBACK_REQUIRED') {
                this.statusMsg = `${eFallback.message} Đang gộp an toàn sang PDF...`;
                if (modal) this.render(modal);
                const pdfBytes = await mergeMixedFilesToPdfSequential(this.files.map((x) => x.file));
                this.outputs = [{ name: `Gop_AnToan_${Date.now()}.pdf`, blob: new Blob([pdfBytes], { type: 'application/pdf' }) }];
                this.statusMsg = 'Đã chuyển sang chế độ gộp PDF an toàn do tệp có biểu đồ/chú thích phức tạp.';
              } else {
                throw eFallback;
              }
            }
          } else if (!forcePdf && strat.kind === 'xlsx') {
            const items = [];
            for (const x of this.files) items.push({ name: x.file.name, bytes: new Uint8Array(await x.file.arrayBuffer()) });
            const merged = await mergeSpreadsheetBuffers(items, { concatRows: this.mergeTarget === 'xlsx_rows' });
            this.outputs = [{ name: `Gop_BangTinh_${Date.now()}.xlsx`, blob: new Blob([merged], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) }];
            this.statusMsg = 'Đã gộp bảng tính .XLSX thành công.';
          } else if (!forcePdf && strat.kind === 'epub') {
            const bufs = [];
            for (const x of this.files) bufs.push(new Uint8Array(await x.file.arrayBuffer()));
            const merged = await mergeEpubBuffers(bufs, stripExt(this.files[0].file.name));
            this.outputs = [{ name: `Gop_Ebook_${Date.now()}.epub`, blob: new Blob([merged], { type: 'application/epub+zip' }) }];
            this.statusMsg = 'Đã gộp sách điện tử .EPUB chuẩn (mimetype STORE).';
          } else if (!forcePdf && strat.kind === 'pptx') {
            const JSZip = await ensureJsZipLib();
            const allSlides = [];
            for (const x of this.files) {
              const s = await extractPptxSlidesText(new Uint8Array(await x.file.arrayBuffer()), JSZip);
              allSlides.push(...s);
            }
            const merged = await buildPptxFromSlidesText(allSlides);
            this.outputs = [{ name: `Gop_Slide_${Date.now()}.pptx`, blob: new Blob([merged], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }) }];
            this.statusMsg = `Đã gộp ${allSlides.length} trang chiếu .PPTX.`;
          } else if (!forcePdf && strat.kind === 'images' && this.mergeTarget === 'cbz') {
            const JSZip = await ensureJsZipLib();
            const z = new JSZip();
            for (let i = 0; i < this.files.length; i++) {
              const f = this.files[i].file;
              const ext = f.name.includes('.') ? f.name.split('.').pop() : 'jpg';
              z.file(`${String(i + 1).padStart(4, '0')}.${ext}`, new Uint8Array(await f.arrayBuffer()), { compression: 'STORE' });
            }
            const cbzBytes = await z.generateAsync({ type: 'uint8array' });
            this.outputs = [{ name: `Gop_Anh_${Date.now()}.cbz`, blob: new Blob([cbzBytes], { type: 'application/vnd.comicbook+zip' }) }];
            this.statusMsg = 'Đã đóng gói bộ ảnh thành .CBZ.';
          } else if (!forcePdf && (strat.kind === 'text' || strat.kind === 'html' || strat.kind === 'json')) {
            const items = [];
            for (const x of this.files) items.push({ name: x.file.name, text: await x.file.text() });
            const fmt = strat.kind === 'text' ? this.files[0].fmt : strat.kind;
            const mergedStr = mergeTextOrJsonItems(items, fmt);
            const mime = fmt === 'json' ? 'application/json' : fmt === 'html' ? 'text/html' : 'text/plain;charset=utf-8';
            this.outputs = [{ name: `Gop_TaiLieu_${Date.now()}.${fmt}`, blob: new Blob([mergedStr], { type: mime }) }];
            this.statusMsg = `Đã gộp xong định dạng .${fmt.toUpperCase()}.`;
          } else {
            const pdfBytes = await mergeMixedFilesToPdfSequential(
              this.files.map((x) => x.file),
              (idx, total, nm) => {
                this.statusMsg = `Đang hợp nhất (${idx}/${total}): ${nm}...`;
                if (modal) this.render(modal);
              }
            );
            this.outputs = [{ name: `Gop_DaDinhDang_${Date.now()}.pdf`, blob: new Blob([pdfBytes], { type: 'application/pdf' }) }];
            this.statusMsg = `Đã gộp ${this.files.length} tệp thành 1 tệp PDF duy nhất.`;
          }
        } else {
          // SPLIT MODE
          const item = this.files[0];
          const f = item.file;
          const fmt = item.fmt;
          let parts = [];

          if (fmt === 'pdf') {
            parts = await splitPdfBytes(new Uint8Array(await f.arrayBuffer()), f.name, this.splitMode, this.splitParam);
          } else if (fmt === 'docx') {
            const bufs = await splitDocxOoxmlNative(new Uint8Array(await f.arrayBuffer()), this.splitMode, this.splitParam);
            const base = stripExt(f.name);
            parts = bufs.map((b, i) => ({
              name: `${base}_phan_${i + 1}.docx`,
              bytes: b,
              mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            }));
          } else if (['xlsx', 'xls', 'csv'].includes(fmt)) {
            parts = await splitSpreadsheetBuffer(new Uint8Array(await f.arrayBuffer()), f.name, this.splitMode, this.splitParam);
          } else if (fmt === 'epub') {
            parts = await splitEpubBuffer(new Uint8Array(await f.arrayBuffer()), f.name, this.splitMode, this.splitParam);
          } else if (fmt === 'pptx') {
            const JSZip = await ensureJsZipLib();
            const slides = await extractPptxSlidesText(new Uint8Array(await f.arrayBuffer()), JSZip);
            const groups = this.splitMode === 'ranges'
              ? parseRangeString(this.splitParam, slides.length)
              : slides.map((_, idx) => [idx]);
            const base = stripExt(f.name);
            for (let gIdx = 0; gIdx < groups.length; gIdx++) {
              const subset = groups[gIdx].map((i) => slides[i]).filter(Boolean);
              const bytes = await buildPptxFromSlidesText(subset);
              parts.push({
                name: `${base}_slide_${gIdx + 1}.pptx`,
                bytes,
                mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
              });
            }
          } else if (fmt === 'cbz') {
            parts = await splitCbzBuffer(new Uint8Array(await f.arrayBuffer()), f.name, this.splitMode, this.splitParam);
          } else if (['txt', 'md', 'html', 'json'].includes(fmt)) {
            parts = splitTextOrJsonContent(await f.text(), f.name, fmt, this.splitMode, this.splitParam);
          } else {
            // Unsupported native split -> convert to PDF first then split pages
            const pdfBytes = await NS.universalSmartConverter.convertSingleFileToPdfBytes(f);
            parts = await splitPdfBytes(pdfBytes, f.name, 'per_page', '1');
          }

          this.outputs = parts.map((p) => ({ name: p.name, blob: new Blob([p.bytes], { type: p.mime }) }));
          this.statusMsg = `Đã tách thành ${this.outputs.length} tệp sẵn sàng tải về.`;
        }
      } catch (err) {
        this.statusMsg = `Lỗi: ${err?.message || 'Không thể xử lý tệp.'}`;
      } finally {
        this.isRunning = false;
        if (modal) this.render(modal);
      }
    }

    async downloadAllZip() {
      if (!this.outputs.length) return;
      const JSZip = await ensureJsZipLib();
      const zip = new JSZip();
      for (const out of this.outputs) {
        zip.file(out.name, await out.blob.arrayBuffer());
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      triggerDownloadBlob(blob, `DangLovePDF_${this.mode === 'merge' ? 'Gop' : 'Tach'}_${Date.now()}.zip`);
    }

    render(modal) {
      const tr = (s) => (NS.i18n?.translateText ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      const isMerge = this.mode === 'merge';
      const mergeStrategy = isMerge ? this.getDetectedMergeStrategy() : null;
      const splitFmt = !isMerge && this.files[0] ? this.files[0].fmt : '';
      const splitModes = splitFmt ? (SPLIT_MODES_BY_FORMAT[splitFmt] || SPLIT_MODES_BY_FORMAT.pdf) : [];
      const needsParamInput = !isMerge && ['ranges', 'every_n', 'every_n_rows', 'every_n_chapters', 'every_n_lines', 'every_n_items', 'every_n_pages'].includes(this.splitMode);

      modal.innerHTML = `
        <div class="bns-compact-modal my-auto w-full max-w-3xl rounded-2xl border border-emerald-500/45 bg-zinc-950 text-zinc-100 shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
          <div class="px-4 py-3 border-b border-zinc-800 bg-zinc-900/95 bns-modal-header-bar shrink-0">
            <div aria-hidden="true"></div>
            <h2 class="text-sm sm:text-base font-bold text-emerald-300 text-center">${escHtml(tr('Gộp & Tách Đa Định Dạng Thông Minh'))}</h2>
            <div class="flex items-center justify-end">
              <button type="button" id="btn-smf-close" data-at-expect="closes:#modal-smart-multiformat-merge-split" class="px-4 py-2 min-h-[48px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-bold cursor-pointer inline-flex items-center justify-center text-center shrink-0">✕ ${escHtml(tr('Đóng'))}</button>
            </div>
          </div>

          <div class="p-3.5 sm:p-4 overflow-y-auto space-y-3.5">
            <!-- Chuyển chế độ Gộp / Tách -->
            <div class="bns-compact-grid" data-count="2">
              <button type="button" id="btn-smf-tab-merge" data-bi-tip-title="${escHtml(tr('Gộp đa định dạng'))}" data-bi-tip-desc="${escHtml(tr('Tự động nhận diện định dạng cùng loại để giữ nguyên cấu trúc hoặc trộn nhiều định dạng sang 1 PDF.'))}" class="bns-compact-card border-2 text-sm font-bold cursor-pointer ${isMerge ? 'border-emerald-400 bg-emerald-950/70 text-emerald-200' : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500'}">
                <span class="bns-compact-card-label">${escHtml(tr('Gộp đa định dạng'))}</span>
              </button>
              <button type="button" id="btn-smf-tab-split" data-bi-tip-title="${escHtml(tr('Tách đa định dạng'))}" data-bi-tip-desc="${escHtml(tr('Tách trang, chương, trang tính hoặc đoạn văn bản cho PDF, DOCX, XLSX, PPTX, EPUB, TXT, JSON, CBZ.'))}" class="bns-compact-card border-2 text-sm font-bold cursor-pointer ${!isMerge ? 'border-rose-400 bg-rose-950/70 text-rose-200' : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500'}">
                <span class="bns-compact-card-label">${escHtml(tr('Tách đa định dạng'))}</span>
              </button>
            </div>

            <!-- Vùng kéo thả gọn 0-icon -->
            <div id="smf-dropzone" class="max-w-[480px] mx-auto rounded-2xl border-[1.5px] border-dashed border-emerald-400/55 hover:border-emerald-300 bg-zinc-900/75 p-4 text-center space-y-3 cursor-pointer transition">
              <div class="text-xs sm:text-sm font-bold text-zinc-200">${escHtml(tr(isMerge ? 'Kéo thả nhiều tệp để gộp hoặc bấm chọn từ máy' : 'Kéo thả 1 tệp cần tách hoặc bấm chọn từ máy'))}</div>
              <input type="file" id="inp-smf-files" ${isMerge ? 'multiple' : ''} accept=".pdf,.docx,.xlsx,.xls,.csv,.pptx,.jpg,.jpeg,.png,.webp,.bmp,.txt,.md,.html,.htm,.epub,.cbz,.json" class="hidden" />
              <div class="flex justify-center">
                <button type="button" id="btn-smf-pick" class="w-full max-w-[280px] min-h-[48px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold cursor-pointer shadow inline-flex items-center justify-center text-center">
                  ${escHtml(tr('Chọn tệp từ máy tính'))}
                </button>
              </div>
              <div class="text-[11px] text-zinc-400">PDF · DOCX · XLSX · CSV · PPTX · EPUB · Ảnh · TXT · MD · HTML · JSON · CBZ</div>
            </div>

            <!-- Danh sách tệp đã nạp -->
            ${this.files.length ? `
              <div class="rounded-xl border border-zinc-800 bg-zinc-900/80 p-3.5 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-bold text-emerald-300">${escHtml(tr('Tệp đã chọn'))} (${this.files.length})</span>
                  <button type="button" id="btn-smf-clear" class="px-4 py-2 min-h-[48px] rounded-xl bg-zinc-800 hover:bg-rose-700 text-zinc-300 hover:text-white text-xs font-bold cursor-pointer inline-flex items-center justify-center text-center">${escHtml(tr('Xóa tất cả'))}</button>
                </div>
                <div class="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
                  ${this.files.map((it) => `
                    <div class="px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2 text-xs">
                      <div class="flex items-center gap-2 min-w-0 flex-1">
                        <span class="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold uppercase shrink-0">${escHtml(it.fmt)}</span>
                        <span class="truncate font-semibold text-zinc-100">${escHtml(it.file.name)}</span>
                        <span class="text-[10px] text-zinc-400 shrink-0">${fmtBytes(it.file.size)}</span>
                      </div>
                      <button type="button" data-smf-remove="${escHtml(it.id)}" class="px-3 py-2 min-h-[48px] rounded-lg bg-zinc-800 hover:bg-rose-600 text-zinc-300 hover:text-white font-bold cursor-pointer inline-flex items-center justify-center shrink-0">✕</button>
                    </div>
                  `).join('')}
                </div>

                ${isMerge && mergeStrategy ? `
                  <div class="pt-2 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                    <span class="text-xs font-bold text-amber-300">${escHtml(tr(mergeStrategy.label))}</span>
                    <select id="sel-smf-merge-target" class="px-3 py-2 min-h-[48px] rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-bold text-zinc-100">
                      <option value="auto" ${this.mergeTarget === 'auto' ? 'selected' : ''}>${escHtml(tr('Tự động (Giữ định dạng gốc tốt nhất)'))}</option>
                      <option value="pdf" ${this.mergeTarget === 'pdf' ? 'selected' : ''}>${escHtml(tr('Hợp nhất tất cả sang 1 tệp PDF'))}</option>
                      ${mergeStrategy.kind === 'xlsx' ? `<option value="xlsx_rows" ${this.mergeTarget === 'xlsx_rows' ? 'selected' : ''}>${escHtml(tr('Nối chung dòng vào 1 trang tính'))}</option>` : ''}
                      ${mergeStrategy.kind === 'images' ? `<option value="cbz" ${this.mergeTarget === 'cbz' ? 'selected' : ''}>${escHtml(tr('Đóng gói thành truyện tranh .CBZ'))}</option>` : ''}
                    </select>
                  </div>
                ` : ''}

                ${!isMerge && splitModes.length ? `
                  <div class="pt-2 border-t border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select id="sel-smf-split-mode" class="px-3 py-2 min-h-[48px] rounded-xl bg-zinc-950 border border-rose-500/45 text-xs font-bold text-zinc-100">
                      ${splitModes.map((m) => `<option value="${escHtml(m.id)}" ${m.id === this.splitMode ? 'selected' : ''}>${escHtml(tr(m.label))}</option>`).join('')}
                    </select>
                    ${needsParamInput ? `
                      <input id="inp-smf-split-param" type="text" value="${escHtml(this.splitParam)}" placeholder="${escHtml(this.splitMode === 'ranges' ? 'VD: 1-3, 5' : 'Nhập số N')}" class="px-3 py-2 min-h-[48px] rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-bold text-zinc-100" />
                    ` : '<div></div>'}
                  </div>
                ` : ''}

                <button type="button" id="btn-smf-run" ${this.isRunning ? 'disabled' : ''} class="w-full min-h-[48px] py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white text-sm font-bold cursor-pointer shadow-lg inline-flex items-center justify-center text-center">
                  ${this.isRunning ? escHtml(tr('Đang xử lý...')) : escHtml(tr(isMerge ? 'Gộp Tệp Ngay' : 'Tách Tệp Ngay'))}
                </button>
              </div>
            ` : ''}

            ${this.statusMsg ? `<div class="text-xs font-bold text-center text-emerald-300">${escHtml(this.statusMsg)}</div>` : ''}

            ${this.outputs.length ? `
              <div class="rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-3.5 space-y-2.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-xs font-bold text-amber-300">${escHtml(tr('Kết quả sẵn sàng tải về'))} (${this.outputs.length})</span>
                  ${this.outputs.length >= 2 ? `<button type="button" id="btn-smf-dl-zip" class="px-4 py-2 min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold cursor-pointer inline-flex items-center justify-center text-center">${escHtml(tr('Tải tất cả (.ZIP)'))}</button>` : ''}
                </div>
                <div class="space-y-2 max-h-[200px] overflow-y-auto">
                  ${this.outputs.map((out, idx) => `
                    <div class="px-3 py-2 rounded-xl bg-zinc-950/90 border border-emerald-500/35 flex items-center justify-between gap-2 text-xs">
                      <div class="min-w-0">
                        <div class="font-bold text-emerald-200 truncate">${escHtml(out.name)}</div>
                        <div class="text-[10px] text-zinc-400">${fmtBytes(out.blob?.size || 0)}</div>
                      </div>
                      <button type="button" data-smf-dl="${idx}" class="px-4 py-2 min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer inline-flex items-center justify-center text-center shrink-0">${escHtml(tr('Tải về'))}</button>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      `;

      modal.querySelector('#btn-smf-close')?.addEventListener('click', () => this.closeModal());
      modal.querySelector('#btn-smf-tab-merge')?.addEventListener('click', () => {
        if (this.mode !== 'merge') {
          this.mode = 'merge';
          this.outputs = [];
          this.statusMsg = '';
          this.render(modal);
        }
      });
      modal.querySelector('#btn-smf-tab-split')?.addEventListener('click', () => {
        if (this.mode !== 'split') {
          this.mode = 'split';
          this.files = this.files.slice(0, 1);
          if (this.files[0]) {
            const modes = SPLIT_MODES_BY_FORMAT[this.files[0].fmt] || SPLIT_MODES_BY_FORMAT.pdf;
            this.splitMode = modes[0]?.id || 'per_page';
          }
          this.outputs = [];
          this.statusMsg = '';
          this.render(modal);
        }
      });
      const input = modal.querySelector('#inp-smf-files');
      const dz = modal.querySelector('#smf-dropzone');
      modal.querySelector('#btn-smf-pick')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        input?.click();
      });
      dz?.addEventListener('click', () => input?.click());
      input?.addEventListener('change', (ev) => {
        if (ev.target.files?.length) this.addFiles(ev.target.files);
      });
      dz?.addEventListener('dragover', (ev) => { ev.preventDefault(); dz.classList.add('border-emerald-300', 'bg-emerald-950/30'); });
      dz?.addEventListener('dragleave', () => dz.classList.remove('border-emerald-300', 'bg-emerald-950/30'));
      dz?.addEventListener('drop', (ev) => {
        ev.preventDefault();
        dz.classList.remove('border-emerald-300', 'bg-emerald-950/30');
        if (ev.dataTransfer?.files?.length) this.addFiles(ev.dataTransfer.files);
      });
      modal.querySelector('#btn-smf-clear')?.addEventListener('click', () => {
        this.files = [];
        this.outputs = [];
        this.statusMsg = '';
        this.render(modal);
      });
      modal.querySelectorAll('[data-smf-remove]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-smf-remove');
          this.files = this.files.filter((x) => x.id !== id);
          this.outputs = [];
          this.render(modal);
        });
      });
      modal.querySelector('#sel-smf-merge-target')?.addEventListener('change', (ev) => {
        this.mergeTarget = ev.target.value;
      });
      modal.querySelector('#sel-smf-split-mode')?.addEventListener('change', (ev) => {
        this.splitMode = ev.target.value;
        this.splitParam = this.splitMode === 'ranges' ? '1-2, 3-4' : this.splitMode === 'every_n_rows' ? '100' : '2';
        this.render(modal);
      });
      modal.querySelector('#inp-smf-split-param')?.addEventListener('input', (ev) => {
        this.splitParam = ev.target.value;
      });
      modal.querySelector('#btn-smf-run')?.addEventListener('click', () => this.execute());
      modal.querySelector('#btn-smf-dl-zip')?.addEventListener('click', () => this.downloadAllZip());
      modal.querySelectorAll('[data-smf-dl]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const out = this.outputs[Number(btn.getAttribute('data-smf-dl'))];
          if (out?.blob) triggerDownloadBlob(out.blob, out.name);
        });
      });
    }
  }

  const instance = new SmartMultiFormatMergeSplitModal();
  const api = {
    SPLIT_MODES_BY_FORMAT,
    sanitizeSheetName,
    parseRangeString,
    mergeDocxOoxmlNative,
    splitDocxOoxmlNative,
    mergeSpreadsheetBuffers,
    splitSpreadsheetBuffer,
    mergeEpubBuffers,
    splitEpubBuffer,
    buildValidEpubBytes,
    mergeTextOrJsonItems,
    splitTextOrJsonContent,
    splitCbzBuffer,
    openModal: (opts) => instance.openModal(opts),
    closeModal: () => instance.closeModal(),
    instance,
  };

  NS.smartMultiFormatMergeSplit = api;
  global.NoirSmartMultiFormatMergeSplit = api;
})(typeof window !== 'undefined' ? window : globalThis);
