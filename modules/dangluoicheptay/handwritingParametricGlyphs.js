/**
 * ============================================================================
 * 🧬 MOD 54 — ĐĂNGLƯỜICHÉPTAY: MULTI-FAMILY INT8 SKELETON ENGINE v227
 * (modules/dangluoicheptay/handwritingParametricGlyphs.js)
 * ============================================================================
 * Đồng thuận 3 vòng /PhanBienGemini (Gemini Neon · Cao):
 *  - 3+1 Họ khung xương độc lập lượng tử hóa Int8 (`0..100`, `-1` nhấc bút):
 *      1. `print_sharp`   (F_PRINT_SHARP)   — Chữ in tách nét, góc gấp RDP, 0 cầu nối
 *      2. `semi_cursive`  (F_SEMI_CURSIVE)  — Nửa in nửa nối sinh viên tự nhiên
 *      3. `round_cursive` (F_ROUND_CURSIVE) — Chữ vở ô ly bụng tròn, vòng khuyết rõ, nối mượt
 *      4. `fast_slanted`  (F_FAST_SLANTED)  — Kế thừa `semi_cursive` + nghiêng 19° + ngoáy cuối từ (0 KB)
 *  - Hard-Routing tuyệt đối: cấm trộn trung bình 50/50 giữa các họ chữ!
 *  - Ánh xạ trực tiếp 6 Enum cực trị Prompt Gemini Vision v5 sang 3 tầng ngoáy sinh cơ học:
 *      (1) Vị trí dòng kẻ (`ruleAffinity`, `wordJumpSigma`, `charBounce`, `lineArcDrift`)
 *      (2) Hình thái & suy biến (`endWordSlur`, `intraCharBreak`, `loopCollapseRate`, `sizeVariance`)
 *      (3) Kết nối & dấu Việt (`kerningEntropy`, `diacriticDriftX`, `diacriticFlatten` + Chống đè dấu O(1))
 *  - Tích hợp thuật toán OSS thuần JS: Ramer-Douglas-Peucker (`simplifyRDP`), Chaikin Subdivision,
 *    1D Simplex Noise & Sigma-Lognormal Velocity Profile.
 * ============================================================================
 */
