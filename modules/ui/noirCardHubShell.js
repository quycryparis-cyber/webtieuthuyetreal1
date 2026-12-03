/**
 * ============================================================================
 * NOIR STUDIO v186 — KIẾN TRÚC CARD HUB 4 Ô LỚN + CỬA SỔ NỔI PORTAL (W2)
 * (modules/ui/noirCardHubShell.js)
 * ============================================================================
 * Nhiệm vụ:
 *  1. Màn hình Chính 4 Ô Lớn ngay sau Cổng API Key:
 *     - 1. Viết Tiểu Thuyết (→ Chọn Tập Trung / Chi Tiết · Đóng 2 tầng)
 *     - 2. Giải Trí (6 ô tối giản mở Cửa Sổ Nổi)
 *     - 3. Học Tập & Thế Giới Xung Quanh (7 ô tối giản mở Cửa Sổ Nổi)
 *     - 4. Công Cụ Làm Việc & Quản Lý Ứng Dụng (2 nhóm · 13 ô mở Cửa Sổ Nổi)
 *  2. Cửa Sổ Nổi Đa Năng (Universal Modal Portal — DOM Reparenting):
 *     - Di chuyển tạm khối DOM gốc vào #noir-universal-modal-body để giữ sống
 *       100% event listener, video YouTube, state nhập liệu; tự động bung sạch
 *       các khối con & ẩn tiêu đề thu gọn thừa; khi Đóng trả về đúng neo gốc.
 *  3. Live Status Pills gọn nhẹ + đồng bộ AutoSave 3 lớp (unifiedSessionPersistence).
 * ============================================================================
 */
