/**
 * ============================================================================
 * ✍️ ĐĂNGLƯỜICHÉPTAY — BỘ KHUNG XƯƠNG NÉT ĐƠN VIẾT TAY THAM SỐ (v207)
 * (modules/dangluoicheptay/handwritingParametricGlyphs.js)
 * ============================================================================
 * 100% Thuần JavaScript (0 phụ thuộc mạng / 0 font đánh máy Patrick Hand!):
 *  - Hệ Tọa Độ 4 Đường Gióng Cố Định (Canonical Baseline Metrics):
 *      ascTop = 0.08 | xTop = 0.42 | baseline = 0.72 | descBot = 0.96
 *  - Bảng chữ cái nét đơn viết tay liên nét (Single-Line Cursive Skeletons)
 *    cho đủ a–z, A–Z, 0–9, dấu câu và 134 ký tự có dấu tiếng Việt (NFD).
 *  - Biến hình hình thái học (Parametric Morphological Warping) theo 18 chỉ số
 *    `morphoDNA` đo trực tiếp từ ảnh vở ô ly thật + kết quả Gemini Vision:
 *      xHeightRatio, ascenderRatio, descenderRatio, bowlAspectRatio,
 *      loopRoundness, ascLoopStyle, descLoopStyle, angularity, slantDeg,
 *      entryExitSlope, diacriticOffsetX, diacriticScale, strokeWeightScale...
 *  - Mọi chữ thật cắt từ ảnh & chữ tham số sinh thêm đều vẽ qua CÙNG 1 ngòi bút
 *    vật lý (`drawVectorGlyphBallpoint`) + nối nét Cubic Bézier liền mạch!
 * ============================================================================
 */
