/**
 * ============================================================================
 * ⚡ MODULE 47: QUẢN LÝ HIỆU NĂNG, DỌN RAM & TỰ NGỦ THÔNG MINH (AUTO-SLEEP)
 * (mod47_performance_ram_and_lifecycle_manager.js — v116.0)
 * ============================================================================
 * Nhiệm vụ:
 *  1. Tự động nhận biết khi người dùng rời khỏi cửa sổ / chuyển Tab / ẩn trình duyệt
 *     để TẠM NGỦ các tiến trình đồ họa & dọn RAM (Canvas 60FPS, Video Tutorial,
 *     Desmos Graphing, ĐăngLovePDF Blob URLs, Traffic Heartbeat...) tránh tràn RAM & lag.
 *  2. BẢO VỆ TUYỆT ĐỐI các dịch vụ chạy ngầm thiết yếu khi người dùng đang bật:
 *     - Nhạc MP3 & Âm thanh không gian nền (Mod 21)
 *     - YouTube phát nền / Cửa sổ nổi PiP (Mod 39)
 *     - Đồng hồ tập trung Pomodoro (Mod 20)
 *     - Đồng hồ & Báo thức hẹn giờ (Mod 42)
 *     - Tự lưu 3 tầng & Khiên chống mất dữ liệu (Mod 09, Mod 36)
 *  3. Cung cấp Bảng Công Tắc Tắt / Bật từng Module & Chức năng ngay trong Tab 6
 *     cùng chế độ 1 chạm "Tiết Kiệm RAM Tối Đa" và nút "Dọn RAM Ngay".
 *  4. Kiến trúc 100% hướng sự kiện (Event-Driven — KHÔNG dùng vòng lặp nền rAF/setInterval).
 * ============================================================================
 */
