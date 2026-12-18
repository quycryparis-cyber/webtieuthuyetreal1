/**
 * ============================================================================
 * 🔄 BI NOVEL STUDIO — HỆ THỐNG TỰ ĐỘNG CẬP NHẬT & TẢI TÀI NGUYÊN OTA (v212)
 * (modules/system/appOtaUpdater.js)
 * ============================================================================
 * - Chạy trên Web / Android APK (Capacitor) / iOS WebClip / PC WebApp.
 * - Trên Electron cục bộ (127.0.0.1): chỉ báo có bản PC mới & mở kho tải gói PC (0 lặp reload).
 * - Khi có phiên bản mới trong `version.json`:
 *     1) Hiện màn hình thông báo & thanh tiến độ tải tài nguyên thật (0% -> 100%).
 *     2) Tải song song 6 luồng vào Staging Cache riêng `bi-novel-studio-pwa-vNNN`
 *        (Tầng 1: SW `OTA_SYNC_ASSETS`; Tầng 2: `window.caches` dự phòng khi SW cũ chưa có listener).
 *     3) Xác thực `index.html` mới không bị trễ CDN & không HTML-poison.
 *     4) Lưu trọn bản thảo đang gõ (`autoSaver.triggerSave` + `sessionVault`) rồi áp dụng 1 lần.
 *     5) Circuit Breaker chặn tuyệt đối vòng lặp reload (>= 2 lần / 10 phút).
 * ============================================================================
 */
