/**
 * ============================================================================
 * CJK HANZI / KANJI 8×3=24 STROKE ENGINE (v244)
 * (modules/dangluoicheptay/handwritingCjkStrokeEngine.js)
 * ============================================================================
 * Tái tạo chữ Hán (zh-CN, zh-TW) và Kanji Nhật bằng 8 nét Vĩnh Tự Bát Pháp
 * (heng, shu, pie, na, dian, ti, zhe, gou) × 3 biến thể = 24 mẫu nét từ MorphoDNA v6:
 *  1. Nạp lười `hanzi-writer-data@2.0.1/{char}.json` (chỉ đọc `medians`, concurrency = 6,
 *     cache vào IndexedDB store riêng `bi_cjk_medians_v244` + RAM LRU 500 chữ < 5 MB).
 *  2. Chuẩn hóa trục Y chống lật ngược & tràn dòng kẻ:
 *       yNorm = 0.08 + 0.84 * (900 - y) / 1024
 *       xNorm = 0.08 + 0.84 * x / 1024
 *  3. Phân loại hình học từng nét `medians` vào 1 trong 8 nét Vĩnh Tự Bát Pháp,
 *     nhân giảm chấn mật độ nét d_dense + radicalSquash và áp 1 trong 3 biến thể cjk8.
 *  4. Dự phòng 100% Offline cho chữ chưa cache: OffscreenCanvas 48×48 + Zhang-Suen Thinning.
 * ============================================================================
 */
