/**
 * ============================================================================
 * ✍️ SỔ TAY TIỂU THUYẾT CỦA BI — PROGRESSIVE WEB APP SERVICE WORKER (v38.0)
 * ============================================================================
 * Hỗ trợ chạy ứng dụng mượt mà trên cả Điện thoại (iOS / Android) và Máy tính
 * (Windows / macOS / Linux) ngay cả khi mất kết nối mạng.
 * ============================================================================
 */
const CACHE_NAME = 'bi-novel-studio-pwa-v247';
const OSS_LIB_CACHE_NAME = 'noir-oss-libs-v1';
const OFFLINE_CDN_HOSTS = [
  'cdn.tailwindcss.com',
  'cdnjs.cloudflare.com',
  'cdn.jsdelivr.net',
  'fastly.jsdelivr.net',
  'unpkg.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
];
const CORE_ASSETS = [
  './',
  './index.html',
  './danglovepdf.html',
  './yt_pip_frame.html',
  './noir_exit_guard.js',
  './assets/pdf.worker.shim.js',
  './manifest.json',
  './favicon.ico',
  './assets/favicon-portrait.ico',
  './assets/favicon-portrait-16.png',
  './assets/favicon-portrait-32.png',
  './assets/favicon-portrait-192.png',
  './assets/app-icon.ico',
  './assets/app-icon-16.png',
  './assets/app-icon-32.png',
  './assets/app-icon-48.png',
  './assets/app-icon-72.png',
  './assets/app-icon-96.png',
  './assets/app-icon-128.png',
  './assets/app-icon-144.png',
  './assets/app-icon-192.png',
  './assets/app-icon-256.png',
  './assets/app-icon-384.png',
  './assets/app-icon-512.png',
  './assets/app-icon-maskable-192.png',
  './assets/app-icon-maskable-512.png',
  './assets/apple-touch-icon-120.png',
  './assets/apple-touch-icon-152.png',
  './assets/apple-touch-icon-167.png',
  './assets/apple-touch-icon-180.png',
  './assets/vietqr_mai_hai_dang.jpg',
  './assets/misc_mo_xum_xue_sa_luoi.jpg',
  './assets/misc_qua_bo_linh_vat_2.png',
  './assets/misc_sinh_vien_bach_khoa_2h_sang.jpg',
  './assets/misc_dang_vien_tranh_cu_quoc_hoi.jpg',
  './assets/misc_fan_ham_mo_1.jpg',
  './assets/misc_fan_ham_mo_2.jpg',
  './assets/misc_fan_ham_mo_3.jpg',
  './assets/misc_fan_ham_mo_4.jpg',
  './assets/misc_fan_ham_mo_5.jpg',
  './assets/misc_fan_ham_mo_6.jpg',
  './assets/misc_da_kiem_duyet_jumpscare.jpg',
  './assets/misc_bao_che_voice.m4a',
  './mod01_core_kernel_and_event_bus.js',
  './mod02_gemini_models_catalog_and_router_config.js',
  './mod03_humanized_ui_toast_and_vn_nlp_utils.js',
  './mod04_indexeddb_storage_and_emergency_vault.js',
  './mod05_local_filesystem_and_folder_sync.js',
  './mod06_document_importer_docx_pdf_txt.js',
  './mod07_bm25_local_rag_memory_engine.js',
  './mod08_chapter_tree_and_bidirectional_approval.js',
  './mod09_three_tier_autosave_and_undo_stack.js',
  './mod10_version_time_machine_and_live_preview.js',
  './mod11_google_docs_ai_diff_review_engine.js',
  './mod12_story_bible_and_lore_matrix_engine.js',
  './mod13_scene_transition_and_pov_builder.js',
  './mod14_five_modes_system_prompts_studio.js',
  './mod15_api_key_vault_and_zero_congestion_client.js',
  './mod16_master_prompt_synthesizer_two_step.js',
  './mod17_tab3_five_modes_output_controller.js',
  './mod18_mode5_plot_diagram_and_timeline_studio.js',
  './mod19_smart_approval_and_bible_extractor.js',
  './mod20_bidirectional_pomodoro_sync_engine.js',
  './mod21_mp3_ab_loop_and_webaudio_soundscape.js',
  './mod22_typography_and_60fps_ambient_canvas.js',
  './mod23_dialogue_normalizer_and_vn_editor_tools.js',
  './mod24_cliche_scanner_and_pacing_heatmap.js',
  './mod25_webnovel_secret_features_and_lore_whisper.js',
  './mod26_pdf_docx_epub_custom_book_exporter.js',
  './mod27_mascot_bi_so_8_and_dual_chat_assistant.js',
  './mod28_animated_video_tutorial_with_subtitles.js',
  './mod29_responsive_mobile_pwa_and_six_screens_nav.js',
  './mod30_master_bootloader_and_integrity_guard.js',
  './mod31_full_feature_directory_and_inspector.js',
  './mod32_ambient_backdrop_engine_and_argon_bridge.js',
  './mod33_unified_connection_guard_and_live_voice_studio.js',
  './mod34_bug_report_and_doc_relay.js',
  './mod35_author_credits_and_social_hub.js',
  './mod36_zero_reload_save_shield_and_integrity_guard.js',
  './mod37_workspace_export_and_gdrive_sync.js',
  './mod38_local_compute_and_tab5_attendance.js',
  './streamFetcher.js',
  './nativePlayer.js',
  './mod39_youtube_adfree_player_and_background.js',
  './mod40_youtube_motion_background_engine.js',
  './mod41_guest_demo_sandbox_mode.js',
  './mod42_world_clock_weather_and_alarm.js',
  './mod43_realtime_weather_sky_engine.js',
  './mod44_site_traffic_analytics_box.js',
  './mod45_scientific_fx570_and_desmos_graphing_calc.js',
  './mod46c_danglovepdf_studio_editor_and_viewer.js',
  './modules/danglovepdf-v2/documentAst.js',
  './modules/danglovepdf-v2/structuredParsers.js',
  './modules/danglovepdf-v2/pdfGeometryEngine.js',
  './modules/danglovepdf-v2/geminiBridgeAndVision.js',
  './mod46b_danglovepdf_pro_engines.js',
  './mod46_danglovepdf_and_doc_converter.js',
  './modules/oss-hub/ossRuntimeHub.js',
  './modules/system/ossEnhancementBridge.js',
  './modules/pdf/ossCluster2PdfAndBookEngine.js',
  './modules/pdf/smartPdfCompressor.js',
  './modules/pdf/pdfToolkitCoreHelpers.js',
  './modules/system/runtimeOriginConfig.js',
  './modules/system/crossOriginMigrationBridge.js',
  './modules/ui/bnsCenteredUiV246.css',
  './modules/ui/biCleanUiGuard.js',
  './modules/pdf/universalSmartConverter.js',
  './modules/pdf/smartMultiFormatMergeSplit.js',
  './modules/system/fullStateAutoSave.js',
  './modules/system/ossCluster6Helper.js',
  './modules/entertainment/ossCluster4EntertainmentEngine.js',
  './modules/finance-weather-news/ossCluster5FinanceWeatherNewsEngine.js',
  './modules/writing/ossCluster1WritingEngine.js',
  './modules/writing/ossDiagramCompiler.js',
  './mod47_performance_ram_and_lifecycle_manager.js',
  './mod48_autotester_loader.js',
  './autotester/modules/stabilityAndSandbox.js',
  './autotester/modules/viewportAndGeometry.js',
  './autotester/modules/logicChaosAndEdge.js',
  './autotester/modules/securityA11ySeoAndPerf.js',
  './autotester/modules/bridgeAndCoEvolution.js',
  './modules/system/runtimePlatformDetector.js',
  './modules/core/biBackgroundRunner.js',
  './modules/core/biBgTimerWorker.js',
  './modules/giongdang/giongDangVoiceJobsDrawer.js',
  './modules/giongdang/giongDangLanguagePicker.js',
  './modules/giongdang/giongDangAiScriptAssistant.js',
  './modules/giongdang/giongDangPreSynthesisModal.js',
  './modules/ui/globalTooltipEngine.js',
  './modules/i18n/tooltips/tips_vi.json',
  './modules/i18n/tooltips/tips_en.json',
  './modules/i18n/tooltips/tips_zh_cn.json',
  './modules/i18n/tooltips/tips_zh_tw.json',
  './modules/i18n/tooltips/tips_ko.json',
  './modules/i18n/tooltips/tips_ja.json',
  './modules/giongdang/giongDangCodeSwitchSplitter.js',
  './modules/giongdang/biVoicePrefsWidget.js',
  './modules/paint/paintI18n.js',
  './modules/paint/paintState.js',
  './modules/paint/paintSymmetry.js',
  './modules/paint/paintBrushes.js',
  './modules/paint/paintFilters.js',
  './modules/paint/paintHistory.js',
  './modules/paint/paintLayers.js',
  './modules/paint/paintTools.js',
  './modules/paint/paintEngine.js',
  './modules/paint/paintInput.js',
  './modules/paint/paintClipboard.js',
  './modules/paint/paintVault.js',
  './modules/paint/paintTimelapse.js',
  './modules/paint/paintUI.js',
  './mod56_paint_studio.js',
  './modules/dangluoicheptay/vendor/perfectFreehandMini.js',
  './modules/casio/financialMathSolver.js',
  './modules/casio/casioCalESNaturalDisplayAndLib.js',
  './modules/system/offlineCapabilityGuard.js',
  './modules/ui/appDownloadHubModal.js',
  './modules/ai/v209AiWizardAndRichViewer.js',
  './modules/giongdang/giongDangOpenVoiceOnnx.js',
  './modules/dangluoicheptay/handwritingMultiScriptInt8.js',
  './modules/dangluoicheptay/handwritingParametricGlyphs.js',
  './modules/dangluoicheptay/handwritingCjkStrokeEngine.js',
  './autotester/generated/surfaceCatalog.js',
  './mod49_market_gold_realestate_stock_advisor.js',
  './mod50_twenty_min_wisdom_loader.js',
  './mod51_language_learning_loader.js',
  './modules/shared/documentProjectVault.js',
  './modules/shared/vectorReportPdfEngine.js',
  './modules/dangscammer/scannerCoreEngine.js',
  './modules/dangscammer/paperDewarpEngine.js',
  './modules/dangscammer/openSourceOcrScanBridge.js',
  './modules/dangscammer/ocrPipelineWorker.js',
  './modules/dangscammer/viSpellViterbiPostprocessor.js',
  './modules/dangscammer/localVisionIcrEngine.js',
  './mod52_dangscammer_camscanner_studio.js',
  './mod53_smart_translator_studio.js',
  './modules/dangluoicheptay/handwritingFontForge.js',
  './modules/dangluoicheptay/handwritingPhysicsAndArUco.js',
  './modules/dangluoicheptay/handwritingEngine.js',
  './mod54_dangluoicheptay_studio.js',
  './modules/session/unifiedSessionPersistence.js',
  './modules/giongdang/giongDangScripts6Lang.js',
  './modules/giongdang/giongDangVoiceAnalyzerPro.js',
  './modules/giongdang/giongDangAudioAnalyzer.js',
  './modules/giongdang/giongDangBrowserVoiceTransfer.js',
  './modules/giongdang/giongDangVoicePackCodec.js',
  './modules/giongdang/giongDangCloudCloneBridge.js',
  './modules/core/ramGovernor.js',
  './modules/giongdang/giongDangPureDsp.js',
  './modules/giongdang/giongDangProsodyLexicon6Lang.js',
  './modules/giongdang/giongDangJobVault.js',
  './modules/giongdang/giongDangTtsWorker.js',
  './modules/giongdang/giongDangJobOrchestrator.js',
  './modules/giongdang/giongDangOfflineWasmTts.js',
  './modules/giongdang/giongDangProsodyDirector.js',
  './modules/giongdang/giongDangVoiceControlHub.js',
  './modules/giongdang/giongDangPodcastStudio.js',
  './modules/system/appOtaUpdater.js',
  './mod55_giongdang_voice_studio.js',
  './modules/novelist/veteranNovelistToolkit.js',
  './modules/ui/noirCardHubShell.js',
  './modules/ui/noirDetailTabsOverhaul.js',
  './systemFontScale.js',
  './miscFunHub.js',
  './i18n_lang_en.js',
  './i18n_lang_zh_cn.js',
  './i18n_lang_zh_tw.js',
  './i18n_lang_ko.js',
  './i18n_lang_ja.js'
];

