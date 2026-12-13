/**
 * ============================================================================
 * 🎼 GIỌNG ĐĂNG — BỘ ĐIỀU PHỐI ĐỌC LIỀN MẠCH 20.000+ TỪ & ĐA LUỒNG OSS (v203)
 * (modules/giongdang/giongDangJobOrchestrator.js)
 * ============================================================================
 * Kiến trúc đồng thuận 3 vòng PhanBienGemini (100% Code + Mã nguồn mở):
 *  1. Dual-Ledger Lossless Chunker: đối soát 100% ký tự văn bản gốc, không sót 1 câu.
 *  2. Smart Worker Pool (Desktop 2 Workers · Mobile 1 Worker · Auto-Recycle 100 câu ·
 *     Watchdog 18s · Tự fallback Main-Thread tuần tự trên file://).
 *  3. Hỗ trợ đồng nhất Local Sidecar (`/api/v1/synthesize-chunk`) & Trình duyệt WASM.
 *  4. Khôi phục 4 Tầng Zero-Skip (Tách đôi -> Làm sạch -> Dự phòng chéo -> Báo lỗi tường minh).
 *  5. Lưu Checkpoint Int16 vào IndexedDB (`GiongDangJobVault`) -> F5 khôi phục < 1s,
 *     đổi tốc độ giữ nguyên 100% cache, xuất `.WAV`/`.MP3` đỉnh RAM < 30 MB.
 *  6. Phát trượt không khựng: WebAudio Sliding-Window >= 25s (Desktop/Android) &
 *     Macro-Segment 45–60s Pre-baked + Sync-Swap 0-await (iOS Safari khóa màn hình).
 *  7. Mutable Viewport Priority: tua tức thì sang câu #500 mà không giết Worker.
 * ============================================================================
 */
