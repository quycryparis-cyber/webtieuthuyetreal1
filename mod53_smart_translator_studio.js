/**
 * ============================================================================
 * 🌐 MODULE 53: TRÌNH DỊCH NGÔN NGỮ THÔNG MINH (3 CHẾ ĐỘ CHUYÊN SÂU)
 * ============================================================================
 * 1. Dịch Nhanh 0-Token (100% JS fetch — Google Translate public endpoint +
 *    Lingva / MyMemory fallback, hỗ trợ 30+ ngôn ngữ, tự nhận diện, phiên âm
 *    Pinyin/Romaji, từ điển nghĩa phụ & đọc phát âm AI 6 ngôn ngữ).
 * 2. Dịch Nâng Cao — Prompt Thủ Công (Khuyên dùng · 0-Token): Nhập văn bản,
 *    ngôn ngữ gốc/đích, NGỮ CẢNH + Vai vế/Kính ngữ + Văn phong + Vùng miền +
 *    Từ giữ nguyên + Định dạng → Tự dựng khung Prompt hoàn chỉnh → 1 chạm
 *    Copy & Mở Gemini Web.
 * 3. Dịch Nâng Cao Tự Động (1 chạm · Gemini API Key): Cùng bảng ngữ cảnh sâu,
 *    gọi thẳng Gemini API trả kết quả tức thì ngay trong ứng dụng.
 * ============================================================================
 */
