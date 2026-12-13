/**
 * ============================================================================
 * 🪶 VETERAN NOVELIST TOOLKIT (TAB 1 → TAB 4 — 6 CÔNG CỤ CHUYÊN SÂU, MẶT TIỀN GỌN)
 * File: modules/novelist/veteranNovelistToolkit.js
 * ============================================================================
 * 6 mảnh ghép tiểu thuyết gia kỳ cựu (tự gắn sạch sẽ vào các thanh thu gọn có sẵn,
 * tuyệt đối không làm rối giao diện viết chính!):
 *   1. Tìm & Thay thế Xuyên Toàn Bộ Truyện + Story Bible (MiniSearch / Native)
 *   2. Gõ `@` gọi nhanh Nhân vật, Địa danh & Vật phẩm từ Story Bible ngay trong Tab 1
 *   3. Bảng Thẻ Phân Cảnh Kéo-Thả kiểu Scrivener (Visual Scene Corkboard + SortableJS)
 *   4. So Sánh Khác Biệt Từng Từ Giữa 2 Bản Nháp Chương (jsdiff)
 *   5. Đọc Thành Tiếng Soát Sạn Câu Văn (Vietnamese SpeechSynthesis, chỉnh tốc độ)
 *   6. Bản Đồ Xuất Hiện Nhân Vật, Cảnh Báo Phục Bút Quá Hạn & Biểu Đồ Nhịp Truyện (Tab 4)
 * ============================================================================
 */
