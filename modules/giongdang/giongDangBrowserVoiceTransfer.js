/**
 * ============================================================================
 * 🎙️ GIỌNG ĐĂNG — LÕI CHUYỂN MÀU GIỌNG TD-PSOLA SẠCH KHÔNG RÈ (v187)
 * (modules/giongdang/giongDangBrowserVoiceTransfer.js)
 * ============================================================================
 * Chạy 100% nội bộ ngay trên trình duyệt (Điện thoại & Máy tính, KHÔNG cần .bat):
 *  1. Trích xuất Hồ Sơ Âm Sắc Thật (`timbreProfile`) trực tiếp từ 9 tệp `.wav`.
 *  2. Nâng cấp v187: Thay hoàn toàn bộ OLA khung cố định 36ms (gây tiếng rè kim loại)
 *     bằng thuật toán Pitch-Synchronous TD-PSOLA (định vị đỉnh sóng chu kỳ thật T0,
 *     giữ nguyên phụ âm vô thanh sạch trong, triệt tiêu triệt để tiếng rè lọc lược!).
 *  3. Kết hợp mượt mà 10-Band Formant Spectral EQ + De-Harshing dịu tai; ưu tiên
 *     tuyệt đối máy chủ OSS cục bộ (VieNeu-TTS / OpenVoice v2 — 0 API Key), chỉ dùng
 *     Gemini TTS làm phương án dự phòng cuối cùng khi rời khỏi máy tính.
 * ============================================================================
 */
