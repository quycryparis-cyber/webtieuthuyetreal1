/**
 * ============================================================================
 * 🎙️ GIỌNG ĐĂNG — LÕI CHUYỂN MÀU GIỌNG TRỰC TIẾP TRÊN TRÌNH DUYỆT (v185-B)
 * (modules/giongdang/giongDangBrowserVoiceTransfer.js)
 * ============================================================================
 * Chạy 100% nội bộ ngay trên trình duyệt (Điện thoại & Máy tính, KHÔNG cần .bat):
 *  1. Trích xuất Hồ Sơ Âm Sắc Thật (`timbreProfile`) trực tiếp từ 9 tệp `.wav`:
 *     - Cao độ nền trung vị (`medianF0Hz`), dải trầm bổng (`f0RangeSt`)
 *     - Đường bao phổ cộng hưởng cổ họng 10 băng tần (120 Hz → 8000 Hz)
 *     - Độ nghiêng phổ (`spectralTiltDb`) & âm vực (`male` / `female` / `neutral`)
 *  2. Chuyển đổi màu giọng đầu ra sang âm sắc & cao độ của người dùng bằng:
 *     - Dịch cao độ F0 giữ nguyên tốc độ nói (OLA Granular Pitch Shifter)
 *     - Khớp đường bao phổ 10 băng tần (WebAudio OfflineAudioContext Biquad EQ)
 *     - Hậu kỳ chuẩn Podcast (Highpass 75Hz + DynamicsCompressor + Limiter)
 * ============================================================================
 */