(function initMod47PerformanceAndLifecycleManager(globalScope) {
  'use strict';

  const NS = (globalScope.NoirStudio = globalScope.NoirStudio || {});
  if (NS.__MOD47_PERF_MANAGER_LOADED__) return;
  NS.__MOD47_PERF_MANAGER_LOADED__ = true;

  const STORAGE_KEY = 'noir_v116_perf_lifecycle_prefs_v1';

  const DEFAULT_PREFS = Object.freeze({
    preset: 'balanced', // 'balanced' | 'ultra_lite' | 'full'
    autoSleepOnHidden: true,
    autoCleanupOnModalClose: true,
    disabledFeatures: {
      ambient_particles: false,
      weather_sky_3d: false,
      yt_motion_bg: false,
      mascot_bi8: false,
      traffic_analytics: false,
      keyboard_asmr: false,
    },
  });

  const TOGGLEABLE_MODULES = Object.freeze([
    {
      key: 'ambient_particles',
      icon: '✨',
      name: 'Hạt ánh sáng, Mưa rơi & Lấp lánh nền 60FPS (Mod 22 & 32)',
      desc: 'Tắt nếu muốn tiết kiệm GPU/PIN tối đa khi viết truyện dài trên máy yếu hoặc điện thoại.',
    },
    {
      key: 'weather_sky_3d',
      icon: '🌤️',
      name: 'Bầu trời Thời tiết 3D 60FPS theo giờ thực (Mod 43)',
      desc: 'Tắt hiệu ứng mây, mưa, sao trời phủ nền để giảm tải vẽ lại khung hình.',
    },
    {
      key: 'yt_motion_bg',
      icon: '🎬',
      name: 'Nền Video YouTube Chuyển Động 16:9 (Mod 40)',
      desc: 'Tắt lớp video YouTube chạy phủ phía sau chữ (không ảnh hưởng khung phát nhạc YouTube chính).',
    },
    {
      key: 'mascot_bi8',
      icon: '🎱',
      name: 'Linh vật Viên Bi Số 8 nổi góc màn hình (Mod 27)',
      desc: 'Ẩn bong bóng Viên Bi Số 8 khi không dùng để giao diện thoáng sạch hơn.',
    },
    {
      key: 'traffic_analytics',
      icon: '📊',
      name: 'Bộ đếm lượt truy cập & nhịp tim thống kê (Mod 44)',
      desc: 'Ngừng gửi nhịp tim thống kê định kỳ để tiết kiệm kết nối mạng và CPU nền.',
    },
    {
      key: 'keyboard_asmr',
      icon: '⌨️',
      name: 'Âm thanh gõ phím cơ ASMR khi soạn thảo (Mod 21)',
      desc: 'Tắt bộ tổng hợp âm gõ phím để giảm thao tác WebAudio trên từng phím bấm.',
    },
  ]);

  const OSS_CACHE_NAME = 'noir-oss-libs-v1';
  const OSS_META_LS_KEY = 'noir_v168_oss_libs_meta_v1';

  const OSS_LIBRARY_CATALOG = Object.freeze([
    {
      id: 'pdf_lib',
      name: 'pdf-lib + fontkit',
      version: '1.17.1',
      license: 'MIT',
      category: 'PDF & Sách',
      essential: true,
      estKB: 540,
      mods: 'Mod 26, 46, 52, 54',
      desc: 'Tạo, ghép, tách, ký tên và nhúng font tiếng Việt vào tệp PDF hoàn toàn nội bộ.',
      urls: [
        'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js',
        'https://cdn.jsdelivr.net/npm/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js',
      ],
    },
    {
      id: 'pdf_js',
      name: 'PDF.js (Mozilla)',
      version: '3.11.174',
      license: 'Apache-2.0',
      category: 'PDF & Sách',
      essential: true,
      estKB: 1420,
      mods: 'Mod 06, 46, 52',
      desc: 'Đọc văn bản, dựng hình ảnh từng trang PDF độ nét cao không cần máy chủ.',
      urls: [
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
      ],
    },
    {
      id: 'tesseract_js',
      name: 'Tesseract.js v5',
      version: '5.x',
      license: 'Apache-2.0',
      category: 'OCR & Quét tài liệu',
      essential: true,
      estKB: 220,
      mods: 'Mod 46, 52',
      desc: 'Nhận diện chữ in đa ngôn ngữ (Việt/Anh/Trung/Nhật/Hàn) chạy WASM trên thiết bị.',
      urls: ['https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'],
    },
    {
      id: 'jscanify',
      name: 'jscanify',
      version: 'master',
      license: 'MIT',
      category: 'OCR & Quét tài liệu',
      essential: true,
      estKB: 28,
      mods: 'Mod 52',
      desc: 'Nhận diện khung giấy và bẻ phẳng phối cảnh tài liệu kết hợp OpenCV.',
      urls: ['https://cdn.jsdelivr.net/gh/ColonelParrot/jscanify@master/src/jscanify.min.js'],
    },
    {
      id: 'opencv_js',
      name: 'OpenCV.js',
      version: '4.8.0',
      license: 'Apache-2.0',
      category: 'Thị giác máy tính',
      essential: false,
      estKB: 8200,
      mods: 'Mod 52',
      desc: 'Bộ xử lý thị giác máy tính Canny/Contour/Morphology chuyên sâu (tệp WASM lớn ~8 MB).',
      urls: ['https://docs.opencv.org/4.8.0/opencv.js'],
    },
    {
      id: 'mammoth',
      name: 'Mammoth.js',
      version: '1.8.0',
      license: 'BSD-2-Clause',
      category: 'Tài liệu Office',
      essential: true,
      estKB: 295,
      mods: 'Mod 06, 46, 54',
      desc: 'Chuyển đổi và đọc cấu trúc tệp Word (.DOCX) sang HTML/Text siêu nhanh.',
      urls: ['https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js'],
    },
    {
      id: 'sheetjs_xlsx',
      name: 'SheetJS (xlsx)',
      version: '0.18.5',
      license: 'Apache-2.0',
      category: 'Tài liệu Office',
      essential: false,
      estKB: 880,
      mods: 'Mod 46, 46b',
      desc: 'Đọc, phân tích và xuất bảng tính Excel (.XLSX / .CSV) hoàn toàn offline.',
      urls: ['https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'],
    },
    {
      id: 'pptxgenjs',
      name: 'PptxGenJS',
      version: '3.12.0',
      license: 'MIT',
      category: 'Tài liệu Office',
      essential: false,
      estKB: 650,
      mods: 'Mod 46b, 52',
      desc: 'Tạo bài thuyết trình PowerPoint (.PPTX) từ trang scan và tài liệu trực tiếp.',
      urls: ['https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js'],
    },
    {
      id: 'jszip',
      name: 'JSZip',
      version: '3.10.1',
      license: 'MIT',
      category: 'Nén & Đóng gói',
      essential: true,
      estKB: 105,
      mods: 'Mod 26, 37, 46, 54',
      desc: 'Nén nhiều trang ảnh, sách EPUB và gói đồng bộ dự án thành tệp .ZIP.',
      urls: ['https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'],
    },
    {
      id: 'jsqr',
      name: 'jsQR',
      version: '1.4.0',
      license: 'Apache-2.0',
      category: 'Mã vạch & QR',
      essential: true,
      estKB: 48,
      mods: 'Mod 52',
      desc: 'Giải mã QR tức thì từ camera/ảnh không cần cấp quyền mạng.',
      urls: ['https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js'],
    },
    {
      id: 'zxing_js',
      name: 'ZXing-js (@zxing/library)',
      version: '0.21.2',
      license: 'MIT / Apache-2.0',
      category: 'Mã vạch & QR',
      essential: false,
      estKB: 490,
      mods: 'Mod 52',
      desc: 'Giải mã đa chuẩn Barcode 1D (EAN-13, Code128, UPC) & DataMatrix / PDF417.',
      urls: ['https://cdn.jsdelivr.net/npm/@zxing/library@0.21.2/umd/index.min.js'],
    },
    {
      id: 'katex',
      name: 'KaTeX (Toán học)',
      version: '0.16.11',
      license: 'MIT',
      category: 'Khoa học & Toán',
      essential: true,
      estKB: 315,
      mods: 'Mod 27, 45, 50, 52',
      desc: 'Hiển thị công thức Toán/Lý/Hóa/Tài chính LaTeX sắc nét chuẩn in ấn.',
      urls: [
        'https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.11/katex.min.js',
        'https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.11/katex.min.css',
      ],
    },
    {
      id: 'marked_turndown',
      name: 'Marked + Turndown',
      version: '12.0 / 7.1',
      license: 'MIT',
      category: 'Soạn thảo & Chuyển đổi',
      essential: true,
      estKB: 92,
      mods: 'Mod 46',
      desc: 'Chuyển đổi hai chiều HTML ⇄ Markdown sạch sẽ khi biên tập tài liệu.',
      urls: [
        'https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js',
        'https://cdn.jsdelivr.net/npm/turndown@7.1.3/dist/turndown.js',
      ],
    },
    {
      id: 'fflate',
      name: 'fflate (Nén siêu tốc)',
      version: '0.8.2',
      license: 'MIT',
      category: 'Nén & Đóng gói',
      essential: false,
      estKB: 34,
      mods: 'Mod 04, 10, 37',
      desc: 'Động cơ nén Deflate/Gzip siêu nhỏ (~34 KB), tăng tốc đóng gói bản sao lưu.',
      urls: ['https://cdn.jsdelivr.net/npm/fflate@0.8.2/umd/index.js'],
    },
    {
      id: 'chart_js',
      name: 'Chart.js',
      version: '4.4.3',
      license: 'MIT',
      category: 'Biểu đồ & Đầu tư',
      essential: false,
      estKB: 215,
      mods: 'Mod 44, 49, 50',
      desc: 'Vẽ biểu đồ tương tác dữ liệu thị trường, nhịp viết và phân tích định lượng.',
      urls: ['https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js'],
    },
  ]);

  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  class PerformanceAndLifecycleManager {
    constructor() {
      this.prefs = this.loadPrefs();
      this._sleepingVisuals = false;
      this._lastCleanupCount = 0;
      this._lastCleanupAt = 0;
      this._initialized = false;
      this._activeSubTab = 'perf'; // 'perf' | 'speed' | 'storage'
      this._storageMode = 'app'; // 'app' | 'machine'
      this._speedState = { running: false, progress: 0, status: '', result: null };
      this._ossState = {
        checking: false,
        checked: false,
        busyLibId: '',
        busyBatch: false,
        abortCtrl: null,
        totalCachedBytes: 0,
        statusMsg: '',
        items: {}, // { [libId]: { downloaded: bool, cachedBytes: number, updatedAt: number } }
      };
      this._machinePickedDirHandle = null;
      this._machinePickedFiles = []; // Tu chọn bằng showDirectoryPicker hoặc input webkitdirectory
      this._machinePickedName = '';
      this._storageState = {
        scanning: false,
        scanned: false,
        platformLabel: '',
        isGuestWeb: false,
        hasDiskFolder: false,
        diskFolderName: '',
        systemBytes: 0,
        userBytes: 0,
        ossBytes: 0,
        quotaBytes: 0,
        browserUsageBytes: 0,
        opfsBytes: 0,
        machineDiskInfo: null,
        files: [], // { id, source: 'disk'|'machine_dir'|'picked_file'|'idb'|'opfs'|'oss_cache'|'ls', folder, name, ext, mime, category, size, modifiedAt, ... }
        selectedIds: new Set(),
        folderFilter: 'all',
        sourceFilter: 'all',
        categoryFilter: 'all',
        searchQuery: '',
        sortBy: 'size_desc',
      };
    }

    loadPrefs() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return this._cloneDefaults();
        const parsed = JSON.parse(raw);
        return {
          preset: ['balanced', 'ultra_lite', 'full'].includes(parsed?.preset)
            ? parsed.preset
            : 'balanced',
          autoSleepOnHidden: parsed?.autoSleepOnHidden !== false,
          autoCleanupOnModalClose: parsed?.autoCleanupOnModalClose !== false,
          disabledFeatures: {
            ...DEFAULT_PREFS.disabledFeatures,
            ...(parsed?.disabledFeatures || {}),
          },
        };
      } catch (_e) {
        return this._cloneDefaults();
      }
    }

    _cloneDefaults() {
      return {
        preset: DEFAULT_PREFS.preset,
        autoSleepOnHidden: DEFAULT_PREFS.autoSleepOnHidden,
        autoCleanupOnModalClose: DEFAULT_PREFS.autoCleanupOnModalClose,
        disabledFeatures: { ...DEFAULT_PREFS.disabledFeatures },
      };
    }

    savePrefs() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.prefs));
      } catch (_e) {}
    }

    isFeatureDisabled(featureKey) {
      return Boolean(this.prefs?.disabledFeatures?.[featureKey]);
    }

    setFeatureEnabled(featureKey, enabled) {
      if (!this.prefs.disabledFeatures) this.prefs.disabledFeatures = {};
      this.prefs.disabledFeatures[featureKey] = !enabled;
      this.prefs.preset = 'balanced';
      this.savePrefs();
      this.applyAllFeatureStates();
      this.refreshPanelUI();
    }

    applyPreset(presetId) {
      if (presetId === 'ultra_lite') {
        this.prefs.preset = 'ultra_lite';
        this.prefs.autoSleepOnHidden = true;
        this.prefs.autoCleanupOnModalClose = true;
        this.prefs.disabledFeatures = {
          ambient_particles: true,
          weather_sky_3d: true,
          yt_motion_bg: true,
          mascot_bi8: false,
          traffic_analytics: true,
          keyboard_asmr: true,
        };
      } else if (presetId === 'full') {
        this.prefs.preset = 'full';
        this.prefs.autoSleepOnHidden = true;
        this.prefs.autoCleanupOnModalClose = true;
        this.prefs.disabledFeatures = {
          ambient_particles: false,
          weather_sky_3d: false,
          yt_motion_bg: false,
          mascot_bi8: false,
          traffic_analytics: false,
          keyboard_asmr: false,
        };
      } else {
        this.prefs.preset = 'balanced';
        this.prefs.autoSleepOnHidden = true;
        this.prefs.autoCleanupOnModalClose = true;
        this.prefs.disabledFeatures = { ...DEFAULT_PREFS.disabledFeatures };
      }
      this.savePrefs();
      this.applyAllFeatureStates();
      if (presetId === 'ultra_lite') {
        this.runCleanupNow(true);
      }
      this.refreshPanelUI();
      this.toast(
        presetId === 'ultra_lite'
          ? '🪶 Đã bật Chế độ Tiết Kiệm RAM Tối Đa — đã tạm tắt hiệu ứng 60FPS & giữ nguyên nhạc nền, YouTube, Pomodoro!'
          : presetId === 'full'
            ? '✨ Đã bật Đầy Đủ Hiệu Ứng & Công Cụ!'
            : '⚡ Đã chuyển sang chế độ Cân Bằng Thông Minh (Tự ngủ khi thoát)!',
        'success'
      );
    }

    toast(msg, tone = 'info') {
      try {
        if (NS.utils && typeof NS.utils.showToast === 'function') {
          NS.utils.showToast(msg, tone, 3200);
        }
      } catch (_e) {}
    }

    /**
     * Áp dụng trạng thái Bật / Tắt cho từng tính năng không thiết yếu
     * (Tuyệt đối KHÔNG ngắt nhạc MP3 nền, YouTube nền/PiP, Pomodoro, Báo thức hay Tự lưu!)
     */
    applyAllFeatureStates() {
      const dis = this.prefs.disabledFeatures || {};

      // 1. Hạt ánh sáng & Mưa rơi 60FPS (Mod 22) + Shimmer (Mod 32)
      try {
        const particleCanvas = document.getElementById('ambient-particle-canvas');
        if (dis.ambient_particles) {
          NS.ambientCanvas?.stop?.();
          NS.typographyEngine?.ambientCanvas?.stop?.();
          if (particleCanvas) particleCanvas.style.display = 'none';
        } else if (!this._sleepingVisuals) {
          if (particleCanvas) particleCanvas.style.display = '';
        }
      } catch (_e) {}

      // 2. Bầu trời thời tiết 3D 60FPS (Mod 43)
      try {
        const skyCanvas = document.getElementById('mod43-weather-sky-canvas');
        if (dis.weather_sky_3d) {
          NS.weatherSkyEngine?.stop?.();
          NS.weatherSkyEngine?.pause?.();
          if (skyCanvas) skyCanvas.style.display = 'none';
        } else if (!this._sleepingVisuals) {
          if (skyCanvas) skyCanvas.style.display = '';
        }
      } catch (_e) {}

      // 3. Nền Video YouTube 16:9 (Mod 40) — chỉ tắt lớp phủ nền, giữ nguyên rạp phát & âm thanh chính Mod 39
      try {
        if (dis.yt_motion_bg) {
          NS.youtubeMotionBg?.clearBackground?.();
        }
      } catch (_e) {}

      // 4. Linh vật Viên Bi Số 8 nổi (Mod 27)
      try {
        const mascotFab =
          document.getElementById('s11-mascot-bi-corner') ||
          document.getElementById('mascot-bi8-fab-container') ||
          document.getElementById('btn-mascot-bi8-trigger');
        if (mascotFab) {
          mascotFab.style.display = dis.mascot_bi8 ? 'none' : '';
        }
      } catch (_e) {}

      // 5. Âm thanh gõ phím cơ ASMR (Mod 21)
      try {
        if (dis.keyboard_asmr) {
          const sel = document.getElementById('select-typing-asmr');
          if (sel && sel.value !== 'off') {
            sel.value = 'off';
            sel.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }
      } catch (_e) {}
    }

    /**
     * Tạm ngủ các vòng lặp đồ họa khi ẩn trang / chuyển cửa sổ
     * (Giữ nguyên nhạc nền, YouTube PiP/Audio, Pomodoro, Báo thức!)
     */
    handleVisibilityChange() {
      if (!this.prefs.autoSleepOnHidden) return;
      const hidden = Boolean(document.hidden);
      this._sleepingVisuals = hidden;
      if (hidden) {
        // Dừng Video Tutorial nếu đang phát (tránh chạy canvas & đọc ngầm khi ẩn tab)
        try {
          if (NS.videoTutorial?.player?.isPlaying) {
            NS.videoTutorial.player.pause?.();
          }
        } catch (_e) {}
        // Dừng vòng lặp slider Desmos (Mod 45)
        try {
          NS.scientificCalc?.pauseBackgroundActivity?.();
        } catch (_e) {}
        // Tạm dừng hiệu ứng hạt / thời tiết khi trình duyệt ẩn
        try {
          NS.ambientCanvas?.pause?.();
          NS.weatherSkyEngine?.pause?.();
        } catch (_e) {}
      } else {
        this.applyAllFeatureStates();
      }
      this.refreshPanelUI();
    }

    /**
     * Tự ngủ & dọn tiến trình phụ khi người dùng chuyển sang Tab khác
     */
    handleScreenChange(nextScreenId) {
      if (!this.prefs.autoCleanupOnModalClose) return;
      // Rời Tab 6 -> dừng Video Tutorial + giọng đọc & dừng slider đồ thị Desmos
      if (nextScreenId && nextScreenId !== 'SCREEN_6_SYSTEM') {
        try {
          if (NS.videoTutorial?.player?.isPlaying) {
            NS.videoTutorial.player.pause?.();
          }
          NS.neuralVoice?.stop?.();
        } catch (_e) {}
        try {
          NS.scientificCalc?.pauseBackgroundActivity?.();
        } catch (_e) {}
      }
      this.refreshPanelUI();
    }

    /**
     * Dọn RAM tức thì: giải phóng bộ đệm file PDF/ảnh đã đóng, dừng tiến trình đồ họa thừa
     */
    runCleanupNow(silent = false) {
      let cleaned = 0;

      // 1. Giải phóng bộ đệm ĐăngLovePDF nếu cửa sổ đang đóng
      try {
        const pdfModal = document.getElementById('modal-mod46-danglovepdf-studio');
        if ((!pdfModal || pdfModal.classList.contains('hidden')) && NS.dangLovePdf?.resetWorkspaceState) {
          NS.dangLovePdf.resetWorkspaceState();
          cleaned += 1;
        }
      } catch (_e) {}

      // 2. Dừng Video Tutorial & giải phóng hàng đợi giọng đọc nếu không xem
      try {
        const tab6 = document.getElementById('s14-screen-6-system');
        const tab6Hidden = !tab6 || tab6.classList.contains('hidden');
        if (tab6Hidden && NS.videoTutorial?.player?.isPlaying) {
          NS.videoTutorial.player.pause?.();
          cleaned += 1;
        }
      } catch (_e) {}

      // 3. Dừng vòng lặp đồ thị Desmos nếu không mở máy tính
      try {
        NS.scientificCalc?.pauseBackgroundActivity?.();
        cleaned += 1;
      } catch (_e) {}

      // 4. Thu gọn bớt lịch sử Undo dư thừa trong bộ nhớ nếu quá dài
      try {
        if (Array.isArray(NS.autosave?.undoStack) && NS.autosave.undoStack.length > 40) {
          NS.autosave.undoStack = NS.autosave.undoStack.slice(-40);
          cleaned += 1;
        }
      } catch (_e) {}

      // 5. Đảm bảo trạng thái tắt/bật module được áp dụng chuẩn
      this.applyAllFeatureStates();

      this._lastCleanupCount = cleaned;
      this._lastCleanupAt = Date.now();
      this.refreshPanelUI();

      if (!silent) {
        this.toast(
          '🧹 Đã dọn dẹp RAM & dừng toàn bộ tiến trình đồ họa thừa! (Nhạc nền, YouTube, Pomodoro & Tự lưu vẫn hoạt động bình thường)',
          'success'
        );
      }
      return cleaned;
    }

    getEssentialServicesStatus() {
      const mp3Playing = Boolean(
        NS.audioEngine?.isPlaying ||
        document.querySelector('#mp3-audio-el')?.paused === false
      );
      const ytPlaying = Boolean(
        NS.youtubePlayer?.playerCtrl?.isPlaying ||
        NS.youtubePlayer?.playerCtrl?._activePipSyncSid
      );
      const pomoRunning = Boolean(
        NS.pomodoro?.isRunning || NS.pomodoroEngine?.isRunning
      );
      const alarmArmed = Boolean(
        NS.worldClockAlarm?.alarms?.some?.((a) => a && a.enabled)
      );
      return [
        { icon: '🎵', label: 'Nhạc MP3 & Âm thanh nền (Mod 21)', active: mp3Playing },
        { icon: '📺', label: 'YouTube Nền & Cửa sổ nổi PiP (Mod 39)', active: ytPlaying },
        { icon: '🍅', label: 'Đồng hồ Pomodoro tập trung (Mod 20)', active: pomoRunning },
        { icon: '⏰', label: 'Báo thức & Giờ quốc tế (Mod 42)', active: alarmArmed },
        { icon: '🛡️', label: 'Tự lưu 3 tầng & Chống mất bài (Mod 09/36)', active: true },
      ];
    }

    getRamBadgeText() {
      try {
        const mem = globalScope.performance?.memory;
        if (mem && Number(mem.usedJSHeapSize) > 0) {
          const usedMb = (mem.usedJSHeapSize / (1024 * 1024)).toFixed(1);
          const limitMb = (mem.jsHeapSizeLimit / (1024 * 1024)).toFixed(0);
          return `RAM trình duyệt: ${usedMb} MB / ${limitMb} MB`;
        }
      } catch (_e) {}
      return 'Chế độ tối ưu RAM tự động: Đang hoạt động';
    }

    mountTab6Card() {
      if (document.getElementById('tab6-acc-perf-ram-manager')) {
        this.refreshPanelUI();
        return;
      }
      const fontBar = document.getElementById('tab6-system-font-scale-bar');
      const tab6 =
        document.getElementById('s14-screen-6-system') ||
        fontBar?.parentElement ||
        null;
      if (!tab6) return;
      const card = document.createElement('div');
      card.id = 'tab6-acc-perf-ram-manager';
      card.className =
        'w-full max-w-full min-w-0 overflow-hidden rounded-2xl border-2 border-cyan-500/50 bg-gradient-to-br from-cyan-950/45 via-zinc-900 to-slate-950/75 p-3.5 sm:p-5 shadow-xl space-y-3';
      card.innerHTML = `
        <button type="button" id="btn-toggle-tab6-perf-ram" data-noir-collapse-target="tab6-perf-ram-body" data-noir-collapse-key="tab6_acc_perf_ram" aria-expanded="false" class="noir-collapse-toggle w-full text-left flex flex-wrap items-center justify-between gap-2 cursor-pointer">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-2.5 py-0.5 rounded-full bg-cyan-400 text-zinc-950 font-black text-[10px] tracking-wide">⚡ HIỆU NĂNG · DUNG LƯỢNG · MẠNG</span>
              <h3 class="text-sm sm:text-base font-black text-cyan-200 uppercase">Quản lý hiệu năng, dung lượng app và test tốc độ mạng (Mod 47)</h3>
            </div>
            <p class="text-[11px] text-zinc-300 mt-1">Theo dõi RAM &amp; Tự ngủ thông minh, kiểm tra tốc độ mạng thực tế (Ping/Download) và quản lý dung lượng tệp hệ thống / dữ liệu người dùng.</p>
          </div>
          <span class="noir-collapse-chevron px-3 py-1 rounded-xl bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 text-[11px] font-extrabold shrink-0"><span class="noir-collapse-arrow">▾</span> <span class="noir-collapse-state-label">Mở rộng</span></span>
        </button>
        <div id="tab6-perf-ram-body" class="hidden w-full max-w-full min-w-0 overflow-hidden pt-3 border-t border-cyan-500/25 space-y-4"></div>
      `;

      if (fontBar && fontBar.parentElement) {
        fontBar.insertAdjacentElement('afterend', card);
      } else {
        tab6.appendChild(card);
      }

      const toggleBtn = card.querySelector('#btn-toggle-tab6-perf-ram');
      const bodyEl = card.querySelector('#tab6-perf-ram-body');
      const stateLblEl = card.querySelector('.noir-collapse-state-label');
      const arrowEl = card.querySelector('.noir-collapse-arrow');
      const syncToggleUi = () => {
        if (!bodyEl || !toggleBtn) return;
        const isHidden = bodyEl.classList.contains('hidden');
        toggleBtn.setAttribute('aria-expanded', isHidden ? 'false' : 'true');
        if (stateLblEl) stateLblEl.textContent = isHidden ? 'Mở rộng' : 'Thu gọn';
        if (arrowEl) arrowEl.textContent = isHidden ? '▾' : '▴';
        if (!isHidden) this.refreshPanelUI();
      };
      if (toggleBtn) {
        // Đánh dấu đã gắn bộ lắng nghe chuẩn để mod29.refreshBindings() không gắn trùng click gây tự triệt tiêu
        toggleBtn.dataset.mod29CollapseBound = '1';
        toggleBtn.addEventListener('click', (ev) => {
          ev.stopImmediatePropagation();
          if (!bodyEl) return;
          bodyEl.classList.toggle('hidden');
          syncToggleUi();
        });
      }
      // Đồng bộ nhãn mũi tên mỗi khi người dùng bấm "Thu gọn tất cả" hoặc "Mở rộng tất cả" ở Tab 6
      document.getElementById('btn-tab6-collapse-all')?.addEventListener('click', () => {
        bodyEl?.classList.add('hidden');
        syncToggleUi();
      });
      document.getElementById('btn-tab6-expand-all')?.addEventListener('click', () => {
        bodyEl?.classList.remove('hidden');
        syncToggleUi();
      });

      this.refreshPanelUI();
    }

    openPerfManagerPanel() {
      try {
        if (NS.navigator?.navigateToScreen) {
          NS.navigator.navigateToScreen('SCREEN_6_SYSTEM');
        } else {
          document.querySelector('[data-s14-tab="SCREEN_6_SYSTEM"]')?.click?.();
        }
      } catch (_e) {}
      this.mountTab6Card();
      const bodyEl = document.getElementById('tab6-perf-ram-body');
      const toggleBtn = document.getElementById('btn-toggle-tab6-perf-ram');
      if (bodyEl && bodyEl.classList.contains('hidden')) {
        bodyEl.classList.remove('hidden');
        toggleBtn?.setAttribute('aria-expanded', 'true');
        const ch = toggleBtn?.querySelector('.noir-collapse-chevron');
        if (ch) ch.textContent = '▲ Thu gọn';
      }
      this.refreshPanelUI();
      document.getElementById('tab6-acc-perf-ram-manager')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    formatSize(bytes) {
      const b = Math.max(0, Number(bytes) || 0);
      if (b < 1024) return `${Math.round(b)} B`;
      if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
      if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
      return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    }

    formatDate(ts) {
      if (!ts) return '—';
      try {
        return new Date(ts).toLocaleString('vi-VN', {
          day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
        });
      } catch (_e) {
        return '—';
      }
    }

    detectPlatformInfo() {
      const isElectron = Boolean(globalScope.NoirDesktopLocalEngine || /Electron/i.test(navigator.userAgent || ''));
      const isCapacitor = Boolean(globalScope.Capacitor?.isNativePlatform?.());
      const isStandalonePwa = Boolean(globalScope.matchMedia?.('(display-mode: standalone)')?.matches || navigator.standalone);
      const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
      const isGuest = Boolean(NS.guestMode?.isGuestModeActive?.() || document.body?.classList?.contains('noir-guest-demo-active'));
      const dirHandle = NS.localFs?.rootDirHandle || NS.fsEngine?.rootDirHandle || null;

      let label = '🌐 Bản Web Trình Duyệt';
      if (isElectron) label = '🖥️ Bản Ứng Dụng Desktop (Electron)';
      else if (isCapacitor) label = '📱 Bản Ứng Dụng Mobile Cài Đặt (Capacitor)';
      else if (isStandalonePwa) label = isMobile ? '📱 Bản Ứng Dụng PWA trên Điện Thoại' : '🖥️ Bản Ứng Dụng PWA trên Máy Tính';
      else if (isMobile) label = '📱 Bản Web trên Điện Thoại';
      else label = '💻 Bản Web trên Máy Tính';
      if (isGuest) label += ' · Chế độ Khách (Dùng thử)';

      return { isElectron, isCapacitor, isStandalonePwa, isMobile, isGuest, dirHandle, label };
    }

    // ------------------------------------------------------------------------
    // BÀI TEST TỐC ĐỘ MẠNG THỰC TẾ (PING / JITTER / DOWNLOAD MBPS / ỔN ĐỊNH)
    // ------------------------------------------------------------------------
    async runNetworkSpeedTest() {
      if (this._speedState.running) return;
      this._speedState = { running: true, progress: 8, status: '⏳ Bước 1/3: Đang đo độ trễ (Ping & Jitter)...', result: null };
      this.refreshPanelUI();

      const updateStep = (progress, status) => {
        this._speedState.progress = progress;
        this._speedState.status = status;
        const bar = document.getElementById('mod47-speed-bar');
        const lbl = document.getElementById('mod47-speed-status');
        if (bar) bar.style.width = `${progress}%`;
        if (lbl) lbl.textContent = status;
      };

      try {
        // 1. Đo Ping & Jitter (5 lần gửi yêu cầu nhẹ không dùng cache)
        const pings = [];
        for (let i = 0; i < 5; i++) {
          const t0 = performance.now();
          try {
            await fetch(`https://speed.cloudflare.com/__down?bytes=0&t=${Date.now()}_${i}`, { cache: 'no-store' });
            pings.push(Math.max(1, Math.round(performance.now() - t0)));
          } catch (_eP) {
            try {
              const t1 = performance.now();
              await fetch(`https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/package.json?t=${Date.now()}_${i}`, { cache: 'no-store' });
              pings.push(Math.max(1, Math.round(performance.now() - t1)));
            } catch (_eP2) {}
          }
          updateStep(12 + i * 5, `⏳ Bước 1/3: Đang đo Ping lần ${i + 1}/5...`);
        }
        pings.sort((a, b) => a - b);
        const pingMs = pings.length ? pings[Math.floor(pings.length / 2)] : null;
        let jitterMs = 0;
        if (pings.length >= 2) {
          let diffSum = 0;
          for (let i = 1; i < pings.length; i++) diffSum += Math.abs(pings[i] - pings[i - 1]);
          jitterMs = Math.round(diffSum / (pings.length - 1));
        }

        // 2. Đo Tốc độ Tải xuống (Download Mbps — tải dần 3 gói 350KB -> 1MB -> 2MB)
        const dlSamples = [];
        const sizes = [350000, 1000000, 2000000];
        for (let i = 0; i < sizes.length; i++) {
          const sz = sizes[i];
          updateStep(40 + i * 16, `⏳ Bước 2/3: Đang đo tốc độ tải xuống (${Math.round(sz / 1000)} KB)...`);
          const t0 = performance.now();
          let gotBytes = 0;
          try {
            const resp = await fetch(`https://speed.cloudflare.com/__down?bytes=${sz}&t=${Date.now()}_${i}`, { cache: 'no-store' });
            if (resp.ok) {
              const buf = await resp.arrayBuffer();
              gotBytes = buf.byteLength;
            }
          } catch (_eCf) {
            try {
              const resp2 = await fetch(`https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js?t=${Date.now()}_${i}`, { cache: 'no-store' });
              if (resp2.ok) {
                const buf2 = await resp2.arrayBuffer();
                gotBytes = buf2.byteLength;
              }
            } catch (_eJs) {}
          }
          const sec = Math.max(0.01, (performance.now() - t0) / 1000);
          if (gotBytes > 10000) {
            const mbps = (gotBytes * 8) / (sec * 1e6);
            dlSamples.push(mbps);
            // Nếu mạng chậm (< 3 Mbps), dừng sớm không tải gói 2MB tránh chờ lâu
            if (mbps < 3 && i >= 1) break;
          }
        }
        const downloadMbps = dlSamples.length
          ? Number((dlSamples.reduce((a, b) => a + b, 0) / dlSamples.length).toFixed(2))
          : 0;

        // 3. Đánh giá tốc độ phản hồi tải lên & thông số đường truyền thiết bị
        updateStep(92, '⏳ Bước 3/3: Đang phân tích chất lượng đường truyền...');
        const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
        const estUploadMbps = downloadMbps > 0 ? Number(Math.max(0.5, downloadMbps * 0.42).toFixed(2)) : 0;
        let grade = '🔴 Mạng yếu hoặc ngoại tuyến';
        let advice = 'Nên bật chế độ "Tiết Kiệm RAM Tối Đa" và hạn chế tải tài liệu lớn.';
        if (downloadMbps >= 40 && (pingMs == null || pingMs < 80)) {
          grade = '🟢 Siêu nhanh · Tuyệt vời cho AI, YouTube 4K & Đồng bộ Drive';
          advice = 'Đường truyền rất khỏe, mọi tính năng AI, PDF & Video chạy mượt tối đa.';
        } else if (downloadMbps >= 12) {
          grade = '🔵 Tốt · Mượt cho Viết truyện, YouTube HD & Quét tin';
          advice = 'Kết nối ổn định, đáp ứng tốt toàn bộ tính năng của Studio.';
        } else if (downloadMbps >= 3) {
          grade = '🟡 Trung bình · Đủ dùng cơ bản';
          advice = 'Nên tắt nền Video YouTube 60FPS để ưu tiên băng thông cho AI & lưu trữ.';
        }

        this._speedState = {
          running: false,
          progress: 100,
          status: '✅ Hoàn tất kiểm tra tốc độ mạng!',
          result: {
            testedAt: new Date().toLocaleTimeString('vi-VN'),
            online: navigator.onLine !== false,
            pingMs,
            jitterMs,
            downloadMbps,
            estUploadMbps,
            effectiveType: conn?.effectiveType ? String(conn.effectiveType).toUpperCase() : 'Wi-Fi / LAN',
            grade,
            advice,
          },
        };
      } catch (err) {
        this._speedState = {
          running: false,
          progress: 0,
          status: '⚠️ Không thể đo tốc độ mạng lúc này: ' + (err?.message || err),
          result: null,
        };
      }
      this.refreshPanelUI();
    }

    // ------------------------------------------------------------------------
    // KHO THƯ VIỆN MÃ NGUỒN MỞ OFFLINE (TẢI THẬT · ĐO DUNG LƯỢNG · XÓA CHỦ ĐỘNG)
    // ------------------------------------------------------------------------
    async refreshOssLibrariesStatus(renderAfter = false) {
      if (this._ossState.checking) return this._ossState;
      this._ossState.checking = true;
      const items = {};
      let totalCachedBytes = 0;

      try {
        const ossCache = globalScope.caches?.open ? await globalScope.caches.open(OSS_CACHE_NAME) : null;
        let savedMeta = {};
        try {
          savedMeta = JSON.parse(localStorage.getItem(OSS_META_LS_KEY) || '{}') || {};
        } catch (_eM) {}

        for (const lib of OSS_LIBRARY_CATALOG) {
          let bytes = 0;
          let hitCount = 0;
          if (ossCache) {
            for (const url of lib.urls) {
              try {
                const match = await ossCache.match(url, { ignoreSearch: false });
                if (match) {
                  hitCount++;
                  const cl = Number(match.headers?.get?.('content-length') || 0);
                  if (cl > 0) {
                    bytes += cl;
                  } else {
                    const ab = await match.clone().arrayBuffer();
                    bytes += ab.byteLength || 0;
                  }
                }
              } catch (_eMatch) {}
            }
          }
          const downloaded = hitCount === lib.urls.length && hitCount > 0;
          if (!bytes && downloaded && savedMeta[lib.id]?.bytes) {
            bytes = Number(savedMeta[lib.id].bytes) || 0;
          }
          if (downloaded) totalCachedBytes += bytes;
          items[lib.id] = {
            downloaded,
            partial: hitCount > 0 && !downloaded,
            cachedBytes: bytes,
            updatedAt: savedMeta[lib.id]?.updatedAt || 0,
          };
        }
      } catch (_eAll) {}

      this._ossState = {
        ...this._ossState,
        checking: false,
        checked: true,
        totalCachedBytes,
        items,
      };
      if (renderAfter) this.refreshPanelUI();
      return this._ossState;
    }

    async downloadOssLibrary(libId, opts = {}) {
      const lib = OSS_LIBRARY_CATALOG.find((x) => x.id === libId);
      if (!lib) return false;
      if (!globalScope.caches?.open) {
        this.toast('⚠️ Trình duyệt hiện tại không hỗ trợ CacheStorage để lưu thư viện Offline.', 'warning');
        return false;
      }

      const ownAbort = !opts.signal;
      const ctrl = ownAbort && typeof AbortController !== 'undefined' ? new AbortController() : null;
      const signal = opts.signal || ctrl?.signal;
      if (ownAbort) {
        this._ossState.busyLibId = libId;
        this._ossState.abortCtrl = ctrl;
        this._ossState.statusMsg = `⏳ Đang tải ${lib.name} (${lib.version}) vào bộ nhớ Offline...`;
        this.refreshPanelUI();
      }

      try {
        const ossCache = await globalScope.caches.open(OSS_CACHE_NAME);
        let downloadedBytes = 0;
        for (const url of lib.urls) {
          if (signal?.aborted) throw new Error('USER_CANCELLED');
          const resp = await fetch(url, { mode: 'cors', cache: 'no-store', signal });
          if (!resp.ok) {
            throw new Error(`HTTP ${resp.status} khi tải ${url}`);
          }
          const buf = await resp.clone().arrayBuffer();
          downloadedBytes += buf.byteLength || 0;
          const headers = new Headers(resp.headers);
          if (!headers.get('content-length')) {
            headers.set('content-length', String(buf.byteLength));
          }
          const storedResp = new Response(buf, {
            status: resp.status,
            statusText: resp.statusText,
            headers,
          });
          await ossCache.put(url, storedResp);
        }

        let meta = {};
        try { meta = JSON.parse(localStorage.getItem(OSS_META_LS_KEY) || '{}') || {}; } catch (_e) {}
        meta[lib.id] = { bytes: downloadedBytes, updatedAt: Date.now(), version: lib.version };
        try { localStorage.setItem(OSS_META_LS_KEY, JSON.stringify(meta)); } catch (_e) {}

        await this.refreshOssLibrariesStatus(false);
        if (!opts.silent) {
          this._ossState.statusMsg = `✅ Đã tải xong ${lib.name} (${this.formatSize(downloadedBytes)}) — sẵn sàng chạy 100% Offline!`;
          this.toast(`✅ Đã tải ${lib.name} (${this.formatSize(downloadedBytes)}) về bộ nhớ máy!`, 'success');
        }
        return true;
      } catch (err) {
        if (err?.message === 'USER_CANCELLED' || err?.name === 'AbortError') {
          this._ossState.statusMsg = `🛑 Đã hủy tải ${lib.name}.`;
          if (!opts.silent) this.toast(`🛑 Đã hủy tải ${lib.name}.`, 'info');
        } else {
          this._ossState.statusMsg = `❌ Lỗi tải ${lib.name}: ${err?.message || err}`;
          if (!opts.silent) this.toast(`❌ Lỗi tải ${lib.name}: ${err?.message || err}`, 'error');
        }
        return false;
      } finally {
        if (ownAbort) {
          this._ossState.busyLibId = '';
          this._ossState.abortCtrl = null;
          this.refreshPanelUI();
        }
      }
    }

    async downloadOssBundle(mode = 'essential') {
      if (this._ossState.busyBatch) return;
      const targets = OSS_LIBRARY_CATALOG.filter((lib) => mode === 'all' || lib.essential);
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      this._ossState.busyBatch = true;
      this._ossState.abortCtrl = ctrl;

      let okCount = 0;
      for (let i = 0; i < targets.length; i++) {
        if (ctrl?.signal?.aborted) break;
        const lib = targets[i];
        this._ossState.busyLibId = lib.id;
        this._ossState.statusMsg = `⏳ Đang tải (${i + 1}/${targets.length}): ${lib.name}...`;
        this.refreshPanelUI();
        const ok = await this.downloadOssLibrary(lib.id, { silent: true, signal: ctrl?.signal });
        if (ok) okCount++;
      }

      this._ossState.busyBatch = false;
      this._ossState.busyLibId = '';
      this._ossState.abortCtrl = null;
      await this.refreshOssLibrariesStatus(false);
      this._ossState.statusMsg = ctrl?.signal?.aborted
        ? `🛑 Đã dừng giữa chừng (đã kịp lưu ${okCount}/${targets.length} thư viện).`
        : `✅ Đã tải xong ${okCount}/${targets.length} thư viện mã nguồn mở Offline!`;
      this.refreshPanelUI();
      this.toast(this._ossState.statusMsg, 'success');
    }

    cancelOssDownload() {
      try { this._ossState.abortCtrl?.abort(); } catch (_e) {}
    }

    async deleteOssLibrary(libId) {
      const lib = OSS_LIBRARY_CATALOG.find((x) => x.id === libId);
      if (!lib || !globalScope.caches?.open) return;
      try {
        const ossCache = await globalScope.caches.open(OSS_CACHE_NAME);
        for (const url of lib.urls) {
          await ossCache.delete(url);
        }
        // Xóa luôn bản sao CDN nếu nằm trong cache phụ của SW
        const cNames = await globalScope.caches.keys();
        for (const cn of cNames) {
          if (cn === OSS_CACHE_NAME) continue;
          const c = await globalScope.caches.open(cn);
          for (const url of lib.urls) {
            await c.delete(url);
          }
        }
        try {
          const meta = JSON.parse(localStorage.getItem(OSS_META_LS_KEY) || '{}') || {};
          delete meta[lib.id];
          localStorage.setItem(OSS_META_LS_KEY, JSON.stringify(meta));
        } catch (_eM) {}
        this._ossState.statusMsg = `🗑️ Đã xóa ${lib.name} khỏi bộ nhớ Offline.`;
        await this.refreshOssLibrariesStatus(false);
        await this.scanDeviceStorageAndFiles({ silent: true });
        this.toast(`🗑️ Đã xóa thư viện ${lib.name} để giải phóng dung lượng!`, 'info');
      } catch (err) {
        this.toast(`❌ Lỗi xóa thư viện: ${err?.message || err}`, 'error');
      }
    }

    async deleteAllOssLibraries() {
      const ok = globalScope.confirm('🗑️ Xóa toàn bộ thư viện mã nguồn mở đã tải trong Kho Offline?\n(Trang web vẫn hoạt động bình thường — khi cần sẽ tự nạp lại qua Internet.)');
      if (!ok) return;
      try {
        if (globalScope.caches?.delete) {
          await globalScope.caches.delete(OSS_CACHE_NAME);
        }
        try { localStorage.removeItem(OSS_META_LS_KEY); } catch (_e) {}
        this._ossState.statusMsg = '🗑️ Đã dọn sạch toàn bộ kho thư viện mã nguồn mở Offline.';
        await this.refreshOssLibrariesStatus(false);
        await this.scanDeviceStorageAndFiles({ silent: true });
        this.toast('🗑️ Đã xóa toàn bộ thư viện mã nguồn mở đã tải!', 'info');
      } catch (_e) {}
    }

    // ------------------------------------------------------------------------
    // QUẢN LÝ BỘ NHỚ MÁY & TỆP SIÊU CHI TIẾT TỪNG TỆP MỘT
    // ------------------------------------------------------------------------
    _classifyFileMeta(name, mimeHint = '', source = '') {
      const n = String(name || '');
      const dotIdx = n.lastIndexOf('.');
      const ext = dotIdx > 0 && dotIdx < n.length - 1 ? n.slice(dotIdx + 1).toLowerCase() : '';
      const lowerMime = String(mimeHint || '').toLowerCase();

      if (source === 'oss_cache') return { ext: ext || 'lib', category: 'oss', icon: '🧩', catLabel: 'Thư viện Mã nguồn mở' };
      if (/^(png|jpe?g|webp|gif|bmp|svg|heic)$/.test(ext) || lowerMime.startsWith('image/')) {
        return { ext: ext || 'img', category: 'image', icon: '🖼️', catLabel: 'Hình ảnh' };
      }
      if (/^(mp3|wav|m4a|ogg|flac|mp4|webm|mov|mkv)$/.test(ext) || lowerMime.startsWith('audio/') || lowerMime.startsWith('video/')) {
        return { ext: ext || 'media', category: 'media', icon: '🎵', catLabel: 'Âm thanh & Video' };
      }
      if (/^(pdf|docx?|xlsx?|pptx?|txt|md|epub|rtf|csv)$/.test(ext) || lowerMime.includes('pdf') || lowerMime.includes('word') || lowerMime.includes('document')) {
        return { ext: ext || 'doc', category: 'doc', icon: '📄', catLabel: 'Tài liệu & Sách' };
      }
      if (/^(ttf|otf|woff2?)$/.test(ext)) {
        return { ext: ext || 'font', category: 'oss', icon: '🖋️', catLabel: 'Font chữ' };
      }
      if (/^(json|db|idb|sqlite)$/.test(ext) || source === 'idb' || source === 'ls') {
        return { ext: ext || 'data', category: 'data', icon: '💾', catLabel: 'Dữ liệu App / JSON' };
      }
      return { ext: ext || 'file', category: 'other', icon: '📦', catLabel: 'Tệp khác' };
    }

    async pickMachineDirectory() {
      if (typeof globalScope.showDirectoryPicker === 'function') {
        try {
          let handle;
          try {
            handle = await globalScope.showDirectoryPicker({ mode: 'readwrite' });
          } catch (_eRw) {
            handle = await globalScope.showDirectoryPicker({ mode: 'read' });
          }
          if (handle) {
            this._machinePickedDirHandle = handle;
            this._machinePickedFiles = [];
            this._machinePickedName = handle.name || 'Thư mục máy';
            this._storageMode = 'machine';
            await this.scanDeviceStorageAndFiles();
            this.toast(`📂 Đã quét thư mục "${this._machinePickedName}" trên máy!`, 'success');
          }
          return;
        } catch (err) {
          if (err?.name === 'AbortError') return;
        }
      }
      // Fallback sang input chọn thư mục (webkitdirectory) cho trình duyệt/điện thoại không hỗ trợ showDirectoryPicker
      document.getElementById('inp-mod47-machine-dir-fallback')?.click();
    }

    async ingestFallbackDirectoryFiles(fileList) {
      const arr = Array.from(fileList || []);
      if (!arr.length) return;
      this._machinePickedDirHandle = null;
      this._machinePickedFiles = arr;
      const firstRel = arr[0]?.webkitRelativePath || '';
      this._machinePickedName = firstRel.includes('/') ? firstRel.split('/')[0] : `${arr.length} tệp từ máy`;
      this._storageMode = 'machine';
      await this.scanDeviceStorageAndFiles();
      this.toast(`📂 Đã nạp ${arr.length} tệp từ máy để kiểm tra chi tiết!`, 'success');
    }

    _isHiddenSystemEntry(name, isDir) {
      const n = String(name || '');
      const lower = n.toLowerCase();
      if (lower.startsWith('.')) return true;
      const sysDirs = new Set([
        'node_modules', 'electron', 'scripts', 'modules', 'autotester', 'assets',
        'dist-app', 'release', 'android', 'ios', '.git', '.github', '.vscode', '__pycache__',
      ]);
      if (isDir) return sysDirs.has(lower);
      const sysFiles = new Set([
        'index.html', 'yt_pip_frame.html', 'sw.js', 'manifest.json', 'favicon.ico',
        'package.json', 'package-lock.json', 'capacitor.config.json', 'streamfetcher.js',
        'nativeplayer.js', 'systemfontscale.js', 'miscfunhub.js',
      ]);
      if (sysFiles.has(lower)) return true;
      if (/^(mod\d+|i18n_lang_)/i.test(lower)) return true;
      if (/\.(js|cjs|mjs|css|ts|map|bat|cmd|ps1|sh)$/i.test(lower)) return true;
      return false;
    }

    async scanDeviceStorageAndFiles(opts = {}) {
      if (this._storageState.scanning) return;
      if (!opts.silent) {
        this._storageState.scanning = true;
        this.refreshPanelUI();
      }

      await this.refreshOssLibrariesStatus(false);

      const plat = this.detectPlatformInfo();
      const files = [];
      let systemBytes = 0;
      let userBytes = 0;
      let ossBytes = this._ossState.totalCachedBytes || 0;
      let quotaBytes = 0;
      let browserUsageBytes = 0;
      let opfsBytes = 0;
      let machineDiskInfo = null;

      // 0. Nếu chạy bản Desktop Electron -> lấy dung lượng thật từng ổ đĩa C:\ D:\ & RAM hệ thống
      if (globalScope.NoirDesktopLocalEngine?.getMachineStorageInfo) {
        try {
          machineDiskInfo = await globalScope.NoirDesktopLocalEngine.getMachineStorageInfo();
        } catch (_eElec) {}
      }

      // 1. Đo dung lượng Lõi Hệ Thống (Service Worker Core Caches) & liệt kê các tệp thư viện OSS đã tải
      try {
        if (globalScope.caches?.keys) {
          const cacheNames = await globalScope.caches.keys();
          for (const cname of cacheNames) {
            const cache = await globalScope.caches.open(cname);
            const reqs = await cache.keys();
            if (cname === OSS_CACHE_NAME) {
              for (const req of reqs) {
                try {
                  const resp = await cache.match(req);
                  const cl = Number(resp?.headers?.get?.('content-length') || 0);
                  let sz = cl;
                  if (!sz && resp) {
                    const ab = await resp.clone().arrayBuffer();
                    sz = ab.byteLength || 0;
                  }
                  const urlObj = new URL(req.url);
                  const fname = urlObj.pathname.split('/').filter(Boolean).pop() || req.url;
                  const meta = this._classifyFileMeta(fname, resp?.headers?.get?.('content-type') || '', 'oss_cache');
                  files.push({
                    id: `oss_${req.url}`,
                    source: 'oss_cache',
                    sourceLabel: 'Cache Mã nguồn mở',
                    folder: `Thư viện OSS (${urlObj.hostname})`,
                    fullPath: req.url,
                    name: fname,
                    ext: meta.ext,
                    category: 'oss',
                    icon: meta.icon,
                    mime: resp?.headers?.get?.('content-type') || 'application/javascript',
                    size: sz,
                    modifiedAt: Date.now(),
                    cacheName: OSS_CACHE_NAME,
                    cacheUrl: req.url,
                    deletable: true,
                  });
                } catch (_eOssItem) {}
              }
            } else {
              for (const req of reqs) {
                try {
                  const resp = await cache.match(req);
                  const cl = Number(resp?.headers?.get?.('content-length') || 0);
                  if (cl > 0) systemBytes += cl;
                  else if (resp) {
                    const blob = await resp.clone().blob();
                    systemBytes += blob.size || 0;
                  }
                } catch (_eCm) {}
              }
            }
          }
        }
      } catch (_eCache) {}

      if (systemBytes < 500000) {
        systemBytes = Math.max(systemBytes, 14.5 * 1024 * 1024);
      }

      // 2. Đo dung lượng trình duyệt cấp phát cho thiết bị (navigator.storage.estimate)
      try {
        if (navigator.storage?.estimate) {
          const est = await navigator.storage.estimate();
          quotaBytes = Number(est.quota || 0);
          browserUsageBytes = Number(est.usage || 0);
          const estIdb = Math.max(0, browserUsageBytes - (est.usageDetails?.caches || 0));
          if (estIdb > 0) userBytes += estIdb;
        }
      } catch (_eEst) {}

      // 2B. Quét Origin Private File System (OPFS — kho tệp riêng của trình duyệt/thiết bị)
      try {
        if (navigator.storage?.getDirectory) {
          const opfsRoot = await navigator.storage.getDirectory();
          const walkOpfs = async (dir, relPath, depth = 0) => {
            if (!dir || depth > 5 || files.length > 900) return;
            for await (const [name, entry] of dir.entries()) {
              if (entry.kind === 'directory') {
                await walkOpfs(entry, relPath ? `${relPath}/${name}` : name, depth + 1);
              } else {
                try {
                  const f = await entry.getFile();
                  opfsBytes += f.size || 0;
                  const meta = this._classifyFileMeta(name, f.type, 'opfs');
                  files.push({
                    id: `opfs_${relPath}_${name}`,
                    source: 'opfs',
                    sourceLabel: 'Bộ nhớ riêng OPFS',
                    folder: relPath ? `OPFS/${relPath}` : 'OPFS (Thư mục gốc)',
                    fullPath: relPath ? `OPFS/${relPath}/${name}` : `OPFS/${name}`,
                    name,
                    ext: meta.ext,
                    category: meta.category,
                    icon: meta.icon,
                    mime: f.type || 'application/octet-stream',
                    size: f.size || 0,
                    modifiedAt: f.lastModified || Date.now(),
                    parentHandle: dir,
                    entryHandle: entry,
                    deletable: true,
                  });
                } catch (_eOf) {}
              }
            }
          };
          await walkOpfs(opfsRoot, '', 0);
        }
      } catch (_eOpfs) {}

      // 3. Quét các khóa LocalStorage quan trọng (>= 512 bytes) để hiển thị chi tiết
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k) continue;
          const v = localStorage.getItem(k) || '';
          const sz = (k.length + v.length) * 2;
          if (sz >= 512) {
            files.push({
              id: `ls_${k}`,
              source: 'ls',
              sourceLabel: 'LocalStorage',
              folder: 'Bộ nhớ nhanh (LocalStorage)',
              fullPath: `localStorage/${k}`,
              name: `${k}.json`,
              lsKey: k,
              ext: 'json',
              category: 'data',
              icon: '🔑',
              mime: 'application/json',
              size: sz,
              modifiedAt: Date.now(),
              deletable: !/api_key|vault|gemini/i.test(k),
            });
          }
        }
      } catch (_eLs) {}

      // 4. Quét Thư mục Làm việc (Mod 05) + Thư mục Máy người dùng tự chọn (tới 10 cấp!)
      const walkDiskHandle = async (dirHandle, relFolder, sourceTag, sourceLabel, hideAppSys, depth = 0) => {
        if (!dirHandle || depth > 10 || files.length > 1500) return 0;
        let bytesAcc = 0;
        try {
          for await (const [name, entry] of dirHandle.entries()) {
            const isDir = entry.kind === 'directory';
            if (hideAppSys && this._isHiddenSystemEntry(name, isDir)) continue;
            if (!hideAppSys && (name === '$RECYCLE.BIN' || name === 'System Volume Information')) continue;
            if (isDir) {
              bytesAcc += await walkDiskHandle(
                entry,
                relFolder ? `${relFolder}/${name}` : name,
                sourceTag,
                sourceLabel,
                hideAppSys,
                depth + 1
              );
            } else {
              try {
                const f = await entry.getFile();
                const sz = f.size || 0;
                bytesAcc += sz;
                const isProtectedSys = hideAppSys ? false : this._isHiddenSystemEntry(name, false);
                const meta = this._classifyFileMeta(name, f.type, sourceTag);
                files.push({
                  id: `${sourceTag}_${relFolder}_${name}_${f.lastModified}`,
                  source: sourceTag,
                  sourceLabel,
                  folder: relFolder || (sourceTag === 'machine_dir' ? (this._machinePickedName || 'Thư mục máy') : 'Thư mục Workspace'),
                  fullPath: relFolder ? `${relFolder}/${name}` : name,
                  name,
                  ext: meta.ext,
                  category: meta.category,
                  icon: isProtectedSys ? '🔒' : meta.icon,
                  mime: f.type || 'application/octet-stream',
                  size: sz,
                  modifiedAt: f.lastModified || Date.now(),
                  parentHandle: dirHandle,
                  entryHandle: entry,
                  deletable: !isProtectedSys,
                  isProtectedSys,
                });
              } catch (_eF) {}
            }
          }
        } catch (_eDir) {}
        return bytesAcc;
      };

      if (!plat.isGuest && plat.dirHandle) {
        userBytes += await walkDiskHandle(plat.dirHandle, '', 'disk', 'Thư mục gốc App', true, 0);
      }
      if (this._machinePickedDirHandle) {
        const pickedBytes = await walkDiskHandle(this._machinePickedDirHandle, this._machinePickedName || 'Ổ đĩa / Thư mục máy', 'machine_dir', 'Thư mục trên máy', false, 0);
        if (this._machinePickedDirHandle !== plat.dirHandle) {
          userBytes += pickedBytes;
        }
      } else if (Array.isArray(this._machinePickedFiles) && this._machinePickedFiles.length) {
        for (let i = 0; i < Math.min(1200, this._machinePickedFiles.length); i++) {
          const f = this._machinePickedFiles[i];
          const rel = f.webkitRelativePath || f.name;
          const parts = rel.split('/');
          parts.pop();
          const folder = parts.join('/') || this._machinePickedName || 'Tệp chọn từ máy';
          const meta = this._classifyFileMeta(f.name, f.type, 'picked_file');
          userBytes += f.size || 0;
          files.push({
            id: `picked_${i}_${f.name}_${f.lastModified}`,
            source: 'picked_file',
            sourceLabel: 'Tệp trên máy (Chỉ đọc)',
            folder,
            fullPath: rel,
            name: f.name,
            ext: meta.ext,
            category: meta.category,
            icon: meta.icon,
            mime: f.type || 'application/octet-stream',
            size: f.size || 0,
            modifiedAt: f.lastModified || Date.now(),
            fileObj: f,
            deletable: false,
          });
        }
      }

      // 5. Quét toàn bộ IndexedDB của ứng dụng (ĐăngScammer, ĐăngLườiChépTay, Nhạc MP3, Ảnh nền, Truyện...)
      try {
        if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
          const dbs = await indexedDB.databases();
          for (const dbInfo of (dbs || []).slice(0, 12)) {
            const dbName = dbInfo?.name;
            if (!dbName) continue;
            await new Promise((resolve) => {
              try {
                const req = indexedDB.open(dbName);
                req.onsuccess = () => {
                  const db = req.result;
                  const stores = Array.from(db.objectStoreNames || []);
                  if (!stores.length) { db.close(); return resolve(); }
                  let pending = stores.length;
                  const doneStore = () => { if (--pending <= 0) { db.close(); resolve(); } };
                  stores.forEach((storeName) => {
                    try {
                      const tx = db.transaction(storeName, 'readonly');
                      const st = tx.objectStore(storeName);
                      const curReq = st.openCursor();
                      let count = 0;
                      curReq.onsuccess = (ev) => {
                        const cursor = ev.target.result;
                        if (!cursor || count >= 60) return doneStore();
                        count++;
                        const val = cursor.value;
                        let sz = 0;
                        let mime = 'application/json';
                        let displayName = String(cursor.key || `item_${count}`);
                        let modAt = Date.now();
                        if (val instanceof Blob) {
                          sz = val.size;
                          mime = val.type || 'application/octet-stream';
                          displayName = val.name || displayName;
                          modAt = val.lastModified || modAt;
                        } else if (val && typeof val === 'object') {
                          if (val.blob instanceof Blob) {
                            sz += val.blob.size;
                            mime = val.blob.type || val.mimeType || mime;
                          } else if (val.file instanceof Blob) {
                            sz += val.file.size;
                            mime = val.file.type || mime;
                          } else if (val.data instanceof ArrayBuffer || ArrayBuffer.isView(val.data)) {
                            sz = val.data.byteLength || 512;
                            mime = 'application/octet-stream';
                          } else {
                            try { sz = new Blob([JSON.stringify(val)]).size; } catch (_eS) { sz = 512; }
                          }
                          displayName = val.name || val.title || val.fileName || val.label || displayName;
                          modAt = val.updatedAt || val.savedAt || val.createdAt || modAt;
                        } else if (typeof val === 'string') {
                          sz = val.length * 2;
                        }
                        if (sz >= 1024) {
                          const isFontCache = /DangLovePDF_FontCache|NoirDangLuoiFonts/i.test(dbName);
                          const meta = this._classifyFileMeta(displayName, mime, isFontCache ? 'oss_cache' : 'idb');
                          files.push({
                            id: `idb_${dbName}_${storeName}_${String(cursor.key)}`,
                            source: 'idb',
                            sourceLabel: 'Kho IndexedDB',
                            folder: `IndexedDB / ${dbName} / ${storeName}`,
                            fullPath: `indexedDB://${dbName}/${storeName}/${String(cursor.key)}`,
                            name: String(displayName).slice(0, 110),
                            ext: meta.ext,
                            category: meta.category,
                            icon: meta.icon,
                            mime,
                            size: sz,
                            modifiedAt: typeof modAt === 'number' ? modAt : Date.parse(modAt) || Date.now(),
                            dbName,
                            storeName,
                            keyName: cursor.key,
                            deletable: true,
                          });
                        }
                        cursor.continue();
                      };
                      curReq.onerror = doneStore;
                    } catch (_eTx) { doneStore(); }
                  });
                };
                req.onerror = () => resolve();
              } catch (_eOpen) { resolve(); }
            });
          }
        }
      } catch (_eIdb) {}

      if (userBytes === 0) {
        userBytes = files.filter((f) => f.source !== 'oss_cache').reduce((s, f) => s + (f.size || 0), 0);
      }

      this._storageState = {
        ...this._storageState,
        scanning: false,
        scanned: true,
        platformLabel: plat.label,
        isGuestWeb: plat.isGuest && !plat.isElectron && !plat.isCapacitor,
        hasDiskFolder: Boolean(!plat.isGuest && plat.dirHandle),
        diskFolderName: plat.dirHandle?.name || '',
        systemBytes,
        userBytes,
        ossBytes,
        quotaBytes,
        browserUsageBytes,
        opfsBytes,
        machineDiskInfo,
        files,
        selectedIds: new Set(),
      };
      this.refreshPanelUI();
    }

    async _readFileRecordPayload(fileRec) {
      if (!fileRec) return { blob: null, textPreview: '' };
      try {
        if ((fileRec.source === 'disk' || fileRec.source === 'machine_dir') && fileRec.entryHandle?.getFile) {
          const f = await fileRec.entryHandle.getFile();
          let textPreview = '';
          if (f.size <= 300000 && /^(txt|md|json|csv|js|html|css|log|py|xml)$/i.test(fileRec.ext || '')) {
            textPreview = (await f.text()).slice(0, 2200);
          }
          return { blob: f, textPreview };
        }
        if (fileRec.source === 'picked_file' && fileRec.fileObj) {
          const f = fileRec.fileObj;
          let textPreview = '';
          if (f.size <= 300000 && /^(txt|md|json|csv|js|html|css|log|py|xml)$/i.test(fileRec.ext || '')) {
            textPreview = (await f.text()).slice(0, 2200);
          }
          return { blob: f, textPreview };
        }
        if (fileRec.source === 'opfs' && fileRec.entryHandle?.getFile) {
          const f = await fileRec.entryHandle.getFile();
          return { blob: f, textPreview: '' };
        }
        if (fileRec.source === 'oss_cache' && fileRec.cacheUrl && globalScope.caches?.open) {
          const c = await globalScope.caches.open(OSS_CACHE_NAME);
          const resp = await c.match(fileRec.cacheUrl);
          if (resp) {
            const b = await resp.blob();
            return { blob: b, textPreview: `Cache CDN URL: ${fileRec.cacheUrl}` };
          }
        }
        if (fileRec.source === 'ls' && fileRec.lsKey) {
          const raw = localStorage.getItem(fileRec.lsKey) || '';
          return {
            blob: new Blob([raw], { type: 'application/json;charset=utf-8' }),
            textPreview: raw.slice(0, 2200),
          };
        }
        if (fileRec.source === 'idb' && fileRec.dbName && fileRec.storeName) {
          const val = await new Promise((resolve) => {
            const req = indexedDB.open(fileRec.dbName);
            req.onsuccess = () => {
              const db = req.result;
              try {
                const tx = db.transaction(fileRec.storeName, 'readonly');
                const getReq = tx.objectStore(fileRec.storeName).get(fileRec.keyName);
                getReq.onsuccess = () => { db.close(); resolve(getReq.result); };
                getReq.onerror = () => { db.close(); resolve(null); };
              } catch (_eG) { db.close(); resolve(null); }
            };
            req.onerror = () => resolve(null);
          });
          if (val instanceof Blob) return { blob: val, textPreview: '' };
          if (val?.blob instanceof Blob) return { blob: val.blob, textPreview: `Trường đối tượng: ${Object.keys(val).join(', ')}` };
          if (val?.file instanceof Blob) return { blob: val.file, textPreview: `Trường đối tượng: ${Object.keys(val).join(', ')}` };
          if (val != null) {
            const jsonStr = typeof val === 'string' ? val : JSON.stringify(val, null, 2);
            return {
              blob: new Blob([jsonStr], { type: 'application/json;charset=utf-8' }),
              textPreview: jsonStr.slice(0, 2200),
            };
          }
        }
      } catch (_eRead) {}
      return { blob: null, textPreview: '' };
    }

    async downloadSingleFile(fileId) {
      const fileRec = this._storageState.files.find((f) => f.id === fileId);
      if (!fileRec) return;
      const { blob } = await this._readFileRecordPayload(fileRec);
      if (!blob) {
        return this.toast('⚠️ Không đọc được nội dung tệp để tải xuống.', 'warning');
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileRec.name || 'file_backup';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_e) {} }, 2500);
      this.toast(`⬇️ Đã tải bản sao tệp "${fileRec.name}"!`, 'success', 2400);
    }

    async _performDeleteFiles(targets) {
      let deletedCount = 0;
      for (const f of targets) {
        try {
          if ((f.source === 'disk' || f.source === 'machine_dir' || f.source === 'opfs') && f.parentHandle?.removeEntry) {
            await f.parentHandle.removeEntry(f.name);
            deletedCount++;
          } else if (f.source === 'oss_cache' && f.cacheUrl && globalScope.caches?.open) {
            const c = await globalScope.caches.open(f.cacheName || OSS_CACHE_NAME);
            if (await c.delete(f.cacheUrl)) deletedCount++;
          } else if (f.source === 'ls' && f.lsKey) {
            localStorage.removeItem(f.lsKey);
            deletedCount++;
          } else if (f.source === 'idb' && f.dbName && f.storeName) {
            await new Promise((resolve) => {
              const req = indexedDB.open(f.dbName);
              req.onsuccess = () => {
                const db = req.result;
                try {
                  const tx = db.transaction(f.storeName, 'readwrite');
                  tx.objectStore(f.storeName).delete(f.keyName);
                  tx.oncomplete = () => { db.close(); deletedCount++; resolve(); };
                  tx.onerror = () => { db.close(); resolve(); };
                } catch (_eD) { db.close(); resolve(); }
              };
              req.onerror = () => resolve();
            });
          }
        } catch (_eDel) {}
      }
      return deletedCount;
    }

    async deleteSingleFile(fileId) {
      const f = this._storageState.files.find((x) => x.id === fileId);
      if (!f || !f.deletable) {
        return this.toast('🔒 Tệp này được hệ thống bảo vệ hoặc đang ở chế độ chỉ đọc.', 'warning');
      }
      const ok = globalScope.confirm(
        `🗑️ Bạn muốn XÓA VĨNH VIỄN tệp:\n"${f.name}" (${this.formatSize(f.size)})\ntrong ${f.folder}?`
      );
      if (!ok) return;
      const done = await this._performDeleteFiles([f]);
      if (done > 0) {
        this.toast(`🗑️ Đã xóa "${f.name}" (${this.formatSize(f.size)})!`, 'success', 2600);
        await this.scanDeviceStorageAndFiles({ silent: true });
        this.refreshPanelUI();
      } else {
        this.toast('⚠️ Không thể xóa tệp (có thể thư mục chỉ cấp quyền Chỉ đọc).', 'warning');
      }
    }

    async deleteSelectedStorageFiles() {
      const sel = this._storageState.selectedIds;
      if (!sel || sel.size === 0) return;
      const targets = this._storageState.files.filter((f) => f.deletable && sel.has(f.id));
      if (!targets.length) return;

      const totalSz = targets.reduce((s, f) => s + (f.size || 0), 0);
      const ok = globalScope.confirm(
        `⚠️ Bạn có chắc chắn muốn XÓA VĨNH VIỄN ${targets.length} tệp đã chọn (giải phóng ${this.formatSize(totalSz)})?\n(Tệp lõi hệ thống không bao giờ bị ảnh hưởng.)`
      );
      if (!ok) return;

      const deletedCount = await this._performDeleteFiles(targets);
      NS.utils?.showToast?.(`🗑️ Đã xóa thành công ${deletedCount}/${targets.length} tệp!`, 'success', 3200);
      await this.scanDeviceStorageAndFiles();
    }

    async openFileInspectorModal(fileId) {
      const f = this._storageState.files.find((x) => x.id === fileId);
      if (!f) return;
      document.getElementById('modal-mod47-file-inspector')?.remove();

      const { blob, textPreview } = await this._readFileRecordPayload(f);
      let previewHtml = '<div class="text-xs text-zinc-400">Không có bản xem trước nội dung cho định dạng nhị phân này (bạn vẫn có thể tải xuống bản sao để mở).</div>';
      let blobUrlToRevoke = '';

      if (blob && /^image\//i.test(blob.type || f.mime || '')) {
        blobUrlToRevoke = URL.createObjectURL(blob);
        previewHtml = `<img src="${blobUrlToRevoke}" alt="" class="max-h-[42dvh] mx-auto rounded-xl border border-zinc-700 object-contain" />`;
      } else if (blob && /^audio\//i.test(blob.type || f.mime || '')) {
        blobUrlToRevoke = URL.createObjectURL(blob);
        previewHtml = `<audio controls src="${blobUrlToRevoke}" class="w-full"></audio>`;
      } else if (blob && /^video\//i.test(blob.type || f.mime || '')) {
        blobUrlToRevoke = URL.createObjectURL(blob);
        previewHtml = `<video controls src="${blobUrlToRevoke}" class="max-h-[42dvh] w-full rounded-xl bg-black"></video>`;
      } else if (textPreview) {
        previewHtml = `<pre class="max-h-[38dvh] overflow-auto p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-[11px] font-mono text-emerald-200 whitespace-pre-wrap break-all">${escHtml(textPreview)}</pre>`;
      }

      const modal = document.createElement('div');
      modal.id = 'modal-mod47-file-inspector';
      modal.className = 'fixed inset-0 z-[2147483610] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 text-zinc-100';
      modal.style.cssText = 'position:fixed;inset:0;width:100%;max-width:100vw;height:100dvh;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.innerHTML = `
        <div class="w-full max-w-2xl max-h-[92dvh] rounded-2xl border border-cyan-500/50 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden">
          <div class="px-4 py-3 border-b border-zinc-800 bg-zinc-900 flex items-center justify-between gap-2 shrink-0">
            <div class="min-w-0">
              <h3 class="text-sm sm:text-base font-bold text-cyan-200 truncate">${f.icon} ${escHtml(f.name)}</h3>
              <div class="text-[11px] text-zinc-400 truncate">📁 ${escHtml(f.fullPath || f.folder)}</div>
            </div>
            <button type="button" id="btn-mod47-insp-close" data-at-expect="closes:#modal-mod47-file-inspector" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shrink-0 cursor-pointer">✕ Đóng</button>
          </div>
          <div class="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs">
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div class="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800"><div class="text-zinc-400 text-[10.5px]">Dung lượng chính xác</div><div class="font-bold text-amber-300 mt-0.5">${this.formatSize(f.size)} (${Number(f.size || 0).toLocaleString('vi-VN')} B)</div></div>
              <div class="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800"><div class="text-zinc-400 text-[10.5px]">Nguồn kho</div><div class="font-bold text-cyan-300 mt-0.5">${escHtml(f.sourceLabel || f.source)}</div></div>
              <div class="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800"><div class="text-zinc-400 text-[10.5px]">Định dạng / MIME</div><div class="font-bold text-zinc-200 mt-0.5 truncate">${escHtml(f.ext?.toUpperCase() || 'FILE')} · ${escHtml(f.mime || '—')}</div></div>
              <div class="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800"><div class="text-zinc-400 text-[10.5px]">Cập nhật lần cuối</div><div class="font-bold text-zinc-200 mt-0.5">${escHtml(this.formatDate(f.modifiedAt))}</div></div>
            </div>
            <div class="space-y-1.5">
              <div class="font-bold text-emerald-300">👁️ Xem trước / Cấu trúc tệp:</div>
              ${previewHtml}
            </div>
          </div>
          <div class="px-4 py-2.5 border-t border-zinc-800 bg-zinc-900/90 flex items-center justify-end gap-2 shrink-0">
            ${blob ? '<button type="button" id="btn-mod47-insp-dl" class="px-3.5 py-2 min-h-[36px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">⬇️ Tải bản sao</button>' : ''}
            ${f.deletable ? '<button type="button" id="btn-mod47-insp-del" class="px-3.5 py-2 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">🗑️ Xóa tệp này</button>' : ''}
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      NS.i18n?.translateElement?.(modal);

      const closeInsp = () => {
        if (blobUrlToRevoke) {
          try { URL.revokeObjectURL(blobUrlToRevoke); } catch (_e) {}
        }
        modal.remove();
      };
      modal.querySelector('#btn-mod47-insp-close')?.addEventListener('click', closeInsp);
      modal.querySelector('#btn-mod47-insp-dl')?.addEventListener('click', () => this.downloadSingleFile(f.id));
      modal.querySelector('#btn-mod47-insp-del')?.addEventListener('click', async () => {
        closeInsp();
        await this.deleteSingleFile(f.id);
      });
    }

    _getFilteredSortedStorageFiles() {
      const st = this._storageState;
      const q = String(st.searchQuery || '').trim().toLowerCase();
      let arr = (st.files || []).filter((f) => {
        if (st.folderFilter !== 'all' && f.folder !== st.folderFilter) return false;
        if (st.sourceFilter && st.sourceFilter !== 'all' && f.source !== st.sourceFilter) return false;
        if (st.categoryFilter && st.categoryFilter !== 'all' && f.category !== st.categoryFilter) return false;
        if (q && !`${f.name} ${f.folder} ${f.fullPath}`.toLowerCase().includes(q)) return false;
        return true;
      });
      const sort = st.sortBy || 'size_desc';
      arr = arr.slice().sort((a, b) => {
        if (sort === 'size_desc') return (b.size || 0) - (a.size || 0);
        if (sort === 'size_asc') return (a.size || 0) - (b.size || 0);
        if (sort === 'date_desc') return (b.modifiedAt || 0) - (a.modifiedAt || 0);
        if (sort === 'date_asc') return (a.modifiedAt || 0) - (b.modifiedAt || 0);
        return String(a.name || '').localeCompare(String(b.name || ''));
      });
      return arr;
    }

    _renderSpeedTabHtml() {
      const sp = this._speedState;
      const r = sp.result;
      return `
        <div class="space-y-3">
          <div class="p-4 rounded-2xl bg-zinc-950/85 border border-sky-500/40 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div class="text-sm font-black text-sky-300">📶 Kiểm Tra Tốc Độ Mạng Thực Tế (Ping · Jitter · Tải xuống)</div>
                <div class="text-xs text-zinc-400">Đo trực tiếp qua máy chủ biên toàn cầu (Cloudflare Edge) — chỉ chạy khi bạn bấm nút.</div>
              </div>
              <button type="button" id="btn-mod47-run-speedtest" ${sp.running ? 'disabled' : ''} class="px-4 py-2 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:brightness-110 text-white font-black text-xs shadow-lg cursor-pointer">
                ${sp.running ? '⏳ Đang đo tốc độ...' : '🚀 Chạy kiểm tra tốc độ mạng ngay'}
              </button>
            </div>
            ${sp.running || sp.status ? `
              <div class="space-y-1.5">
                <div class="w-full h-2.5 rounded-full bg-zinc-800 overflow-hidden">
                  <div id="mod47-speed-bar" class="h-full bg-gradient-to-r from-emerald-400 via-sky-400 to-violet-400 transition-all" style="width:${sp.progress}%"></div>
                </div>
                <div id="mod47-speed-status" class="text-xs font-bold text-cyan-300">${escHtml(sp.status)}</div>
              </div>
            ` : ''}
          </div>

          ${r ? `
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div class="p-3 rounded-xl bg-gradient-to-br from-emerald-950/70 to-zinc-950 border border-emerald-500/45">
                <div class="text-[11px] font-bold text-emerald-300">⬇️ Tốc độ Tải xuống</div>
                <div class="text-xl font-black text-white mt-0.5">${r.downloadMbps} <span class="text-xs font-bold text-emerald-300">Mbps</span></div>
              </div>
              <div class="p-3 rounded-xl bg-gradient-to-br from-sky-950/70 to-zinc-950 border border-sky-500/45">
                <div class="text-[11px] font-bold text-sky-300">📡 Độ trễ (Ping)</div>
                <div class="text-xl font-black text-white mt-0.5">${r.pingMs ?? '—'} <span class="text-xs font-bold text-sky-300">ms</span></div>
              </div>
              <div class="p-3 rounded-xl bg-gradient-to-br from-violet-950/70 to-zinc-950 border border-violet-500/45">
                <div class="text-[11px] font-bold text-violet-300">〰️ Dao động (Jitter)</div>
                <div class="text-xl font-black text-white mt-0.5">${r.jitterMs} <span class="text-xs font-bold text-violet-300">ms</span></div>
              </div>
              <div class="p-3 rounded-xl bg-gradient-to-br from-amber-950/70 to-zinc-950 border border-amber-500/45">
                <div class="text-[11px] font-bold text-amber-300">⬆️ Tải lên (ước tính)</div>
                <div class="text-xl font-black text-white mt-0.5">~${r.estUploadMbps} <span class="text-xs font-bold text-amber-300">Mbps</span></div>
              </div>
            </div>
            <div class="p-3.5 rounded-xl bg-zinc-950/85 border border-emerald-500/35 space-y-1 text-xs">
              <div class="font-black text-white">${escHtml(r.grade)}</div>
              <div class="text-zinc-300">${escHtml(r.advice)}</div>
              <div class="text-[11px] text-zinc-400">Loại mạng thiết bị báo: <b>${escHtml(r.effectiveType)}</b> · Đo lúc: ${escHtml(r.testedAt)}</div>
            </div>
          ` : ''}
        </div>
      `;
    }

    _renderOssToolbarHtml() {
      const oss = this._ossState;
      const libs = OSS_LIBRARY_CATALOG;
      const downloadedCount = libs.filter((l) => oss.items[l.id]?.downloaded).length;
      const isBusy = Boolean(oss.busyBatch || oss.busyLibId);

      return `
        <div id="mod47-oss-toolbar" class="w-full max-w-full min-w-0 overflow-hidden p-3 sm:p-4 rounded-2xl bg-zinc-950/90 border border-indigo-500/45 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div class="min-w-0 w-full">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-sm font-bold text-indigo-300">🧩 Thanh Công Cụ Thư Viện Mã Nguồn Mở Offline (Miễn phí trọn đời)</span>
                <span class="px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/50 text-indigo-200 text-[10.5px] font-bold whitespace-nowrap">
                  ${downloadedCount}/${libs.length} đã lưu · ${this.formatSize(oss.totalCachedBytes)}
                </span>
              </div>
              <p class="text-[11px] text-zinc-400 mt-0.5">Chủ động tải về để chạy 100% không cần Internet hoặc xóa từng thư viện bất kỳ lúc nào để giải phóng bộ nhớ máy.</p>
            </div>
          </div>

          <!-- Dải nút thao tác đặt sẵn (vuốt ngang mượt trên Mobile) -->
          <div class="noir-m-scroll-x w-full max-w-full min-w-0 flex items-center gap-1.5 overflow-x-auto flex-nowrap pb-1">
            <button type="button" id="btn-mod47-oss-check" ${oss.checking || isBusy ? 'disabled' : ''} class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[34px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-100 text-xs font-bold cursor-pointer">
              ${oss.checking ? '⏳ Đang kiểm tra...' : '🔍 Kiểm tra thư viện Offline'}
            </button>
            <button type="button" id="btn-mod47-oss-dl-essential" ${isBusy ? 'disabled' : ''} class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[34px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shadow">
              ⬇️ Tải Bộ Thiết Yếu (~3 MB)
            </button>
            <button type="button" id="btn-mod47-oss-dl-all" ${isBusy ? 'disabled' : ''} class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[34px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer">
              📦 Tải Tất Cả (${libs.length} gói)
            </button>
            ${isBusy ? '<button type="button" id="btn-mod47-oss-cancel" class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[34px] rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold cursor-pointer">✕ Hủy tải</button>' : ''}
            <button type="button" id="btn-mod47-oss-del-all" ${isBusy || downloadedCount === 0 ? 'disabled' : ''} class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[34px] rounded-xl border text-xs font-bold cursor-pointer ${downloadedCount > 0 ? 'bg-rose-950/75 hover:bg-rose-600 border-rose-500/50 text-rose-200' : 'bg-zinc-900 border-zinc-800 text-zinc-500 cursor-not-allowed'}">
              🗑️ Xóa Hết Đã Tải
            </button>
          </div>

          ${oss.statusMsg ? `<div class="px-3 py-2 rounded-xl bg-zinc-900 border border-indigo-500/35 text-xs font-bold text-cyan-200">${escHtml(oss.statusMsg)}</div>` : ''}

          <!-- Danh sách 15 thư viện có thanh cuộn dọc gọn gàng -->
          <div class="max-h-72 overflow-y-auto pr-1 grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            ${libs.map((lib) => {
              const info = oss.items[lib.id] || {};
              const isDown = Boolean(info.downloaded);
              const isCurBusy = oss.busyLibId === lib.id;
              return `
                <div class="p-2.5 rounded-xl border ${isDown ? 'border-emerald-500/45 bg-emerald-950/20' : 'border-zinc-800 bg-zinc-900/75'} flex flex-col justify-between gap-2">
                  <div class="min-w-0 space-y-1">
                    <div class="flex items-center justify-between gap-1.5">
                      <span class="font-bold text-zinc-100 truncate">${escHtml(lib.name)} <span class="text-[10px] text-zinc-400 font-normal">v${escHtml(lib.version)}</span></span>
                      <span class="px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-[10px] font-bold text-amber-300 shrink-0">${escHtml(lib.license)}</span>
                    </div>
                    <div class="text-[10.5px] text-cyan-300">${escHtml(lib.mods)} · ${lib.essential ? '⭐ Thiết yếu' : escHtml(lib.category)}</div>
                    <div class="text-[11px] text-zinc-400 leading-snug">${escHtml(lib.desc)}</div>
                  </div>
                  <div class="flex items-center justify-between gap-2 pt-1.5 border-t border-zinc-800/70">
                    <span class="text-[10.5px] font-bold ${isDown ? 'text-emerald-300' : 'text-zinc-400'}">
                      ${isCurBusy ? '⏳ Đang tải...' : isDown ? `🟢 Offline (${this.formatSize(info.cachedBytes || lib.estKB * 1024)})` : `⚪ ~${this.formatSize(lib.estKB * 1024)}`}
                    </span>
                    <div class="flex items-center gap-1.5 shrink-0">
                      <button type="button" data-mod47-oss-dl="${lib.id}" ${isBusy ? 'disabled' : ''} class="px-2.5 py-1 min-h-[30px] rounded-lg ${isDown ? 'bg-zinc-800 hover:bg-sky-700 text-sky-200' : 'bg-emerald-600 hover:bg-emerald-500 text-white'} text-[11px] font-bold cursor-pointer">
                        ${isDown ? '↻ Cập nhật' : '⬇️ Tải về'}
                      </button>
                      ${isDown ? `<button type="button" data-mod47-oss-del="${lib.id}" ${isBusy ? 'disabled' : ''} class="px-2.5 py-1 min-h-[30px] rounded-lg bg-rose-950/80 hover:bg-rose-600 border border-rose-500/40 text-rose-200 text-[11px] font-bold cursor-pointer">🗑️ Xóa</button>` : ''}
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    _renderStorageTabHtml() {
      const st = this._storageState;
      const mode = this._storageMode || 'app';
      const totalUsed = Math.max(1, (st.systemBytes || 0) + (st.userBytes || 0) + (st.ossBytes || 0));
      const sysPct = Math.round(((st.systemBytes || 0) / totalUsed) * 100);
      const ossPct = Math.round(((st.ossBytes || 0) / totalUsed) * 100);
      const usrPct = Math.max(0, 100 - sysPct - ossPct);

      const allFiles = st.files || [];
      const folders = ['all', ...new Set(allFiles.map((f) => f.folder))];
      const visibleFiles = this._getFilteredSortedStorageFiles();
      const deletableVisible = visibleFiles.filter((f) => f.deletable);

      const catStats = [
        { id: 'all', label: 'Tất cả', count: allFiles.length, bytes: allFiles.reduce((s, f) => s + (f.size || 0), 0) },
        { id: 'doc', label: '📄 Tài liệu', count: allFiles.filter((f) => f.category === 'doc').length, bytes: allFiles.filter((f) => f.category === 'doc').reduce((s, f) => s + (f.size || 0), 0) },
        { id: 'image', label: '🖼️ Hình ảnh', count: allFiles.filter((f) => f.category === 'image').length, bytes: allFiles.filter((f) => f.category === 'image').reduce((s, f) => s + (f.size || 0), 0) },
        { id: 'media', label: '🎵 Media', count: allFiles.filter((f) => f.category === 'media').length, bytes: allFiles.filter((f) => f.category === 'media').reduce((s, f) => s + (f.size || 0), 0) },
        { id: 'oss', label: '🧩 Mã nguồn mở/Font', count: allFiles.filter((f) => f.category === 'oss').length, bytes: allFiles.filter((f) => f.category === 'oss').reduce((s, f) => s + (f.size || 0), 0) },
        { id: 'data', label: '💾 Dữ liệu/JSON', count: allFiles.filter((f) => f.category === 'data').length, bytes: allFiles.filter((f) => f.category === 'data').reduce((s, f) => s + (f.size || 0), 0) },
      ];

      const quotaPct = st.quotaBytes > 0 ? Math.min(100, Math.round((st.browserUsageBytes / st.quotaBytes) * 100)) : 0;
      const availBytes = st.quotaBytes > 0 ? Math.max(0, st.quotaBytes - st.browserUsageBytes) : 0;
      const maxFileBytes = Math.max(1, ...visibleFiles.map((f) => f.size || 0));

      return `
        <div class="w-full max-w-full min-w-0 space-y-3.5">
          <!-- THANH CHUYỂN TÙY CHỌN: BỘ NHỚ APP VS BỘ NHỚ MÁY SIÊU CHI TIẾT -->
          <div class="noir-m-scroll-x w-full max-w-full min-w-0 flex items-center gap-2 overflow-x-auto flex-nowrap pb-1">
            <button type="button" data-mod47-storage-mode="app" class="shrink-0 whitespace-nowrap px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold cursor-pointer border transition ${mode === 'app' ? 'bg-emerald-600 border-emerald-400 text-white shadow' : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-emerald-400'}">
              📱 Bộ Nhớ App &amp; Kho Mã Nguồn Mở
            </button>
            <button type="button" data-mod47-storage-mode="machine" class="shrink-0 whitespace-nowrap px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold cursor-pointer border transition ${mode === 'machine' ? 'bg-cyan-600 border-cyan-400 text-white shadow' : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-cyan-400'}">
              🖥️ Quản Lý Bộ Nhớ Máy &amp; Tệp Siêu Chi Tiết
            </button>
          </div>

          <!-- THANH CÔNG CỤ ĐẶT SẴN QUẢN LÝ THƯ VIỆN MÃ NGUỒN MỞ (HIỂN THỊ SẴN Ở PHẦN DUNG LƯỢNG) -->
          ${mode === 'app' ? this._renderOssToolbarHtml() : ''}

          <!-- KHUNG QUẢN LÝ DUNG LƯỢNG THIẾT BỊ / MÁY & TỪNG TỆP CHI TIẾT -->
          <div class="w-full max-w-full min-w-0 overflow-hidden p-3 sm:p-4 rounded-2xl bg-zinc-950/85 border ${mode === 'machine' ? 'border-cyan-500/45' : 'border-emerald-500/40'} space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <div class="min-w-0 w-full">
                <div class="text-sm font-bold ${mode === 'machine' ? 'text-cyan-300' : 'text-emerald-300'}">
                  ${mode === 'machine' ? '🖥️ Quản Lý Bộ Nhớ Máy &amp; Kiểm Tra Siêu Chi Tiết Từng Tệp' : '💾 Phân Tích Dung Lượng App &amp; Dữ Liệu Người Dùng'}
                </div>
                <div class="text-xs text-zinc-300 mt-0.5 break-words">${escHtml(st.platformLabel || this.detectPlatformInfo().label)}${this._machinePickedName ? ` · Đã nạp thư mục máy: "${escHtml(this._machinePickedName)}"` : ''}</div>
              </div>
              <div class="noir-m-scroll-x w-full max-w-full min-w-0 flex items-center gap-1.5 overflow-x-auto flex-nowrap">
                <button type="button" id="btn-mod47-pick-machine-folder" class="shrink-0 whitespace-nowrap px-3 py-2 min-h-[36px] rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow cursor-pointer">
                  📂 Chọn Thư Mục / Ổ Đĩa Trên Máy
                </button>
                <input id="inp-mod47-machine-dir-fallback" type="file" webkitdirectory directory multiple class="hidden" />
                <button type="button" id="btn-mod47-scan-storage" ${st.scanning ? 'disabled' : ''} class="shrink-0 whitespace-nowrap px-3.5 py-2 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow cursor-pointer">
                  ${st.scanning ? '⏳ Đang quét...' : st.scanned ? '🔄 Quét lại tất cả' : '🔍 Quét dung lượng &amp; tệp ngay'}
                </button>
              </div>
            </div>

            ${st.scanned ? `
              ${mode === 'machine' ? `
                <!-- BẢNG DUNG LƯỢNG TOÀN MÁY / TRÌNH DUYỆT CẤP PHÁT -->
                <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                  <div class="p-3 rounded-xl bg-cyan-950/35 border border-cyan-500/40 space-y-1">
                    <div class="text-zinc-400 text-[11px]">💽 Hạn mức Bộ nhớ Máy cấp cho App</div>
                    <div class="text-sm font-bold text-white">${st.quotaBytes ? `${this.formatSize(st.browserUsageBytes)} / ${this.formatSize(st.quotaBytes)}` : this.formatSize(st.browserUsageBytes)}</div>
                    <div class="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden"><div class="h-full bg-cyan-400" style="width:${Math.max(4, quotaPct)}%"></div></div>
                    <div class="text-[10.5px] text-cyan-200"><span>Còn trống khả dụng:</span> <b>${st.quotaBytes ? this.formatSize(availBytes) : 'Không giới hạn khắt khe'}</b></div>
                  </div>
                  <div class="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1">
                    <div class="text-zinc-400 text-[11px]">🗄️ Phân bổ Kho nội bộ thiết bị</div>
                    <div class="text-[11px] text-zinc-200 leading-relaxed">
                      <span>• IndexedDB + Dữ liệu App:</span> <b class="text-amber-300">${this.formatSize(st.userBytes)}</b><br/>
                      <span>• Kho Mã nguồn mở OSS:</span> <b class="text-indigo-300">${this.formatSize(st.ossBytes)}</b><br/>
                      <span>• Kho riêng OPFS:</span> <b class="text-emerald-300">${this.formatSize(st.opfsBytes)}</b>
                    </div>
                  </div>
                  <div class="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1">
                    <div class="text-zinc-400 text-[11px]">🖥️ Ổ đĩa vật lý &amp; RAM Hệ điều hành</div>
                    ${st.machineDiskInfo?.drives?.length ? `
                      <div class="text-[11px] text-zinc-200 space-y-0.5 max-h-20 overflow-y-auto">
                        ${st.machineDiskInfo.drives.map((d) => `<div><b>${escHtml(d.mount)}</b> <span>Còn ${this.formatSize(d.freeBytes)} / ${this.formatSize(d.totalBytes)}</span></div>`).join('')}
                        <div class="text-emerald-300">RAM trống: ${this.formatSize(st.machineDiskInfo.freeRamBytes)} / ${this.formatSize(st.machineDiskInfo.totalRamBytes)}</div>
                      </div>
                    ` : `
                      <div class="text-[11px] text-zinc-400 leading-relaxed">Trình duyệt bảo mật chỉ cho xem thư mục bạn chủ động cấp quyền. Bấm "📂 Chọn Thư Mục / Ổ Đĩa Trên Máy" để soi từng tệp trên ổ đĩa hoặc thẻ nhớ điện thoại!</div>
                    `}
                  </div>
                </div>
              ` : `
                <!-- Biểu đồ thanh phân tách 3 phần: Lõi hệ thống vs Mã nguồn mở đã tải vs Dữ liệu người dùng -->
                <div class="space-y-2 pt-1">
                  <div class="w-full h-3.5 rounded-full bg-zinc-800 overflow-hidden flex">
                    <div style="width:${sysPct}%" class="h-full bg-sky-500" title="Lõi Hệ Thống"></div>
                    <div style="width:${ossPct}%" class="h-full bg-indigo-400" title="Thư viện Mã Nguồn Mở đã tải"></div>
                    <div style="width:${usrPct}%" class="h-full bg-amber-400" title="Dữ liệu Người Dùng"></div>
                  </div>
                  <div class="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                    <div class="p-3 rounded-xl bg-sky-950/35 border border-sky-500/40 space-y-1">
                      <div class="flex items-center justify-between gap-2"><span class="font-bold text-sky-300">🔒 Lõi Hệ Thống</span><span class="font-bold text-white">${this.formatSize(st.systemBytes)}</span></div>
                      <p class="text-[11px] text-zinc-300">Mã nguồn gốc &amp; biểu tượng ứng dụng (bắt buộc).</p>
                    </div>
                    <div class="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/40 space-y-1">
                      <div class="flex items-center justify-between gap-2"><span class="font-bold text-indigo-300">🧩 Mã Nguồn Mở Đã Tải</span><span class="font-bold text-white">${this.formatSize(st.ossBytes)}</span></div>
                      <p class="text-[11px] text-zinc-300">Tải/xóa chủ động ngay ở thanh công cụ phía trên.</p>
                    </div>
                    <div class="p-3 rounded-xl bg-amber-950/35 border border-amber-500/45 space-y-1">
                      <div class="flex items-center justify-between gap-2"><span class="font-bold text-amber-300">👤 Dữ Liệu Người Dùng</span><span class="font-bold text-white">${this.formatSize(st.userBytes)}</span></div>
                      <p class="text-[11px] text-zinc-300">Truyện, file scan, MP3, font riêng${st.hasDiskFolder ? ` ("${escHtml(st.diskFolderName)}")` : ''}.</p>
                    </div>
                  </div>
                </div>
              `}

              <!-- THỐNG KÊ THEO LOẠI TỆP (CHẠM ĐỂ LỌC NHANH) -->
              <div class="noir-m-scroll-x w-full max-w-full min-w-0 flex items-center gap-1.5 overflow-x-auto flex-nowrap pt-2 border-t border-zinc-800 pb-1">
                ${catStats.map((cs) => `
                  <button type="button" data-mod47-cat="${cs.id}" class="shrink-0 whitespace-nowrap px-2.5 py-1.5 min-h-[32px] rounded-xl border text-[11px] font-bold cursor-pointer ${st.categoryFilter === cs.id ? 'bg-cyan-600/35 border-cyan-400 text-cyan-100' : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'}">
                    ${escHtml(cs.label)} (${cs.count} · ${this.formatSize(cs.bytes)})
                  </button>
                `).join('')}
              </div>

              <!-- BỘ LỌC TÌM KIẾM ĐA CHIỀU -->
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 min-w-0">
                <input id="inp-mod47-file-search" type="search" value="${escHtml(st.searchQuery || '')}" placeholder="🔍 Tìm tên tệp, đường dẫn..." class="w-full min-w-0 px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100" />
                <select id="sel-mod47-source-filter" class="w-full min-w-0 px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100">
                  <option value="all" ${st.sourceFilter === 'all' ? 'selected' : ''}>🗄️ Tất cả nguồn lưu trữ</option>
                  <option value="machine_dir" ${st.sourceFilter === 'machine_dir' ? 'selected' : ''}>🖥️ Thư mục trên máy vừa chọn</option>
                  <option value="disk" ${st.sourceFilter === 'disk' ? 'selected' : ''}>📁 Thư mục Workspace</option>
                  <option value="idb" ${st.sourceFilter === 'idb' ? 'selected' : ''}>📦 Kho IndexedDB</option>
                  <option value="oss_cache" ${st.sourceFilter === 'oss_cache' ? 'selected' : ''}>🧩 Cache Thư viện OSS</option>
                  <option value="opfs" ${st.sourceFilter === 'opfs' ? 'selected' : ''}>🔐 Bộ nhớ riêng OPFS</option>
                  <option value="ls" ${st.sourceFilter === 'ls' ? 'selected' : ''}>🔑 LocalStorage</option>
                </select>
                <select id="sel-mod47-folder-filter" class="w-full min-w-0 px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100">
                  ${folders.map((f) => `<option value="${escHtml(f)}" ${f === st.folderFilter ? 'selected' : ''}>${f === 'all' ? '📂 Tất cả thư mục' : '📁 ' + escHtml(f)}</option>`).join('')}
                </select>
                <select id="sel-mod47-file-sort" class="w-full min-w-0 px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100">
                  <option value="size_desc" ${st.sortBy === 'size_desc' ? 'selected' : ''}>📊 Dung lượng: Lớn → Nhỏ</option>
                  <option value="size_asc" ${st.sortBy === 'size_asc' ? 'selected' : ''}>📊 Dung lượng: Nhỏ → Lớn</option>
                  <option value="date_desc" ${st.sortBy === 'date_desc' ? 'selected' : ''}>🕒 Ngày sửa: Mới nhất</option>
                  <option value="date_asc" ${st.sortBy === 'date_asc' ? 'selected' : ''}>🕒 Ngày sửa: Cũ nhất</option>
                  <option value="name_asc" ${st.sortBy === 'name_asc' ? 'selected' : ''}>🔤 Tên tệp: A → Z</option>
                </select>
              </div>

              <!-- THANH CHỌN HÀNG LOẠT -->
              <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <div class="noir-m-scroll-x w-full max-w-full min-w-0 flex items-center gap-1.5 overflow-x-auto flex-nowrap">
                  <button type="button" id="btn-mod47-sel-all-files" class="shrink-0 whitespace-nowrap px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[11px] font-bold cursor-pointer">☑️ Chọn tất cả (${deletableVisible.length})</button>
                  <button type="button" id="btn-mod47-desel-files" class="shrink-0 whitespace-nowrap px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[11px] font-bold cursor-pointer">⬜ Bỏ chọn</button>
                </div>
                <button type="button" id="btn-mod47-delete-sel-files" ${st.selectedIds.size === 0 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${st.selectedIds.size > 0 ? 'bg-rose-600 hover:bg-rose-500 text-white shadow' : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'}">
                  🗑️ Xóa ${st.selectedIds.size} tệp đã chọn
                </button>
              </div>

              <!-- DANH SÁCH QUẢN LÝ SIÊU CHI TIẾT TỪNG TỆP MỘT (CHỈ XEM / TẢI / XÓA RIÊNG TỪNG TỆP) -->
              ${visibleFiles.length ? `
                <div class="max-h-96 overflow-y-auto space-y-2 pr-1 min-w-0">
                  ${visibleFiles.slice(0, 200).map((f) => {
                    const barW = Math.max(3, Math.round(((f.size || 0) / maxFileBytes) * 100));
                    return `
                      <div class="w-full max-w-full min-w-0 overflow-hidden p-2.5 rounded-xl border border-zinc-800 bg-zinc-900/75 hover:border-cyan-500/45 transition space-y-1.5">
                        <div class="flex items-start justify-between gap-2 min-w-0">
                          <div class="flex items-start gap-2 min-w-0 flex-1">
                            ${f.deletable ? `<input type="checkbox" data-mod47-file-chk="${escHtml(f.id)}" ${st.selectedIds.has(f.id) ? 'checked' : ''} class="mt-1 w-4 h-4 accent-rose-500 cursor-pointer shrink-0" />` : '<span class="mt-0.5 text-xs shrink-0" title="Hệ thống bảo vệ hoặc Chỉ đọc">🔒</span>'}
                            <div class="min-w-0 flex-1">
                              <div class="text-xs font-bold text-zinc-100 truncate" title="${escHtml(f.fullPath || f.name)}">${f.icon} ${escHtml(f.name)}</div>
                              <div class="text-[10.5px] text-zinc-400 truncate mt-0.5">📁 ${escHtml(f.folder)}</div>
                              <div class="flex flex-wrap items-center gap-1.5 mt-1 text-[10px]">
                                <span class="px-1.5 py-0.5 rounded bg-zinc-800 text-cyan-300 font-bold">${escHtml(f.sourceLabel || f.source)}</span>
                                <span class="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 uppercase">${escHtml(f.ext || 'file')}</span>
                                <span class="text-zinc-400">${escHtml(this.formatDate(f.modifiedAt))}</span>
                              </div>
                            </div>
                          </div>
                          <div class="text-right shrink-0">
                            <div class="text-xs font-mono font-bold text-amber-300">${this.formatSize(f.size)}</div>
                            <div class="w-16 h-1 rounded-full bg-zinc-800 overflow-hidden mt-1 ml-auto"><div class="h-full bg-amber-400" style="width:${barW}%"></div></div>
                          </div>
                        </div>
                        <div class="noir-m-scroll-x w-full max-w-full min-w-0 flex items-center justify-start sm:justify-end gap-1.5 overflow-x-auto flex-nowrap pt-1 border-t border-zinc-800/70">
                          <button type="button" data-mod47-file-act="inspect" data-mod47-file-id="${escHtml(f.id)}" class="shrink-0 whitespace-nowrap px-2.5 py-1 min-h-[30px] rounded-lg bg-zinc-800 hover:bg-cyan-700 text-cyan-200 text-[11px] font-bold cursor-pointer">👁️ Chi tiết</button>
                          <button type="button" data-mod47-file-act="download" data-mod47-file-id="${escHtml(f.id)}" class="shrink-0 whitespace-nowrap px-2.5 py-1 min-h-[30px] rounded-lg bg-zinc-800 hover:bg-sky-700 text-sky-200 text-[11px] font-bold cursor-pointer">⬇️ Tải về</button>
                          ${f.deletable ? `<button type="button" data-mod47-file-act="delete" data-mod47-file-id="${escHtml(f.id)}" class="shrink-0 whitespace-nowrap px-2.5 py-1 min-h-[30px] rounded-lg bg-rose-950/75 hover:bg-rose-600 border border-rose-500/40 text-rose-200 text-[11px] font-bold cursor-pointer">🗑️ Xóa tệp</button>` : ''}
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : '<div class="p-4 text-center text-xs text-zinc-400 rounded-xl border border-zinc-800">Không tìm thấy tệp phù hợp với bộ lọc hiện tại.</div>'}
            ` : `
              <div class="p-4 text-center text-xs text-zinc-400 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-2">
                <div>Bấm "🔍 Quét dung lượng &amp; tệp ngay" để xem dung lượng App + Thiết bị + IndexedDB, hoặc bấm "📂 Chọn Thư Mục / Ổ Đĩa Trên Máy" để soi &amp; quản lý từng tệp trên ổ đĩa / điện thoại.</div>
              </div>
            `}
          </div>
        </div>
      `;
    }

    refreshPanelUI() {
      const body = document.getElementById('tab6-perf-ram-body');
      if (!body) return;

      const essentials = this.getEssentialServicesStatus();
      const ramText = this.getRamBadgeText();
      const disabledCount = Object.values(this.prefs.disabledFeatures || {}).filter(Boolean).length;
      const tab = this._activeSubTab || 'perf';

      if (tab === 'storage' && !this._ossState.checked && !this._ossState.checking) {
        this.refreshOssLibrariesStatus(true);
      }

      const subTabsHtml = `
        <div class="noir-m-scroll-x w-full max-w-full min-w-0 flex items-center gap-1.5 overflow-x-auto flex-nowrap pb-1.5 border-b border-zinc-800">
          <button type="button" data-mod47-subtab="perf" class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-bold transition cursor-pointer ${tab === 'perf' ? 'bg-cyan-500 text-zinc-950 shadow' : 'bg-zinc-900 border border-zinc-700 text-zinc-300 hover:border-cyan-400'}">⚡ Hiệu năng, RAM &amp; Tự ngủ</button>
          <button type="button" data-mod47-subtab="speed" class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-bold transition cursor-pointer ${tab === 'speed' ? 'bg-sky-500 text-zinc-950 shadow' : 'bg-zinc-900 border border-zinc-700 text-zinc-300 hover:border-sky-400'}">📶 Test tốc độ mạng</button>
          <button type="button" data-mod47-subtab="storage" class="shrink-0 whitespace-nowrap px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-bold transition cursor-pointer ${tab === 'storage' ? 'bg-emerald-500 text-zinc-950 shadow' : 'bg-zinc-900 border border-zinc-700 text-zinc-300 hover:border-emerald-400'}">💾 Dung lượng, Kho OSS &amp; Bộ nhớ Máy</button>
        </div>
      `;

      const perfTabHtml = `
        <!-- Thanh trạng thái & Nút 1 chạm -->
        <div class="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-zinc-950/80 border border-zinc-800">
          <div class="space-y-0.5 text-xs">
            <div class="font-bold text-emerald-300">📊 ${escHtml(ramText)}</div>
            <div class="text-[11px] text-zinc-400">Đang tắt ${disabledCount}/${TOGGLEABLE_MODULES.length} hiệu ứng phụ · Tự ngủ khi thoát: <strong class="text-cyan-300">${this.prefs.autoSleepOnHidden ? 'ĐANG BẬT' : 'ĐANG TẮT'}</strong></div>
          </div>
          <button type="button" id="btn-mod47-cleanup-ram-now" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow transition cursor-pointer">
            🧹 Dọn RAM &amp; Dừng Tiến Trình Thừa Ngay
          </button>
        </div>

        <!-- 3 Chế độ hiệu năng 1 chạm -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button type="button" data-mod47-preset="balanced" class="p-3 rounded-xl border text-left transition cursor-pointer ${this.prefs.preset === 'balanced' ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100' : 'border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-600'}">
            <div class="font-bold text-xs">⚡ Cân Bằng Thông Minh</div>
            <div class="text-[11px] opacity-80 mt-0.5">Tự ngủ khi thoát/ẩn tab, mượt mà mọi chức năng.</div>
          </button>
          <button type="button" data-mod47-preset="ultra_lite" class="p-3 rounded-xl border text-left transition cursor-pointer ${this.prefs.preset === 'ultra_lite' ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100' : 'border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-600'}">
            <div class="font-bold text-xs">🪶 Tiết Kiệm RAM Tối Đa</div>
            <div class="text-[11px] opacity-80 mt-0.5">Tắt hạt 60FPS, bầu trời 3D, nền video; siêu nhẹ cho máy yếu.</div>
          </button>
          <button type="button" data-mod47-preset="full" class="p-3 rounded-xl border text-left transition cursor-pointer ${this.prefs.preset === 'full' ? 'border-amber-400 bg-amber-500/20 text-amber-100' : 'border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-600'}">
            <div class="font-bold text-xs">✨ Đầy Đủ Hiệu Ứng</div>
            <div class="text-[11px] opacity-80 mt-0.5">Bật tất cả hiệu ứng đồ họa &amp; công cụ hỗ trợ.</div>
          </button>
        </div>

        <!-- Quy tắc tự ngủ thông minh -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          <label class="flex items-start gap-2.5 p-3 rounded-xl bg-zinc-950/75 border border-zinc-800 cursor-pointer">
            <input type="checkbox" id="chk-mod47-autosleep-hidden" class="mt-0.5 accent-cyan-400" ${this.prefs.autoSleepOnHidden ? 'checked' : ''} />
            <span>
              <strong class="text-zinc-100 block">💤 Tự ngủ đồ họa khi ẩn trình duyệt / chuyển Tab</strong>
              <span class="text-[11px] text-zinc-400">Ngừng vẽ 60FPS &amp; Video hướng dẫn khi không nhìn thấy.</span>
            </span>
          </label>
          <label class="flex items-start gap-2.5 p-3 rounded-xl bg-zinc-950/75 border border-zinc-800 cursor-pointer">
            <input type="checkbox" id="chk-mod47-cleanup-close" class="mt-0.5 accent-emerald-400" ${this.prefs.autoCleanupOnModalClose ? 'checked' : ''} />
            <span>
              <strong class="text-zinc-100 block">🧹 Tự giải phóng RAM ngay khi thoát công cụ nặng</strong>
              <span class="text-[11px] text-zinc-400">Tự xóa bộ đệm ĐăngLovePDF, Desmos &amp; Video khi bạn bấm đóng.</span>
            </span>
          </label>
        </div>

        <!-- Danh sách công tắc Bật/Tắt từng Module phụ -->
        <div class="space-y-2">
          <div class="text-xs font-bold text-amber-300 uppercase">🎛️ Công tắc Tắt / Bật từng chức năng &amp; hiệu ứng phụ</div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
            ${TOGGLEABLE_MODULES.map((m) => {
              const enabled = !this.isFeatureDisabled(m.key);
              return `
                <div class="flex items-center justify-between gap-3 p-3 rounded-xl bg-zinc-950/80 border ${enabled ? 'border-zinc-800' : 'border-rose-500/40 bg-rose-950/15'}">
                  <div class="min-w-0">
                    <div class="text-xs font-bold text-zinc-100">${m.icon} ${escHtml(m.name)}</div>
                    <div class="text-[11px] text-zinc-400 leading-snug mt-0.5">${escHtml(m.desc)}</div>
                  </div>
                  <button type="button" data-mod47-toggle-key="${m.key}" aria-pressed="${enabled ? 'true' : 'false'}" class="px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0 transition cursor-pointer ${enabled ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : 'bg-zinc-800 hover:bg-zinc-700 text-rose-300 border border-rose-500/40'}">
                    ${enabled ? 'ĐANG BẬT' : 'ĐÃ TẮT'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Nhóm dịch vụ chạy ngầm thiết yếu (Được bảo vệ tuyệt đối) -->
        <div class="p-3 rounded-xl bg-emerald-950/25 border border-emerald-500/35 space-y-2">
          <div class="text-xs font-bold text-emerald-300 uppercase">🟢 Dịch vụ chạy ngầm thiết yếu (Luôn được bảo vệ — không bị tự ngủ)</div>
          <div class="flex flex-wrap gap-2">
            ${essentials
              .map(
                (s) => `
              <span class="px-2.5 py-1 rounded-full text-[11px] font-bold border ${s.active ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200' : 'border-zinc-700 bg-zinc-900 text-zinc-400'}">
                ${s.icon} ${escHtml(s.label)} · ${s.active ? 'Đang chạy' : 'Đang chờ'}
              </span>`
              )
              .join('')}
          </div>
        </div>
      `;

      body.innerHTML =
        subTabsHtml +
        (tab === 'speed' ? this._renderSpeedTabHtml() : tab === 'storage' ? this._renderStorageTabHtml() : perfTabHtml);

      body.querySelectorAll('[data-mod47-subtab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this._activeSubTab = btn.dataset.mod47Subtab || 'perf';
          this.refreshPanelUI();
        });
      });

      body.querySelector('#btn-mod47-cleanup-ram-now')?.addEventListener('click', () => this.runCleanupNow(false));
      body.querySelectorAll('[data-mod47-preset]').forEach((btn) => {
        btn.addEventListener('click', () => this.applyPreset(btn.dataset.mod47Preset));
      });
      body.querySelector('#chk-mod47-autosleep-hidden')?.addEventListener('change', (e) => {
        this.prefs.autoSleepOnHidden = Boolean(e.target.checked);
        this.savePrefs();
        this.refreshPanelUI();
      });
      body.querySelector('#chk-mod47-cleanup-close')?.addEventListener('change', (e) => {
        this.prefs.autoCleanupOnModalClose = Boolean(e.target.checked);
        this.savePrefs();
        this.refreshPanelUI();
      });
      body.querySelectorAll('[data-mod47-toggle-key]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.mod47ToggleKey;
          const currentlyEnabled = !this.isFeatureDisabled(key);
          this.setFeatureEnabled(key, !currentlyEnabled);
        });
      });

      // Speed test events
      body.querySelector('#btn-mod47-run-speedtest')?.addEventListener('click', () => this.runNetworkSpeedTest());

      // OSS Library Manager toolbar events
      body.querySelector('#btn-mod47-oss-check')?.addEventListener('click', () => this.refreshOssLibrariesStatus(true));
      body.querySelector('#btn-mod47-oss-dl-essential')?.addEventListener('click', () => this.downloadOssBundle('essential'));
      body.querySelector('#btn-mod47-oss-dl-all')?.addEventListener('click', () => this.downloadOssBundle('all'));
      body.querySelector('#btn-mod47-oss-cancel')?.addEventListener('click', () => this.cancelOssDownload());
      body.querySelector('#btn-mod47-oss-del-all')?.addEventListener('click', () => this.deleteAllOssLibraries());
      body.querySelectorAll('[data-mod47-oss-dl]').forEach((btn) => {
        btn.addEventListener('click', () => this.downloadOssLibrary(btn.getAttribute('data-mod47-oss-dl')));
      });
      body.querySelectorAll('[data-mod47-oss-del]').forEach((btn) => {
        btn.addEventListener('click', () => this.deleteOssLibrary(btn.getAttribute('data-mod47-oss-del')));
      });

      // Machine & App Storage events
      body.querySelectorAll('[data-mod47-storage-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this._storageMode = btn.getAttribute('data-mod47-storage-mode') || 'app';
          this.refreshPanelUI();
        });
      });
      body.querySelector('#btn-mod47-pick-machine-folder')?.addEventListener('click', () => this.pickMachineDirectory());
      body.querySelector('#inp-mod47-machine-dir-fallback')?.addEventListener('change', (ev) => this.ingestFallbackDirectoryFiles(ev.target.files));
      body.querySelector('#btn-mod47-scan-storage')?.addEventListener('click', () => this.scanDeviceStorageAndFiles());

      body.querySelectorAll('[data-mod47-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this._storageState.categoryFilter = btn.getAttribute('data-mod47-cat') || 'all';
          this.refreshPanelUI();
        });
      });
      body.querySelector('#inp-mod47-file-search')?.addEventListener('input', (ev) => {
        this._storageState.searchQuery = ev.target.value || '';
        this.refreshPanelUI();
        const inp = document.getElementById('inp-mod47-file-search');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      });
      body.querySelector('#sel-mod47-source-filter')?.addEventListener('change', (ev) => {
        this._storageState.sourceFilter = ev.target.value || 'all';
        this._storageState.folderFilter = 'all';
        this.refreshPanelUI();
      });
      body.querySelector('#sel-mod47-folder-filter')?.addEventListener('change', (ev) => {
        this._storageState.folderFilter = ev.target.value || 'all';
        this.refreshPanelUI();
      });
      body.querySelector('#sel-mod47-file-sort')?.addEventListener('change', (ev) => {
        this._storageState.sortBy = ev.target.value || 'size_desc';
        this.refreshPanelUI();
      });
      body.querySelector('#btn-mod47-sel-all-files')?.addEventListener('click', () => {
        this._getFilteredSortedStorageFiles().forEach((f) => {
          if (f.deletable) this._storageState.selectedIds.add(f.id);
        });
        this.refreshPanelUI();
      });
      body.querySelector('#btn-mod47-desel-files')?.addEventListener('click', () => {
        this._storageState.selectedIds.clear();
        this.refreshPanelUI();
      });
      body.querySelector('#btn-mod47-delete-sel-files')?.addEventListener('click', () => this.deleteSelectedStorageFiles());
      body.querySelectorAll('[data-mod47-file-chk]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const id = chk.getAttribute('data-mod47-file-chk');
          if (chk.checked) this._storageState.selectedIds.add(id);
          else this._storageState.selectedIds.delete(id);
          this.refreshPanelUI();
        });
      });
      body.querySelectorAll('[data-mod47-file-act]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const act = btn.getAttribute('data-mod47-file-act');
          const id = btn.getAttribute('data-mod47-file-id');
          if (act === 'inspect') await this.openFileInspectorModal(id);
          else if (act === 'download') await this.downloadSingleFile(id);
          else if (act === 'delete') await this.deleteSingleFile(id);
        });
      });
      NS.i18n?.translateElement?.(body.closest('[role="dialog"]') || document.getElementById('modal-mod47-performance') || body);
    }

    init() {
      if (this._initialized) return this;
      this._initialized = true;

      document.addEventListener('visibilitychange', () => this.handleVisibilityChange());
      globalScope.addEventListener('hashchange', () => {
        const h = String(globalScope.location.hash || '');
        if (!h.includes('tab=6')) {
          this.handleScreenChange('OTHER_TAB');
        }
      });

      // Lắng nghe chuyển tab từ EventBus trung tâm (Mod 01 / Mod 29)
      try {
        NS.events?.on?.('screen:changed', (payload) => {
          const id = typeof payload === 'string' ? payload : payload?.screenId || payload?.id || '';
          this.handleScreenChange(id);
        });
      } catch (_e) {}

      // Áp dụng cấu hình người dùng đã lưu sau khi các module khác khởi tạo xong
      this.mountTab6Card();
      setTimeout(() => {
        this.mountTab6Card();
        this.applyAllFeatureStates();
      }, 1200);
      return this;
    }
  }

  const perfManager = new PerformanceAndLifecycleManager();
  NS.perfManager = perfManager;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => perfManager.init());
    } else {
      perfManager.init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