(function initBiHandwritingParametricGlyphs(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const CANONICAL_METRICS = Object.freeze({
    ascTop: 0.08,
    xTop: 0.42,
    baseline: 0.72,
    descBot: 0.96,
    defaultXHeight: 0.30,
  });

  const FAMILY_EXTREMES = Object.freeze({
    print_sharp: Object.freeze({
      id: 'print_sharp',
      label: 'Chữ in tách nét gãy góc sắc cạnh',
      connectionRate: 0.02,
      angularity: 0.88,
      slantDeg: 2,
      intraCharBreak: 0.32,
      bowlAspectRatio: 0.90,
      loopRoundness: 0.22,
      ascLoopStyle: 'collapsed_stick',
      descLoopStyle: 'straight_hook',
      tBarStyle: 'centered',
      letterSpacingScale: 1.05,
      exitFlourishLen: 0.01,
      letterForms: {
        a: 'two_story_print', e: 'open_angular', r: 'print_hook', b_h_k_l: 'single_stick',
        g_y_p_q: 'straight_slash', m_n_u: 'sharp_peak', t_d: 'short_center', o: 'open_top_gap',
        s: 'sharp_z_s', f: 'simple_print_hook', v_w: 'sharp_angle', capsStyle: 'sharp_print',
        diacriticStyle: 'sharp_slash', digitStyle: 'sharp_print',
      },
    }),
    semi_cursive: Object.freeze({
      id: 'semi_cursive',
      label: 'Nửa in nửa nối thuận tay sinh viên',
      connectionRate: 0.42,
      angularity: 0.45,
      slantDeg: 7,
      intraCharBreak: 0.12,
      bowlAspectRatio: 0.98,
      loopRoundness: 0.54,
      ascLoopStyle: 'narrow_loop',
      descLoopStyle: 'narrow_loop',
      tBarStyle: 'high_sweeping',
      letterSpacingScale: 0.97,
      exitFlourishLen: 0.08,
      letterForms: {
        a: 'one_story_open', e: 'closed_loop', r: 'flat_top_cursive', b_h_k_l: 'narrow_loop',
        g_y_p_q: 'open_j_hook', m_n_u: 'flat_bridge', t_d: 'long_right_flick', o: 'closed_round',
        s: 'round_s', f: 'tall_double_loop', v_w: 'sharp_angle', capsStyle: 'round_print',
        diacriticStyle: 'neat_short', digitStyle: 'sharp_print',
      },
    }),
    round_cursive: Object.freeze({
      id: 'round_cursive',
      label: 'Chữ vở ô ly bụng tròn vòng khuyết nối nét',
      connectionRate: 0.86,
      angularity: 0.10,
      slantDeg: 11,
      intraCharBreak: 0.03,
      bowlAspectRatio: 1.12,
      loopRoundness: 0.90,
      ascLoopStyle: 'open_loop',
      descLoopStyle: 'open_loop',
      tBarStyle: 'high_sweeping',
      letterSpacingScale: 0.91,
      exitFlourishLen: 0.14,
      letterForms: {
        a: 'one_story_round', e: 'closed_loop', r: 'flat_top_cursive', b_h_k_l: 'wide_loop',
        g_y_p_q: 'closed_loop', m_n_u: 'rounded', t_d: 'long_right_flick', o: 'closed_round',
        s: 'round_s', f: 'tall_double_loop', v_w: 'rounded_cup', capsStyle: 'cursive',
        diacriticStyle: 'wide_sweeping', digitStyle: 'round_cursive',
      },
    }),
    fast_slanted: Object.freeze({
      id: 'fast_slanted',
      label: 'Tốc ký nghiêng mạnh phóng khoáng',
      connectionRate: 0.65,
      angularity: 0.58,
      slantDeg: 19,
      intraCharBreak: 0.18,
      bowlAspectRatio: 1.12,
      loopRoundness: 0.34,
      ascLoopStyle: 'narrow_loop',
      descLoopStyle: 'straight_hook',
      tBarStyle: 'slashed',
      letterSpacingScale: 0.89,
      exitFlourishLen: 0.19,
      letterForms: {
        a: 'one_story_open', e: 'open_angular', r: 'sharp_v', b_h_k_l: 'narrow_loop',
        g_y_p_q: 'straight_slash', m_n_u: 'sharp_peak', t_d: 'slashed', o: 'open_top_gap',
        s: 'sharp_z_s', f: 'tall_double_loop', v_w: 'sharp_angle', capsStyle: 'cursive',
        diacriticStyle: 'wide_sweeping', digitStyle: 'slanted_fast',
      },
    }),
  });

  // Tương thích ngược tên gọi cũ `semi_cursive_student`
  const ARCHETYPE_PRESETS = Object.freeze({
    ...FAMILY_EXTREMES,
    semi_cursive_student: FAMILY_EXTREMES.semi_cursive,
  });

  const BASELINE_MODE_MAP = Object.freeze({
    locked_line: Object.freeze({ ruleAffinity: 0.00, wordJumpSigma: 0.03, charBounce: 0.03, lineArcDrift: 0.04 }),
    floating_high: Object.freeze({ ruleAffinity: -0.22, wordJumpSigma: 0.14, charBounce: 0.12, lineArcDrift: 0.12 }),
    sinking_low: Object.freeze({ ruleAffinity: 0.26, wordJumpSigma: 0.15, charBounce: 0.13, lineArcDrift: 0.14 }),
    erratic_bounce: Object.freeze({ ruleAffinity: -0.06, wordJumpSigma: 0.25, charBounce: 0.20, lineArcDrift: 0.22 }),
  });

  const CORNER_GEOM_MAP = Object.freeze({
    razor_angular: 0.92,
    mixed: 0.48,
    wide_round: 0.08,
  });

  const SIZE_VAR_MAP = Object.freeze({
    uniform: 0.05,
    moderate: 0.14,
    wild_jumping: 0.26,
  });

  const DIACRITIC_STYLE_MAP = Object.freeze({
    neat_centered: Object.freeze({ driftX: 0.04, flatten: 0.0 }),
    slanted_fast: Object.freeze({ driftX: 0.22, flatten: 0.45 }),
    flattened_shifted: Object.freeze({ driftX: 0.38, flatten: 0.80 }),
  });

  const SCRAWL_LEVEL_MAP = Object.freeze({
    neat: Object.freeze({ endWordSlur: 0.04, kerningEntropy: 0.06, messiness: 0.16, scrawlEntropy: 0.14, loopCollapseRate: 0.08, wordTiltDeg: 0.7, slantJitterDeg: 1.2 }),
    student_fast: Object.freeze({ endWordSlur: 0.18, kerningEntropy: 0.20, messiness: 0.52, scrawlEntropy: 0.54, loopCollapseRate: 0.38, wordTiltDeg: 2.5, slantJitterDeg: 3.6 }),
    heavy_scrawl: Object.freeze({ endWordSlur: 0.30, kerningEntropy: 0.38, messiness: 0.84, scrawlEntropy: 0.86, loopCollapseRate: 0.68, wordTiltDeg: 4.8, slantJitterDeg: 5.8 }),
  });

  const DEFAULT_LETTER_FORMS = FAMILY_EXTREMES.semi_cursive.letterForms;
  const DEFAULT_MORPHO_DNA = Object.freeze({
    archetype: 'semi_cursive',
    skeletonFamily: 'semi_cursive',
    baselineMode: 'floating_high',
    cornerGeometry: 'mixed',
    sizeVarianceMode: 'moderate',
    diacriticStyleMode: 'slanted_fast',
    scrawlLevel: 'student_fast',
    xHeightRatio: 0.98,
    ascenderRatio: 1.14,
    descenderRatio: 1.18,
    bowlAspectRatio: 0.98,
    widthToHeightRatio: 0.98,
    loopRoundness: 0.54,
    ascLoopStyle: 'narrow_loop',
    descLoopStyle: 'narrow_loop',
    angularity: 0.45,
    slantDeg: 7,
    slantJitterDeg: 3.6,
    messiness: 0.52,
    wordTiltDeg: 2.5,
    scrawlEntropy: 0.54,
    loopCollapseRate: 0.38,
    wordEndCompression: 0.22,
    endWordSlur: 0.18,
    kerningEntropy: 0.20,
    intraCharBreak: 0.12,
    strokeOvershoot: 0.14,
    ruleAffinity: 0.0,
    wordJumpSigma: 0.12,
    charBounce: 0.10,
    lineArcDrift: 0.10,
    baselineDriftPerLine: 0.48,
    sizeVariance: 0.14,
    cursiveConnectionProb: 0.42,
    connectionRate: 0.42,
    entryExitSlope: 0.01,
    exitFlourishLen: 0.08,
    tBarStyle: 'high_sweeping',
    baselineWaveAmp: 0.44,
    diacriticOffsetX: 0.06,
    diacriticDriftX: 0.16,
    diacriticFlatten: 0.35,
    diacriticScale: 1.0,
    letterSpacingScale: 0.97,
    wordSpacingScale: 1.0,
    strokeWeightScale: 1.0,
    strokeTaper: 0.50,
    pressureContrast: 0.58,
    inkDryness: 0.18,
    nibSizeMm: 0.5,
    mistakeRate: 0.016,
    letterForms: DEFAULT_LETTER_FORMS,
    glyphQuirks: Object.freeze({ aOpenTop: false, oUnclosed: false, fTallLoop: true, gLongTail: true, rFlatArch: false, capsCursive: false }),
  });

  function clamp(v, lo, hi) {
    const n = Number(v);
    if (!Number.isFinite(n)) return lo;
    return n < lo ? lo : n > hi ? hi : n;
  }

  function safeFiniteNum(v, fallback) {
    if (v === null || v === undefined || v === '') return fallback;
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function seededRand(seed) {
    let s = (Number(seed) || 1337) >>> 0;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function simplex1D(x, seed = 1337) {
    if (!Number.isFinite(x)) return 0;
    const safeSeed = Number.isFinite(Number(seed)) ? (Number(seed) >>> 0) : 1337;
    const xi = Math.floor(x);
    const xf = x - xi;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const hashGrad = (n) => {
      let h = (Math.imul(n ^ safeSeed, 374761393) + Math.imul(safeSeed, 668265263)) >>> 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
      h = (h ^ (h >>> 16)) >>> 0;
      return (h / 2147483647.5) - 1.0;
    };
    const v0 = hashGrad(xi) * xf;
    const v1 = hashGrad(xi + 1) * (xf - 1.0);
    return Math.max(-1, Math.min(1, (v0 + u * (v1 - v0)) * 2.1));
  }

  // OSS: Ramer-Douglas-Peucker polyline simplification (MIT algorithm, pure JS)
  function simplifyRDP(ptsArr, eps) {
    if (!Array.isArray(ptsArr) || ptsArr.length <= 2) return ptsArr || [];
    let maxD = 0;
    let maxI = 0;
    const a = ptsArr[0];
    const b = ptsArr[ptsArr.length - 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    for (let i = 1; i < ptsArr.length - 1; i += 1) {
      const p = ptsArr[i];
      const d = lenSq > 1e-8
        ? Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / Math.sqrt(lenSq)
        : Math.hypot(p.x - a.x, p.y - a.y);
      if (d > maxD) { maxD = d; maxI = i; }
    }
    if (maxD > eps) {
      const left = simplifyRDP(ptsArr.slice(0, maxI + 1), eps);
      const right = simplifyRDP(ptsArr.slice(maxI), eps);
      return left.slice(0, -1).concat(right);
    }
    return [a, b];
  }

  // OSS: Chaikin Corner-Cutting 1-step subdivision (làm mềm tròn bụng nét cho F_ROUND_CURSIVE)
  function chaikinSubdivide(ptsArr) {
    if (!Array.isArray(ptsArr) || ptsArr.length <= 2) return ptsArr || [];
    const out = [ptsArr[0]];
    for (let i = 0; i < ptsArr.length - 1; i += 1) {
      const p = ptsArr[i];
      const q = ptsArr[i + 1];
      out.push({ x: p.x * 0.75 + q.x * 0.25, y: p.y * 0.75 + q.y * 0.25, role: p.role || 'body' });
      out.push({ x: p.x * 0.25 + q.x * 0.75, y: p.y * 0.25 + q.y * 0.75, role: q.role || 'body' });
    }
    out.push(ptsArr[ptsArr.length - 1]);
    return out;
  }

  // ============================================================================
  // BỘ GIẢI MÃ KHUNG XƯƠNG LƯỢNG TỬ HÓA INT8 (`0..100`, `-1` = nhấc bút)
  // Định dạng gọn: [wInt, ...flatCoords], ví dụ [48, 10,42, 10,72, -1, 10,50, 38,44, 40,72]
  // ============================================================================
  function decodeInt8Glyph(packed, hasEntryExit = false) {
    if (!Array.isArray(packed) || packed.length < 5) return null;
    const w = packed[0] / 100;
    const strokes = [];
    let cur = [];
    for (let i = 1; i < packed.length;) {
      if (packed[i] === -1) {
        if (cur.length >= 2) strokes.push(cur);
        cur = [];
        i += 1;
        continue;
      }
      if (i + 1 >= packed.length) break;
      const x = packed[i] / 100;
      const y = packed[i + 1] / 100;
      const role = y < 0.34 ? 'asc' : (y > 0.76 ? 'desc' : 'body');
      cur.push({ x, y, role });
      i += 2;
    }
    if (cur.length >= 2) strokes.push(cur);
    if (!strokes.length) return null;
    let entry = null;
    let exit = null;
    if (hasEntryExit && strokes[0].length >= 2) {
      strokes[0][0].role = 'entry';
      const lastSt = strokes[strokes.length - 1];
      lastSt[lastSt.length - 1].role = 'exit';
      entry = { x: strokes[0][0].x, y: strokes[0][0].y };
      exit = { x: lastSt[lastSt.length - 1].x, y: lastSt[lastSt.length - 1].y };
    }
    return { w, entry, exit, strokes };
  }

  // ----------------------------------------------------------------------------
  // 1. KHO CHUNG ~42 KÝ TỰ CƠ BẢN (áp Family Operator RDP / Chaikin tự động)
  // ----------------------------------------------------------------------------
  const SHARED_INT8 = Object.freeze({
    c: [42, 38,47, 24,42, 10,54, 14,70, 34,72, 42,65],
    i: [22, 12,43, 10,71, -1, 12,30, 14,32],
    j: [26, 16,43, 14,88, 6,96, -1, 16,30, 18,32],
    o: [46, 30,42, 13,46, 9,60, 20,72, 37,69, 43,54, 32,42],
    u: [48, 10,43, 11,68, 22,72, 37,65, 40,43, 41,72],
    v: [44, 7,42, 22,72, 40,42],
    w: [66, 6,42, 18,72, 33,47, 48,72, 62,42],
    x: [44, 9,42, 37,72, -1, 38,42, 8,72],
    C: [58, 52,20, 36,12, 16,24, 10,50, 18,70, 42,72, 54,64],
    F: [52, 14,14, 12,72, -1, 14,15, 48,14, -1, 14,43, 42,42],
    I: [34, 18,14, 16,72, -1, 8,14, 28,14, -1, 8,72, 28,72],
    J: [46, 36,14, 34,64, 22,73, 10,66],
    L: [52, 14,14, 12,71, 48,72],
    O: [62, 34,12, 15,24, 10,50, 20,70, 42,72, 55,54, 53,26, 34,12],
    P: [56, 14,14, 12,72, -1, 14,15, 44,15, 50,30, 40,44, 14,45],
    U: [62, 14,14, 13,58, 24,72, 44,70, 53,54, 54,14],
    V: [60, 10,14, 31,72, 54,14],
    W: [78, 8,14, 22,72, 40,34, 56,72, 72,14],
    X: [58, 10,14, 50,72, -1, 50,14, 10,72],
    Y: [58, 10,14, 30,45, 52,14, -1, 30,45, 28,72],
    Z: [56, 10,15, 50,14, 10,71, 52,72],
    1: [36, 12,28, 24,16, 22,72],
    5: [48, 42,17, 16,18, 14,42, 34,40, 44,54, 36,71, 12,68],
    6: [50, 38,17, 18,28, 11,56, 22,72, 40,68, 43,52, 26,44, 13,54],
    '.': [18, 9,70, 11,72],
    ',': [22, 12,68, 10,78, 6,83],
    '!': [22, 12,16, 11,58, -1, 11,70, 12,72],
    '?': [42, 10,26, 22,15, 36,24, 30,40, 20,50, 20,58, -1, 20,70, 21,72],
    ':': [20, 10,48, 11,50, -1, 10,70, 11,72],
    ';': [22, 11,48, 12,50, -1, 11,68, 9,78, 6,83],
    '-': [34, 6,56, 28,55],
    '–': [42, 5,56, 37,55],
    '—': [50, 4,56, 46,55],
    '+': [44, 8,54, 36,53, -1, 22,38, 21,68],
    '=': [44, 8,48, 36,47, -1, 8,61, 36,60],
    '/': [36, 30,16, 8,74],
    '(': [26, 20,15, 10,44, 20,76],
    ')': [26, 6,15, 16,44, 6,76],
    '%': [56, 46,18, 12,72, -1, 18,24, 12,30, 18,36, 24,30, 18,24, -1, 42,56, 36,62, 42,68, 48,62, 42,56],
    '"': [28, 8,18, 7,31, -1, 20,18, 19,31],
    "'": [18, 10,18, 8,32],
    '→': [56, 6,54, 48,53, -1, 36,43, 49,53, 36,64],
    '>': [40, 8,38, 32,54, 8,68],
    '<': [40, 32,38, 8,54, 32,68],
  });

  // ----------------------------------------------------------------------------
  // 2. HỌ 1: F_PRINT_SHARP (Chữ in tách nét, góc gấp sắc cạnh, 0 cầu nối, Mẫu 2!)
  // ----------------------------------------------------------------------------
  const PRINT_SHARP_INT8 = Object.freeze({
    a: [48, 12,45, 28,41, 40,46, 40,72, -1, 40,56, 18,56, 10,64, 18,72, 39,69],
    b: [46, 10,9, 10,72, -1, 10,47, 30,42, 41,54, 33,71, 10,70],
    d: [48, 39,9, 39,72, -1, 39,47, 19,42, 9,55, 17,71, 39,69],
    e: [44, 11,56, 39,55, -1, 38,44, 17,42, 9,56, 16,71, 39,70],
    f: [34, 32,14, 21,9, 15,20, 15,72, -1, 4,44, 30,43],
    g: [48, 40,46, 22,42, 10,55, 16,71, 39,68, -1, 40,43, 39,87, 22,96],
    h: [46, 10,9, 10,72, -1, 10,53, 24,42, 39,46, 40,72],
    k: [44, 10,9, 10,72, -1, 39,42, 11,58, -1, 18,54, 41,72],
    l: [22, 11,9, 11,72],
    m: [70, 8,42, 8,72, -1, 8,50, 23,42, 35,48, 35,72, -1, 35,50, 52,42, 63,48, 63,72],
    n: [46, 10,42, 10,72, -1, 10,51, 26,42, 39,48, 39,72],
    o: [46, 26,42, 10,54, 18,71, -1, 26,42, 41,55, 32,71, 18,71],
    p: [46, 11,42, 11,96, -1, 11,46, 30,42, 41,54, 33,70, 11,69],
    q: [48, 38,46, 20,42, 9,55, 18,71, 38,68, -1, 38,42, 38,96, 46,90],
    r: [34, 11,42, 11,72, -1, 11,52, 21,42, 32,43],
    s: [40, 36,45, 16,41, 10,51, 34,58, -1, 34,58, 33,71, 9,71],
    t: [34, 17,18, 17,71, 29,72, -1, 5,43, 31,42],
    u: [46, 10,42, 11,70, 26,72, 38,65, -1, 39,42, 39,72],
    v: [44, 7,42, 22,72, -1, 40,42, 22,72],
    w: [66, 6,42, 18,72, -1, 33,46, 18,72, -1, 33,46, 48,72, -1, 62,42, 48,72],
    y: [46, 8,42, 23,71, -1, 41,42, 13,96],
    z: [44, 8,43, 39,42, -1, 39,42, 9,71, -1, 9,71, 40,72],
    A: [62, 7,72, 31,12, -1, 31,12, 55,72, -1, 16,52, 46,51],
    B: [58, 12,13, 12,72, -1, 12,14, 42,14, 47,28, 36,41, 12,42, -1, 12,42, 45,44, 51,58, 40,72, 12,72],
    D: [60, 12,13, 12,72, -1, 12,14, 42,16, 54,38, 48,62, 32,72, 12,72],
    E: [52, 12,13, 12,72, -1, 12,14, 48,14, -1, 12,42, 42,42, -1, 12,71, 49,72],
    G: [60, 50,20, 34,12, 15,24, 10,50, 18,70, 42,72, 52,62, -1, 52,62, 52,46, 33,46],
    H: [60, 12,12, 12,72, -1, 50,12, 50,72, -1, 12,43, 50,42],
    K: [58, 12,12, 12,72, -1, 50,13, 13,45, -1, 24,38, 52,72],
    M: [74, 9,72, 11,13, -1, 11,13, 37,54, -1, 37,54, 63,13, -1, 63,13, 65,72],
    N: [60, 11,72, 12,13, -1, 12,13, 50,72, -1, 50,72, 51,13],
    Q: [64, 34,12, 14,24, 10,50, 20,70, 44,72, 54,52, 52,24, 34,12, -1, 38,56, 60,76],
    R: [58, 12,13, 12,72, -1, 12,14, 43,14, 49,29, 38,44, 12,44, -1, 28,44, 52,72],
    S: [52, 46,19, 28,12, 12,23, 16,38, 45,48, 47,64, 28,72, 9,67],
    T: [56, 6,14, 52,14, -1, 29,14, 29,72],
    0: [48, 26,15, 11,30, 11,58, 24,72, 39,58, 39,28, 26,15, -1, 15,62, 35,24],
    2: [48, 10,27, 25,15, 42,24, 38,40, 9,71, 44,72],
    3: [46, 11,20, 28,15, 41,25, 25,42, -1, 25,42, 43,54, 35,71, 10,68],
    4: [52, 35,15, 8,52, 46,52, -1, 35,15, 34,72],
    7: [48, 8,17, 44,16, 20,72, -1, 16,45, 38,44],
    8: [48, 25,41, 12,28, 24,15, 39,26, 25,41, -1, 25,41, 10,57, 24,72, 41,60, 25,41],
    9: [48, 40,29, 26,15, 11,26, 15,43, 39,38, -1, 40,26, 32,72],
  });

  // ----------------------------------------------------------------------------
  // 3. HỌ 2: F_SEMI_CURSIVE (Nửa in nửa nối thuận tay sinh viên)
  // ----------------------------------------------------------------------------
  const SEMI_CURSIVE_INT8 = Object.freeze({
    a: [50, 36,44, 16,46, 10,61, 21,72, 38,65, 42,44, 42,71, 49,66],
    b: [48, 8,60, 18,22, 16,9, 10,24, 12,70, 29,72, 42,60, 38,46, 22,45, 46,62],
    d: [50, 37,46, 18,45, 10,59, 19,72, 38,65, 41,11, 40,71, 49,66],
    e: [46, 8,62, 36,54, 37,44, 21,42, 11,55, 18,71, 44,65],
    f: [38, 32,16, 24,9, 18,24, 16,74, 12,92, -1, 5,45, 34,42],
    g: [50, 39,46, 21,43, 11,57, 19,71, 39,65, 41,44, 38,87, 25,96, 12,90],
    h: [50, 8,58, 16,18, 14,9, 11,71, 14,53, 28,43, 40,48, 40,71, 49,65],
    k: [48, 8,58, 15,18, 13,9, 11,71, -1, 38,43, 14,57, 28,60, 44,72, 48,66],
    l: [28, 7,60, 17,20, 15,9, 11,26, 13,70, 26,65],
    m: [72, 7,52, 12,43, 12,71, 14,50, 28,43, 37,49, 37,71, 39,50, 54,43, 63,49, 63,71, 71,65],
    n: [48, 7,52, 12,43, 12,71, 14,51, 28,43, 40,49, 40,71, 48,65],
    p: [48, 11,42, 11,95, -1, 12,50, 28,42, 42,52, 35,70, 14,70, 46,64],
    q: [50, 39,46, 20,43, 10,57, 19,71, 39,65, 40,44, 39,95, 48,88],
    r: [40, 6,60, 14,42, 29,42, 27,69, 39,64],
    s: [42, 7,62, 26,42, 36,46, 18,54, 36,64, 24,72, 10,69, 40,63],
    t: [38, 7,60, 18,22, 17,69, 26,72, 37,64, -1, 7,41, 37,37],
    y: [50, 7,56, 15,43, 16,68, 27,72, 40,62, 42,43, 36,88, 22,96, 12,92],
    z: [46, 8,45, 38,44, 11,71, 38,72, 45,65],
    A: [64, 8,72, 33,12, 56,72, 63,66, -1, 17,51, 50,49],
    B: [60, 14,14, 12,72, -1, 13,15, 42,14, 49,28, 38,41, 14,43, 46,46, 52,60, 38,72, 12,72],
    D: [62, 14,14, 12,72, -1, 13,15, 42,16, 55,36, 51,60, 34,72, 12,72],
    E: [54, 48,14, 15,15, 12,71, 50,71, -1, 14,43, 44,42],
    G: [62, 52,20, 36,12, 16,24, 10,49, 18,69, 39,73, 53,62, 53,46, 33,46],
    H: [62, 14,13, 12,72, -1, 52,13, 50,72, -1, 13,44, 51,42],
    K: [60, 14,13, 12,72, -1, 50,14, 15,46, 52,72, 59,66],
    M: [76, 9,72, 16,14, 39,54, 60,14, 66,72, 74,66],
    N: [62, 11,72, 16,14, 50,71, 55,14],
    Q: [64, 35,12, 15,23, 10,49, 19,69, 40,73, 54,58, 55,29, 35,12, -1, 38,57, 61,76],
    R: [60, 14,14, 12,72, -1, 13,15, 43,14, 50,29, 38,44, 15,45, 51,72, 59,66],
    S: [54, 47,20, 31,12, 15,23, 20,38, 44,48, 47,64, 31,73, 12,67],
    T: [58, 8,15, 52,14, -1, 30,15, 27,72],
    0: [50, 29,16, 13,30, 12,58, 25,72, 41,60, 43,30, 29,16],
    2: [50, 11,28, 25,16, 41,24, 37,42, 11,71, 45,72],
    3: [48, 12,22, 28,16, 41,26, 27,42, 43,54, 37,70, 19,73, 10,66],
    4: [52, 37,16, 10,52, 47,52, -1, 37,16, 34,72],
    7: [48, 10,18, 44,17, 21,72, -1, 17,45, 38,44],
    8: [50, 27,42, 14,30, 25,16, 40,26, 27,42, 12,58, 24,73, 41,62, 27,42],
    9: [50, 41,32, 29,16, 13,26, 16,42, 32,44, 42,30, 33,72],
  });

  // ----------------------------------------------------------------------------
  // 4. HỌ 3: F_ROUND_CURSIVE (Chữ vở ô ly bụng bầu tròn, vòng khuyết rộng, nối dài — Mẫu 1!)
  // ----------------------------------------------------------------------------
  const ROUND_CURSIVE_INT8 = Object.freeze({
    a: [54, 6,62, 18,45, 38,44, 20,44, 10,57, 16,71, 34,72, 44,56, 45,44, 43,70, 54,62],
    b: [54, 5,62, 28,28, 34,10, 21,9, 13,26, 13,68, 26,73, 44,64, 46,48, 33,44, 36,56, 54,58],
    d: [56, 6,62, 20,45, 39,46, 22,44, 10,58, 18,72, 38,68, 45,28, 49,9, 39,11, 39,70, 56,62],
    e: [50, 5,64, 28,58, 42,48, 32,42, 15,47, 11,62, 22,72, 49,62],
    f: [46, 6,62, 30,24, 36,9, 24,10, 17,36, 14,88, 22,96, 30,86, 16,68, 45,58],
    g: [54, 6,62, 20,45, 39,46, 21,44, 10,58, 18,72, 39,66, 43,45, 39,86, 28,96, 17,90, 24,78, 54,60],
    h: [56, 5,62, 27,26, 33,9, 20,10, 13,28, 13,71, 18,52, 32,43, 44,48, 43,71, 56,62],
    k: [54, 5,62, 27,26, 32,9, 20,10, 13,28, 13,71, 20,52, 38,44, 42,52, 24,58, 42,72, 54,62],
    l: [38, 5,62, 26,26, 31,9, 19,10, 12,28, 15,70, 26,72, 38,62],
    m: [78, 5,60, 14,44, 15,71, 20,48, 32,43, 41,49, 41,71, 46,48, 59,43, 68,49, 67,71, 78,62],
    n: [54, 5,60, 15,44, 16,71, 21,48, 35,43, 45,49, 44,71, 54,62],
    p: [54, 5,60, 15,44, 14,95, 22,84, 15,52, 30,43, 44,50, 42,68, 24,72, 54,62],
    q: [54, 6,62, 22,44, 40,46, 20,44, 10,58, 18,72, 39,66, 41,45, 38,94, 48,88, 54,66],
    r: [46, 5,62, 16,42, 34,43, 30,69, 46,62],
    s: [48, 5,64, 24,42, 35,45, 20,54, 39,64, 26,73, 12,68, 48,62],
    t: [44, 5,62, 20,22, 18,68, 28,73, 44,62, -1, 8,39, 42,34],
    y: [54, 5,60, 16,44, 17,68, 28,72, 41,62, 44,44, 39,87, 28,96, 17,90, 25,77, 54,60],
    z: [50, 6,52, 20,44, 39,45, 14,71, 36,72, 50,62],
    A: [68, 8,68, 22,72, 38,12, 54,72, 68,62, -1, 22,52, 58,48],
    B: [64, 18,16, 12,72, 26,72, 52,62, 49,47, 26,43, 49,33, 46,15, 22,12, 10,22],
    D: [66, 20,14, 12,71, 36,73, 56,56, 55,26, 36,12, 14,18, 24,26],
    E: [56, 48,18, 32,12, 16,24, 20,39, 38,42, 16,48, 12,64, 28,73, 54,64],
    G: [66, 52,20, 34,12, 14,28, 12,56, 28,73, 50,64, 54,48, 38,48, 48,72, 65,62],
    H: [66, 10,22, 22,12, 14,72, 24,46, 52,44, 56,12, 48,72, 65,62],
    K: [64, 12,20, 22,12, 14,72, -1, 56,14, 20,45, 48,72, 63,62],
    M: [80, 6,62, 18,14, 30,68, 46,16, 58,68, 70,18, 72,70, 80,62],
    N: [66, 6,62, 18,14, 48,70, 58,14, 65,24],
    Q: [66, 38,12, 16,24, 11,52, 24,72, 48,68, 56,42, 48,16, 38,12, -1, 34,62, 54,74, 66,64],
    R: [64, 18,14, 12,72, -1, 14,18, 44,13, 52,28, 38,44, 16,44, 48,71, 63,62],
    S: [58, 48,18, 32,12, 16,24, 26,42, 48,54, 42,71, 18,72, 10,64, 56,62],
    T: [62, 10,22, 32,12, 56,16, -1, 33,15, 26,71, 16,72],
    0: [52, 32,15, 14,28, 11,58, 26,73, 44,58, 45,28, 32,15],
    2: [54, 12,28, 28,15, 44,24, 38,44, 12,70, 26,68, 48,72],
    3: [52, 14,22, 30,15, 44,26, 26,42, 46,56, 38,72, 18,73, 11,64],
    4: [54, 36,16, 12,50, 48,51, -1, 38,18, 33,72],
    7: [52, 10,20, 28,16, 46,18, 22,72, -1, 16,46, 38,44],
    8: [52, 29,42, 14,28, 27,15, 43,26, 29,42, 12,58, 26,73, 44,60, 29,42],
    9: [52, 43,30, 30,15, 13,26, 16,43, 34,44, 44,28, 32,73, 22,71],
  });

  // Dựng sẵn cache 3 họ hoàn chỉnh lúc khởi tạo (<= 2 MB RAM, tra O(1)!)
  const FAMILY_GLYPH_TABLES = {};
  function buildFamilyTables() {
    const buildOne = (famId, overrideInt8, hasLinks, opMode) => {
      const tbl = {};
      const allKeys = new Set([...Object.keys(SHARED_INT8), ...Object.keys(overrideInt8)]);
      for (const k of allKeys) {
        const isOverride = Object.prototype.hasOwnProperty.call(overrideInt8, k);
        const packed = isOverride ? overrideInt8[k] : SHARED_INT8[k];
        const isLowerAlpha = k >= 'a' && k <= 'z';
        const g = decodeInt8Glyph(packed, hasLinks && isLowerAlpha);
        if (!g) continue;
        if (opMode === 'sharp') {
          g.entry = null;
          g.exit = null;
          if (!isOverride) g.strokes = g.strokes.map((st) => simplifyRDP(st, 0.035));
        } else if (opMode === 'round') {
          // Áp Chaikin Corner-Cutting 1 bước lên toàn bộ nét của F_ROUND_CURSIVE để đường cong mượt tròn rõ rệt!
          g.strokes = g.strokes.map((st) => (st.length >= 3 ? chaikinSubdivide(st) : st));
        }
        tbl[k] = g;
      }
      return tbl;
    };
    FAMILY_GLYPH_TABLES.print_sharp = buildOne('print_sharp', PRINT_SHARP_INT8, false, 'sharp');
    FAMILY_GLYPH_TABLES.semi_cursive = buildOne('semi_cursive', SEMI_CURSIVE_INT8, true, 'none');
    FAMILY_GLYPH_TABLES.round_cursive = buildOne('round_cursive', ROUND_CURSIVE_INT8, true, 'round');
    // fast_slanted kế thừa trực tiếp semi_cursive (0 KB bổ sung!)
    FAMILY_GLYPH_TABLES.fast_slanted = FAMILY_GLYPH_TABLES.semi_cursive;
  }
  buildFamilyTables();

  const BASE_GLYPHS = FAMILY_GLYPH_TABLES.semi_cursive;

  function canonicalFamilyId(raw) {
    const s = String(raw || '').toLowerCase().trim();
    if (s === 'print_sharp' || s === 'f_print_sharp') return 'print_sharp';
    if (s === 'round_cursive' || s === 'f_round_cursive') return 'round_cursive';
    if (s === 'fast_slanted' || s === 'f_fast_slanted') return 'fast_slanted';
    if (s === 'semi_cursive' || s === 'semi_cursive_student' || s === 'f_semi_cursive') return 'semi_cursive';
    return '';
  }

  function inferArchetypeFromMetrics(d = {}) {
    const explicit = canonicalFamilyId(d.skeletonFamily || d.archetype);
    if (explicit) return explicit;
    const conn = safeFiniteNum(d.connectionRate ?? d.cursiveConnectionProb, null);
    const ang = safeFiniteNum(d.angularity, null);
    const sl = safeFiniteNum(d.slantDeg, null);
    if (conn !== null && conn <= 0.36) return 'print_sharp';
    if (ang !== null && ang >= 0.62 && (conn === null || conn < 0.52)) return 'print_sharp';
    if (sl !== null && Math.abs(sl) >= 16 && (conn === null || conn >= 0.50)) return 'fast_slanted';
    if (conn !== null && conn >= 0.68 && (ang === null || ang <= 0.36)) return 'round_cursive';
    return 'semi_cursive';
  }

  /**
   * Chuẩn hóa `morphoDNA` v227 — Hard-Routing theo bảng cực trị Prompt v5, TUYỆT ĐỐI KHÔNG kéo về trung bình!
   */
  function normalizeMorphoDNA(raw = {}) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const macro = src.macro && typeof src.macro === 'object' ? src.macro : {};
    // Chỉ giữ các trường thực sự có giá trị (bỏ qua null/undefined/rỗng để không đè bảng cực trị!)
    const d = {};
    for (const obj of [src, macro]) {
      for (const [k, v] of Object.entries(obj)) {
        if (v !== null && v !== undefined && v !== '') d[k] = v;
      }
    }

    const familyId = inferArchetypeFromMetrics(d);
    const fam = FAMILY_EXTREMES[familyId] || FAMILY_EXTREMES.semi_cursive;

    // 1. Ánh xạ 5 Enum cực trị Prompt v5 (nếu có; ngược lại suy luận cực trị theo family!)
    const defaultBaseMode = familyId === 'print_sharp' ? 'floating_high' : (familyId === 'round_cursive' ? 'locked_line' : 'floating_high');
    const baselineMode = BASELINE_MODE_MAP[String(d.baselineMode || '')] ? String(d.baselineMode) : defaultBaseMode;
    const bm = BASELINE_MODE_MAP[baselineMode];

    const cornerGeometry = Object.prototype.hasOwnProperty.call(CORNER_GEOM_MAP, String(d.cornerGeometry || ''))
      ? String(d.cornerGeometry)
      : (familyId === 'print_sharp' ? 'razor_angular' : familyId === 'round_cursive' ? 'wide_round' : 'mixed');

    const sizeVarianceMode = Object.prototype.hasOwnProperty.call(SIZE_VAR_MAP, String(d.sizeVarianceMode || d.sizeVariance || ''))
      ? String(d.sizeVarianceMode || d.sizeVariance)
      : (familyId === 'print_sharp' ? 'moderate' : 'moderate');

    const rawDiacMode = String(d.diacriticStyleMode || (typeof d.diacriticStyle === 'string' ? d.diacriticStyle : '') || '');
    const diacriticStyleMode = DIACRITIC_STYLE_MAP[rawDiacMode]
      ? rawDiacMode
      : (familyId === 'round_cursive' ? 'neat_centered' : familyId === 'print_sharp' ? 'slanted_fast' : 'slanted_fast');
    const dm = DIACRITIC_STYLE_MAP[diacriticStyleMode];

    const rawScrawl = String(d.scrawlLevel || '').toLowerCase();
    const kinFlow = String(d.kinematicFlow || '').toLowerCase();
    const scrawlLevel = SCRAWL_LEVEL_MAP[rawScrawl]
      ? rawScrawl
      : (kinFlow.includes('scrawl') || kinFlow.includes('rushed') || kinFlow.includes('vội')
        ? 'heavy_scrawl'
        : (kinFlow.includes('careful') || kinFlow.includes('nắn') ? 'neat' : 'student_fast'));
    const sm = SCRAWL_LEVEL_MAP[scrawlLevel];

    // 2. Hợp nhất letterForms (Ưu tiên preset cực trị của family + ghi đè tường minh từ AI)
    const rawLf = {
      ...fam.letterForms,
      ...(src.letterForms && typeof src.letterForms === 'object' ? src.letterForms : {}),
      ...(d.letterForms && typeof d.letterForms === 'object' ? d.letterForms : {}),
    };
    const ascStyle = ['open_loop', 'narrow_loop', 'collapsed_stick'].includes(String(d.ascLoopStyle || ''))
      ? String(d.ascLoopStyle)
      : (rawLf.b_h_k_l === 'single_stick' ? 'collapsed_stick' : rawLf.b_h_k_l === 'wide_loop' ? 'open_loop' : fam.ascLoopStyle);
    const descStyle = ['open_loop', 'narrow_loop', 'straight_hook'].includes(String(d.descLoopStyle || ''))
      ? String(d.descLoopStyle)
      : (rawLf.g_y_p_q === 'straight_slash' ? 'straight_hook' : rawLf.g_y_p_q === 'closed_loop' ? 'open_loop' : fam.descLoopStyle);
    const tBar = ['high_sweeping', 'centered', 'slashed'].includes(String(d.tBarStyle || ''))
      ? String(d.tBarStyle)
      : (rawLf.t_d === 'short_center' ? 'centered' : rawLf.t_d === 'slashed' ? 'slashed' : fam.tBarStyle);

    // 3. Tham số số thực (Enum cực trị ưu tiên; nếu trường số cụ thể được truyền tường minh thì giữ nguyên!)
    const hasExplicitCorner = Object.prototype.hasOwnProperty.call(CORNER_GEOM_MAP, String(d.cornerGeometry || ''));
    const angularity = hasExplicitCorner
      ? CORNER_GEOM_MAP[cornerGeometry]
      : clamp(safeFiniteNum(d.angularity, fam.angularity), 0.0, 1.0);

    const connRate = familyId === 'print_sharp'
      ? clamp(safeFiniteNum(d.connectionRate ?? d.cursiveConnectionProb, fam.connectionRate), 0.0, 0.12)
      : clamp(safeFiniteNum(d.connectionRate ?? d.cursiveConnectionProb, fam.connectionRate), 0.0, 0.98);

    const slantDeg = clamp(safeFiniteNum(d.slantDeg, fam.slantDeg), -20, 30);
    const sizeVariance = typeof d.sizeVariance === 'string' && SIZE_VAR_MAP[d.sizeVariance]
      ? SIZE_VAR_MAP[d.sizeVariance]
      : clamp(safeFiniteNum(d.sizeVariance, SIZE_VAR_MAP[sizeVarianceMode]), 0.02, 0.30);

    const ruleAffinity = clamp(safeFiniteNum(d.ruleAffinity, bm.ruleAffinity), -0.35, 0.40);
    const wordJumpSigma = clamp(safeFiniteNum(d.wordJumpSigma, bm.wordJumpSigma), 0.0, 0.32);
    const charBounce = clamp(safeFiniteNum(d.charBounce, bm.charBounce), 0.0, 0.28);
    const lineArcDrift = clamp(safeFiniteNum(d.lineArcDrift, bm.lineArcDrift), 0.0, 0.30);

    const endWordSlur = clamp(safeFiniteNum(d.endWordSlur, sm.endWordSlur), 0.0, 0.38);
    const kerningEntropy = clamp(safeFiniteNum(d.kerningEntropy, sm.kerningEntropy), 0.0, 0.45);
    const intraCharBreak = clamp(safeFiniteNum(d.intraCharBreak, fam.intraCharBreak), 0.0, 0.55);
    const messiness = clamp(safeFiniteNum(d.messiness, sm.messiness), 0.04, 1.0);
    const scrawlEntropy = clamp(safeFiniteNum(d.scrawlEntropy, sm.scrawlEntropy), 0.04, 1.0);
    const loopCollapseRate = clamp(safeFiniteNum(d.loopCollapseRate, sm.loopCollapseRate), 0.0, 0.85);
    const wordTiltDeg = clamp(safeFiniteNum(d.wordTiltDeg, sm.wordTiltDeg), -6.5, 6.5);
    const slantJitterDeg = clamp(safeFiniteNum(d.slantJitterDeg, sm.slantJitterDeg), 0.0, 7.0);

    const diacriticDriftX = clamp(safeFiniteNum(d.diacriticDriftX, dm.driftX), 0.0, 0.45);
    const diacriticFlatten = clamp(safeFiniteNum(d.diacriticFlatten, dm.flatten), 0.0, 0.90);
    const bowlRatio = clamp(safeFiniteNum(d.widthToHeightRatio ?? d.bowlAspectRatio, fam.bowlAspectRatio), 0.66, 1.42);

    const q = d.glyphQuirks && typeof d.glyphQuirks === 'object' ? d.glyphQuirks : {};
    const letterForms = {
      a: ['one_story_round', 'one_story_open', 'two_story_print'].includes(rawLf.a) ? rawLf.a : fam.letterForms.a,
      e: ['closed_loop', 'open_angular'].includes(rawLf.e) ? rawLf.e : fam.letterForms.e,
      r: ['print_hook', 'flat_top_cursive', 'sharp_v'].includes(rawLf.r) ? rawLf.r : fam.letterForms.r,
      b_h_k_l: ['single_stick', 'narrow_loop', 'wide_loop'].includes(rawLf.b_h_k_l) ? rawLf.b_h_k_l : fam.letterForms.b_h_k_l,
      g_y_p_q: ['closed_loop', 'open_j_hook', 'straight_slash'].includes(rawLf.g_y_p_q) ? rawLf.g_y_p_q : fam.letterForms.g_y_p_q,
      m_n_u: ['rounded', 'sharp_peak', 'flat_bridge'].includes(rawLf.m_n_u) ? rawLf.m_n_u : fam.letterForms.m_n_u,
      t_d: ['short_center', 'long_right_flick', 'slashed'].includes(rawLf.t_d) ? rawLf.t_d : fam.letterForms.t_d,
      o: ['closed_round', 'open_top_gap'].includes(rawLf.o) ? rawLf.o : fam.letterForms.o,
      s: ['round_s', 'sharp_z_s'].includes(rawLf.s) ? rawLf.s : fam.letterForms.s,
      f: ['tall_double_loop', 'simple_print_hook'].includes(rawLf.f) ? rawLf.f : fam.letterForms.f,
      v_w: ['sharp_angle', 'rounded_cup'].includes(rawLf.v_w) ? rawLf.v_w : fam.letterForms.v_w,
      capsStyle: ['sharp_print', 'round_print', 'cursive'].includes(rawLf.capsStyle) ? rawLf.capsStyle : fam.letterForms.capsStyle,
      diacriticStyle: ['neat_short', 'wide_sweeping', 'sharp_slash'].includes(rawLf.diacriticStyle) ? rawLf.diacriticStyle : fam.letterForms.diacriticStyle,
      digitStyle: ['sharp_print', 'round_cursive', 'slanted_fast'].includes(rawLf.digitStyle) ? rawLf.digitStyle : fam.letterForms.digitStyle,
    };

    // v244: Tự động nâng cấp tất định JSON v4/v5 -> v6 (g 10 neo × 3 biến thể + cjk8 8 nét × 3 = 24 biến thể)
    const normalizedG = buildNormalizedV6GlyphMap(familyId, scrawlLevel, src.g || d.g || null);
    const normalizedCjk8 = buildNormalizedCjk8Map(familyId, scrawlLevel, src.cjk8 || d.cjk8 || null);
    const obsStr = typeof src.obs === 'string' ? src.obs : (typeof d.obs === 'string' ? d.obs : '');
    const scriptId = ['latin', 'kana', 'jamo', 'cyrillic', 'cjk8'].includes(String(src.script || d.script || ''))
      ? String(src.script || d.script)
      : 'latin';

    return {
      schemaVersion: 6,
      script: scriptId,
      obs: obsStr,
      g: normalizedG,
      cjk8: normalizedCjk8,
      archetype: familyId,
      skeletonFamily: familyId,
      baselineMode,
      cornerGeometry,
      sizeVarianceMode,
      diacriticStyleMode,
      scrawlLevel,
      _visualNotes: String(src._visualNotes || d._visualNotes || ''),
      evidence: src.evidence || d.evidence || null,
      xHeightRatio: clamp(safeFiniteNum(d.xHeightRatio, familyId === 'fast_slanted' ? 0.88 : 0.98), 0.72, 1.35),
      ascenderRatio: clamp(safeFiniteNum(d.ascenderRatio, familyId === 'print_sharp' ? 1.22 : 1.14), 0.75, 1.48),
      descenderRatio: clamp(safeFiniteNum(d.descenderRatio, familyId === 'print_sharp' ? 1.24 : 1.18), 0.75, 1.48),
      bowlAspectRatio: bowlRatio,
      widthToHeightRatio: bowlRatio,
      loopRoundness: clamp(safeFiniteNum(d.loopRoundness, fam.loopRoundness), 0.12, 1.0),
      ascLoopStyle: ascStyle,
      descLoopStyle: descStyle,
      angularity,
      slantDeg,
      slantJitterDeg,
      messiness,
      wordTiltDeg,
      scrawlEntropy,
      loopCollapseRate,
      wordEndCompression: clamp(safeFiniteNum(d.wordEndCompression, endWordSlur * 0.95), 0.0, 0.38),
      endWordSlur,
      kerningEntropy,
      intraCharBreak,
      strokeOvershoot: clamp(safeFiniteNum(d.strokeOvershoot, 0.04 + endWordSlur * 0.65), 0.0, 0.28),
      ruleAffinity,
      wordJumpSigma,
      charBounce,
      lineArcDrift,
      baselineDriftPerLine: clamp(safeFiniteNum(d.baselineDriftPerLine, Math.min(1.0, lineArcDrift * 3.8)), 0.0, 1.0),
      sizeVariance,
      cursiveConnectionProb: connRate,
      connectionRate: connRate,
      entryExitSlope: clamp(safeFiniteNum(d.entryExitSlope, 0.01), -0.08, 0.08),
      exitFlourishLen: clamp(safeFiniteNum(d.exitFlourishLen, fam.exitFlourishLen), 0.0, 0.30),
      tBarStyle: tBar,
      baselineWaveAmp: clamp(safeFiniteNum(d.baselineWave ?? d.baselineWaveAmp, Math.min(1.0, charBounce * 3.6)), 0.0, 1.0),
      diacriticOffsetX: clamp(safeFiniteNum(d.diacriticOffsetX, diacriticDriftX * 0.28), -0.06, 0.20),
      diacriticDriftX,
      diacriticFlatten,
      diacriticScale: clamp(safeFiniteNum(d.diacriticScale, 1.0), 0.75, 1.30),
      letterSpacingScale: clamp(safeFiniteNum(d.letterSpacing ?? d.letterSpacingScale, fam.letterSpacingScale), 0.72, 1.35),
      wordSpacingScale: clamp(safeFiniteNum(d.wordSpacing ?? d.wordSpacingScale, 1.0), 0.75, 1.45),
      strokeWeightScale: clamp(safeFiniteNum(d.strokeWeightScale, 1.0), 0.70, 1.50),
      strokeTaper: clamp(safeFiniteNum(d.strokeTaper, 0.52), 0.0, 1.0),
      pressureContrast: clamp(safeFiniteNum(d.pressureContrast, 0.58), 0.10, 1.0),
      inkDryness: clamp(safeFiniteNum(d.inkDryness, 0.18), 0.0, 0.65),
      nibSizeMm: clamp(safeFiniteNum(d.nibSizeMm, 0.5), 0.35, 1.0),
      mistakeRate: clamp(safeFiniteNum(d.mistakeRate, 0.016), 0.0, 0.08),
      letterForms,
      _normalized: true,
      glyphQuirks: {
        aOpenTop: letterForms.a === 'one_story_open' || Boolean(q.aOpenTop),
        oUnclosed: letterForms.o === 'open_top_gap' || Boolean(q.oUnclosed),
        fTallLoop: letterForms.f === 'tall_double_loop',
        gLongTail: letterForms.g_y_p_q === 'closed_loop',
        rFlatArch: letterForms.r === 'flat_top_cursive',
        capsCursive: letterForms.capsStyle === 'cursive',
      },
    };
  }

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
      if (cp === 0x0302) shape = 'circumflex';
      else if (cp === 0x0306) shape = 'breve';
      else if (cp === 0x031b) shape = 'horn';
      else if (cp === 0x0301) tone = 'acute';
      else if (cp === 0x0300) tone = 'grave';
      else if (cp === 0x0309) tone = 'hook';
      else if (cp === 0x0303) tone = 'tilde';
      else if (cp === 0x0323) tone = 'dot';
    }
    return { base, shape, tone, isUpper };
  }

  function isAscenderChar(ch) {
    if (!ch) return false;
    const dec = decomposeVietnameseChar(ch);
    if (dec.isUpper) return true;
    const lb = String(dec.base || ch).toLowerCase();
    return lb === 'b' || lb === 'd' || lb === 'f' || lb === 'h' || lb === 'k' || lb === 'l' || lb === 't';
  }

  function buildDiacriticStrokes(baseDef, shape, tone, isUpper, dna, guardCtx = null) {
    const out = [];
    const w = baseDef.w;
    const sc = dna.diacriticScale || 1.0;
    const flat = clamp(dna.diacriticFlatten ?? 0.35, 0, 0.9);
    let driftX = (dna.diacriticDriftX ?? 0.14) * w;
    let yLift = 0;
    let yCompress = 1.0;

    // O(1) Ascender Guard: chống dấu lệch phải đâm vào nét lên (h, l, b, k, t, d) của chữ kế tiếp!
    let toneRightExtra = 0.08 * sc;
    if (guardCtx?.nextCharIsAscender) {
      const maxSafeDx = Math.max(-0.04, 0.20 * w - 0.10 * sc);
      if (driftX > maxSafeDx) {
        driftX = maxSafeDx;
        yLift -= 0.028; // nâng nhẹ +0.09H để tạo khoảng thở rõ
      }
      toneRightExtra = 0.02 * sc;
    }
    // O(1) Previous-Line Floor Guard: chống dấu tầng kép (ế, ồ, ử) chạm đuôi (g, y, p, q) dòng trên!
    if (guardCtx?.compressMarkY) {
      yCompress = 0.72;
      yLift += 0.03;
    }

    const cx = w * 0.5 + driftX;
    const topRef = (isUpper ? 0.08 : 0.36) + yLift;

    if (shape === 'bar') {
      const yBar = isUpper ? 0.43 : 0.26;
      out.push([
        { x: w * 0.14, y: yBar, role: 'cross' },
        { x: w * (0.86 + flat * 0.12), y: yBar - 0.015, role: 'cross' },
      ]);
    } else if (shape === 'circumflex') {
      // Khi viết ngoáy (diacriticFlatten cao): dấu ^ bẹt dần thành nét gạch chéo/phẩy nhanh giống sinh viên!
      const peakH = (0.075 - flat * 0.052) * sc * yCompress;
      const slantR = flat * 0.05;
      out.push([
        { x: cx - 0.11 * sc, y: topRef + 0.012 * yCompress, role: 'dot' },
        { x: cx + slantR, y: topRef - peakH, role: 'dot' },
        { x: cx + (0.11 + slantR) * sc, y: topRef + (0.012 - flat * 0.01) * yCompress, role: 'dot' },
      ]);
    } else if (shape === 'breve') {
      const dipH = (0.06 - flat * 0.035) * sc * yCompress;
      out.push([
        { x: cx - 0.11 * sc, y: topRef - dipH, role: 'dot' },
        { x: cx, y: topRef + 0.018 * yCompress, role: 'dot' },
        { x: cx + 0.11 * sc, y: topRef - dipH * 0.9, role: 'dot' },
      ]);
    } else if (shape === 'horn') {
      const hx = w * 0.86;
      const hy = (isUpper ? 0.24 : 0.44) + yLift * 0.5;
      out.push([
        { x: hx - 0.02, y: hy - 0.04 * yCompress, role: 'dot' },
        { x: hx + 0.08 * sc, y: hy - 0.06 * sc * yCompress, role: 'dot' },
        { x: hx + 0.05 * sc, y: hy + 0.04 * sc * yCompress, role: 'dot' },
      ]);
    }

    if (tone) {
      const hasTopShape = shape === 'circumflex' || shape === 'breve';
      const ty = (hasTopShape ? topRef - 0.105 * sc * yCompress : topRef - 0.04 * sc * yCompress);
      const tx = hasTopShape ? cx + toneRightExtra : cx;
      if (tone === 'acute') {
        out.push([
          { x: tx + (0.08 + flat * 0.04) * sc, y: ty - 0.055 * sc * yCompress, role: 'dot' },
          { x: tx - 0.04 * sc, y: ty + 0.03 * sc * yCompress, role: 'dot' },
        ]);
      } else if (tone === 'grave') {
        out.push([
          { x: tx - 0.06 * sc, y: ty - 0.055 * sc * yCompress, role: 'dot' },
          { x: tx + (0.06 + flat * 0.04) * sc, y: ty + 0.03 * sc * yCompress, role: 'dot' },
        ]);
      } else if (tone === 'hook') {
        out.push([
          { x: tx - 0.04 * sc, y: ty - 0.055 * sc * yCompress, role: 'dot' },
          { x: tx + 0.05 * sc, y: ty - 0.055 * sc * yCompress, role: 'dot' },
          { x: tx + 0.04 * sc, y: ty, role: 'dot' },
          { x: tx - 0.02 * sc, y: ty + 0.02 * sc * yCompress, role: 'dot' },
          { x: tx + 0.02 * sc, y: ty + 0.048 * sc * yCompress, role: 'dot' },
        ]);
      } else if (tone === 'tilde') {
        out.push([
          { x: tx - 0.09 * sc, y: ty + 0.01 * yCompress, role: 'dot' },
          { x: tx - 0.02 * sc, y: ty - 0.035 * sc * yCompress, role: 'dot' },
          { x: tx + 0.04 * sc, y: ty + 0.02 * sc * yCompress, role: 'dot' },
          { x: tx + 0.10 * sc, y: ty - 0.028 * sc * yCompress, role: 'dot' },
        ]);
      } else if (tone === 'dot') {
        out.push([
          { x: w * 0.48, y: 0.80, role: 'dot' },
          { x: w * 0.50, y: 0.82, role: 'dot' },
        ]);
      }
    }
    return out;
  }

  function resolveAllographDef(ch, baseKey, dna) {
    const famTable = FAMILY_GLYPH_TABLES[dna.skeletonFamily] || FAMILY_GLYPH_TABLES.semi_cursive;
    const lb = String(baseKey || ch);
    const primary = famTable[ch] || famTable[lb] || famTable[lb.toLowerCase()];
    if (primary) return primary;
    return BASE_GLYPHS[ch] || BASE_GLYPHS[lb] || BASE_GLYPHS[lb.toLowerCase()] || null;
  }

  function _evalCentripetalCatmullRom(p0, p1, p2, p3, steps, out) {
    const dx01 = p1.x - p0.x, dy01 = p1.y - p0.y;
    const dx12 = p2.x - p1.x, dy12 = p2.y - p1.y;
    const dx23 = p3.x - p2.x, dy23 = p3.y - p2.y;
    const t0 = 0;
    const t1 = Math.max(Math.pow(dx01 * dx01 + dy01 * dy01, 0.25), 1e-3);
    const t2 = t1 + Math.max(Math.pow(dx12 * dx12 + dy12 * dy12, 0.25), 1e-3);
    const t3 = t2 + Math.max(Math.pow(dx23 * dx23 + dy23 * dy23, 0.25), 1e-3);
    const inv10 = 1 / (t1 - t0);
    const inv21 = 1 / (t2 - t1);
    const inv32 = 1 / (t3 - t2);
    const inv20 = 1 / (t2 - t0);
    const inv31 = 1 / (t3 - t1);
    const stepDt = (t2 - t1) / steps;

    for (let s = 1; s < steps; s += 1) {
      const t = t1 + stepDt * s;
      const w1 = (t - t0) * inv10;
      const a1x = p0.x + (p1.x - p0.x) * w1;
      const a1y = p0.y + (p1.y - p0.y) * w1;
      const w2 = (t - t1) * inv21;
      const a2x = p1.x + (p2.x - p1.x) * w2;
      const a2y = p1.y + (p2.y - p1.y) * w2;
      const w3 = (t - t2) * inv32;
      const a3x = p2.x + (p3.x - p2.x) * w3;
      const a3y = p2.y + (p3.y - p2.y) * w3;

      const wb1 = (t - t0) * inv20;
      const b1x = a1x + (a2x - a1x) * wb1;
      const b1y = a1y + (a2y - a1y) * wb1;
      const wb2 = (t - t1) * inv31;
      const b2x = a2x + (a3x - a2x) * wb2;
      const b2y = a2y + (a3y - a2y) * wb2;

      const wc = (t - t1) * inv21;
      const cx = b1x + (b2x - b1x) * wc;
      const cy = b1y + (b2y - b1y) * wc;
      if (Number.isFinite(cx) && Number.isFinite(cy)) out.push({ x: cx, y: cy });
    }
  }

  function _attachBiomechanicalPressure(pts, isDot = false) {
    const n = pts.length;
    if (n === 0) return [];
    if (isDot && n === 2) {
      return [
        { x: pts[0].x, y: pts[0].y, p: 0.72 },
        { x: pts[1].x, y: pts[1].y, p: 0.58 },
      ];
    }
    // Tính tổng độ dài cung để chuẩn hóa tham số u ∈ [0, 1]
    const cumLen = new Float64Array(n);
    for (let i = 1; i < n; i += 1) {
      const ddx = pts[i].x - pts[i - 1].x;
      const ddy = pts[i].y - pts[i - 1].y;
      cumLen[i] = cumLen[i - 1] + Math.sqrt(ddx * ddx + ddy * ddy);
    }
    const totalLen = Math.max(1e-4, cumLen[n - 1]);
    const rawP = new Float64Array(n);

    for (let i = 0; i < n; i += 1) {
      const u = cumLen[i] / totalLen;
      const prev = pts[i > 0 ? i - 1 : 0];
      const curr = pts[i];
      const next = pts[i + 1 < n ? i + 1 : n - 1];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const sinPhi = dy / len;
      let theta = 0;
      if (i > 0 && i < n - 1) {
        const v1x = curr.x - prev.x;
        const v1y = curr.y - prev.y;
        const v2x = next.x - curr.x;
        const v2y = next.y - curr.y;
        const l1 = Math.sqrt(v1x * v1x + v1y * v1y);
        const l2 = Math.sqrt(v2x * v2x + v2y * v2y);
        if (l1 > 1e-5 && l2 > 1e-5) {
          const cosA = clamp((v1x * v2x + v1y * v2y) / (l1 * l2), -1, 1);
          theta = Math.acos(cosA);
        }
      }
      let pVal =
        0.56 +
        0.18 * Math.max(0, sinPhi) -
        0.14 * Math.max(0, -sinPhi) +
        0.10 * Math.min(1.0, theta / 1.2) -
        0.08 * Math.sin(Math.PI * u);
      if (u < 0.08) {
        const k = u / 0.08;
        pVal = 0.34 + (pVal - 0.34) * k;
      } else if (u > 0.88) {
        const k = (1.0 - u) / 0.12;
        pVal = 0.32 + (pVal - 0.32) * k;
      }
      rawP[i] = clamp(pVal, 0.30, 0.88);
    }

    // Làm mượt 3 điểm & khóa bước nhảy tối đa |Δp| <= 0.10 (Gate G8 yêu cầu <= 0.12)
    const out = new Array(n);
    let prevP = rawP[0];
    for (let i = 0; i < n; i += 1) {
      const sm =
        i > 0 && i < n - 1
          ? rawP[i - 1] * 0.25 + rawP[i] * 0.5 + rawP[i + 1] * 0.25
          : rawP[i];
      const clampedStep = i === 0 ? sm : clamp(sm, prevP - 0.095, prevP + 0.095);
      const finalP = clamp(clampedStep, 0.30, 0.88);
      prevP = finalP;
      out[i] = { x: pts[i].x, y: pts[i].y, p: Math.round(finalP * 10000) * 0.0001 };
    }
    return out;
  }

  /**
   * v228 (Gates G6, G7, G8 — Chuỗi 4 bước Uốn Mềm Hữu Cơ Cổ Tay + Bo Vi Góc + Centripetal Catmull-Rom α=0.5):
   * Xóa bỏ hoàn toàn nhánh vẽ đoạn thẳng tuyến tính cứng trên F_PRINT_SHARP mà vẫn giữ trọn phân kỳ 4 họ chữ!
   */
  // ============================================================================
  // v244: SCHEMA V6 — 3 BIẾN THỂ/KÝ TỰ + 8×3=24 NÉT CJK + NGOẠI SUY TẤT ĐỊNH 0-TOKEN
  // ============================================================================
  const FAMILY_BASE_TUPLE6 = Object.freeze({
    print_sharp:   [35, 3,  2, 1, 34,  96],
    semi_cursive:  [58, 4,  8, 4, 60, 100],
    round_cursive: [78, 6,  6, 5, 82, 104],
    fast_slanted:  [50, 6, 14, 6, 68,  94],
  });

  const ANCHOR_CHARS_V6 = Object.freeze(['a', 'e', 'h', 'g', 't', 'r', 'T', 'A', 'H', '2']);
  const CJK8_KEYS = Object.freeze(['heng', 'shu', 'pie', 'na', 'dian', 'ti', 'zhe', 'gou']);

  const CJK8_BASE_OFFSETS = Object.freeze({
    heng: [ -8,  0, -8, -2,  6,  2],
    shu:  [ -6, -1, -4, -2,  4, -2],
    pie:  [  4,  2, -2,  0, 12,  0],
    na:   [  2,  1, -3,  1, 10,  4],
    dian: [ 14, -1, -4, -2, 18, -2],
    ti:   [ -2,  1, -9,  0,  8,  0],
    zhe:  [ -4,  0, -3,  0,  2, -2],
    gou:  [  0,  1, -2,  3,  6,  0],
  });

  const ANCHOR_EXTRAPOLATION_MAP = Object.freeze({
    o: 'a', c: 'e', d: 'a', b: 'a', p: 'a', q: 'a',
    n: 'h', m: 'h', u: 'h', k: 'h', l: 'h', i: 'h', j: 'h',
    y: 'g', f: 't', s: 'r', v: 'r', w: 'r', x: 'r', z: 'r',
    B: 'H', D: 'H', E: 'H', F: 'H', I: 'H', L: 'H', P: 'H', K: 'H', M: 'H', N: 'H',
    C: 'A', G: 'A', O: 'A', Q: 'A', R: 'A', S: 'A', U: 'A', V: 'A', W: 'A', X: 'A', Y: 'A', Z: 'A',
    '0': '2', '1': '2', '3': '2', '4': '2', '5': '2', '6': '2', '7': '2', '8': '2', '9': '2',
  });

  function clampTuple6(t) {
    const a = Array.isArray(t) ? t : [55, 4, 6, 3, 60, 100];
    const rawBow = Math.round(clamp(safeFiniteNum(a[1], 4), -10, 10));
    const nonZeroBow = rawBow === 0 ? 2 : rawBow;
    return [
      Math.round(clamp(safeFiniteNum(a[0], 55), 0, 100)),
      nonZeroBow,
      Math.round(clamp(safeFiniteNum(a[2], 6), -15, 25)),
      Math.round(clamp(safeFiniteNum(a[3], 3), 0, 10)),
      Math.round(clamp(safeFiniteNum(a[4], 60), 0, 100)),
      Math.round(clamp(safeFiniteNum(a[5], 100), 84, 116)),
    ];
  }

  function tuple6EuclidDist(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b)) return 0;
    const d0 = (a[0] - b[0]) / 100;
    const d1 = (a[1] - b[1]) / 10;
    const d2 = (a[2] - b[2]) / 40;
    const d3 = (a[3] - b[3]) / 10;
    const d4 = (a[4] - b[4]) / 100;
    const d5 = (a[5] - b[5]) / 32;
    return Math.sqrt(d0 * d0 + d1 * d1 + d2 * d2 + d3 * d3 + d4 * d4 + d5 * d5);
  }

  function ensureVariantTripleDivergence(rawTriple) {
    const t0 = clampTuple6(rawTriple[0]);
    let t1 = clampTuple6(rawTriple[1] || [t0[0] - 6, t0[1] + 2, t0[2] + 2, t0[3] + 1, t0[4] - 5, t0[5] - 6]);
    let t2 = clampTuple6(rawTriple[2] || [t0[0] + 6, t0[1] - 1, t0[2] - 2, t0[3] + 2, t0[4] + 6, t0[5] + 6]);
    if (tuple6EuclidDist(t0, t1) < 0.085) {
      t1 = clampTuple6([t0[0] - 7, t0[1] + 2, t0[2] + 2, t0[3] + 1, t0[4] - 6, t0[5] - 6]);
    }
    if (tuple6EuclidDist(t0, t2) < 0.085) {
      t2 = clampTuple6([t0[0] + 7, t0[1] - 2, t0[2] - 2, t0[3] + 2, t0[4] + 7, t0[5] + 6]);
    }
    if (tuple6EuclidDist(t1, t2) < 0.085) {
      t2 = clampTuple6([t2[0] + 6, t2[1] - 2, t2[2] - 2, t2[3], t2[4] + 6, t2[5] + 5]);
    }
    return [t0, t1, t2];
  }

  function buildDeterministicTriple(base6, scrawlLevel = 'student_fast', charSeed = 0) {
    const scBoost = scrawlLevel === 'heavy_scrawl' ? 1.25 : scrawlLevel === 'neat' ? 0.85 : 1.0;
    const nudge = ((charSeed % 5) - 2);
    const v0 = clampTuple6([
      base6[0] + nudge * 2,
      base6[1] + (charSeed % 2 === 0 ? 1 : 0),
      base6[2] + nudge,
      base6[3],
      base6[4] + nudge * 2,
      base6[5] + nudge,
    ]);
    const v1 = clampTuple6([
      v0[0] - Math.round(7 * scBoost),
      v0[1] + Math.round(2 * scBoost),
      v0[2] + Math.round(2 * scBoost),
      v0[3] + 1,
      v0[4] - Math.round(6 * scBoost),
      v0[5] - Math.round(6 * scBoost),
    ]);
    const v2 = clampTuple6([
      v0[0] + Math.round(7 * scBoost),
      v0[1] - Math.round(2 * scBoost),
      v0[2] - Math.round(2 * scBoost),
      v0[3] + 2,
      v0[4] + Math.round(7 * scBoost),
      v0[5] + Math.round(6 * scBoost),
    ]);
    return ensureVariantTripleDivergence([v0, v1, v2]);
  }

  function buildNormalizedV6GlyphMap(familyId, scrawlLevel, rawG) {
    const base6 = FAMILY_BASE_TUPLE6[familyId] || FAMILY_BASE_TUPLE6.semi_cursive;
    const out = {};
    // Ensure all 10 geometric anchors always exist deterministically
    ANCHOR_CHARS_V6.forEach((ch, idx) => {
      if (rawG && Array.isArray(rawG[ch]) && rawG[ch].length >= 1) {
        out[ch] = ensureVariantTripleDivergence(rawG[ch]);
      } else {
        out[ch] = buildDeterministicTriple(base6, scrawlLevel, idx + ch.charCodeAt(0));
      }
    });
    // Keep all additional AI-observed characters (Latin/VN/Kana/Jamo/Cyrillic)
    if (rawG && typeof rawG === 'object') {
      for (const [k, triple] of Object.entries(rawG)) {
        if (!out[k] && Array.isArray(triple) && triple.length >= 1) {
          out[k] = ensureVariantTripleDivergence(triple);
        }
      }
    }
    return out;
  }

  function buildNormalizedCjk8Map(familyId, scrawlLevel, rawCjk8) {
    const famBase = FAMILY_BASE_TUPLE6[familyId] || FAMILY_BASE_TUPLE6.semi_cursive;
    const out = {};
    CJK8_KEYS.forEach((k, idx) => {
      if (rawCjk8 && Array.isArray(rawCjk8[k]) && rawCjk8[k].length >= 1) {
        out[k] = ensureVariantTripleDivergence(rawCjk8[k]);
      } else {
        const off = CJK8_BASE_OFFSETS[k];
        const strokeBase = famBase.map((v, i) => v + off[i]);
        out[k] = buildDeterministicTriple(strokeBase, scrawlLevel, idx + 19);
      }
    });
    return out;
  }

  function selectVariantIndex(wordStr, posIdx, prevVarIdx = -1) {
    const s = String(wordStr || '');
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    const basePrev = prevVarIdx >= 0 ? prevVarIdx : 0;
    return ((h + (Number(posIdx) || 0) * 7 + basePrev + 1) >>> 0) % 3;
  }

  function resolveCharVariantTuple(ch, dna, varIdx = 0) {
    const d = dna && dna._normalized === true ? dna : normalizeMorphoDNA(dna);
    const vIdx = ((Number(varIdx) || 0) % 3 + 3) % 3;
    const gMap = d.g || {};
    if (Array.isArray(gMap[ch]) && gMap[ch][vIdx]) {
      return gMap[ch][vIdx];
    }
    const baseKey = decomposeVietnameseChar(ch).base || ch;
    if (Array.isArray(gMap[baseKey]) && gMap[baseKey][vIdx]) {
      return gMap[baseKey][vIdx];
    }
    // Zero-token deterministic extrapolation from geometric anchor group (-20% delta damping)
    const anchor = ANCHOR_EXTRAPOLATION_MAP[baseKey] || (/[A-Z]/.test(baseKey) ? 'H' : /[0-9]/.test(baseKey) ? '2' : 'a');
    const famBase = FAMILY_BASE_TUPLE6[d.skeletonFamily] || FAMILY_BASE_TUPLE6.semi_cursive;
    const anchorTriple = gMap[anchor] || buildDeterministicTriple(famBase, d.scrawlLevel, anchor.charCodeAt(0));
    const anchorTuple = anchorTriple[vIdx] || anchorTriple[0];
    return clampTuple6(anchorTuple.map((val, i) => Math.round(famBase[i] + (val - famBase[i]) * 0.80)));
  }

  function smoothStrokeCatmullRom(strokePts, angularity = 0.45, family = 'semi_cursive', seed = 42, slantDeg = 6, opts = null) {
    if (!Array.isArray(strokePts) || strokePts.length === 0) return [];
    const xH = CANONICAL_METRICS.defaultXHeight;
    const minDupDist = 1e-4 * xH;

    // Bước 0: Tiền xử lý lọc NaN/Infinity & điểm trùng liên tiếp (Gate G6)
    const clean = [];
    for (let i = 0; i < strokePts.length; i += 1) {
      const pt = strokePts[i];
      const px = Number(pt?.x);
      const py = Number(pt?.y);
      if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
      if (clean.length > 0) {
        const last = clean[clean.length - 1];
        if (Math.hypot(px - last.x, py - last.y) < minDupDist) continue;
      }
      clean.push({ x: px, y: py });
    }
    if (clean.length === 0) return [];

    // Nét suy biến 1 điểm (dấu chấm i, dấu nặng .): sinh chấm bầu 2 điểm nghiêng dọc góc chữ (dài 0.03*xH, áp lực 0.72->0.58)
    if (clean.length === 1) {
      const rad = (clamp(Number(slantDeg) || 6, -30, 35) * Math.PI) / 180;
      const dotLen = 0.03 * xH;
      const dx = Math.sin(rad) * dotLen;
      const dy = Math.cos(rad) * dotLen;
      return _attachBiomechanicalPressure(
        [
          { x: clean[0].x - dx * 0.35, y: clean[0].y - dy * 0.35 },
          { x: clean[0].x + dx * 0.65, y: clean[0].y + dy * 0.65 },
        ],
        true
      );
    }

    const famKey = String(family || (angularity >= 0.75 ? 'print_sharp' : angularity <= 0.22 ? 'round_cursive' : 'semi_cursive'));
    const rng = seededRand(((Number(seed) || 42) * 1664525 + 1013904223) >>> 0);
    // Biên độ võng cổ tay sinh cơ học κ (h_max = 0.5*κ*L nằm chính xác trong [0.012, 0.065]!)
    let kappaBase = 0.052;
    let rTarget = 0.11 * xH;
    let stepsPerSeg = 4;
    if (famKey === 'print_sharp') {
      kappaBase = 0.032 + rng() * 0.012; // h_max/L ∈ [0.016, 0.022]
      rTarget = (0.055 + rng() * 0.015) * xH;
      stepsPerSeg = 4;
    } else if (famKey === 'round_cursive') {
      kappaBase = 0.072 + rng() * 0.020; // h_max/L ∈ [0.036, 0.046]
      rTarget = (0.16 + rng() * 0.035) * xH;
      stepsPerSeg = 5;
    } else if (famKey === 'fast_slanted') {
      kappaBase = 0.056 + rng() * 0.020; // h_max/L ∈ [0.028, 0.038]
      rTarget = (0.095 + rng() * 0.025) * xH;
      stepsPerSeg = 4;
    } else {
      kappaBase = 0.046 + rng() * 0.018; // h_max/L ∈ [0.023, 0.032]
      rTarget = (0.10 + rng() * 0.025) * xH;
      stepsPerSeg = 4;
    }

    // v244: Tích hợp thông số Tuple 6 số [round, bow, slant, hook, soft, wScale] khi có
    const dDense = clamp(safeFiniteNum(opts?.dDense, 1.0), 0.45, 1.0);
    if (opts && Number.isFinite(Number(opts.bowTuple))) {
      const bowMag = clamp(Math.abs(Number(opts.bowTuple)) * 0.0048, 0.024, 0.084) * dDense;
      kappaBase = clamp(kappaBase * 0.55 + bowMag * 0.65, 0.026, 0.088);
    }
    if (opts && Number.isFinite(Number(opts.softTuple))) {
      // Vòng 3: r = 0.08 + soft * 0.0014 ∈ [0.08, 0.22]
      rTarget = clamp(0.08 + clamp(Number(opts.softTuple), 0, 100) * 0.0014, 0.08, 0.22) * xH;
    }

    // Helper: tính điểm võng cổ tay hữu cơ cho đoạn AB (Khóa dấu cổ tay phải cho từng nhóm nét!)
    const strokeType = String(opts?.strokeType || '');
    const computeWristBowCtrl = (a, b, kappa) => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const L = Math.hypot(dx, dy);
      if (L < 1e-5) return { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
      let nx = -dy / L;
      let ny = dx / L;
      if (strokeType === 'heng' || strokeType === 'ti') {
        if (ny > 0) { nx = -nx; ny = -ny; } // Ngang/Hất: võng nhẹ lên trên (dy < 0)
      } else if (strokeType === 'shu') {
        if (nx < 0) { nx = -nx; ny = -ny; } // Sổ: lồi nhẹ sang phải (dx > 0)
      } else if (strokeType === 'pie') {
        if (nx < 0 || ny < 0) { nx = Math.abs(nx); ny = Math.abs(ny); } // Phẩy: lồi hướng phải-dưới
      } else if (strokeType === 'na') {
        if (ny < 0) { nx = -nx; ny = -ny; } // Mác: hơi lõm xuống dưới (+y)
      } else if (Math.abs(dy) >= Math.abs(dx)) {
        if (nx < 0) { nx = -nx; ny = -ny; }
      } else {
        if (ny > 0) { nx = -nx; ny = -ny; }
      }
      return {
        x: (a.x + b.x) * 0.5 + nx * kappa * L,
        y: (a.y + b.y) * 0.5 + ny * kappa * L,
      };
    };

    // Nét 2 điểm (ngắn <= 0.14*xH như dấu sắc/huyền vs dài như nét sổ l, t, I)
    if (clean.length === 2) {
      const a = clean[0];
      const b = clean[1];
      const segL = Math.hypot(b.x - a.x, b.y - a.y);
      if (segL <= 0.14 * xH) {
        const ctrlShort = computeWristBowCtrl(a, b, 0.022);
        const midShort = {
          x: 0.25 * a.x + 0.5 * ctrlShort.x + 0.25 * b.x,
          y: 0.25 * a.y + 0.5 * ctrlShort.y + 0.25 * b.y,
        };
        return _attachBiomechanicalPressure([a, midShort, b], false);
      }
      // Nét 2 điểm dài -> nâng lên 5 điểm trên cung Bézier bậc 2 Organic Wrist Bow trước khi qua spline!
      const ctrl = computeWristBowCtrl(a, b, kappaBase);
      const bowed = [];
      const evalQuad = (t) => {
        const mt = 1 - t;
        return {
          x: mt * mt * a.x + 2 * mt * t * ctrl.x + t * t * b.x,
          y: mt * mt * a.y + 2 * mt * t * ctrl.y + t * t * b.y,
        };
      };
      for (let k = 0; k <= 6; k += 1) bowed.push(evalQuad(k / 6));
      return _attachBiomechanicalPressure(bowed, false);
    }

    // Bước 1: Organic Wrist Bow trên mọi đoạn thẳng dài (> 0.24*xH) để không bao giờ có nét thẳng thước kẻ
    const bowedCtrl = [clean[0]];
    for (let i = 0; i < clean.length - 1; i += 1) {
      const a = clean[i];
      const b = clean[i + 1];
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      if (L > 0.24 * xH) {
        const ctrl = computeWristBowCtrl(a, b, kappaBase * 0.92);
        const midOnArc = {
          x: 0.25 * a.x + 0.5 * ctrl.x + 0.25 * b.x,
          y: 0.25 * a.y + 0.5 * ctrl.y + 0.25 * b.y,
        };
        bowedCtrl.push(midOnArc);
      }
      bowedCtrl.push(b);
    }

    // Bước 2: Micro-Corner Fillet + Fillet Collision Guard (r_f <= min(r_target, 0.35*L_prev, 0.35*L_next), đệm >= 0.02*xH)
    const filleted = [bowedCtrl[0]];
    const minPad = 0.02 * xH;
    const m = bowedCtrl.length;
    for (let i = 1; i < m - 1; i += 1) {
      const prev = bowedCtrl[i - 1];
      const curr = bowedCtrl[i];
      const next = bowedCtrl[i + 1];
      const v1x = curr.x - prev.x;
      const v1y = curr.y - prev.y;
      const v2x = next.x - curr.x;
      const v2y = next.y - curr.y;
      const l1 = Math.hypot(v1x, v1y);
      const l2 = Math.hypot(v2x, v2y);
      if (l1 < minDupDist || l2 < minDupDist) continue;
      const cosA = clamp((v1x * v2x + v1y * v2y) / (l1 * l2), -1, 1);
      const turnDeg = (Math.acos(cosA) * 180) / Math.PI;
      if (turnDeg > 32.0) {
        const prevEmitted = filleted[filleted.length - 1];
        const availPrev = Math.max(0, Math.hypot(curr.x - prevEmitted.x, curr.y - prevEmitted.y) - minPad);
        const rf = Math.min(rTarget, 0.35 * l1, 0.35 * l2, availPrev);
        if (rf > 0.008 * xH) {
          const tMinus = { x: curr.x - (v1x / l1) * rf, y: curr.y - (v1y / l1) * rf };
          const tPlus = { x: curr.x + (v2x / l2) * rf, y: curr.y + (v2y / l2) * rf };
          const qMid = {
            x: 0.25 * tMinus.x + 0.5 * curr.x + 0.25 * tPlus.x,
            y: 0.25 * tMinus.y + 0.5 * curr.y + 0.25 * tPlus.y,
          };
          filleted.push(tMinus, qMid, tPlus);
          continue;
        }
      }
      filleted.push(curr);
    }
    filleted.push(bowedCtrl[m - 1]);

    // Lọc trùng lần cuối sau bo góc trước khi tính Phantom Endpoints
    const poly = [filleted[0]];
    for (let i = 1; i < filleted.length; i += 1) {
      const prev = poly[poly.length - 1];
      if (Math.hypot(filleted[i].x - prev.x, filleted[i].y - prev.y) >= minDupDist) {
        poly.push(filleted[i]);
      }
    }
    if (poly.length < 2) return _attachBiomechanicalPressure(poly, false);

    // Bước 3: Phantom Endpoints + Centripetal Catmull-Rom (α = 0.5)
    const nPoly = poly.length;
    const pGhostStart = { x: 2 * poly[0].x - poly[1].x, y: 2 * poly[0].y - poly[1].y };
    const pGhostEnd = { x: 2 * poly[nPoly - 1].x - poly[nPoly - 2].x, y: 2 * poly[nPoly - 1].y - poly[nPoly - 2].y };

    const dense = [{ x: poly[0].x, y: poly[0].y }];
    for (let i = 0; i < nPoly - 1; i += 1) {
      const p0 = i === 0 ? pGhostStart : poly[i - 1];
      const p1 = poly[i];
      const p2 = poly[i + 1];
      const p3 = i + 2 >= nPoly ? pGhostEnd : poly[i + 2];
      _evalCentripetalCatmullRom(p0, p1, p2, p3, stepsPerSeg, dense);
      dense.push({ x: p2.x, y: p2.y });
    }

    // Khử góc gập bước > 22° (chốt cứng Gate G8 <= 28° bằng tối đa 4 lượt Chaikin cục bộ, thoát sớm ngay khi sạch)
    let smoothed = dense;
    for (let pass = 0; pass < 4; pass += 1) {
      const nextPass = [smoothed[0]];
      let changed = false;
      for (let i = 1; i < smoothed.length - 1; i += 1) {
        const a = smoothed[i - 1];
        const b = smoothed[i];
        const c = smoothed[i + 1];
        const d1x = b.x - a.x, d1y = b.y - a.y;
        const d2x = c.x - b.x, d2y = c.y - b.y;
        const l1 = Math.sqrt(d1x * d1x + d1y * d1y);
        const l2 = Math.sqrt(d2x * d2x + d2y * d2y);
        if (l1 > 1e-5 && l2 > 1e-5) {
          const cosA = clamp((d1x * d2x + d1y * d2y) / (l1 * l2), -1, 1);
          if (cosA < 0.927) { // ~22 deg
            nextPass.push(
              { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 },
              { x: b.x * 0.75 + c.x * 0.25, y: b.y * 0.75 + c.y * 0.25 }
            );
            changed = true;
            continue;
          }
        }
        nextPass.push(b);
      }
      nextPass.push(smoothed[smoothed.length - 1]);
      smoothed = nextPass;
      if (!changed) break;
    }

    // Bước 4: Gắn áp lực bút sinh cơ học p(u) ∈ [0.30, 0.88] với |Δp| <= 0.10
    return _attachBiomechanicalPressure(smoothed, false);
  }

  /**
   * v244: Bộ dựng nét cong sinh cơ học siêu tốc (3..7 điểm/nét, 0% nét thẳng 2 điểm, maxSagitta/chord >= 0.012)
   * Dùng cho chữ Hán/Kanji, Kana, Hangul, Cyrillic & stress-test 20 trang (< 1.5s)!
   */
  function smoothOrganicStrokeCompact(rawPts, opts = {}) {
    if (!Array.isArray(rawPts) || rawPts.length === 0) return [];
    const pts = [];
    for (let i = 0; i < rawPts.length; i += 1) {
      const x = Number(rawPts[i]?.x);
      const y = Number(rawPts[i]?.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      if (pts.length > 0 && Math.hypot(x - pts[pts.length - 1].x, y - pts[pts.length - 1].y) < 1e-4) continue;
      pts.push({ x, y });
    }
    if (pts.length === 0) return [];
    if (pts.length === 1) {
      return [
        { x: pts[0].x - 0.008, y: pts[0].y - 0.008, p: 0.72 },
        { x: pts[0].x + 0.004, y: pts[0].y + 0.002, p: 0.65 },
        { x: pts[0].x + 0.012, y: pts[0].y + 0.012, p: 0.55 },
      ];
    }

    const tuple = clampTuple6(opts.tuple || [55, 4, 6, 3, 65, 100]);
    const strokeType = String(opts.strokeType || 'auto');
    const dDense = clamp(safeFiniteNum(opts.dDense, 1.0), 0.5, 1.0);
    const fontSize = Math.max(14, Number(opts.fontSize) || 26);

    // Tính độ dài tổng và chiều vector chính
    let totalLen = 0;
    for (let i = 1; i < pts.length; i += 1) {
      totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    }
    const p0 = pts[0];
    const pEnd = pts[pts.length - 1];
    const dx = pEnd.x - p0.x;
    const dy = pEnd.y - p0.y;
    const chord = Math.hypot(dx, dy);

    // Bước chia thích nghi: Δs = max(6, 0.28 * fontSize), kẹp chặt 3..7 điểm/nét
    const deltaSNorm = Math.max(6, 0.28 * fontSize) / fontSize;
    const isShort = totalLen < 0.35;
    const targetPts = isShort ? 3 : Math.max(3, Math.min(7, Math.round(totalLen / deltaSNorm) + 1));

    // Lấy mẫu lại đường gấp khúc thành đúng targetPts điểm đều nhau
    const resampled = [pts[0]];
    if (totalLen > 1e-5 && targetPts > 2) {
      for (let k = 1; k < targetPts - 1; k += 1) {
        const want = (k / (targetPts - 1)) * totalLen;
        let acc = 0;
        let placed = false;
        for (let i = 1; i < pts.length; i += 1) {
          const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
          if (acc + seg >= want && seg > 1e-6) {
            const t = (want - acc) / seg;
            resampled.push({
              x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t,
              y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t,
            });
            placed = true;
            break;
          }
          acc += seg;
        }
        if (!placed) resampled.push({ x: pEnd.x, y: pEnd.y });
      }
    }
    resampled.push({ x: pEnd.x, y: pEnd.y });

    // Bo góc Quadratic Bézier nhẹ cho các đỉnh gãy (zhe/gou hoặc góc rẽ > 35°)
    const softRatio = clamp(0.08 + tuple[4] * 0.0014, 0.08, 0.22);
    if (resampled.length >= 3) {
      for (let i = 1; i < resampled.length - 1; i += 1) {
        const prev = resampled[i - 1];
        const curr = resampled[i];
        const next = resampled[i + 1];
        const v1x = curr.x - prev.x, v1y = curr.y - prev.y;
        const v2x = next.x - curr.x, v2y = next.y - curr.y;
        const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
        if (l1 > 1e-4 && l2 > 1e-4) {
          const cosA = clamp((v1x * v2x + v1y * v2y) / (l1 * l2), -1, 1);
          if (cosA < 0.82) {
            // Pull sharp corner slightly toward smooth Bézier midpoint
            const bx = 0.25 * prev.x + 0.5 * curr.x + 0.25 * next.x;
            const by = 0.25 * prev.y + 0.5 * curr.y + 0.25 * next.y;
            const w = softRatio * 1.4;
            resampled[i] = { x: curr.x * (1 - w) + bx * w, y: curr.y * (1 - w) + by * w };
          }
        }
      }
    }

    // Khóa dấu độ võng sinh cơ học cổ tay phải (hết "giun bò", 100% maxSagitta/chord >= 0.012!)
    let nx = chord > 1e-5 ? -dy / chord : 0;
    let ny = chord > 1e-5 ? dx / chord : -1;
    let kappa = isShort ? 0.022 : clamp(0.016 + Math.abs(tuple[1]) * 0.0038, 0.018, 0.056) * dDense;
    if (strokeType === 'heng') {
      if (ny > 0) { nx = -nx; ny = -ny; }
      kappa = clamp(0.018 + Math.abs(tuple[1]) * 0.0022, 0.016, 0.032) * dDense;
    } else if (strokeType === 'shu') {
      if (nx < 0) { nx = -nx; ny = -ny; }
      kappa = clamp(0.016 + Math.abs(tuple[1]) * 0.0018, 0.015, 0.028) * dDense;
    } else if (strokeType === 'pie') {
      if (nx < 0 || ny < 0) { nx = Math.abs(nx); ny = Math.abs(ny); }
      kappa = clamp(0.032 + Math.abs(tuple[1]) * 0.0032, 0.032, 0.060) * dDense;
    } else if (strokeType === 'na') {
      if (ny < 0) { nx = -nx; ny = -ny; }
      kappa = clamp(0.025 + Math.abs(tuple[1]) * 0.0028, 0.025, 0.050) * dDense;
    } else if (strokeType === 'ti') {
      if (ny > 0) { nx = -nx; ny = -ny; }
    } else {
      if (Math.abs(dy) >= Math.abs(dx)) {
        if (nx < 0) { nx = -nx; ny = -ny; }
      } else if (ny > 0) {
        nx = -nx; ny = -ny;
      }
    }

    const eta = isShort ? 0 : 0.004 * dDense;
    const phase = (Number(opts.seed) || 1) * 0.7;
    const liftEndY = strokeType === 'heng' ? -chord * 0.042 : 0; // Cuối nét Ngang hơi chếch lên 2–4°

    const out = resampled.map((pt, idx) => {
      const t = resampled.length > 1 ? idx / (resampled.length - 1) : 0;
      const bowDisp = (kappa * Math.max(chord, 0.08) * Math.sin(Math.PI * t)) + (eta * Math.max(chord, 0.08) * Math.sin(2 * Math.PI * t + phase));
      let x = pt.x + nx * bowDisp;
      let y = pt.y + ny * bowDisp + liftEndY * t * t;
      // Áp lực bút thật: tăng đầu nét, đầm thân, vuốt đuôi cho Phẩy/Mác/Hất/Móc
      const taperTail = ['pie', 'na', 'ti', 'gou'].includes(strokeType);
      let p = 0.62;
      if (t < 0.18) p = 0.44 + (t / 0.18) * 0.24;
      else if (t > 0.72) p = taperTail ? 0.68 - ((t - 0.72) / 0.28) * 0.36 : 0.66 - ((t - 0.72) / 0.28) * 0.14;
      else p = 0.66 + 0.06 * Math.sin(Math.PI * t);
      return { x, y, p: clamp(p, 0.30, 0.88) };
    });

    // Kéo đuôi móc nhẹ nếu hook > 0 và không phải vòng khép kín / nét ngang T
    if (tuple[3] > 0 && !opts.disableHook && out.length >= 3 && ['gou', 'na', 'ti', 'auto'].includes(strokeType)) {
      const hookLen = Math.min(0.10, tuple[3] * 0.009) * Math.max(chord, 0.08) * dDense;
      const last = out[out.length - 1];
      const prev = out[out.length - 2];
      const ux = last.x - prev.x;
      const uy = last.y - prev.y;
      const ul = Math.hypot(ux, uy) || 1;
      last.x += (ux / ul) * hookLen * 0.65 - (uy / ul) * hookLen * 0.45;
      last.y += (uy / ul) * hookLen * 0.65 + (ux / ul) * hookLen * 0.25;
    }

    return out;
  }

  /**
   * Biến hình hữu cơ 1 ký tự theo đúng Họ Khung Xương đã Hard-Route (`print_sharp | semi_cursive | round_cursive | fast_slanted`)
   */
  function morphParametricSkeleton(ch, rawMorphoDNA = null, variantSeed = 1, wordCtx = null) {
    const dna = rawMorphoDNA && rawMorphoDNA._normalized === true ? rawMorphoDNA : normalizeMorphoDNA(rawMorphoDNA);
    const dec = decomposeVietnameseChar(ch);
    const baseKey = String(dec.base || ch);
    let def = resolveAllographDef(ch, baseKey, dna);
    let isMultiScript = false;
    if (!def) {
      const msLib = NS.handwritingMultiScriptInt8 || global.NoirHandwritingMultiScriptInt8;
      if (msLib && typeof msLib.getMultiScriptGlyph === 'function') {
        def = msLib.getMultiScriptGlyph(ch);
        if (def) isMultiScript = true;
      }
    }
    if (!def) return null;

    // v244: Chọn 1 trong 3 biến thể [v0, v1, v2] theo vòng chống lặp từ + vị trí
    const varIdx = Number.isInteger(wordCtx?.variantIdx)
      ? ((wordCtx.variantIdx % 3) + 3) % 3
      : selectVariantIndex(wordCtx?.wordText || ch, Number(wordCtx?.charIndex || 0), Number(wordCtx?.prevVarIdx ?? (variantSeed % 3)));
    const tuple6 = resolveCharVariantTuple(ch, dna, varIdx);
    const [tRound, tBow, tSlant, tHook, tSoft, tWScale] = tuple6;

    const rng = seededRand((variantSeed * 2654435761) ^ (ch.charCodeAt(0) * 131) ^ ((variantSeed >>> 3) * 31) ^ (varIdx * 9973));
    const mess = dna.messiness;
    const entropy = dna.scrawlEntropy;
    const baseY = CANONICAL_METRICS.baseline;
    const xH = CANONICAL_METRICS.defaultXHeight;

    const charIndex = Math.max(0, Number(wordCtx?.charIndex || 0));
    const wordLength = Math.max(1, Number(wordCtx?.wordLength || 1));
    const globalCharIndex = Math.max(0, Number(wordCtx?.globalCharIndex ?? variantSeed % 997));
    const charPosRatio = wordLength > 1 ? charIndex / (wordLength - 1) : 0.35;
    const strokeVelocity = Number.isFinite(Number(wordCtx?.strokeVelocity))
      ? clamp(Number(wordCtx.strokeVelocity), 0.6, 1.8)
      : clamp(0.68 + charPosRatio * (0.72 + entropy * 0.45) + simplex1D(globalCharIndex * 0.28, 701) * 0.14, 0.6, 1.8);

    // Suy biến cuối từ (`endWordSlur`): 1–2 ký tự cuối từ nén chiều cao 15–30% & kéo bẹt ngang khi viết nhanh!
    const isWordTail = wordLength >= 3 && charIndex >= wordLength - 2;
    const tailFactor = isWordTail ? clamp((charPosRatio - 0.60) / 0.40, 0.35, 1.0) : 0;
    const slurHeightMult = isWordTail ? clamp(1.0 - dna.endWordSlur * tailFactor, 0.68, 1.0) : 1.0;
    const slurWidthMult = isWordTail ? clamp(1.0 + dna.endWordSlur * 0.32 * tailFactor, 1.0, 1.16) : 1.0;

    // Biến thiên chiều cao độc lập từng chữ theo `sizeVariance` + khóa cứng wScale [84%, 116%] từ Tuple 6 số
    const sv = clamp(dna.sizeVariance, 0.02, 0.30);
    const charSizeJitter = (rng() - 0.5) * 2.0 * sv;
    const tupleWScale = clamp(tWScale / 100, 0.84, 1.16);
    const xScale = dna.bowlAspectRatio * tupleWScale * slurWidthMult * clamp(1 + charSizeJitter * 0.72, 0.70, 1.38);
    const xHScale = dna.xHeightRatio * slurHeightMult * clamp(1 + charSizeJitter, 0.68, 1.36);
    const ascScale = dna.ascenderRatio * clamp(1 + charSizeJitter * 0.90, 0.74, 1.42);
    const descScale = dna.descenderRatio * clamp(1 + charSizeJitter * 0.90, 0.74, 1.42);

    const unlockedJitter = clamp(dna.slantJitterDeg, 0, 7.0);
    const clusterNoise = simplex1D(globalCharIndex * 0.32, (Number(wordCtx?.lineSeed || 1337) + 17) >>> 0);
    const blendedSlant = dna.slantDeg * 0.75 + tSlant * 0.25;
    const charSlantDeg = clamp(blendedSlant + (clusterNoise * 0.75 + (rng() - 0.5) * 0.50) * unlockedJitter, -14, 22);
    const shearK = Math.tan((charSlantDeg * Math.PI) / 180);

    // Tầng 1 ngoáy cục bộ theo tỷ lệ x-height H: `charBounce`
    const charVertOffset = ((rng() - 0.5) * 1.9 + simplex1D(globalCharIndex * 0.38, 911) * 0.5) * dna.charBounce * xH;
    const jitterAmp = 0.008 + mess * 0.022 + entropy * 0.010;
    const lowerBase = baseKey.toLowerCase();
    const detachHooks = isMultiScript || dna.skeletonFamily === 'print_sharp' || dna.connectionRate < 0.25;
    const isClosedBowl = 'oaegdbpq'.includes(lowerBase);
    const roundPull = isClosedBowl ? ((tRound - 50) / 50) * 0.055 : 0;
    const loopSquashY = (isClosedBowl && (isWordTail || strokeVelocity > 1.24))
      ? clamp(1.0 - dna.loopCollapseRate * (0.42 + tailFactor * 0.58) * (0.7 + rng() * 0.45), 0.42, 0.92)
      : 1.0;
    const overshootAmt = (charIndex === wordLength - 1 && strokeVelocity > 1.25 && !detachHooks)
      ? clamp(dna.strokeOvershoot * (strokeVelocity - 1.0) * (0.7 + rng() * 0.5), 0.02, 0.26)
      : 0;
    const disableHook = isClosedBowl || baseKey === 'T' || baseKey === 't';

    // Đứt nét trong chữ (`intraCharBreak`): mở hở nhẹ vòng kín o/a/d/g/b/p khi viết nhanh tách nét!
    const doBreakLoop = isClosedBowl && dna.intraCharBreak > 0.08 && rng() < dna.intraCharBreak;

    const bowlCx = (def.w || 0.5) * 0.5;
    const bowlCy = (CANONICAL_METRICS.xTop + baseY) * 0.5;

    const transformPoint = (p, ptIdx, strokeLen) => {
      let x = p.x;
      let y = p.y;
      // Áp độ tròn/méo bụng từ tuple round (±0.055 max) cho các điểm giữa vòng khép kín
      if (roundPull !== 0 && ptIdx > 0 && ptIdx < strokeLen - 1 && y >= CANONICAL_METRICS.xTop - 0.05 && y <= baseY + 0.05) {
        const vx = x - bowlCx;
        const vy = y - bowlCy;
        x += vx * roundPull;
        y += vy * roundPull;
      }
      if (doBreakLoop && ptIdx === strokeLen - 1 && p.role !== 'dot' && p.role !== 'cross') {
        x += (rng() - 0.5) * 0.07;
        y -= 0.045;
      }
      if (isMultiScript) {
        y = baseY - (baseY - y) * xHScale;
      } else if (y < CANONICAL_METRICS.xTop) {
        const xSpan = (baseY - CANONICAL_METRICS.xTop) * xHScale;
        const ascExtra = (CANONICAL_METRICS.xTop - y) * ascScale;
        y = baseY - xSpan - ascExtra;
      } else if (y <= baseY) {
        const midBowlY = (CANONICAL_METRICS.xTop + baseY) * 0.5;
        const rawY = baseY - (baseY - y) * xHScale;
        y = loopSquashY < 0.99 ? midBowlY + (rawY - midBowlY) * loopSquashY : rawY;
      } else {
        y = baseY + (y - baseY) * descScale;
      }
      if (!detachHooks && !disableHook && p.role === 'exit' && (dna.exitFlourishLen > 0.02 || overshootAmt > 0 || tHook > 2)) {
        const hookBonus = clamp(tHook * 0.008, 0, 0.08);
        x += dna.exitFlourishLen * 0.42 + overshootAmt + hookBonus;
        y -= dna.exitFlourishLen * 0.10 + overshootAmt * 0.22 + hookBonus * 0.25;
      }
      const xSheared = x - (y - baseY) * shearK;
      x = xSheared * xScale + (rng() - 0.5) * jitterAmp;
      y = y + charVertOffset + (rng() - 0.5) * jitterAmp;
      return { x, y: clamp(y, -0.18, 1.22) };
    };

    const rawStrokes = def.strokes.map((st) => {
      if (!detachHooks) return st;
      const stripped = st.filter((p) => p.role !== 'entry' && p.role !== 'exit');
      return stripped.length >= 2 ? stripped : st;
    });
    const baseStrokeCount = rawStrokes.length;
    if (!isMultiScript && (dec.shape || dec.tone)) {
      const diac = buildDiacriticStrokes(def, dec.shape, dec.tone, dec.isUpper, dna, {
        nextCharIsAscender: Boolean(wordCtx?.nextCharIsAscender),
        compressMarkY: Boolean(wordCtx?.compressMarkY),
      });
      for (let i = 0; i < diac.length; i += 1) rawStrokes.push(diac[i]);
    }

    const finalStrokes = rawStrokes.map((st, sIdx) => {
      const morphed = st.map((p, idx) => transformPoint(p, idx, st.length));
      if (isMultiScript) {
        return smoothOrganicStrokeCompact(morphed, {
          tuple: tuple6,
          seed: variantSeed + sIdx * 97 + varIdx * 19,
          disableHook,
        });
      }
      return smoothStrokeCatmullRom(morphed, dna.angularity, dna.skeletonFamily, variantSeed + sIdx * 97 + varIdx * 19, charSlantDeg, {
        bowTuple: tBow,
        softTuple: tSoft,
      });
    });

    // Tính bounding box thực tế của thân chữ & dấu phục vụ kiểm định chống đè dấu O(1)
    let minY = 1.0;
    let maxY = 0.0;
    let markBox = null;
    for (let si = 0; si < finalStrokes.length; si += 1) {
      const st = finalStrokes[si];
      for (let pi = 0; pi < st.length; pi += 1) {
        const pt = st[pi];
        if (pt.y < minY) minY = pt.y;
        if (pt.y > maxY) maxY = pt.y;
        if (si >= baseStrokeCount) {
          if (!markBox) markBox = { minX: pt.x, maxX: pt.x, minY: pt.y, maxY: pt.y };
          else {
            if (pt.x < markBox.minX) markBox.minX = pt.x;
            if (pt.x > markBox.maxX) markBox.maxX = pt.x;
            if (pt.y < markBox.minY) markBox.minY = pt.y;
            if (pt.y > markBox.maxY) markBox.maxY = pt.y;
          }
        }
      }
    }

    const primaryStroke = finalStrokes[0] || [];
    const entryPt = !detachHooks && def.entry && primaryStroke.length
      ? { x: primaryStroke[0].x, y: primaryStroke[0].y }
      : null;
    const exitPt = !detachHooks && def.exit && primaryStroke.length
      ? { x: primaryStroke[primaryStroke.length - 1].x, y: primaryStroke[primaryStroke.length - 1].y }
      : null;
    // Kerning entropy phi tuyến: cặp dính sát, cặp hở bất quy tắc
    const kernJitter = 1 + (rng() - 0.45) * 2.0 * dna.kerningEntropy;
    const advanceWidth = Math.max(0.14, def.w * xScale * dna.letterSpacingScale * clamp(kernJitter, 0.68, 1.48));

    return {
      char: ch,
      archetype: dna.skeletonFamily,
      skeletonFamily: dna.skeletonFamily,
      strokes: finalStrokes,
      entryAnchor: entryPt,
      exitAnchor: exitPt,
      advanceWidth,
      baselineNorm: CANONICAL_METRICS.baseline,
      charVertOffsetNorm: charVertOffset,
      glyphMinYNorm: minY,
      glyphMaxYNorm: maxY,
      markBoxNorm: markBox,
      charSlantDeg,
      xScaleApplied: xScale,
      xHScaleApplied: xHScale,
      strokeVelocity,
      variantIdx: varIdx,
      tuple6Applied: tuple6,
      isCanonical: true,
      isParametric: true,
    };
  }

  /**
   * Hợp nhất `morphoDNA` v227 — CHỈ ghi đè trường có dữ liệu thật (bỏ qua null/undefined),
   * tuyệt đối KHÔNG kéo cực trị AI về số trung bình của empirical!
   */
  function fuseEmpiricalAndAiMorphoDNA(empirical = {}, aiJson = {}) {
    const clean = (obj) => {
      const out = {};
      if (obj && typeof obj === 'object') {
        for (const [k, v] of Object.entries(obj)) {
          if (v !== undefined && v !== null && v !== '') out[k] = v;
        }
      }
      return out;
    };
    const cleanEmp = clean(empirical);
    const cleanAi = clean(aiJson);
    const mergedMacro = { ...clean(cleanEmp.macro), ...clean(cleanAi.macro) };
    const mergedLf = { ...clean(cleanEmp.letterForms), ...clean(cleanAi.letterForms) };
    const mergedQuirks = { ...DEFAULT_MORPHO_DNA.glyphQuirks, ...clean(cleanEmp.glyphQuirks), ...clean(cleanAi.glyphQuirks) };

    // Nếu AI chốt rõ skeletonFamily / archetype -> xóa bỏ các trường đo ngoại tuyến có thể kéo tụt về họ cũ!
    const aiFam = canonicalFamilyId(cleanAi.skeletonFamily || cleanAi.archetype || mergedMacro.skeletonFamily || mergedMacro.archetype);
    const baseEmp = { ...cleanEmp };
    if (aiFam) {
      delete baseEmp.archetype;
      delete baseEmp.skeletonFamily;
      delete baseEmp.angularity;
      delete baseEmp.connectionRate;
      delete baseEmp.cursiveConnectionProb;
      delete baseEmp.ascLoopStyle;
      delete baseEmp.descLoopStyle;
    }

    return normalizeMorphoDNA({
      ...baseEmp,
      ...cleanAi,
      ...(Object.keys(mergedMacro).length ? { macro: mergedMacro } : {}),
      ...(Object.keys(mergedLf).length ? { letterForms: mergedLf } : {}),
      glyphQuirks: mergedQuirks,
    });
  }

  const api = Object.freeze({
    CANONICAL_METRICS,
    FAMILY_EXTREMES,
    ARCHETYPE_PRESETS,
    BASELINE_MODE_MAP,
    CORNER_GEOM_MAP,
    SIZE_VAR_MAP,
    DIACRITIC_STYLE_MAP,
    SCRAWL_LEVEL_MAP,
    DEFAULT_LETTER_FORMS,
    DEFAULT_MORPHO_DNA,
    BASE_GLYPHS,
    FAMILY_GLYPH_TABLES,
    simplex1D,
    simplifyRDP,
    chaikinSubdivide,
    isAscenderChar,
    inferArchetypeFromMetrics,
    resolveAllographDef,
    normalizeMorphoDNA,
    decomposeVietnameseChar,
    smoothStrokeCatmullRom,
    smoothOrganicStrokeCompact,
    morphParametricSkeleton,
    fuseEmpiricalAndAiMorphoDNA,
    FAMILY_BASE_TUPLE6,
    ANCHOR_CHARS_V6,
    CJK8_KEYS,
    clampTuple6,
    tuple6EuclidDist,
    ensureVariantTripleDivergence,
    selectVariantIndex,
    resolveCharVariantTuple,
    hasGlyph: (ch) => {
      const dec = decomposeVietnameseChar(ch);
      if (BASE_GLYPHS[ch] || BASE_GLYPHS[dec.base] || BASE_GLYPHS[String(dec.base || '').toLowerCase()]) return true;
      const msLib = NS.handwritingMultiScriptInt8 || global.NoirHandwritingMultiScriptInt8;
      return Boolean(msLib && typeof msLib.hasMultiScriptGlyph === 'function' && msLib.hasMultiScriptGlyph(ch));
    },
  });

  NS.handwritingParametricGlyphs = api;
  global.NoirHandwritingParametricGlyphs = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : self));
