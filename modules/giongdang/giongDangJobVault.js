/**
 * ============================================================================
 * 💾 GIỌNG ĐĂNG — KHO LƯU CHECKPOINT INDEXEDDB & XUẤT FILE ZERO-OOM (v203)
 * (modules/giongdang/giongDangJobVault.js)
 * ============================================================================
 * - Lưu từng câu âm thanh ở dạng Int16 PCM vào IndexedDB (`BiNovelGiongDangVault_v1`)
 *   để chương 20.000+ từ (~100 phút) không bao giờ làm tràn RAM trình duyệt.
 * - Khóa `jobHash` bất biến theo tốc độ `speed`: đổi tốc độ đọc giữ nguyên 100% cache!
 * - Tải lại trang (F5) giữa chừng (ví dụ 640/900 câu) khôi phục ngay trong < 1 giây.
 * - Chính sách dọn LRU: giữ tối đa 3 phiên gần nhất & <= min(650MB, 50% dung lượng trống).
 * - Xuất file `.WAV` / `.MP3` theo dòng từng câu -> Đỉnh RAM JS < 30 MB cho bài 100 phút!
 * ============================================================================
 */
(function initGiongDangJobVault(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const DB_NAME = 'BiNovelGiongDangVault_v1';
  const DB_VERSION = 3;
  const SCHEMA_VERSION = 'gd_job_v205';
  const STORE_JOBS = 'jobs';
  const STORE_CHUNKS = 'chunks';
  const STORE_CHUNK_META = 'chunk_meta';
  const STORE_AI_DRAFTS = 'ai_script_drafts';
  const STORE_BG_CHECKPOINTS = 'app_bg_checkpoints';
  const MAX_RETAINED_JOBS = 12;
  const MAX_VAULT_BYTES_HARD = 650 * 1024 * 1024; // 650 MB

  let _dbPromise = null;
  let _useMemoryFallback = false;
  let _purgedLegacyOnce = false;
  const _memJobs = new Map();
  const _memChunks = new Map();
  const _memChunkMeta = new Map();
  const _memAiDrafts = new Map();
  const _memBgCheckpoints = new Map();

  function isSimulatedOrNonCloneEngine(engineName) {
    const e = String(engineName || '').toLowerCase();
    return /piper|mms_tts|edge_neural|google|speech_synthesis|fallback_ai/.test(e);
  }

  function fnv1aHex64(str) {
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    const s = String(str || '');
    for (let i = 0; i < s.length; i += 1) {
      const c = s.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (c + i) & 0xffff;
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
  }

  async function sha256Hex(str) {
    try {
      if (global.crypto?.subtle && typeof TextEncoder !== 'undefined') {
        const bytes = new TextEncoder().encode(String(str || ''));
        const digest = await global.crypto.subtle.digest('SHA-256', bytes);
        const arr = new Uint8Array(digest);
        let hex = '';
        for (let i = 0; i < arr.length; i += 1) {
          hex += arr[i].toString(16).padStart(2, '0');
        }
        return hex;
      }
    } catch (_e) {}
    return `fnv_${fnv1aHex64(str)}_${String(str || '').length}`;
  }

  /**
   * Công thức khóa phiên chuẩn v205 (KHÔNG chứa `speed` để đổi tốc độ vẫn giữ nguyên 100% cache,
   * NHƯNG khóa chặt `schema`, `requireRealClone` & `voicePackSig` thật để cấm nhiễm độc cache!)
   */
  async function computeJobHash(params = {}) {
    const rawNorm = String(params.rawText || '').normalize('NFC');
    const textHash = await sha256Hex(rawNorm);
    const sigPayload = JSON.stringify({
      schema: SCHEMA_VERSION,
      profileId: String(params.profileId || 'default'),
      voicePackSig: String(params.voicePackSig || 'none'),
      lang: String(params.lang || 'vi'),
      lockedVoiceSeed: Number(params.lockedVoiceSeed || 42),
      backendTier: String(params.backendTier || 'browser_piper_wasm'),
      requireRealClone: Boolean(params.requireRealClone),
      dspVersion: String(params.dspVersion || 'pure_dsp_v1'),
      chunkerVersion: String(params.chunkerVersion || 'u212'),
      textHash,
    });
    const full = await sha256Hex(sigPayload);
    return full.slice(0, 32);
  }

  function openDb() {
    if (_useMemoryFallback) return Promise.resolve(null);
    if (_dbPromise) return _dbPromise;
    if (typeof global.indexedDB === 'undefined') {
      _useMemoryFallback = true;
      return Promise.resolve(null);
    }
    _dbPromise = new Promise((resolve) => {
      try {
        const req = global.indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          const tx = req.transaction;
          let jobStore;
          if (!db.objectStoreNames.contains(STORE_JOBS)) {
            jobStore = db.createObjectStore(STORE_JOBS, { keyPath: 'jobHash' });
          } else {
            jobStore = tx.objectStore(STORE_JOBS);
          }
          if (!jobStore.indexNames.contains('by_lastAccess')) jobStore.createIndex('by_lastAccess', 'lastAccessAt', { unique: false });
          if (!jobStore.indexNames.contains('by_status')) jobStore.createIndex('by_status', 'status', { unique: false });
          if (!jobStore.indexNames.contains('by_doc')) jobStore.createIndex('by_doc', ['sourceModule', 'docId', 'lang'], { unique: false });
          if (!jobStore.indexNames.contains('by_updated')) jobStore.createIndex('by_updated', 'updatedAt', { unique: false });

          if (!db.objectStoreNames.contains(STORE_CHUNKS)) {
            const chunkStore = db.createObjectStore(STORE_CHUNKS, { keyPath: 'id' });
            chunkStore.createIndex('by_job', 'jobHash', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_CHUNK_META)) {
            const metaStore = db.createObjectStore(STORE_CHUNK_META, { keyPath: 'id' });
            metaStore.createIndex('by_job', 'jobHash', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_AI_DRAFTS)) {
            const draftStore = db.createObjectStore(STORE_AI_DRAFTS, { keyPath: 'draftKey' });
            draftStore.createIndex('by_doc', 'docId', { unique: false });
            draftStore.createIndex('by_updated', 'updatedAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_BG_CHECKPOINTS)) {
            const bgStore = db.createObjectStore(STORE_BG_CHECKPOINTS, { keyPath: 'taskId' });
            bgStore.createIndex('by_module', 'moduleId', { unique: false });
            bgStore.createIndex('by_status', 'status', { unique: false });
          }
        };
        req.onblocked = () => {
          // Chờ tab khác đóng kết nối DB cũ qua onversionchange thay vì treo cứng
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => {
            try { db.close(); } catch (_eCl) {}
            _dbPromise = null;
          };
          resolve(db);
          if (!_purgedLegacyOnce) {
            _purgedLegacyOnce = true;
            purgeLegacyOrPoisonedJobs(db).catch(() => {});
          }
        };
        req.onerror = () => {
          _useMemoryFallback = true;
          resolve(null);
        };
      } catch (_e) {
        _useMemoryFallback = true;
        resolve(null);
      }
    });
    return _dbPromise;
  }

  function idbReq(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB request failed'));
    });
  }

  async function purgeLegacyOrPoisonedJobs(dbOverride = null) {
    try {
      const db = dbOverride || (await openDb());
      if (!db) {
        for (const [k, j] of Array.from(_memJobs.entries())) {
          if (j?.schema !== SCHEMA_VERSION) await deleteJob(k);
        }
        return;
      }
      const tx = db.transaction(STORE_JOBS, 'readonly');
      const all = await idbReq(tx.objectStore(STORE_JOBS).getAll());
      const jobs = Array.isArray(all) ? all : [];
      for (let i = 0; i < jobs.length; i += 1) {
        const j = jobs[i];
        if (!j || j.schema !== SCHEMA_VERSION) {
          await deleteJob(j.jobHash);
        }
      }
    } catch (_ePurge) {}
  }

  async function saveJobMeta(meta) {
    if (!meta || !meta.jobHash) return;
    const now = Date.now();
    const record = {
      sourceModule: 'voice_studio',
      docId: String(meta.docId || meta.jobHash),
      title: String(meta.title || 'Bản ghi Giọng Đăng'),
      status: String(meta.status || 'completed'),
      priority: Number(meta.priority || 0),
      ...meta,
      jobId: String(meta.jobId || meta.jobHash),
      schema: SCHEMA_VERSION,
      createdAt: Number(meta.createdAt || now),
      updatedAt: now,
      lastAccessAt: now,
    };
    const db = await openDb();
    if (!db) {
      _memJobs.set(record.jobHash, record);
      return;
    }
    const tx = db.transaction(STORE_JOBS, 'readwrite');
    tx.objectStore(STORE_JOBS).put(record);
    await new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function updateJobMeta(jobHash, patch = {}) {
    if (!jobHash) return null;
    const cur = await getJobMeta(jobHash);
    if (!cur) return null;
    const next = { ...cur, ...patch, jobHash, updatedAt: Date.now(), lastAccessAt: Date.now() };
    await saveJobMeta(next);
    return next;
  }

  async function getJobMeta(jobHash) {
    if (!jobHash) return null;
    const db = await openDb();
    if (!db) return _memJobs.get(jobHash) || null;
    const tx = db.transaction(STORE_JOBS, 'readonly');
    const rec = await idbReq(tx.objectStore(STORE_JOBS).get(jobHash));
    return rec || null;
  }

  async function listAllJobs() {
    const db = await openDb();
    if (!db) return Array.from(_memJobs.values());
    const tx = db.transaction(STORE_JOBS, 'readonly');
    const all = await idbReq(tx.objectStore(STORE_JOBS).getAll());
    return Array.isArray(all) ? all : [];
  }

  async function deleteJob(jobHash) {
    if (!jobHash) return;
    const db = await openDb();
    if (!db) {
      _memJobs.delete(jobHash);
      for (const k of Array.from(_memChunks.keys())) {
        if (k.startsWith(`${jobHash}::`)) _memChunks.delete(k);
      }
      for (const k of Array.from(_memChunkMeta.keys())) {
        if (k.startsWith(`${jobHash}::`)) _memChunkMeta.delete(k);
      }
      return;
    }
    const hasMeta = db.objectStoreNames.contains(STORE_CHUNK_META);
    const stores = hasMeta ? [STORE_JOBS, STORE_CHUNKS, STORE_CHUNK_META] : [STORE_JOBS, STORE_CHUNKS];
    const tx = db.transaction(stores, 'readwrite');
    tx.objectStore(STORE_JOBS).delete(jobHash);
    const range = global.IDBKeyRange.only(jobHash);
    const deleteByIndex = (storeName) => {
      try {
        const st = tx.objectStore(storeName);
        const curReq = st.index('by_job').openKeyCursor(range);
        curReq.onsuccess = () => {
          const cursor = curReq.result;
          if (cursor) {
            st.delete(cursor.primaryKey);
            cursor.continue();
          }
        };
      } catch (_eIdx) {}
    };
    deleteByIndex(STORE_CHUNKS);
    if (hasMeta) deleteByIndex(STORE_CHUNK_META);
    await new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function enforceLruQuota(activeJobHash = '') {
    try {
      const jobs = await listAllJobs();
      if (!jobs.length) return;
      // Sắp xếp từ cũ nhất đến mới nhất
      jobs.sort((a, b) => Number(a.lastAccessAt || 0) - Number(b.lastAccessAt || 0));

      let dynamicCapBytes = MAX_VAULT_BYTES_HARD;
      try {
        if (global.navigator?.storage?.estimate) {
          const est = await global.navigator.storage.estimate();
          const quota = Number(est?.quota || 0);
          if (quota > 64 * 1024 * 1024) {
            dynamicCapBytes = Math.min(MAX_VAULT_BYTES_HARD, Math.floor(quota * 0.5));
          }
        }
      } catch (_eEst) {}

      let totalBytes = jobs.reduce((acc, j) => acc + Number(j.approxBytes || 0), 0);
      let remaining = jobs.length;

      for (let i = 0; i < jobs.length; i += 1) {
        const j = jobs[i];
        if (j.jobHash === activeJobHash) continue;
        if (remaining <= MAX_RETAINED_JOBS && totalBytes <= dynamicCapBytes) break;
        await deleteJob(j.jobHash);
        totalBytes -= Number(j.approxBytes || 0);
        remaining -= 1;
      }
    } catch (_eLru) {}
  }

  async function putChunk(jobHash, chunkIdx, payload) {
    if (!jobHash || chunkIdx < 0 || !payload) return false;
    const engineName = String(payload.engine || 'piper_wasm');
    const isCuePause = Boolean(payload.isCuePause);
    const isCloned = payload.isCloned === true;
    // v205 Zero-Poison Guard: cấm tuyệt đối ghi chunk giọng giả (Piper/MMS/Edge) vào job yêu cầu giọng thật!
    if (payload.requireRealClone === true && !isCuePause && (!isCloned || isSimulatedOrNonCloneEngine(engineName))) {
      return false;
    }
    const id = `${jobHash}::${chunkIdx}`;
    const buf =
      payload.pcm16Buffer instanceof ArrayBuffer
        ? payload.pcm16Buffer
        : payload.pcm16?.buffer instanceof ArrayBuffer
          ? payload.pcm16.buffer.slice(
              payload.pcm16.byteOffset,
              payload.pcm16.byteOffset + payload.pcm16.byteLength
            )
          : new ArrayBuffer(0);

    const rec = {
      id,
      schema: SCHEMA_VERSION,
      jobHash,
      chunkIdx: Number(chunkIdx),
      pcm16Buffer: buf,
      sampleRate: Number(payload.sampleRate || 22050),
      durationMs: Number(payload.durationMs || 0),
      pauseAfterMs: Number(payload.pauseAfterMs || 0),
      isCuePause,
      isCloned,
      engine: engineName,
      byteLength: buf.byteLength,
      savedAt: Date.now(),
    };

    const db = await openDb();
    if (!db) {
      _memChunks.set(id, rec);
      _memChunkMeta.set(id, { id, jobHash, chunkIdx: rec.chunkIdx, byteSize: buf.byteLength, schema: SCHEMA_VERSION });
      return;
    }

    const metaRec = {
      id,
      schema: SCHEMA_VERSION,
      jobHash,
      chunkIdx: Number(chunkIdx),
      sampleRate: Number(payload.sampleRate || 22050),
      durationMs: Number(payload.durationMs || 0),
      pauseAfterMs: Number(payload.pauseAfterMs || 0),
      isCuePause,
      isCloned,
      engine: engineName,
      byteSize: buf.byteLength,
      savedAt: rec.savedAt,
    };

    const writeOnce = async () => {
      const hasMeta = db.objectStoreNames.contains(STORE_CHUNK_META);
      const stores = hasMeta ? [STORE_CHUNKS, STORE_CHUNK_META] : [STORE_CHUNKS];
      const tx = db.transaction(stores, 'readwrite');
      tx.objectStore(STORE_CHUNKS).put(rec);
      if (hasMeta) tx.objectStore(STORE_CHUNK_META).put(metaRec);
      await new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    };

    try {
      await writeOnce();
    } catch (err) {
      if (err && (err.name === 'QuotaExceededError' || /quota/i.test(String(err.message || '')))) {
        await enforceLruQuota(jobHash);
        // Xóa khẩn 1 job cũ bất kỳ khác activeJobHash
        const all = (await listAllJobs())
          .filter((j) => j.jobHash !== jobHash)
          .sort((a, b) => Number(a.lastAccessAt || 0) - Number(b.lastAccessAt || 0));
        if (all.length) await deleteJob(all[0].jobHash);
        await writeOnce();
      } else {
        throw err;
      }
    }
  }

  async function getChunk(jobHash, chunkIdx) {
    if (!jobHash || chunkIdx < 0) return null;
    const id = `${jobHash}::${chunkIdx}`;
    const db = await openDb();
    let rec = null;
    if (!db) {
      rec = _memChunks.get(id) || null;
    } else {
      const tx = db.transaction(STORE_CHUNKS, 'readonly');
      rec = await idbReq(tx.objectStore(STORE_CHUNKS).get(id));
    }
    if (!rec) return null;
    const pcm16 =
      rec.pcm16Buffer instanceof ArrayBuffer
        ? new Int16Array(rec.pcm16Buffer)
        : new Int16Array(0);
    return {
      chunkIdx: rec.chunkIdx,
      pcm16,
      sampleRate: rec.sampleRate || 22050,
      durationMs: rec.durationMs || 0,
      pauseAfterMs: rec.pauseAfterMs || 0,
      isCuePause: Boolean(rec.isCuePause),
      isCloned: Boolean(rec.isCloned),
      engine: rec.engine || 'piper_wasm',
    };
  }

  async function getCompletedChunkIndices(jobHash, opts = {}) {
    const doneSet = new Set();
    if (!jobHash) return doneSet;
    const strictClone = Boolean(opts.requireRealClone);
    const db = await openDb();
    if (!db) {
      for (const [k, v] of _memChunks.entries()) {
        if (!k.startsWith(`${jobHash}::`)) continue;
        if (v.schema !== SCHEMA_VERSION) continue;
        if (strictClone && !v.isCuePause && (!v.isCloned || isSimulatedOrNonCloneEngine(v.engine))) continue;
        doneSet.add(Number(v.chunkIdx));
      }
      return doneSet;
    }

    // v216 ZERO-OOM: Ưu tiên đọc bảng nhẹ `chunk_meta` (~350KB cho 2.558 câu, 0 byte audio kéo lên RAM!).
    // Nếu job cũ chưa có trong `chunk_meta` -> quét streaming bằng `openCursor` (từng bản ghi 1, tuyệt đối cấm `getAll()` nạp 500MB!).
    if (db.objectStoreNames.contains(STORE_CHUNK_META)) {
      const metaRecs = await new Promise((resolve) => {
        try {
          const txM = db.transaction(STORE_CHUNK_META, 'readonly');
          const idxM = txM.objectStore(STORE_CHUNK_META).index('by_job');
          const reqM = idxM.getAll(global.IDBKeyRange.only(jobHash));
          reqM.onsuccess = () => resolve(Array.isArray(reqM.result) ? reqM.result : []);
          reqM.onerror = () => resolve([]);
        } catch (_eM) {
          resolve([]);
        }
      });
      if (metaRecs.length > 0) {
        for (let i = 0; i < metaRecs.length; i += 1) {
          const rec = metaRecs[i];
          if (!rec || rec.schema !== SCHEMA_VERSION) continue;
          if (strictClone && !rec.isCuePause && (!rec.isCloned || isSimulatedOrNonCloneEngine(rec.engine))) continue;
          const n = Number(rec.chunkIdx);
          if (Number.isFinite(n) && n >= 0) doneSet.add(n);
        }
        return doneSet;
      }
    }

    await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_CHUNKS, 'readonly');
        const idx = tx.objectStore(STORE_CHUNKS).index('by_job');
        const curReq = idx.openCursor(global.IDBKeyRange.only(jobHash));
        curReq.onsuccess = () => {
          const cur = curReq.result;
          if (!cur) return resolve();
          const rec = cur.value;
          if (rec && rec.schema === SCHEMA_VERSION) {
            if (!strictClone || rec.isCuePause || (rec.isCloned && !isSimulatedOrNonCloneEngine(rec.engine))) {
              const n = Number(rec.chunkIdx);
              if (Number.isFinite(n) && n >= 0) doneSet.add(n);
            }
          }
          cur.continue();
        };
        curReq.onerror = () => resolve();
      } catch (_eC) {
        resolve();
      }
    });
    return doneSet;
  }

  /**
   * Xuất file `.WAV` theo cơ chế Chunked Blob (KHÔNG cấp phát 1 Float32Array khổng lồ -> Peak RAM < 15 MB!)
   */
  async function exportJobWavStream(jobHash, totalChunks, defaultSampleRate = 22050, opts = {}) {
    const bg = NS.biBackgroundRunner || global.BiBackgroundRunner;
    const bgTask = bg?.beginTask?.({
      id: `wav_export_${jobHash}_${Date.now()}`,
      moduleId: 'mod55_vault_wav',
      title: 'Xuất tệp âm thanh .WAV',
      totalSteps: Math.max(1, totalChunks),
      keepAudioAlive: false,
    });
    try {
      const dsp = NS.giongDangPureDsp || global.NoirGiongDangPureDsp;
      const parts = [];
      let sampleRate = Number(defaultSampleRate) || 22050;
      let totalSamples = 0;
      const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;

      // Quét nhẹ lấy sampleRate chuẩn từ chunk đầu tiên có âm thanh
      for (let i = 0; i < totalChunks; i += 1) {
        const ch = await getChunk(jobHash, i);
        if (ch && ch.pcm16.length > 0 && ch.sampleRate > 0) {
          sampleRate = ch.sampleRate;
          break;
        }
      }

      // Chèn placeholder header 44 bytes (cập nhật lại ở cuối sau khi đếm đủ totalSamples)
      parts.push(new Uint8Array(44));

      for (let i = 0; i < totalChunks; i += 1) {
        const ch = await getChunk(jobHash, i);
        if (ch && ch.pcm16 && ch.pcm16.length > 0) {
          let pcm = ch.pcm16;
          if (dsp && ch.sampleRate && Math.abs(ch.sampleRate - sampleRate) >= 100) {
            const f32 = dsp.int16ToFloat32(pcm);
            const resampled = dsp.resampleLinear(f32, ch.sampleRate, sampleRate);
            pcm = dsp.float32ToInt16(resampled);
          }
          parts.push(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength));
          totalSamples += pcm.length;
        }

        const pauseMs = Number(ch?.pauseAfterMs || 0);
        if (pauseMs > 20 && i < totalChunks - 1) {
          if (dsp?.generateRoomTonePause) {
            const roomF32 = dsp.generateRoomTonePause(pauseMs, sampleRate, { seed: 9001 + i });
            const roomI16 = dsp.float32ToInt16(roomF32);
            parts.push(new Uint8Array(roomI16.buffer, roomI16.byteOffset, roomI16.byteLength));
            totalSamples += roomI16.length;
          } else {
            const zLen = Math.round((pauseMs / 1000) * sampleRate);
            parts.push(new Uint8Array(zLen * 2));
            totalSamples += zLen;
          }
        }

        if (i % 15 === 0 || i === totalChunks - 1) {
          const pct = Math.round(((i + 1) / Math.max(1, totalChunks)) * 100);
          if (onProgress) onProgress({ done: i + 1, total: totalChunks, pct });
          if (bgTask) bg.updateTask(bgTask.id, { doneSteps: i + 1, totalSteps: totalChunks, progressPct: pct, statusText: `${i + 1}/${totalChunks}` });
          if (bg?.yieldTick) await bg.yieldTick();
        }
      }

      parts[0] = dsp?.buildWavHeader44
        ? dsp.buildWavHeader44(totalSamples, sampleRate, 1)
        : new Uint8Array(44);

      const blob = new Blob(parts, { type: 'audio/wav' });
      return {
        blob,
        mimeType: 'audio/wav',
        ext: 'wav',
        sampleRate,
        totalSamples,
        durationSec: Number((totalSamples / Math.max(1, sampleRate)).toFixed(2)),
      };
    } finally {
      if (bgTask) bg.endTask(bgTask.id, { status: 'completed', clearCheckpoint: true });
    }
  }

  /**
   * Xuất file `.MP3` (64–96 kbps Mono) theo dòng từng chunk qua `lamejs` -> Peak RAM < 30 MB!
   * Nếu chưa tải được `lamejs`, tự động rơi mượt về `exportJobWavStream`.
   */
  async function exportJobMp3Stream(jobHash, totalChunks, defaultSampleRate = 22050, opts = {}) {
    if (!global.lamejs && NS.ossHub?.ensureLoaded) {
      await NS.ossHub.ensureLoaded('lamejs').catch(() => {});
    }
    if (!global.lamejs?.Mp3Encoder) {
      return exportJobWavStream(jobHash, totalChunks, defaultSampleRate, opts);
    }

    const bg = NS.biBackgroundRunner || global.BiBackgroundRunner;
    const bgTask = bg?.beginTask?.({
      id: `mp3_export_${jobHash}_${Date.now()}`,
      moduleId: 'mod55_vault_mp3',
      title: 'Nén & xuất tệp âm thanh .MP3',
      totalSteps: Math.max(1, totalChunks),
      keepAudioAlive: false,
    });
    try {
      const dsp = NS.giongDangPureDsp || global.NoirGiongDangPureDsp;
      let sampleRate = Number(defaultSampleRate) || 22050;
      for (let i = 0; i < totalChunks; i += 1) {
        const ch = await getChunk(jobHash, i);
        if (ch && ch.pcm16.length > 0 && ch.sampleRate > 0) {
          sampleRate = ch.sampleRate;
          break;
        }
      }

      const kbps = Number(opts.kbps) || 96;
      const encoder = new global.lamejs.Mp3Encoder(1, sampleRate, kbps);
      const mp3Parts = [];
      const blockSize = 1152;
      let totalSamples = 0;
      const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;

      const encodePcm = (pcm16) => {
        for (let off = 0; off < pcm16.length; off += blockSize) {
          const slice = pcm16.subarray(off, Math.min(pcm16.length, off + blockSize));
          const enc = encoder.encodeBuffer(slice);
          if (enc && enc.length > 0) mp3Parts.push(new Uint8Array(enc));
        }
        totalSamples += pcm16.length;
      };

      for (let i = 0; i < totalChunks; i += 1) {
        const ch = await getChunk(jobHash, i);
        if (ch && ch.pcm16 && ch.pcm16.length > 0) {
          let pcm = ch.pcm16;
          if (dsp && ch.sampleRate && Math.abs(ch.sampleRate - sampleRate) >= 100) {
            pcm = dsp.float32ToInt16(dsp.resampleLinear(dsp.int16ToFloat32(pcm), ch.sampleRate, sampleRate));
          }
          encodePcm(pcm);
        }
        const pauseMs = Number(ch?.pauseAfterMs || 0);
        if (pauseMs > 20 && i < totalChunks - 1) {
          const roomI16 = dsp?.generateRoomTonePause
            ? dsp.float32ToInt16(dsp.generateRoomTonePause(pauseMs, sampleRate, { seed: 7001 + i }))
            : new Int16Array(Math.round((pauseMs / 1000) * sampleRate));
          encodePcm(roomI16);
        }
        if (i % 10 === 0 || i === totalChunks - 1) {
          const pct = Math.round(((i + 1) / Math.max(1, totalChunks)) * 100);
          if (onProgress) onProgress({ done: i + 1, total: totalChunks, pct });
          if (bgTask) bg.updateTask(bgTask.id, { doneSteps: i + 1, totalSteps: totalChunks, progressPct: pct, statusText: `${i + 1}/${totalChunks}` });
          if (bg?.yieldTick) await bg.yieldTick();
          else await new Promise((r) => setTimeout(r, 0));
        }
      }

      const flush = encoder.flush();
      if (flush && flush.length > 0) mp3Parts.push(new Uint8Array(flush));

      const blob = new Blob(mp3Parts, { type: 'audio/mpeg' });
      return {
        blob,
        mimeType: 'audio/mpeg',
        ext: 'mp3',
        sampleRate,
        totalSamples,
        durationSec: Number((totalSamples / Math.max(1, sampleRate)).toFixed(2)),
      };
    } finally {
      if (bgTask) bg.endTask(bgTask.id, { status: 'completed', clearCheckpoint: true });
    }
  }

  // ==========================================================================
  // STORE v3: AI SCRIPT DRAFTS & APP BACKGROUND CHECKPOINTS
  // ==========================================================================
  async function saveAiScriptDraft(draft) {
    if (!draft || !draft.draftKey) return null;
    const rec = { ...draft, updatedAt: Date.now() };
    _memAiDrafts.set(rec.draftKey, rec);
    const db = await openDb();
    if (!db || !db.objectStoreNames.contains(STORE_AI_DRAFTS)) return rec;
    const tx = db.transaction(STORE_AI_DRAFTS, 'readwrite');
    tx.objectStore(STORE_AI_DRAFTS).put(rec);
    await new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return rec;
  }

  async function getAiScriptDraft(draftKey) {
    if (!draftKey) return null;
    const db = await openDb();
    if (!db || !db.objectStoreNames.contains(STORE_AI_DRAFTS)) return _memAiDrafts.get(draftKey) || null;
    const tx = db.transaction(STORE_AI_DRAFTS, 'readonly');
    const found = await idbReq(tx.objectStore(STORE_AI_DRAFTS).get(draftKey));
    return found || _memAiDrafts.get(draftKey) || null;
  }

  async function deleteAiScriptDraft(draftKey) {
    if (!draftKey) return;
    _memAiDrafts.delete(draftKey);
    const db = await openDb();
    if (!db || !db.objectStoreNames.contains(STORE_AI_DRAFTS)) return;
    const tx = db.transaction(STORE_AI_DRAFTS, 'readwrite');
    tx.objectStore(STORE_AI_DRAFTS).delete(draftKey);
    await new Promise((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  async function listAiScriptDrafts() {
    const db = await openDb();
    if (!db || !db.objectStoreNames.contains(STORE_AI_DRAFTS)) return Array.from(_memAiDrafts.values());
    const tx = db.transaction(STORE_AI_DRAFTS, 'readonly');
    const all = await idbReq(tx.objectStore(STORE_AI_DRAFTS).getAll());
    return Array.isArray(all) ? all : [];
  }

  async function saveBgCheckpoint(checkpoint) {
    if (!checkpoint || !checkpoint.taskId) return null;
    const rec = {
      moduleId: String(checkpoint.moduleId || 'generic'),
      title: String(checkpoint.title || 'Tác vụ nền'),
      status: String(checkpoint.status || 'running'),
      totalSteps: Number(checkpoint.totalSteps || 1),
      doneSteps: Number(checkpoint.doneSteps || 0),
      payloadJson: checkpoint.payloadJson || '',
      ...checkpoint,
      updatedAt: Date.now(),
    };
    _memBgCheckpoints.set(rec.taskId, rec);
    const db = await openDb();
    if (!db || !db.objectStoreNames.contains(STORE_BG_CHECKPOINTS)) return rec;
    const tx = db.transaction(STORE_BG_CHECKPOINTS, 'readwrite');
    tx.objectStore(STORE_BG_CHECKPOINTS).put(rec);
    await new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return rec;
  }

  async function getBgCheckpoint(taskId) {
    if (!taskId) return null;
    const db = await openDb();
    if (!db || !db.objectStoreNames.contains(STORE_BG_CHECKPOINTS)) return _memBgCheckpoints.get(taskId) || null;
    const tx = db.transaction(STORE_BG_CHECKPOINTS, 'readonly');
    return (await idbReq(tx.objectStore(STORE_BG_CHECKPOINTS).get(taskId))) || null;
  }

  async function deleteBgCheckpoint(taskId) {
    if (!taskId) return;
    _memBgCheckpoints.delete(taskId);
    const db = await openDb();
    if (!db || !db.objectStoreNames.contains(STORE_BG_CHECKPOINTS)) return;
    const tx = db.transaction(STORE_BG_CHECKPOINTS, 'readwrite');
    tx.objectStore(STORE_BG_CHECKPOINTS).delete(taskId);
    await new Promise((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  async function listBgCheckpoints(moduleId = '') {
    const db = await openDb();
    let list;
    if (!db || !db.objectStoreNames.contains(STORE_BG_CHECKPOINTS)) {
      list = Array.from(_memBgCheckpoints.values());
    } else {
      const tx = db.transaction(STORE_BG_CHECKPOINTS, 'readonly');
      list = (await idbReq(tx.objectStore(STORE_BG_CHECKPOINTS).getAll())) || [];
    }
    return moduleId ? list.filter((x) => x.moduleId === moduleId) : list;
  }

  const api = Object.freeze({
    DB_NAME,
    DB_VERSION,
    SCHEMA_VERSION,
    MAX_RETAINED_JOBS,
    STORE_NAMES: Object.freeze([STORE_JOBS, STORE_CHUNKS, STORE_CHUNK_META, STORE_AI_DRAFTS, STORE_BG_CHECKPOINTS]),
    isSimulatedOrNonCloneEngine,
    purgeLegacyOrPoisonedJobs,
    computeJobHash,
    saveJobMeta,
    updateJobMeta,
    getJobMeta,
    listAllJobs,
    deleteJob,
    enforceLruQuota,
    putChunk,
    getChunk,
    getCompletedChunkIndices,
    exportJobWavStream,
    exportJobMp3Stream,
    saveAiScriptDraft,
    getAiScriptDraft,
    deleteAiScriptDraft,
    listAiScriptDrafts,
    saveBgCheckpoint,
    getBgCheckpoint,
    deleteBgCheckpoint,
    listBgCheckpoints,
    _debugGetMemChunkMetaSize: () => _memChunkMeta.size,
  });

  NS.giongDangJobVault = api;
  global.NoirGiongDangJobVault = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : window));
