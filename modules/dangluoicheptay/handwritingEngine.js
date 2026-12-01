/**
 * ============================================================================
 * ✍️ ĐĂNGLƯỜICHÉPTAY — HANDWRITING & REALISTIC SCAN ENGINE (100% CLIENT-SIDE)
 * ============================================================================
 * Chuyển văn bản đánh máy + bảng biểu + highlight + gạch sửa thành các trang
 * chữ viết tay siêu tự nhiên (Human Jitter PRNG, Baseline Grid Lock, Hand-drawn
 * Rough Tables, Nạp Font .TTF/.OTF/.WOFF2 riêng lưu IndexedDB, giả lập ánh sáng,
 * bóng gáy vở, độ ngả giấy & bộ lọc scan CamScanner) và xuất PDF nhiều trang.
 * ============================================================================
 */
(function initDangLuoiChepTayEngine(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  // --------------------------------------------------------------------------
  // 1. KHO FONT CHỮ VIẾT TAY TIẾNG VIỆT + INDEXEDDB LƯU FONT RIÊNG CỦA NGƯỜI DÙNG
  // --------------------------------------------------------------------------
  const BUILTIN_FONTS = [
    { id: 'patrick', family: 'Patrick Hand', label: 'Bút bi tròn rõ ràng (Patrick Hand · Chuẩn vở đại học)', googleSpec: 'Patrick+Hand' },
    { id: 'mali', family: 'Mali', label: 'Nét chữ học sinh dễ thương (Mali · Tự nhiên)', googleSpec: 'Mali:ital,wght@0,400;0,600;1,400' },
    { id: 'dancing', family: 'Dancing Script', label: 'Nét nghiêng mềm mại (Dancing Script · Chữ đẹp)', googleSpec: 'Dancing+Script:wght@400;600;700' },
    { id: 'kalam', family: 'Kalam', label: 'Nét tốc ký ghi chép nhanh (Kalam · Năng động)', googleSpec: 'Kalam:wght@400;700' },
    { id: 'caveat', family: 'Caveat', label: 'Nét bút phóng khoáng (Caveat · Ghi chú nhanh)', googleSpec: 'Caveat:wght@400;600;700' },
    { id: 'charm', family: 'Charm', label: 'Nét bút máy thanh đậm (Charm · Cổ điển)', googleSpec: 'Charm:wght@400;700' },
    { id: 'sriracha', family: 'Sriracha', label: 'Nét bút dạ đậm rõ (Sriracha · Tiêu đề nổi bật)', googleSpec: 'Sriracha' },
  ];

  const FONT_DB_NAME = 'NoirDangLuoiFontsV1';
  const FONT_STORE = 'custom_fonts';
  let fontDbPromise = null;
  let googleFontsLoaded = false;

  function ensureBuiltinHandwritingFontsLoaded() {
    if (googleFontsLoaded || typeof document === 'undefined') return;
    googleFontsLoaded = true;
    if (document.getElementById('mod54-handwriting-gfonts')) return;
    const fams = BUILTIN_FONTS.map((f) => `family=${f.googleSpec}`).join('&');
    const link = document.createElement('link');
    link.id = 'mod54-handwriting-gfonts';
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?${fams}&display=swap`;
    document.head?.appendChild(link);
  }

  function openFontDb() {
    if (fontDbPromise) return fontDbPromise;
    if (typeof global.indexedDB === 'undefined') return Promise.resolve(null);
    fontDbPromise = new Promise((resolve) => {
      try {
        const req = global.indexedDB.open(FONT_DB_NAME, 1);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(FONT_STORE)) {
            db.createObjectStore(FONT_STORE, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_e) {
        resolve(null);
      }
    });
    return fontDbPromise;
  }

  const registeredCustomFaces = new Set();
  const parsedOpentypeFonts = new Map();

  function getOssHub() {
    return global.NoirOssHub || NS.ossHub || null;
  }

  function getHandwritingOssStatus() {
    const hub = getOssHub();
    const check = (id, fn) => ({
      id,
      installed: Boolean(hub?.isInstalled?.(id)),
      loaded: Boolean(fn()),
    });
    return {
      perfect_freehand: check('perfect_freehand', () => typeof (global.PerfectFreehand?.getStroke || global.getStroke) === 'function'),
      opentype_js: check('opentype_js', () => typeof global.opentype?.parse === 'function'),
      opencv_js: check('opencv_js', () => Boolean(global.cv && typeof global.cv.Mat === 'function')),
    };
  }

  async function ensureFreehandLoaded() {
    const existing = global.PerfectFreehand?.getStroke || global.getStroke;
    if (typeof existing === 'function') return existing;
    const hub = getOssHub();
    if (hub?.ensureLoaded && hub.isInstalled?.('perfect_freehand')) {
      try {
        await hub.ensureLoaded('perfect_freehand');
      } catch (_e) {}
    }
    const after = global.PerfectFreehand?.getStroke || global.getStroke;
    return typeof after === 'function' ? after : null;
  }

  async function ensureOpentypeLoaded() {
    if (typeof global.opentype?.parse === 'function') return global.opentype;
    const hub = getOssHub();
    if (hub?.ensureLoaded && hub.isInstalled?.('opentype_js')) {
      try {
        await hub.ensureLoaded('opentype_js');
      } catch (_e) {}
    }
    return typeof global.opentype?.parse === 'function' ? global.opentype : null;
  }

  /**
   * Phân tích tệp font .TTF/.OTF bằng opentype.js (nếu đã nạp) hoặc đọc bảng header SFNT cơ bản
   * để lấy cấu trúc glyph, chiều cao dòng, ascender/descender & kerning.
   */
  async function analyzeCustomFontBuffer(arrayBuffer, familyKey = '') {
    if (!arrayBuffer || !arrayBuffer.byteLength) return null;
    const ot = await ensureOpentypeLoaded();
    if (ot && typeof ot.parse === 'function') {
      try {
        const fontObj = ot.parse(arrayBuffer.slice(0));
        if (familyKey) parsedOpentypeFonts.set(familyKey, fontObj);
        const unitsPerEm = Number(fontObj.unitsPerEm || 1000);
        const ascender = Number(fontObj.ascender || Math.round(unitsPerEm * 0.8));
        const descender = Number(fontObj.descender || -Math.round(unitsPerEm * 0.2));
        const glyphCount = Number(fontObj.glyphs?.length || 0);
        const viGlyph = fontObj.charToGlyph?.('ệ') || fontObj.charToGlyph?.('ơ');
        const hasVietnameseDiacritics = Boolean(viGlyph && viGlyph.index > 0);
        const gA = fontObj.charToGlyph?.('A');
        const gV = fontObj.charToGlyph?.('V');
        const sampleKerning = gA && gV && typeof fontObj.getKerningValue === 'function' ? fontObj.getKerningValue(gA, gV) : 0;
        return {
          engineUsed: 'opentype.js (Vector Glyph + Kerning)',
          familyName: fontObj.names?.fontFamily?.en || familyKey || 'CustomFont',
          unitsPerEm,
          ascender,
          descender,
          lineHeightRatio: Number(((ascender - descender) / Math.max(1, unitsPerEm)).toFixed(2)),
          glyphCount,
          hasVietnameseDiacritics,
          sampleKerning,
          vectorJitterReady: true,
        };
      } catch (_eOt) {}
    }
    // Fallback nhẹ: đọc SFNT signature (TTF/OTF/WOFF2) mà không cần tải thư viện ngoài
    const dv = new DataView(arrayBuffer.slice(0, Math.min(32, arrayBuffer.byteLength)));
    const tag = dv.byteLength >= 4 ? dv.getUint32(0, false) : 0;
    const fmt = tag === 0x774f4632 ? 'WOFF2' : tag === 0x774f4646 ? 'WOFF' : tag === 0x4f54544f ? 'OTF' : 'TTF';
    return {
      engineUsed: `FontFace Native (${fmt})`,
      familyName: familyKey || 'CustomFont',
      unitsPerEm: 1000,
      ascender: 800,
      descender: -200,
      lineHeightRatio: 1.0,
      glyphCount: 0,
      hasVietnameseDiacritics: true,
      sampleKerning: 0,
      vectorJitterReady: false,
    };
  }

  async function registerFontFaceFromBuffer(familyName, arrayBuffer) {
    if (registeredCustomFaces.has(familyName)) return true;
    if (typeof global.FontFace !== 'function' || !global.document?.fonts) return false;
    const face = new global.FontFace(familyName, arrayBuffer.slice(0));
    const loaded = await face.load();
    global.document.fonts.add(loaded);
    registeredCustomFaces.add(familyName);
    analyzeCustomFontBuffer(arrayBuffer, familyName).catch(() => {});
    return true;
  }

  const customFontVault = {
    async listFonts() {
      const db = await openFontDb();
      if (!db) return [];
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(FONT_STORE, 'readonly');
          const req = tx.objectStore(FONT_STORE).getAll();
          req.onsuccess = async () => {
            const list = Array.isArray(req.result) ? req.result : [];
            for (const item of list) {
              if (item?.family && item?.buffer) {
                try { await registerFontFaceFromBuffer(item.family, item.buffer); } catch (_e) {}
              }
            }
            resolve(list);
          };
          req.onerror = () => resolve([]);
        } catch (_e) {
          resolve([]);
        }
      });
    },

    async addFontFile(file) {
      if (!file) throw new Error('Chưa chọn tệp font.');
      const cleanBase = String(file.name || 'MyHandwriting').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9À-ỹ _-]/g, '').trim() || 'MyHandwriting';
      const id = `cf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const family = `DangLuoiCustom_${id}`;
      const buffer = await file.arrayBuffer();
      await registerFontFaceFromBuffer(family, buffer);
      const fontMetrics = await analyzeCustomFontBuffer(buffer, family);
      const record = { id, family, label: `✨ Font riêng: ${cleanBase}`, fileName: file.name, buffer, fontMetrics, createdAt: Date.now() };
      const db = await openFontDb();
      if (db) {
        await new Promise((resolve) => {
          try {
            const tx = db.transaction(FONT_STORE, 'readwrite');
            tx.objectStore(FONT_STORE).put(record);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
          } catch (_e) {
            resolve();
          }
        });
      }
      return record;
    },

    async deleteFont(id) {
      const db = await openFontDb();
      if (!db) return true;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(FONT_STORE, 'readwrite');
          tx.objectStore(FONT_STORE).delete(id);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (_e) {
          resolve(false);
        }
      });
    },
  };

  // --------------------------------------------------------------------------
  // 2. BỘ SINH NGẪU NHIÊN ĐỒNG NHẤT (MULBERRY32 PRNG) CHO HUMAN JITTER ENGINE
  // --------------------------------------------------------------------------
  function createPrng(seed) {
    let a = (Number(seed) >>> 0) || 20261129;
    return function next() {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function signedRand(rng) {
    return rng() * 2 - 1;
  }

  // --------------------------------------------------------------------------
  // 3. CẤU HÌNH MẶC ĐỊNH & DANH MỤC GIẤY / MỰC / SCAN PRESETS
  // --------------------------------------------------------------------------
  const PAPER_TYPES = [
    { id: 'lined_notebook', label: 'Vở kẻ ngang học sinh (Lề đỏ)' },
    { id: 'grid_4', label: 'Vở ô ly 4 ô (Campus / Hồng Hà)' },
    { id: 'grid_5', label: 'Vở ô ly 5 ô (Toán / Kỹ thuật)' },
    { id: 'exam_paper', label: 'Giấy thi / Giấy kiểm tra có khung phách' },
    { id: 'dot_grid', label: 'Sổ chấm Dot-Grid (Bullet Journal)' },
    { id: 'plain_a4', label: 'Giấy A4 trắng trơn' },
    { id: 'vintage_cream', label: 'Giấy cổ điển ngà vàng' },
  ];

  const INK_PRESETS = [
    { id: 'tl_blue', label: 'Bút bi Xanh Thiên Long', hex: '#1b3fa0' },
    { id: 'navy_ink', label: 'Bút máy Xanh Đen', hex: '#142654' },
    { id: 'purple_school', label: 'Mực Tím học sinh', hex: '#5b21b6' },
    { id: 'black_ball', label: 'Bút bi Đen chuẩn', hex: '#1c1c21' },
    { id: 'pencil', label: 'Bút chì 2B', hex: '#4b5563' },
    { id: 'red_pen', label: 'Bút Đỏ chấm bài', hex: '#b91c1c' },
  ];

  const SCAN_MODES = [
    { id: 'camera_raw', label: '📸 Ảnh chụp điện thoại tự nhiên (Ánh đèn + vân giấy)' },
    { id: 'camscanner_magic', label: '✨ Giả lập vừa scan CamScanner (Magic Color)' },
    { id: 'camscanner_bw', label: '🖤 Giả lập bản Photo / Scan Đen Trắng (B&W)' },
    { id: 'clean_digital', label: '📄 Sạch gọn kỹ thuật số (Không bóng / không nhiễu)' },
  ];

  const PEN_STYLES = Object.freeze([
    { id: 'ballpoint', label: '🖊️ Bút bi chuẩn (Nét tròn đều, thanh gọn)', thinning: 0.25, smoothing: 0.55, streamline: 0.5, alphaBase: 0.91 },
    { id: 'fountain', label: '🖋️ Bút máy thanh đậm (perfect-freehand áp lực rõ)', thinning: 0.72, smoothing: 0.65, streamline: 0.55, alphaBase: 0.94 },
    { id: 'gel', label: '✒️ Bút gel đậm mượt (Mực dày, vuốt cuối mềm)', thinning: 0.42, smoothing: 0.6, streamline: 0.45, alphaBase: 0.96 },
    { id: 'pencil', label: '✏️ Bút chì 2B (Nét hạt mờ mềm tự nhiên)', thinning: 0.35, smoothing: 0.4, streamline: 0.35, alphaBase: 0.78 },
  ]);

  const DEFAULT_CONFIG = Object.freeze({
    fontFamily: 'Patrick Hand',
    penStyle: 'ballpoint',
    useOpentypeVectorJitter: true,
    useSampleProfile: true,
    sampleProfile: null, // { inkHex, slantDeg, strokeThickness, lineSpacingHint, recommendedFontFamily, cleanInkPreviewUrl, mode, glyphSprites, signatureStampDataUrl }
    applySignatureStamp: false,
    fontSize: 30, // px trên khổ A4 1240x1754
    penThickness: 1.0, // 0.6..2.2
    inkColor: '#1b3fa0',
    headingInkColor: '#b91c1c',
    useSeparateHeadingInk: true,
    highlighterColor: '#fef08a',
    paperType: 'lined_notebook',
    paperWarmth: 18, // 0 (trắng tinh) .. 100 (vàng ngà cổ)
    lineOpacity: 42, // 10..90%
    lineSpacing: 46, // px giữa 2 dòng kẻ
    baselineOffset: -5, // dịch cao độ chữ bám khít dòng kẻ
    marginLeft: 135,
    marginRight: 78,
    marginTop: 145,
    marginBottom: 110,
    jitterIntensity: 55, // 0..100% độ tự nhiên tay người
    roughTableLines: true,
    autoMistakeStrike: false,
    showHandPageNumbers: true,
    scanMode: 'camera_raw',
    lightingStrength: 36, // 0..100% ánh sáng đèn bàn chiếu chéo
    spineShadow: 38, // 0..100% bóng cong mép gáy vở
    pageSkewDeg: 0.45, // 0..1.5 độ nghiêng nhẹ khi chụp
    cameraGrain: 22, // 0..80% nhiễu hạt camera
    deskBorder: false, // viền mặt bàn nhẹ xung quanh tờ giấy
    seed: 20261129,
    examHeaderTitle: 'BÀI KIỂM TRA / BÀI TẬP CÁ NHÂN',
    examStudentName: '',
  });

  // --------------------------------------------------------------------------
  // 4. PERFECT-FREEHAND BIẾN THIÊN ÁP LỰC + VẼ NÉT BÚT RUN TAY & GIẤY VỞ
  // --------------------------------------------------------------------------
  function getFreehandStrokePolygon(points, opts = {}) {
    const penPreset = PEN_STYLES.find((p) => p.id === opts.penStyle) || PEN_STYLES[0];
    const size = Math.max(1.2, Number(opts.size) || 2.6);
    const getStrokeFn = global.PerfectFreehand?.getStroke || global.getStroke;
    if (typeof getStrokeFn === 'function') {
      try {
        const poly = getStrokeFn(points, {
          size,
          thinning: opts.thinning ?? penPreset.thinning,
          smoothing: opts.smoothing ?? penPreset.smoothing,
          streamline: opts.streamline ?? penPreset.streamline,
          simulatePressure: opts.simulatePressure !== false,
          start: { taper: size * 1.4, cap: true },
          end: { taper: size * 1.8, cap: true },
        });
        if (Array.isArray(poly) && poly.length >= 3) {
          return { polygon: poly, engineUsed: 'perfect-freehand (MIT)' };
        }
      } catch (_ePf) {}
    }
    // Fallback toán học biến thiên áp lực đầu-cuối (ribbon polygon mượt giống perfect-freehand)
    if (!Array.isArray(points) || points.length < 2) {
      return { polygon: [], engineUsed: 'Noir Freehand Ribbon Fallback' };
    }
    const leftPts = [];
    const rightPts = [];
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const p = points[i];
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(n - 1, i + 1)];
      const dx = next[0] - prev[0];
      const dy = next[1] - prev[1];
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const t = i / Math.max(1, n - 1);
      // Biến thiên áp lực mảnh dần ở đầu & cuối nét
      const taper = Math.sin(Math.PI * Math.pow(t, 0.85));
      const pressure = p[2] !== undefined ? Number(p[2]) : (0.35 + 0.65 * taper);
      const halfW = Math.max(0.35, size * 0.5 * (1 - penPreset.thinning * 0.55 + penPreset.thinning * pressure));
      leftPts.push([p[0] + nx * halfW, p[1] + ny * halfW]);
      rightPts.push([p[0] - nx * halfW, p[1] - ny * halfW]);
    }
    return {
      polygon: [...leftPts, ...rightPts.reverse()],
      engineUsed: 'Noir Freehand Ribbon Fallback',
    };
  }

  function fillFreehandPolygon(ctx, polygon, fillStyle) {
    if (!polygon || polygon.length < 3) return;
    ctx.save();
    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    ctx.moveTo(polygon[0][0], polygon[0][1]);
    for (let i = 1; i < polygon.length; i++) {
      const prev = polygon[i - 1];
      const cur = polygon[i];
      ctx.quadraticCurveTo(prev[0], prev[1], (prev[0] + cur[0]) * 0.5, (prev[1] + cur[1]) * 0.5);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawRoughLine(ctx, x1, y1, x2, y2, rng, roughness = 1.6, penStyle = 'ballpoint') {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(3, Math.min(28, Math.round(dist / 28)));
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const rAmp = i === 0 || i === steps ? roughness * 0.45 : roughness;
      const px = x1 + (x2 - x1) * t + signedRand(rng) * rAmp;
      const py = y1 + (y2 - y1) * t + signedRand(rng) * rAmp;
      const pressure = 0.45 + 0.55 * Math.sin(Math.PI * t);
      pts.push([px, py, pressure]);
    }
    const strokeRes = getFreehandStrokePolygon(pts, {
      size: Math.max(1.5, Number(ctx.lineWidth || 1.6) * 1.35),
      penStyle,
    });
    if (strokeRes.polygon.length >= 3) {
      fillFreehandPolygon(ctx, strokeRes.polygon, ctx.strokeStyle || '#1b3fa0');
      return;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  }

  // --------------------------------------------------------------------------
  // 4B. PHÂN TÍCH ẢNH MẪU CHỮ VIẾT TAY (PNG/JPG/WEBP/PDF) — TÁCH NỀN, ĐO NGHIÊNG,
  //     ĐỘ DÀY NÉT, MÀU MỰC, CẮT Ô BẢNG CHỮ MẪU & TÁCH CHỮ KÝ (OPENCV + CANVAS)
  // --------------------------------------------------------------------------
  function rgbToHex(r, g, b) {
    const c = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    return `#${c(r)}${c(g)}${c(b)}`;
  }

  async function resolveSampleImageToCanvas(inputSource, signal) {
    if (signal?.aborted) throw new Error('USER_CANCELLED');
    if (inputSource instanceof HTMLCanvasElement) return inputSource;

    const scamCore = global.NoirDangScammerCore || NS.dangScammerCore;
    if (typeof File !== 'undefined' && inputSource instanceof File) {
      if (/\.pdf$/i.test(inputSource.name) || inputSource.type === 'application/pdf') {
        if (!scamCore?.renderPdfBytesToPageCanvases) {
          throw new Error('Không tìm thấy bộ đọc PDF.js để tách trang mẫu PDF.');
        }
        const bytes = new Uint8Array(await inputSource.arrayBuffer());
        if (signal?.aborted) throw new Error('USER_CANCELLED');
        const pages = await scamCore.renderPdfBytesToPageCanvases(bytes, { scale: 2.0, maxPages: 1 });
        if (!pages.length) throw new Error('Tệp PDF mẫu không có trang nào.');
        return pages[0];
      }
      const dataUrl = await new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result || ''));
        fr.onerror = () => reject(new Error('Không đọc được tệp ảnh mẫu.'));
        fr.readAsDataURL(inputSource);
      });
      inputSource = dataUrl;
    }

    if (typeof inputSource === 'string') {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Không tải được ảnh mẫu chữ viết tay.'));
        el.src = inputSource;
      });
      if (signal?.aborted) throw new Error('USER_CANCELLED');
      const nw = img.naturalWidth || img.width || 600;
      const nh = img.naturalHeight || img.height || 400;
      const sc = Math.min(1, 1400 / Math.max(nw, nh));
      const cv = document.createElement('canvas');
      cv.width = Math.max(48, Math.round(nw * sc));
      cv.height = Math.max(48, Math.round(nh * sc));
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      return cv;
    }

    if (inputSource && inputSource.width && inputSource.height) {
      const cv = document.createElement('canvas');
      cv.width = inputSource.width;
      cv.height = inputSource.height;
      cv.getContext('2d').drawImage(inputSource, 0, 0);
      return cv;
    }

    throw new Error('Định dạng ảnh mẫu chữ viết tay không hợp lệ.');
  }

  /**
   * Tách sạch nền giấy & phân tích phong cách chữ viết tay từ ảnh chụp trang vở / bảng chữ mẫu / chữ ký.
   * Hỗ trợ 3 chế độ: 'style_transfer' | 'glyph_grid' | 'signature_stamp'.
   */
  async function analyzeHandwritingSampleImage(inputSource, opts = {}) {
    const signal = opts.signal || null;
    const mode = opts.mode || 'style_transfer';
    const charset = String(opts.charset || 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789');
    if (signal?.aborted) throw new Error('USER_CANCELLED');

    const srcCv = await resolveSampleImageToCanvas(inputSource, signal);
    const W = srcCv.width;
    const H = srcCv.height;
    const sctx = srcCv.getContext('2d', { willReadFrequently: true });
    const srcImg = sctx.getImageData(0, 0, W, H);
    const d = srcImg.data;

    // Bước 1: Tách ngưỡng thích nghi (OpenCV.js adaptiveThreshold nếu đã cài, hoặc Integral-Image Sauvola nội bộ!)
    let segmentationEngine = 'Adaptive Local-Mean Threshold (Canvas)';
    const inkMask = new Uint8Array(W * H);

    const hub = getOssHub();
    if (!global.cv && hub?.isInstalled?.('opencv_js')) {
      try { await hub.ensureLoaded('opencv_js'); } catch (_eCv) {}
    }

    let usedOpenCv = false;
    if (global.cv && typeof global.cv.Mat === 'function' && typeof global.cv.adaptiveThreshold === 'function') {
      try {
        const cv = global.cv;
        const srcMat = cv.imread(srcCv);
        const gray = new cv.Mat();
        const bin = new cv.Mat();
        try {
          cv.cvtColor(srcMat, gray, cv.COLOR_RGBA2GRAY);
          cv.adaptiveThreshold(gray, bin, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY_INV, 25, 14);
          const bd = bin.data;
          for (let i = 0; i < inkMask.length; i++) {
            inkMask[i] = bd[i] > 127 ? 1 : 0;
          }
          usedOpenCv = true;
          segmentationEngine = 'OpenCV.js AdaptiveThreshold (Cụm 3 OSS)';
        } finally {
          srcMat.delete();
          gray.delete();
          bin.delete();
        }
      } catch (_eCvRun) {}
    }

    if (!usedOpenCv) {
      // Integral image để tính ngưỡng sáng cục bộ O(1) cực nhanh trên mọi thiết bị
      const gray = new Float32Array(W * H);
      const integral = new Float64Array((W + 1) * (H + 1));
      for (let y = 0; y < H; y++) {
        let rowSum = 0;
        for (let x = 0; x < W; x++) {
          const p = (y * W + x) * 4;
          const lum = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
          gray[y * W + x] = lum;
          rowSum += lum;
          integral[(y + 1) * (W + 1) + (x + 1)] = integral[y * (W + 1) + (x + 1)] + rowSum;
        }
      }
      const winR = Math.max(8, Math.min(24, Math.round(Math.min(W, H) * 0.03)));
      for (let y = 0; y < H; y++) {
        const y0 = Math.max(0, y - winR);
        const y1 = Math.min(H - 1, y + winR);
        for (let x = 0; x < W; x++) {
          const x0 = Math.max(0, x - winR);
          const x1 = Math.min(W - 1, x + winR);
          const area = (x1 - x0 + 1) * (y1 - y0 + 1);
          const sum =
            integral[(y1 + 1) * (W + 1) + (x1 + 1)] -
            integral[y0 * (W + 1) + (x1 + 1)] -
            integral[(y1 + 1) * (W + 1) + x0] +
            integral[y0 * (W + 1) + x0];
          const localMean = sum / Math.max(1, area);
          const lum = gray[y * W + x];
          if (lum < localMean - 18 && lum < 215) {
            inkMask[y * W + x] = 1;
          }
        }
      }
    }

    if (signal?.aborted) throw new Error('USER_CANCELLED');

    // Bước 2: Dựng ảnh tách nền sạch (transparent PNG) & thống kê màu mực, độ dày nét, độ nghiêng
    const cleanCv = document.createElement('canvas');
    cleanCv.width = W;
    cleanCv.height = H;
    const cctx = cleanCv.getContext('2d');
    const cleanImg = cctx.createImageData(W, H);
    const cd = cleanImg.data;

    let inkCount = 0;
    let boundaryCount = 0;
    let sumR = 0, sumG = 0, sumB = 0;
    let minX = W, maxX = 0, minY = H, maxY = 0;
    const rowProj = new Uint32Array(H);

    // Đo độ nghiêng trung bình bằng gradient trên mặt nạ mực
    let slantSinSum = 0;
    let slantCosSum = 0;
    let slantSamples = 0;

    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const idx = y * W + x;
        if (!inkMask[idx]) continue;
        const p = idx * 4;
        const r = d[p], g = d[p + 1], b = d[p + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const alpha = Math.max(85, Math.min(255, Math.round((235 - lum) * 1.45)));
        cd[p] = r;
        cd[p + 1] = g;
        cd[p + 2] = b;
        cd[p + 3] = alpha;

        inkCount++;
        sumR += r;
        sumG += g;
        sumB += b;
        rowProj[y]++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        const isEdge = !inkMask[idx - 1] || !inkMask[idx + 1] || !inkMask[idx - W] || !inkMask[idx + W];
        if (isEdge) {
          boundaryCount++;
          // Sobel trên inkMask để ước lượng góc nghiêng nét dọc (slant)
          const gx =
            inkMask[idx - W + 1] + 2 * inkMask[idx + 1] + inkMask[idx + W + 1] -
            (inkMask[idx - W - 1] + 2 * inkMask[idx - 1] + inkMask[idx + W - 1]);
          const gy =
            inkMask[idx + W - 1] + 2 * inkMask[idx + W] + inkMask[idx + W + 1] -
            (inkMask[idx - W - 1] + 2 * inkMask[idx - W] + inkMask[idx - W + 1]);
          if (Math.abs(gx) > 0.5 && Math.abs(gx) >= Math.abs(gy) * 0.6) {
            // Tiếp tuyến dọc có hướng (-gy, gx) -> góc nghiêng so với trục thẳng đứng
            const strokeAngle = Math.atan2(-gy, gx);
            if (Math.abs(strokeAngle) < 0.65) {
              slantSinSum += Math.sin(strokeAngle);
              slantCosSum += Math.cos(strokeAngle);
              slantSamples++;
            }
          }
        }
      }
    }
    cctx.putImageData(cleanImg, 0, 0);

    const avgR = inkCount > 0 ? Math.min(180, Math.round(sumR / inkCount)) : 27;
    const avgG = inkCount > 0 ? Math.min(180, Math.round(sumG / inkCount)) : 63;
    const avgB = inkCount > 0 ? Math.min(200, Math.round(sumB / inkCount)) : 160;
    const inkHex = rgbToHex(avgR, avgG, avgB);

    const rawSlantRad = slantSamples > 20 ? Math.atan2(slantSinSum, slantCosSum) : 0.05;
    const slantDeg = Number(Math.max(-18, Math.min(22, (rawSlantRad * 180) / Math.PI)).toFixed(1));

    // Độ dày nét ước lượng từ tỷ lệ diện tích / chu vi mực
    const strokeRadiusPx = boundaryCount > 0 ? (inkCount / boundaryCount) : 1.8;
    const strokeThickness = Number(Math.max(0.7, Math.min(2.0, strokeRadiusPx * 0.52)).toFixed(2));

    // Ước lượng chiều cao dòng chữ từ rowProj
    let activeBands = 0;
    let inBand = false;
    let totalBandH = 0;
    const rowThresh = Math.max(3, Math.round(W * 0.008));
    for (let y = 0; y < H; y++) {
      if (rowProj[y] >= rowThresh) {
        if (!inBand) {
          inBand = true;
          activeBands++;
        }
        totalBandH++;
      } else {
        inBand = false;
      }
    }
    const avgBandH = activeBands > 0 ? totalBandH / activeBands : 28;
    const recommendedLineSpacing = Math.max(36, Math.min(60, Math.round(avgBandH * 1.55)));
    const recommendedFontSize = Math.max(22, Math.min(40, Math.round(recommendedLineSpacing * 0.66)));

    // Chọn font nền tiếng Việt gần nhất với đặc trưng ảnh mẫu
    let recommendedFontFamily = 'Patrick Hand';
    let recommendedPenStyle = 'ballpoint';
    if (slantDeg >= 8) {
      recommendedFontFamily = strokeThickness > 1.25 ? 'Charm' : 'Dancing Script';
      recommendedPenStyle = 'fountain';
    } else if (strokeThickness >= 1.45) {
      recommendedFontFamily = 'Sriracha';
      recommendedPenStyle = 'gel';
    } else if (slantDeg >= 3) {
      recommendedFontFamily = 'Kalam';
      recommendedPenStyle = 'ballpoint';
    } else if (strokeThickness <= 0.92) {
      recommendedFontFamily = 'Mali';
      recommendedPenStyle = 'pencil';
    }

    // Cắt gọn vùng có mực cho bản xem trước & chữ ký
    const cropW = Math.max(16, (maxX > minX ? maxX - minX + 12 : W));
    const cropH = Math.max(16, (maxY > minY ? maxY - minY + 12 : H));
    const trimCv = document.createElement('canvas');
    trimCv.width = Math.min(W, cropW);
    trimCv.height = Math.min(H, cropH);
    trimCv.getContext('2d').drawImage(
      cleanCv,
      Math.max(0, minX - 6),
      Math.max(0, minY - 6),
      trimCv.width,
      trimCv.height,
      0,
      0,
      trimCv.width,
      trimCv.height
    );
    const cleanInkPreviewUrl = trimCv.toDataURL('image/png');

    // Bước 3 (Chế độ glyph_grid): Cắt từng ô ký tự từ bảng mẫu A-Z / 0-9 thành sprite chữ viết tay thật
    const glyphSprites = {};
    let extractedGlyphCount = 0;
    if (mode === 'glyph_grid' && inkCount > 0) {
      const cols = Math.max(2, Math.min(12, Number(opts.gridCols) || 6));
      const rows = Math.max(1, Math.min(10, Number(opts.gridRows) || Math.ceil(charset.length / cols)));
      const cellW = trimCv.width / cols;
      const cellH = trimCv.height / rows;
      for (let idx = 0; idx < charset.length; idx++) {
        const ch = charset[idx];
        const r = Math.floor(idx / cols);
        const c = idx % cols;
        if (r >= rows) break;
        const gx = Math.floor(c * cellW + cellW * 0.08);
        const gy = Math.floor(r * cellH + cellH * 0.08);
        const gw = Math.max(8, Math.floor(cellW * 0.84));
        const gh = Math.max(8, Math.floor(cellH * 0.84));
        const cellCv = document.createElement('canvas');
        cellCv.width = gw;
        cellCv.height = gh;
        const gctx = cellCv.getContext('2d', { willReadFrequently: true });
        gctx.drawImage(trimCv, gx, gy, gw, gh, 0, 0, gw, gh);
        const gImg = gctx.getImageData(0, 0, gw, gh).data;
        let nonEmpty = 0;
        for (let k = 3; k < gImg.length; k += 4) if (gImg[k] > 50) nonEmpty++;
        if (nonEmpty >= 8) {
          glyphSprites[ch] = cellCv;
          glyphSprites[ch.toLowerCase()] = cellCv;
          extractedGlyphCount++;
        }
      }
    }

    return {
      mode,
      segmentationEngine,
      inkPixelCount: inkCount,
      inkHex,
      slantDeg,
      strokeThickness,
      recommendedLineSpacing,
      recommendedFontSize,
      recommendedFontFamily,
      recommendedPenStyle,
      cleanInkPreviewUrl,
      signatureStampDataUrl: mode === 'signature_stamp' ? cleanInkPreviewUrl : null,
      glyphSprites: extractedGlyphCount > 0 ? glyphSprites : null,
      extractedGlyphCount,
      analyzedAt: Date.now(),
    };
  }

  function hexToRgb(hex) {
    const h = String(hex || '#1b3fa0').replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
    return {
      r: parseInt(full.slice(0, 2), 16) || 27,
      g: parseInt(full.slice(2, 4), 16) || 63,
      b: parseInt(full.slice(4, 6), 16) || 160,
    };
  }

  function drawPaperBackground(ctx, W, H, cfg, pageIndex, rng) {
    // 1. Nền giấy theo độ ngả vàng (paperWarmth 0..100)
    const wFrac = Math.max(0, Math.min(1, (cfg.paperType === 'vintage_cream' ? Math.max(60, cfg.paperWarmth) : cfg.paperWarmth) / 100));
    const baseR = Math.round(253 - wFrac * 12);
    const baseG = Math.round(253 - wFrac * 21);
    const baseB = Math.round(252 - wFrac * 44);
    ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    ctx.fillRect(0, 0, W, H);

    // 2. Sợi vân giấy cực mịn (paper fibers)
    ctx.save();
    ctx.fillStyle = `rgba(120, 105, 85, ${0.02 + wFrac * 0.03})`;
    for (let i = 0; i < 420; i++) {
      const fx = rng() * W;
      const fy = rng() * H;
      ctx.fillRect(fx, fy, 1 + rng() * 3, 1);
    }
    ctx.restore();

    const lineAlpha = Math.max(0.08, Math.min(0.9, (Number(cfg.lineOpacity) || 42) / 100));
    const step = Math.max(28, Number(cfg.lineSpacing) || 46);
    const topStart = Math.max(60, Number(cfg.marginTop) || 145);
    const botLimit = H - Math.max(40, Number(cfg.marginBottom) || 110);

    ctx.save();
    if (cfg.paperType === 'lined_notebook' || cfg.paperType === 'exam_paper') {
      ctx.strokeStyle = `rgba(96, 150, 215, ${lineAlpha * 0.65})`;
      ctx.lineWidth = 1.25;
      for (let y = topStart; y <= botLimit; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      // Đường lề đỏ đôi (truyền thống vở học sinh / giấy thi)
      const redX = Math.max(50, (Number(cfg.marginLeft) || 135) - 22);
      ctx.strokeStyle = `rgba(220, 68, 82, ${lineAlpha * 0.72})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(redX, 0);
      ctx.lineTo(redX, H);
      ctx.stroke();
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(redX - 5, 0);
      ctx.lineTo(redX - 5, H);
      ctx.stroke();

      // Khung phách đầu trang giấy thi cho trang 1
      if (cfg.paperType === 'exam_paper' && pageIndex === 0) {
        ctx.strokeStyle = `rgba(51, 65, 85, ${Math.min(0.85, lineAlpha + 0.25)})`;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(42, 34, W - 84, 86);
        ctx.beginPath();
        ctx.moveTo(W - 220, 34);
        ctx.lineTo(W - 220, 120);
        ctx.stroke();
        ctx.fillStyle = `rgba(30, 41, 59, ${Math.min(0.88, lineAlpha + 0.3)})`;
        ctx.font = '700 20px "Be Vietnam Pro", system-ui, sans-serif';
        ctx.fillText(String(cfg.examHeaderTitle || 'GIẤY KIỂM TRA').slice(0, 48), 58, 66);
        ctx.font = '500 17px "Be Vietnam Pro", system-ui, sans-serif';
        ctx.fillText(`Họ và tên: ${cfg.examStudentName || '................................................'}   Lớp: ................`, 58, 102);
        ctx.fillText('Điểm', W - 145, 62);
      }
    } else if (cfg.paperType === 'grid_4' || cfg.paperType === 'grid_5') {
      const subDiv = cfg.paperType === 'grid_5' ? 5 : 4;
      const cell = step;
      const sub = cell / subDiv;
      // Đường nhỏ mờ bên trong ô ly
      ctx.strokeStyle = `rgba(110, 175, 225, ${lineAlpha * 0.28})`;
      ctx.lineWidth = 0.75;
      for (let y = topStart; y <= botLimit; y += sub) {
        ctx.beginPath(); ctx.moveTo(46, y); ctx.lineTo(W - 46, y); ctx.stroke();
      }
      for (let x = 46; x <= W - 46; x += sub) {
        ctx.beginPath(); ctx.moveTo(x, topStart); ctx.lineTo(x, botLimit); ctx.stroke();
      }
      // Đường ô ly chính đậm hơn
      ctx.strokeStyle = `rgba(74, 144, 210, ${lineAlpha * 0.68})`;
      ctx.lineWidth = 1.25;
      for (let y = topStart; y <= botLimit; y += cell) {
        ctx.beginPath(); ctx.moveTo(46, y); ctx.lineTo(W - 46, y); ctx.stroke();
      }
      for (let x = 46; x <= W - 46; x += cell) {
        ctx.beginPath(); ctx.moveTo(x, topStart); ctx.lineTo(x, botLimit); ctx.stroke();
      }
      // Lề đỏ dọc
      const redX = Math.max(50, (Number(cfg.marginLeft) || 135) - 18);
      ctx.strokeStyle = `rgba(220, 68, 82, ${lineAlpha * 0.65})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(redX, 0); ctx.lineTo(redX, H); ctx.stroke();
    } else if (cfg.paperType === 'dot_grid') {
      ctx.fillStyle = `rgba(100, 116, 139, ${lineAlpha * 0.7})`;
      for (let y = topStart; y <= botLimit; y += step) {
        for (let x = 64; x <= W - 64; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // 5. PHÂN TÍCH VĂN BẢN THÀNH KHỐI (ĐOẠN · TIÊU ĐỀ · BẢNG MARKDOWN · HIGHLIGHT · GẠCH XÓA)
  // --------------------------------------------------------------------------
  function parseContentToBlocks(rawText) {
    const lines = String(rawText || '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    let i = 0;
    while (i < lines.length) {
      const ln = lines[i];
      const trimmed = ln.trim();
      // Nhận diện bảng Markdown | A | B |
      if (trimmed.includes('|') && trimmed.replace(/[^|]/g, '').length >= 2) {
        const tableRows = [];
        while (i < lines.length && lines[i].trim().includes('|')) {
          const t = lines[i].trim();
          if (!/^\|?[\s:|-]+\|?$/.test(t)) {
            const cells = t.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
            if (cells.length) tableRows.push(cells);
          }
          i += 1;
        }
        if (tableRows.length) {
          blocks.push({ type: 'table', rows: tableRows });
          continue;
        }
      }
      if (!trimmed) {
        blocks.push({ type: 'blank' });
      } else if (/^#{1,3}\s+/.test(trimmed)) {
        const level = (trimmed.match(/^(#+)/)?.[1] || '#').length;
        blocks.push({ type: 'heading', level, text: trimmed.replace(/^#{1,3}\s+/, '').trim() });
      } else if (/^[-*•]\s+/.test(trimmed)) {
        blocks.push({ type: 'bullet', text: trimmed.replace(/^[-*•]\s+/, '').trim() });
      } else {
        blocks.push({ type: 'paragraph', text: ln });
      }
      i += 1;
    }
    return blocks;
  }

  /**
   * Tách 1 dòng văn bản thành các phân đoạn có định dạng nội tuyến:
   * - ==highlight== (bút dạ quang)
   * - ~~strike~~ (gạch xóa tay)
   * - **bold** (viết đậm hơn)
   */
  function tokenizeInlineRuns(text) {
    const str = String(text || '');
    const tokens = [];
    const re = /(==[^=\n]+==|~~[^~\n]+~~|\*\*[^*\n]+\*\*)/g;
    let last = 0;
    let m;
    while ((m = re.exec(str)) !== null) {
      if (m.index > last) {
        tokens.push({ text: str.slice(last, m.index), highlight: false, strike: false, bold: false });
      }
      const seg = m[0];
      if (seg.startsWith('==')) tokens.push({ text: seg.slice(2, -2), highlight: true, strike: false, bold: false });
      else if (seg.startsWith('~~')) tokens.push({ text: seg.slice(2, -2), highlight: false, strike: true, bold: false });
      else if (seg.startsWith('**')) tokens.push({ text: seg.slice(2, -2), highlight: false, strike: false, bold: true });
      last = m.index + seg.length;
    }
    if (last < str.length) {
      tokens.push({ text: str.slice(last), highlight: false, strike: false, bold: false });
    }
    return tokens.length ? tokens : [{ text: str, highlight: false, strike: false, bold: false }];
  }

  // --------------------------------------------------------------------------
  // 6. VẼ TỪNG KÝ TỰ VIẾT TAY VỚI HUMAN JITTER ENGINE + OPENTYPE.JS VECTOR
  //    + ÁP PHONG CÁCH ẢNH MẪU CHỮ VIẾT TAY (KHÔNG VỠ DẤU TIẾNG VIỆT!)
  // --------------------------------------------------------------------------
  function drawOpentypeJitteredWord(ctx, word, fontObj, fontSize, jitter, rng, inkStyle) {
    if (!fontObj || typeof fontObj.getPath !== 'function') return false;
    try {
      const path = fontObj.getPath(word, 0, 0, fontSize, { kerning: true });
      if (!path?.commands?.length) return false;
      const amp = Math.max(0.15, fontSize * 0.014 * jitter);
      ctx.beginPath();
      for (const cmd of path.commands) {
        const jx = () => signedRand(rng) * amp;
        const jy = () => signedRand(rng) * amp;
        if (cmd.type === 'M') ctx.moveTo(cmd.x + jx(), cmd.y + jy());
        else if (cmd.type === 'L') ctx.lineTo(cmd.x + jx(), cmd.y + jy());
        else if (cmd.type === 'Q') ctx.quadraticCurveTo(cmd.x1 + jx(), cmd.y1 + jy(), cmd.x + jx(), cmd.y + jy());
        else if (cmd.type === 'C') ctx.bezierCurveTo(cmd.x1 + jx(), cmd.y1 + jy(), cmd.x2 + jx(), cmd.y2 + jy(), cmd.x + jx(), cmd.y + jy());
        else if (cmd.type === 'Z') ctx.closePath();
      }
      ctx.fillStyle = inkStyle;
      ctx.fill();
      return true;
    } catch (_eOtDraw) {
      return false;
    }
  }

  function drawHandwrittenRun(ctx, runText, startX, baselineY, opts, rng) {
    const {
      fontFamily,
      fontSize,
      inkHex,
      penThickness,
      penStyle = 'ballpoint',
      jitter,
      highlight,
      highlighterColor,
      strike,
      bold,
      sampleProfile = null,
      useSampleProfile = true,
      useOpentypeVectorJitter = true,
    } = opts;

    const activeSample = useSampleProfile && sampleProfile ? sampleProfile : null;
    const slantRad = activeSample?.slantDeg ? (Number(activeSample.slantDeg) * Math.PI) / 180 : 0;
    const shearX = slantRad ? -Math.tan(Math.max(-0.35, Math.min(0.42, slantRad))) : 0;
    const penPreset = PEN_STYLES.find((p) => p.id === penStyle) || PEN_STYLES[0];
    const parsedOtFont = useOpentypeVectorJitter ? parsedOpentypeFonts.get(fontFamily) : null;

    const rgb = hexToRgb(inkHex);
    const weight = bold ? 700 : 400;
    ctx.font = `${weight} ${fontSize}px "${fontFamily}", "Patrick Hand", cursive, sans-serif`;

    // Tách theo TỪ (giữ nguyên cụm chữ + dấu tiếng Việt liền khối, nhưng vẫn rung nhẹ từng từ & từng cụm chữ!)
    const parts = String(runText || '').split(/(\s+)/);
    let x = startX;

    // Vẽ vệt bút dạ quang trước nếu là ==highlight==
    if (highlight && runText.trim()) {
      const totalW = ctx.measureText(runText).width;
      ctx.save();
      ctx.globalAlpha = 0.48;
      ctx.fillStyle = highlighterColor || '#fef08a';
      const hTop = baselineY - fontSize * 0.82 + signedRand(rng) * 1.5;
      const hH = fontSize * 0.96;
      ctx.beginPath();
      ctx.moveTo(x - 3, hTop + signedRand(rng) * 2);
      ctx.lineTo(x + totalW + 5, hTop + signedRand(rng) * 2);
      ctx.lineTo(x + totalW + 3, hTop + hH + signedRand(rng) * 2);
      ctx.lineTo(x - 4, hTop + hH + signedRand(rng) * 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    const lineStartX = x;
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        const spW = ctx.measureText(part).width * (1 + signedRand(rng) * 0.14 * jitter);
        x += spW;
        continue;
      }
      // Vẽ từng từ với jitter siêu tự nhiên (bảo toàn 100% dấu tiếng Việt ghép Unicode NFC)
      const wordNfc = part.normalize('NFC');
      const szScale = 1 + signedRand(rng) * 0.038 * jitter;
      const wordSize = fontSize * szScale;
      const dy = signedRand(rng) * 2.1 * jitter;
      const rot = (signedRand(rng) * 1.9 * jitter * Math.PI) / 180;
      const inkAlpha = Math.max(0.65, Math.min(0.98, penPreset.alphaBase + signedRand(rng) * 0.11 * jitter));
      const inkFill = `rgba(${rgb.r},${rgb.g},${rgb.b},${inkAlpha.toFixed(2)})`;

      // Nếu người dùng nạp bảng mẫu ký tự (glyph_grid) và toàn bộ ký tự của từ có trong sprite mẫu → vẽ trực tiếp sprite chữ thật!
      const sprites = activeSample?.glyphSprites;
      const canStampSprites =
        sprites &&
        wordNfc.length > 0 &&
        Array.from(wordNfc).every((ch) => Boolean(sprites[ch]));

      ctx.save();
      ctx.translate(x, baselineY + dy);
      ctx.rotate(rot);
      if (shearX) ctx.transform(1, 0, shearX, 1, 0, 0);

      let wWidth = 0;
      if (canStampSprites) {
        let sx = 0;
        for (const ch of Array.from(wordNfc)) {
          const sp = sprites[ch];
          const drawH = wordSize * 1.05;
          const drawW = Math.max(wordSize * 0.45, drawH * (sp.width / Math.max(1, sp.height)));
          ctx.globalAlpha = inkAlpha;
          ctx.drawImage(sp, sx, -drawH * 0.82 + signedRand(rng) * 1.4 * jitter, drawW, drawH);
          sx += drawW * (0.86 + signedRand(rng) * 0.06 * jitter);
        }
        wWidth = sx;
      } else if (parsedOtFont && drawOpentypeJitteredWord(ctx, wordNfc, parsedOtFont, wordSize, jitter, rng, inkFill)) {
        wWidth = parsedOtFont.getAdvanceWidth ? parsedOtFont.getAdvanceWidth(wordNfc, wordSize) : ctx.measureText(wordNfc).width;
      } else {
        ctx.font = `${weight} ${wordSize.toFixed(1)}px "${fontFamily}", "Patrick Hand", cursive, sans-serif`;
        ctx.fillStyle = inkFill;
        ctx.fillText(wordNfc, 0, 0);

        // Mô phỏng độ đậm ngòi bút + hiệu ứng thanh đậm bút máy / bút gel
        const needExtraStroke = penThickness > 1.08 || bold || penStyle === 'fountain' || penStyle === 'gel';
        if (needExtraStroke) {
          const extraPasses = bold || penStyle === 'gel' ? 2 : 1;
          const spread = Math.min(1.5, Math.max(0.35, (penThickness - 0.78) * 0.65));
          ctx.globalAlpha = penStyle === 'fountain' ? 0.62 : 0.48;
          for (let p = 0; p < extraPasses; p++) {
            ctx.fillText(wordNfc, spread * (p === 0 ? 0.55 : -0.35), spread * (penStyle === 'fountain' ? 0.65 : 0.35));
          }
        }
        wWidth = ctx.measureText(wordNfc).width;
      }
      ctx.restore();

      x += wWidth + signedRand(rng) * 1.2 * jitter;
    }

    // Gạch xóa viết tay tự nhiên bằng perfect-freehand nếu có ~~strike~~
    if (strike && runText.trim()) {
      ctx.save();
      ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.85)`;
      ctx.lineWidth = Math.max(1.6, penThickness * 1.6);
      const midY = baselineY - fontSize * 0.32;
      drawRoughLine(ctx, lineStartX - 2, midY + 1, x + 2, midY - 1.5, rng, 2.4, penStyle);
      drawRoughLine(ctx, lineStartX, midY - 3, x, midY + 2.5, rng, 2.0, penStyle);
      ctx.restore();
    }

    return x;
  }

  function wrapTokensIntoLines(ctx, tokens, maxWidth, fontSpec) {
    ctx.font = fontSpec;
    const outLines = [];
    let curRuns = [];
    let curW = 0;

    const pushCurrent = () => {
      outLines.push(curRuns);
      curRuns = [];
      curW = 0;
    };

    for (const tok of tokens) {
      const words = String(tok.text || '').split(/(\s+)/).filter(Boolean);
      for (const w of words) {
        const ww = ctx.measureText(w).width;
        if (curW + ww > maxWidth && curRuns.length > 0 && w.trim()) {
          pushCurrent();
        }
        const prev = curRuns[curRuns.length - 1];
        if (prev && prev.highlight === tok.highlight && prev.strike === tok.strike && prev.bold === tok.bold) {
          prev.text += w;
        } else {
          curRuns.push({ text: w, highlight: tok.highlight, strike: tok.strike, bold: tok.bold });
        }
        curW += ww;
      }
    }
    if (curRuns.length) pushCurrent();
    return outLines.length ? outLines : [[{ text: '', highlight: false, strike: false, bold: false }]];
  }

  // --------------------------------------------------------------------------
  // 7. HẬU KỲ QUANG HỌC: ÁNH SÁNG ĐÈN BÀN · BÓNG GÁY VỞ · NHIỄU CAMERA · NGHIÊNG TRANG · LỌC SCAN
  // --------------------------------------------------------------------------
  function applyScanRealismPass(pageCanvas, cfg, pageIndex, rng) {
    const W = pageCanvas.width;
    const H = pageCanvas.height;
    const mode = cfg.scanMode || 'camera_raw';

    if (mode === 'clean_digital') {
      return pageCanvas;
    }

    const work = document.createElement('canvas');
    work.width = W;
    work.height = H;
    const ctx = work.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(pageCanvas, 0, 0);

    // 1. Ánh sáng chiếu chéo tự nhiên (đèn bàn chiếu từ góc trên-trái xuống dưới-phải)
    const lightAmt = Math.max(0, Math.min(1, (Number(cfg.lightingStrength) || 0) / 100));
    if (lightAmt > 0.02) {
      const grd = ctx.createLinearGradient(0, 0, W, H);
      grd.addColorStop(0, `rgba(255, 252, 238, ${(lightAmt * 0.14).toFixed(3)})`);
      grd.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
      grd.addColorStop(1, `rgba(28, 24, 18, ${(lightAmt * 0.22).toFixed(3)})`);
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, W, H);

      // Vignette 4 góc nhẹ giống ống kính điện thoại
      const rad = ctx.createRadialGradient(W * 0.48, H * 0.45, W * 0.32, W * 0.5, H * 0.5, W * 0.85);
      rad.addColorStop(0, 'rgba(0,0,0,0)');
      rad.addColorStop(1, `rgba(18, 16, 14, ${(lightAmt * 0.18).toFixed(3)})`);
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, W, H);
    }

    // 2. Bóng cong mép gáy vở (Book Spine Shadow bên trái trang lẻ, bên phải trang chẵn)
    const spineAmt = Math.max(0, Math.min(1, (Number(cfg.spineShadow) || 0) / 100));
    if (spineAmt > 0.02) {
      const isRightSide = pageIndex % 2 === 1;
      const gSpan = W * 0.11;
      const g = isRightSide
        ? ctx.createLinearGradient(W, 0, W - gSpan, 0)
        : ctx.createLinearGradient(0, 0, gSpan, 0);
      g.addColorStop(0, `rgba(15, 23, 42, ${(spineAmt * 0.34).toFixed(3)})`);
      g.addColorStop(0.35, `rgba(15, 23, 42, ${(spineAmt * 0.12).toFixed(3)})`);
      g.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(isRightSide ? W - gSpan : 0, 0, gSpan, H);
    }

    // 3. Nhiễu hạt camera siêu mịn (ISO Film Grain)
    const grainAmt = Math.max(0, Math.min(80, Number(cfg.cameraGrain) || 0));
    if (grainAmt > 1) {
      const img = ctx.getImageData(0, 0, W, H);
      const d = img.data;
      const amp = grainAmt * 0.28;
      for (let i = 0; i < d.length; i += 4) {
        const n = (rng() - 0.5) * amp;
        d[i] = Math.max(0, Math.min(255, d[i] + n));
        d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
        d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
      }
      ctx.putImageData(img, 0, 0);
    }

    // 4. Lọc giả lập vừa chạy qua CamScanner Magic Color / B&W (tái sử dụng trực tiếp lõi ĐăngScammer!)
    let filtered = work;
    const scamCore = global.NoirDangScammerCore || NS.dangScammerCore;
    if (scamCore?.applyScannerFilter) {
      if (mode === 'camscanner_magic') {
        filtered = scamCore.applyScannerFilter(work, 'magic_color', { brightness: 4, contrast: 8 });
      } else if (mode === 'camscanner_bw') {
        filtered = scamCore.applyScannerFilter(work, 'bw_sharp', { brightness: 2, contrast: 12 });
      }
    }

    // 5. Nghiêng nhẹ khung trang khi chụp (±pageSkewDeg) + viền nền bàn tùy chọn
    const maxSkew = Math.max(0, Math.min(2.2, Number(cfg.pageSkewDeg) || 0));
    if (maxSkew > 0.04 || cfg.deskBorder) {
      const out = document.createElement('canvas');
      out.width = W;
      out.height = H;
      const octx = out.getContext('2d');
      octx.fillStyle = cfg.deskBorder ? '#2b241d' : '#f4f4f5';
      octx.fillRect(0, 0, W, H);
      const angle = (signedRand(rng) * maxSkew * Math.PI) / 180;
      const padScale = cfg.deskBorder ? 0.94 : 0.988;
      octx.save();
      octx.translate(W / 2, H / 2);
      octx.rotate(angle);
      if (cfg.deskBorder) {
        octx.shadowColor = 'rgba(0,0,0,0.45)';
        octx.shadowBlur = 24;
      }
      octx.drawImage(filtered, (-W * padScale) / 2, (-H * padScale) / 2, W * padScale, H * padScale);
      octx.restore();
      return out;
    }

    return filtered;
  }

  // --------------------------------------------------------------------------
  // 8. ĐỘNG CƠ DÀN TRANG ĐA TỜ (MULTI-PAGE HANDWRITING RENDERER)
  // --------------------------------------------------------------------------
  function renderDocumentPages(rawText, userCfg = {}) {
    ensureBuiltinHandwritingFontsLoaded();
    const cfg = { ...DEFAULT_CONFIG, ...userCfg };
    const W = 1240;
    const H = 1754; // A4 150 DPI sắc nét
    const rng = createPrng(cfg.seed);
    const jitter = Math.max(0, Math.min(1, (Number(cfg.jitterIntensity) || 0) / 100));
    const step = Math.max(28, Number(cfg.lineSpacing) || 46);
    const leftX = Math.max(55, Number(cfg.marginLeft) || 135);
    const rightX = W - Math.max(40, Number(cfg.marginRight) || 78);
    const contentW = Math.max(260, rightX - leftX);
    const topY = Math.max(70, Number(cfg.marginTop) || 145);
    const botY = H - Math.max(50, Number(cfg.marginBottom) || 110);
    const baseOff = Number(cfg.baselineOffset ?? -5);

    const blocks = parseContentToBlocks(rawText || 'Hãy nhập văn bản của bạn vào khung bên trái để biến thành trang viết tay siêu thật!');
    const rawPages = [];

    let curCanvas = null;
    let ctx = null;
    let cursorY = topY;

    const startNewPage = () => {
      const pgIdx = rawPages.length;
      curCanvas = document.createElement('canvas');
      curCanvas.width = W;
      curCanvas.height = H;
      ctx = curCanvas.getContext('2d', { willReadFrequently: true });
      drawPaperBackground(ctx, W, H, cfg, pgIdx, rng);
      rawPages.push(curCanvas);
      cursorY = topY + (cfg.paperType === 'exam_paper' && pgIdx === 0 ? step : 0);
    };

    startNewPage();

    const ensureSpace = (neededH) => {
      if (cursorY + neededH > botY) {
        startNewPage();
      }
    };

    const fontSpecNormal = `400 ${cfg.fontSize}px "${cfg.fontFamily}", "Patrick Hand", cursive, sans-serif`;
    const fontSpecHead = `700 ${Math.round(cfg.fontSize * 1.18)}px "${cfg.fontFamily}", "Patrick Hand", cursive, sans-serif`;

    for (const blk of blocks) {
      if (blk.type === 'blank') {
        cursorY += step;
        if (cursorY > botY) startNewPage();
        continue;
      }

      if (blk.type === 'heading') {
        ensureSpace(step * 1.6);
        const hSize = Math.round(cfg.fontSize * (blk.level === 1 ? 1.2 : 1.1));
        const hInk = cfg.useSeparateHeadingInk ? (cfg.headingInkColor || '#b91c1c') : cfg.inkColor;
        const wrapped = wrapTokensIntoLines(ctx, tokenizeInlineRuns(blk.text), contentW, fontSpecHead);
        for (const lineRuns of wrapped) {
          ensureSpace(step);
          let x = leftX + signedRand(rng) * 3.5 * jitter;
          const base = cursorY + baseOff;
          for (const run of lineRuns) {
            x = drawHandwrittenRun(ctx, run.text, x, base, {
              fontFamily: cfg.fontFamily,
              fontSize: hSize,
              inkHex: hInk,
              penThickness: Math.min(2.2, Number(cfg.penThickness) + 0.35),
              penStyle: cfg.penStyle,
              jitter,
              highlight: run.highlight,
              highlighterColor: cfg.highlighterColor,
              strike: run.strike,
              bold: true,
              sampleProfile: cfg.sampleProfile,
              useSampleProfile: cfg.useSampleProfile,
              useOpentypeVectorJitter: cfg.useOpentypeVectorJitter,
            }, rng);
          }
          // Gạch chân viết tay nhẹ dưới tiêu đề cấp 1
          if (blk.level <= 2) {
            const hRgb = hexToRgb(hInk);
            ctx.save();
            ctx.strokeStyle = `rgba(${hRgb.r},${hRgb.g},${hRgb.b},0.75)`;
            ctx.lineWidth = Math.max(1.5, Number(cfg.penThickness) * 1.4);
            drawRoughLine(ctx, leftX, base + 5, Math.min(rightX, x + 6), base + 6, rng, 1.8);
            ctx.restore();
          }
          cursorY += step;
        }
        continue;
      }

      if (blk.type === 'table') {
        const rows = blk.rows || [];
        if (!rows.length) continue;
        const colCount = Math.max(...rows.map((r) => r.length));
        const colW = contentW / Math.max(1, colCount);
        const cellFontSize = Math.max(18, Math.round(cfg.fontSize * 0.84));
        const cellFontSpec = `400 ${cellFontSize}px "${cfg.fontFamily}", "Patrick Hand", cursive, sans-serif`;
        const tRgb = hexToRgb(cfg.inkColor);

        for (let rIdx = 0; rIdx < rows.length; rIdx++) {
          const row = rows[rIdx];
          const wrappedCells = [];
          let maxLines = 1;
          for (let c = 0; c < colCount; c++) {
            const cellTxt = String(row[c] ?? '');
            const wLines = wrapTokensIntoLines(ctx, tokenizeInlineRuns(cellTxt), Math.max(40, colW - 18), cellFontSpec);
            wrappedCells.push(wLines);
            if (wLines.length > maxLines) maxLines = wLines.length;
          }
          const rowH = Math.max(step, maxLines * step);
          ensureSpace(rowH + 6);
          const rowTop = cursorY - step * 0.72;
          const rowBot = rowTop + rowH;

          // Vẽ khung hàng bảng bằng đường kẻ viết tay run nhẹ (hoặc thẳng nếu tắt roughTableLines)
          ctx.save();
          ctx.strokeStyle = `rgba(${tRgb.r},${tRgb.g},${tRgb.b},0.78)`;
          ctx.lineWidth = Math.max(1.3, Number(cfg.penThickness) * 1.25);
          const rough = cfg.roughTableLines ? 1.65 : 0;
          if (rIdx === 0) drawRoughLine(ctx, leftX, rowTop, rightX, rowTop, rng, rough);
          drawRoughLine(ctx, leftX, rowBot, rightX, rowBot, rng, rough);
          for (let c = 0; c <= colCount; c++) {
            const cx = leftX + c * colW;
            drawRoughLine(ctx, cx, rowTop, cx, rowBot, rng, rough);
          }
          ctx.restore();

          // Viết chữ trong từng ô
          for (let c = 0; c < colCount; c++) {
            const cellLines = wrappedCells[c];
            cellLines.forEach((lRuns, li) => {
              let cx = leftX + c * colW + 9 + signedRand(rng) * 2 * jitter;
              const cy = cursorY + li * step + baseOff;
              for (const run of lRuns) {
                cx = drawHandwrittenRun(ctx, run.text, cx, cy, {
                  fontFamily: cfg.fontFamily,
                  fontSize: cellFontSize,
                  inkHex: rIdx === 0 && cfg.useSeparateHeadingInk ? cfg.headingInkColor : cfg.inkColor,
                  penThickness: Number(cfg.penThickness),
                  jitter,
                  highlight: run.highlight,
                  highlighterColor: cfg.highlighterColor,
                  strike: run.strike,
                  bold: rIdx === 0 || run.bold,
                }, rng);
              }
            });
          }
          cursorY += rowH;
        }
        cursorY += Math.round(step * 0.45);
        continue;
      }

      // Đoạn văn thường hoặc gạch đầu dòng
      const isBullet = blk.type === 'bullet';
      const indent = isBullet ? 26 : 0;
      const wrapped = wrapTokensIntoLines(ctx, tokenizeInlineRuns(blk.text), Math.max(160, contentW - indent), fontSpecNormal);

      wrapped.forEach((lineRuns, li) => {
        ensureSpace(step);
        const lineDrift = signedRand(rng) * 2.2 * jitter;
        const base = cursorY + baseOff + lineDrift;
        let x = leftX + indent + signedRand(rng) * 4 * jitter;

        if (isBullet && li === 0) {
          const bRgb = hexToRgb(cfg.inkColor);
          ctx.save();
          ctx.strokeStyle = `rgba(${bRgb.r},${bRgb.g},${bRgb.b},0.88)`;
          ctx.lineWidth = Math.max(1.8, Number(cfg.penThickness) * 1.5);
          drawRoughLine(ctx, leftX + 6, base - cfg.fontSize * 0.3, leftX + 18, base - cfg.fontSize * 0.28, rng, 1.2);
          ctx.restore();
        }

        // Tùy chọn tự chèn 1 nét gạch sửa tự nhiên nhỏ ở đầu dòng ngẫu nhiên (~4% dòng)
        if (cfg.autoMistakeStrike && !isBullet && li === 0 && rng() < 0.045) {
          x = drawHandwrittenRun(ctx, 'như', x, base, {
            fontFamily: cfg.fontFamily,
            fontSize: cfg.fontSize,
            inkHex: cfg.inkColor,
            penThickness: Number(cfg.penThickness),
            jitter,
            strike: true,
          }, rng) + 10;
        }

        for (const run of lineRuns) {
          x = drawHandwrittenRun(ctx, run.text, x, base, {
            fontFamily: cfg.fontFamily,
            fontSize: cfg.fontSize,
            inkHex: cfg.inkColor,
            penThickness: Number(cfg.penThickness),
            penStyle: cfg.penStyle,
            jitter,
            highlight: run.highlight,
            highlighterColor: cfg.highlighterColor,
            strike: run.strike,
            bold: run.bold,
            sampleProfile: cfg.sampleProfile,
            useSampleProfile: cfg.useSampleProfile,
            useOpentypeVectorJitter: cfg.useOpentypeVectorJitter,
          }, rng);
        }
        cursorY += step;
      });
    }

    // Dán chữ ký / ký hiệu viết tay tách nền lên góc dưới phải trang cuối (nếu người dùng bật)
    if (cfg.applySignatureStamp && cfg.sampleProfile?.signatureStampDataUrl && rawPages.length) {
      const lastCv = rawPages[rawPages.length - 1];
      const sigImg = cfg._cachedSigImg;
      if (sigImg && sigImg.complete && sigImg.naturalWidth > 0) {
        const sctx = lastCv.getContext('2d');
        const sigW = Math.min(280, Math.max(120, Math.round(W * 0.22)));
        const sigH = Math.round(sigW * (sigImg.naturalHeight / Math.max(1, sigImg.naturalWidth)));
        sctx.save();
        sctx.globalAlpha = 0.92;
        sctx.drawImage(sigImg, W - rightX + contentW - sigW - 16, Math.min(H - sigH - 68, Math.max(cursorY + 12, H - sigH - 120)), sigW, sigH);
        sctx.restore();
      }
    }

    // Đánh số trang viết tay ở góc dưới phải (nếu bật)
    if (cfg.showHandPageNumbers) {
      rawPages.forEach((pgCv, idx) => {
        const pctx = pgCv.getContext('2d');
        drawHandwrittenRun(pctx, `${idx + 1} / ${rawPages.length}`, W - 150, H - 46, {
          fontFamily: cfg.fontFamily,
          fontSize: Math.max(18, Math.round(cfg.fontSize * 0.78)),
          inkHex: cfg.inkColor,
          penThickness: Number(cfg.penThickness),
          penStyle: cfg.penStyle,
          jitter: jitter * 0.6,
          sampleProfile: cfg.sampleProfile,
          useSampleProfile: cfg.useSampleProfile,
        }, rng);
      });
    }

    // Áp hậu kỳ ánh sáng, bóng gáy vở, nhiễu camera & bộ lọc scan lên từng trang
    return rawPages.map((pgCv, idx) => applyScanRealismPass(pgCv, cfg, idx, rng));
  }

  const engineApi = Object.freeze({
    BUILTIN_FONTS,
    PEN_STYLES,
    PAPER_TYPES,
    INK_PRESETS,
    SCAN_MODES,
    DEFAULT_CONFIG,
    ensureBuiltinHandwritingFontsLoaded,
    getHandwritingOssStatus,
    ensureFreehandLoaded,
    ensureOpentypeLoaded,
    analyzeCustomFontBuffer,
    getFreehandStrokePolygon,
    analyzeHandwritingSampleImage,
    customFontVault,
    parseContentToBlocks,
    tokenizeInlineRuns,
    renderDocumentPages,
  });

  NS.dangLuoiEngine = engineApi;
  global.NoirDangLuoiEngine = engineApi;
})(typeof window !== 'undefined' ? window : globalThis);
