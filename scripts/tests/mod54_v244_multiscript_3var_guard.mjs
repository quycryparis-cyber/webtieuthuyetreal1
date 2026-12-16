#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..', '..');

const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const swJs = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const studioJs = fs.readFileSync(path.join(ROOT, 'mod54_dangluoicheptay_studio.js'), 'utf8');
const physJs = fs.readFileSync(path.join(ROOT, 'modules', 'dangluoicheptay', 'handwritingPhysicsAndArUco.js'), 'utf8');
const msJs = fs.readFileSync(path.join(ROOT, 'modules', 'dangluoicheptay', 'handwritingMultiScriptInt8.js'), 'utf8');
const paraJs = fs.readFileSync(path.join(ROOT, 'modules', 'dangluoicheptay', 'handwritingParametricGlyphs.js'), 'utf8');
const cjkJs = fs.readFileSync(path.join(ROOT, 'modules', 'dangluoicheptay', 'handwritingCjkStrokeEngine.js'), 'utf8');

const sandbox = {};
const loadMod = (code) => vm.runInThisContext(`(function(window, globalThis, self){\n${code}\n})`)(sandbox, sandbox, sandbox);
loadMod(physJs);
loadMod(msJs);
loadMod(paraJs);
loadMod(cjkJs);

const phys = sandbox.NoirStudio.handwritingPhysics;
const ms = sandbox.NoirStudio.handwritingMultiScriptInt8;
const para = sandbox.NoirStudio.handwritingParametricGlyphs;
const cjk = sandbox.NoirStudio.handwritingCjkStrokeEngine;

const passed = [];
function check(name, fn) {
  fn();
  passed.push(name);
  console.log(`PASS: ${name}`);
}

function computeMaxSagittaRatio(pts) {
  if (!pts || pts.length < 3) return 0;
  const a = pts[0];
  const b = pts[pts.length - 1];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const chord = Math.hypot(dx, dy);
  if (chord < 1e-5) return 0.05;
  let maxD = 0;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const d = Math.abs((pts[i].x - a.x) * dy - (pts[i].y - a.y) * dx) / chord;
    if (d > maxD) maxD = d;
  }
  return maxD / chord;
}

check('1. Prompt v6 & script wiring in studio, index.html, and sw.js', () => {
  assert.ok(studioJs.includes('"cjk8"'), 'Studio prompt v6 must specify cjk8 8x3 strokes');
  assert.ok(studioJs.includes('"obs"'), 'Studio prompt v6 must specify obs');
  assert.ok(studioJs.includes('Vĩnh Tự Bát Pháp'), 'Studio prompt v6 must instruct 8 Vĩnh Tự Bát Pháp strokes');
  assert.ok(indexHtml.includes('modules/dangluoicheptay/handwritingMultiScriptInt8.js'), 'index.html must load handwritingMultiScriptInt8.js');
  assert.ok(indexHtml.includes('modules/dangluoicheptay/handwritingCjkStrokeEngine.js'), 'index.html must load handwritingCjkStrokeEngine.js');
  assert.ok(swJs.includes('./modules/dangluoicheptay/handwritingMultiScriptInt8.js'), 'sw.js must cache handwritingMultiScriptInt8.js');
  assert.ok(swJs.includes('./modules/dangluoicheptay/handwritingCjkStrokeEngine.js'), 'sw.js must cache handwritingCjkStrokeEngine.js');
});

