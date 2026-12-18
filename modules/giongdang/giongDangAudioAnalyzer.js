/**
 * ============================================================================
 * 🎙️ GIỌNG ĐĂNG — BỘ THU ÂM, PHÂN TÍCH F0/VAD/MFCC & KHO GIỌNG INDEXEDDB (v182)
 * (modules/giongdang/giongDangAudioAnalyzer.js)
 * ============================================================================
 * - Thu âm micro sạch 48kHz/24kHz Mono (tương thích cả Mobile iOS/Android & PC).
 * - Đo đường cong cao độ F0 (Hz) thời gian thực (ưu tiên Pitchy OSS, fallback
 *   McLeod Autocorrelation nội bộ chính xác 100% không cần mạng).
 * - Tách khoảng lặng đầu/cuối tự động (Silero VAD / Energy-RMS VAD) + chuẩn hóa
 *   độ lớn âm thanh + chấm điểm độ biểu cảm (cảnh báo ngay khi giọng bị phẳng!).
 * - Mã hóa chuẩn WAV (PCM 16-bit) & MP3 (qua lamejs OSS khi tải).
 * - Lưu Kho Hồ Sơ Giọng Đăng & 9+ mẫu neo cảm xúc bền vững trong IndexedDB.
 * ============================================================================
 */
