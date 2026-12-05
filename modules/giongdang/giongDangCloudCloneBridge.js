/**
 * ============================================================================
 * 🏆 GIỌNG ĐĂNG — CLOUD TRUE VOICE CLONING HUB (v191)
 * (modules/giongdang/giongDangCloudCloneBridge.js)
 * ============================================================================
 * Tích hợp trực tiếp 3 nền tảng Nhân Bản Giọng Thật hàng đầu thế giới
 * (đã xác minh mở CORS trực tiếp trên trình duyệt + có fallback qua Local Sidecar):
 *   1. ElevenLabs (POST /v1/voices/add -> voice_id cố định + /v1/text-to-speech/{voice_id}
 *      hỗ trợ Request Stitching previous_text/next_text + voice_settings + seed cố định!)
 *   2. Fish Audio (OpenAudio S1 / s2.1-pro — POST /model -> reference_id + /v1/tts)
 *   3. Cartesia Sonic (sonic-2 / sonic-3 — POST /voices/clone -> voice_id + /tts/bytes)
 *
 * Nguyên tắc bảo mật tuyệt đối:
 *   - API Key chỉ lưu cục bộ trong localStorage của máy người dùng, TUYỆT ĐỐI
 *     không bao giờ đóng gói API Key vào tệp .giongdang.zip chia sẻ!
 *   - Chỉ lưu cloudCloneConfig (provider, voiceId, modelId, voiceSettings, seed)
 *     vào hồ sơ & .giongdang.zip.
 * ============================================================================
 */
