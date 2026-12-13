/**
 * ============================================================================
 * 📋 GIỌNG ĐĂNG — NGĂN KÉO ĐA TÁC VỤ (2 TAB) & FLOATING TASK PILL (v236)
 * (modules/giongdang/giongDangVoiceJobsDrawer.js)
 * ============================================================================
 * SPEC-BNS-MOD55-BG-v230 · Gates G10 & G11:
 *   - Floating Task Pill (`#gd-floating-task-pill`) hiển thị xuyên suốt 56 module
 *     khi có >= 1 tác vụ đang chạy/chờ/tạm dừng (tiến độ %, tên bài, RAM Trạm PC).
 *   - Ngăn kéo 2 Tab (`#modal-gd-voice-jobs-drawer`):
 *       + Tab 1: ⚡ Đang chạy & Hàng đợi (Tạm dừng, Tiếp tục, Ưu tiên chạy ngay,
 *         Kéo bù chunk từ Trạm PC, Hủy, Xóa độc lập).
 *       + Tab 2: 💾 Đã lưu trên máy — Audio Vault (Phát lại ngay, Tải .WAV,
 *         Tải .MP3, Xóa độc lập từng bản ghi trong IndexedDB v3).
 *   - Hiển thị minh bạch 2 chỉ số bộ nhớ: `RAM Trạm Đọc (Python): X / 1300 MB`
 *     và `RAM Tab trình duyệt: Y MB`.
 * ============================================================================
 */