(function initMod53SmartTranslator(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const escHtml = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const HISTORY_KEY = 'noir_mod53_translate_history_v1';

  const LANGUAGES = [
    { code: 'auto', name: 'Tự nhận diện ngôn ngữ', short: 'Tự động', bcp47: 'en-US', quick: true },
    { code: 'vi', name: 'Tiếng Việt', short: 'Việt', bcp47: 'vi-VN', quick: true },
    { code: 'en', name: 'Tiếng Anh (English)', short: 'Anh', bcp47: 'en-US', quick: true },
    { code: 'zh-CN', name: 'Tiếng Trung Giản thể (简体中文)', short: 'Trung Giản', bcp47: 'zh-CN', quick: true },
    { code: 'zh-TW', name: 'Tiếng Trung Phồn thể (繁體中文)', short: 'Trung Phồn', bcp47: 'zh-TW', quick: true },
    { code: 'ko', name: 'Tiếng Hàn (한국어)', short: 'Hàn', bcp47: 'ko-KR', quick: true },
    { code: 'ja', name: 'Tiếng Nhật (日本語)', short: 'Nhật', bcp47: 'ja-JP', quick: true },
    { code: 'fr', name: 'Tiếng Pháp (Français)', short: 'Pháp', bcp47: 'fr-FR' },
    { code: 'de', name: 'Tiếng Đức (Deutsch)', short: 'Đức', bcp47: 'de-DE' },
    { code: 'es', name: 'Tiếng Tây Ban Nha (Español)', short: 'Tây Ban Nha', bcp47: 'es-ES' },
    { code: 'ru', name: 'Tiếng Nga (Русский)', short: 'Nga', bcp47: 'ru-RU' },
    { code: 'th', name: 'Tiếng Thái (ไทย)', short: 'Thái', bcp47: 'th-TH' },
    { code: 'it', name: 'Tiếng Ý (Italiano)', short: 'Ý', bcp47: 'it-IT' },
    { code: 'pt', name: 'Tiếng Bồ Đào Nha (Português)', short: 'Bồ Đào Nha', bcp47: 'pt-BR' },
    { code: 'id', name: 'Tiếng Indonesia', short: 'Indonesia', bcp47: 'id-ID' },
    { code: 'ar', name: 'Tiếng Ả Rập (العربية)', short: 'Ả Rập', bcp47: 'ar-SA' },
    { code: 'hi', name: 'Tiếng Hindi (हिन्दी)', short: 'Hindi', bcp47: 'hi-IN' },
    { code: 'nl', name: 'Tiếng Hà Lan (Nederlands)', short: 'Hà Lan', bcp47: 'nl-NL' },
    { code: 'pl', name: 'Tiếng Ba Lan (Polski)', short: 'Ba Lan', bcp47: 'pl-PL' },
    { code: 'tr', name: 'Tiếng Thổ Nhĩ Kỳ (Türkçe)', short: 'Thổ Nhĩ Kỳ', bcp47: 'tr-TR' },
    { code: 'sv', name: 'Tiếng Thụy Điển (Svenska)', short: 'Thụy Điển', bcp47: 'sv-SE' },
    { code: 'km', name: 'Tiếng Khmer (ភាសាខ្មែរ)', short: 'Khmer', bcp47: 'km-KH' },
    { code: 'lo', name: 'Tiếng Lào (ລາວ)', short: 'Lào', bcp47: 'lo-LA' },
  ];

  const CONTEXT_PRESETS = [
    { id: 'playful', label: 'Trêu đùa bạn thân', value: 'Hai người bạn rất thân đang trêu đùa vui vẻ, hoàn toàn không có ý thù địch hay giận dữ thật.' },
    { id: 'work', label: 'Công việc / Sếp', value: 'Trao đổi công việc chuyên nghiệp qua email/tin nhắn với sếp, đồng nghiệp hoặc khách hàng.' },
    { id: 'romantic', label: 'Người yêu / Lãng mạn', value: 'Người yêu hoặc vợ chồng đang trò chuyện thân mật, ngọt ngào, tình cảm.' },
    { id: 'conflict', label: 'Tranh cãi / Căng thẳng', value: 'Tình huống đang tranh luận nghiêm túc, bức xúc hoặc cảnh báo thẳng thắn.' },
    { id: 'novel', label: 'Tiểu thuyết / Văn học', value: 'Trích đoạn hội thoại hoặc miêu tả trong tiểu thuyết / Light Novel, cần giữ nhịp văn giàu cảm xúc.' },
    { id: 'academic', label: 'Học thuật / Chuyên ngành', value: 'Bài báo khoa học, báo cáo tài chính/kỹ thuật hoặc luận văn, cần thuật ngữ chuẩn xác.' },
  ];

  const RELATIONSHIP_OPTIONS = [
    { id: 'auto', label: 'Tự động bám theo ngữ cảnh đã nhập' },
    { id: 'close_friends', label: 'Bạn thân ngang hàng (Thân mật · tao–mày / banmal / tameguchi)' },
    { id: 'polite_daily', label: 'Lịch sự đời thường (mình–bạn / 해요체 / です・ます)' },
    { id: 'formal_boss', label: 'Trang trọng / Kính ngữ cao (Cấp dưới nói với Sếp, Khách hàng, Đối tác)' },
    { id: 'lover', label: 'Người yêu / Vợ chồng (Âu yếm, gần gũi)' },
    { id: 'family_elder', label: 'Gia đình / Nói với người lớn tuổi (Lễ phép, kính trọng)' },
    { id: 'neutral_doc', label: 'Văn bản trung lập (Không ngôi xưng · Báo chí / Tài liệu)' },
  ];

  const TONE_OPTIONS = [
    { id: 'natural_native', label: 'Tự nhiên như người bản xứ (Khuyên dùng)' },
    { id: 'humorous_slang', label: 'Hài hước / Trêu đùa / Đời thường bắt trend' },
    { id: 'professional', label: 'Chuyên nghiệp / Trang trọng / Công sở' },
    { id: 'literary', label: 'Văn học / Giàu cảm xúc / Light Novel' },
    { id: 'concise_chat', label: 'Ngắn gọn / Nhắn tin nhanh / Phụ đề phim' },
    { id: 'technical', label: 'Chuyên ngành chuẩn xác (Tài chính / IT / Y / Luật)' },
  ];

  const REGION_OPTIONS = [
    { id: 'standard', label: 'Chuẩn phổ thông quốc tế' },
    { id: 'en_us', label: 'Tiếng Anh – Mỹ tự nhiên (US English)' },
    { id: 'en_uk', label: 'Tiếng Anh – Anh lịch lãm (UK English)' },
    { id: 'zh_mainland', label: 'Tiếng Trung Đại lục (简中 · Khẩu ngữ hiện đại)' },
    { id: 'zh_taiwan', label: 'Tiếng Trung Đài Loan (繁中 · Tự nhiên)' },
    { id: 'ja_keigo', label: 'Tiếng Nhật lịch sự / Kính ngữ (Keigo / Teineigo)' },
    { id: 'ja_casual', label: 'Tiếng Nhật thân mật (Tameguchi / Anime)' },
    { id: 'ko_jondaetmal', label: 'Tiếng Hàn lịch sự (존댓말)' },
    { id: 'ko_banmal', label: 'Tiếng Hàn thân mật (반말)' },
  ];

  const OUTPUT_STYLE_OPTIONS = [
    { id: 'rich_options', label: 'Đầy đủ: 1 bản dịch sát ngữ cảnh nhất + 2 phương án thay thế + Giải thích sắc thái (Khuyên dùng)' },
    { id: 'clean_single', label: 'Gọn sạch: Chỉ xuất DUY NHẤT 1 bản dịch hay nhất để copy gửi ngay' },
    { id: 'study_breakdown', label: 'Kèm học ngoại ngữ: Bản dịch + Phiên âm (IPA / Pinyin / Romaji) + Phân tích từ vựng & sắc thái' },
  ];

  function getLangMeta(code) {
    return LANGUAGES.find((l) => l.code === code) || { code, name: code, short: code, bcp47: 'en-US' };
  }

  // --------------------------------------------------------------------------
  // 1. ĐỘNG CƠ DỊCH NHANH 0-TOKEN (100% JS FETCH: GOOGLE TRANSLATE -> LINGVA -> MYMEMORY)
  // --------------------------------------------------------------------------
  function _splitLongSpanAtBoundaries(span, limit) {
    if (span.length <= limit) return [span];
    // 1. Ưu tiên tách theo ranh giới câu (kèm khoảng trắng/dấu đóng ngoặc phía sau để bảo toàn 100% chuỗi gốc)
    const sentTokens = span.match(/[^.!?…。！？]+(?:[.!?…。！？]+["”'’)\]}»」』》]*\s*|$)/g) || [span];
    if (sentTokens.length > 1) {
      const out = [];
      let buf = '';
      for (const s of sentTokens) {
        if ((buf + s).length <= limit) {
          buf += s;
        } else {
          if (buf) out.push(buf);
          if (s.length > limit) {
            out.push(..._splitLongSentenceAtWords(s, limit));
            buf = '';
          } else {
            buf = s;
          }
        }
      }
      if (buf) out.push(buf);
      return out;
    }
    return _splitLongSentenceAtWords(span, limit);
  }

  function _splitLongSentenceAtWords(sent, limit) {
    if (sent.length <= limit) return [sent];
    // 2. Câu siêu dài không có dấu chấm: tách tại ranh giới vế câu / khoảng trắng (KHÔNG cắt đôi từ!)
    const wordTokens = sent.match(/\S+\s*|\s+/g) || [sent];
    const out = [];
    let buf = '';
    for (const tok of wordTokens) {
      if ((buf + tok).length <= limit) {
        buf += tok;
      } else {
        if (buf) out.push(buf);
        if (tok.length > limit) {
          // 3. Trường hợp cực đoan (chuỗi CJK/URL liền không khoảng trắng): tách ưu tiên dấu phẩy CJK hoặc theo code-point an toàn UTF-16
          const cjkClauses = tok.match(/[^，、；：,;]+(?:[，、；：,;]+|$)/g) || [tok];
          if (cjkClauses.length > 1) {
            let cBuf = '';
            for (const cl of cjkClauses) {
              if ((cBuf + cl).length <= limit) cBuf += cl;
              else {
                if (cBuf) out.push(cBuf);
                if (cl.length > limit) {
                  const cps = Array.from(cl);
                  let sub = '';
                  for (const cp of cps) {
                    if ((sub + cp).length > limit && sub) { out.push(sub); sub = cp; }
                    else sub += cp;
                  }
                  cBuf = sub;
                } else {
                  cBuf = cl;
                }
              }
            }
            buf = cBuf;
          } else {
            const cps = Array.from(tok);
            let sub = '';
            for (const cp of cps) {
              if ((sub + cp).length > limit && sub) { out.push(sub); sub = cp; }
              else sub += cp;
            }
            buf = sub;
          }
        } else {
          buf = tok;
        }
      }
    }
    if (buf) out.push(buf);
    return out;
  }

  function splitTextIntoSafeChunks(text, maxLen = 3500) {
    const str = String(text ?? '');
    const safeMax = Math.max(32, Math.floor(Number(maxLen) || 3500));
    if (str.length <= safeMax) return [str];
    const paras = str.split(/(\n{1,})/);
    const chunks = [];
    let cur = '';
    for (const part of paras) {
      if (!part) continue;
      if ((cur + part).length <= safeMax) {
        cur += part;
      } else {
        if (cur) {
          chunks.push(cur);
          cur = '';
        }
        if (part.length > safeMax) {
          const subParts = _splitLongSpanAtBoundaries(part, safeMax);
          for (let i = 0; i < subParts.length - 1; i += 1) {
            chunks.push(subParts[i]);
          }
          cur = subParts[subParts.length - 1] || '';
        } else {
          cur = part;
        }
      }
    }
    if (cur) chunks.push(cur);
    return chunks.length ? chunks : [str];
  }

  async function translateChunkGoogleGtx(chunk, sl, tl, signal) {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&dt=t&dt=rm&dt=bd&q=${encodeURIComponent(chunk)}`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const segs = Array.isArray(data?.[0]) ? data[0] : [];
    const translated = segs
      .map((s) => (Array.isArray(s) && typeof s[0] === 'string' ? s[0] : ''))
      .join('');
    let romanization = '';
    const lastSeg = segs[segs.length - 1];
    if (Array.isArray(lastSeg)) {
      romanization = String(lastSeg[2] || lastSeg[3] || '').trim();
    }
    const dictEntries = [];
    if (Array.isArray(data?.[1])) {
      for (const grp of data[1].slice(0, 4)) {
        if (Array.isArray(grp) && grp[0] && Array.isArray(grp[1])) {
          dictEntries.push({ pos: String(grp[0]), terms: grp[1].slice(0, 6).map(String) });
        }
      }
    }
    const detectedLang = String(data?.[2] || sl || 'auto');
    if (!translated && chunk.trim()) throw new Error('Google GTX trả về rỗng');
    return { translated, romanization, dictEntries, detectedLang, engine: 'Google Translate (Free 0-Token)' };
  }

  async function translateChunkLingva(chunk, sl, tl, signal) {
    const safeSl = sl || 'auto';
    const url = `https://lingva.ml/api/v1/${encodeURIComponent(safeSl)}/${encodeURIComponent(tl)}/${encodeURIComponent(chunk.slice(0, 1500))}`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`Lingva HTTP ${res.status}`);
    const j = await res.json();
    if (!j?.translation) throw new Error('Lingva trả về rỗng');
    return {
      translated: String(j.translation),
      romanization: '',
      dictEntries: [],
      detectedLang: String(j.info?.detectedSource || safeSl),
      engine: 'Dịch nhanh tự động (Miễn phí)',
    };
  }

  async function translateChunkMyMemory(chunk, sl, tl, signal) {
    const pair = `${sl === 'auto' ? 'en' : sl}|${tl}`;
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk.slice(0, 480))}&langpair=${encodeURIComponent(pair)}`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
    const j = await res.json();
    const out = String(j?.responseData?.translatedText || '').trim();
    if (!out) throw new Error('MyMemory trả về rỗng');
    return {
      translated: out,
      romanization: '',
      dictEntries: [],
      detectedLang: sl,
      engine: 'Dịch nhanh dự phòng (Miễn phí)',
    };
  }

  async function translateInstantFree(text, { sl = 'auto', tl = 'en', signal = null } = {}) {
    const clean = String(text || '').trim();
    if (!clean) {
      return { translatedText: '', detectedLang: sl, romanization: '', dictEntries: [], engine: 'empty' };
    }
    if (sl !== 'auto' && sl === tl) {
      return { translatedText: clean, detectedLang: sl, romanization: '', dictEntries: [], engine: 'same-language' };
    }

    const chunks = splitTextIntoSafeChunks(clean, 3400);
    const outParts = [];
    let roman = '';
    let dictEntries = [];
    let detectedLang = sl;
    let engineUsed = '';

    for (let i = 0; i < chunks.length; i++) {
      const ch = chunks[i];
      let res = null;
      try {
        res = await translateChunkGoogleGtx(ch, sl, tl, signal);
      } catch (_e1) {
        try {
          res = await translateChunkLingva(ch, sl, tl, signal);
        } catch (_e2) {
          res = await translateChunkMyMemory(ch, sl, tl, signal);
        }
      }
      outParts.push(res.translated);
      if (i === 0) {
        roman = res.romanization || '';
        dictEntries = res.dictEntries || [];
        detectedLang = res.detectedLang || sl;
        engineUsed = res.engine || 'Free JS';
      }
    }

    return {
      translatedText: outParts.join(''),
      detectedLang,
      romanization: roman,
      dictEntries,
      engine: engineUsed,
    };
  }

  // --------------------------------------------------------------------------
  // 2. BỘ DỰNG KHUNG PROMPT DỊCH NÂNG CAO CHUẨN NGỮ CẢNH (CHO CẢ THỦ CÔNG & API)
  // --------------------------------------------------------------------------
  function buildAdvancedTranslationPrompt(opts = {}) {
    const srcLangObj = getLangMeta(opts.sourceLang || 'auto');
    const dstLangObj = getLangMeta(opts.targetLang || 'en');
    const relObj = RELATIONSHIP_OPTIONS.find((r) => r.id === opts.relationship) || RELATIONSHIP_OPTIONS[0];
    const toneObj = TONE_OPTIONS.find((t) => t.id === opts.tone) || TONE_OPTIONS[0];
    const regObj = REGION_OPTIONS.find((r) => r.id === opts.region) || REGION_OPTIONS[0];
    const outObj = OUTPUT_STYLE_OPTIONS.find((o) => o.id === opts.outputStyle) || OUTPUT_STYLE_OPTIONS[0];

    const srcText = String(opts.text || '').trim();
    const ctxText = String(opts.context || '').trim();
    const glossaryText = String(opts.glossary || '').trim();

    const outputRules =
      opts.outputStyle === 'clean_single'
        ? 'CHỈ TRẢ VỀ DUY NHẤT 01 BẢN DỊCH HOÀN HẢO NHẤT, tự nhiên như người bản xứ, KHÔNG thêm lời mở đầu hay giải thích rườm rà để tôi copy gửi ngay.'
        : opts.outputStyle === 'study_breakdown'
        ? [
            'Hãy trình bày theo đúng 4 mục rõ ràng:',
            '1. **Bản dịch tự nhiên nhất (Bám sát 100% ngữ cảnh & vai vế)**',
            '2. **Phiên âm / Cách đọc chuẩn** (IPA cho tiếng Anh, Pinyin cho tiếng Trung, Romaji/Hiragana cho tiếng Nhật, phiên âm Latin cho tiếng Hàn)',
            '3. **2 Phương án diễn đạt thay thế** (1 phương án nhẹ hơn/lịch sự hơn, 1 phương án mạnh hơn/thân mật hơn)',
            '4. **Giải thích sắc thái & Từ vựng đắt giá** (tại sao chọn từ đó trong ngữ cảnh này, tránh hiểu nhầm nghĩa đen).',
          ].join('\n')
        : [
            'Hãy trình bày theo đúng 3 mục gọn đẹp:',
            '1. **Bản dịch chuẩn ngữ cảnh nhất (Khuyên dùng)** — tự nhiên 100% như người bản xứ nói trong đúng tình huống này (kèm phiên âm đọc nhanh nếu đích là Trung/Nhật/Hàn).',
            '2. **2 Phương án thay thế theo sắc thái** (ghi rõ sắc thái từng phương án để tôi chọn).',
            '3. **Giải thích ngắn về sắc thái & bẫy dịch nghĩa đen** (1–3 gạch đầu dòng ngắn giải thích tại sao không nên dịch máy móc theo nghĩa đen trong ngữ cảnh này).',
          ].join('\n');

    return [
      'BẠN LÀ CHUYÊN GIA DỊCH THUẬT & BẢN ĐỊA HÓA ĐA NGÔN NGỮ HÀNG ĐẦU (CONTEXT-AWARE NATIVE TRANSLATOR).',
      'NGUYÊN TẮC TỐI THƯỢNG: TUYỆT ĐỐI KHÔNG dịch máy móc từng chữ theo nghĩa đen (word-by-word)! Bạn PHẢI bám sát 100% NGỮ CẢNH, MỐI QUAN HỆ XƯNG HÔ/KÍNH NGỮ, SẮC THÁI CẢM XÚC và VĂN HÓA BẢN XỨ dưới đây để câu dịch nghe tự nhiên y như người bản xứ thực sự nói hoặc viết.',
      '',
      '=== THÔNG SỐ DỊCH THUẬT DO NGƯỜI DÙNG CHỈ ĐỊNH ===',
      `- Ngôn ngữ gốc: ${srcLangObj.name}`,
      `- Ngôn ngữ đích: ${dstLangObj.name}`,
      `- Ngữ cảnh & Tình huống cụ thể: ${ctxText || '(Người dùng chưa ghi ngữ cảnh riêng — hãy suy luận tình huống tự nhiên hợp lý nhất và ghi chú ngắn nếu câu có thể hiểu theo nhiều nghĩa)'}`,
      `- Mối quan hệ & Vai vế / Kính ngữ: ${relObj.label}`,
      `- Sắc thái & Văn phong mong muốn: ${toneObj.label}`,
      `- Biến thể vùng miền / Khẩu ngữ: ${regObj.label}`,
      glossaryText ? `- Từ giữ nguyên / Quy ước dịch bắt buộc: ${glossaryText}` : '',
      '',
      '=== NỘI DUNG CẦN DỊCH ===',
      '"""',
      srcText || '(Hãy điền nội dung bạn muốn dịch ở Bước 1)',
      '"""',
      '',
      '=== YÊU CẦU ĐẦU RA ===',
      outputRules,
    ]
      .filter(Boolean)
      .join('\n');
  }

  // --------------------------------------------------------------------------
  // 3. CONTROLLER GIAO DIỆN MOD 53 (3 TAB: DỊCH NHANH · THỦ CÔNG · API TỰ ĐỘNG)
  // --------------------------------------------------------------------------
  class SmartTranslatorController {
    constructor() {
      this.activeMode = 'instant'; // 'instant' | 'manual_ai' | 'auto_api'
      this.sourceLang = 'auto';
      this.targetLang = 'en';
      this.sourceText = '';
      this.translatedText = '';
      this.detectedLang = '';
      this.romanization = '';
      this.dictEntries = [];
      this.lastEngine = '';
      this.autoTranslateOnType = false;
      this.debounceTimer = null;

      // Dữ liệu Bước 1 dùng chung cho cả Dịch Nâng Cao Thủ Công & Dịch Nâng Cao API Tự Động
      this.advContext = '';
      this.advRelationship = 'auto';
      this.advTone = 'natural_native';
      this.advRegion = 'standard';
      this.advGlossary = '';
      this.advOutputStyle = 'rich_options';
      this.advManualPastedResult = '';
      this.advAutoApiResult = '';
      this.showPromptPreview = false;

      this.history = this.loadHistory();
      this._initialized = false;
    }

    loadHistory() {
      try {
        const raw = global.localStorage?.getItem(HISTORY_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
      } catch (_e) {
        return [];
      }
    }

    saveHistoryEntry(entry) {
      if (!entry?.src || !entry?.dst) return;
      const item = {
        id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        sl: entry.sl || 'auto',
        tl: entry.tl || 'en',
        src: String(entry.src).slice(0, 500),
        dst: String(entry.dst).slice(0, 1200),
        mode: entry.mode || 'instant',
        context: String(entry.context || '').slice(0, 200),
        starred: false,
        ts: Date.now(),
      };
      this.history = [item, ...this.history.filter((h) => !(h.src === item.src && h.tl === item.tl))].slice(0, 30);
      try {
        global.localStorage?.setItem(HISTORY_KEY, JSON.stringify(this.history));
      } catch (_e) {}
    }

    toast(msg, tone = 'info', ms = 3000) {
      if (NS.utils?.showToast) NS.utils.showToast(msg, tone, ms);
    }

    speakText(text, langCode) {
      const clean = String(text || '').trim();
      if (!clean) return this.toast('Chưa có văn bản để đọc phát âm.', 'warning', 2200);
      const resolved6 = langCode === 'auto' ? (this.detectedLang || 'en') : langCode;
      const bcp = getLangMeta(resolved6).bcp47 || 'en-US';
      // v212: Fix bug truyền nhầm object vào langCode & nối thẳng vào NS.voiceControlHub để có đủ Giọng AI / Nghe từ đầu / Chọn vị trí!
      if (NS.voiceControlHub?.openSessionAndPlay && clean.length >= 20) {
        NS.voiceControlHub.openSessionAndPlay(clean, {
          lang: resolved6,
          voiceMode: NS.giongDang?.isDefaultAppVoiceEnabled?.() ? 'giongdang' : 'system_ai',
          sourceId: 'mod53_translator',
          sourceLabel: 'Dịch Thuật Thông Minh',
        });
        return;
      }
      if (NS.neuralVoice?.speakText) {
        NS.neuralVoice.speakText(clean, bcp, { forceAi: true });
      } else if (global.speechSynthesis) {
        try {
          global.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(clean.slice(0, 600));
          u.lang = bcp;
          global.speechSynthesis.speak(u);
        } catch (_eSp) {}
      }
    }

    swapLanguages() {
      if (this.sourceLang === 'auto') {
        const nextSrc = this.targetLang;
        this.targetLang = this.detectedLang && this.detectedLang !== nextSrc ? this.detectedLang : (nextSrc === 'vi' ? 'en' : 'vi');
        this.sourceLang = nextSrc;
      } else {
        const tmp = this.sourceLang;
        this.sourceLang = this.targetLang;
        this.targetLang = tmp;
      }
      if (this.translatedText && this.activeMode === 'instant') {
        const oldSrc = this.sourceText;
        this.sourceText = this.translatedText;
        this.translatedText = oldSrc;
      }
      this.renderBody();
    }

    open(initialMode = 'instant') {
      if (initialMode) this.activeMode = initialMode;
      let modal = document.getElementById('modal-mod53-smart-translator');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-mod53-smart-translator';
        modal.className = 'fixed inset-0 z-[2147483120] bg-zinc-950/92 backdrop-blur-lg flex items-center justify-center p-0 sm:p-3 overflow-hidden text-zinc-100';
        modal.style.cssText = 'position:fixed;inset:0;width:100%;max-width:100vw;height:100dvh;align-items:center;justify-content:center;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('data-at-id', 'mod53-smart-translator');
        modal.innerHTML = `
          <div class="w-full max-w-[1260px] h-[100dvh] sm:h-[92dvh] mx-auto rounded-none sm:rounded-2xl border-0 sm:border border-sky-500/45 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden">
            <!-- Header căn giữa đối xứng 3 cột kèm nút Đóng luôn hiển thị -->
            <div class="bns-modal-header-bar relative z-20 px-3 sm:px-5 py-2.5 border-b border-zinc-800 bg-gradient-to-r from-sky-950/85 via-zinc-900 to-indigo-950/85 shrink-0">
              <div aria-hidden="true"></div>
              <div class="min-w-0 text-center">
                <h2 class="text-sm sm:text-base font-bold text-sky-200 text-center">Dịch Ngôn Ngữ Thông Minh</h2>
              </div>
              <div class="flex items-center justify-end">
                <button type="button" id="btn-mod53-close-studio" data-at-id="mod53-studio-close" data-at-expect="closes:#modal-mod53-smart-translator" aria-label="Đóng trình dịch ngôn ngữ" class="px-3.5 py-2 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap inline-flex items-center justify-center text-center">✕ Đóng</button>
              </div>
            </div>

            <!-- Thanh chọn Chế độ dịch căn giữa, nút lớn min-h-[48px], 0 emoji -->
            <div id="mod53-mode-bar" class="relative z-20 px-3 sm:px-5 py-2.5 border-b border-zinc-800 bg-zinc-900/95 flex flex-wrap sm:grid sm:grid-cols-2 items-center justify-center gap-2 shrink-0">
              <button type="button" data-tr-mode="instant" data-at-id="mod53-mode-instant" class="mod53-mode-btn w-full px-4 py-2.5 min-h-[48px] rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition inline-flex items-center justify-center text-center">
                Dịch Nhanh Miễn Phí (Kiểu Google Dịch)
              </button>
              <button type="button" data-tr-mode="manual_ai" data-at-id="mod53-mode-manual" data-ai-prompt-cta="true" class="mod53-mode-btn w-full px-4 py-2.5 min-h-[48px] rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition inline-flex items-center justify-center text-center">
                Dịch Sát Ngữ Cảnh Với Gemini · Miễn Phí (Khuyên dùng)
              </button>
            </div>

            <!-- Thân nội dung cuộn dọc mượt -->
            <div id="mod53-studio-body" class="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 bg-zinc-950" style="-webkit-overflow-scrolling:touch;"></div>
          </div>
        `;
        document.body.appendChild(modal);

        const close = () => {
          modal.classList.add('hidden');
          modal.style.display = 'none';
        };
        modal.querySelector('#btn-mod53-close-studio')?.addEventListener('click', close);
        modal.querySelectorAll('[data-tr-mode]').forEach((btn) => {
          btn.addEventListener('click', () => {
            this.syncInputsFromDom();
            this.activeMode = btn.getAttribute('data-tr-mode') || 'instant';
            this.renderBody();
          });
        });
        document.addEventListener('keydown', (ev) => {
          if (ev.key === 'Escape' && !modal.classList.contains('hidden') && modal.style.display !== 'none') {
            close();
          }
        });
      }

      modal.classList.remove('hidden');
      modal.style.display = 'flex';
      this.renderBody();
    }

    close() {
      const modal = document.getElementById('modal-mod53-smart-translator');
      if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
      }
    }

    syncInputsFromDom() {
      const body = document.getElementById('mod53-studio-body');
      if (!body) return;
      const srcEl = body.querySelector('#mod53-src-text') || body.querySelector('#mod53-adv-src-text');
      if (srcEl) this.sourceText = srcEl.value || '';
      const ctxEl = body.querySelector('#mod53-adv-context');
      if (ctxEl) this.advContext = ctxEl.value || '';
      const glosEl = body.querySelector('#mod53-adv-glossary');
      if (glosEl) this.advGlossary = glosEl.value || '';
    }

    updateModeBarStyles() {
      const modal = document.getElementById('modal-mod53-smart-translator');
      if (!modal) return;
      modal.querySelectorAll('.mod53-mode-btn').forEach((b) => {
        const m = b.getAttribute('data-tr-mode');
        const active = m === this.activeMode;
        const activeTone =
          m === 'instant'
            ? 'bg-sky-600/30 border border-sky-400 text-sky-100 shadow'
            : m === 'manual_ai'
            ? 'bg-emerald-600/30 border border-emerald-400 text-emerald-100 shadow'
            : 'bg-violet-600/30 border border-violet-400 text-violet-100 shadow';
        b.className = `mod53-mode-btn w-full px-4 py-2.5 min-h-[48px] rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition inline-flex items-center justify-center text-center ${
          active ? activeTone : 'bg-zinc-950/75 border border-zinc-800 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70'
        }`;
      });
    }

    renderLangOptionsHtml(selectedCode, includeAuto) {
      return LANGUAGES.filter((l) => includeAuto || l.code !== 'auto')
        .map((l) => `<option value="${escHtml(l.code)}" ${selectedCode === l.code ? 'selected' : ''}>${escHtml(l.name)}</option>`)
        .join('');
    }

    renderBody() {
      this.updateModeBarStyles();
      const body = document.getElementById('mod53-studio-body');
      if (!body) return;
      if (this.activeMode === 'instant') this.renderInstantMode(body);
      else this.renderAdvancedMode(body, false);
      try {
        NS.i18n?.translateElement?.(document.getElementById('modal-mod53-smart-translator'));
      } catch (_e) {}
    }

    // ------------------------------------------------------------------------
    // CHẾ ĐỘ 1: DỊCH NHANH 0-TOKEN (100% JS FETCH KIỂU GOOGLE DỊCH)
    // ------------------------------------------------------------------------
    renderInstantMode(body) {
      const quickLangs = LANGUAGES.filter((l) => l.quick);
      const detMeta = this.detectedLang ? getLangMeta(this.detectedLang) : null;

      body.innerHTML = `
        <div class="max-w-5xl mx-auto space-y-4">
          <!-- Thanh chọn ngôn ngữ + Đổi chiều -->
          <div class="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-3 flex flex-wrap items-center gap-2">
            <select id="mod53-sel-src" aria-label="Ngôn ngữ gốc" class="flex-1 min-w-[150px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs sm:text-sm font-bold text-zinc-100">
              ${this.renderLangOptionsHtml(this.sourceLang, true)}
            </select>
            <button type="button" id="btn-mod53-swap" title="Đổi chiều ngôn ngữ" class="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-sky-600 text-zinc-100 text-sm font-bold cursor-pointer shrink-0">⇄</button>
            <select id="mod53-sel-dst" aria-label="Ngôn ngữ đích" class="flex-1 min-w-[150px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs sm:text-sm font-bold text-emerald-200">
              ${this.renderLangOptionsHtml(this.targetLang, false)}
            </select>
          </div>

          <!-- Chọn nhanh 6 thứ tiếng đích -->
          <div class="flex items-center gap-1.5 flex-wrap text-[11px]">
            <span class="text-zinc-400 font-bold">Đích nhanh:</span>
            ${quickLangs.filter((l) => l.code !== 'auto').map((l) => `
              <button type="button" data-quick-dst="${escHtml(l.code)}" class="px-2.5 py-1 rounded-full border font-bold cursor-pointer transition ${
                this.targetLang === l.code
                  ? 'bg-sky-600 border-sky-400 text-white'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800'
              }">${escHtml(l.short)}</button>
            `).join('')}
            <label class="ml-auto inline-flex items-center gap-1.5 text-zinc-300 cursor-pointer">
              <input id="chk-mod53-auto-type" type="checkbox" ${this.autoTranslateOnType ? 'checked' : ''} class="accent-sky-400" />
              <span>Tự dịch khi gõ</span>
            </label>
          </div>

          <!-- Hai khung song song (Gốc | Đích) -->
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            <div class="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3.5 flex flex-col gap-2.5">
              <div class="flex items-center justify-between gap-2 text-xs">
                <span class="font-bold text-zinc-200">Văn bản cần dịch ${detMeta && this.sourceLang === 'auto' ? `<span class="text-sky-300">· Nhận diện: ${escHtml(detMeta.short)}</span>` : ''}</span>
                <div class="flex items-center gap-1">
                  <button type="button" id="btn-mod53-paste-src" class="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-bold cursor-pointer">Dán</button>
                  <button type="button" id="btn-mod53-speak-src" class="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-sky-600 text-[11px] font-bold cursor-pointer">Nghe</button>
                  <button type="button" id="btn-mod53-clear-src" class="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-rose-600 text-[11px] font-bold cursor-pointer">✕</button>
                </div>
              </div>
              <textarea id="mod53-src-text" data-preserve-glyphs="true" rows="8" placeholder="Nhập hoặc dán từ, câu, đoạn văn bản muốn dịch..." class="w-full p-3 rounded-xl bg-zinc-950 border border-zinc-700 focus:border-sky-400 text-sm text-zinc-100 leading-relaxed outline-none resize-y">${escHtml(this.sourceText)}</textarea>
              <div class="flex items-center justify-between gap-2">
                <span id="mod53-char-count" class="text-[11px] text-zinc-400">${this.sourceText.length} ký tự</span>
                <button type="button" id="btn-mod53-run-instant" data-at-id="mod53-run-instant" class="px-5 py-2.5 min-h-[48px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-bold cursor-pointer shadow-lg inline-flex items-center justify-center text-center">Dịch ngay (0-Token)</button>
              </div>
            </div>

            <div class="rounded-2xl border border-emerald-500/35 bg-zinc-900/80 p-3.5 flex flex-col gap-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span class="font-bold text-emerald-300">Kết quả dịch ${this.lastEngine ? `<span class="text-[10.5px] font-normal text-zinc-400">(${escHtml(this.lastEngine)})</span>` : ''}</span>
                <div class="flex flex-wrap items-center gap-1">
                  <button type="button" id="btn-mod53-oss-phonetics" class="px-2.5 py-1 rounded-lg border text-[10.5px] font-bold cursor-pointer ${NS.ossCluster6?.isAnyCjkPhoneticInstalled?.() ? 'bg-emerald-950/70 border-emerald-500/45 text-emerald-200' : 'bg-indigo-600 hover:bg-indigo-500 border-indigo-400/50 text-white'}">${NS.ossCluster6?.isAnyCjkPhoneticInstalled?.() ? 'Đã bật phiên âm' : 'Phiên âm Nhật/Trung/Hàn'}</button>
                  <button type="button" id="btn-mod53-speak-dst" class="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-emerald-600 text-[11px] font-bold cursor-pointer">Nghe phát âm</button>
                  <button type="button" id="btn-mod53-copy-dst" class="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold cursor-pointer">Chép</button>
                </div>
              </div>
              <textarea id="mod53-dst-text" data-preserve-glyphs="true" rows="8" readonly placeholder="Bản dịch sẽ hiển thị tức thì tại đây..." class="w-full p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-emerald-100 leading-relaxed resize-y">${escHtml(this.translatedText)}</textarea>
              ${(() => {
                const ossPhon = this.translatedText ? (NS.ossCluster6?.getOfflinePhonetic?.(this.targetLang, this.translatedText) || '') : '';
                const combined = [this.romanization, ossPhon].filter(Boolean).join(' · ');
                return combined ? `<div data-preserve-glyphs="true" class="px-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-amber-200 font-mono">Phiên âm: ${escHtml(combined)}</div>` : '';
              })()}
              ${this.dictEntries.length ? `
                <div data-preserve-glyphs="true" class="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1 text-[11.5px]">
                  <div class="font-bold text-sky-300">Nghĩa từ điển tham khảo:</div>
                  ${this.dictEntries.map((de) => `<div><span class="text-amber-300 font-bold">${escHtml(de.pos)}:</span> <span class="text-zinc-200">${escHtml(de.terms.join(', '))}</span></div>`).join('')}
                </div>
              ` : ''}
            </div>
          </div>

          <!-- Nút chuyển nhanh sang Dịch Sát Ngữ Cảnh Miễn Phí (v207: gỡ bỏ nút Tự động API) -->
          <div class="rounded-2xl border border-amber-400/40 bg-gradient-to-r from-emerald-950/45 via-zinc-900 to-sky-950/45 p-3.5 space-y-2 text-center">
            <div class="text-xs font-bold text-amber-200 text-center">Cần dịch sát ngữ cảnh, sắc thái trêu đùa / kính ngữ / văn học mà Google Dịch dễ dịch sai nghĩa đen?</div>
            <button type="button" id="btn-mod53-jump-manual" data-ai-prompt-cta="true" class="w-full py-3 px-4 min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold cursor-pointer shadow inline-flex items-center justify-center text-center">
              Dịch Sát Ngữ Cảnh Với Gemini (Miễn phí · Copy sẵn câu lệnh &amp; Mở Gemini)
            </button>
          </div>

          <!-- Lịch sử dịch gần đây -->
          ${this.history.length ? `
            <div class="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3.5 space-y-2">
              <div class="flex items-center justify-between gap-2 text-xs">
                <span class="font-bold text-zinc-300">Lịch sử dịch gần đây (${this.history.length})</span>
                <button type="button" id="btn-mod53-clear-hist" class="text-[11px] text-rose-300 hover:underline cursor-pointer">Xóa lịch sử</button>
              </div>
              <div data-preserve-glyphs="true" class="max-h-44 overflow-y-auto space-y-1.5">
                ${this.history.slice(0, 10).map((h) => `
                  <button type="button" data-hist-id="${escHtml(h.id)}" class="w-full text-left p-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800/80 border border-zinc-800 flex items-center justify-between gap-2 cursor-pointer transition">
                    <div class="min-w-0 flex-1">
                      <div class="text-xs font-bold text-zinc-200 truncate">${escHtml(h.src)}</div>
                      <div class="text-[11px] text-emerald-300 truncate mt-0.5">→ ${escHtml(h.dst)}</div>
                    </div>
                    <span class="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[10px] font-bold text-sky-300 shrink-0">${escHtml(getLangMeta(h.sl).short)} → ${escHtml(getLangMeta(h.tl).short)}</span>
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `;

      const runInstant = async () => {
        const srcEl = body.querySelector('#mod53-src-text');
        this.sourceText = srcEl?.value || '';
        if (!this.sourceText.trim()) {
          this.toast('Vui lòng nhập nội dung cần dịch trước!', 'warning', 2200);
          return;
        }
        const btn = body.querySelector('#btn-mod53-run-instant');
        if (btn) { btn.disabled = true; btn.textContent = 'Đang dịch...'; }
        try {
          const res = await translateInstantFree(this.sourceText, { sl: this.sourceLang, tl: this.targetLang });
          this.translatedText = res.translatedText;
          this.detectedLang = res.detectedLang;
          this.romanization = res.romanization;
          this.dictEntries = res.dictEntries || [];
          this.lastEngine = res.engine;
          this.saveHistoryEntry({ sl: res.detectedLang || this.sourceLang, tl: this.targetLang, src: this.sourceText, dst: this.translatedText, mode: 'instant' });
          this.renderInstantMode(body);
          try { NS.i18n?.translateElement?.(body); } catch (_e) {}
        } catch (err) {
          this.toast(`Lỗi dịch nhanh: ${err?.message || err}`, 'error', 3800);
          if (btn) { btn.disabled = false; btn.textContent = 'Dịch ngay (Miễn phí)'; }
        }
      };

      body.querySelector('#mod53-sel-src')?.addEventListener('change', (ev) => { this.sourceLang = ev.target.value; });
      body.querySelector('#mod53-sel-dst')?.addEventListener('change', (ev) => {
        this.targetLang = ev.target.value;
        if (this.sourceText.trim()) runInstant();
      });
      body.querySelector('#btn-mod53-swap')?.addEventListener('click', () => this.swapLanguages());
      body.querySelectorAll('[data-quick-dst]').forEach((b) => {
        b.addEventListener('click', () => {
          this.syncInputsFromDom();
          this.targetLang = b.getAttribute('data-quick-dst');
          this.renderInstantMode(body);
          if (this.sourceText.trim()) runInstant();
        });
      });
      body.querySelector('#chk-mod53-auto-type')?.addEventListener('change', (ev) => {
        this.autoTranslateOnType = Boolean(ev.target.checked);
      });
      body.querySelector('#mod53-src-text')?.addEventListener('input', (ev) => {
        this.sourceText = ev.target.value || '';
        const cc = body.querySelector('#mod53-char-count');
        if (cc) cc.textContent = `${this.sourceText.length} ký tự`;
        if (this.autoTranslateOnType) {
          clearTimeout(this.debounceTimer);
          this.debounceTimer = setTimeout(() => {
            if (this.sourceText.trim()) runInstant();
          }, 650);
        }
      });
      body.querySelector('#btn-mod53-run-instant')?.addEventListener('click', runInstant);
      body.querySelector('#btn-mod53-clear-src')?.addEventListener('click', () => {
        this.sourceText = '';
        this.translatedText = '';
        this.romanization = '';
        this.dictEntries = [];
        this.renderInstantMode(body);
      });
      body.querySelector('#btn-mod53-paste-src')?.addEventListener('click', async () => {
        try {
          const clip = await global.navigator?.clipboard?.readText?.();
          if (clip) {
            this.sourceText = clip;
            this.renderInstantMode(body);
          }
        } catch (_e) {
          body.querySelector('#mod53-src-text')?.focus();
        }
      });
      body.querySelector('#btn-mod53-speak-src')?.addEventListener('click', () => this.speakText(body.querySelector('#mod53-src-text')?.value, this.sourceLang));
      body.querySelector('#btn-mod53-oss-phonetics')?.addEventListener('click', async () => {
        if (NS.ossCluster6?.isAnyCjkPhoneticInstalled?.()) {
          await NS.ossCluster6.ensureLangPhoneticsLoaded();
          NS.ossHub?.showCornerIntegrationPopup?.('wanakana');
          this.renderInstantMode(body);
        } else {
          await NS.ossCluster6?.promptLangPhoneticsUpgrade?.(() => this.renderInstantMode(body));
        }
      });
      body.querySelector('#btn-mod53-speak-dst')?.addEventListener('click', () => this.speakText(this.translatedText, this.targetLang));
      body.querySelector('#btn-mod53-copy-dst')?.addEventListener('click', () => {
        global.navigator?.clipboard?.writeText?.(this.translatedText || '');
        this.toast('Đã sao chép bản dịch!', 'success', 2000);
      });
      body.querySelector('#btn-mod53-jump-manual')?.addEventListener('click', () => {
        this.syncInputsFromDom();
        this.activeMode = 'manual_ai';
        this.renderBody();
      });
      body.querySelector('#btn-mod53-clear-hist')?.addEventListener('click', () => {
        this.history = [];
        try { global.localStorage?.removeItem(HISTORY_KEY); } catch (_e) {}
        this.renderInstantMode(body);
      });
      body.querySelectorAll('[data-hist-id]').forEach((b) => {
        b.addEventListener('click', () => {
          const hit = this.history.find((h) => h.id === b.getAttribute('data-hist-id'));
          if (!hit) return;
          this.sourceLang = hit.sl || 'auto';
          this.targetLang = hit.tl || 'en';
          this.sourceText = hit.src;
          this.translatedText = hit.dst;
          this.renderInstantMode(body);
        });
      });
    }

    // ------------------------------------------------------------------------
    // CHẾ ĐỘ 2 & 3: DỊCH NÂNG CAO CHUẨN NGỮ CẢNH (PROMPT THỦ CÔNG HOẶC API 1 CHẠM)
    // ------------------------------------------------------------------------
    renderAdvancedMode(body, isAutoApi) {
      const gBridge = global.NoirGeminiBridge || NS.geminiBridge;
      const hasKey = Boolean(gBridge?.hasApiKey?.());

      const getCurrentFullPrompt = () =>
        buildAdvancedTranslationPrompt({
          sourceLang: this.sourceLang,
          targetLang: this.targetLang,
          text: this.sourceText,
          context: this.advContext,
          relationship: this.advRelationship,
          tone: this.advTone,
          region: this.advRegion,
          glossary: this.advGlossary,
          outputStyle: this.advOutputStyle,
        });

      body.innerHTML = `
        <div class="max-w-4xl mx-auto space-y-4 pb-6">
          <!-- BƯỚC 1: FORM NGỮ CẢNH & THÔNG SỐ DỊCH CHUẨN XÁC -->
          <div class="rounded-2xl border ${isAutoApi ? 'border-violet-500/45 bg-violet-950/15' : 'border-emerald-500/45 bg-emerald-950/15'} p-4 space-y-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2.5">
              <div class="text-sm font-bold ${isAutoApi ? 'text-violet-200' : 'text-emerald-200'}">
                Bước 1: Chọn ngôn ngữ, nội dung cần dịch &amp; mô tả ngữ cảnh chuẩn xác
              </div>
              ${isAutoApi ? `
                <button type="button" id="btn-mod53-api-key-pill" class="px-3 py-1 rounded-xl border text-[11px] font-bold cursor-pointer ${hasKey ? 'border-emerald-400/60 bg-emerald-950/50 text-emerald-200' : 'border-amber-400/60 bg-amber-950/50 text-amber-200'}">
                  ${hasKey ? 'Đã kết nối Gemini (Đổi mã)' : 'Nhập mã kết nối Gemini'}
                </button>
              ` : '<span class="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[10.5px] font-bold">Miễn phí hoàn toàn · Khuyên dùng</span>'}
            </div>

            <!-- Chọn Ngôn ngữ gốc & đích -->
            <div class="flex flex-wrap items-center gap-2">
              <div class="flex-1 min-w-[150px] space-y-1">
                <label for="mod53-adv-src-lang" class="text-[11px] font-bold text-zinc-300 block">Ngôn ngữ gốc:</label>
                <select id="mod53-adv-src-lang" class="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-bold text-zinc-100">
                  ${this.renderLangOptionsHtml(this.sourceLang, true)}
                </select>
              </div>
              <button type="button" id="btn-mod53-adv-swap" title="Đổi chiều ngôn ngữ" class="mt-4 px-3 py-2 rounded-xl bg-zinc-800 hover:bg-sky-600 text-sm font-bold cursor-pointer shrink-0">⇄</button>
              <div class="flex-1 min-w-[150px] space-y-1">
                <label for="mod53-adv-dst-lang" class="text-[11px] font-bold text-emerald-300 block">Ngôn ngữ đích:</label>
                <select id="mod53-adv-dst-lang" class="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-bold text-emerald-200">
                  ${this.renderLangOptionsHtml(this.targetLang, false)}
                </select>
              </div>
            </div>

            <!-- Nội dung cần dịch -->
            <div class="space-y-1">
              <label for="mod53-adv-src-text" class="text-xs font-bold text-zinc-200 block">Từ, câu hoặc đoạn văn cần dịch:</label>
              <textarea id="mod53-adv-src-text" data-preserve-glyphs="true" rows="4" placeholder="VD: Tôi muốn đánh bạn quá! (hoặc dán đoạn hội thoại / đoạn truyện / email cần dịch...)" class="w-full p-3 rounded-xl bg-zinc-950 border border-zinc-700 focus:border-emerald-400 text-xs sm:text-sm text-zinc-100 leading-relaxed outline-none">${escHtml(this.sourceText)}</textarea>
            </div>

            <!-- Ô NGỮ CẢNH + GỢI Ý NHẬP NGỮ CẢNH CHI TIẾT -->
            <div class="rounded-xl border border-amber-400/45 bg-amber-950/20 p-3 space-y-2">
              <label for="mod53-adv-context" class="text-xs font-bold text-amber-200 block">Ngữ cảnh &amp; Tình huống thực tế (Giúp AI dịch sát nghĩa 100%, không hiểu nhầm nghĩa đen):</label>
              <div class="text-[11px] text-amber-100/90 leading-relaxed">
                <b>Gợi ý cách ghi ngữ cảnh chuẩn:</b> Hãy ghi ngắn <i>Ai đang nói với ai? Đang đùa hay nói thật? Cảm xúc ra sao?</i> — Ví dụ câu <b>"Tôi muốn đánh bạn quá!"</b>: nếu ghi <i>"Bạn thân đang trêu đùa nhau cười vui"</i> sẽ dịch rất tự nhiên kiểu thân mật, khác hoàn toàn với <i>"Đang cãi nhau tức giận thật"</i>!
              </div>
              <div class="flex flex-wrap gap-1.5">
                ${CONTEXT_PRESETS.map((cp) => `
                  <button type="button" data-ctx-preset="${cp.id}" class="px-2.5 py-1 rounded-full bg-zinc-900 hover:bg-amber-600/40 border border-amber-400/45 text-[11px] font-bold text-amber-100 cursor-pointer transition">${escHtml(cp.label)}</button>
                `).join('')}
              </div>
              <textarea id="mod53-adv-context" data-preserve-glyphs="true" rows="2" placeholder="Nhập ngữ cảnh cụ thể của bạn tại đây (hoặc bấm 1 gợi ý nhanh bên trên rồi chỉnh thêm)..." class="w-full p-2.5 rounded-xl bg-zinc-950 border border-amber-400/40 text-xs text-zinc-100 outline-none">${escHtml(this.advContext)}</textarea>
            </div>

            <!-- 5 THÔNG SỐ BỔ SUNG CHUYÊN SÂU ĐỂ DỊCH CHUẨN BẢN XỨ -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <label class="space-y-1 block">
                <span class="font-bold text-sky-200">Mối quan hệ &amp; Vai vế (Xưng hô / Kính ngữ):</span>
                <select id="mod53-adv-rel" class="w-full px-2.5 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-100">
                  ${RELATIONSHIP_OPTIONS.map((o) => `<option value="${o.id}" ${this.advRelationship === o.id ? 'selected' : ''}>${escHtml(o.label)}</option>`).join('')}
                </select>
              </label>
              <label class="space-y-1 block">
                <span class="font-bold text-sky-200">Sắc thái &amp; Văn phong:</span>
                <select id="mod53-adv-tone" class="w-full px-2.5 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-100">
                  ${TONE_OPTIONS.map((o) => `<option value="${o.id}" ${this.advTone === o.id ? 'selected' : ''}>${escHtml(o.label)}</option>`).join('')}
                </select>
              </label>
              <label class="space-y-1 block">
                <span class="font-bold text-sky-200">Biến thể vùng miền / Khẩu ngữ:</span>
                <select id="mod53-adv-region" class="w-full px-2.5 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-100">
                  ${REGION_OPTIONS.map((o) => `<option value="${o.id}" ${this.advRegion === o.id ? 'selected' : ''}>${escHtml(o.label)}</option>`).join('')}
                </select>
              </label>
              <label class="space-y-1 block">
                <span class="font-bold text-sky-200">Định dạng kết quả đầu ra:</span>
                <select id="mod53-adv-outstyle" class="w-full px-2.5 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-100">
                  ${OUTPUT_STYLE_OPTIONS.map((o) => `<option value="${o.id}" ${this.advOutputStyle === o.id ? 'selected' : ''}>${escHtml(o.label)}</option>`).join('')}
                </select>
              </label>
            </div>

            <label class="block space-y-1 text-xs">
              <span class="font-bold text-zinc-300">Từ giữ nguyên / Tên riêng / Quy ước dịch bắt buộc (tùy chọn):</span>
              <input id="mod53-adv-glossary" data-preserve-glyphs="true" type="text" value="${escHtml(this.advGlossary)}" placeholder="VD: Giữ nguyên tên 'Lệ Băng', không dịch 'KPI', dịch 'đại ca' theo kiểu thân thiết..." class="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-100" />
            </label>
          </div>

          <!-- BƯỚC 2: THỰC HIỆN (THỦ CÔNG COPY & MỞ GEMINI HOẶC TỰ ĐỘNG 1 CHẠM API) -->
          ${!isAutoApi ? `
            <div class="rounded-2xl border border-sky-400/50 bg-sky-950/20 p-4 space-y-3">
              <div class="text-sm font-bold text-sky-200 text-center">
                Bước 2: Chép câu lệnh đã chuẩn bị sẵn (Văn bản + Ngôn ngữ + Ngữ cảnh) và mở thẳng sang Gemini (Miễn phí)
              </div>
              <button type="button" id="btn-mod53-copy-and-open-gemini" data-ai-prompt-cta="true" data-at-id="mod53-copy-open-gemini" class="w-full py-3.5 px-5 min-h-[48px] rounded-2xl bg-gradient-to-r from-sky-600 via-indigo-600 to-violet-600 hover:from-sky-500 hover:to-violet-500 text-white text-sm font-bold cursor-pointer shadow-xl transition inline-flex items-center justify-center text-center">
                Copy sẵn toàn bộ khung câu lệnh &amp; Điều hướng sang Gemini ngay
              </button>
              <div class="flex flex-wrap items-center justify-center gap-2">
                <button type="button" id="btn-mod53-toggle-prompt-pv" class="px-3.5 py-2 min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 text-xs font-bold cursor-pointer inline-flex items-center justify-center text-center">
                  ${this.showPromptPreview ? 'Ẩn khung câu lệnh' : 'Xem khung câu lệnh đầy đủ sẽ gửi'}
                </button>
                <button type="button" id="btn-mod53-copy-only" data-ai-prompt-cta="true" class="px-3.5 py-2 min-h-[44px] rounded-xl border border-emerald-500/45 bg-emerald-950/40 hover:bg-emerald-800/50 text-emerald-200 text-xs font-bold cursor-pointer inline-flex items-center justify-center text-center">
                  Chỉ chép câu lệnh AI
                </button>
              </div>
              <textarea id="mod53-prompt-preview-ta" data-preserve-glyphs="true" readonly rows="9" class="${this.showPromptPreview ? '' : 'hidden'} w-full p-3 rounded-xl bg-zinc-950 border border-zinc-700 text-[11.5px] font-mono text-emerald-200 leading-relaxed">${escHtml(getCurrentFullPrompt())}</textarea>
            </div>

            <!-- Khung dán kết quả từ Gemini về để lưu & đọc phát âm AI -->
            <div class="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4 space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs font-bold text-emerald-300">Bước 3 (Tùy chọn): Dán kết quả từ Gemini vào đây để lưu lịch sử &amp; nghe phát âm AI 6 ngôn ngữ</span>
                <div class="flex flex-wrap gap-1.5">
                  <button type="button" id="btn-mod53-paste-res" class="px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-[11px] font-bold cursor-pointer">Dán từ Clipboard</button>
                  <button type="button" id="btn-mod53-speak-manual-res" class="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-emerald-600 text-zinc-100 text-[11px] font-bold cursor-pointer">Nghe phát âm</button>
                  <button type="button" id="btn-mod53-save-manual-res" class="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold cursor-pointer">Lưu lịch sử</button>
                </div>
              </div>
              <textarea id="mod53-manual-pasted-ta" data-preserve-glyphs="true" rows="5" placeholder="PC: nhấn Ctrl + V | Mobile: chạm giữ 1–2 giây vào khung này rồi bấm Dán..." class="w-full p-3 rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-zinc-100 leading-relaxed">${escHtml(this.advManualPastedResult)}</textarea>
            </div>
          ` : `
            <div class="rounded-2xl border border-violet-400/55 bg-violet-950/25 p-4 space-y-3">
              <div class="text-sm font-bold text-violet-200 text-center">
                Bước 2: Bấm 1 chạm để Gemini API tự động dịch chuẩn ngữ cảnh ngay tại đây (không cần chuyển tab)
              </div>
              <button type="button" id="btn-mod53-run-auto-api" data-at-id="mod53-run-auto-api" class="w-full py-3.5 px-5 min-h-[48px] rounded-2xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-amber-500 hover:from-violet-500 hover:to-amber-400 text-white text-sm font-bold cursor-pointer shadow-xl transition inline-flex items-center justify-center text-center">
                Dịch Nâng Cao Tự Động 1 Chạm (Gemini API)
              </button>
              <div id="mod53-auto-status" class="hidden p-2.5 rounded-xl border border-sky-500/45 bg-sky-950/40 text-xs font-bold text-sky-200 text-center"></div>
              <div class="space-y-2 pt-1">
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span class="font-bold text-emerald-300">Kết quả Dịch Nâng Cao (Gemini API):</span>
                  <div class="flex gap-1.5">
                    <button type="button" id="btn-mod53-speak-api-res" class="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-emerald-600 text-[11px] font-bold cursor-pointer">Nghe phát âm</button>
                    <button type="button" id="btn-mod53-copy-api-res" class="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold cursor-pointer">Chép kết quả</button>
                  </div>
                </div>
                <textarea id="mod53-auto-api-result-ta" data-preserve-glyphs="true" rows="8" readonly placeholder="Bấm nút phía trên để nhận bản dịch nâng cao bám sát 100% ngữ cảnh & sắc thái..." class="w-full p-3 rounded-xl bg-zinc-950 border border-violet-500/40 text-xs sm:text-sm text-emerald-100 leading-relaxed">${escHtml(this.advAutoApiResult)}</textarea>
              </div>
            </div>
          `}
        </div>
      `;

      const refreshPromptPreview = () => {
        const pv = body.querySelector('#mod53-prompt-preview-ta');
        if (pv) pv.value = getCurrentFullPrompt();
      };

      body.querySelector('#mod53-adv-src-lang')?.addEventListener('change', (ev) => { this.sourceLang = ev.target.value; refreshPromptPreview(); });
      body.querySelector('#mod53-adv-dst-lang')?.addEventListener('change', (ev) => { this.targetLang = ev.target.value; refreshPromptPreview(); });
      body.querySelector('#btn-mod53-adv-swap')?.addEventListener('click', () => { this.syncInputsFromDom(); this.swapLanguages(); });
      body.querySelector('#mod53-adv-src-text')?.addEventListener('input', (ev) => { this.sourceText = ev.target.value || ''; refreshPromptPreview(); });
      body.querySelector('#mod53-adv-context')?.addEventListener('input', (ev) => { this.advContext = ev.target.value || ''; refreshPromptPreview(); });
      body.querySelector('#mod53-adv-rel')?.addEventListener('change', (ev) => { this.advRelationship = ev.target.value; refreshPromptPreview(); });
      body.querySelector('#mod53-adv-tone')?.addEventListener('change', (ev) => { this.advTone = ev.target.value; refreshPromptPreview(); });
      body.querySelector('#mod53-adv-region')?.addEventListener('change', (ev) => { this.advRegion = ev.target.value; refreshPromptPreview(); });
      body.querySelector('#mod53-adv-outstyle')?.addEventListener('change', (ev) => { this.advOutputStyle = ev.target.value; refreshPromptPreview(); });
      body.querySelector('#mod53-adv-glossary')?.addEventListener('input', (ev) => { this.advGlossary = ev.target.value || ''; refreshPromptPreview(); });

      body.querySelectorAll('[data-ctx-preset]').forEach((b) => {
        b.addEventListener('click', () => {
          const hit = CONTEXT_PRESETS.find((cp) => cp.id === b.getAttribute('data-ctx-preset'));
          if (!hit) return;
          this.advContext = hit.value;
          const ta = body.querySelector('#mod53-adv-context');
          if (ta) ta.value = hit.value;
          refreshPromptPreview();
          this.toast(`Đã điền gợi ý ngữ cảnh: ${hit.label}`, 'success', 2000);
        });
      });

      if (!isAutoApi) {
        body.querySelector('#btn-mod53-toggle-prompt-pv')?.addEventListener('click', () => {
          this.showPromptPreview = !this.showPromptPreview;
          this.renderAdvancedMode(body, false);
          try { NS.i18n?.translateElement?.(body); } catch (_e) {}
        });
        body.querySelector('#btn-mod53-copy-only')?.addEventListener('click', async () => {
          this.syncInputsFromDom();
          if (!this.sourceText.trim()) return this.toast('Hãy nhập nội dung cần dịch ở Bước 1 trước!', 'warning');
          const fullP = getCurrentFullPrompt();
          if (gBridge?.copyTextToClipboard) await gBridge.copyTextToClipboard(fullP);
          else await global.navigator?.clipboard?.writeText?.(fullP);
          this.toast('Đã chép toàn bộ câu lệnh dịch ngữ cảnh!', 'success', 2800);
        });
        body.querySelector('#btn-mod53-copy-and-open-gemini')?.addEventListener('click', () => {
          this.syncInputsFromDom();
          if (!this.sourceText.trim()) return this.toast('Hãy nhập nội dung cần dịch ở Bước 1 trước khi gửi sang Gemini!', 'warning', 2800);
          const fullP = getCurrentFullPrompt();
          if (gBridge?.copyPromptAndOpenGemini) {
            gBridge.copyPromptAndOpenGemini(fullP, {
              toastMsg: 'Đã chép trọn bộ câu lệnh dịch! Đang mở Gemini để bạn dán (Ctrl+V / Chạm giữ Dán)...',
            });
            return;
          }
          try {
            const ta = document.createElement('textarea');
            ta.value = fullP;
            ta.setAttribute('readonly', '');
            ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
            document.body.appendChild(ta);
            ta.focus(); ta.select(); ta.setSelectionRange(0, fullP.length);
            document.execCommand('copy');
            ta.remove();
          } catch (_eC) {}
          this.toast('Đã chép trọn bộ câu lệnh dịch! Đang mở Gemini để bạn dán (Ctrl+V)...', 'success', 3800);
          if (NS.geminiSplitBridge?.launchExternalSplitWindow) {
            NS.geminiSplitBridge.launchExternalSplitWindow('GEMINI', false);
          } else {
            global.open('https://gemini.google.com/app', '_blank', 'noopener,noreferrer');
          }
        });
        body.querySelector('#mod53-manual-pasted-ta')?.addEventListener('input', (ev) => {
          this.advManualPastedResult = ev.target.value || '';
        });
        body.querySelector('#btn-mod53-paste-res')?.addEventListener('click', async () => {
          try {
            const clip = await global.navigator?.clipboard?.readText?.();
            if (clip) {
              this.advManualPastedResult = clip;
              const ta = body.querySelector('#mod53-manual-pasted-ta');
              if (ta) ta.value = clip;
              this.toast('Đã dán kết quả từ Gemini!', 'success', 2200);
            }
          } catch (_e) {
            body.querySelector('#mod53-manual-pasted-ta')?.focus();
          }
        });
        body.querySelector('#btn-mod53-speak-manual-res')?.addEventListener('click', () => {
          this.speakText(body.querySelector('#mod53-manual-pasted-ta')?.value || '', this.targetLang);
        });
        body.querySelector('#btn-mod53-save-manual-res')?.addEventListener('click', () => {
          const val = body.querySelector('#mod53-manual-pasted-ta')?.value || '';
          if (!val.trim()) return this.toast('Chưa có kết quả dán để lưu.', 'warning');
          this.advManualPastedResult = val;
          this.saveHistoryEntry({ sl: this.sourceLang, tl: this.targetLang, src: this.sourceText, dst: val, context: this.advContext, mode: 'manual_ai' });
          this.toast('Đã lưu bản dịch nâng cao vào lịch sử!', 'success', 2400);
        });
      } else {
        body.querySelector('#btn-mod53-api-key-pill')?.addEventListener('click', () => {
          gBridge?.openApiKeyQuickModal?.({ onSaved: () => this.renderAdvancedMode(body, true) });
        });
        body.querySelector('#btn-mod53-run-auto-api')?.addEventListener('click', async () => {
          this.syncInputsFromDom();
          if (!this.sourceText.trim()) return this.toast('Hãy nhập nội dung cần dịch ở Bước 1 trước!', 'warning', 2600);
          if (!gBridge?.hasApiKey?.()) {
            gBridge?.openApiKeyQuickModal?.({
              onSaved: () => {
                this.renderAdvancedMode(body, true);
                setTimeout(() => body.querySelector('#btn-mod53-run-auto-api')?.click(), 120);
              },
            });
            return;
          }
          const st = body.querySelector('#mod53-auto-status');
          const btn = body.querySelector('#btn-mod53-run-auto-api');
          if (st) { st.classList.remove('hidden'); st.textContent = 'Gemini API đang phân tích ngữ cảnh & dịch sát nghĩa bản xứ...'; }
          if (btn) btn.disabled = true;
          try {
            const fullP = getCurrentFullPrompt();
            const out = await gBridge.callGeminiText(fullP, { taskType: 'fast_light', temperature: 0.25, maxOutputTokens: 4096 });
            this.advAutoApiResult = String(out || '').trim();
            this.saveHistoryEntry({ sl: this.sourceLang, tl: this.targetLang, src: this.sourceText, dst: this.advAutoApiResult, context: this.advContext, mode: 'auto_api' });
            this.renderAdvancedMode(body, true);
            try { NS.i18n?.translateElement?.(body); } catch (_e) {}
            this.toast('Đã dịch nâng cao chuẩn ngữ cảnh xong trong 1 chạm!', 'success', 3200);
          } catch (err) {
            if (st) {
              st.className = 'p-2.5 rounded-xl border border-amber-400/60 bg-amber-950/45 text-xs font-bold text-amber-200 text-center space-y-2';
              st.innerHTML = `<div>Lỗi Gemini API: ${escHtml(err?.message || err)}</div><button type="button" id="btn-mod53-fallback-manual" data-ai-prompt-cta="true" class="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer">Chuyển ngay sang Prompt Thủ Công 0-Token</button>`;
              st.querySelector('#btn-mod53-fallback-manual')?.addEventListener('click', () => {
                this.activeMode = 'manual_ai';
                this.renderBody();
              });
            }
            if (btn) btn.disabled = false;
          }
        });
        body.querySelector('#btn-mod53-speak-api-res')?.addEventListener('click', () => {
          this.speakText(this.advAutoApiResult, this.targetLang);
        });
        body.querySelector('#btn-mod53-copy-api-res')?.addEventListener('click', () => {
          global.navigator?.clipboard?.writeText?.(this.advAutoApiResult || '');
          this.toast('Đã sao chép kết quả dịch nâng cao!', 'success', 2000);
        });
      }
    }

    init() {
      if (this._initialized) return this;
      this._initialized = true;
      document.addEventListener('click', (ev) => {
        const trigger = ev.target?.closest?.('[data-open-smart-translator="true"]');
        if (!trigger) return;
        ev.preventDefault();
        ev.stopPropagation();
        NS.i18n?.closePopover?.();
        this.open('instant');
      });
      return this;
    }
  }

  const smartTranslator = new SmartTranslatorController();
  smartTranslator.LANGUAGES = LANGUAGES;
  smartTranslator.CONTEXT_PRESETS = CONTEXT_PRESETS;
  smartTranslator.RELATIONSHIP_OPTIONS = RELATIONSHIP_OPTIONS;
  smartTranslator.TONE_OPTIONS = TONE_OPTIONS;
  smartTranslator.REGION_OPTIONS = REGION_OPTIONS;
  smartTranslator.OUTPUT_STYLE_OPTIONS = OUTPUT_STYLE_OPTIONS;
  smartTranslator.splitTextIntoSafeChunks = splitTextIntoSafeChunks;
  smartTranslator.translateInstantFree = translateInstantFree;
  smartTranslator.buildAdvancedTranslationPrompt = buildAdvancedTranslationPrompt;

  NS.smartTranslator = smartTranslator;
  NS.mod53 = smartTranslator;
  global.NoirSmartTranslator = smartTranslator;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => smartTranslator.init());
    } else {
      smartTranslator.init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
