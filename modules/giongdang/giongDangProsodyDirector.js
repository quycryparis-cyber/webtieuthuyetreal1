/**
 * ============================================================================
 * 🎙️ GIỌNG ĐĂNG — ĐẠO DIỄN NGỮ ĐIỆU 6 NGÔN NGỮ & LÕI PHÁT KHÓA ÂM SẮC (v182)
 * (modules/giongdang/giongDangProsodyDirector.js)
 * ============================================================================
 * Giải quyết triệt để 2 bài toán cốt lõi:
 *   1. Chống "giọng phẳng" & chống lặp 1 kiểu lên/xuống giọng ở mọi cuối câu
 *      (Anti-Monotone Cadence Guard + Breath-Group Chunking + 9 Ngữ Khí).
 *   2. Chống "vỡ tiếng / đổi giọng bất ngờ giữa chừng" (Locked Single-Speaker
 *      Engine + Web Audio DSP Mastering + Equal-Power Crossfade + Room Tone).
 *
 * Kiến trúc phát 3 tầng tự động (khóa cố định 1 lõi xuyên suốt cả phiên đọc):
 *   - Tầng 1 (Ưu tiên cao nhất): Cầu nối Local GPU Sidecar (RTX 3060 / LAN)
 *     nhân bản giọng người dùng 95%+ (F5-TTS-Vietnamese / CosyVoice 2 / Seed-VC).
 *   - Tầng 2 (Trình duyệt Expressive — Mobile & Desktop): Gemini 2.5 Flash TTS
 *     có Chỉ đạo Phong cách + Khóa 1 giọng nền khớp âm vực F0 người dùng +
 *     Hậu kỳ Web Audio DSP (Highpass 75Hz, EQ khớp Spectral Centroid, Compressor,
 *     Crossfade 35ms & nối hơi thở tự nhiên) → Xuất luôn file .WAV / .MP3 thật!
 *   - Tầng 3 (Ngoại tuyến / Không API Key): Khóa cố định 1 giọng bản địa/Cloud
 *     duy nhất theo ngôn ngữ (không bao giờ nhảy đổi giọng giữa các câu) +
 *     ngắt nghỉ cụm hơi thở chuẩn 6 ngôn ngữ.
 * ============================================================================
 */