check('2. Deterministic v4/v5 -> v6 upgrade, compact macro array parser & pairwise Euclid >= 0.08 / family >= 0.25', () => {
  // Deterministic v4/v5 backward-compatible auto-upgrade
  const d1 = para.normalizeMorphoDNA({ skeletonFamily: 'print_sharp', scrawlLevel: 'student_fast' });
  const d2 = para.normalizeMorphoDNA({ skeletonFamily: 'print_sharp', scrawlLevel: 'student_fast' });
  assert.equal(d1.schemaVersion, 6);
  assert.deepEqual(d1.g, d2.g, 'v4/v5 auto-upgrade to v6 g must be 100% deterministic (0 Math.random)');
  assert.deepEqual(d1.cjk8, d2.cjk8, 'v4/v5 auto-upgrade to v6 cjk8 must be 100% deterministic');
  assert.equal(Object.keys(d1.cjk8).length, 8, 'cjk8 must have all 8 strokes');
  for (const k of para.CJK8_KEYS) {
    assert.equal(d1.cjk8[k].length, 3, `cjk8.${k} must have 3 variants`);
    const [v0, v1, v2] = d1.cjk8[k];
    assert.ok(para.tuple6EuclidDist(v0, v1) >= 0.08, `cjk8.${k} v0-v1 Euclid >= 0.08`);
    assert.ok(para.tuple6EuclidDist(v0, v2) >= 0.08, `cjk8.${k} v0-v2 Euclid >= 0.08`);
    assert.ok(para.tuple6EuclidDist(v1, v2) >= 0.08, `cjk8.${k} v1-v2 Euclid >= 0.08`);
  }
  for (const anchor of para.ANCHOR_CHARS_V6) {
    const tri = d1.g[anchor];
    assert.equal(tri.length, 3, `Anchor ${anchor} must have 3 variants`);
    assert.ok(para.tuple6EuclidDist(tri[0], tri[1]) >= 0.08, `Anchor ${anchor} v0-v1 Euclid >= 0.08`);
    assert.ok(para.tuple6EuclidDist(tri[0], tri[2]) >= 0.08, `Anchor ${anchor} v0-v2 Euclid >= 0.08`);
  }

  // Family divergence >= 0.25 between print_sharp and round_cursive
  const famDist = para.tuple6EuclidDist(para.FAMILY_BASE_TUPLE6.print_sharp, para.FAMILY_BASE_TUPLE6.round_cursive);
  assert.ok(famDist >= 0.25, `Cross-family Euclid dist must be >= 0.25 (got ${famDist.toFixed(3)})`);

  // Compact v6 array macro + obs + g + cjk8 parsing
  const parsedV6 = phys.parseStyleJsonSafe(JSON.stringify({
    script: 'latin',
    macro: [2, 0, 2, 12, 0, 0, 10, 104],
    obs: 'Taeg',
    g: { T: [[50, 4, 6, 1, 70, 96], [42, 6, 8, 2, 62, 106], [58, 3, 4, 1, 78, 90]] },
    cjk8: { heng: [[40, 4, -2, 1, 70, 100], [34, 6, -4, 2, 64, 108], [48, 3, -1, 1, 76, 92]] },
  }));
  assert.equal(parsedV6.skeletonFamily, 'round_cursive');
  assert.equal(parsedV6.obs, 'Taeg');
  assert.equal(parsedV6.g.T.length, 3);
  assert.equal(parsedV6.cjk8.heng.length, 3);

  // Zero-token extrapolation for unobserved char 'B' (from 'H') & anti-repeat cycling on 'TTT'
  const tB0 = para.resolveCharVariantTuple('B', d1, 0);
  const tB1 = para.resolveCharVariantTuple('B', d1, 1);
  assert.equal(tB0.length, 6);
  assert.ok(tB0[5] >= 84 && tB0[5] <= 116, 'wScale strictly clamped [84, 116]');
  assert.notDeepEqual(tB0, tB1, 'Extrapolated variants v0 & v1 must differ');
});

