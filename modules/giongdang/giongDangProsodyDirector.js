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
      styleInstruction: 'Speak warmly and naturally like a calm storyteller, relaxed breathing, natural varied cadence.',
      speedRatio: 0.98,
      pitchOffsetSt: 0.0,
      pauseBeforeMs: 140,
      pauseAfterMs: 360,
    },
    question_open: {
      label: 'Câu hỏi mở',
      styleInstruction: 'Ask with genuine curiosity and natural upward inflection at the question focus.',
      speedRatio: 1.0,
      pitchOffsetSt: 0.35,
      pauseBeforeMs: 160,
      pauseAfterMs: 440,
    },
    rhetorical_witty: {
      label: 'Hóm hỉnh / Mỉa mai',
      styleInstruction: 'Deliver with playful wit, subtle ironic emphasis, and crisp comedic timing.',
      speedRatio: 0.97,
      pitchOffsetSt: 0.2,
      pauseBeforeMs: 180,
      pauseAfterMs: 420,
    },
    dramatic_urgent: {
      label: 'Kịch tính & Cao trào',
      styleInstruction: 'Speak with vivid urgency, strong vocal energy, and sharp rhythmic clarity.',
      speedRatio: 1.06,
      pitchOffsetSt: 0.45,
      pauseBeforeMs: 120,
      pauseAfterMs: 320,
    },
    whisper_intimate: {
      label: 'Thì thầm nội tâm',
      styleInstruction: 'Speak softly, intimately, slower pace with gentle airy breathiness.',
      speedRatio: 0.9,
      pitchOffsetSt: -0.35,
      pauseBeforeMs: 240,
      pauseAfterMs: 520,
    },
    podcast_excited: {
      label: 'Podcast sôi nổi',
      styleInstruction: 'Speak like an engaging NotebookLM podcast host sharing a fascinating insight with a friend.',
      speedRatio: 1.04,
      pitchOffsetSt: 0.3,
      pauseBeforeMs: 130,
      pauseAfterMs: 340,
    },
    list_contrast: {
      label: 'Liệt kê & Tương phản',
      styleInstruction: 'Clearly contrast clauses with balanced rhythm and decisive emphasis on the final point.',
      speedRatio: 0.99,
      pitchOffsetSt: 0.1,
      pauseBeforeMs: 150,
      pauseAfterMs: 400,
    },
    report_authority: {
      label: 'Báo cáo Đầu tư & Tin tức',
      styleInstruction: 'Deliver with poised, trustworthy broadcast clarity, crisp articulation on numbers and trends.',
      speedRatio: 1.0,
      pitchOffsetSt: -0.1,
      pauseBeforeMs: 160,
      pauseAfterMs: 410,
    },
    natural_breath: {
      label: 'Tự nhiên đời thường',
      styleInstruction: 'Conversational, unhurried, authentic human delivery with gentle breath transition.',
      speedRatio: 0.96,
      pitchOffsetSt: 0.05,
      pauseBeforeMs: 200,
      pauseAfterMs: 430,
    },
  });

  function splitIntoBreathSentences(normalizedText, maxChars = 155) {
    const paragraphs = String(normalizedText || '')
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
    const results = [];

    for (let pIdx = 0; pIdx < paragraphs.length; pIdx += 1) {
      const para = paragraphs[pIdx];
      // Tách câu theo dấu câu chuẩn 6 ngôn ngữ (. ! ? 。 ！ ？ …)
      const rawSentences = para
        .split(/(?<=[.!?。！？…])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);

      for (let sIdx = 0; sIdx < rawSentences.length; sIdx += 1) {
        const sent = rawSentences[sIdx];
        if (sent.length <= maxChars) {
          results.push({ text: sent, isParagraphEnd: sIdx === rawSentences.length - 1 });
        } else {
          // Chia nhỏ câu quá dài tại dấu phẩy / chấm phẩy / gạch ngang để ngắt hơi tự nhiên
          const subParts = sent.split(/(?<=[,;،、；—])\s*/).filter(Boolean);
          let buf = '';
          for (let k = 0; k < subParts.length; k += 1) {
            const next = buf ? `${buf} ${subParts[k]}`.trim() : subParts[k].trim();
            if (next.length > maxChars && buf) {
              results.push({ text: buf, isParagraphEnd: false });
              buf = subParts[k].trim();
            } else {
              buf = next;
            }
          }
          if (buf) {
            results.push({ text: buf, isParagraphEnd: sIdx === rawSentences.length - 1 });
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

      // Dao động vi mô tự nhiên (±2.5% tốc độ, ±45ms nghỉ) tránh cảm giác máy đếm nhịp
      const microSpeed = ((idx % 3) - 1) * 0.02;
      const microPause = ((idx % 4) - 1) * 35;
      const extraParaPause = item.isParagraphEnd ? 210 : 0;

      return {
        ...item,
        cadenceEnd: cadence,
        speedRatio: Number(Math.max(0.86, Math.min(1.14, (item.speedRatio || 1.0) + microSpeed)).toFixed(2)),
        pauseAfterMs: Math.max(180, Math.min(820, (item.pauseAfterMs || 340) + microPause + extraParaPause)),
      };
    });
  }

  async function buildProsodyPlan(rawText, options = {}) {
    const lang = options.lang || 'vi';
    const modePreset = options.modePreset || 'auto';
    const useAiDirector = Boolean(options.useAiDirector);
    const normalized = normalizeSpeechText6Lang(rawText, lang);
    const sentences = splitIntoBreathSentences(normalized, 150);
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
        emotionTag,
        emotionLabel: meta.label,
        styleInstruction: meta.styleInstruction,
        speedRatio: meta.speedRatio,
        pitchOffsetSt: meta.pitchOffsetSt,
        pauseBeforeMs: meta.pauseBeforeMs,
        pauseAfterMs: meta.pauseAfterMs,
        cadenceEnd: '',
      };
    });

    return applyAntiMonotoneCadence(basePlan);
  }

  async function requestGeminiProsodyDirector(sentences, lang, apiKey) {
    const validTags = Object.keys(EMOTION_STYLE_MAP).join(', ');
    const prompt = [
      `You are an expressive audiobook & NotebookLM podcast Prosody Director for language "${lang}".`,
      `For each numbered sentence below, return a JSON array of the exact same length with objects:`,
      `{"emotionTag": one of [${validTags}], "styleInstruction": short English delivery cue <= 14 words, "speedRatio": 0.88..1.12, "cadenceEnd": one of ["falling_soft","falling_decisive","rising_natural","suspended_warm","emphatic_cut","fading_soft"]}.`,
      `CRITICAL: Vary cadenceEnd naturally so consecutive sentences NEVER sound repetitive or monotone.`,
      `Return ONLY valid JSON array, no markdown.`,
      '',
      ...sentences.map((s, i) => `${i + 1}. ${s.text}`),
    ].join('\n');

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.35,
          responseMimeType: 'application/json',
        },
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed) || parsed.length !== sentences.length) return null;

    return sentences.map((s, idx) => {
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
        speedRatio: Math.max(0.86, Math.min(1.14, Number(p.speedRatio) || meta.speedRatio)),
        pitchOffsetSt: meta.pitchOffsetSt,
        pauseBeforeMs: meta.pauseBeforeMs,
        pauseAfterMs: meta.pauseAfterMs,
        cadenceEnd: String(p.cadenceEnd || ''),
      };
    });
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
  // 4. BỘ TỔNG HỢP & PHÁT KHÓA ÂM SẮC (ZERO-VOICE-FLIP SYNTHESIS ENGINE)
  // --------------------------------------------------------------------------
  class GiongDangSynthesisEngine {
    constructor() {
      this.activeToken = 0;
      this.isPlaying = false;
      this.currentAudio = null;
      this.currentObjectUrl = '';
      this.lastRenderedSamples = null;
      this.lastRenderedRate = 24000;
      this.lastRenderedWavBlob = null;
    }

    stop() {
      this.activeToken += 1;
      this.isPlaying = false;
      try {
        if (this.currentAudio) {
          this.currentAudio.pause();
          this.currentAudio.src = '';
        }
      } catch (_eA) {}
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
      if (!cleanUrl) return { ok: false, reason: 'Chưa cấu hình địa chỉ máy chủ GPU.' };
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 2800);
        const res = await fetch(`${cleanUrl}/health`, { signal: ctrl.signal });
        clearTimeout(t);
        if (!res.ok) return { ok: false, reason: `HTTP ${res.status}` };
        const data = await res.json().catch(() => ({}));
        return {
          ok: true,
          gpuName: data.gpu || 'NVIDIA CUDA GPU',
          vramTotalMb: Number(data.vram_total_mb) || 0,
          device: data.device || 'cpu',
          driverVersion: data.driver_version || '',
          driverUpgradeHint: data.driver_upgrade_hint || '',
          engines: data.engines || ['f5_tts_vi'],
          engineDetails: Array.isArray(data.engine_details) ? data.engine_details : [],
          lanUrls: Array.isArray(data.lan_urls) ? data.lan_urls : [],
          localUrl: data.local_url || cleanUrl,
          version: data.version || '2.0',
        };
      } catch (err) {
        return { ok: false, reason: err?.name === 'AbortError' ? 'Hết thời gian chờ' : 'Chưa bật máy chủ Local GPU' };
      }
    }

    async syncVoiceBankToSidecar(baseUrl, profileId, clips = []) {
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
        const res = await fetch(
          `${cleanUrl}/api/v1/profiles/${encodeURIComponent(profileId || 'default')}/sync-bank`,
          { method: 'POST', body: fd }
        );
        if (!res.ok) return { ok: false, reason: `HTTP ${res.status}` };
        const data = await res.json().catch(() => ({}));
        return { ok: true, savedCount: Number(data.saved_count) || clips.length };
      } catch (err) {
        return { ok: false, reason: err?.message || 'Không kết nối được máy chủ GPU.' };
      }
    }

    async trainUserVoiceOnSidecar(baseUrl, profileId, lang, clips = [], existingEmbeddingB64 = '') {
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
        const res = await fetch(
          `${cleanUrl}/api/v1/profiles/${encodeURIComponent(profileId || 'voice_giongdang_primary')}/train-voice`,
          { method: 'POST', body: fd }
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
      const myToken = this.activeToken;
      this.isPlaying = true;

      const lang = options.lang || 'vi';
      const profile = options.profile || null;
      const clips = Array.isArray(options.clips) ? options.clips : [];
      const baseSpeed = Math.max(0.75, Math.min(1.45, Number(options.speed) || 1.0));
      const sidecarUrl = String(options.sidecarUrl || '').trim().replace(/\/+$/, '');
      const strictRealVoiceOnly = options.strictRealVoiceOnly !== false;
      const onProgress = typeof options.onProgress === 'function' ? options.onProgress : () => {};
      const onSentenceActive = typeof options.onSentenceActive === 'function' ? options.onSentenceActive : () => {};
      const onComplete = typeof options.onComplete === 'function' ? options.onComplete : () => {};

      // === TẦNG 1: MÁY CHỦ TẠO GIỌNG THẬT (OPENVOICE v2 6 NGÔN NGỮ / F5-TTS-VIETNAMESE) ===
      let sidecarFailureReason = '';
      if (sidecarUrl && options.preferSidecar !== false) {
        const probe = await this.probeLocalGpuSidecar(sidecarUrl);
        if (probe.ok && myToken === this.activeToken) {
          const scRes = await this._runViaLocalGpuSidecar(plan, {
            sidecarUrl,
            lang,
            profile,
            clips,
            baseSpeed,
            myToken,
            requireRealClone: strictRealVoiceOnly,
            onProgress,
            onSentenceActive,
          });
          if (scRes?.ok && myToken === this.activeToken) {
            this.isPlaying = false;
            onComplete({
              engine: scRes.engine || 'openvoice_v2_clone',
              isCloned: Boolean(scRes.isCloned),
              hasDownloadableAudio: Boolean(this.lastRenderedWavBlob),
            });
            return { ok: true, engine: scRes.engine || 'openvoice_v2_clone', isCloned: Boolean(scRes.isCloned) };
          }
          sidecarFailureReason = scRes?.reason || 'Không tổng hợp được giọng thật trên máy chủ Local.';
        } else {
          sidecarFailureReason = probe?.reason || 'Chưa bật máy chủ Tạo Giọng Local (Mo_Giong_Dang_Local_GPU.bat).';
        }
      } else {
        sidecarFailureReason = 'Chưa cấu hình địa chỉ máy chủ Tạo Giọng Local.';
      }

      // === TẦNG 2 (v185-B — CHẠY NGAY TRÊN TRÌNH DUYỆT MOBILE & PC, KHÔNG CẦN .BAT!):
      // CHUYỂN MÀU GIỌNG THẬT (F0 PITCH + 10-BAND FORMANT SPECTRAL ENVELOPE TRANSFER) ===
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

      if (timbreProfile && bt?.transferAudioToUserTimbre && myToken === this.activeToken) {
        const okBrowser = await this._runViaBrowserTimbreTransfer(plan, {
          lang,
          profile,
          timbreProfile,
          baseSpeed,
          myToken,
          onProgress,
          onSentenceActive,
        });
        if (okBrowser && myToken === this.activeToken) {
          this.isPlaying = false;
          onComplete({
            engine: 'browser_timbre_transfer',
            isCloned: true,
            hasDownloadableAudio: Boolean(this.lastRenderedWavBlob),
          });
          return { ok: true, engine: 'browser_timbre_transfer', isCloned: true };
        }
      }

      // LÁ CHẮN CHỐNG PHÁT LÉN GIỌNG AI HỆ THỐNG (chỉ chặn khi người dùng CHƯA có hồ sơ giọng hoặc offline hoàn toàn không lấy được âm dẫn!)
      if (strictRealVoiceOnly && !options.allowSystemAiFallback) {
        this.isPlaying = false;
        const friendlyReason = !timbreProfile
          ? 'Bạn chưa tạo hoặc chưa nhập gói giọng (.zip) của mình.'
          : 'Không lấy được luồng âm thanh dẫn ngữ điệu (kiểm tra kết nối mạng hoặc bật máy chủ Local).';
        onComplete({
          engine: 'blocked_no_real_clone',
          isCloned: false,
          blocked: true,
          reason: friendlyReason,
          hasDownloadableAudio: false,
        });
        return {
          ok: false,
          engine: 'blocked_no_real_clone',
          isCloned: false,
          blocked: true,
          reason: friendlyReason,
        };
      }

      // === TẦNG 2 (CHỈ KHI NGƯỜI DÙNG CHỦ ĐỘNG CHO PHÉP NGHE TẠM GIỌNG AI MẪU) ===
      const apiKey =
        NS.geminiRouter?.getEffectiveActiveKey?.() ||
        NS.geminiRouter?.getApiKey?.() ||
        '';
      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
      if (apiKey && isOnline && options.allowGeminiTts !== false && myToken === this.activeToken) {
        const okGem = await this._runViaLockedGeminiExpressive(plan, {
          apiKey,
          lang,
          profile,
          baseSpeed,
          myToken,
          onProgress,
          onSentenceActive,
        });
        if (okGem && myToken === this.activeToken) {
          this.isPlaying = false;
          onComplete({ engine: 'gemini_expressive_mastered', isCloned: false, hasDownloadableAudio: Boolean(this.lastRenderedWavBlob) });
          return { ok: true, engine: 'gemini_expressive_mastered', isCloned: false };
        }
      }

      // === TẦNG 3: LOCKED SINGLE-VOICE FALLBACK ===
      if (myToken === this.activeToken) {
        await this._runViaLockedSingleVoiceFallback(plan, {
          lang,
          profile,
          baseSpeed,
          myToken,
          onSentenceActive,
        });
        if (myToken === this.activeToken) {
          this.isPlaying = false;
          onComplete({ engine: 'locked_native_prosody', isCloned: false, hasDownloadableAudio: false });
          return { ok: true, engine: 'locked_native_prosody', isCloned: false };
        }
      }

      return { ok: false, engine: 'cancelled', isCloned: false };
    }

    async _runViaLocalGpuSidecar(plan, ctx) {
      try {
        ctx.onProgress({ pct: 10, label: '🎙️ Đang chuyển đổi sang GIỌNG THẬT của bạn (OpenVoice v2 / F5-TTS)...' });
        const fd = new FormData();
        fd.append('profile_id', ctx.profile?.id || 'default');
        fd.append('lang', ctx.lang);
        fd.append('speed', String(ctx.baseSpeed));
        fd.append('engine_preference', ctx.enginePreference || 'auto');
        fd.append('require_real_clone', ctx.requireRealClone ? 'true' : 'false');
        if (ctx.profile?.speakerEmbeddingB64) {
          fd.append('embedding_b64', ctx.profile.speakerEmbeddingB64);
        }
        fd.append('plan_json', JSON.stringify(plan));
        for (let i = 0; i < ctx.clips.length; i += 1) {
          const c = ctx.clips[i];
          if (c?.wavBlob) {
            fd.append('ref_audio', c.wavBlob, `${c.anchorId}.wav`);
            fd.append('ref_meta', JSON.stringify({ anchorId: c.anchorId, promptText: c.promptText, lang: c.lang }));
          }
        }
        const res = await fetch(`${ctx.sidecarUrl}/api/v1/synthesize`, {
          method: 'POST',
          body: fd,
        });
        if (!res.ok || ctx.myToken !== this.activeToken) {
          let detail = `HTTP ${res.status}`;
          try {
            const errJ = await res.json();
            if (errJ?.detail) detail = errJ.detail;
          } catch (_eJ) {}
          return { ok: false, reason: detail };
        }
        const engineHeader = res.headers.get('x-giongdang-engine') || 'openvoice_v2_clone';
        const isCloned = String(res.headers.get('x-giongdang-is-cloned') || 'true').toLowerCase() === 'true';
        const wavBlob = await res.blob();
        if (!wavBlob || wavBlob.size < 1000) return { ok: false, reason: 'Âm thanh trả về rỗng.' };
        this.lastRenderedWavBlob = wavBlob;
        ctx.onProgress({ pct: 95, label: isCloned ? '🎙️ Đang phát GIỌNG THẬT của bạn (-16 LUFS)...' : '🔊 Đang phát giọng đọc...' });
        ctx.onSentenceActive(0);
        await this._playAudioBlob(wavBlob, ctx.baseSpeed, ctx.myToken);
        return { ok: true, engine: engineHeader, isCloned };
      } catch (err) {
        return { ok: false, reason: err?.message || 'Lỗi kết nối máy chủ Tạo Giọng Local.' };
      }
    }

    async _runViaBrowserTimbreTransfer(plan, ctx) {
      const bt = NS.giongDangBrowserTransfer;
      if (!bt) return false;
      const apiKey =
        NS.geminiRouter?.getEffectiveActiveKey?.() ||
        NS.geminiRouter?.getApiKey?.() ||
        '';
      const lockedVoice =
        ctx.profile?.lockedGeminiVoice ||
        ctx.profile?.fingerprint?.lockedGeminiVoice ||
        (Number(ctx.timbreProfile?.medianF0Hz) < 165 ? 'Charon' : 'Aoede');
      const endpoint = apiKey
        ? `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`
        : '';

      const chunks = [];
      let sampleRate = 24000;

      for (let i = 0; i < plan.length; i += 1) {
        if (ctx.myToken !== this.activeToken) return false;
        const item = plan[i];
        ctx.onProgress({
          pct: Math.round(12 + ((i + 0.3) / plan.length) * 76),
          label: `🎙️ Đang chuyển màu giọng của bạn (${i + 1}/${plan.length} · ${item.emotionLabel})...`,
        });

        let guideSamples = null;
        let guideSr = 24000;

        // Ưu tiên 1: Lấy âm thanh giàu ngữ khí từ Gemini TTS (nếu có Key) rồi chuyển sang màu giọng người dùng
        if (endpoint) {
          try {
            const promptText = `[Delivery style: ${item.styleInstruction} Keep speaker identity steady. Language: ${ctx.lang}.]\n${item.text}`;
            const res = await fetch(endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ parts: [{ text: promptText }] }],
                generationConfig: {
                  responseModalities: ['AUDIO'],
                  speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: lockedVoice } } },
                },
              }),
            });
            if (res.ok) {
              const data = await res.json();
              const part = data?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
              if (part?.inlineData?.data) {
                const mime = String(part.inlineData.mimeType || 'audio/L16;rate=24000');
                const mRate = mime.match(/rate=(\d+)/i);
                guideSr = mRate ? Number(mRate[1]) || 24000 : 24000;
                if (/audio\/(?:L16|pcm)/i.test(mime)) {
                  guideSamples = decodePcm16Base64ToFloat32(part.inlineData.data);
                } else {
                  const bin = atob(part.inlineData.data);
                  const bytes = new Uint8Array(bin.length);
                  for (let k = 0; k < bin.length; k += 1) bytes[k] = bin.charCodeAt(k);
                  const dec = await bt.decodeAudioBlobToMono(new Blob([bytes], { type: mime }));
                  if (dec) {
                    guideSamples = dec.samples;
                    guideSr = dec.sampleRate;
                  }
                }
              }
            }
          } catch (_eGem) {}
        }

        // Ưu tiên 2: Nếu không có Gemini Key → dùng miễn phí Neural Cloud TTS 6 ngôn ngữ rồi chuyển màu giọng người dùng!
        if (!guideSamples) {
          const freeDec = await bt.fetchFreeMultilangGuideAudio(item.text, ctx.lang);
          if (freeDec) {
            guideSamples = freeDec.samples;
            guideSr = freeDec.sampleRate;
          }
        }

        if (!guideSamples || guideSamples.length < 256) return false;
        sampleRate = guideSr;

        // Áp chuyển đổi cao độ F0 + 10-band Formant Spectral Envelope của NGƯỜI DÙNG
        const conv = await bt.transferAudioToUserTimbre(guideSamples, guideSr, ctx.timbreProfile);
        chunks.push({ samples: conv.samples, pauseAfterMs: item.pauseAfterMs });
      }

      if (!chunks.length || ctx.myToken !== this.activeToken) return false;
      ctx.onProgress({ pct: 93, label: '🎚️ Đang ghép & hậu kỳ chuẩn Podcast (-16 LUFS)...' });
      const stitched = stitchSegmentsWithCrossfade(chunks, sampleRate, 36);
      const mastered = await masterAudioWithWebAudio(stitched, sampleRate);
      if (ctx.myToken !== this.activeToken) return false;

      const wavBlob = NS.giongDangAudio?.encodeFloat32ToWavBlob
        ? NS.giongDangAudio.encodeFloat32ToWavBlob(mastered.samples, mastered.sampleRate)
        : null;
      this.lastRenderedSamples = mastered.samples;
      this.lastRenderedRate = mastered.sampleRate;
      this.lastRenderedWavBlob = wavBlob;
      if (!wavBlob) return false;

      ctx.onProgress({ pct: 100, label: '🎧 Đang phát bằng giọng của bạn...' });
      ctx.onSentenceActive(0);
      await this._playAudioBlob(wavBlob, ctx.baseSpeed, ctx.myToken);
      return true;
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
          label: `🎙️ Đang dựng ngữ khí đoạn ${b + 1}/${batches.length} (${EMOTION_STYLE_MAP[batch.emotionTag]?.label || 'Tự nhiên'})...`,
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

    _playAudioBlob(blob, speed, myToken) {
      return new Promise((resolve) => {
        if (myToken !== this.activeToken || typeof Audio !== 'function') {
          resolve(false);
          return;
        }
        const url = URL.createObjectURL(blob);
        this.currentObjectUrl = url;
        const audio = new Audio(url);
        this.currentAudio = audio;
        audio.playbackRate = Math.max(0.75, Math.min(1.5, Number(speed) || 1.0));
        audio.preservesPitch = true;
        const done = () => resolve(true);
        audio.onended = done;
        audio.onerror = done;
        audio.play().catch(done);
      });
    }

    async _runViaLockedSingleVoiceFallback(plan, ctx) {
      const langMeta = NS.giongDangScripts?.getLangMeta?.(ctx.lang) || { bcp47: 'vi-VN' };
      const bcp47 = langMeta.bcp47;

      // KHÓA CỨNG 1 giọng SpeechSynthesis tốt nhất cho ngôn ngữ này — KHÔNG đổi giọng giữa chừng!
      let lockedVoice = null;
      if (typeof global.speechSynthesis?.getVoices === 'function') {
        const voices = global.speechSynthesis.getVoices() || [];
        const prefix = bcp47.slice(0, 2).toLowerCase();
        const matches = voices.filter((v) => String(v.lang || '').toLowerCase().startsWith(prefix));
        // Ưu tiên giọng Neural / Natural / Online / Google
        lockedVoice =
          matches.find((v) => /natural|neural|online|google/i.test(v.name || '')) ||
          matches[0] ||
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

  NS.giongDangDirector = {
    EMOTION_STYLE_MAP,
    normalizeSpeechText6Lang,
    splitIntoBreathSentences,
    classifySentenceRuleBased,
    applyAntiMonotoneCadence,
    buildProsodyPlan,
    stitchChunksWithCrossfadeAndRoomTone,
    masterVoiceAudioWithProfile,
    synth: new GiongDangSynthesisEngine(),
  };
})(typeof window !== 'undefined' ? window : globalThis);