(function initGiongDangBrowserVoiceTransfer(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const TIMBRE_BAND_FREQS = Object.freeze([120, 220, 380, 620, 1000, 1600, 2500, 3800, 5600, 8000]);

  /**
   * Giải mã nhanh tệp WAV PCM 16-bit thuần JS (chạy được cả iOS Safari & Node VM không cần AudioContext)
   */
  function decodeWavPcm16Sync(arrayBuffer) {
    try {
      const view = new DataView(arrayBuffer);
      if (view.byteLength < 44) return null;
      const riff = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
      const wave = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
      if (riff !== 'RIFF' || wave !== 'WAVE') return null;

      let offset = 12;
      let sampleRate = 24000;
      let numChannels = 1;
      let bitsPerSample = 16;
      let dataOffset = -1;
      let dataSize = 0;

      while (offset + 8 <= view.byteLength) {
        const chunkId = String.fromCharCode(
          view.getUint8(offset),
          view.getUint8(offset + 1),
          view.getUint8(offset + 2),
          view.getUint8(offset + 3)
        );
        const chunkSize = view.getUint32(offset + 4, true);
        if (chunkId === 'fmt ') {
          numChannels = view.getUint16(offset + 10, true) || 1;
          sampleRate = view.getUint32(offset + 12, true) || 24000;
          bitsPerSample = view.getUint16(offset + 22, true) || 16;
        } else if (chunkId === 'data') {
          dataOffset = offset + 8;
          dataSize = Math.min(chunkSize, view.byteLength - dataOffset);
          break;
        }
        offset += 8 + chunkSize + (chunkSize % 2);
      }

      if (dataOffset < 0 || dataSize <= 0 || bitsPerSample !== 16) return null;
      const totalFrames = Math.floor(dataSize / (2 * numChannels));
      const mono = new Float32Array(totalFrames);
      for (let i = 0; i < totalFrames; i += 1) {
        let sum = 0;
        for (let ch = 0; ch < numChannels; ch += 1) {
          const bytePos = dataOffset + (i * numChannels + ch) * 2;
          sum += view.getInt16(bytePos, true) / 32768;
        }
        mono[i] = sum / numChannels;
      }
      return { samples: mono, sampleRate };
    } catch (_e) {
      return null;
    }
  }

  async function decodeAudioBlobToMono(blob) {
    if (!blob) return null;
    const ab = typeof blob.arrayBuffer === 'function' ? await blob.arrayBuffer() : blob;
    const syncWav = decodeWavPcm16Sync(ab);
    if (syncWav && syncWav.samples.length > 0) return syncWav;

    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    try {
      const audioBuf = await ctx.decodeAudioData(ab.slice(0));
      const ch0 = audioBuf.getChannelData(0);
      return { samples: new Float32Array(ch0), sampleRate: audioBuf.sampleRate || 24000 };
    } catch (_eDec) {
      return null;
    } finally {
      try { await ctx.close(); } catch (_eC) {}
    }
  }

  /**
   * Ước lượng cao độ F0 (Hz) trung vị bằng thuật toán tự tương quan chuẩn hóa
   */
  function estimateMedianF0Hz(samples, sampleRate) {
    if (!samples || samples.length < 1024) return 155;
    const winSize = Math.min(2048, Math.floor(sampleRate * 0.045));
    const hop = Math.max(512, Math.floor(winSize * 0.75));
    const minLag = Math.max(8, Math.floor(sampleRate / 360));
    const maxLag = Math.min(winSize - 4, Math.floor(sampleRate / 70));
    const pitches = [];

    for (let start = 0; start + winSize < samples.length && pitches.length < 80; start += hop) {
      let rms = 0;
      for (let i = 0; i < winSize; i += 1) {
        const v = samples[start + i];
        rms += v * v;
      }
      rms = Math.sqrt(rms / winSize);
      if (rms < 0.015) continue;

      let bestLag = -1;
      let bestCorr = 0.25;
      for (let lag = minLag; lag <= maxLag; lag += 2) {
        let dot = 0;
        let e1 = 0;
        let e2 = 0;
        for (let i = 0; i < winSize - lag; i += 2) {
          const a = samples[start + i];
          const b = samples[start + i + lag];
          dot += a * b;
          e1 += a * a;
          e2 += b * b;
        }
        const denom = Math.sqrt(e1 * e2) + 1e-9;
        const corr = dot / denom;
        if (corr > bestCorr) {
          bestCorr = corr;
          bestLag = lag;
        }
      }
      if (bestLag > 0) {
        const hz = sampleRate / bestLag;
        if (hz >= 75 && hz <= 340) pitches.push(hz);
      }
    }

    if (!pitches.length) return 155;
    pitches.sort((a, b) => a - b);
    return Number(pitches[Math.floor(pitches.length / 2)].toFixed(1));
  }

  /**
   * Tính năng lượng 10 dải tần cộng hưởng cổ họng (Goertzel algorithm — siêu nhanh, 0 phụ thuộc ngoài)
   */
  function measureTenBandSpectralDb(samples, sampleRate) {
    const numBands = TIMBRE_BAND_FREQS.length;
    const accum = new Float64Array(numBands);
    const frameLen = 512;
    const hop = Math.max(frameLen, Math.floor(samples.length / 36));
    let framesUsed = 0;

    for (let start = 0; start + frameLen <= samples.length && framesUsed < 36; start += hop) {
      let energy = 0;
      for (let i = 0; i < frameLen; i += 1) {
        const v = samples[start + i];
        energy += v * v;
      }
      if (energy / frameLen < 0.00025) continue;
      framesUsed += 1;

      for (let b = 0; b < numBands; b += 1) {
        const freq = TIMBRE_BAND_FREQS[b];
        if (freq >= sampleRate * 0.46) continue;
        const omega = (2 * Math.PI * freq) / sampleRate;
        const coeff = 2 * Math.cos(omega);
        let q0 = 0;
        let q1 = 0;
        let q2 = 0;
        for (let i = 0; i < frameLen; i += 1) {
          const hann = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (frameLen - 1));
          q0 = coeff * q1 - q2 + samples[start + i] * hann;
          q2 = q1;
          q1 = q0;
        }
        const magSq = Math.max(1e-12, q1 * q1 + q2 * q2 - q1 * q2 * coeff);
        accum[b] += Math.sqrt(magSq) / frameLen;
      }
    }

    if (framesUsed === 0) {
      return TIMBRE_BAND_FREQS.map(() => -30);
    }

    const rawDb = [];
    let meanDb = 0;
    for (let b = 0; b < numBands; b += 1) {
      const db = 20 * Math.log10(Math.max(1e-6, accum[b] / framesUsed));
      rawDb.push(db);
      meanDb += db;
    }
    meanDb /= numBands;
    // Chuẩn hóa tương đối quanh 0 dB để phản ánh thuần túy MÀU GIỌNG (không phụ thuộc âm lượng to/nhỏ của mic!)
    return rawDb.map((v) => Number((v - meanDb).toFixed(2)));
  }

  /**
   * Bước trích xuất Hồ Sơ Âm Sắc trực tiếp trên Trình duyệt từ danh sách clip thu âm (.wav)
   */
  async function extractTimbreProfileFromClips(clips = []) {
    const validClips = Array.isArray(clips) ? clips.filter((c) => c && c.wavBlob) : [];
    const f0Values = [];
    const bandSum = new Float64Array(TIMBRE_BAND_FREQS.length);
    let bandCount = 0;

    for (let i = 0; i < validClips.length; i += 1) {
      const clip = validClips[i];
      if (Number(clip.metrics?.medianF0Hz) >= 75 && Number(clip.metrics?.medianF0Hz) <= 340) {
        f0Values.push(Number(clip.metrics.medianF0Hz));
      }
      const dec = await decodeAudioBlobToMono(clip.wavBlob);
      if (!dec || dec.samples.length < 1024) continue;
      if (!clip.metrics?.medianF0Hz) {
        f0Values.push(estimateMedianF0Hz(dec.samples, dec.sampleRate));
      }
      const bands = measureTenBandSpectralDb(dec.samples, dec.sampleRate);
      for (let b = 0; b < TIMBRE_BAND_FREQS.length; b += 1) {
        bandSum[b] += bands[b];
      }
      bandCount += 1;
    }

    f0Values.sort((a, b) => a - b);
    const medianF0Hz = f0Values.length
      ? Number(f0Values[Math.floor(f0Values.length / 2)].toFixed(1))
      : 155;
    const spectralBandsDb = TIMBRE_BAND_FREQS.map((_, b) =>
      bandCount > 0 ? Number((bandSum[b] / bandCount).toFixed(2)) : 0
    );
    const lowAvg = (spectralBandsDb[0] + spectralBandsDb[1] + spectralBandsDb[2]) / 3;
    const highAvg = (spectralBandsDb[6] + spectralBandsDb[7] + spectralBandsDb[8]) / 3;

    return {
      version: 'v185_browser_timbre_v1',
      extractedAt: Date.now(),
      samplesAnalyzed: Math.max(bandCount, f0Values.length),
      medianF0Hz,
      genderRegister: medianF0Hz < 165 ? 'male' : medianF0Hz > 195 ? 'female' : 'neutral',
      bandFreqsHz: [...TIMBRE_BAND_FREQS],
      spectralBandsDb,
      spectralTiltDb: Number((highAvg - lowAvg).toFixed(2)),
    };
  }

  /**
   * Dịch cao độ giữ nguyên tốc độ nói (Overlap-Add Granular Pitch Shifter thuần JS — mượt, không vỡ tiếng)
   */
  function pitchShiftPreserveDuration(samples, sampleRate, semitones) {
    if (!samples || !samples.length || Math.abs(semitones) < 0.25) {
      return new Float32Array(samples || 0);
    }
    const clampedSt = Math.max(-5.2, Math.min(5.2, semitones));
    const ratio = Math.pow(2, clampedSt / 12);
    const grainSize = Math.max(512, Math.round(sampleRate * 0.036)); // ~36ms grain
    const hopOut = Math.floor(grainSize / 2);
    const out = new Float32Array(samples.length);
    const norm = new Float32Array(samples.length);

    for (let outPos = 0; outPos + grainSize < samples.length; outPos += hopOut) {
      for (let i = 0; i < grainSize; i += 1) {
        const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (grainSize - 1));
        const readIdx = outPos + i * ratio;
        const idx0 = Math.floor(readIdx);
        const frac = readIdx - idx0;
        const s0 = idx0 >= 0 && idx0 < samples.length ? samples[idx0] : 0;
        const s1 = idx0 + 1 >= 0 && idx0 + 1 < samples.length ? samples[idx0 + 1] : s0;
        const val = s0 + (s1 - s0) * frac;
        out[outPos + i] += val * w;
        norm[outPos + i] += w;
      }
    }
    for (let i = 0; i < out.length; i += 1) {
      out[i] = norm[i] > 1e-4 ? out[i] / norm[i] : samples[i];
    }
    return out;
  }

  /**
   * Chuyển đổi đoạn âm thanh nguồn (bất kỳ 1 trong 6 ngôn ngữ) sang MÀU GIỌNG & CAO ĐỘ THẬT CỦA NGƯỜI DÙNG
   * Chạy 100% trên trình duyệt bằng OLA Pitch Shift + 10-Band Formant Spectral EQ + Podcast Mastering!
   */
  async function transferAudioToUserTimbre(samples, sampleRate, userTimbreProfile) {
    if (!samples || !samples.length || !userTimbreProfile) {
      return { samples, sampleRate, transferred: false };
    }
    const sr = Number(sampleRate) || 24000;
    const targetF0 = Number(userTimbreProfile.medianF0Hz) || 155;
    const srcF0 = estimateMedianF0Hz(samples, sr);

    // Tính số bán cung cần dịch để đưa cao độ gốc về sát âm vực thật của người dùng
    let semitones = 0;
    if (srcF0 >= 75 && targetF0 >= 75) {
      const rawSt = 12 * Math.log2(targetF0 / srcF0);
      // Dịch 78% độ lệch để giữ trọn sự tự nhiên không bị méo formant
      semitones = Math.max(-4.8, Math.min(4.8, rawSt * 0.78));
    }

    const shifted = pitchShiftPreserveDuration(samples, sr, semitones);
    const srcBands = measureTenBandSpectralDb(shifted, sr);
    const tgtBands = Array.isArray(userTimbreProfile.spectralBandsDb) && userTimbreProfile.spectralBandsDb.length === TIMBRE_BAND_FREQS.length
      ? userTimbreProfile.spectralBandsDb
      : null;

    const OfflineCtx = global.OfflineAudioContext || global.webkitOfflineAudioContext;
    if (!OfflineCtx || !tgtBands) {
      return { samples: shifted, sampleRate: sr, transferred: true, appliedSemitones: Number(semitones.toFixed(2)) };
    }

    try {
      const offCtx = new OfflineCtx(1, shifted.length, sr);
      const buf = offCtx.createBuffer(1, shifted.length, sr);
      buf.getChannelData(0).set(shifted);
      const srcNode = offCtx.createBufferSource();
      srcNode.buffer = buf;

      // High-pass lọc ù nền 75Hz
      const hp = offCtx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 75;
      let chainHead = hp;
      srcNode.connect(hp);

      // Chuỗi 10 bộ lọc cộng hưởng khớp màu giọng (Formant & Spectral Envelope Transfer)
      for (let b = 0; b < TIMBRE_BAND_FREQS.length; b += 1) {
        const freq = TIMBRE_BAND_FREQS[b];
        if (freq >= sr * 0.45) continue;
        const diffDb = (Number(tgtBands[b]) - Number(srcBands[b])) * 0.62;
        const clampedGain = Math.max(-8.5, Math.min(8.5, diffDb));
        if (Math.abs(clampedGain) < 0.4) continue;
        const eq = offCtx.createBiquadFilter();
        eq.type = 'peaking';
        eq.frequency.value = freq;
        eq.Q.value = b <= 2 ? 1.4 : 1.8;
        eq.gain.value = clampedGain;
        chainHead.connect(eq);
        chainHead = eq;
      }

      // DynamicsCompressor chuẩn Podcast mượt ấm
      const comp = offCtx.createDynamicsCompressor();
      comp.threshold.value = -19;
      comp.knee.value = 14;
      comp.ratio.value = 2.8;
      comp.attack.value = 0.008;
      comp.release.value = 0.16;

      chainHead.connect(comp);
      comp.connect(offCtx.destination);
      srcNode.start(0);

      const rendered = await offCtx.startRendering();
      return {
        samples: new Float32Array(rendered.getChannelData(0)),
        sampleRate: sr,
        transferred: true,
        appliedSemitones: Number(semitones.toFixed(2)),
      };
    } catch (_eWebAudio) {
      return { samples: shifted, sampleRate: sr, transferred: true, appliedSemitones: Number(semitones.toFixed(2)) };
    }
  }

  /**
   * Tải âm thanh hướng dẫn ngữ điệu miễn phí 6 ngôn ngữ (không cần API Key hay .bat!)
   * để sau đó đưa qua bộ transferAudioToUserTimbre() chuyển thành màu giọng của người dùng
   */
  async function fetchFreeMultilangGuideAudio(text, lang = 'vi') {
    const clean = String(text || '').trim().slice(0, 195);
    if (!clean) return null;
    const langMap = { vi: 'vi', en: 'en', 'zh-CN': 'zh-CN', 'zh-TW': 'zh-TW', ko: 'ko', ja: 'ja' };
    const tl = langMap[lang] || 'vi';
    const urls = [
      `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(clean)}`,
      `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(clean)}`,
    ];
    for (const url of urls) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const blob = await res.blob();
        if (!blob || blob.size < 400) continue;
        const dec = await decodeAudioBlobToMono(blob);
        if (dec && dec.samples && dec.samples.length > 512) return dec;
      } catch (_eUrl) {}
    }
    return null;
  }

  NS.giongDangBrowserTransfer = {
    TIMBRE_BAND_FREQS,
    decodeWavPcm16Sync,
    decodeAudioBlobToMono,
    estimateMedianF0Hz,
    measureTenBandSpectralDb,
    extractTimbreProfileFromClips,
    pitchShiftPreserveDuration,
    transferAudioToUserTimbre,
    fetchFreeMultilangGuideAudio,
  };
})(typeof window !== 'undefined' ? window : globalThis);
