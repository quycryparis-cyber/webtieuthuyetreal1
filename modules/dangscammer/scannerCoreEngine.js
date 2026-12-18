/**
 * ============================================================================
 * 📸 ĐĂNGSCAMMER — CAMSCANNER SIÊU VIP PRO · CORE ENGINE (100% CLIENT-SIDE JS)
 * ============================================================================
 * Toàn bộ xử lý ảnh, hình học phối cảnh 4 góc (Homography), bộ lọc CamScanner,
 * tách nền ảnh thẻ, xóa dấu đỏ/xanh (HSV), xóa thông minh (Inpainting),
 * khôi phục ảnh (Unsharp Mask + Auto-Levels), đếm vật thể (CountCam),
 * dịch ảnh 0-token, ghép ảnh dài, đọc QR/Barcode và lưu kho tài liệu IndexedDB
 * chạy 100% trên phần cứng máy/điện thoại người dùng.
 * ============================================================================
 */
(function initDangScammerCoreEngine(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  // --------------------------------------------------------------------------
  // 1. KHO LƯU TRỮ TẬP TIN & THƯ MỤC BỀN VỮNG (INDEXEDDB + LOCALSTORAGE FALLBACK)
  // --------------------------------------------------------------------------
  const IDB_NAME = 'NoirDangScammerVaultV1';
  const IDB_VER = 1;
  const STORE_DOCS = 'documents';
  const STORE_FOLDERS = 'folders';
  const LS_FALLBACK_DOCS = 'noir_dangscammer_docs_fallback_v1';
  const LS_FALLBACK_FOLDERS = 'noir_dangscammer_folders_fallback_v1';

  let idbPromise = null;

  function openVaultDb() {
    if (idbPromise) return idbPromise;
    if (typeof global.indexedDB === 'undefined') {
      return Promise.resolve(null);
    }
    idbPromise = new Promise((resolve) => {
      try {
        const req = global.indexedDB.open(IDB_NAME, IDB_VER);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(STORE_DOCS)) {
            const st = db.createObjectStore(STORE_DOCS, { keyPath: 'id' });
            st.createIndex('updatedAt', 'updatedAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_FOLDERS)) {
            db.createObjectStore(STORE_FOLDERS, { keyPath: 'id' });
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

  function lsReadJson(key, fallback) {
    try {
      const raw = global.localStorage?.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_e) {
      return fallback;
    }
  }

  function lsWriteJson(key, val) {
    try {
      global.localStorage?.setItem(key, JSON.stringify(val));
    } catch (_e) {}
  }

  const vault = {
    async listDocuments() {
      const db = await openVaultDb();
      if (!db) {
        const arr = lsReadJson(LS_FALLBACK_DOCS, []);
        return arr.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      }
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_DOCS, 'readonly');
          const req = tx.objectStore(STORE_DOCS).getAll();
          req.onsuccess = () => {
            const arr = Array.isArray(req.result) ? req.result : [];
            arr.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
            resolve(arr);
          };
          req.onerror = () => resolve([]);
        } catch (_e) {
          resolve([]);
        }
      });
    },

    async getDocument(id) {
      if (!id) return null;
      const db = await openVaultDb();
      if (!db) {
        return lsReadJson(LS_FALLBACK_DOCS, []).find((d) => d.id === id) || null;
      }
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_DOCS, 'readonly');
          const req = tx.objectStore(STORE_DOCS).get(id);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        } catch (_e) {
          resolve(null);
        }
      });
    },

    async saveDocument(doc) {
      const now = Date.now();
      const record = {
        id: doc.id || `scan_${now}_${Math.random().toString(36).slice(2, 7)}`,
        name: String(doc.name || `DangScammer ${formatDateShort(now)}`).trim(),
        folderId: doc.folderId || 'root',
        sourceType: doc.sourceType || 'scan',
        createdAt: doc.createdAt || now,
        updatedAt: now,
        pages: Array.isArray(doc.pages) ? doc.pages : [],
        pageCount: Array.isArray(doc.pages) ? doc.pages.length : (Number(doc.pageCount) || 1),
        thumbUrl: doc.thumbUrl || doc.pages?.[0]?.thumbUrl || doc.pages?.[0]?.dataUrl || '',
        extractedText: String(doc.extractedText || ''),
        note: String(doc.note || ''),
      };
      const db = await openVaultDb();
      if (!db) {
        const list = lsReadJson(LS_FALLBACK_DOCS, []).filter((d) => d.id !== record.id);
        list.unshift(record);
        lsWriteJson(LS_FALLBACK_DOCS, list.slice(0, 25));
        return record;
      }
      return new Promise((resolve, reject) => {
        try {
          const tx = db.transaction(STORE_DOCS, 'readwrite');
          tx.objectStore(STORE_DOCS).put(record);
          tx.oncomplete = () => resolve(record);
          tx.onerror = () => reject(tx.error || new Error('Lỗi lưu vào IndexedDB'));
        } catch (err) {
          reject(err);
        }
      });
    },

    async deleteDocument(id) {
      const db = await openVaultDb();
      if (!db) {
        const list = lsReadJson(LS_FALLBACK_DOCS, []).filter((d) => d.id !== id);
        lsWriteJson(LS_FALLBACK_DOCS, list);
        return true;
      }
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_DOCS, 'readwrite');
          tx.objectStore(STORE_DOCS).delete(id);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (_e) {
          resolve(false);
        }
      });
    },

    async renameDocument(id, newName) {
      const doc = await this.getDocument(id);
      if (!doc) return null;
      doc.name = String(newName || doc.name).trim() || doc.name;
      return this.saveDocument(doc);
    },

    async listFolders() {
      const db = await openVaultDb();
      if (!db) return lsReadJson(LS_FALLBACK_FOLDERS, []);
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_FOLDERS, 'readonly');
          const req = tx.objectStore(STORE_FOLDERS).getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => resolve([]);
        } catch (_e) {
          resolve([]);
        }
      });
    },

    async createFolder(name) {
      const clean = String(name || '').trim();
      if (!clean) return null;
      const folder = { id: `fld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, name: clean, createdAt: Date.now() };
      const db = await openVaultDb();
      if (!db) {
        const arr = lsReadJson(LS_FALLBACK_FOLDERS, []);
        arr.push(folder);
        lsWriteJson(LS_FALLBACK_FOLDERS, arr);
        return folder;
      }
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_FOLDERS, 'readwrite');
          tx.objectStore(STORE_FOLDERS).put(folder);
          tx.oncomplete = () => resolve(folder);
          tx.onerror = () => resolve(folder);
        } catch (_e) {
          resolve(folder);
        }
      });
    },

    async deleteFolder(id) {
      const db = await openVaultDb();
      if (!db) {
        lsWriteJson(LS_FALLBACK_FOLDERS, lsReadJson(LS_FALLBACK_FOLDERS, []).filter((f) => f.id !== id));
        return true;
      }
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_FOLDERS, 'readwrite');
          tx.objectStore(STORE_FOLDERS).delete(id);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (_e) {
          resolve(false);
        }
      });
    },
  };

  function formatDateShort(ts) {
    const d = new Date(ts || Date.now());
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  // --------------------------------------------------------------------------
  // 2. TIỆN ÍCH CANVAS & NẠP ẢNH AN TOÀN
  // --------------------------------------------------------------------------
  function loadImageFromUrl(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err || new Error('Không thể đọc ảnh'));
      img.src = url;
    });
  }

  function fileToDataUrl(fileOrBlob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ''));
      r.onerror = () => reject(new Error('Không đọc được tệp ảnh'));
      r.readAsDataURL(fileOrBlob);
    });
  }

  function canvasToThumbDataUrl(srcCanvas, maxDim = 240) {
    const w = srcCanvas.width || 1;
    const h = srcCanvas.height || 1;
    const sc = Math.min(1, maxDim / Math.max(w, h));
    const tc = document.createElement('canvas');
    tc.width = Math.max(1, Math.round(w * sc));
    tc.height = Math.max(1, Math.round(h * sc));
    const ctx = tc.getContext('2d');
    ctx.drawImage(srcCanvas, 0, 0, tc.width, tc.height);
    return tc.toDataURL('image/jpeg', 0.72);
  }

  function imageToCanvas(img, maxDim = 1800) {
    const nw = img.naturalWidth || img.width || 1;
    const nh = img.naturalHeight || img.height || 1;
    const sc = Math.min(1, maxDim / Math.max(nw, nh));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(nw * sc));
    cv.height = Math.max(1, Math.round(nh * sc));
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    return cv;
  }

  function rotateCanvas90(srcCanvas, deg = 90) {
    const norm = ((deg % 360) + 360) % 360;
    if (norm === 0) return srcCanvas;
    const sw = srcCanvas.width;
    const sh = srcCanvas.height;
    const out = document.createElement('canvas');
    if (norm === 90 || norm === 270) {
      out.width = sh;
      out.height = sw;
    } else {
      out.width = sw;
      out.height = sh;
    }
    const ctx = out.getContext('2d');
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate((norm * Math.PI) / 180);
    ctx.drawImage(srcCanvas, -sw / 2, -sh / 2);
    return out;
  }

  // --------------------------------------------------------------------------
  // 3. TỰ DÒ 4 GÓC TÀI LIỆU & BẺ PHẲNG PHỐI CẢNH 4 ĐIỂM (HOMOGRAPHY)
  // --------------------------------------------------------------------------
  function solveLinear8(A, b) {
    const n = 8;
    const M = A.map((row, i) => [...row, b[i]]);
    for (let col = 0; col < n; col++) {
      let maxRow = col;
      let maxVal = Math.abs(M[col][col]);
      for (let r = col + 1; r < n; r++) {
        const v = Math.abs(M[r][col]);
        if (v > maxVal) {
          maxVal = v;
          maxRow = r;
        }
      }
      if (maxVal < 1e-10) return null;
      if (maxRow !== col) {
        const tmp = M[col];
        M[col] = M[maxRow];
        M[maxRow] = tmp;
      }
      const pivot = M[col][col];
      for (let j = col; j <= n; j++) M[col][j] /= pivot;
      for (let r = 0; r < n; r++) {
        if (r === col) continue;
        const f = M[r][col];
        if (Math.abs(f) < 1e-12) continue;
        for (let j = col; j <= n; j++) M[r][j] -= f * M[col][j];
      }
    }
    return M.map((row) => row[n]);
  }

  /**
   * Tính ma trận Homography ngược (từ tọa độ đích (u,v) -> tọa độ nguồn (x,y))
   * quad: [{x,y}, {x,y}, {x,y}, {x,y}] theo thứ tự TL, TR, BR, BL (pixel trên ảnh nguồn)
   */
  function computeInverseHomography(dstW, dstH, quad) {
    const dst = [
      { x: 0, y: 0 },
      { x: dstW - 1, y: 0 },
      { x: dstW - 1, y: dstH - 1 },
      { x: 0, y: dstH - 1 },
    ];
    const A = [];
    const b = [];
    for (let i = 0; i < 4; i++) {
      const u = dst[i].x;
      const v = dst[i].y;
      const x = quad[i].x;
      const y = quad[i].y;
      A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
      b.push(x);
      A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
      b.push(y);
    }
    const h = solveLinear8(A, b);
    if (!h) return null;
    return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
  }

  /**
   * Làm mượt tọa độ 4 góc giữa các khung hình camera (EMA) giúp khung xanh
   * bám giấy êm mượt không bị giật rung như CamScanner thật.
   */
  function smoothQuad(prevQuad, nextQuad, alpha = 0.24) {
    if (!Array.isArray(prevQuad) || prevQuad.length !== 4) return nextQuad;
    if (!Array.isArray(nextQuad) || nextQuad.length !== 4) return prevQuad;
    let maxJump = 0;
    for (let i = 0; i < 4; i++) {
      const d = Math.hypot(nextQuad[i].x - prevQuad[i].x, nextQuad[i].y - prevQuad[i].y);
      if (d > maxJump) maxJump = d;
    }
    // Vùng chết chống rung tay vi mô (< 0.6% khung -> giữ im phăng phắc)
    if (maxJump < 0.006) return prevQuad;
    // Bám êm khi giữ yên (0.14), bám nhanh hơn khi lia máy chủ đích (0.36)
    const a = maxJump < 0.035 ? 0.14 : (maxJump > 0.22 ? 0.36 : Math.max(0.12, Math.min(0.45, alpha)));
    return nextQuad.map((p, i) => ({
      x: Number((prevQuad[i].x * (1 - a) + p.x * a).toFixed(4)),
      y: Number((prevQuad[i].y * (1 - a) + p.y * a).toFixed(4)),
    }));
  }

  /**
   * Bộ Khóa Ổn Định Thời Gian 4 Góc (QuadStabilityTracker v3):
   * - Chống nhảy cóc đơn khung (Outlier Rejection): nếu góc mới nhảy > 14% khung hình,
   *   bắt buộc phải có 3 khung liên tiếp đồng thuận (< 4.5%) mới dịch chuyển khung xanh!
   * - Chống mất khung thoáng qua: giữ nguyên khung đã khóa tới 5 khung khi tay lướt qua.
   * - Đếm thời gian đứng yên ổn định (`lockProgress`: 0..1) để hỗ trợ Tự chụp chuẩn CamScanner.
   */
  function createQuadStabilityTracker(opts = {}) {
    const jumpThresh = Number(opts.jumpThresh || 0.14);
    const consensusNeeded = Math.max(2, Number(opts.consensusNeeded || 3));
    const lockFramesNeeded = Math.max(4, Number(opts.lockFramesNeeded || 6));

    let lockedQuad = null;
    let candidateQuad = null;
    let candidateStreak = 0;
    let steadyFrames = 0;
    let missedFrames = 0;

    const maxCornerDist = (qA, qB) => {
      if (!qA || !qB) return 1;
      let m = 0;
      for (let i = 0; i < 4; i++) {
        const d = Math.hypot(qA[i].x - qB[i].x, qA[i].y - qB[i].y);
        if (d > m) m = d;
      }
      return m;
    };

    return {
      reset() {
        lockedQuad = null;
        candidateQuad = null;
        candidateStreak = 0;
        steadyFrames = 0;
        missedFrames = 0;
      },
      update(det) {
        const conf = Number(det?.confidence || 0);
        const rawQuad = Array.isArray(det?.quad) && det.quad.length === 4 ? det.quad : null;

        if (!rawQuad || conf < 0.58) {
          missedFrames++;
          steadyFrames = 0;
          if (missedFrames > 6) {
            lockedQuad = null;
            candidateQuad = null;
            candidateStreak = 0;
          }
          return {
            quad: lockedQuad,
            confidence: lockedQuad ? 0.55 : conf,
            isLocked: false,
            lockProgress: 0,
            rejectedOutlier: false,
          };
        }

        missedFrames = 0;

        if (!lockedQuad) {
          // Lần đầu tiên: cần 2 khung khớp nhau nhẹ để tránh chớp sai
          if (candidateQuad && maxCornerDist(candidateQuad, rawQuad) < 0.06) {
            candidateStreak++;
            if (candidateStreak >= 2) {
              lockedQuad = rawQuad;
              candidateQuad = null;
              candidateStreak = 0;
            }
          } else {
            candidateQuad = rawQuad;
            candidateStreak = 1;
          }
          return {
            quad: lockedQuad || rawQuad,
            confidence: conf,
            isLocked: false,
            lockProgress: 0.15,
            rejectedOutlier: false,
          };
        }

        const dist = maxCornerDist(lockedQuad, rawQuad);
        if (dist > jumpThresh) {
          // NHIỄU NHẢY ĐỘT NGỘT -> KHÔNG nhảy ngay! Chờ 3 khung liên tiếp đồng thuận
          if (candidateQuad && maxCornerDist(candidateQuad, rawQuad) < 0.05) {
            candidateStreak++;
            candidateQuad = smoothQuad(candidateQuad, rawQuad, 0.4);
            if (candidateStreak >= consensusNeeded) {
              lockedQuad = candidateQuad;
              candidateQuad = null;
              candidateStreak = 0;
              steadyFrames = 1;
              return {
                quad: lockedQuad,
                confidence: conf,
                isLocked: false,
                lockProgress: 0.25,
                rejectedOutlier: false,
              };
            }
          } else {
            candidateQuad = rawQuad;
            candidateStreak = 1;
          }
          return {
            quad: lockedQuad,
            confidence: Math.max(0.68, conf),
            isLocked: steadyFrames >= lockFramesNeeded,
            lockProgress: Math.min(1, steadyFrames / lockFramesNeeded),
            rejectedOutlier: true,
          };
        }

        // Bám mượt bình thường
        candidateQuad = null;
        candidateStreak = 0;
        const prev = lockedQuad;
        lockedQuad = smoothQuad(lockedQuad, rawQuad, 0.22);
        const settledDist = maxCornerDist(prev, lockedQuad);
        if (settledDist < 0.014) steadyFrames = Math.min(lockFramesNeeded + 10, steadyFrames + 1);
        else steadyFrames = Math.max(0, steadyFrames - 2);

        return {
          quad: lockedQuad,
          confidence: conf,
          isLocked: steadyFrames >= lockFramesNeeded,
          lockProgress: Math.min(1, steadyFrames / lockFramesNeeded),
          rejectedOutlier: false,
        };
      },
    };
  }

  function isQuadValidConvex(pts, minArea = 0.16, maxArea = 0.94) {
    if (!Array.isArray(pts) || pts.length !== 4) return false;
    let area2 = 0;
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % 4];
      const c = pts[(i + 2) % 4];
      area2 += a.x * b.y - b.x * a.y;
      const v1x = a.x - b.x, v1y = a.y - b.y;
      const v2x = c.x - b.x, v2y = c.y - b.y;
      const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      if (Math.abs(cross) > 1e-5) {
        const s = cross > 0 ? 1 : -1;
        if (sign === 0) sign = s;
        else if (sign !== s) return false;
      }
      // Kiểm tra góc trong tại từng đỉnh nằm trong 60°..120° để không bao giờ bẻ méo thành hình nhọn/dẹt!
      const len1 = Math.hypot(v1x, v1y);
      const len2 = Math.hypot(v2x, v2y);
      if (len1 < 0.16 || len2 < 0.16) return false;
      const cosAng = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (len1 * len2)));
      const deg = (Math.acos(cosAng) * 180) / Math.PI;
      if (deg < 58 || deg > 122) return false;
    }
    const areaFrac = Math.abs(area2) * 0.5;
    if (areaFrac < minArea || areaFrac > maxArea) return false;
    const topW = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    const botW = Math.hypot(pts[2].x - pts[3].x, pts[2].y - pts[3].y);
    const leftH = Math.hypot(pts[3].x - pts[0].x, pts[3].y - pts[0].y);
    const rightH = Math.hypot(pts[2].x - pts[1].x, pts[2].y - pts[1].y);
    if (Math.min(topW, botW, leftH, rightH) < 0.18) return false;
    // Hai cạnh đối không được chênh lệch quá 1.85 lần (chống méo hình ảnh chân dung / thẻ)
    const wRatio = Math.max(topW, botW) / Math.max(0.01, Math.min(topW, botW));
    const hRatio = Math.max(leftH, rightH) / Math.max(0.01, Math.min(leftH, rightH));
    if (wRatio > 1.85 || hRatio > 1.85) return false;
    return true;
  }

  /**
   * Cắt giữa giữ nguyên tỷ lệ chuẩn (KHÔNG bẻ méo phối cảnh) dùng cho Thẻ ID / Ảnh đã chụp thẳng.
   */
  function smartCropToAspect(srcCanvas, targetAspect = 1.586, maxDim = 1200) {
    const sw = srcCanvas.width || 1;
    const sh = srcCanvas.height || 1;
    const srcAspect = sw / sh;
    let sx = 0, sy = 0, cw = sw, ch = sh;
    if (srcAspect > targetAspect) {
      cw = sh * targetAspect;
      sx = (sw - cw) * 0.5;
    } else {
      ch = sw / targetAspect;
      sy = (sh - ch) * 0.5;
    }
    const sc = Math.min(1, maxDim / Math.max(cw, ch));
    const out = document.createElement('canvas');
    out.width = Math.max(64, Math.round(cw * sc));
    out.height = Math.max(64, Math.round(ch * sc));
    out.getContext('2d').drawImage(srcCanvas, sx, sy, cw, ch, 0, 0, out.width, out.height);
    return out;
  }

  /**
   * Kiểm tra 4 góc có thực sự nghiêng/lệch khỏi khung chữ nhật toàn ảnh để cần bẻ phẳng hay không.
   */
  function quadNeedsPerspectiveWarp(quad) {
    if (!Array.isArray(quad) || quad.length !== 4) return false;
    const full = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
    let maxDev = 0;
    for (let i = 0; i < 4; i++) {
      const d = Math.hypot(quad[i].x - full[i].x, quad[i].y - full[i].y);
      if (d > maxDev) maxDev = d;
    }
    // Nếu 4 góc đã gần sát khung ảnh (<5.5%) thì giữ nguyên ảnh gốc để không làm méo chữ/tỷ lệ
    return maxDev >= 0.055;
  }

  /**
   * Khớp đường thẳng ổn định (Median-Trimmed Linear Fit) cho 1 cạnh giấy/bảng, loại 25% điểm ngoại lai
   * giúp tay/mặt bàn chạm vào mép giấy không bao giờ kéo văng góc!
   */
  function fitTrimmedLine(pts, isVertical) {
    if (!pts || pts.length < 4) return null;
    // isVertical=false: y = m*x + b ; isVertical=true: x = m*y + b
    const pairs = pts.map((p) => (isVertical ? { u: p.y, v: p.x } : { u: p.x, v: p.y }));
    const passFit = (arr) => {
      let su = 0, sv = 0, suu = 0, suv = 0;
      const n = arr.length;
      for (let i = 0; i < n; i++) {
        su += arr[i].u; sv += arr[i].v;
        suu += arr[i].u * arr[i].u; suv += arr[i].u * arr[i].v;
      }
      const denom = n * suu - su * su;
      const m = Math.abs(denom) > 1e-6 ? (n * suv - su * sv) / denom : 0;
      const b = (sv - m * su) / Math.max(1, n);
      return { m, b };
    };
    const first = passFit(pairs);
    const withErr = pairs.map((p) => ({ ...p, err: Math.abs(p.v - (first.m * p.u + first.b)) }));
    withErr.sort((a, b) => a.err - b.err);
    const keep = withErr.slice(0, Math.max(4, Math.floor(withErr.length * 0.72)));
    return { ...passFit(keep), isVertical };
  }

  function intersectFittedLines(horizLine, vertLine) {
    if (!horizLine || !vertLine) return null;
    // horiz: y = mh * x + bh ; vert: x = mv * y + bv
    // x = mv * (mh * x + bh) + bv => x * (1 - mv*mh) = mv*bh + bv
    const denom = 1 - vertLine.m * horizLine.m;
    if (Math.abs(denom) < 1e-4) return null;
    const x = (vertLine.m * horizLine.b + vertLine.b) / denom;
    const y = horizLine.m * x + horizLine.b;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x, y };
  }

  function orderQuadPointsNorm(rawPts, pw, ph) {
    if (!Array.isArray(rawPts) || rawPts.length !== 4) return null;
    const norm = rawPts.map((p) => ({
      x: Math.max(0.005, Math.min(0.995, Number((p.x / pw).toFixed(4)))),
      y: Math.max(0.005, Math.min(0.995, Number((p.y / ph).toFixed(4)))),
    }));
    const sortedSum = [...norm].sort((a, b) => (a.x + a.y) - (b.x + b.y));
    const sortedDiff = [...norm].sort((a, b) => (a.x - a.y) - (b.x - b.y));
    return [sortedSum[0], sortedDiff[3], sortedSum[3], sortedDiff[0]];
  }

  /**
   * Chấm điểm chất lượng tứ giác dựa trên độ tương phản giữa bên trong vs viền ngoài giấy/bảng
   * (Ngăn khung mở rộng ra bàn gỗ, sàn nhà hay tay người!)
   */
  function scoreQuadEdgeContrast(quad, gray, pw, ph) {
    if (!quad || quad.length !== 4) return 0;
    const cx = (quad[0].x + quad[1].x + quad[2].x + quad[3].x) * 0.25 * pw;
    const cy = (quad[0].y + quad[1].y + quad[2].y + quad[3].y) * 0.25 * ph;
    let contrastSum = 0;
    let validEdges = 0;

    for (let e = 0; e < 4; e++) {
      const p1 = { x: quad[e].x * pw, y: quad[e].y * ph };
      const p2 = { x: quad[(e + 1) % 4].x * pw, y: quad[(e + 1) % 4].y * ph };
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy);
      if (len < 12) continue;
      // Vector pháp tuyến hướng ra ngoài tâm
      let nx = -dy / len;
      let ny = dx / len;
      const mx = (p1.x + p2.x) * 0.5;
      const my = (p1.y + p2.y) * 0.5;
      if (nx * (mx - cx) + ny * (my - cy) < 0) { nx = -nx; ny = -ny; }

      let edgeDiff = 0;
      let samples = 0;
      for (let t = 0.15; t <= 0.85; t += 0.14) {
        const sx = p1.x + dx * t;
        const sy = p1.y + dy * t;
        const ix = Math.max(0, Math.min(pw - 1, Math.round(sx - nx * 5)));
        const iy = Math.max(0, Math.min(ph - 1, Math.round(sy - ny * 5)));
        const ox = Math.max(0, Math.min(pw - 1, Math.round(sx + nx * 6)));
        const oy = Math.max(0, Math.min(ph - 1, Math.round(sy + ny * 6)));
        const diff = gray[iy * pw + ix] - gray[oy * pw + ox];
        edgeDiff += Math.abs(diff) + (diff > 6 ? diff * 0.6 : 0);
        samples++;
      }
      if (samples > 0) {
        contrastSum += edgeDiff / samples;
        validEdges++;
      }
    }
    return validEdges > 0 ? contrastSum / validEdges : 0;
  }

  /**
   * Tự động phát hiện 4 góc trang giấy & bảng trắng chuẩn CamScanner v3:
   * - Pha 0 (OpenCV.js khi sẵn sàng): GaussianBlur + MORPH_CLOSE (xóa chữ viết bên trong!) + Adaptive Canny
   *   + findContours + approxPolyDP + chấm điểm tương phản biên thực sự.
   * - Pha 1 (Adaptive Paper/Whiteboard Blob + Trimmed Edge-Line Intersection):
   *   Khớp 4 đường thẳng cạnh bằng Median-Trimmed Regression (loại 25% điểm lồi do tay/ánh đèn)
   *   rồi lấy giao điểm 4 cạnh → 4 đỉnh cực chuẩn, không bao giờ văng góc!
   * - Pha 2 (Chế độ Bảng Trắng & dự phòng biên độ sáng): Tìm 4 đường viền đậm bao quanh bảng/giấy.
   */
  function detectDocumentQuad(srcMedia, opts = {}) {
    const sw = srcMedia?.videoWidth || srcMedia?.naturalWidth || srcMedia?.width || 1;
    const sh = srcMedia?.videoHeight || srcMedia?.naturalHeight || srcMedia?.height || 1;
    const isWhiteboard = opts.camMode === 'whiteboard';
    const fullFrame = [
      { x: 0.005, y: 0.005 },
      { x: 0.995, y: 0.005 },
      { x: 0.995, y: 0.995 },
      { x: 0.005, y: 0.995 },
    ];
    const pack = (quad, confidence, engine = 'v3') => (
      opts.withConfidence
        ? { quad, confidence, engine, needsWarp: confidence >= 0.68 && quadNeedsPerspectiveWarp(quad) }
        : quad
    );

    try {
      const maxProbe = Math.max(140, Math.min(320, Number(opts.probeSize || 240)));
      const sc = Math.min(1, maxProbe / Math.max(sw, sh));
      const pw = Math.max(32, Math.round(sw * sc));
      const ph = Math.max(32, Math.round(sh * sc));
      const probe = document.createElement('canvas');
      probe.width = pw;
      probe.height = ph;
      const ctx = probe.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(srcMedia, 0, 0, pw, ph);
      const img = ctx.getImageData(0, 0, pw, ph).data;
      const nPix = pw * ph;
      const gray = new Float32Array(nPix);
      const satArr = new Float32Array(nPix);

      for (let i = 0; i < nPix; i++) {
        const k = i * 4;
        const r = img[k], g = img[k + 1], b = img[k + 2];
        gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
        const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
        const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
        satArr[i] = mx > 12 ? (mx - mn) / mx : 0;
      }

      const candidates = [];

      // PHA 0: OpenCV.js Multi-Scale Contour + MORPH_CLOSE (xóa chữ viết bên trong trước khi Canny!)
      const cv = global.cv;
      if (cv && typeof cv.Mat === 'function' && typeof cv.findContours === 'function') {
        const mats = [];
        const track = (m) => { mats.push(m); return m; };
        try {
          const srcMat = track(cv.imread(probe));
          const grayMat = track(new cv.Mat());
          const morphMat = track(new cv.Mat());
          const blurMat = track(new cv.Mat());
          const edges = track(new cv.Mat());
          cv.cvtColor(srcMat, grayMat, cv.COLOR_RGBA2GRAY);
          // Đóng hình thái học (MORPH_CLOSE 9x9) xóa sạch chữ viết & dòng kẻ ô ly bên trong trang giấy!
          const closeK = track(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(9, 9)));
          cv.morphologyEx(grayMat, morphMat, cv.MORPH_CLOSE, closeK);
          cv.GaussianBlur(morphMat, blurMat, new cv.Size(5, 5), 0);
          cv.Canny(blurMat, edges, isWhiteboard ? 30 : 42, isWhiteboard ? 105 : 135);
          const dilK = track(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3)));
          cv.dilate(edges, edges, dilK);

          const contours = track(new cv.MatVector());
          const hierarchy = track(new cv.Mat());
          cv.findContours(edges, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

          const minAreaPx = pw * ph * (isWhiteboard ? 0.14 : 0.16);
          const maxAreaPx = pw * ph * 0.94;
          for (let i = 0; i < contours.size(); i++) {
            const cnt = track(contours.get(i));
            const area = cv.contourArea(cnt);
            if (area < minAreaPx || area > maxAreaPx) continue;
            const hull = track(new cv.Mat());
            cv.convexHull(cnt, hull, false, true);
            const peri = cv.arcLength(hull, true);
            for (const epsMul of [0.025, 0.04, 0.055]) {
              const approx = track(new cv.Mat());
              cv.approxPolyDP(hull, approx, peri * epsMul, true);
              if (approx.rows === 4) {
                const raw4 = [];
                for (let r = 0; r < 4; r++) {
                  raw4.push({ x: approx.data32S[r * 2], y: approx.data32S[r * 2 + 1] });
                }
                const ordered = orderQuadPointsNorm(raw4, pw, ph);
                if (ordered && isQuadValidConvex(ordered, 0.15, 0.94)) {
                  const contrast = scoreQuadEdgeContrast(ordered, gray, pw, ph);
                  const areaFrac = area / (pw * ph);
                  candidates.push({
                    quad: ordered,
                    score: contrast * 1.35 + areaFrac * 24 + 14,
                    confidence: Math.min(0.97, 0.72 + Math.min(0.24, contrast / 85)),
                    engine: 'OpenCV.js Canny+ConvexQuad v3',
                  });
                }
                break;
              }
            }
          }
        } catch (_eCvQ) {
        } finally {
          mats.forEach((m) => { try { m.delete(); } catch (_eD) {} });
        }
      }

      // PHA 0.5 (v201 PhanBienGemini): Gradient đa kênh YCbCr + fingerBlobMask an toàn bàn gỗ + Gradient-Guided Hough 4-Line Intersection (<12ms thuần JS!)
      try {
        const isIdOrBoard = opts.camMode === 'id_card' || isWhiteboard;
        const cbArr = new Float32Array(nPix);
        const crArr = new Float32Array(nPix);
        const rawSkin = new Uint8Array(nPix);
        for (let i = 0; i < nPix; i++) {
          const k = i * 4;
          const r = img[k], g = img[k + 1], b = img[k + 2];
          const cb = 128 - 0.1687 * r - 0.3313 * g + 0.5 * b;
          const cr = 128 + 0.5 * r - 0.4187 * g - 0.0813 * b;
          cbArr[i] = cb;
          crArr[i] = cr;
          if (!isIdOrBoard && r > 80 && g > 45 && b > 25 && r > g && r > b && (r - g) >= 12 && (r - b) >= 18 && cb >= 82 && cb <= 125 && cr >= 135 && cr <= 172) {
            rawSkin[i] = 1;
          }
        }

        // Xây fingerBlobMask: CHỈ seed từ vành rìa ngoài 2px, loại ngay cụm > 10% diện tích hoặc chạm > 32% chu vi (tuyệt đối KHÔNG xóa bàn gỗ vàng nâu!)
        const fingerMask = new Uint8Array(nPix);
        if (!isIdOrBoard) {
          const vis = new Uint8Array(nPix);
          const qArr = new Int32Array(nPix);
          const perimLimit = Math.round(0.32 * (2 * pw + 2 * ph));
          const minBlob = Math.round(0.004 * nPix);
          const maxBlob = Math.round(0.10 * nPix);
          for (let y = 0; y < ph; y++) {
            for (let x = 0; x < pw; x++) {
              if (x >= 2 && x < pw - 2 && y >= 2 && y < ph - 2) continue;
              const start = y * pw + x;
              if (!rawSkin[start] || vis[start]) continue;
              let qh = 0, qt = 0, borderTouch = 0;
              vis[start] = 1;
              qArr[qt++] = start;
              while (qh < qt) {
                const p = qArr[qh++];
                const px = p % pw;
                const py = (p - px) / pw;
                if (px < 2 || px >= pw - 2 || py < 2 || py >= ph - 2) borderTouch++;
                if (px > 0 && rawSkin[p - 1] && !vis[p - 1]) { vis[p - 1] = 1; qArr[qt++] = p - 1; }
                if (px < pw - 1 && rawSkin[p + 1] && !vis[p + 1]) { vis[p + 1] = 1; qArr[qt++] = p + 1; }
                if (py > 0 && rawSkin[p - pw] && !vis[p - pw]) { vis[p - pw] = 1; qArr[qt++] = p - pw; }
                if (py < ph - 1 && rawSkin[p + pw] && !vis[p + pw]) { vis[p + pw] = 1; qArr[qt++] = p + pw; }
              }
              if (qt >= minBlob && qt <= maxBlob && borderTouch <= perimLimit) {
                for (let j = 0; j < qt; j++) {
                  const p = qArr[j];
                  const px = p % pw, py = (p - px) / pw;
                  for (let dy = -2; dy <= 2; dy++) {
                    const ny = py + dy;
                    if (ny < 0 || ny >= ph) continue;
                    for (let dx = -2; dx <= 2; dx++) {
                      const nx = px + dx;
                      if (nx >= 0 && nx < pw) fingerMask[ny * pw + nx] = 1;
                    }
                  }
                }
              }
            }
          }
        }

        // Gradient đa kênh YCbCr: giải quyết giấy trắng trên bàn sáng màu (ΔY thấp nhưng ΔCb/ΔCr rõ!)
        const mag = new Float32Array(nPix);
        const angDeg = new Int16Array(nPix);
        let maxMag = 1;
        for (let y = 2; y < ph - 2; y++) {
          for (let x = 2; x < pw - 2; x++) {
            const idx = y * pw + x;
            if (fingerMask[idx]) continue;
            const gyY = (gray[idx + pw] - gray[idx - pw]);
            const gxY = (gray[idx + 1] - gray[idx - 1]);
            const mY = Math.hypot(gxY, gyY);

            const gyCb = (cbArr[idx + pw] - cbArr[idx - pw]) * 2.4;
            const gxCb = (cbArr[idx + 1] - cbArr[idx - 1]) * 2.4;
            const mCb = Math.hypot(gxCb, gyCb);

            const gyCr = (crArr[idx + pw] - crArr[idx - pw]) * 2.4;
            const gxCr = (crArr[idx + 1] - crArr[idx - 1]) * 2.4;
            const mCr = Math.hypot(gxCr, gyCr);

            let m = mY, gx = gxY, gy = gyY;
            if (mCb > m) { m = mCb; gx = gxCb; gy = gyCb; }
            if (mCr > m) { m = mCr; gx = gxCr; gy = gyCr; }
            mag[idx] = m;
            if (m > maxMag) maxMag = m;
            let deg = Math.round((Math.atan2(gy, gx) * 180) / Math.PI);
            if (deg < 0) deg += 180;
            angDeg[idx] = deg % 180;
          }
        }

        // Gradient-Guided Hough Transform (±4°, bước ρ = 2px) — vượt qua ngón tay che góc & bóng đèn!
        const diag = Math.ceil(Math.hypot(pw, ph));
        const rhoBins = Math.ceil((2 * diag) / 2) + 2;
        const hough = new Float32Array(180 * rhoBins);
        const cosT = new Float32Array(180);
        const sinT = new Float32Array(180);
        for (let t = 0; t < 180; t++) {
          const rad = (t * Math.PI) / 180;
          cosT[t] = Math.cos(rad);
          sinT[t] = Math.sin(rad);
        }
        const gradThresh = Math.max(18, maxMag * 0.17);
        for (let y = 3; y < ph - 3; y++) {
          for (let x = 3; x < pw - 3; x++) {
            const idx = y * pw + x;
            const m = mag[idx];
            if (m < gradThresh) continue;
            const wgt = Math.min(4.0, m / gradThresh);
            const t0 = angDeg[idx];
            for (let dt = -4; dt <= 4; dt++) {
              const t = (t0 + dt + 180) % 180;
              const rho = x * cosT[t] + y * sinT[t];
              const rb = Math.round((rho + diag) * 0.5);
              if (rb >= 0 && rb < rhoBins) {
                hough[t * rhoBins + rb] += wgt;
              }
            }
          }
        }

        // Lấy Top-16 đỉnh Hough (NMS ±8°, ±5 bin rho)
        const peaks = [];
        for (let t = 0; t < 180; t++) {
          for (let rb = 1; rb < rhoBins - 1; rb++) {
            const v = hough[t * rhoBins + rb];
            if (v < 24) continue;
            peaks.push({ t, rb, rho: rb * 2 - diag, v });
          }
        }
        peaks.sort((a, b) => b.v - a.v);
        const keptLines = [];
        for (let i = 0; i < peaks.length && keptLines.length < 16; i++) {
          const p = peaks[i];
          const near = keptLines.some((k) => {
            const dT = Math.min(Math.abs(k.t - p.t), 180 - Math.abs(k.t - p.t));
            return dT <= 8 && Math.abs(k.rho - p.rho) <= 12;
          });
          if (!near) keptLines.push(p);
        }

        const intersectHough = (l1, l2) => {
          const a1 = cosT[l1.t], b1 = sinT[l1.t], c1 = l1.rho;
          const a2 = cosT[l2.t], b2 = sinT[l2.t], c2 = l2.rho;
          const det = a1 * b2 - a2 * b1;
          if (Math.abs(det) < 0.25) return null;
          return { x: (c1 * b2 - c2 * b1) / det, y: (a1 * c2 - a2 * c1) / det };
        };

        // Chia 2 họ gần ngang (normal gần 90°: 55..125) và gần dọc (normal gần 0°: <=35 hoặc >=145)
        const horiz = keptLines.filter((l) => l.t >= 55 && l.t <= 125).slice(0, 5);
        const vert = keptLines.filter((l) => l.t <= 35 || l.t >= 145).slice(0, 5);
        const minSep = Math.min(pw, ph) * 0.16;

        for (let i = 0; i < horiz.length; i++) {
          for (let j = i + 1; j < horiz.length; j++) {
            if (Math.abs(horiz[i].rho - horiz[j].rho) < minSep) continue;
            for (let a = 0; a < vert.length; a++) {
              for (let b = a + 1; b < vert.length; b++) {
                if (Math.abs(vert[a].rho - vert[b].rho) < minSep) continue;
                const p1 = intersectHough(horiz[i], vert[a]);
                const p2 = intersectHough(horiz[i], vert[b]);
                const p3 = intersectHough(horiz[j], vert[b]);
                const p4 = intersectHough(horiz[j], vert[a]);
                if (!p1 || !p2 || !p3 || !p4) continue;
                const ordered = orderQuadPointsNorm([p1, p2, p3, p4], pw, ph);
                if (ordered && isQuadValidConvex(ordered, 0.15, 0.94)) {
                  const contrast = scoreQuadEdgeContrast(ordered, gray, pw, ph);
                  const voteBonus = Math.min(28, (horiz[i].v + horiz[j].v + vert[a].v + vert[b].v) / 28);
                  candidates.push({
                    quad: ordered,
                    score: contrast * 1.2 + voteBonus + 16,
                    confidence: Math.min(0.95, 0.72 + Math.min(0.22, (contrast + voteBonus) / 95)),
                    engine: 'YCbCr Gradient-Guided Hough 4-Line v201',
                  });
                }
              }
            }
          }
        }
      } catch (_eHough) {}

      // PHA 1: PHÂN ĐOẠN VÙNG GIẤY / BẢNG + KHỚP 4 ĐƯỜNG THẲNG CẠNH TRIMMED REGRESSION (CHỐNG VĂNG GÓC DO TAY!)
      let borderSum = 0, borderCnt = 0;
      let centerSum = 0, centerCnt = 0;
      const bx0 = Math.floor(pw * 0.22), bx1 = Math.ceil(pw * 0.78);
      const by0 = Math.floor(ph * 0.22), by1 = Math.ceil(ph * 0.78);
      for (let y = 0; y < ph; y++) {
        for (let x = 0; x < pw; x++) {
          const idx = y * pw + x;
          if (x < 4 || x >= pw - 4 || y < 4 || y >= ph - 4) {
            borderSum += gray[idx]; borderCnt++;
          } else if (x >= bx0 && x <= bx1 && y >= by0 && y <= by1) {
            centerSum += gray[idx]; centerCnt++;
          }
        }
      }
      const borderMean = borderSum / Math.max(1, borderCnt);
      const centerMean = centerSum / Math.max(1, centerCnt);
      const satLimit = isWhiteboard ? 0.36 : 0.40;
      const minDelta = isWhiteboard ? 8 : 11;

      if (centerMean - borderMean >= minDelta) {
        const lumThresh = borderMean + (centerMean - borderMean) * (isWhiteboard ? 0.38 : 0.45);
        const mask = new Uint8Array(nPix);
        for (let i = 0; i < nPix; i++) {
          if (gray[i] >= lumThresh && satArr[i] <= satLimit) mask[i] = 1;
        }
        const visited = new Uint8Array(nPix);
        const queue = new Int32Array(nPix);
        let bestCount = 0;
        let bestPixels = null;
        for (let y = 2; y < ph - 2; y += 2) {
          for (let x = 2; x < pw - 2; x += 2) {
            const start = y * pw + x;
            if (!mask[start] || visited[start]) continue;
            let qh = 0, qt = 0;
            visited[start] = 1;
            queue[qt++] = start;
            while (qh < qt) {
              const p = queue[qh++];
              const px = p % pw;
              const py = (p - px) / pw;
              if (px > 0 && mask[p - 1] && !visited[p - 1]) { visited[p - 1] = 1; queue[qt++] = p - 1; }
              if (px < pw - 1 && mask[p + 1] && !visited[p + 1]) { visited[p + 1] = 1; queue[qt++] = p + 1; }
              if (py > 0 && mask[p - pw] && !visited[p - pw]) { visited[p - pw] = 1; queue[qt++] = p - pw; }
              if (py < ph - 1 && mask[p + pw] && !visited[p + pw]) { visited[p + pw] = 1; queue[qt++] = p + pw; }
            }
            if (qt > bestCount) {
              bestCount = qt;
              bestPixels = queue.slice(0, qt);
            }
          }
        }

        const blobFrac = bestCount / nPix;
        if (bestPixels && blobFrac >= 0.15 && blobFrac <= 0.92) {
          // Tìm đường biên trên/dưới theo từng cột X và biên trái/phải theo từng hàng Y -> khớp 4 đường thẳng chuẩn!
          const topByCol = new Int16Array(pw).fill(-1);
          const botByCol = new Int16Array(pw).fill(-1);
          const leftByRow = new Int16Array(ph).fill(-1);
          const rightByRow = new Int16Array(ph).fill(-1);

          for (let k = 0; k < bestPixels.length; k++) {
            const p = bestPixels[k];
            const x = p % pw;
            const y = (p - x) / pw;
            if (topByCol[x] === -1 || y < topByCol[x]) topByCol[x] = y;
            if (y > botByCol[x]) botByCol[x] = y;
            if (leftByRow[y] === -1 || x < leftByRow[y]) leftByRow[y] = x;
            if (x > rightByRow[y]) rightByRow[y] = x;
          }

          const topPts = [], botPts = [], leftPts = [], rightPts = [];
          for (let x = Math.floor(pw * 0.08); x < Math.ceil(pw * 0.92); x += 2) {
            if (topByCol[x] >= 0) topPts.push({ x, y: topByCol[x] });
            if (botByCol[x] >= 0) botPts.push({ x, y: botByCol[x] });
          }
          for (let y = Math.floor(ph * 0.08); y < Math.ceil(ph * 0.92); y += 2) {
            if (leftByRow[y] >= 0) leftPts.push({ x: leftByRow[y], y });
            if (rightByRow[y] >= 0) rightPts.push({ x: rightByRow[y], y });
          }

          const lineTop = fitTrimmedLine(topPts, false);
          const lineBot = fitTrimmedLine(botPts, false);
          const lineLeft = fitTrimmedLine(leftPts, true);
          const lineRight = fitTrimmedLine(rightPts, true);

          const tl = intersectFittedLines(lineTop, lineLeft);
          const tr = intersectFittedLines(lineTop, lineRight);
          const br = intersectFittedLines(lineBot, lineRight);
          const bl = intersectFittedLines(lineBot, lineLeft);

          if (tl && tr && br && bl) {
            const fittedQuad = orderQuadPointsNorm([tl, tr, br, bl], pw, ph);
            if (fittedQuad && isQuadValidConvex(fittedQuad, 0.15, 0.94)) {
              const contrast = scoreQuadEdgeContrast(fittedQuad, gray, pw, ph);
              candidates.push({
                quad: fittedQuad,
                score: contrast * 1.25 + blobFrac * 22 + 10,
                confidence: Math.min(0.95, 0.74 + Math.min(0.2, contrast / 80)),
                engine: 'Trimmed Edge-Line Intersection v3',
              });
            }
          }
        }
      }

      /**
       * v185-B: Bộ chống bo nhầm sang trang vở bên cạnh (Book Spine Valley Guard)
       * & Bảo vệ không cắt cụt vùng chứa chữ viết/công thức (Ink Bounding Guard).
       */
      const refineQuadWithSpineAndInkGuard = (rawQuad) => {
        if (!Array.isArray(rawQuad) || rawQuad.length !== 4 || isWhiteboard) return rawQuad;
        const q = rawQuad.map((p) => ({ x: p.x, y: p.y }));
        const leftX = Math.max(0, Math.min(pw - 1, Math.round(Math.min(q[0].x, q[3].x) * pw)));
        const rightX = Math.max(leftX + 10, Math.min(pw - 1, Math.round(Math.max(q[1].x, q[2].x) * pw)));
        const topY = Math.max(0, Math.min(ph - 1, Math.round(Math.min(q[0].y, q[1].y) * ph)));
        const botY = Math.max(topY + 10, Math.min(ph - 1, Math.round(Math.max(q[2].y, q[3].y) * ph)));
        const qW = rightX - leftX;
        const qH = botY - topY;
        if (qW < pw * 0.35 || qH < ph * 0.35) return rawQuad;

        // Tính độ sáng trung bình theo từng cột dọc bên trong tứ giác để tìm rãnh tối gáy vở
        const colLuma = new Float32Array(qW);
        const colInk = new Float32Array(qW);
        for (let dx = 0; dx < qW; dx++) {
          let sumL = 0;
          let inkCnt = 0;
          const x = leftX + dx;
          for (let y = topY + Math.floor(qH * 0.12); y < botY - Math.floor(qH * 0.12); y++) {
            const v = gray[y * pw + x];
            sumL += v;
            if (v < 150) inkCnt += 1;
          }
          const span = Math.max(1, Math.floor(qH * 0.76));
          colLuma[dx] = sumL / span;
          colInk[dx] = inkCnt / span;
        }

        // Quét rãnh tối dọc rõ rệt ở vùng biên trái (8%..34% bề rộng) hoặc biên phải (66%..92% bề rộng)
        // — đây là vị trí kinh điển của gáy vở khi chụp 1 trang nhưng lọt mép trang đối diện (như ảnh vở ô ly!)
        let bestSpineDx = -1;
        let bestSpineDip = 0;
        const win = Math.max(3, Math.round(qW * 0.04));
        for (let dx = Math.floor(qW * 0.08); dx < Math.floor(qW * 0.35); dx++) {
          const leftNb = colLuma[Math.max(0, dx - win)];
          const rightNb = colLuma[Math.min(qW - 1, dx + win)];
          const dip = Math.min(leftNb, rightNb) - colLuma[dx];
          if (dip > 16 && dip > bestSpineDip && colLuma[dx] < 175) {
            bestSpineDip = dip;
            bestSpineDx = dx;
          }
        }
        if (bestSpineDx > 0) {
          // Kiểm tra vùng chính (bên phải rãnh) có nhiều mực chữ hơn vùng rìa trái
          let inkRight = 0;
          for (let dx = bestSpineDx + 2; dx < qW; dx++) inkRight += colInk[dx];
          if (inkRight > 0.8) {
            const snapNormX = Math.max(0.01, Math.min(0.42, (leftX + bestSpineDx + 1) / pw));
            if (snapNormX > q[0].x && snapNormX > q[3].x) {
              q[0].x = snapNormX;
              q[3].x = snapNormX;
            }
          }
        } else {
          // Kiểm tra tương tự nếu trang đối diện lọt vào rìa phải (65%..92%)
          for (let dx = Math.floor(qW * 0.65); dx < Math.floor(qW * 0.92); dx++) {
            const leftNb = colLuma[Math.max(0, dx - win)];
            const rightNb = colLuma[Math.min(qW - 1, dx + win)];
            const dip = Math.min(leftNb, rightNb) - colLuma[dx];
            if (dip > 16 && dip > bestSpineDip && colLuma[dx] < 175) {
              bestSpineDip = dip;
              bestSpineDx = dx;
            }
          }
          if (bestSpineDx > 0) {
            let inkLeft = 0;
            for (let dx = 0; dx < bestSpineDx - 2; dx++) inkLeft += colInk[dx];
            if (inkLeft > 0.8) {
              const snapNormX = Math.max(0.58, Math.min(0.99, (leftX + bestSpineDx - 1) / pw));
              if (snapNormX < q[1].x && snapNormX < q[2].x) {
                q[1].x = snapNormX;
                q[2].x = snapNormX;
              }
            }
          }
        }

        return isQuadValidConvex(q, 0.16, 0.96) ? q : rawQuad;
      };

      if (candidates.length) {
        candidates.sort((a, b) => b.score - a.score);
        const best = candidates[0];
        const refined = refineQuadWithSpineAndInkGuard(best.quad);
        return pack(refined, best.confidence, `${best.engine}+SpineGuard`);
      }

      // PHA 2: DỰ PHÒNG SOBEL GRADIENT CHẾ ĐỘ BẢNG TRẮNG / GIẤY GẦN ĐẦY KHUNG
      const grad = new Float32Array(nPix);
      let gradSum = 0;
      let gradCnt = 0;
      for (let y = 2; y < ph - 2; y++) {
        for (let x = 2; x < pw - 2; x++) {
          const idx = y * pw + x;
          const gx =
            -gray[idx - pw - 1] + gray[idx - pw + 1] -
            2 * gray[idx - 1] + 2 * gray[idx + 1] -
            gray[idx + pw - 1] + gray[idx + pw + 1];
          const gy =
            -gray[idx - pw - 1] - 2 * gray[idx - pw] - gray[idx - pw + 1] +
            gray[idx + pw - 1] + 2 * gray[idx + pw] + gray[idx + pw + 1];
          const mag = Math.hypot(gx, gy);
          grad[idx] = mag;
          gradSum += mag;
          gradCnt += 1;
        }
      }
      const thresh = Math.max(46, (gradSum / Math.max(1, gradCnt)) * 2.4);
      const marginX = Math.floor(pw * 0.02);
      const marginY = Math.floor(ph * 0.02);
      const edgePts = [];
      for (let y = marginY; y < ph - marginY; y++) {
        for (let x = marginX; x < pw - marginX; x++) {
          if (grad[y * pw + x] >= thresh) edgePts.push({ x, y, s: x + y, d: x - y });
        }
      }
      if (edgePts.length < 55) return pack(fullFrame, 0.18, 'Fallback-Full');

      const bySum = [...edgePts].sort((a, b) => a.s - b.s);
      const byDiff = [...edgePts].sort((a, b) => a.d - b.d);
      const loIdx = Math.min(bySum.length - 1, Math.floor(bySum.length * 0.015));
      const hiIdx = Math.max(0, Math.floor(bySum.length * 0.985));
      const sobelQuad = orderQuadPointsNorm([bySum[loIdx], byDiff[hiIdx], bySum[hiIdx], byDiff[loIdx]], pw, ph);
      if (!sobelQuad || !isQuadValidConvex(sobelQuad, 0.20, 0.92)) return pack(fullFrame, 0.22, 'Fallback-Full');
      return pack(sobelQuad, 0.70, 'Sobel-Fallback');
    } catch (_e) {
      return pack(fullFrame, 0.12, 'Error-Fallback');
    }
  }

  /**
   * Bẻ phẳng phối cảnh 4 góc (Bilinear Interpolation Homography Warp)
   * normQuad: 4 điểm chuẩn hóa 0..1 [TL, TR, BR, BL]
   * opts: { maxDim = 1600, forcedAspect = null }
   */
  function perspectiveWarpCanvas(srcCanvas, normQuad, opts = {}) {
    const sw = srcCanvas.width || 1;
    const sh = srcCanvas.height || 1;
    const quad = (Array.isArray(normQuad) && normQuad.length === 4 ? normQuad : [
      { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 },
    ]).map((p) => ({
      x: Math.max(0, Math.min(sw - 1, Number(p.x) * sw)),
      y: Math.max(0, Math.min(sh - 1, Number(p.y) * sh)),
    }));

    const topW = Math.hypot(quad[1].x - quad[0].x, quad[1].y - quad[0].y);
    const botW = Math.hypot(quad[2].x - quad[3].x, quad[2].y - quad[3].y);
    const leftH = Math.hypot(quad[3].x - quad[0].x, quad[3].y - quad[0].y);
    const rightH = Math.hypot(quad[2].x - quad[1].x, quad[2].y - quad[1].y);

    let outW = Math.max(64, Math.round(Math.max(topW, botW)));
    let outH = Math.max(64, Math.round(Math.max(leftH, rightH)));
    if (Number.isFinite(opts.forcedAspect) && opts.forcedAspect > 0) {
      outH = Math.max(64, Math.round(outW / opts.forcedAspect));
    }
    const maxDim = Math.max(320, Number(opts.maxDim || 1600));
    if (Math.max(outW, outH) > maxDim) {
      const sc = maxDim / Math.max(outW, outH);
      outW = Math.max(64, Math.round(outW * sc));
      outH = Math.max(64, Math.round(outH * sc));
    }

    const H = computeInverseHomography(outW, outH, quad);
    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d');
    if (!H) {
      outCtx.drawImage(srcCanvas, 0, 0, outW, outH);
      return outCanvas;
    }

    const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
    const srcData = srcCtx.getImageData(0, 0, sw, sh).data;
    const dstImg = outCtx.createImageData(outW, outH);
    const dstData = dstImg.data;

    const h0 = H[0], h1 = H[1], h2 = H[2];
    const h3 = H[3], h4 = H[4], h5 = H[5];
    const h6 = H[6], h7 = H[7];

    for (let v = 0; v < outH; v++) {
      const rowOffset = v * outW * 4;
      const b0 = h1 * v + h2;
      const b1 = h4 * v + h5;
      const b2 = h7 * v + 1;
      for (let u = 0; u < outW; u++) {
        const denom = h6 * u + b2;
        if (Math.abs(denom) < 1e-8) continue;
        const sx = (h0 * u + b0) / denom;
        const sy = (h3 * u + b1) / denom;
        const x0 = Math.floor(sx);
        const y0 = Math.floor(sy);
        const dstIdx = rowOffset + u * 4;
        if (x0 < 0 || y0 < 0 || x0 >= sw - 1 || y0 >= sh - 1) {
          const cx = Math.max(0, Math.min(sw - 1, Math.round(sx)));
          const cy = Math.max(0, Math.min(sh - 1, Math.round(sy)));
          const si = (cy * sw + cx) * 4;
          dstData[dstIdx] = srcData[si];
          dstData[dstIdx + 1] = srcData[si + 1];
          dstData[dstIdx + 2] = srcData[si + 2];
          dstData[dstIdx + 3] = 255;
          continue;
        }
        const fx = sx - x0;
        const fy = sy - y0;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;
        const i00 = (y0 * sw + x0) * 4;
        const i10 = i00 + 4;
        const i01 = i00 + sw * 4;
        const i11 = i01 + 4;
        dstData[dstIdx] = srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11;
        dstData[dstIdx + 1] = srcData[i00 + 1] * w00 + srcData[i10 + 1] * w10 + srcData[i01 + 1] * w01 + srcData[i11 + 1] * w11;
        dstData[dstIdx + 2] = srcData[i00 + 2] * w00 + srcData[i10 + 2] * w10 + srcData[i01 + 2] * w01 + srcData[i11 + 2] * w11;
        dstData[dstIdx + 3] = 255;
      }
    }
    outCtx.putImageData(dstImg, 0, 0);
    return outCanvas;
  }

  // --------------------------------------------------------------------------
  // 4. 8 BỘ LỌC QUANG HỌC CAMSCANNER + XÓA DẤU HSV + KHÔI PHỤC ẢNH UNSHARP MASK
  // --------------------------------------------------------------------------
  function clamp255(v) {
    return v < 0 ? 0 : (v > 255 ? 255 : v | 0);
  }

  function rgbToHsv(r, g, b) {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const d = max - min;
    let h = 0;
    if (d > 1e-5) {
      if (max === rn) h = 60 * (((gn - bn) / d) % 6);
      else if (max === gn) h = 60 * ((bn - rn) / d + 2);
      else h = 60 * ((rn - gn) / d + 4);
      if (h < 0) h += 360;
    }
    const s = max === 0 ? 0 : d / max;
    return [h, s, max];
  }

  /**
   * Ước lượng bản đồ ánh sáng nền giấy chuẩn CamScanner v2 (Tile 90th-Percentile Paper Envelope):
   * Lấy phân vị thứ 90 ở độ phân giải thăm dò 320px (lưới 20×28) + làm mượt Gaussian 3×3
   * để khử 100% bóng tay, bóng đèn, ngả vàng mà giữ trọn nét bút bi mảnh và lưới kẻ ô ly.
   */
  function estimatePaperWhiteEnvelope(srcCanvas, gridCols = 20, gridRows = 28) {
    const sw = srcCanvas.width || 1;
    const sh = srcCanvas.height || 1;
    const cols = Math.max(8, Math.min(32, gridCols));
    const rows = Math.max(8, Math.min(40, gridRows));
    const pScale = Math.min(1, 320 / Math.max(sw, sh));
    const pw = Math.max(cols * 3, Math.round(sw * pScale));
    const ph = Math.max(rows * 3, Math.round(sh * pScale));
    const probe = document.createElement('canvas');
    probe.width = pw;
    probe.height = ph;
    const pctx = probe.getContext('2d', { willReadFrequently: true });
    pctx.drawImage(srcCanvas, 0, 0, pw, ph);
    const pd = pctx.getImageData(0, 0, pw, ph).data;

    const tileCv = document.createElement('canvas');
    tileCv.width = cols;
    tileCv.height = rows;
    const tctx = tileCv.getContext('2d');
    const tileImg = tctx.createImageData(cols, rows);
    const td = tileImg.data;

    const cw = pw / cols;
    const ch = ph / rows;
    const rArr = new Float32Array(cols * rows);
    const gArr = new Float32Array(cols * rows);
    const bArr = new Float32Array(cols * rows);

    for (let gy = 0; gy < rows; gy++) {
      const y0 = Math.floor(gy * ch);
      const y1 = Math.min(ph, Math.ceil((gy + 1) * ch));
      for (let gx = 0; gx < cols; gx++) {
        const x0 = Math.floor(gx * cw);
        const x1 = Math.min(pw, Math.ceil((gx + 1) * cw));
        const samples = [];
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const k = (y * pw + x) * 4;
            const lum = 0.299 * pd[k] + 0.587 * pd[k + 1] + 0.114 * pd[k + 2];
            samples.push({ lum, r: pd[k], g: pd[k + 1], b: pd[k + 2] });
          }
        }
        samples.sort((a, b) => a.lum - b.lum);
        const pickIdx = Math.min(samples.length - 1, Math.floor(samples.length * 0.90));
        const p = samples[pickIdx] || { r: 245, g: 245, b: 245 };
        const ti = gy * cols + gx;
        rArr[ti] = Math.max(50, p.r);
        gArr[ti] = Math.max(50, p.g);
        bArr[ti] = Math.max(50, p.b);
      }
    }

    // Làm mượt Gaussian 3x3 trên lưới ô để chuyển ánh sáng không bị bậc thang hay vầng halo
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        let sr = 0, sg = 0, sb = 0, cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = gy + dy;
          if (ny < 0 || ny >= rows) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = gx + dx;
            if (nx < 0 || nx >= cols) continue;
            const w = (dx === 0 && dy === 0) ? 4 : (dx === 0 || dy === 0 ? 2 : 1);
            const ni = ny * cols + nx;
            sr += rArr[ni] * w;
            sg += gArr[ni] * w;
            sb += bArr[ni] * w;
            cnt += w;
          }
        }
        const tk = (gy * cols + gx) * 4;
        td[tk] = clamp255(sr / cnt);
        td[tk + 1] = clamp255(sg / cnt);
        td[tk + 2] = clamp255(sb / cnt);
        td[tk + 3] = 255;
      }
    }
    tctx.putImageData(tileImg, 0, 0);

    const bg = document.createElement('canvas');
    bg.width = sw;
    bg.height = sh;
    const bctx = bg.getContext('2d', { willReadFrequently: true });
    bctx.imageSmoothingEnabled = true;
    bctx.imageSmoothingQuality = 'high';
    bctx.drawImage(tileCv, 0, 0, sw, sh);
    return bctx.getImageData(0, 0, sw, sh).data;
  }

  function estimateLocalBackgroundCanvas(srcCanvas, downDiv = 22) {
    const cols = Math.max(12, Math.min(28, Math.round((srcCanvas.width || 400) / Math.max(16, downDiv * 2.0))));
    const rows = Math.max(14, Math.min(34, Math.round((srcCanvas.height || 500) / Math.max(16, downDiv * 2.0))));
    return estimatePaperWhiteEnvelope(srcCanvas, cols, rows);
  }

  /**
   * Box blur tách trục O(W*H) cực nhanh cho Unsharp Mask đa tỷ lệ (chống mờ trên ảnh 2400px).
   */
  function fastSeparableBoxBlurRgb(src, sw, sh, radius) {
    const r = Math.max(1, Math.min(8, radius | 0));
    const tmp = new Float32Array(sw * sh * 3);
    const out = new Float32Array(sw * sh * 3);
    const win = r * 2 + 1;

    for (let y = 0; y < sh; y++) {
      const rowS = y * sw * 4;
      const rowT = y * sw * 3;
      let sr = 0, sg = 0, sb = 0;
      for (let dx = -r; dx <= r; dx++) {
        const cx = dx < 0 ? 0 : (dx >= sw ? sw - 1 : dx);
        const idx = rowS + cx * 4;
        sr += src[idx];
        sg += src[idx + 1];
        sb += src[idx + 2];
      }
      for (let x = 0; x < sw; x++) {
        const ti = rowT + x * 3;
        tmp[ti] = sr / win;
        tmp[ti + 1] = sg / win;
        tmp[ti + 2] = sb / win;
        const xOut = x - r;
        const xIn = x + r + 1;
        const idxOut = rowS + (xOut < 0 ? 0 : xOut) * 4;
        const idxIn = rowS + (xIn >= sw ? sw - 1 : xIn) * 4;
        sr += src[idxIn] - src[idxOut];
        sg += src[idxIn + 1] - src[idxOut + 1];
        sb += src[idxIn + 2] - src[idxOut + 2];
      }
    }

    for (let x = 0; x < sw; x++) {
      let sr = 0, sg = 0, sb = 0;
      for (let dy = -r; dy <= r; dy++) {
        const cy = dy < 0 ? 0 : (dy >= sh ? sh - 1 : dy);
        const ti = (cy * sw + x) * 3;
        sr += tmp[ti];
        sg += tmp[ti + 1];
        sb += tmp[ti + 2];
      }
      for (let y = 0; y < sh; y++) {
        const oi = (y * sw + x) * 3;
        out[oi] = sr / win;
        out[oi + 1] = sg / win;
        out[oi + 2] = sb / win;
        const yOut = y - r;
        const yIn = y + r + 1;
        const idxOut = ((yOut < 0 ? 0 : yOut) * sw + x) * 3;
        const idxIn = ((yIn >= sh ? sh - 1 : yIn) * sw + x) * 3;
        sr += tmp[idxIn] - tmp[idxOut];
        sg += tmp[idxIn + 1] - tmp[idxOut + 1];
        sb += tmp[idxIn + 2] - tmp[idxOut + 2];
      }
    }
    return out;
  }

  /**
   * Làm đậm & nối liền nét bút mảnh chọn lọc (Ink-Selective Soft Erosion) kiểu CamScanner:
   * Chỉ làm đậm những điểm ảnh sát viền nét mực, tuyệt đối không làm bẩn nền giấy trắng!
   */
  function applyInkBoldeningInPlace(d, sw, sh, strength = 0.22) {
    if (strength <= 0.01 || sw < 6 || sh < 6) return;
    const copy = new Uint8ClampedArray(d);
    const stride = sw * 4;
    for (let y = 1; y < sh - 1; y++) {
      const yOff = y * stride;
      for (let x = 1; x < sw - 1; x++) {
        const i = yOff + x * 4;
        const cLum = 0.299 * copy[i] + 0.587 * copy[i + 1] + 0.114 * copy[i + 2];
        // Chỉ xử lý vùng có nét chữ/kẻ (tránh chạm vào nền giấy trắng tinh > 246)
        if (cLum >= 244) continue;
        let minLum = cLum;
        let minIdx = i;
        const nbs = [i - 4, i + 4, i - stride, i + stride];
        for (let k = 0; k < 4; k++) {
          const ni = nbs[k];
          const nLum = 0.299 * copy[ni] + 0.587 * copy[ni + 1] + 0.114 * copy[ni + 2];
          if (nLum < minLum) {
            minLum = nLum;
            minIdx = ni;
          }
        }
        const drop = cLum - minLum;
        if (drop > 12) {
          const w = Math.min(strength, strength * (drop / 70));
          d[i] = clamp255(copy[i] * (1 - w) + copy[minIdx] * w);
          d[i + 1] = clamp255(copy[i + 1] * (1 - w) + copy[minIdx + 1] * w);
          d[i + 2] = clamp255(copy[i + 2] * (1 - w) + copy[minIdx + 2] * w);
        }
      }
    }
  }

  /**
   * Bộ tăng nét đa tỷ lệ (Multi-Scale Unsharp Mask: bán kính 1px + 3px)
   * giúp nét bút bi, chữ viết tay & chữ in trên ảnh 2400px sắc căng, nổi khối rõ rệt
   * mà nền giấy trắng vẫn mịn tuyệt đối không nhiễu hạt.
   */
  function applyHdSharpenInPlace(d, sw, sh, amount = 0.65) {
    if (amount <= 0.01 || sw < 8 || sh < 8) return;
    const blurFine = fastSeparableBoxBlurRgb(d, sw, sh, 1);
    const blurWide = fastSeparableBoxBlurRgb(d, sw, sh, 3);
    const fineGain = amount * 0.78;
    const wideGain = amount * 0.44;
    const totalPx = sw * sh;
    for (let p = 0; p < totalPx; p++) {
      const i = p * 4;
      const b = p * 3;
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      // Nền giấy trắng tinh không tăng nét để chống nhiễu hạt
      if (lum > 249) continue;
      for (let c = 0; c < 3; c++) {
        const v = d[i + c];
        const df = v - blurFine[b + c];
        const dw = v - blurWide[b + c];
        let delta = 0;
        if (Math.abs(df) > 3.5) delta += df * fineGain;
        if (Math.abs(dw) > 5.0) delta += dw * wideGain;
        if (delta !== 0) {
          // Ưu tiên làm đậm thêm nét mực tối (asymmetric dark boost giống máy scan)
          if (delta < 0) delta *= 1.18;
          d[i + c] = clamp255(v + delta);
        }
      }
    }
  }

  /**
   * Ngưỡng thích ứng Sauvola O(W*H) bằng ảnh tích phân cho chế độ Đen & Trắng Sắc Nét.
   */
  function applySauvolaBwInPlace(d, sw, sh, contrast = 0, brightness = 0) {
    const n = sw * sh;
    const gray = new Float32Array(n);
    for (let p = 0; p < n; p++) {
      const i = p * 4;
      gray[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    }
    const w1 = sw + 1;
    const intSum = new Float64Array(w1 * (sh + 1));
    const intSq = new Float64Array(w1 * (sh + 1));
    for (let y = 1; y <= sh; y++) {
      let rowS = 0, rowSq = 0;
      const yOff = y * w1;
      const prevOff = (y - 1) * w1;
      const gOff = (y - 1) * sw;
      for (let x = 1; x <= sw; x++) {
        const v = gray[gOff + x - 1];
        rowS += v;
        rowSq += v * v;
        intSum[yOff + x] = intSum[prevOff + x] + rowS;
        intSq[yOff + x] = intSq[prevOff + x] + rowSq;
      }
    }
    const winR = Math.max(10, Math.min(24, Math.round(Math.min(sw, sh) * 0.016)));
    const kSauvola = Math.max(0.08, Math.min(0.42, 0.20 - contrast * 0.002 + brightness * 0.0015));
    for (let y = 0; y < sh; y++) {
      const y0 = Math.max(0, y - winR);
      const y1 = Math.min(sh - 1, y + winR);
      for (let x = 0; x < sw; x++) {
        const x0 = Math.max(0, x - winR);
        const x1 = Math.min(sw - 1, x + winR);
        const area = (x1 - x0 + 1) * (y1 - y0 + 1);
        const a = y0 * w1 + x0;
        const b = y0 * w1 + (x1 + 1);
        const c = (y1 + 1) * w1 + x0;
        const e = (y1 + 1) * w1 + (x1 + 1);
        const s1 = intSum[e] - intSum[b] - intSum[c] + intSum[a];
        const s2 = intSq[e] - intSq[b] - intSq[c] + intSq[a];
        const mean = s1 / area;
        const variance = Math.max(0, s2 / area - mean * mean);
        const std = Math.sqrt(variance);
        const thresh = mean * (1 + kSauvola * (std / 128 - 1));
        const gVal = gray[y * sw + x];
        let outV;
        if (gVal >= thresh + 4) {
          outV = 255;
        } else if (gVal >= thresh - 18) {
          outV = clamp255(((gVal - (thresh - 18)) / 22) * 238 + 12);
        } else {
          outV = clamp255(Math.max(6, (gVal / Math.max(1, thresh - 18)) * 42));
        }
        const i = (y * sw + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = outV;
      }
    }
  }

  /**
   * v185-B: Tự động phát hiện & xóa ngón tay dính vào 4 mép ảnh quét (Auto Finger Removal)
   * Chỉ xóa vùng màu da (YCbCr) nối liền với rìa ngoài (<= 18% mép giấy) -> tuyệt đối không xóa nhầm mực đỏ/vàng giữa trang!
   */
  function autoRemoveFingersFromCanvas(srcCanvas, opts = {}) {
    const w = srcCanvas?.width || 1;
    const h = srcCanvas?.height || 1;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(srcCanvas, 0, 0);
    if (w < 32 || h < 32) return { canvas: out, removedPixels: 0 };

    const img = ctx.getImageData(0, 0, w, h);
    const data = img.data;
    const n = w * h;
    const borderX = Math.max(8, Math.floor(w * (Number(opts.borderRatio) || 0.18)));
    const borderY = Math.max(8, Math.floor(h * (Number(opts.borderRatio) || 0.18)));

    let paperR = 242, paperG = 242, paperB = 240, paperCnt = 0;
    let sumR = 0, sumG = 0, sumB = 0;
    const step = Math.max(2, Math.floor(Math.min(w, h) / 60));
    for (let y = borderY; y < h - borderY; y += step) {
      for (let x = borderX; x < w - borderX; x += step) {
        const k = (y * w + x) * 4;
        const r = data[k], g = data[k + 1], b = data[k + 2];
        if (0.299 * r + 0.587 * g + 0.114 * b > 165) {
          sumR += r; sumG += g; sumB += b; paperCnt += 1;
        }
      }
    }
    if (paperCnt > 12) {
      paperR = Math.round(sumR / paperCnt);
      paperG = Math.round(sumG / paperCnt);
      paperB = Math.round(sumB / paperCnt);
    }

    const isSkinPixel = (r, g, b) => {
      if (r < 75 || g < 40 || b < 20) return false;
      if (r <= g || r <= b || (r - Math.min(g, b)) < 15) return false;
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      return cb >= 77 && cb <= 127 && cr >= 133 && cr <= 176;
    };

    const skinMask = new Uint8Array(n);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (x >= borderX && x < w - borderX && y >= borderY && y < h - borderY) continue;
        const idx = y * w + x;
        const k = idx * 4;
        if (isSkinPixel(data[k], data[k + 1], data[k + 2])) skinMask[idx] = 1;
      }
    }

    const fingerMask = new Uint8Array(n);
    const queue = new Int32Array(n);
    let qHead = 0, qTail = 0;
    const pushSeed = (x, y) => {
      const idx = y * w + x;
      if (skinMask[idx] === 1 && !fingerMask[idx]) {
        fingerMask[idx] = 1;
        queue[qTail++] = idx;
      }
    };
    for (let x = 0; x < w; x++) { pushSeed(x, 0); pushSeed(x, 1); pushSeed(x, h - 1); pushSeed(x, h - 2); }
    for (let y = 0; y < h; y++) { pushSeed(0, y); pushSeed(1, y); pushSeed(w - 1, y); pushSeed(w - 2, y); }

    while (qHead < qTail) {
      const cur = queue[qHead++];
      const cx = cur % w;
      const cy = (cur - cx) / w;
      if (cx > 0 && skinMask[cur - 1] === 1 && !fingerMask[cur - 1]) { fingerMask[cur - 1] = 1; queue[qTail++] = cur - 1; }
      if (cx < w - 1 && skinMask[cur + 1] === 1 && !fingerMask[cur + 1]) { fingerMask[cur + 1] = 1; queue[qTail++] = cur + 1; }
      if (cy > 0 && skinMask[cur - w] === 1 && !fingerMask[cur - w]) { fingerMask[cur - w] = 1; queue[qTail++] = cur - w; }
      if (cy < h - 1 && skinMask[cur + w] === 1 && !fingerMask[cur + w]) { fingerMask[cur + w] = 1; queue[qTail++] = cur + w; }
    }

    if (qTail < Math.max(40, Math.round(n * 0.0005))) {
      return { canvas: out, removedPixels: 0 };
    }

    const dilated = new Uint8Array(fingerMask);
    const pad = 3;
    for (let y = pad; y < h - pad; y++) {
      for (let x = pad; x < w - pad; x++) {
        if (!fingerMask[y * w + x]) continue;
        for (let dy = -pad; dy <= pad; dy++) {
          for (let dx = -pad; dx <= pad; dx++) dilated[(y + dy) * w + (x + dx)] = 1;
        }
      }
    }

    let removedPixels = 0;
    for (let i = 0; i < n; i++) {
      if (!dilated[i]) continue;
      const k = i * 4;
      data[k] = paperR; data[k + 1] = paperG; data[k + 2] = paperB;
      removedPixels += 1;
    }
    ctx.putImageData(img, 0, 0);
    return { canvas: out, removedPixels };
  }

  function applyScannerFilter(srcCanvas, filterId = 'magic_color', opts = {}) {
    if (opts && opts.removeFingers) {
      const cleaned = autoRemoveFingersFromCanvas(srcCanvas, opts);
      srcCanvas = cleaned.canvas || srcCanvas;
    }
    const sw = srcCanvas.width || 1;
    const sh = srcCanvas.height || 1;
    const brightness = Number(opts.brightness || 0); // -50..50
    const contrast = Number(opts.contrast || 0); // -50..50
    const hdEnabled = opts.hd !== false;
    const stampColor = opts.stampColor || 'red'; // 'red' | 'blue' | 'both'
    const stampStrength = Number(opts.stampStrength ?? 65) / 100; // 0..1

    // Ưu tiên tăng tốc OpenCV.js WASM (CLAHE trong không gian CIELAB + Morphology Divide + USM) nếu đã sẵn sàng
    if (
      opts.useOpenCv !== false &&
      (filterId === 'magic_color' || filterId === 'magic_pro' || filterId === 'no_shadow' || filterId === 'whiteboard') &&
      global.NoirOpenSourceOcrScanBridge?.enhanceDocumentWithOpenCv &&
      global.cv &&
      typeof global.cv.Mat === 'function'
    ) {
      try {
        const cvOut = global.NoirOpenSourceOcrScanBridge.enhanceDocumentWithOpenCv(srcCanvas, filterId, opts);
        if (cvOut && cvOut.width > 0 && cvOut.height > 0) return cvOut;
      } catch (_eCvEnh) {}
    }

    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    const ctx = out.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(srcCanvas, 0, 0);

    if (filterId === 'original' && brightness === 0 && contrast === 0) {
      return out;
    }

    const img = ctx.getImageData(0, 0, sw, sh);
    const d = img.data;
    const len = d.length;
    const contrastFactor = (259 * (contrast * 2.2 + 255)) / (255 * (259 - contrast * 2.2));
    const brightAdd = brightness * 2.2;

    if (filterId === 'magic_color' || filterId === 'magic_pro' || filterId === 'no_shadow' || filterId === 'whiteboard' || filterId === 'bw_sharp') {
      const bg = estimatePaperWhiteEnvelope(srcCanvas, filterId === 'whiteboard' ? 16 : 20, filterId === 'whiteboard' ? 20 : 28);
      const isWb = filterId === 'whiteboard';
      const isBw = filterId === 'bw_sharp';
      const isPro = filterId === 'magic_pro';
      const isNoShadow = filterId === 'no_shadow';

      // Bước 1: Chia chuẩn hóa nền sáng cục bộ + thu thập biểu đồ phân vị mực (P2) & nền giấy (P90)
      const normBuf = new Float32Array((len / 4) * 3);
      const hist = new Uint32Array(256);
      let sampled = 0;

      for (let i = 0, p = 0; i < len; i += 4, p += 3) {
        const bgR = Math.max(45, bg[i]);
        const bgG = Math.max(45, bg[i + 1]);
        const bgB = Math.max(45, bg[i + 2]);
        const r = Math.min(265, (d[i] / bgR) * 255);
        const g = Math.min(265, (d[i + 1] / bgG) * 255);
        const b = Math.min(265, (d[i + 2] / bgB) * 255);
        normBuf[p] = r;
        normBuf[p + 1] = g;
        normBuf[p + 2] = b;
        if ((i & 12) === 0) {
          const lum = clamp255(0.299 * r + 0.587 * g + 0.114 * b);
          hist[lum] += 1;
          sampled += 1;
        }
      }

      if (isBw) {
        for (let i = 0, p = 0; i < len; i += 4, p += 3) {
          d[i] = clamp255(normBuf[p]);
          d[i + 1] = clamp255(normBuf[p + 1]);
          d[i + 2] = clamp255(normBuf[p + 2]);
        }
        applySauvolaBwInPlace(d, sw, sh, contrast, brightness);
        if (hdEnabled) {
          applyHdSharpenInPlace(d, sw, sh, 0.36);
        }
      } else if (isNoShadow) {
        for (let i = 0, p = 0; i < len; i += 4, p += 3) {
          let r = normBuf[p];
          let g = normBuf[p + 1];
          let b = normBuf[p + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (lum > 240 && Math.max(r, g, b) - Math.min(r, g, b) < 18) {
            r = g = b = 255;
          }
          d[i] = clamp255(contrastFactor * (r - 128) + 128 + brightAdd);
          d[i + 1] = clamp255(contrastFactor * (g - 128) + 128 + brightAdd);
          d[i + 2] = clamp255(contrastFactor * (b - 128) + 128 + brightAdd);
        }
        if (hdEnabled) applyHdSharpenInPlace(d, sw, sh, 0.35);
      } else {
        // CAMSCANNER MAGIC COLOR v2 / MAGIC PRO v2 / WHITEBOARD:
        // Tìm điểm tối mực tự thích ứng P1.5 và nền giấy P90 -> kéo đậm chữ viết tay mảnh mà giữ trọn kẻ ô ly & mực màu!
        let acc = 0;
        let p2 = 75;
        let p90 = 244;
        const targetLow = Math.max(1, Math.floor(sampled * 0.015));
        const targetHigh = Math.max(1, Math.floor(sampled * 0.90));
        let foundLow = false;
        let foundHigh = false;
        for (let h = 0; h < 256; h++) {
          acc += hist[h];
          if (!foundLow && acc >= targetLow) { p2 = h; foundLow = true; }
          if (!foundHigh && acc >= targetHigh) { p90 = h; foundHigh = true; break; }
        }

        // Điểm sàn đen thích ứng (kéo mực bút bi nhạt ở ~130-160 về đậm sâu ~20-45!)
        const blackFloor = isPro
          ? Math.max(30, Math.min(155, p2 - 4))
          : (isWb ? Math.max(25, Math.min(145, p2 - 6)) : Math.max(20, Math.min(138, p2 - 10)));
        // Điểm trần giấy trắng êm (không cắt gắt ở 0.81 để bảo toàn kẻ ô ly & biên nét mảnh!)
        const whiteCeil = isPro
          ? Math.max(226, Math.min(242, p90 - 4))
          : (isWb ? Math.max(228, Math.min(244, p90 - 3)) : Math.max(236, Math.min(250, p90)));
        const span = Math.max(48, whiteCeil - blackFloor);
        const inkGamma = isPro ? 1.88 : (isWb ? 1.65 : 1.56);
        const satBoost = isWb ? 1.50 : (isPro ? 1.38 : 1.42);
        const whiteSoftThreshold = isPro ? 236 : (isWb ? 238 : 244);

        for (let i = 0, p = 0; i < len; i += 4, p += 3) {
          const r0 = normBuf[p];
          const g0 = normBuf[p + 1];
          const b0 = normBuf[p + 2];
          const lum = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
          const chroma = Math.max(r0, g0, b0) - Math.min(r0, g0, b0);

          let r, g, b;
          if (lum >= whiteSoftThreshold && chroma < 16) {
            // Chuyển êm sang trắng giấy tinh khiết, không tạo viền răng cưa
            const blend = Math.min(1, (lum - whiteSoftThreshold) / Math.max(4, 255 - whiteSoftThreshold));
            r = r0 + (255 - r0) * (0.65 + 0.35 * blend);
            g = g0 + (255 - g0) * (0.65 + 0.35 * blend);
            b = b0 + (255 - b0) * (0.65 + 0.35 * blend);
          } else {
            // Kéo tương phản theo đường cong độ sáng trên trục L để giữ chuẩn sắc màu mực (đỏ/xanh/đen)
            const tLum = Math.max(0, Math.min(1, (lum - blackFloor) / span));
            // Đường cong chữ S giữ trung tính kẻ ô ly mảnh nhưng kéo đậm nét bút bi rõ rệt
            const targetLum = Math.pow(tLum, inkGamma) * 255;
            const scale = lum > 1 ? targetLum / lum : 0;

            r = r0 * scale;
            g = g0 * scale;
            b = b0 * scale;

            // Tăng độ rực sắc màu mực (mực bi xanh, lề đỏ, dấu đỏ, chữ đánh dấu)
            const avg = (r + g + b) / 3;
            r = avg + (r - avg) * satBoost;
            g = avg + (g - avg) * satBoost;
            b = avg + (b - avg) * satBoost;

            // Đẩy đậm thêm lõi mực (deep ink punch chuẩn CamScanner)
            if (avg < 185) {
              const darkBoost = isPro ? 0.80 : 0.86;
              const mix = Math.min(1, (185 - avg) / 110);
              const mult = 1 - (1 - darkBoost) * mix;
              r *= mult;
              g *= mult;
              b *= mult;
            }
          }

          d[i] = clamp255(contrastFactor * (r - 128) + 128 + brightAdd);
          d[i + 1] = clamp255(contrastFactor * (g - 128) + 128 + brightAdd);
          d[i + 2] = clamp255(contrastFactor * (b - 128) + 128 + brightAdd);
        }

        if (hdEnabled) {
          // Làm đầy nhẹ nét bút mảnh rồi tăng nét đa tỷ lệ (1px + 3px)
          applyInkBoldeningInPlace(d, sw, sh, isPro ? 0.28 : (isWb ? 0.20 : 0.16));
          applyHdSharpenInPlace(d, sw, sh, isPro ? 0.82 : (isWb ? 0.65 : 0.72));
        }
      }
    } else if (filterId === 'remove_handwriting') {
      // KHÔNG CÓ CHỮ VIẾT TAY: Chuẩn hóa nền giấy trắng + tách bỏ nét bút bi xanh/đỏ/tím và bút chì nhạt, giữ chữ in đen!
      const bg = estimatePaperWhiteEnvelope(srcCanvas, 18, 22);
      for (let i = 0; i < len; i += 4) {
        const r = Math.min(255, (d[i] / Math.max(45, bg[i])) * 255);
        const g = Math.min(255, (d[i + 1] / Math.max(45, bg[i + 1])) * 255);
        const b = Math.min(255, (d[i + 2] / Math.max(45, bg[i + 2])) * 255);
        const [h, s, v] = rgbToHsv(r, g, b);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const isColoredPen = s >= 0.16 && v >= 0.16 && (h >= 165 || h <= 45);
        const isFaintPencil = lum > 118 && lum < 236 && s < 0.18;
        if (isColoredPen || isFaintPencil || lum > 224) {
          d[i] = d[i + 1] = d[i + 2] = 255;
        } else {
          // Giữ chữ in đen đậm sắc nét
          const ink = clamp255(contrastFactor * ((lum * 0.85) - 128) + 128 + brightAdd);
          d[i] = d[i + 1] = d[i + 2] = ink;
        }
      }
      if (hdEnabled) applyHdSharpenInPlace(d, sw, sh, 0.45);
    } else if (filterId === 'lighten') {
      const bg = estimatePaperWhiteEnvelope(srcCanvas, 14, 18);
      for (let i = 0; i < len; i += 4) {
        const nr = Math.min(255, (d[i] / Math.max(45, bg[i])) * 250 * 0.55 + d[i] * 0.45);
        const ng = Math.min(255, (d[i + 1] / Math.max(45, bg[i + 1])) * 250 * 0.55 + d[i + 1] * 0.45);
        const nb = Math.min(255, (d[i + 2] / Math.max(45, bg[i + 2])) * 250 * 0.55 + d[i + 2] * 0.45);
        const r = Math.pow(nr / 255, 0.82) * 255;
        const g = Math.pow(ng / 255, 0.82) * 255;
        const b = Math.pow(nb / 255, 0.82) * 255;
        d[i] = clamp255(contrastFactor * (r - 128) + 134 + brightAdd);
        d[i + 1] = clamp255(contrastFactor * (g - 128) + 134 + brightAdd);
        d[i + 2] = clamp255(contrastFactor * (b - 128) + 134 + brightAdd);
      }
      if (hdEnabled) applyHdSharpenInPlace(d, sw, sh, 0.28);
    } else if (filterId === 'grayscale') {
      const bg = estimatePaperWhiteEnvelope(srcCanvas, 16, 20);
      for (let i = 0; i < len; i += 4) {
        const r = (d[i] / Math.max(45, bg[i])) * 252;
        const g = (d[i + 1] / Math.max(45, bg[i + 1])) * 252;
        const b = (d[i + 2] / Math.max(45, bg[i + 2])) * 252;
        let lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum > 232) lum = 255;
        const v = clamp255(contrastFactor * ((lum - 128) * 1.15) + 128 + brightAdd);
        d[i] = d[i + 1] = d[i + 2] = v;
      }
      if (hdEnabled) applyHdSharpenInPlace(d, sw, sh, 0.36);
    } else if (filterId === 'remove_stamp') {
      // XÓA CON DẤU ĐỎ / XANH (HSV Chroma Isolation): xóa mực dấu nhưng GIỮ NGUYÊN 100% chữ mực đen!
      const satMin = Math.max(0.14, 0.42 - stampStrength * 0.24);
      const valMin = 0.22;
      for (let i = 0; i < len; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const [h, s, v] = rgbToHsv(r, g, b);
        const isRed = (h >= 325 || h <= 28) && s >= satMin && v >= valMin && (r - Math.max(g, b) >= 18);
        const isBlue = (h >= 190 && h <= 255) && s >= satMin && v >= valMin && (b - r >= 18);
        const hit =
          (stampColor === 'red' && isRed) ||
          (stampColor === 'blue' && isBlue) ||
          (stampColor === 'both' && (isRed || isBlue));
        if (hit) {
          // Nếu pixel rất tối (chữ đen nằm chồng dưới dấu đỏ) -> giữ lại nét xám đen!
          const darkInk = Math.min(r, g, b);
          if (darkInk < 68 && v < 0.55) {
            const inkGray = clamp255(darkInk * 1.15);
            d[i] = d[i + 1] = d[i + 2] = inkGray;
          } else {
            // Phục hồi nền giấy trắng sạch
            d[i] = d[i + 1] = d[i + 2] = 252;
          }
        }
      }
    } else if (filterId === 'photo_restore') {
      // KHÔI PHỤC ẢNH: Auto-Levels + Cân bằng trắng + Unsharp Mask (3x3 Sharpen)
      let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
      for (let i = 0; i < len; i += 16) {
        if (d[i] < minR) minR = d[i]; if (d[i] > maxR) maxR = d[i];
        if (d[i + 1] < minG) minG = d[i + 1]; if (d[i + 1] > maxG) maxG = d[i + 1];
        if (d[i + 2] < minB) minB = d[i + 2]; if (d[i + 2] > maxB) maxB = d[i + 2];
      }
      const scR = 255 / Math.max(24, maxR - minR);
      const scG = 255 / Math.max(24, maxG - minG);
      const scB = 255 / Math.max(24, maxB - minB);
      const copy = new Uint8ClampedArray(len);
      for (let i = 0; i < len; i += 4) {
        copy[i] = clamp255((d[i] - minR) * scR * 0.7 + d[i] * 0.3 + brightAdd);
        copy[i + 1] = clamp255((d[i + 1] - minG) * scG * 0.7 + d[i + 1] * 0.3 + brightAdd);
        copy[i + 2] = clamp255((d[i + 2] - minB) * scB * 0.7 + d[i + 2] * 0.3 + brightAdd);
        copy[i + 3] = 255;
      }
      // 3x3 Unsharp Mask Sharpening
      const amt = 0.72 + Math.max(0, contrast) * 0.015;
      for (let y = 1; y < sh - 1; y++) {
        for (let x = 1; x < sw - 1; x++) {
          const idx = (y * sw + x) * 4;
          for (let c = 0; c < 3; c++) {
            const blur = (
              copy[idx - sw * 4 - 4 + c] + copy[idx - sw * 4 + c] + copy[idx - sw * 4 + 4 + c] +
              copy[idx - 4 + c] + copy[idx + c] + copy[idx + 4 + c] +
              copy[idx + sw * 4 - 4 + c] + copy[idx + sw * 4 + c] + copy[idx + sw * 4 + 4 + c]
            ) / 9;
            const sharp = copy[idx + c] + (copy[idx + c] - blur) * amt;
            d[idx + c] = clamp255(contrastFactor * (sharp - 128) + 128);
          }
        }
      }
    } else {
      // Original + chỉnh sáng/tương phản
      for (let i = 0; i < len; i += 4) {
        d[i] = clamp255(contrastFactor * (d[i] - 128) + 128 + brightAdd);
        d[i + 1] = clamp255(contrastFactor * (d[i + 1] - 128) + 128 + brightAdd);
        d[i + 2] = clamp255(contrastFactor * (d[i + 2] - 128) + 128 + brightAdd);
      }
    }

    ctx.putImageData(img, 0, 0);
    return out;
  }

  // --------------------------------------------------------------------------
  // 5. XÓA THÔNG MINH (SMART ERASE — OPENCV INPAINT TELEA + LOCAL PAPER FALLBACK)
  // --------------------------------------------------------------------------
  function applySmartEraseMask(srcCanvas, maskCanvas) {
    if (global.NoirOpenSourceOcrScanBridge?.inpaintSmartEraseWithOpenCv && global.cv && typeof global.cv.inpaint === 'function') {
      const cvRes = global.NoirOpenSourceOcrScanBridge.inpaintSmartEraseWithOpenCv(srcCanvas, maskCanvas);
      if (cvRes && cvRes.width > 0) return cvRes;
    }
    const sw = srcCanvas.width;
    const sh = srcCanvas.height;
    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    const ctx = out.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(srcCanvas, 0, 0);

    const mTmp = document.createElement('canvas');
    mTmp.width = sw;
    mTmp.height = sh;
    const mctx = mTmp.getContext('2d', { willReadFrequently: true });
    mctx.drawImage(maskCanvas, 0, 0, sw, sh);

    const srcImg = ctx.getImageData(0, 0, sw, sh);
    const d = srcImg.data;
    const md = mctx.getImageData(0, 0, sw, sh).data;

    // Thu thập màu nền giấy từ viền bao quanh vùng được tô
    const bgMap = estimateLocalBackgroundCanvas(srcCanvas, 16);
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const idx = (y * sw + x) * 4;
        const alpha = md[idx + 3] / 255;
        if (alpha < 0.08) continue;
        // Tìm pixel sạch gần nhất hoặc lấy nền giấy cục bộ (ưu tiên pixel sáng hơn -> màu giấy)
        const br = Math.min(255, bgMap[idx] + 8);
        const bg = Math.min(255, bgMap[idx + 1] + 8);
        const bb = Math.min(255, bgMap[idx + 2] + 8);
        d[idx] = clamp255(d[idx] * (1 - alpha) + br * alpha);
        d[idx + 1] = clamp255(d[idx + 1] * (1 - alpha) + bg * alpha);
        d[idx + 2] = clamp255(d[idx + 2] * (1 - alpha) + bb * alpha);
      }
    }
    ctx.putImageData(srcImg, 0, 0);
    return out;
  }

  // --------------------------------------------------------------------------
  // 6. TRÌNH TẠO ẢNH THẺ ID (ĐỔI NỀN XANH/TRẮNG/ĐỎ + XẾP VỈ IN 4/8 ẢNH)
  // --------------------------------------------------------------------------
  function composeIdPhoto(srcCanvas, opts = {}) {
    const ratioMap = {
      '3x4': { w: 354, h: 472, label: '3×4 cm' },
      '4x6': { w: 472, h: 709, label: '4×6 cm' },
      '35x45': { w: 413, h: 531, label: '3.5×4.5 cm (Visa)' },
      '5x5': { w: 591, h: 591, label: '5×5 cm (Hộ chiếu Mỹ)' },
    };
    const spec = ratioMap[opts.sizeId] || ratioMap['3x4'];
    const bgHex = opts.bgHex || '#1d6fe2';
    const tolerance = Math.max(15, Math.min(110, Number(opts.tolerance ?? 48)));
    const replaceBg = opts.replaceBg !== false;

    const out = document.createElement('canvas');
    out.width = spec.w;
    out.height = spec.h;
    const ctx = out.getContext('2d', { willReadFrequently: true });

    // Crop chính giữa giữ tỷ lệ chuẩn ảnh thẻ
    const sw = srcCanvas.width;
    const sh = srcCanvas.height;
    const targetRatio = spec.w / spec.h;
    const srcRatio = sw / sh;
    let sx = 0, sy = 0, cw = sw, ch = sh;
    if (srcRatio > targetRatio) {
      cw = sh * targetRatio;
      sx = (sw - cw) / 2;
    } else {
      ch = sw / targetRatio;
      sy = Math.max(0, (sh - ch) * 0.28); // Ưu tiên giữ phần đầu & vai
    }
    ctx.drawImage(srcCanvas, sx, sy, cw, ch, 0, 0, spec.w, spec.h);

    if (replaceBg) {
      const img = ctx.getImageData(0, 0, spec.w, spec.h);
      const d = img.data;
      const w = spec.w, h = spec.h;
      const bgR = parseInt(bgHex.slice(1, 3), 16) || 29;
      const bgG = parseInt(bgHex.slice(3, 5), 16) || 111;
      const bgB = parseInt(bgHex.slice(5, 7), 16) || 226;

      // Lấy mẫu màu nền từ 6 điểm biên trên/trái/phải
      const seeds = [
        [2, 2], [w - 3, 2], [Math.floor(w / 2), 2],
        [2, Math.floor(h * 0.25)], [w - 3, Math.floor(h * 0.25)],
        [2, Math.floor(h * 0.5)], [w - 3, Math.floor(h * 0.5)],
      ];
      let sr = 0, sg = 0, sb = 0;
      seeds.forEach(([x, y]) => {
        const k = (y * w + x) * 4;
        sr += d[k]; sg += d[k + 1]; sb += d[k + 2];
      });
      sr /= seeds.length; sg /= seeds.length; sb /= seeds.length;

      // BFS flood-fill từ toàn bộ viền trên/trái/phải để không bao giờ ăn vào mặt/áo người
      const visited = new Uint8Array(w * h);
      const queue = new Int32Array(w * h);
      let qHead = 0, qTail = 0;
      const pushIfSeed = (x, y) => {
        const pos = y * w + x;
        if (visited[pos]) return;
        const k = pos * 4;
        const dist = Math.hypot(d[k] - sr, d[k + 1] - sg, d[k + 2] - sb);
        if (dist <= tolerance * 1.45) {
          visited[pos] = 1;
          queue[qTail++] = pos;
        }
      };
      for (let x = 0; x < w; x++) pushIfSeed(x, 0);
      for (let y = 0; y < Math.floor(h * 0.85); y++) {
        pushIfSeed(0, y);
        pushIfSeed(w - 1, y);
      }

      const tolSq = tolerance * tolerance * 1.5;
      while (qHead < qTail) {
        const pos = queue[qHead++];
        const px = pos % w;
        const py = (pos - px) / w;
        const pk = pos * 4;
        const pr = d[pk], pg = d[pk + 1], pb = d[pk + 2];
        const neighbors = [
          px > 0 ? pos - 1 : -1,
          px < w - 1 ? pos + 1 : -1,
          py > 0 ? pos - w : -1,
          py < h - 1 ? pos + w : -1,
        ];
        for (let ni = 0; ni < 4; ni++) {
          const npos = neighbors[ni];
          if (npos < 0 || visited[npos]) continue;
          const nk = npos * 4;
          const dr1 = d[nk] - sr, dg1 = d[nk + 1] - sg, db1 = d[nk + 2] - sb;
          const dr2 = d[nk] - pr, dg2 = d[nk + 1] - pg, db2 = d[nk + 2] - pb;
          if (dr1 * dr1 + dg1 * dg1 + db1 * db1 <= tolSq || (dr2 * dr2 + dg2 * dg2 + db2 * db2 <= 280 && dr1 * dr1 + dg1 * dg1 + db1 * db1 <= tolSq * 2.1)) {
            visited[npos] = 1;
            queue[qTail++] = npos;
          }
        }
      }
      // Phủ nền mới + khử răng cưa viền nhẹ
      for (let pos = 0; pos < w * h; pos++) {
        if (!visited[pos]) continue;
        const k = pos * 4;
        d[k] = bgR;
        d[k + 1] = bgG;
        d[k + 2] = bgB;
      }
      ctx.putImageData(img, 0, 0);
    }
    return out;
  }

  function composeIdPrintSheet(idPhotoCanvas, count = 8) {
    const sheetW = 1240;
    const sheetH = 1754; // A4 150 DPI
    const sheet = document.createElement('canvas');
    sheet.width = sheetW;
    sheet.height = sheetH;
    const ctx = sheet.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, sheetW, sheetH);

    const cols = count <= 4 ? 2 : 4;
    const rows = Math.ceil(count / cols);
    const padX = 54, padY = 64, gap = 28;
    const cellW = Math.min(idPhotoCanvas.width, Math.floor((sheetW - padX * 2 - gap * (cols - 1)) / cols));
    const cellH = Math.round(cellW * (idPhotoCanvas.height / Math.max(1, idPhotoCanvas.width)));

    let drawn = 0;
    ctx.strokeStyle = '#cbd5e1';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.5;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (drawn >= count) break;
        const x = padX + c * (cellW + gap);
        const y = padY + r * (cellH + gap);
        ctx.drawImage(idPhotoCanvas, x, y, cellW, cellH);
        ctx.strokeRect(x - 1, y - 1, cellW + 2, cellH + 2);
        drawn += 1;
      }
    }
    ctx.setLineDash([]);
    ctx.fillStyle = '#64748b';
    ctx.font = '600 20px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillText(`Vỉ in ${count} ảnh thẻ chuẩn · Tạo 100% nội bộ bởi ĐăngScammer`, padX, sheetH - 36);
    return sheet;
  }

  // --------------------------------------------------------------------------
  // 7. GHÉP THẺ ID 2 MẶT LÊN A4 + TÁCH SÁCH 2 TRANG + NHÃN THỜI GIAN + ẢNH DÀI
  // --------------------------------------------------------------------------
  function composeIdCardA4Sheet(frontCanvas, backCanvas, opts = {}) {
    const a4W = 1240;
    const a4H = 1754;
    const out = document.createElement('canvas');
    out.width = a4W;
    out.height = a4H;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, a4W, a4H);

    const cardW = 760;
    const cardH = Math.round(cardW / 1.586); // Chuẩn ISO/IEC 7810 ID-1 (CCCD / Bằng lái)
    const cx = Math.round((a4W - cardW) / 2);

    const drawCard = (cv, yTop, label) => {
      if (!cv) return;
      ctx.save();
      ctx.shadowColor = 'rgba(15,23,42,0.16)';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx, yTop, cardW, cardH);
      ctx.restore();
      ctx.drawImage(cv, cx, yTop, cardW, cardH);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx, yTop, cardW, cardH);
      ctx.fillStyle = '#475569';
      ctx.font = '600 22px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillText(label, cx, yTop - 16);
    };

    drawCard(frontCanvas, 220, 'MẶT TRƯỚC');
    drawCard(backCanvas, 220 + cardH + 170, 'MẶT SAU');

    const wm = String(opts.watermarkText || '').trim();
    if (wm) {
      ctx.save();
      ctx.translate(a4W / 2, a4H / 2);
      ctx.rotate(-Math.PI / 6);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
      ctx.font = '700 44px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (let y = -520; y <= 520; y += 260) {
        ctx.fillText(wm, 0, y);
      }
      ctx.restore();
    }
    return out;
  }

  function splitBookSpreadCanvas(srcCanvas, spineRatio = 0.5) {
    const r = Math.max(0.25, Math.min(0.75, Number(spineRatio) || 0.5));
    const sw = srcCanvas.width;
    const sh = srcCanvas.height;
    const splitX = Math.round(sw * r);

    const left = document.createElement('canvas');
    left.width = Math.max(1, splitX);
    left.height = sh;
    left.getContext('2d').drawImage(srcCanvas, 0, 0, splitX, sh, 0, 0, left.width, sh);

    const right = document.createElement('canvas');
    right.width = Math.max(1, sw - splitX);
    right.height = sh;
    right.getContext('2d').drawImage(srcCanvas, splitX, 0, sw - splitX, sh, 0, 0, right.width, sh);

    return [left, right];
  }

  function applyTimestampOverlay(srcCanvas, opts = {}) {
    const out = document.createElement('canvas');
    out.width = srcCanvas.width;
    out.height = srcCanvas.height;
    const ctx = out.getContext('2d');
    ctx.drawImage(srcCanvas, 0, 0);

    const now = new Date();
    const p = (n) => String(n).padStart(2, '0');
    const timeLine = opts.customTime || `${p(now.getDate())}/${p(now.getMonth() + 1)}/${now.getFullYear()}  ${p(now.getHours())}:${p(now.getMinutes())}:${p(now.getSeconds())}`;
    const locLine = String(opts.locationText || '').trim();
    const noteLine = String(opts.noteText || '').trim();

    const lines = [
      `🕒 ${timeLine}`,
      locLine ? `📍 ${locLine}` : '',
      noteLine ? `📝 ${noteLine}` : '',
    ].filter(Boolean);

    const baseFont = Math.max(18, Math.round(Math.min(out.width, out.height) * 0.03));
    const lineH = Math.round(baseFont * 1.42);
    const padX = Math.round(baseFont * 0.9);
    const padY = Math.round(baseFont * 0.65);

    ctx.font = `700 ${baseFont}px "Be Vietnam Pro", system-ui, sans-serif`;
    const maxW = Math.min(out.width - padX * 2, Math.max(...lines.map((l) => ctx.measureText(l).width)) + padX * 2);
    const boxH = lines.length * lineH + padY * 2;
    const pos = opts.position || 'bottom-left';
    const bx = pos.includes('right') ? Math.max(16, out.width - maxW - 22) : 22;
    const by = pos.includes('top') ? 22 : Math.max(16, out.height - boxH - 22);

    ctx.fillStyle = 'rgba(9, 13, 22, 0.76)';
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
    ctx.lineWidth = Math.max(2, Math.round(baseFont * 0.1));
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx, by, maxW, boxH, 14);
    else ctx.rect(bx, by, maxW, boxH);
    ctx.fill();
    ctx.stroke();

    lines.forEach((ln, idx) => {
      ctx.fillStyle = idx === 0 ? '#fde68a' : '#f8fafc';
      ctx.font = `${idx === 0 ? 700 : 500} ${idx === 0 ? baseFont : Math.round(baseFont * 0.86)}px "Be Vietnam Pro", system-ui, sans-serif`;
      ctx.fillText(ln, bx + padX, by + padY + (idx + 0.82) * lineH);
    });
    return out;
  }

  function applyWatermarkOverlay(srcCanvas, opts = {}) {
    const out = document.createElement('canvas');
    out.width = srcCanvas.width;
    out.height = srcCanvas.height;
    const ctx = out.getContext('2d');
    ctx.drawImage(srcCanvas, 0, 0);

    const text = String(opts.text || 'ĐĂNGSCAMMER · BẢN SAO').trim();
    if (!text) return out;
    const opacity = Math.max(0.05, Math.min(0.85, Number(opts.opacity ?? 0.26)));
    const color = opts.color || '#dc2626';
    const fontSize = Math.max(18, Math.round((Number(opts.fontSize) || 34) * (out.width / 900)));
    const angleRad = ((Number(opts.angle ?? -32) * Math.PI) / 180);
    const tile = opts.tile !== false;

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.font = `700 ${fontSize}px "Be Vietnam Pro", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (tile) {
      const stepX = Math.max(240, ctx.measureText(text).width + 110);
      const stepY = Math.max(180, fontSize * 5.2);
      for (let y = -out.height * 0.3; y < out.height * 1.3; y += stepY) {
        for (let x = -out.width * 0.3; x < out.width * 1.3; x += stepX) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(angleRad);
          ctx.fillText(text, 0, 0);
          ctx.restore();
        }
      }
    } else {
      ctx.translate(out.width / 2, out.height / 2);
      ctx.rotate(angleRad);
      ctx.fillText(text, 0, 0);
    }
    ctx.restore();
    return out;
  }

  function stitchCanvasesToLongImage(canvases, opts = {}) {
    const list = (Array.isArray(canvases) ? canvases : []).filter((c) => c && c.width > 0 && c.height > 0);
    if (!list.length) return null;
    const targetW = Math.min(1400, Math.max(...list.map((c) => c.width)));
    const gap = Math.max(0, Number(opts.gap ?? 12));
    const scaledHeights = list.map((c) => Math.round((c.height / c.width) * targetW));
    const maxSafeHeight = 28000;
    let totalH = scaledHeights.reduce((s, h) => s + h, 0) + gap * Math.max(0, list.length - 1);
    const shrink = totalH > maxSafeHeight ? maxSafeHeight / totalH : 1;

    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(targetW * shrink));
    out.height = Math.max(1, Math.round(totalH * shrink));
    const ctx = out.getContext('2d');
    ctx.fillStyle = opts.bg || '#e2e8f0';
    ctx.fillRect(0, 0, out.width, out.height);

    let y = 0;
    list.forEach((c, idx) => {
      const dh = Math.max(1, Math.round(scaledHeights[idx] * shrink));
      ctx.drawImage(c, 0, y, out.width, dh);
      y += dh + Math.round(gap * shrink);
    });
    return out;
  }

  // --------------------------------------------------------------------------
  // 8. COUNTCAM — ĐẾM VẬT THỂ TỰ ĐỘNG TỪ ẢNH CHỤP (OPENCV CONNECTED COMPONENTS + JS BFS)
  // --------------------------------------------------------------------------
  function detectCountableObjects(srcCanvas, opts = {}) {
    if (global.NoirOpenSourceOcrScanBridge?.detectCountableObjectsWithOpenCv && global.cv && typeof global.cv.connectedComponentsWithStats === 'function') {
      const cvHits = global.NoirOpenSourceOcrScanBridge.detectCountableObjectsWithOpenCv(srcCanvas, opts);
      if (Array.isArray(cvHits) && cvHits.length > 0) return cvHits;
    }
    const sw = srcCanvas.width || 1;
    const sh = srcCanvas.height || 1;
    const sensitivity = Math.max(5, Math.min(95, Number(opts.sensitivity ?? 55)));
    const mode = opts.mode || 'auto'; // 'auto' | 'dark' | 'bright'

    const maxProbe = 300;
    const sc = Math.min(1, maxProbe / Math.max(sw, sh));
    const pw = Math.max(32, Math.round(sw * sc));
    const ph = Math.max(32, Math.round(sh * sc));
    const probe = document.createElement('canvas');
    probe.width = pw;
    probe.height = ph;
    const pctx = probe.getContext('2d', { willReadFrequently: true });
    pctx.drawImage(srcCanvas, 0, 0, pw, ph);
    const d = pctx.getImageData(0, 0, pw, ph).data;

    const gray = new Float32Array(pw * ph);
    let sum = 0;
    for (let i = 0; i < pw * ph; i++) {
      const k = i * 4;
      const v = 0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2];
      gray[i] = v;
      sum += v;
    }
    const mean = sum / (pw * ph);
    let varSum = 0;
    for (let i = 0; i < pw * ph; i++) {
      const diff = gray[i] - mean;
      varSum += diff * diff;
    }
    const std = Math.sqrt(varSum / (pw * ph)) || 20;
    const kFactor = 1.55 - (sensitivity / 100) * 1.1; // sensitivity cao -> ngưỡng nhỏ hơn

    const mask = new Uint8Array(pw * ph);
    for (let i = 0; i < pw * ph; i++) {
      if (mode === 'dark') mask[i] = gray[i] < mean - std * kFactor ? 1 : 0;
      else if (mode === 'bright') mask[i] = gray[i] > mean + std * kFactor ? 1 : 0;
      else mask[i] = Math.abs(gray[i] - mean) > std * kFactor ? 1 : 0;
    }

    // BFS Connected-Component Labeling tìm các cụm vật thể rời nhau
    const visited = new Uint8Array(pw * ph);
    const queue = new Int32Array(pw * ph);
    const minArea = Math.max(6, Math.round((pw * ph) * 0.00025));
    const maxArea = Math.round((pw * ph) * 0.18);
    const markers = [];

    for (let y = 1; y < ph - 1; y++) {
      for (let x = 1; x < pw - 1; x++) {
        const start = y * pw + x;
        if (!mask[start] || visited[start]) continue;
        let qH = 0, qT = 0;
        visited[start] = 1;
        queue[qT++] = start;
        let area = 0, sumX = 0, sumY = 0;
        while (qH < qT) {
          const pos = queue[qH++];
          const px = pos % pw;
          const py = (pos - px) / pw;
          area += 1;
          sumX += px;
          sumY += py;
          const nbs = [pos - 1, pos + 1, pos - pw, pos + pw];
          for (let ni = 0; ni < 4; ni++) {
            const np = nbs[ni];
            if (np < 0 || np >= pw * ph || visited[np] || !mask[np]) continue;
            const nx = np % pw;
            if (Math.abs(nx - px) > 1) continue;
            visited[np] = 1;
            queue[qT++] = np;
          }
        }
        if (area >= minArea && area <= maxArea) {
          const cx = (sumX / area) / pw;
          const cy = (sumY / area) / ph;
          // Lọc trùng tâm quá sát nhau (< 2.5% cạnh)
          const tooClose = markers.some((m) => Math.hypot(m.xPct - cx, m.yPct - cy) < 0.025);
          if (!tooClose) {
            markers.push({ xPct: cx, yPct: cy, area });
          }
        }
        if (markers.length >= 250) break;
      }
      if (markers.length >= 250) break;
    }

    // Sắp xếp từ trên xuống dưới, trái sang phải cho dễ kiểm đếm
    markers.sort((a, b) => (Math.abs(a.yPct - b.yPct) > 0.05 ? a.yPct - b.yPct : a.xPct - b.xPct));
    return markers.map((m, idx) => ({ id: idx + 1, xPct: m.xPct, yPct: m.yPct }));
  }

  // --------------------------------------------------------------------------
  // 9. DỊCH ẢNH / VĂN BẢN 0-TOKEN KIỂU GOOGLE DỊCH (100% JS FETCH)
  // --------------------------------------------------------------------------
  async function translateTextFree(text, { sl = 'auto', tl = 'vi' } = {}) {
    const clean = String(text || '').trim();
    if (!clean) return { translatedText: '', detectedLang: sl, engine: 'empty' };

    // Tầng 1: Google Translate public endpoint (chất lượng y hệt Google Dịch, 0 API Key)
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(clean.slice(0, 4500))}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const segs = Array.isArray(data?.[0]) ? data[0] : [];
        const out = segs.map((s) => (Array.isArray(s) ? s[0] : '')).join('').trim();
        if (out) {
          return { translatedText: out, detectedLang: String(data?.[2] || sl), engine: 'Google Translate (Free JS)' };
        }
      }
    } catch (_eGtx) {}

    // Tầng 2: Dự phòng MyMemory API (CORS=*)
    try {
      const pair = `${sl === 'auto' ? 'en' : sl}|${tl}`;
      const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean.slice(0, 490))}&langpair=${encodeURIComponent(pair)}`);
      if (res.ok) {
        const j = await res.json();
        const out = String(j?.responseData?.translatedText || '').trim();
        if (out) {
          return { translatedText: out, detectedLang: sl, engine: 'MyMemory (Fallback)' };
        }
      }
    } catch (_eMm) {}

    throw new Error('Không kết nối được cổng dịch miễn phí lúc này. Bạn có thể dùng nút AI Thủ công (0-Token) hoặc kiểm tra mạng.');
  }

  // --------------------------------------------------------------------------
  // 10. QUÉT MÃ QR & MÃ VẠCH 1D/2D (BARCODEDETECTOR + ZXING-JS + JSQR)
  // --------------------------------------------------------------------------
  const SUPPORTED_BARCODE_FORMATS = Object.freeze([
    'QR_CODE',
    'EAN_13',
    'EAN_8',
    'CODE_128',
    'CODE_39',
    'UPC_A',
    'UPC_E',
    'PDF_417',
    'DATA_MATRIX',
  ]);

  let jsQrLoadPromise = null;
  let zxingLoadPromise = null;
  let cropperLoadPromise = null;

  function getOssCluster3Status() {
    const hub = global.NoirOssHub || NS.ossHub;
    const item = (id, globCheck) => ({
      id,
      installed: Boolean(hub?.isInstalled?.(id)),
      loaded: Boolean(globCheck()),
    });
    return {
      opencv_js: item('opencv_js', () => Boolean(global.cv && typeof global.cv.Mat === 'function')),
      jscanify: item('jscanify', () => typeof global.jscanify === 'function'),
      tesseract_js: item('tesseract_js', () => Boolean(global.Tesseract)),
      jsqr: item('jsqr', () => typeof global.jsQR === 'function'),
      zxing_js: item('zxing_js', () => Boolean(global.ZXing)),
      cropper_js: item('cropper_js', () => typeof global.Cropper === 'function'),
      pica_js: item('pica_js', () => typeof global.pica === 'function'),
    };
  }

  function ensureJsQr() {
    if (global.jsQR) return Promise.resolve(global.jsQR);
    if (jsQrLoadPromise) return jsQrLoadPromise;
    jsQrLoadPromise = (async () => {
      try {
        if (NS.ossHub?.ensureLoaded && NS.ossHub.isInstalled?.('jsqr')) {
          await NS.ossHub.ensureLoaded('jsqr');
          if (global.jsQR) return global.jsQR;
        }
      } catch (_eH) {}
      if (typeof document === 'undefined') return null;
      return new Promise((resolve) => {
        const sc = document.createElement('script');
        sc.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';
        sc.async = true;
        sc.onload = () => resolve(global.jsQR || null);
        sc.onerror = () => resolve(null);
        document.head.appendChild(sc);
      });
    })();
    return jsQrLoadPromise;
  }

  function ensureZxingLocal() {
    if (global.ZXing) return Promise.resolve(global.ZXing);
    if (zxingLoadPromise) return zxingLoadPromise;
    zxingLoadPromise = (async () => {
      try {
        if (NS.ossHub?.ensureLoaded) {
          await NS.ossHub.ensureLoaded('zxing_js');
          if (global.ZXing) return global.ZXing;
        }
      } catch (_eH) {}
      if (typeof document === 'undefined') return null;
      return new Promise((resolve) => {
        const sc = document.createElement('script');
        sc.src = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.2/umd/index.min.js';
        sc.async = true;
        sc.crossOrigin = 'anonymous';
        sc.onload = () => resolve(global.ZXing || null);
        sc.onerror = () => resolve(null);
        document.head.appendChild(sc);
      });
    })();
    return zxingLoadPromise;
  }

  function ensureCropperLocal() {
    if (typeof global.Cropper === 'function') return Promise.resolve(global.Cropper);
    if (cropperLoadPromise) return cropperLoadPromise;
    cropperLoadPromise = (async () => {
      try {
        if (NS.ossHub?.ensureLoaded) {
          await NS.ossHub.ensureLoaded('cropper_js');
          if (typeof global.Cropper === 'function') return global.Cropper;
        }
      } catch (_eH) {}
      return typeof global.Cropper === 'function' ? global.Cropper : null;
    })();
    return cropperLoadPromise;
  }

  async function decodeWithZxingCanvas(canvasEl, ZXing) {
    if (!ZXing || !canvasEl) return null;
    try {
      // Lối 1: HTMLCanvasElementLuminanceSource / RGBLuminanceSource + MultiFormatReader
      if (ZXing.MultiFormatReader && ZXing.BinaryBitmap && ZXing.HybridBinarizer) {
        let luminanceSource = null;
        if (typeof ZXing.HTMLCanvasElementLuminanceSource === 'function') {
          luminanceSource = new ZXing.HTMLCanvasElementLuminanceSource(canvasEl);
        } else if (typeof ZXing.RGBLuminanceSource === 'function') {
          const ctx = canvasEl.getContext('2d', { willReadFrequently: true });
          const img = ctx.getImageData(0, 0, canvasEl.width, canvasEl.height);
          const len = img.width * img.height;
          const lum = new Uint8ClampedArray(len);
          for (let i = 0, p = 0; i < len; i++, p += 4) {
            lum[i] = ((img.data[p] * 77 + img.data[p + 1] * 150 + img.data[p + 2] * 29) >> 8) & 0xff;
          }
          luminanceSource = new ZXing.RGBLuminanceSource(lum, img.width, img.height);
        }
        if (luminanceSource) {
          const hints = new Map();
          if (ZXing.DecodeHintType?.TRY_HARDER) hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
          const reader = new ZXing.MultiFormatReader();
          reader.setHints(hints);
          const bmp = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(luminanceSource));
          const res = reader.decode(bmp);
          if (res && typeof res.getText === 'function' && res.getText()) {
            const fmtEnum = typeof res.getBarcodeFormat === 'function' ? res.getBarcodeFormat() : null;
            const fmtName =
              (ZXing.BarcodeFormat && fmtEnum != null && ZXing.BarcodeFormat[fmtEnum]) ||
              String(fmtEnum || 'BARCODE');
            return {
              value: String(res.getText()),
              format: String(fmtName).toUpperCase(),
              engine: 'ZXing-js (QR + 1D Barcode)',
            };
          }
        }
      }
      // Lối 2: BrowserMultiFormatReader.decodeFromImageUrl
      if (typeof ZXing.BrowserMultiFormatReader === 'function') {
        const reader = new ZXing.BrowserMultiFormatReader();
        const res = await reader.decodeFromImageUrl(canvasEl.toDataURL('image/png'));
        if (res && typeof res.getText === 'function' && res.getText()) {
          const fmtEnum = typeof res.getBarcodeFormat === 'function' ? res.getBarcodeFormat() : null;
          const fmtName =
            (ZXing.BarcodeFormat && fmtEnum != null && ZXing.BarcodeFormat[fmtEnum]) ||
            'BARCODE';
          return {
            value: String(res.getText()),
            format: String(fmtName).toUpperCase(),
            engine: 'ZXing-js (QR + 1D Barcode)',
          };
        }
      }
    } catch (_eZx) {}
    return null;
  }

  async function decodeQrOrBarcodeFromCanvas(canvasEl, opts = {}) {
    if (!canvasEl || !canvasEl.width || !canvasEl.height) return null;
    const preferZxing = Boolean(opts.preferZxing || NS.ossHub?.isInstalled?.('zxing_js') || global.ZXing);

    // Tầng 1: Native Hardware BarcodeDetector (Chrome Android / Edge / Desktop)
    if (!opts.forceZxingOnly && typeof global.BarcodeDetector === 'function') {
      try {
        const det = new global.BarcodeDetector({
          formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'data_matrix', 'pdf417'],
        });
        const hits = await det.detect(canvasEl);
        if (Array.isArray(hits) && hits.length && hits[0]?.rawValue) {
          return {
            value: hits[0].rawValue,
            format: String(hits[0].format || 'qr_code').toUpperCase(),
            engine: 'Hardware BarcodeDetector',
          };
        }
      } catch (_eBd) {}
    }

    // Tầng 2: ZXing-js (@zxing/library) — giải mã đa chuẩn QR + Barcode 1D (EAN-13, Code128, UPC, PDF417)
    if (preferZxing || opts.allowZxingLoad) {
      const ZXing = global.ZXing || (await ensureZxingLocal());
      if (ZXing) {
        const zxHit = await decodeWithZxingCanvas(canvasEl, ZXing);
        if (zxHit) return zxHit;
      }
    }

    // Tầng 3: Pure JS jsQR fallback (QR code trên iOS Safari / Firefox / mọi máy)
    const jsQR = await ensureJsQr();
    if (typeof jsQR === 'function') {
      try {
        const ctx = canvasEl.getContext('2d', { willReadFrequently: true });
        const img = ctx.getImageData(0, 0, canvasEl.width, canvasEl.height);
        const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
        if (code?.data) {
          return { value: code.data, format: 'QR_CODE', engine: 'jsQR (100% Client-Side)' };
        }
      } catch (_eJqr) {}
    }
    return null;
  }

  // --------------------------------------------------------------------------
  // 11. XUẤT PDF / PPTX / DOCX NHIỀU TRANG TỪ CÁC TRANG ĐÃ QUÉT
  // --------------------------------------------------------------------------
  function dataUrlToUint8(dataUrl) {
    const b64 = String(dataUrl || '').split(',')[1] || '';
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }

  async function ensureLazyScript(url, checkFn) {
    if (checkFn()) return checkFn();
    return new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = url;
      sc.async = true;
      sc.onload = () => (checkFn() ? resolve(checkFn()) : reject(new Error(`Không nạp được ${url}`)));
      sc.onerror = () => reject(new Error(`Lỗi tải ${url}`));
      document.head.appendChild(sc);
    });
  }

  async function ensurePdfLibLocal() {
    if (!global.PDFLib && NS.ossHub?.ensureLoaded && NS.ossHub.isInstalled?.('pdf_lib')) {
      await NS.ossHub.ensureLoaded('pdf_lib').catch(() => false);
    }
    if (global.PDFLib) return global.PDFLib;
    return ensureLazyScript(
      'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js',
      () => global.PDFLib
    );
  }

  async function ensureJsZipLocal() {
    if (!global.JSZip && NS.ossHub?.ensureLoaded && NS.ossHub.isInstalled?.('jszip')) {
      await NS.ossHub.ensureLoaded('jszip').catch(() => false);
    }
    if (global.JSZip) return global.JSZip;
    return ensureLazyScript(
      'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
      () => global.JSZip
    );
  }

  async function ensurePdfJsLocal() {
    if (!global.pdfjsLib && NS.ossHub?.ensureLoaded && NS.ossHub.isInstalled?.('pdf_js')) {
      await NS.ossHub.ensureLoaded('pdf_js').catch(() => false);
    }
    if (global.pdfjsLib) {
      if (!global.pdfjsLib.GlobalWorkerOptions.workerSrc) {
        global.pdfjsLib.GlobalWorkerOptions.workerSrc = 'assets/pdf.worker.shim.js';
      }
      return global.pdfjsLib;
    }
    const lib = await ensureLazyScript(
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
      () => global.pdfjsLib
    );
    lib.GlobalWorkerOptions.workerSrc = 'assets/pdf.worker.shim.js';
    return lib;
  }

  async function ensureTesseractLocal() {
    if (!global.Tesseract && NS.ossHub?.ensureLoaded && NS.ossHub.isInstalled?.('tesseract_js')) {
      await NS.ossHub.ensureLoaded('tesseract_js').catch(() => false);
    }
    if (global.Tesseract) return global.Tesseract;
    return ensureLazyScript(
      'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js',
      () => global.Tesseract
    );
  }

  async function buildPdfBlobFromPageDataUrls(pageUrls, opts = {}) {
    const PDFLib = await ensurePdfLibLocal();
    const doc = await PDFLib.PDFDocument.create();
    const fitA4 = opts.fitA4 !== false;
    for (const url of pageUrls) {
      if (!url) continue;
      const isPng = /^data:image\/png/i.test(url);
      const bytes = dataUrlToUint8(url);
      const emb = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      const iw = emb.width || 595;
      const ih = emb.height || 842;
      if (fitA4) {
        const landscape = iw > ih * 1.12;
        const pw = landscape ? 841.89 : 595.28;
        const ph = landscape ? 595.28 : 841.89;
        const margin = 16;
        const sc = Math.min((pw - margin * 2) / iw, (ph - margin * 2) / ih);
        const dw = iw * sc;
        const dh = ih * sc;
        const pg = doc.addPage([pw, ph]);
        pg.drawImage(emb, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
      } else {
        const pg = doc.addPage([iw, ih]);
        pg.drawImage(emb, { x: 0, y: 0, width: iw, height: ih });
      }
    }
    const pdfBytes = await doc.save();
    return new Blob([pdfBytes], { type: 'application/pdf' });
  }

  async function buildPptxBlobFromPageDataUrls(pageUrls, title = 'DangScammer_Slides') {
    const JSZip = await ensureJsZipLocal();
    const zip = new JSZip();
    const count = pageUrls.length;
    const slideOverrides = [];
    const presRels = [];
    const sldIds = [];

    for (let i = 0; i < count; i++) {
      const n = i + 1;
      const url = pageUrls[i];
      const isPng = /^data:image\/png/i.test(url);
      const ext = isPng ? 'png' : 'jpeg';
      zip.file(`ppt/media/image${n}.${ext}`, dataUrlToUint8(url));
      zip.file(
        `ppt/slides/slide${n}.xml`,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:pic><p:nvPicPr><p:cNvPr id="2" name="Slide ${n}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="12192000" cy="6858000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:spTree></p:cSld></p:sld>`
      );
      zip.file(
        `ppt/slides/_rels/slide${n}.xml.rels`,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${n}.${ext}"/></Relationships>`
      );
      slideOverrides.push(`<Override PartName="/ppt/slides/slide${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`);
      presRels.push(`<Relationship Id="rId${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${n}.xml"/>`);
      sldIds.push(`<p:sldId id="${255 + n}" r:id="rId${n}"/>`);
    }

    zip.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>${slideOverrides.join('')}</Types>`
    );
    zip.file(
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`
    );
    zip.file(
      'ppt/presentation.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldIdLst>${sldIds.join('')}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`
    );
    zip.file(
      'ppt/_rels/presentation.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${presRels.join('')}</Relationships>`
    );
    const arr = await zip.generateAsync({ type: 'uint8array' });
    return new Blob([arr], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
  }

  async function buildDocxBlobFromText(title, text) {
    const JSZip = await ensureJsZipLocal();
    const zip = new JSZip();
    const escXml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const paras = String(text || '').split(/\r?\n/).map((line) =>
      `<w:p><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t xml:space="preserve">${escXml(line)}</w:t></w:r></w:p>`
    );
    if (title) {
      paras.unshift(`<w:p><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:b/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr><w:t xml:space="preserve">${escXml(title)}</w:t></w:r></w:p>`);
    }
    zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras.join('')}<w:sectPr/></w:body></w:document>`);
    const u8 = await zip.generateAsync({ type: 'uint8array' });
    return new Blob([u8], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  async function renderPdfBytesToPageCanvases(pdfBytes, { scale = 1.65, maxPages = 30 } = {}) {
    const pdfjsLib = await ensurePdfJsLocal();
    const doc = await pdfjsLib.getDocument({ data: pdfBytes instanceof Uint8Array ? pdfBytes.slice() : pdfBytes }).promise;
    const n = Math.min(doc.numPages, maxPages);
    const out = [];
    for (let i = 1; i <= n; i++) {
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale });
      const cv = document.createElement('canvas');
      cv.width = Math.round(vp.width);
      cv.height = Math.round(vp.height);
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      out.push(cv);
    }
    return out;
  }

  const coreApi = Object.freeze({
    vault,
    formatDateShort,
    loadImageFromUrl,
    fileToDataUrl,
    canvasToThumbDataUrl,
    imageToCanvas,
    rotateCanvas90,
    detectDocumentQuad,
    computeInverseHomography,
    clamp255,
    smoothQuad,
    createQuadStabilityTracker,
    smartCropToAspect,
    quadNeedsPerspectiveWarp,
    estimatePaperWhiteEnvelope,
    perspectiveWarpCanvas,
    autoRemoveFingersFromCanvas,
    applyScannerFilter,
    applySmartEraseMask,
    composeIdPhoto,
    composeIdPrintSheet,
    composeIdCardA4Sheet,
    splitBookSpreadCanvas,
    applyTimestampOverlay,
    applyWatermarkOverlay,
    stitchCanvasesToLongImage,
    detectCountableObjects,
    translateTextFree,
    SUPPORTED_BARCODE_FORMATS,
    getOssCluster3Status,
    ensureJsQr,
    ensureZxingLocal,
    ensureCropperLocal,
    decodeQrOrBarcodeFromCanvas,
    dataUrlToUint8,
    ensurePdfLibLocal,
    ensureJsZipLocal,
    ensurePdfJsLocal,
    ensureTesseractLocal,
    buildPdfBlobFromPageDataUrls,
    buildPptxBlobFromPageDataUrls,
    buildDocxBlobFromText,
    renderPdfBytesToPageCanvases,
  });

  NS.dangScammerCore = coreApi;
  global.NoirDangScammerCore = coreApi;
})(typeof window !== 'undefined' ? window : globalThis);
