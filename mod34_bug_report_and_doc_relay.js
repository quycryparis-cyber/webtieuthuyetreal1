/**
 * ============================================================================
 * MODULE 34: HỆ THỐNG BÁO LỖI NGƯỜI DÙNG & KÊNH CHUYỂN TIẾP BÁO CÁO AN TOÀN
 *             (mod34_bug_report_and_doc_relay.js)
 * ============================================================================
 * Nhiệm vụ cốt lõi:
 *   1. Cung cấp giao diện Báo Lỗi (Report Bug) gọn đẹp, dễ dùng ngay tại Tab 6:
 *      - Vị trí gặp lỗi (Ở đâu?)
 *      - Nội dung sự cố (Gặp lỗi gì?)
 *      - Biểu hiện trực quan (Nó trông như thế nào?)
 *      - Tùy chọn đính kèm thông số kỹ thuật an toàn (màn hình, tab, phiên bản).
 *   2. Lọc sạch dữ liệu nhạy cảm (PiiAndSecretScrubber) để KHÔNG BAO GIỜ rò rỉ
 *      Gemini API Key (AIzaSy..., AQ....), thư mục cá nhân hay nội dung tiểu thuyết.
 *   3. Gửi báo cáo thông qua kênh chuyển tiếp an toàn hướng về tài liệu tiếp nhận
 *      nội bộ của tác giả — TUYỆT ĐỐI KHÔNG để lộ đường dẫn hay ID Google Doc
 *      lên giao diện cho người dùng thông thường.
 *   4. Lưu biên nhận lịch sử báo lỗi cục bộ (IndexedDB + localStorage), hiển thị
 *      lời cảm ơn chân thành và trạng thái gửi trung thực kèm nút gửi Gmail dự phòng.
 *
 * Kiến trúc thuần khiết: Đăng ký qua `window.NoirStudio.registerModule('mod34', ...)`.
 * ============================================================================
 */
