/**
 * ============================================================================
 * 🎛️ GIỌNG ĐĂNG — CỬA SỔ XÁC NHẬN TRƯỚC KHI TẠO GIỌNG (PRE-SYNTHESIS GATE · v234)
 * (modules/giongdang/giongDangPreSynthesisModal.js)
 * ============================================================================
 * SPEC-BNS-MOD55-BG-v230 · Gate G2:
 *   - Tự kiểm tra 3 trạng thái cache kịch bản AI (`none` | `partial` | `complete`) trong
 *     `ai_script_drafts` theo khóa `${sourceModule}:${docId}:${lang}:${contentHash}`.
 *   - Tích hợp sẵn `GiongDangLanguagePicker` (6 ngôn ngữ + cảnh báo lệch ngôn ngữ >= 75%).
 *   - Hiển thị rõ giá trị tăng độ biểu cảm, phân vai nhân vật nữ `|nu`, nhấn từ `^...^` &
 *     âm thanh sinh học tự nhiên khi dùng Trợ lý Đạo diễn AI (miễn phí).
 *   - Cho phép 1 chạm chuyển sang `GiongDangAiScriptAssistant` hoặc bỏ qua AI đọc ngay
 *     với từ điển phiên âm 6 ngôn ngữ (`foreign_phonetic_lexicon_6lang.json`).
 * ============================================================================
 */