(function initGiongDangCloudCloneBridge(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const KEYS_STORAGE = 'noir_giongdang_cloud_keys_v1';

  const PROVIDERS = Object.freeze({
    elevenlabs: {
      id: 'elevenlabs',
      label: '🏆 ElevenLabs (Giọng trầm ấm, lấy hơi & nối chữ tự nhiên nhất)',
      shortLabel: 'ElevenLabs',
      baseUrl: 'https://api.elevenlabs.io',
      docsUrl: 'https://elevenlabs.io/app/settings/api-keys',
      defaultModel: 'eleven_multilingual_v2',
      models: [
        { id: 'eleven_multilingual_v2', label: 'Multilingual v2 (Ấm áp · Chuẩn Tiếng Việt nhất)' },
        { id: 'eleven_v3', label: 'Eleven v3 (Cảm xúc đỉnh cao · 70+ ngôn ngữ)' },
        { id: 'eleven_flash_v2_5', label: 'Flash v2.5 (Siêu nhanh · Tiết kiệm 50% credit)' },
      ],
    },
    fish_audio: {
      id: 'fish_audio',
      label: '🐟 Fish Audio (OpenAudio S1 · Mạnh Tiếng Việt, rẻ hơn ~5x)',
      shortLabel: 'Fish Audio',
      baseUrl: 'https://api.fish.audio',
      docsUrl: 'https://fish.audio/go-api/',
      defaultModel: 's2.1-pro',
      models: [
        { id: 's2.1-pro', label: 'OpenAudio s2.1-pro (Tự nhiên · Rất mạnh Tiếng Việt)' },
        { id: 's3-pro', label: 'OpenAudio s3-pro (Thế hệ mới nhất)' },
        { id: 'speech-1.6', label: 'Fish Speech 1.6 (Ổn định)' },
      ],
    },
    cartesia: {
      id: 'cartesia',
      label: '⚡ Cartesia Sonic (Độ trễ <90ms · Clone chỉ từ 10 giây)',
      shortLabel: 'Cartesia Sonic',
      baseUrl: 'https://api.cartesia.ai',
      docsUrl: 'https://play.cartesia.ai/keys',
      defaultModel: 'sonic-2',
      models: [
        { id: 'sonic-2', label: 'Sonic 2 (Đa ngôn ngữ · Tự nhiên & siêu nhanh)' },
        { id: 'sonic-3', label: 'Sonic 3 (Biểu cảm thế hệ mới)' },
      ],
    },
  });

  const DEFAULT_ELEVENLABS_SETTINGS = Object.freeze({
    stability: 0.48,
    similarity_boost: 0.85,
    style: 0.18,
    use_speaker_boost: true,
  });

  function loadKeys() {
    try {
      const parsed = JSON.parse(global.localStorage?.getItem(KEYS_STORAGE) || '{}');
      return {
        elevenlabs: String(parsed.elevenlabs || '').trim(),
        fish_audio: String(parsed.fish_audio || '').trim(),
        cartesia: String(parsed.cartesia || '').trim(),
      };
    } catch (_e) {
      return { elevenlabs: '', fish_audio: '', cartesia: '' };
    }
  }

  function saveKey(provider, apiKey) {
    const p = String(provider || '').trim();
    if (!PROVIDERS[p]) return loadKeys();
    const cur = loadKeys();
    cur[p] = String(apiKey || '').trim();
    try {
      global.localStorage?.setItem(KEYS_STORAGE, JSON.stringify(cur));
    } catch (_e) {}
    return cur;
  }

  function getApiKey(provider) {
    const keys = loadKeys();
    return keys[String(provider || '').trim()] || '';
  }

  function sanitizeConfigForExport(cfg) {
    if (!cfg || typeof cfg !== 'object') return null;
    return {
      provider: String(cfg.provider || 'elevenlabs'),
      voiceId: String(cfg.voiceId || '').trim(),
      voiceName: String(cfg.voiceName || '').trim(),
      modelId: String(cfg.modelId || '').trim(),
      seed: Number.isFinite(Number(cfg.seed)) ? Math.floor(Number(cfg.seed)) : 104729,
      voiceSettings: {
        stability: Number.isFinite(Number(cfg.voiceSettings?.stability)) ? Number(cfg.voiceSettings.stability) : DEFAULT_ELEVENLABS_SETTINGS.stability,
        similarity_boost: Number.isFinite(Number(cfg.voiceSettings?.similarity_boost)) ? Number(cfg.voiceSettings.similarity_boost) : DEFAULT_ELEVENLABS_SETTINGS.similarity_boost,
        style: Number.isFinite(Number(cfg.voiceSettings?.style)) ? Number(cfg.voiceSettings.style) : DEFAULT_ELEVENLABS_SETTINGS.style,
        use_speaker_boost: cfg.voiceSettings?.use_speaker_boost !== false,
      },
      clonedAt: Number(cfg.clonedAt) || Date.now(),
    };
  }

  async function fetchWithSidecarFallback(url, init, sidecarUrl = '') {
    try {
      return await fetch(url, init);
    } catch (netErr) {
      const sc = String(sidecarUrl || '').trim().replace(/\/+$/, '');
      if (!sc) throw netErr;
      // Fallback qua Local Sidecar proxy (hỗ trợ JSON body; FormData upload giữ nguyên thông báo lỗi rõ ràng)
      if (init?.body instanceof FormData) throw netErr;
      const proxyRes = await fetch(`${sc}/api/v1/cloud-voice-proxy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url,
          method: init?.method || 'GET',
          headers: init?.headers || {},
          body_text: typeof init?.body === 'string' ? init.body : '',
        }),
        signal: init?.signal,
      });
      return proxyRes;
    }
  }

  async function decodeAudioBlobToFloat32(blob) {
    const arrBuf = await blob.arrayBuffer();
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) {
      return { samples: null, sampleRate: 44100, blob };
    }
    const ctx = new AudioCtx();
    try {
      const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
      const ch = decoded.getChannelData(0);
      const copy = new Float32Array(ch.length);
      copy.set(ch);
      return { samples: copy, sampleRate: decoded.sampleRate || 44100, blob };
    } finally {
      try { await ctx.close(); } catch (_eC) {}
    }
  }

  async function extractFriendlyError(res, providerLabel) {
    let detail = `HTTP ${res.status}`;
    try {
      const txt = await res.text();
      try {
        const j = JSON.parse(txt);
        detail =
          j?.detail?.message ||
          j?.detail?.status ||
          (typeof j?.detail === 'string' ? j.detail : '') ||
          j?.message ||
          j?.error?.message ||
          j?.error ||
          detail;
      } catch (_eJ) {
        if (txt && txt.length < 220) detail = txt;
      }
    } catch (_eT) {}

    if (res.status === 401) {
      return `${providerLabel}: API Key không hợp lệ hoặc đã hết hạn (${detail}). Hãy kiểm tra lại khóa API.`;
    }
    if (res.status === 402 || /quota|credit|character_limit|payment/i.test(String(detail))) {
      return `${providerLabel}: Tài khoản đã hết hạn mức ký tự/credit (${detail}). Bạn có thể nạp thêm hoặc chuyển sang Trạm Local 48kHz 0 đồng.`;
    }
    if (res.status === 403 && /clone|subscription|starter|voice/i.test(String(detail))) {
      return `${providerLabel}: Gói Free hiện chưa mở tính năng tự upload mẫu giọng qua API (${detail}). Hãy dùng nút "Lấy danh sách giọng có sẵn" hoặc nâng gói Starter ($5/tháng) / chuyển sang Fish Audio hoặc Trạm Local 48kHz 0 đồng.`;
    }
    if (res.status === 429) {
      return `${providerLabel}: Tạm chạm giới hạn tốc độ phút (429). Đợi vài giây rồi thử lại.`;
    }
    return `${providerLabel}: ${detail}`;
  }

  // --------------------------------------------------------------------------
  // 1. ELEVENLABS ADAPTER (IVC + List Voices + TTS Request Stitching)
  // --------------------------------------------------------------------------
  async function listElevenLabsVoices({ apiKey, sidecarUrl = '' }) {
    const key = String(apiKey || getApiKey('elevenlabs')).trim();
    if (!key) return { ok: false, reason: 'Chưa nhập ElevenLabs API Key.' };
    try {
      const res = await fetchWithSidecarFallback(
        'https://api.elevenlabs.io/v1/voices',
        { method: 'GET', headers: { 'xi-api-key': key, Accept: 'application/json' } },
        sidecarUrl
      );
      if (!res.ok) return { ok: false, reason: await extractFriendlyError(res, 'ElevenLabs') };
      const data = await res.json();
      const voices = (Array.isArray(data?.voices) ? data.voices : []).map((v) => ({
        voiceId: String(v.voice_id || ''),
        name: String(v.name || 'ElevenLabs Voice'),
        category: String(v.category || 'premade'),
        isCloned: v.category === 'cloned' || v.category === 'professional',
        previewUrl: String(v.preview_url || ''),
      }));
      // Đưa các giọng đã clone của chính người dùng lên đầu danh sách!
      voices.sort((a, b) => Number(b.isCloned) - Number(a.isCloned));
      return { ok: true, voices };
    } catch (err) {
      return { ok: false, reason: `Lỗi kết nối ElevenLabs: ${err?.message || err}` };
    }
  }

  async function cloneVoiceOnElevenLabs({ apiKey, name, clips, description = '', sidecarUrl = '' }) {
    const key = String(apiKey || getApiKey('elevenlabs')).trim();
    if (!key) return { ok: false, reason: 'Chưa nhập ElevenLabs API Key.' };
    const validClips = (Array.isArray(clips) ? clips : []).filter((c) => c?.wavBlob && c.wavBlob.size > 2000);
    if (!validClips.length) return { ok: false, reason: 'Chưa có clip thu âm mẫu hợp lệ để gửi lên ElevenLabs.' };

    const fd = new FormData();
    fd.append('name', String(name || 'Giong Dang Clone').slice(0, 60));
    fd.append('description', description || 'Giọng thật phân tích từ phòng thu Giọng Đăng (v191)');
    fd.append('remove_background_noise', 'true');
    // Tối đa 9 clip sạch nhất (giới hạn tổng <= 9.5MB để upload siêu nhanh)
    let totalBytes = 0;
    let added = 0;
    for (let i = 0; i < validClips.length && added < 9; i += 1) {
      const c = validClips[i];
      if (totalBytes + c.wavBlob.size > 9.5 * 1024 * 1024 && added >= 1) break;
      fd.append('files', c.wavBlob, `${c.anchorId || 'sample_' + i}.wav`);
      totalBytes += c.wavBlob.size;
      added += 1;
    }

    try {
      const res = await fetchWithSidecarFallback(
        'https://api.elevenlabs.io/v1/voices/add',
        { method: 'POST', headers: { 'xi-api-key': key }, body: fd },
        sidecarUrl
      );
      if (!res.ok) return { ok: false, reason: await extractFriendlyError(res, 'ElevenLabs') };
      const data = await res.json();
      const voiceId = String(data?.voice_id || '').trim();
      if (!voiceId) return { ok: false, reason: 'ElevenLabs không trả về voice_id.' };
      return { ok: true, voiceId, name: String(name || 'Giong Dang Clone'), clipsUploaded: added };
    } catch (err) {
      return { ok: false, reason: `Lỗi gửi mẫu giọng lên ElevenLabs: ${err?.message || err}` };
    }
  }

  async function synthesizeElevenLabsSegment({
    apiKey,
    voiceId,
    modelId = 'eleven_multilingual_v2',
    text,
    previousText = '',
    nextText = '',
    voiceSettings = DEFAULT_ELEVENLABS_SETTINGS,
    speed = 1.0,
    seed = 104729,
    sidecarUrl = '',
    signal,
  }) {
    const key = String(apiKey || getApiKey('elevenlabs')).trim();
    const vid = String(voiceId || '').trim();
    if (!key) return { ok: false, errorCode: 'NO_API_KEY', reason: 'Chưa nhập ElevenLabs API Key.' };
    if (!vid) return { ok: false, errorCode: 'NO_VOICE_ID', reason: 'Chưa có Voice ID ElevenLabs.' };

    const clampedSpeed = Math.max(0.75, Math.min(1.2, Number(speed) || 1.0));
    const payload = {
      text: String(text || '').trim(),
      model_id: modelId || 'eleven_multilingual_v2',
      voice_settings: {
        stability: Math.max(0, Math.min(1, Number(voiceSettings?.stability ?? 0.48))),
        similarity_boost: Math.max(0, Math.min(1, Number(voiceSettings?.similarity_boost ?? 0.85))),
        style: Math.max(0, Math.min(1, Number(voiceSettings?.style ?? 0.18))),
        use_speaker_boost: voiceSettings?.use_speaker_boost !== false,
        speed: Number(clampedSpeed.toFixed(2)),
      },
      seed: Math.max(1, Math.min(4294967295, Math.floor(Number(seed) || 104729))),
    };
    if (previousText) payload.previous_text = String(previousText).slice(-450);
    if (nextText) payload.next_text = String(nextText).slice(0, 450);

    try {
      const res = await fetchWithSidecarFallback(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(vid)}?output_format=mp3_44100_128`,
        {
          method: 'POST',
          headers: {
            'xi-api-key': key,
            'Content-Type': 'application/json',
            Accept: 'audio/mpeg',
          },
          body: JSON.stringify(payload),
          signal,
        },
        sidecarUrl
      );
      if (!res.ok) {
        return {
          ok: false,
          errorCode: res.status === 429 ? 'RATE_LIMIT_429' : `HTTP_${res.status}`,
          reason: await extractFriendlyError(res, 'ElevenLabs'),
        };
      }
      const blob = await res.blob();
      if (!blob || blob.size < 400) return { ok: false, errorCode: 'EMPTY_AUDIO', reason: 'ElevenLabs trả về âm thanh rỗng.' };
      const decoded = await decodeAudioBlobToFloat32(blob);
      return { ok: true, ...decoded, provider: 'elevenlabs' };
    } catch (err) {
      return { ok: false, errorCode: 'NETWORK_ERROR', reason: `Lỗi gọi ElevenLabs TTS: ${err?.message || err}` };
    }
  }

  // --------------------------------------------------------------------------
  // 2. FISH AUDIO ADAPTER (OpenAudio S1 / s2.1-pro)
  // --------------------------------------------------------------------------
  async function listFishAudioVoices({ apiKey, sidecarUrl = '' }) {
    const key = String(apiKey || getApiKey('fish_audio')).trim();
    if (!key) return { ok: false, reason: 'Chưa nhập Fish Audio API Key.' };
    try {
      const res = await fetchWithSidecarFallback(
        'https://api.fish.audio/model?self=true&page_size=25',
        { method: 'GET', headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' } },
        sidecarUrl
      );
      if (!res.ok) return { ok: false, reason: await extractFriendlyError(res, 'Fish Audio') };
      const data = await res.json();
      const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
      return {
        ok: true,
        voices: items.map((m) => ({
          voiceId: String(m._id || m.id || ''),
          name: String(m.title || 'Fish Audio Voice'),
          category: 'cloned',
          isCloned: true,
        })).filter((v) => v.voiceId),
      };
    } catch (err) {
      return { ok: false, reason: `Lỗi kết nối Fish Audio: ${err?.message || err}` };
    }
  }

  async function cloneVoiceOnFishAudio({ apiKey, name, clips, sidecarUrl = '' }) {
    const key = String(apiKey || getApiKey('fish_audio')).trim();
    if (!key) return { ok: false, reason: 'Chưa nhập Fish Audio API Key.' };
    const validClips = (Array.isArray(clips) ? clips : []).filter((c) => c?.wavBlob && c.wavBlob.size > 2000);
    if (!validClips.length) return { ok: false, reason: 'Chưa có clip thu âm mẫu hợp lệ.' };

    const fd = new FormData();
    fd.append('visibility', 'private');
    fd.append('type', 'tts');
    fd.append('title', String(name || 'Giong Dang Fish').slice(0, 60));
    fd.append('train_mode', 'fast');
    fd.append('enhance_audio_quality', 'true');
    for (let i = 0; i < Math.min(5, validClips.length); i += 1) {
      const c = validClips[i];
      fd.append('voices', c.wavBlob, `${c.anchorId || 'sample_' + i}.wav`);
      if (c.promptText) fd.append('texts', String(c.promptText).trim());
    }
    try {
      const res = await fetchWithSidecarFallback(
        'https://api.fish.audio/model',
        { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: fd },
        sidecarUrl
      );
      if (!res.ok) return { ok: false, reason: await extractFriendlyError(res, 'Fish Audio') };
      const data = await res.json();
      const voiceId = String(data?._id || data?.id || '').trim();
      if (!voiceId) return { ok: false, reason: 'Fish Audio không trả về reference_id.' };
      return { ok: true, voiceId, name: String(name || 'Giong Dang Fish') };
    } catch (err) {
      return { ok: false, reason: `Lỗi tạo giọng trên Fish Audio: ${err?.message || err}` };
    }
  }

  async function synthesizeFishAudioSegment({
    apiKey,
    voiceId,
    modelId = 's2.1-pro',
    text,
    speed = 1.0,
    sidecarUrl = '',
    signal,
  }) {
    const key = String(apiKey || getApiKey('fish_audio')).trim();
    const refId = String(voiceId || '').trim();
    if (!key) return { ok: false, errorCode: 'NO_API_KEY', reason: 'Chưa nhập Fish Audio API Key.' };
    if (!refId) return { ok: false, errorCode: 'NO_VOICE_ID', reason: 'Chưa có Reference ID Fish Audio.' };

    try {
      const res = await fetchWithSidecarFallback(
        'https://api.fish.audio/v1/tts',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            model: modelId || 's2.1-pro',
          },
          body: JSON.stringify({
            text: String(text || '').trim(),
            reference_id: refId,
            format: 'mp3',
            mp3_bitrate: 128,
            normalize: true,
            prosody: {
              speed: Math.max(0.75, Math.min(1.35, Number(speed) || 1.0)),
              volume: 0,
            },
          }),
          signal,
        },
        sidecarUrl
      );
      if (!res.ok) {
        return {
          ok: false,
          errorCode: res.status === 429 ? 'RATE_LIMIT_429' : `HTTP_${res.status}`,
          reason: await extractFriendlyError(res, 'Fish Audio'),
        };
      }
      const blob = await res.blob();
      if (!blob || blob.size < 400) return { ok: false, errorCode: 'EMPTY_AUDIO', reason: 'Fish Audio trả về âm thanh rỗng.' };
      const decoded = await decodeAudioBlobToFloat32(blob);
      return { ok: true, ...decoded, provider: 'fish_audio' };
    } catch (err) {
      return { ok: false, errorCode: 'NETWORK_ERROR', reason: `Lỗi gọi Fish Audio TTS: ${err?.message || err}` };
    }
  }

  // --------------------------------------------------------------------------
  // 3. CARTESIA SONIC ADAPTER
  // --------------------------------------------------------------------------
  async function listCartesiaVoices({ apiKey, sidecarUrl = '' }) {
    const key = String(apiKey || getApiKey('cartesia')).trim();
    if (!key) return { ok: false, reason: 'Chưa nhập Cartesia API Key.' };
    try {
      const res = await fetchWithSidecarFallback(
        'https://api.cartesia.ai/voices',
        {
          method: 'GET',
          headers: { 'X-API-Key': key, 'Cartesia-Version': '2025-04-16', Accept: 'application/json' },
        },
        sidecarUrl
      );
      if (!res.ok) return { ok: false, reason: await extractFriendlyError(res, 'Cartesia') };
      const data = await res.json();
      const arr = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
      return {
        ok: true,
        voices: arr.map((v) => ({
          voiceId: String(v.id || ''),
          name: String(v.name || 'Cartesia Voice'),
          category: v.is_owner ? 'cloned' : 'premade',
          isCloned: Boolean(v.is_owner),
        })).filter((v) => v.voiceId),
      };
    } catch (err) {
      return { ok: false, reason: `Lỗi kết nối Cartesia: ${err?.message || err}` };
    }
  }

  async function cloneVoiceOnCartesia({ apiKey, name, clips, lang = 'vi', sidecarUrl = '' }) {
    const key = String(apiKey || getApiKey('cartesia')).trim();
    if (!key) return { ok: false, reason: 'Chưa nhập Cartesia API Key.' };
    const bestClip = (Array.isArray(clips) ? clips : []).find((c) => c?.wavBlob && c.wavBlob.size > 4000);
    if (!bestClip) return { ok: false, reason: 'Cần ít nhất 1 clip mẫu sạch >= 5–10 giây để clone trên Cartesia.' };

    const fd = new FormData();
    fd.append('clip', bestClip.wavBlob, `${bestClip.anchorId || 'sample'}.wav`);
    fd.append('name', String(name || 'Giong Dang Cartesia').slice(0, 60));
    fd.append('language', String(lang || 'vi').slice(0, 2));
    fd.append('mode', 'similarity');
    fd.append('enhance', 'true');

    try {
      const res = await fetchWithSidecarFallback(
        'https://api.cartesia.ai/voices/clone',
        {
          method: 'POST',
          headers: { 'X-API-Key': key, 'Cartesia-Version': '2025-04-16' },
          body: fd,
        },
        sidecarUrl
      );
      if (!res.ok) return { ok: false, reason: await extractFriendlyError(res, 'Cartesia') };
      const data = await res.json();
      const voiceId = String(data?.id || '').trim();
      if (!voiceId) return { ok: false, reason: 'Cartesia không trả về voice_id.' };
      return { ok: true, voiceId, name: String(name || 'Giong Dang Cartesia') };
    } catch (err) {
      return { ok: false, reason: `Lỗi tạo giọng trên Cartesia: ${err?.message || err}` };
    }
  }

  async function synthesizeCartesiaSegment({
    apiKey,
    voiceId,
    modelId = 'sonic-2',
    text,
    lang = 'vi',
    speed = 1.0,
    sidecarUrl = '',
    signal,
  }) {
    const key = String(apiKey || getApiKey('cartesia')).trim();
    const vid = String(voiceId || '').trim();
    if (!key) return { ok: false, errorCode: 'NO_API_KEY', reason: 'Chưa nhập Cartesia API Key.' };
    if (!vid) return { ok: false, errorCode: 'NO_VOICE_ID', reason: 'Chưa có Voice ID Cartesia.' };

    try {
      const res = await fetchWithSidecarFallback(
        'https://api.cartesia.ai/tts/bytes',
        {
          method: 'POST',
          headers: {
            'X-API-Key': key,
            'Cartesia-Version': '2025-04-16',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model_id: modelId || 'sonic-2',
            transcript: String(text || '').trim(),
            voice: { mode: 'id', id: vid },
            language: String(lang || 'vi').slice(0, 2),
            output_format: { container: 'wav', encoding: 'pcm_s16le', sample_rate: 44100 },
            generation_config: { speed: Math.max(0.7, Math.min(1.3, Number(speed) || 1.0)) },
          }),
          signal,
        },
        sidecarUrl
      );
      if (!res.ok) {
        return {
          ok: false,
          errorCode: res.status === 429 ? 'RATE_LIMIT_429' : `HTTP_${res.status}`,
          reason: await extractFriendlyError(res, 'Cartesia'),
        };
      }
      const blob = await res.blob();
      if (!blob || blob.size < 400) return { ok: false, errorCode: 'EMPTY_AUDIO', reason: 'Cartesia trả về âm thanh rỗng.' };
      const decoded = await decodeAudioBlobToFloat32(blob);
      return { ok: true, ...decoded, provider: 'cartesia' };
    } catch (err) {
      return { ok: false, errorCode: 'NETWORK_ERROR', reason: `Lỗi gọi Cartesia TTS: ${err?.message || err}` };
    }
  }

  // --------------------------------------------------------------------------
  // 4. DISPATCHER CHUNG CHO TẤT CẢ NHÀ CUNG CẤP CLOUD VOICE CLONING
  // --------------------------------------------------------------------------
  function isCloudCloneReady(cloudCfg) {
    if (!cloudCfg || !cloudCfg.provider || !PROVIDERS[cloudCfg.provider]) return false;
    const vid = String(cloudCfg.voiceId || '').trim();
    const key = getApiKey(cloudCfg.provider);
    return Boolean(vid && key);
  }

  async function listVoices(provider, opts = {}) {
    if (provider === 'elevenlabs') return listElevenLabsVoices(opts);
    if (provider === 'fish_audio') return listFishAudioVoices(opts);
    if (provider === 'cartesia') return listCartesiaVoices(opts);
    return { ok: false, reason: 'Nhà cung cấp không hợp lệ.' };
  }

  async function cloneVoice(provider, opts = {}) {
    if (provider === 'elevenlabs') return cloneVoiceOnElevenLabs(opts);
    if (provider === 'fish_audio') return cloneVoiceOnFishAudio(opts);
    if (provider === 'cartesia') return cloneVoiceOnCartesia(opts);
    return { ok: false, reason: 'Nhà cung cấp không hợp lệ.' };
  }

  async function synthesizeSegment(cloudCfg, opts = {}) {
    const provider = String(cloudCfg?.provider || '').trim();
    const common = {
      apiKey: opts.apiKey || getApiKey(provider),
      voiceId: cloudCfg?.voiceId,
      modelId: cloudCfg?.modelId || PROVIDERS[provider]?.defaultModel,
      text: opts.text,
      previousText: opts.previousText || '',
      nextText: opts.nextText || '',
      voiceSettings: cloudCfg?.voiceSettings || DEFAULT_ELEVENLABS_SETTINGS,
      speed: opts.speed || 1.0,
      seed: cloudCfg?.seed || opts.seed || 104729,
      lang: opts.lang || 'vi',
      sidecarUrl: opts.sidecarUrl || '',
      signal: opts.signal,
    };
    if (provider === 'elevenlabs') return synthesizeElevenLabsSegment(common);
    if (provider === 'fish_audio') return synthesizeFishAudioSegment(common);
    if (provider === 'cartesia') return synthesizeCartesiaSegment(common);
    return { ok: false, errorCode: 'UNKNOWN_PROVIDER', reason: 'Chưa chọn nhà cung cấp Cloud Voice Cloning.' };
  }

  const api = Object.freeze({
    PROVIDERS,
    DEFAULT_ELEVENLABS_SETTINGS,
    loadKeys,
    saveKey,
    getApiKey,
    sanitizeConfigForExport,
    isCloudCloneReady,
    listVoices,
    cloneVoice,
    synthesizeSegment,
    listElevenLabsVoices,
    cloneVoiceOnElevenLabs,
    synthesizeElevenLabsSegment,
    listFishAudioVoices,
    cloneVoiceOnFishAudio,
    synthesizeFishAudioSegment,
    listCartesiaVoices,
    cloneVoiceOnCartesia,
    synthesizeCartesiaSegment,
  });

  NS.giongDangCloudClone = api;
  global.NoirGiongDangCloudClone = api;
})(typeof window !== 'undefined' ? window : globalThis);
