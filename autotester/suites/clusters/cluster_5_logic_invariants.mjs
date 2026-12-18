import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const PICTO_RE =
  /(?:\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?)*)|[\u{1F1E6}-\u{1F1FF}]{2}/gu;

function listCluster5JsFiles(rootDir) {
  const roots = [
    'mod53_smart_translator_studio.js',
    'mod54_dangluoicheptay_studio.js',
    'mod55_giongdang_voice_studio.js',
    'mod56_paint_studio.js',
  ];
  const subdirs = ['modules/dangluoicheptay', 'modules/giongdang', 'modules/paint'];
  const all = [...roots];
  for (const dir of subdirs) {
    const absDir = path.join(rootDir, dir);
    if (!fs.existsSync(absDir)) continue;
    for (const entry of fs.readdirSync(absDir)) {
      if (entry.endsWith('.js')) {
        all.push(`${dir}/${entry}`);
      }
    }
  }
  return all;
}

function createHeadlessDomSandbox(urlHref = 'https://webtieuthuyetdang.id.vn/') {
  const parsedUrl = new URL(urlHref);
  const lsMap = new Map();
  const noop = () => {};

  const makeDummyEl = (tag = 'div', id = '') => ({
    tagName: String(tag || 'div').toUpperCase(),
    id,
    value: '',
    textContent: '',
    innerHTML: '',
    style: {},
    dataset: {},
    children: [],
    classList: {
      add: noop,
      remove: noop,
      toggle: noop,
      contains: () => false,
    },
    setAttribute: noop,
    getAttribute: () => null,
    hasAttribute: () => false,
    removeAttribute: noop,
    addEventListener: noop,
    removeEventListener: noop,
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    insertBefore(child) {
      this.children.push(child);
      return child;
    },
    remove: noop,
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    click: noop,
    focus: noop,
    scrollIntoView: noop,
    getBoundingClientRect: () => ({ x: 0, y: 0, width: 320, height: 48, top: 0, left: 0, right: 320, bottom: 48 }),
  });

  const sandbox = {
    NoirStudio: {
      constants: { EVENTS: {} },
      bus: { on: noop, emit: noop, off: noop },
      utils: {
        escapeHtml: (s) =>
          String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;'),
        showToast: noop,
      },
      uiUtils: {
        escapeHtml: (s) =>
          String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;'),
        showToast: noop,
      },
      registerModule: noop,
    },
    localStorage: {
      getItem: (k) => (lsMap.has(k) ? lsMap.get(k) : null),
      setItem: (k, v) => lsMap.set(k, String(v)),
      removeItem: (k) => lsMap.delete(k),
      key: (i) => Array.from(lsMap.keys())[i] || null,
      get length() {
        return lsMap.size;
      },
    },
    sessionStorage: {
      getItem: () => null,
      setItem: noop,
      removeItem: noop,
    },
    document: {
      readyState: 'complete',
      title: 'Bi Novel Studio',
      body: makeDummyEl('body', 'body'),
      head: makeDummyEl('head', 'head'),
      documentElement: makeDummyEl('html', 'html'),
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: (tag) => makeDummyEl(tag),
      addEventListener: noop,
      removeEventListener: noop,
    },
    navigator: {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) BiNovelCluster5VM',
      language: 'vi-VN',
      deviceMemory: 8,
      hardwareConcurrency: 8,
      clipboard: { writeText: async () => {} },
    },
    location: {
      protocol: parsedUrl.protocol,
      hostname: parsedUrl.hostname,
      host: parsedUrl.host,
      origin: parsedUrl.origin,
      pathname: parsedUrl.pathname,
      search: parsedUrl.search,
      hash: parsedUrl.hash,
      href: parsedUrl.href,
    },
    history: { replaceState: noop, pushState: noop },
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    Blob,
    Uint8Array,
    Uint8ClampedArray,
    Int8Array,
    Int16Array,
    Int32Array,
    Uint16Array,
    Uint32Array,
    Float32Array,
    Float64Array,
    ArrayBuffer,
    DataView,
    Math,
    Date,
    JSON,
    Map,
    Set,
    WeakMap,
    WeakSet,
    Promise,
    RegExp,
    Error,
    TypeError,
    RangeError,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Symbol,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    atob: (b64) => Buffer.from(b64, 'base64').toString('binary'),
    btoa: (bin) => Buffer.from(bin, 'binary').toString('base64'),
    performance: globalThis.performance,
    console,
    setTimeout: (fn) => {
      // Do not keep event loop alive on boot timers
      const t = setTimeout(fn, 50);
      t.unref?.();
      return t;
    },
    clearTimeout,
    setInterval: () => ({ unref: noop }),
    clearInterval: noop,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: noop,
    CustomEvent: class CustomEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
      }
    },
    dispatchEvent: noop,
    addEventListener: noop,
    removeEventListener: noop,
  };

  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  return sandbox;
}

/**
 * Deterministic RGBA Pixel-Buffer 2D Canvas Mock for Mod 56 Paint logic verification
 */
