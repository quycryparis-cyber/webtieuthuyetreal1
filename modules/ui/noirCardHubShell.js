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

  const tr = (text) => {
    const raw = NS.i18n && typeof NS.i18n.translateText === 'function' ? NS.i18n.translateText(text) : text;
    return NS.cleanUiGuard && typeof NS.cleanUiGuard.stripDecorativeEmoji === 'function'
      ? NS.cleanUiGuard.stripDecorativeEmoji(String(raw || ''))
      : raw;
  };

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
              action: 'callback',
              run: () => NS.cardHub?.openMusic5CardsModal?.(),
            },
            {
              id: 'ent_background_studio',
              icon: '🌌',
              title: 'Hình Nền & Không Gian Động',
              desc: '6 cụm nền web, tranh thủy mặc, kính mờ.',
              accent: 'cyan',
              getBadge: () => '6 cụm nền',
              action: 'callback',
              run: () => NS.cardHub?.openBackground6CardsModal?.(),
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
              icon: '🌟',
              title: 'Tri ân những người ủng hộ web đời đầu',
              desc: 'Tri ân những người bạn ủng hộ tinh thần từ ngày đầu, kỷ niệm & mini-game.',
              accent: 'fuchsia',
              getBadge: () => '6 mục tri ân',
              action: 'callback',
              run: () => NS.cardHub?.openMiscFun6CardsModal?.(),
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
              getBadge: () => '6 phân khu',
              action: 'callback',
              run: () => NS.cardHub?.openInvest6CardsModal?.(),
            },
            {
              id: 'learn_wisdom20',
              icon: '🧠',
              title: '30 Phút Thông Thái',
              desc: 'Tin tức chọn lọc, tri thức & Podcast.',
              accent: 'emerald',
              getBadge: () => '4 phân khu',
              action: 'callback',
              run: () => NS.cardHub?.openWisdom4CardsModal?.(),
            },
            {
              id: 'learn_language',
              icon: '🎓',
              title: 'Học Ngoại Ngữ',
              desc: 'Flashcard thông minh & lộ trình 6 ngôn ngữ.',
              accent: 'sky',
              getBadge: () => '4 phân khu',
              action: 'callback',
              run: () => NS.cardHub?.openLangLearning4CardsModal?.(),
            },
            {
              id: 'learn_translator',
              icon: '🌐',
              title: 'Dịch Ngôn Ngữ Thông Minh',
              desc: 'Dịch nhanh miễn phí, dịch ngữ cảnh bằng AI & dịch văn học.',
              accent: 'indigo',
              getBadge: () => '3 chế độ',
              action: 'callback',
              run: () => NS.cardHub?.openTranslator3CardsModal?.(),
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
              getBadge: () => '5 chức năng',
              action: 'callback',
              run: () => NS.cardHub?.openRealtime5CardsModal?.(),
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
              onOpen: () => {
                try {
                  const box = document.getElementById('s14-panel-pomodoro-box');
                  if (!box) return;
                  const hub = document.getElementById('pomo-card-grid-hub');
                  const nav = document.getElementById('pomo-subpane-nav');
                  const setupPane = document.getElementById('pomo-subpane-setup');
                  const wellPane = document.getElementById('pomo-subpane-wellness');
                  // Gom các khối phụ do mod20 gắn vào đúng 2 khung (Setup vs Chuỗi ngày & Thư giãn)
                  const extra = document.getElementById('tab5-pomo-extra-enhancer');
                  if (extra && setupPane && extra.parentElement !== setupPane) setupPane.appendChild(extra);
                  ['tab5-pomo-wellness-collapsible-shell', 'tab5-pomo-microbreak-coach-box', 'tab5-pomo-badges-strip'].forEach((id) => {
                    const el = document.getElementById(id);
                    if (el && wellPane && el.parentElement !== wellPane) wellPane.appendChild(el);
                  });
                  const showPomoPane = (pane) => {
                    const isHub = !pane || pane === 'hub';
                    hub?.classList.toggle('hidden', !isHub);
                    nav?.classList.toggle('hidden', isHub);
                    setupPane?.classList.toggle('hidden', pane !== 'setup');
                    wellPane?.classList.toggle('hidden', pane !== 'wellness');
                  };
                  showPomoPane('hub');
                  if (!box.dataset.pomoCardBound) {
                    box.dataset.pomoCardBound = '1';
                    box.addEventListener('click', (ev) => {
                      const btn = ev.target?.closest?.('[data-pomo-card]');
                      if (btn) showPomoPane(btn.getAttribute('data-pomo-card') || 'hub');
                    });
                  }
                } catch (_e) {}
              },
            },
            {
              id: 'learn_paint',
              icon: '🎨',
              title: 'Xưởng Vẽ Paint',
              desc: 'Vẽ tự do như Paint, nhiều lớp, dán ảnh & lưu kho dự án.',
              accent: 'fuchsia',
              getBadge: () => 'PRO',
              action: 'callback',
              run: () => NS.paintStudio?.open?.(),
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
          heading: 'Cụm 4A — Bộ Siêu Công Cụ Văn Phòng & Giọng Đọc',
          cards: [
            {
              id: 'work_danglovepdf',
              icon: '📄',
              title: 'ĐăngLovePDF',
              desc: 'Gộp, tách, nén, đọc chữ từ ảnh & đổi mọi định dạng.',
              accent: 'rose',
              getBadge: () => '7 nhóm · 49 công cụ',
              action: 'callback',
              run: () => NS.cardHub?.openDangLovePdf7GroupsModal?.(),
            },
            {
              id: 'work_dangscammer',
              icon: '📸',
              title: 'ĐăngScammer',
              desc: 'Chụp tài liệu 4 góc, xóa ngón tay, đọc chữ từ ảnh.',
              accent: 'emerald',
              getBadge: () => '5 nhóm quét',
              action: 'callback',
              run: () => NS.cardHub?.openDangScammer5GroupsModal?.(),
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
              desc: 'Nhập tệp .zip đã lưu hoặc thu âm tạo giọng của riêng bạn để đọc truyện & Podcast. Tốt nhất khi dùng laptop, PC.',
              accent: 'violet',
              getBadge: () => 'Tốt nhất khi dùng laptop, PC',
              action: 'callback',
              run: () => {
                if (typeof NS.giongDang?.openEntryGate === 'function') {
                  NS.giongDang.openEntryGate();
                } else {
                  NS.cardHub?.openGiongDang4CardsModal?.();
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
                  if (NS.localComputeAndAttendance?.toolkitPresenter) {
                    NS.localComputeAndAttendance.toolkitPresenter._activeCardPane = 'hub';
                  }
                  NS.localComputeAndAttendance?.mountTab6Toolkit?.();
                } catch (_e) {}
              },
            },
          ],
        },
        {
          heading: 'Cụm 4B — Quản Lý Hệ Thống, Dữ Liệu & Hỗ Trợ',
          cards: [
            {
              id: 'sys_api_folder',
              icon: '',
              title: 'Kết Nối AI & Thư Mục Lưu',
              desc: 'Kiểm tra mã kết nối AI, thư mục lưu & Chế độ Khách.',
              accent: 'cyan',
              getBadge: () => {
                const k = safeText('tab6-live-key-pill', '');
                if (!k) return '';
                if (/đã kết nối|connected/i.test(k)) return 'Đã kết nối AI';
                if (/chưa kết nối|khách|guest/i.test(k)) return 'Chế độ Khách';
                return NS.cleanUiGuard?.stripDecorativeEmoji ? NS.cleanUiGuard.stripDecorativeEmoji(k).slice(0, 22) : k.slice(0, 22);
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
                  NS.versionVault?.renderVersionListUI?.();
                  const hub = document.getElementById('tv-card-grid-hub');
                  const nav = document.getElementById('tv-subpane-nav');
                  const panes = {
                    list: document.getElementById('tv-subpane-list'),
                    preview: document.getElementById('tv-subpane-preview'),
                    local: document.getElementById('tv-subpane-local'),
                  };
                  const showTvPane = (paneId) => {
                    const isHub = !paneId || paneId === 'hub';
                    hub?.classList.toggle('hidden', !isHub);
                    nav?.classList.toggle('hidden', isHub);
                    Object.entries(panes).forEach(([k, el]) => {
                      if (!el) return;
                      const show = k === paneId;
                      el.classList.toggle('hidden', !show);
                      if (k === 'list' || k === 'preview') el.classList.toggle('flex', show);
                    });
                    if (paneId === 'list') NS.versionVault?.renderVersionListUI?.();
                  };
                  showTvPane('hub');
                  const root = document.getElementById('tab6-version-history-vault');
                  if (root && !root.dataset.tvCardBound) {
                    root.dataset.tvCardBound = '1';
                    root.addEventListener('click', (ev) => {
                      const backBtn = ev.target?.closest?.('#btn-tv-back-hub');
                      if (backBtn) { showTvPane('hub'); return; }
                      const pBtn = ev.target?.closest?.('[data-tv-pane]');
                      if (pBtn) { showTvPane(pBtn.getAttribute('data-tv-pane') || 'hub'); }
                    });
                  }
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
                  <div class="min-w-0 flex-1 text-center sm:text-left">
                    <div class="font-bold text-emerald-300">Chế độ bố cục trên Điện thoại</div>
                  </div>
                  <button type="button" id="btn-hub-toggle-mobile-fluid" class="px-4 py-2.5 min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer shrink-0">
                    ${isFluid ? 'Mobile vuốt trượt (Đang bật)' : 'Bố cục giống PC (Đang bật)'}
                  </button>`;
                bodyEl.appendChild(card);
                card.querySelector('#btn-hub-toggle-mobile-fluid')?.addEventListener('click', (ev) => {
                  const next = NS.mobileFluidUx.toggleMode();
                  ev.currentTarget.textContent =
                    next === 'fluid' ? 'Mobile vuốt trượt (Đang bật)' : 'Bố cục giống PC (Đang bật)';
                });
              },
            },
            {
              id: 'sys_oss_ram',
              icon: '📦',
              title: 'Kho Công Cụ Ngoại Tuyến & Dọn Bộ Nhớ',
              desc: 'Tải sẵn công cụ dùng khi không có mạng và dọn nhẹ máy.',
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
                return '72 công cụ';
              },
              action: 'callback',
              run: () => {
                if (typeof NS.perfManager?.openPerfManagerPanel === 'function') {
                  NS.perfManager.openPerfManagerPanel('hub');
                } else {
                  const h = NS.ossHub || globalScope.NoirOssHub;
                  h?.openModal?.('hub');
                }
              },
            },
            {
              id: 'sys_guides_55mod',
              icon: '📚',
              title: 'Hướng Dẫn A–Z & 55 Tiện Ích',
              desc: 'Video hướng dẫn, tour tham quan, mẹo AI & tra cứu nhanh.',
              accent: 'amber',
              getBadge: () => '5 mục tra cứu',
              action: 'callback',
              run: () => NS.cardHub?.openGuides4CardsModal?.(),
            },
            {
              id: 'sys_diag_credits',
              icon: '🩺',
              title: 'Bác Sĩ App, Báo Lỗi & Tác Giả',
              desc: 'Kiểm tra lỗi tự động, tối ưu máy, báo lỗi & ủng hộ.',
              accent: 'rose',
              getBadge: () => '5 công cụ',
              action: 'callback',
              run: () => NS.cardHub?.openSystemDiag5CardsModal?.(),
            },
            {
              id: 'sys_download_apps',
              icon: '',
              get title() {
                return NS.runtimePlatform?.isInstalledApp?.()
                  ? 'Trạng Thái Ứng Dụng & Cập Nhật'
                  : 'Tải Ứng Dụng (Android · iOS · PC)';
              },
              desc: 'Kiểm tra trạng thái ứng dụng đã cài đặt, cập nhật OTA 1 chạm hoặc tải bộ cài cho thiết bị khác.',
              accent: 'emerald',
              getBadge: () =>
                NS.runtimePlatform?.isInstalledApp?.()
                  ? NS.runtimePlatform.getProfile().badgeVi || 'Đã cài đặt'
                  : '3 nền tảng · Tự đồng bộ',
              action: 'callback',
              run: () => NS.appDownloadHub?.openHubModal?.('root'),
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
      this._toolReturnHandlers = Object.create(null);
      this.headerToolsOpen = false;
      this.initialized = false;
    }

    setReturnTarget(toolKey, handlerFn) {
      if (!toolKey) return;
      if (typeof handlerFn === 'function') {
        this._toolReturnHandlers[String(toolKey)] = handlerFn;
      } else {
        delete this._toolReturnHandlers[String(toolKey)];
      }
    }

    goBackFromTool(toolKey) {
      const fn = this._toolReturnHandlers?.[String(toolKey)];
      if (typeof fn === 'function') {
        try {
          fn();
          return true;
        } catch (_eRet) {}
      }
      return false;
    }

    init() {
      if (this.initialized || typeof document === 'undefined') return;
      this.initialized = true;
      this.installUniversalModalStackManager();
      this.bindHeaderToolsVerticalDropdown();
      this.bindHomeAndHubButtons();
      this.bindUniversalModalEvents();
      this.installUniversalDialogCloseGuard();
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
      if (iconEl) {
        iconEl.textContent = '';
        iconEl.classList.add('hidden');
      }
      const backBtnEl = document.getElementById('btn-noir-portal-back');
      if (backBtnEl) {
        if (typeof options.onBack === 'function') {
          backBtnEl.textContent = `← ${tr(options.backLabel || 'Quay lại')}`;
          backBtnEl.classList.remove('hidden');
          backBtnEl.onclick = () => {
            const cb = options.onBack;
            this.closePortalModal(true);
            try { cb(); } catch (_ePb) {}
          };
        } else {
          backBtnEl.classList.add('hidden');
          backBtnEl.onclick = null;
        }
      }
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
      NS.modalStack?.bringToFront?.(modal);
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
    /* 2B. LÁ CHẮN RUNTIME BẢO ĐẢM 100% CỬA SỔ NỔI ĐỀU CÓ NÚT ✕ ĐÓNG (v187-r3) */
    /* ===================================================================== */
    ensureDialogHasVisibleCloseButton(dialogEl) {
      if (!dialogEl || dialogEl.nodeType !== 1) return false;
      const skipIds = new Set([
        'app-entry-connection-gate',
        'global-ai-blocking-loader',
        'noir-ai-full-loading-overlay',
      ]);
      if (skipIds.has(dialogEl.id) || dialogEl.getAttribute('data-noir-skip-close-guard') === 'true') {
        return false;
      }
      if (dialogEl.classList.contains('hidden') || dialogEl.hidden) return false;
      try {
        const cs = globalScope.getComputedStyle?.(dialogEl);
        if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
      } catch (_eCs) {}

      const closePattern = /✕|✖|×|đóng|thoát|close|hủy|cancel/i;
      const buttons = Array.from(dialogEl.querySelectorAll('button, [role="button"]'));
      const existingClose = buttons.find((btn) => {
        if (btn.classList.contains('hidden') || btn.hidden) return false;
        const txt = (btn.textContent || '').trim();
        const aria = (btn.getAttribute('aria-label') || '').trim();
        const title = (btn.getAttribute('title') || '').trim();
        const id = (btn.id || '').trim();
        const expect = (btn.getAttribute('data-at-expect') || '').trim();
        if (btn.getAttribute('data-noir-auto-close') === 'true') return true;
        return (
          /closes:/i.test(expect) ||
          /close/i.test(id) ||
          closePattern.test(aria) ||
          closePattern.test(title) ||
          (txt.length <= 28 && closePattern.test(txt))
        );
      });

      if (existingClose) {
        existingClose.classList.add('shrink-0');
        return true;
      }

      // Chưa có nút Đóng khả kiến → Tự gắn nút ✕ Đóng nổi bật ở góc trên bên phải
      const panel = dialogEl.firstElementChild && dialogEl.firstElementChild.nodeType === 1
        ? dialogEl.firstElementChild
        : dialogEl;
      if (panel && panel.style && (!panel.style.position || panel.style.position === 'static')) {
        panel.style.position = 'relative';
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-noir-auto-close', 'true');
      btn.setAttribute('data-at-id', `auto-close-${dialogEl.id || 'dialog'}`);
      btn.setAttribute('aria-label', tr('Đóng cửa sổ'));
      btn.className =
        'px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-lg cursor-pointer shrink-0 whitespace-nowrap transition';
      btn.style.cssText = 'position:absolute;top:10px;right:10px;z-index:60;';
      btn.textContent = `✕ ${tr('Đóng')}`;
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const hiddenClose = dialogEl.querySelector(
          'button[id*="close" i]:not([data-noir-auto-close="true"]), button[data-at-expect*="closes:"]:not([data-noir-auto-close="true"])'
        );
        if (hiddenClose && hiddenClose !== btn && typeof hiddenClose.click === 'function') {
          hiddenClose.click();
        }
        if (!dialogEl.classList.contains('hidden')) {
          try {
            dialogEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          } catch (_eKey) {}
          dialogEl.classList.add('hidden');
        }
      });
      panel.appendChild(btn);
      return true;
    }

    scanVisibleDialogsForCloseButtons() {
      if (typeof document === 'undefined') return 0;
      const list = document.querySelectorAll('[role="dialog"]:not(.hidden), [aria-modal="true"]:not(.hidden)');
      let checked = 0;
      list.forEach((el) => {
        if (this.ensureDialogHasVisibleCloseButton(el)) checked += 1;
      });
      return checked;
    }

    installUniversalDialogCloseGuard() {
      if (this._dialogCloseGuardInstalled || typeof document === 'undefined' || !document.body) return;
      this._dialogCloseGuardInstalled = true;
      let timer = null;
      const scheduleScan = () => {
        if (timer) return;
        timer = setTimeout(() => {
          timer = null;
          this.scanVisibleDialogsForCloseButtons();
        }, 80);
      };
      if (typeof MutationObserver !== 'undefined') {
        this._dialogCloseObserver = new MutationObserver((mutations) => {
          for (const m of mutations) {
            if (m.type === 'childList' && m.addedNodes.length > 0) {
              scheduleScan();
              return;
            }
            if (m.type === 'attributes') {
              const t = m.target;
              if (
                t &&
                t.nodeType === 1 &&
                (t.getAttribute('role') === 'dialog' || t.getAttribute('aria-modal') === 'true')
              ) {
                scheduleScan();
                return;
              }
            }
          }
        });
        this._dialogCloseObserver.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class', 'hidden'],
        });
      }
      scheduleScan();
    }

    /* ===================================================================== */
    /* 2C. BỘ QUẢN LÝ TẦNG NỔI TOÀN CỤC (NOIR MODAL STACK MANAGER — v188)    */
    /*     Mọi cửa sổ con vừa mở LUÔN tự động nhảy lên trên cùng nhất!       */
    /* ===================================================================== */
    installUniversalModalStackManager() {
      if (this._modalStackInstalled || typeof document === 'undefined') return;
      this._modalStackInstalled = true;

      const BASE_Z = 2147483100;
      const MAX_Z = 2147483192;
      const EXIT_GUARD_Z = 2147483450;
      const TOAST_Z = 2147483400;
      const SKIP_IDS = new Set([
        'app-boot-splash-screen',
        'app-entry-connection-gate',
        'unified-save-toast',
        'noir-exit-guard-modal',
        'bi-global-tooltip',
        'bi-mobile-tip-bar',
        'm56-dropdown-portal-backdrop',
      ]);

      let topZ = BASE_Z;
      const stackOrder = [];

      const isModalCandidate = (el) => {
        if (!el || el.nodeType !== 1) return false;
        if (SKIP_IDS.has(el.id)) return false;
        if (el.getAttribute('data-noir-skip-stack') === 'true') return false;
        const role = el.getAttribute('role');
        const ariaModal = el.getAttribute('aria-modal');
        const id = String(el.id || '');
        if (role === 'dialog' || ariaModal === 'true') return true;
        if (/^(?:modal-|mod\d+-(?:modal|popup|dialog)|noir-universal-feature-modal)/i.test(id)) return true;
        if (el.classList?.contains('mod28-theater-fullscreen')) return true;
        return false;
      };

      const isElementVisible = (el) => {
        if (!el || el.nodeType !== 1 || !el.isConnected) return false;
        if (el.classList.contains('hidden') || el.hidden) return false;
        if (el.style && el.style.display === 'none') return false;
        try {
          const cs = globalScope.getComputedStyle?.(el);
          if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
        } catch (_eCs) {}
        return true;
      };

      const normalizeStack = () => {
        for (let i = stackOrder.length - 1; i >= 0; i -= 1) {
          if (!isElementVisible(stackOrder[i])) {
            stackOrder.splice(i, 1);
          }
        }
        if (stackOrder.length === 0) {
          topZ = BASE_Z;
        } else if (topZ >= MAX_Z - 4) {
          topZ = BASE_Z;
          stackOrder.forEach((node) => {
            topZ += 2;
            node.style.zIndex = String(topZ);
          });
        }
      };

      const bringToFront = (el) => {
        if (!el || el.nodeType !== 1) return 0;
        if (el.id === 'unified-save-toast') {
          el.style.zIndex = String(TOAST_Z);
          return TOAST_Z;
        }
        if (el.id === 'noir-exit-guard-modal') {
          el.style.zIndex = String(EXIT_GUARD_Z);
          return EXIT_GUARD_Z;
        }
        if (!isElementVisible(el)) return 0;
        normalizeStack();

        // Bảo đảm topZ luôn lớn hơn bất kỳ z-index hardcode nào của các modal đang mở
        let highestVisibleZ = topZ;
        try {
          const visibleDialogs = document.querySelectorAll('[role="dialog"]:not(.hidden), [aria-modal="true"]:not(.hidden), [id^="modal-"]:not(.hidden)');
          visibleDialogs.forEach((other) => {
            if (other === el || SKIP_IDS.has(other.id) || !isElementVisible(other)) return;
            const inlineZ = Number.parseInt(other.style?.zIndex || '0', 10) || 0;
            const csZ = Number.parseInt(globalScope.getComputedStyle?.(other)?.zIndex || '0', 10) || 0;
            const zVal = Math.max(inlineZ, csZ);
            if (zVal > highestVisibleZ && zVal < MAX_Z) highestVisibleZ = zVal;
          });
        } catch (_eScan) {}

        topZ = Math.min(MAX_Z, Math.max(topZ, highestVisibleZ) + 2);
        el.style.zIndex = String(topZ);
        el.setAttribute('data-noir-stack-z', String(topZ));

        const idx = stackOrder.indexOf(el);
        if (idx >= 0) stackOrder.splice(idx, 1);
        stackOrder.push(el);
        return topZ;
      };

      const getTopModal = () => {
        normalizeStack();
        return stackOrder.length ? stackOrder[stackOrder.length - 1] : null;
      };

      const inspectAddedOrRevealed = (node) => {
        if (!node || node.nodeType !== 1) return;
        if (isModalCandidate(node) && isElementVisible(node)) {
          bringToFront(node);
        }
        if (node.querySelectorAll) {
          const nested = node.querySelectorAll('[role="dialog"]:not(.hidden), [aria-modal="true"]:not(.hidden)');
          nested.forEach((child) => {
            if (isModalCandidate(child) && isElementVisible(child)) {
              bringToFront(child);
            }
          });
        }
      };

      if (typeof MutationObserver !== 'undefined' && document.body) {
        const wasVisibleMap = new WeakMap();
        let normTimer = null;
        const scheduleNormalize = () => {
          if (normTimer) return;
          normTimer = setTimeout(() => {
            normTimer = null;
            normalizeStack();
          }, 90);
        };
        this._modalStackObserver = new MutationObserver((mutations) => {
          for (const m of mutations) {
            if (m.type === 'childList') {
              if (m.addedNodes.length > 0) {
                for (let j = 0; j < m.addedNodes.length; j += 1) {
                  const n = m.addedNodes[j];
                  if (n && n.nodeType === 1 && (isModalCandidate(n) || n.querySelector?.('[role="dialog"], [aria-modal="true"]'))) {
                    inspectAddedOrRevealed(n);
                    if (isModalCandidate(n)) wasVisibleMap.set(n, isElementVisible(n));
                  }
                }
              }
              if (m.removedNodes.length > 0 && stackOrder.length > 0) scheduleNormalize();
            } else if (m.type === 'attributes') {
              const t = m.target;
              if (!isModalCandidate(t)) continue;
              const nowVis = isElementVisible(t);
              const prevVis = Boolean(wasVisibleMap.get(t));
              wasVisibleMap.set(t, nowVis);
              if (nowVis && !prevVis) {
                bringToFront(t);
              } else if (!nowVis && prevVis) {
                scheduleNormalize();
              }
            }
          }
        });
        this._modalStackObserver.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class', 'hidden'],
        });
      }

      NS.modalStack = {
        bringToFront,
        getTopModal,
        getStackDepth: () => {
          normalizeStack();
          return stackOrder.length;
        },
        getCurrentTopZ: () => topZ,
      };
      globalScope.NoirModalStack = NS.modalStack;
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

      if (iconEl) {
        iconEl.textContent = '';
        iconEl.classList.add('hidden');
      }
      if (titleEl) {
        const rawTitle = tr(def.title);
        const numMatch = /^(\d+\.)\s*(.+)$/.exec(rawTitle);
        if (numMatch) {
          titleEl.innerHTML = `<span class="bns-sec-num">${escHtml(numMatch[1])}</span><span>${escHtml(numMatch[2])}</span>`;
        } else {
          titleEl.textContent = rawTitle;
        }
      }
      if (subEl) subEl.textContent = tr(def.subtitle);
      if (gridEl) {
        gridEl.innerHTML = this.renderSubHubGroupsHtml(def);
        this.bindSubHubCardClicks(gridEl, def);
        if (NS.i18n?.currentLang && NS.i18n.currentLang !== 'vi') {
          NS.i18n.translateElement?.(gridEl);
        }
      }

      const scrollHost = document.getElementById('noir-subhub-cards-screen');
      if (scrollHost) {
        scrollHost.style.display = '';
        scrollHost.style.height = '';
        scrollHost.scrollTop = 0;
      }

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
          const cardBtn = badgeEl.closest('[data-subhub-card-id]');
          if (cardBtn) cardBtn.classList.toggle('has-badge', Boolean(txt));
        })
      );
    }

    renderSubHubGroupsHtml(def) {
      return def.groups
        .map((group) => {
          const headingHtml = group.heading
            ? `<h3 class="text-xs sm:text-sm font-bold text-zinc-300 uppercase tracking-wider text-center px-1">${escHtml(tr(group.heading))}</h3>`
            : '';
          const n = group.cards.length;
          const countKey = n <= 2 ? '2' : n === 3 ? '3' : n === 4 ? '4' : '5plus';
          const cardsHtml = group.cards
            .map((card) => {
              const accentClass = ACCENT_STYLES[card.accent] || ACCENT_STYLES.emerald;
              const badgeVal = typeof card.getBadge === 'function' ? String(card.getBadge() || '').trim() : '';
              const hasBadgeClass = badgeVal ? ' has-badge' : '';
              const badgeHtml = `<span data-subhub-badge-id="${escHtml(card.id)}" class="${badgeVal ? '' : 'hidden '}bns-compact-card-badge">${escHtml(tr(badgeVal))}</span>`;
              const tTitle = tr(card.title);
              const tDesc = tr(card.desc);
              return `
                <button
                  type="button"
                  data-subhub-card-id="${escHtml(card.id)}"
                  data-at-id="hub-card-${escHtml(card.id)}"
                  data-noir-tooltip-title="${escHtml(tTitle)}"
                  data-noir-tooltip-desc="${escHtml(tDesc)}"
                  class="noir-hub-card-minimal bns-compact-card${hasBadgeClass} border-2 ${accentClass} shadow-lg cursor-pointer"
                >
                  <span class="bns-compact-card-label">${escHtml(tTitle)}</span>
                  ${badgeHtml}
                </button>`;
            })
            .join('');
          return `
            <div class="space-y-2.5">
              ${headingHtml}
              <div class="bns-compact-grid" data-count="${countKey}">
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

      if (NS.i18n?.currentLang && NS.i18n.currentLang !== 'vi') {
        setTimeout(() => {
          const ws = document.getElementById('app-main-workspace') || document.body;
          if (ws) NS.i18n.translateElement?.(ws);
        }, 40);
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

    /* ===================================================================== */
    /* 3B. LƯỚI THẺ ĐA TẦNG (NESTED CARD GRID) & 5 CHỨC NĂNG THỜI GIAN THỰC  */
    /* ===================================================================== */
    getRealtime5Cards() {
      return [
        {
          id: 'rt_timezone',
          icon: '🕒',
          title: 'Múi Giờ & Định Dạng',
          desc: 'Chỉnh múi giờ quốc tế (GMT -11 đến +14) & định dạng ngày giờ.',
          accent: 'emerald',
          run: () => NS.worldClockStudio?.openModal?.('timezone'),
        },
        {
          id: 'rt_weather',
          icon: '🌤️',
          title: 'Xem Thời Tiết',
          desc: 'Thời tiết thực tế GPS/thành phố, biểu đồ từng giờ & 7 ngày.',
          accent: 'cyan',
          run: () => NS.worldClockStudio?.openModal?.('weather'),
        },
        {
          id: 'rt_alarm',
          icon: '⏰',
          title: 'Báo Thức & Chuông MP3',
          desc: 'Đặt lịch báo thức chính xác từng giây & tải chuông MP3 riêng.',
          accent: 'amber',
          run: () => NS.worldClockStudio?.openModal?.('alarm'),
        },
        {
          id: 'rt_invest',
          icon: '📈',
          title: 'Đầu Tư Hôm Nay',
          desc: 'Giá vàng, tỷ giá, chứng khoán, BĐS & AI cố vấn chiến lược.',
          accent: 'rose',
          run: () => {
            if (typeof NS.marketAdvisor?.openFromAnywhere === 'function') {
              NS.marketAdvisor.openFromAnywhere();
            } else if (typeof NS.marketAdvisor?.openModal === 'function') {
              NS.marketAdvisor.openModal();
            } else {
              NS.worldClockStudio?.openModal?.('market');
            }
          },
        },
        {
          id: 'rt_wisdom20',
          icon: '🧠',
          title: '30 Phút Thông Thái',
          desc: 'Bản tin chọn lọc, tri thức chuyên sâu & nghe Podcast nhanh.',
          accent: 'indigo',
          run: () => {
            if (typeof NS.twentyMinWisdom?.openFromAnywhere === 'function') {
              NS.twentyMinWisdom.openFromAnywhere();
            } else if (typeof NS.twentyMinWisdom?.openModal === 'function') {
              NS.twentyMinWisdom.openModal();
            } else {
              NS.worldClockStudio?.openModal?.('wisdom');
            }
          },
        },
      ];
    }

    openNestedCardsModal(options = {}) {
      const cards = Array.isArray(options.cards) ? options.cards : [];
      const n = cards.length;
      const countKey = n <= 2 ? '2' : n === 3 ? '3' : n === 4 ? '4' : '5plus';
      const autoMaxWidth = n <= 2 ? 'max-w-xl' : n <= 4 ? 'max-w-3xl' : 'max-w-4xl';

      const cardsHtml = cards
        .map((c) => {
          const accentClass = ACCENT_STYLES[c.accent] || ACCENT_STYLES.emerald;
          const badgeTxt = typeof c.getBadge === 'function' ? String(c.getBadge() || '').trim() : String(c.badge || '').trim();
          const hasBadgeClass = badgeTxt ? ' has-badge' : '';
          const badgeHtml = badgeTxt
            ? `<span class="bns-compact-card-badge">${escHtml(tr(badgeTxt))}</span>`
            : '';
          const tTitle = tr(c.title);
          const tDesc = tr(c.desc || '');
          return `
            <button
              type="button"
              data-nested-card-id="${escHtml(c.id)}"
              data-at-id="nested-card-${escHtml(c.id)}"
              data-noir-tooltip-title="${escHtml(tTitle)}"
              data-noir-tooltip-desc="${escHtml(tDesc)}"
              class="noir-hub-card-minimal bns-compact-card${hasBadgeClass} border-2 ${accentClass} shadow-lg cursor-pointer"
            >
              <span class="bns-compact-card-label">${escHtml(tTitle)}</span>
              ${badgeHtml}
            </button>`;
        })
        .join('');

      const backBtnHtml =
        typeof options.onBack === 'function'
          ? `<button type="button" id="btn-noir-nested-back" class="px-4 py-2 min-h-[46px] rounded-xl border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-200 font-bold text-sm cursor-pointer shrink-0">← ${escHtml(tr(options.backLabel || 'Quay lại'))}</button>`
          : '';
      const extraBtnHtml =
        options.extraAction && typeof options.extraAction.onClick === 'function'
          ? `<button type="button" id="btn-noir-nested-extra" class="px-4 py-2 min-h-[46px] rounded-xl border border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/30 text-sky-200 font-bold text-sm cursor-pointer shrink-0">${escHtml(NS.cleanUiGuard?.stripDecorativeEmoji ? NS.cleanUiGuard.stripDecorativeEmoji(tr(options.extraAction.label || 'Mở toàn bộ')) : tr(options.extraAction.label || 'Mở toàn bộ'))}</button>`
          : '';

      const customHtml = `
        <div class="bns-compact-modal space-y-3.5">
          ${(extraBtnHtml || backBtnHtml) ? `<div class="bns-nested-toolbar-centered pb-2.5 border-b border-zinc-800/80">${extraBtnHtml}${backBtnHtml}</div>` : ''}
          <div class="bns-compact-grid" data-count="${countKey}" data-at-id="${escHtml(options.gridAtId || 'noir-nested-cards-grid')}">
            ${cardsHtml}
          </div>
        </div>`;

      return this.openPortalModal({
        title: options.title || 'Chọn Chức Năng',
        icon: '',
        maxWidth: autoMaxWidth,
        customHtml,
        onOpen: (bodyEl) => {
          const backBtn = bodyEl.querySelector('#btn-noir-nested-back');
          if (backBtn && typeof options.onBack === 'function') {
            backBtn.addEventListener('click', () => options.onBack());
          }
          const extraBtn = bodyEl.querySelector('#btn-noir-nested-extra');
          if (extraBtn && options.extraAction && typeof options.extraAction.onClick === 'function') {
            extraBtn.addEventListener('click', () => {
              this.closePortalModal(true);
              options.extraAction.onClick();
            });
          }
          const cardMap = new Map(cards.map((c) => [c.id, c]));
          bodyEl.addEventListener('click', (ev) => {
            const btn = ev.target?.closest?.('[data-nested-card-id]');
            if (!btn) return;
            const cid = btn.getAttribute('data-nested-card-id');
            const card = cardMap.get(cid);
            if (!card) return;
            if (card.keepModalOpen !== true) {
              this.closePortalModal(true);
            }
            if (typeof card.run === 'function') {
              try {
                card.run();
              } catch (err) {
                console.error('[NoirCardHub] Nested card error:', cid, err);
              }
            } else if (card.action === 'portal') {
              this.launchSubHubCard(card);
            }
          });
        },
      });
    }

    openRealtime5CardsModal() {
      this.setReturnTarget('mod42', () => this.openRealtime5CardsModal());
      const cards = this.getRealtime5Cards();
      return this.openNestedCardsModal({
        title: '1 số chức năng thời gian thực',
        icon: '⚡',
        subtitle: 'Chọn 1 trong 5 chức năng thời gian thực bên dưới — mở thẳng cửa sổ làm việc riêng.',
        cards,
        colsClass: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
        maxWidth: 'max-w-4xl',
        gridAtId: 'noir-realtime-5cards-grid',
      });
    }

    clickDelayedSelector(selector, retries = 8, delayMs = 80) {
      let attempt = 0;
      const tick = () => {
        const el = typeof document !== 'undefined' ? document.querySelector(selector) : null;
        if (el) {
          try {
            el.click();
          } catch (_e) {}
          return;
        }
        attempt += 1;
        if (attempt < retries) setTimeout(tick, delayMs);
      };
      setTimeout(tick, delayMs);
    }

    /* ----- 1. ĐĂNGLOVEPDF (7 NHÓM → CÔNG CỤ + CHUYỂN ĐỔI 2 CỘT THÔNG MINH) ----- */
    openDangLovePdf7GroupsModal() {
      this.setReturnTarget('danglovepdf', () => this.openDangLovePdf7GroupsModal());
      const rawGroups =
        (typeof NS.dangLovePdf?.getToolGroups === 'function' ? NS.dangLovePdf.getToolGroups() : null) ||
        NS.dangLovePdfPro?.PRO_TOOL_GROUPS ||
        [];
      if (!rawGroups.length) {
        NS.dangLovePdf?.openStudio?.();
        return false;
      }
      const tr = (s) => (typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      const accents = ['emerald', 'sky', 'amber', 'violet', 'rose', 'cyan', 'indigo'];
      const cards = rawGroups.map((g, idx) => {
        const isConvertGroup = g.id === 'convert' || idx === 1;
        return {
          id: `pdf_grp_${g.id || idx}`,
          icon: g.icon || '📄',
          title: tr(g.title || `Nhóm ${idx + 1}`),
          desc: isConvertGroup
            ? tr('Tải 1 hoặc nhiều tệp lên — tự nhận diện định dạng & chọn mọi định dạng chuyển đổi theo độ phổ biến (giao diện 2 cột).')
            : (g.tools || []).slice(0, 3).map((t) => tr(t.name)).join(' · ') + ((g.tools || []).length > 3 ? '...' : ''),
          badge: isConvertGroup ? tr('2 cột đa tệp') : tr(`${(g.tools || []).length} công cụ`),
          accent: g.accent || accents[idx % accents.length],
          keepModalOpen: !isConvertGroup,
          run: () => {
            if (isConvertGroup && NS.universalSmartConverter?.openModal) {
              this.closePortalModal(true);
              NS.universalSmartConverter.openModal({
                onBack: () => this.openDangLovePdf7GroupsModal(),
              });
              return;
            }
            this.openDangLovePdfToolsOfGroupModal(g, accents[idx % accents.length]);
          },
        };
      });
      return this.openNestedCardsModal({
        title: 'ĐăngLovePDF — 7 Nhóm Công Cụ',
        icon: '📄',
        subtitle: 'Chọn 1 trong 7 nhóm chức năng bên dưới để mở lưới công cụ riêng (không còn giao diện cũ).',
        cards,
        colsClass: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
        maxWidth: 'max-w-5xl',
        gridAtId: 'noir-danglovepdf-7groups-grid',
      });
    }

    openDangLovePdfToolsOfGroupModal(group, fallbackAccent = 'rose') {
      if (group?.id === 'convert' && NS.universalSmartConverter?.openModal) {
        this.closePortalModal(true);
        NS.universalSmartConverter.openModal({
          onBack: () => this.openDangLovePdf7GroupsModal(),
        });
        return true;
      }
      const tr = (s) => (typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      const tools = Array.isArray(group?.tools) ? group.tools : [];
      const cards = tools.map((t) => ({
        id: `pdf_tool_${t.id}`,
        icon: t.icon || '📄',
        title: tr(t.name || t.id),
        desc: tr(t.desc || ''),
        badge: tr(t.badge || ''),
        accent: group?.accent || fallbackAccent,
        run: () => {
          this.setReturnTarget('danglovepdf', () => this.openDangLovePdfToolsOfGroupModal(group, fallbackAccent));
          if (typeof NS.dangLovePdf?.openStudio === 'function') {
            NS.dangLovePdf.openStudio(t.id);
          } else if (typeof NS.dangLovePdf?.openDangLovePdfStudio === 'function') {
            NS.dangLovePdf.openDangLovePdfStudio(t.id);
          }
        },
      }));
      return this.openNestedCardsModal({
        title: group?.title || 'Công Cụ ĐăngLovePDF',
        icon: group?.icon || '📄',
        subtitle: 'Chạm vào công cụ bạn muốn dùng — bấm Quay lại sẽ trở về đúng khung này.',
        cards,
        colsClass: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
        maxWidth: 'max-w-5xl',
        gridAtId: `noir-danglovepdf-tools-${group?.id || 'group'}`,
        backLabel: '7 Nhóm ĐăngLovePDF',
        onBack: () => this.openDangLovePdf7GroupsModal(),
      });
    }

    /* ----- 2. ĐĂNGSCAMMER (5 NHÓM QUÉT & OCR — ĐÃ XÓA GIAO DIỆN CŨ 3 TAB) ----- */
    openDangScammer5GroupsModal() {
      this.setReturnTarget('dangscammer', () => this.openDangScammer5GroupsModal());
      const rawGroups = typeof NS.dangScammer?.getToolGroups === 'function' ? NS.dangScammer.getToolGroups() : [];
      if (!rawGroups.length) {
        NS.dangScammer?.openStudio?.('scan_doc');
        return false;
      }
      const tr = (s) => (typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      const accents = ['emerald', 'sky', 'indigo', 'amber', 'violet'];
      const cards = rawGroups.map((g, idx) => ({
        id: `scam_grp_${g.id || idx}`,
        icon: (g.title || '📸').slice(0, 2),
        title: tr(g.title || `Nhóm ${idx + 1}`),
        desc: g.subtitle ? tr(g.subtitle) : (g.tools || []).slice(0, 3).map((t) => tr(t.name)).join(' · '),
        badge: tr(`${(g.tools || []).length} công cụ`),
        accent: g.accent || accents[idx % accents.length],
        keepModalOpen: true,
        run: () => this.openDangScammerToolsOfGroupModal(g, accents[idx % accents.length]),
      }));
      return this.openNestedCardsModal({
        title: 'ĐăngScammer — 5 Nhóm Chụp & Đọc Chữ',
        icon: '📸',
        subtitle: 'Chọn nhóm chức năng chụp tài liệu, thẻ ID, đọc chữ hay tẩy xóa — tự làm phẳng giấy cong.',
        cards,
        colsClass: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
        maxWidth: 'max-w-5xl',
        gridAtId: 'noir-dangscammer-5groups-grid',
        extraAction: {
          label: '📁 Kho tài liệu đã quét',
          onClick: () => {
            this.setReturnTarget('dangscammer', () => this.openDangScammer5GroupsModal());
            NS.dangScammer?.openStudio?.('__vault_files__');
          },
        },
      });
    }

    openDangScammerToolsOfGroupModal(group, fallbackAccent = 'emerald') {
      const tr = (s) => (typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      const tools = Array.isArray(group?.tools) ? group.tools : [];
      const cards = tools.map((t) => ({
        id: `scam_tool_${t.id}`,
        icon: t.icon || '📸',
        title: tr(t.name || t.id),
        desc: tr(t.desc || ''),
        accent: group?.accent || fallbackAccent,
        run: () => {
          this.setReturnTarget('dangscammer', () => this.openDangScammerToolsOfGroupModal(group, fallbackAccent));
          NS.dangScammer?.openStudio?.(t.id);
        },
      }));
      return this.openNestedCardsModal({
        title: group?.title || 'Công Cụ ĐăngScammer',
        icon: '📸',
        subtitle: 'Chạm vào công cụ bên dưới để mở thẳng khung xử lý — bấm Quay lại sẽ trở về đúng khung này.',
        cards,
        colsClass: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
        maxWidth: 'max-w-5xl',
        gridAtId: `noir-dangscammer-tools-${group?.id || 'group'}`,
        backLabel: '5 Nhóm ĐăngScammer',
        onBack: () => this.openDangScammer5GroupsModal(),
      });
    }

    /* ----- 3. NHẠC MP3 & ÂM THƯ GIÃN (5 CỤM) ----- */
    openMusic5CardsModal() {
      const openMusicPortalFocused = (title, icon, focusSelector) => {
        this.openPortalModal({
          title,
          icon,
          targetElId: 's14-panel-music-box',
          maxWidth: 'max-w-4xl',
          backLabel: 'Nhạc (5 Cụm)',
          onBack: () => this.openMusic5CardsModal(),
          onOpen: (bodyEl) => {
            if (!focusSelector || !bodyEl) return;
            const target = bodyEl.querySelector(focusSelector);
            if (target) {
              try {
                target.scrollIntoView({ behavior: 'smooth', block: 'start' });
              } catch (_e) {}
            }
          },
        });
      };
      return this.openNestedCardsModal({
        title: 'Nhạc MP3 & Âm Thư Giãn (5 Cụm)',
        icon: '🎵',
        subtitle: 'Chọn đúng nhóm âm thanh bạn muốn điều khiển.',
        colsClass: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
        maxWidth: 'max-w-4xl',
        gridAtId: 'noir-music-5cards-grid',
        cards: [
          {
            id: 'mus_mp3_ab',
            icon: '💿',
            title: 'Trình Phát MP3 & Lặp A–B',
            desc: 'Tải file .MP3 cá nhân, tua 5s, đổi tốc độ và lặp chuẩn A–B.',
            accent: 'emerald',
            run: () => openMusicPortalFocused('Trình Phát MP3 & Lặp A–B', '💿', '#s8-native-audio-bar'),
          },
          {
            id: 'mus_ambient',
            icon: '🌧️',
            title: 'Âm Thanh Môi Trường',
            desc: 'Tiếng mưa, quán cà phê, lò sưởi và âm thanh thiên nhiên.',
            accent: 'cyan',
            run: () => openMusicPortalFocused('Âm Thanh Môi Trường', '🌧️', '[id*="soundscape"], [id*="ambient"]'),
          },
          {
            id: 'mus_keyboard',
            icon: '⌨️',
            title: 'Âm Gõ Phím Cơ & Máy Chữ',
            desc: 'Topre 45g trầm ấm, Cherry Brown hoặc máy chữ cổ Olympia.',
            accent: 'amber',
            run: () => openMusicPortalFocused('Âm Gõ Phím Cơ & Máy Chữ', '⌨️', '[id*="typing"], [id*="keystroke"]'),
          },
          {
            id: 'mus_brainwave',
            icon: '🧠',
            title: 'Sóng Não Tập Trung & Thư Giãn',
            desc: 'Nhạc sóng âm giúp tập trung sâu, sáng tạo hoặc dễ ngủ hơn.',
            accent: 'violet',
            run: () => openMusicPortalFocused('Sóng Não Tập Trung & Thư Giãn', '🧠', '[id*="binaural"], [id*="brainwave"]'),
          },
          {
            id: 'mus_all_studio',
            icon: '🎛️',
            title: 'Mở Toàn Bộ Bảng Âm Thanh',
            desc: 'Trộn nhiều lớp âm thanh cùng lúc trong 1 cửa sổ tổng.',
            accent: 'indigo',
            run: () => openMusicPortalFocused('Nhạc MP3 & Âm Thư Giãn', '🎵', null),
          },
        ],
      });
    }

    /* ----- 4. HÌNH NỀN & KHÔNG GIAN ĐỘNG (6 CỤM NỀN WEB) ----- */
    openBackground6CardsModal() {
      const openBgCluster = (title, icon, targetHostId) => {
        const hasHost = Boolean(targetHostId && document.getElementById(targetHostId));
        this.openPortalModal({
          title,
          icon,
          targetElId: hasHost ? targetHostId : 'tab5-background-studio-card',
          expandIds: hasHost ? [] : ['s14-panel-background-box'],
          maxWidth: 'max-w-4xl',
          backLabel: 'Hình Nền (6 Cụm)',
          onBack: () => this.openBackground6CardsModal(),
        });
      };
      return this.openNestedCardsModal({
        title: 'Hình Nền & Không Gian Động (6 Cụm)',
        icon: '🌌',
        subtitle: 'Chọn 1 trong 6 cụm tùy chỉnh nền trang web bên dưới.',
        colsClass: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
        maxWidth: 'max-w-5xl',
        gridAtId: 'noir-bg-6cards-grid',
        cards: [
          {
            id: 'bg_physics',
            icon: '✨',
            title: '1. Hiệu Ứng Hạt Chuyển Động',
            desc: 'Đom đóm đêm, đèn lồng ấm, bụi sao, mưa kính & lá thu rơi.',
            accent: 'emerald',
            run: () => openBgCluster('1. Hiệu Ứng Hạt Chuyển Động', '✨', 'tab5-bg-acc-physics-host'),
          },
          {
            id: 'bg_frost',
            icon: '🪟',
            title: '2. Kính Mờ & Lớp Phủ Dịu',
            desc: 'Chỉnh độ mờ kính, độ sáng nền và chống chói khi đọc/viết.',
            accent: 'cyan',
            run: () => openBgCluster('2. Kính Mờ & Lớp Phủ Dịu', '🪟', 'tab5-bg-acc-frost-host'),
          },
          {
            id: 'bg_eyecare',
            icon: '👁️',
            title: '3. Bảo Vệ Mắt & Ánh Sáng',
            desc: 'Lọc ánh sáng xanh, tông giấy ấm dịu mắt ban đêm.',
            accent: 'amber',
            run: () => openBgCluster('3. Bảo Vệ Mắt & Ánh Sáng', '👁️', 'tab5-bg-acc-eyecare-host'),
          },
          {
            id: 'bg_gallery',
            icon: '🎨',
            title: '4. Tranh Thủy Mặc & Nghệ Thuật',
            desc: 'Kho tranh nghệ thuật chuyển động mượt mà ngay trên màn hình.',
            accent: 'violet',
            run: () => openBgCluster('4. Tranh Thủy Mặc & Nghệ Thuật', '🎨', 'tab5-bg-acc-gallery-host'),
          },
          {
            id: 'bg_backdrop',
            icon: '🖼️',
            title: '5. Ảnh / Video Nền & Thời Tiết',
            desc: 'Nạp ảnh/video cá nhân, nền YouTube hoặc bầu trời thời tiết GPS.',
            accent: 'sky',
            run: () => openBgCluster('5. Ảnh / Video Nền & Thời Tiết', '🖼️', 'tab5-bg-acc-backdrop-host'),
          },
          {
            id: 'bg_all_6',
            icon: '🌌',
            title: '6. Mở Toàn Bộ Studio Hình Nền',
            desc: 'Quản lý đồng thời cả 6 cụm hình nền trong 1 cửa sổ.',
            accent: 'indigo',
            run: () => openBgCluster('Studio Hình Nền & Không Gian Động', '🌌', null),
          },
        ],
      });
    }

    /* ----- 5. TRI ÂN NHỮNG NGƯỜI ỦNG HỘ WEB ĐỜI ĐẦU (6 MỤC) ----- */
    openMiscFun6CardsModal() {
      const openFunTab = (title, icon, tabKey) => {
        if (tabKey === 'fx570_graph' && typeof NS.fx570GraphCalc?.openCalculatorModal === 'function') {
          NS.fx570GraphCalc.openCalculatorModal();
          return;
        }
        try {
          localStorage.setItem('noir_v45_misc_active_tab', tabKey);
        } catch (_e) {}
        this.openPortalModal({
          title,
          icon,
          targetElId: 'tab6-misc-fun-section',
          expandIds: ['tab6-misc-fun-collapsible-body'],
          maxWidth: 'max-w-5xl',
          backLabel: 'Tri ân (6 Mục)',
          onBack: () => this.openMiscFun6CardsModal(),
          onOpen: () => {
            try {
              if (typeof NS.miscFunHub?.selectTab === 'function') {
                NS.miscFunHub.selectTab(tabKey);
              } else {
                NS.miscFunHub?.render?.();
              }
            } catch (_e) {}
          },
        });
      };
      return this.openNestedCardsModal({
        title: 'Tri ân những người ủng hộ web đời đầu (6 Mục)',
        icon: '🌟',
        subtitle: 'Tri ân những người bạn đồng hành từ ngày đầu cùng các góc kỷ niệm và tiện ích thú vị.',
        colsClass: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
        maxWidth: 'max-w-5xl',
        gridAtId: 'noir-miscfun-6cards-grid',
        cards: [
          {
            id: 'fun_sa_luoi',
            icon: '🎮',
            title: 'Mini-game SaLưới (1.600.000đ)',
            desc: 'Kẻ bao che đồng lõa — thử thách bấm tiền thú vị.',
            accent: 'rose',
            run: () => openFunTab('Mini-game SaLưới', '🎮', 'sa_luoi'),
          },
          {
            id: 'fun_bach_khoa',
            icon: '💻',
            title: 'Sinh Viên Bách Khoa 96+8',
            desc: 'Chuyện miệt mài viết code tới 2h sáng hàng ngày.',
            accent: 'sky',
            run: () => openFunTab('Sinh Viên Bách Khoa 96+8', '💻', 'bach_khoa'),
          },
          {
            id: 'fun_linh_vat',
            icon: '🐾',
            title: 'Linh Vật Thứ 2 Của Web',
            desc: 'Nhân vật đồng hành đặc biệt và định hướng trợ lý thứ 2.',
            accent: 'amber',
            run: () => openFunTab('Linh Vật Thứ 2', '🐾', 'linh_vat_2'),
          },
          {
            id: 'fun_dang_vien',
            icon: '🏛️',
            title: 'Gương Mẫu & Tranh Cử',
            desc: 'Góc giải trí hài hước của cộng đồng sáng tác.',
            accent: 'emerald',
            run: () => openFunTab('Gương Mẫu & Tranh Cử', '🏛️', 'dang_vien'),
          },
          {
            id: 'fun_fans',
            icon: '🌟',
            title: '6 Fan Hâm Mộ Đời Đầu',
            desc: 'Tri ân những người bạn ủng hộ tinh thần từ ngày đầu.',
            accent: 'fuchsia',
            run: () => openFunTab('Fan Hâm Mộ Đời Đầu', '🌟', 'fan_ham_mo'),
          },
          {
            id: 'fun_calc',
            icon: '🧮',
            title: 'Casio FX-570 & Đồ Thị',
            desc: 'Mở nhanh máy tính khoa học và vẽ đồ thị giải toán.',
            accent: 'violet',
            run: () => openFunTab('Casio FX-570 & Đồ Thị', '🧮', 'fx570_graph'),
          },
        ],
      });
    }

    /* ----- 6. ĐẦU TƯ HÔM NAY (6 PHÂN KHU) ----- */
    openInvest6CardsModal() {
      const openInvestTab = (tabKey) => {
        this.setReturnTarget('mod42', () => this.openInvest6CardsModal());
        if (typeof NS.marketAdvisor?.openFromAnywhere === 'function') {
          NS.marketAdvisor.openFromAnywhere();
        } else if (typeof NS.marketAdvisor?.openModal === 'function') {
          NS.marketAdvisor.openModal();
        } else {
          NS.worldClockStudio?.openModal?.('market');
        }
        this.clickDelayedSelector(`[data-inv-tab="${tabKey}"]`);
      };
      return this.openNestedCardsModal({
        title: 'Đầu Tư Hôm Nay (6 Phân Khu)',
        icon: '📈',
        subtitle: 'Chọn phân khu tài chính muốn xem ngay.',
        colsClass: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
        maxWidth: 'max-w-5xl',
        gridAtId: 'noir-invest-6cards-grid',
        cards: [
          { id: 'inv_overview', icon: '🧭', title: 'Tổng Quan & Cố Vấn AI', desc: 'Toàn cảnh thị trường hôm nay & nhận định chiến lược.', accent: 'emerald', run: () => openInvestTab('overview') },
          { id: 'inv_gold', icon: '🥇', title: 'Giá Vàng & Tỷ Giá', desc: 'Cập nhật vàng SJC, vàng nhẫn, vàng thế giới & USD.', accent: 'amber', run: () => openInvestTab('gold') },
          { id: 'inv_stock', icon: '📊', title: 'Chứng Khoán & Cổ Phiếu', desc: 'VN-Index, nhóm ngành dẫn dắt & chỉ số tài chính.', accent: 'sky', run: () => openInvestTab('stock') },
          { id: 'inv_re', icon: '🏠', title: 'Bất Động Sản', desc: 'Xu hướng khu vực, chu kỳ giá & lãi suất vay.', accent: 'rose', run: () => openInvestTab('realestate') },
          { id: 'inv_charts', icon: '📉', title: 'Biểu Đồ Phân Tích', desc: 'So sánh trực quan biến động các kênh đầu tư.', accent: 'indigo', run: () => openInvestTab('charts') },
          { id: 'inv_news', icon: '📰', title: 'Tin Tức Kinh Tế & Xuất PDF', desc: 'Điểm tin vĩ mô chọn lọc và xuất báo cáo PDF.', accent: 'teal', run: () => openInvestTab('news') },
        ],
      });
    }

    /* ----- 7. 20 PHÚT THÔNG THÁI (4 PHÂN KHU) ----- */
    openWisdom4CardsModal() {
      const openWisTab = (tabKey) => {
        this.setReturnTarget('mod42', () => this.openWisdom4CardsModal());
        if (typeof NS.twentyMinWisdom?.openFromAnywhere === 'function') {
          NS.twentyMinWisdom.openFromAnywhere();
        } else if (typeof NS.twentyMinWisdom?.openModal === 'function') {
          NS.twentyMinWisdom.openModal();
        } else {
          NS.worldClockStudio?.openModal?.('wisdom');
        }
        this.clickDelayedSelector(`[data-wis20-tab="${tabKey}"]`);
      };
      return this.openNestedCardsModal({
        title: '30 Phút Thông Thái (4 Phân Khu)',
        icon: '🧠',
        subtitle: 'Chọn chế độ đọc tin & nạp tri thức sâu mỗi ngày.',
        colsClass: 'grid-cols-1 sm:grid-cols-2',
        maxWidth: 'max-w-4xl',
        gridAtId: 'noir-wisdom-4cards-grid',
        cards: [
          { id: 'wis_briefing', icon: '✨', title: 'Bản Tin Tinh Gọn & Podcast', desc: 'Tổng hợp sâu sắc, rút ý cốt lõi & nghe giọng đọc.', accent: 'emerald', run: () => openWisTab('briefing') },
          { id: 'wis_clean', icon: '📰', title: 'Tin Sạch Theo Chủ Đề', desc: 'Lọc nhiễu rác, chia nhóm công nghệ, kinh tế & xã hội.', accent: 'sky', run: () => openWisTab('clean_news') },
          { id: 'wis_visuals', icon: '📊', title: 'Biểu Đồ & Trực Quan Hóa', desc: 'Sơ đồ xu hướng và xuất báo cáo PDF đọc chậm.', accent: 'violet', run: () => openWisTab('visuals') },
          { id: 'wis_raw', icon: '📥', title: 'Kho Nguồn Dữ Liệu Thô', desc: 'Xem nguồn gốc các bài viết & tự chọn bài phân tích.', accent: 'amber', run: () => openWisTab('raw') },
        ],
      });
    }

    /* ----- 8. HỌC NGOẠI NGỮ (4 PHÂN KHU) ----- */
    openLangLearning4CardsModal() {
      const openLangTab = (tabKey) => {
        if (typeof NS.langLearningStudio?.open === 'function') {
          NS.langLearningStudio.open();
        } else if (typeof NS.mod51?.open === 'function') {
          NS.mod51.open();
        }
        this.clickDelayedSelector(`[data-ll51-tab="${tabKey}"]`);
      };
      return this.openNestedCardsModal({
        title: 'Học Ngoại Ngữ — 6 Ngôn Ngữ (4 Phân Khu)',
        icon: '🎓',
        subtitle: 'Chọn kỹ năng bạn muốn luyện ngay.',
        colsClass: 'grid-cols-1 sm:grid-cols-2',
        maxWidth: 'max-w-4xl',
        gridAtId: 'noir-lang-4cards-grid',
        cards: [
          { id: 'll_vocab', icon: '📖', title: 'Từ Vựng & Phát Âm', desc: 'Tra từ theo ngữ cảnh, phiên âm chuẩn & đánh sao.', accent: 'sky', run: () => openLangTab('vocab') },
          { id: 'll_grammar', icon: '🧩', title: 'Ngữ Pháp & Mẫu Câu', desc: 'Cấu trúc câu thực tế và ví dụ song ngữ dễ nhớ.', accent: 'emerald', run: () => openLangTab('grammar') },
          { id: 'll_flash', icon: '🃏', title: 'Ôn Tập Flashcard (SRS)', desc: 'Thẻ ghi nhớ thông minh lặp lại ngắt quãng khoa học.', accent: 'amber', run: () => openLangTab('flashcards') },
          { id: 'll_export', icon: '📥', title: 'Xuất PDF & Bộ Thẻ In', desc: 'Xuất danh sách từ vựng & flashcard ra PDF tiện ôn.', accent: 'indigo', run: () => openLangTab('export') },
        ],
      });
    }

    /* ----- 9. DỊCH NGÔN NGỮ THÔNG MINH (3 CHẾ ĐỘ) ----- */
    openTranslator3CardsModal() {
      const openMode = (mode) => {
        if (typeof NS.smartTranslator?.open === 'function') {
          NS.smartTranslator.open(mode);
        } else if (typeof NS.mod53?.open === 'function') {
          NS.mod53.open(mode);
        }
      };
      return this.openNestedCardsModal({
        title: 'Dịch Ngôn Ngữ Thông Minh (3 Chế Độ)',
        icon: '🌐',
        subtitle: 'Chọn chế độ dịch phù hợp nhu cầu của bạn.',
        colsClass: 'grid-cols-1 sm:grid-cols-3',
        maxWidth: 'max-w-4xl',
        gridAtId: 'noir-translator-3cards-grid',
        cards: [
          { id: 'tr_instant', icon: '⚡', title: 'Dịch Nhanh Miễn Phí', desc: 'Dịch tức thì không cần khóa API, hỗ trợ nhiều ngôn ngữ.', accent: 'emerald', run: () => openMode('instant') },
          { id: 'tr_manual', icon: '📋', title: 'Dịch Văn Học Giữ Giọng Văn', desc: 'Tạo mẫu lệnh dịch giữ đúng xưng hô và sắc thái truyện.', accent: 'amber', run: () => openMode('manual_ai') },
          { id: 'tr_api', icon: '🤖', title: 'Dịch AI Ngữ Cảnh (API)', desc: 'Dịch tự động chuẩn ngữ cảnh bằng API Gemini.', accent: 'indigo', run: () => openMode('auto_api') },
        ],
      });
    }

    /* ----- 10. HƯỚNG DẪN A–Z & 55 MODULE (5 MỤC) ----- */
    openGuides4CardsModal() {
      return this.openNestedCardsModal({
        title: 'Hướng Dẫn A–Z & 55 Tiện Ích (5 Mục)',
        icon: '📚',
        subtitle: 'Chọn tài liệu hướng dẫn, chạy lại tour tham quan hoặc tra cứu nhanh.',
        colsClass: 'grid-cols-1 sm:grid-cols-2',
        maxWidth: 'max-w-4xl',
        gridAtId: 'noir-guides-4cards-grid',
        cards: [
          {
            id: 'gd_guided_tour',
            icon: '🧭',
            title: 'Tham Quan Trang Web (Tour 5 Bước)',
            desc: 'Đi vòng quanh 4 Cụm Lớn & các tính năng nổi bật có rọi sáng trực tiếp.',
            accent: 'teal',
            run: () => {
              this.showHome4Hubs({ skipSave: true });
              setTimeout(() => this.startFirstVisitGuidedTour({ force: true }), 120);
            },
          },
          {
            id: 'gd_video',
            icon: '🎬',
            title: 'Video Hướng Dẫn Có Phụ Đề',
            desc: 'Xem hướng dẫn trực quan từng bước sử dụng Studio.',
            accent: 'rose',
            run: () => {
              if (typeof NS.videoTutorial?.openModal === 'function') NS.videoTutorial.openModal();
              else document.getElementById('btn-s6-card-tutorial')?.click();
            },
          },
          {
            id: 'gd_ai_tips',
            icon: '🤖',
            title: 'Cẩm Nang Dùng AI & Mẹo Viết',
            desc: 'Cách dùng 5 chế độ AI, NotebookLM & chống quên cốt truyện.',
            accent: 'emerald',
            run: () =>
              this.openPortalModal({
                title: 'Cẩm Nang Dùng AI & Mẹo Viết',
                icon: '🤖',
                targetElId: 'tab6-v110-ai-guides-root',
                maxWidth: 'max-w-5xl',
                backLabel: 'Hướng Dẫn (5 Mục)',
                onBack: () => this.openGuides4CardsModal(),
              }),
          },
          {
            id: 'gd_55mod',
            icon: '📖',
            title: 'Bách Khoa Toàn Thư 55 Tiện Ích',
            desc: 'Tra cứu chi tiết công dụng & mở nhanh từng tính năng.',
            accent: 'sky',
            run: () =>
              this.openPortalModal({
                title: 'Bách Khoa Toàn Thư 55 Tiện Ích',
                icon: '📖',
                targetElId: 'tab6-mod31-feature-directory-root',
                maxWidth: 'max-w-5xl',
                backLabel: 'Hướng Dẫn (5 Mục)',
                onBack: () => this.openGuides4CardsModal(),
              }),
          },
          {
            id: 'gd_all',
            icon: '🗂️',
            title: 'Mở Toàn Bộ Trung Tâm Hướng Dẫn',
            desc: 'Xem gộp toàn bộ tài liệu và tra cứu trong 1 cửa sổ.',
            accent: 'amber',
            run: () =>
              this.openPortalModal({
                title: 'Hướng Dẫn A–Z & 55 Tiện Ích',
                icon: '📚',
                targetElId: 'tab6-acc-4-tutorial-encyclopedia',
                expandIds: ['tab6-acc-4-body'],
                maxWidth: 'max-w-5xl',
                backLabel: 'Hướng Dẫn (5 Mục)',
                onBack: () => this.openGuides4CardsModal(),
              }),
          },
        ],
      });
    }

    /* ----- 11. BÁC SĨ APP, RAM, THỐNG KÊ, BÁO LỖI & TÁC GIẢ (5 CÔNG CỤ) ----- */
    openSystemDiag5CardsModal() {
      return this.openNestedCardsModal({
        title: 'Bác Sĩ App, Tối Ưu Máy, Báo Lỗi & Tác Giả (5 Công Cụ)',
        icon: '🩺',
        subtitle: 'Chọn công cụ kiểm tra sức khỏe ứng dụng hoặc liên hệ tác giả.',
        colsClass: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
        maxWidth: 'max-w-5xl',
        gridAtId: 'noir-sysdiag-5cards-grid',
        cards: [
          {
            id: 'diag_autotester',
            icon: '🩺',
            title: 'Bác Sĩ App (Kiểm Tra Lỗi Tự Động)',
            desc: 'Tự quét và kiểm tra toàn diện ứng dụng hoàn toàn miễn phí.',
            accent: 'emerald',
            run: () => document.getElementById('btn-tab6-top-autotester')?.click(),
          },
          {
            id: 'diag_ram',
            icon: '⚡',
            title: 'Làm Mượt Máy & Tiết Kiệm Pin',
            desc: 'Theo dõi bộ nhớ, giải phóng tab nền và tối ưu mượt máy.',
            accent: 'cyan',
            run: () => {
              if (typeof NS.perfManager?.openPerfManagerPanel === 'function') {
                NS.perfManager.openPerfManagerPanel('perf');
              } else {
                this.openPortalModal({
                  title: 'Làm Mượt Máy & Tiết Kiệm Pin',
                  icon: '⚡',
                  targetElId: 'tab6-acc-perf-ram-manager',
                  expandIds: ['tab6-perf-ram-body'],
                  maxWidth: 'max-w-4xl',
                  backLabel: 'Bác Sĩ App (5 Mục)',
                  onBack: () => this.openSystemDiag5CardsModal(),
                });
              }
            },
          },
          {
            id: 'diag_traffic',
            icon: '📊',
            title: 'Thống Kê Lượt Truy Cập',
            desc: 'Xem thống kê hoạt động & số liệu phiên làm việc.',
            accent: 'sky',
            run: () =>
              this.openPortalModal({
                title: 'Thống Kê Lượt Truy Cập',
                icon: '📊',
                targetElId: 'tab6-mod44-traffic-host',
                maxWidth: 'max-w-3xl',
                backLabel: 'Bác Sĩ App (5 Mục)',
                onBack: () => this.openSystemDiag5CardsModal(),
              }),
          },
          {
            id: 'diag_bug',
            icon: '🐛',
            title: 'Báo Lỗi & Góp Ý Tác Giả',
            desc: 'Gửi mô tả lỗi, ảnh chụp hoặc ý tưởng tính năng mới.',
            accent: 'rose',
            run: () => document.getElementById('btn-tab6-top-bug-report')?.click(),
          },
          {
            id: 'diag_credits',
            icon: '☕',
            title: 'Tác Giả, Ghi Công & Ủng Hộ',
            desc: 'Thông tin tác giả Bi và mời ly cà phê ủng hộ dự án.',
            accent: 'amber',
            run: () => document.getElementById('btn-tab6-top-credits')?.click(),
          },
        ],
      });
    }

    /* ----- 12. GIỌNG ĐĂNG (4 PHÂN KHU · 100% OSS VIENEU-TTS + TD-PSOLA) ----- */
    openGiongDang4CardsModal() {
      const openTab = (tabId) => {
        if (typeof NS.giongDang?.openStudio === 'function') {
          NS.giongDang.openStudio(tabId);
        } else if (typeof NS.mod55?.openStudio === 'function') {
          NS.mod55.openStudio(tabId);
        }
      };
      return this.openNestedCardsModal({
        title: 'Giọng Đăng — Đọc Văn Bản & Podcast Bằng Giọng Của Bạn',
        icon: '🎙️',
        subtitle: 'Đọc văn bản và tạo Podcast đối thoại bằng chính giọng thật của bạn — tự nhiên, liền mạch, dễ dùng.',
        colsClass: 'grid-cols-1 sm:grid-cols-2',
        maxWidth: 'max-w-4xl',
        gridAtId: 'noir-giongdang-4cards-grid',
        cards: [
          {
            id: 'gd_voice_record',
            icon: '🎙️',
            title: '1. Hồ Sơ Giọng Thật (Host A & Host B)',
            desc: 'Thu mẫu giọng nói thật, nhập/xuất gói .zip & quản lý giọng người thứ 2.',
            accent: 'violet',
            run: () => openTab('record'),
          },
          {
            id: 'gd_voice_reader',
            icon: '📖',
            title: '2. Đọc Văn Bản & Tệp Bằng Giọng Bạn',
            desc: 'Đọc chương tiểu thuyết, Word/PDF/TXT, báo cáo Đầu Tư & Tin tức.',
            accent: 'emerald',
            run: () => openTab('reader'),
          },
          {
            id: 'gd_voice_podcast',
            icon: '🎧',
            title: '3. Podcast 2 Người Thật',
            desc: 'Tạo đối thoại sâu sắc bằng 2 giọng người thật (Host A + Host B).',
            accent: 'amber',
            run: () => openTab('podcast'),
          },
          {
            id: 'gd_voice_oss',
            icon: '⚙️',
            title: '4. Đọc Chất Lượng Cao Trên Máy Tính',
            desc: 'Tùy chọn nâng cao kết nối máy tính cá nhân qua Wi-Fi để tăng độ thật giọng đọc.',
            accent: 'cyan',
            run: () => openTab('gpu'),
          },
        ],
      });
    }

    bindHomeAndHubButtons() {
      // Event delegation bền bỉ cho 4 Ô Lớn trên Trang Chủ (tương thích 100% cảm ứng Mobile & Desktop)
      const homeScreen = document.getElementById('noir-home-4hubs-screen');
      if (homeScreen && !homeScreen.dataset.v187Delegated) {
        homeScreen.dataset.v187Delegated = '1';
        homeScreen.addEventListener('click', (ev) => {
          const btn = ev.target?.closest?.('[data-home-hub]');
          if (!btn) return;
          const hubId = btn.getAttribute('data-home-hub');
          if (hubId) this.openHub(hubId);
        });
      }

      document.getElementById('btn-close-subhub-to-home')?.addEventListener('click', () => {
        this.showHome4Hubs();
      });

      document.getElementById('btn-header-return-home-4hubs')?.addEventListener('click', () => {
        this.showHome4Hubs();
      });

      const rtBtn = document.getElementById('btn-header-realtime-5cards');
      if (rtBtn && !rtBtn.dataset.v187Bound) {
        rtBtn.dataset.v187Bound = '1';
        rtBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          this.openRealtime5CardsModal();
        });
      }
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

    /* ===================================================================== */
    /* 5. BỘ ĐẾM LẦN VÀO WEB, TOUR THAM QUAN LẦN ĐẦU & POPUP ỦNG HỘ 3 ĐK    */
    /*    (v189 — Chỉ hiện lần đầu tiên; Ủng hộ chỉ mở khi Đủ 3 điều kiện)  */
    /* ===================================================================== */
    recordVisitOncePerSession() {
      const VISIT_KEY = 'noir_v189_visit_count';
      const SESSION_KEY = 'noir_v189_session_counted';
      try {
        const alreadyCounted = globalScope.sessionStorage?.getItem?.(SESSION_KEY) === '1';
        let count = Number.parseInt(globalScope.localStorage?.getItem?.(VISIT_KEY) || '0', 10);
        if (!Number.isFinite(count) || count < 0) count = 0;
        if (!alreadyCounted) {
          count += 1;
          globalScope.localStorage?.setItem?.(VISIT_KEY, String(count));
          globalScope.sessionStorage?.setItem?.(SESSION_KEY, '1');
        }
        this._visitCount = Math.max(1, count);
        return this._visitCount;
      } catch (_eV) {
        this._visitCount = this._visitCount || 1;
        return this._visitCount;
      }
    }

    getVisitCount() {
      if (Number.isFinite(this._visitCount) && this._visitCount >= 1) return this._visitCount;
      try {
        const stored = Number.parseInt(globalScope.localStorage?.getItem?.('noir_v189_visit_count') || '0', 10);
        if (Number.isFinite(stored) && stored >= 1) return stored;
      } catch (_e) {}
      return 1;
    }

    getFirstVisitTourSteps() {
      return [
        {
          id: 'step_welcome',
          targetSelector: '#noir-home-4hubs-screen',
          icon: '✨',
          title: 'Chào mừng bạn lần đầu đến Web Viết Tiểu Thuyết Của Bi!',
          desc: 'Đây là chuyến tham quan nhanh 5 bước (chỉ hiện duy nhất lần đầu vào trang) giúp bạn nắm trọn toàn bộ 4 Cụm chức năng lớn của Studio.',
          bullets: [
            'Toàn bộ 55+ công cụ được xếp gọn vào 4 Cụm Card Grid cực dễ tìm trên cả Điện thoại & PC.',
            'Hỗ trợ 6 ngôn ngữ (Việt · Anh · Trung Giản/Phồn · Hàn · Nhật) và tự lưu 3 tầng an toàn.',
            'Bạn có thể bấm nút Xem Video Hướng Dẫn bất kỳ lúc nào nếu muốn xem minh họa chi tiết.',
          ],
        },
        {
          id: 'step_header_realtime',
          targetSelector: '#s14-master-top-nav',
          icon: '⚡',
          title: 'Thanh Đầu Trang, Lưu 3 Tầng & Chức Năng Thời Gian Thực',
          desc: 'Chạm vào khung xanh góc trên trái để xem sức khỏe lưu tự động và mở nhanh 5 công cụ thời gian thực (Múi giờ, Thời tiết, Báo thức, Đầu tư, 30 Phút Thông Thái).',
          bullets: [
            'Nút 🌐 đổi ngay 6 ngôn ngữ toàn giao diện mà giữ nguyên 100% nội dung truyện của bạn.',
            'Nút Aa đổi cỡ chữ toàn web, nút 🛠️ mở nhanh các tiện ích hệ thống.',
          ],
        },
        {
          id: 'step_hub_writing',
          targetSelector: '[data-home-hub="WRITING"]',
          icon: '✍️',
          title: 'Cụm 1: Viết Tiểu Thuyết & AI Studio',
          desc: 'Chọn giữa Viết Tập Trung siêu gọn (không xao nhãng) hoặc Viết Chi Tiết đầy đủ 4 Tab (Bàn Viết · Quản Lý Chương · AI 5 Chế Độ · Sổ Cốt Truyện).',
          bullets: [
            'Tích hợp xuất sách Word .DOCX / PDF / EPUB, so sánh sửa bài kiểu Google Docs & tìm lại chi tiết truyện cũ cực nhanh.',
          ],
        },
        {
          id: 'step_hub_ent_learn',
          targetSelector: '[data-home-hub="ENTERTAINMENT"]',
          icon: '🎵',
          title: 'Cụm 2 & Cụm 3: Giải Trí, Học Tập & Thế Giới Xung Quanh',
          desc: 'Vừa sáng tác vừa nghe YouTube không quảng cáo (hỗ trợ phát nền & xoay ngang/dọc Mobile), Nhạc nền, 30 Phút Thông Thái, Học Ngoại Ngữ 6 thứ tiếng & Dịch văn học.',
          bullets: [
            'Cụm 3 còn có Đầu Tư Hôm Nay 6 biểu đồ, Thời Tiết trực quan & Máy tính khoa học Casio fx-570.',
          ],
        },
        {
          id: 'step_hub_work_system',
          targetSelector: '[data-home-hub="WORK_SYSTEM"]',
          icon: '🧰',
          title: 'Cụm 4: Bộ Công Cụ Tiện Ích (Giọng Đăng, Chép Tay, PDF & Tối Ưu Máy)',
          desc: 'Kho công cụ làm việc miễn phí 100% xử lý trực tiếp trên máy bạn.',
          bullets: [
            '🎙️ Giọng Đăng (tạo giọng đọc từ chính giọng nói của bạn, lưu tệp .zip, đọc văn bản & Podcast).',
            '✍️ ĐăngLườiChépTay (biến chữ đánh máy thành bài viết tay tự nhiên trên nhiều loại giấy vở).',
            '📕 ĐăngLovePDF (50 công cụ xử lý PDF) · 🛡️ ĐăngScammer · 📦 Kho công cụ chạy ngoại tuyến!',
          ],
        },
      ];
    }

    _clearTourSpotlight() {
      document.querySelectorAll('.noir-v189-tour-spotlight-active').forEach((el) => {
        el.classList.remove('noir-v189-tour-spotlight-active');
      });
    }

    startFirstVisitGuidedTour(options = {}) {
      if (typeof document === 'undefined') return false;
      const force = Boolean(options.force);
      const DONE_KEY = 'noir_v189_first_visit_tour_done';
      if (!force) {
        if (globalScope.__AUTOTESTER_RUNNING__) return false;
        if (this.getVisitCount() > 1) return false;
        try {
          if (globalScope.localStorage?.getItem?.(DONE_KEY) === '1') return false;
        } catch (_eLs) {}
      }

      // Đánh dấu đã hiện ngay lập tức để từ lần thứ 2 truy cập trở đi không bao giờ hiện lại!
      try {
        globalScope.localStorage?.setItem?.(DONE_KEY, '1');
      } catch (_eSet) {}

      if (!document.getElementById('noir-v189-tour-style')) {
        const st = document.createElement('style');
        st.id = 'noir-v189-tour-style';
        st.textContent = `
          .noir-v189-tour-spotlight-active {
            position: relative !important;
            z-index: 2147483188 !important;
            outline: 3px solid rgba(52, 211, 153, 0.95) !important;
            outline-offset: 4px !important;
            box-shadow: 0 0 0 6px rgba(16, 185, 129, 0.25), 0 0 28px rgba(52, 211, 153, 0.55) !important;
            border-radius: 18px !important;
            transition: outline 0.25s ease, box-shadow 0.25s ease;
          }
        `;
        document.head.appendChild(st);
      }

      const steps = this.getFirstVisitTourSteps();
      let stepIdx = 0;

      document.getElementById('modal-noir-v189-first-visit-tour')?.remove();
      const modal = document.createElement('div');
      modal.id = 'modal-noir-v189-first-visit-tour';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('data-at-id', 'noir-v189-first-visit-tour');
      modal.className =
        'fixed inset-0 z-[2147483180] bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-5 overflow-y-auto';
      modal.style.backgroundColor = 'rgba(2, 6, 12, 0.88)';
      modal.style.backdropFilter = 'blur(6px)';
      modal.style.fontFamily =
        '"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif';

      const closeTour = () => {
        this._clearTourSpotlight();
        modal.remove();
        document.removeEventListener('keydown', onEsc);
      };
      const onEsc = (ev) => {
        if (ev.key === 'Escape') closeTour();
      };
      document.addEventListener('keydown', onEsc);

      const renderStep = () => {
        const st = steps[stepIdx] || steps[0];
        this._clearTourSpotlight();
        if (st.targetSelector) {
          const targetEl = document.querySelector(st.targetSelector);
          if (targetEl && !targetEl.classList.contains('hidden')) {
            targetEl.classList.add('noir-v189-tour-spotlight-active');
            try {
              targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            } catch (_eSc) {}
          }
        }

        const dotsHtml = steps
          .map(
            (_s, idx) =>
              `<span class="h-2 rounded-full transition-all ${idx === stepIdx ? 'w-6 bg-emerald-400' : 'w-2 bg-zinc-600'}"></span>`
          )
          .join('');
        const bulletsHtml = (st.bullets || [])
          .map((b) => `<li class="flex items-start gap-2 text-zinc-100"><span class="text-emerald-400 font-bold shrink-0">•</span><span>${escHtml(tr(b))}</span></li>`)
          .join('');
        const isLast = stepIdx >= steps.length - 1;

        modal.innerHTML = `
          <div id="noir-v189-first-visit-tour-card" class="my-auto w-full max-w-lg rounded-3xl border-2 border-emerald-400 bg-zinc-950 shadow-2xl p-4 sm:p-5 space-y-3.5 text-left" style="background-color:#0b0f17;color:#f4f4f5;box-shadow:0 24px 68px rgba(0,0,0,0.95),0 0 0 1px rgba(52,211,153,0.45);">
            <div class="flex items-start justify-between gap-2 border-b border-zinc-800 pb-3">
              <div class="min-w-0 flex-1 space-y-1.5">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="px-2.5 py-0.5 rounded-full bg-emerald-950 border border-emerald-400/70 text-[11px] font-bold text-emerald-200" style="background-color:#064e3b;">
                    🧭 ${escHtml(tr('Tham Quan Lần Đầu'))} · ${stepIdx + 1}/${steps.length}
                  </span>
                </div>
                <h3 class="text-sm sm:text-base font-bold text-white leading-snug flex items-center gap-1.5">
                  <span class="text-lg shrink-0">${st.icon}</span>
                  <span>${escHtml(tr(st.title))}</span>
                </h3>
              </div>
              <button
                type="button"
                id="btn-v189-tour-skip"
                data-at-id="btn-v189-tour-skip"
                class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer shadow"
              >
                ✕ ${escHtml(tr('Bỏ qua'))}
              </button>
            </div>

            <p class="text-xs sm:text-[13px] text-zinc-100 font-medium leading-relaxed">${escHtml(tr(st.desc))}</p>

            <ul class="space-y-2 text-xs text-zinc-100 bg-zinc-900 border border-zinc-700 rounded-2xl p-3.5" style="background-color:#151c28;">
              ${bulletsHtml}
            </ul>

            <div class="flex items-center justify-between gap-2 pt-1 flex-wrap">
              <div class="flex items-center gap-1.5">${dotsHtml}</div>
              <div class="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  id="btn-v189-tour-watch-video"
                  class="px-3 py-2 min-h-[38px] rounded-xl border border-amber-400/70 bg-amber-950 hover:bg-amber-900 text-amber-200 font-bold text-xs cursor-pointer"
                  style="background-color:#451a03;"
                >
                  🎬 ${escHtml(tr('Video Hướng Dẫn'))}
                </button>
                ${
                  stepIdx > 0
                    ? `<button type="button" id="btn-v189-tour-prev" class="px-3 py-2 min-h-[38px] rounded-xl border border-zinc-600 bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs cursor-pointer">← ${escHtml(tr('Trước'))}</button>`
                    : ''
                }
                <button
                  type="button"
                  id="btn-v189-tour-next"
                  data-at-id="btn-v189-tour-next"
                  class="px-4 py-2 min-h-[38px] rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-bold text-xs shadow cursor-pointer"
                >
                  ${isLast ? `✨ ${escHtml(tr('Bắt đầu khám phá!'))}` : `${escHtml(tr('Tiếp theo'))} →`}
                </button>
              </div>
            </div>
          </div>
        `;

        modal.querySelector('#btn-v189-tour-skip')?.addEventListener('click', closeTour);
        modal.querySelector('#btn-v189-tour-prev')?.addEventListener('click', () => {
          if (stepIdx > 0) {
            stepIdx -= 1;
            renderStep();
          }
        });
        modal.querySelector('#btn-v189-tour-next')?.addEventListener('click', () => {
          if (stepIdx < steps.length - 1) {
            stepIdx += 1;
            renderStep();
          } else {
            closeTour();
          }
        });
        modal.querySelector('#btn-v189-tour-watch-video')?.addEventListener('click', () => {
          closeTour();
          if (typeof NS.videoTutorial?.openModal === 'function') {
            NS.videoTutorial.openModal();
          } else {
            document.getElementById('btn-s6-card-tutorial')?.click();
          }
        });

        if (NS.i18n?.currentLang && NS.i18n.currentLang !== 'vi') {
          NS.i18n.translateElement?.(modal);
        }
      };

      modal.addEventListener('click', (ev) => {
        if (ev.target === modal) closeTour();
      });

      document.body.appendChild(modal);
      renderStep();
      NS.modalStack?.bringToFront?.(modal);
      return true;
    }

    initFirstVisitSupportPopupGuard(options = {}) {
      if (this._supportGuardInitialized || typeof document === 'undefined') return this.getFirstVisitSupportState();
      this._supportGuardInitialized = true;

      const SHOWN_KEY = 'noir_v189_support_popup_shown';
      const requiredSeconds = Number(options.requiredSeconds) > 0 ? Number(options.requiredSeconds) : 300; // 5 phút = 300 giây

      const alreadyShown = (() => {
        try {
          return globalScope.localStorage?.getItem?.(SHOWN_KEY) === '1';
        } catch (_e) {
          return false;
        }
      })();
      const isFirstVisit = this.getVisitCount() === 1;

      this._supportGuardState = {
        isFirstVisit,
        alreadyShown,
        requiredSeconds,
        activeSeconds: 0,
        armedForNextClick: false,
        triggered: false,
      };

      // Điều kiện 1: CHỈ kích hoạt cho người dùng lần đầu tiên & chưa từng hiện popup này
      if (!isFirstVisit || alreadyShown) {
        return this._supportGuardState;
      }

      const armNextClickListener = () => {
        if (this._supportGuardState.armedForNextClick || this._supportGuardState.triggered) return;
        this._supportGuardState.armedForNextClick = true;

        // Điều kiện 3: Sau đủ 5 phút, PHẢI chờ người dùng click/chạm thêm 1 thao tác nữa mới mở Popup!
        const onNextUserClick = () => {
          if (this._supportGuardState.triggered) return;
          if (globalScope.__AUTOTESTER_RUNNING__) return;
          // Đảm bảo vẫn đủ cả 3 điều kiện tại thời điểm click
          if (
            !this._supportGuardState.isFirstVisit ||
            this._supportGuardState.alreadyShown ||
            this._supportGuardState.activeSeconds < this._supportGuardState.requiredSeconds
          ) {
            return;
          }
          document.removeEventListener('click', onNextUserClick, true);
          this._supportGuardState.triggered = true;
          this._supportGuardState.alreadyShown = true;
          try {
            globalScope.localStorage?.setItem?.(SHOWN_KEY, '1');
          } catch (_eSet) {}

          setTimeout(() => {
            if (typeof NS.authorCredits?.openFirstVisitSupportPopup === 'function') {
              NS.authorCredits.openFirstVisitSupportPopup();
            } else {
              NS.authorCredits?.openVietQrDonateModal?.();
            }
          }, 120);
        };

        this._supportNextClickHandler = onNextUserClick;
        document.addEventListener('click', onNextUserClick, true);
      };

      // Điều kiện 2: Đếm thời gian sử dụng chủ động chạm mốc 5 phút (300 giây)
      this._supportTimerId = setInterval(() => {
        if (this._supportGuardState.triggered) {
          clearInterval(this._supportTimerId);
          this._supportTimerId = null;
          return;
        }
        if (document.hidden || globalScope.__AUTOTESTER_RUNNING__) return;
        this._supportGuardState.activeSeconds += 1;
        if (this._supportGuardState.activeSeconds >= this._supportGuardState.requiredSeconds) {
          clearInterval(this._supportTimerId);
          this._supportTimerId = null;
          armNextClickListener();
        }
      }, 1000);

      this._armSupportNextClick = armNextClickListener;
      return this._supportGuardState;
    }

    getFirstVisitSupportState() {
      return this._supportGuardState ? { ...this._supportGuardState } : null;
    }

    bindBootActivation() {
      this.showHome4Hubs({ skipSave: true });
      const onUnlocked = () => {
        const visitCount = this.recordVisitOncePerSession();
        setTimeout(() => {
          this.restoreSavedViewState();
          // Chỉ bật Tour Tham Quan Lần Đầu và Bộ Đếm 3 Điều Kiện Ủng Hộ đúng ở lần đầu tiên vào trang
          if (visitCount === 1) {
            setTimeout(() => {
              this.startFirstVisitGuidedTour({ force: false });
            }, 420);
            this.initFirstVisitSupportPopupGuard();
          }
        }, 180);
      };
      NS.bus?.on?.('gate:unlocked', onUnlocked);
      NS.eventBus?.on?.('gate:unlocked', onUnlocked);

      // v199: Khi người dùng đổi ngôn ngữ, tự động cập nhật lại Sub-Hub / Home 4 Cụm nếu đang hiển thị
      let lastI18nRefreshLang = '';
      const onLangChanged = (ev) => {
        const nextLang = ev?.detail?.lang || ev?.lang || NS.i18n?.getLanguage?.() || 'vi';
        if (nextLang === lastI18nRefreshLang) return;
        lastI18nRefreshLang = nextLang;
        try {
          if (this.viewMode === 'SUBHUB' && this.activeHubId && typeof this.openSubHub === 'function') {
            this.openSubHub(this.activeHubId, { skipSave: true });
          } else if (this.viewMode === 'HOME' && typeof this.renderHome4HubsCards === 'function') {
            this.renderHome4HubsCards();
          }
        } catch (_eHubLang) {}
      };
      globalScope.addEventListener?.('noir:i18n:changed', onLangChanged);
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