(function initHandwritingCjkStrokeEngine(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const HANZI_DATA_CDN = 'https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1';
  const IDB_NAME = 'BiNovelStudio_CJKMedians_v244';
  const IDB_STORE = 'medians_v1';
  const MAX_RAM_LRU = 500;
  const FETCH_CONCURRENCY = 6;

  // Built-in core reference medians (MakeMeAHanzi 0..1024 coords, Y-up baseline ~900)
  // for instant 0-latency offline rendering & deterministic QA verification of the 8 basic strokes!
  const BUILTIN_CORE_MEDIANS = Object.freeze({
    一: [[[118, 468], [512, 488], [906, 512]]],
    丨: [[[512, 840], [512, 450], [512, 42]]],
    丿: [[[718, 818], [546, 502], [238, 128]]],
    丶: [[[430, 610], [568, 492]]],
    乙: [[[240, 740], [740, 770], [420, 410], [260, 140], [780, 140], [835, 295]]],
    永: [
      [[435, 835], [538, 755]],
      [[350, 650], [520, 680], [520, 400], [515, 110], [405, 195]],
      [[185, 515], [375, 550], [275, 345], [140, 195]],
      [[755, 625], [635, 515], [545, 455]],
      [[545, 455], [690, 295], [875, 165]],
    ],
    十: [[[140, 495], [880, 520]], [[512, 850], [512, 70]]],
    人: [[[525, 830], [385, 460], [160, 125]], [[475, 540], [665, 315], [875, 130]]],
    大: [[[155, 555], [865, 585]], [[515, 845], [435, 440], [170, 115]], [[515, 525], [685, 310], [875, 125]]],
    木: [[[170, 575], [850, 600]], [[512, 855], [512, 65]], [[505, 575], [335, 340], [150, 175]], [[525, 555], [695, 345], [870, 190]]],
    水: [
      [[515, 845], [515, 420], [510, 95], [395, 185]],
      [[170, 525], [375, 555], [275, 345], [145, 195]],
      [[770, 645], [645, 525], [545, 465]],
      [[540, 470], [690, 305], [875, 165]],
    ],
    中: [
      [[220, 635], [245, 375]],
      [[230, 635], [785, 665], [755, 395]],
      [[255, 390], [745, 410]],
      [[512, 855], [512, 55]],
    ],
    日: [
      [[275, 765], [275, 165]],
      [[285, 765], [735, 785], [735, 155]],
      [[295, 475], [715, 495]],
      [[295, 195], [715, 210]],
    ],
    月: [
      [[310, 790], [295, 435], [190, 120]],
      [[320, 790], [710, 810], [710, 115], [585, 195]],
      [[320, 545], [690, 565]],
      [[310, 345], [690, 365]],
    ],
    心: [
      [[210, 415], [155, 265]],
      [[345, 505], [395, 245], [585, 195], [745, 235], [730, 355]],
      [[480, 660], [565, 575]],
      [[760, 585], [875, 445]],
    ],
    愛: [
      [[685, 855], [335, 785]],
      [[285, 735], [335, 650]],
      [[480, 755], [520, 665]],
      [[745, 755], [665, 645]],
      [[205, 610], [165, 495]],
      [[215, 605], [820, 630], [740, 535]],
      [[275, 470], [225, 375]],
      [[395, 495], [440, 375], [610, 365], [685, 415]],
      [[510, 530], [565, 475]],
      [[710, 515], [785, 445]],
      [[430, 340], [240, 175]],
      [[410, 300], [645, 315], [465, 165], [225, 95]],
      [[370, 250], [570, 160], [835, 95]],
    ],
  });

  // RAM LRU cache (Map preserves insertion order; capped strictly at 500 entries < 5 MB)
  const ramCache = new Map();
  const pendingFetches = new Map();
  let idbPromise = null;

  function isCjkIdeograph(ch) {
    if (!ch || typeof ch !== 'string') return false;
    const code = ch.charCodeAt(0);
    return (
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0x3400 && code <= 0x4dbf) ||
      (code >= 0xf900 && code <= 0xfaff)
    );
  }

  function lruGet(ch) {
    if (!ramCache.has(ch)) return null;
    const val = ramCache.get(ch);
    ramCache.delete(ch);
    ramCache.set(ch, val);
    return val;
  }

  function lruSet(ch, medians) {
    if (ramCache.has(ch)) ramCache.delete(ch);
    ramCache.set(ch, medians);
    while (ramCache.size > MAX_RAM_LRU) {
      const oldestKey = ramCache.keys().next().value;
      ramCache.delete(oldestKey);
    }
  }

  function openMediansIdb() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_e) {
        resolve(null);
      }
    });
    return idbPromise;
  }

  async function idbGetMedians(ch) {
    const db = await openMediansIdb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(ch);
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : null);
        req.onerror = () => resolve(null);
      } catch (_e) {
        resolve(null);
      }
    });
  }

  async function idbPutMedians(ch, medians) {
    const db = await openMediansIdb();
    if (!db || !Array.isArray(medians)) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(medians, ch);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_e) {
        resolve();
      }
    });
  }

  /**
   * Chuẩn hóa tọa độ hanzi-writer-data (x ∈ 0..1024, y ∈ -124..900 với trục Y hướng LÊN)
   * sang không gian Canvas hướng XUỐNG trong dải an toàn [0.08, 0.92] (0% lật ngược Y, 0% tràn dòng!).
   */
  function normalizeHanziMediansToUnitBox(rawMedians) {
    if (!Array.isArray(rawMedians)) return [];
    const strokes = [];
    for (let s = 0; s < rawMedians.length; s += 1) {
      const rawSt = rawMedians[s];
      if (!Array.isArray(rawSt) || rawSt.length === 0) continue;
      const pts = [];
      for (let i = 0; i < rawSt.length; i += 1) {
        const pair = rawSt[i];
        const rx = Number(pair?.[0]);
        const ry = Number(pair?.[1]);
        if (!Number.isFinite(rx) || !Number.isFinite(ry)) continue;
        // Vòng 2 chốt: yCanvas = 0.08 + 0.84 * (900 - y) / 1024
        const nx = Math.max(0.04, Math.min(0.96, 0.08 + 0.84 * (rx / 1024)));
        const ny = Math.max(0.04, Math.min(0.96, 0.08 + 0.84 * ((900 - ry) / 1024)));
        pts.push({ x: nx, y: ny });
      }
      if (pts.length) strokes.push(pts);
    }
    return strokes;
  }

  /**
   * Phân loại hình học một nét đã chuẩn hóa (trục Y hướng XUỐNG) vào đúng 1 trong 8 nét Vĩnh Tự Bát Pháp:
   * heng (Ngang), shu (Sổ), pie (Phẩy), na (Mác), dian (Chấm), ti (Hất), zhe (Gập), gou (Móc).
   */
  function classifyCjkStroke8(pts) {
    if (!Array.isArray(pts) || pts.length < 2) return 'dian';
    let totalLen = 0;
    const cumLen = [0];
    for (let i = 1; i < pts.length; i += 1) {
      totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      cumLen.push(totalLen);
    }
    if (totalLen < 0.14) return 'dian';

    // Tìm đỉnh gãy góc lớn nhất & vị trí tỷ lệ t ∈ [0, 1]
    let maxTurnDeg = 0;
    let maxTurnT = 0.5;
    for (let i = 1; i < pts.length - 1; i += 1) {
      const v1x = pts[i].x - pts[i - 1].x;
      const v1y = pts[i].y - pts[i - 1].y;
      const v2x = pts[i + 1].x - pts[i].x;
      const v2y = pts[i + 1].y - pts[i].y;
      const l1 = Math.hypot(v1x, v1y);
      const l2 = Math.hypot(v2x, v2y);
      if (l1 > 1e-4 && l2 > 1e-4) {
        const cosA = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
        const deg = (Math.acos(cosA) * 180) / Math.PI;
        if (deg > maxTurnDeg) {
          maxTurnDeg = deg;
          maxTurnT = totalLen > 1e-5 ? cumLen[i] / totalLen : 0.5;
        }
      }
    }

    if (maxTurnDeg > 55) {
      const tailRatio = 1 - maxTurnT;
      if (maxTurnT > 0.72 && tailRatio < 0.30) return 'gou';
      if (maxTurnT >= 0.18 && maxTurnT <= 0.78) return 'zhe';
    }

    const dx = pts[pts.length - 1].x - pts[0].x;
    const dy = pts[pts.length - 1].y - pts[0].y;
    const thetaDeg = (Math.atan2(dy, dx) * 180) / Math.PI;

    if (Math.abs(thetaDeg) <= 20) return 'heng';
    if (thetaDeg > -55 && thetaDeg < -20) return 'ti';
    if (thetaDeg >= 70 && thetaDeg <= 115) return 'shu';
    if (thetaDeg > 115) return 'pie';
    if (thetaDeg > 20 && thetaDeg < 70) return 'na';
    return 'heng';
  }

  /**
   * Dự phòng 100% Offline cho chữ Hán/Kanji chưa có cache IndexedDB:
   * Vẽ glyph lên OffscreenCanvas/Canvas 48×48 -> rút khung xương Zhang-Suen Thinning -> trích polyline trung tâm.
   */
  function extractOfflineSkeletonViaThinning(ch) {
    if (typeof document === 'undefined' && typeof OffscreenCanvas === 'undefined') return null;
    try {
      const S = 48;
      let canvas;
      if (typeof OffscreenCanvas !== 'undefined') {
        canvas = new OffscreenCanvas(S, S);
      } else {
        canvas = document.createElement('canvas');
        canvas.width = S;
        canvas.height = S;
      }
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      ctx.clearRect(0, 0, S, S);
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `400 38px "Noto Sans SC", "Noto Sans TC", "Noto Sans JP", "Microsoft YaHei", sans-serif`;
      ctx.fillText(ch, S * 0.5, S * 0.54);
      const imgData = ctx.getImageData(0, 0, S, S).data;
      const bin = new Uint8Array(S * S);
      let inkCount = 0;
      for (let i = 0; i < S * S; i += 1) {
        if (imgData[i * 4 + 3] > 95) {
          bin[i] = 1;
          inkCount += 1;
        }
      }
      canvas.width = 0;
      canvas.height = 0;
      if (inkCount < 16) return null;

      // Zhang-Suen Thinning (tái sử dụng từ handwritingPhysicsAndArUco nếu có, ngược lại dùng bản nhẹ nội bộ)
      const phys = NS.handwritingPhysics || global.NoirHandwritingPhysics;
      const thinned = phys?.zhangSuenThin ? phys.zhangSuenThin(bin, S, S) : zhangSuenThinLocal(bin, S, S);
      const rawPaths = traceSkeletonPaths(thinned, S, S);
      if (!rawPaths.length) return null;

      return rawPaths.map((pathPts) =>
        pathPts.map((p) => ({
          x: 0.08 + 0.84 * (p.x / (S - 1)),
          y: 0.08 + 0.84 * (p.y / (S - 1)),
        }))
      );
    } catch (_e) {
      return null;
    }
  }

  function zhangSuenThinLocal(srcBin, W, H) {
    const img = new Uint8Array(srcBin);
    const toZero = new Uint8Array(W * H);
    for (let iter = 0; iter < 18; iter += 1) {
      let changed = false;
      for (let step = 0; step < 2; step += 1) {
        toZero.fill(0);
        for (let y = 1; y < H - 1; y += 1) {
          for (let x = 1; x < W - 1; x += 1) {
            const idx = y * W + x;
            if (!img[idx]) continue;
            const p2 = img[idx - W];
            const p3 = img[idx - W + 1];
            const p4 = img[idx + 1];
            const p5 = img[idx + W + 1];
            const p6 = img[idx + W];
            const p7 = img[idx + W - 1];
            const p8 = img[idx - 1];
            const p9 = img[idx - W - 1];
            const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
            if (B < 2 || B > 6) continue;
            const A =
              (!p2 && p3 ? 1 : 0) + (!p3 && p4 ? 1 : 0) + (!p4 && p5 ? 1 : 0) + (!p5 && p6 ? 1 : 0) +
              (!p6 && p7 ? 1 : 0) + (!p7 && p8 ? 1 : 0) + (!p8 && p9 ? 1 : 0) + (!p9 && p2 ? 1 : 0);
            if (A !== 1) continue;
            if (step === 0) {
              if (p2 * p4 * p6 !== 0 || p4 * p6 * p8 !== 0) continue;
            } else {
              if (p2 * p4 * p8 !== 0 || p2 * p6 * p8 !== 0) continue;
            }
            toZero[idx] = 1;
            changed = true;
          }
        }
        for (let i = 0; i < img.length; i += 1) {
          if (toZero[i]) img[i] = 0;
        }
      }
      if (!changed) break;
    }
    return img;
  }

  function traceSkeletonPaths(thinned, W, H) {
    const visited = new Uint8Array(W * H);
    const paths = [];
    const dirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
    for (let y = 1; y < H - 1; y += 1) {
      for (let x = 1; x < W - 1; x += 1) {
        const startIdx = y * W + x;
        if (!thinned[startIdx] || visited[startIdx]) continue;
        const pts = [];
        let cx = x;
        let cy = y;
        while (true) {
          const ci = cy * W + cx;
          visited[ci] = 1;
          pts.push({ x: cx, y: cy });
          let found = false;
          for (let d = 0; d < 8; d += 1) {
            const nx = cx + dirs[d][0];
            const ny = cy + dirs[d][1];
            if (nx <= 0 || nx >= W - 1 || ny <= 0 || ny >= H - 1) continue;
            const ni = ny * W + nx;
            if (thinned[ni] && !visited[ni]) {
              cx = nx;
              cy = ny;
              found = true;
              break;
            }
          }
          if (!found) break;
        }
        if (pts.length >= 2) paths.push(pts);
      }
    }
    return paths;
  }

  async function fetchSingleHanziMedians(ch) {
    if (!isCjkIdeograph(ch)) return null;
    const cached = lruGet(ch);
    if (cached) return cached;
    if (BUILTIN_CORE_MEDIANS[ch]) {
      const norm = normalizeHanziMediansToUnitBox(BUILTIN_CORE_MEDIANS[ch]);
      lruSet(ch, norm);
      return norm;
    }
    const fromIdb = await idbGetMedians(ch);
    if (fromIdb) {
      lruSet(ch, fromIdb);
      return fromIdb;
    }
    if (pendingFetches.has(ch)) return pendingFetches.get(ch);
    if (typeof fetch !== 'function' || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      const off = extractOfflineSkeletonViaThinning(ch);
      if (off) lruSet(ch, off);
      return off;
    }

    const p = (async () => {
      try {
        const url = `${HANZI_DATA_CDN}/${encodeURIComponent(ch)}.json`;
        const resp = await fetch(url, { mode: 'cors' });
        if (resp.ok) {
          const data = await resp.json();
          if (Array.isArray(data?.medians) && data.medians.length) {
            const norm = normalizeHanziMediansToUnitBox(data.medians);
            lruSet(ch, norm);
            idbPutMedians(ch, norm).catch(() => {});
            return norm;
          }
        }
      } catch (_eNet) {
        // Offline or network fail -> fallback cleanly to local Zhang-Suen Thinning
      }
      const off = extractOfflineSkeletonViaThinning(ch);
      if (off) lruSet(ch, off);
      return off;
    })().finally(() => {
      pendingFetches.delete(ch);
    });
    pendingFetches.set(ch, p);
    return p;
  }

  /**
   * Nạp song song tối đa 6 kết nối (`concurrency = 6`) cho tập ký tự Hán/Kanji duy nhất (`new Set`) trong văn bản.
   */
  async function prewarmCjkCharsForText(text, options = {}) {
    const uniq = [];
    const seen = new Set();
    for (const ch of String(text || '')) {
      if (isCjkIdeograph(ch) && !seen.has(ch) && !lruGet(ch) && !BUILTIN_CORE_MEDIANS[ch]) {
        seen.add(ch);
        uniq.push(ch);
      }
    }
    if (!uniq.length) return 0;

    let idx = 0;
    let loaded = 0;
    const worker = async () => {
      while (idx < uniq.length) {
        const ch = uniq[idx++];
        const res = await fetchSingleHanziMedians(ch);
        if (res && res.length) loaded += 1;
      }
    };
    const workers = [];
    const nWorkers = Math.min(FETCH_CONCURRENCY, uniq.length);
    for (let w = 0; w < nWorkers; w += 1) workers.push(worker());
    await Promise.all(workers);
    if (loaded > 0 && typeof options.onLoaded === 'function') {
      try { options.onLoaded(loaded); } catch (_eCb) {}
    }
    return loaded;
  }

  /**
   * Dựng khung xương viết tay hữu cơ cho 1 chữ Hán / Kanji từ `cjk8` (8 nét × 3 biến thể = 24 mẫu):
   * - Giảm chấn mật độ nét d_dense cho chữ nhiều nét (như 愛, 永).
   * - Áp radicalSquash nhẹ để các bộ thủ không thẳng hàng máy móc.
   * - Đẩy toàn bộ nét qua `smoothOrganicStrokeCompact` (3..7 đỉnh/nét, 0% nét thẳng cứng).
   */
  function buildCjkHandwrittenSkeleton(ch, rawMorphoDNA = null, seed = 1, wordCtx = null) {
    if (!isCjkIdeograph(ch)) return null;
    const paraLib = NS.handwritingParametricGlyphs || global.NoirHandwritingParametricGlyphs;
    const dna = rawMorphoDNA && rawMorphoDNA._normalized === true
      ? rawMorphoDNA
      : (paraLib?.normalizeMorphoDNA ? paraLib.normalizeMorphoDNA(rawMorphoDNA || {}) : {});

    let baseStrokes = lruGet(ch);
    if (!baseStrokes && BUILTIN_CORE_MEDIANS[ch]) {
      baseStrokes = normalizeHanziMediansToUnitBox(BUILTIN_CORE_MEDIANS[ch]);
      lruSet(ch, baseStrokes);
    }
    if (!baseStrokes) {
      // Thử nạp nền không chặn + dùng ngay fallback Offline Zhang-Suen Thinning cho frame hiện tại
      fetchSingleHanziMedians(ch).catch(() => {});
      baseStrokes = extractOfflineSkeletonViaThinning(ch);
      if (baseStrokes) lruSet(ch, baseStrokes);
    }
    if (!baseStrokes || !baseStrokes.length) return null;

    const strokeCount = baseStrokes.length;
    const dDense = strokeCount <= 6 ? 1.0 : Math.max(0.50, 1.0 - (strokeCount - 6) * 0.045);
    const radicalSquash = 0.96 + ((Math.abs(seed) % 9) - 4) * 0.012;
    const cjk8 = dna.cjk8 || {};
    const fontSize = Math.max(16, Number(wordCtx?.fontSize) || 26);

    const varIdx = Number.isInteger(wordCtx?.variantIdx)
      ? ((wordCtx.variantIdx % 3) + 3) % 3
      : (paraLib?.selectVariantIndex
          ? paraLib.selectVariantIndex(wordCtx?.wordText || ch, Number(wordCtx?.charIndex || 0), Number(wordCtx?.prevVarIdx ?? (seed % 3)))
          : Math.abs(seed) % 3);

    const slantBase = Math.max(-14, Math.min(22, Number(dna.slantDeg ?? 5)));
    const finalStrokes = [];
    const classifiedTypes = [];

    for (let s = 0; s < strokeCount; s += 1) {
      const unitPts = baseStrokes[s];
      const strokeType = classifyCjkStroke8(unitPts);
      classifiedTypes.push(strokeType);

      // Luân phiên biến thể giữa các nét cùng loại trong cùng 1 chữ để không bao giờ giống hệt nhau
      const strokeVarIdx = (varIdx + s) % 3;
      const triple = cjk8[strokeType] || [[50, 4, 4, 2, 70, 100], [44, 6, 6, 3, 64, 106], [56, 3, 2, 1, 76, 94]];
      const tuple = triple[strokeVarIdx] || triple[0];
      const wScale = Math.max(0.84, Math.min(1.16, (Number(tuple[5]) || 100) / 100));
      const strokeSlantRad = ((slantBase * 0.55 + (Number(tuple[2]) || 0) * 0.35) * Math.PI) / 180;
      const shearK = Math.tan(strokeSlantRad) * 0.55;

      // Map [0.08..0.92] vào khung chữ chuẩn dòng kẻ Mod 54 (x: 0.04..0.82, y: 0.16..0.84)
      const mapped = unitPts.map((pt) => {
        const cx = 0.5;
        const lx = cx + (pt.x - cx) * wScale * radicalSquash;
        const shearedX = lx - (pt.y - 0.72) * shearK;
        return {
          x: 0.04 + shearedX * 0.78,
          y: 0.16 + pt.y * 0.68,
        };
      });

      const curved = paraLib?.smoothOrganicStrokeCompact
        ? paraLib.smoothOrganicStrokeCompact(mapped, {
            tuple,
            strokeType,
            dDense,
            fontSize,
            seed: seed + s * 41 + strokeVarIdx * 13,
          })
        : mapped.map((p) => ({ ...p, p: 0.64 }));

      if (curved.length >= 2) finalStrokes.push(curved);
    }

    return {
      char: ch,
      script: 'cjk',
      strokes: finalStrokes,
      classifiedTypes,
      entryAnchor: null,
      exitAnchor: null,
      advanceWidth: 0.88 * Math.max(0.86, Math.min(1.14, Number(dna.letterSpacingScale ?? 1.0))),
      baselineNorm: 0.74,
      glyphMinYNorm: 0.16,
      glyphMaxYNorm: 0.84,
      variantIdx: varIdx,
      isCanonical: true,
      isParametric: true,
    };
  }

  function clearRamCache() {
    ramCache.clear();
  }

  const api = Object.freeze({
    BUILTIN_CORE_MEDIANS,
    MAX_RAM_LRU,
    FETCH_CONCURRENCY,
    isCjkIdeograph,
    normalizeHanziMediansToUnitBox,
    classifyCjkStroke8,
    extractOfflineSkeletonViaThinning,
    fetchSingleHanziMedians,
    prewarmCjkCharsForText,
    buildCjkHandwrittenSkeleton,
    clearRamCache,
    getRamCacheSize: () => ramCache.size,
  });

  NS.handwritingCjkStrokeEngine = api;
  global.NoirHandwritingCjkStrokeEngine = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : self));