function createPixelBufferCanvasFactory() {
  class PixelImageData {
    constructor(dataOrWidth, widthOrHeight, maybeHeight) {
      if (typeof dataOrWidth === 'number') {
        this.width = Math.max(1, Math.floor(dataOrWidth));
        this.height = Math.max(1, Math.floor(widthOrHeight));
        this.data = new Uint8ClampedArray(this.width * this.height * 4);
      } else {
        this.data = new Uint8ClampedArray(dataOrWidth);
        this.width = Math.max(1, Math.floor(widthOrHeight));
        this.height = Math.max(1, Math.floor(maybeHeight));
      }
    }
  }

  function parseHexRgba(hex) {
    const c = String(hex || '#000000').trim();
    if (c.startsWith('#')) {
      const h = c.slice(1);
      const full =
        h.length === 3
          ? h
              .split('')
              .map((ch) => ch + ch)
              .join('')
          : h.padEnd(6, '0');
      const n = parseInt(full.slice(0, 6), 16) || 0;
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
    }
    return [0, 0, 0, 255];
  }

  function createMockCanvas(initW = 32, initH = 32) {
    let _w = Math.max(0, Math.floor(initW));
    let _h = Math.max(0, Math.floor(initH));
    let _buf = new Uint8ClampedArray(Math.max(0, _w * _h * 4));

    const ctx = {
      fillStyle: '#000000',
      strokeStyle: '#000000',
      globalAlpha: 1.0,
      globalCompositeOperation: 'source-over',
      lineWidth: 1,
      save() {},
      restore() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() {},
      translate() {},
      scale() {},
      rotate() {},
      clearRect(x, y, rw, rh) {
        if (_w <= 0 || _h <= 0) return;
        const x0 = Math.max(0, Math.floor(x));
        const y0 = Math.max(0, Math.floor(y));
        const x1 = Math.min(_w, Math.ceil(x + rw));
        const y1 = Math.min(_h, Math.ceil(y + rh));
        for (let py = y0; py < y1; py += 1) {
          for (let px = x0; px < x1; px += 1) {
            const o = (py * _w + px) * 4;
            _buf[o] = 0;
            _buf[o + 1] = 0;
            _buf[o + 2] = 0;
            _buf[o + 3] = 0;
          }
        }
      },
      fillRect(x, y, rw, rh) {
        if (_w <= 0 || _h <= 0) return;
        const [r, g, b, a] = parseHexRgba(this.fillStyle);
        const x0 = Math.max(0, Math.floor(x));
        const y0 = Math.max(0, Math.floor(y));
        const x1 = Math.min(_w, Math.ceil(x + rw));
        const y1 = Math.min(_h, Math.ceil(y + rh));
        for (let py = y0; py < y1; py += 1) {
          for (let px = x0; px < x1; px += 1) {
            const o = (py * _w + px) * 4;
            _buf[o] = r;
            _buf[o + 1] = g;
            _buf[o + 2] = b;
            _buf[o + 3] = a;
          }
        }
      },
      getImageData(sx, sy, sw, sh) {
        const w = Math.max(1, Math.floor(sw));
        const h = Math.max(1, Math.floor(sh));
        const out = new PixelImageData(w, h);
        const x0 = Math.floor(sx);
        const y0 = Math.floor(sy);
        for (let j = 0; j < h; j += 1) {
          const srcY = y0 + j;
          if (srcY < 0 || srcY >= _h) continue;
          for (let i = 0; i < w; i += 1) {
            const srcX = x0 + i;
            if (srcX < 0 || srcX >= _w) continue;
            const sOff = (srcY * _w + srcX) * 4;
            const dOff = (j * w + i) * 4;
            out.data[dOff] = _buf[sOff];
            out.data[dOff + 1] = _buf[sOff + 1];
            out.data[dOff + 2] = _buf[sOff + 2];
            out.data[dOff + 3] = _buf[sOff + 3];
          }
        }
        return out;
      },
      putImageData(imgData, dx, dy) {
        if (!imgData || _w <= 0 || _h <= 0) return;
        const x0 = Math.floor(dx);
        const y0 = Math.floor(dy);
        for (let j = 0; j < imgData.height; j += 1) {
          const dstY = y0 + j;
          if (dstY < 0 || dstY >= _h) continue;
          for (let i = 0; i < imgData.width; i += 1) {
            const dstX = x0 + i;
            if (dstX < 0 || dstX >= _w) continue;
            const sOff = (j * imgData.width + i) * 4;
            const dOff = (dstY * _w + dstX) * 4;
            _buf[dOff] = imgData.data[sOff];
            _buf[dOff + 1] = imgData.data[sOff + 1];
            _buf[dOff + 2] = imgData.data[sOff + 2];
            _buf[dOff + 3] = imgData.data[sOff + 3];
          }
        }
      },
      drawImage(srcCanvas, dx = 0, dy = 0) {
        if (!srcCanvas || typeof srcCanvas.getContext !== 'function') return;
        const sctx = srcCanvas.getContext('2d');
        const snap = sctx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);
        this.putImageData(snap, dx, dy);
      },
    };

    return {
      tagName: 'CANVAS',
      style: {},
      get width() {
        return _w;
      },
      set width(v) {
        _w = Math.max(0, Math.floor(Number(v) || 0));
        _buf = new Uint8ClampedArray(Math.max(0, _w * _h * 4));
      },
      get height() {
        return _h;
      },
      set height(v) {
        _h = Math.max(0, Math.floor(Number(v) || 0));
        _buf = new Uint8ClampedArray(Math.max(0, _w * _h * 4));
      },
      getContext: () => ctx,
      toBlob(cb) {
        cb(new Blob([_buf], { type: 'image/png' }));
      },
    };
  }

  return { PixelImageData, createMockCanvas };
}

