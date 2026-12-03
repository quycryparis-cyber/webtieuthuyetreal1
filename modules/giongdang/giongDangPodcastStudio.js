/**
 * ============================================================================
 * 🎧 GIỌNG ĐĂNG — ĐỘNG CƠ PODCAST 2 GIỌNG ĐỐI THOẠI KIỂU NOTEBOOKLM (v183)
 * (modules/giongdang/giongDangPodcastStudio.js)
 * ============================================================================
 * Biến mọi nguồn nội dung (Chương Tiểu Thuyết Tab 1, Báo Cáo Đầu Tư Mod 49,
 * Tin Tức Hôm Nay Mod 50, hoặc tệp .TXT/.MD/.DOCX/.PDF) thành tập Podcast
 * đối thoại 2 người siêu tự nhiên kiểu NotebookLM Audio Overview:
 *   - 🎙️ Host A (Giọng Đăng): Chủ trì chính — dùng chính hồ sơ giọng mẫu của
 *     người dùng (khóa cứng 1 âm sắc, ưu tiên Cầu nối Local GPU RTX 3060).
 *   - ✨ Host B (Trợ lý Bi): Bạn đồng hành sắc bén — đặt câu hỏi gợi mở, phản
 *     biện dí dỏm, cười nhẹ & chốt ý (khóa cứng 1 giọng tương phản rõ ràng).
 * Hỗ trợ đủ 6 ngôn ngữ (vi, en, zh-CN, zh-TW, ko, ja), xuất trọn tập .WAV/.MP3!
 * ============================================================================
 */