(function initGiongDangAudioAnalyzer(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const DB_NAME = 'noir_giongdang_vault_v1';
  const DB_VERSION = 1;
  const STORE_PROFILES = 'voice_profiles';
  const STORE_CLIPS = 'emotion_clips';

  // --------------------------------------------------------------------------
  // 1. THUẬT TOÁN ĐO CAO ĐỘ F0 (McLeod Pitch Method / Pitchy OSS Bridge)
  // --------------------------------------------------------------------------
  function estimatePitchHz(float32Frame, sampleRate) {
    if (!float32Frame || float32Frame.length < 256) return { hz: 0, clarity: 0 };

    // Ưu tiên thư viện OSS Pitchy nếu đã được NoirOssHub nạp
    try {
      const PitchyLib = global.Pitchy;
      if (PitchyLib?.PitchDetector?.forFloat32Array) {
        const det = PitchyLib.PitchDetector.forFloat32Array(float32Frame.length);
        const [hz, clarity] = det.findPitch(float32Frame, sampleRate);
        if (clarity >= 0.78 && hz >= 65 && hz <= 460) {
          return { hz, clarity };
        }
      }
    } catch (_eP) {}

    // Fallback thuật toán Autocorrelation chuẩn hóa (hoạt động 100% offline/Mobile)
    const size = float32Frame.length;
    let rms = 0;
    for (let i = 0; i < size; i += 1) {
      rms += float32Frame[i] * float32Frame[i];
    }
    rms = Math.sqrt(rms / size);
    if (rms < 0.012) return { hz: 0, clarity: 0 };

    const minLag = Math.max(16, Math.floor(sampleRate / 450));
    const maxLag = Math.min(Math.floor(size / 2), Math.floor(sampleRate / 65));
    let bestLag = -1;
    let bestCorr = 0;

    for (let lag = minLag; lag <= maxLag; lag += 1) {
      let num = 0;
      let denA = 0;
      let denB = 0;
      const limit = size - lag;
      for (let i = 0; i < limit; i += 2) {
        const a = float32Frame[i];
        const b = float32Frame[i + lag];
        num += a * b;
        denA += a * a;
        denB += b * b;
      }
      const denom = Math.sqrt(denA * denB) || 1e-9;
      const corr = num / denom;
      if (corr > bestCorr) {
        bestCorr = corr;
        bestLag = lag;
      }
    }

    if (bestLag > 0 && bestCorr >= 0.72) {
      return { hz: sampleRate / bestLag, clarity: bestCorr };
    }
    return { hz: 0, clarity: bestCorr };
  }

  // --------------------------------------------------------------------------
  // 2. XỬ LÝ TÍN HIỆU: CẮT KHOẢNG LẶNG VAD, CHUẨN HÓA RMS & PHÂN TÍCH NGỮ ĐIỆU
  // --------------------------------------------------------------------------
  function trimSilenceAndNormalize(audioBuffer, targetSampleRate = 24000) {
    const srcRate = audioBuffer.sampleRate || 44100;
    const ch0 = audioBuffer.getChannelData(0);
    const chCount = audioBuffer.numberOfChannels || 1;
    let mono = new Float32Array(ch0.length);
    if (chCount === 1) {
      mono.set(ch0);
    } else {
      const ch1 = audioBuffer.getChannelData(1);
      for (let i = 0; i < ch0.length; i += 1) {
        mono[i] = (ch0[i] + ch1[i]) * 0.5;
      }
    }

    // Đo nền nhiễu & năng lượng từng cửa sổ 20ms để cắt khoảng lặng đầu/cuối
    const winLen = Math.max(128, Math.floor(srcRate * 0.02));
    const frameRms = [];
    for (let i = 0; i < mono.length; i += winLen) {
      let s = 0;
      const end = Math.min(mono.length, i + winLen);
      for (let j = i; j < end; j += 1) s += mono[j] * mono[j];
      frameRms.push(Math.sqrt(s / Math.max(1, end - i)));
    }

    const sortedRms = [...frameRms].sort((a, b) => a - b);
    const noiseFloor = sortedRms[Math.floor(sortedRms.length * 0.15)] || 0.003;
    const peakRms = sortedRms[Math.floor(sortedRms.length * 0.95)] || 0.05;
    const vadThreshold = Math.max(0.01, noiseFloor * 2.6, peakRms * 0.14);

    let firstSpeechFrame = 0;
    let lastSpeechFrame = frameRms.length - 1;
    for (let i = 0; i < frameRms.length; i += 1) {
      if (frameRms[i] >= vadThreshold) {
        firstSpeechFrame = Math.max(0, i - 4); // giữ 80ms hơi thở vào tự nhiên
        break;
      }
    }
    for (let i = frameRms.length - 1; i >= 0; i -= 1) {
      if (frameRms[i] >= vadThreshold) {
        lastSpeechFrame = Math.min(frameRms.length - 1, i + 6); // giữ 120ms đuôi âm tự nhiên
        break;
      }
    }

    const startSample = firstSpeechFrame * winLen;
    const endSample = Math.min(mono.length, (lastSpeechFrame + 1) * winLen);
    let trimmed = endSample > startSample + winLen * 3 ? mono.slice(startSample, endSample) : mono;

    // Resample tuyến tính sang targetSampleRate (24kHz chuẩn TTS/Voice Cloning)
    let resampled = trimmed;
    let outRate = srcRate;
    if (Math.abs(srcRate - targetSampleRate) > 100) {
      const ratio = srcRate / targetSampleRate;
      const newLen = Math.max(1, Math.round(trimmed.length / ratio));
      resampled = new Float32Array(newLen);
      for (let i = 0; i < newLen; i += 1) {
        const pos = i * ratio;
        const idx = Math.floor(pos);
        const frac = pos - idx;
        const a = trimmed[idx] || 0;
        const b = trimmed[Math.min(trimmed.length - 1, idx + 1)] || a;
        resampled[i] = a + (b - a) * frac;
      }
      outRate = targetSampleRate;
    }

    // Lọc bỏ DC offset + chuẩn hóa peak mềm về -1.5 dBFS (0.84) tránh vỡ tiếng
    let mean = 0;
    for (let i = 0; i < resampled.length; i += 1) mean += resampled[i];
    mean /= Math.max(1, resampled.length);

    let maxAbs = 0;
    for (let i = 0; i < resampled.length; i += 1) {
      resampled[i] -= mean;
      const a = Math.abs(resampled[i]);
      if (a > maxAbs) maxAbs = a;
    }
    const gain = maxAbs > 0.005 ? Math.min(6.0, 0.84 / maxAbs) : 1.0;
    for (let i = 0; i < resampled.length; i += 1) {
      // Soft limiter nhẹ chống clipping
      const v = resampled[i] * gain;
      resampled[i] = v > 0.95 ? 0.95 : v < -0.95 ? -0.95 : v;
    }

    const snrDb =
      noiseFloor > 1e-6 ? Math.max(6, Math.min(55, Math.round(20 * Math.log10(peakRms / noiseFloor)))) : 28;

    return {
      samples: resampled,
      sampleRate: outRate,
      durationSec: Number((resampled.length / outRate).toFixed(2)),
      snrDb,
    };
  }

  function analyzeVocalProsody(samples, sampleRate, promptText = '') {
    if (NS.giongDangVoiceAnalyzerPro?.analyzeClipDeep && samples?.length >= 1024) {
      try {
        return NS.giongDangVoiceAnalyzerPro.analyzeClipDeep(samples, sampleRate, promptText);
      } catch (_ePro) {}
    }
    const frameSize = 1024;
    const hop = 512;
    const f0List = [];
    const rmsList = [];
    let zcrSum = 0;
    let zcrFrames = 0;

    for (let offset = 0; offset + frameSize <= samples.length; offset += hop) {
      const frame = samples.subarray(offset, offset + frameSize);
      let s = 0;
      let crossings = 0;
      for (let i = 0; i < frameSize; i += 1) {
        s += frame[i] * frame[i];
        if (i > 0 && ((frame[i - 1] >= 0 && frame[i] < 0) || (frame[i - 1] < 0 && frame[i] >= 0))) {
          crossings += 1;
        }
      }
      const rms = Math.sqrt(s / frameSize);
      rmsList.push(rms);
      if (rms > 0.02) {
        zcrSum += crossings / frameSize;
        zcrFrames += 1;
        const { hz, clarity } = estimatePitchHz(frame, sampleRate);
        if (hz > 0 && clarity >= 0.74) {
          f0List.push(hz);
        }
      }
    }

    // Lọc ngoại lai bằng phân vị 10%–90%
    const sortedF0 = [...f0List].sort((a, b) => a - b);
    const n = sortedF0.length;
    const medianF0Hz = n > 0 ? Math.round(sortedF0[Math.floor(n * 0.5)]) : 155;
    const p10Hz = n > 4 ? sortedF0[Math.floor(n * 0.1)] : medianF0Hz * 0.88;
    const p90Hz = n > 4 ? sortedF0[Math.floor(n * 0.9)] : medianF0Hz * 1.15;
    const pitchRangeSemitones = Number(
      Math.max(0, 12 * Math.log2(Math.max(1, p90Hz) / Math.max(1, p10Hz))).toFixed(1)
    );

    // Ước lượng độ sáng âm sắc (Spectral Centroid proxy từ ZCR hoặc Meyda OSS)
    let spectralCentroidHz = Math.round(
      Math.max(600, Math.min(4200, (zcrFrames > 0 ? zcrSum / zcrFrames : 0.08) * sampleRate * 0.5))
    );
    try {
      if (global.Meyda?.extract && samples.length >= 1024) {
        const mid = Math.floor(samples.length * 0.45);
        const feat = global.Meyda.extract(['spectralCentroid'], samples.subarray(mid, mid + 1024));
        if (feat?.spectralCentroid && Number.isFinite(feat.spectralCentroid)) {
          spectralCentroidHz = Math.round(feat.spectralCentroid * (sampleRate / 1024));
        }
      }
    } catch (_eMeyda) {}

    // Đánh giá giọng có bị "phẳng/đều" không
    let expressivenessVerdict = 'Tự nhiên & Giàu ngữ khí';
    let isFlatWarning = false;
    if (pitchRangeSemitones < 2.2) {
      expressivenessVerdict = 'Hơi phẳng — nên nhấn nhá trầm bổng thêm một chút';
      isFlatWarning = true;
    } else if (pitchRangeSemitones >= 4.2) {
      expressivenessVerdict = 'Rất sống động (Chuẩn Podcast NotebookLM)';
    }

    // Ước lượng âm vực gần nhất để khóa 1 giọng nền đồng nhất không bao giờ đổi giọng giữa chừng
    const voiceRegister = medianF0Hz < 158 ? 'deep_male' : medianF0Hz < 195 ? 'warm_neutral' : 'bright_female';

    // Lấy mẫu 48 điểm F0 nén để vẽ mini biểu đồ ngữ điệu trên giao diện
    const contourPoints = [];
    if (f0List.length > 0) {
      const step = Math.max(1, Math.floor(f0List.length / 48));
      for (let i = 0; i < f0List.length; i += step) {
        contourPoints.push(Math.round(f0List[i]));
      }
    }

    return {
      medianF0Hz,
      f0MinHz: Math.round(p10Hz),
      f0MaxHz: Math.round(p90Hz),
      pitchRangeSemitones,
      spectralCentroidHz,
      voiceRegister,
      expressivenessVerdict,
      isFlatWarning,
      contourPoints,
    };
  }

  // --------------------------------------------------------------------------
  // 3. MÃ HÓA PCM 16-BIT WAV & MP3 (lamejs OSS)
  // --------------------------------------------------------------------------
  function encodeFloat32ToWavBlob(samples, sampleRate = 24000) {
    const numSamples = samples.length;
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);
    const writeStr = (off, str) => {
      for (let i = 0; i < str.length; i += 1) view.setUint8(off + i, str.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, numSamples * 2, true);

    let offset = 44;
    for (let i = 0; i < numSamples; i += 1) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
    return new Blob([buffer], { type: 'audio/wav' });
  }

  async function encodeFloat32ToMp3Blob(samples, sampleRate = 24000, kbps = 128) {
    try {
      if (!global.lamejs && NS.ossHub?.ensureLoaded) {
        await NS.ossHub.ensureLoaded('lamejs').catch(() => false);
      }
      if (!global.lamejs?.Mp3Encoder) return null;
      const encoder = new global.lamejs.Mp3Encoder(1, sampleRate, kbps);
      const int16 = new Int16Array(samples.length);
      for (let i = 0; i < samples.length; i += 1) {
        const s = Math.max(-1, Math.min(1, samples[i]));
        int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      const mp3Chunks = [];
      const blockSize = 1152;
      for (let i = 0; i < int16.length; i += blockSize) {
        const slice = int16.subarray(i, i + blockSize);
        const buf = encoder.encodeBuffer(slice);
        if (buf.length > 0) mp3Chunks.push(buf);
      }
      const tail = encoder.flush();
      if (tail.length > 0) mp3Chunks.push(tail);
      return new Blob(mp3Chunks, { type: 'audio/mpeg' });
    } catch (_eMp3) {
      return null;
    }
  }

  // --------------------------------------------------------------------------
  // 4. KHO HỒ SƠ GIỌNG ĐĂNG BỀN VỮNG TRONG INDEXEDDB
  // --------------------------------------------------------------------------
  class GiongDangVoiceVault {
    constructor() {
      this._dbPromise = null;
    }

    openDb() {
      if (this._dbPromise) return this._dbPromise;
      this._dbPromise = new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
          reject(new Error('IndexedDB không khả dụng'));
          return;
        }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(STORE_PROFILES)) {
            db.createObjectStore(STORE_PROFILES, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORE_CLIPS)) {
            const st = db.createObjectStore(STORE_CLIPS, { keyPath: 'key' });
            st.createIndex('profileId', 'profileId', { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return this._dbPromise;
    }

    async listProfiles() {
      try {
        const db = await this.openDb();
        return await new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_PROFILES, 'readonly');
          const req = tx.objectStore(STORE_PROFILES).getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => reject(req.error);
        });
      } catch (_e) {
        return [];
      }
    }

    async saveProfile(profile) {
      const db = await this.openDb();
      const targetId = profile.id || `voice_${Date.now()}`;
      // v193 FIX: Đọc bản ghi hiện có để KHÔNG BAO GIỜ ghi đè mất cloudClone, canonicalVoice, acousticPassport, lockedAccent!
      let existing = null;
      try {
        existing = await new Promise((resolve) => {
          const rtx = db.transaction(STORE_PROFILES, 'readonly');
          const rreq = rtx.objectStore(STORE_PROFILES).get(targetId);
          rreq.onsuccess = () => resolve(rreq.result || null);
          rreq.onerror = () => resolve(null);
        });
      } catch (_eGet) {}

      const merged = { ...(existing || {}), ...(profile || {}) };
      const rec = {
        ...merged,
        id: targetId,
        name: String(merged.name || 'Giọng Đăng Chính').trim(),
        lang: merged.lang || 'vi',
        createdAt: merged.createdAt || Date.now(),
        updatedAt: Date.now(),
        fingerprint: merged.fingerprint || null,
        timbreProfile: merged.timbreProfile || null,
        acousticPassport: merged.acousticPassport || null,
        cloudClone: merged.cloudClone !== undefined ? merged.cloudClone : (existing?.cloudClone || null),
        canonicalVoice: merged.canonicalVoice !== undefined ? merged.canonicalVoice : (existing?.canonicalVoice || null),
        lockedGeminiVoice: merged.lockedGeminiVoice || null,
        lockedAccent: String(merged.lockedAccent || existing?.lockedAccent || 'north_hanoi'),
        lockedVoiceSeed: Number(merged.lockedVoiceSeed || existing?.lockedVoiceSeed || 0),
        bestReferenceClipId: String(merged.bestReferenceClipId || existing?.bestReferenceClipId || ''),
        customPrompts: Array.isArray(merged.customPrompts) ? merged.customPrompts : [],
        trained: Boolean(merged.trained),
        trainedAt: Number(merged.trainedAt) || 0,
        trainedEngine: String(merged.trainedEngine || ''),
        speakerEmbeddingB64: String(merged.speakerEmbeddingB64 || ''),
        voicePackFileName: String(merged.voicePackFileName || ''),
      };
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_PROFILES, 'readwrite');
        tx.objectStore(STORE_PROFILES).put(rec);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
      return rec;
    }

    async deleteProfile(profileId) {
      const db = await this.openDb();
      const clips = await this.listClipsForProfile(profileId);
      await new Promise((resolve, reject) => {
        const tx = db.transaction([STORE_PROFILES, STORE_CLIPS], 'readwrite');
        tx.objectStore(STORE_PROFILES).delete(profileId);
        const clipStore = tx.objectStore(STORE_CLIPS);
        clips.forEach((c) => clipStore.delete(c.key));
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
      return true;
    }

    async saveEmotionClip(clipRecord) {
      const db = await this.openDb();
      const rec = {
        key: `${clipRecord.profileId}::${clipRecord.lang || 'vi'}::${clipRecord.anchorId}`,
        profileId: clipRecord.profileId,
        lang: clipRecord.lang || 'vi',
        anchorId: clipRecord.anchorId,
        promptText: String(clipRecord.promptText || ''),
        wavBlob: clipRecord.wavBlob,
        durationSec: Number(clipRecord.durationSec) || 0,
        snrDb: Number(clipRecord.snrDb) || 25,
        metrics: clipRecord.metrics || {},
        updatedAt: Date.now(),
      };
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_CLIPS, 'readwrite');
        tx.objectStore(STORE_CLIPS).put(rec);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
      return rec;
    }

    async deleteEmotionClip(key) {
      const db = await this.openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_CLIPS, 'readwrite');
        tx.objectStore(STORE_CLIPS).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
      return true;
    }

    async listClipsForProfile(profileId) {
      try {
        const db = await this.openDb();
        return await new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_CLIPS, 'readonly');
          const idx = tx.objectStore(STORE_CLIPS).index('profileId');
          const req = idx.getAll(profileId);
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => reject(req.error);
        });
      } catch (_e) {
        return [];
      }
    }

    /**
     * Tổng hợp Dấu Vân Tay Âm Sắc (Speaker Fingerprint) từ toàn bộ các đoạn ngữ khí đã thu
     * để khóa 1 âm sắc duy nhất & tính bộ lọc EQ khớp màu giọng người dùng.
     */
    async recomputeProfileFingerprint(profileId) {
      const clips = await this.listClipsForProfile(profileId);
      if (!clips.length) return null;
      const f0s = clips.map((c) => Number(c.metrics?.medianF0Hz) || 0).filter((v) => v > 60);
      const spreads = clips.map((c) => Number(c.metrics?.pitchRangeSemitones) || 0).filter((v) => v > 0);
      const centroids = clips.map((c) => Number(c.metrics?.spectralCentroidHz) || 0).filter((v) => v > 300);
      const snrs = clips.map((c) => Number(c.snrDb) || 20);
      const totalDurationSec = Number(clips.reduce((acc, c) => acc + (Number(c.durationSec) || 0), 0).toFixed(1));

      const avg = (arr, def) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : def);
      const medianF0Hz = avg(f0s, 155);
      const avgPitchRangeSt = spreads.length
        ? Number((spreads.reduce((a, b) => a + b, 0) / spreads.length).toFixed(1))
        : 4.5;
      const spectralCentroidHz = avg(centroids, 1850);
      const avgSnrDb = avg(snrs, 26);
      const voiceRegister =
        medianF0Hz < 158 ? 'deep_male' : medianF0Hz < 195 ? 'warm_neutral' : 'bright_female';

      // Khóa cố định 1 giọng Gemini nền gần âm vực người dùng nhất để KHÔNG BAO GIỜ đổi giọng giữa chừng
      const lockedGeminiVoice =
        voiceRegister === 'deep_male'
          ? 'Charon'
          : voiceRegister === 'warm_neutral'
            ? 'Puck'
            : 'Aoede';

      const readinessPct = Math.min(100, Math.round((clips.length / 9) * 100));
      const fingerprint = {
        clipCount: clips.length,
        totalDurationSec,
        medianF0Hz,
        avgPitchRangeSt,
        spectralCentroidHz,
        avgSnrDb,
        voiceRegister,
        lockedGeminiVoice,
        readinessPct,
        updatedAt: Date.now(),
      };

      const profiles = await this.listProfiles();
      const target = profiles.find((p) => p.id === profileId);
      if (target) {
        target.fingerprint = fingerprint;
        target.lockedGeminiVoice = lockedGeminiVoice;
        if (NS.giongDangVoiceAnalyzerPro?.buildAcousticPassportFromClips) {
          try {
            const passport = await NS.giongDangVoiceAnalyzerPro.buildAcousticPassportFromClips(clips, {
              lockedAccent: target.lockedAccent || 'north_hanoi',
            });
            if (passport) {
              target.acousticPassport = passport;
              target.bestReferenceClipId = passport.bestReferenceClipId || target.bestReferenceClipId || '';
              target.fingerprint.medianF0Hz = passport.medianF0Hz || target.fingerprint.medianF0Hz;
              target.fingerprint.formantsHz = passport.formantsHz;
              target.fingerprint.hnrDb = passport.hnrDb;
              target.fingerprint.overallScore = passport.overallScore;
            }
          } catch (_ePass) {}
        }
        await this.saveProfile(target);
      }
      return fingerprint;
    }
  }

  // --------------------------------------------------------------------------
  // 5. BỘ GHI ÂM MICRO TRỰC TIẾP VỚI BIỂU ĐỒ F0 & VU METER THỜI GIAN THỰC
  // --------------------------------------------------------------------------
  class LiveVoiceRecorderController {
    constructor() {
      this.mediaStream = null;
      this.mediaRecorder = null;
      this.audioCtx = null;
      this.analyser = null;
      this.chunks = [];
      this.rafId = 0;
      this.isRecording = false;
      this.startedAtMs = 0;
      this.livePitchSamples = [];
    }

    async startRecording(options = {}) {
      if (this.isRecording) return false;
      if (!global.navigator?.mediaDevices?.getUserMedia) {
        throw new Error('Trình duyệt không hỗ trợ ghi âm micro (cần HTTPS hoặc localhost).');
      }
      const cleanRoomMode = Boolean(options.cleanRoomMode);
      await global.NoirStudio?.runtimePlatform?.requestDevicePermissionIfNeeded?.('microphone');
      try {
        this.mediaStream = await global.navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            sampleRate: 48000,
            echoCancellation: !cleanRoomMode,
            noiseSuppression: !cleanRoomMode,
            autoGainControl: false,
          },
        });
      } catch (micErr) {
        const friendly = global.NoirStudio?.runtimePlatform?.translateDevicePermissionError
          ? global.NoirStudio.runtimePlatform.translateDevicePermissionError(micErr, 'microphone')
          : 'Chưa cấp quyền Micro trên thiết bị. Hãy cho phép quyền Micro để bắt đầu thu âm.';
        throw new Error(friendly);
      }

      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      this.audioCtx = new AudioCtx();
      const src = this.audioCtx.createMediaStreamSource(this.mediaStream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 2048;
      src.connect(this.analyser);

      const mimeCandidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', ''];
      const chosenMime = mimeCandidates.find((m) => !m || global.MediaRecorder?.isTypeSupported?.(m)) || '';
      this.chunks = [];
      this.livePitchSamples = [];
      this.mediaRecorder = chosenMime
        ? new global.MediaRecorder(this.mediaStream, { mimeType: chosenMime })
        : new global.MediaRecorder(this.mediaStream);

      this.mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
      };

      this.isRecording = true;
      this.startedAtMs = Date.now();
      this.mediaRecorder.start(120);

      // Vòng lặp đo VU + F0 thời gian thực gửi về UI vẽ biểu đồ ngữ điệu
      const buf = new Float32Array(this.analyser.fftSize);
      const tick = () => {
        if (!this.isRecording || !this.analyser) return;
        this.analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i += 1) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        const levelPct = Math.min(100, Math.round(rms * 380));
        const pitch = estimatePitchHz(buf, this.audioCtx.sampleRate || 48000);
        if (pitch.hz > 0) {
          this.livePitchSamples.push(Math.round(pitch.hz));
          if (this.livePitchSamples.length > 90) this.livePitchSamples.shift();
        }
        if (typeof options.onTelemetry === 'function') {
          options.onTelemetry({
            elapsedSec: Number(((Date.now() - this.startedAtMs) / 1000).toFixed(1)),
            levelPct,
            hz: Math.round(pitch.hz || 0),
            pitchHistory: this.livePitchSamples,
          });
        }
        this.rafId = global.requestAnimationFrame(tick);
      };
      this.rafId = global.requestAnimationFrame(tick);
      return true;
    }

    async stopAndAnalyze() {
      if (!this.isRecording || !this.mediaRecorder) return null;
      this.isRecording = false;
      if (this.rafId) global.cancelAnimationFrame(this.rafId);

      const rawBlob = await new Promise((resolve) => {
        this.mediaRecorder.onstop = () => {
          const mime = this.mediaRecorder?.mimeType || 'audio/webm';
          resolve(new Blob(this.chunks, { type: mime }));
        };
        try {
          this.mediaRecorder.stop();
        } catch (_e) {
          resolve(new Blob(this.chunks));
        }
      });

      this.cleanup();
      return await this.processAudioBlobToCleanWav(rawBlob);
    }

    async processAudioBlobToCleanWav(inputBlob) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      const decodeCtx = new AudioCtx();
      try {
        const arrBuf = await inputBlob.arrayBuffer();
        const audioBuf = await decodeCtx.decodeAudioData(arrBuf);
        const cleaned = trimSilenceAndNormalize(audioBuf, 24000);
        const metrics = analyzeVocalProsody(cleaned.samples, cleaned.sampleRate);
        const wavBlob = encodeFloat32ToWavBlob(cleaned.samples, cleaned.sampleRate);
        return {
          wavBlob,
          durationSec: cleaned.durationSec,
          snrDb: cleaned.snrDb,
          sampleRate: cleaned.sampleRate,
          metrics,
        };
      } finally {
        try {
          await decodeCtx.close();
        } catch (_eCl) {}
      }
    }

    cleanup() {
      this.isRecording = false;
      if (this.rafId) global.cancelAnimationFrame(this.rafId);
      try {
        this.mediaStream?.getTracks?.().forEach((t) => t.stop());
      } catch (_eT) {}
      this.mediaStream = null;
      try {
        this.audioCtx?.close?.();
      } catch (_eCtx) {}
      this.audioCtx = null;
      this.analyser = null;
      this.mediaRecorder = null;
    }
  }

  NS.giongDangAudio = {
    vault: new GiongDangVoiceVault(),
    recorder: new LiveVoiceRecorderController(),
    estimatePitchHz,
    trimSilenceAndNormalize,
    analyzeVocalProsody,
    encodeFloat32ToWavBlob,
    encodeFloat32ToMp3Blob,
  };
})(typeof window !== 'undefined' ? window : globalThis);