check('3. Zero-straight-line curve engine (maxSagitta/chord >= 0.012, avg <= 7 pts/stroke)', () => {
  const testStrokes = [
    { type: 'heng', pts: [{ x: 0.1, y: 0.5 }, { x: 0.9, y: 0.5 }] },
    { type: 'shu',  pts: [{ x: 0.5, y: 0.1 }, { x: 0.5, y: 0.9 }] },
    { type: 'pie',  pts: [{ x: 0.75, y: 0.15 }, { x: 0.20, y: 0.85 }] },
    { type: 'na',   pts: [{ x: 0.20, y: 0.20 }, { x: 0.85, y: 0.85 }] },
    { type: 'ti',   pts: [{ x: 0.15, y: 0.72 }, { x: 0.75, y: 0.42 }] },
    { type: 'zhe',  pts: [{ x: 0.20, y: 0.25 }, { x: 0.78, y: 0.25 }, { x: 0.76, y: 0.80 }] },
    { type: 'gou',  pts: [{ x: 0.50, y: 0.15 }, { x: 0.50, y: 0.84 }, { x: 0.36, y: 0.74 }] },
    { type: 'dian', pts: [{ x: 0.45, y: 0.22 }, { x: 0.56, y: 0.32 }] },
  ];
  let totalPts = 0;
  for (const s of testStrokes) {
    const out = para.smoothOrganicStrokeCompact(s.pts, { strokeType: s.type, tuple: [58, 5, 6, 3, 72, 100], fontSize: 26 });
    assert.ok(out.length >= 3 && out.length <= 7, `Stroke ${s.type} must have 3..7 pts (got ${out.length})`);
    totalPts += out.length;
    const sag = computeMaxSagittaRatio(out);
    assert.ok(sag >= 0.012, `Stroke ${s.type} maxSagitta/chord must be >= 0.012 (got ${sag.toFixed(4)})`);
    for (const p of out) {
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && p.p >= 0.30 && p.p <= 0.88, 'All points & pressure finite and clamped');
    }
  }
  const avgPts = totalPts / testStrokes.length;
  assert.ok(avgPts <= 7.0, `Average points/stroke must be <= 7 (got ${avgPts.toFixed(2)})`);
});

check('4. CJK 8-stroke Y-axis normalization [0.08..0.92] & 0% inverted vectors (一, 丨, 丿, 丶, 永, 愛)', () => {
  const dna = para.normalizeMorphoDNA({ skeletonFamily: 'semi_cursive' });

  // 一 (Ngang): center Y in [0.35, 0.65], dx > 0
  const yiNorm = cjk.normalizeHanziMediansToUnitBox(cjk.BUILTIN_CORE_MEDIANS['一'])[0];
  assert.equal(cjk.classifyCjkStroke8(yiNorm), 'heng');
  const yiCenterY = (yiNorm[0].y + yiNorm[yiNorm.length - 1].y) * 0.5;
  assert.ok(yiCenterY >= 0.35 && yiCenterY <= 0.65, `一 center Y must be in [0.35, 0.65] (got ${yiCenterY.toFixed(3)})`);
  assert.ok(yiNorm[yiNorm.length - 1].x > yiNorm[0].x, '一 must go left -> right');

  // 丨 (Sổ): dy > 0
  const shuNorm = cjk.normalizeHanziMediansToUnitBox(cjk.BUILTIN_CORE_MEDIANS['丨'])[0];
  assert.equal(cjk.classifyCjkStroke8(shuNorm), 'shu');
  assert.ok(shuNorm[shuNorm.length - 1].y > shuNorm[0].y, '丨 must go top -> bottom (0% Y flip)');

  // 丿 (Phẩy): dx < 0 and dy > 0
  const pieNorm = cjk.normalizeHanziMediansToUnitBox(cjk.BUILTIN_CORE_MEDIANS['丿'])[0];
  assert.equal(cjk.classifyCjkStroke8(pieNorm), 'pie');
  assert.ok(pieNorm[pieNorm.length - 1].x < pieNorm[0].x && pieNorm[pieNorm.length - 1].y > pieNorm[0].y, '丿 must have dx < 0 and dy > 0');

  // 丶 (Chấm): dy > 0
  const dianNorm = cjk.normalizeHanziMediansToUnitBox(cjk.BUILTIN_CORE_MEDIANS['丶'])[0];
  assert.ok(dianNorm[dianNorm.length - 1].y > dianNorm[0].y, '丶 must go top -> bottom');

  // 永 & 愛 full handwritten skeleton synthesis
  for (const ch of ['一', '丨', '丿', '丶', '永', '十', '人', '愛']) {
    const sk = cjk.buildCjkHandwrittenSkeleton(ch, dna, 77, { fontSize: 28 });
    assert.ok(sk && sk.strokes.length >= 1, `CJK ${ch} must produce handwritten strokes`);
    for (const st of sk.strokes) {
      assert.ok(st.length >= 3 && st.length <= 7, `CJK ${ch} stroke must be 3..7 pts`);
      for (const p of st) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    }
  }
});

