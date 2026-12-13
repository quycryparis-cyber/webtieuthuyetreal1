/**
 * ============================================================================
 * 🌐 GIỌNG ĐĂNG — BỘ CHỌN 6 NGÔN NGỮ TOÀN ỨNG DỤNG & DÒ NGÔN NGỮ < 1ms (v234)
 * (modules/giongdang/giongDangLanguagePicker.js)
 * ============================================================================
 * SPEC-BNS-MOD55-BG-v230 · Gate G1:
 *   - Khóa đúng 6 ngôn ngữ: `vi`, `zh-CN`, `zh-TW` (Đài Loan), `en`, `ja`, `ko` (KHÔNG có `fr`).
 *   - `detectPrimaryLanguage(text)` chạy < 1 ms trên mẫu 2.400 ký tự đầu.
 *   - `checkLanguageMismatch(text, selectedLang)` cảnh báo khi văn bản lệch ngôn ngữ
 *     đang chọn với độ tin cậy >= 75% và cho phép đổi trong 1 chạm.
 *   - Ghi nhớ lựa chọn độc lập theo từng `sourceModule` trong `localStorage` & đồng bộ sự kiện.
 * ============================================================================
 */
(function initGiongDangLanguagePicker(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const STORAGE_KEY = 'bi_gd_lang_by_module_v234';

  const LANGUAGES_6 = Object.freeze([
    Object.freeze({ code: 'vi', flag: '🇻🇳', label: 'Tiếng Việt', shortLabel: 'Việt', nativeLabel: 'Tiếng Việt' }),
    Object.freeze({ code: 'zh-CN', flag: '🇨🇳', label: 'Trung (Giản thể)', shortLabel: 'Trung CN', nativeLabel: '简体中文' }),
    Object.freeze({ code: 'zh-TW', flag: '🇹🇼', label: 'Trung (Đài Loan)', shortLabel: 'Đài Loan', nativeLabel: '繁體中文' }),
    Object.freeze({ code: 'en', flag: '🇺🇸', label: 'Tiếng Anh', shortLabel: 'Anh', nativeLabel: 'English' }),
    Object.freeze({ code: 'ja', flag: '🇯🇵', label: 'Tiếng Nhật', shortLabel: 'Nhật', nativeLabel: '日本語' }),
    Object.freeze({ code: 'ko', flag: '🇰🇷', label: 'Tiếng Hàn', shortLabel: 'Hàn', nativeLabel: '한국어' }),
  ]);

  const LANG_MAP = Object.freeze(
    LANGUAGES_6.reduce((acc, item) => {
      acc[item.code] = item;
      return acc;
    }, {})
  );

  // Ký tự phân biệt nhanh Giản thể (zh-CN) vs Phồn thể Đài Loan (zh-TW)
  const SIMP_DISTINCT = new Set(
    '这个们说时来对国为学实发经见长问现动样开后从会里无义气电车东门风书马鸟鱼龙爱听写读话语请让给进过还远边运连选通达钟钱银铁钢关单双万亿两与专丛丝丢临举么乌乐习乡买乱争亏云亚产亲仅仆从仓仪价众优伙伞传伤伦伪体余佣佩佳侠侦侧侨依促俄俊俏俗保信修俯俱倒倔倘候借倡倦债倾假偏做停健偶偷偿储催傲傻像僚僧僵僻儿允元充兄先光克免党兰兴养兽内冈册再写军农冠冬冰冲决况冷净凄准凉凌减凑凝几凤凭击函凿划刘则刚创删别判利刮到制刷券刹刺刻剂剑剧劝办务励劲劳势勤匀包化北医区升华协卖卫印危即却卷厂厅历厉压厌厕厘厚原厢去县参反叔取受变叙叠另只叫召叮台史右叶号司叹吃各合吉吊同名吐向吓吕吗君吝吞吟否吧含启吴吵吸吹吻吼呀呆呈告呐员呜呗呢周味呵呼命咏咨咬咯咱咳咸咽哀品哄哇哈响哑哗哟哥哦哪哭哲哺哼唇唉唐唤唬售唯唱唾啃啄商啊啤啥啦啪啬啮啸啼善喇喉喊喘喜喝喧喻丧喳喵喷嘘嘛嘴嘻嘿器噩噪噬噱软网'
  );
  const TRAD_DISTINCT = new Set(
    '這個們說時來對國為學實發經見長問現動樣開後從會裡無義氣電車東門風書馬鳥魚龍愛聽寫讀話語請讓給進過還遠邊運連選通達鐘錢銀鐵鋼關單雙萬億兩與專叢絲丟臨舉麼烏樂習鄉買亂爭虧雲亞產親僅僕從倉儀價眾優夥傘傳傷倫偽體餘傭佩佳俠偵側僑依促俄俊俏俗保信修俯俱倒倔倘候借倡倦債傾假偏做停健偶偷償儲催傲傻像僚僧僵僻兒允元充兄先光克免黨蘭興養獸內岡冊再寫軍農冠冬冰衝決況冷淨淒準涼凌減湊凝幾鳳憑擊函鑿劃劉則剛創刪別判利刮到製刷券剎刺刻劑劍劇勸辦務勵勁勞勢勤勻包化北醫區升華協賣衛印危即卻卷廠廳歷厲壓厭廁釐厚原廂去縣參反叔取受變敘疊另只叫召叮台史右葉號司嘆吃各合吉吊同名吐向嚇呂嗎君吝吞吟否吧含啟吳吵吸吹吻吼呀呆呈告吶員嗚唄呢周味呵呼命詠咨咬咯咱咳鹹咽哀品哄哇哈響啞嘩喲哥哦哪哭哲哺哼唇唉唐喚唬售唯唱唾啃啄商啊啤啥啦啪嗇嚙嘯啼善喇喉喊喘喜喝喧喻喪喳喵噴噓嘛嘴嘻嘿器噩噪噬噱軟網臺體'
  );
  const VI_DIACRITIC_RE = /[ăâđêôơưĂÂĐÊÔƠƯáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵÁÀẢÃẠẤẦẨẪẬẮẰẲẴẶÉÈẺẼẸẾỀỂỄỆÍÌỈĨỊÓÒỎÕỌỐỒỔỖỘỚỜỞỠỢÚÙỦŨỤỨỪỬỮỰÝỲỶỸỴ]/;

  function tr(s) {
    return typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || '');
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeLang6(raw) {
    const s = String(raw || 'vi').trim().toLowerCase();
    if (s === 'zh-tw' || s === 'zh_tw' || s === 'zh-hant' || s === 'zh-hk' || s === 'tw') return 'zh-TW';
    if (s === 'zh' || s === 'zh-cn' || s === 'zh_cn' || s === 'zh-hans' || s === 'cn') return 'zh-CN';
    if (s.startsWith('en')) return 'en';
    if (s.startsWith('ja') || s === 'jp') return 'ja';
    if (s.startsWith('ko') || s === 'kr') return 'ko';
    return 'vi';
  }

  /**
   * Nhận diện nhanh ngôn ngữ chính trong văn bản (< 1 ms trên mẫu 2.400 ký tự).
   * Trả về { lang, confidence, counts, sampleLen }.
   */
  function detectPrimaryLanguage(rawText) {
    const cleaned = String(rawText || '')
      .replace(/\[[A-Za-z0-9_|]{2,16}\]/g, ' ')
      .replace(/\^/g, '')
      .trim();
    if (!cleaned) {
      return { lang: 'vi', confidence: 0, counts: {}, sampleLen: 0 };
    }
    const sample = cleaned.length > 2400 ? cleaned.slice(0, 2400) : cleaned;

    let viChars = 0;
    let latinChars = 0;
    let hangulChars = 0;
    let kanaChars = 0;
    let cjkChars = 0;
    let simpHits = 0;
    let tradHits = 0;

    for (let i = 0; i < sample.length; i += 1) {
      const ch = sample[i];
      const code = ch.charCodeAt(0);
      if ((code >= 0xac00 && code <= 0xd7af) || (code >= 0x1100 && code <= 0x11ff) || (code >= 0x3130 && code <= 0x318f)) {
        hangulChars += 1;
      } else if ((code >= 0x3040 && code <= 0x30ff) || (code >= 0x31f0 && code <= 0x31ff)) {
        kanaChars += 1;
      } else if (code >= 0x4e00 && code <= 0x9fff) {
        cjkChars += 1;
        if (SIMP_DISTINCT.has(ch)) simpHits += 1;
        if (TRAD_DISTINCT.has(ch)) tradHits += 1;
      } else if ((code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a)) {
        latinChars += 1;
      } else if (code >= 0xc0 && VI_DIACRITIC_RE.test(ch)) {
        viChars += 1;
      }
    }

    const totalAlpha = viChars + latinChars + hangulChars + kanaChars + cjkChars;
    if (totalAlpha < 4) {
      return { lang: 'vi', confidence: 0, counts: { viChars, latinChars, hangulChars, kanaChars, cjkChars }, sampleLen: sample.length };
    }

    const koScore = hangulChars;
    const jaScore = kanaChars > 0 ? kanaChars + cjkChars : 0;
    const zhScore = kanaChars === 0 ? cjkChars : 0;
    // Tiếng Việt có dấu chiếm >= 6% tổng chữ cái Latin+Việt -> gần như chắc chắn là tiếng Việt
    const latinTotal = viChars + latinChars;
    const isViDominant = viChars >= 2 && viChars / Math.max(1, latinTotal) >= 0.055;
    const viScore = isViDominant ? latinTotal : viChars;
    const enScore = isViDominant ? 0 : latinChars;

    const scores = [
      { lang: 'ko', score: koScore },
      { lang: 'ja', score: jaScore },
      { lang: tradHits > simpHits ? 'zh-TW' : 'zh-CN', score: zhScore },
      { lang: 'vi', score: viScore },
      { lang: 'en', score: enScore },
    ];
    scores.sort((a, b) => b.score - a.score);

    const best = scores[0];
    let conf = best.score / Math.max(1, totalAlpha);
    // Nếu là CJK thuần không có dấu hiệu rõ Giản vs Phồn, giảm nhẹ độ tự tin giữa zh-CN/zh-TW
    if ((best.lang === 'zh-CN' || best.lang === 'zh-TW') && simpHits === 0 && tradHits === 0) {
      conf = Math.min(conf, 0.80);
    }

    return {
      lang: best.lang,
      confidence: Number(Math.max(0, Math.min(1, conf)).toFixed(3)),
      counts: { viChars, latinChars, hangulChars, kanaChars, cjkChars, simpHits, tradHits },
      sampleLen: sample.length,
    };
  }

  function checkLanguageMismatch(rawText, selectedLang, threshold = 0.75) {
    const sel = normalizeLang6(selectedLang);
    const cleanLen = String(rawText || '').trim().length;
    if (cleanLen < 18) {
      return { mismatch: false, selectedLang: sel, detectedLang: sel, confidence: 0, message: '' };
    }
    const det = detectPrimaryLanguage(rawText);
    const isDiff = det.lang !== sel;
    // Riêng zh-CN <-> zh-TW chỉ báo lệch khi có ít nhất 2 ký tự đặc trưng phân biệt rõ
    if (isDiff && ((sel === 'zh-CN' && det.lang === 'zh-TW') || (sel === 'zh-TW' && det.lang === 'zh-CN'))) {
      const diffHits = Math.abs((det.counts.tradHits || 0) - (det.counts.simpHits || 0));
      if (diffHits < 2) {
        return { mismatch: false, selectedLang: sel, detectedLang: det.lang, confidence: det.confidence, message: '' };
      }
    }
    const mismatch = isDiff && det.confidence >= Number(threshold || 0.75);
    const detMeta = LANG_MAP[det.lang] || LANG_MAP.vi;
    const message = mismatch
      ? `${tr('Phát hiện văn bản chủ yếu là')} ${detMeta.flag} ${tr(detMeta.label)} (${Math.round(det.confidence * 100)}%). ${tr('Đổi ngôn ngữ đọc ngay?')}`
      : '';
    return {
      mismatch,
      selectedLang: sel,
      detectedLang: det.lang,
      confidence: det.confidence,
      message,
    };
  }

  function _readMap() {
    try {
      const raw = global.localStorage?.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (_e) {}
    return {};
  }

  function _writeMap(mapObj) {
    try {
      global.localStorage?.setItem(STORAGE_KEY, JSON.stringify(mapObj));
    } catch (_e) {}
  }

  function getModuleLang(sourceModule = 'global', fallbackLang = 'vi') {
    const key = String(sourceModule || 'global').trim() || 'global';
    const map = _readMap();
    if (map[key]) return normalizeLang6(map[key]);
    if (map.global) return normalizeLang6(map.global);
    return normalizeLang6(fallbackLang || NS.giongDang?.readerLang || NS.i18n?.getCurrentLang?.() || 'vi');
  }

  function setModuleLang(sourceModule = 'global', lang = 'vi', opts = {}) {
    const key = String(sourceModule || 'global').trim() || 'global';
    const norm = normalizeLang6(lang);
    const map = _readMap();
    map[key] = norm;
    if (opts.syncGlobal) map.global = norm;
    _writeMap(map);
    try {
      if (typeof global.dispatchEvent === 'function' && typeof global.CustomEvent === 'function') {
        global.dispatchEvent(new global.CustomEvent('bi-gd-lang-changed', { detail: { sourceModule: key, lang: norm } }));
      }
    } catch (_eEvt) {}
    return norm;
  }

  function renderHtml(opts = {}) {
    const sourceModule = String(opts.sourceModule || 'global').trim();
    const selLang = normalizeLang6(opts.value || getModuleLang(sourceModule, opts.fallbackLang || 'vi'));
    const compact = Boolean(opts.compact);
    const idAttr = opts.id ? `id="${esc(opts.id)}"` : '';
    const atId = opts.atId || `gd-lang-picker-${sourceModule.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    const sizeCls = compact
      ? 'px-2 py-1 min-h-[30px] rounded-lg text-[11px]'
      : 'px-2.5 py-1.5 min-h-[36px] rounded-xl text-xs';

    const optionsHtml = LANGUAGES_6.map((l) => {
      const txt = compact ? `${l.flag} ${tr(l.shortLabel)}` : `${l.flag} ${tr(l.label)}`;
      return `<option value="${esc(l.code)}" ${l.code === selLang ? 'selected' : ''}>${esc(txt)}</option>`;
    }).join('');

    return `
      <div class="gd-lang-picker-wrap inline-flex flex-col gap-1 ${esc(opts.wrapClass || '')}" data-gd-lang-wrap="${esc(sourceModule)}">
        ${opts.showLabel ? `<label class="block text-[11px] font-bold text-zinc-400">${esc(tr('Ngôn ngữ đọc (6 ngôn ngữ)'))}</label>` : ''}
        <select ${idAttr} data-gd-lang-picker="true" data-gd-source-module="${esc(sourceModule)}" data-at-id="${esc(atId)}" title="${esc(tr('Chọn ngôn ngữ đọc cho Giọng Đăng (6 ngôn ngữ)'))}" class="${sizeCls} bg-zinc-950 border border-cyan-500/45 hover:border-cyan-400 text-zinc-100 font-bold cursor-pointer focus:outline-none focus:border-cyan-300 ${esc(opts.extraClass || '')}">
          ${optionsHtml}
        </select>
        <div data-gd-lang-mismatch-banner="true" class="hidden items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-amber-950/70 border border-amber-400/60 text-[10.5px] text-amber-100 font-semibold"></div>
      </div>
    `;
  }

  function bindWithin(rootEl, opts = {}) {
    if (!rootEl || typeof rootEl.querySelectorAll !== 'function') return [];
    const selects = Array.from(rootEl.querySelectorAll('select[data-gd-lang-picker="true"]'));
    selects.forEach((selEl) => {
      if (selEl.dataset.gdLangBound === '1') return;
      selEl.dataset.gdLangBound = '1';
      const sourceModule = String(selEl.dataset.gdSourceModule || opts.sourceModule || 'global');
      const wrap = selEl.closest('[data-gd-lang-wrap]');
      const banner = wrap?.querySelector('[data-gd-lang-mismatch-banner="true"]') || null;

      const refreshMismatch = () => {
        if (!banner || typeof opts.getTextFn !== 'function') return;
        const txt = String(opts.getTextFn() || '');
        const check = checkLanguageMismatch(txt, selEl.value);
        if (!check.mismatch) {
          banner.classList.add('hidden');
          banner.classList.remove('flex');
          banner.innerHTML = '';
          return;
        }
        const detMeta = LANG_MAP[check.detectedLang] || LANG_MAP.vi;
        banner.classList.remove('hidden');
        banner.classList.add('flex');
        banner.innerHTML = `
          <span class="min-w-0 flex-1 leading-snug">⚠️ ${esc(check.message)}</span>
          <button type="button" data-gd-switch-lang="${esc(check.detectedLang)}" class="px-2 py-0.5 rounded-md bg-amber-400 hover:bg-amber-300 text-zinc-950 font-extrabold text-[10.5px] cursor-pointer shrink-0">${detMeta.flag} ${esc(tr(detMeta.shortLabel))}</button>
        `;
        banner.querySelector('button[data-gd-switch-lang]')?.addEventListener('click', () => {
          selEl.value = check.detectedLang;
          selEl.dispatchEvent(new Event('change', { bubbles: true }));
        });
      };

      selEl.addEventListener('change', () => {
        const nextLang = setModuleLang(sourceModule, selEl.value, { syncGlobal: Boolean(opts.syncGlobal) });
        if (typeof opts.onChange === 'function') {
          try { opts.onChange(nextLang, sourceModule, selEl); } catch (_eCb) {}
        }
        refreshMismatch();
      });

      selEl._refreshMismatch = refreshMismatch;
      refreshMismatch();
    });
    return selects;
  }

  function mount(containerEl, opts = {}) {
    if (!containerEl) return null;
    containerEl.innerHTML = renderHtml(opts);
    const bound = bindWithin(containerEl, opts);
    return bound[0] || null;
  }

  const api = {
    LANGUAGES_6,
    LANG_MAP,
    normalizeLang6,
    detectPrimaryLanguage,
    checkLanguageMismatch,
    getModuleLang,
    setModuleLang,
    renderHtml,
    bindWithin,
    mount,
  };

  NS.giongDangLangPicker = api;
  global.GiongDangLanguagePicker = api;
})(typeof window !== 'undefined' ? window : globalThis);
