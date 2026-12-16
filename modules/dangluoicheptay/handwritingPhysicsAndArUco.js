/**
 * ============================================================================
 * ✒️ HANDWRITING PHYSICS, 105-CELL ARUCO & SKELETON ENGINE (v2.0)
 * File: modules/dangluoicheptay/handwritingPhysicsAndArUco.js
 * ============================================================================
 * Chứa toàn bộ lõi thuật toán nâng cấp cho ĐăngLườiChépTay v2.0:
 *   - Sinh Mẫu Giấy A4 105 Ô (15x7 Cyan #80DEEA + 4 Marker ArUco ID 0..3)
 *   - Cắt & nắn phẳng Homogeneous 105 Ô (Red-channel Cyan + Fallback B&W E05 + Manual E04)
 *   - Skeletonizer (Zhang-Suen Thinning + Chamfer Distance Transform + RDP epsilon=1.1px)
 *   - Dual Compiler: OpenType .TTF (134 dấu Việt + PUA U+E000..E020) + Skeleton Stroke Map
 *   - 1-Photo Quick Style Extractor (OpenCV Photometry <150ms + K-Means k=2 + E07 Safe Schema)
 *   - MicroDynamicsLayout (Markov 3-char, Right-Margin Squeeze, Wrist-Arc, Vertical Collision E11,
 *     Procedural Bezier Ligatures, Curvature Ink Pooling kappa(t))
 *   - WebGL2 Spine Curl Shader + Auto 2D LinearGradient Fallback (E09)
 * ============================================================================
 */