const OTA_META_CACHE = 'bi-ota-meta-v1';
const OTA_IDB_NAME = 'bi_ota_meta_db';
const PROTECTED_CACHE_PREFIXES = [
  'noir-oss-',
  'bi-oss-runtime-',
  'bi-giongdang-',
  'bi-ota-meta-',
];
let _activeCacheMem = '';

function isProtectedCacheKey(key) {
  const k = String(key || '');
  if (k === OSS_LIB_CACHE_NAME || k === OTA_META_CACHE) return true;
  return PROTECTED_CACHE_PREFIXES.some((p) => k.startsWith(p));
}

function openOtaMetaDb() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const req = indexedDB.open(OTA_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (_e) {
      resolve(null);
    }
  });
}

async function readActiveCachePointer() {
  if (_activeCacheMem) return _activeCacheMem;
  try {
    const db = await openOtaMetaDb();
    if (db) {
      const val = await new Promise((resolve) => {
        try {
          const tx = db.transaction('meta', 'readonly');
          const req = tx.objectStore('meta').get('activeCache');
          req.onsuccess = () => resolve(req.result || '');
          req.onerror = () => resolve('');
        } catch (_eTx) {
          resolve('');
        }
      });
      if (val && typeof val === 'string') {
        _activeCacheMem = val;
        return val;
      }
    }
  } catch (_eIdb) {}
  try {
    const metaCache = await caches.open(OTA_META_CACHE);
    const metaRes = await metaCache.match('./__active_cache__');
    if (metaRes) {
      const m = await metaRes.json();
      if (m?.cacheName) {
        _activeCacheMem = String(m.cacheName);
        return _activeCacheMem;
      }
    }
  } catch (_eMeta) {}
  return CACHE_NAME;
}

