/**
 * ============================================================================
 * 🗂️ KHO DỰ ÁN TÀI LIỆU DÙNG CHUNG 3 STUDIO (ĐĂNGSCAMMER · ĐĂNGLƯỜICHÉPTAY · ĐĂNGLOVEPDF)
 * File: modules/shared/documentProjectVault.js
 * ============================================================================
 * - Lưu bền vững 100% trên máy (IndexedDB `NoirUnifiedDocProjectsV1`) cho cả:
 *     + `draft`: Dự án đang làm dở (mở lại sửa tiếp đúng trạng thái cũ)
 *     + `pdf`:   Tệp PDF hoàn chỉnh (tải lại ngay, xem trước hoặc chuyển sang studio khác)
 * - Cung cấp hộp thoại hỏi lưu trước khi Đóng / Quay lại (`confirmSaveBeforeExit`)
 *   dùng chung cho ĐăngScammer (Mod 52), ĐăngLườiChépTay (Mod 54) & ĐăngLovePDF (Mod 46).
 * - Cung cấp lưới hiển thị "Dự Án Đã Lưu Của Bạn" gọn đẹp cho cả Mobile & Desktop.
 * ============================================================================
 */
(function initUnifiedDocumentProjectVault(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const DB_NAME = 'NoirUnifiedDocProjectsV1';
  const DB_VER = 2;
  const STORE_PROJECTS = 'projects';
  const STORE_PROFILES = 'handwriting_profiles';
  const STORE_ASSETS_META = 'ocr_assets_meta';
  const MAX_PROJECTS = 120;
  let dbPromise = null;

  const STUDIO_META = Object.freeze({
    dangscammer: {
      id: 'dangscammer',
      name: 'ĐăngScammer',
      icon: '📷',
      badgeClass: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
    },
    dangluoicheptay: {
      id: 'dangluoicheptay',
      name: 'ĐăngLườiChépTay',
      icon: '✍️',
      badgeClass: 'bg-amber-500/20 border-amber-400/50 text-amber-200',
    },
    danglovepdf: {
      id: 'danglovepdf',
      name: 'ĐăngLovePDF',
      icon: '📕',
      badgeClass: 'bg-rose-500/20 border-rose-400/50 text-rose-200',
    },
  });

  function escHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatTimeShort(ts) {
    const d = new Date(Number(ts) || Date.now());
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatSize(bytes) {
    const n = Number(bytes) || 0;
    if (!n) return '';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    if (typeof global.indexedDB === 'undefined') return Promise.resolve(null);
    dbPromise = new Promise((resolve) => {
      try {
        const req = global.indexedDB.open(DB_NAME, DB_VER);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
            const st = db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
            st.createIndex('studioId', 'studioId', { unique: false });
            st.createIndex('updatedAt', 'updatedAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_PROFILES)) {
            const ps = db.createObjectStore(STORE_PROFILES, { keyPath: 'id' });
            ps.createIndex('updatedAt', 'updatedAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_ASSETS_META)) {
            db.createObjectStore(STORE_ASSETS_META, { keyPath: 'id' });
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

  function isAutotesterActive() {
    try {
      if (global.__AUTOTESTER__?.isRunning) return true;
      const loc = String(global.location?.search || '');
      if (/[?&]autotest=/i.test(loc)) return true;
    } catch (_e) {}
    return false;
  }

  async function saveProject(project) {
    const now = Date.now();
    const id = project?.id || `prj_${project?.studioId || 'doc'}_${now}_${Math.random().toString(36).slice(2, 6)}`;
    const record = {
      id,
      studioId: STUDIO_META[project?.studioId] ? project.studioId : 'dangscammer',
      kind: project?.kind === 'pdf' ? 'pdf' : 'draft', // 'draft' | 'pdf'
      title: String(project?.title || 'Tài liệu chưa đặt tên').trim().slice(0, 140),
      subtitle: String(project?.subtitle || '').trim().slice(0, 220),
      toolId: String(project?.toolId || ''),
      pageCount: Math.max(1, Number(project?.pageCount || 1)),
      thumbUrl: String(project?.thumbUrl || ''),
      fileName: String(project?.fileName || ''),
      mimeType: String(project?.mimeType || (project?.kind === 'pdf' ? 'application/pdf' : 'application/octet-stream')),
      sizeBytes: Number(project?.sizeBytes || project?.pdfBlob?.size || project?.fileBlob?.size || 0),
      pdfBlob: project?.pdfBlob instanceof Blob ? project.pdfBlob : null,
      fileBlob: project?.fileBlob instanceof Blob ? project.fileBlob : null,
      payload: project?.payload || null, // JSON-cloneable state for resuming draft
      createdAt: Number(project?.createdAt) || now,
      updatedAt: now,
    };

    const db = await openDb();
    if (!db) return record;

    await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_PROJECTS, 'readwrite');
        tx.objectStore(STORE_PROJECTS).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_e) {
        resolve();
      }
    });

    // Giữ tối đa MAX_PROJECTS để tránh đầy dung lượng thiết bị
    try {
      const all = await listProjects({ includeBlobs: false });
      if (all.length > MAX_PROJECTS) {
        const toDrop = all.slice(MAX_PROJECTS);
        for (const item of toDrop) {
          await deleteProject(item.id);
        }
      }
    } catch (_eTrim) {}

    try {
      global.dispatchEvent(new CustomEvent('noir:doc-vault-changed', { detail: { studioId: record.studioId, id: record.id } }));
    } catch (_eEv) {}
    return record;
  }

  async function listProjects(opts = {}) {
    const studioFilter = opts.studioId && opts.studioId !== 'all' ? opts.studioId : null;
    const includeBlobs = opts.includeBlobs !== false;
    const db = await openDb();
    if (!db) return [];

    const rows = await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_PROJECTS, 'readonly');
        const req = tx.objectStore(STORE_PROJECTS).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      } catch (_e) {
        resolve([]);
      }
    });

    let list = rows
      .filter((r) => !studioFilter || r.studioId === studioFilter)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    if (!includeBlobs) {
      list = list.map((r) => ({
        ...r,
        hasPdf: Boolean(r.pdfBlob),
        hasFile: Boolean(r.fileBlob),
        pdfBlob: null,
        fileBlob: null,
      }));
    } else {
      list = list.map((r) => ({
        ...r,
        hasPdf: Boolean(r.pdfBlob),
        hasFile: Boolean(r.fileBlob),
      }));
    }
    return list;
  }

  async function getProject(id) {
    if (!id) return null;
    const db = await openDb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_PROJECTS, 'readonly');
        const req = tx.objectStore(STORE_PROJECTS).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (_e) {
        resolve(null);
      }
    });
  }

  async function deleteProject(id) {
    if (!id) return false;
    const db = await openDb();
    if (!db) return false;
    const ok = await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_PROJECTS, 'readwrite');
        tx.objectStore(STORE_PROJECTS).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_e) {
        resolve(false);
      }
    });
    try {
      global.dispatchEvent(new CustomEvent('noir:doc-vault-changed', { detail: { id, deleted: true } }));
    } catch (_eEv) {}
    return ok;
  }

  function triggerBlobDownload(blob, fileName) {
    if (!(blob instanceof Blob)) return false;
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u;
    a.download = String(fileName || 'TaiLieu_Kho.pdf').replace(/[\\/:*?"<>|]/g, '_');
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => {
      try { URL.revokeObjectURL(u); } catch (_e) {}
    }, 15000);
    return true;
  }

  /**
   * Hộp thoại hỏi người dùng có muốn lưu kho trước khi Đóng / Quay lại (dùng chung 3 Studio).
   * Trả về Promise<'saved_draft' | 'saved_pdf' | 'discard' | 'cancel'>.
   */
  function confirmSaveBeforeExit(opts = {}) {
    const {
      studioName = 'Studio tài liệu',
      itemSummary = 'công việc đang làm dở của bạn',
      hasUnsaved = true,
      allowSaveDraft = true,
      allowSavePdf = true,
      bypassDuringAutotest = true,
      onSaveDraft = null,
      onSavePdf = null,
    } = opts;

    if (!hasUnsaved) return Promise.resolve('discard');
    if (bypassDuringAutotest && isAutotesterActive()) return Promise.resolve('discard');

    return new Promise((resolve) => {
      const existing = document.getElementById('modal-noir-docvault-exit-prompt');
      if (existing) existing.remove();

      const modal = document.createElement('div');
      modal.id = 'modal-noir-docvault-exit-prompt';
      modal.className = 'fixed inset-0 z-[2147483644] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 text-zinc-100';
      modal.style.cssText = 'position:fixed;inset:0;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('data-at-id', 'docvault-exit-prompt');

      modal.innerHTML = `
        <div class="w-full max-w-md rounded-2xl border-2 border-amber-400/70 bg-zinc-950 shadow-2xl overflow-hidden">
          <div class="px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-amber-950/75 via-zinc-900 to-emerald-950/60 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-xl shrink-0">💾</span>
              <h3 class="text-sm font-bold text-amber-200 truncate">Lưu vào Kho trước khi thoát?</h3>
            </div>
            <button type="button" id="btn-dv-prompt-stay-x" aria-label="Ở lại tiếp tục" class="px-2.5 py-1.5 min-h-[34px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold cursor-pointer shrink-0">✕ Đóng</button>
          </div>
          <div class="p-4 space-y-3 text-xs leading-relaxed">
            <p class="text-zinc-200">
              Bạn đang có <strong class="text-amber-300">${escHtml(itemSummary)}</strong> trong <strong>${escHtml(studioName)}</strong> chưa lưu vào Kho. Bạn muốn xử lý thế nào?
            </p>
            <div id="dv-prompt-busy" class="hidden px-3 py-2 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 font-bold">
              ⏳ Đang lưu dự án của bạn vào Kho...
            </div>
            <div class="space-y-2 pt-1">
              ${allowSaveDraft ? `
                <button type="button" id="btn-dv-prompt-save-draft" class="w-full py-2.5 px-3.5 min-h-[42px] rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-zinc-950 font-bold text-xs shadow-lg cursor-pointer flex items-center justify-center gap-2">
                  <span>📝 Lưu dự án đang làm dở vào Kho &amp; Thoát</span>
                </button>
              ` : ''}
              ${allowSavePdf ? `
                <button type="button" id="btn-dv-prompt-save-pdf" class="w-full py-2.5 px-3.5 min-h-[42px] rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs shadow-lg cursor-pointer flex items-center justify-center gap-2">
                  <span>📕 Lưu tệp PDF hoàn chỉnh vào Kho &amp; Thoát</span>
                </button>
              ` : ''}
              <div class="grid grid-cols-2 gap-2 pt-1">
                <button type="button" id="btn-dv-prompt-discard" class="py-2.5 px-3 min-h-[40px] rounded-xl bg-rose-950/80 hover:bg-rose-600 border border-rose-500/50 text-rose-200 hover:text-white font-bold text-xs cursor-pointer">
                  🚪 Thoát không lưu
                </button>
                <button type="button" id="btn-dv-prompt-stay" class="py-2.5 px-3 min-h-[40px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-100 font-bold text-xs cursor-pointer">
                  ← Ở lại làm tiếp
                </button>
              </div>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      try { NS.i18n?.translateElement?.(modal); } catch (_e) {}

      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        document.removeEventListener('keydown', onKey);
        modal.remove();
        resolve(val);
      };
      const onKey = (ev) => {
        if (ev.key === 'Escape') {
          ev.stopPropagation();
          done('cancel');
        }
      };
      document.addEventListener('keydown', onKey, true);

      const busyEl = modal.querySelector('#dv-prompt-busy');
      const setBusy = (on) => {
        busyEl?.classList.toggle('hidden', !on);
        modal.querySelectorAll('button').forEach((b) => { b.disabled = on; });
      };

      modal.querySelector('#btn-dv-prompt-stay-x')?.addEventListener('click', () => done('cancel'));
      modal.querySelector('#btn-dv-prompt-stay')?.addEventListener('click', () => done('cancel'));
      modal.querySelector('#btn-dv-prompt-discard')?.addEventListener('click', () => done('discard'));

      modal.querySelector('#btn-dv-prompt-save-draft')?.addEventListener('click', async () => {
        setBusy(true);
        try {
          if (typeof onSaveDraft === 'function') await onSaveDraft();
          done('saved_draft');
        } catch (err) {
          setBusy(false);
          NS.utils?.showToast?.(`❌ Lỗi khi lưu dự án dở: ${err?.message || err}`, 'error', 3600);
        }
      });

      modal.querySelector('#btn-dv-prompt-save-pdf')?.addEventListener('click', async () => {
        setBusy(true);
        try {
          if (typeof onSavePdf === 'function') await onSavePdf();
          done('saved_pdf');
        } catch (err) {
          setBusy(false);
          NS.utils?.showToast?.(`❌ Lỗi khi lưu PDF vào Kho: ${err?.message || err}`, 'error', 3600);
        }
      });
    });
  }

  /**
   * Tạo HTML hiển thị lưới "Dự Án Đã Lưu" dùng chung cho cả 3 Studio.
   */
  function renderProjectsGalleryHtml(projects = [], opts = {}) {
    const list = Array.isArray(projects) ? projects : [];
    const studioId = opts.studioId || 'all';
    const emptyText = opts.emptyText || 'Chưa có dự án nào được lưu trong Kho. Bấm nút "💾 Lưu Kho" hoặc lưu khi thoát để xem lại & làm tiếp bất cứ lúc nào!';
    const maxItems = Math.max(1, Number(opts.maxItems || 18));

    if (!list.length) {
      return `
        <div class="rounded-2xl border border-dashed border-amber-500/35 bg-zinc-900/50 p-4 text-center space-y-1.5">
          <div class="text-2xl">📂</div>
          <div class="text-xs font-bold text-amber-200">Kho Dự Án Đã Lưu đang trống</div>
          <p class="text-[11px] text-zinc-400 max-w-md mx-auto">${escHtml(emptyText)}</p>
        </div>
      `;
    }

    return `
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5" data-docvault-gallery="${escHtml(studioId)}">
        ${list.slice(0, maxItems).map((p) => {
          const sm = STUDIO_META[p.studioId] || STUDIO_META.dangscammer;
          const kindBadge = p.kind === 'pdf'
            ? '<span class="px-1.5 py-0.5 rounded bg-emerald-600/30 border border-emerald-400/50 text-emerald-200 text-[10px] font-bold">📕 PDF</span>'
            : '<span class="px-1.5 py-0.5 rounded bg-amber-600/30 border border-amber-400/50 text-amber-200 text-[10px] font-bold">📝 Đang làm dở</span>';
          return `
            <div class="rounded-2xl border border-zinc-800 hover:border-amber-400/60 bg-zinc-900/90 p-2.5 flex flex-col gap-2 transition">
              <div class="flex items-start gap-2.5 min-w-0">
                <div class="w-12 h-14 rounded-xl bg-zinc-950 border border-zinc-800 overflow-hidden shrink-0 flex items-center justify-center">
                  ${p.thumbUrl ? `<img src="${escHtml(p.thumbUrl)}" alt="" class="w-full h-full object-cover" />` : `<span class="text-xl">${sm.icon}</span>`}
                </div>
                <div class="min-w-0 flex-1 space-y-1">
                  <div class="text-xs font-bold text-zinc-100 truncate" title="${escHtml(p.title)}">${escHtml(p.title)}</div>
                  <div class="flex flex-wrap items-center gap-1">
                    <span class="px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${sm.badgeClass}">${sm.icon} ${escHtml(sm.name)}</span>
                    ${kindBadge}
                  </div>
                  <div class="text-[10px] text-zinc-400 truncate">
                    ${escHtml(formatTimeShort(p.updatedAt))}${p.pageCount ? ` · ${p.pageCount} trang` : ''}${p.sizeBytes ? ` · ${formatSize(p.sizeBytes)}` : ''}
                  </div>
                </div>
              </div>
              <div class="flex items-center gap-1.5 pt-1 border-t border-zinc-800/80">
                <button type="button" data-dv-act="open" data-dv-id="${escHtml(p.id)}" class="flex-1 py-1.5 px-2 min-h-[34px] rounded-xl bg-amber-500/20 hover:bg-amber-500 border border-amber-400/50 text-amber-200 hover:text-zinc-950 text-[11px] font-bold cursor-pointer transition">📂 Mở làm tiếp</button>
                ${p.hasPdf || p.hasFile ? `<button type="button" data-dv-act="download" data-dv-id="${escHtml(p.id)}" class="py-1.5 px-2.5 min-h-[34px] rounded-xl bg-emerald-600/25 hover:bg-emerald-600 border border-emerald-400/50 text-emerald-200 hover:text-white text-[11px] font-bold cursor-pointer transition">⬇️ Tải</button>` : ''}
                <button type="button" data-dv-act="delete" data-dv-id="${escHtml(p.id)}" title="Xóa dự án" class="py-1.5 px-2 min-h-[34px] rounded-xl bg-zinc-800 hover:bg-rose-600 text-zinc-300 hover:text-white text-[11px] font-bold cursor-pointer transition">🗑️</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function bindProjectsGalleryEvents(container, handlers = {}) {
    if (!container) return;
    container.querySelectorAll('[data-dv-act]').forEach((btn) => {
      btn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        const act = btn.getAttribute('data-dv-act');
        const id = btn.getAttribute('data-dv-id');
        if (!id) return;
        if (act === 'delete') {
          await deleteProject(id);
          if (typeof handlers.onDeleted === 'function') handlers.onDeleted(id);
          return;
        }
        const rec = await getProject(id);
        if (!rec) return;
        if (act === 'download') {
          const blob = rec.pdfBlob || rec.fileBlob;
          if (blob) {
            triggerBlobDownload(blob, rec.fileName || `${rec.title}.pdf`);
          } else if (typeof handlers.onDownloadFallback === 'function') {
            handlers.onDownloadFallback(rec);
          }
          return;
        }
        if (act === 'open') {
          if (typeof handlers.onOpen === 'function') {
            handlers.onOpen(rec);
          } else {
            openProjectInTargetStudio(rec);
          }
        }
      });
    });
  }

  function openProjectInTargetStudio(rec) {
    if (!rec) return;
    if (rec.studioId === 'dangluoicheptay' && NS.dangLuoiChepTay?.loadSavedProject) {
      NS.dangLuoiChepTay.loadSavedProject(rec);
      return;
    }
    if (rec.studioId === 'dangscammer' && NS.dangScammer?.loadSavedVaultProject) {
      NS.dangScammer.loadSavedVaultProject(rec);
      return;
    }
    if (rec.studioId === 'danglovepdf' && NS.dangLovePdf?.loadSavedProject) {
      NS.dangLovePdf.loadSavedProject(rec);
      return;
    }
    if (rec.pdfBlob || rec.fileBlob) {
      triggerBlobDownload(rec.pdfBlob || rec.fileBlob, rec.fileName || `${rec.title}.pdf`);
    }
  }

  async function saveHandwritingProfile(profile) {
    const now = Date.now();
    const id = profile?.id || `hw_prof_${now}_${Math.random().toString(36).slice(2, 6)}`;
    const rec = {
      id,
      name: String(profile?.name || 'Hồ sơ nét chữ cá nhân').slice(0, 120),
      sourceType: String(profile?.sourceType || '105_cell'),
      ttfBuffer: profile?.ttfBuffer || null,
      skeletonMap: profile?.skeletonMap || null,
      metrics: profile?.metrics || {},
      styleSpec: profile?.styleSpec || null,
      createdAt: Number(profile?.createdAt) || now,
      updatedAt: now,
    };
    const db = await openDb();
    if (!db || !db.objectStoreNames.contains(STORE_PROFILES)) return rec;
    await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_PROFILES, 'readwrite');
        tx.objectStore(STORE_PROFILES).put(rec);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_e) { resolve(); }
    });
    return rec;
  }

  async function listHandwritingProfiles() {
    const db = await openDb();
    if (!db || !db.objectStoreNames.contains(STORE_PROFILES)) return [];
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_PROFILES, 'readonly');
        const req = tx.objectStore(STORE_PROFILES).getAll();
        req.onsuccess = () => resolve((req.result || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
        req.onerror = () => resolve([]);
      } catch (_e) { resolve([]); }
    });
  }

  async function deleteHandwritingProfile(id) {
    const db = await openDb();
    if (!db || !id || !db.objectStoreNames.contains(STORE_PROFILES)) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_PROFILES, 'readwrite');
        tx.objectStore(STORE_PROFILES).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_e) { resolve(false); }
    });
  }

  async function saveOcrAssetMeta(meta) {
    const rec = { id: String(meta?.id || 'ocr_asset'), ...(meta || {}), updatedAt: Date.now() };
    const db = await openDb();
    if (!db || !db.objectStoreNames.contains(STORE_ASSETS_META)) return rec;
    await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_ASSETS_META, 'readwrite');
        tx.objectStore(STORE_ASSETS_META).put(rec);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_e) { resolve(); }
    });
    return rec;
  }

  async function clearOcrAssetCache() {
    let freedCaches = 0;
    try {
      if (typeof global.caches !== 'undefined') {
        for (const name of ['ocr-onnx-v2', 'transformers-cache']) {
          if (await global.caches.delete(name)) freedCaches++;
        }
      }
    } catch (_e) {}
    const db = await openDb();
    if (db && db.objectStoreNames.contains(STORE_ASSETS_META)) {
      await new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_ASSETS_META, 'readwrite');
          tx.objectStore(STORE_ASSETS_META).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (_e) { resolve(); }
      });
    }
    return { freedCaches };
  }

  const api = Object.freeze({
    STUDIO_META,
    saveProject,
    listProjects,
    getProject,
    deleteProject,
    saveHandwritingProfile,
    listHandwritingProfiles,
    deleteHandwritingProfile,
    saveOcrAssetMeta,
    clearOcrAssetCache,
    triggerBlobDownload,
    confirmSaveBeforeExit,
    renderProjectsGalleryHtml,
    bindProjectsGalleryEvents,
    openProjectInTargetStudio,
  });

  NS.docVault = api;
  global.NoirUnifiedDocVault = api;
})(typeof window !== 'undefined' ? window : globalThis);