(function initGiongDangJobOrchestrator(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const DEFAULT_PLAY_MODE = 'stream_when_ready'; // 'stream_when_ready' | 'wait_100_percent'
  const SHORT_TEXT_FULL_PRERENDER_CHARS = 2500;
  const WORKER_RECYCLE_EVERY = 100;
  const WORKER_WATCHDOG_MS = 18000;
  const VIEWPORT_RADIUS = 12;

  function isIosSafariEnv() {
    try {
      const ua = String(global.navigator?.userAgent || '');
      const isIos = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in global.document);
      return Boolean(isIos);
    } catch (_e) {
      return false;
    }
  }

  function isMobileOrLowRamEnv() {
    try {
      const ua = String(global.navigator?.userAgent || '');
      const isMob = /android|iphone|ipad|ipod|mobile/i.test(ua);
      const mem = Number(global.navigator?.deviceMemory || 0);
      const cores = Number(global.navigator?.hardwareConcurrency || 0);
      if (isMob) return true;
      if (mem > 0 && mem <= 4) return true;
      if (cores > 0 && cores <= 4) return true;
      return false;
    } catch (_e) {
      return true;
    }
  }

  function canUseModuleWorker() {
    try {
      if (typeof global.Worker !== 'function') return false;
      if (global.location?.protocol === 'file:') return false;
      return true;
    } catch (_e) {
      return false;
    }
  }

  /**
   * v206: Bộ tự dò RAM & CPU thích ứng Desktop / Mobile (mượt app 0% lag · tối ưu số câu chạy song song).
   * - Luôn chừa >= 2 luồng cho giao diện web & hệ điều hành để cuộn/chuyển tab mượt 60fps.
   * - Càng nhiều RAM & nhân CPU càng tự động mở rộng số luồng song song (1 -> 8 luồng) và cỡ gói câu tối ưu!
   */
  function detectHardwareAccelerationProfile(speedTier = 'auto', sidecarHealth = null, overrideEnv = null) {
    const tier = speedTier === 'eco' || speedTier === 'turbo' ? speedTier : 'auto';
    const ua = String(overrideEnv?.userAgent ?? global.navigator?.userAgent ?? '');
    const isMobile = overrideEnv?.isMobile !== undefined
      ? Boolean(overrideEnv.isMobile)
      : /android|iphone|ipad|ipod|mobile/i.test(ua);
    const isTablet = overrideEnv?.isTablet !== undefined
      ? Boolean(overrideEnv.isTablet)
      : /ipad|tablet/i.test(ua) || (isMobile && Number(global.innerWidth || 0) >= 720);

    // v216: Luôn lấy cấu hình trần cứng <= 1/12 RAM thiết bị từ `NS.ramGovernor` (chấm dứt đẻ 4–8 Worker gây Aw, Snap!)
    const gov = NS.ramGovernor || global.BiRamGovernor;
    if (gov && sidecarHealth && typeof gov.updateFromSidecarHealth === 'function') {
      gov.updateFromSidecarHealth(sidecarHealth);
    }
    const navMem = Number(overrideEnv?.deviceMemory ?? global.navigator?.deviceMemory ?? 0);
    const logicalCores = Math.max(2, Number(overrideEnv?.hardwareConcurrency ?? global.navigator?.hardwareConcurrency ?? (isMobile ? 4 : 8)));
    const heapLimitBytes = Number(overrideEnv?.jsHeapLimitBytes ?? global.performance?.memory?.jsHeapSizeLimit ?? 0);
    const heapUsedBytes = Number(overrideEnv?.jsHeapUsedBytes ?? global.performance?.memory?.usedJSHeapSize ?? 0);
    const heapPressureHigh = heapLimitBytes > 0 && heapUsedBytes / heapLimitBytes > 0.72;

    let effectiveRamGb = gov?.deviceRamGB || (navMem > 0 ? navMem : (isMobile ? 4 : 8));
    const sidecarRamGb = Number(sidecarHealth?.totalRamGb || sidecarHealth?.total_ram_gb || 0);
    if (sidecarRamGb >= 2) {
      effectiveRamGb = sidecarRamGb;
    }

    const topo = gov?.planTtsTopology
      ? gov.planTtsTopology({ isSidecar: false, hasOpenVoice: Boolean(overrideEnv?.hasOpenVoice), speedTier: tier })
      : null;

    // 1. Số Worker song song bị khóa chặt trong trần 1/12 RAM (PC 16GB <= 2 Worker, PC 8GB <= 1 Worker, Mobile = 1 Worker!)
    let browserWorkers = topo ? topo.browserWorkers : (effectiveRamGb >= 16 && !isMobile ? 2 : 1);
    if (tier === 'eco' || heapPressureHigh) {
      browserWorkers = 1;
    }
    browserWorkers = Math.max(1, Math.min(browserWorkers, isMobile ? 1 : effectiveRamGb >= 24 ? 4 : effectiveRamGb >= 16 ? 2 : 1));

    // 2. Số luồng & kích thước lô song song cho Trạm Local PC (`local_7865`)
    const scDevice = String(sidecarHealth?.device || 'cpu').toLowerCase();
    const scParallelSlots = Number(sidecarHealth?.parallelSlots || sidecarHealth?.parallel_slots || 0);
    const scMaxTurboSlots = Number(sidecarHealth?.maxTurboSlots || sidecarHealth?.max_turbo_slots || 0);
    const scGpuBatch = Number(sidecarHealth?.gpuBatchSize || sidecarHealth?.gpu_batch_size || 12);
    const hasParallelServer = scParallelSlots >= 1 && Boolean(sidecarHealth?.batchEndpointReady || sidecarHealth?.batch_endpoint_ready);
    const needsSidecarRestartForTurbo = Boolean(sidecarHealth && !hasParallelServer && scDevice === 'cpu');

    let sidecarLanes = 1;
    let sidecarBatchSize = 1;
    const scSafeWave = Number(sidecarHealth?.safeWaveSize || sidecarHealth?.safe_wave_size || 0);
    if (scDevice === 'cuda') {
      sidecarLanes = 1;
      const baseCuda = Math.max(24, scSafeWave || scGpuBatch || 24);
      sidecarBatchSize = tier === 'eco' ? Math.max(8, Math.floor(baseCuda / 2)) : Math.min(32, baseCuda);
    } else if (hasParallelServer) {
      // v224: Full-Wave Parallel Batching cho CẢ CPU Sidecar (không tụt về 1-by-1!) trong trần RAM <= 1/12
      if (tier === 'eco') sidecarLanes = 1;
      else if (tier === 'turbo') sidecarLanes = Math.max(2, scParallelSlots, scMaxTurboSlots || scParallelSlots);
      else sidecarLanes = Math.max(2, scParallelSlots);
      const rBudgetMb = (effectiveRamGb * 1024) / 12;
      const nFormula = Math.floor(Math.max(0, (rBudgetMb - 220) * 0.75) / 48);
      const nTarget = scSafeWave > 0 ? scSafeWave : (effectiveRamGb >= 15 ? Math.max(8, Math.min(12, nFormula || 8)) : effectiveRamGb >= 7.5 ? Math.max(6, Math.min(10, nFormula || 6)) : Math.max(2, Math.min(4, nFormula || 2)));
      sidecarBatchSize = tier === 'eco' ? Math.max(2, Math.floor(nTarget / 2)) : nTarget;
    } else {
      sidecarLanes = tier === 'eco' ? 1 : 2;
      sidecarBatchSize = 1;
    }

    // 3. Cỡ gói câu & ngưỡng tái chế Worker theo trần 1/12 RAM (v216: recycleEvery = 80 câu xả sạch WASM!)
    const packMaxChars = effectiveRamGb <= 4 ? 200 : effectiveRamGb <= 8 ? 220 : 235;
    const recycleEvery = topo?.recycleEvery || (isMobile ? 55 : 80);
    const deviceKind = isMobile && !isTablet ? 'mobile' : isTablet ? 'tablet' : 'desktop';

    return {
      speedTier: tier,
      deviceKind,
      effectiveRamGb: Number(effectiveRamGb.toFixed(1)),
      logicalCores,
      heapPressureHigh,
      browserWorkers,
      sidecarLanes,
      sidecarBatchSize,
      packMaxChars,
      recycleEvery,
      hasParallelServer,
      needsSidecarRestartForTurbo,
    };
  }

  // --------------------------------------------------------------------------
  // 1. DUAL-LEDGER LOSSLESS DOCUMENT CHUNKER (100% KHÔNG SÓT 1 KÝ TỰ NÀO)
  // --------------------------------------------------------------------------
  // v230: TỪ ĐIỂN PHIÊN ÂM TỪ MƯỢN TIẾNG VIỆT + PHÂN VAI THOẠI + AUTO-QA GUARD
  // --------------------------------------------------------------------------
  const CORE_VI_LOANWORD_PHRASES = Object.freeze({
    'wave alpha': 'Uây An pha',
    'air blade': 'E bờ lết',
    'honda wave': 'Hon đa Uây',
    'check in': 'chếch in',
    'check-in': 'chếch in',
    'check out': 'chếch ao',
    'check-out': 'chếch ao',
    'flash sale': 'phờ lát sêu',
    'fast food': 'phát phút',
    'coffee shop': 'quán cà phê',
    'live stream': 'lai chim',
    'part time': 'pát tham',
    'part-time': 'pát tham',
    'full time': 'phun tham',
    'full-time': 'phun tham',
    'milk tea': 'trà sữa',
    'homestay': 'hôm xì tây',
  });

  const CORE_VI_LOANWORD_WORDS = Object.freeze({
    decal: 'đề can',
    sofa: 'sô pha',
    jeans: 'zin',
    jean: 'zin',
    vest: 'vét',
    jacket: 'giác két',
    hoodie: 'hút đi',
    sneaker: 'xì ních cơ',
    sneakers: 'xì ních cơ',
    serum: 'sê rum',
    camera: 'ca mê ra',
    laptop: 'láp tóp',
    smartphone: 'xì mát phôn',
    iphone: 'ai phôn',
    ipad: 'ai pát',
    macbook: 'mác búc',
    bluetooth: 'bờ lu tút',
    wifi: 'oai phai',
    taxi: 'tắc xi',
    grab: 'gờ ráp',
    cafe: 'cà phê',
    coffee: 'cà phê',
    latte: 'lát tê',
    pizza: 'pi da',
    hamburger: 'ham bơ gơ',
    burger: 'bơ gơ',
    menu: 'mê nu',
    bill: 'biu',
    voucher: 'vau chờ',
    combo: 'com bô',
    shipper: 'xíp pơ',
    shopee: 'sóp pi',
    zalo: 'da lô',
    facebook: 'phây búc',
    tiktok: 'tích tốc',
    youtube: 'diu túp',
    google: 'gu gồ',
    email: 'i meo',
    deadline: 'đét lai',
    livestream: 'lai chim',
    showbiz: 'sâu bít',
    sticker: 'xì tích cơ',
    poster: 'pót tơ',
    banner: 'ban nơ',
    villa: 'vi la',
    resort: 'rì sọt',
    gas: 'ga',
  });

  let _loanwordPhrases = { ...CORE_VI_LOANWORD_PHRASES };
  let _loanwordWords = { ...CORE_VI_LOANWORD_WORDS };
  let _loanwordFetchStarted = false;

  function _lazyLoadLoanwordJson() {
    if (_loanwordFetchStarted || typeof fetch !== 'function' || typeof global.location === 'undefined') return;
    _loanwordFetchStarted = true;
    fetch('./modules/giongdang/viLoanwordPhonetics.json', { cache: 'default' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.phrases && typeof data.phrases === 'object') {
          _loanwordPhrases = { ...CORE_VI_LOANWORD_PHRASES, ...data.phrases };
        }
        if (data?.words && typeof data.words === 'object') {
          _loanwordWords = { ...CORE_VI_LOANWORD_WORDS, ...data.words };
        }
      })
      .catch(() => {});
  }
  _lazyLoadLoanwordJson();

  function _escapeRegExp(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function applyViLoanwordPhoneticsClient(text) {
    let out = String(text || '');
    if (!out.trim()) return out;
    const pKeys = Object.keys(_loanwordPhrases).sort((a, b) => b.length - a.length);
    for (let i = 0; i < pKeys.length; i += 1) {
      const k = pKeys[i];
      const v = _loanwordPhrases[k];
      if (!k || !v) continue;
      const re = new RegExp(`(?<![A-Za-zÀ-ỹđĐ])${_escapeRegExp(k)}(?![A-Za-zÀ-ỹđĐ])`, 'gi');
      out = out.replace(re, v);
    }
    const wKeys = Object.keys(_loanwordWords).sort((a, b) => b.length - a.length);
    if (wKeys.length) {
      const wRe = new RegExp(`(?<![A-Za-zÀ-ỹđĐ])(${wKeys.map(_escapeRegExp).join('|')})(?![A-Za-zÀ-ỹđĐ])`, 'gi');
      out = out.replace(wRe, (m, g1) => _loanwordWords[String(g1 || '').toLowerCase()] || m);
    }
    return out;
  }

  const RE_FEMALE_HONORIFIC = /(?<![A-Za-zÀ-ỹđĐ])(?:chị|cô|bà|nàng|mẹ|má|dì|mợ|thím|em gái|công chúa|tiểu thư|nữ|kế toán nữ|thư ký nữ|bác gái|cô bé)(?![A-Za-zÀ-ỹđĐ])/i;
  const RE_MALE_HONORIFIC = /(?<![A-Za-zÀ-ỹđĐ])(?:anh|ông|chú|bác|cậu|chàng|bố|ba|tía|hắn|gã|nam|hoàng tử|thiếu gia|cụ ông|bác trai|sếp nam|thằng)(?![A-Za-zÀ-ỹđĐ])/i;
  const RE_NARRATION_VERB = /(?<![A-Za-zÀ-ỹđĐ])(?:nói|hỏi|đáp|trả lời|cười|bảo|gọi|nhắc|thì thầm|quát|gắt|rên|thở dài|kể|giải thích|ngắt lời|chen vào|lầm bầm|hét|la|mắng|nhắn|kêu|tiếp lời)(?![A-Za-zÀ-ỹđĐ])/i;

  function _inferGenderFromTag(tagStr) {
    const s = String(tagStr || '').trim();
    if (!s) return 'narrator';
    if (RE_FEMALE_HONORIFIC.test(s)) return 'female';
    if (RE_MALE_HONORIFIC.test(s)) return 'male';
    return 'narrator';
  }

  function _mapEmotionToSeStyle(emotionTag) {
    const e = String(emotionTag || '').trim().toLowerCase();
    if (e === 'dramatic_urgent' || e === 'podcast_excited') return 'intense';
    if (e === 'whisper_intimate' || e === 'sad_soft') return 'soft';
    return 'narrative';
  }

  /**
   * v230: Tách thẻ ghi chú tên nhân vật ở cuối lời thoại ra làm siêu dữ liệu phân vai TTS
   * (KHÔNG thay đổi `rawText` hiển thị!).
   * - Dạng thẻ ghi chú trần: `"Xem cái này giúp chị." — chị Hoa` / `"Xong chưa?" (cô kế toán)` / `[Anh Minh]`
   *   -> Ẩn phần thẻ khỏi `speakText` để không đọc thừa tên nhân vật, đồng thời suy ra `speakerGender`!
   * - Dạng câu trần thuật có động từ nói: `"Xem cái này đi." — chị Hoa hỏi.`
   *   -> Giữ nguyên câu đọc tự nhiên, vẫn suy ra `speakerGender` cho giọng thoại!
   */
  function extractDialogueSpeakerMeta(rawSlice, emotionTag = 'neutral_warm') {
    const orig = String(rawSlice || '').trim();
    const seStyle = _mapEmotionToSeStyle(emotionTag);
    if (!orig) {
      return { cleanText: orig, speakerName: '', speakerGender: 'narrator', seStyle, strippedTag: false };
    }

    // 1. Thẻ ngoặc đơn / ngoặc vuông cuối lời thoại: `"..." (chị Hoa)` hoặc `— ... [cô kế toán]`
    const bracketRe = /^(.*?["”»」』.!?…])\s*[(\[]\s*([^()\[\].!?]{2,36})\s*[)\]]\s*[.!?]?\s*$/;
    const mb = orig.match(bracketRe);
    if (mb && !RE_NARRATION_VERB.test(mb[2])) {
      const spName = mb[2].trim();
      const g = _inferGenderFromTag(spName);
      if (g !== 'narrator' || /^[A-ZÀ-Ỹ]/.test(spName)) {
        return { cleanText: mb[1].trim(), speakerName: spName, speakerGender: g, seStyle, strippedTag: true };
      }
    }

    // 2. Thẻ gạch ngang cuối lời thoại có ngoặc kép: `"Đưa tôi xem một chút." — chị Hoa.` / `"..." - cô kế toán`
    const dashQuoteRe = /^([«"“「『\-–—].*?["”»」』])\s*[-–—]\s*([^.!?]{2,42})[.!?]?\s*$/;
    const md = orig.match(dashQuoteRe);
    if (md) {
      const tail = md[2].trim();
      const g = _inferGenderFromTag(tail);
      if (!RE_NARRATION_VERB.test(tail)) {
        return { cleanText: md[1].trim(), speakerName: tail, speakerGender: g, seStyle, strippedTag: true };
      }
      return { cleanText: orig, speakerName: tail, speakerGender: g, seStyle, strippedTag: false };
    }

    // 3. Lời thoại gạch đầu dòng có thẻ gạch ngang trần cuối câu: `- Nhanh lên em! — chị Hoa`
    const leadDashRe = /^([-–—]\s*[^-–—\n]{4,})\s+[-–—]\s*((?:chị|cô|bà|anh|ông|chú|bác|em|sếp|kế toán|thư ký)[^.!?]{0,28})[.!?]?\s*$/i;
    const mld = orig.match(leadDashRe);
    if (mld) {
      const tail = mld[2].trim();
      const g = _inferGenderFromTag(tail);
      if (!RE_NARRATION_VERB.test(tail)) {
        return { cleanText: mld[1].trim(), speakerName: tail, speakerGender: g, seStyle, strippedTag: true };
      }
      return { cleanText: orig, speakerName: tail, speakerGender: g, seStyle, strippedTag: false };
    }

    return { cleanText: orig, speakerName: '', speakerGender: 'narrator', seStyle, strippedTag: false };
  }

  /**
   * v230: Chốt chặn Auto-QA trước khi lưu vào IndexedDB:
   * - Kiểm tra tỷ lệ thời lượng / số âm tiết trong [0.16s, 0.38s] (với câu >= 4 âm tiết) để chặn nuốt chữ / lặp cụm.
   * - Kiểm tra khoảng lặng nội câu <= 0.75s (khi văn bản không có dấu `...` / `…` / `—`).
   */
  function auditSynthesizedChunkPcm16(pcm16, sampleRate, chunk) {
    const sr = Math.max(8000, Number(sampleRate) || 22050);
    const len = pcm16?.length || 0;
    if (len < 64) {
      return { ok: false, reason: 'EMPTY_AUDIO', secPerSyl: 0, maxInternalSilenceSec: 0, score: 0 };
    }
    const text = String(chunk?.speakText || chunk?.text || '').trim();
    const sylCount = Math.max(
      Number(chunk?.syllableCount) || 0,
      text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
    );
    const durationSec = len / sr;
    const secPerSyl = sylCount > 0 ? durationSec / sylCount : 0.24;

    // Quét khung 20ms tìm vùng nói hoạt động (rms >= 0.012) & khoảng lặng dài nhất ở GIỮA câu
    const hop = Math.max(64, Math.floor(sr * 0.02));
    const nFr = Math.floor(len / hop);
    let firstActive = -1;
    let lastActive = -1;
    const activeFlags = new Uint8Array(nFr);
    for (let f = 0; f < nFr; f += 1) {
      let sumSq = 0;
      const base = f * hop;
      for (let k = 0; k < hop; k += 1) {
        const v = pcm16[base + k] / 32768;
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / hop);
      if (rms >= 0.012) {
        activeFlags[f] = 1;
        if (firstActive < 0) firstActive = f;
        lastActive = f;
      }
    }

    let maxGapFrames = 0;
    if (firstActive >= 0 && lastActive > firstActive) {
      let curGap = 0;
      for (let f = firstActive; f <= lastActive; f += 1) {
        if (activeFlags[f] === 0) {
          curGap += 1;
          if (curGap > maxGapFrames) maxGapFrames = curGap;
        } else {
          curGap = 0;
        }
      }
    }
    const maxInternalSilenceSec = Number(((maxGapFrames * hop) / sr).toFixed(3));
    const hasIntentionalPause = /\.\.\.|…|—|–/.test(text);

    const issues = [];
    let score = 100;
    if (sylCount >= 4) {
      if (secPerSyl < 0.16) {
        issues.push(`FAST_SWALLOW(${secPerSyl.toFixed(2)}s/syl)`);
        score -= Math.min(60, Math.round((0.16 - secPerSyl) * 400));
      } else if (secPerSyl > 0.38) {
        issues.push(`SLOW_DRAG(${secPerSyl.toFixed(2)}s/syl)`);
        score -= Math.min(55, Math.round((secPerSyl - 0.38) * 180));
      }
    }
    if (!hasIntentionalPause && maxInternalSilenceSec > 0.75) {
      issues.push(`LONG_INTERNAL_SILENCE(${maxInternalSilenceSec.toFixed(2)}s)`);
      score -= Math.min(60, Math.round((maxInternalSilenceSec - 0.75) * 80));
    }

    return {
      ok: issues.length === 0,
      reason: issues.join(',') || 'OK',
      secPerSyl: Number(secPerSyl.toFixed(3)),
      maxInternalSilenceSec,
      score: Math.max(0, score),
    };
  }

  function _readMod55QualityPrefs() {
    try {
      const raw = global.localStorage?.getItem('noir_mod55_giongdang_prefs_v1');
      if (raw) {
        const p = JSON.parse(raw);
        return {
          enableRoleAndEmotionAnchors: p?.enableRoleAndEmotionAnchors !== false,
          enableChunkAutoQa: p?.enableChunkAutoQa !== false,
        };
      }
    } catch (_eP) {}
    return { enableRoleAndEmotionAnchors: true, enableChunkAutoQa: true };
  }

  // --------------------------------------------------------------------------
  const DOT_PH = '\uE001';

  function protectVietnameseAndTechDots(str) {
    return String(str || '')
      // v224 (Đồng thuận Vòng 2): Bảo vệ dấu `...` / `…` theo ngữ cảnh để XÓA khựng 0.1–0.3s giữa cụm!
      // Nếu sau `...`/`…` là chữ thường (VD: "Trông cậu ... như thằng nghiện") -> giữ nguyên cùng 1 chunk,
      // chuyển thành dấu phẩy nhẹ (ngắt 60–90ms thay vì tách thành 2 chunk khựng 110–480ms!).
      .replace(/(\s*(?:\.{3,}|…+)\s*)(?=[a-zà-ỹ])/g, ', ')
      // URLs & domains
      .replace(/\bhttps?:\/\/[^\s]+/gi, (m) => m.replace(/\./g, DOT_PH))
      .replace(/\bwww\.[^\s]+/gi, (m) => m.replace(/\./g, DOT_PH))
      // IPv4 / version numbers (192.168.1.1, v2.0.3)
      .replace(/\b\d+(?:\.\d+){1,4}\b/g, (m) => m.replace(/\./g, DOT_PH))
      // Chữ viết tắt nhiều chấm (S.H.I.E.L.D, A.I, v.v., U.S.A)
      .replace(/\b(?:[A-Za-zÀ-ỹ]\.){2,}[A-Za-zÀ-ỹ]?/g, (m) => m.replace(/\./g, DOT_PH))
      // Địa danh / học vị / hành chính tiếng Việt & Anh (Tp.HCM, Q.3, P.1, Th.S, ThS., PGS., TS.)
      .replace(/\b(TP|Tp|PGS|TS|ThS|Th\.S|KS|BS|ĐH|UBND|HĐND|QĐ|TT|NĐ|Q|P|H|Mr|Mrs|Ms|Dr|Prof|St|No|Fig|vs|etc)\.(?=\s*[A-Za-zÀ-ỹ0-9])/g, (m) => m.replace(/\./g, DOT_PH))
      .replace(/\b(TP|PGS|TS|ThS|KS|BS|ĐH|UBND|HĐND|QĐ|TT|NĐ|Mr|Mrs|Ms|Dr|Prof|St|No|Fig|vs|etc)\./gi, `$1${DOT_PH}`)
      // Số thứ tự đầu dòng (1., 2., I., II.)
      .replace(/(^|\n)(\s*(?:\d{1,3}|[a-zA-Z]|[IVXLCDM]{1,5}))\.(\s+)/g, `$1$2${DOT_PH}$3`);
  }

  function restoreProtectedDots(str) {
    return String(str || '').replace(/\uE001/g, '.');
  }

  function sanitizeForSpeak(rawSlice, lang = 'vi', aggressive = false) {
    const dir = NS.giongDangDirector;
    const p6 = NS.giongDangProsody6Lang || global.NoirGiongDangProsody6Lang;
    let s = String(rawSlice || '').normalize('NFC');
    // Thay URL dài bằng cụm dễ nghe
    s = s.replace(/\bhttps?:\/\/[^\s]+/gi, lang === 'vi' ? 'liên kết web' : 'web link');
    s = s.replace(/\bwww\.[^\s]+/gi, lang === 'vi' ? 'liên kết web' : 'web link');
    // v214: Chuẩn hóa cụm giờ/số 6 ngôn ngữ (`7:15` -> `7 giờ 15 phút`) trước khi tách
    if (p6?.normalizeProsodicText) {
      s = p6.normalizeProsodicText(s, lang);
    }
    if (dir?.normalizeSpeechText6Lang) {
      s = dir.normalizeSpeechText6Lang(s, lang);
    } else {
      s = s
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[*_`~#]+/g, '')
        .replace(/[ \t]+/g, ' ')
        .trim();
    }
    if (aggressive) {
      // Mức khôi phục Tầng 2: loại ký tự lạ không đọc được, giữ chữ, số và dấu câu chuẩn
      s = s
        .replace(/[^\p{L}\p{N}\s.,!?;:()\-–—'"“”‘’%…]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }
    return s;
  }

  function hasSpeakableLetters(text) {
    return /[\p{L}\p{N}]/u.test(String(text || ''));
  }

  /**
   * v214: Chia câu siêu dài bảo toàn 100% ký tự, ưu tiên động cơ tách cụm từ ghép 6 ngôn ngữ
   * (`giongDangProsodyLexicon6Lang.js`) — KHÔNG bao giờ cắt đứt cụm giờ (`7:15`, `7 giờ 15 phút sáng`)
   * hay từ ghép 6 ngôn ngữ (`ánh nắng`, `nhợt nhạt`, `cửa sổ`, `chớp nhôm`, `tái xám`, `tro tàn`)!
   */
  function splitLongSpanLossless(rawNorm, startOff, endOff, maxChars = 260, lang = 'vi') {
    const p6 = NS.giongDangProsody6Lang || global.NoirGiongDangProsody6Lang;
    if (p6?.splitLongSpanProsodic) {
      return p6.splitLongSpanProsodic(rawNorm, startOff, endOff, lang, maxChars);
    }
    const spanText = rawNorm.slice(startOff, endOff);
    if (spanText.length <= maxChars) {
      return [{ rawStart: startOff, rawEnd: endOff, isCommaSplit: false, breakKind: 'none' }];
    }
    const pieces = [];
    let cursor = startOff;
    while (cursor < endOff) {
      const remaining = endOff - cursor;
      if (remaining <= maxChars) {
        pieces.push({ rawStart: cursor, rawEnd: endOff, isCommaSplit: false, breakKind: 'end' });
        break;
      }
      const windowStr = rawNorm.slice(cursor, cursor + maxChars);
      let cutRel = -1;
      for (let i = windowStr.length - 1; i >= 45; i -= 1) {
        const ch = windowStr[i];
        const isClockColon = ch === ':' && i > 0 && /\d/.test(windowStr[i - 1]) && /\d/.test(windowStr[i + 1] || '');
        if ((ch === ';' || ch === '—' || ch === '–' || ch === '；') || (ch === ':' && !isClockColon)) {
          cutRel = i + 1;
          break;
        }
      }
      if (cutRel < 0) {
        for (let i = windowStr.length - 1; i >= 45; i -= 1) {
          const ch = windowStr[i];
          if (ch === ',' || ch === '،' || ch === '、' || ch === '，') {
            cutRel = i + 1;
            break;
          }
        }
      }
      if (cutRel < 0) {
        for (let i = windowStr.length - 1; i >= 45; i -= 1) {
          if (/\s/.test(windowStr[i])) {
            cutRel = i + 1;
            break;
          }
        }
      }
      if (cutRel < 0) cutRel = maxChars;
      pieces.push({ rawStart: cursor, rawEnd: cursor + cutRel, isCommaSplit: true, breakKind: 'comma' });
      cursor += cutRel;
    }
    return pieces;
  }

  function prepareLosslessDocument(rawText, lang = 'vi', options = {}) {
    const rawNorm = String(rawText || '').replace(/\r\n/g, '\n').normalize('NFC');
    const maxChars = Math.max(120, Math.min(280, Number(options.maxChars) || 240));
    const modePreset = options.modePreset || 'auto';
    const dir = NS.giongDangDirector;
    const chunks = [];

    // Quét từng dòng / đoạn giữ nguyên chính xác vị trí [rawStart, rawEnd] và đánh số đoạn `paraIdx`
    const lineRe = /[^\n]+/g;
    let lineMatch;
    let paraIdx = -1;
    while ((lineMatch = lineRe.exec(rawNorm)) !== null) {
      const lineStart = lineMatch.index;
      const lineRaw = lineMatch[0];
      const lineEnd = lineStart + lineRaw.length;
      if (!lineRaw.trim()) continue;
      paraIdx += 1;

      const speakLineCheck = sanitizeForSpeak(lineRaw, lang, false);
      if (!hasSpeakableLetters(speakLineCheck)) {
        // Dòng ngăn cách (*** / --- / === / emoji): ghi nhận vào sổ cái như cue_pause thay vì bỏ ngầm!
        chunks.push({
          index: chunks.length,
          paraIdx,
          rawStart: lineStart,
          rawEnd: lineEnd,
          rawText: lineRaw,
          speakText: '',
          text: lineRaw.trim(),
          isParagraphEnd: true,
          isCommaSplit: false,
          isCuePause: true,
          pauseAfterMs: 450,
          emotionTag: 'neutral_warm',
          emotionLabel: 'Nhịp ngắt đoạn',
          speedRatio: 1.0,
          pitchOffsetSt: 0,
        });
        continue;
      }

      const safeLine = protectVietnameseAndTechDots(lineRaw);
      // Độ dài safeLine === lineRaw.length vì DOT_PH là 1 ký tự BMP!
      const sentRe = /[^.!?。！？…]+(?:[.!?。！？…]+["”»」』)\]]*|$)/g;
      const rawSentSpans = [];
      let m;
      while ((m = sentRe.exec(safeLine)) !== null) {
        const sStart = lineStart + m.index;
        const sEnd = sStart + m[0].length;
        if (rawNorm.slice(sStart, sEnd).trim()) {
          rawSentSpans.push({ rawStart: sStart, rawEnd: sEnd });
        }
      }
      if (!rawSentSpans.length) {
        rawSentSpans.push({ rawStart: lineStart, rawEnd: lineEnd });
      }

      // v209: Gộp cụm cảm thán / thoại siêu ngắn (<= 3 từ & <= 22 ký tự, VD: "Khoan đã!", "Này!", "Dừng lại!")
      // với câu liền kề trong cùng đoạn để mô hình TTS giữ trọn ngữ điệu nối âm tự nhiên,
      // nhưng vẫn giữ tách câu bình thường (>= 4 từ kết thúc dấu chấm) như "Xin chào câu một. Đây là câu hai."
      const isUltraShortPhrase = (span) => {
        const clean = rawNorm.slice(span.rawStart, span.rawEnd).trim();
        if (!clean || clean.length > 22) return false;
        const wordCount = clean.split(/\s+/).filter(Boolean).length;
        return wordCount <= 3 || (/[!?…！？]$/.test(clean) && wordCount <= 4);
      };
      const mergedSentSpans = [];
      for (let i = 0; i < rawSentSpans.length; i += 1) {
        const cur = rawSentSpans[i];
        if (isUltraShortPhrase(cur) && i + 1 < rawSentSpans.length) {
          const next = rawSentSpans[i + 1];
          if (next.rawEnd - cur.rawStart <= maxChars) {
            mergedSentSpans.push({ rawStart: cur.rawStart, rawEnd: next.rawEnd });
            i += 1;
            continue;
          }
        }
        if (isUltraShortPhrase(cur) && mergedSentSpans.length > 0) {
          const prev = mergedSentSpans[mergedSentSpans.length - 1];
          if (cur.rawEnd - prev.rawStart <= maxChars) {
            prev.rawEnd = cur.rawEnd;
            continue;
          }
        }
        mergedSentSpans.push({ ...cur });
      }

      for (let sIdx = 0; sIdx < mergedSentSpans.length; sIdx += 1) {
        const sp = mergedSentSpans[sIdx];
        const isLastInPara = sIdx === mergedSentSpans.length - 1;
        const p6 = NS.giongDangProsody6Lang || global.NoirGiongDangProsody6Lang;
        const passport = options.acousticPassport || null;
        const subSpans = splitLongSpanLossless(rawNorm, sp.rawStart, sp.rawEnd, maxChars, lang);
        for (let k = 0; k < subSpans.length; k += 1) {
          const sub = subSpans[k];
          const isLastSub = k === subSpans.length - 1;
          const rawSlice = rawNorm.slice(sub.rawStart, sub.rawEnd);
          const qPrefs = _readMod55QualityPrefs();
          const rolePre = qPrefs.enableRoleAndEmotionAnchors && lang === 'vi'
            ? extractDialogueSpeakerMeta(rawSlice, 'neutral_warm')
            : { cleanText: rawSlice, speakerName: '', speakerGender: 'narrator', seStyle: 'narrative', strippedTag: false };
          let speakText = restoreProtectedDots(sanitizeForSpeak(rolePre.cleanText, lang, false));
          if (lang === 'vi' && speakText) {
            speakText = applyViLoanwordPhoneticsClient(speakText);
          }
          const isCue = !hasSpeakableLetters(speakText);
          const emotionTag = dir?.classifySentenceRuleBased
            ? dir.classifySentenceRuleBased(speakText, modePreset)
            : 'neutral_warm';
          const seStyle = _mapEmotionToSeStyle(emotionTag);
          const emoMeta = dir?.EMOTION_STYLE_MAP?.[emotionTag] || {
            label: 'Trần thuật ấm áp',
            speedRatio: 1.0,
            pitchOffsetSt: 0,
            pauseAfterMs: 310,
          };
          const prosody6 = !isCue && p6?.analyzeSentenceProsody6Lang
            ? p6.analyzeSentenceProsody6Lang(speakText, lang, passport)
            : null;

          // v220 (Chốt cùng Gemini Neon Cao):
          // - Trong cùng mệnh đề (soft_clause): 0ms.
          // - Dấu phẩy: 45–65 ms (không còn khựng!).
          // - Giữa 2 câu cùng đoạn: 110–140 ms; cuối đoạn văn: 280–360 ms.
          const pauseAfterMs = isCue
            ? 320
            : sub.isCommaSplit && !isLastSub
              ? (sub.breakKind === 'soft_clause' ? 0 : Math.max(45, Math.min(65, Math.round(Number(prosody6?.pauseCommaMs || 55)))))
              : isLastInPara && isLastSub
                ? Math.max(260, Math.min(360, Math.round(Number(passport?.pausePeriodMs || 280))))
                : Math.max(110, Math.min(140, Math.round(Number(prosody6?.pauseAfterMs || emoMeta.pauseAfterMs || 130) * 0.55)));

          chunks.push({
            index: chunks.length,
            paraIdx,
            rawStart: sub.rawStart,
            rawEnd: sub.rawEnd,
            rawText: rawSlice,
            speakText: isCue ? '' : speakText,
            text: isCue ? rawSlice.trim() : speakText,
            isParagraphEnd: isLastInPara && isLastSub,
            isCommaSplit: Boolean(sub.isCommaSplit && !isLastSub),
            isCuePause: isCue,
            pauseAfterMs,
            emotionTag,
            emotionLabel: emoMeta.label,
            speedRatio: Number(emoMeta.speedRatio || 1.0),
            speedMult: Number(prosody6?.speedMult || 1.0),
            isDialogue: Boolean(prosody6?.isDialogue),
            isExclamation: Boolean(prosody6?.isExclamation),
            isQuestion: Boolean(prosody6?.isQuestion),
            emphasisSpans: Array.isArray(prosody6?.emphasisSpans) ? prosody6.emphasisSpans : [],
            syllableCount: Number(prosody6?.syllableCount || 0),
            pitchOffsetSt: Number(emoMeta.pitchOffsetSt || 0),
            speakerName: rolePre.speakerName || '',
            speakerGender: rolePre.speakerGender || 'narrator',
            seStyle,
          });
        }
      }
    }

    // v206: Smart Lossless Sentence Packing — với văn bản dài (> 3 câu), tự gom các câu ngắn kề nhau
    // trong CÙNG đoạn văn (không bao giờ gom qua dấu xuống dòng hoặc cue_pause) lên mốc tối ưu <= packMaxChars (200–235 ký tự)
    // giúp giảm ~40% số lượt gọi AI mà vẫn khớp 100% từng ký tự gốc (Dual-Ledger losslessVerified = true)!
    const rawSentenceCount = chunks.length;
    const enablePacking = options.enableSmartPacking !== false && rawSentenceCount > 3;
    const packLimit = Math.max(160, Math.min(240, Number(options.packMaxChars || maxChars) || 230));
    let finalChunks = chunks;

    if (enablePacking) {
      const packed = [];
      for (let i = 0; i < chunks.length; i += 1) {
        const cur = chunks[i];
        const prev = packed[packed.length - 1];
        if (
          prev &&
          !prev.isParagraphEnd &&
          !prev.isCuePause &&
          !cur.isCuePause &&
          cur.rawStart >= prev.rawEnd
        ) {
          const mergedRaw = rawNorm.slice(prev.rawStart, cur.rawEnd);
          const sameRole = (prev.speakerGender || 'narrator') === (cur.speakerGender || 'narrator');
          if (sameRole && mergedRaw.length <= packLimit && !mergedRaw.includes('\n')) {
            const qPrefsPack = _readMod55QualityPrefs();
            const rolePack = qPrefsPack.enableRoleAndEmotionAnchors && lang === 'vi'
              ? extractDialogueSpeakerMeta(mergedRaw, prev.emotionTag || 'neutral_warm')
              : { cleanText: mergedRaw };
            let mergedSpeak = restoreProtectedDots(sanitizeForSpeak(rolePack.cleanText, lang, false));
            if (lang === 'vi' && mergedSpeak) {
              mergedSpeak = applyViLoanwordPhoneticsClient(mergedSpeak);
            }
            if (hasSpeakableLetters(mergedSpeak)) {
              prev.rawEnd = cur.rawEnd;
              prev.rawText = mergedRaw;
              prev.speakText = mergedSpeak;
              prev.text = mergedSpeak;
              prev.isParagraphEnd = cur.isParagraphEnd;
              prev.isCommaSplit = cur.isCommaSplit;
              prev.pauseAfterMs = cur.pauseAfterMs;
              prev.syllableCount = (prev.syllableCount || 0) + (cur.syllableCount || 0);
              prev.packedCount = (prev.packedCount || 1) + 1;
              continue;
            }
          }
        }
        packed.push({ ...cur, index: packed.length, packedCount: 1 });
      }
      finalChunks = packed;
    }

    // Đối soát sổ cái kép (Dual-Ledger Verification): mọi ký tự không phải khoảng trắng trong rawNorm đều phải nằm trong ít nhất 1 chunk!
    const origNonWs = rawNorm.replace(/\s+/g, '');
    const covNonWs = finalChunks.map((c) => rawNorm.slice(c.rawStart, c.rawEnd)).join('').replace(/\s+/g, '');
    const losslessVerified = origNonWs.length === covNonWs.length && origNonWs === covNonWs;

    const spokenChunks = finalChunks.filter((c) => !c.isCuePause);
    const totalWords = rawNorm.trim() ? rawNorm.trim().split(/\s+/).length : 0;

    return {
      rawNorm,
      chunks: finalChunks,
      rawSentenceCount,
      totalRawChars: rawNorm.length,
      totalWords,
      totalChunks: finalChunks.length,
      totalSpokenChunks: spokenChunks.length,
      totalCuePauses: finalChunks.length - spokenChunks.length,
      losslessVerified,
      approxDurationMin: Number((totalWords / 165).toFixed(1)),
    };
  }

  // --------------------------------------------------------------------------
  // 2. SMART PIPER WASM WORKER POOL (TỰ FALLBACK MAIN THREAD NẾU file://)
  // --------------------------------------------------------------------------
  class PiperWorkerSlot {
    constructor(slotId, onModelProgress) {
      this.slotId = slotId;
      this.onModelProgress = onModelProgress;
      this.worker = null;
      this.busy = false;
      this.ready = false;
      this.chunksProcessed = 0;
      this._reqSeq = 0;
      this._pending = new Map();
    }

    _spawn() {
      this.terminate();
      const workerUrl = './modules/giongdang/giongDangTtsWorker.js';
      const w = new global.Worker(workerUrl, { type: 'module' });
      this.worker = w;
      this.ready = false;
      this.chunksProcessed = 0;
      w.onmessage = (ev) => {
        const msg = ev?.data;
        if (!msg) return;
        if (msg.type === 'MODEL_PROGRESS') {
          if (typeof this.onModelProgress === 'function') this.onModelProgress(msg);
          return;
        }
        const entry = this._pending.get(msg.reqId);
        if (!entry) return;
        clearTimeout(entry.timer);
        this._pending.delete(msg.reqId);
        if (msg.type === 'READY') {
          this.ready = true;
          entry.resolve(msg);
        } else if (msg.type === 'CHUNK_DONE') {
          this.chunksProcessed += 1;
          entry.resolve(msg);
        } else {
          entry.reject(new Error(msg.error || 'Worker synth error'));
        }
      };
      w.onerror = (err) => {
        const msg = err?.message || 'Worker crashed';
        for (const [id, entry] of this._pending.entries()) {
          clearTimeout(entry.timer);
          entry.reject(new Error(msg));
          this._pending.delete(id);
        }
        this.terminate();
      };
    }

    init(lang, voiceId = '', timbreProfile = null) {
      if (!this.worker) this._spawn();
      return this._send({ type: 'INIT', lang, voiceId, timbreProfile }, 90000);
    }

    async synthChunk(payload) {
      const recycleLimit = Math.max(40, Number(this.recycleEvery || WORKER_RECYCLE_EVERY || 80));
      if (!this.worker || this.chunksProcessed >= recycleLimit) {
        this._spawn();
        await this.init(payload.lang || 'vi', payload.voiceId || '', payload.timbreProfile || null);
      }
      this.busy = true;
      try {
        return await this._send({ type: 'SYNTH_CHUNK', ...payload }, WORKER_WATCHDOG_MS);
      } catch (err) {
        // Watchdog timeout hoặc lỗi nặng -> hủy Worker để tái tạo sạch
        this.terminate();
        throw err;
      } finally {
        this.busy = false;
      }
    }

    _send(msg, timeoutMs) {
      const reqId = `w${this.slotId}_${++this._reqSeq}`;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          this._pending.delete(reqId);
          this.terminate();
          reject(new Error('Worker timeout'));
        }, timeoutMs);
        this._pending.set(reqId, { resolve, reject, timer });
        try {
          this.worker.postMessage({ ...msg, reqId });
        } catch (err) {
          clearTimeout(timer);
          this._pending.delete(reqId);
          reject(err);
        }
      });
    }

    terminate() {
      for (const [, entry] of this._pending.entries()) {
        clearTimeout(entry.timer);
        entry.reject(new Error('Worker terminated'));
      }
      this._pending.clear();
      if (this.worker) {
        try { this.worker.terminate(); } catch (_e) {}
      }
      this.worker = null;
      this.ready = false;
      this.busy = false;
      this.chunksProcessed = 0;
    }
  }

  // --------------------------------------------------------------------------
  // 3. BỘ ĐIỀU PHỐI TRUNG TÂM `GiongDangJobOrchestrator`
  // --------------------------------------------------------------------------
  class GiongDangJobOrchestrator {
    constructor() {
      this._state = this._makeEmptyState();
      this._listeners = new Set();
      this._activeJob = null;
      this._workers = [];
      this._mainThreadFifo = Promise.resolve();
      this._audioCtx = null;
      this._activeSources = new Set();
      this._iosAudioEl = null;
      this._iosCurUrl = '';
      this._iosPrebaked = null; // { startIdx, endIdx, blobUrl, chunkMeta[] }
      this._playGenId = 0;
      this._startSeq = 0;
      this._rafId = 0;
      this._wakeLock = null;
      this._sidecarSyncedKey = '';
      this._sidecarChunkEndpointMap = new Map();
      this._sidecarBatchEndpointMap = new Map();
      this._sidecarTurboStreamMap = new Map();
      this._speedTier = 'auto';
      this._speedMode = 'turbo'; // 'turbo' | 'original_offline'
      this._lastExportBlob = null;
      this._managedJobs = new Map();
      this._viewingJobId = '';
      this._runningJobId = '';
      this._registryListeners = new Set();
      this._foregroundGraphicsActive = false;
      this._slotAvailableResolvers = [];
      if (typeof global.addEventListener === 'function') {
        global.addEventListener('bi:ram-foreground-graphics', () => {
          this._foregroundGraphicsActive = true;
        });
        global.addEventListener('bi:mod56-dehydrated', () => {
          this._foregroundGraphicsActive = false;
        });
        global.addEventListener('bi:ram-foreground-graphics-released', () => {
          this._foregroundGraphicsActive = false;
        });
      }
    }

    _makeEmptyState() {
      return {
        phase: 'idle', // idle | preparing | rendering | playing | paused | completed | error | cancelled
        jobHash: '',
        title: '',
        doneCount: 0,
        totalCount: 0,
        resumedCount: 0,
        failedCount: 0,
        failedIndices: [],
        pct: 0,
        etaSec: 0,
        activeSentenceIdx: -1,
        rangeStart: 0,
        rangeEnd: 0,
        rangeOnly: false,
        playMode: DEFAULT_PLAY_MODE,
        speed: 1.0,
        speedTier: 'auto',
        speedMode: 'turbo',
        activeTurboMode: 'turbo',
        sidecarPrivateMb: 0,
        sidecarRssMb: 0,
        ramCapMb: 1328,
        activeParallelLanes: 1,
        effectiveRamGb: 8,
        deviceKind: 'desktop',
        rawSentenceCount: 0,
        needsSidecarRestartForTurbo: false,
        minimized: false,
        modalOpen: false,
        isPlaying: false,
        isPaused: false,
        isBuffering: false,
        isCpuSlowMode: false,
        engineTier: '',
        engineLabel: '',
        statusLine: '',
        errorMessage: '',
        hasExportableAudio: false,
        totalWords: 0,
        approxDurationMin: 0,
        completedNotified: false,
      };
    }

    setSpeedTier(tier) {
      const normalized = tier === 'eco' || tier === 'turbo' ? tier : 'auto';
      this._speedTier = normalized;
      if (this._activeJob) {
        this._activeJob.speedTier = normalized;
        const accel = detectHardwareAccelerationProfile(normalized, this._activeJob.sidecarHealth || null);
        this._activeJob.accel = accel;
        const lanes = this._activeJob.backendTier === 'local_7865' ? accel.sidecarLanes : accel.browserWorkers;
        this._emitState({
          speedTier: normalized,
          activeParallelLanes: lanes,
          effectiveRamGb: accel.effectiveRamGb,
          deviceKind: accel.deviceKind,
          needsSidecarRestartForTurbo: accel.needsSidecarRestartForTurbo,
        });
      } else {
        this._emitState({ speedTier: normalized });
      }
    }

    _abortJobRequests(job) {
      if (!job || !job.abortControllers) return;
      for (const ctrl of job.abortControllers) {
        try { ctrl.abort(); } catch (_e) {}
      }
      job.abortControllers.clear();
    }

    getState() {
      return { ...this._state };
    }

    subscribe(fn) {
      if (typeof fn === 'function') this._listeners.add(fn);
      return () => this._listeners.delete(fn);
    }

    _emitState(patch = {}) {
      this._state = { ...this._state, ...patch };
      const snap = this.getState();
      for (const fn of this._listeners) {
        try { fn(snap); } catch (_e) {}
      }
      try {
        if (typeof global.dispatchEvent === 'function' && typeof global.CustomEvent === 'function') {
          global.dispatchEvent(new global.CustomEvent('gd-batch-state', { detail: snap }));
        }
      } catch (_eEv) {}
    }

    setMinimized(flag) {
      const min = Boolean(flag);
      this._emitState({ minimized: min, modalOpen: !min && this._state.phase !== 'idle' });
    }

    openProgressModal() {
      if (this._state.phase === 'idle') return;
      this._emitState({ minimized: false, modalOpen: true });
    }

    setPlayMode(mode) {
      const m = mode === 'wait_100_percent' ? 'wait_100_percent' : 'stream_when_ready';
      if (this._activeJob) this._activeJob.playMode = m;
      this._emitState({ playMode: m });
      // Nếu người dùng vừa chuyển từ đợi 100% sang nghe ngay và đủ đệm -> phát ngay!
      if (m === 'stream_when_ready' && this._activeJob && !this._activeJob.playbackStarted) {
        this._maybeStartPlayback(this._activeJob);
      }
    }

    setSpeedMode(mode) {
      const m = mode === 'original_offline' ? 'original_offline' : 'turbo';
      this._speedMode = m;
      if (this._activeJob) this._activeJob.speedMode = m;
      this._emitState({ speedMode: m });
    }

    setSpeed(newSpeed) {
      const sp = Math.max(0.60, Math.min(1.80, Number(newSpeed) || 1.0));
      if (this._activeJob) this._activeJob.speed = sp;
      // v228 (Gate G5): Áp nóng tốc độ phát < 16 ms, giữ 100% cache WAV 1.0x (0 tổng hợp lại)!
      for (const src of this._activeSources) {
        try { src.playbackRate.value = sp; } catch (_e) {}
      }
      if (this._iosAudioEl) {
        try {
          this._iosAudioEl.playbackRate = sp;
          this._iosAudioEl.preservesPitch = true;
          this._iosAudioEl.webkitPreservesPitch = true;
        } catch (_e) {}
      }
      this._emitState({ speed: sp });
    }

    _unlockAudioSync() {
      try {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (AudioCtx && !isIosSafariEnv()) {
          if (!this._audioCtx || this._audioCtx.state === 'closed') {
            this._audioCtx = new AudioCtx();
          }
          if (this._audioCtx.state === 'suspended') {
            this._audioCtx.resume().catch(() => {});
          }
        }
        if (isIosSafariEnv() && typeof global.Audio === 'function') {
          if (!this._iosAudioEl) {
            this._iosAudioEl = new global.Audio();
            this._iosAudioEl.playsInline = true;
            this._iosAudioEl.preload = 'auto';
          }
          try {
            if (global.navigator?.audioSession) {
              global.navigator.audioSession.type = 'playback';
            }
          } catch (_eAs) {}
        }
      } catch (_eUnlock) {}
    }

    async _acquireWakeLock() {
      try {
        if (global.navigator?.wakeLock?.request && !this._wakeLock) {
          this._wakeLock = await global.navigator.wakeLock.request('screen');
          this._wakeLock.addEventListener?.('release', () => {
            this._wakeLock = null;
          });
        }
      } catch (_eWl) {}
    }

    _releaseWakeLock() {
      try {
        if (this._wakeLock) {
          this._wakeLock.release().catch(() => {});
          this._wakeLock = null;
        }
      } catch (_eWl) {}
    }

    _playCompletionChimeIfQuiet() {
      // Chỉ kêu chuông tinh nhẹ 120ms khi không đang đọc âm thanh
      if (this._state.isPlaying) return;
      try {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = this._audioCtx && this._audioCtx.state === 'running' ? this._audioCtx : new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.09);
        gain.gain.setValueAtTime(0.001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      } catch (_eChime) {}
    }

    _stopPlaybackOnly() {
      this._playGenId += 1;
      if (this._rafId) {
        try { global.cancelAnimationFrame(this._rafId); } catch (_e) {}
        this._rafId = 0;
      }
      for (const src of this._activeSources) {
        try { src.onended = null; src.stop(); } catch (_e) {}
      }
      this._activeSources.clear();
      if (this._iosAudioEl) {
        try {
          this._iosAudioEl.onended = null;
          this._iosAudioEl.ontimeupdate = null;
          this._iosAudioEl.pause();
        } catch (_e) {}
      }
      if (this._iosPrebaked?.blobUrl) {
        try { URL.revokeObjectURL(this._iosPrebaked.blobUrl); } catch (_e) {}
        this._iosPrebaked = null;
      }
      if (this._iosCurUrl) {
        try { URL.revokeObjectURL(this._iosCurUrl); } catch (_e) {}
        this._iosCurUrl = '';
      }
    }

    stop(cancelBackground = true) {
      this._stopPlaybackOnly();
      if (cancelBackground) {
        this._startSeq += 1;
      }
      if (cancelBackground && this._activeJob) {
        const oldJob = this._activeJob;
        oldJob.cancelled = true;
        this._abortJobRequests(oldJob);
        oldJob.doneResolve?.({ ok: false, cancelled: true, errorCode: 'CANCELLED', reason: 'Người dùng đã dừng.' });
        this._activeJob = null;
        this._terminateAllWorkers();
        this._releaseWakeLock();
        this._emitState({
          phase: 'cancelled',
          isPlaying: false,
          isPaused: false,
          isBuffering: false,
          modalOpen: false,
          minimized: false,
          statusLine: 'Đã dừng đọc.',
        });
      } else {
        this._emitState({ isPlaying: false, isPaused: true, isBuffering: false, phase: this._state.doneCount >= this._state.totalCount ? 'completed' : 'paused' });
      }
    }

    pause() {
      if (!this._activeJob) return;
      this._activeJob.paused = true;
      if (this._audioCtx && this._audioCtx.state === 'running') {
        this._audioCtx.suspend().catch(() => {});
      }
      if (this._iosAudioEl && !this._iosAudioEl.paused) {
        try { this._iosAudioEl.pause(); } catch (_e) {}
      }
      this._emitState({ isPlaying: false, isPaused: true, phase: 'paused' });
    }

    resume() {
      if (!this._activeJob) return;
      this._activeJob.paused = false;
      if (this._audioCtx && this._audioCtx.state === 'suspended') {
        this._audioCtx.resume().catch(() => {});
        this._emitState({ isPlaying: true, isPaused: false, phase: 'playing' });
        return;
      }
      if (this._iosAudioEl && this._iosAudioEl.src) {
        this._iosAudioEl.play().catch(() => {});
        this._emitState({ isPlaying: true, isPaused: false, phase: 'playing' });
        return;
      }
      // Nếu chưa từng phát (đợi 100% xong mới bấm Nghe ngay)
      const startAt = Math.max(0, this._activeJob.currentPlayIdx || 0);
      this.seekToChunk(startAt, true);
    }

    /**
     * Tua tức thì đến câu bất kỳ (vd câu #500 trong 20.000 từ) bằng Mutable Viewport Cursor!
     * KHÔNG giết Worker đang làm dở câu cũ — chỉ đổi hướng ưu tiên [idx..idx+12] và phát ngay khi sẵn sàng!
     */
    seekToChunk(targetIdx, autoStart = true) {
      const job = this._activeJob;
      if (!job || !job.chunks.length) return;
      const clamped = Math.max(0, Math.min(job.chunks.length - 1, Math.floor(Number(targetIdx) || 0)));
      if (clamped < job.rangeStart) job.rangeStart = clamped;
      if (clamped > job.rangeEnd) job.rangeEnd = clamped;
      job.viewportAnchor = clamped;
      job.currentPlayIdx = clamped;
      job.paused = false;
      this._stopPlaybackOnly();
      const myGen = this._playGenId;
      this._emitState({ activeSentenceIdx: clamped, rangeStart: job.rangeStart, rangeEnd: job.rangeEnd });
      if (autoStart) {
        job.playbackStarted = true;
        this._runPlaybackLoop(job, clamped, myGen);
      }
    }

    /**
     * v212: Cập nhật phạm vi đọc `[startIdx..endIdx]` / `rangeOnly` ngay trên job đang sống (giữ 100% cache!)
     */
    reconfigureRange(startIdx, endIdx, rangeOnly = false, autoStart = true) {
      const job = this._activeJob;
      if (!job || !job.chunks.length) return false;
      const n = job.chunks.length;
      const s = Math.max(0, Math.min(n - 1, Math.floor(Number(startIdx) || 0)));
      const e = Math.max(s, Math.min(n - 1, endIdx !== undefined && endIdx !== null ? Math.floor(Number(endIdx)) : n - 1));
      job.rangeStart = s;
      job.rangeEnd = e;
      job.rangeOnly = Boolean(rangeOnly);
      job.viewportAnchor = s;
      job.currentPlayIdx = s;
      job.paused = false;
      this._stopPlaybackOnly();
      this._emitState({
        rangeStart: s,
        rangeEnd: e,
        rangeOnly: job.rangeOnly,
        activeSentenceIdx: s,
      });
      // Đánh thức background pool nếu phạm vi mới có câu chưa render
      let hasPending = false;
      for (let i = s; i <= e; i += 1) {
        if (job.statuses[i] === 'pending') { hasPending = true; break; }
      }
      if (hasPending && !job._poolRunning) {
        this._runBackgroundRenderPool(job);
      }
      if (autoStart) {
        job.playbackStarted = true;
        const myGen = this._playGenId;
        this._runPlaybackLoop(job, s, myGen);
      }
      return true;
    }

    _terminateAllWorkers() {
      for (let i = 0; i < this._workers.length; i += 1) {
        this._workers[i].terminate();
      }
      this._workers = [];
    }

    // ------------------------------------------------------------------------
    // 4. KHỞI CHẠY PHIÊN ĐỌC LIỀN MẠCH TOÀN VĂN (2 CÂU -> 20.000+ TỪ)
    // ------------------------------------------------------------------------
    async startJob(rawText, options = {}) {
      const vault = NS.giongDangJobVault || global.NoirGiongDangJobVault;
      const dsp = NS.giongDangPureDsp || global.NoirGiongDangPureDsp;
      if (!vault || !dsp) {
        return { ok: false, errorCode: 'MISSING_CORE', reason: 'Thiếu lõi xử lý Giọng Đăng v203.' };
      }

      // v212: Tăng `_startSeq` đồng bộ trước mọi `await` -> chặn tuyệt đối async race condition khi đổi nóng Giọng Đăng <-> AI Hệ Thống!
      const mySeq = ++this._startSeq;
      const isSuperseded = () => mySeq !== this._startSeq || (typeof options.isStaleFn === 'function' && options.isStaleFn());

      // v205: Hủy sạch job cũ + giải phóng doneResolve & hủy fetch đang treo -> 0% Promise treo hay Toast đè!
      if (this._activeJob) {
        const prevJob = this._activeJob;
        prevJob.cancelled = true;
        this._abortJobRequests(prevJob);
        this._stopPlaybackOnly();
        prevJob.doneResolve?.({ ok: false, cancelled: true, errorCode: 'SUPERSEDED', reason: 'Đã chuyển sang phiên đọc mới.' });
        this._activeJob = null;
      }
      this._unlockAudioSync();

      const lang = String(options.lang || 'vi');
      const speedTier = options.speedTier === 'eco' || options.speedTier === 'turbo' ? options.speedTier : (this._speedTier || 'auto');
      this._speedTier = speedTier;
      const sidecarHealth = options.sidecarHealth || (options.sidecarDevice ? { device: options.sidecarDevice } : null);
      const accel = detectHardwareAccelerationProfile(speedTier, sidecarHealth);

      const use1To1 = options.enableSmartPacking === false;
      const doc =
        options.precomputedDoc && Array.isArray(options.precomputedDoc.chunks) && options.precomputedDoc.chunks.length
          ? options.precomputedDoc
          : prepareLosslessDocument(rawText, lang, {
              maxChars: options.maxChars || accel.packMaxChars || 235,
              packMaxChars: accel.packMaxChars || 235,
              enableSmartPacking: !use1To1,
              modePreset: options.modePreset || 'auto',
            });
      if (!doc.chunks.length) {
        return { ok: false, errorCode: 'EMPTY_TEXT', reason: 'Vui lòng nhập văn bản cần đọc.' };
      }

      const rangeStart = Math.max(0, Math.min(doc.chunks.length - 1, Math.floor(Number(options.startIndex) || 0)));
      const rangeEnd = Math.max(
        rangeStart,
        Math.min(doc.chunks.length - 1, options.endIndex !== undefined && options.endIndex !== null ? Math.floor(Number(options.endIndex)) : doc.chunks.length - 1)
      );
      const rangeOnly = Boolean(options.rangeOnly);
      const targetRangeCount = Math.max(1, rangeEnd - rangeStart + 1);

      const profile = options.profile || {};
      const clips = Array.isArray(options.clips) ? options.clips : [];
      const sidecarUrl = String(options.sidecarUrl || '').trim().replace(/\/+$/, '');
      const backendTier = options.backendTier || (sidecarUrl ? 'local_7865' : 'browser_piper_wasm');
      const requireRealClone = Boolean(options.requireRealClone);
      const isCpuSidecar = backendTier === 'local_7865' && String(options.sidecarDevice || sidecarHealth?.device || 'cpu').toLowerCase() === 'cpu';
      const activeParallelLanes = backendTier === 'local_7865' ? accel.sidecarLanes : accel.browserWorkers;
      const engineLabel =
        options.engineLabel ||
        (backendTier === 'local_7865'
          ? '🖥️ Máy tính cá nhân (Giọng thật liền mạch)'
          : '📱 Đọc trực tiếp trên máy (100% miễn phí)');

      const clipPackSig = clips
        .map((c) => `${c.anchorId || 'a'}:${c.wavBlob?.size || 0}`)
        .join('|');
      const voicePackSig = [
        clipPackSig || 'noclips',
        String(profile.updatedAt || ''),
        String(profile.speakerEmbeddingB64 || '').slice(0, 16),
        options.targetSpeakerEmbedding?.length >= 256 ? 'ov2_v211_dest_tone_ok' : 'dsp_v211',
        String(profile.timbreProfile?.version || profile.acousticPassport?.version || ''),
      ]
        .filter(Boolean)
        .join('::');

      const lockedVoiceSeed = Number(options.voiceSeed || profile.lockedVoiceSeed || 101);
      const chunkerVersion = doc.chunks.some((c) => (c.packedCount || 1) > 1) ? 'u212_pack' : 'u212_1to1';
      const jobHash = await vault.computeJobHash({
        profileId: profile.id || 'default',
        voicePackSig,
        lang,
        lockedVoiceSeed,
        backendTier,
        requireRealClone,
        dspVersion: dsp.DSP_VERSION,
        chunkerVersion,
        rawText: doc.rawNorm,
      });
      if (isSuperseded()) return { ok: false, cancelled: true, errorCode: 'SUPERSEDED', reason: 'Đã hủy do chuyển phiên.' };

      await vault.enforceLruQuota(jobHash);
      if (isSuperseded()) return { ok: false, cancelled: true, errorCode: 'SUPERSEDED', reason: 'Đã hủy do chuyển phiên.' };
      const completedSet = await vault.getCompletedChunkIndices(jobHash, { requireRealClone });
      if (isSuperseded()) return { ok: false, cancelled: true, errorCode: 'SUPERSEDED', reason: 'Đã hủy do chuyển phiên.' };

      // Các dòng cue_pause không cần gọi AI -> đánh dấu done ngay và lưu nhẹ vào vault
      for (let i = 0; i < doc.chunks.length; i += 1) {
        if (doc.chunks[i].isCuePause && !completedSet.has(i)) {
          await vault.putChunk(jobHash, i, {
            pcm16Buffer: new ArrayBuffer(0),
            sampleRate: 22050,
            durationMs: 0,
            pauseAfterMs: doc.chunks[i].pauseAfterMs,
            isCuePause: true,
            isCloned: true,
            requireRealClone,
            engine: 'cue_pause',
          });
          completedSet.add(i);
        }
      }
      if (isSuperseded()) return { ok: false, cancelled: true, errorCode: 'SUPERSEDED', reason: 'Đã hủy do chuyển phiên.' };

      // v207 Mobile Fast-Start: trên điện thoại chỉ đợi 100% khi <= 3 câu; >= 4 câu phát ngay sau 1-2 câu đầu!
      const isShortText = accel.deviceKind === 'mobile'
        ? targetRangeCount <= 3
        : (rangeOnly ? targetRangeCount <= 4 : doc.totalRawChars <= SHORT_TEXT_FULL_PRERENDER_CHARS);
      const playMode =
        options.playMode === 'wait_100_percent'
          ? 'wait_100_percent'
          : isShortText
            ? 'wait_100_percent'
            : DEFAULT_PLAY_MODE;

      const statuses = new Array(doc.chunks.length);
      let doneInRange = 0;
      for (let i = 0; i < doc.chunks.length; i += 1) {
        const isDone = completedSet.has(i);
        statuses[i] = isDone ? 'done' : 'pending';
        if (isDone && i >= rangeStart && i <= rangeEnd) doneInRange += 1;
      }

      const resumedCount = completedSet.size;
      const job = {
        jobHash,
        jobId: jobHash,
        serverJobId: String(options.serverJobId || ''),
        sourceModule: String(options.sourceModule || options.sourceId || 'voice_studio'),
        docId: String(options.docId || jobHash),
        title: String(options.title || options.sourceLabel || (doc.chunks[0]?.text || 'Đọc văn bản').slice(0, 56)),
        lang,
        doc,
        chunks: doc.chunks,
        statuses, // 'pending' | 'running' | 'done' | 'failed'
        failedIndices: new Set(),
        doneCount: resumedCount,
        resumedCount,
        totalCount: doc.chunks.length,
        rangeStart,
        rangeEnd,
        rangeOnly,
        targetRangeCount,
        playMode,
        isShortText,
        speed: Math.max(0.75, Math.min(1.5, Number(options.speed || options.baseSpeed) || 1.0)),
        profile,
        clips,
        timbreProfile: options.timbreProfile || profile.timbreProfile || null,
        targetSpeakerEmbedding: options.targetSpeakerEmbedding || null,
        sidecarUrl,
        sidecarPin: String(options.sidecarPin || '').trim(),
        sidecarDevice: String(options.sidecarDevice || sidecarHealth?.device || 'cpu').toLowerCase(),
        sidecarHealth,
        speedTier,
        accel,
        backendTier,
        engineLabel,
        lockedVoiceSeed,
        requireRealClone,
        hasAiScript: Boolean(options.hasAiScript),
        phoneticMode: String(options.phoneticMode || 'A').toUpperCase() === 'B' ? 'B' : 'A',
        needsRefAudioUpload: clips.length > 0,
        anyClonedChunk: backendTier === 'local_7865' && resumedCount > 0,
        lastErrorCode: '',
        lastErrorReason: '',
        abortControllers: new Set(),
        viewportAnchor: rangeStart,
        currentPlayIdx: rangeStart,
        playbackStarted: false,
        paused: false,
        cancelled: false,
        _poolRunning: false,
        startedAt: Date.now(),
        synthTimesMs: [],
        audioDurationsMs: [],
        targetSampleRate: backendTier === 'local_7865' && doc.approxDurationMin > 40 ? 24000 : backendTier === 'local_7865' ? 48000 : 22050,
        onProgress: typeof options.onProgress === 'function' ? options.onProgress : () => {},
        onSentenceActive: typeof options.onSentenceActive === 'function' ? options.onSentenceActive : () => {},
        onComplete: typeof options.onComplete === 'function' ? options.onComplete : () => {},
        doneResolve: null,
      };

      this._activeJob = job;
      this._runningJobId = jobHash;
      this._viewingJobId = jobHash;
      this.registerManagedJob({
        jobId: jobHash,
        jobHash,
        serverJobId: job.serverJobId || '',
        sourceModule: job.sourceModule,
        docId: job.docId,
        title: job.title,
        lang: job.lang,
        speedMode: job.speedMode || this._speedMode || 'turbo',
        hasAiScript: job.hasAiScript,
        status: 'running',
        priority: 1,
        totalChunks: job.totalCount,
        doneChunks: job.doneCount,
        engineActual: job.engineLabel || job.backendTier,
        sidecarPrivateMb: job.sidecarPrivateMb || 0,
      });
      await vault.saveJobMeta({
        jobHash,
        totalChunks: doc.chunks.length,
        totalWords: doc.totalWords,
        backendTier,
        requireRealClone,
        lang,
        approxBytes: 0,
      });
      if (isSuperseded() || job.cancelled) return { ok: false, cancelled: true, errorCode: 'SUPERSEDED', reason: 'Đã hủy do chuyển phiên.' };

      const rangeAlreadyDone = doneInRange >= targetRangeCount;
      const effectiveDone = rangeOnly ? doneInRange : resumedCount;
      const effectiveTotal = rangeOnly ? targetRangeCount : doc.chunks.length;
      const initPct = Math.max(effectiveDone > 0 ? Math.round((effectiveDone / Math.max(1, effectiveTotal)) * 100) : 3, 0);
      const rangeTag = rangeOnly
        ? ` (Đoạn câu #${rangeStart + 1}→#${rangeEnd + 1})`
        : rangeStart > 0
          ? ` (Bắt đầu từ câu #${rangeStart + 1})`
          : '';
      const resumeLine =
        effectiveDone > 0 && effectiveDone < effectiveTotal
          ? `⚡ Đã có sẵn ${effectiveDone} câu — đang xử lý nốt ${effectiveTotal - effectiveDone} câu${rangeTag}`
          : rangeAlreadyDone
            ? `⚡ Đã sẵn sàng 100%${rangeTag} từ bộ nhớ trên máy!`
            : `📦 Đã đóng gói ${effectiveTotal} câu${rangeTag} — đang nạp ${activeParallelLanes} luồng song song...`;

      this._emitState({
        phase: rangeAlreadyDone ? 'completed' : 'rendering',
        jobHash,
        title: options.title || `Văn bản (${doc.totalWords.toLocaleString('vi-VN')} từ)`,
        doneCount: effectiveDone,
        totalCount: effectiveTotal,
        resumedCount,
        failedCount: 0,
        failedIndices: [],
        pct: initPct,
        etaSec: 0,
        activeSentenceIdx: rangeStart,
        rangeStart,
        rangeEnd,
        rangeOnly,
        playMode,
        speed: job.speed,
        speedTier,
        activeParallelLanes,
        effectiveRamGb: accel.effectiveRamGb,
        deviceKind: accel.deviceKind,
        rawSentenceCount: doc.rawSentenceCount || doc.chunks.length,
        needsSidecarRestartForTurbo: backendTier === 'local_7865' && accel.needsSidecarRestartForTurbo,
        minimized: false,
        modalOpen: options.showLoadingModal !== false,
        isPlaying: false,
        isPaused: false,
        isBuffering: false,
        isCpuSlowMode: isCpuSidecar,
        engineTier: backendTier,
        engineLabel,
        statusLine: resumeLine,
        errorMessage: '',
        hasExportableAudio: resumedCount > 0,
        totalWords: doc.totalWords,
        approxDurationMin: doc.approxDurationMin,
        completedNotified: false,
      });

      job.onProgress({ pct: initPct, label: resumeLine });
      this._acquireWakeLock();

      // Đồng bộ mẫu giọng sang Sidecar (đúng profileId chuỗi!) & dò khả năng endpoint 1 lần
      if (backendTier === 'local_7865' && sidecarUrl) {
        await this._ensureSidecarVoiceBankSynced(job);
        if (isSuperseded() || job.cancelled) return { ok: false, cancelled: true, errorCode: 'SUPERSEDED' };
        await this._detectSidecarChunkEndpoint(sidecarUrl);
        if (isSuperseded() || job.cancelled) return { ok: false, cancelled: true, errorCode: 'SUPERSEDED' };
      }

      const completionPromise = new Promise((resolve) => {
        job.doneResolve = resolve;
      });

      // Nếu phạm vi chọn đã xong 100% từ cache -> phát ngay từ rangeStart!
      if (rangeAlreadyDone && (rangeOnly || resumedCount >= doc.chunks.length)) {
        this._onAllChunksRendered(job);
        if (options.autoPlay !== false) {
          this._maybeStartPlayback(job, true);
        }
      } else {
        // v209: Nhịp tim tiến độ sống (mỗi 700ms) -> không bao giờ đứng chết ở 0% khi câu đầu đang tổng hợp!
        if (this._heartbeatTimer) clearInterval(this._heartbeatTimer);
        this._heartbeatTimer = setInterval(() => {
          if (!this._activeJob || this._activeJob !== job || job.cancelled || job.doneCount >= job.totalCount) {
            clearInterval(this._heartbeatTimer);
            this._heartbeatTimer = null;
            return;
          }
          const elapsedSec = Math.max(1, Math.round((Date.now() - job.startedAt) / 1000));
          const runningIdx = [];
          for (let i = 0; i < job.statuses.length && runningIdx.length < 4; i += 1) {
            if (job.statuses[i] === 'running') runningIdx.push(`#${i + 1}`);
          }
          const realPct = Math.round((job.doneCount / Math.max(1, job.totalCount)) * 100);
          // Khi câu đầu tiên đang xử lý, nhích nhẹ thanh tiến độ hoạt động (3%..14%) để người dùng thấy rõ hệ thống đang chạy!
          const livePct = job.doneCount === 0
            ? Math.min(14, 3 + Math.floor(elapsedSec * 1.4))
            : Math.min(99, realPct);
          const runningLabel = runningIdx.length
            ? `đang dựng câu ${runningIdx.join(', ')}`
            : 'đang ghép nối âm thanh';
          const liveLine = `⚡ Đang xử lý song song (${job.doneCount}/${job.totalCount} câu xong · ${runningLabel} · ${elapsedSec}s)...`;
          this._emitState({ pct: livePct, statusLine: liveLine });
        }, 700);
        // Bắt đầu chạy song song Scheduler + tự kích hoạt phát khi đủ đệm!
        this._runBackgroundRenderPool(job);
      }

      return completionPromise;
    }

    async _detectSidecarChunkEndpoint(sidecarUrl) {
      const cleanUrl = String(sidecarUrl || '').trim().replace(/\/+$/, '');
      if (!cleanUrl) return false;
      if (this._sidecarChunkEndpointMap.has(cleanUrl)) {
        return this._sidecarChunkEndpointMap.get(cleanUrl);
      }
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const tmr = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_e) {} }, 1800) : null;
      try {
        const res = await fetch(`${cleanUrl}/openapi.json`, { method: 'GET', signal: ctrl ? ctrl.signal : undefined });
        if (res.ok) {
          const oa = await res.json().catch(() => null);
          const hasChunk = Boolean(oa?.paths && oa.paths['/api/v1/synthesize-chunk']);
          const hasBatch = Boolean(oa?.paths && oa.paths['/api/v1/synthesize-batch']);
          const hasTurboStream = Boolean(oa?.paths && oa.paths['/api/v1/synthesize-turbo-stream']);
          this._sidecarChunkEndpointMap.set(cleanUrl, hasChunk);
          this._sidecarBatchEndpointMap.set(cleanUrl, hasBatch);
          this._sidecarTurboStreamMap.set(cleanUrl, hasTurboStream);
          return hasChunk;
        }
      } catch (_eOa) {
      } finally {
        if (tmr) clearTimeout(tmr);
      }
      return true;
    }

    async _ensureSidecarVoiceBankSynced(job) {
      try {
        const profileIdStr = String(job.profile?.id || 'voice_giongdang_primary');
        const clipSig = job.clips.map((c) => `${c.anchorId}:${c.wavBlob?.size || 0}`).join('|');
        const syncKey = `${job.sidecarUrl}::${profileIdStr}::${clipSig}`;
        if (this._sidecarSyncedKey === syncKey) {
          job.needsRefAudioUpload = false;
          return true;
        }
        const dir = NS.giongDangDirector;
        if (dir?.syncVoiceBankToSidecar && job.clips.length > 0) {
          // v205 FIX: truyền đúng chuỗi `profileIdStr` + v207 truyền `job.sidecarPin`
          const res = await dir.syncVoiceBankToSidecar(job.sidecarUrl, profileIdStr, job.clips, job.sidecarPin || '');
          if (res?.ok) {
            this._sidecarSyncedKey = syncKey;
            job.needsRefAudioUpload = false;
            return true;
          }
          job.needsRefAudioUpload = true;
          return false;
        }
        job.needsRefAudioUpload = false;
        return true;
      } catch (_eSync) {
        job.needsRefAudioUpload = job.clips.length > 0;
        return false;
      }
    }

    _claimNextChunkIndex(job) {
      const n = job.chunks.length;
      const rStart = Math.max(0, Math.min(n - 1, Number(job.rangeStart) || 0));
      const rEnd = Math.max(rStart, Math.min(n - 1, Number.isFinite(Number(job.rangeEnd)) ? Number(job.rangeEnd) : n - 1));
      const anchor = Math.max(rStart, Math.min(rEnd, job.viewportAnchor || rStart));
      const endWin = Math.min(rEnd, anchor + VIEWPORT_RADIUS);

      // Ưu tiên 1: Quét cửa sổ ngay trước mắt [anchor .. min(rEnd, anchor + 12)] -> tua câu #340 ăn ngay!
      for (let i = anchor; i <= endWin; i += 1) {
        if (job.statuses[i] === 'pending') {
          job.statuses[i] = 'running';
          return i;
        }
      }
      // Ưu tiên 2: Quét thẳng tiếp phần còn lại trong phạm vi [endWin + 1 .. rEnd]
      for (let i = endWin + 1; i <= rEnd; i += 1) {
        if (job.statuses[i] === 'pending') {
          job.statuses[i] = 'running';
          return i;
        }
      }
      // Nếu chỉ nghe 1 đoạn [A..B] (`rangeOnly === true`) -> TUYỆT ĐỐI KHÔNG cày thừa ngoài phạm vi!
      if (job.rangeOnly) {
        for (let i = rStart; i < anchor; i += 1) {
          if (job.statuses[i] === 'pending') {
            job.statuses[i] = 'running';
            return i;
          }
        }
        return -1;
      }
      // Ưu tiên 3 (khi đọc tiếp từ câu K tới hết): chỉ lấp nền [0 .. anchor - 1] sau khi [anchor .. rEnd] xong hết!
      for (let i = 0; i < anchor; i += 1) {
        if (job.statuses[i] === 'pending') {
          job.statuses[i] = 'running';
          return i;
        }
      }
      return -1;
    }

    async _runBackgroundRenderPool(job) {
      job._poolRunning = true;
      const vault = NS.giongDangJobVault || global.NoirGiongDangJobVault;
      const isSidecar = job.backendTier === 'local_7865' && Boolean(job.sidecarUrl);
      const useWorker = !isSidecar && canUseModuleWorker();
      const accel = job.accel || detectHardwareAccelerationProfile(job.speedTier || 'auto', job.sidecarHealth || null);
      const remainingToDo = Math.max(1, job.totalCount - job.doneCount);
      const desiredConcurrency = isSidecar
        ? Math.min(remainingToDo, Math.max(1, accel.sidecarLanes || 1))
        : Math.min(remainingToDo, Math.max(1, accel.browserWorkers || 1));

      const onModelProgress = (msg) => {
        if (job.cancelled) return;
        const pct = Number(msg?.pct || 0);
        const isOv2 = msg?.voiceId === 'openvoice_v2_onnx';
        const line = isOv2
          ? `🧬 Đang tải lõi màu giọng thật lần đầu (${pct}%) — chỉ tải 1 lần, lưu vĩnh viễn trên máy...`
          : `📥 Đang tải gói đọc đa ngôn ngữ lần đầu (${pct}%) — chỉ tải 1 lần, dùng mãi mãi...`;
        this._emitState({ statusLine: line });
        job.onProgress({ pct: Math.max(2, Math.min(18, Math.round(pct * 0.18))), label: line });
      };

      const slots = [];
      const gov = NS.ramGovernor || global.BiRamGovernor;
      // Loại trừ tương hỗ Web – Sidecar: Khi dùng Sidecar PC -> chấm dứt 100% WASM Workers trên Web!
      if (isSidecar && Array.isArray(this._workers) && this._workers.length) {
        this._workers.forEach((w) => { try { w.terminate(); } catch (_e) {} });
        this._workers = [];
        gov?.releaseBucket?.('tts_worker');
      }
      if (useWorker) {
        const estWorkerBytes = (job.targetSpeakerEmbedding ? 380 : 165) * 1024 * 1024;
        const w1 = new PiperWorkerSlot(1, onModelProgress);
        w1.recycleEvery = Number(accel.recycleEvery || 80);
        this._workers = [w1];
        gov?.forceAcquire?.('tts_worker_1', 'tts_worker', estWorkerBytes);
        try {
          await w1.init(job.lang, '', job.timbreProfile);
          slots.push(w1);
          if (desiredConcurrency >= 2 && remainingToDo >= 2 && !job.cancelled) {
            const extraInit = [];
            for (let s = 2; s <= desiredConcurrency; s += 1) {
              // Hạch toán trần cứng <= 1/12 RAM qua RamGovernor trước khi mở thêm bất kỳ Worker nào!
              if (gov && !gov.acquire(`tts_worker_${s}`, 'tts_worker', estWorkerBytes)) {
                break;
              }
              const wk = new PiperWorkerSlot(s, onModelProgress);
              wk.recycleEvery = Number(accel.recycleEvery || 80);
              this._workers.push(wk);
              extraInit.push(
                wk
                  .init(job.lang, '', job.timbreProfile)
                  .then(() => slots.push(wk))
                  .catch(() => {
                    wk.terminate();
                    gov?.release?.(`tts_worker_${s}`);
                  })
              );
            }
            await Promise.allSettled(extraInit);
          }
        } catch (_eW1) {
          w1.terminate();
          gov?.releaseBucket?.('tts_worker');
          this._workers = [];
        }
      }

      const workerCount = isSidecar ? desiredConcurrency : (slots.length > 0 ? slots.length : 1);
      this._emitState({ activeParallelLanes: workerCount });

      // v224 Full-Wave Parallel Batching: MỞ CHO CẢ CPU LẪN GPU CUDA!
      // Nếu còn < N câu -> gửi gọn đúng 1 sóng duy nhất, tuyệt đối không rụng về xử lý 1-by-1!
      const cleanUrl = String(job.sidecarUrl || '').replace(/\/+$/, '');
      const foregroundGraphicsActive = Boolean(this._foregroundGraphicsActive);
      const effectiveWaveSize = foregroundGraphicsActive ? 1 : Math.max(2, Number(accel.sidecarBatchSize || 8));

      // v228 (Gate G1–G5): Ưu tiên đường ống NDJSON Streaming Siêu Tốc (20-Async edge-tts -> 1 OpenVoice v2 In-Memory)!
      const canTurboNdjson =
        isSidecar &&
        (Boolean(job.sidecarHealth?.turbo_stream_ready) || this._sidecarTurboStreamMap.get(cleanUrl) === true) &&
        remainingToDo >= 1;
      if (canTurboNdjson) {
        const turboOk = await this._runSidecarTurboNdjsonStream(job, cleanUrl, String(job.profile?.id || 'voice_giongdang_primary'));
        if (job.cancelled) return;
        if (turboOk) {
          this._onAllChunksRendered(job);
          this._maybeStartPlayback(job, true);
          return;
        }
      }

      const useFullWaveBatch =
        isSidecar &&
        this._sidecarBatchEndpointMap.get(cleanUrl) === true &&
        effectiveWaveSize >= 2 &&
        remainingToDo >= 2;
      if (useFullWaveBatch) {
        await this._runSidecarBatchLoop(job, Math.min(remainingToDo, effectiveWaveSize));
        if (job.cancelled) return;
        this._onAllChunksRendered(job);
        this._maybeStartPlayback(job, true);
        return;
      }

      const runLane = async (laneIdx) => {
        const slot = slots[laneIdx] || null;
        while (!job.cancelled) {
          const chunkIdx = this._claimNextChunkIndex(job);
          if (chunkIdx < 0) break;

          const chunk = job.chunks[chunkIdx];
          const t0 = performance.now ? performance.now() : Date.now();
          const res = await this._synthesizeChunkZeroSkip(job, chunk, slot);
          const elapsedMs = Math.max(10, (performance.now ? performance.now() : Date.now()) - t0);

          if (job.cancelled) break;

          if (res?.ok && res.pcm16) {
            const savedOk = await vault.putChunk(job.jobHash, chunkIdx, {
              pcm16Buffer: res.pcm16.buffer,
              sampleRate: res.sampleRate,
              durationMs: res.durationMs,
              pauseAfterMs: chunk.pauseAfterMs,
              isCuePause: false,
              isCloned: Boolean(res.isCloned),
              requireRealClone: job.requireRealClone,
              engine: res.engine,
            });
            if (savedOk === false) {
              job.statuses[chunkIdx] = 'failed';
              job.failedIndices.add(chunkIdx);
              job.lastErrorCode = 'NOT_REAL_CLONE';
              job.lastErrorReason = 'Hệ thống đã chặn lưu nhầm giọng không phải giọng thật của bạn.';
            } else {
              job.statuses[chunkIdx] = 'done';
              job.failedIndices.delete(chunkIdx);
              job.doneCount += 1;
              if (res.isCloned) job.anyClonedChunk = true;
              job.synthTimesMs.push(elapsedMs);
              if (job.synthTimesMs.length > 24) job.synthTimesMs.shift();
              if (res.durationMs > 0) {
                job.audioDurationsMs.push(res.durationMs);
                if (job.audioDurationsMs.length > 24) job.audioDurationsMs.shift();
              }
            }
          } else {
            // Tầng 4: Đánh dấu lỗi tường minh (TUYỆT ĐỐI KHÔNG im lặng bỏ qua!)
            job.statuses[chunkIdx] = 'failed';
            job.failedIndices.add(chunkIdx);
            if (res?.errorCode) job.lastErrorCode = res.errorCode;
            if (res?.reason) job.lastErrorReason = res.reason;
          }

          this._updateProgressAndEta(job, workerCount);
          this._maybeStartPlayback(job);
        }
      };

      const lanes = [];
      for (let i = 0; i < workerCount; i += 1) {
        lanes.push(runLane(i));
      }
      await Promise.all(lanes);

      if (job.cancelled) return;
      this._onAllChunksRendered(job);
      this._maybeStartPlayback(job, true);
    }

    _decodeWavBase64ToPcm16(wavB64, fallbackSr = 22050) {
      const binStr = global.atob ? global.atob(String(wavB64 || '')) : '';
      const len = binStr.length;
      if (len < 44) return { pcm16: new Int16Array(0), sampleRate: fallbackSr };
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i += 1) bytes[i] = binStr.charCodeAt(i);
      const dv = new DataView(bytes.buffer);
      let sr = fallbackSr;
      let dataOff = 44;
      let dataLen = Math.max(0, len - 44);
      if (len >= 44 && dv.getUint32(0, false) === 0x52494646) {
        sr = dv.getUint32(24, true) || fallbackSr;
        let p = 12;
        while (p + 8 <= len) {
          const cid = String.fromCharCode(bytes[p], bytes[p + 1], bytes[p + 2], bytes[p + 3]);
          const csz = dv.getUint32(p + 4, true);
          if (cid === 'data') {
            dataOff = p + 8;
            dataLen = Math.min(csz, len - dataOff);
            break;
          }
          p += 8 + csz + (csz % 2);
        }
      }
      const evenLen = dataLen - (dataLen % 2);
      const sliceBuf = bytes.buffer.slice(dataOff, dataOff + evenLen);
      return { pcm16: new Int16Array(sliceBuf), sampleRate: sr };
    }

    async _runSidecarTurboNdjsonStream(job, baseUrl, profileIdStr) {
      const vault = NS.giongDangJobVault || global.NoirGiongDangJobVault;
      const passport = job.profile?.acousticPassport || job.timbreProfile || null;
      const bvp = global.BiVoicePrefs || NS.biVoicePrefs;
      const empIntensity = bvp ? Math.max(0.15, bvp.getEmphasisNormalized()) : 0.72;
      const speedMode = String(job.speedMode || this._speedMode || 'turbo');
      let anyStreamHandled = false;

      while (!job.cancelled) {
        const picked = [];
        for (let k = 0; k < 50; k += 1) {
          const idx = this._claimNextChunkIndex(job);
          if (idx < 0) break;
          picked.push(job.chunks[idx]);
        }
        if (!picked.length) break;

        const qPrefsRun = _readMod55QualityPrefs();
        const fd = new FormData();
        fd.append(
          'items_json',
          JSON.stringify(
            picked.map((c) => ({
              chunk_index: c.index,
              text: c.speakText,
              emotion_tag: c.emotionTag || 'neutral_warm',
              se_style: c.seStyle || _mapEmotionToSeStyle(c.emotionTag),
              speaker_gender: c.speakerGender || 'narrator',
              is_dialogue: Boolean(c.isDialogue),
              is_exclamation: Boolean(c.isExclamation),
              emphasis_spans: Array.isArray(c.emphasisSpans) ? c.emphasisSpans : [],
            }))
          )
        );
        fd.append('profile_id', profileIdStr);
        fd.append('lang', job.lang || 'vi');
        fd.append('voice_seed', String(job.lockedVoiceSeed || 101));
        fd.append('require_real_clone', job.requireRealClone ? 'true' : 'false');
        fd.append('speed_mode', speedMode);
        fd.append('emphasis_intensity', String(empIntensity));
        fd.append('use_emotion_anchors', qPrefsRun.enableRoleAndEmotionAnchors ? 'true' : 'false');
        fd.append('enable_speaker_role_routing', qPrefsRun.enableRoleAndEmotionAnchors ? 'true' : 'false');
        fd.append('has_ai_script', job.hasAiScript ? 'true' : 'false');
        fd.append('phonetic_mode', job.phoneticMode || 'A');
        fd.append('speed', String(job.speed || 1.0));
        if (passport) fd.append('acoustic_passport_json', JSON.stringify(passport));
        if (job.profile?.acousticPassport?.bestReferenceClipId || job.profile?.timbreProfile?.bestReferenceClipId) {
          fd.append('preferred_anchor', String(job.profile.acousticPassport?.bestReferenceClipId || job.profile.timbreProfile?.bestReferenceClipId));
        }
        if (job.profile?.openVoiceEmbeddingB64) {
          fd.append('embedding_b64', String(job.profile.openVoiceEmbeddingB64));
        }

        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        if (ctrl) job.abortControllers.add(ctrl);
        try {
          const headers = job.sidecarPin ? { 'X-GD-Bridge-Pin': job.sidecarPin } : undefined;
          const res = await fetch(`${baseUrl}/api/v1/synthesize-turbo-stream`, {
            method: 'POST',
            headers,
            body: fd,
            signal: ctrl ? ctrl.signal : undefined,
          });
          if (!res.ok || !res.body?.getReader) {
            for (const c of picked) {
              if (job.statuses[c.index] === 'running') job.statuses[c.index] = 'pending';
            }
            return anyStreamHandled;
          }

          const reader = res.body.getReader();
          const decoder = new TextDecoder('utf-8');
          let textBuf = '';
          const handledInBatch = new Set();

          const processLine = async (lineStr) => {
            const trimmed = lineStr.trim();
            if (!trimmed) return;
            let rec = null;
            try { rec = JSON.parse(trimmed); } catch (_eJ) { return; }
            if (!rec) return;
            if (!rec.ok && rec.paused_network) {
              job.paused = true;
              job.networkPaused = true;
              this._emitState({
                phase: 'paused',
                isPaused: true,
                isPlaying: false,
                statusLine: `⚠️ ${String(rec.message || 'Mất kết nối mạng · Bấm [Thử lại khi có mạng] hoặc [Chuyển sang Offline]')}`,
              });
              NS.utils?.showToast?.(
                `⚠️ ${String(rec.message || 'Mất kết nối mạng khi tải âm thanh Turbo · Hãy thử lại khi có mạng hoặc chuyển sang chế độ Offline.')}`,
                'warning',
                6500
              );
              return;
            }
            if (!rec.ok) return;
            const cIdx = Number(rec.index);
            const chunk = job.chunks[cIdx];
            if (!chunk) return;
            let { pcm16, sampleRate } = this._decodeWavBase64ToPcm16(rec.wav_b64, Number(rec.sample_rate) || 22050);
            if (pcm16.length > 32) {
              // v230: Chốt chặn Auto-QA trước khi lưu IndexedDB (tự chạy lại tối đa 2 lần nếu nuốt chữ hoặc lặng > 0.75s)
              if (qPrefsRun.enableChunkAutoQa && !job.cancelled) {
                let bestPcm = pcm16;
                let bestSr = sampleRate;
                let bestQa = auditSynthesizedChunkPcm16(pcm16, sampleRate, chunk);
                if (!bestQa.ok) {
                  for (let retryN = 1; retryN <= 2 && !job.cancelled; retryN += 1) {
                    try {
                      const retryFd = new FormData();
                      retryFd.append('items_json', JSON.stringify([{
                        chunk_index: chunk.index,
                        text: chunk.speakText,
                        emotion_tag: chunk.emotionTag || 'neutral_warm',
                        se_style: chunk.seStyle || _mapEmotionToSeStyle(chunk.emotionTag),
                        speaker_gender: chunk.speakerGender || 'narrator',
                        is_dialogue: Boolean(chunk.isDialogue),
                        is_exclamation: Boolean(chunk.isExclamation),
                        emphasis_spans: Array.isArray(chunk.emphasisSpans) ? chunk.emphasisSpans : [],
                      }]));
                      retryFd.append('profile_id', profileIdStr);
                      retryFd.append('lang', job.lang || 'vi');
                      retryFd.append('voice_seed', String((job.lockedVoiceSeed || 101) + retryN * 31));
                      retryFd.append('require_real_clone', job.requireRealClone ? 'true' : 'false');
                      retryFd.append('speed_mode', speedMode);
                      retryFd.append('emphasis_intensity', String(empIntensity));
                      retryFd.append('use_emotion_anchors', qPrefsRun.enableRoleAndEmotionAnchors ? 'true' : 'false');
                      retryFd.append('enable_speaker_role_routing', qPrefsRun.enableRoleAndEmotionAnchors ? 'true' : 'false');
                      if (passport) retryFd.append('acoustic_passport_json', JSON.stringify(passport));
                      if (job.profile?.openVoiceEmbeddingB64) retryFd.append('embedding_b64', String(job.profile.openVoiceEmbeddingB64));
                      const rRes = await fetch(`${baseUrl}/api/v1/synthesize-turbo-stream`, {
                        method: 'POST',
                        headers,
                        body: retryFd,
                        signal: ctrl ? ctrl.signal : undefined,
                      });
                      if (rRes.ok) {
                        const rTxt = (await rRes.text()).trim().split('\n').find((l) => l.trim().startsWith('{'));
                        const rRec = rTxt ? JSON.parse(rTxt) : null;
                        if (rRec?.ok && rRec.wav_b64) {
                          const decR = this._decodeWavBase64ToPcm16(rRec.wav_b64, Number(rRec.sample_rate) || 22050);
                          if (decR.pcm16.length > 32) {
                            const qaR = auditSynthesizedChunkPcm16(decR.pcm16, decR.sampleRate, chunk);
                            if (qaR.score > bestQa.score) {
                              bestPcm = decR.pcm16;
                              bestSr = decR.sampleRate;
                              bestQa = qaR;
                            }
                            if (qaR.ok) break;
                          }
                        }
                      }
                    } catch (_eQa) {
                      break;
                    }
                  }
                  pcm16 = bestPcm;
                  sampleRate = bestSr;
                }
              }
              await vault.putChunk(job.jobHash, cIdx, {
                pcm16Buffer: pcm16.buffer,
                sampleRate,
                durationMs: Math.round((pcm16.length / Math.max(1, sampleRate)) * 1000),
                pauseAfterMs: chunk.pauseAfterMs,
                isCuePause: false,
                isCloned: Boolean(rec.is_cloned),
                requireRealClone: job.requireRealClone,
                engine: String(rec.engine || 'openvoice_v2_turbo_inmemory'),
              });
              job.statuses[cIdx] = 'done';
              job.failedIndices.delete(cIdx);
              job.doneCount += 1;
              if (rec.is_cloned) job.anyClonedChunk = true;
              job.synthTimesMs.push(Math.max(40, Number(rec.elapsed_ms) || 320));
              if (job.synthTimesMs.length > 24) job.synthTimesMs.shift();
              job.sidecarPrivateMb = Number(rec.sidecar_private_mb) || job.sidecarPrivateMb || 0;
              job.sidecarRssMb = Number(rec.sidecar_rss_mb) || job.sidecarRssMb || 0;
              job.activeTurboMode = String(rec.mode || speedMode);
              handledInBatch.add(cIdx);
              anyStreamHandled = true;
              this._updateProgressAndEta(job, job.activeTurboMode === 'turbo' ? 20 : 1);
              this._maybeStartPlayback(job);
            }
          };

          while (!job.cancelled) {
            const { value, done } = await reader.read();
            if (done) break;
            textBuf += decoder.decode(value, { stream: true });
            let nl = textBuf.indexOf('\n');
            while (nl !== -1) {
              const line = textBuf.slice(0, nl);
              textBuf = textBuf.slice(nl + 1);
              await processLine(line);
              nl = textBuf.indexOf('\n');
            }
          }
          if (textBuf.trim() && !job.cancelled) {
            await processLine(textBuf);
          }
          for (const c of picked) {
            if (!handledInBatch.has(c.index) && job.statuses[c.index] === 'running') {
              job.statuses[c.index] = 'pending';
            }
          }
        } catch (_eTurbo) {
          for (const c of picked) {
            if (job.statuses[c.index] === 'running') job.statuses[c.index] = 'pending';
          }
          return anyStreamHandled;
        } finally {
          if (ctrl) job.abortControllers.delete(ctrl);
        }
      }
      return anyStreamHandled;
    }

    async _sendSidecarWaveSlice(job, sliceChunks, baseUrl, profileIdStr) {
      const vault = NS.giongDangJobVault || global.NoirGiongDangJobVault;
      const dsp = NS.giongDangPureDsp || global.NoirGiongDangPureDsp;
      const p6 = NS.giongDangProsody6Lang || global.NoirGiongDangProsody6Lang;
      const passport = job.profile?.acousticPassport || job.timbreProfile || null;
      const bvp = global.BiVoicePrefs || NS.biVoicePrefs;
      const empIntensity = bvp ? bvp.getEmphasisNormalized() : 0.60;
      const liveUserSpeed = bvp ? bvp.getSpeed() : Number(job.speed || 1.0);
      const batchAuthorSpeed = p6?.computeAuthorMatchedSpeed
        ? p6.computeAuthorMatchedSpeed(passport, { engineKind: 'sidecar', userSpeed: liveUserSpeed })
        : liveUserSpeed;
      const t0 = performance.now ? performance.now() : Date.now();
      const fd = new FormData();
      fd.append(
        'items_json',
        JSON.stringify(
          sliceChunks.map((c) => ({
            chunk_index: c.index,
            text: c.speakText,
            speed_mult: Number(c.speedMult || 1.0),
            is_dialogue: Boolean(c.isDialogue),
            is_exclamation: Boolean(c.isExclamation),
            emphasis_spans: Array.isArray(c.emphasisSpans) ? c.emphasisSpans : [],
          }))
        )
      );
      fd.append('profile_id', profileIdStr);
      fd.append('lang', job.lang || 'vi');
      fd.append('speed', String(batchAuthorSpeed));
      fd.append('emphasis_intensity', String(empIntensity));
      fd.append('voice_seed', String(job.lockedVoiceSeed || 101));
      fd.append('require_real_clone', job.requireRealClone ? 'true' : 'false');
      fd.append('speed_tier', job.speedTier || 'auto');
      if (passport) fd.append('acoustic_passport_json', JSON.stringify(passport));
      if (job.profile?.acousticPassport?.bestReferenceClipId || job.profile?.timbreProfile?.bestReferenceClipId) {
        fd.append('preferred_anchor', String(job.profile.acousticPassport?.bestReferenceClipId || job.profile.timbreProfile?.bestReferenceClipId));
      }

      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      if (ctrl) job.abortControllers.add(ctrl);
      const tmr = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_e) {} }, 180000) : null;
      try {
        const batchHeaders = job.sidecarPin ? { 'X-GD-Bridge-Pin': job.sidecarPin } : undefined;
        const res = await fetch(`${baseUrl}/api/v1/synthesize-batch`, {
          method: 'POST',
          headers: batchHeaders,
          body: fd,
          signal: ctrl ? ctrl.signal : undefined,
        });
        if (!res.ok) return false;
        const alreadyTrimmed = String(res.headers.get('X-GiongDang-Trimmed') || '').toLowerCase() === 'true';
        const ab = await res.arrayBuffer();
        const dv = new DataView(ab);
        let off = 0;
        const elapsedPerChunk = Math.max(20, ((performance.now ? performance.now() : Date.now()) - t0) / sliceChunks.length);
        let handled = 0;
        while (off + 20 <= ab.byteLength) {
          const magic = String.fromCharCode(dv.getUint8(off), dv.getUint8(off + 1), dv.getUint8(off + 2), dv.getUint8(off + 3));
          if (magic !== 'GDB1') break;
          const cIdx = dv.getUint32(off + 4, true);
          const srVal = dv.getUint32(off + 8, true) || 48000;
          const byteLen = dv.getUint32(off + 12, true);
          const flags = dv.getUint32(off + 16, true);
          const isCloned = Boolean(flags & 1);
          off += 20;
          const pcmSlice = ab.slice(off, off + byteLen);
          off += byteLen;
          const chunk = job.chunks[cIdx];
          if (!chunk) continue;
          handled += 1;
          if (byteLen > 64 && (!job.requireRealClone || isCloned)) {
            const rawF32 = dsp.int16ToFloat32(new Int16Array(pcmSlice));
            // v224 Single-Pass Trim: Nếu Sidecar đã gắn cờ X-GiongDang-Trimmed=true -> BỎ QUA trim lần 2 ở JS!
            const proc = dsp.processVoiceChunk(rawF32, srVal, null, {
              applyTimbreTransfer: false,
              skipTrim: alreadyTrimmed,
              softSidecarTrim: !alreadyTrimmed,
              skipNormalize: true,
              targetSampleRate: job.targetSampleRate,
            });
            const pcm16 = dsp.float32ToInt16(proc.samples);
            await vault.putChunk(job.jobHash, cIdx, {
              pcm16Buffer: pcm16.buffer,
              sampleRate: proc.sampleRate,
              durationMs: Math.round((pcm16.length / Math.max(1, proc.sampleRate)) * 1000),
              pauseAfterMs: chunk.pauseAfterMs,
              isCuePause: false,
              isCloned,
              requireRealClone: job.requireRealClone,
              engine: 'vieneu_tts_vi_batch',
            });
            job.statuses[cIdx] = 'done';
            job.failedIndices.delete(cIdx);
            job.doneCount += 1;
            if (isCloned) job.anyClonedChunk = true;
            job.synthTimesMs.push(elapsedPerChunk);
          } else {
            job.statuses[cIdx] = 'pending';
          }
        }
        return handled > 0;
      } catch (_eBatch) {
        return false;
      } finally {
        if (tmr) clearTimeout(tmr);
        if (ctrl) job.abortControllers.delete(ctrl);
      }
    }

    async _runAdaptiveWaveBisect(job, picked, baseUrl, profileIdStr) {
      // v224: Adaptive Wave Bisection — nếu sóng N lỗi, chia đôi N/2 + N/2 để cô lập đúng 1 câu poison-pill,
      // tuyệt đối KHÔNG tụt vĩnh viễn về chạy 1-by-1 cho các sóng tiếp theo!
      const ok = await this._sendSidecarWaveSlice(job, picked, baseUrl, profileIdStr);
      if (ok || job.cancelled) return;
      if (picked.length === 1) {
        const vault = NS.giongDangJobVault || global.NoirGiongDangJobVault;
        const c = picked[0];
        const r = await this._synthesizeChunkZeroSkip(job, c, null);
        if (r?.ok && r.pcm16) {
          await vault.putChunk(job.jobHash, c.index, {
            pcm16Buffer: r.pcm16.buffer,
            sampleRate: r.sampleRate,
            durationMs: r.durationMs,
            pauseAfterMs: c.pauseAfterMs,
            isCuePause: false,
            isCloned: Boolean(r.isCloned),
            requireRealClone: job.requireRealClone,
            engine: r.engine,
          });
          job.statuses[c.index] = 'done';
          job.doneCount += 1;
          if (r.isCloned) job.anyClonedChunk = true;
        } else {
          job.statuses[c.index] = 'failed';
          job.failedIndices.add(c.index);
        }
        return;
      }
      const mid = Math.floor(picked.length / 2);
      await this._runAdaptiveWaveBisect(job, picked.slice(0, mid), baseUrl, profileIdStr);
      if (!job.cancelled) {
        await this._runAdaptiveWaveBisect(job, picked.slice(mid), baseUrl, profileIdStr);
      }
    }

    async _runSidecarBatchLoop(job, batchSize = 12) {
      const baseUrl = job.sidecarUrl.replace(/\/+$/, '');
      const profileIdStr = String(job.profile?.id || 'voice_giongdang_primary');
      let waveIdx = 0;

      while (!job.cancelled) {
        // v225 (Đồng thuận Vòng 2): First-Wave Burst (sóng #0 siêu nhỏ 2–3 câu để câu #1 phát < 1.5s!),
        // sau đó chạy sóng đầy đủ N_wave và tự hạ về 1 khi Mod 56 Paint/Mod 54 mở tiền cảnh!
        const isBurstWave = waveIdx === 0 && !job.hasStartedPlayback;
        const burstN = job.sidecarDevice === 'cuda' ? 3 : 2;
        const liveWaveN = this._foregroundGraphicsActive
          ? 1
          : (isBurstWave ? Math.min(burstN, Math.max(1, Number(batchSize) || 2)) : Math.max(2, Number(batchSize) || 8));
        const picked = [];
        for (let k = 0; k < liveWaveN; k += 1) {
          const idx = this._claimNextChunkIndex(job);
          if (idx < 0) break;
          picked.push(job.chunks[idx]);
        }
        if (!picked.length) break;

        waveIdx += 1;
        await this._runAdaptiveWaveBisect(job, picked, baseUrl, profileIdStr);
        this._updateProgressAndEta(job, Math.max(1, picked.length));
        this._maybeStartPlayback(job);
      }
    }

    async _synthesizeChunkZeroSkip(job, chunk, workerSlot) {
      const dsp = NS.giongDangPureDsp || global.NoirGiongDangPureDsp;
      const strictSidecarOnly = job.backendTier === 'local_7865' || job.requireRealClone === true;
      let lastErrCode = 'CHUNK_SYNTH_FAILED';
      let lastErrMsg = '';

      const runRaw = async (textToSpeak, preferFallback = false) => {
        if (!textToSpeak || !hasSpeakableLetters(textToSpeak)) {
          return { ok: true, pcm16: new Int16Array(0), sampleRate: job.targetSampleRate, durationMs: 0, engine: 'empty', isCloned: strictSidecarOnly };
        }
        // v205 ZERO VOICE-MIX LAW: Khi dùng Local Sidecar hoặc bật Khóa Giọng Thật,
        // CẤM TUYỆT ĐỐI rơi sang Piper WASM nữ hay giọng Google/Edge ở bất kỳ tầng nào!
        if (strictSidecarOnly) {
          if (!job.sidecarUrl) {
            return { ok: false, errorCode: 'NO_SIDECAR_URL', reason: 'Chưa kết nối Trạm Giọng Thật trên máy tính.' };
          }
          return this._callSidecarChunk(job, chunk.index, textToSpeak);
        }
        // Nhánh 2 & 3 (trình duyệt / ngoại tuyến): tước sạch thẻ đạo diễn v2.1 trước khi đưa vào Piper/WASM
        const browserSpeakText = String(textToSpeak || '')
          .replace(/\[[A-Za-z0-9_|]{2,24}\]/g, ' ')
          .replace(/<\/?(?:len|ha|cham|nhanh|ngan|break|prosody|emphasis|voice|speak)[^>]*>/gi, ' ')
          .replace(/\s+\/\s+/g, ', ')
          .replace(/\^/g, '')
          .replace(/\s{2,}/g, ' ')
          .trim();
        if (!browserSpeakText || !hasSpeakableLetters(browserSpeakText)) {
          return { ok: true, pcm16: new Int16Array(0), sampleRate: job.targetSampleRate, durationMs: 0, engine: 'empty', isCloned: false };
        }
        if (workerSlot) {
          const wRes = await workerSlot.synthChunk({
            chunkIdx: chunk.index,
            text: browserSpeakText,
            lang: job.lang,
            timbreProfile: job.timbreProfile,
            acousticPassport: job.profile?.acousticPassport || job.timbreProfile || null,
            emphasisSpans: Array.isArray(chunk.emphasisSpans) ? chunk.emphasisSpans : [],
            speedMult: Number(chunk.speedMult || 1.0),
            isDialogue: Boolean(chunk.isDialogue),
            isExclamation: Boolean(chunk.isExclamation),
            targetSpeakerEmbedding: job.targetSpeakerEmbedding || null,
            applyTimbreTransfer: Boolean(job.timbreProfile),
            lightMode: isMobileOrLowRamEnv(),
            pitchOffsetSt: chunk.pitchOffsetSt || 0,
            targetSampleRate: job.targetSampleRate,
            preferEngine: preferFallback ? 'mms_tts_wasm' : 'piper_wasm',
          });
          const pcm16 = new Int16Array(wRes.pcm16Buffer);
          return {
            ok: pcm16.length > 0,
            pcm16,
            sampleRate: wRes.sampleRate || job.targetSampleRate,
            durationMs: wRes.durationMs || 0,
            engine: wRes.engine || 'piper_wasm',
            isCloned: Boolean(wRes.isCloned),
          };
        }
        // Nhánh 3: Serialized Main-Thread Queue Fallback (cho file:// hoặc WebView không hỗ trợ Module Worker)
        return this._synthOnMainThreadSerialized(job, browserSpeakText, chunk.pitchOffsetSt || 0);
      };

      // TẦNG 1: Thử trực tiếp (2 nhịp; nếu bị từ chối NOT_REAL_CLONE thì dừng ngay không lặp vô ích)
      for (let att = 0; att < 2; att += 1) {
        if (job.cancelled) return { ok: false, errorCode: 'CANCELLED' };
        try {
          const r = await runRaw(chunk.speakText, false);
          if (r?.ok && r.pcm16?.length > 0) return r;
          if (r?.errorCode) lastErrCode = r.errorCode;
          if (r?.reason) lastErrMsg = r.reason;
          if (r?.errorCode === 'NOT_REAL_CLONE') return r;
        } catch (err1) {
          lastErrCode = err1?.code || 'CHUNK_SYNTH_FAILED';
          lastErrMsg = String(err1?.message || err1 || '');
          if (lastErrCode === 'NOT_REAL_CLONE') return { ok: false, errorCode: lastErrCode, reason: lastErrMsg };
        }
        if (att === 0) await new Promise((r) => setTimeout(r, 250));
      }

      // TẦNG 2: Tách đôi an toàn (Recursive Safe Bisect xuống 45–130 ký tự) + Equal-Power Crossfade 14ms (trên CÙNG engine!)
      if (chunk.speakText.length >= 60 && !job.cancelled) {
        const mid = Math.floor(chunk.speakText.length / 2);
        let splitAt = chunk.speakText.lastIndexOf(',', mid + 25);
        if (splitAt < 25) splitAt = chunk.speakText.lastIndexOf(' ', mid + 20);
        if (splitAt >= 20 && splitAt < chunk.speakText.length - 15) {
          const left = chunk.speakText.slice(0, splitAt + 1).trim();
          const right = chunk.speakText.slice(splitAt + 1).trim();
          try {
            const r1 = await runRaw(left, false);
            const r2 = r1?.ok ? await runRaw(right, false) : null;
            if (r1?.ok && r2?.ok && r1.pcm16.length > 0 && r2.pcm16.length > 0) {
              const sr = r1.sampleRate || job.targetSampleRate;
              const f1 = dsp.int16ToFloat32(r1.pcm16);
              const f2 = dsp.int16ToFloat32(r2.pcm16);
              const joined = dsp.crossfadeJoin([f1, f2], sr, 14);
              const pcm16 = dsp.float32ToInt16(joined);
              return {
                ok: true,
                pcm16,
                sampleRate: sr,
                durationMs: Math.round((pcm16.length / Math.max(1, sr)) * 1000),
                engine: `${r1.engine}_bisect`,
                isCloned: Boolean(r1.isCloned && r2.isCloned),
              };
            }
          } catch (_e2) {}
        }
      }

      // TẦNG 3: Làm sạch ký tự đặc biệt mạnh (nếu là Sidecar/khóa giọng thật -> vẫn CHỈ gọi Sidecar!)
      const cleaned = sanitizeForSpeak(chunk.rawText, job.lang, true);
      if (cleaned && !job.cancelled) {
        try {
          const r3 = await runRaw(cleaned, !strictSidecarOnly);
          if (r3?.ok && r3.pcm16?.length > 0) return r3;
        } catch (err3) {
          lastErrMsg = String(err3?.message || lastErrMsg);
        }
      }

      // TẦNG 4: Trả lỗi tường minh để hiện nút thử lại (cấm im lặng bỏ qua & cấm nhảy sang giọng nữ Piper!)
      return { ok: false, errorCode: lastErrCode, reason: lastErrMsg || 'Chưa tạo được âm thanh cho câu này.' };
    }

    async _callSidecarChunk(job, chunkIdx, textToSpeak) {
      const dsp = NS.giongDangPureDsp || global.NoirGiongDangPureDsp;
      const baseUrl = job.sidecarUrl.replace(/\/+$/, '');
      const profileIdStr = String(job.profile?.id || 'voice_giongdang_primary');
      const useNewChunkEndpoint = this._sidecarChunkEndpointMap.get(baseUrl) !== false;
      const timeoutMs = Math.max(120000, textToSpeak.length * 600);

      const postToSidecar = async (mode) => {
        const p6 = NS.giongDangProsody6Lang || global.NoirGiongDangProsody6Lang;
        const passport = job.profile?.acousticPassport || job.timbreProfile || null;
        const chunkObj = job.chunks?.[chunkIdx] || null;
        const authorChunkSpeed = p6?.computeAuthorMatchedSpeed
          ? p6.computeAuthorMatchedSpeed(passport, {
              engineKind: 'sidecar',
              userSpeed: 1.0,
              sentenceSpeedMult: Number(chunkObj?.speedMult || 1.0),
            })
          : 1.0;
        const fd = new FormData();
        fd.append('profile_id', profileIdStr);
        fd.append('lang', job.lang || 'vi');
        fd.append('speed', String(authorChunkSpeed));
        fd.append('voice_seed', String(job.lockedVoiceSeed || 101));
        fd.append('require_real_clone', job.requireRealClone ? 'true' : 'false');
        if (job.profile?.acousticPassport?.bestReferenceClipId || job.profile?.timbreProfile?.bestReferenceClipId) {
          fd.append('preferred_anchor', String(job.profile.acousticPassport?.bestReferenceClipId || job.profile.timbreProfile?.bestReferenceClipId));
        }
        if (passport) {
          fd.append('acoustic_passport_json', JSON.stringify(passport));
        }
        if (Array.isArray(chunkObj?.emphasisSpans) && chunkObj.emphasisSpans.length) {
          fd.append('emphasis_spans_json', JSON.stringify(chunkObj.emphasisSpans));
        }
        if (job.profile?.speakerEmbeddingB64) {
          fd.append('embedding_b64', job.profile.speakerEmbeddingB64);
        }

        let endpoint = `${baseUrl}/api/v1/synthesize-chunk`;
        if (mode === 'chunk') {
          fd.append('text', textToSpeak);
          fd.append('chunk_index', String(chunkIdx));
          fd.append('speed_tier', String(job.speedTier || 'auto'));
        } else {
          // v205 Tương thích ngược 100% với Sidecar bản cũ (`v2.1.0-v190`) chưa restart!
          endpoint = `${baseUrl}/api/v1/synthesize`;
          fd.append('engine_preference', 'auto');
          fd.append('breath_level', '0');
          fd.append(
            'plan_json',
            JSON.stringify([
              {
                index: chunkIdx,
                text: textToSpeak,
                pauseAfterMs: 0,
                speedRatio: 1.0,
                speaker: 'A',
              },
            ])
          );
          if (job.needsRefAudioUpload && job.clips.length > 0) {
            for (let i = 0; i < job.clips.length; i += 1) {
              const c = job.clips[i];
              if (c?.wavBlob) {
                fd.append('ref_audio', c.wavBlob, `${c.anchorId || `anchor_${i}`}.wav`);
                fd.append(
                  'ref_meta',
                  JSON.stringify({
                    anchorId: c.anchorId || `anchor_${i}`,
                    promptText: c.promptText || '',
                    lang: c.lang || job.lang || 'vi',
                  })
                );
              }
            }
          }
        }

        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        if (ctrl) job.abortControllers.add(ctrl);
        const tmr = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_e) {} }, timeoutMs) : null;
        try {
          const pinHeaders = job.sidecarPin ? { 'X-GD-Bridge-Pin': job.sidecarPin } : undefined;
          return await fetch(endpoint, {
            method: 'POST',
            headers: pinHeaders,
            body: fd,
            signal: ctrl ? ctrl.signal : undefined,
          });
        } finally {
          if (tmr) clearTimeout(tmr);
          if (ctrl) job.abortControllers.delete(ctrl);
        }
      };

      let res = await postToSidecar(useNewChunkEndpoint ? 'chunk' : 'legacy_synthesize');
      // Nếu server cũ trả 404 cho `/api/v1/synthesize-chunk` -> tự chuyển mượt sang `/api/v1/synthesize` & ghi nhớ!
      if (useNewChunkEndpoint && res.status === 404) {
        this._sidecarChunkEndpointMap.set(baseUrl, false);
        res = await postToSidecar('legacy_synthesize');
      }
      if (!res.ok) {
        let detail = `HTTP ${res.status}`;
        try {
          const j = await res.json();
          if (j?.detail) detail = String(j.detail);
        } catch (_eJ) {}
        const err = new Error(detail);
        err.code = res.status === 400 || res.status === 503 ? 'SIDECAR_REJECTED' : `HTTP_${res.status}`;
        throw err;
      }

      // Đánh dấu đã upload mẫu giọng thành công cho các câu sau không cần gửi lại ref_audio
      job.needsRefAudioUpload = false;

      const engineHdr = String(res.headers.get('X-GiongDang-Engine') || res.headers.get('X-Engine') || 'vieneu_tts_vi');
      const isClonedHdrRaw = res.headers.get('X-GiongDang-Is-Cloned');
      const isCloned =
        isClonedHdrRaw !== null
          ? String(isClonedHdrRaw).toLowerCase() === 'true'
          : !/edge_neural|piper|google/i.test(engineHdr);

      if (job.requireRealClone && (!isCloned || /edge_neural|piper|google/i.test(engineHdr))) {
        const err = new Error('Trạm Local chưa nạp đủ mẫu giọng thật của bạn (đã chặn giọng AI hệ thống).');
        err.code = 'NOT_REAL_CLONE';
        throw err;
      }

      const ab = await res.arrayBuffer();
      const dec = dsp.decodeWavPcm16Sync(ab);
      if (!dec || !dec.samples.length) throw new Error('Empty WAV from sidecar');

      // v205: Dùng `softSidecarTrim` (-54 dBFS, hangover 55/85ms, skipNormalize) giữ nguyên 100% âm đầu/cuối VieNeu!
      const processed = dsp.processVoiceChunk(dec.samples, dec.sampleRate, null, {
        applyTimbreTransfer: false,
        softSidecarTrim: true,
        skipNormalize: true,
        targetSampleRate: job.targetSampleRate,
      });
      const pcm16 = dsp.float32ToInt16(processed.samples);
      return {
        ok: true,
        pcm16,
        sampleRate: processed.sampleRate,
        durationMs: Math.round((pcm16.length / Math.max(1, processed.sampleRate)) * 1000),
        engine: engineHdr,
        isCloned,
      };
    }

    _synthOnMainThreadSerialized(job, textToSpeak, pitchOffsetSt = 0) {
      const dsp = NS.giongDangPureDsp || global.NoirGiongDangPureDsp;
      const off = NS.giongDangOfflineWasm;
      if (!off?.synthesizeSentenceOffline) {
        return Promise.resolve({ ok: false, errorCode: 'NO_OFFLINE_ENGINE' });
      }
      const task = this._mainThreadFifo.then(async () => {
        if (job.cancelled) return { ok: false };
        // Nhường 1 nhịp cho UI không bị đơ
        await new Promise((r) => setTimeout(r, 0));
        const rawRes = await off.synthesizeSentenceOffline({
          text: textToSpeak,
          lang: job.lang,
          timbreProfile: job.timbreProfile || null,
          targetSpeakerEmbedding: job.targetSpeakerEmbedding || null,
          onProgress: (p) => {
            if (!job.cancelled) this._emitState({ statusLine: p.label || '' });
          },
        });
        if (!rawRes?.ok || !rawRes.samples?.length) return { ok: false };
        const processed = dsp.processVoiceChunk(rawRes.samples, rawRes.sampleRate || 22050, job.timbreProfile, {
          applyTimbreTransfer: rawRes.neuralToneConverted ? false : Boolean(job.timbreProfile),
          lightMode: isMobileOrLowRamEnv(),
          baseVoiceF0Hz: rawRes.baseVoiceF0Hz || 195,
          pitchOffsetSt,
          targetSampleRate: job.targetSampleRate,
        });
        const pcm16 = dsp.float32ToInt16(processed.samples);
        return {
          ok: true,
          pcm16,
          sampleRate: processed.sampleRate,
          durationMs: Math.round((pcm16.length / Math.max(1, processed.sampleRate)) * 1000),
          engine: rawRes.engine || 'piper_wasm_main',
          isCloned: Boolean(rawRes.neuralToneConverted || rawRes.isCloned),
        };
      });
      this._mainThreadFifo = task.catch(() => {});
      return task;
    }

    _updateProgressAndEta(job, workerCount = 1) {
      const done = job.doneCount;
      const total = Math.max(1, job.totalCount);
      const pct = Math.min(100, Math.round((done / total) * 100));
      const remaining = Math.max(0, total - done - job.failedIndices.size);
      const avgSynthMs = job.synthTimesMs.length
        ? job.synthTimesMs.reduce((a, b) => a + b, 0) / job.synthTimesMs.length
        : 1200;
      const etaSec = Math.max(0, Math.ceil((remaining * avgSynthMs) / Math.max(1, workerCount) / 1000));

      const etaText =
        etaSec >= 60
          ? `Còn khoảng ${Math.ceil(etaSec / 60)} phút`
          : etaSec > 0
            ? `Còn khoảng ${etaSec} giây`
            : 'Sắp xong...';

      const statusLine =
        done >= total
          ? `✅ Đã xử lý xong 100% (${total}/${total} câu)!`
          : `Đã chuẩn bị ${done} / ${total} câu · ${etaText}`;

      const ramCapMb = Math.round(Number(job.sidecarHealth?.ram_cap_1_12_mb || ((Number(job.sidecarHealth?.total_ram_gb || 16) * 1024) / 12)) || 1328);
      const privMb = Number(job.sidecarPrivateMb || job.sidecarHealth?.sidecar_private_mb || job.sidecarHealth?.sidecar_rss_mb || 0);
      const rssMb = Number(job.sidecarRssMb || job.sidecarHealth?.sidecar_rss_mb || privMb);

      this._emitState({
        doneCount: done,
        failedCount: job.failedIndices.size,
        failedIndices: Array.from(job.failedIndices),
        pct,
        etaSec,
        statusLine,
        hasExportableAudio: done > 0,
        sidecarPrivateMb: privMb,
        sidecarRssMb: rssMb,
        ramCapMb,
        activeTurboMode: job.activeTurboMode || this._speedMode || 'turbo',
        speedMode: job.speedMode || this._speedMode || 'turbo',
        speed: Number(job.speed || 1.0),
      });
      job.onProgress({ pct, label: statusLine, done, total, etaSec });
    }

    _onAllChunksRendered(job) {
      job._poolRunning = false;
      if (job.cancelled) return;
      this._releaseWakeLock();
      if (this._heartbeatTimer) {
        clearInterval(this._heartbeatTimer);
        this._heartbeatTimer = null;
      }
      const failedCount = job.failedIndices.size;
      const line =
        failedCount > 0
          ? `Đã xử lý ${job.doneCount}/${job.totalCount} câu (${failedCount} câu cần thử lại).`
          : `✅ Đã xử lý xong 100% giọng đọc (${job.totalCount}/${job.totalCount} câu)!`;
      this._emitState({
        phase: job.doneCount === 0 ? 'error' : (this._state.isPlaying ? 'playing' : 'completed'),
        pct: job.doneCount === 0 ? 0 : 100,
        etaSec: 0,
        failedCount,
        failedIndices: Array.from(job.failedIndices),
        statusLine: line,
        hasExportableAudio: job.doneCount > 0,
        completedNotified: job.doneCount > 0 && failedCount === 0,
      });
      if (job.doneCount === 0) {
        // Nếu 100% câu đều lỗi -> đóng modal loading để tránh chồng chéo với thông báo lỗi chính!
        this._emitState({ modalOpen: false, minimized: false, isPlaying: false, isBuffering: false });
        const failRes = {
          ok: false,
          blocked: Boolean(job.requireRealClone),
          isCloned: false,
          errorCode: job.lastErrorCode || 'ALL_CHUNKS_FAILED',
          reason: job.lastErrorReason || 'Không tạo được âm thanh giọng thật cho văn bản này.',
          failedCount,
        };
        job.doneResolve?.(failRes);
        return;
      }
      this._playCompletionChimeIfQuiet();
      job.onProgress({ pct: 100, label: line, done: job.doneCount, total: job.totalCount, completed: true });
    }

    async retryFailedChunks() {
      const job = this._activeJob;
      if (!job || !job.failedIndices.size) return;
      for (const idx of job.failedIndices) {
        job.statuses[idx] = 'pending';
      }
      job.failedIndices.clear();
      this._emitState({ phase: 'rendering', failedCount: 0, failedIndices: [], statusLine: 'Đang tạo lại các câu bị lỗi...' });
      await this._runBackgroundRenderPool(job);
    }

    // ------------------------------------------------------------------------
    // 5. ADAPTIVE PRE-BUFFER & GAPLESS PLAYBACK (WEBAUDIO + iOS MACRO-SEGMENT)
    // ------------------------------------------------------------------------
    _computeRequiredLeadChunks(job) {
      const rStart = Math.max(0, Number(job.rangeStart) || 0);
      const rEnd = Number.isFinite(Number(job.rangeEnd)) ? Math.min(job.totalCount - 1, Number(job.rangeEnd)) : job.totalCount - 1;
      const targetRangeLen = Math.max(1, rEnd - rStart + 1);
      if (job.playMode === 'wait_100_percent' || job.isShortText) {
        return targetRangeLen;
      }
      // v212 Mobile Fast-Start: chỉ cần đệm 1 câu dài (>=90 ký tự) hoặc 2 câu ngắn từ vị trí bắt đầu là phát liền!
      if (job.accel?.deviceKind === 'mobile') {
        const firstLen = String(job.chunks[job.currentPlayIdx || rStart]?.text || '').length;
        return Math.min(targetRangeLen, firstLen >= 90 ? 1 : 2);
      }
      const avgSynth = job.synthTimesMs.length
        ? job.synthTimesMs.reduce((a, b) => a + b, 0) / job.synthTimesMs.length
        : 1000;
      const avgAudio = job.audioDurationsMs.length
        ? job.audioDurationsMs.reduce((a, b) => a + b, 0) / job.audioDurationsMs.length
        : 3200;
      const rtf = avgSynth / Math.max(500, avgAudio);
      if (rtf > 1.05 && !this._state.isCpuSlowMode) {
        this._emitState({ isCpuSlowMode: true });
      }
      const lead = rtf > 0.85 ? 3 : 2;
      return Math.min(targetRangeLen, lead);
    }

    _maybeStartPlayback(job, forceStart = false) {
      if (job.cancelled || job.playbackStarted) return;
      const startIdx = Math.max(0, Number(job.currentPlayIdx ?? job.rangeStart ?? 0));
      const rEnd = Number.isFinite(Number(job.rangeEnd)) ? Math.min(job.totalCount - 1, Number(job.rangeEnd)) : job.totalCount - 1;
      const targetRangeLen = Math.max(1, rEnd - startIdx + 1);
      let doneInTarget = 0;
      for (let i = startIdx; i <= rEnd; i += 1) {
        if (job.statuses[i] === 'done' || job.statuses[i] === 'failed') doneInTarget += 1;
      }
      if (!forceStart && job.playMode === 'wait_100_percent' && doneInTarget < targetRangeLen) {
        return;
      }
      const needLead = forceStart ? 1 : this._computeRequiredLeadChunks(job);
      const readyContiguous = (() => {
        let count = 0;
        for (let i = startIdx; i <= rEnd && count < needLead; i += 1) {
          if (job.statuses[i] === 'done') count += 1;
          else break;
        }
        return count;
      })();
      if (doneInTarget > 0 && (readyContiguous >= needLead || forceStart)) {
        job.playbackStarted = true;
        const myGen = ++this._playGenId;
        this._runPlaybackLoop(job, startIdx, myGen);
      }
    }

    async _runPlaybackLoop(job, startIdx, myGen) {
      if (isIosSafariEnv()) {
        await this._runIosMacroSegmentPlayer(job, startIdx, myGen);
      } else {
        await this._runWebAudioSlidingWindowPlayer(job, startIdx, myGen);
      }
    }

    async _runWebAudioSlidingWindowPlayer(job, startIdx, myGen) {
      const vault = NS.giongDangJobVault || global.NoirGiongDangJobVault;
      const dsp = NS.giongDangPureDsp || global.NoirGiongDangPureDsp;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) {
        return this._runIosMacroSegmentPlayer(job, startIdx, myGen);
      }
      if (!this._audioCtx || this._audioCtx.state === 'closed') {
        this._audioCtx = new AudioCtx();
      }
      const ctx = this._audioCtx;
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      this._emitState({ phase: 'playing', isPlaying: true, isPaused: false });

      let nextTime = ctx.currentTime + 0.06;
      const timeline = []; // [{ idx, startTime, endTime }]

      // Vòng lặp rAF bôi sáng câu đang đọc đồng bộ chuẩn theo AudioContext.currentTime
      const tickHighlight = () => {
        if (myGen !== this._playGenId || job.cancelled) return;
        const now = ctx.currentTime;
        for (let i = timeline.length - 1; i >= 0; i -= 1) {
          if (now >= timeline[i].startTime - 0.02) {
            const activeIdx = timeline[i].idx;
            if (this._state.activeSentenceIdx !== activeIdx) {
              job.currentPlayIdx = activeIdx;
              this._emitState({ activeSentenceIdx: activeIdx });
              job.onSentenceActive(activeIdx);
            }
            break;
          }
        }
        this._rafId = global.requestAnimationFrame(tickHighlight);
      };
      if (typeof global.requestAnimationFrame === 'function') {
        this._rafId = global.requestAnimationFrame(tickHighlight);
      }

      const playEndLimit = Number.isFinite(Number(job.rangeEnd)) ? Math.min(job.totalCount - 1, Number(job.rangeEnd)) : job.totalCount - 1;
      let wordsSinceBreath = 0;
      let secSinceBreath = 0;
      const realBreaths = Array.isArray(job.profile?.breathSamplesF32) ? job.profile.breathSamplesF32 : [];
      const breathIntervalWords = Math.max(18, Math.min(24, Number(job.profile?.prosodyProfile?.breathIntervalWords || 20)));

      for (let i = startIdx; i <= playEndLimit; i += 1) {
        if (myGen !== this._playGenId || job.cancelled) return;

        // Đợi câu i render xong nếu đang chạy nền -> bật `isBuffering` minh bạch khi loa rỗng!
        while (job.statuses[i] !== 'done' && job.statuses[i] !== 'failed') {
          if (myGen !== this._playGenId || job.cancelled) return;
          if (this._activeSources.size === 0 && !this._state.isBuffering) {
            this._emitState({
              isBuffering: true,
              statusLine: `⏳ Đang chuẩn bị câu tiếp theo (${i + 1}/${job.totalCount})...`,
            });
          }
          await new Promise((r) => setTimeout(r, 70));
        }
        if (this._state.isBuffering) {
          this._emitState({ isBuffering: false });
        }

        // Giữ cửa sổ Sliding-Window <= 28 giây ahead -> Peak RAM phát nhạc < 25 MB!
        while (nextTime - ctx.currentTime > 28) {
          if (myGen !== this._playGenId || job.cancelled) return;
          await new Promise((r) => setTimeout(r, 200));
        }

        const chunkRec = await vault.getChunk(job.jobHash, i);
        if (myGen !== this._playGenId || job.cancelled) return;
        if (!chunkRec) continue;

        const sr = chunkRec.sampleRate || job.targetSampleRate || 22050;
        const pauseMs = i < job.totalCount - 1 ? Number(chunkRec.pauseAfterMs || 0) : 0;
        const voiceF32 = chunkRec.pcm16.length > 0 ? dsp.int16ToFloat32(chunkRec.pcm16) : new Float32Array(0);
        const curChunk = job.chunks[i] || {};
        const nextChunk = job.chunks[i + 1] || null;
        const chunkWords = String(curChunk.speakText || '').trim().split(/\s+/).filter(Boolean).length;
        wordsSinceBreath += chunkWords;
        secSinceBreath += voiceF32.length / Math.max(1, sr);

        // v225 (Đồng thuận Vòng 1): Hơi thở vi mô cực nhẹ (-26..-30 dB, mặc định -28 dB, 175–245ms — HẾT sột soạt!)
        // Mật độ hơi thở co giãn theo thanh Độ nhấn nhá BiVoicePrefs (E = 0 -> tắt hẳn hơi thở).
        const bvpLive = global.BiVoicePrefs || NS.biVoicePrefs;
        const empNorm = bvpLive ? bvpLive.getEmphasisNormalized() : 0.60;
        let tailSegment;
        let preOnsetOverlapSec = 0;
        const shouldInsertBreath =
          empNorm >= 0.25 &&
          i < playEndLimit &&
          voiceF32.length > sr * 0.4 &&
          (wordsSinceBreath >= breathIntervalWords || secSinceBreath >= 11.5 || Boolean(curChunk.isParagraphEnd) || Boolean(nextChunk?.isDialogue && wordsSinceBreath >= 12));

        if (shouldInsertBreath && typeof dsp.buildNaturalBreathTransition === 'function') {
          let sumSq = 0;
          for (let s = 0; s < voiceF32.length; s += 1) sumSq += voiceF32[s] * voiceF32[s];
          const spRms = Math.sqrt(sumSq / Math.max(1, voiceF32.length));
          const realClip = realBreaths.length ? realBreaths[i % realBreaths.length] : null;
          // Xoay vòng biến thiên nhẹ -26..-30 dB để không lặp máy móc
          const dynAttenDb = -29.5 + ((i * 7) % 4) * 0.8 + empNorm * 1.0;
          const tr = dsp.buildNaturalBreathTransition(sr, Math.max(0.05, spRms), {
            tailPauseMs: 68,
            durationMs: 185 + ((i * 23) % 60),
            attenuationDb: Math.max(-30, Math.min(-26, dynAttenDb)),
            seed: 4100 + i,
            realBreathSamples: realClip,
          });
          tailSegment = tr.samples;
          preOnsetOverlapSec = (tr.preOnsetCrossfadeMs || 26) / 1000;
          wordsSinceBreath = 0;
          secSinceBreath = 0;
        } else {
          tailSegment = pauseMs > 20 ? dsp.generateRoomTonePause(pauseMs, sr, { levelDb: -60, seed: 3001 + i }) : new Float32Array(0);
        }

        const totalLen = voiceF32.length + tailSegment.length;
        if (totalLen === 0) continue;

        const combined = new Float32Array(totalLen);
        if (voiceF32.length) combined.set(voiceF32, 0);
        if (tailSegment.length) combined.set(tailSegment, voiceF32.length);

        // v224: Event-driven 4 AudioBuffer lookahead (tự hạ còn 2 khi Mod 56 Paint/Mod 54 mở tiền cảnh) — XÓA polling 45ms!
        const maxLookahead = this._foregroundGraphicsActive ? 2 : 4;
        while (this._activeSources.size >= maxLookahead) {
          if (myGen !== this._playGenId || job.cancelled) return;
          await new Promise((resolve) => {
            this._slotAvailableResolvers.push(resolve);
            setTimeout(resolve, 180);
          });
        }

        const abuf = ctx.createBuffer(1, combined.length, sr);
        abuf.getChannelData(0).set(combined);
        const src = ctx.createBufferSource();
        src.buffer = abuf;
        const effectivePlayRate = chunkRec.speedAppliedInDsp === false ? (job.speed || 1.0) : 1.0;
        src.playbackRate.value = effectivePlayRate;
        src.connect(ctx.destination);

        const now = ctx.currentTime;
        if (nextTime < now + 0.020) nextTime = now + 0.020;
        const durSec = combined.length / sr / effectivePlayRate;
        timeline.push({ idx: i, startTime: nextTime, endTime: nextTime + durSec });
        if (timeline.length > 64) timeline.shift();

        this._activeSources.add(src);
        src.onended = () => {
          this._activeSources.delete(src);
          const waiters = this._slotAvailableResolvers.splice(0);
          for (let w = 0; w < waiters.length; w += 1) {
            try { waiters[w](); } catch (_e) {}
          }
        };
        src.start(nextTime);
        // Gối đầu equal-power pre-onset 25–35ms ngay sau hơi thở để vào phụ âm câu sau cực kỳ tự nhiên!
        nextTime += Math.max(0.05, durSec - preOnsetOverlapSec);
      }

      // Chờ nốt câu cuối phát xong
      while (this._activeSources.size > 0) {
        if (myGen !== this._playGenId || job.cancelled) return;
        await new Promise((r) => setTimeout(r, 150));
      }

      if (myGen !== this._playGenId || job.cancelled) return;
      this._finishJobPlayback(job);
    }

    /**
     * Trình phát chuyên dụng iOS Safari khóa màn hình:
     * Cắt Macro-Segment 45–60s đúng cuối đoạn văn, dựng sẵn Blob tiếp theo trước 10s,
     * thực hiện sync-swap 0-await trong `onended` + hỗ trợ `MediaSession`.
     */
    async _runIosMacroSegmentPlayer(job, startIdx, myGen) {
      const vault = NS.giongDangJobVault || global.NoirGiongDangJobVault;
      const dsp = NS.giongDangPureDsp || global.NoirGiongDangPureDsp;
      const audioEl = this._iosAudioEl || new global.Audio();
      this._iosAudioEl = audioEl;
      audioEl.playsInline = true;
      audioEl.preservesPitch = true;

      const buildMacroSegment = async (fromIdx) => {
        const parts = [new Uint8Array(44)];
        const meta = [];
        let sr = job.targetSampleRate || 22050;
        let totalSamples = 0;
        let cur = fromIdx;
        const targetSec = 50; // 45–60 giây mỗi Macro-Segment

        const playEndLimit = Number.isFinite(Number(job.rangeEnd)) ? Math.min(job.totalCount - 1, Number(job.rangeEnd)) : job.totalCount - 1;
        while (cur <= playEndLimit) {
          if (myGen !== this._playGenId || job.cancelled) return null;
          while (job.statuses[cur] !== 'done' && job.statuses[cur] !== 'failed') {
            if (myGen !== this._playGenId || job.cancelled) return null;
            await new Promise((r) => setTimeout(r, 90));
          }
          const ch = await vault.getChunk(job.jobHash, cur);
          if (ch && ch.pcm16.length > 0) {
            if (totalSamples === 0 && ch.sampleRate > 0) sr = ch.sampleRate;
            let pcm = ch.pcm16;
            if (ch.sampleRate && Math.abs(ch.sampleRate - sr) >= 100) {
              pcm = dsp.float32ToInt16(dsp.resampleLinear(dsp.int16ToFloat32(pcm), ch.sampleRate, sr));
            }
            const segStartSec = totalSamples / sr;
            parts.push(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength));
            totalSamples += pcm.length;
            const pauseMs = cur < job.totalCount - 1 ? Number(ch.pauseAfterMs || 0) : 0;
            if (pauseMs > 20) {
              const roomI16 = dsp.float32ToInt16(dsp.generateRoomTonePause(pauseMs, sr, { seed: 5001 + cur }));
              parts.push(new Uint8Array(roomI16.buffer, roomI16.byteOffset, roomI16.byteLength));
              totalSamples += roomI16.length;
            }
            meta.push({ idx: cur, startSec: segStartSec, endSec: totalSamples / sr });
          }
          const isParaEnd = Boolean(job.chunks[cur]?.isParagraphEnd);
          cur += 1;
          const durSec = totalSamples / Math.max(1, sr);
          if ((durSec >= 45 && isParaEnd) || durSec >= targetSec + 12) break;
        }
        if (totalSamples === 0) return null;
        parts[0] = dsp.buildWavHeader44(totalSamples, sr, 1);
        const blob = new Blob(parts, { type: 'audio/wav' });
        return {
          startIdx: fromIdx,
          nextIdx: cur,
          blobUrl: URL.createObjectURL(blob),
          meta,
          durationSec: totalSamples / sr,
        };
      };

      // Đăng ký MediaSession cho màn hình khóa iOS
      try {
        if (global.navigator?.mediaSession) {
          global.navigator.mediaSession.metadata = new global.MediaMetadata({
            title: this._state.title || 'Giọng Đăng — Bi Novel Studio',
            artist: job.profile?.name || 'Giọng Đăng',
          });
          global.navigator.mediaSession.setActionHandler('play', () => this.resume());
          global.navigator.mediaSession.setActionHandler('pause', () => this.pause());
        }
      } catch (_eMs) {}

      let currentSeg = await buildMacroSegment(startIdx);
      if (!currentSeg || myGen !== this._playGenId || job.cancelled) return;

      this._emitState({ phase: 'playing', isPlaying: true, isPaused: false });

      const playSegment = (seg) =>
        new Promise((resolve) => {
          if (!seg || myGen !== this._playGenId || job.cancelled) return resolve(null);
          let prebakeTriggered = false;
          this._iosPrebaked = null;

          const triggerPrebake = () => {
            if (prebakeTriggered || seg.nextIdx >= job.totalCount) return;
            prebakeTriggered = true;
            buildMacroSegment(seg.nextIdx)
              .then((nextSeg) => {
                if (myGen === this._playGenId && !job.cancelled) {
                  this._iosPrebaked = nextSeg;
                } else if (nextSeg?.blobUrl) {
                  URL.revokeObjectURL(nextSeg.blobUrl);
                }
              })
              .catch(() => {});
          };

          audioEl.ontimeupdate = () => {
            const t = audioEl.currentTime || 0;
            for (let k = seg.meta.length - 1; k >= 0; k -= 1) {
              if (t >= seg.meta[k].startSec - 0.05) {
                const idx = seg.meta[k].idx;
                if (this._state.activeSentenceIdx !== idx) {
                  job.currentPlayIdx = idx;
                  this._emitState({ activeSentenceIdx: idx });
                  job.onSentenceActive(idx);
                }
                break;
              }
            }
            // Dựng sẵn đoạn kế tiếp trước 10 giây khi sắp hết đoạn hiện tại!
            if (!prebakeTriggered && (seg.durationSec <= 20 || seg.durationSec - t <= 10)) {
              triggerPrebake();
            }
          };

          // Sync-swap 0-await trong onended để không bị iOS WebKit ngắt Audio Session khi khóa màn hình!
          audioEl.onended = () => {
            const oldUrl = this._iosCurUrl;
            const readyNext = this._iosPrebaked;
            this._iosPrebaked = null;
            if (readyNext && readyNext.blobUrl) {
              this._iosCurUrl = readyNext.blobUrl;
              audioEl.src = readyNext.blobUrl;
              audioEl.playbackRate = 1.0;
              audioEl.preservesPitch = true;
              audioEl.play().catch(() => {
                if (global.navigator?.mediaSession) {
                  global.navigator.mediaSession.playbackState = 'paused';
                }
              });
              setTimeout(() => {
                try { if (oldUrl) URL.revokeObjectURL(oldUrl); } catch (_e) {}
              }, 1000);
              resolve({ swapped: true, nextSeg: readyNext });
            } else {
              resolve({ swapped: false, nextIdx: seg.nextIdx });
            }
          };

          audioEl.onerror = () => resolve({ swapped: false, nextIdx: seg.nextIdx });

          if (this._iosCurUrl !== seg.blobUrl) {
            const prevUrl = this._iosCurUrl;
            this._iosCurUrl = seg.blobUrl;
            audioEl.src = seg.blobUrl;
            audioEl.playbackRate = 1.0;
            audioEl.preservesPitch = true;
            audioEl.play().catch(() => {});
            if (prevUrl) {
              setTimeout(() => { try { URL.revokeObjectURL(prevUrl); } catch (_e) {} }, 1000);
            }
          }
          // v207 iOS Lock-Screen Fix: dựng sẵn đoạn kế tiếp NGAY khi đoạn hiện tại bắt đầu phát
          // để onended luôn có sẵn Blob URL đồng bộ (không bị iOS WebKit ngắt Audio Session khi tắt màn hình!)
          triggerPrebake();
        });

      while (currentSeg && myGen === this._playGenId && !job.cancelled) {
        const res = await playSegment(currentSeg);
        if (!res || myGen !== this._playGenId || job.cancelled) return;
        if (res.swapped && res.nextSeg) {
          currentSeg = res.nextSeg;
        } else if (res.nextIdx < job.totalCount) {
          currentSeg = await buildMacroSegment(res.nextIdx);
        } else {
          currentSeg = null;
        }
      }

      if (myGen === this._playGenId && !job.cancelled) {
        this._finishJobPlayback(job);
      }
    }

    _finishJobPlayback(job) {
      if (this._rafId) {
        try { global.cancelAnimationFrame(this._rafId); } catch (_e) {}
        this._rafId = 0;
      }
      if (job.doneCount === 0) {
        this._emitState({ phase: 'error', isPlaying: false, isPaused: false });
        const failRes = {
          ok: false,
          errorCode: 'ALL_CHUNKS_FAILED',
          reason: 'Không tạo được âm thanh cho văn bản này.',
          failedCount: job.failedIndices.size,
        };
        job.doneResolve?.(failRes);
        return;
      }
      this._emitState({
        phase: 'completed',
        isPlaying: false,
        isPaused: false,
        pct: Math.round((job.doneCount / Math.max(1, job.totalCount)) * 100),
      });
      this.registerManagedJob({
        jobId: job.jobHash,
        jobHash: job.jobHash,
        serverJobId: job.serverJobId || '',
        sourceModule: job.sourceModule || 'voice_studio',
        docId: job.docId || job.jobHash,
        title: job.title || 'Bản ghi Giọng Đăng',
        lang: job.lang || 'vi',
        speedMode: job.speedMode || this._speedMode || 'turbo',
        hasAiScript: Boolean(job.hasAiScript),
        status: 'completed',
        totalChunks: job.totalCount,
        doneChunks: job.doneCount,
        engineActual: job.engineLabel || job.backendTier,
        sidecarPrivateMb: job.sidecarPrivateMb || 0,
      });
      if (this._runningJobId === job.jobHash) this._runningJobId = '';
      const result = {
        ok: true,
        engine: job.backendTier,
        engineLabel: job.engineLabel,
        isCloned: Boolean(job.anyClonedChunk && job.backendTier === 'local_7865'),
        sentencesPlayed: job.doneCount,
        failedCount: job.failedIndices.size,
        jobHash: job.jobHash,
        hasDownloadableAudio: job.doneCount > 0,
      };
      job.onComplete(result);
      job.doneResolve?.(result);
    }

    async exportCurrentJobAudio(format = 'wav', onProgress = null) {
      const job = this._activeJob;
      if (!job) return null;
      return this.exportJobByHash(job.jobHash, format, onProgress, job.totalCount, job.targetSampleRate);
    }

    async exportJobByHash(jobHash, format = 'wav', onProgress = null, totalChunksOpt = 0, sampleRateOpt = 22050) {
      const vault = NS.giongDangJobVault || global.NoirGiongDangJobVault;
      if (!jobHash || !vault) return null;
      let totalChunks = Number(totalChunksOpt || 0);
      let sr = Number(sampleRateOpt || 22050);
      if (totalChunks <= 0) {
        const meta = await vault.getJobMeta(jobHash).catch(() => null);
        totalChunks = Number(meta?.totalChunks || meta?.doneChunks || 0);
        if (meta?.sampleRate) sr = Number(meta.sampleRate);
      }
      if (totalChunks <= 0) {
        const doneSet = await vault.getCompletedChunkIndices(jobHash).catch(() => new Set());
        totalChunks = doneSet.size;
      }
      if (totalChunks <= 0) return null;
      const res =
        format === 'mp3'
          ? await vault.exportJobMp3Stream(jobHash, totalChunks, sr, { onProgress })
          : await vault.exportJobWavStream(jobHash, totalChunks, sr, { onProgress });
      if (res?.blob) this._lastExportBlob = res.blob;
      return res;
    }

    // ========================================================================
    // v236 (SPEC Gates G10 & G11): MULTI-JOB REGISTRY & AUTONOMOUS SERVER SYNC
    // ========================================================================
    getRealMemoryTelemetry() {
      let tabHeapMb = 0;
      try {
        const mem = global.performance?.memory;
        if (mem && Number(mem.usedJSHeapSize) > 0) {
          tabHeapMb = Number((mem.usedJSHeapSize / (1024 * 1024)).toFixed(1));
        }
      } catch (_eMem) {}
      return {
        sidecarPrivateMb: Number(this._activeJob?.sidecarPrivateMb || this._state?.sidecarPrivateMb || 0),
        sidecarRssMb: Number(this._activeJob?.sidecarRssMb || this._state?.sidecarRssMb || 0),
        sidecarCapMb: 1300,
        tabHeapMb,
      };
    }

    subscribeRegistry(fn) {
      if (typeof fn !== 'function') return () => {};
      this._registryListeners.add(fn);
      try { fn(this.listManagedJobs(), this.getRealMemoryTelemetry()); } catch (_e) {}
      return () => this._registryListeners.delete(fn);
    }

    _notifyRegistryListeners() {
      const list = this.listManagedJobs();
      const mem = this.getRealMemoryTelemetry();
      const bg = NS.biBackgroundRunner || global.BiBackgroundRunner;
      if (bg) {
        const runningVoice = list.find((j) => j.status === 'running');
        if (runningVoice) {
          const done = Number(runningVoice.doneChunks || 0);
          const total = Math.max(1, Number(runningVoice.totalChunks || 1));
          const pct = Math.min(100, Math.round((done / total) * 100));
          const statusText = `${done}/${total} câu (${pct}%)`;
          if (!this._bgVoiceTaskHeld) {
            this._bgVoiceTaskHeld = true;
            bg.beginTask({
              id: 'voice_orchestrator_active',
              moduleId: 'mod55_voice_synthesis',
              title: runningVoice.title || 'Giọng Đăng — Đang tạo giọng',
              totalSteps: total,
              doneSteps: done,
              progressPct: pct,
              statusText,
              keepAudioAlive: true,
              persistCheckpoint: false,
            });
          } else {
            bg.updateTask('voice_orchestrator_active', {
              title: runningVoice.title || 'Giọng Đăng — Đang tạo giọng',
              doneSteps: done,
              totalSteps: total,
              progressPct: pct,
              statusText,
            });
          }
        } else if (this._bgVoiceTaskHeld) {
          this._bgVoiceTaskHeld = false;
          bg.endTask('voice_orchestrator_active', { status: 'completed', clearCheckpoint: true });
        }
      }
      this._registryListeners.forEach((fn) => {
        try { fn(list, mem); } catch (_e) {}
      });
    }

    registerManagedJob(meta = {}) {
      const id = String(meta.jobId || meta.jobHash || meta.serverJobId || '').trim();
      if (!id) return null;
      const prev = this._managedJobs.get(id) || {};
      const now = Date.now();
      const rec = {
        jobId: id,
        jobHash: String(meta.jobHash || prev.jobHash || id),
        serverJobId: String(meta.serverJobId !== undefined ? meta.serverJobId : (prev.serverJobId || '')),
        sourceModule: String(meta.sourceModule || prev.sourceModule || 'voice_studio'),
        docId: String(meta.docId || prev.docId || id),
        title: String(meta.title || prev.title || 'Tác vụ Giọng Đăng'),
        lang: String(meta.lang || prev.lang || 'vi'),
        speedMode: String(meta.speedMode || prev.speedMode || 'turbo'),
        hasAiScript: meta.hasAiScript !== undefined ? Boolean(meta.hasAiScript) : Boolean(prev.hasAiScript),
        status: String(meta.status || prev.status || 'queued'),
        priority: Number(meta.priority !== undefined ? meta.priority : (prev.priority || 0)),
        totalChunks: Number(meta.totalChunks !== undefined ? meta.totalChunks : (prev.totalChunks || 0)),
        doneChunks: Number(meta.doneChunks !== undefined ? meta.doneChunks : (prev.doneChunks || 0)),
        engineActual: String(meta.engineActual || prev.engineActual || ''),
        errorMessage: String(meta.errorMessage !== undefined ? meta.errorMessage : (prev.errorMessage || '')),
        sidecarPrivateMb: Number(meta.sidecarPrivateMb || prev.sidecarPrivateMb || 0),
        createdAt: Number(prev.createdAt || meta.createdAt || now),
        updatedAt: now,
      };
      this._managedJobs.set(id, rec);
      if (rec.status === 'running') this._runningJobId = id;
      const vault = NS.giongDangJobVault || global.NoirGiongDangJobVault;
      vault?.saveJobMeta?.(rec).catch(() => {});
      this._notifyRegistryListeners();
      return rec;
    }

    listManagedJobs() {
      const arr = Array.from(this._managedJobs.values());
      const rank = { running: 0, queued: 1, paused: 2, error: 3, completed: 4, cancelled: 5 };
      arr.sort((a, b) => {
        const ra = rank[a.status] ?? 9;
        const rb = rank[b.status] ?? 9;
        if (ra !== rb) return ra - rb;
        if (b.priority !== a.priority) return b.priority - a.priority;
        return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
      });
      return arr;
    }

    setViewingJob(jobId) {
      this._viewingJobId = String(jobId || '');
      this._notifyRegistryListeners();
      return this._viewingJobId;
    }

    getViewingJobId() {
      return this._viewingJobId;
    }

    getRunningJobId() {
      return this._runningJobId;
    }

    async _sendServerJobControl(rec, action, sidecarUrlOpt = '', sidecarPinOpt = '') {
      const baseUrl = String(sidecarUrlOpt || NS.giongDang?.prefs?.sidecarUrl || 'http://127.0.0.1:7865').trim().replace(/\/+$/, '');
      if (!rec?.serverJobId || !baseUrl || typeof fetch !== 'function') return null;
      const pin = String(sidecarPinOpt || NS.giongDang?.prefs?.sidecarPin || '').trim();
      try {
        const res = await fetch(`${baseUrl}/api/v1/jobs/${encodeURIComponent(rec.serverJobId)}/${encodeURIComponent(action)}`, {
          method: 'POST',
          headers: pin ? { 'X-GD-Bridge-Pin': pin } : undefined,
        });
        return res.ok ? await res.json().catch(() => null) : null;
      } catch (_e) {
        return null;
      }
    }

    async pauseManagedJob(jobId) {
      const rec = this._managedJobs.get(String(jobId || ''));
      if (!rec) return null;
      if (this._activeJob && this._activeJob.jobHash === rec.jobHash) {
        this.pause();
      }
      rec.status = 'paused';
      rec.updatedAt = Date.now();
      if (this._runningJobId === rec.jobId) this._runningJobId = '';
      await this._sendServerJobControl(rec, 'pause');
      return this.registerManagedJob(rec);
    }

    async resumeManagedJob(jobId) {
      const rec = this._managedJobs.get(String(jobId || ''));
      if (!rec) return null;
      if (this._activeJob && this._activeJob.jobHash === rec.jobHash) {
        this.resume();
        rec.status = 'running';
        this._runningJobId = rec.jobId;
      } else {
        rec.status = this._runningJobId && this._runningJobId !== rec.jobId ? 'queued' : 'running';
        if (rec.status === 'running') this._runningJobId = rec.jobId;
      }
      rec.errorMessage = '';
      rec.updatedAt = Date.now();
      await this._sendServerJobControl(rec, 'resume');
      return this.registerManagedJob(rec);
    }

    async prioritizeManagedJob(jobId) {
      const rec = this._managedJobs.get(String(jobId || ''));
      if (!rec) return null;
      let maxPrio = 0;
      for (const j of this._managedJobs.values()) {
        if (Number(j.priority || 0) > maxPrio) maxPrio = Number(j.priority || 0);
      }
      if (this._runningJobId && this._runningJobId !== rec.jobId) {
        const prevRun = this._managedJobs.get(this._runningJobId);
        if (prevRun && prevRun.status === 'running') {
          prevRun.status = 'queued';
          prevRun.updatedAt = Date.now();
          this._managedJobs.set(prevRun.jobId, prevRun);
        }
      }
      rec.priority = maxPrio + 1;
      rec.status = 'running';
      rec.updatedAt = Date.now();
      this._runningJobId = rec.jobId;
      await this._sendServerJobControl(rec, 'prioritize');
      return this.registerManagedJob(rec);
    }

    async cancelManagedJob(jobId) {
      const rec = this._managedJobs.get(String(jobId || ''));
      if (!rec) return null;
      if (this._activeJob && this._activeJob.jobHash === rec.jobHash) {
        this.stop(true);
      }
      rec.status = 'cancelled';
      rec.updatedAt = Date.now();
      if (this._runningJobId === rec.jobId) this._runningJobId = '';
      await this._sendServerJobControl(rec, 'cancel');
      return this.registerManagedJob(rec);
    }

    async deleteManagedJob(jobId) {
      const id = String(jobId || '');
      const rec = this._managedJobs.get(id);
      if (this._activeJob && this._activeJob.jobHash === (rec?.jobHash || id)) {
        this.stop(true);
      }
      this._managedJobs.delete(id);
      if (this._runningJobId === id) this._runningJobId = '';
      if (this._viewingJobId === id) this._viewingJobId = '';
      const vault = NS.giongDangJobVault || global.NoirGiongDangJobVault;
      await vault?.deleteJob?.(rec?.jobHash || id).catch(() => {});
      if (rec?.serverJobId && typeof fetch === 'function') {
        const baseUrl = String(NS.giongDang?.prefs?.sidecarUrl || 'http://127.0.0.1:7865').trim().replace(/\/+$/, '');
        const pin = String(NS.giongDang?.prefs?.sidecarPin || '').trim();
        fetch(`${baseUrl}/api/v1/jobs/${encodeURIComponent(rec.serverJobId)}/artifacts`, {
          method: 'DELETE',
          headers: pin ? { 'X-GD-Bridge-Pin': pin } : undefined,
        }).catch(() => {});
      }
      this._notifyRegistryListeners();
      return true;
    }

    async syncServerJobs(sidecarUrlOpt = '', sidecarPinOpt = '') {
      const baseUrl = String(sidecarUrlOpt || NS.giongDang?.prefs?.sidecarUrl || 'http://127.0.0.1:7865').trim().replace(/\/+$/, '');
      if (!baseUrl || typeof fetch !== 'function') return [];
      const pin = String(sidecarPinOpt || NS.giongDang?.prefs?.sidecarPin || '').trim();
      try {
        const res = await fetch(`${baseUrl}/api/v1/jobs`, {
          method: 'GET',
          headers: pin ? { 'X-GD-Bridge-Pin': pin } : undefined,
        });
        if (!res.ok) return [];
        const data = await res.json();
        const jobs = Array.isArray(data?.jobs) ? data.jobs : [];
        const privMb = Number(data?.sidecar_private_mb || 0);
        for (const sj of jobs) {
          const id = String(sj.clientJobId || sj.serverJobId);
          this.registerManagedJob({
            jobId: id,
            jobHash: id,
            serverJobId: sj.serverJobId,
            sourceModule: sj.sourceModule || 'voice_studio',
            title: sj.title || id,
            lang: sj.lang || 'vi',
            speedMode: sj.speedMode || 'turbo',
            hasAiScript: Boolean(sj.hasAiScript),
            status: sj.status || 'queued',
            priority: Number(sj.priority || 0),
            totalChunks: Number(sj.totalChunks || 0),
            doneChunks: Number(sj.doneChunks || 0),
            engineActual: sj.engineActual || '',
            errorMessage: sj.errorMessage || '',
            sidecarPrivateMb: privMb,
          });
        }
        return jobs;
      } catch (_eSync) {
        return [];
      }
    }

    async pullServerJobChunks(serverJobId, targetJobHash = '', fromChunk = 0, sidecarUrlOpt = '', sidecarPinOpt = '') {
      const baseUrl = String(sidecarUrlOpt || NS.giongDang?.prefs?.sidecarUrl || 'http://127.0.0.1:7865').trim().replace(/\/+$/, '');
      const vault = NS.giongDangJobVault || global.NoirGiongDangJobVault;
      if (!baseUrl || !serverJobId || !vault || typeof fetch !== 'function') return { ok: false, pulled: 0 };
      const pin = String(sidecarPinOpt || NS.giongDang?.prefs?.sidecarPin || '').trim();
      try {
        const res = await fetch(
          `${baseUrl}/api/v1/jobs/${encodeURIComponent(serverJobId)}/sync?from_chunk=${Math.max(0, Number(fromChunk) || 0)}`,
          { method: 'GET', headers: pin ? { 'X-GD-Bridge-Pin': pin } : undefined }
        );
        if (!res.ok) return { ok: false, pulled: 0 };
        const data = await res.json();
        const sj = data?.job || {};
        const jobHash = String(targetJobHash || sj.clientJobId || serverJobId);
        const chunks = Array.isArray(data?.chunks) ? data.chunks : [];
        let pulled = 0;
        for (const ch of chunks) {
          if (!ch?.wav_b64) continue;
          const dec = this._decodeWavBase64ToPcm16(ch.wav_b64, Number(ch.sampleRate) || 22050);
          await vault.putChunk(jobHash, Number(ch.chunkIdx), {
            pcm16Buffer: dec.pcm16.buffer,
            sampleRate: dec.sampleRate,
            durationMs: Number(ch.durationMs || 0),
            pauseAfterMs: 260,
            isCuePause: false,
            isCloned: Boolean(ch.isCloned),
            requireRealClone: false,
            engine: String(ch.engineActual || 'openvoice_v2_turbo_inmemory'),
          });
          pulled += 1;
        }
        this.registerManagedJob({
          jobId: jobHash,
          jobHash,
          serverJobId,
          title: sj.title || jobHash,
          lang: sj.lang || 'vi',
          status: sj.status || 'completed',
          totalChunks: Number(sj.totalChunks || chunks.length),
          doneChunks: Number(sj.doneChunks || pulled),
          engineActual: sj.engineActual || '',
          sidecarPrivateMb: Number(data?.sidecar_private_mb || 0),
        });
        if (sj.status === 'completed' && pulled >= Number(sj.totalChunks || 0) && pulled > 0) {
          fetch(`${baseUrl}/api/v1/jobs/${encodeURIComponent(serverJobId)}/artifacts`, {
            method: 'DELETE',
            headers: pin ? { 'X-GD-Bridge-Pin': pin } : undefined,
          }).catch(() => {});
        }
        return { ok: true, pulled, job: sj };
      } catch (_ePull) {
        return { ok: false, pulled: 0 };
      }
    }
  }

  const orchestrator = new GiongDangJobOrchestrator();
  const api = Object.freeze({
    detectHardwareAccelerationProfile,
    prepareLosslessDocument,
    protectVietnameseAndTechDots,
    sanitizeForSpeak,
    orchestrator,
    startJob: (...args) => orchestrator.startJob(...args),
    stop: (...args) => orchestrator.stop(...args),
    pause: () => orchestrator.pause(),
    resume: () => orchestrator.resume(),
    seekToChunk: (...args) => orchestrator.seekToChunk(...args),
    reconfigureRange: (...args) => orchestrator.reconfigureRange(...args),
    setPlayMode: (...args) => orchestrator.setPlayMode(...args),
    setSpeed: (...args) => orchestrator.setSpeed(...args),
    setSpeedTier: (...args) => orchestrator.setSpeedTier(...args),
    setSpeedMode: (...args) => orchestrator.setSpeedMode(...args),
    setMinimized: (...args) => orchestrator.setMinimized(...args),
    openProgressModal: () => orchestrator.openProgressModal(),
    retryFailedChunks: () => orchestrator.retryFailedChunks(),
    exportCurrentJobAudio: (...args) => orchestrator.exportCurrentJobAudio(...args),
    exportJobByHash: (...args) => orchestrator.exportJobByHash(...args),
    registerManagedJob: (...args) => orchestrator.registerManagedJob(...args),
    listManagedJobs: () => orchestrator.listManagedJobs(),
    setViewingJob: (...args) => orchestrator.setViewingJob(...args),
    getViewingJobId: () => orchestrator.getViewingJobId(),
    getRunningJobId: () => orchestrator.getRunningJobId(),
    pauseManagedJob: (...args) => orchestrator.pauseManagedJob(...args),
    resumeManagedJob: (...args) => orchestrator.resumeManagedJob(...args),
    prioritizeManagedJob: (...args) => orchestrator.prioritizeManagedJob(...args),
    cancelManagedJob: (...args) => orchestrator.cancelManagedJob(...args),
    deleteManagedJob: (...args) => orchestrator.deleteManagedJob(...args),
    syncServerJobs: (...args) => orchestrator.syncServerJobs(...args),
    pullServerJobChunks: (...args) => orchestrator.pullServerJobChunks(...args),
    getRealMemoryTelemetry: () => orchestrator.getRealMemoryTelemetry(),
    subscribeRegistry: (...args) => orchestrator.subscribeRegistry(...args),
    extractDialogueSpeakerMeta,
    applyViLoanwordPhoneticsClient,
    auditSynthesizedChunkPcm16,
    getState: () => orchestrator.getState(),
    subscribe: (...args) => orchestrator.subscribe(...args),
  });

  NS.giongDangOrchestrator = api;
  global.NoirGiongDangOrchestrator = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : window));