(function initNoirCardHubShell(globalScope) {
  'use strict';

  const NS = (globalScope.NoirStudio = globalScope.NoirStudio || {});
  const VIEW_STORAGE_KEY = 'noir_v186_card_hub_view_v1';

  const tr = (text) =>
    NS.i18n && typeof NS.i18n.translateText === 'function' ? NS.i18n.translateText(text) : text;

  const escHtml = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const safeText = (id, fallback = '') => {
    try {
      const t = String(document.getElementById(id)?.textContent || '').trim();
      return t || fallback;
    } catch (_e) {
      return fallback;
    }
  };

  /**
   * Danh mục 3 Cụm Ngoài phủ trọn 55 module — mỗi thẻ chỉ gồm:
   * Icon + Tên ngắn + 1 dòng mô tả 6–8 chữ (+ 1 pill trạng thái gọn nếu cần).
   */
  const SUBHUB_DEFINITIONS = {
    ENTERTAINMENT: {
      id: 'ENTERTAINMENT',
      icon: '🎵',
      title: '2. Giải Trí',
      subtitle: 'YouTube, nhạc thư giãn, nền động, điểm danh & mini-game.',
      groups: [
        {
          heading: '',
          cards: [
            {
              id: 'ent_youtube',
              icon: '📺',
              title: 'YouTube Không Quảng Cáo',
              desc: 'Xem video, cửa sổ nổi & phát nhạc nền.',
              accent: 'rose',
              getBadge: () => {
                const b = safeText('mod39-player-state-badge', '');
                return b && b !== 'Chưa nạp video' ? b.slice(0, 22) : '';
              },
              action: 'portal',
              targetElId: 'tab5-youtube-big-card',
              expandIds: ['s14-panel-youtube-box'],
              maxWidth: 'max-w-5xl',
            },
            {
              id: 'ent_music_soundscape',
              icon: '🎵',
              title: 'Nhạc MP3 & Âm Thư Giãn',
              desc: 'Lặp đoạn A-B và kho âm thanh 5 cụm.',
              accent: 'emerald',
              getBadge: () => '5 cụm âm',
              action: 'portal',
              targetElId: 's14-panel-music-box',
              maxWidth: 'max-w-4xl',
            },
            {
              id: 'ent_background_studio',
              icon: '🌌',
              title: 'Hình Nền & Không Gian Động',
              desc: '6 cụm nền web, tranh thủy mặc, kính mờ.',
              accent: 'cyan',
              getBadge: () => '6 cụm nền',
              action: 'portal',
              targetElId: 'tab5-background-studio-card',
              expandIds: ['s14-panel-background-box'],
              maxWidth: 'max-w-5xl',
            },
            {
              id: 'ent_attendance',
              icon: '📅',
              title: 'Điểm Danh & Huy Hiệu',
              desc: 'Giữ chuỗi ngày sáng tác và nhận huy hiệu.',
              accent: 'amber',
              action: 'portal',
              targetElId: 's14-panel-attendance-box',
              maxWidth: 'max-w-4xl',
              onOpen: () => {
                try {
                  NS.tab5Attendance?.render?.();
                  NS.localComputeAndAttendance?.mountAttendancePanel?.();
                } catch (_e) {}
              },
            },
            {
              id: 'ent_misc_fun',
              icon: '🎲',
              title: 'Góc Vui Nhộn & SaLưới',
              desc: '5 mục giải trí cùng mini-game SaLưới.',
              accent: 'fuchsia',
              action: 'portal',
              targetElId: 'tab6-misc-fun-section',
              expandIds: ['tab6-misc-fun-collapsible-body'],
              maxWidth: 'max-w-5xl',
              onOpen: () => {
                try {
                  NS.miscFunHub?.mount?.();
                  NS.miscFunHub?.render?.();
                } catch (_e) {}
              },
            },
            {
              id: 'ent_mascot_floating',
              icon: '🐱',
              title: 'Bé Bi Số 8 & Thanh Nổi',
              desc: 'Bật tắt trợ lý Bi và thanh nhạc nổi.',
              accent: 'indigo',
              action: 'portal',
              targetElId: 'tab6-floating-ai-manager-section',
              extraElIds: ['tab5-floating-bars-restore-panel'],
              expandIds: ['tab6-floating-ai-manager-collapsible-body'],
              maxWidth: 'max-w-4xl',
            },
          ],
        },
      ],
    },

    LEARNING_WORLD: {
      id: 'LEARNING_WORLD',
      icon: '🌍',
      title: '3. Học Tập & Thế Giới Xung Quanh',
      subtitle: 'Đầu tư, tin tức, ngoại ngữ, dịch thuật, Casio, thời tiết & Pomodoro.',
      groups: [
        {
          heading: '',
          cards: [
            {
              id: 'learn_invest',
              icon: '📈',
              title: 'Đầu Tư Hôm Nay',
              desc: 'Vàng, BĐS, chứng khoán & AI cố vấn.',
              accent: 'amber',
              action: 'callback',
              run: () => {
                if (typeof NS.marketAdvisor?.openFromAnywhere === 'function') {
                  NS.marketAdvisor.openFromAnywhere();
                } else if (typeof NS.marketAdvisor?.openModal === 'function') {
                  NS.marketAdvisor.openModal();
                } else if (typeof NS.worldClockStudio?.openModal === 'function') {
                  NS.worldClockStudio.openModal('market');
                }
              },
            },
            {
              id: 'learn_wisdom20',
              icon: '🧠',
              title: '20 Phút Thông Thái',
              desc: 'Tin tức chọn lọc, tri thức & Podcast.',
              accent: 'emerald',
              action: 'callback',
              run: () => {
                if (typeof NS.twentyMinWisdom?.openFromAnywhere === 'function') {
                  NS.twentyMinWisdom.openFromAnywhere();
                } else if (typeof NS.twentyMinWisdom?.openModal === 'function') {
                  NS.twentyMinWisdom.openModal();
                } else if (typeof NS.worldClockStudio?.openModal === 'function') {
                  NS.worldClockStudio.openModal('wisdom');
                }
              },
            },
            {
              id: 'learn_language',
              icon: '🎓',
              title: 'Học Ngoại Ngữ',
              desc: 'Flashcard thông minh & lộ trình 6 ngôn ngữ.',
              accent: 'sky',
              getBadge: () => '6 ngôn ngữ',
              action: 'callback',
              run: () => {
                if (typeof NS.langLearningStudio?.open === 'function') {
                  NS.langLearningStudio.open();
                } else if (typeof NS.mod51?.open === 'function') {
                  NS.mod51.open();
                }
              },
            },
            {
              id: 'learn_translator',
              icon: '🌐',
              title: 'Dịch Ngôn Ngữ Thông Minh',
              desc: 'Dịch nhanh 0-Token, AI ngữ cảnh & văn học.',
              accent: 'indigo',
              getBadge: () => '3 chế độ',
              action: 'callback',
              run: () => {
                if (typeof NS.smartTranslator?.open === 'function') {
                  NS.smartTranslator.open('instant');
                } else if (typeof NS.mod53?.open === 'function') {
                  NS.mod53.open('instant');
                }
              },
            },
            {
              id: 'learn_casio_desmos',
              icon: '🧮',
              title: 'Casio FX-570 & Đồ Thị',
              desc: 'Máy tính khoa học và vẽ đồ thị Desmos.',
              accent: 'violet',
              action: 'callback',
              run: () => {
                if (typeof NS.fx570GraphCalc?.openCalculatorModal === 'function') {
                  NS.fx570GraphCalc.openCalculatorModal();
                }
              },
            },
            {
              id: 'learn_weather_clock',
              icon: '🌤️',
              title: 'Thời Tiết, Múi Giờ & Báo Thức',
              desc: 'Thời tiết thực tế, giờ quốc tế & chuông MP3.',
              accent: 'cyan',
              action: 'callback',
              run: () => {
                if (typeof NS.worldClockStudio?.openModal === 'function') {
                  NS.worldClockStudio.openModal('weather');
                } else {
                  document.getElementById('mod42-header-live-clock')?.click();
                }
              },
            },
            {
              id: 'learn_pomodoro',
              icon: '⏱️',
              title: 'Đồng Hồ Pomodoro',
              desc: 'Đếm ngược tập trung đồng bộ 2 chiều.',
              accent: 'rose',
              getBadge: () => safeText('tab5-pomo-time-display', '25:00'),
              action: 'portal',
              targetElId: 's14-panel-pomodoro-box',
              maxWidth: 'max-w-3xl',
            },
          ],
        },
      ],
    },

    WORK_SYSTEM: {
      id: 'WORK_SYSTEM',
      icon: '🧰',
      title: '4. Công Cụ Làm Việc & Quản Lý Ứng Dụng',
      subtitle: 'Bộ siêu công cụ văn phòng, giọng đọc và quản trị hệ thống.',
      groups: [
        {
          heading: '⚡ Cụm 4A — Bộ Siêu Công Cụ Văn Phòng & Giọng Đọc',
          cards: [
            {
              id: 'work_danglovepdf',
              icon: '📄',
              title: 'ĐăngLovePDF',
              desc: 'Gộp, tách, nén, OCR & đổi mọi định dạng.',
              accent: 'rose',
              getBadge: () => '49 công cụ',
              action: 'callback',
              run: () => {
                if (typeof NS.dangLovePdf?.openStudio === 'function') {
                  NS.dangLovePdf.openStudio();
                } else if (typeof NS.dangLovePdf?.openDangLovePdfStudio === 'function') {
                  NS.dangLovePdf.openDangLovePdfStudio();
                } else {
                  document.getElementById('btn-tab6-top-export-pdf')?.click();
                }
              },
            },
            {
              id: 'work_dangscammer',
              icon: '📸',
              title: 'ĐăngScammer',
              desc: 'Quét 4 góc thủ công, xóa ngón tay, OCR.',
              accent: 'emerald',
              getBadge: () => 'Scan & OCR',
              action: 'callback',
              run: () => {
                if (typeof NS.dangScammer?.openStudio === 'function') {
                  NS.dangScammer.openStudio();
                }
              },
            },
            {
              id: 'work_dangluoicheptay',
              icon: '✍️',
              title: 'ĐăngLườiChépTay',
              desc: 'Biến văn bản thành PDF chữ viết tay thật.',
              accent: 'indigo',
              getBadge: () => 'Chữ viết tay',
              action: 'callback',
              run: () => {
                if (typeof NS.dangLuoiChepTay?.openStudio === 'function') {
                  NS.dangLuoiChepTay.openStudio();
                } else if (typeof NS.mod54?.openStudio === 'function') {
                  NS.mod54.openStudio();
                }
              },
            },
            {
              id: 'work_giongdang',
              icon: '🎙️',
              title: 'Giọng Đăng',
              desc: 'Nhân bản giọng thật, đọc tệp & Podcast.',
              accent: 'violet',
              getBadge: () => '6 ngôn ngữ',
              action: 'callback',
              run: () => {
                if (typeof NS.giongDang?.openStudio === 'function') {
                  NS.giongDang.openStudio();
                } else if (typeof NS.mod55?.openStudio === 'function') {
                  NS.mod55.openStudio();
                }
              },
            },
            {
              id: 'work_export_book',
              icon: '📕',
              title: 'Xuất Truyện PDF / Word',
              desc: 'Duyệt chương tại chỗ và xuất sách đẹp.',
              accent: 'amber',
              action: 'callback',
              run: () => {
                if (typeof NS.exporter?.openModal === 'function') {
                  NS.exporter.openModal();
                } else if (typeof NS.customExporter?.openModal === 'function') {
                  NS.customExporter.openModal();
                } else {
                  document.getElementById('btn-s6-open-custom-export')?.click();
                }
              },
            },
            {
              id: 'work_local_compute',
              icon: '⚡',
              title: 'Xưởng Tài Liệu Cục Bộ',
              desc: 'Xử lý tệp trực tiếp trên máy không upload.',
              accent: 'cyan',
              action: 'portal',
              targetElId: 'tab6-local-compute-toolkit-root',
              maxWidth: 'max-w-5xl',
              onOpen: () => {
                try {
                  NS.localComputeAndAttendance?.mountTab6Toolkit?.();
                } catch (_e) {}
              },
            },
          ],
        },
        {
          heading: '⚙️ Cụm 4B — Quản Lý Hệ Thống, Dữ Liệu & Hỗ Trợ',
          cards: [
            {
              id: 'sys_api_folder',
              icon: '🔌',
              title: 'API Key & Thư Mục Ổ Cứng',
              desc: 'Kiểm tra kết nối Key, thư mục & Khách.',
              accent: 'cyan',
              getBadge: () => {
                const k = safeText('tab6-live-key-pill', '');
                return k ? k.slice(0, 20) : '';
              },
              action: 'portal',
              targetElId: 'tab6-acc-1-api-folder',
              expandIds: ['tab6-acc-1-body'],
              maxWidth: 'max-w-4xl',
            },
            {
              id: 'sys_sync_devices',
              icon: '🔄',
              title: 'Đồng Bộ & Sao Lưu Máy Khác',
              desc: 'Chuyển dữ liệu qua file hoặc Google Drive.',
              accent: 'teal',
              action: 'callback',
              run: () => {
                if (typeof NS.workspaceSync?.openWorkspaceSyncModal === 'function') {
                  NS.workspaceSync.openWorkspaceSyncModal();
                } else {
                  document.getElementById('btn-tab6-top-sync-devices')?.click();
                }
              },
            },
            {
              id: 'sys_version_vault',
              icon: '🕰️',
              title: 'Kho Phiên Bản (Time-Machine)',
              desc: 'Xem lại lịch sử và khôi phục bản thảo.',
              accent: 'indigo',
              action: 'portal',
              targetElId: 'tab6-version-history-vault',
              expandIds: ['tab6-version-vault-collapsible-body'],
              maxWidth: 'max-w-5xl',
              onOpen: () => {
                try {
                  NS.versionTimeMachine?.renderSnapshotList?.();
                  NS.timeMachine?.renderSnapshotList?.();
                } catch (_e) {}
              },
            },
            {
              id: 'sys_font_mobile',
              icon: '🔤',
              title: 'Cỡ Chữ, Font & Bố Cục Mobile',
              desc: 'Chỉnh phông chữ, cỡ chữ & chế độ vuốt.',
              accent: 'sky',
              action: 'portal',
              targetElId: 's14-panel-typography-box',
              extraElIds: ['tab6-system-font-scale-bar'],
              maxWidth: 'max-w-4xl',
              onOpen: (bodyEl) => {
                // Gắn công tắc chuyển Mobile vuốt trượt / Giữ bố cục PC ngay trong cửa sổ nổi
                if (!bodyEl || !NS.mobileFluidUx) return;
                const existing = bodyEl.querySelector('#noir-hub-mobile-layout-card');
                if (existing) return;
                const card = document.createElement('div');
                card.id = 'noir-hub-mobile-layout-card';
                card.className =
                  'p-3.5 rounded-2xl border border-emerald-500/40 bg-zinc-900/90 flex flex-wrap items-center justify-between gap-2 text-xs';
                const isFluid = NS.mobileFluidUx.mode !== 'pc';
                card.innerHTML = `
                  <div class="min-w-0 flex-1">
                    <div class="font-bold text-emerald-300">📱 Chế độ bố cục trên Điện thoại</div>
                    <div class="text-[11px] text-zinc-400">Chuyển nhanh giữa Mobile vuốt trượt mượt hoặc giữ bố cục giống PC.</div>
                  </div>
                  <button type="button" id="btn-hub-toggle-mobile-fluid" class="px-3.5 py-2 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer shrink-0">
                    ${isFluid ? '📱 Mobile vuốt trượt (Đang bật)' : '🖥️ Bố cục giống PC (Đang bật)'}
                  </button>`;
                bodyEl.appendChild(card);
                card.querySelector('#btn-hub-toggle-mobile-fluid')?.addEventListener('click', (ev) => {
                  const next = NS.mobileFluidUx.toggleMode();
                  ev.currentTarget.textContent =
                    next === 'fluid' ? '📱 Mobile vuốt trượt (Đang bật)' : '🖥️ Bố cục giống PC (Đang bật)';
                });
              },
            },
            {
              id: 'sys_oss_ram',
              icon: '📦',
              title: 'Kho 67 Gói OSS & Tối Ưu RAM',
              desc: 'Tải bù thư viện offline và dọn bộ nhớ.',
              accent: 'emerald',
              getBadge: () => {
                try {
                  const h = NS.ossHub || globalScope.NoirOssHub;
                  if (h && typeof h.getAllLibraries === 'function') {
                    const all = h.getAllLibraries();
                    const total = all.length;
                    const installed = all.filter((l) => h.isInstalled?.(l.id)).length;
                    return installed < total ? `Thiếu ${total - installed}` : `${installed}/${total} gói`;
                  }
                } catch (_e) {}
                return '67 gói OSS';
              },
              action: 'callback',
              run: () => {
                const h = NS.ossHub || globalScope.NoirOssHub;
                if (typeof h?.openModal === 'function') {
                  h.openModal();
                } else if (typeof NS.perfManager?.openPerfManagerPanel === 'function') {
                  NS.perfManager.openPerfManagerPanel();
                }
              },
            },
            {
              id: 'sys_guides_55mod',
              icon: '📚',
              title: 'Hướng Dẫn A–Z & 55 Module',
              desc: 'Video hướng dẫn, mẹo AI & tra cứu nhanh.',
              accent: 'amber',
              action: 'portal',
              targetElId: 'tab6-acc-4-tutorial-encyclopedia',
              expandIds: ['tab6-acc-4-body'],
              maxWidth: 'max-w-5xl',
            },
            {
              id: 'sys_diag_credits',
              icon: '🩺',
              title: 'Bác Sĩ App, Báo Lỗi & Tác Giả',
              desc: 'Autotester, quản lý RAM, báo lỗi & ủng hộ.',
              accent: 'rose',
              action: 'portal',
              targetElId: 'tab6-top-corners-row',
              extraElIds: ['tab6-acc-perf-ram-manager'],
              expandIds: ['tab6-perf-ram-body'],
              maxWidth: 'max-w-5xl',
            },
          ],
        },
      ],
    },
  };

  const ACCENT_STYLES = {
    emerald:
      'border-emerald-500/50 bg-gradient-to-br from-emerald-950/60 via-zinc-900 to-teal-950/35 hover:border-emerald-300 text-emerald-200',
    rose: 'border-rose-500/50 bg-gradient-to-br from-rose-950/60 via-zinc-900 to-pink-950/35 hover:border-rose-300 text-rose-200',
    cyan: 'border-cyan-500/50 bg-gradient-to-br from-cyan-950/60 via-zinc-900 to-sky-950/35 hover:border-cyan-300 text-cyan-200',
    amber:
      'border-amber-500/50 bg-gradient-to-br from-amber-950/60 via-zinc-900 to-orange-950/35 hover:border-amber-300 text-amber-200',
    indigo:
      'border-indigo-500/50 bg-gradient-to-br from-indigo-950/60 via-zinc-900 to-violet-950/35 hover:border-indigo-300 text-indigo-200',
    sky: 'border-sky-500/50 bg-gradient-to-br from-sky-950/60 via-zinc-900 to-blue-950/35 hover:border-sky-300 text-sky-200',
    violet:
      'border-violet-500/50 bg-gradient-to-br from-violet-950/60 via-zinc-900 to-purple-950/35 hover:border-violet-300 text-violet-200',
    fuchsia:
      'border-fuchsia-500/50 bg-gradient-to-br from-fuchsia-950/60 via-zinc-900 to-pink-950/35 hover:border-fuchsia-300 text-fuchsia-200',
    teal: 'border-teal-500/50 bg-gradient-to-br from-teal-950/60 via-zinc-900 to-emerald-950/35 hover:border-teal-300 text-teal-200',
  };

  class NoirCardHubController {
    constructor() {
      this.viewMode = 'HOME'; // 'HOME' | 'SUBHUB' | 'WRITING_FOCUS' | 'WRITING_DETAIL'
      this.activeHubId = null;
      this.activePortalRecords = [];
      this.activePortalOnClose = null;
      this.headerToolsOpen = false;
      this.initialized = false;
    }

    init() {
      if (this.initialized || typeof document === 'undefined') return;
      this.initialized = true;
      this.bindHeaderToolsVerticalDropdown();
      this.bindHomeAndHubButtons();
      this.bindUniversalModalEvents();
      this.bindBootActivation();
    }

    /* ===================================================================== */
    /* 1. DROPDOWN CÔNG CỤ DỌC TRÊN HEADER                                   */
    /* ===================================================================== */
    setHeaderToolsOpen(open) {
      const btn = document.getElementById('btn-toggle-header-tools');
      const menu = document.getElementById('header-tools-collapsible-group');
      const arrow = document.getElementById('header-tools-dropdown-arrow');
      if (!btn || !menu) return;
      this.headerToolsOpen = Boolean(open);
      menu.classList.toggle('hidden', !this.headerToolsOpen);
      btn.setAttribute('aria-expanded', this.headerToolsOpen ? 'true' : 'false');
      if (arrow) arrow.textContent = this.headerToolsOpen ? '▴' : '▾';
    }

    bindHeaderToolsVerticalDropdown() {
      const btn = document.getElementById('btn-toggle-header-tools');
      const menu = document.getElementById('header-tools-collapsible-group');
      if (!btn || !menu) return;

      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.setHeaderToolsOpen(!this.headerToolsOpen);
      });

      menu.addEventListener('click', (ev) => {
        if (ev.target && ev.target.closest('button')) {
          setTimeout(() => this.setHeaderToolsOpen(false), 40);
        }
      });

      document.addEventListener('click', (ev) => {
        if (!this.headerToolsOpen) return;
        const container = document.getElementById('header-right-tools-desktop-container');
        if (container && !container.contains(ev.target)) {
          this.setHeaderToolsOpen(false);
        }
      });

      document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && this.headerToolsOpen) {
          this.setHeaderToolsOpen(false);
        }
      });
    }

    /* ===================================================================== */
    /* 2. CỬA SỔ NỔI ĐA NĂNG (UNIVERSAL MODAL PORTAL — KHÔNG XÔ LƯỚI)        */
    /* ===================================================================== */
    openPortalModal(options = {}) {
      const modal = document.getElementById('noir-universal-feature-modal');
      const shell = document.getElementById('noir-universal-modal-shell');
      const titleEl = document.getElementById('noir-universal-modal-title');
      const iconEl = document.getElementById('noir-universal-modal-icon');
      const bodyEl = document.getElementById('noir-universal-modal-body');
      if (!modal || !bodyEl) return false;

      if (this.activePortalRecords.length > 0) {
        this.closePortalModal(true);
      }

      if (titleEl) titleEl.textContent = tr(options.title || 'Chức năng');
      if (iconEl) iconEl.textContent = options.icon || '✨';
      if (shell) {
        shell.classList.remove('max-w-xl', 'max-w-2xl', 'max-w-3xl', 'max-w-4xl', 'max-w-5xl', 'max-w-6xl');
        shell.classList.add(options.maxWidth || options.maxWidthClass || 'max-w-5xl');
      }

      bodyEl.innerHTML = '';
      this.activePortalRecords = [];
      this.activePortalOnClose = typeof options.onClose === 'function' ? options.onClose : null;

      if (options.customHtml) {
        bodyEl.innerHTML = options.customHtml;
      }

      const ids = [];
      if (options.targetElId) ids.push(options.targetElId);
      if (Array.isArray(options.extraElIds)) {
        options.extraElIds.forEach((id) => {
          if (id && !ids.includes(id)) ids.push(id);
        });
      }

      const expandIds = Array.isArray(options.expandIds) ? options.expandIds : [];

      for (const id of ids) {
        const el = document.getElementById(id);
        if (!el || !el.parentNode) continue;
        const anchor = document.createComment(`noir-portal-anchor:${id}`);
        el.parentNode.insertBefore(anchor, el);

        const wasHidden = el.classList.contains('hidden');
        const expandedChildren = [];

        el.classList.remove('hidden');
        bodyEl.appendChild(el);

        for (const eid of expandIds) {
          const sub = el.querySelector(`#${eid}`) || document.getElementById(eid);
          if (sub && sub.classList.contains('hidden')) {
            sub.classList.remove('hidden');
            expandedChildren.push(sub);
          }
        }
        el.querySelectorAll('.noir-collapse-toggle[data-noir-collapse-target]').forEach((btn) => {
          const tId = btn.getAttribute('data-noir-collapse-target');
          const target = tId ? el.querySelector(`#${tId}`) : null;
          if (target && target.classList.contains('hidden')) {
            target.classList.remove('hidden');
            expandedChildren.push(target);
          }
        });

        this.activePortalRecords.push({ el, anchor, wasHidden, expandedChildren });
      }

      modal.classList.remove('hidden');
      bodyEl.scrollTop = 0;

      if (typeof options.onOpen === 'function') {
        try {
          options.onOpen(bodyEl, modal);
        } catch (_eOpen) {}
      }

      if (NS.i18n?.currentLang && NS.i18n.currentLang !== 'vi') {
        try {
          NS.i18n.translateElement?.(modal);
        } catch (_eI18n) {}
      }

      return true;
    }

    closePortalModal(silent = false) {
      const modal = document.getElementById('noir-universal-feature-modal');
      const bodyEl = document.getElementById('noir-universal-modal-body');

      for (let i = this.activePortalRecords.length - 1; i >= 0; i -= 1) {
        const rec = this.activePortalRecords[i];
        try {
          if (rec.expandedChildren) {
            rec.expandedChildren.forEach((sub) => sub.classList.add('hidden'));
          }
          if (rec.wasHidden) {
            rec.el.classList.add('hidden');
          }
          if (rec.anchor && rec.anchor.parentNode) {
            rec.anchor.parentNode.insertBefore(rec.el, rec.anchor);
            rec.anchor.parentNode.removeChild(rec.anchor);
          }
        } catch (_eRestore) {}
      }
      this.activePortalRecords = [];
      if (bodyEl) bodyEl.innerHTML = '';
      if (modal) modal.classList.add('hidden');

      const cb = this.activePortalOnClose;
      this.activePortalOnClose = null;
      if (!silent && typeof cb === 'function') {
        try {
          cb();
        } catch (_eCb) {}
      }
      // Làm mới badge trạng thái trên mặt thẻ khi đóng cửa sổ nổi
      if (!silent && this.viewMode === 'SUBHUB' && this.activeHubId) {
        this.refreshSubHubBadges();
      }
    }

    isPortalModalOpen() {
      const modal = document.getElementById('noir-universal-feature-modal');
      return Boolean(modal && !modal.classList.contains('hidden'));
    }

    bindUniversalModalEvents() {
      const modal = document.getElementById('noir-universal-feature-modal');
      const closeBtn = document.getElementById('btn-close-universal-feature-modal');
      if (closeBtn) {
        closeBtn.addEventListener('click', () => this.closePortalModal());
      }
      if (modal) {
        modal.addEventListener('click', (ev) => {
          if (ev.target === modal) {
            this.closePortalModal();
          }
        });
      }
      document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && this.isPortalModalOpen()) {
          ev.stopPropagation();
          this.closePortalModal();
        }
      });
    }

    /* ===================================================================== */
    /* 3. MÀN HÌNH 4 Ô LỚN & LƯỚI Ô CON CHO 3 CỤM NGOÀI                      */
    /* ===================================================================== */
    saveViewState(mode, hubId = null) {
      try {
        localStorage.setItem(VIEW_STORAGE_KEY, JSON.stringify({ mode, hubId, ts: Date.now() }));
      } catch (_eLs) {}
      try {
        NS.sessionVault?.captureLiveStateSync?.({
          cardHubState: { viewMode: mode, activeHubId: hubId || null },
        });
        NS.sessionVault?.scheduleDiskFlush?.();
      } catch (_eSv) {}
    }

    showHome4Hubs(options = {}) {
      this.closePortalModal(true);
      document.getElementById('modal-writing-mode-chooser')?.classList.add('hidden');

      this.viewMode = 'HOME';
      this.activeHubId = null;

      document.body.classList.add('noir-hub-home-active');
      document.body.classList.remove(
        'noir-subhub-active',
        'noir-in-writing-workspace',
        'noir-focus-writing-mode',
        'noir-focus-bible-open'
      );

      document.getElementById('noir-home-4hubs-screen')?.classList.remove('hidden');
      document.getElementById('noir-subhub-cards-screen')?.classList.add('hidden');
      document.getElementById('btn-header-return-home-4hubs')?.classList.add('hidden');
      document.getElementById('tab1-detail-4tabs-subnav')?.classList.add('hidden');

      if (!options.skipSave) this.saveViewState('HOME', null);

      if (NS.i18n?.currentLang && NS.i18n.currentLang !== 'vi') {
        const homeEl = document.getElementById('noir-home-4hubs-screen');
        if (homeEl) NS.i18n.translateElement?.(homeEl);
      }
    }

    openHub(hubId, options = {}) {
      if (hubId === 'WRITING') {
        this.openWritingChooser();
        return;
      }
      const def = SUBHUB_DEFINITIONS[hubId];
      if (!def) {
        this.showHome4Hubs(options);
        return;
      }

      this.closePortalModal(true);
      this.viewMode = 'SUBHUB';
      this.activeHubId = hubId;

      document.body.classList.add('noir-subhub-active');
      document.body.classList.remove(
        'noir-hub-home-active',
        'noir-in-writing-workspace',
        'noir-focus-writing-mode',
        'noir-focus-bible-open'
      );

      document.getElementById('noir-home-4hubs-screen')?.classList.add('hidden');
      document.getElementById('noir-subhub-cards-screen')?.classList.remove('hidden');
      document.getElementById('btn-header-return-home-4hubs')?.classList.remove('hidden');

      const iconEl = document.getElementById('noir-subhub-icon');
      const titleEl = document.getElementById('noir-subhub-title');
      const subEl = document.getElementById('noir-subhub-subtitle');
      const gridEl = document.getElementById('noir-subhub-cards-grid');

      if (iconEl) iconEl.textContent = def.icon;
      if (titleEl) titleEl.textContent = tr(def.title);
      if (subEl) subEl.textContent = tr(def.subtitle);
      if (gridEl) {
        gridEl.innerHTML = this.renderSubHubGroupsHtml(def);
        this.bindSubHubCardClicks(gridEl, def);
        if (NS.i18n?.currentLang && NS.i18n.currentLang !== 'vi') {
          NS.i18n.translateElement?.(gridEl);
        }
      }

      const scrollHost = document.getElementById('noir-subhub-cards-screen');
      if (scrollHost) scrollHost.scrollTop = 0;

      if (!options.skipSave) this.saveViewState('SUBHUB', hubId);
    }

    refreshSubHubBadges() {
      const def = this.activeHubId ? SUBHUB_DEFINITIONS[this.activeHubId] : null;
      if (!def) return;
      def.groups.forEach((g) =>
        g.cards.forEach((c) => {
          if (typeof c.getBadge !== 'function') return;
          const badgeEl = document.querySelector(`[data-subhub-badge-id="${c.id}"]`);
          if (!badgeEl) return;
          const txt = String(c.getBadge() || '').trim();
          badgeEl.textContent = txt ? tr(txt) : '';
          badgeEl.classList.toggle('hidden', !txt);
        })
      );
    }

    renderSubHubGroupsHtml(def) {
      return def.groups
        .map((group) => {
          const headingHtml = group.heading
            ? `<h3 class="text-xs sm:text-sm font-bold text-zinc-300 uppercase tracking-wide px-1">${escHtml(tr(group.heading))}</h3>`
            : '';
          const cardsHtml = group.cards
            .map((card) => {
              const accentClass = ACCENT_STYLES[card.accent] || ACCENT_STYLES.emerald;
              const badgeVal = typeof card.getBadge === 'function' ? String(card.getBadge() || '').trim() : '';
              const badgeHtml = `<span data-subhub-badge-id="${escHtml(card.id)}" class="${badgeVal ? '' : 'hidden '}px-2 py-0.5 rounded-full bg-black/35 border border-white/15 text-[10px] font-bold text-zinc-100 whitespace-nowrap shrink-0">${escHtml(tr(badgeVal))}</span>`;
              return `
                <button
                  type="button"
                  data-subhub-card-id="${escHtml(card.id)}"
                  data-at-id="hub-card-${escHtml(card.id)}"
                  class="noir-hub-card-minimal text-left p-4 sm:p-5 rounded-2xl border-2 ${accentClass} shadow-lg cursor-pointer flex flex-col gap-2 min-w-0"
                >
                  <div class="flex items-start justify-between gap-2 min-w-0">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span class="text-2xl sm:text-3xl leading-none shrink-0">${card.icon}</span>
                      <span class="text-sm sm:text-[15px] font-bold leading-snug break-words">${escHtml(tr(card.title))}</span>
                    </div>
                    ${badgeHtml}
                  </div>
                  <p class="text-xs text-zinc-300/90 leading-snug">${escHtml(tr(card.desc))}</p>
                </button>`;
            })
            .join('');
          return `
            <div class="space-y-2.5">
              ${headingHtml}
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                ${cardsHtml}
              </div>
            </div>`;
        })
        .join('');
    }

    bindSubHubCardClicks(gridEl, def) {
      const cardMap = new Map();
      def.groups.forEach((g) => g.cards.forEach((c) => cardMap.set(c.id, c)));

      gridEl.querySelectorAll('[data-subhub-card-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cid = btn.getAttribute('data-subhub-card-id');
          const card = cardMap.get(cid);
          if (!card) return;
          this.launchSubHubCard(card);
        });
      });
    }

    launchSubHubCard(card) {
      if (!card) return;
      if (card.action === 'callback' && typeof card.run === 'function') {
        try {
          card.run();
        } catch (err) {
          console.error('[NoirCardHub] Lỗi mở chức năng:', card.id, err);
          NS.uiUtils?.showToast?.(`Không thể mở ${card.title}.`, 'error', 2600);
        }
        return;
      }
      if (card.action === 'portal') {
        this.openPortalModal({
          title: card.title,
          icon: card.icon,
          targetElId: card.targetElId,
          extraElIds: card.extraElIds,
          expandIds: card.expandIds,
          maxWidth: card.maxWidth || 'max-w-5xl',
          onOpen: card.onOpen,
          onClose: card.onClose,
        });
      }
    }

    /* ===================================================================== */
    /* 4. CHẾ ĐỘ VIẾT & CƠ CHẾ ĐÓNG 2 TẦNG                                   */
    /* ===================================================================== */
    openWritingChooser() {
      const modal = document.getElementById('modal-writing-mode-chooser');
      if (!modal) return;
      modal.classList.remove('hidden');
      if (NS.i18n?.currentLang && NS.i18n.currentLang !== 'vi') {
        NS.i18n.translateElement?.(modal);
      }
    }

    enterWritingWorkspace(mode = 'detail', targetScreenId = 'SCREEN_1_WRITE', options = {}) {
      this.closePortalModal(true);
      document.getElementById('modal-writing-mode-chooser')?.classList.add('hidden');

      this.viewMode = mode === 'focus' ? 'WRITING_FOCUS' : 'WRITING_DETAIL';
      this.activeHubId = null;

      document.body.classList.remove('noir-hub-home-active', 'noir-subhub-active');
      document.body.classList.add('noir-in-writing-workspace');

      document.getElementById('noir-home-4hubs-screen')?.classList.add('hidden');
      document.getElementById('noir-subhub-cards-screen')?.classList.add('hidden');
      document.getElementById('btn-header-return-home-4hubs')?.classList.add('hidden');

      if (mode === 'focus') {
        NS.focusWritingCtrl?.setFocusWritingMode?.(true);
      } else {
        NS.focusWritingCtrl?.setFocusWritingMode?.(false);
        NS.navigator?.navigateToScreen?.(targetScreenId || 'SCREEN_1_WRITE', { skipCardHubSync: true });
      }

      if (!options.skipSave) this.saveViewState(this.viewMode, null);
    }

    handleWritingCloseLevel1() {
      if (document.body.classList.contains('noir-focus-writing-mode')) {
        NS.focusWritingCtrl?.setFocusWritingMode?.(false);
      }
      this.openWritingChooser();
    }

    handleWritingCloseLevel2() {
      document.getElementById('modal-writing-mode-chooser')?.classList.add('hidden');
      this.showHome4Hubs();
    }

    onExternalNavigateToScreen(screenId) {
      const isWriting = ['SCREEN_1_WRITE', 'SCREEN_2_FILES', 'SCREEN_3_AI', 'SCREEN_4_BIBLE'].includes(screenId);
      if (isWriting) {
        document.body.classList.remove('noir-hub-home-active', 'noir-subhub-active');
        document.body.classList.add('noir-in-writing-workspace');
        document.getElementById('noir-home-4hubs-screen')?.classList.add('hidden');
        document.getElementById('noir-subhub-cards-screen')?.classList.add('hidden');
        document.getElementById('btn-header-return-home-4hubs')?.classList.add('hidden');
        this.viewMode = document.body.classList.contains('noir-focus-writing-mode')
          ? 'WRITING_FOCUS'
          : 'WRITING_DETAIL';
      } else if (screenId === 'SCREEN_5_AMBIENCE') {
        this.openHub('ENTERTAINMENT');
      } else if (screenId === 'SCREEN_6_SYSTEM') {
        this.openHub('WORK_SYSTEM');
      }
    }

    bindHomeAndHubButtons() {
      document.querySelectorAll('#noir-home-4hubs-screen [data-home-hub]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const hubId = btn.getAttribute('data-home-hub');
          this.openHub(hubId);
        });
      });

      document.getElementById('btn-close-subhub-to-home')?.addEventListener('click', () => {
        this.showHome4Hubs();
      });

      document.getElementById('btn-header-return-home-4hubs')?.addEventListener('click', () => {
        this.showHome4Hubs();
      });
    }

    restoreSavedViewState(stateObj = null) {
      const parsed =
        stateObj ||
        (() => {
          try {
            return JSON.parse(localStorage.getItem(VIEW_STORAGE_KEY) || 'null');
          } catch (_e) {
            return null;
          }
        })();
      if (parsed && typeof parsed === 'object') {
        const mode = parsed.viewMode || parsed.mode;
        const hubId = parsed.activeHubId || parsed.hubId;
        if (mode === 'SUBHUB' && hubId && SUBHUB_DEFINITIONS[hubId]) {
          this.openHub(hubId, { skipSave: true });
          return true;
        }
        if (mode === 'WRITING_FOCUS') {
          this.enterWritingWorkspace('focus', 'SCREEN_1_WRITE', { skipSave: true });
          return true;
        }
        if (mode === 'WRITING_DETAIL') {
          this.enterWritingWorkspace('detail', parsed.activeScreen || 'SCREEN_1_WRITE', { skipSave: true });
          return true;
        }
      }
      this.showHome4Hubs({ skipSave: true });
      return false;
    }

    bindBootActivation() {
      this.showHome4Hubs({ skipSave: true });
      NS.eventBus?.on?.('gate:unlocked', () => {
        setTimeout(() => this.restoreSavedViewState(), 180);
      });
    }

    getHubDefinitions() {
      return SUBHUB_DEFINITIONS;
    }
  }

  const cardHubInstance = new NoirCardHubController();
  NS.cardHub = cardHubInstance;
  globalScope.NoirCardHub = cardHubInstance;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => cardHubInstance.init());
    } else {
      cardHubInstance.init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
