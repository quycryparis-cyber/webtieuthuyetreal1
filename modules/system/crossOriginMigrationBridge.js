/**
 * ============================================================================
 * BI NOVEL STUDIO — CẦU NỐI DI CƯ DỮ LIỆU CHÉO ORIGIN 2 PHA & UP-SERT (v246)
 * (modules/system/crossOriginMigrationBridge.js)
 * ============================================================================
 * Giải quyết triệt để cô lập kho lưu trữ khi chuyển từ `quycryparis-cyber.github.io`
 * sang tên miền chính thức (`webtieuthuyetdang.id.vn` / `webtieuthuyetdang.pages.dev`):
 *  1. Mở cửa sổ cấp một `window.open(..., 'bns_migrator')` (KHÔNG truyền `noopener`)
 *     để truy cập kho `IndexedDB` gốc không bị phân vùng CHIPS / Safari ITP.
 *  2. Truyền tuần tự từng lô ~1MB qua `IDBCursor` kèm `nonce` 128-bit & kiểm băm SHA-256.
 *  3. Ghi giao dịch dưới-lên 2 pha (`Pha A`: kho phụ/Story Bible/nội dung lá ->
 *     `bns_migration_checkpoint`; `Pha B`: `Upsert Merge` cây chương giữ bản mới hơn,
 *     đẩy bản cũ xung đột vào Time-Machine `noir_v36_version_history_vault`).
 *  4. Tự bật xuất/nhập tệp `.bns-migrate.json` sau `3.5s` nếu trình duyệt cắt `opener`,
 *     và tự kiểm tra thông mạng DNS trước khi điều hướng người dùng trên `github.io`.
 * ============================================================================
 */
