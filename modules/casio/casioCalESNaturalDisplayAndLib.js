/**
 * ============================================================================
 * 🧮 BI NOVEL STUDIO — CASIO CALES 2D TOUCH DISPLAY, THEMES & FORMULA / PERIODIC LIBRARY (v210)
 * (modules/casio/casioCalESNaturalDisplayAndLib.js)
 * ============================================================================
 * 100% Ngoại tuyến (0 phụ thuộc mạng / 0 CDN):
 *  1. Màn hình 2D Natural Textbook Display có thể CHẠM TRỰC TIẾP vào từng ô trên LCD:
 *     - Phân số xếp dọc trên/dưới `()/()` và `a/b` với ô vuông `□` bấm trực tiếp đặt con trỏ!
 *     - Căn bậc 2 `√(...)`, căn bậc 3 `∛(...)`, số mũ `^(...)` / `²` / `³` hiển thị đúng sách giáo khoa.
 *     - Kết quả phân số (khi bấm S⇔D) cũng hiển thị dạng tử/mẫu xếp dọc chuẩn CalES!
 *  2. Bộ 5 giao diện màu nền máy tính (lưu localStorage):
 *     - Classic Casio Xanh · CalES Carbon Đen · Kem Pastel · Xanh Đại Dương · Hổ Phách Retro.
 *  3. Thư viện Công Thức dạng Card Grid (Tiểu học · THCS · THPT):
 *     - Toán học · Vật lý · Hóa học (chèn 1 chạm thẳng vào máy tính)
 *     - Bảng Tuần Hoàn Hóa Học tương tác ĐỦ 118 NGUYÊN TỐ chuẩn GDPT mới (chèn M vào phép tính 1 chạm!).
 * ============================================================================
 */