(function initGiongDangPodcastStudio(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const PODCAST_STYLES = Object.freeze([
    {
      id: 'notebooklm_deep_dive',
      icon: '🎧',
      name: 'Trò chuyện phân tích sâu (NotebookLM)',
      desc: 'Tung hứng tự nhiên, giải thích dễ hiểu, có ví dụ gần gũi và câu hỏi mở.',
    },
    {
      id: 'morning_brief',
      icon: '☕',
      name: 'Bản tin sáng Đầu Tư & Thời sự',
      desc: 'Nhịp gọn gàng, súc tích, làm rõ con số vàng/chứng khoán & góc nhìn thực tế.',
    },
    {
      id: 'novel_review',
      icon: '📖',
      name: 'Bình luận cốt truyện & Nhân vật',
      desc: 'Phân tích tâm lý nhân vật, nút thắt phục bút và dự đoán diễn biến chương sau.',
    },
  ]);

  const HOST_DEFAULTS_BY_LANG = Object.freeze({
    vi: {
      hostAName: 'Giọng Đăng',
      hostBName: 'Trợ lý Bi',
      openA: 'Chào mừng bạn quay lại với Podcast của Giọng Đăng! Hôm nay tụi mình có một chủ đề cực kỳ đáng chú ý nè.',
      openB: 'Nghe hấp dẫn quá! Mình vừa lướt qua tài liệu này xong — có vài chi tiết đọc mà bất ngờ thật sự luôn đó. Mình bóc tách từ điểm chính đầu tiên nha?',
      bridgeB: [
        'Khoan đã, nghe đoạn này mới đáng suy nghĩ nè! Vậy điểm cốt lõi nhất mà người nghe cần nắm ở đây là gì?',
        'Ồ, góc nhìn này thú vị thật sự! Nếu đặt vào thực tế hằng ngày thì chi tiết đó tác động ra sao?',
        'Đợi một chút — chỗ này chắc chắn nhiều bạn sẽ đặt câu hỏi ngược lại đấy. Bạn giải thích rõ hơn được không?',
        'Nghe tới đây mình thấy bức tranh bắt đầu rõ nét rồi đó! Còn một mảnh ghép quan trọng nữa đúng không?',
      ],
      reactA: [
        'Đúng chuẩn luôn! Điểm sáng nằm ngay ở chỗ này:',
        'Câu hỏi quá hay! Nhìn kỹ vào chi tiết tiếp theo bạn sẽ thấy ngay:',
        'Chính xác, và điều ít người để ý lại nằm ngay đoạn sau đây:',
        'Thật ra câu chuyện còn sâu hơn một tầng nữa cơ:',
      ],
      closeA: 'Đó là toàn bộ những điểm đắt giá nhất từ nội dung hôm nay. Hy vọng cuộc trò chuyện ngắn này giúp bạn nắm trọn ý chính mà không cần căng mắt đọc dài!',
      closeB: 'Quá gọn gàng và dễ nhớ luôn! Hẹn gặp lại các bạn trong tập Podcast Giọng Đăng tiếp theo nhé!',
    },
    en: {
      hostAName: 'Đăng (Host)',
      hostBName: 'Bi (Co-host)',
      openA: 'Welcome back to the Giọng Đăng Deep Dive! Today we are unpacking a really compelling piece.',
      openB: 'I just finished skimming through this, and honestly, a few details completely caught me off guard. Ready to dive into the first big takeaway?',
      bridgeB: [
        'Wait a second — that part is huge. What is the single core idea listeners should walk away with here?',
        'Oh, I love that angle! How does that actually play out in real life?',
        'Hold on, I bet a lot of listeners are wondering about the flip side right now. Can you unpack that?',
        'Everything is starting to click into place now. There is one more key piece to this, right?',
      ],
      reactA: [
        'Spot on! Here is the key detail that ties it together:',
        'Great question — look closely at what happens next:',
        'Exactly, and the part most people miss is right here:',
        'Actually, there is an even deeper layer to it:',
      ],
      closeA: 'And that wraps up the sharpest insights from today’s source. Hopefully this quick conversation saves you a ton of reading time!',
      closeB: 'Super clear and memorable. Catch you in the next Giọng Đăng Podcast episode!',
    },
    'zh-CN': {
      hostAName: 'Giọng Đăng (主播)',
      hostBName: '助手 Bi (搭档)',
      openA: '欢迎回到 Giọng Đăng 深度播客！今天我们一起拆解一份特别有意思的内容。',
      openB: '我刚才快速看了一遍，有几个细节真的让人眼前一亮！我们从最核心的亮点聊起吧？',
      bridgeB: [
        '等等，这段太关键了！听众最应该记住的核心结论是什么？',
        '哇，这个视角很有意思！放到现实里会产生什么影响呢？',
        '先停一下，这里肯定很多人会有疑问，你能再讲透一点吗？',
        '聊到这里脉络一下子清晰了，后面是不是还有更精彩的伏笔？',
      ],
      reactA: [
        '说得太准了，最关键的地方就在这里：',
        '这个问题问到点子上了，往下看就能明白：',
        '没错，而且大多数人忽略的细节正好在这里：',
        '其实这里面还有更深的一层意思：',
      ],
      closeA: '以上就是今天全部最核心的干货总结，希望这段轻松对话能帮你快速抓住重点！',
      closeB: '既清晰又好记！我们下一期 Giọng Đăng 播客再见啦！',
    },
    'zh-TW': {
      hostAName: 'Giọng Đăng (主講)',
      hostBName: '助手 Bi (搭檔)',
      openA: '歡迎回到 Giọng Đăng 深度 Podcast！今天我們一起拆解一份特別有意思的內容。',
      openB: '我剛才快速看了一遍，有幾個細節真的讓人眼睛一亮！我們從最核心的亮點聊起吧？',
      bridgeB: [
        '等等，這段太關鍵了！聽眾最應該記住的核心結論是什麼？',
        '哇，這個視角很有意思！放到現實裡會產生什麼影響呢？',
        '先停一下，這裡肯定很多人會有疑問，你能再講透一點嗎？',
        '聊到這裡脈絡一下子清晰了，後面是不是還有更精彩的亮點？',
      ],
      reactA: [
        '說得太準了，最關鍵的地方就在這裡：',
        '這個問題問到點子上了，往下看就能明白：',
        '沒錯，而且大多數人忽略的細節正好在這裡：',
        '其實這裡面還有更深的一層意思：',
      ],
      closeA: '以上就是今天全部最核心的重點整理，希望這段輕鬆對話能幫你快速掌握精髓！',
      closeB: '既清晰又好記！我們下一集 Giọng Đăng Podcast 再見囉！',
    },
    ko: {
      hostAName: 'Giọng Đăng (진행)',
      hostBName: '어시스턴트 Bi',
      openA: 'Giọng Đăng 딥다이브 팟캐스트에 오신 것을 환영합니다! 오늘은 정말 흥미로운 내용을 함께 풀어볼 거예요.',
      openB: '방금 내용을 훑어봤는데, 생각보다 놀라운 포인트가 꽤 많더라고요! 첫 번째 핵심부터 짚어볼까요?',
      bridgeB: [
        '잠깐만요, 이 부분이 진짜 핵심이네요! 청취자가 꼭 기억해야 할 한 가지는 뭔가요?',
        '오, 그 관점 정말 신선하네요! 실제 상황에서는 어떻게 이어지나요?',
        '잠시만요, 여기서 반대 의견이나 궁금증이 생길 것 같은데 좀 더 설명해 주실래요?',
        '이야기를 듣다 보니 전체 그림이 딱 그려지네요! 중요한 포인트가 하나 더 남아 있죠?',
      ],
      reactA: [
        '정확해요! 핵심은 바로 이 지점에 있습니다:',
        '정말 좋은 질문이에요. 다음 내용을 보면 바로 이해됩니다:',
        '맞아요, 그리고 많은 분들이 놓치는 부분이 여기예요:',
        '사실 한 층 더 깊이 들여다볼 이야기가 있어요:',
      ],
      closeA: '오늘 준비한 핵심 인사이트는 여기까지입니다. 긴 글을 눈 아프게 읽지 않고도 핵심을 쏙쏙 챙기셨길 바라요!',
      closeB: '깔끔하고 귀에 쏙 들어오네요! 다음 Giọng Đăng 팟캐스트에서 또 만나요!',
    },
    ja: {
      hostAName: 'Giọng Đăng（ホスト）',
      hostBName: 'アシスタント Bi',
      openA: 'Giọng Đăng ディープダイブ・ポッドキャストへようこそ！今日はとても興味深いテーマを一緒に掘り下げます。',
      openB: 'さっきざっと目を通したんですが、思わず驚くポイントがいくつもありました！最初の見どころからいきましょうか？',
      bridgeB: [
        'ちょっと待って、ここすごく大事ですね！リスナーが一番押さえるべき核心は何でしょう？',
        'おお、その視点おもしろいですね！実際の場面ではどう影響するんですか？',
        '少し待ってください、ここは疑問を持つ人も多そうです。もう少し詳しく解説してもらえますか？',
        '話を聞いて全体像がすっきり見えてきました！もう一つ重要なポイントがありますよね？',
      ],
      reactA: [
        'まさにその通りです！カギになるのはここなんです：',
        'すごく良い質問ですね。次のポイントを見るとすぐ分かります：',
        'そうなんです、しかも多くの人が見落としがちなのがこちらです：',
        '実はもう一段深い背景があるんですよ：',
      ],
      closeA: '今日の重要なポイントは以上です。長い文章を目で追わなくても、この対話で全体がスッと掴めたら嬉しいです！',
      closeB: 'すごく分かりやすかったです！それでは次回の Giọng Đăng ポッドキャストでお会いしましょう！',
    },
  });

  function getHostConfig(langCode = 'vi') {
    return HOST_DEFAULTS_BY_LANG[langCode] || HOST_DEFAULTS_BY_LANG.vi;
  }

  // --------------------------------------------------------------------------
  // 1. BỘ VIẾT KỊCH BẢN PODCAST 2 GIỌNG (AI GEMINI HOẶC 0-TOKEN INSTANT)
  // --------------------------------------------------------------------------
  async function generateTwoHostPodcastScript(sourceText, options = {}) {
    const lang = options.lang || 'vi';
    const styleId = options.styleId || 'notebooklm_deep_dive';
    const useAi = options.useAi !== false;
    const hostCfg = getHostConfig(lang);
    const cleanedSource = String(sourceText || '').replace(/\r\n/g, '\n').trim();
    if (!cleanedSource) return [];

    const apiKey =
      NS.geminiRouter?.getEffectiveActiveKey?.() ||
      NS.geminiRouter?.getApiKey?.() ||
      '';
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;

    if (useAi && apiKey && isOnline && typeof fetch === 'function') {
      try {
        const aiTurns = await requestGeminiPodcastScript(cleanedSource, lang, styleId, hostCfg, apiKey);
        if (Array.isArray(aiTurns) && aiTurns.length >= 4) {
          return normalizePodcastTurns(aiTurns, lang, hostCfg);
        }
      } catch (_eAiPod) {
        // Fallback mượt về 0-Token Podcast Builder
      }
    }

    return buildOfflineTwoHostPodcastScript(cleanedSource, lang, hostCfg);
  }

  async function requestGeminiPodcastScript(sourceText, lang, styleId, hostCfg, apiKey) {
    const styleObj = PODCAST_STYLES.find((s) => s.id === styleId) || PODCAST_STYLES[0];
    const prompt = [
      `You are a NotebookLM Audio Overview Podcast Producer. Write a super natural, engaging 2-host podcast dialogue in language "${lang}" based on the source text below.`,
      `Hosts:`,
      `- "host_a" (${hostCfg.hostAName}): Warm, insightful lead host explaining key insights with varied cadence and natural warmth.`,
      `- "host_b" (${hostCfg.hostBName}): Sharp, curious co-host who reacts naturally, asks probing questions, adds relatable analogies, and keeps energy lively.`,
      `Style: ${styleObj.name} — ${styleObj.desc}.`,
      `Rules:`,
      `1. Return ONLY a JSON array of 8 to 12 turns.`,
      `2. Each turn: {"speaker": "host_a"|"host_b", "text": "1-3 natural spoken sentences <= 220 chars", "emotionTag": one of ["podcast_excited","neutral_warm","question_open","rhetorical_witty","dramatic_urgent","list_contrast","report_authority","natural_breath"], "pauseAfterMs": 160..340}.`,
      `3. Alternate speakers organically, NEVER sound robotic, NEVER repeat the same sentence ending cadence, include natural conversational hooks (e.g., "Khoan đã", "Đúng rồi", "Wait a second").`,
      `4. Speak ALL facts, numbers, and names accurately in language "${lang}".`,
      '',
      'SOURCE TEXT:',
      sourceText.slice(0, 6500),
    ].join('\n');

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.65,
          responseMimeType: 'application/json',
        },
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  }

  function buildOfflineTwoHostPodcastScript(sourceText, lang, hostCfg) {
    const normalized = NS.giongDangDirector?.normalizeSpeechText6Lang
      ? NS.giongDangDirector.normalizeSpeechText6Lang(sourceText, lang)
      : sourceText;
    const rawBlocks = normalized
      .split(/\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 16);

    // Tách thành tối đa 4-5 ý cốt lõi rõ ràng
    const highlights = [];
    for (let i = 0; i < rawBlocks.length && highlights.length < 5; i += 1) {
      const blk = rawBlocks[i].slice(0, 230).trim();
      if (blk) highlights.push(blk);
    }
    if (!highlights.length) {
      highlights.push(normalized.slice(0, 220));
    }

    const turns = [
      { speaker: 'host_a', text: hostCfg.openA, emotionTag: 'podcast_excited', pauseAfterMs: 210 },
      { speaker: 'host_b', text: hostCfg.openB, emotionTag: 'question_open', pauseAfterMs: 190 },
    ];

    for (let i = 0; i < highlights.length; i += 1) {
      const lead = hostCfg.reactA[i % hostCfg.reactA.length];
      turns.push({
        speaker: 'host_a',
        text: `${lead} ${highlights[i]}`,
        emotionTag: i === 0 ? 'report_authority' : i % 2 === 0 ? 'neutral_warm' : 'list_contrast',
        pauseAfterMs: 220,
      });
      if (i < highlights.length - 1) {
        turns.push({
          speaker: 'host_b',
          text: hostCfg.bridgeB[i % hostCfg.bridgeB.length],
          emotionTag: i % 2 === 0 ? 'question_open' : 'rhetorical_witty',
          pauseAfterMs: 180,
        });
      }
    }

    turns.push({ speaker: 'host_a', text: hostCfg.closeA, emotionTag: 'neutral_warm', pauseAfterMs: 210 });
    turns.push({ speaker: 'host_b', text: hostCfg.closeB, emotionTag: 'podcast_excited', pauseAfterMs: 260 });

    return normalizePodcastTurns(turns, lang, hostCfg);
  }

  function normalizePodcastTurns(rawTurns, lang, hostCfg) {
    const styleMap = NS.giongDangDirector?.EMOTION_STYLE_MAP || {};
    return rawTurns
      .filter((t) => t && String(t.text || '').trim().length > 0)
      .map((t, idx) => {
        const spk = t.speaker === 'host_b' ? 'host_b' : 'host_a';
        const tag = styleMap[t.emotionTag] ? t.emotionTag : spk === 'host_b' ? 'podcast_excited' : 'neutral_warm';
        const meta = styleMap[tag] || { label: 'Tự nhiên', styleInstruction: 'Natural podcast conversation.', speedRatio: 1.0, pitchOffsetSt: 0 };
        const cleanText = NS.giongDangDirector?.normalizeSpeechText6Lang
          ? NS.giongDangDirector.normalizeSpeechText6Lang(t.text, lang)
          : String(t.text).trim();
        return {
          index: idx,
          speaker: spk,
          speakerName: spk === 'host_a' ? hostCfg.hostAName : hostCfg.hostBName,
          text: cleanText,
          emotionTag: tag,
          emotionLabel: meta.label,
          styleInstruction: meta.styleInstruction,
          speedRatio: Number(meta.speedRatio) || 1.0,
          pitchOffsetSt: Number(meta.pitchOffsetSt) || 0,
          pauseAfterMs: Math.max(140, Math.min(420, Number(t.pauseAfterMs) || 210)),
        };
      });
  }

  // --------------------------------------------------------------------------
  // 2. BỘ PHÁT PODCAST 2 GIỌNG KHÓA CHẶT CẶP HOST A / HOST B (0 ĐỔI GIỌNG LẪN!)
  // --------------------------------------------------------------------------
  class TwoHostPodcastSynthesizer {
    constructor() {
      this.activeToken = 0;
      this.isPlaying = false;
      this.currentAudio = null;
      this.currentUrl = '';
      this.lastPodcastSamples = null;
      this.lastPodcastRate = 24000;
      this.lastPodcastWavBlob = null;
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
      if (this.currentUrl) {
        try { URL.revokeObjectURL(this.currentUrl); } catch (_eU) {}
        this.currentUrl = '';
      }
      try { global.speechSynthesis?.cancel?.(); } catch (_eS) {}
    }

    /**
     * Khóa cứng cặp giọng tương phản rõ ràng:
     * - Host A (Giọng Đăng) khớp âm vực F0 người dùng (Charon / Puck / Aoede)
     * - Host B (Trợ lý Bi) luôn là giọng đối lập rõ ràng (Kore hoặc Fenrir)
     */
    resolveLockedHostVoices(profile) {
      const hostAVoice =
        profile?.lockedGeminiVoice ||
        profile?.fingerprint?.lockedGeminiVoice ||
        'Charon';
      const hostBVoice = hostAVoice === 'Aoede' ? 'Fenrir' : 'Kore';
      return { hostAVoice, hostBVoice };
    }

    async synthesizeAndPlayPodcast(turns, options = {}) {
      if (!Array.isArray(turns) || !turns.length) return { ok: false };
      this.stop();
      const myToken = this.activeToken;
      this.isPlaying = true;

      const lang = options.lang || 'vi';
      const profile = options.profile || null;
      const clips = Array.isArray(options.clips) ? options.clips : [];
      const baseSpeed = Math.max(0.8, Math.min(1.35, Number(options.speed) || 1.0));
      const sidecarUrl = String(options.sidecarUrl || '').trim().replace(/\/+$/, '');
      const strictRealVoiceOnly = options.strictRealVoiceOnly === true;
      const allowSystemAiFallback = options.allowSystemAiFallback !== false && !strictRealVoiceOnly;
      const onProgress = typeof options.onProgress === 'function' ? options.onProgress : () => {};
      const onTurnActive = typeof options.onTurnActive === 'function' ? options.onTurnActive : () => {};
      const onComplete = typeof options.onComplete === 'function' ? options.onComplete : () => {};

      // === TẦNG 1: LOCAL GPU SIDECAR (2 GIỌNG: HOST A GIỌNG THẬT OPENVOICE v2 + HOST B BI) ===
      if (sidecarUrl && NS.giongDangDirector?.synth?.probeLocalGpuSidecar) {
        const probe = await NS.giongDangDirector.synth.probeLocalGpuSidecar(sidecarUrl);
        if (probe.ok && myToken === this.activeToken) {
          const sideRes = await this._runViaLocalSidecar(turns, {
            sidecarUrl,
            lang,
            profile,
            clips,
            baseSpeed,
            strictRealVoiceOnly,
            myToken,
            onProgress,
            onTurnActive,
          });
          if (sideRes && sideRes.ok && myToken === this.activeToken) {
            this.isPlaying = false;
            onComplete({
              engine: sideRes.engine || 'local_gpu_2host',
              isCloned: Boolean(sideRes.isCloned),
              hasDownloadableAudio: Boolean(this.lastPodcastWavBlob),
            });
            return { ok: true, engine: sideRes.engine || 'local_gpu_2host', isCloned: Boolean(sideRes.isCloned) };
          }
        }
      }

      // === TẦNG 2 (v185-B): PODCAST 2 GIỌNG TRỰC TIẾP TRÊN TRÌNH DUYỆT (HOST A CHUYỂN MÀU GIỌNG NGƯỜI DÙNG · 0 CẦN .BAT!) ===
      const bt = NS.giongDangBrowserTransfer;
      let timbreProfile = profile?.timbreProfile || null;
      if (!timbreProfile && clips.length > 0 && bt?.extractTimbreProfileFromClips) {
        try {
          timbreProfile = await bt.extractTimbreProfileFromClips(clips);
          if (profile) profile.timbreProfile = timbreProfile;
        } catch (_eTp) {}
      }
      if (!timbreProfile && profile?.fingerprint?.medianF0Hz) {
        timbreProfile = { version: 'v185_fp', medianF0Hz: Number(profile.fingerprint.medianF0Hz) || 155, spectralBandsDb: null };
      }

      if (timbreProfile && bt?.transferAudioToUserTimbre && myToken === this.activeToken) {
        const okBrowserPod = await this._runViaBrowserTimbrePodcast(turns, {
          lang,
          profile,
          timbreProfile,
          baseSpeed,
          myToken,
          onProgress,
          onTurnActive,
        });
        if (okBrowserPod && myToken === this.activeToken) {
          this.isPlaying = false;
          onComplete({
            engine: 'browser_timbre_2host_podcast',
            isCloned: true,
            hasDownloadableAudio: Boolean(this.lastPodcastWavBlob),
          });
          return { ok: true, engine: 'browser_timbre_2host_podcast', isCloned: true };
        }
      }

      // === LÁ CHẮN CHỐNG PHÁT NHẦM GIỌNG AI HỆ THỐNG CHO PODCAST ===
      if (!allowSystemAiFallback && myToken === this.activeToken) {
        this.isPlaying = false;
        const reason = !timbreProfile
          ? 'Bạn chưa tạo hoặc chưa nhập gói giọng (.zip) của mình.'
          : 'Không lấy được luồng âm thanh dẫn ngữ điệu (kiểm tra kết nối mạng hoặc bật máy chủ Local).';
        onComplete({
          engine: 'blocked_system_ai',
          isCloned: false,
          blocked: true,
          reason,
          hasDownloadableAudio: false,
        });
        return { ok: false, blocked: true, reason };
      }

      // === TẦNG 2: GEMINI 2.5 DUAL-HOST EXPRESSIVE TTS + MASTERING PODCAST ===
      const apiKey =
        NS.geminiRouter?.getEffectiveActiveKey?.() ||
        NS.geminiRouter?.getApiKey?.() ||
        '';
      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
      if (apiKey && isOnline && myToken === this.activeToken) {
        const okGem = await this._runViaGeminiDualHost(turns, {
          apiKey,
          lang,
          profile,
          baseSpeed,
          myToken,
          onProgress,
          onTurnActive,
        });
        if (okGem && myToken === this.activeToken) {
          this.isPlaying = false;
          onComplete({ engine: 'gemini_2host_podcast', hasDownloadableAudio: Boolean(this.lastPodcastWavBlob) });
          return { ok: true, engine: 'gemini_2host_podcast' };
        }
      }

      // === TẦNG 3: LOCKED 2-VOICE NATIVE FALLBACK (KHÓA CẶP 2 GIỌNG TƯƠNG PHẢN) ===
      if (myToken === this.activeToken) {
        await this._runViaNativeDualHost(turns, {
          lang,
          baseSpeed,
          myToken,
          onTurnActive,
        });
        if (myToken === this.activeToken) {
          this.isPlaying = false;
          onComplete({ engine: 'native_2host_podcast', hasDownloadableAudio: false });
          return { ok: true, engine: 'native_2host_podcast' };
        }
      }

      return { ok: false };
    }

    async _runViaLocalSidecar(turns, ctx) {
      try {
        ctx.onProgress({ pct: 12, label: '⚡ Đang dựng Podcast 2 giọng (Host A = Giọng thật của bạn · Host B = Trợ lý Bi)...' });
        const fd = new FormData();
        fd.append('profile_id', ctx.profile?.id || 'voice_giongdang_primary');
        fd.append('lang', ctx.lang);
        fd.append('speed', String(ctx.baseSpeed));
        fd.append('plan_json', JSON.stringify(turns));
        fd.append('require_real_clone', ctx.strictRealVoiceOnly ? 'true' : 'false');
        if (ctx.profile?.speakerEmbeddingB64) {
          fd.append('embedding_b64', ctx.profile.speakerEmbeddingB64);
        }
        for (let i = 0; i < ctx.clips.length; i += 1) {
          const c = ctx.clips[i];
          if (c?.wavBlob) {
            fd.append('ref_audio', c.wavBlob, `${c.anchorId}.wav`);
            fd.append('ref_meta', JSON.stringify({ anchorId: c.anchorId, promptText: c.promptText, lang: c.lang }));
          }
        }
        const res = await fetch(`${ctx.sidecarUrl}/api/v1/synthesize`, { method: 'POST', body: fd });
        if (!res.ok || ctx.myToken !== this.activeToken) return { ok: false };
        const isCloned = String(res.headers.get('X-GiongDang-Is-Cloned') || '').toLowerCase() === 'true';
        const engine = res.headers.get('X-GiongDang-Engine') || 'local_gpu_2host';
        if (ctx.strictRealVoiceOnly && !isCloned) return { ok: false };
        const wavBlob = await res.blob();
        if (!wavBlob || wavBlob.size < 1000) return { ok: false };
        this.lastPodcastWavBlob = wavBlob;
        ctx.onProgress({
          pct: 96,
          label: isCloned
            ? '🎧 Đang phát Podcast 2 giọng (Host A = Giọng thật của bạn · -16 LUFS)...'
            : '🎧 Đang phát tập Podcast 2 giọng (chuẩn -16 LUFS)...',
        });
        ctx.onTurnActive(0);
        await this._playBlob(wavBlob, ctx.baseSpeed, ctx.myToken);
        return { ok: true, isCloned, engine };
      } catch (_eS) {
        return { ok: false };
      }
    }

    async _runViaBrowserTimbrePodcast(turns, ctx) {
      const bt = NS.giongDangBrowserTransfer;
      if (!bt) return false;
      const { hostAVoice, hostBVoice } = this.resolveLockedHostVoices(ctx.profile);
      const apiKey =
        NS.geminiRouter?.getEffectiveActiveKey?.() ||
        NS.geminiRouter?.getApiKey?.() ||
        '';
      const endpoint = apiKey
        ? `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`
        : '';

      const chunks = [];
      let sampleRate = 24000;

      for (let i = 0; i < turns.length; i += 1) {
        if (ctx.myToken !== this.activeToken) return false;
        const turn = turns[i];
        const voiceName = turn.speaker === 'host_b' ? hostBVoice : hostAVoice;
        ctx.onProgress({
          pct: Math.round(8 + ((i + 0.3) / turns.length) * 80),
          label:
            turn.speaker === 'host_b'
              ? `🎧 Đang thu lượt ${i + 1}/${turns.length} (Trợ lý Bi)...`
              : `🎙️ Đang chuyển màu giọng của bạn lượt ${i + 1}/${turns.length}...`,
        });

        let samples = null;
        let sr = 24000;

        if (endpoint) {
          try {
            const promptText = `[Podcast host delivery: ${turn.styleInstruction} Language: ${ctx.lang}.]\n${turn.text}`;
            const res = await fetch(endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ parts: [{ text: promptText }] }],
                generationConfig: {
                  responseModalities: ['AUDIO'],
                  speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
                },
              }),
            });
            if (res.ok) {
              const data = await res.json();
              const part = data?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
              if (part?.inlineData?.data) {
                const mime = String(part.inlineData.mimeType || 'audio/L16;rate=24000');
                const mRate = mime.match(/rate=(\d+)/i);
                sr = mRate ? Number(mRate[1]) || 24000 : 24000;
                const bin = atob(part.inlineData.data);
                if (/audio\/(?:L16|pcm)/i.test(mime)) {
                  const len = Math.floor(bin.length / 2);
                  samples = new Float32Array(len);
                  for (let k = 0; k < len; k += 1) {
                    let v = (bin.charCodeAt(k * 2 + 1) << 8) | bin.charCodeAt(k * 2);
                    if (v >= 0x8000) v -= 0x10000;
                    samples[k] = v / 32768;
                  }
                } else {
                  const bytes = new Uint8Array(bin.length);
                  for (let k = 0; k < bin.length; k += 1) bytes[k] = bin.charCodeAt(k);
                  const dec = await bt.decodeAudioBlobToMono(new Blob([bytes], { type: mime }));
                  if (dec) {
                    samples = dec.samples;
                    sr = dec.sampleRate;
                  }
                }
              }
            }
          } catch (_eG) {}
        }

        if (!samples) {
          const freeDec = await bt.fetchFreeMultilangGuideAudio(turn.text, ctx.lang);
          if (freeDec) {
            samples = freeDec.samples;
            sr = freeDec.sampleRate;
          }
        }
        if (!samples || samples.length < 256) return false;
        sampleRate = sr;

        // Host A chuyển đổi sang MÀU GIỌNG THẬT của người dùng; Host B giữ giọng đối lập rõ ràng (Trợ lý Bi)
        if (turn.speaker !== 'host_b') {
          const conv = await bt.transferAudioToUserTimbre(samples, sr, ctx.timbreProfile);
          samples = conv.samples;
        } else {
          // Tạo độ tương phản cao độ nhẹ cho Host B nếu trùng âm vực
          const shiftB = Number(ctx.timbreProfile?.medianF0Hz) < 165 ? 2.4 : -2.6;
          samples = bt.pitchShiftPreserveDuration(samples, sr, shiftB);
        }
        chunks.push({ samples, pauseAfterMs: turn.pauseAfterMs });
      }

      if (!chunks.length || ctx.myToken !== this.activeToken) return false;
      ctx.onProgress({ pct: 92, label: '🎚️ Đang ghép tập Podcast 2 giọng (chuẩn -16 LUFS)...' });
      const stitched = NS.giongDangDirector?.stitchSegmentsWithCrossfade
        ? NS.giongDangDirector.stitchSegmentsWithCrossfade(chunks, sampleRate, 38)
        : chunks[0].samples;
      const mastered = NS.giongDangDirector?.masterAudioWithWebAudio
        ? await NS.giongDangDirector.masterAudioWithWebAudio(stitched, sampleRate)
        : { samples: stitched, sampleRate };
      if (ctx.myToken !== this.activeToken) return false;

      const wavBlob = NS.giongDangAudio?.encodeFloat32ToWavBlob
        ? NS.giongDangAudio.encodeFloat32ToWavBlob(mastered.samples, mastered.sampleRate)
        : null;
      this.lastPodcastSamples = mastered.samples;
      this.lastPodcastRate = mastered.sampleRate;
      this.lastPodcastWavBlob = wavBlob;
      if (!wavBlob) return false;

      ctx.onProgress({ pct: 100, label: '🎧 Đang phát Podcast 2 giọng (Host A = Giọng bạn · Host B = Bi)...' });
      ctx.onTurnActive(0);
      await this._playBlob(wavBlob, ctx.baseSpeed, ctx.myToken);
      return true;
    }

    async _runViaGeminiDualHost(turns, ctx) {
      const { hostAVoice, hostBVoice } = this.resolveLockedHostVoices(ctx.profile);
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(ctx.apiKey)}`;
      const chunks = [];
      let sampleRate = 24000;

      for (let i = 0; i < turns.length; i += 1) {
        if (ctx.myToken !== this.activeToken) return false;
        const turn = turns[i];
        const voiceName = turn.speaker === 'host_b' ? hostBVoice : hostAVoice;
        ctx.onProgress({
          pct: Math.round(((i + 0.3) / turns.length) * 86),
          label: `🎧 Đang thu lượt ${i + 1}/${turns.length} (${turn.speakerName})...`,
        });

        const promptText = `[Podcast host delivery: ${turn.styleInstruction} Language: ${ctx.lang}.]\n${turn.text}`;
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: promptText }] }],
              generationConfig: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: { prebuiltVoiceConfig: { voiceName } },
                },
              },
            }),
          });
          if (!res.ok) return false;
          const data = await res.json();
          const part = data?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
          if (!part?.inlineData?.data) return false;
          const mime = String(part.inlineData.mimeType || 'audio/L16;rate=24000');
          const mRate = mime.match(/rate=(\d+)/i);
          if (mRate) sampleRate = Number(mRate[1]) || 24000;

          const bin = atob(part.inlineData.data);
          let samples;
          if (/audio\/(?:L16|pcm)/i.test(mime)) {
            const len = Math.floor(bin.length / 2);
            samples = new Float32Array(len);
            for (let k = 0; k < len; k += 1) {
              let v = (bin.charCodeAt(k * 2 + 1) << 8) | bin.charCodeAt(k * 2);
              if (v >= 0x8000) v -= 0x10000;
              samples[k] = v / 32768;
            }
          } else {
            const bytes = new Uint8Array(bin.length);
            for (let k = 0; k < bin.length; k += 1) bytes[k] = bin.charCodeAt(k);
            const AudioCtx = global.AudioContext || global.webkitAudioContext;
            const dctx = new AudioCtx();
            const abuf = await dctx.decodeAudioData(bytes.buffer);
            samples = abuf.getChannelData(0);
            sampleRate = abuf.sampleRate || 24000;
            try { await dctx.close(); } catch (_eC) {}
          }
          chunks.push({ samples, pauseAfterMs: turn.pauseAfterMs });
        } catch (_eT) {
          return false;
        }
      }

      if (!chunks.length || ctx.myToken !== this.activeToken) return false;
      ctx.onProgress({ pct: 93, label: '🎚️ Đang ghép đối thoại & hậu kỳ chuẩn Podcast...' });
      const stitched = NS.giongDangDirector.stitchChunksWithCrossfadeAndRoomTone(chunks, sampleRate);
      const mastered = await NS.giongDangDirector.masterVoiceAudioWithProfile(
        stitched,
        sampleRate,
        ctx.profile?.fingerprint || null
      );
      this.lastPodcastSamples = mastered.samples;
      this.lastPodcastRate = mastered.sampleRate;
      this.lastPodcastWavBlob = NS.giongDangAudio?.encodeFloat32ToWavBlob?.(
        mastered.samples,
        mastered.sampleRate
      ) || null;

      if (!this.lastPodcastWavBlob || ctx.myToken !== this.activeToken) return false;
      ctx.onProgress({ pct: 100, label: '🎧 Đang phát tập Podcast 2 giọng Giọng Đăng & Bi!' });
      ctx.onTurnActive(0);
      await this._playBlob(this.lastPodcastWavBlob, ctx.baseSpeed, ctx.myToken);
      return true;
    }

    _playBlob(blob, speed, myToken) {
      return new Promise((resolve) => {
        if (myToken !== this.activeToken || typeof Audio !== 'function') {
          resolve(false);
          return;
        }
        const url = URL.createObjectURL(blob);
        this.currentUrl = url;
        const audio = new Audio(url);
        this.currentAudio = audio;
        audio.playbackRate = Math.max(0.8, Math.min(1.4, Number(speed) || 1.0));
        audio.preservesPitch = true;
        const done = () => resolve(true);
        audio.onended = done;
        audio.onerror = done;
        audio.play().catch(done);
      });
    }

    async _runViaNativeDualHost(turns, ctx) {
      const langMeta = NS.giongDangScripts?.getLangMeta?.(ctx.lang) || { bcp47: 'vi-VN' };
      const bcp47 = langMeta.bcp47;
      const voices = typeof global.speechSynthesis?.getVoices === 'function'
        ? global.speechSynthesis.getVoices() || []
        : [];
      const prefix = bcp47.slice(0, 2).toLowerCase();
      const matches = voices.filter((v) => String(v.lang || '').toLowerCase().startsWith(prefix));
      const voiceA = matches[0] || null;
      const voiceB = matches[1] || matches[0] || null;

      for (let i = 0; i < turns.length; i += 1) {
        if (ctx.myToken !== this.activeToken) return false;
        const turn = turns[i];
        ctx.onTurnActive(turn.index);

        if (typeof global.SpeechSynthesisUtterance === 'function' && global.speechSynthesis && voiceA) {
          await new Promise((resolve) => {
            const u = new global.SpeechSynthesisUtterance(turn.text);
            u.voice = turn.speaker === 'host_b' ? voiceB : voiceA;
            u.lang = (u.voice?.lang) || bcp47;
            u.rate = Math.max(0.8, Math.min(1.35, ctx.baseSpeed * (turn.speaker === 'host_b' ? 1.04 : 0.98)));
            // Tạo phân biệt nhẹ khi máy chỉ có 1 giọng bản địa (giữ chặt ±0.06 tránh vỡ tiếng)
            u.pitch = turn.speaker === 'host_b' ? 1.06 : 0.96;
            u.onend = () => resolve(true);
            u.onerror = () => resolve(false);
            try { global.speechSynthesis.speak(u); } catch (_e) { resolve(false); }
          });
        } else if (NS.neuralVoice?.speakText) {
          await new Promise((resolve) => {
            NS.neuralVoice.speakText(turn.text, bcp47, {
              skipGiongDangRouter: true,
              rate: ctx.baseSpeed,
              onComplete: () => resolve(true),
            });
            setTimeout(() => resolve(true), Math.max(2200, turn.text.length * 90));
          });
        }
        if (ctx.myToken !== this.activeToken) return false;
        await new Promise((r) => setTimeout(r, Math.min(360, turn.pauseAfterMs || 200)));
      }
      return true;
    }
  }

  NS.giongDangPodcast = {
    PODCAST_STYLES,
    getHostConfig,
    generateTwoHostPodcastScript,
    buildOfflineTwoHostPodcastScript,
    synth: new TwoHostPodcastSynthesizer(),
  };
})(typeof window !== 'undefined' ? window : globalThis);