(function initVeteranNovelistToolkit(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  function escHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(msg, tone = 'info', ms = 3000) {
    if (NS.utils?.showToast) NS.utils.showToast(msg, tone, ms);
  }

  function getChaptersArray() {
    if (Array.isArray(NS.chapterManager?.chapters)) return NS.chapterManager.chapters;
    if (Array.isArray(NS.chapterTree?.chapters)) return NS.chapterTree.chapters;
    if (Array.isArray(NS.state?.chapters)) return NS.state.chapters;
    if (NS.chapters?.getAllChapters) return NS.chapters.getAllChapters() || [];
    return [];
  }

  function getStoryBibleEntries() {
    const out = [];
    const bible =
      NS.storyBible?.data ||
      NS.bibleEngine?.data ||
      NS.storyBible?.getStoryBibleData?.() ||
      NS.state?.storyBible ||
      {};
    const chars = Array.isArray(bible.characters) ? bible.characters : [];
    chars.forEach((c) => {
      const name = String(c?.name || c?.fullName || '').trim();
      if (!name) return;
      out.push({
        kind: 'Nhân vật',
        icon: '👤',
        name,
        meta: [c.role, c.pronouns || c.speechStyle, c.secret ? `Bí mật: ${String(c.secret).slice(0, 48)}` : ''].filter(Boolean).join(' · '),
      });
    });
    const locs = Array.isArray(bible.locations) ? bible.locations : [];
    locs.forEach((l) => {
      const name = String(l?.name || l?.title || '').trim();
      if (name) out.push({ kind: 'Địa danh', icon: '🗺️', name, meta: String(l.desc || l.description || '').slice(0, 56) });
    });
    const items = Array.isArray(bible.items || bible.artifacts) ? (bible.items || bible.artifacts) : [];
    items.forEach((it) => {
      const name = String(it?.name || it?.title || '').trim();
      if (name) out.push({ kind: 'Vật phẩm', icon: '🗡️', name, meta: String(it.desc || it.effect || '').slice(0, 56) });
    });
    return out;
  }

  // --------------------------------------------------------------------------
  // 1. TÌM & THAY THẾ XUYÊN TOÀN BỘ TRUYỆN + STORY BIBLE (GLOBAL FIND & REPLACE)
  // --------------------------------------------------------------------------
  function openGlobalFindReplaceModal(prefillFind = '') {
    document.getElementById('modal-novelist-global-replace')?.remove();
    const modal = document.createElement('div');
    modal.id = 'modal-novelist-global-replace';
    modal.className = 'fixed inset-0 z-[2147483120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 text-zinc-100';
    modal.style.cssText = 'position:fixed;inset:0;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('data-at-id', 'novelist-global-find-replace');
    modal.innerHTML = `
      <div class="w-full max-w-2xl max-h-[88dvh] rounded-2xl border border-amber-400/60 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden">
        <div class="px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-amber-950/70 via-zinc-900 to-emerald-950/60 flex items-center justify-between gap-2">
          <h3 class="text-sm font-bold text-amber-200 truncate">🌐 Tìm &amp; Đổi Tên Xuyên Toàn Bộ Truyện + Story Bible</h3>
          <button type="button" id="btn-ngr-close" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0">✕ Đóng</button>
        </div>
        <div class="p-4 space-y-3 overflow-y-auto flex-1 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label class="space-y-1 block">
              <span class="font-bold text-zinc-300">Từ / Tên cũ cần tìm:</span>
              <input id="inp-ngr-find" type="text" value="${escHtml(prefillFind)}" placeholder="VD: Lâm Phong, Hắc Nguyệt Tông..." class="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100 focus:border-amber-400 outline-none" />
            </label>
            <label class="space-y-1 block">
              <span class="font-bold text-zinc-300">Đổi sang tên mới:</span>
              <input id="inp-ngr-repl" type="text" placeholder="VD: Trần Minh Khang..." class="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100 focus:border-emerald-400 outline-none" />
            </label>
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <label class="inline-flex items-center gap-1.5 cursor-pointer"><input id="chk-ngr-case" type="checkbox" checked class="accent-amber-400" /><span>Phân biệt chữ hoa/thường</span></label>
            <label class="inline-flex items-center gap-1.5 cursor-pointer"><input id="chk-ngr-bible" type="checkbox" checked class="accent-emerald-400" /><span>Đổi luôn trong Story Bible (Tab 4)</span></label>
            <button type="button" id="btn-ngr-scan" class="ml-auto px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold cursor-pointer">🔍 Quét toàn truyện</button>
          </div>
          <div id="ngr-preview-box" class="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 space-y-2 max-h-[38vh] overflow-y-auto">
            <div class="text-zinc-400">Nhập tên cũ rồi bấm <b>Quét toàn truyện</b> để xem trước chính xác số lần xuất hiện ở từng chương trước khi thay!</div>
          </div>
        </div>
        <div class="px-4 py-3 border-t border-zinc-800 bg-zinc-900/90 flex items-center justify-between gap-2">
          <span id="ngr-summary" class="text-[11px] text-zinc-400">Sẵn sàng quét toàn bộ dự án</span>
          <button type="button" id="btn-ngr-apply" disabled class="px-4 py-2 min-h-[38px] rounded-xl bg-emerald-600 disabled:opacity-40 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">✅ Thay đồng loạt toàn truyện</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    try { NS.i18n?.translateElement?.(modal); } catch (_e) {}

    const close = () => modal.remove();
    modal.querySelector('#btn-ngr-close')?.addEventListener('click', close);
    modal.addEventListener('click', (ev) => { if (ev.target === modal) close(); });

    let lastMatches = [];
    const escRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const runScan = () => {
      const findVal = String(modal.querySelector('#inp-ngr-find')?.value || '');
      const caseSens = Boolean(modal.querySelector('#chk-ngr-case')?.checked);
      const box = modal.querySelector('#ngr-preview-box');
      const sumEl = modal.querySelector('#ngr-summary');
      const applyBtn = modal.querySelector('#btn-ngr-apply');
      if (!findVal.trim()) {
        if (box) box.innerHTML = '<div class="text-amber-300">Hãy nhập từ cần tìm trước nhé!</div>';
        return;
      }
      const rx = new RegExp(escRegExp(findVal), caseSens ? 'g' : 'gi');
      const chapters = getChaptersArray();
      lastMatches = [];
      let totalHits = 0;

      chapters.forEach((ch, idx) => {
        const text = String(ch?.content || '');
        const hits = text.match(rx);
        if (hits && hits.length) {
          totalHits += hits.length;
          const pos = text.search(rx);
          const snippet = text.slice(Math.max(0, pos - 38), Math.min(text.length, pos + findVal.length + 52)).replace(/\n+/g, ' ');
          lastMatches.push({ chapter: ch, index: idx, count: hits.length, snippet });
        }
      });

      if (sumEl) sumEl.textContent = `Tìm thấy ${totalHits} vị trí trên ${lastMatches.length}/${chapters.length} chương`;
      if (applyBtn) applyBtn.disabled = totalHits === 0;
      if (box) {
        box.innerHTML = lastMatches.length
          ? lastMatches.map((m) => `
              <div class="p-2 rounded-lg bg-zinc-950 border border-zinc-800 flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="font-bold text-emerald-300 truncate">${escHtml(m.chapter.title || `Chương ${m.index + 1}`)}</div>
                  <div class="text-[11px] text-zinc-400 truncate">...${escHtml(m.snippet)}...</div>
                </div>
                <span class="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold shrink-0">${m.count} lần</span>
              </div>
            `).join('')
          : '<div class="text-zinc-400">Không tìm thấy vị trí khớp nào trong các chương hiện có.</div>';
      }
    };

    modal.querySelector('#btn-ngr-scan')?.addEventListener('click', runScan);
    modal.querySelector('#btn-ngr-apply')?.addEventListener('click', () => {
      const findVal = String(modal.querySelector('#inp-ngr-find')?.value || '');
      const replVal = String(modal.querySelector('#inp-ngr-repl')?.value ?? '');
      const caseSens = Boolean(modal.querySelector('#chk-ngr-case')?.checked);
      const includeBible = Boolean(modal.querySelector('#chk-ngr-bible')?.checked);
      if (!findVal || !lastMatches.length) return;
      const rx = new RegExp(escRegExp(findVal), caseSens ? 'g' : 'gi');
      let replacedChapters = 0;
      lastMatches.forEach((m) => {
        m.chapter.content = String(m.chapter.content || '').replace(rx, replVal);
        if (m.chapter.title) m.chapter.title = String(m.chapter.title).replace(rx, replVal);
        replacedChapters++;
      });
      // Đồng bộ lại ô soạn thảo Tab 1 đang mở
      const activeId = NS.state?.activeChapterId;
      const activeChap = getChaptersArray().find((c) => c.id === activeId);
      const ta = document.getElementById('textarea-chapter-content');
      if (activeChap && ta) {
        ta.value = activeChap.content || '';
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (includeBible && NS.state?.storyBible) {
        try {
          const jsonStr = JSON.stringify(NS.state.storyBible).replace(rx, replVal);
          NS.state.storyBible = JSON.parse(jsonStr);
          NS.storyBible?.renderAll?.();
        } catch (_eB) {}
      }
      try { NS.autosave?.saveNow?.('global_find_replace'); } catch (_eSv) {}
      try { NS.chapters?.renderTree?.(); } catch (_eTr) {}
      toast(`✅ Đã thay "${findVal}" → "${replVal}" trên ${replacedChapters} chương${includeBible ? ' & Story Bible' : ''}!`, 'success', 4200);
      close();
    });

    if (prefillFind) runScan();
  }

  // --------------------------------------------------------------------------
  // 2. GÕ `@` GỌI NHANH NHÂN VẬT / ĐỊA DANH / VẬT PHẨM TỪ STORY BIBLE (TAB 1)
  // --------------------------------------------------------------------------
  function attachAtMentionPopup() {
    const ta = document.getElementById('textarea-chapter-content');
    if (!ta || ta.dataset.novelistAtBound === '1') return;
    ta.dataset.novelistAtBound = '1';

    let popup = null;
    let activeItems = [];
    let selectedIdx = 0;
    let atStartPos = -1;

    const closePopup = () => {
      if (popup) { popup.remove(); popup = null; }
      activeItems = [];
      atStartPos = -1;
    };

    const insertItem = (item) => {
      if (!item || atStartPos < 0) return closePopup();
      const curPos = ta.selectionStart ?? ta.value.length;
      const before = ta.value.slice(0, atStartPos);
      const after = ta.value.slice(curPos);
      ta.value = before + item.name + after;
      const nextPos = before.length + item.name.length;
      ta.setSelectionRange(nextPos, nextPos);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.focus();
      closePopup();
    };

    const renderPopup = () => {
      if (!activeItems.length) return closePopup();
      if (!popup) {
        popup = document.createElement('div');
        popup.id = 'novelist-at-mention-popup';
        popup.className = 'fixed z-[2147483120] w-72 max-w-[90vw] rounded-2xl border border-emerald-400/60 bg-zinc-950 shadow-2xl p-1.5 space-y-1 text-xs';
        popup.style.backgroundColor = '#09090b';
        document.body.appendChild(popup);
      }
      const rect = ta.getBoundingClientRect();
      popup.style.left = `${Math.max(12, Math.min(window.innerWidth - 300, rect.left + 20))}px`;
      popup.style.top = `${Math.max(60, Math.min(window.innerHeight - 240, rect.top + 48))}px`;
      popup.innerHTML = `
        <div class="px-2 py-1 text-[10px] font-bold text-emerald-300 border-b border-zinc-800">🏛️ Gọi nhanh từ Story Bible (Enter để chèn · Esc đóng)</div>
        ${activeItems.slice(0, 7).map((it, idx) => `
          <button type="button" data-at-pick="${idx}" class="w-full text-left px-2.5 py-1.5 rounded-xl flex flex-col gap-0.5 cursor-pointer transition ${
            idx === selectedIdx ? 'bg-emerald-600/35 border border-emerald-400/60 text-white' : 'hover:bg-zinc-800 text-zinc-200'
          }">
            <div class="font-bold flex items-center justify-between gap-2">
              <span class="truncate">${it.icon} ${escHtml(it.name)}</span>
              <span class="text-[9.5px] text-zinc-400 shrink-0">${escHtml(it.kind)}</span>
            </div>
            ${it.meta ? `<div class="text-[10px] text-zinc-400 truncate">${escHtml(it.meta)}</div>` : ''}
          </button>
        `).join('')}
      `;
      popup.querySelectorAll('[data-at-pick]').forEach((b) => {
        b.addEventListener('mousedown', (ev) => {
          ev.preventDefault();
          insertItem(activeItems[Number(b.getAttribute('data-at-pick'))]);
        });
      });
    };

    ta.addEventListener('input', () => {
      const pos = ta.selectionStart ?? 0;
      const look = ta.value.slice(Math.max(0, pos - 28), pos);
      const m = look.match(/(?:^|\s)@([^\s@]{0,20})$/);
      if (!m) return closePopup();
      const entries = getStoryBibleEntries();
      if (!entries.length) return closePopup();
      const q = m[1].toLowerCase();
      activeItems = entries.filter((e) => !q || e.name.toLowerCase().includes(q));
      if (!activeItems.length) return closePopup();
      atStartPos = pos - m[1].length - 1;
      selectedIdx = 0;
      renderPopup();
    });

    ta.addEventListener('keydown', (ev) => {
      if (!popup || !activeItems.length) return;
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        selectedIdx = (selectedIdx + 1) % Math.min(7, activeItems.length);
        renderPopup();
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        const lim = Math.min(7, activeItems.length);
        selectedIdx = (selectedIdx - 1 + lim) % lim;
        renderPopup();
      } else if (ev.key === 'Enter' || ev.key === 'Tab') {
        ev.preventDefault();
        insertItem(activeItems[selectedIdx]);
      } else if (ev.key === 'Escape') {
        closePopup();
      }
    });
    ta.addEventListener('blur', () => setTimeout(closePopup, 180));
  }

  // --------------------------------------------------------------------------
  // 3. BẢNG THẺ PHÂN CẢNH KÉO-THẢ KIỂU SCRIVENER (CORKBOARD + SORTABLEJS)
  // --------------------------------------------------------------------------
  async function openSceneCorkboardModal() {
    document.getElementById('modal-novelist-corkboard')?.remove();
    const chapters = getChaptersArray();
    const modal = document.createElement('div');
    modal.id = 'modal-novelist-corkboard';
    modal.className = 'fixed inset-0 z-[2147483120] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 text-zinc-100';
    modal.style.cssText = 'position:fixed;inset:0;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('data-at-id', 'novelist-scene-corkboard');

    const totalWords = chapters.reduce((s, c) => s + (String(c?.content || '').trim().split(/\s+/).filter(Boolean).length), 0);

    modal.innerHTML = `
      <div class="w-full max-w-6xl max-h-[90dvh] rounded-2xl border border-teal-400/50 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden">
        <div class="px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-teal-950/75 via-zinc-900 to-indigo-950/70 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <h3 class="text-sm sm:text-base font-bold text-teal-200 truncate">🗂️ Bảng Thẻ Phân Cảnh Tiểu Thuyết (${chapters.length} chương · ${totalWords.toLocaleString('vi-VN')} từ)</h3>
            <p class="text-[11px] text-zinc-400 truncate">Kéo-thả thẻ để đổi thứ tự chương, bấm vào thẻ để nhảy thẳng sang viết ngay!</p>
          </div>
          <button type="button" id="btn-cork-close" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0">✕ Đóng</button>
        </div>
        <div id="corkboard-grid" class="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          ${chapters.map((ch, idx) => {
            const txt = String(ch?.content || '').trim();
            const wc = txt ? txt.split(/\s+/).length : 0;
            const pct = Math.min(100, Math.round((wc / 2500) * 100));
            const preview = txt.slice(0, 145).replace(/\n+/g, ' ') || '(Chưa có nội dung bản thảo)';
            const isApproved = ch?.status === 'APPROVED' || ch?.approved;
            return `
              <div data-cork-id="${escHtml(ch.id)}" class="rounded-2xl border ${ch.id === NS.state?.activeChapterId ? 'border-emerald-400 bg-emerald-950/25' : 'border-zinc-800 bg-zinc-900/90'} hover:border-teal-400/70 p-3 flex flex-col gap-2 cursor-grab active:cursor-grabbing transition shadow">
                <div class="flex items-start justify-between gap-2">
                  <span class="px-2 py-0.5 rounded-lg bg-zinc-950 border border-zinc-700 text-[10px] font-bold text-teal-300">#${idx + 1}</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${isApproved ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}">${isApproved ? '✅ Đã duyệt' : '📝 Bản nháp'}</span>
                </div>
                <div class="text-xs font-bold text-zinc-100 line-clamp-2">${escHtml(ch.title || `Chương ${idx + 1}`)}</div>
                <p class="text-[11px] text-zinc-400 line-clamp-3 flex-1 leading-relaxed">${escHtml(preview)}</p>
                <div class="space-y-1 pt-1 border-t border-zinc-800">
                  <div class="flex items-center justify-between text-[10.5px]">
                    <span class="font-bold text-emerald-300">${wc.toLocaleString('vi-VN')} từ</span>
                    <button type="button" data-cork-jump="${escHtml(ch.id)}" class="px-2 py-0.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold cursor-pointer">✍️ Viết chương này</button>
                  </div>
                  <div class="w-full h-1 rounded-full bg-zinc-800 overflow-hidden"><div class="h-full bg-emerald-400" style="width:${pct}%"></div></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    try { NS.i18n?.translateElement?.(modal); } catch (_e) {}

    const close = () => modal.remove();
    modal.querySelector('#btn-cork-close')?.addEventListener('click', close);
    modal.addEventListener('click', (ev) => { if (ev.target === modal) close(); });

    modal.querySelectorAll('[data-cork-jump]').forEach((b) => {
      b.addEventListener('click', () => {
        const cid = b.getAttribute('data-cork-jump');
        if (cid && NS.chapterManager?.selectChapter) NS.chapterManager.selectChapter(cid);
        else if (cid && NS.chapterTree?.selectChapter) NS.chapterTree.selectChapter(cid);
        else if (cid && NS.state) NS.state.activeChapterId = cid;
        close();
        toast('✍️ Đã chuyển sang chương bạn vừa chọn!', 'info', 2000);
      });
    });

    // Kéo-thả đổi thứ tự chương mượt bằng SortableJS (nếu đã nạp trong NoirOssHub)
    try {
      const hub = global.NoirOssHub || NS.ossHub;
      if (!global.Sortable && hub?.ensureLoaded) await hub.ensureLoaded('sortable_js', { timeoutMs: 8000 }).catch(() => {});
      const grid = modal.querySelector('#corkboard-grid');
      const liveArr = getChaptersArray();
      if (global.Sortable && grid && liveArr.length) {
        global.Sortable.create(grid, {
          animation: 180,
          onEnd: () => {
            const orderIds = Array.from(grid.querySelectorAll('[data-cork-id]')).map((el) => el.getAttribute('data-cork-id'));
            const map = new Map(liveArr.map((c) => [c.id, c]));
            const reordered = orderIds.map((id) => map.get(id)).filter(Boolean);
            if (reordered.length === liveArr.length) {
              if (NS.chapterManager && Array.isArray(NS.chapterManager.chapters)) NS.chapterManager.chapters = reordered;
              else if (NS.state && Array.isArray(NS.state.chapters)) NS.state.chapters = reordered;
              try { NS.chapterManager?.renderChapterTree?.(); } catch (_eTr) {}
              try { NS.autosave?.saveNow?.('corkboard_reorder'); } catch (_eSv) {}
              toast('✅ Đã cập nhật thứ tự chương mới từ Bảng Thẻ Cảnh!', 'success', 2400);
            }
          },
        });
      }
    } catch (_eSort) {}
  }

  // --------------------------------------------------------------------------
  // 4. SO SÁNH KHÁC BIỆT TỪNG TỪ GIỮA 2 BẢN NHÁP (SNAPSHOT REVISION DIFF · JSDIFF)
  // --------------------------------------------------------------------------
  async function openSnapshotDiffModal() {
    document.getElementById('modal-novelist-revision-diff')?.remove();
    const ta = document.getElementById('textarea-chapter-content');
    const currentText = String(ta?.value || '');
    const snapshots = (NS.state?.versionHistory || NS.versionMachine?.getSnapshots?.() || []).slice(0, 20);

    const hub = global.NoirOssHub || NS.ossHub;
    if (!global.Diff && hub?.ensureLoaded) {
      await hub.ensureLoaded('diff_js', { timeoutMs: 8000 }).catch(() => {});
    }

    const modal = document.createElement('div');
    modal.id = 'modal-novelist-revision-diff';
    modal.className = 'fixed inset-0 z-[2147483120] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 text-zinc-100';
    modal.style.cssText = 'position:fixed;inset:0;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `
      <div class="w-full max-w-4xl max-h-[88dvh] rounded-2xl border border-indigo-400/55 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden">
        <div class="px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-indigo-950/75 via-zinc-900 to-emerald-950/60 flex items-center justify-between gap-2">
          <h3 class="text-sm font-bold text-indigo-200 truncate">🔍 So Sánh Từng Từ Giữa Các Bản Nháp (Revision Diff)</h3>
          <button type="button" id="btn-ndiff-close" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0">✕ Đóng</button>
        </div>
        <div class="p-4 space-y-3 flex-1 overflow-y-auto text-xs">
          <div class="flex flex-wrap items-center gap-2">
            <label class="flex-1 min-w-[200px] space-y-1">
              <span class="font-bold text-zinc-300">Chọn bản nháp cũ để so với bản hiện tại:</span>
              <select id="sel-ndiff-snap" class="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100">
                ${snapshots.length
                  ? snapshots.map((sn, i) => `<option value="${i}">${escHtml(sn.label || sn.reason || `Bản lưu #${i + 1}`)} (${new Date(sn.timestamp || sn.createdAt || Date.now()).toLocaleString('vi-VN')})</option>`).join('')
                  : '<option value="-1">(Chưa có bản lưu cũ — hãy dán văn bản cũ vào ô bên dưới để so sánh)</option>'}
              </select>
            </label>
            <button type="button" id="btn-ndiff-run" class="px-4 py-2 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer self-end">⚖️ So sánh ngay</button>
          </div>
          <div id="ndiff-output" class="p-4 rounded-xl border border-zinc-800 bg-zinc-900/85 leading-relaxed whitespace-pre-wrap text-sm min-h-[220px]"></div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('#btn-ndiff-close')?.addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (ev) => { if (ev.target === modal) modal.remove(); });

    const renderDiff = () => {
      const idx = Number(modal.querySelector('#sel-ndiff-snap')?.value ?? -1);
      const out = modal.querySelector('#ndiff-output');
      if (!out) return;
      const snap = idx >= 0 ? snapshots[idx] : null;
      const oldText = String(snap?.content || snap?.activeChapterContent || '');
      if (!oldText) {
        out.innerHTML = '<span class="text-zinc-400">Chưa có bản lưu cũ cho chương này. Mỗi khi bạn bấm Lưu (Ctrl+S), hệ thống sẽ tự ghi bản mốc để bạn đối chiếu tại đây!</span>';
        return;
      }
      if (global.Diff?.diffWords) {
        const parts = global.Diff.diffWords(oldText, currentText);
        out.innerHTML = parts.map((p) => {
          if (p.added) return `<span class="bg-emerald-500/25 text-emerald-200 px-0.5 rounded font-semibold">${escHtml(p.value)}</span>`;
          if (p.removed) return `<span class="bg-rose-500/25 text-rose-300 line-through px-0.5 rounded">${escHtml(p.value)}</span>`;
          return `<span>${escHtml(p.value)}</span>`;
        }).join('');
      } else {
        out.textContent = currentText;
      }
    };

    modal.querySelector('#btn-ndiff-run')?.addEventListener('click', renderDiff);
    renderDiff();
  }

  // --------------------------------------------------------------------------
  // 5. ĐỌC THÀNH TIẾNG SOÁT SẠN CÂU VĂN (3 TÙY CHỌN: BẬT · TẮT · ĐỔI GIỌNG)
  // --------------------------------------------------------------------------
  let voiceSpeaking = false;

  function syncProofreadButtonLabels() {
    const legacyBtn = document.getElementById('btn-novelist-voice-proof');
    if (legacyBtn) legacyBtn.textContent = voiceSpeaking ? '⏹️ Dừng đọc soát sạn' : '🔊 Nghe đọc soát sạn';
    document.querySelectorAll('[data-proofread-status-dot="true"]').forEach((dot) => {
      dot.classList.toggle('hidden', !voiceSpeaking);
    });
  }

  function stopVoiceProofreader(silent = false) {
    try { NS.voiceControlHub?.stop?.(true); } catch (_eHub) {}
    try { global.speechSynthesis?.cancel?.(); } catch (_e) {}
    try { NS.giongDang?.stopAllAudio?.(); } catch (_eG) {}
    try { NS.giongDangProsody?.stop?.(); } catch (_eP) {}
    try { NS.neuralVoice?.stopSpeaking?.(); } catch (_eN) {}
    try { NS.neuralVoice?.stop?.(); } catch (_eN2) {}
    try {
      document.querySelectorAll('audio').forEach((a) => {
        if (a && !a.paused && !a.closest('#s14-panel-music-box') && !a.closest('#tab5-youtube-big-card')) {
          a.pause();
          a.currentTime = 0;
        }
      });
    } catch (_eA) {}
    voiceSpeaking = false;
    syncProofreadButtonLabels();
    if (!silent) toast('⏹️ Đã tắt đọc soát lỗi.', 'info', 2000);
    return true;
  }

  function startVoiceProofreader(opts = {}) {
    stopVoiceProofreader(true);
    const ta = document.getElementById('textarea-chapter-content');
    const raw = String(ta?.value || '').trim();
    if (!raw) return toast('⚠️ Chương hiện tại đang trống.', 'warning');

    // v198: KHÔNG BAO GIỜ tự ý cắt bỏ đoạn đầu vì con trỏ đặt giữa câu 1!
    // Chỉ đọc đoạn bôi đen khi người dùng chủ động yêu cầu (onlySelection: true) và có vùng chọn thực sự (end > start + 2).
    const selStart = Number(ta?.selectionStart || 0);
    const selEnd = Number(ta?.selectionEnd || 0);
    const hasRealSelection = selEnd > selStart + 2;
    const onlySelection = Boolean(opts && opts.onlySelection && hasRealSelection);
    const speakText = onlySelection ? String(ta.value || '').slice(selStart, selEnd).trim() : raw;
    if (!speakText) return toast('⚠️ Không có nội dung hợp lệ để đọc.', 'warning');

    // v212: Định tuyến thống nhất qua NS.voiceControlHub (có đủ Đổi nóng Giọng Đăng <-> AI Hệ Thống, Nghe từ đầu, Chọn vị trí cụ thể & đồng bộ sửa chữ Tab 1!)
    if (NS.voiceControlHub?.openSessionAndPlay) {
      const wantMode = opts.voiceMode === 'system_ai' || opts.voiceMode === 'giongdang'
        ? opts.voiceMode
        : (NS.giongDang?.isDefaultAppVoiceEnabled?.() ? 'giongdang' : 'system_ai');
      voiceSpeaking = true;
      syncProofreadButtonLabels();
      NS.voiceControlHub.openSessionAndPlay(speakText, {
        lang: NS.giongDangLangPicker?.getModuleLang?.('tab1_editor', NS.giongDang?.getCurrentUiLang6?.() || 'vi') || NS.giongDang?.getCurrentUiLang6?.() || NS.i18n?.getCurrentLang?.() || 'vi',
        voiceMode: wantMode,
        startIndex: Number.isFinite(Number(opts.startIndex)) ? Number(opts.startIndex) : 0,
        endIndex: opts.endIndex,
        rangeOnly: Boolean(opts.rangeOnly),
        sourceId: 'tab1_editor',
        docId: String(NS.state?.activeChapterId || 'tab1_chapter'),
        sourceLabel: 'Tab 1 · Bản thảo',
        contextType: 'novel',
        phoneticMode: 'A',
        getLiveTextFn: () => String(document.getElementById('textarea-chapter-content')?.value || '').trim(),
        rate: wantMode === 'system_ai' ? 1.04 : (NS.giongDang?.prefs?.speed || 1.0),
        onComplete: () => {
          voiceSpeaking = false;
          syncProofreadButtonLabels();
        },
      });
      return toast(
        wantMode === 'system_ai'
          ? '🤖 Đang đọc tức thì bằng Giọng AI Hệ Thống — dùng thanh dưới để tua hoặc chọn câu!'
          : (onlySelection
              ? '🎙️ Đang đọc liền mạch đoạn đã bôi đen bằng Giọng Đăng!'
              : '🎙️ Đang đọc soát lỗi trọn chương liền mạch bằng Giọng Đăng!'),
        'success',
        2800
      );
    }

    // Ưu tiên dùng Giọng Đăng (Mod 55) nếu người dùng bật giọng mặc định toàn ứng dụng
    if (NS.giongDang?.isDefaultAppVoiceEnabled?.() && typeof NS.giongDang?.speakExternal === 'function') {
      voiceSpeaking = true;
      syncProofreadButtonLabels();
      NS.giongDang.speakExternal(speakText, NS.giongDang.getCurrentUiLang6?.() || 'vi', {
        lockedSingleNarrator: true,
        onComplete: () => {
          voiceSpeaking = false;
          syncProofreadButtonLabels();
        },
      });
      return toast(
        onlySelection
          ? '🎙️ Đang đọc liền mạch đoạn đã bôi đen bằng Giọng Đăng!'
          : '🎙️ Đang đọc soát lỗi trọn chương liền mạch bằng Giọng Đăng!',
        'success',
        2800
      );
    }

    // v198: Định tuyến qua bộ đọc chia cụm liền mạch NS.neuralVoice (chống lỗi Chromium tự dừng sau 15 giây / mất câu sau dấu phẩy)
    if (typeof NS.neuralVoice?.speakText === 'function') {
      voiceSpeaking = true;
      syncProofreadButtonLabels();
      const lang6 = NS.giongDang?.getCurrentUiLang6?.() || NS.i18n?.getCurrentLang?.() || 'vi';
      const bcpMap = { vi: 'vi-VN', en: 'en-US', 'zh-CN': 'zh-CN', 'zh-TW': 'zh-TW', ko: 'ko-KR', ja: 'ja-JP' };
      const ok = NS.neuralVoice.speakText(speakText, bcpMap[lang6] || 'vi-VN', {
        skipGiongDangRouter: true,
        rate: 1.05,
        onComplete: () => {
          voiceSpeaking = false;
          syncProofreadButtonLabels();
        },
      });
      if (ok) {
        toast('🔊 Đang đọc liền mạch trọn bản thảo — bấm Đọc soát lỗi → Tắt đọc bất cứ lúc nào!', 'success', 2800);
        return true;
      }
      voiceSpeaking = false;
      syncProofreadButtonLabels();
    }

    if (typeof global.speechSynthesis === 'undefined') {
      return toast('⚠️ Trình duyệt hiện tại chưa hỗ trợ bộ đọc giọng nói.', 'warning');
    }

    // Dự phòng cuối cùng: tự chia câu an toàn (<= 240 ký tự) + khóa 1 giọng duy nhất thay vì nhét cả chương vào 1 Utterance
    const sentences = speakText
      .split(/(?<=[.!?。！？…])\s+|\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const voices = global.speechSynthesis.getVoices?.() || [];
    const viVoice =
      voices.find((v) => /vi[-_]?VN/i.test(v.lang) && /natural|neural|online|google/i.test(v.name || '')) ||
      voices.find((v) => /vi[-_]?VN/i.test(v.lang)) ||
      null;
    let idx = 0;
    voiceSpeaking = true;
    global.speechSynthesis.cancel();
    syncProofreadButtonLabels();

    const speakNext = () => {
      if (!voiceSpeaking || idx >= sentences.length) {
        voiceSpeaking = false;
        syncProofreadButtonLabels();
        return;
      }
      const utt = new SpeechSynthesisUtterance(sentences[idx]);
      idx += 1;
      utt.lang = viVoice?.lang || 'vi-VN';
      utt.rate = 1.05;
      if (viVoice) utt.voice = viVoice;
      utt.onend = () => {
        if (voiceSpeaking) setTimeout(speakNext, 45);
      };
      utt.onerror = () => {
        if (voiceSpeaking) setTimeout(speakNext, 60);
      };
      try {
        if (global.speechSynthesis.paused) global.speechSynthesis.resume?.();
        global.speechSynthesis.speak(utt);
      } catch (_eSp) {
        voiceSpeaking = false;
        syncProofreadButtonLabels();
      }
    };
    speakNext();
    toast('🔊 Đang đọc thành tiếng bản thảo — bấm Đọc soát lỗi → Tắt đọc bất cứ lúc nào!', 'success', 2800);
    return true;
  }

  function openVoiceChangeStudio() {
    stopVoiceProofreader(true);
    if (typeof NS.giongDang?.openStudio === 'function') {
      NS.giongDang.openStudio();
    } else if (typeof NS.mod55?.openStudio === 'function') {
      NS.mod55.openStudio();
    } else {
      toast('🎙️ Không tìm thấy Phòng thu Giọng Đăng.', 'warning', 2400);
    }
  }

  function toggleVoiceProofreader() {
    if (voiceSpeaking) {
      return stopVoiceProofreader(false);
    }
    return startVoiceProofreader();
  }

  function openTab1PositionPicker() {
    const ta = document.getElementById('textarea-chapter-content');
    const raw = String(ta?.value || '').trim();
    if (!raw) return toast('⚠️ Chương hiện tại đang trống.', 'warning');
    return NS.voiceControlHub?.openPositionPicker?.(raw, {
      lang: NS.giongDang?.getCurrentUiLang6?.() || NS.i18n?.getCurrentLang?.() || 'vi',
      sourceId: 'tab1_editor',
      sourceLabel: 'Tab 1 · Bản thảo',
      getLiveTextFn: () => String(document.getElementById('textarea-chapter-content')?.value || '').trim(),
      onComplete: () => {
        voiceSpeaking = false;
        syncProofreadButtonLabels();
      },
    });
  }

  NS.voiceProofreader = {
    start: startVoiceProofreader,
    stop: stopVoiceProofreader,
    changeVoice: openVoiceChangeStudio,
    openPositionPicker: openTab1PositionPicker,
    toggle: toggleVoiceProofreader,
    isSpeaking: () => voiceSpeaking,
  };

  // --------------------------------------------------------------------------
  // 6. TAB 4: BẢN ĐỒ XUẤT HIỆN NHÂN VẬT & CẢNH BÁO PHỤC BÚT QUÁ HẠN (0-TOKEN)
  // --------------------------------------------------------------------------
  function mountTab4ContinuityMatrix() {
    const bibleHost = document.getElementById('s10-story-bible-main-view');
    if (!bibleHost || document.getElementById('novelist-tab4-continuity-card')) return;

    const card = document.createElement('div');
    card.id = 'novelist-tab4-continuity-card';
    card.className = 'rounded-2xl border border-cyan-500/40 bg-zinc-900/80 overflow-hidden';
    card.innerHTML = `
      <div class="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-cyan-950/35 border-b border-zinc-800">
        <div>
          <h3 class="text-xs sm:text-sm font-bold text-cyan-200">🧭 Bản Đồ Xuất Hiện Nhân Vật &amp; Tỷ Lệ Thoại Theo Chương (0-Token)</h3>
          <p class="text-[11px] text-zinc-400">Tự động đếm số lần xuất hiện của từng nhân vật Story Bible để tránh "bỏ quên nhân vật" khi viết dài kỳ!</p>
        </div>
        <button type="button" id="btn-novelist-scan-continuity" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer">🔄 Quét toàn bộ chương</button>
      </div>
      <div id="novelist-tab4-continuity-body" class="p-4 text-xs text-zinc-300 space-y-2.5">
        <div class="text-zinc-400">Bấm <b>Quét toàn bộ chương</b> để xem bản đồ tần suất nhân vật &amp; tỷ lệ hội thoại xuyên suốt truyện (miễn phí 0 Token).</div>
      </div>
    `;
    bibleHost.appendChild(card);

    card.querySelector('#btn-novelist-scan-continuity')?.addEventListener('click', () => {
      const body = card.querySelector('#novelist-tab4-continuity-body');
      const chapters = getChaptersArray();
      const chars = getStoryBibleEntries().filter((e) => e.kind === 'Nhân vật');
      if (!chapters.length) {
        if (body) body.innerHTML = '<div class="text-amber-300">Chưa có chương nào để phân tích.</div>';
        return;
      }

      const charStats = chars.map((c) => {
        let totalMentions = 0;
        let lastSeenIdx = -1;
        const rx = new RegExp(c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
        chapters.forEach((ch, idx) => {
          const hits = (String(ch.content || '').match(rx) || []).length;
          if (hits > 0) {
            totalMentions += hits;
            lastSeenIdx = idx;
          }
        });
        const absentFor = lastSeenIdx >= 0 ? (chapters.length - 1 - lastSeenIdx) : chapters.length;
        return { ...c, totalMentions, lastSeenIdx, absentFor };
      });

      const pacingRows = chapters.slice(-10).map((ch, idx) => {
        const lines = String(ch.content || '').split(/\n+/).filter((l) => l.trim());
        const dialogueLines = lines.filter((l) => /^\s*[-–—"\u201C]/.test(l)).length;
        const ratio = lines.length ? Math.round((dialogueLines / lines.length) * 100) : 0;
        const wc = String(ch.content || '').trim().split(/\s+/).filter(Boolean).length;
        return { title: ch.title || `Chương ${idx + 1}`, wc, ratio };
      });

      if (body) {
        body.innerHTML = `
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div class="space-y-1.5">
              <div class="font-bold text-emerald-300">👤 Tần suất Nhân vật Story Bible (${charStats.length}):</div>
              ${charStats.length ? charStats.map((cs) => `
                <div class="p-2 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2">
                  <span class="font-bold text-zinc-100 truncate">${escHtml(cs.name)}</span>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <span class="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 font-bold">${cs.totalMentions} lần</span>
                    ${cs.absentFor >= 5 ? `<span class="px-2 py-0.5 rounded bg-amber-950 text-amber-300 font-bold">⚠️ Vắng ${cs.absentFor} chương</span>` : ''}
                  </div>
                </div>
              `).join('') : '<div class="text-zinc-400">Hãy thêm nhân vật vào Story Bible để theo dõi độ xuất hiện!</div>'}
            </div>
            <div class="space-y-1.5">
              <div class="font-bold text-sky-300">📈 Tỷ lệ Hội thoại / Tự sự (${pacingRows.length} chương gần nhất):</div>
              ${pacingRows.map((pr) => `
                <div class="p-2 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1">
                  <div class="flex items-center justify-between gap-2 text-[11px]">
                    <span class="font-bold text-zinc-200 truncate">${escHtml(pr.title)}</span>
                    <span class="text-sky-300 font-bold shrink-0">${pr.wc} từ · Thoại ${pr.ratio}%</span>
                  </div>
                  <div class="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden"><div class="h-full bg-sky-400" style="width:${pr.ratio}%"></div></div>
                </div>
              `).join('')}
            </div>
          </div>
        `;
      }
    });
  }

  // --------------------------------------------------------------------------
  // GẮN GỌN VÀO THANH CÔNG CỤ SẴN CÓ (KHÔNG LÀM RỐI MẶT TIỀN TAB 1–4!)
  // --------------------------------------------------------------------------
  function mountToolbarHooks() {
    // 1. Nút Tìm & Thay toàn truyện trong thanh Find & Replace sẵn có
    const frBar = document.getElementById('editor-find-replace-bar');
    if (frBar && !document.getElementById('btn-novelist-global-fr')) {
      const allBtn = frBar.querySelector('#btn-do-replace-all');
      if (allBtn) {
        const gBtn = document.createElement('button');
        gBtn.type = 'button';
        gBtn.id = 'btn-novelist-global-fr';
        gBtn.className = 'px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] cursor-pointer';
        gBtn.textContent = '🌐 Toàn truyện + Bible';
        gBtn.title = 'Tìm & đổi tên nhân vật/địa danh xuyên toàn bộ các chương & Story Bible';
        gBtn.addEventListener('click', () => {
          const val = document.getElementById('input-find-text')?.value || '';
          openGlobalFindReplaceModal(val);
        });
        allBtn.insertAdjacentElement('afterend', gBtn);
      }
    }

    // 2. 3 nút gọn trong thanh công cụ biên tập thu gọn của Tab 1 (#tab1-collapsible-tools-body)
    const t1Body = document.getElementById('tab1-collapsible-tools-body');
    const t1Left = t1Body?.firstElementChild;
    if (t1Left && !document.getElementById('btn-novelist-voice-proof')) {
      const makeBtn = (id, label, title, cls, onClick) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = id;
        b.className = `px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${cls}`;
        b.textContent = label;
        b.title = title;
        b.addEventListener('click', onClick);
        return b;
      };
      t1Left.appendChild(makeBtn(
        'btn-novelist-voice-proof',
        '🔊 Nghe đọc soát sạn',
        'Đọc thành tiếng bản thảo từ vị trí con trỏ để bắt câu cụt, lặp từ và nhịp thoại (0-Token)',
        'border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20',
        toggleVoiceProofreader
      ));
      t1Left.appendChild(makeBtn(
        'btn-novelist-corkboard-open',
        '🗂️ Bảng Thẻ Cảnh',
        'Xem toàn bộ chương dưới dạng thẻ phân cảnh kiểu Scrivener & kéo-thả sắp xếp thứ tự',
        'border-teal-500/40 bg-teal-500/10 text-teal-300 hover:bg-teal-500/20',
        openSceneCorkboardModal
      ));
      t1Left.appendChild(makeBtn(
        'btn-novelist-diff-open',
        '⚖️ So sánh bản nháp',
        'So sánh khác biệt từng từ giữa bản đang viết và bản lưu trước đó',
        'border-indigo-500/40 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20',
        openSnapshotDiffModal
      ));
    }

    attachAtMentionPopup();
    mountTab4ContinuityMatrix();
  }

  function init() {
    mountToolbarHooks();
    setTimeout(mountToolbarHooks, 1200);
  }

  const api = Object.freeze({
    openGlobalFindReplaceModal,
    openSceneCorkboardModal,
    openSnapshotDiffModal,
    toggleVoiceProofreader,
    mountToolbarHooks,
    init,
  });

  NS.novelistToolkit = api;
  global.NoirVeteranNovelistToolkit = api;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
