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

console.log(`MOD54_GUARD_100_PASS files=${targetFiles.length} vi134=${ALL_134_VI.length} totalChars=${TEST_CHARS.length} cases=3 strokes=${totalStrokes} points=${totalPoints} nanPoints=0`);