(function initGiongDangProsodyDirector(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  // --------------------------------------------------------------------------
  // 1. CHUẨN HÓA VĂN BẢN ĐỌC CHUẨN PHÁT ÂM 6 NGÔN NGỮ
  // --------------------------------------------------------------------------
  const LEXICON_BY_LANG = Object.freeze({
    vi: [
      [/\bVN-?Index\b/gi, 'Vê En In Đếch'],
      [/\bUSD\b/g, 'đô la Mỹ'],
      [/\bVND\b/g, 'đồng'],
      [/\bBTC\b/g, 'Bít Coi'],
      [/\bFED\b/g, 'Cục Dự trữ Liên bang Mỹ'],
      [/\bGDP\b/g, 'Gê Đê Pê'],
      [/\bCPI\b/g, 'chỉ số giá tiêu dùng'],
      [/\bPDF\b/gi, 'Pê Đê Ép'],
      [/\bOCR\b/gi, 'nhận diện chữ'],
      [/\bAI\b/g, 'A I'],
      [/(\d+)\s*[.,]\s*(\d+)\s*%/g, '$1 phẩy $2 phần trăm'],
      [/(\d+)\s*%/g, '$1 phần trăm'],
      [/(\d{1,2})\/(\d{1,2})\/(\d{4})/g, 'ngày $1 tháng $2 năm $3'],
      [/\bvs\.?\b/gi, 'so với'],
    ],
    en: [
      [/\bVN-?Index\b/gi, 'V N Index'],
      [/\bVND\b/g, 'Vietnamese dong'],
      [/\bUSD\b/g, 'US dollars'],
      [/\bBTC\b/g, 'Bitcoin'],
      [/(\d+)\.(\d+)\s*%/g, '$1 point $2 percent'],
      [/(\d+)\s*%/g, '$1 percent'],
    ],
    'zh-CN': [
      [/(\d+)\.(\d+)\s*%/g, '百分之$1点$2'],
      [/(\d+)\s*%/g, '百分之$1'],
      [/\bUSD\b/g, '美元'],
      [/\bVND\b/g, '越南盾'],
    ],
    'zh-TW': [
      [/(\d+)\.(\d+)\s*%/g, '百分之$1點$2'],
      [/(\d+)\s*%/g, '百分之$1'],
      [/\bUSD\b/g, '美元'],
      [/\bVND\b/g, '越南盾'],
    ],
    ko: [
      [/(\d+)\.(\d+)\s*%/g, '$1 점 $2 퍼센트'],
      [/(\d+)\s*%/g, '$1 퍼센트'],
      [/\bUSD\b/g, '달러'],
      [/\bVND\b/g, '동'],
    ],
    ja: [
      [/(\d+)\.(\d+)\s*%/g, '$1点$2パーセント'],
      [/(\d+)\s*%/g, '$1パーセント'],
      [/\bUSD\b/g, '米ドル'],
      [/\bVND\b/g, 'ベトナムドン'],
    ],
  });

  function normalizeSpeechText6Lang(rawText, langCode = 'vi') {
    let text = String(rawText || '')
      .replace(/\r\n/g, '\n')
      // Bỏ ký tự markdown & emoji thừa gây đứt hơi khi đọc
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_`~#]+/g, '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
      .replace(/\s*[—–]\s*/g, ' — ')
      .replace(/[ \t]+/g, ' ')
      .trim();

    const rules = LEXICON_BY_LANG[langCode] || LEXICON_BY_LANG.vi;
    for (let i = 0; i < rules.length; i += 1) {
      text = text.replace(rules[i][0], rules[i][1]);
    }
    return text.replace(/\n{3,}/g, '\n\n').trim();
  }

  // --------------------------------------------------------------------------
  // 2. BỘ PHÂN TÁCH CỤM HƠI THỞ & PHÂN LOẠI 9 NGỮ KHÍ + CHỐNG LẶP ĐƯỜNG CONG
  // --------------------------------------------------------------------------
  const EMOTION_STYLE_MAP = Object.freeze({
    neutral_warm: {
      label: 'Trần thuật ấm áp',
      styleInstruction: 'Speak warmly at an unhurried, relaxed natural human conversational pace with resonant tone and smooth Vietnamese phrasing.',
      speedRatio: 1.0,
      pitchOffsetSt: 0.0,
      pauseBeforeMs: 120,
      pauseAfterMs: 320,
    },
    question_open: {
      label: 'Câu hỏi mở',
      styleInstruction: 'Ask with genuine curiosity, natural conversational pacing and gentle upward inflection at the question focus.',
      speedRatio: 1.0,
      pitchOffsetSt: 0.25,
      pauseBeforeMs: 120,
      pauseAfterMs: 360,
    },
    rhetorical_witty: {
      label: 'Hóm hỉnh / Mỉa mai',
      styleInstruction: 'Deliver with subtle warmth and playful timing, expressive natural emphasis and relaxed cadence.',
      speedRatio: 1.0,
      pitchOffsetSt: 0.18,
      pauseBeforeMs: 120,
      pauseAfterMs: 320,
    },
    dramatic_urgent: {
      label: 'Kịch tính & Cao trào',
      styleInstruction: 'Speak with vivid presence, resonant vocal depth, expressive pitch contour and clear articulation.',
      speedRatio: 1.04,
      pitchOffsetSt: 0.3,
      pauseBeforeMs: 100,
      pauseAfterMs: 280,
    },
    whisper_intimate: {
      label: 'Thì thầm nội tâm',
      styleInstruction: 'Speak softly and intimately with warm gentle breathiness and calm unhurried cadence.',
      speedRatio: 0.96,
      pitchOffsetSt: -0.2,
      pauseBeforeMs: 160,
      pauseAfterMs: 380,
    },
    podcast_excited: {
      label: 'Podcast sôi nổi',
      styleInstruction: 'Speak like a warm authentic Vietnamese storyteller sharing a fascinating insight with natural rhythm and breathing.',
      speedRatio: 1.02,
      pitchOffsetSt: 0.2,
      pauseBeforeMs: 110,
      pauseAfterMs: 310,
    },
    list_contrast: {
      label: 'Liệt kê & Tương phản',
      styleInstruction: 'Clearly contrast clauses with balanced unhurried rhythm and gentle emphasis on key words.',
      speedRatio: 1.0,
      pitchOffsetSt: 0.1,
      pauseBeforeMs: 120,
      pauseAfterMs: 330,
    },
    report_authority: {
      label: 'Báo cáo Đầu tư & Tin tức',
      styleInstruction: 'Deliver with poised, warm resonant broadcast clarity and steady unhurried cadence on numbers and trends.',
      speedRatio: 1.0,
      pitchOffsetSt: -0.05,
      pauseBeforeMs: 120,
      pauseAfterMs: 340,
    },
    natural_breath: {
      label: 'Tự nhiên đời thường',
      styleInstruction: 'Authentic everyday human conversation, unhurried natural speed with smooth coarticulation and soft breath flow.',
      speedRatio: 1.0,
      pitchOffsetSt: 0.05,
      pauseBeforeMs: 130,
      pauseAfterMs: 340,
    },
  });

  function splitIntoBreathSentences(normalizedText, maxChars = 280) {
    // v201 PhanBienGemini: Không dùng lookbehind & bảo vệ viết tắt tiếng Việt (TP., PGS., TS., v.v.), số thập phân (1.500, 3.14), số thứ tự đầu dòng (1., 2.)
    const DOT_PLACEHOLDER = '\uE001';
    const protectDots = (str) =>
      String(str || '')
        .replace(/\b(TP|PGS|TS|ThS|KS|BS|ĐH|UBND|HĐND|QĐ|TT|NĐ|Q|P|H|Mr|Mrs|Ms|Dr|Prof|St|No|Fig|vs|etc)\./gi, `$1${DOT_PLACEHOLDER}`)
        .replace(/\bv\.v\./gi, `v${DOT_PLACEHOLDER}v${DOT_PLACEHOLDER}`)
        .replace(/(\d)\.(\d)/g, `$1${DOT_PLACEHOLDER}$2`)
        .replace(/(^|\n)(\s*(?:\d{1,3}|[a-zA-Z]|[IVX]{1,4}))\.(\s+)/g, `$1$2${DOT_PLACEHOLDER}$3`);
    const restoreDots = (str) => String(str || '').replace(/\uE001/g, '.');

    const paragraphs = String(normalizedText || '')
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
    const results = [];

    for (let pIdx = 0; pIdx < paragraphs.length; pIdx += 1) {
      const safePara = protectDots(paragraphs[pIdx]);
      // Tách câu không lookbehind, giữ nguyên dấu đóng ngoặc kép liền với câu
      const rawSentences = [];
      const sentRe = /[^.!?。！？…]+(?:[.!?。！？…]+["”»」』)\]]*|$)/g;
      let m;
      while ((m = sentRe.exec(safePara)) !== null) {
        const piece = restoreDots(m[0]).trim();
        if (piece) rawSentences.push(piece);
      }
      if (!rawSentences.length) {
        const fallbackS = restoreDots(safePara).trim();
        if (fallbackS) rawSentences.push(fallbackS);
      }

      for (let sIdx = 0; sIdx < rawSentences.length; sIdx += 1) {
        const sent = rawSentences[sIdx];
        const isLastInPara = sIdx === rawSentences.length - 1;
        if (sent.length <= maxChars) {
          results.push({ text: sent, isParagraphEnd: isLastInPara, isCommaSplit: false });
        } else {
          // Chỉ tách câu siêu dài (> maxChars) tại ranh giới vế câu >= 45 ký tự (không cắt ngang danh sách liệt kê ngắn)
          const subParts = sent.match(/[^,;،、；—]+(?:[,;،、；—]+|$)/g) || [sent];
          let buf = '';
          for (let k = 0; k < subParts.length; k += 1) {
            const piece = subParts[k].trim();
            if (!piece) continue;
            const next = buf ? `${buf} ${piece}`.trim() : piece;
            if (next.length > maxChars && buf.length >= 45) {
              results.push({ text: buf, isParagraphEnd: false, isCommaSplit: true });
              buf = piece;
            } else {
              buf = next;
            }
          }
          if (buf) {
            results.push({ text: buf, isParagraphEnd: isLastInPara, isCommaSplit: false });
          }
        }
      }
    }
    return results;
  }

  function classifySentenceRuleBased(sentenceText, modePreset = 'auto') {
    const s = String(sentenceText || '').trim();
    if (modePreset && modePreset !== 'auto' && EMOTION_STYLE_MAP[modePreset]) {
      return modePreset;
    }
    if (/[?？]\s*["”」』]?$/.test(s)) {
      if (/tuyệt vời|hoàn hảo|thật sao|really|brilliant|すごい|대단하/i.test(s)) {
        return 'rhetorical_witty';
      }
      return 'question_open';
    }
    if (/[!！]\s*["”」』]?$/.test(s)) {
      if (/dừng|ngay|chạy|cẩn thận|nguy hiểm|stop|hurry|快|待って|멈춰/i.test(s)) {
        return 'dramatic_urgent';
      }
      return 'podcast_excited';
    }
    if (/\.\.\.|…|thì thầm|im lặng|thở dài|nhẹ nhàng|whisper|silence|実は|사실/i.test(s)) {
      return 'whisper_intimate';
    }
    if (/phần trăm|percent|giá vàng|chứng khoán|cổ phiếu|lãi suất|thị trường|báo cáo|VN-Index|金价|金価格|금값/i.test(s)) {
      return 'report_authority';
    }
    if (/;|—|nhưng|tuy nhiên|ngược lại|không phải|however|rather|但是|しかし|하지만/i.test(s)) {
      return 'list_contrast';
    }
    if (/^(à|ừm|khoan|nghe này|này|well|um|wait|嗯|えっと|음)\b/i.test(s)) {
      return 'natural_breath';
    }
    return 'neutral_warm';
  }

  /**
   * Bộ chống lặp đường cong kết câu (Anti-Monotone Cadence Guard):
   * Đảm bảo không bao giờ có 2 câu liên tiếp cùng lặp đúng 1 kiểu hạ giọng & tốc độ y hệt nhau.
   */
  function applyAntiMonotoneCadence(planItems) {
    const cadenceCycle = ['falling_soft', 'suspended_warm', 'falling_decisive', 'conversational_glide'];
    let lastCadence = '';
    return planItems.map((item, idx) => {
      let cadence = item.cadenceEnd || '';
      if (!cadence) {
        if (item.emotionTag === 'question_open') cadence = 'rising_natural';
        else if (item.emotionTag === 'dramatic_urgent') cadence = 'emphatic_cut';
        else if (item.emotionTag === 'whisper_intimate') cadence = 'fading_soft';
        else cadence = cadenceCycle[idx % cadenceCycle.length];
      }
      if (cadence === lastCadence && cadence !== 'rising_natural') {
        cadence = cadenceCycle[(idx + 1) % cadenceCycle.length];
      }
      lastCadence = cadence;

      // Dao động vi mô tự nhiên (±2% tốc độ, ±30ms nghỉ) — nếu là vế tách tại dấu phẩy thì chỉ nghỉ 45ms để đọc trôi chảy!
      const microSpeed = ((idx % 3) - 1) * 0.02;
      const microPause = ((idx % 4) - 1) * 30;
      const extraParaPause = item.isParagraphEnd ? 180 : 0;
      const computedPause = item.isCommaSplit
        ? 45
        : Math.max(120, Math.min(680, (item.pauseAfterMs || 260) + microPause + extraParaPause));

      return {
        ...item,
        cadenceEnd: cadence,
        speedRatio: Number(Math.max(0.88, Math.min(1.12, (item.speedRatio || 1.0) + microSpeed)).toFixed(2)),
        pauseAfterMs: computedPause,
      };
    });
  }

  async function buildProsodyPlan(rawText, options = {}) {
    const lang = options.lang || 'vi';
    const modePreset = options.modePreset || 'auto';
    const useAiDirector = Boolean(options.useAiDirector);
    const normalized = normalizeSpeechText6Lang(rawText, lang);
    const sentences = splitIntoBreathSentences(normalized, 280);
    if (!sentences.length) return [];

    // Nếu người dùng bật AI Prosody Director & có Gemini API Key & đoạn văn vừa phải (<= 24 câu)
    const apiKey =
      NS.geminiRouter?.getEffectiveActiveKey?.() ||
      NS.geminiRouter?.getApiKey?.() ||
      '';
    if (useAiDirector && apiKey && sentences.length <= 24 && typeof fetch === 'function') {
      try {
        const aiPlan = await requestGeminiProsodyDirector(sentences, lang, apiKey);
        if (Array.isArray(aiPlan) && aiPlan.length === sentences.length) {
          return applyAntiMonotoneCadence(aiPlan);
        }
      } catch (_eAiDir) {
        // Fallback mượt về Rule-Based Director 0-Token
      }
    }

    const basePlan = sentences.map((s, idx) => {
      const emotionTag = classifySentenceRuleBased(s.text, modePreset);
      const meta = EMOTION_STYLE_MAP[emotionTag] || EMOTION_STYLE_MAP.neutral_warm;
      return {
        index: idx,
        text: s.text,
        isParagraphEnd: s.isParagraphEnd,
        isCommaSplit: Boolean(s.isCommaSplit),
        emotionTag,
        emotionLabel: meta.label,
        styleInstruction: meta.styleInstruction,
        speedRatio: meta.speedRatio,
        pitchOffsetSt: meta.pitchOffsetSt,
        pauseBeforeMs: meta.pauseBeforeMs,
        pauseAfterMs: s.isCommaSplit ? 45 : meta.pauseAfterMs,
        cadenceEnd: '',
      };
    });

    return applyAntiMonotoneCadence(basePlan);
  }

  const _prosodyDirectorCache = new Map();

  async function requestGeminiProsodyDirector(sentences, lang, apiKey) {
    const cacheKey = `${lang}::${sentences.map((s) => s.text).join('|')}`;
    if (_prosodyDirectorCache.has(cacheKey)) {
      return _prosodyDirectorCache.get(cacheKey);
    }
    const validTags = Object.keys(EMOTION_STYLE_MAP).join(', ');
    const prompt = [
      `You are an expressive audiobook & podcast Prosody Director for language "${lang}" (supports vi, en, zh-CN, zh-TW, ko, ja).`,
      `RULES: NEVER split compound words, clock times (7:15, 7 giờ 15 phút sáng, 7時15分, 7시 15분), or proper names; pick at most 2–3 vivid descriptive phrases per sentence for emphasisSpans.`,
      `For each numbered sentence below, return a JSON array of the exact same length with objects:`,
      `{"emotionTag": one of [${validTags}], "styleInstruction": short English delivery cue <= 12 words, "speedRatio": 0.92..1.12, "pauseCommaMs": 95..170, "pausePeriodMs": 220..380, "dialogueSpeedMult": 0.96..1.08, "emphasisSpans": [{"phrase": "exact substring", "gainDb": 1.5..2.4}], "cadenceEnd": one of ["falling_soft","falling_decisive","rising_natural","suspended_warm","emphatic_cut","fading_soft"]}.`,
      `CRITICAL: Keep the EXACT same speaker personality across all sentences while bringing out crisp natural pace, vivid emphasis on adjectives/verbs/similes, and realistic breath pauses.`,
      `Return ONLY valid JSON array, no markdown.`,
      '',
      ...sentences.map((s, i) => `${i + 1}. ${s.text}`),
    ].join('\n');

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tmr = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_e) {} }, 8000) : null;
    let res;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl ? ctrl.signal : undefined,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.0,
            responseMimeType: 'application/json',
          },
        }),
      });
    } finally {
      if (tmr) clearTimeout(tmr);
    }
    if (!res.ok) return null;
    const data = await res.json();
    const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed) || parsed.length !== sentences.length) return null;

    const built = sentences.map((s, idx) => {
      const p = parsed[idx] || {};
      const tag = EMOTION_STYLE_MAP[p.emotionTag] ? p.emotionTag : classifySentenceRuleBased(s.text);
      const meta = EMOTION_STYLE_MAP[tag];
      return {
        index: idx,
        text: s.text,
        isParagraphEnd: s.isParagraphEnd,
        emotionTag: tag,
        emotionLabel: meta.label,
        styleInstruction: String(p.styleInstruction || meta.styleInstruction).slice(0, 140),
        speedRatio: Math.max(0.92, Math.min(1.06, Number(p.speedRatio) || meta.speedRatio)),
        pitchOffsetSt: meta.pitchOffsetSt,
        pauseBeforeMs: meta.pauseBeforeMs,
        pauseAfterMs: meta.pauseAfterMs,
        cadenceEnd: String(p.cadenceEnd || ''),
      };
    });
    _prosodyDirectorCache.set(cacheKey, built);
    if (_prosodyDirectorCache.size > 48) {
      const first = _prosodyDirectorCache.keys().next().value;
      if (first) _prosodyDirectorCache.delete(first);
    }
    return built;
  }

  // --------------------------------------------------------------------------
  // 3. HẬU KỲ WEB AUDIO DSP MASTERING & NỐI EQUAL-POWER CROSSFADE + ROOM TONE
  // --------------------------------------------------------------------------
  function stitchChunksWithCrossfadeAndRoomTone(chunkEntries, sampleRate = 24000) {
    if (!chunkEntries.length) return new Float32Array(0);
    const crossfadeSamples = Math.floor(sampleRate * 0.032); // 32ms chống tiếng "tách"
    let totalLen = 0;
    for (let i = 0; i < chunkEntries.length; i += 1) {
      const pauseSamples = Math.floor((sampleRate * (chunkEntries[i].pauseAfterMs || 280)) / 1000);
      totalLen += chunkEntries[i].samples.length + (i < chunkEntries.length - 1 ? pauseSamples : 0);
    }

    const out = new Float32Array(totalLen);
    let cursor = 0;

    for (let i = 0; i < chunkEntries.length; i += 1) {
      const seg = chunkEntries[i].samples;
      const segLen = seg.length;
      const fadeLen = Math.min(crossfadeSamples, Math.floor(segLen * 0.25));

      for (let j = 0; j < segLen; j += 1) {
        let env = 1.0;
        if (j < fadeLen) {
          env = Math.sin((j / Math.max(1, fadeLen)) * (Math.PI * 0.5));
        } else if (j >= segLen - fadeLen) {
          env = Math.sin(((segLen - 1 - j) / Math.max(1, fadeLen)) * (Math.PI * 0.5));
        }
        if (cursor + j < totalLen) {
          out[cursor + j] += seg[j] * env;
        }
      }
      cursor += segLen;

      // Chèn khoảng nghỉ hơi thở kèm room-tone siêu mịn (-54 dBFS) chống khoảng lặng chết
      if (i < chunkEntries.length - 1) {
        const pauseSamples = Math.floor((sampleRate * (chunkEntries[i].pauseAfterMs || 280)) / 1000);
        for (let p = 0; p < pauseSamples && cursor + p < totalLen; p += 1) {
          out[cursor + p] = (Math.random() * 2 - 1) * 0.0012;
        }
        cursor += pauseSamples;
      }
    }
    return out;
  }

  /**
   * Áp chuỗi hậu kỳ Web Audio Studio (High-pass 75Hz + 3-Band EQ khớp màu giọng người dùng + Compressor)
   * trên OfflineAudioContext để giữ màu giọng đồng nhất & mượt chuẩn Podcast!
   */
  async function masterVoiceAudioWithProfile(float32Samples, sampleRate, fingerprint = null) {
    if (typeof OfflineAudioContext === 'undefined' || !float32Samples?.length) {
      return { samples: float32Samples, sampleRate };
    }
    try {
      const offCtx = new OfflineAudioContext(1, float32Samples.length, sampleRate);
      const buf = offCtx.createBuffer(1, float32Samples.length, sampleRate);
      buf.getChannelData(0).set(float32Samples);

      const src = offCtx.createBufferSource();
      src.buffer = buf;

      // 1. High-pass 75 Hz cắt ù trầm
      const hp = offCtx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 75;

      // 2. EQ ấm/sáng khớp Spectral Centroid hồ sơ giọng người dùng
      const centroid = Number(fingerprint?.spectralCentroidHz) || 1850;
      const warmShelf = offCtx.createBiquadFilter();
      warmShelf.type = 'lowshelf';
      warmShelf.frequency.value = 220;
      warmShelf.gain.value = centroid < 1650 ? 2.2 : centroid > 2200 ? -1.0 : 0.8;

      const presencePeak = offCtx.createBiquadFilter();
      presencePeak.type = 'peaking';
      presencePeak.frequency.value = 2800;
      presencePeak.Q.value = 1.1;
      presencePeak.gain.value = centroid > 2100 ? 1.8 : 0.9;

      // 3. Compressor chuẩn Podcast giữ âm lượng đều mượt không vỡ
      const comp = offCtx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 18;
      comp.ratio.value = 3.2;
      comp.attack.value = 0.008;
      comp.release.value = 0.18;

      src.connect(hp);
      hp.connect(warmShelf);
      warmShelf.connect(presencePeak);
      presencePeak.connect(comp);
      comp.connect(offCtx.destination);
      src.start(0);

      const rendered = await offCtx.startRendering();
      return { samples: rendered.getChannelData(0), sampleRate };
    } catch (_eMaster) {
      return { samples: float32Samples, sampleRate };
    }
  }

  function decodePcm16Base64ToFloat32(b64) {
    const bin = atob(b64);
    const len = Math.floor(bin.length / 2);
    const out = new Float32Array(len);
    for (let i = 0; i < len; i += 1) {
      const lo = bin.charCodeAt(i * 2);
      const hi = bin.charCodeAt(i * 2 + 1);
      let val = (hi << 8) | lo;
      if (val >= 0x8000) val -= 0x10000;
      out[i] = val / 32768;
    }
    return out;
  }

  // --------------------------------------------------------------------------
  // 3B. BỘ NHỚ ĐỆM ÂM THANH CHUẨN (INDEXEDDB CANONICAL AUDIO CACHE — 0 CREDIT LẶP)
  // --------------------------------------------------------------------------
  const AUDIO_CACHE_DB = 'noir_giongdang_audio_cache_v1';
  const AUDIO_CACHE_STORE = 'segments';
  const AUDIO_CACHE_MAX = 120;

  function hashCacheKey(str) {
    let h1 = 0xdeadbeef ^ str.length;
    let h2 = 0x41c6ce57 ^ str.length;
    for (let i = 0; i < str.length; i += 1) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return `${(h2 >>> 0).toString(16)}_${(h1 >>> 0).toString(16)}`;
  }

  class CanonicalAudioCache {
    constructor() {
      this._dbPromise = null;
      this._mem = new Map();
    }
    openDb() {
      if (this._dbPromise) return this._dbPromise;
      this._dbPromise = new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') return reject(new Error('no_idb'));
        const req = indexedDB.open(AUDIO_CACHE_DB, 1);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(AUDIO_CACHE_STORE)) {
            db.createObjectStore(AUDIO_CACHE_STORE, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return this._dbPromise;
    }
    async get(cacheKey) {
      if (this._mem.has(cacheKey)) return this._mem.get(cacheKey);
      try {
        const db = await this.openDb();
        const rec = await new Promise((resolve) => {
          const tx = db.transaction(AUDIO_CACHE_STORE, 'readonly');
          const req = tx.objectStore(AUDIO_CACHE_STORE).get(cacheKey);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        });
        if (rec?.blob) {
          this._mem.set(cacheKey, rec.blob);
          return rec.blob;
        }
      } catch (_eG) {}
      return null;
    }
    async put(cacheKey, blob) {
      if (!blob || blob.size < 256) return;
      this._mem.set(cacheKey, blob);
      if (this._mem.size > 40) {
        const first = this._mem.keys().next().value;
        if (first) this._mem.delete(first);
      }
      try {
        const db = await this.openDb();
        await new Promise((resolve) => {
          const tx = db.transaction(AUDIO_CACHE_STORE, 'readwrite');
          const st = tx.objectStore(AUDIO_CACHE_STORE);
          st.put({ key: cacheKey, blob, ts: Date.now() });
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        });
        // Giữ tối đa AUDIO_CACHE_MAX bản ghi nhẹ nhàng
        const allKeys = await new Promise((resolve) => {
          const tx = db.transaction(AUDIO_CACHE_STORE, 'readonly');
          const req = tx.objectStore(AUDIO_CACHE_STORE).getAllKeys();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => resolve([]);
        });
        if (allKeys.length > AUDIO_CACHE_MAX) {
          const txDel = db.transaction(AUDIO_CACHE_STORE, 'readwrite');
          const stDel = txDel.objectStore(AUDIO_CACHE_STORE);
          allKeys.slice(0, allKeys.length - AUDIO_CACHE_MAX).forEach((k) => stDel.delete(k));
        }
      } catch (_eP) {}
    }
    async clear() {
      this._mem.clear();
      try {
        const db = await this.openDb();
        await new Promise((resolve) => {
          const tx = db.transaction(AUDIO_CACHE_STORE, 'readwrite');
          tx.objectStore(AUDIO_CACHE_STORE).clear();
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        });
      } catch (_eC) {}
    }
  }

  const canonicalAudioCache = new CanonicalAudioCache();

  // --------------------------------------------------------------------------
  // 4. BỘ TỔNG HỢP & PHÁT KHÓA ÂM SẮC (ZERO-VOICE-FLIP SYNTHESIS ENGINE)
  // --------------------------------------------------------------------------
  class Gda1StreamParser {
    constructor() {
      this._buf = new Uint8Array(0);
    }

    push(chunkUint8) {
      if (!chunkUint8 || !chunkUint8.byteLength) return [];
      const merged = new Uint8Array(this._buf.byteLength + chunkUint8.byteLength);
      merged.set(this._buf, 0);
      merged.set(chunkUint8, this._buf.byteLength);
      this._buf = merged;
      const frames = [];
      let offset = 0;
      const view = new DataView(this._buf.buffer, this._buf.byteOffset, this._buf.byteLength);
      while (offset + 12 <= this._buf.byteLength) {
        if (
          this._buf[offset] !== 71 ||
          this._buf[offset + 1] !== 68 ||
          this._buf[offset + 2] !== 65 ||
          this._buf[offset + 3] !== 49
        ) {
          offset += 1;
          continue;
        }
        const sampleRate = view.getUint32(offset + 4, true);
        const byteLen = view.getUint32(offset + 8, true);
        if (offset + 12 + byteLen > this._buf.byteLength) break;
        const sampleCount = Math.floor(byteLen / 2);
        const pcmView = new DataView(this._buf.buffer, this._buf.byteOffset + offset + 12, sampleCount * 2);
        const f32 = new Float32Array(sampleCount);
        for (let i = 0; i < sampleCount; i += 1) {
          f32[i] = pcmView.getInt16(i * 2, true) / 32768.0;
        }
        frames.push({ sampleRate: sampleRate || 48000, samples: f32 });
        offset += 12 + byteLen;
      }
      if (offset > 0) {
        this._buf = this._buf.slice(offset);
      }
      return frames;
    }
  }

  class GiongDangSynthesisEngine {
    constructor() {
      this.activeToken = 0;
      this.isPlaying = false;
      this.currentAudio = null;
      this._persistentAudioEl = null;
      this._webAudioCtx = null;
      this._activeSources = new Set();
      this._scheduledTimers = new Set();
      this._syncedSidecarBanks = new Set();
      this.currentObjectUrl = '';
      this.lastRenderedSamples = null;
      this.lastRenderedRate = 24000;
      this.lastRenderedWavBlob = null;
    }

    _splitPlanIntoAdaptiveBatches(
      plan,
      { firstMaxChars = 260, nextMaxChars = 640, lockSinglePersona = true } = {}
    ) {
      const batches = [];
      const lockedStyle = EMOTION_STYLE_MAP.neutral_warm.styleInstruction;
      for (let i = 0; i < (plan || []).length; i += 1) {
        const item = plan[i];
        const prev = batches[batches.length - 1];
        const limit = batches.length <= 1 ? firstMaxChars : nextMaxChars;
        const itemSpeaker = String(item.speaker || 'A').toUpperCase();
        const pauseMs = item.isCommaSplit
          ? 45
          : item.isParagraphEnd
          ? 340
          : Math.max(120, Math.min(280, Number(item.pauseAfterMs) || 200));
        const sameSpeaker = !prev || prev.speaker === itemSpeaker;
        const sameMoodOrLocked =
          lockSinglePersona || !prev?.emotionTag || prev.emotionTag === item.emotionTag;
        if (
          prev &&
          sameSpeaker &&
          sameMoodOrLocked &&
          prev.text.length + item.text.length + 2 <= limit
        ) {
          prev.text += (prev.isParagraphEnd ? '\n\n' : ' ') + item.text;
          prev.pauseAfterMs = pauseMs;
          prev.isParagraphEnd = Boolean(item.isParagraphEnd);
          prev.indices.push(item.index);
        } else {
          batches.push({
            text: item.text,
            speaker: itemSpeaker,
            emotionTag: lockSinglePersona ? 'neutral_warm' : item.emotionTag || 'neutral_warm',
            emotionLabel: lockSinglePersona ? EMOTION_STYLE_MAP.neutral_warm.label : item.emotionLabel,
            styleInstruction: lockSinglePersona ? lockedStyle : item.styleInstruction || lockedStyle,
            pauseAfterMs: pauseMs,
            isParagraphEnd: Boolean(item.isParagraphEnd),
            indices: [item.index],
          });
        }
      }
      return batches;
    }

    _splitTextInHalfSafely(text) {
      const clean = String(text || '').trim();
      if (clean.length < 90) return [clean];
      const mid = Math.floor(clean.length / 2);
      // Ưu tiên tìm ranh giới câu (. ! ? \n) gần giữa nhất, rồi mới đến dấu phẩy / khoảng trắng
      const candidates = [];
      const rx = /([.!?。！？…]\s+|\n+|[,;،、；]\s+)/g;
      let m;
      while ((m = rx.exec(clean)) !== null) {
        const splitPos = m.index + m[0].length;
        if (splitPos > 24 && splitPos < clean.length - 24) {
          candidates.push(splitPos);
        }
      }
      if (candidates.length) {
        candidates.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
        const cut = candidates[0];
        return [clean.slice(0, cut).trim(), clean.slice(cut).trim()].filter(Boolean);
      }
      const spaceIdx = clean.indexOf(' ', mid);
      if (spaceIdx > 20 && spaceIdx < clean.length - 20) {
        return [clean.slice(0, spaceIdx).trim(), clean.slice(spaceIdx + 1).trim()].filter(Boolean);
      }
      return [clean];
    }

    _applyMicroEdgeFade(samples, sampleRate) {
      if (!samples || samples.length < 64) return samples;
      const fadeN = Math.min(Math.floor((sampleRate || 24000) * 0.008), Math.floor(samples.length * 0.15));
      if (fadeN < 8) return samples;
      const out = new Float32Array(samples.length);
      out.set(samples);
      for (let i = 0; i < fadeN; i += 1) {
        const gain = Math.sin((i / fadeN) * (Math.PI * 0.5));
        out[i] *= gain;
        out[out.length - 1 - i] *= gain;
      }
      return out;
    }

    _createGaplessScheduler(myToken) {
      const self = this;
      try {
        if (!self._webAudioCtx || self._webAudioCtx.state === 'closed') {
          const AudioCtx = global.AudioContext || global.webkitAudioContext;
          if (AudioCtx) self._webAudioCtx = new AudioCtx();
        }
        if (self._webAudioCtx?.state === 'suspended') {
          self._webAudioCtx.resume().catch(() => {});
        }
      } catch (_eCtxInit) {}

      let nextStartTime = 0;
      let lastEndPromise = Promise.resolve(true);
      let fallbackChain = Promise.resolve(true);

      const enqueueSamples = (samples, sampleRate, speed = 1.0, onStart = null, opts = {}) => {
        if (myToken !== self.activeToken || !samples?.length) return;
        const ctx = self._webAudioCtx;
        if (!ctx || ctx.state === 'closed') {
          const wavBlob = NS.giongDangAudio?.encodeFloat32ToWavBlob?.(samples, sampleRate || 24000);
          if (wavBlob) {
            fallbackChain = fallbackChain.then(async () => {
              if (myToken !== self.activeToken) return;
              if (typeof onStart === 'function') onStart();
              await self._playAudioBlob(wavBlob, speed, myToken);
            });
          }
          return;
        }
        try {
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          const rate = Math.max(0.75, Math.min(1.45, Number(speed) || 1.0));
          const sr = sampleRate || 24000;
          // v201 PhanBienGemini: KHÔNG cắt fade về 0 ở từng frame stream (engines.py đã overlap-add 12ms -> 0% gợn tách!)
          const smoothed = opts?.skipEdgeFade ? samples : self._applyMicroEdgeFade(samples, sr);
          const buf = ctx.createBuffer(1, smoothed.length, sr);
          buf.getChannelData(0).set(smoothed);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.playbackRate.value = rate;
          src.connect(ctx.destination);
          self._activeSources.add(src);

          const now = ctx.currentTime;
          const startAt = nextStartTime > now + 0.004 ? nextStartTime : now + 0.015;
          nextStartTime = startAt + buf.duration / rate;

          if (typeof onStart === 'function') {
            const delayMs = Math.max(0, (startAt - now) * 1000);
            if (delayMs <= 12) {
              onStart();
            } else {
              const tid = setTimeout(() => {
                self._scheduledTimers.delete(tid);
                if (myToken === self.activeToken) onStart();
              }, delayMs);
              self._scheduledTimers.add(tid);
            }
          }

          lastEndPromise = new Promise((resolve) => {
            src.onended = () => {
              self._activeSources.delete(src);
              resolve(true);
            };
          });
          src.start(startAt);
        } catch (_eSched) {
          const wavBlob = NS.giongDangAudio?.encodeFloat32ToWavBlob?.(samples, sampleRate || 24000);
          if (wavBlob) {
            fallbackChain = fallbackChain.then(async () => {
              if (myToken !== self.activeToken) return;
              if (typeof onStart === 'function') onStart();
              await self._playAudioBlob(wavBlob, speed, myToken);
            });
          }
        }
      };

      const enqueueBlob = async (blob, speed = 1.0, onStart = null) => {
        if (myToken !== self.activeToken || !blob) return;
        const ctx = self._webAudioCtx;
        if (ctx && ctx.state !== 'closed') {
          try {
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});
            const ab = await blob.arrayBuffer();
            const decoded = await ctx.decodeAudioData(ab.slice(0));
            const ch = decoded.getChannelData(0);
            enqueueSamples(ch, decoded.sampleRate, speed, onStart);
            return;
          } catch (_eDecWa) {}
        }
        fallbackChain = fallbackChain.then(async () => {
          if (myToken !== self.activeToken) return;
          if (typeof onStart === 'function') onStart();
          await self._playAudioBlob(blob, speed, myToken);
        });
      };

      const waitDone = async () => {
        await fallbackChain;
        await lastEndPromise;
      };

      return { enqueueSamples, enqueueBlob, waitDone };
    }

    _unlockPlaybackAudio() {
      // v192: Mở khóa DUY NHẤT 1 HTMLAudioElement + 1 AudioContext ngay trong user gesture click
      // để trình duyệt (Chrome/Edge/Safari/Mobile) KHÔNG BAO GIỜ chặn câu #2..#500!
      try {
        if (!this._persistentAudioEl && typeof Audio === 'function') {
          this._persistentAudioEl = new Audio();
          this._persistentAudioEl.preload = 'auto';
          this._persistentAudioEl.playsInline = true;
        }
      } catch (_eA) {}
      try {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (AudioCtx) {
          if (!this._webAudioCtx || this._webAudioCtx.state === 'closed') {
            this._webAudioCtx = new AudioCtx();
          }
          if (this._webAudioCtx.state === 'suspended') {
            this._webAudioCtx.resume().catch(() => {});
          }
        }
      } catch (_eCtx) {}
    }

    stop() {
      this.activeToken += 1;
      this.isPlaying = false;
      try { NS.giongDangOrchestrator?.stop?.(true); } catch (_eOrch) {}
      try {
        if (this.currentAudio) {
          this.currentAudio.pause();
          this.currentAudio.removeAttribute('src');
          try { this.currentAudio.load(); } catch (_eL) {}
        }
      } catch (_eA) {}
      this._activeSources.forEach((src) => {
        try { src.stop(); } catch (_eS0) {}
      });
      this._activeSources.clear();
      this._scheduledTimers.forEach((tid) => clearTimeout(tid));
      this._scheduledTimers.clear();
      if (this.currentObjectUrl) {
        try { URL.revokeObjectURL(this.currentObjectUrl); } catch (_eR) {}
        this.currentObjectUrl = '';
      }
      try {
        global.speechSynthesis?.cancel?.();
      } catch (_eS) {}
    }

    async probeLocalGpuSidecar(baseUrl) {
      const cleanUrl = String(baseUrl || '').trim().replace(/\/+$/, '');
      const isHttpsPage = String(global.location?.protocol || '').toLowerCase() === 'https:';
      const isMobileUa = /android|iphone|ipad|ipod|mobile/i.test(String(global.navigator?.userAgent || ''));

      // Phát hiện ngay Mixed Content (Trang HTTPS gọi HTTP LAN 192.168.x.x bị trình duyệt chặn cứng)
      if (isHttpsPage && cleanUrl && /^http:\/\/(?!127\.0\.0\.1(?::|\/|$)|localhost(?::|\/|$))/i.test(cleanUrl)) {
        return {
          ok: false,
          errorCode: 'MIXED_CONTENT_LAN',
          reason:
            'Trình duyệt HTTPS chặn gọi địa chỉ HTTP nội bộ (192.168.x.x). Trên điện thoại hãy dùng link HTTPS Tunnel (https://*.trycloudflare.com), hoặc chuyển sang Chế độ Mobile Khóa 12 Chỉ Số (0-.BAT) / Cloud Clone!',
        };
      }

      const candidates = [];
      const pushCand = (u) => {
        const s = String(u || '').trim().replace(/\/+$/, '');
        if (s && !candidates.includes(s)) candidates.push(s);
      };
      if (cleanUrl) pushCand(cleanUrl);
      if (!isMobileUa) {
        pushCand('http://127.0.0.1:7865');
        pushCand('http://localhost:7865');
      }
      if (!candidates.length) {
        return { ok: false, errorCode: 'NO_URL', reason: 'Chưa cấu hình địa chỉ máy chủ Giọng Thật.' };
      }

      let lastErrName = '';
      for (let i = 0; i < candidates.length; i += 1) {
        const url = candidates[i];
        const isLoopback = /^http:\/\/(127\.0\.0\.1|localhost)(?::|\/|$)/i.test(url);
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 3800);
          const fetchOpts = { method: 'GET', mode: 'cors', cache: 'no-store', signal: ctrl.signal };
          if (isHttpsPage && isLoopback) {
            fetchOpts.targetAddressSpace = 'loopback';
          }
          let res;
          try {
            res = await fetch(`${url}/health`, fetchOpts);
          } catch (_ePnaOpt) {
            if (fetchOpts.targetAddressSpace) {
              delete fetchOpts.targetAddressSpace;
              res = await fetch(`${url}/health`, fetchOpts);
            } else {
              throw _ePnaOpt;
            }
          }
          clearTimeout(t);
          if (!res.ok) continue;
          const data = await res.json().catch(() => ({}));
          return {
            ok: true,
            ready: data.ready !== false,
            stage: String(data.stage || 'ready'),
            progress: Number.isFinite(Number(data.progress)) ? Number(data.progress) : 100,
            resolvedUrl: url,
            gpuName: data.gpu || 'NVIDIA CUDA GPU',
            vramTotalMb: Number(data.vram_total_mb) || 0,
            device: data.device || 'cpu',
            totalRamGb: Number(data.total_ram_gb) || 0,
            availableRamGb: Number(data.available_ram_gb) || 0,
            cpuLogicalThreads: Number(data.cpu_logical_threads) || 0,
            parallelSlots: Number(data.parallel_slots) || 0,
            maxTurboSlots: Number(data.max_turbo_slots) || 0,
            gpuBatchSize: Number(data.gpu_batch_size) || 12,
            batchEndpointReady: Boolean(data.batch_endpoint_ready),
            driverVersion: data.driver_version || '',
            driverUpgradeHint: data.driver_upgrade_hint || '',
            engines: data.engines || ['vieneu_tts_vi'],
            engineDetails: Array.isArray(data.engine_details) ? data.engine_details : [],
            lanUrls: Array.isArray(data.lan_urls) ? data.lan_urls : [],
            localUrl: data.local_url || url,
            tunnelUrl: String(data.tunnel_url || ''),
            pinRequired: Boolean(data.pin_required),
            acousticPostprocessReady: Boolean(data.acoustic_postprocess_ready),
            version: data.version || '2.1',
          };
        } catch (err) {
          lastErrName = err?.name || String(err?.message || '');
        }
      }

      if (isHttpsPage && !isMobileUa) {
        let lnaState = '';
        try {
          if (global.navigator?.permissions?.query) {
            const st = await global.navigator.permissions.query({ name: 'local-network-access' });
            lnaState = String(st?.state || '');
          }
        } catch (_ePerm) {}
        if (lnaState === 'denied') {
          return {
            ok: false,
            errorCode: 'LNA_PERMISSION_DENIED',
            reason:
              'Trình duyệt đang chặn quyền kết nối máy chủ cục bộ (Local Network Access). Hãy bấm biểu tượng ổ khóa / cài đặt cạnh thanh địa chỉ → bật "Truy cập mạng cục bộ (Local Network Access)" → tải lại trang!',
          };
        }
        return {
          ok: false,
          errorCode: 'PNA_OR_SERVER_OFFLINE',
          reason:
            lastErrName === 'AbortError'
              ? 'Máy chủ Local 7865 phản hồi quá chậm (timeout 3.8s).'
              : 'Không nối được tới http://127.0.0.1:7865 (nếu cửa sổ .BAT đã bật xanh, hãy bấm F5 tải lại trang để nhận bản vá kết nối mới hoặc bấm biểu tượng ổ khóa trên thanh địa chỉ Chrome → Cho phép "Truy cập mạng cục bộ / Local Network Access").',
        };
      }
      return {
        ok: false,
        errorCode: 'SERVER_OFFLINE',
        reason: lastErrName === 'AbortError' ? 'Hết thời gian chờ kết nối máy chủ Local.' : 'Chưa bật máy chủ Local 48kHz (cổng 7865).',
      };
    }

    async syncVoiceBankToSidecar(baseUrl, profileId, clips = [], sidecarPin = '') {
      const cleanUrl = String(baseUrl || '').trim().replace(/\/+$/, '');
      if (!cleanUrl) return { ok: false, reason: 'Chưa nhập địa chỉ máy chủ GPU.' };
      if (!Array.isArray(clips) || !clips.length) {
        return { ok: false, reason: 'Bạn chưa thu mẫu giọng nào để đồng bộ.' };
      }
      try {
        const fd = new FormData();
        for (let i = 0; i < clips.length; i += 1) {
          const c = clips[i];
          if (c?.wavBlob) {
            fd.append('ref_audio', c.wavBlob, `${c.anchorId}.wav`);
            fd.append(
              'ref_meta',
              JSON.stringify({
                anchorId: c.anchorId,
                promptText: c.promptText || '',
                lang: c.lang || 'vi',
              })
            );
          }
        }
        const headers = sidecarPin ? { 'X-GD-Bridge-Pin': String(sidecarPin).trim() } : undefined;
        const res = await fetch(
          `${cleanUrl}/api/v1/profiles/${encodeURIComponent(profileId || 'default')}/sync-bank`,
          { method: 'POST', headers, body: fd }
        );
        if (!res.ok) return { ok: false, reason: `HTTP ${res.status}` };
        const data = await res.json().catch(() => ({}));
        return { ok: true, savedCount: Number(data.saved_count) || clips.length };
      } catch (err) {
        return { ok: false, reason: err?.message || 'Không kết nối được máy chủ GPU.' };
      }
    }

    async trainUserVoiceOnSidecar(baseUrl, profileId, lang, clips = [], existingEmbeddingB64 = '', sidecarPin = '') {
      const cleanUrl = String(baseUrl || '').trim().replace(/\/+$/, '');
      if (!cleanUrl) return { ok: false, reason: 'Chưa cấu hình địa chỉ máy chủ Tạo Giọng Local.' };
      if (!existingEmbeddingB64 && (!Array.isArray(clips) || !clips.length)) {
        return { ok: false, reason: 'Cần có mẫu ghi âm để tạo giọng thật.' };
      }
      try {
        const fd = new FormData();
        fd.append('lang', lang || 'vi');
        if (existingEmbeddingB64) fd.append('embedding_b64', existingEmbeddingB64);
        for (let i = 0; i < clips.length; i += 1) {
          const c = clips[i];
          if (c?.wavBlob) {
            fd.append('ref_audio', c.wavBlob, `${c.anchorId}.wav`);
            fd.append(
              'ref_meta',
              JSON.stringify({
                anchorId: c.anchorId,
                promptText: c.promptText || '',
                lang: c.lang || lang || 'vi',
              })
            );
          }
        }
        const headers = sidecarPin ? { 'X-GD-Bridge-Pin': String(sidecarPin).trim() } : undefined;
        const res = await fetch(
          `${cleanUrl}/api/v1/profiles/${encodeURIComponent(profileId || 'voice_giongdang_primary')}/train-voice`,
          { method: 'POST', headers, body: fd }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          return { ok: false, reason: data.detail || `HTTP ${res.status}` };
        }
        return {
          ok: true,
          engine: data.engine || 'openvoice_v2_clone',
          embeddingB64: data.embedding_b64 || existingEmbeddingB64 || '',
          samplesUsed: Number(data.samples_used || data.total_bank_clips || clips.length),
        };
      } catch (err) {
        return {
          ok: false,
          reason: 'Chưa bật máy chủ Tạo Giọng Local (chạy tệp Mo_Giong_Dang_Local_GPU.bat trên máy tính).',
        };
      }
    }

    /**
     * Tổng hợp & Phát trọn vẹn bản kịch bản ngữ khí đã đạo diễn với:
     * 1. KHÓA 1 GIỌNG DUY NHẤT (không đổi giọng giữa câu).
     * 2. LÁ CHẮN GIỌNG THẬT (`strictRealVoiceOnly`): Cấm âm thầm phát giọng AI hệ thống khi người dùng
     *    đã thu/tạo giọng riêng mà chưa bật máy chủ Tạo Giọng Thật!
     */
    async synthesizeAndPlay(plan, options = {}) {
      if (!Array.isArray(plan) || !plan.length) return { ok: false, engine: 'none', isCloned: false };
      this.stop();
      this._unlockPlaybackAudio();
      const myToken = this.activeToken;
      this.isPlaying = true;

      const lang = options.lang || 'vi';
      const profile = options.profile || null;
      const clips = Array.isArray(options.clips) ? options.clips : [];
      const baseSpeed = Math.max(0.75, Math.min(1.45, Number(options.speed) || 1.0));
      const sidecarUrl = String(options.sidecarUrl || '').trim().replace(/\/+$/, '');
      const strictRealVoiceOnly = options.strictRealVoiceOnly !== false;
      const engineMode = String(options.engineMode || 'auto').trim();
      const cloudCfg = options.cloudClone || profile?.cloudClone || null;
      const onProgress = typeof options.onProgress === 'function' ? options.onProgress : () => {};
      const onSentenceActive = typeof options.onSentenceActive === 'function' ? options.onSentenceActive : () => {};
      const onComplete = typeof options.onComplete === 'function' ? options.onComplete : () => {};
      const rawFullText = String(options.rawText || plan.map((p) => p?.text || '').join('\n')).trim();
      const playMode = options.playMode || 'stream_when_ready';
      const speedTier = options.speedTier || 'auto';
      const showLoadingModal = options.showLoadingModal !== false;

      // === TẦNG 1 (v193): CLOUD TRUE VOICE CLONING (ELEVENLABS / FISH AUDIO / CARTESIA / GEMINI VOICES) ===
      let cloudFailureReason = '';
      let cloudFailureCode = '';
      const cloudBridge = NS.giongDangCloudClone;
      const wantsCloud =
        engineMode === 'elevenlabs' ||
        engineMode === 'fish_audio' ||
        engineMode === 'cartesia' ||
        engineMode === 'gemini_voices' ||
        (engineMode === 'auto' && cloudBridge?.isCloudCloneReady?.(cloudCfg));
      if (wantsCloud && cloudBridge) {
        const effectiveCloudCfg =
          engineMode !== 'auto'
            ? { ...(cloudCfg || {}), provider: engineMode }
            : cloudCfg;
        if (cloudBridge.isCloudCloneReady(effectiveCloudCfg)) {
          const cRes = await this._runViaCloudVoiceClone(plan, {
            cloudCfg: effectiveCloudCfg,
            lang,
            profile,
            baseSpeed,
            breathLevel: Number.isFinite(Number(options.breathLevel)) ? Number(options.breathLevel) : 0.55,
            voiceSeed: options.voiceSeed || effectiveCloudCfg.seed || profile?.lockedVoiceSeed || 104729,
            sidecarUrl,
            myToken,
            onProgress,
            onSentenceActive,
          });
          if (cRes?.ok && myToken === this.activeToken) {
            this.isPlaying = false;
            onComplete({
              engine: cRes.engine,
              engineLabel: cRes.engineLabel,
              isCloned: true,
              hasDownloadableAudio: Boolean(this.lastRenderedWavBlob),
            });
            return { ok: true, engine: cRes.engine, engineLabel: cRes.engineLabel, isCloned: true };
          }
          cloudFailureReason = cRes?.reason || 'Không tổng hợp được qua Cloud Voice Cloning.';
          cloudFailureCode = cRes?.errorCode || 'CLOUD_CLONE_ERROR';
          if (engineMode !== 'auto') {
            this.isPlaying = false;
            onComplete({
              engine: 'blocked_cloud_clone',
              isCloned: false,
              blocked: true,
              errorCode: cloudFailureCode,
              reason: cloudFailureReason,
              hasDownloadableAudio: false,
            });
            return { ok: false, engine: 'blocked_cloud_clone', isCloned: false, blocked: true, errorCode: cloudFailureCode, reason: cloudFailureReason };
          }
        } else if (engineMode !== 'auto') {
          const pName = cloudBridge.PROVIDERS?.[engineMode]?.shortLabel || engineMode;
          const msg = `Chưa đủ API Key hoặc Voice ID cho ${pName}. Hãy dán API Key rồi bấm "Lấy danh sách giọng" hoặc "Phân tích & Tạo voice_id (1 chạm)" ngay phía trên.`;
          this.isPlaying = false;
          onComplete({ engine: 'blocked_no_cloud_key', isCloned: false, blocked: true, errorCode: 'NO_CLOUD_CONFIG', reason: msg, hasDownloadableAudio: false });
          return { ok: false, engine: 'blocked_no_cloud_key', isCloned: false, blocked: true, errorCode: 'NO_CLOUD_CONFIG', reason: msg };
        }
      }

      // === TẦNG 2: MÁY CHỦ TẠO GIỌNG THẬT 0 ĐỒNG LOCAL (VIENEU-TTS 48KHZ / OPENVOICE v2 + HẬU KỲ 12 CHỈ SỐ) ===
      let sidecarFailureReason = '';
      const hasExplicitEmptySidecar = Object.prototype.hasOwnProperty.call(options, 'sidecarUrl') && String(options.sidecarUrl || '').trim() === '';
      if (!hasExplicitEmptySidecar && (sidecarUrl || !/android|iphone|ipad|ipod|mobile/i.test(String(global.navigator?.userAgent || ''))) && options.preferSidecar !== false && (engineMode === 'auto' || engineMode === 'local_48khz')) {
        const probe = await this.probeLocalGpuSidecar(sidecarUrl || 'http://127.0.0.1:7865');
        if (myToken !== this.activeToken) return { ok: false, cancelled: true };
        if (probe.ok) {
          const activeSidecarUrl = probe.resolvedUrl || sidecarUrl || 'http://127.0.0.1:7865';
          const scRes = await this._runViaLocalGpuSidecar(plan, {
            sidecarUrl: activeSidecarUrl,
            sidecarPin: String(options.sidecarPin || '').trim(),
            sidecarDevice: probe.device || 'cpu',
            sidecarHealth: probe,
            speedTier,
            lang,
            profile,
            clips,
            baseSpeed,
            voiceSeed: options.voiceSeed || profile?.lockedVoiceSeed || 0,
            breathLevel: Number.isFinite(Number(options.breathLevel)) ? Number(options.breathLevel) : 0.55,
            myToken,
            rawText: rawFullText,
            precomputedDoc: options.precomputedDoc || null,
            hasAiScript: Boolean(options.hasAiScript),
            phoneticMode: String(options.phoneticMode || 'A').toUpperCase() === 'B' ? 'B' : 'A',
            startIndex: options.startIndex,
            endIndex: options.endIndex,
            rangeOnly: Boolean(options.rangeOnly),
            isStaleFn: options.isStaleFn,
            playMode,
            showLoadingModal,
            requireRealClone: strictRealVoiceOnly,
            onProgress,
            onSentenceActive,
          });
          if (myToken !== this.activeToken || scRes?.cancelled) return { ok: false, cancelled: true };
          if (scRes?.ok) {
            this.isPlaying = false;
            onComplete({
              engine: scRes.engine || 'vieneu_tts_vi',
              engineLabel: scRes.engineLabel || `🖥️ Máy tính cá nhân (Giọng thật liền mạch)`,
              isCloned: Boolean(scRes.isCloned),
              hasDownloadableAudio: Boolean(scRes.hasDownloadableAudio || this.lastRenderedWavBlob),
              jobHash: scRes.jobHash || '',
            });
            return { ok: true, engine: scRes.engine || 'vieneu_tts_vi', isCloned: Boolean(scRes.isCloned), jobHash: scRes.jobHash || '' };
          }
          sidecarFailureReason = scRes?.reason || 'Không tổng hợp được giọng thật trên máy chủ Local.';
        } else {
          sidecarFailureReason = probe?.reason || 'Chưa bật máy chủ Tạo Giọng Local (Mo_Giong_Dang_Local_GPU.bat).';
        }
      } else {
        sidecarFailureReason = 'Chưa cấu hình địa chỉ máy chủ Tạo Giọng Local.';
      }
      if (myToken !== this.activeToken) return { ok: false, cancelled: true };
      if (engineMode === 'local_48khz') {
        this.isPlaying = false;
        onComplete({ engine: 'blocked_local_offline', isCloned: false, blocked: true, errorCode: 'LOCAL_OFFLINE', reason: sidecarFailureReason, hasDownloadableAudio: false });
        return { ok: false, engine: 'blocked_local_offline', isCloned: false, blocked: true, errorCode: 'LOCAL_OFFLINE', reason: sidecarFailureReason };
      }

      // === TẦNG 2B (v207): CHẾ ĐỘ MOBILE / ĐIỆN THOẠI ĐỘC LẬP 0-.BAT · 0 API KEY (NAM/NỮ + CEPSTRAL FORMANT!) ===
      const isMobileEnv = /android|iphone|ipad|ipod|mobile/i.test(String(global.navigator?.userAgent || '')) || Number(global.innerWidth || 1024) < 768;
      const hasAnalyzedVoiceData = Boolean(profile?.acousticPassport || profile?.timbreProfile || clips.length > 0);
      const wantsMobileLockedMode =
        engineMode === 'mobile_locked_acoustic' ||
        (engineMode === 'auto' && isMobileEnv);

      if (wantsMobileLockedMode && myToken === this.activeToken) {
        const btM = NS.giongDangBrowserTransfer;
        let tpM = profile?.timbreProfile || null;
        if (!tpM && clips.length > 0 && btM?.extractTimbreProfileFromClips) {
          try { tpM = await btM.extractTimbreProfileFromClips(clips); if (profile) profile.timbreProfile = tpM; } catch (_eTpM) {}
        }
        if (!tpM && (profile?.acousticPassport?.medianF0Hz || profile?.fingerprint?.medianF0Hz)) {
          tpM = {
            version: 'v207_passport_timbre',
            medianF0Hz: Number(profile.acousticPassport?.medianF0Hz || profile.fingerprint?.medianF0Hz) || 155,
            genderRegister: profile.acousticPassport?.genderRegister || '',
            spectralBandsDb: null,
          };
        }
        // v210: Trích vector màu giọng thật 256 chiều (OpenVoice v2 ONNX — chỉ tải 3.3 MB tone_extract rồi giải phóng RAM!)
        let targetSpeakerEmbedding = null;
        const ov2 = NS.giongDangOpenVoiceOnnx;
        if (ov2?.canRunNeuralVcOnDevice?.().ok && clips.length > 0 && myToken === this.activeToken) {
          try {
            onProgress({ pct: 6, label: '🧬 Đang học dấu vân giọng thật từ các đoạn thu của bạn...' });
            const embRes = await ov2.extractSpeakerEmbeddingFromClips(clips, {
              profileId: profile?.id || 'default',
              onProgress,
            });
            if (embRes?.ok && embRes.embedding?.length >= 256) {
              targetSpeakerEmbedding = embRes.embedding;
            }
          } catch (_eOv2) {
            // Rơi êm về Delta-EQ + Cepstral Formant 72% đã nâng cấp
          }
        }
        // v210: Chạy bộ đọc đa ngôn ngữ trên thiết bị (6 ngôn ngữ VI/EN/ZH-CN/ZH-TW/KO/JA + chuyển màu giọng OpenVoice v2 ONNX!)
        if ((NS.giongDangOrchestrator || NS.giongDangOfflineWasm?.synthesizeSentenceOffline) && myToken === this.activeToken) {
          const oRes = await this._runViaOfflineWasmVoiceTransfer(plan, {
            lang,
            profile,
            clips,
            timbreProfile: tpM,
            targetSpeakerEmbedding,
            acousticPassport: profile?.acousticPassport || null,
            baseSpeed,
            rawText: rawFullText,
            precomputedDoc: options.precomputedDoc || null,
            hasAiScript: Boolean(options.hasAiScript),
            phoneticMode: String(options.phoneticMode || 'A').toUpperCase() === 'B' ? 'B' : 'A',
            startIndex: options.startIndex,
            endIndex: options.endIndex,
            rangeOnly: Boolean(options.rangeOnly),
            isStaleFn: options.isStaleFn,
            playMode,
            speedTier,
            showLoadingModal,
            voiceSeed: options.voiceSeed || profile?.lockedVoiceSeed || 101,
            breathLevel: Number.isFinite(Number(options.breathLevel)) ? Number(options.breathLevel) : 0.55,
            myToken,
            onProgress,
            onSentenceActive,
          });
          if (oRes?.ok && myToken === this.activeToken) {
            this.isPlaying = false;
            const realNeuralConverted = Boolean(oRes.isCloned || oRes.anyClonedChunk);
            const honestLabel = realNeuralConverted
              ? '🧬 Giọng thật của bạn trên điện thoại (OpenVoice v2 · 6 ngôn ngữ)'
              : '🎙️ Giọng thật nội bộ trên điện thoại (Cepstral + EQ khớp giọng · Ngoại tuyến)';
            onComplete({
              engine: realNeuralConverted ? 'mobile_openvoice_v2_onnx' : 'mobile_offline_wasm_dsp',
              engineLabel: honestLabel,
              isCloned: realNeuralConverted,
              isSimulatedTimbre: !realNeuralConverted,
              hasDownloadableAudio: Boolean(oRes.hasDownloadableAudio || this.lastRenderedWavBlob),
              jobHash: oRes.jobHash || '',
            });
            return {
              ok: true,
              engine: realNeuralConverted ? 'mobile_openvoice_v2_onnx' : 'mobile_offline_wasm_dsp',
              isCloned: realNeuralConverted,
              jobHash: oRes.jobHash || '',
            };
          }
        }
        // Dự phòng phụ nếu Offline WASM không chạy được và máy đã có sẵn Gemini API Key
        if (tpM && btM?.transferAudioToUserTimbre && myToken === this.activeToken) {
          const bRes = await this._runViaBrowserTimbreTransfer(plan, {
            lang,
            profile,
            timbreProfile: tpM,
            acousticPassport: profile?.acousticPassport || null,
            baseSpeed,
            rawText: rawFullText,
            playMode,
            showLoadingModal,
            lockedAccent: options.lockedAccent || profile?.lockedAccent || 'north_hanoi',
            voiceSeed: options.voiceSeed || profile?.lockedVoiceSeed || 0,
            breathLevel: Number.isFinite(Number(options.breathLevel)) ? Number(options.breathLevel) : 0.55,
            myToken,
            onProgress,
            onSentenceActive,
          });
          if (bRes?.ok && myToken === this.activeToken) {
            this.isPlaying = false;
            onComplete({
              engine: 'mobile_locked_acoustic_wsola',
              engineLabel: '📱 Chế độ đọc trực tiếp trên điện thoại / trình duyệt (Giọng của bạn)',
              isCloned: true,
              isSimulatedTimbre: true,
              hasDownloadableAudio: Boolean(bRes.hasDownloadableAudio || this.lastRenderedWavBlob),
              jobHash: bRes.jobHash || '',
            });
            return { ok: true, engine: 'mobile_locked_acoustic_wsola', isCloned: true, jobHash: bRes.jobHash || '' };
          }
        }
      }

      // === LÁ CHẮN KHÓA GIỌNG THẬT TUYỆT ĐỐI (v194 CANONICAL VOICE LOCK) ===
      // v205 FIX: Nếu phiên này đã bị hủy bởi phiên đọc mới (Stale Token) -> return ngay, TUYỆT ĐỐI không bắn Toast chặn!
      if (myToken !== this.activeToken) return { ok: false, cancelled: true };
      if (strictRealVoiceOnly && engineMode === 'auto') {
        this.isPlaying = false;
        const lockedReason =
          cloudFailureReason ||
          sidecarFailureReason ||
          '🔒 Chưa kết nối được chế độ đọc giọng thật. Bạn có thể chọn "Đọc trực tiếp trên điện thoại / trình duyệt" trong Cài đặt đọc, hoặc kết nối dịch vụ giọng đọc nâng cao.';
        onComplete({
          engine: 'blocked_no_real_clone',
          engineLabel: '🔒 Đã giữ nguyên giọng thật của bạn',
          isCloned: false,
          blocked: true,
          errorCode: cloudFailureCode || 'STRICT_REAL_VOICE_REQUIRED',
          reason: lockedReason,
          hasDownloadableAudio: false,
        });
        return {
          ok: false,
          engine: 'blocked_no_real_clone',
          isCloned: false,
          blocked: true,
          errorCode: cloudFailureCode || 'STRICT_REAL_VOICE_REQUIRED',
          reason: lockedReason,
        };
      }

      // === TẦNG 2B (CHỈ CHẠY KHI NGƯỜI DÙNG CHỦ ĐỘNG CHỌN 'offline_wasm' HOẶC TẮT KHÓA GIỌNG THẬT) ===
      if (engineMode === 'offline_wasm' && myToken === this.activeToken) {
        const offRes = await this._runViaOfflineWasmVoiceTransfer(plan, {
          lang,
          profile,
          clips,
          targetSpeakerEmbedding:
            profile?.targetSpeakerEmbedding ||
            profile?.speakerEmbedding256 ||
            profile?.openVoiceEmbedding256 ||
            null,
          timbreProfile: profile?.timbreProfile || null,
          baseSpeed,
          rawText: rawFullText,
          precomputedDoc: options.precomputedDoc || null,
          startIndex: options.startIndex,
          endIndex: options.endIndex,
          rangeOnly: Boolean(options.rangeOnly),
          isStaleFn: options.isStaleFn,
          playMode,
          speedTier,
          showLoadingModal,
          voiceSeed: options.voiceSeed || profile?.lockedVoiceSeed || 101,
          breathLevel: Number.isFinite(Number(options.breathLevel)) ? Number(options.breathLevel) : 0.55,
          myToken,
          onProgress,
          onSentenceActive,
        });
        if (offRes?.ok && myToken === this.activeToken) {
          this.isPlaying = false;
          onComplete({
            engine: offRes.engine || 'offline_wasm_simulated',
            engineLabel: offRes.engineLabel || '📶 Chế độ đọc ngoại tuyến liền mạch trên máy',
            isCloned: false,
            isSimulatedTimbre: true,
            fallbackNote: 'Đang đọc liền mạch 100% trực tiếp trên máy (không cần mạng).',
            hasDownloadableAudio: Boolean(offRes.hasDownloadableAudio || this.lastRenderedWavBlob),
            jobHash: offRes.jobHash || '',
          });
          return { ok: true, engine: offRes.engine || 'offline_wasm_simulated', isCloned: false, isSimulatedTimbre: true, jobHash: offRes.jobHash || '' };
        }
        this.isPlaying = false;
        const msg = offRes?.reason || 'Chưa tải được gói đọc ngoại tuyến trên trình duyệt.';
        onComplete({ engine: 'blocked_offline_wasm', isCloned: false, blocked: true, errorCode: offRes?.errorCode || 'OFFLINE_WASM_ERROR', reason: msg, hasDownloadableAudio: false });
        return { ok: false, engine: 'blocked_offline_wasm', isCloned: false, blocked: true, reason: msg };
      }

      // === TẦNG 3 (CHỈ KHI NGƯỜI DÙNG TẮT strictRealVoiceOnly / BẤM ĐỌC TẠM AI) ===
      const bt = NS.giongDangBrowserTransfer;
      let timbreProfile = profile?.timbreProfile || null;
      if (!timbreProfile && clips.length > 0 && bt?.extractTimbreProfileFromClips) {
        try {
          onProgress({ pct: 8, label: '🔬 Đang trích xuất hồ sơ âm sắc từ mẫu giọng của bạn...' });
          timbreProfile = await bt.extractTimbreProfileFromClips(clips);
          if (profile) profile.timbreProfile = timbreProfile;
        } catch (_eTp) {}
      }
      if (!timbreProfile && profile?.fingerprint?.medianF0Hz) {
        timbreProfile = {
          version: 'v185_fingerprint_fallback',
          medianF0Hz: Number(profile.fingerprint.medianF0Hz) || 155,
          spectralBandsDb: null,
        };
      }

      let browserFailureReason = '';
      let browserFailureCode = '';
      if (!strictRealVoiceOnly && timbreProfile && bt?.transferAudioToUserTimbre && myToken === this.activeToken) {
        const browserRes = await this._runViaBrowserTimbreTransfer(plan, {
          lang,
          profile,
          timbreProfile,
          baseSpeed,
          lockedAccent: options.lockedAccent || profile?.lockedAccent || 'north_hanoi',
          voiceSeed: options.voiceSeed || profile?.lockedVoiceSeed || 0,
          breathLevel: Number.isFinite(Number(options.breathLevel)) ? Number(options.breathLevel) : 0.55,
          myToken,
          onProgress,
          onSentenceActive,
        });
        if (browserRes?.ok && myToken === this.activeToken) {
          this.isPlaying = false;
          onComplete({
            engine: 'browser_timbre_transfer',
            engineLabel: '🔊 Giọng đọc trình duyệt (mô phỏng)',
            isCloned: false,
            isSimulatedTimbre: true,
            fallbackNote: 'Đang đọc bằng giọng mô phỏng trực tiếp trên trình duyệt.',
            hasDownloadableAudio: Boolean(this.lastRenderedWavBlob),
          });
          return { ok: true, engine: 'browser_timbre_transfer', isCloned: false, isSimulatedTimbre: true };
        }
        browserFailureReason = browserRes?.reason || '';
        browserFailureCode = browserRes?.errorCode || '';
      }

      // === TẦNG 3B: CHỈ fallback OSS Offline khi strictRealVoiceOnly === false ===
      if (!strictRealVoiceOnly && myToken === this.activeToken && (NS.giongDangOrchestrator || NS.giongDangOfflineWasm?.synthesizeSentenceOffline)) {
        const offAutoRes = await this._runViaOfflineWasmVoiceTransfer(plan, {
          lang,
          profile,
          clips,
          targetSpeakerEmbedding:
            profile?.targetSpeakerEmbedding ||
            profile?.speakerEmbedding256 ||
            profile?.openVoiceEmbedding256 ||
            null,
          timbreProfile,
          baseSpeed,
          rawText: rawFullText,
          precomputedDoc: options.precomputedDoc || null,
          startIndex: options.startIndex,
          endIndex: options.endIndex,
          rangeOnly: Boolean(options.rangeOnly),
          isStaleFn: options.isStaleFn,
          playMode,
          speedTier,
          showLoadingModal,
          voiceSeed: options.voiceSeed || profile?.lockedVoiceSeed || 101,
          breathLevel: Number.isFinite(Number(options.breathLevel)) ? Number(options.breathLevel) : 0.55,
          myToken,
          onProgress,
          onSentenceActive,
        });
        if (offAutoRes?.ok && myToken === this.activeToken) {
          this.isPlaying = false;
          onComplete({
            engine: offAutoRes.engine || 'offline_wasm_simulated',
            engineLabel: '📶 Giọng đọc ngoại tuyến liền mạch trên máy',
            isCloned: false,
            isSimulatedTimbre: true,
            fallbackNote: 'Đang đọc liền mạch trực tiếp trên máy (không cần mạng).',
            hasDownloadableAudio: Boolean(offAutoRes.hasDownloadableAudio || this.lastRenderedWavBlob),
            jobHash: offAutoRes.jobHash || '',
          });
          return { ok: true, engine: offAutoRes.engine || 'offline_wasm_simulated', isCloned: false, isSimulatedTimbre: true, jobHash: offAutoRes.jobHash || '' };
        }
      }

      // === TẦNG 4 (v194 — CẤM TUYỆT ĐỐI RƠI VỀ GIỌNG GOOGLE TRONG LUỒNG GIỌNG CỦA BẠN!):
      // CHỈ cho phép phát giọng hệ thống khi người dùng BẤM THẲNG nút "🔊 Đọc tạm AI" (`allowSystemAiFallback === true`)!
      if (options.allowSystemAiFallback === true && !strictRealVoiceOnly && myToken === this.activeToken && (browserFailureCode === 'RATE_LIMIT_429' || browserFailureCode === 'NO_API_KEY' || browserFailureCode === 'NETWORK_ERROR' || browserFailureCode === 'TIMEOUT' || !timbreProfile)) {
        try {
          onProgress({
            pct: 45,
            label: '⚡ Đang chuyển sang Giọng Dự Phòng trình duyệt (do bạn đã tắt khóa Chỉ dùng Giọng Thật)...',
          });
          const fbRes = await this._runViaLockedSingleVoiceFallback(plan, {
            lang,
            profile,
            baseSpeed,
            myToken,
            onProgress,
            onSentenceActive,
          });
          if (fbRes?.ok && myToken === this.activeToken) {
            this.isPlaying = false;
            const note = 'Đang đọc bằng giọng mặc định của trình duyệt.';
            onComplete({
              engine: fbRes.engine || 'zero_key_neural_fallback',
              engineLabel: '🔊 Giọng mặc định trình duyệt',
              isCloned: false,
              fallbackNote: note,
              hasDownloadableAudio: false,
            });
            return { ok: true, engine: fbRes.engine || 'zero_key_neural_fallback', isCloned: false, fallbackNote: note };
          }
        } catch (_eFb3) {}
      }

      if (myToken !== this.activeToken) return { ok: false, cancelled: true };
      this.isPlaying = false;
      const friendlyReason = !timbreProfile
        ? 'Bạn chưa tạo hoặc chưa nhập gói giọng (.zip) của mình.'
        : cloudFailureReason ||
          (strictRealVoiceOnly
            ? `${browserFailureReason || sidecarFailureReason || 'Chưa kết nối được chế độ đọc giọng thật.'} Hãy chuyển sang "Đọc trực tiếp trên điện thoại / trình duyệt" trong Cài đặt đọc.`
            : browserFailureReason || 'Chưa tạo được âm thanh.');
      onComplete({
        engine: 'blocked_no_real_clone',
        isCloned: false,
        blocked: true,
        errorCode: !timbreProfile ? 'NO_VOICE_PACK' : browserFailureCode || 'GUIDE_ERROR',
        reason: friendlyReason,
        hasDownloadableAudio: false,
      });
      return {
        ok: false,
        engine: 'blocked_no_real_clone',
        isCloned: false,
        blocked: true,
        errorCode: !timbreProfile ? 'NO_VOICE_PACK' : browserFailureCode || 'GUIDE_ERROR',
        reason: friendlyReason,
      };
    }

    async _runViaCloudVoiceClone(plan, ctx) {
      const bridge = NS.giongDangCloudClone;
      const bt = NS.giongDangBrowserTransfer;
      if (!bridge) return { ok: false, errorCode: 'MISSING_BRIDGE', reason: 'Chưa nạp cầu nối Cloud Voice Cloning.' };
      const provider = String(ctx.cloudCfg?.provider || 'elevenlabs');
      const pMeta = bridge.PROVIDERS?.[provider] || { shortLabel: provider };

      const totalChars = plan.reduce((acc, it) => acc + String(it?.text || '').length, 0);
      const stitchWholeBeforePlay = totalChars <= 3500;
      const batches = this._splitPlanIntoAdaptiveBatches(plan, { firstMaxChars: stitchWholeBeforePlay ? 680 : 280, nextMaxChars: 720 });
      const scheduler = this._createGaplessScheduler(ctx.myToken);
      const chunks = [];
      let sampleRate = 44100;
      let startedPlaying = false;

      const synthesizeTextWithRetry = async (segText, prevText, nextText, bIdx, allowSplit = true) => {
        // v201: Khóa cache bất biến tốc độ (luôn cache ở tốc độ chuẩn -> đổi tốc độ vẫn hit cache 100%!)
        const segCacheKey = hashCacheKey(
          `${provider}::${ctx.cloudCfg?.voiceId || ''}::${ctx.cloudCfg?.modelId || ''}::${ctx.lang}::${segText}`
        );
        const cachedBlob = await canonicalAudioCache.get(segCacheKey);
        if (cachedBlob) {
          const decCached = bt?.decodeAudioBlobToMono ? await bt.decodeAudioBlobToMono(cachedBlob).catch(() => null) : null;
          return {
            ok: true,
            blob: cachedBlob,
            samples: decCached?.samples || null,
            sampleRate: decCached?.sampleRate || 44100,
            fromCache: true,
          };
        }

        const retryWaits = [1400, 2800, 4500];
        let res = null;
        for (let att = 0; att <= retryWaits.length; att += 1) {
          if (ctx.myToken !== this.activeToken) return { ok: false, errorCode: 'CANCELLED', reason: 'Đã dừng.' };
          res = await bridge.synthesizeSegment(ctx.cloudCfg, {
            text: segText,
            previousText: prevText,
            nextText,
            speed: ctx.baseSpeed,
            seed: ctx.voiceSeed,
            lang: ctx.lang,
            sidecarUrl: ctx.sidecarUrl,
          });
          if (res?.ok) break;
          if (att < retryWaits.length) {
            ctx.onProgress({
              pct: Math.round(10 + ((bIdx + 0.35) / batches.length) * 82),
              label: `⏳ ${pMeta.shortLabel} tạm bận — thử lại lần ${att + 1}/${retryWaits.length} (giữ nguyên giọng thật)...`,
            });
            await new Promise((r) => setTimeout(r, retryWaits[att]));
          }
        }

        if (res?.ok && res.blob) {
          canonicalAudioCache.put(segCacheKey, res.blob).catch(() => {});
          return res;
        }

        // Tự tách đôi đoạn nếu vẫn lỗi để tuyệt đối không làm rớt câu nào!
        if (allowSplit && ctx.myToken === this.activeToken) {
          const halves = this._splitTextInHalfSafely(segText);
          if (halves.length === 2) {
            const r1 = await synthesizeTextWithRetry(halves[0], prevText, halves[1], bIdx, false);
            const r2 = r1?.ok ? await synthesizeTextWithRetry(halves[1], halves[0], nextText, bIdx, false) : null;
            if (r1?.ok && r2?.ok && r1.samples?.length && r2.samples?.length) {
              const sr = r1.sampleRate || r2.sampleRate || 44100;
              const merged = bt?.concatSegmentsClean
                ? bt.concatSegmentsClean([{ samples: r1.samples, pauseAfterMs: 80 }, { samples: r2.samples, pauseAfterMs: 0 }], sr, 12)
                : new Float32Array([...r1.samples, ...r2.samples]);
              return { ok: true, samples: merged, sampleRate: sr };
            }
          }
        }
        return res || { ok: false, reason: 'Lỗi tổng hợp Cloud.' };
      };

      const synthesizeOneBatch = async (b) => {
        const batch = batches[b];
        const prevText = b > 0 ? batches[b - 1].text : '';
        const nextText = b < batches.length - 1 ? batches[b + 1].text : '';
        return synthesizeTextWithRetry(batch.text, prevText, nextText, b, true);
      };

      const inflight = new Map();
      const ensureBatchPromise = (idx) => {
        if (idx >= batches.length) return null;
        if (!inflight.has(idx)) {
          inflight.set(idx, synthesizeOneBatch(idx));
        }
        return inflight.get(idx);
      };

      // Prefetch cụm 0 & cụm 1 ngay từ lúc bắt đầu (tối đa 1 lô dẫn trước để chống 429)
      ensureBatchPromise(0);
      if (batches.length > 1) ensureBatchPromise(1);

      for (let b = 0; b < batches.length; b += 1) {
        if (ctx.myToken !== this.activeToken) return { ok: false, errorCode: 'CANCELLED', reason: 'Đã dừng.' };
        const batch = batches[b];
        ctx.onProgress({
          pct: Math.round(10 + ((b + 0.35) / batches.length) * 82),
          label: stitchWholeBeforePlay
            ? `⏳ Đang chuẩn bị giọng đọc liền mạch (${b + 1}/${batches.length})...`
            : startedPlaying
            ? `🎙️ Đang đọc liền mạch & tải trước đoạn ${b + 1}/${batches.length}...`
            : `⏳ Đang chuẩn bị giọng đọc qua ${pMeta.shortLabel} (${b + 1}/${batches.length})...`,
        });

        const res = await ensureBatchPromise(b);
        inflight.delete(b);
        if (b + 1 < batches.length) ensureBatchPromise(b + 1);

        if (!res?.ok) {
          // v203 Zero-Skip: không bao giờ bỏ qua câu lỗi lặng lẽ -> thử dự phòng OSS cục bộ cho riêng đoạn này!
          if (NS.giongDangOfflineWasm?.synthesizeSentenceOffline && ctx.myToken === this.activeToken) {
            const fbCloud = await NS.giongDangOfflineWasm.synthesizeSentenceOffline({ text: batch.text, lang: ctx.lang || 'vi' }).catch(() => null);
            if (fbCloud?.ok && fbCloud.samples?.length) {
              sampleRate = fbCloud.sampleRate || 22050;
              chunks.push({ samples: fbCloud.samples, pauseAfterMs: batch.pauseAfterMs });
              if (!stitchWholeBeforePlay) {
                startedPlaying = true;
                scheduler.enqueueSamples(fbCloud.samples, sampleRate, 1.0, () => ctx.onSentenceActive(batch.indices[0] ?? b));
              }
              continue;
            }
          }
          if (chunks.length === 0 && !startedPlaying) return res || { ok: false, reason: 'Không tạo được âm thanh.' };
          continue;
        }
        let segSamples = res.samples;
        let segSr = res.sampleRate || 44100;
        if ((!segSamples || !segSamples.length) && res.blob && bt?.decodeAudioBlobToMono) {
          const dec = await bt.decodeAudioBlobToMono(res.blob).catch(() => null);
          if (dec?.samples?.length) {
            segSamples = dec.samples;
            segSr = dec.sampleRate || 44100;
          }
        }
        if (segSamples && segSamples.length > 0) {
          sampleRate = segSr;
          chunks.push({ samples: segSamples, pauseAfterMs: batch.pauseAfterMs });
        }
        if (!stitchWholeBeforePlay) {
          startedPlaying = true;
          const firstIdx = batch.indices[0] || 0;
          if (segSamples && segSamples.length > 0) {
            const playSamples =
              b < batches.length - 1 && bt?.concatSegmentsWithBreath
                ? bt.concatSegmentsWithBreath(
                    [{ samples: segSamples, pauseAfterMs: batch.pauseAfterMs }, { samples: new Float32Array(24), pauseAfterMs: 0 }],
                    sampleRate,
                    Math.min(0.22, ctx.breathLevel * 0.35),
                    ctx.voiceSeed + firstIdx * 23
                  )
                : segSamples;
            scheduler.enqueueSamples(playSamples, sampleRate, 1.0, () => ctx.onSentenceActive(firstIdx));
          } else if (res.blob) {
            await scheduler.enqueueBlob(res.blob, 1.0, () => ctx.onSentenceActive(firstIdx));
          }
        }
      }

      if (!chunks.length && !startedPlaying) {
        return { ok: false, errorCode: 'NO_AUDIO', reason: `${pMeta.shortLabel} không tạo được âm thanh.` };
      }
      if (ctx.myToken !== this.activeToken) return { ok: false, errorCode: 'CANCELLED', reason: 'Đã dừng.' };

      if (chunks.length) {
        const stitched = bt?.concatSegmentsWithBreath
          ? bt.concatSegmentsWithBreath(chunks, sampleRate, Math.min(0.25, ctx.breathLevel * 0.4), ctx.voiceSeed)
          : bt?.concatSegmentsClean
          ? bt.concatSegmentsClean(chunks, sampleRate, 15)
          : chunks[0].samples;
        this.lastRenderedSamples = stitched;
        this.lastRenderedRate = sampleRate;
        if (NS.giongDangAudio?.encodeFloat32ToWavBlob) {
          this.lastRenderedWavBlob = NS.giongDangAudio.encodeFloat32ToWavBlob(stitched, sampleRate);
        }
        if (stitchWholeBeforePlay) {
          startedPlaying = true;
          scheduler.enqueueSamples(stitched, sampleRate, 1.0, () => ctx.onSentenceActive(plan[0]?.index || 0));
        }
      }

      const engineLabel = `🏆 ${pMeta.shortLabel} (Giọng của bạn)`;
      ctx.onProgress({ pct: 100, label: `🔊 Đang đọc liền mạch từ đầu tới cuối bằng giọng của bạn!` });
      await scheduler.waitDone();
      return { ok: true, engine: `cloud_${provider}`, engineLabel, isCloned: true };
    }

    async _runViaOfflineWasmVoiceTransfer(plan, ctx) {
      // v203: Chuyển toàn bộ luồng đọc trên máy sang GiongDangJobOrchestrator:
      // Đa luồng Worker Piper WASM + Pure-JS DSP + IndexedDB Checkpoint + 0% bỏ sót câu + Màn hình Loading ẩn nền!
      if (NS.giongDangOrchestrator?.startJob) {
        const rawText = String(ctx.rawText || plan.map((p) => p?.text || '').join('\n')).trim();
        const orchRes = await NS.giongDangOrchestrator.startJob(rawText, {
          lang: ctx.lang || 'vi',
          profile: ctx.profile || {},
          clips: ctx.clips || [],
          timbreProfile: ctx.timbreProfile || ctx.profile?.timbreProfile || null,
          targetSpeakerEmbedding: ctx.targetSpeakerEmbedding || null,
          baseSpeed: ctx.baseSpeed || 1.0,
          speedTier: ctx.speedTier || 'auto',
          voiceSeed: ctx.voiceSeed || ctx.profile?.lockedVoiceSeed || 101,
          precomputedDoc: ctx.precomputedDoc || null,
          startIndex: ctx.startIndex,
          endIndex: ctx.endIndex,
          rangeOnly: Boolean(ctx.rangeOnly),
          isStaleFn: ctx.isStaleFn,
          backendTier: 'browser_piper_wasm',
          engineLabel: ctx.targetSpeakerEmbedding
            ? '🎙️ Giọng thật của bạn trực tiếp trên điện thoại (OpenVoice v2)'
            : '📱 Đọc trực tiếp trên thiết bị (6 ngôn ngữ miễn phí)',
          playMode: ctx.playMode || 'stream_when_ready',
          showLoadingModal: ctx.showLoadingModal !== false,
          onProgress: ctx.onProgress,
          onSentenceActive: ctx.onSentenceActive,
        });
        if (orchRes?.ok) {
          this.lastRenderedJobHash = orchRes.jobHash || '';
          return orchRes;
        }
        return orchRes || { ok: false, errorCode: 'OFFLINE_ORCH_ERROR', reason: 'Chưa tạo được giọng đọc trên máy.' };
      }

      const off = NS.giongDangOfflineWasm;
      const bt = NS.giongDangBrowserTransfer;
      if (!off?.synthesizeSentenceOffline) {
        return { ok: false, errorCode: 'MISSING_OFFLINE_WASM', reason: 'Chưa tải gói đọc ngoại tuyến.' };
      }

      const effectiveSpeed = Math.max(0.8, Math.min(1.35, Number(ctx.baseSpeed || 1.0)));
      const voiceSeed = bt?.deriveVoiceSeed
        ? bt.deriveVoiceSeed(ctx.profile?.id || 'offline', ctx.voiceSeed || 101)
        : 101;
      const breathLevel = Number.isFinite(Number(ctx.breathLevel)) ? Number(ctx.breathLevel) : 0.55;

      // v200: Ghép trọn 1 dải âm thanh liên tục trước khi phát (<= 3500 ký tự) để TUYỆT ĐỐI không ngắt quãng giữa câu!
      const totalChars = plan.reduce((acc, it) => acc + String(it?.text || '').length, 0);
      const stitchWholeBeforePlay = totalChars <= 3500;
      const batches = this._splitPlanIntoAdaptiveBatches(plan, { firstMaxChars: stitchWholeBeforePlay ? 460 : 280, nextMaxChars: 480, lockSinglePersona: true });
      const scheduler = this._createGaplessScheduler(ctx.myToken);
      const chunks = [];
      let sampleRate = 22050;
      let startedPlaying = false;
      let usedEngineName = 'piper_wasm';

      const synthOfflineOne = async (segText, allowSplit = true) => {
        for (let att = 0; att < 2; att += 1) {
          if (ctx.myToken !== this.activeToken) return { ok: false, errorCode: 'CANCELLED' };
          const rawRes = await off.synthesizeSentenceOffline({
            text: segText,
            lang: ctx.lang || 'vi',
            onProgress: (p) => ctx.onProgress(p),
          });
          if (rawRes?.ok && rawRes.samples?.length) {
            let finalSamples = rawRes.samples;
            const sr = rawRes.sampleRate || 22050;
            if (bt?.transferAudioToUserTimbre && ctx.timbreProfile) {
              try {
                const conv = await bt.transferAudioToUserTimbre(rawRes.samples, sr, ctx.timbreProfile, {
                  lightweightMode: true,
                  profileId: ctx.profile?.id || 'default',
                  baseVoiceId: rawRes.voiceId || rawRes.engine || 'piper_wasm',
                  acousticPassport: ctx.acousticPassport || ctx.profile?.acousticPassport || null,
                });
                if (conv?.samples?.length) finalSamples = conv.samples;
              } catch (_eTr) {}
            }
            return { ok: true, samples: finalSamples, sampleRate: sr, engine: rawRes.engine || 'piper_wasm' };
          }
          if (att === 0) await new Promise((r) => setTimeout(r, 300));
        }
        if (allowSplit && ctx.myToken === this.activeToken) {
          const halves = this._splitTextInHalfSafely(segText);
          if (halves.length === 2) {
            const a = await synthOfflineOne(halves[0], false);
            const b = a?.ok ? await synthOfflineOne(halves[1], false) : null;
            if (a?.ok && b?.ok) {
              const sr = a.sampleRate || 22050;
              const merged = bt?.concatSegmentsClean
                ? bt.concatSegmentsClean([{ samples: a.samples, pauseAfterMs: 70 }, { samples: b.samples, pauseAfterMs: 0 }], sr, 12)
                : new Float32Array([...a.samples, ...b.samples]);
              return { ok: true, samples: merged, sampleRate: sr, engine: a.engine };
            }
          }
        }
        return { ok: false, errorCode: 'OFFLINE_SYNTH_FAILED', reason: 'Chế độ đọc ngoại tuyến chưa tạo được âm thanh.' };
      };

      let nextPromise = batches.length > 0 ? synthOfflineOne(batches[0].text, true) : null;
      for (let b = 0; b < batches.length; b += 1) {
        if (ctx.myToken !== this.activeToken) return { ok: false, errorCode: 'CANCELLED', reason: 'Đã dừng.' };
        const batch = batches[b];
        ctx.onProgress({
          pct: Math.round(8 + ((b + 0.3) / Math.max(1, batches.length)) * 84),
          label: stitchWholeBeforePlay
            ? `⏳ Đang chuẩn bị giọng đọc liền mạch (${b + 1}/${batches.length})...`
            : startedPlaying
            ? `🎙️ Đang đọc liền mạch đoạn ${b + 1}/${batches.length}...`
            : `⏳ Đang chuẩn bị đọc trên máy (${b + 1}/${batches.length})...`,
        });

        const res = await nextPromise;
        nextPromise = b + 1 < batches.length ? synthOfflineOne(batches[b + 1].text, true) : null;
        if (!res?.ok || !res.samples?.length) {
          if (chunks.length === 0) return res;
          continue;
        }

        usedEngineName = res.engine || usedEngineName;
        sampleRate = res.sampleRate || 22050;
        const finalSamples = res.samples;

        chunks.push({ samples: finalSamples, pauseAfterMs: batch.pauseAfterMs });

        if (!stitchWholeBeforePlay) {
          startedPlaying = true;
          const playSamples =
            b < batches.length - 1 && bt?.concatSegmentsWithBreath
              ? bt.concatSegmentsWithBreath(
                  [{ samples: finalSamples, pauseAfterMs: Math.min(220, batch.pauseAfterMs) }, { samples: new Float32Array(24), pauseAfterMs: 0 }],
                  sampleRate,
                  Math.min(0.28, breathLevel),
                  voiceSeed + b * 31
                )
              : finalSamples;

          const segIdx = batch.indices[0] ?? b;
          scheduler.enqueueSamples(playSamples, sampleRate, effectiveSpeed, () => ctx.onSentenceActive(segIdx));
        }
      }

      if (!chunks.length || ctx.myToken !== this.activeToken) {
        return { ok: false, errorCode: 'NO_AUDIO', reason: 'Chưa tạo được âm thanh đọc trên máy.' };
      }

      const stitched = bt?.concatSegmentsWithBreath
        ? bt.concatSegmentsWithBreath(chunks, sampleRate, breathLevel, voiceSeed)
        : bt?.concatSegmentsClean
        ? bt.concatSegmentsClean(chunks, sampleRate, 15)
        : chunks[0].samples;
      this.lastRenderedSamples = stitched;
      this.lastRenderedRate = sampleRate;
      this.lastRenderedWavBlob = NS.giongDangAudio?.encodeFloat32ToWavBlob?.(stitched, sampleRate) || null;

      if (stitchWholeBeforePlay) {
        startedPlaying = true;
        scheduler.enqueueSamples(stitched, sampleRate, effectiveSpeed, () => ctx.onSentenceActive(plan[0]?.index || 0));
      }

      const engineLabel = '📱 Chế độ đọc trực tiếp trên máy (miễn phí)';
      ctx.onProgress({ pct: 100, label: `🔊 Đang đọc liền mạch trọn bài (${plan.length} câu)!` });
      await scheduler.waitDone();
      return { ok: true, engine: `offline_${usedEngineName}`, engineLabel, isCloned: true, sentencesPlayed: chunks.length };
    }

    async _runViaLocalGpuSidecar(plan, ctx) {
      // v205: GiongDangJobOrchestrator đã tích hợp đầy đủ cả `/api/v1/synthesize-chunk` lẫn tương thích ngược
      // `/api/v1/synthesize` (chạy ngay kể cả khi Sidecar bản cũ chưa restart!), IndexedDB Checkpoint v205 và Luật Cấm Trộn Giọng!
      if (NS.giongDangOrchestrator?.startJob && ctx.sidecarUrl) {
        const rawText = String(ctx.rawText || plan.map((p) => p?.text || '').join('\n')).trim();
        const orchRes = await NS.giongDangOrchestrator.startJob(rawText, {
          lang: ctx.lang || 'vi',
          profile: ctx.profile || {},
          clips: ctx.clips || [],
          timbreProfile: ctx.profile?.timbreProfile || null,
          baseSpeed: ctx.baseSpeed || 1.0,
          voiceSeed: ctx.voiceSeed || ctx.profile?.lockedVoiceSeed || 101,
          sidecarUrl: ctx.sidecarUrl,
          sidecarPin: ctx.sidecarPin || '',
          sidecarDevice: ctx.sidecarDevice || 'cpu',
          sidecarHealth: ctx.sidecarHealth || null,
          speedTier: ctx.speedTier || 'auto',
          precomputedDoc: ctx.precomputedDoc || null,
          hasAiScript: Boolean(ctx.hasAiScript),
          phoneticMode: String(ctx.phoneticMode || 'A').toUpperCase() === 'B' ? 'B' : 'A',
          startIndex: ctx.startIndex,
          endIndex: ctx.endIndex,
          rangeOnly: Boolean(ctx.rangeOnly),
          isStaleFn: ctx.isStaleFn,
          backendTier: 'local_7865',
          engineLabel: /^https:\/\//i.test(String(ctx.sidecarUrl || ''))
            ? '🔗 Trạm Giọng Thật từ xa (HTTPS · Giọng thật 100%)'
            : '🖥️ Máy tính cá nhân (Giọng thật liền mạch)',
          requireRealClone: Boolean(ctx.requireRealClone),
          playMode: ctx.playMode || 'stream_when_ready',
          showLoadingModal: ctx.showLoadingModal !== false,
          onProgress: ctx.onProgress,
          onSentenceActive: ctx.onSentenceActive,
        });
        if (orchRes?.ok) {
          this.lastRenderedJobHash = orchRes.jobHash || '';
          return orchRes;
        }
        // v205 FIX: Nếu bị hủy bởi phiên mới, bị khóa giọng thật, hoặc thất bại rõ ràng -> trả thẳng KHÔNG chạy lặp luồng cũ!
        if (orchRes?.cancelled || orchRes?.blocked || orchRes?.errorCode === 'NOT_REAL_CLONE' || orchRes?.errorCode === 'ALL_CHUNKS_FAILED') {
          return orchRes;
        }
      }

      // v195: Ưu tiên Streaming nhị phân GDA1 thời gian thực (/api/v1/synthesize-stream) + WebAudio Lookahead Scheduler
      // Phát tiếng đầu tiên sau ~0.9s và nối liên tục toàn bài không khựng giữa các câu!
      const clipSig = (ctx.clips || [])
        .map((c) => `${c.anchorId}:${c.wavBlob?.size || 0}:${(c.promptText || '').length}`)
        .join('|');
      const syncKey = `${ctx.sidecarUrl}::${ctx.profile?.id || 'default'}::${clipSig}`;
      const buildFormData = (subPlan, forceUploadClips = false) => {
        const fd = new FormData();
        fd.append('profile_id', ctx.profile?.id || 'default');
        fd.append('lang', ctx.lang);
        fd.append('speed', String(ctx.baseSpeed));
        fd.append('engine_preference', ctx.enginePreference || 'auto');
        fd.append('require_real_clone', ctx.requireRealClone ? 'true' : 'false');
        fd.append('voice_seed', String(ctx.voiceSeed || ctx.profile?.lockedVoiceSeed || 0));
        fd.append('breath_level', String(Number.isFinite(Number(ctx.breathLevel)) ? Number(ctx.breathLevel) : 0.55));
        if (ctx.profile?.timbreProfile?.bestReferenceClipId || ctx.profile?.acousticPassport?.bestReferenceClipId) {
          fd.append(
            'preferred_anchor',
            String(ctx.profile.acousticPassport?.bestReferenceClipId || ctx.profile.timbreProfile?.bestReferenceClipId)
          );
        }
        if (ctx.profile?.speakerEmbeddingB64) {
          fd.append('embedding_b64', ctx.profile.speakerEmbeddingB64);
        }
        if (ctx.profile?.acousticPassport) {
          fd.append('acoustic_passport_json', JSON.stringify(ctx.profile.acousticPassport));
        }
        fd.append('plan_json', JSON.stringify(subPlan));
        if (forceUploadClips || !this._syncedSidecarBanks.has(syncKey)) {
          for (let i = 0; i < (ctx.clips || []).length; i += 1) {
            const c = ctx.clips[i];
            if (c?.wavBlob) {
              fd.append('ref_audio', c.wavBlob, `${c.anchorId}.wav`);
              fd.append('ref_meta', JSON.stringify({ anchorId: c.anchorId, promptText: c.promptText, lang: c.lang }));
            }
          }
        }
        return fd;
      };

      // --- KIỂM TRA CACHE ĐÃ LƯU SẴN (BẤT BIẾN TỐC ĐỘ — ĐỌC LẠI CHƯƠNG PHÁT NGAY < 80MS!) ---
      const fullPlanTextNorm = plan.map((it) => String(it?.text || '').trim()).join('\n');
      const localCacheKey = hashCacheKey(
        `local_48k::${ctx.profile?.id || 'default'}::${clipSig}::${ctx.lang}::${ctx.voiceSeed || 0}::${fullPlanTextNorm}`
      );
      const playbackRate = Math.max(0.75, Math.min(1.45, Number(ctx.baseSpeed) || 1.0));
      try {
        const cachedWav = await canonicalAudioCache.get(localCacheKey);
        if (cachedWav && ctx.myToken === this.activeToken) {
          const schedulerC = this._createGaplessScheduler(ctx.myToken);
          this.lastRenderedWavBlob = cachedWav;
          ctx.onProgress({ pct: 100, label: '⚡ Đang phát lại liền mạch ngay từ bộ nhớ đã lưu!' });
          await schedulerC.enqueueBlob(cachedWav, playbackRate, () => ctx.onSentenceActive(plan[0]?.index || 0));
          await schedulerC.waitDone();
          return { ok: true, engine: 'vieneu_tts_vi_cached', isCloned: true };
        }
      } catch (_eCacheL) {}

      // --- ĐƯỜNG CHÍNH: HTTP Binary Stream GDA1 + Gapless WebAudio Scheduler ---
      try {
        let streamRes = await fetch(`${ctx.sidecarUrl}/api/v1/synthesize-stream`, {
          method: 'POST',
          body: buildFormData(plan, false),
        });
        if (!streamRes.ok && (streamRes.status === 400 || streamRes.status === 404)) {
          this._syncedSidecarBanks.delete(syncKey);
          streamRes = await fetch(`${ctx.sidecarUrl}/api/v1/synthesize-stream`, {
            method: 'POST',
            body: buildFormData(plan, true),
          });
        }
        if (streamRes.ok && streamRes.body && typeof streamRes.body.getReader === 'function') {
          this._syncedSidecarBanks.add(syncKey);
          const engineHeader = streamRes.headers.get('x-giongdang-engine') || 'vieneu_tts_vi_stream';
          const backendHeader = String(streamRes.headers.get('x-giongdang-backend') || '').toLowerCase();
          const isCloned = String(streamRes.headers.get('x-giongdang-is-cloned') || 'true').toLowerCase() === 'true';
          const headerSr = Number(streamRes.headers.get('x-giong-dang-sample-rate') || streamRes.headers.get('x-giongdang-sample-rate') || 48000) || 48000;

          const reader = streamRes.body.getReader();
          const parser = new Gda1StreamParser();
          const scheduler = this._createGaplessScheduler(ctx.myToken);
          const recordedChunks = [];
          const pendingFrames = [];
          const rtfWindow = [];
          let streamSr = headerSr;
          let frameCount = 0;
          let activatedFirst = false;
          let bufferedAudioSec = 0;
          let totalAudioSec = 0;
          let lastFrameWallMs = performance.now();
          let firstFrameReceived = false;
          const totalChars = plan.reduce((acc, it) => acc + String(it?.text || '').length, 0);
          const estTotalAudioSec = Math.max(2.0, totalChars / 13.5);
          // v201 PhanBienGemini: Rolling Paragraph Buffer + Sliding-Window RTF (bỏ qua TTFA đầu, cửa sổ W <= 18s, tối đa 9.5s -> KHÔNG BAO GIỜ bắt đợi 300s trên bài dài!)
          const isCpuBackend = backendHeader === 'onnx_cpu';
          const windowW = Math.min(estTotalAudioSec, 18.0);
          let minPrebufferSec = isCpuBackend ? Math.min(4.2, Math.max(2.0, windowW * 0.25)) : 1.0;

          const flushPendingFrames = () => {
            while (pendingFrames.length > 0) {
              const pf = pendingFrames.shift();
              const isFirst = !activatedFirst;
              if (isFirst) {
                activatedFirst = true;
                ctx.onProgress({
                  pct: 72,
                  label: `🎙️ Đang đọc liền mạch từ đầu tới cuối bằng giọng của bạn!`,
                });
              }
              scheduler.enqueueSamples(
                pf.samples,
                pf.sr,
                playbackRate,
                isFirst ? () => ctx.onSentenceActive(plan[0]?.index || 0) : null,
                { skipEdgeFade: !isFirst }
              );
            }
          };

          ctx.onProgress({
            pct: 16,
            label: `⏳ Đang chuẩn bị giọng đọc mượt mà...`,
          });

          while (true) {
            if (ctx.myToken !== this.activeToken) {
              try { await reader.cancel(); } catch (_eRc) {}
              return { ok: false, reason: 'Đã dừng.' };
            }
            const { value, done } = await reader.read();
            if (done) break;
            const frames = parser.push(value);
            for (let f = 0; f < frames.length; f += 1) {
              const frame = frames[f];
              if (!frame.samples?.length) continue;
              const nowWall = performance.now();
              streamSr = frame.sampleRate || streamSr;
              recordedChunks.push(frame.samples);
              frameCount += 1;
              const frameSec = frame.samples.length / Math.max(8000, streamSr);
              totalAudioSec += frameSec;

              // Đo Sliding-Window RTF (bỏ qua TTFA của khung đầu tiên!)
              if (firstFrameReceived) {
                const dtWall = Math.max(0.01, (nowWall - lastFrameWallMs) / 1000);
                rtfWindow.push({ dtWall, frameSec });
                if (rtfWindow.length > 6) rtfWindow.shift();
              } else {
                firstFrameReceived = true;
              }
              lastFrameWallMs = nowWall;

              if (!activatedFirst) {
                pendingFrames.push({ samples: frame.samples, sr: streamSr });
                bufferedAudioSec += frameSec;
                if (rtfWindow.length >= 2) {
                  const sumW = rtfWindow.reduce((a, x) => a + x.dtWall, 0);
                  const sumA = rtfWindow.reduce((a, x) => a + x.frameSec, 0);
                  const rtfWin = sumW / Math.max(0.15, sumA);
                  if (rtfWin <= 0.85) {
                    minPrebufferSec = 0.95;
                  } else {
                    const needed = windowW * (1 - 0.82 / rtfWin) + 1.2;
                    minPrebufferSec = Math.min(9.5, Math.max(1.8, needed));
                  }
                }
                const bufPct = Math.min(68, Math.round(16 + (bufferedAudioSec / Math.max(0.5, minPrebufferSec)) * 52));
                ctx.onProgress({
                  pct: bufPct,
                  label: `⏳ Đang chuẩn bị giọng đọc mượt mà (${bufPct}%)...`,
                });
                if (bufferedAudioSec >= minPrebufferSec) {
                  flushPendingFrames();
                }
              } else {
                scheduler.enqueueSamples(frame.samples, streamSr, playbackRate, null, { skipEdgeFade: true });
              }
            }
          }

          if (ctx.myToken !== this.activeToken) return { ok: false, reason: 'Đã dừng.' };
          if (pendingFrames.length > 0) {
            flushPendingFrames();
          }
          if (frameCount > 0) {
            const totalLen = recordedChunks.reduce((acc, a) => acc + a.length, 0);
            const fullF32 = new Float32Array(totalLen);
            let off = 0;
            for (let i = 0; i < recordedChunks.length; i += 1) {
              fullF32.set(recordedChunks[i], off);
              off += recordedChunks[i].length;
            }
            this.lastRenderedSamples = fullF32;
            this.lastRenderedRate = streamSr;
            if (NS.giongDangAudio?.encodeFloat32ToWavBlob) {
              this.lastRenderedWavBlob = NS.giongDangAudio.encodeFloat32ToWavBlob(fullF32, streamSr);
              if (this.lastRenderedWavBlob && totalLen < streamSr * 180) {
                canonicalAudioCache.put(localCacheKey, this.lastRenderedWavBlob).catch(() => {});
              }
            }
            ctx.onProgress({ pct: 100, label: '🎙️ Đang đọc liền mạch trọn bài bằng giọng của bạn!' });
            await scheduler.waitDone();
            return { ok: true, engine: engineHeader.replace('_stream', ''), isCloned };
          }
        }
      } catch (_eStreamFallback) {
        // Rơi êm về /api/v1/synthesize nếu máy chủ Local là bản cũ chưa có /api/v1/synthesize-stream
      }

      // --- DỰ PHÒNG LIỀN MẠCH: /api/v1/synthesize ghép trọn 1 mạch (0% dừng giữa câu 1 và câu 2!) ---
      const totalCharsFallback = plan.reduce((acc, it) => acc + String(it?.text || '').length, 0);
      const stitchWholeFallback = totalCharsFallback <= 3500;
      const chunkGroups = [];
      if (stitchWholeFallback || plan.length <= 4) {
        chunkGroups.push(plan);
      } else {
        for (let i = 0; i < plan.length; i += 4) {
          chunkGroups.push(plan.slice(i, i + 4));
        }
      }

      const postGroup = async (subPlan, gIdx) => {
        for (let att = 0; att < 3; att += 1) {
          if (ctx.myToken !== this.activeToken) return { ok: false, reason: 'Đã dừng.' };
          try {
            const res = await fetch(`${ctx.sidecarUrl}/api/v1/synthesize`, {
              method: 'POST',
              body: buildFormData(subPlan, gIdx === 0 || att > 0),
            });
            if (!res.ok) {
              let detail = `HTTP ${res.status}`;
              try {
                const errJ = await res.json();
                if (errJ?.detail) detail = errJ.detail;
              } catch (_eJ) {}
              if (att < 2) {
                await new Promise((r) => setTimeout(r, 800 * (att + 1)));
                continue;
              }
              return { ok: false, reason: detail };
            }
            this._syncedSidecarBanks.add(syncKey);
            const engineHeader = res.headers.get('x-giongdang-engine') || 'vieneu_tts_vi';
            const isCloned = String(res.headers.get('x-giongdang-is-cloned') || 'true').toLowerCase() === 'true';
            const wavBlob = await res.blob();
            if (!wavBlob || wavBlob.size < 1000) {
              if (att < 2) {
                await new Promise((r) => setTimeout(r, 600));
                continue;
              }
              return { ok: false, reason: 'Âm thanh trả về rỗng.' };
            }
            return { ok: true, engine: engineHeader, isCloned, wavBlob };
          } catch (err) {
            if (att < 2) {
              await new Promise((r) => setTimeout(r, 800 * (att + 1)));
              continue;
            }
            return { ok: false, reason: err?.message || 'Lỗi mạng kết nối Trạm Local.' };
          }
        }
        return { ok: false, reason: 'Không tổng hợp được nhóm câu từ Trạm Local.' };
      };

      try {
        const scheduler = this._createGaplessScheduler(ctx.myToken);
        const inflight = new Map();
        const ensureGroup = (g) => {
          if (g >= chunkGroups.length) return null;
          if (!inflight.has(g)) inflight.set(g, postGroup(chunkGroups[g], g));
          return inflight.get(g);
        };
        ensureGroup(0);
        if (chunkGroups.length > 1) ensureGroup(1);

        let lastEngine = 'vieneu_tts_vi';
        let lastCloned = true;
        const decodedParts = [];
        let sampleRate = 48000;

        for (let g = 0; g < chunkGroups.length; g += 1) {
          if (ctx.myToken !== this.activeToken) return { ok: false, reason: 'Đã dừng.' };
          ctx.onProgress({
            pct: Math.round(10 + ((g + 0.4) / chunkGroups.length) * 85),
            label: `🎙️ Trạm Local 48kHz đang phát & tổng hợp song song đoạn ${g + 1}/${chunkGroups.length}...`,
          });
          const res = await ensureGroup(g);
          inflight.delete(g);
          if (g + 1 < chunkGroups.length) ensureGroup(g + 1);

          if (!res?.ok) {
            if (g === 0) return res;
            continue;
          }
          lastEngine = res.engine;
          lastCloned = res.isCloned;
          const firstIdx = chunkGroups[g][0]?.index || 0;
          if (chunkGroups.length === 1) {
            this.lastRenderedWavBlob = res.wavBlob;
          }
          if (NS.giongDangBrowserTransfer?.decodeAudioBlobToMono) {
            const dec = await NS.giongDangBrowserTransfer.decodeAudioBlobToMono(res.wavBlob).catch(() => null);
            if (dec?.samples?.length) {
              sampleRate = dec.sampleRate || 48000;
              decodedParts.push({ samples: dec.samples, pauseAfterMs: 140 });
              scheduler.enqueueSamples(dec.samples, sampleRate, 1.0, () => ctx.onSentenceActive(firstIdx));
              continue;
            }
          }
          await scheduler.enqueueBlob(res.wavBlob, 1.0, () => ctx.onSentenceActive(firstIdx));
        }

        if (decodedParts.length > 0 && NS.giongDangAudio?.encodeFloat32ToWavBlob) {
          const merged = NS.giongDangBrowserTransfer?.concatSegmentsClean
            ? NS.giongDangBrowserTransfer.concatSegmentsClean(decodedParts, sampleRate, 12)
            : decodedParts[0].samples;
          this.lastRenderedSamples = merged;
          this.lastRenderedRate = sampleRate;
          this.lastRenderedWavBlob = NS.giongDangAudio.encodeFloat32ToWavBlob(merged, sampleRate);
        }
        ctx.onProgress({ pct: 100, label: '🎙️ Đang phát trọn bài liền mạch bằng GIỌNG THẬT 48kHz của bạn!' });
        await scheduler.waitDone();
        return { ok: true, engine: lastEngine, isCloned: lastCloned };
      } catch (err) {
        return { ok: false, reason: err?.message || 'Lỗi kết nối máy chủ Tạo Giọng Local.' };
      }
    }

    async _runViaBrowserTimbreTransfer(plan, ctx) {
      const bt = NS.giongDangBrowserTransfer;
      if (!bt || typeof bt.fetchGeminiGuideAudioWithRetry !== 'function') {
        return { ok: false, errorCode: 'MISSING_ENGINE', reason: 'Chưa nạp lõi chuyển giọng trình duyệt.' };
      }
      const apiKey =
        NS.geminiRouter?.getEffectiveActiveKey?.() ||
        NS.geminiRouter?.getApiKey?.() ||
        '';
      if (!apiKey) {
        return {
          ok: false,
          errorCode: 'NO_API_KEY',
          reason: 'Chưa nhập mã kết nối Gemini. Hãy dán mã kết nối AI ở màn hình bắt đầu để dùng tính năng này.',
        };
      }

      const lockedVoice =
        ctx.timbreProfile?.recommendedGeminiVoice ||
        ctx.profile?.lockedGeminiVoice ||
        ctx.profile?.fingerprint?.lockedGeminiVoice ||
        (bt.pickClosestCleanBaseVoice
          ? bt.pickClosestCleanBaseVoice(ctx.timbreProfile?.medianF0Hz, ctx.timbreProfile?.spectralTiltDb)
          : Number(ctx.timbreProfile?.medianF0Hz) < 165
          ? 'Charon'
          : 'Aoede');

      const effectivePlaybackSpeed = Math.max(0.8, Math.min(1.35, Number(ctx.baseSpeed || 1.0)));
      const lockedAccent = ctx.lockedAccent || ctx.profile?.lockedAccent || 'north_hanoi';
      const voiceSeed = bt.deriveVoiceSeed
        ? bt.deriveVoiceSeed(ctx.profile?.id || lockedVoice, ctx.voiceSeed || ctx.profile?.lockedVoiceSeed || 0)
        : 101;
      const breathLevel = Number.isFinite(Number(ctx.breathLevel)) ? Number(ctx.breathLevel) : 0.55;

      // v200: Khóa cứng 1 giọng duy nhất & ghép trọn 1 dải âm thanh trước khi phát (<= 3500 ký tự) để 0% ngắt quãng từng câu!
      const totalCharsB = plan.reduce((acc, it) => acc + String(it?.text || '').length, 0);
      const stitchWholeBeforePlay = totalCharsB <= 3500;
      const batches = this._splitPlanIntoAdaptiveBatches(plan, { firstMaxChars: stitchWholeBeforePlay ? 680 : 320, nextMaxChars: 680, lockSinglePersona: true });
      const scheduler = this._createGaplessScheduler(ctx.myToken);
      const chunks = [];
      let sampleRate = 24000;
      let startedPlaying = false;
      const lockedNarratorCue = EMOTION_STYLE_MAP.neutral_warm.styleInstruction;

      const fetchAndTransferText = async (segText, bIdx, allowSplit = true) => {
        const retryWaits = [1800, 3500, 6000];
        let guideRes = null;
        for (let att = 0; att <= retryWaits.length; att += 1) {
          if (ctx.myToken !== this.activeToken) return { ok: false, errorCode: 'CANCELLED', reason: 'Đã dừng.' };
          guideRes = await bt.fetchGeminiGuideAudioWithRetry({
            apiKey,
            text: segText,
            lang: ctx.lang,
            voiceName: lockedVoice,
            lockedAccent,
            voiceSeed,
            profileId: ctx.profile?.id || 'default',
            styleInstruction: lockedNarratorCue,
            prosodyDna: ctx.timbreProfile,
            maxRetries: 2,
            timeoutMs: 24000,
            isCancelled: () => ctx.myToken !== this.activeToken,
            onRetryWait: (rAtt, rMax) => {
              ctx.onProgress({
                pct: Math.round(10 + ((bIdx + 0.2) / batches.length) * 82),
                label: `⏳ Đang chờ giãn nhịp API (thử lại ${rAtt}/${rMax}) — giữ nguyên giọng của bạn...`,
              });
            },
          });
          if (guideRes?.ok) break;
          if (att < retryWaits.length && ctx.myToken === this.activeToken) {
            ctx.onProgress({
              pct: Math.round(10 + ((bIdx + 0.25) / batches.length) * 82),
              label: `⏳ Tạm giãn nhịp đoạn ${bIdx + 1}/${batches.length} (lần ${att + 1}/${retryWaits.length}) để giữ 100% giọng cố định...`,
            });
            await new Promise((r) => setTimeout(r, retryWaits[att]));
          }
        }

        if (!guideRes?.ok) {
          if (allowSplit && ctx.myToken === this.activeToken) {
            const halves = this._splitTextInHalfSafely(segText);
            if (halves.length === 2) {
              const r1 = await fetchAndTransferText(halves[0], bIdx, false);
              const r2 = r1?.ok ? await fetchAndTransferText(halves[1], bIdx, false) : null;
              if (r1?.ok && r2?.ok && r1.samples?.length && r2.samples?.length) {
                const sr = r1.sampleRate || r2.sampleRate || 24000;
                const merged = bt.concatSegmentsClean
                  ? bt.concatSegmentsClean([{ samples: r1.samples, pauseAfterMs: 70 }, { samples: r2.samples, pauseAfterMs: 0 }], sr, 12)
                  : new Float32Array([...r1.samples, ...r2.samples]);
                return { ok: true, samples: merged, sampleRate: sr };
              }
            }
          }
          return { ok: false, errorCode: guideRes?.errorCode, reason: guideRes?.reason };
        }

        const sr = guideRes.sampleRate || 24000;
        const conv = await bt.transferAudioToUserTimbre(guideRes.samples, sr, ctx.timbreProfile, {
          lightweightMode: true,
          voiceName: lockedVoice,
          baseVoiceId: lockedVoice,
          profileId: ctx.profile?.id || 'default',
          acousticPassport: ctx.acousticPassport || ctx.profile?.acousticPassport || null,
        });
        return { ok: true, samples: conv.samples, sampleRate: sr };
      };

      // Hàng đợi tải trước đúng 1 lô kế tiếp (tuần tự -> KHÔNG bắn 3 request song song gây 429 ở câu 4!)
      let pendingNext = batches.length > 0 ? fetchAndTransferText(batches[0].text, 0, true) : null;

      for (let b = 0; b < batches.length; b += 1) {
        if (ctx.myToken !== this.activeToken) return { ok: false, errorCode: 'CANCELLED', reason: 'Đã dừng.' };
        const batch = batches[b];
        ctx.onProgress({
          pct: Math.round(10 + ((b + 0.35) / batches.length) * 82),
          label: stitchWholeBeforePlay
            ? `⏳ Đang chuẩn bị giọng đọc liền mạch (${b + 1}/${batches.length})...`
            : startedPlaying
            ? `🎙️ Đang đọc liền mạch & tải trước đoạn ${b + 1}/${batches.length}...`
            : `⏳ Đang chuẩn bị giọng đọc (${b + 1}/${batches.length})...`,
        });

        const res = await pendingNext;
        pendingNext = b + 1 < batches.length ? fetchAndTransferText(batches[b + 1].text, b + 1, true) : null;

        if (!res?.ok) {
          // v203 Zero-Skip: nếu một batch bị lỗi mạng/429 trên trình duyệt, dùng ngay lõi đọc trên máy (khớp âm sắc) cho riêng batch đó!
          if (NS.giongDangOfflineWasm?.synthesizeSentenceOffline && ctx.myToken === this.activeToken) {
            const fbOff = await NS.giongDangOfflineWasm.synthesizeSentenceOffline({ text: batch.text, lang: ctx.lang || 'vi' }).catch(() => null);
            if (fbOff?.ok && fbOff.samples?.length) {
              let fbSamples = fbOff.samples;
              const fbSr = fbOff.sampleRate || 22050;
              if (NS.giongDangPureDsp?.processVoiceChunk) {
                const p = NS.giongDangPureDsp.processVoiceChunk(fbSamples, fbSr, ctx.timbreProfile || null, { targetSampleRate: sampleRate });
                fbSamples = p.samples;
              }
              chunks.push({ samples: fbSamples, pauseAfterMs: batch.pauseAfterMs });
              if (!stitchWholeBeforePlay) {
                startedPlaying = true;
                scheduler.enqueueSamples(fbSamples, sampleRate, effectivePlaybackSpeed, () => ctx.onSentenceActive(batch.indices[0] || 0));
              }
              continue;
            }
          }
          if (chunks.length === 0) {
            return { ok: false, errorCode: res?.errorCode, reason: res?.reason || 'Lỗi tạo giọng đọc.' };
          }
          continue;
        }

        sampleRate = res.sampleRate || 24000;
        chunks.push({ samples: res.samples, pauseAfterMs: batch.pauseAfterMs });
        if (!stitchWholeBeforePlay) {
          startedPlaying = true;
          const firstIdx = batch.indices[0] || 0;
          const playSamples =
            b < batches.length - 1 && bt.concatSegmentsWithBreath
              ? bt.concatSegmentsWithBreath(
                  [{ samples: res.samples, pauseAfterMs: batch.pauseAfterMs }, { samples: new Float32Array(24), pauseAfterMs: 0 }],
                  sampleRate,
                  Math.min(0.32, breathLevel),
                  voiceSeed + firstIdx * 31
                )
              : res.samples;
          scheduler.enqueueSamples(playSamples, sampleRate, effectivePlaybackSpeed, () => ctx.onSentenceActive(firstIdx));
        }
      }

      if (!chunks.length || ctx.myToken !== this.activeToken) {
        return { ok: false, errorCode: 'NO_AUDIO', reason: 'Không tạo được âm thanh.' };
      }

      const stitched = bt.concatSegmentsWithBreath
        ? bt.concatSegmentsWithBreath(chunks, sampleRate, breathLevel, voiceSeed)
        : bt.concatSegmentsClean(chunks, sampleRate, 15);
      const fullWavBlob = NS.giongDangAudio?.encodeFloat32ToWavBlob
        ? NS.giongDangAudio.encodeFloat32ToWavBlob(stitched, sampleRate)
        : null;
      this.lastRenderedSamples = stitched;
      this.lastRenderedRate = sampleRate;
      this.lastRenderedWavBlob = fullWavBlob;

      if (stitchWholeBeforePlay) {
        startedPlaying = true;
        scheduler.enqueueSamples(stitched, sampleRate, effectivePlaybackSpeed, () => ctx.onSentenceActive(plan[0]?.index || 0));
      }

      ctx.onProgress({ pct: 100, label: '🔊 Đang đọc liền mạch trọn bài bằng giọng của bạn!' });
      await scheduler.waitDone();
      return { ok: true, engine: 'browser_timbre_transfer', isCloned: true };
    }

    async _runViaLockedGeminiExpressive(plan, ctx) {
      // KHÓA CỨNG 1 giọng nền duy nhất dựa trên dấu vân tay F0 người dùng cho TOÀN BỘ phiên đọc
      const lockedVoiceName =
        ctx.profile?.lockedGeminiVoice ||
        ctx.profile?.fingerprint?.lockedGeminiVoice ||
        'Charon';

      // Gộp các câu liên tiếp cùng cảm xúc thành từng cụm vừa (<= 360 ký tự) để ngữ khí liền mạch, tránh ngắt đoạn vỡ giọng!
      const batches = [];
      for (let i = 0; i < plan.length; i += 1) {
        const item = plan[i];
        const prev = batches[batches.length - 1];
        if (
          prev &&
          prev.emotionTag === item.emotionTag &&
          prev.text.length + item.text.length + 2 <= 360
        ) {
          prev.text += ' ' + item.text;
          prev.indices.push(item.index);
          prev.pauseAfterMs = item.pauseAfterMs;
        } else {
          batches.push({
            text: item.text,
            emotionTag: item.emotionTag,
            styleInstruction: item.styleInstruction,
            cadenceEnd: item.cadenceEnd,
            pauseAfterMs: item.pauseAfterMs,
            indices: [item.index],
          });
        }
      }

      const synthesizedChunks = [];
      let detectedRate = 24000;
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(ctx.apiKey)}`;

      for (let b = 0; b < batches.length; b += 1) {
        if (ctx.myToken !== this.activeToken) return false;
        const batch = batches[b];
        ctx.onProgress({
          pct: Math.round(((b + 0.3) / batches.length) * 85),
          label: `🎙️ Đang chuẩn bị giọng đọc đoạn ${b + 1}/${batches.length} (${EMOTION_STYLE_MAP[batch.emotionTag]?.label || 'Tự nhiên'})...`,
        });

        // Chỉ đạo ngắn gọn + đọc chính xác nội dung, giữ nhất quán 1 người nói
        const directedInput = `[Style: ${batch.styleInstruction} Keep consistent single speaker voice. Language: ${ctx.lang}.]\n${batch.text}`;

        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: directedInput }] }],
              generationConfig: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: lockedVoiceName },
                  },
                },
              },
            }),
          });
          if (!res.ok) return false;
          const data = await res.json();
          const part = data?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
          if (!part?.inlineData?.data) return false;
          const mime = String(part.inlineData.mimeType || 'audio/L16;rate=24000');
          const rateMatch = mime.match(/rate=(\d+)/i);
          if (rateMatch) detectedRate = Number(rateMatch[1]) || 24000;

          let samples;
          if (/audio\/(?:L16|pcm)/i.test(mime)) {
            samples = decodePcm16Base64ToFloat32(part.inlineData.data);
          } else {
            const bin = atob(part.inlineData.data);
            const bytes = new Uint8Array(bin.length);
            for (let k = 0; k < bin.length; k += 1) bytes[k] = bin.charCodeAt(k);
            const AudioCtx = global.AudioContext || global.webkitAudioContext;
            const dctx = new AudioCtx();
            const abuf = await dctx.decodeAudioData(bytes.buffer);
            samples = abuf.getChannelData(0);
            detectedRate = abuf.sampleRate || 24000;
            try { await dctx.close(); } catch (_eC) {}
          }

          synthesizedChunks.push({
            samples,
            pauseAfterMs: batch.pauseAfterMs,
            indices: batch.indices,
          });
        } catch (_eFetch) {
          return false;
        }
      }

      if (!synthesizedChunks.length || ctx.myToken !== this.activeToken) return false;

      ctx.onProgress({ pct: 92, label: '🎚️ Đang hậu kỳ phòng thu & ghép mượt nhịp thở...' });
      const stitched = stitchChunksWithCrossfadeAndRoomTone(synthesizedChunks, detectedRate);
      const mastered = await masterVoiceAudioWithProfile(
        stitched,
        detectedRate,
        ctx.profile?.fingerprint || null
      );

      this.lastRenderedSamples = mastered.samples;
      this.lastRenderedRate = mastered.sampleRate;
      const wavBlob = NS.giongDangAudio?.encodeFloat32ToWavBlob
        ? NS.giongDangAudio.encodeFloat32ToWavBlob(mastered.samples, mastered.sampleRate)
        : null;
      this.lastRenderedWavBlob = wavBlob;

      if (!wavBlob || ctx.myToken !== this.activeToken) return false;
      ctx.onProgress({ pct: 100, label: '🔊 Đang phát bản đọc Giọng Đăng!' });
      ctx.onSentenceActive(0);
      await this._playAudioBlob(wavBlob, ctx.baseSpeed, ctx.myToken);
      return true;
    }

    _playFloat32SamplesWebAudio(samples, sampleRate, speed, myToken) {
      return new Promise((resolve) => {
        if (myToken !== this.activeToken || !this._webAudioCtx || !samples?.length) {
          resolve(false);
          return;
        }
        try {
          const ctx = this._webAudioCtx;
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          const buf = ctx.createBuffer(1, samples.length, sampleRate || 22050);
          buf.getChannelData(0).set(samples);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.playbackRate.value = Math.max(0.75, Math.min(1.45, Number(speed) || 1.0));
          src.connect(ctx.destination);
          this._activeSources.add(src);
          src.onended = () => {
            this._activeSources.delete(src);
            resolve(true);
          };
          src.start(0);
        } catch (_eWa) {
          resolve(false);
        }
      });
    }

    _playAudioBlob(blob, speed, myToken) {
      return new Promise((resolve) => {
        if (myToken !== this.activeToken || typeof Audio !== 'function') {
          resolve(false);
          return;
        }
        // v192: Tái sử dụng DUY NHẤT 1 HTMLAudioElement đã unlock (chống trình duyệt chặn Autoplay câu #2..#N!)
        const audio = this._persistentAudioEl || new Audio();
        this._persistentAudioEl = audio;
        this.currentAudio = audio;
        if (this.currentObjectUrl) {
          try { URL.revokeObjectURL(this.currentObjectUrl); } catch (_eRev) {}
        }
        const url = URL.createObjectURL(blob);
        this.currentObjectUrl = url;
        let finished = false;
        const done = () => {
          if (finished) return;
          finished = true;
          audio.onended = null;
          audio.onerror = null;
          resolve(true);
        };
        audio.onended = done;
        audio.onerror = done;
        audio.src = url;
        audio.playbackRate = Math.max(0.75, Math.min(1.5, Number(speed) || 1.0));
        audio.preservesPitch = true;
        audio.play().catch(async () => {
          // Dự phòng qua WebAudio đã mở khóa nếu HTMLAudioElement bị chặn trên iOS/Safari!
          if (myToken !== this.activeToken || !this._webAudioCtx) return done();
          try {
            const ab = await blob.arrayBuffer();
            const dec = await this._webAudioCtx.decodeAudioData(ab.slice(0));
            const ch = dec.getChannelData(0);
            await this._playFloat32SamplesWebAudio(ch, dec.sampleRate, speed, myToken);
          } catch (_eFbWa) {}
          done();
        });
      });
    }

    async _runViaLockedSingleVoiceFallback(plan, ctx) {
      const langMeta = NS.giongDangScripts?.getLangMeta?.(ctx.lang) || { bcp47: 'vi-VN' };
      const bcp47 = langMeta.bcp47;

      // KHÓA CỨNG 1 giọng SpeechSynthesis tốt nhất cho ngôn ngữ này — KHÔNG đổi giọng giữa chừng!
      let lockedVoice = null;
      if (typeof global.speechSynthesis?.getVoices === 'function') {
        const voices = global.speechSynthesis.getVoices() || [];
        const exactLower = bcp47.toLowerCase();
        const prefix = bcp47.slice(0, 2).toLowerCase();
        // v208: Ưu tiên khớp chính xác mã vùng miền (ví dụ zh-tw Đài Loan trước zh-cn!)
        const exactMatches = voices.filter((v) => String(v.lang || '').toLowerCase().replace('_', '-') === exactLower);
        const prefixMatches = voices.filter((v) => String(v.lang || '').toLowerCase().startsWith(prefix));
        const pool = exactMatches.length ? exactMatches : prefixMatches;
        lockedVoice =
          pool.find((v) => /natural|neural|online|google/i.test(v.name || '')) ||
          pool[0] ||
          null;
      }

      // Pitch nền khớp nhẹ với F0 người dùng (giới hạn chặt ±0.06 để KHÔNG BAO GIỜ méo/vỡ giọng!)
      const medianF0 = Number(ctx.profile?.fingerprint?.medianF0Hz) || 165;
      const basePitch = Math.max(0.92, Math.min(1.08, 0.94 + ((medianF0 - 110) / 150) * 0.12));

      for (let i = 0; i < plan.length; i += 1) {
        if (ctx.myToken !== this.activeToken) return false;
        const item = plan[i];
        ctx.onSentenceActive(item.index);

        if (typeof global.SpeechSynthesisUtterance === 'function' && global.speechSynthesis && lockedVoice) {
          await new Promise((resolve) => {
            const utter = new global.SpeechSynthesisUtterance(item.text);
            utter.voice = lockedVoice;
            utter.lang = lockedVoice.lang || bcp47;
            // Dao động ngữ điệu tinh tế (±4% pitch, ±6% rate) → tự nhiên mà tuyệt đối không vỡ/đổi giọng
            utter.rate = Math.max(0.75, Math.min(1.4, ctx.baseSpeed * (item.speedRatio || 1.0)));
            const pitchDelta = Math.max(-0.04, Math.min(0.04, (item.pitchOffsetSt || 0) * 0.06));
            utter.pitch = Math.max(0.88, Math.min(1.12, basePitch + pitchDelta));
            utter.onend = () => resolve(true);
            utter.onerror = () => resolve(false);
            try {
              global.speechSynthesis.speak(utter);
            } catch (_eSp) {
              resolve(false);
            }
          });
        } else if (NS.neuralVoice?.speakViaGoogleTranslateTts) {
          // Fallback Cloud TTS khi máy không có gói giọng bản địa
          await new Promise((resolve) => {
            NS.neuralVoice.speakText(item.text, bcp47, {
              skipGiongDangRouter: true,
              rate: ctx.baseSpeed * (item.speedRatio || 1.0),
              onComplete: () => resolve(true),
            });
            setTimeout(() => resolve(true), Math.max(2500, item.text.length * 95));
          });
        }

        if (ctx.myToken !== this.activeToken) return false;
        if (i < plan.length - 1 && item.pauseAfterMs > 0) {
          await new Promise((r) => setTimeout(r, Math.min(750, item.pauseAfterMs)));
        }
      }
      return true;
    }
  }

  const synthInstance = new GiongDangSynthesisEngine();
  NS.giongDangDirector = {
    EMOTION_STYLE_MAP,
    normalizeSpeechText6Lang,
    splitIntoBreathSentences,
    classifySentenceRuleBased,
    applyAntiMonotoneCadence,
    buildProsodyPlan,
    stitchChunksWithCrossfadeAndRoomTone,
    stitchSegmentsWithCrossfade: (chunks, sr = 24000, fadeMs = 15) =>
      NS.giongDangBrowserTransfer?.concatSegmentsClean
        ? NS.giongDangBrowserTransfer.concatSegmentsClean(chunks, sr, fadeMs)
        : stitchChunksWithCrossfadeAndRoomTone(chunks, sr),
    masterVoiceAudioWithProfile,
    masterAudioWithWebAudio: masterVoiceAudioWithProfile,
    canonicalAudioCache,
    Gda1StreamParser,
    synth: synthInstance,
    probeLocalGpuSidecar: (...args) => synthInstance.probeLocalGpuSidecar(...args),
    syncVoiceBankToSidecar: (...args) => synthInstance.syncVoiceBankToSidecar(...args),
    trainUserVoiceOnSidecar: (...args) => synthInstance.trainUserVoiceOnSidecar(...args),
  };
})(typeof window !== 'undefined' ? window : globalThis);
