/**
 * ============================================================================
 * BI NOVEL STUDIO — CẤU HÌNH ORIGIN ĐỘNG & ĐỊNH TUYẾN DUAL-HOST (v246)
 * (modules/system/runtimeOriginConfig.js)
 * ============================================================================
 * Tách hoàn toàn cấu hình tên miền khỏi mã nguồn từng module để:
 *  1. Chạy mượt trên cả tên miền chính thức (`webtieuthuyetdang.id.vn`),
 *     hạ tầng Cloudflare Pages (`webtieuthuyetdang.pages.dev`) lẫn Trạm Di cư
 *     GitHub Pages (`quycryparis-cyber.github.io/webtieuthuyetreal1/`).
 *  2. Giữ đồng nhất cây mã băm SHA-256 trong `version.json` giữa hai đầu
 *     Dual-Host (không gây cảnh báo sai lệch từ `mod30` hay lặp Delta OTA).
 * ============================================================================
 */
(function initBiRuntimeOriginConfig(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const PRIMARY_CANONICAL_ORIGIN = 'https://webtieuthuyetdang.pages.dev';
  const PRIMARY_CANONICAL_URL = 'https://webtieuthuyetdang.pages.dev/';
  const CLOUDFLARE_FALLBACK_ORIGIN = 'https://webtieuthuyetdang.pages.dev';
  const CLOUDFLARE_FALLBACK_URL = 'https://webtieuthuyetdang.pages.dev/';
  const LEGACY_GITHUB_HOST = 'quycryparis-cyber.github.io';
  const LEGACY_GITHUB_PAGES_URL = 'https://quycryparis-cyber.github.io/webtieuthuyetreal1/';

  function _normalizeDirPath(pathname) {
    const raw = String(pathname || '/');
    if (raw.endsWith('/')) return raw;
    const lastSlash = raw.lastIndexOf('/');
    const tail = lastSlash >= 0 ? raw.slice(lastSlash + 1) : raw;
    if (tail.includes('.')) {
      return raw.slice(0, Math.max(1, lastSlash + 1));
    }
    return `${raw}/`;
  }

  function isLegacyGithubOrigin(loc) {
    const l = loc || global.location;
    const host = String(l?.hostname || '').toLowerCase();
    return host === LEGACY_GITHUB_HOST;
  }

  function isLocalOrLoopback(loc) {
    const l = loc || global.location;
    const proto = String(l?.protocol || '').toLowerCase();
    const host = String(l?.hostname || '').toLowerCase();
    if (proto === 'file:' || proto === 'capacitor:' || proto === 'app:') return true;
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.local');
  }

  function isOfficialPrimaryOrigin(loc) {
    const l = loc || global.location;
    const host = String(l?.hostname || '').toLowerCase();
    return (
      host === 'webtieuthuyetdang.id.vn' ||
      host === 'www.webtieuthuyetdang.id.vn' ||
      host === 'webtieuthuyetdang.pages.dev' ||
      host.endsWith('.webtieuthuyetdang.pages.dev') ||
      host === 'webtieuthuyetdang.dpdns.org' ||
      host === 'webtieuthuyetdang.qzz.io'
    );
  }

  /**
   * Trả về URL gốc (luôn kết thúc bằng `/`) cho các tác vụ OTA, QR Bridge, Mở Tab Mới:
   * - Khi đang chạy qua HTTP/HTTPS trên tên miền thật (hoặc `github.io` / `pages.dev`),
   *   giữ nguyên Origin & thư mục gốc thực tế của phiên hiện tại để 0 lỗi CORS / 404.
   * - Khi chạy từ `file://` hoặc môi trường đóng gói không có remote origin,
   *   trả về URL chính thức (hoặc fallback đã xác nhận).
   */
  function getAppBaseUrl(loc) {
    const l = loc || global.location;
    const proto = String(l?.protocol || '').toLowerCase();
    const host = String(l?.hostname || '').toLowerCase();
    if ((proto === 'https:' || proto === 'http:') && host && host !== 'localhost' && host !== '127.0.0.1') {
      const dir = _normalizeDirPath(l.pathname);
      return `${l.origin}${dir}`;
    }
    try {
      const cachedLive = global.localStorage?.getItem?.('bns_verified_live_base_url_v246');
      if (cachedLive && /^https:\/\/.+/i.test(cachedLive)) {
        return cachedLive.endsWith('/') ? cachedLive : `${cachedLive}/`;
      }
    } catch (_e) {}
    return PRIMARY_CANONICAL_URL;
  }

  function getVersionJsonUrl(loc) {
    return `${getAppBaseUrl(loc)}version.json`;
  }

  function getOAuthOriginHint(loc) {
    const l = loc || global.location;
    const proto = String(l?.protocol || '').toLowerCase();
    if (proto === 'https:' || (proto === 'http:' && (l?.hostname === 'localhost' || l?.hostname === '127.0.0.1'))) {
      return String(l.origin);
    }
    return PRIMARY_CANONICAL_ORIGIN;
  }

  function getShareableWebUrl(loc) {
    if (isOfficialPrimaryOrigin(loc)) return getAppBaseUrl(loc);
    try {
      const verified = global.localStorage?.getItem?.('bns_verified_live_base_url_v246');
      if (verified && /^https:\/\/.+/i.test(verified)) {
        return verified.endsWith('/') ? verified : `${verified}/`;
      }
    } catch (_e) {}
    const l = loc || global.location;
    if (String(l?.protocol || '').toLowerCase() === 'https:') {
      return getAppBaseUrl(l);
    }
    return PRIMARY_CANONICAL_URL;
  }

  const api = Object.freeze({
    PRIMARY_CANONICAL_ORIGIN,
    PRIMARY_CANONICAL_URL,
    CLOUDFLARE_FALLBACK_ORIGIN,
    CLOUDFLARE_FALLBACK_URL,
    LEGACY_GITHUB_HOST,
    LEGACY_GITHUB_PAGES_URL,
    isLegacyGithubOrigin,
    isLocalOrLoopback,
    isOfficialPrimaryOrigin,
    getAppBaseUrl,
    getVersionJsonUrl,
    getOAuthOriginHint,
    getShareableWebUrl,
  });

  NS.runtimeOriginConfig = api;
  global.BiRuntimeOriginConfig = api;
})(typeof window !== 'undefined' ? window : globalThis);
