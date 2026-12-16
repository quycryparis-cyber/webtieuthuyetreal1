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

  function validateFontBinaryHeader(arrayBuffer, fileName = '') {
    if (!arrayBuffer || arrayBuffer.byteLength < 12) {
      throw new Error('Tệp font trống hoặc bị hỏng (kích thước quá nhỏ).');
    }
    if (arrayBuffer.byteLength > 25 * 1024 * 1024) {
      throw new Error('Tệp font quá lớn (> 25 MB). Vui lòng chọn tệp .TTF / .OTF / .WOFF / .WOFF2 nhẹ hơn.');
    }
    const dv = new DataView(arrayBuffer, 0, Math.min(12, arrayBuffer.byteLength));
    const sig = dv.getUint32(0, false);
    const validSigs = new Set([
      0x00010000, // TrueType TTF
      0x74727565, // 'true' Apple TrueType
      0x4f54544f, // 'OTTO' OpenType CFF/OTF
      0x774f4646, // 'wOFF' WOFF
      0x774f4632, // 'wOF2' WOFF2
      0x74746366, // 'ttcf' TrueType Collection
    ]);
    if (!validSigs.has(sig)) {
      const extOk = /\.(ttf|otf|woff2?)$/i.test(String(fileName || ''));
      throw new Error(
        extOk
          ? 'Tệp font không đúng cấu trúc chuẩn hoặc bị hỏng (không nhận diện được header TTF/OTF/WOFF/WOFF2).'
          : 'Định dạng không được hỗ trợ. Vui lòng chọn tệp font .TTF, .OTF, .WOFF hoặc .WOFF2.'
      );
    }
    return sig;
  }

  function withTimeout(promise, ms, timeoutMessage = 'Thao tác vượt quá thời gian cho phép (12 giây).') {
    let timerId = null;
    const timeoutPromise = new Promise((_resolve, reject) => {
      timerId = setTimeout(() => reject(new Error(timeoutMessage)), Math.max(1000, Number(ms) || 12000));
    });
    return Promise.race([promise, timeoutPromise]).finally(() => {
      if (timerId) clearTimeout(timerId);
    });
  }

  function raceWithAbort(promise, signal, onAbortCleanup = null) {
    if (!signal) return promise;
    if (signal.aborted) {
      try { onAbortCleanup?.(); } catch (_eC) {}
      return Promise.reject(new Error('USER_CANCELLED'));
    }
    let onAbort = null;
    const abortPromise = new Promise((_resolve, reject) => {
      onAbort = () => {
        try { onAbortCleanup?.(); } catch (_eC) {}
        reject(new Error('USER_CANCELLED'));
      };
      signal.addEventListener('abort', onAbort, { once: true });
    });
    return Promise.race([promise, abortPromise]).finally(() => {
      if (onAbort) {
        try { signal.removeEventListener('abort', onAbort); } catch (_eR) {}
      }
    });
  }

  async function registerFontFaceFromBuffer(familyName, arrayBuffer) {
    if (registeredCustomFaces.has(familyName)) return true;
    if (typeof global.FontFace !== 'function' || !global.document?.fonts) return false;
    const face = new global.FontFace(familyName, arrayBuffer.slice(0));
    let loaded;
    try {
      loaded = await withTimeout(face.load(), 10000, 'Tải tệp font quá lâu (hơn 10 giây) — tệp có thể bị lỗi.');
    } catch (err) {
      throw new Error(`Trình duyệt không giải mã được tệp font này (${err?.message || 'tệp font hỏng'}).`);
    }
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

    async addFontFile(file, opts = {}) {
      const signal = opts?.signal || null;
      if (!file) throw new Error('Chưa chọn tệp font.');
      if (signal?.aborted) throw new Error('USER_CANCELLED');
      if (Number(file.size) === 0) throw new Error('Tệp font trống (0 byte).');
      const cleanBase = String(file.name || 'MyHandwriting').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9À-ỹ _-]/g, '').trim() || 'MyHandwriting';
      const id = `cf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const family = `DangLuoiCustom_${id}`;
      const buffer = await raceWithAbort(file.arrayBuffer(), signal);
      validateFontBinaryHeader(buffer, file.name);
      await raceWithAbort(registerFontFaceFromBuffer(family, buffer), signal);
      const fontMetrics = await raceWithAbort(analyzeCustomFontBuffer(buffer, family), signal).catch((e) => {
        if (e?.message === 'USER_CANCELLED') throw e;
        return null;
      });
      if (signal?.aborted) throw new Error('USER_CANCELLED');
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
    { id: 'grid_4_hoabinh', label: 'Vở ô ly 4×4 Hòa Bình (Lề đỏ đứt nét chuẩn VN)' },
    { id: 'lined_notebook', label: 'Vở kẻ ngang học sinh (Lề đỏ)' },
    { id: 'grid_4', label: 'Vở ô ly 4 ô (Campus / Hồng Hà)' },
    { id: 'grid_5', label: 'Vở ô ly 5 ô (Toán / Kỹ thuật)' },
    { id: 'grid_caro', label: 'Vở kẻ ô vuông Caro (Sổ ghi chép)' },
    { id: 'camscanner_magic_grid', label: '📄 Giả PDF Scan CamScanner / ĐăngScammer (Sắc nét chân thực)' },
    { id: 'vintage_aged_dirty', label: '📜 Giấy Ngà Cũ / Ố Bẩn Nhẹ Tự Nhiên (Vở dùng thật)' },
    { id: 'exam_paper', label: 'Giấy thi / Giấy kiểm tra có khung phách' },
    { id: 'dot_grid', label: 'Sổ chấm Dot-Grid (Bullet Journal)' },
    { id: 'plain_a4', label: 'Giấy A4 trắng trơn' },
    { id: 'vintage_cream', label: 'Giấy cổ điển ngà vàng' },
  ];

  const PAPER_COLOR_PRESETS = Object.freeze([
    { id: 'pure_white', label: 'Trắng tinh A4', hex: '#ffffff' },
    { id: 'school_cream', label: 'Kem vở học sinh', hex: '#fdfbf2' },
    { id: 'warm_ivory', label: 'Ngà ấm chống lóa', hex: '#f6ecd9' },
    { id: 'kraft_yellow', label: 'Vàng giấy cổ điển', hex: '#fbf1cf' },
    { id: 'cool_mint', label: 'Xanh nhạt giấy tập', hex: '#eef6f7' },
    { id: 'soft_gray', label: 'Xám dịu mắt', hex: '#f1f3f5' },
  ]);

  const PEN_PRESSURE_MODES = Object.freeze([
    { id: 'light', label: '🪶 Nhẹ tay (Nét mảnh thanh)', mult: 0.78, alphaBoost: -0.08 },
    { id: 'normal', label: '🖊️ Vừa tay (Tự nhiên)', mult: 1.0, alphaBoost: 0 },
    { id: 'heavy', label: '🖋️ Ghì mạnh ngòi (Nét đậm sâu)', mult: 1.38, alphaBoost: 0.08 },
  ]);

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
    { id: 'camscanner_magic_pro', label: '✨ Giả lập CamScanner Magic Pro (Mặc định · Sắc nét nhất)' },
    { id: 'camscanner_magic', label: '🎨 Giả lập CamScanner Magic Color (Giữ màu mực đậm)' },
    { id: 'camscanner_bw', label: '🖤 Giả lập bản Photo / Scan Đen Trắng (B&W)' },
    { id: 'clean_digital', label: '📄 Sạch gọn kỹ thuật số (Không bóng / không nhiễu)' },
  ];

  const PEN_STYLES = Object.freeze([
    { id: 'ballpoint', label: '🖊️ Bút bi chuẩn (Nét tròn đều, thanh gọn)', thinning: 0.25, smoothing: 0.55, streamline: 0.5, alphaBase: 0.91 },
    { id: 'fountain', label: '🖋️ Bút máy thanh đậm (nhấn đậm – nhạt tự nhiên)', thinning: 0.72, smoothing: 0.65, streamline: 0.55, alphaBase: 0.94 },
    { id: 'gel', label: '✒️ Bút gel đậm mượt (Mực dày, vuốt cuối mềm)', thinning: 0.42, smoothing: 0.6, streamline: 0.45, alphaBase: 0.96 },
    { id: 'pencil', label: '✏️ Bút chì 2B (Nét hạt mờ mềm tự nhiên)', thinning: 0.35, smoothing: 0.4, streamline: 0.35, alphaBase: 0.78 },
  ]);

  const DEFAULT_CONFIG = Object.freeze({
    handwritingLang: 'vi',
    fontFamily: 'Patrick Hand',
    penStyle: 'ballpoint',
    penPressure: 'normal', // 'light' | 'normal' | 'heavy'
    useOpentypeVectorJitter: true,
    useSampleProfile: true,
    sampleProfile: null, // { inkHex, slantDeg, strokeThickness, lineSpacingHint, recommendedFontFamily, cleanInkPreviewUrl, mode, glyphSprites, signatureStampDataUrl }
    applySignatureStamp: false,
    fontSize: 30, // px trên khổ A4 1240x1754
    penThickness: 1.0, // 0.5..2.5
    slantDeg: 0, // -18..+24 độ nghiêng nét chữ tùy chỉnh
    letterSpacing: 0, // -2..+8 px giãn chữ
    inkColor: '#1b3fa0',
    headingInkColor: '#b91c1c',
    useSeparateHeadingInk: true,
    highlighterColor: '#fef08a',
    paperType: 'lined_notebook',
    paperColorHex: '#fdfbf2', // Màu nền trang giấy trực quan
    paperWarmth: 18, // 0 (trắng tinh) .. 100 (vàng ngà cổ)
    lineOpacity: 42, // 10..90%
    lineSpacing: 46, // px giữa 2 dòng kẻ
    lineSpacingGridRows: 1, // 1 | 1.5 | 2 hàng ô ly mỗi dòng
    spineMirrorMargins: true, // tự đảo lề gáy trang chẵn / lẻ
    cursiveConnectionProb: 0.35, // 0..0.90 xác suất nét nối
    nibSizeMm: 0.5, // 0.38 | 0.5 | 0.7
    mistakeRate: 0.01, // 0..0.05
    ghostingPass: true, // Pass 2: mực hằn mặt sau alpha 0.04
    webglCurlPass: true, // Pass 4: WebGL2 uốn cong gáy sách
    baselineOffset: -5, // dịch cao độ chữ bám khít dòng kẻ
    marginLeft: 135,
    marginRight: 78,
    marginTop: 145,
    marginBottom: 110,
    jitterIntensity: 68, // 0..100% độ tự nhiên & viết ngoáy tay người (v222)
    scrawlPreset: 'natural', // 'neat' | 'natural' | 'fast_scrawl'
    roughTableLines: true,
    autoMistakeStrike: true,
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
    // Ưu tiên thư viện Rough.js (MIT) tạo nét kẻ bảng/gạch chân rung tay tự nhiên như bút thật
    if (global.rough && typeof global.rough.canvas === 'function' && ctx?.canvas) {
      try {
        const rc = global.rough.canvas(ctx.canvas);
        rc.line(x1, y1, x2, y2, {
          stroke: ctx.strokeStyle || '#1b3fa0',
          strokeWidth: Math.max(1.1, Number(ctx.lineWidth || 1.5)),
          roughness: Math.max(0.5, Math.min(2.6, roughness * 0.85)),
          bowing: 1.25,
          seed: Math.max(1, Math.floor((rng ? rng() : Math.random()) * 99999)),
        });
        return;
      } catch (_eRough) {}
    }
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
  // 4A. TRÍCH XUẤT VĂN BẢN TỪ TỆP NGƯỜI DÙNG (.TXT / .MD / .DOCX / .PDF)
  //     CÓ FALLBACK ĐỌC DOCX KHÔNG CẦN MAMMOTH (fflate / JSZip / Native Deflate)
  //     VÀ TIMEOUT + TIẾN ĐỘ % THẬT KHÔNG BAO GIỜ TREO MÁY
  // --------------------------------------------------------------------------
  function yieldUiFrame() {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  function decodeXmlEntities(str) {
    return String(str || '')
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
        try { return String.fromCodePoint(parseInt(hex, 16)); } catch (_e) { return ''; }
      })
      .replace(/&#(\d+);/g, (_m, dec) => {
        try { return String.fromCodePoint(parseInt(dec, 10)); } catch (_e) { return ''; }
      })
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'");
  }

  function parseDocxDocumentXmlToText(xmlText) {
    const raw = String(xmlText || '');
    if (!raw.trim()) return '';
    if (typeof global.DOMParser === 'function') {
      try {
        const doc = new global.DOMParser().parseFromString(raw, 'application/xml');
        if (!doc.querySelector('parsererror')) {
          const body = doc.getElementsByTagNameNS('*', 'body')[0] || doc.documentElement;
          const outLines = [];
          const extractPara = (pNode) => {
            let s = '';
            const walker = (node) => {
              if (!node) return;
              const ln = node.localName || node.nodeName || '';
              if (ln === 't') {
                s += node.textContent || '';
                return;
              }
              if (ln === 'tab') {
                s += '    ';
                return;
              }
              if (ln === 'br' || ln === 'cr') {
                s += '\n';
                return;
              }
              const children = node.childNodes || [];
              for (let i = 0; i < children.length; i++) walker(children[i]);
            };
            walker(pNode);
            return s;
          };
          const children = body?.childNodes || [];
          for (let i = 0; i < children.length; i++) {
            const ch = children[i];
            const ln = ch.localName || ch.nodeName || '';
            if (ln === 'p') {
              outLines.push(extractPara(ch));
            } else if (ln === 'tbl') {
              const rows = [];
              const trList = ch.getElementsByTagNameNS('*', 'tr');
              for (let r = 0; r < trList.length; r++) {
                const cells = [];
                const tcList = trList[r].childNodes || [];
                for (let c = 0; c < tcList.length; c++) {
                  const tc = tcList[c];
                  if ((tc.localName || tc.nodeName) !== 'tc') continue;
                  const pNodes = tc.getElementsByTagNameNS('*', 'p');
                  const cParts = [];
                  for (let k = 0; k < pNodes.length; k++) {
                    const pt = extractPara(pNodes[k]).trim();
                    if (pt) cParts.push(pt);
                  }
                  cells.push(cParts.join(' ').replace(/\|/g, '/'));
                }
                if (cells.length) rows.push(cells);
              }
              if (rows.length) {
                const colN = Math.max(...rows.map((r) => r.length));
                const normRow = (r) => {
                  const arr = Array.from({ length: colN }, (_, idx) => r[idx] || '');
                  return `| ${arr.join(' | ')} |`;
                };
                outLines.push('');
                outLines.push(normRow(rows[0]));
                outLines.push(`| ${Array.from({ length: colN }, () => '---').join(' | ')} |`);
                for (let r = 1; r < rows.length; r++) outLines.push(normRow(rows[r]));
                outLines.push('');
              }
            }
          }
          const joined = outLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
          if (joined) return joined;
        }
      } catch (_eDom) {}
    }
    // Fallback regex thuần (chạy được cả trong Node/môi trường không có DOMParser & hỗ trợ mọi tiền tố namespace XML)
    const paras = raw.split(/<\/(?:[a-z0-9_-]+:)?p>/i).map((chunk) => {
      const withBreaks = chunk
        .replace(/<(?:[a-z0-9_-]+:)?tab\b[^>]*\/>/gi, '    ')
        .replace(/<(?:[a-z0-9_-]+:)?(?:br|cr)\b[^>]*\/>/gi, '\n');
      const parts = [];
      const re = /<(?:[a-z0-9_-]+:)?t\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?t>/gi;
      let m;
      while ((m = re.exec(withBreaks)) !== null) {
        parts.push(decodeXmlEntities(m[1]));
      }
      return parts.join('');
    });
    return paras.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  async function extractEntryFromZipNative(uint8, targetEntryName) {
    const dv = new DataView(uint8.buffer, uint8.byteOffset, uint8.byteLength);
    // Tìm End of Central Directory (EOCD 0x06054b50) từ cuối file
    const maxBack = Math.min(uint8.byteLength, 65557);
    let eocdPos = -1;
    for (let i = uint8.byteLength - 22; i >= uint8.byteLength - maxBack; i--) {
      if (i >= 0 && dv.getUint32(i, true) === 0x06054b50) {
        eocdPos = i;
        break;
      }
    }
    if (eocdPos < 0) throw new Error('Tệp .DOCX không phải gói ZIP hợp lệ.');
    const cdSize = dv.getUint32(eocdPos + 12, true);
    const cdOffset = dv.getUint32(eocdPos + 16, true);
    if (cdOffset >= uint8.byteLength) throw new Error('Cấu trúc thư mục nén bên trong tệp .DOCX bị hỏng.');
    const dec = new TextDecoder('utf-8');
    const normTarget = String(targetEntryName || '').replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();

    let pos = cdOffset;
    const end = Math.min(uint8.byteLength, cdOffset + cdSize);
    while (pos + 46 <= end) {
      if (dv.getUint32(pos, true) !== 0x02014b50) break;
      const compMethod = dv.getUint16(pos + 10, true);
      const compSize = dv.getUint32(pos + 20, true);
      const nameLen = dv.getUint16(pos + 28, true);
      const extraLen = dv.getUint16(pos + 30, true);
      const commentLen = dv.getUint16(pos + 32, true);
      const localHeaderOff = dv.getUint32(pos + 42, true);
      if (pos + 46 + nameLen > uint8.byteLength) break;
      const entryName = dec
        .decode(uint8.subarray(pos + 46, pos + 46 + nameLen))
        .replace(/\\/g, '/')
        .replace(/^\/+/, '')
        .toLowerCase();

      if (entryName === normTarget) {
        if (localHeaderOff + 30 > uint8.byteLength || dv.getUint32(localHeaderOff, true) !== 0x04034b50) {
          throw new Error('Header nội bộ tệp .DOCX bị lỗi.');
        }
        const lNameLen = dv.getUint16(localHeaderOff + 26, true);
        const lExtraLen = dv.getUint16(localHeaderOff + 28, true);
        const dataStart = localHeaderOff + 30 + lNameLen + lExtraLen;
        if (dataStart < 0 || dataStart + compSize > uint8.byteLength) {
          throw new Error('Dữ liệu nén bên trong tệp .DOCX bị cắt cụt hoặc hỏng.');
        }
        const slice = uint8.subarray(dataStart, dataStart + compSize);
        if (compMethod === 0) {
          return dec.decode(slice);
        }
        if (compMethod === 8 && typeof global.DecompressionStream === 'function') {
          const ds = new global.DecompressionStream('deflate-raw');
          const writer = ds.writable.getWriter();
          const writeP = writer.write(slice).then(() => writer.close());
          const resp = new Response(ds.readable);
          const outBuf = await resp.arrayBuffer();
          await writeP.catch(() => {});
          return dec.decode(new Uint8Array(outBuf));
        }
        throw new Error(`Phương thức nén ZIP (${compMethod}) chưa được giải nén nội bộ.`);
      }
      pos += 46 + nameLen + extraLen + commentLen;
    }
    throw new Error(`Không tìm thấy ${targetEntryName} bên trong tệp .DOCX.`);
  }

  async function extractDocxTextSafe(arrayBuffer, { signal, onProgress } = {}) {
    if (signal?.aborted) throw new Error('USER_CANCELLED');
    const u8 = new Uint8Array(arrayBuffer);
    if (u8.byteLength >= 4 && u8[0] === 0xd0 && u8[1] === 0xcf && u8[2] === 0x11 && u8[3] === 0xe0) {
      throw new Error('Tệp .DOC định dạng Word cũ (97–2003) chưa hỗ trợ đọc trực tiếp. Hãy lưu lại thành .DOCX hoặc dán văn bản.');
    }
    if (u8.byteLength < 4 || u8[0] !== 0x50 || u8[1] !== 0x4b) {
      throw new Error('Tệp .DOCX bị hỏng hoặc không đúng định dạng Word OOXML.');
    }

    onProgress?.(35, 'Đang giải nén cấu trúc Word (.DOCX)...');

    // Đường 1: Mammoth.js (nếu đã có sẵn trong RAM hoặc đã cài Offline)
    const hub = getOssHub();
    if (!global.mammoth && hub?.isInstalled?.('mammoth')) {
      await withTimeout(hub.ensureLoaded('mammoth'), 3500, 'Mammoth timeout').catch(() => {});
    }
    if (global.mammoth?.extractRawText) {
      try {
        const res = await withTimeout(
          global.mammoth.extractRawText({ arrayBuffer: arrayBuffer.slice(0) }),
          8000,
          'Đọc .DOCX bằng Mammoth quá lâu.'
        );
        const txt = String(res?.value || '').trim();
        if (txt) {
          onProgress?.(92, 'Đã trích xuất văn bản Word (.DOCX) bằng Mammoth...');
          return { text: txt, engineUsed: 'Mammoth.js' };
        }
      } catch (_eMam) {}
    }

    if (signal?.aborted) throw new Error('USER_CANCELLED');

    // Đường 2: fflate (siêu tốc, thường đã cài sẵn trong Cụm 6 OSS)
    if (!global.fflate && hub?.isInstalled?.('fflate')) {
      await withTimeout(hub.ensureLoaded('fflate'), 2500, 'fflate timeout').catch(() => {});
    }
    if (global.fflate?.unzipSync) {
      try {
        onProgress?.(55, 'Đang đọc word/document.xml qua fflate...');
        const files = global.fflate.unzipSync(u8);
        const xmlBytes = files['word/document.xml'];
        if (xmlBytes) {
          const xmlStr = new TextDecoder('utf-8').decode(xmlBytes);
          const txt = parseDocxDocumentXmlToText(xmlStr);
          if (txt) return { text: txt, engineUsed: 'fflate (word/document.xml)' };
        }
      } catch (_eFf) {}
    }

    if (signal?.aborted) throw new Error('USER_CANCELLED');

    // Đường 3: JSZip (nếu đã nạp hoặc tải nhanh từ ĐăngScammer Core)
    const scamCore = global.NoirDangScammerCore || NS.dangScammerCore;
    let JSZipCtor = global.JSZip;
    if (!JSZipCtor && scamCore?.ensureJsZipLocal) {
      JSZipCtor = await withTimeout(scamCore.ensureJsZipLocal(), 4500, 'JSZip timeout').catch(() => null);
    }
    if (JSZipCtor?.loadAsync) {
      try {
        onProgress?.(65, 'Đang đọc word/document.xml qua JSZip...');
        const zip = await JSZipCtor.loadAsync(arrayBuffer.slice(0));
        const docEntry = zip.file('word/document.xml');
        if (docEntry) {
          const xmlStr = await docEntry.async('string');
          const txt = parseDocxDocumentXmlToText(xmlStr);
          if (txt) return { text: txt, engineUsed: 'JSZip (word/document.xml)' };
        }
      } catch (_eJz) {}
    }

    if (signal?.aborted) throw new Error('USER_CANCELLED');

    // Đường 4: Pure-JS ZIP + Native DecompressionStream('deflate-raw') (0 phụ thuộc ngoài, chạy 100% Offline!)
    onProgress?.(75, 'Đang giải nén word/document.xml nội bộ (0 phụ thuộc)...');
    const xmlStr = await extractEntryFromZipNative(u8, 'word/document.xml');
    const txt = parseDocxDocumentXmlToText(xmlStr);
    if (!txt) {
      throw new Error('Không tìm thấy đoạn văn bản nào trong tệp .DOCX (có thể tệp chỉ chứa ảnh).');
    }
    return { text: txt, engineUsed: 'Native ZIP + word/document.xml' };
  }

  async function extractPdfTextSafe(arrayBuffer, { signal, onProgress } = {}) {
    if (signal?.aborted) throw new Error('USER_CANCELLED');
    const u8 = new Uint8Array(arrayBuffer);
    const head = new TextDecoder('ascii').decode(u8.subarray(0, Math.min(16, u8.byteLength)));
    if (!head.includes('%PDF')) {
      throw new Error('Tệp không đúng định dạng PDF chuẩn (%PDF).');
    }

    onProgress?.(25, 'Đang nạp bộ đọc PDF.js...');
    const scamCore = global.NoirDangScammerCore || NS.dangScammerCore;
    let pdfjsLib = global.pdfjsLib;
    if (!pdfjsLib && scamCore?.ensurePdfJsLocal) {
      pdfjsLib = await withTimeout(
        scamCore.ensurePdfJsLocal(),
        9000,
        'Không tải được PDF.js (mạng chậm hoặc đang ngoại tuyến). Bạn có thể cài gói PDF.js trong Kho OSS (Tab 6) hoặc dán chữ trực tiếp.'
      );
    }
    if (!pdfjsLib || typeof pdfjsLib.getDocument !== 'function') {
      throw new Error('Chưa nạp được bộ đọc PDF.js. Hãy kiểm tra mạng hoặc cài gói PDF.js trong Kho OSS (Tab 6).');
    }

    if (signal?.aborted) throw new Error('USER_CANCELLED');
    onProgress?.(40, 'Đang phân tích các trang PDF...');

    const loadingTask = pdfjsLib.getDocument({ data: u8.slice(), disableCreateObjectURL: true });
    let pdfDoc;
    try {
      pdfDoc = await withTimeout(loadingTask.promise, 9000, 'Tệp PDF quá phức tạp hoặc bị khóa mật khẩu.');
    } catch (err) {
      const msg = String(err?.message || err || '');
      if (/password/i.test(msg)) {
        throw new Error('Tệp PDF này đang bị khóa mật khẩu. Vui lòng mở khóa trước khi nạp.');
      }
      throw new Error(`Không đọc được tệp PDF: ${msg}`);
    }

    const totalPages = Math.min(pdfDoc.numPages || 0, 40);
    if (totalPages === 0) throw new Error('Tệp PDF không có trang nào.');

    const pageTexts = [];
    for (let p = 1; p <= totalPages; p++) {
      if (signal?.aborted) {
        try { await pdfDoc.destroy?.(); } catch (_eD) {}
        throw new Error('USER_CANCELLED');
      }
      const pct = 40 + Math.round((p / totalPages) * 52);
      onProgress?.(pct, `Đang bóc chữ trang PDF ${p}/${totalPages}...`);
      const page = await pdfDoc.getPage(p);
      const tc = await page.getTextContent();
      const lines = [];
      let curLine = '';
      let lastY = null;
      for (const it of tc.items || []) {
        const str = String(it.str || '');
        const y = Array.isArray(it.transform) ? it.transform[5] : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
          if (curLine.trim()) lines.push(curLine.trim());
          curLine = str;
        } else {
          curLine += (curLine && str && !curLine.endsWith(' ') && !str.startsWith(' ') ? ' ' : '') + str;
        }
        if (it.hasEOL) {
          if (curLine.trim()) lines.push(curLine.trim());
          curLine = '';
          lastY = null;
        } else if (y !== null) {
          lastY = y;
        }
      }
      if (curLine.trim()) lines.push(curLine.trim());
      if (lines.length) pageTexts.push(lines.join('\n'));
      await yieldUiFrame();
    }
    try { await pdfDoc.destroy?.(); } catch (_eD2) {}

    const fullText = pageTexts.join('\n\n').trim();
    if (!fullText) {
      throw new Error('PDF này là bản scan dạng ảnh (không có lớp chữ). Hãy dùng OCR trong ĐăngScammer hoặc chụp ảnh ở mục Mẫu chữ viết tay!');
    }
    return { text: fullText, pageCount: totalPages, engineUsed: 'PDF.js' };
  }

  /**
   * v211: Bộ trích văn bản từ tệp Word cũ `.doc` (hỗ trợ cả RTF-in-DOC, Word 97–2003 nhị phân UTF-16LE & văn bản thuần)
   * chạy 100% cục bộ không cần tải lên máy chủ!
   */
  function extractLegacyDocTextSafe(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer || 0);
    if (!bytes.length) throw new Error('Tệp .DOC trống.');
    // 1. Nếu là RTF lưu dưới đuôi .doc (`{\rtf1...}`)
    const headAscii = String.fromCharCode(...bytes.subarray(0, Math.min(16, bytes.length)));
    if (/^\{\\rtf/i.test(headAscii)) {
      const rawRtf = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      const plain = rawRtf
        .replace(/\\par[d]?/g, '\n')
        .replace(/\\tab/g, '\t')
        .replace(/\\u(-?\d+)\??/g, (_m, code) => {
          const n = Number(code);
          return String.fromCharCode(n < 0 ? n + 65536 : n);
        })
        .replace(/\\'[0-9a-f]{2}/gi, ' ')
        .replace(/\\[a-z]+-?\d* ?/gi, '')
        .replace(/[{}]/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      if (plain.length >= 4) return { text: plain, engineUsed: 'RTF-in-DOC Native' };
    }
    // 2. Nếu thực chất là tệp ZIP (.docx đổi đuôi thành .doc)
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
      return null; // caller sẽ dùng extractDocxTextSafe!
    }
    // 3. Word 97–2003 OLE2 Binary: gom các chuỗi văn bản UTF-16LE hợp lệ (hỗ trợ tiếng Việt Unicode đầy đủ)
    const u16 = new TextDecoder('utf-16le', { fatal: false }).decode(bytes);
    const matches = u16.match(/[\p{L}\p{N}][\p{L}\p{N}\s.,;:!?()\-–—"“”'\/%+&@#*=]{5,}/gu) || [];
    const cleaned = matches
      .map((s) => s.replace(/\r/g, '\n').replace(/[ \t]{2,}/g, ' ').trim())
      .filter((s) => s.length >= 6 && !/^(Root Entry|WordDocument|CompObj|SummaryInformation|Microsoft Word|Normal|Heading \d|Times New Roman|Calibri|Cambria|Arial|Table|ObjectPool)/i.test(s))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (cleaned.length >= 4) return { text: cleaned, engineUsed: 'Word .DOC Binary UTF-16LE' };
    // 4. Dự phòng ASCII / UTF-8
    const fallbackTxt = new TextDecoder('utf-8', { fatal: false })
      .decode(bytes)
      .replace(/[^\p{L}\p{N}\s.,;:!?()\-–—"“”'\/%+&@#\n]/gu, ' ')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
    if (fallbackTxt.length >= 4) return { text: fallbackTxt, engineUsed: 'Word .DOC Text Fallback' };
    throw new Error('Không đọc được văn bản từ tệp .DOC cũ này — bạn có thể lưu lại dạng .DOCX hoặc .PDF để đạt độ chính xác 100%.');
  }

  async function extractDocumentTextFromFile(file, opts = {}) {
    const signal = opts.signal || null;
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    const timeoutMs = Math.max(3000, Number(opts.timeoutMs) || 12000);
    if (!file) throw new Error('Chưa chọn tệp tài liệu.');
    if (signal?.aborted) throw new Error('USER_CANCELLED');

    const name = String(file.name || 'Tai_Lieu.txt');
    const size = Number(file.size || 0);
    if (size <= 0) {
      throw new Error(`Tệp "${name}" đang trống (0 byte). Vui lòng chọn tệp có nội dung.`);
    }
    if (size > 30 * 1024 * 1024) {
      throw new Error(`Tệp "${name}" vượt quá 30 MB. Hãy tách nhỏ tệp trước khi nạp.`);
    }

    const work = (async () => {
      onProgress(10, `Đang kiểm tra tệp "${name}"...`);
      await yieldUiFrame();

      const lower = name.toLowerCase();
      let res;
      if (lower.endsWith('.docx') || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        const buf = await file.arrayBuffer();
        res = await extractDocxTextSafe(buf, { signal, onProgress });
      } else if (lower.endsWith('.doc') || file.type === 'application/msword') {
        onProgress(35, `Đang giải mã tệp Word "${name}"...`);
        const buf = await file.arrayBuffer();
        const docRes = extractLegacyDocTextSafe(buf);
        res = docRes || (await extractDocxTextSafe(buf, { signal, onProgress }));
      } else if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
        const buf = await file.arrayBuffer();
        res = await extractPdfTextSafe(buf, { signal, onProgress });
      } else if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.markdown') || lower.endsWith('.csv') || /^text\//i.test(file.type || '')) {
        onProgress(45, `Đang đọc văn bản "${name}"...`);
        const raw = await file.text();
        const cleaned = String(raw || '').replace(/^\uFEFF/, '').trim();
        if (!cleaned) throw new Error(`Tệp "${name}" không có nội dung chữ nào.`);
        res = { text: cleaned, engineUsed: 'Text/Markdown UTF-8' };
      } else {
        throw new Error(`Định dạng "${name}" chưa hỗ trợ cho ô văn bản. Chỉ nhận .TXT, .MD, .DOC, .DOCX và .PDF.`);
      }

      if (signal?.aborted) throw new Error('USER_CANCELLED');
      const MAX_CHARS = 150000;
      let text = String(res.text || '').trim();
      let truncated = false;
      if (text.length > MAX_CHARS) {
        text = text.slice(0, MAX_CHARS);
        truncated = true;
      }
      onProgress(100, `Đã nạp xong "${name}"!`);
      return {
        text,
        title: name.replace(/\.[^.]+$/, '') || 'Bai_Viet_Tay',
        fileName: name,
        engineUsed: res.engineUsed || 'Native',
        truncated,
      };
    })();

    return raceWithAbort(
      withTimeout(
        work,
        timeoutMs,
        `Đọc tệp "${name}" vượt quá ${Math.round(timeoutMs / 1000)} giây — tệp quá nặng hoặc bị lỗi. Hãy thử tệp nhẹ hơn.`
      ),
      signal
    );
  }

  // --------------------------------------------------------------------------
  // 4B. PHÂN TÍCH ẢNH MẪU CHỮ VIẾT TAY (PNG/JPG/WEBP/PDF) — TÁCH NỀN, ĐO NGHIÊNG,
  //     ĐỘ DÀY NÉT, MÀU MỰC, CẮT Ô BẢNG CHỮ MẪU & TÁCH CHỮ KÝ (OPENCV + CANVAS)
  // --------------------------------------------------------------------------
  const MAX_SAMPLE_IMAGE_DIM = 1280;

  function rgbToHex(r, g, b) {
    const c = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    return `#${c(r)}${c(g)}${c(b)}`;
  }

  function downscaleSourceToCanvas(source, srcW, srcH, maxDim = MAX_SAMPLE_IMAGE_DIM) {
    const nw = Math.max(1, Number(srcW) || 600);
    const nh = Math.max(1, Number(srcH) || 400);
    const sc = Math.min(1, maxDim / Math.max(nw, nh));
    const dw = Math.max(48, Math.round(nw * sc));
    const dh = Math.max(48, Math.round(nh * sc));
    const cv = document.createElement('canvas');
    cv.width = dw;
    cv.height = dh;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dw, dh);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, dw, dh);
    return { canvas: cv, sourceWidth: nw, sourceHeight: nh };
  }

  async function resolveSampleImageToCanvas(inputSource, signal, onProgress) {
    if (signal?.aborted) throw new Error('USER_CANCELLED');
    if (typeof HTMLCanvasElement !== 'undefined' && inputSource instanceof HTMLCanvasElement) {
      if (Math.max(inputSource.width, inputSource.height) <= MAX_SAMPLE_IMAGE_DIM) {
        return { canvas: inputSource, sourceWidth: inputSource.width, sourceHeight: inputSource.height };
      }
      onProgress?.(25, `Đang thu gọn ảnh (${inputSource.width}×${inputSource.height} → ≤${MAX_SAMPLE_IMAGE_DIM}px)...`);
      return downscaleSourceToCanvas(inputSource, inputSource.width, inputSource.height, MAX_SAMPLE_IMAGE_DIM);
    }

    const scamCore = global.NoirDangScammerCore || NS.dangScammerCore;
    const isBlobLike = (typeof File !== 'undefined' && inputSource instanceof File) || (typeof Blob !== 'undefined' && inputSource instanceof Blob);
    if (isBlobLike) {
      const fName = String(inputSource.name || 'sample');
      if (Number(inputSource.size) === 0) {
        throw new Error('Tệp ảnh/PDF mẫu đang trống (0 byte). Vui lòng chọn tệp hợp lệ.');
      }
      if (Number(inputSource.size) > 40 * 1024 * 1024) {
        throw new Error('Tệp ảnh/PDF mẫu quá lớn (> 40 MB). Hãy chọn ảnh nhẹ hơn.');
      }
      if (/\.pdf$/i.test(fName) || inputSource.type === 'application/pdf') {
        onProgress?.(18, 'Đang mở trang đầu tệp PDF mẫu...');
        if (!scamCore?.renderPdfBytesToPageCanvases) {
          throw new Error('Không tìm thấy bộ đọc PDF.js để tách trang mẫu PDF.');
        }
        const bytes = new Uint8Array(await raceWithAbort(inputSource.arrayBuffer(), signal));
        if (signal?.aborted) throw new Error('USER_CANCELLED');
        const pages = await raceWithAbort(
          withTimeout(
            scamCore.renderPdfBytesToPageCanvases(bytes, { scale: 1.5, maxPages: 1 }),
            9000,
            'Không thể dựng trang PDF mẫu trong 9 giây (PDF bị khóa hoặc mạng chậm).'
          ),
          signal
        );
        if (!pages.length) throw new Error('Tệp PDF mẫu không có trang nào.');
        onProgress?.(32, `Đang chuẩn hóa kích thước trang PDF (≤ ${MAX_SAMPLE_IMAGE_DIM}px)...`);
        return downscaleSourceToCanvas(pages[0], pages[0].width, pages[0].height, MAX_SAMPLE_IMAGE_DIM);
      }

      // Ưu tiên createImageBitmap (giải mã phần cứng siêu nhanh, không ngốn RAM Base64 trên điện thoại!)
      onProgress?.(18, 'Đang giải mã ảnh mẫu (tối ưu điện thoại)...');
      if (typeof global.createImageBitmap === 'function') {
        try {
          let bmp = null;
          try {
            bmp = await raceWithAbort(global.createImageBitmap(inputSource, { imageOrientation: 'from-image' }), signal);
          } catch (eOri) {
            if (eOri?.message === 'USER_CANCELLED') throw eOri;
            bmp = await raceWithAbort(global.createImageBitmap(inputSource), signal);
          }
          if (signal?.aborted) {
            try { bmp?.close?.(); } catch (_eCl) {}
            throw new Error('USER_CANCELLED');
          }
          if (bmp && bmp.width > 0 && bmp.height > 0) {
            onProgress?.(32, `Đang thu gọn ảnh ${bmp.width}×${bmp.height} → ≤${MAX_SAMPLE_IMAGE_DIM}px...`);
            const scaled = downscaleSourceToCanvas(bmp, bmp.width, bmp.height, MAX_SAMPLE_IMAGE_DIM);
            try { bmp.close?.(); } catch (_eCl2) {}
            return scaled;
          }
        } catch (errBmp) {
          if (errBmp?.message === 'USER_CANCELLED') throw errBmp;
          // Fallback sang ObjectURL / FileReader nếu ảnh có định dạng đặc biệt
        }
      }

      // Fallback 1: URL.createObjectURL + Image() (nhẹ RAM hơn FileReader base64 nhiều lần)
      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const objUrl = URL.createObjectURL(inputSource);
        let elRef = null;
        try {
          const img = await raceWithAbort(
            new Promise((resolve, reject) => {
              const el = new Image();
              elRef = el;
              el.onload = () => resolve(el);
              el.onerror = () => reject(new Error('Tệp ảnh mẫu bị hỏng hoặc trình duyệt không hỗ trợ định dạng này (hãy dùng PNG/JPG/WEBP).'));
              el.src = objUrl;
            }),
            signal,
            () => {
              if (elRef) {
                elRef.onload = null;
                elRef.onerror = null;
                elRef.src = '';
              }
            }
          );
          if (signal?.aborted) throw new Error('USER_CANCELLED');
          const nw = img.naturalWidth || img.width || 600;
          const nh = img.naturalHeight || img.height || 400;
          onProgress?.(32, `Đang thu gọn ảnh ${nw}×${nh} → ≤${MAX_SAMPLE_IMAGE_DIM}px...`);
          return downscaleSourceToCanvas(img, nw, nh, MAX_SAMPLE_IMAGE_DIM);
        } finally {
          try { URL.revokeObjectURL(objUrl); } catch (_eRev) {}
        }
      }

      // Fallback 2: FileReader DataURL
      let frRef = null;
      const dataUrl = await raceWithAbort(
        new Promise((resolve, reject) => {
          const fr = new FileReader();
          frRef = fr;
          fr.onload = () => resolve(String(fr.result || ''));
          fr.onerror = () => reject(new Error('Không đọc được tệp ảnh mẫu.'));
          fr.readAsDataURL(inputSource);
        }),
        signal,
        () => {
          try { frRef?.abort?.(); } catch (_eFr) {}
        }
      );
      inputSource = dataUrl;
    }

    if (typeof inputSource === 'string') {
      let elRef = null;
      const img = await raceWithAbort(
        new Promise((resolve, reject) => {
          const el = new Image();
          elRef = el;
          el.crossOrigin = 'anonymous';
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Không tải được ảnh mẫu chữ viết tay (tệp hỏng hoặc URL lỗi).'));
          el.src = inputSource;
        }),
        signal,
        () => {
          if (elRef) {
            elRef.onload = null;
            elRef.onerror = null;
            elRef.src = '';
          }
        }
      );
      if (signal?.aborted) throw new Error('USER_CANCELLED');
      const nw = img.naturalWidth || img.width || 600;
      const nh = img.naturalHeight || img.height || 400;
      onProgress?.(32, `Đang thu gọn ảnh ${nw}×${nh} → ≤${MAX_SAMPLE_IMAGE_DIM}px...`);
      return downscaleSourceToCanvas(img, nw, nh, MAX_SAMPLE_IMAGE_DIM);
    }

    if (inputSource && inputSource.width && inputSource.height) {
      return downscaleSourceToCanvas(inputSource, inputSource.width, inputSource.height, MAX_SAMPLE_IMAGE_DIM);
    }

    throw new Error('Định dạng ảnh mẫu chữ viết tay không hợp lệ (hỗ trợ PNG, JPG, WEBP, PDF).');
  }

  /**
   * Tách sạch nền giấy & phân tích phong cách chữ viết tay từ ảnh chụp trang vở / bảng chữ mẫu / chữ ký.
   * Hỗ trợ 3 chế độ: 'style_transfer' | 'glyph_grid' | 'signature_stamp'.
   * Bảo vệ: luôn thu gọn ảnh > 1280px về <= 1280px, timeout 12s, cập nhật tiến độ % thật & hỗ trợ hủy tức thì.
   */
  async function analyzeHandwritingSampleImage(inputSource, opts = {}) {
    const extSignal = opts.signal || null;
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    const timeoutMs = Math.max(3000, Number(opts.timeoutMs) || 12000);
    const mode = opts.mode || 'style_transfer';
    const charset = String(opts.charset || 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789');
    if (extSignal?.aborted) throw new Error('USER_CANCELLED');

    const localCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timedOut = false;
    let timerId = null;
    const onExtAbort = () => { try { localCtrl?.abort(); } catch (_e) {} };
    if (extSignal && localCtrl) {
      extSignal.addEventListener('abort', onExtAbort, { once: true });
    }
    const signal = localCtrl ? localCtrl.signal : extSignal;
    if (localCtrl) {
      timerId = setTimeout(() => {
        timedOut = true;
        try { localCtrl.abort(); } catch (_e) {}
      }, timeoutMs);
    }

    const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      onProgress(8, 'Đang kiểm tra tệp ảnh mẫu chữ viết tay...');
      await yieldUiFrame();

      const { canvas: resolvedCv, sourceWidth, sourceHeight } = await resolveSampleImageToCanvas(inputSource, signal, onProgress);
      if (signal?.aborted) throw new Error(timedOut ? 'TIMEOUT_EXCEEDED' : 'USER_CANCELLED');

      const forge = global.NoirHandwritingFontForge || NS.handwritingFontForge || null;
      const originalPreviewUrl = resolvedCv.toDataURL('image/jpeg', 0.8);

      // Bước 0 (Mới v181): Tiền xử lý trung gian qua ĐăngScammer (bẻ phẳng 4 góc + Magic Pro sáng sạch)
      let srcCv = resolvedCv;
      let scamEngineLabel = 'Raw Canvas';
      if (forge?.preprocessViaDangScammer && opts.skipDangScammer !== true) {
        onProgress(36, '📷 Đang chuyển trung gian qua ĐăngScammer (bẻ phẳng & làm nét mực)...');
        await yieldUiFrame();
        const pre = forge.preprocessViaDangScammer(resolvedCv, {
          filterId: mode === 'signature_stamp' ? 'magic_color' : 'magic_pro',
          maxDim: MAX_SAMPLE_IMAGE_DIM,
          skipWarp: mode === 'signature_stamp',
        });
        if (pre?.canvas) {
          srcCv = pre.canvas;
          scamEngineLabel = pre.engineUsed || 'ĐăngScammer Magic Pro HD';
        }
      }

      if (signal?.aborted) throw new Error(timedOut ? 'TIMEOUT_EXCEEDED' : 'USER_CANCELLED');
      const W = srcCv.width;
      const H = srcCv.height;
      onProgress(48, `🧹 Đang xóa lưới ô ly, lề đỏ & tách nét mực thật (${W}×${H}px)...`);
      await yieldUiFrame();

      const sctx = srcCv.getContext('2d', { willReadFrequently: true });
      const srcImg = sctx.getImageData(0, 0, W, H);
      const d = srcImg.data;

      // Bước 1: Xóa sạch lưới ô ly & lề đỏ (ưu tiên HandwritingFontForge để không bắt nhầm dòng kẻ!)
      let segmentationEngine = `${scamEngineLabel} · Adaptive Threshold`;
      let inkMask = new Uint8Array(W * H);
      let gridRemovedCount = 0;
      let cleanWhiteCanvas = null;
      let cleanAlphaCanvas = null;
      let cleanWhitePreviewUrl = null;

      if (forge?.removeNotebookGridAndLines && mode !== 'signature_stamp') {
        const gridRes = forge.removeNotebookGridAndLines(srcCv);
        inkMask = gridRes.inkMask;
        gridRemovedCount = gridRes.gridRemovedCount || 0;
        cleanWhiteCanvas = gridRes.cleanWhiteCanvas;
        cleanAlphaCanvas = gridRes.cleanAlphaCanvas;
        cleanWhitePreviewUrl = gridRes.previewCleanWhiteUrl;
        segmentationEngine = `${scamEngineLabel} + ${gridRes.gridEngine}`;
      } else {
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
              for (let i = 0; i < inkMask.length; i++) inkMask[i] = bd[i] > 127 ? 1 : 0;
              usedOpenCv = true;
              segmentationEngine = `${scamEngineLabel} + OpenCV AdaptiveThreshold`;
            } finally {
              srcMat.delete(); gray.delete(); bin.delete();
            }
          } catch (_eCvRun) {}
        }
        if (!usedOpenCv) {
          const gray = new Float32Array(W * H);
          const stride = W + 1;
          const integral = new Float64Array(stride * (H + 1));
          for (let y = 0; y < H; y++) {
            let rowSum = 0;
            const rowOff = y * W;
            const intRow = (y + 1) * stride;
            const intPrev = y * stride;
            for (let x = 0; x < W; x++) {
              const p = (rowOff + x) * 4;
              const lum = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
              gray[rowOff + x] = lum;
              rowSum += lum;
              integral[intRow + x + 1] = integral[intPrev + x + 1] + rowSum;
            }
          }
          const winR = Math.max(8, Math.min(22, Math.round(Math.min(W, H) * 0.028)));
          for (let y = 0; y < H; y++) {
            const y0 = y > winR ? y - winR : 0;
            const y1 = y + winR < H ? y + winR : H - 1;
            const rY1 = (y1 + 1) * stride;
            const rY0 = y0 * stride;
            const rowOff = y * W;
            const hSpan = y1 - y0 + 1;
            for (let x = 0; x < W; x++) {
              const x0 = x > winR ? x - winR : 0;
              const x1 = x + winR < W ? x + winR : W - 1;
              const area = (x1 - x0 + 1) * hSpan;
              const sum = integral[rY1 + x1 + 1] - integral[rY0 + x1 + 1] - integral[rY1 + x0] + integral[rY0 + x0];
              const lum = gray[rowOff + x];
              if (lum * area < sum - 18 * area && lum < 215) inkMask[rowOff + x] = 1;
            }
          }
        }
      }

      if (signal?.aborted) throw new Error(timedOut ? 'TIMEOUT_EXCEEDED' : 'USER_CANCELLED');
      onProgress(70, 'Đang đo góc nghiêng, độ dày nét & tông màu mực...');
      await yieldUiFrame();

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
            const gx =
              inkMask[idx - W + 1] + 2 * inkMask[idx + 1] + inkMask[idx + W + 1] -
              (inkMask[idx - W - 1] + 2 * inkMask[idx - 1] + inkMask[idx + W - 1]);
            const gy =
              inkMask[idx + W - 1] + 2 * inkMask[idx + W] + inkMask[idx + W + 1] -
              (inkMask[idx - W - 1] + 2 * inkMask[idx - W] + inkMask[idx - W + 1]);
            if (Math.abs(gx) > 0.5 && Math.abs(gx) >= Math.abs(gy) * 0.6) {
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

      if (signal?.aborted) throw new Error(timedOut ? 'TIMEOUT_EXCEEDED' : 'USER_CANCELLED');
      onProgress(88, 'Đang hoàn thiện bản xem trước nét chữ mẫu...');
      await yieldUiFrame();

      const avgR = inkCount > 0 ? Math.min(180, Math.round(sumR / inkCount)) : 27;
      const avgG = inkCount > 0 ? Math.min(180, Math.round(sumG / inkCount)) : 63;
      const avgB = inkCount > 0 ? Math.min(200, Math.round(sumB / inkCount)) : 160;
      const inkHex = rgbToHex(avgR, avgG, avgB);

      const rawSlantRad = slantSamples > 20 ? Math.atan2(slantSinSum, slantCosSum) : 0.05;
      const slantDeg = Number(Math.max(-18, Math.min(22, (rawSlantRad * 180) / Math.PI)).toFixed(1));

      const strokeRadiusPx = boundaryCount > 0 ? (inkCount / boundaryCount) : 1.8;
      const strokeThickness = Number(Math.max(0.7, Math.min(2.0, strokeRadiusPx * 0.52)).toFixed(2));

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

      // Bước 3: Đo tỷ lệ chữ thật (scaleX/aspectRatio), tách Kho Ký Tự Thật & biên dịch .TTF nếu có thể!
      const geom = forge?.measureTrueHandwritingGeometry
        ? forge.measureTrueHandwritingGeometry(cleanAlphaCanvas || cleanCv, inkMask)
        : { glyphAspectRatio: 0.8, scaleX: 1, medianGlyphH: 26, componentCount: 0 };

      let glyphSprites = {};
      let glyphPool = {};
      let extractedGlyphCount = 0;
      let synthesizedTtf = null;

      if (mode === 'compact_45_vi' && forge?.sliceCompact45SheetToGlyphMap) {
        onProgress(76, '🔤 Đang cắt 45 ô Tờ Mẫu Tiếng Việt (tự ghép 134 dấu NFD, 0 ô vuông lỗi)...');
        await yieldUiFrame();
        const sliced45 = await forge.sliceCompact45SheetToGlyphMap(resolvedCv);
        glyphPool = sliced45.glyphPool || {};
        extractedGlyphCount = sliced45.extractedCount || 0;
        for (const [ch, arr] of Object.entries(glyphPool)) {
          if (arr?.[0]) glyphSprites[ch] = arr[0];
        }
        if (extractedGlyphCount > 0 && forge.compileGlyphPoolToTtfBuffer) {
          onProgress(90, `🖋️ Đang đóng gói ${extractedGlyphCount} nét thật thành Font .TTF (0 ô vuông lỗi)...`);
          synthesizedTtf = await forge.compileGlyphPoolToTtfBuffer(glyphPool, 'ChuVietTay45').catch(() => null);
        }
      } else if (mode === 'guided_sheet_to_ttf' && forge?.sliceGuidedSheetToGlyphMap) {
        onProgress(76, '🔤 Đang cắt 72 ô Bảng Mẫu Chữ Việt & biên dịch Font .TTF thật...');
        await yieldUiFrame();
        const sliced = forge.sliceGuidedSheetToGlyphMap(resolvedCv);
        glyphPool = sliced.glyphPool || {};
        extractedGlyphCount = sliced.extractedCount || 0;
        for (const [ch, arr] of Object.entries(glyphPool)) {
          if (arr?.[0]) glyphSprites[ch] = arr[0];
        }
        if (extractedGlyphCount > 0 && forge.compileGlyphPoolToTtfBuffer) {
          onProgress(90, `🖋️ Đang đóng gói ${extractedGlyphCount} ký tự thật thành Font .TTF...`);
          synthesizedTtf = await forge.compileGlyphPoolToTtfBuffer(glyphPool, 'ChuVietTayCuaToi').catch(() => null);
        }
      } else if (mode === 'glyph_grid' && inkCount > 0) {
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
            glyphPool[ch] = [cellCv];
            glyphPool[ch.toLowerCase()] = [cellCv];
            extractedGlyphCount++;
          }
        }
      } else if (mode === 'style_transfer' && opts.extractRealGlyphs !== false && forge?.extractRealGlyphPoolFromCleanPage && cleanWhiteCanvas && cleanAlphaCanvas) {
        // Tự động trích xuất ký tự viết tay thật từ ảnh vở tự do (sau khi đã xóa sạch ô ly!)
        const poolRes = await forge.extractRealGlyphPoolFromCleanPage(cleanWhiteCanvas, cleanAlphaCanvas, {
          onProgress,
          signal,
          lang: opts.lang || 'vie+eng',
        }).catch(() => null);
        if (poolRes?.uniqueCharCount > 0) {
          glyphPool = poolRes.glyphPool;
          extractedGlyphCount = poolRes.uniqueCharCount;
          for (const [ch, arr] of Object.entries(glyphPool)) {
            if (arr?.[0]) glyphSprites[ch] = arr[0];
          }
          if (opts.synthesizeTtf !== false && forge.compileGlyphPoolToTtfBuffer && extractedGlyphCount >= 6) {
            onProgress(93, `🖋️ Đang tổng hợp ${extractedGlyphCount} nét chữ thật thành Font .TTF...`);
            synthesizedTtf = await forge.compileGlyphPoolToTtfBuffer(glyphPool, 'ChuVietTayTuAnhMau').catch(() => null);
          }
        }
      }

      const elapsedMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - tStart);
      onProgress(100, `Hoàn tất phân tích nét chữ mẫu (${elapsedMs} ms)!`);

      return {
        mode,
        segmentationEngine,
        gridRemovedCount,
        inkPixelCount: inkCount,
        inkHex,
        slantDeg,
        strokeThickness,
        scaleX: geom.scaleX || 1,
        glyphAspectRatio: geom.glyphAspectRatio || 0.8,
        componentCount: geom.componentCount || 0,
        recommendedLineSpacing,
        recommendedFontSize,
        recommendedFontFamily,
        recommendedPenStyle,
        originalPreviewUrl,
        cleanWhitePreviewUrl: cleanWhitePreviewUrl || cleanInkPreviewUrl,
        cleanInkPreviewUrl,
        signatureStampDataUrl: mode === 'signature_stamp' ? cleanInkPreviewUrl : null,
        glyphSprites: extractedGlyphCount > 0 ? glyphSprites : null,
        glyphPool: extractedGlyphCount > 0 ? glyphPool : null,
        hasLabeledGlyphs: mode === 'guided_sheet_to_ttf' || mode === 'glyph_grid' || extractedGlyphCount > 0,
        extractedGlyphCount,
        synthesizedTtf,
        sourceWidth,
        sourceHeight,
        processedWidth: W,
        processedHeight: H,
        elapsedMs,
        analyzedAt: Date.now(),
      };
    } catch (err) {
      if (timedOut || err?.message === 'TIMEOUT_EXCEEDED') {
        throw new Error(`Xử lý ảnh mẫu vượt quá ${Math.round(timeoutMs / 1000)} giây. Hãy chụp ảnh sáng rõ hơn hoặc chọn tệp nhẹ hơn.`);
      }
      throw err;
    } finally {
      if (timerId) clearTimeout(timerId);
      if (extSignal && localCtrl) {
        try { extSignal.removeEventListener('abort', onExtAbort); } catch (_eR) {}
      }
    }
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

  /**
   * v210: Bộ kiểm định chất lượng hình học cho nét chữ cắt từ ảnh chụp vở ô ly.
   * Chặn 100% trường hợp ảnh vở bị cắt nhầm vạch kẻ dọc `||`, chấm nhiễu vụn hay mất nét chữ (`n, t, g, k...`)
   * để engine tự động chuyển sang `morphParametricSkeleton` vẽ bù liền mạch 100% đủ chữ cái tiếng Việt!
   */
  function validateRealGlyphSkeleton(ch, skel, baseChOverride = '') {
    if (!skel || !Array.isArray(skel.strokes) || !skel.strokes.length) return false;
    if (skel.isParametric) return true;
    const baseCh = String(baseChOverride || ch || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
    const isThinChar = /^[iIl1|!.,;:'"`()\[\]{}\/\\\-_]$/.test(baseCh);
    const adv = Number(skel.advanceWidth);
    if (Number.isFinite(adv) && (adv < 0.1 || adv > 1.55)) return false;

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let totalPts = 0;
    let totalLen = 0;
    let verticalLen = 0;
    let sumX = 0;
    let sumX2 = 0;

    for (let s = 0; s < skel.strokes.length; s += 1) {
      const raw = skel.strokes[s];
      const arr = Array.isArray(raw?.pts) ? raw.pts : (Array.isArray(raw) ? raw : []);
      if (arr.length < 2) continue;
      for (let i = 0; i < arr.length; i += 1) {
        const px = Number(arr[i]?.x);
        const py = Number(arr[i]?.y);
        if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
        sumX += px;
        sumX2 += px * px;
        totalPts += 1;
        if (i > 0) {
          const prevX = Number(arr[i - 1]?.x);
          const prevY = Number(arr[i - 1]?.y);
          if (Number.isFinite(prevX) && Number.isFinite(prevY)) {
            const dx = Math.abs(px - prevX);
            const dy = Math.abs(py - prevY);
            const seg = Math.hypot(dx, dy);
            totalLen += seg;
            if (dy > 0.002 && dx < dy * 0.24) verticalLen += seg;
          }
        }
      }
    }

    if (totalPts < 3 || !Number.isFinite(minX) || !Number.isFinite(minY)) return false;
    const w = maxX - minX;
    const h = maxY - minY;
    if (isThinChar) {
      return h >= 0.08 && totalLen >= 0.14;
    }
    if (w < 0.17 || h < 0.14) return false;
    if (w / Math.max(0.001, h) < 0.24) return false;
    if (totalLen < 0.42) return false;
    const meanX = sumX / totalPts;
    const varX = Math.max(0, sumX2 / totalPts - meanX * meanX);
    if (varX < 0.006) return false;
    // Chặn tuyệt đối vạch kẻ ô ly dọc `||` hoặc `|` (hơn 76% chiều dài nét toàn là đoạn thẳng đứng!)
    const verticalRatio = totalLen > 0 ? verticalLen / totalLen : 1;
    if (verticalRatio > 0.76) return false;
    return true;
  }

  function drawPaperBackground(ctx, W, H, cfg, pageIndex, rng) {
    // 1. Nền giấy theo màu trang chọn trực tiếp (paperColorHex) + độ ngả vàng (paperWarmth 0..100)
    const isCamScanPaper = cfg.paperType === 'camscanner_magic_grid';
    const isAgedDirtyPaper = cfg.paperType === 'vintage_aged_dirty';
    const wFrac = Math.max(
      0,
      Math.min(
        1,
        (isCamScanPaper
          ? 0
          : isAgedDirtyPaper
            ? Math.max(76, cfg.paperWarmth)
            : cfg.paperType === 'vintage_cream'
              ? Math.max(60, cfg.paperWarmth)
              : cfg.paperWarmth) / 100
      )
    );
    const pRgb = isCamScanPaper
      ? { r: 251, g: 252, b: 254 }
      : isAgedDirtyPaper
        ? { r: 244, g: 234, b: 208 }
        : hexToRgb(cfg.paperColorHex || '#fdfbf2');
    const baseR = Math.max(0, Math.min(255, Math.round(pRgb.r - wFrac * 8)));
    const baseG = Math.max(0, Math.min(255, Math.round(pRgb.g - wFrac * 15)));
    const baseB = Math.max(0, Math.min(255, Math.round(pRgb.b - wFrac * 32)));
    ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    ctx.fillRect(0, 0, W, H);

    // 2. Sợi vân giấy cực mịn (paper fibers) + hiệu ứng riêng cho Giấy ngà cũ / Giả Scan CamScanner
    ctx.save();
    ctx.fillStyle = `rgba(120, 105, 85, ${isAgedDirtyPaper ? 0.065 : 0.02 + wFrac * 0.03})`;
    const fiberCount = isAgedDirtyPaper ? 1100 : isCamScanPaper ? 180 : 420;
    for (let i = 0; i < fiberCount; i++) {
      const fx = rng() * W;
      const fy = rng() * H;
      ctx.fillRect(fx, fy, 1 + rng() * (isAgedDirtyPaper ? 4.2 : 3), isAgedDirtyPaper ? 1.3 : 1);
    }
    if (isAgedDirtyPaper) {
      // Vệt ố nhẹ tự nhiên ở mép/góc vở & nếp gấp mờ giữa trang như giấy dùng thực tế
      const stainSpots = [
        { x: W * 0.14, y: H * 0.12, r: W * 0.24, a: 0.09 },
        { x: W * 0.88, y: H * 0.86, r: W * 0.28, a: 0.11 },
        { x: W * 0.82, y: H * 0.18, r: W * 0.16, a: 0.065 },
        { x: W * 0.18, y: H * 0.88, r: W * 0.22, a: 0.085 },
        { x: W * (0.35 + rng() * 0.3), y: H * (0.35 + rng() * 0.3), r: W * 0.14, a: 0.045 },
      ];
      for (const sp of stainSpots) {
        const gSt = ctx.createRadialGradient(sp.x, sp.y, sp.r * 0.1, sp.x, sp.y, sp.r);
        gSt.addColorStop(0, `rgba(146, 114, 68, ${sp.a})`);
        gSt.addColorStop(0.65, `rgba(166, 136, 86, ${(sp.a * 0.45).toFixed(3)})`);
        gSt.addColorStop(1, 'rgba(166, 136, 86, 0)');
        ctx.fillStyle = gSt;
        ctx.fillRect(0, 0, W, H);
      }
      // Viền sờn mép giấy + nếp gấp ngang nhẹ giữa trang
      const edgeVig = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.38, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
      edgeVig.addColorStop(0, 'rgba(110, 82, 46, 0)');
      edgeVig.addColorStop(1, 'rgba(110, 82, 46, 0.16)');
      ctx.fillStyle = edgeVig;
      ctx.fillRect(0, 0, W, H);
      const creaseY = Math.round(H * 0.505);
      const gCrease = ctx.createLinearGradient(0, creaseY - 10, 0, creaseY + 10);
      gCrease.addColorStop(0, 'rgba(92, 70, 42, 0)');
      gCrease.addColorStop(0.45, 'rgba(92, 70, 42, 0.08)');
      gCrease.addColorStop(0.55, 'rgba(255, 250, 235, 0.18)');
      gCrease.addColorStop(1, 'rgba(92, 70, 42, 0)');
      ctx.fillStyle = gCrease;
      ctx.fillRect(0, creaseY - 10, W, 20);
      // Hạt bụi/chấm ố li ti tự nhiên
      ctx.fillStyle = 'rgba(110, 84, 50, 0.14)';
      for (let d = 0; d < 42; d++) {
        ctx.beginPath();
        ctx.arc(rng() * W, rng() * H, 0.8 + rng() * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (isCamScanPaper) {
      // v221: XÓA HẲN viền giả `strokeRect(4,4,W-8,H-8)` 3px!
      // Thay bằng ô lặp hạt sợi giấy cellulose 128x128 nhẹ RAM (~0 MB) + nền ngà ấm thật trước khi đưa qua lõi scannerCoreEngine.js `magic_pro`!
      try {
        if (!drawPaperBackground._celluloseTile) {
          const tile = document.createElement('canvas');
          tile.width = 128;
          tile.height = 128;
          const tctx = tile.getContext('2d');
          const imgD = tctx.createImageData(128, 128);
          let ts = 918273645;
          for (let i = 0; i < imgD.data.length; i += 4) {
            ts = (Math.imul(ts, 1664525) + 1013904223) >>> 0;
            const n = ((ts >>> 24) & 255) - 128;
            const base = 247 + Math.round(n * 0.045);
            imgD.data[i] = Math.min(255, Math.max(225, base));
            imgD.data[i + 1] = Math.min(255, Math.max(222, base - 2));
            imgD.data[i + 2] = Math.min(255, Math.max(214, base - 7));
            imgD.data[i + 3] = 28;
          }
          tctx.putImageData(imgD, 0, 0);
          drawPaperBackground._celluloseTile = tile;
        }
        const pat = ctx.createPattern(drawPaperBackground._celluloseTile, 'repeat');
        if (pat) {
          ctx.fillStyle = pat;
          ctx.fillRect(0, 0, W, H);
        }
      } catch (_eTile) {}
      // Bóng cong gáy vở phi tuyến dịu (sẽ được magic_pro làm phẳng sáng tự nhiên như ảnh scan thật!)
      const spineG = ctx.createLinearGradient(0, 0, 82, 0);
      spineG.addColorStop(0, 'rgba(30, 36, 48, 0.20)');
      spineG.addColorStop(0.42, 'rgba(42, 52, 68, 0.08)');
      spineG.addColorStop(1, 'rgba(42, 52, 68, 0)');
      ctx.fillStyle = spineG;
      ctx.fillRect(0, 0, 82, H);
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
    } else if (cfg.paperType === 'grid_caro') {
      const cell = Math.max(22, Math.round(step * 0.65));
      ctx.strokeStyle = `rgba(100, 145, 190, ${lineAlpha * 0.58})`;
      ctx.lineWidth = 1.05;
      for (let y = topStart; y <= botLimit; y += cell) {
        ctx.beginPath(); ctx.moveTo(46, y); ctx.lineTo(W - 46, y); ctx.stroke();
      }
      for (let x = 46; x <= W - 46; x += cell) {
        ctx.beginPath(); ctx.moveTo(x, topStart); ctx.lineTo(x, botLimit); ctx.stroke();
      }
    } else if (
      cfg.paperType === 'grid_4' ||
      cfg.paperType === 'grid_5' ||
      cfg.paperType === 'grid_4_hoabinh' ||
      cfg.paperType === 'camscanner_magic_grid'
    ) {
      const subDiv = cfg.paperType === 'grid_5' ? 5 : 4;
      const cell = step;
      const sub = cell / subDiv;
      const isHoaBinh = cfg.paperType === 'grid_4_hoabinh' || cfg.paperType === 'camscanner_magic_grid';
      const isScanCrisp = cfg.paperType === 'camscanner_magic_grid';
      const isOdd = cfg.spineMirrorMargins && (pageIndex % 2 === 1);
      // Đường nhỏ mờ bên trong ô ly
      ctx.strokeStyle = isScanCrisp
        ? `rgba(148, 195, 224, ${Math.min(0.42, lineAlpha * 0.34)})`
        : isHoaBinh
          ? `rgba(128, 222, 234, ${Math.min(0.65, lineAlpha * 0.42)})`
          : `rgba(110, 175, 225, ${lineAlpha * 0.28})`;
      ctx.lineWidth = isScanCrisp ? 0.7 : isHoaBinh ? 0.85 : 0.75;
      for (let y = topStart; y <= botLimit; y += sub) {
        ctx.beginPath(); ctx.moveTo(46, y); ctx.lineTo(W - 46, y); ctx.stroke();
      }
      for (let x = 46; x <= W - 46; x += sub) {
        ctx.beginPath(); ctx.moveTo(x, topStart); ctx.lineTo(x, botLimit); ctx.stroke();
      }
      // Đường ô ly chính đậm hơn
      ctx.strokeStyle = isHoaBinh
        ? `rgba(56, 152, 212, ${Math.min(0.9, lineAlpha * 0.85)})`
        : `rgba(74, 144, 210, ${lineAlpha * 0.68})`;
      ctx.lineWidth = 1.25;
      for (let y = topStart; y <= botLimit; y += cell) {
        ctx.beginPath(); ctx.moveTo(46, y); ctx.lineTo(W - 46, y); ctx.stroke();
      }
      for (let x = 46; x <= W - 46; x += cell) {
        ctx.beginPath(); ctx.moveTo(x, topStart); ctx.lineTo(x, botLimit); ctx.stroke();
      }
      // Lề đỏ dọc (Vở Hòa Bình: đường đứt nét đỏ chuẩn VN + tự đảo chẵn/lẻ nếu bật spineMirrorMargins)
      const baseRedOffset = Math.max(50, (Number(cfg.marginLeft) || 135) - 18);
      const redX = isOdd ? (W - baseRedOffset) : baseRedOffset;
      ctx.strokeStyle = `rgba(220, 68, 82, ${Math.min(0.9, lineAlpha * 0.78)})`;
      ctx.lineWidth = 1.5;
      if (isHoaBinh) ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.moveTo(redX, 0); ctx.lineTo(redX, H); ctx.stroke();
      if (isHoaBinh) ctx.setLineDash([]);
    } else if (cfg.paperType === 'vintage_aged_dirty') {
      // Kẻ ngang mờ kiểu vở cũ phai màu + lề đỏ phai tự nhiên
      ctx.strokeStyle = `rgba(118, 134, 152, ${lineAlpha * 0.48})`;
      ctx.lineWidth = 1.1;
      for (let y = topStart; y <= botLimit; y += step) {
        ctx.beginPath();
        ctx.moveTo(28, y);
        ctx.lineTo(W - 28, y);
        ctx.stroke();
      }
      const redX = Math.max(50, (Number(cfg.marginLeft) || 135) - 22);
      ctx.strokeStyle = `rgba(182, 86, 82, ${lineAlpha * 0.56})`;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(redX, 0);
      ctx.lineTo(redX, H);
      ctx.stroke();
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
  /**
   * Kiểm tra nghiêm ngặt xem font OpenType đã nạp có THỰC SỰ chứa glyph của ký tự `ch` hay không
   * (tránh tuyệt đối việc vẽ .notdef hình vuông đen tofu cho ký tự tiếng Việt thiếu!).
   */
  function fontSupportsChar(fontObj, ch) {
    if (!fontObj || !ch) return false;
    if (/^\s$/.test(ch)) return true;
    try {
      if (typeof fontObj.charToGlyphIndex === 'function') {
        return Number(fontObj.charToGlyphIndex(ch)) > 0;
      }
      if (typeof fontObj.charToGlyph === 'function') {
        const g = fontObj.charToGlyph(ch);
        return Boolean(g && Number(g.index) > 0);
      }
    } catch (_e) {}
    return false;
  }

  function fontSupportsAllChars(fontObj, text) {
    if (!fontObj || !text) return false;
    for (const ch of Array.from(String(text))) {
      if (!fontSupportsChar(fontObj, ch)) return false;
    }
    return true;
  }

  function drawOpentypeJitteredWord(ctx, word, fontObj, fontSize, jitter, rng, inkStyle) {
    if (!fontObj || typeof fontObj.getPath !== 'function') return false;
    // v187: BẮT BUỘC kiểm tra phủ đủ 100% ký tự của từ, KHÔNG BAO GIỜ vẽ ô vuông đen .notdef!
    if (!fontSupportsAllChars(fontObj, word)) return false;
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

  // Tập hợp chữ ghép & chữ thường viết liền tự nhiên trong tiếng Việt (Cursive Ligatures)
  const CURSIVE_VN_PAIRS = new Set([
    'th','nh','ch','ng','tr','ph','kh','gh','gi','qu',
    'an','am','at','ac','ao','ai','au','ay','en','em','et','ec','eo','eu',
    'in','im','it','ic','on','om','ot','oc','oi','un','um','ut','uc','ui',
    'ha','he','hi','ho','hu','na','ne','ni','no','nu','ma','me','mi','mo','mu',
    'la','le','li','lo','lu','ta','te','ti','to','tu','ca','co','cu','da','do','du',
  ]);

  /**
   * v222: Quá trình Ornstein-Uhlenbeck rời rạc + độ dốc cả dòng (`lineSlope ∈ [-0.018, +0.022]`)
   * thay thế sóng sin tuần hoàn cũ — tạo đường hàng chữ trôi tự nhiên như không kê thước,
   * bị chặn biên cứng `|y| <= 0.28 * lineHeight` để không bao giờ đè lên dòng dưới!
   */
  function sampleOrnsteinUhlenbeckBaseline(xPx, lineStartX, lineIdx, seed, jitter, lineHeight = 46, driftStrength = 0.55) {
    const j = Math.max(0, Math.min(1, Number(jitter) || 0));
    if (j < 0.04) return 0;
    const effDrift = Math.max(0.15, Math.min(1.0, Number(driftStrength) || 0.55));
    const stepPx = 38;
    const steps = Math.max(0, Math.min(48, Math.floor(Math.max(0, xPx - lineStartX) / stepPx)));
    const theta = 0.12;
    const sigma = 1.4 * j * (0.65 + effDrift * 0.55);
    const rngLine = createPrng(((Number(seed) || 42) * 7919 + lineIdx * 104729) >>> 0);
    // Độ dốc cả dòng ổn định theo từng dòng (`-0.018 .. +0.022` rad/slope -> lệch nhẹ cả dòng khi viết tay)
    const lineSlope = (-0.014 + rngLine() * 0.032) * j * effDrift;
    let y = (rngLine() - 0.5) * 1.8 * j;
    for (let k = 0; k < steps; k += 1) {
      // Box-Muller xấp xỉ nhanh N(0,1) bằng tổng 3 biến đều
      const gauss = (rngLine() + rngLine() + rngLine() - 1.5) * 1.1547;
      y = y - theta * y + sigma * gauss;
    }
    const totalY = y + (xPx - lineStartX) * lineSlope * 0.45;
    const maxBound = Math.max(4, lineHeight * 0.28);
    return Math.max(-maxBound, Math.min(maxBound, totalY));
  }

  function sampleSmoothBaselineWave(xPx, lineIdx, seed, jitter) {
    return sampleOrnsteinUhlenbeckBaseline(xPx, 100, lineIdx, seed, jitter, 46, 0.55);
  }

  /**
   * Vẽ 1 ký tự Vector đã lưu bằng thuật toán Mực Bút Bi Thiên Long Vật Lý:
   * - Áp lực đầu/cuối nét (opacity 0.76–0.90) & thân nét (0.94–1.0)
   * - Đọng mực đặc trưng ngòi bi 0.5mm tại điểm hạ bút, góc cua gấp và điểm nhấc bút
   * - Hơi xước/nhạt nhẹ ở nét hất nhanh lên trên
   */
  function drawVectorGlyphBallpoint(ctx, vecRec, x, baselineY, drawW, drawH, rgb, inkAlpha, boldFactor, penStyle, rng, jitter) {
    if (!vecRec || !Array.isArray(vecRec.strokes) || !vecRec.strokes.length) return null;
    const box = vecRec.inkBox || { minX: 0.15, minY: 0.2, maxX: 0.85, maxY: 0.85 };
    const bw = Math.max(0.06, box.maxX - box.minX);
    const bh = Math.max(0.06, box.maxY - box.minY);
    const baseLineOff = Number(vecRec.baselineRatio) || 0.76;
    const topY = baselineY - drawH * ((baseLineOff - box.minY) / bh);
    const mapX = (nx) => x + ((nx - box.minX) / bw) * drawW;
    const mapY = (ny) => topY + ((ny - box.minY) / bh) * drawH;

    const isBallpoint = !penStyle || penStyle === 'ballpoint';
    const baseLineW = Math.max(1.25, drawH * 0.062 * Math.max(0.65, Math.min(2.1, boldFactor)));

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const inkCore = `rgb(${Math.max(0, rgb.r - 14)},${Math.max(0, rgb.g - 14)},${Math.max(0, rgb.b - 10)})`;
    const inkBody = `rgb(${rgb.r},${rgb.g},${rgb.b})`;

    let entryPt = null;
    let exitPt = null;

    for (let si = 0; si < vecRec.strokes.length; si++) {
      const st = vecRec.strokes[si];
      if (!Array.isArray(st) || !st.length) continue;
      const pts = st.map((p, pi) => {
        const microX = signedRand(rng) * drawW * 0.016 * jitter;
        const microY = signedRand(rng) * drawH * 0.016 * jitter;
        return {
          x: mapX(p.x) + microX,
          y: mapY(p.y) + microY,
          p: Number(p.p) || 0.75,
        };
      });
      if (!entryPt && pts.length) entryPt = pts[0];
      if (pts.length) exitPt = pts[pts.length - 1];

      // 1. Chấm đọng mực bút bi đặc trưng ở điểm đặt bút
      if (isBallpoint && pts.length) {
        ctx.fillStyle = inkCore;
        ctx.globalAlpha = Math.min(1.0, inkAlpha * 0.96);
        ctx.beginPath();
        ctx.arc(pts[0].x, pts[0].y, baseLineW * 0.62, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Vẽ từng đoạn biến thiên áp lực, góc cua & độ xước nét hất lên
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const segLen = Math.hypot(dx, dy);
        const tRatio = i / Math.max(1, pts.length - 1);
        const isUpstroke = dy < -0.6 && segLen > 2.2;
        // Nét hất nhanh lên trên mảnh hơn và hơi xước/nhạt mực nhẹ như bút bi Thiên Long thật
        const speedThin = isUpstroke ? 0.82 : Math.max(0.8, Math.min(1.14, 1.06 - segLen * 0.012));
        const endOpacity = tRatio < 0.12 || tRatio > 0.88 ? 0.84 : 0.98;
        const scratchAlpha = isBallpoint && isUpstroke ? 0.84 : 1.0;

        ctx.strokeStyle = inkBody;
        ctx.lineWidth = Math.max(0.95, baseLineW * speedThin * (0.78 + 0.35 * b.p));
        ctx.globalAlpha = Math.max(0.62, Math.min(1.0, inkAlpha * endOpacity * scratchAlpha));
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        // Đọng mực nhỏ tại các góc cua gấp (chân chữ t, l, h, u, a)
        if (isBallpoint && i >= 1 && i < pts.length - 1) {
          const c = pts[i + 1];
          const v1x = dx, v1y = dy;
          const v2x = c.x - b.x, v2y = c.y - b.y;
          const l1 = Math.hypot(v1x, v1y);
          const l2 = Math.hypot(v2x, v2y);
          if (l1 > 0.6 && l2 > 0.6) {
            const cosAng = (v1x * v2x + v1y * v2y) / (l1 * l2);
            if (cosAng < 0.35) {
              ctx.fillStyle = inkCore;
              ctx.globalAlpha = Math.min(1.0, inkAlpha * 0.92);
              ctx.beginPath();
              ctx.arc(b.x, b.y, baseLineW * 0.54, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      // 3. Điểm nhấc bút có vi chấm đọng mực nhẹ
      if (isBallpoint && pts.length > 1) {
        const pe = pts[pts.length - 1];
        ctx.fillStyle = inkCore;
        ctx.globalAlpha = Math.min(0.96, inkAlpha * 0.88);
        ctx.beginPath();
        ctx.arc(pe.x, pe.y, baseLineW * 0.46, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return { entryPt, exitPt, topY, bottomY: topY + drawH };
  }

  /**
   * Vẽ đường cong Bézier mảnh nối liền nét giữa ký tự trước -> ký tự sau (Cursive Ligature Connection)
   */
  function drawCursiveLigatureBridge(ctx, fromPt, toPt, rgb, inkAlpha, lineW, rng) {
    if (!fromPt || !toPt) return;
    const dist = Math.hypot(toPt.x - fromPt.x, toPt.y - fromPt.y);
    if (dist < 1.5 || dist > 38) return;
    ctx.save();
    ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${Math.max(0.32, Math.min(0.72, inkAlpha * 0.64)).toFixed(2)})`;
    ctx.lineWidth = Math.max(0.75, lineW * 0.56);
    ctx.lineCap = 'round';
    const midX = (fromPt.x + toPt.x) * 0.5;
    const dipY = Math.max(fromPt.y, toPt.y) + Math.min(3.5, dist * 0.16) + signedRand(rng) * 0.8;
    ctx.beginPath();
    ctx.moveTo(fromPt.x, fromPt.y);
    ctx.quadraticCurveTo(midX, dipY, toPt.x, toPt.y);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Vẽ dấu tiếng Việt ghép 2 lớp (Layer 1: Ký tự gốc · Layer 2: Dấu mũ/trăng/râu & 5 dấu thanh đặt theo đỉnh thực!)
   */
  function drawCompositeVietnameseMark(ctx, markType, cx, topY, baseY, drawW, drawH, inkFill, penThickness, glyphPool, tintCache, inkHex, forge, rng = null) {
    if (!markType) return;
    const microDx = rng ? signedRand(rng) * Math.min(1.6, drawW * 0.04) : 0;
    const microDy = rng ? signedRand(rng) * Math.min(1.2, drawH * 0.03) : 0;
    const adjCx = cx + microDx;
    const adjTopY = topY + microDy;
    const toneSlotKey =
      markType === 'acute' ? '´' :
      markType === 'grave' ? '`' :
      markType === 'hook' ? '̉' :
      markType === 'tilde' ? '˜' :
      markType === 'dot' ? '.' : '';

    // Nếu người dùng đã viết/vẽ dấu thanh thật ở Tờ Mẫu 45 Ô -> đóng dấu đúng mực thật!
    if (toneSlotKey && glyphPool?.[toneSlotKey]?.length) {
      const rawMark = glyphPool[toneSlotKey][0];
      const mKey = `mk_${toneSlotKey}_${inkHex}_${Number(penThickness || 1).toFixed(1)}`;
      let tinted = tintCache?.get(mKey);
      if (!tinted) {
        tinted = forge?.tintGlyphCanvas ? forge.tintGlyphCanvas(rawMark, inkHex, penThickness) : rawMark;
        tintCache?.set(mKey, tinted);
      }
      const mh = Math.max(6, drawH * (markType === 'dot' ? 0.16 : 0.27));
      const mw = Math.max(6, Math.min(drawW * 0.62, mh * (tinted.width / Math.max(1, tinted.height))));
      const my = markType === 'dot' ? baseY + Math.max(3, drawH * 0.08) : adjTopY - mh * 0.88;
      ctx.drawImage(tinted, adjCx - mw / 2, my, mw, mh);
      return;
    }

    // Vẽ nét dấu viết tay mềm mại cùng màu mực & độ đậm ngòi bút
    ctx.save();
    ctx.strokeStyle = inkFill;
    ctx.fillStyle = inkFill;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.25, (drawH * 0.072) * Math.max(0.7, Math.min(2.0, Number(penThickness) || 1)));
    const r = Math.max(3.5, drawW * 0.24);

    if (markType === 'circumflex') {
      ctx.beginPath();
      ctx.moveTo(adjCx - r, adjTopY - 1);
      ctx.lineTo(adjCx, adjTopY - r * 0.92);
      ctx.lineTo(adjCx + r, adjTopY - 1);
      ctx.stroke();
    } else if (markType === 'breve') {
      ctx.beginPath();
      ctx.arc(adjCx, adjTopY - r * 0.78, r * 0.82, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else if (markType === 'horn') {
      ctx.beginPath();
      ctx.moveTo(adjCx + drawW * 0.34, adjTopY + drawH * 0.12);
      ctx.quadraticCurveTo(adjCx + drawW * 0.60, adjTopY + drawH * 0.04, adjCx + drawW * 0.48, adjTopY + drawH * 0.26);
      ctx.stroke();
    } else if (markType === 'bar') {
      ctx.beginPath();
      ctx.moveTo(adjCx - drawW * 0.14, adjTopY + drawH * 0.24);
      ctx.lineTo(adjCx + drawW * 0.44, adjTopY + drawH * 0.20);
      ctx.stroke();
    } else if (markType === 'acute') {
      ctx.beginPath();
      ctx.moveTo(adjCx - r * 0.32, adjTopY - 1);
      ctx.lineTo(adjCx + r * 0.62, adjTopY - r * 1.12);
      ctx.stroke();
    } else if (markType === 'grave') {
      ctx.beginPath();
      ctx.moveTo(adjCx + r * 0.32, adjTopY - 1);
      ctx.lineTo(adjCx - r * 0.62, adjTopY - r * 1.12);
      ctx.stroke();
    } else if (markType === 'hook') {
      ctx.beginPath();
      ctx.moveTo(adjCx - r * 0.28, adjTopY - r * 0.98);
      ctx.quadraticCurveTo(adjCx + r * 0.52, adjTopY - r * 1.22, adjCx + r * 0.1, adjTopY - r * 0.45);
      ctx.lineTo(adjCx - r * 0.05, adjTopY - 1);
      ctx.stroke();
    } else if (markType === 'tilde') {
      ctx.beginPath();
      ctx.moveTo(adjCx - r * 0.82, adjTopY - r * 0.35);
      ctx.bezierCurveTo(adjCx - r * 0.28, adjTopY - r * 1.02, adjCx + r * 0.28, adjTopY + r * 0.14, adjCx + r * 0.82, adjTopY - r * 0.52);
      ctx.stroke();
    } else if (markType === 'dot') {
      ctx.beginPath();
      ctx.arc(adjCx, baseY + Math.max(3.5, drawH * 0.11), Math.max(1.4, ctx.lineWidth * 0.68), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Vẽ 1 bitmap glyph chữ tay thật với Uốn Vi Mô 4 Dải Ngang (Organic Strip Micro-Warp — v188):
   * Giúp chữ 'a' ở các cụm từ khác nhau biến thiên nhẹ hình cong, góc nghiêng & tỷ lệ — KHÔNG BAO GIỜ giống đúc 100%!
   */
  function drawOrganicWarpedSprite(ctx, sp, x, y, drawW, drawH, rng, jitter) {
    if (jitter < 0.08 || sp.height < 12 || drawH < 12) {
      ctx.drawImage(sp, x, y, drawW, drawH);
      return;
    }
    const strips = 4;
    const srcStripH = sp.height / strips;
    const dstStripH = drawH / strips;
    const phase = rng() * Math.PI * 2;
    const ampX = Math.min(2.2, drawW * 0.048 * jitter);
    for (let s = 0; s < strips; s++) {
      const sy = Math.floor(s * srcStripH);
      const sh = s === strips - 1 ? sp.height - sy : Math.ceil(srcStripH);
      const dy = y + s * dstStripH;
      const dh = s === strips - 1 ? drawH - s * dstStripH : dstStripH + 0.5;
      const dx = Math.sin(phase + s * 1.35) * ampX;
      ctx.drawImage(sp, 0, sy, sp.width, Math.max(1, sh), x + dx, dy, drawW, dh);
    }
  }

  /**
   * Tính toán vector biến thiên hữu cơ riêng cho TỪNG KÝ TỰ (Anti-Clone Character Variation — v188):
   * Hai chữ giống nhau trong cùng 1 từ (VD: 'bàn bạc', 'ba má') luôn có góc, tỷ lệ & cao độ khác nhẹ tự nhiên!
   */
  function computePerCharOrganicTransform(ch, charIdx, wordLen, rng, jitter) {
    const j = Math.max(0, Math.min(1, Number(jitter) || 0));
    const endDrift = wordLen > 1 ? ((charIdx / (wordLen - 1)) - 0.5) * 0.025 * j : 0;
    return {
      rotRad: ((signedRand(rng) * 2.6 * j) * Math.PI) / 180,
      scaleX: 1 + signedRand(rng) * 0.055 * j,
      scaleY: 1 + signedRand(rng) * 0.045 * j + endDrift,
      dy: signedRand(rng) * 1.55 * j + Math.sin(charIdx * 1.15) * 0.75 * j,
      shearDelta: signedRand(rng) * 0.045 * j,
      alphaDelta: signedRand(rng) * 0.09 * j,
    };
  }

  /**
   * Vẽ từ với bảo vệ Chống Ô Vuông Đen (Zero-Tofu Per-Char Fallback) + Biến Thể Từng Chữ + Độ Đậm Nét Bút Thật (v188):
   * - penThickness < 0.95 -> nét mảnh thanh (0.38mm)
   * - penThickness > 1.02 hoặc penPressure='heavy' -> strokeText bo tròn thật thấy rõ ngay lập tức trên Preview!
   */
  function drawWordSafeZeroTofu(ctx, wordNfc, fontFamily, parsedOtFont, weight, wordSize, inkFill, penThickness, bold, penStyle, rng, jitter, extraOpts = {}) {
    const primaryFont = `${weight} ${wordSize.toFixed(1)}px "${fontFamily}", "Patrick Hand", "Noto Sans SC", "Noto Sans TC", "Noto Sans JP", "Noto Sans KR", cursive, sans-serif`;
    const fallbackFont = `${weight} ${wordSize.toFixed(1)}px "Patrick Hand", "Mali", "Noto Sans SC", "Noto Sans TC", "Noto Sans JP", "Noto Sans KR", cursive, sans-serif`;
    const pressurePreset = PEN_PRESSURE_MODES.find((p) => p.id === extraOpts.penPressure) || PEN_PRESSURE_MODES[1];
    const effectiveThick = Math.max(0.45, Math.min(2.8, (Number(penThickness) || 1.0) * pressurePreset.mult + (bold ? 0.32 : 0)));
    const letterSpacing = Number(extraOpts.letterSpacing) || 0;
    const isCustomFace = Boolean(parsedOtFont || registeredCustomFaces.has(fontFamily));
    const chars = Array.from(wordNfc);
    const useStroke = effectiveThick > 1.03 || penStyle === 'gel' || penStyle === 'fountain';
    const strokeW = Math.max(0.35, (effectiveThick - 0.96) * wordSize * 0.068 + (penStyle === 'gel' ? 0.45 : 0));

    let sx = 0;
    const baseAlpha = ctx.globalAlpha;
    const thinAlphaMult = effectiveThick < 0.94 ? Math.max(0.55, 0.48 + effectiveThick * 0.52) : 1.0;

    for (let ci = 0; ci < chars.length; ci++) {
      const ch = chars[ci];
      const supported = !isCustomFace
        ? true
        : parsedOtFont
          ? fontSupportsChar(parsedOtFont, ch)
          : !/[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i.test(ch);
      const chosenFont = supported ? primaryFont : fallbackFont;
      ctx.font = chosenFont;
      const charW = ctx.measureText(ch).width;
      const v = computePerCharOrganicTransform(ch, ci, chars.length, rng, jitter);

      ctx.save();
      ctx.translate(sx + charW * 0.5, v.dy);
      ctx.rotate(v.rotRad);
      ctx.transform(v.scaleX, 0, v.shearDelta, v.scaleY, 0, 0);
      ctx.globalAlpha = Math.max(0.45, Math.min(1.0, (baseAlpha + pressurePreset.alphaBoost + v.alphaDelta) * thinAlphaMult));
      ctx.fillStyle = inkFill;
      ctx.fillText(ch, -charW * 0.5, 0);
      if (useStroke && strokeW > 0.28) {
        ctx.strokeStyle = inkFill;
        ctx.lineWidth = strokeW;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.strokeText(ch, -charW * 0.5, 0);
      }
      ctx.restore();

      sx += charW * (0.985 + signedRand(rng) * 0.03 * jitter) + letterSpacing;
    }
    return sx;
  }

  function drawHandwrittenRun(ctx, runText, startX, baselineY, opts, rng) {
    const {
      fontFamily,
      fontSize,
      inkHex,
      penThickness,
      penStyle = 'ballpoint',
      penPressure = 'normal',
      slantDeg = 0,
      letterSpacing = 0,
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
    const totalSlantDeg = (Number(slantDeg) || 0) + (activeSample?.slantDeg ? Number(activeSample.slantDeg) : 0);
    const slantRad = totalSlantDeg ? (totalSlantDeg * Math.PI) / 180 : 0;
    const shearX = slantRad ? -Math.tan(Math.max(-0.35, Math.min(0.42, slantRad))) : 0;
    const sampleScaleX = activeSample?.scaleX ? Math.max(0.74, Math.min(1.18, Number(activeSample.scaleX))) : 1;
    const penPreset = PEN_STYLES.find((p) => p.id === penStyle) || PEN_STYLES[0];
    const parsedOtFont = parsedOpentypeFonts.get(fontFamily) || null;
    const forge = global.NoirHandwritingFontForge || NS.handwritingFontForge || null;
    const tintCache = (activeSample && (activeSample._tintCache = activeSample._tintCache || new Map())) || null;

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
    const pageProgress = Math.max(0, Math.min(1, Number(opts.pageProgress) || 0));
    const lineIndex = Number(opts.lineIndex) || 0;
    const runSeed = Number(opts.seed) || 42;
    const isLightPaper = opts.paperBg !== 'blackboard';

    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        // Thuật toán 5: Biến thiên khoảng cách từ hữu cơ (12px–20px tỷ lệ theo cỡ chữ) thay vì đều chằn chặn!
        const baseSp = Math.max(fontSize * 0.34, ctx.measureText(part).width);
        const spVar = 0.82 + rng() * 0.44 * Math.max(0.35, jitter);
        x += baseSp * spVar;
        continue;
      }
      // v227: Tầng 1 Ngoáy Vị Trí So Với Dòng Kẻ (Baseline Kinematics theo tỷ lệ chiều cao thân chữ H = x-height):
      // Bỏ kẹp dy ±1.45px -> tách đủ 3 biến: ruleAffinity (-0.25H..+0.35H), wordJumpSigma (0.03H..0.28H), lineArcDrift!
      const wordNfc = part.normalize('NFC');
      const dnaRef = activeSample?.morphoDNA || opts.morphoDNA || null;
      const scrawlModeMult = opts.scrawlPreset === 'fast_scrawl' ? 1.25 : (opts.scrawlPreset === 'neat' ? 0.60 : 1.0);
      const szVarAmp = Math.min(0.28, (Number(dnaRef?.sizeVariance ?? 0.14) * scrawlModeMult));
      const szScale = Math.max(0.76, Math.min(1.26, 1 + signedRand(rng) * szVarAmp));
      const wordSize = fontSize * szScale;
      const xHeightPx = wordSize * 0.48;
      const ruleAffinityPx = Number(dnaRef?.ruleAffinity ?? 0) * xHeightPx;
      const wordJumpPx = signedRand(rng) * Number(dnaRef?.wordJumpSigma ?? 0.12) * xHeightPx * scrawlModeMult;
      const lineArcVal = Number(dnaRef?.lineArcDrift ?? 0.10);
      const ouDrift = Number(dnaRef?.baselineDriftPerLine ?? Math.min(1.0, lineArcVal * 3.8)) * scrawlModeMult;
      const waveDy = sampleOrnsteinUhlenbeckBaseline(x, lineStartX, lineIndex, runSeed, Math.max(0.35, jitter), opts.lineSpacing || 46, ouDrift);
      const lineProgressRatio = Math.max(0, Math.min(1, (x - lineStartX) / Math.max(240, 920)));
      const lineArcPx = Math.sin(lineProgressRatio * Math.PI * 1.15 + lineIndex * 0.9) * lineArcVal * xHeightPx * 0.95;
      const fatigueSlope = pageProgress * 1.15 * jitter;
      const dy = ruleAffinityPx + wordJumpPx + lineArcPx + waveDy * 0.65;
      const rot = ((signedRand(rng) * 2.4 * Math.max(0.4, jitter) * scrawlModeMult + fatigueSlope * 0.45) * Math.PI) / 180;
      const inkAlpha = Math.max(0.70, Math.min(0.98, penPreset.alphaBase + signedRand(rng) * 0.12 * jitter));
      const inkFill = `rgba(${rgb.r},${rgb.g},${rgb.b},${inkAlpha.toFixed(2)})`;

      const glyphPool = activeSample?.glyphPool || null;
      const vectorGlyphs = activeSample?.vectorGlyphs || null;
      const sprites = activeSample?.glyphSprites || null;
      const skeletonMap = activeSample?.skeletonMap || null;
      const altSkeletonMap = activeSample?.altSkeletonMap || null;
      const activeMorphoDNA = activeSample?.morphoDNA || opts.morphoDNA || null;
      const paraLib = global.NoirHandwritingParametricGlyphs || NS.handwritingParametricGlyphs || null;
      const phys = global.NoirHandwritingPhysics || NS.handwritingPhysics || null;
      const wordChars = Array.from(wordNfc);
      const decompFn = forge?.decomposeVietnameseNfd;

      // v208: Unified Organic Physical Single-Stroke Skeleton Branch!
      // Xóa lỗi nhân ba góc nghiêng, xóa lỗi đốt hạt đậu multiply, nâng chuẩn kích thước ô ly, thêm sóng dòng đa tần số & xước mực bút bi!
      const useUnifiedSkeletonMode =
        Boolean(phys) &&
        ((skeletonMap && Object.keys(skeletonMap).length > 0) || Boolean(activeMorphoDNA && paraLib));
      if (useUnifiedSkeletonMode) {
        ctx.save();
        ctx.translate(x, baselineY + dy);
        // v222: Dao động độ dốc từ 2 chiều [-0.045, +0.055] rad thay vì luôn nghiêng cùng 1 phía!
        const rawTiltRad = (Number(activeMorphoDNA?.wordTiltDeg ?? 2.2) * Math.PI) / 180;
        const wordTiltRad = Math.max(-0.045, Math.min(0.055, rawTiltRad * signedRand(rng) * 1.25 * scrawlModeMult + 0.004 * scrawlModeMult));
        const wordRot = rot + wordTiltRad;
        if (Math.abs(wordRot) > 0.0005) ctx.rotate(wordRot);
        if (isLightPaper) ctx.globalCompositeOperation = 'multiply';
        let sx = 0;
        let prevExit = null;
        const markovPick = phys.createMarkovAntiRepeatSelector(runSeed + lineIndex * 97 + Math.round(x));
        const isPrintSharpFam = (activeMorphoDNA?.skeletonFamily || activeMorphoDNA?.archetype) === 'print_sharp';
        const rawLigProb = Number(activeMorphoDNA?.connectionRate ?? activeMorphoDNA?.cursiveConnectionProb ?? opts.cursiveConnectionProb ?? 0.42);
        const ligProb = isPrintSharpFam || rawLigProb <= 0.08 ? 0 : rawLigProb;
        const nibMm = Number(activeMorphoDNA?.nibSizeMm ?? opts.nibSizeMm ?? 0.5);
        const nibBaseScale = nibMm >= 0.7 ? 1.24 : (nibMm <= 0.38 ? 0.78 : 1.0);
        const messLevel = Math.min(1.0, Number(activeMorphoDNA?.messiness ?? 0.52) * scrawlModeMult);
        const pressureContrast = Number(activeMorphoDNA?.pressureContrast ?? 0.58);
        const inkDryness = Number(activeMorphoDNA?.inkDryness ?? 0.22);
        const waveAmp = Number(activeMorphoDNA?.charBounce ?? 0.10) * xHeightPx;
        const prevFloorArr = opts.prevLineFloorY || null;
        const curFloorArr = opts.curLineFloorY || null;
        // v208: Kích thước ô chuẩn vở ô ly (khắc phục lỗi chữ nhỏ 35% ở v207!)
        const boxH = wordSize * 1.56;
        const boxW = wordSize * 1.18;

        // v210/v227: Bộ kiểm định chất lượng chữ cắt từ ảnh thật + Khung xương đa họ v227
        const effectiveDna = activeMorphoDNA
          ? {
              ...activeMorphoDNA,
              messiness: messLevel,
              scrawlEntropy: Math.min(1.0, Number(activeMorphoDNA.scrawlEntropy ?? 0.54) * scrawlModeMult),
            }
          : null;
        const cjkLib = NS.handwritingCjkStrokeEngine || global.NoirHandwritingCjkStrokeEngine;
        let prevVarIdx = -1;
        for (let ci = 0; ci < wordChars.length; ci++) {
          const ch = wordChars[ci];
          const nextCh = ci + 1 < wordChars.length ? wordChars[ci + 1] : '';
          const baseCh = decompFn ? decompFn(ch).base : ch;
          const hasAlt = Boolean(altSkeletonMap?.[ch]);
          const vIdx = markovPick(ch, hasAlt);
          const floorBin = Math.max(0, Math.min(127, Math.floor((x + sx) / 16)));
          const prevBotAtBin = prevFloorArr ? prevFloorArr[floorBin] : 0;
          const estMarkTopY = baselineY + dy - boxH * 0.74;
          const needsFloorGuard = Boolean(prevBotAtBin > 0 && estMarkTopY < prevBotAtBin + xHeightPx * 0.12);
          const floorPushDownPx = needsFloorGuard
            ? Math.min(xHeightPx * 0.18, (prevBotAtBin + xHeightPx * 0.12) - estMarkTopY)
            : 0;
          // Ưu tiên 1: Chữ thật cắt từ ảnh vở ô ly — CHỈ DÙNG KHI ĐẠT CHUẨN HÌNH HỌC (0% vạch dọc `||`!)
          const candReal = (vIdx === 1 && hasAlt ? altSkeletonMap[ch] : null) || skeletonMap?.[ch] || null;
          let skel = validateRealGlyphSkeleton(ch, candReal, baseCh) ? candReal : null;
          const pSeed = (runSeed * 313 + lineIndex * 1009 + (ci + 1) * 73 + Math.round(x * 3)) >>> 0;
          // Ưu tiên 2: Khung xương đa họ Int8 (Latin/Việt + 92 Kana + 11.172 Hangul + 66 Cyrillic) với 3 biến thể/ký tự!
          if (!skel?.strokes?.length && paraLib?.morphParametricSkeleton) {
            const globalCharIdx = lineIndex * 72 + Math.round((x - lineStartX) / Math.max(8, wordSize * 0.45)) + ci;
            const pSkel = paraLib.morphParametricSkeleton(ch, effectiveDna, pSeed, {
              wordText: word,
              prevVarIdx,
              charIndex: ci,
              wordLength: wordChars.length,
              globalCharIndex: globalCharIdx,
              lineSeed: runSeed + lineIndex * 131,
              nextCharIsAscender: Boolean(nextCh && paraLib.isAscenderChar?.(nextCh)),
              compressMarkY: needsFloorGuard,
            });
            if (pSkel?.strokes?.length) {
              if (Number.isInteger(pSkel.variantIdx)) prevVarIdx = pSkel.variantIdx;
              skel = {
                ...pSkel,
                strokes: pSkel.strokes.map((arr) => ({ pts: arr.map((pt) => ({ x: pt.x, y: pt.y, p: pt.p, r: 1.08 })) })),
              };
            }
          }
          // Ưu tiên 2B (v244): Hán tự / Kanji qua 8 nét Vĩnh Tự Bát Pháp × 3 = 24 biến thể (`hanzi-writer-data` + Offline Thinning)
          if (!skel?.strokes?.length && cjkLib?.isCjkIdeograph?.(ch)) {
            const cSkel = cjkLib.buildCjkHandwrittenSkeleton(ch, effectiveDna, pSeed, {
              wordText: word,
              charIndex: ci,
              prevVarIdx,
              fontSize: wordSize,
            });
            if (cSkel?.strokes?.length) {
              if (Number.isInteger(cSkel.variantIdx)) prevVarIdx = cSkel.variantIdx;
              skel = {
                ...cSkel,
                strokes: cSkel.strokes.map((arr) => ({ pts: arr.map((pt) => ({ x: pt.x, y: pt.y, p: pt.p, r: 1.06 })) })),
              };
            }
          }
          if (!skel?.strokes?.length && skeletonMap?.[baseCh]?.strokes?.length && validateRealGlyphSkeleton(baseCh, skeletonMap[baseCh], baseCh)) {
            skel = skeletonMap[baseCh];
          }

          if (!skel?.strokes?.length) {
            const cw = ctx.measureText(ch).width;
            ctx.save();
            ctx.fillStyle = inkFill;
            const fbSlant = Math.tan((Math.max(-14, Math.min(22, Number(effectiveDna?.slantDeg ?? 5))) * Math.PI) / 180) * 0.45;
            ctx.translate(sx, 0);
            ctx.transform(1, 0, -fbSlant, 1, 0, 0);
            ctx.font = `${weight} ${Math.round(wordSize * 0.94)}px "${fontFamily}", "Noto Sans SC", "Noto Sans TC", "Noto Sans JP", "Noto Sans KR", "Patrick Hand", sans-serif`;
            ctx.fillText(ch, 0, 0);
            ctx.restore();
            prevExit = null;
            sx += cw + letterSpacing;
            continue;
          }

          const colAdj = phys.computeVerticalCollisionAdjustment(ch, wordSize * 0.25, wordSize * 0.38);
          const glyphScaleY = colAdj.scaleY * (1 + signedRand(rng) * (0.04 + messLevel * 0.06));
          // Sóng dòng đa tần số hữu cơ (không còn sóng sin đều chằn chặn!)
          const charWaveY =
            (Math.sin((x + sx) * 0.024 + lineIndex * 1.7) * 0.65 +
             Math.sin((x + sx) * 0.071 + runSeed * 0.3) * 0.35) * waveAmp +
            signedRand(rng) * wordSize * messLevel * 0.035;
          const baselineAnchor = skel.baselineNorm || 0.72;
          const gOffY = -boxH * baselineAnchor * glyphScaleY + colAdj.nudgeY + charWaveY + floorPushDownPx;
          if (curFloorArr) {
            const actualBotY = baselineY + dy + gOffY + (skel.glyphMaxYNorm || 0.75) * boxH * glyphScaleY;
            if (actualBotY > curFloorArr[floorBin]) curFloorArr[floorBin] = actualBotY;
            if (floorBin + 1 < 128 && actualBotY > curFloorArr[floorBin + 1]) curFloorArr[floorBin + 1] = actualBotY;
          }

          // Nét nối chữ Cubic Bézier liền mạch tự nhiên (thuôn mảnh hơn nét chính)
          const curEntry = skel.entryAnchor ? {
            x: sx + skel.entryAnchor.x * boxW,
            y: gOffY + skel.entryAnchor.y * boxH * glyphScaleY,
          } : null;
          if (prevExit && curEntry && rng() < ligProb && /[a-zà-ỹ]/.test(ch)) {
            const distLig = Math.hypot(curEntry.x - prevExit.x, curEntry.y - prevExit.y);
            if (distLig > 1.0 && distLig < wordSize * 1.55) {
              ctx.save();
              ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${Math.max(0.42, inkAlpha * (0.78 - inkDryness * 0.22)).toFixed(2)})`;
              ctx.lineWidth = Math.max(0.65, Number(penThickness) * nibBaseScale * 0.58);
              ctx.lineCap = 'round';
              const c1x = prevExit.x + (curEntry.x - prevExit.x) * 0.36;
              const c1y = prevExit.y + Math.min(4.2, distLig * 0.16);
              const c2x = prevExit.x + (curEntry.x - prevExit.x) * 0.70;
              const c2y = curEntry.y + Math.min(3.5, distLig * 0.12);
              ctx.beginPath();
              ctx.moveTo(prevExit.x, prevExit.y);
              ctx.bezierCurveTo(c1x, c1y, c2x, c2y, curEntry.x, curEntry.y);
              ctx.stroke();
              ctx.restore();
            }
          }

          // v228 (Gate G8): Bật chuẩn perfect-freehand kể cả khi dùng perfectFreehandMini (export getStroke + drawStrokeOutline)
          // kết hợp áp lực bút sinh cơ học `p(u)` trực tiếp (`simulatePressure: false`, `smoothing: 0.50`, `streamline: 0.38`)!
          const pfLib = global.NoirPerfectFreehand || NS.perfectFreehand || global.PerfectFreehandMini || null;
          const usePerfectFreehand = Boolean(pfLib?.getStroke);
          const strokeWeightMult = nibBaseScale * Number(penThickness) * Number(activeMorphoDNA?.strokeWeightScale || 1.0);
          const taperAmt = Number(activeMorphoDNA?.strokeTaper ?? 0.52);
          const isGelOrFountain = /gel|fountain|muc|mực/i.test(String(opts.nibType || opts.penType || ''));

          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (const st of skel.strokes) {
            const rawPts = Array.isArray(st?.pts) ? st.pts : [];
            if (rawPts.length < 1) continue;
            // v228 Guard (Gate G6): Lọc sạch mọi tọa độ NaN/Infinity; ưu tiên áp lực sinh cơ học `pt.p` đã tính sẵn!
            const mapped = [];
            for (let pi = 0; pi < rawPts.length; pi++) {
              const pt = rawPts[pi];
              const px = sx + Number(pt?.x) * boxW;
              const py = gOffY + Number(pt?.y) * boxH * glyphScaleY;
              if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
              let pDir;
              if (Number.isFinite(Number(pt?.p))) {
                pDir = Math.max(0.28, Math.min(0.90, Number(pt.p)));
              } else {
                const prev = pi > 0 ? rawPts[pi - 1] : pt;
                const dyDir = Number.isFinite(Number(pt?.y) - Number(prev?.y)) ? Number(pt.y) - Number(prev.y) : 0;
                pDir = Math.max(0.28, Math.min(0.90, 0.56 + dyDir * 1.2 * pressureContrast));
              }
              mapped.push({
                x: px,
                y: py,
                pressure: pDir,
                r: Number.isFinite(Number(pt?.r)) ? Number(pt.r) : 1.08,
              });
            }
            if (mapped.length === 1) {
              mapped.push({ x: mapped[0].x + 0.15, y: mapped[0].y + 0.15, pressure: 0.58, r: mapped[0].r });
            }
            if (mapped.length < 2) continue;

            if (usePerfectFreehand && mapped.length >= 2) {
              const strokeSize = Math.max(1.25, Math.min(4.6, 2.25 * strokeWeightMult));
              // v244: Áp lực sinh cơ học thật (`simulatePressure: false`) + làm mềm hữu cơ `smoothing: 0.52, streamline: 0.45`
              const outline = pfLib.getStroke(mapped, {
                size: strokeSize,
                thinning: isGelOrFountain ? 0.36 : 0.30,
                smoothing: 0.52,
                streamline: 0.45,
                taperStart: strokeSize * (0.45 + taperAmt * 0.9),
                taperEnd: strokeSize * (0.65 + taperAmt * 1.2),
                simulatePressure: false,
              });
              const safeDrawOutline = (c2d, poly) => {
                if (typeof pfLib.drawOutlinePolygon === 'function') {
                  pfLib.drawOutlinePolygon(c2d, poly, true);
                  return;
                }
                c2d.beginPath();
                const getX = (p) => (Array.isArray(p) ? p[0] : p.x);
                const getY = (p) => (Array.isArray(p) ? p[1] : p.y);
                c2d.moveTo(getX(poly[0]), getY(poly[0]));
                for (let k = 0; k < poly.length; k++) {
                  const pA = poly[k], pB = poly[(k + 1) % poly.length];
                  c2d.quadraticCurveTo(getX(pA), getY(pA), (getX(pA) + getX(pB)) * 0.5, (getY(pA) + getY(pB)) * 0.5);
                }
                c2d.closePath();
                c2d.fill();
              };
              if (outline && outline.length >= 3) {
                const bodyAlpha = Math.max(0.74, Math.min(0.96, inkAlpha * (1.0 - inkDryness * 0.18 + signedRand(rng) * 0.06)));
                ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${(bodyAlpha * 0.22).toFixed(2)})`;
                ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${(bodyAlpha * 0.20).toFixed(2)})`;
                ctx.lineWidth = 0.45;
                safeDrawOutline(ctx, outline);
                ctx.stroke();
                ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${bodyAlpha.toFixed(2)})`;
                safeDrawOutline(ctx, outline);
                continue;
              }
            }

            // Dự phòng an toàn nếu perfect-freehand chưa nạp
            const segCount = mapped.length - 1;
            for (let pi = 0; pi < segCount; pi++) {
              const pPrev = pi > 0 ? mapped[pi - 1] : null;
              const pCurr = mapped[pi];
              const pNext = mapped[pi + 1];
              const startPt = pi === 0 ? pCurr : { x: (pPrev.x + pCurr.x) * 0.5, y: (pPrev.y + pCurr.y) * 0.5 };
              const endPt = pi === segCount - 1 ? pNext : { x: (pCurr.x + pNext.x) * 0.5, y: (pCurr.y + pNext.y) * 0.5 };

              const dxS = endPt.x - startPt.x;
              const dyS = endPt.y - startPt.y;
              const segLen = Math.hypot(dxS, dyS) || 0.01;
              const dirNorm = dyS / segLen;
              const dirPressure = 1.0 + dirNorm * 0.24 * pressureContrast;
              const uPos = pi / Math.max(1, segCount - 1);
              const taper = (uPos < 0.12 ? 0.78 + (uPos / 0.12) * 0.22 : 1.0) * (uPos > 0.88 ? 0.74 + ((1 - uPos) / 0.12) * 0.26 : 1.0);
              const pooledR = phys.computeCurvatureInkRadius(
                pPrev,
                pCurr,
                pNext,
                pCurr.r * 0.84 * dirPressure * taper * strokeWeightMult
              );
              const segAlpha = Math.max(
                0.48,
                Math.min(0.96, inkAlpha * (1.0 - inkDryness * (dirNorm < -0.25 ? 0.34 : 0.10) + signedRand(rng) * 0.06))
              );
              ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${segAlpha.toFixed(2)})`;
              ctx.lineWidth = Math.max(0.75, Math.min(4.2, pooledR));
              ctx.beginPath();
              ctx.moveTo(startPt.x, startPt.y);
              if (pi > 0 && pi < segCount - 1) {
                ctx.quadraticCurveTo(pCurr.x, pCurr.y, endPt.x, endPt.y);
              } else {
                ctx.lineTo(endPt.x, endPt.y);
              }
              ctx.stroke();
            }
          }

          prevExit = skel.exitAnchor && /[a-zà-ỹ]/.test(ch) ? {
            x: sx + skel.exitAnchor.x * boxW,
            y: gOffY + skel.exitAnchor.y * boxH * glyphScaleY,
          } : null;
          const jitterW = 1 + signedRand(rng) * (0.04 + messLevel * 0.06);
          const minAdv = /[il1.,!':;]/.test(ch) ? wordSize * 0.20 : wordSize * 0.32;
          sx += Math.max(minAdv, (skel.advanceWidth || 0.50) * boxW * jitterW) + letterSpacing;
        }
        ctx.restore();
        // KHÔNG nhân thêm `sampleScaleX` lần 2 vì `morphParametricSkeleton` đã áp `bowlAspectRatio` vào `advanceWidth`!
        x += sx + signedRand(rng) * (1.1 + messLevel * 1.4) * jitter;
        continue;
      }

      const resolveGlyphForChar = (ch) => {
        if (!glyphPool && !sprites && !vectorGlyphs) return null;
        const pick = (k) => {
          const vecArr = vectorGlyphs?.[k];
          const bmpArr = glyphPool?.[k];
          if (vecArr?.length) {
            const vIdx = Math.floor(rng() * vecArr.length);
            return { rawSp: bmpArr?.[vIdx] || bmpArr?.[0] || null, vecRec: vecArr[vIdx], key: k, variantIdx: vIdx };
          }
          if (bmpArr?.length) {
            const vIdx = Math.floor(rng() * bmpArr.length);
            return { rawSp: bmpArr[vIdx], vecRec: null, key: k, variantIdx: vIdx };
          }
          if (sprites?.[k]) return { rawSp: sprites[k], vecRec: null, key: k, variantIdx: 0 };
          return null;
        };
        const exact = pick(ch);
        if (exact) return { ...exact, needShapeMark: '', needToneMark: '', hasTopShape: false, isDotlessI: false, isUpperScale: false };
        const info = decompFn ? decompFn(ch) : null;
        if (!info) return null;
        // Chữ viết hoa chưa được vẽ riêng -> ưu tiên vẽ bằng nét font viết tay chuẩn hoa thay vì phóng to thô chữ thường!
        if (info.isUpper) {
          const upperExact = pick(ch);
          if (upperExact) return { ...upperExact, needShapeMark: '', needToneMark: '', hasTopShape: info.hasTopShape, isDotlessI: false, isUpperScale: false };
          const upperBase = info.baseChar ? pick(info.baseChar.toUpperCase()) : null;
          if (upperBase) {
            return { ...upperBase, needShapeMark: '', needToneMark: info.toneMark, hasTopShape: info.hasTopShape, isDotlessI: false, isUpperScale: false };
          }
          return null; // Fall back về chữ hoa viết tay sạch sẽ (bảo toàn 100% viết hoa đầu dòng/đầu câu!)
        }
        // 1. Thử khớp chữ gốc có mũ/trăng/râu/đ (ví dụ ệ -> ê + nặng, ắ -> ă + sắc, ữ -> ư + ngã, đ -> đ)
        if (info.baseChar) {
          const hitBase = pick(info.baseChar);
          if (hitBase) {
            return {
              ...hitBase,
              needShapeMark: info.isCrossbarD && info.baseChar !== 'đ' ? 'bar' : '',
              needToneMark: info.toneMark,
              hasTopShape: info.hasTopShape,
              isDotlessI: info.isDotlessI,
              isUpperScale: false,
            };
          }
        }
        // 2. Thử khớp chữ gốc ASCII (ví dụ ệ -> e + circumflex + dot, đ -> d + bar)
        if (info.baseAscii) {
          const hitAscii = pick(info.baseAscii);
          if (hitAscii) {
            return {
              ...hitAscii,
              needShapeMark: info.shapeMark || (info.isCrossbarD ? 'bar' : ''),
              needToneMark: info.toneMark,
              hasTopShape: info.hasTopShape,
              isDotlessI: info.isDotlessI,
              isUpperScale: false,
            };
          }
        }
        return null;
      };
      const hasAnyRealGlyph =
        Boolean(glyphPool || sprites || vectorGlyphs) &&
        wordChars.length > 0 &&
        wordChars.some((ch) => Boolean(resolveGlyphForChar(ch)));

      ctx.save();
      if (isLightPaper) ctx.globalCompositeOperation = 'multiply';
      ctx.translate(x, baselineY + dy);
      ctx.rotate(rot);
      const totalShearX = shearX - (fatigueSlope * 0.012);
      if (totalShearX || sampleScaleX !== 1) ctx.transform(sampleScaleX, 0, totalShearX, 1, 0, 0);

      let wWidth = 0;
      const allowGlyphStamp =
        hasAnyRealGlyph &&
        (activeSample?.hasLabeledGlyphs === true ||
          activeSample?.mode === 'guided_sheet_to_ttf' ||
          activeSample?.mode === 'compact_45_vi' ||
          activeSample?.mode === 'quick_draw' ||
          activeSample?.mode === 'glyph_grid' ||
          activeSample?.useGlyphMixing === true);
      if (allowGlyphStamp) {
        let sx = 0;
        let prevExitPt = null;
        let prevLowerCh = '';
        const safeFallbackFont = `${weight} ${wordSize.toFixed(1)}px "${fontFamily}", "Patrick Hand", "Mali", cursive, sans-serif`;
        ctx.font = safeFallbackFont;
        ctx.fillStyle = inkFill;
        const pressurePreset = PEN_PRESSURE_MODES.find((p) => p.id === penPressure) || PEN_PRESSURE_MODES[1];
        const boldFactor = Math.max(0.5, Math.min(2.5, (Number(penThickness) || 1.0) * pressurePreset.mult + (bold ? 0.25 : 0)));
        for (let ci = 0; ci < wordChars.length; ci++) {
          const ch = wordChars[ci];
          const lowerCh = ch.toLowerCase();
          const resolved = resolveGlyphForChar(ch);
          const v = computePerCharOrganicTransform(ch, ci, wordChars.length, rng, jitter);
          if (resolved && (resolved.vecRec || resolved.rawSp)) {
            const isTall = resolved.isUpperScale || /[A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂĐĨŨƠƯ0-9bdfhklt]/.test(ch);
            const hasDesc = !resolved.isUpperScale && /[gjpqy]/.test(ch);
            const drawH = wordSize * (isTall ? 1.02 : hasDesc ? 0.94 : 0.72) * v.scaleY;
            let aspect = 0.65;
            if (resolved.vecRec?.inkBox) {
              const bx = resolved.vecRec.inkBox;
              aspect = Math.max(0.25, (bx.maxX - bx.minX) / Math.max(0.08, bx.maxY - bx.minY));
            } else if (resolved.rawSp) {
              aspect = resolved.rawSp.width / Math.max(1, resolved.rawSp.height);
            }
            const drawW = Math.max(wordSize * 0.26, Math.min(wordSize * 0.98, drawH * aspect)) * v.scaleX;
            const yOff = hasDesc ? -drawH * 0.62 : -drawH * 0.88;
            let curEntryPt = { x: sx + drawW * 0.14, y: v.dy - drawH * 0.24 };
            let curExitPt = { x: sx + drawW * 0.86, y: v.dy - drawH * 0.16 };
            let markTopY = yOff + v.dy;
            let markBottomY = yOff + v.dy + drawH;

            if (resolved.vecRec) {
              const geom = drawVectorGlyphBallpoint(
                ctx,
                resolved.vecRec,
                sx,
                v.dy,
                drawW,
                drawH,
                rgb,
                Math.max(0.65, Math.min(1.0, inkAlpha + pressurePreset.alphaBoost + v.alphaDelta)),
                boldFactor,
                penStyle,
                rng,
                jitter
              );
              if (geom?.entryPt) curEntryPt = geom.entryPt;
              if (geom?.exitPt) curExitPt = geom.exitPt;
              if (Number.isFinite(geom?.topY)) markTopY = geom.topY;
              if (Number.isFinite(geom?.bottomY)) markBottomY = geom.bottomY;
            } else if (resolved.rawSp) {
              const cacheKey = `${resolved.key}_${resolved.variantIdx}_${inkHex}_${boldFactor.toFixed(1)}`;
              let sp = tintCache?.get(cacheKey);
              if (!sp) {
                sp = forge?.tintGlyphCanvas ? forge.tintGlyphCanvas(resolved.rawSp, inkHex, boldFactor) : resolved.rawSp;
                tintCache?.set(cacheKey, sp);
              }
              ctx.save();
              ctx.translate(sx + drawW * 0.5, yOff + v.dy + drawH * 0.5);
              ctx.rotate(v.rotRad);
              ctx.transform(1, 0, v.shearDelta, 1, 0, 0);
              ctx.globalAlpha = Math.max(0.62, Math.min(0.98, inkAlpha + pressurePreset.alphaBoost + v.alphaDelta));
              drawOrganicWarpedSprite(ctx, sp, -drawW * 0.5, -drawH * 0.5, drawW, drawH, rng, jitter);
              // Hiệu ứng chấm đọng mực nhẹ đặc trưng ngòi bi Thiên Long ở chân nét
              if (!penStyle || penStyle === 'ballpoint') {
                ctx.fillStyle = `rgba(${Math.max(0, rgb.r - 16)},${Math.max(0, rgb.g - 16)},${Math.max(0, rgb.b - 12)},0.42)`;
                ctx.beginPath();
                ctx.arc(drawW * 0.34, drawH * 0.36, Math.max(0.9, wordSize * 0.032), 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.restore();
            }

            // Thuật toán 2: Nối nét chữ tự nhiên (Cursive Ligature) giữa 2 ký tự liền kề trong từ
            if (prevExitPt && ci > 0) {
              const pairKey = prevLowerCh + lowerCh;
              const shouldConnect = CURSIVE_VN_PAIRS.has(pairKey) || (/[a-zà-ỹ]/.test(prevLowerCh) && /[a-zà-ỹ]/.test(lowerCh) && rng() < 0.58);
              if (shouldConnect) {
                drawCursiveLigatureBridge(ctx, prevExitPt, curEntryPt, rgb, inkAlpha, Math.max(1.1, wordSize * 0.048 * boldFactor), rng);
              }
            }
            prevExitPt = curExitPt;
            prevLowerCh = lowerCh;

            // Thuật toán 4: Ghép dấu tiếng Việt 2 lớp chuẩn tọa độ đỉnh thực (né dấu mũ & đáy thật cho dấu nặng!)
            const markCx = sx + drawW * 0.5;
            if (resolved.needShapeMark) {
              drawCompositeVietnameseMark(ctx, resolved.needShapeMark, markCx, markTopY, markBottomY, drawW, drawH, inkFill, boldFactor, glyphPool, tintCache, inkHex, forge, rng);
              if (resolved.needShapeMark === 'circumflex' || resolved.needShapeMark === 'breve') {
                markTopY -= drawH * 0.22;
              }
            }
            if (resolved.needToneMark) {
              const hasCircOrBreve = Boolean(resolved.needShapeMark || resolved.hasTopShape);
              const toneCx = markCx + (hasCircOrBreve && resolved.needToneMark !== 'dot' ? drawW * 0.2 : 0);
              const toneTopY = resolved.hasTopShape && !resolved.needShapeMark ? markTopY - drawH * 0.06 : markTopY;
              drawCompositeVietnameseMark(ctx, resolved.needToneMark, toneCx, toneTopY, markBottomY, drawW, drawH, inkFill, boldFactor, glyphPool, tintCache, inkHex, forge, rng);
            }
            sx += drawW * (0.84 + signedRand(rng) * 0.05 * jitter) + letterSpacing;
          } else {
            ctx.save();
            ctx.translate(sx, v.dy);
            ctx.rotate(v.rotRad);
            ctx.transform(v.scaleX, 0, v.shearDelta, v.scaleY, 0, 0);
            ctx.globalAlpha = Math.max(0.6, Math.min(0.98, inkAlpha + pressurePreset.alphaBoost + v.alphaDelta));
            ctx.font = safeFallbackFont;
            ctx.fillStyle = inkFill;
            ctx.fillText(ch, 0, 0);
            if (boldFactor > 1.05) {
              ctx.strokeStyle = inkFill;
              ctx.lineWidth = Math.max(0.35, (boldFactor - 0.96) * wordSize * 0.062);
              ctx.lineJoin = 'round';
              ctx.strokeText(ch, 0, 0);
            }
            ctx.restore();
            const cw = ctx.measureText(ch).width;
            prevExitPt = /[a-zà-ỹ]/i.test(ch) ? { x: sx + cw * 0.85, y: v.dy - wordSize * 0.14 } : null;
            prevLowerCh = lowerCh;
            sx += cw * (0.95 + signedRand(rng) * 0.04 * jitter) + letterSpacing;
          }
        }
        wWidth = sx * sampleScaleX;
      } else if (useOpentypeVectorJitter && parsedOtFont && drawOpentypeJitteredWord(ctx, wordNfc, parsedOtFont, wordSize, jitter, rng, inkFill)) {
        wWidth = (parsedOtFont.getAdvanceWidth ? parsedOtFont.getAdvanceWidth(wordNfc, wordSize) : ctx.measureText(wordNfc).width) * sampleScaleX;
      } else {
        wWidth =
          drawWordSafeZeroTofu(ctx, wordNfc, fontFamily, parsedOtFont, weight, wordSize, inkFill, penThickness, bold, penStyle, rng, jitter, {
            penPressure,
            letterSpacing,
          }) *
          sampleScaleX;
      }
      ctx.restore();

      x += wWidth + signedRand(rng) * 1.1 * jitter;
    }

    // Gạch xóa viết tay tự nhiên bằng 1–2 nét chéo lệch góc [-8°, +12°] đậm mực hơn (v222)
    if (strike && runText.trim()) {
      ctx.save();
      const spanW = Math.max(12, x - lineStartX);
      const midY = baselineY - fontSize * 0.32;
      const angle1Deg = -8 + rng() * 20; // [-8°, +12°]
      const dy1 = Math.tan((angle1Deg * Math.PI) / 180) * spanW * 0.32;
      ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.94)`;
      ctx.lineWidth = Math.max(1.9, penThickness * 1.85);
      drawRoughLine(ctx, lineStartX - 3, midY - dy1 * 0.5, x + 3, midY + dy1 * 0.5, rng, 2.6, penStyle);
      if (rng() < 0.72) {
        const angle2Deg = -6 + rng() * 16;
        const dy2 = Math.tan((angle2Deg * Math.PI) / 180) * spanW * 0.25;
        ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.88)`;
        ctx.lineWidth = Math.max(1.5, penThickness * 1.45);
        drawRoughLine(ctx, lineStartX - 1, midY + 2.5 - dy2 * 0.4, x + 2, midY - 2.0 + dy2 * 0.4, rng, 2.1, penStyle);
      }
      ctx.restore();
    }

    return x;
  }

  /**
   * Thuật toán 1 (v211 FIX TRÀN LỀ PHẢI):
   * Đo chiều rộng tích lũy CHÍNH XÁC từng ký tự theo đúng công thức vẽ `boxW * advanceWidth + letterSpacing`
   * khi bật chữ viết tay tham số/mẫu thật -> CHẤM DỨT 100% lỗi cắt mất chữ ở lề phải trang vở!
   */
  function measureEffectiveTokenWidth(ctx, str, measureOpts = null) {
    const s = String(str || '');
    if (!s) return 0;
    const baseW = ctx.measureText(s).width;
    if (!measureOpts) return baseW;
    const chars = Array.from(s);
    const letterSp = Math.max(0, Number(measureOpts.letterSpacing) || 0);
    const scaleX = Number(measureOpts.sampleScaleX) || 1;
    const dnaAspect = Number(measureOpts.morphoDNA?.bowlAspectRatio || 1.0);
    const dnaSpacing = Number(measureOpts.morphoDNA?.letterSpacingScale || 0.94);
    const boldMult = measureOpts.bold ? 1.06 : 1.0;

    if (measureOpts.hasCustomGlyphs) {
      const fontSz = Math.max(14, Number(measureOpts.fontSize) || 30);
      const boxW = fontSz * 1.18;
      const paraLib = NS.handwritingParametricGlyphs || null;
      const baseGlyphs = paraLib?.BASE_GLYPHS || null;
      const decompFn = paraLib?.decomposeVietnameseChar || null;
      let sumW = 0;
      for (let i = 0; i < chars.length; i += 1) {
        const ch = chars[i];
        if (/\s/.test(ch)) {
          sumW += Math.max(fontSz * 0.44, ctx.measureText(ch).width);
          continue;
        }
        const baseCh = decompFn ? decompFn(ch).base : ch;
        const gDef = baseGlyphs?.[ch] || baseGlyphs?.[baseCh] || baseGlyphs?.[String(baseCh || '').toLowerCase()] || null;
        const advNorm = gDef ? Math.max(0.22, Number(gDef.w || 0.54) * dnaAspect * dnaSpacing) : 0.58;
        sumW += boxW * advNorm * boldMult + letterSp;
      }
      // Cộng đệm 7% cho dao động tự nhiên tay người (jitter + wordTilt) để KHÔNG BAO GIỜ vượt lề phải!
      return Math.max(baseW * 1.08, sumW * 1.07);
    }

    const glyphBoost = 1.06;
    return (baseW * boldMult * glyphBoost + letterSp * chars.length) * scaleX;
  }

  function wrapTokensIntoLines(ctx, tokens, maxWidth, fontSpec, measureOpts = null) {
    ctx.font = fontSpec;
    const safeMaxW = Math.max(36, Number(maxWidth) || 200);
    const outLines = [];
    let curRuns = [];
    let curW = 0;

    const pushCurrent = () => {
      if (curRuns.length) outLines.push(curRuns);
      curRuns = [];
      curW = 0;
    };

    const appendPiece = (piece, tok, pw) => {
      if (!piece) return;
      if (curRuns.length === 0 && /^\s+$/.test(piece)) return;
      const prev = curRuns[curRuns.length - 1];
      if (prev && prev.highlight === tok.highlight && prev.strike === tok.strike && prev.bold === tok.bold) {
        prev.text += piece;
      } else {
        curRuns.push({ text: piece, highlight: tok.highlight, strike: tok.strike, bold: tok.bold });
      }
      curW += pw;
    };

    for (const tok of tokens) {
      const mOpts = measureOpts ? { ...measureOpts, bold: Boolean(measureOpts.bold || tok.bold) } : null;
      const words = String(tok.text || '').split(/(\s+)/).filter(Boolean);
      for (const w of words) {
        const ww = measureEffectiveTokenWidth(ctx, w, mOpts);
        if (curW + ww > safeMaxW && curRuns.length > 0 && w.trim()) {
          pushCurrent();
        }
        // Nếu 1 từ đơn lẻ (vd link hoặc chuỗi kỹ thuật trong ô hẹp) vượt quá độ rộng cột -> bẻ theo ký tự!
        if (ww > safeMaxW && w.trim().length > 1) {
          let buf = '';
          let bufW = 0;
          for (const ch of Array.from(w)) {
            const cw = measureEffectiveTokenWidth(ctx, ch, mOpts);
            if (curW + bufW + cw > safeMaxW && (buf.length > 0 || curRuns.length > 0)) {
              if (buf) appendPiece(buf, tok, bufW);
              pushCurrent();
              buf = ch;
              bufW = cw;
            } else {
              buf += ch;
              bufW += cw;
            }
          }
          if (buf) appendPiece(buf, tok, bufW);
          continue;
        }
        appendPiece(w, tok, ww);
      }
    }
    if (curRuns.length) pushCurrent();
    return outLines.length ? outLines : [[{ text: '', highlight: false, strike: false, bold: false }]];
  }

  function computeWeightedTableColumnWidths(rows, colCount, totalW) {
    if (colCount <= 1) return [totalW];
    const maxLens = new Array(colCount).fill(4);
    for (const row of rows) {
      for (let c = 0; c < colCount; c++) {
        const len = String(row[c] ?? '').replace(/[*~=]/g, '').trim().length;
        if (len > maxLens[c]) maxLens[c] = len;
      }
    }
    const weights = maxLens.map((l) => Math.max(10, Math.min(55, Math.sqrt(Math.max(4, l)) * 7.2)));
    const sumW = weights.reduce((a, b) => a + b, 0) || colCount;
    const minColW = Math.min(110, totalW / (colCount * 1.45));
    let widths = weights.map((w) => Math.max(minColW, (w / sumW) * totalW));
    const finalSum = widths.reduce((a, b) => a + b, 0) || totalW;
    return widths.map((w) => (w / finalSum) * totalW);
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

    // 4. v221 Pipeline CamScanner Thật qua Chính Lõi `scannerCoreEngine.js` (Mod 52)!
    // - Khi chọn giấy `camscanner_magic_grid` HOẶC `scanMode` thuộc nhóm CamScanner -> mô phỏng quang học
    //   ánh sáng xiên 15–22% + làm mềm 0.4px để nét mực quyện vào sợi giấy, rồi đẩy THẲNG qua `magic_pro`
    //   (`estimatePaperWhiteEnvelope` + `applyInkBoldeningInPlace` + `applyHdSharpenInPlace`)!
    const wantRealCamScanner =
      cfg.paperType === 'camscanner_magic_grid' ||
      mode === 'camscanner_magic_pro' ||
      mode === 'camscanner_magic' ||
      mode === 'camscanner_bw';

    if (wantRealCamScanner) {
      // Chiếu sáng xiên nhẹ 18% giữa 2 góc đối diện để magic_pro phẳng sáng y hệt ảnh chụp điện thoại thật
      const obG = ctx.createLinearGradient(0, 0, W, H);
      obG.addColorStop(0, 'rgba(255, 252, 240, 0.12)');
      obG.addColorStop(0.55, 'rgba(0, 0, 0, 0.0)');
      obG.addColorStop(1, 'rgba(18, 22, 32, 0.17)');
      ctx.fillStyle = obG;
      ctx.fillRect(0, 0, W, H);
      // Làm mềm quang học cực mảnh ~0.4px giúp nét mực bám sợi giấy trước khi làm nét HD
      try {
        ctx.save();
        ctx.filter = 'blur(0.4px)';
        ctx.drawImage(work, 0, 0);
        ctx.restore();
      } catch (_eBlur) {}
    }

    let filtered = work;
    const scamCore = global.NoirDangScammerCore || NS.dangScammerCore;
    if (scamCore?.applyScannerFilter && wantRealCamScanner) {
      const scanFilterKey =
        mode === 'camscanner_bw'
          ? 'bw_sharp'
          : mode === 'camscanner_magic'
            ? 'magic_color'
            : 'magic_pro'; // Mặc định cho `camscanner_magic_grid` & `camscanner_magic_pro`!
      filtered = scamCore.applyScannerFilter(work, scanFilterKey, { brightness: 4, contrast: 10 });
      filtered._appliedCamScannerFilter = scanFilterKey;
    }

    // 5. Nghiêng cắt mép cực nhỏ tự nhiên (0.2°–0.45° cho bản CamScanner, hoặc theo pageSkewDeg)
    const rawSkew = Math.max(0, Math.min(2.2, Number(cfg.pageSkewDeg) || 0));
    const maxSkew = wantRealCamScanner ? Math.max(0.22, Math.min(0.48, rawSkew || 0.34)) : rawSkew;
    if (maxSkew > 0.04 || cfg.deskBorder) {
      const out = document.createElement('canvas');
      out.width = W;
      out.height = H;
      const octx = out.getContext('2d');
      octx.fillStyle = cfg.deskBorder ? '#2b241d' : '#f4f4f5';
      octx.fillRect(0, 0, W, H);
      const angle = (signedRand(rng) * maxSkew * Math.PI) / 180;
      const padScale = cfg.deskBorder ? 0.94 : 0.992;
      octx.save();
      octx.translate(W / 2, H / 2);
      octx.rotate(angle);
      if (cfg.deskBorder) {
        octx.shadowColor = 'rgba(0,0,0,0.45)';
        octx.shadowBlur = 24;
      }
      octx.drawImage(filtered, (-W * padScale) / 2, (-H * padScale) / 2, W * padScale, H * padScale);
      octx.restore();
      out._appliedCamScannerFilter = filtered._appliedCamScannerFilter || '';
      if (filtered !== work) { filtered.width = 0; filtered.height = 0; }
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
    const slantRadGuard = (Math.abs(Number(cfg.slantDeg || cfg.sampleProfile?.morphoDNA?.slantDeg || 0)) * Math.PI) / 180;
    const slantSafePad = Math.round(Math.tan(Math.min(0.45, slantRadGuard)) * (Number(cfg.fontSize) || 30) * 1.15) + 26;
    const rightX = W - Math.max(52, Number(cfg.marginRight) || 78) - slantSafePad;
    const contentW = Math.max(240, rightX - leftX);
    const topY = Math.max(70, Number(cfg.marginTop) || 145);
    const botY = H - Math.max(50, Number(cfg.marginBottom) || 110);
    const baseOff = Number(cfg.baselineOffset ?? -5);

    const blocks = parseContentToBlocks(rawText || 'Hãy nhập văn bản của bạn vào khung bên trái để biến thành trang viết tay siêu thật!');
    const rawPages = [];

    let curCanvas = null;
    let ctx = null;
    let cursorY = topY;
    // v227: Bộ nhớ 1D O(1) chống đè dấu tiếng Việt với đuôi dòng trên (`prevLineFloorY`, 128 bin × 16px = 512 bytes RAM!)
    const prevLineFloorY = new Float32Array(128);
    const curLineFloorY = new Float32Array(128);

    const startNewPage = () => {
      const pgIdx = rawPages.length;
      curCanvas = document.createElement('canvas');
      curCanvas.width = W;
      curCanvas.height = H;
      ctx = curCanvas.getContext('2d', { willReadFrequently: true });
      drawPaperBackground(ctx, W, H, cfg, pgIdx, rng);
      rawPages.push(curCanvas);
      cursorY = topY + (cfg.paperType === 'exam_paper' && pgIdx === 0 ? step : 0);
      prevLineFloorY.fill(0);
      curLineFloorY.fill(0);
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
        const hasCustomGlyphsHead = Boolean(
          cfg.useSampleProfile &&
          cfg.sampleProfile &&
          (cfg.sampleProfile.glyphPool || cfg.sampleProfile.vectorGlyphs || cfg.sampleProfile.glyphSprites || cfg.sampleProfile.skeletonMap || cfg.sampleProfile.morphoDNA)
        );
        const wrapped = wrapTokensIntoLines(ctx, tokenizeInlineRuns(blk.text), contentW, fontSpecHead, {
          bold: true,
          fontSize: hSize,
          letterSpacing: Number(cfg.letterSpacing) || 0,
          sampleScaleX: 1,
          hasCustomGlyphs: hasCustomGlyphsHead,
          morphoDNA: cfg.sampleProfile?.morphoDNA || cfg.morphoDNA || null,
        });
        for (const lineRuns of wrapped) {
          ensureSpace(step);
          let x = leftX + signedRand(rng) * 3.5 * jitter;
          const base = cursorY + baseOff;
          for (const run of lineRuns) {
            x = drawHandwrittenRun(ctx, run.text, x, base, {
              fontFamily: cfg.fontFamily,
              fontSize: hSize,
              inkHex: hInk,
              penThickness: Math.min(2.5, Number(cfg.penThickness) + 0.35),
              penStyle: cfg.penStyle,
              penPressure: cfg.penPressure,
              slantDeg: Number(cfg.slantDeg) || 0,
              letterSpacing: Number(cfg.letterSpacing) || 0,
              jitter,
              highlight: run.highlight,
              highlighterColor: cfg.highlighterColor,
              strike: run.strike,
              bold: true,
              sampleProfile: cfg.sampleProfile,
              useSampleProfile: cfg.useSampleProfile,
              morphoDNA: cfg.sampleProfile?.morphoDNA || cfg.morphoDNA || null,
              cursiveConnectionProb: cfg.cursiveConnectionProb,
              nibSizeMm: cfg.nibSizeMm,
              useOpentypeVectorJitter: cfg.useOpentypeVectorJitter,
              paperBg: cfg.paperBg,
              seed: cfg.seed,
              lineIndex: Math.round((cursorY - topY) / Math.max(1, step)),
              pageProgress: Math.min(1, Math.max(0, (cursorY - topY) / Math.max(1, botY - topY))),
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
        const colWidths = computeWeightedTableColumnWidths(rows, colCount, contentW);
        const colLefts = [];
        let accLeft = leftX;
        for (let c = 0; c < colCount; c++) {
          colLefts.push(accLeft);
          accLeft += colWidths[c];
        }
        const cellFontSize = Math.max(17, Math.round(cfg.fontSize * 0.80));
        const cellFontSpec = `400 ${cellFontSize}px "${cfg.fontFamily}", "Patrick Hand", cursive, sans-serif`;
        const tRgb = hexToRgb(cfg.inkColor);
        const hasCustomGlyphs = Boolean(
          cfg.useSampleProfile &&
          cfg.sampleProfile &&
          (cfg.sampleProfile.glyphPool || cfg.sampleProfile.vectorGlyphs || cfg.sampleProfile.glyphSprites || cfg.sampleProfile.skeletonMap || cfg.sampleProfile.morphoDNA)
        );
        const sampleScaleX = cfg.useSampleProfile && cfg.sampleProfile?.scaleX
          ? Math.max(0.74, Math.min(1.18, Number(cfg.sampleProfile.scaleX)))
          : 1;

        for (let rIdx = 0; rIdx < rows.length; rIdx++) {
          const row = rows[rIdx];
          const wrappedCells = [];
          let maxLines = 1;
          for (let c = 0; c < colCount; c++) {
            const cellTxt = String(row[c] ?? '');
            const cellInnerW = Math.max(40, colWidths[c] - 20);
            const wLines = wrapTokensIntoLines(ctx, tokenizeInlineRuns(cellTxt), cellInnerW, cellFontSpec, {
              bold: rIdx === 0,
              fontSize: cellFontSize,
              letterSpacing: Number(cfg.letterSpacing) || 0,
              sampleScaleX,
              hasCustomGlyphs,
              morphoDNA: cfg.sampleProfile?.morphoDNA || cfg.morphoDNA || null,
            });
            wrappedCells.push(wLines);
            if (wLines.length > maxLines) maxLines = wLines.length;
          }
          const rowH = Math.max(step, maxLines * step + 6);
          const pageBefore = rawPages.length;
          ensureSpace(rowH + 6);
          const startedNewPage = rawPages.length !== pageBefore;
          const rowTop = cursorY - step * 0.72;
          const rowBot = rowTop + rowH;

          // Vẽ khung hàng bảng bằng đường kẻ viết tay run nhẹ (có vẽ lại viền trên khi sang trang mới!)
          ctx.save();
          ctx.strokeStyle = `rgba(${tRgb.r},${tRgb.g},${tRgb.b},0.78)`;
          ctx.lineWidth = Math.max(1.3, Number(cfg.penThickness) * 1.25);
          const rough = cfg.roughTableLines ? 1.65 : 0;
          if (rIdx === 0 || startedNewPage) drawRoughLine(ctx, leftX, rowTop, rightX, rowTop, rng, rough);
          drawRoughLine(ctx, leftX, rowBot, rightX, rowBot, rng, rough);
          for (let c = 0; c <= colCount; c++) {
            const cx = c === colCount ? rightX : colLefts[c];
            drawRoughLine(ctx, cx, rowTop, cx, rowBot, rng, rough);
          }
          ctx.restore();

          // Viết chữ trong từng ô với clip cứng theo biên ô -> 0% tràn đè sang cột bên cạnh!
          for (let c = 0; c < colCount; c++) {
            const cellLines = wrappedCells[c];
            const cellLeft = colLefts[c];
            const thisColW = colWidths[c];
            ctx.save();
            ctx.beginPath();
            ctx.rect(cellLeft + 2, rowTop + 1, Math.max(10, thisColW - 4), Math.max(10, rowH - 2));
            ctx.clip();
            cellLines.forEach((lRuns, li) => {
              let cx = cellLeft + 9 + signedRand(rng) * 1.4 * jitter;
              const cy = cursorY + li * step + baseOff;
              for (const run of lRuns) {
                cx = drawHandwrittenRun(ctx, run.text, cx, cy, {
                  fontFamily: cfg.fontFamily,
                  fontSize: cellFontSize,
                  inkHex: rIdx === 0 && cfg.useSeparateHeadingInk ? cfg.headingInkColor : cfg.inkColor,
                  penThickness: Number(cfg.penThickness),
                  penStyle: cfg.penStyle,
                  penPressure: cfg.penPressure,
                  slantDeg: Number(cfg.slantDeg) || 0,
                  letterSpacing: Number(cfg.letterSpacing) || 0,
                  jitter,
                  highlight: run.highlight,
                  highlighterColor: cfg.highlighterColor,
                  strike: run.strike,
                  bold: rIdx === 0 || run.bold,
                  sampleProfile: cfg.sampleProfile,
                  useSampleProfile: cfg.useSampleProfile,
                  morphoDNA: cfg.sampleProfile?.morphoDNA || cfg.morphoDNA || null,
                  cursiveConnectionProb: cfg.cursiveConnectionProb,
                  nibSizeMm: cfg.nibSizeMm,
                  useOpentypeVectorJitter: cfg.useOpentypeVectorJitter,
                  paperBg: cfg.paperBg,
                  seed: cfg.seed,
                  lineIndex: rIdx * 4 + li,
                  pageProgress: Math.min(1, Math.max(0, (cursorY - topY) / Math.max(1, botY - topY))),
                }, rng);
              }
            });
            ctx.restore();
          }
          cursorY += rowH;
        }
        cursorY += Math.round(step * 0.45);
        continue;
      }

      // Đoạn văn thường hoặc gạch đầu dòng (có đo chiều rộng thực tế chống tràn lề phải!)
      const isBullet = blk.type === 'bullet';
      const indent = isBullet ? 26 : 0;
      const hasCustomGlyphsPara = Boolean(
        cfg.useSampleProfile &&
        cfg.sampleProfile &&
        (cfg.sampleProfile.glyphPool || cfg.sampleProfile.vectorGlyphs || cfg.sampleProfile.glyphSprites || cfg.sampleProfile.skeletonMap || cfg.sampleProfile.morphoDNA)
      );
      const sampleScaleXPara = cfg.useSampleProfile && cfg.sampleProfile?.scaleX
        ? Math.max(0.74, Math.min(1.18, Number(cfg.sampleProfile.scaleX)))
        : 1;
      const wrapped = wrapTokensIntoLines(ctx, tokenizeInlineRuns(blk.text), Math.max(160, contentW - indent - 8), fontSpecNormal, {
        fontSize: Number(cfg.fontSize) || 30,
        letterSpacing: Number(cfg.letterSpacing) || 0,
        sampleScaleX: sampleScaleXPara,
        hasCustomGlyphs: hasCustomGlyphsPara,
        morphoDNA: cfg.sampleProfile?.morphoDNA || cfg.morphoDNA || null,
      });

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

        // v222: Bộ sinh lỗi gạch sửa ngữ cảnh (mistakeRate 0.015–0.035/dòng): nhân bản 2–3 ký tự đầu từ sắp viết rồi gạch chéo tự nhiên!
        const effMistakeRate = Math.max(0.015, Math.min(0.035, Number(cfg.mistakeRate || cfg.sampleProfile?.morphoDNA?.mistakeRate || 0.022)));
        const firstRealWord = String(lineRuns[0]?.text || '').trim().split(/\s+/).find((w) => w.replace(/[^\p{L}]/gu, '').length >= 4) || '';
        if (cfg.autoMistakeStrike && !isBullet && firstRealWord && rng() < effMistakeRate) {
          const prefixLen = rng() < 0.55 ? 3 : 2;
          const typoFragment = Array.from(firstRealWord).slice(0, prefixLen).join('');
          x = drawHandwrittenRun(ctx, typoFragment, x, base, {
            fontFamily: cfg.fontFamily,
            fontSize: cfg.fontSize,
            inkHex: cfg.inkColor,
            penThickness: Number(cfg.penThickness),
            penStyle: cfg.penStyle,
            penPressure: cfg.penPressure,
            slantDeg: Number(cfg.slantDeg) || 0,
            jitter: Math.min(1, jitter * 1.15),
            scrawlPreset: cfg.scrawlPreset || 'natural',
            lineSpacing: step,
            strike: true,
            sampleProfile: cfg.sampleProfile,
            useSampleProfile: cfg.useSampleProfile,
            morphoDNA: cfg.sampleProfile?.morphoDNA || cfg.morphoDNA || null,
            cursiveConnectionProb: cfg.cursiveConnectionProb,
            nibSizeMm: cfg.nibSizeMm,
            paperBg: cfg.paperBg,
            seed: cfg.seed,
            lineIndex: Math.round((cursorY - topY) / Math.max(1, step)),
          }, rng) + 9;
        }

        for (const run of lineRuns) {
          x = drawHandwrittenRun(ctx, run.text, x, base, {
            fontFamily: cfg.fontFamily,
            fontSize: cfg.fontSize,
            inkHex: cfg.inkColor,
            penThickness: Number(cfg.penThickness),
            penStyle: cfg.penStyle,
            penPressure: cfg.penPressure,
            slantDeg: Number(cfg.slantDeg) || 0,
            letterSpacing: Number(cfg.letterSpacing) || 0,
            jitter,
            scrawlPreset: cfg.scrawlPreset || 'natural',
            lineSpacing: step,
            highlight: run.highlight,
            highlighterColor: cfg.highlighterColor,
            strike: run.strike,
            bold: run.bold,
            sampleProfile: cfg.sampleProfile,
            useSampleProfile: cfg.useSampleProfile,
            morphoDNA: cfg.sampleProfile?.morphoDNA || cfg.morphoDNA || null,
            cursiveConnectionProb: cfg.cursiveConnectionProb,
            nibSizeMm: cfg.nibSizeMm,
            useOpentypeVectorJitter: cfg.useOpentypeVectorJitter,
            paperBg: cfg.paperBg,
            seed: cfg.seed,
            lineIndex: Math.round((cursorY - topY) / Math.max(1, step)),
            pageProgress: Math.min(1, Math.max(0, (cursorY - topY) / Math.max(1, botY - topY))),
            prevLineFloorY,
            curLineFloorY,
          }, rng);
        }
        prevLineFloorY.set(curLineFloorY);
        curLineFloorY.fill(0);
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

    // Pass 2: GhostingPass (Mực in mờ mặt sau tờ vở, alpha = 0.04)
    if (cfg.ghostingPass && rawPages.length > 1) {
      for (let idx = 0; idx < rawPages.length; idx++) {
        const backIdx = idx % 2 === 0 ? idx + 1 : idx - 1;
        if (backIdx >= 0 && backIdx < rawPages.length) {
          const gctx = rawPages[idx].getContext('2d');
          gctx.save();
          gctx.globalAlpha = 0.04;
          gctx.translate(W, 0);
          gctx.scale(-1, 1);
          gctx.drawImage(rawPages[backIdx], 0, 0);
          gctx.restore();
        }
      }
    }

    // Pass 4 + Pass 5: Áp WebGL2 3D Spine Curl (với 2D fallback E09) + hậu kỳ ánh sáng, bóng gáy, grain
    const physMod = global.NoirHandwritingPhysics || NS.handwritingPhysics;
    return rawPages.map((pgCv, idx) => {
      if (cfg.webglCurlPass !== false && physMod?.applyWebGL2CurlOrFallback && cfg.scanMode !== 'clean_digital') {
        physMod.applyWebGL2CurlOrFallback(pgCv, {
          curlIntensity: Math.max(0.15, (Number(cfg.spineShadow) || 38) / 100),
          spineSide: idx % 2 === 0 ? 'left' : 'right',
        });
      }
      return applyScanRealismPass(pgCv, cfg, idx, rng);
    });
  }

  // --------------------------------------------------------------------------
  // 9. XUẤT PDF TUẦN TỰ 300 DPI CHỐNG TRÀN RAM (E10 SEQUENTIAL PDF PIPELINE)
  // --------------------------------------------------------------------------
  async function exportHandwritingPdfSequential(rawText, userCfg = {}, opts = {}) {
    const core = global.NoirDangScammerCore || NS.dangScammerCore;
    const PDFLib = global.PDFLib || (core?.ensurePdfLibLocal ? await core.ensurePdfLibLocal() : null);
    if (!PDFLib) throw new Error('Chưa nạp PDFLib để xuất PDF.');
    const bg = NS.biBackgroundRunner || global.BiBackgroundRunner;
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    const dpiScale = opts.dpi === 300 ? 2.0 : 1.0; // 150dpi=1.0 (1240x1754), 300dpi=2.0 (2480x3508)
    const jpegQuality = Number(opts.quality || 0.86);

    const runExport = async (bgCtx) => {
      onProgress(10, '✍️ Đang dàn trang vật lý 5 lượt...');
      const cjkLibPre = NS.handwritingCjkStrokeEngine || global.NoirHandwritingCjkStrokeEngine;
      if (cjkLibPre?.prewarmCjkCharsForText) {
        try { await cjkLibPre.prewarmCjkCharsForText(rawText); } catch (_eCjkPre) {}
      }
      const pages = renderDocumentPages(rawText, userCfg);
      // v221 Hook RamGovernor: Khi xuất >= 5 trang PDF -> yêu cầu Mod 55 tự xả phiên ONNX rảnh giữ trần RAM <= 1/12!
      if (pages.length >= 5) {
        try { NS.ramGovernor?.requestBudget?.('pdf_batch_export', 72); } catch (_eRam) {}
      }

      const pdfDoc = await PDFLib.PDFDocument.create();
      const ptW = 595.28, ptH = 841.89;
      // Tái sử dụng duy nhất 1 Canvas nháp cho bước nâng DPI (tổng <= 2 Canvas hoạt động đồng thời!)
      const reusableHiCv = dpiScale > 1.01 ? document.createElement('canvas') : null;

      const canvasToJpegBytes = (cv, q) =>
        new Promise((resolve) => {
          if (typeof cv.toBlob === 'function') {
            cv.toBlob(
              async (blob) => {
                if (blob) {
                  const ab = await blob.arrayBuffer();
                  resolve(new Uint8Array(ab));
                } else {
                  resolve(null);
                }
              },
              'image/jpeg',
              q
            );
          } else {
            resolve(null);
          }
        });

      for (let i = 0; i < pages.length; i++) {
        const msg = `🖨️ Đang đóng gói trang ${i + 1}/${pages.length} (${opts.dpi === 300 ? '300 DPI' : '150 DPI'})...`;
        onProgress(20 + Math.round(((i + 1) / Math.max(1, pages.length)) * 75), msg);
        bgCtx?.update?.(i + 1, pages.length, msg, { pageIndex: i + 1, totalPages: pages.length, dpi: opts.dpi || 150 });
        let srcCv = pages[i];
        if (reusableHiCv && dpiScale > 1.01) {
          reusableHiCv.width = Math.round(srcCv.width * dpiScale);
          reusableHiCv.height = Math.round(srcCv.height * dpiScale);
          const hctx = reusableHiCv.getContext('2d');
          hctx.imageSmoothingEnabled = true;
          hctx.imageSmoothingQuality = 'high';
          hctx.drawImage(srcCv, 0, 0, reusableHiCv.width, reusableHiCv.height);
          srcCv.width = 0;
          srcCv.height = 0;
          srcCv = reusableHiCv;
        }

        // v221: Dùng `toBlob('image/jpeg', 0.86)` đẩy thẳng luồng byte (tránh phình RAM chuỗi Base64) + giải phóng ngay `width=0; height=0`!
        let u8 = await canvasToJpegBytes(srcCv, jpegQuality);
        if (!u8) {
          const dataUrl = srcCv.toDataURL('image/jpeg', jpegQuality);
          const b64 = dataUrl.split(',')[1] || '';
          const bin = atob(b64);
          u8 = new Uint8Array(bin.length);
          for (let j = 0; j < bin.length; j++) u8[j] = bin.charCodeAt(j);
        }
        // Thu hồi tức thì bộ nhớ pixel WebKit/Android WebView
        srcCv.width = 0;
        srcCv.height = 0;
        pages[i] = null;

        const jpgEmbed = await pdfDoc.embedJpg(u8);
        const page = pdfDoc.addPage([ptW, ptH]);
        page.drawImage(jpgEmbed, { x: 0, y: 0, width: ptW, height: ptH });
        if (bgCtx?.yieldTick) await bgCtx.yieldTick();
        else await new Promise((r) => setTimeout(r, 0));
      }
      onProgress(100, '✅ Xuất PDF viết tay hoàn tất!');
      const bytes = await pdfDoc.save();
      return new Blob([bytes], { type: 'application/pdf' });
    };

    if (bg?.runTask) {
      return bg.runTask({ moduleId: 'mod54_handwriting_pdf', title: 'Xuất PDF ĐăngLườiChépTay', totalSteps: 10 }, runExport);
    }
    return runExport(null);
  }

  const engineApi = Object.freeze({
    BUILTIN_FONTS,
    PEN_STYLES,
    PEN_PRESSURE_MODES,
    PAPER_TYPES,
    PAPER_COLOR_PRESETS,
    INK_PRESETS,
    SCAN_MODES,
    DEFAULT_CONFIG,
    MAX_SAMPLE_IMAGE_DIM,
    ensureBuiltinHandwritingFontsLoaded,
    getHandwritingOssStatus,
    ensureFreehandLoaded,
    ensureOpentypeLoaded,
    analyzeCustomFontBuffer,
    validateFontBinaryHeader,
    parseDocxDocumentXmlToText,
    extractDocxTextSafe,
    extractLegacyDocTextSafe,
    extractDocumentTextFromFile,
    measureEffectiveTokenWidth,
    getFreehandStrokePolygon,
    computePerCharOrganicTransform,
    analyzeHandwritingSampleImage,
    customFontVault,
    fontSupportsChar,
    fontSupportsAllChars,
    parseContentToBlocks,
    tokenizeInlineRuns,
    validateRealGlyphSkeleton,
    renderDocumentPages,
    exportHandwritingPdfSequential,
  });

  NS.dangLuoiEngine = engineApi;
  global.NoirDangLuoiEngine = engineApi;
})(typeof window !== 'undefined' ? window : globalThis);