(function initModule34BugReportAndDocRelay(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const MOD34_CONSTANTS = Object.freeze({
    MODULE_KEY: 'mod34',
    VERSION: '38.5.0',
    AUTHOR_CONTACT_EMAIL: 'quycryparis@gmail.com',
    RELAY_STORAGE_KEY: 'noir_mod34_relay_endpoint_url',
    OUTBOX_STORAGE_KEY: 'noir_mod34_bug_reports_outbox_v1',
    DRAFT_STORAGE_KEY: 'noir_mod34_bug_report_draft_v1',
    UI_PREFS_STORAGE_KEY: 'noir_mod34_ui_prefs_v1',
    IDB_STORE_KEY: 'mod34_bug_report_outbox_store',
    // Mã đích tiếp nhận được mã hóa Base64 nội bộ, KHÔNG BAO GIỜ hiển thị ra giao diện DOM
    TARGET_RECEIVER_TOKEN_B64:
      'MXBwUU5FTVhDcVNhaWJrd0UtUjRZN19wc0Q0NUtNVU1iYTZ4U2ctbVNQSGtfcmVsYXk=',
    MAX_OUTBOX_ITEMS: 80,
    MAX_FIELD_CHARS: 2400,
    MIN_DESC_CHARS: 8,
    REQUEST_TIMEOUT_MS: 9500,
    RATE_LIMIT_WINDOW_MS: 20000,
    SUBMIT_COOLDOWN_MS: 8000,
    // ID Google Sheet "REPORT BUG VÀ THÔNG BÁO" chứa tab Thong_Bao:
    DEFAULT_SPREADSHEET_ID: '1fguHshTs33nOhw2nPUmm0V6lUnrY-AYDUTuSD01iNMM',
    // URL Web App Google Apps Script (/exec) nhúng cứng cho Google Sheets 2 cột (Thời gian | Nội dung Bug):
    DEFAULT_APPS_SCRIPT_WEBAPP_URL:
      'https://script.google.com/macros/s/AKfycbyYN2nAGIiCHRFmF8O1Ue8Sq3xvRb-ohdyuz6FzG-NYA75w5e4VmrsXLN849mNuCTLh2w/exec'
  });

  const BUG_LOCATION_CATALOG = Object.freeze([
    {
      id: 'GATE_CONNECTION',
      label: '🔐 Cổng Kết Nối Đầu Vào (API Key / Chọn Thư Mục)',
      shortTag: 'Cổng Kết Nối',
      defaultSeverity: 'HIGH',
      suggestedChecks: [
        'Kiểm tra trạng thái xác thực Flash-Lite',
        'Kiểm tra quyền ghi thư mục ổ cứng',
        'Kiểm tra ghi nhớ cookie / IndexedDB'
      ]
    },
    {
      id: 'TAB_1_EDITOR',
      label: '✍️ Tab 1: Bàn Viết Truyện & Duyệt Màu AI',
      shortTag: 'Tab 1 - Bàn Viết',
      defaultSeverity: 'HIGH',
      suggestedChecks: [
        'Kiểm tra nhập liệu, Backspace, Undo/Redo',
        'Kiểm tra tự lưu 3 tầng không tải lại trang',
        'Kiểm tra thanh duyệt màu đề xuất AI'
      ]
    },
    {
      id: 'TAB_2_CHAPTERS',
      label: '📂 Tab 2: Cây Chương, Bộ Lọc & File Nguồn',
      shortTag: 'Tab 2 - Cây Chương',
      defaultSeverity: 'MEDIUM',
      suggestedChecks: [
        'Kiểm tra lọc Tất cả / Nháp / Đã duyệt',
        'Kiểm tra thanh tiêu đề trên màn hình chia đôi',
        'Kiểm tra nạp DOCX / PDF / TXT'
      ]
    },
    {
      id: 'TAB_3_AI_CENTER',
      label: '🤖 Tab 3: Trợ Lý AI, 5 Chế Độ & Biểu Đồ',
      shortTag: 'Tab 3 - AI 5 Chế Độ',
      defaultSeverity: 'HIGH',
      suggestedChecks: [
        'Kiểm tra tổng hợp Prompt Bước 1 & 2',
        'Kiểm tra chuyển đổi Chế độ 1 -> Chế độ 5',
        'Kiểm tra lọc ký hiệu Markdown thừa đầu ra AI'
      ]
    },
    {
      id: 'TAB_4_BIBLE',
      label: '🏛️ Tab 4: Story Bible, Nhân Vật & Ma Trận Ai Biết Gì',
      shortTag: 'Tab 4 - Story Bible',
      defaultSeverity: 'MEDIUM',
      suggestedChecks: [
        'Kiểm tra tự cập nhật Story Bible khi duyệt chương',
        'Kiểm tra hồ sơ nhân vật đa chiều & phục bút',
        'Kiểm tra đồng bộ NotebookLM'
      ]
    },
    {
      id: 'TAB_5_AMBIENCE',
      label: '🎧 Tab 5: Nhạc MP3, Pomodoro, Chữ & Hình Nền',
      shortTag: 'Tab 5 - Không Gian',
      defaultSeverity: 'LOW',
      suggestedChecks: [
        'Kiểm tra màu nền/chữ danh sách chọn (Dropdown)',
        'Kiểm tra trình phát nhạc A-B & ASMR',
        'Kiểm tra sân khấu hình nền 60FPS & tranh tự sinh'
      ]
    },
    {
      id: 'TAB_6_SYSTEM',
      label: '⚙️ Tab 6: Kho Phiên Bản, Xuất Sách & Hệ Thống',
      shortTag: 'Tab 6 - Hệ Thống',
      defaultSeverity: 'MEDIUM',
      suggestedChecks: [
        'Kiểm tra khôi phục mốc phiên bản Time-Machine',
        'Kiểm tra xuất sách PDF / DOCX / EPUB',
        'Kiểm tra đồng bộ trạng thái API Key & Thư mục'
      ]
    },
    {
      id: 'CHATBOT_MASCOT',
      label: '🎱 Trợ Lý Viên Bi Số 8 (Chatbot & Phím Tắt Nổi)',
      shortTag: 'Chatbot Viên Bi Số 8',
      defaultSeverity: 'MEDIUM',
      suggestedChecks: [
        'Kiểm tra phân tách Chế độ 1 Hỗ trợ Web và Chế độ 2 Tán gẫu',
        'Kiểm tra phản hồi văn bản sạch không ký hiệu AI',
        'Kiểm tra kéo thả thanh nổi Pomodoro / Nhạc'
      ]
    },
    {
      id: 'MOBILE_LAYOUT',
      label: '📱 Giao Diện Điện Thoại / Máy Tính Bảng (Responsive)',
      shortTag: 'Mobile / Tablet',
      defaultSeverity: 'MEDIUM',
      suggestedChecks: [
        'Kiểm tra thanh điều hướng đáy 6 Tab',
        'Kiểm tra nút bị che khuất hoặc tràn viền ngang',
        'Kiểm tra bàn phím ảo trên màn hình nhỏ'
      ]
    },
    {
      id: 'OTHER_AREA',
      label: '🧩 Khu Vực Khác / Vấn Đề Chung Toàn Trang',
      shortTag: 'Khác / Toàn Trang',
      defaultSeverity: 'MEDIUM',
      suggestedChecks: [
        'Mô tả thao tác trước khi xảy ra sự cố',
        'Kiểm tra tình trạng mạng hoặc trình duyệt'
      ]
    }
  ]);

  const SEVERITY_PROFILES = Object.freeze({
    CRITICAL: {
      code: 'CRITICAL',
      label: 'Khẩn cấp (Mất dữ liệu / Tự tải lại trang / Treo màn hình)',
      badgeClass: 'bg-rose-500/20 border-rose-500/50 text-rose-300',
      weight: 4
    },
    HIGH: {
      code: 'HIGH',
      label: 'Cao (Tính năng chính không chạy đúng)',
      badgeClass: 'bg-amber-500/20 border-amber-500/50 text-amber-300',
      weight: 3
    },
    MEDIUM: {
      code: 'MEDIUM',
      label: 'Trung bình (Hiển thị lệch / Khó thao tác)',
      badgeClass: 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300',
      weight: 2
    },
    LOW: {
      code: 'LOW',
      label: 'Nhẹ / Góp ý cải thiện giao diện',
      badgeClass: 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300',
      weight: 1
    }
  });

  const APPEARANCE_PRESET_TAGS = Object.freeze([
    { id: 'overlap_text', label: 'Chữ bị đè hoặc cắt xén' },
    { id: 'wrong_contrast', label: 'Nền chữ khó nhìn / mờ' },
    { id: 'button_no_action', label: 'Bấm nút không phản hồi' },
    { id: 'page_reload', label: 'Trang tự tải lại bất ngờ' },
    { id: 'filter_wrong', label: 'Lọc / tìm kiếm sai kết quả' },
    { id: 'ai_format_issue', label: 'Đầu ra AI còn ký tự lạ / sai chế độ' },
    { id: 'layout_overflow', label: 'Khung bị tràn lề trên màn hình' },
    { id: 'slow_freeze', label: 'Chạy chậm hoặc đơ khung' }
  ]);

  // ==========================================================================
  // LỚP 1: TIỆN ÍCH AN TOÀN NỘI BỘ & MÃ HÓA CHỐNG RÒ RỈ THÔNG TIN NHẠY CẢM
  // ==========================================================================
  class BugReportSecurityHelper {
    decodeReceiverToken() {
      try {
        if (typeof atob === 'function') {
          const decoded = atob(MOD34_CONSTANTS.TARGET_RECEIVER_TOKEN_B64);
          return decoded.replace(/_relay$/, '');
        }
      } catch (_) {}
      return 'configured_private_doc_channel';
    }

    buildSafeDocTargetFingerprint() {
      const token = this.decodeReceiverToken();
      let hash = 2166136261;
      for (let i = 0; i < token.length; i += 1) {
        hash ^= token.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
      }
      const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
      return `DOC_RELAY_${hex}`;
    }

    escapeHtmlSafe(text) {
      if (NS.uiUtils && typeof NS.uiUtils.escapeHtml === 'function') {
        return NS.uiUtils.escapeHtml(text);
      }
      return String(text ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    formatTimestampVN(ts) {
      if (NS.i18n && typeof NS.i18n.formatDateTime === 'function') {
        return NS.i18n.formatDateTime(ts);
      }
      if (NS.uiUtils && typeof NS.uiUtils.formatTimestampVN === 'function') {
        return NS.uiUtils.formatTimestampVN(ts);
      }
      try {
        return new Date(ts || Date.now()).toLocaleString('vi-VN');
      } catch (_) {
        return String(ts || '');
      }
    }

    computeFnv1aFingerprint(input) {
      const str = String(input || '').trim().toLowerCase();
      let hash = 2166136261;
      for (let i = 0; i < str.length; i += 1) {
        hash ^= str.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
      }
      return (hash >>> 0).toString(16).padStart(8, '0');
    }
  }

  // ==========================================================================
  // LỚP 2: BỘ LỌC BÍ MẬT & DỮ LIỆU RIÊNG TƯ (PiiAndSecretScrubber)
  // ==========================================================================
  class BugReportSecretScrubber {
    constructor() {
      this.patterns = [
        {
          name: 'GEMINI_AIZA_KEY',
          regex: /AIzaSy[0-9A-Za-z\-_]{18,60}/g,
          replacement: '[ĐÃ_ẨN_API_KEY]'
        },
        {
          name: 'GEMINI_AQ_TOKEN',
          regex: /\bAQ\.[0-9A-Za-z\-_.]{16,120}\b/g,
          replacement: '[ĐÃ_ẨN_AQ_KEY]'
        },
        {
          name: 'BEARER_HEADER',
          regex: /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
          replacement: 'Bearer [ĐÃ_ẨN_TOKEN]'
        },
        {
          name: 'OAUTH_ACCESS_TOKEN',
          regex: /ya29\.[0-9A-Za-z\-_]{20,250}/g,
          replacement: '[ĐÃ_ẨN_OAUTH_TOKEN]'
        },
        {
          name: 'WINDOWS_USER_PATH',
          regex: /[A-Za-z]:\\Users\\[^\\\s]+/g,
          replacement: '[THƯ_MỤC_NGƯỜI_DÙNG]'
        }
      ];
    }

    scrubText(rawText) {
      let clean = String(rawText ?? '');
      if (!clean) {
        return { text: '', redactedCount: 0, redactedTypes: [] };
      }

      let redactedCount = 0;
      const redactedTypes = [];

      for (const rule of this.patterns) {
        const matches = clean.match(rule.regex);
        if (matches && matches.length > 0) {
          redactedCount += matches.length;
          if (!redactedTypes.includes(rule.name)) {
            redactedTypes.push(rule.name);
          }
          clean = clean.replace(rule.regex, rule.replacement);
        }
      }

      return {
        text: clean.trim(),
        redactedCount,
        redactedTypes
      };
    }

    scrubReportPayload(payload) {
      const locRes = this.scrubText(payload.customWhere || payload.whereLabel || '');
      const whatRes = this.scrubText(payload.bugWhat || '');
      const lookRes = this.scrubText(payload.bugVisual || '');
      const stepsRes = this.scrubText(payload.reproSteps || '');

      const totalRedacted =
        locRes.redactedCount +
        whatRes.redactedCount +
        lookRes.redactedCount +
        stepsRes.redactedCount;

      return {
        sanitized: {
          ...payload,
          whereLabel: locRes.text || payload.whereLabel || '',
          customWhere: locRes.text,
          bugWhat: whatRes.text,
          bugVisual: lookRes.text,
          reproSteps: stepsRes.text
        },
        securityNotice: {
          redactedCount: totalRedacted,
          hadSecretsRedacted: totalRedacted > 0,
          redactedTypes: Array.from(
            new Set([
              ...locRes.redactedTypes,
              ...whatRes.redactedTypes,
              ...lookRes.redactedTypes,
              ...stepsRes.redactedTypes
            ])
          )
        }
      };
    }
  }

  // ==========================================================================
  // LỚP 3: THU THẬP NGỮ CẢNH KỸ THUẬT AN TOÀN (RuntimeDiagnosticCollector)
  // ==========================================================================
  class RuntimeDiagnosticCollector {
    collectSafeDiagnostics(includeSystemMeta = true) {
      if (!includeSystemMeta || typeof window === 'undefined') {
        return {
          included: false,
          note: 'Người dùng chọn không đính kèm thông số thiết bị.'
        };
      }

      const activeScreen =
        document.body?.getAttribute('data-s14-screen') || 'UNKNOWN_SCREEN';
      const themeMode = document.documentElement?.classList?.contains('dark')
        ? 'DARK'
        : 'LIGHT';
      const viewportWidth = window.innerWidth || 0;
      const viewportHeight = window.innerHeight || 0;
      const dpr = Number(window.devicePixelRatio || 1);
      const selectedModelId = NS.geminiRouter?.selectedModelId || 'unknown';
      const thinkingLevel =
        typeof NS.geminiRouter?.getThinkingLevel === 'function'
          ? NS.geminiRouter.getThinkingLevel()
          : 'MEDIUM';
      const activeMode =
        document.getElementById('select-ai-execution-mode')?.value || 'MODE_1_DRAFT';
      const loadedModulesCount = NS.registry ? Object.keys(NS.registry).length : 0;
      const shieldState = window.__NOIR_ZERO_RELOAD_SHIELD__ || null;
      const isOnline =
        typeof navigator !== 'undefined' ? Boolean(navigator.onLine) : true;
      const protocol = window.location?.protocol || 'unknown';

      const browserSummary = this.extractSafeBrowserLabel(
        typeof navigator !== 'undefined' ? navigator.userAgent : ''
      );

      return {
        included: true,
        appVersion: MOD34_CONSTANTS.VERSION,
        capturedAtIso: new Date().toISOString(),
        activeScreen,
        activeAiMode: activeMode,
        selectedModelId,
        thinkingLevel,
        themeMode,
        viewport: `${viewportWidth}x${viewportHeight}@${dpr.toFixed(2)}x`,
        deviceFormFactor:
          viewportWidth < 640
            ? 'MOBILE'
            : viewportWidth < 1024
            ? 'TABLET'
            : 'DESKTOP',
        loadedModulesCount,
        blockedReloadsCount: shieldState ? Number(shieldState.blockedReloadFrames || 0) : 0,
        isOnline,
        protocol,
        browserSummary
      };
    }

    extractSafeBrowserLabel(ua) {
      const raw = String(ua || '');
      if (!raw) return 'Trình duyệt chưa rõ';
      if (raw.includes('Edg/')) {
        const m = raw.match(/Edg\/(\d+)/);
        return `Microsoft Edge ${m ? `v${m[1]}` : ''}`.trim();
      }
      if (raw.includes('Chrome/')) {
        const m = raw.match(/Chrome\/(\d+)/);
        return `Google Chrome / Chromium ${m ? `v${m[1]}` : ''}`.trim();
      }
      if (raw.includes('Firefox/')) {
        const m = raw.match(/Firefox\/(\d+)/);
        return `Mozilla Firefox ${m ? `v${m[1]}` : ''}`.trim();
      }
      if (raw.includes('Safari/') && !raw.includes('Chrome/')) {
        return 'Apple Safari';
      }
      return 'Trình duyệt chuẩn Web';
    }
  }

  // ==========================================================================
  // LỚP 4: KIỂM ĐỊNH ĐẦU VÀO & PHÂN LOẠI MỨC ĐỘ LỖI (BugReportValidator)
  // ==========================================================================
  class BugReportValidatorAndClassifier {
    constructor(secHelper) {
      this.secHelper = secHelper;
    }

    getLocationEntry(locationId) {
      return (
        BUG_LOCATION_CATALOG.find((item) => item.id === locationId) ||
        BUG_LOCATION_CATALOG[BUG_LOCATION_CATALOG.length - 1]
      );
    }

    inferSeverityCode(locationId, bugWhat, bugVisual, selectedTags = []) {
      const combined = `${bugWhat || ''} ${bugVisual || ''} ${(selectedTags || []).join(' ')}`.toLowerCase();
      if (
        selectedTags.includes('page_reload') ||
        /reload|tải lại trang|mất hết|văng ra cổng|đơ hoàn toàn|crash|trắng trang/.test(combined)
      ) {
        return 'CRITICAL';
      }
      if (
        /không bấm được|không chạy|lỗi api|lỗi verify|không lưu|không lọc|sai dữ liệu|mất chữ/.test(
          combined
        )
      ) {
        return 'HIGH';
      }
      const entry = this.getLocationEntry(locationId);
      return entry.defaultSeverity || 'MEDIUM';
    }

    validateFormInput(rawForm) {
      const errors = [];
      const warnings = [];

      const locationId = String(rawForm.locationId || '').trim() || 'OTHER_AREA';
      const locationEntry = this.getLocationEntry(locationId);
      const customWhere = String(rawForm.customWhere || '')
        .trim()
        .slice(0, 280);
      const bugWhat = String(rawForm.bugWhat || '')
        .trim()
        .slice(0, MOD34_CONSTANTS.MAX_FIELD_CHARS);
      const bugVisual = String(rawForm.bugVisual || '')
        .trim()
        .slice(0, MOD34_CONSTANTS.MAX_FIELD_CHARS);
      const reproSteps = String(rawForm.reproSteps || '')
        .trim()
        .slice(0, MOD34_CONSTANTS.MAX_FIELD_CHARS);
      const tags = Array.isArray(rawForm.selectedTags) ? rawForm.selectedTags.slice(0, 8) : [];

      if (bugWhat.length < MOD34_CONSTANTS.MIN_DESC_CHARS) {
        errors.push({
          field: 'bugWhat',
          message: `Bạn vui lòng mô tả rõ hơn lỗi gặp phải (ít nhất ${MOD34_CONSTANTS.MIN_DESC_CHARS} ký tự) để tác giả tái hiện và sửa chính xác nhé.`
        });
      }

      if (bugVisual.length < 4 && tags.length === 0) {
        warnings.push({
          field: 'bugVisual',
          message:
            'Gợi ý: Mô tả thêm "Nó trông như thế nào?" hoặc chọn thẻ biểu hiện sẽ giúp khoanh vùng lỗi giao diện nhanh hơn gấp đôi.'
        });
      }

      if (locationId === 'OTHER_AREA' && !customWhere) {
        warnings.push({
          field: 'customWhere',
          message: 'Bạn có thể ghi rõ vị trí trang/nút bấm cụ thể nếu chọn "Khu vực khác".'
        });
      }

      const inferredSeverity = this.inferSeverityCode(
        locationId,
        bugWhat,
        bugVisual,
        tags
      );

      const whereLabel = customWhere
        ? `${locationEntry.shortTag} — ${customWhere}`
        : locationEntry.label;

      const fingerprint = this.secHelper.computeFnv1aFingerprint(
        `${locationId}|${bugWhat.slice(0, 120)}|${bugVisual.slice(0, 80)}`
      );

      return {
        valid: errors.length === 0,
        errors,
        warnings,
        normalized: {
          locationId,
          whereLabel,
          customWhere,
          bugWhat,
          bugVisual,
          reproSteps,
          selectedTags: tags,
          severityCode: inferredSeverity,
          fingerprint
        }
      };
    }
  }

  // ==========================================================================
  // LỚP 5: KHO BIÊN NHẬN & HÀNG ĐỢI BÁO LỖI CỤC BỘ (BugReportOutboxVault)
  // ==========================================================================
  class BugReportOutboxVault {
    constructor() {
      this.records = [];
      this.lastSubmitAt = 0;
    }

    loadFromLocalStorage() {
      try {
        const raw = localStorage.getItem(MOD34_CONSTANTS.OUTBOX_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            this.records = parsed.slice(0, MOD34_CONSTANTS.MAX_OUTBOX_ITEMS);
          }
        }
      } catch (_) {
        this.records = [];
      }
      return this.records;
    }

    async loadAll() {
      this.loadFromLocalStorage();
      try {
        if (NS.idb && typeof NS.idb.getMeta === 'function') {
          const fromIdb = await NS.idb.getMeta(MOD34_CONSTANTS.IDB_STORE_KEY);
          if (Array.isArray(fromIdb) && fromIdb.length > this.records.length) {
            this.records = fromIdb.slice(0, MOD34_CONSTANTS.MAX_OUTBOX_ITEMS);
            this.persistSync();
          }
        }
      } catch (_) {}
      return this.records;
    }

    persistSync() {
      try {
        localStorage.setItem(
          MOD34_CONSTANTS.OUTBOX_STORAGE_KEY,
          JSON.stringify(this.records.slice(0, MOD34_CONSTANTS.MAX_OUTBOX_ITEMS))
        );
      } catch (_) {}
    }

    async persistAsync() {
      this.persistSync();
      try {
        if (NS.idb && typeof NS.idb.setMeta === 'function') {
          await NS.idb.setMeta(
            MOD34_CONSTANTS.IDB_STORE_KEY,
            this.records.slice(0, MOD34_CONSTANTS.MAX_OUTBOX_ITEMS)
          );
        }
      } catch (_) {}
    }

    checkDuplicateOrRateLimit(fingerprint) {
      const now = Date.now();
      if (this.lastSubmitAt && now - this.lastSubmitAt < 4000) {
        return {
          blocked: true,
          reason: 'RATE_LIMIT',
          message: 'Bạn vừa mới bấm gửi xong — hệ thống đang xử lý, vui lòng chờ vài giây nhé.'
        };
      }
      const recentDuplicate = this.records.find(
        (r) =>
          r.fingerprint === fingerprint &&
          now - Number(r.createdAt || 0) < MOD34_CONSTANTS.RATE_LIMIT_WINDOW_MS
      );
      if (recentDuplicate) {
        return {
          blocked: true,
          reason: 'DUPLICATE_RECENT',
          message: 'Báo lỗi giống hệt vừa được ghi nhận ngay trước đó rồi — bạn xem biên nhận bên dưới nhé.'
        };
      }
      return { blocked: false };
    }

    async addReportRecord(record) {
      this.lastSubmitAt = Date.now();
      this.records = [record, ...this.records].slice(0, MOD34_CONSTANTS.MAX_OUTBOX_ITEMS);
      await this.persistAsync();
      return record;
    }

    async updateReportStatus(reportId, statusUpdate) {
      const idx = this.records.findIndex((r) => r.id === reportId);
      if (idx === -1) return null;
      this.records[idx] = {
        ...this.records[idx],
        ...statusUpdate,
        updatedAt: Date.now()
      };
      await this.persistAsync();
      return this.records[idx];
    }

    async removeReportById(reportId) {
      this.records = this.records.filter((r) => r.id !== reportId);
      await this.persistAsync();
      return this.records.length;
    }

    async clearAllRecords() {
      this.records = [];
      await this.persistAsync();
    }

    saveDraftState(draftObj) {
      try {
        localStorage.setItem(MOD34_CONSTANTS.DRAFT_STORAGE_KEY, JSON.stringify(draftObj || {}));
      } catch (_) {}
    }

    loadDraftState() {
      try {
        const raw = localStorage.getItem(MOD34_CONSTANTS.DRAFT_STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    }

    clearDraftState() {
      try {
        localStorage.removeItem(MOD34_CONSTANTS.DRAFT_STORAGE_KEY);
      } catch (_) {}
    }
  }

  // ==========================================================================
  // LỚP 6: BỘ CHUYỂN TIẾP BÁO CÁO AN TOÀN & KÊNH DỰ PHÒNG GMAIL
  //         (DocRelayTransportClient)
  // ==========================================================================
  class DocRelayTransportClient {
    constructor(secHelper) {
      this.secHelper = secHelper;
      // Điểm cuối Web App tiếp nhận báo lỗi Google Sheets 2 cột (Thời gian | Nội dung Bug)
      this.defaultRelayEndpoint = MOD34_CONSTANTS.DEFAULT_APPS_SCRIPT_WEBAPP_URL || '';
    }

    getCustomRelayOverrideUrl() {
      if (typeof global.__NOIR_BUG_RELAY_URL__ === 'string' && global.__NOIR_BUG_RELAY_URL__.trim()) {
        return global.__NOIR_BUG_RELAY_URL__.trim();
      }
      if (typeof NS.bugReportRelayUrl === 'string' && NS.bugReportRelayUrl.trim()) {
        return NS.bugReportRelayUrl.trim();
      }
      try {
        const stored = localStorage.getItem(MOD34_CONSTANTS.RELAY_STORAGE_KEY);
        if (stored && /^https:\/\/script\.google\.com\//i.test(stored.trim())) {
          return stored.trim();
        }
      } catch (_) {}
      return '';
    }

    getConfiguredRelayUrl() {
      return this.getCustomRelayOverrideUrl() || this.defaultRelayEndpoint;
    }

    setConfiguredRelayUrl(url) {
      const clean = String(url || '').trim();
      try {
        if (clean) {
          localStorage.setItem(MOD34_CONSTANTS.RELAY_STORAGE_KEY, clean);
        } else {
          localStorage.removeItem(MOD34_CONSTANTS.RELAY_STORAGE_KEY);
        }
      } catch (_) {}
      return clean;
    }

    getConfiguredDocsAccessToken() {
      if (typeof global.__NOIR_DOCS_OAUTH_TOKEN__ === 'string' && global.__NOIR_DOCS_OAUTH_TOKEN__.trim()) {
        return global.__NOIR_DOCS_OAUTH_TOKEN__.trim();
      }
      try {
        const wsToken = NS.workspaceSync?.gdriveClient?.getActiveOAuthAccessToken?.();
        if (wsToken && NS.workspaceSync?.gdriveClient?.hasDocsScope?.()) {
          return wsToken;
        }
        const storedToken = localStorage.getItem('noir_v34_docs_oauth_token_v1');
        if (storedToken && storedToken.trim().length > 18) {
          return storedToken.trim();
        }
      } catch (_) {}
      return '';
    }

    buildHiddenAppsScriptSnippet() {
      // Mã Google Apps Script hợp nhất (2 trong 1) cho Web Viết Tiểu Thuyết Của Bi:
      // 1) doPost(e): Ghi báo lỗi 2 cột [Thời gian | Nội dung lỗi] vào Sheet đầu tiên (Sheet[0])
      // 2) doGet(e): Đọc tab "Thong_Bao" để bật/tắt Thông Báo Hệ Thống / Bảo Trì Khóa Web theo thời gian thực
      return [
        '/**',
        ' * ============================================================================',
        ' * GOOGLE APPS SCRIPT HỢP NHẤT (BÁO LỖI + THÔNG BÁO) — WEB TIỂU THUYẾT CỦA BI',
        ' * Dùng trong CÙNG 1 Google Sheets có 2 tab:',
        ' *   - Tab 1 (Sheet đầu tiên): Cột A = "Thời gian" | Cột B = "Nội dung lỗi"',
        ' *   - Tab 2 (tên "Thong_Bao"): A=Ma_TB | B=Che_Do | C=Bat_Dau | D=Ket_Thuc | E=Tieu_De | F=Noi_Dung | G=Khoa_Web',
        ' * Cách dán đúng: Chọn tất cả mã cũ trong Code.gs (Ctrl+A) -> Xóa -> Dán toàn bộ đoạn này vào -> Lưu',
        ' * -> Deploy -> Manage deployments -> Biểu tượng cây bút (Edit) -> Version: "New version" -> Deploy!',
        ' * ============================================================================',
        ' */',
        'function _nsNormToken(val) {',
        '  var s = String(val === undefined || val === null ? "" : val).trim();',
        '  try { s = s.normalize("NFD").replace(/[\\u0300-\\u036f]/g, ""); } catch (_e) {}',
        '  return s.replace(/[đĐ]/g, "D").toUpperCase().replace(/\\s+/g, "_");',
        '}',
        '',
        'function _nsParseDateMs(val) {',
        '  if (!val) return null;',
        '  if (Object.prototype.toString.call(val) === "[object Date]" && !isNaN(val.getTime())) {',
        '    return val.getTime();',
        '  }',
        '  var str = String(val).trim();',
        '  if (!str) return null;',
        '  var m = str.match(/^(\\d{1,2})[\\/\\-](\\d{1,2})[\\/\\-](\\d{4})(?:\\s+(\\d{1,2}):(\\d{1,2})(?::(\\d{1,2}))?)?$/);',
        '  if (m) {',
        '    var p = function (n) { return ("0" + (Number(n) || 0)).slice(-2); };',
        '    var iso = m[3] + "-" + p(m[2]) + "-" + p(m[1]) + "T" + p(m[4] || 0) + ":" + p(m[5] || 0) + ":" + p(m[6] || 0) + "+07:00";',
        '    var ts = new Date(iso).getTime();',
        '    return isNaN(ts) ? null : ts;',
        '  }',
        '  var fb = new Date(str).getTime();',
        '  return isNaN(fb) ? null : fb;',
        '}',
        '',
        'function doGet(e) {',
        '  var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action).trim() : "";',
        '  if (action !== "get_notice") {',
        '    return ContentService',
        '      .createTextOutput(JSON.stringify({ ok: true, status: "online", service: "bi-novel-studio-relay" }))',
        '      .setMimeType(ContentService.MimeType.JSON);',
        '  }',
        '  try {',
        '    var ss = SpreadsheetApp.getActiveSpreadsheet();',
        '    var noticeSheet = ss.getSheetByName("Thong_Bao") || ss.getSheetByName("Thông báo") || ss.getSheetByName("THONG_BAO");',
        '    var nowMs = new Date().getTime();',
        '    if (!noticeSheet || noticeSheet.getLastRow() < 2) {',
        '      return ContentService',
        '        .createTextOutput(JSON.stringify({ ok: true, active: false, serverNow: nowMs }))',
        '        .setMimeType(ContentService.MimeType.JSON);',
        '    }',
        '    var rows = noticeSheet.getDataRange().getValues();',
        '    for (var i = 1; i < rows.length; i++) {',
        '      var r = rows[i];',
        '      var id = String(r[0] || "").trim() || ("TB_0" + i);',
        '      var mode = _nsNormToken(r[1]);',
        '      var startMs = _nsParseDateMs(r[2]);',
        '      var endMs = _nsParseDateMs(r[3]);',
        '      var title = String(r[4] || "").trim() || "Thông báo hệ thống";',
        '      var message = String(r[5] || "").trim();',
        '      var lockRaw = _nsNormToken(r[6]);',
        '      var lockScreen = (lockRaw === "CO" || lockRaw === "TRUE" || lockRaw === "1" || lockRaw === "YES");',
        '      var isActive = false;',
        '      if (mode === "BAT_NGAY" || mode === "BAT" || mode === "ON") {',
        '        isActive = true;',
        '      } else if (mode === "HEN_GIO") {',
        '        if (startMs && endMs) isActive = (nowMs >= startMs && nowMs <= endMs);',
        '        else if (startMs) isActive = (nowMs >= startMs);',
        '        else if (endMs) isActive = (nowMs <= endMs);',
        '      }',
        '      if (isActive) {',
        '        return ContentService',
        '          .createTextOutput(JSON.stringify({',
        '            ok: true,',
        '            active: true,',
        '            id: id,',
        '            mode: mode,',
        '            title: title,',
        '            message: message,',
        '            lockScreen: lockScreen,',
        '            startTimestamp: startMs,',
        '            endTimestamp: endMs,',
        '            serverNow: nowMs',
        '          }))',
        '          .setMimeType(ContentService.MimeType.JSON);',
        '      }',
        '    }',
        '    return ContentService',
        '      .createTextOutput(JSON.stringify({ ok: true, active: false, serverNow: nowMs }))',
        '      .setMimeType(ContentService.MimeType.JSON);',
        '  } catch (err) {',
        '    return ContentService',
        '      .createTextOutput(JSON.stringify({ ok: false, active: false, error: err.toString() }))',
        '      .setMimeType(ContentService.MimeType.JSON);',
        '  }',
        '}',
        '',
        'function doPost(e) {',
        '  var lock = LockService.getScriptLock();',
        '  try {',
        '    lock.waitLock(10000);',
        '    var ss = SpreadsheetApp.getActiveSpreadsheet();',
        '    var sheet = ss.getSheets()[0];',
        '    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";',
        '    var data = {};',
        '    try {',
        '      data = JSON.parse(raw);',
        '    } catch (_jsonErr) {',
        '      data = (e && e.parameter) ? e.parameter : { noidung: String(raw || "") };',
        '    }',
        '',
        '    // Đảm bảo dòng tiêu đề 2 cột nếu trang tính đang trống',
        '    if (sheet.getLastRow() === 0) {',
        '      sheet.appendRow(["Thời gian", "Nội dung lỗi"]);',
        '    }',
        '',
        '    var thoiGian = Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy HH:mm:ss");',
        '    var noiDung = String(',
        '      data.noidung ||',
        '      data.bugWhat ||',
        '      ""',
        '    ).trim();',
        '',
        '    // Phòng hờ nếu có bản cũ gửi kèm header dài: trích đúng phần nội dung bug ngắn gọn',
        '    if (noiDung.indexOf("[BÁO LỖI NGƯỜI DÙNG") === 0 && data.bugWhat) {',
        '      noiDung = String(data.bugWhat).trim();',
        '    }',
        '    if (!noiDung && typeof raw === "string" && raw.charAt(0) !== "{") {',
        '      noiDung = raw.trim();',
        '    }',
        '',
        '    if (!noiDung) {',
        '      return ContentService',
        '        .createTextOutput(JSON.stringify({ status: "error", message: "Nội dung bug đang trống" }))',
        '        .setMimeType(ContentService.MimeType.JSON);',
        '    }',
        '',
        '    // Ghi thẳng 2 cột: [Thời gian, Nội dung lỗi] ngắn gọn',
        '    sheet.appendRow([thoiGian, noiDung]);',
        '',
        '    return ContentService',
        '      .createTextOutput(JSON.stringify({ status: "success", thoiGian: thoiGian, reportId: data.reportId || "" }))',
        '      .setMimeType(ContentService.MimeType.JSON);',
        '  } catch (err) {',
        '    return ContentService',
        '      .createTextOutput(JSON.stringify({ status: "error", message: err.toString() }))',
        '      .setMimeType(ContentService.MimeType.JSON);',
        '  } finally {',
        '    try { lock.releaseLock(); } catch (_unlockErr) {}',
        '  }',
        '}'
      ].join('\n');
    }

    buildStructuredReportPlainText(reportRecord) {
      const sev = SEVERITY_PROFILES[reportRecord.severityCode]?.label || reportRecord.severityCode;
      const tagLabels = (reportRecord.selectedTags || [])
        .map((id) => APPEARANCE_PRESET_TAGS.find((t) => t.id === id)?.label || id)
        .filter(Boolean);

      const diag = reportRecord.diagnostics || {};
      const lines = [
        `[BÁO LỖI NGƯỜI DÙNG — WEB VIẾT TIỂU THUYẾT CỦA BI]`,
        `Mã biên nhận : ${reportRecord.id}`,
        `Thời gian gửi: ${this.secHelper.formatTimestampVN(reportRecord.createdAt)}`,
        `Mức độ       : ${sev}`,
        `Vị trí lỗi   : ${reportRecord.whereLabel}`,
        tagLabels.length ? `Nhãn biểu hiện: ${tagLabels.join(', ')}` : '',
        ``,
        `1. GẶP LỖI GÌ:`,
        reportRecord.bugWhat || '(Không có)',
        ``,
        `2. NÓ TRÔNG NHƯ THẾ NÀO:`,
        reportRecord.bugVisual || '(Chưa mô tả thêm)',
        reportRecord.reproSteps ? `\n3. CÁC BƯỚC TÁI HIỆN:\n${reportRecord.reproSteps}` : '',
        ``,
        `--- THÔNG SỐ KỸ THUẬT AN TOÀN ---`,
        diag.included
          ? [
              `• Phiên bản     : ${diag.appVersion || MOD34_CONSTANTS.VERSION}`,
              `• Màn hình / Tab: ${diag.activeScreen} · Chế độ ${diag.activeAiMode}`,
              `• Thiết bị      : ${diag.deviceFormFactor} (${diag.viewport}) · ${diag.browserSummary}`,
              `• Giao diện     : ${diag.themeMode} · Đã nạp ${diag.loadedModulesCount} module`,
              `• Shield Reload : Đã chặn ${diag.blockedReloadsCount || 0} lượt tải lại không mong muốn`
            ].join('\n')
          : '• Không đính kèm thông số thiết bị.'
      ];
      return lines.filter((line) => line !== '').join('\n');
    }

    buildGmailComposeUrl(reportRecord) {
      const subject = encodeURIComponent(
        `[Bug Report][Bi Novel] ${reportRecord.whereLabel} (${reportRecord.id})`
      );
      const body = encodeURIComponent(this.buildStructuredReportPlainText(reportRecord));
      return `mailto:${MOD34_CONSTANTS.AUTHOR_CONTACT_EMAIL}?subject=${subject}&body=${body}`;
    }

    async dispatchToRelay(reportRecord) {
      const relayUrl = this.getConfiguredRelayUrl();
      const docsOAuthToken = this.getConfiguredDocsAccessToken();
      const targetChannelFingerprint = this.secHelper.buildSafeDocTargetFingerprint();
      const plainTextReport = this.buildStructuredReportPlainText(reportRecord);

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return {
          deliveredToCloud: false,
          deliveryMode: 'OFFLINE_QUEUED',
          statusLabel: 'Đang chờ mạng (Đã lưu cục bộ)',
          honestDetail: 'Trình duyệt đang ngoại tuyến nên chưa thể đẩy qua mạng; dữ liệu đã được lưu sẵn.',
          channelRef: targetChannelFingerprint
        };
      }

      // Kênh ưu tiên 1: Ghi trực tiếp vào Google Docs qua Google Docs API v1 batchUpdate nếu có OAuth2 Token
      if (docsOAuthToken && typeof fetch === 'function') {
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = controller
          ? setTimeout(() => controller.abort(), MOD34_CONSTANTS.REQUEST_TIMEOUT_MS)
          : null;
        try {
          const docId = this.secHelper.decodeTargetDocId();
          const docsEndpoint = `https://docs.googleapis.com/v1/documents/${encodeURIComponent(docId)}:batchUpdate`;
          const insertBlock = `\n============================================================\n${plainTextReport}\n`;
          const docsResp = await fetch(docsEndpoint, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${docsOAuthToken}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              requests: [
                {
                  insertText: {
                    location: { index: 1 },
                    text: insertBlock
                  }
                }
              ]
            }),
            signal: controller ? controller.signal : undefined
          });
          if (docsResp.ok) {
            return {
              deliveredToCloud: true,
              deliveryMode: 'GOOGLE_DOCS_API_DIRECT',
              statusLabel: '✅ Đã ghi thẳng vào Google Docs thành công',
              honestDetail: 'Báo lỗi đã được chèn trực tiếp vào tài liệu Google Docs tiếp nhận qua Google Docs API v1.',
              channelRef: targetChannelFingerprint
            };
          }
        } catch (_docsErr) {
          // Tiếp tục thử Webhook Apps Script nếu token hết hạn hoặc không đủ quyền
        } finally {
          if (timer) clearTimeout(timer);
        }
      }

      // Kiểm tra khi chưa có cổng webhook đám mây công khai:
      // Tuyệt đối trả lời TRUNG THỰC, không giả mạo ghi thành công lên Google Docs.
      if (!relayUrl || typeof fetch !== 'function') {
        return {
          deliveredToCloud: false,
          deliveryMode: 'LOCAL_OUTBOX_SAVED',
          statusLabel: 'Đã lưu biên nhận an toàn trên máy',
          honestDetail:
            'Chưa gắn URL Webhook Apps Script / Token Google Docs trong phần Cấu hình Gửi Tự Động, nên báo lỗi mới lưu cục bộ — hãy bấm "✉️ Gửi thẳng qua Gmail" hoặc dán URL Apps Script để gửi trực tiếp vào Docs.',
          channelRef: targetChannelFingerprint
        };
      }

      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller
        ? setTimeout(() => controller.abort(), MOD34_CONSTANTS.REQUEST_TIMEOUT_MS)
        : null;

      const conciseBugVisual = String(reportRecord.bugVisual || '').trim();
      const conciseBugContent = [
        String(reportRecord.bugWhat || '').trim(),
        conciseBugVisual ? `(Hiện tượng: ${conciseBugVisual})` : '',
      ].filter(Boolean).join(' — ');

      const wirePayload = {
        noidung: conciseBugContent,
        reportId: reportRecord.id,
        createdAtIso: new Date(reportRecord.createdAt).toISOString(),
        thoiGianVn: this.secHelper.formatTimestampVN(reportRecord.createdAt),
        whereLabel: reportRecord.whereLabel,
        severityCode: reportRecord.severityCode,
        bugWhat: reportRecord.bugWhat,
        bugVisual: reportRecord.bugVisual,
        reproSteps: reportRecord.reproSteps,
        selectedTags: reportRecord.selectedTags,
        diagnostics: reportRecord.diagnostics,
        sheetSchema: '2_COLS_THOI_GIAN_NOI_DUNG_BUG',
        receiverChannelRef: targetChannelFingerprint
      };

      const isGoogleAppsScriptUrl = /^https:\/\/script\.google\.com\//i.test(relayUrl);
      if (isGoogleAppsScriptUrl) {
        try {
          await fetch(relayUrl, {
            method: 'POST',
            mode: 'no-cors',
            headers: {
              'Content-Type': 'text/plain;charset=utf-8'
            },
            body: JSON.stringify(wirePayload),
            signal: controller ? controller.signal : undefined
          });
          return {
            deliveredToCloud: true,
            deliveryMode: 'APPS_SCRIPT_SHEET_2COL_SENT',
            statusLabel: '📊 Đã gửi thẳng về Google Sheets (2 cột) qua Apps Script',
            honestDetail:
              'Trình duyệt đã đẩy báo lỗi qua Google Apps Script Web App (mode: no-cors, Content-Type: text/plain). Nếu bạn đã deploy Web App quyền Anyone trên Google Sheets 2 cột (Thời gian | Nội dung Bug), dòng mới sẽ tự động xuất hiện ngay trong Sheet!',
            channelRef: targetChannelFingerprint
          };
        } catch (scriptErr) {
          return {
            deliveredToCloud: false,
            deliveryMode: 'RELAY_FAILED_SAVED_LOCAL',
            statusLabel: 'Đã lưu cục bộ (Không gọi được Apps Script)',
            honestDetail: `Không thể gửi tới Google Apps Script (${scriptErr?.message || 'Lỗi mạng'}). Biên nhận vẫn được lưu an toàn cục bộ và có thể gửi nhanh qua Gmail.`,
            channelRef: targetChannelFingerprint
          };
        } finally {
          if (timer) clearTimeout(timer);
        }
      }

      try {
        const response = await fetch(relayUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'text/plain;charset=utf-8'
          },
          body: JSON.stringify(wirePayload),
          signal: controller ? controller.signal : undefined
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        return {
          deliveredToCloud: true,
          deliveryMode: 'RELAY_DELIVERED',
          statusLabel: '✅ Đã gửi tự động vào Google Sheets / Relay qua Apps Script',
          honestDetail: 'Máy chủ chuyển tiếp đã xác nhận ghi nhận báo cáo lỗi thành công.',
          channelRef: targetChannelFingerprint
        };
      } catch (err) {
        return {
          deliveredToCloud: false,
          deliveryMode: 'RELAY_FAILED_SAVED_LOCAL',
          statusLabel: 'Đã lưu cục bộ (Cổng chuyển tiếp bận)',
          honestDetail: `Không thể kết nối cổng chuyển tiếp (${err?.message || 'Lỗi mạng'}). Báo lỗi đã được giữ an toàn bên dưới để gửi qua Gmail.`,
          channelRef: targetChannelFingerprint
        };
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
  }

  // ==========================================================================
  // LỚP 7: RENDER GIAO DIỆN TAB 6 & ĐIỀU PHỐI NGƯỜI DÙNG
  // ==========================================================================
  class BugReportStudioController {
    constructor() {
      this.secHelper = new BugReportSecurityHelper();
      this.scrubber = new BugReportSecretScrubber();
      this.collector = new RuntimeDiagnosticCollector();
      this.validator = new BugReportValidatorAndClassifier(this.secHelper);
      this.outbox = new BugReportOutboxVault();
      this.transport = new DocRelayTransportClient(this.secHelper);

      this.selectedTags = new Set();
      let savedExp = true;
      try {
        const rawExp = localStorage.getItem('noir_v40_mod34_expanded_v1');
        if (rawExp === '0') savedExp = false;
        else if (rawExp === '1') savedExp = true;
      } catch (_) {}
      this.isExpanded = savedExp;
      this.isSubmitting = false;
      this.cooldownUntil = 0;
      this.cooldownTimerId = null;
      this.lastSubmittedReceipt = null;
      this.initialized = false;
    }

    openBugReportModal() {
      const modal = document.getElementById('modal-mod34-bug-report');
      if (modal) {
        modal.classList.remove('hidden');
        NS.i18n?.translateElement?.(modal);
      }
      try {
        const rawExp = localStorage.getItem('noir_v40_mod34_expanded_v1');
        if (rawExp === null) this.setExpanded(true, false);
        else this.setExpanded(rawExp === '1', false);
      } catch (_) {
        this.setExpanded(true, false);
      }
      setTimeout(() => {
        document.getElementById('mod34-textarea-bug-what')?.focus();
      }, 60);
      return true;
    }

    closeBugReportModal() {
      const modal = document.getElementById('modal-mod34-bug-report');
      if (modal) {
        modal.classList.add('hidden');
      }
      return true;
    }

    startSubmitCooldown(durationMs = MOD34_CONSTANTS.SUBMIT_COOLDOWN_MS) {
      if (this.cooldownTimerId) {
        clearInterval(this.cooldownTimerId);
        this.cooldownTimerId = null;
      }
      this.cooldownUntil = Date.now() + durationMs;
      const updateBtn = () => {
        const submitBtn = document.getElementById('btn-mod34-submit-report');
        if (!submitBtn) return;
        const tr = NS.i18n?.translateText || ((s) => s);
        const remainSec = Math.ceil((this.cooldownUntil - Date.now()) / 1000);
        if (remainSec > 0) {
          submitBtn.disabled = true;
          submitBtn.textContent = tr(`⏳ Chờ ${remainSec}s chống spam...`);
        } else {
          clearInterval(this.cooldownTimerId);
          this.cooldownTimerId = null;
          this.cooldownUntil = 0;
          submitBtn.disabled = false;
          submitBtn.textContent = tr('📨 Gửi Báo Lỗi Ngay');
        }
      };
      updateBtn();
      this.cooldownTimerId = setInterval(updateBtn, 500);
    }

    async init() {
      if (this.initialized) return this;
      this.initialized = true;
      await this.outbox.loadAll();
      this.mountTab6Card();
      this.restoreDraftIntoForm();
      this.renderOutboxList();
      if (!this._i18nBound) {
        this._i18nBound = true;
        const onLangChanged = () => {
          this.renderOutboxList();
          this.updateWhatCounterUI();
          const modal = document.getElementById('modal-mod34-bug-report');
          if (modal && !modal.classList.contains('hidden')) {
            NS.i18n?.translateElement?.(modal);
          }
        };
        NS.bus?.on?.('i18n:changed', onLangChanged);
        if (typeof window !== 'undefined' && window.addEventListener) {
          window.addEventListener('noir:i18n:changed', onLangChanged);
        }
      }
      return this;
    }

    getUiPrefs() {
      try {
        const raw = localStorage.getItem(MOD34_CONSTANTS.UI_PREFS_STORAGE_KEY);
        return raw ? JSON.parse(raw) : { autoIncludeDiagnostics: true };
      } catch (_) {
        return { autoIncludeDiagnostics: true };
      }
    }

    saveUiPrefs(prefs) {
      try {
        localStorage.setItem(MOD34_CONSTANTS.UI_PREFS_STORAGE_KEY, JSON.stringify(prefs || {}));
      } catch (_) {}
    }

    mountTab6Card() {
      if (typeof document === 'undefined') return;
      const root = document.getElementById('tab6-bug-report-card-root');
      if (!root) return;

      const esc = (v) => this.secHelper.escapeHtmlSafe(v);
      const locationOptionsHtml = BUG_LOCATION_CATALOG.map(
        (loc) => `<option value="${esc(loc.id)}">${esc(loc.label)}</option>`
      ).join('');

      const tagButtonsHtml = APPEARANCE_PRESET_TAGS.map(
        (tag) => `
          <button
            type="button"
            data-mod34-tag="${esc(tag.id)}"
            class="mod34-tag-chip px-2.5 py-1 rounded-lg border border-zinc-700 bg-zinc-950/90 hover:border-rose-400/70 text-[11px] font-semibold text-zinc-300 transition"
          >
            + ${esc(tag.label)}
          </button>
        `
      ).join('');

      const prefs = this.getUiPrefs();

      root.innerHTML = `
        <div class="flex flex-wrap items-start justify-between gap-3">
          <button
            type="button"
            id="btn-mod34-toggle-collapse"
            aria-expanded="false"
            class="text-left flex-1 min-w-[220px] group focus:outline-none"
          >
            <div class="flex items-center gap-2 flex-wrap">
              <span class="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/45 text-rose-300 font-extrabold text-[10px]">
                MODULE 34
              </span>
              <h3 class="text-sm sm:text-base font-extrabold text-rose-300 group-hover:text-rose-200 transition">
                Báo lỗi, góp ý và kiểm thử Web/App
              </h3>
              <span id="mod34-collapse-arrow" class="text-xs text-zinc-400 transition-transform">▾</span>
            </div>
            <p class="text-[11px] text-zinc-400 mt-1 leading-relaxed">
              Gặp nút khó bấm, lỗi hiển thị hoặc muốn chạy kiểm thử tự động toàn bộ Web/App? Viết báo lỗi hoặc mở Autotester nội bộ ngay bên cạnh.
            </p>
          </button>

          <div class="flex flex-col items-stretch gap-1.5 shrink-0">
            <div class="flex items-center gap-2">
              <span id="mod34-outbox-badge" class="px-2.5 py-1 rounded-xl bg-rose-500/15 border border-rose-500/35 font-monoCode text-[11px] font-bold text-rose-300">
                ${this.outbox.records.length} biên nhận
              </span>
              <button
                type="button"
                id="btn-mod34-quick-open-form"
                class="px-3.5 py-2 min-h-[46px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs shadow inline-flex items-center justify-center text-center transition cursor-pointer"
              >
                Viết Báo Lỗi
              </button>
            </div>
            <button
              type="button"
              id="btn-mod48-open-autotester"
              data-open-autotester="true"
              class="w-full px-3.5 py-2 min-h-[46px] rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 border border-emerald-300/60 text-white font-extrabold text-xs shadow-lg inline-flex items-center justify-center text-center transition cursor-pointer"
              title="Mở Bác sĩ App — Autotester nội bộ tự dò lỗi 100% trên máy (Laptop & Điện thoại)"
            >
              Autotester nội bộ
            </button>
          </div>
        </div>

        <div id="mod34-bug-report-collapsible-body" class="pt-3 border-t border-zinc-800 space-y-3.5 text-xs">
          <!-- Khu vực Thông báo Cảm ơn sau khi gửi thành công -->
          <div id="mod34-thank-you-banner" class="hidden rounded-2xl border-2 border-emerald-500/60 bg-emerald-950/45 p-4 space-y-2.5 shadow-lg">
            <div class="flex items-start justify-between gap-2">
              <div class="font-extrabold text-sm text-emerald-300">
                Mình cảm ơn bạn đã report bug giúp mình nhé!
              </div>
              <button type="button" id="btn-mod34-dismiss-thanks" class="px-3 py-1.5 min-h-[46px] rounded-xl bg-zinc-900 hover:bg-zinc-800 text-xs text-zinc-300 inline-flex items-center justify-center text-center cursor-pointer">
                ✕ Đóng
              </button>
            </div>
            <p class="text-xs text-emerald-100 leading-relaxed">
              Mình cảm ơn bạn đã report bug giúp mình nhé, đây là động lực để mình phát triển trang web tốt hơn nữa trong tương lai!
            </p>
            <div id="mod34-delivery-truth-line" class="text-[11px] text-zinc-200 bg-zinc-950/80 border border-zinc-800 rounded-xl p-2.5"></div>
            <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button type="button" id="btn-mod34-copy-last-report" class="px-3.5 py-2 min-h-[46px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold text-xs inline-flex items-center justify-center text-center transition cursor-pointer">
                Chép nội dung báo lỗi
              </button>
              <a id="link-mod34-gmail-fallback" href="mailto:${esc(MOD34_CONSTANTS.AUTHOR_CONTACT_EMAIL)}" class="px-3.5 py-2 min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs transition inline-flex items-center justify-center text-center gap-1.5">
                Gửi thẳng qua Gmail (${esc(MOD34_CONSTANTS.AUTHOR_CONTACT_EMAIL)})
              </a>
            </div>
          </div>

          <!-- Biểu mẫu báo lỗi 3 câu hỏi trọng tâm -->
          <div class="space-y-3">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="space-y-1">
                <label for="mod34-select-bug-location" class="block font-bold text-zinc-200 text-[11px]">
                  1. Lỗi này xảy ra ở đâu?
                </label>
                <select id="mod34-select-bug-location" class="noir-dark-select w-full px-3 py-2 rounded-xl border border-zinc-700 bg-zinc-950 text-white font-semibold text-xs focus:outline-none focus:border-rose-400">
                  ${locationOptionsHtml}
                </select>
              </div>
              <div class="space-y-1">
                <label for="mod34-input-custom-where" class="block font-bold text-zinc-200 text-[11px]">
                  Tên nút / vị trí cụ thể (nếu nhớ rõ):
                </label>
                <input
                  id="mod34-input-custom-where"
                  type="text"
                  maxlength="240"
                  placeholder="Ví dụ: Thanh tiêu đề Tab 2, Nút lọc Nháp, Ô chọn Font Tab 5..."
                  class="w-full px-3 py-2 rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-100 text-xs select-text focus:outline-none focus:border-rose-400"
                />
              </div>
            </div>

            <div class="space-y-1">
              <div class="flex items-center justify-between gap-2">
                <label for="mod34-textarea-bug-what" class="font-bold text-zinc-200 text-[11px]">
                  2. Bạn đang gặp lỗi gì? <span class="text-rose-400">*</span>
                </label>
                <span id="mod34-what-char-count" class="font-monoCode text-[10px] text-zinc-400">0 ký tự</span>
              </div>
              <textarea
                id="mod34-textarea-bug-what"
                rows="3"
                maxlength="${MOD34_CONSTANTS.MAX_FIELD_CHARS}"
                placeholder="Mô tả điều bạn đã bấm hoặc gõ và điều sai lệch xảy ra (Ví dụ: Mình bấm lọc Nháp nhưng vẫn hiện cả chương Đã duyệt...)"
                class="w-full px-3 py-2 rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-100 text-xs leading-relaxed select-text focus:outline-none focus:border-rose-400 resize-y"
              ></textarea>
            </div>

            <div class="space-y-1.5">
              <label for="mod34-textarea-bug-visual" class="block font-bold text-zinc-200 text-[11px]">
                3. Nó trông như thế nào? (Mô tả hiện tượng / chọn thẻ nhanh bên dưới)
              </label>
              <div class="flex flex-wrap gap-1.5" id="mod34-appearance-tags-row">
                ${tagButtonsHtml}
              </div>
              <textarea
                id="mod34-textarea-bug-visual"
                rows="2"
                maxlength="${MOD34_CONSTANTS.MAX_FIELD_CHARS}"
                placeholder="Ví dụ: Chữ vàng trên nền xám khó đọc, hai nút đè viền lên nhau, trang tự load lại về cổng kết nối..."
                class="w-full px-3 py-2 rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-100 text-xs leading-relaxed select-text focus:outline-none focus:border-rose-400 resize-y"
              ></textarea>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label class="inline-flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer select-none">
                <input
                  id="mod34-checkbox-include-diag"
                  type="checkbox"
                  ${prefs.autoIncludeDiagnostics !== false ? 'checked' : ''}
                  class="rounded border-zinc-600 accent-rose-500"
                />
                <span>Đính kèm thông số kỹ thuật an toàn (Màn hình, Tab, Trình duyệt — Không gửi API Key hay truyện)</span>
              </label>

              <div class="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  id="btn-mod34-clear-form"
                  class="px-3.5 py-2 min-h-[46px] rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 font-bold text-xs inline-flex items-center justify-center text-center transition cursor-pointer"
                >
                  Xóa nháp
                </button>
                <button
                  type="button"
                  id="btn-mod34-submit-report"
                  class="px-4 py-2 min-h-[46px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs shadow-lg transition flex items-center justify-center text-center gap-1.5 cursor-pointer"
                >
                  <span>Gửi Báo Lỗi Ngay</span>
                </button>
              </div>
            </div>

            <div id="mod34-validation-alert" class="hidden rounded-xl border border-amber-500/45 bg-amber-950/40 px-3 py-2 text-[11px] text-amber-200"></div>
          </div>

          <!-- Lịch sử biên nhận báo lỗi đã gửi (Lưu riêng trên máy người dùng) -->
          <div class="pt-3 border-t border-zinc-800/80 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-bold text-zinc-300 text-[11px]">Biên nhận báo lỗi đã ghi nhận gần đây:</span>
              <div class="flex flex-wrap items-center justify-center gap-1.5">
                <button type="button" id="btn-mod34-toggle-relay-config" class="px-3 py-1.5 min-h-[46px] rounded-xl border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 font-bold text-[11px] inline-flex items-center justify-center text-center transition cursor-pointer">
                  Kết Nối Google Sheet 2 Cột (Apps Script)
                </button>
                <button type="button" id="btn-mod34-export-outbox-json" class="px-3 py-1.5 min-h-[46px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-[11px] inline-flex items-center justify-center text-center transition cursor-pointer">
                  Tải nhật ký lỗi (.JSON)
                </button>
              </div>
            </div>

            <!-- Cài đặt gửi thẳng vào Google Sheets 2 cột qua Apps Script Web App -->
            <div id="mod34-relay-config-drawer" class="hidden p-3 rounded-xl border border-sky-500/35 bg-zinc-950/90 space-y-2 text-[11px]">
              <div class="font-extrabold text-sky-300 text-center">Thiết Lập Gửi Báo Lỗi Thẳng Về Google Sheets 2 Cột (Thời gian | Nội dung Bug)</div>
              <p class="text-zinc-400 leading-relaxed">
                Tạo Google Sheets có 2 cột ở dòng 1 (<code class="text-amber-300">Thời gian</code>, <code class="text-amber-300">Nội dung Bug</code>), mở <strong>Tiện ích mở rộng → Apps Script</strong>, dán đoạn mã dựng sẵn bên dưới và Triển khai dạng Web App (<code class="text-emerald-300">Anyone / Bất kỳ ai</code>) rồi dán link <code class="text-emerald-300">/exec</code> vào ô này:
              </p>
              <div class="flex flex-wrap gap-2">
                <input
                  id="mod34-input-relay-url"
                  type="url"
                  value="${esc(this.transport.getCustomRelayOverrideUrl())}"
                  placeholder="${this.transport.defaultRelayEndpoint ? 'Đã nhúng sẵn kênh Google Sheet mặc định (chỉ điền nếu muốn ghi đè URL khác)' : 'Dán URL Google Apps Script Web App (https://script.google.com/macros/s/.../exec)'}"
                  class="flex-1 min-w-[210px] min-h-[46px] px-2.5 py-1.5 rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-100 text-[11px] select-text focus:outline-none focus:border-sky-400"
                />
                <button type="button" id="btn-mod34-save-relay-url" class="px-3.5 py-2 min-h-[46px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs inline-flex items-center justify-center text-center transition cursor-pointer">
                  Lưu URL Apps Script
                </button>
                <button type="button" id="btn-mod34-copy-apps-script" class="px-3.5 py-2 min-h-[46px] rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 font-bold text-xs inline-flex items-center justify-center text-center transition cursor-pointer">
                  Chép Mã Apps Script 2 Cột (Sheet)
                </button>
              </div>
              <div id="mod34-relay-config-status" class="text-[10px] text-zinc-400">
                ${this.transport.getCustomRelayOverrideUrl() ? 'Đã lưu URL Google Apps Script Web App tùy chỉnh (Google Sheets 2 cột).' : (this.transport.defaultRelayEndpoint ? 'Đã nhúng cứng sẵn kênh Google Sheets 2 cột mặc định — bấm "Gửi Báo Lỗi Ngay" là tự động ghi dòng mới.' : 'Hiện đang lưu an toàn cục bộ + hỗ trợ gửi Gmail 1 chạm.')}
              </div>
            </div>

            <div id="mod34-outbox-list" class="max-h-48 overflow-y-auto space-y-2 pr-1"></div>
          </div>
        </div>
      `;

      this.bindCardEvents();
    }

    setExpanded(expanded, shouldSave = true) {
      this.isExpanded = Boolean(expanded);
      if (shouldSave) {
        try {
          localStorage.setItem('noir_v40_mod34_expanded_v1', this.isExpanded ? '1' : '0');
        } catch (_) {}
      }
      const body = document.getElementById('mod34-bug-report-collapsible-body');
      const toggleBtn = document.getElementById('btn-mod34-toggle-collapse');
      const arrow = document.getElementById('mod34-collapse-arrow');
      if (body) {
        if (this.isExpanded) {
          body.classList.remove('hidden');
        } else {
          body.classList.add('hidden');
        }
      }
      if (toggleBtn) {
        toggleBtn.setAttribute('aria-expanded', this.isExpanded ? 'true' : 'false');
      }
      if (arrow) {
        arrow.style.transform = this.isExpanded ? 'rotate(180deg)' : 'rotate(0deg)';
      }
    }

    bindCardEvents() {
      const bind = (id, evt, handler) => {
        const el = document.getElementById(id);
        if (!el || el.dataset.noirMod34Bound) return;
        el.dataset.noirMod34Bound = '1';
        el.addEventListener(evt, handler);
      };

      bind('btn-mod34-toggle-collapse', 'click', () => {
        this.setExpanded(!this.isExpanded);
      });

      bind('btn-mod34-quick-open-form', 'click', () => {
        this.setExpanded(true);
        document.getElementById('mod34-textarea-bug-what')?.focus();
      });

      bind('btn-mod34-dismiss-thanks', 'click', () => {
        document.getElementById('mod34-thank-you-banner')?.classList.add('hidden');
      });

      bind('btn-mod34-submit-report', 'click', () => this.handleSubmitReport());
      bind('btn-mod34-clear-form', 'click', () => this.resetFormAndDraft());
      bind('btn-mod34-copy-last-report', 'click', () => this.copyLastReportToClipboard());
      bind('btn-mod34-export-outbox-json', 'click', () => this.exportOutboxJson());

      bind('btn-mod34-toggle-relay-config', 'click', () => {
        document.getElementById('mod34-relay-config-drawer')?.classList.toggle('hidden');
      });

      bind('btn-mod34-save-relay-url', 'click', () => {
        const inp = document.getElementById('mod34-input-relay-url');
        const statusEl = document.getElementById('mod34-relay-config-status');
        const rawUrl = String(inp?.value || '').trim();
        if (rawUrl && !/^https:\/\/script\.google\.com\//i.test(rawUrl)) {
          if (statusEl) {
            statusEl.textContent = '⚠️ URL Apps Script cần bắt đầu bằng https://script.google.com/...';
          }
          return;
        }
        this.transport.setConfiguredRelayUrl(rawUrl);
        if (statusEl) {
          statusEl.textContent = rawUrl
            ? '✅ Đã lưu URL Google Apps Script Relay! Các báo lỗi tiếp theo sẽ tự động gửi qua cổng này.'
            : (this.transport.defaultRelayEndpoint
                ? '✅ Đã quay về kênh Google Sheets 2 cột nhúng cứng mặc định.'
                : 'ℹ️ Đã xóa URL Relay; chuyển về lưu cục bộ + Gmail.');
        }
        NS.uiUtils?.showToast?.(
          rawUrl ? '✅ Đã lưu URL Google Apps Script Relay!' : 'ℹ️ Đã gỡ URL Relay.',
          'info',
          2200
        );
      });

      bind('btn-mod34-copy-apps-script', 'click', async () => {
        const code = this.transport.buildHiddenAppsScriptSnippet();
        let copied = false;
        try {
          if (navigator?.clipboard?.writeText) {
            await navigator.clipboard.writeText(code);
            copied = true;
          }
        } catch (_) {}
        NS.uiUtils?.showToast?.(
          copied
            ? '📋 Đã chép mã Google Apps Script gắn sẵn Doc tiếp nhận! Dán vào script.google.com -> Deploy Web App (Anyone).'
            : '⚠️ Trình duyệt chặn chép tự động; hãy cấp quyền Clipboard rồi bấm lại.',
          copied ? 'success' : 'warn',
          3200
        );
      });

      const diagCheck = document.getElementById('mod34-checkbox-include-diag');
      if (diagCheck && !diagCheck.dataset.noirMod34Bound) {
        diagCheck.dataset.noirMod34Bound = '1';
        diagCheck.addEventListener('change', () => {
          this.saveUiPrefs({ autoIncludeDiagnostics: Boolean(diagCheck.checked) });
        });
      }

      const saveDraftHandler = () => {
        this.updateWhatCounterUI();
        this.outbox.saveDraftState(this.readCurrentFormValues());
      };

      ['mod34-select-bug-location', 'mod34-input-custom-where', 'mod34-textarea-bug-what', 'mod34-textarea-bug-visual'].forEach(
        (id) => {
          const el = document.getElementById(id);
          if (!el || el.dataset.noirMod34DraftBound) return;
          el.dataset.noirMod34DraftBound = '1';
          el.addEventListener('input', saveDraftHandler);
          el.addEventListener('change', saveDraftHandler);
        }
      );

      document.querySelectorAll('.mod34-tag-chip').forEach((btn) => {
        if (btn.dataset.noirMod34Bound) return;
        btn.dataset.noirMod34Bound = '1';
        btn.addEventListener('click', () => {
          const tagId = btn.getAttribute('data-mod34-tag');
          if (!tagId) return;
          if (this.selectedTags.has(tagId)) {
            this.selectedTags.delete(tagId);
          } else {
            this.selectedTags.add(tagId);
          }
          this.syncTagChipStyles();
          saveDraftHandler();
        });
      });
    }

    syncTagChipStyles() {
      document.querySelectorAll('.mod34-tag-chip').forEach((btn) => {
        const tagId = btn.getAttribute('data-mod34-tag');
        const active = tagId && this.selectedTags.has(tagId);
        if (active) {
          btn.classList.add('bg-rose-600/30', 'border-rose-400', 'text-white');
          btn.classList.remove('bg-zinc-950/90', 'border-zinc-700', 'text-zinc-300');
        } else {
          btn.classList.remove('bg-rose-600/30', 'border-rose-400', 'text-white');
          btn.classList.add('bg-zinc-950/90', 'border-zinc-700', 'text-zinc-300');
        }
      });
    }

    readCurrentFormValues() {
      return {
        locationId: document.getElementById('mod34-select-bug-location')?.value || 'TAB_1_EDITOR',
        customWhere: document.getElementById('mod34-input-custom-where')?.value || '',
        bugWhat: document.getElementById('mod34-textarea-bug-what')?.value || '',
        bugVisual: document.getElementById('mod34-textarea-bug-visual')?.value || '',
        selectedTags: Array.from(this.selectedTags)
      };
    }

    restoreDraftIntoForm() {
      const draft = this.outbox.loadDraftState();
      if (!draft) {
        this.updateWhatCounterUI();
        return;
      }
      const locEl = document.getElementById('mod34-select-bug-location');
      const customEl = document.getElementById('mod34-input-custom-where');
      const whatEl = document.getElementById('mod34-textarea-bug-what');
      const visualEl = document.getElementById('mod34-textarea-bug-visual');

      if (locEl && draft.locationId) locEl.value = draft.locationId;
      if (customEl && draft.customWhere) customEl.value = draft.customWhere;
      if (whatEl && draft.bugWhat) whatEl.value = draft.bugWhat;
      if (visualEl && draft.bugVisual) visualEl.value = draft.bugVisual;
      if (Array.isArray(draft.selectedTags)) {
        this.selectedTags = new Set(draft.selectedTags);
        this.syncTagChipStyles();
      }
      this.updateWhatCounterUI();
    }

    updateWhatCounterUI() {
      const whatEl = document.getElementById('mod34-textarea-bug-what');
      const counterEl = document.getElementById('mod34-what-char-count');
      if (counterEl && whatEl) {
        const len = String(whatEl.value || '').length;
        const fmtLen = NS.i18n?.formatNumber ? NS.i18n.formatNumber(len) : len.toLocaleString('vi-VN');
        const tr = NS.i18n?.translateText || ((s) => s);
        counterEl.textContent = tr(`${fmtLen} ký tự`);
      }
    }

    showValidationMessage(messages = [], isError = true) {
      const box = document.getElementById('mod34-validation-alert');
      if (!box) return;
      if (!messages || messages.length === 0) {
        box.classList.add('hidden');
        box.textContent = '';
        return;
      }
      box.classList.remove('hidden');
      box.className = isError
        ? 'rounded-xl border border-rose-500/55 bg-rose-950/50 px-3 py-2 text-[11px] text-rose-200'
        : 'rounded-xl border border-amber-500/45 bg-amber-950/40 px-3 py-2 text-[11px] text-amber-200';
      box.textContent = messages.map((m) => m.message || m).join(' ');
    }

    resetFormAndDraft() {
      const customEl = document.getElementById('mod34-input-custom-where');
      const whatEl = document.getElementById('mod34-textarea-bug-what');
      const visualEl = document.getElementById('mod34-textarea-bug-visual');
      if (customEl) customEl.value = '';
      if (whatEl) whatEl.value = '';
      if (visualEl) visualEl.value = '';
      this.selectedTags.clear();
      this.syncTagChipStyles();
      this.outbox.clearDraftState();
      this.showValidationMessage([], false);
      this.updateWhatCounterUI();
    }

    async handleSubmitReport(overrideValues = null) {
      if (this.isSubmitting) return null;
      if (this.cooldownUntil && Date.now() < this.cooldownUntil) {
        const waitSec = Math.ceil((this.cooldownUntil - Date.now()) / 1000);
        NS.uiUtils?.showToast?.(`⏳ Vui lòng đợi ${waitSec}s trước khi gửi báo lỗi tiếp theo để tránh trùng dòng Sheet.`, 'warning');
        return null;
      }
      this.isSubmitting = true;
      const submitBtn = document.getElementById('btn-mod34-submit-report');
      if (submitBtn) submitBtn.disabled = true;

      let sentSuccess = false;
      try {
        const raw = overrideValues || this.readCurrentFormValues();
        const validation = this.validator.validateFormInput(raw);
        if (!validation.valid) {
          this.showValidationMessage(validation.errors, true);
          NS.uiUtils?.showToast?.(validation.errors[0]?.message || 'Vui lòng mô tả lỗi trước khi gửi.', 'warning');
          return null;
        }

        const rateCheck = this.outbox.checkDuplicateOrRateLimit(validation.normalized.fingerprint);
        if (rateCheck.blocked) {
          this.showValidationMessage([{ message: rateCheck.message }], false);
          return null;
        }

        this.showValidationMessage([], false);

        // Lọc bỏ mọi khóa API / chuỗi nhạy cảm trước khi lưu hoặc gửi đi
        const scrubbed = this.scrubber.scrubReportPayload(validation.normalized);
        const includeDiag = Boolean(
          document.getElementById('mod34-checkbox-include-diag')?.checked ?? true
        );
        const diagnostics = this.collector.collectSafeDiagnostics(includeDiag);

        const record = {
          id: `BUG_${Date.now().toString(36).toUpperCase()}_${Math.random()
            .toString(36)
            .slice(2, 6)
            .toUpperCase()}`,
          createdAt: Date.now(),
          ...scrubbed.sanitized,
          diagnostics,
          securityNotice: scrubbed.securityNotice,
          deliveryStatus: 'SENDING',
          deliveryLabel: 'Đang chuyển tiếp...'
        };

        await this.outbox.addReportRecord(record);

        const dispatchRes = await this.transport.dispatchToRelay(record);
        const updatedRecord = await this.outbox.updateReportStatus(record.id, {
          deliveryStatus: dispatchRes.deliveryMode,
          deliveryLabel: dispatchRes.statusLabel,
          deliveredToCloud: dispatchRes.deliveredToCloud
        });

        this.lastSubmittedReceipt = updatedRecord || record;
        this.renderThankYouState(this.lastSubmittedReceipt, dispatchRes);
        this.renderOutboxList();
        this.resetFormAndDraft();
        sentSuccess = true;
        this.startSubmitCooldown(MOD34_CONSTANTS.SUBMIT_COOLDOWN_MS);

        NS.uiUtils?.showToast?.(
          '💖 Cảm ơn bạn đã report bug! Biên nhận báo lỗi đã được ghi nhận.',
          'success',
          4200
        );
        return this.lastSubmittedReceipt;
      } finally {
        this.isSubmitting = false;
        if (!sentSuccess && submitBtn && (!this.cooldownUntil || Date.now() >= this.cooldownUntil)) {
          submitBtn.disabled = false;
        }
      }
    }

    renderThankYouState(record, dispatchRes) {
      const banner = document.getElementById('mod34-thank-you-banner');
      const truthEl = document.getElementById('mod34-delivery-truth-line');
      const gmailLink = document.getElementById('link-mod34-gmail-fallback');
      if (!banner) return;

      const secNote = record.securityNotice?.hadSecretsRedacted
        ? ` (Đã tự động che ${record.securityNotice.redactedCount} chuỗi khóa nhạy cảm để bảo mật cho bạn.)`
        : '';

      if (truthEl) {
        truthEl.textContent = `📌 Mã biên nhận ${record.id}: ${dispatchRes.honestDetail}${secNote}`;
      }
      if (gmailLink) {
        gmailLink.href = this.transport.buildGmailComposeUrl(record);
      }
      banner.classList.remove('hidden');
    }

    renderOutboxList() {
      const badge = document.getElementById('mod34-outbox-badge');
      const tr = NS.i18n?.translateText || ((s) => s);
      if (badge) {
        badge.textContent = tr(`${this.outbox.records.length} biên nhận`);
      }

      const container = document.getElementById('mod34-outbox-list');
      if (!container) return;
      const esc = (v) => this.secHelper.escapeHtmlSafe(v);

      if (this.outbox.records.length === 0) {
        container.innerHTML = `
          <div class="p-3 rounded-xl border border-dashed border-zinc-800 text-center text-[11px] text-zinc-500">
            Chưa có báo lỗi nào được ghi nhận từ phiên làm việc của bạn.
          </div>
        `;
        NS.i18n?.translateElement?.(container);
        return;
      }

      container.innerHTML = this.outbox.records
        .slice(0, 12)
        .map((r) => {
          const sev = SEVERITY_PROFILES[r.severityCode] || SEVERITY_PROFILES.MEDIUM;
          const statusColor = r.deliveredToCloud
            ? 'text-emerald-300 border-emerald-500/40 bg-emerald-500/15'
            : 'text-amber-300 border-amber-500/40 bg-amber-500/15';
          return `
            <div class="p-2.5 rounded-xl border border-zinc-800 bg-zinc-950/90 space-y-1.5">
              <div class="flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="font-monoCode font-bold text-zinc-200" data-i18n-ignore="true">${esc(r.id)}</span>
                  <span class="px-1.5 py-0.5 rounded border ${sev.badgeClass} font-bold" data-i18n-ignore="true">${esc(r.severityCode)}</span>
                  <span class="px-1.5 py-0.5 rounded border ${statusColor} font-bold">${esc(r.deliveryLabel || 'Đã lưu')}</span>
                </div>
                <span class="text-zinc-500" data-i18n-ignore="true">${esc(this.secHelper.formatTimestampVN(r.createdAt))}</span>
              </div>
              <div class="text-[11px] font-bold text-rose-200">${esc(r.whereLabel)}</div>
              <div class="text-[11px] text-zinc-300 line-clamp-2" data-i18n-ignore="true">${esc(r.bugWhat)}</div>
              <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                <button type="button" data-mod34-copy-id="${esc(r.id)}" class="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[10px] font-bold">📋 Chép lại</button>
                <a href="${esc(this.transport.buildGmailComposeUrl(r))}" class="px-2 py-0.5 rounded bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-500/35 text-indigo-200 text-[10px] font-bold">✉️ Gửi Gmail</a>
                <button type="button" data-mod34-delete-id="${esc(r.id)}" class="px-2 py-0.5 rounded hover:bg-rose-500/20 text-rose-400 text-[10px] font-bold">🗑️ Xóa</button>
              </div>
            </div>
          `;
        })
        .join('');
      NS.i18n?.translateElement?.(container);

      container.querySelectorAll('[data-mod34-copy-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-mod34-copy-id');
          const rec = this.outbox.records.find((x) => x.id === id);
          if (rec) this.copyRecordTextToClipboard(rec);
        });
      });

      container.querySelectorAll('[data-mod34-delete-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-mod34-delete-id');
          if (!id) return;
          await this.outbox.removeReportById(id);
          this.renderOutboxList();
        });
      });
    }

    async copyRecordTextToClipboard(record) {
      const text = this.transport.buildStructuredReportPlainText(record);
      try {
        if (navigator?.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          NS.uiUtils?.showToast?.('📋 Đã chép đầy đủ nội dung báo lỗi vào khay nhớ tạm!', 'success');
          return true;
        }
      } catch (_) {}
      return false;
    }

    async copyLastReportToClipboard() {
      if (!this.lastSubmittedReceipt) return false;
      return this.copyRecordTextToClipboard(this.lastSubmittedReceipt);
    }

    exportOutboxJson() {
      const safeExport = {
        exportedAt: new Date().toISOString(),
        appVersion: MOD34_CONSTANTS.VERSION,
        totalReports: this.outbox.records.length,
        reports: this.outbox.records
      };
      const jsonStr = JSON.stringify(safeExport, null, 2);
      try {
        const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `bao-loi-bi-novel-studio-${Date.now()}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        NS.uiUtils?.showToast?.('⬇️ Đã tải xuống nhật ký báo lỗi (.JSON)!', 'success');
      } catch (_) {}
      return safeExport;
    }

    getHealthSummary() {
      return {
        moduleKey: MOD34_CONSTANTS.MODULE_KEY,
        initialized: this.initialized,
        totalOutboxReports: this.outbox.records.length,
        hasRelayEndpoint: Boolean(this.transport.getConfiguredRelayUrl()),
        lastSubmittedId: this.lastSubmittedReceipt?.id || null
      };
    }
  }

  // ==========================================================================
  // LỚP 8: CƠ SỞ TRI THỨC TỰ CHẨN ĐOÁN & KHẮC PHỤC SỰ CỐ TẠI CHỖ
  //         (SymptomResolutionKnowledgeBase & LocalAutoTriageInspector)
  // ==========================================================================
  const SYMPTOM_RESOLUTION_MATRIX = Object.freeze([
    {
      id: 'SYMPTOM_API_VERIFY_FAIL',
      keywords: ['api', 'key', 'verify', 'flash-lite', 'endpoint', 'quota', 'hạn mức'],
      title: 'Khóa Gemini API chưa xác thực được hoặc báo hết hạn mức',
      probableCauses: [
        'Chuỗi khóa dán vào bị thiếu ký tự đầu hoặc dính khoảng trắng thừa ở hai đầu.',
        'Khóa API mới tạo trên Google AI Studio chưa bật Generative Language API.',
        'Mô hình đang chọn vượt hạn mức theo phút (RPM) hoặc gói miễn phí không mở Argon 4 / Carbon 4.'
      ],
      quickSteps: [
        'Bấm nút Mở Google AI Studio ở Bước 1 để sao chép lại nguyên vẹn mã khóa bắt đầu bằng AIzaSy... hoặc AQ....',
        'Thử bấm Tự Động Kiểm Tra Bằng Gemini Flash-Lite khi kết nối mạng ổn định.',
        'Trong trường hợp viết dài vượt hạn mức API, dùng nút Copy Prompt Tổng sang Gemini Web hoặc đổi về Gemini Flash.'
      ]
    },
    {
      id: 'SYMPTOM_FOLDER_NOT_SYNCED',
      keywords: ['thư mục', 'folder', 'ổ cứng', 'lưu', 'file', 'quyền', 'chọn thư mục'],
      title: 'Chọn thư mục ổ cứng không nhận hoặc không thấy lưu tệp',
      probableCauses: [
        'Trình duyệt chưa cấp quyền Đọc/Ghi (ReadWrite) trong hộp thoại xác nhận hệ thống.',
        'Mở file HTML trên trình duyệt chưa hỗ trợ File System Access API (ví dụ trình duyệt nhúng hoặc Safari cũ).',
        'Thư mục được chọn nằm ở vùng hệ thống bị Windows bảo vệ (C:\\Windows, Program Files).'
      ],
      quickSteps: [
        'Tạo một thư mục riêng ngoài Desktop hoặc ổ D (ví dụ D:\\TruyenCuaToi) rồi chọn lại.',
        'Bấm Cho phép chỉnh sửa tệp khi Chrome hoặc Edge hiện cửa sổ hỏi quyền.',
        'Kiểm tra tình trạng lưu ở nút Tự Lưu 3 Tầng tại góc trái thanh trên cùng.'
      ]
    },
    {
      id: 'SYMPTOM_UNEXPECTED_RELOAD',
      keywords: ['reload', 'tải lại', 'quay về', 'cổng kết nối', 'backspace', 'mất trạng thái'],
      title: 'Đang gõ văn bản hoặc nhấn Backspace thì trang bị tải lại',
      probableCauses: [
        'Công cụ máy chủ phát triển cục bộ (Live Server) phát hiện tệp .crswap/.json đổi khi thư mục truyện nằm lồng bên trong thư mục mã nguồn.',
        'Nhấn phím Backspace ngoài ô nhập liệu trên một số trình duyệt cũ kích hoạt quay lại trang trước.'
      ],
      quickSteps: [
        'Luôn lưu thư mục truyện tách riêng khỏi thư mục mã nguồn HTML.',
        'Module 36 (Zero-Reload Save Shield) đang tự động chặn tín hiệu reload từ WebSocket và sự kiện form/navigation.',
        'Bấm Kiểm tra Khiên Chống Reload ở cuối Tab 6 để xem số lượt tải lại đã được chặn an toàn.'
      ]
    },
    {
      id: 'SYMPTOM_UI_OVERLAP_OR_SELECT',
      keywords: ['đè chữ', 'dropdown', 'select', 'khó nhìn', 'màu chữ', 'nền trắng', 'tràn viền'],
      title: 'Thanh công cụ bị chật hẹp hoặc danh sách chọn (Dropdown) khó đọc',
      probableCauses: [
        'Khung trình duyệt thu hẹp khiến tiêu đề dài chèn ép sang cụm thống kê từ.',
        'Danh sách thả xuống kế thừa bảng màu mặc định sáng của hệ điều hành trên nền tối.'
      ],
      quickSteps: [
        'Rút gọn các thanh phụ bằng nút Thu gọn trong Tab 5 / Tab 6 hoặc nhấn nút Mở rộng ở thanh tiêu đề.',
        'Nếu vẫn thấy chữ chèn ép trên độ phân giải màn hình riêng, hãy gửi kèm kích thước màn hình qua ô Report Bug.'
      ]
    },
    {
      id: 'SYMPTOM_STORY_BIBLE_LAG',
      keywords: ['story bible', 'quên', 'notebooklm', 'nhân vật', 'ai biết gì', 'phục bút'],
      title: 'Story Bible thiếu chi tiết khi truyện quá dài hoặc cần đối chiếu hàng trăm chương',
      probableCauses: [
        'Bản thảo đã vượt ngưỡng ngữ cảnh ngắn hạn của mô hình thông thường hoặc chưa chốt duyệt các chương mới.',
        'Tác giả chưa đồng bộ kết quả phân tích từ NotebookLM vào Khung Story Bible Chính Thức.'
      ],
      quickSteps: [
        'Vào Tab 1 bấm Duyệt & Chốt Bản Thảo cho tất cả chương hoàn thiện để kích hoạt trích xuất tự động.',
        'Hoặc xuất toàn bộ bản thảo PDF tại Tab 4 -> tải lên NotebookLM -> dán kết quả vào Ô 2 Nội dung Story Bible Chính Thức.'
      ]
    },
    {
      id: 'SYMPTOM_AI_MARKDOWN_SYMBOLS',
      keywords: ['**', '###', 'markdown', 'ký hiệu', 'sao', 'gạch ngang', 'đầu ra ai'],
      title: 'Đầu ra AI có ký hiệu định dạng lạ hoặc thiếu mạch cốt truyện',
      probableCauses: [
        'Chưa lập dàn ý ở Chế độ 2 trước khi viết ở Chế độ 1 khiến AI tự suy diễn tua nhanh.',
        'Phản hồi AI chèn các dấu trang trí thô cần bộ lọc gọt sạch.'
      ],
      quickSteps: [
        'Phát triển diễn biến từng cảnh ở Chế độ 2 trước, sau đó chuyển sang Chế độ 1 để Prompt Tổng tự động lồng ghép.',
        'Bộ lọc tự động trên toàn Studio sẽ bóc tách ký hiệu Markdown thừa trước khi nạp vào Tab 3 và Chat Viên Bi Số 8.'
      ]
    }
  ]);

  class LocalAutoTriageInspector {
    constructor(collector, outboxVault) {
      this.collector = collector;
      this.outbox = outboxVault;
    }

    runComprehensiveLocalHealthCheck() {
      const checks = [];
      const diag = this.collector.collectSafeDiagnostics(true);

      // 1. Kiểm tra tải đầy đủ các module trong window.NoirStudio
      const regCount = NS.registry ? Object.keys(NS.registry).length : 0;
      checks.push({
        id: 'CHECK_MODULES_LOADED',
        label: 'Kiểm tra hệ sinh thái module Studio',
        status: regCount >= 30 ? 'PASS' : 'WARN',
        detail: `Đã nạp ${regCount} module đang hoạt động đồng bộ.`
      });

      // 2. Kiểm tra bộ nhớ lưu trữ trình duyệt (localStorage + IndexedDB)
      let lsAvailable = false;
      let usedBytes = 0;
      try {
        const testKey = '__mod34_ls_probe__';
        localStorage.setItem(testKey, '1');
        localStorage.removeItem(testKey);
        lsAvailable = true;
        for (let i = 0; i < localStorage.length; i += 1) {
          const k = localStorage.key(i) || '';
          const v = localStorage.getItem(k) || '';
          usedBytes += (k.length + v.length) * 2;
        }
      } catch (_) {}
      checks.push({
        id: 'CHECK_BROWSER_STORAGE',
        label: 'Kiểm tra kho lưu trữ cục bộ (Tầng 1 & Tầng 2)',
        status: lsAvailable && typeof indexedDB !== 'undefined' ? 'PASS' : 'WARN',
        detail: lsAvailable
          ? `LocalStorage sẵn sàng (đang dùng ~${Math.round(usedBytes / 1024)} KB) & IndexedDB khả dụng.`
          : 'Bộ nhớ cục bộ bị giới hạn bởi chế độ ẩn danh hoặc chính sách trình duyệt.'
      });

      // 3. Kiểm tra trạng thái Zero-Reload Shield
      const shield = typeof window !== 'undefined' ? window.__NOIR_ZERO_RELOAD_SHIELD__ : null;
      checks.push({
        id: 'CHECK_ZERO_RELOAD_SHIELD',
        label: 'Kiểm tra Khiên Chống Tải Lại Trang',
        status: shield && shield.active ? 'PASS' : 'WARN',
        detail: shield
          ? `Đang kích hoạt · Đã chặn ${shield.blockedReloadFrames || 0} tín hiệu tự reload không mong muốn.`
          : 'Chưa phát hiện cờ bảo vệ WebSocket toàn cục.'
      });

      // 4. Kiểm tra trạng thái API Key & Bộ chọn thư mục
      const hasKey =
        typeof NS.geminiRouter?.hasValidStoredKey === 'function'
          ? NS.geminiRouter.hasValidStoredKey()
          : Boolean(NS.geminiRouter?.getPrimaryApiKey?.());
      const hasDirApi = typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
      checks.push({
        id: 'CHECK_CONNECTION_READINESS',
        label: 'Kiểm tra kết nối Gemini API & File System API',
        status: hasKey ? 'PASS' : 'WARN',
        detail: `API Key: ${hasKey ? 'Đã cấu hình' : 'Chưa phát hiện key'} · Bộ chọn thư mục gốc: ${
          hasDirApi ? 'Trình duyệt hỗ trợ đầy đủ' : 'Chế độ Web/Mobile dự phòng'
        }.`
      });

      // 5. Kiểm tra phần tử giao diện bị trùng ID (DOM Integrity)
      let duplicateIdsCount = 0;
      if (typeof document !== 'undefined') {
        const seen = new Set();
        document.querySelectorAll('[id]').forEach((el) => {
          const id = el.id;
          if (seen.has(id)) duplicateIdsCount += 1;
          else seen.add(id);
        });
      }
      checks.push({
        id: 'CHECK_DOM_UNIQUE_IDS',
        label: 'Kiểm tra tính duy nhất của mã định danh giao diện (DOM IDs)',
        status: duplicateIdsCount === 0 ? 'PASS' : 'FAIL',
        detail:
          duplicateIdsCount === 0
            ? 'Không có phần tử DOM nào trùng ID gây xung đột sự kiện.'
            : `Phát hiện ${duplicateIdsCount} phần tử bị trùng ID trên trang.`
      });

      // 6. Kiểm tra đồng bộ bộ lọc chương Tab 2
      const filterBtns =
        typeof document !== 'undefined'
          ? document.querySelectorAll('.chapter-filter-btn').length
          : 0;
      checks.push({
        id: 'CHECK_CHAPTER_FILTERS',
        label: 'Kiểm tra nút lọc trạng thái chương Tab 2 (Tất cả / Nháp / Đã duyệt)',
        status: filterBtns >= 3 ? 'PASS' : 'WARN',
        detail: `Tìm thấy ${filterBtns} nút lọc trạng thái chương đang gắn trên giao diện.`
      });

      const passCount = checks.filter((c) => c.status === 'PASS').length;
      return {
        checkedAt: Date.now(),
        scorePercent: Math.round((passCount / checks.length) * 100),
        passCount,
        totalChecks: checks.length,
        diagnostics: diag,
        checks
      };
    }

    suggestSymptomSolutions(queryText) {
      const q = String(queryText || '').trim().toLowerCase();
      if (!q) return SYMPTOM_RESOLUTION_MATRIX.slice(0, 3);
      const scored = SYMPTOM_RESOLUTION_MATRIX.map((entry) => {
        let hits = 0;
        for (const kw of entry.keywords) {
          if (q.includes(kw)) hits += 2;
        }
        if (entry.title.toLowerCase().includes(q)) hits += 3;
        return { entry, hits };
      }).sort((a, b) => b.hits - a.hits);

      const matches = scored.filter((s) => s.hits > 0).map((s) => s.entry);
      return matches.length > 0 ? matches : SYMPTOM_RESOLUTION_MATRIX.slice(0, 2);
    }
  }

  class BugReportArchiveExporter {
    constructor(transportClient) {
      this.transport = transportClient;
    }

    buildCsvArchive(records = []) {
      const csvEscape = (cell) => {
        const s = String(cell ?? '').replace(/"/g, '""');
        return `"${s}"`;
      };
      const header = [
        'MaBienNhan',
        'ThoiGian',
        'MucDo',
        'ViTriLoi',
        'MoTaLoi',
        'BieuHienTrucQuan',
        'TrangThaiGui',
        'ManHinh'
      ].join(',');

      const rows = (Array.isArray(records) ? records : []).map((r) =>
        [
          csvEscape(r.id),
          csvEscape(new Date(r.createdAt || Date.now()).toISOString()),
          csvEscape(r.severityCode),
          csvEscape(r.whereLabel),
          csvEscape(r.bugWhat),
          csvEscape(r.bugVisual),
          csvEscape(r.deliveryLabel),
          csvEscape(r.diagnostics?.viewport || '')
        ].join(',')
      );
      return `\uFEFF${[header, ...rows].join('\n')}`;
    }

    buildPlainTextDigest(records = []) {
      const list = Array.isArray(records) ? records : [];
      if (list.length === 0) {
        return 'Chưa có báo lỗi nào được ghi nhận trong hộp chờ.';
      }
      return list
        .map((r, idx) =>
          [
            `================================================================`,
            `BÁO LỖI #${idx + 1}`,
            this.transport.buildStructuredReportPlainText(r)
          ].join('\n')
        )
        .join('\n\n');
    }

    triggerFileDownload(filename, contentStr, mimeType) {
      if (typeof document === 'undefined' || typeof Blob === 'undefined') return false;
      try {
        const blob = new Blob([contentStr], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1200);
        return true;
      } catch (_) {
        return false;
      }
    }
  }

  class OutboxFilterAndAnalyticsEngine {
    filterRecords(records = [], options = {}) {
      const list = Array.isArray(records) ? records : [];
      const severity = String(options.severity || 'ALL').toUpperCase();
      const query = String(options.query || '').trim().toLowerCase();

      return list.filter((rec) => {
        if (severity !== 'ALL' && rec.severityCode !== severity) {
          return false;
        }
        if (query) {
          const hay = `${rec.id || ''} ${rec.whereLabel || ''} ${rec.bugWhat || ''} ${
            rec.bugVisual || ''
          }`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      });
    }

    computeOutboxAnalytics(records = []) {
      const list = Array.isArray(records) ? records : [];
      const bySeverity = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
      const byLocation = {};
      let deliveredCloudCount = 0;

      for (const r of list) {
        if (bySeverity[r.severityCode] !== undefined) {
          bySeverity[r.severityCode] += 1;
        }
        const loc = r.locationId || 'OTHER_AREA';
        byLocation[loc] = (byLocation[loc] || 0) + 1;
        if (r.deliveredToCloud) deliveredCloudCount += 1;
      }

      const sortedLocations = Object.entries(byLocation)
        .sort((a, b) => b[1] - a[1])
        .map(([id, count]) => ({
          id,
          label:
            BUG_LOCATION_CATALOG.find((x) => x.id === id)?.shortTag || 'Khu vực khác',
          count
        }));

      return {
        total: list.length,
        deliveredCloudCount,
        localPendingCount: Math.max(0, list.length - deliveredCloudCount),
        bySeverity,
        topLocations: sortedLocations
      };
    }
  }

  // Gắn bổ sung bộ tự chẩn đoán, phân tích & xuất báo lỗi vào BugReportStudioController
  BugReportStudioController.prototype.attachExtendedToolkits = function () {
    if (!this.triageInspector) {
      this.triageInspector = new LocalAutoTriageInspector(this.collector, this.outbox);
    }
    if (!this.archiveExporter) {
      this.archiveExporter = new BugReportArchiveExporter(this.transport);
    }
    if (!this.outboxAnalytics) {
      this.outboxAnalytics = new OutboxFilterAndAnalyticsEngine();
    }
  };

  const prevMountCard = BugReportStudioController.prototype.mountTab6Card;
  BugReportStudioController.prototype.mountTab6Card = function () {
    this.attachExtendedToolkits();
    prevMountCard.call(this);

    const outboxList = document.getElementById('mod34-outbox-list');
    const outboxParent = outboxList?.parentElement;
    if (outboxParent && !document.getElementById('mod34-triage-toolbar')) {
      const toolbar = document.createElement('div');
      toolbar.id = 'mod34-triage-toolbar';
      toolbar.className = 'flex flex-wrap items-center justify-between gap-2 pb-1';
      toolbar.innerHTML = `
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" id="btn-mod34-run-local-triage" class="px-2.5 py-1 rounded-lg bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-500/40 text-indigo-200 font-bold text-[10px] transition">
            🔍 Tự Chẩn Đoán Máy
          </button>
          <button type="button" id="btn-mod34-export-csv" class="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-[10px] transition">
            📊 Xuất .CSV
          </button>
          <button type="button" id="btn-mod34-export-txt" class="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-[10px] transition">
            📄 Xuất .TXT
          </button>
          <button type="button" id="btn-mod34-clear-outbox" class="px-2.5 py-1 rounded-lg hover:bg-rose-500/20 text-rose-300 font-bold text-[10px] transition">
            🧹 Dọn lịch sử
          </button>
        </div>
        <div id="mod34-triage-result-pill" class="text-[10px] text-zinc-400"></div>
      `;
      outboxParent.insertBefore(toolbar, outboxList);

      document
        .getElementById('btn-mod34-run-local-triage')
        ?.addEventListener('click', () => {
          const res = this.triageInspector.runComprehensiveLocalHealthCheck();
          const pill = document.getElementById('mod34-triage-result-pill');
          if (pill) {
            pill.innerHTML = `<span class="font-bold ${
              res.scorePercent >= 85 ? 'text-emerald-300' : 'text-amber-300'
            }">Sức khỏe kiểm tra tại chỗ: ${res.passCount}/${res.totalChecks} đạt (${res.scorePercent}%)</span>`;
          }
          NS.uiUtils?.showToast?.(
            `🔍 Kiểm tra tại chỗ hoàn tất: ${res.passCount}/${res.totalChecks} hạng mục đạt chuẩn!`,
            res.scorePercent >= 85 ? 'success' : 'info',
            3600
          );
        });

      document.getElementById('btn-mod34-export-csv')?.addEventListener('click', () => {
        const csv = this.archiveExporter.buildCsvArchive(this.outbox.records);
        if (
          this.archiveExporter.triggerFileDownload(
            `bao-loi-bi-novel-${Date.now()}.csv`,
            csv,
            'text/csv;charset=utf-8'
          )
        ) {
          NS.uiUtils?.showToast?.('📊 Đã tải xuống bảng biên nhận lỗi (.CSV)!', 'success');
        }
      });

      document.getElementById('btn-mod34-export-txt')?.addEventListener('click', () => {
        const txt = this.archiveExporter.buildPlainTextDigest(this.outbox.records);
        if (
          this.archiveExporter.triggerFileDownload(
            `bao-loi-bi-novel-${Date.now()}.txt`,
            txt,
            'text/plain;charset=utf-8'
          )
        ) {
          NS.uiUtils?.showToast?.('📄 Đã tải xuống bản tổng hợp báo lỗi (.TXT)!', 'success');
        }
      });

      document.getElementById('btn-mod34-clear-outbox')?.addEventListener('click', async () => {
        if (this.outbox.records.length === 0) return;
        await this.outbox.clearAllRecords();
        this.renderOutboxList();
        NS.uiUtils?.showToast?.('🧹 Đã dọn sạch danh sách biên nhận cũ trên máy.', 'info');
      });
    }

    if (outboxParent && !document.getElementById('mod34-symptom-helper-box')) {
      const helperBox = document.createElement('div');
      helperBox.id = 'mod34-symptom-helper-box';
      helperBox.className =
        'mt-2 p-3 rounded-xl border border-zinc-800 bg-zinc-950/85 space-y-2 text-[11px]';
      helperBox.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-bold text-indigo-300">🩺 Gợi Ý Tự Kiểm Tra Nhanh Theo Triệu Chứng:</span>
          <input
            id="mod34-symptom-search-input"
            type="text"
            placeholder="Gõ từ khóa (API, thư mục, đè chữ, reload, markdown)..."
            class="w-full sm:w-64 px-2.5 py-1 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-100 text-[11px] select-text focus:outline-none focus:border-indigo-400"
          />
        </div>
        <div id="mod34-symptom-suggestions-list" class="space-y-1.5"></div>
      `;
      outboxParent.appendChild(helperBox);

      const renderSuggestions = (query) => {
        const listEl = document.getElementById('mod34-symptom-suggestions-list');
        if (!listEl) return;
        const esc = (v) => this.secHelper.escapeHtmlSafe(v);
        const matches = this.triageInspector.suggestSymptomSolutions(query);
        listEl.innerHTML = matches
          .map(
            (m) => `
              <div class="p-2 rounded-lg border border-zinc-800/80 bg-zinc-900/70 space-y-1">
                <div class="font-bold text-zinc-100">${esc(m.title)}</div>
                <ul class="list-disc pl-4 text-zinc-400 space-y-0.5">
                  ${m.quickSteps.map((st) => `<li>${esc(st)}</li>`).join('')}
                </ul>
              </div>
            `
          )
          .join('');
      };

      renderSuggestions('');
      document
        .getElementById('mod34-symptom-search-input')
        ?.addEventListener('input', (e) => renderSuggestions(e?.target?.value || ''));
    }
  };

  class BugReportQuickActionDispatcher {
    constructor(controller) {
      this.controller = controller;
    }

    openPreFilledForArea(locationId, bugSummaryHint = '') {
      this.controller.setExpanded(true);
      const locSel = document.getElementById('mod34-select-bug-location');
      if (locSel && BUG_LOCATION_CATALOG.some((x) => x.id === locationId)) {
        locSel.value = locationId;
      }
      const whatBox = document.getElementById('mod34-textarea-bug-what');
      if (whatBox && bugSummaryHint && !whatBox.value.trim()) {
        whatBox.value = bugSummaryHint;
        this.controller.updateWhatCounterUI();
      }
      document.getElementById('tab6-bug-report-card-root')?.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });
      whatBox?.focus();
    }

    getOutboxDigestStats() {
      this.controller.attachExtendedToolkits();
      return this.controller.outboxAnalytics.computeOutboxAnalytics(
        this.controller.outbox.records
      );
    }

    getDiagnosticChecksSummary() {
      this.controller.attachExtendedToolkits();
      return this.controller.triageInspector.runComprehensiveLocalHealthCheck();
    }

    findSolutionsForQuery(queryText) {
      this.controller.attachExtendedToolkits();
      return this.controller.triageInspector.suggestSymptomSolutions(queryText);
    }
  }

  // ==========================================================================
  // 15. BỘ ĐIỀU KHIỂN THÔNG BÁO TOÀN WEB & KHÓA BẢO TRÌ TỪ GOOGLE SHEET `Thong_Bao`
  // ==========================================================================
  class RemoteMaintenanceNoticeController {
    constructor(controller) {
      this.controller = controller;
      this.spreadsheetId = MOD34_CONSTANTS.DEFAULT_SPREADSHEET_ID || '1fguHshTs33nOhw2nPUmm0V6lUnrY-AYDUTuSD01iNMM';
      this.sheetName = 'Thong_Bao';
      this.dismissStorageKey = 'ns_dismissed_notice_id';
      this.translationCacheStorageKey = 'ns_remote_notice_i18n_cache_v1';
      this._translationInFlight = new Map();
      this.overlayId = 'ns-remote-system-notice-overlay';
      this.pollIntervalMs = 30 * 1000;
      this.pollTimer = null;
      this.scheduledStartTimer = null;
      this.countdownTimer = null;
      this.lastPayload = null;
      this.pendingDeferredPayload = null;
      this.serverClockOffsetMs = 0;
      this.isChecking = false;
      this._boundEvents = false;
    }

    isEntryGateBlockingPopup() {
      if (typeof document === 'undefined') return false;
      const gate = document.getElementById('app-entry-connection-gate');
      if (!gate) return false;
      if (gate.classList.contains('hidden')) return false;
      try {
        if (typeof global.getComputedStyle === 'function' && global.getComputedStyle(gate).display === 'none') {
          return false;
        }
      } catch (_e) {}
      return true;
    }

    buildDismissSignature(data) {
      const id = String(data?.id || 'TB_01').trim();
      const mode = String(data?.mode || '').trim();
      const startTs = data?.startTimestamp ? String(data.startTimestamp) : '';
      const endTs = data?.endTimestamp ? String(data.endTimestamp) : '';
      const title = String(data?.title || '').trim().slice(0, 60);
      const msg = String(data?.message || '').trim().slice(0, 80);
      return `${id}|${mode}|${startTs}|${endTs}|${title}|${msg}`;
    }

    pad2(n) {
      return String(Math.max(0, Math.floor(Number(n) || 0))).padStart(2, '0');
    }

    parseVnDateTime(rawVal) {
      if (!rawVal) return null;
      if (rawVal instanceof Date && !Number.isNaN(rawVal.getTime())) {
        return rawVal.getTime();
      }
      const str = String(rawVal || '').trim();
      if (!str) return null;

      // Hỗ trợ định dạng Google Visualization Date(YYYY,M,D,H,m,s)
      const gvizMatch = str.match(/^Date\(\s*(\d{4})\s*,\s*(\d{1,2})\s*,\s*(\d{1,2})(?:\s*,\s*(\d{1,2})\s*,\s*(\d{1,2})(?:\s*,\s*(\d{1,2}))?)?\s*\)$/i);
      if (gvizMatch) {
        const yyyy = Number(gvizMatch[1]);
        const mm = this.pad2(Number(gvizMatch[2]) + 1);
        const dd = this.pad2(Number(gvizMatch[3]));
        const hh = this.pad2(Number(gvizMatch[4] || 0));
        const mi = this.pad2(Number(gvizMatch[5] || 0));
        const ss = this.pad2(Number(gvizMatch[6] || 0));
        const isoGviz = `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}+07:00`;
        const tsGviz = new Date(isoGviz).getTime();
        return Number.isNaN(tsGviz) ? null : tsGviz;
      }

      // Hỗ trợ định dạng chuẩn Việt Nam: DD/MM/YYYY HH:mm[:ss] hoặc DD-MM-YYYY HH:mm
      const m = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/);
      if (m) {
        const dd = this.pad2(m[1]);
        const mm = this.pad2(m[2]);
        const yyyy = m[3];
        const hh = this.pad2(m[4] || 0);
        const mi = this.pad2(m[5] || 0);
        const ss = this.pad2(m[6] || 0);
        const isoStr = `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}+07:00`;
        const ts = new Date(isoStr).getTime();
        return Number.isNaN(ts) ? null : ts;
      }

      const fallbackTs = new Date(str).getTime();
      return Number.isNaN(fallbackTs) ? null : fallbackTs;
    }

    evaluateRawNoticeRow(rowValues, serverNow = Date.now()) {
      if (!Array.isArray(rowValues) || rowValues.length < 2) {
        return { ok: true, active: false };
      }
      const normToken = (v) =>
        String(v ?? '')
          .trim()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[đĐ]/g, 'D')
          .toUpperCase()
          .replace(/\s+/g, '_');
      const id = String(rowValues[0] ?? '').trim() || 'TB_01';
      const mode = normToken(rowValues[1]);
      const startRaw = rowValues[2];
      const endRaw = rowValues[3];
      const title = String(rowValues[4] ?? '').trim() || 'Thông báo hệ thống';
      const message = String(rowValues[5] ?? '').trim();
      const lockRaw = normToken(rowValues[6]);
      const lockScreen = lockRaw === 'CO' || lockRaw === 'TRUE' || lockRaw === '1' || lockRaw === 'YES';

      const startTs = this.parseVnDateTime(startRaw);
      const endTs = this.parseVnDateTime(endRaw);
      const now = Number(serverNow) || Date.now();

      let isActive = false;
      if (mode === 'TAT' || mode === 'OFF' || !mode) {
        isActive = false;
      } else if (mode === 'BAT_NGAY' || mode === 'BAT' || mode === 'ON' || mode === 'HOAT_DONG' || mode === 'ACTIVE') {
        isActive = true;
      } else if (mode === 'HEN_GIO') {
        if (startTs && endTs) {
          isActive = now >= startTs && now <= endTs;
        } else if (startTs && !endTs) {
          isActive = now >= startTs;
        } else if (!startTs && endTs) {
          isActive = now <= endTs;
        }
      }

      const isManualAlwaysOn =
        mode === 'BAT_NGAY' || mode === 'BAT' || mode === 'ON' || mode === 'HOAT_DONG' || mode === 'ACTIVE';
      const effectiveEndTs = isManualAlwaysOn && endTs && endTs <= now ? null : endTs;

      return {
        ok: true,
        active: isActive,
        id,
        mode,
        title,
        message,
        lockScreen,
        startTimestamp: startTs,
        endTimestamp: effectiveEndTs,
        serverNow: now
      };
    }

    async fetchFromAppsScriptWebApp() {
      const baseUrl = String(
        this.controller?.config?.webAppUrl || MOD34_CONSTANTS.DEFAULT_APPS_SCRIPT_WEBAPP_URL || ''
      ).trim();
      if (!baseUrl || typeof fetch !== 'function') return null;

      const sep = baseUrl.includes('?') ? '&' : '?';
      const url = `${baseUrl}${sep}action=get_notice&t=${Date.now()}`;
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const tid = ctrl ? setTimeout(() => ctrl.abort(), 7500) : null;
      try {
        const res = await fetch(url, {
          method: 'GET',
          cache: 'no-store',
          signal: ctrl ? ctrl.signal : undefined
        });
        if (!res.ok) return null;
        const text = await res.text();
        if (!text || !text.trim().startsWith('{')) return null;
        const json = JSON.parse(text);
        if (json && typeof json.active === 'boolean') {
          return json;
        }
        return null;
      } catch (_err) {
        return null;
      } finally {
        if (tid) clearTimeout(tid);
      }
    }

    async fetchFromGoogleSheetGvizFallback() {
      if (typeof fetch !== 'function') return null;
      const gvizUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
        this.spreadsheetId
      )}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(this.sheetName)}&_t=${Date.now()}`;
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const tid = ctrl ? setTimeout(() => ctrl.abort(), 7500) : null;
      try {
        const res = await fetch(gvizUrl, {
          method: 'GET',
          cache: 'no-store',
          signal: ctrl ? ctrl.signal : undefined
        });
        if (!res.ok) return null;
        const rawText = await res.text();
        const startIdx = rawText.indexOf('{');
        const endIdx = rawText.lastIndexOf('}');
        if (startIdx < 0 || endIdx <= startIdx) return null;
        const parsed = JSON.parse(rawText.slice(startIdx, endIdx + 1));
        const rows = parsed?.table?.rows;
        if (!Array.isArray(rows) || rows.length === 0) {
          return { ok: true, active: false };
        }
        // Quét TOÀN BỘ các dòng thông báo (không dừng ở dòng 1) để chọn thông báo đầu tiên đang active
        const nowMs = Date.now();
        let nextStartTimestamp = null;
        for (let i = 0; i < rows.length; i += 1) {
          const c = rows[i]?.c;
          if (!Array.isArray(c)) continue;
          const firstCell = String(c[0]?.f ?? c[0]?.v ?? '').trim();
          const secondCell = String(c[1]?.f ?? c[1]?.v ?? '').trim().toUpperCase();
          if (firstCell.toLowerCase() === 'ma_tb' || secondCell === 'CHE_DO') continue;
          if (!firstCell && !secondCell) continue;
          const rowCells = c.map((cell) => {
            if (!cell) return '';
            // Ưu tiên raw v dạng "Date(...)" nếu f bị rỗng, hoặc dùng f nếu có dạng dd/MM/yyyy HH:mm:ss
            return cell.f !== undefined && cell.f !== null && String(cell.f).trim() !== ''
              ? String(cell.f)
              : String(cell.v ?? '');
          });
          const evaluated = this.evaluateRawNoticeRow(rowCells, nowMs);
          if (evaluated && evaluated.active) {
            return evaluated;
          }
          if (
            evaluated &&
            evaluated.mode === 'HEN_GIO' &&
            evaluated.startTimestamp &&
            evaluated.startTimestamp > nowMs &&
            (!nextStartTimestamp || evaluated.startTimestamp < nextStartTimestamp)
          ) {
            nextStartTimestamp = evaluated.startTimestamp;
          }
        }
        return { ok: true, active: false, nextStartTimestamp };
      } catch (_err) {
        return null;
      } finally {
        if (tid) clearTimeout(tid);
      }
    }

    getActiveNoticeLang() {
      const raw =
        (NS.i18n && typeof NS.i18n.getActiveLang === 'function' && NS.i18n.getActiveLang()) ||
        (NS.i18n && typeof NS.i18n.getLanguage === 'function' && NS.i18n.getLanguage()) ||
        'vi';
      return String(raw || 'vi').trim();
    }

    _readTranslationCacheMap() {
      try {
        const raw = localStorage.getItem(this.translationCacheStorageKey);
        const parsed = raw ? JSON.parse(raw) : null;
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch (_e) {
        return {};
      }
    }

    _writeTranslationCacheEntry(cacheKey, translatedText) {
      if (!cacheKey || !translatedText) return;
      try {
        const map = this._readTranslationCacheMap();
        map[cacheKey] = translatedText;
        const keys = Object.keys(map);
        if (keys.length > 60) {
          keys.slice(0, keys.length - 60).forEach((k) => delete map[k]);
        }
        localStorage.setItem(this.translationCacheStorageKey, JSON.stringify(map));
      } catch (_e) {}
    }

    resolveStaticOrCachedNoticeText(rawText, lang) {
      const str = String(rawText || '').trim();
      if (!str || !lang || lang === 'vi') return { text: str, needsAsyncApi: false };
      if (NS.i18n && typeof NS.i18n.translateText === 'function') {
        const dictHit = NS.i18n.translateText(str);
        if (dictHit && dictHit !== str) {
          return { text: dictHit, needsAsyncApi: false };
        }
      }
      const cacheKey = `${lang}|${str}`;
      const cacheMap = this._readTranslationCacheMap();
      if (typeof cacheMap[cacheKey] === 'string' && cacheMap[cacheKey].trim()) {
        return { text: cacheMap[cacheKey].trim(), needsAsyncApi: false };
      }
      return { text: str, needsAsyncApi: true };
    }

    async fetchSingleTranslationFast(rawText, targetLang) {
      const str = String(rawText || '').trim();
      if (!str || !targetLang || targetLang === 'vi') return str;
      const local = this.resolveStaticOrCachedNoticeText(str, targetLang);
      if (!local.needsAsyncApi) return local.text;

      if (typeof fetch !== 'function' || (typeof navigator !== 'undefined' && (navigator.onLine === false || navigator.webdriver))) {
        return str;
      }

      const tlMap = {
        en: 'en',
        'zh-CN': 'zh-CN',
        'zh-TW': 'zh-TW',
        ko: 'ko',
        ja: 'ja'
      };
      const tlCode = tlMap[targetLang] || targetLang;
      const cacheKey = `${targetLang}|${str}`;
      if (this._translationInFlight.has(cacheKey)) {
        return this._translationInFlight.get(cacheKey);
      }

      const p = (async () => {
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        const tid = ctrl ? setTimeout(() => ctrl.abort(), 1800) : null;
        try {
          const apiUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=vi&tl=${encodeURIComponent(
            tlCode
          )}&dt=t&q=${encodeURIComponent(str)}`;
          const res = await fetch(apiUrl, {
            method: 'GET',
            cache: 'force-cache',
            signal: ctrl ? ctrl.signal : undefined
          });
          if (!res.ok) return str;
          const json = await res.json();
          if (Array.isArray(json) && Array.isArray(json[0])) {
            const joined = json[0].map((seg) => (Array.isArray(seg) ? String(seg[0] || '') : '')).join('').trim();
            if (joined) {
              this._writeTranslationCacheEntry(cacheKey, joined);
              return joined;
            }
          }
          return str;
        } catch (_err) {
          return str;
        } finally {
          if (tid) clearTimeout(tid);
          this._translationInFlight.delete(cacheKey);
        }
      })();

      this._translationInFlight.set(cacheKey, p);
      return p;
    }

    async prewarmNoticeTranslations(payload, targetLang) {
      if (!payload || !payload.active) return;
      const lang = targetLang || this.getActiveNoticeLang();
      if (!lang || lang === 'vi') return;
      const titleRaw = String(payload.title || '').trim();
      const msgRaw = String(payload.message || '').trim();
      await Promise.all([
        this.fetchSingleTranslationFast(titleRaw, lang),
        this.fetchSingleTranslationFast(msgRaw, lang)
      ]);
    }

    async checkRemoteNoticeNow(force = false) {
      if (this.isChecking && !force) return this.lastPayload;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return null;
      }
      this.isChecking = true;
      try {
        // Ưu tiên GViz trực tiếp từ Google Sheet (nhanh ~300ms, hỗ trợ CORS sạch không bắn lỗi Console)
        const gvizData = await this.fetchFromGoogleSheetGvizFallback().catch(() => null);
        let data = gvizData && typeof gvizData.active === 'boolean' ? gvizData : null;
        if (!data) {
          const scriptData = await this.fetchFromAppsScriptWebApp().catch(() => null);
          if (scriptData && typeof scriptData.active === 'boolean') {
            data = scriptData;
          }
        }
        if (data && typeof data.active === 'boolean') {
          this.applyNoticePayload(data);
          return data;
        }
        return null;
      } catch (_err) {
        return null;
      } finally {
        this.isChecking = false;
      }
    }

    clearCountdownTimer() {
      if (this.countdownTimer) {
        clearInterval(this.countdownTimer);
        this.countdownTimer = null;
      }
    }

    removeNoticeOverlay() {
      this.clearCountdownTimer();
      if (typeof document === 'undefined') return;
      const existing = document.getElementById(this.overlayId);
      if (existing) {
        existing.remove();
      }
      if (document.body?.dataset?.nsMaintenanceLocked) {
        delete document.body.dataset.nsMaintenanceLocked;
      }
    }

    formatRemainingHhMmSs(msRemaining) {
      const totalSec = Math.max(0, Math.floor(msRemaining / 1000));
      const h = Math.floor(totalSec / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      return `${this.pad2(h)}:${this.pad2(m)}:${this.pad2(s)}`;
    }

    scheduleUpcomingStartCheck(nextStartTimestamp) {
      if (this.scheduledStartTimer) {
        clearTimeout(this.scheduledStartTimer);
        this.scheduledStartTimer = null;
      }
      if (!nextStartTimestamp || !Number.isFinite(Number(nextStartTimestamp))) return;
      const delayMs = Number(nextStartTimestamp) - Date.now();
      // Hẹn giờ chính xác nếu thông báo sắp kích hoạt trong vòng 6 giờ tới
      if (delayMs > 0 && delayMs <= 6 * 3600 * 1000) {
        this.scheduledStartTimer = setTimeout(() => {
          this.scheduledStartTimer = null;
          this.checkRemoteNoticeNow(true);
        }, Math.max(500, delayMs + 400));
      }
    }

    flushDeferredNoticeOrRecheck() {
      if (this.isEntryGateBlockingPopup()) return;
      if (this.pendingDeferredPayload && this.pendingDeferredPayload.active) {
        const pending = this.pendingDeferredPayload;
        this.pendingDeferredPayload = null;
        this.applyNoticePayload(pending);
      }
      this.checkRemoteNoticeNow(true);
    }

    applyNoticePayload(data) {
      if (!data || typeof data !== 'object') return;
      this.lastPayload = data;

      // Kịch bản 1: active === false -> đóng ngay pop-up và mở khóa màn hình mà không reload trang
      if (!data.active) {
        this.pendingDeferredPayload = null;
        this.removeNoticeOverlay();
        if (data.nextStartTimestamp) {
          this.scheduleUpcomingStartCheck(data.nextStartTimestamp);
        }
        return;
      }

      const noticeId = String(data.id || 'TB_01').trim();
      const isLockScreen = Boolean(data.lockScreen);
      const dismissSig = this.buildDismissSignature(data);

      // Kịch bản 2: Thông báo thường -> chỉ hiển thị SAU KHI người dùng đã vượt qua Cổng Kết Nối (Guest Mode hoặc Đăng nhập)
      if (!isLockScreen && this.isEntryGateBlockingPopup()) {
        this.pendingDeferredPayload = data;
        // Dịch trước ngay khi đang ở Cổng Kết Nối để vừa vào trong là pop-up hiện đúng ngôn ngữ tức thì!
        const curLang = this.getActiveNoticeLang();
        if (curLang && curLang !== 'vi') {
          this.prewarmNoticeTranslations(data, curLang).catch(() => {});
        }
        return;
      }
      this.pendingDeferredPayload = null;

      // Kịch bản 3: Thông báo thường (lockScreen === false) -> kiểm tra chữ ký thông báo (mã + giờ + nội dung)
      if (!isLockScreen) {
        try {
          const dismissedVal = localStorage.getItem(this.dismissStorageKey);
          if (dismissedVal && (dismissedVal === dismissSig || (dismissedVal === noticeId && !data.startTimestamp && !data.endTimestamp))) {
            this.removeNoticeOverlay();
            return;
          }
        } catch (_e) {}
      }

      const serverNow = Number(data.serverNow) || Date.now();
      this.serverClockOffsetMs = serverNow - Date.now();
      this.renderNoticeOverlay({
        id: noticeId,
        dismissSignature: dismissSig,
        title: String(data.title || 'Thông báo hệ thống').trim(),
        message: String(data.message || '').trim(),
        lockScreen: isLockScreen,
        startTimestamp: Number(data.startTimestamp) || null,
        endTimestamp: Number(data.endTimestamp) || null
      });
    }

    renderNoticeOverlay(spec) {
      if (typeof document === 'undefined' || !document.body) return;
      const activeLang = this.getActiveNoticeLang();
      const titleResolved = this.resolveStaticOrCachedNoticeText(spec.title, activeLang);
      const msgResolved = this.resolveStaticOrCachedNoticeText(spec.message, activeLang);
      const renderKey = `${spec.dismissSignature || spec.id}|${Boolean(spec.lockScreen)}|${activeLang}|${titleResolved.text.slice(0, 24)}`;
      let overlay = document.getElementById(this.overlayId);
      if (overlay && overlay.dataset.renderKey === renderKey) {
        return;
      }
      this.clearCountdownTimer();

      const esc = (s) =>
        this.controller?.secHelper?.escapeHtmlSafe
          ? this.controller.secHelper.escapeHtmlSafe(s)
          : String(s ?? '')
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;');
      const tr = (s) =>
        NS.i18n && typeof NS.i18n.translateText === 'function'
          ? NS.i18n.translateText(String(s || ''))
          : String(s || '');

      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = this.overlayId;
        document.body.appendChild(overlay);
      }
      overlay.dataset.renderKey = renderKey;

      const isLocked = Boolean(spec.lockScreen);
      if (isLocked) {
        document.body.dataset.nsMaintenanceLocked = 'true';
      } else if (document.body.dataset.nsMaintenanceLocked) {
        delete document.body.dataset.nsMaintenanceLocked;
      }

      overlay.setAttribute('role', isLocked ? 'alertdialog' : 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.style.cssText =
        'position:fixed;inset:0;z-index:99999;background:rgba(9,9,11,0.82);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;';

      const localeMap = {
        vi: 'vi-VN',
        en: 'en-US',
        'zh-CN': 'zh-CN',
        'zh-TW': 'zh-TW',
        ko: 'ko-KR',
        ja: 'ja-JP'
      };
      const renderSyncedNow = Date.now() + this.serverClockOffsetMs;
      const hasEndTs = Boolean(spec.endTimestamp && spec.endTimestamp > renderSyncedNow);
      const endFormatted = hasEndTs
        ? new Date(spec.endTimestamp).toLocaleString(localeMap[activeLang] || 'vi-VN', {
            hour12: false,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
          })
        : '';

      overlay.innerHTML = `
        <div class="w-full max-w-lg rounded-2xl border-2 ${
          isLocked
            ? 'border-rose-500/80 bg-zinc-950 text-zinc-100 shadow-[0_25px_70px_rgba(225,29,72,0.38)]'
            : 'border-amber-400/75 bg-studioLightPanel dark:bg-zinc-900 text-studioLightText dark:text-zinc-100 shadow-2xl'
        } overflow-hidden select-text">
          <div class="px-5 py-3.5 border-b ${
            isLocked
              ? 'border-rose-500/35 bg-gradient-to-r from-rose-950/85 via-zinc-900 to-amber-950/60'
              : 'border-zinc-200 dark:border-zinc-800 bg-gradient-to-r from-amber-500/15 via-emerald-500/10 to-indigo-500/15'
          } flex items-center justify-between gap-3">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-lg shrink-0">${isLocked ? '🚧' : '📢'}</span>
              <div class="min-w-0">
                <div class="text-[10px] font-extrabold uppercase tracking-wider ${
                  isLocked ? 'text-rose-300' : 'text-amber-600 dark:text-amber-300'
                }">
                  ${esc(tr(isLocked ? 'BẢO TRÌ HỆ THỐNG • TẠM KHÓA GIAO DIỆN' : 'THÔNG BÁO TOÀN HỆ THỐNG'))}
                </div>
                <h3 id="ns-remote-notice-title" class="text-sm sm:text-base font-extrabold truncate ${
                  isLocked ? 'text-white' : 'text-zinc-900 dark:text-white'
                }">${esc(titleResolved.text)}</h3>
              </div>
            </div>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-monoCode font-bold ${
              isLocked
                ? 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
                : 'bg-amber-500/20 text-amber-700 dark:text-amber-200 border border-amber-400/40'
            } shrink-0">${esc(spec.id)}</span>
          </div>

          <div class="p-5 space-y-4 text-xs sm:text-sm leading-relaxed">
            <div id="ns-remote-notice-message" class="whitespace-pre-wrap break-words p-3.5 rounded-xl border ${
              isLocked
                ? 'border-zinc-800 bg-zinc-900/90 text-zinc-100'
                : 'border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-950/75 text-zinc-800 dark:text-zinc-200'
            }">${esc(msgResolved.text)}</div>

            ${
              hasEndTs
                ? `
              <div class="p-3.5 rounded-xl border ${
                isLocked
                  ? 'border-amber-500/45 bg-amber-950/30 text-amber-100'
                  : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              } flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div class="text-xs">
                  <div class="font-bold">${esc(tr('⏳ Thời gian hoàn tất dự kiến:'))} <span class="font-monoCode">${esc(endFormatted)} (GMT+7)</span></div>
                  <div class="text-[11px] opacity-85">${esc(tr('Hệ thống sẽ tự động mở lại ngay khi hết thời gian đếm ngược.'))}</div>
                </div>
                <div id="ns-remote-notice-countdown" class="px-3 py-1.5 rounded-xl bg-black/70 border border-amber-400/50 text-amber-300 font-monoCode font-black text-base sm:text-lg text-center shrink-0">
                  --:--:--
                </div>
              </div>
            `
                : ''
            }
          </div>

          <div class="px-5 py-3.5 border-t ${
            isLocked
              ? 'border-zinc-800 bg-zinc-950'
              : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/90'
          } flex flex-wrap items-center justify-between gap-2">
            <span class="text-[11px] text-zinc-400">
              ${esc(
                tr(
                  isLocked
                    ? '🔒 Mọi dữ liệu trong trình duyệt và ổ cứng của bạn vẫn được bảo toàn 100%.'
                    : '💡 Thông báo này chỉ hiển thị 1 lần cho mỗi mã thông báo.'
                )
              )}
            </span>
            ${
              isLocked
                ? ''
                : `
              <button
                type="button"
                id="btn-ns-dismiss-remote-notice"
                class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-lg transition cursor-pointer"
              >${esc(tr('✅ Đã hiểu / Đóng'))}</button>
            `
            }
          </div>
        </div>
      `;

      if (NS.i18n?.translateElement) {
        NS.i18n.translateElement(overlay);
      }

      if (activeLang !== 'vi' && (titleResolved.needsAsyncApi || msgResolved.needsAsyncApi)) {
        Promise.all([
          titleResolved.needsAsyncApi ? this.fetchSingleTranslationFast(spec.title, activeLang) : Promise.resolve(titleResolved.text),
          msgResolved.needsAsyncApi ? this.fetchSingleTranslationFast(spec.message, activeLang) : Promise.resolve(msgResolved.text)
        ])
          .then(([translatedTitle, translatedMsg]) => {
            if (this.getActiveNoticeLang() !== activeLang) return;
            const liveOverlay = document.getElementById(this.overlayId);
            if (!liveOverlay) return;
            const tEl = liveOverlay.querySelector('#ns-remote-notice-title');
            const mEl = liveOverlay.querySelector('#ns-remote-notice-message');
            if (tEl && translatedTitle && tEl.textContent !== translatedTitle) {
              tEl.dataset.i18nIgnore = '1';
              tEl.textContent = translatedTitle;
            }
            if (mEl && translatedMsg && mEl.textContent !== translatedMsg) {
              mEl.dataset.i18nIgnore = '1';
              mEl.textContent = translatedMsg;
            }
          })
          .catch(() => {});
      }

      if (!isLocked) {
        const dismissAction = () => {
          try {
            localStorage.setItem(this.dismissStorageKey, spec.dismissSignature || spec.id);
          } catch (_e) {}
          this.removeNoticeOverlay();
        };
        overlay.querySelector('#btn-ns-dismiss-remote-notice')?.addEventListener('click', dismissAction);
        overlay.addEventListener('click', (ev) => {
          if (ev.target === overlay) dismissAction();
        });
      }

      if (hasEndTs) {
        const updateClock = () => {
          const countdownEl = document.getElementById('ns-remote-notice-countdown');
          if (!countdownEl) {
            this.clearCountdownTimer();
            return;
          }
          const syncedNow = Date.now() + this.serverClockOffsetMs;
          const remaining = spec.endTimestamp - syncedNow;
          if (remaining <= 0) {
            countdownEl.textContent = '00:00:00';
            this.clearCountdownTimer();
            this.removeNoticeOverlay();
            setTimeout(() => {
              this.checkRemoteNoticeNow(true);
            }, 600);
            return;
          }
          countdownEl.textContent = this.formatRemainingHhMmSs(remaining);
        };
        updateClock();
        this.countdownTimer = setInterval(updateClock, 1000);
      }
    }

    init() {
      if (typeof document === 'undefined') return;
      if (!this._boundEvents) {
        this._boundEvents = true;
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            this.checkRemoteNoticeNow(false);
          }
        });
        if (typeof window !== 'undefined') {
          window.addEventListener('online', () => {
            this.checkRemoteNoticeNow(false);
          });
          window.addEventListener('noir:i18n:changed', () => {
            if (this.lastPayload && this.lastPayload.active) {
              const langNow = this.getActiveNoticeLang();
              if (langNow && langNow !== 'vi') {
                this.prewarmNoticeTranslations(this.lastPayload, langNow).catch(() => {});
              }
              this.applyNoticePayload(this.lastPayload);
            }
          });
        }
        if (NS.bus && typeof NS.bus.on === 'function') {
          NS.bus.on('gate:unlocked', () => {
            setTimeout(() => this.flushDeferredNoticeOrRecheck(), 150);
          });
          NS.bus.on('guest_mode:entered', () => {
            setTimeout(() => this.flushDeferredNoticeOrRecheck(), 150);
          });
        }
        try {
          const gateEl = document.getElementById('app-entry-connection-gate');
          if (gateEl && typeof MutationObserver === 'function') {
            let wasHidden = gateEl.classList.contains('hidden');
            const obs = new MutationObserver(() => {
              const nowHidden = gateEl.classList.contains('hidden');
              if (!wasHidden && nowHidden) {
                setTimeout(() => this.flushDeferredNoticeOrRecheck(), 150);
              }
              wasHidden = nowHidden;
            });
            obs.observe(gateEl, { attributes: true, attributeFilter: ['class'] });
          }
        } catch (_eObs) {}
      }

      if (this.pollTimer) {
        clearInterval(this.pollTimer);
      }
      this.pollTimer = setInterval(() => {
        this.checkRemoteNoticeNow(false);
      }, this.pollIntervalMs);

      if (document.readyState === 'loading') {
        document.addEventListener(
          'DOMContentLoaded',
          () => {
            this.checkRemoteNoticeNow(false);
          },
          { once: true }
        );
      } else {
        setTimeout(() => {
          this.checkRemoteNoticeNow(false);
        }, 120);
      }
    }
  }

  // ==========================================================================
  // ĐĂNG KÝ SINGLETON MODULE 34 LÊN `window.NoirStudio`
  // ==========================================================================
  const bugReportStudio = new BugReportStudioController();
  bugReportStudio.attachExtendedToolkits();
  bugReportStudio.quickActions = new BugReportQuickActionDispatcher(bugReportStudio);
  const remoteNoticeCtrl = new RemoteMaintenanceNoticeController(bugReportStudio);
  bugReportStudio.remoteNotice = remoteNoticeCtrl;
  NS.remoteNoticeCtrl = remoteNoticeCtrl;
  remoteNoticeCtrl.init();
  NS.bugReport = bugReportStudio;
  NS.bugReporter = bugReportStudio;
  NS.Mod34BugReportConstants = MOD34_CONSTANTS;
  NS.Mod34BugLocationCatalog = BUG_LOCATION_CATALOG;
  NS.Mod34SymptomResolutionMatrix = SYMPTOM_RESOLUTION_MATRIX;

  if (typeof NS.registerModule === 'function') {
    NS.registerModule('mod34', bugReportStudio);
  }
})(typeof window !== 'undefined' ? window : globalThis);