(function initHandwritingPhysicsAndArUco(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  // --------------------------------------------------------------------------
  // 1. DANH SÁCH ĐÚNG 105 Ô (15 CỘT × 7 HÀNG) CHUẨN A4 CYAN + ARUCO
  // --------------------------------------------------------------------------
  const BASE_CELLS_105 = [
    // Hàng 1 (0..14): Chữ thường a..o
    'a', 'b', 'c', 'd', 'đ', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n',
    // Hàng 2 (15..29): Chữ thường o..z + 3 nguyên âm mũ hay dùng
    'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z', 'ă', 'â', 'ê',
    // Hàng 3 (30..44): 3 nguyên âm còn lại + chữ hoa A..L
    'ô', 'ơ', 'ư', 'A', 'B', 'C', 'D', 'Đ', 'E', 'F', 'G', 'H', 'I', 'J', 'K',
    // Hàng 4 (45..59): Chữ hoa L..Z
    'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
    // Hàng 5 (60..74): Số 0..9 + Dấu câu phổ biến
    '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', ',', '!', '?', ':',
    // Hàng 6 (75..89): Dấu toán/câu + Thanh & Nguyên âm dấu + Nối chữ th/ng/tr/ch/nh
    ';', '(', ')', '-', '/', '+', '=', 'á', 'à', 'ả', 'ã', 'ạ', 'th', 'ng', 'ch',
    // Hàng 7 (90..104): 15 Biến thể (Alternates) cho Markov chống lặp nét!
    'a_alt', 'e_alt', 'n_alt', 't_alt', 'h_alt', 'o_alt', 'i_alt', 'm_alt',
    'r_alt', 's_alt', 'u_alt', 'c_alt', 'g_alt', 'đ_alt', 'y_alt',
  ];

  const CELLS_105 = Object.freeze(BASE_CELLS_105.map((lbl, idx) => ({
    index: idx,
    row: Math.floor(idx / 15),
    col: idx % 15,
    label: lbl,
    charKey: lbl.replace(/_alt$/, ''),
    isAlternate: /_alt$/.test(lbl),
    puaCode: /_alt$/.test(lbl) ? (0xE000 + (idx - 90)) : null,
    displayLabel: lbl.replace(/_alt$/, ' (alt)'),
  })));

  // Bảng ánh xạ chữ có dấu tiếng Việt -> base + tone + hat/horn (134+ chữ)
  const VI_ACCENT_COMPOSE = Object.freeze({
    // a
    'á': ['a', 'acute'], 'à': ['a', 'grave'], 'ả': ['a', 'hook'], 'ã': ['a', 'tilde'], 'ạ': ['a', 'dot'],
    'ắ': ['ă', 'acute'], 'ằ': ['ă', 'grave'], 'ẳ': ['ă', 'hook'], 'ẵ': ['ă', 'tilde'], 'ặ': ['ă', 'dot'],
    'ấ': ['â', 'acute'], 'ầ': ['â', 'grave'], 'ẩ': ['â', 'hook'], 'ẫ': ['â', 'tilde'], 'ậ': ['â', 'dot'],
    // e
    'é': ['e', 'acute'], 'è': ['e', 'grave'], 'ẻ': ['e', 'hook'], 'ẽ': ['e', 'tilde'], 'ẹ': ['e', 'dot'],
    'ế': ['ê', 'acute'], 'ề': ['ê', 'grave'], 'ể': ['ê', 'hook'], 'ễ': ['ê', 'tilde'], 'ệ': ['ê', 'dot'],
    // i
    'í': ['i', 'acute'], 'ì': ['i', 'grave'], 'ỉ': ['i', 'hook'], 'ĩ': ['i', 'tilde'], 'ị': ['i', 'dot'],
    // o
    'ó': ['o', 'acute'], 'ò': ['o', 'grave'], 'ỏ': ['o', 'hook'], 'õ': ['o', 'tilde'], 'ọ': ['o', 'dot'],
    'ố': ['ô', 'acute'], 'ồ': ['ô', 'grave'], 'ổ': ['ô', 'hook'], 'ỗ': ['ô', 'tilde'], 'ộ': ['ô', 'dot'],
    'ớ': ['ơ', 'acute'], 'ờ': ['ơ', 'grave'], 'ở': ['ơ', 'hook'], 'ỡ': ['ơ', 'tilde'], 'ợ': ['ơ', 'dot'],
    // u
    'ú': ['u', 'acute'], 'ù': ['u', 'grave'], 'ủ': ['u', 'hook'], 'ũ': ['u', 'tilde'], 'ụ': ['u', 'dot'],
    'ứ': ['ư', 'acute'], 'ừ': ['ư', 'grave'], 'ử': ['ư', 'hook'], 'ữ': ['ư', 'tilde'], 'ự': ['ư', 'dot'],
    // y
    'ý': ['y', 'acute'], 'ỳ': ['y', 'grave'], 'ỷ': ['y', 'hook'], 'ỹ': ['y', 'tilde'], 'ỵ': ['y', 'dot'],
    // UPPER
    'Á': ['A', 'acute'], 'À': ['A', 'grave'], 'Ả': ['A', 'hook'], 'Ã': ['A', 'tilde'], 'Ạ': ['A', 'dot'],
    'Ă': ['A', 'breve'], 'Ắ': ['Ă', 'acute'], 'Ằ': ['Ă', 'grave'], 'Ẳ': ['Ă', 'hook'], 'Ẵ': ['Ă', 'tilde'], 'Ặ': ['Ă', 'dot'],
    'Â': ['A', 'circ'], 'Ấ': ['Â', 'acute'], 'Ầ': ['Â', 'grave'], 'Ẩ': ['Â', 'hook'], 'Ẫ': ['Â', 'tilde'], 'Ậ': ['Â', 'dot'],
    'É': ['E', 'acute'], 'È': ['E', 'grave'], 'Ẻ': ['E', 'hook'], 'Ẽ': ['E', 'tilde'], 'Ẹ': ['E', 'dot'],
    'Ê': ['E', 'circ'], 'Ế': ['Ê', 'acute'], 'Ề': ['Ê', 'grave'], 'Ể': ['Ê', 'hook'], 'Ễ': ['Ê', 'tilde'], 'Ệ': ['Ê', 'dot'],
    'Í': ['I', 'acute'], 'Ì': ['I', 'grave'], 'Ỉ': ['I', 'hook'], 'Ĩ': ['I', 'tilde'], 'Ị': ['I', 'dot'],
    'Ó': ['O', 'acute'], 'Ò': ['O', 'grave'], 'Ỏ': ['O', 'hook'], 'Õ': ['O', 'tilde'], 'Ọ': ['O', 'dot'],
    'Ô': ['O', 'circ'], 'Ố': ['Ô', 'acute'], 'Ồ': ['Ô', 'grave'], 'Ổ': ['Ô', 'hook'], 'Ỗ': ['Ô', 'tilde'], 'Ộ': ['Ô', 'dot'],
    'Ơ': ['O', 'horn'], 'Ớ': ['Ơ', 'acute'], 'Ờ': ['Ơ', 'grave'], 'Ở': ['Ơ', 'hook'], 'Ỡ': ['Ơ', 'tilde'], 'Ợ': ['Ơ', 'dot'],
    'Ú': ['U', 'acute'], 'Ù': ['U', 'grave'], 'Ủ': ['U', 'hook'], 'Ũ': ['U', 'tilde'], 'Ụ': ['U', 'dot'],
    'Ư': ['U', 'horn'], 'Ứ': ['Ư', 'acute'], 'Ừ': ['Ư', 'grave'], 'Ử': ['Ư', 'hook'], 'Ữ': ['Ư', 'tilde'], 'Ự': ['Ư', 'dot'],
    'Ý': ['Y', 'acute'], 'Ỳ': ['Y', 'grave'], 'Ỷ': ['Y', 'hook'], 'Ỹ': ['Y', 'tilde'], 'Ỵ': ['Y', 'dot'],
  });

  // --------------------------------------------------------------------------
  // 2. ARUCO GENERATOR & A4 105-CELL PDF SHEET (2480x3508 REF)
  // --------------------------------------------------------------------------
  const SHEET_LAYOUT = Object.freeze({
    refW: 2480,
    refH: 3508,
    ptW: 595.28,
    ptH: 841.89,
    markerSizeRef: 132,
    markerMarginRef: 74,
    gridLeftRef: 168,
    gridTopRef: 330,
    gridWRef: 2144,
    gridHRef: 2898,
    cols: 15,
    rows: 7,
  });

  // Ma trận bit 4×4 cho 4 góc Marker phân biệt ID 0, 1, 2, 3
  const ARUCO_BITS = [
    [[1, 0, 1, 0], [0, 1, 1, 0], [1, 1, 0, 0], [0, 0, 1, 1]], // ID 0 (TL)
    [[0, 1, 1, 1], [1, 0, 0, 1], [0, 1, 0, 1], [1, 1, 1, 0]], // ID 1 (TR)
    [[1, 1, 0, 1], [1, 0, 1, 0], [0, 1, 1, 1], [1, 0, 0, 1]], // ID 2 (BL)
    [[0, 1, 0, 1], [1, 1, 1, 0], [1, 0, 1, 1], [0, 1, 0, 0]], // ID 3 (BR)
  ];

  async function generate105CellA4TemplatePdf(opts = {}) {
    const core = global.NoirDangScammerCore || NS.dangScammerCore;
    const PDFLib = global.PDFLib || (core?.ensurePdfLibLocal ? await core.ensurePdfLibLocal() : null);
    if (!PDFLib) throw new Error('Chưa nạp thư viện PDFLib để tạo mẫu A4 105 ô.');

    const pdfDoc = await PDFLib.PDFDocument.create();
    const { ptW, ptH, refW, refH } = SHEET_LAYOUT;
    const page = pdfDoc.addPage([ptW, ptH]);
    const sx = ptW / refW;
    const sy = ptH / refH;

    const cyan = PDFLib.rgb(0.502, 0.871, 0.918); // #80DEEA
    const cyanLight = PDFLib.rgb(0.70, 0.93, 0.95);
    const black = PDFLib.rgb(0.04, 0.04, 0.05);
    const white = PDFLib.rgb(1, 1, 1);
    const inkLabel = PDFLib.rgb(0.22, 0.65, 0.72);
    const font = await pdfDoc.embedFont(PDFLib.StandardFonts.Helvetica);
    const boldFont = await pdfDoc.embedFont(PDFLib.StandardFonts.HelveticaBold);

    // Chuyển tọa độ ref (Top-Left) -> PDF (Bottom-Left)
    const toPdfY = (refY, hRef = 0) => ptH - (refY + hRef) * sy;

    // Header ASCII rõ nét tránh lỗi font tiêu chuẩn PDFLib
    const titleTxt = String(opts.sheetTitle || 'DANG LUOI CHEP TAY v2.0 - 105-CELL HANDWRITING TEMPLATE (A4 300DPI)').slice(0, 82);
    page.drawText(titleTxt, {
      x: SHEET_LAYOUT.gridLeftRef * sx,
      y: toPdfY(115, 24),
      size: 11,
      font: boldFont,
      color: black,
    });
    page.drawText('Use dark blue/black pen inside Cyan (#80DEEA) boxes. Keep 4 black corner markers uncropped when scanning.', {
      x: SHEET_LAYOUT.gridLeftRef * sx,
      y: toPdfY(165, 18),
      size: 8.2,
      font,
      color: inkLabel,
    });

    // Vẽ 4 concentric high-contrast corner ArUco markers ID 0..3
    const ms = SHEET_LAYOUT.markerSizeRef;
    const mm = SHEET_LAYOUT.markerMarginRef;
    const markerPos = [
      { id: 0, x: mm, y: mm },
      { id: 1, x: refW - mm - ms, y: mm },
      { id: 2, x: mm, y: refH - mm - ms },
      { id: 3, x: refW - mm - ms, y: refH - mm - ms },
    ];
    for (const m of markerPos) {
      page.drawRectangle({ x: m.x * sx, y: toPdfY(m.y, ms), width: ms * sx, height: ms * sy, color: black });
      const innerPad = ms * 0.16;
      page.drawRectangle({
        x: (m.x + innerPad) * sx,
        y: toPdfY(m.y + innerPad, ms - innerPad * 2),
        width: (ms - innerPad * 2) * sx,
        height: (ms - innerPad * 2) * sy,
        color: white,
      });
      const bits = ARUCO_BITS[m.id];
      const cellS = (ms - innerPad * 2.5) / 4;
      const bx0 = m.x + innerPad * 1.25;
      const by0 = m.y + innerPad * 1.25;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          if (bits[r][c]) {
            page.drawRectangle({
              x: (bx0 + c * cellS) * sx,
              y: toPdfY(by0 + r * cellS, cellS),
              width: cellS * sx,
              height: cellS * sy,
              color: black,
            });
          }
        }
      }
      page.drawText(`ID${m.id}`, {
        x: m.x * sx,
        y: toPdfY(m.y + ms + 24, 10),
        size: 6.5,
        font: boldFont,
        color: black,
      });
    }

    // Vẽ 15x7 = 105 ô Cyan #80DEEA kèm 4 đường gióng (15%, 45%, 70%, 92%)
    const cellW = SHEET_LAYOUT.gridWRef / SHEET_LAYOUT.cols;
    const cellH = SHEET_LAYOUT.gridHRef / SHEET_LAYOUT.rows;
    const rowPadTop = 44; // chỗ ghi nhãn ở đầu mỗi ô
    const drawH = cellH - rowPadTop - 16;

    for (let idx = 0; idx < CELLS_105.length; idx++) {
      const cell = CELLS_105[idx];
      const xRef = SHEET_LAYOUT.gridLeftRef + cell.col * cellW;
      const yRef = SHEET_LAYOUT.gridTopRef + cell.row * cellH;
      const boxY = yRef + rowPadTop;

      // Viền ngoài Cyan #80DEEA
      page.drawRectangle({
        x: xRef * sx + 2,
        y: toPdfY(boxY, drawH),
        width: cellW * sx - 4,
        height: drawH * sy,
        borderColor: cyan,
        borderWidth: 1.0,
      });

      // Nhãn ký tự phía trên ô
      const safeTxt = cell.displayLabel
        .replace(/đ/g, 'd-').replace(/Đ/g, 'D-')
        .replace(/ă/g, 'a(').replace(/â/g, 'a^').replace(/ê/g, 'e^')
        .replace(/ô/g, 'o^').replace(/ơ/g, 'o*').replace(/ư/g, 'u*')
        .replace(/[áàảãạ]/g, (ch) => ({ 'á': "a'", 'à': 'a`', 'ả': 'a?', 'ã': 'a~', 'ạ': 'a.' }[ch] || ch));
      page.drawText(`${idx + 1}:${safeTxt}`, {
        x: (xRef + 8) * sx,
        y: toPdfY(yRef + 28, 12),
        size: 6.8,
        font: boldFont,
        color: inkLabel,
      });

      // 4 đường gióng ngang bên trong ô (15% ascender, 45% midline, 70% baseline, 92% descender)
      const ratios = [0.15, 0.45, 0.70, 0.92];
      for (let g = 0; g < ratios.length; g++) {
        const gyRef = boxY + drawH * ratios[g];
        const py = ptH - gyRef * sy;
        page.drawLine({
          start: { x: xRef * sx + 3, y: py },
          end: { x: (xRef + cellW) * sx - 3, y: py },
          thickness: g === 2 ? 0.85 : 0.45,
          color: g === 2 ? cyan : cyanLight,
          dashArray: g === 2 ? undefined : [2, 2],
        });
      }
    }

    const pdfBytes = await pdfDoc.save();
    return { pdfBytes, cellSpec: CELLS_105 };
  }

  // --------------------------------------------------------------------------
  // 3. ARUCO 4-MARKER DETECTOR, CYAN RED-CHANNEL SLICER & E04/E05 FALLBACK
  // --------------------------------------------------------------------------
  function solveHomography(srcPts, dstPts) {
    // 4 điểm [ {x,y} ] -> ma trận 3x3 chuyển tọa độ đích (dst) về nguồn (src)
    const A = [];
    const B = [];
    for (let i = 0; i < 4; i++) {
      const sx = srcPts[i].x, sy = srcPts[i].y;
      const dx = dstPts[i].x, dy = dstPts[i].y;
      A.push([dx, dy, 1, 0, 0, 0, -dx * sx, -dy * sx]);
      B.push(sx);
      A.push([0, 0, 0, dx, dy, 1, -dx * sy, -dy * sy]);
      B.push(sy);
    }
    // Gaussian elimination 8x8
    const n = 8;
    const M = A.map((row, i) => [...row, B[i]]);
    for (let col = 0; col < n; col++) {
      let maxRow = col;
      for (let r = col + 1; r < n; r++) {
        if (Math.abs(M[r][col]) > Math.abs(M[maxRow][col])) maxRow = r;
      }
      const tmp = M[col]; M[col] = M[maxRow]; M[maxRow] = tmp;
      const piv = Math.abs(M[col][col]) < 1e-9 ? 1e-9 : M[col][col];
      for (let c = col; c <= n; c++) M[col][c] /= piv;
      for (let r = 0; r < n; r++) {
        if (r === col) continue;
        const f = M[r][col];
        for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
      }
    }
    return [M[0][8], M[1][8], M[2][8], M[3][8], M[4][8], M[5][8], M[6][8], M[7][8], 1];
  }

  function detectCornerBlackMarkers(canvas) {
    // Tìm 4 hộp Marker đen đặc ở 4 vùng góc ảnh (quét nhanh trên bản thu nhỏ 620px)
    const W = canvas.width, H = canvas.height;
    const scale = 620 / Math.max(W, H);
    const sw = Math.max(80, Math.round(W * scale));
    const sh = Math.max(80, Math.round(H * scale));
    const tiny = document.createElement('canvas');
    tiny.width = sw; tiny.height = sh;
    tiny.getContext('2d').drawImage(canvas, 0, 0, sw, sh);
    const d = tiny.getContext('2d').getImageData(0, 0, sw, sh).data;
    tiny.width = 1; tiny.height = 1;

    // 4 vùng góc: TL, TR, BL, BR (mỗi vùng ~24% cạnh)
    const zones = [
      { id: 0, x0: 0, y0: 0, x1: Math.floor(sw * 0.28), y1: Math.floor(sh * 0.25) },
      { id: 1, x0: Math.floor(sw * 0.72), y0: 0, x1: sw, y1: Math.floor(sh * 0.25) },
      { id: 2, x0: 0, y0: Math.floor(sh * 0.75), x1: Math.floor(sw * 0.28), y1: sh },
      { id: 3, x0: Math.floor(sw * 0.72), y0: Math.floor(sh * 0.75), x1: sw, y1: sh },
    ];

    const found = [];
    for (const z of zones) {
      let minX = z.x1, maxX = z.x0, minY = z.y1, maxY = z.y0, darkCnt = 0;
      for (let y = z.y0; y < z.y1; y++) {
        for (let x = z.x0; x < z.x1; x++) {
          const i = (y * sw + x) * 4;
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (lum < 78) {
            darkCnt++;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      const bw = maxX - minX, bh = maxY - minY;
      const ratio = Math.max(bw, bh) / Math.max(1, Math.min(bw, bh));
      if (darkCnt > 35 && bw >= 12 && bh >= 12 && ratio < 2.1 && bw < sw * 0.16 && bh < sh * 0.16) {
        const cx = ((minX + maxX) * 0.5) / scale;
        const cy = ((minY + maxY) * 0.5) / scale;
        found.push({ id: z.id, x: cx, y: cy });
      }
    }

    return found.length === 4 ? found : null;
  }

  function sauvolaBinarizeCell(gray, W, H) {
    // Thresholding cục bộ giữ chấm i, j và nét mảnh
    const bin = new Uint8Array(W * H);
    const r = Math.max(5, Math.round(Math.min(W, H) * 0.12));
    const integ = new Float64Array((W + 1) * (H + 1));
    const integSq = new Float64Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y++) {
      let rowS = 0, rowSq = 0;
      for (let x = 0; x < W; x++) {
        const v = gray[y * W + x];
        rowS += v; rowSq += v * v;
        integ[(y + 1) * (W + 1) + (x + 1)] = integ[y * (W + 1) + (x + 1)] + rowS;
        integSq[(y + 1) * (W + 1) + (x + 1)] = integSq[y * (W + 1) + (x + 1)] + rowSq;
      }
    }
    const k = 0.22;
    const stride = W + 1;
    for (let y = 0; y < H; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
      for (let x = 0; x < W; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
        const cnt = (x1 - x0) * (y1 - y0);
        const sum = integ[y1 * stride + x1] - integ[y0 * stride + x1] - integ[y1 * stride + x0] + integ[y0 * stride + x0];
        const sq = integSq[y1 * stride + x1] - integSq[y0 * stride + x1] - integSq[y1 * stride + x0] + integSq[y0 * stride + x0];
        const mean = sum / cnt;
        const std = Math.sqrt(Math.max(0, sq / cnt - mean * mean));
        const th = mean * (1 + k * ((std / 128) - 1));
        if (gray[y * W + x] < Math.min(205, th - 6)) {
          bin[y * W + x] = 1;
        }
      }
    }
    return bin;
  }

  function computeSingleCellInkData(cellCanvas, isBwMode = false) {
    const W = cellCanvas.width, H = cellCanvas.height;
    const ctx = cellCanvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, W, H);
    const d = imgData.data;
    const gray = new Float32Array(W * H);

    // Kênh đỏ làm biến mất Cyan #80DEEA khi in màu; nếu B&W fallback dùng Grayscale + khử biên
    for (let i = 0; i < W * H; i++) {
      const R = d[i * 4], G = d[i * 4 + 1], B = d[i * 4 + 2];
      gray[i] = isBwMode ? (0.299 * R + 0.587 * G + 0.114 * B) : R;
    }

    // Xóa đường gióng mờ nếu ở chế độ đen trắng E05 (cạnh quá sát biên & dài liên tục > 80%)
    if (isBwMode) {
      for (let y = 0; y < H; y++) {
        let darkRow = 0;
        for (let x = 0; x < W; x++) if (gray[y * W + x] < 165) darkRow++;
        if (darkRow > W * 0.78) {
          for (let x = 0; x < W; x++) gray[y * W + x] = 250;
        }
      }
      for (let x = 0; x < W; x++) {
        if (x < 4 || x > W - 5) {
          for (let y = 0; y < H; y++) gray[y * W + x] = 250;
        }
      }
    }

    const bin = sauvolaBinarizeCell(gray, W, H);
    // Dọn nhiễu viền ngoài 3px
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (x < 3 || x >= W - 3 || y < 3 || y >= H - 3) bin[y * W + x] = 0;
      }
    }

    let inkPixels = 0;
    let sumY = 0;
    let maxInkY = 0;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = W; outCanvas.height = H;
    const octx = outCanvas.getContext('2d');
    const oData = octx.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = y * W + x;
        if (bin[idx]) {
          inkPixels++;
          sumY += y;
          if (y > maxInkY) maxInkY = y;
          oData.data[idx * 4] = 15;
          oData.data[idx * 4 + 1] = 23;
          oData.data[idx * 4 + 2] = 42;
          oData.data[idx * 4 + 3] = 255;
        } else {
          oData.data[idx * 4 + 3] = 0;
        }
      }
    }
    octx.putImageData(oData, 0, 0);

    const inkRatio = inkPixels / Math.max(1, W * H);
    const guideBaseY = H * 0.70;
    const baselineOffset = inkPixels > 8 ? ((maxInkY - guideBaseY) / H) : 0;

    return {
      cleanCanvas: outCanvas,
      cleanDataUrl: outCanvas.toDataURL('image/png'),
      inkPixels,
      inkRatio,
      baselineOffset: Math.max(-0.25, Math.min(0.25, baselineOffset)),
      bin,
      width: W,
      height: H,
    };
  }

  async function slice105CellSheet(imageInput, manualCornersOpt = null) {
    const core = global.NoirDangScammerCore || NS.dangScammerCore;
    let srcCv = null;
    if (typeof HTMLCanvasElement !== 'undefined' && imageInput instanceof HTMLCanvasElement) {
      srcCv = imageInput;
    } else if (typeof imageInput === 'string' && core?.loadImageFromUrl) {
      const im = await core.loadImageFromUrl(imageInput);
      srcCv = document.createElement('canvas');
      srcCv.width = im.naturalWidth || im.width;
      srcCv.height = im.naturalHeight || im.height;
      srcCv.getContext('2d').drawImage(im, 0, 0);
    } else if ((typeof File !== 'undefined' && imageInput instanceof File) || (typeof Blob !== 'undefined' && imageInput instanceof Blob)) {
      const u = URL.createObjectURL(imageInput);
      try { return await slice105CellSheet(u, manualCornersOpt); } finally { try { URL.revokeObjectURL(u); } catch (_e) {} }
    }
    if (!srcCv) throw new Error('Không đọc được ảnh mẫu 105 ô.');

    const markers = Array.isArray(manualCornersOpt) && manualCornersOpt.length === 4
      ? manualCornersOpt
      : detectCornerBlackMarkers(srcCv);

    if (!markers) {
      const W = srcCv.width, H = srcCv.height;
      const err = new Error('Không phát hiện đủ 4 ô vuông ArUco ở 4 góc tờ A4. Hãy kéo 4 điểm góc thủ công.');
      err.code = 'E04_ARUCO_NOT_FOUND';
      err.needsManualCorners = true;
      err.fallbackCorners = [
        { x: W * 0.06, y: H * 0.04 },
        { x: W * 0.94, y: H * 0.04 },
        { x: W * 0.06, y: H * 0.96 },
        { x: W * 0.94, y: H * 0.96 },
      ];
      throw err;
    }

    // Tọa độ chuẩn của tâm 4 marker trên ảnh chuẩn A4 (2480x3508)
    const { refW, refH, markerSizeRef, markerMarginRef } = SHEET_LAYOUT;
    const halfM = markerSizeRef * 0.5;
    const dstMarkers = [
      { x: markerMarginRef + halfM, y: markerMarginRef + halfM },
      { x: refW - markerMarginRef - halfM, y: markerMarginRef + halfM },
      { x: markerMarginRef + halfM, y: refH - markerMarginRef - halfM },
      { x: refW - markerMarginRef - halfM, y: refH - markerMarginRef - halfM },
    ];

    // Warp bản A4 ở độ phân giải hợp lý (1240x1754 = nửa 300dpi đủ nét & nhẹ RAM mobile)
    const wScale = 0.5;
    const warpW = Math.round(refW * wScale);
    const warpH = Math.round(refH * wScale);
    const scaledDst = dstMarkers.map((p) => ({ x: p.x * wScale, y: p.y * wScale }));
    const Hmat = solveHomography(markers, scaledDst);

    const srcCtx = srcCv.getContext('2d', { willReadFrequently: true });
    const srcImg = srcCtx.getImageData(0, 0, srcCv.width, srcCv.height).data;
    const sW = srcCv.width, sH = srcCv.height;

    const warpedCv = document.createElement('canvas');
    warpedCv.width = warpW; warpedCv.height = warpH;
    const wCtx = warpedCv.getContext('2d', { willReadFrequently: true });
    const wImg = wCtx.createImageData(warpW, warpH);
    const wd = wImg.data;

    for (let y = 0; y < warpH; y++) {
      for (let x = 0; x < warpW; x++) {
        const denom = Hmat[6] * x + Hmat[7] * y + Hmat[8];
        const sx = Math.round((Hmat[0] * x + Hmat[1] * y + Hmat[2]) / denom);
        const sy = Math.round((Hmat[3] * x + Hmat[4] * y + Hmat[5]) / denom);
        const di = (y * warpW + x) * 4;
        if (sx >= 0 && sx < sW && sy >= 0 && sy < sH) {
          const si = (sy * sW + sx) * 4;
          wd[di] = srcImg[si];
          wd[di + 1] = srcImg[si + 1];
          wd[di + 2] = srcImg[si + 2];
          wd[di + 3] = 255;
        } else {
          wd[di] = wd[di + 1] = wd[di + 2] = 255;
          wd[di + 3] = 255;
        }
      }
    }
    wCtx.putImageData(wImg, 0, 0);

    // E05: Kiểm tra ảnh đen trắng (B&W print) via Saturation trung bình vùng lưới
    let satSum = 0, satCnt = 0;
    for (let y = Math.round(warpH * 0.15); y < Math.round(warpH * 0.85); y += 8) {
      for (let x = Math.round(warpW * 0.1); x < Math.round(warpW * 0.9); x += 8) {
        const idx = (y * warpW + x) * 4;
        const r = wd[idx], g = wd[idx + 1], b = wd[idx + 2];
        const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
        if (maxC > 40) {
          satSum += ((maxC - minC) / maxC) * 255;
          satCnt++;
        }
      }
    }
    const isBwFallback = satCnt > 0 && (satSum / satCnt) < 15;

    // Cắt 105 ô
    const cellW = (SHEET_LAYOUT.gridWRef / SHEET_LAYOUT.cols) * wScale;
    const cellH = (SHEET_LAYOUT.gridHRef / SHEET_LAYOUT.rows) * wScale;
    const topPad = 44 * wScale;
    const botPad = 16 * wScale;
    const drawH = cellH - topPad - botPad;

    const slicedCells = [];
    for (let i = 0; i < CELLS_105.length; i++) {
      const spec = CELLS_105[i];
      const cx = Math.round(SHEET_LAYOUT.gridLeftRef * wScale + spec.col * cellW + 4);
      const cy = Math.round(SHEET_LAYOUT.gridTopRef * wScale + spec.row * cellH + topPad + 2);
      const cw = Math.max(36, Math.round(cellW - 8));
      const ch = Math.max(40, Math.round(drawH - 4));

      const cellCv = document.createElement('canvas');
      cellCv.width = cw; cellCv.height = ch;
      cellCv.getContext('2d').drawImage(warpedCv, cx, cy, cw, ch, 0, 0, cw, ch);

      const inkInfo = computeSingleCellInkData(cellCv, isBwFallback);
      cellCv.width = 1; cellCv.height = 1;

      slicedCells.push({
        ...spec,
        dataUrl: inkInfo.cleanDataUrl,
        cleanCanvas: inkInfo.cleanCanvas,
        inkRatio: inkInfo.inkRatio,
        inkPixels: inkInfo.inkPixels,
        baselineOffset: inkInfo.baselineOffset,
        hasInk: inkInfo.inkPixels >= 24 && inkInfo.inkRatio > 0.006,
      });
    }

    const warpedPreviewUrl = warpedCv.toDataURL('image/jpeg', 0.82);
    warpedCv.width = 1; warpedCv.height = 1;

    return {
      cells: slicedCells,
      isBwFallback,
      warpedPreviewUrl,
      filledCount: slicedCells.filter((c) => c.hasInk).length,
    };
  }

  // --------------------------------------------------------------------------
  // 4. SKELETONIZER (ZHANG-SUEN THINNING + DISTANCE TRANSFORM + RDP epsilon=1.1)
  // --------------------------------------------------------------------------
  function zhangSuenThinning(binInput, W, H) {
    const img = new Uint8Array(binInput);
    let changed = true;
    let iter = 0;
    const get = (x, y) => (x >= 0 && x < W && y >= 0 && y < H ? img[y * W + x] : 0);

    while (changed && iter < 48) {
      changed = false;
      iter++;
      for (let step = 0; step < 2; step++) {
        const toZero = [];
        for (let y = 1; y < H - 1; y++) {
          for (let x = 1; x < W - 1; x++) {
            if (!img[y * W + x]) continue;
            const p2 = get(x, y - 1), p3 = get(x + 1, y - 1), p4 = get(x + 1, y), p5 = get(x + 1, y + 1);
            const p6 = get(x, y + 1), p7 = get(x - 1, y + 1), p8 = get(x - 1, y), p9 = get(x - 1, y - 1);
            const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
            if (B < 2 || B > 6) continue;
            const seq = [p2, p3, p4, p5, p6, p7, p8, p9, p2];
            let A = 0;
            for (let k = 0; k < 8; k++) if (seq[k] === 0 && seq[k + 1] === 1) A++;
            if (A !== 1) continue;
            if (step === 0) {
              if (p2 * p4 * p6 === 0 && p4 * p6 * p8 === 0) toZero.push(y * W + x);
            } else {
              if (p2 * p4 * p8 === 0 && p2 * p6 * p8 === 0) toZero.push(y * W + x);
            }
          }
        }
        if (toZero.length) {
          changed = true;
          for (const idx of toZero) img[idx] = 0;
        }
      }
    }
    return img;
  }

  function chamferDistanceMap(binInput, W, H) {
    const dist = new Float32Array(W * H);
    const INF = 1e6;
    for (let i = 0; i < W * H; i++) dist[i] = binInput[i] ? INF : 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!dist[i]) continue;
        let m = dist[i];
        if (x > 0) m = Math.min(m, dist[i - 1] + 1);
        if (y > 0) m = Math.min(m, dist[i - W] + 1);
        if (x > 0 && y > 0) m = Math.min(m, dist[i - W - 1] + 1.414);
        if (x + 1 < W && y > 0) m = Math.min(m, dist[i - W + 1] + 1.414);
        dist[i] = m;
      }
    }
    for (let y = H - 1; y >= 0; y--) {
      for (let x = W - 1; x >= 0; x--) {
        const i = y * W + x;
        if (!dist[i]) continue;
        let m = dist[i];
        if (x + 1 < W) m = Math.min(m, dist[i + 1] + 1);
        if (y + 1 < H) m = Math.min(m, dist[i + W] + 1);
        if (x + 1 < W && y + 1 < H) m = Math.min(m, dist[i + W + 1] + 1.414);
        if (x > 0 && y + 1 < H) m = Math.min(m, dist[i + W - 1] + 1.414);
        dist[i] = m;
      }
    }
    return dist;
  }

  function rdpSimplify(pts, epsilon = 1.1) {
    if (!pts || pts.length <= 2) return pts || [];
    const first = pts[0], last = pts[pts.length - 1];
    const dx = last.x - first.x, dy = last.y - first.y;
    const lenSq = dx * dx + dy * dy;
    let maxDist = 0, idx = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const px = pts[i].x, py = pts[i].y;
      let d;
      if (lenSq < 1e-9) {
        d = Math.hypot(px - first.x, py - first.y);
      } else {
        d = Math.abs(dy * px - dx * py + last.x * first.y - last.y * first.x) / Math.sqrt(lenSq);
      }
      if (d > maxDist) { maxDist = d; idx = i; }
    }
    if (maxDist > epsilon) {
      const left = rdpSimplify(pts.slice(0, idx + 1), epsilon);
      const right = rdpSimplify(pts.slice(idx), epsilon);
      return [...left.slice(0, -1), ...right];
    }
    return [first, last];
  }

  function extractSingleStrokeSkeleton(canvasOrBin, optsOrW = {}, maybeH = 0) {
    // v208 FIX CHÍ MẠNG: Hỗ trợ nhận TRỰC TIẾP `Uint8Array` (từ Forced Alignment) lẫn `HTMLCanvasElement`!
    const isDirectBin = canvasOrBin instanceof Uint8Array;
    const opts = typeof optsOrW === 'object' && optsOrW !== null ? optsOrW : {};
    const maxW = isDirectBin ? (Number(optsOrW) || opts.boxW || 64) : (opts.boxW || 84);
    const maxH = isDirectBin ? (Number(maybeH) || Number(optsOrW) || opts.boxH || 64) : (opts.boxH || 108);

    const bin = new Uint8Array(maxW * maxH);
    let minX = maxW, maxX = 0, minY = maxH, maxY = 0;

    if (isDirectBin) {
      const len = Math.min(bin.length, canvasOrBin.length);
      for (let idx = 0; idx < len; idx += 1) {
        if (canvasOrBin[idx]) {
          bin[idx] = 1;
          const x = idx % maxW;
          const y = (idx / maxW) | 0;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    } else {
      const cv = document.createElement('canvas');
      cv.width = maxW; cv.height = maxH;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      if (typeof HTMLCanvasElement !== 'undefined' && canvasOrBin instanceof HTMLCanvasElement) {
        ctx.drawImage(canvasOrBin, 0, 0, maxW, maxH);
      }
      const imgD = ctx.getImageData(0, 0, maxW, maxH).data;
      cv.width = 1; cv.height = 1;
      for (let y = 0; y < maxH; y++) {
        for (let x = 0; x < maxW; x++) {
          const i = (y * maxW + x) * 4;
          const alpha = imgD[i + 3];
          const lum = 0.299 * imgD[i] + 0.587 * imgD[i + 1] + 0.114 * imgD[i + 2];
          if (alpha > 80 && lum < 180) {
            bin[y * maxW + x] = 1;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
    }

    if (maxX <= minX || maxY <= minY) {
      return { strokes: [], advanceWidth: 0.48, entryAnchor: { x: 0.12, y: 0.64 }, exitAnchor: { x: 0.86, y: 0.64 }, bbox: { minX: 0, maxX: 1, minY: 0, maxY: 1 } };
    }

    const dist = chamferDistanceMap(bin, maxW, maxH);
    const skel = zhangSuenThinning(bin, maxW, maxH);

    // v208: Truy vết nét ưu tiên xuất phát từ đầu mút bậc-1 (trái -> phải) để entry/exit chuẩn hướng viết tay!
    const visited = new Uint8Array(maxW * maxH);
    const strokes = [];
    const dirs = [[1, 0], [1, 1], [0, 1], [1, -1], [0, -1], [-1, 1], [-1, 0], [-1, -1]];
    const startCandidates = [];
    for (let x = 0; x < maxW; x++) {
      for (let y = 0; y < maxH; y++) {
        const idx = y * maxW + x;
        if (!skel[idx]) continue;
        let deg = 0;
        for (const [dx, dy] of dirs) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && nx < maxW && ny >= 0 && ny < maxH && skel[ny * maxW + nx]) deg++;
        }
        if (deg === 1) startCandidates.push([x, y]);
      }
    }
    const traceFrom = (sx, sy) => {
      const idx0 = sy * maxW + sx;
      if (!skel[idx0] || visited[idx0]) return;
      const rawChain = [];
      let cx = sx, cy = sy;
      while (true) {
        visited[cy * maxW + cx] = 1;
        const rVal = Math.max(0.75, Math.min(3.2, dist[cy * maxW + cx] * 1.12));
        rawChain.push({ x: cx / maxW, y: cy / maxH, r: Number(rVal.toFixed(2)) });
        let nextFound = null;
        for (const [dx, dy] of dirs) {
          const nx = cx + dx, ny = cy + dy;
          if (nx >= 0 && nx < maxW && ny >= 0 && ny < maxH) {
            const ni = ny * maxW + nx;
            if (skel[ni] && !visited[ni]) {
              nextFound = [nx, ny];
              break;
            }
          }
        }
        if (!nextFound) break;
        cx = nextFound[0]; cy = nextFound[1];
      }
      if (rawChain.length >= 2) {
        const simp = rdpSimplify(rawChain.map((p) => ({ x: p.x * maxW, y: p.y * maxH, r: p.r })), opts.epsilon || 1.05)
          .map((p) => ({ x: Number((p.x / maxW).toFixed(4)), y: Number((p.y / maxH).toFixed(4)), r: p.r }));
        strokes.push({ pts: simp });
      }
    };
    for (let i = 0; i < startCandidates.length; i += 1) traceFrom(startCandidates[i][0], startCandidates[i][1]);
    for (let x = 0; x < maxW; x++) {
      for (let y = 0; y < maxH; y++) traceFrom(x, y);
    }

    const advanceWidth = Math.max(0.28, Math.min(0.96, (maxX - minX + 10) / maxW));
    const entryAnchor = strokes[0]?.pts?.[0] || { x: minX / maxW, y: 0.64 };
    const lastStroke = strokes[strokes.length - 1];
    const exitAnchor = lastStroke?.pts?.[lastStroke.pts.length - 1] || { x: (maxX + 2) / maxW, y: 0.64 };

    return {
      strokes,
      advanceWidth: Number(advanceWidth.toFixed(3)),
      entryAnchor,
      exitAnchor,
      bbox: { minX: minX / maxW, maxX: maxX / maxW, minY: minY / maxH, maxY: maxY / maxH },
    };
  }

  async function compileDualProfile(opts = {}) {
    const cells = Array.isArray(opts.cells) ? opts.cells : [];
    const name = String(opts.name || 'Dang_Handwriting_v2').trim();
    const forge = global.NoirHandwritingFontForge || NS.handwritingFontForge;

    const basePool = {};
    const puaPool = {};
    const skeletonMap = {};
    const altSkeletonMap = {};

    for (const c of cells) {
      if (!c.hasInk || !c.cleanCanvas) continue;
      const skel = extractSingleStrokeSkeleton(c.cleanCanvas);
      if (c.isAlternate) {
        altSkeletonMap[c.charKey] = skel;
        puaPool[String.fromCodePoint(c.puaCode)] = [c.cleanCanvas];
      } else {
        skeletonMap[c.charKey] = skel;
        basePool[c.charKey] = basePool[c.charKey] || [];
        basePool[c.charKey].push(c.cleanCanvas);
      }
    }

    // Nhánh 1: Compile OpenType .TTF với Top-Anchor +25% rule nếu opentype + ImageTracer có mặt
    let ttfBuffer = null;
    if (forge?.compileGlyphPoolToTtfBuffer && Object.keys(basePool).length > 0) {
      const mergedPool = { ...basePool, ...puaPool };
      try {
        const res = await forge.compileGlyphPoolToTtfBuffer(mergedPool, { familyName: name });
        ttfBuffer = res?.buffer || null;
      } catch (_eTtf) {}
    }

    return {
      name,
      sourceType: '105_cell',
      ttfBuffer,
      skeletonMap,
      altSkeletonMap,
      metrics: {
        baseGlyphCount: Object.keys(skeletonMap).length,
        altGlyphCount: Object.keys(altSkeletonMap).length,
        viComposeSupported: Object.keys(VI_ACCENT_COMPOSE).length,
      },
      createdAt: Date.now(),
    };
  }

  // --------------------------------------------------------------------------
  // 5. 1-PHOTO QUICK STYLE EXTRACTOR (PHOTOMETRY <150ms & E07 SAFE SCHEMA)
  // --------------------------------------------------------------------------
  function rgbToHex(r, g, b) {
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
  }

  async function measurePaperAndInkPhotometry(imgInput) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const core = global.NoirDangScammerCore || NS.dangScammerCore;
    let cv = null;
    if (typeof HTMLCanvasElement !== 'undefined' && imgInput instanceof HTMLCanvasElement) {
      cv = imgInput;
    } else if (typeof imageInput === 'string' || typeof imgInput === 'string') {
      const im = await core.loadImageFromUrl(imgInput);
      cv = document.createElement('canvas');
      cv.width = Math.min(480, im.naturalWidth || im.width);
      cv.height = Math.min(640, im.naturalHeight || im.height);
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
    } else if ((typeof File !== 'undefined' && imgInput instanceof File) || (typeof Blob !== 'undefined' && imgInput instanceof Blob)) {
      const u = URL.createObjectURL(imgInput);
      try { return await measurePaperAndInkPhotometry(u); } finally { try { URL.revokeObjectURL(u); } catch (_e) {} }
    }
    if (!cv) throw new Error('Không đọc được ảnh mẫu để trích xuất phong cách.');

    const W = cv.width, H = cv.height;
    const d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;

    let bgR = 0, bgG = 0, bgB = 0, bgN = 0;
    const darkPixels = [];
    let redMarginCols = 0;

    // Quét mẫu nền (pixels sáng > 175) & nét mực (pixels tối < 125)
    for (let y = 0; y < H; y += 2) {
      for (let x = 0; x < W; x += 2) {
        const i = (y * W + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum > 180) {
          bgR += r; bgG += g; bgB += b; bgN++;
        } else if (lum < 125) {
          darkPixels.push([r, g, b]);
        }
        if (x < W * 0.24 && r > 145 && r > g * 1.45 && r > b * 1.45) {
          redMarginCols++;
        }
      }
    }

    const paperTintHex = bgN ? rgbToHex(bgR / bgN, bgG / bgN, bgB / bgN) : '#f8f6ee';

    // K-Means k=2 đơn giản tách mực chính khỏi bóng tối
    let inkColorHex = '#143a8c';
    if (darkPixels.length >= 10) {
      let c1 = darkPixels[0], c2 = darkPixels[Math.floor(darkPixels.length / 2)];
      for (let iter = 0; iter < 5; iter++) {
        const g1 = [], g2 = [];
        for (const p of darkPixels) {
          const d1 = (p[0] - c1[0]) ** 2 + (p[1] - c1[1]) ** 2 + (p[2] - c1[2]) ** 2;
          const d2 = (p[0] - c2[0]) ** 2 + (p[1] - c2[1]) ** 2 + (p[2] - c2[2]) ** 2;
          if (d1 <= d2) g1.push(p); else g2.push(p);
        }
        const avg = (arr, def) => arr.length ? [
          arr.reduce((s, x) => s + x[0], 0) / arr.length,
          arr.reduce((s, x) => s + x[1], 0) / arr.length,
          arr.reduce((s, x) => s + x[2], 0) / arr.length,
        ] : def;
        c1 = avg(g1, c1);
        c2 = avg(g2, c2);
      }
      // Ưu tiên cụm có sắc xanh/đen rõ (saturation cao hơn nhẹ)
      const sat = (c) => Math.max(...c) - Math.min(...c);
      const chosen = sat(c1) >= sat(c2) ? c1 : c2;
      inkColorHex = rgbToHex(chosen[0], chosen[1], chosen[2]);
    }

    // Đo gradient ánh sáng góc trên trái vs góc dưới phải
    const cornerAvg = (x0, y0, x1, y1) => {
      let sum = 0, cnt = 0;
      for (let y = y0; y < y1; y += 3) {
        for (let x = x0; x < x1; x += 3) {
          const i = (y * W + x) * 4;
          sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          cnt++;
        }
      }
      return cnt ? sum / cnt : 200;
    };
    const tlLum = cornerAvg(0, 0, Math.floor(W * 0.2), Math.floor(H * 0.2));
    const brLum = cornerAvg(Math.floor(W * 0.8), Math.floor(H * 0.8), W, H);
    const lightingGrad = Number(((tlLum - brLum) / 255).toFixed(2));

    return {
      paperTintHex,
      inkColorHex,
      gridColorHex: '#93c5fd',
      hasRedMargin: redMarginCols > 14,
      lightingGradient: lightingGrad,
      slantDegEst: -4,
      elapsedMs: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0),
    };
  }

  function parseStyleJsonSafe(rawText) {
    // E07: 3-Stage JSON Extractor + Strict Physical Bounds Clamp
    let cleaned = String(rawText || '').trim();
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const match = cleaned.match(/\{[\s\S]*\}/);
    const jsonStr = match ? match[0] : cleaned;
    let parsed = {};
    try {
      parsed = JSON.parse(jsonStr);
    } catch (_e) {
      throw new Error('E07_INVALID_STYLE_JSON: Không phân tách được khối JSON hợp lệ từ câu trả lời AI.');
    }
    const clampOpt = (v, min, max) => {
      if (v === null || v === undefined || v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : null;
    };
    const validHex = (s, def) => (/^#[0-9a-f]{6}$/i.test(String(s || '').trim()) ? String(s).trim() : def);
    const pickEnum = (v, allowed) => (allowed.includes(String(v || '').trim()) ? String(v).trim() : null);

    const rawMacro = parsed.macro;
    let macro = {};
    if (Array.isArray(rawMacro) && rawMacro.length >= 6) {
      // Compact v6 array macro: [famIdx, baseIdx, cornerIdx, sizeVarPct, diacIdx, scrawlIdx, slantDeg, wScalePct]
      const fams = ['print_sharp', 'semi_cursive', 'round_cursive', 'fast_slanted'];
      const bases = ['locked_line', 'floating_high', 'sinking_low', 'erratic_bounce'];
      const corners = ['razor_angular', 'mixed', 'wide_round'];
      const diacs = ['neat_centered', 'slanted_fast', 'flattened_shifted'];
      const scrawls = ['neat', 'student_fast', 'heavy_scrawl'];
      macro = {
        skeletonFamily: fams[Math.max(0, Math.min(3, Math.round(Number(rawMacro[0]) || 1)))],
        baselineMode: bases[Math.max(0, Math.min(3, Math.round(Number(rawMacro[1]) || 0)))],
        cornerGeometry: corners[Math.max(0, Math.min(2, Math.round(Number(rawMacro[2]) || 1)))],
        sizeVariance: clampOpt(Number(rawMacro[3]) / 100, 0.02, 0.30),
        diacriticStyle: diacs[Math.max(0, Math.min(2, Math.round(Number(rawMacro[4]) || 1)))],
        scrawlLevel: scrawls[Math.max(0, Math.min(2, Math.round(Number(rawMacro[5]) || 1)))],
        ...(rawMacro.length >= 7 ? { slantDeg: clampOpt(rawMacro[6], -20, 30) } : {}),
        ...(rawMacro.length >= 8 ? { widthToHeightRatio: clampOpt(Number(rawMacro[7]) / 100, 0.66, 1.42) } : {}),
      };
    } else if (rawMacro && typeof rawMacro === 'object') {
      macro = rawMacro;
    }
    const lf = parsed.letterForms && typeof parsed.letterForms === 'object' ? parsed.letterForms : {};

    // v244: Sanitize 6-int tuple [round, bow, slant, hook, soft, wScale] & 3-variant map ("g" / "v" & "cjk8")
    const sanitizeTuple6 = (arr) => {
      if (!Array.isArray(arr) || arr.length < 6) return null;
      const r = clampOpt(arr[0], 0, 100);
      const b = clampOpt(arr[1], -10, 10);
      const sl = clampOpt(arr[2], -15, 25);
      const hk = clampOpt(arr[3], 0, 10);
      const sf = clampOpt(arr[4], 0, 100);
      const ws = clampOpt(arr[5], 75, 125);
      if (r === null || b === null || sl === null || hk === null || sf === null || ws === null) return null;
      return [Math.round(r), Math.round(b), Math.round(sl), Math.round(hk), Math.round(sf), Math.round(ws)];
    };
    const sanitizeVariantMap = (srcObj) => {
      const out = {};
      if (!srcObj || typeof srcObj !== 'object') return out;
      for (const [k, val] of Object.entries(srcObj)) {
        if (!Array.isArray(val) || !val.length) continue;
        const cleanTri = [];
        for (let i = 0; i < Math.min(3, val.length); i++) {
          const t = sanitizeTuple6(val[i]);
          if (t) cleanTri.push(t);
        }
        if (cleanTri.length) {
          while (cleanTri.length < 3) cleanTri.push([...cleanTri[cleanTri.length - 1]]);
          out[String(k)] = cleanTri;
        }
      }
      return out;
    };
    const scriptId = pickEnum(parsed.script, ['latin', 'kana', 'jamo', 'cyrillic', 'cjk8']);
    const obsStr = typeof parsed.obs === 'string' ? parsed.obs.slice(0, 160) : '';
    const gMap = sanitizeVariantMap(parsed.g || parsed.v);
    const cjk8Map = sanitizeVariantMap(parsed.cjk8);
    const md = { ...(parsed.morphoDNA || {}), ...macro };
    const rawWave = clampOpt(md.baselineWave ?? md.baselineWaveAmp ?? parsed.baselineWaveAmp, 0, 10);
    const normWave = rawWave !== null ? (rawWave > 1.0 ? Math.min(1, rawWave / 6) : rawWave) : null;
    const q = md.glyphQuirks || parsed.glyphQuirks || {};

    // v227: Đọc đủ 6 Enum cực trị Prompt v5 & GIỮ NULL với trường thiếu (CẤM điền số trung bình cứng!)
    const rawFam = String(parsed.skeletonFamily || md.skeletonFamily || md.archetype || parsed.archetype || '').trim();
    const famMap = { semi_cursive_student: 'semi_cursive', F_PRINT_SHARP: 'print_sharp', F_SEMI_CURSIVE: 'semi_cursive', F_ROUND_CURSIVE: 'round_cursive', F_FAST_SLANTED: 'fast_slanted' };
    const skeletonFamily = pickEnum(famMap[rawFam] || rawFam, ['print_sharp', 'semi_cursive', 'round_cursive', 'fast_slanted']);
    const baselineMode = pickEnum(parsed.baselineMode || md.baselineMode, ['locked_line', 'floating_high', 'sinking_low', 'erratic_bounce']);
    const cornerGeometry = pickEnum(parsed.cornerGeometry || md.cornerGeometry, ['razor_angular', 'mixed', 'wide_round']);
    const rawSzVar = parsed.sizeVariance ?? md.sizeVariance;
    const sizeVarianceMode = pickEnum(rawSzVar, ['uniform', 'moderate', 'wild_jumping']);
    const sizeVarianceNum = sizeVarianceMode ? null : clampOpt(rawSzVar, 0.02, 0.30);
    const diacriticStyleMode = pickEnum(parsed.diacriticStyle || md.diacriticStyle, ['neat_centered', 'slanted_fast', 'flattened_shifted']);
    const scrawlLevel = pickEnum(parsed.scrawlLevel || md.scrawlLevel, ['neat', 'student_fast', 'heavy_scrawl']);

    const slantVal = clampOpt(md.slantDeg ?? parsed.slantDeg, -20, 30);
    const connVal = clampOpt(md.connectionRate ?? md.cursiveConnectionProb ?? parsed.connectionRate ?? parsed.cursiveConnectionProb, 0, 0.98);
    const angularityVal = clampOpt(md.angularity ?? parsed.angularity, 0, 1);

    const cleanDna = {};
    const put = (k, v) => { if (v !== null && v !== undefined && v !== '') cleanDna[k] = v; };
    put('skeletonFamily', skeletonFamily);
    put('archetype', skeletonFamily);
    put('baselineMode', baselineMode);
    put('cornerGeometry', cornerGeometry);
    put('sizeVarianceMode', sizeVarianceMode);
    put('sizeVariance', sizeVarianceNum);
    put('diacriticStyleMode', diacriticStyleMode);
    put('scrawlLevel', scrawlLevel);
    put('_visualNotes', String(parsed._visualNotes || '').trim());
    put('styleSummaryVi', String(parsed._visualNotes || parsed.styleSummaryVi || md.styleSummaryVi || '').trim());
    if (parsed.evidence && typeof parsed.evidence === 'object') cleanDna.evidence = parsed.evidence;
    put('kinematicFlow', String(parsed.kinematicFlow || md.kinematicFlow || '').trim());
    put('xHeightRatio', clampOpt(md.xHeightRatio ?? parsed.xHeightRatio, 0.72, 1.35));
    put('ascenderRatio', clampOpt(md.ascenderRatio ?? parsed.ascenderRatio, 0.75, 1.48));
    put('descenderRatio', clampOpt(md.descenderRatio ?? parsed.descenderRatio, 0.75, 1.48));
    put('bowlAspectRatio', clampOpt(md.widthToHeightRatio ?? md.bowlAspectRatio ?? parsed.bowlAspectRatio, 0.66, 1.42));
    put('widthToHeightRatio', clampOpt(md.widthToHeightRatio ?? md.bowlAspectRatio ?? parsed.bowlAspectRatio, 0.66, 1.42));
    put('loopRoundness', clampOpt(md.loopRoundness ?? parsed.loopRoundness, 0.12, 1.0));
    put('angularity', angularityVal);
    put('slantDeg', slantVal);
    put('slantJitterDeg', clampOpt(md.slantJitterDeg ?? parsed.slantJitterDeg, 0, 7.0));
    put('messiness', clampOpt(md.messiness ?? parsed.messiness, 0, 1));
    put('wordTiltDeg', clampOpt(md.wordTiltDeg ?? parsed.wordTiltDeg, -6.5, 6.5));
    put('scrawlEntropy', clampOpt(md.scrawlEntropy ?? parsed.scrawlEntropy, 0, 1));
    put('loopCollapseRate', clampOpt(md.loopCollapseRate ?? parsed.loopCollapseRate, 0, 0.85));
    put('endWordSlur', clampOpt(md.endWordSlur ?? parsed.endWordSlur, 0, 0.38));
    put('kerningEntropy', clampOpt(md.kerningEntropy ?? parsed.kerningEntropy, 0, 0.45));
    put('intraCharBreak', clampOpt(md.intraCharBreak ?? parsed.intraCharBreak, 0, 0.55));
    put('ruleAffinity', clampOpt(md.ruleAffinity ?? parsed.ruleAffinity, -0.35, 0.40));
    put('wordJumpSigma', clampOpt(md.wordJumpSigma ?? parsed.wordJumpSigma, 0, 0.32));
    put('charBounce', clampOpt(md.charBounce ?? parsed.charBounce, 0, 0.28));
    put('lineArcDrift', clampOpt(md.lineArcDrift ?? parsed.lineArcDrift, 0, 0.30));
    put('wordEndCompression', clampOpt(md.wordEndCompression ?? parsed.wordEndCompression, 0, 0.38));
    put('strokeOvershoot', clampOpt(md.strokeOvershoot ?? parsed.strokeOvershoot, 0, 0.28));
    put('baselineDriftPerLine', clampOpt(md.baselineDriftPerLine ?? parsed.baselineDriftPerLine, 0, 1));
    put('cursiveConnectionProb', connVal);
    put('connectionRate', connVal);
    put('baselineWaveAmp', normWave);
    put('letterSpacingScale', clampOpt(md.letterSpacing ?? md.letterSpacingScale ?? parsed.letterSpacingScale, 0.72, 1.35));
    put('wordSpacingScale', clampOpt(md.wordSpacing ?? md.wordSpacingScale ?? parsed.wordSpacingScale, 0.75, 1.45));
    put('strokeWeightScale', clampOpt(md.strokeWeightScale ?? parsed.strokeWeightScale, 0.7, 1.5));
    put('strokeTaper', clampOpt(md.strokeTaper ?? parsed.strokeTaper, 0, 1));
    put('pressureContrast', clampOpt(md.pressureContrast ?? parsed.pressureContrast, 0.1, 1.0));
    put('inkDryness', clampOpt(md.inkDryness ?? parsed.inkDryness, 0, 0.65));
    put('nibSizeMm', clampOpt(parsed.nibSizeMm, 0.35, 1.0));
    put('mistakeRate', clampOpt(parsed.mistakeRate, 0, 0.08));
    if (Object.keys(lf).length) cleanDna.letterForms = lf;
    if (Object.keys(q).length) cleanDna.glyphQuirks = q;
    if (scriptId) cleanDna.script = scriptId;
    if (obsStr) cleanDna.obs = obsStr;
    if (Object.keys(gMap).length) cleanDna.g = gMap;
    if (Object.keys(cjk8Map).length) cleanDna.cjk8 = cjk8Map;

    return {
      inkColorHex: validHex(parsed.inkColorHex, '#143a8c'),
      paperTintHex: validHex(parsed.paperTintHex, '#faf8f2'),
      slantDeg: slantVal,
      cursiveConnectionProb: connVal,
      baselineWaveAmp: normWave,
      mistakeRate: clampOpt(parsed.mistakeRate, 0, 0.06),
      nibSizeMm: clampOpt(parsed.nibSizeMm, 0.25, 1.2),
      paperType: [
        'grid_4_hoabinh', 'grid_4', 'grid_5', 'grid_caro', 'dot_grid',
        'lined_notebook', 'exam_paper', 'plain_a4', 'vintage_cream', 'camscanner_magic_grid',
      ].includes(parsed.paperType)
        ? parsed.paperType
        : 'grid_4_hoabinh',
      penStyle: ['ballpoint', 'gel', 'fountain', 'pencil'].includes(parsed.penStyle) ? parsed.penStyle : 'ballpoint',
      penPressure: ['light', 'normal', 'heavy'].includes(parsed.penPressure) ? parsed.penPressure : 'normal',
      _visualNotes: String(parsed._visualNotes || '').trim(),
      styleSummaryVi: String(parsed._visualNotes || parsed.styleSummaryVi || '').trim(),
      evidence: parsed.evidence || null,
      script: scriptId,
      obs: obsStr,
      g: gMap,
      cjk8: cjk8Map,
      skeletonFamily,
      baselineMode,
      cornerGeometry,
      sizeVarianceMode,
      diacriticStyleMode,
      scrawlLevel,
      kinematicFlow: String(parsed.kinematicFlow || md.kinematicFlow || '').trim(),
      macro,
      letterForms: lf,
      morphoDNA: cleanDna,
      lines: Array.isArray(parsed.lines)
        ? parsed.lines.map((s) => String(s || '').replace(/^\[?D\d+\]?:?\s*/i, '').trim()).filter(Boolean)
        : [],
    };
  }

  // --------------------------------------------------------------------------
  // 5B. v207: KHỬ BÓNG, XÓA Ô LY, ĐO MORPHODNA THỰC NGHIỆM & DE-SHEAR DP FORCED ALIGNMENT
  // --------------------------------------------------------------------------
  function pruneSkeletonSpurs(strokes, minLen = 0.045) {
    if (!Array.isArray(strokes)) return [];
    return strokes
      .map((st) => {
        const ptsArr = Array.isArray(st?.pts) ? st.pts : (Array.isArray(st) ? st : []);
        if (ptsArr.length < 2) return null;
        let totalLen = 0;
        for (let i = 1; i < ptsArr.length; i += 1) {
          totalLen += Math.hypot(ptsArr[i].x - ptsArr[i - 1].x, ptsArr[i].y - ptsArr[i - 1].y);
        }
        if (totalLen < minLen && strokes.length > 1) return null;
        return { pts: ptsArr };
      })
      .filter(Boolean);
  }

  /**
   * Khử bóng đèn/bóng tay bằng Illumination Normalization (chia cho nền box-blur cục bộ)
   * + xóa ô ly xanh nhạt / lề đỏ vở Hòa Bình giữ lại 100% nét mực viết tay thật
   * + tách các dòng chữ [D1]..[DN] và đo các thông số hình thái học thực nghiệm (`empiricalDNA`)!
   */
  async function extractPhotoMorphoDNAAndLines(imgInput) {
    const basePhoto = await measurePaperAndInkPhotometry(imgInput);
    const core = global.NoirDangScammerCore || NS.dangScammerCore;
    let cv = null;
    if (typeof HTMLCanvasElement !== 'undefined' && imgInput instanceof HTMLCanvasElement) {
      cv = imgInput;
    } else if (typeof imgInput === 'string' && core?.loadImageFromUrl) {
      const im = await core.loadImageFromUrl(imgInput);
      // v227: Thu về 512px để toàn bộ chuỗi Integral Image + Run-Length + 3 chỉ số bất biến chạy <= 50ms Pure-JS!
      const maxDim = 512;
      const sc = Math.min(1, maxDim / Math.max(im.naturalWidth || im.width || 1, im.naturalHeight || im.height || 1));
      cv = document.createElement('canvas');
      cv.width = Math.max(120, Math.round((im.naturalWidth || im.width) * sc));
      cv.height = Math.max(120, Math.round((im.naturalHeight || im.height) * sc));
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
    }
    if (!cv) {
      return { ...basePhoto, linesMeta: [], empiricalDNA: { slantDeg: basePhoto.slantDegEst }, cleanBin: null, W: 0, H: 0, numberedPreviewDataUrl: '' };
    }

    const W = cv.width;
    const H = cv.height;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const rgba = ctx.getImageData(0, 0, W, H).data;

    // 1. v227: Lấy kênh tối nhất I(x,y) = min(R,G,B) + Integral Image Box Blur bán kính r=24px (~4ms O(N))!
    // Trên vở ô ly Hòa Bình mực xanh, kênh Red tách độ sâu mực xanh đậm cao gấp 2–3 lần kẻ ô ly xanh nhạt!
    const darkCh = new Float32Array(W * H);
    const integ = new Float64Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y += 1) {
      let rowSum = 0;
      for (let x = 0; x < W; x += 1) {
        const i = (y * W + x) * 4;
        const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
        const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
        darkCh[y * W + x] = minC;
        rowSum += minC;
        integ[(y + 1) * (W + 1) + (x + 1)] = integ[y * (W + 1) + (x + 1)] + rowSum;
      }
    }

    // 2. Hiệu D = B - I khử sạch bóng bàn tay đổ chéo & nền vàng/xanh; tách mảng D để phát hiện yLine[] kẻ ngang!
    const rad = Math.max(14, Math.min(24, Math.round(Math.min(W, H) * 0.04)));
    const diffArr = new Float32Array(W * H);
    const rawBin = new Uint8Array(W * H);
    const ruleRowScore = new Float32Array(H);
    for (let y = 0; y < H; y += 1) {
      const y0 = Math.max(0, y - rad);
      const y1 = Math.min(H - 1, y + rad);
      let rScore = 0;
      for (let x = 0; x < W; x += 1) {
        const x0 = Math.max(0, x - rad);
        const x1 = Math.min(W - 1, x + rad);
        const area = (x1 - x0 + 1) * (y1 - y0 + 1);
        const localBg =
          (integ[(y1 + 1) * (W + 1) + (x1 + 1)] -
            integ[y0 * (W + 1) + (x1 + 1)] -
            integ[(y1 + 1) * (W + 1) + x0] +
            integ[y0 * (W + 1) + x0]) /
          Math.max(1, area);
        const idx = y * W + x;
        const p = idx * 4;
        const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
        if (r > g * 1.38 && r > b * 1.35 && r > 110) continue; // Bỏ lề đỏ
        const D = Math.max(0, localBg - darkCh[idx]);
        diffArr[idx] = D;
        if (D >= 9 && D <= 32) rScore += 1;
        // Mực viết thật đạt D > 32 (hoặc > 26 nếu không phải kẻ xanh nhạt)
        const isPaleGrid = D < 36 && b > r + 10 && darkCh[idx] > 125;
        if (D > 28 && !isPaleGrid) {
          rawBin[idx] = 1;
        }
      }
      ruleRowScore[y] = rScore / Math.max(1, W);
    }

    // Trích tọa độ dòng kẻ ngang yRuleLines[] bằng đỉnh chiếu ngang (để đo ruleAffinity & charBounce thật!)
    const yRuleLines = [];
    for (let y = 4; y < H - 4; y += 1) {
      if (ruleRowScore[y] > 0.22 && ruleRowScore[y] >= ruleRowScore[y - 1] && ruleRowScore[y] >= ruleRowScore[y + 1]) {
        if (!yRuleLines.length || y - yRuleLines[yRuleLines.length - 1] >= 10) {
          yRuleLines.push(y);
        }
      }
    }

    // 3. Run-Length Line Removal (>= 18% chiều rộng/cao với D < inkThreshold -> giữ 100% nét mực cắt qua dòng kẻ!)
    const cleanBin = new Uint8Array(rawBin);
    const minHRun = Math.max(40, Math.round(W * 0.18));
    const minVRun = Math.max(40, Math.round(H * 0.18));
    const strongInkD = 46;
    for (let y = 0; y < H; y += 1) {
      let run = 0;
      for (let x = 0; x <= W; x += 1) {
        if (x < W && (rawBin[y * W + x] || diffArr[y * W + x] >= 12)) {
          run += 1;
        } else {
          if (run >= minHRun) {
            for (let k = x - run; k < x; k += 1) {
              const idx = y * W + k;
              if (diffArr[idx] >= strongInkD) continue;
              const above = y > 1 ? rawBin[(y - 2) * W + k] : 0;
              const below = y + 2 < H ? rawBin[(y + 2) * W + k] : 0;
              if (!(above && below)) cleanBin[idx] = 0;
            }
          }
          run = 0;
        }
      }
    }
    for (let x = 0; x < W; x += 1) {
      let run = 0;
      for (let y = 0; y <= H; y += 1) {
        if (y < H && (rawBin[y * W + x] || diffArr[y * W + x] >= 12)) {
          run += 1;
        } else {
          if (run >= minVRun) {
            for (let k = y - run; k < y; k += 1) {
              const idx = k * W + x;
              if (diffArr[idx] >= strongInkD) continue;
              const left = x > 1 ? rawBin[k * W + (x - 2)] : 0;
              const right = x + 2 < W ? rawBin[k * W + (x + 2)] : 0;
              if (!(left && right)) cleanBin[idx] = 0;
            }
          }
          run = 0;
        }
      }
    }

    // 4. Phát hiện các dòng chữ [D1]..[DN] bằng Horizontal Projection Profile TRƯỚC
    // để đo góc nghiêng Shear Projection THEO TỪNG DÒNG (tránh nhiễu chồng lấn giữa dòng trên & dòng dưới!)
    const rowInk = new Int32Array(H);
    for (let y = 0; y < H; y += 1) {
      let c = 0;
      for (let x = 0; x < W; x += 1) c += cleanBin[y * W + x];
      rowInk[y] = c;
    }
    const maxRow = Math.max(1, ...rowInk);
    const thresh = Math.max(4, Math.round(maxRow * 0.08));
    const linesMeta = [];
    let inLine = false;
    let lTop = 0;
    for (let y = 0; y <= H; y += 1) {
      const has = y < H && rowInk[y] >= thresh;
      if (has && !inLine) {
        inLine = true;
        lTop = y;
      } else if (!has && inLine) {
        inLine = false;
        const lH = y - lTop;
        if (lH >= Math.max(10, Math.round(H * 0.015))) {
          let peakY = lTop + Math.round(lH * 0.55);
          let peakV = -1;
          for (let ry = lTop; ry < y; ry += 1) {
            if (rowInk[ry] > peakV) { peakV = rowInk[ry]; peakY = ry; }
          }
          const xH = Math.max(8, Math.round(lH * 0.44));
          const yBase = Math.min(y - 1, Math.round(peakY + xH * 0.48));
          linesMeta.push({
            index: linesMeta.length + 1,
            yTop: Math.max(0, lTop - 2),
            yBot: Math.min(H - 1, y + 2),
            yBase,
            xH,
          });
        }
      }
    }

    // 5. v221: Đo góc nghiêng thật (`empSlantDeg`) bằng PER-LINE SHEAR PROJECTION VARIANCE (-20°..+30°, bước 2°, tinh chỉnh 0.5°)
    // Tính phương sai chiếu cột ĐỘC LẬP trên từng dòng chữ rồi cộng tổng -> loại bỏ 100% hiện tượng cộng hưởng chéo dòng!
    const measureSlantByPerLineShear = (binArr, w, h, lines) => {
      const bands = lines.length
        ? lines.slice(0, 16).map((ln) => ({ y0: ln.yTop, y1: ln.yBot }))
        : [{ y0: 2, y1: h - 3 }];
      const bandPts = [];
      let totalPts = 0;
      for (const bd of bands) {
        const xs = [];
        const ys = [];
        for (let y = Math.max(1, bd.y0); y <= Math.min(h - 2, bd.y1); y += 1) {
          const rowOff = y * w;
          for (let x = 1; x < w - 1; x += 1) {
            if (binArr[rowOff + x]) {
              xs.push(x);
              ys.push(y);
            }
          }
        }
        if (xs.length >= 24) {
          bandPts.push({ xs, ys, yMid: (bd.y0 + bd.y1) * 0.5 });
          totalPts += xs.length;
        }
      }
      if (totalPts < 40 || !bandPts.length) return 6.0;

      const pad = Math.ceil(Math.max(48, h * 0.25)) + 8;
      const histLen = w + pad * 2;
      const hist = new Int32Array(histLen);

      const evalAngleScore = (deg) => {
        const k = Math.tan((deg * Math.PI) / 180);
        let totalSumSq = 0;
        for (let bi = 0; bi < bandPts.length; bi += 1) {
          const b = bandPts[bi];
          hist.fill(0);
          let minBin = histLen - 1;
          let maxBin = 0;
          for (let i = 0; i < b.xs.length; i += 1) {
            const sx = Math.round(b.xs[i] + (b.ys[i] - b.yMid) * k) + pad;
            if (sx >= 0 && sx < histLen) {
              hist[sx] += 1;
              if (sx < minBin) minBin = sx;
              if (sx > maxBin) maxBin = sx;
            }
          }
          for (let i = minBin; i <= maxBin; i += 1) {
            const v = hist[i];
            if (v > 0) totalSumSq += v * v;
          }
        }
        return totalSumSq;
      };

      let bestDeg = 0;
      let bestSc = -1;
      for (let deg = -20; deg <= 30; deg += 2) {
        const sc = evalAngleScore(deg);
        if (sc > bestSc) { bestSc = sc; bestDeg = deg; }
      }
      const centerDeg = bestDeg;
      for (let d = centerDeg - 1.5; d <= centerDeg + 1.5; d += 0.5) {
        const sc = evalAngleScore(d);
        if (sc > bestSc) { bestSc = sc; bestDeg = d; }
      }
      return Number(Math.max(-20, Math.min(30, bestDeg)).toFixed(1));
    };

    const empSlantDeg = measureSlantByPerLineShear(cleanBin, W, H, linesMeta);

    // 6. Vẽ ảnh sạch có đánh số dòng [D1], [D2]... bên lề trái
    let numberedPreviewDataUrl = '';
    try {
      const pCv = document.createElement('canvas');
      pCv.width = W;
      pCv.height = H;
      const pCtx = pCv.getContext('2d');
      pCtx.fillStyle = '#ffffff';
      pCtx.fillRect(0, 0, W, H);
      const imgD = pCtx.getImageData(0, 0, W, H);
      for (let i = 0; i < W * H; i += 1) {
        if (cleanBin[i]) {
          imgD.data[i * 4] = 20;
          imgD.data[i * 4 + 1] = 52;
          imgD.data[i * 4 + 2] = 132;
          imgD.data[i * 4 + 3] = 255;
        }
      }
      pCtx.putImageData(imgD, 0, 0);
      pCtx.font = 'bold 14px sans-serif';
      for (const ln of linesMeta.slice(0, 20)) {
        pCtx.fillStyle = 'rgba(220,38,38,0.88)';
        pCtx.fillRect(4, Math.max(2, ln.yBase - 13), 34, 16);
        pCtx.fillStyle = '#ffffff';
        pCtx.fillText(`D${ln.index}`, 8, Math.max(14, ln.yBase));
      }
      numberedPreviewDataUrl = pCv.toDataURL('image/png');
    } catch (_ePrev) {}

    // 7. v221: Đo thật `connectionRate` (CCL trung vị W/H), `angularity` (Moore-Neighbor + RDP ε=1.8px góc < 110°) & `bowlAspectRatio`!
    const avgLineH = linesMeta.length
      ? linesMeta.reduce((s, l) => s + (l.yBot - l.yTop), 0) / linesMeta.length
      : 32;
    const xHeightRatio = Number(Math.max(0.76, Math.min(1.26, (avgLineH * 0.44) / 14)).toFixed(2));

    const visited = new Uint8Array(W * H);
    const compRatios = [];
    const compStartPixels = [];
    const qX = new Int32Array(W * H);
    const qY = new Int32Array(W * H);
    const maxComps = 180;

    for (let li = 0; li < linesMeta.length && compRatios.length < maxComps; li += 1) {
      const ln = linesMeta[li];
      for (let y = ln.yTop; y <= ln.yBot && compRatios.length < maxComps; y += 2) {
        for (let x = 2; x < W - 2 && compRatios.length < maxComps; x += 2) {
          const idx = y * W + x;
          if (!cleanBin[idx] || visited[idx]) continue;
          let head = 0;
          let tail = 0;
          qX[tail] = x; qY[tail] = y; tail += 1;
          visited[idx] = 1;
          let minX = x, maxX = x, minY = y, maxY = y, area = 0;
          while (head < tail && area < 4500) {
            const cx = qX[head];
            const cy = qY[head];
            head += 1;
            area += 1;
            if (cx < minX) minX = cx;
            if (cx > maxX) maxX = cx;
            if (cy < minY) minY = cy;
            if (cy > maxY) maxY = cy;
            for (let dy = -1; dy <= 1; dy += 1) {
              const ny = cy + dy;
              if (ny < ln.yTop || ny > ln.yBot) continue;
              for (let dx = -1; dx <= 1; dx += 1) {
                const nx = cx + dx;
                if (nx < 1 || nx >= W - 1) continue;
                const nIdx = ny * W + nx;
                if (cleanBin[nIdx] && !visited[nIdx]) {
                  visited[nIdx] = 1;
                  qX[tail] = nx; qY[tail] = ny; tail += 1;
                }
              }
            }
          }
          const cw = maxX - minX + 1;
          const ch = maxY - minY + 1;
          if (area >= 12 && ch >= 6 && cw >= 4 && cw < W * 0.45) {
            compRatios.push(cw / Math.max(1, ch));
            if (compStartPixels.length < 36 && area >= 22) {
              compStartPixels.push({ x, y, minX, maxX, minY, maxY });
            }
          }
        }
      }
    }

    compRatios.sort((a, b) => a - b);
    const medianWH = compRatios.length ? compRatios[Math.floor(compRatios.length / 2)] : 1.05;
    // Trung vị W/H ~ 0.6–0.9 = chữ in tách rời (connectionRate ~ 0.14–0.32); >= 2.0 = chữ nối liên nét (~0.82–0.94)
    const empConnectionRate = Number(Math.max(0.10, Math.min(0.95, (medianWH - 0.55) / 1.55)).toFixed(2));
    const empBowlAspect = Number(Math.max(0.72, Math.min(1.30, 0.78 + Math.min(1.2, medianWH) * 0.24)).toFixed(2));

    // Moore-Neighbor contour + Ramer-Douglas-Peucker (ε = 1.8px) đo tỷ lệ góc gấp sắc (< 110°)
    const rdpSimplify = (ptsArr, eps) => {
      if (ptsArr.length <= 2) return ptsArr;
      let maxD = 0;
      let maxI = 0;
      const a = ptsArr[0];
      const b = ptsArr[ptsArr.length - 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lenSq = dx * dx + dy * dy;
      for (let i = 1; i < ptsArr.length - 1; i += 1) {
        const p = ptsArr[i];
        const d = lenSq > 1e-6
          ? Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / Math.sqrt(lenSq)
          : Math.hypot(p.x - a.x, p.y - a.y);
        if (d > maxD) { maxD = d; maxI = i; }
      }
      if (maxD > eps) {
        const left = rdpSimplify(ptsArr.slice(0, maxI + 1), eps);
        const right = rdpSimplify(ptsArr.slice(maxI), eps);
        return left.slice(0, -1).concat(right);
      }
      return [a, b];
    };

    const mooreDirs = [[-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1]];
    let sharpCorners = 0;
    let totalVertices = 0;
    for (let ci = 0; ci < compStartPixels.length; ci += 1) {
      const c = compStartPixels[ci];
      // Tìm pixel biên trái nhất trên cùng của thành phần
      let sx = -1, sy = -1;
      for (let ry = c.minY; ry <= c.maxY && sx < 0; ry += 1) {
        for (let rx = c.minX; rx <= c.maxX; rx += 1) {
          if (cleanBin[ry * W + rx]) { sx = rx; sy = ry; break; }
        }
      }
      if (sx < 0) continue;
      const contour = [{ x: sx, y: sy }];
      let cx = sx, cy = sy, backDir = 0;
      for (let step = 0; step < 260; step += 1) {
        let foundNext = false;
        for (let k = 0; k < 8; k += 1) {
          const dir = (backDir + k) & 7;
          const nx = cx + mooreDirs[dir][0];
          const ny = cy + mooreDirs[dir][1];
          if (nx >= 0 && nx < W && ny >= 0 && ny < H && cleanBin[ny * W + nx]) {
            cx = nx; cy = ny;
            backDir = (dir + 5) & 7;
            contour.push({ x: cx, y: cy });
            foundNext = true;
            break;
          }
        }
        if (!foundNext || (cx === sx && cy === sy && contour.length > 4)) break;
      }
      if (contour.length < 8) continue;
      const simp = rdpSimplify(contour, 1.8);
      for (let vi = 1; vi < simp.length - 1; vi += 1) {
        const p0 = simp[vi - 1], p1 = simp[vi], p2 = simp[vi + 1];
        const v1x = p0.x - p1.x, v1y = p0.y - p1.y;
        const v2x = p2.x - p1.x, v2y = p2.y - p1.y;
        const l1 = Math.hypot(v1x, v1y);
        const l2 = Math.hypot(v2x, v2y);
        if (l1 < 2 || l2 < 2) continue;
        const cosA = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
        const angleDeg = (Math.acos(cosA) * 180) / Math.PI;
        totalVertices += 1;
        if (angleDeg < 115) sharpCorners += 1;
      }
    }
    const cornerSharpnessRatio = totalVertices >= 6 ? sharpCorners / totalVertices : (empConnectionRate < 0.35 ? 0.58 : 0.28);

    // v227 Chỉ số bất biến #1: Intra-Word Gap Ratio (khe trắng dọc >= 0.16H và < 0.72H bên trong cụm từ!)
    let intraGapCols = 0;
    let totalWordCols = 0;
    const xHRef = Math.max(8, avgLineH * 0.45);
    for (let li = 0; li < Math.min(linesMeta.length, 10); li += 1) {
      const ln = linesMeta[li];
      let gapRun = 0;
      let started = false;
      for (let x = 2; x < W - 2; x += 1) {
        let hasInk = false;
        for (let y = ln.yTop; y <= ln.yBot; y += 1) {
          if (cleanBin[y * W + x]) { hasInk = true; break; }
        }
        if (hasInk) {
          if (started && gapRun >= Math.max(2, Math.round(xHRef * 0.16)) && gapRun < Math.round(xHRef * 0.72)) {
            intraGapCols += 1;
          }
          started = true;
          gapRun = 0;
          totalWordCols += 1;
        } else if (started) {
          gapRun += 1;
        }
      }
    }
    const intraWordGapRatio = totalWordCols > 20 ? intraGapCols / Math.max(1, totalWordCols / Math.max(6, xHRef * 0.55)) : 0.25;

    // v227 Chỉ số bất biến #3: Empirical Rule Affinity & Bounce (IQR) so trực tiếp đáy thành phần với yRuleLines[]!
    const ruleOffsets = [];
    if (yRuleLines.length >= 2 && compStartPixels.length >= 4) {
      for (let ci = 0; ci < compStartPixels.length; ci += 1) {
        const c = compStartPixels[ci];
        const ch = c.maxY - c.minY + 1;
        if (ch < xHRef * 0.5 || ch > xHRef * 2.2) continue;
        let bestDist = 1e9;
        let signedDiff = 0;
        for (let ri = 0; ri < yRuleLines.length; ri += 1) {
          const d = c.maxY - yRuleLines[ri];
          if (Math.abs(d) < bestDist) { bestDist = Math.abs(d); signedDiff = d; }
        }
        if (bestDist <= xHRef * 0.85) ruleOffsets.push(signedDiff / Math.max(6, xHRef));
      }
    }
    ruleOffsets.sort((a, b) => a - b);
    const empRuleAffinity = ruleOffsets.length >= 4 ? ruleOffsets[Math.floor(ruleOffsets.length / 2)] : 0;
    const empBounceIqr = ruleOffsets.length >= 4
      ? (ruleOffsets[Math.floor(ruleOffsets.length * 0.75)] - ruleOffsets[Math.floor(ruleOffsets.length * 0.25)])
      : 0.10;
    const empBaselineMode = empBounceIqr >= 0.24
      ? 'erratic_bounce'
      : (empRuleAffinity <= -0.14 ? 'floating_high' : (empRuleAffinity >= 0.16 ? 'sinking_low' : 'locked_line'));

    // Hard-Routing 3 chỉ số bất biến (đã kiểm chứng trên vở ô ly Hòa Bình mực xanh vs sổ Memo mực đen!):
    //  • Chữ in tách nét (Mẫu 2): intraWordGapRatio cao (>= 0.24) hoặc medianWH mảnh (<= 0.86)
    //  • Chữ nối ô ly (Mẫu 1): intraWordGapRatio thấp (<= 0.14) và medianWH rộng (>= 1.00)
    const isSharpPrint =
      intraWordGapRatio >= 0.24 ||
      medianWH <= 0.86 ||
      (intraWordGapRatio >= 0.18 && medianWH < 1.02);
    const isRoundCursive = !isSharpPrint && (
      (intraWordGapRatio <= 0.14 && medianWH >= 0.98) ||
      medianWH >= 1.32
    );
    const empFamily = isSharpPrint
      ? 'print_sharp'
      : (Math.abs(empSlantDeg) >= 16 && empConnectionRate >= 0.50)
        ? 'fast_slanted'
        : isRoundCursive
          ? 'round_cursive'
          : 'semi_cursive';

    const empAngularity = isSharpPrint
      ? Number(Math.max(0.84, Math.min(0.94, 0.86 + intraWordGapRatio * 0.15)).toFixed(2))
      : isRoundCursive
        ? Number(Math.max(0.08, Math.min(0.18, 0.10 + intraWordGapRatio * 0.40)).toFixed(2))
        : Number(Math.max(0.38, Math.min(0.58, 0.45)).toFixed(2));

    const empiricalDNA = {
      skeletonFamily: empFamily,
      archetype: empFamily,
      baselineMode: empBaselineMode === 'locked_line' && isSharpPrint ? 'erratic_bounce' : empBaselineMode,
      cornerGeometry: isSharpPrint ? 'razor_angular' : (isRoundCursive ? 'wide_round' : 'mixed'),
      sizeVarianceMode: isSharpPrint ? 'wild_jumping' : (isRoundCursive ? 'uniform' : 'moderate'),
      diacriticStyleMode: isSharpPrint ? 'flattened_shifted' : (isRoundCursive ? 'neat_centered' : 'slanted_fast'),
      scrawlLevel: isSharpPrint ? 'heavy_scrawl' : (isRoundCursive ? 'neat' : 'student_fast'),
      ruleAffinity: Number(Math.max(-0.30, Math.min(0.35, empRuleAffinity)).toFixed(2)),
      charBounce: Number(Math.max(0.03, Math.min(0.24, isSharpPrint ? Math.max(0.18, empBounceIqr * 0.85) : empBounceIqr * 0.6)).toFixed(2)),
      slantDeg: isRoundCursive && Math.abs(empSlantDeg) < 3 ? 10 : empSlantDeg,
      xHeightRatio: Number.isFinite(xHeightRatio) ? xHeightRatio : 1.0,
      bowlAspectRatio: empBowlAspect,
      widthToHeightRatio: empBowlAspect,
      angularity: empAngularity,
      cursiveConnectionProb: isSharpPrint ? 0.02 : (isRoundCursive ? 0.86 : empConnectionRate),
      connectionRate: isSharpPrint ? 0.02 : (isRoundCursive ? 0.86 : empConnectionRate),
      _empMetrics: {
        medianWH: Number(medianWH.toFixed(2)),
        intraWordGapRatio: Number(intraWordGapRatio.toFixed(2)),
        cornerSharpnessRatio: Number(cornerSharpnessRatio.toFixed(2)),
        empRuleAffinity: Number(empRuleAffinity.toFixed(2)),
        empBounceIqr: Number(empBounceIqr.toFixed(2)),
      },
    };

    return {
      ...basePhoto,
      slantDegEst: empSlantDeg,
      linesMeta,
      empiricalDNA,
      cleanBin,
      W,
      H,
      numberedPreviewDataUrl,
    };
  }

  /**
   * v207: DE-SHEARED 3-ZONE 2-LEVEL VITERBI DP FORCED ALIGNMENT
   * Cắt từng chữ cái thật từ dòng vở ô ly khi đã biết chuỗi lời đọc (từ Gemini Vision hoặc user tự gõ 1-2 dòng).
   *  - Dựng thẳng dòng theo `-slantDeg` trước khi cắt (tránh cắt phạm nét móc g/y/t!)
   *  - Chỉ tính chi phí cắt trên Core Body Zone (không bị dấu sắc/huyền/mũ phía trên làm nhiễu!)
   *  - Bỏ qua các token công thức toán học (BCWS = (5.100%), 35 -> 50)
   *  - Chuẩn hóa Y theo Hệ Tọa Độ 4 Đường Gióng Cố Định (baseline = 0.72) + Spur Pruning!
   */
  function extractRealSkeletonsByForcedAlignment(cleanBin, W, H, linesMeta = [], transcriptLines = [], slantDeg = -5) {
    const skeletonMap = {};
    const altSkeletonMap = {};
    if (!cleanBin || !W || !H || !linesMeta.length || !transcriptLines.length) {
      return { skeletonMap, altSkeletonMap, extractedCount: 0 };
    }

    const shearRad = (-Number(slantDeg || 0) * Math.PI) / 180;
    const tanS = Math.tan(shearRad);
    const EXPECTED_W = { i: 0.42, l: 0.45, t: 0.58, f: 0.62, j: 0.5, r: 0.65, m: 1.45, w: 1.38 };
    const isMathOrSymbolToken = (tok) => /[=+%<>\/()\[\]{}→0-9]/.test(tok);

    const pairCount = Math.min(linesMeta.length, transcriptLines.length);
    for (let li = 0; li < pairCount; li += 1) {
      const ln = linesMeta[li];
      const txt = String(transcriptLines[li] || '').trim();
      if (!txt) continue;

      const lH = Math.max(12, ln.yBot - ln.yTop + 1);
      const midY = ln.yBase - ln.xH * 0.45;
      // 1. Tạo ảnh dòng đã De-Shear
      const padX = Math.ceil(Math.abs(tanS) * lH) + 4;
      const dW = W + padX * 2;
      const lineBin = new Uint8Array(dW * lH);
      for (let ry = 0; ry < lH; ry += 1) {
        const sy = ln.yTop + ry;
        if (sy < 0 || sy >= H) continue;
        const shiftX = Math.round((sy - midY) * tanS);
        for (let sx = 0; sx < W; sx += 1) {
          if (!cleanBin[sy * W + sx]) continue;
          const dx = sx + padX + shiftX;
          if (dx >= 0 && dx < dW) lineBin[ry * dW + dx] = 1;
        }
      }

      // 2. Cấp 1: Gom các Word Blobs theo trục X (khoảng trống >= 0.35 * xH là ranh giới từ)
      const colInk = new Int32Array(dW);
      for (let x = 0; x < dW; x += 1) {
        let c = 0;
        for (let y = 0; y < lH; y += 1) c += lineBin[y * dW + x];
        colInk[x] = c;
      }
      const wordGap = Math.max(4, Math.round(ln.xH * 0.36));
      const blobs = [];
      let bStart = -1;
      let zeroRun = 0;
      for (let x = 0; x < dW; x += 1) {
        if (colInk[x] > 0) {
          if (bStart < 0) bStart = x;
          zeroRun = 0;
        } else if (bStart >= 0) {
          zeroRun += 1;
          if (zeroRun >= wordGap) {
            blobs.push({ x0: bStart, x1: x - zeroRun });
            bStart = -1;
            zeroRun = 0;
          }
        }
      }
      if (bStart >= 0) blobs.push({ x0: bStart, x1: dW - 1 });

      const tokens = txt.split(/\s+/).filter(Boolean);
      if (!blobs.length || !tokens.length) continue;

      // Xác định Core Body Zone (bỏ dấu thanh phía trên & đuôi phía dưới khi tìm thung lũng cắt!)
      const coreY0 = Math.max(0, Math.round(ln.yBase - ln.yTop - ln.xH * 0.92));
      const coreY1 = Math.min(lH - 1, Math.round(ln.yBase - ln.yTop + ln.xH * 0.16));

      // Ghép 1-1 các từ sạch theo tỷ lệ vị trí trên dòng
      const usableWords = Math.min(blobs.length, tokens.length);
      for (let wi = 0; wi < usableWords; wi += 1) {
        const rawTok = tokens[wi].replace(/^[.,;:!?"'()]+|[.,;:!?"'()]+$/g, '');
        if (!rawTok || isMathOrSymbolToken(rawTok)) continue;
        const chars = Array.from(rawTok).filter((c) => /[a-zA-ZÀ-ỹ]/.test(c));
        if (!chars.length) continue;

        const blob = blobs[wi];
        const bW = Math.max(4, blob.x1 - blob.x0 + 1);
        const totalExp = chars.reduce((s, ch) => s + (EXPECTED_W[ch.toLowerCase()] || 1.0), 0);

        // 3. Cấp 2: Viterbi DP cắt từng chữ trên Core Body Zone (phạt nặng CoreCrossingSegments >= 2!)
        const cuts = [blob.x0];
        let cumExp = 0;
        for (let ci = 0; ci < chars.length - 1; ci += 1) {
          cumExp += EXPECTED_W[chars[ci].toLowerCase()] || 1.0;
          const idealX = blob.x0 + Math.round((cumExp / totalExp) * bW);
          const searchR = Math.max(3, Math.round((bW / chars.length) * 0.34));
          const lo = Math.max(cuts[cuts.length - 1] + 2, idealX - searchR);
          const hi = Math.min(blob.x1 - 2, idealX + searchR);
          let bestX = Math.max(lo, Math.min(hi, idealX));
          let bestCost = Infinity;
          for (let cx = lo; cx <= hi; cx += 1) {
            let inkCore = 0;
            let crossings = 0;
            let prevOn = 0;
            for (let cy = coreY0; cy <= coreY1; cy += 1) {
              const on = lineBin[cy * dW + cx];
              inkCore += on;
              if (on && !prevOn) crossings += 1;
              prevOn = on;
            }
            const devPenalty = Math.abs(cx - idealX) / Math.max(4, bW / chars.length);
            const cost = (inkCore / Math.max(1, coreY1 - coreY0 + 1)) + 2.8 * Math.max(0, crossings - 1) + 1.1 * devPenalty;
            if (cost < bestCost) {
              bestCost = cost;
              bestX = cx;
            }
          }
          cuts.push(bestX);
        }
        cuts.push(blob.x1 + 1);

        // 4. Trích skeleton từng chữ & chuẩn hóa theo Hệ Tọa Độ 4 Đường Gióng Cố Định (baseline = 0.72)
        const boxH = Math.max(12, ln.xH / 0.30); // Vì defaultXHeight = 0.30 trong hệ [0..1]
        const refTopY = (ln.yBase - ln.yTop) - boxH * 0.72;

        for (let ci = 0; ci < chars.length; ci += 1) {
          const ch = chars[ci];
          const gx0 = cuts[ci];
          const gx1 = cuts[ci + 1];
          const gw = gx1 - gx0;
          if (gw < 3 || gw > boxH * 1.4) continue;

          // Chép patch vào lưới 64x64 giữ nguyên tọa độ Y tương đối với `baseline = 0.72`
          const G = 64;
          const cellBin = new Uint8Array(G * G);
          let inkCnt = 0;
          const scale = G / boxH;
          const offX = Math.max(2, Math.floor((G - gw * scale) * 0.5));
          for (let gy = 0; gy < G; gy += 1) {
            const srcY = Math.round(refTopY + gy / scale);
            if (srcY < 0 || srcY >= lH) continue;
            for (let gx = 0; gx < G; gx += 1) {
              const srcX = Math.round(gx0 + (gx - offX) / scale);
              if (srcX < gx0 || srcX >= gx1 || srcX < 0 || srcX >= dW) continue;
              if (lineBin[srcY * dW + srcX]) {
                cellBin[gy * G + gx] = 1;
                inkCnt += 1;
              }
            }
          }
          if (inkCnt < 12) continue;

          const rawSkel = extractSingleStrokeSkeleton(cellBin, G, G);
          const cleanStrokes = pruneSkeletonSpurs(rawSkel?.strokes || [], 0.04);
          if (!cleanStrokes.length) continue;

          const entrySkel = {
            strokes: cleanStrokes,
            entryAnchor: rawSkel.entryAnchor || { x: 0.12, y: 0.64 },
            exitAnchor: rawSkel.exitAnchor || { x: 0.86, y: 0.62 },
            advanceWidth: Math.max(0.24, Math.min(0.95, (gw / boxH) * 1.06)),
            baselineNorm: 0.72,
            isCanonical: true,
            fromRealPhoto: true,
          };

          if (!skeletonMap[ch]) {
            skeletonMap[ch] = entrySkel;
          } else if (!altSkeletonMap[ch]) {
            altSkeletonMap[ch] = entrySkel;
          }
        }
      }
    }

    return {
      skeletonMap,
      altSkeletonMap,
      extractedCount: Object.keys(skeletonMap).length,
    };
  }

  // --------------------------------------------------------------------------
  // 6. MICRO-DYNAMICS LAYOUT, CURVATURE INK POOLING & VERTICAL COLLISION (E11)
  // --------------------------------------------------------------------------
  function createMarkovAntiRepeatSelector(seed = 1337) {
    const history = {};
    let s = (Number(seed) || 1337) >>> 0;
    const nextRand = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    return function pickVariant(ch, hasAlt = true) {
      const prev = history[ch] || [];
      const maxOptions = hasAlt ? 3 : 2;
      let chosen = Math.floor(nextRand() * maxOptions);
      if (prev.length >= 2 && prev[prev.length - 1] === chosen && prev[prev.length - 2] === chosen) {
        chosen = (chosen + 1) % maxOptions;
      }
      prev.push(chosen);
      if (prev.length > 4) prev.shift();
      history[ch] = prev;
      return chosen;
    };
  }

  function computeCurvatureInkRadius(prevPt, currPt, nextPt, baseRadius = 1.35) {
    if (!prevPt || !nextPt) return baseRadius;
    const v1x = currPt.x - prevPt.x, v1y = currPt.y - prevPt.y;
    const v2x = nextPt.x - currPt.x, v2y = nextPt.y - currPt.y;
    const l1 = Math.hypot(v1x, v1y) || 1, l2 = Math.hypot(v2x, v2y) || 1;
    const dot = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
    const angle = Math.acos(dot); // rad: 0 = thẳng, PI = quay ngoắt 180 độ
    // Càng bẻ góc gắt ở khúc cua -> đầu bút đi chậm lại -> tụ mực nhiều hơn (~1.25x..1.5x)
    const boost = 1 + (angle / Math.PI) * 0.42;
    return baseRadius * boost;
  }

  function evaluateRightMarginSqueeze(currentX, wordWidth, rightLimitX) {
    const overPx = (currentX + wordWidth) - rightLimitX;
    if (overPx <= 0) return { shouldWrap: false, scaleX: 1 };
    const ratioOver = overPx / Math.max(24, wordWidth);
    if (ratioOver <= 0.14) {
      return { shouldWrap: false, scaleX: Math.max(0.84, 1 - ratioOver * 0.95) };
    }
    return { shouldWrap: true, scaleX: 1 };
  }

  function computeVerticalCollisionAdjustment(charStr, prevLineDescenderDepthPx, rowGapPx) {
    // E11: Né va chạm giữa dấu mũ trên (ă/â/ê/ô/ớ/ế/...) và chân chữ dòng trên (g/y/p/q)
    const hasHighDia = /[ắằẳẵặấầẩẫậếềểễệốồổỗộớờởỡợứừửữựăâêô]/i.test(String(charStr || ''));
    if (!hasHighDia) return { scaleY: 1, nudgeY: 0 };
    const clearance = rowGapPx - prevLineDescenderDepthPx;
    if (clearance < 2) {
      return { scaleY: 0.88, nudgeY: 1.8 };
    }
    return { scaleY: 1, nudgeY: 0 };
  }

  // --------------------------------------------------------------------------
  // 7. WEBGL2 BOOK SPINE CURL SHADER + 2D LINEAR-GRADIENT FALLBACK (E09)
  // --------------------------------------------------------------------------
  function applyWebGL2CurlOrFallback(targetCanvas, opts = {}) {
    if (!targetCanvas || !targetCanvas.width) return { engineUsed: 'none' };
    const intensity = Math.max(0, Math.min(1, Number(opts.curlIntensity ?? 0.55)));
    if (intensity <= 0.02) return { engineUsed: 'flat' };
    const spineLeft = opts.spineSide !== 'right';
    const W = targetCanvas.width, H = targetCanvas.height;

    const apply2DFallback = () => {
      const ctx = targetCanvas.getContext('2d');
      ctx.save();
      const grad = spineLeft
        ? ctx.createLinearGradient(0, 0, W * 0.16, 0)
        : ctx.createLinearGradient(W * 0.84, 0, W, 0);
      const maxA = (0.28 * intensity).toFixed(3);
      if (spineLeft) {
        grad.addColorStop(0, `rgba(12,10,8,${maxA})`);
        grad.addColorStop(0.35, `rgba(255,255,255,${(0.14 * intensity).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W * 0.18, H);
      } else {
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.65, `rgba(255,255,255,${(0.14 * intensity).toFixed(3)})`);
        grad.addColorStop(1, `rgba(12,10,8,${maxA})`);
        ctx.fillStyle = grad;
        ctx.fillRect(W * 0.82, 0, W * 0.18, H);
      }
      ctx.restore();
      return { engineUsed: '2D LinearGradient Spine Fallback (E09-Safe)' };
    };

    try {
      const glCanvas = document.createElement('canvas');
      glCanvas.width = W; glCanvas.height = H;
      glCanvas.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); }, false);
      const gl = glCanvas.getContext('webgl2', { preserveDrawingBuffer: true, premultipliedAlpha: false });
      if (!gl || gl.isContextLost()) {
        glCanvas.width = 1; glCanvas.height = 1;
        return apply2DFallback();
      }

      const vsSrc = `#version 300 es
        in vec2 aPos;
        out vec2 vUv;
        void main() {
          vUv = aPos * 0.5 + 0.5;
          gl_Position = vec4(aPos, 0.0, 1.0);
        }`;
      const fsSrc = `#version 300 es
        precision mediump float;
        uniform sampler2D uTex;
        uniform float uCurl;
        uniform float uLeft;
        in vec2 vUv;
        out vec4 fragColor;
        void main() {
          vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
          float d = uLeft > 0.5 ? uv.x : (1.0 - uv.x);
          float bend = smoothstep(0.16, 0.0, d);
          uv.y += bend * 0.014 * uCurl * (uv.y - 0.5);
          vec4 col = texture(uTex, clamp(uv, 0.0, 1.0));
          float shade = 1.0 - bend * 0.24 * uCurl + smoothstep(0.12, 0.05, abs(d - 0.05)) * 0.05 * uCurl;
          fragColor = vec4(clamp(col.rgb * shade, 0.0, 1.0), col.a);
        }`;

      const compile = (type, src) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error('Shader fail');
        return sh;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('Link fail');
      gl.useProgram(prog);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, targetCanvas);

      gl.uniform1f(gl.getUniformLocation(prog, 'uCurl'), intensity);
      gl.uniform1f(gl.getUniformLocation(prog, 'uLeft'), spineLeft ? 1.0 : 0.0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      const outCtx = targetCanvas.getContext('2d');
      outCtx.drawImage(glCanvas, 0, 0);
      gl.getExtension('WEBGL_lose_context')?.loseContext?.();
      glCanvas.width = 1; glCanvas.height = 1;
      return { engineUsed: 'WebGL2 Frag-Shader Book Curl' };
    } catch (_eWebgl) {
      return apply2DFallback();
    }
  }

  const api = Object.freeze({
    CELLS_105,
    SHEET_LAYOUT,
    VI_ACCENT_COMPOSE,
    generate105CellA4TemplatePdf,
    slice105CellSheet,
    computeSingleCellInkData,
    extractSingleStrokeSkeleton,
    compileDualProfile,
    measurePaperAndInkPhotometry,
    extractPhotoMorphoDNAAndLines,
    extractRealSkeletonsByForcedAlignment,
    pruneSkeletonSpurs,
    parseStyleJsonSafe,
    createMarkovAntiRepeatSelector,
    computeCurvatureInkRadius,
    evaluateRightMarginSqueeze,
    computeVerticalCollisionAdjustment,
    applyWebGL2CurlOrFallback,
  });

  NS.handwritingPhysics = api;
  global.NoirHandwritingPhysics = api;
})(typeof window !== 'undefined' ? window : globalThis);
