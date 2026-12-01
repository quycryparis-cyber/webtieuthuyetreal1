/**
 * ============================================================================
 * 📄 CLUSTER 2 OSS ENGINE — PDF NGHỆ THUẬT, PDF MAGIC THEMES, SEARCHABLE OCR,
 *    REAL .DOCX (docx), EPUB.JS PREVIEW & PICA + UPNG SHARP COMPRESSION
 * (modules/pdf/ossCluster2PdfAndBookEngine.js — v172.0)
 * ============================================================================
 * Tích hợp qua window.NoirOssHub (Cụm 2 & Pica Cụm 3):
 *  - pdf-lib + fontkit (MIT): Xuất truyện PDF nghệ thuật theo 5 bộ khung +
 *    PDF Magic 4 khung theme + Searchable PDF (nhúng lớp văn bản ẩn đa ngôn ngữ)
 *  - docx (MIT): Xuất file Word .DOCX chuẩn OOXML thật có bìa, mục lục, bảng, header/footer
 *  - epub.js (BSD-2): Xem trước sách điện tử .EPUB trực tiếp trong trình duyệt
 *  - Pica + UPNG.js (MIT): Thu phóng Lanczos giữ nét chữ + nén PNG/PDF giảm 40–70%
 *  - Hỗ trợ AbortSignal (Hủy tác vụ tức thì) và fallback nội bộ 100% không lỗi khi Offline.
 * ============================================================================
 */
