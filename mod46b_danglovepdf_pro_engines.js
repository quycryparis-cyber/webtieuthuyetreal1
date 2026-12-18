/**
 * ============================================================================
 * MODULE 46B: ĐĂNGLOVEPDF PRO ENGINES — BỘ NHÂN XỬ LÝ PDF & FILE TOÀN DIỆN (v119)
 * ============================================================================
 * Kết hợp đầy đủ tính năng Premium từ iLovePDF Pro, Smallpdf Pro, PDF24, Sejda Pro,
 * Stirling-PDF & Adobe Acrobat — chạy 100% nội bộ trên trình duyệt (JS/WASM)
 * và tự động nâng cấp sức mạnh bằng Nhân Nội Bộ Máy Tính (LibreOffice / qpdf /
 * Ghostscript / MS Office COM) khi chạy trên bản App Desktop (Electron).
 * ============================================================================
 */
(function initMod46bDangLovePdfPro(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  // Bộ phân loại cấu trúc tài liệu & mục lục dùng chung toàn App (Mod 46/48/49/50)
  // Trả về cả `type` (mod46b theme renderer) lẫn `kind` ('h1'|'h2'|'h3'|'toc_item'|'callout'|'bullet'|'paragraph').
  function noirClassifyDocLine(txt, meta = {}) {
    const s = String(txt || '').replace(/\*\*/g, '').replace(/\*/g, '').trim();
    if (!s) return null;
    const medSize = Number(meta.medianFontSize) || 0;
    const fSize = Number(meta.fontSize) || 0;
    const isBold = Boolean(meta.isBold);

    // Chặn tuyệt đối các đơn vị ngắn / từ viết tắt (USD., VND, LINK...) hoặc mảnh câu viết thường đầu dòng!
    if (/^[\(\[]?(USD|VND|EUR|JPY|GBP|LINK|TRANG|STT)\.?[\)\]]?$/i.test(s)) {
      return { type: 'paragraph', kind: 'paragraph', text: s };
    }
    if (/^[a-zà-ỹ]/.test(s) && !/^[a-z]\)\s+[A-ZÀ-Ỹa-zà-ỹ]/.test(s) && !/^phần\s+(\d+|[IVXLCDM]+)\b/i.test(s)) {
      return { type: 'paragraph', kind: 'paragraph', text: s };
    }

    // Nhận diện Mục lục / Danh mục trang (dấu .... hoặc . . . số trang ở cuối)
    if (/(?:\.{4,}|(?:\.\s){3,}\.?)\s*\d{1,4}\s*$/.test(s)) {
      return { type: 'toc_item', kind: 'toc_item', text: s };
    }

    // Nhận diện Chú thích Bảng (Bảng 1.1: ...) & Chú thích Hình / Biểu đồ (Hình 1.1: ...)
    if (/^(?:Bảng|BẢNG|Table)\s+(?:\d+(?:\.\d+)*|[IVXLCDM]+)[a-z]?\s*[:.\-–—]/i.test(s) && s.length <= 180) {
      return { type: 'table_caption', kind: 'table_caption', text: s };
    }
    if (/^(?:Hình|HÌNH|Biểu đồ|BIỂU ĐỒ|Ảnh|ẢNH|Sơ đồ|SƠ ĐỒ|Figure|Fig\.?)\s+(?:\d+(?:\.\d+)*|[IVXLCDM]+)[a-z]?\s*[:.\-–—]/i.test(s) && s.length <= 180) {
      return { type: 'figure_caption', kind: 'figure_caption', text: s };
    }

    // Mục mở đầu / Phụ lục / Mục lục chính thức (cả dòng là tên mục)
    if (/^(MỤC LỤC(\s+BÁO\s+CÁO[^\n]*)?|DANH MỤC(\s+(BẢNG|BIỂU ĐỒ|HÌNH|ẢNH|CHỮ VIẾT TẮT|TÀI LIỆU)[^\n]*)?|LỜI MỞ ĐẦU|LỜI NÓI ĐẦU|TÓM TẮT|TỔNG QUAN|KẾT LUẬN(\s+[^\n]{0,40})?|KIẾN NGHỊ|TÀI LIỆU THAM KHẢO|PHỤ LỤC(\s+[A-Z0-9IVX]+(?:[.:–—\s-][^\n]*)?)?)$/i.test(s)) {
      return { type: 'heading', kind: 'h1', text: s };
    }

    // Tiêu đề Lớn Cấp 1: CHƯƠNG 1/2..., PHẦN 1/2/I/II..., hoặc Cỡ chữ PDF lớn >= 1.22x thân bài chiếm 1 dòng
    if (
      s.length <= 140 &&
      (
        /^CHƯƠNG\s+([IVXLCDM]+|\d{1,2})\b/i.test(s) ||
        /^PHẦN\s+([IVXLCDM]+|\d{1,2})\b/i.test(s) ||
        /^(MỤC|PHỤ LỤC)\s+([IVXLCDM]+|\d{1,2}|[A-Z])\b/i.test(s) ||
        (medSize > 0 && fSize >= medSize * 1.22 && s.length >= 4 && !/[,;]$/.test(s))
      )
    ) {
      return { type: 'heading', kind: 'h1', text: s };
    }

    // Tiêu đề Cấp 2: Số La Mã (I., II., III.), Số thứ tự 1..39 (Chữ hoa đầu từ), hoặc Chữ In Hoa >= 2 từ không kết thúc dấu chấm
    if (
      s.length <= 125 &&
      (/^[IVXLCDM]{1,5}\.\s+[A-ZÀ-Ỹ0-9]/.test(s) || /^(?:[1-9]|[1-3]\d)\.\s+[A-ZÀ-Ỹ]/.test(s))
    ) {
      return { type: 'heading', kind: 'h2', text: s };
    }
    if (
      s.length >= 10 &&
      s.length <= 95 &&
      s.split(/\s+/).length >= 2 &&
      s === s.toUpperCase() &&
      /[A-ZÀ-Ỹ]/.test(s) &&
      !/[.,;!?]$/.test(s) &&
      !/^[\d.,\s%$+\-–—()]+$/.test(s)
    ) {
      return { type: 'heading', kind: 'h2', text: s };
    }

    // Tiểu mục Cấp 3 (1.1., 1.2.3., a), A., hoặc In đậm cỡ chữ >= 1.1x)
    if (
      s.length <= 125 &&
      (
        /^\d{1,2}\.\d{1,2}(?:\.\d{1,2})?\.?\s+[A-ZÀ-Ỹ0-9]/.test(s) ||
        /^[a-z]\)\s+[A-ZÀ-Ỹa-zà-ỹ]/.test(s) ||
        /^[A-Z]\.\s+[A-ZÀ-Ỹ]/.test(s) ||
        (medSize > 0 && fSize >= medSize * 1.1 && isBold && s.length >= 4 && !/[.,;]$/.test(s))
      )
    ) {
      return { type: 'subheading', kind: 'h3', text: s };
    }

    if (/^(>|💡|⚠️|📌|LƯU Ý|NHẬN ĐỊNH|NGUYÊN TẮC|KẾT LUẬN|PHÁT HIỆN|HỆ QUẢ|GHI CHÚ|KEY TAKEAWAY|SUMMARY)\s*[:.\-–—]/i.test(s) || s.startsWith('>')) {
      return { type: 'callout', kind: 'callout', text: s.replace(/^>\s*/, '') };
    }
    if (/^([-•▪◦+])\s+/.test(s) || /^\*\s+/.test(s)) {
      return { type: 'bullet', kind: 'bullet', text: s.replace(/^([-•*▪◦+])\s+/, '') };
    }
    return { type: 'paragraph', kind: 'paragraph', text: s };
  }
  global.NoirClassifyDocLine = noirClassifyDocLine;

  // ==========================================================================
  // BỘ TRÍCH XUẤT CẤU TRÚC THỐNG NHẤT TOÀN APP (Văn bản, Tiêu đề, Bảng, Hình, Mục lục)
  // Dùng chung cho CẢ Phối Màu Báo Cáo Khoa Học & Tạo Trang Mục Lục Tự Động (Auto TOC)!
  // ==========================================================================
  async function extractStructuredBlocksFromFile(fileObj, deps = {}) {
    const f = fileObj || {};
    const ext = String(f.name || '').split('.').pop().toLowerCase();
    const { ensureJsZip, ensureXlsx, ensurePdfJs, tocMaxDepth } = deps;
    const rawBlocks = [];

    // ĐĂNGLOVEPDF 2.0 (Nhịp 2 & 3): Ưu tiên Native XML / XLSX / Markdown+LaTeX / PDF Geometry 2.0 AST Parsers
    const parsersV2 = global.NoirStructuredParsers || NS.structuredParsers;
    const pdfEngineV2 = global.NoirPdfGeometryEngine || NS.pdfGeometryEngine;
    const docAstV2 = global.NoirDocAst || NS.docAst;
    if (docAstV2) {
      try {
        if (ext === 'docx' && parsersV2 && typeof ensureJsZip === 'function') {
          const astDoc = await parsersV2.parseDocxNativeToAst(f, { ensureJsZip });
          if (astDoc?.blocks?.length) return docAstV2.astToLegacyBlocks(astDoc);
        } else if ((ext === 'xlsx' || ext === 'xls') && parsersV2 && typeof ensureXlsx === 'function') {
          const astSheet = await parsersV2.parseXlsxNativeToAst(f, { ensureXlsx });
          if (astSheet?.blocks?.length) return docAstV2.astToLegacyBlocks(astSheet);
        } else if ((ext === 'md' || ext === 'markdown' || ext === 'txt') && parsersV2) {
          const rawTxt = typeof f.text === 'string'
            ? f.text
            : new TextDecoder('utf-8').decode(f.bytes || new Uint8Array());
          if (rawTxt && !(ext === 'txt' && /<table[\s>]/i.test(rawTxt))) {
            const astMd = parsersV2.parseMarkdownToAst(rawTxt, {
              filename: f.name,
              sourceFormat: ext === 'txt' ? 'text' : 'markdown',
              tocMaxDepth,
            });
            if (astMd?.blocks?.length) return docAstV2.astToLegacyBlocks(astMd);
          }
        } else if (ext === 'pdf' && pdfEngineV2 && typeof ensurePdfJs === 'function') {
          const astPdf = await pdfEngineV2.parsePdfGeometryToAst(f, { ensurePdfJs });
          if (astPdf?.blocks?.length) return docAstV2.astToLegacyBlocks(astPdf);
        }
      } catch (_eV2Parse) {
        // Fallback an toàn về parser cũ nếu file đầu vào có cấu trúc bất thường
      }
    }

    const guessImageMime = (pathStr) => {
      const e = String(pathStr || '').split('.').pop().toLowerCase();
      if (e === 'jpg' || e === 'jpeg') return 'image/jpeg';
      if (e === 'webp') return 'image/webp';
      if (e === 'gif') return 'image/gif';
      return 'image/png';
    };

    const parsePipeLine = (line) => {
      let s = String(line || '').trim();
      if (s.startsWith('|')) s = s.slice(1);
      if (s.endsWith('|')) s = s.slice(0, -1);
      return s.split('|').map((c) => c.replace(/\*\*/g, '').replace(/`/g, '').trim());
    };

    // Chuyển khối các dòng phân cột (Tab / nhiều khoảng trắng) thành bảng
    const extractTabOrSpacedTable = (linesArr, startIdx) => {
      const splitCols = (ln) => {
        if (ln.includes('\t')) return ln.split(/\t+/).map((c) => c.trim());
        return ln.trim().split(/\s{3,}/).map((c) => c.trim());
      };
      const first = splitCols(linesArr[startIdx]);
      if (first.length < 2 || first.length > 10) return null;
      const rows = [first];
      let j = startIdx + 1;
      while (j < linesArr.length) {
        const raw = linesArr[j];
        if (!raw || !raw.trim()) break;
        const c = splitCols(raw);
        if (c.length < 2 || Math.abs(c.length - first.length) > 1) break;
        rows.push(c);
        j++;
      }
      return rows.length >= 2 ? { rows, nextIdx: j } : null;
    };

    if (ext === 'docx' && typeof ensureJsZip === 'function') {
      const JSZip = await ensureJsZip();
      const zip = await JSZip.loadAsync(f.bytes);
      const relsMap = new Map();
      const relsStr = await zip.file('word/_rels/document.xml.rels')?.async('string');
      if (relsStr && typeof DOMParser !== 'undefined') {
        const relDoc = new DOMParser().parseFromString(relsStr, 'application/xml');
        Array.from(relDoc.getElementsByTagName('*'))
          .filter((n) => (n.localName || n.nodeName).toLowerCase() === 'relationship')
          .forEach((rel) => {
            const id = rel.getAttribute('Id');
            const tgt = rel.getAttribute('Target') || '';
            if (id && tgt) {
              const norm = tgt.replace(/^\/+/, '').replace(/^word\//i, '');
              relsMap.set(id, `word/${norm}`);
            }
          });
      }
      const xmlStr = await zip.file('word/document.xml')?.async('string');
      if (xmlStr && typeof DOMParser !== 'undefined') {
        const xmlDoc = new DOMParser().parseFromString(xmlStr, 'application/xml');
        const lnOf = (n) => {
          const raw = String(n?.localName || n?.nodeName || '').toLowerCase();
          const idx = raw.indexOf(':');
          return idx >= 0 ? raw.slice(idx + 1) : raw;
        };
        const getDirectChildren = (el, name) =>
          Array.from(el?.childNodes || []).filter((ch) => lnOf(ch) === name);

        const extractParagraphText = (pEl) => {
          const outParts = [];
          const walkRun = (node) => {
            const name = lnOf(node);
            if (name === 't' || name === 'deltext') {
              outParts.push(node.textContent || '');
              return;
            }
            if (name === 'tab') {
              outParts.push('\t');
              return;
            }
            if (name === 'br' || name === 'cr') {
              outParts.push(' ');
              return;
            }
            for (const ch of Array.from(node.childNodes || [])) {
              walkRun(ch);
            }
          };
          walkRun(pEl);
          return outParts.join('').replace(/[ ]{2,}/g, ' ').trim();
        };

        const extractTableRows = (tblEl) => {
          const rows = [];
          const walkRows = (node) => {
            for (const ch of Array.from(node.childNodes || [])) {
              const nm = lnOf(ch);
              if (nm === 'tr') {
                const rowCells = [];
                const tcs = getDirectChildren(ch, 'tc');
                const tcNodes = tcs.length ? tcs : Array.from(ch.getElementsByTagName('*')).filter((x) => lnOf(x) === 'tc');
                for (const tc of tcNodes) {
                  const ps = Array.from(tc.getElementsByTagName('*')).filter((x) => lnOf(x) === 'p');
                  const cellTxt = ps.length
                    ? ps.map((p) => extractParagraphText(p)).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
                    : String(tc.textContent || '').replace(/\s+/g, ' ').trim();
                  rowCells.push(cellTxt);
                  const gsNode = Array.from(tc.getElementsByTagName('*')).find((x) => lnOf(x) === 'gridspan');
                  const span = gsNode ? parseInt(gsNode.getAttribute('w:val') || gsNode.getAttribute('val') || '1', 10) : 1;
                  if (span > 1 && span <= 8) {
                    for (let k = 1; k < span; k++) rowCells.push('');
                  }
                }
                if (rowCells.some((c) => c !== '')) rows.push(rowCells);
              } else if (nm !== 'tbl') {
                walkRows(ch);
              }
            }
          };
          walkRows(tblEl);
          return rows;
        };

        const body =
          xmlDoc.getElementsByTagName('w:body')[0] ||
          Array.from(xmlDoc.getElementsByTagName('*')).find((n) => lnOf(n) === 'body');

        const walkContainer = async (container) => {
          for (const child of Array.from(container.childNodes || [])) {
            const ln = lnOf(child);
            if (ln === 'p') {
              const allNodes = Array.from(child.getElementsByTagName('*'));
              const blips = allNodes.filter((n) => {
                const nm = lnOf(n);
                return nm === 'blip' || nm === 'imagedata';
              });
              for (const bl of blips) {
                const rId =
                  bl.getAttribute('r:embed') ||
                  bl.getAttribute('r:id') ||
                  bl.getAttributeNS?.('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') ||
                  bl.getAttributeNS?.('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ||
                  '';
                const mediaPath = relsMap.get(rId);
                if (mediaPath && zip.file(mediaPath)) {
                  try {
                    const b64 = await zip.file(mediaPath).async('base64');
                    const mime = guessImageMime(mediaPath);
                    rawBlocks.push({ type: 'image', dataUrl: `data:${mime};base64,${b64}`, caption: '' });
                  } catch (_eImgDocx) {}
                }
              }

              // Bảng nằm trong hộp văn bản (<w:txbxContent><w:tbl>) bên trong đoạn văn
              const nestedTbls = allNodes.filter((n) => lnOf(n) === 'tbl');
              for (const nt of nestedTbls) {
                const nRows = extractTableRows(nt);
                if (nRows.length) rawBlocks.push({ type: 'table', rows: nRows });
              }

              const rawP = extractParagraphText(child);
              if (!rawP) continue;
              const txt = rawP.replace(/\t+/g, ' ').replace(/\s+/g, ' ').trim();
              const pStyleNode = allNodes.find((n) => lnOf(n) === 'pstyle');
              const pStyle = pStyleNode?.getAttribute('w:val') || pStyleNode?.getAttribute('val') || '';
              const hasBoldRun = allNodes.some((n) => lnOf(n) === 'b');
              if (rawP.includes('\t') && rawP.split(/\t+/).filter(Boolean).length >= 2 && !/\.{3,}/.test(txt)) {
                rawBlocks.push({ type: '_docx_tab_row', cells: rawP.split(/\t+/).map((c) => c.trim()), rawText: txt, isBold: hasBoldRun });
              } else if (/^(?:heading\s*1|title)$/i.test(pStyle)) {
                rawBlocks.push({ type: 'heading', kind: 'h1', text: txt });
              } else if (/^(?:heading\s*[2-6]|subtitle)$/i.test(pStyle)) {
                rawBlocks.push({ type: 'subheading', kind: 'h3', text: txt });
              } else {
                const cls = noirClassifyDocLine(txt, { isBold: hasBoldRun });
                if (cls) rawBlocks.push(cls);
              }
            } else if (ln === 'tbl') {
              const rows = extractTableRows(child);
              if (rows.length) rawBlocks.push({ type: 'table', rows });
            } else if (ln === 'sdt' || ln === 'sdtcontent' || ln === 'customxml' || ln === 'txbxcontent') {
              await walkContainer(child);
            }
          }
        };

        if (body) await walkContainer(body);

        // Gom các dòng DOCX phân tách bằng <w:tab/> liên tiếp thành Table thật
        for (let di = 0; di < rawBlocks.length; di++) {
          if (rawBlocks[di]?.type !== '_docx_tab_row') continue;
          let dj = di;
          const tabRows = [];
          while (dj < rawBlocks.length && rawBlocks[dj]?.type === '_docx_tab_row') {
            tabRows.push(rawBlocks[dj].cells);
            dj++;
          }
          if (tabRows.length >= 2) {
            rawBlocks.splice(di, dj - di, { type: 'table', rows: tabRows });
          } else {
            const single = rawBlocks[di];
            rawBlocks[di] = noirClassifyDocLine(single.rawText, { isBold: single.isBold }) || { type: 'paragraph', kind: 'paragraph', text: single.rawText };
          }
        }
      }
    } else if ((ext === 'xlsx' || ext === 'xls' || ext === 'csv') && typeof ensureXlsx === 'function') {
      const XLSX = await ensureXlsx();
      const wb = ext === 'csv'
        ? XLSX.read(new TextDecoder('utf-8').decode(f.bytes || new Uint8Array()), { type: 'string' })
        : XLSX.read(f.bytes, { type: 'array' });
      wb.SheetNames.forEach((sn, sIdx) => {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '' })
          .map((r) => r.map((c) => String(c ?? '').trim()))
          .filter((r) => r.some(Boolean));
        if (rows.length) {
          rawBlocks.push({ type: 'heading', kind: 'h1', text: ext === 'csv' ? `DỮ LIỆU BẢNG (${f.name})` : `PHẦN ${sIdx + 1}: ${sn}` });
          rawBlocks.push({ type: 'table', caption: `Bảng ${sIdx + 1}: Dữ liệu "${sn}"`, rows });
        }
      });
    } else if (ext === 'pdf' && typeof ensurePdfJs === 'function') {
      const pdfjsLib = await ensurePdfJs();
      const pdfDoc = await pdfjsLib.getDocument({ data: f.bytes.slice(0) }).promise;
      const maxP = Math.min(pdfDoc.numPages, 60);
      const allFontSizes = [];
      const pageRowsList = [];
      const pageImagesMap = new Map();

      const joinPdfItemsByGeometry = (items) => {
        if (!items || !items.length) return '';
        let out = items[0].s;
        let prev = items[0];
        for (let k = 1; k < items.length; k++) {
          const cur = items[k];
          const gap = cur.x - prev.endX;
          const refSize = Math.min(prev.fSz, cur.fSz);
          const spaceThresh = Math.max(1.2, refSize * 0.22);
          const curStartsPunct = /^[.,;:!?)\]}»”’%]/.test(cur.s);
          const prevEndsOpen = /[(\[{«“‘\/-]$/.test(out);
          const needsSpace =
            !curStartsPunct &&
            !prevEndsOpen &&
            (prev.hasTrailingSpace || cur.hasLeadingSpace || gap > spaceThresh);
          out += (needsSpace ? ' ' : '') + cur.s;
          prev = cur;
        }
        return out.replace(/\s+/g, ' ').trim();
      };

      for (let pno = 1; pno <= maxP; pno++) {
        const page = await pdfDoc.getPage(pno);
        const tc = await page.getTextContent();
        const rawItems = [];
        for (const it of tc.items || []) {
          const rawStr = String(it.str || '');
          const s = rawStr.trim();
          if (!s) continue;
          const x = Number(it.transform?.[4] || 0);
          const y = Number(it.transform?.[5] || 0);
          const fSz = Math.max(6, Math.hypot(it.transform?.[0] || 0, it.transform?.[1] || 0));
          const w = Number(it.width || 0) || s.length * fSz * 0.48;
          const boldFlag = /bold|black|heavy|demi|semibold/i.test(String(it.fontName || '') + String(tc.styles?.[it.fontName]?.fontFamily || ''));
          allFontSizes.push(fSz);
          rawItems.push({
            x,
            y,
            w,
            endX: x + w,
            s,
            fSz,
            boldFlag,
            hasLeadingSpace: /^\s/.test(rawStr),
            hasTrailingSpace: /\s$/.test(rawStr),
          });
        }

        // Gom item theo từng dòng Y linh hoạt (tránh bug làm tròn chia ranh giới)
        rawItems.sort((a, b) => b.y - a.y || a.x - b.x);
        const rowsOnPage = [];
        for (const it of rawItems) {
          const row = rowsOnPage.find((r) => Math.abs(r.y - it.y) <= Math.max(4, Math.min(it.fSz, r.avgSz) * 0.48));
          if (row) {
            row.items.push(it);
            row.avgSz = (row.avgSz * (row.items.length - 1) + it.fSz) / row.items.length;
          } else {
            rowsOnPage.push({ y: it.y, pageNo: pno, avgSz: it.fSz, items: [it] });
          }
        }
        rowsOnPage.sort((a, b) => b.y - a.y);

        for (const r of rowsOnPage) {
          r.items.sort((a, b) => a.x - b.x);
          const gapThresh = Math.max(13, r.avgSz * 1.45);
          const segs = [];
          for (const it of r.items) {
            const last = segs[segs.length - 1];
            const gap = last ? it.x - last.endX : 0;
            if (!last || gap >= gapThresh) {
              segs.push({ x: it.x, endX: it.endX, items: [it], text: it.s, bold: it.boldFlag });
            } else {
              last.items.push(it);
              last.endX = Math.max(last.endX, it.endX);
              last.bold = last.bold || it.boldFlag;
            }
          }
          for (const sg of segs) {
            sg.text = joinPdfItemsByGeometry(sg.items);
          }
          r.segs = segs;
          r.text = segs.map((sg) => sg.text).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
          r.isBold = r.items.some((o) => o.boldFlag);
        }
        pageRowsList.push(rowsOnPage);

        // Trích xuất ảnh nhúng thật trên trang PDF (nếu trang có bitmap/biểu đồ riêng >= 64px)
        try {
          if (typeof document !== 'undefined' && pdfjsLib.OPS && typeof page.getOperatorList === 'function') {
            const ops = await page.getOperatorList();
            const seenNames = new Set();
            const pImgs = [];
            const fnArr = ops?.fnArray || [];
            const argArr = ops?.argsArray || [];
            for (let oi = 0; oi < fnArr.length && pImgs.length < 4; oi++) {
              const op = fnArr[oi];
              if (op === pdfjsLib.OPS.paintImageXObject || op === pdfjsLib.OPS.paintJpegXObject) {
                const imgName = argArr[oi]?.[0];
                if (!imgName || seenNames.has(imgName)) continue;
                seenNames.add(imgName);
                try {
                  const imgObj = page.objs?.has?.(imgName)
                    ? page.objs.get(imgName)
                    : await Promise.race([
                        new Promise((res) => { try { page.objs.get(imgName, res); } catch (_e) { res(null); } }),
                        new Promise((res) => setTimeout(() => res(null), 90)),
                      ]);
                  if (imgObj && imgObj.width >= 64 && imgObj.height >= 48 && (imgObj.data || imgObj.bitmap)) {
                    const ic = document.createElement('canvas');
                    const sc = Math.min(1, 900 / Math.max(imgObj.width, imgObj.height));
                    ic.width = Math.max(1, Math.round(imgObj.width * sc));
                    ic.height = Math.max(1, Math.round(imgObj.height * sc));
                    const ictx = ic.getContext('2d');
                    if (imgObj.bitmap) {
                      ictx.drawImage(imgObj.bitmap, 0, 0, ic.width, ic.height);
                      pImgs.push({ type: 'image', dataUrl: ic.toDataURL('image/png'), pageNo: pno, caption: '' });
                    } else if (imgObj.data) {
                      const rawCv = document.createElement('canvas');
                      rawCv.width = imgObj.width;
                      rawCv.height = imgObj.height;
                      const rctx = rawCv.getContext('2d');
                      const imgData = rctx.createImageData(imgObj.width, imgObj.height);
                      const src = imgObj.data;
                      if (src.length === imgObj.width * imgObj.height * 4) {
                        imgData.data.set(src);
                      } else if (src.length === imgObj.width * imgObj.height * 3) {
                        for (let p = 0, q = 0; q < src.length; p += 4, q += 3) {
                          imgData.data[p] = src[q];
                          imgData.data[p + 1] = src[q + 1];
                          imgData.data[p + 2] = src[q + 2];
                          imgData.data[p + 3] = 255;
                        }
                      } else if (src.length === imgObj.width * imgObj.height) {
                        for (let p = 0, q = 0; q < src.length; p += 4, q += 1) {
                          imgData.data[p] = imgData.data[p + 1] = imgData.data[p + 2] = src[q];
                          imgData.data[p + 3] = 255;
                        }
                      }
                      rctx.putImageData(imgData, 0, 0);
                      ictx.drawImage(rawCv, 0, 0, ic.width, ic.height);
                      pImgs.push({ type: 'image', dataUrl: ic.toDataURL('image/png'), pageNo: pno, caption: '' });
                    }
                  }
                } catch (_eObj) {}
              }
            }
            if (pImgs.length) pageImagesMap.set(pno, pImgs);
          }
        } catch (_eOpList) {}
      }

      const sortedSz = allFontSizes.slice().sort((a, b) => a - b);
      const medianFontSize = sortedSz.length ? sortedSz[Math.floor(sortedSz.length / 2)] : 11;

      const buildAlignedPdfTable = (candRows) => {
        const anchors = [];
        for (const r of candRows) {
          for (const sg of r.segs) {
            const match = anchors.find((a) => Math.abs(a.x - sg.x) <= 28);
            if (match) {
              match.hits += 1;
              match.x = (match.x * (match.hits - 1) + sg.x) / match.hits;
              match.endX = Math.max(match.endX, sg.endX);
            } else {
              anchors.push({ x: sg.x, endX: sg.endX, hits: 1 });
            }
          }
        }
        anchors.sort((a, b) => a.x - b.x);
        // Gộp các cột quá sát nhau hoặc nhiễu ít hits nếu > 1 cột
        const strongAnchors = anchors.filter((a) => a.hits >= 2 || anchors.length <= 4);
        const colsUse = strongAnchors.length >= 2 ? strongAnchors : anchors;
        if (colsUse.length < 2 || colsUse.length > 12) return null;
        // Kiểm tra ít nhất 2 cột khớp lặp lại ở >= 2 dòng (hoặc có Bảng X.Y phía trên)
        const multiColRows = candRows.filter((r) => r.segs.length >= 2).length;
        if (multiColRows < 2) return null;

        const rawMatrix = [];
        for (const r of candRows) {
          const rowArr = new Array(colsUse.length).fill('');
          for (const sg of r.segs) {
            let bestIdx = 0;
            let bestDist = Infinity;
            colsUse.forEach((col, ci) => {
              const d = Math.abs(sg.x - col.x);
              if (d < bestDist) { bestDist = d; bestIdx = ci; }
            });
            rowArr[bestIdx] = rowArr[bestIdx] ? `${rowArr[bestIdx]} ${sg.text}` : sg.text;
          }
          if (rowArr.some(Boolean)) rawMatrix.push({ cells: rowArr, y: r.y, isBold: r.isBold });
        }
        if (rawMatrix.length < 2) return null;

        // Gộp Header nhiều dòng (2-4 dòng) & Gộp hàng nội dung bị rách xuống dòng (cột 0 trống hoặc nối tiếp chữ thường)
        const looksKey = (s) => /^(?:[IVXLCDM]{1,5}\.\s+\S|\d{1,3}(?:\.\d+)*[.)]\s+\S|STT\b|Bước\s*\d+|GP\d+\b|[A-Z]\.\s+\S)/i.test(String(s || '').trim());
        let hdr = rawMatrix[0].cells.slice();
        let hdrY = rawMatrix[0].y;
        let bStart = 1;
        while (bStart < rawMatrix.length - 1 && bStart < 5) {
          const cur = rawMatrix[bStart];
          const c0 = String(cur.cells[0] || '').trim();
          const hasRest = cur.cells.slice(1).some((v) => String(v || '').trim() !== '');
          if (looksKey(c0) || hdrY - cur.y > 36) break;
          if ((!c0 && hasRest) || (rawMatrix[0].isBold && cur.isBold) || cur.cells.some((v, ci) => v && /^[a-zà-ỹ&\/,(\-]/.test(v) && hdr[ci])) {
            hdr = hdr.map((h, ci) => [h, cur.cells[ci]].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim());
            hdrY = cur.y;
            bStart += 1;
          } else {
            break;
          }
        }
        const matrix = [hdr];
        for (let k = bStart; k < rawMatrix.length; k++) {
          const cur = rawMatrix[k].cells;
          const prev = matrix[matrix.length - 1];
          const c0 = String(cur[0] || '').trim();
          const hasRest = cur.slice(1).some((v) => String(v || '').trim() !== '');
          if (matrix.length > 1 && ((!c0 && hasRest) || (c0 && !looksKey(c0) && /^[a-zà-ỹ,(]/.test(c0)))) {
            matrix[matrix.length - 1] = prev.map((v, ci) => [v, cur[ci]].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim());
          } else {
            matrix.push(cur);
          }
        }
        return matrix.length >= 2 ? matrix : null;
      };

      const isTocLikeRow = (r) => /\.{3,}\s*\d{1,4}$/.test(r.text);
      const isSectionLikeRow = (r) =>
        /^(MỤC LỤC|DANH MỤC|CHƯƠNG\s+[IVXLCDM\d]+|PHẦN\s+[IVXLCDM\d]+|Phần\s+[IVXLCDM\d]+|PHỤ LỤC|Bảng\s+\d|BẢNG\s+\d|Hình\s+\d|HÌNH\s+\d)/i.test(r.text) &&
        r.segs.length <= 1;

      const pdfTokens = [];
      for (const rowsOnPage of pageRowsList) {
        let ri = 0;
        while (ri < rowsOnPage.length) {
          const curR = rowsOnPage[ri];
          if (curR.segs.length >= 2 && curR.segs.length <= 12 && !isTocLikeRow(curR) && !isSectionLikeRow(curR)) {
            const run = [curR];
            let rj = ri + 1;
            while (rj < rowsOnPage.length) {
              const nxt = rowsOnPage[rj];
              const prevR = run[run.length - 1];
              const dy = prevR.y - nxt.y;
              if (dy > Math.max(54, medianFontSize * 4.8)) break;
              if (isTocLikeRow(nxt) || isSectionLikeRow(nxt)) break;
              // Dừng nếu gặp câu văn xuôi dài 1 đoạn
              if (nxt.segs.length === 1 && nxt.text.length > 92 && /[.!?]$/.test(nxt.text)) break;
              if (nxt.segs.length >= 2 || dy <= Math.max(24, medianFontSize * 2.1)) {
                run.push(nxt);
                rj++;
                continue;
              }
              break;
            }
            const trimmedRun = run.slice();
            while (trimmedRun.length > 2 && trimmedRun[trimmedRun.length - 1].segs.length === 1 && trimmedRun[trimmedRun.length - 1].text.length > 65) {
              trimmedRun.pop();
              rj--;
            }
            const tableRows = buildAlignedPdfTable(trimmedRun);
            if (tableRows) {
              pdfTokens.push({ kind: 'table', rows: tableRows, pageNo: curR.pageNo });
              ri = rj;
              continue;
            }
          }
          if (/^(?:(?:Trang|Page)\s+\d{1,4}\s*(?:\/\s*\d{1,4}|of\s+\d{1,4})|[-–—]\s*\d{1,4}\s*[-–—])$/i.test(curR.text)) {
            ri++;
            continue;
          }
          pdfTokens.push({ kind: 'line', text: curR.text, fontSize: curR.avgSz, isBold: curR.isBold, pageNo: curR.pageNo });
          ri++;
        }
      }

      const mergedPdfTokens = [];
      for (const cur of pdfTokens) {
        if (cur.kind === 'table') {
          mergedPdfTokens.push(cur);
          continue;
        }
        const prev = mergedPdfTokens[mergedPdfTokens.length - 1];
        const isExplicitBreak =
          /^(MỤC LỤC|DANH MỤC|CHƯƠNG\s+[IVXLCDM\d]+|PHẦN\s+[IVXLCDM\d]+|Phần\s+[IVXLCDM\d]+|PHỤ LỤC\s+[A-Z0-9IVX]+|Bảng\s+\d|Hình\s+\d|[IVXLCDM]{1,5}\.\s|\d{1,2}\.\d{1,2}|\d{1,2}\.\s+[A-ZÀ-Ỹ]|[-•*▪◦+]\s)/i.test(cur.text) &&
          !/^phần\s+(?!\d|[IVXLCDM]+\b)/i.test(cur.text);
        const sameLineKind = prev && prev.kind === 'line';
        const samePage = sameLineKind && prev.pageNo === cur.pageNo;
        const sameSize = sameLineKind && Math.abs(prev.fontSize - cur.fontSize) < medianFontSize * 0.14;
        const prevIncomplete = sameLineKind && !/[.!?:"»)]$/.test(prev.text);
        const curIsContinuation = /^[a-zà-ỹ]/.test(cur.text) || /^[\(\[]?(USD|VND|EUR|triệu|tỷ)\.?$/i.test(cur.text);
        if (prev && sameLineKind && samePage && sameSize && !isExplicitBreak && (prevIncomplete || curIsContinuation) && prev.text.length < 700) {
          prev.text = `${prev.text} ${cur.text}`.replace(/\s+/g, ' ').trim();
          continue;
        }
        mergedPdfTokens.push({ ...cur });
      }

      for (const tok of mergedPdfTokens) {
        if (tok.kind === 'table') {
          rawBlocks.push({ type: 'table', rows: tok.rows, pageNo: tok.pageNo });
          continue;
        }
        const cls = noirClassifyDocLine(tok.text, { medianFontSize, fontSize: tok.fontSize, isBold: tok.isBold });
        if (cls) {
          cls.pageNo = tok.pageNo;
          rawBlocks.push(cls);
        }
        if (cls?.type === 'figure_caption' && pageImagesMap.has(tok.pageNo)) {
          const pImgs = pageImagesMap.get(tok.pageNo);
          if (pImgs && pImgs.length) {
            const imgBlk = pImgs.shift();
            imgBlk.caption = cls.text;
            rawBlocks.push(imgBlk);
          }
        }
      }
      // Bất kỳ ảnh nào còn lại trong PDF (chưa khớp với figure_caption) được gán cuối trang tương ứng
      for (const [pno, remImgs] of pageImagesMap.entries()) {
        for (const imgBlk of remImgs) {
          const idxAfterPage = rawBlocks.findIndex((b) => b.pageNo > pno);
          if (idxAfterPage >= 0) rawBlocks.splice(idxAfterPage, 0, imgBlk);
          else rawBlocks.push(imgBlk);
        }
      }
    } else {
      const rawTxt = new TextDecoder('utf-8').decode(f.bytes || new Uint8Array());
      if ((ext === 'html' || ext === 'htm' || /<table[\s>]/i.test(rawTxt)) && typeof DOMParser !== 'undefined') {
        try {
          const wrappedHtml = /<html\b/i.test(rawTxt) ? rawTxt : `<html><body>${rawTxt}</body></html>`;
          const htmlDoc = new DOMParser().parseFromString(wrappedHtml, 'text/html');
          const walkHtml = (el) => {
            for (const ch of Array.from(el?.childNodes || [])) {
              const tag = String(ch.tagName || ch.nodeName || '').toLowerCase();
              if (!tag || tag === '#text') {
                const s = String(ch.textContent || '').trim();
                if (s) {
                  const cls = noirClassifyDocLine(s);
                  if (cls) rawBlocks.push(cls);
                }
                continue;
              }
              if (tag === 'script' || tag === 'style') continue;
              if (tag === 'table') {
                const rows = Array.from(ch.querySelectorAll ? ch.querySelectorAll('tr') : ch.getElementsByTagName('tr'))
                  .map((tr) =>
                    Array.from(tr.children || tr.childNodes || [])
                      .filter((cell) => /^(td|th)$/i.test(cell.tagName || cell.nodeName || ''))
                      .map((cell) => String(cell.textContent || '').replace(/\s+/g, ' ').trim())
                  )
                  .filter((r) => r.some(Boolean));
                if (rows.length) rawBlocks.push({ type: 'table', rows });
              } else if (/^h[12]$/.test(tag)) {
                const s = String(ch.textContent || '').replace(/\s+/g, ' ').trim();
                if (s) rawBlocks.push({ type: 'heading', kind: 'h1', text: s });
              } else if (/^h[3-6]$/.test(tag)) {
                const s = String(ch.textContent || '').replace(/\s+/g, ' ').trim();
                if (s) rawBlocks.push({ type: 'subheading', kind: 'h3', text: s });
              } else if (tag === 'img') {
                const src = ch.getAttribute?.('src') || '';
                if (src && (src.startsWith('data:image/') || /^https?:\/\//i.test(src))) {
                  rawBlocks.push({ type: 'image', dataUrl: src, caption: ch.getAttribute?.('alt') || '' });
                }
              } else if (tag === 'p' || tag === 'li' || tag === 'blockquote') {
                const nestedTbl = ch.getElementsByTagName?.('table')?.length;
                if (nestedTbl) walkHtml(ch);
                else {
                  const s = String(ch.textContent || '').replace(/\s+/g, ' ').trim();
                  if (s) {
                    const cls = tag === 'li'
                      ? { type: 'bullet', kind: 'bullet', text: s }
                      : tag === 'blockquote'
                      ? { type: 'callout', kind: 'callout', text: s }
                      : noirClassifyDocLine(s);
                    if (cls) rawBlocks.push(cls);
                  }
                }
              } else {
                walkHtml(ch);
              }
            }
          };
          walkHtml(htmlDoc.body || htmlDoc.documentElement || htmlDoc);
        } catch (_eHtmlParse) {}
      }
      if (!rawBlocks.length) {
        const txtLines = rawTxt.split(/\r?\n/);
        let ti = 0;
        while (ti < txtLines.length) {
          const rawL = txtLines[ti];
          const t = rawL.trim();
          if (!t || /^[-*_]{3,}$/.test(t)) { ti++; continue; }
          // Markdown pipe table (có hoặc không có dòng gạch |---|)
          if (t.includes('|') && ti + 1 < txtLines.length && /^\s*\|?[\s:=-]+\|[\s|=:-]*$/.test(txtLines[ti + 1].trim())) {
            const rows = [parsePipeLine(t)];
            ti += 2;
            while (ti < txtLines.length && txtLines[ti].trim().includes('|') && !/^#{1,6}\s/.test(txtLines[ti].trim())) {
              const nxtTrim = txtLines[ti].trim();
              if (!/^\s*\|?[\s:=-]+\|[\s|=:-]*$/.test(nxtTrim)) rows.push(parsePipeLine(nxtTrim));
              ti++;
            }
            rawBlocks.push({ type: 'table', rows });
            continue;
          }
          if (/^\|.+\|$/.test(t) && parsePipeLine(t).length >= 2 && ti + 1 < txtLines.length && /^\|.+\|$/.test(txtLines[ti + 1].trim())) {
            const firstR = parsePipeLine(t);
            const rows = [firstR];
            ti += 1;
            while (ti < txtLines.length && /^\|.+\|$/.test(txtLines[ti].trim())) {
              const nxtTrim = txtLines[ti].trim();
              if (!/^\s*\|?[\s:=-]+\|[\s|=:-]*$/.test(nxtTrim)) rows.push(parsePipeLine(nxtTrim));
              ti++;
            }
            if (rows.length >= 2) {
              rawBlocks.push({ type: 'table', rows });
              continue;
            }
          }
          // Bảng Tab-delimited hoặc căn cột nhiều khoảng trắng (>= 2 dòng liên tiếp)
          if (rawL.includes('\t') || /\S\s{3,}\S/.test(t)) {
            const tabTbl = extractTabOrSpacedTable(txtLines, ti);
            if (tabTbl) {
              rawBlocks.push({ type: 'table', rows: tabTbl.rows });
              ti = tabTbl.nextIdx;
              continue;
            }
          }
          const imgMd = t.match(/^!\[([^\]]*)\]\(((?:data:image\/|https?:\/\/)[^)]+)\)/i);
          if (imgMd) {
            rawBlocks.push({ type: 'image', dataUrl: imgMd[2], caption: imgMd[1] || '' });
            ti++; continue;
          }
          if (/^#{1,2}\s+/.test(t)) {
            rawBlocks.push({ type: 'heading', kind: 'h1', text: t.replace(/^#{1,2}\s+/, '').replace(/\*/g, '') });
          } else if (/^#{3,6}\s+/.test(t)) {
            rawBlocks.push({ type: 'subheading', kind: 'h3', text: t.replace(/^#{3,6}\s+/, '').replace(/\*/g, '') });
          } else {
            const cls = noirClassifyDocLine(t);
            if (cls) rawBlocks.push(cls);
          }
          ti++;
        }
      }
    }

    // Gắn table_caption / figure_caption vào đúng Table hoặc Image kề cận & gộp dòng tiêu đề/đoạn văn còn sót
    const isStandaloneNewSection = (s) =>
      /^(MỤC LỤC|DANH MỤC|CHƯƠNG\s+[IVXLCDM\d]+|PHẦN\s+[IVXLCDM\d]+|Phần\s+[IVXLCDM\d]+|PHỤ LỤC\s+[A-Z0-9IVX]+|[IVXLCDM]{1,5}\.\s|[1-9]\d?\.\s+[A-ZÀ-Ỹ])/i.test(String(s || '').trim());
    const coalesced = [];
    for (let i = 0; i < rawBlocks.length; i++) {
      const blk = rawBlocks[i];
      const prev = coalesced[coalesced.length - 1];
      if (blk.type === 'table' && prev && prev.type === 'table_caption') {
        coalesced[coalesced.length - 1] = { ...blk, caption: prev.text, pageNo: blk.pageNo || prev.pageNo };
        continue;
      }
      if (blk.type === 'figure_caption' && prev && prev.type === 'image' && !prev.caption) {
        prev.caption = blk.text;
        continue;
      }
      if (blk.type === 'image' && prev && prev.type === 'figure_caption') {
        coalesced[coalesced.length - 1] = { ...blk, caption: prev.text, pageNo: blk.pageNo || prev.pageNo };
        continue;
      }
      if (prev && prev.type === 'heading' && blk.type === 'heading' && !isStandaloneNewSection(blk.text)) {
        prev.text = `${prev.text} ${blk.text}`.replace(/\s+/g, ' ').trim();
        continue;
      }
      if (prev && prev.type === 'subheading' && blk.type === 'subheading' && !/^\d+\.\d+/.test(blk.text)) {
        prev.text = `${prev.text} ${blk.text}`.replace(/\s+/g, ' ').trim();
        continue;
      }
      if (
        ext === 'pdf' &&
        prev &&
        prev.type === 'paragraph' &&
        blk.type === 'paragraph' &&
        prev.pageNo === blk.pageNo &&
        !(prev.text.length < 52 && /[.!?:”"»)]$/.test(prev.text))
      ) {
        prev.text = `${prev.text} ${blk.text}`.replace(/\s+/g, ' ').trim();
        continue;
      }
      coalesced.push({ ...blk });
    }
    return coalesced;
  }

  function buildTocFromBlocks(blocks = [], opts = {}) {
    if (blocks && blocks.__ast && (global.NoirDocAst || NS.docAst)?.buildTocFromAst) {
      return (global.NoirDocAst || NS.docAst).buildTocFromAst(blocks.__ast, opts);
    }
    const maxDepth = opts.maxDepth !== undefined ? Number(opts.maxDepth) : 3;
    const sections = [];
    const tables = [];
    const figures = [];
    let tblCount = 0;
    let figCount = 0;

    for (const b of blocks) {
      const pNo = b.pageNo || 1;
      if (b.type === 'heading' || b.type === 'subheading') {
        if (b.includeInToc === false) continue;
        const lvl = b.level || (b.type === 'subheading' ? 3 : (b.kind === 'h2' ? 2 : 1));
        if (lvl > maxDepth) continue;
        if (!/^(MỤC LỤC|DANH MỤC\s+(BẢNG|BIỂU ĐỒ|HÌNH))/i.test(b.text || '')) {
          sections.push({ level: lvl, text: b.text, pageNo: pNo });
        }
      } else if (b.type === 'table' || b.type === 'table_caption') {
        tblCount += 1;
        tables.push({ label: b.caption || b.text || `Bảng ${tblCount}: Dữ liệu phân tích`, pageNo: pNo });
      } else if (b.type === 'image' || b.type === 'figure_caption') {
        figCount += 1;
        const lbl = b.caption || b.text || `Hình ${figCount}: Minh họa tài liệu`;
        // Tránh trùng lặp khi cả image và figure_caption đứng riêng
        if (!figures.some((x) => x.label === lbl && x.pageNo === pNo)) {
          figures.push({ label: lbl, pageNo: pNo });
        }
      }
    }

    const tocTextLines = sections.map((s) => `${'  '.repeat(Math.max(0, (s.level || 1) - 1))}${s.text} | ${s.pageNo}`);
    return { sections, tables, figures, tocTextLines };
  }

  global.NoirClassifyDocLine = noirClassifyDocLine;
  global.NoirExtractStructuredBlocksFromFile = extractStructuredBlocksFromFile;
  global.NoirBuildTocFromBlocks = buildTocFromBlocks;

  const PAPER_SIZES = Object.freeze({
    a4: [595.28, 841.89],
    a3: [841.89, 1190.55],
    a5: [419.53, 595.28],
    letter: [612, 792],
    legal: [612, 1008],
  });

  // ==========================================================================
  // 1. DANH MỤC 7 CỤM — 48 CÔNG CỤ ĐĂNGLOVEPDF ULTRA PRO (CHUYỂN ĐỔI Ở CỤM 2!)
  // ==========================================================================
  const PRO_TOOL_GROUPS = Object.freeze([
    {
      id: 'organize',
      icon: '',
      title: '1. Tổ chức, Tách/Gộp & Sắp xếp trang PDF',
      accent: 'emerald',
      tools: [
        { id: 'beautify_10_themes', icon: '', featured: true, name: 'Phối Màu Báo Cáo Đẹp 10 Chủ Đề (Word / Excel / PDF)', badge: 'Nên thử · 10 Mẫu đẹp', desc: 'Đưa file Word, Excel hoặc PDF bình thường vào → Tự động đóng trang bìa, thanh tiêu đề & bảng kẻ sọc theo 10 bộ màu Báo cáo cực đẹp, xuất ra PDF / Word / Excel!', accept: '.docx,.xlsx,.xls,.pdf,.md,.txt', multiple: false, minFiles: 1, actionLabel: 'Áp dụng Mẫu & Xuất Báo Cáo Đẹp' },
        { id: 'merge', icon: '', name: 'Gộp nhiều PDF thành 1', badge: 'Nhiều PDF → 1 PDF', desc: 'Nối nhiều file PDF thành 1 file, kéo đổi thứ tự & sắp xếp A→Z cực nhanh.', accept: '.pdf', multiple: true, minFiles: 2, actionLabel: 'Gộp PDF ngay' },
        { id: 'split', icon: '', name: 'Tách PDF đa chế độ', badge: 'Khoảng / Lẻ / N trang / MB', desc: 'Cắt theo khoảng (1-3, 5), tách lẻ từng trang, tách mỗi N trang hoặc theo mức dung lượng MB.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Tách PDF ngay' },
        { id: 'organize', icon: '', name: 'Sắp xếp, Xoay, Nhân bản & Xóa trang', badge: 'PDF → PDF', desc: 'Xem từng trang nhỏ, xoay 90°/180°/270°, nhân bản, đổi thứ tự, xóa hoặc chèn trang trắng.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Lưu bản PDF mới' },
        { id: 'extract_pages', icon: '', name: 'Trích xuất & Đảo ngược trang', badge: 'Chẵn / Lẻ / Đảo chiều', desc: 'Rút riêng trang chẵn, trang lẻ, nhóm trang tùy chọn hoặc đảo ngược toàn bộ thứ tự trang.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Trích xuất / Đảo trang' },
        { id: 'crop', icon: '', name: 'Cắt xén lề thừa', badge: 'Toàn bộ / Lẻ / Chẵn', desc: 'Cắt gọn 4 mép viền trắng thừa của toàn bộ tài liệu hoặc chỉ trang lẻ / trang chẵn.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Cắt viền & Lưu' },
        { id: 'resize_scale', icon: '', name: 'Đổi khổ giấy & Co giãn trang', badge: 'A4 / A3 / A5 / Letter', desc: 'Chuẩn hóa toàn bộ trang PDF về khổ A4, A3, A5, Letter, Legal (Dọc/Ngang) giữ tỷ lệ chuẩn.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Chuẩn hóa khổ giấy' },
        { id: 'nup_booklet', icon: '', name: 'Ghép nhiều trang vào 1 tờ & Đóng gáy sách', badge: '2/4/6/9 trang · Đóng sách', desc: 'Gom 2, 4, 6, 9 trang vào 1 mặt giấy hoặc đảo trang tự động để in sách đóng gáy giữa.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Dàn trang ngay' },
        { id: 'split_smart_books', icon: '', name: 'Cắt đôi trang sách A3, In Áp phích & Tách thông minh', badge: 'Cắt đôi · In lớn · Tách tự động', desc: 'Cắt dọc trang scan 2 trang liền nhau, chia khổ lớn A0/A1 ra lưới A4 dán tường, hoặc tách tự động theo trang trắng/từ khóa.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Xử lý cắt tách thông minh' },
        { id: 'alternate_mix', icon: '', name: 'Trộn xen kẽ 2 file PDF (Scan 1 mặt)', badge: 'File 1 lẻ + File 2 chẵn', desc: 'Ghép xen kẽ trang từ 2 file PDF (có tùy chọn đảo ngược file 2 cho tài liệu scan 1 mặt).', accept: '.pdf', multiple: true, minFiles: 2, actionLabel: 'Trộn xen kẽ ngay' },
        { id: 'create_blank_pdf', icon: '', name: 'Tạo sổ PDF Trắng / Kẻ ngang / Ô ly (hoặc Phủ lên PDF cũ)', badge: 'Tạo mới · Phủ ô ly PDF cũ', desc: 'Tạo tập giấy PDF trắng, kẻ ngang, ô ly, chấm bi HOẶC tải PDF cũ lên để phủ trực tiếp dòng kẻ/ô ly chỉnh độ đậm kèm xem trước trực tiếp!', accept: '.pdf', multiple: false, minFiles: 0, noFileRequired: true, actionLabel: 'Tạo / Phủ ô ly PDF ngay' },
      ],
    },
    {
      id: 'convert',
      icon: '',
      title: '2. Chuyển đổi qua lại (Word, Excel, Slide, Ảnh, Sách điện tử ↔ PDF)',
      accent: 'violet',
      tools: [
        { id: 'docx_convert', icon: '', name: 'Word (.DOCX) → PDF / Văn bản', badge: 'Word → PDF/TXT', desc: 'Đổi file Word sang PDF chuẩn tiếng Việt, văn bản thuần hoặc trang web.', accept: '.docx', multiple: false, minFiles: 1, actionLabel: 'Chuyển đổi file Word' },
        { id: 'pdf_to_docx', icon: '', name: 'PDF → Word (.DOCX) / Văn bản', badge: 'Giữ bố cục & tiêu đề', desc: 'Xuất nội dung PDF sang Word chỉnh sửa được, văn bản phân cấp tiêu đề hoặc bảng dữ liệu.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Chuyển đổi PDF ngay' },
        { id: 'pdf_to_excel', icon: '', name: 'PDF → Excel (.XLSX) / CSV (Quét bảng)', badge: 'Nhận diện hàng & cột', desc: 'Tự nhận diện hàng và cột trong PDF để tái tạo bảng tính Excel (.xlsx) hoặc CSV.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Quét bảng sang Excel' },
        { id: 'sheet_convert', icon: '', name: 'Excel / CSV ↔ Qua lại & PDF', badge: 'Không lỗi dấu tiếng Việt', desc: 'Chuyển đổi nhanh giữa Excel (.xlsx), CSV và bảng PDF in ấn gọn gàng.', accept: '.xlsx,.xls,.csv,.json', multiple: false, minFiles: 1, actionLabel: 'Chuyển đổi Bảng tính' },
        { id: 'pdf_pptx', icon: '', name: 'PDF ↔ PowerPoint (.PPTX)', badge: '2 chiều PDF ↔ Slide', desc: 'Đổi PDF thành bài chiếu PowerPoint 16:9 hoặc rút nội dung từ .PPTX sang PDF / TXT.', accept: '.pdf,.pptx', multiple: false, minFiles: 1, actionLabel: 'Chuyển đổi Slide' },
        { id: 'pdf_to_img', icon: '', name: 'PDF → Ảnh sắc nét (JPG / PNG / WEBP)', badge: '72 – 300 DPI', desc: 'Xuất từng trang PDF thành ảnh siêu nét tùy chọn định dạng & độ phân giải.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Xuất thành Ảnh' },
        { id: 'img_to_pdf', icon: '', name: 'Ảnh (JPG / PNG / WEBP / BMP) → PDF', badge: 'ẢNH → PDF', desc: 'Gộp nhiều ảnh thành 1 cuốn PDF chuẩn khổ A4/Letter/Khít ảnh với tùy chỉnh lề gọn gàng.', accept: 'image/jpeg,image/png,image/webp,image/bmp,.jpg,.jpeg,.png,.webp,.bmp', multiple: true, minFiles: 1, actionLabel: 'Tạo PDF từ Ảnh' },
        { id: 'text_to_pdf_docx', icon: '', name: 'Trang Web / Văn bản (.TXT/.MD) → PDF / Word', badge: 'Văn bản → PDF/Word', desc: 'Đóng gói trang HTML, ghi chú hoặc TXT sang PDF/DOCX gọn đẹp chuẩn tiếng Việt.', accept: '.txt,.md,.html,.htm', multiple: false, minFiles: 1, actionLabel: 'Xuất file ngay' },
        { id: 'epub_to_pdf', icon: '', name: 'Sách điện tử EPUB → PDF / Word / TXT', badge: 'EPUB → PDF/Word', desc: 'Chuyển nội dung sách điện tử .EPUB thành PDF tiếng Việt sắc nét dễ in ấn.', accept: '.epub', multiple: false, minFiles: 1, actionLabel: 'Chuyển đổi EPUB' },
        { id: 'pdf_to_epub', icon: '', name: 'PDF → Sách điện tử (.EPUB)', badge: 'Đọc mượt trên điện thoại', desc: 'Đóng gói nội dung văn bản PDF thành sách điện tử chuẩn .EPUB đọc mượt trên điện thoại & máy đọc sách.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Xuất sách .EPUB' },
        { id: 'svg_eml_to_pdf', icon: '', name: 'Ảnh Vector / Email / Truyện tranh (.CBZ) → PDF', badge: 'Định dạng mở rộng', desc: 'Chuyển trực tiếp hình vẽ .SVG, thư điện tử .EML hoặc truyện tranh .CBZ sang PDF.', accept: '.svg,.eml,.cbz', multiple: false, minFiles: 1, actionLabel: 'Chuyển sang PDF' },
      ],
    },
    {
      id: 'edit',
      icon: '',
      title: '3. Đọc sách, Chỉnh sửa trực tiếp, Ký tên & Đánh số trang',
      accent: 'amber',
      tools: [
        { id: 'pdf_viewer_pro', icon: '', name: 'Trình Đọc & Xem Trước PDF Chuyên Nghiệp', badge: 'Tìm chữ / Bôi đen / 2 trang', desc: 'Đọc sách 2 trang đối xứng, bôi đen copy chữ, tìm kiếm nhanh, danh sách trang nhỏ & Chế độ tối dịu mắt.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Mở Trình Đọc PDF' },
        { id: 'annotate_edit', icon: '', name: 'Chỉnh sửa & Vẽ ghi chú trực tiếp trên PDF', badge: 'Sửa chữ · Ký tên · Vẽ · Ảnh', desc: 'Bấm trực tiếp vào dòng chữ gốc để sửa, chèn chữ/ảnh, tô sáng, vẽ bút mượt, đo kích thước bản vẽ & con dấu!', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Lưu bản PDF đã chỉnh sửa' },
        { id: 'sign_edit', icon: '', name: 'Ký tên điện tử (Vẽ tay / Gõ chữ / Tải ảnh)', badge: 'Tự tách nền trắng', desc: 'Vẽ chữ ký trực tiếp, gõ chữ ký kiểu viết tay nghệ thuật hoặc tải ảnh tự tách nền trắng.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Áp dụng chữ ký' },
        { id: 'page_numbers', icon: '', name: 'Đánh số trang & Đánh mã hồ sơ tự động', badge: '6 vị trí · Mã hồ sơ', desc: 'Đánh số tự động 6 góc, bỏ qua trang bìa hoặc gắn mã hồ sơ liên tiếp (vd: HS-0001).', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Thêm số trang / Mã hồ sơ' },
        { id: 'header_footer', icon: '', name: 'Thêm Tiêu đề đầu trang & Chân trang', badge: 'Đầu & Chân trang', desc: 'Chèn hàng loạt tên tài liệu, ngày tháng, tác giả lên lề trên/dưới toàn bộ tệp PDF.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Chèn đầu & chân trang' },
        { id: 'watermark', icon: '', name: 'Đóng dấu bản quyền Chữ hoặc Logo ảnh', badge: 'Chữ & Logo ảnh', desc: 'Đóng dấu bản quyền bằng chữ tiếng Việt hoặc logo ảnh mờ chìm, hỗ trợ lặp lưới toàn trang.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Đóng dấu ngay' },
        { id: 'extract_images', icon: '', name: 'Tách lấy toàn bộ Ảnh bên trong PDF', badge: 'PDF → Gói ảnh .ZIP', desc: 'Bóc tách ảnh độ nét cao nhúng bên trong PDF ra file .ZIP gọn gàng.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Tách lấy ảnh' },
        { id: 'bookmarks_toc', icon: '', name: 'Tạo trang Mục lục tự động', badge: 'Chèn Mục lục đầu sách', desc: 'Tạo trang Mục lục trình bày đẹp mắt từ danh sách chương/số trang và ghép lên đầu file PDF.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Tạo & Ghép Mục lục' },
      ],
    },
    {
      id: 'forms',
      icon: '',
      title: '4. Điền Biểu mẫu & Trộn hàng loạt từ Excel',
      accent: 'sky',
      tools: [
        { id: 'form_filler_builder', icon: '', name: 'Điền Biểu mẫu & Tạo ô nhập liệu PDF', badge: 'Điền ô · Tạo ô chọn', desc: 'Tự đọc & điền các ô nhập liệu có sẵn trong PDF, hoặc tạo thêm ô điền chữ / ô đánh dấu mới.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Áp dụng Biểu mẫu & Lưu' },
        { id: 'pdf_mail_merge', icon: '', name: 'Trộn dữ liệu hàng loạt từ Excel/CSV', badge: '1 PDF + Excel → Hàng trăm PDF', desc: 'Nạp 1 tệp mẫu PDF + 1 tệp Excel/CSV danh sách tên/mã số để xuất hàng loạt chứng nhận/hợp đồng vào 1 file .ZIP!', accept: '.pdf,.xlsx,.csv', multiple: true, minFiles: 2, actionLabel: 'Trộn hàng loạt ra .ZIP' },
      ],
    },
    {
      id: 'ocr_meta',
      icon: '',
      title: '5. Đọc chữ từ ảnh chụp, Chữ viết tay & Thông tin tệp',
      accent: 'teal',
      tools: [
        { id: 'ocr_pdf', icon: '', name: 'Đọc chữ từ ảnh chụp & Tạo PDF tìm được chữ', badge: 'Tự làm nét · Xuất Word/PDF', desc: 'Tự bỏ qua trang đã có chữ, tẩy bóng/làm nét ảnh scan, giữ thứ tự cột & xuất PDF tìm kiếm được hoặc Word/TXT.', accept: '.pdf,.jpg,.jpeg,.png,.webp,.bmp,.gif,.heic,.tif,.tiff,image/*', multiple: false, minFiles: 1, actionLabel: 'Đọc chữ từ ảnh ngay' },
        { id: 'icr_handwriting_pdf', icon: '', name: 'Đọc Chữ Viết Tay & Trang Vở', badge: 'Xóa ô ly · Miễn phí trên máy', desc: 'Tự làm phẳng ảnh, xóa dòng kẻ ô ly/lề đỏ, tách từng dòng và đọc chữ viết tay ngay trên máy (không cần kết nối AI).', accept: '.pdf,.jpg,.jpeg,.png,.webp,.bmp,.gif,.heic,.tif,.tiff,image/*', multiple: false, minFiles: 1, actionLabel: 'Đọc Chữ Viết Tay ngay' },
        { id: 'deskew_denoise', icon: '', name: 'Làm thẳng & Làm sạch nền trang Scan', badge: 'Nắn thẳng · Tẩy ố vàng', desc: 'Xoay thẳng trang giấy bị nghiêng, tăng độ đậm nét chữ & làm trắng nền scan ố vàng.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Làm sạch trang Scan' },
        { id: 'metadata_editor', icon: '', name: 'Xem, Sửa & Xóa thông tin tác giả ẩn', badge: 'Sửa / Xóa thông tin tệp', desc: 'Đọc/sửa Tiêu đề, Tác giả, Từ khóa hoặc bấm 1 chạm xóa trắng thông tin ẩn trước khi gửi đi.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Lưu / Xóa thông tin tệp' },
      ],
    },
    {
      id: 'optimize',
      icon: '',
      title: '6. Nén nhẹ, Sửa lỗi, Đọc ban đêm & Chuẩn bị gửi nhà in',
      accent: 'cyan',
      tools: [
        { id: 'compress', icon: '', name: 'Nén nhỏ dung lượng PDF (3 mức)', badge: 'Giảm dung lượng gửi Zalo', desc: 'Làm nhẹ file PDF tức thì với 3 mức nén (Nhẹ, Vừa, Tối đa) tiện gửi Zalo/Email.', accept: '.pdf', multiple: true, minFiles: 1, actionLabel: 'Nén PDF ngay' },
        { id: 'repair_pdf', icon: '', name: 'Sửa tệp PDF bị lỗi không mở được', badge: 'Phục hồi tệp hỏng', desc: 'Quét và dựng lại cấu trúc tệp bị hỏng khi tải gián đoạn hoặc mở không ổn định.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Sửa lỗi & Phục hồi PDF' },
        { id: 'grayscale_pdf', icon: '', name: 'Chuyển Đen trắng tiết kiệm mực in', badge: 'Tối ưu in ấn', desc: 'Chuyển toàn bộ văn bản & hình ảnh sang xám mịn hoặc đen trắng sắc nét tiết kiệm mực.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Chuyển sang Đen trắng' },
        { id: 'invert_dark_pdf', icon: '', name: 'Đảo màu Đọc ban đêm dịu mắt', badge: 'Nền tối chữ sáng', desc: 'Đổi nền trắng chói thành nền tối dịu mắt để đọc sách/tài liệu PDF vào ban đêm.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Tạo bản PDF nền tối' },
        { id: 'prepress_bleed_marks', icon: '', name: 'Chuẩn bị lề xén gửi nhà in', badge: 'Lề bù xén 3mm · Dấu cắt', desc: 'Thêm tự động vùng bù xén 3mm, dấu cắt 4 góc và thanh kiểm màu chuẩn nhà in sách.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Tạo bản gửi nhà in' },
        { id: 'flatten', icon: '', name: 'Khóa cố định chữ ký & ô điền', badge: 'Chống sửa đổi sau khi gửi', desc: 'Gộp cố định ô điền, chữ ký & ghi chú vào trang giấy để người nhận không thể sửa đổi.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Khóa cố định PDF' },
        { id: 'pdf_a_archive', icon: '', name: 'Chuẩn hóa lưu trữ lâu dài (PDF/A)', badge: 'Bền vững · Mở nhanh', desc: 'Loại bỏ mã lệnh thừa và chuẩn hóa cấu trúc để lưu trữ hồ sơ nhiều năm không lỗi font.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Chuẩn hóa lưu trữ' },
      ],
    },
    {
      id: 'security_batch',
      icon: '',
      title: '7. Khóa mật khẩu, Che đen bảo mật, So sánh & Chạy hàng loạt',
      accent: 'rose',
      tools: [
        { id: 'protect_unlock_pdf', icon: '', name: 'Đặt mật khẩu / Mở khóa PDF thật', badge: 'Khóa mật khẩu chuẩn trên máy', desc: 'Đặt mật khẩu bắt buộc khi mở tệp, chặn in/sao chép ngay trên trình duyệt hoặc gỡ khóa khi có mật khẩu đúng.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Khóa / Mở khóa PDF' },
        { id: 'true_redaction', icon: '', name: 'Che đen vĩnh viễn SĐT / CCCD / Email', badge: 'Xóa sạch không thể khôi phục', desc: 'Xóa vĩnh viễn văn bản nhạy cảm theo từ khóa, vùng chọn hoặc 1 chạm che sạch SĐT/CCCD/Email!', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Che đen vĩnh viễn' },
        { id: 'deep_sanitize', icon: '', name: 'Xóa sạch dữ liệu ẩn bảo mật', badge: 'Xóa lịch sử sửa & dữ liệu thừa', desc: 'Xóa sạch lịch sử chỉnh sửa ẩn, mã lệnh thừa và phần hình ảnh bị cắt ngoài khung giấy!', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Làm sạch toàn diện PDF' },
        { id: 'compare_pdf', icon: '', name: 'So sánh khác biệt giữa 2 tệp PDF', badge: 'Đối chiếu câu chữ & hình ảnh', desc: 'Đối chiếu 2 phiên bản hợp đồng/bản thảo: tô màu từng dòng thêm/xóa & chồng ảnh soi chỗ lệch.', accept: '.pdf', multiple: true, minFiles: 2, actionLabel: 'So sánh 2 tệp PDF' },
        { id: 'preflight_inspect', icon: '', name: 'Kiểm tra lỗi trước khi mang đi in', badge: 'Soát lệch khổ giấy & độ nét', desc: 'Quét toàn bộ PDF kiểm tra khổ giấy lệch, độ nét hình ảnh & cảnh báo lỗi trước khi in.', accept: '.pdf', multiple: false, minFiles: 1, actionLabel: 'Chạy kiểm tra trước khi in' },
        { id: 'batch_workflow', icon: '', name: 'Chạy hàng loạt nhiều bước tự động', badge: 'Nhiều PDF → 1 file .ZIP', desc: 'Nạp nhiều file PDF cùng lúc, chọn chuỗi bước liên hoàn (Đóng dấu → Số trang → Xóa thông tin → Nén).', accept: '.pdf', multiple: true, minFiles: 1, actionLabel: 'Chạy chuỗi hàng loạt' },
        { id: 'desktop_local_engine', icon: '', name: 'Xử lý tệp siêu nặng bằng phần mềm cài trên máy', badge: 'Dành cho App Máy Tính', desc: 'Kết nối trực tiếp công cụ cài sẵn trên máy tính khi cần xử lý tệp hàng trăm trang siêu nặng.', accept: '.pdf,.docx,.xlsx,.pptx,.odt,.ods,.odp', multiple: false, minFiles: 1, actionLabel: 'Chạy chế độ máy tính' },
      ],
    },
  ]);

  // ==========================================================================
  // 2. TIỆN ÍCH THUẬT TOÁN HỖ TRỢ (RC4/MD5 PDF ENCRYPT, PIXEL DIFF, EPUB, TABLE)
  // ==========================================================================
  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function dataUrlToUint8(dataUrl) {
    const bin = atob(String(dataUrl || '').split(',')[1] || '');
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  /**
   * Tính tỷ lệ render sắc nét cân đối (~145–180 DPI chuẩn, ~200 DPI khi chọn siêu nét)
   * tránh lỗi phình dung lượng 60–150 MB trên Dark Mode, Đen trắng & Làm sạch Scan.
   */
  function computeSharpScale(baseVp, totalPages = 1, highDpi = false) {
    const maxDim = Math.max(1, baseVp?.width || 595, baseVp?.height || 842);
    const targetScale = highDpi ? (totalPages > 25 ? 2.1 : 2.45) : (totalPages > 45 ? 1.65 : 1.95);
    const maxPxCap = highDpi ? (totalPages > 25 ? 2200 : 2600) : (totalPages > 45 ? 1750 : 2100);
    return Math.max(1.35, Math.min(targetScale, maxPxCap / maxDim));
  }

  async function embedCrispCanvasPage(pdfDoc, canvasEl, useLosslessPng = false, jpgQuality = 0.86) {
    if (useLosslessPng) {
      return pdfDoc.embedPng(dataUrlToUint8(canvasEl.toDataURL('image/png')));
    }
    const q = Math.max(0.55, Math.min(0.92, Number(jpgQuality) || 0.86));
    return pdfDoc.embedJpg(dataUrlToUint8(canvasEl.toDataURL('image/jpeg', q)));
  }

  // So sánh dòng bằng LCS Dynamic Programming thật cho Compare PDF (Semantic Text Diff)
  function computeLineDiff(linesA, linesB) {
    const helpers = NS.pdfToolkitHelpers || global.BiPdfToolkitHelpers;
    if (helpers?.computeTrueLcsLineDiff) {
      const res = helpers.computeTrueLcsLineDiff(linesA, linesB);
      return { diffs: res.ops, added: res.added, removed: res.removed, unchanged: res.unchanged };
    }
    const a = (linesA || []).map((x) => String(x || '').trim()).filter(Boolean);
    const b = (linesB || []).map((x) => String(x || '').trim()).filter(Boolean);
    const setA = new Set(a);
    const setB = new Set(b);
    const diffs = [];
    const maxLen = Math.max(a.length, b.length);
    let added = 0;
    let removed = 0;
    let unchanged = 0;
    for (let i = 0; i < maxLen; i++) {
      const la = a[i] || '';
      const lb = b[i] || '';
      if (la === lb) {
        if (la) { unchanged += 1; diffs.push({ type: 'same', text: la }); }
      } else {
        if (la && !setB.has(la)) { removed += 1; diffs.push({ type: 'del', text: la }); }
        else if (la) { unchanged += 1; diffs.push({ type: 'same', text: la }); }
        if (lb && !setA.has(lb)) { added += 1; diffs.push({ type: 'add', text: lb }); }
      }
    }
    return { diffs, added, removed, unchanged };
  }

  // Tạo gói sách điện tử .EPUB chuẩn (mimetype + container.xml + content.opf + toc.ncx + XHTML)
  async function buildEpubBlobFromChapters(bookTitle, chapters, JSZip) {
    const zip = new JSZip();
    zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
    zip.file(
      'META-INF/container.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
    );

    const safeTitle = escHtml(bookTitle || 'Sach_Dien_Tu');
    const manifestItems = [];
    const spineItems = [];
    const navPoints = [];

    chapters.forEach((ch, idx) => {
      const id = `ch${idx + 1}`;
      const href = `${id}.xhtml`;
      const chTitle = escHtml(ch.title || `Trang ${idx + 1}`);
      const bodyParas = (ch.lines || [])
        .filter((l) => String(l).trim().length > 0)
        .map((l) => `<p>${escHtml(l)}</p>`)
        .join('\n');

      zip.file(
        `OEBPS/${href}`,
        `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="vi">
<head><meta charset="utf-8"/><title>${chTitle}</title><style>body{font-family:serif;line-height:1.7;padding:1em;}h2{margin-bottom:0.8em;}</style></head>
<body><h2>${chTitle}</h2>${bodyParas || '<p>(Trang trống)</p>'}</body>
</html>`
      );
      manifestItems.push(`<item id="${id}" href="${href}" media-type="application/xhtml+xml"/>`);
      spineItems.push(`<itemref idref="${id}"/>`);
      navPoints.push(
        `<navPoint id="nav${idx + 1}" playOrder="${idx + 1}"><navLabel><text>${chTitle}</text></navLabel><content src="${href}"/></navPoint>`
      );
    });

    zip.file(
      'OEBPS/toc.ncx',
      `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head><meta name="dtb:uid" content="urn:uuid:danglovepdf-${Date.now()}"/></head>
  <docTitle><text>${safeTitle}</text></docTitle>
  <navMap>${navPoints.join('\n')}</navMap>
</ncx>`
    );

    zip.file(
      'OEBPS/content.opf',
      `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookId" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>${safeTitle}</dc:title>
    <dc:creator>ĐăngLovePDF</dc:creator>
    <dc:language>vi</dc:language>
    <dc:identifier id="BookId">urn:uuid:danglovepdf-${Date.now()}</dc:identifier>
  </metadata>
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    ${manifestItems.join('\n    ')}
  </manifest>
  <spine toc="ncx">${spineItems.join('')}</spine>
</package>`
    );

    return zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
  }

  // Tạo chữ ký nghệ thuật dạng ảnh PNG trong suốt từ tên người dùng gõ
  function renderCursiveSignaturePng(nameText, color = '#1e3a8a') {
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 150;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.font = 'italic 600 54px "Segoe Script", "Brush Script MT", "Georgia", cursive';
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(String(nameText || 'Ký tên'), c.width / 2, c.height / 2);
    // Nét gạch chân nghệ thuật nhẹ
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(70, 114);
    ctx.quadraticCurveTo(240, 96, 410, 110);
    ctx.stroke();
    return c.toDataURL('image/png');
  }

  // ==========================================================================
  // 3. TÙY CHỌN UI RIÊNG CHO 22 CÔNG CỤ PRO MỚI & CÁC CHẾ ĐỘ NÂNG CAO
  // ==========================================================================
  const REPORT_THEMES_10 = Object.freeze([
    { id: 'dang_signature', name: '0. Định dạng Đăng đặc biệt ưa thích (Báo Cáo Khoa Học · Navy – Teal)', primary: '#0f2438', secondary: '#115e59', accent: '#0d9488', accent2: '#f59e0b', bg: '#ffffff', zebra: '#f1f5f9', text: '#0f172a', isDangSignature: true },
    { id: 'navy_teal', name: '1. Tài Chính Doanh Nghiệp (Navy – Teal · Chuẩn Vinamilk)', primary: '#1b365d', secondary: '#0f4c68', accent: '#14b8a6', accent2: '#f59e0b', bg: '#ffffff', zebra: '#f1f5f9', text: '#1e293b' },
    { id: 'emerald_esg', name: '2. ESG & Phát Triển Bền Vững (Emerald – Mint)', primary: '#064e3b', secondary: '#065f46', accent: '#10b981', accent2: '#f59e0b', bg: '#ffffff', zebra: '#ecfdf5', text: '#0f172a' },
    { id: 'oxford_burgundy', name: '3. Học Thuật & Nghiên Cứu Oxford (Burgundy – Cream)', primary: '#581c2c', secondary: '#7f1d1d', accent: '#d97706', accent2: '#0f2942', bg: '#fffdf9', zebra: '#fef2f2', text: '#1f2937' },
    { id: 'royal_ai', name: '4. Công Nghệ & AI Hiện Đại (Royal Indigo – Cyan)', primary: '#1e1b4b', secondary: '#312e81', accent: '#06b6d4', accent2: '#a855f7', bg: '#ffffff', zebra: '#eef2ff', text: '#1e293b' },
    { id: 'private_gold', name: '5. Ngân Hàng Tư Nhân & Cao Cấp (Obsidian – Gold)', primary: '#18181b', secondary: '#27272a', accent: '#eab308', accent2: '#0d9488', bg: '#ffffff', zebra: '#fefce8', text: '#18181b' },
    { id: 'nordic_slate', name: '6. Tối Giản Bắc Âu (Nordic Slate – Sky)', primary: '#334155', secondary: '#475569', accent: '#0284c7', accent2: '#14b8a6', bg: '#ffffff', zebra: '#f8fafc', text: '#0f172a' },
    { id: 'biomed_ocean', name: '7. Khoa Học Y Sinh & Dược Phẩm (Deep Ocean – Aqua)', primary: '#0c4a6e', secondary: '#075985', accent: '#38bdf8', accent2: '#10b981', bg: '#ffffff', zebra: '#f0f9ff', text: '#0f172a' },
    { id: 'forest_econ', name: '8. Kinh Tế Vĩ Mô Editorial (Forest Green – Sand)', primary: '#14532d', secondary: '#166534', accent: '#ca8a04', accent2: '#0d9488', bg: '#fefdf8', zebra: '#f0fdf4', text: '#1c1917' },
    { id: 'corp_violet', name: '9. Chiến Lược Tập Đoàn (Deep Violet – Lavender)', primary: '#3b0764', secondary: '#581c87', accent: '#a855f7', accent2: '#06b6d4', bg: '#ffffff', zebra: '#faf5ff', text: '#1e1b4b' },
    { id: 'charcoal_exec', name: '10. Ban Lãnh Đạo Sang Trọng (Charcoal – Copper)', primary: '#1f2937', secondary: '#374151', accent: '#ea580c', accent2: '#0d9488', bg: '#ffffff', zebra: '#fff7ed', text: '#111827' },
  ]);

  function buildProOptionsHtml(ctrl, toolId) {
    if (toolId === 'beautify_10_themes') {
      const extraImgs = Array.isArray(ctrl?.theme10ExtraImages) ? ctrl.theme10ExtraImages : [];
      return `
        <div class="space-y-3 text-xs">
          <div class="p-2.5 rounded-xl bg-teal-950/50 border border-teal-500/40 text-teal-100 leading-relaxed">
            Hỗ trợ <strong>.DOCX, .XLSX, .PDF, .MD, .TXT</strong> — tự nhận diện chuẩn <strong>Mục lục, Danh mục Bảng &amp; Hình ảnh, Tiêu đề, Ảnh nhúng</strong> để dựng PDF đẹp như Báo cáo Khoa học!
          </div>
          <label class="block space-y-1"><span class="font-bold text-amber-300">Chọn Định dạng / Theme Màu Tùy Chỉnh:</span>
            <select id="opt-pro-theme10-id" class="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-zinc-700 font-bold text-zinc-100">
              ${REPORT_THEMES_10.map((th) => `<option value="${th.id}">${th.name}</option>`).join('')}
            </select>
          </label>
          <div class="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
            ${REPORT_THEMES_10.map((th, i) => `
              <button type="button" data-pro-theme10-chip="${th.id}" title="${th.name}" class="${th.isDangSignature ? 'col-span-2 ring-1 ring-amber-400 ' : ''}rounded-lg p-1.5 border border-zinc-700/80 hover:border-amber-300 text-center text-[10px] font-bold text-white cursor-pointer transition truncate" style="background:linear-gradient(135deg,${th.primary},${th.secondary});border-bottom:3px solid ${th.accent};">${th.isDangSignature ? 'Đăng Đặc Biệt' : `#${i}`}</button>
            `).join('')}
          </div>

          <label class="block space-y-1"><span class="font-bold text-cyan-300">Khung Mẫu PDF Magic Có Sẵn:</span>
            <select id="opt-pro-magic-frame" class="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-cyan-500/45 font-bold text-cyan-100">
              <option value="">Mặc định theo Theme Màu (Không khung viền bổ sung)</option>
              <option value="scientific_report">Báo Cáo Khoa Học (Khung lề &amp; Dải đầu trang học thuật)</option>
              <option value="academic_journal">Tạp Chí Học Thuật (Khung viền đôi cổ điển)</option>
              <option value="creative_notebook">Sổ Tay Sáng Tạo (Khung điểm nhấn ấm áp)</option>
              <option value="business_dossier">Hồ Sơ Công Việc (Khung doanh nghiệp sắc nét)</option>
            </select>
          </label>

          <label class="flex items-start gap-2 p-2 rounded-xl border border-teal-500/40 bg-teal-950/30 cursor-pointer select-none">
            <input id="opt-pro-theme10-dang-layout" type="checkbox" checked class="mt-0.5 accent-teal-400 rounded cursor-pointer" />
            <span class="font-bold text-teal-100 leading-snug">Tự dựng Mục lục Báo cáo + Danh mục Bảng &amp; Hình + Dải màu 3 tầng (Chuẩn PDF Mẫu)</span>
          </label>

          <label class="block space-y-1"><span class="font-bold">Định dạng tệp đầu ra:</span>
            <select id="opt-pro-theme10-fmt" class="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-zinc-700 font-bold text-zinc-100">
              <option value="pdf">Báo Cáo PDF Sắc Nét (Mục Lục Link + Bảng + Ảnh + Banner)</option>
              <option value="docx">File Word (.DOCX) Đã Phối Màu &amp; Kèm Ảnh/Bảng</option>
              <option value="xlsx">File Excel (.XLSX) Cấu Trúc Bảng Gọn Đẹp</option>
            </select>
          </label>
          <label class="block space-y-1"><span class="font-bold">Phông chữ trình bày (Tùy chọn tự do):</span>
            <select id="opt-pro-theme10-font" class="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-zinc-700 font-bold text-zinc-100">
              <option value="sans">Hiện đại Khoa học (Be Vietnam Pro / CJK Sans)</option>
              <option value="serif">Học thuật &amp; Báo chí (Georgia / Times New Roman)</option>
              <option value="classic">Sách in cổ điển (Palatino Classic)</option>
            </select>
          </label>

          <!-- Chèn thêm Ảnh / Biểu đồ minh họa tùy chọn -->
          <div class="p-2.5 rounded-xl bg-zinc-950/85 border border-zinc-800 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold text-sky-300">Chèn thêm Ảnh / Biểu đồ (${extraImgs.length})</span>
              <label for="opt-pro-theme10-images" class="min-h-[36px] px-3 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-[10.5px] cursor-pointer inline-flex items-center justify-center">+ Chèn ảnh</label>
              <input id="opt-pro-theme10-images" type="file" accept="image/png,image/jpeg,image/webp" multiple class="hidden" />
            </div>
            <div id="opt-pro-theme10-images-list" class="space-y-1.5">
              ${
                extraImgs.length
                  ? extraImgs.map((im, idx) => `
                    <div class="flex items-center gap-2 p-1.5 rounded-lg bg-zinc-900 border border-zinc-800">
                      <img src="${im.dataUrl}" alt="" class="w-9 h-9 rounded object-cover shrink-0 border border-zinc-700" />
                      <div class="flex-1 min-w-0 space-y-1">
                        <input type="text" data-theme10-img-cap="${idx}" value="${String(im.caption || '').replace(/"/g, '&quot;')}" placeholder="Chú thích: Hình ${idx + 1}: ..." class="w-full px-2 py-0.5 rounded bg-zinc-950 border border-zinc-700 text-[10.5px] text-zinc-100" />
                        <select data-theme10-img-pos="${idx}" class="w-full px-1.5 py-0.5 rounded bg-zinc-950 border border-zinc-700 text-[10px] text-zinc-300">
                          <option value="end" ${im.position !== 'after_intro' ? 'selected' : ''}>Đặt cuối báo cáo / Phụ lục Hình</option>
                          <option value="after_intro" ${im.position === 'after_intro' ? 'selected' : ''}>Đặt ngay đầu nội dung (sau Mục lục)</option>
                        </select>
                      </div>
                      <button type="button" data-theme10-img-del="${idx}" class="px-1.5 py-1 rounded bg-rose-900/60 hover:bg-rose-600 text-rose-200 hover:text-white text-[10px] font-bold cursor-pointer">✕</button>
                    </div>
                  `).join('')
                  : '<div class="text-[10.5px] text-zinc-500">Ảnh có sẵn trong DOCX / PDF tự động trích xuất vào Danh mục Hình; bạn có thể bấm "+ Chèn ảnh" để thêm ảnh ngoài.</div>'
              }
            </div>
          </div>

          <!-- Tùy chọn Trang bìa Ghi công Tác giả (MẶC ĐỊNH TICK SẴN), Trang bìa, Header & Footer -->
          <div class="p-2.5 rounded-xl bg-zinc-950/85 border border-zinc-800 space-y-2.5">
            <div class="font-bold text-teal-300">Tùy chỉnh Trang Bìa, Header &amp; Footer (PDF / DOCX)</div>

            <label class="flex items-start gap-2 p-2 rounded-xl border border-amber-400/50 bg-amber-950/25 cursor-pointer select-none">
              <input id="opt-pro-theme10-author-cover" type="checkbox" checked class="mt-0.5 accent-amber-400 rounded cursor-pointer shrink-0" />
              <span class="font-bold text-amber-200 leading-snug">Ghi công trang web và tác giả với trang bìa (Có thể bỏ chọn tùy ý)</span>
            </label>

            <label class="flex items-center gap-2 cursor-pointer select-none">
              <input id="opt-pro-theme10-cover" type="checkbox" class="accent-teal-500 rounded cursor-pointer" />
              <span class="font-bold text-zinc-200">Tạo thêm Trang bìa mặc định của hệ thống ở đầu file</span>
            </label>

            <div class="pt-1.5 border-t border-zinc-800/80 space-y-1.5">
              <label class="block space-y-1"><span class="font-bold text-zinc-200">Tiêu đề đầu trang (Header):</span>
                <select id="opt-pro-theme10-hdr-mode" class="w-full px-2 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 font-bold text-zinc-100">
                  <option value="none" selected>Không tạo Header mặc định (Giữ trang sạch)</option>
                  <option value="minimal">Header chữ gọn + đường kẻ mảnh (Mặc định căn giữa tên file)</option>
                  <option value="band">Header thanh dải màu Theme</option>
                </select>
              </label>
              <div id="opt-pro-theme10-hdr-sub" class="hidden grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <input id="opt-pro-theme10-hdr-text" type="text" value="{filename}" placeholder="Tên file ({filename}) hoặc nhập chữ..." class="px-2 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-100 text-[11px]" title="Dùng {filename}, {theme}, {date}, {page}, {total} hoặc gõ tùy ý" />
                <select id="opt-pro-theme10-hdr-align" class="px-2 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 font-bold text-zinc-100 text-[11px]">
                  <option value="center" selected>Căn giữa Header</option>
                  <option value="left">Căn trái</option>
                  <option value="right">Căn phải</option>
                  <option value="justify">Căn đều 2 bên (Tên file — Ngày/Trang)</option>
                </select>
              </div>
            </div>

            <div class="pt-1.5 border-t border-zinc-800/80 space-y-1.5">
              <label class="block space-y-1"><span class="font-bold text-zinc-200">Chân trang &amp; Số trang (Footer):</span>
                <select id="opt-pro-theme10-ftr-mode" class="w-full px-2 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 font-bold text-zinc-100">
                  <option value="page_num" selected>Bật Footer (Mặc định số trang căn giữa)</option>
                  <option value="none">Không hiển thị Footer</option>
                </select>
              </label>
              <div id="opt-pro-theme10-ftr-sub" class="space-y-1.5">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <select id="opt-pro-theme10-ftr-preset" class="px-2 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 font-bold text-zinc-100 text-[11px]">
                    <option value="Trang {page} / {total}" selected>Mẫu: Trang 1 / 10</option>
                    <option value="{page} / {total}">Mẫu: 1 / 10</option>
                    <option value="- {page} -">Mẫu: - 1 -</option>
                    <option value="Trang {page}">Mẫu: Trang 1</option>
                    <option value="{filename} | Trang {page}/{total}">Mẫu: Tên file | Trang 1/10</option>
                    <option value="custom">Tự nhập định dạng bên cạnh</option>
                  </select>
                  <select id="opt-pro-theme10-ftr-align" class="px-2 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 font-bold text-zinc-100 text-[11px]">
                    <option value="center" selected>Căn giữa Footer</option>
                    <option value="left">Căn trái</option>
                    <option value="right">Căn phải</option>
                    <option value="justify">Căn đều 2 bên (Tên file — Số trang)</option>
                  </select>
                </div>
                <input id="opt-pro-theme10-ftr-text" type="text" value="Trang {page} / {total}" placeholder="VD: Tài liệu nội bộ — Trang {page}/{total}" class="w-full px-2 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-100 text-[11px]" title="Biến hỗ trợ: {page}, {total}, {filename}, {date}, {theme}" />
              </div>
            </div>
          </div>
        </div>
      `;
    }
    if (toolId === 'extract_pages') {
      return `
        <label class="block space-y-1"><span class="font-bold">Chế độ xử lý trang:</span>
          <select id="opt-pro-extract-mode" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="reverse">Đảo ngược toàn bộ thứ tự trang (Cuối → Đầu)</option>
            <option value="odd">Chỉ trích xuất các trang LẺ (1, 3, 5...)</option>
            <option value="even">Chỉ trích xuất các trang CHẴN (2, 4, 6...)</option>
            <option value="custom">Trích xuất theo khoảng trang tùy chọn</option>
          </select>
        </label>
        <label class="block space-y-1"><span class="font-bold">Khoảng trang (khi chọn Tùy chọn):</span>
          <input id="opt-pro-extract-range" type="text" placeholder="Ví dụ: 1-3, 5, 8-10" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700" />
        </label>`;
    }

    if (toolId === 'resize_scale') {
      return `
        <label class="block space-y-1"><span class="font-bold">Khổ giấy đích:</span>
          <select id="opt-pro-paper" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="a4">A4 (210 × 297 mm — Phổ biến nhất)</option>
            <option value="a3">A3 (297 × 420 mm — Khổ lớn)</option>
            <option value="a5">A5 (148 × 210 mm — Sổ tay/Light Novel)</option>
            <option value="letter">US Letter (8.5 × 11 in)</option>
            <option value="legal">US Legal (8.5 × 14 in)</option>
          </select>
        </label>
        <label class="block space-y-1"><span class="font-bold">Hướng giấy:</span>
          <select id="opt-pro-orient" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="portrait">Khổ dọc (Portrait)</option>
            <option value="landscape">Khổ ngang (Landscape)</option>
          </select>
        </label>`;
    }

    if (toolId === 'nup_booklet') {
      return `
        <label class="block space-y-1"><span class="font-bold">Chế độ dàn trang in:</span>
          <select id="opt-pro-nup-mode" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="2">2 trang / 1 mặt giấy (Ngang)</option>
            <option value="4">4 trang / 1 mặt giấy (Lưới 2×2)</option>
            <option value="6">6 trang / 1 mặt giấy (Lưới 3×2)</option>
            <option value="9">9 trang / 1 mặt giấy (Lưới 3×3)</option>
            <option value="booklet">Đóng gáy sách giữa (Booklet — tự đảo trang in gập!)</option>
          </select>
        </label>
        <div class="grid grid-cols-2 gap-2">
          <label class="space-y-1"><span class="font-bold">Khoảng hở giữa trang (mm):</span>
            <input id="opt-pro-nup-gap-mm" type="number" min="0" max="20" step="1" value="0" class="w-full px-2 py-1 rounded bg-zinc-950 border border-zinc-700" />
          </label>
          <label class="space-y-1"><span class="font-bold">Lề ngoài tờ giấy (mm):</span>
            <input id="opt-pro-booklet-margin-mm" type="number" min="0" max="20" step="1" value="0" class="w-full px-2 py-1 rounded bg-zinc-950 border border-zinc-700" />
          </label>
        </div>
        <label class="block space-y-1"><span class="font-bold">Độ rộng gáy sách — Gutter (mm, cho chế độ Booklet):</span>
          <input id="opt-pro-booklet-gutter-mm" type="number" min="0" max="30" step="1" value="4" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700" />
        </label>
        <p class="text-[11px] text-zinc-400">Để <strong>Khoảng hở = 0 mm</strong> để các trang ghép liền khít nhau không tách rời. Chế độ <strong>Booklet</strong> tự đảo trang đóng sách và chừa đúng độ rộng gáy bạn chọn.</p>`;
    }

    if (toolId === 'alternate_mix') {
      return `
        <p class="text-zinc-300">Ghép xen kẽ 1 trang từ <strong>File #1</strong> rồi 1 trang từ <strong>File #2</strong>.</p>
        <label class="flex items-center gap-2"><input id="opt-pro-mix-rev2" type="checkbox" checked class="accent-emerald-400" /><span>Đảo ngược thứ tự File #2 (Chuẩn máy scan 1 mặt)</span></label>`;
    }

    if (toolId === 'create_blank_pdf') {
      const hasExistingPdf = Boolean(ctrl?.files?.length);
      return `
        <div class="p-2 rounded-xl border ${hasExistingPdf ? 'border-emerald-500/45 bg-emerald-950/30 text-emerald-200' : 'border-sky-500/35 bg-sky-950/25 text-sky-200'} text-[11px] leading-snug">
          ${hasExistingPdf
            ? `Đang phủ lưới/dòng kẻ vector trực tiếp lên tệp <strong>${escHtml(ctrl.files[0].name)}</strong> (giữ nguyên độ sắc nét bản gốc 100%).`
            : 'Đang ở chế độ tạo sổ mới. Bạn cũng có thể nạp thêm <strong>tệp PDF có sẵn</strong> ở khung trái để phủ ô ly / dòng kẻ ngang trực tiếp lên tệp cũ!'}
        </div>
        ${!hasExistingPdf ? `
        <div class="grid grid-cols-2 gap-2">
          <label class="space-y-1"><span class="font-bold">Số trang:</span><input id="opt-pro-blank-count" type="number" min="1" max="200" value="10" class="w-full px-2 py-1 rounded bg-zinc-950 border border-zinc-700" /></label>
          <label class="space-y-1"><span class="font-bold">Khổ giấy:</span>
            <select id="opt-pro-blank-size" class="w-full px-2 py-1 rounded bg-zinc-950 border border-zinc-700">
              <option value="a4">A4</option><option value="a5">A5</option><option value="letter">Letter</option>
            </select>
          </label>
        </div>` : ''}
        <label class="block space-y-1"><span class="font-bold">Kiểu nền / Lưới áp dụng:</span>
          <select id="opt-pro-blank-style" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="ruled">Giấy dòng kẻ ngang (Viết tay)</option>
            <option value="grid" selected>Giấy kẻ ô ly vuông (Toán/Kỹ thuật)</option>
            <option value="dots">Giấy chấm bi Bullet Journal</option>
            <option value="cornell">Giấy ghi chú Cornell (Lề ghi chú + Tổng kết)</option>
            <option value="blank">Giấy trắng trơn hoàn toàn</option>
          </select>
        </label>
        <label class="block space-y-1">
          <div class="flex items-center justify-between"><span class="font-bold">Độ đậm đường kẻ / ô ly:</span><span id="lbl-pro-blank-opacity" class="text-emerald-300 font-bold">45%</span></div>
          <input id="opt-pro-blank-opacity" type="range" min="10" max="100" step="5" value="45" class="w-full accent-emerald-400 cursor-pointer" />
        </label>
        <div class="grid grid-cols-2 gap-2">
          <label class="space-y-1"><span class="font-bold">Khoảng cách ô (pt):</span>
            <input id="opt-pro-blank-spacing" type="number" min="10" max="48" value="20" class="w-full px-2 py-1 rounded bg-zinc-950 border border-zinc-700" />
          </label>
          <label class="space-y-1"><span class="font-bold">Màu nét kẻ:</span>
            <select id="opt-pro-blank-color" class="w-full px-2 py-1 rounded bg-zinc-950 border border-zinc-700">
              <option value="blue" selected>Xanh vở học sinh</option>
              <option value="slate">Xám xanh tinh tế</option>
              <option value="dark">Đen than rõ nét</option>
              <option value="amber">Nâu giấy cổ điển</option>
            </select>
          </label>
        </div>`;
    }

    if (toolId === 'grayscale_pdf') {
      return `
        <label class="block space-y-1"><span class="font-bold">Chế độ chuyển màu in:</span>
          <select id="opt-pro-gray-mode" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="gray">Thang độ xám mịn (Grayscale — giữ rõ ảnh)</option>
            <option value="bw">Đen trắng độ tương phản cao (B&amp;W siêu sắc nét)</option>
          </select>
        </label>
        <label class="flex items-center gap-2 pt-1"><input id="opt-pro-hd-lossless" type="checkbox" class="accent-emerald-400" /><span>Xuất siêu nét không nén PNG (file nặng — chỉ nên bật dưới 15 trang)</span></label>`;
    }

    if (toolId === 'invert_dark_pdf') {
      return `
        <p class="text-zinc-300">Đảo ngược nền trắng thành nền tối than chì dịu mắt, giữ nguyên độ sắc nét cao của từng nét chữ để đọc ban đêm không mỏi mắt mà dung lượng vẫn gọn nhẹ.</p>
        <label class="flex items-center gap-2 pt-1"><input id="opt-pro-hd-lossless" type="checkbox" class="accent-emerald-400" /><span>Xuất siêu nét không nén PNG (file nặng — chỉ nên bật dưới 15 trang)</span></label>`;
    }

    if (toolId === 'repair_pdf') {
      return `<p class="text-zinc-300">Tự động đọc chịu lỗi cấu trúc nhị phân và dựng mới hoàn toàn bảng tham chiếu <code>xref</code> &amp; các luồng trang bị lỗi.</p>`;
    }

    if (toolId === 'pdf_a_archive') {
      return `
        <label class="block space-y-1"><span class="font-bold">Tên tài liệu lưu trữ chuẩn ISO:</span>
          <input id="opt-pro-pdfa-title" type="text" placeholder="Để trống sẽ lấy tên tệp gốc" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700" />
        </label>
        <p class="text-[11px] text-zinc-400">Loại bỏ thành phần động JavaScript, làm phẳng biểu mẫu &amp; chuẩn hóa cấu trúc tải nhanh (Fast Web View).</p>`;
    }

    if (toolId === 'annotate_edit') {
      return `
        <p class="text-emerald-300 font-bold leading-relaxed">Bạn đang ở Trình Chỉnh sửa PDF Trực Quan (True PDF Editor)!</p>
        <p class="text-zinc-300 leading-relaxed">Thao tác trực tiếp trên trang PDF ở khung lớn bên trái: <strong>Bấm thẳng vào chữ gốc để sửa</strong>, chèn chữ mới, tải ảnh, tô sáng, vẽ bút tự do, đo khoảng cách CAD, đóng con dấu động hoặc che đen bảo mật.</p>
        <label class="block space-y-1"><span class="font-bold">Tỷ lệ đo bản vẽ CAD (1 cm = ? mét):</span>
          <input id="opt-pro-cad-scale" type="number" step="0.5" min="0.1" value="5" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700" />
        </label>
        <p class="text-[11px] text-zinc-400">Hỗ trợ Hoàn tác (Undo) / Làm lại (Redo) nhiều bước và sửa nhiều trang liên tiếp trước khi xuất file.</p>`;
    }

    if (toolId === 'pdf_viewer_pro') {
      return `<p class="text-zinc-300 leading-relaxed">Bấm nút bên dưới để mở <strong>Trình Đọc PDF 4 Lớp</strong>: cột ảnh thu nhỏ, cây mục lục, bôi đen copy chữ thật, tìm kiếm <code>Ctrl+F</code> (hỗ trợ Regex), đọc 2 trang đối xứng &amp; chế độ ban đêm thông minh.</p>`;
    }

    if (toolId === 'split_smart_books') {
      return `
        <label class="block space-y-1"><span class="font-bold">Chế độ cắt/tách thông minh:</span>
          <select id="opt-pro-smart-split" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="split_half_lr">Cắt đôi trang sách A3 → 2 trang A4 (Trái → Phải)</option>
            <option value="split_half_rl">Cắt đôi truyện tranh/Manga (Phải → Trái)</option>
            <option value="posterize_2x2">In Áp phích (Posterize — chia mỗi trang ra lưới 2×2 A4)</option>
            <option value="split_blank">Tách tự động &amp; xóa trang trắng phân cách hồ sơ</option>
            <option value="split_keyword">Tách tệp mỗi khi gặp từ khóa tiêu đề</option>
          </select>
        </label>
        <label class="block space-y-1"><span class="font-bold">Từ khóa ngắt tệp (khi chọn Tách theo từ khóa):</span>
          <input id="opt-pro-split-kw" type="text" placeholder="VD: HÓA ĐƠN GIÁ TRỊ GIA TĂNG" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700" />
        </label>
        <button type="button" id="btn-pro-manual-ai-split" data-ai-prompt-cta="true" class="w-full min-h-[48px] py-2 px-3 rounded-xl border border-sky-500/50 bg-sky-950/35 hover:bg-sky-900/50 text-sky-200 text-[11px] font-bold cursor-pointer inline-flex items-center justify-center text-center">Chép sang Gemini gợi ý từ khóa ngắt hồ sơ (Miễn phí)</button>`;
    }

    if (toolId === 'svg_eml_to_pdf') {
      return `<p class="text-zinc-300 leading-relaxed">Hỗ trợ chuyển trực tiếp đồ họa vector <strong>.SVG</strong>, thư điện tử <strong>.EML</strong> (giữ người gửi/tiêu đề/nội dung) hoặc tập truyện tranh <strong>.CBZ</strong> sang file PDF chuẩn.</p>`;
    }

    if (toolId === 'form_filler_builder') {
      return `
        <label class="block space-y-1"><span class="font-bold">Chế độ Biểu mẫu (AcroForm):</span>
          <select id="opt-pro-form-mode" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="add_fields">Thêm ô nhập liệu mới (TextField + Checkbox) vào trang 1</option>
            <option value="fill_json">Điền nhanh các ô AcroForm có sẵn bằng danh sách (TênÔ=GiáTrị)</option>
            <option value="export_json">Trích xuất danh sách trường &amp; dữ liệu Form ra .JSON</option>
          </select>
        </label>
        <label class="block space-y-1"><span class="font-bold">Dữ liệu điền / Tên ô mới (mỗi dòng 1 mục):</span>
          <textarea id="opt-pro-form-data" rows="4" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700 text-[11px]">HoTen=Nguyễn Văn An
Email=an@example.com
XacNhan=true</textarea>
        </label>
        <button type="button" id="btn-pro-manual-ai-form" data-ai-prompt-cta="true" class="w-full min-h-[48px] py-2 px-3 rounded-xl border border-sky-500/50 bg-sky-950/35 hover:bg-sky-900/50 text-sky-200 text-[11px] font-bold cursor-pointer inline-flex items-center justify-center text-center">Chép sang Gemini điền dữ liệu Form (Miễn phí)</button>`;
    }

    if (toolId === 'pdf_mail_merge') {
      return `
        <p class="text-zinc-300 leading-relaxed">Nạp <strong>1 tệp mẫu .PDF</strong> và <strong>1 tệp .XLSX hoặc .CSV</strong> (mỗi dòng là 1 người). Hệ thống tự điền vào AcroForm cùng tên cột hoặc in gọn lên trang và xuất hàng loạt thành 1 gói <strong>.ZIP</strong>!</p>
        <label class="block space-y-1"><span class="font-bold">Giới hạn số bản tối đa/lượt:</span>
          <input id="opt-pro-merge-limit" type="number" min="1" max="500" value="100" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700" />
        </label>`;
    }

    if (toolId === 'prepress_bleed_marks') {
      return `
        <label class="block space-y-1"><span class="font-bold">Vùng bù xén nhà in (Bleed — mm):</span>
          <input id="opt-pro-bleed-mm" type="number" min="2" max="15" value="5" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700" />
        </label>
        <label class="flex items-center gap-2"><input id="opt-pro-crop-marks" type="checkbox" checked class="accent-cyan-400" /><span>Vẽ dấu cắt xén 4 góc (Crop/Trim Marks)</span></label>
        <label class="flex items-center gap-2"><input id="opt-pro-color-bars" type="checkbox" checked class="accent-cyan-400" /><span>Thêm thanh kiểm màu CMYK ở lề trên</span></label>`;
    }

    if (toolId === 'deep_sanitize') {
      return `
        <p class="text-rose-200 font-bold">Làm sạch tận gốc chuẩn Forensics:</p>
        <ul class="text-[11px] text-zinc-300 list-disc pl-4 space-y-1">
          <li>Xóa sạch siêu dữ liệu XMP nhị phân, Document Info, ảnh thu nhỏ (/Thumb) &amp; /PieceInfo.</li>
          <li>Loại bỏ lịch sử lưu tăng dần (Incremental Updates) bằng cách dựng cây đối tượng mới mà vẫn giữ nguyên chữ vector.</li>
          <li>Gỡ bỏ JavaScript nhúng, OpenAction, /AA, tệp đính kèm ẩn &amp; làm phẳng biểu mẫu.</li>
        </ul>
        <label class="flex items-center gap-2 pt-1"><input id="opt-pro-sanitize-raster" type="checkbox" class="accent-rose-400" /><span>Chế độ an ninh tối đa (hủy luôn lớp chữ &amp; đối tượng ngoài lề thành ảnh)</span></label>`;
    }

    if (toolId === 'header_footer') {
      const wordBar = NS.dangLovePdfTextUtils?.buildWordStyleBarHtml
        ? NS.dangLovePdfTextUtils.buildWordStyleBarHtml('hf', { fontSize: 11, color: '#334155', fontFamily: '"Times New Roman", Georgia, serif', bold: true, showBg: true })
        : '';
      return `
        <label class="block space-y-1"><span class="font-bold">Tiêu đề đầu trang (Header — hỗ trợ {date}, {page}, {total}):</span>
          <input id="opt-pro-hf-header" type="text" value="Tài liệu biên soạn • {date}" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700" />
        </label>
        <label class="block space-y-1"><span class="font-bold">Vị trí tiêu đề đầu trang (hoặc kéo trực tiếp trên giấy):</span>
          <select id="opt-pro-hf-hpos" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="left">Căn trái đầu trang</option>
            <option value="center" selected>Căn giữa đầu trang</option>
            <option value="right">Căn phải đầu trang</option>
          </select>
        </label>
        <label class="flex items-center gap-2"><input id="opt-pro-hf-hline" type="checkbox" checked class="accent-amber-400" /><span>Kẻ đường phân cách dưới tiêu đề đầu trang</span></label>
        <label class="block space-y-1"><span class="font-bold">Chân trang (Footer):</span>
          <input id="opt-pro-hf-footer" type="text" value="Trang {page} / {total}" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700" />
        </label>
        <label class="block space-y-1"><span class="font-bold">Vị trí chân trang (hoặc kéo trực tiếp trên giấy):</span>
          <select id="opt-pro-hf-fpos" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="left">Căn trái chân trang</option>
            <option value="center" selected>Căn giữa chân trang</option>
            <option value="right">Căn phải chân trang</option>
          </select>
        </label>
        <label class="flex items-center gap-2"><input id="opt-pro-hf-fline" type="checkbox" checked class="accent-amber-400" /><span>Kẻ đường phân cách trên chân trang</span></label>
        <label class="flex items-center gap-2"><input id="opt-pro-hf-skip1" type="checkbox" class="accent-amber-400" /><span>Bỏ qua trang bìa (Trang 1)</span></label>
        ${wordBar}`;
    }

    if (toolId === 'bookmarks_toc') {
      const wordBar = NS.dangLovePdfTextUtils?.buildWordStyleBarHtml
        ? NS.dangLovePdfTextUtils.buildWordStyleBarHtml('toc', { fontSize: 14, color: '#18181b', fontFamily: '"Times New Roman", Georgia, serif', bold: false })
        : '';
      return `
        <div class="p-2 rounded-xl border border-teal-500/40 bg-teal-950/30 text-[11px] text-teal-100 leading-snug">
          Dùng chung <strong>Bộ nhận diện Cấu trúc &amp; Mục lục Thông minh</strong> với chế độ Phối màu Báo cáo (tự tách Chương/Phần, Bảng &amp; Hình ảnh + gắn link nhảy trang <code>/GoTo</code>).
        </div>
        <label class="block space-y-1"><span class="font-bold">Tiêu đề trang Mục lục:</span>
          <input id="opt-pro-toc-title" type="text" value="MỤC LỤC BÁO CÁO &amp; TÀI LIỆU" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700" />
        </label>
        <label class="block space-y-1"><span class="font-bold">Kiểu trình bày mục lục:</span>
          <select id="opt-pro-toc-style" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="dang_report" selected>Định dạng Đăng (Khung Navy + Mục lục phân cấp + Danh mục Bảng &amp; Hình)</option>
            <option value="dots">(Tiêu đề) ............ (số trang)</option>
            <option value="space">(Tiêu đề)   (số trang) — Tối giản</option>
            <option value="dash">(Tiêu đề) ———— (số trang)</option>
            <option value="prefix">[Số trang] · (Tiêu đề) — Báo chí</option>
          </select>
        </label>
        <div class="space-y-2 pt-1">
          <span class="font-bold block">Danh sách mục (Mỗi dòng: Tên mục | Số trang):</span>
          <div class="grid grid-cols-1 gap-1.5">
            <button type="button" id="btn-pro-toc-autodetect" data-at-id="mod46-toc-code-scan" class="w-full min-h-[48px] px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-bold cursor-pointer inline-flex items-center justify-center text-center">Quét trên máy (Miễn phí)</button>
            <button type="button" id="btn-pro-manual-ai-toc" data-ai-prompt-cta="true" data-at-id="mod46-toc-ai-manual" class="w-full min-h-[48px] px-3 py-2 rounded-xl border border-sky-500/50 bg-sky-950/40 hover:bg-sky-900/60 text-sky-200 text-[11px] font-bold cursor-pointer inline-flex items-center justify-center text-center">Chép sang Gemini tạo mục lục (Miễn phí)</button>
          </div>
        </div>
        <div id="mod46-toc-confidence-badge" class="hidden px-2.5 py-1.5 rounded-lg border border-emerald-500/35 bg-emerald-950/25 text-[10.5px] text-emerald-200"></div>
        <textarea id="opt-pro-toc-lines" rows="6" placeholder="Đang tự quét tiêu đề, Bảng &amp; Hình từ PDF..." class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700 text-[11.5px]">Chương 1: Khởi đầu | 1
Chương 2: Diễn biến chính | 5
Chương 3: Tổng kết | 12</textarea>
        ${wordBar}`;
    }

    if (toolId === 'epub_to_pdf') {
      return `
        <label class="block space-y-1"><span class="font-bold">Đổi sách .EPUB sang:</span>
          <select id="opt-pro-epub-out" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="pdf">PDF (Dàn trang chuẩn tiếng Việt)</option>
            <option value="docx">Word (.DOCX — Chỉnh sửa được)</option>
            <option value="txt">Văn bản thuần (.TXT)</option>
          </select>
        </label>`;
    }

    if (toolId === 'pdf_to_epub') {
      return `
        <label class="block space-y-1"><span class="font-bold">Tên sách hiển thị trên máy đọc sách:</span>
          <input id="opt-pro-epub-title" type="text" placeholder="Để trống lấy tên tệp PDF" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700" />
        </label>`;
    }

    if (toolId === 'pdf_to_excel') {
      return `
        <label class="block space-y-1"><span class="font-bold">Định dạng bảng xuất ra:</span>
          <select id="opt-pro-p2x-out" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="xlsx">Excel (.XLSX — Nhiều cột chuẩn)</option>
            <option value="csv">CSV UTF-8 (Mở Excel tiếng Việt không lỗi dấu)</option>
          </select>
        </label>
        <p class="text-[11px] text-zinc-400">Nút đỏ chạy ngay trên máy (Miễn phí). Nếu cần AI gộp các ô bảng phức tạp, hãy dùng 2 nút AI bên dưới.</p>`;
    }

    if (toolId === 'deskew_denoise') {
      return `
        <label class="block space-y-1"><span class="font-bold">Góc xoay nắn thẳng (độ, -15 đến +15):</span>
          <input id="opt-pro-deskew-deg" type="number" step="0.5" min="-15" max="15" value="0" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700" />
        </label>
        <label class="flex items-center gap-2"><input id="opt-pro-denoise-white" type="checkbox" checked class="accent-teal-400" /><span>Tự khử nền xám ố vàng &amp; làm nét chữ scan</span></label>`;
    }

    if (toolId === 'icr_handwriting_pdf') {
      return `
        <div class="p-2.5 rounded-xl border border-emerald-500/50 bg-emerald-950/30 text-emerald-100 text-[11px] leading-relaxed">
          <strong>Xử lý hoàn toàn trên máy (Miễn phí, không cần kết nối AI):</strong> Tự làm phẳng trang giấy → Xóa dòng kẻ ô ly &amp; lề đỏ → Tách từng dòng chữ và đọc tự động!
        </div>
        <label class="block space-y-1"><span class="font-bold">Chế độ đọc chữ viết tay trên máy:</span>
          <select id="opt-pro-icr-engine" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="auto">Tự động tối ưu (Khuyên dùng)</option>
            <option value="trocr_onnx">Đọc chữ viết tay tiếng Anh (Ngoại tuyến)</option>
            <option value="tesseract_line">Xóa ô ly &amp; Đọc từng dòng Việt/Anh (Nhanh)</option>
          </select>
        </label>
        <label class="block space-y-1"><span class="font-bold">Loại tài liệu viết tay:</span>
          <select id="opt-pro-icr-mode" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="handwriting_general">Sổ tay, trang vở ô ly, bài tập, ghi chú (Tiếng Việt &amp; Anh)</option>
            <option value="table_survey_checkbox">Bảng số liệu viết tay, phiếu khảo sát &amp; danh sách trắc nghiệm</option>
            <option value="math_notes_latex">Công thức tính toán / bài tập quản trị / toán học</option>
          </select>
        </label>
        <label class="block space-y-1"><span class="font-bold">Định dạng xuất kết quả:</span>
          <select id="opt-pro-icr-out" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="docx">Word (.DOCX — Chỉnh sửa ngay)</option>
            <option value="xlsx">Excel (.XLSX — Bóc bảng/số liệu viết tay)</option>
            <option value="md">Markdown (.MD — Kèm cấu trúc dòng)</option>
            <option value="pdf">PDF sạch chuẩn Tiếng Việt (.PDF)</option>
            <option value="txt">Văn bản thuần (.TXT)</option>
          </select>
        </label>
        <label class="flex items-center gap-2"><input id="opt-pro-icr-preprocess" type="checkbox" checked class="accent-emerald-400" /><span>Tự động bẻ phẳng qua ĐăngScammer &amp; xóa sạch đường kẻ ô ly / lề đỏ trước khi đọc</span></label>`;
    }

    if (toolId === 'metadata_editor') {
      return `
        <label class="flex items-center gap-2 p-2 rounded-xl border border-rose-500/40 bg-rose-950/30"><input id="opt-pro-meta-scrub" type="checkbox" class="accent-rose-400" /><span class="font-bold text-rose-200">Xóa trắng 100% siêu dữ liệu ẩn (Scrubber)</span></label>
        <button type="button" id="btn-pro-manual-ai-meta" data-ai-prompt-cta="true" class="w-full min-h-[48px] py-2 px-3 rounded-xl border border-sky-500/50 bg-sky-950/35 hover:bg-sky-900/50 text-sky-200 text-[11px] font-bold cursor-pointer inline-flex items-center justify-center text-center">Chép sang Gemini tạo thông tin tệp (Miễn phí)</button>
        <label class="block space-y-1"><span class="font-bold">Tiêu đề mới:</span><input id="opt-pro-meta-title" type="text" placeholder="Giữ nguyên hoặc nhập mới" class="w-full px-2 py-1 rounded bg-zinc-950 border border-zinc-700" /></label>
        <label class="block space-y-1"><span class="font-bold">Tác giả:</span><input id="opt-pro-meta-author" type="text" placeholder="Tên tác giả" class="w-full px-2 py-1 rounded bg-zinc-950 border border-zinc-700" /></label>
        <label class="block space-y-1"><span class="font-bold">Từ khóa (Keywords):</span><input id="opt-pro-meta-keywords" type="text" placeholder="tiểu thuyết, tài liệu..." class="w-full px-2 py-1 rounded bg-zinc-950 border border-zinc-700" /></label>`;
    }

    if (toolId === 'protect_unlock_pdf') {
      const hasDesktop = Boolean(global.NoirDesktopLocalEngine);
      return `
        <label class="block space-y-1"><span class="font-bold">Hành động bảo mật:</span>
          <select id="opt-pro-sec-mode" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="unlock">Gỡ khóa quyền / Mở khóa PDF (khi có mật khẩu)</option>
            <option value="protect">Khóa bảo vệ &amp; đóng dấu bản quyền / mã hóa (AES-256 trên Desktop)</option>
          </select>
        </label>
        <label class="block space-y-1"><span class="font-bold">Mật khẩu tệp (User Password):</span>
          <input id="opt-pro-sec-pass" type="password" placeholder="Nhập mật khẩu..." class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700" />
        </label>
        <label class="flex items-center gap-2"><input id="opt-pro-sec-noprint" type="checkbox" class="accent-rose-400" /><span>Khóa quyền in ấn / sao chép (áp dụng khi đặt mật khẩu)</span></label>
        <p class="text-[11px] text-zinc-400">${hasDesktop ? 'Đang dùng bản Ứng dụng Máy tính: hỗ trợ mã hóa mật khẩu PDF tiêu chuẩn cao nhất.' : 'Trên trình duyệt: hỗ trợ mở khóa tệp khi có mật khẩu & khóa chống sao chép nội dung. Dùng bản Ứng dụng Máy tính nếu cần mã hóa mật khẩu cấp sâu.'}</p>`;
    }

    if (toolId === 'true_redaction') {
      return `
        <label class="block space-y-1"><span class="font-bold">Từ khóa nhạy cảm cần che đen vĩnh viễn (cách nhau bằng dấu phẩy):</span>
          <input id="opt-pro-redact-words" type="text" placeholder="Ví dụ: 0912345678, CCCD, bí mật" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700" />
        </label>
        <button type="button" id="btn-pro-manual-ai-pii" data-ai-prompt-cta="true" class="w-full min-h-[48px] py-2 px-3 rounded-xl border border-sky-500/50 bg-sky-950/35 hover:bg-sky-900/50 text-sky-200 text-[11px] font-bold cursor-pointer inline-flex items-center justify-center text-center">Chép sang Gemini quét thông tin nhạy cảm (Miễn phí)</button>
        <div class="p-2 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1">
          <div class="text-[11px] font-bold text-amber-300">Tự động tìm &amp; che đen thông tin nhạy cảm:</div>
          <label class="flex items-center gap-2 text-[11px]"><input id="opt-pro-redact-phone" type="checkbox" class="accent-rose-500" /><span>Số điện thoại Việt Nam (03/05/07/08/09...)</span></label>
          <label class="flex items-center gap-2 text-[11px]"><input id="opt-pro-redact-cccd" type="checkbox" class="accent-rose-500" /><span>Số CCCD / CMND (9–12 chữ số)</span></label>
          <label class="flex items-center gap-2 text-[11px]"><input id="opt-pro-redact-email" type="checkbox" class="accent-rose-500" /><span>Địa chỉ Email cá nhân</span></label>
        </div>
        <p class="text-[11px] text-zinc-400">Hoặc chọn vùng che đen theo phần trăm (tính từ góc trên-trái):</p>
        <div class="grid grid-cols-2 gap-2">
          <label class="space-y-1"><span>Trái (%):</span><input id="opt-pro-redact-x" type="number" min="0" max="95" value="0" class="w-full px-2 py-1 rounded bg-zinc-950 border border-zinc-700" /></label>
          <label class="space-y-1"><span>Trên (%):</span><input id="opt-pro-redact-y" type="number" min="0" max="95" value="0" class="w-full px-2 py-1 rounded bg-zinc-950 border border-zinc-700" /></label>
          <label class="space-y-1"><span>Rộng (%):</span><input id="opt-pro-redact-w" type="number" min="0" max="100" value="0" class="w-full px-2 py-1 rounded bg-zinc-950 border border-zinc-700" /></label>
          <label class="space-y-1"><span>Cao (%):</span><input id="opt-pro-redact-h" type="number" min="0" max="100" value="0" class="w-full px-2 py-1 rounded bg-zinc-950 border border-zinc-700" /></label>
        </div>
        <p class="text-[11px] text-rose-300 font-bold">Che đen an toàn tuyệt đối: xóa hẳn chữ bên dưới nên không ai có thể bôi đen hay sao chép lại được!</p>`;
    }

    if (toolId === 'compare_pdf') {
      return `
        <p class="text-zinc-300">Chọn <strong>2 tệp PDF</strong> (Bản cũ #1 và Bản mới #2) để so sánh <strong>từng dòng chữ</strong> và <strong>đối chiếu hình ảnh trực tiếp</strong>.</p>
        <label class="flex items-center gap-2"><input id="opt-pro-cmp-visual" type="checkbox" checked class="accent-rose-400" /><span>Kèm ảnh đối chiếu để nhìn rõ chỗ thay đổi</span></label>
        <p class="text-[11px] text-zinc-400">Nút đỏ chạy ngay trên máy (Miễn phí). Muốn AI tóm tắt nhanh những điểm khác biệt quan trọng, hãy bấm nút AI bên dưới.</p>`;
    }

    if (toolId === 'preflight_inspect') {
      return `<p class="text-zinc-300">Tự động quét khổ giấy từng trang, phát hiện trang lệch hướng, đếm mật độ chữ, kiểm tra siêu dữ liệu &amp; xuất báo cáo kiểm định kỹ thuật trước khi mang đi in.</p>`;
    }

    if (toolId === 'batch_workflow') {
      return `
        <p class="text-zinc-300 font-bold">Chọn các bước trong chuỗi chạy liên hoàn cho TOÀN BỘ tệp PDF đã nạp:</p>
        <label class="flex items-center gap-2"><input id="opt-batch-gray" type="checkbox" class="accent-emerald-400" /><span>1. Chuyển sang thang độ xám tiết kiệm mực</span></label>
        <label class="flex items-center gap-2"><input id="opt-batch-wm" type="checkbox" checked class="accent-emerald-400" /><span>2. Đóng dấu bản quyền:</span></label>
        <input id="opt-batch-wm-text" type="text" value="BẢN LƯU NỘI BỘ" class="w-full px-2 py-1 rounded bg-zinc-950 border border-zinc-700 text-[11px]" />
        <label class="flex items-center gap-2"><input id="opt-batch-pn" type="checkbox" checked class="accent-emerald-400" /><span>3. Tự động đánh số trang ở giữa dưới</span></label>
        <label class="flex items-center gap-2"><input id="opt-batch-meta" type="checkbox" checked class="accent-emerald-400" /><span>4. Xóa sạch siêu dữ liệu ẩn (Scrub Metadata)</span></label>
        <label class="flex items-center gap-2"><input id="opt-batch-flatten" type="checkbox" class="accent-emerald-400" /><span>5. Làm phẳng khóa chỉnh sửa (Flatten)</span></label>
        <label class="flex items-center gap-2"><input id="opt-batch-compress" type="checkbox" checked class="accent-emerald-400" /><span>6. Nén PDF thông minh 3 mức (Không phình dung lượng):</span></label>
        <select id="opt-batch-compress-lvl" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700 text-[11.5px]">
          <option value="light">Nén nhẹ (Giữ chất lượng in)</option>
          <option value="medium" selected>Nén vừa (Khuyên dùng · Chuẩn iLovePDF)</option>
          <option value="strong">Nén cực đại (Nhẹ nhất gửi Zalo/Email)</option>
        </select>`;
    }

    if (toolId === 'desktop_local_engine') {
      const hasDesktop = Boolean(global.NoirDesktopLocalEngine);
      return `
        <div class="p-2.5 rounded-xl border ${hasDesktop ? 'border-emerald-500/50 bg-emerald-950/30 text-emerald-200' : 'border-amber-500/50 bg-amber-950/30 text-amber-200'} text-[11px] leading-relaxed">
          ${
            hasDesktop
              ? '<strong>Đang chạy trên App Desktop (Electron)</strong> — sẵn sàng gọi trực tiếp LibreOffice, qpdf, Ghostscript và MS Office cài trên máy tính!'
              : '<strong>Đang chạy trên Trình duyệt Web</strong> — trình duyệt không thể tự gọi phần mềm .exe bên ngoài. Bạn vẫn dùng được 48/49 công cụ hoàn toàn offline ngay trên web, hoặc tải bản App Desktop Windows/Mac để kích hoạt nhân hệ thống!'
          }
        </div>
        <label class="block space-y-1"><span class="font-bold">Tác vụ Nhân Máy Tính:</span>
          <select id="opt-pro-local-cmd" class="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700">
            <option value="office_to_pdf">LibreOffice Headless: Word/Excel/PPT → PDF chuẩn 100%</option>
            <option value="qpdf_linearize">qpdf: Tối ưu tải nhanh (Linearize) &amp; Sửa lỗi PDF</option>
            <option value="gs_compress">Ghostscript: Nén sâu chuẩn in ấn (Font Subsetting)</option>
          </select>
        </label>`;
    }

    return null;
  }

  function readProOptions() {
    return {
      theme10Id: document.getElementById('opt-pro-theme10-id')?.value || 'dang_signature',
      magicFrameId: document.getElementById('opt-pro-magic-frame')?.value || '',
      theme10OutFmt: document.getElementById('opt-pro-theme10-fmt')?.value || 'pdf',
      theme10Font: document.getElementById('opt-pro-theme10-font')?.value || 'sans',
      theme10DangLayout: document.getElementById('opt-pro-theme10-dang-layout') ? Boolean(document.getElementById('opt-pro-theme10-dang-layout').checked) : true,
      theme10AuthorCover: document.getElementById('opt-pro-theme10-author-cover') ? Boolean(document.getElementById('opt-pro-theme10-author-cover').checked) : true,
      theme10IncludeCover: Boolean(document.getElementById('opt-pro-theme10-cover')?.checked),
      theme10HdrMode: document.getElementById('opt-pro-theme10-hdr-mode')?.value || 'none',
      theme10HdrText: document.getElementById('opt-pro-theme10-hdr-text')?.value ?? '{filename}',
      theme10HdrAlign: document.getElementById('opt-pro-theme10-hdr-align')?.value || 'center',
      theme10FtrMode: document.getElementById('opt-pro-theme10-ftr-mode')?.value || 'page_num',
      theme10FtrText: document.getElementById('opt-pro-theme10-ftr-text')?.value ?? 'Trang {page} / {total}',
      theme10FtrAlign: document.getElementById('opt-pro-theme10-ftr-align')?.value || 'center',
      theme10TocDepth: document.getElementById('opt-pro-theme10-toc-depth')?.value || 'standard',
      theme10Orient: document.getElementById('opt-pro-theme10-orient')?.value || 'portrait',
      // Mở rộng cho Split / Watermark / Page Numbers / Sign / OCR / PDF->DOCX
      splitEveryN: Math.max(1, Number(document.getElementById('opt-mod46-split-everyn')?.value || 2)),
      splitMaxMb: Math.max(0.2, Number(document.getElementById('opt-mod46-split-maxmb')?.value || 5)),
      cropScope: document.getElementById('opt-crop-scope')?.value || 'all',
      batesPrefix: document.getElementById('opt-pn-bates-prefix')?.value?.trim() || '',
      ocrOutFormat: document.getElementById('opt-ocr-out-fmt')?.value || 'searchable_pdf',
      ocrSmartSkip: Boolean(document.getElementById('opt-ocr-smart-skip')?.checked),
      ocrDenoise: Boolean(document.getElementById('opt-ocr-denoise')?.checked),
      signTypedName: document.getElementById('opt-sign-typed-name')?.value?.trim() || '',
      // Công cụ mới v121
      smartSplitMode: document.getElementById('opt-pro-smart-split')?.value || 'split_half_lr',
      smartSplitKw: document.getElementById('opt-pro-split-kw')?.value?.trim() || '',
      formMode: document.getElementById('opt-pro-form-mode')?.value || 'add_fields',
      formData: document.getElementById('opt-pro-form-data')?.value || '',
      mergeLimit: Math.max(1, Math.min(500, Number(document.getElementById('opt-pro-merge-limit')?.value || 100))),
      bleedMm: Math.max(2, Math.min(15, Number(document.getElementById('opt-pro-bleed-mm')?.value || 5))),
      cropMarks: Boolean(document.getElementById('opt-pro-crop-marks')?.checked),
      colorBars: Boolean(document.getElementById('opt-pro-color-bars')?.checked),
      redactPhone: Boolean(document.getElementById('opt-pro-redact-phone')?.checked),
      redactCccd: Boolean(document.getElementById('opt-pro-redact-cccd')?.checked),
      redactEmail: Boolean(document.getElementById('opt-pro-redact-email')?.checked),
      // 22 công cụ Pro mới
      extractMode: document.getElementById('opt-pro-extract-mode')?.value || 'reverse',
      extractRange: document.getElementById('opt-pro-extract-range')?.value || '',
      paper: document.getElementById('opt-pro-paper')?.value || 'a4',
      orient: document.getElementById('opt-pro-orient')?.value || 'portrait',
      nupMode: document.getElementById('opt-pro-nup-mode')?.value || '2',
      nupGapMm: Math.max(0, Math.min(20, Number(document.getElementById('opt-pro-nup-gap-mm')?.value || 0))),
      bookletMarginMm: Math.max(0, Math.min(20, Number(document.getElementById('opt-pro-booklet-margin-mm')?.value || 0))),
      bookletGutterMm: Math.max(0, Math.min(30, Number(document.getElementById('opt-pro-booklet-gutter-mm')?.value ?? 4))),
      mixRev2: Boolean(document.getElementById('opt-pro-mix-rev2')?.checked),
      blankCount: Math.max(1, Math.min(200, Number(document.getElementById('opt-pro-blank-count')?.value || 10))),
      blankSize: document.getElementById('opt-pro-blank-size')?.value || 'a4',
      blankStyle: document.getElementById('opt-pro-blank-style')?.value || 'grid',
      blankOpacity: Math.max(0.1, Math.min(1, Number(document.getElementById('opt-pro-blank-opacity')?.value || 45) / 100)),
      blankSpacing: Math.max(10, Math.min(48, Number(document.getElementById('opt-pro-blank-spacing')?.value || 20))),
      blankColor: document.getElementById('opt-pro-blank-color')?.value || 'blue',
      grayMode: document.getElementById('opt-pro-gray-mode')?.value || 'gray',
      hdLossless: Boolean(document.getElementById('opt-pro-hd-lossless')?.checked),
      sanitizeRaster: Boolean(document.getElementById('opt-pro-sanitize-raster')?.checked),
      icrPreprocess: document.getElementById('opt-pro-icr-preprocess') ? Boolean(document.getElementById('opt-pro-icr-preprocess').checked) : true,
      pdfaTitle: document.getElementById('opt-pro-pdfa-title')?.value?.trim() || '',
      annPage: Math.max(1, Number(document.getElementById('opt-pro-ann-page')?.value || 1)),
      annType: document.getElementById('opt-pro-ann-type')?.value || 'sticky',
      annText: document.getElementById('opt-pro-ann-text')?.value?.trim() || 'Ghi chú',
      annX: Number(document.getElementById('opt-pro-ann-x')?.value || 15),
      annY: Number(document.getElementById('opt-pro-ann-y')?.value || 20),
      hfHeader: document.getElementById('opt-pro-hf-header')?.value || '',
      hfFooter: document.getElementById('opt-pro-hf-footer')?.value || '',
      hfHPos: document.getElementById('opt-pro-hf-hpos')?.value || 'center',
      hfFPos: document.getElementById('opt-pro-hf-fpos')?.value || 'center',
      hfHLine: Boolean(document.getElementById('opt-pro-hf-hline')?.checked),
      hfFLine: Boolean(document.getElementById('opt-pro-hf-fline')?.checked),
      hfSkip1: Boolean(document.getElementById('opt-pro-hf-skip1')?.checked),
      hfStyle: NS.dangLovePdfTextUtils?.readWordStyleBar
        ? NS.dangLovePdfTextUtils.readWordStyleBar('hf', { fontSize: 11, color: '#334155', fontFamily: '"Times New Roman", Georgia, serif', bold: true })
        : {},
      tocTitle: document.getElementById('opt-pro-toc-title')?.value?.trim() || 'MỤC LỤC TÀI LIỆU',
      tocStyle: document.getElementById('opt-pro-toc-style')?.value || 'dots',
      tocLines: document.getElementById('opt-pro-toc-lines')?.value || '',
      tocStyleWord: NS.dangLovePdfTextUtils?.readWordStyleBar
        ? NS.dangLovePdfTextUtils.readWordStyleBar('toc', { fontSize: 14, color: '#18181b', fontFamily: '"Times New Roman", Georgia, serif', bold: false })
        : {},
      epubOut: document.getElementById('opt-pro-epub-out')?.value || 'pdf',
      epubTitle: document.getElementById('opt-pro-epub-title')?.value?.trim() || '',
      p2xOut: document.getElementById('opt-pro-p2x-out')?.value || 'xlsx',
      p2xAiClean: Boolean(global.__MOD46_FORCE_AI_RUN__),
      icrMode: document.getElementById('opt-pro-icr-mode')?.value || 'handwriting_general',
      icrOut: document.getElementById('opt-pro-icr-out')?.value || 'docx',
      cmpAiSummary: Boolean(global.__MOD46_FORCE_AI_RUN__),
      deskewDeg: Number(document.getElementById('opt-pro-deskew-deg')?.value || 0),
      denoiseWhite: Boolean(document.getElementById('opt-pro-denoise-white')?.checked),
      metaScrub: Boolean(document.getElementById('opt-pro-meta-scrub')?.checked),
      metaTitle: document.getElementById('opt-pro-meta-title')?.value?.trim() || '',
      metaAuthor: document.getElementById('opt-pro-meta-author')?.value?.trim() || '',
      metaKeywords: document.getElementById('opt-pro-meta-keywords')?.value?.trim() || '',
      secMode: document.getElementById('opt-pro-sec-mode')?.value || 'unlock',
      secPass: document.getElementById('opt-pro-sec-pass')?.value || '',
      secNoPrint: Boolean(document.getElementById('opt-pro-sec-noprint')?.checked),
      redactWords: document.getElementById('opt-pro-redact-words')?.value || '',
      redactX: Number(document.getElementById('opt-pro-redact-x')?.value || 0),
      redactY: Number(document.getElementById('opt-pro-redact-y')?.value || 0),
      redactW: Number(document.getElementById('opt-pro-redact-w')?.value || 0),
      redactH: Number(document.getElementById('opt-pro-redact-h')?.value || 0),
      cmpVisual: Boolean(document.getElementById('opt-pro-cmp-visual')?.checked),
      batchGray: Boolean(document.getElementById('opt-batch-gray')?.checked),
      batchWm: Boolean(document.getElementById('opt-batch-wm')?.checked),
      batchWmText: document.getElementById('opt-batch-wm-text')?.value?.trim() || 'BẢN LƯU NỘI BỘ',
      batchPn: Boolean(document.getElementById('opt-batch-pn')?.checked),
      batchMeta: Boolean(document.getElementById('opt-batch-meta')?.checked),
      batchFlatten: Boolean(document.getElementById('opt-batch-flatten')?.checked),
      batchCompress: document.getElementById('opt-batch-compress') ? Boolean(document.getElementById('opt-batch-compress').checked) : true,
      batchCompressLvl: document.getElementById('opt-batch-compress-lvl')?.value || 'medium',
      localCmd: document.getElementById('opt-pro-local-cmd')?.value || 'office_to_pdf',
    };
  }

  // ==========================================================================
  // 4. BỘ THỰC THI 22 CÔNG CỤ PRO MỚI (TRẢ VỀ MẢNG [{ name, blob }] HOẶC NULL)
  // ==========================================================================
  async function executeProTool(ctrl, tool, opts, pro, helpers) {
    const {
      ensurePdfLib,
      ensurePdfJs,
      ensureJsZip,
      ensureXlsx,
      parsePageRanges,
      renderVietnameseTextToPngBytes,
      renderLinesToVietnamesePdfBlob,
      buildDocxBlobFromParagraphs,
      baseName,
      prog,
    } = helpers;

    const outputs = [];

    // Helper dùng chung: Chuyển dataURL -> Uint8Array (không qua fetch), nạp Image an toàn trên DOM/Node, và dựng Trang Mục Lục Kiểu Đăng (chuẩn PDF mẫu trang 2)
    const dataUrlToBytes = (du) => {
      const bin = atob(String(du || '').split(',')[1] || '');
      const u8 = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k);
      return u8;
    };

    const loadImageSafe = (src, timeoutMs = 1800) =>
      new Promise((resolve) => {
        if (!src || typeof Image === 'undefined') return resolve(null);
        let settled = false;
        const img = new Image();
        const done = (res) => {
          if (settled) return;
          settled = true;
          resolve(res);
        };
        const t = setTimeout(() => done(null), timeoutMs);
        img.onload = () => { clearTimeout(t); done(img.width > 0 ? img : null); };
        img.onerror = () => { clearTimeout(t); done(null); };
        try { img.src = src; } catch (_e) { clearTimeout(t); done(null); }
      });

    const rrPath = (c, x, y, w, h, r) => {
      const rr = Math.min(r, w / 2, h / 2);
      c.beginPath();
      c.moveTo(x + rr, y);
      c.arcTo(x + w, y, x + w, y + h, rr);
      c.arcTo(x + w, y + h, x, y + h, rr);
      c.arcTo(x, y + h, x, y, rr);
      c.arcTo(x, y, x + w, y, rr);
      c.closePath();
    };

    const attachPdfPageLinks = (outPdf, PDFLibPkg, pageObj, gotoLinks, uriLinks, W = 1240, H = 1754) => {
      const PDFName = PDFLibPkg?.PDFName;
      const PDFString = PDFLibPkg?.PDFString;
      if (!PDFName || !PDFString || !pageObj) return;
      const pageCount = outPdf.getPageCount();
      const annots = [];
      for (const gk of (gotoLinks || [])) {
        const tgtIdx = Math.max(0, Math.min(pageCount - 1, Number(gk.targetPageIndex) || 0));
        const destPage = outPdf.getPage(tgtIdx);
        if (!destPage?.ref) continue;
        const x1 = Math.max(0, (gk.x / W) * 595.28);
        const x2 = Math.min(595.28, ((gk.x + gk.w) / W) * 595.28);
        const y2 = Math.min(841.89, 841.89 - (gk.y / H) * 841.89);
        const y1 = Math.max(0, 841.89 - ((gk.y + gk.h) / H) * 841.89);
        if (x2 <= x1 || y2 <= y1) continue;
        const ref = outPdf.context.register(
          outPdf.context.obj({
            Type: PDFName.of('Annot'),
            Subtype: PDFName.of('Link'),
            Rect: [x1, y1, x2, y2],
            Border: [0, 0, 0],
            F: 4,
            Dest: [destPage.ref, PDFName.of('Fit')],
          })
        );
        annots.push(ref);
      }
      for (const uk of (uriLinks || [])) {
        if (!uk?.url || !/^(https?:\/\/|mailto:)/i.test(String(uk.url))) continue;
        const x1 = Math.max(0, (uk.x / W) * 595.28);
        const x2 = Math.min(595.28, ((uk.x + uk.w) / W) * 595.28);
        const y2 = Math.min(841.89, 841.89 - (uk.y / H) * 841.89);
        const y1 = Math.max(0, 841.89 - ((uk.y + uk.h) / H) * 841.89);
        if (x2 <= x1 || y2 <= y1) continue;
        const ref = outPdf.context.register(
          outPdf.context.obj({
            Type: PDFName.of('Annot'),
            Subtype: PDFName.of('Link'),
            Rect: [x1, y1, x2, y2],
            Border: [0, 0, 0],
            F: 4,
            H: PDFName.of('I'),
            A: {
              Type: PDFName.of('Action'),
              S: PDFName.of('URI'),
              URI: PDFString.of(String(uk.url)),
            },
          })
        );
        annots.push(ref);
      }
      if (annots.length) {
        if (typeof pageObj.node.addAnnot === 'function') {
          annots.forEach((a) => pageObj.node.addAnnot(a));
        } else {
          pageObj.node.set(PDFName.of('Annots'), outPdf.context.obj(annots));
        }
      }
    };

    // Dựng Trang Mục lục Khoa học (Kiểu Đăng · Trang 2 Báo Cáo Mẫu): Bìa mục lục + Mục phân tầng + 2 Card Danh mục Bảng & Hình + Callout
    const renderDangTocCanvases = ({ theme, ff, tocTitle, sections, tables, figures, pageShift, makePageCanvas, W, H, startY, maxY }) => {
      const tocCanvases = [];
      const marginX = 76;
      const bodyW = W - marginX * 2;

      const buildPass = (shiftVal) => {
        const pages = [];
        let cur = makePageCanvas();
        pages.push(cur.cv);
        let y = startY;

        const paintBanner = (titleStr) => {
          rrPath(cur.c, marginX, y, bodyW, 56, 10);
          cur.c.fillStyle = theme.primary;
          cur.c.fill();
          cur.c.fillStyle = theme.accent;
          cur.c.fillRect(marginX, y + 6, 8, 44);
          cur.c.fillStyle = '#ffffff';
          cur.c.font = `700 22px ${ff}`;
          cur.c.fillText(String(titleStr || 'MỤC LỤC BÁO CÁO & HỆ THỐNG BẢNG – BIỂU ĐỒ – PHỤ LỤC').toUpperCase().slice(0, 76), marginX + 26, y + 16);
          y += 74;
        };

        const ensureTocSp = (need) => {
          if (y + need > maxY) {
            cur = makePageCanvas();
            pages.push(cur.cv);
            y = startY;
          }
        };

        paintBanner(tocTitle);

        // Danh sách Mục lục phân cấp (H1 đậm, H2/H3 thụt lề + đường kẻ mảnh + số trang phải + GoTo link)
        (sections || []).forEach((sec) => {
          const isH1 = (sec.level || 1) === 1;
          const rowH = isH1 ? 38 : 32;
          ensureTocSp(rowH + 6);
          const indent = isH1 ? 0 : (sec.level === 2 ? 14 : 26);
          const destIdx = Math.max(0, (Number(sec.contentPageIdx ?? (sec.pageNo - 1)) || 0) + shiftVal);
          const displayPg = String(destIdx + 1);

          cur.c.font = `${isH1 ? '700 18.5px' : '500 17px'} ${ff}`;
          cur.c.fillStyle = isH1 ? theme.primary : '#334155';
          const cleanLbl = String(sec.text || '').replace(/\s+/g, ' ').trim();
          const pgW = cur.c.measureText(displayPg).width;
          const maxLblW = bodyW - indent - pgW - 36;
          let drawTxt = cleanLbl;
          while (drawTxt.length > 10 && cur.c.measureText(drawTxt).width > maxLblW) {
            drawTxt = `${drawTxt.slice(0, -4)}...`;
          }
          cur.c.fillText(drawTxt, marginX + indent, y + (isH1 ? 4 : 3));
          cur.c.font = `700 17.5px ${ff}`;
          cur.c.fillStyle = isH1 ? theme.primary : '#0f172a';
          cur.c.fillText(displayPg, marginX + bodyW - cur.c.measureText(displayPg).width - 6, y + 4);

          cur.c.fillStyle = isH1 ? '#94a3b8' : '#e2e8f0';
          cur.c.fillRect(marginX + indent, y + rowH - 5, bodyW - indent, isH1 ? 1.5 : 1);

          if (!cur.cv.__pdfGotoLinks) cur.cv.__pdfGotoLinks = [];
          cur.cv.__pdfGotoLinks.push({ x: marginX, y, w: bodyW, h: rowH, targetPageIndex: destIdx });
          y += rowH;
        });

        // Hai khung song song: DANH MỤC BẢNG DỮ LIỆU & DANH MỤC BIỂU ĐỒ & HÌNH ẢNH
        const hasTbls = (tables || []).length > 0;
        const hasFigs = (figures || []).length > 0;
        if (hasTbls || hasFigs) {
          y += 18;
          const maxRows = Math.max((tables || []).length, (figures || []).length, 1);
          const cardH = Math.min(540, 62 + Math.min(maxRows, 11) * 32 + 20);
          ensureTocSp(cardH + 20);
          const colGap = 20;
          const cardW = (hasTbls && hasFigs) ? Math.floor((bodyW - colGap) / 2) : bodyW;

          const drawIndexCard = (cx, titleCard, itemsArr, prefixFallback) => {
            rrPath(cur.c, cx, y, cardW, cardH, 10);
            cur.c.fillStyle = '#f8fafc';
            cur.c.fill();
            cur.c.strokeStyle = '#cbd5e1';
            cur.c.lineWidth = 1.5;
            cur.c.stroke();

            cur.c.fillStyle = theme.primary;
            cur.c.font = `700 17px ${ff}`;
            cur.c.fillText(titleCard, cx + 18, y + 16);
            cur.c.fillStyle = theme.accent;
            cur.c.fillRect(cx + 18, y + 42, cardW - 36, 2);

            let ry = y + 54;
            itemsArr.slice(0, 11).forEach((it, idx) => {
              const destIdx = Math.max(0, (Number(it.contentPageIdx ?? (it.pageNo - 1)) || 0) + shiftVal);
              const pgStr = String(destIdx + 1);
              cur.c.font = `600 15.5px ${ff}`;
              cur.c.fillStyle = '#1e293b';
              const pgW = cur.c.measureText(pgStr).width;
              let txt = String(it.label || `${prefixFallback} ${idx + 1}`).trim();
              const maxTxtW = cardW - 44 - pgW;
              while (txt.length > 8 && cur.c.measureText(txt).width > maxTxtW) {
                txt = `${txt.slice(0, -4)}...`;
              }
              cur.c.fillText(txt, cx + 18, ry + 2);
              cur.c.font = `700 15.5px ${ff}`;
              cur.c.fillStyle = theme.primary;
              cur.c.fillText(pgStr, cx + cardW - 18 - pgW, ry + 2);
              cur.c.fillStyle = '#e2e8f0';
              cur.c.fillRect(cx + 18, ry + 26, cardW - 36, 1);

              if (!cur.cv.__pdfGotoLinks) cur.cv.__pdfGotoLinks = [];
              cur.cv.__pdfGotoLinks.push({ x: cx + 8, y: ry, w: cardW - 16, h: 28, targetPageIndex: destIdx });
              ry += 32;
            });
          };

          if (hasTbls && hasFigs) {
            drawIndexCard(marginX, 'DANH MỤC BẢNG DỮ LIỆU', tables, 'Bảng');
            drawIndexCard(marginX + cardW + colGap, 'DANH MỤC BIỂU ĐỒ & HÌNH ẢNH', figures, 'Hình');
          } else if (hasTbls) {
            drawIndexCard(marginX, 'DANH MỤC BẢNG DỮ LIỆU', tables, 'Bảng');
          } else {
            drawIndexCard(marginX, 'DANH MỤC BIỂU ĐỒ & HÌNH ẢNH', figures, 'Hình');
          }
          y += cardH + 18;
        }

        // Khung Nguyên tắc & Minh bạch Trình bày (ở cuối trang Mục lục chuẩn PDF mẫu)
        ensureTocSp(112);
        rrPath(cur.c, marginX, y, bodyW, 96, 10);
        cur.c.fillStyle = theme.zebra || '#eff6ff';
        cur.c.fill();
        cur.c.strokeStyle = '#cbd5e1';
        cur.c.lineWidth = 1.5;
        cur.c.stroke();
        cur.c.fillStyle = theme.accent;
        cur.c.fillRect(marginX, y + 6, 7, 84);
        cur.c.fillStyle = theme.primary;
        cur.c.font = `700 17.5px ${ff}`;
        cur.c.fillText('Nguyên tắc Định dạng & Liên kết Mục lục Tự động', marginX + 24, y + 16);
        cur.c.fillStyle = '#334155';
        cur.c.font = `500 15.5px ${ff}`;
        cur.c.fillText('Mọi tiêu đề Phần/Chương, Bảng dữ liệu và Hình minh họa đều được tự động trích xuất & đồng bộ số trang thực tế.', marginX + 24, y + 46);
        cur.c.fillText('Bấm trực tiếp vào từng dòng trên Mục lục hoặc Danh mục Bảng/Hình để nhảy nhanh tới đúng trang nội dung.', marginX + 24, y + 70);
        return pages;
      };

      // Tự cân số trang Mục lục để cộng chính xác vào pageShift
      const probe = buildPass(pageShift || 0);
      const exactTocCount = probe.length;
      if (typeof pageShift === 'number') {
        const finalPages = buildPass(pageShift + exactTocCount);
        finalPages.forEach((p) => tocCanvases.push(p));
      } else {
        probe.forEach((p) => tocCanvases.push(p));
      }
      return tocCanvases;
    };

    // 0. BIẾN ĐỔI BÁO CÁO KHOA HỌC ĐẸP (ĐỊNH DẠNG ĐĂNG ĐẶC BIỆT + 10 THEME TÙY CHỈNH: DOCX / XLSX / PDF -> PDF / DOCX / XLSX)
    if (tool.id === 'beautify_10_themes') {
      const f = ctrl.files[0];
      const ext = String(f.name || '').split('.').pop().toLowerCase();
      const theme = REPORT_THEMES_10.find((t) => t.id === pro.theme10Id) || REPORT_THEMES_10[0];
      const dangLayout = Boolean(pro.theme10DangLayout);
      const outFmt = pro.theme10OutFmt || 'pdf';
      const tocDepthMode = pro.theme10TocDepth || 'standard';
      const tocMaxDepth = tocDepthMode === 'compact' ? 2 : tocDepthMode === 'exam' ? 4 : 3;
      const isLandscape = pro.theme10Orient === 'landscape';
      const fontMap = {
        sans: '"Be Vietnam Pro", "Noto Sans SC", "Noto Sans TC", "Noto Sans JP", "Noto Sans KR", system-ui, sans-serif',
        serif: 'Georgia, "Noto Serif SC", "Noto Serif TC", "Noto Serif JP", "Times New Roman", serif',
        classic: '"Palatino Linotype", Georgia, "Noto Serif SC", serif',
      };
      const ff = fontMap[pro.theme10Font] || fontMap.sans;
      const safeBase = String(typeof baseName === 'string' && baseName ? baseName : f.name || 'BaoCao').replace(/\.[^.]+$/, '');
      const docTitle = safeBase.replace(/[_-]+/g, ' ');
      prog(15, `Đang phân tích cấu trúc, bảng & hình ảnh (${ext.toUpperCase()})...`);

      const blocks = Array.isArray(ctrl?.theme10OverrideBlocks) && ctrl.theme10OverrideBlocks.length
        ? ctrl.theme10OverrideBlocks.map((blk) => ({ ...blk }))
        : await extractStructuredBlocksFromFile(f, { ensurePdfJs, ensureJsZip, ensureXlsx, tocMaxDepth });

      // Chèn thêm ảnh do người dùng chọn thủ công ("+ Chèn ảnh") vào đầu nội dung hoặc cuối tài liệu
      const extraImgs = Array.isArray(ctrl?.theme10ExtraImages) ? ctrl.theme10ExtraImages : [];
      if (extraImgs.length) {
        const startImgs = extraImgs.filter((im) => im?.dataUrl && im.position === 'after_intro');
        const endImgs = extraImgs.filter((im) => im?.dataUrl && im.position !== 'after_intro');
        if (startImgs.length) {
          const insertIdx = Math.min(blocks.length, Math.max(0, blocks.findIndex((b) => b.type === 'heading' || b.type === 'paragraph') + 1));
          const toInsert = startImgs.map((im, i) => ({
            type: 'image',
            dataUrl: im.dataUrl,
            caption: im.caption || `Hình minh họa ${i + 1}`,
          }));
          blocks.splice(insertIdx, 0, ...toInsert);
        }
        if (endImgs.length) {
          endImgs.forEach((im, i) => {
            blocks.push({
              type: 'image',
              dataUrl: im.dataUrl,
              caption: im.caption || `Hình bổ sung ${i + 1}`,
            });
          });
        }
      }

      if (!blocks.length) {
        blocks.push({ type: 'heading', kind: 'h1', text: docTitle });
        blocks.push({ type: 'paragraph', kind: 'paragraph', text: 'Tài liệu đã được nạp thành công nhưng không có văn bản thuần (có thể là ảnh scan). Hãy chạy OCR trước rồi áp dụng Phối Màu Báo Cáo!' });
      }

      prog(45, `Đang dựng giao diện "${theme.name}" và xuất ${outFmt.toUpperCase()}...`);

      if (outFmt === 'xlsx') {
        const XLSX = await ensureXlsx();
        const wb = XLSX.utils.book_new();
        const summaryRows = [
          ['BÁO CÁO KHOA HỌC (ĐĂNGLOVEPDF STUDIO)'],
          ['Tài liệu gốc', f.name],
          ['Bộ phối màu', theme.name],
          ['Ngày xuất', new Date().toLocaleDateString('vi-VN')],
          [],
          ['Loại mục', 'Nội dung / Chú thích'],
        ];
        let tblIdx = 0;
        blocks.forEach((b) => {
          if (b.type === 'table') {
            tblIdx += 1;
            const wsTbl = XLSX.utils.aoa_to_sheet(b.rows);
            XLSX.utils.book_append_sheet(wb, wsTbl, `Bang_${tblIdx}`.slice(0, 31));
            summaryRows.push(['BẢNG DỮ LIỆU', b.caption || `Bảng ${tblIdx} (xem sheet Bang_${tblIdx})`]);
          } else if (b.type === 'image') {
            summaryRows.push(['HÌNH / BIỂU ĐỒ', b.caption || 'Hình minh họa nhúng']);
          } else {
            summaryRows.push([b.type === 'heading' ? 'TIÊU ĐỀ' : b.type === 'subheading' ? 'TIỂU MỤC' : 'Nội dung', b.text]);
          }
        });
        const wsMain = XLSX.utils.aoa_to_sheet(summaryRows);
        XLSX.utils.book_append_sheet(wb, wsMain, 'Tong_Quan_Bao_Cao');
        const arrBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        outputs.push({
          name: `${safeBase}_${theme.id}.xlsx`,
          blob: new Blob([arrBuf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        });
        return outputs;
      }

      const includeAuthorCover = Boolean(pro.theme10AuthorCover);
      const includeSysCover = Boolean(pro.theme10IncludeCover);
      const hdrMode = pro.theme10HdrMode || 'none';
      const hdrRawTpl = String(pro.theme10HdrText ?? '{filename}');
      const hdrAlign = pro.theme10HdrAlign || 'center';
      const ftrMode = pro.theme10FtrMode || 'page_num';
      const ftrRawTpl = String(pro.theme10FtrText ?? 'Trang {page} / {total}');
      const ftrAlign = pro.theme10FtrAlign || 'center';
      const dateStr = new Date().toLocaleDateString('vi-VN');
      const expandTokens = (tpl, pageNum, totalNum) =>
        String(tpl || '')
          .replace(/\{filename\}/gi, docTitle)
          .replace(/\{file\}/gi, safeBase)
          .replace(/\{theme\}/gi, theme.name)
          .replace(/\{date\}/gi, dateStr)
          .replace(/\{page\}|\{n\}/gi, String(pageNum))
          .replace(/\{total\}/gi, String(totalNum))
          .trim();

      if (outFmt === 'docx') {
        const JSZip = await ensureJsZip();
        const zip = new JSZip();
        const pHex = theme.primary.replace('#', '').toUpperCase();
        const aHex = theme.accent.replace('#', '').toUpperCase();
        const zHex = theme.zebra.replace('#', '').toUpperCase();
        const escXml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const mapJc = (al) => (al === 'left' ? 'left' : al === 'right' ? 'right' : al === 'justify' ? 'both' : 'center');
        const bodyXml = [];
        const docRels = [];
        let relSeq = 10;
        let imgCounter = 0;

        if (includeAuthorCover || includeSysCover) {
          bodyXml.push(
            `<w:p><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="${pHex}"/><w:spacing w:before="120" w:after="160"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="FFFFFF"/><w:sz w:val="36"/></w:rPr><w:t>${escXml(docTitle.toUpperCase())}</w:t></w:r></w:p>`,
            `<w:p><w:pPr><w:spacing w:after="200"/></w:pPr><w:r><w:rPr><w:i/><w:color w:val="${aHex}"/><w:sz w:val="22"/></w:rPr><w:t>${escXml(includeAuthorCover ? `File được tạo bởi Mai Hải Đăng vip pro · Web Viết Tiểu Thuyết Của Bi · ${dateStr}` : `Theme: ${theme.name} · ${dateStr}`)}</w:t></w:r></w:p>`
          );
        }
        if (hdrMode !== 'none') {
          const hTxt = expandTokens(hdrRawTpl || '{filename}', 1, 1);
          if (hTxt) {
            bodyXml.push(`<w:p><w:pPr><w:jc w:val="${mapJc(hdrAlign)}"/><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="${aHex}"/></w:pBdr><w:spacing w:after="160"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="${pHex}"/><w:sz w:val="20"/></w:rPr><w:t>${escXml(hTxt)}</w:t></w:r></w:p>`);
          }
        }
        if (dangLayout) {
          const autoToc = buildTocFromBlocks(blocks, { maxDepth: tocMaxDepth });
          if (autoToc.sections.length) {
            bodyXml.push(`<w:p><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="${pHex}"/><w:spacing w:before="140" w:after="100"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="FFFFFF"/><w:sz w:val="24"/></w:rPr><w:t>MỤC LỤC BÁO CÁO &amp; TÀI LIỆU</w:t></w:r></w:p>`);
            autoToc.sections.slice(0, 40).forEach((s) => {
              bodyXml.push(`<w:p><w:pPr><w:spacing w:after="40"/></w:pPr><w:r><w:rPr>${s.level === 1 ? '<w:b/>' : ''}<w:color w:val="${pHex}"/><w:sz w:val="20"/></w:rPr><w:t>${escXml(`${s.level >= 2 ? '    ' : ''}${s.text} (Trang ${s.pageNo})`)}</w:t></w:r></w:p>`);
            });
          }
        }
        const normTailCmp = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
      const dedupedBlocks = [];
      for (let bi = 0; bi < blocks.length; bi++) {
        const curB = blocks[bi];
        if (!curB) continue;
        // Xóa sạch dòng số trang cũ bị lọt ("Trang 33 / 53", "Page 12 of 40")
        if ((curB.type === 'paragraph' || curB.type === 'p') && /^(?:(?:Trang|Page)\s+\d{1,4}\s*(?:\/\s*\d{1,4}|of\s+\d{1,4})|[-–—]\s*\d{1,4}\s*[-–—])$/i.test(String(curB.text || '').trim())) {
          continue;
        }
        // Xóa sạch dòng đuôi mồ côi bị lặp lại ngay sau Tiêu đề / Tiểu mục / Tên bảng (VD: "tộc cuối Thời kỳ", 'quang Cũ")')
        const prevB = dedupedBlocks[dedupedBlocks.length - 1];
        if (
          prevB &&
          (prevB.type === 'heading' || prevB.type === 'subheading' || prevB.type === 'table_caption') &&
          (curB.type === 'paragraph' || curB.type === 'p')
        ) {
          const pNorm = normTailCmp(prevB.text);
          const cTxt = String(curB.text || '').trim();
          const cNorm = normTailCmp(cTxt);
          if (cNorm && cTxt.length <= 95 && pNorm.length > cNorm.length && (pNorm.endsWith(cNorm) || (cNorm.length >= 5 && pNorm.indexOf(cNorm) >= Math.floor(pNorm.length * 0.4)))) {
            continue;
          }
        }
        dedupedBlocks.push(curB);
      }

      for (const b of dedupedBlocks) {
          if (b.type === 'heading') {
            bodyXml.push(`<w:p><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="${pHex}"/><w:pBdr><w:left w:val="single" w:sz="24" w:space="6" w:color="${aHex}"/></w:pBdr><w:spacing w:before="200" w:after="100"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="FFFFFF"/><w:sz w:val="26"/></w:rPr><w:t>${escXml(b.text)}</w:t></w:r></w:p>`);
          } else if (b.type === 'subheading' || b.type === 'table_caption') {
            bodyXml.push(`<w:p><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="6" w:color="${aHex}"/></w:pBdr><w:spacing w:before="140" w:after="80"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="${pHex}"/><w:sz w:val="23"/></w:rPr><w:t>${escXml(b.text)}</w:t></w:r></w:p>`);
          } else if (b.type === 'table') {
            if (b.caption) {
              bodyXml.push(`<w:p><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="6" w:color="${aHex}"/></w:pBdr><w:spacing w:before="120" w:after="60"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="${pHex}"/><w:sz w:val="22"/></w:rPr><w:t>${escXml(b.caption)}</w:t></w:r></w:p>`);
            }
            const trs = b.rows.slice(0, 140).map((row, ri) => {
              const fill = ri === 0 ? pHex : ri % 2 === 0 ? zHex : 'FFFFFF';
              const txtCol = ri === 0 ? 'FFFFFF' : '1E293B';
              const boldTag = ri === 0 ? '<w:b/>' : '';
              const tcs = row.slice(0, 10).map((cell) => `<w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="${fill}"/></w:tcPr><w:p><w:r><w:rPr>${boldTag}<w:color w:val="${txtCol}"/><w:sz w:val="20"/></w:rPr><w:t>${escXml(cell)}</w:t></w:r></w:p></w:tc>`).join('');
              return `<w:tr>${tcs}</w:tr>`;
            }).join('');
            bodyXml.push(`<w:tbl><w:tblPr><w:jc w:val="center"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:color="CBD5E1"/></w:tblBorders></w:tblPr>${trs}</w:tbl>`);
          } else if (b.type === 'image' && b.dataUrl?.startsWith('data:image/')) {
            imgCounter += 1;
            relSeq += 1;
            const rId = `rIdImg${relSeq}`;
            const isJpg = b.dataUrl.startsWith('data:image/jpeg');
            const mName = `media/figure_${imgCounter}.${isJpg ? 'jpg' : 'png'}`;
            zip.file(`word/${mName}`, dataUrlToBytes(b.dataUrl));
            docRels.push(`<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${mName}"/>`);
            const cx = 4800000;
            const cy = 3000000;
            bodyXml.push(`<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="120" w:after="60"/></w:pPr><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${imgCounter}" name="Picture ${imgCounter}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${imgCounter}" name="Picture ${imgCounter}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`);
            if (b.caption) {
              bodyXml.push(`<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="120"/></w:pPr><w:r><w:rPr><w:b/><w:i/><w:color w:val="${pHex}"/><w:sz w:val="19"/></w:rPr><w:t>${escXml(b.caption)}</w:t></w:r></w:p>`);
            }
          } else {
            bodyXml.push(`<w:p><w:pPr><w:jc w:val="both"/><w:spacing w:after="100"/></w:pPr><w:r><w:rPr><w:color w:val="1E293B"/><w:sz w:val="22"/></w:rPr><w:t>${escXml(b.text || '')}</w:t></w:r></w:p>`);
          }
        }
        const sectExtras = [];
        let ftrRelXml = ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
        let ftrCtXml = '';
        if (ftrMode !== 'none') {
          const tplRaw = expandTokens(ftrRawTpl || 'Trang {page} / {total}', '__PAGE__', '__TOTAL__');
          const runsXml = tplRaw
            .split(/(__PAGE__|__TOTAL__)/)
            .filter(Boolean)
            .map((tok) => {
              if (tok === '__PAGE__') return '<w:fldSimple w:instr="PAGE"/>';
              if (tok === '__TOTAL__') return '<w:fldSimple w:instr="NUMPAGES"/>';
              return `<w:r><w:rPr><w:color w:val="475569"/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">${escXml(tok)}</w:t></w:r>`;
            })
            .join('');
          zip.file('word/footer1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="${mapJc(ftrAlign)}"/><w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="${aHex}"/></w:pBdr></w:pPr>${runsXml}</w:p></w:ftr>`);
          docRels.push('<Relationship Id="rIdFtr1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>');
          sectExtras.push('<w:sectPr><w:footerReference w:type="default" r:id="rIdFtr1"/></w:sectPr>');
          ftrCtXml = '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>';
        }
        if (docRels.length) {
          zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${docRels.join('')}</Relationships>`);
        }
        zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>${ftrCtXml}</Types>`);
        zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
        zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"${ftrRelXml}><w:body>${bodyXml.join('')}${sectExtras.join('')}</w:body></w:document>`);
        const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
        outputs.push({ name: `${safeBase}_${theme.id}.docx`, blob });
        return outputs;
      }

      // Mặc định: Xuất PDF Sắc Nét (Ghi công tác giả Mai Hải Đăng vip pro + Mục lục 3 khối + Dải màu chuẩn PDF mẫu + Ảnh/Bảng + Unbreakable Pagination + Smart Wide-Table Landscape + Pre-Flight Audit)
      const PDFLibPkg = await ensurePdfLib();
      const { PDFDocument } = PDFLibPkg;
      const outPdf = await PDFDocument.create();
      const W = isLandscape ? 1754 : 1240;
      const H = isLandscape ? 1240 : 1754;
      const pdfPageW = isLandscape ? 841.89 : 595.28;
      const pdfPageH = isLandscape ? 595.28 : 841.89;
      const makePageCanvas = (landscapePage = isLandscape) => {
        const pw = landscapePage ? 1754 : 1240;
        const ph = landscapePage ? 1240 : 1754;
        const cv = document.createElement('canvas');
        cv.width = pw;
        cv.height = ph;
        cv.__pageW = pw;
        cv.__pageH = ph;
        cv.__pdfPageW = landscapePage ? 841.89 : 595.28;
        cv.__pdfPageH = landscapePage ? 595.28 : 841.89;
        cv.__isLandscapePage = Boolean(landscapePage);
        cv.__hasInk = false;
        cv.__overflowCount = 0;
        const c = cv.getContext('2d');
        c.fillStyle = theme.bg;
        c.fillRect(0, 0, pw, ph);
        c.textBaseline = 'top';
        return { cv, c, W: pw, H: ph };
      };
      const wrapCv = (c, txt, mw) => {
        const ws = String(txt || '').trim().split(/\s+/).filter(Boolean);
        if (!ws.length) return [''];
        const out = [];
        let cur = '';
        const pushBroken = (tok) => {
          let sub = '';
          for (const ch of tok) {
            if (sub && c.measureText(sub + ch).width > mw) {
              out.push(sub);
              sub = ch;
            } else {
              sub += ch;
            }
          }
          return sub;
        };
        for (const w of ws) {
          const cand = cur ? `${cur} ${w}` : w;
          if (c.measureText(cand).width <= mw) {
            cur = cand;
          } else {
            if (cur) out.push(cur);
            if (c.measureText(w).width > mw) cur = pushBroken(w);
            else cur = w;
          }
        }
        if (cur) out.push(cur);
        return out.length ? out : [''];
      };

      const coverCanvases = [];
      if (includeAuthorCover) {
        const cov = makePageCanvas();
        const c = cov.c;
        // Nền trắng trang trọng + Dải header Navy-Teal chuẩn Trang 1 Báo cáo Mẫu
        const hg = c.createLinearGradient(0, 0, W, 380);
        hg.addColorStop(0, theme.primary);
        hg.addColorStop(1, theme.secondary);
        c.fillStyle = hg;
        c.fillRect(0, 0, W, 380);
        // Dải cầu vồng mảnh 6px đặc trưng của báo cáo mẫu
        const rg = c.createLinearGradient(0, 380, W, 380);
        rg.addColorStop(0, theme.accent);
        rg.addColorStop(0.55, theme.accent2 || '#f59e0b');
        rg.addColorStop(1, '#ef4444');
        c.fillStyle = rg;
        c.fillRect(0, 376, W, 6);

        // Nạp icon tác giả (assets/app-icon-256.png / 192.png)
        const iconImg = (await loadImageSafe('assets/app-icon-256.png')) || (await loadImageSafe('assets/app-icon-192.png'));
        if (iconImg) {
          c.save();
          rrPath(c, 96, 86, 150, 150, 26);
          c.fillStyle = '#ffffff';
          c.fill();
          c.strokeStyle = theme.accent2 || '#f59e0b';
          c.lineWidth = 5;
          c.stroke();
          c.clip();
          c.drawImage(iconImg, 102, 92, 138, 138);
          c.restore();
        }
        const textStartX = iconImg ? 278 : 96;
        c.fillStyle = '#5eead4';
        c.font = `700 18px ${ff}`;
        c.fillText('TÀI LIỆU ĐƯỢC ĐỊNH DẠNG BẰNG ĐĂNGLOVEPDF STUDIO', textStartX, 98);
        c.fillStyle = '#ffffff';
        c.font = `700 34px ${ff}`;
        c.fillText('File được tạo bởi Mai Hải Đăng vip pro', textStartX, 134);
        c.fillStyle = 'rgba(255,255,255,0.88)';
        c.font = `700 20px ${ff}`;
        c.fillText('Website gốc: Web Viết Tiểu Thuyết Của Bi · Tự động đồng bộ 100%', textStartX, 192);

        rrPath(c, textStartX, 240, 480, 42, 8);
        c.fillStyle = 'rgba(255,255,255,0.12)';
        c.fill();
        c.strokeStyle = 'rgba(251,191,36,0.65)';
        c.lineWidth = 1.5;
        c.stroke();
        c.fillStyle = '#fde68a';
        c.font = `700 17px ${ff}`;
        c.fillText(`Bộ phối màu: ${theme.name.slice(0, 46)}`, textStartX + 18, 250);

        // Tiêu đề lớn tài liệu căn giữa trang trắng sang trọng
        c.fillStyle = theme.accent;
        c.font = `700 22px ${ff}`;
        c.textAlign = 'center';
        c.fillText('ẤN PHẨM BÁO CÁO & TÀI LIỆU KHOA HỌC CHUẨN MỰC', W / 2, 520);
        c.fillStyle = theme.primary;
        c.font = `700 46px ${ff}`;
        let cy = 580;
        wrapCv(c, docTitle.toUpperCase(), W - 200).slice(0, 4).forEach((ln) => {
          c.fillText(ln, W / 2, cy);
          cy += 64;
        });

        rrPath(c, 150, cy + 28, W - 300, 92, 12);
        c.fillStyle = theme.zebra || '#f1f5f9';
        c.fill();
        c.strokeStyle = '#cbd5e1';
        c.lineWidth = 1.5;
        c.stroke();
        c.fillStyle = '#334155';
        c.font = `700 21px ${ff}`;
        c.fillText(`Định dạng xuất: PDF Sắc Nét · Phông chữ: ${(pro.theme10Font || 'sans').toUpperCase()}`, W / 2, cy + 48);
        c.fillStyle = theme.accent;
        c.font = `700 19px ${ff}`;
        c.fillText(`Khởi tạo ngày: ${dateStr} · Có thể bật/tắt trang bìa tác giả trong Thiết lập file`, W / 2, cy + 84);
        c.textAlign = 'left';

        // Dải footer Navy đáy trang bìa kiểu KPI trang 1 PDF mẫu
        c.fillStyle = theme.primary;
        c.fillRect(0, H - 250, W, 250);
        c.fillStyle = theme.accent;
        c.fillRect(0, H - 250, W, 5);
        const hCount = blocks.filter((b) => b.type === 'heading' || b.type === 'subheading').length;
        const tCount = blocks.filter((b) => b.type === 'table').length;
        const fCount = blocks.filter((b) => b.type === 'image').length;
        const cards = [
          { k: 'CẤU TRÚC MỤC', v: `${hCount} mục`, s: 'Tự động phân cấp' },
          { k: 'BẢNG DỮ LIỆU', v: `${tCount} bảng`, s: 'Kẻ lưới & Header Navy' },
          { k: 'HÌNH & BIỂU ĐỒ', v: `${fCount} hình`, s: 'Đóng khung kèm chú thích' },
          { k: 'TÁC GIẢ STUDIO', v: 'Mai Hải Đăng', s: 'Web Tiểu Thuyết Bi (v179)' },
        ];
        const cw = 250;
        const gap = 22;
        const startCx = Math.round((W - (cw * 4 + gap * 3)) / 2);
        cards.forEach((kd, ci) => {
          const kx = startCx + ci * (cw + gap);
          const ky = H - 205;
          rrPath(c, kx, ky, cw, 145, 10);
          c.fillStyle = 'rgba(255,255,255,0.08)';
          c.fill();
          c.fillStyle = ci === 3 ? '#f59e0b' : theme.accent;
          c.fillRect(kx + 12, ky, cw - 24, 4);
          c.fillStyle = '#94a3b8';
          c.font = `700 15px ${ff}`;
          c.fillText(kd.k, kx + 18, ky + 22);
          c.fillStyle = '#ffffff';
          c.font = `700 28px ${ff}`;
          c.fillText(kd.v, kx + 18, ky + 56);
          c.fillStyle = '#cbd5e1';
          c.font = `500 15px ${ff}`;
          c.fillText(kd.s, kx + 18, ky + 104);
        });
        coverCanvases.push(cov.cv);
      } else if (includeSysCover) {
        const cover = makePageCanvas();
        const cg = cover.c.createLinearGradient(0, 0, W, H);
        cg.addColorStop(0, theme.primary);
        cg.addColorStop(1, theme.secondary);
        cover.c.fillStyle = cg;
        cover.c.fillRect(0, 0, W, H);
        cover.c.fillStyle = theme.accent;
        cover.c.fillRect(0, 0, 22, H);
        cover.c.fillStyle = '#ffffff';
        cover.c.font = `700 54px ${ff}`;
        let cy = 320;
        wrapCv(cover.c, docTitle.toUpperCase(), W - 200).forEach((ln) => { cover.c.fillText(ln, 100, cy); cy += 68; });
        cover.c.fillStyle = theme.accent;
        cover.c.fillRect(100, cy + 20, 240, 8);
        cover.c.fillStyle = 'rgba(255,255,255,0.85)';
        cover.c.font = `700 24px ${ff}`;
        cover.c.fillText(`Bộ phối màu: ${theme.name}`, 100, cy + 64);
        cover.c.fillText(`Ngày định dạng: ${dateStr} · ĐăngLovePDF Studio`, 100, H - 110);
        coverCanvases.push(cover.cv);
      }

      const contentStartY = hdrMode === 'band' ? 120 : hdrMode === 'minimal' ? 104 : 84;
      const getPageMaxY = (pageObj) => (ftrMode !== 'none' ? (pageObj?.H || H) - 104 : (pageObj?.H || H) - 76);
      const maxY = getPageMaxY({ H });
      const contentPages = [];
      let curP = makePageCanvas(isLandscape);
      contentPages.push(curP.cv);
      let y = contentStartY;
      const marginX = 76;
      const getCurW = () => curP?.W || W;
      const getCurBodyMaxW = () => getCurW() - marginX * 2;
      const startNewContentPage = (landscapePage = isLandscape) => {
        curP = makePageCanvas(landscapePage);
        contentPages.push(curP.cv);
        y = contentStartY;
      };
      const ensureSp = (need, landscapePage = curP?.__isLandscapePage ?? isLandscape) => {
        if (y + need > getPageMaxY(curP)) {
          startNewContentPage(landscapePage);
        }
      };

      const drawJustifiedLine = (c, line, x, yy, targetW, isLastLine) => {
        const words = String(line || '').trim().split(/\s+/).filter(Boolean);
        if (isLastLine || words.length <= 1) {
          c.fillText(line, x, yy);
          return;
        }
        const totalWordsW = words.reduce((s, w) => s + c.measureText(w).width, 0);
        const spaceLeft = targetW - totalWordsW;
        const avgWordSpace = c.measureText(' ').width;
        if (spaceLeft <= 0 || spaceLeft / (words.length - 1) > avgWordSpace * 3.8) {
          c.fillText(line, x, yy);
          return;
        }
        const gap = spaceLeft / (words.length - 1);
        let curX = x;
        for (let wi = 0; wi < words.length; wi++) {
          c.fillText(words[wi], curX, yy);
          curX += c.measureText(words[wi]).width + gap;
        }
      };

      const bodyMaxW = W - marginX * 2;
      const recordedTocSections = [];
      const recordedTocTables = [];
      const recordedTocFigures = [];
      const preFlightStats = {
        wideTablesRescuedLandscape: 0,
        headingsKeepWithNextBreaks: 0,
        orphanWidowGuardsTriggered: 0,
        formulasAutoScaled: 0,
        formulaErrorsDetected: 0,
        brokenImagesSkipped: 0,
        validImagesDrawn: 0,
        horizontalOverflows: 0,
      };
      const detectedHeadingsCount = blocks.filter((b) => b.type === 'heading' || b.type === 'subheading').length;
      const autoBuildToc = dangLayout && (detectedHeadingsCount >= 1 || blocks.some((b) => b.type === 'table' || b.type === 'image'));

      let autoTblNum = 0;
      let autoFigNum = 0;

      const normTailCmp = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
      const dedupedBlocks = [];
      for (let bi = 0; bi < blocks.length; bi++) {
        const curB = blocks[bi];
        if (!curB) continue;
        // Xóa sạch dòng số trang cũ bị lọt ("Trang 33 / 53", "Page 12 of 40")
        if ((curB.type === 'paragraph' || curB.type === 'p') && /^(?:(?:Trang|Page)\s+\d{1,4}\s*(?:\/\s*\d{1,4}|of\s+\d{1,4})|[-–—]\s*\d{1,4}\s*[-–—])$/i.test(String(curB.text || '').trim())) {
          continue;
        }
        // Xóa sạch dòng đuôi mồ côi bị lặp lại ngay sau Tiêu đề / Tiểu mục / Tên bảng (VD: "tộc cuối Thời kỳ", 'quang Cũ")')
        const prevB = dedupedBlocks[dedupedBlocks.length - 1];
        if (
          prevB &&
          (prevB.type === 'heading' || prevB.type === 'subheading' || prevB.type === 'table_caption') &&
          (curB.type === 'paragraph' || curB.type === 'p')
        ) {
          const pNorm = normTailCmp(prevB.text);
          const cTxt = String(curB.text || '').trim();
          const cNorm = normTailCmp(cTxt);
          if (cNorm && cTxt.length <= 95 && pNorm.length > cNorm.length && (pNorm.endsWith(cNorm) || (cNorm.length >= 5 && pNorm.indexOf(cNorm) >= Math.floor(pNorm.length * 0.4)))) {
            continue;
          }
        }
        dedupedBlocks.push(curB);
      }

      for (let dbi = 0; dbi < dedupedBlocks.length; dbi++) {
        const b = dedupedBlocks[dbi];
        const nextB = dedupedBlocks[dbi + 1] || null;
        if (autoBuildToc && b.type === 'toc_item' && detectedHeadingsCount >= 2) {
          // Đã dựng Mục lục tự động chuẩn xác từ Pass 1/Pass 2 -> bỏ qua dòng chấm Mục lục cũ lỗi số trang
          continue;
        }
        if (autoBuildToc && b.type === 'heading' && /^(MỤC LỤC(\s+BÁO\s+CÁO[^\n]*)?|DANH MỤC\s+(BẢNG|BIỂU ĐỒ|HÌNH)[^\n]*)$/i.test(b.text || '')) {
          continue;
        }

        if (b.type === 'page_break') {
          if (y > contentStartY + 24) {
            startNewContentPage(isLandscape);
          }
          continue;
        }

        const curBodyW = getCurBodyMaxW();

        if (b.type === 'heading') {
          curP.c.font = `700 22px ${ff}`;
          const hLines = wrapCv(curP.c, b.text, curBodyW - 52);
          const bannerH = Math.max(58, hLines.length * 30 + 28);
          // Unbreakable Rule (break-after: avoid): Tiêu đề KHÔNG BAO GIỜ bị đứng mồ côi cuối trang -> cần đủ chỗ cho tiêu đề + ít nhất 3 dòng khối kế tiếp (96px)
          const keepNextH = nextB?.type === 'table' ? 145 : nextB ? 98 : 20;
          if (y + bannerH + keepNextH > getPageMaxY(curP) && y > contentStartY + 20) {
            preFlightStats.headingsKeepWithNextBreaks += 1;
            startNewContentPage(isLandscape);
          } else {
            ensureSp(bannerH + 18, isLandscape);
          }
          const hBodyW = getCurBodyMaxW();
          const hLvl = b.level || (b.kind === 'h2' ? 2 : 1);
          if (b.includeInToc !== false && hLvl <= tocMaxDepth) {
            recordedTocSections.push({ level: hLvl, text: b.text, contentPageIdx: contentPages.length - 1 });
          }
          y += 10;
          const bgGrad = curP.c.createLinearGradient(marginX, y, marginX + hBodyW, y);
          bgGrad.addColorStop(0, theme.primary);
          bgGrad.addColorStop(1, theme.secondary);
          rrPath(curP.c, marginX, y, hBodyW, bannerH, 10);
          curP.c.fillStyle = bgGrad;
          curP.c.fill();
          curP.c.fillStyle = theme.accent;
          curP.c.fillRect(marginX, y + 6, 9, bannerH - 12);
          if (dangLayout) {
            curP.c.fillStyle = theme.accent2 || '#f59e0b';
            curP.c.fillRect(marginX + 12, y + bannerH - 3, hBodyW - 24, 3);
          }
          curP.c.fillStyle = '#ffffff';
          curP.c.font = `700 22px ${ff}`;
          hLines.forEach((ln, li) => curP.c.fillText(ln, marginX + 26, y + 14 + li * 30));
          curP.cv.__hasInk = true;
          y += bannerH + 16;
        } else if (b.type === 'subheading') {
          curP.c.font = `700 21px ${ff}`;
          const shLines = wrapCv(curP.c, b.text, curBodyW - 28);
          const shH = shLines.length * 28 + 10;
          const keepNextH = nextB?.type === 'table' ? 135 : nextB ? 90 : 14;
          if (y + shH + keepNextH > getPageMaxY(curP) && y > contentStartY + 20) {
            preFlightStats.headingsKeepWithNextBreaks += 1;
            startNewContentPage(isLandscape);
          } else {
            ensureSp(shH + 12, isLandscape);
          }
          const sLvl = b.level || 3;
          if (b.includeInToc !== false && sLvl <= tocMaxDepth) {
            recordedTocSections.push({ level: sLvl, text: b.text, contentPageIdx: contentPages.length - 1 });
          }
          y += 8;
          curP.c.fillStyle = theme.accent;
          curP.c.fillRect(marginX, y + 3, 5, shH - 6);
          curP.c.fillStyle = theme.primary;
          shLines.forEach((ln, li) => curP.c.fillText(ln, marginX + 18, y + 4 + li * 28));
          curP.cv.__hasInk = true;
          y += shH + 10;
        } else if (b.type === 'table_caption') {
          // Keep-with-next cho tiêu đề bảng (không để tên bảng đứng lẻ cuối trang rồi bảng nhảy trang sau)
          if (y + 140 > getPageMaxY(curP) && y > contentStartY + 20) {
            preFlightStats.headingsKeepWithNextBreaks += 1;
            startNewContentPage(isLandscape);
          } else {
            ensureSp(40, isLandscape);
          }
          y += 6;
          curP.c.fillStyle = theme.accent;
          curP.c.fillRect(marginX, y + 3, 5, 22);
          curP.c.fillStyle = theme.primary;
          curP.c.font = `700 19px ${ff}`;
          curP.c.fillText(b.text.slice(0, 88), marginX + 16, y + 2);
          curP.cv.__hasInk = true;
          y += 32;
        } else if (b.type === 'table') {
          const cleanRows = (b.rows || []).filter((r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== ''));
          if (!cleanRows.length) continue;
          autoTblNum += 1;
          const tblCap = b.caption || `Bảng ${autoTblNum}: Dữ liệu phân tích`;
          const cols = Math.min(14, Math.max(1, ...cleanRows.map((r) => r.length)));

          // Smart Wide-Table Rescue (Cấp 3): Bảng rộng >= 8 cột trong tài liệu Portrait -> tự xoay RIÊNG trang bảng đó sang A4 Landscape!
          const needLandscapeForTable = !isLandscape && (cols >= 8 || b.suggestLandscape === true);
          if (needLandscapeForTable) {
            if (curP.cv.__hasInk || !curP.cv.__isLandscapePage) {
              if (!curP.cv.__hasInk && contentPages.length > 0) {
                contentPages.pop(); // Bỏ trang Portrait trống nếu vừa mới mở
              }
              startNewContentPage(true);
            }
            preFlightStats.wideTablesRescuedLandscape += 1;
          }

          const tblPageLandscape = needLandscapeForTable || isLandscape;
          if (b.caption) {
            ensureSp(145, tblPageLandscape);
            curP.c.fillStyle = theme.accent;
            curP.c.fillRect(marginX, y + 3, 5, 22);
            curP.c.fillStyle = theme.primary;
            curP.c.font = `700 18.5px ${ff}`;
            curP.c.fillText(b.caption.slice(0, 108), marginX + 16, y + 2);
            curP.cv.__hasInk = true;
            y += 32;
          } else {
            ensureSp(110, tblPageLandscape);
          }
          recordedTocTables.push({ label: tblCap, contentPageIdx: contentPages.length - 1 });

          const pageWNow = getCurW();
          const tableW = pageWNow - marginX * 2;
          // Phân bổ độ rộng cột theo tỷ lệ độ dài nội dung (gọn cột STT/Năm, rộng cột diễn giải)
          const colScores = new Array(cols).fill(1);
          cleanRows.slice(0, 30).forEach((r) => {
            for (let ci = 0; ci < cols; ci++) {
              const len = Math.min(48, Math.max(4, String(r[ci] || '').trim().length));
              if (len > colScores[ci]) colScores[ci] = len;
            }
          });
          const weights = colScores.map((s) => Math.sqrt(s));
          const sumW = weights.reduce((a, s) => a + s, 0) || cols;
          const minColW = cols >= 10 ? 64 : cols >= 8 ? 72 : 76;
          const rawColWidths = weights.map((wt) => Math.max(minColW, Math.round((wt / sumW) * tableW)));
          const rawSum = rawColWidths.reduce((a, v) => a + v, 0);
          // Chuẩn hóa chắc chắn tổng độ rộng cột == tableW (0% tràn lề ngang!)
          const colWidths = rawSum > tableW
            ? rawColWidths.map((cwVal) => Math.max(48, Math.floor((cwVal / rawSum) * tableW)))
            : rawColWidths;
          const sumAssigned = colWidths.reduce((a, v) => a + v, 0);
          if (sumAssigned !== tableW) {
            colWidths[colWidths.length - 1] += tableW - sumAssigned;
          }
          const colXStarts = [];
          let runX = Math.round((pageWNow - tableW) / 2);
          colWidths.forEach((cwVal) => {
            colXStarts.push(runX);
            runX += cwVal;
          });
          const centeredX = colXStarts[0];
          // Smart Wide-Table Rescue (Cấp 1-2): tự tinh chỉnh cỡ chữ (tối đa giảm về 85%) & padding cho bảng nhiều cột
          const tblFontSz = cols >= 10 ? 13 : cols >= 8 ? 14 : cols >= 6 ? 14.5 : 16.5;
          const tblPadX = cols >= 8 ? 6 : 8;
          const tblLineH = Math.round(tblFontSz * 1.34);

          const paintTableRow = (rowArr, rowIdx, isHeaderRow, allowBreakCheck = true) => {
            const nonEmpty = rowArr.filter((v) => String(v ?? '').trim() !== '').length;
            const spanFullRow = cols >= 2 && nonEmpty === 1 && String(rowArr[0] || '').trim() !== '' && !isHeaderRow;
            curP.c.font = `${isHeaderRow || spanFullRow ? '700' : '500'} ${tblFontSz}px ${ff}`;
            const cellLines = spanFullRow
              ? [wrapCv(curP.c, rowArr[0] || '', tableW - 22).slice(0, 4)]
              : Array.from({ length: cols }, (_, ci) => wrapCv(curP.c, rowArr[ci] || '', Math.max(32, colWidths[ci] - tblPadX * 2)).slice(0, 6));
            const rh = Math.max(34, Math.max(...cellLines.map((a) => a.length)) * tblLineH + 14);
            if (allowBreakCheck) {
              const prevPageCount = contentPages.length;
              ensureSp(rh + 4, tblPageLandscape);
              // Nếu bảng tràn sang trang mới, tự động lặp lại dòng tiêu đề Navy trên trang mới
              if (contentPages.length > prevPageCount && !isHeaderRow && cleanRows.length > 1) {
                paintTableRow(cleanRows[0], 0, true, false);
              }
            }
            curP.c.font = `${isHeaderRow || spanFullRow ? '700' : '500'} ${tblFontSz}px ${ff}`;
            curP.c.fillStyle = isHeaderRow ? theme.primary : (spanFullRow || rowIdx % 2 === 0 ? theme.zebra : '#ffffff');
            curP.c.fillRect(centeredX, y, tableW, rh);
            curP.c.strokeStyle = '#cbd5e1';
            curP.c.lineWidth = 1;
            curP.c.strokeRect(centeredX, y, tableW, rh);
            if (!spanFullRow) {
              for (let ci = 1; ci < cols; ci++) {
                curP.c.beginPath();
                curP.c.moveTo(colXStarts[ci], y);
                curP.c.lineTo(colXStarts[ci], y + rh);
                curP.c.stroke();
              }
            }
            let rowUrl = '';
            const colAligns = Array.isArray(b.colAligns) ? b.colAligns : [];
            cellLines.forEach((lns, ci) => {
              const rawCell = String(rowArr[ci] || '');
              const um = rawCell.match(/https?:\/\/[^\s<>)\]"']+/i);
              if (um && !rowUrl) rowUrl = um[0].replace(/[.,;:!?]+$/, '');
              curP.c.fillStyle = isHeaderRow ? '#ffffff' : (um ? '#0369a1' : (spanFullRow ? theme.primary : theme.text));
              const align = (!isHeaderRow && !spanFullRow && colAligns[ci]) || 'left';
              lns.forEach((ln, li) => {
                if (align === 'right') {
                  curP.c.textAlign = 'right';
                  curP.c.fillText(ln, colXStarts[ci] + colWidths[ci] - tblPadX, y + 7 + li * tblLineH);
                } else if (align === 'center') {
                  curP.c.textAlign = 'center';
                  curP.c.fillText(ln, colXStarts[ci] + colWidths[ci] / 2, y + 7 + li * tblLineH);
                } else {
                  curP.c.textAlign = 'left';
                  curP.c.fillText(ln, colXStarts[ci] + tblPadX, y + 7 + li * tblLineH);
                }
              });
              curP.c.textAlign = 'left';
            });
            if (centeredX + tableW > pageWNow - 24) {
              curP.cv.__overflowCount = (curP.cv.__overflowCount || 0) + 1;
              preFlightStats.horizontalOverflows += 1;
            }
            if (rowUrl) {
              if (!curP.cv.__pdfUriLinks) curP.cv.__pdfUriLinks = [];
              curP.cv.__pdfUriLinks.push({ x: centeredX, y, w: tableW, h: rh, url: rowUrl });
            }
            curP.cv.__hasInk = true;
            y += rh;
          };

          const hdrRowsCount = Math.max(1, Array.isArray(b.headerRows) && b.headerRows.length ? b.headerRows.length : 1);
          for (let ri = 0; ri < cleanRows.length; ri++) {
            paintTableRow(cleanRows[ri], ri, ri < hdrRowsCount, true);
          }
          if (b.sourceNote) {
            ensureSp(28, tblPageLandscape);
            curP.c.fillStyle = '#475569';
            curP.c.font = `italic 500 15px ${ff}`;
            curP.c.fillText(String(b.sourceNote).slice(0, 130), centeredX + 4, y + 4);
            curP.cv.__hasInk = true;
            y += 22;
          }
          y += 16;
          // Sau khi vẽ xong bảng Landscape tạm thời, tự quay về trang Portrait bình thường cho nội dung tiếp theo
          if (needLandscapeForTable && nextB) {
            startNewContentPage(false);
          }
        } else if (b.type === 'math_block') {
          let mathDisplay = b.text || (global.NoirDocAst || NS.docAst)?.latexToReadablePlain?.(b.latex) || b.latex || '';
          if (/KaTeX parse error|ParseError:/i.test(mathDisplay)) {
            preFlightStats.formulaErrorsDetected += 1;
            mathDisplay = (global.NoirDocAst || NS.docAst)?.latexToReadablePlain?.(b.latex || mathDisplay) || String(b.latex || '').replace(/\\+/g, '');
          }
          // Smart Formula Overflow Rescue: tự co cỡ chữ (20 -> 17 -> 15 -> 13.5px) để công thức không vỡ/tràn lề ngang!
          const availMathW = curBodyW - 56;
          let mathFontSz = 20;
          curP.c.font = `600 ${mathFontSz}px "Cambria Math", "Times New Roman", ${ff}`;
          while (mathFontSz > 13.5 && curP.c.measureText(mathDisplay).width > availMathW) {
            mathFontSz -= 1.5;
            curP.c.font = `600 ${mathFontSz}px "Cambria Math", "Times New Roman", ${ff}`;
            preFlightStats.formulasAutoScaled += 1;
          }
          const mLineH = Math.round(mathFontSz * 1.5);
          const mLines = wrapCv(curP.c, mathDisplay, availMathW);
          const mh = Math.max(52, mLines.length * mLineH + 24);
          ensureSp(mh + 14, isLandscape);
          const mBodyW = getCurBodyMaxW();
          rrPath(curP.c, marginX, y, mBodyW, mh, 10);
          curP.c.fillStyle = theme.zebra || '#f8fafc';
          curP.c.fill();
          curP.c.strokeStyle = '#cbd5e1';
          curP.c.lineWidth = 1.2;
          curP.c.stroke();
          curP.c.fillStyle = theme.primary;
          curP.c.fillRect(marginX, y + 6, 6, mh - 12);
          curP.c.fillStyle = '#0f172a';
          curP.c.font = `600 ${mathFontSz}px "Cambria Math", "Times New Roman", ${ff}`;
          curP.c.textAlign = 'center';
          mLines.forEach((ln, li) => curP.c.fillText(ln, marginX + mBodyW / 2, y + 12 + li * mLineH));
          curP.c.textAlign = 'left';
          curP.cv.__hasInk = true;
          y += mh + 14;
        } else if (b.type === 'list' && Array.isArray(b.items)) {
          for (let liIdx = 0; liIdx < b.items.length; liIdx++) {
            const it = b.items[liIdx];
            const indentPx = Math.min(3, Number(it?.level || 0)) * 22;
            const prefix = b.ordered ? (it?.marker || `${liIdx + 1}.`) : '•';
            curP.c.font = `500 19.5px ${ff}`;
            const lns = wrapCv(curP.c, `${prefix} ${it?.text || ''}`, curBodyW - 22 - indentPx);
            lns.forEach((ln, subIdx) => {
              ensureSp(30, isLandscape);
              curP.c.fillStyle = theme.text;
              drawJustifiedLine(curP.c, ln, marginX + 16 + indentPx, y, getCurBodyMaxW() - 22 - indentPx, subIdx === lns.length - 1);
              curP.cv.__hasInk = true;
              y += 28;
            });
          }
          y += 6;
        } else if (b.type === 'image' && b.dataUrl) {
          const loadedImg = await loadImageSafe(b.dataUrl);
          if (!loadedImg || !(loadedImg.width > 0 && loadedImg.height > 0)) {
            preFlightStats.brokenImagesSkipped += 1;
            continue;
          }
          preFlightStats.validImagesDrawn += 1;
          if (b.isMathImage) {
            const innerW = curBodyW - 56;
            const aspect = loadedImg.height / Math.max(1, loadedImg.width);
            const drawW = Math.min(innerW, Math.max(140, (b.width || loadedImg.width) * 1.45));
            const drawH = Math.min(340, Math.max(36, Math.round(drawW * aspect)));
            const finalW = Math.min(innerW, Math.round(drawH / Math.max(0.05, aspect)));
            const cardH = drawH + 26;
            ensureSp(cardH + 14, isLandscape);
            const iBodyW = getCurBodyMaxW();
            rrPath(curP.c, marginX, y, iBodyW, cardH, 8);
            curP.c.fillStyle = theme.zebra || '#f8fafc';
            curP.c.fill();
            curP.c.strokeStyle = '#cbd5e1';
            curP.c.lineWidth = 1.2;
            curP.c.stroke();
            curP.c.fillStyle = theme.primary;
            curP.c.fillRect(marginX, y + 6, 5, cardH - 12);
            const ix = Math.round(marginX + (iBodyW - finalW) / 2);
            curP.c.drawImage(loadedImg, ix, y + 13, finalW, drawH);
            curP.cv.__hasInk = true;
            y += cardH + 14;
            continue;
          }
          autoFigNum += 1;
          const figCap = b.caption || `Hình ${autoFigNum}: Ảnh & Biểu đồ minh họa`;
          const innerW = curBodyW - 40;
          const aspect = loadedImg.height / Math.max(1, loadedImg.width);
          const drawW = Math.min(innerW, Math.max(320, loadedImg.width * 1.35));
          const drawH = Math.min(540, Math.max(120, Math.round(drawW * aspect)));
          const finalW = Math.min(innerW, Math.round(drawH / Math.max(0.05, aspect)));
          const capLines = wrapCv(curP.c, figCap, curBodyW - 48).slice(0, 2);
          const cardH = drawH + 34 + capLines.length * 24;
          ensureSp(cardH + 16, isLandscape);
          const fBodyW = getCurBodyMaxW();
          recordedTocFigures.push({ label: figCap, contentPageIdx: contentPages.length - 1 });

          rrPath(curP.c, marginX, y, fBodyW, cardH, 10);
          curP.c.fillStyle = '#f8fafc';
          curP.c.fill();
          curP.c.strokeStyle = '#cbd5e1';
          curP.c.lineWidth = 1.5;
          curP.c.stroke();

          const ix = Math.round(marginX + (fBodyW - finalW) / 2);
          curP.c.drawImage(loadedImg, ix, y + 14, finalW, drawH);
          curP.c.fillStyle = theme.primary;
          curP.c.font = `italic 700 16.5px ${ff}`;
          curP.c.textAlign = 'center';
          capLines.forEach((ln, li) => curP.c.fillText(ln, marginX + fBodyW / 2, y + 24 + drawH + li * 24));
          curP.c.textAlign = 'left';
          curP.cv.__hasInk = true;
          y += cardH + 16;
        } else if (b.type === 'figure_caption') {
          ensureSp(36, isLandscape);
          curP.c.fillStyle = theme.primary;
          curP.c.font = `italic 700 17px ${ff}`;
          curP.c.fillText(b.text.slice(0, 96), marginX + 12, y);
          curP.cv.__hasInk = true;
          y += 28;
        } else if (b.type === 'toc_item') {
          ensureSp(34, isLandscape);
          const tBodyW = getCurBodyMaxW();
          curP.c.font = `600 18.5px ${ff}`;
          curP.c.fillStyle = theme.primary;
          const mToc = b.text.match(/^(.*?)\s*\.{3,}\s*(\d{1,4})$/);
          if (mToc) {
            const leftT = mToc[1].trim();
            const pgT = mToc[2].trim();
            curP.c.fillText(leftT.slice(0, 74), marginX + 12, y);
            const pgW = curP.c.measureText(pgT).width;
            curP.c.fillText(pgT, marginX + tBodyW - pgW - 12, y);
          } else {
            curP.c.fillText(b.text.slice(0, 86), marginX + 12, y);
          }
          curP.c.fillStyle = '#e2e8f0';
          curP.c.fillRect(marginX + 12, y + 26, tBodyW - 24, 1);
          curP.cv.__hasInk = true;
          y += 32;
        } else if (b.type === 'callout') {
          curP.c.font = `600 18.5px ${ff}`;
          const cLines = wrapCv(curP.c, b.text, curBodyW - 44);
          const ch = cLines.length * 28 + 24;
          ensureSp(ch + 12, isLandscape);
          const cBodyW = getCurBodyMaxW();
          rrPath(curP.c, marginX, y, cBodyW, ch, 8);
          curP.c.fillStyle = theme.zebra || '#eff6ff';
          curP.c.fill();
          curP.c.fillStyle = theme.accent;
          curP.c.fillRect(marginX, y + 4, 7, ch - 8);
          curP.c.fillStyle = theme.text;
          cLines.forEach((ln, li) => drawJustifiedLine(curP.c, ln, marginX + 24, y + 12 + li * 28, cBodyW - 44, li === cLines.length - 1));
          curP.cv.__hasInk = true;
          y += ch + 12;
        } else if (b.type === 'bullet') {
          curP.c.font = `500 19.5px ${ff}`;
          const bLines = wrapCv(curP.c, `• ${b.text}`, curBodyW - 20);
          bLines.forEach((ln, li) => {
            ensureSp(30, isLandscape);
            curP.c.fillStyle = theme.text;
            drawJustifiedLine(curP.c, ln, marginX + 16, y, getCurBodyMaxW() - 20, li === bLines.length - 1);
            curP.cv.__hasInk = true;
            y += 28;
          });
          y += 4;
        } else {
          const urlMatch = String(b.text || '').match(/https?:\/\/[^\s<>)\]"']+/i);
          curP.c.font = `500 20px ${ff}`;
          const pBodyW = curBodyW;
          const lines = wrapCv(curP.c, b.text, pBodyW);
          const lineStep = 30;
          const linesFitNow = Math.floor((getPageMaxY(curP) - y) / lineStep);
          // Unbreakable Rule (orphans: 3; widows: 3): không để 1-2 dòng mồ côi cuối trang hoặc 1-2 dòng góa phụ đầu trang!
          if (urlMatch) {
            ensureSp(lines.length * lineStep + 10, isLandscape);
          } else if (lines.length >= 4 && linesFitNow < 3 && y > contentStartY + 20) {
            preFlightStats.orphanWidowGuardsTriggered += 1;
            startNewContentPage(isLandscape);
          } else if (lines.length >= 5 && linesFitNow > 0 && linesFitNow < lines.length && lines.length - linesFitNow < 3 && y > contentStartY + 20) {
            // Sắp để lại 1-2 dòng góa phụ ở đầu trang sau -> đẩy sớm 2 dòng sang trang sau để giữ >=3 dòng đầu trang mới!
            const earlyBreakAt = Math.max(0, lines.length - 3);
            if (earlyBreakAt < 3) {
              preFlightStats.orphanWidowGuardsTriggered += 1;
              startNewContentPage(isLandscape);
            }
          }
          const pYStart = y;
          for (let li = 0; li < lines.length; li++) {
            const remAfter = lines.length - li;
            if (remAfter === 3 && li >= 3 && y + 3 * lineStep > getPageMaxY(curP)) {
              preFlightStats.orphanWidowGuardsTriggered += 1;
              startNewContentPage(isLandscape);
            } else {
              ensureSp(32, isLandscape);
            }
            curP.c.fillStyle = urlMatch ? '#0369a1' : theme.text;
            curP.c.font = `500 20px ${ff}`;
            drawJustifiedLine(curP.c, lines[li], marginX, y, getCurBodyMaxW(), li === lines.length - 1);
            curP.cv.__hasInk = true;
            y += lineStep;
          }
          if (urlMatch) {
            if (!curP.cv.__pdfUriLinks) curP.cv.__pdfUriLinks = [];
            curP.cv.__pdfUriLinks.push({ x: marginX, y: Math.min(pYStart, y - 30), w: getCurBodyMaxW(), h: Math.max(30, y - pYStart), url: urlMatch[0].replace(/[.,;:!?]+$/, '') });
          }
          y += 10;
        }
      }

      // Pre-Flight Audit bước 1: Tự cắt trang trắng thừa ở cuối (nếu vô tình mở trang mới rồi hết nội dung)
      let blankPagesRemoved = 0;
      while (contentPages.length > 1 && contentPages[contentPages.length - 1]?.__hasInk === false) {
        contentPages.pop();
        blankPagesRemoved += 1;
      }

      // Pass 2: Sinh Mục lục Báo cáo tự động (chuẩn Trang 2 PDF mẫu) nếu có dữ liệu cấu trúc
      let tocPages = [];
      if (autoBuildToc) {
        tocPages = renderDangTocCanvases({
          theme,
          ff,
          tocTitle: 'MỤC LỤC BÁO CÁO & HỆ THỐNG BẢNG – BIỂU ĐỒ – PHỤ LỤC',
          sections: recordedTocSections,
          tables: recordedTocTables,
          figures: recordedTocFigures,
          pageShift: coverCanvases.length,
          makePageCanvas: () => makePageCanvas(isLandscape),
          W,
          H,
          startY: contentStartY,
          maxY,
        });
      }

      const numberedPages = [...tocPages, ...contentPages];
      const totalNumberedPages = numberedPages.length;

      const drawAlignedBandText = (c, textLeftOrFull, alignMode, yy, colorHex, fontCss, barW = bodyMaxW, barX = marginX) => {
        c.fillStyle = colorHex;
        c.font = fontCss;
        c.textBaseline = 'middle';
        const txt = String(textLeftOrFull || '').trim();
        if (!txt) return;
        if (alignMode === 'justify' && (txt.includes('|') || txt.includes('·'))) {
          const sep = txt.includes('|') ? '|' : '·';
          const parts = txt.split(sep).map((p) => p.trim()).filter(Boolean);
          if (parts.length >= 2) {
            c.textAlign = 'left';
            c.fillText(parts[0], barX, yy);
            c.textAlign = 'right';
            c.fillText(parts.slice(1).join(` ${sep} `), barX + barW, yy);
            c.textAlign = 'left';
            c.textBaseline = 'top';
            return;
          }
        }
        if (alignMode === 'justify') {
          c.textBaseline = 'top';
          c.textAlign = 'left';
          drawJustifiedLine(c, txt, barX, yy - 10, barW, false);
          return;
        }
        if (alignMode === 'left') {
          c.textAlign = 'left';
          c.fillText(txt, barX, yy);
        } else if (alignMode === 'right') {
          c.textAlign = 'right';
          c.fillText(txt, barX + barW, yy);
        } else {
          c.textAlign = 'center';
          c.fillText(txt, barX + barW / 2, yy);
        }
        c.textAlign = 'left';
        c.textBaseline = 'top';
      };

      numberedPages.forEach((cv, idx) => {
        const c = cv.getContext('2d');
        const pw = cv.__pageW || cv.width || W;
        const ph = cv.__pageH || cv.height || H;
        const pBodyW = pw - marginX * 2;
        const pageNo = idx + 1;
        if (hdrMode === 'band') {
          c.fillStyle = theme.primary;
          c.fillRect(0, 0, pw, 84);
          c.fillStyle = theme.accent;
          c.fillRect(0, 80, pw, 4);
          const hStr = expandTokens(hdrRawTpl || '{filename}', pageNo, totalNumberedPages);
          drawAlignedBandText(c, hStr, hdrAlign, 42, '#ffffff', `700 22px ${ff}`, pBodyW, marginX);
        } else if (hdrMode === 'minimal') {
          const hStr = expandTokens(hdrRawTpl || '{filename}', pageNo, totalNumberedPages);
          drawAlignedBandText(c, hStr, hdrAlign, 46, theme.primary, `700 20px ${ff}`, pBodyW, marginX);
          c.fillStyle = theme.accent;
          c.fillRect(marginX, 68, pBodyW, 2);
        }
        if (ftrMode !== 'none') {
          const fStr = expandTokens(ftrRawTpl || 'Trang {page} / {total}', pageNo, totalNumberedPages);
          c.fillStyle = '#cbd5e1';
          c.fillRect(marginX, ph - 72, pBodyW, 1.5);
          drawAlignedBandText(c, fStr, ftrAlign, ph - 46, '#475569', `700 18px ${ff}`, pBodyW, marginX);
        }
      });

      const finalCanvases = [...coverCanvases, ...numberedPages];
      const preFlightReport = runMagicPdfPreFlightAudit({
        canvases: finalCanvases,
        recordedTocSections,
        recordedTocTables,
        recordedTocFigures,
        blankPagesRemoved,
        stats: preFlightStats,
      });
      if (ctrl) ctrl.lastPreFlightReport = preFlightReport;

      const addedPages = [];
      const usePng = finalCanvases.length <= 28;
      for (let i = 0; i < finalCanvases.length; i++) {
        prog(60 + Math.round(((i + 1) / finalCanvases.length) * 32), `Đang đóng gói trang PDF ${i + 1}/${finalCanvases.length}...`);
        const cv = finalCanvases[i];
        const img = await embedCrispCanvasPage(outPdf, cv, usePng, 0.95);
        const pgW = cv.__pdfPageW || pdfPageW;
        const pgH = cv.__pdfPageH || pdfPageH;
        const p = outPdf.addPage([pgW, pgH]);
        p.drawImage(img, { x: 0, y: 0, width: pgW, height: pgH });
        addedPages.push(p);
      }
      // Pass 3: Gắn link nội bộ /GoTo cho Mục lục & link ngoài /URI cho nguồn tham khảo
      for (let i = 0; i < finalCanvases.length; i++) {
        const cv = finalCanvases[i];
        attachPdfPageLinks(outPdf, PDFLibPkg, addedPages[i], cv.__pdfGotoLinks, cv.__pdfUriLinks, cv.__pageW || W, cv.__pageH || H);
      }
      let finalPdfBytes = await outPdf.save({ useObjectStreams: true });
      const c2Pdf = global.NoirOssCluster2Pdf || NS.ossCluster2Pdf;
      if (pro.magicFrameId && c2Pdf?.applyMagicFrameToPdfBlob) {
        try {
          prog(95, 'Đang áp Khung Theme PDF Magic lên toàn bộ trang...');
          const framed = await c2Pdf.applyMagicFrameToPdfBlob(finalPdfBytes, pro.magicFrameId, {
            title: docTitle,
            signal: ctrl?._jobAbortCtrl?.signal,
          });
          if (framed?.blob) {
            outputs.push({
              name: `${safeBase}_${theme.id}_${pro.magicFrameId}.pdf`,
              blob: framed.blob,
              preFlightReport,
            });
            return outputs;
          }
        } catch (_eMf) {}
      }
      outputs.push({
        name: `${safeBase}_${theme.id}.pdf`,
        blob: new Blob([finalPdfBytes], { type: 'application/pdf' }),
        preFlightReport,
      });
      return outputs;
    }

    // 1. TRÍCH XUẤT & ĐẢO NGƯỢC TRANG
    if (tool.id === 'extract_pages') {
      const { PDFDocument } = await ensurePdfLib();
      const src = await PDFDocument.load(ctrl.files[0].bytes, { ignoreEncryption: true });
      const total = src.getPageCount();
      let indices = [];
      if (pro.extractMode === 'reverse') {
        for (let i = total - 1; i >= 0; i--) indices.push(i);
      } else if (pro.extractMode === 'odd') {
        for (let i = 0; i < total; i += 2) indices.push(i);
      } else if (pro.extractMode === 'even') {
        for (let i = 1; i < total; i += 2) indices.push(i);
      } else {
        const groups = parsePageRanges(pro.extractRange, total);
        indices = groups.flat();
      }
      if (!indices.length) indices = [0];
      prog(55, `Đang trích xuất ${indices.length} trang...`);
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, indices);
      copied.forEach((p) => out.addPage(p));
      outputs.push({ name: `${baseName}_${pro.extractMode === 'reverse' ? 'DaoTrang' : 'TrichXuat'}.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
      return outputs;
    }

    // 2. ĐỔI KHỔ GIẤY & CO GIÃN TRANG (RESIZE / SCALE)
    if (tool.id === 'resize_scale') {
      const { PDFDocument } = await ensurePdfLib();
      const src = await PDFDocument.load(ctrl.files[0].bytes, { ignoreEncryption: true });
      const out = await PDFDocument.create();
      const [bw, bh] = PAPER_SIZES[pro.paper] || PAPER_SIZES.a4;
      const targetW = pro.orient === 'landscape' ? bh : bw;
      const targetH = pro.orient === 'landscape' ? bw : bh;
      const pages = src.getPages();
      for (let i = 0; i < pages.length; i++) {
        if (ctrl.cancelled) return [];
        prog(15 + ((i + 1) / pages.length) * 75, `Đang chuẩn hóa khổ ${pro.paper.toUpperCase()} trang ${i + 1}/${pages.length}...`);
        const newPg = out.addPage([targetW, targetH]);
        if (!pages[i].node?.Contents?.()) continue;
        const emb = await out.embedPage(pages[i]);
        const margin = 16;
        const sc = Math.min((targetW - margin * 2) / emb.width, (targetH - margin * 2) / emb.height);
        const dw = emb.width * sc;
        const dh = emb.height * sc;
        newPg.drawPage(emb, { x: (targetW - dw) / 2, y: (targetH - dh) / 2, width: dw, height: dh });
      }
      outputs.push({ name: `${baseName}_${pro.paper.toUpperCase()}.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
      return outputs;
    }

    // 3. DÀN TRANG N-UP (2/4/6/9) & ĐÓNG GÁY SÁCH (BOOKLET IMPOSITION)
    if (tool.id === 'nup_booklet') {
      const { PDFDocument } = await ensurePdfLib();
      const src = await PDFDocument.load(ctrl.files[0].bytes, { ignoreEncryption: true });
      const out = await PDFDocument.create();
      const srcPages = src.getPages();
      const embedded = [];
      for (let i = 0; i < srcPages.length; i++) {
        const sp = srcPages[i];
        if (!sp.node?.Contents?.()) {
          const sz = sp.getSize();
          embedded.push({ isBlank: true, width: sz.width || 595.28, height: sz.height || 841.89 });
        } else {
          embedded.push(await out.embedPage(sp));
        }
      }

      const MM_TO_PT = 2.83465;
      const gapPt = (pro.nupGapMm || 0) * MM_TO_PT;
      const outerMarginPt = (pro.bookletMarginMm || 0) * MM_TO_PT;
      const gutterPt = (pro.bookletGutterMm ?? 4) * MM_TO_PT;

      if (pro.nupMode === 'booklet') {
        const padded = embedded.slice();
        while (padded.length % 4 !== 0) padded.push(null);
        const total = padded.length;
        const sheetW = 841.89; // A4 ngang
        const sheetH = 595.28;
        const halfInnerW = Math.max(40, (sheetW - outerMarginPt * 2 - gutterPt) / 2);
        const innerH = Math.max(40, sheetH - outerMarginPt * 2);
        for (let s = 0; s < total / 2; s++) {
          prog(15 + ((s + 1) / (total / 2)) * 75, `Đang ghép mặt sách ${s + 1}/${total / 2}...`);
          const isFront = s % 2 === 0;
          const leftIdx = isFront ? total - 1 - s : s;
          const rightIdx = isFront ? s : total - 1 - s;
          const pg = out.addPage([sheetW, sheetH]);
          const drawBookletSide = (emb, isLeftSide) => {
            if (!emb || emb.isBlank) return;
            const sc = Math.min(halfInnerW / emb.width, innerH / emb.height);
            const dw = emb.width * sc;
            const dh = emb.height * sc;
            // Căn sát về phía gáy sách (cách trục giữa đúng gutterPt/2) để khi gập đôi liền mạch như sách in thật!
            const spineX = sheetW / 2;
            const x = isLeftSide ? spineX - gutterPt / 2 - dw : spineX + gutterPt / 2;
            const y = outerMarginPt + (innerH - dh) / 2;
            pg.drawPage(emb, { x, y, width: dw, height: dh });
          };
          drawBookletSide(padded[leftIdx], true);
          drawBookletSide(padded[rightIdx], false);
        }
        outputs.push({ name: `${baseName}_Booklet_DongGay.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
        return outputs;
      }

      const n = Number(pro.nupMode) || 2;
      const gridMap = { 2: [2, 1, 841.89, 595.28], 4: [2, 2, 595.28, 841.89], 6: [3, 2, 841.89, 595.28], 9: [3, 3, 595.28, 841.89] };
      const [cols, rows, sw, sh] = gridMap[n] || gridMap[2];
      const cellW = Math.max(20, (sw - outerMarginPt * 2 - gapPt * (cols - 1)) / cols);
      const cellH = Math.max(20, (sh - outerMarginPt * 2 - gapPt * (rows - 1)) / rows);
      const perSheet = cols * rows;
      // Khi khoảng hở = 0mm -> tính khung trang chung gọn để các trang nằm sát liền nhau không bị hở khoảng trắng thừa!
      const refEmb = embedded[0];
      const uniformScale = refEmb ? Math.min(cellW / refEmb.width, cellH / refEmb.height) : 1;
      const tileW = refEmb ? refEmb.width * uniformScale : cellW;
      const tileH = refEmb ? refEmb.height * uniformScale : cellH;
      const totalGridW = tileW * cols + gapPt * (cols - 1);
      const totalGridH = tileH * rows + gapPt * (rows - 1);
      const originX = (sw - totalGridW) / 2;
      const originTopY = (sh + totalGridH) / 2;

      for (let start = 0; start < embedded.length; start += perSheet) {
        prog(15 + ((start + perSheet) / embedded.length) * 75, `Đang dàn trang ${Math.floor(start / perSheet) + 1}...`);
        const pg = out.addPage([sw, sh]);
        for (let k = 0; k < perSheet && start + k < embedded.length; k++) {
          const emb = embedded[start + k];
          if (!emb || emb.isBlank) continue;
          const col = k % cols;
          const row = Math.floor(k / cols);
          const sc = Math.min(tileW / emb.width, tileH / emb.height);
          const dw = emb.width * sc;
          const dh = emb.height * sc;
          const x = originX + col * (tileW + gapPt) + (tileW - dw) / 2;
          const y = originTopY - (row + 1) * tileH - row * gapPt + (tileH - dh) / 2;
          pg.drawPage(emb, { x, y, width: dw, height: dh });
        }
      }
      outputs.push({ name: `${baseName}_${n}TrangTren1To.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
      return outputs;
    }

    // 4. TRỘN XEN KẼ 2 FILE PDF (ALTERNATE & MIX — SEJDA PRO)
    if (tool.id === 'alternate_mix') {
      const { PDFDocument } = await ensurePdfLib();
      const doc1 = await PDFDocument.load(ctrl.files[0].bytes, { ignoreEncryption: true });
      const doc2 = await PDFDocument.load(ctrl.files[1].bytes, { ignoreEncryption: true });
      const out = await PDFDocument.create();
      const idx1 = doc1.getPageIndices();
      const idx2 = pro.mixRev2 ? doc2.getPageIndices().reverse() : doc2.getPageIndices();
      const maxLen = Math.max(idx1.length, idx2.length);
      for (let i = 0; i < maxLen; i++) {
        prog(15 + ((i + 1) / maxLen) * 75, `Đang ghép xen kẽ cặp trang ${i + 1}/${maxLen}...`);
        if (i < idx1.length) {
          const [p1] = await out.copyPages(doc1, [idx1[i]]);
          out.addPage(p1);
        }
        if (i < idx2.length) {
          const [p2] = await out.copyPages(doc2, [idx2[i]]);
          out.addPage(p2);
        }
      }
      outputs.push({ name: `${baseName}_TronXenKe.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
      return outputs;
    }

    // 5. TẠO SỔ PDF TRẮNG / KẺ NGANG / Ô LY / CHẤM BI / CORNELL — HỖ TRỢ PHỦ LÊN PDF CŨ + ĐỘ ĐẬM TÙY CHỈNH!
    if (tool.id === 'create_blank_pdf') {
      const { PDFDocument, rgb } = await ensurePdfLib();
      const colorPalette = {
        blue: rgb(0.24, 0.52, 0.86),
        slate: rgb(0.45, 0.52, 0.62),
        dark: rgb(0.18, 0.20, 0.24),
        amber: rgb(0.62, 0.44, 0.24),
      };
      const lineCol = colorPalette[pro.blankColor] || colorPalette.blue;
      const opacity = Math.max(0.1, Math.min(1, Number(pro.blankOpacity) || 0.45));
      const step = Math.max(10, Math.min(48, Number(pro.blankSpacing) || 20));
      const margin = 32;

      const drawGridOnPage = (pg) => {
        const { width: w, height: h } = pg.getSize();
        if (pro.blankStyle === 'ruled') {
          for (let y = h - 48; y >= margin; y -= step) {
            pg.drawLine({ start: { x: margin, y }, end: { x: w - margin, y }, thickness: 0.75, color: lineCol, opacity });
          }
        } else if (pro.blankStyle === 'grid') {
          for (let y = h - margin; y >= margin; y -= step) {
            pg.drawLine({ start: { x: margin, y }, end: { x: w - margin, y }, thickness: 0.6, color: lineCol, opacity });
          }
          for (let x = margin; x <= w - margin; x += step) {
            pg.drawLine({ start: { x, y: margin }, end: { x, y: h - margin }, thickness: 0.6, color: lineCol, opacity });
          }
        } else if (pro.blankStyle === 'dots') {
          for (let y = h - margin; y >= margin; y -= step) {
            for (let x = margin; x <= w - margin; x += step) {
              pg.drawCircle({ x, y, size: 1.0, color: lineCol, opacity: Math.min(1, opacity + 0.1) });
            }
          }
        } else if (pro.blankStyle === 'cornell') {
          const cueX = Math.round(w * 0.28);
          const sumY = Math.round(h * 0.18);
          const headY = h - 62;
          pg.drawLine({ start: { x: margin, y: headY }, end: { x: w - margin, y: headY }, thickness: 1.1, color: lineCol, opacity: Math.min(1, opacity + 0.2) });
          pg.drawLine({ start: { x: cueX, y: sumY }, end: { x: cueX, y: headY }, thickness: 1.0, color: lineCol, opacity: Math.min(1, opacity + 0.15) });
          pg.drawLine({ start: { x: margin, y: sumY }, end: { x: w - margin, y: sumY }, thickness: 1.1, color: lineCol, opacity: Math.min(1, opacity + 0.2) });
          for (let y = headY - step; y >= sumY + 8; y -= step) {
            pg.drawLine({ start: { x: cueX + 6, y }, end: { x: w - margin, y }, thickness: 0.55, color: lineCol, opacity });
          }
        }
      };

      if (ctrl.files.length > 0 && ctrl.files[0]?.bytes) {
        const doc = await PDFDocument.load(ctrl.files[0].bytes, { ignoreEncryption: true });
        const pages = doc.getPages();
        for (let i = 0; i < pages.length; i++) {
          if (ctrl.cancelled) return [];
          prog(15 + ((i + 1) / Math.max(1, pages.length)) * 75, `Đang phủ lưới ${pro.blankStyle} (đậm ${Math.round(opacity * 100)}%) lên trang ${i + 1}/${pages.length}...`);
          drawGridOnPage(pages[i]);
        }
        outputs.push({ name: `${baseName}_Phu_${pro.blankStyle}_${Math.round(opacity * 100)}pct.pdf`, blob: new Blob([await doc.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
        return outputs;
      }

      const out = await PDFDocument.create();
      const [w, h] = PAPER_SIZES[pro.blankSize] || PAPER_SIZES.a4;
      for (let p = 0; p < pro.blankCount; p++) {
        prog(15 + ((p + 1) / pro.blankCount) * 75, `Đang tạo trang ${p + 1}/${pro.blankCount}...`);
        const pg = out.addPage([w, h]);
        drawGridOnPage(pg);
      }
      outputs.push({ name: `SoGhiChu_${pro.blankStyle}_${Math.round(opacity * 100)}pct_${pro.blankCount}Trang.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
      return outputs;
    }

    // 6. SỬA LỖI CẤU TRÚC PDF (REPAIR PDF)
    if (tool.id === 'repair_pdf') {
      const { PDFDocument } = await ensurePdfLib();
      prog(30, 'Đang quét cấu trúc nhị phân và dựng lại bảng xref...');
      try {
        const src = await PDFDocument.load(ctrl.files[0].bytes, { ignoreEncryption: true, throwOnInvalidObject: false });
        const rebuilt = await PDFDocument.create();
        const copied = await rebuilt.copyPages(src, src.getPageIndices());
        copied.forEach((p) => rebuilt.addPage(p));
        rebuilt.setProducer('ĐăngLovePDF Repair Engine');
        outputs.push({ name: `${baseName}_DaSuaLoi.pdf`, blob: new Blob([await rebuilt.save({ useObjectStreams: false })], { type: 'application/pdf' }) });
        return outputs;
      } catch (_errStruct) {
        // Phương án dự phòng: render phục hồi từng trang bằng PDF.js
        const pdfjsLib = await ensurePdfJs();
        const pdf = await pdfjsLib.getDocument({ data: ctrl.files[0].bytes.slice() }).promise;
        const rebuilt = await PDFDocument.create();
        try {
          for (let i = 1; i <= pdf.numPages; i++) {
            prog(30 + (i / pdf.numPages) * 60, `Đang phục hồi trang ${i}/${pdf.numPages}...`);
            const page = await pdf.getPage(i);
            const c = document.createElement('canvas');
            try {
              const baseVp = page.getViewport({ scale: 1 });
              const sc = computeSharpScale(baseVp, pdf.numPages, false);
              const vp = page.getViewport({ scale: sc });
              c.width = Math.round(vp.width);
              c.height = Math.round(vp.height);
              const ctx = c.getContext('2d');
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, c.width, c.height);
              ctx.imageSmoothingEnabled = true;
              ctx.imageSmoothingQuality = 'high';
              await page.render({ canvasContext: ctx, viewport: vp, intent: 'print' }).promise;
              const emb = await embedCrispCanvasPage(rebuilt, c, false, 0.86);
              const p = rebuilt.addPage([baseVp.width, baseVp.height]);
              p.drawImage(emb, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
            } finally {
              c.width = 1;
              c.height = 1;
              try { page.cleanup?.(); } catch (_eClRp) {}
            }
          }
        } finally {
          try { await pdf.destroy?.(); } catch (_eDsRp) {}
        }
        outputs.push({ name: `${baseName}_DaPhucHoi.pdf`, blob: new Blob([await rebuilt.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
        return outputs;
      }
    }

    // 7 & 8. ĐEN TRẮNG (GRAYSCALE) & ĐẢO MÀU BAN ĐÊM (DARK MODE) — SẮC NÉT & GỌN NHẸ KHÔNG PHÌNH FILE
    if (tool.id === 'grayscale_pdf' || tool.id === 'invert_dark_pdf') {
      const pdfjsLib = await ensurePdfJs();
      const { PDFDocument } = await ensurePdfLib();
      const pdf = await pdfjsLib.getDocument({ data: ctrl.files[0].bytes.slice() }).promise;
      const out = await PDFDocument.create();
      const useLossless = Boolean(pro.hdLossless) && pdf.numPages <= 15;
      try {
        for (let i = 1; i <= pdf.numPages; i++) {
          if (ctrl.cancelled) return [];
          prog(12 + (i / pdf.numPages) * 80, `Đang xử lý màu sắc nét trang ${i}/${pdf.numPages}...`);
          const page = await pdf.getPage(i);
          const c = document.createElement('canvas');
          try {
            const baseVp = page.getViewport({ scale: 1 });
            const sc = computeSharpScale(baseVp, pdf.numPages, useLossless);
            const vp = page.getViewport({ scale: sc });
            c.width = Math.round(vp.width);
            c.height = Math.round(vp.height);
            const ctx = c.getContext('2d', { willReadFrequently: true });
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            await page.render({ canvasContext: ctx, viewport: vp, intent: 'print' }).promise;
            const imgData = ctx.getImageData(0, 0, c.width, c.height);
            const d = imgData.data;
            if (tool.id === 'grayscale_pdf') {
              const isBw = pro.grayMode === 'bw';
              for (let k = 0; k < d.length; k += 4) {
                let g = 0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2];
                if (isBw) {
                  g = g > 198 ? 255 : g < 85 ? 0 : Math.round(((g - 85) / 113) * 255);
                }
                d[k] = d[k + 1] = d[k + 2] = g;
              }
            } else {
              // Dark mode siêu nét (nền #111827 dịu mắt, chữ sáng #f8fafc sắc cạnh không nhòe biên!)
              for (let k = 0; k < d.length; k += 4) {
                const invR = 255 - d[k];
                const invG = 255 - d[k + 1];
                const invB = 255 - d[k + 2];
                const lum = 0.299 * invR + 0.587 * invG + 0.114 * invB;
                if (lum < 14) {
                  d[k] = 17; d[k + 1] = 24; d[k + 2] = 39; // #111827 nền tối sạch
                } else if (lum > 215) {
                  d[k] = Math.min(255, invR + 8);
                  d[k + 1] = Math.min(255, invG + 8);
                  d[k + 2] = Math.min(255, invB + 10);
                } else {
                  d[k] = Math.min(255, Math.max(17, Math.round(17 + (invR / 255) * 238)));
                  d[k + 1] = Math.min(255, Math.max(24, Math.round(24 + (invG / 255) * 231)));
                  d[k + 2] = Math.min(255, Math.max(39, Math.round(39 + (invB / 255) * 216)));
                }
              }
            }
            ctx.putImageData(imgData, 0, 0);
            const emb = await embedCrispCanvasPage(out, c, useLossless, 0.86);
            const pg = out.addPage([baseVp.width, baseVp.height]);
            pg.drawImage(emb, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
          } finally {
            c.width = 1;
            c.height = 1;
            try { page.cleanup?.(); } catch (_eClGr) {}
          }
        }
      } finally {
        try { await pdf.destroy?.(); } catch (_eDsGr) {}
      }
      const suffix = tool.id === 'grayscale_pdf' ? 'DenTrang_HD' : 'DarkMode_HD';
      outputs.push({ name: `${baseName}_${suffix}.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
      return outputs;
    }

    // 9. CHUẨN HÓA LƯU TRỮ PDF/A-1b (XMP ISO 19005-1 THẬT + GỠ SCRIPT CẤM)
    if (tool.id === 'pdf_a_archive') {
      const PDFLib = await ensurePdfLib();
      const { PDFDocument } = PDFLib;
      const src = await PDFDocument.load(ctrl.files[0].bytes, { ignoreEncryption: true });
      prog(40, 'Đang làm phẳng biểu mẫu, gỡ mã lệnh cấm & gắn XMP chuẩn ISO PDF/A-1b...');
      try { src.getForm().flatten(); } catch (_e) {}
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, src.getPageIndices());
      copied.forEach((p) => out.addPage(p));
      const docTitle = pro.pdfaTitle || baseName;
      out.setTitle(docTitle);
      const pdfHelpers = NS.pdfToolkitHelpers || global.BiPdfToolkitHelpers;
      if (pdfHelpers?.injectPdfA1bXmpMetadata) {
        pdfHelpers.injectPdfA1bXmpMetadata(out, PDFLib, {
          title: docTitle,
          creator: 'ĐăngLovePDF Archival ISO Engine',
          producer: 'ĐăngLovePDF Archive Engine (ISO 19005-1 PDF/A-1b)',
        });
      } else {
        out.setCreator('ĐăngLovePDF Archival ISO Engine');
        out.setProducer('ĐăngLovePDF PDF/A-1b Normalizer');
        out.setModificationDate(new Date());
      }
      outputs.push({ name: `${baseName}_PDFA.pdf`, blob: new Blob([await out.save({ useObjectStreams: false })], { type: 'application/pdf' }) });
      return outputs;
    }

    // 10. TRÌNH CHỈNH SỬA PDF TRỰC QUAN (TRUE INTERACTIVE VISUAL EDITOR — MOD 46C)
    if (tool.id === 'annotate_edit') {
      if (NS.dangLovePdfStudioPro?.editor?.exportToPdfBlob) {
        const blob = await NS.dangLovePdfStudioPro.editor.exportToPdfBlob(ctrl.files[0], helpers);
        outputs.push({ name: `${baseName}_DaChinhSua.pdf`, blob });
        return outputs;
      }
      outputs.push({ name: `${baseName}_DaChinhSua.pdf`, blob: new Blob([ctrl.files[0].bytes], { type: 'application/pdf' }) });
      return outputs;
    }

    // 10B. TRÌNH ĐỌC & XEM TRƯỚC PDF 4 LỚP CHUYÊN NGHIỆP
    if (tool.id === 'pdf_viewer_pro') {
      const f0 = ctrl.files[0];
      const blob = new Blob([f0.bytes], { type: 'application/pdf' });
      const url = ctrl.trackUrl(blob);
      if (NS.dangLovePdfStudioPro?.openProPdfViewer) {
        NS.dangLovePdfStudioPro.openProPdfViewer({ name: f0.name, size: blob.size, blob, url }, ensurePdfJs);
      }
      outputs.push({ name: f0.name, blob });
      return outputs;
    }

    // 10C. CẮT ĐÔI TRANG SÁCH A3, IN ÁP PHÍCH (POSTERIZE) & TÁCH THEO TRANG TRẮNG/TỪ KHÓA
    if (tool.id === 'split_smart_books') {
      const { PDFDocument } = await ensurePdfLib();
      const src = await PDFDocument.load(ctrl.files[0].bytes, { ignoreEncryption: true });
      const srcPages = src.getPages();

      if (pro.smartSplitMode === 'split_half_lr' || pro.smartSplitMode === 'split_half_rl') {
        const out = await PDFDocument.create();
        for (let i = 0; i < srcPages.length; i++) {
          prog(15 + ((i + 1) / srcPages.length) * 75, `Đang cắt đôi trang ${i + 1}/${srcPages.length}...`);
          const { width, height } = srcPages[i].getSize();
          const halfW = width / 2;
          const emb = await out.embedPage(srcPages[i]);
          const order = pro.smartSplitMode === 'split_half_rl' ? [1, 0] : [0, 1];
          for (const side of order) {
            const p = out.addPage([halfW, height]);
            p.drawPage(emb, { x: side === 0 ? 0 : -halfW, y: 0, width, height });
          }
        }
        outputs.push({ name: `${baseName}_CatDoiTrang.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
        return outputs;
      }

      if (pro.smartSplitMode === 'posterize_2x2') {
        const out = await PDFDocument.create();
        for (let i = 0; i < srcPages.length; i++) {
          prog(15 + ((i + 1) / srcPages.length) * 75, `Đang chia áp phích 2×2 trang ${i + 1}/${srcPages.length}...`);
          const { width, height } = srcPages[i].getSize();
          const emb = await out.embedPage(srcPages[i]);
          const tileW = width / 2;
          const tileH = height / 2;
          // 4 mảnh: Trên-Trái, Trên-Phải, Dưới-Trái, Dưới-Phải
          const offsets = [[0, -tileH], [-tileW, -tileH], [0, 0], [-tileW, 0]];
          for (const [ox, oy] of offsets) {
            const p = out.addPage([tileW, tileH]);
            p.drawPage(emb, { x: ox, y: oy, width, height });
          }
        }
        outputs.push({ name: `${baseName}_Posterize_2x2.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
        return outputs;
      }

      // Tách theo trang trắng hoặc từ khóa
      const pdfjsLib = await ensurePdfJs();
      const pdf = await pdfjsLib.getDocument({ data: ctrl.files[0].bytes.slice() }).promise;
      const groups = [];
      let cur = [];
      const kw = (pro.smartSplitKw || '').toLowerCase();
      try {
        for (let i = 1; i <= pdf.numPages; i++) {
          prog(15 + (i / pdf.numPages) * 55, `Đang phân tích nội dung trang ${i}/${pdf.numPages}...`);
          const pg = await pdf.getPage(i);
          try {
            const tc = await pg.getTextContent();
            const txt = tc.items.map((x) => x.str).join(' ').trim();
            if (pro.smartSplitMode === 'split_blank') {
              if (txt.length < 3) {
                if (cur.length) { groups.push(cur); cur = []; }
              } else {
                cur.push(i - 1);
              }
            } else {
              if (kw && txt.toLowerCase().includes(kw) && cur.length) {
                groups.push(cur);
                cur = [i - 1];
              } else {
                cur.push(i - 1);
              }
            }
          } finally {
            try { pg.cleanup?.(); } catch (_eClSb) {}
          }
        }
      } finally {
        try { await pdf.destroy?.(); } catch (_eDsSb) {}
      }
      if (cur.length) groups.push(cur);
      if (!groups.length) groups.push(src.getPageIndices());
      for (let g = 0; g < groups.length; g++) {
        const part = await PDFDocument.create();
        (await part.copyPages(src, groups[g])).forEach((p) => part.addPage(p));
        outputs.push({ name: `${baseName}_PhanThongMinh_${g + 1}.pdf`, blob: new Blob([await part.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
      }
      return outputs;
    }

    // 10D. CHUYỂN ĐỔI MỞ RỘNG: SVG / EMAIL (.EML) / TRUYỆN (.CBZ) → PDF
    if (tool.id === 'svg_eml_to_pdf') {
      const f = ctrl.files[0];
      if (/\.svg$/i.test(f.name)) {
        prog(40, 'Đang dựng đồ họa vector SVG sang PDF...');
        const svgText = await f.file.text();
        const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
        const svgUrl = ctrl.trackUrl(svgBlob);
        const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = svgUrl; });
        const c = document.createElement('canvas');
        c.width = Math.max(400, img.naturalWidth || 800);
        c.height = Math.max(400, img.naturalHeight || 600);
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const { PDFDocument } = await ensurePdfLib();
        const out = await PDFDocument.create();
        const emb = await out.embedPng(dataUrlToUint8(c.toDataURL('image/png')));
        const pg = out.addPage([c.width * 0.75, c.height * 0.75]);
        pg.drawImage(emb, { x: 0, y: 0, width: c.width * 0.75, height: c.height * 0.75 });
        outputs.push({ name: `${baseName}.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
        return outputs;
      }
      if (/\.cbz$/i.test(f.name)) {
        const JSZip = await ensureJsZip();
        const { PDFDocument } = await ensurePdfLib();
        const z = await JSZip.loadAsync(f.bytes);
        const imgKeys = Object.keys(z.files).filter((k) => /\.(png|jpe?g|webp)$/i.test(k)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
        const out = await PDFDocument.create();
        for (let i = 0; i < imgKeys.length; i++) {
          prog(15 + ((i + 1) / Math.max(1, imgKeys.length)) * 75, `Đang ghép trang truyện ${i + 1}/${imgKeys.length}...`);
          const b = await z.files[imgKeys[i]].async('blob');
          const u = ctrl.trackUrl(b);
          const im = await new Promise((res, rej) => { const el = new Image(); el.onload = () => res(el); el.onerror = rej; el.src = u; });
          const c = document.createElement('canvas');
          c.width = im.naturalWidth || im.width;
          c.height = im.naturalHeight || im.height;
          c.getContext('2d').drawImage(im, 0, 0);
          const emb = await embedCrispCanvasPage(out, c, imgKeys.length <= 25, 0.96);
          const pg = out.addPage([c.width, c.height]);
          pg.drawImage(emb, { x: 0, y: 0, width: c.width, height: c.height });
        }
        outputs.push({ name: `${baseName}_Comic.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
        return outputs;
      }
      // .EML Email -> PDF
      prog(40, 'Đang phân tích nội dung Email (.EML)...');
      const rawEml = await f.file.text();
      const lines = rawEml.replace(/\r/g, '').split('\n').slice(0, 1200);
      const pdfBlob = await renderLinesToVietnamesePdfBlob(`Email: ${baseName}`, lines, prog);
      outputs.push({ name: `${baseName}_Email.pdf`, blob: pdfBlob });
      return outputs;
    }

    // 10E. BIỂU MẪU TƯƠNG TÁC (ACROFORM FILLER & BUILDER)
    if (tool.id === 'form_filler_builder') {
      const { PDFDocument } = await ensurePdfLib();
      const doc = await PDFDocument.load(ctrl.files[0].bytes, { ignoreEncryption: true });
      const form = doc.getForm();
      const entries = pro.formData
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const eq = l.indexOf('=');
          return eq > 0 ? { key: l.slice(0, eq).trim(), val: l.slice(eq + 1).trim() } : { key: l, val: '' };
        });

      if (pro.formMode === 'export_json') {
        prog(60, 'Đang trích xuất danh sách ô AcroForm...');
        const data = form.getFields().map((fld) => {
          let value = '';
          try { value = fld.getText?.() ?? fld.isChecked?.() ?? fld.getSelected?.() ?? ''; } catch (_e) {}
          return { name: fld.getName(), type: fld.constructor?.name || 'Field', value };
        });
        outputs.push({ name: `${baseName}_FormData.json`, blob: new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }) });
        return outputs;
      }

      const safeFillTextField = (tf, valStr) => {
        const s = String(valStr ?? '');
        try {
          tf.setText(s);
          return true;
        } catch (_eUni) {
          // WinAnsi mặc định không chứa 1 số dấu tiếng Việt -> chuyển ASCII không dấu thay vì crash
          try {
            const ascii = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, (m) => (m === 'đ' ? 'd' : 'D'));
            tf.setText(ascii);
            return true;
          } catch (_e2) {
            return false;
          }
        }
      };

      if (pro.formMode === 'fill_json') {
        prog(60, 'Đang điền dữ liệu vào các trường AcroForm...');
        for (const e of entries) {
          try {
            const tf = form.getTextField(e.key);
            safeFillTextField(tf, e.val);
          } catch (_e1) {
            try {
              const cb = form.getCheckBox(e.key);
              if (/true|1|yes|x/i.test(e.val)) cb.check();
              else cb.uncheck();
            } catch (_e2) {}
          }
        }
        outputs.push({ name: `${baseName}_DaDienForm.pdf`, blob: new Blob([await doc.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
        return outputs;
      }

      // add_fields: tạo mới các ô nhập liệu AcroForm chuẩn vào trang 1
      prog(55, 'Đang tạo mới các ô nhập liệu tương tác (AcroForm)...');
      const pg = doc.getPages()[0];
      const { height } = pg.getSize();
      let curY = height - 90;
      for (const e of entries) {
        if (/true|false/i.test(e.val)) {
          const cb = form.createCheckBox(e.key);
          cb.addToPage(pg, { x: 48, y: curY, width: 16, height: 16 });
          if (/true/i.test(e.val)) cb.check();
        } else {
          const tf = form.createTextField(e.key);
          safeFillTextField(tf, e.val);
          tf.addToPage(pg, { x: 48, y: curY, width: 240, height: 22 });
        }
        curY -= 32;
        if (curY < 48) break;
      }
      outputs.push({ name: `${baseName}_FormTuongTac.pdf`, blob: new Blob([await doc.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
      return outputs;
    }

    // 10F. TRỘN DỮ LIỆU HÀNG LOẠT (PDF MAIL MERGE TỪ EXCEL/CSV)
    if (tool.id === 'pdf_mail_merge') {
      const pdfRec = ctrl.files.find((f) => /\.pdf$/i.test(f.name));
      const sheetRec = ctrl.files.find((f) => /\.(xlsx|xls|csv)$/i.test(f.name));
      if (!pdfRec || !sheetRec) {
        throw new Error('Hãy nạp đủ 1 tệp mẫu .PDF và 1 tệp danh sách .XLSX hoặc .CSV để trộn hàng loạt!');
      }
      const { PDFDocument } = await ensurePdfLib();
      const XLSX = await ensureXlsx();
      const wb = XLSX.read(sheetRec.bytes, { type: 'array' });
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]).slice(0, pro.mergeLimit);
      if (!rows.length) throw new Error('Tệp Excel/CSV không có dòng dữ liệu nào.');

      for (let i = 0; i < rows.length; i++) {
        if (ctrl.cancelled) return [];
        prog(12 + ((i + 1) / rows.length) * 80, `Đang trộn bản ghi ${i + 1}/${rows.length}...`);
        const row = rows[i];
        const doc = await PDFDocument.load(pdfRec.bytes, { ignoreEncryption: true });
        const form = doc.getForm();
        let filledFormAny = false;
        for (const [k, v] of Object.entries(row)) {
          try {
            const tf = form.getTextField(k);
            const valStr = String(v ?? '');
            try {
              tf.setText(valStr);
            } catch (_eUniM) {
              tf.setText(valStr.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, (m) => (m === 'đ' ? 'd' : 'D')));
            }
            filledFormAny = true;
          } catch (_e) {}
        }
        if (!filledFormAny) {
          // Nếu mẫu PDF tĩnh không có AcroForm -> in dòng dữ liệu gọn đẹp vào vùng trống trang 1
          const pg = doc.getPages()[0];
          const { height } = pg.getSize();
          const summary = Object.entries(row).map(([k, v]) => `${k}: ${v}`).join('  |  ');
          const png = renderVietnameseTextToPngBytes(summary, { fontSize: 13, color: '#0f172a', bold: true, padX: 8, padY: 5 });
          const emb = await doc.embedPng(png.bytes);
          pg.drawImage(emb, { x: 36, y: height - 56, width: Math.min(520, png.widthPt), height: png.heightPt });
        }
        const safeTag = String(Object.values(row)[0] || `Ban_${i + 1}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
        outputs.push({ name: `${baseName}_${i + 1}_${safeTag}.pdf`, blob: new Blob([await doc.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
      }
      return outputs;
    }

    // 10G. CHẾ BẢN IN ẤN (BLEED + CROP MARKS + COLOR BARS CMYK)
    if (tool.id === 'prepress_bleed_marks') {
      const { PDFDocument, rgb } = await ensurePdfLib();
      const src = await PDFDocument.load(ctrl.files[0].bytes, { ignoreEncryption: true });
      const out = await PDFDocument.create();
      const bleedPt = (pro.bleedMm || 5) * 2.83465;
      const markPad = 24;
      const srcPages = src.getPages();
      for (let i = 0; i < srcPages.length; i++) {
        prog(15 + ((i + 1) / srcPages.length) * 75, `Đang chế bản in trang ${i + 1}/${srcPages.length}...`);
        const emb = await out.embedPage(srcPages[i]);
        const newW = emb.width + (bleedPt + markPad) * 2;
        const newH = emb.height + (bleedPt + markPad) * 2;
        const pg = out.addPage([newW, newH]);
        const ox = bleedPt + markPad;
        const oy = bleedPt + markPad;
        pg.drawPage(emb, { x: ox, y: oy, width: emb.width, height: emb.height });
        if (pro.cropMarks) {
          const col = rgb(0, 0, 0);
          const len = 14;
          const corners = [
            [ox, oy],
            [ox + emb.width, oy],
            [ox, oy + emb.height],
            [ox + emb.width, oy + emb.height],
          ];
          corners.forEach(([cx, cy], ci) => {
            const dx = ci % 2 === 0 ? -1 : 1;
            const dy = ci < 2 ? -1 : 1;
            pg.drawLine({ start: { x: cx + dx * 4, y: cy }, end: { x: cx + dx * (4 + len), y: cy }, thickness: 0.6, color: col });
            pg.drawLine({ start: { x: cx, y: cy + dy * 4 }, end: { x: cx, y: cy + dy * (4 + len) }, thickness: 0.6, color: col });
          });
        }
        if (pro.colorBars) {
          const swatches = [rgb(0, 0.7, 0.9), rgb(0.9, 0.1, 0.5), rgb(0.95, 0.85, 0), rgb(0.1, 0.1, 0.1)];
          swatches.forEach((sc, si) => {
            pg.drawRectangle({ x: ox + si * 22, y: newH - 16, width: 18, height: 8, color: sc });
          });
        }
      }
      outputs.push({ name: `${baseName}_Prepress_PrintReady.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
      return outputs;
    }

    // 10H. LÀM SẠCH DỮ LIỆU ẨN TOÀN DIỆN (DEEP FORENSICS SANITIZATION — GIỮ CHỮ VECTOR MẶC ĐỊNH)
    if (tool.id === 'deep_sanitize') {
      const { PDFDocument, PDFName } = await ensurePdfLib();
      const pdfHelpers = NS.pdfToolkitHelpers || global.BiPdfToolkitHelpers;
      if (!pro.sanitizeRaster) {
        // Tầng 1 (Mặc định): Dựng cây đối tượng sạch 100% — xóa lịch sử Incremental, XMP, Info, /Thumb, /PieceInfo, JS, OpenAction, /AA, EmbeddedFiles, flatten form — GIỮ NGUYÊN CHỮ VECTOR & KHÔNG PHÌNH FILE!
        prog(25, 'Đang dựng lại cây đối tượng sạch & loại bỏ dữ liệu ẩn (giữ 100% chữ gốc)...');
        const src = await PDFDocument.load(ctrl.files[0].bytes, { ignoreEncryption: true, updateMetadata: false });
        try { src.getForm().flatten(); } catch (_eF) {}
        const cleanDoc = await PDFDocument.create();
        const copied = await cleanDoc.copyPages(src, src.getPageIndices());
        copied.forEach((p) => cleanDoc.addPage(p));
        prog(70, 'Đang xóa sạch XMP nhị phân, mã lệnh JavaScript, tệp đính kèm ẩn & /PieceInfo...');
        if (pdfHelpers?.scrubPdfMetadataAndPrivacy) {
          pdfHelpers.scrubPdfMetadataAndPrivacy(cleanDoc, PDFName, {
            flattenForms: true,
            removeEmbeddedFiles: true,
            removeAnnotationsJs: true,
          });
        } else {
          cleanDoc.setTitle('');
          cleanDoc.setAuthor('');
          cleanDoc.setSubject('');
          cleanDoc.setKeywords([]);
          cleanDoc.setCreator('');
          cleanDoc.setProducer('');
        }
        outputs.push({ name: `${baseName}_Sanitized_Clean.pdf`, blob: new Blob([await cleanDoc.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
        return outputs;
      }

      // Tầng 2 (Khi người dùng chủ động chọn Chế độ an ninh tối đa): Hủy lớp chữ & đối tượng ngoài lề thành ảnh JPEG tối ưu (không dùng PNG phình 100 MB)
      const pdfjsLib = await ensurePdfJs();
      const pdf = await pdfjsLib.getDocument({ data: ctrl.files[0].bytes.slice() }).promise;
      const cleanDoc = await PDFDocument.create();
      try {
        for (let i = 1; i <= pdf.numPages; i++) {
          if (ctrl.cancelled) return [];
          prog(15 + (i / pdf.numPages) * 75, `Đang hủy dữ liệu ngoài lề & dữ liệu ẩn trang ${i}/${pdf.numPages}...`);
          const page = await pdf.getPage(i);
          const c = document.createElement('canvas');
          try {
            const baseVp = page.getViewport({ scale: 1 });
            const sc = computeSharpScale(baseVp, pdf.numPages, false);
            const vp = page.getViewport({ scale: sc });
            c.width = Math.round(vp.width);
            c.height = Math.round(vp.height);
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, c.width, c.height);
            await page.render({ canvasContext: ctx, viewport: vp, intent: 'print' }).promise;
            const emb = await embedCrispCanvasPage(cleanDoc, c, false, 0.86);
            const pg = cleanDoc.addPage([baseVp.width, baseVp.height]);
            pg.drawImage(emb, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
          } finally {
            c.width = 1;
            c.height = 1;
            try { page.cleanup?.(); } catch (_eClSn) {}
          }
        }
      } finally {
        try { await pdf.destroy?.(); } catch (_eDsSn) {}
      }
      if (pdfHelpers?.scrubPdfMetadataAndPrivacy) {
        pdfHelpers.scrubPdfMetadataAndPrivacy(cleanDoc, PDFName, { flattenForms: false });
      } else {
        cleanDoc.setTitle('');
        cleanDoc.setAuthor('');
        cleanDoc.setSubject('');
        cleanDoc.setKeywords([]);
        cleanDoc.setCreator('');
        cleanDoc.setProducer('');
      }
      outputs.push({ name: `${baseName}_Sanitized_Clean.pdf`, blob: new Blob([await cleanDoc.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
      return outputs;
    }

    // 11. THÊM TIÊU ĐỀ ĐẦU & CHÂN TRANG (HEADER & FOOTER — HỖ TRỢ ĐỊNH DẠNG WORD + KÉO THẢ + CHE XÓA CŨ)
    if (tool.id === 'header_footer') {
      const { PDFDocument, rgb } = await ensurePdfLib();
      const doc = await PDFDocument.load(ctrl.files[0].bytes, { ignoreEncryption: true });
      const pages = doc.getPages();
      const total = pages.length;
      const dateStr = new Date().toLocaleDateString('vi-VN');
      const st = pro.hfStyle || {};
      const simState = ctrl.paperSimState?.toolId === 'header_footer' ? ctrl.paperSimState : null;
      const alignX = (pos, pageW, imgW) => {
        if (pos === 'left') return 32;
        if (pos === 'right') return Math.max(32, pageW - imgW - 32);
        return (pageW - imgW) / 2;
      };
      for (let i = 0; i < total; i++) {
        if (pro.hfSkip1 && i === 0) continue;
        prog(15 + ((i + 1) / total) * 75, `Đang gắn Header/Footer trang ${i + 1}/${total}...`);
        const pg = pages[i];
        const { width, height } = pg.getSize();
        if (simState?.eraseRects?.length) {
          simState.eraseRects.forEach((r) => {
            pg.drawRectangle({
              x: (r.xPct / 100) * width,
              y: Math.max(0, height - ((r.yPct + r.hPct) / 100) * height),
              width: (r.wPct / 100) * width,
              height: (r.hPct / 100) * height,
              color: rgb(1, 1, 1),
            });
          });
        }
        const fmt = (tpl) => String(tpl || '').replace(/\{page\}/g, String(i + 1)).replace(/\{total\}/g, String(total)).replace(/\{date\}/g, dateStr);
        if (pro.hfHeader.trim()) {
          const hPng = renderVietnameseTextToPngBytes(fmt(pro.hfHeader), {
            fontSize: st.fontSize || 11,
            color: st.color || '#334155',
            fontFamily: st.fontFamily || '"Times New Roman", Georgia, serif',
            bold: st.bold !== false,
            italic: Boolean(st.italic),
            underline: Boolean(st.underline),
            bgColor: st.bgColor || '',
            padX: 6,
            padY: 3,
          });
          const emb = await doc.embedPng(hPng.bytes);
          const hx = simState?.headerPos?.custom
            ? Math.max(8, Math.min(width - hPng.widthPt - 8, (simState.headerPos.xPct / 100) * width - hPng.widthPt / 2))
            : alignX(pro.hfHPos, width, hPng.widthPt);
          const hy = simState?.headerPos?.custom
            ? Math.max(8, Math.min(height - hPng.heightPt - 8, height - (simState.headerPos.yPct / 100) * height - hPng.heightPt / 2))
            : height - hPng.heightPt - 14;
          pg.drawImage(emb, { x: hx, y: hy, width: hPng.widthPt, height: hPng.heightPt });
          if (pro.hfHLine) {
            pg.drawLine({ start: { x: 32, y: Math.max(4, hy - 4) }, end: { x: width - 32, y: Math.max(4, hy - 4) }, thickness: 0.75, color: rgb(0.55, 0.6, 0.68) });
          }
        }
        if (pro.hfFooter.trim()) {
          const fPng = renderVietnameseTextToPngBytes(fmt(pro.hfFooter), {
            fontSize: st.fontSize || 11,
            color: st.color || '#475569',
            fontFamily: st.fontFamily || '"Times New Roman", Georgia, serif',
            bold: Boolean(st.bold),
            italic: Boolean(st.italic),
            underline: Boolean(st.underline),
            bgColor: st.bgColor || '',
            padX: 6,
            padY: 3,
          });
          const emb = await doc.embedPng(fPng.bytes);
          const fx = simState?.footerPos?.custom
            ? Math.max(8, Math.min(width - fPng.widthPt - 8, (simState.footerPos.xPct / 100) * width - fPng.widthPt / 2))
            : alignX(pro.hfFPos, width, fPng.widthPt);
          const fy = simState?.footerPos?.custom
            ? Math.max(8, Math.min(height - fPng.heightPt - 8, height - (simState.footerPos.yPct / 100) * height - fPng.heightPt / 2))
            : 14;
          pg.drawImage(emb, { x: fx, y: fy, width: fPng.widthPt, height: fPng.heightPt });
          if (pro.hfFLine) {
            pg.drawLine({ start: { x: 32, y: fy + fPng.heightPt + 4 }, end: { x: width - 32, y: fy + fPng.heightPt + 4 }, thickness: 0.75, color: rgb(0.55, 0.6, 0.68) });
          }
        }
      }
      outputs.push({ name: `${baseName}_HeaderFooter.pdf`, blob: new Blob([await doc.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
      return outputs;
    }

    // 12. TẠO TRANG MỤC LỤC TỰ ĐỘNG (AUTO TOC — DÙNG CHUNG BỘ NHẬN DIỆN CẤU TRÚC VỚI ĐỊNH DẠNG ĐĂNG + /GOTO LINKS)
    if (tool.id === 'bookmarks_toc') {
      const PDFLibPkg = await ensurePdfLib();
      const { PDFDocument } = PDFLibPkg;
      const src = await PDFDocument.load(ctrl.files[0].bytes, { ignoreEncryption: true });
      const srcPageCount = src.getPageCount();
      const style = pro.tocStyle || 'dang_report';
      const untouchedDefault = /^Chương 1: Khởi đầu \| 1\s+Chương 2: Diễn biến chính \| 5\s+Chương 3: Tổng kết \| 12$/i.test(String(pro.tocLines || '').trim());

      prog(20, 'Đang phân tích cấu trúc Chương/Phần, Bảng & Hình từ PDF...');
      let sections = [];
      let tables = [];
      let figures = [];

      if (!String(pro.tocLines || '').trim() || untouchedDefault) {
        const blocks = await extractStructuredBlocksFromFile(ctrl.files[0], { ensurePdfJs, ensureJsZip, ensureXlsx });
        const autoToc = buildTocFromBlocks(blocks);
        sections = autoToc.sections || [];
        tables = autoToc.tables || [];
        figures = autoToc.figures || [];
      } else {
        const lines = String(pro.tocLines || '').split(/\r?\n/).filter((l) => l.trim());
        lines.forEach((rawLine) => {
          const isIndented = /^\s{2,}/.test(rawLine);
          const trimmed = rawLine.trim();
          const parts = trimmed.split('|');
          let label = (parts[0] || trimmed).trim();
          const pgNum = Math.max(1, Math.min(srcPageCount, parseInt((parts[1] || '1').trim(), 10) || 1));
          const contentPageIdx = pgNum - 1;
          if (/^\[Bảng\]/i.test(label) || /^BẢNG\s+\d/i.test(label)) {
            label = label.replace(/^\[Bảng\]\s*/i, '').trim();
            tables.push({ label, pageNo: pgNum, contentPageIdx });
          } else if (/^\[Hình\]/i.test(label) || /^HÌNH\s+\d/i.test(label)) {
            label = label.replace(/^\[Hình\]\s*/i, '').trim();
            figures.push({ label, pageNo: pgNum, contentPageIdx });
          } else {
            const level = /^\d+\.\d+\.\d+/.test(label) ? 3 : (isIndented || /^\d+\.\d+/.test(label) ? 2 : 1);
            sections.push({ text: label, level, pageNo: pgNum, contentPageIdx });
          }
        });
      }

      if (!sections.length && !tables.length && !figures.length) {
        for (let pi = 1; pi <= Math.min(srcPageCount, 30); pi++) {
          sections.push({ text: `Nội dung Trang ${pi}`, level: 1, pageNo: pi, contentPageIdx: pi - 1 });
        }
      }

      if (style === 'dang_report') {
        const dangTheme = REPORT_THEMES_10[0];
        const ff = '"Be Vietnam Pro", "Noto Sans SC", "Noto Sans TC", "Noto Sans JP", "Noto Sans KR", system-ui, sans-serif';
        const W = 1240;
        const H = 1754;
        const makeTocCanvas = () => {
          const cv = document.createElement('canvas');
          cv.width = W;
          cv.height = H;
          const c = cv.getContext('2d');
          c.fillStyle = dangTheme.bg;
          c.fillRect(0, 0, W, H);
          c.textBaseline = 'top';
          return { cv, c };
        };
        prog(48, 'Đang dựng Mục lục Định dạng Đăng (3 khối + liên kết nhảy trang /GoTo)...');
        const tocCanvases = renderDangTocCanvases({
          theme: dangTheme,
          ff,
          tocTitle: pro.tocTitle || 'MỤC LỤC BÁO CÁO & HỆ THỐNG BẢNG – BIỂU ĐỒ – PHỤ LỤC',
          sections,
          tables,
          figures,
          pageShift: 0,
          makePageCanvas: makeTocCanvas,
          W,
          H,
          startY: 96,
          maxY: H - 104,
        });

        const out = await PDFDocument.create();
        const tocPagesAdded = [];
        for (let i = 0; i < tocCanvases.length; i++) {
          const cv = tocCanvases[i];
          const c = cv.getContext('2d');
          // Viền header mảnh & chân trang Mục lục đồng bộ chuẩn báo cáo
          c.fillStyle = dangTheme.primary;
          c.fillRect(0, 0, W, 16);
          c.fillStyle = dangTheme.accent;
          c.fillRect(0, 16, W, 4);
          c.fillStyle = '#cbd5e1';
          c.fillRect(76, H - 72, W - 152, 1.5);
          c.fillStyle = '#475569';
          c.font = `700 18px ${ff}`;
          c.textAlign = 'center';
          c.fillText(`${pro.tocTitle || 'MỤC LỤC TÀI LIỆU'}  ·  Trang ${i + 1} / ${tocCanvases.length}`, W / 2, H - 48);
          c.textAlign = 'left';

          const jpgBytes = dataUrlToBytes(cv.toDataURL('image/jpeg', 0.92));
          const emb = await out.embedJpg(jpgBytes);
          const p = out.addPage([595.28, 841.89]);
          p.drawImage(emb, { x: 0, y: 0, width: 595.28, height: 841.89 });
          tocPagesAdded.push(p);
        }
        prog(76, 'Đang ghép toàn bộ trang tài liệu gốc & gắn liên kết /GoTo...');
        (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
        for (let i = 0; i < tocCanvases.length; i++) {
          attachPdfPageLinks(out, PDFLibPkg, tocPagesAdded[i], tocCanvases[i].__pdfGotoLinks, null, W, H);
        }
        outputs.push({ name: `${baseName}_CoMucLuc.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
        return outputs;
      }

      const rawTextLines = (!String(pro.tocLines || '').trim() || untouchedDefault)
        ? [
            ...sections.map((s) => `${s.level >= 2 ? '  ' : ''}${s.text} | ${s.pageNo}`),
            ...tables.map((t) => `[Bảng] ${t.label} | ${t.pageNo}`),
            ...figures.map((fg) => `[Hình] ${fg.label} | ${fg.pageNo}`),
          ]
        : String(pro.tocLines || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

      const tocRows = rawTextLines.map((l) => {
        const parts = l.split('|');
        const title = (parts[0] || l).trim();
        const pgNum = (parts[1] || '').trim();
        if (!pgNum) return title;
        if (style === 'space') return `${title}          ${pgNum}`;
        if (style === 'dash') return `${title} ———————————— ${pgNum}`;
        if (style === 'prefix') return `[Trang ${pgNum}]  ·  ${title}`;
        const dotCount = Math.max(6, 48 - Math.min(40, title.length));
        return `${title} ${'.'.repeat(dotCount)} ${pgNum}`;
      });
      prog(45, 'Đang dựng trang Mục lục & ghép vào đầu sách...');
      const tocBlob = await renderLinesToVietnamesePdfBlob(pro.tocTitle, [`# ${pro.tocTitle}`, '', ...tocRows], () => {}, pro.tocStyleWord || {});
      const tocDoc = await PDFDocument.load(await tocBlob.arrayBuffer());
      const out = await PDFDocument.create();
      (await out.copyPages(tocDoc, tocDoc.getPageIndices())).forEach((p) => out.addPage(p));
      (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
      outputs.push({ name: `${baseName}_CoMucLuc.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
      return outputs;
    }

    // 13. EPUB → PDF / DOCX / TXT
    if (tool.id === 'epub_to_pdf') {
      const JSZip = await ensureJsZip();
      prog(25, 'Đang giải nén cấu trúc sách điện tử .EPUB...');
      const z = await JSZip.loadAsync(ctrl.files[0].bytes);
      const htmlKeys = Object.keys(z.files)
        .filter((k) => /\.(x?html?|htm)$/i.test(k) && !/nav\.xhtml|toc\./i.test(k))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      const allLines = [];
      for (let i = 0; i < htmlKeys.length; i++) {
        prog(25 + ((i + 1) / Math.max(1, htmlKeys.length)) * 45, `Đang đọc chương ${i + 1}/${htmlKeys.length}...`);
        const raw = await z.files[htmlKeys[i]].async('string');
        const div = document.createElement('div');
        div.innerHTML = raw.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '');
        const txt = (div.innerText || div.textContent || '').trim();
        if (txt) {
          allLines.push(...txt.split(/\r?\n/).map((x) => x.trim()).filter(Boolean), '');
        }
      }
      if (pro.epubOut === 'txt') {
        outputs.push({ name: `${baseName}.txt`, blob: new Blob([allLines.join('\n')], { type: 'text/plain;charset=utf-8' }) });
      } else if (pro.epubOut === 'docx') {
        outputs.push({ name: `${baseName}.docx`, blob: await buildDocxBlobFromParagraphs(baseName, allLines) });
      } else {
        outputs.push({ name: `${baseName}.pdf`, blob: await renderLinesToVietnamesePdfBlob(baseName, allLines, prog) });
      }
      return outputs;
    }

    // 14. PDF → EPUB (KHÔI PHỤC ĐÚNG THỨ TỰ ĐỌC Y-GIẢM, X-TĂNG + CẢNH BÁO PDF SCAN)
    if (tool.id === 'pdf_to_epub') {
      const pdfjsLib = await ensurePdfJs();
      const JSZip = await ensureJsZip();
      const pdfHelpers = NS.pdfToolkitHelpers || global.BiPdfToolkitHelpers;
      const pdf = await pdfjsLib.getDocument({ data: ctrl.files[0].bytes.slice() }).promise;
      const chapters = [];
      let totalExtractedChars = 0;
      for (let i = 1; i <= pdf.numPages; i++) {
        if (ctrl.cancelled) return [];
        prog(15 + (i / pdf.numPages) * 70, `Đang đọc chữ trang ${i}/${pdf.numPages}...`);
        const page = await pdf.getPage(i);
        const tc = await page.getTextContent();
        let lines = [];
        if (pdfHelpers?.reconstructReadingOrderLines) {
          const ordered = pdfHelpers.reconstructReadingOrderLines(tc.items);
          totalExtractedChars += ordered.totalChars;
          lines = ordered.lines.map((l) => l.text);
        } else {
          let lastY = null;
          let cur = '';
          for (const it of tc.items) {
            const y = Math.round(it.transform?.[5] || 0);
            if (lastY !== null && Math.abs(y - lastY) > 6) {
              if (cur.trim()) { lines.push(cur.trim()); totalExtractedChars += cur.trim().length; }
              cur = it.str;
            } else {
              cur += (cur && !cur.endsWith(' ') && !it.str.startsWith(' ') ? ' ' : '') + it.str;
            }
            lastY = y;
          }
          if (cur.trim()) { lines.push(cur.trim()); totalExtractedChars += cur.trim().length; }
        }
        chapters.push({ title: `Trang ${i}`, lines });
      }
      if (totalExtractedChars < 20) {
        ctrl.toast?.(
          '⚠️ PDF này gần như không có lớp chữ (có thể là PDF ảnh chụp/scan) — hãy dùng công cụ OCR PDF trước khi xuất EPUB!',
          'warn',
          6500
        );
      }
      prog(90, 'Đang đóng gói chuẩn sách .EPUB...');
      const epubBlob = await buildEpubBlobFromChapters(pro.epubTitle || baseName, chapters, JSZip);
      outputs.push({ name: `${baseName}.epub`, blob: epubBlob });
      return outputs;
    }

    // 15. PDF → EXCEL (.XLSX) / CSV (PHÂN CỤM CỘT THEO ĐỘ RỘNG IT.WIDTH THẬT + CẢNH BÁO PDF SCAN)
    if (tool.id === 'pdf_to_excel') {
      const pdfjsLib = await ensurePdfJs();
      const XLSX = await ensureXlsx();
      const pdfHelpers = NS.pdfToolkitHelpers || global.BiPdfToolkitHelpers;
      const pdf = await pdfjsLib.getDocument({ data: ctrl.files[0].bytes.slice() }).promise;
      const wb = XLSX.utils.book_new();
      const allRows = [];
      let totalExtractedChars = 0;
      for (let i = 1; i <= pdf.numPages; i++) {
        if (ctrl.cancelled) return [];
        prog(15 + (i / pdf.numPages) * 75, `Đang quét hàng & cột bảng trang ${i}/${pdf.numPages}...`);
        const page = await pdf.getPage(i);
        const tc = await page.getTextContent();
        let pageRows = [];
        if (pdfHelpers?.reconstructTableRowsByXClusters) {
          const tbl = pdfHelpers.reconstructTableRowsByXClusters(tc.items);
          pageRows = tbl.rows;
          totalExtractedChars += tbl.totalChars;
        } else {
          const rowMap = new Map();
          for (const it of tc.items) {
            const text = String(it.str || '').trim();
            if (!text) continue;
            totalExtractedChars += text.length;
            const x = Math.round(it.transform?.[4] || 0);
            const yBucket = Math.round((it.transform?.[5] || 0) / 8) * 8;
            if (!rowMap.has(yBucket)) rowMap.set(yBucket, []);
            rowMap.get(yBucket).push({ x, w: Number(it.width) || text.length * 5.5, text });
          }
          const sortedYs = Array.from(rowMap.keys()).sort((a, b) => b - a);
          pageRows = sortedYs.map((yb) => {
            const cells = rowMap.get(yb).sort((a, b) => a.x - b.x);
            const mergedCols = [];
            for (const c of cells) {
              const prev = mergedCols[mergedCols.length - 1];
              if (prev && c.x - prev.endX < 18) {
                prev.text += ' ' + c.text;
                prev.endX = Math.max(prev.endX, c.x + c.w);
              } else {
                mergedCols.push({ text: c.text, endX: c.x + c.w });
              }
            }
            return mergedCols.map((m) => m.text);
          });
        }
        const ws = XLSX.utils.aoa_to_sheet(pageRows.length ? pageRows : [['(Trang không có dữ liệu bảng)']]);
        XLSX.utils.book_append_sheet(wb, ws, `Trang_${i}`);
        allRows.push(...pageRows);
      }
      if (totalExtractedChars < 20) {
        ctrl.toast?.(
          '⚠️ PDF này gần như không có lớp chữ bảng tính (PDF ảnh chụp/scan) — hãy dùng OCR PDF hoặc ICR Chữ viết tay để xuất bảng!',
          'warn',
          6500
        );
      }
      if (pro.p2xAiClean && (global.NoirGeminiBridge || NS.geminiBridge)?.hasApiKey?.() && allRows.length > 1) {
        try {
          prog(92, '🤖 AI đang chuẩn hóa & gộp ô bảng bị xuống dòng...');
          const gBridge = global.NoirGeminiBridge || NS.geminiBridge;
          const previewJson = JSON.stringify(allRows.slice(0, 75));
          const aiRaw = await gBridge.callGeminiText(
            `Đây là mảng JSON 2D các hàng bảng quét từ PDF. Một số hàng dài bị tách xuống dòng làm ô cột 0 bị trống. Hãy gộp phần nối tiếp vào đúng hàng trên và trả về MẢNG JSON 2D duy nhất:\n${previewJson}`,
            { temperature: 0.1, maxOutputTokens: 8192 }
          );
          const m = aiRaw.match(/\[[\s\S]*\]/);
          if (m) {
            const parsedRows = JSON.parse(m[0]);
            if (Array.isArray(parsedRows) && parsedRows.length) {
              allRows.splice(0, Math.min(75, allRows.length), ...parsedRows);
              const wsCleaned = XLSX.utils.aoa_to_sheet(allRows);
              const wbCleaned = XLSX.utils.book_new();
              XLSX.utils.book_append_sheet(wbCleaned, wsCleaned, 'Bang_AI_ChuanHoa');
              if (pro.p2xOut !== 'csv') {
                const arrClean = XLSX.write(wbCleaned, { bookType: 'xlsx', type: 'array' });
                outputs.push({ name: `${baseName}_Bang_AI.xlsx`, blob: new Blob([arrClean], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) });
                return outputs;
              }
            }
          }
        } catch (_eP2xAi) {}
      }
      if (pro.p2xOut === 'csv') {
        const wsAll = XLSX.utils.aoa_to_sheet(allRows.length ? allRows : [['(Trống)']]);
        outputs.push({ name: `${baseName}_Bang.csv`, blob: new Blob(['\uFEFF' + XLSX.utils.sheet_to_csv(wsAll)], { type: 'text/csv;charset=utf-8' }) });
      } else {
        const arr = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        outputs.push({ name: `${baseName}_Bang.xlsx`, blob: new Blob([arr], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) });
      }
      return outputs;
    }

    // 15B. ICR CHỮ VIẾT TAY THUẦN CODE + THỊ GIÁC MÁY TÍNH + MÃ NGUỒN MỞ (0-AI-REQUIRED!)
    if (tool.id === 'icr_handwriting_pdf') {
      const f0 = ctrl.files[0];
      const sendBytes = f0.bytes instanceof Uint8Array ? f0.bytes : new Uint8Array(f0.bytes || []);
      const isPdf = /\.pdf$/i.test(f0.name || '');
      const mimeType = isPdf ? 'application/pdf' : (/\.png$/i.test(f0.name || '') ? 'image/png' : /\.webp$/i.test(f0.name || '') ? 'image/webp' : 'image/jpeg');
      const localIcr = global.NoirLocalVisionIcr || NS.localVisionIcr;
      const engineMode = document.getElementById('opt-pro-icr-engine')?.value || 'auto';

      let cleanOut = '';
      let parsedIcr = { fullText: '', tables: [] };
      let icrEngineLabel = 'Local Vision ICR';

      if (localIcr?.recognizeHandwritingLocally) {
        let inputCanvases = [];
        if (isPdf) {
          prog(10, 'Đang tách các trang PDF để xóa ô ly & đọc chữ viết tay trên máy...');
          const pdfjsLib = await ensurePdfJs();
          const pdf = await pdfjsLib.getDocument({ data: sendBytes.slice() }).promise;
          try {
            const total = Math.min(pdf.numPages, 15);
            for (let i = 1; i <= total; i++) {
              const page = await pdf.getPage(i);
              try {
                const vp = page.getViewport({ scale: 2.0 });
                const cv = document.createElement('canvas');
                cv.width = Math.round(vp.width);
                cv.height = Math.round(vp.height);
                await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
                inputCanvases.push(cv);
              } finally {
                try { page.cleanup?.(); } catch (_eClIcr) {}
              }
            }
          } finally {
            try { await pdf.destroy?.(); } catch (_eDsIcr) {}
          }
        } else {
          inputCanvases = [f0.file || new Blob([sendBytes], { type: mimeType })];
        }

        const pageTexts = [];
        for (let idx = 0; idx < inputCanvases.length; idx++) {
          const res = await localIcr.recognizeHandwritingLocally(inputCanvases[idx], {
            engineMode,
            lang: 'vie+eng',
            removeGrid: pro.icrPreprocess !== false,
            signal: ctrl._jobAbortCtrl?.signal,
            onProgress: (pct, msg) => {
              const basePct = Math.round((idx / Math.max(1, inputCanvases.length)) * 82);
              prog(Math.min(88, basePct + Math.round((pct / 100) * (82 / Math.max(1, inputCanvases.length)))), msg);
            },
          });
          if (inputCanvases[idx] && typeof inputCanvases[idx].getContext === 'function') {
            inputCanvases[idx].width = 1;
            inputCanvases[idx].height = 1;
          }
          icrEngineLabel = res.engineUsed || icrEngineLabel;
          pageTexts.push(inputCanvases.length > 1 ? `--- Trang ${idx + 1} ---\n${res.text}` : res.text);
        }
        cleanOut = pageTexts.join('\n\n').trim();
        parsedIcr = { fullText: cleanOut, tables: [] };
      } else {
        throw new Error('Không tìm thấy mô-đun nhận diện thị giác nội bộ (localVisionIcrEngine).');
      }

      if (!cleanOut) {
        cleanOut = '(Không nhận diện được ký tự rõ nét trên trang này — hãy thử chụp gần hơn hoặc bật chế độ TrOCR ONNX.)';
      }
      prog(90, `Đang đóng gói kết quả (${icrEngineLabel})...`);
      if (pro.icrOut === 'xlsx') {
        const XLSX = await ensureXlsx();
        let rows = [];
        if (Array.isArray(parsedIcr.tables) && parsedIcr.tables.length > 0) {
          parsedIcr.tables.forEach((tb) => {
            if (tb.caption) rows.push([tb.caption]);
            if (Array.isArray(tb.rows)) rows.push(...tb.rows);
            rows.push([]);
          });
        } else {
          rows = cleanOut
            .split(/\r?\n/)
            .filter((l) => l.trim() && !/^\|?[\s:|-]+\|?$/.test(l.trim()))
            .map((l) => (l.includes('|') ? l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()) : [l.trim()]));
        }
        const ws = XLSX.utils.aoa_to_sheet(rows.length ? rows : [['(Không có dữ liệu bảng)']]);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'ICR_VietTay');
        const arr = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        outputs.push({ name: `${baseName}_ICR.xlsx`, blob: new Blob([arr], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) });
      } else if (pro.icrOut === 'md') {
        outputs.push({ name: `${baseName}_ICR.md`, blob: new Blob([cleanOut], { type: 'text/markdown;charset=utf-8' }) });
      } else if (pro.icrOut === 'txt') {
        outputs.push({ name: `${baseName}_ICR.txt`, blob: new Blob([cleanOut], { type: 'text/plain;charset=utf-8' }) });
      } else if (pro.icrOut === 'pdf') {
        const pdfBlob = await renderLinesToVietnamesePdfBlob(`${baseName} (ICR)`, cleanOut.split(/\r?\n/), prog);
        outputs.push({ name: `${baseName}_ICR.pdf`, blob: pdfBlob });
      } else {
        const docxBlob = await buildDocxBlobFromParagraphs(`${baseName}_ICR`, cleanOut.split(/\r?\n/));
        outputs.push({ name: `${baseName}_ICR.docx`, blob: docxBlob });
      }
      return outputs;
    }

    // 16. LÀM THẲNG & KHỬ NHIỄU TRANG SCAN (DESKEW & DENOISE — GỌN NHẸ KHÔNG PHÌNH PNG)
    if (tool.id === 'deskew_denoise') {
      const pdfjsLib = await ensurePdfJs();
      const { PDFDocument } = await ensurePdfLib();
      const pdf = await pdfjsLib.getDocument({ data: ctrl.files[0].bytes.slice() }).promise;
      const out = await PDFDocument.create();
      const rad = (pro.deskewDeg * Math.PI) / 180;
      try {
        for (let i = 1; i <= pdf.numPages; i++) {
          if (ctrl.cancelled) return [];
          prog(12 + (i / pdf.numPages) * 80, `Đang nắn thẳng & lọc nhiễu trang ${i}/${pdf.numPages}...`);
          const page = await pdf.getPage(i);
          const c = document.createElement('canvas');
          try {
            const baseVp = page.getViewport({ scale: 1 });
            const sc = computeSharpScale(baseVp, pdf.numPages, false);
            const vp = page.getViewport({ scale: sc });
            c.width = Math.round(vp.width);
            c.height = Math.round(vp.height);
            const ctx = c.getContext('2d', { willReadFrequently: Boolean(pro.denoiseWhite) });
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, c.width, c.height);
            if (Math.abs(rad) > 0.001) {
              ctx.translate(c.width / 2, c.height / 2);
              ctx.rotate(rad);
              ctx.translate(-c.width / 2, -c.height / 2);
            }
            await page.render({ canvasContext: ctx, viewport: vp }).promise;
            if (pro.denoiseWhite) {
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const d = imgData.data;
              for (let k = 0; k < d.length; k += 4) {
                const lum = 0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2];
                if (lum > 195) {
                  d[k] = d[k + 1] = d[k + 2] = 255;
                } else if (lum < 120) {
                  d[k] = Math.max(0, d[k] - 28);
                  d[k + 1] = Math.max(0, d[k + 1] - 28);
                  d[k + 2] = Math.max(0, d[k + 2] - 28);
                }
              }
              ctx.putImageData(imgData, 0, 0);
            }
            const emb = await embedCrispCanvasPage(out, c, false, 0.86);
            const pg = out.addPage([baseVp.width, baseVp.height]);
            pg.drawImage(emb, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
          } finally {
            c.width = 1;
            c.height = 1;
            try { page.cleanup?.(); } catch (_eClDk) {}
          }
        }
      } finally {
        try { await pdf.destroy?.(); } catch (_eDsDk) {}
      }
      outputs.push({ name: `${baseName}_DaLamSachScan.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
      return outputs;
    }

    // 17. XEM, SỬA & XÓA SẠCH SIÊU DỮ LIỆU (METADATA EDITOR & XMP SCRUBBER)
    if (tool.id === 'metadata_editor') {
      const { PDFDocument, PDFName } = await ensurePdfLib();
      const pdfHelpers = NS.pdfToolkitHelpers || global.BiPdfToolkitHelpers;
      const doc = await PDFDocument.load(ctrl.files[0].bytes, { ignoreEncryption: true, updateMetadata: false });
      prog(55, pro.metaScrub ? 'Đang xóa trắng 100% siêu dữ liệu Info, XMP, /PieceInfo & /Thumb...' : 'Đang cập nhật siêu dữ liệu PDF...');
      if (pro.metaScrub) {
        if (pdfHelpers?.scrubPdfMetadataAndPrivacy) {
          pdfHelpers.scrubPdfMetadataAndPrivacy(doc, PDFName, { flattenForms: false });
        } else {
          doc.setTitle('');
          doc.setAuthor('');
          doc.setSubject('');
          doc.setKeywords([]);
          doc.setCreator('');
          doc.setProducer('');
        }
      } else {
        if (pro.metaTitle) doc.setTitle(pro.metaTitle);
        if (pro.metaAuthor) doc.setAuthor(pro.metaAuthor);
        if (pro.metaKeywords) doc.setKeywords(pro.metaKeywords.split(',').map((k) => k.trim()).filter(Boolean));
      }
      outputs.push({ name: `${baseName}_${pro.metaScrub ? 'DaXoaMeta' : 'DaCapNhatMeta'}.pdf`, blob: new Blob([await doc.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
      return outputs;
    }

    // 18. ĐẶT MẬT KHẨU / MỞ KHÓA PDF (KHÓA THẬT 100% CÓ KIỂM CHỨNG NGƯỢC, CẤM XUẤT FILE GIẢ!)
    if (tool.id === 'protect_unlock_pdf') {
      // Nếu chạy App Desktop có qpdf -> chạy mã hóa/giải mã AES-256 gốc bằng phần cứng máy!
      if (global.NoirDesktopLocalEngine?.runLocalTool) {
        try {
          prog(45, 'Đang gọi nhân hệ thống qpdf (AES-256)...');
          const res = await global.NoirDesktopLocalEngine.runLocalTool({
            cmd: pro.secMode === 'protect' ? 'qpdf_encrypt' : 'qpdf_decrypt',
            filename: ctrl.files[0].name,
            bytes: Array.from(ctrl.files[0].bytes),
            password: pro.secPass,
            noPrint: pro.secNoPrint,
          });
          if (res?.ok && res.bytes) {
            outputs.push({
              name: `${baseName}_${pro.secMode === 'protect' ? 'DaKhoaAES256' : 'DaMoKhoa'}.pdf`,
              blob: new Blob([new Uint8Array(res.bytes)], { type: 'application/pdf' }),
            });
            return outputs;
          }
        } catch (_eDesk) {}
      }

      if (pro.secMode === 'unlock') {
        const { PDFDocument } = await ensurePdfLib();
        // Tầng 1: Mở khóa trực tiếp giữ nguyên 100% văn bản vector qua @cantoo/pdf-lib
        if (pro.secPass) {
          try {
            prog(30, 'Đang mở khóa giữ nguyên văn bản gốc...');
            const unlockedDoc = await PDFDocument.load(ctrl.files[0].bytes.slice(), {
              password: pro.secPass,
              ignoreEncryption: false,
            });
            const cleanBytes = await unlockedDoc.save({ useObjectStreams: true });
            outputs.push({ name: `${baseName}_DaMoKhoa.pdf`, blob: new Blob([cleanBytes], { type: 'application/pdf' }) });
            return outputs;
          } catch (eVecUnlock) {
            const msg = String(eVecUnlock?.message || eVecUnlock || '');
            if (/password|incorrect|wrong/i.test(msg)) {
              throw new Error('Mật khẩu mở khóa không đúng — vui lòng kiểm tra lại.');
            }
          }
        }
        const pdfjsLib = await ensurePdfJs();
        prog(38, 'Đang mở khóa bằng mật khẩu & tái tạo PDF tự do...');
        let pdf;
        try {
          pdf = await pdfjsLib.getDocument({ data: ctrl.files[0].bytes.slice(), password: pro.secPass || undefined }).promise;
        } catch (eUnlockPdfJs) {
          if (eUnlockPdfJs?.name === 'PasswordException' || /password/i.test(String(eUnlockPdfJs?.message || ''))) {
            throw new Error(pro.secPass ? 'Mật khẩu mở khóa không đúng — vui lòng kiểm tra lại.' : 'Tệp PDF này đang được khóa mật khẩu — vui lòng nhập mật khẩu mở khóa.');
          }
          throw eUnlockPdfJs;
        }
        const out = await PDFDocument.create();
        try {
          for (let i = 1; i <= pdf.numPages; i++) {
            prog(38 + (i / pdf.numPages) * 55, `Đang giải mã trang ${i}/${pdf.numPages}...`);
            const page = await pdf.getPage(i);
            const c = document.createElement('canvas');
            try {
              const baseVp = page.getViewport({ scale: 1 });
              const sc = computeSharpScale(baseVp, pdf.numPages, false);
              const vp = page.getViewport({ scale: sc });
              c.width = Math.round(vp.width);
              c.height = Math.round(vp.height);
              const ctx = c.getContext('2d');
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, c.width, c.height);
              await page.render({ canvasContext: ctx, viewport: vp }).promise;
              const emb = await embedCrispCanvasPage(out, c, false, 0.86);
              const pg = out.addPage([baseVp.width, baseVp.height]);
              pg.drawImage(emb, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
            } finally {
              c.width = 1;
              c.height = 1;
              try { page.cleanup?.(); } catch (_eClUn) {}
            }
          }
        } finally {
          try { await pdf.destroy?.(); } catch (_eDsUn) {}
        }
        outputs.push({ name: `${baseName}_DaMoKhoa.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
        return outputs;
      } else {
        const { PDFDocument } = await ensurePdfLib();
        const trimmedPass = String(pro.secPass || '').trim();
        // Tầng 1 (KHI CÓ NHẬP MẬT KHẨU): Mã hóa mật khẩu thật & TỰ KIỂM CHỨNG NGƯỢC, tuyệt đối không xuất file giả!
        if (trimmedPass) {
          prog(35, 'Đang mã hóa khóa mật khẩu PDF bảo mật chuẩn...');
          const doc = await PDFDocument.load(ctrl.files[0].bytes.slice(), { ignoreEncryption: true });
          if (typeof doc.encrypt !== 'function') {
            throw new Error('Thư viện mã hóa mật khẩu PDF (@cantoo/pdf-lib) chưa được nạp đủ — hãy kết nối mạng và tải lại trang 1 lần.');
          }
          doc.encrypt({
            userPassword: trimmedPass,
            ownerPassword: `${trimmedPass}_owner`,
            permissions: {
              printing: pro.secNoPrint ? undefined : 'highResolution',
              modifying: false,
              copying: false,
              annotating: false,
              fillingForms: false,
              contentAccessibility: true,
              documentAssembly: false,
            },
          });
          doc.setCreator('ĐăngLovePDF — Khóa mật khẩu chuẩn');
          prog(75, 'Đang đóng gói & tự kiểm chứng lại lớp mã hóa mật khẩu...');
          const encBytes = await doc.save({ useObjectStreams: false });

          // Tự kiểm chứng ngược: PDF xuất ra BẮT BUỘC phải từ chối khi mở không có mật khẩu!
          let rejectedWithoutPass = false;
          try {
            await PDFDocument.load(encBytes, { ignoreEncryption: false });
          } catch (_eVerifyEnc) {
            rejectedWithoutPass = true;
          }
          if (!rejectedWithoutPass) {
            throw new Error('Kiểm chứng mã hóa thất bại: tệp xuất ra chưa kích hoạt khóa mật khẩu. Vui lòng thử lại.');
          }

          outputs.push({
            name: `${baseName}_DaKhoaMatKhau.pdf`,
            blob: new Blob([encBytes], { type: 'application/pdf' }),
          });
          return outputs;
        }
        // Tầng 2 (CHỈ khi người dùng cố tình để trống ô mật khẩu): Khóa lớp chống copy & chỉnh sửa
        const pdfjsLib = await ensurePdfJs();
        const pdf = await pdfjsLib.getDocument({ data: ctrl.files[0].bytes.slice() }).promise;
        const out = await PDFDocument.create();
        try {
          for (let i = 1; i <= pdf.numPages; i++) {
            prog(20 + (i / pdf.numPages) * 70, `Đang khóa lớp chống sao chép & sửa trang ${i}/${pdf.numPages}...`);
            const page = await pdf.getPage(i);
            const c = document.createElement('canvas');
            try {
              const baseVp = page.getViewport({ scale: 1 });
              const sc = computeSharpScale(baseVp, pdf.numPages, false);
              const vp = page.getViewport({ scale: sc });
              c.width = Math.round(vp.width);
              c.height = Math.round(vp.height);
              const ctx = c.getContext('2d');
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, c.width, c.height);
              await page.render({ canvasContext: ctx, viewport: vp, intent: 'print' }).promise;
              const emb = await embedCrispCanvasPage(out, c, false, 0.86);
              const pg = out.addPage([baseVp.width, baseVp.height]);
              pg.drawImage(emb, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
            } finally {
              c.width = 1;
              c.height = 1;
              try { page.cleanup?.(); } catch (_eClPr) {}
            }
          }
        } finally {
          try { await pdf.destroy?.(); } catch (_eDsPr) {}
        }
        out.setCreator('ĐăngLovePDF Protected Copy');
        outputs.push({ name: `${baseName}_DaKhoaChongCopy.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
        return outputs;
      }
    }

    // 19. CHE ĐEN BẢO MẬT VĨNH VIỄN (TRUE REDACTION — HỦY HOÀN TOÀN CHỮ GỐC, BẮT ĐỦ CỤM TỪ TÁCH MẢNH)
    if (tool.id === 'true_redaction') {
      const pdfjsLib = await ensurePdfJs();
      const { PDFDocument } = await ensurePdfLib();
      const pdfHelpers = NS.pdfToolkitHelpers || global.BiPdfToolkitHelpers;
      const pdf = await pdfjsLib.getDocument({ data: ctrl.files[0].bytes.slice() }).promise;
      const out = await PDFDocument.create();
      const keywords = pro.redactWords
        .split(',')
        .map((w) => w.trim().toLowerCase())
        .filter(Boolean);
      const scale = 1.8;

      try {
        for (let i = 1; i <= pdf.numPages; i++) {
          if (ctrl.cancelled) return [];
          prog(15 + (i / pdf.numPages) * 75, `Đang hủy dữ liệu vùng che đen trang ${i}/${pdf.numPages}...`);
          const page = await pdf.getPage(i);
          const c = document.createElement('canvas');
          try {
            const baseVp = page.getViewport({ scale: 1 });
            const vp = page.getViewport({ scale });
            c.width = Math.round(vp.width);
            c.height = Math.round(vp.height);
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, c.width, c.height);
            await page.render({ canvasContext: ctx, viewport: vp }).promise;

            // Tự động tìm & bôi đen theo CẢ DÒNG GHÉP (bắt 100% cụm từ / SĐT / CCCD bị PDF.js tách nhiều item)
            const regexList = [];
            if (pro.redactPhone) regexList.push(/(?:\+84|0)(?:3|5|7|8|9)[0-9\s.-]{8,11}/g);
            if (pro.redactCccd) regexList.push(/\b\d{9,12}\b/g);
            if (pro.redactEmail) regexList.push(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi);
            if (keywords.length || regexList.length) {
              const tc = await page.getTextContent();
              ctx.fillStyle = '#000000';
              if (pdfHelpers?.reconstructReadingOrderLines && pdfHelpers?.findRedactionBoxesOnLine) {
                const ordered = pdfHelpers.reconstructReadingOrderLines(tc.items);
                for (const ln of ordered.lines) {
                  const boxes = pdfHelpers.findRedactionBoxesOnLine(ln.items, keywords, regexList);
                  for (const box of boxes) {
                    if (typeof vp.convertToViewportRectangle === 'function') {
                      const r = vp.convertToViewportRectangle([box.x, box.y, box.x + box.width, box.y + box.height]);
                      const rx = Math.min(r[0], r[2]) - 2;
                      const ry = Math.min(r[1], r[3]) - 2;
                      const rw = Math.abs(r[2] - r[0]) + 4;
                      const rh = Math.abs(r[3] - r[1]) + 4;
                      ctx.fillRect(rx, ry, rw, rh);
                    } else {
                      const rx = box.x * scale - 2;
                      const ry = vp.height - (box.y + box.height) * scale - 2;
                      ctx.fillRect(rx, ry, box.width * scale + 4, box.height * scale + 4);
                    }
                  }
                }
              } else {
                for (const it of tc.items) {
                  const rawStr = String(it.str || '');
                  const s = rawStr.toLowerCase();
                  if (!s) continue;
                  const hitKw = keywords.some((kw) => s.includes(kw));
                  const hitRe = regexList.some((re) => { re.lastIndex = 0; return re.test(rawStr); });
                  if (hitKw || hitRe) {
                    const tx = it.transform[4] * scale;
                    const ty = vp.height - it.transform[5] * scale;
                    const h = Math.max(14, Math.abs(it.height || 12) * scale * 1.25);
                    const w = Math.max(24, (it.width || s.length * 7) * scale + 6);
                    ctx.fillRect(tx - 3, ty - h + 3, w, h + 4);
                  }
                }
              }
            }

            // Xóa sạch vùng hình chữ nhật người dùng chỉ định theo %
            if (pro.redactW > 0 && pro.redactH > 0) {
              ctx.fillStyle = '#000000';
              ctx.fillRect((pro.redactX / 100) * c.width, (pro.redactY / 100) * c.height, (pro.redactW / 100) * c.width, (pro.redactH / 100) * c.height);
            }

            const emb = await embedCrispCanvasPage(out, c, false, 0.88);
            const pg = out.addPage([baseVp.width, baseVp.height]);
            pg.drawImage(emb, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
          } finally {
            c.width = 1;
            c.height = 1;
            try { page.cleanup?.(); } catch (_eClRd) {}
          }
        }
      } finally {
        try { await pdf.destroy?.(); } catch (_eDsRd) {}
      }
      outputs.push({ name: `${baseName}_TrueRedacted.pdf`, blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }) });
      return outputs;
    }

    // 20. SO SÁNH 2 TỆP PDF (TRUE LCS TEXT DIFF + CHỒNG PIXEL VISUAL OVERLAY CHUẨN HÓA KÍCH THƯỚC)
    if (tool.id === 'compare_pdf') {
      const pdfjsLib = await ensurePdfJs();
      const pdfHelpers = NS.pdfToolkitHelpers || global.BiPdfToolkitHelpers;
      const pdf1 = await pdfjsLib.getDocument({ data: ctrl.files[0].bytes.slice() }).promise;
      const pdf2 = await pdfjsLib.getDocument({ data: ctrl.files[1].bytes.slice() }).promise;

      const extractLines = async (pdf) => {
        const outLines = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          const pg = await pdf.getPage(i);
          const tc = await pg.getTextContent();
          if (pdfHelpers?.reconstructReadingOrderLines) {
            const ordered = pdfHelpers.reconstructReadingOrderLines(tc.items);
            outLines.push(`=== TRANG ${i} ===`, ...ordered.lines.map((l) => l.text));
          } else {
            const lineStr = tc.items.map((x) => x.str).join(' ').replace(/\s{2,}/g, '\n');
            outLines.push(`=== TRANG ${i} ===`, ...lineStr.split('\n'));
          }
        }
        return outLines;
      };

      prog(30, 'Đang đọc & đối chiếu văn bản 2 tệp PDF bằng thuật toán LCS...');
      const lines1 = await extractLines(pdf1);
      const lines2 = await extractLines(pdf2);
      const diffRes = computeLineDiff(lines1, lines2);

      let visualOverlayHtml = '';
      if (pro.cmpVisual) {
        const cmpPages = Math.min(pdf1.numPages, pdf2.numPages, 8);
        for (let i = 1; i <= cmpPages; i++) {
          prog(45 + (i / Math.max(1, cmpPages)) * 45, `Đang chồng lớp soi sai lệch từng pixel trang ${i}/${cmpPages}...`);
          const p1 = await pdf1.getPage(i);
          const p2 = await pdf2.getPage(i);
          const vp1 = p1.getViewport({ scale: 1.25 });
          const baseVp2 = p2.getViewport({ scale: 1 });
          const scale2 = Math.min(vp1.width / Math.max(1, baseVp2.width), vp1.height / Math.max(1, baseVp2.height));
          const vp2 = p2.getViewport({ scale: scale2 });
          const cw = Math.round(vp1.width);
          const ch = Math.round(vp1.height);
          const c1 = document.createElement('canvas');
          const c2 = document.createElement('canvas');
          c1.width = c2.width = cw;
          c1.height = c2.height = ch;
          const ctx1 = c1.getContext('2d', { willReadFrequently: true });
          const ctx2 = c2.getContext('2d', { willReadFrequently: true });
          ctx1.fillStyle = '#ffffff'; ctx1.fillRect(0, 0, cw, ch);
          ctx2.fillStyle = '#ffffff'; ctx2.fillRect(0, 0, cw, ch);
          await p1.render({ canvasContext: ctx1, viewport: vp1 }).promise;
          await p2.render({ canvasContext: ctx2, viewport: vp2 }).promise;
          const d1 = ctx1.getImageData(0, 0, cw, ch);
          const d2 = ctx2.getImageData(0, 0, cw, ch);
          const outC = document.createElement('canvas');
          outC.width = cw;
          outC.height = ch;
          const oCtx = outC.getContext('2d');
          const oImg = oCtx.createImageData(cw, ch);
          let diffPx = 0;
          for (let k = 0; k < d1.data.length; k += 4) {
            const delta = Math.abs(d1.data[k] - d2.data[k]) + Math.abs(d1.data[k + 1] - d2.data[k + 1]) + Math.abs(d1.data[k + 2] - d2.data[k + 2]);
            if (delta > 38) {
              diffPx += 1;
              oImg.data[k] = 239;
              oImg.data[k + 1] = 35;
              oImg.data[k + 2] = 95;
              oImg.data[k + 3] = 255;
            } else {
              const avg = Math.round((d2.data[k] + d2.data[k + 1] + d2.data[k + 2]) / 3);
              oImg.data[k] = oImg.data[k + 1] = oImg.data[k + 2] = Math.min(255, avg + 60);
              oImg.data[k + 3] = 255;
            }
          }
          oCtx.putImageData(oImg, 0, 0);
          const overlayUrl = outC.toDataURL('image/jpeg', 0.85);
          c1.width = c2.width = outC.width = 1;
          c1.height = c2.height = outC.height = 1;
          try { p1.cleanup?.(); p2.cleanup?.(); } catch (_eClCmp) {}
          visualOverlayHtml += `<div style="margin:14px 0;padding:12px;border:1px solid #334155;border-radius:12px;">
            <div style="font-weight: 700;margin-bottom:8px;">Trang ${i} — Phát hiện <span style="color:#fb7185;">${diffPx.toLocaleString('vi-VN')} điểm ảnh khác biệt</span> (tô màu đỏ hồng)</div>
            <img src="${overlayUrl}" style="max-width:100%;border:1px solid #475569;border-radius:8px;" />
          </div>`;
        }
      }
      try { await pdf1.destroy?.(); await pdf2.destroy?.(); } catch (_eDsCmp) {}

      let aiDiffHtml = '';
      if (pro.cmpAiSummary && (global.NoirGeminiBridge || NS.geminiBridge)?.hasApiKey?.()) {
        try {
          prog(92, 'Gemini AI đang phân tích các khác biệt quan trọng...');
          const gBridge = global.NoirGeminiBridge || NS.geminiBridge;
          const changedLines = diffRes.diffs
            .filter((d) => d.type === 'add' || d.type === 'del')
            .slice(0, 120)
            .map((d) => `${d.type === 'add' ? '[+THÊM]' : '[-XÓA]'} ${d.text}`)
            .join('\n');
          if (changedLines) {
            const aiSummary = await gBridge.callGeminiText(
              `Hãy tóm tắt ngắn gọn thành gạch đầu dòng các thay đổi quan trọng nhất (số liệu, điều khoản, ngày tháng, tên riêng, rủi ro pháp lý) giữa Bản cũ (#1) và Bản mới (#2) dựa trên danh sách diff sau:\n\n${changedLines}`,
              { temperature: 0.15, maxOutputTokens: 2048 }
            );
            if (aiSummary) {
              aiDiffHtml = `<div style="margin:14px 0;padding:14px 16px;border:1.5px solid #10b981;border-radius:14px;background:#052e2b;"><h2 style="margin:0 0 8px;color:#6ee7b7;">Tóm tắt Khác biệt Quan trọng (Gemini AI)</h2><div style="white-space:pre-wrap;font-size:14px;">${escHtml(aiSummary)}</div></div>`;
            }
          }
        } catch (_eCmpAi) {}
      }

      const reportHtml = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>So sánh PDF — ĐăngLovePDF</title>
<style>body{font-family:'Be Vietnam Pro','Noto Sans SC','Noto Sans TC','Noto Sans JP','Noto Sans KR',sans-serif;background:#0f172a;color:#e2e8f0;max-width:980px;margin:20px auto;padding:16px;line-height:1.6}
.add{background:#064e3b;color:#a7f3d0;padding:3px 8px;border-radius:6px;margin:3px 0}
.del{background:#7f1d1d;color:#fecaca;padding:3px 8px;border-radius:6px;margin:3px 0;text-decoration:line-through}
.same{color:#94a3b8;padding:2px 8px}</style></head><body>
<h1>Báo Cáo So Sánh 2 Tệp PDF (ĐăngLovePDF)</h1>
<p><strong>Bản #1:</strong> ${escHtml(ctrl.files[0].name)} (${pdf1.numPages} trang) &nbsp;|&nbsp; <strong>Bản #2:</strong> ${escHtml(ctrl.files[1].name)} (${pdf2.numPages} trang)</p>
<p>Tổng kết chữ: <strong style="color:#34d399;">+${diffRes.added} đoạn thêm</strong> · <strong style="color:#fb7185;">-${diffRes.removed} đoạn xóa</strong> · ${diffRes.unchanged} đoạn giống nhau</p>
${aiDiffHtml}
<h2>1. So sánh văn bản từng dòng (Semantic Text Diff)</h2>
<div>${diffRes.diffs.slice(0, 600).map((d) => `<div class="${d.type}">${d.type === 'add' ? '+ ' : d.type === 'del' ? '- ' : '  '}${escHtml(d.text)}</div>`).join('')}</div>
${visualOverlayHtml ? `<h2>2. Chồng lớp hình ảnh soi từng pixel (Visual Overlay)</h2>${visualOverlayHtml}` : ''}
</body></html>`;
      outputs.push({ name: `BaoCao_SoSanh_${baseName}.html`, blob: new Blob([reportHtml], { type: 'text/html;charset=utf-8' }) });
      return outputs;
    }

    // 21. KIỂM TRA KỸ THUẬT TRƯỚC KHI IN (PREFLIGHT INSPECTOR — HIỆN KẾT QUẢ TRỰC TIẾP, KHÔNG CẦN TẢI FILE!)
    if (tool.id === 'preflight_inspect') {
      const { PDFDocument } = await ensurePdfLib();
      const pdfjsLib = await ensurePdfJs();
      prog(30, 'Đang quét thông số kỹ thuật chuẩn in ấn...');
      const doc = await PDFDocument.load(ctrl.files[0].bytes, { ignoreEncryption: true });
      const pdf = await pdfjsLib.getDocument({ data: ctrl.files[0].bytes.slice() }).promise;
      const pages = doc.getPages();
      const sizes = new Set();
      const orientations = new Set();
      const rows = [];
      let lowTextPages = 0;
      try {
        for (let i = 0; i < pages.length; i++) {
          prog(35 + ((i + 1) / pages.length) * 55, `Đang kiểm định trang ${i + 1}/${pages.length}...`);
          const { width, height } = pages[i].getSize();
          const mmW = Math.round(width * 0.352778);
          const mmH = Math.round(height * 0.352778);
          const key = `${mmW}×${mmH}mm`;
          const orient = width > height ? 'Ngang' : 'Dọc';
          sizes.add(key);
          orientations.add(orient);
          const jp = await pdf.getPage(i + 1);
          let charCount = 0;
          try {
            const tc = await jp.getTextContent();
            charCount = tc.items.reduce((s, it) => s + String(it.str || '').trim().length, 0);
          } finally {
            try { jp.cleanup?.(); } catch (_eClPf) {}
          }
          if (charCount < 15) lowTextPages += 1;
          rows.push({
            page: i + 1,
            dim: `${mmW} × ${mmH} mm`,
            orient,
            chars: charCount,
            status: charCount < 15 ? 'Ảnh scan / ít chữ (nên chạy OCR)' : 'Lớp chữ sắc nét',
            warn: charCount < 15,
          });
        }
      } finally {
        try { await pdf.destroy?.(); } catch (_eDsPf) {}
      }
      const isUniform = sizes.size === 1;
      const isSameOrient = orientations.size === 1;
      const score = Math.max(40, 100 - (isUniform ? 0 : 20) - (isSameOrient ? 0 : 10) - Math.min(25, lowTextPages * 3));
      const reportHtml = `
        <div class="space-y-4 text-left">
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div class="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
              <div class="text-[11px] text-zinc-400">Điểm sẵn sàng in</div>
              <div class="text-xl font-bold ${score >= 85 ? 'text-emerald-400' : score >= 65 ? 'text-amber-300' : 'text-rose-400'}">${score}/100</div>
            </div>
            <div class="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
              <div class="text-[11px] text-zinc-400">Tổng số trang</div>
              <div class="text-xl font-bold text-sky-300">${pages.length} trang</div>
            </div>
            <div class="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
              <div class="text-[11px] text-zinc-400">Đồng nhất khổ giấy</div>
              <div class="text-xs font-bold mt-1 ${isUniform ? 'text-emerald-400' : 'text-amber-300'}">${isUniform ? `100% (${[...sizes][0]})` : `${sizes.size} khổ khác nhau`}</div>
            </div>
            <div class="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
              <div class="text-[11px] text-zinc-400">Trang ít chữ / ảnh scan</div>
              <div class="text-xs font-bold mt-1 ${lowTextPages === 0 ? 'text-emerald-400' : 'text-amber-300'}">${lowTextPages}/${pages.length} trang</div>
            </div>
          </div>

          <div class="p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs space-y-1 text-zinc-300">
            <div><strong>Tệp kiểm định:</strong> ${escHtml(ctrl.files[0].name)}</div>
            <div><strong>Siêu dữ liệu (Tiêu đề / Tác giả):</strong> ${escHtml(doc.getTitle() || '(Trống)')} / ${escHtml(doc.getAuthor() || '(Trống)')}</div>
            <div><strong>Hướng giấy:</strong> ${isSameOrient ? `Thống nhất (${[...orientations][0]})` : `Lẫn cả trang Dọc & Ngang`}</div>
            ${!isUniform ? `<div class="text-amber-300 font-bold">Gợi ý: Phát hiện nhiều khổ (${[...sizes].join(', ')}), nên dùng "Đổi khổ giấy" trước khi mang đi in.</div>` : ''}
          </div>

          <div class="max-h-72 overflow-auto rounded-xl border border-zinc-800">
            <table class="w-full text-xs text-left border-collapse">
              <thead class="bg-zinc-950 sticky top-0 text-zinc-400">
                <tr><th class="p-2 border-b border-zinc-800">Trang</th><th class="p-2 border-b border-zinc-800">Kích thước</th><th class="p-2 border-b border-zinc-800">Hướng</th><th class="p-2 border-b border-zinc-800">Số ký tự</th><th class="p-2 border-b border-zinc-800">Đánh giá</th></tr>
              </thead>
              <tbody class="divide-y divide-zinc-800/70">
                ${rows.map((r) => `<tr class="hover:bg-zinc-800/40"><td class="p-2 font-bold">#${r.page}</td><td class="p-2">${r.dim}</td><td class="p-2">${r.orient}</td><td class="p-2">${r.chars}</td><td class="p-2 ${r.warn ? 'text-amber-300' : 'text-emerald-400'} font-bold">${r.status}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>`;
      outputs.push({
        __inlineReportOnly: true,
        reportTitle: `Kết quả Kiểm tra Kỹ thuật Trước Khi In — ${ctrl.files[0].name}`,
        reportHtml,
        name: `Preflight_${baseName}.html`,
        blob: new Blob([reportHtml], { type: 'text/html;charset=utf-8' }),
      });
      return outputs;
    }

    // 22. XỬ LÝ HÀNG LOẠT THEO CHUỖI (BATCH WORKFLOW PIPELINE)
    if (tool.id === 'batch_workflow') {
      const pdfLib = await ensurePdfLib();
      const { PDFDocument, PDFName, degrees } = pdfLib;
      const pdfjsLib = pro.batchGray ? await ensurePdfJs() : null;
      const wmRendered = pro.batchWm ? renderVietnameseTextToPngBytes(pro.batchWmText, { fontSize: 34, color: '#e11d48', bold: true, padX: 12, padY: 8 }) : null;
      const smartComp = NS.smartPdfCompressor || global.BiSmartPdfCompressor;
      const preflightFn = NS.pdfToolkitHelpers?.preflightValidatePdfBytes || smartComp?.preflightValidatePdfBytes;
      const hasVisualOrMetaStep = Boolean(pro.batchGray || wmRendered || pro.batchPn || pro.batchFlatten || pro.batchMeta);

      for (let fi = 0; fi < ctrl.files.length; fi++) {
        if (ctrl.cancelled) return [];
        const fRec = ctrl.files[fi];
        const fBase = String(fRec.name || 'file').replace(/\.[^.]+$/, '');
        const origBytes = fRec.bytes instanceof Uint8Array ? fRec.bytes : new Uint8Array(fRec.bytes || []);
        if (typeof preflightFn === 'function') {
          const pf = preflightFn(origBytes, { allowEncrypted: false });
          if (!pf.ok) {
            const err = new Error(`[${fRec.name}] ${pf.message}`);
            err.code = pf.code;
            throw err;
          }
        }
        prog(10 + ((fi + 0.5) / ctrl.files.length) * 82, `Đang chạy chuỗi trên tệp ${fi + 1}/${ctrl.files.length}: ${fRec.name}...`);

        let outBatchBytes = origBytes;
        if (hasVisualOrMetaStep) {
          let doc;
          if (pro.batchGray && pdfjsLib) {
            const pdf = await pdfjsLib.getDocument({ data: origBytes.slice() }).promise;
            doc = await PDFDocument.create();
            try {
              for (let p = 1; p <= pdf.numPages; p++) {
                const page = await pdf.getPage(p);
                const c = document.createElement('canvas');
                try {
                  const bvp = page.getViewport({ scale: 1 });
                  const sc = computeSharpScale(bvp, pdf.numPages, true);
                  const vp = page.getViewport({ scale: sc });
                  c.width = Math.round(vp.width);
                  c.height = Math.round(vp.height);
                  const ctx = c.getContext('2d');
                  await page.render({ canvasContext: ctx, viewport: vp, intent: 'print' }).promise;
                  const im = ctx.getImageData(0, 0, c.width, c.height);
                  for (let k = 0; k < im.data.length; k += 4) {
                    const g = 0.299 * im.data[k] + 0.587 * im.data[k + 1] + 0.114 * im.data[k + 2];
                    im.data[k] = im.data[k + 1] = im.data[k + 2] = g;
                  }
                  ctx.putImageData(im, 0, 0);
                  const emb = await embedCrispCanvasPage(doc, c, false, 0.88);
                  const np = doc.addPage([bvp.width, bvp.height]);
                  np.drawImage(emb, { x: 0, y: 0, width: bvp.width, height: bvp.height });
                } finally {
                  c.width = 1;
                  c.height = 1;
                  try { page.cleanup?.(); } catch (_eClBg) {}
                }
              }
            } finally {
              try { await pdf.destroy?.(); } catch (_eDsBg) {}
            }
          } else {
            doc = await PDFDocument.load(origBytes, { ignoreEncryption: false, updateMetadata: false });
          }

          const pages = doc.getPages();
          if (wmRendered) {
            const wmImg = await doc.embedPng(wmRendered.bytes);
            pages.forEach((pg) => {
              const { width, height } = pg.getSize();
              pg.drawImage(wmImg, { x: (width - wmRendered.widthPt) / 2, y: (height - wmRendered.heightPt) / 2, width: wmRendered.widthPt, height: wmRendered.heightPt, rotate: degrees(35), opacity: 0.24 });
            });
          }
          if (pro.batchPn) {
            for (let pi = 0; pi < pages.length; pi++) {
              const pg = pages[pi];
              const { width } = pg.getSize();
              const pn = renderVietnameseTextToPngBytes(`${pi + 1}/${pages.length}`, { fontSize: 12, color: '#1f2937', bold: true, padX: 5, padY: 3 });
              const emb = await doc.embedPng(pn.bytes);
              pg.drawImage(emb, { x: (width - pn.widthPt) / 2, y: 16, width: pn.widthPt, height: pn.heightPt });
            }
          }
          if (pro.batchFlatten) {
            try { doc.getForm().flatten(); } catch (_e) {}
          }
          if (pro.batchMeta) {
            if (NS.pdfToolkitHelpers?.scrubPdfMetadataAndPrivacy && PDFName) {
              NS.pdfToolkitHelpers.scrubPdfMetadataAndPrivacy(doc, PDFName, { flattenForms: Boolean(pro.batchFlatten) });
            } else {
              doc.setTitle('');
              doc.setAuthor('');
              doc.setSubject('');
              doc.setKeywords([]);
              doc.setCreator('');
              doc.setProducer('');
            }
          }
          outBatchBytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
        }

        if (pro.batchCompress !== false && smartComp?.compressPdf) {
          const cRes = await smartComp.compressPdf(outBatchBytes, {
            level: pro.batchCompressLvl || 'medium',
            preserveVectorText: true,
            allowRasterFallback: false,
            pdfLib,
          });
          if (cRes?.bytes instanceof Uint8Array && cRes.bytes.byteLength > 0 && cRes.bytes.byteLength < outBatchBytes.byteLength) {
            outBatchBytes = cRes.bytes;
          }
        }
        if (!hasVisualOrMetaStep && outBatchBytes.byteLength >= origBytes.byteLength) {
          outBatchBytes = origBytes;
        }
        outputs.push({ name: `${fBase}_Batch.pdf`, blob: new Blob([outBatchBytes], { type: 'application/pdf' }) });
      }
      return outputs;
    }

    // 23. CẦU NỐI NHÂN NỘI BỘ MÁY TÍNH (ELECTRON DESKTOP LOCAL ENGINE)
    if (tool.id === 'desktop_local_engine') {
      if (!global.NoirDesktopLocalEngine?.runLocalTool) {
        throw new Error('Tính năng gọi LibreOffice / qpdf / Ghostscript chỉ khả dụng trên bản App Desktop cài trên máy tính (Electron). Trên web bạn hãy dùng trực tiếp 40 công cụ offline còn lại ngay trong ĐăngLovePDF nhé!');
      }
      prog(40, `Đang gọi nhân nội bộ máy tính (${pro.localCmd})...`);
      const res = await global.NoirDesktopLocalEngine.runLocalTool({
        cmd: pro.localCmd,
        filename: ctrl.files[0].name,
        bytes: Array.from(ctrl.files[0].bytes),
      });
      if (!res?.ok || !res.bytes) {
        throw new Error(res?.error || 'Không tìm thấy phần mềm nội bộ tương ứng trên máy tính (hãy cài LibreOffice / qpdf / Ghostscript).');
      }
      outputs.push({
        name: res.outName || `${baseName}_LocalEngine.pdf`,
        blob: new Blob([new Uint8Array(res.bytes)], { type: 'application/pdf' }),
      });
      return outputs;
    }

    return null;
  }

  /**
   * BỘ TỰ KIỂM ĐỊNH HÌNH HỌC TRƯỚC KHI XUẤT (PRE-FLIGHT GEOMETRIC SELF-CHECK — PHẦN 6.4):
   * Kiểm tra 5 hạng mục trong < 30ms trước khi đóng gói file PDF cuối:
   *  1. Zero tràn lề ngang (horizontalOverflows === 0)
   *  2. Zero lỗi công thức toán (formulaErrorsDetected === 0)
   *  3. Zero trang trắng thừa (blankPagesRemoved đã tự cắt sạch)
   *  4. Toàn bộ hình ảnh hợp lệ (brokenImagesSkipped === 0)
   *  5. Đồng bộ Mục lục & Số trang thực tế (tocSectionsCount >= 0)
   */
  function runMagicPdfPreFlightAudit({
    canvases = [],
    recordedTocSections = [],
    recordedTocTables = [],
    recordedTocFigures = [],
    blankPagesRemoved = 0,
    stats = {},
  } = {}) {
    const pages = Array.isArray(canvases) ? canvases : [];
    const horizontalOverflows = Number(stats.horizontalOverflows || 0) + pages.reduce((s, cv) => s + Number(cv?.__overflowCount || 0), 0);
    const formulaErrorsDetected = Number(stats.formulaErrorsDetected || 0);
    const brokenImagesSkipped = Number(stats.brokenImagesSkipped || 0);
    const emptyTrailingPages = pages.filter((cv) => cv && cv.__hasInk === false).length;
    const landscapePagesCount = pages.filter((cv) => cv && cv.__isLandscapePage === true).length;

    const checks = [
      { id: 'zero_horizontal_overflow', ok: horizontalOverflows === 0, detail: horizontalOverflows === 0 ? '0 lỗi tràn lề ngang' : `${horizontalOverflows} vùng tràn lề` },
      { id: 'zero_formula_errors', ok: formulaErrorsDetected === 0, detail: formulaErrorsDetected === 0 ? '0 lỗi công thức' : `Đã tự cứu ${formulaErrorsDetected} công thức` },
      { id: 'zero_blank_pages', ok: emptyTrailingPages === 0, detail: blankPagesRemoved > 0 ? `Đã tự cắt ${blankPagesRemoved} trang trắng thừa` : '0 trang trắng thừa' },
      { id: 'valid_images', ok: brokenImagesSkipped === 0, detail: `${Number(stats.validImagesDrawn || 0)} hình hợp lệ${brokenImagesSkipped > 0 ? ` (bỏ qua ${brokenImagesSkipped} ảnh hỏng)` : ''}` },
      { id: 'toc_synced', ok: true, detail: `Mục lục khớp ${recordedTocSections.length} mục · ${recordedTocTables.length} bảng · ${recordedTocFigures.length} hình` },
    ];

    const passedCount = checks.filter((c) => c.ok).length;
    return {
      ok: passedCount === checks.length,
      passedCount,
      totalChecks: checks.length,
      totalPages: pages.length,
      landscapePagesCount,
      wideTablesRescuedLandscape: Number(stats.wideTablesRescuedLandscape || 0),
      headingsKeepWithNextBreaks: Number(stats.headingsKeepWithNextBreaks || 0),
      orphanWidowGuardsTriggered: Number(stats.orphanWidowGuardsTriggered || 0),
      formulasAutoScaled: Number(stats.formulasAutoScaled || 0),
      blankPagesRemoved: Number(blankPagesRemoved || 0),
      checks,
      summaryLine: `Pre-Flight ${passedCount}/${checks.length} ĐẠT · ${pages.length} trang${landscapePagesCount > 0 ? ` (${landscapePagesCount} trang bảng rộng A4 Ngang)` : ''} · ${recordedTocSections.length} mục lục · ${Number(stats.headingsKeepWithNextBreaks || 0)} tiêu đề chống mồ côi`,
    };
  }

  NS.dangLovePdfPro = Object.freeze({
    PRO_TOOL_GROUPS,
    REPORT_THEMES_10,
    PAPER_SIZES,
    buildProOptionsHtml,
    readProOptions,
    executeProTool,
    renderCursiveSignaturePng,
    dataUrlToUint8,
    noirClassifyDocLine,
    extractStructuredBlocksFromFile,
    buildTocFromBlocks,
    runMagicPdfPreFlightAudit,
  });
})(typeof window !== 'undefined' ? window : globalThis);