async function writeActiveCachePointer(cacheName, version = '') {
  const clean = String(cacheName || CACHE_NAME);
  _activeCacheMem = clean;
  try {
    const db = await openOtaMetaDb();
    if (db) {
      await new Promise((resolve) => {
        try {
          const tx = db.transaction('meta', 'readwrite');
          tx.objectStore('meta').put(clean, 'activeCache');
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (_eTx) {
          resolve();
        }
      });
    }
  } catch (_eIdb) {}
  try {
    const metaCache = await caches.open(OTA_META_CACHE);
    await metaCache.put(
      './__active_cache__',
      new Response(JSON.stringify({ cacheName: clean, version, updatedAt: Date.now() }))
    );
  } catch (_eMeta) {}
  return clean;
}

async function sha256Hex(arrayBuffer) {
  if (!self.crypto?.subtle?.digest) return '';
  const digest = await self.crypto.subtle.digest('SHA-256', arrayBuffer);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

async function precacheAssetsInPool(cacheName, assetsList, opts = {}) {
  const cache = await caches.open(cacheName);
  const prevCacheName = opts.prevCacheName || (await readActiveCachePointer());
  const prevCache = prevCacheName && prevCacheName !== cacheName ? await caches.open(prevCacheName) : null;
  const filesHashMap = opts.files && typeof opts.files === 'object' ? opts.files : null;
  const unchangedSet = new Set(Array.isArray(opts.unchangedFiles) ? opts.unchangedFiles : []);

  const total = assetsList.length;
  let done = 0;
  let reusedCount = 0;
  let fetchedCount = 0;
  let hashMismatchCount = 0;
  let cursor = 0;
  let indexHtmlText = '';
  const concurrency = Math.min(6, Math.max(1, Number(opts.concurrency) || 6));

  const worker = async () => {
    while (cursor < total) {
      const idx = cursor++;
      const assetUrl = assetsList[idx];
      const expectedHash = filesHashMap ? String(filesHashMap[assetUrl] || '') : '';

      // 1. Delta fast-path: chép tức thì tệp giữ nguyên SHA-256 từ cache cũ sang (0 KB băng thông!)
      if (prevCache && unchangedSet.has(assetUrl)) {
        try {
          const prevRes = await prevCache.match(assetUrl, { ignoreSearch: true });
          if (prevRes && prevRes.ok) {
            await cache.put(assetUrl, prevRes.clone());
            reusedCount += 1;
            done += 1;
            if (typeof opts.onProgress === 'function') {
              opts.onProgress({
                done,
                total,
                reusedCount,
                fetchedCount,
                pct: Math.min(100, Math.round((done / Math.max(1, total)) * 100)),
                currentFile: assetUrl,
              });
            }
            continue;
          }
        } catch (_eReuse) {}
      }

      // 2. Chỉ tải mạng tệp đổi hash / mới thêm — gắn ?h=<8hex> phá CDN Fastly cache
      const bustParam = expectedHash
        ? `h=${encodeURIComponent(expectedHash.slice(0, 8))}`
        : opts.version
        ? `_ota=${encodeURIComponent(opts.version)}`
        : '';
      const fetchUrl = bustParam
        ? `${assetUrl}${assetUrl.includes('?') ? '&' : '?'}${bustParam}`
        : assetUrl;

      let storedOk = false;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        if (attempt > 0) {
          await new Promise((r) => setTimeout(r, 400 * attempt));
        }
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
        try {
          const res = await fetch(fetchUrl, { cache: 'no-store', credentials: 'same-origin', signal: ctrl ? ctrl.signal : undefined });
          if (timer) clearTimeout(timer);
          const ct = (res && res.headers && res.headers.get('content-type')) || '';
          const isCodeOrImg = /\.(?:m?js|css|json|png|jpe?g|webp|ico|svg)$/i.test(assetUrl);
          if (res && res.ok && !(isCodeOrImg && ct.toLowerCase().includes('text/html'))) {
            const buf = await res.clone().arrayBuffer();
            if (expectedHash) {
              const actualHash = await sha256Hex(buf);
              if (actualHash && actualHash !== expectedHash) {
                if (attempt === 2) hashMismatchCount += 1;
                continue;
              }
            }
            if (assetUrl === './index.html' || assetUrl === 'index.html') {
              try { indexHtmlText = new TextDecoder('utf-8').decode(buf); } catch (_eT) {}
            }
            const cleanHeaders = new Headers(res.headers);
            await cache.put(assetUrl, new Response(buf, { status: res.status, statusText: res.statusText, headers: cleanHeaders }));
            fetchedCount += 1;
            storedOk = true;
            break;
          }
        } catch (_eF) {
          if (timer) clearTimeout(timer);
        }
      }
      if (!storedOk && prevCache) {
        try {
          const fallbackPrev = await prevCache.match(assetUrl, { ignoreSearch: true });
          if (fallbackPrev && fallbackPrev.ok) await cache.put(assetUrl, fallbackPrev.clone());
        } catch (_eFb) {}
      }
      done += 1;
      if (typeof opts.onProgress === 'function') {
        opts.onProgress({
          done,
          total,
          reusedCount,
          fetchedCount,
          pct: Math.min(100, Math.round((done / Math.max(1, total)) * 100)),
          currentFile: assetUrl,
        });
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  return { done, total, reusedCount, fetchedCount, hashMismatchCount, indexHtmlText };
}

async function cleanupOldAppCaches(keepCacheName) {
  const keys = await caches.keys();
  const appCacheRe = /^(?:bi-novel-studio-pwa-v\d+|bi-app-v\d+)$/;
  await Promise.all(
    keys.map((key) => {
      if (isProtectedCacheKey(key)) return null;
      if (key === keepCacheName) return null;
      if (appCacheRe.test(key)) {
        return caches.delete(key);
      }
      return null;
    })
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // Chỉ tự động skipWaiting khi chưa có tab nào đang chạy; nếu đang mở app thì đợi người dùng bấm Cập nhật an toàn!
      const clientsList = await self.clients.matchAll({ includeUncontrolled: true });
      if (!clientsList || clientsList.length === 0) {
        self.skipWaiting();
      }
      await precacheAssetsInPool(CACHE_NAME, CORE_ASSETS, { concurrency: 6 });
    })()
  );
});

self.addEventListener('message', (event) => {
  const msg = event?.data;
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (msg.type === 'ACTIVATE_STAGED_OTA' && msg.cacheName) {
    event.waitUntil(
      (async () => {
        await writeActiveCachePointer(msg.cacheName, msg.version || '');
        await cleanupOldAppCaches(msg.cacheName);
      })()
    );
    return;
  }
  if ((msg.type === 'OTA_SYNC_ASSETS' || msg.type === 'OTA_DELTA_SYNC') && msg.version) {
    const targetCache = msg.cacheName || `bi-novel-studio-pwa-${msg.version}`;
    const list = Array.isArray(msg.assets) && msg.assets.length ? msg.assets : CORE_ASSETS;
    const replyAll = async (payload) => {
      const clientsList = await self.clients.matchAll({ includeUncontrolled: true });
      for (const cl of clientsList) {
        try { cl.postMessage(payload); } catch (_eP) {}
      }
    };
    event.waitUntil(
      (async () => {
        await replyAll({ type: 'OTA_ACK', version: msg.version });
        const prevCacheName = await readActiveCachePointer();
        const { done, total, reusedCount, fetchedCount, hashMismatchCount, indexHtmlText } = await precacheAssetsInPool(targetCache, list, {
          concurrency: 6,
          version: msg.version,
          prevCacheName,
          files: msg.files || null,
          unchangedFiles: msg.unchangedFiles || [],
          onProgress: (p) => replyAll({ type: 'OTA_PROGRESS', version: msg.version, ...p }),
        });
        const cdnSkew =
          hashMismatchCount > 0 ||
          Boolean(
            indexHtmlText &&
              !indexHtmlText.includes(msg.version) &&
              !(msg.versionNum && indexHtmlText.includes(`__BI_APP_VERSION__ = ${msg.versionNum}`))
          );
        await replyAll({
          type: 'OTA_DONE',
          ok: !cdnSkew,
          version: msg.version,
          cacheName: targetCache,
          cdnSkew,
          hashMismatchCount,
          reusedCount,
          fetchedCount,
          done,
          total,
        });
      })()
    );
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const activePtr = await readActiveCachePointer();
      const keep = activePtr || CACHE_NAME;
      await writeActiveCachePointer(keep);
      await cleanupOldAppCaches(keep);
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try {
    url = new URL(req.url);
  } catch (_eUrl) {
    return;
  }
  // v238 ROOT FIX: TUYỆT ĐỐI KHÔNG chặn (intercept) localhost / 127.0.0.1 / LAN / Tunnel hoặc API cross-origin!
  // Chrome 130+ Private Network Access / Local Network Access CHẶN fetch(http://127.0.0.1:7865/health) nếu đi qua Service Worker!
  const hostLower = String(url.hostname || '').toLowerCase();
  const isLoopbackOrLan =
    hostLower === '127.0.0.1' ||
    hostLower === 'localhost' ||
    hostLower === '[::1]' ||
    hostLower === '0.0.0.0' ||
    /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(hostLower) ||
    hostLower.endsWith('.trycloudflare.com') ||
    hostLower.endsWith('.ngrok-free.app') ||
    hostLower.endsWith('.ngrok.io') ||
    hostLower.endsWith('.loca.lt');
  if (isLoopbackOrLan) {
    return;
  }
  if (hostLower.includes('generativelanguage.googleapis.com')) {
    return;
  }
  // Chỉ xử lý same-origin hoặc CDN thư viện OSS tĩnh; mọi API bên ngoài khác để trình duyệt fetch trực tiếp!
  const isSameOriginEarly = url.origin === self.location.origin;
  if (!isSameOriginEarly && !OFFLINE_CDN_HOSTS.includes(hostLower)) {
    return;
  }
  // v212: version.json luôn Network-Only (no-store) để kiểm tra bản cập nhật OTA tức thì 100%!
  if (/\/version\.json$/i.test(url.pathname)) {
    event.respondWith(fetch(req, { cache: 'no-store' }));
    return;
  }
  // v203: TUYỆT ĐỐI KHÔNG cache tệp model .onnx (~63MB) từ huggingface trong SW CacheStorage
  // vì @diffusionstudio/vits-web đã tự lưu vào OPFS (tránh nhân đôi dung lượng thành ~126MB!).
  if (url.hostname.includes('huggingface.co') || /\.onnx(?:\.gz)?$/i.test(url.pathname)) {
    return;
  }
  const isSameOrigin = url.origin === self.location.origin;
  const isNavigate = req.mode === 'navigate' || req.destination === 'document';
  const isCodeOrDoc =
    isNavigate || /\.(?:html|js|mjs|json|css)$/i.test(url.pathname) || url.pathname.endsWith('/');

  // Nếu là thư viện CDN mã nguồn mở (bao gồm @diffusionstudio/vits-web & onnxruntime-web WASM) -> lưu Cache-First vào OSS_LIB_CACHE_NAME!
  if (!isSameOrigin && OFFLINE_CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(
      caches.open(OSS_LIB_CACHE_NAME).then(async (ossCache) => {
        const hit = await ossCache.match(req, { ignoreSearch: false });
        if (hit) return hit;
        try {
          const netRes = await fetch(req, { mode: 'cors' });
          if (netRes && netRes.status === 200 && netRes.type !== 'opaque') {
            ossCache.put(req, netRes.clone()).catch(() => {});
          }
          return netRes;
        } catch (_eNet) {
          try {
            const netFallback = await fetch(req);
            return netFallback;
          } catch (_eNet2) {
            const coreHit = await caches.match(req, { ignoreSearch: true });
            return coreHit || Response.error();
          }
        }
      })
    );
    return;
  }

  // Network-First tuyệt đối cho HTML & toàn bộ file .js/.json/.css để KHÔNG BAO GIỜ lệch phiên bản cache
  const doNetworkFetch = () => {
    if (isSameOrigin && isCodeOrDoc) {
      return fetch(req.url, { cache: 'no-store', credentials: 'same-origin' });
    }
    if (isSameOrigin) {
      return fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' });
    }
    return fetch(req);
  };

  event.respondWith(
    doNetworkFetch()
      .then((networkRes) => {
        const contentType = (networkRes && networkRes.headers && networkRes.headers.get('content-type')) || '';
        const isImageReq = /\.(?:jpg|jpeg|png|webp|ico|svg)$/i.test(url.pathname) || req.destination === 'image';
        const isJsReq = /\.m?js$/i.test(url.pathname) || req.destination === 'script';
        const isHtmlPoison = (isImageReq || isJsReq) && contentType.toLowerCase().includes('text/html');
        const isSameOriginOk = networkRes && networkRes.status === 200 && isSameOrigin && !isHtmlPoison;
        const isStaticCdn =
          OFFLINE_CDN_HOSTS.includes(url.hostname) &&
          networkRes &&
          networkRes.status === 200 &&
          networkRes.type !== 'opaque';
        if (isSameOriginOk || isStaticCdn) {
          const clone = networkRes.clone();
          const targetCachePromise = isStaticCdn ? Promise.resolve(OSS_LIB_CACHE_NAME) : readActiveCachePointer();
          targetCachePromise
            .then((cName) => caches.open(cName || CACHE_NAME))
            .then((cache) => cache.put(req, clone))
            .catch(() => {});
          return networkRes;
        }
        if (!networkRes || !networkRes.ok || isHtmlPoison) {
          return readActiveCachePointer()
            .then((cName) => caches.open(cName || CACHE_NAME))
            .then((c) => c.match(req, { ignoreSearch: true }))
            .then((hit) => hit || caches.match(req, { ignoreSearch: true }))
            .then((cached) => cached || networkRes);
        }
        return networkRes;
      })
      .catch(() =>
        readActiveCachePointer()
          .then((cName) => caches.open(cName || CACHE_NAME))
          .then((c) => c.match(req, { ignoreSearch: true }))
          .then((hit) => hit || caches.match(req, { ignoreSearch: true }))
          .then((cached) => {
            if (cached) return cached;
            if (isNavigate) {
              return readActiveCachePointer()
                .then((cName) => caches.open(cName || CACHE_NAME))
                .then((c) => c.match('./index.html'))
                .then((h) => h || caches.match('./index.html'));
            }
            return Response.error();
          })
      )
  );
});