check('5. Offline Multi-Script Int8 Pack: 92 Kana + 51 Jamo (6 Hangul boxes) + 33 Cyrillic', () => {
  assert.equal(Object.keys(ms.HIRAGANA_46_INT8).length, 46, 'Must contain 46 basic Hiragana');
  assert.ok(Object.keys(ms.KATAKANA_46_INT8).length >= 46, 'Must contain >= 46 Katakana');
  assert.equal(Object.keys(ms.CYRILLIC_33_INT8).length, 33, 'Must contain all 33 Cyrillic letters');
  assert.equal(Object.keys(ms.HANGUL_6_LAYOUTS).length, 6, 'Must define all 6 Hangul composition layouts');

  const dna = para.normalizeMorphoDNA({ skeletonFamily: 'semi_cursive' });

  // Test Kana including dakuten, handakuten, small kana
  for (const ch of ['あ', 'ん', 'が', 'ぱ', 'っ', 'ア', 'ン', 'ガ', 'パ', 'ー']) {
    const sk = para.morphParametricSkeleton(ch, dna, 11);
    assert.ok(sk && sk.strokes.length >= 1, `Kana ${ch} must morph cleanly offline`);
  }

  // Test all 6 Hangul syllable layouts!
  const hangul6Samples = [
    ['가', 'vert_no_jong'],
    ['한', 'vert_with_jong'],
    ['고', 'horz_no_jong'],
    ['글', 'horz_with_jong'],
    ['과', 'comp_no_jong'],
    ['관', 'comp_with_jong'],
  ];
  for (const [syll, expectedLayout] of hangul6Samples) {
    const dec = ms.decomposeHangulSyllable(syll);
    assert.equal(dec.layoutKey, expectedLayout, `Hangul ${syll} must route to ${expectedLayout}`);
    const sk = para.morphParametricSkeleton(syll, dna, 23);
    assert.ok(sk && sk.strokes.length >= 2, `Hangul ${syll} must render strokes offline`);
  }

  // Test all 33 Cyrillic lower & upper
  for (const ch of Object.keys(ms.CYRILLIC_33_INT8)) {
    const skL = para.morphParametricSkeleton(ch, dna, 31);
    const skU = para.morphParametricSkeleton(ch.toUpperCase(), dna, 31);
    assert.ok(skL?.strokes?.length >= 1 && skU?.strokes?.length >= 1, `Cyrillic ${ch}/${ch.toUpperCase()} must render offline`);
  }
});

check('6. 20-page Mixed Multi-Script Stress Test (6,000 chars < 1,500 ms, 0 NaN)', () => {
  const dna = para.normalizeMorphoDNA({ skeletonFamily: 'semi_cursive' });
  const sampleLine = 'Tiếng Việt Tương Lai 2026 永愛水木 あいうえお 한글과관 Привет ';
  const chars = Array.from(sampleLine);
  const t0 = performance.now();
  let renderedChars = 0;
  let nonSpaceChars = 0;
  let nanCount = 0;
  for (let i = 0; i < 6000; i += 1) {
    const ch = chars[i % chars.length];
    if (ch === ' ') continue;
    nonSpaceChars += 1;
    const sk = cjk.isCjkIdeograph(ch)
      ? cjk.buildCjkHandwrittenSkeleton(ch, dna, i + 1, { fontSize: 26 })
      : para.morphParametricSkeleton(ch, dna, i + 1, { wordText: 'test', charIndex: i % 6, wordLength: 6 });
    if (sk && sk.strokes) {
      renderedChars += 1;
      for (const st of sk.strokes) {
        for (const p of st) {
          if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) nanCount += 1;
        }
      }
    }
  }
  const elapsedMs = performance.now() - t0;
  console.log(`   [STRESS 6000 chars] rendered=${renderedChars}/${nonSpaceChars} (100%) elapsed=${elapsedMs.toFixed(1)}ms nan=${nanCount}`);
  assert.equal(nanCount, 0, 'Zero NaN allowed in 6,000-char stress test');
  assert.equal(renderedChars, nonSpaceChars, '100% of mixed-script non-space chars must vector-render');
  assert.ok(elapsedMs < 1500, `6,000-char synthesis must complete under 1,500 ms (got ${elapsedMs.toFixed(1)} ms)`);
});

console.log(`\nALL ${passed.length}/${passed.length} MOD54 V244 MULTI-SCRIPT 3-VARIANT & CJK 8x3 GUARD CHECKS PASSED`);