(function initGiongDangBrowserVoiceTransfer(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const TIMBRE_BAND_FREQS = Object.freeze([120, 220, 380, 620, 1000, 1600, 2500, 3800, 5600, 8000]);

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
    return rawDb.map((v) => Number((v - meanDb).toFixed(2)));
  }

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
      version: 'v186_browser_timbre_v2',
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
   * Ước lượng chu kỳ cơ bản T0 (tính theo số mẫu) tại vị trí `center` bằng tương quan tự động chuẩn hóa
   * có nội suy đỉnh parabol — phân biệt chính xác đoạn hữu thanh (voiced) và phụ âm vô thanh (unvoiced).
   */
  function estimateLocalPeriodSamples(samples, sampleRate, center) {
    const winLen = Math.min(1024, Math.max(384, Math.round(sampleRate * 0.03)));
    const half = Math.floor(winLen / 2);
    const start = Math.max(0, Math.min(samples.length - winLen, center - half));
    if (start < 0 || start + winLen > samples.length) {
      return { voiced: false, period: Math.round(sampleRate / 155), corr: 0 };
    }

    let rms = 0;
    for (let i = 0; i < winLen; i += 1) {
      const v = samples[start + i];
      rms += v * v;
    }
    rms = Math.sqrt(rms / winLen);
    if (rms < 0.012) {
      return { voiced: false, period: Math.round(sampleRate / 155), corr: 0 };
    }

    const minLag = Math.max(16, Math.floor(sampleRate / 340));
    const maxLag = Math.min(winLen - 8, Math.floor(sampleRate / 68));
    let bestLag = -1;
    let bestCorr = 0.34;

    for (let lag = minLag; lag <= maxLag; lag += 2) {
      let dot = 0;
      let e1 = 0;
      let e2 = 0;
      const limit = winLen - lag;
      for (let i = 0; i < limit; i += 2) {
        const a = samples[start + i];
        const b = samples[start + i + lag];
        dot += a * b;
        e1 += a * a;
        e2 += b * b;
      }
      const corr = dot / (Math.sqrt(e1 * e2) + 1e-9);
      if (corr > bestCorr) {
        bestCorr = corr;
        bestLag = lag;
      }
    }

    if (bestLag < 0) {
      return { voiced: false, period: Math.round(sampleRate / 155), corr: bestCorr };
    }

    // Tinh chỉnh từng mẫu quanh bestLag để tránh giật pha
    let refinedLag = bestLag;
    let refinedCorr = bestCorr;
    for (let lag = Math.max(minLag, bestLag - 2); lag <= Math.min(maxLag, bestLag + 2); lag += 1) {
      let dot = 0;
      let e1 = 0;
      let e2 = 0;
      const limit = winLen - lag;
      for (let i = 0; i < limit; i += 1) {
        const a = samples[start + i];
        const b = samples[start + i + lag];
        dot += a * b;
        e1 += a * a;
        e2 += b * b;
      }
      const corr = dot / (Math.sqrt(e1 * e2) + 1e-9);
      if (corr > refinedCorr) {
        refinedCorr = corr;
        refinedLag = lag;
      }
    }

    return { voiced: refinedCorr >= 0.38, period: refinedLag, corr: refinedCorr };
  }

  /**
   * Thuật toán Pitch-Synchronous TD-PSOLA (v187):
   * - Gắn mốc chu kỳ (pitch marks) khớp đúng đỉnh sóng thanh quản trong đoạn hữu thanh.
   * - Giữ nguyên đoạn vô thanh/phụ âm (s, x, t, ch, kh) không bẻ cao độ → 0 tiếng rè kim loại!
   * - Chồng cửa sổ Hann đúng chiều dài 2×T0 đồng pha tại từng chu kỳ mục tiêu.
   */
  function tdPsolaPitchShift(samples, sampleRate, semitones) {
    if (!samples || !samples.length || Math.abs(semitones) < 0.2) {
      return new Float32Array(samples || 0);
    }
    const sr = Number(sampleRate) || 24000;
    const clampedSt = Math.max(-5.0, Math.min(5.0, Number(semitones) || 0));
    const ratio = Math.pow(2, clampedSt / 12);
    const n = samples.length;
    const defaultPeriod = Math.max(48, Math.round(sr / 155));

    // Bước 1: Dò chuỗi mốc chu kỳ (analysis pitch marks) bám đúng đỉnh sóng từng chu kỳ
    const marks = [];
    let pos = Math.min(defaultPeriod, Math.floor(n / 4));
    while (pos < n - 8) {
      const est = estimateLocalPeriodSamples(samples, sr, pos);
      const period = Math.max(32, Math.min(Math.round(sr / 65), est.period || defaultPeriod));
      let snappedPos = pos;
      if (est.voiced) {
        const searchR = Math.max(4, Math.floor(period * 0.25));
        const lo = Math.max(0, pos - searchR);
        const hi = Math.min(n - 1, pos + searchR);
        let bestIdx = pos;
        let bestVal = -Infinity;
        for (let k = lo; k <= hi; k += 1) {
          if (samples[k] > bestVal) {
            bestVal = samples[k];
            bestIdx = k;
          }
        }
        snappedPos = bestIdx;
      }
      marks.push({ pos: snappedPos, period, voiced: est.voiced });
      pos = snappedPos + period;
    }

    if (marks.length < 3) {
      return new Float32Array(samples);
    }

    // Bước 2: Tổng hợp đồng pha TD-PSOLA theo chu kỳ mục tiêu T_syn = T0 / ratio
    const out = new Float32Array(n);
    const norm = new Float32Array(n);
    let synPos = marks[0].pos;
    let anaIdx = 0;

    while (synPos < n - 8) {
      while (anaIdx + 1 < marks.length && Math.abs(marks[anaIdx + 1].pos - synPos) < Math.abs(marks[anaIdx].pos - synPos)) {
        anaIdx += 1;
      }
      const mk = marks[anaIdx];
      const period = mk.period;
      const halfWin = period;
      const winLen = halfWin * 2;
      const anaCenter = mk.pos;
      const synCenter = Math.round(synPos);

      for (let i = -halfWin; i <= halfWin; i += 1) {
        const dst = synCenter + i;
        const src = anaCenter + i;
        if (dst < 0 || dst >= n || src < 0 || src >= n) continue;
        const w = 0.5 * (1 + Math.cos((Math.PI * i) / Math.max(1, halfWin)));
        out[dst] += samples[src] * w;
        norm[dst] += w;
      }

      const step = mk.voiced ? Math.max(24, period / ratio) : period;
      synPos += step;
    }

    for (let i = 0; i < n; i += 1) {
      if (norm[i] > 1e-4) {
        const v = out[i] / norm[i];
        out[i] = Number.isFinite(v) ? Math.max(-0.99, Math.min(0.99, v)) : samples[i];
      } else {
        out[i] = samples[i];
      }
    }
    return out;
  }

  function pitchShiftPreserveDuration(samples, sampleRate, semitones) {
    return tdPsolaPitchShift(samples, sampleRate, semitones);
  }

  function normalizePeakGentle(samples, targetPeak = 0.92) {
    if (!samples || !samples.length) return samples;
    let peak = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const a = Math.abs(samples[i]);
      if (a > peak) peak = a;
    }
    if (peak < 1e-4) return samples;
    if (peak <= targetPeak && peak >= 0.35) return samples;
    const gain = Math.min(2.4, targetPeak / peak);
    const out = new Float32Array(samples.length);
    for (let i = 0; i < samples.length; i += 1) {
      out[i] = Math.max(-0.98, Math.min(0.98, samples[i] * gain));
    }
    return out;
  }

  /**
   * Nối các đoạn âm thanh cực nhanh với micro-fade 15ms chống tiếng "tách" (không thêm nén/hậu kỳ Podcast thừa)
   */
  function concatSegmentsClean(chunkEntries, sampleRate = 24000, fadeMs = 15) {
    if (!Array.isArray(chunkEntries) || !chunkEntries.length) return new Float32Array(0);
    const sr = Number(sampleRate) || 24000;
    const fadeLenBase = Math.max(32, Math.floor((sr * fadeMs) / 1000));
    let totalLen = 0;
    for (let i = 0; i < chunkEntries.length; i += 1) {
      const seg = chunkEntries[i]?.samples;
      if (!seg || !seg.length) continue;
      const pauseMs = Math.max(0, Math.min(700, Number(chunkEntries[i].pauseAfterMs) || 180));
      const pauseSamples = i < chunkEntries.length - 1 ? Math.floor((sr * pauseMs) / 1000) : 0;
      totalLen += seg.length + pauseSamples;
    }
    if (totalLen <= 0) return new Float32Array(0);

    const out = new Float32Array(totalLen);
    let cursor = 0;
    for (let i = 0; i < chunkEntries.length; i += 1) {
      const seg = chunkEntries[i]?.samples;
      if (!seg || !seg.length) continue;
      const segLen = seg.length;
      const fadeLen = Math.min(fadeLenBase, Math.floor(segLen * 0.2));
      for (let j = 0; j < segLen && cursor + j < totalLen; j += 1) {
        let env = 1.0;
        if (j < fadeLen) env = j / Math.max(1, fadeLen);
        else if (j >= segLen - fadeLen) env = (segLen - 1 - j) / Math.max(1, fadeLen);
        out[cursor + j] = seg[j] * env;
      }
      cursor += segLen;
      if (i < chunkEntries.length - 1) {
        const pauseMs = Math.max(0, Math.min(700, Number(chunkEntries[i].pauseAfterMs) || 180));
        cursor += Math.floor((sr * pauseMs) / 1000);
      }
    }
    return normalizePeakGentle(out, 0.92);
  }

  async function transferAudioToUserTimbre(samples, sampleRate, userTimbreProfile, opts = {}) {
    if (!samples || !samples.length || !userTimbreProfile) {
      return { samples, sampleRate, transferred: false };
    }
    const sr = Number(sampleRate) || 24000;
    const lightweightMode = opts.lightweightMode !== false;
    const targetF0 = Number(userTimbreProfile.medianF0Hz) || 155;
    const srcF0 = estimateMedianF0Hz(samples, sr);

    let semitones = 0;
    if (srcF0 >= 75 && targetF0 >= 75) {
      const rawSt = 12 * Math.log2(targetF0 / srcF0);
      semitones = Math.max(-4.8, Math.min(4.8, rawSt * 0.78));
    }

    const shifted = pitchShiftPreserveDuration(samples, sr, semitones);
    const srcBands = measureTenBandSpectralDb(shifted, sr);
    const tgtBands =
      Array.isArray(userTimbreProfile.spectralBandsDb) &&
      userTimbreProfile.spectralBandsDb.length === TIMBRE_BAND_FREQS.length
        ? userTimbreProfile.spectralBandsDb
        : null;

    const OfflineCtx = global.OfflineAudioContext || global.webkitOfflineAudioContext;
    if (!OfflineCtx || !tgtBands) {
      return {
        samples: normalizePeakGentle(shifted, 0.92),
        sampleRate: sr,
        transferred: true,
        appliedSemitones: Number(semitones.toFixed(2)),
      };
    }

    try {
      const offCtx = new OfflineCtx(1, shifted.length, sr);
      const buf = offCtx.createBuffer(1, shifted.length, sr);
      buf.getChannelData(0).set(shifted);
      const srcNode = offCtx.createBufferSource();
      srcNode.buffer = buf;

      const hp = offCtx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 70;
      let chainHead = hp;
      srcNode.connect(hp);

      for (let b = 0; b < TIMBRE_BAND_FREQS.length; b += 1) {
        const freq = TIMBRE_BAND_FREQS[b];
        if (freq >= sr * 0.45) continue;
        const diffDb = (Number(tgtBands[b]) - Number(srcBands[b])) * 0.54;
        const clampedGain = Math.max(-6.5, Math.min(6.5, diffDb));
        if (Math.abs(clampedGain) < 0.45) continue;
        const eq = offCtx.createBiquadFilter();
        eq.type = 'peaking';
        eq.frequency.value = freq;
        eq.Q.value = b <= 2 ? 1.15 : 1.35;
        eq.gain.value = clampedGain;
        chainHead.connect(eq);
        chainHead = eq;
      }

      // Lọc dịu âm chói kim loại (4.6 kHz) để giọng luôn ấm tự nhiên, không chói gắt
      const deHarsh = offCtx.createBiquadFilter();
      deHarsh.type = 'highshelf';
      deHarsh.frequency.value = 4600;
      deHarsh.gain.value = -1.4;
      chainHead.connect(deHarsh);
      chainHead = deHarsh;

      if (!lightweightMode) {
        const comp = offCtx.createDynamicsCompressor();
        comp.threshold.value = -19;
        comp.knee.value = 14;
        comp.ratio.value = 2.4;
        comp.attack.value = 0.008;
        comp.release.value = 0.16;
        chainHead.connect(comp);
        comp.connect(offCtx.destination);
      } else {
        chainHead.connect(offCtx.destination);
      }

      srcNode.start(0);
      const rendered = await offCtx.startRendering();
      return {
        samples: normalizePeakGentle(new Float32Array(rendered.getChannelData(0)), 0.92),
        sampleRate: sr,
        transferred: true,
        appliedSemitones: Number(semitones.toFixed(2)),
      };
    } catch (_eWebAudio) {
      return {
        samples: normalizePeakGentle(shifted, 0.92),
        sampleRate: sr,
        transferred: true,
        appliedSemitones: Number(semitones.toFixed(2)),
      };
    }
  }

  function decodeBase64Pcm16(b64) {
    const bin = atob(b64);
    const len = Math.floor(bin.length / 2);
    const out = new Float32Array(len);
    for (let k = 0; k < len; k += 1) {
      let v = (bin.charCodeAt(k * 2 + 1) << 8) | bin.charCodeAt(k * 2);
      if (v >= 0x8000) v -= 0x10000;
      out[k] = v / 32768;
    }
    return out;
  }

  async function fetchGeminiGuideAudioWithRetry(options = {}) {
    const apiKey = String(options.apiKey || '').trim();
    const text = String(options.text || '').trim();
    const lang = options.lang || 'vi';
    const voiceName = options.voiceName || 'Charon';
    const styleInstruction = options.styleInstruction || 'Natural warm expressive speech.';
    const maxRetries = Number.isFinite(options.maxRetries) ? options.maxRetries : 2;
    const timeoutMs = Number(options.timeoutMs) || 18000;
    const isCancelled = typeof options.isCancelled === 'function' ? options.isCancelled : () => false;

    if (!text) return { ok: false, errorCode: 'EMPTY_TEXT', reason: 'Đoạn văn trống.' };
    if (!apiKey) {
      return {
        ok: false,
        errorCode: 'NO_API_KEY',
        reason: 'Chưa có Gemini API Key. Hãy nhập API Key ở Cổng Kết Nối để tạo luồng ngữ điệu tự nhiên trước khi ráp giọng của bạn.',
      };
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`;
    const promptText = `[Delivery style: ${styleInstruction} Keep steady single speaker identity. Language: ${lang}.]\n${text}`;

    let lastCode = 'NETWORK_ERROR';
    let lastReason = 'Không kết nối được máy chủ ngữ điệu Gemini TTS.';

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      if (isCancelled()) return { ok: false, errorCode: 'CANCELLED', reason: 'Đã hủy.' };
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_e) {} }, timeoutMs) : null;

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl ? ctrl.signal : undefined,
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptText }] }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
            },
          }),
        });
        if (timer) clearTimeout(timer);

        if (res.status === 429 || res.status === 503 || res.status === 500) {
          lastCode = res.status === 429 ? 'RATE_LIMIT_429' : `HTTP_${res.status}`;
          lastReason =
            res.status === 429
              ? 'API Gemini TTS đang chạm giới hạn tốc độ phút (429). Vui lòng đợi vài giây rồi thử lại.'
              : `Máy chủ ngữ điệu tạm bận (HTTP ${res.status}).`;
          if (attempt < maxRetries) {
            const waitMs = attempt === 0 ? 1400 : 3000;
            if (typeof options.onRetryWait === 'function') options.onRetryWait(attempt + 1, maxRetries, waitMs);
            await new Promise((r) => setTimeout(r, waitMs));
            continue;
          }
          return { ok: false, errorCode: lastCode, reason: lastReason };
        }

        if (!res.ok) {
          let apiMsg = '';
          try {
            const errJson = await res.json();
            apiMsg = errJson?.error?.message || '';
          } catch (_eJ) {}
          return { ok: false, errorCode: `HTTP_${res.status}`, reason: apiMsg || `Gemini TTS trả lỗi HTTP ${res.status}.` };
        }

        const data = await res.json();
        const part = data?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
        if (!part?.inlineData?.data) {
          lastCode = 'EMPTY_AUDIO';
          lastReason = 'Không nhận được dữ liệu âm thanh từ Gemini TTS.';
          if (attempt < maxRetries) {
            await new Promise((r) => setTimeout(r, 900));
            continue;
          }
          return { ok: false, errorCode: lastCode, reason: lastReason };
        }

        const mime = String(part.inlineData.mimeType || 'audio/L16;rate=24000');
        const mRate = mime.match(/rate=(\d+)/i);
        let sampleRate = mRate ? Number(mRate[1]) || 24000 : 24000;
        let samples = null;

        if (/audio\/(?:L16|pcm)/i.test(mime)) {
          samples = decodeBase64Pcm16(part.inlineData.data);
        } else {
          const bin = atob(part.inlineData.data);
          const bytes = new Uint8Array(bin.length);
          for (let k = 0; k < bin.length; k += 1) bytes[k] = bin.charCodeAt(k);
          const dec = await decodeAudioBlobToMono(new Blob([bytes], { type: mime }));
          if (dec) {
            samples = dec.samples;
            sampleRate = dec.sampleRate;
          }
        }

        if (samples && samples.length > 256) {
          return { ok: true, samples, sampleRate };
        }
        lastCode = 'SHORT_AUDIO';
        lastReason = 'Đoạn âm thanh trả về quá ngắn.';
      } catch (err) {
        if (timer) clearTimeout(timer);
        lastCode = err?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR';
        lastReason =
          err?.name === 'AbortError'
            ? 'Kết nối tạo ngữ điệu bị quá thời gian chờ (18s).'
            : `Lỗi mạng khi tạo ngữ điệu: ${err?.message || 'kiểm tra Internet'}`;
        if (attempt < maxRetries && !isCancelled()) {
          await new Promise((r) => setTimeout(r, 1200));
          continue;
        }
      }
    }

    return { ok: false, errorCode: lastCode, reason: lastReason };
  }

  NS.giongDangBrowserTransfer = {
    TIMBRE_BAND_FREQS,
    decodeWavPcm16Sync,
    decodeAudioBlobToMono,
    estimateMedianF0Hz,
    measureTenBandSpectralDb,
    extractTimbreProfileFromClips,
    estimateLocalPeriodSamples,
    tdPsolaPitchShift,
    pitchShiftPreserveDuration,
    normalizePeakGentle,
    concatSegmentsClean,
    transferAudioToUserTimbre,
    fetchGeminiGuideAudioWithRetry,
  };
})(typeof window !== 'undefined' ? window : globalThis);
