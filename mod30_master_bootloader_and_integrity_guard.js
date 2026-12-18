/**
 * ============================================================================
 * NOIR STUDIO v38.0 — MODULE 30: BỘ KHỞI ĐỘNG TỔNG THỂ (MASTER BOOTLOADER),
 * ĐIỀU PHỐI THỨ TỰ KHỞI TẠO 30 MODULE & KIỂM ĐỊNH TOÀN VẸN HỆ THỐNG
 * ============================================================================
 * Nhiệm vụ:
 *  - Đảm bảo toàn bộ 30 module (mod01 -> mod30) được nạp và kích hoạt đúng
 *    thứ tự phụ thuộc bất đồng bộ (Storage -> Chapters -> AutoSave/Versions ->
 *    RAG/Bible/Scene -> Prompts/Router/AI -> Tab 3/Mode 5 -> Exporter/Chat/Nav).
 *  - Kết nối chuẩn xác các nút bấm cầu nối còn thiếu giữa HTML và các Engine
 *    bằng NS.bindOnce để KHÔNG BAO GIỜ tạo listener trùng lặp hay nút chết.
 *  - Đăng ký Service Worker PWA (sw.js) an toàn dưới HTTP/HTTPS, theo dõi
 *    toàn vẹn DOM và cung cấp NS.runIntegrityAudit() chuẩn đoán toàn hệ thống.
 * ============================================================================
 */
