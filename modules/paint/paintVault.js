/**
 * ============================================================================
 * 🎨 MOD 56 — PAINT STUDIO: KHO DỰ ÁN INDEXEDDB (BiPaintVault_v1) & .BIPAINT (v223)
 * (modules/paint/paintVault.js)
 * ============================================================================
 * - 4 bảng IndexedDB: `projects` (thumbnail 320px), `layer_blobs` (chỉ ghi lớp dirty!),
 *   `timelapse_chunks` (tối đa 250 mốc WebP 720px), `autosave_meta`.
 * - Đóng gói / mở tệp dự án `.bipaint` ZIP qua `fflate` sẵn có (fallback `.bipaint.json`).
 * - Cầu nối 1 chạm sang Mod 54 (ĐăngLườiChépTay) & Kho Minh Họa / Ảnh Bìa Truyện!
 * ============================================================================
 */
(function initBiPaintVault(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const Paint = (NS.paintModules = NS.paintModules || {});

  const DB_NAME = 'BiPaintVault_v1';
  const DB_VERSION = 1;
  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    if (typeof global.indexedDB === 'undefined') return Promise.resolve(null);
    dbPromise = new Promise((resolve) => {
      try {
        const req = global.indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('projects')) {
            db.createObjectStore('projects', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('layer_blobs')) {
            const s = db.createObjectStore('layer_blobs', { keyPath: 'key' });
            s.createIndex('projectId', 'projectId', { unique: false });
          }
          if (!db.objectStoreNames.contains('timelapse_chunks')) {
            const t = db.createObjectStore('timelapse_chunks', { keyPath: 'id' });
            t.createIndex('projectId', 'projectId', { unique: false });
          }
          if (!db.objectStoreNames.contains('autosave_meta')) {
            db.createObjectStore('autosave_meta', { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_e) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  async function idbPut(storeName, value) {
    const db = await openDb();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(value);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_e) { resolve(false); }
    });
  }

  async function idbGet(storeName, key) {
    const db = await openDb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (_e) { resolve(null); }
    });
  }

  async function idbGetAll(storeName) {
    const db = await openDb();
    if (!db) return [];
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      } catch (_e) { resolve([]); }
    });
  }

  async function idbDelete(storeName, key) {
    const db = await openDb();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_e) { resolve(false); }
    });
  }

  async function idbGetByIndex(storeName, indexName, val) {
    const db = await openDb();
    if (!db) return [];
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).index(indexName).getAll(val);
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      } catch (_e) { resolve([]); }
    });
  }

  function makeProjectId() {
    return `paint_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  async function makeThumbnailBlob(flatCanvas, maxDim = 320) {
    const scale = Math.min(1, maxDim / Math.max(1, flatCanvas.width, flatCanvas.height));
    const tw = Math.max(32, Math.round(flatCanvas.width * scale));
    const th = Math.max(32, Math.round(flatCanvas.height * scale));
    const tcv = document.createElement('canvas');
    tcv.width = tw;
    tcv.height = th;
    tcv.getContext('2d').drawImage(flatCanvas, 0, 0, tw, th);
    const blob = await new Promise((res) => {
      try {
        tcv.toBlob((b) => (b ? res(b) : tcv.toBlob((b2) => res(b2), 'image/png')), 'image/webp', 0.8);
      } catch (_e) {
        tcv.toBlob((b2) => res(b2), 'image/png');
      }
    });
    tcv.width = 0;
    tcv.height = 0;
    return blob;
  }

  async function saveProject(state, layerMgr, opts = {}) {
    if (!state.projectId) state.projectId = makeProjectId();
    const pid = state.projectId;
    const now = Date.now();
    const forceAll = Boolean(opts.forceAll);

    // Chỉ ghi lại các lớp có cờ dirty (hoặc forceAll) -> siêu nhanh, tiết kiệm đĩa!
    let totalBytes = 0;
    const layersMeta = [];
    for (const l of layerMgr.layers) {
      layersMeta.push({
        id: l.id,
        name: l.name,
        visible: l.visible,
        locked: l.locked,
        alphaLock: l.alphaLock,
        clippingMask: l.clippingMask,
        isReference: l.isReference,
        opacity: l.opacity,
        blendMode: l.blendMode,
      });
      if (forceAll || l.dirty || !l._savedOnce) {
        const pngBlob = l.dehydratedBlob || (l.canvas && l.canvas.width > 0 ? await Paint.layers.canvasToPngBlob(l.canvas) : null);
        if (pngBlob) {
          totalBytes += pngBlob.size || 0;
          await idbPut('layer_blobs', {
            key: `${pid}::${l.id}`,
            projectId: pid,
            layerId: l.id,
            pngBlob,
            byteSize: pngBlob.size || 0,
            updatedAt: now,
          });
          l.dirty = false;
          l._savedOnce = true;
        }
      }
    }

    const flat = layerMgr.renderFlattened(true);
    const thumbBlob = await makeThumbnailBlob(flat, 320);
    flat.width = 0;
    flat.height = 0;

    const existing = await idbGet('projects', pid);
    const record = {
      id: pid,
      title: String(state.projectTitle || 'Bản vẽ mới').trim(),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      width: state.width,
      height: state.height,
      bgType: state.bgType,
      bgColor: state.bgColor,
      layerOrder: layerMgr.layers.map((l) => l.id),
      layersMeta,
      thumbnailBlob: thumbBlob,
      paletteUsed: state.recentColors.slice(0, 16),
      totalStrokes: state.totalStrokes,
      approxBytes: totalBytes || existing?.approxBytes || 0,
    };

    await idbPut('projects', record);
    await idbPut('autosave_meta', { key: 'last_active_project', projectId: pid, updatedAt: now });
    state.dirty = false;
    state.lastSavedAt = now;
    return record;
  }

  async function listProjects() {
    const all = await idbGetAll('projects');
    return all.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  async function loadProjectInto(projectId, state, layerMgr, history) {
    const proj = await idbGet('projects', projectId);
    if (!proj) return { ok: false, reason: 'Không tìm thấy dự án.' };

    state.projectId = proj.id;
    state.projectTitle = proj.title || 'Bản vẽ mới';
    state.width = proj.width || 1080;
    state.height = proj.height || 1080;
    state.bgType = proj.bgType || 'white';
    state.bgColor = proj.bgColor || '#ffffff';
    state.totalStrokes = Number(proj.totalStrokes || 0);
    if (Array.isArray(proj.paletteUsed) && proj.paletteUsed.length) {
      state.recentColors = proj.paletteUsed.slice(0, 16);
    }

    layerMgr.disposeAllCanvases();
    layerMgr.layers = [];
    history.clear();

    const blobs = await idbGetByIndex('layer_blobs', 'projectId', projectId);
    const blobMap = new Map(blobs.map((b) => [b.layerId, b.pngBlob]));
    const metas = Array.isArray(proj.layersMeta) && proj.layersMeta.length
      ? proj.layersMeta
      : [{ id: 'layer_default', name: 'Lớp 1', visible: true, opacity: 1, blendMode: 'source-over' }];

    for (const meta of metas) {
      const layer = layerMgr._createLayerObj(meta.name, state.width, state.height, meta);
      const png = blobMap.get(meta.id);
      if (png) await Paint.layers.drawBlobOnCanvas(layer.canvas, png);
      layer.dirty = false;
      layer._savedOnce = true;
      layerMgr.layers.push(layer);
    }
    layerMgr.activeLayerId = layerMgr.layers[layerMgr.layers.length - 1]?.id || '';
    state.dirty = false;
    await idbPut('autosave_meta', { key: 'last_active_project', projectId, updatedAt: Date.now() });
    return { ok: true, project: proj };
  }

  async function deleteProject(projectId) {
    await idbDelete('projects', projectId);
    const blobs = await idbGetByIndex('layer_blobs', 'projectId', projectId);
    for (const b of blobs) await idbDelete('layer_blobs', b.key);
    const tl = await idbGetByIndex('timelapse_chunks', 'projectId', projectId);
    for (const c of tl) await idbDelete('timelapse_chunks', c.id);
    return true;
  }

  async function duplicateProject(projectId) {
    const src = await idbGet('projects', projectId);
    if (!src) return null;
    const newId = makeProjectId();
    const now = Date.now();
    const copy = { ...src, id: newId, title: `${src.title} (Bản sao)`, createdAt: now, updatedAt: now };
    await idbPut('projects', copy);
    const blobs = await idbGetByIndex('layer_blobs', 'projectId', projectId);
    for (const b of blobs) {
      await idbPut('layer_blobs', { ...b, key: `${newId}::${b.layerId}`, projectId: newId, updatedAt: now });
    }
    return copy;
  }

  async function renameProject(projectId, newTitle) {
    const proj = await idbGet('projects', projectId);
    if (!proj) return false;
    proj.title = String(newTitle || 'Bản vẽ mới').trim();
    proj.updatedAt = Date.now();
    await idbPut('projects', proj);
    return true;
  }

  async function getLastActiveProjectId() {
    const rec = await idbGet('autosave_meta', 'last_active_project');
    return rec?.projectId || '';
  }

  // --------------------------------------------------------------------------
  // XUẤT / NHẬP TỆP DỰ ÁN `.bipaint` (ZIP qua fflate cục bộ, fallback JSON)
  // --------------------------------------------------------------------------
  async function exportProjectArchiveBlob(state, layerMgr) {
    const manifest = {
      format: 'BiPaintArchive',
      version: 1,
      title: state.projectTitle,
      width: state.width,
      height: state.height,
      bgType: state.bgType,
      bgColor: state.bgColor,
      paletteUsed: state.recentColors,
      layers: layerMgr.layers.map((l, idx) => ({
        id: l.id,
        file: `layers/layer_${idx}.png`,
        name: l.name,
        visible: l.visible,
        locked: l.locked,
        alphaLock: l.alphaLock,
        clippingMask: l.clippingMask,
        isReference: l.isReference,
        opacity: l.opacity,
        blendMode: l.blendMode,
      })),
    };

    const ff = global.fflate;
    if (ff && typeof ff.zipSync === 'function') {
      const files = {
        'manifest.json': ff.strToU8(JSON.stringify(manifest, null, 2)),
      };
      for (let i = 0; i < layerMgr.layers.length; i += 1) {
        const l = layerMgr.layers[i];
        await layerMgr.ensureLayerHydrated(l);
        const blob = await Paint.layers.canvasToPngBlob(l.canvas);
        if (blob) {
          files[`layers/layer_${i}.png`] = new Uint8Array(await blob.arrayBuffer());
        }
      }
      const zipped = ff.zipSync(files, { level: 1 });
      return { blob: new Blob([zipped], { type: 'application/octet-stream' }), ext: 'bipaint' };
    }

    // Fallback gọn `.bipaint.json` khi fflate chưa nạp
    const jsonLayers = [];
    for (const l of layerMgr.layers) {
      await layerMgr.ensureLayerHydrated(l);
      jsonLayers.push({
        id: l.id, name: l.name, visible: l.visible, locked: l.locked,
        alphaLock: l.alphaLock, clippingMask: l.clippingMask, isReference: l.isReference,
        opacity: l.opacity, blendMode: l.blendMode,
        dataUrl: l.canvas.toDataURL('image/png'),
      });
    }
    return {
      blob: new Blob([JSON.stringify({ ...manifest, layers: jsonLayers })], { type: 'application/json' }),
      ext: 'bipaint.json',
    };
  }

  async function importProjectArchiveFile(file, state, layerMgr, history) {
    const buf = await file.arrayBuffer();
    const u8 = new Uint8Array(buf);
    const isZip = u8.length >= 4 && u8[0] === 0x50 && u8[1] === 0x4b;

    if (isZip && global.fflate?.unzipSync) {
      const unzipped = global.fflate.unzipSync(u8);
      const manifestRaw = unzipped['manifest.json'];
      if (!manifestRaw) throw new Error('Tệp .bipaint thiếu manifest.json');
      const manifest = JSON.parse(global.fflate.strFromU8(manifestRaw));
      state.projectId = makeProjectId();
      state.projectTitle = manifest.title || file.name.replace(/\.bipaint$/i, '');
      state.width = manifest.width || 1080;
      state.height = manifest.height || 1080;
      state.bgType = manifest.bgType || 'white';
      state.bgColor = manifest.bgColor || '#ffffff';
      layerMgr.disposeAllCanvases();
      layerMgr.layers = [];
      history.clear();
      for (const lm of (manifest.layers || [])) {
        const layer = layerMgr._createLayerObj(lm.name, state.width, state.height, lm);
        const pngBytes = unzipped[lm.file];
        if (pngBytes) {
          await Paint.layers.drawBlobOnCanvas(layer.canvas, new Blob([pngBytes], { type: 'image/png' }));
        }
        layer.dirty = true;
        layerMgr.layers.push(layer);
      }
      layerMgr.activeLayerId = layerMgr.layers[layerMgr.layers.length - 1]?.id || '';
      await saveProject(state, layerMgr, { forceAll: true });
      return { ok: true, title: state.projectTitle, layerCount: layerMgr.layers.length };
    }

    // Đọc `.bipaint.json`
    const parsed = JSON.parse(new TextDecoder().decode(u8));
    state.projectId = makeProjectId();
    state.projectTitle = parsed.title || file.name.replace(/\.bipaint\.json$/i, '');
    state.width = parsed.width || 1080;
    state.height = parsed.height || 1080;
    state.bgType = parsed.bgType || 'white';
    state.bgColor = parsed.bgColor || '#ffffff';
    layerMgr.disposeAllCanvases();
    layerMgr.layers = [];
    history.clear();
    for (const lm of (parsed.layers || [])) {
      const layer = layerMgr._createLayerObj(lm.name, state.width, state.height, lm);
      if (lm.dataUrl) {
        const res = await fetch(lm.dataUrl);
        await Paint.layers.drawBlobOnCanvas(layer.canvas, await res.blob());
      }
      layer.dirty = true;
      layerMgr.layers.push(layer);
    }
    layerMgr.activeLayerId = layerMgr.layers[layerMgr.layers.length - 1]?.id || '';
    await saveProject(state, layerMgr, { forceAll: true });
    return { ok: true, title: state.projectTitle, layerCount: layerMgr.layers.length };
  }

  Paint.vault = Object.freeze({
    saveProject,
    listProjects,
    loadProjectInto,
    deleteProject,
    duplicateProject,
    renameProject,
    getLastActiveProjectId,
    exportProjectArchiveBlob,
    importProjectArchiveFile,
    idbPut,
    idbGetByIndex,
    idbDelete,
    makeProjectId,
  });
})(typeof window !== 'undefined' ? window : globalThis);