(function initGiongDangVoiceJobsDrawer(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const DRAWER_ID = 'modal-gd-voice-jobs-drawer';
  const PILL_ID = 'gd-floating-task-pill';

  let _activeTab = 'active'; // 'active' | 'vault'
  let _drawerEl = null;
  let _pillEl = null;
  let _previewAudioEl = null;
  let _previewUrl = '';

  function tr(s) {
    return typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || '');
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtLangFlag(lang) {
    const m = NS.giongDangLangPicker?.LANG_MAP?.[lang];
    return m ? `${m.flag} ${tr(m.shortLabel)}` : String(lang || 'vi').toUpperCase();
  }

  function fmtStatusBadge(status) {
    const map = {
      running: { txt: tr('Đang chạy'), cls: 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200' },
      queued: { txt: tr('Trong hàng đợi'), cls: 'bg-sky-500/20 border-sky-400/60 text-sky-200' },
      paused: { txt: tr('Tạm dừng'), cls: 'bg-amber-500/20 border-amber-400/60 text-amber-200' },
      completed: { txt: tr('Hoàn thành'), cls: 'bg-teal-500/20 border-teal-400/60 text-teal-200' },
      error: { txt: tr('Lỗi'), cls: 'bg-rose-500/20 border-rose-400/60 text-rose-200' },
      cancelled: { txt: tr('Đã hủy'), cls: 'bg-zinc-700/60 border-zinc-600 text-zinc-300' },
    };
    const item = map[status] || map.queued;
    return `<span class="px-2 py-0.5 rounded-md border text-[10.5px] font-bold whitespace-nowrap ${item.cls}">${esc(item.txt)}</span>`;
  }

  function _downloadBlob(blob, filename) {
    if (!blob || typeof document === 'undefined') return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_e) {} }, 4000);
  }

  function updateFloatingTaskPill(jobsListOpt = null, memOpt = null) {
    if (typeof document === 'undefined') return;
    const orch = NS.giongDangOrchestrator;
    const bgRunner = NS.biBackgroundRunner || global.BiBackgroundRunner;
    const jobs = Array.isArray(jobsListOpt) ? jobsListOpt : (orch?.listManagedJobs?.() || []);
    const bgTasks = bgRunner?.listActiveTasks?.() || [];
    const mem = memOpt || orch?.getRealMemoryTelemetry?.() || { sidecarPrivateMb: 0, sidecarCapMb: 1300, tabHeapMb: 0 };

    const activeJobs = jobs.filter((j) => j.status === 'running' || j.status === 'queued' || j.status === 'paused');
    const totalActiveCount = activeJobs.length + bgTasks.length;
    if (!totalActiveCount) {
      if (_pillEl) _pillEl.classList.add('hidden');
      return;
    }

    if (!_pillEl || !document.body.contains(_pillEl)) {
      _pillEl = document.createElement('button');
      _pillEl.type = 'button';
      _pillEl.id = PILL_ID;
      _pillEl.setAttribute('data-at-id', 'gd-floating-task-pill');
      _pillEl.className = 'fixed bottom-20 sm:bottom-5 right-3 z-[2147483100] flex items-center gap-2 px-3 py-2 min-h-[38px] rounded-2xl border-2 border-cyan-400/70 bg-zinc-950/95 hover:bg-zinc-900 text-zinc-100 shadow-2xl cursor-pointer text-xs font-bold transition';
      _pillEl.addEventListener('click', () => openDrawer('active'));
      document.body.appendChild(_pillEl);
    }

    const headVoice = activeJobs[0];
    const headBg = !headVoice ? bgTasks[0] : null;
    const title = headVoice ? (headVoice.title || tr('Tác vụ giọng đọc')) : (headBg?.title || tr('Đang xử lý tác vụ nền'));
    const icon = headVoice ? '🎙️' : '⚙️';
    const pct = headVoice
      ? (headVoice.totalChunks > 0 ? Math.min(100, Math.round((headVoice.doneChunks / headVoice.totalChunks) * 100)) : 0)
      : Math.max(0, Math.min(100, Math.round(Number(headBg?.progressPct || 0))));
    const dotCls = headVoice
      ? (headVoice.status === 'running' ? 'bg-emerald-400 animate-pulse' : headVoice.status === 'paused' ? 'bg-amber-400' : 'bg-sky-400')
      : 'bg-cyan-400 animate-pulse';
    const ramStr = mem.sidecarPrivateMb > 0 ? ` · ${Math.round(mem.sidecarPrivateMb)}/${mem.sidecarCapMb}MB` : '';
    _pillEl.classList.remove('hidden');
    _pillEl.innerHTML = `
      <span class="w-2.5 h-2.5 rounded-full shrink-0 ${dotCls}"></span>
      <span class="max-w-[140px] sm:max-w-[200px] truncate">${icon} ${esc(title)}</span>
      <span class="px-1.5 py-0.5 rounded-md bg-cyan-950 border border-cyan-400/50 text-cyan-200 text-[10.5px] font-extrabold whitespace-nowrap">${pct}%${totalActiveCount > 1 ? ` (+${totalActiveCount - 1})` : ''}</span>
      ${ramStr ? `<span class="hidden sm:inline text-[10.5px] text-zinc-400 font-mono">${esc(ramStr)}</span>` : ''}
    `;
  }

  async function _renderDrawerBody() {
    if (!_drawerEl) return;
    const orch = NS.giongDangOrchestrator;
    const bgRunner = NS.biBackgroundRunner || global.BiBackgroundRunner;
    const vault = NS.giongDangJobVault || global.NoirGiongDangJobVault;
    const mem = orch?.getRealMemoryTelemetry?.() || { sidecarPrivateMb: 0, sidecarCapMb: 1300, tabHeapMb: 0 };
    const managed = orch?.listManagedJobs?.() || [];
    const bgTasks = bgRunner?.listActiveTasks?.() || [];
    const plat = bgRunner?.getPlatformProfile?.() || null;
    const vaultJobs = (await vault?.listAllJobs?.().catch(() => [])) || [];

    const activeJobs = managed.filter((j) => j.status !== 'completed' && j.status !== 'cancelled');
    const savedJobs = vaultJobs
      .filter((j) => Number(j.doneChunks || j.totalChunks || 0) > 0 || j.status === 'completed')
      .sort((a, b) => Number(b.updatedAt || b.lastAccessAt || 0) - Number(a.updatedAt || a.lastAccessAt || 0));

    const bgTasksHtml = bgTasks.map((t) => `
      <div class="p-3 rounded-xl border border-cyan-500/40 bg-cyan-950/25 space-y-1.5" data-bg-task-row="${esc(t.id)}">
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0 flex-1">
            <div class="text-xs sm:text-sm font-extrabold text-cyan-100 truncate">⚙️ ${esc(t.title)}</div>
            <div class="text-[11px] text-zinc-300 mt-0.5">${esc(t.statusText)} · ${t.doneSteps}/${t.totalSteps} (${t.progressPct}%)</div>
          </div>
          <span class="px-2 py-0.5 rounded-md border border-cyan-400/60 bg-cyan-500/20 text-cyan-200 text-[10.5px] font-bold whitespace-nowrap">${esc(tr('Đang chạy nền'))}</span>
        </div>
        <div class="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
          <div class="h-full bg-gradient-to-r from-cyan-400 to-teal-300 transition-all" style="width:${t.progressPct}%"></div>
        </div>
      </div>
    `).join('');

    const platformBadgeHtml = plat
      ? `<div class="px-3 py-2 rounded-xl border ${plat.badgeTone === 'amber' ? 'border-amber-400/50 bg-amber-950/35 text-amber-100' : plat.badgeTone === 'emerald' ? 'border-emerald-400/50 bg-emerald-950/35 text-emerald-100' : 'border-cyan-400/45 bg-cyan-950/25 text-cyan-100'} text-[11px] leading-snug" data-at-id="bg-runner-platform-badge">
          <div class="font-extrabold">${esc(plat.badgeLabel)}</div>
          <div class="text-zinc-300 mt-0.5">${esc(plat.noticeText)}</div>
        </div>`
      : '';

    const listHtml = _activeTab === 'active'
      ? (activeJobs.length
          ? activeJobs.map((j) => {
              const pct = j.totalChunks > 0 ? Math.min(100, Math.round((j.doneChunks / j.totalChunks) * 100)) : 0;
              return `
                <div class="p-3 rounded-xl border border-zinc-800 bg-zinc-900/85 space-y-2" data-gd-job-row="${esc(j.jobId)}">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="min-w-0 flex-1">
                      <div class="text-xs sm:text-sm font-extrabold text-zinc-100 truncate">${esc(j.title)}</div>
                      <div class="text-[11px] text-zinc-400 mt-0.5">${esc(fmtLangFlag(j.lang))} · ${j.doneChunks}/${j.totalChunks} ${esc(tr('câu'))} (${pct}%)${j.engineActual ? ` · ${esc(j.engineActual)}` : ''}</div>
                    </div>
                    ${fmtStatusBadge(j.status)}
                  </div>
                  <div class="w-full h-2 rounded-full bg-zinc-800 overflow-hidden">
                    <div class="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all" style="width:${pct}%"></div>
                  </div>
                  ${j.errorMessage ? `<div class="text-[11px] text-amber-300 font-semibold">⚠️ ${esc(j.errorMessage)}</div>` : ''}
                  <div class="flex flex-wrap items-center gap-1.5">
                    ${j.status === 'running'
                      ? `<button type="button" data-gd-act="pause" data-gd-id="${esc(j.jobId)}" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-amber-600/30 hover:bg-amber-600/45 border border-amber-400/50 text-amber-100 text-[11px] font-bold cursor-pointer">⏸ ${esc(tr('Tạm dừng'))}</button>`
                      : `<button type="button" data-gd-act="resume" data-gd-id="${esc(j.jobId)}" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-emerald-600/30 hover:bg-emerald-600/45 border border-emerald-400/50 text-emerald-100 text-[11px] font-bold cursor-pointer">▶️ ${esc(tr('Tiếp tục'))}</button>`
                    }
                    ${j.status !== 'running'
                      ? `<button type="button" data-gd-act="prioritize" data-gd-id="${esc(j.jobId)}" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-violet-600/30 hover:bg-violet-600/45 border border-violet-400/50 text-violet-100 text-[11px] font-bold cursor-pointer">⬆️ ${esc(tr('Ưu tiên chạy ngay'))}</button>`
                      : ''
                    }
                    ${j.serverJobId
                      ? `<button type="button" data-gd-act="sync_chunks" data-gd-id="${esc(j.jobId)}" data-gd-sid="${esc(j.serverJobId)}" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-sky-600/30 hover:bg-sky-600/45 border border-sky-400/50 text-sky-100 text-[11px] font-bold cursor-pointer">🔄 ${esc(tr('Kéo về máy'))}</button>`
                      : ''
                    }
                    <button type="button" data-gd-act="cancel" data-gd-id="${esc(j.jobId)}" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-300 text-[11px] font-bold cursor-pointer">⏹ ${esc(tr('Hủy'))}</button>
                    <button type="button" data-gd-act="delete" data-gd-id="${esc(j.jobId)}" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/45 text-rose-200 text-[11px] font-bold cursor-pointer ml-auto">🗑️ ${esc(tr('Xóa'))}</button>
                  </div>
                </div>
              `;
            }).join('')
          : `<div class="p-6 text-center rounded-xl border border-zinc-800 bg-zinc-900/50 text-xs text-zinc-400">✨ ${esc(tr('Hiện không có tác vụ tạo giọng nào đang chờ. Khi bạn bấm đọc chương truyện, tác vụ sẽ hiện tại đây!'))}</div>`)
      : (savedJobs.length
          ? savedJobs.map((j) => {
              const mb = ((Number(j.approxBytes || j.sizeBytes || 0)) / (1024 * 1024)).toFixed(1);
              return `
                <div class="p-3 rounded-xl border border-zinc-800 bg-zinc-900/85 space-y-2" data-gd-vault-row="${esc(j.jobHash)}">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="min-w-0 flex-1">
                      <div class="text-xs sm:text-sm font-extrabold text-zinc-100 truncate">${esc(j.title || j.jobHash)}</div>
                      <div class="text-[11px] text-zinc-400 mt-0.5">${esc(fmtLangFlag(j.lang))} · ${Number(j.doneChunks || j.totalChunks || 0)} ${esc(tr('câu'))}${Number(mb) > 0 ? ` · ~${mb} MB` : ''}${j.hasAiScript ? ` · 🎬 ${esc(tr('Kịch bản AI'))}` : ''}</div>
                    </div>
                    ${fmtStatusBadge(j.status || 'completed')}
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <button type="button" data-gd-vault-act="play" data-gd-hash="${esc(j.jobHash)}" class="px-3 py-1 min-h-[32px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer">▶️ ${esc(tr('Phát lại ngay'))}</button>
                    <button type="button" data-gd-vault-act="wav" data-gd-hash="${esc(j.jobHash)}" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-100 text-[11px] font-bold cursor-pointer">💾 ${esc(tr('Tải .WAV'))}</button>
                    <button type="button" data-gd-vault-act="mp3" data-gd-hash="${esc(j.jobHash)}" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-teal-700/40 hover:bg-teal-700/60 border border-teal-400/50 text-teal-100 text-[11px] font-bold cursor-pointer">🎵 ${esc(tr('Tải .MP3'))}</button>
                    <button type="button" data-gd-vault-act="delete" data-gd-hash="${esc(j.jobHash)}" class="px-2.5 py-1 min-h-[32px] rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/45 text-rose-200 text-[11px] font-bold cursor-pointer ml-auto">🗑️ ${esc(tr('Xóa'))}</button>
                  </div>
                </div>
              `;
            }).join('')
          : `<div class="p-6 text-center rounded-xl border border-zinc-800 bg-zinc-900/50 text-xs text-zinc-400">💾 ${esc(tr('Kho âm thanh trên máy đang trống. Các chương đã đọc bằng Giọng Đăng sẽ tự lưu tại đây để phát lại 0 giây chờ!'))}</div>`);

    _drawerEl.innerHTML = `
      <div class="my-auto w-full max-w-2xl max-h-[92dvh] rounded-2xl border-2 border-cyan-400/60 bg-zinc-950 text-zinc-100 shadow-2xl flex flex-col overflow-hidden">
        <!-- Header -->
        <div class="px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-cyan-950/90 via-zinc-900 to-violet-950/80 flex items-center justify-between gap-2 shrink-0">
          <div class="min-w-0 flex-1">
            <div class="text-sm sm:text-base font-extrabold text-cyan-200 leading-tight">📋 ${esc(tr('Quản Lý Đa Tác Vụ & Kho Audio Giọng Đăng'))}</div>
            <div class="text-[11px] text-zinc-300 mt-0.5">🖥️ ${esc(tr('RAM Trạm Đọc (Python)'))}: <strong>${Math.round(mem.sidecarPrivateMb)} / ${mem.sidecarCapMb} MB</strong> · 🌐 ${esc(tr('RAM Tab trình duyệt'))}: <strong>${mem.tabHeapMb > 0 ? `${mem.tabHeapMb} MB` : '—'}</strong></div>
          </div>
          <button type="button" id="btn-gd-drawer-close" data-at-id="btn-gd-drawer-close" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer shrink-0">✕ ${esc(tr('Đóng'))}</button>
        </div>

        <!-- Tabs + Sync Server -->
        <div class="px-4 py-2.5 border-b border-zinc-800 bg-zinc-900/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-1.5">
            <button type="button" id="btn-gd-tab-active" data-at-id="btn-gd-tab-active" class="px-3 py-1.5 min-h-[34px] rounded-xl border text-xs font-extrabold cursor-pointer ${_activeTab === 'active' ? 'border-cyan-400 bg-cyan-600/35 text-white' : 'border-zinc-700 bg-zinc-950 text-zinc-400'}">⚡ ${esc(tr('Đang chạy & Hàng đợi'))} (${activeJobs.length})</button>
            <button type="button" id="btn-gd-tab-vault" data-at-id="btn-gd-tab-vault" class="px-3 py-1.5 min-h-[34px] rounded-xl border text-xs font-extrabold cursor-pointer ${_activeTab === 'vault' ? 'border-emerald-400 bg-emerald-600/35 text-white' : 'border-zinc-700 bg-zinc-950 text-zinc-400'}">💾 ${esc(tr('Đã lưu trên máy (Audio Vault)'))} (${savedJobs.length})</button>
          </div>
          <button type="button" id="btn-gd-drawer-sync-srv" data-at-id="btn-gd-drawer-sync-srv" class="px-2.5 py-1.5 min-h-[34px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-cyan-500/45 text-cyan-200 text-[11px] font-bold cursor-pointer">🔄 ${esc(tr('Đồng bộ Trạm PC'))}</button>
        </div>

        <!-- Body -->
        <div class="p-3.5 sm:p-4 overflow-y-auto flex-1 min-h-0 space-y-2.5">
          ${platformBadgeHtml}
          ${_activeTab === 'active' ? bgTasksHtml : ''}
          ${listHtml}
        </div>
      </div>
    `;

    _drawerEl.querySelector('#btn-gd-drawer-close')?.addEventListener('click', closeDrawer);
    _drawerEl.querySelector('#btn-gd-tab-active')?.addEventListener('click', () => { _activeTab = 'active'; _renderDrawerBody(); });
    _drawerEl.querySelector('#btn-gd-tab-vault')?.addEventListener('click', () => { _activeTab = 'vault'; _renderDrawerBody(); });
    _drawerEl.querySelector('#btn-gd-drawer-sync-srv')?.addEventListener('click', async () => {
      const synced = await orch?.syncServerJobs?.();
      NS.utils?.showToast?.(`🔄 ${tr('Đã đồng bộ')} ${(synced || []).length} ${tr('tác vụ từ Trạm Đọc PC!')}`, 'info', 2600);
      _renderDrawerBody();
    });

    _drawerEl.querySelectorAll('button[data-gd-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const act = btn.dataset.gdAct;
        const id = btn.dataset.gdId;
        const sid = btn.dataset.gdSid;
        if (act === 'pause') await orch?.pauseManagedJob?.(id);
        else if (act === 'resume') await orch?.resumeManagedJob?.(id);
        else if (act === 'prioritize') await orch?.prioritizeManagedJob?.(id);
        else if (act === 'cancel') await orch?.cancelManagedJob?.(id);
        else if (act === 'delete') await orch?.deleteManagedJob?.(id);
        else if (act === 'sync_chunks' && sid) {
          const r = await orch?.pullServerJobChunks?.(sid, id, 0);
          NS.utils?.showToast?.(`🔄 ${tr('Đã kéo bù')} ${r?.pulled || 0} ${tr('câu từ Trạm Đọc PC về máy!')}`, 'success', 3000);
        }
        _renderDrawerBody();
      });
    });

    _drawerEl.querySelectorAll('button[data-gd-vault-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const act = btn.dataset.gdVaultAct;
        const hash = btn.dataset.gdHash;
        if (!hash) return;
        if (act === 'delete') {
          await orch?.deleteManagedJob?.(hash);
          _renderDrawerBody();
          return;
        }
        if (act === 'wav' || act === 'mp3') {
          NS.utils?.showToast?.(`⏳ ${tr('Đang xuất tệp âm thanh từ Kho lưu trữ...')}`, 'info', 2400);
          const exp = await orch?.exportJobByHash?.(hash, act);
          if (exp?.blob) {
            _downloadBlob(exp.blob, `GiongDang_${hash.slice(0, 8)}.${exp.ext || act}`);
            NS.utils?.showToast?.(`✅ ${tr('Đã tải xong tệp âm thanh!')}`, 'success', 2600);
          }
          return;
        }
        if (act === 'play') {
          NS.utils?.showToast?.(`▶️ ${tr('Đang nạp âm thanh từ Kho lưu trữ...')}`, 'info', 2200);
          const exp = await orch?.exportJobByHash?.(hash, 'wav');
          if (exp?.blob && typeof global.Audio === 'function') {
            if (_previewAudioEl) { try { _previewAudioEl.pause(); } catch (_e) {} }
            if (_previewUrl) { try { URL.revokeObjectURL(_previewUrl); } catch (_e) {} }
            _previewUrl = URL.createObjectURL(exp.blob);
            _previewAudioEl = new global.Audio(_previewUrl);
            _previewAudioEl.play().catch(() => {});
            orch?.setViewingJob?.(hash);
          }
        }
      });
    });
  }

  function openDrawer(tab = 'active') {
    if (typeof document === 'undefined') return null;
    _activeTab = tab === 'vault' ? 'vault' : 'active';
    document.getElementById(DRAWER_ID)?.remove();
    const modal = document.createElement('div');
    modal.id = DRAWER_ID;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('data-at-id', 'modal-gd-voice-jobs-drawer');
    modal.className = 'fixed inset-0 z-[2147483210] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto';
    modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;inset:0;width:100vw;height:100dvh;z-index:2147483210;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(5,6,11,0.84);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);overflow-y:auto;box-sizing:border-box;';
    document.body.appendChild(modal);
    _drawerEl = modal;
    _renderDrawerBody();
    return modal;
  }

  function closeDrawer() {
    if (_drawerEl) {
      _drawerEl.remove();
      _drawerEl = null;
    }
  }

  // Tự động đăng ký lắng nghe Multi-Job Registry & BiBackgroundRunner để cập nhật Floating Task Pill xuyên suốt 56 module!
  if (NS.giongDangOrchestrator?.subscribeRegistry) {
    NS.giongDangOrchestrator.subscribeRegistry((jobs, mem) => {
      updateFloatingTaskPill(jobs, mem);
      if (_drawerEl && _activeTab === 'active') {
        _renderDrawerBody();
      }
    });
  }
  if (NS.biBackgroundRunner?.subscribe) {
    NS.biBackgroundRunner.subscribe(() => {
      updateFloatingTaskPill();
      if (_drawerEl && _activeTab === 'active') {
        _renderDrawerBody();
      }
    });
  }

  const api = {
    openDrawer,
    closeDrawer,
    updateFloatingTaskPill,
  };

  NS.giongDangJobsDrawer = api;
  global.GiongDangVoiceJobsDrawer = api;
})(typeof window !== 'undefined' ? window : globalThis);
