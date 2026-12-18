# REPO_MAP — Bi Novel Studio (`Code/Code true/` · v246)

## 1. Tổng Quan Kiến Trúc
- **Loại ứng dụng:** Progressive Web App tĩnh 100% HTML/CSS/Vanilla JS (56 module `mod01`..`mod56` + các phân hệ `modules/*`), đóng gói qua `node scripts/prepare-dist.mjs` sang `dist-app/` kèm bảng băm SHA-256 `version.json`.
- **Hạ tầng Dual-Host (`v246`):**
  - Chính thức: `https://webtieuthuyetdang.id.vn/` & `https://webtieuthuyetdang.pages.dev/` (Cloudflare Pages).
  - Trạm Di cư & Tương thích APK cũ: `https://quycryparis-cyber.github.io/webtieuthuyetreal1/` (GitHub Pages — **không đặt file `CNAME`** để tránh `HTTP 301` khóa kho `IndexedDB` cũ).
- **Namespace toàn cục:** `window.NoirStudio` (`NS`).

## 2. Phân Cụm 56 Module & Thư Mục Con
- **Vỏ Giao diện & Hạ tầng Dùng Chung (Wave 0):**
  - `index.html`, `danglovepdf.html`, `manifest.json`, `sw.js`, `capacitor.config.json`
  - `modules/system/runtimeOriginConfig.js`, `modules/system/crossOriginMigrationBridge.js`, `modules/system/appOtaUpdater.js`
  - `modules/ui/bnsCenteredUiV246.css`, `modules/ui/biCleanUiGuard.js`, `modules/ui/noirCardHubShell.js`, `modules/ui/globalTooltipEngine.js`, `modules/ui/appDownloadHubModal.js`, `modules/ui/surfaceCatalog.js`
- **Cụm 1 — Bàn Viết, Lưu Trữ, Kho Phiên Bản & AI Sáng Tác (`Worker 1`):**
  - `mod01_core_kernel_and_event_bus.js` .. `mod19_smart_approval_and_bible_extractor.js`, `mod30_master_bootloader_and_integrity_guard.js`, `mod36_zero_reload_save_shield_and_integrity_guard.js`
  - Kho `IndexedDB` chính: `NoirPsychStudio_LocalDB_v1` (`workspace_handles`, `chapters`, `story_bible`, `rag_chunks`, `state_cache`).
- **Cụm 2 — Đa Phương Tiện, Xuất Sách & Đồng Bộ Hệ Thống (`Worker 2`):**
  - `mod20_bidirectional_pomodoro_sync_engine.js` .. `mod29_responsive_mobile_pwa_and_six_screens_nav.js`
  - `mod31_full_feature_directory_and_inspector.js` .. `mod35_author_credits_and_social_hub.js`
  - `mod37_workspace_export_and_gdrive_sync.js` (`NS.workspaceSync.openWorkspaceSyncModal`, `NS.gdriveSync.openSyncModal`) .. `mod44_site_traffic_analytics_box.js`
- **Cụm 3 — ĐăngLovePDF 49 Công Cụ & Đa Định Dạng (`Worker 3`):**
  - `mod46_danglovepdf_and_doc_converter.js`, `mod46b_danglovepdf_pro_engines.js`, `mod46c_danglovepdf_studio_editor_and_viewer.js`
  - `modules/pdf/smartPdfCompressor.js`, `modules/pdf/pdfToolkitCoreHelpers.js`, `modules/pdf/smartMultiFormatMergeSplit.js`, `modules/pdf/universalSmartConverter.js`, `modules/pdf/ossCluster2PdfAndBookEngine.js`
  - `modules/danglovepdf-v2/*`
- **Cụm 4A — Casio, Quản Trị RAM, Đầu Tư, Thông Thái, Ngoại Ngữ & ĐăngScammer 30 Công Cụ (`Worker 4`):**
  - `mod45_scientific_fx570_and_desmos_graphing_calc.js` (`modules/casio/*`)
  - `mod47_performance_ram_and_lifecycle_manager.js` (`modules/core/ramGovernor.js`, `modules/oss-hub/*`)
  - `mod48_autotester_loader.js`, `mod49` (`modules/invest-today/*`), `mod50` (`modules/wisdom20/*`), `mod51` (`modules/lang-learning/*`), `mod52_dangscammer_camscanner_studio.js`
- **Cụm 4B — Dịch Thuật, ĐăngLườiChépTay, Giọng Đăng & Paint Studio (`Worker 5`):**
  - `mod53_smart_translator_studio.js`, `mod54_dangluoicheptay_studio.js` (`modules/dangluoicheptay/*`), `mod55_giongdang_voice_studio.js` (`modules/giongdang/*`, `scripts/giong-dang-server/*`), `mod56_paint_studio.js` (`modules/paint/*`)

## 3. Chuỗi Lệnh Kiểm Chứng Chuẩn
- Kiểm tra cú pháp JS nhanh: `node --check <file>`
- Kiểm tra 5 ngôn ngữ & Tooltip: `node scripts/audit-i18n-5lang-parity.mjs` và `node scripts/build-tooltip-catalog.mjs`
- Kiểm định chuyên sâu:
  - `node scripts/tests/mod46_pdf_compress_and_voice_bundle_guard.mjs`
  - `node scripts/tests/mod46_all_tools_functional_audit_guard.mjs`
  - `node scripts/tests/mod54_v244_multiscript_3var_guard.mjs`
  - `node scripts/tests/all_56_modules_logic_invariants_guard.mjs`
- Đóng gói `dist-app/` + `version.json`: `node scripts/prepare-dist.mjs`
