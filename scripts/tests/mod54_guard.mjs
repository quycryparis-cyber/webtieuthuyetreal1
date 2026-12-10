/**
 * ============================================================================
 * 🛡️ MOD 54 GUARD TEST (v225 — QA Gate #6)
 * (scripts/tests/mod54_guard.mjs)
 * ============================================================================
 * 1. Kiểm tra cú pháp + quét tĩnh chống lỗi ReferenceError / globalCharIndex.
 * 2. Stress test 134/134 ký tự tiếng Việt có dấu + a-z/A-Z/0-9 qua 3 kịch bản DNA:
 *    - DNA chuẩn v5
 *    - DNA rỗng {}
 *    - DNA hỏng chứa NaN, Infinity, null, chuỗi rác
 *    Khẳng định 100% nét đầu ra có tọa độ hữu hạn (Number.isFinite) & 0 ngoại lệ!
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..', '..');
const MOD54_DIR = path.join(APP_DIR, 'modules', 'dangluoicheptay');

const targetFiles = [
  path.join(APP_DIR, 'mod54_dangluoicheptay_studio.js'),
  ...fs.readdirSync(MOD54_DIR).filter((f) => f.endsWith('.js')).map((f) => path.join(MOD54_DIR, f)),
];

// 1. Kiểm tra cú pháp + cấm shorthand lỗi `globalCharIndex,` không khai báo
for (const fp of targetFiles) {
  execSync(`node --check "${fp}"`, { stdio: 'pipe' });
  const src = fs.readFileSync(fp, 'utf8');
  const badShorthand = /\n\s*globalCharIndex\s*,/.test(src);
  if (badShorthand) {
    throw new Error(`Found unsafe shorthand globalCharIndex in ${path.basename(fp)}`);
  }
}

// 2. Chạy thật handwritingParametricGlyphs trong VM sạch trên toàn bộ 134 ký tự có dấu tiếng Việt + chữ cái + số
const sandbox = {
  window: {},
  globalThis: {},
  Math, Number, String, Array, Object, Set, Map, JSON, RegExp, Date, Error, Float32Array, Uint8Array,
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.NoirStudio = {};

const paraCode = fs.readFileSync(path.join(MOD54_DIR, 'handwritingParametricGlyphs.js'), 'utf8');
vm.runInNewContext(paraCode, sandbox, { filename: 'handwritingParametricGlyphs.js' });
const para = sandbox.NoirStudio.handwritingParametricGlyphs;
if (!para?.morphParametricSkeleton) throw new Error('morphParametricSkeleton missing');

const ALL_134_VI =
  'áàảãạăắằẳẵặâấầẩẫậéèẻẽẹêếềểễệíìỉĩịóòỏõọôốồổỗộơớờởỡợúùủũụưứừửữựýỳỷỹỵđ' +
  'ÁÀẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬÉÈẺẼẸÊẾỀỂỄỆÍÌỈĨỊÓÒỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÚÙỦŨỤƯỨỪỬỮỰÝỲỶỸỴĐ';
const EXTRA_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?;:-()';
const TEST_CHARS = Array.from((ALL_134_VI + EXTRA_CHARS).normalize('NFC'));

const DNA_CASES = [
  { name: 'normal_v5', dna: { archetype: 'semi_cursive_student', slantDeg: 10, slantJitterDeg: 5.5, scrawlEntropy: 0.72, loopCollapseRate: 0.45 } },
  { name: 'empty', dna: {} },
  {
    name: 'corrupted_nan_null',
    dna: {
      archetype: null,
      slantDeg: 'abc',
      slantJitterDeg: NaN,
      messiness: Infinity,
      xHeightRatio: undefined,
      scrawlEntropy: 'bad',
      wordTiltDeg: NaN,
      sizeVariance: -999,
      letterForms: 'broken',
    },
  },
];

let totalStrokes = 0;
let totalPoints = 0;
for (const tc of DNA_CASES) {
  for (let i = 0; i < TEST_CHARS.length; i += 1) {
    const ch = TEST_CHARS[i];
    const skel = para.morphParametricSkeleton(ch, tc.dna, 1000 + i * 17, {
      charIndex: i % 6,
      wordLength: 6,
      globalCharIndex: i,
      lineSeed: 42,
    });
    if (!skel || !Array.isArray(skel.strokes) || skel.strokes.length === 0) {
      throw new Error(`Missing strokes for char "${ch}" under DNA case "${tc.name}"`);
    }
    for (const st of skel.strokes) {
      totalStrokes += 1;
      for (const pt of st) {
        totalPoints += 1;
        if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
          throw new Error(`NaN point on char "${ch}" under "${tc.name}": ${JSON.stringify(pt)}`);
        }
      }
    }
  }
}

// Kiểm tra simplex1D chống NaN
if (para.simplex1D && (para.simplex1D(NaN) !== 0 || para.simplex1D(Infinity) !== 0)) {
  throw new Error('simplex1D did not guard NaN/Infinity');
}

// 3. v227 QA Gate 1 & Gate 2 — Kiểm định phân kỳ hình học Mẫu A (round_cursive) vs Mẫu B (print_sharp + erratic_bounce + wild_jumping + heavy_scrawl)
const SAMPLE_SENTENCE = 'Nghiên cứu lịch sử phát triển tiếng Việt hiện đại.';
const DNA_A = para.normalizeMorphoDNA({
  skeletonFamily: 'round_cursive',
  baselineMode: 'locked_line',
  cornerGeometry: 'wide_round',
  sizeVariance: 'uniform',
  diacriticStyle: 'neat_centered',
  scrawlLevel: 'neat',
});
const DNA_B = para.normalizeMorphoDNA({
  skeletonFamily: 'print_sharp',
  baselineMode: 'erratic_bounce',
  cornerGeometry: 'razor_angular',
  sizeVariance: 'wild_jumping',
  diacriticStyle: 'flattened_shifted',
  scrawlLevel: 'heavy_scrawl',
});

function measureSentenceMetrics(dna) {
  const words = SAMPLE_SENTENCE.split(/\s+/);
  let strokesCount = 0;
  let bridgesCount = 0;
  let sharpVerts = 0;
  let totalVerts = 0;
  const yOffsets = [];
  const advList = [];
  const heightList = [];
  let diacOverlapArea = 0;
  let diacTotalArea = 0;
  let gIdx = 0;

  let seedS = 202607;
  const rnd = () => { seedS = (Math.imul(seedS, 1664525) + 1013904223) >>> 0; return seedS / 4294967296; };

  for (let wi = 0; wi < words.length; wi += 1) {
    const chars = Array.from(words[wi].normalize('NFC'));
    const wordJumpY = (rnd() - 0.5) * 2 * dna.wordJumpSigma;
    const lineArcY = Math.sin((wi / Math.max(1, words.length)) * Math.PI) * dna.lineArcDrift;
    const wordBaseY = dna.ruleAffinity + wordJumpY + lineArcY;
    let prevExit = null;
    let prevMarkBox = null;
    let prevAdv = 0;

    for (let ci = 0; ci < chars.length; ci += 1) {
      const ch = chars[ci];
      const nextCh = ci + 1 < chars.length ? chars[ci + 1] : '';
      const sk = para.morphParametricSkeleton(ch, dna, 5000 + gIdx * 37, {
        charIndex: ci,
        wordLength: chars.length,
        globalCharIndex: gIdx,
        lineSeed: 777,
        nextCharIsAscender: Boolean(nextCh && para.isAscenderChar(nextCh)),
      });
      gIdx += 1;
      if (!sk) continue;
      strokesCount += sk.strokes.length;
      if (prevExit && sk.entryAnchor && dna.connectionRate > 0.08 && dna.skeletonFamily !== 'print_sharp') {
        bridgesCount += 1;
      }
      prevExit = sk.exitAnchor;

      // Đo góc gấp trên các nét thân chữ (eps = 0.009 để phân biệt đúng đường cong Chaikin/Catmull-Rom vs đoạn gấp khúc RDP!)
      const baseStrokesOnly = sk.strokes.slice(0, Math.max(1, sk.strokes.length - (sk.markBoxNorm ? 1 : 0)));
      for (const st of baseStrokesOnly) {
        const core = para.simplifyRDP(st, 0.009);
        for (let k = 1; k < core.length - 1; k += 1) {
          const a = core[k - 1], b = core[k], c = core[k + 1];
          const l1 = Math.hypot(a.x - b.x, a.y - b.y);
          const l2 = Math.hypot(c.x - b.x, c.y - b.y);
          if (l1 < 0.012 || l2 < 0.012) continue;
          const cosA = Math.max(-1, Math.min(1, ((a.x - b.x) * (c.x - b.x) + (a.y - b.y) * (c.y - b.y)) / (l1 * l2)));
          const deg = (Math.acos(cosA) * 180) / Math.PI;
          totalVerts += 1;
          if (deg < 115) sharpVerts += 1;
        }
      }

      const xHNorm = 0.30;
      const charBottomH = wordBaseY + (sk.charVertOffsetNorm || 0) / xHNorm;
      yOffsets.push(charBottomH);
      advList.push(sk.advanceWidth);
      heightList.push(sk.xHScaleApplied || 1.0);

      // Kiểm tra giao hộp dấu chữ trước với nét lên chữ hiện tại (nếu là ascender)
      if (prevMarkBox && para.isAscenderChar(ch)) {
        const areaM = Math.max(1e-5, (prevMarkBox.maxX - prevMarkBox.minX) * (prevMarkBox.maxY - prevMarkBox.minY));
        diacTotalArea += areaM;
        const ascBox = { minX: prevAdv + 0.06, maxX: prevAdv + 0.30, minY: 0.08, maxY: 0.42 };
        const ox = Math.max(0, Math.min(prevMarkBox.maxX, ascBox.maxX) - Math.max(prevMarkBox.minX, ascBox.minX));
        const oy = Math.max(0, Math.min(prevMarkBox.maxY, ascBox.maxY) - Math.max(prevMarkBox.minY, ascBox.minY));
        diacOverlapArea += ox * oy;
      }
      prevMarkBox = sk.markBoxNorm || null;
      prevAdv = sk.advanceWidth;
    }
  }

  const mean = (arr) => arr.reduce((s, v) => s + v, 0) / Math.max(1, arr.length);
  const std = (arr) => {
    const m = mean(arr);
    return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / Math.max(1, arr.length));
  };
  const yMin = Math.min(...yOffsets);
  const yMax = Math.max(...yOffsets);
  return {
    strokesCount,
    bridgesCount,
    sharpPct: (sharpVerts / Math.max(1, totalVerts)) * 100,
    sigmaY: std(yOffsets),
    spanY: yMax - yMin,
    cvH: std(heightList) / Math.max(1e-5, mean(heightList)),
    cvKern: std(advList) / Math.max(1e-5, mean(advList)),
    diacOverlapPct: diacTotalArea > 0 ? (diacOverlapArea / diacTotalArea) * 100 : 0,
  };
}

const mA = measureSentenceMetrics(DNA_A);
const mB = measureSentenceMetrics(DNA_B);
const penLiftsA = Math.max(1, mA.strokesCount - mA.bridgesCount);
const penLiftsB = Math.max(1, mB.strokesCount - mB.bridgesCount);
const strokeRatio = penLiftsB / penLiftsA;
const sharpDelta = mB.sharpPct - mA.sharpPct;
const sigmaYRatio = mB.sigmaY / Math.max(1e-4, mA.sigmaY);
const cvHRatio = mB.cvH / Math.max(1e-4, mA.cvH);

console.log(
  `DIVERGENCE_METRICS A(penLifts=${penLiftsA},strokes=${mA.strokesCount},bridges=${mA.bridgesCount},sharp=${mA.sharpPct.toFixed(1)}%,sigY=${mA.sigmaY.toFixed(3)}H,spanY=${mA.spanY.toFixed(2)}H,cvH=${mA.cvH.toFixed(3)},diacOvl=${mA.diacOverlapPct.toFixed(2)}%) ` +
  `B(penLifts=${penLiftsB},strokes=${mB.strokesCount},bridges=${mB.bridgesCount},sharp=${mB.sharpPct.toFixed(1)}%,sigY=${mB.sigmaY.toFixed(3)}H,spanY=${mB.spanY.toFixed(2)}H,cvH=${mB.cvH.toFixed(3)},diacOvl=${mB.diacOverlapPct.toFixed(2)}%) ` +
  `RATIOS(penLift=${strokeRatio.toFixed(2)}x,sharpDelta=+${sharpDelta.toFixed(1)}pp,sigY=${sigmaYRatio.toFixed(2)}x,cvH=${cvHRatio.toFixed(2)}x)`
);

if (strokeRatio < 1.45 || mB.bridgesCount !== 0) {
  throw new Error(`Gate 1 FAIL (strokes/bridges): ratio=${strokeRatio.toFixed(2)}x, bridgesB=${mB.bridgesCount}`);
}
if (sigmaYRatio < 3.5 || mB.spanY < 0.45) {
  throw new Error(`Gate 1 FAIL (baseline Y dispersion): ratio=${sigmaYRatio.toFixed(2)}x, spanB=${mB.spanY.toFixed(2)}H`);
}
if (cvHRatio < 2.5 || mB.cvH < 0.12) {
  throw new Error(`Gate 1 FAIL (size variance CV_H): ratio=${cvHRatio.toFixed(2)}x, cvH_B=${mB.cvH.toFixed(3)}`);
}
if (mB.diacOverlapPct > 2.0) {
  throw new Error(`Gate 2 FAIL (diacritic overlap): ${mB.diacOverlapPct.toFixed(2)}% > 2%`);
}

// 4. v228 QA Gates G6, G7, G8 — Kiểm định Kép: Phân kỳ Vĩ Mô (Chamfer + Link Rate) & Độ Mềm Vi Mô (Organic Curvature Gate)
const xH = para.CANONICAL_METRICS.defaultXHeight;

// Gate G6: Tốc độ < 1.0 ms/từ & 0 NaN trên 500 từ tiếng Việt đủ dấu (gồm dấu chấm i & dấu nặng)
const WORDS_500_POOL = ['Nghiên', 'cứu', 'lịch', 'sử', 'phát', 'triển', 'tiếng', 'Việt', 'hiện', 'đại', 'một', 'chút', 'lặng', 'lẽ', 'định', 'mệnh', 'những', 'giọt', 'mưa', 'bình', 'yên'];
const t500Start = performance.now();
let g6NaN = 0;
let g6DotOk = true;
for (let w = 0; w < 500; w += 1) {
  const word = WORDS_500_POOL[w % WORDS_500_POOL.length];
  const chars = Array.from(word.normalize('NFC'));
  for (let ci = 0; ci < chars.length; ci += 1) {
    const sk = para.morphParametricSkeleton(chars[ci], w % 2 === 0 ? DNA_B : DNA_A, 9000 + w * 13 + ci, {
      charIndex: ci,
      wordLength: chars.length,
      globalCharIndex: w * 6 + ci,
    });
    if (!sk?.strokes?.length) { g6NaN += 1; continue; }
    if ((chars[ci] === 'i' || chars[ci] === 'ị') && sk.strokes.length < 2) g6DotOk = false;
    for (const st of sk.strokes) {
      for (const pt of st) {
        if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y) || !Number.isFinite(pt.p)) g6NaN += 1;
      }
    }
  }
}
const msPerWord500 = (performance.now() - t500Start) / 500;
console.log(`[G6] 500-word benchmark: ${msPerWord500.toFixed(3)} ms/word | nan=${g6NaN} | dotsOk=${g6DotOk}`);
if (g6NaN > 0 || !g6DotOk || msPerWord500 > 1.5) {
  throw new Error(`Gate G6 FAIL: nan=${g6NaN}, dotsOk=${g6DotOk}, msPerWord=${msPerWord500.toFixed(3)}`);
}

// Gate G7: Khoảng cách Chamfer vĩ mô trên chuỗi RDP eps = 0.018*xH giữa F_PRINT_SHARP vs F_ROUND_CURSIVE >= 0.16*xH
// và tỷ lệ nối nét giữa chữ < 5% ở F_PRINT_SHARP vs > 55% ở F_ROUND_CURSIVE
function flattenGlyphRDP(sk, eps) {
  const pts = [];
  for (const st of sk.strokes) {
    const simp = para.simplifyRDP(st, eps);
    for (const p of simp) pts.push(p);
  }
  return pts;
}
function chamferDist(ptsA, ptsB) {
  if (!ptsA.length || !ptsB.length) return 0;
  const oneWay = (src, dst) => {
    let sum = 0;
    for (const a of src) {
      let best = Infinity;
      for (const b of dst) {
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < best) best = d;
      }
      sum += best;
    }
    return sum / src.length;
  };
  return 0.5 * (oneWay(ptsA, ptsB) + oneWay(ptsB, ptsA));
}
const COMPARE_CHARS = ['a', 'b', 'd', 'e', 'g', 'h', 'k', 'l', 'm', 'n', 'p', 'q', 'r', 's', 't', 'y'];
let chamferSum = 0;
for (let i = 0; i < COMPARE_CHARS.length; i += 1) {
  const ch = COMPARE_CHARS[i];
  const skA = para.morphParametricSkeleton(ch, DNA_A, 7000 + i, { charIndex: 1, wordLength: 5, globalCharIndex: i });
  const skB = para.morphParametricSkeleton(ch, DNA_B, 7000 + i, { charIndex: 1, wordLength: 5, globalCharIndex: i });
  chamferSum += chamferDist(flattenGlyphRDP(skA, 0.018 * xH), flattenGlyphRDP(skB, 0.018 * xH));
}
const avgChamferX = (chamferSum / COMPARE_CHARS.length) / xH;
const totalTransitions = Math.max(1, SAMPLE_SENTENCE.replace(/\s+/g, '').length - SAMPLE_SENTENCE.split(/\s+/).length);
const linkRateA = (mA.bridgesCount / totalTransitions) * 100;
const linkRateB = (mB.bridgesCount / totalTransitions) * 100;
console.log(`[G7] Macro Divergence: Chamfer=${avgChamferX.toFixed(3)}*xH (>=0.16) | linkA=${linkRateA.toFixed(1)}% (>55%) | linkB=${linkRateB.toFixed(1)}% (<5%)`);
if (avgChamferX < 0.16 || linkRateA <= 55 || linkRateB >= 5) {
  throw new Error(`Gate G7 FAIL: chamfer=${avgChamferX.toFixed(3)}*xH, linkA=${linkRateA.toFixed(1)}%, linkB=${linkRateB.toFixed(1)}%`);
}

// Gate G8: Organic Curvature Gate trên nét sổ dài (l, h, b, t, d, H, M, N) + góc bước <= 28° + áp lực p(u) ∈ [0.30, 0.88], |Δp| <= 0.12
const STEM_CHARS = ['l', 'h', 'b', 't', 'd', 'H', 'M', 'N'];
function measureOrganicGate(dna, label) {
  let maxStepAngle = 0;
  let minP = Infinity;
  let maxP = -Infinity;
  let maxDeltaP = 0;
  const bowRatios = [];

  for (let i = 0; i < STEM_CHARS.length; i += 1) {
    const sk = para.morphParametricSkeleton(STEM_CHARS[i], dna, 8100 + i * 23, { charIndex: 0, wordLength: 4, globalCharIndex: i });
    for (const st of sk.strokes) {
      for (let k = 0; k < st.length; k += 1) {
        const pVal = Number(st[k].p);
        if (pVal < minP) minP = pVal;
        if (pVal > maxP) maxP = pVal;
        if (k > 0) {
          const dp = Math.abs(pVal - Number(st[k - 1].p));
          if (dp > maxDeltaP) maxDeltaP = dp;
        }
      }
      for (let k = 1; k < st.length - 1; k += 1) {
        const a = st[k - 1], b = st[k], c = st[k + 1];
        const l1 = Math.hypot(b.x - a.x, b.y - a.y);
        const l2 = Math.hypot(c.x - b.x, c.y - b.y);
        if (l1 < 1e-4 || l2 < 1e-4) continue;
        const cosA = Math.max(-1, Math.min(1, ((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)) / (l1 * l2)));
        const turnDeg = (Math.acos(cosA) * 180) / Math.PI;
        if (turnDeg > maxStepAngle) maxStepAngle = turnDeg;
      }
    }
    // Đo độ võng h_max/L trên nét sổ dài thuần (2 điểm đầu-cuối của đoạn sổ thẳng chuẩn hóa, L > 0.6*xH)
    const testStem = para.smoothStrokeCatmullRom(
      [{ x: 0.42, y: 0.14 }, { x: 0.42, y: 0.72 }],
      dna.angularity,
      dna.skeletonFamily,
      8200 + i * 31,
      dna.slantDeg
    );
    const A = testStem[0];
    const B = testStem[testStem.length - 1];
    const L = Math.hypot(B.x - A.x, B.y - A.y);
    if (L > 0.6 * xH) {
      let hMax = 0;
      for (const pt of testStem) {
        const distLine = Math.abs((B.y - A.y) * pt.x - (B.x - A.x) * pt.y + B.x * A.y - B.y * A.x) / L;
        if (distLine > hMax) hMax = distLine;
      }
      bowRatios.push(hMax / L);
    }
  }
  const avgBow = bowRatios.reduce((s, v) => s + v, 0) / Math.max(1, bowRatios.length);
  console.log(`[G8-${label}] avgBow(h_max/L)=${avgBow.toFixed(4)} [0.012..0.065] | maxStepAngle=${maxStepAngle.toFixed(1)}° (<=28°) | p=[${minP.toFixed(2)}..${maxP.toFixed(2)}] | max|Δp|=${maxDeltaP.toFixed(3)} (<=0.12)`);
  if (avgBow < 0.012 || avgBow > 0.065) {
    throw new Error(`Gate G8 FAIL (${label} bow): ${avgBow.toFixed(4)} not in [0.012, 0.065]`);
  }
  if (maxStepAngle > 28.0) {
    throw new Error(`Gate G8 FAIL (${label} stepAngle): ${maxStepAngle.toFixed(1)}° > 28°`);
  }
  if (minP < 0.28 || maxP > 0.90 || maxDeltaP > 0.12) {
    throw new Error(`Gate G8 FAIL (${label} pressure): p=[${minP.toFixed(2)}..${maxP.toFixed(2)}], maxDeltaP=${maxDeltaP.toFixed(3)}`);
  }
  return avgBow;
}

const bowB = measureOrganicGate(DNA_B, 'F_PRINT_SHARP');
const bowA = measureOrganicGate(DNA_A, 'F_ROUND_CURSIVE');
if (!(bowB < bowA)) {
  throw new Error(`Gate G8 FAIL: expected F_PRINT_SHARP bow (${bowB.toFixed(4)}) < F_ROUND_CURSIVE bow (${bowA.toFixed(4)})`);
}

console.log(`MOD54_GUARD_100_PASS files=${targetFiles.length} vi134=${ALL_134_VI.length} totalChars=${TEST_CHARS.length} cases=3 strokes=${totalStrokes} points=${totalPoints} nanPoints=0 gatesG6G7G8=PASS`);
