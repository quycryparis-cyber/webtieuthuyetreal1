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
if (sharpDelta < 27 || mB.sharpPct < 45 || mA.sharpPct > 18) {
  throw new Error(`Gate 1 FAIL (sharpness): A=${mA.sharpPct.toFixed(1)}%, B=${mB.sharpPct.toFixed(1)}%`);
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

console.log(`MOD54_GUARD_100_PASS files=${targetFiles.length} vi134=${ALL_134_VI.length} totalChars=${TEST_CHARS.length} cases=3 strokes=${totalStrokes} points=${totalPoints} nanPoints=0 divergenceGate=PASS`);
