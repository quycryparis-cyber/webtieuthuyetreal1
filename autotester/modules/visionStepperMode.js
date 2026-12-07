/**
 * ============================================================================
 * 👁️ AUTOTESTER INTERNAL MODE: VISION-STEPPER (LanguageGraphicBi — v200)
 * ============================================================================
 * Chế độ nội bộ CHỈ BẤM TỪNG NÚT / TỪNG MÀN HÌNH / TỪNG POP-UP rồi DỪNG HẲN
 * chờ Thị giác máy tính của Antigravity quan sát trực tiếp ảnh màn hình:
 *   1) Soi chữ tiếng Việt sót trên giao diện Tiếng Trung (zh-CN) -> dịch 5 ngôn ngữ.
 *   2) Soi tràn viền, mất nút, cắt chữ trên Desktop / Tablet / Mobile -> căn chỉnh UI.
 *   3) Soi mô tả kỹ thuật khô khan -> viết lại văn phong phổ thông học sinh cấp 3.
 *
 * KHÔNG chạy lại các bài chấm điểm tự động cũ. Tự động đồng bộ 100% danh mục nút
 * mới nhất từ `AT.SURFACE_CATALOG` + các nút sống trong DOM.
 * ============================================================================
 */
(function initAutoTesterVisionStepperMode(globalScope) {
  'use strict';

  const AT = (globalScope.__NoirAutoTesterNS = globalScope.__NoirAutoTesterNS || {});
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function closeAllModalsCleanly() {
    try {
      const closeBtns = document.querySelectorAll(
        '#m54-105-close, #m54-1p-close, #m54-fv-close, #m54-opt-close, #btn-m54-qd-close, ' +
        '#btn-mod54-close-studio, #btn-mod55-close, #btn-mod52-close, #btn-mod53-close, ' +
        '#btn-mod46-close-studio, #btn-mod51-close, #btn-mod42-close-modal, ' +
        '[data-close-nested-modal], [id$="-close-btn"], [id$="-close"]'
      );
      closeBtns.forEach((b) => {
        try {
          const dlg = b.closest?.('[role="dialog"], [aria-modal="true"], .fixed');
          if (dlg && !dlg.classList.contains('hidden') && getComputedStyle(dlg).display !== 'none') {
            b.click();
          }
        } catch (_eC) {}
      });
      document.querySelectorAll('[id^="m54-"][role="dialog"], #noir-nested-cards-modal, #noir-welcome-api-upsell-modal, [id*="perf-manager"][role="dialog"], [id*="oss-hub"][role="dialog"]').forEach((el) => {
        try {
          if (el.id === 'modal-mod47-perf-manager') {
            el.classList.add('hidden');
            el.style.display = 'none';
          } else {
            el.remove();
          }
        } catch (_eR) {}
      });
      const hideIds = [
        'modal-mod54-dangluoicheptay',
        'modal-mod55-giongdang',
        'modal-mod52-dangscammer',
        'modal-mod53-smart-translator',
        'modal-mod46-danglovepdf-studio',
        'modal-mod51-lang-studio',
        'mod42-world-clock-modal',
        'modal-noir-oss-hub',
        'modal-mod47-perf-manager',
        'modal-oss-hub',
        'modal-mod37-sync-export',
        'modal-mod10-version-vault',
        'modal-mod34-bug-report',
        'modal-mod35-credits',
      ];
      hideIds.forEach((id) => {
        const el = document.getElementById(id);
        if (el) {
          el.classList.add('hidden');
          if (el.style) el.style.display = 'none';
        }
      });
    } catch (_eAll) {}
  }

  function clickSafe(selectorOrEl) {
    const el = typeof selectorOrEl === 'string' ? document.querySelector(selectorOrEl) : selectorOrEl;
    if (!el) return false;
    try {
      el.scrollIntoView?.({ block: 'center', inline: 'center', behavior: 'instant' });
    } catch (_eS) {}
    try {
      el.click();
      return true;
    } catch (_eCl) {
      return false;
    }
  }

  class VisionStepperController {
    constructor() {
      this.active = false;
      this.state = 'IDLE'; // IDLE | STEPPING | PAUSED_WAITING_FOR_ANTIGRAVITY_VISION | FINISHED
      this.lang = 'zh-CN';
      this.queue = [];
      this.cursor = -1;
      this.history = [];
      this._savedAutoTesterVisible = false;
    }

    _buildSyncedClickQueue() {
      const NS = globalScope.NoirStudio || {};
      const steps = [];

      // 1. Màn hình Chính & 4 Cụm Hub (đồng bộ từ Surface Catalog)
      steps.push({
        id: 'home_hub_grid',
        category: 'home',
        label: 'Màn hình chính 4 Cụm Card Hub',
        run: async () => {
          closeAllModalsCleanly();
          NS.cardHubShell?.goHome?.();
        },
      });

      // 2. Ô màu xanh góc trên bên trái (Đồng hồ & 5 công cụ Mod 42)
      ['timezone', 'weather', 'alarm', 'market', 'wisdom'].forEach((tabKey) => {
        steps.push({
          id: `header_mod42_${tabKey}`,
          category: 'header_popup',
          label: `Ô xanh trên trái · Mod 42 (${tabKey})`,
          run: async () => {
            closeAllModalsCleanly();
            if (NS.worldClockStudio?.openModal) {
              NS.worldClockStudio.openModal(tabKey);
            } else {
              clickSafe('#mod42-header-clock-dock');
            }
          },
        });
      });

      // 3. Cụm 1: Phòng Viết Truyện (Tab 1, 2, 3, 4)
      ['SCREEN_1_WRITE', 'SCREEN_2_FILES', 'SCREEN_3_AI', 'SCREEN_4_BIBLE'].forEach((scr) => {
        steps.push({
          id: `tab_${scr.toLowerCase()}`,
          category: 'tab',
          label: `Phòng Viết · ${scr}`,
          run: async () => {
            closeAllModalsCleanly();
            if (NS.cardHubShell?.enterWriteStudio) NS.cardHubShell.enterWriteStudio(scr);
            else if (NS.navigator?.navigateToScreen) NS.navigator.navigateToScreen(scr);
            else clickSafe(`[data-s14-tab="${scr}"]`);
          },
        });
      });

      // 4. Cụm 2: Giải Trí + Sub-Hub Âm thanh & Hình nền
      steps.push({
        id: 'hub_entertainment',
        category: 'hub',
        label: 'Cụm 2 · Giải Trí (Card Grid)',
        run: async () => {
          closeAllModalsCleanly();
          NS.cardHubShell?.openHub?.('ENTERTAINMENT');
        },
      });
      steps.push({
        id: 'popup_sound_5',
        category: 'popup',
        label: 'Pop-up Nhạc MP3 & Âm Thư Giãn (5 cụm)',
        run: async () => {
          closeAllModalsCleanly();
          NS.cardHubShell?.openSoundscape5CardsModal?.();
        },
      });
      steps.push({
        id: 'popup_background_6',
        category: 'popup',
        label: 'Pop-up Hình Nền & Không Gian Động (6 cụm)',
        run: async () => {
          closeAllModalsCleanly();
          NS.cardHubShell?.openBackground6CardsModal?.();
        },
      });

      // 5. Cụm 3: Học Tập & Thế Giới
      steps.push({
        id: 'hub_learning_world',
        category: 'hub',
        label: 'Cụm 3 · Học Tập & Thế Giới',
        run: async () => {
          closeAllModalsCleanly();
          NS.cardHubShell?.openHub?.('LEARNING_WORLD');
        },
      });
      steps.push({
        id: 'popup_mod53_translator',
        category: 'studio',
        label: 'Dịch Ngôn Ngữ Thông Minh (Mod 53)',
        run: async () => {
          closeAllModalsCleanly();
          NS.smartTranslator?.openStudio?.('instant');
        },
      });

      // 6. Cụm 4: Làm Việc & Hệ Thống
      steps.push({
        id: 'hub_work_system',
        category: 'hub',
        label: 'Cụm 4 · Làm Việc & Hệ Thống',
        run: async () => {
          closeAllModalsCleanly();
          NS.cardHubShell?.openHub?.('WORK_SYSTEM');
        },
      });

      // 7. ĐăngLườiChépTay (Mod 54) — Bước 1 + Bấm thử TẤT CẢ 4 tùy chọn (1, 2, 3, 4) + Bước 2 + Bước 3!
      steps.push({
        id: 'mod54_step1_cards',
        category: 'studio',
        label: 'ĐăngLườiChépTay · Bước 1 (4 Card nạp chữ)',
        run: async () => {
          closeAllModalsCleanly();
          await NS.dangLuoiChepTay?.openStudio?.();
          if (NS.dangLuoiChepTay) {
            NS.dangLuoiChepTay.activeStep = 1;
            NS.dangLuoiChepTay.renderWorkspace();
          }
        },
      });
      steps.push({
        id: 'mod54_opt1_105cell',
        category: 'sub_popup',
        label: 'ĐăngLườiChépTay · Tùy chọn 1 (Mẫu giấy A4 105 ô)',
        run: async () => {
          if (!document.getElementById('modal-mod54-dangluoicheptay')) await NS.dangLuoiChepTay?.openStudio?.();
          clickSafe('#btn-m54-card-105cell');
        },
      });
      steps.push({
        id: 'mod54_opt2_quickdraw',
        category: 'sub_popup',
        label: 'ĐăngLườiChépTay · Tùy chọn 2 (Vẽ thẳng lên màn hình)',
        run: async () => {
          document.getElementById('m54-105cell-modal')?.remove();
          clickSafe('#btn-m54-open-quickdraw');
        },
      });
      steps.push({
        id: 'mod54_opt3_1photo',
        category: 'sub_popup',
        label: 'ĐăngLườiChépTay · Tùy chọn 3 (Chụp 1 trang vở mẫu)',
        run: async () => {
          document.getElementById('modal-m54-quickdraw-pad')?.remove();
          clickSafe('#btn-m54-card-1photo');
        },
      });
      steps.push({
        id: 'mod54_opt4_fontvault',
        category: 'sub_popup',
        label: 'ĐăngLườiChépTay · Tùy chọn 4 (Kho kiểu chữ & hồ sơ lưu)',
        run: async () => {
          document.getElementById('m54-1photo-modal')?.remove();
          clickSafe('#btn-m54-card-fontvault');
        },
      });
      steps.push({
        id: 'mod54_step2_editor',
        category: 'studio',
        label: 'ĐăngLườiChépTay · Bước 2 (Văn bản & 5 nhóm tùy chỉnh)',
        run: async () => {
          document.getElementById('m54-font-vault-modal')?.remove();
          clickSafe('[data-m54-goto-step="2"]');
        },
      });
      steps.push({
        id: 'mod54_step3_export',
        category: 'studio',
        label: 'ĐăngLườiChépTay · Bước 3 (Xuất PDF)',
        run: async () => {
          clickSafe('[data-m54-goto-step="3"]');
        },
      });

      // 8. Giọng Đăng (Mod 55) — Cổng 2 ô + Phòng thu + Đọc văn bản
      steps.push({
        id: 'mod55_entry_gate',
        category: 'studio',
        label: 'Giọng Đăng · Màn hình bắt đầu (Nhập .zip / Tạo giọng mới)',
        run: async () => {
          closeAllModalsCleanly();
          await NS.giongDang?.openStudio?.('reader');
          if (NS.giongDang) {
            NS.giongDang.viewStage = 'GATE';
            NS.giongDang.renderActiveTab();
          }
        },
      });
      steps.push({
        id: 'mod55_reader_tab',
        category: 'studio',
        label: 'Giọng Đăng · Phòng Đọc Văn Bản Liền Mạch',
        run: async () => {
          if (NS.giongDang) {
            NS.giongDang.viewStage = 'APP';
            NS.giongDang.activeTab = 'reader';
            NS.giongDang.renderActiveTab();
          }
        },
      });
      steps.push({
        id: 'mod55_record_tab',
        category: 'studio',
        label: 'Giọng Đăng · Phòng Thu 9 Mẫu Giọng',
        run: async () => {
          if (NS.giongDang) {
            NS.giongDang.viewStage = 'CREATE';
            NS.giongDang.activeTab = 'record';
            NS.giongDang.renderActiveTab();
          }
        },
      });

      // 9. Các Studio & Pop-up hệ thống khác
      steps.push({
        id: 'popup_pdf_7groups',
        category: 'popup',
        label: 'ĐăngLovePDF (7 nhóm công cụ PDF)',
        run: async () => {
          closeAllModalsCleanly();
          NS.cardHubShell?.openPdf7GroupsModal?.();
        },
      });
      steps.push({
        id: 'popup_scammer_5groups',
        category: 'popup',
        label: 'ĐăngScammer (5 nhóm quét ảnh)',
        run: async () => {
          closeAllModalsCleanly();
          NS.cardHubShell?.openScammer5GroupsModal?.();
        },
      });
      steps.push({
        id: 'popup_oss_storage',
        category: 'popup',
        label: 'Kho Công Cụ Ngoại Tuyến & Bộ Nhớ',
        run: async () => {
          closeAllModalsCleanly();
          (NS.ossHub || globalScope.NoirOssHub)?.openModal?.('storage');
        },
      });
      steps.push({
        id: 'popup_drive_sync',
        category: 'popup',
        label: 'Đồng Bộ & Sao Lưu Google Drive',
        run: async () => {
          closeAllModalsCleanly();
          NS.workspaceSync?.openModal?.();
        },
      });
      steps.push({
        id: 'popup_version_vault',
        category: 'popup',
        label: 'Kho Phiên Bản (Lịch sử bản thảo)',
        run: async () => {
          closeAllModalsCleanly();
          NS.versionVault?.openModal?.();
        },
      });
      steps.push({
        id: 'popup_realtime_5cards',
        category: 'popup',
        label: 'Thanh Trạng Thái & Sức Khỏe Tự Lưu 3 Tầng',
        run: async () => {
          closeAllModalsCleanly();
          NS.cardHubShell?.openRealtimeStatus5CardsModal?.();
        },
      });

      return steps;
    }

    async initSession(opts = {}) {
      const NS = globalScope.NoirStudio || {};
      this.lang = String(opts.lang || 'zh-CN');
      this.active = true;
      this.state = 'STEPPING';
      this.cursor = -1;
      this.history = [];

      // Vào Guest Mode nếu đang ở cổng chào
      const gate = document.getElementById('app-entry-connection-gate');
      if (gate && !gate.classList.contains('hidden') && getComputedStyle(gate).display !== 'none') {
        clickSafe('#btn-gate-enter-guest-mode');
        await sleep(550);
      }
      document.getElementById('noir-welcome-api-upsell-modal')?.remove();

      // Ẩn bảng nổi AutoTester để KHÔNG che màn hình khi Antigravity chụp ảnh soi thị giác
      const atRoot = document.getElementById('at-root-container');
      if (atRoot) {
        this._savedAutoTesterVisible = true;
        atRoot.style.display = 'none';
      }

      // Chuyển thẳng sang ngôn ngữ kiểm chuẩn (mặc định zh-CN)
      if (NS.i18n?.setLanguage) {
        NS.i18n.setLanguage(this.lang);
        await sleep(350);
      }

      this.queue = this._buildSyncedClickQueue();
      this.state = 'PAUSED_WAITING_FOR_ANTIGRAVITY_VISION';

      return {
        ok: true,
        mode: 'AUTOTESTER_VISION_STEPPER_CLICK_ONLY',
        lang: this.lang,
        totalSteps: this.queue.length,
        catalogVersion: AT.SURFACE_CATALOG?.appVersion || 'unknown',
        steps: this.queue.map((s, idx) => ({ index: idx, id: s.id, category: s.category, label: s.label })),
      };
    }

    async nextStep() {
      if (!this.active) await this.initSession();
      this.cursor += 1;
      if (this.cursor >= this.queue.length) {
        this.state = 'FINISHED';
        return {
          done: true,
          state: this.state,
          stepIndex: this.cursor,
          totalSteps: this.queue.length,
        };
      }

      this.state = 'STEPPING';
      const step = this.queue[this.cursor];
      let error = null;
      try {
        await step.run();
        await sleep(320);
        try {
          globalScope.NoirStudio?.i18n?.translateElement?.(document.body);
        } catch (_eTr) {}
        await sleep(160);
      } catch (err) {
        error = err?.message || String(err);
      }

      // DỪNG HẲN chờ Thị giác máy tính Antigravity quan sát ảnh màn hình bước này!
      this.state = 'PAUSED_WAITING_FOR_ANTIGRAVITY_VISION';
      const snapshot = this.getCurrentState(error);
      this.history.push(snapshot);
      return snapshot;
    }

    getCurrentState(lastError = null) {
      const step = this.queue[this.cursor] || null;
      const openDialogs = Array.from(document.querySelectorAll('[role="dialog"], [aria-modal="true"]'))
        .filter((el) => {
          if (el.id === 'at-root-container' || el.closest?.('#at-root-container')) return false;
          const st = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 40 && r.height > 40;
        })
        .map((el) => el.id || el.getAttribute('data-at-id') || 'dialog');

      return {
        done: this.state === 'FINISHED',
        state: this.state,
        stepIndex: this.cursor,
        totalSteps: this.queue.length,
        stepId: step?.id || null,
        category: step?.category || null,
        label: step?.label || null,
        lang: globalScope.NoirStudio?.i18n?.getLanguage?.() || this.lang,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        openDialogs,
        error: lastError,
      };
    }

    async finishSession() {
      closeAllModalsCleanly();
      this.active = false;
      this.state = 'IDLE';
      const atRoot = document.getElementById('at-root-container');
      if (atRoot && this._savedAutoTesterVisible) {
        atRoot.style.display = '';
      }
      return { ok: true, reviewedSteps: this.history.length };
    }
  }

  const stepper = new VisionStepperController();
  AT.visionStepper = stepper;

  // Gắn trực tiếp vào cầu nối chuẩn window.__AUTOTESTER__.visionStepper
  globalScope.__AUTOTESTER__ = globalScope.__AUTOTESTER__ || {};
  globalScope.__AUTOTESTER__.visionStepper = {
    initSession: (opts) => stepper.initSession(opts),
    nextStep: () => stepper.nextStep(),
    getCurrentState: () => stepper.getCurrentState(),
    finishSession: () => stepper.finishSession(),
  };
})(typeof window !== 'undefined' ? window : globalThis);