(function initAppOtaUpdater(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  if (NS.__V212_APP_OTA_UPDATER_READY__) return;
  NS.__V212_APP_OTA_UPDATER_READY__ = true;

  const MODAL_ID = 'modal-bi-ota-updater';
  const GUARD_KEY = 'noir_ota_guard_v1';
  const UPDATED_TOAST_KEY = 'bi_ota_just_updated_v212';
  const LOCAL_HASHES_KEY = 'bi_ota_local_files_v219';
  function getRemoteWebBaseUrl() {
    return (
      NS.runtimeOriginConfig?.getShareableWebUrl?.() ||
      NS.runtimeOriginConfig?.LEGACY_GITHUB_PAGES_URL ||
      'https://quycryparis-cyber.github.io/webtieuthuyetreal1/'
    );
  }
  const REMOTE_WEB_BASE_URL = getRemoteWebBaseUrl();
  const REMOTE_WEB_VERSION_URL = `${REMOTE_WEB_BASE_URL}version.json`;

  function readLocalFileHashes() {
    try {
      const raw = global.localStorage?.getItem(LOCAL_HASHES_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_e) {
      return {};
    }
  }

  function saveLocalFileHashes(filesMap) {
    if (!filesMap || typeof filesMap !== 'object') return;
    try {
      global.localStorage?.setItem(LOCAL_HASHES_KEY, JSON.stringify(filesMap));
    } catch (_e) {}
  }

  function computeDeltaPlan(remoteInfo) {
    const localHashes = readLocalFileHashes();
    const remoteFiles = remoteInfo?.files && typeof remoteInfo.files === 'object' ? remoteInfo.files : null;
    const remoteSizes = remoteInfo?.fileSizes && typeof remoteInfo.fileSizes === 'object' ? remoteInfo.fileSizes : {};
    const allAssets = remoteFiles
      ? Object.keys(remoteFiles)
      : Array.isArray(remoteInfo?.assets) && remoteInfo.assets.length
      ? remoteInfo.assets
      : ['./index.html', './sw.js', './manifest.json'];

    if (!remoteFiles || Object.keys(localHashes).length === 0) {
      const totalBytes = allAssets.reduce((sum, rel) => sum + Number(remoteSizes[rel] || 0), 0);
      return {
        isDelta: false,
        allAssets,
        changedFiles: allAssets,
        unchangedFiles: [],
        changedCount: allAssets.length,
        unchangedCount: 0,
        deltaBytes: totalBytes,
      };
    }

    const changedFiles = [];
    const unchangedFiles = [];
    let deltaBytes = 0;
    for (const rel of allAssets) {
      if (localHashes[rel] && localHashes[rel] === remoteFiles[rel]) {
        unchangedFiles.push(rel);
      } else {
        changedFiles.push(rel);
        deltaBytes += Number(remoteSizes[rel] || 0);
      }
    }
    return {
      isDelta: unchangedFiles.length > 0,
      allAssets,
      changedFiles,
      unchangedFiles,
      changedCount: changedFiles.length,
      unchangedCount: unchangedFiles.length,
      deltaBytes,
    };
  }

  function formatKbLabel(bytes) {
    const n = Number(bytes || 0);
    if (!n) return '';
    if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(n / 1024))} KB`;
  }

  async function sha256HexClient(arrayBuffer) {
    if (!global.crypto?.subtle?.digest) return '';
    const digest = await global.crypto.subtle.digest('SHA-256', arrayBuffer);
    const bytes = new Uint8Array(digest);
    let hex = '';
    for (let i = 0; i < bytes.length; i += 1) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return hex;
  }

  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const tr = (s) =>
    NS.i18n?.translateText ? NS.i18n.translateText(String(s || '')) : String(s || '');

  function parseVersionNum(v) {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    const m = String(v || '').match(/(\d{2,})/);
    return m ? parseInt(m[1], 10) : 0;
  }

  function getLocalVersionNum() {
    if (Number.isFinite(Number(global.__BI_APP_VERSION__)) && Number(global.__BI_APP_VERSION__) > 0) {
      return Number(global.__BI_APP_VERSION__);
    }
    const badge = typeof document !== 'undefined' ? document.getElementById('header-app-version-badge')?.textContent : '';
    const fromBadge = parseVersionNum(badge);
    if (fromBadge > 0) return fromBadge;
    return parseVersionNum(typeof document !== 'undefined' ? document.title : '') || 212;
  }

  function isElectronLocalApp(loc = global.location, ua = global.navigator?.userAgent || '') {
    const host = String(loc?.hostname || '');
    return (host === '127.0.0.1' || host === 'localhost') && /Electron/i.test(String(ua));
  }

  function readCircuitGuard() {
    try {
      const raw = global.localStorage?.getItem(GUARD_KEY);
      if (!raw) return { targetVer: 0, attempts: 0, lastAt: 0 };
      const parsed = JSON.parse(raw);
      return {
        targetVer: Number(parsed?.targetVer || 0),
        attempts: Number(parsed?.attempts || 0),
        lastAt: Number(parsed?.lastAt || 0),
      };
    } catch (_e) {
      return { targetVer: 0, attempts: 0, lastAt: 0 };
    }
  }

  function canAttemptAutoReload(targetVerNum, nowMs = Date.now()) {
    const g = readCircuitGuard();
    const tenMin = 10 * 60 * 1000;
    if (g.targetVer === Number(targetVerNum) && nowMs - g.lastAt < tenMin && g.attempts >= 2) {
      return false;
    }
    return true;
  }

  function recordReloadAttempt(targetVerNum, nowMs = Date.now()) {
    const g = readCircuitGuard();
    const tenMin = 10 * 60 * 1000;
    const sameWindow = g.targetVer === Number(targetVerNum) && nowMs - g.lastAt < tenMin;
    const next = {
      targetVer: Number(targetVerNum),
      attempts: sameWindow ? g.attempts + 1 : 1,
      lastAt: nowMs,
    };
    try {
      global.localStorage?.setItem(GUARD_KEY, JSON.stringify(next));
    } catch (_e) {}
    return next;
  }

  function resetCircuitGuard() {
    try {
      global.localStorage?.removeItem(GUARD_KEY);
    } catch (_e) {}
  }

  function isHtmlPoison(url, contentType) {
    const ct = String(contentType || '').toLowerCase();
    const isCodeOrImg = /\.(?:m?js|css|json|png|jpe?g|webp|ico|svg)$/i.test(String(url || '').split('?')[0]);
    return isCodeOrImg && ct.includes('text/html');
  }

  let _lastCheckAt = 0;
  let _isDownloading = false;
  let _dismissedVer = 0;

  function getRemoteWebCandidateUrls() {
    const roc = NS.runtimeOriginConfig;
    const raw = [
      getRemoteWebBaseUrl(),
      roc?.PRIMARY_CANONICAL_URL,
      roc?.CLOUDFLARE_FALLBACK_URL,
      roc?.LEGACY_GITHUB_PAGES_URL,
      'https://quycryparis-cyber.github.io/webtieuthuyetreal1/',
    ].filter(Boolean);
    return Array.from(new Set(raw.map((u) => (String(u).endsWith('/') ? String(u) : `${u}/`))));
  }

  async function fetchRemoteVersionJson(timeoutMs = 5000) {
    if (typeof fetch !== 'function') return null;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
    const candidateUrls = isElectronLocalApp()
      ? getRemoteWebCandidateUrls().map((base) => `${base}version.json?t=${Date.now()}`)
      : [`./version.json?t=${Date.now()}`];
    for (const url of candidateUrls) {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
      try {
        const res = await fetch(url, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
        if (timer) clearTimeout(timer);
        if (!res || !res.ok) continue;
        const data = await res.json();
        if (!data || typeof data !== 'object') continue;
        const versionNum = parseVersionNum(data.versionNum || data.version);
        if (!versionNum) continue;
        return {
          version: data.version || `v${versionNum}`,
          versionNum,
          cacheName: data.cacheName || `bi-novel-studio-pwa-v${versionNum}`,
          builtAt: data.builtAt || '',
          assets: Array.isArray(data.assets) ? data.assets : [],
          files: data.files && typeof data.files === 'object' ? data.files : null,
          fileSizes: data.fileSizes && typeof data.fileSizes === 'object' ? data.fileSizes : {},
          changelogVi: Array.isArray(data.changelogVi) ? data.changelogVi : [],
        };
      } catch (_e) {
        if (timer) clearTimeout(timer);
      }
    }
    return null;
  }

  async function saveDraftsBeforeReload() {
    try {
      if (typeof NS.autoSaver?.triggerSave === 'function') {
        await Promise.race([
          NS.autoSaver.triggerSave(false),
          new Promise((r) => setTimeout(r, 1500)),
        ]);
      }
    } catch (_e1) {}
    try {
      NS.sessionVault?.captureLiveStateSync?.();
    } catch (_e2) {}
  }

  async function stageAssetsViaWindowCaches(remoteInfo, onProgress, deltaPlan = null) {
    const plan = deltaPlan || computeDeltaPlan(remoteInfo);
    const cacheName = remoteInfo.cacheName || `bi-novel-studio-pwa-${remoteInfo.version}`;
    const rawAssets = plan.allAssets;
    const unchangedSet = new Set(plan.unchangedFiles);
    const remoteFiles = remoteInfo.files || null;
    const total = rawAssets.length;
    let done = 0;
    let reusedCount = 0;
    let fetchedCount = 0;
    let hashMismatchCount = 0;
    let indexHtmlText = '';

    const cache = typeof global.caches?.open === 'function' ? await global.caches.open(cacheName) : null;
    let cursor = 0;
    const workers = Array.from({ length: Math.min(6, Math.max(1, total)) }, async () => {
      while (cursor < total) {
        const idx = cursor++;
        const rel = rawAssets[idx];
        const expectedHash = remoteFiles ? String(remoteFiles[rel] || '') : '';
        if (unchangedSet.has(rel) && cache && typeof global.caches?.match === 'function') {
          try {
            const oldHit = await global.caches.match(rel, { ignoreSearch: true });
            if (oldHit && oldHit.ok) {
              await cache.put(rel, oldHit.clone());
              reusedCount += 1;
              done += 1;
              onProgress({ done, total, reusedCount, fetchedCount, pct: Math.min(100, Math.round((done / Math.max(1, total)) * 100)), currentFile: rel });
              continue;
            }
          } catch (_eReuse) {}
        }
        const bustParam = expectedHash ? `h=${encodeURIComponent(expectedHash.slice(0, 8))}` : `_ota=${encodeURIComponent(remoteInfo.version)}`;
        const bustUrl = `${rel}${rel.includes('?') ? '&' : '?'}${bustParam}`;
        for (let attempt = 0; attempt < 3; attempt += 1) {
          if (attempt > 0) await new Promise((r) => setTimeout(r, 350 * attempt));
          try {
            const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
            const res = await fetch(bustUrl, { cache: 'no-store', credentials: 'same-origin', signal: ctrl ? ctrl.signal : undefined });
            if (timer) clearTimeout(timer);
            const ct = res?.headers?.get?.('content-type') || '';
            if (res && res.ok && !isHtmlPoison(rel, ct)) {
              const buf = await res.clone().arrayBuffer();
              if (expectedHash) {
                const actualHash = await sha256HexClient(buf);
                if (actualHash && actualHash !== expectedHash) {
                  if (attempt === 2) hashMismatchCount += 1;
                  continue;
                }
              }
              if (rel === './index.html' || rel === 'index.html') {
                try { indexHtmlText = new TextDecoder('utf-8').decode(buf); } catch (_eTxt) {}
              }
              if (cache) await cache.put(rel, new Response(buf, { status: res.status, statusText: res.statusText, headers: new Headers(res.headers) }));
              fetchedCount += 1;
              break;
            }
          } catch (_eOne) {}
        }
        done += 1;
        onProgress({ done, total, reusedCount, fetchedCount, pct: Math.min(100, Math.round((done / Math.max(1, total)) * 100)), currentFile: rel });
      }
    });
    await Promise.all(workers);

    // Xác thực index.html mới + SHA-256 chống CDN Skew
    const hasMarker =
      !indexHtmlText ||
      indexHtmlText.includes(remoteInfo.version) ||
      indexHtmlText.includes(`__BI_APP_VERSION__ = ${remoteInfo.versionNum}`);
    const cdnSkew = hashMismatchCount > 0 || Boolean(indexHtmlText && !hasMarker);
    return { ok: !cdnSkew, cacheName, cdnSkew, hashMismatchCount, reusedCount, fetchedCount, done, total };
  }

  async function stageAssetsViaSwOrFallback(remoteInfo, onProgress, deltaPlan = null) {
    const plan = deltaPlan || computeDeltaPlan(remoteInfo);
    const swCtrl = global.navigator?.serviceWorker?.controller;
    if (swCtrl && typeof swCtrl.postMessage === 'function') {
      const swResult = await new Promise((resolve) => {
        let acked = false;
        const ackTimer = setTimeout(() => {
          if (!acked) {
            global.navigator.serviceWorker.removeEventListener('message', onMsg);
            resolve({ fallback: true });
          }
        }, 650);

        const onMsg = (ev) => {
          const msg = ev?.data;
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'OTA_ACK' && msg.version === remoteInfo.version) {
            acked = true;
            clearTimeout(ackTimer);
          } else if (msg.type === 'OTA_PROGRESS' && msg.version === remoteInfo.version) {
            acked = true;
            clearTimeout(ackTimer);
            onProgress({
              done: msg.done,
              total: msg.total,
              reusedCount: msg.reusedCount || 0,
              fetchedCount: msg.fetchedCount || 0,
              pct: msg.pct,
              currentFile: msg.currentFile || '',
            });
          } else if (msg.type === 'OTA_DONE' && msg.version === remoteInfo.version) {
            clearTimeout(ackTimer);
            global.navigator.serviceWorker.removeEventListener('message', onMsg);
            resolve({
              ok: Boolean(msg.ok),
              cacheName: msg.cacheName,
              cdnSkew: Boolean(msg.cdnSkew),
              hashMismatchCount: msg.hashMismatchCount || 0,
              reusedCount: msg.reusedCount || 0,
              fetchedCount: msg.fetchedCount || 0,
              done: msg.done,
              total: msg.total,
            });
          }
        };
        global.navigator.serviceWorker.addEventListener('message', onMsg);
        swCtrl.postMessage({
          type: 'OTA_DELTA_SYNC',
          version: remoteInfo.version,
          versionNum: remoteInfo.versionNum,
          cacheName: remoteInfo.cacheName,
          assets: plan.allAssets,
          files: remoteInfo.files || null,
          unchangedFiles: plan.unchangedFiles,
        });
      });
      if (!swResult.fallback) return swResult;
    }
    return stageAssetsViaWindowCaches(remoteInfo, onProgress, plan);
  }

  function showUpdateModal(remoteInfo, { autoStartDownload = false, demoOnly = false } = {}) {
    if (typeof document === 'undefined' || !remoteInfo) return null;
    document.getElementById(MODAL_ID)?.remove();

    const localVer = getLocalVersionNum();
    const isElectron = isElectronLocalApp();
    const hasElectronDelta = isElectron && typeof global.NoirDesktopLocalEngine?.applyDeltaUpdate === 'function';
    const deltaPlan = computeDeltaPlan(remoteInfo);
    const sizeText = formatKbLabel(deltaPlan.deltaBytes);
    const deltaSummaryLine = deltaPlan.isDelta
      ? `${tr('Chỉ cần tải phần thay đổi')}: ${deltaPlan.changedCount} ${tr('tệp')}${sizeText ? ` (~${sizeText})` : ''} — ${tr('không cần tải lại bộ cài ứng dụng!')}`
      : `${tr('Sẵn sàng tải phần cập nhật phiên bản mới')}${sizeText ? ` (~${sizeText})` : ''} — ${tr('giữ nguyên toàn bộ bản thảo & gói tiện ích.')}`;
    const notes = remoteInfo.changelogVi?.length
      ? remoteInfo.changelogVi
      : [
          'Cải thiện tốc độ xử lý, đồng bộ ngôn ngữ và độ mượt trên cả Điện thoại & Máy tính.',
          'Tự động cập nhật đầy đủ tài nguyên để bạn dùng mượt kể cả khi ngoại tuyến.',
        ];

    const modal = document.createElement('div');
    modal.id = MODAL_ID;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', tr('Cập nhật phiên bản mới'));
    modal.setAttribute('data-at-id', 'modal-bi-ota-updater');
    modal.className = 'fixed inset-0 z-[2147483170] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4';

    modal.innerHTML = `
      <div class="w-full max-w-md rounded-2xl border-2 border-emerald-400/60 bg-zinc-950 text-zinc-100 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        <div class="px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-emerald-950/85 via-zinc-900 to-sky-950/75 flex items-center justify-between gap-2">
          <div class="min-w-0 flex-1">
            <div class="text-sm sm:text-base font-extrabold text-emerald-200 leading-tight">✨ ${esc(tr('Đã Có Phiên Bản Mới'))} (${esc(remoteInfo.version)})</div>
            <div class="text-[11px] text-zinc-300 mt-0.5">${esc(tr('Phiên bản hiện tại'))}: v${localVer} → <strong class="text-emerald-300">${esc(remoteInfo.version)}</strong></div>
          </div>
          <button type="button" id="btn-bi-ota-close-x" data-at-id="btn-bi-ota-close-x" class="px-2.5 py-1.5 min-h-[34px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs cursor-pointer shrink-0">✕</button>
        </div>

        <div class="p-4 space-y-3.5 overflow-y-auto">
          <div class="rounded-xl border border-zinc-800 bg-zinc-900/80 p-3 space-y-1.5">
            <div class="text-xs font-bold text-sky-300">📋 ${esc(tr('Điểm mới trong bản cập nhật này:'))}</div>
            <ul class="list-disc pl-4 space-y-1 text-xs text-zinc-200 leading-relaxed">
              ${notes.slice(0, 4).map((n) => `<li>${esc(tr(n))}</li>`).join('')}
            </ul>
          </div>

          <div id="bi-ota-progress-box" class="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3 space-y-2">
            <div class="flex items-center justify-between gap-2 text-xs">
              <span id="bi-ota-status-line" class="font-bold text-emerald-200">${esc(isElectron && !hasElectronDelta ? tr('Mở kho tải bản PC mới để cập nhật ứng dụng máy tính.') : deltaSummaryLine)}</span>
              <span id="bi-ota-pct-text" class="font-extrabold text-emerald-300 shrink-0">0%</span>
            </div>
            <div class="w-full h-3 rounded-full bg-zinc-800 overflow-hidden">
              <div id="bi-ota-progress-bar" class="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-400 to-sky-400 transition-all duration-200" style="width: 0%"></div>
            </div>
            <div id="bi-ota-meta-line" class="text-[11px] text-zinc-400">${esc(tr('Tự động lưu toàn bộ dữ liệu trước khi khởi động lại bản mới (không cần tải lại tệp APK/ZIP).'))}</div>
          </div>
        </div>

        <div class="px-4 py-3 border-t border-zinc-800 bg-zinc-900/75 flex flex-wrap items-center justify-between gap-2">
          <button type="button" id="btn-bi-ota-later" data-at-id="btn-bi-ota-later" class="px-3.5 py-2 min-h-[40px] rounded-xl border border-zinc-600 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 font-bold text-xs cursor-pointer">⏳ ${esc(tr('Để sau'))}</button>
          <button type="button" id="btn-bi-ota-update-now" data-at-id="btn-bi-ota-update-now" class="flex-1 sm:flex-initial px-4 py-2 min-h-[40px] rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-extrabold text-xs sm:text-sm cursor-pointer shadow-lg">
            ${isElectron && !hasElectronDelta ? `💻 ${esc(tr('Mở kho tải bản PC mới'))}` : `⬇️ ${esc(tr('Tải Phần Cập Nhật Ngay (1 Chạm)'))}`}
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const statusEl = modal.querySelector('#bi-ota-status-line');
    const pctEl = modal.querySelector('#bi-ota-pct-text');
    const barEl = modal.querySelector('#bi-ota-progress-bar');
    const metaEl = modal.querySelector('#bi-ota-meta-line');
    const btnNow = modal.querySelector('#btn-bi-ota-update-now');
    const btnLater = modal.querySelector('#btn-bi-ota-later');

    const close = () => {
      _dismissedVer = remoteInfo.versionNum;
      modal.remove();
    };
    modal.querySelector('#btn-bi-ota-close-x')?.addEventListener('click', close);
    btnLater?.addEventListener('click', close);

    const runDownload = async () => {
      if (isElectron && !hasElectronDelta) {
        close();
        NS.appDownloadHub?.openHubModal?.('pc');
        return;
      }
      if (_isDownloading) return;
      _isDownloading = true;
      if (btnNow) {
        btnNow.disabled = true;
        btnNow.textContent = `⏳ ${tr('Đang tải phần cập nhật...')}`;
      }
      try {
        if (hasElectronDelta) {
          if (statusEl) statusEl.textContent = `📥 ${tr('Đang tải phần thay đổi cho ứng dụng PC')} ${remoteInfo.version}...`;
          if (pctEl) pctEl.textContent = '35%';
          if (barEl) barEl.style.width = '35%';
          await saveDraftsBeforeReload();
          const eRes = await global.NoirDesktopLocalEngine.applyDeltaUpdate({
            version: remoteInfo.version,
            baseUrl: REMOTE_WEB_BASE_URL,
            files: remoteInfo.files || {},
            changedFiles: deltaPlan.changedFiles,
          });
          if (!eRes?.ok) throw new Error(eRes?.error || 'Electron delta failed');
          if (remoteInfo.files) saveLocalFileHashes(remoteInfo.files);
          if (pctEl) pctEl.textContent = '100%';
          if (barEl) barEl.style.width = '100%';
          if (statusEl) statusEl.textContent = `🚀 ${tr('Đã cập nhật xong — đang mở bản mới')} ${remoteInfo.version}...`;
          try { global.sessionStorage?.setItem(UPDATED_TOAST_KEY, remoteInfo.version); } catch (_e) {}
          return;
        }
        const res = demoOnly
          ? await (async () => {
              for (const p of [24, 58, 86, 100]) {
                if (pctEl) pctEl.textContent = `${p}%`;
                if (barEl) barEl.style.width = `${p}%`;
                if (statusEl) statusEl.textContent = `📥 ${tr('Đang tải phần cập nhật')} ${remoteInfo.version}...`;
                if (metaEl) metaEl.textContent = `${Math.round((p / 100) * Math.max(1, deltaPlan.changedCount))} / ${Math.max(1, deltaPlan.changedCount)} ${tr('tệp thay đổi')}`;
                await new Promise((r) => setTimeout(r, 80));
              }
              return { ok: true, demo: true };
            })()
          : await stageAssetsViaSwOrFallback(
              remoteInfo,
              ({ done, total, reusedCount, fetchedCount, pct }) => {
                if (pctEl) pctEl.textContent = `${pct}%`;
                if (barEl) barEl.style.width = `${pct}%`;
                if (statusEl) statusEl.textContent = `📥 ${tr('Đang tải phần cập nhật')} ${remoteInfo.version}...`;
                if (metaEl) {
                  metaEl.textContent =
                    reusedCount > 0
                      ? `${tr('Đã tải mới')}: ${fetchedCount} · ${tr('Giữ nguyên')}: ${reusedCount} (${done}/${total})`
                      : `${done} / ${total} ${tr('tài nguyên')}`;
                }
              },
              deltaPlan
            );

        if (res?.demo) {
          if (statusEl) statusEl.textContent = `✅ ${tr('Đã tải xong 100% tài nguyên bản mới!')}`;
          if (btnNow) {
            btnNow.disabled = false;
            btnNow.textContent = `✅ ${tr('Sẵn sàng áp dụng bản mới')}`;
          }
          _isDownloading = false;
          return;
        }

        if (res?.cdnSkew) {
          if (statusEl) statusEl.textContent = `⏳ ${tr('Máy chủ đang đồng bộ bản mới, vui lòng thử lại sau 1–2 phút!')}`;
          if (btnNow) {
            btnNow.disabled = false;
            btnNow.textContent = `🔄 ${tr('Thử lại')}`;
          }
          _isDownloading = false;
          return;
        }

        if (!canAttemptAutoReload(remoteInfo.versionNum)) {
          if (statusEl) statusEl.textContent = `✅ ${tr('Đã tải xong tài nguyên! Hãy đóng và mở lại ứng dụng để áp dụng.')}`;
          if (btnNow) {
            btnNow.disabled = false;
            btnNow.textContent = `✅ ${tr('Đóng thông báo')}`;
            btnNow.onclick = close;
          }
          _isDownloading = false;
          return;
        }

        if (statusEl) statusEl.textContent = `💾 ${tr('Đang lưu an toàn bản thảo trước khi áp dụng...')}`;
        await saveDraftsBeforeReload();
        if (remoteInfo.files) saveLocalFileHashes(remoteInfo.files);
        recordReloadAttempt(remoteInfo.versionNum);
        try { global.sessionStorage?.setItem(UPDATED_TOAST_KEY, remoteInfo.version); } catch (_e) {}

        // Kích hoạt Staging Cache & SW mới rồi tải lại sạch 1 lần duy nhất
        try {
          const reg = await global.navigator?.serviceWorker?.getRegistration?.();
          reg?.active?.postMessage?.({ type: 'ACTIVATE_STAGED_OTA', cacheName: remoteInfo.cacheName, version: remoteInfo.version });
          if (reg?.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          } else {
            await reg?.update?.().catch(() => {});
          }
        } catch (_eSw) {}

        if (statusEl) statusEl.textContent = `🚀 ${tr('Đã tải xong 100% — đang mở phiên bản mới')} ${remoteInfo.version}...`;
        setTimeout(() => global.location?.reload?.(), 350);
      } catch (_eDl) {
        if (statusEl) statusEl.textContent = `⚠️ ${tr('Mạng tạm gián đoạn khi tải tài nguyên. Bấm thử lại sau nhé!')}`;
        if (btnNow) {
          btnNow.disabled = false;
          btnNow.textContent = `🔄 ${tr('Thử tải lại')}`;
        }
        _isDownloading = false;
      }
    };

    btnNow?.addEventListener('click', runDownload);
    if (autoStartDownload && !isElectron) {
      runDownload();
    }
    return modal;
  }

  async function checkForUpdate({ manual = false, silent = true } = {}) {
    const now = Date.now();
    if (!manual && now - _lastCheckAt < 5 * 60 * 1000) return { checked: false, reason: 'throttled' };
    _lastCheckAt = now;

    const remote = await fetchRemoteVersionJson(5000);
    if (!remote) {
      if (manual) NS.utils?.showToast?.(`ℹ️ ${tr('Không thể kiểm tra cập nhật lúc này (kiểm tra lại kết nối mạng).')}`, 'info', 2800);
      return { checked: false, reason: 'offline_or_missing' };
    }

    const localVer = getLocalVersionNum();
    if (remote.versionNum > localVer) {
      if (!manual && _dismissedVer === remote.versionNum) {
        return { checked: true, hasUpdate: true, dismissed: true, remote };
      }
      showUpdateModal(remote, { autoStartDownload: false });
      return { checked: true, hasUpdate: true, localVer, remote };
    }

    resetCircuitGuard();
    if (remote.files && Object.keys(readLocalFileHashes()).length === 0) {
      saveLocalFileHashes(remote.files);
    }
    if (manual && !silent) {
      NS.utils?.showToast?.(`✅ ${tr('Bạn đang sử dụng phiên bản mới nhất')} (v${localVer})!`, 'success', 2800);
    }
    return { checked: true, hasUpdate: false, localVer, remote };
  }

  function bootOtaWatcher() {
    if (typeof document === 'undefined') return;
    // Hiện thông báo chúc mừng nếu vừa tự động cập nhật xong
    try {
      const justUpdated = global.sessionStorage?.getItem(UPDATED_TOAST_KEY);
      if (justUpdated) {
        global.sessionStorage.removeItem(UPDATED_TOAST_KEY);
        resetCircuitGuard();
        setTimeout(() => {
          NS.utils?.showToast?.(`🎉 ${tr('Đã cập nhật hoàn tất lên phiên bản mới')} ${justUpdated}!`, 'success', 4200);
          // v213: Ngay sau khi cập nhật bản mới -> tự động quét xem máy còn thiếu thư viện OSS mới nào không để hỏi tải về!
          NS.ossHub?.maybeShowNewLibrariesUpdatePrompt?.({ afterOtaUpdate: true });
        }, 1200);
      }
    } catch (_eT) {}

    // Tự động kiểm tra bản mới sau khi app vào ổn định 4.5s (không cản màn hình tải)
    setTimeout(() => {
      if (global.location?.protocol === 'http:' || global.location?.protocol === 'https:') {
        checkForUpdate({ manual: false, silent: true }).catch(() => {});
      }
    }, 4500);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkForUpdate({ manual: false, silent: true }).catch(() => {});
      }
    });
    global.addEventListener('online', () => {
      checkForUpdate({ manual: false, silent: true }).catch(() => {});
    });
  }

  const api = Object.freeze({
    getLocalVersionNum,
    isElectronLocalApp,
    canAttemptAutoReload,
    recordReloadAttempt,
    resetCircuitGuard,
    computeDeltaPlan,
    checkForUpdate,
    showUpdateModal,
    fetchRemoteVersionJson,
  });

  NS.appOtaUpdater = api;
  global.NoirAppOtaUpdater = api;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bootOtaWatcher, { once: true });
    } else {
      bootOtaWatcher();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
