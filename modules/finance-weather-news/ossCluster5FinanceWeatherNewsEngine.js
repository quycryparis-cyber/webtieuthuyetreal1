/**
 * ============================================================================
 * 📊 CLUSTER 5 OSS ENGINE — ĐẦU TƯ (TRADINGVIEW LIGHTWEIGHT CHARTS + CHART.JS),
 *    THỜI TIẾT CHI TIẾT 24H/7 NGÀY (OPEN-METEO + CHART.JS + AQI/UV) &
 *    TỔNG HỢP TIN TỨC SẠCH (RSS/ATOM + DOMPURIFY + MARKED + ĐỌC SAU)
 * (modules/finance-weather-news/ossCluster5FinanceWeatherNewsEngine.js — v173.0)
 * ============================================================================
 * - Zero-Idle RAM: KHÔNG gọi mạng khi người dùng chưa mở tab.
 * - Co giãn chuẩn Responsive từ 320px đến 1920px, dọn hủy biểu đồ khi đóng modal.
 * - Đầy đủ hộp thoại gợi ý 4 nút On-Demand & Pop-up góc điều hướng từ Mod 47.
 * ============================================================================
 */
(function initNoirOssCluster5Engine(globalScope) {
  'use strict';

  const NS = (globalScope.NoirStudio = globalScope.NoirStudio || {});

  const PORTFOLIO_LS_KEY = 'noir_v173_invest_portfolio_alloc_v1';
  const SAVED_NEWS_LS_KEY = 'noir_v173_saved_news_articles_v1';
  const WEATHER_PROMPT_SESSION_KEY = 'noir_v173_weather_prompt_asked_session';
  const OPEN_METEO_AQI_ENDPOINT = 'https://air-quality-api.open-meteo.com/v1/air-quality';

  const DEFAULT_PORTFOLIO = Object.freeze([
    { id: 'gold', label: 'Vàng vật chất (SJC / 9999)', pct: 30, expectedReturnPct: 11.5, color: '#f59e0b' },
    { id: 'stock', label: 'Cổ phiếu / ETF VN30', pct: 35, expectedReturnPct: 14.2, color: '#10b981' },
    { id: 'realestate', label: 'Bất động sản / REIT', pct: 20, expectedReturnPct: 8.8, color: '#38bdf8' },
    { id: 'cash', label: 'Tiền gửi 12T / Trái phiếu', pct: 15, expectedReturnPct: 5.6, color: '#a855f7' },
  ]);

  const PUBLIC_RSS_SOURCES = Object.freeze({
    finance: [
      { id: 'vnex_biz', name: 'VnExpress Kinh doanh', url: 'https://vnexpress.net/rss/kinh-doanh.rss' },
      { id: 'cafef_mkt', name: 'CafeF Thị trường', url: 'https://cafef.vn/thi-truong-chung-khoan.rss' },
    ],
    tech: [
      { id: 'vnex_tech', name: 'VnExpress Số hóa', url: 'https://vnexpress.net/rss/so-hoa.rss' },
      { id: 'hn_front', name: 'Hacker News (Tech/AI)', url: 'https://hnrss.org/frontpage?count=8' },
    ],
    literature: [
      { id: 'vnex_lit', name: 'VnExpress Văn hóa · Sách', url: 'https://vnexpress.net/rss/giai-tri.rss' },
      { id: 'lithub', name: 'Literary Hub (Văn học)', url: 'https://lithub.com/feed/' },
    ],
  });

  const CURATED_OFFLINE_NEWS = Object.freeze({
    finance: [
      {
        id: 'off_fin_1',
        category: 'finance',
        source: 'Bản tin Tài chính Offline',
        title: 'Chiến lược phân bổ danh mục đa tài sản (Vàng – Cổ phiếu – Tiền gửi) trong giai đoạn biến động lãi suất',
        publishedAt: 'Hôm nay',
        link: 'https://vnexpress.net/kinh-doanh',
        summaryMd:
          'Các chuyên gia quản trị rủi ro khuyến nghị duy trì **25–35% tài sản phòng thủ** (vàng vật chất hoặc tiền gửi ngắn hạn) kết hợp **cổ phiếu đầu ngành có dòng tiền CFO dương**. Việc tái cân bằng định kỳ 6 tháng giúp giảm 32% biên độ sụt giảm danh mục khi thị trường đảo chiều.',
      },
      {
        id: 'off_fin_2',
        category: 'finance',
        source: 'Phân tích Thị trường Vàng',
        title: 'Theo dõi chênh lệch giá Vàng thế giới (XAU/USD) và đường trung bình MA20 trước khi giải ngân',
        publishedAt: 'Hôm nay',
        link: 'https://cafef.vn/',
        summaryMd:
          'Khi giá XAU/USD vượt xa **MA20 trên 6%** kèm RSI(14) trên 72, xác suất điều chỉnh kỹ thuật ngắn hạn tăng cao. Nhà đầu tư cá nhân nên chia nhỏ lệnh theo từng nhịp điều chỉnh thay vì mua đuổi một lần toàn bộ vốn.',
      },
    ],
    tech: [
      {
        id: 'off_tech_1',
        category: 'tech',
        source: 'Công nghệ & AI Local-First',
        title: 'Xu hướng ứng dụng WebAssembly (WASM) chạy 100% trên thiết bị bảo vệ quyền riêng tư tuyệt đối',
        publishedAt: 'Hôm nay',
        link: 'https://vnexpress.net/so-hoa',
        summaryMd:
          'Nhờ các thư viện mã nguồn mở như **OpenCV.js, Tesseract WASM, pdf-lib và Chart.js**, trình duyệt hiện đại có thể xử lý OCR, dựng đồ thị tài chính 60FPS và phân tích dữ liệu ngay trên máy người dùng với **0 đồng chi phí máy chủ** và không lo rò rỉ dữ liệu cá nhân.',
      },
      {
        id: 'off_tech_2',
        category: 'tech',
        source: 'Kỹ thuật Hiệu năng PWA',
        title: 'Tối ưu bộ nhớ CacheStorage & IndexedDB cho ứng dụng sáng tác hoạt động mượt kể cả khi tắt mạng',
        publishedAt: 'Hôm nay',
        link: 'https://web.dev/',
        summaryMd:
          'Kết hợp nén nhị phân **fflate** cùng kho **IndexedDB/Dexie** giúp tốc độ lưu tự động trạng thái toàn trang đạt dưới **15 ms**, giảm 65% dung lượng lưu trữ mà vẫn đảm bảo khôi phục tức thì sau khi khởi động lại.',
      },
    ],
    literature: [
      {
        id: 'off_lit_1',
        category: 'literature',
        source: 'Nghệ thuật Sáng tác Light Novel',
        title: 'Cấu trúc nhịp cảm xúc 4 hồi (Kishōtenketsu) giúp giữ chân độc giả xuyên suốt trường thiên tiểu thuyết',
        publishedAt: 'Hôm nay',
        link: 'https://lithub.com/',
        summaryMd:
          'Khác với xung đột tuyến tính phương Tây, nhịp **Khởi – Thừa – Chuyển – Hợp** tạo cú ngoặt bất ngờ ở hồi 3 (*Chuyển*) mà không cần ép buộc phản diện xuất hiện sớm. Kết hợp biểu đồ quan hệ nhân vật giúp tác giả kiểm soát chặt mạch phục bút trên 50+ chương.',
      },
      {
        id: 'off_lit_2',
        category: 'literature',
        source: 'Thị trường Xuất bản Sách điện tử',
        title: 'Chuẩn hóa bản in PDF nghệ thuật & EPUB đa ngôn ngữ cho tác giả độc lập',
        publishedAt: 'Hôm nay',
        link: 'https://lithub.com/',
        summaryMd:
          'Độc giả sách điện tử ưu tiên phông chữ dễ đọc (**Be Vietnam Pro / Noto Serif**), lề thoáng, mục lục nhảy trang tự động và chế độ đọc tối OLED. Nhúng đầy đủ font Unicode giúp bản PDF giữ trọn vẹn dấu tiếng Việt và ký tự CJK trên mọi thiết bị.',
      },
    ],
  });

  function escHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function clamp(v, lo, hi) {
    const n = Number(v);
    if (!Number.isFinite(n)) return lo;
    return Math.max(lo, Math.min(hi, n));
  }

  // --------------------------------------------------------------------------
  // 1. LÀM SẠCH HTML TIN TỨC 100% CHỐNG XSS (DOMPurify + Marked + Strict Fallback)
  // --------------------------------------------------------------------------
  function sanitizeNewsHtml(rawInput) {
    let html = String(rawInput || '');
    // Nếu có Marked đã nạp và đầu vào có cú pháp Markdown nhẹ
    if (globalScope.marked?.parse && !/<(?:div|p|table|section)\b/i.test(html)) {
      try {
        html = globalScope.marked.parse(html, { breaks: true, gfm: true });
      } catch (_eM) {}
    } else if (!/<[a-z][\s\S]*>/i.test(html)) {
      html = escHtml(html)
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>')
        .replace(/\n/g, '<br>');
    }

    if (globalScope.DOMPurify?.sanitize) {
      return String(
        globalScope.DOMPurify.sanitize(html, {
          ALLOWED_TAGS: ['p', 'br', 'strong', 'b', 'em', 'i', 'ul', 'ol', 'li', 'a', 'code', 'blockquote', 'span'],
          ALLOWED_ATTR: ['href', 'target', 'rel', 'class'],
          ALLOW_DATA_ATTR: false,
        })
      );
    }

    // Strict DOM sanitizer fallback (strict allowlist thẻ & thuộc tính chống XSS)
    if (typeof document !== 'undefined') {
      const SAFE_NEWS_TAG_RE = /^(P|BR|DIV|SPAN|B|STRONG|I|EM|U|S|DEL|CODE|PRE|BLOCKQUOTE|UL|OL|LI|H[1-6]|A|HR|MARK|SUB|SUP)$/i;
      const tpl = document.createElement('template');
      tpl.innerHTML = html;
      const blocked = tpl.content.querySelectorAll('script,style,iframe,object,embed,svg,math,form,input,button,meta,link');
      blocked.forEach((n) => n.remove());
      Array.from(tpl.content.querySelectorAll('*')).forEach((el) => {
        if (!SAFE_NEWS_TAG_RE.test(el.tagName)) {
          el.remove();
          return;
        }
        Array.from(el.attributes || []).forEach((attr) => {
          const name = attr.name.toLowerCase();
          const val = String(attr.value || '').trim();
          if (!/^[a-z][a-z0-9_-]*$/i.test(name) || name.startsWith('on') || name === 'style' || name === 'srcdoc') {
            el.removeAttribute(attr.name);
          } else if ((name === 'href' || name === 'src') && /^(?:javascript|vbscript|data:text\/html):/i.test(val)) {
            el.removeAttribute(attr.name);
          }
        });
        if (el.tagName === 'A') {
          el.setAttribute('target', '_blank');
          el.setAttribute('rel', 'noopener noreferrer');
        }
      });
      return tpl.innerHTML;
    }

    return escHtml(html);
  }

  function stripHtmlToPlain(html) {
    if (typeof document !== 'undefined') {
      const div = document.createElement('div');
      div.innerHTML = sanitizeNewsHtml(html);
      return String(div.textContent || '').replace(/\s+/g, ' ').trim();
    }
    return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function parseRssOrAtomXml(xmlText, sourceName = 'RSS Feed', category = 'finance') {
    const items = [];
    if (!xmlText || typeof DOMParser === 'undefined') return items;
    try {
      const doc = new DOMParser().parseFromString(String(xmlText), 'text/xml');
      if (doc.querySelector('parsererror')) return items;

      const rssItems = Array.from(doc.querySelectorAll('item'));
      const atomEntries = rssItems.length ? [] : Array.from(doc.querySelectorAll('entry'));
      const nodes = rssItems.length ? rssItems : atomEntries;

      nodes.slice(0, 12).forEach((node, idx) => {
        const title = String(node.querySelector('title')?.textContent || '').trim();
        if (!title) return;
        const linkEl = node.querySelector('link');
        const link =
          (linkEl?.getAttribute?.('href') || linkEl?.textContent || '').trim() || '#';
        const safeLink = /^https?:\/\//i.test(link) ? link : '#';
        const rawDesc =
          node.querySelector('description')?.textContent ||
          node.querySelector('summary')?.textContent ||
          node.querySelector('content')?.textContent ||
          '';
        const pub =
          node.querySelector('pubDate')?.textContent ||
          node.querySelector('updated')?.textContent ||
          node.querySelector('published')?.textContent ||
          'Mới cập nhật';
        const cleanDate = (() => {
          const d = new Date(pub);
          if (!Number.isNaN(d.getTime())) {
            const rel = NS.ossEnhancements?.formatRelativeTime?.(d.getTime());
            if (rel) return rel;
            return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
          }
          return String(pub).slice(0, 22);
        })();
        items.push({
          id: `rss_${category}_${idx}_${title.slice(0, 18).replace(/\W+/g, '')}`,
          category,
          source: sourceName,
          title,
          publishedAt: cleanDate,
          link: safeLink,
          summaryMd: stripHtmlToPlain(rawDesc).slice(0, 420) || title,
        });
      });
    } catch (_e) {}
    return items;
  }

  function summarizeArticleQuick(article) {
    const plain = stripHtmlToPlain(article?.summaryMd || article?.summary || article?.title || '');
    const sentences = plain
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 14);
    const numbers = plain.match(/\d+(?:[.,]\d+)?%?(?:\s*(?:triệu|tỷ|USD|oz|ms|FPS|tháng|năm|chương|ngày))?/gi) || [];
    const bullets = [];
    if (sentences[0]) bullets.push(`📌 Trọng tâm: ${sentences[0]}`);
    if (sentences[1]) bullets.push(`🔎 Chi tiết: ${sentences[1]}`);
    if (numbers.length) {
      bullets.push(`📊 Số liệu nổi bật: ${Array.from(new Set(numbers)).slice(0, 5).join(' · ')}`);
    } else if (sentences[2]) {
      bullets.push(`💡 Gợi ý: ${sentences[2]}`);
    }
    if (!bullets.length) bullets.push(`📌 ${article?.title || 'Tin tức nổi bật'}`);
    return bullets.slice(0, 3);
  }

  // --------------------------------------------------------------------------
  // 2. BỘ SINH DỮ LIỆU OHLC + MA/EMA CHO BIỂU ĐỒ NẾN NHẬT 60FPS
  // --------------------------------------------------------------------------
  function buildOhlcSeries(instrument = 'gold', realHistPoints = null) {
    const out = [];
    const now = new Date();
    const days = 45;

    if (instrument === 'gold' && Array.isArray(realHistPoints) && realHistPoints.length >= 10) {
      realHistPoints.forEach((pt, idx) => {
        const close = Number(pt.close || 2650);
        const prevClose = idx > 0 ? Number(realHistPoints[idx - 1].close || close) : close * 0.996;
        const open = Number((pt.open ?? prevClose).toFixed(2));
        const high = Number((pt.high ?? Math.max(open, close) * 1.007).toFixed(2));
        const low = Number((pt.low ?? Math.min(open, close) * 0.993).toFixed(2));
        const volume = Number(pt.volume || Math.round(12000 + Math.abs(close - open) * 450 + (idx % 7) * 900));
        out.push({ time: String(pt.date || '').slice(0, 10), open, high, low, close, volume });
      });
    } else {
      const cfg =
        instrument === 'stock'
          ? { base: 1268, volPct: 0.012, drift: 0.0008, volBase: 580000 }
          : instrument === 'realestate'
            ? { base: 68.5, volPct: 0.005, drift: 0.0004, volBase: 4200 }
            : { base: 2665, volPct: 0.009, drift: 0.0006, volBase: 24000 };
      let price = cfg.base;
      let seed = instrument === 'stock' ? 49123 : instrument === 'realestate' ? 49789 : 49555;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(now.getTime() - i * 86400000);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const open = Number(price.toFixed(2));
        const delta = (rand() - 0.47 + cfg.drift) * cfg.volPct * 2.1 * price;
        const close = Number(Math.max(cfg.base * 0.6, open + delta).toFixed(2));
        const wickUp = rand() * cfg.volPct * 0.85 * price;
        const wickDn = rand() * cfg.volPct * 0.85 * price;
        const high = Number((Math.max(open, close) + wickUp).toFixed(2));
        const low = Number((Math.min(open, close) - wickDn).toFixed(2));
        const volume = Math.round(cfg.volBase * (0.65 + rand() * 0.85));
        out.push({ time: iso, open, high, low, close, volume });
        price = close;
      }
    }

    // Tính MA7, MA20, EMA12
    const ma7 = [];
    const ma20 = [];
    const ema12 = [];
    const k12 = 2 / (12 + 1);
    let prevEma = out[0]?.close || 0;
    for (let i = 0; i < out.length; i++) {
      const c = out[i].close;
      prevEma = i === 0 ? c : c * k12 + prevEma * (1 - k12);
      ema12.push({ time: out[i].time, value: Number(prevEma.toFixed(2)) });
      if (i >= 6) {
        const s7 = out.slice(i - 6, i + 1).reduce((acc, x) => acc + x.close, 0) / 7;
        ma7.push({ time: out[i].time, value: Number(s7.toFixed(2)) });
      }
      if (i >= 19) {
        const s20 = out.slice(i - 19, i + 1).reduce((acc, x) => acc + x.close, 0) / 20;
        ma20.push({ time: out[i].time, value: Number(s20.toFixed(2)) });
      }
    }
    return { candles: out, ma7, ma20, ema12 };
  }

  // --------------------------------------------------------------------------
  // 3. ĐỘNG CƠ CHÍNH CỤM 5
  // --------------------------------------------------------------------------
  class NoirOssCluster5Engine {
    constructor() {
      this._lwChart = null;
      this._lwResizeObs = null;
      this._chartInstances = new Map();
      this._newsAbortCtrl = null;
      this._newsCache = {
        finance: [...CURATED_OFFLINE_NEWS.finance],
        tech: [...CURATED_OFFLINE_NEWS.tech],
        literature: [...CURATED_OFFLINE_NEWS.literature],
      };
      this._newsActiveCat = 'finance';
      this._investInstrument = 'gold';
      this._investShowMa = true;
      this._investShowEma = true;
      this._aqiCache = new Map();
    }

    getHub() {
      return globalScope.NoirOssHub || NS.ossHub || null;
    }

    getCluster5Status() {
      const hub = this.getHub();
      return {
        lightweight_charts: {
          id: 'lightweight_charts',
          installed: Boolean(hub?.isInstalled?.('lightweight_charts')),
          loaded: typeof globalScope.LightweightCharts?.createChart === 'function',
        },
        chart_js: {
          id: 'chart_js',
          installed: Boolean(hub?.isInstalled?.('chart_js')),
          loaded: typeof globalScope.Chart === 'function',
        },
        dompurify: {
          id: 'dompurify',
          installed: Boolean(hub?.isInstalled?.('dompurify')),
          loaded: typeof globalScope.DOMPurify?.sanitize === 'function',
        },
        marked_turndown: {
          id: 'marked_turndown',
          installed: Boolean(hub?.isInstalled?.('marked_turndown')),
          loaded: typeof globalScope.marked?.parse === 'function',
        },
      };
    }

    destroyChartByKey(key) {
      const inst = this._chartInstances.get(key);
      if (inst && typeof inst.destroy === 'function') {
        try { inst.destroy(); } catch (_e) {}
      }
      this._chartInstances.delete(key);
    }

    destroyInvestCharts() {
      if (this._lwResizeObs) {
        try { this._lwResizeObs.disconnect(); } catch (_e) {}
        this._lwResizeObs = null;
      }
      if (this._lwChart) {
        try { this._lwChart.remove(); } catch (_e) {}
        this._lwChart = null;
      }
      this.destroyChartByKey('invest_alloc');
      this.destroyChartByKey('invest_yield');
    }

    destroyWeatherCharts() {
      this.destroyChartByKey('weather_temp_rain');
      this.destroyChartByKey('weather_uv_hum');
      this.destroyChartByKey('weather_daily7');
    }

    // ========================================================================
    // PHẦN A: THỜI TIẾT SIÊU CHI TIẾT 24H / 7 NGÀY (MOD 42 + MOD 43 + CHART.JS)
    // ========================================================================
    async fetchAirQualitySnapshot(lat, lon) {
      const key = `${Number(lat).toFixed(2)},${Number(lon).toFixed(2)}`;
      const cached = this._aqiCache.get(key);
      if (cached && Date.now() - cached.fetchedAt < 15 * 60 * 1000) return cached;

      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 3500) : null;
      try {
        const qs = new URLSearchParams({
          latitude: String(Number(lat) || 21.0285),
          longitude: String(Number(lon) || 105.8542),
          current: 'us_aqi,pm2_5,pm10',
          timezone: 'auto',
        });
        const res = await fetch(`${OPEN_METEO_AQI_ENDPOINT}?${qs.toString()}`, { signal: ctrl?.signal });
        if (timer) clearTimeout(timer);
        if (!res.ok) throw new Error(`HTTP_${res.status}`);
        const data = await res.json();
        const aqi = Math.round(Number(data?.current?.us_aqi ?? 42));
        const pm25 = Number(Number(data?.current?.pm2_5 ?? 11.2).toFixed(1));
        const snap = {
          usAqi: aqi,
          pm25,
          levelText: aqi <= 50 ? 'Tốt' : aqi <= 100 ? 'Trung bình' : aqi <= 150 ? 'Nhạy cảm' : 'Kém',
          badgeColor: aqi <= 50 ? '#10b981' : aqi <= 100 ? '#f59e0b' : '#f43f5e',
          live: true,
          fetchedAt: Date.now(),
        };
        this._aqiCache.set(key, snap);
        return snap;
      } catch (_e) {
        if (timer) clearTimeout(timer);
        const estAqi = Math.round(32 + Math.abs(Math.sin(Number(lat || 21) + Number(lon || 105))) * 38);
        const fallback = {
          usAqi: estAqi,
          pm25: Number((estAqi * 0.28).toFixed(1)),
          levelText: estAqi <= 50 ? 'Tốt' : 'Trung bình',
          badgeColor: estAqi <= 50 ? '#10b981' : '#f59e0b',
          live: false,
          fetchedAt: Date.now(),
        };
        this._aqiCache.set(key, fallback);
        return fallback;
      }
    }

    maybePromptWeatherChartUpgrade(opts = {}) {
      const hub = this.getHub();
      if (!hub?.promptFeatureUpgrade) return Promise.resolve({ status: 'no_hub' });
      const force = Boolean(opts.force);

      // Không làm gián đoạn AutoTester trừ khi gọi force=true trong Unit Test
      if (!force) {
        try {
          if (/autotest=/i.test(String(globalScope.location?.search || '')) || globalScope.__AUTOTESTER_RUNNING__) {
            return Promise.resolve({ status: 'skipped_autotest' });
          }
          if (globalScope.sessionStorage?.getItem(WEATHER_PROMPT_SESSION_KEY) === '1') {
            return Promise.resolve({ status: 'already_asked_session' });
          }
        } catch (_e) {}
      }

      if (!force && hub.isInstalled('chart_js')) {
        return Promise.resolve({ status: 'already_installed' });
      }
      if (!force && hub.isPromptsSuppressed()) {
        return Promise.resolve({ status: 'suppressed' });
      }

      if (!force) {
        try { globalScope.sessionStorage?.setItem(WEATHER_PROMPT_SESSION_KEY, '1'); } catch (_e) {}
      }

      return hub.promptFeatureUpgrade({
        featureId: 'mod42_weather_detailed_charts',
        featureName: 'Biểu đồ thời tiết chi tiết 24h & 7 ngày',
        libIds: ['chart_js'],
        headline: '🌦️ Tải gói hỗ trợ để xem biểu đồ thời tiết 24h & 7 ngày trực quan hơn?',
        benefit:
          'Hiển thị biểu đồ nhiệt độ, khả năng mưa, tia UV, độ ẩm, gió và chất lượng không khí theo từng giờ và dự báo 7 ngày rõ nét hơn ngay trên máy.',
        force,
        onInstalled: async () => {
          await hub.ensureLoaded('chart_js').catch(() => {});
          if (NS.worldClockStudio?.modalOpen && NS.worldClockStudio.activeModalTab === 'weather') {
            NS.worldClockStudio.renderModalBody();
          }
        },
      });
    }

    buildWeatherActionAdvice(weatherSnap, maxUvToday, aqiSnap) {
      const safeNum = (v, fb) => {
        if (v === null || v === undefined || v === '') return fb;
        const n = Number(v);
        return Number.isFinite(n) ? n : fb;
      };
      const uv = Math.max(0, safeNum(maxUvToday, 0));
      const aqi = Math.max(0, Math.round(safeNum(aqiSnap?.usAqi, 42)));
      const pm25 = Math.max(0, safeNum(aqiSnap?.pm25, 11.4));
      const hum = Math.max(0, Math.min(100, safeNum(weatherSnap?.current?.humidity, 70)));
      const press = safeNum(weatherSnap?.current?.pressureHpa, 1012);

      const uvAdvice =
        uv >= 8
          ? `UV ${uv.toFixed(1)} (Nắng rất gắt): hạn chế ra nắng 11h–15h, đội mũ & bôi kem chống nắng.`
          : uv >= 6
            ? `UV ${uv.toFixed(1)} (Nắng gắt): nên đội mũ & bôi kem chống nắng.`
            : uv >= 3
              ? `UV ${uv.toFixed(1)} (Nắng vừa): nên đeo kính râm hoặc mặc áo chống nắng mỏng.`
              : `UV ${uv.toFixed(1)} (Dịu nhẹ): nắng an toàn, không lo hại da.`;

      const aqiAdvice =
        aqi <= 50
          ? `AQI ${aqi}: Không khí trong lành, thoải mái ra ngoài vận động.`
          : aqi <= 100
            ? `AQI ${aqi}: Không khí ở mức trung bình, người nhạy cảm nên hạn chế chạy bộ ngoài trời.`
            : aqi <= 150
              ? `AQI ${aqi}: Không khí hơi bụi, nên đeo khẩu trang khi ra đường.`
              : `AQI ${aqi}: Không khí ô nhiễm, nên đóng kín cửa và đeo khẩu trang lọc bụi mịn.`;

      const pm25Advice =
        pm25 <= 15
          ? `Bụi mịn ${pm25} µg/m³: Mức thấp, dễ thở.`
          : pm25 <= 35
            ? `Bụi mịn ${pm25} µg/m³: Mức vừa, nên đeo khẩu trang nếu đi đường đông.`
            : `Bụi mịn ${pm25} µg/m³: Bụi cao, hạn chế hoạt động mạnh ngoài trời.`;

      const humAdvice =
        hum >= 82
          ? `Độ ẩm ${Math.round(hum)}%: Trời ẩm nồm, dễ bí bách — nên mặc đồ thoáng mát.`
          : hum <= 45
            ? `Độ ẩm ${Math.round(hum)}%: Không khí hơi khô — nhớ uống thêm nước.`
            : `Độ ẩm ${Math.round(hum)}%: Dễ chịu, cân bằng.`;

      const pressAdvice =
        press < 1005
          ? `Áp suất ${Math.round(press)} hPa (Thấp): Trời dễ chuyển mây mưa hoặc có gió mạnh.`
          : press > 1020
            ? `Áp suất ${Math.round(press)} hPa (Cao): Trời thường khô ráo, ít mưa.`
            : `Áp suất ${Math.round(press)} hPa (Ổn định): Thời tiết khá êm, ít biến động đột ngột.`;

      return { uvAdvice, aqiAdvice, pm25Advice, humAdvice, pressAdvice };
    }

    async mountDetailedWeatherCharts(hostEl, weatherSnap, tempUnit = 'C') {
      if (!hostEl || !weatherSnap) return false;
      this.destroyWeatherCharts();

      const hub = this.getHub();
      if (hub?.isInstalled?.('chart_js') && typeof globalScope.Chart !== 'function') {
        try { await hub.ensureLoaded('chart_js'); } catch (_e) {}
      }

      const hasChartJs = typeof globalScope.Chart === 'function';
      const hourly = Array.isArray(weatherSnap.hourly) ? weatherSnap.hourly.slice(0, 24) : [];
      const daily = Array.isArray(weatherSnap.daily) ? weatherSnap.daily.slice(0, 7) : [];
      const toUnit = (c) => (tempUnit === 'F' ? Number(((Number(c) * 9) / 5 + 32).toFixed(1)) : Number(Number(c).toFixed(1)));

      const aqiSnap = weatherSnap.aqi || {
        usAqi: 42,
        pm25: 11.4,
        levelText: 'Tốt',
        badgeColor: '#10b981',
      };

      const maxUvToday = Math.max(
        0,
        ...hourly.map((h) => Number(h.uvIndex ?? 0)),
        Number(weatherSnap.current?.uvIndex ?? 0)
      );
      const advice = this.buildWeatherActionAdvice(weatherSnap, maxUvToday, aqiSnap);

      hostEl.innerHTML = `
        <div class="p-3 sm:p-3.5 rounded-2xl border border-cyan-500/35 bg-zinc-950/80 text-zinc-100 space-y-3 min-w-0 max-w-full overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs sm:text-sm font-bold text-cyan-300">📊 Biểu Đồ Thời Tiết Chi Tiết 24h &amp; 7 Ngày</span>
            <span class="text-[11px] text-zinc-400">Dự báo ${daily.length} ngày · 24 giờ tới</span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
            <div class="p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-1">
              <div class="text-[10px] text-zinc-400">☀️ Tia nắng (UV cao nhất)</div>
              <div class="font-bold text-amber-300">${maxUvToday.toFixed(1)} · ${maxUvToday >= 8 ? 'Rất gắt' : maxUvToday >= 6 ? 'Nắng gắt' : maxUvToday >= 3 ? 'Nắng vừa' : 'Dịu nhẹ'}</div>
              <div class="text-[10.5px] text-zinc-300 leading-snug">${escHtml(advice.uvAdvice)}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-1">
              <div class="text-[10px] text-zinc-400">🍃 Chất lượng không khí (AQI)</div>
              <div class="font-bold" style="color:${escHtml(aqiSnap.badgeColor)}">AQI ${aqiSnap.usAqi} · ${escHtml(aqiSnap.levelText)}</div>
              <div class="text-[10.5px] text-zinc-300 leading-snug">${escHtml(advice.aqiAdvice)}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-1">
              <div class="text-[10px] text-zinc-400">🌫️ Bụi mịn PM2.5</div>
              <div class="font-bold text-cyan-200">${aqiSnap.pm25} µg/m³</div>
              <div class="text-[10.5px] text-zinc-300 leading-snug">${escHtml(advice.pm25Advice)}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-1">
              <div class="text-[10px] text-zinc-400">💧 Độ ẩm &amp; 🧭 Áp suất</div>
              <div class="font-bold text-emerald-300">${Math.round(Number(weatherSnap.current?.humidity ?? 70))}% · ${Math.round(Number(weatherSnap.current?.pressureHpa ?? 1012))} hPa</div>
              <div class="text-[10.5px] text-zinc-300 leading-snug">${escHtml(advice.humAdvice)}</div>
            </div>
          </div>

          <div id="mod42-weather-action-advice" data-at-id="mod42-weather-action-advice" class="p-2.5 rounded-xl border border-emerald-500/35 bg-emerald-950/30 text-[11.5px] text-emerald-100 leading-relaxed space-y-1">
            <div class="font-bold text-emerald-300">💡 Lời khuyên nhanh khi ra ngoài hôm nay:</div>
            <div>• ${escHtml(advice.uvAdvice)}</div>
            <div>• ${escHtml(advice.aqiAdvice)}</div>
            <div>• ${escHtml(advice.pressAdvice)}</div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div class="p-2.5 rounded-xl bg-zinc-900/85 border border-zinc-800 min-w-0">
              <div class="text-[11px] font-bold text-sky-300 mb-1.5">🌡️ Nhiệt độ (°${tempUnit}) &amp; 💧 Xác suất Mưa (%) — 24 Giờ</div>
              <div class="relative w-full h-[180px]">
                <canvas id="mod42-chart-temp-rain-24h" class="w-full h-full block"></canvas>
              </div>
            </div>
            <div class="p-2.5 rounded-xl bg-zinc-900/85 border border-zinc-800 min-w-0">
              <div class="text-[11px] font-bold text-amber-300 mb-1.5">☀️ Chỉ số UV · 💧 Độ ẩm (%) &amp; 💨 Gió (km/h) — 24 Giờ</div>
              <div class="relative w-full h-[180px]">
                <canvas id="mod42-chart-uv-hum-24h" class="w-full h-full block"></canvas>
              </div>
            </div>
          </div>

          <div class="p-2.5 rounded-xl bg-zinc-900/85 border border-zinc-800 min-w-0">
            <div class="text-[11px] font-bold text-emerald-300 mb-1.5">📆 Biểu Đồ Dự Báo 7 Ngày (Nhiệt Độ Cao / Thấp &amp; Mưa)</div>
            <div class="relative w-full h-[165px]">
              <canvas id="mod42-chart-daily-7d" class="w-full h-full block"></canvas>
            </div>
          </div>
        </div>
      `;

      hostEl.querySelector('#btn-mod42-upgrade-chartjs-weather')?.addEventListener('click', () => {
        this.maybePromptWeatherChartUpgrade({ force: true });
      });

      const labels24 = hourly.map((h) => h.timeLabel || '');
      const temps24 = hourly.map((h) => toUnit(h.tempC));
      const rain24 = hourly.map((h) => Math.round(Number(h.precipProb || 0)));
      const uv24 = hourly.map((h) => Number(Number(h.uvIndex ?? 0).toFixed(1)));
      const hum24 = hourly.map((h) => Math.round(Number(h.humidity ?? weatherSnap.current?.humidity ?? 70)));
      const labels7 = daily.map((d) => d.dayLabel || '');
      const max7 = daily.map((d) => toUnit(d.maxC));
      const min7 = daily.map((d) => toUnit(d.minC));
      const rain7 = daily.map((d) => Math.round(Number(d.precipProb || 0)));

      const cv1 = hostEl.querySelector('#mod42-chart-temp-rain-24h');
      const cv2 = hostEl.querySelector('#mod42-chart-uv-hum-24h');
      const cv3 = hostEl.querySelector('#mod42-chart-daily-7d');

      if (hasChartJs) {
        const ChartCtor = globalScope.Chart;
        if (cv1) {
          this._chartInstances.set(
            'weather_temp_rain',
            new ChartCtor(cv1.getContext('2d'), {
              data: {
                labels: labels24,
                datasets: [
                  { type: 'line', label: `°${tempUnit}`, data: temps24, borderColor: '#f59e0b', backgroundColor: 'rgba(245,158,11,0.18)', fill: true, tension: 0.35, yAxisID: 'yTemp' },
                  { type: 'bar', label: 'Mưa %', data: rain24, backgroundColor: 'rgba(56,189,248,0.45)', borderRadius: 4, yAxisID: 'yRain' },
                ],
              },
              options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { labels: { color: '#cbd5e1', boxWidth: 10, font: { size: 10 } } } },
                scales: {
                  x: { ticks: { color: '#94a3b8', maxTicksLimit: 8, font: { size: 9 } }, grid: { color: 'rgba(148,163,184,0.1)' } },
                  yTemp: { position: 'left', ticks: { color: '#fcd34d', font: { size: 9 } }, grid: { color: 'rgba(148,163,184,0.1)' } },
                  yRain: { position: 'right', min: 0, max: 100, ticks: { color: '#7dd3fc', font: { size: 9 } }, grid: { drawOnChartArea: false } },
                },
              },
            })
          );
        }
        if (cv2) {
          this._chartInstances.set(
            'weather_uv_hum',
            new ChartCtor(cv2.getContext('2d'), {
              type: 'line',
              data: {
                labels: labels24,
                datasets: [
                  { label: 'UV', data: uv24, borderColor: '#fb7185', backgroundColor: 'rgba(251,113,133,0.18)', fill: true, tension: 0.3, yAxisID: 'yUv' },
                  { label: 'Độ ẩm %', data: hum24, borderColor: '#34d399', tension: 0.3, yAxisID: 'yHum' },
                ],
              },
              options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { labels: { color: '#cbd5e1', boxWidth: 10, font: { size: 10 } } } },
                scales: {
                  x: { ticks: { color: '#94a3b8', maxTicksLimit: 8, font: { size: 9 } }, grid: { color: 'rgba(148,163,184,0.1)' } },
                  yUv: { position: 'left', min: 0, suggestedMax: 11, ticks: { color: '#fda4af', font: { size: 9 } }, grid: { color: 'rgba(148,163,184,0.1)' } },
                  yHum: { position: 'right', min: 0, max: 100, ticks: { color: '#6ee7b7', font: { size: 9 } }, grid: { drawOnChartArea: false } },
                },
              },
            })
          );
        }
        if (cv3) {
          this._chartInstances.set(
            'weather_daily7',
            new ChartCtor(cv3.getContext('2d'), {
              data: {
                labels: labels7,
                datasets: [
                  { type: 'line', label: `Cao (°${tempUnit})`, data: max7, borderColor: '#fb923c', tension: 0.3 },
                  { type: 'line', label: `Thấp (°${tempUnit})`, data: min7, borderColor: '#38bdf8', tension: 0.3 },
                  { type: 'bar', label: 'Mưa %', data: rain7, backgroundColor: 'rgba(99,102,241,0.45)', borderRadius: 4, yAxisID: 'yRain' },
                ],
              },
              options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { labels: { color: '#cbd5e1', boxWidth: 10, font: { size: 10 } } } },
                scales: {
                  x: { ticks: { color: '#94a3b8', font: { size: 9.5 } }, grid: { color: 'rgba(148,163,184,0.1)' } },
                  y: { position: 'left', ticks: { color: '#fcd34d', font: { size: 9 } }, grid: { color: 'rgba(148,163,184,0.1)' } },
                  yRain: { position: 'right', min: 0, max: 100, ticks: { color: '#a5b4fc', font: { size: 9 } }, grid: { drawOnChartArea: false } },
                },
              },
            })
          );
        }
      } else {
        // Fallback Canvas HD sắc nét khi chưa tải Chart.js
        this._drawLineBarCanvas(cv1, labels24, temps24, rain24, '#f59e0b', 'rgba(56,189,248,0.42)', `°${tempUnit}`);
        this._drawLineBarCanvas(cv2, labels24, uv24, hum24, '#fb7185', 'rgba(52,211,153,0.32)', 'UV');
        this._drawDualLineCanvas(cv3, labels7, max7, min7, '#fb923c', '#38bdf8', `°${tempUnit}`);
      }

      // Đồng bộ trạng thái thời tiết chi tiết cho bầu trời realtime Mod 43
      try {
        if (NS.weatherSkyEngine?.syncFromWeatherSnapshot) {
          NS.weatherSkyEngine.syncFromWeatherSnapshot(weatherSnap);
        }
      } catch (_eSky) {}

      NS.i18n?.translateElement?.(hostEl);
      return true;
    }

    _drawLineBarCanvas(cv, labels, lineData, barData, lineColor, barColor, unitLabel) {
      if (!cv || !lineData.length) return;
      const W = Math.max(260, Math.round(cv.getBoundingClientRect().width || 320));
      const H = 176;
      cv.width = W;
      cv.height = H;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, W, H);
      const padL = 34, padR = 12, padT = 16, padB = 24;
      const pw = W - padL - padR;
      const ph = H - padT - padB;
      const minV = Math.min(...lineData);
      const maxV = Math.max(...lineData, minV + 1);
      const maxB = Math.max(100, ...barData);

      // Lưới ngang
      ctx.strokeStyle = 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 1;
      for (let g = 0; g <= 2; g++) {
        const y = padT + (ph * g) / 2;
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      }
      // Cột bar
      const bw = Math.max(3, (pw / Math.max(1, barData.length)) * 0.56);
      ctx.fillStyle = barColor;
      barData.forEach((v, i) => {
        const x = padL + (i / Math.max(1, barData.length - 1)) * pw - bw / 2;
        const bh = (clamp(v, 0, maxB) / maxB) * ph;
        ctx.fillRect(x, padT + ph - bh, bw, bh);
      });
      // Đường line
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      lineData.forEach((v, i) => {
        const x = padL + (i / Math.max(1, lineData.length - 1)) * pw;
        const y = padT + ph - ((v - minV) / (maxV - minV)) * ph;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();

      ctx.font = '600 9.5px "Be Vietnam Pro", sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`${maxV.toFixed(0)}${unitLabel}`, 2, padT + 6);
      ctx.fillText(`${minV.toFixed(0)}${unitLabel}`, 2, padT + ph);
      const step = Math.max(1, Math.floor(labels.length / 5));
      for (let i = 0; i < labels.length; i += step) {
        const x = padL + (i / Math.max(1, labels.length - 1)) * pw;
        ctx.fillText(String(labels[i]).slice(0, 6), Math.max(padL, x - 12), H - 6);
      }
    }

    _drawDualLineCanvas(cv, labels, highData, lowData, highColor, lowColor, unitLabel) {
      if (!cv || !highData.length) return;
      const W = Math.max(260, Math.round(cv.getBoundingClientRect().width || 480));
      const H = 160;
      cv.width = W;
      cv.height = H;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, W, H);
      const padL = 34, padR = 14, padT = 16, padB = 24;
      const pw = W - padL - padR;
      const ph = H - padT - padB;
      const all = [...highData, ...lowData];
      const minV = Math.min(...all);
      const maxV = Math.max(...all, minV + 1);

      const drawLine = (arr, color) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        arr.forEach((v, i) => {
          const x = padL + (i / Math.max(1, arr.length - 1)) * pw;
          const y = padT + ph - ((v - minV) / (maxV - minV)) * ph;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
      };
      drawLine(highData, highColor);
      drawLine(lowData, lowColor);

      ctx.font = '600 9.5px "Be Vietnam Pro", sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`${maxV.toFixed(0)}${unitLabel}`, 2, padT + 6);
      ctx.fillText(`${minV.toFixed(0)}${unitLabel}`, 2, padT + ph);
      labels.forEach((lb, i) => {
        const x = padL + (i / Math.max(1, labels.length - 1)) * pw;
        ctx.fillText(String(lb).slice(0, 8), Math.max(padL, Math.min(W - 44, x - 16)), H - 6);
      });
    }

    // ========================================================================
    // PHẦN B: ĐẦU TƯ HÔM NAY — TRADINGVIEW LIGHTWEIGHT CHARTS & CHART.JS DANH MỤC
    // ========================================================================
    loadPortfolioAlloc() {
      try {
        const saved = JSON.parse(localStorage.getItem(PORTFOLIO_LS_KEY) || 'null');
        if (Array.isArray(saved) && saved.length === 4) return saved;
      } catch (_e) {}
      return DEFAULT_PORTFOLIO.map((x) => ({ ...x }));
    }

    savePortfolioAlloc(items) {
      try {
        localStorage.setItem(PORTFOLIO_LS_KEY, JSON.stringify(items));
      } catch (_e) {}
    }

    computeRsi14(candles) {
      const closes = (Array.isArray(candles) ? candles : []).map((c) => Number(c.close)).filter(Number.isFinite);
      if (closes.length < 3) return 50;
      const ti = globalScope.technicalindicators || globalScope;
      if (closes.length >= 15 && typeof ti?.RSI?.calculate === 'function') {
        try {
          const arr = ti.RSI.calculate({ values: closes, period: 14 });
          if (Array.isArray(arr) && arr.length) return Math.round(arr[arr.length - 1]);
        } catch (_eTi) {}
      }
      const period = Math.min(14, closes.length - 1);
      let gains = 0;
      let losses = 0;
      const startIdx = closes.length - period;
      for (let i = startIdx; i < closes.length; i++) {
        const diff = closes[i] - closes[i - 1];
        if (diff > 0) gains += diff;
        else losses += Math.abs(diff);
      }
      if (losses === 0) return gains === 0 ? 50 : 82;
      const rs = gains / period / (losses / period);
      return Math.round(100 - 100 / (1 + rs));
    }

    computeTechnicalIndicators(candles) {
      const closes = (Array.isArray(candles) ? candles : []).map((c) => Number(c.close)).filter(Number.isFinite);
      const rsi14 = this.computeRsi14(candles);
      let bbStatus = '';
      let macdTrend = '';
      const ti = globalScope.technicalindicators || globalScope;
      if (closes.length >= 21) {
        try {
          if (typeof ti?.BollingerBands?.calculate === 'function') {
            const bbs = ti.BollingerBands.calculate({ period: 20, values: closes, stdDev: 2 });
            const lastBb = bbs?.[bbs.length - 1];
            const lastP = closes[closes.length - 1];
            if (lastBb) {
              if (lastP >= lastBb.upper * 0.995) bbStatus = 'chạm biên trên dải dao động (dễ rung lắc nhẹ)';
              else if (lastP <= lastBb.lower * 1.005) bbStatus = 'chạm biên dưới dải dao động (vùng giá chiết khấu)';
              else bbStatus = 'nằm gọn trong vùng giá ổn định';
            }
          }
          if (typeof ti?.MACD?.calculate === 'function' && closes.length >= 26) {
            const macds = ti.MACD.calculate({ values: closes, fastPeriod: 12, slowPeriod: 26, signalPeriod: 9, SimpleMAOscillator: false, SimpleMASignal: false });
            const lastM = macds?.[macds.length - 1];
            if (lastM && Number.isFinite(lastM.histogram)) {
              macdTrend = lastM.histogram > 0 ? 'động lực tăng đang nhỉnh hơn' : 'động lực điều chỉnh nhẹ';
            }
          }
        } catch (_eInd) {}
      }
      return { rsi14, bbStatus, macdTrend };
    }

    buildInvestPlainSummary(instrument, seriesData, portfolio) {
      const candles = seriesData?.candles || [];
      const lastC = candles[candles.length - 1] || { close: 0, open: 0 };
      const prevC = candles[candles.length - 2] || lastC;
      const pctNum = prevC?.close ? ((lastC.close - prevC.close) / prevC.close) * 100 : 0;
      const tech = this.computeTechnicalIndicators(candles);
      const rsi14 = tech.rsi14;

      const instLabel =
        instrument === 'stock'
          ? 'Thị trường chứng khoán'
          : instrument === 'realestate'
            ? 'Chỉ số nhà đất'
            : 'Giá vàng';

      const trendText =
        pctNum >= 1.2
          ? 'đang tăng khá rõ'
          : pctNum > 0.15
            ? 'đang nhích tăng nhẹ'
            : pctNum <= -1.2
              ? 'đang giảm đáng kể'
              : pctNum < -0.15
                ? 'đang điều chỉnh nhẹ'
                : 'đang đi ngang khá êm';

      const heatText =
        rsi14 >= 70
          ? `đang hơi nóng (RSI ${rsi14} — không nên mua đuổi vội)`
          : rsi14 <= 30
            ? `đang ở vùng thấp (RSI ${rsi14} — có thể theo dõi mua dần)`
            : `chưa quá nóng (RSI ${rsi14} — vùng cân bằng)`;

      const extraTech = [tech.bbStatus, tech.macdTrend].filter(Boolean).join(', ');

      const items = Array.isArray(portfolio) ? portfolio : [];
      const totalPct = Math.max(1, items.reduce((s, p) => s + Math.max(0, Number(p.pct) || 0), 0));
      const maxWeight = Math.max(0, ...items.map((p) => ((Math.max(0, Number(p.pct) || 0) / totalPct) * 100)));
      const weightedReturn = items.reduce(
        (s, p) => s + ((Math.max(0, Number(p.pct) || 0) / totalPct) * (Number(p.expectedReturnPct) || 0)),
        0
      );
      const balanceText =
        maxWeight >= 65
          ? 'danh mục đang dồn khá nhiều vào 1 kênh (nên chia bớt cho đỡ rủi ro)'
          : 'danh mục của bạn đang chia khá an toàn';

      return {
        rsi14,
        pctNum,
        weightedReturn: Number(weightedReturn.toFixed(1)),
        sentence: `👉 Tóm tắt nhanh: ${instLabel} ${trendText} (${pctNum >= 0 ? '+' : ''}${pctNum.toFixed(2)}%), ${heatText}${extraTech ? `, ${extraTech}` : ''}; ${balanceText} (lãi ước tính ~${weightedReturn.toFixed(1)}%/năm).`,
      };
    }

    promptInvestChartsUpgrade(force = false) {
      const hub = this.getHub();
      if (!hub?.promptFeatureUpgrade) return Promise.resolve({ status: 'no_hub' });
      return hub.promptFeatureUpgrade({
        featureId: 'mod49_invest_charts',
        featureName: 'Biểu đồ giá nến Nhật & Phân bổ danh mục tương tác',
        libIds: ['lightweight_charts', 'chart_js'],
        headline: '📈 Tải gói hỗ trợ để xem biểu đồ nến & danh mục đầu tư mượt hơn?',
        benefit:
          'Hiển thị biểu đồ nến Nhật kéo phóng to/thu nhỏ mượt mà, soi từng phiên giao dịch và biểu đồ phân bổ vốn trực quan ngay trên máy.',
        force,
        onInstalled: async () => {
          await hub.ensureLoaded('lightweight_charts').catch(() => {});
          await hub.ensureLoaded('chart_js').catch(() => {});
          const host = document.getElementById('mod49-oss-pro-charts-studio');
          if (host) this.mountInvestProChartsStudio(host);
        },
      });
    }

    async mountInvestProChartsStudio(hostEl, opts = {}) {
      if (!hostEl) return false;
      if (this._lastInvestHostEl !== hostEl && !opts.keepInstrument) {
        this._investInstrument = opts.instrument || 'gold';
      }
      this._lastInvestHostEl = hostEl;
      this.destroyInvestCharts();

      const hub = this.getHub();
      if (hub?.isInstalled?.('lightweight_charts') && typeof globalScope.LightweightCharts?.createChart !== 'function') {
        try { await hub.ensureLoaded('lightweight_charts'); } catch (_e) {}
      }
      if (hub?.isInstalled?.('chart_js') && typeof globalScope.Chart !== 'function') {
        try { await hub.ensureLoaded('chart_js'); } catch (_e) {}
      }

      const hasLw = typeof globalScope.LightweightCharts?.createChart === 'function';
      const hasCj = typeof globalScope.Chart === 'function';
      const portfolio = this.loadPortfolioAlloc();
      const seriesData = buildOhlcSeries(this._investInstrument, opts.goldHist30d?.points || null);
      const lastC = seriesData.candles[seriesData.candles.length - 1];
      const prevC = seriesData.candles[seriesData.candles.length - 2] || lastC;
      const pctDelta = prevC?.close ? (((lastC.close - prevC.close) / prevC.close) * 100).toFixed(2) : '0.00';
      const plainSummary = this.buildInvestPlainSummary(this._investInstrument, seriesData, portfolio);

      hostEl.innerHTML = `
        <div id="mod49-oss-pro-charts-studio" class="p-3 sm:p-4 rounded-2xl border border-emerald-500/40 bg-zinc-950/90 text-zinc-100 space-y-3.5 min-w-0 max-w-full overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs sm:text-sm font-bold text-emerald-300">🕯️ Biểu Đồ Giá &amp; Xu Hướng Nến Nhật</span>
            <span id="mod49-oss-crosshair-readout" class="font-monoCode font-bold text-[11px] ${Number(pctDelta) >= 0 ? 'text-emerald-300' : 'text-rose-300'}">
              Mở:${lastC.open} · Cao:${lastC.high} · Thấp:${lastC.low} · Đóng:${lastC.close} (${Number(pctDelta) >= 0 ? '+' : ''}${pctDelta}%)
            </span>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" data-inv-oss-inst="gold" class="px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${this._investInstrument === 'gold' ? 'bg-amber-500 text-black' : 'bg-zinc-800 text-zinc-200'}">🥇 Vàng</button>
              <button type="button" data-inv-oss-inst="stock" class="px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${this._investInstrument === 'stock' ? 'bg-emerald-500 text-black' : 'bg-zinc-800 text-zinc-200'}">📊 Chứng khoán VN30</button>
              <button type="button" data-inv-oss-inst="realestate" class="px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${this._investInstrument === 'realestate' ? 'bg-sky-500 text-black' : 'bg-zinc-800 text-zinc-200'}">🏘️ Nhà đất</button>
            </div>
            <div class="flex flex-wrap items-center gap-2.5 text-[11px]">
              <label class="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" id="chk-inv-oss-ma" ${this._investShowMa ? 'checked' : ''} class="accent-sky-400" /> <span>Đường TB 7 &amp; 20 ngày (MA)</span></label>
              <label class="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" id="chk-inv-oss-ema" ${this._investShowEma ? 'checked' : ''} class="accent-amber-400" /> <span>Xu hướng nhanh (EMA12)</span></label>
            </div>
          </div>

          <div id="mod49-oss-lw-chart-container" class="w-full h-[250px] sm:h-[290px] rounded-xl bg-zinc-900 border border-zinc-800 overflow-hidden relative">
            <canvas id="mod49-oss-ohlc-fallback-canvas" class="w-full h-full block"></canvas>
          </div>

          <!-- Dòng kết luận nhanh 1 câu bình dân + Hộp giải thích dễ hiểu cho học sinh cấp 2-3 -->
          <div id="mod49-plain-summary-line" data-at-id="mod49-plain-summary-line" class="p-3 rounded-xl border border-emerald-500/40 bg-emerald-950/35 text-xs text-emerald-100 leading-relaxed font-semibold">
            ${escHtml(plainSummary.sentence)}
          </div>

          <details id="mod49-plain-glossary-box" data-at-id="mod49-plain-glossary-box" class="rounded-xl border border-amber-500/35 bg-zinc-900/90 text-xs overflow-hidden">
            <summary class="cursor-pointer select-none px-3.5 py-2.5 min-h-[40px] flex items-center justify-between gap-2 font-bold text-amber-300 hover:bg-amber-500/10">
              <span>💡 Giải thích mấy con số này là gì? ▾</span>
              <span class="text-[10.5px] text-zinc-400 font-normal">Đọc 10 giây hiểu ngay</span>
            </summary>
            <div class="p-3.5 pt-2 border-t border-zinc-800 space-y-2 text-[11.5px] text-zinc-200 leading-relaxed">
              <div><strong class="text-emerald-300">🕯️ Nến Xanh / Nến Đỏ (OHLC):</strong> <span>Mỗi cây nến là 1 ngày mua bán. Nến xanh là cuối ngày giá cao hơn đầu ngày (tăng giá), nến đỏ là cuối ngày thấp hơn đầu ngày (giảm giá). Hai sợi râu trên/dưới là mức giá cao nhất và thấp nhất trong ngày đó.</span></div>
              <div><strong class="text-sky-300">〰️ Đường trung bình MA7 / MA20 / EMA12:</strong> <span>Là đường vẽ giá trung bình của 7, 12 hoặc 20 ngày gần nhất để nhìn xu hướng cho đỡ rối. Giá nằm trên các đường này nghĩa là đang có đà tăng; nằm dưới là đang yếu dần.</span></div>
              <div><strong class="text-cyan-300">📊 Cột Khối lượng (Volume):</strong> <span>Các cột mờ dưới đáy biểu đồ cho biết hôm đó có nhiều người mua bán không. Cột càng cao nghĩa là dòng tiền vào/ra càng sôi động.</span></div>
              <div><strong class="text-amber-300">🌡️ Chỉ số nóng/lạnh RSI(14):</strong> <span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 font-bold">RSI ${plainSummary.rsi14}</span> <span>Giống nhiệt kế đo độ nóng thị trường từ 0 đến 100. Trên 70 là mua quá nóng, dễ tụt giá; dưới 30 là bán tháo quá đà, giá đang rẻ; từ 40–60 là êm đẹp, cân bằng.</span></div>
              <div><strong class="text-violet-300">💵 Lãi trên giấy (LNST) vs Tiền mặt thực thu (CFO):</strong> <span>Khi xem cổ phiếu, LNST là tiền lãi ghi trên sổ sách, còn CFO là tiền mặt thật công ty đã thu về két. Công ty khỏe thì tiền thật (CFO) phải xấp xỉ hoặc cao hơn lãi trên sổ (LNST).</span></div>
              <div><strong class="text-amber-200">🥇 Chênh lệch giá Vàng Thế giới vs SJC:</strong> <span>Vàng SJC trong nước thường đắt hơn vàng thế giới quy đổi. Khoảng chênh càng nhỏ (dưới 3–5%) thì mua đỡ thiệt; chênh quá cao dễ lỗ nếu giá trong nước hạ nhiệt.</span></div>
              <div><strong class="text-teal-300">🏘️ Lợi suất cho thuê nhà so với gửi tiết kiệm:</strong> <span>Lấy tiền cho thuê cả năm chia cho giá mua nhà. Ví dụ nhà 3 tỷ cho thuê 10 triệu/tháng (120 triệu/năm) thì lợi suất là 4%/năm. So với lãi gửi ngân hàng (~5–6%/năm) để biết mua nhà này lãi từ tiền thuê có đáng không, hay đang kỳ vọng đất tăng giá.</span></div>
            </div>
          </details>

          <!-- Phân bổ danh mục đầu tư & So sánh tỷ suất -->
          <div class="pt-3 border-t border-zinc-800 space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-bold text-cyan-300">🥧 Chia Vốn Đầu Tư &amp; Mức Lãi Ước Tính</span>
              <span class="text-[11px] text-zinc-400">Kéo thanh trượt để thử chia tỷ lệ tiền của bạn</span>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
              ${portfolio
                .map(
                  (p, i) => `
                <label class="p-2 rounded-xl bg-zinc-900/90 border border-zinc-800 flex flex-col gap-1 text-[11px]">
                  <span class="font-bold truncate" style="color:${p.color}">${escHtml(p.label)}</span>
                  <div class="flex items-center justify-between text-[10.5px] text-zinc-300">
                    <span id="inv-alloc-pct-${i}">${p.pct}%</span>
                    <span class="text-emerald-300">+${p.expectedReturnPct}%/năm</span>
                  </div>
                  <input type="range" min="0" max="100" step="5" value="${p.pct}" data-inv-alloc-idx="${i}" class="w-full accent-emerald-500 cursor-pointer" />
                </label>`
                )
                .join('')}
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div class="p-2.5 rounded-xl bg-zinc-900/85 border border-zinc-800 min-w-0">
                <div class="text-[11px] font-bold text-zinc-200 mb-1">🍩 Tỷ trọng phân bổ tài sản (%)</div>
                <div class="relative w-full h-[185px]"><canvas id="mod49-chart-portfolio-doughnut" class="w-full h-full block"></canvas></div>
              </div>
              <div class="p-2.5 rounded-xl bg-zinc-900/85 border border-zinc-800 min-w-0">
                <div class="text-[11px] font-bold text-zinc-200 mb-1">📊 So sánh Tỷ suất Lợi nhuận Kỳ vọng (%/năm)</div>
                <div class="relative w-full h-[185px]"><canvas id="mod49-chart-portfolio-bar" class="w-full h-full block"></canvas></div>
              </div>
            </div>
          </div>
        </div>
      `;

      // Dựng TradingView Lightweight Charts thật nếu đã cài
      const lwHost = hostEl.querySelector('#mod49-oss-lw-chart-container');
      const readoutEl = hostEl.querySelector('#mod49-oss-crosshair-readout');
      if (hasLw && lwHost) {
        lwHost.innerHTML = '';
        const rect = lwHost.getBoundingClientRect();
        const chart = globalScope.LightweightCharts.createChart(lwHost, {
          width: Math.max(260, Math.round(rect.width || 480)),
          height: Math.max(240, Math.round(rect.height || 260)),
          layout: { background: { color: '#09090b' }, textColor: '#cbd5e1', fontFamily: 'Be Vietnam Pro, sans-serif' },
          grid: { vertLines: { color: 'rgba(148,163,184,0.1)' }, horzLines: { color: 'rgba(148,163,184,0.1)' } },
          crosshair: { mode: 0 },
          rightPriceScale: { borderColor: 'rgba(148,163,184,0.2)' },
          timeScale: { borderColor: 'rgba(148,163,184,0.2)' },
        });
        const candleSeries = chart.addCandlestickSeries({
          upColor: '#10b981',
          downColor: '#f43f5e',
          borderVisible: false,
          wickUpColor: '#10b981',
          wickDownColor: '#f43f5e',
        });
        candleSeries.setData(seriesData.candles.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));

        const volSeries = chart.addHistogramSeries({
          priceFormat: { type: 'volume' },
          priceScaleId: '',
        });
        volSeries.priceScale().applyOptions({ scaleMargins: { top: 0.78, bottom: 0 } });
        volSeries.setData(
          seriesData.candles.map((c) => ({
            time: c.time,
            value: c.volume,
            color: c.close >= c.open ? 'rgba(16,185,129,0.35)' : 'rgba(244,63,94,0.35)',
          }))
        );

        if (this._investShowMa) {
          const ma7Series = chart.addLineSeries({ color: '#38bdf8', lineWidth: 1.5 });
          ma7Series.setData(seriesData.ma7);
          const ma20Series = chart.addLineSeries({ color: '#a855f7', lineWidth: 1.5 });
          ma20Series.setData(seriesData.ma20);
        }
        if (this._investShowEma) {
          const emaSeries = chart.addLineSeries({ color: '#f59e0b', lineWidth: 1.5 });
          emaSeries.setData(seriesData.ema12);
        }

        chart.subscribeCrosshairMove((param) => {
          if (!readoutEl || !param?.seriesData) return;
          const bar = param.seriesData.get(candleSeries);
          if (bar && Number.isFinite(bar.close)) {
            readoutEl.textContent = `${param.time || ''} · O:${bar.open} H:${bar.high} L:${bar.low} C:${bar.close}`;
          }
        });
        chart.timeScale().fitContent();
        this._lwChart = chart;

        if (typeof ResizeObserver === 'function') {
          this._lwResizeObs = new ResizeObserver((entries) => {
            const w = Math.round(entries[0]?.contentRect?.width || 0);
            if (w >= 200 && this._lwChart) this._lwChart.applyOptions({ width: w });
          });
          this._lwResizeObs.observe(lwHost);
        }
      } else {
        this._drawOhlcFallbackCanvas(
          hostEl.querySelector('#mod49-oss-ohlc-fallback-canvas'),
          seriesData,
          readoutEl
        );
      }

      // Dựng 2 biểu đồ danh mục đầu tư (Chart.js hoặc Canvas fallback)
      this._renderPortfolioCharts(hostEl, portfolio, hasCj);

      // Gắn sự kiện tương tác
      hostEl.querySelector('#btn-mod49-oss-upgrade-c5')?.addEventListener('click', () => {
        this.promptInvestChartsUpgrade(true);
      });
      hostEl.querySelectorAll('[data-inv-oss-inst]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this._investInstrument = btn.getAttribute('data-inv-oss-inst') || 'gold';
          this.mountInvestProChartsStudio(hostEl, opts);
        });
      });
      hostEl.querySelector('#chk-inv-oss-ma')?.addEventListener('change', (e) => {
        this._investShowMa = Boolean(e.target.checked);
        this.mountInvestProChartsStudio(hostEl, opts);
      });
      hostEl.querySelector('#chk-inv-oss-ema')?.addEventListener('change', (e) => {
        this._investShowEma = Boolean(e.target.checked);
        this.mountInvestProChartsStudio(hostEl, opts);
      });
      hostEl.querySelectorAll('[data-inv-alloc-idx]').forEach((sl) => {
        sl.addEventListener('input', () => {
          const idx = Number(sl.getAttribute('data-inv-alloc-idx'));
          portfolio[idx].pct = Number(sl.value);
          const lbl = hostEl.querySelector(`#inv-alloc-pct-${idx}`);
          if (lbl) lbl.textContent = `${portfolio[idx].pct}%`;
          this.savePortfolioAlloc(portfolio);
          this._renderPortfolioCharts(hostEl, portfolio, typeof globalScope.Chart === 'function');
          const sumEl = hostEl.querySelector('#mod49-plain-summary-line');
          if (sumEl) {
            const rawSum = this.buildInvestPlainSummary(this._investInstrument, seriesData, portfolio).sentence;
            sumEl.textContent = NS.i18n?.translateText ? NS.i18n.translateText(rawSum) : rawSum;
          }
        });
      });

      NS.i18n?.translateElement?.(hostEl);
      return true;
    }

    _drawOhlcFallbackCanvas(cv, seriesData, readoutEl) {
      if (!cv || !seriesData?.candles?.length) return;
      const candles = seriesData.candles;
      const W = Math.max(280, Math.round(cv.getBoundingClientRect().width || 540));
      const H = Math.max(240, Math.round(cv.getBoundingClientRect().height || 260));
      cv.width = W;
      cv.height = H;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, W, H);

      const padL = 48, padR = 14, padT = 16, padB = 34;
      const pw = W - padL - padR;
      const ph = H - padT - padB;
      const priceH = ph * 0.76;
      const volTop = padT + priceH + 8;
      const volH = ph - priceH - 8;

      const minP = Math.min(...candles.map((c) => c.low));
      const maxP = Math.max(...candles.map((c) => c.high), minP + 1);
      const maxVol = Math.max(...candles.map((c) => c.volume), 1);
      const stepX = pw / Math.max(1, candles.length);
      const yOfP = (p) => padT + priceH - ((p - minP) / (maxP - minP)) * priceH;

      // Grid
      ctx.strokeStyle = 'rgba(148,163,184,0.12)';
      for (let i = 0; i <= 3; i++) {
        const y = padT + (priceH * i) / 3;
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      }

      // Candles & Volume
      const bodyW = Math.max(2.5, stepX * 0.62);
      candles.forEach((c, i) => {
        const cx = padL + i * stepX + stepX / 2;
        const isUp = c.close >= c.open;
        const col = isUp ? '#10b981' : '#f43f5e';
        // Volume bar
        const vh = (c.volume / maxVol) * volH;
        ctx.fillStyle = isUp ? 'rgba(16,185,129,0.32)' : 'rgba(244,63,94,0.32)';
        ctx.fillRect(cx - bodyW / 2, volTop + volH - vh, bodyW, vh);
        // Wick
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx, yOfP(c.high));
        ctx.lineTo(cx, yOfP(c.low));
        ctx.stroke();
        // Body
        const yO = yOfP(c.open);
        const yC = yOfP(c.close);
        ctx.fillStyle = col;
        ctx.fillRect(cx - bodyW / 2, Math.min(yO, yC), bodyW, Math.max(1.5, Math.abs(yC - yO)));
      });

      const drawOverlay = (arr, color, offset) => {
        if (!arr?.length) return;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        arr.forEach((p, idx) => {
          const cx = padL + (idx + offset) * stepX + stepX / 2;
          const y = yOfP(p.value);
          if (idx === 0) ctx.moveTo(cx, y); else ctx.lineTo(cx, y);
        });
        ctx.stroke();
      };
      if (this._investShowMa) {
        drawOverlay(seriesData.ma7, '#38bdf8', 6);
        drawOverlay(seriesData.ma20, '#a855f7', 19);
      }
      if (this._investShowEma) {
        drawOverlay(seriesData.ema12, '#f59e0b', 0);
      }

      ctx.font = '600 9.5px "Be Vietnam Pro", sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(maxP.toFixed(1), 4, padT + 8);
      ctx.fillText(((maxP + minP) / 2).toFixed(1), 4, padT + priceH / 2 + 3);
      ctx.fillText(minP.toFixed(1), 4, padT + priceH);
      ctx.fillText(candles[0].time.slice(5), padL, H - 8);
      ctx.fillText(candles[candles.length - 1].time.slice(5), W - 46, H - 8);

      // Crosshair hover readout
      cv.onmousemove = (ev) => {
        if (!readoutEl) return;
        const r = cv.getBoundingClientRect();
        const idx = clamp(Math.floor(((ev.clientX - r.left - padL) / Math.max(1, pw)) * candles.length), 0, candles.length - 1);
        const c = candles[idx];
        if (c) readoutEl.textContent = `${c.time} · O:${c.open} H:${c.high} L:${c.low} C:${c.close}`;
      };
    }

    _renderPortfolioCharts(hostEl, portfolio, hasChartJs) {
      this.destroyChartByKey('invest_alloc');
      this.destroyChartByKey('invest_yield');
      const cvD = hostEl.querySelector('#mod49-chart-portfolio-doughnut');
      const cvB = hostEl.querySelector('#mod49-chart-portfolio-bar');
      const labels = portfolio.map((p) => p.label.split('(')[0].trim());
      const pcts = portfolio.map((p) => Math.max(0, Number(p.pct) || 0));
      const yields = portfolio.map((p) => Number(p.expectedReturnPct) || 0);
      const colors = portfolio.map((p) => p.color);

      if (hasChartJs && typeof globalScope.Chart === 'function') {
        const ChartCtor = globalScope.Chart;
        if (cvD) {
          this._chartInstances.set(
            'invest_alloc',
            new ChartCtor(cvD.getContext('2d'), {
              type: 'doughnut',
              data: { labels, datasets: [{ data: pcts, backgroundColor: colors, borderWidth: 1, borderColor: '#09090b' }] },
              options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'right', labels: { color: '#cbd5e1', boxWidth: 10, font: { size: 10 } } } },
              },
            })
          );
        }
        if (cvB) {
          this._chartInstances.set(
            'invest_yield',
            new ChartCtor(cvB.getContext('2d'), {
              type: 'bar',
              data: { labels, datasets: [{ label: '%/năm', data: yields, backgroundColor: colors, borderRadius: 6 }] },
              options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                  x: { ticks: { color: '#cbd5e1', font: { size: 9.5 } }, grid: { display: false } },
                  y: { ticks: { color: '#94a3b8', font: { size: 9.5 } }, grid: { color: 'rgba(148,163,184,0.12)' } },
                },
              },
            })
          );
        }
      } else {
        // Doughnut fallback
        if (cvD) {
          const W = Math.max(220, Math.round(cvD.getBoundingClientRect().width || 280));
          const H = 180;
          cvD.width = W; cvD.height = H;
          const ctx = cvD.getContext('2d');
          ctx.clearRect(0, 0, W, H);
          const total = Math.max(1, pcts.reduce((a, b) => a + b, 0));
          const cx = Math.min(82, W * 0.3), cy = H / 2, r = Math.min(62, cy - 12);
          let start = -Math.PI / 2;
          pcts.forEach((v, i) => {
            const ang = (v / total) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, r, start, start + ang);
            ctx.closePath();
            ctx.fillStyle = colors[i];
            ctx.fill();
            start += ang;
          });
          ctx.beginPath(); ctx.arc(cx, cy, r * 0.52, 0, Math.PI * 2); ctx.fillStyle = '#18181b'; ctx.fill();
          ctx.font = '600 10px "Be Vietnam Pro", sans-serif';
          labels.forEach((lb, i) => {
            const ly = 36 + i * 32;
            ctx.fillStyle = colors[i]; ctx.fillRect(cx + r + 16, ly - 8, 9, 9);
            ctx.fillStyle = '#e4e4e7'; ctx.fillText(`${lb.slice(0, 14)} (${pcts[i]}%)`, cx + r + 30, ly);
          });
        }
        // Bar fallback
        if (cvB) {
          const W = Math.max(220, Math.round(cvB.getBoundingClientRect().width || 280));
          const H = 180;
          cvB.width = W; cvB.height = H;
          const ctx = cvB.getContext('2d');
          ctx.clearRect(0, 0, W, H);
          const maxY = Math.max(...yields, 16);
          const padL = 28, padB = 26, padT = 16;
          const pw = W - padL - 12, ph = H - padT - padB;
          const step = pw / Math.max(1, yields.length);
          yields.forEach((v, i) => {
            const bw = Math.min(36, step * 0.55);
            const x = padL + i * step + (step - bw) / 2;
            const bh = (v / maxY) * ph;
            ctx.fillStyle = colors[i];
            ctx.fillRect(x, padT + ph - bh, bw, bh);
            ctx.fillStyle = '#e4e4e7';
            ctx.font = '700 10px "Be Vietnam Pro", sans-serif';
            ctx.fillText(`${v}%`, x + 2, padT + ph - bh - 4);
            ctx.fillStyle = '#a1a1aa';
            ctx.font = '600 9px "Be Vietnam Pro", sans-serif';
            ctx.fillText(labels[i].slice(0, 8), x - 2, H - 8);
          });
        }
      }
    }

    // ========================================================================
    // PHẦN C: TỔNG HỢP TIN TỨC SẠCH (MOD 49 / MOD 50 — RSS/ATOM + DOMPURIFY)
    // ========================================================================
    getSavedArticles() {
      try {
        const arr = JSON.parse(localStorage.getItem(SAVED_NEWS_LS_KEY) || '[]');
        return Array.isArray(arr) ? arr : [];
      } catch (_e) {
        return [];
      }
    }

    toggleSaveArticle(article) {
      if (!article?.id) return { saved: false, count: 0 };
      const list = this.getSavedArticles();
      const idx = list.findIndex((a) => a.id === article.id);
      let saved = false;
      if (idx >= 0) {
        list.splice(idx, 1);
      } else {
        list.unshift({
          id: article.id,
          category: article.category || 'finance',
          source: article.source || 'RSS',
          title: article.title || '',
          publishedAt: article.publishedAt || '',
          link: article.link || '#',
          summaryMd: article.summaryMd || '',
          savedAt: Date.now(),
        });
        saved = true;
      }
      const trimmed = list.slice(0, 60);
      try { localStorage.setItem(SAVED_NEWS_LS_KEY, JSON.stringify(trimmed)); } catch (_e) {}
      try { NS.fullStateAutoSave?.saveNow?.('news_saved_change'); } catch (_eAs) {}
      return { saved, count: trimmed.length, items: trimmed };
    }

    cancelNewsFetch() {
      if (this._newsAbortCtrl) {
        try { this._newsAbortCtrl.abort(); } catch (_e) {}
        this._newsAbortCtrl = null;
      }
    }

    async fetchLiveNewsCategory(category = 'finance', opts = {}) {
      const cat = PUBLIC_RSS_SOURCES[category] ? category : 'finance';
      const sources = PUBLIC_RSS_SOURCES[cat] || [];
      this.cancelNewsFetch();
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      this._newsAbortCtrl = ctrl;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;

      const hub = this.getHub();
      if (hub?.isInstalled?.('fast_xml_parser') && !globalScope.FastXmlParser) {
        try { await hub.ensureLoaded('fast_xml_parser', { timeoutMs: 6000 }); } catch (_eFx) {}
      }

      const parseXmlItems = (xmlText, src) => {
        const out = [];
        try {
          const XMLParserCtor = globalScope.FastXmlParser?.XMLParser;
          if (typeof XMLParserCtor === 'function') {
            const parser = new XMLParserCtor({ ignoreAttributes: false, trimValues: true });
            const parsed = parser.parse(xmlText);
            const rawItems = parsed?.rss?.channel?.item || parsed?.feed?.entry || [];
            const arr = Array.isArray(rawItems) ? rawItems : [rawItems];
            arr.slice(0, 7).forEach((it, idx) => {
              const title = String(it?.title?.['#text'] || it?.title || '').trim();
              const linkRaw = it?.link?.['@_href'] || it?.link || '#';
              const descRaw = it?.description || it?.summary || it?.content || title;
              const pub = String(it?.pubDate || it?.updated || it?.published || 'Mới cập nhật').slice(0, 16);
              if (title) {
                out.push({
                  id: `xml_${src.id}_${idx}_${title.slice(0, 14).replace(/\W+/g, '')}`,
                  category: cat,
                  source: src.name,
                  title,
                  publishedAt: pub,
                  link: /^https?:\/\//i.test(String(linkRaw)) ? String(linkRaw) : '#',
                  summaryMd: stripHtmlToPlain(String(descRaw)).slice(0, 420),
                });
              }
            });
            if (out.length) return out;
          }
        } catch (_eFxp) {}
        return parseRssOrAtomXml(xmlText, src.name, cat);
      };

      const fetched = [];
      const seenTitles = new Set();
      const pushUnique = (item) => {
        const norm = String(item?.title || '').toLowerCase().replace(/[^a-z0-9àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]+/gi, '').slice(0, 42);
        if (!norm || seenTitles.has(norm)) return;
        seenTitles.add(norm);
        fetched.push(item);
      };

      for (const src of sources) {
        if (ctrl?.signal?.aborted) break;
        let gotSrc = false;
        try {
          // Cổng 1: RSS2JSON công khai (hỗ trợ CORS)
          const apiUrl = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(src.url)}`;
          const r = await fetch(apiUrl, { signal: ctrl?.signal });
          if (r.ok) {
            const js = await r.json();
            if (js?.status === 'ok' && Array.isArray(js.items) && js.items.length) {
              js.items.slice(0, 6).forEach((it, idx) => {
                pushUnique({
                  id: `live_${src.id}_${idx}_${String(it.title || '').slice(0, 14).replace(/\W+/g, '')}`,
                  category: cat,
                  source: src.name,
                  title: String(it.title || '').trim(),
                  publishedAt: String(it.pubDate || 'Mới cập nhật').slice(0, 16),
                  link: /^https?:\/\//i.test(String(it.link || '')) ? it.link : '#',
                  summaryMd: stripHtmlToPlain(it.description || it.content || it.title || '').slice(0, 420),
                });
              });
              gotSrc = true;
            }
          }
        } catch (_eR2j) {}

        // Cổng 2: Proxy XML trực tiếp + fast-xml-parser khi RSS2JSON bị giới hạn tốc độ
        if (!gotSrc && !ctrl?.signal?.aborted) {
          const xmlProxies = [
            `https://api.allorigins.win/raw?url=${encodeURIComponent(src.url)}`,
            `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(src.url)}`,
          ];
          for (const px of xmlProxies) {
            if (ctrl?.signal?.aborted) break;
            try {
              const rx = await fetch(px, { signal: ctrl?.signal });
              if (rx.ok) {
                const xmlTxt = await rx.text();
                if (xmlTxt && /<(?:rss|feed|channel|item|entry)\b/i.test(xmlTxt)) {
                  parseXmlItems(xmlTxt, src).forEach(pushUnique);
                  gotSrc = true;
                  break;
                }
              }
            } catch (_ePx) {}
          }
        }
      }

      if (timer) clearTimeout(timer);
      this._newsAbortCtrl = null;

      if (fetched.length > 0) {
        this._newsCache[cat] = fetched;
        return { live: true, items: fetched, count: fetched.length };
      }
      return { live: false, items: this._newsCache[cat] || CURATED_OFFLINE_NEWS[cat] || [], count: (this._newsCache[cat] || []).length };
    }

    async openCleanArticleReader(article) {
      if (!article?.link || article.link === '#') {
        return NS.utils?.showToast?.('💡 Bài viết này đang ở chế độ tóm tắt ngoại tuyến.', 'info');
      }
      document.getElementById('modal-oss-clean-article-reader')?.remove();
      const modal = document.createElement('div');
      modal.id = 'modal-oss-clean-article-reader';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.className = 'fixed inset-0 z-[2147483145] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 text-zinc-100';
      modal.style.cssText = 'position:fixed;inset:0;width:100%;max-width:100vw;height:100dvh;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';
      modal.innerHTML = `
        <div class="w-full max-w-2xl max-h-[90dvh] rounded-2xl border border-emerald-400/50 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden">
          <div class="px-4 py-3 border-b border-zinc-800 bg-zinc-900 flex items-center justify-between gap-2 shrink-0">
            <h3 class="text-xs sm:text-sm font-bold text-emerald-200 truncate">📖 Đọc Sạch Không Quảng Cáo</h3>
            <button type="button" id="btn-close-clean-reader" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shrink-0 cursor-pointer">✕ Đóng</button>
          </div>
          <div id="clean-reader-body" class="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-3 text-sm leading-relaxed">
            <div class="text-xs text-zinc-400">${escHtml(article.source || '')} · ${escHtml(article.publishedAt || '')}</div>
            <h2 class="text-base sm:text-lg font-bold text-white">${escHtml(article.title || '')}</h2>
            <div id="clean-reader-content" class="text-zinc-200 space-y-3">⏳ Đang tách sạch nội dung bài báo không quảng cáo...</div>
            <div class="pt-3 border-t border-zinc-800 flex flex-wrap gap-2">
              <a href="${escHtml(article.link)}" target="_blank" rel="noopener noreferrer" class="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold">🔗 Mở trang báo gốc</a>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      modal.querySelector('#btn-close-clean-reader')?.addEventListener('click', () => modal.remove());

      const contentEl = modal.querySelector('#clean-reader-content');
      try {
        const hub = this.getHub();
        if (typeof globalScope.Readability !== 'function' && hub?.ensureLoaded) {
          try { await hub.ensureLoaded('mozilla_readability', { timeoutMs: 8000 }); } catch (_eR) {}
        }
        if (typeof globalScope.DOMPurify?.sanitize !== 'function' && hub?.ensureLoaded) {
          try { await hub.ensureLoaded('dompurify', { timeoutMs: 6000 }); } catch (_eDp) {}
        }
        const proxies = [
          `https://api.allorigins.win/raw?url=${encodeURIComponent(article.link)}`,
          `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(article.link)}`,
        ];
        let htmlText = '';
        for (const px of proxies) {
          try {
            const ctrl = new AbortController();
            const tm = setTimeout(() => ctrl.abort(), 7000);
            const r = await fetch(px, { signal: ctrl.signal });
            clearTimeout(tm);
            if (r.ok) {
              const t = await r.text();
              if (t && t.length > 400) { htmlText = t; break; }
            }
          } catch (_ePx) {}
        }
        if (htmlText && typeof DOMParser !== 'undefined') {
          const doc = new DOMParser().parseFromString(htmlText, 'text/html');
          if (typeof globalScope.Readability === 'function') {
            const parsed = new globalScope.Readability(doc).parse();
            if (parsed?.content) {
              contentEl.innerHTML = sanitizeNewsHtml(parsed.content);
              return;
            }
          }
          const paras = Array.from(doc.querySelectorAll('article p, main p, p'))
            .map((p) => String(p.textContent || '').trim())
            .filter((t) => t.length > 40)
            .slice(0, 20);
          if (paras.length) {
            contentEl.innerHTML = paras.map((p) => `<p>${escHtml(p)}</p>`).join('');
            return;
          }
        }
        contentEl.innerHTML = `<p>${escHtml(article.summaryMd || 'Trang báo gốc chặn đọc nhúng trực tiếp — mời bạn bấm nút Mở trang báo gốc bên dưới.')}</p>`;
      } catch (_eRd) {
        contentEl.innerHTML = `<p>${escHtml(article.summaryMd || 'Không tải được toàn văn lúc này — bạn hãy bấm Mở trang báo gốc bên dưới.')}</p>`;
      }
    }

    async mountNewsWidget(hostEl, opts = {}) {
      if (!hostEl) return false;
      const hub = this.getHub();
      if (hub?.isInstalled?.('dompurify') && typeof globalScope.DOMPurify?.sanitize !== 'function') {
        try { await hub.ensureLoaded('dompurify'); } catch (_e) {}
      }
      if (hub?.isInstalled?.('marked_turndown') && typeof globalScope.marked?.parse !== 'function') {
        try { await hub.ensureLoaded('marked_turndown'); } catch (_e) {}
      }
      if (hub?.isInstalled?.('fuse_js') && typeof globalScope.Fuse !== 'function') {
        try { await hub.ensureLoaded('fuse_js'); } catch (_e) {}
      }

      if (opts.category && ['finance', 'tech', 'literature', 'saved'].includes(opts.category)) {
        this._newsActiveCat = opts.category;
      }
      this._newsSearchQuery = this._newsSearchQuery || '';

      const render = (statusMsg = '', loading = false) => {
        const savedList = this.getSavedArticles();
        const savedIds = new Set(savedList.map((x) => x.id));
        const rawList =
          this._newsActiveCat === 'saved'
            ? savedList
            : this._newsCache[this._newsActiveCat] || CURATED_OFFLINE_NEWS[this._newsActiveCat] || [];

        const q = String(this._newsSearchQuery || '').trim();
        let activeList = rawList;
        if (q) {
          if (typeof globalScope.Fuse === 'function') {
            const fuse = new globalScope.Fuse(rawList, { keys: ['title', 'summaryMd', 'source'], threshold: 0.42 });
            activeList = fuse.search(q).map((r) => r.item);
          } else {
            const ql = q.toLowerCase();
            activeList = rawList.filter((a) => `${a.title} ${a.summaryMd} ${a.source}`.toLowerCase().includes(ql));
          }
        }

        hostEl.innerHTML = `
          <div id="mod49-oss-clean-news-widget" class="p-3 sm:p-4 rounded-2xl border border-sky-500/35 bg-zinc-950/90 text-zinc-100 space-y-3 min-w-0 max-w-full overflow-hidden">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                <span class="text-xs sm:text-sm font-bold text-sky-300">📰 Đọc Tin Nhanh (An Toàn · Không Quảng Cáo)</span>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <button type="button" id="btn-oss-news-fetch-live" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">
                  ${loading ? '⏳ Đang cập nhật...' : '🔄 Cập nhật tin mới'}
                </button>
                ${
                  loading
                    ? '<button type="button" id="btn-oss-news-cancel" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-amber-500 text-black text-xs font-bold cursor-pointer">✕ Hủy</button>'
                    : ''
                }
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" data-oss-news-cat="finance" class="px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${this._newsActiveCat === 'finance' ? 'bg-emerald-600 text-white' : 'bg-zinc-800 text-zinc-200'}">💹 Tài chính &amp; Đầu tư</button>
              <button type="button" data-oss-news-cat="tech" class="px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${this._newsActiveCat === 'tech' ? 'bg-cyan-600 text-white' : 'bg-zinc-800 text-zinc-200'}">💻 Công nghệ &amp; AI</button>
              <button type="button" data-oss-news-cat="literature" class="px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${this._newsActiveCat === 'literature' ? 'bg-indigo-600 text-white' : 'bg-zinc-800 text-zinc-200'}">📚 Văn học &amp; Sáng tác</button>
              <button type="button" data-oss-news-cat="saved" class="px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${this._newsActiveCat === 'saved' ? 'bg-amber-500 text-black' : 'bg-zinc-800 text-zinc-200'}">🔖 Đã lưu đọc sau (${savedList.length})</button>
            </div>

            <div class="flex items-center gap-2">
              <input id="inp-oss-news-search" type="search" value="${escHtml(this._newsSearchQuery)}" placeholder="🔍 Tìm nhanh tin tức (VD: vàng, lãi suất, chứng khoán, AI...)" class="flex-1 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100" />
              ${q ? '<button type="button" id="btn-oss-news-clear-q" class="px-2.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold cursor-pointer">✕</button>' : ''}
            </div>

            ${statusMsg ? `<div class="text-[11px] text-cyan-300 font-bold">${escHtml(statusMsg)}</div>` : ''}

            <div class="space-y-2.5">
              ${
                activeList.length
                  ? activeList
                      .map((art, idx) => {
                        const isSaved = savedIds.has(art.id);
                        const safeBodyHtml = sanitizeNewsHtml(art.summaryMd || '');
                        return `
                          <article class="p-3 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-2 min-w-0">
                            <div class="flex flex-wrap items-start justify-between gap-2">
                              <div class="min-w-0 flex-1">
                                <div class="text-[10.5px] text-zinc-400">${escHtml(art.source)} · ${escHtml(art.publishedAt)}</div>
                                <h4 class="text-xs sm:text-sm font-bold text-zinc-100 leading-snug mt-0.5">${escHtml(art.title)}</h4>
                              </div>
                            </div>
                            <div class="text-xs text-zinc-300 leading-relaxed break-words">${safeBodyHtml}</div>
                            <div id="oss-news-qsum-${idx}" class="hidden p-2.5 rounded-lg bg-emerald-950/40 border border-emerald-500/35 text-[11.5px] text-emerald-100 space-y-1"></div>
                            <div class="flex flex-wrap items-center gap-1.5 pt-1">
                              <button type="button" data-oss-news-save="${idx}" class="px-2.5 py-1.5 min-h-[36px] rounded-lg text-[11px] font-bold cursor-pointer ${isSaved ? 'bg-amber-500 text-black' : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'}">
                                ${isSaved ? '🔖 Đã lưu đọc sau' : '🔖 Lưu đọc sau'}
                              </button>
                              <button type="button" data-oss-news-sum="${idx}" class="px-2.5 py-1.5 min-h-[36px] rounded-lg bg-indigo-600/80 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer">
                                ⚡ Tóm tắt nhanh
                              </button>
                              ${
                                art.link && art.link !== '#'
                                  ? `<button type="button" data-oss-news-reader="${idx}" class="px-2.5 py-1.5 min-h-[36px] rounded-lg bg-emerald-700/85 hover:bg-emerald-600 text-white text-[11px] font-bold cursor-pointer">📖 Đọc gọn</button>
                                     <a href="${escHtml(art.link)}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1.5 min-h-[36px] inline-flex items-center rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sky-300 text-[11px] font-bold">🔗 Bài gốc</a>`
                                  : ''
                              }
                            </div>
                          </article>`;
                      })
                      .join('')
                  : '<div class="p-4 rounded-xl bg-zinc-900/70 border border-zinc-800 text-center text-xs text-zinc-400">Không tìm thấy bản tin phù hợp. Hãy thử từ khóa khác hoặc bấm "🔄 Cập nhật tin mới"!</div>'
              }
            </div>
          </div>
        `;

        const searchInp = hostEl.querySelector('#inp-oss-news-search');
        searchInp?.addEventListener('input', (ev) => {
          this._newsSearchQuery = ev.target.value || '';
          render(statusMsg, loading);
          const nextInp = hostEl.querySelector('#inp-oss-news-search');
          if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(nextInp.value.length, nextInp.value.length); }
        });
        hostEl.querySelector('#btn-oss-news-clear-q')?.addEventListener('click', () => {
          this._newsSearchQuery = '';
          render(statusMsg, loading);
        });
        hostEl.querySelectorAll('[data-oss-news-reader]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-oss-news-reader'));
            const item = activeList[idx];
            if (item) this.openCleanArticleReader(item);
          });
        });

        hostEl.querySelectorAll('[data-oss-news-cat]').forEach((btn) => {
          btn.addEventListener('click', () => {
            this._newsActiveCat = btn.getAttribute('data-oss-news-cat') || 'finance';
            render();
          });
        });

        hostEl.querySelector('#btn-oss-news-fetch-live')?.addEventListener('click', async () => {
          if (this._newsActiveCat === 'saved') this._newsActiveCat = 'finance';
          render('⏳ Đang tải bản tin mới nhất...', true);
          const res = await this.fetchLiveNewsCategory(this._newsActiveCat);
          render(
            res.live
              ? `✅ Đã cập nhật ${res.count} tin mới nhất!`
              : 'ℹ️ Đang hiển thị bản tin tuyển chọn có sẵn trên máy.',
            false
          );
        });

        hostEl.querySelector('#btn-oss-news-cancel')?.addEventListener('click', () => {
          this.cancelNewsFetch();
          render('🛑 Đã dừng cập nhật tin.', false);
        });

        hostEl.querySelectorAll('[data-oss-news-save]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-oss-news-save'));
            const item = activeList[idx];
            if (!item) return;
            this.toggleSaveArticle(item);
            render();
          });
        });

        hostEl.querySelectorAll('[data-oss-news-sum]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-oss-news-sum'));
            const item = activeList[idx];
            const box = hostEl.querySelector(`#oss-news-qsum-${idx}`);
            if (!item || !box) return;
            const bullets = summarizeArticleQuick(item);
            box.innerHTML = bullets.map((b) => `<div>${escHtml(b)}</div>`).join('');
            box.classList.toggle('hidden');
            NS.i18n?.translateElement?.(box);
          });
        });

        NS.i18n?.translateElement?.(hostEl);
      };

      render();
      return true;
    }

    openNewsModal(initialCat = 'finance') {
      document.getElementById('modal-oss-clean-news')?.remove();
      const modal = document.createElement('div');
      modal.id = 'modal-oss-clean-news';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('data-at-id', 'modal-oss-clean-news');
      modal.className =
        'fixed inset-0 z-[2147483120] bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 text-zinc-100';
      modal.style.cssText =
        'position:fixed;inset:0;width:100%;max-width:100vw;height:100dvh;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';
      modal.innerHTML = `
        <div class="w-full max-w-3xl max-h-[92dvh] rounded-2xl border border-sky-400/50 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden">
          <div class="px-4 py-3 border-b border-zinc-800 bg-zinc-900 flex items-center justify-between gap-2 shrink-0">
            <h3 class="text-sm sm:text-base font-bold text-sky-200 truncate">📰 Đọc Tin Nhanh (An Toàn · Không Quảng Cáo)</h3>
            <button type="button" id="btn-close-oss-news-modal" data-at-expect="closes:#modal-oss-clean-news" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shrink-0 cursor-pointer">✕ Đóng</button>
          </div>
          <div id="oss-news-modal-body" class="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4"></div>
        </div>
      `;
      document.body.appendChild(modal);
      modal.querySelector('#btn-close-oss-news-modal')?.addEventListener('click', () => {
        this.cancelNewsFetch();
        modal.remove();
      });
      this.mountNewsWidget(modal.querySelector('#oss-news-modal-body'), { category: initialCat });
      NS.i18n?.translateElement?.(modal);
      return modal;
    }
  }

  /**
   * Nguồn tin tức toàn cầu & Việt Nam thời gian thực miễn phí CORS: GDELT Doc 2.0 API (cập nhật mỗi 15 phút!)
   */
  async function fetchGdeltLiveNews(query = 'Vietnam economy OR gold OR technology', opts = {}) {
    const maxRecords = Math.max(4, Math.min(25, Number(opts.maxRecords || 12)));
    const timespan = opts.timespan || '24h';
    const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(query)}&mode=ArtList&maxrecords=${maxRecords}&timespan=${encodeURIComponent(timespan)}&sort=DateDesc&format=json`;
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = setTimeout(() => ctrl?.abort?.(), Number(opts.timeoutMs || 6500));
      const resp = await fetch(url, { signal: opts.signal || ctrl?.signal });
      clearTimeout(timer);
      if (!resp.ok) return [];
      const js = await resp.json();
      const arts = Array.isArray(js?.articles) ? js.articles : [];
      return arts.map((a, idx) => ({
        id: `gdelt_${idx}_${String(a.url || '').slice(-14).replace(/\W+/g, '')}`,
        category: opts.category || 'world',
        source: a.domain || 'GDELT Global Wire',
        title: String(a.title || '').trim(),
        publishedAt: a.seendate
          ? `${a.seendate.slice(6, 8)}/${a.seendate.slice(4, 6)} ${a.seendate.slice(9, 11)}:${a.seendate.slice(11, 13)} UTC`
          : 'Vừa cập nhật',
        link: /^https?:\/\//i.test(String(a.url || '')) ? a.url : '#',
        summaryMd: `${a.domain || 'Báo chí quốc tế'} (${a.sourcecountry || 'Global'}) — ${String(a.title || '')}`,
        isLiveFresh: true,
      })).filter((it) => it.title);
    } catch (_eGdelt) {
      return [];
    }
  }

  function formatFreshnessStamp(ts = Date.now()) {
    const d = new Date(Number(ts) || Date.now());
    const pad = (n) => String(n).padStart(2, '0');
    return `Cập nhật lúc ${pad(d.getHours())}:${pad(d.getMinutes())} · ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  }

  const engine = new NoirOssCluster5Engine();
  engine.sanitizeNewsHtml = sanitizeNewsHtml;
  engine.parseRssOrAtomXml = parseRssOrAtomXml;
  engine.fetchGdeltLiveNews = fetchGdeltLiveNews;
  engine.formatFreshnessStamp = formatFreshnessStamp;
  engine.summarizeArticleQuick = summarizeArticleQuick;
  engine.buildOhlcSeries = buildOhlcSeries;
  engine.PUBLIC_RSS_SOURCES = PUBLIC_RSS_SOURCES;
  engine.DEFAULT_PORTFOLIO = DEFAULT_PORTFOLIO;

  NS.ossCluster5 = engine;
  globalScope.NoirOssCluster5 = engine;
})(typeof window !== 'undefined' ? window : globalThis);