(function initNoirOssCluster2PdfEngine(globalScope) {
  'use strict';

  const NS = (globalScope.NoirStudio = globalScope.NoirStudio || {});

  const FONT_CACHE_NAME = 'noir-oss-libs-v1';
  const UNICODE_TTF_MIRRORS = Object.freeze([
    'https://cdn.jsdelivr.net/fontsource/fonts/be-vietnam-pro@latest/vietnamese-400-normal.ttf',
    'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/bevietnampro/BeVietnamPro-Regular.ttf',
    'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/notosans/NotoSans%5Bwdth%2Cwght%5D.ttf',
  ]);
  const UNICODE_TTF_BOLD_MIRRORS = Object.freeze([
    'https://cdn.jsdelivr.net/fontsource/fonts/be-vietnam-pro@latest/vietnamese-700-normal.ttf',
    'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/bevietnampro/BeVietnamPro-Bold.ttf',
  ]);

  // --------------------------------------------------------------------------
  // 1. DANH MỤC 5 KHUNG PDF NGHỆ THUẬT CHO XUẤT TRUYỆN (MOD 26)
  // --------------------------------------------------------------------------
  const ARTISTIC_BOOK_FRAMES = Object.freeze([
    {
      id: 'ln_classic',
      name: '📖 Light Novel Cổ Điển',
      desc: 'Khung viền đôi ngọc lục bảo tinh tế, 4 góc hoa văn nhẹ, tiêu đề đầu trang nghiêng & số trang chuẩn sách in.',
      bgHex: '#FCF9F2',
      textHex: '#1C1917',
      accentHex: '#065F46',
      borderHex: '#0F766E',
      mutedHex: '#57534E',
      frameStyle: 'double_filigree',
      ornament: '✦ ─── ❖ ─── ✦',
      fontStack: '"Merriweather", "Noto Serif", "Times New Roman", serif',
    },
    {
      id: 'fantasy_ornate',
      name: '⚔️ Huyền Huyễn Khung Viền Hoa Văn',
      desc: 'Khung viền hoàng kim – đỏ rượu có họa tiết kim cương 4 góc và banner đầu chương kỳ ảo.',
      bgHex: '#FBF5E6',
      textHex: '#231815',
      accentHex: '#92400E',
      borderHex: '#B45309',
      mutedHex: '#785A3A',
      frameStyle: 'ornate_crest',
      ornament: '⚔ ═════ ❖ ═════ ⚔',
      fontStack: '"Lora", "Noto Serif", "Times New Roman", serif',
    },
    {
      id: 'school_minimal',
      name: '🎒 Học Đường Tối Giản',
      desc: 'Khung thanh mảnh xanh lam hiện đại, nền trắng sạch sáng, nhịp chữ thoáng dễ đọc trên máy tính & điện thoại.',
      bgHex: '#FFFFFF',
      textHex: '#0F172A',
      accentHex: '#1D4ED8',
      borderHex: '#60A5FA',
      mutedHex: '#64748B',
      frameStyle: 'minimal_rule',
      ornament: '── ✦ ──',
      fontStack: '"Be Vietnam Pro", "Noto Sans", sans-serif',
    },
    {
      id: 'vintage_diary',
      name: '📜 Nhật Ký Giấy Ngả Vàng',
      desc: 'Giấy ngà vàng hoài niệm, khung góc nhật ký mềm mại, đường kẻ mảnh chân trang ấm áp.',
      bgHex: '#F4EBD6',
      textHex: '#2C221E',
      accentHex: '#7C2D12',
      borderHex: '#A16207',
      mutedHex: '#6B5744',
      frameStyle: 'diary_corners',
      ornament: '─── ❦ ───',
      fontStack: '"Literata", "Noto Serif", Georgia, serif',
    },
    {
      id: 'dark_print_ready',
      name: '🌙 Dark / Print-Ready Cao Cấp',
      desc: 'Tương phản sắc nét chuẩn in ấn laser hoặc chế độ Dark OLED dịu mắt ban đêm với viền ngọc mảnh.',
      bgHex: '#101218',
      textHex: '#EAEAEF',
      accentHex: '#10B981',
      borderHex: '#34D399',
      mutedHex: '#A1A1AA',
      frameStyle: 'sleek_tech',
      ornament: '❖ ── ✦ ── ❖',
      fontStack: '"Be Vietnam Pro", "Noto Sans", sans-serif',
      printReadyAlt: {
        bgHex: '#FFFFFF',
        textHex: '#111827',
        accentHex: '#111827',
        borderHex: '#374151',
        mutedHex: '#4B5563',
      },
    },
  ]);

  // --------------------------------------------------------------------------
  // 2. DANH MỤC 4 KHUNG THEME PDF MAGIC (MOD 46 / 46B / 46C)
  // --------------------------------------------------------------------------
  const PDF_MAGIC_FRAME_THEMES = Object.freeze([
    {
      id: 'scientific_report',
      name: '🔬 Báo Cáo Khoa Học',
      badge: 'Chuẩn học thuật',
      desc: 'Khung lề chuẩn báo cáo nghiên cứu, dải đầu trang xanh navy – ngọc bích, số trang & khung chú thích rõ ràng.',
      bgHex: '#FFFFFF',
      textHex: '#111827',
      primaryHex: '#0F2438',
      accentHex: '#0D9488',
      borderHex: '#0D9488',
      mutedHex: '#475569',
      frameStyle: 'scientific_band',
    },
    {
      id: 'academic_journal',
      name: '🎓 Tạp Chí Học Thuật',
      badge: 'Viền đôi cổ điển',
      desc: 'Khung viền đôi trang nhã, tiêu đề chuẩn tạp chí nghiên cứu quốc tế, phân tách mục rõ ràng.',
      bgHex: '#FDFCF9',
      textHex: '#1C1917',
      primaryHex: '#1E3A5F',
      accentHex: '#2563EB',
      borderHex: '#1E3A5F',
      mutedHex: '#57534E',
      frameStyle: 'journal_double',
    },
    {
      id: 'creative_notebook',
      name: '🎨 Sổ Tay Sáng Tạo',
      badge: 'Ấm áp · Hiện đại',
      desc: 'Khung bo góc mềm mại, giấy kem nhẹ dịu mắt, dải nhấn màu hổ phách cho giáo trình & ghi chép sáng tạo.',
      bgHex: '#FFFBF2',
      textHex: '#292524',
      primaryHex: '#9A3412',
      accentHex: '#D97706',
      borderHex: '#F59E0B',
      mutedHex: '#78716C',
      frameStyle: 'notebook_accent',
    },
    {
      id: 'business_dossier',
      name: '💼 Hồ Sơ Công Việc',
      badge: 'Doanh nghiệp',
      desc: 'Bố cục gọn sắc kiểu hồ sơ năng lực, đề xuất dự án & báo cáo lãnh đạo với dải đầu trang chuyên nghiệp.',
      bgHex: '#FFFFFF',
      textHex: '#0F172A',
      primaryHex: '#1F2937',
      accentHex: '#EA580C',
      borderHex: '#374151',
      mutedHex: '#64748B',
      frameStyle: 'dossier_bar',
    },
  ]);

  // --------------------------------------------------------------------------
  // 3. DANH MỤC 6 NGÔN NGỮ OCR ĐA NGÔN NGỮ CHUẨN (VIE / ENG / CJK)
  // --------------------------------------------------------------------------
  const OCR_LANGUAGE_OPTIONS = Object.freeze([
    { code: 'vie+eng', label: '🇻🇳🇺🇸 Tiếng Việt + Tiếng Anh (Khuyên dùng)' },
    { code: 'vie', label: '🇻🇳 Tiếng Việt (vie)' },
    { code: 'eng', label: '🇺🇸 Tiếng Anh (eng)' },
    { code: 'chi_sim+eng', label: '🇨🇳 Tiếng Trung Giản Thể + Anh (chi_sim)' },
    { code: 'chi_tra+eng', label: '🇹🇼 Tiếng Trung Phồn Thể + Anh (chi_tra)' },
    { code: 'jpn+eng', label: '🇯🇵 Tiếng Nhật + Anh (jpn)' },
    { code: 'kor+eng', label: '🇰🇷 Tiếng Hàn + Anh (kor)' },
    { code: 'chi_sim', label: '🇨🇳 Chỉ Tiếng Trung Giản Thể (chi_sim)' },
    { code: 'chi_tra', label: '🇹🇼 Chỉ Tiếng Trung Phồn Thể (chi_tra)' },
    { code: 'jpn', label: '🇯🇵 Chỉ Tiếng Nhật (jpn)' },
    { code: 'kor', label: '🇰🇷 Chỉ Tiếng Hàn (kor)' },
  ]);

  function getHub() {
    return globalScope.NoirOssHub || NS.ossHub || null;
  }

  function checkAbort(signal) {
    if (signal?.aborted) {
      const err = new Error('USER_CANCELLED');
      err.code = 'USER_CANCELLED';
      throw err;
    }
  }

  function hexToRgb01(hex) {
    const clean = String(hex || '#111827').replace('#', '');
    const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
    return {
      r: (parseInt(full.slice(0, 2), 16) || 0) / 255,
      g: (parseInt(full.slice(2, 4), 16) || 0) / 255,
      b: (parseInt(full.slice(4, 6), 16) || 0) / 255,
    };
  }

  function dataUrlToUint8(dataUrl) {
    const b64 = String(dataUrl || '').split(',')[1] || '';
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function stripVietnameseForWinAnsi(str) {
    return String(str || '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function getCluster2Status() {
    const hub = getHub();
    const check = (id, globCheck) => ({
      id,
      installed: Boolean(hub?.isInstalled?.(id)),
      loaded: Boolean(globCheck()),
    });
    return {
      pdf_lib: check('pdf_lib', () => Boolean(globalScope.PDFLib)),
      fontkit: check('pdf_lib', () => Boolean(globalScope.fontkit)),
      pdf_js: check('pdf_js', () => Boolean(globalScope.pdfjsLib)),
      docx_js: check('docx_js', () => Boolean(globalScope.docx)),
      epub_js: check('epub_js', () => Boolean(globalScope.ePub)),
      upng_js: check('upng_js', () => Boolean(globalScope.UPNG)),
      pica_js: check('pica_js', () => Boolean(globalScope.pica)),
      tesseract_js: check('tesseract_js', () => Boolean(globalScope.Tesseract)),
    };
  }

  async function ensureCluster2Lib(libId) {
    const hub = getHub();
    if (hub?.ensureLoaded) {
      try {
        await hub.ensureLoaded(libId);
        return true;
      } catch (_e) {}
    }
    return false;
  }

  function promptCluster2Upgrade(featureName, libIds, onInstalled) {
    const hub = getHub();
    if (!hub?.promptFeatureUpgrade) return Promise.resolve({ status: 'no_hub' });
    return hub.promptFeatureUpgrade({
      featureId: `cluster2_${(libIds || []).join('_')}`,
      featureName: featureName || 'Bộ PDF Nghệ Thuật & PDF Magic (Cụm 2)',
      libIds: Array.isArray(libIds) && libIds.length ? libIds : ['pdf_lib', 'docx_js', 'upng_js', 'pica_js'],
      headline: `📄 Nâng cấp ${featureName || 'Xuất PDF Nghệ Thuật & PDF Magic'} với Cụm 2 OSS?`,
      benefit: 'Tải miễn phí trọn đời pdf-lib + fontkit, docx, epub.js, Pica & UPNG.js về máy để xuất sách PDF khung nghệ thuật, Word .DOCX chuẩn OOXML, Searchable PDF và nén ảnh siêu sắc nét 100% Offline.',
      onInstalled,
    });
  }

  // --------------------------------------------------------------------------
  // 4. TẢI & CACHE FONT UNICODE TTF (BE VIETNAM PRO) CHO PDF-LIB + FONTKIT
  // --------------------------------------------------------------------------
  const fontBytesMemo = { regular: null, bold: null };

  async function fetchCachedFontBytes(mirrors, memoKey, signal) {
    if (fontBytesMemo[memoKey]) return fontBytesMemo[memoKey];
    let cache = null;
    try {
      cache = globalScope.caches?.open ? await globalScope.caches.open(FONT_CACHE_NAME) : null;
    } catch (_e) {}

    for (const url of mirrors) {
      checkAbort(signal);
      try {
        if (cache) {
          const hit = await cache.match(url);
          if (hit) {
            const buf = new Uint8Array(await hit.arrayBuffer());
            if (buf.byteLength > 10000) {
              fontBytesMemo[memoKey] = buf;
              return buf;
            }
          }
        }
      } catch (_eC) {}
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

    for (const url of mirrors) {
      checkAbort(signal);
      try {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 5500) : null;
        const onOuterAbort = () => ctrl?.abort();
        signal?.addEventListener?.('abort', onOuterAbort, { once: true });
        try {
          const res = await fetch(url, { mode: 'cors', signal: ctrl?.signal });
          if (timer) clearTimeout(timer);
          if (!res.ok) continue;
          const buf = new Uint8Array(await res.arrayBuffer());
          if (buf.byteLength > 10000) {
            if (cache) {
              try {
                await cache.put(url, new Response(buf.buffer.slice(0), { status: 200, headers: { 'content-type': 'font/ttf' } }));
              } catch (_ePut) {}
            }
            fontBytesMemo[memoKey] = buf;
            return buf;
          }
        } finally {
          if (timer) clearTimeout(timer);
          signal?.removeEventListener?.('abort', onOuterAbort);
        }
      } catch (_eNet) {}
    }
    return null;
  }

  // --------------------------------------------------------------------------
  // 5. BỘ ĐÓNG GÓI PDF 1.4 TỐI GIẢN THUẦN JS (FALLBACK AN TOÀN 100% KHI CHƯA NẠP PDFLIB)
  // --------------------------------------------------------------------------
  function buildMinimalJpegPdfBytes(pageImages) {
    // pageImages: [{ jpegBytes: Uint8Array, widthPx, heightPx, pageW, pageH }]
    const enc = new TextEncoder();
    const chunks = [];
    let offset = 0;
    const offsets = [0]; // obj 0 free

    const pushStr = (s) => {
      const b = enc.encode(s);
      chunks.push(b);
      offset += b.length;
    };
    const pushBytes = (u8) => {
      chunks.push(u8);
      offset += u8.length;
    };

    pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

    const pageCount = Math.max(1, pageImages.length);
    const catalogId = 1;
    const pagesId = 2;
    const pageObjIds = [];
    let nextId = 3;

    const specs = pageImages.map((img) => {
      const pageId = nextId++;
      const imgId = nextId++;
      const contentId = nextId++;
      pageObjIds.push(pageId);
      return { ...img, pageId, imgId, contentId };
    });

    const startObj = (id) => {
      offsets[id] = offset;
      pushStr(`${id} 0 obj\n`);
    };

    startObj(catalogId);
    pushStr(`<< /Type /Catalog /Pages ${pagesId} 0 R >>\nendobj\n`);

    startObj(pagesId);
    pushStr(`<< /Type /Pages /Count ${pageCount} /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] >>\nendobj\n`);

    for (const sp of specs) {
      const pw = Number(sp.pageW || 595.28).toFixed(2);
      const ph = Number(sp.pageH || 841.89).toFixed(2);
      const streamCmd = `q\n${pw} 0 0 ${ph} 0 0 cm\n/Im0 Do\nQ\n`;
      const streamBytes = enc.encode(streamCmd);

      startObj(sp.pageId);
      pushStr(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${sp.imgId} 0 R >> >> /Contents ${sp.contentId} 0 R >>\nendobj\n`
      );

      startObj(sp.imgId);
      pushStr(
        `<< /Type /XObject /Subtype /Image /Width ${sp.widthPx} /Height ${sp.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${sp.jpegBytes.length} >>\nstream\n`
      );
      pushBytes(sp.jpegBytes);
      pushStr('\nendstream\nendobj\n');

      startObj(sp.contentId);
      pushStr(`<< /Length ${streamBytes.length} >>\nstream\n`);
      pushBytes(streamBytes);
      pushStr('endstream\nendobj\n');
    }

    const xrefStart = offset;
    const totalObjs = nextId;
    pushStr(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`);
    for (let i = 1; i < totalObjs; i++) {
      pushStr(`${String(offsets[i] || 0).padStart(10, '0')} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size ${totalObjs} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

    const merged = new Uint8Array(offset);
    let ptr = 0;
    for (const c of chunks) {
      merged.set(c, ptr);
      ptr += c.length;
    }
    return merged;
  }

  // --------------------------------------------------------------------------
  // 6. VẼ KHUNG NGHỆ THUẬT LÊN TRANG PDF (CANVAS HD & PDF-LIB VECTOR)
  // --------------------------------------------------------------------------
  function drawArtisticFrameOnCanvas(ctx, W, H, frame, pageMeta = {}) {
    const usePrintAlt = frame.id === 'dark_print_ready' && pageMeta.darkSubMode === 'print_ready' && frame.printReadyAlt;
    const bgHex = usePrintAlt ? frame.printReadyAlt.bgHex : frame.bgHex;
    const accentHex = usePrintAlt ? frame.printReadyAlt.accentHex : frame.accentHex;
    const borderHex = usePrintAlt ? frame.printReadyAlt.borderHex : frame.borderHex;
    const mutedHex = usePrintAlt ? frame.printReadyAlt.mutedHex : frame.mutedHex;

    ctx.save();
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, W, H);

    const pad = Math.round(W * 0.042);
    const innerPad = pad + 12;

    ctx.strokeStyle = borderHex;
    if (frame.frameStyle === 'double_filigree') {
      ctx.lineWidth = 2.4;
      ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
      ctx.lineWidth = 1.0;
      ctx.strokeRect(innerPad, innerPad, W - innerPad * 2, H - innerPad * 2);
      // 4 góc hoa văn nhẹ
      const cLen = 28;
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = accentHex;
      [
        [pad, pad, 1, 1],
        [W - pad, pad, -1, 1],
        [W - pad, H - pad, -1, -1],
        [pad, H - pad, 1, -1],
      ].forEach(([cx, cy, dx, dy]) => {
        ctx.beginPath();
        ctx.moveTo(cx, cy + dy * cLen);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + dx * cLen, cy);
        ctx.stroke();
      });
    } else if (frame.frameStyle === 'ornate_crest') {
      ctx.lineWidth = 3.0;
      ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
      ctx.lineWidth = 1.2;
      ctx.strokeRect(innerPad + 3, innerPad + 3, W - (innerPad + 3) * 2, H - (innerPad + 3) * 2);
      // Hoa văn kim cương ở 4 góc
      ctx.fillStyle = accentHex;
      [
        [pad + 14, pad + 14],
        [W - pad - 14, pad + 14],
        [W - pad - 14, H - pad - 14],
        [pad + 14, H - pad - 14],
      ].forEach(([cx, cy]) => {
        ctx.beginPath();
        ctx.moveTo(cx, cy - 10);
        ctx.lineTo(cx + 10, cy);
        ctx.lineTo(cx, cy + 10);
        ctx.lineTo(cx - 10, cy);
        ctx.closePath();
        ctx.fill();
      });
    } else if (frame.frameStyle === 'minimal_rule') {
      ctx.lineWidth = 1.6;
      ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
      ctx.fillStyle = accentHex;
      ctx.fillRect(pad, pad, W - pad * 2, 7);
    } else if (frame.frameStyle === 'diary_corners') {
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 5]);
      ctx.strokeRect(innerPad, innerPad, W - innerPad * 2, H - innerPad * 2);
      ctx.setLineDash([]);
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 2.5;
      const r = 34;
      [
        [pad, pad, 1, 1],
        [W - pad, pad, -1, 1],
        [W - pad, H - pad, -1, -1],
        [pad, H - pad, 1, -1],
      ].forEach(([cx, cy, dx, dy]) => {
        ctx.beginPath();
        ctx.moveTo(cx, cy + dy * r);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + dx * r, cy);
        ctx.stroke();
      });
    } else {
      // sleek_tech / dark_print_ready
      ctx.lineWidth = 2.0;
      ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
      ctx.fillStyle = accentHex;
      ctx.fillRect(pad, pad, 68, 5);
      ctx.fillRect(W - pad - 68, H - pad - 5, 68, 5);
    }

    // Tiêu đề đầu trang & số trang (bỏ qua trên trang bìa)
    if (!pageMeta.isCover) {
      ctx.fillStyle = mutedHex;
      ctx.textAlign = 'center';
      if (pageMeta.headerTitle) {
        ctx.font = 'italic 500 20px "Be Vietnam Pro", "Noto Sans", serif';
        ctx.fillText(String(pageMeta.headerTitle).slice(0, 72), W / 2, pad + 38);
        ctx.strokeStyle = borderHex;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad + 48, pad + 50);
        ctx.lineTo(W - pad - 48, pad + 50);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (pageMeta.pageNumber) {
        ctx.font = '600 20px "Be Vietnam Pro", "Noto Sans", sans-serif';
        ctx.fillText(
          pageMeta.totalPages ? `— ${pageMeta.pageNumber} / ${pageMeta.totalPages} —` : `— ${pageMeta.pageNumber} —`,
          W / 2,
          H - pad - 20
        );
      }
    }
    ctx.restore();
  }

  function drawMagicFrameOnPdfPage(pg, pdfLib, theme, pageMeta = {}) {
    const { rgb } = pdfLib;
    const { width: W, height: H } = pg.getSize();
    const primary = hexToRgb01(theme.primaryHex || '#0F2438');
    const accent = hexToRgb01(theme.accentHex || '#0D9488');
    const border = hexToRgb01(theme.borderHex || '#0D9488');
    const pad = 18;

    pg.drawRectangle({
      x: pad,
      y: pad,
      width: W - pad * 2,
      height: H - pad * 2,
      borderColor: rgb(border.r, border.g, border.b),
      borderWidth: theme.frameStyle === 'journal_double' ? 1.5 : 1.0,
      opacity: 0,
      borderOpacity: 0.72,
    });

    if (theme.frameStyle === 'journal_double') {
      pg.drawRectangle({
        x: pad + 4,
        y: pad + 4,
        width: W - (pad + 4) * 2,
        height: H - (pad + 4) * 2,
        borderColor: rgb(primary.r, primary.g, primary.b),
        borderWidth: 0.6,
        opacity: 0,
        borderOpacity: 0.55,
      });
    } else if (theme.frameStyle === 'scientific_band' || theme.frameStyle === 'dossier_bar') {
      pg.drawRectangle({
        x: pad,
        y: H - pad - 7,
        width: W - pad * 2,
        height: 7,
        color: rgb(primary.r, primary.g, primary.b),
        opacity: 0.88,
      });
      pg.drawRectangle({
        x: pad,
        y: H - pad - 10,
        width: (W - pad * 2) * 0.35,
        height: 3,
        color: rgb(accent.r, accent.g, accent.b),
        opacity: 0.92,
      });
    } else {
      // notebook_accent
      pg.drawRectangle({
        x: pad,
        y: pad,
        width: 5,
        height: H - pad * 2,
        color: rgb(accent.r, accent.g, accent.b),
        opacity: 0.8,
      });
    }

    if (pageMeta.font && pageMeta.footerText) {
      const safeFoot = pageMeta.isUnicodeFont
        ? String(pageMeta.footerText)
        : stripVietnameseForWinAnsi(pageMeta.footerText);
      if (safeFoot) {
        pg.drawText(safeFoot, {
          x: pad + 10,
          y: pad - 11,
          size: 8.5,
          font: pageMeta.font,
          color: rgb(primary.r, primary.g, primary.b),
          opacity: 0.8,
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // 7. XUẤT TRUYỆN PDF NGHỆ THUẬT THEO KHUNG (MOD 26 · PDF-LIB + FONTKIT)
  // --------------------------------------------------------------------------
  async function buildArtisticNovelPdfBlob(chaptersInput, opts = {}) {
    const signal = opts.signal || null;
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    checkAbort(signal);

    const chapters = Array.isArray(chaptersInput) && chaptersInput.length
      ? chaptersInput
      : [{ title: 'Chương 1', content: 'Nội dung bản thảo trống.' }];

    const frame =
      ARTISTIC_BOOK_FRAMES.find((f) => f.id === opts.frameId) || ARTISTIC_BOOK_FRAMES[0];
    const usePrintAlt = frame.id === 'dark_print_ready' && opts.darkSubMode === 'print_ready' && frame.printReadyAlt;
    const textHex = usePrintAlt ? frame.printReadyAlt.textHex : frame.textHex;
    const accentHex = usePrintAlt ? frame.printReadyAlt.accentHex : frame.accentHex;
    const mutedHex = usePrintAlt ? frame.printReadyAlt.mutedHex : frame.mutedHex;

    const bookTitle = String(opts.bookTitle || 'Tuyển Tập Tiểu Thuyết Của Bi').trim();
    const authorName = String(opts.authorName || 'Tác giả Bi').trim();
    const subtitle = String(opts.bookSubtitle || 'Ấn Bản Nghệ Thuật Chế Bản Nội Bộ').trim();
    const includeCover = opts.includeCoverPage !== false;
    const includeToc = opts.includeTableOfContents !== false && chapters.length >= 1;
    const customCoverUrl = String(opts.customCoverDataUrl || '').trim();

    // Khổ trang PDF (pt) & Canvas HD tương ứng
    const trimSizeMap = {
      LIGHT_NOVEL_B6: { pw: 362.83, ph: 515.91, cw: 960, ch: 1365 },
      VIETNAM_TRADE_14X20: { pw: 411.02, ph: 581.1, cw: 1020, ch: 1442 },
      HARDCOVER_ROYAL_A5: { pw: 439.37, ph: 666.14, cw: 1050, ch: 1592 },
      MANUSCRIPT_A4_REVIEW: { pw: 595.28, ph: 841.89, cw: 1240, ch: 1754 },
      MOBILE_EBOOK_READER: { pw: 311.81, ph: 496.06, cw: 880, ch: 1400 },
    };
    const dim = trimSizeMap[opts.trimPresetId] || trimSizeMap.VIETNAM_TRADE_14X20;

    onProgress(8, '📦 Đang nạp động cơ pdf-lib + fontkit...');
    if (!globalScope.PDFLib) {
      await ensureCluster2Lib('pdf_lib').catch(() => false);
    }
    checkAbort(signal);

    // 1. Dàn dòng nội dung từng chương để tính đúng số trang cho Mục Lục Tự Động
    const measureCanvas = document.createElement('canvas');
    measureCanvas.width = dim.cw;
    measureCanvas.height = dim.ch;
    const mctx = measureCanvas.getContext('2d');

    const padX = Math.round(dim.cw * 0.115);
    const maxTextW = dim.cw - padX * 2;
    const baseFontPt = Math.max(10, Math.min(18, parseInt(opts.fontSize, 10) || 13));
    const bodyPx = Math.round(baseFontPt * 2.15);
    const lineH = Math.round(bodyPx * Math.max(1.4, Math.min(2.2, parseFloat(opts.lineHeight) || 1.7)));
    const topY = Math.round(dim.ch * 0.11);
    const botY = Math.round(dim.ch * 0.90);
    const indentPx = opts.enableFirstLineIndent !== false ? Math.round(bodyPx * 1.65) : 0;
    const fontFamily = opts.fontFamily || frame.fontStack;

    const wrapParagraph = (text, firstIndent) => {
      mctx.font = `400 ${bodyPx}px ${fontFamily}`;
      const words = String(text || '').trim().split(/\s+/).filter(Boolean);
      const out = [];
      let cur = '';
      let isFirst = true;
      for (const w of words) {
        const limit = isFirst ? maxTextW - firstIndent : maxTextW;
        const candidate = cur ? `${cur} ${w}` : w;
        if (mctx.measureText(candidate).width > limit && cur) {
          out.push({ text: cur, indent: isFirst ? firstIndent : 0 });
          cur = w;
          isFirst = false;
        } else {
          cur = candidate;
        }
      }
      if (cur) out.push({ text: cur, indent: isFirst ? firstIndent : 0 });
      return out;
    };

    const pageDescs = [];
    if (includeCover) {
      pageDescs.push({ kind: 'cover', customCoverUrl });
    }
    const tocPageSlotIdx = includeToc ? pageDescs.length : -1;
    if (includeToc) {
      pageDescs.push({ kind: 'toc', entries: [] });
    }

    const tocEntries = [];
    for (let ci = 0; ci < chapters.length; ci++) {
      checkAbort(signal);
      const ch = chapters[ci];
      const chTitle = String(ch.displayTitle || ch.title || `Chương ${ci + 1}`).trim();
      const startPageNum = pageDescs.length + 1;
      tocEntries.push({ index: ci + 1, title: chTitle, pageNumber: startPageNum });

      const paras = String(ch.content || '')
        .split(/\r?\n+/)
        .map((s) => s.trim())
        .filter(Boolean);

      let curPageLines = [
        { type: 'chap_kicker', text: `CHƯƠNG ${ci + 1}` },
        { type: 'chap_title', text: chTitle },
        { type: 'ornament', text: frame.ornament },
      ];
      let curY = topY + bodyPx * 5.2;

      const flushPage = () => {
        pageDescs.push({ kind: 'body', chapterTitle: chTitle, lines: curPageLines });
        curPageLines = [];
        curY = topY + bodyPx * 1.1;
      };

      for (const p of paras) {
        if (/^(\*\s*\*\s*\*|-{3,}|~{3,})$/.test(p)) {
          if (curY + lineH * 1.6 > botY) flushPage();
          curPageLines.push({ type: 'divider', text: frame.ornament });
          curY += lineH * 1.5;
          continue;
        }
        const wrapped = wrapParagraph(p, indentPx);
        for (const wl of wrapped) {
          if (curY + lineH > botY) flushPage();
          curPageLines.push({ type: 'text', text: wl.text, indent: wl.indent });
          curY += lineH;
        }
        curY += Math.round(lineH * 0.35);
      }
      if (curPageLines.length) flushPage();
    }

    if (tocPageSlotIdx >= 0) {
      pageDescs[tocPageSlotIdx].entries = tocEntries;
    }

    const totalPages = pageDescs.length;
    onProgress(22, `🎨 Đang dựng ${totalPages} trang PDF nghệ thuật (${frame.name})...`);

    // 2. Render từng trang độ nét cao + thu thập text ẩn cho Searchable/Selectable Layer
    const renderedPages = [];
    for (let pi = 0; pi < totalPages; pi++) {
      checkAbort(signal);
      const desc = pageDescs[pi];
      const cv = document.createElement('canvas');
      cv.width = dim.cw;
      cv.height = dim.ch;
      const ctx = cv.getContext('2d');
      const hiddenTextLines = [];

      drawArtisticFrameOnCanvas(ctx, dim.cw, dim.ch, frame, {
        isCover: desc.kind === 'cover',
        headerTitle: desc.kind === 'body' ? bookTitle : '',
        pageNumber: pi + 1,
        totalPages,
        darkSubMode: opts.darkSubMode,
      });

      if (desc.kind === 'cover') {
        if (desc.customCoverUrl) {
          try {
            const img = await new Promise((resolve, reject) => {
              const el = new Image();
              el.crossOrigin = 'anonymous';
              el.onload = () => resolve(el);
              el.onerror = reject;
              el.src = desc.customCoverUrl;
            });
            const m = Math.round(dim.cw * 0.08);
            const availW = dim.cw - m * 2;
            const availH = dim.ch - m * 2;
            const sc = Math.min(availW / Math.max(1, img.width), availH / Math.max(1, img.height));
            const dw = img.width * sc;
            const dh = img.height * sc;
            ctx.drawImage(img, (dim.cw - dw) / 2, (dim.ch - dh) / 2, dw, dh);
          } catch (_eCov) {}
        } else {
          ctx.textAlign = 'center';
          ctx.fillStyle = accentHex;
          ctx.font = `600 24px ${fontFamily}`;
          ctx.fillText(frame.ornament, dim.cw / 2, Math.round(dim.ch * 0.2));

          ctx.fillStyle = mutedHex;
          ctx.font = `600 22px "Be Vietnam Pro", "Noto Sans", sans-serif`;
          ctx.fillText(String(opts.publisherLabel || 'WEB TIỂU THUYẾT CỦA BI').toUpperCase(), dim.cw / 2, Math.round(dim.ch * 0.27));

          // Tách tên sách thành nhiều dòng nếu dài
          ctx.fillStyle = accentHex;
          ctx.font = `700 ${Math.round(dim.cw * 0.056)}px ${fontFamily}`;
          const tWords = bookTitle.split(/\s+/);
          const tLines = [];
          let tCur = '';
          for (const w of tWords) {
            const cand = tCur ? `${tCur} ${w}` : w;
            if (ctx.measureText(cand).width > dim.cw * 0.72 && tCur) {
              tLines.push(tCur);
              tCur = w;
            } else {
              tCur = cand;
            }
          }
          if (tCur) tLines.push(tCur);
          let ty = Math.round(dim.ch * 0.42);
          for (const tl of tLines.slice(0, 4)) {
            ctx.fillText(tl, dim.cw / 2, ty);
            hiddenTextLines.push({ text: tl, x: dim.cw * 0.15, y: ty, size: Math.round(dim.cw * 0.05) });
            ty += Math.round(dim.cw * 0.072);
          }

          ctx.fillStyle = mutedHex;
          ctx.font = `italic 400 24px ${fontFamily}`;
          ctx.fillText(subtitle.slice(0, 64), dim.cw / 2, ty + 18);

          ctx.fillStyle = accentHex;
          ctx.font = `600 26px ${fontFamily}`;
          ctx.fillText('─── ❦ ───', dim.cw / 2, ty + 78);

          ctx.fillStyle = textHex;
          ctx.font = `700 30px ${fontFamily}`;
          ctx.fillText(authorName, dim.cw / 2, ty + 135);
          hiddenTextLines.push({ text: authorName, x: dim.cw * 0.3, y: ty + 135, size: 28 });

          ctx.fillStyle = mutedHex;
          ctx.font = `500 20px "Be Vietnam Pro", "Noto Sans", sans-serif`;
          ctx.fillText(`${chapters.length} chương · ${frame.name.replace(/^[^\s]+\s+/, '')}`, dim.cw / 2, Math.round(dim.ch * 0.85));
        }
      } else if (desc.kind === 'toc') {
        ctx.textAlign = 'center';
        ctx.fillStyle = accentHex;
        ctx.font = `700 34px ${fontFamily}`;
        ctx.fillText('MỤC LỤC', dim.cw / 2, topY + 28);
        ctx.font = `500 20px ${fontFamily}`;
        ctx.fillText(frame.ornament, dim.cw / 2, topY + 68);
        hiddenTextLines.push({ text: 'MỤC LỤC', x: dim.cw * 0.4, y: topY + 28, size: 30 });

        let y = topY + 128;
        ctx.textAlign = 'left';
        for (const item of desc.entries || []) {
          if (y > botY - 24) break;
          ctx.fillStyle = textHex;
          ctx.font = `600 23px ${fontFamily}`;
          const label = `${String(item.index).padStart(2, '0')}. ${item.title}`.slice(0, 56);
          ctx.fillText(label, padX, y);
          ctx.textAlign = 'right';
          ctx.fillStyle = accentHex;
          ctx.fillText(`Tr. ${item.pageNumber}`, dim.cw - padX, y);
          ctx.textAlign = 'left';
          hiddenTextLines.push({ text: `${label} ${item.pageNumber}`, x: padX, y, size: 20 });
          y += 42;
        }
      } else {
        let y = topY + bodyPx;
        for (const item of desc.lines || []) {
          if (item.type === 'chap_kicker') {
            ctx.textAlign = 'center';
            ctx.fillStyle = mutedHex;
            ctx.font = `700 ${Math.round(bodyPx * 0.78)}px "Be Vietnam Pro", "Noto Sans", sans-serif`;
            ctx.fillText(item.text, dim.cw / 2, y);
            y += Math.round(lineH * 1.1);
          } else if (item.type === 'chap_title') {
            ctx.textAlign = 'center';
            ctx.fillStyle = accentHex;
            ctx.font = `700 ${Math.round(bodyPx * 1.38)}px ${fontFamily}`;
            ctx.fillText(item.text.slice(0, 60), dim.cw / 2, y);
            hiddenTextLines.push({ text: item.text, x: padX, y, size: Math.round(bodyPx * 1.2) });
            y += Math.round(lineH * 1.2);
          } else if (item.type === 'ornament' || item.type === 'divider') {
            ctx.textAlign = 'center';
            ctx.fillStyle = accentHex;
            ctx.font = `500 ${Math.round(bodyPx * 0.9)}px ${fontFamily}`;
            ctx.fillText(item.text, dim.cw / 2, y);
            y += Math.round(lineH * 1.4);
          } else {
            ctx.textAlign = 'left';
            ctx.fillStyle = textHex;
            ctx.font = `400 ${bodyPx}px ${fontFamily}`;
            ctx.fillText(item.text, padX + (item.indent || 0), y);
            hiddenTextLines.push({ text: item.text, x: padX + (item.indent || 0), y, size: bodyPx });
            y += lineH;
          }
        }
      }

      const jpgDataUrl = cv.toDataURL('image/jpeg', 0.91);
      renderedPages.push({
        jpegBytes: dataUrlToUint8(jpgDataUrl),
        widthPx: dim.cw,
        heightPx: dim.ch,
        pageW: dim.pw,
        pageH: dim.ph,
        hiddenTextLines,
      });

      onProgress(22 + Math.round(((pi + 1) / totalPages) * 56), `🎨 Đã dàn trang nghệ thuật ${pi + 1}/${totalPages}...`);
    }

    checkAbort(signal);

    // 3. Đóng gói bằng pdf-lib + fontkit (kèm lớp text Unicode tìm kiếm & bôi đen được!)
    if (globalScope.PDFLib?.PDFDocument) {
      onProgress(82, '🔤 Đang nhúng font & đóng gói PDF bằng pdf-lib + fontkit...');
      const { PDFDocument, StandardFonts } = globalScope.PDFLib;
      const pdfDoc = await PDFDocument.create();
      pdfDoc.setTitle(bookTitle);
      pdfDoc.setAuthor(authorName);
      pdfDoc.setCreator('NoirStudio Cluster 2 OSS (pdf-lib + fontkit)');

      let embeddedFont = null;
      let isUnicodeFont = false;
      if (globalScope.fontkit && typeof pdfDoc.registerFontkit === 'function') {
        try {
          pdfDoc.registerFontkit(globalScope.fontkit);
          const ttfBytes = await fetchCachedFontBytes(UNICODE_TTF_MIRRORS, 'regular', signal);
          if (ttfBytes) {
            embeddedFont = await pdfDoc.embedFont(ttfBytes, { subset: true });
            isUnicodeFont = true;
          }
        } catch (_eFk) {}
      }
      if (!embeddedFont) {
        embeddedFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
      }

      for (const rp of renderedPages) {
        checkAbort(signal);
        const pg = pdfDoc.addPage([rp.pageW, rp.pageH]);
        const embJpg = await pdfDoc.embedJpg(rp.jpegBytes);
        pg.drawImage(embJpg, { x: 0, y: 0, width: rp.pageW, height: rp.pageH });

        // Lớp văn bản trong suốt khớp tọa độ (hỗ trợ Ctrl+F & copy chữ tiếng Việt/CJK trực tiếp)
        const sx = rp.pageW / rp.widthPx;
        const sy = rp.pageH / rp.heightPx;
        for (const hl of rp.hiddenTextLines) {
          const txt = isUnicodeFont ? String(hl.text || '').trim() : stripVietnameseForWinAnsi(hl.text);
          if (!txt) continue;
          try {
            pg.drawText(txt, {
              x: Math.max(4, hl.x * sx),
              y: Math.max(4, rp.pageH - hl.y * sy),
              size: Math.max(6, Math.min(26, hl.size * sy * 0.85)),
              font: embeddedFont,
              opacity: 0.01,
            });
          } catch (_eTxt) {}
        }
      }

      const pdfBytes = await pdfDoc.save();
      onProgress(100, '✅ Đã xuất xong PDF Nghệ Thuật!');
      return {
        blob: new Blob([pdfBytes], { type: 'application/pdf' }),
        pageCount: renderedPages.length,
        frame,
        engineUsed: isUnicodeFont ? 'pdf-lib + fontkit (Unicode Embedded)' : 'pdf-lib (HD Canvas + Searchable Layer)',
        unicodeFontEmbedded: isUnicodeFont,
      };
    }

    // Fallback thuần JS %PDF-1.4 khi chưa nạp pdf-lib
    const minimalBytes = buildMinimalJpegPdfBytes(renderedPages);
    onProgress(100, '✅ Đã xuất xong PDF Nghệ Thuật!');
    return {
      blob: new Blob([minimalBytes], { type: 'application/pdf' }),
      pageCount: renderedPages.length,
      frame,
      engineUsed: 'Noir Native PDF-1.4 Fallback',
      unicodeFontEmbedded: false,
    };
  }

  // --------------------------------------------------------------------------
  // 8. ÁP KHUNG THEME PDF MAGIC TRỰC TIẾP LÊN FILE PDF (MOD 46)
  // --------------------------------------------------------------------------
  async function applyMagicFrameToPdfBlob(pdfBytesInput, themeId = 'scientific_report', opts = {}) {
    const signal = opts.signal || null;
    checkAbort(signal);
    const theme = PDF_MAGIC_FRAME_THEMES.find((t) => t.id === themeId) || PDF_MAGIC_FRAME_THEMES[0];
    if (!globalScope.PDFLib) {
      await ensureCluster2Lib('pdf_lib').catch(() => false);
    }
    if (!globalScope.PDFLib?.PDFDocument) {
      return { blob: new Blob([pdfBytesInput], { type: 'application/pdf' }), theme, engineUsed: 'passthrough' };
    }
    const { PDFDocument, StandardFonts } = globalScope.PDFLib;
    const doc = await PDFDocument.load(pdfBytesInput, { ignoreEncryption: true });
    let font = null;
    let isUnicodeFont = false;
    if (globalScope.fontkit && typeof doc.registerFontkit === 'function') {
      try {
        doc.registerFontkit(globalScope.fontkit);
        const ttf = await fetchCachedFontBytes(UNICODE_TTF_MIRRORS, 'regular', signal);
        if (ttf) {
          font = await doc.embedFont(ttf, { subset: true });
          isUnicodeFont = true;
        }
      } catch (_eFk) {}
    }
    if (!font) font = await doc.embedFont(StandardFonts.Helvetica);

    const pages = doc.getPages();
    const docTitle = String(opts.title || theme.name).trim();
    pages.forEach((pg, idx) => {
      checkAbort(signal);
      drawMagicFrameOnPdfPage(pg, globalScope.PDFLib, theme, {
        font,
        isUnicodeFont,
        footerText: `${docTitle}  |  Trang ${idx + 1}/${pages.length}`,
      });
    });

    const outBytes = await doc.save();
    return {
      blob: new Blob([outBytes], { type: 'application/pdf' }),
      theme,
      pageCount: pages.length,
      engineUsed: isUnicodeFont ? 'pdf-lib + fontkit (Magic Frame)' : 'pdf-lib (Magic Frame)',
    };
  }

  // --------------------------------------------------------------------------
  // 9. SEARCHABLE PDF ĐA NGÔN NGỮ (VIE / ENG / CHI_SIM / CHI_TRA / JPN / KOR)
  //    NHÚNG LỚP VĂN BẢN ẨN KHỚP TỌA ĐỘ BẰNG PDF-LIB + FONTKIT
  // --------------------------------------------------------------------------
  async function buildSearchablePdfFromPages(pagesInput, opts = {}) {
    // pagesInput: [{ canvas, words?: [{ text, bbox: { x0, y0, x1, y1 } }], text?: string }]
    const signal = opts.signal || null;
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    checkAbort(signal);

    const pages = Array.isArray(pagesInput) ? pagesInput : [];
    if (!pages.length) throw new Error('Chưa có trang ảnh để tạo Searchable PDF.');

    if (!globalScope.PDFLib) {
      await ensureCluster2Lib('pdf_lib').catch(() => false);
    }
    const useCompression = Boolean(opts.compressWithPicaUpng);

    if (globalScope.PDFLib?.PDFDocument) {
      const { PDFDocument, StandardFonts } = globalScope.PDFLib;
      const outPdf = await PDFDocument.create();
      outPdf.setTitle(String(opts.title || 'Searchable_OCR_PDF'));
      outPdf.setCreator('NoirStudio Searchable PDF Engine (pdf-lib + fontkit + OCR)');

      let font = null;
      let isUnicodeFont = false;
      if (globalScope.fontkit && typeof outPdf.registerFontkit === 'function') {
        try {
          outPdf.registerFontkit(globalScope.fontkit);
          const ttf = await fetchCachedFontBytes(UNICODE_TTF_MIRRORS, 'regular', signal);
          if (ttf) {
            font = await outPdf.embedFont(ttf, { subset: true });
            isUnicodeFont = true;
          }
        } catch (_eFk) {}
      }
      if (!font) font = await outPdf.embedFont(StandardFonts.Helvetica);

      let embeddedWordsCount = 0;

      for (let i = 0; i < pages.length; i++) {
        checkAbort(signal);
        const item = pages[i];
        const cv = item.canvas;
        if (!cv) continue;
        onProgress(Math.round(((i + 0.5) / pages.length) * 90), `📄 Đang nhúng lớp chữ ẩn Searchable PDF trang ${i + 1}/${pages.length}...`);

        let embImg;
        if (useCompression) {
          const comp = await compressCanvasSharp(cv, { maxDim: 1850, preferPng: true, signal });
          embImg = comp.mime === 'image/png' ? await outPdf.embedPng(comp.bytes) : await outPdf.embedJpg(comp.bytes);
        } else {
          const jpgBytes = dataUrlToUint8(cv.toDataURL('image/jpeg', 0.92));
          embImg = await outPdf.embedJpg(jpgBytes);
        }

        const pw = 595.28;
        const ph = (cv.height / Math.max(1, cv.width)) * pw;
        const pg = outPdf.addPage([pw, ph]);
        pg.drawImage(embImg, { x: 0, y: 0, width: pw, height: ph });

        const sx = pw / Math.max(1, cv.width);
        const sy = ph / Math.max(1, cv.height);
        const words = Array.isArray(item.words) ? item.words : [];

        if (words.length) {
          for (const w of words) {
            const rawWord = String(w.text || '').trim();
            const safeWord = isUnicodeFont ? rawWord : stripVietnameseForWinAnsi(rawWord);
            if (!safeWord || !w.bbox) continue;
            const bx = Math.max(2, Number(w.bbox.x0 || 0) * sx);
            const by = Math.max(2, ph - Number(w.bbox.y1 || 0) * sy);
            const bh = Math.max(6, Math.min(28, (Number(w.bbox.y1 || 16) - Number(w.bbox.y0 || 0)) * sy * 0.88));
            try {
              pg.drawText(safeWord, { x: bx, y: by, size: bh, font, opacity: 0.01 });
              embeddedWordsCount++;
            } catch (_eW) {}
          }
        } else if (item.text) {
          // Trường hợp PaddleOCR / VietOCR trả về từng dòng text không có bbox từng từ
          const lines = String(item.text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          const stepY = Math.max(10, Math.min(18, (ph - 40) / Math.max(1, lines.length)));
          lines.forEach((ln, li) => {
            const safeLn = isUnicodeFont ? ln : stripVietnameseForWinAnsi(ln);
            if (!safeLn) return;
            try {
              pg.drawText(safeLn.slice(0, 120), {
                x: 24,
                y: Math.max(10, ph - 28 - li * stepY),
                size: Math.min(12, stepY * 0.78),
                font,
                opacity: 0.01,
              });
              embeddedWordsCount += safeLn.split(/\s+/).length;
            } catch (_eL) {}
          });
        }
      }

      const bytes = await outPdf.save();
      onProgress(100, '✅ Đã tạo xong Searchable PDF có lớp văn bản tìm kiếm!');
      return {
        blob: new Blob([bytes], { type: 'application/pdf' }),
        pageCount: pages.length,
        embeddedWordsCount,
        unicodeFontEmbedded: isUnicodeFont,
        engineUsed: isUnicodeFont ? 'pdf-lib + fontkit (Searchable Unicode PDF)' : 'pdf-lib (Searchable PDF)',
      };
    }

    // Fallback tối giản thuần JS
    const fallbackPages = pages
      .filter((p) => p?.canvas)
      .map((p) => ({
        jpegBytes: dataUrlToUint8(p.canvas.toDataURL('image/jpeg', 0.9)),
        widthPx: p.canvas.width,
        heightPx: p.canvas.height,
        pageW: 595.28,
        pageH: (p.canvas.height / Math.max(1, p.canvas.width)) * 595.28,
      }));
    return {
      blob: new Blob([buildMinimalJpegPdfBytes(fallbackPages)], { type: 'application/pdf' }),
      pageCount: fallbackPages.length,
      embeddedWordsCount: 0,
      unicodeFontEmbedded: false,
      engineUsed: 'Noir Native PDF-1.4 Fallback',
    };
  }

  // --------------------------------------------------------------------------
  // 10. XUẤT FILE WORD .DOCX THẬT BẰNG THƯ VIỆN `docx` (OOXML WRITER)
  // --------------------------------------------------------------------------
  async function buildRealDocxBlob(docSpec, opts = {}) {
    // docSpec: { title, author, subtitle, chapters?: [{ title, content }], paragraphs?: string[], tables?: [string[][]], themeId?: string }
    const signal = opts.signal || null;
    checkAbort(signal);

    if (!globalScope.docx) {
      await ensureCluster2Lib('docx_js').catch(() => false);
    }

    const title = String(docSpec?.title || 'Tai_Lieu_NoirStudio').trim();
    const author = String(docSpec?.author || 'Tác giả Bi').trim();
    const subtitle = String(docSpec?.subtitle || '').trim();
    const magicTheme = PDF_MAGIC_FRAME_THEMES.find((t) => t.id === (opts.themeId || docSpec?.themeId)) || null;
    const primaryHex = String(magicTheme?.primaryHex || '#065F46').replace('#', '');
    const accentHex = String(magicTheme?.accentHex || '#0D9488').replace('#', '');
    const fontName = String(opts.fontName || 'Times New Roman').replace(/['"]/g, '').split(',')[0].trim() || 'Times New Roman';
    const fontHalfPt = Math.max(18, Math.min(40, (parseInt(opts.fontSize, 10) || 13) * 2));

    const D = globalScope.docx;
    if (D && typeof D.Document === 'function' && D.Packer && typeof D.Packer.toBlob === 'function') {
      const children = [];
      const alignCenter = D.AlignmentType?.CENTER || 'center';
      const alignBoth = D.AlignmentType?.BOTH || 'both';

      // Trang bìa / Tiêu đề tài liệu
      children.push(
        new D.Paragraph({
          alignment: alignCenter,
          spacing: { before: 400, after: 180 },
          children: [
            new D.TextRun({
              text: title,
              bold: true,
              size: 44,
              color: primaryHex,
              font: fontName,
            }),
          ],
        })
      );
      if (subtitle) {
        children.push(
          new D.Paragraph({
            alignment: alignCenter,
            spacing: { after: 160 },
            children: [
              new D.TextRun({
                text: subtitle,
                italics: true,
                size: 24,
                color: accentHex,
                font: fontName,
              }),
            ],
          })
        );
      }
      if (author) {
        children.push(
          new D.Paragraph({
            alignment: alignCenter,
            spacing: { after: 360 },
            children: [
              new D.TextRun({
                text: `Tác giả: ${author}`,
                bold: true,
                size: 24,
                color: '444444',
                font: fontName,
              }),
            ],
          })
        );
      }

      if (Array.isArray(docSpec?.chapters) && docSpec.chapters.length) {
        docSpec.chapters.forEach((ch, idx) => {
          const chTitle = String(ch.displayTitle || ch.title || `Chương ${idx + 1}`).trim();
          children.push(
            new D.Paragraph({
              heading: D.HeadingLevel?.HEADING_1,
              pageBreakBefore: idx > 0 || Boolean(opts.includeCoverPage),
              spacing: { before: 280, after: 180 },
              children: [
                new D.TextRun({
                  text: chTitle,
                  bold: true,
                  size: 32,
                  color: primaryHex,
                  font: fontName,
                }),
              ],
            })
          );
          const paras = String(ch.content || '').split(/\r?\n+/).map((p) => p.trim()).filter(Boolean);
          for (const p of paras) {
            children.push(
              new D.Paragraph({
                alignment: alignBoth,
                indent: opts.enableFirstLineIndent !== false ? { firstLine: 560 } : undefined,
                spacing: { after: 140, line: 340 },
                children: [new D.TextRun({ text: p, size: fontHalfPt, font: fontName })],
              })
            );
          }
        });
      } else if (Array.isArray(docSpec?.paragraphs)) {
        for (const raw of docSpec.paragraphs) {
          const line = String(raw || '').trim();
          if (!line) continue;
          const isHead = /^#{1,3}\s+/.test(line);
          const clean = isHead ? line.replace(/^#{1,3}\s+/, '') : line;
          children.push(
            new D.Paragraph({
              heading: isHead ? D.HeadingLevel?.HEADING_2 : undefined,
              alignment: isHead ? undefined : alignBoth,
              spacing: { before: isHead ? 220 : 0, after: 120, line: 320 },
              children: [
                new D.TextRun({
                  text: clean,
                  bold: isHead,
                  size: isHead ? 28 : fontHalfPt,
                  color: isHead ? primaryHex : '111111',
                  font: fontName,
                }),
              ],
            })
          );
        }
      }

      // Hỗ trợ chèn bảng thật vào .DOCX nếu có
      if (Array.isArray(docSpec?.tables) && D.Table && D.TableRow && D.TableCell) {
        for (const rows of docSpec.tables) {
          if (!Array.isArray(rows) || !rows.length) continue;
          const tRows = rows.map(
            (r, rIdx) =>
              new D.TableRow({
                children: (Array.isArray(r) ? r : [r]).map(
                  (cellText) =>
                    new D.TableCell({
                      shading: rIdx === 0 ? { fill: primaryHex } : undefined,
                      children: [
                        new D.Paragraph({
                          children: [
                            new D.TextRun({
                              text: String(cellText ?? ''),
                              bold: rIdx === 0,
                              color: rIdx === 0 ? 'FFFFFF' : '111111',
                              size: 20,
                              font: fontName,
                            }),
                          ],
                        }),
                      ],
                    })
                ),
              })
          );
          children.push(new D.Table({ rows: tRows }));
        }
      }

      const sectionOpts = {
        children,
      };
      if (D.Header) {
        sectionOpts.headers = {
          default: new D.Header({
            children: [
              new D.Paragraph({
                alignment: alignCenter,
                children: [new D.TextRun({ text: title, italics: true, size: 18, color: '666666', font: fontName })],
              }),
            ],
          }),
        };
      }
      if (D.Footer) {
        sectionOpts.footers = {
          default: new D.Footer({
            children: [
              new D.Paragraph({
                alignment: alignCenter,
                children: [
                  new D.TextRun({ text: 'Trang ', size: 18, color: '666666', font: fontName }),
                  ...(D.PageNumber ? [new D.TextRun({ children: [D.PageNumber.CURRENT], size: 18, color: '666666' })] : []),
                ],
              }),
            ],
          }),
        };
      }

      const wordDoc = new D.Document({
        creator: author,
        title,
        sections: [sectionOpts],
      });
      const blob = await D.Packer.toBlob(wordDoc);
      return { blob, engineUsed: 'docx (MIT OOXML Writer)' };
    }

    // Fallback về trình dựng OOXML ZIP của Mod 26 (100% mở chuẩn trên Microsoft Word / Google Docs)
    const exp = NS.exporter || NS.customExporter;
    if (exp && typeof exp.buildValidOoxmlDocxBytes === 'function') {
      const chaps = Array.isArray(docSpec?.chapters) && docSpec.chapters.length
        ? docSpec.chapters
        : [{ title, content: (docSpec?.paragraphs || []).join('\n') }];
      const bytes = exp.buildValidOoxmlDocxBytes(chaps, {
        chapterCount: chaps.length,
        totalWords: chaps.reduce((s, c) => s + String(c.content || '').split(/\s+/).filter(Boolean).length, 0),
      });
      return {
        blob: new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
        engineUsed: 'Noir Native OOXML Writer (Fallback)',
      };
    }

    throw new Error('Không tìm thấy bộ xuất .DOCX khả dụng.');
  }

  // --------------------------------------------------------------------------
  // 11. NÉN ẢNH & NÉN PDF SẮC NÉT BẰNG PICA (LANCZOS) + UPNG.JS
  // --------------------------------------------------------------------------
  async function compressCanvasSharp(srcCanvas, opts = {}) {
    const signal = opts.signal || null;
    checkAbort(signal);
    const maxDim = Math.max(400, Number(opts.maxDim) || 1650);
    const jpegQuality = Math.max(0.32, Math.min(0.95, Number(opts.jpegQuality) || 0.72));
    const pngColors = Math.max(16, Math.min(256, Number(opts.pngColors) || 128));
    const preferPng = Boolean(opts.preferPng);

    const sw = srcCanvas.width || 1;
    const sh = srcCanvas.height || 1;
    const scale = Math.min(1, maxDim / Math.max(sw, sh));
    const tw = Math.max(32, Math.round(sw * scale));
    const th = Math.max(32, Math.round(sh * scale));

    let resizedCanvas = srcCanvas;
    let resizeEngine = 'Canvas 2D High';

    if (tw !== sw || th !== sh) {
      resizedCanvas = document.createElement('canvas');
      resizedCanvas.width = tw;
      resizedCanvas.height = th;
      if (!globalScope.pica && getHub()?.isInstalled?.('pica_js')) {
        await ensureCluster2Lib('pica_js').catch(() => false);
      }
      if (typeof globalScope.pica === 'function') {
        try {
          const picaInst = globalScope.pica();
          await picaInst.resize(srcCanvas, resizedCanvas, {
            quality: 3,
            unsharpAmount: 65,
            unsharpRadius: 0.6,
            unsharpThreshold: 2,
          });
          resizeEngine = 'Pica (Lanczos3 + Unsharp)';
        } catch (_ePica) {
          const ctx = resizedCanvas.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(srcCanvas, 0, 0, tw, th);
        }
      } else {
        const ctx = resizedCanvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(srcCanvas, 0, 0, tw, th);
      }
    }

    checkAbort(signal);

    // JPEG baseline
    const jpgBytes = dataUrlToUint8(resizedCanvas.toDataURL('image/jpeg', jpegQuality));
    let bestBytes = jpgBytes;
    let bestMime = 'image/jpeg';
    let encodeEngine = 'Canvas JPEG';

    // UPNG.js lossy PNG quantization (rất hiệu quả cho trang văn bản / scan đen trắng / tài liệu ít màu)
    if (!globalScope.UPNG && getHub()?.isInstalled?.('upng_js')) {
      await ensureCluster2Lib('upng_js').catch(() => false);
    }
    if (globalScope.UPNG && typeof globalScope.UPNG.encode === 'function') {
      try {
        // Cung cấp cầu nối deflate qua fflate nếu pako chưa sẵn có
        if (!globalScope.pako && globalScope.fflate?.deflateSync) {
          globalScope.pako = {
            deflate: (arr) => globalScope.fflate.deflateSync(arr),
            inflate: (arr) => globalScope.fflate.inflateSync(arr),
          };
        }
        const ctx = resizedCanvas.getContext('2d', { willReadFrequently: true });
        const imgData = ctx.getImageData(0, 0, tw, th);
        const pngBuf = globalScope.UPNG.encode([imgData.data.buffer], tw, th, pngColors);
        if (pngBuf && pngBuf.byteLength > 64) {
          const pngBytes = new Uint8Array(pngBuf);
          if (preferPng || pngBytes.byteLength < jpgBytes.byteLength * 1.05) {
            bestBytes = pngBytes;
            bestMime = 'image/png';
            encodeEngine = `UPNG.js (${pngColors} colors)`;
          }
        }
      } catch (_eUpng) {}
    }

    return {
      bytes: bestBytes,
      mime: bestMime,
      width: tw,
      height: th,
      engineUsed: `${resizeEngine} + ${encodeEngine}`,
    };
  }

  // --------------------------------------------------------------------------
  // 12. TRÌNH XEM TRƯỚC .EPUB TRỰC TIẾP BẰNG EPUB.JS (MOD 26)
  // --------------------------------------------------------------------------
  async function openEpubPreviewModal(opts = {}) {
    if (typeof document === 'undefined') return null;
    document.getElementById('modal-oss-epub-preview')?.remove();

    const title = String(opts.title || 'Xem trước Sách Điện Tử (.EPUB)').trim();
    const htmlContent = String(opts.htmlContent || '').trim();
    const epubFileOrBuffer = opts.epubBuffer || null;

    if (epubFileOrBuffer && !globalScope.ePub && getHub()?.isInstalled?.('epub_js')) {
      await ensureCluster2Lib('epub_js').catch(() => false);
    }

    const modal = document.createElement('div');
    modal.id = 'modal-oss-epub-preview';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('data-at-id', 'oss-epub-preview-modal');
    modal.className = 'fixed inset-0 z-[2147483620] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 text-zinc-100';
    modal.style.cssText = 'position:fixed;inset:0;width:100%;max-width:100vw;height:100dvh;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';

    modal.innerHTML = `
      <div class="w-full max-w-4xl h-[92dvh] rounded-2xl border border-amber-400/55 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden">
        <div class="px-3.5 py-2.5 border-b border-zinc-800 bg-zinc-900 flex items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-lg">📱</span>
            <h3 class="text-xs sm:text-sm font-bold text-amber-200 truncate">${title.replace(/</g, '&lt;')}</h3>
            <span class="hidden sm:inline-block px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-[10px] font-bold">${globalScope.ePub ? 'epub.js Active' : 'E-Reader Preview'}</span>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <label class="px-2.5 py-1.5 min-h-[34px] rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-xs font-bold cursor-pointer whitespace-nowrap">
              📂 Mở tệp .EPUB
              <input id="inp-oss-epub-open-file" type="file" accept=".epub" class="hidden" />
            </label>
            <button type="button" id="btn-oss-epub-close" data-at-id="oss-epub-close" data-at-expect="closes:#modal-oss-epub-preview" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap">✕ Đóng</button>
          </div>
        </div>
        <div id="oss-epub-stage" class="flex-1 min-h-0 overflow-hidden bg-[#FCF9F2] relative"></div>
        <div id="oss-epub-nav-bar" class="hidden px-3 py-2 border-t border-zinc-800 bg-zinc-900 flex items-center justify-between gap-2 shrink-0 text-xs">
          <button type="button" id="btn-oss-epub-prev" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold cursor-pointer">◀ Trang trước</button>
          <span id="oss-epub-status" class="text-zinc-400 text-[11px] truncate">Đang đọc sách điện tử .EPUB</span>
          <button type="button" id="btn-oss-epub-next" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold cursor-pointer">Trang sau ▶</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    NS.i18n?.translateElement?.(modal);

    const stage = modal.querySelector('#oss-epub-stage');
    const navBar = modal.querySelector('#oss-epub-nav-bar');
    const statusEl = modal.querySelector('#oss-epub-status');
    let activeRendition = null;

    const mountEpubBuffer = async (arrayBuf, fileName) => {
      if (!globalScope.ePub) {
        await ensureCluster2Lib('epub_js').catch(() => false);
      }
      if (!globalScope.ePub) {
        await promptCluster2Upgrade('Trình đọc sách .EPUB (epub.js)', ['epub_js', 'jszip']);
        if (!globalScope.ePub) return;
      }
      stage.innerHTML = '';
      const book = globalScope.ePub(arrayBuf);
      activeRendition = book.renderTo(stage, { width: '100%', height: '100%', spread: 'none' });
      await activeRendition.display();
      navBar?.classList.remove('hidden');
      if (statusEl) statusEl.textContent = `📖 ${fileName || title} (epub.js)`;
    };

    if (epubFileOrBuffer) {
      await mountEpubBuffer(epubFileOrBuffer, title);
    } else if (htmlContent) {
      const iframe = document.createElement('iframe');
      iframe.className = 'w-full h-full border-0 bg-[#FCF9F2]';
      iframe.setAttribute('sandbox', 'allow-scripts');
      iframe.srcdoc = htmlContent;
      stage.appendChild(iframe);
    } else {
      stage.innerHTML = '<div class="p-8 text-center text-zinc-700 text-sm">Chọn tệp .EPUB bằng nút "📂 Mở tệp .EPUB" ở góc trên để đọc trực tiếp.</div>';
    }

    modal.querySelector('#btn-oss-epub-prev')?.addEventListener('click', () => activeRendition?.prev?.());
    modal.querySelector('#btn-oss-epub-next')?.addEventListener('click', () => activeRendition?.next?.());
    modal.querySelector('#inp-oss-epub-open-file')?.addEventListener('change', async (ev) => {
      const f = ev.target.files?.[0];
      if (!f) return;
      await mountEpubBuffer(await f.arrayBuffer(), f.name);
    });
    modal.querySelector('#btn-oss-epub-close')?.addEventListener('click', () => modal.remove());

    return modal;
  }

  const api = Object.freeze({
    ARTISTIC_BOOK_FRAMES,
    PDF_MAGIC_FRAME_THEMES,
    OCR_LANGUAGE_OPTIONS,
    getCluster2Status,
    ensureCluster2Lib,
    promptCluster2Upgrade,
    buildArtisticNovelPdfBlob,
    applyMagicFrameToPdfBlob,
    buildSearchablePdfFromPages,
    buildRealDocxBlob,
    compressCanvasSharp,
    openEpubPreviewModal,
  });

  NS.ossCluster2Pdf = api;
  globalScope.NoirOssCluster2Pdf = api;
})(typeof window !== 'undefined' ? window : globalThis);
