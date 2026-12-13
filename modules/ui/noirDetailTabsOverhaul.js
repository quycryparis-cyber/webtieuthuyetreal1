/**
 * ============================================================================
 * NOIR STUDIO v186 — ĐẠI TU 4 TAB CHẾ ĐỘ CHI TIẾT & ĐỌC SOÁT LỖI 3 TÙY CHỌN
 * (modules/ui/noirDetailTabsOverhaul.js)
 * ============================================================================
 *  - Tab 1 Chi Tiết: Chỉ giữ dropdown chọn chương (+ Tạo chương mới ở đáy),
 *    1 hàng 4 nút gọn (Công cụ biên tập & Xuất sách, Chức năng bàn viết,
 *    Quy trình 4 bước dạng Pop-up, Đọc soát lỗi 3 tùy chọn Bật/Tắt/Đổi giọng).
 *  - Tab 2 Chi Tiết: Dạng 2 Ô Chọn (Danh sách chương vs Duyệt & Chốt bản thảo)
 *    mở bằng Cửa Sổ Nổi Universal Modal Portal.
 *  - Tab 3 Chi Tiết: Xóa thanh duyệt/đếm từ, gỡ cố định 3 thanh công cụ thành
 *    1 hàng 3 dropdown siêu gọn để Cửa Sổ Đầu Ra bung rộng ~85% màn hình.
 *  - Tab 4 Chi Tiết (Story Bible): Dạng 7 Ô Chọn (1 Mẹo chống quên + 6 Mục),
 *    bấm ô nào mở Cửa Sổ Nổi riêng mục đó.
 * ============================================================================
 */
