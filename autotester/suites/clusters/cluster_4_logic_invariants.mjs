/**
 * ============================================================================
 * CLUSTER 4A LOGIC INVARIANTS (mod45, mod47, mod48, mod49, mod50, mod51, mod52)
 * (autotester/suites/clusters/cluster_4_logic_invariants.mjs)
 * ============================================================================
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, '..', '..', '..');
const PICTO_RE = /\p{Extended_Pictographic}/u;

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(String(k)) ? map.get(String(k)) : null;
    },
    setItem(k, v) {
      map.set(String(k), String(v));
    },
    removeItem(k) {
      map.delete(String(k));
    },
    clear() {
      map.clear();
    },
    key(i) {
      return Array.from(map.keys())[i] ?? null;
    },
    get length() {
      return map.size;
    },
  };
}

function createFakeElement(tagName, id = '') {
  const attrs = new Map();
  const classes = new Set();
  const listeners = new Map();
  const children = [];
  const el = {
    tagName: String(tagName || 'DIV').toUpperCase(),
    id,
    innerHTML: '',
    textContent: '',
    value: '',
    style: {},
    dataset: {},
    isConnected: true,
    children,
    classList: {
      add(...xs) { xs.forEach((x) => classes.add(x)); },
      remove(...xs) { xs.forEach((x) => classes.delete(x)); },
      contains(x) { return classes.has(x); },
      toggle(x) {
        if (classes.has(x)) { classes.delete(x); return false; }
        classes.add(x); return true;
      },
    },
    setAttribute(k, v) {
      attrs.set(String(k), String(v));
      if (k === 'id') el.id = String(v);
    },
    getAttribute(k) {
      return attrs.has(String(k)) ? attrs.get(String(k)) : null;
    },
    hasAttribute(k) {
      return attrs.has(String(k));
    },
    appendChild(child) {
      if (child) children.push(child);
      return child;
    },
    remove() {
      el.isConnected = false;
    },
    addEventListener(type, fn) {
      const t = String(type);
      if (!listeners.has(t)) listeners.set(t, []);
      listeners.get(t).push(fn);
    },
    removeEventListener() {},
    dispatchEvent() { return true; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    focus() {},
    click() {},
    setSelectionRange() {},
  };
  return el;
}

function createFakeCanvas(width = 64, height = 64, fillFn = null) {
  let w = Math.max(1, Math.round(width));
  let h = Math.max(1, Math.round(height));
  // Use regular Float64 array backed pixel buffer via proxy/getter so out-of-range writes are NOT silently hidden
  let buffer = new Array(w * h * 4).fill(255);
  if (typeof fillFn === 'function') {
    fillFn(buffer, w, h);
  }
  const ctx = {
    fillStyle: '#ffffff',
    strokeStyle: '#000000',
    lineWidth: 1,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high',
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    stroke() {},
    fill() {},
    fillRect() {},
    clearRect() {},
    createImageData(cw, ch) {
      const rw = Math.max(1, Math.round(cw || w));
      const rh = Math.max(1, Math.round(ch || h));
      return { width: rw, height: rh, data: new Array(rw * rh * 4).fill(0) };
    },
    getImageData(sx = 0, sy = 0, sw = w, sh = h) {
      const rw = Math.max(1, Math.round(sw));
      const rh = Math.max(1, Math.round(sh));
      const out = new Array(rw * rh * 4).fill(0);
      for (let y = 0; y < rh; y += 1) {
        const srcY = Math.max(0, Math.min(h - 1, Math.round(sy) + y));
        for (let x = 0; x < rw; x += 1) {
          const srcX = Math.max(0, Math.min(w - 1, Math.round(sx) + x));
          const si = (srcY * w + srcX) * 4;
          const di = (y * rw + x) * 4;
          out[di] = buffer[si];
          out[di + 1] = buffer[si + 1];
          out[di + 2] = buffer[si + 2];
          out[di + 3] = buffer[si + 3];
        }
      }
      return { width: rw, height: rh, data: out };
    },
    putImageData(imgData) {
      if (!imgData || !imgData.data) return;
      buffer = Array.from(imgData.data);
    },
    drawImage(src, dx = 0, dy = 0, dw = w, dh = h) {
      if (!src || typeof src.getContext !== 'function') return;
      const sCtx = src.getContext('2d');
      const sImg = sCtx.getImageData(0, 0, src.width, src.height);
      const sw = src.width || 1;
      const sh = src.height || 1;
      const tw = Math.max(1, Math.round(dw || w));
      const th = Math.max(1, Math.round(dh || h));
      const out = new Array(w * h * 4).fill(255);
      for (let y = 0; y < th && (dy + y) < h; y += 1) {
        const sy = Math.min(sh - 1, Math.floor((y / th) * sh));
        for (let x = 0; x < tw && (dx + x) < w; x += 1) {
          const sx = Math.min(sw - 1, Math.floor((x / tw) * sw));
          const si = (sy * sw + sx) * 4;
          const di = ((dy + y) * w + (dx + x)) * 4;
          out[di] = sImg.data[si];
          out[di + 1] = sImg.data[si + 1];
          out[di + 2] = sImg.data[si + 2];
          out[di + 3] = sImg.data[si + 3];
        }
      }
      buffer = out;
    },
  };
  return {
    tagName: 'CANVAS',
    get width() { return w; },
    set width(v) {
      w = Math.max(1, Math.round(v));
      buffer = new Array(w * h * 4).fill(255);
    },
    get height() { return h; },
    set height(v) {
      h = Math.max(1, Math.round(v));
      buffer = new Array(w * h * 4).fill(255);
    },
    _getRawBuffer() { return buffer; },
    getContext() { return ctx; },
    toDataURL() { return 'data:image/png;base64,MOCK'; },
    toBlob(cb) { if (typeof cb === 'function') cb(new Blob([])); },
  };
}

function createBrowserSandbox(opts = {}) {
  const ls = createMemoryStorage();
  const ss = createMemoryStorage();
  const elementRegistry = new Map();
  const bodyEl = createFakeElement('BODY', 'mock-body');
  const headEl = createFakeElement('HEAD', 'mock-head');

  const doc = {
    readyState: 'complete',
    body: bodyEl,
    head: headEl,
    activeElement: null,
    createElement(tag) {
      if (String(tag).toLowerCase() === 'canvas') {
        return createFakeCanvas(64, 64);
      }
      return createFakeElement(tag);
    },
    getElementById(id) {
      return elementRegistry.get(String(id)) || null;
    },
    registerMockElement(id, el) {
      elementRegistry.set(String(id), el);
      return el;
    },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {},
    removeEventListener() {},
  };

  const sandbox = {
    window: null,
    globalThis: null,
    document: doc,
    navigator: {
      userAgent: opts.userAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      deviceMemory: opts.deviceMemory ?? 8,
      hardwareConcurrency: 8,
    },
    location: {
      protocol: 'https:',
      hostname: 'webtieuthuyetdang.id.vn',
      origin: 'https://webtieuthuyetdang.id.vn',
      pathname: '/',
      search: '',
    },
    localStorage: ls,
    sessionStorage: ss,
    performance: {
      now: () => Date.now(),
      memory: { usedJSHeapSize: 64 * 1024 * 1024 },
    },
    CustomEvent: class CustomEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
      }
    },
    dispatchEvent() { return true; },
    addEventListener() {},
    removeEventListener() {},
    _capturedBlobs: [],
    URL: {
      createObjectURL(blob) {
        sandbox._capturedBlobs.push(blob);
        return `blob:mock/${sandbox._capturedBlobs.length}`;
      },
      revokeObjectURL() {},
    },
    URLSearchParams,
    TextEncoder: globalThis.TextEncoder,
    TextDecoder: globalThis.TextDecoder,
    Uint8Array,
    Uint32Array,
    Float32Array,
    Float64Array,
    Int32Array,
    Array,
    Math,
    Date,
    JSON,
    Map,
    Set,
    Promise,
    Blob: globalThis.Blob,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  return sandbox;
}

function runScript(sandbox, rootDir, relPath) {
  const full = path.join(rootDir, relPath);
  const code = fs.readFileSync(full, 'utf8');
  vm.runInContext(code, sandbox, { filename: relPath });
  return code;
}

export async function runClusterInvariants({ rootDir = DEFAULT_ROOT } = {}) {
  const details = [];
  let passed = 0;
  let failed = 0;

  async function check(id, fn) {
    try {
      const info = await fn();
      passed += 1;
      details.push({ id, ok: true, detail: info || 'OK' });
    } catch (err) {
      failed += 1;
      details.push({ id, ok: false, error: err?.message || String(err) });
    }
  }

  // --------------------------------------------------------------------------
  // 1. CASIO FX-570 (mod45) & FINANCIAL MATH SOLVER
  // --------------------------------------------------------------------------
  await check('mod45_casio_arithmetic_eqn_matrix_and_compact_raw', () => {
    const sb = createBrowserSandbox();
    const casioSrc = runScript(sb, rootDir, 'mod45_scientific_fx570_and_desmos_graphing_calc.js');
    const calc = sb.NoirStudio?.fx570GraphCalc;
    assert.ok(calc, 'Missing NS.fx570GraphCalc');

    const rAdd = calc.evaluateExpression('2 + 3 * 4');
    assert.equal(rAdd.ok, true);
    assert.equal(Number(rAdd.decimal), 14);

    const rSin = calc.evaluateExpression('sin(30)', { angleUnit: 'DEG' });
    assert.equal(rSin.ok, true);
    assert.ok(Math.abs(Number(rSin.decimal) - 0.5) < 1e-9, `sin(30 deg) expected 0.5, got ${rSin.decimal}`);

    const rSqrt = calc.evaluateExpression('sqrt(144)');
    assert.equal(rSqrt.ok, true);
    assert.equal(Number(rSqrt.decimal), 12);

    const quad = calc.solveEquation('QUAD', [1, -5, 6]);
    assert.ok(quad && Array.isArray(quad.roots), 'QUAD solveEquation failed');
    const numRoots = quad.roots.map((x) => Number(x)).sort((a, b) => a - b);
    assert.ok(Math.abs(numRoots[0] - 2) < 1e-9 && Math.abs(numRoots[1] - 3) < 1e-9, `Unexpected roots: ${JSON.stringify(quad)}`);

    const det = calc.computeMatrix('DET', [[1, 2], [3, 4]]);
    assert.ok(Number.isFinite(det) && Math.abs(det - (-2)) < 1e-9, `DET expected -2, got ${det}`);

    assert.ok(casioSrc.includes('data-fx-chassis data-ui-density="compact-raw"'), 'Casio chassis must carry data-ui-density="compact-raw"');
    assert.ok(casioSrc.includes("setAttribute('data-ui-density', 'compact-raw')"), 'Casio modal root must carry data-ui-density="compact-raw"');
    return 'Arithmetic, trig, quadratic, matrix det, and compact-raw verified';
  });

  await check('mod45_financial_math_solver_npv_irr_blackscholes', () => {
    const sb = createBrowserSandbox();
    runScript(sb, rootDir, 'modules/casio/financialMathSolver.js');
    const fm = sb.NoirStudio?.financialMathSolver;
    assert.ok(fm, 'Missing NS.financialMathSolver');

    const cfs = [-1000, 400, 400, 400, 400];
    const npv = fm.calcNPV(0.1, [-1000, 500, 500, 500]);
    const expectedNpv = -1000 + 500 / 1.1 + 500 / (1.1 ** 2) + 500 / (1.1 ** 3);
    assert.ok(Number.isFinite(npv) && Math.abs(npv - expectedNpv) < 1e-6, `NPV mismatch: ${npv}`);

    const irr = fm.calcIRR(cfs, 0.1);
    assert.ok(Number.isFinite(irr) && irr > 0.21 && irr < 0.23, `IRR out of expected range: ${irr}`);
    const npvAtIrr = fm.calcNPV(irr, cfs);
    assert.ok(Math.abs(npvAtIrr) < 1e-7, `NPV(IRR) must equal 0, got ${npvAtIrr}`);

    const bs = fm.calcBlackScholes(100, 100, 1, 0.05, 0.2);
    assert.ok(Number.isFinite(bs.call) && bs.call > 10 && bs.call < 11, `Invalid BS call: ${bs.call}`);
    assert.ok(Number.isFinite(bs.put) && bs.put > 5 && bs.put < 6, `Invalid BS put: ${bs.put}`);
    const parityDiff = Math.abs((bs.call - bs.put) - (100 - 100 * Math.exp(-0.05)));
    assert.ok(parityDiff < 1e-6, `Put-Call parity violated: diff=${parityDiff}`);
    return `NPV=${npv.toFixed(2)}, IRR=${(irr * 100).toFixed(2)}%, BS_Call=${bs.call.toFixed(4)}`;
  });

  // --------------------------------------------------------------------------
  // 2. RAM GOVERNOR (mod47)
  // --------------------------------------------------------------------------
  await check('mod47_ram_governor_budget_available_canfit_and_release_100pct', () => {
    const sb = createBrowserSandbox({ deviceMemory: 8 });
    runScript(sb, rootDir, 'modules/core/ramGovernor.js');
    const mod47Src = fs.readFileSync(path.join(rootDir, 'mod47_performance_ram_and_lifecycle_manager.js'), 'utf8');
    const gov = sb.NoirStudio?.ramGovernor;
    assert.ok(gov, 'Missing NS.ramGovernor');

    const MB = 1024 * 1024;
    const hardCapMax = Math.ceil(((8 * 1024) / 12) * MB);
    const budget = gov.getBudgetBytes();
    assert.ok(budget > 0 && budget <= hardCapMax, `Budget ${budget} exceeds 1/12 RAM (${hardCapMax})`);

    assert.equal(gov.getUsedBytes(), 0, 'Initial usedBytes must be 0');
    assert.equal(gov.getAvailableBytes(), budget, 'Initial availableBytes must equal budget');
    assert.equal(gov.canFit(budget), true, 'canFit(budget) should be true');
    assert.equal(gov.canFit(budget + 1), false, 'canFit(budget + 1) must be false');
    assert.equal(gov.canFit(Number.POSITIVE_INFINITY), false, 'canFit(Infinity) must be false');

    const leaseBytes = 64 * MB;
    const acqOk = gov.acquire('test_lease_a', 'casio', leaseBytes);
    assert.equal(acqOk, true, 'acquire(64MB) should succeed on 8GB budget');
    assert.equal(gov.getUsedBytes(), leaseBytes, 'usedBytes must match acquired lease');
    assert.equal(gov.getAvailableBytes(), budget - leaseBytes, 'acquire must reduce availableBytes by exact leaseBytes');
    assert.equal(gov.canFit(budget - leaseBytes), true, 'canFit(remaining) must be true');
    assert.equal(gov.canFit(budget - leaseBytes + 1), false, 'canFit(remaining + 1) must be false');

    const relOk = gov.release('test_lease_a');
    assert.equal(relOk, true, 'release must return true');
    assert.equal(gov.getUsedBytes(), 0, 'usedBytes after release must return to 0');
    assert.equal(gov.getAvailableBytes(), budget, 'release must restore 100% of availableBytes');

    assert.ok(mod47Src.includes('bns-modal-header-bar'), 'mod47 file inspector modal must use .bns-modal-header-bar');
    assert.ok(mod47Src.includes('min-h-[48px]'), 'mod47 primary buttons must use min-h-[48px]');
    return `budget=${Math.round(budget / MB)}MB, acquire/release 100% exact`;
  });

  // --------------------------------------------------------------------------
  // 3. ĐẦU TƯ HÔM NAY (mod49)
  // --------------------------------------------------------------------------
  await check('mod49_invest_engines_no_nan_and_compact_raw_tables', () => {
    const sb = createBrowserSandbox();
    runScript(sb, rootDir, 'modules/invest-today/core/coreAdapters.js');
    runScript(sb, rootDir, 'modules/invest-today/engines/marketEngines.js');
    const uiSrc = fs.readFileSync(path.join(rootDir, 'modules/invest-today/ui/investUI.js'), 'utf8');
    const inv = sb.NoirInvestToday;
    assert.ok(inv?.goldEngine && inv?.realEstateEngine && inv?.stockEngine, 'Missing mod49 market engines');

    const gold = inv.goldEngine.calculateGoldMetrics({
      worldPriceUsd: 2900,
      vcbSellRate: 25500,
      sjcBuyVnd: 90_000_000,
      sjcSellVnd: 92_500_000,
      ringBuyVnd: 89_500_000,
      ringSellVnd: 91_500_000,
    });
    assert.ok(Number.isFinite(gold.rawWorldPriceVnd) && gold.rawWorldPriceVnd > 0);
    assert.ok(Number.isFinite(gold.sjc.diffRawPercent) && Number.isFinite(gold.sjc.spreadPercent));

    const stress = inv.realEstateEngine.calculateMortgageStressTest({
      propertyPriceVnd: 5_000_000_000,
      loanAmountVnd: 3_500_000_000,
      years: 20,
      grossMonthlyRentVnd: 12_000_000,
      annualRatePct: 10.5,
    });
    assert.ok(Number.isFinite(stress.current.monthlyPayment) && stress.current.monthlyPayment > 0);
    assert.ok(Number.isFinite(stress.current.dscr) && stress.stressTable.length >= 4);
    assert.ok(stress.stressTable.every((r) => Number.isFinite(r.monthlyPayment) && Number.isFinite(r.dscr)));

    const vn = inv.stockEngine.calculateVnIndexValuation({
      pe: 13.8,
      pb: 1.7,
      vnBond10yPct: 3.1,
      marginTotalTrillionVnd: 220,
      avgMarketLiquidityTrillionVnd: 18,
    });
    assert.ok(Number.isFinite(vn.earningsYieldPct) && Number.isFinite(vn.spreadVsBondPct) && Number.isFinite(vn.marginSessions));

    const forensic = inv.stockEngine.calculateForensicSuite({
      revenue: 1000,
      ebit: 180,
      ebt: 165,
      netIncome: 132,
      cfo: 150,
      totalAssets: 1200,
      equity: 700,
      totalLiabilities: 500,
      workingCapital: 220,
      retainedEarnings: 310,
      marketCap: 1800,
    });
    assert.ok(Number.isFinite(forensic.sloanPct) && Number.isFinite(forensic.altmanZ) && Number.isFinite(forensic.beneishM));

    const tech = inv.stockEngine.computeTechnicalIndicators([10, 10.5, 10.2, 10.8, 11.1, 10.9, 11.4, 11.6, 11.5, 11.9, 12.0, 12.2, 12.1, 12.5, 12.8]);
    assert.ok(Number.isFinite(tech.rsi14) && tech.rsi14 >= 0 && tech.rsi14 <= 100);

    assert.ok(uiSrc.includes('data-ui-density="compact-raw"'), 'mod49 dense numeric tables must carry data-ui-density="compact-raw"');
    return `GoldDiff=${gold.sjc.diffRawPercent.toFixed(2)}%, DSCR=${stress.current.dscr.toFixed(2)}, RSI=${tech.rsi14.toFixed(1)}`;
  });

  // --------------------------------------------------------------------------
  // 4. 30 PHÚT THÔNG THÁI (mod50)
  // --------------------------------------------------------------------------
  await check('mod50_wisdom_engine_no_nan_and_preserve_glyphs', () => {
    const sb = createBrowserSandbox();
    runScript(sb, rootDir, 'modules/twenty-min-wisdom/engines/wisdomEngine.js');
    const uiSrc = fs.readFileSync(path.join(rootDir, 'modules/twenty-min-wisdom/ui/wisdomUI.js'), 'utf8');
    const w20 = sb.NoirWisdom20;
    assert.ok(w20, 'Missing NoirWisdom20');

    const freshOk = w20.isFreshNewsItem({
      title: 'Nghiên cứu mới về kinh tế vĩ mô',
      summary: 'Tổng hợp số liệu World Bank.',
      publishedAt: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
      maxDays: 21,
    });
    assert.equal(freshOk, true);

    const cleaned = w20.cleanWisdomArticleBody('<p>Báo cáo <b>GDP</b> tăng trưởng 6.8% trong năm nay với nhiều động lực mới từ xuất khẩu và đầu tư công.</p>');
    assert.ok(cleaned.includes('GDP') && !cleaned.includes('<p>'));

    const parsed = w20.parseGeminiWisdomReply(
      '## Tổng quan\nTăng trưởng ổn định.\n```json\n{"schema":"WISDOM_30MIN_SYNC_V1","headline":"Tiêu điểm hôm nay","mental_models":[{"title":"First Principles","lesson":"Tư duy gốc rễ"}],"reading_plan_30m":[{"label":"Vĩ mô","minutes":4}]}\n```',
      { macro: {}, categoriesData: {} }
    );
    assert.ok(parsed && parsed.hasStructuredSync && parsed.syncData?.headline === 'Tiêu điểm hôm nay');

    const chartData = w20.buildDefaultChartDataFromRaw({
      macro: { countryGdpPct: 6.5, globalGdpPct: 3.1 },
      categoriesData: { macro: [{ title: 'A' }], sci: [{ title: 'B' }] },
    });
    assert.ok(chartData && typeof chartData === 'object');
    for (const v of Object.values(chartData)) {
      if (typeof v === 'number') assert.ok(Number.isFinite(v), 'Chart metric contains NaN/Infinity');
    }

    assert.ok(uiSrc.includes('data-preserve-glyphs="true"'), 'mod50 academic corpus must carry data-preserve-glyphs="true"');
    return `Wisdom parsed headline & chart metrics valid`;
  });

  // --------------------------------------------------------------------------
  // 5. HỌC NGOẠI NGỮ (mod51)
  // --------------------------------------------------------------------------
  await check('mod51_lang_learning_6lang_vocab_phonetics_and_preserve_glyphs', async () => {
    const sb = createBrowserSandbox();
    runScript(sb, rootDir, 'modules/lang-learning/data/syncedUiVocabManifest.js');
    runScript(sb, rootDir, 'modules/lang-learning/engines/langLearningEngine.js');
    const uiSrc = fs.readFileSync(path.join(rootDir, 'modules/lang-learning/ui/langLearningUI.js'), 'utf8');
    const ll = sb.NoirLangLearning;
    assert.ok(ll, 'Missing NoirLangLearning');

    const db = ll.buildWebsiteVocabDatabase();
    assert.ok(Array.isArray(db) && db.length >= 20, `Expected >=20 vocab items, got ${db?.length}`);
    const sample = db[0];
    for (const lang of ['vi', 'en', 'zh_cn', 'zh_tw', 'ko', 'ja']) {
      assert.ok(typeof sample[lang] === 'string' && sample[lang].length > 0, `Missing lang ${lang} in vocab item`);
    }

    const phonEn = ll.getPhonetic('en', 'Save document');
    const phonKo = ll.getPhonetic('ko', '저장');
    const phonJa = ll.getPhonetic('ja', '保存');
    assert.ok(phonEn && !phonEn.includes('NaN'), `Bad EN phonetic: ${phonEn}`);
    assert.ok(phonKo && !phonKo.includes('NaN'), `Bad KO phonetic: ${phonKo}`);
    assert.ok(phonJa && !phonJa.includes('NaN'), `Bad JA phonetic: ${phonJa}`);

    const tsvRes = ll.exportFlashcardsTsv({
      title: 'TestDeck',
      cards: [{ front: 'Save', frontSub: '/seɪv/', back: 'Lưu', backSub: '' }],
    });
    assert.equal(tsvRes.ok, true);
    assert.equal(tsvRes.count, 1);
    const blobText = sb._capturedBlobs.length ? await sb._capturedBlobs[sb._capturedBlobs.length - 1].text() : '';
    assert.ok(blobText.includes('Save') && blobText.includes('Lưu'), 'TSV blob missing card text');

    assert.ok(uiSrc.includes('data-preserve-glyphs="true"'), 'mod51 academic/language corpus must carry data-preserve-glyphs="true"');
    assert.ok(uiSrc.includes("state.typingFeedback.startsWith('✅')"), 'mod51 typingFeedback predicate must stay intact');
    return `VocabCount=${db.length}, 6-lang parity & phonetics verified`;
  });

  // --------------------------------------------------------------------------
  // 6. ĐĂNGSCAMMER 100% CÔNG CỤ + 0-EMOJI + TOÁN HỌC PHỐI CẢNH / LỌC BÓNG (mod52)
  // --------------------------------------------------------------------------
  await check('mod52_100pct_manifest_tools_zero_emoji_and_header_buttons', async () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'scripts/tests/tool_registry_manifest.json'), 'utf8')
    );
    const expectedIds = (manifest.dangScammerTools || []).map((t) => t.id);
    assert.ok(expectedIds.length >= 30, `Expected >=30 tools in manifest, got ${expectedIds.length}`);

    const sb = createBrowserSandbox();
    const studioBody = createFakeElement('DIV', 'mod52-studio-body');
    sb.document.registerMockElement('mod52-studio-body', studioBody);
    const dsCoreSrc = runScript(sb, rootDir, 'modules/dangscammer/scannerCoreEngine.js');
    const dsSrc = runScript(sb, rootDir, 'mod52_dangscammer_camscanner_studio.js');
    assert.ok(dsCoreSrc.length > 0);

    const ds = sb.NoirStudio?.dangScammer;
    assert.ok(ds && typeof ds.getToolGroups === 'function', 'Missing NS.dangScammer.getToolGroups');
    const groups = ds.getToolGroups();
    const groupIds = new Set(groups.map((g) => g.id));
    const tools = groups.flatMap((g) => g.tools || []);
    const toolIds = new Set(tools.map((t) => t.id));

    for (const grp of groups) {
      assert.equal(PICTO_RE.test(grp.title), false, `Group title still contains pictograph: ${grp.title}`);
      for (const t of grp.tools || []) {
        assert.equal(PICTO_RE.test(t.name), false, `Tool name still contains pictograph: ${t.name}`);
        assert.equal(PICTO_RE.test(t.icon || ''), false, `Tool icon still contains pictograph: ${t.id} -> ${t.icon}`);
      }
    }

    assert.equal(PICTO_RE.test(dsSrc), false, 'mod52_dangscammer_camscanner_studio.js must have 0 Extended_Pictographic characters');
    assert.ok(dsSrc.includes('bns-modal-header-bar'), 'mod52 studio modal must use .bns-modal-header-bar');
    assert.ok(dsSrc.includes('min-h-[48px]'), 'mod52 primary action buttons must use min-h-[48px]');

    // Verify 100% of manifest IDs have real implementation/dispatch in mod52
    for (const id of expectedIds) {
      if (groupIds.has(id)) continue;
      if (id === '__vault_files__') {
        assert.ok(dsSrc.includes("initialToolId === '__vault_files__'"), 'Missing __vault_files__ handler in openStudio');
        continue;
      }
      assert.ok(toolIds.has(id), `Manifest tool "${id}" missing from TOOL_GROUPS`);
      // Execute launchTool(id) against mock #mod52-studio-body to prove real runtime dispatch
      studioBody.innerHTML = '';
      ds.launchTool(id, { openCameraImmediately: false });
      await new Promise((r) => setTimeout(r, 0));
      assert.ok(studioBody.innerHTML.trim().length > 40, `Tool "${id}" did not render workspace HTML in launchTool`);
    }

    return `Verified 100% (${expectedIds.length}/${expectedIds.length}) DangScammer manifest entries + 0 pictographs`;
  });

  await check('mod52_perspective_homography_and_no_shadow_rgba_bounds_0_255', () => {
    const sb = createBrowserSandbox();
    runScript(sb, rootDir, 'modules/dangscammer/scannerCoreEngine.js');
    const core = sb.NoirStudio?.dangScammerCore;
    assert.ok(core && typeof core.computeInverseHomography === 'function', 'Missing computeInverseHomography');
    assert.ok(typeof core.perspectiveWarpCanvas === 'function', 'Missing perspectiveWarpCanvas');
    assert.ok(typeof core.applyScannerFilter === 'function', 'Missing applyScannerFilter');

    // 1. Verify inverse homography matrix solves skewed quad accurately
    const srcQuadPx = [
      { x: 10, y: 8 },
      { x: 56, y: 12 },
      { x: 58, y: 54 },
      { x: 6, y: 52 },
    ];
    const H = core.computeInverseHomography(64, 64, srcQuadPx);
    assert.ok(Array.isArray(H) && H.length === 9 && H.every((v) => Number.isFinite(v)), 'Invalid Homography matrix');

    const mapCorner = (u, v) => {
      const denom = H[6] * u + H[7] * v + H[8];
      return { x: (H[0] * u + H[1] * v + H[2]) / denom, y: (H[3] * u + H[4] * v + H[5]) / denom };
    };
    const tl = mapCorner(0, 0);
    const br = mapCorner(63, 63);
    assert.ok(Math.hypot(tl.x - 10, tl.y - 8) < 1e-4, `TL homography error: (${tl.x}, ${tl.y})`);
    assert.ok(Math.hypot(br.x - 58, br.y - 54) < 1e-4, `BR homography error: (${br.x}, ${br.y})`);

    // 2. Build simulated shadowed RGBA document (paper + diagonal shadow + dark ink stroke)
    const srcCanvas = createFakeCanvas(80, 80, (buf, w, h) => {
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const i = (y * w + x) * 4;
          const shadow = (x + y < w) ? 0.55 : 1.0;
          const isInk = y >= 32 && y <= 40 && x >= 20 && x <= 60;
          const base = isInk ? 35 : 235;
          buf[i] = Math.round(base * shadow);
          buf[i + 1] = Math.round(base * shadow);
          buf[i + 2] = Math.round(base * shadow);
          buf[i + 3] = 255;
        }
      }
    });

    const warped = core.perspectiveWarpCanvas(srcCanvas, [
      { x: 0.08, y: 0.08 },
      { x: 0.92, y: 0.12 },
      { x: 0.90, y: 0.92 },
      { x: 0.10, y: 0.88 },
    ], { maxDim: 320 });
    const wBuf = warped._getRawBuffer();
    assert.equal(wBuf.length, warped.width * warped.height * 4);
    for (let i = 0; i < wBuf.length; i += 1) {
      assert.ok(Number.isFinite(wBuf[i]) && wBuf[i] >= 0 && wBuf[i] <= 255, `Warp pixel out of [0..255]: ${wBuf[i]}`);
    }

    const deShadowed = core.applyScannerFilter(warped, 'no_shadow', { hd: true, useOpenCv: false });
    const fBuf = deShadowed._getRawBuffer();
    assert.equal(fBuf.length, deShadowed.width * deShadowed.height * 4);
    let minVal = 255;
    let maxVal = 0;
    for (let i = 0; i < fBuf.length; i += 1) {
      const val = fBuf[i];
      assert.ok(Number.isFinite(val) && val >= 0 && val <= 255, `Filtered pixel out of [0..255]: ${val}`);
      if (val < minVal) minVal = val;
      if (val > maxVal) maxVal = val;
    }
    assert.ok(maxVal > minVal, 'no_shadow output should retain dynamic contrast');

    return `Homography err<1e-4, warp=${warped.width}x${warped.height}, no_shadow range=[${minVal}..${maxVal}]`;
  });

  return {
    clusterId: 'cluster_4',
    total: passed + failed,
    passed,
    failed,
    details,
  };
}

export default runClusterInvariants;