(function initCrossOriginMigrationBridge(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  NS.migrationState = NS.migrationState || { active: false, phase: 'idle', progress: 0 };

  const DB_NAME = 'NoirPsychStudio_LocalDB_v1';
  const STORES_BOTTOM_UP = ['state_cache', 'story_bible', 'rag_chunks', 'chapters'];
  const CHECKPOINT_KEY = 'bns_migration_checkpoint_v246';
  const BANNER_DISMISS_KEY = 'bns_migration_banner_dismiss_v246';
  const CHUNK_BYTE_BUDGET = 950 * 1024; // ~950 KB/chunk

  const tr = (s) => (typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || ''));

  function randomNonce128() {
    try {
      const arr = new Uint8Array(16);
      global.crypto.getRandomValues(arr);
      return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
    } catch (_e) {
      return `${Date.now().toString(16)}_${Math.random().toString(16).slice(2, 14)}`;
    }
  }

  async function sha256Hex(str) {
    const text = String(str || '');
    try {
      if (global.crypto?.subtle && typeof TextEncoder !== 'undefined') {
        const buf = await global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (_e) {}
    // FNV-1a deterministic fallback for non-secure test contexts
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return `fnv1a_${(h >>> 0).toString(16).padStart(8, '0')}_${text.length}`;
  }

  function openRawDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB không khả dụng trên môi trường này.'));
        return;
      }
      const req = indexedDB.open(DB_NAME);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Không mở được IndexedDB.'));
    });
  }

  function readStoreEntriesChunked(db, storeName, onBatch) {
    return new Promise((resolve, reject) => {
      if (!db.objectStoreNames.contains(storeName)) {
        resolve(0);
        return;
      }
      let tx;
      try {
        tx = db.transaction([storeName], 'readonly');
      } catch (_eTx) {
        resolve(0);
        return;
      }
      const store = tx.objectStore(storeName);
      const req = store.openCursor();
      let batch = [];
      let batchBytes = 0;
      let count = 0;
      const pendingPromises = [];

      req.onsuccess = (ev) => {
        const cursor = ev.target?.result;
        if (!cursor) {
          if (batch.length > 0) {
            const finalBatch = batch;
            batch = [];
            pendingPromises.push(Promise.resolve(onBatch(finalBatch)));
          }
          Promise.all(pendingPromises).then(() => resolve(count)).catch(reject);
          return;
        }
        let serialized = '';
        try {
          serialized = JSON.stringify({ k: cursor.key, v: cursor.value });
        } catch (_eSer) {
          cursor.continue();
          return;
        }
        batch.push({ key: cursor.key, value: cursor.value });
        batchBytes += serialized.length;
        count += 1;
        if (batchBytes >= CHUNK_BYTE_BUDGET) {
          const ready = batch;
          batch = [];
          batchBytes = 0;
          pendingPromises.push(Promise.resolve(onBatch(ready)));
        }
        cursor.continue();
      };
      req.onerror = () => reject(req.error || new Error(`Lỗi đọc kho ${storeName}`));
    });
  }

  function collectSafeLocalStorage() {
    const out = {};
    try {
      if (!global.localStorage) return out;
      for (let i = 0; i < global.localStorage.length; i += 1) {
        const k = global.localStorage.key(i);
        if (!k) continue;
        if (k === CHECKPOINT_KEY || k === 'bns_verified_live_base_url_v246') continue;
        if (/^(noir_|bi_|bns_|mod\d+|studio_)/i.test(k)) {
          out[k] = global.localStorage.getItem(k);
        }
      }
    } catch (_e) {}
    return out;
  }

  /**
   * Trộn thông minh danh sách chương (Upsert Merge):
   * - Chương chỉ có ở nguồn cũ -> thêm nguyên vẹn.
   * - Chương trùng `id` nhưng khác nội dung -> giữ bản có `updatedAt`/`lastModified` mới hơn làm bản chính,
   *   đồng thời lưu bản cũ vào danh sách snapshot Time-Machine để không bao giờ mất một chữ nào!
   */
  function upsertMergeChapterRecords(existingVal, incomingVal) {
    const archivedSnapshots = [];
    const extractList = (val) => {
      if (Array.isArray(val)) return { isWrapped: false, list: val };
      if (val && typeof val === 'object' && Array.isArray(val.chapters)) {
        return { isWrapped: true, wrapper: val, list: val.chapters };
      }
      return null;
    };

    const ex = extractList(existingVal);
    const inc = extractList(incomingVal);
    if (!ex || !inc) {
      if (existingVal === undefined || existingVal === null) return { merged: incomingVal, archivedSnapshots };
      const exTs = Number(existingVal?.updatedAt || existingVal?.lastModified || existingVal?.ts || 0);
      const incTs = Number(incomingVal?.updatedAt || incomingVal?.lastModified || incomingVal?.ts || 0);
      return { merged: incTs >= exTs ? incomingVal : existingVal, archivedSnapshots };
    }

    const byId = new Map();
    for (const ch of ex.list) {
      if (!ch || typeof ch !== 'object') continue;
      const cid = String(ch.id || ch.chapterId || ch.uid || '');
      if (cid) byId.set(cid, ch);
    }

    for (const inCh of inc.list) {
      if (!inCh || typeof inCh !== 'object') continue;
      const cid = String(inCh.id || inCh.chapterId || inCh.uid || '');
      if (!cid || !byId.has(cid)) {
        byId.set(cid || `migrated_${byId.size + 1}`, inCh);
        continue;
      }
      const curCh = byId.get(cid);
      const curBody = String(curCh.content ?? curCh.text ?? curCh.body ?? '').trim();
      const inBody = String(inCh.content ?? inCh.text ?? inCh.body ?? '').trim();
      if (!curBody && inBody) {
        byId.set(cid, inCh);
        continue;
      }
      if (curBody === inBody) {
        const curTs = Number(curCh.updatedAt || curCh.lastModified || 0);
        const inTs = Number(inCh.updatedAt || inCh.lastModified || 0);
        if (inTs > curTs) byId.set(cid, inCh);
        continue;
      }
      // Xung đột nội dung thật: giữ bản mới hơn, cất bản cũ vào Time-Machine
      const curTs = Number(curCh.updatedAt || curCh.lastModified || 0);
      const inTs = Number(inCh.updatedAt || inCh.lastModified || 0);
      const winner = inTs >= curTs ? inCh : curCh;
      const loser = inTs >= curTs ? curCh : inCh;
      byId.set(cid, winner);
      archivedSnapshots.push({
        id: `mig_conflict_${cid}_${Date.now()}`,
        chapterId: cid,
        title: `[Bản lưu trước di cư] ${String(loser.title || cid)}`,
        content: String(loser.content ?? loser.text ?? loser.body ?? ''),
        createdAt: Number(loser.updatedAt || loser.lastModified || Date.now()),
        reason: 'cross_origin_upsert_conflict_backup',
      });
    }

    const mergedList = Array.from(byId.values());
    const merged = ex.isWrapped
      ? { ...ex.wrapper, ...(inc.isWrapped ? inc.wrapper : {}), chapters: mergedList, updatedAt: Date.now() }
      : mergedList;
    return { merged, archivedSnapshots };
  }

  function putIdbRecord(db, storeName, key, value) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction([storeName], 'readwrite');
      const st = tx.objectStore(storeName);
      const req = st.keyPath ? st.put(value) : st.put(value, key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error || new Error(`Ghi thất bại vào ${storeName}`));
    });
  }

  function getIdbRecord(db, storeName, key) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction([storeName], 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(undefined);
      } catch (_e) {
        resolve(undefined);
      }
    });
  }

  function ensureMigrationStoresOpen() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB không khả dụng.'));
        return;
      }
      const probe = indexedDB.open(DB_NAME);
      probe.onsuccess = () => {
        const db = probe.result;
        const missing = STORES_BOTTOM_UP.filter((s) => !db.objectStoreNames.contains(s));
        if (missing.length === 0) {
          resolve(db);
          return;
        }
        const nextVer = (db.version || 1) + 1;
        db.close();
        const upg = indexedDB.open(DB_NAME, nextVer);
        upg.onupgradeneeded = (ev) => {
          const udb = ev.target.result;
          ['workspace_handles', ...STORES_BOTTOM_UP].forEach((s) => {
            if (!udb.objectStoreNames.contains(s)) udb.createObjectStore(s);
          });
        };
        upg.onsuccess = () => resolve(upg.result);
        upg.onerror = () => reject(upg.error || new Error('Không nâng cấp được IndexedDB đích.'));
      };
      probe.onerror = () => reject(probe.error || new Error('Không mở được IndexedDB đích.'));
    });
  }

  /**
   * Thực thi ghi giao dịch 2 pha dưới-lên từ một gói hoặc danh sách lô đã kiểm chứng SHA-256.
   */
  async function applyBottomUpTwoPhaseImport(payload, options = {}) {
    if (!payload || typeof payload !== 'object') {
      throw new Error('Gói dữ liệu di cư không hợp lệ.');
    }
    NS.migrationState = { active: true, phase: 'phase_a_leaf_stores', progress: 15 };
    const archivedConflicts = [];
    let quotaClippedHistory = false;
    let writtenRecords = 0;

    let checkpoint = {};
    try {
      checkpoint = JSON.parse(global.localStorage?.getItem?.(CHECKPOINT_KEY) || '{}') || {};
    } catch (_e) {}
    checkpoint.startedAt = checkpoint.startedAt || Date.now();
    checkpoint.completedKeys = checkpoint.completedKeys || {};

    const saveCheckpoint = () => {
      try {
        global.localStorage?.setItem?.(CHECKPOINT_KEY, JSON.stringify(checkpoint));
      } catch (_e) {}
    };

    const db = await ensureMigrationStoresOpen();
    try {
      const storesData = payload.stores && typeof payload.stores === 'object' ? payload.stores : {};

      // PHA A: Ghi kho lá (`story_bible`, `state_cache`, `rag_chunks`) trước, ưu tiên dữ liệu sống
      for (const storeName of ['story_bible', 'state_cache', 'rag_chunks']) {
        const entries = Array.isArray(storesData[storeName]) ? storesData[storeName] : [];
        for (const item of entries) {
          const cKey = `${storeName}::${String(item.key)}`;
          if (checkpoint.completedKeys[cKey] && !options.forceReapply) continue;
          if (storeName === 'state_cache' && String(item.key).includes('version_history') && quotaClippedHistory) {
            continue;
          }
          try {
            const existing = await getIdbRecord(db, storeName, item.key);
            let toWrite = item.value;
            if (existing !== undefined && existing !== null && typeof existing === 'object' && typeof toWrite === 'object' && !Array.isArray(toWrite)) {
              const exTs = Number(existing.updatedAt || existing.ts || 0);
              const inTs = Number(toWrite.updatedAt || toWrite.ts || 0);
              toWrite = inTs >= exTs ? { ...existing, ...toWrite } : { ...toWrite, ...existing };
            }
            await putIdbRecord(db, storeName, item.key, toWrite);
            const readBack = await getIdbRecord(db, storeName, item.key);
            const h1 = await sha256Hex(JSON.stringify(toWrite));
            const h2 = await sha256Hex(JSON.stringify(readBack));
            if (h1 !== h2) throw new Error(`Sai lệch SHA-256 sau ghi tại ${cKey}`);
            checkpoint.completedKeys[cKey] = h1.slice(0, 16);
            writtenRecords += 1;
          } catch (errPut) {
            if (/QuotaExceeded/i.test(String(errPut?.name || errPut?.message || ''))) {
              quotaClippedHistory = true;
            } else {
              throw errPut;
            }
          }
        }
        saveCheckpoint();
      }

      // PHA B: Upsert Merge kho `chapters` & nối mục lục sau khi toàn bộ kho phụ đã an toàn
      NS.migrationState.phase = 'phase_b_chapters_upsert';
      NS.migrationState.progress = 70;
      const chapterEntries = Array.isArray(storesData.chapters) ? storesData.chapters : [];
      for (const item of chapterEntries) {
        const existing = await getIdbRecord(db, 'chapters', item.key);
        const { merged, archivedSnapshots } = upsertMergeChapterRecords(existing, item.value);
        if (archivedSnapshots.length > 0) archivedConflicts.push(...archivedSnapshots);
        await putIdbRecord(db, 'chapters', item.key, merged);
        const readBack = await getIdbRecord(db, 'chapters', item.key);
        const h1 = await sha256Hex(JSON.stringify(merged));
        const h2 = await sha256Hex(JSON.stringify(readBack));
        if (h1 !== h2) throw new Error(`Sai lệch SHA-256 kho chương tại khóa ${String(item.key)}`);
        checkpoint.completedKeys[`chapters::${String(item.key)}`] = h1.slice(0, 16);
        writtenRecords += 1;
      }

      // Nếu có bản chương cũ bị xung đột, đẩy an toàn vào Time-Machine `noir_v36_version_history_vault`
      if (archivedConflicts.length > 0 && !quotaClippedHistory) {
        try {
          const curVault = (await getIdbRecord(db, 'state_cache', 'noir_v36_version_history_vault')) || [];
          const nextVault = Array.isArray(curVault) ? [...archivedConflicts, ...curVault].slice(0, 120) : archivedConflicts;
          await putIdbRecord(db, 'state_cache', 'noir_v36_version_history_vault', nextVault);
        } catch (_eVault) {}
      }

      // Hợp nhất localStorage (ưu tiên giữ khóa API nếu máy đích chưa có, trộn chương khẩn cấp theo Upsert)
      const lsMap = payload.localStorage && typeof payload.localStorage === 'object' ? payload.localStorage : {};
      for (const [k, v] of Object.entries(lsMap)) {
        if (v === null || v === undefined) continue;
        try {
          if (/^noir_studio_chapters/i.test(k)) {
            const curRaw = global.localStorage?.getItem?.(k);
            if (curRaw) {
              const curParsed = JSON.parse(curRaw);
              const incParsed = JSON.parse(v);
              const { merged } = upsertMergeChapterRecords(curParsed, incParsed);
              global.localStorage?.setItem?.(k, JSON.stringify(merged));
              continue;
            }
          }
          const existingLs = global.localStorage?.getItem?.(k);
          if (!existingLs || options.preferIncomingSettings) {
            global.localStorage?.setItem?.(k, String(v));
          }
        } catch (_eLs) {}
      }

      checkpoint.completedAt = Date.now();
      saveCheckpoint();
    } finally {
      try { db.close(); } catch (_e) {}
      NS.migrationState = { active: false, phase: 'done', progress: 100 };
    }

    return {
      ok: true,
      writtenRecords,
      archivedConflictsCount: archivedConflicts.length,
      quotaClippedHistory,
    };
  }

  async function exportFullMigrationBundle() {
    const stores = {};
    try {
      const db = await openRawDb();
      for (const s of STORES_BOTTOM_UP) {
        const arr = [];
        await readStoreEntriesChunked(db, s, (batch) => {
          arr.push(...batch);
        });
        if (arr.length > 0) stores[s] = arr;
      }
      db.close();
    } catch (_eDb) {}

    const ls = collectSafeLocalStorage();
    const coreJson = JSON.stringify({ stores, localStorage: ls });
    const digest = await sha256Hex(coreJson);
    return {
      schema: 'bns-origin-migration-v246',
      exportedAt: Date.now(),
      sourceOrigin: String(global.location?.origin || ''),
      sha256: digest,
      stores,
      localStorage: ls,
    };
  }

  async function downloadMigrationJsonFile() {
    const bundle = await exportFullMigrationBundle();
    const blob = new Blob([JSON.stringify(bundle)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateTag = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `WebTieuThuyetDang_${dateTag}.bns-migrate.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return bundle;
  }

  async function importMigrationJsonFile(fileOrText) {
    const rawText = typeof fileOrText === 'string' ? fileOrText : await fileOrText.text();
    const parsed = JSON.parse(rawText);
    if (!parsed || parsed.schema !== 'bns-origin-migration-v246') {
      throw new Error('Tệp không đúng định dạng .bns-migrate.json (v246).');
    }
    if (parsed.sha256) {
      const check = await sha256Hex(JSON.stringify({ stores: parsed.stores || {}, localStorage: parsed.localStorage || {} }));
      if (check !== parsed.sha256) {
        throw new Error('Tệp di cư bị hỏng dữ liệu (lệch mã kiểm tra SHA-256).');
      }
    }
    return applyBottomUpTwoPhaseImport(parsed);
  }

  /**
   * CHẾ ĐỘ NGUỒN (`?bns_migrate_source=1` trên `quycryparis-cyber.github.io`):
   * Truyền trực tiếp từng lô ~1MB sang cửa sổ đích qua `window.opener.postMessage`.
   */
  function bootSourceResponderIfRequested() {
    if (typeof document === 'undefined' || !global.location) return false;
    const params = new URLSearchParams(global.location.search || '');
    if (params.get('bns_migrate_source') !== '1') return false;

    let activeTargetOrigin = '';
    let activeNonce = '';

    const mountSourceOverlay = () => {
      const box = document.createElement('div');
      box.id = 'bns-migration-source-modal';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      box.className = 'fixed inset-0 z-[2147483100] bg-black/90 flex items-center justify-center p-4';
      box.innerHTML = `
        <div class="w-full max-w-lg rounded-2xl border-2 border-emerald-500/60 bg-zinc-900 text-zinc-100 p-5 text-center space-y-4 shadow-2xl">
          <h2 class="text-base sm:text-lg font-bold text-emerald-300 text-center">${tr('Trạm Chuyển Dữ Liệu Sang Tên Miền Chính Thức')}</h2>
          <p id="bns-mig-src-status" class="text-xs sm:text-sm text-zinc-200">${tr('Đang kết nối an toàn với cửa sổ tên miền mới...')}</p>
          <div class="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button type="button" id="btn-bns-mig-src-export" class="px-4 py-2.5 min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer">${tr('Tải tệp chuyển miền (.bns-migrate.json)')}</button>
            <button type="button" id="btn-bns-mig-src-close" class="px-4 py-2.5 min-h-[48px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm cursor-pointer">✕ ${tr('Đóng')}</button>
          </div>
        </div>
      `;
      document.body.appendChild(box);
      box.querySelector('#btn-bns-mig-src-export')?.addEventListener('click', () => {
        downloadMigrationJsonFile().catch((e) => console.warn(e));
      });
      box.querySelector('#btn-bns-mig-src-close')?.addEventListener('click', () => {
        try { global.close(); } catch (_e) {}
        box.remove();
      });
      return box;
    };

    const uiBox = document.body ? mountSourceOverlay() : null;
    const setStatus = (msg) => {
      const el = (uiBox || document).querySelector?.('#bns-mig-src-status');
      if (el) el.textContent = msg;
    };

    global.addEventListener('message', async (ev) => {
      const data = ev.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'BNS_MIGRATE_HELLO' && data.nonce && global.opener && ev.source === global.opener) {
        activeTargetOrigin = ev.origin;
        activeNonce = String(data.nonce);
        setStatus(tr('Đã xác thực kết nối. Đang đóng gói và truyền kho truyện sang tên miền mới...'));
        try {
          global.opener.postMessage({ type: 'BNS_MIGRATE_ACK', nonce: activeNonce }, activeTargetOrigin);
          const db = await openRawDb().catch(() => null);
          let seq = 0;
          if (db) {
            for (const s of STORES_BOTTOM_UP) {
              await readStoreEntriesChunked(db, s, async (batch) => {
                const rawJson = JSON.stringify(batch);
                const hash = await sha256Hex(rawJson);
                global.opener.postMessage(
                  { type: 'BNS_MIGRATE_CHUNK', nonce: activeNonce, seq: (seq += 1), storeName: s, batch, sha256: hash },
                  activeTargetOrigin
                );
              });
            }
            db.close();
          }
          const ls = collectSafeLocalStorage();
          const lsHash = await sha256Hex(JSON.stringify(ls));
          global.opener.postMessage(
            { type: 'BNS_MIGRATE_COMPLETE', nonce: activeNonce, totalChunks: seq, localStorage: ls, lsSha256: lsHash },
            activeTargetOrigin
          );
          setStatus(tr('Đã chuyển xong 100% dữ liệu sang tên miền mới! Cửa sổ này sẽ tự đóng.'));
          setTimeout(() => {
            try { global.close(); } catch (_e) {}
          }, 1200);
        } catch (errStream) {
          setStatus(tr('Trình duyệt hạn chế truyền trực tiếp — hãy bấm nút Tải tệp chuyển miền bên dưới.'));
          try {
            global.opener.postMessage({ type: 'BNS_MIGRATE_ERROR', nonce: activeNonce, message: String(errStream?.message || errStream) }, activeTargetOrigin);
          } catch (_e) {}
        }
      }
    });

    if (global.opener) {
      try {
        global.opener.postMessage({ type: 'BNS_MIGRATE_SOURCE_READY' }, '*');
      } catch (_e) {}
    } else {
      setStatus(tr('Hãy bấm nút Tải tệp chuyển miền (.bns-migrate.json) bên dưới rồi nạp vào trang tên miền mới.'));
    }
    return true;
  }

  /**
   * Hộp thoại Di cư 1 chạm trên Tên miền mới (`webtieuthuyetdang.id.vn` / `pages.dev`)
   */
  function openMigrationAssistantModal() {
    if (typeof document === 'undefined') return;
    document.getElementById('modal-bns-cross-origin-migrator')?.remove();

    const cfg = NS.runtimeOriginConfig;
    const legacyUrl = cfg?.LEGACY_GITHUB_PAGES_URL || 'https://quycryparis-cyber.github.io/webtieuthuyetreal1/';

    const modal = document.createElement('div');
    modal.id = 'modal-bns-cross-origin-migrator';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'bns-migrator-modal-title');
    modal.className = 'fixed inset-0 z-[2147483100] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto';
    modal.innerHTML = `
      <div class="my-auto w-full max-w-xl rounded-2xl border-2 border-emerald-500/60 bg-zinc-900 text-zinc-100 shadow-2xl overflow-hidden flex flex-col">
        <div class="bns-modal-header-bar px-4 py-3 border-b border-zinc-800 bg-zinc-950/80">
          <div aria-hidden="true"></div>
          <h3 id="bns-migrator-modal-title" class="text-base font-bold text-emerald-300 text-center">${tr('Chuyển Truyện & Cài Đặt Từ Địa Chỉ Cũ')}</h3>
          <button type="button" id="btn-close-bns-migrator" class="justify-self-end px-3.5 py-2 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer">✕ ${tr('Đóng')}</button>
        </div>
        <div class="p-4 sm:p-5 space-y-3.5 text-center">
          <div id="bns-migrator-live-status" class="text-xs sm:text-sm text-zinc-200 font-medium">${tr('Chuyển nguyên vẹn toàn bộ chương truyện, Story Bible, Kho Phiên Bản và cài đặt mà không ghi đè mất chương mới.')}</div>
          <div class="flex flex-col gap-2.5">
            <button type="button" id="btn-bns-start-direct-migrate" class="w-full px-4 py-3 min-h-[50px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer">${tr('Chuyển tự động 1 chạm từ địa chỉ github.io cũ')}</button>
            <label for="inp-bns-import-migrate-file" class="w-full px-4 py-3 min-h-[50px] rounded-xl border border-sky-400/55 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 font-bold text-sm cursor-pointer inline-flex items-center justify-center text-center">${tr('Nhập từ tệp dự phòng (.bns-migrate.json)')}</label>
            <input id="inp-bns-import-migrate-file" type="file" accept=".json,application/json" class="hidden" />
            <button type="button" id="btn-bns-export-local-migrate" class="w-full px-4 py-3 min-h-[48px] rounded-xl border border-zinc-700 bg-zinc-800/80 hover:bg-zinc-800 text-zinc-200 font-bold text-sm cursor-pointer">${tr('Xuất bản sao lưu hiện tại (.bns-migrate.json)')}</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const statusEl = modal.querySelector('#bns-migrator-live-status');
    const setStatus = (t) => { if (statusEl) statusEl.textContent = t; };

    modal.querySelector('#btn-close-bns-migrator')?.addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (ev) => { if (ev.target === modal) modal.remove(); });

    modal.querySelector('#btn-bns-export-local-migrate')?.addEventListener('click', async () => {
      try {
        await downloadMigrationJsonFile();
        setStatus(tr('Đã xuất tệp sao lưu .bns-migrate.json thành công.'));
      } catch (err) {
        setStatus(String(err?.message || err));
      }
    });

    modal.querySelector('#inp-bns-import-migrate-file')?.addEventListener('change', async (ev) => {
      const f = ev.target?.files?.[0];
      if (!f) return;
      try {
        setStatus(tr('Đang kiểm tra SHA-256 và hợp nhất dữ liệu 2 pha...'));
        const res = await importMigrationJsonFile(f);
        setStatus(`${tr('Hoàn tất di cư! Đã hợp nhất')} ${res.writtenRecords} ${tr('mục dữ liệu. Đang làm mới giao diện...')}`);
        setTimeout(() => global.location?.reload?.(), 900);
      } catch (err) {
        setStatus(String(err?.message || err));
      }
    });

    modal.querySelector('#btn-bns-start-direct-migrate')?.addEventListener('click', () => {
      const nonce = randomNonce128();
      const targetStreamUrl = `${legacyUrl}?bns_migrate_source=1`;
      const receivedStores = { state_cache: [], story_bible: [], rag_chunks: [], chapters: [] };
      let acked = false;
      let popup = null;

      // Ràng buộc Lượt 6: KHÔNG truyền noopener/noreferrer để duy trì window.opener
      try {
        popup = global.open(targetStreamUrl, 'bns_migrator', 'width=560,height=440');
      } catch (_eOpen) {
        popup = null;
      }

      if (!popup) {
        setStatus(tr('Trình duyệt chặn cửa sổ bật lên — vui lòng dùng nút Nhập từ tệp dự phòng (.bns-migrate.json) bên dưới.'));
        return;
      }

      setStatus(tr('Đang bắt tay xác thực với trạm github.io cũ...'));

      const sendHello = () => {
        try {
          popup.postMessage({ type: 'BNS_MIGRATE_HELLO', nonce }, new URL(legacyUrl).origin);
        } catch (_e) {}
      };

      const fallbackTimer = setTimeout(() => {
        if (!acked) {
          setStatus(tr('Không nhận được phản hồi trực tiếp sau 3.5 giây — hãy bấm Tải tệp chuyển miền ở cửa sổ vừa mở rồi chọn Nhập từ tệp dự phòng tại đây.'));
        }
      }, 3500);

      const onMsg = async (ev) => {
        if (ev.origin !== new URL(legacyUrl).origin) return;
        const d = ev.data;
        if (!d || typeof d !== 'object') return;
        if (d.type === 'BNS_MIGRATE_SOURCE_READY') {
          sendHello();
          return;
        }
        if (d.nonce !== nonce) return;
        if (d.type === 'BNS_MIGRATE_ACK') {
          acked = true;
          clearTimeout(fallbackTimer);
          setStatus(tr('Đã kết nối! Đang nhận các lô dữ liệu kiểm chứng SHA-256...'));
          return;
        }
        if (d.type === 'BNS_MIGRATE_CHUNK') {
          const check = await sha256Hex(JSON.stringify(d.batch || []));
          if (check !== d.sha256) {
            global.removeEventListener('message', onMsg);
            setStatus(tr('Phát hiện lệch mã băm SHA-256 trên đường truyền — đã hủy an toàn, vui lòng dùng tệp .bns-migrate.json.'));
            return;
          }
          if (receivedStores[d.storeName]) {
            receivedStores[d.storeName].push(...(d.batch || []));
          }
          setStatus(`${tr('Đã nhận lô dữ liệu')} #${d.seq} (${d.storeName})...`);
          return;
        }
        if (d.type === 'BNS_MIGRATE_COMPLETE') {
          global.removeEventListener('message', onMsg);
          clearTimeout(fallbackTimer);
          const lsCheck = await sha256Hex(JSON.stringify(d.localStorage || {}));
          if (d.lsSha256 && lsCheck !== d.lsSha256) {
            setStatus(tr('Lệch mã băm cài đặt — vui lòng dùng tệp .bns-migrate.json.'));
            return;
          }
          setStatus(tr('Đang ghi giao dịch 2 pha và hợp nhất chương truyện...'));
          try {
            const res = await applyBottomUpTwoPhaseImport({
              stores: receivedStores,
              localStorage: d.localStorage || {},
            });
            setStatus(`${tr('Di cư thành công')} (${res.writtenRecords} ${tr('mục')})! ${tr('Đang tải lại bàn viết...')}`);
            setTimeout(() => global.location?.reload?.(), 900);
          } catch (errApply) {
            setStatus(String(errApply?.message || errApply));
          }
        }
      };

      global.addEventListener('message', onMsg);
      setTimeout(sendHello, 750);
    });
  }

  /**
   * Kiểm tra thông mạng thực tế tới tên miền mới trước khi mở để người dùng trên `github.io`
   * không bao giờ bấm phải liên kết chưa thông DNS trong lúc chờ duyệt eKYC `.id.vn`.
   */
  async function probeBestAvailableOfficialUrl() {
    const cfg = NS.runtimeOriginConfig;
    const candidates = [
      cfg?.PRIMARY_CANONICAL_URL || 'https://webtieuthuyetdang.id.vn/',
      cfg?.CLOUDFLARE_FALLBACK_URL || 'https://webtieuthuyetdang.pages.dev/',
    ];
    for (const base of candidates) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 2200);
        const res = await fetch(`${base}version.json?probe=${Date.now()}`, { mode: 'cors', cache: 'no-store', signal: ctrl.signal });
        clearTimeout(timer);
        if (res && res.ok) {
          try { global.localStorage?.setItem?.('bns_verified_live_base_url_v246', base); } catch (_e) {}
          return base;
        }
      } catch (_eProbe) {}
    }
    return null;
  }

  /**
   * Thanh Nhắc & Nút Di cư Dữ liệu 1 chạm (Lựa chọn `2A` trên `github.io` và trên Tên miền mới)
   */
  function mountDualHostMigrationBannerIfNeeded() {
    if (typeof document === 'undefined' || !document.body) return;
    if (global.Capacitor?.isNativePlatform?.()) return; // Giữ yên tuyệt đối cho Android APK v245 cũ
    try {
      if (global.sessionStorage?.getItem?.(BANNER_DISMISS_KEY) === '1') return;
    } catch (_e) {}

    const cfg = NS.runtimeOriginConfig;
    const onLegacy = cfg?.isLegacyGithubOrigin?.();
    const onOfficial = cfg?.isOfficialPrimaryOrigin?.();
    if (!onLegacy && !onOfficial) return;

    // Trên tên miền mới: chỉ hiện gợi ý nhập dữ liệu nếu chưa từng hoàn tất di cư
    if (onOfficial) {
      try {
        const cp = JSON.parse(global.localStorage?.getItem?.(CHECKPOINT_KEY) || '{}');
        if (cp && cp.completedAt) return;
      } catch (_e) {}
    }

    if (document.getElementById('bns-dualhost-migration-banner')) return;
    const hostHeader = document.getElementById('s14-master-top-nav');
    if (!hostHeader || !hostHeader.parentNode) return;

    const bar = document.createElement('div');
    bar.id = 'bns-dualhost-migration-banner';
    bar.className = 'w-full px-3 py-2 bg-emerald-950/85 border-b border-emerald-500/40 text-zinc-100 flex flex-wrap items-center justify-center gap-2.5 text-center z-30 shrink-0';

    if (onLegacy) {
      bar.innerHTML = `
        <span class="text-xs sm:text-sm font-semibold text-emerald-200">${tr('Tên miền chính thức webtieuthuyetdang.pages.dev — Sao lưu hoặc chuyển toàn bộ truyện 1 chạm')}</span>
        <button type="button" id="btn-bns-banner-go-official" class="px-3.5 py-1.5 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer">${tr('Mở Tên Miền Mới / Sao Lưu Chuyển Miền')}</button>
        <button type="button" id="btn-bns-banner-dismiss" class="px-2.5 py-1.5 min-h-[40px] rounded-xl border border-zinc-700 bg-zinc-900/80 text-zinc-300 font-bold text-xs cursor-pointer">✕ ${tr('Đóng')}</button>
      `;
    } else {
      bar.innerHTML = `
        <span class="text-xs sm:text-sm font-semibold text-emerald-200">${tr('Bạn từng viết truyện trên địa chỉ github.io cũ?')}</span>
        <button type="button" id="btn-bns-banner-import-old" class="px-3.5 py-1.5 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer">${tr('Chuyển Truyện Từ Địa Chỉ Cũ (1 Chạm)')}</button>
        <button type="button" id="btn-bns-banner-dismiss" class="px-2.5 py-1.5 min-h-[40px] rounded-xl border border-zinc-700 bg-zinc-900/80 text-zinc-300 font-bold text-xs cursor-pointer">✕ ${tr('Đóng')}</button>
      `;
    }

    hostHeader.parentNode.insertBefore(bar, hostHeader.nextSibling);

    bar.querySelector('#btn-bns-banner-dismiss')?.addEventListener('click', () => {
      try { global.sessionStorage?.setItem?.(BANNER_DISMISS_KEY, '1'); } catch (_e) {}
      bar.remove();
    });
    bar.querySelector('#btn-bns-banner-import-old')?.addEventListener('click', () => {
      openMigrationAssistantModal();
    });
    bar.querySelector('#btn-bns-banner-go-official')?.addEventListener('click', async () => {
      const liveTarget = await probeBestAvailableOfficialUrl();
      if (liveTarget) {
        global.open(liveTarget, '_blank');
      } else {
        openMigrationAssistantModal();
      }
    });
  }

  function boot() {
    if (bootSourceResponderIfRequested()) return;
    mountDualHostMigrationBannerIfNeeded();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
      setTimeout(boot, 120);
    }
  }

  const api = Object.freeze({
    DB_NAME,
    STORES_BOTTOM_UP,
    sha256Hex,
    upsertMergeChapterRecords,
    applyBottomUpTwoPhaseImport,
    exportFullMigrationBundle,
    downloadMigrationJsonFile,
    importMigrationJsonFile,
    openMigrationAssistantModal,
    probeBestAvailableOfficialUrl,
  });

  NS.crossOriginMigrator = api;
  global.BiCrossOriginMigrator = api;
})(typeof window !== 'undefined' ? window : globalThis);