(function initMod30MasterBootloader(globalScope) {
  'use strict';

  const NS = (globalScope.NoirStudio = globalScope.NoirStudio || {});

  /**
   * Danh mục kiểm tra 30 module bắt buộc & ánh xạ tên biến trên window.NoirStudio.
   */
  const THIRTY_MODULES_CONTRACT_REGISTRY = Object.freeze([
    { index: 1, key: 'mod01', file: 'mod01_core_kernel_and_event_bus.js', nsProp: 'constants', label: 'Hạt nhân Core & Event Bus' },
    { index: 2, key: 'mod02', file: 'mod02_gemini_models_catalog_and_router_config.js', nsProp: 'models', label: 'Danh mục Mô hình Gemini & Phân luồng' },
    { index: 3, key: 'mod03', file: 'mod03_humanized_ui_toast_and_vn_nlp_utils.js', nsProp: 'uiUtils', label: 'UI Thông báo Tiếng Việt & Bộ NLP' },
    { index: 4, key: 'mod04', file: 'mod04_indexeddb_storage_and_emergency_vault.js', nsProp: 'idb', label: 'Kho IndexedDB & Két sắt Khẩn cấp' },
    { index: 5, key: 'mod05', file: 'mod05_local_filesystem_and_folder_sync.js', nsProp: 'fsEngine', label: 'Đồng bộ Thư mục Ổ cứng Máy tính' },
    { index: 6, key: 'mod06', file: 'mod06_document_importer_docx_pdf_txt.js', nsProp: 'docParser', label: 'Bộ Nhập Tệp DOCX / PDF / TXT / MD' },
    { index: 7, key: 'mod07', file: 'mod07_bm25_local_rag_memory_engine.js', nsProp: 'rag', label: 'Động cơ Ký ức Cục bộ BM25 (0 Token)' },
    { index: 8, key: 'mod08', file: 'mod08_chapter_tree_and_bidirectional_approval.js', nsProp: 'chapterManager', label: 'Quản lý Cây Chương & Duyệt 2 Chiều' },
    { index: 9, key: 'mod09', file: 'mod09_three_tier_autosave_and_undo_stack.js', nsProp: 'autoSaver', label: 'Tự động Lưu 3 Tầng & Hoàn tác Sâu' },
    { index: 10, key: 'mod10', file: 'mod10_version_time_machine_and_live_preview.js', nsProp: 'versionVault', label: 'Kho Phiên Bản Time-Machine & Preview' },
    { index: 11, key: 'mod11', file: 'mod11_google_docs_ai_diff_review_engine.js', nsProp: 'aiDiff', label: 'Soát Màu Đề Xuất AI Kiểu Google Docs' },
    { index: 12, key: 'mod12', file: 'mod12_story_bible_and_lore_matrix_engine.js', nsProp: 'storyBible', label: 'Trung Tâm Story Bible & Ma Trận Lore' },
    { index: 13, key: 'mod13', file: 'mod13_scene_transition_and_pov_builder.js', nsProp: 'sceneBuilder', label: 'Mốc Chuyển Phân Cảnh & Góc Nhìn POV' },
    { index: 14, key: 'mod14', file: 'mod14_five_modes_system_prompts_studio.js', nsProp: 'sysPrompts', label: 'Cấu Hình Prompt Hệ Thống 5 Chế Độ' },
    { index: 15, key: 'mod15', file: 'mod15_api_key_vault_and_zero_congestion_client.js', nsProp: 'geminiRouter', label: 'Két Sắt API Key & Router Chống Nghẽn' },
    { index: 16, key: 'mod16', file: 'mod16_master_prompt_synthesizer_two_step.js', nsProp: 'promptSynthesizer', label: 'Tổng Hợp Prompt Tổng 2 Bước Chính Thức' },
    { index: 17, key: 'mod17', file: 'mod17_tab3_five_modes_output_controller.js', nsProp: 'tab3Controller', label: 'Điều Khiển Cửa Sổ Đầu Ra Tab 3 (5 Chế Độ)' },
    { index: 18, key: 'mod18', file: 'mod18_mode5_plot_diagram_and_timeline_studio.js', nsProp: 'mode5Studio', label: 'Chế Độ 5 Vẽ Biểu Đồ Cốt Truyện SVG' },
    { index: 19, key: 'mod19', file: 'mod19_smart_approval_and_bible_extractor.js', nsProp: 'approvalExtractor', label: 'Duyệt Chương Thông Minh & Trích Xuất Bible' },
    { index: 20, key: 'mod20', file: 'mod20_bidirectional_pomodoro_sync_engine.js', nsProp: 'pomodoro', label: 'Đồng Hồ Pomodoro Đồng Bộ 2 Chiều' },
    { index: 21, key: 'mod21', file: 'mod21_mp3_ab_loop_and_webaudio_soundscape.js', nsProp: 'audioStudio', label: 'Trình Phát MP3 Lặp A-B & Âm Thanh' },
    { index: 22, key: 'mod22', file: 'mod22_typography_and_60fps_ambient_canvas.js', nsProp: 'ambience', label: 'Kiểu Chữ Trang Sách & Hiệu Ứng Nền 60FPS' },
    { index: 23, key: 'mod23', file: 'mod23_dialogue_normalizer_and_vn_editor_tools.js', nsProp: 'editorTools', label: 'Chuẩn Hóa Thoại & Công Cụ Soạn Thảo' },
    { index: 24, key: 'mod24', file: 'mod24_cliche_scanner_and_pacing_heatmap.js', nsProp: 'clicheScanner', label: 'Quét Sáo Ngữ AI & Bản Đồ Nhịp Văn' },
    { index: 25, key: 'mod25', file: 'mod25_webnovel_secret_features_and_lore_whisper.js', nsProp: 'webNovelFeatures', label: 'Tính Năng Ngầm WebNovel & Ngũ Quan' },
    { index: 26, key: 'mod26', file: 'mod26_pdf_docx_epub_custom_book_exporter.js', nsProp: 'exporter', label: 'Xuất Sách PDF Chọn Font/Size, DOCX, EPUB' },
    { index: 27, key: 'mod27', file: 'mod27_mascot_bi_so_8_and_dual_chat_assistant.js', nsProp: 'mascotAndChat', label: 'Linh Vật Viên Bi Số 8 & Chat Gemini' },
    { index: 28, key: 'mod28', file: 'mod28_animated_video_tutorial_with_subtitles.js', nsProp: 'tutorialAndChangelog', label: 'Video Hướng Dẫn Có Phụ Đề & Cẩm Nang A-Z' },
    { index: 29, key: 'mod29', file: 'mod29_responsive_mobile_pwa_and_six_screens_nav.js', nsProp: 'navigator', label: 'Điều Hướng 6 Màn Hình & Responsive Mobile' },
    { index: 30, key: 'mod30', file: 'mod30_master_bootloader_and_integrity_guard.js', nsProp: 'bootloader', label: 'Bộ Khởi Động Tổng Thể & Kiểm Định Hệ Thống' },
    { index: 31, key: 'mod31', file: 'mod31_full_feature_directory_and_inspector.js', nsProp: 'featureDirectory', label: 'Thư Viện Toàn Bộ Tính Năng Website & Điều Hướng Nhanh' },
    { index: 32, key: 'mod32', file: 'mod32_ambient_backdrop_engine_and_argon_bridge.js', nsProp: 'argonAndStageEngine', label: 'Sân Khấu Hình Nền Đa Tầng & Cầu Nối Gemini Argon 4' },
    { index: 33, key: 'mod33', file: 'mod33_unified_connection_guard_and_live_voice_studio.js', nsProp: 'connectionAndVoiceStudio', label: 'Bảo Chứng API/Thư Mục/Pro-Ultra, Giọng Neural VI/EN & Video DOM Thật' },
    { index: 34, key: 'mod34', file: 'mod34_bug_report_and_doc_relay.js', nsProp: 'bugReport', label: 'Báo Lỗi Từ Người Dùng Tab 6, Lọc Bí Mật & Chuyển Tiếp Kín' },
    { index: 35, key: 'mod35', file: 'mod35_author_credits_and_social_hub.js', nsProp: 'authorCredits', label: 'Author Credits Cuộn Tự Động (Mai Hải Đăng) & Liên Hệ Tác Giả' },
    { index: 36, key: 'mod36', file: 'mod36_zero_reload_save_shield_and_integrity_guard.js', nsProp: 'zeroReloadShield', label: 'Khiên Chống Reload Đột Ngột Khi Gõ/Backspace/Backup & Giữ Con Trỏ' },
    { index: 37, key: 'mod37', file: 'mod37_workspace_export_and_gdrive_sync.js', nsProp: 'workspaceSync', label: 'Xuất Kết Quả Làm Việc (.ZIP), Nhập Lại & Đồng Bộ Google Drive' },
    { index: 38, key: 'mod38', file: 'mod38_local_compute_and_tab5_attendance.js', nsProp: 'localComputeAndAttendance', label: 'Điểm Danh Tab 5, Modal Đầu Trang Tab 6 & Xưởng Tài Liệu Cục Bộ (0 Upload)' },
    { index: 39, key: 'mod39', file: 'mod39_youtube_adfree_player_and_background.js', nsProp: 'youtubeStudio', label: 'Trình Xem YouTube Privacy-Enhanced (Full/Lặp A-B/Tốc Độ) & Tìm Trong Khung Tab 5' },
    { index: 40, key: 'mod40', file: 'mod40_youtube_motion_background_engine.js', nsProp: 'youtubeMotionBg', label: 'Động Cơ Nền Video Chuyển Động YouTube 16:9 Tự Động Ưu Tiên (Mờ/Sáng/Tối/Kính Mờ)' },
    { index: 41, key: 'mod41', file: 'mod41_guest_demo_sandbox_mode.js', nsProp: 'guestMode', label: 'Chế Độ Dùng Thử Guest Mode (Không Cần API/Thư Mục & Mô Phỏng 5 Chế Độ)' },
    { index: 42, key: 'mod42', file: 'mod42_world_clock_weather_and_alarm.js', nsProp: 'worldClockStudio', label: 'Khung Giờ Quốc Tế, Định Dạng Ngày Giờ, Thời Tiết & Báo Thức (MP3 / Hệ Thống)' },
    { index: 43, key: 'mod43', file: 'mod43_realtime_weather_sky_engine.js', nsProp: 'weatherSkyEngine', label: 'Động Cơ Thời Tiết Thời Gian Thực & Nền Bầu Trời 60FPS (6 Khung Giờ × 28 WMO)' },
    { index: 44, key: 'mod44', file: 'mod44_site_traffic_analytics_box.js', nsProp: 'siteTrafficAnalytics', label: 'Ô Thống Kê Người Đang Truy Cập & Lượt Truy Cập (Ngày / Tuần / Tháng / Năm / Lịch Sử)' },
    { index: 45, key: 'mod45', file: 'mod45_scientific_fx570_and_desmos_graphing_calc.js', nsProp: 'fx570GraphCalc', label: 'Máy Tính Khoa Học Casio fx-570VN PLUS & Đồ Thị Hàm Số Kiểu Desmos (100% Cục Bộ)' },
  ]);

  /**
   * Danh sách các phần tử DOM cốt lõi bắt buộc phải hiện diện trong file HTML thống nhất.
   */
  const CRITICAL_DOM_INVENTORY_IDS = Object.freeze([
    'desktop-six-tabs-nav',
    'mobile-bottom-nav',
    'left-sidebar-pane',
    'center-editor-pane',
    'pane-left-beats',
    'pane-right-manuscript',
    'right-bible-pane',
    's14-screen-5-ambience',
    's14-screen-6-system',
    'textarea-chapter-content',
    'input-chapter-title',
    'quick-chapter-switcher',
    'chapter-tree-container',
    'rag-search-input',
    'btn-rag-search',
    'rag-search-results',
    's20-quad-tab-selector',
    's20-quad-output-textarea',
    'btn-open-fullscreen-ai-command',
    'modal-fullscreen-ai-command',
    's18-fullscreen-prompt-textarea',
    'btn-run-master-prompt-synthesis',
    'modal-confirm-synthesized-prompt',
    'textarea-synthesized-master-prompt',
    'confirm-modal-model-select',
    'confirm-model-lite-warning',
    'btn-execute-official-novel-prompt',
    'btn-approve-chapter',
    'modal-approve-chapter-smart',
    'ai-diff-review-toolbar',
    'ai-diff-review-surface',
    'version-history-list-container',
    'version-preview-content-box',
    'modal-fullscreen-version-preview',
    'modal-s6-custom-exporter',
    'export-pdf-font-family',
    'export-pdf-font-size',
    'modal-api-key-vault',
    'modal-tutorial-changelog-az',
    'modal-sensory-and-author-notes',
    'tab6-workspace-export-root',
    'tab6-mod31-feature-directory-root',
    'modal-free-gemini-chat',
    's15-floating-pomodoro-pill',
    's14-panel-pomodoro-box',
  ]);

  /**
   * Bộ đăng ký và giám sát Service Worker PWA (sw.js) an toàn không báo lỗi khi mở bằng file://.
   */
  class ServiceWorkerRegistrationCoordinator {
    constructor(swPath = './sw.js') {
      this.swPath = swPath;
      this.status = 'IDLE';
      this.registration = null;
      this.lastErrorMessage = '';
    }

    async registerSafely() {
      if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
        this.status = 'UNSUPPORTED';
        return { registered: false, status: this.status };
      }
      // v229 (Đợt B — Chặn bẫy SW nuốt Native Bridge trên Android/iOS Capacitor):
      // Bỏ qua đăng ký SW & chủ động unregister mọi SW cũ để WebView luôn giữ sống window.Capacitor.Plugins.Filesystem!
      if (typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.()) {
        try {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all((regs || []).map((r) => r.unregister().catch(() => false)));
        } catch (_eUnreg) {}
        this.status = 'SKIPPED_CAPACITOR_NATIVE';
        return { registered: false, status: this.status };
      }
      const protocol = typeof location !== 'undefined' ? location.protocol : '';
      if (protocol !== 'https:' && protocol !== 'http:') {
        this.status = 'SKIPPED_LOCAL_FILE_PROTOCOL';
        return { registered: false, status: this.status };
      }
      try {
        const reg = await navigator.serviceWorker.register(this.swPath, { updateViaCache: 'none' });
        try { reg.update().catch(() => {}); } catch (_eUpd) {}
        this.registration = reg;
        this.status = 'REGISTERED';
        return { registered: true, status: this.status, scope: reg.scope };
      } catch (err) {
        this.status = 'REGISTER_FAILED';
        this.lastErrorMessage = err?.message || String(err);
        return { registered: false, status: this.status, error: this.lastErrorMessage };
      }
    }

    getSummary() {
      return {
        status: this.status,
        scope: this.registration?.scope || '',
        lastErrorMessage: this.lastErrorMessage,
      };
    }
  }

  /**
   * Nhật ký trình tự khởi động đo hiệu năng từng bước khởi tạo module (ms).
   */
  class BootSequenceTelemetryLedger {
    constructor() {
      this.bootStartedAt = Date.now();
      this.bootFinishedAt = null;
      this.steps = [];
    }

    recordStep(stepId, outcome, durationMs, detail = '') {
      this.steps.push({
        stepId,
        outcome,
        durationMs: Math.round(durationMs),
        detail: String(detail || ''),
        timestamp: Date.now(),
      });
    }

    markBootCompleted() {
      this.bootFinishedAt = Date.now();
    }

    getTotalBootMs() {
      const end = this.bootFinishedAt || Date.now();
      return Math.max(0, end - this.bootStartedAt);
    }

    getSummaryReport() {
      const failures = this.steps.filter((s) => s.outcome === 'ERROR');
      return {
        totalBootMs: this.getTotalBootMs(),
        stepCount: this.steps.length,
        errorCount: failures.length,
        failures,
        steps: this.steps.slice(),
      };
    }
  }

  /**
   * Cầu nối sự kiện trung tâm gắn kết an toàn (chỉ gắn 1 lần bằng NS.bindOnce) mọi nút bấm HTML
   * sang các Engine chuyên biệt, loại bỏ hoàn toàn tình trạng nút chết hay gắn trùng listener.
   */
  class CrossModuleActionBridgeBinder {
    constructor() {
      this.boundKeys = new Set();
      this.ragDebounceTimer = null;
      this.ragRebuildTimer = null;
    }

    bindClickSafe(elementOrId, bindKey, handler) {
      if (typeof document === 'undefined') return false;
      const el =
        typeof elementOrId === 'string'
          ? document.getElementById(elementOrId)
          : elementOrId;
      if (!el) return false;
      if (typeof NS.bindOnce === 'function') {
        NS.bindOnce(el, 'click', handler, bindKey);
      } else {
        if (el.dataset[bindKey] === '1') return false;
        el.dataset[bindKey] = '1';
        el.addEventListener('click', handler);
      }
      this.boundKeys.add(bindKey);
      return true;
    }

    bindEventSafe(elementOrId, eventName, bindKey, handler) {
      if (typeof document === 'undefined') return false;
      const el =
        typeof elementOrId === 'string'
          ? document.getElementById(elementOrId)
          : elementOrId;
      if (!el) return false;
      if (typeof NS.bindOnce === 'function') {
        NS.bindOnce(el, eventName, handler, bindKey);
      } else {
        const attrKey = `${bindKey}_${eventName}`;
        if (el.dataset[attrKey] === '1') return false;
        el.dataset[attrKey] = '1';
        el.addEventListener(eventName, handler);
      }
      this.boundKeys.add(`${bindKey}:${eventName}`);
      return true;
    }

    bindAllMissingBridges() {
      this.bindAiCommandAndConfirmWorkflow();
      this.bindTab2ImportAndRagSearch();
      this.bindExporterAndBackupButtons();
      this.bindMascotAndFreeChatButtons();
      this.bindHeaderUtilityAndReactiveRagSync();
      return {
        boundCount: this.boundKeys.size,
        keys: Array.from(this.boundKeys),
      };
    }

    openAiCommandCenterModal() {
      const modal = document.getElementById('modal-fullscreen-ai-command');
      if (!modal) return false;

      NS.geminiRouter?.populateAllModelDropdowns?.();
      NS.geminiRouter?.syncThinkingLevelControlsDOM?.();
      NS.geminiRouter?.quotaTracker?.renderRealtimeQuotaWidget?.();
      NS.sceneBuilder?.liveBadgeBridge?.refreshAllCommandBadges?.();

      if (
        NS.geminiRouter?.isCurrentKeyFlashLiteVerified?.() &&
        (NS.geminiRouter?.liveProbe?.lastLiveModels?.length || 0) === 0 &&
        typeof NS.geminiRouter?.liveProbe?.probeKeyAndFetchLiveModels === 'function'
      ) {
        Promise.resolve(NS.geminiRouter.liveProbe.probeKeyAndFetchLiveModels()).catch(() => {});
      }

      const promptBox = document.getElementById('s18-fullscreen-prompt-textarea');
      if (promptBox) {
        if (!promptBox.value && typeof NS.promptSynthesizer?.getResolvedUserCommand === 'function') {
          const restored = NS.promptSynthesizer.getResolvedUserCommand();
          if (restored) promptBox.value = restored;
        }
        NS.promptSynthesizer?.updatePromptCounterUI?.(promptBox.value || '');
      }
      if (typeof NS.promptSynthesizer?.bindMode2GuidanceAndSwitchLinks === 'function') {
        NS.promptSynthesizer.bindMode2GuidanceAndSwitchLinks();
      }
      if (typeof NS.promptSynthesizer?.refreshCommandModeUX === 'function') {
        NS.promptSynthesizer.refreshCommandModeUX();
      }

      modal.classList.remove('hidden');
      if (NS.modalStack?.register) {
        NS.modalStack.register('modal-fullscreen-ai-command', () => this.closeAiCommandCenterModal());
      }
      if (promptBox && typeof promptBox.focus === 'function') {
        setTimeout(() => promptBox.focus(), 40);
      }
      return true;
    }

    closeAiCommandCenterModal() {
      const modal = document.getElementById('modal-fullscreen-ai-command');
      if (modal) modal.classList.add('hidden');
      NS.modalStack?.unregister?.('modal-fullscreen-ai-command');
    }

    closeConfirmSynthesizedModal() {
      const modal = document.getElementById('modal-confirm-synthesized-prompt');
      if (modal) modal.classList.add('hidden');
      NS.modalStack?.unregister?.('modal-confirm-synthesized-prompt');
    }

    bindAiCommandAndConfirmWorkflow() {
      this.bindClickSafe('btn-open-fullscreen-ai-command', 'mod30OpenAiCmd', () => {
        this.openAiCommandCenterModal();
      });

      this.bindClickSafe('btn-tab1-quick-ai-open', 'mod30Tab1OpenAiCmd', () => {
        this.openAiCommandCenterModal();
      });

      this.bindClickSafe('btn-close-fullscreen-ai-command', 'mod30CloseAiCmd', () => {
        this.closeAiCommandCenterModal();
      });

      this.bindClickSafe('btn-cmd-open-bible-drawer', 'mod30JumpBibleFromCmd', () => {
        this.closeAiCommandCenterModal();
        NS.navigator?.navigateToScreen?.('SCREEN_4_BIBLE');
      });

      this.bindClickSafe('btn-run-master-prompt-synthesis', 'mod30RunStep1Synth', async () => {
        if (typeof NS.promptSynthesizer?.runStep1MasterSynthesis === 'function') {
          await NS.promptSynthesizer.runStep1MasterSynthesis();
          NS.promptSynthesizer?.ensureStep2EnhancementsMounted?.();
        } else {
          NS.uiUtils?.showToast?.('Bộ tổng hợp Prompt 2 bước đang khởi tạo, vui lòng thử lại sau giây lát.', 'warning');
        }
      });

      this.bindClickSafe('btn-close-confirm-synthesized', 'mod30CloseConfirmModal', () => {
        this.closeConfirmSynthesizedModal();
      });

      this.bindClickSafe('btn-back-to-command-modal', 'mod30BackToCmdModal', () => {
        this.closeConfirmSynthesizedModal();
        const origin = NS.promptSynthesizer?._pendingModalReviewContext?.origin;
        if (origin !== 'TAB3_MODE5') {
          this.openAiCommandCenterModal();
        }
      });

      this.bindClickSafe('btn-execute-official-novel-prompt', 'mod30RunStep2Execute', async () => {
        if (typeof NS.promptSynthesizer?.executeStep2OfficialNovelPrompt === 'function') {
          await NS.promptSynthesizer.executeStep2OfficialNovelPrompt();
        }
      });

      this.bindClickSafe('btn-preview-context-package', 'mod30PreviewCtxPkg', () => {
        const previewText =
          typeof NS.promptSynthesizer?.buildMasterSynthesizedPrompt === 'function'
            ? NS.promptSynthesizer.buildMasterSynthesizedPrompt()
            : '';
        const livePkg = NS.packageInspector?.buildLiveContextPackageSummary?.() || null;
        if (!previewText && !livePkg) {
          NS.uiUtils?.showToast?.('Chưa có dữ liệu ngữ cảnh để xem trước.', 'info');
          return;
        }
        const combinedText =
          previewText ||
          [
            `=== MÔ HÌNH HIỆN TẠI: ${livePkg.selectedModelId || 'gemini-3.8-flash'} ===`,
            livePkg.renderedBible ? `\n[STORY BIBLE]\n${livePkg.renderedBible}` : '',
            livePkg.charactersText ? `\n[NHÂN VẬT]\n${livePkg.charactersText}` : '',
            livePkg.markersText ? `\n[MỐC CẢNH]\n${livePkg.markersText}` : '',
          ]
            .filter(Boolean)
            .join('\n');
        const synthBox = document.getElementById('textarea-synthesized-master-prompt');
        if (synthBox) {
          synthBox.value = combinedText;
        }
        const statsEl = document.getElementById('synthesized-prompt-stats');
        if (statsEl) {
          const words =
            NS.uiUtils?.countVietnameseWords?.(combinedText) ||
            combinedText.split(/\s+/).filter(Boolean).length;
          const fmtNum = (n) => (NS.i18n?.formatNumber ? NS.i18n.formatNumber(n) : Number(n || 0).toLocaleString('vi-VN'));
          const trText = (s) => (NS.i18n?.translateText ? NS.i18n.translateText(String(s || '')) : String(s || ''));
          statsEl.textContent = trText(`${fmtNum(words)} từ đã liên kết (~${fmtNum(Math.round(words * 1.45))} tokens)`);
        }
        NS.promptSynthesizer?.updateStep2ModelAdvisoryUI?.(
          NS.geminiRouter?.selectedModelId || 'gemini-3.8-flash'
        );
        document.getElementById('modal-confirm-synthesized-prompt')?.classList.remove('hidden');
      });
    }

    bindTab2ImportAndRagSearch() {
      const fileInput = document.getElementById('file-upload-input');

      this.bindClickSafe('btn-import-files', 'mod30TriggerImportPicker', () => {
        if (fileInput) {
          fileInput.click();
        }
      });

      if (fileInput) {
        this.bindEventSafe(fileInput, 'change', 'mod30HandleFileImportChange', async (ev) => {
          const files = ev?.target?.files;
          if (!files || files.length === 0) return;
          try {
            if (typeof NS.docParser?.importMultipleFilesToChapters === 'function') {
              NS.uiUtils?.showBlockingLoader?.(
                '📥 Đang Đọc & Tách Chương Tài Liệu...',
                `Đang xử lý ${files.length} tệp tài liệu bạn vừa chọn...`
              );
              await NS.docParser.importMultipleFilesToChapters(files);
              const chaps = NS.chapterManager?.chapters || [];
              NS.rag?.rebuildIndexFromChapters?.(chaps);
              NS.chapterManager?.renderChapterTreeAndQuickSwitcher?.();
              NS.uiUtils?.hideBlockingLoader?.();
              NS.uiUtils?.showToast?.(
                `Đã xử lý xong ${files.length} tệp tài liệu vào Kho Chương.`,
                'success'
              );
            }
          } catch (err) {
            NS.uiUtils?.hideBlockingLoader?.();
            NS.uiUtils?.showToast?.(
              `Không thể đọc tệp vừa chọn: ${err?.message || err}`,
              'error'
            );
          } finally {
            fileInput.value = '';
          }
        });
      }

      const ragInput = document.getElementById('rag-search-input');
      const runRagSearch = () => {
        const q = ragInput?.value || '';
        NS.rag?.renderSearchResultsUI?.(q);
        // Bảo đảm bấm nhanh thẻ gợi ý trong kết quả cũng điền đúng vào #rag-search-input
        const box = document.getElementById('rag-search-results');
        if (box) {
          box.querySelectorAll('[data-rag-quick-chip]').forEach((chip) => {
            if (chip.dataset.mod30ChipSynced === '1') return;
            chip.dataset.mod30ChipSynced = '1';
            chip.addEventListener('click', () => {
              if (ragInput) ragInput.value = chip.getAttribute('data-rag-quick-chip') || '';
            });
          });
        }
      };

      this.bindClickSafe('btn-rag-search', 'mod30RunRagSearchClick', runRagSearch);

      if (ragInput) {
        this.bindEventSafe(ragInput, 'input', 'mod30RunRagSearchInput', () => {
          clearTimeout(this.ragDebounceTimer);
          this.ragDebounceTimer = setTimeout(runRagSearch, 180);
        });
        this.bindEventSafe(ragInput, 'keydown', 'mod30RunRagSearchEnter', (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            clearTimeout(this.ragDebounceTimer);
            runRagSearch();
          }
        });
      }
    }

    bindExporterAndBackupButtons() {
      const openExportModal = () => {
        if (typeof NS.exporter?.openModal === 'function') {
          NS.exporter.openModal();
        }
      };

      this.bindClickSafe('btn-s6-open-custom-export', 'mod30OpenCustomExportTop', openExportModal);
      this.bindClickSafe('btn-s6-card-export', 'mod30OpenCustomExportCard', openExportModal);

      this.bindClickSafe('btn-s6-open-connection-gate', 'mod30OpenConnGate', () => {
        NS.connectionGate?.openGateManual?.();
      });

      this.bindClickSafe('btn-export-workspace-json', 'mod30ExportWorkspaceJson', () => {
        if (typeof NS.exporter?.exportWorkspaceJsonBackup === 'function') {
          NS.exporter.exportWorkspaceJsonBackup();
        } else if (typeof NS.emergencyVault?.exportFullBackupFile === 'function') {
          NS.emergencyVault.exportFullBackupFile();
        }
      });

      this.bindClickSafe('btn-s6-card-share-bundle', 'mod30ShareBundleCard', () => {
        if (typeof NS.exporter?.exportShareBundle === 'function') {
          NS.exporter.exportShareBundle();
        }
      });

      this.bindClickSafe('btn-export-pdf-now', 'mod30ExportPdfNow', () => {
        NS.exporter?.exportPdf?.();
      });
      this.bindClickSafe('btn-export-docx-now', 'mod30ExportDocxNow', () => {
        NS.exporter?.exportDocx?.();
      });
      this.bindClickSafe('btn-export-txt-now', 'mod30ExportTxtNow', () => {
        NS.exporter?.exportTxt?.();
      });
      this.bindClickSafe('btn-close-exporter-modal', 'mod30CloseExporterModal', () => {
        NS.exporter?.closeModal?.();
      });
    }

    bindMascotAndFreeChatButtons() {
      const openChat = () => {
        NS.mascotAndChat?.openChatModal?.();
      };
      const closeChat = () => {
        NS.mascotAndChat?.closeChatModal?.();
      };

      this.bindClickSafe('btn-open-free-gemini-chat', 'mod30OpenFreeChatTab3', openChat);
      this.bindClickSafe('btn-s11-open-bi-hub', 'mod30OpenFreeChatMascot', openChat);
      this.bindClickSafe('btn-close-free-chat', 'mod30CloseFreeChatModal', closeChat);
    }

    bindHeaderUtilityAndReactiveRagSync() {
      this.bindClickSafe('brand-autosave-pill', 'mod30BrandAutosavePill', () => {
        const chapsCount = NS.chapterManager?.chapters?.length || 0;
        const versCount = NS.versionVault?.versions?.length || 0;
        NS.uiUtils?.showToast?.(
          `Lưu 3 tầng đang hoạt động (${chapsCount} chương • ${versCount} phiên bản Time-Machine).`,
          'info'
        );
      });

      // Tự động cập nhật lại chỉ mục tìm kiếm BM25 khi có chương mới hoặc chốt duyệt
      if (NS.bus?.on && !this.boundKeys.has('mod30RagBusSync')) {
        this.boundKeys.add('mod30RagBusSync');
        const evts = NS.constants?.EVENTS || {};
        const triggerRebuild = () => {
          clearTimeout(this.ragRebuildTimer);
          this.ragRebuildTimer = setTimeout(() => {
            const chapters = NS.chapterManager?.chapters || [];
            NS.rag?.rebuildIndexFromChapters?.(chapters);
          }, 350);
        };
        if (evts.CHAPTER_CREATED) NS.bus.on(evts.CHAPTER_CREATED, triggerRebuild);
        if (evts.CHAPTER_APPROVED) NS.bus.on(evts.CHAPTER_APPROVED, triggerRebuild);
        if (evts.CHAPTER_DELETED) NS.bus.on(evts.CHAPTER_DELETED, triggerRebuild);
      }
    }
  }

  /**
   * Trình kiểm định toàn vẹn 30 module, kiểm tra DOM và phát hiện xung đột/trùng lặp sự kiện.
   */
  class SystemIntegrityAuditorEngine {
    inspectAllThirtyModules() {
      const results = THIRTY_MODULES_CONTRACT_REGISTRY.map((spec) => {
        const instance = NS[spec.nsProp] || NS.getModule?.(spec.key) || null;
        const loaded = Boolean(instance);
        const initialized =
          typeof instance?.hasInitialized === 'boolean'
            ? instance.hasInitialized
            : loaded;
        return {
          index: spec.index,
          key: spec.key,
          file: spec.file,
          nsProp: spec.nsProp,
          label: spec.label,
          loaded,
          initialized,
        };
      });

      const missingModules = results.filter((r) => !r.loaded);
      const uninitializedModules = results.filter((r) => r.loaded && !r.initialized);
      return {
        totalExpected: THIRTY_MODULES_CONTRACT_REGISTRY.length,
        loadedCount: results.filter((r) => r.loaded).length,
        missingCount: missingModules.length,
        uninitializedCount: uninitializedModules.length,
        missingModules,
        uninitializedModules,
        modules: results,
      };
    }

    inspectCriticalDomElements() {
      if (typeof document === 'undefined') {
        return { presentCount: 0, missingCount: CRITICAL_DOM_INVENTORY_IDS.length, missingIds: [...CRITICAL_DOM_INVENTORY_IDS] };
      }
      const missingIds = [];
      for (const id of CRITICAL_DOM_INVENTORY_IDS) {
        if (!document.getElementById(id)) {
          missingIds.push(id);
        }
      }
      return {
        totalChecked: CRITICAL_DOM_INVENTORY_IDS.length,
        presentCount: CRITICAL_DOM_INVENTORY_IDS.length - missingIds.length,
        missingCount: missingIds.length,
        missingIds,
      };
    }

    inspectLegacyConflictAbsence() {
      if (typeof document === 'undefined') return { clean: true, legacyScriptsLoaded: [] };
      const scripts = Array.from(document.querySelectorAll('script[src]')).map((s) =>
        s.getAttribute('src') || ''
      );
      const legacyPatterns = ['stage1_to_15', 'stage16_', 'stage17_', 'stage18_', 'stage19_', 'stage20_', 'noir_studio_unified'];
      const legacyScriptsLoaded = scripts.filter((src) =>
        legacyPatterns.some((pat) => src.includes(pat))
      );
      return {
        clean: legacyScriptsLoaded.length === 0,
        totalScriptsInDom: scripts.length,
        legacyScriptsLoaded,
      };
    }

    runFullIntegrityAudit(swCoordinator, bootTelemetry) {
      const moduleCheck = this.inspectAllThirtyModules();
      const domCheck = this.inspectCriticalDomElements();
      const conflictCheck = this.inspectLegacyConflictAbsence();
      const navAudit = NS.navigator?.runResponsiveHealthReport?.() || null;
      const pomoCheck = NS.pomodoro?.getDailyFocusSummaryReport?.() || null;
      const aiPipelineCheck = NS.promptSynthesizer?.verifyPipelineHealth?.() || null;

      const healthy =
        moduleCheck.missingCount === 0 &&
        domCheck.missingCount === 0 &&
        conflictCheck.clean &&
        Boolean(!navAudit || navAudit.domIntegrity?.healthy);

      return {
        healthy,
        auditedAt: new Date().toISOString(),
        bootTelemetry: bootTelemetry?.getSummaryReport?.() || null,
        modules: moduleCheck,
        dom: domCheck,
        conflictCheck,
        navigation: navAudit,
        pomodoro: pomoCheck,
        aiPipeline: aiPipelineCheck,
        serviceWorker: swCoordinator?.getSummary?.() || null,
      };
    }
  }

  /**
   * Trình giám sát lỗi runtime toàn cục (tránh crash trắng trang khi gặp ngoại lệ bất ngờ).
   */
  class RuntimeErrorSentinelAndAutoRecovery {
    constructor(maxRecentErrors = 30) {
      this.maxRecentErrors = maxRecentErrors;
      this.capturedErrors = [];
      this.listenersAttached = false;
    }

    attachGlobalHandlers() {
      if (typeof window === 'undefined' || this.listenersAttached) return;
      this.listenersAttached = true;

      window.addEventListener('error', (ev) => {
        this.recordCapturedError('window.error', ev?.error || ev?.message || 'Lỗi script không xác định', {
          filename: ev?.filename || '',
          lineno: ev?.lineno || 0,
        });
      });

      window.addEventListener('unhandledrejection', (ev) => {
        const reason = ev?.reason;
        this.recordCapturedError(
          'unhandledrejection',
          reason?.message || String(reason || 'Promise bị từ chối chưa bắt'),
          { stack: reason?.stack || '' }
        );
      });
    }

    recordCapturedError(sourceType, errorOrMessage, meta = {}) {
      const msg =
        errorOrMessage instanceof Error
          ? errorOrMessage.message
          : String(errorOrMessage || 'Unknown error');
      const entry = {
        id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestampIso: new Date().toISOString(),
        sourceType,
        message: msg,
        meta,
      };
      this.capturedErrors.push(entry);
      if (this.capturedErrors.length > this.maxRecentErrors) {
        this.capturedErrors.shift();
      }
      if (NS.logger?.warn) {
        NS.logger.warn(`[BootSentinel:${sourceType}] ${msg}`, meta);
      }
      return entry;
    }

    attemptSafeLoaderRecovery() {
      // Nếu phát hiện kẹt màn hình chờ toàn cục quá lâu do exception mạng bất ngờ, có thể gọi để gỡ kẹt
      try {
        NS.uiUtils?.hideBlockingLoader?.();
      } catch (_err) {
        const loader = typeof document !== 'undefined' && document.getElementById('global-ai-blocking-loader');
        if (loader) loader.classList.add('hidden');
      }
    }

    getHealthSnapshot() {
      return {
        capturedErrorCount: this.capturedErrors.length,
        recentErrors: this.capturedErrors.slice(-10),
        cleanRun: this.capturedErrors.length === 0,
      };
    }
  }

  /**
   * Trình kiểm tra xung đột ID DOM trùng lặp & tính duy nhất của thuộc tính HTML.
   */
  class DuplicateDomIdAndBindingInspector {
    scanDuplicateElementIds() {
      if (typeof document === 'undefined') return { clean: true, duplicates: [] };
      const allWithId = document.querySelectorAll('[id]');
      const counts = new Map();
      allWithId.forEach((el) => {
        const id = el.getAttribute('id');
        if (!id) return;
        counts.set(id, (counts.get(id) || 0) + 1);
      });
      const duplicates = [];
      counts.forEach((count, id) => {
        if (count > 1) {
          duplicates.push({ id, count });
        }
      });
      return {
        totalIdsScanned: allWithId.length,
        uniqueIdsCount: counts.size,
        duplicateCount: duplicates.length,
        duplicates,
        clean: duplicates.length === 0,
      };
    }

    verifyNoLegacyGlobalPolluters() {
      if (typeof window === 'undefined') return { clean: true, foundLegacyGlobals: [] };
      const forbiddenLegacyKeys = [
        'STAGE16_LOADED',
        'STAGE17_PATCHED',
        'STAGE18_ACTIVE',
        'STAGE19_PATCHED',
        'STAGE20_OVERHAUL',
      ];
      const foundLegacyGlobals = forbiddenLegacyKeys.filter((k) => Boolean(window[k]));
      return {
        clean: foundLegacyGlobals.length === 0,
        foundLegacyGlobals,
      };
    }
  }

  /**
   * Bộ điều phối khởi động theo 6 pha phụ thuộc nghiêm ngặt cho toàn bộ 30 Module.
   */
  class PhasedDependencyOrchestrator {
    constructor(telemetryLedger, sentinel, bridgeBinder, swCoordinator) {
      this.telemetry = telemetryLedger;
      this.sentinel = sentinel;
      this.bridgeBinder = bridgeBinder;
      this.swCoordinator = swCoordinator;
      this.hasBooted = false;
      this.bootPromise = null;
    }

    async invokeModuleInitSafe(label, targetObj, methodName = 'init', skipIfAlreadyInit = true) {
      const started = Date.now();
      if (!targetObj) {
        this.telemetry.recordStep(label, 'SKIPPED_MISSING', 0, 'Module object chưa tồn tại');
        return false;
      }
      if (skipIfAlreadyInit && targetObj.hasInitialized === true) {
        this.telemetry.recordStep(label, 'ALREADY_INITIALIZED', 0, 'Bỏ qua khởi tạo lại');
        return true;
      }
      if (typeof targetObj[methodName] !== 'function') {
        this.telemetry.recordStep(label, 'READY_NO_INIT', 0, 'Module kích hoạt đồng bộ');
        return true;
      }
      try {
        const maybePromise = targetObj[methodName]();
        if (maybePromise && typeof maybePromise.then === 'function') {
          const timeoutMs = 2500;
          let timerId = null;
          const raceResult = await Promise.race([
            maybePromise.then((v) => ({ done: true, val: v })),
            new Promise((resolve) => {
              timerId = setTimeout(() => resolve({ done: false, timedOut: true }), timeoutMs);
            }),
          ]);
          if (timerId) clearTimeout(timerId);
          if (raceResult && raceResult.timedOut) {
            this.telemetry.recordStep(label, 'TIMEOUT_CONTINUED', Date.now() - started, `Vượt quá ${timeoutMs}ms — bỏ qua chờ để không treo nút`);
            return true;
          }
        }
        this.telemetry.recordStep(label, 'OK', Date.now() - started);
        return true;
      } catch (err) {
        const msg = err?.message || String(err);
        this.telemetry.recordStep(label, 'ERROR', Date.now() - started, msg);
        this.sentinel.recordCapturedError(`init:${label}`, err);
        return false;
      }
    }

    async executeBootSequence() {
      if (this.hasBooted && this.bootPromise) return this.bootPromise;
      this.bootPromise = this.runPhasesSequentially();
      return this.bootPromise;
    }

    async runPhasesSequentially() {
      this.sentinel.attachGlobalHandlers();

      // PHA 1: Hạt nhân UI, Lưu trữ IndexedDB, Router API & Cấu hình Prompt 5 chế độ
      await this.invokeModuleInitSafe('mod02_models', NS.modelAdvisor, 'init');
      await this.invokeModuleInitSafe('mod03_uiUtils', NS.uiUtils, 'init');
      await this.invokeModuleInitSafe('mod04_idb', NS.idb, 'init');
      await this.invokeModuleInitSafe('mod05_localFs', NS.fsEngine, 'init');
      await this.invokeModuleInitSafe('mod14_sysPrompts', NS.sysPrompts, 'init');
      await this.invokeModuleInitSafe('mod15_geminiRouter', NS.geminiRouter, 'init');

      // PHA 2: Nạp cây chương từ IndexedDB, dựng chỉ mục BM25 RAG & Kho Phiên Bản Tab 6
      await this.invokeModuleInitSafe('mod08_chapterManager', NS.chapterManager, 'init');
      this.rebuildRagAndRefreshBadgesAfterChapters();
      await this.invokeModuleInitSafe('mod09_autoSaver', NS.autoSaver, 'init');
      await this.invokeModuleInitSafe('mod10_versionVault', NS.versionVault, 'init');

      // PHA 3: Dữ liệu Story Bible, Mốc chuyển cảnh POV & Google Docs Diff Review
      await this.invokeModuleInitSafe('mod11_aiDiff', NS.aiDiff, 'init');
      await this.invokeModuleInitSafe('mod12_storyBible', NS.storyBible, 'init');
      await this.invokeModuleInitSafe('mod13_sceneBuilder', NS.sceneBuilder, 'init');

      // PHA 4: Đường ống Prompt 2 bước, Tab 3 (5 Chế độ), Chế độ 5 SVG & Duyệt chương thông minh
      await this.invokeModuleInitSafe('mod16_promptSynthesizer', NS.promptSynthesizer, 'init');
      await this.invokeModuleInitSafe('mod17_tab3Controller', NS.tab3Controller, 'init');
      await this.invokeModuleInitSafe('mod18_mode5Studio', NS.mode5Studio, 'init');
      await this.invokeModuleInitSafe('mod19_approvalExtractor', NS.approvalExtractor, 'init');

      // PHA 5: Không gian tập trung (Pomodoro 2 chiều, Nhạc A-B, Hiệu ứng nền, Công cụ viết, Xuất sách, Mascot, Video)
      await this.invokeModuleInitSafe('mod20_pomodoro', NS.pomodoro, 'init');
      await this.invokeModuleInitSafe('mod21_audioStudio', NS.audioStudio, 'init');
      await this.invokeModuleInitSafe('mod22_ambience', NS.ambience, 'init');
      await this.invokeModuleInitSafe('mod23_editorTools', NS.editorTools, 'init');
      await this.invokeModuleInitSafe('mod24_clicheScanner', NS.clicheScanner, 'init');
      await this.invokeModuleInitSafe('mod25_webNovelFeatures', NS.webNovelFeatures, 'init');
      await this.invokeModuleInitSafe('mod26_exporter', NS.exporter, 'init');
      await this.invokeModuleInitSafe('mod27_mascotAndChat', NS.mascotAndChat, 'init');
      await this.invokeModuleInitSafe('mod28_tutorialAndChangelog', NS.tutorialAndChangelog, 'init');

      // PHA 6: Điều hướng 6 màn hình, Danh mục Tính năng (Mod 31), Nền & Argon (Mod 32), Bảo chứng (Mod 33), Báo lỗi (Mod 34), Credits (Mod 35), Khiên Reload (Mod 36), Xuất kết quả làm việc (Mod 37), Xưởng Cục Bộ & Điểm danh (Mod 38)
      await this.invokeModuleInitSafe('mod29_navigator', NS.navigator, 'init');
      await this.invokeModuleInitSafe('mod31_featureDirectory', NS.featureDirectory, 'init');
      await this.invokeModuleInitSafe('mod32_argonAndStageEngine', NS.argonAndStageEngine, 'init');
      await this.invokeModuleInitSafe('mod33_connectionAndVoiceStudio', NS.connectionAndVoiceStudio, 'init');
      await this.invokeModuleInitSafe('mod34_bugReport', NS.bugReport, 'init');
      await this.invokeModuleInitSafe('mod35_authorCredits', NS.authorCredits, 'init');
      await this.invokeModuleInitSafe('mod36_zeroReloadShield', NS.zeroReloadShield, 'init');
      await this.invokeModuleInitSafe('mod37_workspaceSync', NS.workspaceSync, 'init');
      await this.invokeModuleInitSafe('mod38_localComputeAndAttendance', NS.localComputeAndAttendance, 'init');
      await this.invokeModuleInitSafe('mod39_youtubeStudio', NS.youtubeStudio, 'init');
      await this.invokeModuleInitSafe('mod40_youtubeMotionBg', NS.youtubeMotionBg, 'init');
      await this.invokeModuleInitSafe('mod41_guestMode', NS.guestMode, 'init');
      await this.invokeModuleInitSafe('mod42_worldClockStudio', NS.worldClockStudio, 'init');
      await this.invokeModuleInitSafe('mod43_weatherSkyEngine', NS.weatherSkyEngine, 'init');
      await this.invokeModuleInitSafe('mod44_siteTrafficAnalytics', NS.siteTrafficAnalytics, 'init');
      await this.invokeModuleInitSafe('mod45_fx570GraphCalc', NS.fx570GraphCalc, 'init');
      await this.invokeModuleInitSafe('systemFontScale', NS.systemFontScale, 'init');
      await this.invokeModuleInitSafe('miscFunHub', NS.miscFunHub, 'init');

      const startedBridge = Date.now();
      const bridgeSummary = this.bridgeBinder.bindAllMissingBridges();
      this.telemetry.recordStep(
        'mod30_bridges',
        'OK',
        Date.now() - startedBridge,
        `Đã gắn ${bridgeSummary.boundCount} cầu nối sự kiện`
      );

      // Gọi lại đồng bộ giao diện phụ thuộc dữ liệu chương sau khi toàn bộ UI đã sẵn sàng
      this.postBootSynchronizationPass();

      const startedSw = Date.now();
      try {
        let swTimer = null;
        await Promise.race([
          this.swCoordinator.registerSafely(),
          new Promise((resolve) => {
            swTimer = setTimeout(resolve, 1500);
          }),
        ]);
        if (swTimer) clearTimeout(swTimer);
      } catch (_eSw) {}
      this.telemetry.recordStep('mod30_serviceWorker', 'OK', Date.now() - startedSw, this.swCoordinator.status);

      this.hasBooted = true;
      NS.__MOD30_ALL_BOOT_DONE__ = true;
      this.telemetry.markBootCompleted();

      if (NS.bus?.emit && NS.constants?.EVENTS?.BOOT_COMPLETE) {
        NS.bus.emit(NS.constants.EVENTS.BOOT_COMPLETE, {
          totalBootMs: this.telemetry.getTotalBootMs(),
          bridgeCount: bridgeSummary.boundCount,
        });
      }

      // v182: Tự động khôi phục đúng trạng thái cuối cùng trước khi đóng web (ĐăngLovePDF, YouTube, Tab...)
      setTimeout(() => {
        try {
          NS.sessionVault?.restoreExactLastSessionOnBoot?.();
        } catch (_eRestoreLast) {}
      }, 220);

      return this.telemetry.getSummaryReport();
    }

    rebuildRagAndRefreshBadgesAfterChapters() {
      try {
        const chapters = Array.isArray(NS.chapterManager?.chapters) ? NS.chapterManager.chapters : [];
        NS.rag?.rebuildIndexFromChapters?.(chapters);
        NS.rag?.renderSearchResultsUI?.('');
        NS.chapterManager?.renderChapterTreeAndQuickSwitcher?.();
        NS.chapterManager?.updateActiveStatusBadgeUI?.();
      } catch (err) {
        this.sentinel.recordCapturedError('postChapterRagRebuild', err);
      }
    }

    postBootSynchronizationPass() {
      try {
        NS.geminiRouter?.populateAllModelDropdowns?.();
        NS.pomodoro?.syncAllViews?.();
        NS.sceneBuilder?.liveBadgeBridge?.refreshAllCommandBadges?.();
        NS.webNovelFeatures?.updateDailyGoalFromActiveProject?.();
        NS.tab3Controller?.renderCurrentActiveModeView?.();
        NS.versionVault?.renderVersionListUI?.();
        NS.navigator?.autoHealLayout?.();
      } catch (err) {
        this.sentinel.recordCapturedError('postBootSyncPass', err);
      }
    }
  }

  /**
   * Trình kiểm tra và phục hồi trạng thái dữ liệu khởi tạo (Schema Migration & Consistency Healer)
   * đảm bảo dữ liệu cũ từ các phiên bản trước khi nạp lên v38.0 vẫn hoàn toàn tương thích.
   */
  class WorkspaceSchemaMigrationAndHealer {
    inspectAndHealWorkspaceIntegrity() {
      const actionsTaken = [];

      // 1. Bảo đảm mảng chương và chương đang mở luôn hợp lệ
      const chapMgr = NS.chapterManager;
      if (chapMgr && Array.isArray(chapMgr.chapters)) {
        if (chapMgr.chapters.length > 0 && !chapMgr.activeChapterId) {
          chapMgr.activeChapterId = chapMgr.chapters[0].id;
          actionsTaken.push('Khôi phục activeChapterId về chương đầu tiên hợp lệ');
        }
        chapMgr.chapters.forEach((ch, idx) => {
          if (!ch.displayTitle && ch.title) {
            ch.displayTitle = ch.title;
            actionsTaken.push(`Chuẩn hóa displayTitle cho chương #${idx + 1}`);
          }
          if (!ch.status || (ch.status !== 'DRAFT' && ch.status !== 'APPROVED')) {
            ch.status = 'DRAFT';
            actionsTaken.push(`Đặt lại trạng thái DRAFT chuẩn cho chương #${idx + 1}`);
          }
        });
      }

      // 2. Bảo đảm tên mô hình đã chọn thuộc danh mục up-to-date hiện hành
      const catalogIds = new Set(
        Array.isArray(NS.models) ? NS.models.map((m) => m.id || m.modelId) : []
      );
      const selectedModel = NS.geminiRouter?.selectedModelId;
      if (selectedModel && catalogIds.size > 0 && !catalogIds.has(selectedModel)) {
        const fallbackModel = 'gemini-3.8-flash';
        NS.geminiRouter?.setSelectedModel?.(fallbackModel);
        actionsTaken.push(`Chuyển mô hình không còn hỗ trợ (${selectedModel}) sang ${fallbackModel}`);
      }

      // 3. Bảo đảm khung tiêu đề Tab 1 đồng bộ với tiêu đề chương hiện hành
      if (typeof document !== 'undefined' && chapMgr?.getActiveChapter) {
        const active = chapMgr.getActiveChapter();
        const titleInput = document.getElementById('input-chapter-title');
        if (active && titleInput && !titleInput.value && (active.displayTitle || active.title)) {
          titleInput.value = active.displayTitle || active.title;
          actionsTaken.push('Đồng bộ lại tên chương lên thanh tiêu đề Tab 1');
        }
      }

      return {
        healedCount: actionsTaken.length,
        actionsTaken,
        checkedAt: new Date().toISOString(),
      };
    }

    collectWorkspaceContentMetrics() {
      const chapters = Array.isArray(NS.chapterManager?.chapters) ? NS.chapterManager.chapters : [];
      const countWords =
        NS.uiUtils?.countVietnameseWords ||
        ((t) =>
          String(t || '')
            .trim()
            .split(/\s+/)
            .filter(Boolean).length);

      let totalWords = 0;
      let approvedChapters = 0;
      let draftChapters = 0;

      for (const ch of chapters) {
        totalWords += countWords(ch?.content || '');
        if (ch?.status === 'APPROVED') approvedChapters += 1;
        else draftChapters += 1;
      }

      const bibleChars = Array.isArray(NS.storyBible?.characters)
        ? NS.storyBible.characters.length
        : 0;
      const cluesCount = Array.isArray(NS.storyBible?.cluesLedger)
        ? NS.storyBible.cluesLedger.length
        : 0;
      const versionSnapshots = Array.isArray(NS.versionVault?.versions)
        ? NS.versionVault.versions.length
        : 0;
      const ragChunksCount = Array.isArray(NS.rag?.chunks) ? NS.rag.chunks.length : 0;

      return {
        chapterCount: chapters.length,
        approvedChapters,
        draftChapters,
        totalWords,
        bibleCharactersCount: bibleChars,
        cluesLedgerCount: cluesCount,
        versionSnapshotsCount: versionSnapshots,
        ragChunksCount,
        selectedAiModel: NS.geminiRouter?.selectedModelId || 'gemini-3.8-flash',
      };
    }
  }

  /**
   * Trình ghi vết sự kiện Event Bus phục vụ gỡ lỗi luồng giao tiếp giữa 30 module.
   */
  class EventBusActivityTracer {
    constructor(maxHistory = 60) {
      this.maxHistory = maxHistory;
      this.eventsLog = [];
      this.attached = false;
    }

    attachToEventBus() {
      if (this.attached || !NS.bus?.on || !NS.constants?.EVENTS) return;
      this.attached = true;
      const watchedEvents = Object.values(NS.constants.EVENTS);
      watchedEvents.forEach((eventName) => {
        if (!eventName || typeof eventName !== 'string') return;
        NS.bus.on(eventName, (payload) => {
          this.eventsLog.push({
            eventName,
            timestamp: Date.now(),
            hasPayload: payload !== undefined && payload !== null,
          });
          if (this.eventsLog.length > this.maxHistory) {
            this.eventsLog.shift();
          }
        });
      });
    }

    getRecentActivity(limit = 20) {
      return this.eventsLog.slice(-Math.max(1, limit));
    }

    getEventFrequencyMap() {
      const counts = {};
      for (const item of this.eventsLog) {
        counts[item.eventName] = (counts[item.eventName] || 0) + 1;
      }
      return counts;
    }
  }

  /**
   * Giao diện kiểm định nhanh toàn bộ 30 module & công cụ phục hồi khẩn cấp (Diagnostic Modal).
   */
  class SystemDiagnosticsInspectorModal {
    constructor(bootloaderRef) {
      this.bootloader = bootloaderRef;
      this.modalId = 'mod30-system-diagnostics-modal';
    }

    escapeSafe(val) {
      if (NS.uiUtils?.escapeHtml) return NS.uiUtils.escapeHtml(val);
      return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    ensureModalDomElement() {
      if (typeof document === 'undefined') return null;
      let modal = document.getElementById(this.modalId);
      if (modal) return modal;

      modal = document.createElement('div');
      modal.id = this.modalId;
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.className =
        'hidden fixed inset-0 z-[85] bg-black/85 backdrop-blur-md flex items-start justify-center p-2 sm:p-4 overflow-y-auto';
      modal.innerHTML = `
        <div class="my-auto w-full max-w-4xl max-h-[92dvh] rounded-2xl border border-emerald-500/40 bg-zinc-900 text-zinc-100 shadow-2xl flex flex-col overflow-hidden text-xs">
          <div class="bns-modal-header-bar px-5 py-3.5 border-b border-zinc-800 bg-emerald-950/60 shrink-0">
            <div aria-hidden="true"></div>
            <div class="text-center">
              <h3 class="font-extrabold uppercase text-sm text-emerald-400 text-center">Trung Tâm Kiểm Định Toàn Vẹn Hệ Thống (Bootloader)</h3>
              <p class="text-[11px] text-zinc-400">Theo dõi sức khỏe từng tệp JS, DOM đa thiết bị, Pomodoro sync &amp; phục hồi nhanh nếu có lỗi trình duyệt.</p>
            </div>
            <div class="flex items-center justify-end">
              <button type="button" id="mod30-diag-close-btn" class="px-3.5 py-2 min-h-[44px] rounded-xl bg-zinc-800 hover:bg-rose-600 text-white font-bold text-center inline-flex items-center justify-center">✕ Đóng</button>
            </div>
          </div>
          <div id="mod30-diag-body" class="p-4 overflow-y-auto flex-1 space-y-4 select-text"></div>
          <div class="px-5 py-3 border-t border-zinc-800 bg-zinc-950 flex flex-wrap items-center justify-center sm:justify-between gap-2">
            <button type="button" id="mod30-diag-heal-btn" class="min-h-[48px] px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-center inline-flex items-center justify-center">Tự Sửa Lỗi Giao Diện &amp; Đồng Bộ</button>
            <button type="button" id="mod30-diag-refresh-btn" class="min-h-[48px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-center inline-flex items-center justify-center">Quét Lại Hệ Thống</button>
          </div>
        </div>
      `;
      document.body?.appendChild(modal);

      document.getElementById('mod30-diag-close-btn')?.addEventListener('click', () => this.closeModal());
      document.getElementById('mod30-diag-refresh-btn')?.addEventListener('click', () => this.renderAuditReport());
      document.getElementById('mod30-diag-heal-btn')?.addEventListener('click', () => {
        this.bootloader.runEmergencySelfHeal();
        this.renderAuditReport();
      });
      modal.addEventListener('click', (ev) => {
        if (ev.target === modal) this.closeModal();
      });

      return modal;
    }

    openModal() {
      const modal = this.ensureModalDomElement();
      if (!modal) return false;
      this.renderAuditReport();
      modal.classList.remove('hidden');
      NS.modalStack?.register?.(this.modalId, () => this.closeModal());
      return true;
    }

    closeModal() {
      const modal = document.getElementById(this.modalId);
      if (modal) modal.classList.add('hidden');
      NS.modalStack?.unregister?.(this.modalId);
    }

    renderAuditReport() {
      const bodyEl = document.getElementById('mod30-diag-body');
      if (!bodyEl) return;
      const audit = this.bootloader.runIntegrityAudit();
      const metrics = this.bootloader.schemaHealer.collectWorkspaceContentMetrics();

      const summaryCards = `
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div class="p-3 rounded-xl border border-zinc-800 bg-zinc-950">
            <div class="text-[10px] text-zinc-400 uppercase font-bold">Trạng Thái Tổng Thể</div>
            <div class="text-sm font-extrabold mt-1 ${audit.healthy ? 'text-emerald-400' : 'text-rose-400'}">
              ${audit.healthy ? '✅ KHỎE MẠNH 100%' : '⚠️ CẦN KIỂM TRA'}
            </div>
          </div>
          <div class="p-3 rounded-xl border border-zinc-800 bg-zinc-950">
            <div class="text-[10px] text-zinc-400 uppercase font-bold">Module Đã Nạp</div>
            <div class="text-sm font-extrabold mt-1 text-indigo-300 font-monoCode">
              ${audit.modules.loadedCount} / ${audit.modules.totalExpected}
            </div>
          </div>
          <div class="p-3 rounded-xl border border-zinc-800 bg-zinc-950">
            <div class="text-[10px] text-zinc-400 uppercase font-bold">Xung Đột Legacy</div>
            <div class="text-sm font-extrabold mt-1 ${audit.conflictCheck.clean ? 'text-emerald-400' : 'text-rose-400'}">
              ${audit.conflictCheck.clean ? '0 Xung Đột' : `${audit.conflictCheck.legacyScriptsLoaded.length} Lỗi`}
            </div>
          </div>
          <div class="p-3 rounded-xl border border-zinc-800 bg-zinc-950">
            <div class="text-[10px] text-zinc-400 uppercase font-bold">Dữ Liệu Dự Án</div>
            <div class="text-sm font-extrabold mt-1 text-amber-300 font-monoCode">
              ${metrics.chapterCount} ch • ${NS.i18n?.formatNumber ? NS.i18n.formatNumber(metrics.totalWords) : metrics.totalWords.toLocaleString('vi-VN')} từ
            </div>
          </div>
        </div>
      `;

      const modulesGrid = `
        <div class="space-y-2">
          <div class="font-extrabold uppercase text-emerald-400 text-[11px]">📦 Trạng Thái 30 Module Chuyên Biệt:</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            ${audit.modules.modules
              .map(
                (m) => `
                <div class="p-2 rounded-xl border ${
                  m.loaded ? 'border-emerald-500/30 bg-emerald-950/15' : 'border-rose-500/40 bg-rose-950/20'
                } flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div class="font-bold text-[11px] truncate">${m.index}. ${this.escapeSafe(m.label)}</div>
                    <div class="font-monoCode text-[10px] text-zinc-400 truncate">${this.escapeSafe(m.key)} • NS.${this.escapeSafe(m.nsProp)}</div>
                  </div>
                  <span class="px-1.5 py-0.5 rounded font-monoCode text-[10px] font-bold shrink-0 ${
                    m.loaded ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                  }">${m.loaded ? 'OK' : 'MISSING'}</span>
                </div>
              `
              )
              .join('')}
          </div>
        </div>
      `;

      bodyEl.innerHTML = `${summaryCards}${modulesGrid}`;
    }
  }

  /**
   * Hỗ trợ tạo gói báo cáo chẩn đoán không chứa bí mật API Key để tác giả sao lưu hoặc đối chiếu.
   */
  class DiagnosticsReportSanitizer {
    sanitizeReportForExport(rawReport) {
      const jsonText = JSON.stringify(rawReport, null, 2);
      return jsonText
        .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[MASKED_API_KEY]')
        .replace(/AQ\.[0-9A-Za-z\-_.]{18,}/g, '[MASKED_API_KEY]');
    }
  }

  /**
   * Kiểm tra hợp đồng API công khai giữa các mô-đun cốt lõi (Contract Signature Verification).
   */
  class CrossModuleContractVerifier {
    constructor() {
      this.contracts = [
        { module: 'mod03', nsProp: 'uiUtils', requiredMethods: ['showToast', 'escapeHtml', 'countVietnameseWords'] },
        { module: 'mod04', nsProp: 'idb', requiredMethods: ['init', 'get', 'set'] },
        { module: 'mod06', nsProp: 'docParser', requiredMethods: ['parseFile', 'importMultipleFilesToChapters'] },
        { module: 'mod07', nsProp: 'rag', requiredMethods: ['rebuildIndexFromChapters', 'search', 'renderSearchResultsUI'] },
        { module: 'mod08', nsProp: 'chapterManager', requiredMethods: ['init', 'createNewChapter', 'getActiveChapter', 'renderChapterTreeAndQuickSwitcher'] },
        { module: 'mod09', nsProp: 'autoSaver', requiredMethods: ['init', 'undo', 'redo'] },
        { module: 'mod10', nsProp: 'versionVault', requiredMethods: ['init', 'createSnapshot', 'selectVersionForPreview', 'restoreSelectedVersion', 'openFullscreenStatePreviewModal'] },
        { module: 'mod11', nsProp: 'aiDiff', requiredMethods: ['init', 'applyAIOutputToManuscriptWithDiff', 'acceptAllForActiveChapter', 'rejectAllForActiveChapter'] },
        { module: 'mod12', nsProp: 'storyBible', requiredMethods: ['init', 'saveAllBibleData'] },
        { module: 'mod13', nsProp: 'sceneBuilder', requiredMethods: ['init', 'bindDomEvents'] },
        { module: 'mod14', nsProp: 'sysPrompts', requiredMethods: ['init', 'getPromptForMode', 'openModal'] },
        { module: 'mod15', nsProp: 'geminiRouter', requiredMethods: ['init', 'getApiKey', 'setSelectedModel', 'populateAllModelDropdowns', 'generateTextWithFallback'] },
        { module: 'mod16', nsProp: 'promptSynthesizer', requiredMethods: ['init', 'runStep1MasterSynthesis', 'executeStep2OfficialNovelPrompt', 'buildMasterSynthesizedPrompt'] },
        { module: 'mod17', nsProp: 'tab3Controller', requiredMethods: ['init', 'switchMode', 'copyCurrentOutput'] },
        { module: 'mod18', nsProp: 'mode5Studio', requiredMethods: ['init', 'generateDiagramAndTimeline'] },
        { module: 'mod19', nsProp: 'approvalExtractor', requiredMethods: ['init'] },
        { module: 'mod20', nsProp: 'pomodoro', requiredMethods: ['init', 'toggleStartPause', 'resetTimer', 'syncAllViews'] },
        { module: 'mod21', nsProp: 'audioStudio', requiredMethods: ['init'] },
        { module: 'mod22', nsProp: 'ambience', requiredMethods: ['init', 'toggleZenFullscreenMode'] },
        { module: 'mod23', nsProp: 'editorTools', requiredMethods: ['init', 'inspectParagraphFlow', 'auditDialogueQuoteConsistency'] },
        { module: 'mod24', nsProp: 'clicheScanner', requiredMethods: ['init', 'auditCharacterVoiceEchoes'] },
        { module: 'mod25', nsProp: 'webNovelFeatures', requiredMethods: ['init', 'updateDailyGoalFromActiveProject', 'diagnoseChapterOpeningAndHook'] },
        { module: 'mod26', nsProp: 'exporter', requiredMethods: ['init', 'openModal', 'exportPdf', 'exportDocx', 'exportTxt', 'exportShareBundle'] },
        { module: 'mod27', nsProp: 'mascotAndChat', requiredMethods: ['init', 'openChatModal', 'closeChatModal'] },
        { module: 'mod28', nsProp: 'tutorialAndChangelog', requiredMethods: ['init', 'openModal', 'closeModal'] },
        { module: 'mod29', nsProp: 'navigator', requiredMethods: ['init', 'navigateToScreen', 'getCurrentScreen', 'runResponsiveHealthReport'] },
        { module: 'mod41', nsProp: 'guestMode', requiredMethods: ['init', 'enterGuestMode', 'isActive', 'showRestrictionNotice', 'runSimulatedPreset'] },
        { module: 'mod42', nsProp: 'worldClockStudio', requiredMethods: ['init', 'openModal', 'closeModal', 'toggleModal', 'setTimezone', 'setDateFormat', 'addAlarm', 'deleteAlarm', 'refreshWeather', 'getFormattedNowSnapshot'] },
        { module: 'mod43', nsProp: 'weatherSkyEngine', requiredMethods: ['init', 'mountIntoContainer', 'onModalClosed', 'computeTimePhaseFromMinutes', 'syncRealtimeWeather', 'applyRealtimeBackground', 'applyCustomBackground', 'disableBackground', 'selfInspect'] },
        { module: 'mod44', nsProp: 'siteTrafficAnalytics', requiredMethods: ['init', 'recordVisit', 'refreshPresence', 'getSnapshot', 'renderBox', 'selfInspect'] },
        { module: 'mod45', nsProp: 'fx570GraphCalc', requiredMethods: ['init', 'mountIntoContainer', 'openCalculatorModal', 'evaluateExpression', 'solveEquation', 'solveInequality', 'toggleDesmosPanel', 'plotFunctionFromCalc', 'selfInspect'] },
      ];
    }

    verifyAllContracts() {
      const missingDetails = [];
      let totalRequiredMethods = 0;
      let presentMethods = 0;

      for (const spec of this.contracts) {
        const modObj = NS[spec.nsProp];
        for (const fnName of spec.requiredMethods) {
          totalRequiredMethods += 1;
          if (modObj && typeof modObj[fnName] === 'function') {
            presentMethods += 1;
          } else {
            missingDetails.push({
              module: spec.module,
              nsProp: spec.nsProp,
              missingMethod: fnName,
            });
          }
        }
      }

      return {
        allContractsSatisfied: missingDetails.length === 0,
        totalRequiredMethods,
        presentMethods,
        contractPassRatePct:
          totalRequiredMethods > 0
            ? Math.round((presentMethods / totalRequiredMethods) * 100)
            : 100,
        missingDetails,
      };
    }
  }

  /**
   * Kiểm tra tự động các yêu cầu đại tu giao diện & chống lỗi regression ngay trên DOM đang chạy.
   */
  class OverhaulRegressionGuardSuite {
    runUiStructureVerification() {
      if (typeof document === 'undefined') {
        return { verified: false, reason: 'no_dom' };
      }

      // 1. Bảo đảm ô Chương 2 dư thừa tại Tab 1 không tồn tại
      const hasLegacyChapter2Input = Boolean(
        document.getElementById('input-chapter-2-title') ||
        document.getElementById('chapter-2-box')
      );

      // 2. Bảo đảm Modal Duyệt & Chốt Bản Thảo (#modal-approve-chapter-smart) không còn nhúng cửa sổ đầu ra dư thừa
      const approveModal = document.getElementById('modal-approve-chapter-smart');
      const approveHasOutputTextarea = Boolean(
        approveModal && approveModal.querySelector('textarea#approve-output-preview, textarea#modal-approve-output')
      );

      // 3. Bảo đảm khung nhập câu lệnh AI (#s18-fullscreen-prompt-textarea) hiện diện ở kích thước rộng mặc định
      const cmdTextarea = document.getElementById('s18-fullscreen-prompt-textarea');
      const hasRedundantSizeButtons = Boolean(
        document.getElementById('btn-cmd-size-small') || document.getElementById('btn-cmd-size-large')
      );

      // 4. Bảo đảm Tab 3 chỉ dùng trình đơn thả xuống 5 chế độ + nút topbar hợp nhất
      const quadSelect = document.getElementById('s20-quad-tab-selector');
      const hasFiveModesInDropdown = quadSelect
        ? Array.from(quadSelect.options).length >= 5
        : false;
      const hasLegacyFourModeRightButtons = Boolean(
        document.getElementById('tab3-right-4-mode-buttons')
      );

      // 5. Bảo đảm Pomodoro có đủ 2 khung DOM để đồng bộ 2 chiều
      const tab5PomoBox = document.getElementById('s14-panel-pomodoro-box');
      const floatingPomoPill = document.getElementById('s15-floating-pomodoro-pill');

      // 6. Bảo đảm Tab 6 Version Vault & PDF Export Font/Size controls đều sẵn sàng
      const versionList = document.getElementById('version-history-list-container');
      const versionPreview = document.getElementById('version-preview-content-box');
      const pdfFontSelect = document.getElementById('export-pdf-font-family');
      const pdfSizeSelect = document.getElementById('export-pdf-font-size');

      const checks = {
        noLegacyChapter2Box: !hasLegacyChapter2Input,
        noRedundantApproveOutputWindow: !approveHasOutputTextarea,
        wideCommandPromptWithoutSizeToggles: Boolean(cmdTextarea) && !hasRedundantSizeButtons,
        tab3UnifiedFiveModesDropdown: hasFiveModesInDropdown && !hasLegacyFourModeRightButtons,
        pomodoroDualViewsPresent: Boolean(tab5PomoBox && floatingPomoPill),
        versionVaultReady: Boolean(versionList && versionPreview),
        pdfFontAndSizeSelectable: Boolean(pdfFontSelect && pdfSizeSelect),
      };

      const allPassed = Object.values(checks).every(Boolean);
      return {
        allPassed,
        checks,
      };
    }
  }

  /**
   * Gắn thanh trạng thái Kiểm định Kỹ thuật gọn nhẹ vào Tab 6 & cài đặt tổ hợp cứu hộ giao diện khẩn cấp.
   */
  class Tab6DiagnosticsBarAndEmergencyHotkey {
    constructor(bootloaderRef) {
      this.bootloader = bootloaderRef;
    }

    mountTab6HealthFooter() {
      // Bộ kiểm định 39 Module chạy nền thầm lặng; ẩn thẻ thống kê kỹ thuật khỏi giao diện Tab 6.
      if (typeof document === 'undefined') return null;
      const existing = document.getElementById('mod30-tab6-diagnostics-card');
      if (existing) existing.remove();
      return null;
    }

    _legacyMountTab6HealthFooterUnused() {
      if (typeof document === 'undefined') return null;
      const systemHost = document.querySelector('#s14-screen-6-system .max-w-6xl');
      if (!systemHost) return null;

      let card = document.getElementById('mod30-tab6-diagnostics-card');
      if (!card) {
        card = document.createElement('div');
        card.id = 'mod30-tab6-diagnostics-card';
        card.className =
          'p-4 rounded-2xl border border-emerald-500/30 bg-studioLightPanel/90 dark:bg-zinc-900/90 flex flex-wrap items-center justify-between gap-3';
        systemHost.appendChild(card);
      }

      const audit = this.bootloader.auditor.inspectAllThirtyModules();
      card.className =
        'p-4 rounded-2xl border border-emerald-500/30 bg-studioLightPanel/90 dark:bg-zinc-900/90 space-y-2.5';
      card.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <button type="button" id="btn-toggle-tab6-mod30-diag" aria-expanded="false" class="noir-collapse-toggle text-left flex-1 min-w-[220px]">
            <div class="font-extrabold text-xs text-emerald-400">
              🛡️ Kiến Trúc Thuần Khiết ${audit.totalExpected} Module — Đang Nạp ${audit.loadedCount}/${audit.totalExpected} Module An Toàn <span class="noir-collapse-arrow">▾</span>
            </div>
          </button>
        </div>
        <div id="mod30-diag-collapsible-body" class="hidden flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-emerald-500/20">
          <div class="text-[11px] text-zinc-400">
            Mẹo cứu hộ khẩn cấp: Nhấn <kbd class="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-200 font-monoCode">Ctrl+Shift+Alt+R</kbd> bất cứ lúc nào để dọn màn hình chờ kẹt và làm mới bố cục.
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <button type="button" id="mod30-btn-open-diagnostics" class="px-3.5 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-bold text-xs transition">
              🩺 Mở Kiểm Định Hệ Thống
            </button>
            <button type="button" id="mod30-btn-self-heal-ui" class="px-3.5 py-2 rounded-xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-bold text-xs transition">
              🛠️ Làm Mới Đồng Bộ
            </button>
          </div>
        </div>
      `;

      const toggleMod30DiagBtn = document.getElementById('btn-toggle-tab6-mod30-diag');
      const bodyMod30Diag = document.getElementById('mod30-diag-collapsible-body');
      if (toggleMod30DiagBtn && bodyMod30Diag && !toggleMod30DiagBtn.dataset.mod30Bound) {
        toggleMod30DiagBtn.dataset.mod30Bound = '1';
        toggleMod30DiagBtn.addEventListener('click', () => {
          const collapsed = !bodyMod30Diag.classList.contains('hidden');
          bodyMod30Diag.classList.toggle('hidden', collapsed);
          toggleMod30DiagBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        });
      }

      const openDiagBtn = document.getElementById('mod30-btn-open-diagnostics');
      if (openDiagBtn && !openDiagBtn.dataset.mod30Bound) {
        openDiagBtn.dataset.mod30Bound = '1';
        openDiagBtn.addEventListener('click', () => this.bootloader.openDiagnosticsModal());
      }

      const healBtn = document.getElementById('mod30-btn-self-heal-ui');
      if (healBtn && !healBtn.dataset.mod30Bound) {
        healBtn.dataset.mod30Bound = '1';
        healBtn.addEventListener('click', () => {
          this.bootloader.runEmergencySelfHeal();
          NS.uiUtils?.showToast?.('Đã làm mới toàn bộ bộ nhớ đệm giao diện và đồng bộ mô hình.', 'success');
        });
      }

      return card;
    }

    attachEmergencyHotkey() {
      if (typeof document === 'undefined' || document.__mod30EmergencyHotkeyBound) return;
      document.__mod30EmergencyHotkeyBound = true;
      document.addEventListener('keydown', (ev) => {
        if (ev.ctrlKey && ev.shiftKey && ev.altKey && (ev.key === 'r' || ev.key === 'R')) {
          ev.preventDefault();
          this.bootloader.runEmergencySelfHeal();
          NS.uiUtils?.showToast?.('Đã chạy Phục Hồi Khẩn Cấp giao diện Studio!', 'success');
        }
      });
    }
  }

  /**
   * Trình dọn dẹp kho lưu trữ trình duyệt cũ thừa thãi an toàn (không chạm dữ liệu truyện).
   */
  class LegacyCacheHygieneHelper {
    inspectDeprecatedLocalKeys() {
      if (typeof localStorage === 'undefined') return { deprecatedKeys: [] };
      const deprecatedPrefixes = ['stage16_legacy_', 'stage17_tmp_', 'stage18_old_'];
      const found = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key && deprecatedPrefixes.some((p) => key.startsWith(p))) {
          found.push(key);
        }
      }
      return { deprecatedKeys: found };
    }

    cleanDeprecatedTempKeysOnly() {
      const { deprecatedKeys } = this.inspectDeprecatedLocalKeys();
      deprecatedKeys.forEach((k) => {
        try {
          localStorage.removeItem(k);
        } catch (_err) {
          // Không cản trở khởi động
        }
      });
      return deprecatedKeys.length;
    }
  }

  /**
   * Đánh giá khả năng phần cứng & API trình duyệt tại thời điểm khởi động (Desktop / Mobile WebView).
   */
  class PreFlightEnvironmentCapabilitiesMatrix {
    probeCapabilities() {
      const storageWriteOk = this.testLocalStorageRoundTrip();
      return {
        userAgentCompact:
          typeof navigator !== 'undefined' ? String(navigator.userAgent || '').slice(0, 110) : 'server',
        indexedDbAvailable: typeof indexedDB !== 'undefined',
        localStorageWritable: storageWriteOk,
        fileSystemAccessApi:
          typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function',
        webAudioAvailable:
          typeof window !== 'undefined' &&
          Boolean(window.AudioContext || window.webkitAudioContext),
        speechSynthesisAvailable:
          typeof window !== 'undefined' && 'speechSynthesis' in window,
        serviceWorkerAvailable:
          typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
        canvas2dSupported: this.testCanvas2dSupport(),
        webCryptoSubtleAvailable:
          typeof crypto !== 'undefined' && Boolean(crypto.subtle),
      };
    }

    testLocalStorageRoundTrip() {
      try {
        if (typeof localStorage === 'undefined') return false;
        const probeKey = '__noir_v38_storage_probe__';
        localStorage.setItem(probeKey, '1');
        const val = localStorage.getItem(probeKey);
        localStorage.removeItem(probeKey);
        return val === '1';
      } catch (_err) {
        return false;
      }
    }

    testCanvas2dSupport() {
      try {
        if (typeof document === 'undefined') return false;
        const c = document.createElement('canvas');
        return Boolean(c && typeof c.getContext === 'function' && c.getContext('2d'));
      } catch (_err) {
        return false;
      }
    }
  }

  /**
   * Trình kiểm tra xung đột CSS / Biến toàn cục hoặc phần tử giao diện bị kẹt bất thường.
   */
  class UiOverlayStuckGuard {
    detectHiddenBlockers() {
      if (typeof document === 'undefined') return { blocked: false, blockers: [] };
      const blockingLoader = document.getElementById('global-ai-blocking-loader');
      const loaderActive = Boolean(blockingLoader && !blockingLoader.classList.contains('hidden'));
      const openModals = Array.from(
        document.querySelectorAll('[id^="modal-"]:not(.hidden)')
      ).map((el) => el.id);

      return {
        loaderActive,
        openModalIds: openModals,
        blocked: loaderActive && openModals.length === 0,
      };
    }

    clearStuckOverlayStates() {
      if (typeof document === 'undefined') return 0;
      let cleared = 0;
      const loader = document.getElementById('global-ai-blocking-loader');
      if (loader && !loader.classList.contains('hidden')) {
        loader.classList.add('hidden');
        cleared += 1;
      }
      if (NS.uiUtils?.hideBlockingLoader) {
        try {
          NS.uiUtils.hideBlockingLoader();
        } catch (_err) {
          // Bỏ qua nếu uiUtils chưa gắn hoàn tất
        }
      }
      return cleared;
    }
  }

  /**
   * Bảng điều phối lưu trữ tạm trước khi đóng/tải lại trang để tránh thất thoát dữ liệu chương đang gõ.
   */
  class PageUnloadEmergencySyncGuard {
    constructor() {
      this.attached = false;
    }

    attachBeforeUnloadHook() {
      if (typeof window === 'undefined' || this.attached) return;
      this.attached = true;

      window.addEventListener('pagehide', () => this.performFastSynchronousSave());
      window.addEventListener('beforeunload', () => this.performFastSynchronousSave());
    }

    performFastSynchronousSave() {
      try {
        NS.chapterManager?.syncEditorToActiveChapter?.();
        const chapters = Array.isArray(NS.chapterManager?.chapters) ? NS.chapterManager.chapters : [];
        if (chapters.length > 0 && typeof localStorage !== 'undefined') {
          const activeChap = NS.chapterManager?.getActiveChapter?.() || chapters[0];
          if (activeChap) {
            localStorage.setItem(
              'noir_v38_last_unload_rescue_chap',
              JSON.stringify({
                id: activeChap.id,
                title: activeChap.displayTitle || activeChap.title || '',
                content: String(activeChap.content || '').slice(0, 120000),
                savedAtIso: new Date().toISOString(),
              })
            );
          }
        }
        NS.pomodoro?.snapshotFocusRecovery?.('page_unload');
      } catch (_err) {
        // Luôn thực thi nhẹ nhàng trong handler unload
      }
    }

    readLastUnloadRescueMarker() {
      try {
        if (typeof localStorage === 'undefined') return null;
        const raw = localStorage.getItem('noir_v38_last_unload_rescue_chap');
        return raw ? JSON.parse(raw) : null;
      } catch (_err) {
        return null;
      }
    }
  }

  /**
   * Trình đồng bộ trạng thái giữa Tab 3 / Mode 5 và các thay đổi trên cây chương Tab 2.
   */
  class ReactiveCrossModuleSynchronizer {
    constructor() {
      this.attached = false;
    }

    attachCrossModuleListeners() {
      if (this.attached || !NS.bus?.on || !NS.constants?.EVENTS) return;
      this.attached = true;
      const E = NS.constants.EVENTS;

      if (E.SCREEN_CHANGED) {
        NS.bus.on(E.SCREEN_CHANGED, (payload) => {
          if (payload?.screenId === 'SCREEN_6_SYSTEM') {
            NS.bootloader?.tab6CardInjector?.mountTab6HealthFooter?.();
          }
        });
      }

      if (E.CHAPTER_CHANGED) {
        NS.bus.on(E.CHAPTER_CHANGED, () => {
          NS.webNovelFeatures?.updateDailyGoalFromActiveProject?.();
          NS.sceneBuilder?.liveBadgeBridge?.refreshAllCommandBadges?.();
        });
      }

      if (E.BIBLE_UPDATED) {
        NS.bus.on(E.BIBLE_UPDATED, () => {
          NS.sceneBuilder?.liveBadgeBridge?.refreshAllCommandBadges?.();
        });
      }
    }
  }

  /**
   * Bộ điều khiển Màn hình Khởi động Bắt buộc Kết nối API Key (xác thực Flash-Lite thấp nhất)
   * và Chọn Thư mục Làm việc Ổ cứng / Thiết bị trước khi được phép vào Web / App.
   */
  class EntryConnectionGateController {
    constructor() {
      this.hasInitialized = false;
      this.isVerifying = false;
      this.isManuallyOpened = false;
      this._hasUnlockedStudio = false;
      this.autoVerifyTimer = null;
      this._lastAutoVerifiedInput = '';
      this.lastVerifyError = '';
      this.lastFolderError = '';
      this._queuedVerifyKey = '';
    }

    getEls() {
      if (typeof document === 'undefined') return {};
      return {
        gate: document.getElementById('app-entry-connection-gate'),
        studioLink: document.getElementById('btn-gate-open-google-studio'),
        keyInput: document.getElementById('gate-input-gemini-api-key'),
        toggleKeyBtn: document.getElementById('btn-gate-toggle-apikey'),
        keyStatus: document.getElementById('gate-apikey-status'),
        reconnectFolderBtn: document.getElementById('btn-gate-reconnect-last-folder'),
        pickFolderBtn: document.getElementById('btn-gate-pick-workspace-folder'),
        mobileWebkitInput: document.getElementById('gate-mobile-folder-picker-input'),
        folderStatus: document.getElementById('gate-folder-status'),
        folderNameEl: document.getElementById('gate-folder-name'),
        step1Badge: document.getElementById('gate-step1-badge'),
        step2Badge: document.getElementById('gate-step2-badge'),
        overallBadge: document.getElementById('gate-overall-lock-badge'),
        chkHasKey: document.getElementById('gate-check-has-key'),
        chkFlashVerified: document.getElementById('gate-check-flashlite-verified'),
        chkFolderSelected: document.getElementById('gate-check-folder-selected'),
        lockSummaryHint: document.getElementById('gate-lock-summary-hint'),
        enterBtn: document.getElementById('btn-gate-enter-studio'),
        supportBiQrBtn: document.getElementById('btn-gate-support-bi-qr'),
      };
    }

    getGateStatus() {
      const router = NS.geminiRouter;
      const fs = NS.fsEngine;
      const activeKey = router?.getEffectiveActiveKey?.() || router?.getApiKey?.() || '';
      const hasKey = Boolean(activeKey && activeKey.trim().length >= 8);
      const flashLiteVerified = Boolean(
        hasKey && router?.isCurrentKeyFlashLiteVerified?.()
      );
      const folderSelected = Boolean(fs?.isConnected?.());
      // v242: Màn hình đăng nhập CHỈ yêu cầu chọn thư mục thật (không ép nối Gemini API lúc mở app; AI sẽ tự mở khung verify khi dùng!)
      const canEnter = folderSelected;
      return {
        hasKey,
        flashLiteVerified,
        folderSelected,
        canEnter,
        activeKey,
        folderName: fs?.getConnectedFolderName?.() || '',
        hasPendingReconnect: Boolean(fs?.hasPendingReconnectHandle?.()),
        pendingFolderName: fs?.getPendingFolderName?.() || '',
        isDesktopFsSupported: Boolean(fs?.isSupported?.()),
        fallbackModeActive: Boolean(fs?.fallbackModeActive),
        lastConnectError: fs?.lastConnectError || '',
      };
    }

    setBackgroundLocked(locked) {
      if (typeof document === 'undefined' || !document.body) return;
      document.body.dataset.appGateLocked = locked ? 'true' : 'false';
      const backgroundTargets = [
        document.querySelector('header'),
        document.getElementById('app-main-workspace'),
        document.getElementById('mobile-bottom-nav'),
        document.getElementById('s15-floating-pomodoro-pill'),
        document.getElementById('s15-floating-audio-pill'),
        document.getElementById('s11-mascot-bi-corner'),
      ];
      backgroundTargets.forEach((el) => {
        if (!el) return;
        try {
          if (locked) {
            el.setAttribute('inert', '');
            el.setAttribute('aria-hidden', 'true');
            el.classList.add('pointer-events-none', 'select-none');
          } else {
            el.removeAttribute('inert');
            el.removeAttribute('aria-hidden');
            el.classList.remove('pointer-events-none', 'select-none');
          }
        } catch (_e) {
          // Bỏ qua trên trình duyệt không hỗ trợ thuộc tính inert
        }
      });
    }

    applyChecklistPill(el, ok, okText, pendingText) {
      if (!el) return;
      const tr = (s) => (NS.i18n?.translateText ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      el.textContent = ok ? `✅ ${tr(okText)}` : `⬜ ${tr(pendingText)}`;
      el.className = ok
        ? 'px-2.5 py-1.5 rounded-xl border border-emerald-500/45 bg-emerald-500/15 text-emerald-300 font-bold text-[11px]'
        : 'px-2.5 py-1.5 rounded-xl border border-zinc-800 bg-zinc-900/90 text-zinc-400 font-semibold text-[11px]';
    }

    refreshUI() {
      const els = this.getEls();
      if (!els.gate) return;
      const st = this.getGateStatus();

      if (els.keyInput && document.activeElement !== els.keyInput && st.activeKey) {
        if (els.keyInput.value !== st.activeKey) {
          els.keyInput.value = st.activeKey;
        }
      }

      this.applyChecklistPill(
        els.chkHasKey,
        st.hasKey,
        '1. Đã có API Key Gemini',
        '1. Chưa có API Key Gemini'
      );
      this.applyChecklistPill(
        els.chkFlashVerified,
        st.flashLiteVerified,
        '2. Đã xác thực Flash-Lite',
        '2. Chờ xác thực Flash-Lite'
      );
      this.applyChecklistPill(
        els.chkFolderSelected,
        st.folderSelected,
        '3. Đã nối thư mục làm việc',
        '3. Chưa chọn thư mục làm việc'
      );

      const tr = (s) => (NS.i18n?.translateText ? NS.i18n.translateText(String(s || '')) : String(s || ''));
      const esc =
        NS.uiUtils?.escapeHtml ||
        ((s) =>
          String(s || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;'));

      if (els.keyStatus && !this.isVerifying) {
        const rec = NS.geminiRouter?.loadFlashLiteVerificationRecord?.();
        if (!st.hasKey) {
          els.keyStatus.innerHTML =
            '<span class="text-amber-300">Chưa có Gemini API Key. Hãy bấm nút Google Studio ở trên để lấy mã rồi dán vào đây.</span>';
        } else if (st.flashLiteVerified && rec) {
          const viaPart = rec.transportType ? ` · ${rec.transportType}` : '';
          const verifiedPlain = tr(
            `✅ Đã xác thực tự động thành công qua mô hình ${rec.modelEndpoint} (${rec.latencyMs || 0}ms${viaPart}).`
          );
          els.keyStatus.innerHTML = `<span data-i18n-ignore="true" class="text-emerald-300 font-bold">${esc(verifiedPlain)}</span>`;
        } else if (this.lastVerifyError) {
          els.keyStatus.innerHTML = `<span data-i18n-ignore="true" class="text-rose-300 font-bold">❌ ${esc(
            tr(this.lastVerifyError)
          )}</span>`;
        } else {
          els.keyStatus.innerHTML =
            '<span class="text-rose-300 font-semibold">⚠️ API Key chưa xác thực thành công. Hãy kiểm tra lại mã khóa rồi dán lại vào ô trên để hệ thống tự động kiểm tra.</span>';
        }
      }

      if (els.reconnectFolderBtn) {
        if (!st.folderSelected && st.hasPendingReconnect && st.pendingFolderName) {
          els.reconnectFolderBtn.classList.remove('hidden');
          els.reconnectFolderBtn.dataset.i18nIgnore = '1';
          els.reconnectFolderBtn.textContent = tr(
            `Mở Lại Thư Mục Đã Nhớ: "${st.pendingFolderName}"`
          );
        } else {
          els.reconnectFolderBtn.classList.add('hidden');
        }
      }

      if (els.pickFolderBtn) {
        delete els.pickFolderBtn.dataset.i18nIgnore;
        els.pickFolderBtn.textContent = tr(
          st.folderSelected
            ? 'Đổi Thư Mục Làm Việc'
            : 'Chọn Thư Mục Làm Việc Trên Thiết Bị'
        );
      }
      const quickDeviceFolderBtn = document.getElementById('btn-gate-open-device-folder-modal');
      if (quickDeviceFolderBtn) {
        if (st.isDesktopFsSupported) {
          quickDeviceFolderBtn.classList.remove('hidden');
        } else {
          quickDeviceFolderBtn.classList.add('hidden');
        }
      }

      if (els.step1Badge) {
        els.step1Badge.textContent = st.flashLiteVerified
          ? 'Đã xác thực'
          : st.hasKey
          ? 'Chờ Flash-Lite'
          : 'Chưa xác thực';
        els.step1Badge.className = st.flashLiteVerified
          ? 'px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/45 text-emerald-300 font-bold text-[10px]'
          : 'px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-300 font-bold text-[10px]';
      }
      if (els.step2Badge) {
        if (st.folderSelected) {
          els.step2Badge.dataset.i18nIgnore = '1';
          els.step2Badge.textContent = tr(`Đã nối: ${st.folderName}`);
        } else {
          delete els.step2Badge.dataset.i18nIgnore;
          els.step2Badge.textContent = 'Chưa chọn thư mục';
        }
        els.step2Badge.className = st.folderSelected
          ? 'px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/45 text-emerald-300 font-bold text-[10px] truncate max-w-[180px]'
          : 'px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-300 font-bold text-[10px]';
      }
      if (els.overallBadge) {
        els.overallBadge.textContent = tr(
          st.canEnter
            ? 'Sẵn sàng vào Studio'
            : 'Chờ chọn thư mục'
        );
        els.overallBadge.className = st.canEnter
          ? 'px-3 py-1 rounded-xl bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 font-extrabold text-[11px]'
          : 'px-3 py-1 rounded-xl bg-amber-500/20 border border-amber-500/50 text-amber-300 font-extrabold text-[11px]';
      }

      if (els.folderStatus) {
        const displayFolderLabel = st.folderSelected
          ? st.folderName
          : st.pendingFolderName
          ? tr(`Đã nhớ từ lần trước: ${st.pendingFolderName}`)
          : tr('Chưa chọn');
        const effectiveErr = this.lastFolderError || st.lastConnectError;
        let statusMsg = '';
        if (st.folderSelected) {
          statusMsg = `<span data-i18n-ignore="true" class="text-emerald-300 font-bold">${esc(tr(`Đã kết nối thư mục: ${st.folderName}`))}</span>`;
        } else if (effectiveErr) {
          statusMsg = `<span data-i18n-ignore="true" class="text-rose-300 font-bold">${esc(tr(effectiveErr))}</span>`;
        } else if (st.hasPendingReconnect && st.pendingFolderName) {
          statusMsg = `<span data-i18n-ignore="true" class="text-amber-300 font-semibold">${esc(tr(`Thư mục phiên trước: ${st.pendingFolderName}`))}</span>`;
        } else {
          statusMsg = `<span class="text-amber-300">${esc(tr('Chưa chọn thư mục làm việc.'))}</span>`;
        }
        const folderPrefix = tr('Thư mục:');
        els.folderStatus.innerHTML = `${statusMsg}<div id="gate-folder-name" data-i18n-ignore="true" class="mt-1 font-monoCode text-[11px] text-zinc-400">${esc(
          `${folderPrefix} ${displayFolderLabel}`
        )}</div>`;
        NS.i18n?.translateElement?.(els.folderStatus);
      }

      if (els.enterBtn) {
        els.enterBtn.disabled = !st.canEnter;
        if (st.canEnter) {
          els.enterBtn.className =
            'w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white border-2 border-emerald-300 font-extrabold text-xs sm:text-sm cursor-pointer transition flex items-center justify-center shrink-0 noir-gate-ready-pulse';
          els.enterBtn.textContent = tr('Vào Studio');
        } else {
          els.enterBtn.className =
            'w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-rose-950/90 text-rose-200 border-2 border-rose-500/75 font-extrabold text-xs sm:text-sm cursor-not-allowed transition flex items-center justify-center shrink-0';
          els.enterBtn.textContent = tr('Chọn thư mục để vào Studio');
        }
      }

      if (els.lockSummaryHint) {
        if (st.canEnter) {
          els.lockSummaryHint.innerHTML = `<span class="text-emerald-300 font-bold">${esc(tr('Đã sẵn sàng vào Studio.'))}</span>`;
        } else {
          els.lockSummaryHint.innerHTML = `<span class="text-amber-300">${esc(tr('Chọn thư mục làm việc để vào Studio.'))}</span>`;
        }
      }

      if (els.gate && NS.i18n?.translateElement) {
        NS.i18n.translateElement(els.gate);
      }
    }

    async runAutoFlashLiteVerify(rawKeyInput = null) {
      clearTimeout(this.autoVerifyTimer);
      const router = NS.geminiRouter;
      const els = this.getEls();
      if (!router) return { ok: false };
      const candidate = router.vaultMgr.sanitizeKeyString(
        rawKeyInput !== null ? rawKeyInput : els.keyInput?.value || router.getEffectiveActiveKey()
      );
      if (!candidate) {
        this.lastVerifyError = '';
        this._queuedVerifyKey = '';
        router.saveApiKey('');
        this.refreshUI();
        return { ok: false, empty: true };
      }

      if (this.isVerifying) {
        this._queuedVerifyKey = candidate;
        return { ok: false, queued: true };
      }

      this.isVerifying = true;
      this.lastVerifyError = '';
      this._queuedVerifyKey = '';
      if (els.keyStatus) {
        els.keyStatus.innerHTML =
          '<span class="text-sky-300 font-semibold">⏳ Đang tự động kiểm tra API Key với mô hình Gemini Flash-Lite thấp nhất (hỗ trợ cả AIza... & AQ....)...</span>';
      }

      try {
        const res = await router.verifyKeyWithLowestFlashLite(candidate, {
          autoSave: true,
          emitEvents: true,
        });
        this._lastAutoVerifiedInput = candidate;
        this.lastVerifyError = res.ok
          ? ''
          : String(res.message || 'Xác thực Flash-Lite thất bại.');
        return res;
      } finally {
        this.isVerifying = false;
        this.refreshUI();
        const queuedNext = this._queuedVerifyKey;
        this._queuedVerifyKey = '';
        if (queuedNext && queuedNext !== candidate) {
          setTimeout(() => {
            this.runAutoFlashLiteVerify(queuedNext);
          }, 30);
        }
      }
    }

    shouldSuppressAutoGate() {
      if (NS.guestMode?.isActive?.()) return true;
      if (this._hasUnlockedStudio) return true;
      const { gate } = this.getEls();
      if (
        gate &&
        gate.classList.contains('hidden') &&
        typeof document !== 'undefined' &&
        document.body?.dataset?.appGateLocked === 'false' &&
        !this.isManuallyOpened
      ) {
        return true;
      }
      return false;
    }

    showGate(manual = false, forceInitial = false) {
      if (!manual && !forceInitial && this.shouldSuppressAutoGate()) {
        this.refreshUI();
        return;
      }
      const { gate } = this.getEls();
      this.isManuallyOpened = Boolean(manual);
      if (manual || forceInitial) {
        this._hasUnlockedStudio = false;
        if (NS.state) NS.state.entryGateUnlocked = false;
      }
      if (gate) {
        gate.classList.remove('hidden');
      }
      this.setBackgroundLocked(true);
      this.refreshUI();
    }

    openGateManual() {
      this._hasUnlockedStudio = false;
      this.showGate(true);
    }

    unlockAndEnterStudio() {
      const st = this.getGateStatus();
      if (!st.canEnter) {
        this.refreshUI();
        NS.uiUtils?.showToast?.(
          '🔒 Bạn phải có API Key đã xác thực Flash-Lite VÀ chọn thư mục làm việc trước khi vào Studio!',
          'warning',
          4000
        );
        return false;
      }
      const { gate } = this.getEls();
      this.isManuallyOpened = false;
      this._hasUnlockedStudio = true;
      if (NS.state) NS.state.entryGateUnlocked = true;
      if (gate) {
        gate.classList.add('hidden');
      }
      this.setBackgroundLocked(false);
      this.refreshUI();
      NS.bus?.emit?.('gate:unlocked', st);
      NS.navigator?.runResponsiveHealthReport?.();
      NS.uiUtils?.showToast?.(
        `✅ Chào mừng trở lại! Đã nối thư mục "${st.folderName}" & Gemini AI sẵn sàng.`,
        'success',
        3200
      );
      return true;
    }

    bindGateEvents() {
      const els = this.getEls();
      if (!els.gate || els.gate.dataset.mod30GateBound === '1') return;
      els.gate.dataset.mod30GateBound = '1';

      if (els.supportBiQrBtn && els.supportBiQrBtn.dataset.gateQrBound !== '1') {
        els.supportBiQrBtn.dataset.gateQrBound = '1';
        els.supportBiQrBtn.addEventListener('click', () => {
          try {
            if (NS.authorCredits?.openVietQrDonateModal) {
              NS.authorCredits.openVietQrDonateModal();
            } else {
              const m = document.getElementById('modal-mod35-credits-hub');
              if (m) {
                m.style.zIndex = '10055';
                m.classList.remove('hidden');
              }
            }
          } catch (_eQr) {}
        });
      }

      const authorPill = document.getElementById('gate-author-attribution-pill');
      if (authorPill && authorPill.dataset.gateAuthorBound !== '1') {
        authorPill.dataset.gateAuthorBound = '1';
        const openAuthorInfo = () => {
          try {
            const m = document.getElementById('modal-mod35-credits-hub');
            if (m) {
              m.style.zIndex = '10055';
              m.classList.remove('hidden');
              NS.authorCredits?.init?.();
              NS.i18n?.translateElement?.(m);
              const closeBtn = document.getElementById('btn-close-modal-mod35');
              if (closeBtn && closeBtn.dataset.gateCloseFallback !== '1') {
                closeBtn.dataset.gateCloseFallback = '1';
                closeBtn.addEventListener('click', () => {
                  m.classList.add('hidden');
                });
              }
              if (m.dataset.gateBackdropFallback !== '1') {
                m.dataset.gateBackdropFallback = '1';
                m.addEventListener('click', (ev) => {
                  if (ev.target === m) m.classList.add('hidden');
                });
              }
              return;
            }
            NS.authorCredits?.openVietQrDonateModal?.();
          } catch (_eAuth) {}
        };
        authorPill.addEventListener('click', openAuthorInfo);
        authorPill.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            openAuthorInfo();
          }
        });
      }

      if (els.toggleKeyBtn && els.keyInput) {
        els.toggleKeyBtn.addEventListener('click', () => {
          const isPwd = els.keyInput.type === 'password';
          els.keyInput.type = isPwd ? 'text' : 'password';
          els.toggleKeyBtn.textContent = isPwd ? '🙈 Ẩn' : '👁️ Hiện';
        });
      }

      if (els.keyInput) {
        const scheduleAutoVerify = (delayMs = 420) => {
          const val =
            NS.geminiRouter?.vaultMgr?.sanitizeKeyString?.(els.keyInput.value) ||
            String(els.keyInput.value || '').trim();
          this.lastVerifyError = '';
          this._lastAutoVerifiedInput = '';
          clearTimeout(this.autoVerifyTimer);
          NS.geminiRouter?.saveApiKey?.(val);
          this.refreshUI();
          if (val.length >= 8) {
            this.autoVerifyTimer = setTimeout(() => {
              this.runAutoFlashLiteVerify(val);
            }, delayMs);
          }
        };

        els.keyInput.addEventListener('input', () => scheduleAutoVerify(420));

        els.keyInput.addEventListener('paste', () => {
          clearTimeout(this.autoVerifyTimer);
          setTimeout(() => {
            const val =
              NS.geminiRouter?.vaultMgr?.sanitizeKeyString?.(els.keyInput.value) ||
              String(els.keyInput.value || '').trim();
            if (val.length >= 8) {
              clearTimeout(this.autoVerifyTimer);
              this.runAutoFlashLiteVerify(val);
            }
          }, 40);
        });

        const triggerImmediateIfPending = () => {
          const val =
            NS.geminiRouter?.vaultMgr?.sanitizeKeyString?.(els.keyInput.value) ||
            String(els.keyInput.value || '').trim();
          if (val.length >= 8 && !NS.geminiRouter?.isCurrentKeyFlashLiteVerified?.() && val !== this._lastAutoVerifiedInput) {
            clearTimeout(this.autoVerifyTimer);
            this.runAutoFlashLiteVerify(val);
          }
        };
        els.keyInput.addEventListener('change', triggerImmediateIfPending);
        els.keyInput.addEventListener('blur', triggerImmediateIfPending);
        els.keyInput.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            triggerImmediateIfPending();
          }
        });
      }

      if (els.reconnectFolderBtn) {
        els.reconnectFolderBtn.addEventListener('click', async () => {
          this.lastFolderError = '';
          const ok = await NS.fsEngine?.reconnectPendingFolder?.();
          if (!ok && NS.fsEngine?.hasPendingReconnectHandle?.()) {
            this.lastFolderError =
              NS.fsEngine?.lastConnectError ||
              'Chưa cấp lại được quyền thư mục cũ — bạn có thể bấm nút bên dưới để chọn thư mục khác.';
          } else if (!ok) {
            await NS.fsEngine?.requestConnectFolder?.(true);
            if (!NS.fsEngine?.isConnected?.()) {
              this.lastFolderError = NS.fsEngine?.lastConnectError || '';
            }
          }
          this.refreshUI();
        });
      }

      if (els.pickFolderBtn) {
        els.pickFolderBtn.addEventListener('click', async () => {
          this.lastFolderError = '';
          if (NS.fsEngine?.isSupported?.()) {
            const ok = await NS.fsEngine.requestConnectFolder(true);
            if (!ok) {
              this.lastFolderError = NS.fsEngine?.lastConnectError || '';
            } else {
              this.lastFolderError = '';
            }
            this.refreshUI();
          } else if (typeof NS.fsEngine?.openDeviceWorkspaceFolderPickerModal === 'function') {
            await NS.fsEngine.openDeviceWorkspaceFolderPickerModal({
              onConnected: () => {
                this.lastFolderError = '';
                this.refreshUI();
              },
            });
            this.refreshUI();
          } else {
            await NS.fsEngine?.connectMobileWorkspaceFolder?.({ folderName: 'TruyenCuaBi' });
            this.refreshUI();
          }
        });
      }

      const quickDeviceFolderBtn = document.getElementById('btn-gate-open-device-folder-modal');
      if (quickDeviceFolderBtn) {
        quickDeviceFolderBtn.addEventListener('click', async () => {
          this.lastFolderError = '';
          if (typeof NS.fsEngine?.openDeviceWorkspaceFolderPickerModal === 'function') {
            await NS.fsEngine.openDeviceWorkspaceFolderPickerModal({
              onConnected: () => {
                this.lastFolderError = '';
                this.refreshUI();
              },
            });
          } else {
            await NS.fsEngine?.connectMobileWorkspaceFolder?.({ folderName: 'TruyenCuaBi' });
          }
          this.refreshUI();
        });
      }

      if (els.mobileWebkitInput) {
        els.mobileWebkitInput.addEventListener('change', async () => {
          this.lastFolderError = '';
          const files = els.mobileWebkitInput.files;
          await NS.fsEngine?.connectMobileWorkspaceFolder?.({
            folderName: files && files.length === 0 ? 'ThuMuc_TieuThuyet' : '',
            fileList: files || null,
          });
          this.refreshUI();
        });
      }

      if (els.enterBtn) {
        els.enterBtn.addEventListener('click', () => {
          this.unlockAndEnterStudio();
        });
      }

      if (NS.bus?.on) {
        const E = NS.constants?.EVENTS || {};
        const syncAndEnforce = () => {
          if (this.shouldSuppressAutoGate()) {
            this.refreshUI();
            return;
          }
          this.refreshUI();
          const st = this.getGateStatus();
          if (!st.canEnter) {
            this.showGate(false);
          }
        };
        NS.bus.on(E.API_KEY_UPDATED || 'ai:api_key_updated', syncAndEnforce);
        NS.bus.on(E.API_KEY_VERIFIED || 'ai:api_key_verified', (payload) => {
          if (payload && payload.verified === true) {
            this.lastVerifyError = '';
          } else if (payload && payload.verified === false && payload.error) {
            this.lastVerifyError = String(payload.error);
          }
          syncAndEnforce();
        });
        NS.bus.on(E.FS_CONNECTED || 'fs:connected', () => {
          this.lastFolderError = '';
          this.refreshUI();
        });
        NS.bus.on('fs:connect_error', (payload) => {
          if (payload && payload.error) {
            this.lastFolderError = String(payload.error);
          }
          this.refreshUI();
        });
        NS.bus.on(E.FS_DISCONNECTED || 'fs:disconnected', syncAndEnforce);
        NS.bus.on('i18n:changed', () => {
          try {
            this.refreshUI();
          } catch {}
        });
      }
      if (typeof window !== 'undefined' && !window.__noirGateI18nListener) {
        window.__noirGateI18nListener = true;
        window.addEventListener('noir:i18n:changed', () => {
          try {
            this.refreshUI();
          } catch {}
        });
      }
    }

    async init() {
      if (this.hasInitialized) return this;
      this.hasInitialized = true;
      this.bindGateEvents();

      if (NS.guestMode?.isActive?.()) {
        this.refreshUI();
        return this;
      }

      // Khởi đầu hiển thị màn hình kết nối để người dùng kiểm tra lại API Key & Thư mục mỗi lần truy cập
      this.showGate(false, true);

      const stInitial = this.getGateStatus();
      if (stInitial.hasKey && !stInitial.flashLiteVerified) {
        // Chạy xác thực ngầm KHÔNG chặn UI (tránh làm liệt nút Ngôn ngữ / Chế độ Khách / Chọn thư mục khi mạng chậm)
        this.runAutoFlashLiteVerify(stInitial.activeKey)
          .then(() => {
            if (!this.shouldSuppressAutoGate()) {
              this.showGate(false);
            }
            this.refreshUI();
          })
          .catch(() => {
            this.refreshUI();
          });
      }

      // Tuyệt đối không tự bật lại Cổng Kết Nối nếu người dùng đã vào Chế độ Khách / Studio trong lúc xác thực ngầm
      if (!this.shouldSuppressAutoGate()) {
        this.showGate(false);
      }
      this.refreshUI();
      return this;
    }
  }

  /**
   * Lớp trung tâm Bộ Khởi Động Tổng Thể Noir Studio v38.0 (mod30).
   */
  class MasterStudioBootloader {
    constructor() {
      this.hasInitialized = false;
      this.telemetryLedger = new BootSequenceTelemetryLedger();
      this.swCoordinator = new ServiceWorkerRegistrationCoordinator('./sw.js');
      this.errorSentinel = new RuntimeErrorSentinelAndAutoRecovery(40);
      this.bridgeBinder = new CrossModuleActionBridgeBinder();
      this.auditor = new SystemIntegrityAuditorEngine();
      this.contractVerifier = new CrossModuleContractVerifier();
      this.regressionGuard = new OverhaulRegressionGuardSuite();
      this.domIdInspector = new DuplicateDomIdAndBindingInspector();
      this.schemaHealer = new WorkspaceSchemaMigrationAndHealer();
      this.eventTracer = new EventBusActivityTracer(80);
      this.capabilitiesMatrix = new PreFlightEnvironmentCapabilitiesMatrix();
      this.overlayStuckGuard = new UiOverlayStuckGuard();
      this.unloadSyncGuard = new PageUnloadEmergencySyncGuard();
      this.crossSync = new ReactiveCrossModuleSynchronizer();
      this.diagSanitizer = new DiagnosticsReportSanitizer();
      this.cacheHygiene = new LegacyCacheHygieneHelper();
      this.diagModal = new SystemDiagnosticsInspectorModal(this);
      this.tab6CardInjector = new Tab6DiagnosticsBarAndEmergencyHotkey(this);
      this.connectionGate = new EntryConnectionGateController();
      this.orchestrator = new PhasedDependencyOrchestrator(
        this.telemetryLedger,
        this.errorSentinel,
        this.bridgeBinder,
        this.swCoordinator
      );
    }

    async boot() {
      if (this.hasInitialized && this.orchestrator.hasBooted) {
        return this.telemetryLedger.getSummaryReport();
      }
      this.hasInitialized = true;

      try { this.eventTracer.attachToEventBus(); } catch (_e1) {}
      try { this.crossSync.attachCrossModuleListeners(); } catch (_e2) {}
      try { this.unloadSyncGuard.attachBeforeUnloadHook(); } catch (_e3) {}
      try { this.tab6CardInjector.attachEmergencyHotkey(); } catch (_e4) {}
      try { this.cacheHygiene.cleanDeprecatedTempKeysOnly(); } catch (_e5) {}

      // ƯU TIÊN SỐ 1 (t = 0ms): Gắn ngay sự kiện các nút trên Cổng Kết Nối (Ủng hộ, Ngôn ngữ,
      // Chế Độ Khách, Chọn Thư Mục, Hiện API Key, Thông tin Tác giả) TRƯỚC KHI chờ 45 module / IndexedDB / SW,
      // bảo đảm không một nút nào bị liệt dù IndexedDB hoặc Service Worker cũ đang bận/chậm!
      try { this.connectionGate.bindGateEvents(); } catch (_eGateEarly) {}
      try { NS.i18n?.init?.(); } catch (_eI18nEarly) {}
      try { NS.guestMode?.init?.(); } catch (_eGuestEarly) {}

      // Bug 12: Ngăn phím Backspace/Delete khi nhấn liên tục ngoài ô nhập gây điều hướng quay lại / tải lại trang web
      if (typeof document !== 'undefined' && !document.body?.dataset?.noirSafeKeyGuard) {
        if (document.body) document.body.dataset.noirSafeKeyGuard = '1';
        document.addEventListener(
          'keydown',
          (ev) => {
            if (ev.key !== 'Backspace' && ev.key !== 'Delete') return;
            const t = ev.target;
            const tag = (t?.tagName || '').toUpperCase();
            const isEditable =
              tag === 'TEXTAREA' ||
              (tag === 'INPUT' &&
                !/^(button|checkbox|radio|submit|reset|file|range|color)$/i.test(
                  t.type || ''
                )) ||
              Boolean(t?.isContentEditable);
            if (!isEditable) {
              ev.preventDefault();
            }
          },
          true
        );
        document.addEventListener(
          'submit',
          (ev) => {
            ev.preventDefault();
          },
          true
        );
      }

      const bootSummary = await this.orchestrator.executeBootSequence();
      try { NS.featureDirectory?.init?.(); } catch (_mod31Err) {}
      try { this.schemaHealer.inspectAndHealWorkspaceIntegrity(); } catch (_schemaErr) {}
      try { this.tab6CardInjector.mountTab6HealthFooter(); } catch (_tab6FootErr) {}
      try { await this.connectionGate.init(); } catch (_gateErr) {}
      try { NS.i18n?.init?.(); } catch (_i18nBootErr) {}

      if (NS.logger?.info) {
        NS.logger.info(
          `[Mod30 Bootloader] Khởi động hoàn tất 31 module trong ${bootSummary.totalBootMs}ms.`
        );
      }

      return bootSummary;
    }

    init() {
      return this.boot();
    }

    runIntegrityAudit() {
      const coreAudit = this.auditor.runFullIntegrityAudit(
        this.swCoordinator,
        this.telemetryLedger
      );
      const contracts = this.contractVerifier.verifyAllContracts();
      const uiOverhaul = this.regressionGuard.runUiStructureVerification();
      const duplicateDom = this.domIdInspector.scanDuplicateElementIds();
      const legacyGlobals = this.domIdInspector.verifyNoLegacyGlobalPolluters();
      const envCapabilities = this.capabilitiesMatrix.probeCapabilities();
      const sentinelHealth = this.errorSentinel.getHealthSnapshot();

      const overallHealthy =
        coreAudit.healthy &&
        contracts.allContractsSatisfied &&
        uiOverhaul.allPassed &&
        duplicateDom.clean &&
        legacyGlobals.clean;

      return {
        ...coreAudit,
        healthy: overallHealthy,
        contracts,
        uiOverhaul,
        duplicateDom,
        legacyGlobals,
        envCapabilities,
        runtimeErrors: sentinelHealth,
        recentEvents: this.eventTracer.getRecentActivity(15),
      };
    }

    runEmergencySelfHeal() {
      this.overlayStuckGuard.clearStuckOverlayStates();
      const schemaResult = this.schemaHealer.inspectAndHealWorkspaceIntegrity();
      this.orchestrator.rebuildRagAndRefreshBadgesAfterChapters();
      this.orchestrator.postBootSynchronizationPass();
      this.bridgeBinder.bindAllMissingBridges();
      this.tab6CardInjector.mountTab6HealthFooter();
      return {
        recoveredAtIso: new Date().toISOString(),
        schemaResult,
        audit: this.runIntegrityAudit(),
      };
    }

    openDiagnosticsModal() {
      return this.diagModal.openModal();
    }

    exportSanitizedDiagnosticsJson() {
      const fullAudit = this.runIntegrityAudit();
      return this.diagSanitizer.sanitizeReportForExport(fullAudit);
    }

    getQuickBootSummary() {
      const modSummary = this.auditor.inspectAllThirtyModules();
      const metrics = this.schemaHealer.collectWorkspaceContentMetrics();
      return {
        hasInitialized: this.hasInitialized,
        hasBooted: this.orchestrator.hasBooted,
        totalBootMs: this.telemetryLedger.getTotalBootMs(),
        loadedModules: `${modSummary.loadedCount}/${modSummary.totalExpected}`,
        capturedRuntimeErrors: this.errorSentinel.capturedErrors.length,
        metrics,
      };
    }
  }

  /**
   * Trình kiểm tra sự sẵn sàng kết nối của toàn bộ các luồng nghiệp vụ trọng tâm end-to-end.
   */
  class EndToEndWorkflowReadinessVerifier {
    verifyAllCriticalWorkflows() {
      if (typeof document === 'undefined') {
        return { ready: false, reason: 'missing_dom' };
      }

      const verifyIds = (ids) => ids.every((id) => Boolean(document.getElementById(id)));

      const workflows = {
        sixScreenNavigation: {
          label: 'Điều hướng 6 Màn hình Desktop & Mobile PWA',
          ready:
            typeof NS.navigator?.navigateToScreen === 'function' &&
            document.querySelectorAll('.s14-nav-tab[data-s14-tab]').length >= 12,
        },
        editorAndApprovalFlow: {
          label: 'Soạn thảo Tab 1, Chuẩn hóa thoại & Duyệt bản thảo sạch',
          ready:
            verifyIds(['textarea-chapter-content', 'input-chapter-title', 'btn-approve-chapter', 'modal-approve-chapter-smart']) &&
            typeof NS.chapterManager?.createNewChapter === 'function' &&
            typeof NS.editorTools?.auditDialogueQuoteConsistency === 'function',
        },
        aiTwoStepSynthesisFlow: {
          label: 'Quy trình AI 2 Bước (Prompt Tổng -> Xác nhận chọn mô hình)',
          ready:
            verifyIds([
              'btn-open-fullscreen-ai-command',
              's18-fullscreen-prompt-textarea',
              'btn-run-master-prompt-synthesis',
              'modal-confirm-synthesized-prompt',
              'confirm-modal-model-select',
              'confirm-model-lite-warning',
              'btn-execute-official-novel-prompt',
            ]) &&
            typeof NS.promptSynthesizer?.runStep1MasterSynthesis === 'function' &&
            typeof NS.promptSynthesizer?.executeStep2OfficialNovelPrompt === 'function',
        },
        tab3AndMode5PlotDiagram: {
          label: 'Tab 3 Menu 5 Chế độ & Chế độ 5 Biểu đồ Cốt Truyện SVG',
          ready:
            verifyIds([
              's20-quad-tab-selector',
              's20-quad-output-textarea',
              'btn-tab3-append-to-manuscript',
              'btn-tab3-replace-manuscript',
              'btn-tab3-copy-output',
              'mode5-plot-diagram-studio',
              'mode5-svg-canvas-Stage',
            ]) && typeof NS.mode5Studio?.generateDiagramAndTimeline === 'function',
        },
        googleDocsAiDiffReview: {
          label: 'Duyệt Màu Đoạn AI Viết kiểu Google Docs tại Tab 1',
          ready:
            verifyIds(['ai-diff-review-toolbar', 'ai-diff-review-surface', 'btn-ai-diff-accept-all', 'btn-ai-diff-reject-all']) &&
            typeof NS.aiDiff?.applyAIOutputToManuscriptWithDiff === 'function',
        },
        bidirectionalPomodoroSync: {
          label: 'Đồng hồ Pomodoro Đồng bộ 2 chiều (Tab 5 <-> Thanh Nổi)',
          ready:
            verifyIds(['s14-panel-pomodoro-box', 's15-floating-pomodoro-pill']) &&
            typeof NS.pomodoro?.toggleStartPause === 'function',
        },
        versionTimeMachineAndPdfFont: {
          label: 'Kho Phiên Bản Preview/Khôi phục & Xuất PDF chọn Font/Size',
          ready:
            verifyIds([
              'version-history-list-container',
              'version-preview-content-box',
              'modal-fullscreen-version-preview',
              'export-pdf-font-family',
              'export-pdf-font-size',
            ]) &&
            typeof NS.versionVault?.createSnapshot === 'function' &&
            typeof NS.exporter?.exportPdf === 'function',
        },
        tutorialVideoAndWebNovelTools: {
          label: 'Video Hướng Dẫn 60FPS Có Phụ Đề & Công cụ Ngũ quan WebNovel',
          ready:
            verifyIds(['btn-s6-card-tutorial', 'modal-tutorial-changelog-az', 'modal-sensory-and-author-notes', 'passive-lore-whisper-bar']) &&
            typeof NS.tutorialAndChangelog?.openModal === 'function' &&
            typeof NS.webNovelFeatures?.diagnoseChapterOpeningAndHook === 'function',
        },
        entryConnectionGateAndCollapsibles: {
          label: 'Màn hình Kết Nối API Flash-Lite & Thư mục + Thanh Rút Gọn Mặc Định',
          ready:
            verifyIds([
              'app-entry-connection-gate',
              'btn-gate-open-google-studio',
              'gate-input-gemini-api-key',
              'btn-gate-pick-workspace-folder',
              'btn-gate-enter-studio',
              's15-floating-audio-pill',
            ]) && typeof NS.connectionGate?.getGateStatus === 'function',
        },
      };

      const entries = Object.values(workflows);
      const passedCount = entries.filter((w) => w.ready).length;
      return {
        allReady: passedCount === entries.length,
        passedCount,
        totalCount: entries.length,
        workflows,
      };
    }
  }

  /**
   * Kiểm tra tài nguyên Font, SVG & WebStorage ngoại tuyến giúp đảm bảo hoạt động khi mất mạng.
   */
  class OfflineReadinessAndAssetInspector {
    inspectOfflineAssets() {
      const fontsLoaded =
        typeof document !== 'undefined' && document.fonts
          ? document.fonts.size || 0
          : 0;
      const manifestLink =
        typeof document !== 'undefined'
          ? document.querySelector('link[rel="manifest"]')?.getAttribute('href') || ''
          : '';
      const prefersDarkClass =
        typeof document !== 'undefined'
          ? document.documentElement.classList.contains('dark')
          : true;

      return {
        manifestDeclared: Boolean(manifestLink),
        manifestHref: manifestLink,
        documentFontsCount: fontsLoaded,
        darkThemeActive: prefersDarkClass,
        indexedDbSupported: typeof indexedDB !== 'undefined',
      };
    }

    formatHumanReadableBootReport(bootloaderRef) {
      const summary = bootloaderRef.getQuickBootSummary();
      const wf = bootloaderRef.workflowVerifier.verifyAllCriticalWorkflows();
      const offline = this.inspectOfflineAssets();
      return [
        `=== BÁO CÁO TRẠNG THÁI NOIR STUDIO v38.0 ===`,
        `• Thời gian khởi động: ${summary.totalBootMs} ms`,
        `• Mô-đun hoạt động: ${summary.loadedModules}`,
        `• Lỗi runtime ghi nhận: ${summary.capturedRuntimeErrors}`,
        `• Số chương hiện có: ${summary.metrics.chapterCount} (${summary.metrics.totalWords} từ)`,
        `• Số phiên bản Time-Machine: ${summary.metrics.versionSnapshotsCount}`,
        `• Luồng nghiệp vụ sẵn sàng: ${wf.passedCount}/${wf.totalCount}`,
        `• Manifest PWA: ${offline.manifestDeclared ? offline.manifestHref : 'Chưa khai báo'}`,
      ].join('\n');
    }
  }

  /**
   * Giám sát xung đột phím tắt toàn cục & đo độ trễ phản hồi từng pha khởi động.
   */
  class ModuleWatchdogAndShortcutAuditor {
    constructor() {
      this.registeredShortcutBindings = [
        { combo: 'Ctrl+S', owner: 'mod09', description: 'Lưu 3 tầng & chụp mốc nhanh' },
        { combo: 'Ctrl+Z / Ctrl+Y', owner: 'mod09', description: 'Hoàn tác / Làm lại sâu' },
        { combo: 'Ctrl+F', owner: 'mod23', description: 'Mở/Đóng thanh Tìm kiếm & Thay thế Tab 1' },
        { combo: 'F11', owner: 'mod29/mod22', description: 'Bật/Tắt chế độ Tập trung Zen Mode' },
        { combo: 'Alt+1 .. Alt+6', owner: 'mod29', description: 'Chuyển nhanh 6 Màn hình chính' },
        { combo: 'Alt+ArrowLeft / Right', owner: 'mod29', description: 'Lùi / Tiến màn hình liền kề' },
        { combo: 'Escape', owner: 'mod03', description: 'Đóng hộp thoại nổi trên cùng' },
        { combo: 'Ctrl+Shift+Alt+R', owner: 'mod30', description: 'Phục hồi giao diện khẩn cấp' },
      ];
    }

    getShortcutAllocationTable() {
      return this.registeredShortcutBindings.slice();
    }

    detectSlowBootPhases(bootSummary, slowThresholdMs = 350) {
      const steps = Array.isArray(bootSummary?.steps) ? bootSummary.steps : [];
      const slowSteps = steps.filter((s) => Number(s.durationMs || 0) >= slowThresholdMs);
      return {
        thresholdMs: slowThresholdMs,
        slowStepsCount: slowSteps.length,
        slowSteps,
      };
    }

    buildPortableDiagnosticHtmlCard(bootloaderRef) {
      const reportText = bootloaderRef.generateHumanReadableStatusSummary();
      const safe = reportText
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      return `<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8"><title>Chẩn Đoán Noir Studio v38.0</title></head>
<body style="font-family:monospace;background:#090d14;color:#e2e8f0;padding:24px;">
<h2 style="color:#34d399;">Noir Studio — Báo Cáo Toàn Vẹn 30 Module</h2>
<pre style="white-space:pre-wrap;background:#111827;padding:16px;border-radius:10px;">${safe}</pre>
</body>
</html>`;
    }
  }

  /**
   * Trình nhắc sao lưu nhẹ nhàng theo phiên viết dài (không làm gián đoạn mạch sáng tác).
   */
  class SessionBackupCadenceMonitor {
    constructor(intervalMinutes = 30) {
      this.intervalMinutes = intervalMinutes;
      this.sessionStartedMs = Date.now();
      this.lastBackupNotifiedMs = Date.now();
      this.timerHandle = null;
    }

    startGentleMonitor() {
      if (this.timerHandle || typeof setInterval === 'undefined') return;
      const periodMs = Math.max(5, this.intervalMinutes) * 60 * 1000;
      this.timerHandle = setInterval(() => {
        const now = Date.now();
        if (now - this.lastBackupNotifiedMs < periodMs) return;
        this.lastBackupNotifiedMs = now;
        const chapsCount = NS.chapterManager?.chapters?.length || 0;
        const hasDiskFolder = Boolean(NS.fsEngine?.hasActiveDirectoryHandle?.());
        if (chapsCount > 0 && !hasDiskFolder && NS.uiUtils?.showToast) {
          NS.uiUtils.showToast(
            'Mẹo bảo vệ bản thảo: Bạn có thể bấm "Ổ cứng" hoặc sao lưu .JSON ở Tab 2 để lưu thêm 1 bản trên máy.',
            'info',
            4500
          );
        }
      }, periodMs);
    }

    stopMonitor() {
      if (this.timerHandle) {
        clearInterval(this.timerHandle);
        this.timerHandle = null;
      }
    }

    getElapsedSessionMinutes() {
      return Math.round((Date.now() - this.sessionStartedMs) / 60000);
    }
  }

  /**
   * Bộ điều phối đa ngôn ngữ toàn hệ thống (Tiếng Việt gốc + EN / zh-CN / zh-TW / KO / JA).
   * Tự động chụp snapshot DOM bằng WeakMap để khôi phục nguyên bản 100% khi quay về Tiếng Việt
   * và tuyệt đối không chạm vào nội dung tiểu thuyết người dùng đang soạn thảo.
   */
  const STUDIO_LOCALE_RULES = Object.freeze({
    vi: Object.freeze({
      intlLocale: 'vi-VN',
      dateOrder: 'DMY',
      dateSep: '/',
      monthDayOrder: 'DM',
      monthDaySep: '/',
      hour12: false,
      amLabel: 'SA',
      pmLabel: 'CH',
      defaultClockFormatId: 'DMY_HMS',
      todayLabel: 'Hôm nay',
      weekdayShort: Object.freeze(['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']),
      timePrefix: 'Giờ ',
      timeSuffix: '',
      languageHeader: '🌐 Chọn Ngôn Ngữ',
    }),
    en: Object.freeze({
      intlLocale: 'en-US',
      dateOrder: 'MDY',
      dateSep: '/',
      monthDayOrder: 'MD',
      monthDaySep: '/',
      hour12: true,
      amLabel: 'AM',
      pmLabel: 'PM',
      defaultClockFormatId: 'MDY_HMS_12H',
      todayLabel: 'Today',
      weekdayShort: Object.freeze(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']),
      timePrefix: '',
      timeSuffix: ' Time',
      languageHeader: '🌐 Select Language',
    }),
    'zh-CN': Object.freeze({
      intlLocale: 'zh-CN',
      dateOrder: 'YMD',
      dateSep: '/',
      monthDayOrder: 'MD',
      monthDaySep: '/',
      hour12: false,
      amLabel: '上午',
      pmLabel: '下午',
      defaultClockFormatId: 'YMD_SLASH_HMS',
      todayLabel: '今天',
      weekdayShort: Object.freeze(['周日', '周一', '周二', '周三', '周四', '周五', '周六']),
      timePrefix: '',
      timeSuffix: '时间',
      languageHeader: '🌐 选择界面语言',
    }),
    'zh-TW': Object.freeze({
      intlLocale: 'zh-TW',
      dateOrder: 'YMD',
      dateSep: '/',
      monthDayOrder: 'MD',
      monthDaySep: '/',
      hour12: false,
      amLabel: '上午',
      pmLabel: '下午',
      defaultClockFormatId: 'YMD_SLASH_HMS',
      todayLabel: '今天',
      weekdayShort: Object.freeze(['週日', '週一', '週二', '週三', '週四', '週五', '週六']),
      timePrefix: '',
      timeSuffix: '時間',
      languageHeader: '🌐 選擇介面語言',
    }),
    ko: Object.freeze({
      intlLocale: 'ko-KR',
      dateOrder: 'YMD',
      dateSep: '.',
      monthDayOrder: 'MD',
      monthDaySep: '.',
      hour12: false,
      amLabel: '오전',
      pmLabel: '오후',
      defaultClockFormatId: 'YMD_DOT_HMS',
      todayLabel: '오늘',
      weekdayShort: Object.freeze(['일', '월', '화', '수', '목', '금', '토']),
      timePrefix: '',
      timeSuffix: ' 시간',
      languageHeader: '🌐 언어 선택',
    }),
    ja: Object.freeze({
      intlLocale: 'ja-JP',
      dateOrder: 'YMD',
      dateSep: '/',
      monthDayOrder: 'MD',
      monthDaySep: '/',
      hour12: false,
      amLabel: '午前',
      pmLabel: '午後',
      defaultClockFormatId: 'YMD_SLASH_HMS',
      todayLabel: '今日',
      weekdayShort: Object.freeze(['日', '月', '火', '水', '木', '金', '土']),
      timePrefix: '',
      timeSuffix: '時間',
      languageHeader: '🌐 言語を選択',
    }),
  });

  class NoirMultiLanguageController {
    constructor() {
      this.storageKey = 'bi_novel_ui_lang_v1';
      this.baseMeta = Object.freeze({
        code: 'vi',
        flag: '🇻🇳',
        nativeName: 'Tiếng Việt',
        shortLabel: 'VI',
        htmlLang: 'vi',
        version: '1.0.0',
      });
      this.packOrder = ['en', 'zh-CN', 'zh-TW', 'ko', 'ja'];
      this.currentLang = 'vi';
      this.origTextMap = typeof WeakMap === 'function' ? new WeakMap() : null;
      this.origAttrMap = typeof WeakMap === 'function' ? new WeakMap() : null;
      this.origDocTitle = '';
      this.lastAppliedDocTitle = '';
      this.preparedPhrasesCache = {};
      this.lowerExactCache = {};
      this.translateCache = Object.create(null);
      this._reverseExactMap = null;
      this.translatableAttrs = ['placeholder', 'title', 'aria-label', 'data-noir-hover-title', 'label', 'alt'];
      this._pendingTranslateRoots = new Set();
      this.observer = null;
      this.observerDisabled = true;
      this.isApplying = false;
      this.popoverEl = null;
      this.activeTriggerEl = null;
      this.initialized = false;
      [
        'getLanguage',
        'getLocaleConfig',
        'getIntlLocale',
        'formatNumber',
        'formatDate',
        'formatMonthDay',
        'formatTime',
        'formatDateTime',
        'formatWeekdayShort',
        'formatTodayLabel',
        'formatZoneDisplayName',
        'getPack',
        'getMeta',
        'reformatDatesInText',
        'translateText',
        'translatePromptFrame',
        'syncDefaultInputValues',
        'translateElement',
        'setLanguage',
        'syncDocumentTitle',
      ].forEach((fn) => {
        if (typeof this[fn] === 'function') {
          this[fn] = this[fn].bind(this);
        }
      });
      this.excludedSelector = [
        'script',
        'style',
        'noscript',
        'svg',
        'textarea',
        'code',
        'pre',
        'template',
        '[contenteditable="true"]',
        '[contenteditable=""]',
        '[data-i18n-ignore]',
        '[data-i18n-active-name]',
        '#bi-i18n-floating-popover',
        '#textarea-chapter-content',
        '#input-chapter-title',
        '#s18-minimal-chapter-title',
        '#s18-fullscreen-prompt-textarea',
        '#input-ai-command-prompt',
        '#s20-quad-output-textarea',
        '#tab4-story-bible-content',
        '#tab4-bible-structure-template',
        '#tab4-banned-cliches-input',
        '#mod27-chat-messages-box',
        '#rag-search-results button',
        '#rag-search-results .rag-snippet-body',
        '#version-preview-content-box [data-i18n-ignore]',
        '#scratchpad-textarea',
        '#chapter-tree-container .chapter-title-text',
        '#chapter-tree-container input',
        '#chapter-tree-container [data-chapter-title]',
        '.live-mini-ui-stage',
        '#mod28-live-mirror-scale-wrapper',
        '.noir-user-prose',
        '[data-user-manuscript="true"]',
      ].join(', ');
      this.attrExcludedSelector = [
        '[data-i18n-ignore]',
        '#bi-i18n-floating-popover',
        '.live-mini-ui-stage',
        '#mod28-live-mirror-scale-wrapper',
      ].join(', ');
    }

    getPack(code = this.currentLang) {
      if (!code || code === 'vi') return null;
      return NS.i18nPacks && NS.i18nPacks[code] ? NS.i18nPacks[code] : null;
    }

    getMeta(code = this.currentLang) {
      if (!code || code === 'vi') return this.baseMeta;
      const pack = this.getPack(code);
      return (pack && pack.meta) || this.baseMeta;
    }

    getLocaleConfig(code = this.currentLang) {
      return STUDIO_LOCALE_RULES[code] || STUDIO_LOCALE_RULES.vi;
    }

    getIntlLocale(code = this.currentLang) {
      return this.getLocaleConfig(code).intlLocale || 'vi-VN';
    }

    _coerceDate(input) {
      if (input instanceof Date) return Number.isNaN(input.getTime()) ? new Date() : input;
      if (typeof input === 'number' || typeof input === 'string') {
        const d = new Date(input);
        return Number.isNaN(d.getTime()) ? new Date() : d;
      }
      return new Date();
    }

    _pad2(n) {
      return String(Math.max(0, Number(n) || 0)).padStart(2, '0');
    }

    formatNumber(value, code = this.currentLang) {
      let raw = value;
      if (typeof raw === 'string') {
        const s = raw.trim();
        if (/^-?\d{1,3}(?:\.\d{3})+$/.test(s) || /^-?\d{1,3}(?:,\d{3})+$/.test(s)) {
          raw = s.replace(/[.,]/g, '');
        }
      }
      const num = Number(raw);
      if (!Number.isFinite(num)) return String(value ?? '');
      return num.toLocaleString(this.getIntlLocale(code));
    }

    formatDate(input, code = this.currentLang) {
      const cfg = this.getLocaleConfig(code);
      let year, month, day;
      if (input && typeof input === 'object' && !(input instanceof Date) && 'year' in input) {
        year = Number(input.year);
        month = Number(input.month);
        day = Number(input.day);
      } else {
        const d = this._coerceDate(input);
        year = d.getFullYear();
        month = d.getMonth() + 1;
        day = d.getDate();
      }
      const yyyy = String(year).padStart(4, '0');
      const mm = this._pad2(month);
      const dd = this._pad2(day);
      const sep = cfg.dateSep || '/';
      if (cfg.dateOrder === 'MDY') return `${mm}${sep}${dd}${sep}${yyyy}`;
      if (cfg.dateOrder === 'YMD') return `${yyyy}${sep}${mm}${sep}${dd}`;
      return `${dd}${sep}${mm}${sep}${yyyy}`;
    }

    formatMonthDay(input, code = this.currentLang) {
      const cfg = this.getLocaleConfig(code);
      const d = this._coerceDate(input);
      const mm = this._pad2(d.getMonth() + 1);
      const dd = this._pad2(d.getDate());
      const sep = cfg.monthDaySep || '/';
      return cfg.monthDayOrder === 'MD' ? `${mm}${sep}${dd}` : `${dd}${sep}${mm}`;
    }

    formatTime(input, options = {}, code = this.currentLang) {
      const cfg = this.getLocaleConfig(code);
      let hours, minutes, seconds;
      if (input && typeof input === 'object' && !(input instanceof Date) && 'hour' in input) {
        hours = Number(input.hour);
        minutes = Number(input.minute);
        seconds = Number(input.second || 0);
      } else {
        const d = this._coerceDate(input);
        hours = d.getHours();
        minutes = d.getMinutes();
        seconds = d.getSeconds();
      }
      const includeSeconds = options.seconds !== false;
      const use12h = typeof options.hour12 === 'boolean' ? options.hour12 : Boolean(cfg.hour12);
      const mi = this._pad2(minutes);
      const ss = this._pad2(seconds);
      if (use12h) {
        const ampm = hours >= 12 ? (cfg.pmLabel || 'PM') : (cfg.amLabel || 'AM');
        const h12 = this._pad2(hours % 12 || 12);
        return includeSeconds ? `${h12}:${mi}:${ss} ${ampm}` : `${h12}:${mi} ${ampm}`;
      }
      const hh = this._pad2(hours);
      return includeSeconds ? `${hh}:${mi}:${ss}` : `${hh}:${mi}`;
    }

    formatDateTime(input, options = {}, code = this.currentLang) {
      const dateStr = this.formatDate(input, code);
      const timeStr = this.formatTime(input, options, code);
      const sep = options.separator || ' ';
      return `${dateStr}${sep}${timeStr}`;
    }

    formatWeekdayShort(input, code = this.currentLang) {
      const cfg = this.getLocaleConfig(code);
      const d = this._coerceDate(input);
      const arr = cfg.weekdayShort;
      return Array.isArray(arr) && arr[d.getDay()] ? arr[d.getDay()] : '';
    }

    formatTodayLabel(code = this.currentLang) {
      return this.getLocaleConfig(code).todayLabel || 'Hôm nay';
    }

    formatZoneDisplayName(rawViName, code = this.currentLang) {
      const raw = String(rawViName || '').trim();
      if (!raw) return '';
      if (!code || code === 'vi') return raw;
      const translatedDirect = this.translateText(raw, code);
      if (translatedDirect !== raw && !/[À-ỹ]/.test(translatedDirect)) {
        return translatedDirect;
      }
      const cityOnly = raw.replace(/^Giờ\s+/i, '').trim();
      const cfg = this.getLocaleConfig(code);
      const translatedCity = this.translateText(cityOnly, code);
      const resolvedCity = (translatedCity && translatedCity !== cityOnly) ? translatedCity : cityOnly;
      if (/^Giờ\s+/i.test(raw)) {
        return `${cfg.timePrefix || ''}${resolvedCity}${cfg.timeSuffix || ''}`.trim();
      }
      return resolvedCity;
    }

    reformatDatesInText(text, code = this.currentLang) {
      if (typeof text !== 'string' || !text || !code || code === 'vi') return text;
      const cfg = this.getLocaleConfig(code);
      let out = text;
      if (/\bDD\/MM\/YYYY\b/i.test(out)) {
        const sep = cfg.dateSep || '/';
        const token =
          cfg.dateOrder === 'MDY'
            ? `MM${sep}DD${sep}YYYY`
            : cfg.dateOrder === 'YMD'
              ? `YYYY${sep}MM${sep}DD`
              : `DD${sep}MM${sep}YYYY`;
        out = out.replace(/\bDD\/MM\/YYYY\b/gi, token);
      }
      if (!/\d{1,2}\/\d{1,2}\/\d{4}/.test(out)) return out;
      return out.replace(/(^|[^\d/])(\d{1,2})\/(\d{1,2})\/(\d{4})(?=$|[^\d/])/g, (full, pre, ddRaw, mmRaw, yyyy) => {
        const dNum = Number(ddRaw);
        const mNum = Number(mmRaw);
        if (dNum < 1 || dNum > 31 || mNum < 1 || mNum > 12) return full;
        const dd = this._pad2(dNum);
        const mm = this._pad2(mNum);
        const sep = cfg.dateSep || '/';
        if (cfg.dateOrder === 'MDY') return `${pre}${mm}${sep}${dd}${sep}${yyyy}`;
        if (cfg.dateOrder === 'YMD') return `${pre}${yyyy}${sep}${mm}${sep}${dd}`;
        return full;
      });
    }

    getSupportedLanguages() {
      const list = [this.baseMeta];
      for (let i = 0; i < this.packOrder.length; i++) {
        const pack = this.getPack(this.packOrder[i]);
        if (pack && pack.meta) list.push(pack.meta);
      }
      return list;
    }

    getLanguage() {
      return this.currentLang;
    }

    readStoredLang() {
      try {
        const saved = globalScope.localStorage?.getItem(this.storageKey);
        if (saved === 'vi') return 'vi';
        if (saved && this.packOrder.includes(saved) && this.getPack(saved)) {
          return saved;
        }
      } catch (_readErr) {}
      return 'vi';
    }

    saveStoredLang(code) {
      try {
        globalScope.localStorage?.setItem(this.storageKey, code);
      } catch (_saveErr) {}
    }

    hasNonAsciiOrViText(str) {
      if (!str || str.length < 2) return false;
      if (/\d{1,2}\/\d{1,2}\/\d{4}/.test(str)) return true;
      if (/^[\d\s.,:/+\-–—•·|()[\]{}<>%?!@#$%^&*=~`"';\\]+$/.test(str)) return false;
      if (/^https?:\/\/\S+$/i.test(str)) return false;
      return /[A-Za-zÀ-ỹ\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/.test(str);
    }

    _stripPictographsForI18nKey(str) {
      if (!str || typeof str !== 'string') return '';
      if (NS.cleanUiGuard?.stripDecorativeEmoji) {
        return NS.cleanUiGuard.stripDecorativeEmoji(str).replace(/\s+/g, ' ').trim();
      }
      return str
        .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\uFE0E\u200D]/gu, '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    _ensureReverseExactMap() {
      if (this._reverseExactMap) return this._reverseExactMap;
      const rev = new Map();
      const revLower = new Map();
      for (let p = 0; p < this.packOrder.length; p++) {
        const pack = this.getPack(this.packOrder[p]);
        const ex = pack?.exact;
        if (!ex) continue;
        const keys = Object.keys(ex);
        for (let i = 0; i < keys.length; i++) {
          const viKey = keys[i];
          const trVal = ex[viKey];
          if (typeof trVal !== 'string' || !trVal || trVal === viKey) continue;
          const normTr = trVal.replace(/\s+/g, ' ').trim();
          if (!normTr) continue;
          if (!rev.has(normTr)) rev.set(normTr, viKey);
          const lowTr = normTr.toLowerCase();
          if (!revLower.has(lowTr)) revLower.set(lowTr, viKey);
          const strippedTr = this._stripPictographsForI18nKey(normTr);
          const strippedVi = this._stripPictographsForI18nKey(viKey);
          if (strippedTr && strippedVi) {
            if (!rev.has(strippedTr)) rev.set(strippedTr, strippedVi);
            const lowStrippedTr = strippedTr.toLowerCase();
            if (!revLower.has(lowStrippedTr)) revLower.set(lowStrippedTr, strippedVi);
          }
        }
      }
      this._reverseExactMap = { exact: rev, lower: revLower };
      return this._reverseExactMap;
    }

    resolveCanonicalViSource(rawText) {
      if (typeof rawText !== 'string' || !rawText) return rawText;
      // Nếu chuỗi đã chứa dấu tiếng Việt thật (không phải bản dịch ngoại ngữ) → giữ nguyên tức thì O(1)
      if (/[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵÀÁẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬĐÈÉẺẼẸÊẾỀỂỄỆÌÍỈĨỊÒÓỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÙÚỦŨỤƯỨỪỬỮỰỲÝỶỸỴ]/.test(rawText)) {
        return rawText;
      }
      const wsMatch = rawText.match(/^(\s*)([\s\S]*?)(\s*)$/);
      const lead = wsMatch ? wsMatch[1] : '';
      const core = wsMatch ? wsMatch[2] : rawText;
      const trail = wsMatch ? wsMatch[3] : '';
      if (!core || core.length < 2) return rawText;
      const norm = core.replace(/\s+/g, ' ').trim();
      const rev = this._ensureReverseExactMap();
      let viKey = rev.exact.get(norm) || rev.lower.get(norm.toLowerCase()) || '';
      if (viKey) return lead + viKey + trail;
      // Thử tách tiền tố emoji/ký hiệu dẫn đầu (VD: "⚡ Real-Time Tools" → "⚡ " + rev["Real-Time Tools"])
      const mSym = norm.match(/^([\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\u200D•·➤►▶◀←→]+\s+)(.+)$/u);
      if (mSym) {
        const innerNorm = mSym[2].trim();
        const innerVi = rev.exact.get(innerNorm) || rev.lower.get(innerNorm.toLowerCase()) || '';
        if (innerVi) return lead + mSym[1] + innerVi + trail;
      }
      return rawText;
    }

    getPreparedPhrases(code, pack) {
      if (!pack || !Array.isArray(pack.phrases)) return [];
      if (this.preparedPhrasesCache[code]) return this.preparedPhrasesCache[code];
      const sorted = pack.phrases
        .filter((pair) => Array.isArray(pair) && typeof pair[0] === 'string' && pair[0].length > 0)
        .slice()
        .sort((a, b) => b[0].length - a[0].length);
      this.preparedPhrasesCache[code] = sorted;
      return sorted;
    }

    translateText(rawText, code = this.currentLang) {
      if (typeof rawText !== 'string' || !rawText) return rawText;
      if (!code || code === 'vi') {
        // Khi chuyển về tiếng Việt hoặc cần phục hồi nguồn chuẩn từ chuỗi ngoại ngữ đã render
        return rawText;
      }
      const pack = this.getPack(code);
      if (!pack) return rawText;

      // v199: O(1) Bounded Memoization Cache giúp chuyển ngôn ngữ & mở modal nhanh >100x (0% giật lag!)
      let langCache = this.translateCache[code];
      if (!langCache) {
        langCache = new Map();
        this.translateCache[code] = langCache;
      }
      if (langCache.has(rawText)) {
        return langCache.get(rawText);
      }

      const result = this._translateTextUncached(rawText, code, pack);
      if (langCache.size >= 8000) {
        langCache.clear();
      }
      langCache.set(rawText, result);
      return result;
    }

    _translateTextUncached(rawText, code, pack) {
      const wsMatch = rawText.match(/^(\s*)([\s\S]*?)(\s*)$/);
      const lead = wsMatch ? wsMatch[1] : '';
      const core = wsMatch ? wsMatch[2] : rawText;
      const trail = wsMatch ? wsMatch[3] : '';
      if (!core || !this.hasNonAsciiOrViText(core)) return rawText;

      let norm = core.replace(/\s+/g, ' ').trim();
      let sourceHasViOrToken = /[À-ỹ]/.test(norm) || /\bDD\/MM\/YYYY\b/i.test(norm);
      const exactMap = pack.exact || {};

      if (Object.prototype.hasOwnProperty.call(exactMap, core)) {
        const res = sourceHasViOrToken ? this.reformatDatesInText(exactMap[core], code) : exactMap[core];
        return lead + res + trail;
      }
      if (Object.prototype.hasOwnProperty.call(exactMap, norm)) {
        const res = sourceHasViOrToken ? this.reformatDatesInText(exactMap[norm], code) : exactMap[norm];
        return lead + res + trail;
      }

      // v199: Nếu đầu vào đang là chuỗi đã dịch ở ngoại ngữ KHÁC (VD: đang ở EN/ZH-CN chuyển sang JA/KO),
      // tự truy hồi về nguồn Tiếng Việt chuẩn để KHÔNG BAO GIỜ kẹt ở ngôn ngữ chuyển lần 1!
      if (!sourceHasViOrToken) {
        const canonical = this.resolveCanonicalViSource(core);
        if (canonical && canonical !== core) {
          const canonNorm = canonical.replace(/\s+/g, ' ').trim();
          if (Object.prototype.hasOwnProperty.call(exactMap, canonical)) {
            return lead + this.reformatDatesInText(exactMap[canonical], code) + trail;
          }
          if (Object.prototype.hasOwnProperty.call(exactMap, canonNorm)) {
            return lead + this.reformatDatesInText(exactMap[canonNorm], code) + trail;
          }
          norm = canonNorm;
          sourceHasViOrToken = /[À-ỹ]/.test(norm) || /\bDD\/MM\/YYYY\b/i.test(norm);
        }
      }

      let lowerMap = this.lowerExactCache[code];
      if (!lowerMap) {
        lowerMap = Object.create(null);
        const exactKeys = Object.keys(exactMap);
        for (let i = 0; i < exactKeys.length; i++) {
          const lk = exactKeys[i].replace(/\s+/g, ' ').trim().toLowerCase();
          if (lk && !Object.prototype.hasOwnProperty.call(lowerMap, lk)) {
            lowerMap[lk] = exactMap[exactKeys[i]];
          }
        }
        // v246: Fallback khớp chuỗi đã gỡ emoji trang trí (0-Emoji UI) sang bản dịch sạch tương ứng
        for (let i = 0; i < exactKeys.length; i++) {
          const sk = this._stripPictographsForI18nKey(exactKeys[i]).toLowerCase();
          if (sk && !Object.prototype.hasOwnProperty.call(lowerMap, sk)) {
            const sv = this._stripPictographsForI18nKey(exactMap[exactKeys[i]]);
            lowerMap[sk] = sv || exactMap[exactKeys[i]];
          }
        }
        this.lowerExactCache[code] = lowerMap;
      }
      const lowerNorm = norm.toLowerCase();
      if (lowerNorm && Object.prototype.hasOwnProperty.call(lowerMap, lowerNorm)) {
        const res = sourceHasViOrToken ? this.reformatDatesInText(lowerMap[lowerNorm], code) : lowerMap[lowerNorm];
        return lead + res + trail;
      }

      // [DYN_I18N_PATTERNS_V43]
      const mTimeMachineSave = norm.match(/^(?:🕒\s*)?Lưu mốc:\s*(.+?)\s*\(([\d.,]+)\s*từ\)$/i);
      if (mTimeMachineSave) {
        const innerTitle = this.translateText(mTimeMachineSave[1].trim(), code);
        const w = mTimeMachineSave[2];
        const map = {
          en: `Snapshot: ${innerTitle} (${w} words)`,
          'zh-CN': `保存快照：${innerTitle}（${w} 字）`,
          'zh-TW': `儲存快照：${innerTitle}（${w} 字）`,
          ko: `스냅샷 저장: ${innerTitle} (${w}단어)`,
          ja: `スナップショット保存：${innerTitle}（${w}語）`,
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mChapParen = norm.match(/^\((\d+)\s*chương\)$/i);
      if (mChapParen) {
        const n = mChapParen[1];
        const map = {
          en: `(${n} chapters)`,
          'zh-CN': `（${n} 章）`,
          'zh-TW': `（${n} 章）`,
          ko: `(${n}개 챕터)`,
          ja: `（${n}章）`,
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mTimeMachineMeta = norm.match(/^Thời điểm:\s*([\s\S]+?)\s*•\s*Tổng\s*(\d+)\s*chương\s*\((.+)\)$/i);
      if (mTimeMachineMeta) {
        const [, ts, cnt, wordsPart] = mTimeMachineMeta;
        const trWords = this.translateText(wordsPart.trim(), code);
        const map = {
          en: `Timestamp: ${ts} • Total ${cnt} chapters (${trWords})`,
          'zh-CN': `时间：${ts} • 共 ${cnt} 章（${trWords}）`,
          'zh-TW': `時間：${ts} • 共 ${cnt} 章（${trWords}）`,
          ko: `시점: ${ts} • 총 ${cnt}개 챕터 (${trWords})`,
          ja: `日時：${ts} • 合計 ${cnt}章（${trWords}）`,
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mTrainBanner = norm.match(/^Đã thu\s*(\d+)\/(\d+)\s*mẫu giọng\s*[—–-]\s*Bấm nút lớn ở trên để thu đủ\s*(\d+)\s*bước rồi lưu thành gói\s*\.zip!$/i);
      if (mTrainBanner) {
        const [, a, b, st] = mTrainBanner;
        const map = {
          en: `Recorded ${a}/${b} voice clips — Click the main button above to complete all ${st} steps and save your .zip pack!`,
          'zh-CN': `已录制 ${a}/${b} 段声音样本 — 点击上方大按钮完成全部 ${st} 步并保存为 .zip 声音包！`,
          'zh-TW': `已錄製 ${a}/${b} 段聲音樣本 — 點擊上方大按鈕完成全部 ${st} 步並儲存為 .zip 聲音包！`,
          ko: `음성 샘플 ${a}/${b}개 녹음됨 — 위쪽 큰 버튼을 눌러 ${st}단계를 모두 완료한 뒤 .zip 팩으로 저장하세요!`,
          ja: `音声サンプル ${a}/${b} 件録音済み — 上の大きなボタンを押して全${st}ステップを完了し .zip パックとして保存しましょう！`,
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mM54Nib = norm.match(/^Ngòi\s*([\d.]+)mm\s*·\s*([\d.]+)x(?:\s*·)?$/i);
      if (mM54Nib) {
        const [, mm, th] = mM54Nib;
        const map = {
          en: `Nib ${mm}mm · ${th}x ·`,
          'zh-CN': `笔尖 ${mm}mm · ${th}x ·`,
          'zh-TW': `筆尖 ${mm}mm · ${th}x ·`,
          ko: `펜촉 ${mm}mm · ${th}x ·`,
          ja: `ペン先 ${mm}mm · ${th}x ·`,
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mM54Kine = norm.match(/^Nối\s*(-?\d+)%\s*·\s*Nghiêng\s*(-?[\d.]+)°\s*·\s*Tự nhiên\s*(-?\d+)%$/i);
      if (mM54Kine) {
        const [, c, sl, j] = mM54Kine;
        const map = {
          en: `Join ${c}% · Slant ${sl}° · Organic ${j}%`,
          'zh-CN': `连笔 ${c}% · 倾斜 ${sl}° · 自然度 ${j}%`,
          'zh-TW': `連筆 ${c}% · 傾斜 ${sl}° · 自然度 ${j}%`,
          ko: `이음 ${c}% · 기울기 ${sl}° · 자연스러움 ${j}%`,
          ja: `連綿 ${c}% · 傾き ${sl}° · 自然度 ${j}%`,
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mM54Opt = norm.match(/^Đèn\s*(\d+)%\s*·\s*Hằn mực\s*(Bật|Tắt)\s*·\s*Cong gáy\s*(Bật|Phẳng)$/i);
      if (mM54Opt) {
        const [, l, gh, cu] = mM54Opt;
        const ghOn = /Bật/i.test(gh);
        const cuOn = /Bật/i.test(cu);
        const map = {
          en: `Light ${l}% · Bleed ${ghOn ? 'On' : 'Off'} · Spine Curl ${cuOn ? 'On' : 'Flat'}`,
          'zh-CN': `光照 ${l}% · 透墨 ${ghOn ? '开' : '关'} · 书脊弯曲 ${cuOn ? '开' : '平展'}`,
          'zh-TW': `光照 ${l}% · 透墨 ${ghOn ? '開' : '關'} · 書脊彎曲 ${cuOn ? '開' : '平展'}`,
          ko: `조명 ${l}% · 잉크 비침 ${ghOn ? '켜짐' : '꺼짐'} · 제본 굴곡 ${cuOn ? '켜짐' : '평면'}`,
          ja: `照明 ${l}% · 裏写り ${ghOn ? 'オン' : 'オフ'} · 背表紙湾曲 ${cuOn ? 'オン' : 'フラット'}`,
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mM54Cont = norm.match(/^Tiêu đề riêng:\s*(Bật|Tắt)\s*·\s*Số trang:\s*(Bật|Tắt)$/i);
      if (mM54Cont) {
        const hOn = /Bật/i.test(mM54Cont[1]);
        const pOn = /Bật/i.test(mM54Cont[2]);
        const map = {
          en: `Heading ink: ${hOn ? 'On' : 'Off'} · Page numbers: ${pOn ? 'On' : 'Off'}`,
          'zh-CN': `独立标题墨色：${hOn ? '开' : '关'} · 页码：${pOn ? '开' : '关'}`,
          'zh-TW': `獨立標題墨色：${hOn ? '開' : '關'} · 頁碼：${pOn ? '開' : '關'}`,
          ko: `제목 전용 잉크: ${hOn ? '켜짐' : '꺼짐'} · 페이지 번호: ${pOn ? '켜짐' : '꺼짐'}`,
          ja: `見出し別インク：${hOn ? 'オン' : 'オフ'} · ページ番号：${pOn ? 'オン' : 'オフ'}`,
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mOutMode = norm.match(/^Đầu ra riêng:\s*(.+)$/i);
      if (mOutMode) {
        const inner = this.translateText(mOutMode[1].trim(), code);
        const map = {
          en: `Dedicated output: ${inner}`,
          'zh-CN': `独立输出：${inner}`,
          'zh-TW': `獨立輸出：${inner}`,
          ko: `모드별 출력: ${inner}`,
          ja: `個別出力：${inner}`,
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mOutHist = norm.match(/^Lịch sử đầu ra chế độ này\s*\((\d+)\)$/i);
      if (mOutHist) {
        const n = mOutHist[1];
        const map = {
          en: `Output history for this mode (${n})`,
          'zh-CN': `此模式输出历史 (${n})`,
          'zh-TW': `此模式輸出歷史 (${n})`,
          ko: `이 모드 출력 기록 (${n})`,
          ja: `このモードの出力履歴 (${n})`,
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mStreamProbe = norm.match(/^Đang dò\s*&\s*đệm luồng:\s*(\d+)s$/i);
      if (mStreamProbe) {
        const s = mStreamProbe[1];
        const map = {
          en: `Probing & buffering stream: ${s}s`,
          'zh-CN': `正在探测并缓冲流：${s}s`,
          'zh-TW': `正在探測並緩衝串流：${s}s`,
          ko: `스트림 탐색 및 버퍼링: ${s}s`,
          ja: `ストリーム検出・バッファ中: ${s}s`,
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mSoundDeck = norm.match(/^Kho Âm Thanh\s*&\s*Bối Cảnh 5 Cụm\s*\((\d+)\s*âm thanh\s*·\s*([\d.,]+)\s*MB\)$/i);
      if (mSoundDeck) {
        const [, cnt, mb] = mSoundDeck;
        const map = {
          en: `5-Cluster Soundscape Library (${cnt} sounds · ${mb} MB)`,
          'zh-CN': `5大场景音效库（${cnt} 种音效 · ${mb} MB）`,
          'zh-TW': `5大場景音效庫（${cnt} 種音效 · ${mb} MB）`,
          ko: `5개 그룹 사운드스케이프 라이브러리 (${cnt}개 사운드 · ${mb} MB)`,
          ja: `5グループ環境音ライブラリ（${cnt}種 · ${mb} MB）`,
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mLinkedChars = norm.match(/^Đã liên kết\s*\(([\d.,]+)\s*ký tự\)\s*·\s*Xem$/i);
      if (mLinkedChars) {
        const cnt = mLinkedChars[1];
        const map = {
          en: `Linked (${cnt} chars) · View`,
          'zh-CN': `已关联（${cnt} 字符）· 查看`,
          'zh-TW': `已關聯（${cnt} 字元）· 查看`,
          ko: `연결됨 (${cnt}자) · 보기`,
          ja: `連携済み（${cnt}文字）· 表示`,
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mStepSetup = norm.match(/^Thiết lập\s*\(Bước\s*(\d+)\)$/i);
      if (mStepSetup) {
        const st = mStepSetup[1];
        const map = {
          en: `Setup (Step ${st})`,
          'zh-CN': `设置（第 ${st} 步）`,
          'zh-TW': `設定（第 ${st} 步）`,
          ko: `설정 (${st}단계)`,
          ja: `設定（ステップ ${st}）`,
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mSheet45 = norm.match(/^Tờ Mẫu Nhanh 45 Ô\s*\(6 Ngôn Ngữ\)\s*&\s*Lưới Kiểm Tra Độ Phủ\s*\((\d+)\/45\)$/i);
      if (mSheet45) {
        const n = mSheet45[1];
        const map = {
          en: `45-Cell Quick Sample Sheet (6 Languages) & Coverage Grid (${n}/45)`,
          'zh-CN': `45格快速字帖模板（6种语言）与覆盖率网格 (${n}/45)`,
          'zh-TW': `45格快速字帖範本（6種語言）與覆蓋率網格 (${n}/45)`,
          ko: `45칸 빠른 샘플 시트 (6개 국어) 및 커버리지 그리드 (${n}/45)`,
          ja: `45マス高速サンプルシート（6言語）＆網羅率グリッド (${n}/45)`,
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mSendSamples = norm.match(/^Gửi\s*(\d+)\s*đoạn mẫu để tạo giọng$/i);
      if (mSendSamples) {
        const n = mSendSamples[1];
        const map = {
          en: `Send ${n} sample clips to create voice`,
          'zh-CN': `发送 ${n} 段样本创建声音`,
          'zh-TW': `傳送 ${n} 段樣本建立聲音`,
          ko: `샘플 ${n}개 전송하여 음성 생성`,
          ja: `${n}件のサンプルを送信して音声作成`,
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mCropReadout = norm.match(/^X:\s*(\d+)%\s*•\s*Y:\s*(\d+)%\s*•\s*Rộng:\s*(\d+)%\s*•\s*Cao:\s*(\d+)%$/i);
      if (mCropReadout) {
        const [, x, y, w, h] = mCropReadout;
        const map = {
          en: `X: ${x}% • Y: ${y}% • Width: ${w}% • Height: ${h}%`,
          'zh-CN': `X: ${x}% • Y: ${y}% • 宽度: ${w}% • 高度: ${h}%`,
          'zh-TW': `X: ${x}% • Y: ${y}% • 寬度: ${w}% • 高度: ${h}%`,
          ko: `X: ${x}% • Y: ${y}% • 너비: ${w}% • 높이: ${h}%`,
          ja: `X: ${x}% • Y: ${y}% • 幅: ${w}% • 高さ: ${h}%`
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mCropStep2 = norm.match(/^Vùng đã chọn:\s*Rộng\s*(\d+)%\s*×\s*Cao\s*(\d+)%\s*\(tại\s*X=(\d+)%,\s*Y=(\d+)%\)$/i);
      if (mCropStep2) {
        const [, w, h, x, y] = mCropStep2;
        const map = {
          en: `Selected region: Width ${w}% × Height ${h}% (at X=${x}%, Y=${y}%)`,
          'zh-CN': `已选区域：宽度 ${w}% × 高度 ${h}%（位于 X=${x}%, Y=${y}%）`,
          'zh-TW': `已選區域：寬度 ${w}% × 高度 ${h}%（位於 X=${x}%, Y=${y}%）`,
          ko: `선택 영역: 너비 ${w}% × 높이 ${h}% (위치 X=${x}%, Y=${y}%)`,
          ja: `選択領域：幅 ${w}% × 高さ ${h}%（位置 X=${x}%, Y=${y}%）`
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mCroppedBadge = norm.match(/^Đã crop\s*(\d+)%×(\d+)%\s*•\s*(.+)$/i);
      if (mCroppedBadge) {
        const [, w, h, fitRaw] = mCroppedBadge;
        const isExact = fitRaw.includes('Đúng kích thước');
        const map = {
          en: `Cropped ${w}%×${h}% • ${isExact ? 'Exact size (black bars)' : 'Full-screen stretch'}`,
          'zh-CN': `已裁剪 ${w}%×${h}% • ${isExact ? '保持原尺寸（黑边）' : '全屏铺满'}`,
          'zh-TW': `已裁剪 ${w}%×${h}% • ${isExact ? '保持原尺寸（黑邊）' : '全螢幕鋪滿'}`,
          ko: `자르기됨 ${w}%×${h}% • ${isExact ? '정확한 크기 (검은 여백)' : '전체 화면 채우기'}`,
          ja: `トリミング済 ${w}%×${h}% • ${isExact ? '実寸維持（黒帯）' : '全画面フィット'}`
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mDateSess = norm.match(/^(\d{4}-\d{2}-\d{2}):\s*(\d+)\s*phiên\s*·\s*([\d.,]+)\s*từ$/i);
      if (mDateSess) {
        const [, dt, sCnt, wCnt] = mDateSess;
        const map = {
          en: `${dt}: ${sCnt} sessions · ${wCnt} words`,
          'zh-CN': `${dt}: ${sCnt} 次 · ${wCnt} 字`,
          'zh-TW': `${dt}: ${sCnt} 次 · ${wCnt} 字`,
          ko: `${dt}: ${sCnt}세션 · ${wCnt}단어`,
          ja: `${dt}: ${sCnt}セッション · ${wCnt}語`
        };
        if (map[code]) return lead + map[code] + trail;
      }
      const mApproveErr = norm.match(/^(?:🛠️\s*)?❌\s*Có trục trặc khi tổng hợp chốt duyệt:\s*([\s\S]+)$/i);
      if (mApproveErr) {
        const [, detail] = mApproveErr;
        const map = {
          en: `❌ Error during chapter approval synthesis: ${detail}`,
          'zh-CN': `❌ 章节定稿汇总时发生错误：${detail}`,
          'zh-TW': `❌ 章節定稿彙總時發生錯誤：${detail}`,
          ko: `❌ 챕터 승인 종합 중 오류 발생: ${detail}`,
          ja: `❌ 章の承認統合中にエラーが発生しました：${detail}`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      // [DYN_I18N_PATTERNS_DOT2] — Mod 42 lời khuyên hành động & Mod 49 tóm tắt nhanh bình dân
      const mUvAdv = norm.match(/^([•·]\s*)?UV\s*([\d.]+)\s*\((Nắng rất gắt|Nắng gắt|Nắng vừa|Dịu nhẹ)\):/i);
      if (mUvAdv) {
        const bul = mUvAdv[1] || '';
        const uv = mUvAdv[2];
        const lv = mUvAdv[3].toLowerCase();
        const tbl = {
          'nắng rất gắt': {
            en: `UV ${uv} (Very harsh sun): avoid sun 11:00–15:00, wear a hat & sunscreen.`,
            'zh-CN': `UV ${uv}（极强日晒）：11点至15点尽量避免暴晒，请戴帽并涂防晒霜。`,
            'zh-TW': `UV ${uv}（極強日曬）：11點至15點盡量避免曝曬，請戴帽並塗防曬乳。`,
            ko: `UV ${uv} (매우 강한 햇볕): 11시~15시 외출을 줄이고 모자와 자외선 차단제를 사용하세요.`,
            ja: `UV ${uv}（非常に強い日差し）：11〜15時の直射日光を避け、帽子と日焼け止めを使いましょう。`
          },
          'nắng gắt': {
            en: `UV ${uv} (Strong sun): wear a hat & apply sunscreen.`,
            'zh-CN': `UV ${uv}（强日晒）：建议戴帽并涂防晒霜。`,
            'zh-TW': `UV ${uv}（強日曬）：建議戴帽並塗防曬乳。`,
            ko: `UV ${uv} (강한 햇볕): 모자를 쓰고 자외선 차단제를 바르세요.`,
            ja: `UV ${uv}（強い日差し）：帽子をかぶり、日焼け止めを塗りましょう。`
          },
          'nắng vừa': {
            en: `UV ${uv} (Moderate sun): sunglasses or a light sun shirt is helpful.`,
            'zh-CN': `UV ${uv}（中等日晒）：建议戴太阳镜或穿轻薄防晒衣。`,
            'zh-TW': `UV ${uv}（中等日曬）：建議戴太陽眼鏡或穿輕薄防曬衣。`,
            ko: `UV ${uv} (보통 햇볕): 선글라스나 얇은 겉옷을 챙기면 좋습니다.`,
            ja: `UV ${uv}（中程度の日差し）：サングラスや薄手の羽織ものがあると安心です。`
          },
          'dịu nhẹ': {
            en: `UV ${uv} (Mild): safe sunlight, low skin risk.`,
            'zh-CN': `UV ${uv}（温和）：日照温和，不易伤皮肤。`,
            'zh-TW': `UV ${uv}（溫和）：日照溫和，不易傷皮膚。`,
            ko: `UV ${uv} (순함): 햇볕이 약해 야외 활동에 안전합니다.`,
            ja: `UV ${uv}（弱い）：日差しは穏やかで肌への負担は少ないです。`
          }
        };
        const out = tbl[lv]?.[code];
        if (out) return lead + bul + out + trail;
      }

      const mAqiAdv = norm.match(/^([•·]\s*)?AQI\s*(\d+):\s*(.+)$/i);
      if (mAqiAdv) {
        const bul = mAqiAdv[1] || '';
        const aqi = mAqiAdv[2];
        const body = mAqiAdv[3].toLowerCase();
        const key = body.includes('trong lành') ? 'good' : body.includes('trung bình') ? 'mod' : body.includes('hơi bụi') ? 'dust' : 'bad';
        const tbl = {
          good: {
            en: `AQI ${aqi}: Clean air, great for outdoor exercise.`,
            'zh-CN': `AQI ${aqi}：空气清新，适合放心外出运动。`,
            'zh-TW': `AQI ${aqi}：空氣清新，適合放心外出運動。`,
            ko: `AQI ${aqi}: 공기가 상쾌해 야외 활동하기 좋습니다.`,
            ja: `AQI ${aqi}：空気がきれいで屋外での運動に最適です。`
          },
          mod: {
            en: `AQI ${aqi}: Moderate air quality; sensitive groups should limit heavy outdoor running.`,
            'zh-CN': `AQI ${aqi}：空气质量中等，敏感人群建议减少户外剧烈跑步。`,
            'zh-TW': `AQI ${aqi}：空氣品質中等，敏感族群建議減少戶外劇烈跑步。`,
            ko: `AQI ${aqi}: 공기질 보통, 민감군은 과격한 야외 운동을 줄이세요.`,
            ja: `AQI ${aqi}：空気質は普通。敏感な方は激しい屋外運動を控えめに。`
          },
          dust: {
            en: `AQI ${aqi}: Slightly dusty air, consider wearing a mask outdoors.`,
            'zh-CN': `AQI ${aqi}：空气偏有灰尘，外出建议佩戴口罩。`,
            'zh-TW': `AQI ${aqi}：空氣偏有灰塵，外出建議配戴口罩。`,
            ko: `AQI ${aqi}: 먼지가 다소 있으므로 외출 시 마스크 착용을 권장합니다.`,
            ja: `AQI ${aqi}：やや埃っぽいため、外出時はマスク着用をおすすめします。`
          },
          bad: {
            en: `AQI ${aqi}: Polluted air — keep windows closed and wear a fine-dust mask.`,
            'zh-CN': `AQI ${aqi}：空气污染较重，建议关紧门窗并佩戴防细颗粒物口罩。`,
            'zh-TW': `AQI ${aqi}：空氣污染較重，建議關緊門窗並配戴防細懸浮微粒口罩。`,
            ko: `AQI ${aqi}: 공기 오염이 심하므로 창문을 닫고 미세먼지 마스크를 착용하세요.`,
            ja: `AQI ${aqi}：大気汚染が強めです。窓を閉め、微粒子対策マスクを着用してください。`
          }
        };
        const out = tbl[key]?.[code];
        if (out) return lead + bul + out + trail;
      }

      const mPmAdv = norm.match(/^([•·]\s*)?Bụi mịn\s*([\d.]+)\s*µg\/m³:\s*(.+)$/i);
      if (mPmAdv) {
        const bul = mPmAdv[1] || '';
        const pm = mPmAdv[2];
        const body = mPmAdv[3].toLowerCase();
        const key = body.includes('mức thấp') ? 'low' : body.includes('mức vừa') ? 'mid' : 'high';
        const tbl = {
          low: {
            en: `PM2.5 ${pm} µg/m³: Low level, easy to breathe.`,
            'zh-CN': `PM2.5 ${pm} µg/m³：浓度较低，呼吸舒适。`,
            'zh-TW': `PM2.5 ${pm} µg/m³：濃度較低，呼吸舒適。`,
            ko: `초미세먼지 ${pm} µg/m³: 낮은 수준으로 숨쉬기 쾌적합니다.`,
            ja: `PM2.5 ${pm} µg/m³：低水準で呼吸しやすいです。`
          },
          mid: {
            en: `PM2.5 ${pm} µg/m³: Moderate — wear a mask on busy roads.`,
            'zh-CN': `PM2.5 ${pm} µg/m³：中等水平，车多路段建议戴口罩。`,
            'zh-TW': `PM2.5 ${pm} µg/m³：中等水準，車多路段建議戴口罩。`,
            ko: `초미세먼지 ${pm} µg/m³: 보통 수준, 혼잡한 도로에서는 마스크를 권장합니다.`,
            ja: `PM2.5 ${pm} µg/m³：中程度。交通量の多い道ではマスク推奨。`
          },
          high: {
            en: `PM2.5 ${pm} µg/m³: High dust — avoid strenuous outdoor activity.`,
            'zh-CN': `PM2.5 ${pm} µg/m³：粉尘偏高，减少户外剧烈活动。`,
            'zh-TW': `PM2.5 ${pm} µg/m³：粉塵偏高，減少戶外劇烈活動。`,
            ko: `초미세먼지 ${pm} µg/m³: 농도가 높으니 야외 격렬한 활동을 줄이세요.`,
            ja: `PM2.5 ${pm} µg/m³：高めのため、屋外での激しい活動は控えましょう。`
          }
        };
        const out = tbl[key]?.[code];
        if (out) return lead + bul + out + trail;
      }

      const mHumAdv = norm.match(/^([•·]\s*)?Độ ẩm\s*(\d+)%:\s*(.+)$/i);
      if (mHumAdv) {
        const bul = mHumAdv[1] || '';
        const hum = mHumAdv[2];
        const body = mHumAdv[3].toLowerCase();
        const key = body.includes('nồm') ? 'high' : body.includes('khô') ? 'low' : 'ok';
        const tbl = {
          high: {
            en: `Humidity ${hum}%: Humid & muggy — wear breathable clothing.`,
            'zh-CN': `湿度 ${hum}%：空气潮湿闷热，建议穿轻便透气的衣物。`,
            'zh-TW': `濕度 ${hum}%：空氣潮濕悶熱，建議穿輕便透氣的衣物。`,
            ko: `습도 ${hum}%: 습하고 답답하므로 통풍이 잘되는 옷을 입으세요.`,
            ja: `湿度 ${hum}%：蒸し暑くジメジメしています。通気性の良い服がおすすめ。`
          },
          low: {
            en: `Humidity ${hum}%: Slightly dry air — remember to drink water.`,
            'zh-CN': `湿度 ${hum}%：空气略干燥，记得多喝水。`,
            'zh-TW': `濕度 ${hum}%：空氣略乾燥，記得多喝水。`,
            ko: `습도 ${hum}%: 공기가 다소 건조하니 물을 자주 마시세요.`,
            ja: `湿度 ${hum}%：やや乾燥しています。こまめに水分補給を。`
          },
          ok: {
            en: `Humidity ${hum}%: Comfortable & balanced.`,
            'zh-CN': `湿度 ${hum}%：舒适均衡。`,
            'zh-TW': `濕度 ${hum}%：舒適均衡。`,
            ko: `습도 ${hum}%: 쾌적하고 균형 잡힌 상태입니다.`,
            ja: `湿度 ${hum}%：快適でバランスが良い状態です。`
          }
        };
        const out = tbl[key]?.[code];
        if (out) return lead + bul + out + trail;
      }

      const mPressAdv = norm.match(/^([•·]\s*)?Áp suất\s*(\d+)\s*hPa\s*\((Thấp|Cao|Ổn định)\):/i);
      if (mPressAdv) {
        const bul = mPressAdv[1] || '';
        const pr = mPressAdv[2];
        const lv = mPressAdv[3].toLowerCase();
        const tbl = {
          'thấp': {
            en: `Pressure ${pr} hPa (Low): Clouds, rain, or gusty winds are more likely.`,
            'zh-CN': `气压 ${pr} hPa（偏低）：天气容易转阴下雨或起大风。`,
            'zh-TW': `氣壓 ${pr} hPa（偏低）：天氣容易轉陰下雨或起大風。`,
            ko: `기압 ${pr} hPa (낮음): 비구름이나 강한 바람이 불 가능성이 높습니다.`,
            ja: `気圧 ${pr} hPa（低め）：曇りや雨、強風に変わりやすい天気です。`
          },
          'cao': {
            en: `Pressure ${pr} hPa (High): Usually dry with low chance of rain.`,
            'zh-CN': `气压 ${pr} hPa（偏高）：通常较干爽少雨。`,
            'zh-TW': `氣壓 ${pr} hPa（偏高）：通常較乾爽少雨。`,
            ko: `기압 ${pr} hPa (높음): 대체로 건조하고 비 올 확률이 낮습니다.`,
            ja: `気圧 ${pr} hPa（高め）：おおむね乾燥して雨が少ない傾向です。`
          },
          'ổn định': {
            en: `Pressure ${pr} hPa (Steady): Calm weather with few sudden changes.`,
            'zh-CN': `气压 ${pr} hPa（稳定）：天气平稳，较少突发变化。`,
            'zh-TW': `氣壓 ${pr} hPa（穩定）：天氣平穩，較少突發變化。`,
            ko: `기압 ${pr} hPa (안정): 날씨가 잔잔하고 급격한 변화가 적습니다.`,
            ja: `気圧 ${pr} hPa（安定）：天候は穏やかで急変しにくいです。`
          }
        };
        const out = tbl[lv]?.[code];
        if (out) return lead + bul + out + trail;
      }

      const mForecastHeader = norm.match(/^Dự báo\s*(\d+)\s*ngày\s*·\s*24 giờ tới$/i);
      if (mForecastHeader) {
        const d = mForecastHeader[1];
        const map = {
          en: `${d}-day forecast · Next 24h`,
          'zh-CN': `${d}天预报 · 未来24小时`,
          'zh-TW': `${d}天預報 · 未來24小時`,
          ko: `${d}일 예보 · 향후 24시간`,
          ja: `${d}日間予報 · 今後24時間`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mOhlcReadout = norm.match(/^Mở:([\d.,-]+)\s*·\s*Cao:([\d.,-]+)\s*·\s*Thấp:([\d.,-]+)\s*·\s*Đóng:([\d.,-]+)\s*\(([^)]+)\)$/i);
      if (mOhlcReadout) {
        const [, o, h, l, c, pct] = mOhlcReadout;
        const map = {
          en: `Open:${o} · High:${h} · Low:${l} · Close:${c} (${pct})`,
          'zh-CN': `开:${o} · 高:${h} · 低:${l} · 收:${c} (${pct})`,
          'zh-TW': `開:${o} · 高:${h} · 低:${l} · 收:${c} (${pct})`,
          ko: `시가:${o} · 고가:${h} · 저가:${l} · 종가:${c} (${pct})`,
          ja: `始:${o} · 高:${h} · 安:${l} · 終:${c} (${pct})`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mInvSummary = norm.match(/^👉\s*Tóm tắt nhanh:\s*(Giá vàng|Thị trường chứng khoán|Chỉ số nhà đất)\s+(.+?)\s*\(([+-]?[\d.]+%)\),\s*(.+?)\s*\(RSI\s*(\d+)[^)]*\);\s*(.+?)\s*\(lãi ước tính\s*~([\d.]+%\/năm)\)\.?$/i);
      if (mInvSummary) {
        const [, instVi, trendVi, pct, heatVi, rsi, balVi, ret] = mInvSummary;
        const instKey = instVi.toLowerCase().includes('chứng khoán') ? 'stock' : instVi.toLowerCase().includes('nhà đất') ? 're' : 'gold';
        const trKey = trendVi.includes('khá rõ') ? 'up2' : trendVi.includes('nhích') ? 'up1' : trendVi.includes('đáng kể') ? 'dn2' : trendVi.includes('điều chỉnh') ? 'dn1' : 'flat';
        const hKey = heatVi.includes('hơi nóng') ? 'hot' : heatVi.includes('vùng thấp') ? 'cold' : 'ok';
        const bKey = balVi.includes('dồn khá nhiều') ? 'conc' : 'safe';
        const I = {
          gold: { en: 'Gold price', 'zh-CN': '金价', 'zh-TW': '金價', ko: '금 가격', ja: '金価格' },
          stock: { en: 'The stock market', 'zh-CN': '股票市场', 'zh-TW': '股票市場', ko: '주식 시장', ja: '株式市場' },
          re: { en: 'The real estate index', 'zh-CN': '房产指数', 'zh-TW': '房產指數', ko: '부동산 지수', ja: '不動産指数' }
        };
        const T = {
          up2: { en: 'is rising noticeably', 'zh-CN': '上涨明显', 'zh-TW': '上漲明顯', ko: '뚜렷하게 상승 중', ja: 'はっきり上昇中' },
          up1: { en: 'is edging up slightly', 'zh-CN': '小幅温和上涨', 'zh-TW': '小幅溫和上漲', ko: '소폭 상승 중', ja: 'やや上昇中' },
          dn2: { en: 'is dropping noticeably', 'zh-CN': '跌幅较明显', 'zh-TW': '跌幅較明顯', ko: '뚜렷하게 하락 중', ja: '大きく下落中' },
          dn1: { en: 'is pulling back slightly', 'zh-CN': '小幅回调', 'zh-TW': '小幅回調', ko: '소폭 조정 중', ja: 'やや調整中' },
          flat: { en: 'is moving sideways calmly', 'zh-CN': '平稳横盘', 'zh-TW': '平穩橫盤', ko: '안정적으로 횡보 중', ja: '穏やかに横ばい' }
        };
        const H = {
          hot: { en: `running hot (RSI ${rsi} — avoid chasing)`, 'zh-CN': `偏热（RSI ${rsi} — 不宜盲目追高）`, 'zh-TW': `偏熱（RSI ${rsi} — 不宜盲目追高）`, ko: `다소 과열 (RSI ${rsi} — 추격 매수 주의)`, ja: `やや過熱（RSI ${rsi} — 飛びつき買い注意）` },
          cold: { en: `in a low zone (RSI ${rsi} — worth watching for gradual buying)`, 'zh-CN': `处于低位（RSI ${rsi} — 可关注分批布局）`, 'zh-TW': `處於低檔（RSI ${rsi} — 可關注分批布局）`, ko: `저점 구간 (RSI ${rsi} — 분할 매수 관찰 가능)`, ja: `安値圏（RSI ${rsi} — 分割買いの検討余地あり）` },
          ok: { en: `not overheated (RSI ${rsi} — balanced zone)`, 'zh-CN': `尚未过热（RSI ${rsi} — 均衡区间）`, 'zh-TW': `尚未過熱（RSI ${rsi} — 均衡區間）`, ko: `과열되지 않음 (RSI ${rsi} — 균형 구간)`, ja: `過熱感なし（RSI ${rsi} — 均衡圏）` }
        };
        const B = {
          conc: { en: 'your portfolio is heavily concentrated in 1 asset (consider diversifying)', 'zh-CN': '您的资产过度集中在单一渠道（建议适当分散风险）', 'zh-TW': '您的資產過度集中在單一管道（建議適當分散風險）', ko: '포트폴리오가 한 자산에 집중되어 있습니다 (분산 권장)', ja: 'ポートフォリオが1資産に偏っています（分散推奨）' },
          safe: { en: 'your portfolio is well balanced', 'zh-CN': '您的资产配置相对稳健均衡', 'zh-TW': '您的資產配置相對穩健均衡', ko: '포트폴리오가 비교적 안전하게 분산되어 있습니다', ja: 'ポートフォリオはバランス良く分散されています' }
        };
        const retVal = ret.replace('/năm', '');
        const map = {
          en: `👉 Quick summary: ${I[instKey].en} ${T[trKey].en} (${pct}), ${H[hKey].en}; ${B[bKey].en} (est. return ~${retVal}/yr).`,
          'zh-CN': `👉 快速结论：${I[instKey]['zh-CN']}${T[trKey]['zh-CN']}（${pct}），${H[hKey]['zh-CN']}；${B[bKey]['zh-CN']}（预期年化约 ${retVal}）。`,
          'zh-TW': `👉 快速結論：${I[instKey]['zh-TW']}${T[trKey]['zh-TW']}（${pct}），${H[hKey]['zh-TW']}；${B[bKey]['zh-TW']}（預期年化約 ${retVal}）。`,
          ko: `👉 한눈에 요약: ${I[instKey].ko}이(가) ${T[trKey].ko} (${pct}), ${H[hKey].ko}; ${B[bKey].ko} (예상 수익률 연 ~${retVal}).`,
          ja: `👉 クイック要約：${I[instKey].ja}は${T[trKey].ja}（${pct}）、${H[hKey].ja}。${B[bKey].ja}（想定年利 ~${retVal}）。`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mGoldQuick = norm.match(/^👉\s*Tóm tắt nhanh:\s*(?:Giá\s*)?Vàng SJC.+?\(\+?([\d.-]+%)\)(?:,\s*chênh mua–bán\s*([\d.]+%))?/i);
      if (mGoldQuick) {
        const diff = mGoldQuick[1];
        const sp = mGoldQuick[2] || '';
        const lv = norm.includes('đắt hơn thế giới khá nhiều') ? 'high' : norm.includes('mức vừa phải') ? 'mid' : 'low';
        const tbl = {
          high: {
            en: `👉 Quick summary: Domestic SJC gold is priced much higher than world gold (+${diff}), buy–sell spread ${sp} — consider carefully or buy gradually.`,
            'zh-CN': `👉 快速结论：本地 SJC 金价明显高于国际金价（+${diff}），买卖价差 ${sp} — 建议谨慎或分批小额购入。`,
            'zh-TW': `👉 快速結論：本地 SJC 金價明顯高於國際金價（+${diff}），買賣價差 ${sp} — 建議謹慎或分批小額購入。`,
            ko: `👉 한눈에 요약: 국내 SJC 금값이 국제 시세보다 많이 높습니다 (+${diff}), 매매 스프레드 ${sp} — 신중히 분할 매수를 고려하세요.`,
            ja: `👉 クイック要約：国内SJC金価格は国際価格より大幅に割高（+${diff}）、売買差 ${sp} — 慎重に分割購入を検討しましょう。`
          },
          mid: {
            en: `👉 Quick summary: SJC gold is moderately above world gold (+${diff}), buy–sell spread ${sp} — better suited for long-term holding than short-term trading.`,
            'zh-CN': `👉 快速结论：SJC 金价适度高于国际金价（+${diff}），买卖价差 ${sp} — 更适合长期持有而非短线炒作。`,
            'zh-TW': `👉 快速結論：SJC 金價適度高於國際金價（+${diff}），買賣價差 ${sp} — 更適合長期持有而非短線操作。`,
            ko: `👉 한눈에 요약: SJC 금값이 국제 시세보다 적당히 높습니다 (+${diff}), 매매 스프레드 ${sp} — 단타보다 장기 보유에 적합합니다.`,
            ja: `👉 クイック要約：SJC金価格は国際価格より適度に高め（+${diff}）、売買差 ${sp} — 短期売買より長期保有向きです。`
          },
          low: {
            en: `👉 Quick summary: SJC gold is tracking close to world gold (+${diff}), lower risk of overpaying due to domestic premium.`,
            'zh-CN': `👉 快速结论：SJC 金价紧贴国际金价（+${diff}），因内外溢价买贵的风险较低。`,
            'zh-TW': `👉 快速結論：SJC 金價緊貼國際金價（+${diff}），因內外溢價買貴的風險較低。`,
            ko: `👉 한눈에 요약: SJC 금값이 국제 시세에 가깝게 연동되어 있어 (+${diff}), 프리미엄 과지불 위험이 낮습니다.`,
            ja: `👉 クイック要約：SJC金価格は国際価格に近く（+${diff}）、国内プレミアムによる高値掴みリスクは低めです。`
          }
        };
        const out = tbl[lv]?.[code];
        if (out) return lead + out + trail;
      }

      const mReQuick = norm.match(/^👉\s*Tóm tắt nhanh:\s*Lợi suất cho thuê\s*\(~([\d.]+)%\/năm\)\s*đang\s*(ngang hoặc cao hơn|thấp hơn)\s*gửi tiết kiệm\s*\(~([\d.]+)%\/năm\)(?:\s*và lãi vay\s*\(([\d.]+)%\/năm\))?/i);
      if (mReQuick) {
        const [, yld, cmp, sav, mort] = mReQuick;
        const isHigh = cmp.toLowerCase().includes('cao hơn');
        const map = isHigh
          ? {
              en: `👉 Quick summary: Rental yield (~${yld}%/yr) matches or beats bank savings (~${sav}%/yr) — rental cash flow looks healthy.`,
              'zh-CN': `👉 快速结论：租金回报率（约 ${yld}%/年）持平或高于银行定存（约 ${sav}%/年）— 租金现金流较健康。`,
              'zh-TW': `👉 快速結論：租金報酬率（約 ${yld}%/年）持平或高於銀行定存（約 ${sav}%/年）— 租金現金流較健康。`,
              ko: `👉 한눈에 요약: 임대 수익률 (연 ~${yld}%)이 예금 금리 (연 ~${sav}%)와 같거나 높아 임대 현금흐름이 양호합니다.`,
              ja: `👉 クイック要約：賃貸利回り（年約${yld}%）は銀行預金（年約${sav}%）と同等以上で、賃貸キャッシュフローは良好です。`
            }
          : {
              en: `👉 Quick summary: Rental yield (~${yld}%/yr) is below bank savings (~${sav}%/yr) and loan rates (${mort || '9.5'}%/yr) — avoid over-borrowing if buying mainly for long-term price growth.`,
              'zh-CN': `👉 快速结论：租金回报率（约 ${yld}%/年）低于银行定存（约 ${sav}%/年）和房贷利率（${mort || '9.5'}%/年）— 若主要期待房价长期上涨，请避免过度借贷。`,
              'zh-TW': `👉 快速結論：租金報酬率（約 ${yld}%/年）低於銀行定存（約 ${sav}%/年）和房貸利率（${mort || '9.5'}%/年）— 若主要期待房價長期上漲，請避免過度借貸。`,
              ko: `👉 한눈에 요약: 임대 수익률 (연 ~${yld}%)이 예금 금리 (연 ~${sav}%)와 대출 금리 (연 ${mort || '9.5'}%)보다 낮습니다 — 장기 시세 차익 목적이라면 무리한 대출을 피하세요.`,
              ja: `👉 クイック要約：賃貸利回り（年約${yld}%）は預金金利（年約${sav}%）やローン金利（年${mort || '9.5'}%）を下回ります — 長期値上がり狙いでも無理な借入は避けましょう。`
            };
        if (map[code]) return lead + map[code] + trail;
      }

      const mDiffMetrics = norm.match(/^Thêm\s*\+(\d+)\s*ký tự\s*·\s*Xóa\s*-(\d+)\s*ký tự\s*·\s*Mức thay đổi\s*(\d+)%$/i);
      if (mDiffMetrics) {
        const [, add, del, pct] = mDiffMetrics;
        const map = {
          en: `Added +${add} chars · Deleted -${del} chars · Changed ${pct}%`,
          'zh-CN': `新增 +${add} 字符 · 删除 -${del} 字符 · 变动率 ${pct}%`,
          'zh-TW': `新增 +${add} 字元 · 刪除 -${del} 字元 · 變動率 ${pct}%`,
          ko: `추가 +${add}자 · 삭제 -${del}자 · 변경률 ${pct}%`,
          ja: `追加 +${add}文字 · 削除 -${del}文字 · 変更率 ${pct}%`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      // 1. 📁 Thư mục: ✅ 1. VƯỢT KHÓ LIGHT NOVEL (giữ nguyên tên thư mục của người dùng, nhưng để "⚠️ Chưa gắn ổ cứng" đi qua patterns dịch)
      const mFolderPill = norm.match(/^(📁\s*)?Thư mục:\s*([\s\S]*)$/i);
      if (mFolderPill && (!String(mFolderPill[2] || '').trim() || String(mFolderPill[2] || '').trim().startsWith('✅'))) {
        const icon = mFolderPill[1] || '';
        const rest = String(mFolderPill[2] || '').trim();
        const labelMap = {
          en: 'Folder:',
          'zh-CN': '文件夹:',
          'zh-TW': '資料夾:',
          ko: '폴더:',
          ja: 'フォルダ:'
        };
        if (labelMap[code]) {
          return lead + `${icon}${labelMap[code]}${rest ? ' ' + rest : ''}` + trail;
        }
      }

      // 2. Đang đồng bộ tự động vào thư mục: <folderName>
      const mAutoSyncFolder = norm.match(/^Đang đồng bộ tự động vào thư mục:\s*([\s\S]+)$/i);
      if (mAutoSyncFolder) {
        const folderName = mAutoSyncFolder[1];
        const map = {
          en: `Auto-syncing to folder: ${folderName}`,
          'zh-CN': `正在自动同步到文件夹：${folderName}`,
          'zh-TW': `正在自動同步到資料夾：${folderName}`,
          ko: `폴더에 자동 동기화 중: ${folderName}`,
          ja: `フォルダへ自動同期中：${folderName}`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      // 3. Nhấn để cấp lại quyền ghi nhanh vào thư mục cũ: <folderName>
      const mReconnectFolder = norm.match(/^Nhấn để cấp lại quyền ghi nhanh vào thư mục cũ:\s*([\s\S]+)$/i);
      if (mReconnectFolder) {
        const folderName = mReconnectFolder[1];
        const map = {
          en: `Click to re-grant write permission to previous folder: ${folderName}`,
          'zh-CN': `点击重新授予旧文件夹写入权限：${folderName}`,
          'zh-TW': `點擊重新授予舊資料夾寫入權限：${folderName}`,
          ko: `이전 폴더에 쓰기 권한을 다시 부여하려면 클릭하세요: ${folderName}`,
          ja: `クリックして以前のフォルダへの書き込み権限を再付与：${folderName}`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      // 4. Thông báo điểm danh: (✨ )?📅 Đã điểm danh ngày YYYY-MM-DD! Chuỗi hiện tại: X ngày liên tiếp.
      const mCheckinToast = norm.match(/^(?:✨\s*)?📅\s*Đã điểm danh ngày\s*(\S+)!\s*Chuỗi hiện tại:\s*(\d+)\s*ngày liên tiếp\.?$/i);
      if (mCheckinToast) {
        const [, dtKey, streakNum] = mCheckinToast;
        const hasSparkle = norm.startsWith('✨');
        const pfx = hasSparkle ? '✨ ' : '';
        const map = {
          en: `${pfx}📅 Checked in for ${dtKey}! Current streak: ${streakNum} consecutive days.`,
          'zh-CN': `${pfx}📅 已完成 ${dtKey} 打卡！当前连续打卡：${streakNum} 天。`,
          'zh-TW': `${pfx}📅 已完成 ${dtKey} 打卡！目前連續打卡：${streakNum} 天。`,
          ko: `${pfx}📅 ${dtKey} 출석 체크 완료! 현재 연속 기록: ${streakNum}일 연속.`,
          ja: `${pfx}📅 ${dtKey} の出席チェック完了！現在の連続記録：${streakNum}日連続。`
        };
        if (map[code]) return lead + this.reformatDatesInText(map[code], code) + trail;
      }

      // 5. Thông báo cập nhật KPI: (💡 )?🎯 Đã cập nhật mục tiêu KPI mỗi ngày: X từ/ngày.
      const mKpiToast = norm.match(/^(?:💡\s*)?🎯\s*Đã cập nhật mục tiêu KPI mỗi ngày:\s*([\d.,]+)\s*từ\/ngày\.?$/i);
      if (mKpiToast) {
        const [, targetWords] = mKpiToast;
        const hasBulb = norm.startsWith('💡');
        const pfx = hasBulb ? '💡 ' : '';
        const map = {
          en: `${pfx}🎯 Updated daily KPI target: ${targetWords} words/day.`,
          'zh-CN': `${pfx}🎯 已更新每日 KPI 目标：${targetWords} 字/天。`,
          'zh-TW': `${pfx}🎯 已更新每日 KPI 目標：${targetWords} 字/天。`,
          ko: `${pfx}🎯 일일 KPI 목표 업데이트 완료: ${targetWords}단어/일.`,
          ja: `${pfx}🎯 1日のKPI目標を更新しました：${targetWords}語/日。`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      // 6. Tiêu đề chương mặc định & chương mẫu: Hồi 1, Hồi 2, Hồi 3: (CHAPTER 3), Chương X: Chương mới
      const mNewChap = norm.match(/^Chương\s*(\d+)\s*:\s*Chương mới$/i);
      if (mNewChap) {
        const n = mNewChap[1];
        const map = {
          en: `Chapter ${n}: New Chapter`,
          'zh-CN': `第 ${n} 章：新章节`,
          'zh-TW': `第 ${n} 章：新章節`,
          ko: `제${n}장: 새 챕터`,
          ja: `第${n}章：新規章`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mHoiChap = norm.match(/^Hồi\s*(\d+)(?:\s*:\s*\(CHAPTER\s*(\d+)\))?$/i);
      if (mHoiChap) {
        const n = mHoiChap[1];
        const map = {
          en: `Chapter ${n}`,
          'zh-CN': `第 ${n} 章`,
          'zh-TW': `第 ${n} 章`,
          ko: `제${n}장`,
          ja: `第${n}章`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mBareChap = norm.match(/^Chương\s*(\d+)$/i);
      if (mBareChap) {
        const n = mBareChap[1];
        const map = {
          en: `Chapter ${n}`,
          'zh-CN': `第 ${n} 章`,
          'zh-TW': `第 ${n} 章`,
          ko: `제${n}장`,
          ja: `第${n}章`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      // 7. Thứ trong tuần + ngày giờ trên đồng hồ Mod 42 (Thứ Hai, 16/11/2026 12:17:15, GMT +7...)
      const mWeekdayClock = norm.match(/^(Chủ Nhật|Thứ Hai|Thứ Ba|Thứ Tư|Thứ Năm|Thứ Sáu|Thứ Bảy),\s*([\s\S]+)$/i);
      if (mWeekdayClock) {
        const wdRaw = mWeekdayClock[1];
        const restClock = this.translateText(mWeekdayClock[2], code);
        const wdKey = wdRaw.toLowerCase();
        const wdTable = {
          'chủ nhật': { en: 'Sun', 'zh-CN': '周日', 'zh-TW': '週日', ko: '일요일', ja: '日曜日' },
          'thứ hai': { en: 'Mon', 'zh-CN': '周一', 'zh-TW': '週一', ko: '월요일', ja: '月曜日' },
          'thứ ba': { en: 'Tue', 'zh-CN': '周二', 'zh-TW': '週二', ko: '화요일', ja: '火曜日' },
          'thứ tư': { en: 'Wed', 'zh-CN': '周三', 'zh-TW': '週三', ko: '수요일', ja: '水曜日' },
          'thứ năm': { en: 'Thu', 'zh-CN': '周四', 'zh-TW': '週四', ko: '목요일', ja: '木曜日' },
          'thứ sáu': { en: 'Fri', 'zh-CN': '周五', 'zh-TW': '週五', ko: '금요일', ja: '金曜日' },
          'thứ bảy': { en: 'Sat', 'zh-CN': '周六', 'zh-TW': '週六', ko: '토요일', ja: '土曜日' }
        };
        const wdTranslated = wdTable[wdKey]?.[code];
        if (wdTranslated) {
          return lead + `${wdTranslated}, ${this.reformatDatesInText(restClock, code)}` + trail;
        }
      }

      // 8. Huy hiệu Story Bible & Tab 4
      const mBiblePill = norm.match(/^Story Bible:\s*Đã nạp\s*\(([\d.,]+)\s*từ\s*•\s*(\d+)\s*NV\s*•\s*(\d+)\s*Phục bút\)$/i);
      if (mBiblePill) {
        const [, wCnt, cCnt, clCnt] = mBiblePill;
        const map = {
          en: `Story Bible: Loaded (${wCnt} words • ${cCnt} Chars • ${clCnt} Clues)`,
          'zh-CN': `设定集：已加载（${wCnt} 字 • ${cCnt} 角色 • ${clCnt} 伏笔）`,
          'zh-TW': `設定集：已載入（${wCnt} 字 • ${cCnt} 角色 • ${clCnt} 伏筆）`,
          ko: `스토리 바이블: 로드됨 (${wCnt}단어 • 캐릭터 ${cCnt} • 복선 ${clCnt})`,
          ja: `設定資料集：読込済（${wCnt}語 • キャラ${cCnt} • 伏線${clCnt}）`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mCustomWeatherBtn = norm.match(/^🎭\s*Background Thời Tiết Tùy Chỉnh\s*\((\d+)\s*·\s*([\s\S]+)\)$/i);
      if (mCustomWeatherBtn) {
        const [, wmoCode, phaseLabel] = mCustomWeatherBtn;
        const locPhase = this.translateText(phaseLabel.trim(), code);
        const map = {
          en: `🎭 Custom Weather Background (${wmoCode} · ${locPhase})`,
          'zh-CN': `🎭 自定义天气背景 (${wmoCode} · ${locPhase})`,
          'zh-TW': `🎭 自訂天氣背景 (${wmoCode} · ${locPhase})`,
          ko: `🎭 사용자 지정 날씨 배경 (${wmoCode} · ${locPhase})`,
          ja: `🎭 カスタム天気背景 (${wmoCode} · ${locPhase})`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      // 9. Entry Gate: "🔒 Còn thiếu: ... . Chỉ khi đủ cả 3 bước bạn mới được vào ứng dụng."
      const mGateMissing = norm.match(/^🔒\s*Còn thiếu:\s*([\s\S]+?)\.\s*Chỉ khi đủ cả 3 bước bạn mới được vào ứng dụng\.?$/i);
      if (mGateMissing) {
        const items = mGateMissing[1].split(/\s*\+\s*/).map((s) => this.translateText(s.trim(), code)).join(' + ');
        const map = {
          en: `🔒 Missing: ${items}. You can only enter the app once all 3 steps are complete.`,
          'zh-CN': `🔒 尚未完成：${items}。只有完成全部 3 个步骤后才能进入应用。`,
          'zh-TW': `🔒 尚未完成：${items}。只有完成全部 3 個步驟後才能進入應用。`,
          ko: `🔒 미완료: ${items}. 3단계를 모두 완료해야 앱에 입장할 수 있습니다.`,
          ja: `🔒 未完了：${items}。3つのステップをすべて完了するとアプリに入れます。`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      // 10. Floating Compact Bars close / reopen toasts (mod29)
      const mCloseBar = norm.match(/^Đã đóng ([\s\S]+?)\.\s*Bạn có thể mở lại bất cứ lúc nào ở ([\s\S]+?)\.?$/i);
      if (mCloseBar) {
        const barName = this.translateText(mCloseBar[1].trim(), code);
        const reopenPlace = this.translateText(mCloseBar[2].trim(), code);
        const map = {
          en: `Closed ${barName}. You can reopen it anytime in ${reopenPlace}.`,
          'zh-CN': `已关闭${barName}。您可以随时在${reopenPlace}重新打开。`,
          'zh-TW': `已關閉${barName}。您可以隨時在${reopenPlace}重新開啟。`,
          ko: `${barName}을(를) 닫았습니다. 언제든지 ${reopenPlace}에서 다시 열 수 있습니다.`,
          ja: `${barName}を閉じました。いつでも${reopenPlace}から再度開けます。`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mReopenBar = norm.match(/^✅\s*Đã bật lại ([\s\S]+?)!?$/i);
      if (mReopenBar) {
        const barName = this.translateText(mReopenBar[1].trim(), code);
        const map = {
          en: `✅ Reopened ${barName}!`,
          'zh-CN': `✅ 已重新开启${barName}！`,
          'zh-TW': `✅ 已重新開啟${barName}！`,
          ko: `✅ ${barName}을(를) 다시 열었습니다!`,
          ja: `✅ ${barName}を再表示しました！`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      // 11. Google API Key verification & HTTP error messages (mod15)
      const mGoogleReject = norm.match(/^(❌\s*)?Google từ chối API Key \(HTTP (\d+) tại (.+?)\):\s*([\s\S]+)$/i);
      if (mGoogleReject) {
        const prefix = mGoogleReject[1] ? '❌ ' : '';
        const [, , status, via, detailRaw] = mGoogleReject;
        const detail = this.translateText(detailRaw.trim(), code);
        const map = {
          en: `${prefix}Google rejected the API Key (HTTP ${status} via ${via}): ${detail}`,
          'zh-CN': `${prefix}Google 拒绝了 API Key（${via} HTTP ${status}）：${detail}`,
          'zh-TW': `${prefix}Google 拒絕了 API Key（${via} HTTP ${status}）：${detail}`,
          ko: `${prefix}Google이 API 키를 거부했습니다 (${via} HTTP ${status}): ${detail}`,
          ja: `${prefix}Google が API キーを拒否しました（${via} HTTP ${status}）：${detail}`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mGooglePerm = norm.match(/^(❌\s*)?API Key chưa đủ quyền hoặc bị hạn chế \(HTTP (\d+) tại (.+?)\):\s*([\s\S]+)$/i);
      if (mGooglePerm) {
        const prefix = mGooglePerm[1] ? '❌ ' : '';
        const [, , status, via, detailRaw] = mGooglePerm;
        const map = {
          en: `${prefix}API Key lacks permissions or is restricted (HTTP ${status} via ${via}): ${detailRaw.trim()}`,
          'zh-CN': `${prefix}API Key 权限不足或受限（${via} HTTP ${status}）：${detailRaw.trim()}`,
          'zh-TW': `${prefix}API Key 權限不足或受限（${via} HTTP ${status}）：${detailRaw.trim()}`,
          ko: `${prefix}API 키 권한이 부족하거나 제한되었습니다 (${via} HTTP ${status}): ${detailRaw.trim()}`,
          ja: `${prefix}API キーの権限不足または制限されています（${via} HTTP ${status}）：${detailRaw.trim()}`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mGoogle429 = norm.match(/^(❌\s*)?API Key hợp lệ nhưng đang hết hạn ngạch tạm thời \(HTTP (\d+) tại (.+?)\):\s*([\s\S]+)$/i);
      if (mGoogle429) {
        const prefix = mGoogle429[1] ? '❌ ' : '';
        const [, , status, via] = mGoogle429;
        const map = {
          en: `${prefix}API Key is valid but temporarily out of quota (HTTP ${status} via ${via}). Please wait 30–60s and verify again.`,
          'zh-CN': `${prefix}API Key 有效但暂时超出配额（${via} HTTP ${status}）。请等待 30–60 秒后重试验证。`,
          'zh-TW': `${prefix}API Key 有效但暫時超出配額（${via} HTTP ${status}）。請等待 30–60 秒後重試驗證。`,
          ko: `${prefix}API 키는 유효하지만 일시적으로 할당량이 초과되었습니다 (${via} HTTP ${status}). 30~60초 후 다시 인증해 주세요.`,
          ja: `${prefix}API キーは有効ですが一時的にクォータ上限に達しました（${via} HTTP ${status}）。30〜60秒後に再認証してください。`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mGoogle404 = norm.match(/^(❌\s*)?Không tìm thấy mô hình Flash-Lite khả dụng trên tài khoản \(HTTP (\d+) tại (.+?)\):\s*([\s\S]+)$/i);
      if (mGoogle404) {
        const prefix = mGoogle404[1] ? '❌ ' : '';
        const [, , status, via, detailRaw] = mGoogle404;
        const map = {
          en: `${prefix}No available Flash-Lite model found on this account (HTTP ${status} via ${via}): ${detailRaw.trim()}`,
          'zh-CN': `${prefix}此账号未找到可用的 Flash-Lite 模型（${via} HTTP ${status}）：${detailRaw.trim()}`,
          'zh-TW': `${prefix}此帳號未找到可用的 Flash-Lite 模型（${via} HTTP ${status}）：${detailRaw.trim()}`,
          ko: `${prefix}계정에서 사용 가능한 Flash-Lite 모델을 찾을 수 없습니다 (${via} HTTP ${status}): ${detailRaw.trim()}`,
          ja: `${prefix}このアカウントで利用可能な Flash-Lite モデルが見つかりません（${via} HTTP ${status}）：${detailRaw.trim()}`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mGoogleErr = norm.match(/^(❌\s*)?Lỗi từ máy chủ Google \(HTTP (\d+) tại (.+?)\):\s*([\s\S]+)$/i);
      if (mGoogleErr) {
        const prefix = mGoogleErr[1] ? '❌ ' : '';
        const [, , status, via, detailRaw] = mGoogleErr;
        const map = {
          en: `${prefix}Google server error (HTTP ${status} via ${via}): ${detailRaw.trim()}`,
          'zh-CN': `${prefix}Google 服务器错误（${via} HTTP ${status}）：${detailRaw.trim()}`,
          'zh-TW': `${prefix}Google 伺服器錯誤（${via} HTTP ${status}）：${detailRaw.trim()}`,
          ko: `${prefix}Google 서버 오류 (${via} HTTP ${status}): ${detailRaw.trim()}`,
          ja: `${prefix}Google サーバーエラー（${via} HTTP ${status}）：${detailRaw.trim()}`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mGoogleNet = norm.match(/^(❌\s*)?Không kết nối được tới máy chủ Google \(([^)]+)\)\.([\s\S]*)$/i);
      if (mGoogleNet) {
        const prefix = mGoogleNet[1] ? '❌ ' : '';
        const detail = mGoogleNet[2];
        const map = {
          en: `${prefix}Cannot reach Google server (${detail}). Please check your internet, VPN, or AdBlock.`,
          'zh-CN': `${prefix}无法连接到 Google 服务器（${detail}）。请检查网络、VPN 或广告拦截插件。`,
          'zh-TW': `${prefix}無法連線到 Google 伺服器（${detail}）。請檢查網路、VPN 或廣告攔截套件。`,
          ko: `${prefix}Google 서버에 연결할 수 없습니다 (${detail}). 인터넷, VPN 또는 광고 차단을 확인해 주세요.`,
          ja: `${prefix}Google サーバーに接続できません（${detail}）。ネットワーク、VPN、広告ブロックをご確認ください。`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mVerifyOk = norm.match(/^(✅\s*)?Kết nối Gemini API thành công \((\d+)ms\)\s*—\s*([\s\S]+)$/i);
      if (mVerifyOk) {
        const prefix = mVerifyOk[1] ? '✅ ' : '';
        const [, , ms, rest] = mVerifyOk;
        const map = {
          en: `${prefix}Gemini API connected (${ms}ms) — ${this.translateText(rest.trim(), code)}`,
          'zh-CN': `${prefix}Gemini API 连接成功（${ms}ms）— ${this.translateText(rest.trim(), code)}`,
          'zh-TW': `${prefix}Gemini API 連線成功（${ms}ms）— ${this.translateText(rest.trim(), code)}`,
          ko: `${prefix}Gemini API 연결 성공 (${ms}ms) — ${this.translateText(rest.trim(), code)}`,
          ja: `${prefix}Gemini API 接続成功（${ms}ms）— ${this.translateText(rest.trim(), code)}`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      // 12. Billing Tier 403/429 Auto-Fallback & Chapter Hierarchy / Drag-Drop toasts
      const mFallback = norm.match(/^⚠️\s*Key của bạn hiện bị giới hạn với model ([^\s(]+)\s*\(HTTP (\d+)\),\s*đã tự động chuyển sang bản Flash \(([^)]+)\)!?$/i);
      if (mFallback) {
        const [, modelId, status, fallbackEp] = mFallback;
        const map = {
          en: `⚠️ Your API Key is restricted on model ${modelId} (HTTP ${status}); auto-switched to Flash (${fallbackEp})!`,
          'zh-CN': `⚠️ 您的密钥在模型 ${modelId} 上受限（HTTP ${status}），已自动切换至 Flash 版本（${fallbackEp}）！`,
          'zh-TW': `⚠️ 您的金鑰在模型 ${modelId} 上受限（HTTP ${status}），已自動切換至 Flash 版本（${fallbackEp}）！`,
          ko: `⚠️ API 키가 ${modelId} 모델에서 제한되어(HTTP ${status}) 자동으로 Flash(${fallbackEp})로 전환되었습니다!`,
          ja: `⚠️ APIキーはモデル ${modelId} で制限されているため（HTTP ${status}）、自動的に Flash（${fallbackEp}）へ切り替えました！`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mGroupChaps = norm.match(/^📚\s*Đã gộp (\d+) mục vào (Quyển|Chương|Cảnh):\s*"([^"]+)"!?$/i);
      if (mGroupChaps) {
        const [, cnt, lvl, grpName] = mGroupChaps;
        const lvlLoc = this.translateText(lvl, code);
        const map = {
          en: `📚 Grouped ${cnt} items into ${lvlLoc}: "${grpName}"!`,
          'zh-CN': `📚 已将 ${cnt} 项合并到${lvlLoc}：“${grpName}”！`,
          'zh-TW': `📚 已將 ${cnt} 項合併到${lvlLoc}：「${grpName}」！`,
          ko: `📚 ${cnt}개 항목을 ${lvlLoc} "${grpName}"에 병합했습니다!`,
          ja: `📚 ${cnt}件を${lvlLoc}「${grpName}」にまとめました！`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mDragChap = norm.match(/^🔀\s*Đã kéo "([^"]+)" tới vị trí #(\d+)!?$/i);
      if (mDragChap) {
        const [, title, pos] = mDragChap;
        const map = {
          en: `🔀 Moved "${title}" to position #${pos}!`,
          'zh-CN': `🔀 已将“${title}”拖动至第 #${pos} 位！`,
          'zh-TW': `🔀 已將「${title}」拖曳至第 #${pos} 位！`,
          ko: `🔀 "${title}"을(를) #${pos} 위치로 이동했습니다!`,
          ja: `🔀 「${title}」を #${pos} 番目に移動しました！`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mPresetInsert = norm.match(/^✨\s*Đã chèn mẫu lệnh:\s*"([^"]+)"!?$/i);
      if (mPresetInsert) {
        const [, pname] = mPresetInsert;
        const map = {
          en: `✨ Inserted prompt template: "${pname}"!`,
          'zh-CN': `✨ 已插入指令模板：“${pname}”！`,
          'zh-TW': `✨ 已插入指令範本：「${pname}」！`,
          ko: `✨ 프롬프트 템플릿 삽입됨: "${pname}"!`,
          ja: `✨ プロンプトテンプレートを挿入しました：「${pname}」！`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mAiRunErr = norm.match(/^❌\s*Lỗi khi chạy ([^:]+):\s*([\s\S]+)$/i);
      if (mAiRunErr) {
        const [, modeLabel, errDetail] = mAiRunErr;
        const map = {
          en: `❌ Error running ${this.translateText(modeLabel.trim(), code)}: ${errDetail.trim()}`,
          'zh-CN': `❌ 运行${this.translateText(modeLabel.trim(), code)}出错：${errDetail.trim()}`,
          'zh-TW': `❌ 執行${this.translateText(modeLabel.trim(), code)}出錯：${errDetail.trim()}`,
          ko: `❌ ${this.translateText(modeLabel.trim(), code)} 실행 오류: ${errDetail.trim()}`,
          ja: `❌ ${this.translateText(modeLabel.trim(), code)}の実行エラー：${errDetail.trim()}`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      // 13. Bộ đếm chương/từ Tab 6, tiêu đề trang động (— Noir Studio), và nhãn Cục bộ (Ngoại tuyến)
      const mChapWordCnt = norm.match(/^(📚\s*)?(\d+)\s*chương\s*\(([\d.,]+)\s*từ\)$/iu);
      if (mChapWordCnt) {
        const ico = mChapWordCnt[1] || '';
        const [, , chN, wdN] = mChapWordCnt;
        const map = {
          en: `${ico}${chN} chapters (${wdN} words)`,
          'zh-CN': `${ico}${chN} 章（${wdN} 字）`,
          'zh-TW': `${ico}${chN} 章（${wdN} 字）`,
          ko: `${ico}${chN}장 (${wdN}단어)`,
          ja: `${ico}${chN}章（${wdN}語）`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mChapAppWord = norm.match(/^(\d+)\s*chương\s*\((\d+)\s*đã duyệt\)\s*·\s*([\d.,]+)\s*từ đã viết$/i);
      if (mChapAppWord) {
        const [, chN, appN, wdN] = mChapAppWord;
        const map = {
          en: `${chN} chapters (${appN} approved) · ${wdN} words written`,
          'zh-CN': `${chN} 章（已审 ${appN} 章）· 已写 ${wdN} 字`,
          'zh-TW': `${chN} 章（已審 ${appN} 章）· 已寫 ${wdN} 字`,
          ko: `${chN}장 (${appN} 승인) · ${wdN}단어 작성`,
          ja: `${chN}章（承認済 ${appN}）· ${wdN}語執筆済`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mNoirDocTitle = norm.match(/^(.+?)\s*—\s*Noir Studio$/i);
      if (mNoirDocTitle) {
        const prefixTr = this.translateText(mNoirDocTitle[1].trim(), code);
        if (prefixTr && prefixTr !== mNoirDocTitle[1].trim()) {
          return lead + `${prefixTr} — Noir Studio` + trail;
        }
      }

      const mLocalOfflineBadge = norm.match(/^🟡\s*Cục bộ \(Ngoại tuyến\)(?:\s*·\s*(\d+)\s*tab)?$/i);
      if (mLocalOfflineBadge) {
        const tabPart = mLocalOfflineBadge[1] ? ` · ${mLocalOfflineBadge[1]} tab` : '';
        const map = {
          en: `🟡 Local (Offline)${tabPart}`,
          'zh-CN': `🟡 本地（离线）${tabPart}`,
          'zh-TW': `🟡 本機（離線）${tabPart}`,
          ko: `🟡 로컬 (오프라인)${tabPart}`,
          ja: `🟡 ローカル（オフライン）${tabPart}`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mModReady = norm.match(/^🛡️\s*(\d+)\/(\d+)\s*Module Sẵn Sàng$/i);
      if (mModReady) {
        const [, okN, totN] = mModReady;
        const map = {
          en: `🛡️ ${okN}/${totN} Modules Ready`,
          'zh-CN': `🛡️ ${okN}/${totN} 模块就绪`,
          'zh-TW': `🛡️ ${okN}/${totN} 模組就緒`,
          ko: `🛡️ ${okN}/${totN} 모듈 준비됨`,
          ja: `🛡️ ${okN}/${totN} モジュール稼働中`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      // 14. Dynamic templates for Loading Splash, Mod 21 5-Cluster Sound Library, Mod 33/51 AI Voice & Mod 51 Tabs
      const mSplashLoad = norm.match(/^⏳\s*Đang tải toàn bộ tài nguyên & (\d+) module Studio \(v(\d+)\)\.\.\.$/i);
      if (mSplashLoad) {
        const [, modN, verN] = mSplashLoad;
        const map = {
          en: `⏳ Loading all assets & ${modN} Studio modules (v${verN})...`,
          'zh-CN': `⏳ 正在加载全部资源与 ${modN} 个工作室模块 (v${verN})…`,
          'zh-TW': `⏳ 正在載入全部資源與 ${modN} 個工作室模組 (v${verN})…`,
          ko: `⏳ 전체 리소스 및 ${modN}개 스튜디오 모듈 로딩 중 (v${verN})...`,
          ja: `⏳ 全アセットと ${modN} 個のスタジオモジュールを読み込み中 (v${verN})…`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mSoundDeckHdr = norm.match(/^🎬\s*Kho Âm Thanh & Bối Cảnh 5 Cụm\s*\((\d+)\s*âm thanh\s*·\s*0 MB\)$/i);
      if (mSoundDeckHdr) {
        const cnt = mSoundDeckHdr[1];
        const map = {
          en: `🎬 5-Cluster Sound & Ambient Library (${cnt} sounds · 0 MB)`,
          'zh-CN': `🎬 5组声景与环境音效库（${cnt} 种音效 · 0 MB）`,
          'zh-TW': `🎬 5組聲景與環境音效庫（${cnt} 種音效 · 0 MB）`,
          ko: `🎬 5개 그룹 사운드 & 환경음 라이브러리 (${cnt}개 · 0 MB)`,
          ja: `🎬 5クラスター環境音・サウンド庫（${cnt}種 · 0 MB）`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mOpen5Clusters = norm.match(/^▼\s*Mở 5 cụm âm thanh\s*\((\d+)\)$/i);
      if (mOpen5Clusters) {
        const cnt = mOpen5Clusters[1];
        const map = {
          en: `▼ Expand 5 Sound Clusters (${cnt})`,
          'zh-CN': `▼ 展开 5 组音效 (${cnt})`,
          'zh-TW': `▼ 展開 5 組音效 (${cnt})`,
          ko: `▼ 5개 사운드 그룹 펼치기 (${cnt})`,
          ja: `▼ 5つの音響グループを開く (${cnt})`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mClusterItems = norm.match(/^\((\d+)\s*mục\)$/i);
      if (mClusterItems) {
        const cnt = mClusterItems[1];
        const map = {
          en: `(${cnt} items)`,
          'zh-CN': `(${cnt} 项)`,
          'zh-TW': `(${cnt} 項)`,
          ko: `(${cnt}개)`,
          ja: `(${cnt}件)`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mSoundPlaying = norm.match(/^Đang phát:\s*(.+)$/i);
      if (mSoundPlaying) {
        const inner = this.translateText(mSoundPlaying[1].trim(), code);
        const map = {
          en: `Playing: ${inner}`,
          'zh-CN': `正在播放：${inner}`,
          'zh-TW': `正在播放：${inner}`,
          ko: `재생 중: ${inner}`,
          ja: `再生中：${inner}`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mAiCloudTts = norm.match(/^🌐\s*(?:AI Cloud TTS|Google Dịch TTS)\s*\(([^)]+?)\s*—\s*Chuẩn 6 Ngôn Ngữ\)$/i);
      if (mAiCloudTts) {
        const lbl = mAiCloudTts[1].trim();
        const map = {
          en: `🌐 AI Cloud TTS (${lbl} — 6 Languages Ready)`,
          'zh-CN': `🌐 AI 云端语音 (${lbl} — 6语种标准)`,
          'zh-TW': `🌐 AI 雲端語音 (${lbl} — 6語種標準)`,
          ko: `🌐 AI 클라우드 TTS (${lbl} — 6개 언어 지원)`,
          ja: `🌐 AI クラウド音声 (${lbl} — 6言語対応)`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mGttsReady = norm.match(/^🌐\s*(?:AI Cloud TTS|Google Dịch TTS)\s*\(([^)]+)\)\s*—\s*Sẵn sàng phát trực tiếp$/i);
      if (mGttsReady) {
        const lbl = mGttsReady[1].trim();
        const map = {
          en: `🌐 AI Cloud TTS (${lbl}) — Ready to speak`,
          'zh-CN': `🌐 AI 云端语音 (${lbl}) — 随时可播放`,
          'zh-TW': `🌐 AI 雲端語音 (${lbl}) — 隨時可播放`,
          ko: `🌐 AI 클라우드 TTS (${lbl}) — 바로 재생 가능`,
          ja: `🌐 AI クラウド音声 (${lbl}) — 再生準備完了`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mLl51Start = norm.match(/^🚀\s*Vào Bảng Từ Vựng, Ngữ Pháp & Flashcard\s*\((\d+)\s*ngoại ngữ\)\s*➔$/i);
      if (mLl51Start) {
        const n = mLl51Start[1];
        const map = {
          en: `🚀 Enter Vocabulary, Grammar & Flashcards (${n} languages) ➔`,
          'zh-CN': `🚀 进入词汇表、语法与闪卡工作室（${n} 种外语）➔`,
          'zh-TW': `🚀 進入詞彙表、文法與閃卡工作室（${n} 種外語）➔`,
          ko: `🚀 어휘·문법·플래시카드 스튜디오 입장 (${n}개 언어) ➔`,
          ja: `🚀 単語・文法・単語帳スタジオへ（${n}言語）➔`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mLl51VocabTab = norm.match(/^📖\s*Bảng Từ Vựng\s*\((\d+)\)$/i);
      if (mLl51VocabTab) {
        const n = mLl51VocabTab[1];
        const map = {
          en: `📖 Vocabulary Table (${n})`,
          'zh-CN': `📖 词汇表 (${n})`,
          'zh-TW': `📖 詞彙表 (${n})`,
          ko: `📖 어휘 표 (${n})`,
          ja: `📖 単語リスト (${n})`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mLl51FcTab = norm.match(/^🃏\s*Flashcard 6 Chế Độ\s*\((\d+)\s*bộ\)$/i);
      if (mLl51FcTab) {
        const n = mLl51FcTab[1];
        const map = {
          en: `🃏 6-Mode Flashcards (${n} decks)`,
          'zh-CN': `🃏 6模式闪卡 (${n} 套)`,
          'zh-TW': `🃏 6模式閃卡 (${n} 套)`,
          ko: `🃏 6모드 플래시카드 (${n}세트)`,
          ja: `🃏 6モード単語帳 (${n}セット)`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mLl51StarBtn = norm.match(/^⭐\s*Chỉ hiện từ yêu thích\s*\((\d+)\)$/i);
      if (mLl51StarBtn) {
        const n = mLl51StarBtn[1];
        const map = {
          en: `⭐ Starred Only (${n})`,
          'zh-CN': `⭐ 仅看收藏 (${n})`,
          'zh-TW': `⭐ 僅看收藏 (${n})`,
          ko: `⭐ 즐겨찾기만 (${n})`,
          ja: `⭐ お気に入りのみ (${n})`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mLl51SelCnt = norm.match(/^✅\s*Đã chọn:\s*(\d+)\/(\d+)$/i);
      if (mLl51SelCnt) {
        const [, a, b] = mLl51SelCnt;
        const map = {
          en: `✅ Selected: ${a}/${b}`,
          'zh-CN': `✅ 已选：${a}/${b}`,
          'zh-TW': `✅ 已選：${a}/${b}`,
          ko: `✅ 선택됨: ${a}/${b}`,
          ja: `✅ 選択済：${a}/${b}`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mModeOutTitle = norm.match(/^📄\s*Đầu ra riêng:\s*Chế độ\s*(\d+)(?::\s*(.+))?$/i);
      if (mModeOutTitle) {
        const n = mModeOutTitle[1];
        const sub = mModeOutTitle[2] ? `: ${this.translateText(mModeOutTitle[2].trim(), code)}` : '';
        const map = {
          en: `📄 Dedicated Output: Mode ${n}${sub}`,
          'zh-CN': `📄 独立输出：模式 ${n}${sub}`,
          'zh-TW': `📄 獨立輸出：模式 ${n}${sub}`,
          ko: `📄 전용 출력: 모드 ${n}${sub}`,
          ja: `📄 専用出力：モード ${n}${sub}`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mRagHintDot = norm.match(/^Nhập từ khóa bên trên để tìm nhanh chi tiết, nhân vật hoặc phục bút trong toàn bộ\s*(\d[\d.,]*)\s*đoạn ký ức\.+$/i);
      if (mRagHintDot) {
        const cnt = mRagHintDot[1];
        const map = {
          en: `Enter keywords above to quickly search details, characters, or clues across all ${cnt} memory chunks.`,
          'zh-CN': `在上方输入关键词，即可快速检索全部 ${cnt} 条记忆片段中的细节、角色与伏笔。`,
          'zh-TW': `在上方輸入關鍵詞，即可快速檢索全部 ${cnt} 條記憶片段中的細節、角色與伏筆。`,
          ko: `위 입력창에 키워드를 입력하면 전체 ${cnt}개 기억 조각에서 세부 내용·인물·복선을 즉시 검색합니다.`,
          ja: `上にキーワードを入力すると、全 ${cnt} 件の記憶チャンクから詳細・登場人物・伏線を即時検索できます。`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mAsciiSlot = norm.match(/^(\d+)\.\s*Khung\s*(\d+):\s*(.+)$/i);
      if (mAsciiSlot) {
        const [, idxN, slotN, titlePart] = mAsciiSlot;
        const tLoc = this.translateText(titlePart.trim(), code);
        const map = {
          en: `${idxN}. Slot ${slotN}: ${tLoc}`,
          'zh-CN': `${idxN}. 槽位 ${slotN}：${tLoc}`,
          'zh-TW': `${idxN}. 槽位 ${slotN}：${tLoc}`,
          ko: `${idxN}. 슬롯 ${slotN}: ${tLoc}`,
          ja: `${idxN}. スロット ${slotN}：${tLoc}`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mGeminiOptPrefix = norm.match(/^((?:💎|⭐|🚀|⚡)\s+)((?:🧪|⚡|🌟|👑|💎|🔥|🪶)\s*Gemini\s+[\s\S]+)$/);
      if (mGeminiOptPrefix) {
        const innerTr = this.translateText(mGeminiOptPrefix[2].trim(), code);
        if (innerTr && innerTr !== mGeminiOptPrefix[2].trim()) {
          return lead + mGeminiOptPrefix[1] + innerTr + trail;
        }
      }

      const mMod39WaitSec = norm.match(/^⏱️\s*Đang dò & đệm luồng:\s*(\d+)s$/i);
      if (mMod39WaitSec) {
        const sec = mMod39WaitSec[1];
        const map = {
          en: `⏱️ Probing & buffering stream: ${sec}s`,
          'zh-CN': `⏱️ 正在探测并缓冲流：${sec}秒`,
          'zh-TW': `⏱️ 正在探測並緩衝串流：${sec}秒`,
          ko: `⏱️ 스트림 탐색 및 버퍼링 중: ${sec}초`,
          ja: `⏱️ ストリーム探索・バッファ中：${sec}秒`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      // 15. Mod 47 Performance & RAM Manager dynamic pills
      const mMod47Ram = norm.match(/^(📊\s*)?RAM trình duyệt:\s*([\d.]+)\s*MB\s*\/\s*([\d.]+)\s*MB$/i);
      if (mMod47Ram) {
        const ico = mMod47Ram[1] || '';
        const [, , used, lim] = mMod47Ram;
        const map = {
          en: `${ico}Browser RAM: ${used} MB / ${lim} MB`,
          'zh-CN': `${ico}浏览器内存：${used} MB / ${lim} MB`,
          'zh-TW': `${ico}瀏覽器記憶體：${used} MB / ${lim} MB`,
          ko: `${ico}브라우저 RAM: ${used} MB / ${lim} MB`,
          ja: `${ico}ブラウザRAM：${used} MB / ${lim} MB`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mMod47Disabled = norm.match(/^Đang tắt\s*(\d+)\/(\d+)\s*hiệu ứng phụ\s*·\s*Tự ngủ khi thoát:?$/i);
      if (mMod47Disabled) {
        const [, offN, totN] = mMod47Disabled;
        const map = {
          en: `Disabled ${offN}/${totN} extra effects · Auto-sleep on hide:`,
          'zh-CN': `已关闭 ${offN}/${totN} 项附加特效 · 切后台自动休眠：`,
          'zh-TW': `已關閉 ${offN}/${totN} 項附加特效 · 切背景自動休眠：`,
          ko: `부가 효과 ${offN}/${totN}개 꺼짐 · 이탈 시 자동 절전:`,
          ja: `追加エフェクト ${offN}/${totN} 停止中 · 非表示時自動スリープ：`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mMod47Ess = norm.match(/^((?:🎵|📺|🍅|⏰|🛡️)\s+)?(.+?)\s*·\s*(Đang chờ|Đang chạy|Đang bật|Luôn bảo vệ)$/iu);
      if (mMod47Ess) {
        const ico = mMod47Ess[1] || '';
        const svcTr = this.translateText(mMod47Ess[2].trim(), code);
        const stTr = this.translateText(mMod47Ess[3].trim(), code);
        return lead + `${ico}${svcTr} · ${stTr}` + trail;
      }

      const mMod31Encyc = norm.match(/^📚\s*Bách Khoa Tính Năng\s*\((\d+)\/(\d+)\)$/iu);
      if (mMod31Encyc) {
        const [, a, b] = mMod31Encyc;
        const map = {
          en: `📚 Feature Encyclopedia (${a}/${b})`,
          'zh-CN': `📚 功能百科 (${a}/${b})`,
          'zh-TW': `📚 功能百科 (${a}/${b})`,
          ko: `📚 기능 백과 (${a}/${b})`,
          ja: `📚 機能百科 (${a}/${b})`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mMod31BulletTitle = norm.match(/^▸\s*(.+)$/);
      if (mMod31BulletTitle) {
        const inner = this.translateText(mMod31BulletTitle[1].trim(), code);
        if (inner && inner !== mMod31BulletTitle[1].trim()) {
          return lead + `▸ ${inner}` + trail;
        }
      }

      const mMod38Quota = norm.match(/^Đang đo dung lượng bộ nhớ trình duyệt\.+\s*\(LocalStorage:\s*([\d.,]+\s*[A-Z]+)\s*qua\s*(\d+)\s*khóa\)$/i);
      if (mMod38Quota) {
        const [, sz, keys] = mMod38Quota;
        const map = {
          en: `Measuring browser storage quota... (LocalStorage: ${sz} across ${keys} keys)`,
          'zh-CN': `正在测量浏览器存储容量……（LocalStorage：${sz}，共 ${keys} 个键值）`,
          'zh-TW': `正在測量瀏覽器儲存容量……（LocalStorage：${sz}，共 ${keys} 個鍵值）`,
          ko: `브라우저 저장소 용량 측정 중... (LocalStorage: ${sz}, ${keys}개 키)`,
          ja: `ブラウザ保存容量を計測中…（LocalStorage：${sz}・${keys}キー）`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mModeCmdTitle = norm.match(/^🗂️\s*Ô lệnh riêng:\s*Chế độ\s*(\d+)$/i);
      if (mModeCmdTitle) {
        const n = mModeCmdTitle[1];
        const map = {
          en: `🗂️ Dedicated Command Box: Mode ${n}`,
          'zh-CN': `🗂️ 独立指令框：模式 ${n}`,
          'zh-TW': `🗂️ 獨立指令框：模式 ${n}`,
          ko: `🗂️ 전용 명령 상자: 모드 ${n}`,
          ja: `🗂️ 専用コマンド欄：モード ${n}`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mTab5BgPerfCombined = norm.match(/^✨\s*Chỉnh độ sáng\s*&\s*độ mượt nền(?:\s*▾)?\s+(.+)$/iu);
      if (mTab5BgPerfCombined) {
        const titleTr = this.translateText('✨ Chỉnh độ sáng & độ mượt nền ▾', code);
        const badgeTr = this.translateText(mTab5BgPerfCombined[1].trim(), code);
        return lead + `${titleTr} ${badgeTr}` + trail;
      }

      const mOssPromptTitle = norm.match(/^✨\s*Tải gói hỗ trợ cho "([^"]+)"\?$/iu);
      if (mOssPromptTitle) {
        const featTr = this.translateText(mOssPromptTitle[1].trim(), code);
        const map = {
          en: `✨ Download support pack for "${featTr}"?`,
          'zh-CN': `✨ 下载“${featTr}”的离线支持包？`,
          'zh-TW': `✨ 下載「${featTr}」的離線支援包？`,
          ko: `✨ "${featTr}" 지원 팩을 내려받을까요?`,
          ja: `✨ 「${featTr}」のサポートパックを保存しますか？`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mOssPromptDesc = norm.match(/^Tải gói hỗ trợ miễn phí về máy để dùng "([^"]+)" đẹp và đầy đủ hơn\. Bạn có thể quản lý hoặc xóa bất cứ lúc nào trong mục Quản lý Hiệu năng(?:\s*\(Mod 47\))?\.$/iu);
      if (mOssPromptDesc) {
        const featTr = this.translateText(mOssPromptDesc[1].trim(), code);
        const map = {
          en: `Download this free support pack to use "${featTr}" more smoothly and completely. You can manage or remove it anytime in Performance Manager.`,
          'zh-CN': `下载此免费支持包到本机，以更美观完整地使用“${featTr}”。您随时可在性能与扩展管理中查看或删除。`,
          'zh-TW': `下載此免費支援包到本機，以更美觀完整地使用「${featTr}」。您隨時可在效能與擴充管理中查看或刪除。`,
          ko: `이 무료 지원 팩을 기기에 내려받으면 "${featTr}" 기능을 더 깔끔하고 완전하게 사용할 수 있습니다. 성능 및 확장 관리에서 언제든 관리하거나 삭제할 수 있습니다.`,
          ja: `この無料サポートパックを端末に保存すると、「${featTr}」をより美しく快適に利用できます。パフォーマンス管理からいつでも管理・削除できます。`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      // 16. OSS Status Banner, Card Hub Badges & Mod 54/55 Dynamic Counters
      const mOssBanner = norm.match(/^(?:📦\s*)?Đã nhận diện\s+(\d+)\/(\d+)\s+công cụ mã nguồn mở trên máy\s*·\s*Còn thiếu\s+(\d+)\s+gói chưa tải\s*\(([^)]+)\)$/iu);
      if (mOssBanner) {
        const [, okC, totC, missC, szStr] = mOssBanner;
        const prefix = norm.startsWith('📦') ? '📦 ' : '';
        const map = {
          en: `${prefix}Detected ${okC}/${totC} local OSS tools · ${missC} packs not yet downloaded (${szStr})`,
          'zh-CN': `${prefix}已识别本机 ${okC}/${totC} 个开源组件 · 尚缺 ${missC} 个扩展包待下载 (${szStr})`,
          'zh-TW': `${prefix}已識別本機 ${okC}/${totC} 個開源元件 · 尚缺 ${missC} 個擴充包待下載 (${szStr})`,
          ko: `${prefix}로컬 OSS 도구 ${okC}/${totC}개 감지됨 · 미설치 ${missC}개 팩 (${szStr})`,
          ja: `${prefix}ローカルOSSツール ${okC}/${totC}件を検出 · 未取得 ${missC}パック (${szStr})`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mOssDlRest = norm.match(/^(?:⬇️\s*)?Tải nốt\s+(\d+)\s+gói còn thiếu$/iu);
      if (mOssDlRest) {
        const n = mOssDlRest[1];
        const hasIcon = norm.startsWith('⬇️');
        const pfx = hasIcon ? '⬇️ ' : '';
        const map = {
          en: `${pfx}Download Remaining ${n} Packs`,
          'zh-CN': `${pfx}下载剩余 ${n} 个扩展包`,
          'zh-TW': `${pfx}下載剩餘 ${n} 個擴充包`,
          ko: `${pfx}남은 ${n}개 팩 다운로드`,
          ja: `${pfx}残り ${n} パックをダウンロード`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mNTools = norm.match(/^(\d+)\s+công cụ$/iu);
      if (mNTools) {
        const n = mNTools[1];
        const map = { en: `${n} tools`, 'zh-CN': `${n} 个工具`, 'zh-TW': `${n} 個工具`, ko: `${n}개 도구`, ja: `${n} ツール` };
        if (map[code]) return lead + map[code] + trail;
      }

      const mPageOf = norm.match(/^Trang\s+(\d+)\s*\/\s*(\d+)$/iu);
      if (mPageOf) {
        const [, p, tot] = mPageOf;
        const map = { en: `Page ${p} / ${tot}`, 'zh-CN': `第 ${p} / ${tot} 页`, 'zh-TW': `第 ${p} / ${tot} 頁`, ko: `${p} / ${tot} 페이지`, ja: `${p} / ${tot} ページ` };
        if (map[code]) return lead + map[code] + trail;
      }

      const mPageSingle = norm.match(/^Trang\s+(\d+)$/iu);
      if (mPageSingle) {
        const p = mPageSingle[1];
        const map = { en: `Page ${p}`, 'zh-CN': `第 ${p} 页`, 'zh-TW': `第 ${p} 頁`, ko: `${p}페이지`, ja: `${p}ページ` };
        if (map[code]) return lead + map[code] + trail;
      }

      const mM54Step1 = norm.match(/^(?:📥\s*)?Bước 1:\s*Nạp Mẫu\s*\((\d+)\/(\d+)\s*chữ thật\)$/iu);
      if (mM54Step1) {
        const [, a, b] = mM54Step1;
        const pfx = norm.startsWith('📥') ? '📥 ' : '';
        const map = {
          en: `${pfx}Step 1: Load Sample (${a}/${b} real glyphs)`,
          'zh-CN': `${pfx}第 1 步：导入样本（${a}/${b} 真实手写字）`,
          'zh-TW': `${pfx}第 1 步：匯入樣本（${a}/${b} 真實手寫字）`,
          ko: `${pfx}1단계: 샘플 불러오기 (${a}/${b} 실제 글자)`,
          ja: `${pfx}ステップ1：見本読込（${a}/${b} 文字）`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mM54Step2 = norm.match(/^✍️\s*Bước 2:\s*Văn Bản & Bút\s*\(([^)]+)\)$/iu);
      if (mM54Step2) {
        const meta = mM54Step2[1];
        const map = {
          en: `✍️ Step 2: Text & Pen (${meta})`,
          'zh-CN': `✍️ 第 2 步：文本与笔触 (${meta})`,
          'zh-TW': `✍️ 第 2 步：文字與筆觸 (${meta})`,
          ko: `✍️ 2단계: 텍스트 & 펜 (${meta})`,
          ja: `✍️ ステップ2：文章とペン (${meta})`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mM54Step3 = norm.match(/^📤\s*Bước 3:\s*Xuất PDF\s*\((\d+)\s*trang\s*A4\)$/iu);
      if (mM54Step3) {
        const n = mM54Step3[1];
        const map = {
          en: `📤 Step 3: Export PDF (${n} A4 pages)`,
          'zh-CN': `📤 第 3 步：导出 PDF（${n} 页 A4）`,
          'zh-TW': `📤 第 3 步：匯出 PDF（${n} 頁 A4）`,
          ko: `📤 3단계: PDF 내보내기 (A4 ${n}페이지)`,
          ja: `📤 ステップ3：PDF出力（A4 ${n}ページ）`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mM54DrawBtn = norm.match(/^✍️\s*Mở Bảng Vẽ Chữ Tay\s*\((\d+)\/(\d+)\)$/iu);
      if (mM54DrawBtn) {
        const [, a, b] = mM54DrawBtn;
        const map = {
          en: `✍️ Open Handwriting Canvas (${a}/${b})`,
          'zh-CN': `✍️ 打开手写绘字板 (${a}/${b})`,
          'zh-TW': `✍️ 開啟手寫繪字板 (${a}/${b})`,
          ko: `✍️ 손글씨 캔버스 열기 (${a}/${b})`,
          ja: `✍️ 手書きキャンバスを開く (${a}/${b})`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mM54Way1 = norm.match(/^(⭐\s*Cách 1:|📋\s*Tải)\s*Tờ Mẫu\s*(\d+)\s*Ô\s*\(([^)]+)\)$/iu);
      if (mM54Way1) {
        const isDl = /Tải/i.test(mM54Way1[1]);
        const [, , cells, lg] = mM54Way1;
        const map = {
          en: isDl ? `📋 Download ${cells}-Box Sheet (${lg})` : `⭐ Option 1: ${cells}-Box Sample Sheet (${lg})`,
          'zh-CN': isDl ? `📋 下载 ${cells} 格模板 (${lg})` : `⭐ 方式 1：${cells} 格手写模板 (${lg})`,
          'zh-TW': isDl ? `📋 下載 ${cells} 格範本 (${lg})` : `⭐ 方式 1：${cells} 格手寫範本 (${lg})`,
          ko: isDl ? `📋 ${cells}칸 양식지 다운로드 (${lg})` : `⭐ 방법 1: ${cells}칸 샘플 양식지 (${lg})`,
          ja: isDl ? `📋 ${cells}マス用紙をダウンロード (${lg})` : `⭐ 方法1：${cells}マス見本用紙 (${lg})`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mM54Coverage = norm.match(/^🔍\s*Lưới Kiểm Tra Độ Phủ Chữ Thật Của Bạn\s*\((\d+)\/(\d+)\s*ô gốc\s*·\s*Chạm ô bất kỳ để vẽ\/sửa ngay\)$/iu);
      if (mM54Coverage) {
        const [, a, b] = mM54Coverage;
        const map = {
          en: `🔍 Real Glyph Coverage Grid (${a}/${b} core boxes · Tap any box to draw/edit)`,
          'zh-CN': `🔍 真实字迹覆盖网格（${a}/${b} 基础格 · 点击任意格子手绘或修改）`,
          'zh-TW': `🔍 真實字跡覆蓋網格（${a}/${b} 基礎格 · 點擊任意格子手繪或修改）`,
          ko: `🔍 실제 글씨 커버리지 격자 (${a}/${b} 기본 칸 · 클릭하여 바로 그리기/수정)`,
          ja: `🔍 実筆跡カバレッジ一覧（基本${a}/${b}枠 · タップして描画/編集）`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mM55Prog = norm.match(/^🎙️\s*Đã thu\s*(\d+)\/(\d+)\s*ngữ khí\s*—\s*(.+)$/iu);
      if (mM55Prog) {
        const [, a, b, tailTxt] = mM55Prog;
        const tailTr = this.translateText(tailTxt.trim(), code);
        const map = {
          en: `🎙️ Recorded ${a}/${b} moods — ${tailTr}`,
          'zh-CN': `🎙️ 已录制 ${a}/${b} 种语气 — ${tailTr}`,
          'zh-TW': `🎙️ 已錄製 ${a}/${b} 種語氣 — ${tailTr}`,
          ko: `🎙️ ${a}/${b}개 억양 녹음됨 — ${tailTr}`,
          ja: `🎙️ ${a}/${b}種の声調を収録済み — ${tailTr}`
        };
        if (map[code]) return lead + map[code] + trail;
      }

      const mM47PkgCount = norm.match(/^(\d+)\s+gói\s+OSS/i);
      if (mM47PkgCount && norm === mM47PkgCount[0]) {
        const n = mM47PkgCount[1];
        const map = { en: `${n} OSS packages`, 'zh-CN': `${n} 个开源包`, 'zh-TW': `${n} 個開源包`, ko: `OSS 패키지 ${n}개`, ja: `${n} OSSパッケージ` };
        if (map[code]) return lead + map[code] + trail;
      }

      if (Array.isArray(pack.patterns)) {
        for (let i = 0; i < pack.patterns.length; i++) {
          const rule = pack.patterns[i];
          if (!rule || !rule[0]) continue;
          const regex = rule[0];
          const repl = rule[1];
          if (regex instanceof RegExp) regex.lastIndex = 0;
          if (regex.test(norm)) {
            if (regex instanceof RegExp) regex.lastIndex = 0;
            const replaced = typeof repl === 'function' ? norm.replace(regex, repl) : norm.replace(regex, repl);
            const finalOut = sourceHasViOrToken ? this.reformatDatesInText(replaced, code) : replaced;
            return lead + finalOut + trail;
          }
        }
      }

      // 16b. Tách tiền tố emoji/ký hiệu dẫn đầu nếu phần lõi khớp exact hoặc pattern (VD: "⬇️ Tải xuống tệp ngay", "📑 Gộp nhiều PDF...")
      if (!this._inPrefixSplit && sourceHasViOrToken) {
        const mLeadSym = norm.match(/^([\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\u200D•·➤►▶◀]+\s+)(.+)$/u);
        if (mLeadSym) {
          this._inPrefixSplit = true;
          try {
            const subTr = this.translateText(mLeadSym[2], code);
            if (subTr && subTr !== mLeadSym[2] && !/[À-ỹ]/.test(subTr.replace(/(?:Tiếng Việt|ĐăngLovePDF|ĐăngScammer|ĐăngLườiChépTay|Giọng Đăng|Mai Hải Đăng|Việt Nam|Hà Nội|Đà Nẵng|Sài Gòn|SaLưới)/gi, ''))) {
              return lead + mLeadSym[1] + subTr + trail;
            }
          } finally {
            this._inPrefixSplit = false;
          }
        }
      }

      const phrases = this.getPreparedPhrases(code, pack);
      if (phrases.length > 0 && /[À-ỹ]/.test(norm)) {
        let out = norm;
        let touched = false;
        for (let i = 0; i < phrases.length; i++) {
          const srcPhrase = phrases[i][0];
          const dstPhrase = phrases[i][1];
          if (out.includes(srcPhrase)) {
            out = out.split(srcPhrase).join(dstPhrase);
            touched = true;
          }
        }
        if (touched) return lead + this.reformatDatesInText(out, code) + trail;
      }

      // Chuyển định dạng ngày DD/MM/YYYY độc lập (hoặc trong chuỗi có tiếng Việt) sang chuẩn quốc gia
      if (/^\d{1,2}\/\d{1,2}\/\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?$/.test(norm) || sourceHasViOrToken) {
        const converted = this.reformatDatesInText(norm, code);
        if (converted !== norm) {
          return lead + converted + trail;
        }
      }

      return rawText;
    }

    translatePromptFrame(rawText, code = this.currentLang) {
      if (typeof rawText !== 'string' || !rawText || !code || code === 'vi') return rawText;
      const pack = this.getPack(code);
      if (!pack) return rawText;

      const promptExact = pack.promptExact || {};
      const promptPatterns = Array.isArray(pack.promptPatterns) ? pack.promptPatterns : [];
      const uiExact = pack.exact || {};
      const uiPatterns = Array.isArray(pack.patterns) ? pack.patterns : [];

      const lines = rawText.split(/\r?\n/);
      let changed = false;

      const trInline = (val) => {
        const s = String(val ?? '');
        if (!s) return s;
        if (Object.prototype.hasOwnProperty.call(promptExact, s)) return promptExact[s];
        if (Object.prototype.hasOwnProperty.call(uiExact, s)) return uiExact[s];
        const viaUi = this.translateText(s, code);
        if (viaUi !== s) return viaUi;
        return s;
      };

      const outLines = lines.map((line) => {
        if (!line || !line.trim()) return line;
        const m = line.match(/^([ \t]*)([\s\S]*?)([ \t]*)$/);
        const lead = m ? m[1] : '';
        const core = m ? m[2] : line;
        const trail = m ? m[3] : '';
        if (!core) return line;

        if (Object.prototype.hasOwnProperty.call(promptExact, core)) {
          changed = true;
          return lead + this.reformatDatesInText(promptExact[core], code) + trail;
        }
        if (Object.prototype.hasOwnProperty.call(uiExact, core)) {
          changed = true;
          return lead + this.reformatDatesInText(uiExact[core], code) + trail;
        }

        for (let i = 0; i < promptPatterns.length; i++) {
          const rule = promptPatterns[i];
          if (!rule || !rule[0]) continue;
          const rx = rule[0];
          const repl = rule[1];
          if (rx instanceof RegExp) rx.lastIndex = 0;
          if (rx.test(core)) {
            if (rx instanceof RegExp) rx.lastIndex = 0;
            const replaced =
              typeof repl === 'function'
                ? core.replace(rx, (...args) => repl(...args, trInline))
                : core.replace(rx, repl);
            changed = true;
            return lead + this.reformatDatesInText(replaced, code) + trail;
          }
        }

        for (let i = 0; i < uiPatterns.length; i++) {
          const rule = uiPatterns[i];
          if (!rule || !rule[0]) continue;
          const rx = rule[0];
          const repl = rule[1];
          if (rx instanceof RegExp) rx.lastIndex = 0;
          if (rx.test(core)) {
            if (rx instanceof RegExp) rx.lastIndex = 0;
            const replaced = typeof repl === 'function' ? core.replace(rx, repl) : core.replace(rx, repl);
            changed = true;
            return lead + this.reformatDatesInText(replaced, code) + trail;
          }
        }

        const viaText = this.translateText(core, code);
        if (viaText !== core) {
          changed = true;
          return lead + viaText + trail;
        }

        return line;
      });

      return changed ? outLines.join('\n') : rawText;
    }

    syncDefaultInputValues() {
      if (typeof document === 'undefined') return;
      const povDefault = 'Ngôi thứ 3 giới hạn (Theo sát nhân vật chính)';
      const inputs = Array.from(document.querySelectorAll('input[data-i18n-default-value], #select-scene-pov'));
      const seen = new Set();
      inputs.forEach((el) => {
        if (!el || seen.has(el)) return;
        seen.add(el);
        const orig = el.getAttribute('data-i18n-default-value') || (el.id === 'select-scene-pov' ? povDefault : '');
        if (!orig) return;
        if (!el.hasAttribute('data-i18n-default-value')) {
          el.setAttribute('data-i18n-default-value', orig);
        }
        const cur = String(el.value || '').trim();
        let isKnownDefault = cur === orig;
        if (!isKnownDefault && cur) {
          for (let i = 0; i < this.packOrder.length; i++) {
            const c = this.packOrder[i];
            if (this.translateText(orig, c) === cur) {
              isKnownDefault = true;
              break;
            }
          }
        }
        if (isKnownDefault) {
          const nextVal = this.currentLang === 'vi' ? orig : this.translateText(orig, this.currentLang);
          if (el.value !== nextVal) {
            el.value = nextVal;
          }
        }
      });

      const bibleTextareas = [
        'textarea-bible-template-frame',
        'textarea-rendered-bible-content',
        'input-bible-anti-cliche',
        'textarea-anti-cliche-blacklist',
        'textarea-tab4-notebooklm-prompt'
      ];
      bibleTextareas.forEach((id) => {
        const ta = document.getElementById(id);
        if (!ta || typeof ta.value !== 'string') return;
        const curVal = ta.value;
        if (!curVal.trim()) return;
        if (!ta._i18nViSource || (this.currentLang === 'vi' && curVal !== ta._i18nLastApplied)) {
          ta._i18nViSource = curVal;
        }
        if (this.currentLang === 'vi') {
          if (ta._i18nViSource && ta.value !== ta._i18nViSource) {
            ta.value = ta._i18nViSource;
          }
          ta._i18nLastApplied = ta.value;
          return;
        }
        if (curVal !== ta._i18nLastApplied && curVal !== ta._i18nViSource) {
          ta._i18nViSource = curVal;
        }
        const srcText = ta._i18nViSource || curVal;
        const nextText = this.translatePromptFrame(srcText, this.currentLang);
        if (ta.value !== nextText) {
          ta.value = nextText;
        }
        ta._i18nLastApplied = ta.value;
      });
    }

    isExcludedTextNode(textNode) {
      if (!textNode || !textNode.parentElement) return true;
      const parentEl = textNode.parentElement;
      if (parentEl.closest && parentEl.closest(this.excludedSelector)) return true;
      return false;
    }

    isExcludedAttrElement(el) {
      if (!el || el.nodeType !== 1) return true;
      if (el.closest && el.closest(this.attrExcludedSelector)) return true;
      return false;
    }

    processTextNode(textNode, skipExcludeCheck = false) {
      if (!textNode || textNode.nodeType !== 3 || !this.origTextMap) return;
      if (!skipExcludeCheck && this.isExcludedTextNode(textNode)) return;

      const currentVal = textNode.nodeValue;
      let entry = this.origTextMap.get(textNode);

      if (this.currentLang === 'vi') {
        if (entry) {
          if (currentVal !== entry.lastApplied && currentVal !== entry.src) {
            entry.src = this.resolveCanonicalViSource(currentVal);
          }
          if (textNode.nodeValue !== entry.src) {
            textNode.nodeValue = entry.src;
          }
          entry.lastApplied = entry.src;
        } else {
          // v199: Kể cả TextNode mới dựng bởi tr(...) ở ngoại ngữ lần 1 → vẫn khôi phục chuẩn về Tiếng Việt!
          const recoveredVi = this.resolveCanonicalViSource(currentVal);
          if (recoveredVi && recoveredVi !== currentVal) {
            this.origTextMap.set(textNode, { src: recoveredVi, lastApplied: recoveredVi });
            textNode.nodeValue = recoveredVi;
          }
        }
        return;
      }

      if (!entry) {
        const canonicalSrc = this.resolveCanonicalViSource(currentVal);
        entry = { src: canonicalSrc, lastApplied: currentVal };
        this.origTextMap.set(textNode, entry);
      } else if (currentVal !== entry.lastApplied) {
        // Code runtime mới vừa ghi chuỗi mới vào node -> quy chuẩn về bản gốc Tiếng Việt nếu đã bị tr(...) dịch sẵn!
        entry.src = this.resolveCanonicalViSource(currentVal);
      }

      const targetVal = this.translateText(entry.src, this.currentLang);
      if (textNode.nodeValue !== targetVal) {
        textNode.nodeValue = targetVal;
      }
      entry.lastApplied = textNode.nodeValue;
    }

    processElementAttributes(el) {
      if (!el || el.nodeType !== 1 || !this.origAttrMap) return;
      if (this.isExcludedAttrElement(el)) return;

      let attrStore = this.origAttrMap.get(el);
      if (!attrStore) {
        attrStore = {};
        this.origAttrMap.set(el, attrStore);
      }

      for (let i = 0; i < this.translatableAttrs.length; i++) {
        const attrName = this.translatableAttrs[i];
        if (!el.hasAttribute(attrName)) continue;
        const currentAttr = el.getAttribute(attrName);
        if (currentAttr === null) continue;

        let rec = attrStore[attrName];
        if (this.currentLang === 'vi') {
          if (rec) {
            if (currentAttr !== rec.lastApplied && currentAttr !== rec.src) {
              rec.src = this.resolveCanonicalViSource(currentAttr);
            }
            if (currentAttr !== rec.src) {
              el.setAttribute(attrName, rec.src);
            }
            rec.lastApplied = rec.src;
          } else {
            const recoveredAttr = this.resolveCanonicalViSource(currentAttr);
            if (recoveredAttr && recoveredAttr !== currentAttr) {
              attrStore[attrName] = { src: recoveredAttr, lastApplied: recoveredAttr };
              el.setAttribute(attrName, recoveredAttr);
            }
          }
          continue;
        }

        if (!rec) {
          rec = { src: this.resolveCanonicalViSource(currentAttr), lastApplied: currentAttr };
          attrStore[attrName] = rec;
        } else if (currentAttr !== rec.lastApplied) {
          rec.src = this.resolveCanonicalViSource(currentAttr);
        }

        const nextAttr = this.translateText(rec.src, this.currentLang);
        if (currentAttr !== nextAttr) {
          el.setAttribute(attrName, nextAttr);
        }
        rec.lastApplied = el.getAttribute(attrName);
      }
    }

    syncDocumentTitle() {
      if (typeof document === 'undefined') return;
      const curTitle = document.title || '';
      if (!this.origDocTitle) {
        this.origDocTitle = curTitle;
        this.lastAppliedDocTitle = curTitle;
      }
      if (this.currentLang === 'vi') {
        if (curTitle !== this.lastAppliedDocTitle && curTitle !== this.origDocTitle) {
          this.origDocTitle = curTitle;
        }
        if (document.title !== this.origDocTitle) {
          document.title = this.origDocTitle;
        }
        this.lastAppliedDocTitle = document.title;
        return;
      }
      if (curTitle !== this.lastAppliedDocTitle) {
        this.origDocTitle = curTitle;
      }
      const nextTitle = this.translateText(this.origDocTitle, this.currentLang);
      if (document.title !== nextTitle) {
        document.title = nextTitle;
      }
      this.lastAppliedDocTitle = document.title;
    }

    translateSubtree(rootEl) {
      if (typeof document === 'undefined' || !rootEl) return;
      if (rootEl.nodeType === 3) {
        this.processTextNode(rootEl);
        return;
      }
      if (rootEl.nodeType !== 1) return;
      if (this.isExcludedAttrElement(rootEl)) return;

      if (
        rootEl.hasAttribute('placeholder') ||
        rootEl.hasAttribute('title') ||
        rootEl.hasAttribute('aria-label') ||
        rootEl.hasAttribute('data-noir-hover-title')
      ) {
        this.processElementAttributes(rootEl);
      }

      if (
        rootEl.hasAttribute('data-i18n-active-name') ||
        (rootEl.matches && rootEl.matches(this.excludedSelector))
      ) {
        return;
      }

      if (typeof document.createTreeWalker !== 'function') return;

      const SHOW_ELEMENT = typeof NodeFilter !== 'undefined' ? NodeFilter.SHOW_ELEMENT : 1;
      const SHOW_TEXT = typeof NodeFilter !== 'undefined' ? NodeFilter.SHOW_TEXT : 4;
      const FILTER_ACCEPT = typeof NodeFilter !== 'undefined' ? NodeFilter.FILTER_ACCEPT : 1;
      const FILTER_REJECT = typeof NodeFilter !== 'undefined' ? NodeFilter.FILTER_REJECT : 2;
      const FILTER_SKIP = typeof NodeFilter !== 'undefined' ? NodeFilter.FILTER_SKIP : 3;

      const deferredHiddenRoots = this._collectDeferredHidden ? [] : null;
      const self = this;
      const walker = document.createTreeWalker(rootEl, SHOW_ELEMENT | SHOW_TEXT, {
        acceptNode(node) {
          if (node.nodeType === 1) {
            const tag = node.tagName;
            if (
              tag === 'SCRIPT' ||
              tag === 'STYLE' ||
              tag === 'NOSCRIPT' ||
              tag === 'SVG' ||
              tag === 'TEMPLATE'
            ) {
              return FILTER_REJECT;
            }
            if (
              node.id === 'bi-i18n-floating-popover' ||
              node.id === 'mod28-live-mirror-scale-wrapper' ||
              node.hasAttribute('data-i18n-ignore') ||
              (node.classList && node.classList.contains('live-mini-ui-stage'))
            ) {
              return FILTER_REJECT;
            }
            if (
              deferredHiddenRoots &&
              node !== rootEl &&
              node.classList &&
              node.classList.contains('hidden') &&
              (tag === 'SECTION' || node.getAttribute('role') === 'dialog' || node.id?.startsWith('modal-'))
            ) {
              deferredHiddenRoots.push(node);
              return FILTER_REJECT;
            }
            if (
              node.hasAttribute('placeholder') ||
              node.hasAttribute('title') ||
              node.hasAttribute('aria-label') ||
              node.hasAttribute('data-noir-hover-title')
            ) {
              self.processElementAttributes(node);
            }
            if (
              tag === 'TEXTAREA' ||
              tag === 'CODE' ||
              tag === 'PRE' ||
              node.isContentEditable ||
              node.hasAttribute('data-i18n-active-name') ||
              (node.matches && node.matches(self.excludedSelector))
            ) {
              return FILTER_REJECT;
            }
            return FILTER_SKIP;
          }
          if (node.nodeType === 3) {
            if (!node.nodeValue || !node.nodeValue.trim()) {
              return FILTER_SKIP;
            }
            return FILTER_ACCEPT;
          }
          return FILTER_SKIP;
        },
      });

      let textNode = walker.nextNode();
      while (textNode) {
        this.processTextNode(textNode, true);
        textNode = walker.nextNode();
      }
      if (deferredHiddenRoots && deferredHiddenRoots.length > 0) {
        this._queueDeferredSubtrees(deferredHiddenRoots, this.currentLang);
      }
    }

    _queueDeferredSubtrees(nodes, expectedLang) {
      if (this._hiddenSweepTimer) {
        clearTimeout(this._hiddenSweepTimer);
        this._hiddenSweepTimer = null;
      }
      let idx = 0;
      const runNextChunk = () => {
        this._hiddenSweepTimer = null;
        if (this.currentLang !== expectedLang || idx >= nodes.length) return;
        const start = performance.now();
        while (idx < nodes.length && performance.now() - start < 14) {
          const el = nodes[idx++];
          if (el && el.isConnected) {
            try { this.translateSubtree(el); } catch (_e) {}
          }
        }
        if (idx < nodes.length) {
          this._hiddenSweepTimer = setTimeout(runNextChunk, 4);
        }
      };
      this._hiddenSweepTimer = setTimeout(runNextChunk, 4);
    }

    translateElement(rootEl) {
      if (typeof document === 'undefined' || !rootEl || this.currentLang === 'vi') {
        return false;
      }
      // v208: Nếu đang áp dịch đồng thời -> xếp vào hàng đợi `_pendingTranslateRoots` chạy nối tiếp, không bỏ rơi âm thầm!
      if (this.isApplying) {
        if (this._pendingTranslateRoots) this._pendingTranslateRoots.add(rootEl);
        return false;
      }
      this.isApplying = true;
      try {
        // v199: KHÔNG gọi syncDefaultInputValues() ở đây (chỉ gọi 1 lần trong refreshDom) để triệt tiêu lag 100%!
        this.translateSubtree(rootEl);
      } finally {
        this.isApplying = false;
      }
      if (this._pendingTranslateRoots && this._pendingTranslateRoots.size > 0) {
        const queued = Array.from(this._pendingTranslateRoots);
        this._pendingTranslateRoots.clear();
        for (let i = 0; i < queued.length; i += 1) {
          if (queued[i] && queued[i].isConnected) {
            this.translateElement(queued[i]);
          }
        }
      }
      return true;
    }

    syncTriggerLabels() {
      if (typeof document === 'undefined') return;
      const meta = this.getMeta(this.currentLang);
      document.querySelectorAll('[data-i18n-active-name]').forEach((el) => {
        const mode = el.getAttribute('data-i18n-active-name');
        el.textContent = mode === 'short' ? meta.shortLabel : meta.nativeName;
      });
      document.querySelectorAll('[data-i18n-trigger="true"]').forEach((btn) => {
        btn.setAttribute('data-i18n-current', meta.code);
      });
      document.documentElement.lang = meta.htmlLang || 'vi';
      document.documentElement.dataset.uiLang = meta.code;
      this.renderPopoverOptions();
    }

    refreshDom(rootEl = null) {
      if (typeof document === 'undefined' || this.isApplying) return;
      this.isApplying = true;
      try {
        const target = rootEl || document.body;
        if (this._hiddenSweepTimer) {
          clearTimeout(this._hiddenSweepTimer);
          this._hiddenSweepTimer = null;
        }
        this._collectDeferredHidden = target === document.body;
        if (target) this.translateSubtree(target);
        this.syncDefaultInputValues();
        this.syncDocumentTitle();
        this.syncTriggerLabels();
      } finally {
        this._collectDeferredHidden = false;
        this.isApplying = false;
      }
    }

    ensurePopoverMounted() {
      if (typeof document === 'undefined') return null;
      if (this.popoverEl && document.body.contains(this.popoverEl)) {
        return this.popoverEl;
      }
      const box = document.createElement('div');
      box.id = 'bi-i18n-floating-popover';
      box.setAttribute('data-i18n-ignore', 'true');
      box.setAttribute('role', 'listbox');
      box.setAttribute('aria-label', 'Language Selector');
      box.className = 'hidden fixed z-[155] w-[260px] max-w-[calc(100vw-16px)] max-h-[75vh] overflow-y-auto rounded-2xl border border-sky-500/45 bg-zinc-950/95 backdrop-blur-xl text-zinc-100 shadow-2xl shadow-black/70 p-2 space-y-1';
      document.body.appendChild(box);
      this.popoverEl = box;
      this.renderPopoverOptions();
      return box;
    }

    renderPopoverOptions() {
      if (!this.popoverEl) return;
      const langs = this.getSupportedLanguages();
      const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      const cfg = this.getLocaleConfig(this.currentLang);
      const headerHtml =
        '<div class="px-2.5 py-1.5 border-b border-zinc-800 flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-sky-300">' +
        '<span>' + esc(cfg.languageHeader || '🌐 Language') + '</span>' +
        '<span class="text-zinc-400 font-mono">6</span>' +
        '</div>';
      const itemsHtml = langs
        .map((m) => {
          const isActive = m.code === this.currentLang;
          const activeCls = isActive
            ? 'border-sky-400/75 bg-sky-500/20 text-white'
            : 'border-transparent hover:border-zinc-700 hover:bg-zinc-900/90 text-zinc-200';
          return (
            '<button type="button" data-i18n-select="' + esc(m.code) + '" role="option" aria-selected="' + (isActive ? 'true' : 'false') + '" ' +
            'class="w-full px-2.5 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition text-xs cursor-pointer ' + activeCls + '">' +
            '<span class="flex items-center gap-2 min-w-0">' +
            '<span class="text-base shrink-0" aria-hidden="true">' + esc(m.flag) + '</span>' +
            '<span class="font-bold truncate">' + esc(m.nativeName) + '</span>' +
            '</span>' +
            '<span class="text-[10px] font-monoCode px-1.5 py-0.5 rounded bg-zinc-800/90 text-sky-300 shrink-0">' +
            (isActive ? '✓ ' : '') + esc(m.shortLabel) +
            '</span>' +
            '</button>'
          );
        })
        .join('');
      const learnFooterHtml =
        '<div class="pt-1.5 mt-1 border-t border-zinc-800 space-y-1.5">' +
        '<button type="button" data-open-lang-learning="true" class="w-full px-2.5 py-2 rounded-xl border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 hover:text-white text-left transition cursor-pointer">' +
        '<div class="text-[11px] font-black leading-snug">🎓 Học ngoại ngữ qua trang web / Learn languages via this website / 通过本网站学外语 / 透過本網站學外語 / 웹사이트로 외국어 배우기 / このサイトで外国語を学ぶ</div>' +
        '</button>' +
        '<button type="button" data-open-smart-translator="true" data-at-id="i18n-open-smart-translator" class="w-full px-2.5 py-2 rounded-xl border border-sky-400/55 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 hover:text-white text-left transition cursor-pointer">' +
        '<div class="text-[11px] font-bold leading-snug">🌐 Dịch ngôn ngữ / Language Translator / 语言翻译 / 語言翻譯 / 언어 번역 / 言語翻訳</div>' +
        '</button>' +
        '</div>';
      this.popoverEl.innerHTML = headerHtml + itemsHtml + learnFooterHtml;
    }

    positionPopover(triggerEl) {
      if (!this.popoverEl || !triggerEl || typeof window === 'undefined') return;
      const rect = triggerEl.getBoundingClientRect();
      const vw = window.innerWidth || 360;
      const vh = window.innerHeight || 640;
      const popWidth = Math.min(260, vw - 16);
      this.popoverEl.style.width = `${popWidth}px`;
      let left = rect.right - popWidth;
      if (left < 8) left = Math.max(8, rect.left);
      if (left + popWidth > vw - 8) left = Math.max(8, vw - popWidth - 8);
      this.popoverEl.style.left = `${Math.round(left)}px`;

      const popRect = this.popoverEl.getBoundingClientRect();
      const estH = popRect.height || 270;
      let top = rect.bottom + 6;
      if (top + estH > vh - 10 && rect.top - estH - 6 >= 10) {
        top = rect.top - estH - 6;
      } else if (top + estH > vh - 10) {
        top = Math.max(8, vh - estH - 10);
      }
      this.popoverEl.style.top = `${Math.round(top)}px`;
    }

    openPopover(triggerEl) {
      const box = this.ensurePopoverMounted();
      if (!box) return;
      this.activeTriggerEl = triggerEl || null;
      this.renderPopoverOptions();
      box.classList.remove('hidden');
      this.positionPopover(triggerEl);
      document.querySelectorAll('[data-i18n-trigger="true"]').forEach((btn) => {
        btn.setAttribute('aria-expanded', btn === triggerEl ? 'true' : 'false');
      });
    }

    closePopover() {
      if (this.popoverEl) {
        this.popoverEl.classList.add('hidden');
      }
      document.querySelectorAll('[data-i18n-trigger="true"]').forEach((btn) => {
        btn.setAttribute('aria-expanded', 'false');
      });
      this.activeTriggerEl = null;
    }

    togglePopover(triggerEl) {
      const box = this.ensurePopoverMounted();
      if (!box) return;
      const isHidden = box.classList.contains('hidden');
      if (isHidden || this.activeTriggerEl !== triggerEl) {
        this.openPopover(triggerEl);
      } else {
        this.closePopover();
      }
    }

    scheduleClickTranslation(sourceTarget = null) {
      if (this.currentLang === 'vi' || typeof document === 'undefined') return;
      // v199: Chỉ chạy 1 nhịp gọn nhẹ sau 120ms trên các hộp thoại đang mở (thay vì quét 3 đợt rAF+220+480ms gây giật lag!)
      if (this._clickTranslateTimer) clearTimeout(this._clickTranslateTimer);
      this._clickTranslateTimer = setTimeout(() => {
        this._clickTranslateTimer = null;
        if (this.currentLang === 'vi' || this.isApplying) return;
        const roots = [];
        document.querySelectorAll('[role="dialog"]:not(.hidden), .fixed[id*="modal"]:not(.hidden)').forEach((modalEl) => {
          if (modalEl.id === 'bi-i18n-floating-popover') return;
          if (!roots.includes(modalEl)) roots.push(modalEl);
        });
        if (roots.length === 0 && sourceTarget && sourceTarget.nodeType === 1) {
          const localContainer = sourceTarget.closest('[role="dialog"], details');
          if (localContainer) roots.push(localContainer);
        }
        for (let i = 0; i < roots.length; i++) {
          this.translateElement(roots[i]);
        }
      }, 120);
    }

    setLanguage(code, options = {}) {
      const targetCode = code === 'vi' || this.getPack(code) ? code : 'vi';
      const prevCode = this.currentLang;
      this.currentLang = targetCode;
      if (options.persist !== false) {
        this.saveStoredLang(targetCode);
      }
      // v199: Chạy refreshDom() TRƯỚC rồi mới phát sự kiện i18n:changed, và chạy lại 1 nhịp gọn cho các modal vừa tự render lại!
      this.refreshDom(document.body);
      this.emitLanguageChanged(targetCode);
      if (prevCode !== targetCode && targetCode !== 'vi') {
        const openModals = document.querySelectorAll('[role="dialog"]:not(.hidden)');
        for (let i = 0; i < openModals.length; i++) {
          this.translateElement(openModals[i]);
        }
      }
      this.attachDomObserver();
      if (!options.keepPopoverOpen) {
        this.closePopover();
      }
      if (!options.silentToast && NS.uiUtils?.showToast) {
        const meta = this.getMeta(targetCode);
        NS.uiUtils.showToast(`${meta.flag} ${meta.nativeName}`, 'success', 1800);
      }
      return targetCode;
    }

    attachDomObserver() {
      // v199: Loại trừ ĐÚNG ID đồng hồ #mod42-header-live-clock & #mod42-header-clock-dock + debounce 90ms (0% lag mỗi giây!)
      if (typeof document === 'undefined' || !document.body || typeof MutationObserver === 'undefined') {
        this.observer = null;
        this.observerDisabled = true;
        return;
      }
      if (this.currentLang === 'vi') {
        if (this.observer) {
          try { this.observer.disconnect(); } catch (_eD) {}
          this.observer = null;
        }
        this.observerDisabled = true;
        return;
      }
      if (this.observer) {
        this.observerDisabled = false;
        return;
      }
      const skipMutSelector = '#textarea-chapter-content, #scratchpad-textarea, #tab4-story-bible-content, #header-live-clock, #mod42-header-live-clock, #mod42-header-clock-dock, #mod42-modal-hero-time, #tab5-pomo-time-display, #bi-i18n-floating-popover, .live-mini-ui-stage, #mod28-live-mirror-scale-wrapper, [data-autotester-ui="true"], [data-i18n-ignore="true"], canvas, svg';
      const pending = new Set();
      let flushTimer = null;
      const flush = () => {
        flushTimer = null;
        if (this.currentLang === 'vi' || this.isApplying || pending.size === 0) {
          pending.clear();
          return;
        }
        // v199: Gộp cây lồng nhau & bỏ qua nút đang ẩn (tránh quét lặp cùng 1 vùng DOM gây giật lag!)
        const rawRoots = Array.from(pending);
        pending.clear();
        const coalesced = [];
        for (let i = 0; i < rawRoots.length; i++) {
          const r = rawRoots[i];
          if (!r || !r.isConnected) continue;
          if (r.classList?.contains('hidden') || r.hidden || r.closest?.('.hidden, [hidden]')) continue;
          let coveredByAncestor = false;
          for (let j = 0; j < rawRoots.length; j++) {
            if (i !== j && rawRoots[j] && rawRoots[j].contains && rawRoots[j].contains(r)) {
              coveredByAncestor = true;
              break;
            }
          }
          if (!coveredByAncestor) coalesced.push(r);
        }
        const tStart = typeof performance !== 'undefined' ? performance.now() : 0;
        for (let i = 0; i < coalesced.length; i++) {
          try { this.translateElement(coalesced[i]); } catch (_eTr) {}
          if (tStart && performance.now() - tStart > 14 && i + 1 < coalesced.length) {
            for (let k = i + 1; k < coalesced.length; k++) pending.add(coalesced[k]);
            flushTimer = setTimeout(flush, 32);
            break;
          }
        }
      };

      this.observer = new MutationObserver((mutations) => {
        if (this.currentLang === 'vi' || this.isApplying) return;
        let queued = false;
        const translatableAttrSet = new Set(this.translatableAttrs || []);
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (m.type === 'childList') {
            for (let j = 0; j < m.addedNodes.length; j++) {
              const n = m.addedNodes[j];
              if (!n) continue;
              // v208 FIX GAP #1: Xử lý cả Text Node (`nodeType === 3`) do `el.textContent = ...` / `el.innerText = ...` tạo ra!
              if (n.nodeType === 3) {
                const parentEl = m.target && m.target.nodeType === 1 ? m.target : n.parentElement;
                if (!parentEl || parentEl.classList?.contains('hidden') || parentEl.hidden) continue;
                const pTag = parentEl.tagName;
                if (pTag === 'SCRIPT' || pTag === 'STYLE' || pTag === 'TEXTAREA' || pTag === 'CODE' || pTag === 'PRE') continue;
                if (parentEl.matches?.(skipMutSelector) || parentEl.closest?.(skipMutSelector)) continue;
                pending.add(parentEl);
                queued = true;
                continue;
              }
              if (n.nodeType !== 1) continue;
              const tag = n.tagName;
              if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'SVG' || tag === 'PATH' || tag === 'CANVAS') continue;
              if (n.classList?.contains('hidden') || n.hidden) continue;
              if (n.matches?.(skipMutSelector) || n.closest?.(skipMutSelector)) continue;
              pending.add(n);
              queued = true;
            }
          } else if (m.type === 'characterData') {
            const parentEl = m.target?.parentElement;
            if (!parentEl || parentEl.nodeType !== 1) continue;
            const pTag = parentEl.tagName;
            if (pTag === 'SCRIPT' || pTag === 'STYLE' || pTag === 'TEXTAREA' || pTag === 'CODE' || pTag === 'PRE') continue;
            if (parentEl.classList?.contains('hidden') || parentEl.hidden) continue;
            if (parentEl.matches?.(skipMutSelector) || parentEl.closest?.(skipMutSelector)) continue;
            pending.add(parentEl);
            queued = true;
          } else if (m.type === 'attributes') {
            const t = m.target;
            if (!t || t.nodeType !== 1) continue;
            if (t.matches?.(skipMutSelector) || t.closest?.(skipMutSelector)) continue;
            // v208 FIX GAP #2 & #3: Dịch mọi thuộc tính dịch được (placeholder/title/aria-label/label) VÀ mọi panel/tab/popup khi bỏ ẩn!
            const attrName = m.attributeName || '';
            const isAttrChange = translatableAttrSet.has(attrName);
            const isReveal =
              (attrName === 'class' || attrName === 'hidden' || attrName === 'style') &&
              !t.classList.contains('hidden') &&
              !t.hidden &&
              t.style?.display !== 'none';
            if (isAttrChange || isReveal) {
              pending.add(t);
              queued = true;
            }
          }
        }
        if (queued && !flushTimer) {
          flushTimer = setTimeout(flush, 90);
        }
      });
      this.observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['class', 'hidden', 'style', 'placeholder', 'title', 'aria-label', 'label', 'alt'],
      });
      this.observerDisabled = false;
    }

    bindGlobalEvents() {
      if (typeof document === 'undefined' || document.body?.dataset?.noirI18nBound) return;
      if (document.body) document.body.dataset.noirI18nBound = '1';

      document.addEventListener('click', (ev) => {
        const selectBtn = ev.target?.closest?.('[data-i18n-select]');
        if (selectBtn) {
          ev.preventDefault();
          ev.stopPropagation();
          const chosen = selectBtn.getAttribute('data-i18n-select') || 'vi';
          this.setLanguage(chosen);
          return;
        }
        const triggerBtn = ev.target?.closest?.('[data-i18n-trigger="true"]');
        if (triggerBtn) {
          ev.preventDefault();
          ev.stopPropagation();
          this.togglePopover(triggerBtn);
          return;
        }
        if (this.popoverEl && !this.popoverEl.classList.contains('hidden')) {
          if (!this.popoverEl.contains(ev.target)) {
            this.closePopover();
          }
        }
        if (this.currentLang !== 'vi') {
          const t = ev.target;
          const isEditor =
            t &&
            (t.tagName === 'TEXTAREA' ||
              t.isContentEditable ||
              t.closest?.('#textarea-chapter-content, #scratchpad-textarea, #tab4-story-bible-content'));
          if (!isEditor) {
            this.scheduleClickTranslation(t);
          }
        }
      });

      document.addEventListener('change', (ev) => {
        if (this.currentLang === 'vi') return;
        const t = ev.target;
        if (t && (t.tagName === 'SELECT' || t.type === 'checkbox' || t.type === 'radio')) {
          this.scheduleClickTranslation(t);
        }
      });

      document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && this.popoverEl && !this.popoverEl.classList.contains('hidden')) {
          this.closePopover();
        }
      });

      globalScope.addEventListener('resize', () => {
        if (this.popoverEl && !this.popoverEl.classList.contains('hidden') && this.activeTriggerEl) {
          this.positionPopover(this.activeTriggerEl);
        }
      });
    }

    inspectStatus() {
      return {
        currentLang: this.currentLang,
        supported: this.getSupportedLanguages().map((m) => m.code),
        loadedPacksCount: this.packOrder.filter((c) => Boolean(this.getPack(c))).length,
        initialized: this.initialized,
        observerDisabled: this.observerDisabled,
      };
    }

    emitLanguageChanged(code = this.currentLang) {
      const payload = { lang: code, meta: this.getMeta(code), locale: this.getLocaleConfig(code) };
      if (NS.bus && typeof NS.bus.emit === 'function') {
        NS.bus.emit('i18n:changed', payload);
      }
      if (NS.eventBus && NS.eventBus !== NS.bus && typeof NS.eventBus.emit === 'function') {
        NS.eventBus.emit('i18n:changed', payload);
      }
      if (typeof globalScope.dispatchEvent === 'function' && typeof globalScope.CustomEvent === 'function') {
        try {
          globalScope.dispatchEvent(new globalScope.CustomEvent('noir:i18n:changed', { detail: payload }));
        } catch (_evErr) {}
      }
    }

    init() {
      if (typeof document === 'undefined') return this.inspectStatus();
      const firstInit = !this.initialized;
      if (!this.initialized) {
        this.initialized = true;
        this.origDocTitle = document.title || '';
        this.lastAppliedDocTitle = this.origDocTitle;
        this.currentLang = this.readStoredLang();
        this.ensurePopoverMounted();
        this.bindGlobalEvents();
      }
      if (this.currentLang !== 'vi') {
        this.emitLanguageChanged(this.currentLang);
        this.refreshDom(document.body);
        this.attachDomObserver();
        if (firstInit) {
          setTimeout(() => {
            if (this.currentLang !== 'vi' && document.body) {
              this.refreshDom(document.body);
            }
          }, 180);
        }
      } else {
        this.syncDocumentTitle();
        this.syncTriggerLabels();
      }
      return this.inspectStatus();
    }
  }

  const backupCadenceMonitor = new SessionBackupCadenceMonitor(30);
  const watchdogAndShortcuts = new ModuleWatchdogAndShortcutAuditor();
  const i18nController = new NoirMultiLanguageController();

  const workflowVerifier = new EndToEndWorkflowReadinessVerifier();
  const offlineAssetInspector = new OfflineReadinessAndAssetInspector();

  const masterBootloader = new MasterStudioBootloader();
  masterBootloader.workflowVerifier = workflowVerifier;
  masterBootloader.offlineAssetInspector = offlineAssetInspector;
  masterBootloader.watchdogAndShortcuts = watchdogAndShortcuts;
  masterBootloader.backupCadenceMonitor = backupCadenceMonitor;

  masterBootloader.verifyEndToEndWorkflows = () =>
    workflowVerifier.verifyAllCriticalWorkflows();

  masterBootloader.generateHumanReadableStatusSummary = () =>
    offlineAssetInspector.formatHumanReadableBootReport(masterBootloader);

  masterBootloader.inspectOfflineAssets = () =>
    offlineAssetInspector.inspectOfflineAssets();

  masterBootloader.inspectKeyboardShortcutMap = () =>
    watchdogAndShortcuts.getShortcutAllocationTable();

  masterBootloader.detectSlowBootPhases = (thresholdMs = 350) =>
    watchdogAndShortcuts.detectSlowBootPhases(
      masterBootloader.telemetryLedger.getSummaryReport(),
      thresholdMs
    );

  masterBootloader.exportDiagnosticBundleHtml = () =>
    watchdogAndShortcuts.buildPortableDiagnosticHtmlCard(masterBootloader);

  NS.THIRTY_MODULES_CONTRACT = THIRTY_MODULES_CONTRACT_REGISTRY;
  NS.CRITICAL_DOM_INVENTORY_IDS = CRITICAL_DOM_INVENTORY_IDS;
  NS.CrossModuleActionBridgeBinder = CrossModuleActionBridgeBinder;
  NS.SystemIntegrityAuditorEngine = SystemIntegrityAuditorEngine;
  NS.PhasedDependencyOrchestrator = PhasedDependencyOrchestrator;
  NS.CrossModuleContractVerifier = CrossModuleContractVerifier;
  NS.OverhaulRegressionGuardSuite = OverhaulRegressionGuardSuite;
  NS.EndToEndWorkflowReadinessVerifier = EndToEndWorkflowReadinessVerifier;
  NS.OfflineReadinessAndAssetInspector = OfflineReadinessAndAssetInspector;
  NS.ModuleWatchdogAndShortcutAuditor = ModuleWatchdogAndShortcutAuditor;
  NS.NoirMultiLanguageController = NoirMultiLanguageController;
  NS.i18n = i18nController;
  if (typeof globalThis !== 'undefined') globalThis.NoirNovel = globalThis.NoirStudio = NS;
  if (typeof window !== 'undefined') window.NoirNovel = window.NoirStudio = NS;
  NS.MasterStudioBootloader = MasterStudioBootloader;
  NS.EntryConnectionGateController = EntryConnectionGateController;
  NS.connectionGate = masterBootloader.connectionGate;
  NS.bootloader = masterBootloader;
  NS.runIntegrityAudit = () => masterBootloader.runIntegrityAudit();

  if (typeof NS.registerModule === 'function') {
    NS.registerModule('mod30', masterBootloader);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        masterBootloader.boot();
      });
    } else {
      masterBootloader.boot();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