(function initHandwritingParametricGlyphs(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const CANONICAL_METRICS = Object.freeze({
    ascTop: 0.08,
    xTop: 0.42,
    baseline: 0.72,
    descBot: 0.96,
    defaultXHeight: 0.30, // 0.72 - 0.42
  });

  const DEFAULT_MORPHO_DNA = Object.freeze({
    xHeightRatio: 0.98,       // 0.72..1.35
    ascenderRatio: 1.16,      // 0.75..1.48
    descenderRatio: 1.20,     // 0.75..1.48
    bowlAspectRatio: 1.02,    // 0.68..1.38 (hẹp mảnh vs bè ngang)
    loopRoundness: 0.64,      // 0.15..1.0
    ascLoopStyle: 'open_loop', // 'open_loop' | 'narrow_loop' | 'collapsed_stick'
    descLoopStyle: 'open_loop', // 'open_loop' | 'narrow_loop' | 'straight_hook'
    angularity: 0.38,         // 0..1 (cao = nét gãy bút bi, thấp = lượn mượt)
    slantDeg: 10,             // v208: -25..+25 (DƯƠNG = nghiêng phải tự nhiên!)
    slantJitterDeg: 4.2,      // 0..10 (dao động nghiêng từng chữ -> hết cảm giác máy!)
    messiness: 0.48,          // 0..1 (độ ngoằn nghèo phóng khoáng tự nhiên)
    wordTiltDeg: 1.3,         // -4..+4 (độ dốc nhẹ từng từ)
    cursiveConnectionProb: 0.84, // 0..0.98
    entryExitSlope: 0.01,     // -0.08..+0.08
    exitFlourishLen: 0.11,    // 0..0.30 (đuôi hất cuối chữ/cuối từ)
    tBarStyle: 'high_sweeping', // 'high_sweeping' | 'centered' | 'slashed'
    baselineWaveAmp: 0.48,    // 0..1
    diacriticOffsetX: 0.06,   // -0.06..+0.14
    diacriticScale: 1.0,      // 0.75..1.3
    letterSpacingScale: 0.94, // 0.72..1.35
    strokeWeightScale: 1.02,  // 0.7..1.5
    pressureContrast: 0.58,   // 0.1..1.0 (tương phản nét sổ đậm vs nét hất mảnh)
    inkDryness: 0.18,         // 0..0.65 (độ xước mực bút bi tự nhiên)
    nibSizeMm: 0.5,           // 0.35..1.0
    mistakeRate: 0.018,       // 0..0.08
    glyphQuirks: Object.freeze({
      aOpenTop: false,
      oUnclosed: false,
      fTallLoop: true,
      gLongTail: true,
      rFlatArch: false,
      capsCursive: true,
    }),
  });

  function clamp(v, lo, hi) {
    const n = Number(v);
    if (!Number.isFinite(n)) return lo;
    return n < lo ? lo : n > hi ? hi : n;
  }

  function seededRand(seed) {
    let s = (Number(seed) || 1337) >>> 0;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /**
   * Chuẩn hóa `morphoDNA` an toàn từ ảnh đo thực nghiệm & JSON Gemini Vision
   */
  function normalizeMorphoDNA(raw = {}) {
    const d = raw && typeof raw === 'object' ? raw : {};
    const ascStyle = ['open_loop', 'narrow_loop', 'collapsed_stick'].includes(String(d.ascLoopStyle || ''))
      ? String(d.ascLoopStyle)
      : DEFAULT_MORPHO_DNA.ascLoopStyle;
    const descStyle = ['open_loop', 'narrow_loop', 'straight_hook'].includes(String(d.descLoopStyle || ''))
      ? String(d.descLoopStyle)
      : DEFAULT_MORPHO_DNA.descLoopStyle;
    const q = d.glyphQuirks && typeof d.glyphQuirks === 'object' ? d.glyphQuirks : {};
    const tBar = ['high_sweeping', 'centered', 'slashed'].includes(String(d.tBarStyle || ''))
      ? String(d.tBarStyle)
      : DEFAULT_MORPHO_DNA.tBarStyle;
    return {
      xHeightRatio: clamp(d.xHeightRatio ?? DEFAULT_MORPHO_DNA.xHeightRatio, 0.72, 1.35),
      ascenderRatio: clamp(d.ascenderRatio ?? DEFAULT_MORPHO_DNA.ascenderRatio, 0.75, 1.48),
      descenderRatio: clamp(d.descenderRatio ?? DEFAULT_MORPHO_DNA.descenderRatio, 0.75, 1.48),
      bowlAspectRatio: clamp(d.bowlAspectRatio ?? DEFAULT_MORPHO_DNA.bowlAspectRatio, 0.68, 1.38),
      loopRoundness: clamp(d.loopRoundness ?? DEFAULT_MORPHO_DNA.loopRoundness, 0.15, 1.0),
      ascLoopStyle: ascStyle,
      descLoopStyle: descStyle,
      angularity: clamp(d.angularity ?? DEFAULT_MORPHO_DNA.angularity, 0.0, 1.0),
      slantDeg: clamp(d.slantDeg ?? DEFAULT_MORPHO_DNA.slantDeg, -25, 25),
      slantJitterDeg: clamp(d.slantJitterDeg ?? DEFAULT_MORPHO_DNA.slantJitterDeg, 0, 10),
      messiness: clamp(d.messiness ?? DEFAULT_MORPHO_DNA.messiness, 0, 1),
      wordTiltDeg: clamp(d.wordTiltDeg ?? DEFAULT_MORPHO_DNA.wordTiltDeg, -4, 4),
      cursiveConnectionProb: clamp(d.cursiveConnectionProb ?? DEFAULT_MORPHO_DNA.cursiveConnectionProb, 0.0, 0.98),
      entryExitSlope: clamp(d.entryExitSlope ?? DEFAULT_MORPHO_DNA.entryExitSlope, -0.08, 0.08),
      exitFlourishLen: clamp(d.exitFlourishLen ?? DEFAULT_MORPHO_DNA.exitFlourishLen, 0, 0.30),
      tBarStyle: tBar,
      baselineWaveAmp: clamp(d.baselineWaveAmp ?? DEFAULT_MORPHO_DNA.baselineWaveAmp, 0.0, 1.0),
      diacriticOffsetX: clamp(d.diacriticOffsetX ?? DEFAULT_MORPHO_DNA.diacriticOffsetX, -0.06, 0.14),
      diacriticScale: clamp(d.diacriticScale ?? DEFAULT_MORPHO_DNA.diacriticScale, 0.75, 1.3),
      letterSpacingScale: clamp(d.letterSpacingScale ?? DEFAULT_MORPHO_DNA.letterSpacingScale, 0.72, 1.35),
      strokeWeightScale: clamp(d.strokeWeightScale ?? DEFAULT_MORPHO_DNA.strokeWeightScale, 0.7, 1.5),
      pressureContrast: clamp(d.pressureContrast ?? DEFAULT_MORPHO_DNA.pressureContrast, 0.1, 1.0),
      inkDryness: clamp(d.inkDryness ?? DEFAULT_MORPHO_DNA.inkDryness, 0, 0.65),
      nibSizeMm: clamp(d.nibSizeMm ?? DEFAULT_MORPHO_DNA.nibSizeMm, 0.35, 1.0),
      mistakeRate: clamp(d.mistakeRate ?? DEFAULT_MORPHO_DNA.mistakeRate, 0.0, 0.08),
      glyphQuirks: {
        aOpenTop: Boolean(q.aOpenTop),
        oUnclosed: Boolean(q.oUnclosed),
        fTallLoop: q.fTallLoop !== false,
        gLongTail: q.gLongTail !== false,
        rFlatArch: Boolean(q.rFlatArch),
        capsCursive: q.capsCursive !== false,
      },
    };
  }

  // Helper tạo điểm có gắn nhãn vai trò hình thái để biến hình tự nhiên
  // y: 0.08 = ascTop, 0.42 = xTop, 0.72 = baseline, 0.96 = descBot
  // role: 'body' | 'asc' | 'desc' | 'entry' | 'exit' | 'cross' | 'dot'
  function pts(arr, defaultRole = 'body') {
    return arr.map((p) => ({ x: p[0], y: p[1], role: p[2] || defaultRole }));
  }

  /**
   * Bảng chữ cái nét đơn viết tay chuẩn (Single-Line Cursive Skeletons)
   * Tọa độ x ∈ [0..w], y ∈ [0.08..0.96] với baseline cố định = 0.72
   */
  const BASE_GLYPHS = {
    // --- CHỮ THƯỜNG VIẾT TAY LIÊN NÉT (a–z) ---
    a: {
      w: 0.56,
      entry: { x: 0.06, y: 0.64 },
      exit: { x: 0.54, y: 0.62 },
      strokes: [
        pts([
          [0.44, 0.46], [0.34, 0.41], [0.18, 0.44], [0.10, 0.56], [0.12, 0.69],
          [0.24, 0.73], [0.38, 0.66], [0.45, 0.47], [0.43, 0.68], [0.49, 0.72], [0.55, 0.62, 'exit'],
        ]),
      ],
    },
    b: {
      w: 0.54,
      entry: { x: 0.04, y: 0.64 },
      exit: { x: 0.52, y: 0.58 },
      strokes: [
        pts([
          [0.05, 0.64, 'entry'], [0.22, 0.34, 'asc'], [0.30, 0.12, 'asc'], [0.22, 0.09, 'asc'],
          [0.14, 0.24, 'asc'], [0.12, 0.68], [0.22, 0.73], [0.39, 0.69], [0.46, 0.55],
          [0.37, 0.44], [0.22, 0.49], [0.34, 0.59], [0.52, 0.58, 'exit'],
        ]),
      ],
    },
    c: {
      w: 0.48,
      entry: { x: 0.06, y: 0.64 },
      exit: { x: 0.47, y: 0.62 },
      strokes: [
        pts([
          [0.44, 0.48], [0.35, 0.41], [0.20, 0.44], [0.11, 0.57], [0.15, 0.70],
          [0.29, 0.73], [0.46, 0.62, 'exit'],
        ]),
      ],
    },
    d: {
      w: 0.58,
      entry: { x: 0.06, y: 0.64 },
      exit: { x: 0.56, y: 0.62 },
      strokes: [
        pts([
          [0.43, 0.47], [0.32, 0.41], [0.17, 0.45], [0.10, 0.58], [0.14, 0.70],
          [0.28, 0.73], [0.41, 0.62], [0.46, 0.14, 'asc'], [0.44, 0.68], [0.50, 0.72], [0.56, 0.62, 'exit'],
        ]),
      ],
    },
    e: {
      w: 0.48,
      entry: { x: 0.04, y: 0.64 },
      exit: { x: 0.47, y: 0.62 },
      strokes: [
        pts([
          [0.05, 0.64, 'entry'], [0.24, 0.57], [0.40, 0.48], [0.35, 0.41], [0.20, 0.44],
          [0.12, 0.58], [0.18, 0.71], [0.33, 0.72], [0.47, 0.62, 'exit'],
        ]),
      ],
    },
    f: {
      w: 0.46,
      entry: { x: 0.04, y: 0.62 },
      exit: { x: 0.45, y: 0.58 },
      strokes: [
        pts([
          [0.06, 0.62, 'entry'], [0.24, 0.34, 'asc'], [0.34, 0.12, 'asc'], [0.26, 0.08, 'asc'],
          [0.19, 0.24, 'asc'], [0.17, 0.88, 'desc'], [0.10, 0.94, 'desc'], [0.06, 0.85, 'desc'],
          [0.20, 0.65], [0.44, 0.58, 'exit'],
        ]),
        pts([[0.09, 0.46, 'cross'], [0.38, 0.45, 'cross']], 'cross'),
      ],
    },
    g: {
      w: 0.56,
      entry: { x: 0.06, y: 0.64 },
      exit: { x: 0.55, y: 0.62 },
      strokes: [
        pts([
          [0.44, 0.46], [0.33, 0.41], [0.18, 0.45], [0.11, 0.58], [0.16, 0.70],
          [0.31, 0.72], [0.44, 0.52], [0.41, 0.86, 'desc'], [0.30, 0.96, 'desc'],
          [0.18, 0.91, 'desc'], [0.24, 0.79, 'desc'], [0.54, 0.62, 'exit'],
        ]),
      ],
    },
    h: {
      w: 0.56,
      entry: { x: 0.04, y: 0.64 },
      exit: { x: 0.55, y: 0.62 },
      strokes: [
        pts([
          [0.05, 0.64, 'entry'], [0.22, 0.32, 'asc'], [0.29, 0.11, 'asc'], [0.21, 0.09, 'asc'],
          [0.14, 0.25, 'asc'], [0.12, 0.72], [0.18, 0.53], [0.31, 0.43], [0.41, 0.48],
          [0.41, 0.69], [0.47, 0.73], [0.55, 0.62, 'exit'],
        ]),
      ],
    },
    i: {
      w: 0.30,
      entry: { x: 0.04, y: 0.64 },
      exit: { x: 0.29, y: 0.62 },
      strokes: [
        pts([[0.05, 0.64, 'entry'], [0.16, 0.44], [0.14, 0.69], [0.20, 0.73], [0.29, 0.62, 'exit']]),
        pts([[0.17, 0.31, 'dot'], [0.19, 0.32, 'dot']], 'dot'),
      ],
    },
    j: {
      w: 0.36,
      entry: { x: 0.06, y: 0.62 },
      exit: { x: 0.35, y: 0.62 },
      strokes: [
        pts([
          [0.08, 0.62, 'entry'], [0.22, 0.44], [0.20, 0.87, 'desc'], [0.11, 0.95, 'desc'],
          [0.05, 0.88, 'desc'], [0.16, 0.74], [0.35, 0.62, 'exit'],
        ]),
        pts([[0.23, 0.31, 'dot'], [0.25, 0.32, 'dot']], 'dot'),
      ],
    },
    k: {
      w: 0.54,
      entry: { x: 0.04, y: 0.64 },
      exit: { x: 0.53, y: 0.62 },
      strokes: [
        pts([
          [0.05, 0.64, 'entry'], [0.21, 0.32, 'asc'], [0.28, 0.11, 'asc'], [0.20, 0.09, 'asc'],
          [0.13, 0.26, 'asc'], [0.12, 0.72], [0.18, 0.55], [0.34, 0.43], [0.42, 0.49],
          [0.32, 0.58], [0.21, 0.57], [0.37, 0.70], [0.45, 0.73], [0.53, 0.62, 'exit'],
        ]),
      ],
    },
    l: {
      w: 0.34,
      entry: { x: 0.04, y: 0.64 },
      exit: { x: 0.33, y: 0.62 },
      strokes: [
        pts([
          [0.05, 0.64, 'entry'], [0.20, 0.33, 'asc'], [0.26, 0.11, 'asc'], [0.18, 0.09, 'asc'],
          [0.12, 0.28, 'asc'], [0.13, 0.69], [0.21, 0.73], [0.33, 0.62, 'exit'],
        ]),
      ],
    },
    m: {
      w: 0.78,
      entry: { x: 0.04, y: 0.64 },
      exit: { x: 0.77, y: 0.62 },
      strokes: [
        pts([
          [0.05, 0.64, 'entry'], [0.12, 0.46], [0.12, 0.71], [0.16, 0.50], [0.27, 0.43],
          [0.37, 0.49], [0.37, 0.71], [0.42, 0.50], [0.53, 0.43], [0.63, 0.49],
          [0.63, 0.69], [0.69, 0.73], [0.77, 0.62, 'exit'],
        ]),
      ],
    },
    n: {
      w: 0.56,
      entry: { x: 0.04, y: 0.64 },
      exit: { x: 0.55, y: 0.62 },
      strokes: [
        pts([
          [0.05, 0.64, 'entry'], [0.13, 0.45], [0.13, 0.71], [0.19, 0.50], [0.31, 0.43],
          [0.41, 0.49], [0.41, 0.69], [0.47, 0.73], [0.55, 0.62, 'exit'],
        ]),
      ],
    },
    o: {
      w: 0.52,
      entry: { x: 0.06, y: 0.64 },
      exit: { x: 0.51, y: 0.50 },
      strokes: [
        pts([
          [0.41, 0.47], [0.31, 0.41], [0.17, 0.45], [0.10, 0.58], [0.15, 0.70],
          [0.30, 0.73], [0.43, 0.64], [0.44, 0.49], [0.35, 0.46], [0.51, 0.50, 'exit'],
        ]),
      ],
    },
    p: {
      w: 0.54,
      entry: { x: 0.04, y: 0.64 },
      exit: { x: 0.53, y: 0.62 },
      strokes: [
        pts([
          [0.05, 0.64, 'entry'], [0.15, 0.44], [0.12, 0.94, 'desc'], [0.15, 0.53],
          [0.27, 0.43], [0.41, 0.46], [0.45, 0.58], [0.37, 0.70], [0.22, 0.71],
          [0.36, 0.72], [0.53, 0.62, 'exit'],
        ]),
      ],
    },
    q: {
      w: 0.56,
      entry: { x: 0.06, y: 0.64 },
      exit: { x: 0.55, y: 0.62 },
      strokes: [
        pts([
          [0.43, 0.46], [0.32, 0.41], [0.17, 0.45], [0.11, 0.58], [0.16, 0.70],
          [0.31, 0.72], [0.43, 0.50], [0.40, 0.94, 'desc'], [0.45, 0.78, 'desc'], [0.55, 0.62, 'exit'],
        ]),
      ],
    },
    r: {
      w: 0.40,
      entry: { x: 0.04, y: 0.64 },
      exit: { x: 0.39, y: 0.54 },
      strokes: [
        pts([
          [0.05, 0.64, 'entry'], [0.16, 0.42], [0.13, 0.71], [0.16, 0.51],
          [0.26, 0.42], [0.36, 0.45], [0.39, 0.54, 'exit'],
        ]),
      ],
    },
    s: {
      w: 0.46,
      entry: { x: 0.04, y: 0.64 },
      exit: { x: 0.45, y: 0.62 },
      strokes: [
        pts([
          [0.05, 0.64, 'entry'], [0.21, 0.43], [0.34, 0.45], [0.22, 0.56],
          [0.36, 0.64], [0.31, 0.73], [0.15, 0.71], [0.26, 0.71], [0.45, 0.62, 'exit'],
        ]),
      ],
    },
    t: {
      w: 0.42,
      entry: { x: 0.04, y: 0.64 },
      exit: { x: 0.41, y: 0.62 },
      strokes: [
        pts([
          [0.05, 0.64, 'entry'], [0.20, 0.22, 'asc'], [0.18, 0.69], [0.25, 0.73], [0.41, 0.62, 'exit'],
        ]),
        pts([[0.08, 0.43, 'cross'], [0.36, 0.41, 'cross']], 'cross'),
      ],
    },
    u: {
      w: 0.54,
      entry: { x: 0.04, y: 0.64 },
      exit: { x: 0.53, y: 0.62 },
      strokes: [
        pts([
          [0.05, 0.64, 'entry'], [0.15, 0.44], [0.14, 0.66], [0.22, 0.73],
          [0.35, 0.66], [0.42, 0.44], [0.41, 0.69], [0.47, 0.73], [0.53, 0.62, 'exit'],
        ]),
      ],
    },
    v: {
      w: 0.50,
      entry: { x: 0.04, y: 0.60 },
      exit: { x: 0.49, y: 0.52 },
      strokes: [
        pts([
          [0.05, 0.58, 'entry'], [0.13, 0.44], [0.25, 0.72], [0.39, 0.45], [0.49, 0.52, 'exit'],
        ]),
      ],
    },
    w: {
      w: 0.72,
      entry: { x: 0.04, y: 0.60 },
      exit: { x: 0.71, y: 0.52 },
      strokes: [
        pts([
          [0.05, 0.58, 'entry'], [0.13, 0.44], [0.22, 0.72], [0.36, 0.47],
          [0.47, 0.72], [0.61, 0.45], [0.71, 0.52, 'exit'],
        ]),
      ],
    },
    x: {
      w: 0.50,
      entry: { x: 0.06, y: 0.64 },
      exit: { x: 0.49, y: 0.62 },
      strokes: [
        pts([[0.10, 0.44], [0.26, 0.58], [0.41, 0.72], [0.49, 0.62, 'exit']]),
        pts([[0.42, 0.44], [0.25, 0.58], [0.10, 0.72]]),
      ],
    },
    y: {
      w: 0.54,
      entry: { x: 0.04, y: 0.62 },
      exit: { x: 0.53, y: 0.62 },
      strokes: [
        pts([
          [0.05, 0.60, 'entry'], [0.15, 0.44], [0.16, 0.67], [0.25, 0.72], [0.39, 0.63],
          [0.43, 0.44], [0.39, 0.87, 'desc'], [0.28, 0.96, 'desc'], [0.18, 0.90, 'desc'],
          [0.27, 0.77, 'desc'], [0.53, 0.62, 'exit'],
        ]),
      ],
    },
    z: {
      w: 0.48,
      entry: { x: 0.06, y: 0.50 },
      exit: { x: 0.47, y: 0.64 },
      strokes: [
        pts([[0.10, 0.46], [0.40, 0.44], [0.12, 0.71], [0.40, 0.72], [0.47, 0.64, 'exit']]),
      ],
    },

    // --- CHỮ IN HOA VIẾT TAY (A–Z) ---
    A: { w: 0.66, exit: { x: 0.64, y: 0.66 }, strokes: [pts([[0.08, 0.72], [0.34, 0.12, 'asc'], [0.58, 0.72], [0.64, 0.66, 'exit']]), pts([[0.18, 0.52, 'cross'], [0.52, 0.50, 'cross']], 'cross')] },
    B: { w: 0.62, exit: { x: 0.58, y: 0.68 }, strokes: [pts([[0.14, 0.14, 'asc'], [0.12, 0.72]]), pts([[0.12, 0.15, 'asc'], [0.42, 0.13, 'asc'], [0.50, 0.27, 'asc'], [0.39, 0.41], [0.14, 0.43], [0.46, 0.45], [0.54, 0.59], [0.41, 0.72], [0.12, 0.72]])] },
    C: { w: 0.60, exit: { x: 0.58, y: 0.64 }, strokes: [pts([[0.52, 0.21, 'asc'], [0.37, 0.12, 'asc'], [0.18, 0.22, 'asc'], [0.10, 0.48], [0.18, 0.68], [0.38, 0.73], [0.58, 0.64, 'exit']])] },
    D: { w: 0.64, exit: { x: 0.58, y: 0.66 }, strokes: [pts([[0.14, 0.14, 'asc'], [0.12, 0.72]]), pts([[0.12, 0.15, 'asc'], [0.42, 0.16, 'asc'], [0.56, 0.36], [0.52, 0.60], [0.34, 0.72], [0.12, 0.72]])] },
    E: { w: 0.56, exit: { x: 0.55, y: 0.68 }, strokes: [pts([[0.50, 0.14, 'asc'], [0.15, 0.15, 'asc'], [0.12, 0.71], [0.52, 0.71]]), pts([[0.14, 0.43, 'cross'], [0.44, 0.42, 'cross']], 'cross')] },
    F: { w: 0.54, strokes: [pts([[0.50, 0.14, 'asc'], [0.15, 0.15, 'asc'], [0.12, 0.72]]), pts([[0.14, 0.44, 'cross'], [0.43, 0.42, 'cross']], 'cross')] },
    G: { w: 0.64, exit: { x: 0.62, y: 0.66 }, strokes: [pts([[0.54, 0.21, 'asc'], [0.38, 0.12, 'asc'], [0.18, 0.22, 'asc'], [0.10, 0.48], [0.18, 0.68], [0.38, 0.73], [0.54, 0.63], [0.54, 0.46], [0.34, 0.46]])] },
    H: { w: 0.64, exit: { x: 0.62, y: 0.66 }, strokes: [pts([[0.14, 0.13, 'asc'], [0.12, 0.72]]), pts([[0.54, 0.13, 'asc'], [0.52, 0.72]]), pts([[0.13, 0.44, 'cross'], [0.53, 0.42, 'cross']], 'cross')] },
    I: { w: 0.38, strokes: [pts([[0.22, 0.14, 'asc'], [0.18, 0.72]]), pts([[0.10, 0.14, 'asc'], [0.32, 0.14, 'asc']]), pts([[0.09, 0.72], [0.31, 0.72]])] },
    J: { w: 0.48, strokes: [pts([[0.38, 0.14, 'asc'], [0.34, 0.66], [0.22, 0.74], [0.10, 0.67], [0.08, 0.58]])] },
    K: { w: 0.62, exit: { x: 0.60, y: 0.66 }, strokes: [pts([[0.14, 0.13, 'asc'], [0.12, 0.72]]), pts([[0.52, 0.14, 'asc'], [0.15, 0.46], [0.54, 0.72], [0.60, 0.66, 'exit']])] },
    L: { w: 0.56, exit: { x: 0.55, y: 0.68 }, strokes: [pts([[0.18, 0.14, 'asc'], [0.12, 0.71], [0.52, 0.72], [0.55, 0.68, 'exit']])] },
    M: { w: 0.78, exit: { x: 0.76, y: 0.66 }, strokes: [pts([[0.10, 0.72], [0.18, 0.14, 'asc'], [0.40, 0.54], [0.62, 0.14, 'asc'], [0.68, 0.72], [0.76, 0.66, 'exit']])] },
    N: { w: 0.64, exit: { x: 0.62, y: 0.66 }, strokes: [pts([[0.12, 0.72], [0.16, 0.14, 'asc'], [0.52, 0.71], [0.56, 0.14, 'asc']])] },
    O: { w: 0.64, strokes: [pts([[0.36, 0.12, 'asc'], [0.16, 0.22, 'asc'], [0.10, 0.48], [0.18, 0.68], [0.38, 0.73], [0.54, 0.58], [0.56, 0.30, 'asc'], [0.36, 0.12, 'asc']])] },
    P: { w: 0.58, strokes: [pts([[0.14, 0.14, 'asc'], [0.12, 0.72]]), pts([[0.13, 0.15, 'asc'], [0.44, 0.14, 'asc'], [0.52, 0.29, 'asc'], [0.42, 0.44], [0.14, 0.45]])] },
    Q: { w: 0.66, strokes: [pts([[0.36, 0.12, 'asc'], [0.16, 0.22, 'asc'], [0.10, 0.48], [0.18, 0.68], [0.38, 0.73], [0.54, 0.58], [0.56, 0.30, 'asc'], [0.36, 0.12, 'asc']]), pts([[0.38, 0.58], [0.62, 0.76]])] },
    R: { w: 0.62, exit: { x: 0.60, y: 0.66 }, strokes: [pts([[0.14, 0.14, 'asc'], [0.12, 0.72]]), pts([[0.13, 0.15, 'asc'], [0.44, 0.14, 'asc'], [0.51, 0.29, 'asc'], [0.38, 0.44], [0.15, 0.45], [0.52, 0.72], [0.60, 0.66, 'exit']])] },
    S: { w: 0.56, exit: { x: 0.52, y: 0.66 }, strokes: [pts([[0.48, 0.20, 'asc'], [0.32, 0.12, 'asc'], [0.16, 0.22, 'asc'], [0.20, 0.37], [0.45, 0.48], [0.48, 0.64], [0.32, 0.73], [0.12, 0.67]])] },
    T: { w: 0.60, strokes: [pts([[0.08, 0.15, 'asc'], [0.54, 0.14, 'asc']]), pts([[0.31, 0.15, 'asc'], [0.27, 0.72]])] },
    U: { w: 0.64, exit: { x: 0.62, y: 0.66 }, strokes: [pts([[0.15, 0.14, 'asc'], [0.14, 0.58], [0.24, 0.72], [0.44, 0.70], [0.53, 0.52], [0.54, 0.14, 'asc'], [0.52, 0.70], [0.62, 0.66, 'exit']])] },
    V: { w: 0.62, strokes: [pts([[0.10, 0.14, 'asc'], [0.32, 0.72], [0.56, 0.14, 'asc']])] },
    W: { w: 0.80, strokes: [pts([[0.08, 0.14, 'asc'], [0.22, 0.72], [0.40, 0.34], [0.56, 0.72], [0.74, 0.14, 'asc']])] },
    X: { w: 0.60, strokes: [pts([[0.12, 0.14, 'asc'], [0.52, 0.72]]), pts([[0.52, 0.14, 'asc'], [0.10, 0.72]])] },
    Y: { w: 0.60, strokes: [pts([[0.10, 0.14, 'asc'], [0.31, 0.46], [0.54, 0.14, 'asc']]), pts([[0.31, 0.46], [0.28, 0.72]])] },
    Z: { w: 0.58, strokes: [pts([[0.10, 0.15, 'asc'], [0.52, 0.14, 'asc'], [0.10, 0.71], [0.54, 0.72]])] },

    // --- CHỮ SỐ VIẾT TAY (0–9) ---
    0: { w: 0.52, strokes: [pts([[0.30, 0.16, 'asc'], [0.14, 0.30], [0.12, 0.58], [0.26, 0.72], [0.42, 0.60], [0.44, 0.30], [0.30, 0.16, 'asc']])] },
    1: { w: 0.38, strokes: [pts([[0.12, 0.30], [0.24, 0.16, 'asc'], [0.22, 0.72]])] },
    2: { w: 0.52, strokes: [pts([[0.12, 0.28], [0.26, 0.16, 'asc'], [0.42, 0.24], [0.38, 0.42], [0.11, 0.71], [0.46, 0.72]])] },
    3: { w: 0.50, strokes: [pts([[0.13, 0.22], [0.29, 0.16, 'asc'], [0.42, 0.26], [0.28, 0.42], [0.44, 0.54], [0.38, 0.70], [0.20, 0.73], [0.10, 0.66]])] },
    4: { w: 0.54, strokes: [pts([[0.38, 0.16, 'asc'], [0.10, 0.52], [0.48, 0.52]]), pts([[0.38, 0.16, 'asc'], [0.35, 0.72]])] },
    5: { w: 0.50, strokes: [pts([[0.43, 0.17, 'asc'], [0.17, 0.18, 'asc'], [0.14, 0.42], [0.34, 0.40], [0.44, 0.54], [0.36, 0.71], [0.18, 0.73], [0.10, 0.66]])] },
    6: { w: 0.52, strokes: [pts([[0.40, 0.17, 'asc'], [0.22, 0.26], [0.12, 0.54], [0.20, 0.72], [0.38, 0.70], [0.44, 0.54], [0.32, 0.44], [0.14, 0.52]])] },
    7: { w: 0.50, strokes: [pts([[0.10, 0.18, 'asc'], [0.45, 0.17, 'asc'], [0.22, 0.72]]), pts([[0.18, 0.45, 'cross'], [0.39, 0.44, 'cross']], 'cross')] },
    8: { w: 0.52, strokes: [pts([[0.28, 0.42], [0.15, 0.30], [0.26, 0.16, 'asc'], [0.41, 0.26], [0.28, 0.42], [0.12, 0.58], [0.24, 0.73], [0.42, 0.62], [0.28, 0.42]])] },
    9: { w: 0.52, strokes: [pts([[0.42, 0.32], [0.30, 0.16, 'asc'], [0.14, 0.26], [0.16, 0.42], [0.32, 0.44], [0.43, 0.30], [0.34, 0.72]])] },

    // --- DẤU CÂU & KÝ HIỆU TOÁN HỌC ---
    '.': { w: 0.20, strokes: [pts([[0.09, 0.70, 'dot'], [0.11, 0.72, 'dot']], 'dot')] },
    ',': { w: 0.22, strokes: [pts([[0.12, 0.68], [0.10, 0.77], [0.06, 0.82]])] },
    '!': { w: 0.24, strokes: [pts([[0.13, 0.16, 'asc'], [0.11, 0.58]]), pts([[0.11, 0.70, 'dot'], [0.12, 0.72, 'dot']], 'dot')] },
    '?': { w: 0.44, strokes: [pts([[0.10, 0.26], [0.22, 0.15, 'asc'], [0.36, 0.23], [0.32, 0.38], [0.20, 0.48], [0.20, 0.58]]), pts([[0.20, 0.70, 'dot'], [0.21, 0.72, 'dot']], 'dot')] },
    ':': { w: 0.22, strokes: [pts([[0.11, 0.48, 'dot'], [0.12, 0.49, 'dot']], 'dot'), pts([[0.10, 0.70, 'dot'], [0.11, 0.71, 'dot']], 'dot')] },
    ';': { w: 0.24, strokes: [pts([[0.12, 0.48, 'dot'], [0.13, 0.49, 'dot']], 'dot'), pts([[0.12, 0.68], [0.10, 0.77], [0.06, 0.82]])] },
    '-': { w: 0.36, strokes: [pts([[0.06, 0.56], [0.30, 0.55]])] },
    '–': { w: 0.44, strokes: [pts([[0.05, 0.56], [0.39, 0.55]])] },
    '—': { w: 0.52, strokes: [pts([[0.04, 0.56], [0.48, 0.55]])] },
    '+': { w: 0.46, strokes: [pts([[0.08, 0.54], [0.38, 0.53]]), pts([[0.23, 0.38], [0.22, 0.68]])] },
    '=': { w: 0.46, strokes: [pts([[0.08, 0.48], [0.38, 0.47]]), pts([[0.08, 0.61], [0.38, 0.60]])] },
    '/': { w: 0.38, strokes: [pts([[0.32, 0.16, 'asc'], [0.08, 0.74]])] },
    '(': { w: 0.28, strokes: [pts([[0.22, 0.15, 'asc'], [0.10, 0.44], [0.22, 0.76]])] },
    ')': { w: 0.28, strokes: [pts([[0.06, 0.15, 'asc'], [0.18, 0.44], [0.06, 0.76]])] },
    '%': { w: 0.58, strokes: [pts([[0.48, 0.18, 'asc'], [0.12, 0.72]]), pts([[0.18, 0.24], [0.12, 0.30], [0.18, 0.36], [0.24, 0.30], [0.18, 0.24]]), pts([[0.44, 0.56], [0.38, 0.62], [0.44, 0.68], [0.50, 0.62], [0.44, 0.56]])] },
    '"': { w: 0.30, strokes: [pts([[0.09, 0.18, 'asc'], [0.07, 0.31]]), pts([[0.21, 0.18, 'asc'], [0.19, 0.31]])] },
    "'": { w: 0.20, strokes: [pts([[0.11, 0.18, 'asc'], [0.08, 0.32]])] },
    '→': { w: 0.58, strokes: [pts([[0.06, 0.54], [0.50, 0.53]]), pts([[0.38, 0.43], [0.51, 0.53], [0.38, 0.64]])] },
    '>': { w: 0.42, strokes: [pts([[0.08, 0.38], [0.34, 0.54], [0.08, 0.68]])] },
    '<': { w: 0.42, strokes: [pts([[0.34, 0.38], [0.08, 0.54], [0.34, 0.68]])] },
  };

  /**
   * Tách 1 ký tự tiếng Việt ra (chữ gốc + dấu mũ/râu/gạch ngang + dấu thanh)
   */
  function decomposeVietnameseChar(ch) {
    const s = String(ch || '');
    if (!s) return { base: '', shape: '', tone: '', isUpper: false };
    if (s === 'đ') return { base: 'd', shape: 'bar', tone: '', isUpper: false };
    if (s === 'Đ') return { base: 'D', shape: 'bar', tone: '', isUpper: true };

    const nfd = s.normalize('NFD');
    const base = nfd[0] || s;
    const isUpper = base >= 'A' && base <= 'Z';
    let shape = '';
    let tone = '';
    for (let i = 1; i < nfd.length; i += 1) {
      const cp = nfd.charCodeAt(i);
      if (cp === 0x0302) shape = 'circumflex'; // ^
      else if (cp === 0x0306) shape = 'breve'; // ă
      else if (cp === 0x031b) shape = 'horn';  // ơ, ư
      else if (cp === 0x0301) tone = 'acute';  // sắc
      else if (cp === 0x0300) tone = 'grave';  // huyền
      else if (cp === 0x0309) tone = 'hook';   // hỏi
      else if (cp === 0x0303) tone = 'tilde';  // ngã
      else if (cp === 0x0323) tone = 'dot';    // nặng
    }
    return { base, shape, tone, isUpper };
  }

  function buildDiacriticStrokes(baseDef, shape, tone, isUpper, dna) {
    const out = [];
    const cx = baseDef.w * 0.5 + dna.diacriticOffsetX;
    const topRef = isUpper ? 0.08 : 0.36;
    const sc = dna.diacriticScale;

    if (shape === 'bar') {
      const yBar = isUpper ? 0.43 : 0.26;
      out.push(pts([[baseDef.w * 0.16, yBar, 'cross'], [baseDef.w * 0.86, yBar - 0.01, 'cross']], 'cross'));
    } else if (shape === 'circumflex') {
      out.push(pts([
        [cx - 0.11 * sc, topRef + 0.01],
        [cx, topRef - 0.07 * sc],
        [cx + 0.11 * sc, topRef + 0.01],
      ], 'dot'));
    } else if (shape === 'breve') {
      out.push(pts([
        [cx - 0.11 * sc, topRef - 0.05 * sc],
        [cx, topRef + 0.02 * sc],
        [cx + 0.11 * sc, topRef - 0.05 * sc],
      ], 'dot'));
    } else if (shape === 'horn') {
      const hx = baseDef.w * 0.86;
      const hy = isUpper ? 0.24 : 0.44;
      out.push(pts([
        [hx - 0.02, hy - 0.04],
        [hx + 0.08 * sc, hy - 0.06 * sc],
        [hx + 0.05 * sc, hy + 0.04 * sc],
      ], 'dot'));
    }

    if (tone) {
      const hasTopShape = shape === 'circumflex' || shape === 'breve';
      const ty = hasTopShape ? topRef - 0.11 * sc : topRef - 0.04 * sc;
      const tx = hasTopShape ? cx + 0.09 * sc : cx;
      if (tone === 'acute') {
        out.push(pts([[tx + 0.08 * sc, ty - 0.06 * sc], [tx - 0.04 * sc, ty + 0.03 * sc]], 'dot'));
      } else if (tone === 'grave') {
        out.push(pts([[tx - 0.06 * sc, ty - 0.06 * sc], [tx + 0.06 * sc, ty + 0.03 * sc]], 'dot'));
      } else if (tone === 'hook') {
        out.push(pts([
          [tx - 0.04 * sc, ty - 0.06 * sc],
          [tx + 0.05 * sc, ty - 0.06 * sc],
          [tx + 0.04 * sc, ty],
          [tx - 0.02 * sc, ty + 0.02 * sc],
          [tx + 0.02 * sc, ty + 0.05 * sc],
        ], 'dot'));
      } else if (tone === 'tilde') {
        out.push(pts([
          [tx - 0.09 * sc, ty + 0.01],
          [tx - 0.03 * sc, ty - 0.04 * sc],
          [tx + 0.04 * sc, ty + 0.02 * sc],
          [tx + 0.10 * sc, ty - 0.03 * sc],
        ], 'dot'));
      } else if (tone === 'dot') {
        out.push(pts([[baseDef.w * 0.48, 0.80, 'dot'], [baseDef.w * 0.50, 0.82, 'dot']], 'dot'));
      }
    }
    return out;
  }

  /**
   * v208: Nội suy Cubic Hermite chuẩn toán học (đảm bảo đi CHÍNH XÁC qua p2 tại t = 1 -> 0% răng cưa!)
   * Tiếp tuyến m_k = smoothScale * (p_{k+1} - p_{k-1}) / 2: angularity cao -> nét gãy bút bi sắc; thấp -> lượn mượt!
   */
  function smoothStrokeCatmullRom(strokePts, angularity = 0.38) {
    if (!Array.isArray(strokePts) || strokePts.length <= 2) return strokePts || [];
    const smoothScale = clamp(1.0 - angularity * 0.78, 0.18, 1.0);
    const steps = angularity > 0.72 ? 3 : 4;
    const out = [];
    const n = strokePts.length;
    for (let i = 0; i < n - 1; i += 1) {
      const p0 = strokePts[Math.max(0, i - 1)];
      const p1 = strokePts[i];
      const p2 = strokePts[i + 1];
      const p3 = strokePts[Math.min(n - 1, i + 2)];
      const m1x = 0.5 * smoothScale * (p2.x - p0.x);
      const m1y = 0.5 * smoothScale * (p2.y - p0.y);
      const m2x = 0.5 * smoothScale * (p3.x - p1.x);
      const m2y = 0.5 * smoothScale * (p3.y - p1.y);
      out.push({ x: p1.x, y: p1.y });
      for (let s = 1; s < steps; s += 1) {
        const t = s / steps;
        const t2 = t * t;
        const t3 = t2 * t;
        const h00 = 2 * t3 - 3 * t2 + 1;
        const h10 = t3 - 2 * t2 + t;
        const h01 = -2 * t3 + 3 * t2;
        const h11 = t3 - t2;
        out.push({
          x: h00 * p1.x + h10 * m1x + h01 * p2.x + h11 * m2x,
          y: h00 * p1.y + h10 * m1y + h01 * p2.y + h11 * m2y,
        });
      }
    }
    out.push({ x: strokePts[n - 1].x, y: strokePts[n - 1].y });
    return out;
  }

  /**
   * Biến hình hình thái học hữu cơ 1 ký tự theo đúng `morphoDNA` + `variantSeed` (0 lặp khuôn!)
   * v208: Chuẩn hóa dấu góc nghiêng (slantDeg > 0 = NGẢ PHẢI!), thêm dao động từng chữ theo `messiness` & `glyphQuirks`!
   */
  function morphParametricSkeleton(ch, rawMorphoDNA = null, variantSeed = 1) {
    const dna = normalizeMorphoDNA(rawMorphoDNA);
    const dec = decomposeVietnameseChar(ch);
    const baseKey = String(dec.base || ch);
    const def = BASE_GLYPHS[ch] || BASE_GLYPHS[baseKey] || BASE_GLYPHS[baseKey.toLowerCase()];
    if (!def) return null;

    const rng = seededRand((variantSeed * 2654435761) ^ (ch.charCodeAt(0) * 131) ^ ((variantSeed >>> 3) * 31));
    const mess = dna.messiness;
    const baseY = CANONICAL_METRICS.baseline; // 0.72
    const xScale = dna.bowlAspectRatio * (1 + (rng() - 0.5) * (0.10 + mess * 0.16));
    const xHScale = dna.xHeightRatio * (1 + (rng() - 0.5) * (0.08 + mess * 0.16));
    const ascScale = dna.ascenderRatio * (1 + (rng() - 0.5) * (0.10 + mess * 0.18));
    const descScale = dna.descenderRatio * (1 + (rng() - 0.5) * (0.10 + mess * 0.18));
    // v208: DƯƠNG = nghiêng đỉnh chữ sang PHẢI! Thêm dao động nghiêng riêng mỗi chữ (`slantJitterDeg`)
    const charSlantDeg = clamp(dna.slantDeg + (rng() - 0.5) * 2 * dna.slantJitterDeg, -30, 32);
    const slantRad = (charSlantDeg * Math.PI) / 180;
    const shearK = Math.tan(slantRad); // -(y - baseY) * shearK > 0 khi y < baseY & slantDeg > 0 -> NGẢ PHẢI!
    const charVertOffset = (rng() - 0.5) * (0.015 + mess * 0.042);
    const jitterAmp = 0.012 + dna.angularity * 0.010 + mess * 0.022;
    const quirks = dna.glyphQuirks || DEFAULT_MORPHO_DNA.glyphQuirks;
    const lowerBase = baseKey.toLowerCase();

    const transformPoint = (p, centerW, ptIdx, strokeLen) => {
      let x = p.x;
      let y = p.y;

      // 1. Kiểu vòng khuyết trên (`h, l, b, k, f`) và dưới (`g, y, j`) + thói quen viết phóng khoáng
      if (p.role === 'asc') {
        if (dna.ascLoopStyle === 'collapsed_stick') {
          x = centerW * 0.34 + (x - centerW * 0.34) * 0.25;
        } else if (dna.ascLoopStyle === 'narrow_loop') {
          x = centerW * 0.34 + (x - centerW * 0.34) * 0.60;
        } else {
          const loopExpand = 0.80 + dna.loopRoundness * 0.48 + (quirks.fTallLoop && lowerBase === 'f' ? 0.16 : 0);
          x = centerW * 0.34 + (x - centerW * 0.34) * loopExpand;
        }
      } else if (p.role === 'desc') {
        if (dna.descLoopStyle === 'straight_hook') {
          x = centerW * 0.62 + (x - centerW * 0.62) * 0.28;
        } else if (dna.descLoopStyle === 'narrow_loop') {
          x = centerW * 0.54 + (x - centerW * 0.54) * 0.60;
        } else {
          const dExpand = 0.80 + dna.loopRoundness * 0.46 + (quirks.gLongTail && (lowerBase === 'g' || lowerBase === 'y') ? 0.18 : 0);
          x = centerW * 0.54 + (x - centerW * 0.54) * dExpand;
        }
      }

      // 1B. Thói quen chữ cái tự nhiên (`glyphQuirks` + `tBarStyle` + chữ hoa uốn mềm)
      if (p.role === 'cross' && (lowerBase === 't' || lowerBase === 'd')) {
        if (dna.tBarStyle === 'high_sweeping') {
          y -= 0.04;
          if (ptIdx === strokeLen - 1) { x += 0.20 + mess * 0.12; y -= 0.03; }
        } else if (dna.tBarStyle === 'slashed') {
          if (ptIdx === 0) y += 0.04;
          if (ptIdx === strokeLen - 1) { x += 0.16; y -= 0.06; }
        }
      }
      if (quirks.aOpenTop && lowerBase === 'a' && ptIdx === 0) {
        x += 0.05; y += 0.04;
      }
      if (quirks.oUnclosed && lowerBase === 'o' && ptIdx === strokeLen - 1) {
        x -= 0.06; y -= 0.03;
      }
      if (quirks.capsCursive && dec.isUpper) {
        // Uốn nhẹ nét chữ hoa in thẳng thành chữ hoa viết tay mềm mại có độ cong đầu/đuôi
        if (ptIdx === 0) { x -= 0.04; y += 0.03; }
        if (ptIdx === strokeLen - 1) { x += 0.05 + dna.exitFlourishLen * 0.4; y -= 0.02; }
      }

      // 2. Co giãn chiều cao theo 3 vùng quanh đường cơ sở (`baseline = 0.72`)
      if (y < CANONICAL_METRICS.xTop) {
        const xSpan = (baseY - CANONICAL_METRICS.xTop) * xHScale;
        const ascExtra = (CANONICAL_METRICS.xTop - y) * ascScale;
        y = baseY - xSpan - ascExtra;
      } else if (y <= baseY) {
        y = baseY - (baseY - y) * xHScale;
      } else {
        y = baseY + (y - baseY) * descScale;
      }

      // 3. Điểm vào / điểm ra nối nét + đuôi hất tự nhiên
      if (p.role === 'entry' || p.role === 'exit') {
        y = clamp(y + dna.entryExitSlope, 0.42, 0.78);
        if (p.role === 'exit' && dna.exitFlourishLen > 0.02) {
          x += dna.exitFlourishLen * 0.45;
          y -= dna.exitFlourishLen * 0.12;
        }
      }

      // 4. Độ bè bụng chữ + NGHIÊNG ĐÚNG CHIỀU (slantDeg > 0 -> NGẢ PHẢI!) + rung hữu cơ từng điểm
      x = x * xScale - (y - baseY) * shearK;
      x += (rng() - 0.5) * jitterAmp;
      y += charVertOffset + (rng() - 0.5) * jitterAmp;
      return { x, y: clamp(y, -0.14, 1.16) };
    };

    const rawStrokes = def.strokes.slice();
    if (dec.shape || dec.tone) {
      const diac = buildDiacriticStrokes(def, dec.shape, dec.tone, dec.isUpper, dna);
      for (let i = 0; i < diac.length; i += 1) rawStrokes.push(diac[i]);
    }

    const finalStrokes = rawStrokes.map((st) => {
      const morphed = st.map((p, idx) => transformPoint(p, def.w, idx, st.length));
      return smoothStrokeCatmullRom(morphed, dna.angularity);
    });

    // v208: Neo entry/exit KHỚP CHÍNH XÁC đầu/đuôi nét chữ thật -> 0% nét nối lơ lửng đứt đoạn!
    const primaryStroke = finalStrokes[0] || [];
    const entryPt = def.entry && primaryStroke.length
      ? { x: primaryStroke[0].x, y: primaryStroke[0].y }
      : null;
    const exitPt = def.exit && primaryStroke.length
      ? { x: primaryStroke[primaryStroke.length - 1].x, y: primaryStroke[primaryStroke.length - 1].y }
      : null;
    const advanceWidth = Math.max(0.18, def.w * xScale * dna.letterSpacingScale);

    return {
      char: ch,
      strokes: finalStrokes,
      entryAnchor: entryPt,
      exitAnchor: exitPt,
      advanceWidth,
      baselineNorm: CANONICAL_METRICS.baseline,
      isCanonical: true,
      isParametric: true,
    };
  }

  /**
   * v208 FIX CHÍ MẠNG: Hợp nhất `morphoDNA` — thông số Gemini Vision phân tích thực tế LUÔN ưu tiên
   * ghi đè các hằng số dự phòng của `empirical`!
   */
  function fuseEmpiricalAndAiMorphoDNA(empirical = {}, aiJson = {}) {
    const cleanEmp = {};
    if (empirical && typeof empirical === 'object') {
      for (const [k, v] of Object.entries(empirical)) {
        if (v !== undefined && v !== null && v !== '') cleanEmp[k] = v;
      }
    }
    const cleanAi = {};
    if (aiJson && typeof aiJson === 'object') {
      for (const [k, v] of Object.entries(aiJson)) {
        if (v !== undefined && v !== null && v !== '') cleanAi[k] = v;
      }
    }
    return normalizeMorphoDNA({
      ...DEFAULT_MORPHO_DNA,
      ...cleanEmp,
      ...cleanAi,
      glyphQuirks: {
        ...DEFAULT_MORPHO_DNA.glyphQuirks,
        ...(cleanEmp.glyphQuirks || {}),
        ...(cleanAi.glyphQuirks || {}),
      },
    });
  }

  const api = Object.freeze({
    CANONICAL_METRICS,
    DEFAULT_MORPHO_DNA,
    BASE_GLYPHS,
    normalizeMorphoDNA,
    decomposeVietnameseChar,
    smoothStrokeCatmullRom,
    morphParametricSkeleton,
    fuseEmpiricalAndAiMorphoDNA,
    hasGlyph: (ch) => {
      const dec = decomposeVietnameseChar(ch);
      return Boolean(BASE_GLYPHS[ch] || BASE_GLYPHS[dec.base] || BASE_GLYPHS[String(dec.base || '').toLowerCase()]);
    },
  });

  NS.handwritingParametricGlyphs = api;
  global.NoirHandwritingParametricGlyphs = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : self));