(function initNoirDetailTabsOverhaul(globalScope) {
  'use strict';

  const NS = (globalScope.NoirStudio = globalScope.NoirStudio || {});

  const tr = (text) =>
    NS.i18n && typeof NS.i18n.translateText === 'function' ? NS.i18n.translateText(text) : text;

  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const STORY_BIBLE_7_CARDS = [
    {
      id: 'sb_tip_notebooklm',
      icon: '💡',
      title: 'Mẹo Chống Quên (NotebookLM)',
      desc: 'Tải TXT gộp chương, mở NotebookLM & copy lệnh.',
      accent: 'amber',
      targetElId: 'tab4-notebooklm-guide-card',
      expandIds: ['tab4-nblm-guide-collapsible-body'],
    },
    {
      id: 'sb_sec_1_template',
      icon: '📐',
      title: '1. Khung Cấu Trúc Sổ Cốt Truyện',
      desc: 'Định hình khuôn mẫu thế giới & quy tắc cốt lõi.',
      accent: 'amber',
      targetElId: 'tab4-story-bible-section-1',
      expandIds: ['tab4-card-template-body'],
    },
    {
      id: 'sb_sec_2_official',
      icon: '📖',
      title: '2. Sổ Cốt Truyện Chính Thức',
      desc: 'Nội dung AI tự động đọc để giữ mạch truyện nhất quán.',
      accent: 'emerald',
      targetElId: 'tab4-story-bible-section-2',
      expandIds: ['tab4-card-rendered-body'],
    },
    {
      id: 'sb_sec_3_chars',
      icon: '👤',
      title: '3. Hồ Sơ Nhân Vật Đa Chiều',
      desc: 'Tính cách, mục tiêu & mối quan hệ nhân vật.',
      accent: 'teal',
      badgeId: 'tab4-chars-count-badge',
      targetElId: 'tab4-story-bible-section-3',
      expandIds: ['tab4-card-chars-body'],
    },
    {
      id: 'sb_sec_4_knowledge',
      icon: '🧠',
      title: '4. Ma Trận "Ai Biết Gì"',
      desc: 'Khóa thông tin chống AI làm lộ bí mật sớm.',
      accent: 'sky',
      badgeId: 'tab4-knowledge-count-badge',
      targetElId: 'tab4-story-bible-section-4',
      expandIds: ['tab4-card-knowledge-body'],
    },
    {
      id: 'sb_sec_5_clues',
      icon: '🔫',
      title: '5. Sổ Cái Phục Bút & Manh Mối',
      desc: 'Gài cắm chi tiết báo trước & theo dõi thời điểm mở.',
      accent: 'indigo',
      badgeId: 'tab4-clues-count-badge',
      targetElId: 'tab4-story-bible-section-5',
      expandIds: ['tab4-card-clues-body'],
    },
    {
      id: 'sb_sec_6_cliche',
      icon: '🚫',
      title: '6. Từ Sáo Rỗng Cấm AI Dùng',
      desc: 'Danh sách cụm từ sáo rỗng cấm đưa vào bản thảo.',
      accent: 'rose',
      targetElId: 'tab4-story-bible-section-6',
      expandIds: ['tab4-card-cliche-body'],
    },
  ];

  const ACCENTS = {
    amber: 'border-amber-500/50 bg-gradient-to-br from-amber-950/60 via-zinc-900 to-orange-950/35 hover:border-amber-300 text-amber-200',
    emerald: 'border-emerald-500/50 bg-gradient-to-br from-emerald-950/60 via-zinc-900 to-teal-950/35 hover:border-emerald-300 text-emerald-200',
    teal: 'border-teal-500/50 bg-gradient-to-br from-teal-950/60 via-zinc-900 to-emerald-950/35 hover:border-teal-300 text-teal-200',
    sky: 'border-sky-500/50 bg-gradient-to-br from-sky-950/60 via-zinc-900 to-blue-950/35 hover:border-sky-300 text-sky-200',
    indigo: 'border-indigo-500/50 bg-gradient-to-br from-indigo-950/60 via-zinc-900 to-violet-950/35 hover:border-indigo-300 text-indigo-200',
    rose: 'border-rose-500/50 bg-gradient-to-br from-rose-950/60 via-zinc-900 to-pink-950/35 hover:border-rose-300 text-rose-200',
  };

  class NoirDetailTabsOverhaul {
    constructor() {
      this.initialized = false;
      this.activePopoverEl = null;
      this.activePopoverAnchor = null;
    }

    init() {
      if (this.initialized || typeof document === 'undefined') return;
      this.initialized = true;

      document.body.classList.add('noir-v186-detail-overhaul');

      this.mountTab1CompactBar();
      this.mountTab2TwoCardHub();
      this.mountTab3CompactBar();
      this.mountTab4SevenCardHub();
      this.bindGlobalPopoverDismiss();
      this.bindScreenObserver();
      this.syncActiveScreenLayout();
    }

    /* ===================================================================== */
    /* TIỆN ÍCH FLOATING DROPDOWN POPOVER CHUNG (GỌN, KHÔNG CHE MÀN HÌNH)    */
    /* ===================================================================== */
    closeActivePopover() {
      if (this.activePopoverEl) {
        this.activePopoverEl.remove();
        this.activePopoverEl = null;
      }
      if (this.activePopoverAnchor) {
        this.activePopoverAnchor.setAttribute('aria-expanded', 'false');
        this.activePopoverAnchor = null;
      }
    }

    openAnchoredMenu(anchorBtn, items = [], menuId = 'noir-v186-floating-menu') {
      if (!anchorBtn || typeof document === 'undefined') return;
      const sameAnchor = this.activePopoverAnchor === anchorBtn;
      this.closeActivePopover();
      if (sameAnchor) return;

      const menu = document.createElement('div');
      menu.id = menuId;
      menu.setAttribute('role', 'menu');
      menu.className =
        'fixed z-[115] w-64 max-w-[calc(100vw-20px)] max-h-[72dvh] overflow-y-auto p-1.5 rounded-2xl border-2 border-emerald-500/50 bg-zinc-950/95 backdrop-blur-xl shadow-2xl flex flex-col gap-1 text-xs';

      items.forEach((item) => {
        if (item.divider) {
          const hr = document.createElement('div');
          hr.className = 'my-1 border-t border-zinc-800';
          menu.appendChild(hr);
          return;
        }
        if (item.heading) {
          const hd = document.createElement('div');
          hd.className = 'px-2.5 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400';
          hd.textContent = tr(item.heading);
          menu.appendChild(hd);
          return;
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('role', 'menuitem');
        btn.className = `w-full text-left px-3 py-2 min-h-[36px] rounded-xl font-bold flex items-center justify-between gap-2 transition cursor-pointer ${
          item.active
            ? 'bg-emerald-600/25 border border-emerald-400/60 text-emerald-200'
            : item.danger
              ? 'text-rose-300 hover:bg-rose-500/20'
              : item.highlight
                ? 'bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-200 border border-emerald-500/40'
                : 'text-zinc-200 hover:bg-zinc-800/90'
        }`;
        btn.innerHTML = `<span class="flex items-center gap-2 min-w-0"><span class="shrink-0">${item.icon || '•'}</span><span class="truncate">${esc(tr(item.label))}</span></span>${
          item.badge ? `<span class="text-[10px] text-zinc-400 shrink-0">${esc(tr(item.badge))}</span>` : ''
        }`;
        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          this.closeActivePopover();
          try {
            item.onClick?.();
          } catch (err) {
            console.error('[NoirDetailTabsOverhaul] Menu item error:', err);
          }
        });
        menu.appendChild(btn);
      });

      document.body.appendChild(menu);

      // Định vị thông minh chống tràn cạnh phải/đáy trên Mobile & Desktop
      const rect = anchorBtn.getBoundingClientRect();
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 800;
      const menuW = Math.min(260, vw - 20);
      let left = rect.left;
      if (left + menuW > vw - 10) left = Math.max(10, vw - menuW - 10);
      let top = rect.bottom + 6;
      const estH = Math.min(menu.scrollHeight || 260, vh * 0.72);
      if (top + estH > vh - 12 && rect.top > estH + 12) {
        top = Math.max(10, rect.top - estH - 6);
      }
      menu.style.left = `${Math.round(left)}px`;
      menu.style.top = `${Math.round(top)}px`;

      anchorBtn.setAttribute('aria-expanded', 'true');
      this.activePopoverEl = menu;
      this.activePopoverAnchor = anchorBtn;
    }

    bindGlobalPopoverDismiss() {
      document.addEventListener('click', (ev) => {
        if (!this.activePopoverEl) return;
        if (this.activePopoverEl.contains(ev.target)) return;
        if (this.activePopoverAnchor && this.activePopoverAnchor.contains(ev.target)) return;
        this.closeActivePopover();
      });
      document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && this.activePopoverEl) {
          this.closeActivePopover();
        }
      });
      window.addEventListener('resize', () => this.closeActivePopover(), { passive: true });
    }

    /* ===================================================================== */
    /* ĐỌC SOÁT LỖI — TRÌNH ĐƠN THẢ XUỐNG (ĐỌC TỪ ĐẦU · ĐOẠN CHỌN · TẮT)     */
    /* ===================================================================== */
    toggleProofreadDropdown(anchorBtn) {
      const speaking = Boolean(NS.voiceProofreader?.isSpeaking?.());
      const ta = document.getElementById('textarea-chapter-content');
      const hasSel = Boolean(ta && Number(ta.selectionEnd || 0) > Number(ta.selectionStart || 0) + 2);
      const items = [
        {
          icon: '⏮️',
          label: 'Nghe từ đầu (Giọng Đăng)',
          badge: speaking ? 'Đang đọc' : '',
          highlight: !speaking,
          onClick: () => NS.voiceProofreader?.start?.({ onlySelection: false, voiceMode: 'giongdang', startIndex: 0 }),
        },
        {
          icon: '🤖',
          label: 'Nghe ngay bằng Giọng AI Hệ Thống',
          onClick: () => NS.voiceProofreader?.start?.({ onlySelection: false, voiceMode: 'system_ai', startIndex: 0 }),
        },
        {
          icon: '🎯',
          label: 'Chọn vị trí cụ thể (câu / đoạn)',
          onClick: () => NS.voiceProofreader?.openPositionPicker?.(),
        },
      ];
      if (hasSel) {
        items.push({
          icon: '✂️',
          label: 'Đọc đoạn đang bôi đen',
          onClick: () => NS.voiceProofreader?.start?.({ onlySelection: true }),
        });
      }
      items.push(
        {
          icon: '⏹️',
          label: 'Tắt đọc',
          danger: true,
          onClick: () => NS.voiceProofreader?.stop?.(false),
        },
        { divider: true },
        {
          icon: '🎙️',
          label: 'Đổi giọng (Giọng Đăng)',
          onClick: () => NS.voiceProofreader?.changeVoice?.(),
        }
      );
      this.openAnchoredMenu(anchorBtn, items, 'noir-v186-proofread-menu');
      // v234 (SPEC Gate G1): Gắn Bộ chọn 6 ngôn ngữ ngay đầu trình đơn Đọc soát lỗi (Tab 1 & Viết tập trung)
      const popMenu = document.getElementById('noir-v186-proofread-menu');
      if (popMenu && NS.giongDangLangPicker?.renderHtml && !popMenu.querySelector('#tab1-proofread-lang-picker')) {
        const langWrap = document.createElement('div');
        langWrap.className = 'px-2.5 py-2 border-b border-zinc-800 bg-zinc-900/70';
        langWrap.innerHTML = NS.giongDangLangPicker.renderHtml({
          id: 'tab1-proofread-lang-picker',
          sourceModule: 'tab1_editor',
          compact: true,
          showLabel: true,
          atId: 'tab1-proofread-lang-picker',
          extraClass: 'w-full',
        });
        popMenu.insertBefore(langWrap, popMenu.firstChild);
        NS.giongDangLangPicker.bindWithin(langWrap, {
          sourceModule: 'tab1_editor',
          getTextFn: () => String(document.getElementById('textarea-chapter-content')?.value || ''),
        });
      }
    }

    /* ===================================================================== */
    /* POP-UP XÁC NHẬN CHUYỂN VIẾT TẬP TRUNG (CÓ / KHÔNG)                    */
    /* ===================================================================== */
    openConfirmSwitchToFocusModal() {
      let modal = document.getElementById('modal-confirm-switch-focus');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-confirm-switch-focus';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('data-at-id', 'modal-confirm-switch-focus');
        modal.className =
          'hidden fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5';
        modal.innerHTML = `
          <div class="w-full max-w-sm rounded-2xl border-2 border-emerald-500/60 bg-zinc-900 text-zinc-100 shadow-2xl overflow-hidden">
            <div class="px-4 py-3 border-b border-zinc-800 bg-emerald-950/55 flex items-center justify-between gap-2 shrink-0">
              <h3 class="min-w-0 flex-1 break-words text-sm font-bold text-emerald-300">🎯 ${esc(tr('Chuyển Chế Độ Viết Tập Trung'))}</h3>
              <button type="button" id="btn-close-confirm-focus-x" data-at-expect="closes:#modal-confirm-switch-focus" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer shrink-0 shadow whitespace-nowrap">✕ ${esc(tr('Đóng'))}</button>
            </div>
            <div class="p-4 space-y-4">
              <p class="text-xs sm:text-sm text-zinc-200 leading-relaxed">${esc(tr('Bạn có muốn chuyển qua Chế Độ Viết Tập Trung chứ?'))}</p>
              <div class="flex items-center justify-end gap-2">
                <button type="button" id="btn-confirm-focus-no" class="px-4 py-2 min-h-[36px] rounded-xl border border-zinc-700 hover:bg-zinc-800 text-zinc-200 font-bold text-xs cursor-pointer">${esc(tr('Không'))}</button>
                <button type="button" id="btn-confirm-focus-yes" class="px-4 py-2 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow cursor-pointer">✅ ${esc(tr('Có'))}</button>
              </div>
            </div>
          </div>`;
        document.body.appendChild(modal);

        const close = () => modal.classList.add('hidden');
        modal.querySelector('#btn-close-confirm-focus-x')?.addEventListener('click', close);
        modal.querySelector('#btn-confirm-focus-no')?.addEventListener('click', close);
        modal.addEventListener('click', (ev) => {
          if (ev.target === modal) close();
        });
        modal.querySelector('#btn-confirm-focus-yes')?.addEventListener('click', () => {
          close();
          if (NS.cardHub?.enterWritingWorkspace) {
            NS.cardHub.enterWritingWorkspace('focus');
          } else {
            NS.focusWritingCtrl?.setFocusWritingMode?.(true);
          }
        });
      }
      modal.classList.remove('hidden');
    }

    /* ===================================================================== */
    /* POP-UP QUY TRÌNH 4 BƯỚC TRỰC QUAN ĐẦY ĐỦ                              */
    /* ===================================================================== */
    openFourStepWorkflowModal() {
      const jump = (code) => {
        NS.cardHub?.closePortalModal?.();
        const legacyBtn = document.querySelector(`#tab1-four-step-workflow-bar [data-workflow-jump="${code}"]`);
        if (legacyBtn) {
          legacyBtn.click();
          return;
        }
        if (code === 'TAB4_BIBLE') NS.navigator?.navigateToScreen?.('SCREEN_4_BIBLE');
        else NS.navigator?.navigateToScreen?.('SCREEN_3_AI');
      };

      NS.cardHub?.openPortalModal?.({
        title: 'Quy Trình Sáng Tác 4 Bước Chuẩn',
        icon: '🧭',
        maxWidth: 'max-w-3xl',
        customHtml: `
          <div class="space-y-3 text-xs sm:text-sm">
            <div class="p-4 rounded-2xl border border-amber-500/45 bg-amber-950/25 flex flex-wrap items-center justify-between gap-3">
              <div class="space-y-1 min-w-0 flex-1">
                <div class="font-bold text-amber-300">Bước 1 · Cập nhật Sổ Cốt Truyện</div>
                <p class="text-xs text-zinc-300">Cập nhật nhân vật, bối cảnh &amp; phục bút nếu bạn đã có sẵn nội dung từ trước.</p>
              </div>
              <button type="button" data-wf-go="TAB4_BIBLE" class="px-3.5 py-2 min-h-[36px] rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs cursor-pointer shrink-0">Mở Sổ Cốt Truyện →</button>
            </div>
            <div class="p-4 rounded-2xl border border-cyan-500/45 bg-cyan-950/25 flex flex-wrap items-center justify-between gap-3">
              <div class="space-y-1 min-w-0 flex-1">
                <div class="font-bold text-cyan-300">Bước 2 · Tham mưu cốt truyện (Chế độ 2)</div>
                <p class="text-xs text-zinc-300">Lên dàn ý, nút thắt và hướng phát triển diễn biến cùng Trợ lý AI.</p>
              </div>
              <button type="button" data-wf-go="MODE_2_BRAINSTORM" class="px-3.5 py-2 min-h-[36px] rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs cursor-pointer shrink-0">Mở Chế độ 2 →</button>
            </div>
            <div class="p-4 rounded-2xl border border-emerald-500/45 bg-emerald-950/25 flex flex-wrap items-center justify-between gap-3">
              <div class="space-y-1 min-w-0 flex-1">
                <div class="font-bold text-emerald-300">Bước 3 · Viết truyện bằng AI (Chế độ 1)</div>
                <p class="text-xs text-zinc-300">Tạo bản nháp dài giàu cảm xúc bám sát đúng Sổ Cốt Truyện của bạn.</p>
              </div>
              <button type="button" data-wf-go="MODE_1_DRAFT" class="px-3.5 py-2 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer shrink-0">Mở Chế độ 1 →</button>
            </div>
            <div class="p-4 rounded-2xl border border-violet-500/45 bg-violet-950/25 space-y-2.5">
              <div class="font-bold text-violet-300">Bước 4 · Kiểm toán, Review, Vẽ Timeline hoặc Tạo Bìa</div>
              <p class="text-xs text-zinc-300">Lặp lại Bước 1–3 cho chương mới, hoặc dùng các chế độ chuyên sâu bên dưới:</p>
              <div class="flex flex-wrap gap-2">
                <button type="button" data-wf-go="MODE_3_AUDIT" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-amber-600/80 hover:bg-amber-500 text-white font-bold text-xs cursor-pointer">🔍 Kiểm tra logic</button>
                <button type="button" data-wf-go="MODE_4_REVIEW" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-pink-600/80 hover:bg-pink-500 text-white font-bold text-xs cursor-pointer">📊 Review lại</button>
                <button type="button" data-wf-go="MODE_5_DIAGRAM" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-sky-600/80 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer">🎨 Vẽ trục timeline</button>
                <button type="button" data-wf-go="MODE_6_BOOK_COVER" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-violet-600/80 hover:bg-violet-500 text-white font-bold text-xs cursor-pointer">🖼️ Tạo bìa truyện</button>
              </div>
            </div>
          </div>`,
        onOpen: (bodyEl) => {
          bodyEl.querySelectorAll('[data-wf-go]').forEach((b) => {
            b.addEventListener('click', () => jump(b.getAttribute('data-wf-go')));
          });
        },
      });
    }

    /* ===================================================================== */
    /* TAB 1 CHI TIẾT: THANH 1 HÀNG SIÊU GỌN (4 NÚT)                         */
    /* ===================================================================== */
    mountTab1CompactBar() {
      const oldBar = document.getElementById('stage6-reader-typography-bar');
      if (!oldBar || document.getElementById('tab1-v186-compact-bar')) return;

      const bar = document.createElement('div');
      bar.id = 'tab1-v186-compact-bar';
      bar.className =
        'px-2.5 sm:px-4 py-1.5 border-b border-studioLightBorder dark:border-noirBorder bg-studioLightPanel/90 dark:bg-zinc-900/90 flex flex-wrap items-center gap-1.5 text-xs shrink-0';
      bar.innerHTML = `
        <button type="button" id="btn-tab1-v186-edit-menu" data-at-id="btn-tab1-v186-edit-menu" aria-haspopup="menu" aria-expanded="false" class="px-2.5 py-1.5 min-h-[34px] rounded-xl border border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer">
          <span>🛠️ Công cụ biên tập &amp; Xuất sách</span><span class="text-[9px]">▾</span>
        </button>
        <button type="button" id="btn-tab1-v186-desk-menu" data-at-id="btn-tab1-v186-desk-menu" aria-haspopup="menu" aria-expanded="false" class="px-2.5 py-1.5 min-h-[34px] rounded-xl border border-cyan-500/45 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer">
          <span>✍️ Chức năng bàn viết</span><span class="text-[9px]">▾</span>
        </button>
        <button type="button" id="btn-tab1-v186-workflow-popup" data-at-id="btn-tab1-v186-workflow-popup" class="px-2.5 py-1.5 min-h-[34px] rounded-xl border border-amber-500/45 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer">
          <span>🧭 Quy trình 4 bước</span>
        </button>
        <button type="button" id="btn-tab1-v186-read-aloud" data-at-id="btn-tab1-v186-read-aloud" aria-haspopup="menu" aria-expanded="false" class="px-2.5 py-1.5 min-h-[34px] rounded-xl border border-fuchsia-400/50 bg-fuchsia-500/15 hover:bg-fuchsia-500/30 text-fuchsia-200 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer">
          <span data-proofread-status-dot="true" class="hidden w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <span>🔊 Đọc soát lỗi</span><span class="text-[9px]">▾</span>
        </button>`;

      oldBar.parentNode.insertBefore(bar, oldBar.nextSibling);

      // 1. List Công cụ biên tập & Xuất sách (mỗi mục mở pop-up riêng / thao tác rõ ràng)
      bar.querySelector('#btn-tab1-v186-edit-menu')?.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.openAnchoredMenu(
          ev.currentTarget,
          [
            {
              icon: '💾',
              label: 'Lưu bản thảo (Ctrl+S)',
              highlight: true,
              onClick: () => document.getElementById('btn-s7-save-now')?.click(),
            },
            {
              icon: '↩️',
              label: 'Hoàn tác (Ctrl+Z)',
              onClick: () => document.getElementById('btn-s7-undo')?.click(),
            },
            {
              icon: '↪️',
              label: 'Làm lại (Ctrl+Y)',
              onClick: () => document.getElementById('btn-s7-redo')?.click(),
            },
            { divider: true },
            {
              icon: '🧹',
              label: 'Chuẩn hóa "- Thoại (Tên)"',
              onClick: () => {
                NS.cardHub?.openPortalModal?.({
                  title: 'Chuẩn Hóa Hội Thoại',
                  icon: '🧹',
                  maxWidth: 'max-w-lg',
                  customHtml: `
                    <div class="space-y-3 text-xs sm:text-sm">
                      <p class="text-zinc-300">Tự động chuẩn hóa toàn bộ câu thoại trong chương hiện tại về dạng chuẩn <code>- Câu thoại (Tên nhân vật)</code>.</p>
                      <button type="button" id="btn-popup-run-clean-dialogue" class="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold cursor-pointer">🧹 Thực hiện chuẩn hóa ngay</button>
                    </div>`,
                  onOpen: (b) => {
                    b.querySelector('#btn-popup-run-clean-dialogue')?.addEventListener('click', () => {
                      document.getElementById('btn-instant-clean-dialogue')?.click();
                      NS.cardHub?.closePortalModal?.();
                    });
                  },
                });
              },
            },
            {
              icon: '🔎',
              label: 'Tìm & Thay thế',
              onClick: () => {
                NS.cardHub?.openPortalModal?.({
                  title: 'Tìm & Thay Thế Trong Chương',
                  icon: '🔎',
                  targetElId: 'editor-find-replace-bar',
                  maxWidth: 'max-w-2xl',
                });
              },
            },
            {
              icon: '🩺',
              label: 'Phân tích nhịp văn & từ sáo rỗng',
              onClick: () => document.getElementById('btn-scan-cliches')?.click(),
            },
            {
              icon: '🎯',
              label: 'Cuộn máy chữ (Typewriter)',
              onClick: () => {
                NS.cardHub?.openPortalModal?.({
                  title: 'Chế Độ Cuộn Máy Chữ',
                  icon: '🎯',
                  maxWidth: 'max-w-md',
                  customHtml: `
                    <div class="space-y-3 text-xs sm:text-sm">
                      <p class="text-zinc-300">Giữ dòng văn bạn đang gõ luôn nằm êm ái ở trung tâm màn hình.</p>
                      <button type="button" id="btn-popup-toggle-typewriter" class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">🎯 Bật / Tắt Cuộn Máy Chữ</button>
                    </div>`,
                  onOpen: (b) => {
                    b.querySelector('#btn-popup-toggle-typewriter')?.addEventListener('click', () => {
                      document.getElementById('btn-toggle-typewriter-mode')?.click();
                      NS.cardHub?.closePortalModal?.();
                    });
                  },
                });
              },
            },
            {
              icon: '✨',
              label: 'Từ điển Ngũ quan & Lời tác giả',
              onClick: () => document.getElementById('btn-open-sensory-assistant')?.click(),
            },
            {
              icon: '🗂️',
              label: 'Bảng Thẻ Cảnh (Corkboard)',
              onClick: () => document.getElementById('btn-novelist-corkboard')?.click(),
            },
            {
              icon: '⚖️',
              label: 'So sánh bản nháp',
              onClick: () => document.getElementById('btn-novelist-diff-snap')?.click(),
            },
            {
              icon: '💬',
              label: 'Chèn thoại nhanh nhân vật',
              onClick: () => {
                NS.cardHub?.openPortalModal?.({
                  title: 'Chèn Nhanh Tên Nhân Vật / Thoại',
                  icon: '💬',
                  targetElId: 'quick-character-chips-bar',
                  maxWidth: 'max-w-2xl',
                  onOpen: (b) => {
                    const barEl = b.querySelector('#quick-character-chips-bar');
                    if (barEl) {
                      barEl.classList.remove('hidden', 'xl:flex');
                      barEl.classList.add('flex', 'flex-wrap', 'gap-2');
                    }
                  },
                });
              },
            },
            { divider: true },
            {
              icon: '📤',
              label: 'Xuất Sách PDF / Word / TXT',
              highlight: true,
              onClick: () => {
                if (typeof NS.exporter?.openModal === 'function') NS.exporter.openModal();
                else document.getElementById('btn-s6-open-custom-export')?.click();
              },
            },
          ],
          'noir-v186-tab1-edit-menu'
        );
      });

      // 2. List Chức năng bàn viết truyện (riêng Viết Tập Trung mở pop-up hỏi Có / Không!)
      bar.querySelector('#btn-tab1-v186-desk-menu')?.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const goalTxt = String(document.getElementById('daily-goal-progress-pill')?.textContent || '').trim();
        const inlineAiOn = Boolean(NS.inlineAiSelectionBar?.isEnabled?.());
        this.openAnchoredMenu(
          ev.currentTarget,
          [
            {
              icon: '🎯',
              label: 'Viết Tập Trung',
              highlight: true,
              onClick: () => this.openConfirmSwitchToFocusModal(),
            },
            {
              icon: '✨',
              label: 'AI nhanh khi bôi đen',
              badge: inlineAiOn ? 'Đang bật' : 'Đang tắt',
              active: inlineAiOn,
              onClick: () => NS.inlineAiSelectionBar?.toggle?.(),
            },
            { divider: true },
            {
              icon: '📚',
              label: 'Cây Chương Nhanh',
              onClick: () => {
                NS.cardHub?.openPortalModal?.({
                  title: 'Cây Chương Nhanh',
                  icon: '📚',
                  targetElId: 'tab1-quick-chapter-sidebar',
                  maxWidth: 'max-w-2xl',
                  onOpen: () => {
                    const el = document.getElementById('tab1-quick-chapter-sidebar');
                    if (el) el.style.width = '100%';
                  },
                  onClose: () => {
                    const el = document.getElementById('tab1-quick-chapter-sidebar');
                    if (el) el.style.width = '';
                  },
                });
              },
            },
            {
              icon: '🤖',
              label: 'AI Hỗ Trợ (Chọn Mô hình & Lệnh)',
              onClick: () => document.getElementById('btn-open-fullscreen-ai-command')?.click(),
            },
            {
              icon: '⚡',
              label: 'Chia đôi Story Bible & Câu lệnh',
              onClick: () => {
                NS.focusWritingCtrl?.syncSplitInputsFromSources?.();
                NS.cardHub?.openPortalModal?.({
                  title: 'Xem Song Song Story Bible & Câu Lệnh AI',
                  icon: '⚡',
                  targetElId: 'tab1-split-workbench-drawer',
                  maxWidth: 'max-w-4xl',
                  onOpen: () => {
                    const el = document.getElementById('tab1-split-workbench-drawer');
                    if (el) el.style.width = '100%';
                  },
                  onClose: () => {
                    const el = document.getElementById('tab1-split-workbench-drawer');
                    if (el) el.style.width = '';
                  },
                });
              },
            },
            {
              icon: '🪟',
              label: 'Chia đôi màn hình với Gemini',
              onClick: () => document.getElementById('btn-tab1-split-gemini')?.click(),
            },
            {
              icon: '🎯',
              label: 'Mục tiêu số từ hôm nay',
              badge: goalTxt.replace(/^🎯\s*/, '').slice(0, 16),
              onClick: () => document.getElementById('daily-goal-progress-pill')?.click(),
            },
          ],
          'noir-v186-tab1-desk-menu'
        );
      });

      // 3. Quy trình 4 bước (Pop-up trực quan)
      bar.querySelector('#btn-tab1-v186-workflow-popup')?.addEventListener('click', () => {
        this.closeActivePopover();
        this.openFourStepWorkflowModal();
      });

      // 4. Đọc soát lỗi (Dropdown 3 tùy chọn: Bật · Tắt · Đổi giọng)
      bar.querySelector('#btn-tab1-v186-read-aloud')?.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.toggleProofreadDropdown(ev.currentTarget);
      });
    }

    /* ===================================================================== */
    /* TAB 2 CHI TIẾT: DẠNG 2 Ô CHỌN (DANH SÁCH CHƯƠNG · DUYỆT & CHỐT)      */
    /* ===================================================================== */
    mountTab2TwoCardHub() {
      const mainEl = document.getElementById('app-main-workspace');
      if (!mainEl || document.getElementById('tab2-v186-hub-screen')) return;

      const sec = document.createElement('section');
      sec.id = 'tab2-v186-hub-screen';
      sec.setAttribute('data-at-id', 'tab2-v186-hub-screen');
      sec.className =
        'hidden flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-4 sm:p-6 lg:p-10 bg-studioLightBg/95 dark:bg-noirBg/95';
      sec.innerHTML = `
        <div class="max-w-3xl mx-auto min-h-full flex flex-col justify-start sm:justify-center gap-5 py-2 sm:py-4">
          <div class="space-y-1 text-center">
            <h2 class="text-base sm:text-xl font-bold text-emerald-400">📂 Chương &amp; Bản Thảo</h2>
            <p class="text-xs text-zinc-400">Chọn mục muốn mở — hiển thị cửa sổ riêng rộng rãi.</p>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button type="button" id="btn-tab2-v186-open-list" data-at-id="btn-tab2-v186-open-list" class="noir-hub-card-minimal text-left p-5 sm:p-6 rounded-2xl border-2 ${ACCENTS.sky} shadow-xl cursor-pointer flex flex-col gap-2.5">
              <span class="text-3xl leading-none">📚</span>
              <div class="text-base font-bold text-sky-200">1. Danh Sách Chương &amp; Nguồn</div>
              <p class="text-xs text-zinc-300">Tạo, đổi tên, lọc chương, nạp file &amp; tìm kiếm.</p>
            </button>
            <button type="button" id="btn-tab2-v186-open-approval" data-at-id="btn-tab2-v186-open-approval" class="noir-hub-card-minimal text-left p-5 sm:p-6 rounded-2xl border-2 ${ACCENTS.emerald} shadow-xl cursor-pointer flex flex-col gap-2.5">
              <span class="text-3xl leading-none">✅</span>
              <div class="text-base font-bold text-emerald-200">2. Duyệt, Chốt Bản Thảo &amp; Thống Kê</div>
              <p class="text-xs text-zinc-300">Duyệt chốt chương, sửa tiêu đề &amp; đếm từ đọc.</p>
            </button>
          </div>
        </div>`;
      mainEl.appendChild(sec);

      sec.querySelector('#btn-tab2-v186-open-list')?.addEventListener('click', () => {
        NS.cardHub?.openPortalModal?.({
          title: 'Danh Sách Chương & File Nguồn',
          icon: '📚',
          targetElId: 'left-sidebar-pane',
          expandIds: ['tab2-filter-import-collapsible-body'],
          maxWidth: 'max-w-4xl',
        });
      });

      sec.querySelector('#btn-tab2-v186-open-approval')?.addEventListener('click', () => {
        NS.cardHub?.openPortalModal?.({
          title: 'Duyệt, Chốt Bản Thảo & Thống Kê Chương',
          icon: '✅',
          targetElId: 's18-minimal-chapter-header-bar',
          maxWidth: 'max-w-4xl',
          onOpen: (bodyEl) => {
            const taVal = String(document.getElementById('textarea-chapter-content')?.value || '').trim();
            const preview = document.createElement('div');
            preview.className =
              'p-4 rounded-2xl border border-zinc-800 bg-zinc-900/80 space-y-2 text-xs';
            preview.innerHTML = `
              <div class="font-bold text-emerald-300">👁️ Xem nhanh nội dung chương đang chọn</div>
              <div class="max-h-72 overflow-y-auto whitespace-pre-wrap text-zinc-300 leading-relaxed select-text">${esc(
                taVal ? taVal.slice(0, 3500) + (taVal.length > 3500 ? '\n…' : '') : '(Chương hiện tại chưa có nội dung)'
              )}</div>`;
            bodyEl.appendChild(preview);
          },
        });
      });
    }

    /* ===================================================================== */
    /* TAB 3 CHI TIẾT: 1 THANH 3 DROPDOWN GỌN -> CỬA SỔ ĐẦU RA SIÊU RỘNG    */
    /* ===================================================================== */
    mountTab3CompactBar() {
      const outWrap = document.getElementById('tab3-standard-output-wrapper');
      if (!outWrap || document.getElementById('tab3-v186-compact-bar')) return;

      const bar = document.createElement('div');
      bar.id = 'tab3-v186-compact-bar';
      bar.className =
        'px-2.5 sm:px-4 py-1.5 border-b border-studioLightBorder dark:border-noirBorder bg-studioLightPanel/90 dark:bg-zinc-900/90 flex flex-wrap items-center justify-between gap-1.5 text-xs shrink-0';
      bar.innerHTML = `
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" id="btn-tab3-v186-ai-menu" data-at-id="btn-tab3-v186-ai-menu" aria-haspopup="menu" aria-expanded="false" class="px-2.5 py-1.5 min-h-[34px] rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white font-bold text-[11px] inline-flex items-center gap-1 shadow cursor-pointer">
            <span>🤖 Chạy AI &amp; Chế độ</span><span class="text-[9px]">▾</span>
          </button>
          <button type="button" id="btn-tab3-v186-format-menu" data-at-id="btn-tab3-v186-format-menu" aria-haspopup="menu" aria-expanded="false" class="px-2.5 py-1.5 min-h-[34px] rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer">
            <span>📝 Định dạng Word</span><span class="text-[9px]">▾</span>
          </button>
          <button type="button" id="btn-tab3-v186-output-menu" data-at-id="btn-tab3-v186-output-menu" aria-haspopup="menu" aria-expanded="false" class="px-2.5 py-1.5 min-h-[34px] rounded-xl border border-indigo-400/50 bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer">
            <span>📤 Đầu ra &amp; Xuất</span><span class="text-[9px]">▾</span>
          </button>
        </div>
        <div class="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 truncate max-w-full">
          <span id="tab3-v186-active-mode-label" class="truncate max-w-[200px] sm:max-w-[300px]">✍️ Chế độ 1</span>
          <span id="tab3-v186-active-word-count" class="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 font-monoCode text-[10px] shrink-0">0 từ</span>
        </div>`;

      outWrap.parentNode.insertBefore(bar, outWrap);

      const syncTab3Pill = () => {
        const sel = document.getElementById('s20-quad-tab-selector');
        const modeLbl = document.getElementById('tab3-v186-active-mode-label');
        const wcLbl = document.getElementById('tab3-v186-active-word-count');
        const origWc = document.getElementById('tab3-output-word-badge');
        if (sel && modeLbl) {
          const opt = sel.options[sel.selectedIndex];
          modeLbl.textContent = opt ? opt.textContent : 'Chế độ 1';
        }
        if (origWc && wcLbl) wcLbl.textContent = origWc.textContent || '0 từ';
      };

      const selEl = document.getElementById('s20-quad-tab-selector');
      selEl?.addEventListener('change', syncTab3Pill);
      const origWcEl = document.getElementById('tab3-output-word-badge');
      if (origWcEl && typeof MutationObserver !== 'undefined') {
        new MutationObserver(syncTab3Pill).observe(origWcEl, { childList: true, characterData: true, subtree: true });
      }
      setTimeout(syncTab3Pill, 300);

      // 1. Dropdown Chạy AI & Chế độ
      bar.querySelector('#btn-tab3-v186-ai-menu')?.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const sel = document.getElementById('s20-quad-tab-selector');
        const curVal = sel?.value || 'MODE_1_DRAFT';
        const modeItems = sel
          ? Array.from(sel.options).map((o) => ({
              icon: o.value === curVal ? '✓' : '•',
              label: o.textContent,
              active: o.value === curVal,
              onClick: () => {
                sel.value = o.value;
                sel.dispatchEvent(new Event('change', { bubbles: true }));
                syncTab3Pill();
              },
            }))
          : [];
        this.openAnchoredMenu(
          ev.currentTarget,
          [
            {
              icon: '🎛️',
              label: 'Chọn mô hình, thông số & nhập lệnh',
              highlight: true,
              onClick: () => document.getElementById('btn-open-fullscreen-ai-command')?.click(),
            },
            { divider: true },
            { heading: 'Chuyển cửa sổ 6 chế độ' },
            ...modeItems,
            { divider: true },
            { heading: 'Tiện ích AI nâng cao' },
            {
              icon: '🪟',
              label: 'Chia đôi màn hình với Gemini',
              onClick: () => document.getElementById('btn-tab3-split-gemini')?.click(),
            },
            {
              icon: '🎬',
              label: '+ Chèn Mốc Chuyển Cảnh / Đổi POV',
              onClick: () => document.getElementById('btn-insert-scene-transition')?.click(),
            },
            {
              icon: '💬',
              label: 'Chat Gemini Tự Do',
              onClick: () => document.getElementById('btn-open-free-gemini-chat')?.click(),
            },
            {
              icon: '📦',
              label: 'Kiểm tra Gói Ngữ Cảnh',
              onClick: () => document.getElementById('btn-preview-context-package')?.click(),
            },
            {
              icon: '📜',
              label: 'Cấu hình Prompt (5 Chế độ)',
              onClick: () => document.getElementById('btn-tab3-open-mode-prompts')?.click(),
            },
          ],
          'noir-v186-tab3-ai-menu'
        );
      });

      // 2. Dropdown Định dạng Word
      bar.querySelector('#btn-tab3-v186-format-menu')?.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.openAnchoredMenu(
          ev.currentTarget,
          [
            {
              icon: '📄',
              label: 'Chuyển Chế độ Word / Văn bản thuần',
              highlight: true,
              onClick: () => document.getElementById('btn-tab3-toggle-rich-output')?.click(),
            },
            { divider: true },
            {
              icon: '𝐁',
              label: 'In đậm (Bold)',
              onClick: () => document.querySelector('[data-tab3-rich-exec="bold"]')?.click(),
            },
            {
              icon: '𝐼',
              label: 'In nghiêng (Italic)',
              onClick: () => document.querySelector('[data-tab3-rich-exec="italic"]')?.click(),
            },
            {
              icon: 'U̲',
              label: 'Gạch chân (Underline)',
              onClick: () => document.querySelector('[data-tab3-rich-exec="underline"]')?.click(),
            },
            {
              icon: '⊞',
              label: 'Chèn Bảng chuẩn Word',
              onClick: () => document.getElementById('btn-tab3-rich-add-table')?.click(),
            },
            {
              icon: '🖼️',
              label: 'Chèn Hình Ảnh',
              onClick: () => document.getElementById('btn-tab3-rich-add-img')?.click(),
            },
            {
              icon: '☑️',
              label: 'Chọn toàn bộ đầu ra',
              onClick: () => {
                const rich = document.getElementById('tab3-rich-output-editor');
                if (rich && !rich.classList.contains('hidden')) {
                  rich.focus();
                  try { document.execCommand('selectAll'); } catch (_e) {}
                } else {
                  const ta = document.getElementById('s20-quad-output-textarea');
                  ta?.focus();
                  ta?.select?.();
                }
              },
            },
          ],
          'noir-v186-tab3-format-menu'
        );
      });

      // 3. Dropdown Đầu ra & Xuất
      bar.querySelector('#btn-tab3-v186-output-menu')?.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.openAnchoredMenu(
          ev.currentTarget,
          [
            {
              icon: '📥',
              label: 'Chèn nối tiếp vào Bản thảo',
              highlight: true,
              onClick: () => document.getElementById('btn-tab3-append-to-manuscript')?.click(),
            },
            {
              icon: '🔄',
              label: 'Thay thế Bản thảo',
              onClick: () => document.getElementById('btn-tab3-replace-manuscript')?.click(),
            },
            { divider: true },
            {
              icon: '📋',
              label: 'Sao chép đầu ra',
              onClick: () => document.getElementById('btn-tab3-copy-output')?.click(),
            },
            {
              icon: '📄',
              label: 'Tải PDF chuẩn Word',
              onClick: () => document.getElementById('btn-tab3-export-output-pdf')?.click(),
            },
            {
              icon: '🏛️',
              label: 'Lưu vào Sổ Cốt Truyện',
              onClick: () => document.getElementById('btn-tab3-save-to-bible')?.click(),
            },
            { divider: true },
            {
              icon: '🗑️',
              label: 'Xóa trắng đầu ra',
              danger: true,
              onClick: () => document.getElementById('btn-tab3-clear-output')?.click(),
            },
          ],
          'noir-v186-tab3-output-menu'
        );
      });
    }

    /* ===================================================================== */
    /* TAB 4 CHI TIẾT: STORY BIBLE DẠNG 7 Ô CHỌN MỞ CỬA SỔ NỔI               */
    /* ===================================================================== */
    mountTab4SevenCardHub() {
      const pane = document.getElementById('right-bible-pane');
      const oldMain = document.getElementById('s10-story-bible-main-view');
      if (!pane || !oldMain || document.getElementById('tab4-v186-hub-screen')) return;

      const hub = document.createElement('div');
      hub.id = 'tab4-v186-hub-screen';
      hub.setAttribute('data-at-id', 'tab4-v186-hub-screen');
      hub.className = 'max-w-5xl mx-auto space-y-5 text-xs';
      hub.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2.5 border-b border-studioLightBorder dark:border-zinc-800 pb-3.5">
          <div class="min-w-0">
            <h2 class="text-base sm:text-lg font-bold text-emerald-400">🏛️ Sổ Cốt Truyện &amp; Chống Quên (7 Mục)</h2>
            <p class="text-[11px] text-zinc-400 mt-0.5">Chạm từng ô để mở cửa sổ chỉnh sửa rộng rãi.</p>
          </div>
          <button type="button" id="btn-tab4-v186-save-all" class="px-3.5 py-2 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow cursor-pointer shrink-0">💾 Lưu Sổ Cốt Truyện</button>
        </div>
        <div id="tab4-v186-7cards-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5"></div>`;

      pane.insertBefore(hub, oldMain);

      hub.querySelector('#btn-tab4-v186-save-all')?.addEventListener('click', () => {
        document.getElementById('btn-bible-save-all')?.click();
      });

      this.renderTab4SevenCards();
    }

    renderTab4SevenCards() {
      const grid = document.getElementById('tab4-v186-7cards-grid');
      if (!grid) return;

      grid.innerHTML = STORY_BIBLE_7_CARDS.map((card) => {
        const accent = ACCENTS[card.accent] || ACCENTS.emerald;
        const badgeText = card.badgeId ? String(document.getElementById(card.badgeId)?.textContent || '').trim() : '';
        const badgeHtml = badgeText
          ? `<span data-sb-badge="${esc(card.id)}" class="px-2 py-0.5 rounded-full bg-black/35 border border-white/15 text-[10px] font-bold text-zinc-100 whitespace-nowrap shrink-0">${esc(badgeText)}</span>`
          : '';
        return `
          <button type="button" data-sb-card-id="${esc(card.id)}" data-at-id="sb-card-${esc(card.id)}" class="noir-hub-card-minimal text-left p-4 sm:p-5 rounded-2xl border-2 ${accent} shadow-lg cursor-pointer flex flex-col gap-2 min-w-0">
            <div class="flex items-start justify-between gap-2 min-w-0">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="text-2xl leading-none shrink-0">${card.icon}</span>
                <span class="text-sm font-bold leading-snug break-words">${esc(tr(card.title))}</span>
              </div>
              ${badgeHtml}
            </div>
            <p class="text-xs text-zinc-300/90 leading-snug">${esc(tr(card.desc))}</p>
          </button>`;
      }).join('');

      grid.querySelectorAll('[data-sb-card-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cid = btn.getAttribute('data-sb-card-id');
          const card = STORY_BIBLE_7_CARDS.find((c) => c.id === cid);
          if (!card) return;
          NS.storyBible?.renderAllLists?.();
          NS.cardHub?.openPortalModal?.({
            title: card.title,
            icon: card.icon,
            targetElId: card.targetElId,
            expandIds: card.expandIds,
            maxWidth: 'max-w-5xl',
            onClose: () => this.renderTab4SevenCards(),
          });
        });
      });

      if (NS.i18n?.currentLang && NS.i18n.currentLang !== 'vi') {
        NS.i18n.translateElement?.(grid);
      }
    }

    /* ===================================================================== */
    /* ĐỒNG BỘ MÀN HÌNH TAB 2 & TAB 4 KHI CHUYỂN SUB-TAB                     */
    /* ===================================================================== */
    syncActiveScreenLayout() {
      const activeScreen =
        document.body?.dataset?.s14Screen ||
        NS.navigator?.getCurrentScreen?.() ||
        NS.navigator?.currentScreenId ||
        document.body?.dataset?.activeScreen ||
        '';
      const inHomeOrSub =
        document.body.classList.contains('noir-hub-home-active') ||
        document.body.classList.contains('noir-subhub-active') ||
        document.body.classList.contains('noir-focus-writing-mode');

      const layoutSig = `${activeScreen}|${inHomeOrSub ? '1' : '0'}`;
      if (this._lastLayoutSig === layoutSig) return;
      this._lastLayoutSig = layoutSig;

      const showTab2Hub = activeScreen === 'SCREEN_2_FILES' && !inHomeOrSub;
      document.body.classList.toggle('noir-v186-tab2-hub', showTab2Hub);
      document.getElementById('tab2-v186-hub-screen')?.classList.toggle('hidden', !showTab2Hub);

      // v216: Đồng bộ nhãn hiện tại cho Trình đơn thả xuống (Dropdown) 4 Tab Chế Độ Chi Tiết
      const curLabelEl = document.getElementById('detail-4tabs-dropdown-current-label');
      const ddMenu = document.getElementById('detail-4tabs-dropdown-menu');
      if (curLabelEl && ddMenu) {
        const activeBtn = ddMenu.querySelector(`[data-s14-tab="${activeScreen}"]`);
        if (activeBtn) {
          curLabelEl.textContent = (activeBtn.textContent || '').trim();
        }
        ddMenu.querySelectorAll('[data-s14-tab]').forEach((b) => {
          const isCur = b.getAttribute('data-s14-tab') === activeScreen;
          b.classList.toggle('border-emerald-400/70', isCur);
          b.classList.toggle('bg-emerald-950/55', isCur);
          b.classList.toggle('text-emerald-200', isCur);
        });
      }

      if (activeScreen === 'SCREEN_4_BIBLE' && !inHomeOrSub) {
        this.renderTab4SevenCards();
      }
    }

    bindScreenObserver() {
      if (typeof MutationObserver !== 'undefined' && document.body) {
        new MutationObserver(() => this.syncActiveScreenLayout()).observe(document.body, {
          attributes: true,
          attributeFilter: ['data-s14-screen', 'data-active-screen', 'class'],
        });
      }
      const onScreenChange = () => this.syncActiveScreenLayout();
      const onBibleUpdate = () => this.renderTab4SevenCards();
      NS.bus?.on?.('screen:changed', onScreenChange);
      NS.eventBus?.on?.('screen:changed', onScreenChange);
      NS.bus?.on?.('storyBible:updated', onBibleUpdate);
      NS.eventBus?.on?.('storyBible:updated', onBibleUpdate);
      globalScope.addEventListener?.('noir:i18n:changed', () => {
        this.closeActivePopover();
        this._lastLayoutSig = '';
        this.renderTab4SevenCards();
      });

      // v216: Điều khiển Trình đơn thả xuống (Dropdown) 4 sub-tab trong Chế Độ Chi Tiết trên Mobile & Desktop
      const subNav = document.getElementById('tab1-detail-4tabs-subnav');
      if (subNav && !subNav.dataset.v187Delegated) {
        subNav.dataset.v187Delegated = '1';
        const triggerBtn = document.getElementById('btn-detail-4tabs-dropdown-trigger');
        const ddMenu = document.getElementById('detail-4tabs-dropdown-menu');
        const closeDropdown = () => {
          ddMenu?.classList.add('hidden');
          triggerBtn?.setAttribute('aria-expanded', 'false');
        };
        triggerBtn?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (!ddMenu) return;
          const willOpen = ddMenu.classList.contains('hidden');
          ddMenu.classList.toggle('hidden', !willOpen);
          triggerBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        });
        document.addEventListener('click', (ev) => {
          if (ddMenu && !ddMenu.classList.contains('hidden') && !subNav.contains(ev.target)) {
            closeDropdown();
          }
        });
        subNav.addEventListener('click', (ev) => {
          const tabBtn = ev.target?.closest?.('[data-detail-subtab="true"][data-s14-tab]');
          if (!tabBtn) return;
          const targetScreen = tabBtn.getAttribute('data-s14-tab');
          if (!targetScreen) return;
          closeDropdown();
          if (typeof NS.navigator?.navigateToScreen === 'function') {
            NS.navigator.navigateToScreen(targetScreen);
          }
          setTimeout(() => this.syncActiveScreenLayout(), 20);
        });
      }
    }

    getStoryBibleCards() {
      return STORY_BIBLE_7_CARDS;
    }
  }

  const detailOverhaul = new NoirDetailTabsOverhaul();
  NS.detailTabsOverhaul = detailOverhaul;
  globalScope.NoirDetailTabsOverhaul = detailOverhaul;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => detailOverhaul.init());
    } else {
      detailOverhaul.init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