(function initCasioCalESModule(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  if (NS.__V210_CASIO_CALES_READY__) return;
  NS.__V210_CASIO_CALES_READY__ = true;

  const THEME_STORAGE_KEY = 'noir_v210_casio_cales_theme';
  const STYLE_ID = 'v210-casio-cales-styles';

  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const tr = (s) =>
    NS.i18n?.translateText ? NS.i18n.translateText(String(s || '')) : String(s || '');

  // ==========================================================================
  // 1. 5 CHỦ ĐỀ GIAO DIỆN MÁY TÍNH (CALES SKINS)
  // ==========================================================================
  const CASIO_THEMES = Object.freeze([
    {
      id: 'cales_carbon',
      name: 'CalES Carbon Đen',
      swatch: '#18181b',
      chassisBg: 'linear-gradient(180deg, #1f2228 0%, #111318 100%)',
      chassisBorder: '#3f3f46',
      brandColor: '#f4f4f5',
      lcdBg: '#cde0cc',
      lcdText: '#111827',
      lcdBorder: '#374151',
    },
    {
      id: 'classic_green',
      name: 'Casio Xanh Cổ Điển',
      swatch: '#2e4057',
      chassisBg: 'linear-gradient(180deg, #334155 0%, #1e293b 100%)',
      chassisBorder: '#475569',
      brandColor: '#e2e8f0',
      lcdBg: '#c5d8b8',
      lcdText: '#122116',
      lcdBorder: '#475569',
    },
    {
      id: 'pastel_cream',
      name: 'Kem Học Sinh Pastel',
      swatch: '#f5efe6',
      chassisBg: 'linear-gradient(180deg, #f3ece1 0%, #e5dac9 100%)',
      chassisBorder: '#c8b8a2',
      brandColor: '#3f3428',
      lcdBg: '#fbf8f1',
      lcdText: '#231f1b',
      lcdBorder: '#b8a68e',
    },
    {
      id: 'ocean_blue',
      name: 'Xanh Đại Dương',
      swatch: '#0c4a6e',
      chassisBg: 'linear-gradient(180deg, #0f3a5c 0%, #08243b 100%)',
      chassisBorder: '#0284c7',
      brandColor: '#e0f2fe',
      lcdBg: '#d8f1fb',
      lcdText: '#082f49',
      lcdBorder: '#0369a1',
    },
    {
      id: 'amber_retro',
      name: 'Hổ Phách Retro',
      swatch: '#78350f',
      chassisBg: 'linear-gradient(180deg, #3b2416 0%, #20120a 100%)',
      chassisBorder: '#b45309',
      brandColor: '#fef3c7',
      lcdBg: '#f6e2b3',
      lcdText: '#2c1908',
      lcdBorder: '#92400e',
    },
  ]);

  function getSavedThemeId() {
    try {
      const id = global.localStorage?.getItem(THEME_STORAGE_KEY) || '';
      if (CASIO_THEMES.some((t) => t.id === id)) return id;
    } catch (_e) {}
    return 'cales_carbon';
  }

  function applyThemeToChassis(chassisEl, themeId) {
    if (!chassisEl) return;
    const t = CASIO_THEMES.find((x) => x.id === themeId) || CASIO_THEMES[0];
    try { global.localStorage?.setItem(THEME_STORAGE_KEY, t.id); } catch (_e) {}
    chassisEl.dataset.calesTheme = t.id;
    chassisEl.style.background = t.chassisBg;
    chassisEl.style.borderColor = t.chassisBorder;
    const brand = chassisEl.querySelector('.fx570-brand-casio');
    const model = chassisEl.querySelector('.fx570-brand-model');
    if (brand) brand.style.color = t.brandColor;
    if (model) model.style.color = t.brandColor;
    const lcd = chassisEl.querySelector('.fx570-lcd');
    if (lcd) {
      lcd.style.background = t.lcdBg;
      lcd.style.color = t.lcdText;
      lcd.style.borderColor = t.lcdBorder;
    }
  }

  // ==========================================================================
  // 2. BỘ DỰNG 2D NATURAL TEXTBOOK DISPLAY CÓ THỂ CHẠM TRỰC TIẾP TRÊN LCD
  // ==========================================================================
  function injectCalESStyles() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = `
      .fx570-lcd-expr {
        cursor: text !important;
        user-select: none;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 1px;
        min-height: 44px;
        line-height: 1.3;
        padding: 4px 2px;
      }
      .cales-tok {
        display: inline-flex;
        align-items: center;
        cursor: pointer;
        border-radius: 3px;
        padding: 0 0.5px;
      }
      .cales-tok:hover { background: rgba(16, 185, 129, 0.18); }
      .cales-box {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 16px;
        min-height: 18px;
        padding: 0 3px;
        border: 1.5px dashed rgba(15, 23, 42, 0.65);
        border-radius: 3px;
        background: rgba(255, 255, 255, 0.35);
        cursor: pointer;
        font-size: 0.85em;
      }
      .cales-box.has-caret {
        border-style: solid;
        border-color: #0284c7;
        background: rgba(56, 189, 248, 0.25);
      }
      .cales-frac {
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        vertical-align: middle;
        margin: 1px 4px;
        line-height: 1.15;
      }
      .cales-num, .cales-den {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 1px 5px;
        min-width: 20px;
        min-height: 19px;
        font-size: 0.86em;
        cursor: pointer;
        border-radius: 3px;
      }
      .cales-num:hover, .cales-den:hover { background: rgba(2, 132, 199, 0.16); }
      .cales-bar {
        width: 100%;
        min-width: 24px;
        height: 1.8px;
        background: currentColor;
        margin: 1px 0;
        border-radius: 1px;
      }
      .cales-sqrt {
        display: inline-flex;
        align-items: stretch;
        margin: 0 3px;
        vertical-align: middle;
      }
      .cales-rad-idx {
        font-size: 0.62em;
        font-weight: 700;
        margin-right: -2px;
        align-self: flex-start;
        line-height: 1;
      }
      .cales-rad {
        font-size: 1.28em;
        line-height: 1;
        font-weight: 700;
        padding-right: 1px;
      }
      .cales-rad-body {
        display: inline-flex;
        align-items: center;
        border-top: 1.8px solid currentColor;
        padding: 2px 4px 0 3px;
        min-width: 18px;
        min-height: 20px;
        cursor: pointer;
      }
      .cales-sup {
        display: inline-flex;
        align-items: center;
        font-size: 0.72em;
        vertical-align: super;
        transform: translateY(-0.45em);
        margin: 0 2px 0 1px;
        cursor: pointer;
      }
      .cales-caret {
        display: inline-block;
        width: 2px;
        height: 1.15em;
        background: #0284c7;
        margin: 0 0.5px;
        vertical-align: middle;
        animation: calesBlink 1s steps(1) infinite;
      }
      @keyframes calesBlink {
        0%, 49% { opacity: 1; }
        50%, 100% { opacity: 0.15; }
      }
      .cales-quick-toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin: 8px 0 6px;
        padding: 6px 8px;
        border-radius: 12px;
        background: rgba(9, 9, 11, 0.45);
        border: 1px solid rgba(148, 163, 184, 0.28);
      }
      .cales-qbtn {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 5px 9px;
        min-height: 32px;
        border-radius: 9px;
        font-size: 11px;
        font-weight: 700;
        color: #f4f4f5;
        background: rgba(39, 39, 42, 0.85);
        border: 1px solid rgba(148, 163, 184, 0.35);
        cursor: pointer;
        transition: transform 0.12s, background 0.12s;
      }
      .cales-qbtn:hover { background: rgba(16, 185, 129, 0.25); border-color: rgba(52, 211, 153, 0.7); }
      .cales-qbtn:active { transform: scale(0.97); }
      .cales-ptable-grid {
        display: grid;
        grid-template-columns: repeat(18, minmax(46px, 1fr));
        gap: 4px;
        min-width: 880px;
      }
      .cales-el-cell {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: space-between;
        padding: 4px 2px;
        min-height: 52px;
        border-radius: 8px;
        border: 1px solid rgba(255,255,255,0.16);
        cursor: pointer;
        transition: transform 0.12s, border-color 0.12s;
      }
      .cales-el-cell:hover { transform: scale(1.06); border-color: #fbbf24; z-index: 2; }
    `;
    document.head.appendChild(st);
  }

  function findMatchingParen(str, openIdx) {
    let depth = 0;
    for (let i = openIdx; i < str.length; i += 1) {
      if (str[i] === '(') depth += 1;
      else if (str[i] === ')') {
        depth -= 1;
        if (depth === 0) return i;
      }
    }
    return -1;
  }

  function renderSlice2D(expr, start, end, cursorPos) {
    let html = '';
    let i = start;
    const caretHtml = '<span class="cales-caret"></span>';

    while (i < end) {
      if (cursorPos === i) html += caretHtml;

      // 1. Phân số xếp dọc dạng `(tử)/(mẫu)`
      if (expr[i] === '(') {
        const close1 = findMatchingParen(expr, i);
        if (close1 > i && close1 + 2 < end && expr[close1 + 1] === '/' && expr[close1 + 2] === '(') {
          const close2 = findMatchingParen(expr, close1 + 2);
          if (close2 > close1 + 2 && close2 < end) {
            const numStart = i + 1;
            const numEnd = close1;
            const denStart = close1 + 3;
            const denEnd = close2;
            const numEmpty = numStart === numEnd;
            const denEmpty = denStart === denEnd;
            const numCaretInside = cursorPos === numStart && numEmpty;
            const denCaretInside = cursorPos === denStart && denEmpty;
            const numHtml = numEmpty
              ? `<span class="cales-box${numCaretInside ? ' has-caret' : ''}" data-fx-pos="${numStart}">${numCaretInside ? caretHtml : '□'}</span>`
              : renderSlice2D(expr, numStart, numEnd, cursorPos) + (cursorPos === numEnd ? caretHtml : '');
            const denHtml = denEmpty
              ? `<span class="cales-box${denCaretInside ? ' has-caret' : ''}" data-fx-pos="${denStart}">${denCaretInside ? caretHtml : '□'}</span>`
              : renderSlice2D(expr, denStart, denEnd, cursorPos) + (cursorPos === denEnd ? caretHtml : '');
            html +=
              `<span class="cales-frac" data-fx-frac="1">` +
              `<span class="cales-num" data-fx-pos="${numEnd}">${numHtml}</span>` +
              `<span class="cales-bar" data-fx-pos="${denStart}"></span>` +
              `<span class="cales-den" data-fx-pos="${denEnd}">${denHtml}</span>` +
              `</span>`;
            i = close2 + 1;
            continue;
          }
        }
      }

      // 2. Căn bậc 2 `√(...)` hoặc căn bậc 3 `∛(...)`
      if ((expr[i] === '√' || expr[i] === '∛') && i + 1 < end && expr[i + 1] === '(') {
        const closeR = findMatchingParen(expr, i + 1);
        if (closeR > i + 1 && closeR < end) {
          const isCube = expr[i] === '∛';
          const innerStart = i + 2;
          const innerEnd = closeR;
          const isEmpty = innerStart === innerEnd;
          const caretIn = isEmpty && cursorPos === innerStart;
          const innerHtml = isEmpty
            ? `<span class="cales-box${caretIn ? ' has-caret' : ''}" data-fx-pos="${innerStart}">${caretIn ? caretHtml : '□'}</span>`
            : renderSlice2D(expr, innerStart, innerEnd, cursorPos) + (cursorPos === innerEnd ? caretHtml : '');
          html +=
            `<span class="cales-sqrt">` +
            (isCube ? `<span class="cales-rad-idx" data-fx-pos="${i}">3</span>` : '') +
            `<span class="cales-rad" data-fx-pos="${innerStart}">√</span>` +
            `<span class="cales-rad-body" data-fx-pos="${innerEnd}">${innerHtml}</span>` +
            `</span>`;
          i = closeR + 1;
          continue;
        }
      }

      // 3. Lũy thừa dạng `^(...)`
      if (expr[i] === '^' && i + 1 < end && expr[i + 1] === '(') {
        const closeP = findMatchingParen(expr, i + 1);
        if (closeP > i + 1 && closeP < end) {
          const innerStart = i + 2;
          const innerEnd = closeP;
          const isEmpty = innerStart === innerEnd;
          const caretIn = isEmpty && cursorPos === innerStart;
          const innerHtml = isEmpty
            ? `<span class="cales-box${caretIn ? ' has-caret' : ''}" data-fx-pos="${innerStart}">${caretIn ? caretHtml : '□'}</span>`
            : renderSlice2D(expr, innerStart, innerEnd, cursorPos) + (cursorPos === innerEnd ? caretHtml : '');
          html += `<span class="cales-sup" data-fx-pos="${innerEnd}">${innerHtml}</span>`;
          i = closeP + 1;
          continue;
        }
      }

      // 4. Ký tự đơn lẻ — bấm trực tiếp vào bất kỳ ký tự nào đặt con trỏ ngay sau ký tự đó!
      const ch = expr[i];
      const disp = ch === '*' ? '×' : ch === '/' ? '÷' : ch;
      html += `<span class="cales-tok" data-fx-pos="${i + 1}" data-fx-char-idx="${i}">${esc(disp)}</span>`;
      i += 1;
    }

    return html;
  }

  function renderExpr2D(expr, cursorPos) {
    injectCalESStyles();
    const s = String(expr || '');
    const pos = Math.max(0, Math.min(s.length, Number(cursorPos) || 0));
    if (!s.length) {
      return `<span class="cales-box has-caret" data-fx-pos="0"><span class="cales-caret"></span></span>`;
    }
    let out = renderSlice2D(s, 0, s.length, pos);
    if (pos === s.length) out += '<span class="cales-caret"></span>';
    // Vùng đệm phải để chạm cuối dòng nhảy con trỏ về cuối biểu thức
    out += `<span class="cales-tok" style="flex:1;min-width:16px;min-height:24px;" data-fx-pos="${s.length}">&nbsp;</span>`;
    return out;
  }

  /**
   * Hiển thị kết quả LCD dạng phân số xếp dọc nếu kết quả là phân số chuẩn (vd: -3/4 hoặc 5√2/3)
   */
  function renderResult2D(resText) {
    injectCalESStyles();
    const raw = String(resText ?? '').trim();
    const m = raw.match(/^(-?[^\/\s]+)\/(\d+)$/);
    if (m) {
      const sign = m[1].startsWith('-') ? '−' : '';
      const num = m[1].replace(/^-/, '');
      const den = m[2];
      return (
        `<span style="display:inline-flex;align-items:center;gap:3px;">` +
        (sign ? `<span>${sign}</span>` : '') +
        `<span class="cales-frac" style="margin:0 2px;">` +
        `<span class="cales-num" style="padding:0 5px;">${esc(num)}</span>` +
        `<span class="cales-bar"></span>` +
        `<span class="cales-den" style="padding:0 5px;">${esc(den)}</span>` +
        `</span></span>`
      );
    }
    return esc(raw || '0');
  }

  // ==========================================================================
  // 3. THƯ VIỆN CÔNG THỨC TOÁN · VẬT LÝ · HÓA HỌC (TIỂU HỌC · THCS · THPT)
  // ==========================================================================
  const FORMULA_LIBRARY = Object.freeze({
    math: [
      { level: 'Tiểu học', title: 'Diện tích Hình tròn', formula: 'S = π × r²', desc: 'Tính diện tích hình tròn khi biết bán kính r.', insert: 'π×()^2' },
      { level: 'Tiểu học', title: 'Chu vi Hình tròn', formula: 'C = 2 × π × r', desc: 'Tính chu vi hình tròn theo bán kính r.', insert: '2×π×' },
      { level: 'Tiểu học', title: 'Diện tích Hình thang', formula: 'S = ((a + b) × h) / 2', desc: 'Trung bình cộng 2 đáy nhân với chiều cao.', insert: '((+)/())×' },
      { level: 'Tiểu học', title: 'Thể tích Hình hộp chữ nhật', formula: 'V = a × b × c', desc: 'Chiều dài × chiều rộng × chiều cao.', insert: '×' },
      { level: 'THCS', title: 'Bình phương một tổng', formula: '(a + b)² = a² + 2ab + b²', desc: 'Hằng đẳng thức đáng nhớ số 1.', insert: '(+)^2' },
      { level: 'THCS', title: 'Hiệu hai bình phương', formula: 'a² − b² = (a − b)(a + b)', desc: 'Hằng đẳng thức đáng nhớ số 3.', insert: '()^2-()^2' },
      { level: 'THCS', title: 'Định lý Py-ta-go', formula: 'c = √(a² + b²)', desc: 'Cạnh huyền tam giác vuông theo 2 cạnh góc vuông.', insert: '√(()^2+()^2)' },
      { level: 'THCS', title: 'Công thức nghiệm Phương trình bậc 2', formula: 'x = (−b ± √(b² − 4ac)) / (2a)', desc: 'Áp dụng cho ax² + bx + c = 0 (Δ = b² − 4ac ≥ 0).', insert: '(-+√(()^2-4××))/(2×)' },
      { level: 'THCS', title: 'Thể tích Hình nón', formula: 'V = (1/3) × π × r² × h', desc: 'Một phần ba diện tích đáy nhân chiều cao.', insert: '(1)/(3)×π×()^2×' },
      { level: 'THCS', title: 'Thể tích Hình cầu', formula: 'V = (4/3) × π × r³', desc: 'Tính thể tích khối cầu bán kính r.', insert: '(4)/(3)×π×()^3' },
      { level: 'THPT', title: 'Hệ thức Lượng giác cơ bản', formula: 'sin²x + cos²x = 1', desc: 'Liên hệ cơ bản giữa sin và cos cùng một góc.', insert: 'sin()^2+cos()^2' },
      { level: 'THPT', title: 'Định lý Côsin trong tam giác', formula: 'a² = b² + c² − 2bc·cos(A)', desc: 'Tính cạnh khi biết 2 cạnh và góc xen giữa.', insert: '√(()^2+()^2-2×××cos())' },
      { level: 'THPT', title: 'Logarit cơ số bất kỳ', formula: 'logₐ(b) = ln(b) / ln(a)', desc: 'Đổi cơ số logarit sang logarit tự nhiên.', insert: '(ln())/(ln())' },
      { level: 'THPT', title: 'Tổ hợp chập k của n', formula: 'C(n, k) = n! / (k!(n − k)!)', desc: 'Số cách chọn k phần tử không phân biệt thứ tự.', insert: 'nCr' },
      { level: 'THPT', title: 'Chỉnh hợp chập k của n', formula: 'A(n, k) = n! / (n − k)!', desc: 'Số cách chọn k phần tử có phân biệt thứ tự.', insert: 'nPr' },
      { level: 'THPT', title: 'Đạo hàm hàm lũy thừa', formula: "(xⁿ)' = n · xⁿ⁻¹", desc: 'Quy tắc tính đạo hàm cơ bản lớp 11–12.', insert: 'd/dx()' },
      { level: 'THPT', title: 'Tích phân xác định', formula: '∫ₐᵇ f(x) dx = F(b) − F(a)', desc: 'Tính diện tích hình phẳng giới hạn bởi đồ thị.', insert: '∫(, 0, 1)' },
      { level: 'THPT', title: 'Khoảng cách 2 điểm Oxyz', formula: 'AB = √((x₂−x₁)²+(y₂−y₁)²+(z₂−z₁)²)', desc: 'Độ dài đoạn thẳng trong không gian 3 chiều.', insert: '√(()^2+()^2+()^2)' },
    ],
    physics: [
      { level: 'THCS', title: 'Vận tốc chuyển động đều', formula: 'v = s / t', desc: 'Quãng đường chia cho thời gian (m/s hoặc km/h).', insert: '()/()' },
      { level: 'THCS', title: 'Khối lượng riêng', formula: 'D = m / V', desc: 'Khối lượng chia thể tích (kg/m³).', insert: '()/()' },
      { level: 'THCS', title: 'Định luật Ôm (Cường độ dòng điện)', formula: 'I = U / R', desc: 'Hiệu điện thế (V) chia điện trở (Ω).', insert: '()/()' },
      { level: 'THCS', title: 'Công suất điện', formula: 'P = U × I = I² × R = U² / R', desc: 'Đơn vị Oát (W).', insert: '×' },
      { level: 'THCS', title: 'Nhiệt lượng thu vào / tỏa ra', formula: 'Q = m × c × Δt', desc: 'Nước có nhiệt dung riêng c = 4200 J/(kg·K).', insert: '×4200×' },
      { level: 'THCS', title: 'Công thức Thấu kính mỏng', formula: '1/f = 1/d + 1/d′', desc: 'Liên hệ tiêu cự f, vật d và ảnh d′.', insert: '(1)/((1)/()+(1)/())' },
      { level: 'THPT', title: 'Định luật II Newton', formula: 'F = m × a', desc: 'Hợp lực tác dụng bằng khối lượng nhân gia tốc.', insert: '×' },
      { level: 'THPT', title: 'Động năng vật chuyển động', formula: 'Wđ = ½ × m × v²', desc: 'Đơn vị Jun (J).', insert: '0.5××()^2' },
      { level: 'THPT', title: 'Thế năng trọng trường', formula: 'Wt = m × g × h (g ≈ 9.81)', desc: 'Gia tốc trọng trường g ≈ 9.81 m/s².', insert: '×9.81×' },
      { level: 'THPT', title: 'Chu kỳ Con lắc lò xo', formula: 'T = 2π × √(m / k)', desc: 'Dao động điều hòa vật lý lớp 11–12.', insert: '2×π×√(()/())' },
      { level: 'THPT', title: 'Chu kỳ Con lắc đơn', formula: 'T = 2π × √(l / g)', desc: 'Chiều dài dây l (m), g = 9.81 m/s².', insert: '2×π×√(()/(9.81))' },
      { level: 'THPT', title: 'Bước sóng cơ & điện từ', formula: 'λ = v / f = v × T', desc: 'Tốc độ ánh sáng c = 3×10⁸ m/s.', insert: '(3×10^8)/()' },
      { level: 'THPT', title: 'Tổng trở mạch RLC nối tiếp', formula: 'Z = √(R² + (ZL − ZC)²)', desc: 'Dòng điện xoay chiều lớp 12.', insert: '√(()^2+(-)^2)' },
      { level: 'THPT', title: 'Năng lượng phôtôn ánh sáng', formula: 'ε = h × c / λ', desc: 'h = 6.626×10⁻³⁴ J·s, c = 3×10⁸ m/s.', insert: '(6.626×10^(-34)×3×10^8)/()' },
      { level: 'THPT', title: 'Hệ thức Anh-xtanh (Năng lượng hạt nhân)', formula: 'E = Δm × c²', desc: '1 u·c² ≈ 931.5 MeV.', insert: '×931.5' },
    ],
    chemistry: [
      { level: 'THCS', title: 'Số mol theo khối lượng', formula: 'n = m / M', desc: 'm là khối lượng (g), M là khối lượng mol (g/mol).', insert: '()/()' },
      { level: 'THCS', title: 'Thể tích khí ở đkc (GDPT mới)', formula: 'V = n × 24.79 (Lít)', desc: 'Điều kiện chuẩn 25°C, 1 bar theo chương trình mới (24,79 L/mol).', insert: '×24.79' },
      { level: 'THCS', title: 'Số mol khí ở đkc (25°C, 1 bar)', formula: 'n = V / 24.79', desc: 'Tính nhanh số mol từ thể tích khí V (lít).', insert: '()/(24.79)' },
      { level: 'THCS', title: 'Nồng độ phần trăm dung dịch', formula: 'C% = (m_ct / m_dd) × 100%', desc: 'Khối lượng chất tan chia khối lượng dung dịch nhân 100.', insert: '(()/())×100' },
      { level: 'THCS', title: 'Nồng độ mol dung dịch', formula: 'CM = n / V_dd', desc: 'Đơn vị mol/L (M), V_dd tính bằng lít.', insert: '()/()' },
      { level: 'THCS', title: 'Tỉ khối của khí A so với khí B', formula: 'd(A/B) = M_A / M_B', desc: 'So với không khí: M_kk ≈ 29 g/mol.', insert: '()/(29)' },
      { level: 'THPT', title: 'Tính độ pH dung dịch', formula: 'pH = −log₁₀([H⁺])', desc: 'pH < 7: axit · pH = 7: trung tính · pH > 7: bazơ.', insert: '-log()' },
      { level: 'THPT', title: 'Phương trình khí lý tưởng', formula: 'P × V = n × R × T', desc: 'R = 0.082 (atm·L/mol·K) hoặc 8.314 J/(mol·K).', insert: '(×0.082×)/()' },
      { level: 'THPT', title: 'Hiệu suất phản ứng', formula: 'H% = (m_thực_tế / m_lý_thuyết) × 100%', desc: 'Luôn nhỏ hơn hoặc bằng 100%.', insert: '(()/())×100' },
      { level: 'THPT', title: 'Định luật Bảo toàn khối lượng', formula: '∑m_chất_tham_gia = ∑m_sản_phẩm', desc: 'Áp dụng cho mọi phản ứng hóa học.', insert: '+' },
      { level: 'THPT', title: 'Dãy hoạt động hóa học kim loại', formula: 'K Ba Ca Na Mg Al Zn Fe Ni Sn Pb (H) Cu Hg Ag Pt Au', desc: 'Kim loại đứng trước đẩy kim loại đứng sau khỏi dung dịch muối.', insert: '' },
      { level: 'THPT', title: 'Số hạt (Hằng số Avogadro)', formula: 'N = n × 6.022 × 10²³', desc: 'Số nguyên tử / phân tử có trong n mol chất.', insert: '×6.022×10^23' },
    ],
  });

  // ==========================================================================
  // 4. BẢNG TUẦN HOÀN HÓA HỌC ĐỦ 118 NGUYÊN TỐ CHUẨN GDPT MỚI (Z = 1..118)
  // Format gọn: [Z, Symbol, Name, Mass, Period, Group, Category, Valence, Config]
  // Category: ak=Kiềm, ae=Kiềm thổ, tm=Chuyển tiếp, pt=Kim loại hậu CT, ml=Á kim, nm=Phi kim, hl=Halogen, ng=Khí hiếm, la=Lantan, ac=Actini
  // ==========================================================================
  const CAT_META = Object.freeze({
    nm: { label: 'Phi kim', bg: '#065f46', border: '#34d399', text: '#d1fae5' },
    ng: { label: 'Khí hiếm', bg: '#312e81', border: '#818cf8', text: '#e0e7ff' },
    ak: { label: 'Kim loại kiềm', bg: '#7f1d1d', border: '#f87171', text: '#fee2e2' },
    ae: { label: 'Kim loại kiềm thổ', bg: '#78350f', border: '#fbbf24', text: '#fef3c7' },
    ml: { label: 'Á kim', bg: '#115e59', border: '#2dd4bf', text: '#ccfbf1' },
    hl: { label: 'Halogen', bg: '#0c4a6e', border: '#38bdf8', text: '#e0f2fe' },
    pt: { label: 'Kim loại yếu', bg: '#1e3a8a', border: '#60a5fa', text: '#dbeafe' },
    tm: { label: 'Kim loại chuyển tiếp', bg: '#4c1d95', border: '#a78bfa', text: '#ede9fe' },
    la: { label: 'Họ Lantan (Lanthanide)', bg: '#701a75', border: '#e879f9', text: '#fae8ff' },
    ac: { label: 'Họ Actini (Actinide)', bg: '#831843', border: '#f472b6', text: '#fce7f3' },
  });

  const PERIODIC_ELEMENTS = Object.freeze([
    [1,'H','Hydrogen (Hiđrô)',1.008,1,1,'nm','I (+1,-1)','1s¹'],
    [2,'He','Helium (Heli)',4.003,1,18,'ng','0','1s²'],
    [3,'Li','Lithium (Liti)',6.94,2,1,'ak','I (+1)','[He] 2s¹'],
    [4,'Be','Beryllium (Beri)',9.012,2,2,'ae','II (+2)','[He] 2s²'],
    [5,'B','Boron (Bo)',10.81,2,13,'ml','III (+3)','[He] 2s² 2p¹'],
    [6,'C','Carbon (Cacbon)',12.011,2,14,'nm','II, IV','[He] 2s² 2p²'],
    [7,'N','Nitrogen (Nitơ)',14.007,2,15,'nm','I..V (-3..+5)','[He] 2s² 2p³'],
    [8,'O','Oxygen (Oxi)',15.999,2,16,'nm','II (-2)','[He] 2s² 2p⁴'],
    [9,'F','Fluorine (Flo)',18.998,2,17,'hl','I (-1)','[He] 2s² 2p⁵'],
    [10,'Ne','Neon',20.18,2,18,'ng','0','[He] 2s² 2p⁶'],
    [11,'Na','Sodium (Natri)',22.99,3,1,'ak','I (+1)','[Ne] 3s¹'],
    [12,'Mg','Magnesium (Magie)',24.305,3,2,'ae','II (+2)','[Ne] 3s²'],
    [13,'Al','Aluminium (Nhôm)',26.982,3,13,'pt','III (+3)','[Ne] 3s² 3p¹'],
    [14,'Si','Silicon (Silic)',28.085,3,14,'ml','IV (+4,-4)','[Ne] 3s² 3p²'],
    [15,'P','Phosphorus (Photpho)',30.974,3,15,'nm','III, V','[Ne] 3s² 3p³'],
    [16,'S','Sulfur (Lưu huỳnh)',32.06,3,16,'nm','II, IV, VI','[Ne] 3s² 3p⁴'],
    [17,'Cl','Chlorine (Clo)',35.45,3,17,'hl','I (-1,+1..+7)','[Ne] 3s² 3p⁵'],
    [18,'Ar','Argon',39.948,3,18,'ng','0','[Ne] 3s² 3p⁶'],
    [19,'K','Potassium (Kali)',39.098,4,1,'ak','I (+1)','[Ar] 4s¹'],
    [20,'Ca','Calcium (Canxi)',40.078,4,2,'ae','II (+2)','[Ar] 4s²'],
    [21,'Sc','Scandium',44.956,4,3,'tm','III (+3)','[Ar] 3d¹ 4s²'],
    [22,'Ti','Titanium (Titan)',47.867,4,4,'tm','II, III, IV','[Ar] 3d² 4s²'],
    [23,'V','Vanadium',50.942,4,5,'tm','II..V','[Ar] 3d³ 4s²'],
    [24,'Cr','Chromium (Crom)',51.996,4,6,'tm','II, III, VI','[Ar] 3d⁵ 4s¹'],
    [25,'Mn','Manganese (Mangan)',54.938,4,7,'tm','II, IV, VII','[Ar] 3d⁵ 4s²'],
    [26,'Fe','Iron (Sắt)',55.845,4,8,'tm','II, III (+2,+3)','[Ar] 3d⁶ 4s²'],
    [27,'Co','Cobalt (Coban)',58.933,4,9,'tm','II, III','[Ar] 3d⁷ 4s²'],
    [28,'Ni','Nickel (Niken)',58.693,4,10,'tm','II, III','[Ar] 3d⁸ 4s²'],
    [29,'Cu','Copper (Đồng)',63.546,4,11,'tm','I, II (+1,+2)','[Ar] 3d¹⁰ 4s¹'],
    [30,'Zn','Zinc (Kẽm)',65.38,4,12,'tm','II (+2)','[Ar] 3d¹⁰ 4s²'],
    [31,'Ga','Gallium',69.723,4,13,'pt','III','[Ar] 3d¹⁰ 4s² 4p¹'],
    [32,'Ge','Germanium',72.63,4,14,'ml','II, IV','[Ar] 3d¹⁰ 4s² 4p²'],
    [33,'As','Arsenic (Asen)',74.922,4,15,'ml','III, V','[Ar] 3d¹⁰ 4s² 4p³'],
    [34,'Se','Selenium (Selen)',78.971,4,16,'nm','II, IV, VI','[Ar] 3d¹⁰ 4s² 4p⁴'],
    [35,'Br','Bromine (Brom)',79.904,4,17,'hl','I (-1,+1..+5)','[Ar] 3d¹⁰ 4s² 4p⁵'],
    [36,'Kr','Krypton',83.798,4,18,'ng','0','[Ar] 3d¹⁰ 4s² 4p⁶'],
    [37,'Rb','Rubidium',85.468,5,1,'ak','I (+1)','[Kr] 5s¹'],
    [38,'Sr','Strontium',87.62,5,2,'ae','II (+2)','[Kr] 5s²'],
    [39,'Y','Yttrium',88.906,5,3,'tm','III','[Kr] 4d¹ 5s²'],
    [40,'Zr','Zirconium',91.224,5,4,'tm','IV','[Kr] 4d² 5s²'],
    [41,'Nb','Niobium',92.906,5,5,'tm','V','[Kr] 4d⁴ 5s¹'],
    [42,'Mo','Molybdenum',95.95,5,6,'tm','IV, VI','[Kr] 4d⁵ 5s¹'],
    [43,'Tc','Technetium',98,5,7,'tm','IV, VII','[Kr] 4d⁵ 5s²'],
    [44,'Ru','Ruthenium',101.07,5,8,'tm','III, IV','[Kr] 4d⁷ 5s¹'],
    [45,'Rh','Rhodium',102.91,5,9,'tm','III','[Kr] 4d⁸ 5s¹'],
    [46,'Pd','Palladium',106.42,5,10,'tm','II, IV','[Kr] 4d¹⁰'],
    [47,'Ag','Silver (Bạc)',107.87,5,11,'tm','I (+1)','[Kr] 4d¹⁰ 5s¹'],
    [48,'Cd','Cadmium (Cađimi)',112.41,5,12,'tm','II (+2)','[Kr] 4d¹⁰ 5s²'],
    [49,'In','Indium',114.82,5,13,'pt','III','[Kr] 4d¹⁰ 5s² 5p¹'],
    [50,'Sn','Tin (Thiếc)',118.71,5,14,'pt','II, IV','[Kr] 4d¹⁰ 5s² 5p²'],
    [51,'Sb','Antimony (Antimon)',121.76,5,15,'ml','III, V','[Kr] 4d¹⁰ 5s² 5p³'],
    [52,'Te','Tellurium',127.6,5,16,'ml','II, IV, VI','[Kr] 4d¹⁰ 5s² 5p⁴'],
    [53,'I','Iodine (Iot)',126.9,5,17,'hl','I (-1..+7)','[Kr] 4d¹⁰ 5s² 5p⁵'],
    [54,'Xe','Xenon',131.29,5,18,'ng','0','[Kr] 4d¹⁰ 5s² 5p⁶'],
    [55,'Cs','Caesium (Xesi)',132.91,6,1,'ak','I (+1)','[Xe] 6s¹'],
    [56,'Ba','Barium (Bari)',137.33,6,2,'ae','II (+2)','[Xe] 6s²'],
    [57,'La','Lanthanum',138.91,8,3,'la','III','[Xe] 5d¹ 6s²'],
    [58,'Ce','Cerium',140.12,8,4,'la','III, IV','[Xe] 4f¹ 5d¹ 6s²'],
    [59,'Pr','Praseodymium',140.91,8,5,'la','III','[Xe] 4f³ 6s²'],
    [60,'Nd','Neodymium',144.24,8,6,'la','III','[Xe] 4f⁴ 6s²'],
    [61,'Pm','Promethium',145,8,7,'la','III','[Xe] 4f⁵ 6s²'],
    [62,'Sm','Samarium',150.36,8,8,'la','II, III','[Xe] 4f⁶ 6s²'],
    [63,'Eu','Europium',151.96,8,9,'la','II, III','[Xe] 4f⁷ 6s²'],
    [64,'Gd','Gadolinium',157.25,8,10,'la','III','[Xe] 4f⁷ 5d¹ 6s²'],
    [65,'Tb','Terbium',158.93,8,11,'la','III','[Xe] 4f⁹ 6s²'],
    [66,'Dy','Dysprosium',162.5,8,12,'la','III','[Xe] 4f¹⁰ 6s²'],
    [67,'Ho','Holmium',164.93,8,13,'la','III','[Xe] 4f¹¹ 6s²'],
    [68,'Er','Erbium',167.26,8,14,'la','III','[Xe] 4f¹² 6s²'],
    [69,'Tm','Thulium',168.93,8,15,'la','III','[Xe] 4f¹³ 6s²'],
    [70,'Yb','Ytterbium',173.05,8,16,'la','II, III','[Xe] 4f¹⁴ 6s²'],
    [71,'Lu','Lutetium',174.97,8,17,'la','III','[Xe] 4f¹⁴ 5d¹ 6s²'],
    [72,'Hf','Hafnium',178.49,6,4,'tm','IV','[Xe] 4f¹⁴ 5d² 6s²'],
    [73,'Ta','Tantalum',180.95,6,5,'tm','V','[Xe] 4f¹⁴ 5d³ 6s²'],
    [74,'W','Tungsten (Vonfram)',183.84,6,6,'tm','IV, VI','[Xe] 4f¹⁴ 5d⁴ 6s²'],
    [75,'Re','Rhenium',186.21,6,7,'tm','IV, VII','[Xe] 4f¹⁴ 5d⁵ 6s²'],
    [76,'Os','Osmium',190.23,6,8,'tm','IV, VIII','[Xe] 4f¹⁴ 5d⁶ 6s²'],
    [77,'Ir','Iridium',192.22,6,9,'tm','III, IV','[Xe] 4f¹⁴ 5d⁷ 6s²'],
    [78,'Pt','Platinum (Bạch kim)',195.08,6,10,'tm','II, IV','[Xe] 4f¹⁴ 5d⁹ 6s¹'],
    [79,'Au','Gold (Vàng)',196.97,6,11,'tm','I, III','[Xe] 4f¹⁴ 5d¹⁰ 6s¹'],
    [80,'Hg','Mercury (Thủy ngân)',200.59,6,12,'tm','I, II','[Xe] 4f¹⁴ 5d¹⁰ 6s²'],
    [81,'Tl','Thallium',204.38,6,13,'pt','I, III','[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p¹'],
    [82,'Pb','Lead (Chì)',207.2,6,14,'pt','II, IV','[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p²'],
    [83,'Bi','Bismuth',208.98,6,15,'pt','III, V','[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p³'],
    [84,'Po','Polonium',209,6,16,'pt','II, IV','[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p⁴'],
    [85,'At','Astatine',210,6,17,'hl','I','[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p⁵'],
    [86,'Rn','Radon',222,6,18,'ng','0','[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p⁶'],
    [87,'Fr','Francium',223,7,1,'ak','I','[Rn] 7s¹'],
    [88,'Ra','Radium',226,7,2,'ae','II','[Rn] 7s²'],
    [89,'Ac','Actinium',227,9,3,'ac','III','[Rn] 6d¹ 7s²'],
    [90,'Th','Thorium',232.04,9,4,'ac','IV','[Rn] 6d² 7s²'],
    [91,'Pa','Protactinium',231.04,9,5,'ac','V','[Rn] 5f² 6d¹ 7s²'],
    [92,'U','Uranium (Urani)',238.03,9,6,'ac','IV, VI','[Rn] 5f³ 6d¹ 7s²'],
    [93,'Np','Neptunium',237,9,7,'ac','III..VI','[Rn] 5f⁴ 6d¹ 7s²'],
    [94,'Pu','Plutonium',244,9,8,'ac','III..VI','[Rn] 5f⁶ 7s²'],
    [95,'Am','Americium',243,9,9,'ac','III','[Rn] 5f⁷ 7s²'],
    [96,'Cm','Curium',247,9,10,'ac','III','[Rn] 5f⁷ 6d¹ 7s²'],
    [97,'Bk','Berkelium',247,9,11,'ac','III','[Rn] 5f⁹ 7s²'],
    [98,'Cf','Californium',251,9,12,'ac','III','[Rn] 5f¹⁰ 7s²'],
    [99,'Es','Einsteinium',252,9,13,'ac','III','[Rn] 5f¹¹ 7s²'],
    [100,'Fm','Fermium',257,9,14,'ac','III','[Rn] 5f¹² 7s²'],
    [101,'Md','Mendelevium',258,9,15,'ac','II, III','[Rn] 5f¹³ 7s²'],
    [102,'No','Nobelium',259,9,16,'ac','II, III','[Rn] 5f¹⁴ 7s²'],
    [103,'Lr','Lawrencium',266,9,17,'ac','III','[Rn] 5f¹⁴ 7s² 7p¹'],
    [104,'Rf','Rutherfordium',267,7,4,'tm','IV','[Rn] 5f¹⁴ 6d² 7s²'],
    [105,'Db','Dubnium',268,7,5,'tm','V','[Rn] 5f¹⁴ 6d³ 7s²'],
    [106,'Sg','Seaborgium',269,7,6,'tm','VI','[Rn] 5f¹⁴ 6d⁴ 7s²'],
    [107,'Bh','Bohrium',270,7,7,'tm','VII','[Rn] 5f¹⁴ 6d⁵ 7s²'],
    [108,'Hs','Hassium',277,7,8,'tm','VIII','[Rn] 5f¹⁴ 6d⁶ 7s²'],
    [109,'Mt','Meitnerium',278,7,9,'tm','—','[Rn] 5f¹⁴ 6d⁷ 7s²'],
    [110,'Ds','Darmstadtium',281,7,10,'tm','—','[Rn] 5f¹⁴ 6d⁸ 7s²'],
    [111,'Rg','Roentgenium',282,7,11,'tm','—','[Rn] 5f¹⁴ 6d⁹ 7s²'],
    [112,'Cn','Copernicium',285,7,12,'tm','II','[Rn] 5f¹⁴ 6d¹⁰ 7s²'],
    [113,'Nh','Nihonium',286,7,13,'pt','I, III','[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p¹'],
    [114,'Fl','Flerovium',289,7,14,'pt','II, IV','[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p²'],
    [115,'Mc','Moscovium',290,7,15,'pt','I, III','[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p³'],
    [116,'Lv','Livermorium',293,7,16,'pt','II','[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p⁴'],
    [117,'Ts','Tennessine',294,7,17,'hl','I','[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p⁵'],
    [118,'Og','Oganesson',294,7,18,'ng','0','[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p⁶'],
  ]);

  const _lazyFormulaCache = new Map();

  function stripAccentsSimple(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();
  }

  async function loadFormulaSubjectList(subject) {
    const key = String(subject || 'math');
    if (_lazyFormulaCache.has(key)) return _lazyFormulaCache.get(key);
    const validSubjects = ['math', 'finance', 'physics', 'chemistry'];
    if (validSubjects.includes(key) && typeof fetch === 'function') {
      try {
        const res = await fetch(`./modules/casio/formulas/${key}.json`, { cache: 'default' });
        if (res && res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) {
            _lazyFormulaCache.set(key, data);
            return data;
          }
        }
      } catch (_eLoad) {}
    }
    const fallback = (FORMULA_LIBRARY[key] || []).map((item, idx) => ({
      id: `${key}_fb_${idx}`,
      chapter: item.level || 'Tổng hợp',
      latex: '',
      ...item,
      searchIndex: stripAccentsSimple(`${item.title} ${item.level} ${item.formula} ${item.desc}`),
    }));
    _lazyFormulaCache.set(key, fallback);
    return fallback;
  }

  // ==========================================================================
  // 5. HỘP THOẠI CARD GRID THƯ VIỆN 340+ CÔNG THỨC & BẢNG TUẦN HOÀN (118 NGUYÊN TỐ)
  // ==========================================================================
  function openFormulaAndPeriodicModal({ initialTab = 'math', onInsert = null } = {}) {
    injectCalESStyles();
    document.getElementById('modal-v210-casio-library')?.remove();
    const modal = document.createElement('div');
    modal.id = 'modal-v210-casio-library';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('data-at-id', 'modal-v210-casio-library');
    modal.className = 'fixed inset-0 z-[10055] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4';

    let activeTab = initialTab || 'math';
    let levelFilter = 'ALL';
    let chapterFilter = 'ALL';
    let searchQuery = '';
    let selectedZ = 11; // Na mặc định minh họa đẹp
    let activeObserver = null;
    const MAX_LIVE_KATEX = 20;

    const disconnectObserver = () => {
      try { activeObserver?.disconnect?.(); } catch (_eObs) {}
      activeObserver = null;
    };
    const close = () => {
      disconnectObserver();
      modal.remove();
    };

    const renderBody = async () => {
      const host = modal.querySelector('#cales-lib-body');
      if (!host) return;
      disconnectObserver();

      if (activeTab === 'periodic') {
        const q = searchQuery.trim().toLowerCase();
        const selectedEl = PERIODIC_ELEMENTS.find((e) => e[0] === selectedZ) || PERIODIC_ELEMENTS[0];
        const sCat = CAT_META[selectedEl[6]] || CAT_META.nm;

        // Dựng lưới chuẩn 7 chu kỳ + hàng trống + họ Lantan (8) + Actini (9)
        const cellMap = new Map();
        PERIODIC_ELEMENTS.forEach((el) => {
          cellMap.set(`${el[4]}_${el[5]}`, el);
        });

        const gridCells = [];
        for (let r = 1; r <= 9; r += 1) {
          for (let c = 1; c <= 18; c += 1) {
            const el = cellMap.get(`${r}_${c}`);
            if (!el) {
              if (r === 6 && c === 3) {
                gridCells.push(`<div class="rounded-lg border border-fuchsia-500/40 bg-fuchsia-950/30 text-[10px] text-fuchsia-200 flex items-center justify-center font-bold">57–71</div>`);
              } else if (r === 7 && c === 3) {
                gridCells.push(`<div class="rounded-lg border border-pink-500/40 bg-pink-950/30 text-[10px] text-pink-200 flex items-center justify-center font-bold">89–103</div>`);
              } else {
                gridCells.push(`<div></div>`);
              }
              continue;
            }
            const cat = CAT_META[el[6]] || CAT_META.nm;
            const match =
              !q ||
              String(el[0]) === q ||
              el[1].toLowerCase().includes(q) ||
              el[2].toLowerCase().includes(q);
            const isSel = el[0] === selectedZ;
            gridCells.push(`
              <button type="button" data-cales-el-z="${el[0]}" style="background:${cat.bg};border-color:${isSel ? '#fbbf24' : cat.border};color:${cat.text};opacity:${match ? '1' : '0.22'};${isSel ? 'box-shadow:0 0 0 2px #fbbf24;' : ''}" class="cales-el-cell">
                <span style="font-size:9px;opacity:0.85;align-self:flex-start;">${el[0]}</span>
                <span style="font-size:14px;font-weight:800;line-height:1;">${esc(el[1])}</span>
                <span style="font-size:8.5px;opacity:0.9;">${el[3]}</span>
              </button>
            `);
          }
        }

        host.innerHTML = `
          <div class="space-y-3">
            <div class="flex flex-wrap items-center gap-2">
              <input id="inp-cales-periodic-search" type="text" value="${esc(searchQuery)}" placeholder="${esc(tr('Tìm nguyên tố theo tên, ký hiệu (Na, Fe, O) hoặc số hiệu Z...'))}" class="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-zinc-700 bg-zinc-950 text-xs text-zinc-100" />
              <span class="text-[11px] text-zinc-400 font-bold">🧬 118 ${esc(tr('nguyên tố chuẩn GDPT mới'))}</span>
            </div>

            <div id="cales-periodic-detail-card" class="p-3.5 rounded-2xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style="background:${sCat.bg};border-color:${sCat.border};color:${sCat.text};">
              <div class="flex items-start sm:items-center gap-3 w-full sm:w-auto sm:flex-1 min-w-0">
                <div class="w-14 h-14 rounded-xl bg-black/35 border border-white/25 flex flex-col items-center justify-center shrink-0">
                  <span class="text-[10px] font-bold opacity-85">Z = ${selectedEl[0]}</span>
                  <span class="text-2xl font-black leading-none">${esc(selectedEl[1])}</span>
                </div>
                <div class="flex-1 min-w-0 space-y-1">
                  <div class="text-sm font-extrabold leading-snug break-words">${esc(selectedEl[2])} · <span class="opacity-90">${esc(tr(sCat.label))}</span></div>
                  <div class="text-xs leading-relaxed"><strong>M = ${selectedEl[3]}</strong> g/mol · ${esc(tr('Hóa trị'))}: <strong>${esc(selectedEl[7])}</strong> · ${esc(tr('Cấu hình e'))}: <code>${esc(selectedEl[8])}</code></div>
                  <div class="text-[11px] opacity-90">${esc(tr('Chu kỳ'))} ${selectedEl[4] > 7 ? (selectedEl[4] === 8 ? 6 : 7) : selectedEl[4]} · ${esc(tr('Nhóm cột'))} ${selectedEl[5]}</div>
                </div>
              </div>
              <button type="button" id="btn-cales-insert-mass" class="w-full sm:w-auto px-3.5 py-2.5 min-h-[40px] rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-extrabold text-xs cursor-pointer shadow shrink-0 text-center">
                ➕ ${esc(tr('Chèn M ='))} ${selectedEl[3]} ${esc(tr('vào máy tính'))}
              </button>
            </div>

            <div class="flex flex-wrap gap-1.5 text-[10px]">
              ${Object.values(CAT_META)
                .map((m) => `<span class="px-2 py-0.5 rounded-full font-bold border" style="background:${m.bg};border-color:${m.border};color:${m.text};">${esc(tr(m.label))}</span>`)
                .join('')}
            </div>

            <div class="w-full overflow-x-auto pb-2 rounded-xl border border-zinc-800 bg-zinc-950/85 p-2">
              <div class="cales-ptable-grid">${gridCells.join('')}</div>
            </div>
          </div>
        `;

        host.querySelector('#inp-cales-periodic-search')?.addEventListener('input', (ev) => {
          searchQuery = ev.target.value;
          renderBody();
          const inp = host.querySelector('#inp-cales-periodic-search');
          if (inp) { inp.focus(); inp.setSelectionRange(searchQuery.length, searchQuery.length); }
        });
        host.querySelectorAll('[data-cales-el-z]').forEach((btn) => {
          btn.addEventListener('click', () => {
            selectedZ = Number(btn.getAttribute('data-cales-el-z')) || 1;
            renderBody();
          });
        });
        host.querySelector('#btn-cales-insert-mass')?.addEventListener('click', () => {
          if (typeof onInsert === 'function') onInsert(String(selectedEl[3]));
          close();
        });
        return;
      }

      // Tabs: Toán (100) / Toán Tài Chính (40) / Vật Lý (100) / Hóa Học (100) — Tải lười JSON + Ảo hóa KaTeX <= 20 thẻ
      const renderTabId = activeTab;
      if (!_lazyFormulaCache.has(renderTabId)) {
        host.innerHTML = `<div class="p-8 text-center text-xs font-bold text-emerald-300">⏳ ${esc(tr('Đang nạp danh sách công thức...'))}</div>`;
      }
      const list = await loadFormulaSubjectList(renderTabId);
      if (activeTab !== renderTabId || !modal.isConnected) return;

      const levelOrder = ['Tiểu học', 'THCS', 'THPT', 'Đại học'];
      const presentLevels = Array.from(new Set(list.map((f) => f.level))).sort(
        (a, b) => (levelOrder.indexOf(a) === -1 ? 99 : levelOrder.indexOf(a)) - (levelOrder.indexOf(b) === -1 ? 99 : levelOrder.indexOf(b))
      );
      const levels = ['ALL', ...presentLevels];
      const chapters = ['ALL', ...Array.from(new Set(list.filter((f) => levelFilter === 'ALL' || f.level === levelFilter).map((f) => f.chapter || 'Tổng hợp')))];
      if (!chapters.includes(chapterFilter)) chapterFilter = 'ALL';

      const normQuery = stripAccentsSimple(searchQuery).trim();
      const qTokens = normQuery ? normQuery.split(/\s+/).filter(Boolean) : [];
      const filtered = list.filter((f) => {
        if (levelFilter !== 'ALL' && f.level !== levelFilter) return false;
        if (chapterFilter !== 'ALL' && (f.chapter || 'Tổng hợp') !== chapterFilter) return false;
        if (qTokens.length > 0) {
          const hay = f.searchIndex || stripAccentsSimple(`${f.title} ${f.chapter} ${f.formula} ${f.desc}`);
          for (const tk of qTokens) {
            if (!hay.includes(tk)) return false;
          }
        }
        return true;
      });

      const financeQuickCalcHtml =
        activeTab === 'finance'
          ? `
        <div class="p-3.5 rounded-2xl border border-amber-400/50 bg-amber-950/20 space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-extrabold text-amber-300">🧮 ${esc(tr('Tính Nhanh Tài Chính Chuẩn Độ Chính Xác Cao (NPV · IRR · Black-Scholes)'))}</span>
            <span class="text-[10.5px] text-amber-200/80">${esc(tr('Khớp chuẩn bảng tính Excel ≥ 6 chữ số'))}</span>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
            <div class="p-2.5 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-1.5">
              <div class="font-bold text-emerald-300 text-[11px]">📈 ${esc(tr('NPV & IRR chuỗi dòng tiền (cách nhau dấu phẩy)'))}</div>
              <div class="flex flex-wrap gap-1.5">
                <input id="inp-fin-cfs" type="text" value="-1000, 300, 350, 400, 450" placeholder="-1000, 300, 350, 400" class="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-xs text-white font-monoCode" />
                <input id="inp-fin-rate" type="number" step="0.5" value="10" class="w-20 px-2 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-xs text-white font-monoCode" title="r (%)" />
                <button type="button" id="btn-fin-solve-npv-irr" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer">${esc(tr('Tính'))}</button>
              </div>
              <div id="out-fin-npv-irr" class="text-[11px] font-monoCode text-amber-200 min-h-[18px]"></div>
            </div>
            <div class="p-2.5 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-1.5">
              <div class="font-bold text-sky-300 text-[11px]">📊 ${esc(tr('Quyền chọn Black-Scholes'))} (S, K, T, r%, σ%)</div>
              <div class="flex flex-wrap gap-1.5">
                <input id="inp-fin-bs" type="text" value="100, 100, 1, 5, 20" placeholder="S, K, T, r%, sigma%" class="flex-1 min-w-[150px] px-2.5 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-xs text-white font-monoCode" />
                <button type="button" id="btn-fin-solve-bs" class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer">${esc(tr('Tính'))}</button>
              </div>
              <div id="out-fin-bs" class="text-[11px] font-monoCode text-sky-200 min-h-[18px]"></div>
            </div>
          </div>
        </div>`
          : '';

      host.innerHTML = `
        <div class="space-y-3">
          ${financeQuickCalcHtml}

          <div class="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
            <input
              id="inp-cales-formula-search"
              type="text"
              value="${esc(searchQuery)}"
              placeholder="${esc(tr('Tìm nhanh công thức không cần dấu (VD: tich phan, dong tien, irr, nernst, pitago)...'))}"
              class="flex-1 min-w-[200px] px-3 py-2 min-h-[38px] rounded-xl border border-zinc-700 bg-zinc-900 text-xs text-zinc-100 focus:outline-none focus:border-emerald-400"
            />
            <select id="sel-cales-chapter-filter" class="px-3 py-2 min-h-[38px] rounded-xl border border-zinc-700 bg-zinc-900 text-xs font-bold text-zinc-100">
              ${chapters
                .map(
                  (ch) =>
                    `<option value="${esc(ch)}" ${chapterFilter === ch ? 'selected' : ''}>${
                      ch === 'ALL' ? esc(tr('Tất cả chủ đề')) : esc(tr(ch))
                    }</option>`
                )
                .join('')}
            </select>
            <span class="px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-[11px] font-bold text-emerald-300 self-start sm:self-center shrink-0">
              ${filtered.length} / ${list.length} ${esc(tr('công thức'))}
            </span>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            ${levels
              .map(
                (lv) => `
              <button type="button" data-cales-lv="${esc(lv)}" class="px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-bold cursor-pointer border transition ${
                levelFilter === lv
                  ? 'border-emerald-400 bg-emerald-600 text-white shadow'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-emerald-500/60'
              }">${lv === 'ALL' ? esc(tr('Tất cả cấp học')) : esc(tr(lv))}</button>`
              )
              .join('')}
          </div>

          ${
            filtered.length === 0
              ? `<div class="p-6 text-center rounded-2xl border border-zinc-800 bg-zinc-900/60 text-xs text-zinc-400">${esc(tr('Không tìm thấy công thức khớp từ khóa — thử gõ ngắn hơn nhé!'))}</div>`
              : `<div id="cales-formula-cards-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            ${filtered
              .map(
                (item, idx) => `
              <div class="p-3.5 rounded-2xl border border-zinc-800 bg-zinc-900/90 hover:border-emerald-500/60 transition flex flex-col justify-between gap-2.5">
                <div class="space-y-1.5">
                  <div class="flex flex-wrap items-center justify-between gap-1.5">
                    <span class="text-xs font-extrabold text-emerald-300 leading-snug">${esc(tr(item.title))}</span>
                    <span class="px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/50 text-indigo-200 text-[10px] font-bold shrink-0">${esc(tr(item.level))}</span>
                  </div>
                  ${item.chapter ? `<div class="text-[10px] font-bold text-sky-300/90">📂 ${esc(tr(item.chapter))}</div>` : ''}
                  <div
                    class="cales-formula-math-box px-2.5 py-2 rounded-xl bg-zinc-950 border border-emerald-500/30 font-monoCode text-xs sm:text-sm font-extrabold text-amber-200 break-words select-text overflow-x-auto"
                    data-latex="${esc(item.latex || '')}"
                    data-plain="${esc(item.formula)}"
                  >${esc(item.formula)}</div>
                  <p class="text-[11px] text-zinc-400 leading-relaxed">${esc(tr(item.desc))}</p>
                </div>
                ${
                  item.insert
                    ? `<button type="button" data-cales-ins-idx="${idx}" class="w-full px-3 py-2 min-h-[36px] rounded-xl bg-emerald-600/85 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer transition">➕ ${esc(tr('Chèn vào máy tính'))}</button>`
                    : ''
                }
              </div>`
              )
              .join('')}
          </div>`
          }
        </div>
      `;

      // Ảo hóa KaTeX qua IntersectionObserver — chỉ dựng tối đa <= 20 thẻ sống trong khung nhìn!
      if (global.katex && typeof IntersectionObserver !== 'undefined') {
        const liveKatexSet = new Set();
        activeObserver = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              const box = entry.target;
              const tex = box.getAttribute('data-latex') || '';
              if (!tex) continue;
              if (entry.isIntersecting) {
                if (!liveKatexSet.has(box)) {
                  if (liveKatexSet.size >= MAX_LIVE_KATEX) {
                    const oldest = liveKatexSet.values().next().value;
                    if (oldest) {
                      oldest.textContent = oldest.getAttribute('data-plain') || '';
                      liveKatexSet.delete(oldest);
                    }
                  }
                  try {
                    global.katex.render(tex, box, { throwOnError: false, displayMode: false });
                    liveKatexSet.add(box);
                  } catch (_eKx) {}
                }
              } else if (liveKatexSet.has(box)) {
                box.textContent = box.getAttribute('data-plain') || '';
                liveKatexSet.delete(box);
              }
            }
          },
          { root: host, rootMargin: '120px 0px', threshold: 0.01 }
        );
        host.querySelectorAll('.cales-formula-math-box[data-latex]').forEach((el) => {
          if (el.getAttribute('data-latex')) activeObserver.observe(el);
        });
      }

      const searchInp = host.querySelector('#inp-cales-formula-search');
      searchInp?.addEventListener('input', (ev) => {
        searchQuery = ev.target.value;
        renderBody().then(() => {
          const nextInp = host.querySelector('#inp-cales-formula-search');
          if (nextInp) {
            nextInp.focus();
            nextInp.setSelectionRange(searchQuery.length, searchQuery.length);
          }
        });
      });

      host.querySelector('#sel-cales-chapter-filter')?.addEventListener('change', (ev) => {
        chapterFilter = ev.target.value || 'ALL';
        renderBody();
      });

      host.querySelectorAll('[data-cales-lv]').forEach((b) => {
        b.addEventListener('click', () => {
          levelFilter = b.getAttribute('data-cales-lv') || 'ALL';
          chapterFilter = 'ALL';
          renderBody();
        });
      });

      host.querySelectorAll('[data-cales-ins-idx]').forEach((b) => {
        b.addEventListener('click', () => {
          const item = filtered[Number(b.getAttribute('data-cales-ins-idx'))];
          if (item?.insert && typeof onInsert === 'function') {
            onInsert(item.insert);
          }
          close();
        });
      });

      // Bộ tính nhanh Tài Chính (NPV/IRR & Black-Scholes)
      host.querySelector('#btn-fin-solve-npv-irr')?.addEventListener('click', () => {
        const solver = NS.financialMathSolver;
        const outEl = host.querySelector('#out-fin-npv-irr');
        if (!solver || !outEl) return;
        const cfs = String(host.querySelector('#inp-fin-cfs')?.value || '')
          .split(/[,;\s]+/)
          .map((x) => Number(x.trim()))
          .filter((x) => Number.isFinite(x));
        const rPct = Number(host.querySelector('#inp-fin-rate')?.value || 10) / 100;
        const npv = solver.calcNPV(rPct, cfs);
        const irr = solver.calcIRR(cfs);
        outEl.textContent = `NPV(${(rPct * 100).toFixed(1)}%) = ${Number.isFinite(npv) ? npv.toFixed(4) : '—'} · IRR = ${Number.isFinite(irr) ? (irr * 100).toFixed(4) + '%' : '—'}`;
      });
      host.querySelector('#btn-fin-solve-bs')?.addEventListener('click', () => {
        const solver = NS.financialMathSolver;
        const outEl = host.querySelector('#out-fin-bs');
        if (!solver || !outEl) return;
        const nums = String(host.querySelector('#inp-fin-bs')?.value || '')
          .split(/[,;\s]+/)
          .map((x) => Number(x.trim()));
        if (nums.length < 5 || nums.some((x) => !Number.isFinite(x))) {
          outEl.textContent = tr('Nhập đủ 5 số: S, K, T (năm), r (%), σ (%)');
          return;
        }
        const bs = solver.calcBlackScholes(nums[0], nums[1], nums[2], nums[3] / 100, nums[4] / 100);
        outEl.textContent = `Call = ${bs.call.toFixed(4)} · Put = ${bs.put.toFixed(4)} (d₁=${bs.d1.toFixed(3)}, d₂=${bs.d2.toFixed(3)})`;
      });
    };

    const renderShell = () => {
      const tabs = [
        { id: 'math', label: '📐 Toán học (100)' },
        { id: 'finance', label: '💰 Toán Tài Chính (40)' },
        { id: 'physics', label: '⚡ Vật lý (100)' },
        { id: 'chemistry', label: '🧪 Hóa học (100)' },
        { id: 'periodic', label: '🧬 Bảng Tuần Hoàn (118)' },
      ];
      modal.innerHTML = `
        <div class="w-full max-w-5xl max-h-[92dvh] rounded-2xl border-2 border-emerald-500/50 bg-zinc-950 text-zinc-100 shadow-2xl flex flex-col overflow-hidden" style="background-color:#09090b;">
          <div class="px-4 py-3 border-b border-zinc-800 bg-zinc-900/95 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div class="font-extrabold text-sm text-emerald-300">📚 ${esc(tr('Thư Viện 340+ Công Thức Toán · Tài Chính · Lý · Hóa & Bảng Tuần Hoàn'))}</div>
            <button type="button" id="btn-cales-lib-close" data-at-id="btn-cales-lib-close" class="px-3.5 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer shrink-0">✕ ${esc(tr('Đóng'))}</button>
          </div>
          <div class="px-4 pt-3 pb-2 border-b border-zinc-800/80 bg-zinc-950 flex flex-wrap gap-1.5 shrink-0">
            ${tabs
              .map(
                (tb) => `
              <button type="button" data-cales-tab="${tb.id}" class="px-3 py-2 min-h-[38px] rounded-xl text-xs font-extrabold cursor-pointer border transition ${
                activeTab === tb.id
                  ? 'border-emerald-400 bg-emerald-600 text-white shadow'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-emerald-500/50'
              }">${esc(tr(tb.label))}</button>`
              )
              .join('')}
          </div>
          <div id="cales-lib-body" class="p-4 overflow-y-auto flex-1 min-h-0"></div>
        </div>
      `;
      modal.querySelector('#btn-cales-lib-close')?.addEventListener('click', close);
      modal.querySelectorAll('[data-cales-tab]').forEach((tb) => {
        tb.addEventListener('click', () => {
          activeTab = tb.getAttribute('data-cales-tab') || 'math';
          levelFilter = 'ALL';
          chapterFilter = 'ALL';
          searchQuery = '';
          renderShell();
        });
      });
      renderBody();
    };

    modal.addEventListener('click', (ev) => {
      if (ev.target === modal) close();
    });
    document.body.appendChild(modal);
    renderShell();
  }

  // ==========================================================================
  // 6. HỘP THOẠI ĐỔI MÀU GIAO DIỆN MÁY TÍNH
  // ==========================================================================
  function openThemePickerModal(chassisEl) {
    document.getElementById('modal-v210-casio-theme')?.remove();
    const curId = getSavedThemeId();
    const modal = document.createElement('div');
    modal.id = 'modal-v210-casio-theme';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.className = 'fixed inset-0 z-[10055] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3';
    modal.innerHTML = `
      <div class="w-full max-w-md rounded-2xl border border-emerald-500/50 bg-zinc-950 text-zinc-100 shadow-2xl overflow-hidden">
        <div class="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-2">
          <div class="font-extrabold text-sm text-emerald-300">🎨 ${esc(tr('Đổi Màu Giao Diện Máy Tính'))}</div>
          <button type="button" id="btn-cales-theme-close" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer">✕ ${esc(tr('Đóng'))}</button>
        </div>
        <div class="p-4 grid grid-cols-1 gap-2">
          ${CASIO_THEMES.map(
            (t) => `
            <button type="button" data-cales-pick-theme="${t.id}" class="p-3 rounded-xl border text-left flex items-center justify-between gap-3 cursor-pointer transition ${
              curId === t.id ? 'border-emerald-400 bg-emerald-950/40' : 'border-zinc-800 bg-zinc-900/90 hover:border-emerald-500/50'
            }">
              <div class="flex items-center gap-3 min-w-0">
                <span class="w-8 h-8 rounded-lg border border-white/25 shrink-0" style="background:${t.chassisBg};"></span>
                <span class="w-6 h-6 rounded-md border border-black/30 shrink-0" style="background:${t.lcdBg};"></span>
                <span class="text-xs font-bold text-zinc-100">${esc(tr(t.name))}</span>
              </div>
              ${curId === t.id ? `<span class="text-[11px] font-extrabold text-emerald-300 shrink-0">✅ ${esc(tr('Đang dùng'))}</span>` : ''}
            </button>`
          ).join('')}
        </div>
      </div>
    `;
    const close = () => modal.remove();
    modal.querySelector('#btn-cales-theme-close')?.addEventListener('click', close);
    modal.addEventListener('click', (ev) => { if (ev.target === modal) close(); });
    modal.querySelectorAll('[data-cales-pick-theme]').forEach((b) => {
      b.addEventListener('click', () => {
        const tid = b.getAttribute('data-cales-pick-theme');
        applyThemeToChassis(chassisEl, tid);
        close();
      });
    });
    document.body.appendChild(modal);
  }

  NS.casioCalES = Object.freeze({
    CASIO_THEMES,
    FORMULA_LIBRARY,
    PERIODIC_ELEMENTS,
    loadFormulaSubjectList,
    getSavedThemeId,
    applyThemeToChassis,
    renderExpr2D,
    renderResult2D,
    openFormulaAndPeriodicModal,
    openThemePickerModal,
    injectCalESStyles,
  });
})(typeof window !== 'undefined' ? window : globalThis);