(function initGiongDangPreSynthesisModal(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const MODAL_ID = 'modal-gd-pre-synthesis-gate';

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

  function resolveCacheState(draft) {
    if (!draft || !Array.isArray(draft.parts) || draft.parts.length === 0) {
      return { state: 'none', doneCount: 0, totalParts: 0 };
    }
    const totalParts = draft.parts.length;
    const doneCount = draft.parts.filter((p) => p.status === 'done' || p.status === 'accepted_warning').length;
    if (doneCount >= totalParts && String(draft.compiledScript || '').trim()) {
      return { state: 'complete', doneCount, totalParts };
    }
    if (doneCount > 0) {
      return { state: 'partial', doneCount, totalParts };
    }
    return { state: 'none', doneCount: 0, totalParts };
  }

  /**
   * Mở Pop-up xác nhận AI trước khi tạo giọng (hoặc đi thẳng nếu văn bản quá ngắn < 8 đơn vị / ephemeral).
   * Trả về Promise<{ cancelled, hasAiScript, textToSpeak, compiledScript, lang, phoneticMode, draft }>.
   */
  async function open(opts = {}) {
    const rawText = String(opts.rawText || '').trim();
    const picker = NS.giongDangLangPicker;
    const aiTool = NS.giongDangAiScript;
    const sourceModule = String(opts.sourceModule || 'voice_studio');
    const docId = String(opts.docId || 'doc');
    const contextType = String(opts.contextType || 'novel');
    let curLang = picker?.normalizeLang6
      ? picker.normalizeLang6(opts.lang || picker.getModuleLang(sourceModule, 'vi'))
      : String(opts.lang || 'vi');
    let phoneticMode = String(opts.phoneticMode || (contextType === 'language_learning' ? 'B' : 'A')).toUpperCase() === 'B' ? 'B' : 'A';

    const unitCount = aiTool?.countWordsMultilingual ? aiTool.countWordsMultilingual(rawText, curLang) : rawText.split(/\s+/).filter(Boolean).length;

    // Văn bản quá ngắn (VD: 1 từ vựng flashcard Mod 51, đọc nhãn nút) -> đi thẳng không cản trở!
    if (!opts.forceModal && (opts.ephemeral || unitCount < 8 || typeof document === 'undefined')) {
      return {
        cancelled: false,
        hasAiScript: false,
        textToSpeak: rawText,
        compiledScript: '',
        lang: curLang,
        phoneticMode,
        draft: null,
      };
    }

    document.getElementById(MODAL_ID)?.remove();

    return new Promise((resolve) => {
      const modal = document.createElement('div');
      modal.id = MODAL_ID;
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('data-at-id', 'modal-gd-pre-synthesis-gate');
      modal.className = 'fixed inset-0 z-[2147483200] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto';
      modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;inset:0;width:100vw;height:100dvh;z-index:2147483200;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(5,6,11,0.84);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);overflow-y:auto;box-sizing:border-box;';

      let settled = false;
      const finish = (payload) => {
        if (settled) return;
        settled = true;
        modal.remove();
        resolve(payload);
      };

      const render = async () => {
        const draftKey = aiTool?.makeDraftKey ? aiTool.makeDraftKey(sourceModule, docId, curLang, rawText) : '';
        const existingDraft = draftKey && aiTool?.loadDraft ? await aiTool.loadDraft(draftKey) : null;
        const cacheInfo = resolveCacheState(existingDraft);
        const estParts = aiTool?.splitIntoSentenceSafeParts
          ? aiTool.splitIntoSentenceSafeParts(rawText, curLang).length
          : 1;
        const curUnits = aiTool?.countWordsMultilingual ? aiTool.countWordsMultilingual(rawText, curLang) : unitCount;
        const langPickerHtml = picker?.renderHtml
          ? picker.renderHtml({
              id: 'gd-presynth-lang-select',
              sourceModule,
              value: curLang,
              showLabel: true,
              atId: 'gd-presynth-lang-select',
              extraClass: 'w-full',
            })
          : '';

        let ctaBlockHtml = '';
        if (cacheInfo.state === 'complete') {
          ctaBlockHtml = `
            <div class="p-3 rounded-xl border border-emerald-400/55 bg-emerald-950/35 text-xs text-emerald-100 space-y-1">
              <div class="font-bold text-emerald-300">${esc(tr('Đã có sẵn Kịch bản Đạo diễn AI hoàn chỉnh trong máy!'))}</div>
              <div class="text-[11px] text-emerald-100/85">${esc(tr('Tất cả'))} ${cacheInfo.totalParts}/${cacheInfo.totalParts} ${esc(tr('phần đã được kiểm duyệt toàn vẹn. Bấm nút bên dưới để đọc ngay không cần chờ!'))}</div>
            </div>
            <div class="flex flex-col gap-2">
              <button type="button" id="btn-gd-ps-use-cached-ai" data-ai-prompt-cta="true" data-at-id="btn-gd-ps-use-cached-ai" class="w-full px-4 py-3 min-h-[48px] inline-flex items-center justify-center text-center rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-zinc-950 font-bold text-xs sm:text-sm cursor-pointer shadow-lg">${esc(tr('Dùng ngay Kịch bản AI đã lưu (0 giây chờ)'))}</button>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button type="button" id="btn-gd-ps-open-ai" data-at-id="btn-gd-ps-open-ai" class="px-3.5 py-2.5 min-h-[48px] inline-flex items-center justify-center text-center rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-cyan-500/45 text-cyan-200 font-bold text-xs cursor-pointer">${esc(tr('Xem / Chỉnh lại kịch bản AI'))}</button>
                <button type="button" id="btn-gd-ps-skip-ai" data-at-id="btn-gd-ps-skip-ai" class="px-3.5 py-2.5 min-h-[48px] inline-flex items-center justify-center text-center rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 font-bold text-xs cursor-pointer">${esc(tr('Đọc bản gốc (Bỏ qua AI)'))}</button>
              </div>
            </div>
          `;
        } else if (cacheInfo.state === 'partial') {
          const missingCount = Math.max(0, cacheInfo.totalParts - cacheInfo.doneCount);
          ctaBlockHtml = `
            <div class="p-3 rounded-xl border border-amber-400/55 bg-amber-950/30 text-xs text-amber-100 space-y-1">
              <div class="font-bold text-amber-300">${esc(tr('Đang có bản nháp kịch bản AI làm dở'))}: ${cacheInfo.doneCount}/${cacheInfo.totalParts} ${esc(tr('phần'))}</div>
              <div class="text-[11px] text-amber-100/85">${esc(tr('Bạn có thể tiếp tục làm nốt từ Phần'))} ${Math.min(cacheInfo.totalParts, cacheInfo.doneCount + 1)}/${cacheInfo.totalParts} ${esc(tr('hoặc đọc ngay (các phần chưa dán máy sẽ tự động xử lý tiếp).'))}</div>
            </div>
            <div class="flex flex-col gap-2">
              <button type="button" id="btn-gd-ps-open-ai" data-at-id="btn-gd-ps-open-ai" class="w-full px-4 py-3 min-h-[48px] inline-flex items-center justify-center text-center rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 hover:from-cyan-400 hover:to-violet-500 text-white font-bold text-xs sm:text-sm cursor-pointer shadow-lg">${esc(tr('Tiếp tục biên tập AI'))} (${esc(tr('Phần'))} ${Math.min(cacheInfo.totalParts, cacheInfo.doneCount + 1)}/${cacheInfo.totalParts})</button>
              <button type="button" id="btn-gd-ps-use-partial-ai" data-at-id="btn-gd-ps-use-partial-ai" class="w-full px-4 py-3 min-h-[48px] inline-flex items-center justify-center text-center rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs cursor-pointer shadow">${esc(tr('Đọc ngay với'))} ${cacheInfo.doneCount}/${cacheInfo.totalParts} ${esc(tr('phần đã biên tập'))} (${esc(tr('máy tự xử lý'))} ${missingCount} ${esc(tr('phần còn lại'))})</button>
              <button type="button" id="btn-gd-ps-skip-ai" data-at-id="btn-gd-ps-skip-ai" class="w-full px-4 py-3 min-h-[48px] inline-flex items-center justify-center text-center rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 font-bold text-xs cursor-pointer">${esc(tr('Bỏ qua AI — Tạo giọng ngay (Dùng từ điển 6 ngôn ngữ)'))}</button>
            </div>
          `;
        } else {
          ctaBlockHtml = `
            <div class="p-3 rounded-xl border border-violet-400/45 bg-gradient-to-br from-violet-950/45 via-zinc-900/90 to-cyan-950/35 text-xs text-zinc-200 space-y-1.5">
              <div class="font-bold text-cyan-200">${esc(tr('Tại sao nên nhờ AI gắn kịch bản đạo diễn trước khi đọc?'))}</div>
              <ul class="text-[11.5px] text-zinc-300 space-y-1 list-disc pl-4 leading-snug">
                <li><strong>${esc(tr('Đọc có hồn & luyến láy nội câu'))}:</strong> ${esc(tr('Tự chia 9 ngữ khí, đổi giọng nữ (|nu) và luyến láy lên/hạ/chậm/nhanh/ngân ngay giữa các vế câu dài.'))}</li>
                <li><strong>${esc(tr('Nhấn từ & lấy hơi tự nhiên'))}:</strong> ${esc(tr('Đặt đúng từ nhấn ^...^, ngắt nhịp vi mô [nghi_nhe] và hơi thở sinh học nhẹ không bao giờ bị hen suyễn.'))}</li>
                <li><strong>${esc(tr('Phiên âm chuẩn 6 ngôn ngữ'))}:</strong> ${esc(tr('Mặc định chia ~2.000 từ/phần (có thể tùy chỉnh số từ hoặc số phần bất kỳ, miễn phí 100%)'))} (${estParts} ${esc(tr('phần'))}).</li>
              </ul>
            </div>
            <div class="flex flex-col gap-2">
              <button type="button" id="btn-gd-ps-open-ai" data-at-id="btn-gd-ps-open-ai" class="w-full px-4 py-3 min-h-[48px] inline-flex items-center justify-center text-center rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 hover:from-cyan-400 hover:to-violet-500 text-white font-bold text-xs sm:text-sm cursor-pointer shadow-lg">${esc(tr('Dùng AI biên tập kịch bản cảm xúc (Nên dùng · Miễn phí)'))}</button>
              <button type="button" id="btn-gd-ps-skip-ai" data-at-id="btn-gd-ps-skip-ai" class="w-full px-4 py-3 min-h-[48px] inline-flex items-center justify-center text-center rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold text-xs cursor-pointer">${esc(tr('Bỏ qua AI — Tạo giọng ngay (Dùng từ điển phiên âm 6 ngôn ngữ)'))}</button>
            </div>
          `;
        }

        modal.innerHTML = `
          <div class="my-auto w-full max-w-xl max-h-[92dvh] rounded-2xl border-2 border-violet-400/60 bg-zinc-950 text-zinc-100 shadow-2xl flex flex-col overflow-hidden">
            <!-- Header căn giữa chuẩn v246 (.bns-modal-header-bar) -->
            <div class="bns-modal-header-bar px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-violet-950/90 via-zinc-900 to-cyan-950/80 shrink-0">
              <span class="text-[11px] font-bold text-zinc-300 truncate">${curUnits.toLocaleString()} ${esc(tr('đơn vị'))}</span>
              <h3 class="text-sm sm:text-base font-bold text-violet-200 leading-tight text-center">${esc(tr('Chuẩn Bị Đọc Bằng Giọng Đăng'))}</h3>
              <button type="button" id="btn-gd-ps-close" data-at-id="btn-gd-ps-close" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer shrink-0 justify-self-end">✕ ${esc(tr('Đóng'))}</button>
            </div>

            <!-- Body -->
            <div class="p-4 overflow-y-auto flex-1 min-h-0 space-y-3.5">
              <!-- Language Picker + Phonetic Mode -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div id="gd-ps-lang-slot">${langPickerHtml}</div>
                <div class="space-y-1">
                  <label class="block text-[11px] font-bold text-zinc-400">${esc(tr('Chế độ phiên âm từ ngoại'))}</label>
                  <div class="grid grid-cols-2 gap-1.5">
                    <button type="button" id="btn-gd-ps-pm-a" class="px-2 py-1.5 min-h-[36px] rounded-xl border text-[11px] font-bold cursor-pointer ${phoneticMode === 'A' ? 'border-emerald-400 bg-emerald-600/30 text-emerald-100' : 'border-zinc-700 bg-zinc-900 text-zinc-400'}">${esc(tr('Chế độ A (Tự nhiên)'))}</button>
                    <button type="button" id="btn-gd-ps-pm-b" class="px-2 py-1.5 min-h-[36px] rounded-xl border text-[11px] font-bold cursor-pointer ${phoneticMode === 'B' ? 'border-sky-400 bg-sky-600/30 text-sky-100' : 'border-zinc-700 bg-zinc-900 text-zinc-400'}">${esc(tr('Chế độ B (Giữ gốc)'))}</button>
                  </div>
                </div>
              </div>

              ${ctaBlockHtml}
            </div>
          </div>
        `;

        if (picker?.bindWithin) {
          picker.bindWithin(modal, {
            sourceModule,
            getTextFn: () => rawText,
            onChange: (nextLang) => {
              curLang = nextLang;
              render();
            },
          });
        }

        modal.querySelector('#btn-gd-ps-close')?.addEventListener('click', () => {
          finish({ cancelled: true, hasAiScript: false, textToSpeak: rawText, compiledScript: '', lang: curLang, phoneticMode, draft: existingDraft });
        });

        modal.querySelector('#btn-gd-ps-pm-a')?.addEventListener('click', () => {
          phoneticMode = 'A';
          render();
        });
        modal.querySelector('#btn-gd-ps-pm-b')?.addEventListener('click', () => {
          phoneticMode = 'B';
          render();
        });

        modal.querySelector('#btn-gd-ps-use-cached-ai')?.addEventListener('click', () => {
          finish({
            cancelled: false,
            hasAiScript: true,
            textToSpeak: existingDraft.compiledScript,
            compiledScript: existingDraft.compiledScript,
            lang: curLang,
            phoneticMode: existingDraft.phoneticMode || phoneticMode,
            draft: existingDraft,
          });
        });

        modal.querySelector('#btn-gd-ps-use-partial-ai')?.addEventListener('click', () => {
          const merged = aiTool?.compileDraftScript
            ? aiTool.compileDraftScript(existingDraft, { allowPartial: true })
            : { compiledScript: rawText, doneCount: 0, missingCount: 0 };
          finish({
            cancelled: false,
            hasAiScript: merged.doneCount > 0,
            isPartialAi: merged.missingCount > 0,
            textToSpeak: merged.compiledScript || rawText,
            compiledScript: merged.compiledScript || rawText,
            lang: curLang,
            phoneticMode: existingDraft.phoneticMode || phoneticMode,
            draft: existingDraft,
          });
        });

        modal.querySelector('#btn-gd-ps-skip-ai')?.addEventListener('click', () => {
          finish({
            cancelled: false,
            hasAiScript: false,
            textToSpeak: rawText,
            compiledScript: '',
            lang: curLang,
            phoneticMode,
            draft: existingDraft,
          });
        });

        modal.querySelector('#btn-gd-ps-open-ai')?.addEventListener('click', async () => {
          modal.classList.add('hidden');
          await aiTool?.openAssistantModal?.({
            sourceModule,
            docId,
            title: opts.title || tr('Văn bản cần đọc'),
            rawText,
            lang: curLang,
            contextType,
            phoneticMode,
            onComplete: (res) => {
              finish({
                cancelled: false,
                hasAiScript: true,
                textToSpeak: res.compiledScript,
                compiledScript: res.compiledScript,
                lang: res.lang || curLang,
                phoneticMode: res.phoneticMode || phoneticMode,
                draft: res.draft,
              });
            },
            onCancel: () => {
              modal.classList.remove('hidden');
              render();
            },
          });
        });
      };

      document.body.appendChild(modal);
      render();
    });
  }

  const api = {
    resolveCacheState,
    open,
  };

  NS.giongDangPreSynthModal = api;
  global.GiongDangPreSynthesisModal = api;
})(typeof window !== 'undefined' ? window : globalThis);
