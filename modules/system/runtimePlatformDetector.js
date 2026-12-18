/**
 * ============================================================================
 * BI NOVEL STUDIO — BỘ NHẬN DIỆN TỰ ĐỘNG 4 MÔI TRƯỜNG CHẠY CHUẨN XÁC (v247)
 * (modules/system/runtimePlatformDetector.js)
 * ============================================================================
 * Phân biệt chính xác 4 môi trường vận hành mà không dính dương tính giả từ
 * trình duyệt nhúng mạng xã hội (Zalo / Messenger / Facebook / TikTok):
 *   1. 'android_apk'       — Ứng dụng Android (.APK) đã cài đặt (cả vỏ mới & vỏ AutoSync cũ)
 *   2. 'ios_installed_app' — Ứng dụng iOS đã cài ra Màn hình chính (Safari PWA / WebClip .mobileconfig / IPA)
 *   3. 'pc_installed_app'  — Ứng dụng Máy tính độc lập (Electron / Bộ cài Windows·macOS·Linux --app)
 *   4. 'web_browser'       — Trình duyệt Web thông thường (Safari, Chrome, Brave, Edge, In-App Social...)
 * ============================================================================
 */
(function initRuntimePlatformDetector(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  if (NS.runtimePlatform && NS.runtimePlatform.__v247Ready) return;

  const RUNTIMES = Object.freeze({
    WEB_BROWSER: 'web_browser',
    ANDROID_APK: 'android_apk',
    IOS_INSTALLED_APP: 'ios_installed_app',
    PC_INSTALLED_APP: 'pc_installed_app',
  });

  const STORAGE_KEY = 'bns_persisted_app_runtime_v247';
  const SOCIAL_INAPP_RE =
    /\b(FBAN|FBAV|FB_IAB|FBIOS|Messenger|Zalo|ZaloTheme|Instagram|TikTok|BytedanceWebview|Musical\.ly|MicroMessenger|WeChat|Line\/|Snapchat|Twitter|Threads|Pinterest|LinkedInApp)\b/i;

  let simulatedOverride = null;
  let cachedProfile = null;
  const listeners = new Set();

  function tr(text) {
    const raw = String(text || '');
    if (NS.i18n && typeof NS.i18n.translateText === 'function') {
      return NS.i18n.translateText(raw);
    }
    if (global.NoirNovel?.i18n && typeof global.NoirNovel.i18n.translateText === 'function') {
      return global.NoirNovel.i18n.translateText(raw);
    }
    return raw;
  }

  function matchAnyDisplayMode(modes) {
    if (typeof global.matchMedia !== 'function') return false;
    for (const m of modes) {
      try {
        if (global.matchMedia(`(display-mode: ${m})`).matches) return true;
      } catch (_e) {}
    }
    return false;
  }

  function readUrlAppHint() {
    try {
      const sp = new URLSearchParams(global.location?.search || '');
      const val = String(sp.get('app') || sp.get('bns_runtime') || '').trim().toLowerCase();
      if (val === 'android' || val === 'apk' || val === 'android_apk') return RUNTIMES.ANDROID_APK;
      if (val === 'ios' || val === 'ios_app' || val === 'ios_installed_app') return RUNTIMES.IOS_INSTALLED_APP;
      if (val === 'pc' || val === 'desktop' || val === 'pc_installed_app') return RUNTIMES.PC_INSTALLED_APP;
      if (val === 'web' || val === 'browser' || val === 'web_browser') return RUNTIMES.WEB_BROWSER;
    } catch (_e) {}
    return '';
  }

  function readPersistedRuntime() {
    try {
      return String(global.localStorage?.getItem(STORAGE_KEY) || '').trim();
    } catch (_e) {
      return '';
    }
  }

  function writePersistedRuntime(runtimeValue) {
    try {
      if (!runtimeValue || runtimeValue === RUNTIMES.WEB_BROWSER) return;
      global.localStorage?.setItem(STORAGE_KEY, runtimeValue);
    } catch (_e) {}
  }

  function detectOsInfo(ua) {
    const touchPoints = Number(global.navigator?.maxTouchPoints || 0);
    const isIos = /iPad|iPhone|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1);
    const isAndroid = /Android/i.test(ua);
    const isWindows = /Windows NT/i.test(ua);
    const isMac = !isIos && /Macintosh|Mac OS X/i.test(ua);
    const isLinux = !isAndroid && /Linux|X11/i.test(ua);
    const deviceOs = isIos
      ? 'ios'
      : isAndroid
        ? 'android'
        : isWindows
          ? 'windows'
          : isMac
            ? 'macos'
            : isLinux
              ? 'linux'
              : 'desktop';
    return { isIos, isAndroid, isMobileOs: isIos || isAndroid, isWindows, isMac, isLinux, deviceOs };
  }

  function measureCssEnvSafeTopPx() {
    try {
      if (typeof document === 'undefined' || !document.body) return 0;
      const probe = document.createElement('div');
      probe.style.cssText =
        'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top,0px);pointer-events:none;visibility:hidden;';
      document.body.appendChild(probe);
      const h = probe.getBoundingClientRect().height || 0;
      probe.remove();
      return Math.round(h);
    } catch (_e) {
      return 0;
    }
  }

  function computeRuntimeProfile() {
    const ua = String(global.navigator?.userAgent || '');
    const referrer = String(typeof document !== 'undefined' ? document.referrer || '' : '');
    const os = detectOsInfo(ua);
    const isSocialInApp = SOCIAL_INAPP_RE.test(ua);
    const cap = global.Capacitor || null;
    const capPlatform = typeof cap?.getPlatform === 'function' ? String(cap.getPlatform() || '').toLowerCase() : '';
    const isCapNative = Boolean(typeof cap?.isNativePlatform === 'function' ? cap.isNativePlatform() : false);
    const hasNativeAndroidSafPlugin = Boolean(
      isCapNative && typeof cap?.Plugins?.BiRealFolder?.pickSystemFolder === 'function'
    );
    const hasCapacitorFilesystem = Boolean(
      isCapNative && typeof cap?.Plugins?.Filesystem?.mkdir === 'function'
    );
    const hasNativePermissionsBridge = Boolean(
      isCapNative && typeof cap?.Plugins?.BiNativePermissions?.requestRuntimePermission === 'function'
    );

    const urlHint = readUrlAppHint();
    const persisted = readPersistedRuntime();

    let runtime = RUNTIMES.WEB_BROWSER;
    let detectionReason = 'default_web_browser';

    if (simulatedOverride && Object.values(RUNTIMES).includes(simulatedOverride)) {
      runtime = simulatedOverride;
      detectionReason = 'simulated_test_override';
    } else if (
      Boolean(global.NoirDesktopLocalEngine?.isElectron) ||
      /\bElectron\/\d+/i.test(ua)
    ) {
      runtime = RUNTIMES.PC_INSTALLED_APP;
      detectionReason = 'electron_desktop_shell';
      writePersistedRuntime(runtime);
    } else if (
      capPlatform === 'android' ||
      (isCapNative && os.isAndroid) ||
      Boolean(global.androidBridge || global.AndroidBridge || global._capacitor_native_bridge) ||
      /\bBiNovelStudioAPK\/\d+/i.test(ua) ||
      /^android-app:\/\/com\.maihaidang\.binovelstudio/i.test(referrer)
    ) {
      runtime = RUNTIMES.ANDROID_APK;
      detectionReason = 'capacitor_or_apk_bridge';
      writePersistedRuntime(runtime);
    } else if (
      os.isAndroid &&
      !isSocialInApp &&
      (/;\s*wv\)/i.test(ua) || /\bVersion\/\d+\.\d+\s+Chrome\/\d+/i.test(ua) || urlHint === RUNTIMES.ANDROID_APK)
    ) {
      runtime = RUNTIMES.ANDROID_APK;
      detectionReason = urlHint === RUNTIMES.ANDROID_APK ? 'android_url_app_flag' : 'clean_android_system_webview';
      writePersistedRuntime(runtime);
    } else if (
      os.isAndroid &&
      !isSocialInApp &&
      persisted === RUNTIMES.ANDROID_APK &&
      !/\b(Firefox|FxiOS|SamsungBrowser|OPR|EdgA)\//i.test(ua) &&
      matchAnyDisplayMode(['standalone', 'fullscreen', 'minimal-ui'])
    ) {
      runtime = RUNTIMES.ANDROID_APK;
      detectionReason = 'android_standalone_persisted';
    } else if (
      capPlatform === 'ios' ||
      (isCapNative && os.isIos) ||
      (os.isIos && !isSocialInApp && (
        global.navigator?.standalone === true ||
        matchAnyDisplayMode(['standalone', 'fullscreen', 'minimal-ui']) ||
        urlHint === RUNTIMES.IOS_INSTALLED_APP ||
        persisted === RUNTIMES.IOS_INSTALLED_APP
      ))
    ) {
      runtime = RUNTIMES.IOS_INSTALLED_APP;
      detectionReason =
        global.navigator?.standalone === true
          ? 'ios_navigator_standalone'
          : urlHint === RUNTIMES.IOS_INSTALLED_APP
            ? 'ios_webclip_url_flag'
            : 'ios_standalone_webclip';
      if (urlHint === RUNTIMES.IOS_INSTALLED_APP || global.navigator?.standalone === true) {
        writePersistedRuntime(runtime);
      }
    } else if (
      !os.isMobileOs &&
      (matchAnyDisplayMode(['standalone', 'window-controls-overlay', 'minimal-ui']) ||
        urlHint === RUNTIMES.PC_INSTALLED_APP ||
        persisted === RUNTIMES.PC_INSTALLED_APP)
    ) {
      runtime = RUNTIMES.PC_INSTALLED_APP;
      detectionReason =
        urlHint === RUNTIMES.PC_INSTALLED_APP ? 'pc_app_launcher_url_flag' : 'desktop_standalone_window';
      if (urlHint === RUNTIMES.PC_INSTALLED_APP || matchAnyDisplayMode(['standalone', 'window-controls-overlay'])) {
        writePersistedRuntime(runtime);
      }
    }

    const isAndroidApk = runtime === RUNTIMES.ANDROID_APK;
    const isIosInstalledApp = runtime === RUNTIMES.IOS_INSTALLED_APP;
    const isPcInstalledApp = runtime === RUNTIMES.PC_INSTALLED_APP;
    const isInstalledApp = isAndroidApk || isIosInstalledApp || isPcInstalledApp;
    const isMobileInstalledApp = isAndroidApk || isIosInstalledApp;
    const isWebBrowser = runtime === RUNTIMES.WEB_BROWSER;

    const envSafeTop = measureCssEnvSafeTopPx();
    let androidFallbackTopPx = 0;
    if (isAndroidApk && envSafeTop < 12) {
      // Nếu APK mới đã bật setDecorFitsSystemWindows(true) hoặc gắn cờ fitsWindow, không cần cộng dư;
      // nếu APK vỏ cũ Edge-to-Edge báo env(safe-area-inset-top)=0px, bù 28px để tránh thanh pin/sóng che đỉnh.
      const fitsSystemWindows = /\bBNS_FITS_WINDOWS_1\b/i.test(ua);
      androidFallbackTopPx = fitsSystemWindows ? 6 : 28;
    }
    const effectiveSafeTopPx = Math.max(envSafeTop, androidFallbackTopPx);

    let labelVi = 'Trình duyệt Web';
    let badgeVi = 'Bản Web';
    let installedHeroVi = '';
    if (isAndroidApk) {
      labelVi = 'Đã cài Ứng dụng Android';
      badgeVi = 'Ứng dụng Android · Đã cài đặt';
      installedHeroVi = 'Đã cài đặt Ứng dụng Android trên điện thoại này';
    } else if (isIosInstalledApp) {
      labelVi = 'Đã cài Ứng dụng iOS';
      badgeVi = 'Ứng dụng iOS · Đã cài đặt';
      installedHeroVi = 'Đã cài đặt Ứng dụng iOS trên thiết bị này';
    } else if (isPcInstalledApp) {
      labelVi = 'Đã cài Ứng dụng Máy tính';
      badgeVi = 'Ứng dụng Máy tính · Đã cài đặt';
      installedHeroVi = 'Đã cài đặt Ứng dụng Máy tính trên thiết bị này';
    }

    return Object.freeze({
      runtime,
      detectionReason,
      isInstalledApp,
      isAndroidApk,
      isIosInstalledApp,
      isPcInstalledApp,
      isMobileInstalledApp,
      isWebBrowser,
      isSocialInApp,
      hasNativeAndroidSafPlugin,
      hasCapacitorFilesystem,
      hasNativePermissionsBridge,
      deviceOs: os.deviceOs,
      isMobileOs: os.isMobileOs,
      isIosOs: os.isIos,
      isAndroidOs: os.isAndroid,
      effectiveSafeTopPx,
      labelVi,
      badgeVi,
      installedHeroVi,
      simulated: Boolean(simulatedOverride),
    });
  }

  function getAppVersionLabel() {
    if (typeof document !== 'undefined') {
      const vBadge =
        document.getElementById('gate-app-version-badge')?.textContent ||
        document.getElementById('header-app-version-badge')?.textContent ||
        '';
      const cleaned = String(vBadge || '').trim();
      if (/^v\d+/i.test(cleaned)) return cleaned;
    }
    return 'v247';
  }

  function syncEntryGateInstalledUi(profile) {
    if (typeof document === 'undefined') return;
    const p = profile || getProfile();
    const dlBtn = document.getElementById('btn-gate-install-pwa-app');
    let statusBtn = document.getElementById('gate-installed-app-status-badge');

    if (dlBtn && !statusBtn && dlBtn.parentNode) {
      statusBtn = document.createElement('button');
      statusBtn.type = 'button';
      statusBtn.id = 'gate-installed-app-status-badge';
      statusBtn.setAttribute('data-at-id', 'gate-installed-app-status-badge');
      statusBtn.setAttribute('data-at-safe', 'true');
      statusBtn.className =
        'hidden inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 min-h-[44px] rounded-2xl bg-emerald-950/85 hover:bg-emerald-900/85 border border-emerald-400/75 text-emerald-200 font-bold text-xs sm:text-sm shadow cursor-pointer max-w-full text-center whitespace-normal leading-snug transition';
      statusBtn.addEventListener('click', () => {
        if (NS.appDownloadHub?.openHubModal) {
          NS.appDownloadHub.openHubModal('root');
        } else if (NS.appOtaUpdater?.checkForUpdate) {
          NS.appOtaUpdater.checkForUpdate({ manual: true, silent: false });
        }
      });
      dlBtn.parentNode.insertBefore(statusBtn, dlBtn.nextSibling);
    }

    if (p.isInstalledApp) {
      if (dlBtn) {
        dlBtn.classList.add('hidden');
        dlBtn.style.display = 'none';
        dlBtn.setAttribute('aria-hidden', 'true');
      }
      if (statusBtn) {
        const ver = getAppVersionLabel();
        const labelText = `${tr(p.labelVi)} (${ver})`;
        statusBtn.textContent = labelText;
        statusBtn.title = tr('Ứng dụng đã cài trên máy · Chạm để xem trạng thái & kiểm tra bản cập nhật mới');
        statusBtn.setAttribute('data-bi-tip-title', tr(p.labelVi));
        statusBtn.setAttribute(
          'data-bi-tip-desc',
          tr('Ứng dụng đã được cài đặt trên thiết bị này và tự động cập nhật bản mới qua Wi-Fi / 5G.')
        );
        statusBtn.classList.remove('hidden');
        statusBtn.style.display = 'inline-flex';
        statusBtn.removeAttribute('aria-hidden');
      }
    } else {
      if (dlBtn) {
        dlBtn.classList.remove('hidden');
        dlBtn.style.display = '';
        dlBtn.removeAttribute('aria-hidden');
        const lbl = document.getElementById('gate-install-pwa-app-label');
        if (lbl) lbl.textContent = tr('Tải ứng dụng (Android · iOS · PC)');
      }
      if (statusBtn) {
        statusBtn.classList.add('hidden');
        statusBtn.style.display = 'none';
        statusBtn.setAttribute('aria-hidden', 'true');
      }
    }
  }

  function syncDomAndUi(forceRecompute = false) {
    if (forceRecompute || !cachedProfile) {
      cachedProfile = computeRuntimeProfile();
    }
    const p = cachedProfile;
    if (typeof document !== 'undefined') {
      const rootEl = document.documentElement;
      if (rootEl) {
        rootEl.dataset.bnsRuntime = p.runtime;
        rootEl.dataset.bnsInstalledApp = p.isInstalledApp ? 'true' : 'false';
        rootEl.dataset.bnsDeviceOs = p.deviceOs;
        if (p.isInstalledApp) {
          rootEl.dataset.pwaStandalone = 'true';
        }
        rootEl.style.setProperty('--bns-android-statusbar-px', `${p.effectiveSafeTopPx}px`);
        rootEl.style.setProperty(
          '--bns-effective-safe-top',
          p.effectiveSafeTopPx > 0
            ? `max(env(safe-area-inset-top, 0px), ${p.effectiveSafeTopPx}px)`
            : 'env(safe-area-inset-top, 0px)'
        );
      }
      if (document.body) {
        document.body.dataset.bnsRuntime = p.runtime;
        document.body.dataset.bnsInstalledApp = p.isInstalledApp ? 'true' : 'false';
      }
      syncEntryGateInstalledUi(p);
    }
    return p;
  }

  function getProfile(forceRecompute = false) {
    if (forceRecompute || !cachedProfile) {
      cachedProfile = computeRuntimeProfile();
    }
    return cachedProfile;
  }

  function notifyListeners() {
    const p = getProfile();
    listeners.forEach((fn) => {
      try {
        fn(p);
      } catch (_e) {}
    });
    try {
      if (typeof global.CustomEvent === 'function' && typeof global.dispatchEvent === 'function') {
        global.dispatchEvent(new global.CustomEvent('bns:runtime-changed', { detail: p }));
      }
      NS.bus?.emit?.('runtime:platform-changed', p);
    } catch (_e) {}
  }

  function setSimulatedRuntimeForTest(runtimeMode) {
    const clean = String(runtimeMode || '').trim().toLowerCase();
    simulatedOverride = Object.values(RUNTIMES).includes(clean) ? clean : null;
    const next = syncDomAndUi(true);
    notifyListeners();
    return next;
  }

  function clearSimulatedRuntimeForTest() {
    simulatedOverride = null;
    const next = syncDomAndUi(true);
    notifyListeners();
    return next;
  }

  async function requestDevicePermissionIfNeeded(kind) {
    const cleanKind = String(kind || '').trim().toLowerCase();
    try {
      const cap = global.Capacitor || null;
      const permPlugin = cap?.Plugins?.BiNativePermissions;
      if (cap?.isNativePlatform?.() && permPlugin && typeof permPlugin.requestRuntimePermission === 'function') {
        const res = await permPlugin.requestRuntimePermission({ type: cleanKind });
        return { ok: Boolean(res?.granted !== false), nativeHandled: true, detail: res || null };
      }
      if (cleanKind === 'location' && cap?.isNativePlatform?.() && typeof cap?.Plugins?.Geolocation?.requestPermissions === 'function') {
        const res = await cap.Plugins.Geolocation.requestPermissions();
        return { ok: Boolean(res), nativeHandled: true, detail: res };
      }
    } catch (_e) {}
    return { ok: true, nativeHandled: false };
  }

  function translateDevicePermissionError(err, kind = 'general') {
    const msg = String(err?.message || err || '').trim();
    const code = Number(err?.code || 0);
    const name = String(err?.name || '').trim();
    const isDenied =
      code === 1 ||
      name === 'NotAllowedError' ||
      name === 'PermissionDeniedError' ||
      /denied|not allowed|permission/i.test(msg);
    const p = getProfile();
    if (kind === 'location') {
      if (isDenied) {
        if (p.isAndroidApk) {
          return tr('Chưa mở quyền Vị trí cho ứng dụng trong Cài đặt điện thoại (Hệ thống đã tự động nhận diện khu vực qua mạng).');
        }
        if (p.isIosInstalledApp) {
          return tr('Chưa cấp quyền Vị trí trên iPhone/iPad (Vào Cài đặt → Quyền riêng tư → Dịch vụ định vị nếu cần tọa độ chính xác).');
        }
        return tr('Chưa cấp quyền Vị trí trên thiết bị (Hệ thống đã tự động nhận diện khu vực qua mạng).');
      }
      return tr('Không lấy được tín hiệu vệ tinh GPS lúc này (Hệ thống đã tự động nhận diện khu vực qua mạng).');
    }
    if (kind === 'camera') {
      if (isDenied) {
        return p.isMobileInstalledApp
          ? tr('Chưa cấp quyền Máy ảnh cho ứng dụng. Bạn hãy bấm Cho phép trong Cài đặt ứng dụng hoặc dùng nút Chụp bằng Máy ảnh hệ thống ngay bên dưới.')
          : tr('Chưa cấp quyền Máy ảnh. Hãy bấm biểu tượng ổ khóa trên thanh địa chỉ để cho phép hoặc chọn ảnh sẵn có.');
      }
      return tr('Không mở được luồng Máy ảnh trực tiếp. Bạn có thể bấm nút Chụp bằng Máy ảnh hệ thống hoặc chọn ảnh sẵn có.');
    }
    if (kind === 'microphone') {
      if (isDenied) {
        return p.isMobileInstalledApp
          ? tr('Chưa cấp quyền Micro cho ứng dụng. Hãy bật quyền Micro trong Cài đặt điện thoại để thu âm trực tiếp.')
          : tr('Chưa cấp quyền Micro. Hãy cho phép quyền Micro trên trình duyệt để bắt đầu thu âm.');
      }
      return tr('Không kết nối được Micro trên thiết bị này.');
    }
    return msg || tr('Thiết bị chưa cấp quyền truy cập.');
  }

  const api = Object.freeze({
    __v247Ready: true,
    RUNTIMES,
    getProfile,
    getRuntime: () => getProfile().runtime,
    isInstalledApp: () => getProfile().isInstalledApp,
    isAndroidApk: () => getProfile().isAndroidApk,
    isIosInstalledApp: () => getProfile().isIosInstalledApp,
    isPcInstalledApp: () => getProfile().isPcInstalledApp,
    isMobileInstalledApp: () => getProfile().isMobileInstalledApp,
    isWebBrowser: () => getProfile().isWebBrowser,
    requestDevicePermissionIfNeeded,
    translateDevicePermissionError,
    syncDomAndUi,
    syncEntryGateInstalledUi,
    setSimulatedRuntimeForTest,
    clearSimulatedRuntimeForTest,
    subscribe(fn) {
      if (typeof fn === 'function') listeners.add(fn);
      return () => listeners.delete(fn);
    },
  });

  NS.runtimePlatform = api;
  global.NoirRuntimePlatform = api;

  syncDomAndUi(true);
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => syncDomAndUi(true), { once: true });
    }
    global.addEventListener?.('load', () => syncDomAndUi(false), { once: true });
  }
  NS.bus?.on?.('i18n:changed', () => syncEntryGateInstalledUi(getProfile()));
})(typeof window !== 'undefined' ? window : globalThis);
