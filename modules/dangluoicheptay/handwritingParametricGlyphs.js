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

  // ============================================================================
  // v221: 4 HỌ NGUYÊN MẪU ĐỘC LẬP (MULTI-ARCHETYPE TOPOLOGY)
  // ============================================================================
  const ARCHETYPE_PRESETS = Object.freeze({
    print_sharp: Object.freeze({
      id: 'print_sharp',
      label: 'Chữ in tách nét mảnh sắc cạnh (Mẫu 1)',
      slantDeg: 2,
      bowlAspectRatio: 0.90,
      angularity: 0.78,
      cursiveConnectionProb: 0.14,
      loopRoundness: 0.28,
      ascLoopStyle: 'collapsed_stick',
      descLoopStyle: 'straight_hook',
      tBarStyle: 'centered',
      letterSpacingScale: 1.04,
      exitFlourishLen: 0.03,
      letterForms: {
        a: 'two_story_print',
        e: 'open_angular',
        r: 'print_hook',
        b_h_k_l: 'single_stick',
        g_y_p_q: 'straight_slash',
        m_n_u: 'sharp_peak',
        t_d: 'short_center',
        o: 'open_top_gap',
        s: 'sharp_z_s',
        f: 'simple_print_hook',
        v_w: 'sharp_angle',
        capsStyle: 'sharp_print',
        diacriticStyle: 'sharp_slash',
        digitStyle: 'sharp_print',
      },
    }),
    semi_cursive_student: Object.freeze({
      id: 'semi_cursive_student',
      label: 'Nửa in nửa nối thuận tay sinh viên',
      slantDeg: 8,
      bowlAspectRatio: 0.98,
      angularity: 0.46,
      cursiveConnectionProb: 0.56,
      loopRoundness: 0.52,
      ascLoopStyle: 'narrow_loop',
      descLoopStyle: 'narrow_loop',
      tBarStyle: 'high_sweeping',
      letterSpacingScale: 0.96,
      exitFlourishLen: 0.09,
      letterForms: {
        a: 'one_story_open',
        e: 'closed_loop',
        r: 'flat_top_cursive',
        b_h_k_l: 'narrow_loop',
        g_y_p_q: 'open_j_hook',
        m_n_u: 'flat_bridge',
        t_d: 'long_right_flick',
        o: 'closed_round',
        s: 'round_s',
        f: 'tall_double_loop',
        v_w: 'sharp_angle',
        capsStyle: 'round_print',
        diacriticStyle: 'neat_short',
        digitStyle: 'sharp_print',
      },
    }),
    round_cursive: Object.freeze({
      id: 'round_cursive',
      label: 'Chữ vở ô ly bụng tròn vòng khuyết rõ (Mẫu 2)',
      slantDeg: 11,
      bowlAspectRatio: 1.12,
      angularity: 0.22,
      cursiveConnectionProb: 0.88,
      loopRoundness: 0.86,
      ascLoopStyle: 'open_loop',
      descLoopStyle: 'open_loop',
      tBarStyle: 'high_sweeping',
      letterSpacingScale: 0.92,
      exitFlourishLen: 0.14,
      letterForms: {
        a: 'one_story_round',
        e: 'closed_loop',
        r: 'flat_top_cursive',
        b_h_k_l: 'wide_loop',
        g_y_p_q: 'closed_loop',
        m_n_u: 'rounded',
        t_d: 'long_right_flick',
        o: 'closed_round',
        s: 'round_s',
        f: 'tall_double_loop',
        v_w: 'rounded_cup',
        capsStyle: 'cursive',
        diacriticStyle: 'wide_sweeping',
        digitStyle: 'round_cursive',
      },
    }),
    fast_slanted: Object.freeze({
      id: 'fast_slanted',
      label: 'Tốc ký nghiêng mạnh phóng khoáng',
      slantDeg: 20,
      bowlAspectRatio: 0.82,
      angularity: 0.62,
      cursiveConnectionProb: 0.78,
      loopRoundness: 0.34,
      ascLoopStyle: 'narrow_loop',
      descLoopStyle: 'straight_hook',
      tBarStyle: 'slashed',
      letterSpacingScale: 0.88,
      exitFlourishLen: 0.20,
      letterForms: {
        a: 'one_story_open',
        e: 'open_angular',
        r: 'sharp_v',
        b_h_k_l: 'narrow_loop',
        g_y_p_q: 'straight_slash',
        m_n_u: 'sharp_peak',
        t_d: 'slashed',
        o: 'open_top_gap',
        s: 'sharp_z_s',
        f: 'tall_double_loop',
        v_w: 'sharp_angle',
        capsStyle: 'cursive',
        diacriticStyle: 'wide_sweeping',
        digitStyle: 'slanted_fast',
      },
    }),
  });

  const DEFAULT_LETTER_FORMS = Object.freeze({
    a: 'one_story_round',       // 'one_story_round' | 'one_story_open' | 'two_story_print'
    e: 'closed_loop',           // 'closed_loop' | 'open_angular'
    r: 'flat_top_cursive',      // 'print_hook' | 'flat_top_cursive' | 'sharp_v'
    b_h_k_l: 'narrow_loop',     // 'single_stick' | 'narrow_loop' | 'wide_loop'
    g_y_p_q: 'open_j_hook',     // 'closed_loop' | 'open_j_hook' | 'straight_slash'
    m_n_u: 'rounded',           // 'rounded' | 'sharp_peak' | 'flat_bridge'
    t_d: 'long_right_flick',    // 'short_center' | 'long_right_flick' | 'slashed'
    o: 'closed_round',          // 'closed_round' | 'open_top_gap'
    s: 'round_s',               // 'round_s' | 'sharp_z_s'
    f: 'tall_double_loop',      // 'tall_double_loop' | 'simple_print_hook'
    v_w: 'sharp_angle',         // 'sharp_angle' | 'rounded_cup'
    capsStyle: 'round_print',   // 'sharp_print' | 'round_print' | 'cursive'
    diacriticStyle: 'neat_short', // 'neat_short' | 'wide_sweeping' | 'sharp_slash'
    digitStyle: 'sharp_print',  // 'sharp_print' | 'round_cursive' | 'slanted_fast'
  });

  const DEFAULT_MORPHO_DNA = Object.freeze({
    archetype: 'semi_cursive_student',
    xHeightRatio: 0.98,       // 0.72..1.35
    ascenderRatio: 1.16,      // 0.75..1.48
    descenderRatio: 1.20,     // 0.75..1.48
    bowlAspectRatio: 1.02,    // 0.68..1.38 (hẹp mảnh vs bè ngang)
    loopRoundness: 0.64,      // 0.15..1.0
    ascLoopStyle: 'open_loop', // 'open_loop' | 'narrow_loop' | 'collapsed_stick'
    descLoopStyle: 'open_loop', // 'open_loop' | 'narrow_loop' | 'straight_hook'
    angularity: 0.38,         // 0..1 (cao = nét gãy bút bi, thấp = lượn mượt)
    slantDeg: 10,             // v221: -20..+30 (DƯƠNG = nghiêng phải tự nhiên!)
    slantJitterDeg: 3.8,      // v222: Mở khóa tới ±6.5° (1D Simplex Noise theo cụm 3–4 chữ) chống đều kiểu AI!
    messiness: 0.52,          // 0..1 (độ ngoằn nghèo phóng khoáng tự nhiên)
    wordTiltDeg: 2.2,         // -6..+6 (dao động hai chiều âm-dương theo cụm từ)
    scrawlEntropy: 0.58,      // v222: 0..1 độ viết ngoáy sinh học (quán tính vận tốc nét)
    loopCollapseRate: 0.42,   // v222: 0..0.85 tỷ lệ bẹp vòng kín (o,a,e,g,d) khi viết nhanh cuối từ
    wordEndCompression: 0.24, // v222: 0..0.38 nén ngang cuối từ (xScale -> 0.68..0.82)
    strokeOvershoot: 0.14,    // v222: 0..0.28 nét vẩy thừa cuối từ khi vận tốc v > 1.3
    baselineDriftPerLine: 0.52, // v222: 0..1 độ trôi Ornstein-Uhlenbeck & độ dốc tự do cả dòng
    sizeVariance: 0.14,       // v222: 0..0.22 biến thiên cỡ chữ ±14% (szScale 0.86..1.16)
    cursiveConnectionProb: 0.72, // 0..0.98
    entryExitSlope: 0.01,     // -0.08..+0.08
    exitFlourishLen: 0.10,    // 0..0.30 (đuôi hất cuối chữ/cuối từ)
    tBarStyle: 'high_sweeping', // 'high_sweeping' | 'centered' | 'slashed'
    baselineWaveAmp: 0.44,    // 0..1
    diacriticOffsetX: 0.05,   // -0.06..+0.14
    diacriticScale: 1.0,      // 0.75..1.3
    letterSpacingScale: 0.96, // 0.72..1.35
    wordSpacingScale: 1.0,    // 0.75..1.45
    strokeWeightScale: 1.02,  // 0.7..1.5
    strokeTaper: 0.52,        // 0..1 (vuốt nhọn đầu/đuôi nét bút bi)
    pressureContrast: 0.58,   // 0.1..1.0 (tương phản nét sổ đậm vs nét hất mảnh)
    inkDryness: 0.18,         // 0..0.65 (độ xước mực bút bi tự nhiên)
    nibSizeMm: 0.5,           // 0.35..1.0
    mistakeRate: 0.018,       // 0..0.08
    letterForms: DEFAULT_LETTER_FORMS,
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
   * v222: Bộ sinh nhiễu 1D Simplex/Gradient thuần JS (~30 dòng, <1.2 KB, 0 thư viện ngoài).
   * Trả về giá trị mượt trong [-1, +1] giúp góc nghiêng, độ dốc từ và quán tính nét chuyển
   * tự nhiên theo cụm 3–4 chữ thay vì giật cục ngẫu nhiên rời rạc!
   */
  function simplex1D(x, seed = 1337) {
    // v225 Guard: Chặn tuyệt đối NaN / Infinity ngay cửa vào!
    if (!Number.isFinite(x)) return 0;
    const safeSeed = Number.isFinite(Number(seed)) ? (Number(seed) >>> 0) : 1337;
    const xi = Math.floor(x);
    const xf = x - xi;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10); // quintic fade
    const hashGrad = (n) => {
      let h = (Math.imul(n ^ safeSeed, 374761393) + Math.imul(safeSeed, 668265263)) >>> 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
      h = (h ^ (h >>> 16)) >>> 0;
      return (h / 2147483647.5) - 1.0; // [-1, +1]
    };
    const g0 = hashGrad(xi);
    const g1 = hashGrad(xi + 1);
    const v0 = g0 * xf;
    const v1 = g1 * (xf - 1.0);
    return Math.max(-1, Math.min(1, (v0 + u * (v1 - v0)) * 2.1));
  }

  function safeFiniteNum(v, fallback) {
    if (v === null || v === undefined || v === '') return fallback;
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  /**
   * Tự suy luận Họ Nguyên Mẫu (archetype) khi dữ liệu đo ngoại tuyến hoặc JSON cũ chưa ghi rõ `archetype`.
   */
  function inferArchetypeFromMetrics(d = {}) {
    if (d.archetype && ARCHETYPE_PRESETS[d.archetype]) return String(d.archetype);
    const conn = Number(d.connectionRate ?? d.cursiveConnectionProb ?? 0.55);
    const ang = Number(d.angularity ?? 0.45);
    const sl = Number(d.slantDeg ?? 8);
    if (conn < 0.38 || (ang >= 0.62 && conn < 0.52)) return 'print_sharp';
    if (Math.abs(sl) >= 16 && conn >= 0.55) return 'fast_slanted';
    if (conn >= 0.70 && ang <= 0.38) return 'round_cursive';
    return 'semi_cursive_student';
  }

  /**
   * Chuẩn hóa `morphoDNA` an toàn từ cả lược đồ 2 tầng v4 (`macro` + `letterForms`) lẫn lược đồ phẳng cũ
   */
  function normalizeMorphoDNA(raw = {}) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const macro = src.macro && typeof src.macro === 'object' ? src.macro : {};
    // Gộp 2 tầng: macro ghi đè lên các trường phẳng cùng tên
    const d = { ...src, ...macro };
    const archetypeId = inferArchetypeFromMetrics(d);
    const preset = ARCHETYPE_PRESETS[archetypeId] || ARCHETYPE_PRESETS.semi_cursive_student;

    const rawLf = {
      ...(preset.letterForms || DEFAULT_LETTER_FORMS),
      ...(src.letterForms && typeof src.letterForms === 'object' ? src.letterForms : {}),
      ...(d.letterForms && typeof d.letterForms === 'object' ? d.letterForms : {}),
    };
    const q = d.glyphQuirks && typeof d.glyphQuirks === 'object' ? d.glyphQuirks : {};
    // Đồng bộ 2 chiều giữa letterForms (v4) và ascLoopStyle/descLoopStyle/tBarStyle/glyphQuirks (cũ)
    const ascStyle = ['open_loop', 'narrow_loop', 'collapsed_stick'].includes(String(d.ascLoopStyle || ''))
      ? String(d.ascLoopStyle)
      : (rawLf.b_h_k_l === 'single_stick' ? 'collapsed_stick' : rawLf.b_h_k_l === 'wide_loop' ? 'open_loop' : preset.ascLoopStyle);
    const descStyle = ['open_loop', 'narrow_loop', 'straight_hook'].includes(String(d.descLoopStyle || ''))
      ? String(d.descLoopStyle)
      : (rawLf.g_y_p_q === 'straight_slash' ? 'straight_hook' : rawLf.g_y_p_q === 'closed_loop' ? 'open_loop' : preset.descLoopStyle);
    const tBar = ['high_sweeping', 'centered', 'slashed'].includes(String(d.tBarStyle || ''))
      ? String(d.tBarStyle)
      : (rawLf.t_d === 'short_center' ? 'centered' : rawLf.t_d === 'slashed' ? 'slashed' : preset.tBarStyle);

    const slantDeg = clamp(safeFiniteNum(d.slantDeg, preset.slantDeg), -20, 30);
    // v222/v225: Guard toàn bộ tham số bằng safeFiniteNum() chống tuyệt đối NaN/null/chuỗi lỗi từ JSON dán tay!
    const kinFlow = String(d.kinematicFlow || src.kinematicFlow || '').toLowerCase();
    const flowBoost = kinFlow.includes('scrawl') || kinFlow.includes('vội') || kinFlow.includes('nhanh') || kinFlow.includes('rushed')
      ? 0.22
      : (kinFlow.includes('careful') || kinFlow.includes('nắn') ? -0.18 : 0);
    const messBase = clamp(safeFiniteNum(d.messiness, DEFAULT_MORPHO_DNA.messiness) + flowBoost * 0.5, 0.05, 1.0);
    const defaultSlantJit = clamp(2.2 + messBase * 4.0, 1.0, 6.5);
    const slantJitterDeg = clamp(safeFiniteNum(d.slantJitterDeg, defaultSlantJit), 0, 6.5);
    const connRate = clamp(safeFiniteNum(d.connectionRate ?? d.cursiveConnectionProb, preset.cursiveConnectionProb), 0.0, 0.98);
    const bowlRatio = clamp(safeFiniteNum(d.widthToHeightRatio ?? d.bowlAspectRatio, preset.bowlAspectRatio), 0.66, 1.42);
    const angularity = clamp(safeFiniteNum(d.angularity, preset.angularity), 0.0, 1.0);
    const scrawlEntropy = clamp(safeFiniteNum(d.scrawlEntropy, 0.30 + messBase * 0.58 + flowBoost), 0.0, 1.0);
    const loopCollapseRate = clamp(safeFiniteNum(d.loopCollapseRate, 0.18 + scrawlEntropy * 0.48), 0.0, 0.85);
    const wordEndCompression = clamp(safeFiniteNum(d.wordEndCompression, 0.12 + scrawlEntropy * 0.22), 0.0, 0.38);
    const strokeOvershoot = clamp(safeFiniteNum(d.strokeOvershoot, 0.05 + scrawlEntropy * 0.18), 0.0, 0.28);
    const baselineDriftPerLine = clamp(safeFiniteNum(d.baselineDriftPerLine, 0.25 + messBase * 0.55), 0.0, 1.0);
    const sizeVariance = clamp(safeFiniteNum(d.sizeVariance, 0.07 + scrawlEntropy * 0.13), 0.02, 0.22);

    const letterForms = {
      a: ['one_story_round', 'one_story_open', 'two_story_print'].includes(rawLf.a) ? rawLf.a : (q.aOpenTop ? 'one_story_open' : preset.letterForms.a),
      e: ['closed_loop', 'open_angular'].includes(rawLf.e) ? rawLf.e : preset.letterForms.e,
      r: ['print_hook', 'flat_top_cursive', 'sharp_v'].includes(rawLf.r) ? rawLf.r : (q.rFlatArch ? 'flat_top_cursive' : preset.letterForms.r),
      b_h_k_l: ['single_stick', 'narrow_loop', 'wide_loop'].includes(rawLf.b_h_k_l) ? rawLf.b_h_k_l : (ascStyle === 'collapsed_stick' ? 'single_stick' : ascStyle === 'open_loop' ? 'wide_loop' : 'narrow_loop'),
      g_y_p_q: ['closed_loop', 'open_j_hook', 'straight_slash'].includes(rawLf.g_y_p_q) ? rawLf.g_y_p_q : (descStyle === 'straight_hook' ? 'straight_slash' : descStyle === 'open_loop' ? 'closed_loop' : 'open_j_hook'),
      m_n_u: ['rounded', 'sharp_peak', 'flat_bridge'].includes(rawLf.m_n_u) ? rawLf.m_n_u : preset.letterForms.m_n_u,
      t_d: ['short_center', 'long_right_flick', 'slashed'].includes(rawLf.t_d) ? rawLf.t_d : (tBar === 'centered' ? 'short_center' : tBar === 'slashed' ? 'slashed' : 'long_right_flick'),
      o: ['closed_round', 'open_top_gap'].includes(rawLf.o) ? rawLf.o : (q.oUnclosed ? 'open_top_gap' : preset.letterForms.o),
      s: ['round_s', 'sharp_z_s'].includes(rawLf.s) ? rawLf.s : preset.letterForms.s,
      f: ['tall_double_loop', 'simple_print_hook'].includes(rawLf.f) ? rawLf.f : (q.fTallLoop === false ? 'simple_print_hook' : preset.letterForms.f),
      v_w: ['sharp_angle', 'rounded_cup'].includes(rawLf.v_w) ? rawLf.v_w : preset.letterForms.v_w,
      capsStyle: ['sharp_print', 'round_print', 'cursive'].includes(rawLf.capsStyle) ? rawLf.capsStyle : (q.capsCursive === false ? 'sharp_print' : preset.letterForms.capsStyle),
      diacriticStyle: ['neat_short', 'wide_sweeping', 'sharp_slash'].includes(rawLf.diacriticStyle) ? rawLf.diacriticStyle : preset.letterForms.diacriticStyle,
      digitStyle: ['sharp_print', 'round_cursive', 'slanted_fast'].includes(rawLf.digitStyle) ? rawLf.digitStyle : preset.letterForms.digitStyle,
    };

    return {
      archetype: archetypeId,
      _visualNotes: String(src._visualNotes || d._visualNotes || ''),
      xHeightRatio: clamp(safeFiniteNum(d.xHeightRatio, DEFAULT_MORPHO_DNA.xHeightRatio), 0.72, 1.35),
      ascenderRatio: clamp(safeFiniteNum(d.ascenderRatio, DEFAULT_MORPHO_DNA.ascenderRatio), 0.75, 1.48),
      descenderRatio: clamp(safeFiniteNum(d.descenderRatio, DEFAULT_MORPHO_DNA.descenderRatio), 0.75, 1.48),
      bowlAspectRatio: bowlRatio,
      widthToHeightRatio: bowlRatio,
      loopRoundness: clamp(safeFiniteNum(d.loopRoundness, preset.loopRoundness), 0.15, 1.0),
      ascLoopStyle: ascStyle,
      descLoopStyle: descStyle,
      angularity,
      slantDeg,
      slantJitterDeg,
      messiness: messBase,
      wordTiltDeg: clamp(safeFiniteNum(d.wordTiltDeg, DEFAULT_MORPHO_DNA.wordTiltDeg), -6, 6),
      scrawlEntropy,
      loopCollapseRate,
      wordEndCompression,
      strokeOvershoot,
      baselineDriftPerLine,
      sizeVariance,
      kinematicFlow: kinFlow || 'rushed_linked',
      cursiveConnectionProb: connRate,
      connectionRate: connRate,
      entryExitSlope: clamp(d.entryExitSlope ?? DEFAULT_MORPHO_DNA.entryExitSlope, -0.08, 0.08),
      exitFlourishLen: clamp(d.exitFlourishLen ?? preset.exitFlourishLen, 0, 0.30),
      tBarStyle: tBar,
      baselineWaveAmp: clamp(d.baselineWave ?? d.baselineWaveAmp ?? DEFAULT_MORPHO_DNA.baselineWaveAmp, 0.0, 1.0),
      diacriticOffsetX: clamp(d.diacriticOffsetX ?? DEFAULT_MORPHO_DNA.diacriticOffsetX, -0.06, 0.14),
      diacriticScale: clamp(d.diacriticScale ?? DEFAULT_MORPHO_DNA.diacriticScale, 0.75, 1.3),
      letterSpacingScale: clamp(d.letterSpacing ?? d.letterSpacingScale ?? preset.letterSpacingScale, 0.72, 1.35),
      wordSpacingScale: clamp(d.wordSpacing ?? d.wordSpacingScale ?? 1.0, 0.75, 1.45),
      strokeWeightScale: clamp(d.strokeWeightScale ?? DEFAULT_MORPHO_DNA.strokeWeightScale, 0.7, 1.5),
      strokeTaper: clamp(d.strokeTaper ?? DEFAULT_MORPHO_DNA.strokeTaper, 0.0, 1.0),
      pressureContrast: clamp(d.pressureContrast ?? DEFAULT_MORPHO_DNA.pressureContrast, 0.1, 1.0),
      inkDryness: clamp(d.inkDryness ?? DEFAULT_MORPHO_DNA.inkDryness, 0, 0.65),
      nibSizeMm: clamp(d.nibSizeMm ?? DEFAULT_MORPHO_DNA.nibSizeMm, 0.35, 1.0),
      mistakeRate: clamp(d.mistakeRate ?? DEFAULT_MORPHO_DNA.mistakeRate, 0.0, 0.08),
      letterForms,
      glyphQuirks: {
        aOpenTop: letterForms.a === 'one_story_open' || Boolean(q.aOpenTop),
        oUnclosed: letterForms.o === 'open_top_gap' || Boolean(q.oUnclosed),
        fTallLoop: letterForms.f === 'tall_double_loop',
        gLongTail: letterForms.g_y_p_q === 'closed_loop' || Boolean(q.gLongTail),
        rFlatArch: letterForms.r === 'flat_top_cursive' || Boolean(q.rFlatArch),
        capsCursive: letterForms.capsStyle === 'cursive',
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

  // ============================================================================
  // v221: KHO NÉT BIẾN THỂ TOPO ĐỘC LẬP CHO 18 NHÓM CHỮ (`resolveAllographDef`)
  // Thay vì ép mọi mẫu về 1 khung vở tập viết lớp 1, đổi HẲN cấu trúc nét theo `letterForms`!
  // ============================================================================
  function resolveAllographDef(ch, baseKey, dna) {
    const fallback = BASE_GLYPHS[ch] || BASE_GLYPHS[baseKey] || BASE_GLYPHS[baseKey.toLowerCase()];
    if (!fallback) return null;
    const lf = dna.letterForms || DEFAULT_LETTER_FORMS;
    const lb = String(baseKey || ch);

    // 1. Nhóm `a`: 2 tầng in tách nét vs 1 tầng hở đỉnh
    if (lb === 'a') {
      if (lf.a === 'two_story_print') {
        return {
          w: 0.50, entry: null, exit: null,
          strokes: [
            pts([[0.12, 0.45], [0.28, 0.41], [0.42, 0.46], [0.42, 0.72]]),
            pts([[0.42, 0.56], [0.22, 0.55], [0.10, 0.63], [0.18, 0.72], [0.41, 0.68]]),
          ],
        };
      }
      if (lf.a === 'one_story_open') {
        return {
          w: 0.52, entry: { x: 0.14, y: 0.50 }, exit: { x: 0.50, y: 0.68 },
          strokes: [
            pts([[0.36, 0.43], [0.15, 0.46], [0.09, 0.62], [0.20, 0.72], [0.38, 0.66], [0.44, 0.44], [0.43, 0.71], [0.50, 0.67, 'exit']]),
          ],
        };
      }
    }

    // 2. Nhóm `e`: góc mở sắc cạnh (Mẫu 1)
    if (lb === 'e' && lf.e === 'open_angular') {
      return {
        w: 0.46, entry: null, exit: null,
        strokes: [
          pts([[0.12, 0.57], [0.42, 0.54], [0.38, 0.43], [0.18, 0.42], [0.08, 0.56], [0.15, 0.71], [0.40, 0.70]]),
        ],
      };
    }

    // 3. Nhóm `r`: r-in móc sắc vs r-đỉnh bằng nối nét vs r-góc chữ V sắc
    if (lb === 'r') {
      if (lf.r === 'print_hook') {
        return {
          w: 0.36, entry: null, exit: null,
          strokes: [
            pts([[0.12, 0.42], [0.12, 0.72]]),
            pts([[0.12, 0.52], [0.21, 0.43], [0.34, 0.44]]),
          ],
        };
      }
      if (lf.r === 'flat_top_cursive') {
        return {
          w: 0.44, entry: { x: 0.06, y: 0.62 }, exit: { x: 0.43, y: 0.64 },
          strokes: [
            pts([[0.06, 0.62, 'entry'], [0.15, 0.42], [0.32, 0.42], [0.29, 0.69], [0.43, 0.64, 'exit']]),
          ],
        };
      }
      if (lf.r === 'sharp_v') {
        return {
          w: 0.38, entry: { x: 0.06, y: 0.60 }, exit: { x: 0.38, y: 0.62 },
          strokes: [
            pts([[0.06, 0.60, 'entry'], [0.14, 0.41], [0.24, 0.46], [0.30, 0.42], [0.26, 0.72], [0.38, 0.62, 'exit']]),
          ],
        };
      }
    }

    // 4. Nhóm nét lên `b, h, k, l`: Sổ thẳng tách nét (`single_stick` — Mẫu 1!) vs vòng khuyết
    if (lf.b_h_k_l === 'single_stick') {
      if (lb === 'l') {
        return { w: 0.24, entry: null, exit: null, strokes: [pts([[0.12, 0.09, 'asc'], [0.12, 0.72]])] };
      }
      if (lb === 'h') {
        return {
          w: 0.48, entry: null, exit: null,
          strokes: [
            pts([[0.10, 0.09, 'asc'], [0.10, 0.72]]),
            pts([[0.10, 0.54], [0.24, 0.42], [0.39, 0.46], [0.40, 0.72]]),
          ],
        };
      }
      if (lb === 'b') {
        return {
          w: 0.48, entry: null, exit: null,
          strokes: [
            pts([[0.10, 0.09, 'asc'], [0.10, 0.72]]),
            pts([[0.10, 0.48], [0.28, 0.42], [0.42, 0.55], [0.34, 0.71], [0.10, 0.69]]),
          ],
        };
      }
      if (lb === 'k') {
        return {
          w: 0.46, entry: null, exit: null,
          strokes: [
            pts([[0.10, 0.09, 'asc'], [0.10, 0.72]]),
            pts([[0.40, 0.42], [0.12, 0.58], [0.42, 0.72]]),
          ],
        };
      }
    }

    // 5. Nhóm nét xuống `g, y, p, q`: Đuôi chéo sắc / móc J mở (Mẫu 1) vs vòng khuyết đóng (Mẫu 2)
    if (lf.g_y_p_q === 'straight_slash' || lf.g_y_p_q === 'open_j_hook') {
      const isSlash = lf.g_y_p_q === 'straight_slash';
      if (lb === 'g') {
        return {
          w: 0.48, entry: null, exit: null,
          strokes: [
            pts([[0.40, 0.46], [0.24, 0.42], [0.10, 0.54], [0.14, 0.70], [0.32, 0.71], [0.41, 0.50]]),
            isSlash
              ? pts([[0.41, 0.44], [0.40, 0.86, 'desc'], [0.24, 0.96, 'desc']])
              : pts([[0.41, 0.44], [0.40, 0.86, 'desc'], [0.28, 0.96, 'desc'], [0.12, 0.90, 'desc']]),
          ],
        };
      }
      if (lb === 'y') {
        return {
          w: 0.46, entry: null, exit: null,
          strokes: [
            pts([[0.08, 0.42], [0.23, 0.71]]),
            isSlash
              ? pts([[0.42, 0.42], [0.14, 0.96, 'desc']])
              : pts([[0.42, 0.42], [0.23, 0.71], [0.16, 0.94, 'desc'], [0.06, 0.92, 'desc']]),
          ],
        };
      }
      if (lb === 'p') {
        return {
          w: 0.48, entry: null, exit: null,
          strokes: [
            pts([[0.12, 0.42], [0.11, 0.95, 'desc']]),
            pts([[0.12, 0.46], [0.30, 0.42], [0.42, 0.54], [0.34, 0.70], [0.12, 0.69]]),
          ],
        };
      }
      if (lb === 'q') {
        return {
          w: 0.48, entry: null, exit: null,
          strokes: [
            pts([[0.38, 0.46], [0.20, 0.42], [0.09, 0.56], [0.18, 0.71], [0.38, 0.67]]),
            pts([[0.38, 0.43], [0.38, 0.95, 'desc'], [0.46, 0.90, 'desc']]),
          ],
        };
      }
    }

    // 6. Nhóm vòm `m, n, u`: Đỉnh nhọn sắc cạnh (`sharp_peak`) vs vòm bằng (`flat_bridge`)
    if (lf.m_n_u === 'sharp_peak') {
      if (lb === 'n') {
        return {
          w: 0.48, entry: null, exit: null,
          strokes: [pts([[0.10, 0.42], [0.10, 0.72], [0.12, 0.52], [0.28, 0.42], [0.40, 0.48], [0.40, 0.72]])],
        };
      }
      if (lb === 'm') {
        return {
          w: 0.72, entry: null, exit: null,
          strokes: [pts([[0.08, 0.42], [0.08, 0.72], [0.10, 0.50], [0.24, 0.42], [0.36, 0.72], [0.38, 0.50], [0.54, 0.42], [0.64, 0.72]])],
        };
      }
      if (lb === 'u') {
        return {
          w: 0.48, entry: null, exit: null,
          strokes: [pts([[0.10, 0.42], [0.12, 0.71], [0.28, 0.72], [0.40, 0.42], [0.41, 0.72]])],
        };
      }
    }

    // 7. Nhóm `t, f, s, v, w`: Bản tách nét sắc cạnh
    if (lb === 'f' && lf.f === 'simple_print_hook') {
      return {
        w: 0.36, entry: null, exit: null,
        strokes: [
          pts([[0.34, 0.14, 'asc'], [0.22, 0.09, 'asc'], [0.16, 0.22, 'asc'], [0.16, 0.72]]),
          pts([[0.05, 0.44, 'cross'], [0.32, 0.44, 'cross']]),
        ],
      };
    }
    if (lb === 's' && lf.s === 'sharp_z_s') {
      return {
        w: 0.42, entry: null, exit: null,
        strokes: [pts([[0.36, 0.45], [0.18, 0.41], [0.10, 0.51], [0.36, 0.60], [0.34, 0.70], [0.10, 0.71]])],
      };
    }
    if (lb === 'v' && lf.v_w === 'sharp_angle') {
      return { w: 0.44, entry: null, exit: null, strokes: [pts([[0.06, 0.42], [0.22, 0.72], [0.40, 0.42]])] };
    }
    if (lb === 'w' && lf.v_w === 'sharp_angle') {
      return { w: 0.66, entry: null, exit: null, strokes: [pts([[0.05, 0.42], [0.18, 0.72], [0.33, 0.46], [0.48, 0.72], [0.62, 0.42]])] };
    }

    return fallback;
  }

  /**
   * v221: Nội suy Cubic Hermite + BẢO TOÀN GÓC GẤP ĐA GIÁC khi `angularity > 0.55`!
   * Tại bất kỳ đỉnh nào đổi hướng > 45° (cosAngle < 0.707), triệt tiêu tiếp tuyến cong để giữ đúng nét gãy sắc bút bi!
   */
  function smoothStrokeCatmullRom(strokePts, angularity = 0.38) {
    if (!Array.isArray(strokePts) || strokePts.length <= 2) return strokePts || [];
    const sharpMode = angularity > 0.55;
    const smoothScale = sharpMode
      ? clamp(0.45 - (angularity - 0.55) * 0.85, 0.04, 0.45)
      : clamp(1.0 - angularity * 0.75, 0.25, 1.0);
    const steps = angularity > 0.72 ? 2 : 4;
    const out = [];
    const n = strokePts.length;

    const isSharpCorner = (idx) => {
      if (!sharpMode || idx <= 0 || idx >= n - 1) return false;
      const a = strokePts[idx - 1];
      const b = strokePts[idx];
      const c = strokePts[idx + 1];
      const v1x = b.x - a.x;
      const v1y = b.y - a.y;
      const v2x = c.x - b.x;
      const v2y = c.y - b.y;
      const l1 = Math.hypot(v1x, v1y);
      const l2 = Math.hypot(v2x, v2y);
      if (l1 < 1e-4 || l2 < 1e-4) return false;
      const cosTurn = (v1x * v2x + v1y * v2y) / (l1 * l2);
      // Góc đổi hướng > 45° -> cosTurn < 0.7071 -> giữ góc gấp đa giác sắc cạnh!
      return cosTurn < 0.7071;
    };

    for (let i = 0; i < n - 1; i += 1) {
      const p0 = strokePts[Math.max(0, i - 1)];
      const p1 = strokePts[i];
      const p2 = strokePts[i + 1];
      const p3 = strokePts[Math.min(n - 1, i + 2)];
      const c1Sharp = isSharpCorner(i);
      const c2Sharp = isSharpCorner(i + 1);
      const m1x = c1Sharp ? (p2.x - p1.x) * 0.08 : 0.5 * smoothScale * (p2.x - p0.x);
      const m1y = c1Sharp ? (p2.y - p1.y) * 0.08 : 0.5 * smoothScale * (p2.y - p0.y);
      const m2x = c2Sharp ? (p2.x - p1.x) * 0.08 : 0.5 * smoothScale * (p3.x - p1.x);
      const m2y = c2Sharp ? (p2.y - p1.y) * 0.08 : 0.5 * smoothScale * (p3.y - p1.y);
      out.push({ x: p1.x, y: p1.y });
      if (c1Sharp && c2Sharp) {
        // Đoạn thẳng sắc cạnh giữa 2 đỉnh gãy góc
        out.push({ x: (p1.x + p2.x) * 0.5, y: (p1.y + p2.y) * 0.5 });
        continue;
      }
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
   * Biến hình hình thái học hữu cơ 1 ký tự theo đúng `morphoDNA` (4 họ + 18 letterForms) + `variantSeed`
   * v222 (Động cơ Biến dạng Sinh học "Ngoáy & Tự Nhiên Như Người Thật"):
   *  - Mô hình quán tính vận tốc nét `strokeVelocity ∈ [0.6, 1.8]` tăng dần từ đầu đến cuối từ:
   *    ở 30% ký tự cuối từ, nén trục ngang `xScale` về `0.68–0.82`, bẹp bụng vòng kín (`o,a,e,g,d,b,p`)
   *    theo `loopCollapseRate (0.35–0.65)` và kéo vẩy đuôi `strokeOvershoot` khi `v > 1.3`.
   *  - Mở khóa `slantJitterDeg` lên `±6.5°` trượt mượt theo cụm 3–4 chữ bằng `simplex1D`.
   *  - Mở rộng biến thiên cỡ chữ (`sizeVariance` ±14%) & độ rung nét thô tự nhiên.
   */
  function morphParametricSkeleton(ch, rawMorphoDNA = null, variantSeed = 1, wordCtx = null) {
    const dna = normalizeMorphoDNA(rawMorphoDNA);
    const dec = decomposeVietnameseChar(ch);
    const baseKey = String(dec.base || ch);
    const def = resolveAllographDef(ch, baseKey, dna);
    if (!def) return null;

    const rng = seededRand((variantSeed * 2654435761) ^ (ch.charCodeAt(0) * 131) ^ ((variantSeed >>> 3) * 31));
    const mess = dna.messiness;
    const entropy = Number(dna.scrawlEntropy ?? 0.58);
    const baseY = CANONICAL_METRICS.baseline; // 0.72

    // Quán tính vận tốc viết (Motor Velocity): tăng dần từ đầu đến cuối mỗi từ
    const charIndex = Math.max(0, Number(wordCtx?.charIndex || 0));
    const wordLength = Math.max(1, Number(wordCtx?.wordLength || 1));
    const globalCharIndex = Math.max(0, Number(wordCtx?.globalCharIndex ?? variantSeed % 997));
    const charPosRatio = wordLength > 1 ? charIndex / (wordLength - 1) : 0.35;
    const strokeVelocity = Number.isFinite(Number(wordCtx?.strokeVelocity))
      ? clamp(Number(wordCtx.strokeVelocity), 0.6, 1.8)
      : clamp(0.68 + charPosRatio * (0.72 + entropy * 0.42) + simplex1D(globalCharIndex * 0.28, 701) * 0.14, 0.6, 1.8);

    // Nén trục ngang cuối từ (30% ký tự cuối từ dài >= 3 chữ -> xScale co xuống 0.68..0.82!)
    const isWordTail = wordLength >= 3 && charPosRatio >= 0.68;
    const tailFactor = isWordTail ? clamp((charPosRatio - 0.65) / 0.35, 0.3, 1.0) : 0;
    const endCompressMult = isWordTail
      ? clamp(1.0 - tailFactor * clamp(dna.wordEndCompression * (0.75 + entropy * 0.55), 0.18, 0.32), 0.68, 0.84)
      : 1.0;

    // Biến thiên kích thước lớn hơn (±14%) chống đều kiểu font in
    const sv = clamp(dna.sizeVariance ?? 0.14, 0.04, 0.22);
    const xScale = dna.bowlAspectRatio * endCompressMult * (1 + (rng() - 0.5) * (sv * 1.35 + mess * 0.14));
    const xHScale = dna.xHeightRatio * (1 + (rng() - 0.5) * (sv * 1.45 + mess * 0.12));
    const ascScale = dna.ascenderRatio * (1 + (rng() - 0.5) * (sv * 1.35 + mess * 0.16));
    const descScale = dna.descenderRatio * (1 + (rng() - 0.5) * (sv * 1.35 + mess * 0.16));

    // v222: Mở khóa slantJitterDeg lên ±6.5° chạy theo 1D Simplex Noise (cụm 3–4 chữ mượt tự nhiên!)
    const unlockedJitter = clamp(Number(dna.slantJitterDeg || 3.8), 0, 6.5);
    const clusterNoise = simplex1D(globalCharIndex * 0.32, (Number(wordCtx?.lineSeed || 1337) + 17) >>> 0);
    const microSlantNoise = (rng() - 0.5) * 0.45;
    const charSlantDeg = clamp(dna.slantDeg + (clusterNoise * 0.78 + microSlantNoise * 0.22) * unlockedJitter, -28, 38);
    const slantRad = (charSlantDeg * Math.PI) / 180;
    const shearK = Math.tan(slantRad);
    const charVertOffset = (rng() - 0.5) * (0.022 + mess * 0.056) + simplex1D(globalCharIndex * 0.24, 911) * 0.018 * (0.5 + entropy);
    const jitterAmp = 0.014 + dna.angularity * 0.008 + mess * 0.026 + entropy * 0.012;
    const quirks = dna.glyphQuirks || DEFAULT_MORPHO_DNA.glyphQuirks;
    const lf = dna.letterForms || DEFAULT_LETTER_FORMS;
    const lowerBase = baseKey.toLowerCase();
    const detachHooks = dna.cursiveConnectionProb < 0.35 || dna.archetype === 'print_sharp';
    const isClosedBowlChar = lowerBase === 'o' || lowerBase === 'a' || lowerBase === 'e' || lowerBase === 'g' || lowerBase === 'd' || lowerBase === 'b' || lowerBase === 'p' || lowerBase === 'q';
    // Bẹp vòng kín (o, a, e, g, d) khi viết nhanh (tỷ lệ trục phụ 0.35..0.65 lúc v cao ở cuối từ)
    const loopSquashY = (isClosedBowlChar && (isWordTail || strokeVelocity > 1.22))
      ? clamp(1.0 - (dna.loopCollapseRate || 0.42) * (0.45 + tailFactor * 0.55) * (0.65 + rng() * 0.55), 0.38, 0.88)
      : 1.0;
    const overshootAmt = (charIndex === wordLength - 1 && strokeVelocity > 1.25)
      ? clamp((dna.strokeOvershoot || 0.14) * (strokeVelocity - 1.0) * (0.7 + rng() * 0.6), 0.03, 0.28)
      : 0;

    const transformPoint = (p, centerW, ptIdx, strokeLen) => {
      let x = p.x;
      let y = p.y;

      // 1. Kiểu vòng khuyết trên (`h, l, b, k, f` chữ thường — KHÔNG bóp nét trên của chữ in hoa H, T, V, K!) và dưới (`g, y, j`)
      if (p.role === 'asc' && !dec.isUpper && (lowerBase === 'b' || lowerBase === 'h' || lowerBase === 'k' || lowerBase === 'l' || lowerBase === 'f')) {
        if (dna.ascLoopStyle === 'collapsed_stick' || lf.b_h_k_l === 'single_stick') {
          x = centerW * 0.28 + (x - centerW * 0.28) * 0.12;
        } else if (dna.ascLoopStyle === 'narrow_loop' || lf.b_h_k_l === 'narrow_loop') {
          x = centerW * 0.34 + (x - centerW * 0.34) * 0.56;
        } else {
          const loopExpand = 0.85 + dna.loopRoundness * 0.52 + (quirks.fTallLoop && lowerBase === 'f' ? 0.16 : 0);
          x = centerW * 0.34 + (x - centerW * 0.34) * loopExpand;
        }
      } else if (p.role === 'desc') {
        if (dna.descLoopStyle === 'straight_hook' || lf.g_y_p_q === 'straight_slash') {
          x = centerW * 0.58 + (x - centerW * 0.58) * 0.18;
        } else if (dna.descLoopStyle === 'narrow_loop' || lf.g_y_p_q === 'open_j_hook') {
          x = centerW * 0.54 + (x - centerW * 0.54) * 0.56;
        } else {
          const dExpand = 0.85 + dna.loopRoundness * 0.50 + (quirks.gLongTail && (lowerBase === 'g' || lowerBase === 'y') ? 0.18 : 0);
          x = centerW * 0.54 + (x - centerW * 0.54) * dExpand;
        }
      }

      // 1B. Thói quen chữ cái theo `letterForms` (`t_d`, `a`, `o`, `capsStyle`)
      if (p.role === 'cross' && (lowerBase === 't' || lowerBase === 'd')) {
        if (lf.t_d === 'long_right_flick' || dna.tBarStyle === 'high_sweeping') {
          y -= 0.04;
          if (ptIdx === strokeLen - 1) { x += 0.22 + mess * 0.12; y -= 0.03; }
        } else if (lf.t_d === 'slashed' || dna.tBarStyle === 'slashed') {
          if (ptIdx === 0) y += 0.05;
          if (ptIdx === strokeLen - 1) { x += 0.18; y -= 0.07; }
        }
      }
      if ((lf.a === 'one_story_open' || quirks.aOpenTop) && lowerBase === 'a' && ptIdx === 0) {
        x += 0.05; y += 0.04;
      }
      if ((lf.o === 'open_top_gap' || quirks.oUnclosed) && lowerBase === 'o' && ptIdx === strokeLen - 1) {
        x -= 0.07; y -= 0.04;
      }
      if (dec.isUpper) {
        if (lf.capsStyle === 'cursive') {
          if (ptIdx === 0) { x -= 0.05; y += 0.04; }
          if (ptIdx === strokeLen - 1) { x += 0.06 + dna.exitFlourishLen * 0.45; y -= 0.03; }
        } else if (lf.capsStyle === 'sharp_print') {
          // Chữ hoa sắc gọn, không hất đuôi mềm
          if (p.role === 'exit') x -= 0.03;
        }
      }

      // 2. Co giãn chiều cao theo 3 vùng quanh đường cơ sở (`baseline = 0.72`) + bẹp vòng kín khi viết nhanh
      if (y < CANONICAL_METRICS.xTop) {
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

      // 3. Điểm vào / điểm ra nối nét + nét vẩy thừa cuối từ khi vận tốc v > 1.25 (strokeOvershoot)
      if (!detachHooks && (p.role === 'entry' || p.role === 'exit')) {
        y = clamp(y + dna.entryExitSlope, 0.42, 0.78);
        if (p.role === 'exit' && (dna.exitFlourishLen > 0.02 || overshootAmt > 0)) {
          x += dna.exitFlourishLen * 0.45 + overshootAmt;
          y -= dna.exitFlourishLen * 0.12 + overshootAmt * 0.25;
        }
      } else if (overshootAmt > 0 && ptIdx === strokeLen - 1 && !dec.isUpper) {
        x += overshootAmt * 0.75;
        y -= overshootAmt * 0.18;
      }

      // 4. v221 FIX HÌNH HỌC: Áp ma trận trượt nghiêng trên hệ chuẩn hóa 1:1 TRƯỚC khi co giãn chiều ngang `xScale`!
      const xSheared = x - (y - baseY) * shearK;
      x = xSheared * xScale;
      x += (rng() - 0.5) * jitterAmp;
      y += charVertOffset + (rng() - 0.5) * jitterAmp;
      return { x, y: clamp(y, -0.14, 1.16) };
    };

    const rawStrokes = def.strokes.map((st) => {
      if (!detachHooks) return st;
      // Cắt bỏ hoàn toàn điểm móc nối (`entry` / `exit`) khi viết chữ in tách nét (`connectionRate < 0.35`)
      const stripped = st.filter((p) => p.role !== 'entry' && p.role !== 'exit');
      return stripped.length >= 2 ? stripped : st;
    });
    if (dec.shape || dec.tone) {
      const diac = buildDiacriticStrokes(def, dec.shape, dec.tone, dec.isUpper, dna);
      for (let i = 0; i < diac.length; i += 1) rawStrokes.push(diac[i]);
    }

    const finalStrokes = rawStrokes.map((st) => {
      const morphed = st.map((p, idx) => transformPoint(p, def.w, idx, st.length));
      return smoothStrokeCatmullRom(morphed, dna.angularity);
    });

    const primaryStroke = finalStrokes[0] || [];
    const entryPt = !detachHooks && def.entry && primaryStroke.length
      ? { x: primaryStroke[0].x, y: primaryStroke[0].y }
      : null;
    const exitPt = !detachHooks && def.exit && primaryStroke.length
      ? { x: primaryStroke[primaryStroke.length - 1].x, y: primaryStroke[primaryStroke.length - 1].y }
      : null;
    const advanceWidth = Math.max(0.18, def.w * xScale * dna.letterSpacingScale);

    return {
      char: ch,
      archetype: dna.archetype,
      strokes: finalStrokes,
      entryAnchor: entryPt,
      exitAnchor: exitPt,
      advanceWidth,
      baselineNorm: CANONICAL_METRICS.baseline,
      charSlantDeg,
      xScaleApplied: xScale,
      strokeVelocity,
      isCanonical: true,
      isParametric: true,
    };
  }

  /**
   * v221: Hợp nhất `morphoDNA` 2 tầng (`macro` + `letterForms`) — JSON Gemini Vision v4 luôn ưu tiên cao nhất!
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
    const mergedMacro = {
      ...(cleanEmp.macro || {}),
      ...(cleanAi.macro || {}),
    };
    const mergedLetterForms = {
      ...(cleanEmp.letterForms || {}),
      ...(cleanAi.letterForms || {}),
    };
    const mergedQuirks = {
      ...DEFAULT_MORPHO_DNA.glyphQuirks,
      ...(cleanEmp.glyphQuirks || {}),
      ...(cleanAi.glyphQuirks || {}),
    };
    return normalizeMorphoDNA({
      ...cleanEmp,
      ...cleanAi,
      ...(Object.keys(mergedMacro).length ? { macro: mergedMacro } : {}),
      ...(Object.keys(mergedLetterForms).length ? { letterForms: mergedLetterForms } : {}),
      glyphQuirks: mergedQuirks,
    });
  }

  const api = Object.freeze({
    CANONICAL_METRICS,
    ARCHETYPE_PRESETS,
    DEFAULT_LETTER_FORMS,
    DEFAULT_MORPHO_DNA,
    BASE_GLYPHS,
    simplex1D,
    inferArchetypeFromMetrics,
    resolveAllographDef,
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