export async function runClusterInvariants({ rootDir = process.cwd() } = {}) {
  const details = [];
  let passed = 0;
  let failed = 0;

  async function check(name, fn) {
    try {
      const note = await fn();
      passed += 1;
      details.push({ name, ok: true, ...(note ? { note: String(note) } : {}) });
    } catch (err) {
      failed += 1;
      details.push({ name, ok: false, error: String(err?.stack || err?.message || err) });
    }
  }

  // 1. All 46 Cluster 4B JS files compile cleanly in node:vm & contain 0 non-comment UI pictographs
  await check('cluster5_all_files_vm_compile_and_zero_ui_pictographs', () => {
    const relFiles = listCluster5JsFiles(rootDir);
    if (relFiles.length < 40) {
      throw new Error(`Expected >= 40 Cluster 4B JS files, found ${relFiles.length}`);
    }
    for (const rel of relFiles) {
      const abs = path.join(rootDir, rel);
      const src = fs.readFileSync(abs, 'utf8');
      new vm.Script(src, { filename: rel });

      const lines = src.split(/\r?\n/);
      let inBlock = false;
      for (let i = 0; i < lines.length; i += 1) {
        const t = lines[i].trim();
        if (inBlock) {
          if (t.includes('*/')) inBlock = false;
          continue;
        }
        if (t.startsWith('/*')) {
          if (!t.includes('*/')) inBlock = true;
          continue;
        }
        if (t.startsWith('//') || t.startsWith('*')) continue;
        PICTO_RE.lastIndex = 0;
        const m = lines[i].match(PICTO_RE);
        if (m && m.length > 0) {
          throw new Error(`Decorative pictograph found in ${rel}:L${i + 1} -> ${m.join(' ')}`);
        }
      }
    }
    return `${relFiles.length}/${relFiles.length} files VM-compiled with 0 UI pictographs`;
  });

  // 2. Mod 53 (Smart Translator): lossless sentence-first & word-safe chunk splitting + data-preserve-glyphs
  await check('mod53_chunk_splitter_lossless_sentence_and_word_boundaries', () => {
    const mod53Src = fs.readFileSync(path.join(rootDir, 'mod53_smart_translator_studio.js'), 'utf8');
    if (!mod53Src.includes('data-preserve-glyphs="true"')) {
      throw new Error('mod53 missing data-preserve-glyphs="true" on translation surfaces');
    }
    if (!mod53Src.includes('bns-modal-header-bar') || !mod53Src.includes('min-h-[48px]')) {
      throw new Error('mod53 missing centered .bns-modal-header-bar or min-h-[48px] action buttons');
    }

    const sb = createHeadlessDomSandbox();
    vm.runInNewContext(mod53Src, sb, { filename: 'mod53_smart_translator_studio.js' });
    const splitFn = sb.NoirStudio?.smartTranslator?.splitTextIntoSafeChunks;
    if (typeof splitFn !== 'function') {
      throw new Error('NoirStudio.smartTranslator.splitTextIntoSafeChunks is not exported');
    }

    // (a) >13,000-char multilingual novel passage (Vietnamese + English quoted dialogue + CJK/Japanese)
    const unitParagraph = [
      'Đêm mưa rơi trắng xóa trên mái ngói cổ kính của kinh thành Thăng Long, ánh đèn dầu hắt bóng dài lên bức tường đá rêu phong.',
      '“Remember this promise, even if tomorrow the entire sky collapses upon our shoulders!” nàng khẽ thì thầm rồi quay lưng bước đi.',
      '夜風が静かに吹き抜け、遠い鐘の音が心に響いた。萬物皆有裂痕，那是光照進來的地方！',
      'Chàng trai đứng lặng hồi lâu giữa ngã tư vắng lặng, bàn tay siết chặt cuốn nhật ký đã sờn góc mà không nói thêm một lời nào nữa.',
    ].join(' ');
    const bigNovel = Array.from({ length: 30 }, (_, idx) => `Chương ${idx + 1}. ${unitParagraph}`).join('\n\n');
    const maxLen = 1100;
    const chunks = splitFn(bigNovel, maxLen);

    if (chunks.length < 12) {
      throw new Error(`Expected >= 12 chunks for ${bigNovel.length} chars, got ${chunks.length}`);
    }
    if (chunks.join('') !== bigNovel) {
      throw new Error('splitTextIntoSafeChunks failed 100% lossless content round-trip (chunks.join("") !== bigNovel)');
    }
    for (let i = 0; i < chunks.length; i += 1) {
      if (chunks[i].length > maxLen) {
        throw new Error(`Chunk #${i} exceeded maxLen (${chunks[i].length} > ${maxLen})`);
      }
      if (i < chunks.length - 1) {
        const trimmedEnd = chunks[i].trimEnd();
        if (!/[.!?…。！？"”」』\n]$/.test(trimmedEnd)) {
          throw new Error(`Chunk #${i} did not break at sentence/newline boundary: "...${trimmedEnd.slice(-32)}"`);
        }
      }
    }

    // (b) Giant 4,200-char single run-on sentence without periods -> must break at clause/whitespace with 0 mid-word cuts
    const runOnClause = Array.from(
      { length: 95 },
      (_, k) => `nhánh sông lấp lánh ánh trăng bạc thứ ${k + 1}, nối liền những cánh đồng lúa chín vàng bất tận`
    ).join(', ');
    const clauseChunks = splitFn(runOnClause, 850);
    if (clauseChunks.join('') !== runOnClause) {
      throw new Error('Run-on clause splitter lost characters on round-trip');
    }
    for (let i = 0; i < clauseChunks.length - 1; i += 1) {
      const leftTail = clauseChunks[i].slice(-1);
      const rightHead = clauseChunks[i + 1].slice(0, 1);
      if (/[A-Za-zÀ-ỹ0-9]/.test(leftTail) && /[A-Za-zÀ-ỹ0-9]/.test(rightHead)) {
        throw new Error(`Mid-word truncation detected between chunk #${i} ("...${clauseChunks[i].slice(-15)}") and #${i + 1} ("${clauseChunks[i + 1].slice(0, 15)}...")`);
      }
    }
    return `novelChars=${bigNovel.length} -> ${chunks.length} lossless sentence chunks; 0 mid-word cuts`;
  });

  // 3. Mod 54 (ĐăngLườiChépTay v6): deterministic v4/v5 -> v6 MorphoDNA upgrade, MultiScript 0-NaN, family divergence & compact-raw stage
  await check('mod54_morpho_dna_v6_multiscript_zero_nan_and_family_divergence', () => {
    const mod54Src = fs.readFileSync(path.join(rootDir, 'mod54_dangluoicheptay_studio.js'), 'utf8');
    if (!mod54Src.includes('id="mod54-preview-stage" data-ui-density="compact-raw"')) {
      throw new Error('mod54 missing data-ui-density="compact-raw" on #mod54-preview-stage');
    }
    if (!mod54Src.includes('bns-modal-header-bar') || !mod54Src.includes('min-h-[48px]')) {
      throw new Error('mod54 missing .bns-modal-header-bar or min-h-[48px] CTA');
    }

    const sb = createHeadlessDomSandbox();
    const load54 = (rel) =>
      vm.runInNewContext(fs.readFileSync(path.join(rootDir, rel), 'utf8'), sb, { filename: rel });
    load54('modules/dangluoicheptay/handwritingPhysicsAndArUco.js');
    load54('modules/dangluoicheptay/handwritingMultiScriptInt8.js');
    load54('modules/dangluoicheptay/handwritingParametricGlyphs.js');
    load54('modules/dangluoicheptay/handwritingCjkStrokeEngine.js');

    const phys = sb.NoirStudio.handwritingPhysics;
    const ms = sb.NoirStudio.handwritingMultiScriptInt8;
    const para = sb.NoirStudio.handwritingParametricGlyphs;
    const cjk = sb.NoirStudio.handwritingCjkStrokeEngine;

    // Deterministic v4/v5 -> v6 upgrade (macro + obs + g + cjk8 x 3 variants)
    const sharpA = para.normalizeMorphoDNA({ skeletonFamily: 'print_sharp', scrawlLevel: 'neat_exam' });
    const sharpB = para.normalizeMorphoDNA({ skeletonFamily: 'print_sharp', scrawlLevel: 'neat_exam' });
    const roundCursive = para.normalizeMorphoDNA({ skeletonFamily: 'round_cursive', scrawlLevel: 'student_fast' });

    if (sharpA.schemaVersion !== 6 || JSON.stringify(sharpA) !== JSON.stringify(sharpB)) {
      throw new Error('normalizeMorphoDNA v4/v5 -> v6 upgrade is not deterministic schemaVersion=6');
    }
    for (const k of para.CJK8_KEYS) {
      const tri = sharpA.cjk8[k];
      if (!Array.isArray(tri) || tri.length !== 3) throw new Error(`Missing 3 variants for cjk8.${k}`);
      if (para.tuple6EuclidDist(tri[0], tri[1]) < 0.08 || para.tuple6EuclidDist(tri[1], tri[2]) < 0.08) {
        throw new Error(`cjk8.${k} variants failed pairwise Euclid >= 0.08`);
      }
    }
    for (const anchor of para.ANCHOR_CHARS_V6) {
      const tri = sharpA.g[anchor];
      if (!Array.isArray(tri) || tri.length !== 3) throw new Error(`Missing 3 variants for anchor ${anchor}`);
      if (para.tuple6EuclidDist(tri[0], tri[1]) < 0.08) {
        throw new Error(`Anchor ${anchor} variants failed pairwise Euclid >= 0.08`);
      }
    }

    // Compact v6 JSON parser check
    const parsedV6 = phys.parseStyleJsonSafe(
      JSON.stringify({
        script: 'latin',
        macro: [2, 1, 2, 11, 0, 0, 8, 102],
        obs: 'Thg',
        g: { T: [[48, 4, 6, 1, 70, 98], [40, 6, 8, 2, 62, 106], [56, 3, 4, 1, 78, 92]] },
        cjk8: { heng: [[40, 4, -2, 1, 70, 100], [34, 6, -4, 2, 64, 108], [48, 3, -1, 1, 76, 92]] },
      })
    );
    if (parsedV6.skeletonFamily !== 'round_cursive' || parsedV6.obs !== 'Thg' || parsedV6.g.T.length !== 3) {
      throw new Error('parseStyleJsonSafe failed compact v6 macro+obs+g+cjk8 contract');
    }

    // Multi-script rendering: Vietnamese diacritics + Kana + Hangul (6 box types) + Cyrillic + CJK -> 0 NaN/Infinity
    const multiScriptSample = 'Tiếng Việt Đắk Lắk ễợử あいうがぱアイウガパ 가한고글과관 ПриветЁж 永愛水木';
    let renderedGlyphs = 0;
    let totalPoints = 0;
    for (const ch of Array.from(multiScriptSample)) {
      if (ch === ' ') continue;
      const isHan = /[\u4E00-\u9FFF]/.test(ch);
      const sk = isHan
        ? cjk.buildCjkHandwrittenSkeleton(ch, roundCursive, 42, { fontSize: 28 })
        : para.morphParametricSkeleton(ch, roundCursive, 42);
      if (!sk || !Array.isArray(sk.strokes) || sk.strokes.length === 0) {
        throw new Error(`Empty stroke skeleton for glyph "${ch}"`);
      }
      renderedGlyphs += 1;
      for (const st of sk.strokes) {
        for (const pt of st) {
          if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
            throw new Error(`NaN/Infinity coordinate detected in glyph "${ch}"`);
          }
          if (pt.p !== undefined && !Number.isFinite(pt.p)) {
            throw new Error(`NaN/Infinity pressure detected in glyph "${ch}"`);
          }
          totalPoints += 1;
        }
      }
    }
    if (Object.keys(ms.HANGUL_6_LAYOUTS).length !== 6) {
      throw new Error('HANGUL_6_LAYOUTS must have all 6 syllable box types');
    }

    // Geometric divergence between print_sharp and round_cursive
    const baseFamDist = para.tuple6EuclidDist(
      para.FAMILY_BASE_TUPLE6.print_sharp,
      para.FAMILY_BASE_TUPLE6.round_cursive
    );
    if (baseFamDist < 0.25) {
      throw new Error(`print_sharp vs round_cursive base Euclid dist < 0.25 (${baseFamDist})`);
    }
    let coordDeltaSum = 0;
    let comparedPts = 0;
    for (const ch of ['T', 'h', 'a', 'g', 'm']) {
      const skSharp = para.morphParametricSkeleton(ch, sharpA, 17);
      const skRound = para.morphParametricSkeleton(ch, roundCursive, 17);
      const nSt = Math.min(skSharp.strokes.length, skRound.strokes.length);
      for (let s = 0; s < nSt; s += 1) {
        const nP = Math.min(skSharp.strokes[s].length, skRound.strokes[s].length);
        for (let p = 0; p < nP; p += 1) {
          coordDeltaSum += Math.hypot(
            skSharp.strokes[s][p].x - skRound.strokes[s][p].x,
            skSharp.strokes[s][p].y - skRound.strokes[s][p].y
          );
          comparedPts += 1;
        }
      }
    }
    const meanCoordDivergence = coordDeltaSum / Math.max(1, comparedPts);
    if (!(meanCoordDivergence >= 0.015)) {
      throw new Error(`Insufficient rendered glyph divergence between print_sharp and round_cursive (${meanCoordDivergence})`);
    }
    return `glyphs=${renderedGlyphs}, pts=${totalPoints} (0 NaN), famDist=${baseFamDist.toFixed(3)}, glyphDelta=${meanCoordDivergence.toFixed(4)}`;
  });

  // 4. Mod 55 (Pure DSP NCC-WSOLA): finite Float32Array & [-1, 1] amplitude bounds across stretch/speed ratios
  await check('mod55_pure_dsp_ncc_wsola_finite_bounds_across_speeds', () => {
    const sb = createHeadlessDomSandbox();
    const dspSrc = fs.readFileSync(path.join(rootDir, 'modules/giongdang/giongDangPureDsp.js'), 'utf8');
    vm.runInNewContext(dspSrc, sb, { filename: 'giongDangPureDsp.js' });
    const dsp = sb.NoirStudio?.giongDangPureDsp;
    if (!dsp || typeof dsp.timeStretchWsola !== 'function') {
      throw new Error('giongDangPureDsp.timeStretchWsola missing');
    }

    const sr = 24000;
    const durSec = 0.85;
    const N = Math.round(sr * durSec);
    const speech = new Float32Array(N);
    for (let i = 0; i < N; i += 1) {
      const t = i / sr;
      // Rising-falling tonal F0 contour (145 Hz -> 190 Hz) + 3 speech formants
      const phase = 2 * Math.PI * (145 * t + 22 * t * t);
      const env = Math.sin(Math.PI * Math.min(1, t / durSec)) * 0.55;
      speech[i] =
        env *
        (0.62 * Math.sin(phase) +
          0.24 * Math.sin(2 * phase + 0.3) +
          0.14 * Math.sin(3.5 * phase - 0.2));
    }

    const lengths = {};
    for (const sf of [0.72, 1.0, 1.42]) {
      const rawStretched = dsp.timeStretchWsola(speech, sr, sf);
      const mastered = dsp.normalizeLoudnessClamped(rawStretched, sr);
      if (!(mastered instanceof sb.Float32Array) && !(mastered instanceof Float32Array)) {
        throw new Error(`WSOLA output at sf=${sf} is not Float32Array`);
      }
      if (mastered.length < 512) {
        throw new Error(`WSOLA output too short at sf=${sf}: ${mastered.length}`);
      }
      for (let i = 0; i < mastered.length; i += 1) {
        const v = mastered[i];
        if (!Number.isFinite(v)) {
          throw new Error(`NaN/Infinity sample at sf=${sf}, index=${i}`);
        }
        if (v < -1.0 || v > 1.0) {
          throw new Error(`Sample out of [-1, 1] bounds at sf=${sf}, index=${i}: ${v}`);
        }
      }
      lengths[sf] = mastered.length;
    }

    if (!(lengths[0.72] < lengths[1.0] && lengths[1.0] < lengths[1.42])) {
      throw new Error(`WSOLA stretch lengths not monotonic: ${JSON.stringify(lengths)}`);
    }

    // Also verify single-pass pitch+tempo WSOLA (+2.5 st, 1.25x tempo)
    const singlePass = dsp.normalizeLoudnessClamped(
      dsp.pitchAndTempoWsolaSinglePass(speech, sr, 2.5, 1.25),
      sr
    );
    for (let i = 0; i < singlePass.length; i += 1) {
      const v = singlePass[i];
      if (!Number.isFinite(v) || v < -1.0 || v > 1.0) {
        throw new Error(`Single-pass WSOLA invalid sample at ${i}: ${v}`);
      }
    }
    return `WSOLA lengths=[${lengths[0.72]}, ${lengths[1.0]}, ${lengths[1.42]}], 0 NaN, 100% within [-1, 1]`;
  });

  // 5. Mod 55 (Code-Switch Splitter & 2,000-word Sentence-Safe Script Splitter)
  await check('mod55_code_switch_6lang_and_2000w_sentence_safe_chunker', () => {
    const sb = createHeadlessDomSandbox();
    for (const rel of [
      'modules/giongdang/giongDangCodeSwitchSplitter.js',
      'modules/giongdang/giongDangLanguagePicker.js',
      'modules/giongdang/giongDangAiScriptAssistant.js',
    ]) {
      vm.runInNewContext(fs.readFileSync(path.join(rootDir, rel), 'utf8'), sb, { filename: rel });
    }

    const cs = sb.NoirStudio.giongDangCodeSwitch;
    const ai = sb.NoirStudio.giongDangAiScript;
    if (!cs?.splitMixedLanguageSpans || !ai?.splitIntoSentenceSafeParts) {
      throw new Error('Missing giongDangCodeSwitch or giongDangAiScript exports');
    }

    const mixedSentence =
      'Hôm nay mình mở cloud voice studio engine để nghe thử câu 桜の花が咲く và 안녕하세요 친구 cùng 这本书真好看 nhé!';
    const spans = cs.splitMixedLanguageSpans(mixedSentence, 'vi', { keepSimpleEnInVi: true });
    const detectedLangs = new Set(spans.map((s) => s.lang));
    for (const expectedLang of ['vi', 'en', 'ja', 'ko', 'zh-CN']) {
      if (!detectedLangs.has(expectedLang)) {
        throw new Error(
          `Code-switch splitter missed "${expectedLang}" in spans: ${JSON.stringify(spans)}`
        );
      }
    }
    // Single common loanword ("app") stays inside 'vi' span so Vietnamese TTS reads seamlessly
    const loanwordSpans = cs.splitMixedLanguageSpans('Mình vừa mở app đọc truyện buổi tối rất êm.', 'vi', {
      keepSimpleEnInVi: true,
    });
    if (loanwordSpans.length !== 1 || loanwordSpans[0].lang !== 'vi') {
      throw new Error(`Expected single vi span for simple loanword, got ${JSON.stringify(loanwordSpans)}`);
    }

    // 2,000-word sentence-safe splitter on ~6,300-word Vietnamese novel text
    const sentence21Words =
      'Ánh hoàng hôn đỏ rực buông xuống mặt hồ phẳng lặng khiến đàn chim nhạn vội vã sải cánh bay về phương nam.';
    const paragraph = Array.from({ length: 10 }, (_, idx) =>
      idx === 4
        ? '“Chờ ta thêm một mùa trăng nữa thôi, nhất định ta sẽ trở về bình an!” chàng khẽ nói.'
        : sentence21Words
    ).join(' ');
    const multiThousandChapter = Array.from({ length: 30 }, () => paragraph).join('\n\n');
    const totalWords = ai.countWordsMultilingual(multiThousandChapter, 'vi');
    const parts = ai.splitIntoSentenceSafeParts(multiThousandChapter, 'vi', { targetUnits: 2000 });

    if (totalWords < 5500 || parts.length < 3) {
      throw new Error(`Expected >= 5500 words & >= 3 parts, got words=${totalWords}, parts=${parts.length}`);
    }
    const sumPartWords = parts.reduce((acc, p) => acc + p.origWords, 0);
    if (sumPartWords !== totalWords) {
      throw new Error(`2,000-word splitter lost words (${sumPartWords} !== ${totalWords})`);
    }
    for (let i = 0; i < parts.length; i += 1) {
      const txt = parts[i].rawText.trim();
      if (!/[.!?…]$|[.!?…]["”」』]$/.test(txt)) {
        throw new Error(`Part #${i + 1} did not end strictly on sentence punctuation: "...${txt.slice(-30)}"`);
      }
      if (i > 0 && !parts[i].anchorText) {
        throw new Error(`Part #${i + 1} missing 2-sentence overlap anchorText`);
      }
    }
    return `langs=${Array.from(detectedLangs).join(',')}; ${totalWords} words -> ${parts.length} sentence-safe parts (0% loss)`;
  });

  // 6. Mod 55 (Dynamic QR Bridge URL via runtimeOriginConfig + Colab .ipynb preserved)
  await check('mod55_qr_bridge_dynamic_runtime_origin_and_colab_preserved', () => {
    const mod55Src = fs.readFileSync(path.join(rootDir, 'mod55_giongdang_voice_studio.js'), 'utf8');
    if (mod55Src.includes('quycryparis-cyber.github.io/webtieuthuyetreal1/?gd_bridge')) {
      throw new Error('mod55 still contains hardcoded github.io/?gd_bridge URL');
    }
    if (!mod55Src.includes('NS.runtimeOriginConfig?.getAppBaseUrl?.()')) {
      throw new Error('mod55 missing dynamic NS.runtimeOriginConfig?.getAppBaseUrl?.() lookup');
    }
    const colabMatches =
      mod55Src.match(
        /https:\/\/colab\.research\.google\.com\/github\/quycryparis-cyber\/webtieuthuyetreal1\/blob\/main\/scripts\/giong-dang-server\/GiongDang_Colab_GPU_Free\.ipynb/g
      ) || [];
    if (colabMatches.length < 2) {
      throw new Error(`mod55 must preserve Google Colab .ipynb GitHub URLs (found ${colabMatches.length})`);
    }

    const originSrc = fs.readFileSync(
      path.join(rootDir, 'modules/system/runtimeOriginConfig.js'),
      'utf8'
    );

    // Case A: Primary custom domain
    const sbPrimary = createHeadlessDomSandbox('https://webtieuthuyetdang.id.vn/');
    vm.runInNewContext(originSrc, sbPrimary, { filename: 'runtimeOriginConfig.js' });
    vm.runInNewContext(mod55Src, sbPrimary, { filename: 'mod55_giongdang_voice_studio.js' });
    const qrPrimary = sbPrimary.NoirStudio.giongDang.buildQrBridgeDeepLinkUrl(
      'https://gpu-demo.trycloudflare.com',
      '482910'
    );
    if (
      !qrPrimary.startsWith(
        'https://webtieuthuyetdang.id.vn/?gd_bridge=https%3A%2F%2Fgpu-demo.trycloudflare.com&gd_pin=482910'
      )
    ) {
      throw new Error(`Unexpected primary QR bridge URL: ${qrPrimary}`);
    }

    // Case B: Legacy GitHub Pages subpath mirror
    const sbMirror = createHeadlessDomSandbox(
      'https://quycryparis-cyber.github.io/webtieuthuyetreal1/index.html'
    );
    vm.runInNewContext(originSrc, sbMirror, { filename: 'runtimeOriginConfig.js' });
    vm.runInNewContext(mod55Src, sbMirror, { filename: 'mod55_giongdang_voice_studio.js' });
    const qrMirror = sbMirror.NoirStudio.giongDang.buildQrBridgeDeepLinkUrl(
      'https://gpu-demo.trycloudflare.com',
      ''
    );
    if (
      qrMirror !==
      'https://quycryparis-cyber.github.io/webtieuthuyetreal1/?gd_bridge=https%3A%2F%2Fgpu-demo.trycloudflare.com'
    ) {
      throw new Error(`Unexpected mirror QR bridge URL: ${qrMirror}`);
    }
    return `QR bridge adapts dynamically (primary + mirror) & preserves ${colabMatches.length} Colab .ipynb links`;
  });

  // 7. Mod 56 (Paint Studio): multi-layer management, closed-barrier Flood Fill (0 leak), Undo/Redo pixel exactness & compact-raw guard
  await check('mod56_paint_multilayer_floodfill_closed_barrier_and_undo_redo_pixels', async () => {
    const mod56Src = fs.readFileSync(path.join(rootDir, 'mod56_paint_studio.js'), 'utf8');
    const paintUiSrc = fs.readFileSync(path.join(rootDir, 'modules/paint/paintUI.js'), 'utf8');
    if (
      !(
        mod56Src.includes("setAttribute('data-ui-density', 'compact-raw')") ||
        mod56Src.includes('data-ui-density="compact-raw"')
      ) ||
      !paintUiSrc.includes('id="m56-topbar" data-ui-density="compact-raw"')
    ) {
      throw new Error('mod56 / paintUI missing data-ui-density="compact-raw" protection');
    }

    const sb = createHeadlessDomSandbox();
    const { PixelImageData, createMockCanvas } = createPixelBufferCanvasFactory();
    sb.ImageData = PixelImageData;
    const origCreateEl = sb.document.createElement;
    sb.document.createElement = (tag) =>
      String(tag).toLowerCase() === 'canvas' ? createMockCanvas(32, 32) : origCreateEl(tag);

    for (const rel of [
      'modules/paint/paintI18n.js',
      'modules/paint/paintState.js',
      'modules/paint/paintLayers.js',
      'modules/paint/paintTools.js',
      'modules/paint/paintHistory.js',
    ]) {
      vm.runInNewContext(fs.readFileSync(path.join(rootDir, rel), 'utf8'), sb, { filename: rel });
    }

    const Paint = sb.NoirStudio.paintModules;
    const state = new Paint.stateUtils.PaintStateStore();
    state.width = 24;
    state.height = 24;
    const layerMgr = new Paint.layers.PaintLayerManager(state);
    const history = new Paint.history.PaintHistoryStack(32);

    // (a) Multi-layer lifecycle invariants
    const baseLayer = layerMgr.initFresh(24, 24);
    if (layerMgr.layers.length !== 1 || layerMgr.deleteLayer(baseLayer.id).ok !== false) {
      throw new Error('PaintLayerManager must start with 1 layer and forbid deleting the last layer');
    }
    const addRes = layerMgr.addLayer('Lineart', true, { isReference: true });
    if (!addRes.ok || layerMgr.layers.length !== 2) {
      throw new Error('PaintLayerManager.addLayer failed');
    }
    const dupRes = layerMgr.duplicateLayer(addRes.layer.id);
    if (!dupRes.ok || layerMgr.layers.length !== 3) {
      throw new Error('PaintLayerManager.duplicateLayer failed');
    }
    if (!layerMgr.moveLayer(dupRes.layer.id, -1) || layerMgr.layers[1].id !== dupRes.layer.id) {
      throw new Error('PaintLayerManager.moveLayer reorder failed');
    }
    if (!layerMgr.deleteLayer(dupRes.layer.id).ok || layerMgr.layers.length !== 2) {
      throw new Error('PaintLayerManager.deleteLayer failed when >1 layers exist');
    }

    // (b) Flood Fill inside closed boundary (vertical black barrier wall at x = 12) + Undo/Redo exact pixel restoration
    const targetLayer = baseLayer;
    const ctx = targetLayer.canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 24, 24);
    // Draw airtight 1px vertical barrier wall from y=0..23 at x=12
    ctx.fillStyle = '#000000';
    ctx.fillRect(12, 0, 1, 24);

    const beforeSnap = ctx.getImageData(0, 0, 24, 24);
    const beforeCopy = new Uint8ClampedArray(beforeSnap.data);

    const workImg = ctx.getImageData(0, 0, 24, 24);
    const fillRes = Paint.tools.smartScanlineFloodFill(workImg, workImg, 4, 4, '#ff3366', {
      tolerance: 16,
      expand: 0,
    });
    if (!fillRes.changed || fillRes.filledCount !== 12 * 24) {
      throw new Error(
        `Expected flood fill to fill exact 288 pixels in left chamber (12x24), got ${fillRes.filledCount}`
      );
    }
    ctx.putImageData(workImg, 0, 0);
    const afterSnap = ctx.getImageData(0, 0, 24, 24);
    const afterCopy = new Uint8ClampedArray(afterSnap.data);

    // Verify every pixel: x in [0..11] === #ff3366, x === 12 === #000000, x in [13..23] === #ffffff (0 leak!)
    for (let y = 0; y < 24; y += 1) {
      for (let x = 0; x < 24; x += 1) {
        const o = (y * 24 + x) * 4;
        const r = afterCopy[o];
        const g = afterCopy[o + 1];
        const b = afterCopy[o + 2];
        if (x < 12 && (r !== 0xff || g !== 0x33 || b !== 0x66)) {
          throw new Error(`Left chamber pixel (${x},${y}) not filled: rgb(${r},${g},${b})`);
        }
        if (x === 12 && (r !== 0x00 || g !== 0x00 || b !== 0x00)) {
          throw new Error(`Barrier wall pixel (${x},${y}) overwritten: rgb(${r},${g},${b})`);
        }
        if (x > 12 && (r !== 0xff || g !== 0xff || b !== 0xff)) {
          throw new Error(`Flood fill leaked across closed wall at (${x},${y}): rgb(${r},${g},${b})`);
        }
      }
    }

    // (c) Push diff-rect history -> Undo -> Redo byte-for-byte comparison
    history.pushRectStep(
      targetLayer.id,
      { x: 0, y: 0, w: 24, h: 24 },
      new PixelImageData(beforeCopy, 24, 24),
      new PixelImageData(afterCopy, 24, 24),
      24 * 24 * 10, // keep hot raw tier deterministic
      'Đổ màu'
    );
    await history.undo(layerMgr);
    const undonePixels = ctx.getImageData(0, 0, 24, 24).data;
    for (let i = 0; i < beforeCopy.length; i += 1) {
      if (undonePixels[i] !== beforeCopy[i]) {
        throw new Error(`Undo pixel mismatch at byte ${i} (${undonePixels[i]} !== ${beforeCopy[i]})`);
      }
    }

    await history.redo(layerMgr);
    const redonePixels = ctx.getImageData(0, 0, 24, 24).data;
    for (let i = 0; i < afterCopy.length; i += 1) {
      if (redonePixels[i] !== afterCopy[i]) {
        throw new Error(`Redo pixel mismatch at byte ${i} (${redonePixels[i]} !== ${afterCopy[i]})`);
      }
    }
    return 'layers=ok, floodFill=288/288 px (0 wall leak), undo/redo=2304/2304 RGBA bytes exact';
  });

  return {
    clusterId: 'cluster_5',
    total: passed + failed,
    passed,
    failed,
    details,
  };
}

export default runClusterInvariants;
