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

  function countSyllablesApprox(text) {
    const clean = String(text || '')
      .replace(/\[[^\]]+\]/g, ' ')
      .replace(/[*_`~#.,!?;:()"""''—–\-]+/g, ' ')
      .trim();
    if (!clean) return 0;
    const cjk = (clean.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).length;
    const latinWords = clean
      .replace(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g, ' ')
      .split(/\s+/)
      .filter(Boolean).length;
    return cjk + latinWords;
  }

  function measureActiveSpeechDurationSec(samples, sampleRate) {
    if (!samples || !samples.length) return 0;
    const sr = Number(sampleRate) || 24000;
    const frame = Math.max(160, Math.round(sr * 0.02));
    let activeFrames = 0;
    let totalFrames = 0;
    let pauseCount = 0;
    let inPause = false;
    let pauseFrames = 0;
    for (let s = 0; s + frame <= samples.length; s += frame) {
      totalFrames += 1;
      let rms = 0;
      for (let i = 0; i < frame; i += 1) {
        const v = samples[s + i];
        rms += v * v;
      }
      rms = Math.sqrt(rms / frame);
      if (rms >= 0.014) {
        activeFrames += 1;
        if (inPause && pauseFrames >= 4) pauseCount += 1;
        inPause = false;
        pauseFrames = 0;
      } else {
        inPause = true;
        pauseFrames += 1;
      }
    }
    const activeSec = (activeFrames * frame) / sr;
    const avgClausePauseMs = pauseCount > 0 ? Math.min(360, Math.max(100, Math.round((((totalFrames - activeFrames) * frame) / sr / pauseCount) * 1000))) : 175;
    return { activeSec: Math.max(0.4, activeSec), avgClausePauseMs };
  }

  function pickClosestCleanBaseVoice(medianF0Hz = 155, spectralTiltDb = 0) {
    const f0 = Number(medianF0Hz) || 155;
    if (f0 < 122) return 'Orus'; // Nam trầm ấm, rất sạch
    if (f0 < 148) return 'Charon'; // Nam trung trầm rõ nét
    if (f0 < 176) return spectralTiltDb > -2 ? 'Puck' : 'Fenrir'; // Nam sáng / trung thanh
    if (f0 < 208) return 'Kore'; // Nữ trầm / trung ấm
    return 'Aoede'; // Nữ thanh sáng
  }

  async function extractTimbreProfileFromClips(clips = []) {
    const validClips = Array.isArray(clips) ? clips.filter((c) => c && c.wavBlob) : [];
    const f0Values = [];
    const bandSum = new Float64Array(TIMBRE_BAND_FREQS.length);
    const spsValues = [];
    const pauseValues = [];
    const perAnchorDna = {};
    let bandCount = 0;
    let bestRefClipId = '';
    let bestRefScore = -1;

    for (let i = 0; i < validClips.length; i += 1) {
      const clip = validClips[i];
      let clipF0 = Number(clip.metrics?.medianF0Hz) || 0;
      if (clipF0 >= 75 && clipF0 <= 340) {
        f0Values.push(clipF0);
      }
      const dec = await decodeAudioBlobToMono(clip.wavBlob);
      if (!dec || dec.samples.length < 1024) continue;
      if (clipF0 < 75 || clipF0 > 340) {
        clipF0 = estimateMedianF0Hz(dec.samples, dec.sampleRate);
        f0Values.push(clipF0);
      }
      const bands = measureTenBandSpectralDb(dec.samples, dec.sampleRate);
      for (let b = 0; b < TIMBRE_BAND_FREQS.length; b += 1) {
        bandSum[b] += bands[b];
      }
      bandCount += 1;

      const durTotal = dec.samples.length / (dec.sampleRate || 24000);
      const vad = measureActiveSpeechDurationSec(dec.samples, dec.sampleRate);
      const syllables = countSyllablesApprox(clip.promptText || '');
      const sps = syllables >= 4 && vad.activeSec >= 0.8 ? Math.min(7.5, Math.max(2.8, syllables / vad.activeSec)) : 0;
      if (sps > 0) spsValues.push(sps);
      pauseValues.push(vad.avgClausePauseMs);

      const anchorId = String(clip.anchorId || `clip_${i}`);
      perAnchorDna[anchorId] = {
        medianF0Hz: Number(clipF0.toFixed(1)),
        durationSec: Number(durTotal.toFixed(2)),
        activeSpeechSec: Number(vad.activeSec.toFixed(2)),
        syllablesPerSec: Number((sps || 4.8).toFixed(2)),
        avgClausePauseMs: vad.avgClausePauseMs,
        snrDb: Number(clip.snrDb) || 26,
      };

      // Chọn mẫu sạch nhất (ưu tiên 3.5–9s, SNR cao, câu neutral_warm/natural_breath) làm Zero-Shot Anchor chuẩn OSS
      const durScore = durTotal >= 3.2 && durTotal <= 9.5 ? 25 : durTotal >= 2.0 ? 12 : 0;
      const anchorBonus = anchorId === 'neutral_warm' || anchorId === 'natural_breath' ? 10 : 0;
      const score = (Number(clip.snrDb) || 22) + durScore + anchorBonus;
      if (score > bestRefScore) {
        bestRefScore = score;
        bestRefClipId = anchorId;
      }
    }

    f0Values.sort((a, b) => a - b);
    const medianF0Hz = f0Values.length
      ? Number(f0Values[Math.floor(f0Values.length / 2)].toFixed(1))
      : 155;
    const f0P10Hz = f0Values.length
      ? Number(f0Values[Math.floor(f0Values.length * 0.1)].toFixed(1))
      : Number((medianF0Hz * 0.88).toFixed(1));
    const f0P90Hz = f0Values.length
      ? Number(f0Values[Math.min(f0Values.length - 1, Math.floor(f0Values.length * 0.9))].toFixed(1))
      : Number((medianF0Hz * 1.18).toFixed(1));
    const f0RangeSemitones = Number(
      Math.max(2.5, Math.min(12.0, 12 * Math.log2(Math.max(f0P90Hz, f0P10Hz + 5) / Math.max(65, f0P10Hz)))).toFixed(2)
    );

    spsValues.sort((a, b) => a - b);
    const naturalSyllablesPerSec = spsValues.length
      ? Number(spsValues[Math.floor(spsValues.length / 2)].toFixed(2))
      : 5.0;
    // Chuẩn tốc độ đọc tự nhiên trầm ấm (0.94–1.05x): tuyệt đối không ép sàn nhanh 1.06–1.24x!
    const recommendedSpeed = Number(
      Math.max(0.94, Math.min(1.05, naturalSyllablesPerSec / 4.85)).toFixed(2)
    );
    pauseValues.sort((a, b) => a - b);
    const avgClausePauseMs = pauseValues.length
      ? Math.max(210, Math.min(380, pauseValues[Math.floor(pauseValues.length / 2)]))
      : 270;

    const spectralBandsDb = TIMBRE_BAND_FREQS.map((_, b) =>
      bandCount > 0 ? Number((bandSum[b] / bandCount).toFixed(2)) : 0
    );
    const lowAvg = (spectralBandsDb[0] + spectralBandsDb[1] + spectralBandsDb[2]) / 3;
    const highAvg = (spectralBandsDb[6] + spectralBandsDb[7] + spectralBandsDb[8]) / 3;
    const spectralTiltDb = Number((highAvg - lowAvg).toFixed(2));
    const recommendedGeminiVoice = pickClosestCleanBaseVoice(medianF0Hz, spectralTiltDb);

    return {
      version: 'v188_prosody_dna_v2',
      extractedAt: Date.now(),
      samplesAnalyzed: Math.max(bandCount, f0Values.length),
      medianF0Hz,
      f0P10Hz,
      f0P90Hz,
      f0RangeSemitones,
      naturalSyllablesPerSec,
      recommendedSpeed,
      avgClausePauseMs,
      bestReferenceClipId,
      recommendedGeminiVoice,
      perAnchorDna,
      genderRegister: medianF0Hz < 165 ? 'male' : medianF0Hz > 195 ? 'female' : 'neutral',
      bandFreqsHz: [...TIMBRE_BAND_FREQS],
      spectralBandsDb,
      spectralTiltDb,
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

  /**
   * Tinh chỉnh cao độ sạch 0% rè (v188 Zero-Buzz):
   * - Nếu lệch cao độ <= 1.25 nửa cung: giữ nguyên pha sóng gốc 100% (tuyệt đối 0 rè kim loại!).
   * - Nếu có SoundTouchJS (WSOLA/TDHS): chạy thuật toán WSOLA chuẩn phòng thu.
   * - Nếu lệch vừa (1.25..2.2 nửa cung) và chưa nạp SoundTouchJS: dùng nội suy resample mượt
   *   kèm bù tốc độ nhẹ (zero phase discontinuity, không cắt ghép cửa sổ gây rè lọc lược!).
   */
  function applyZeroBuzzPitchFineTune(samples, sampleRate, semitones) {
    if (!samples || !samples.length || Math.abs(semitones) <= 1.25) {
      return new Float32Array(samples || 0);
    }
    const clampedSt = Math.max(-2.2, Math.min(2.2, Number(semitones) || 0));

    // Đường 1: SoundTouchJS (WSOLA/TDHS chuẩn phòng thu, 0% rè)
    const stMod = global.soundtouch || global.SoundTouch;
    if (stMod?.SoundTouch && stMod?.SimpleFilter) {
      try {
        const st = new stMod.SoundTouch();
        st.pitchSemitones = clampedSt;
        st.tempo = 1.0;
        const src = {
          extract(target, numFrames, position) {
            const avail = Math.min(numFrames, samples.length - position);
            if (avail <= 0) return 0;
            for (let i = 0; i < avail; i += 1) {
              const v = samples[position + i];
              target[i * 2] = v;
              target[i * 2 + 1] = v;
            }
            return avail;
          },
        };
        const filter = new stMod.SimpleFilter(src, st);
        const out = new Float32Array(samples.length);
        const buf = new Float32Array(4096 * 2);
        let written = 0;
        while (written < samples.length) {
          const got = filter.extract(buf, Math.min(4096, samples.length - written));
          if (got <= 0) break;
          for (let i = 0; i < got && written < samples.length; i += 1) {
            out[written++] = buf[i * 2];
          }
        }
        if (written > samples.length * 0.85) return out;
      } catch (_eSt) {}
    }

    // Đường 2: Nội suy Cubic-Hermite 4 điểm (Catmull-Rom) thực thụ — mịn dải cao, không mờ ồm!
    const safeSt = Math.max(-1.4, Math.min(1.4, clampedSt * 0.55));
    const ratio = Math.pow(2, safeSt / 12);
    const outLen = Math.max(64, Math.round(samples.length / ratio));
    const out = new Float32Array(outLen);
    const lastIdx = samples.length - 1;
    for (let i = 0; i < outLen; i += 1) {
      const pos = i * ratio;
      const i1 = Math.floor(pos);
      const t = pos - i1;
      const y0 = samples[Math.max(0, i1 - 1)];
      const y1 = samples[Math.min(lastIdx, i1)];
      const y2 = samples[Math.min(lastIdx, i1 + 1)];
      const y3 = samples[Math.min(lastIdx, i1 + 2)];
      const a0 = -0.5 * y0 + 1.5 * y1 - 1.5 * y2 + 0.5 * y3;
      const a1 = y0 - 2.5 * y1 + 2.0 * y2 - 0.5 * y3;
      const a2 = -0.5 * y0 + 0.5 * y2;
      const a3 = y1;
      out[i] = ((a0 * t + a1) * t + a2) * t + a3;
    }
    return out;
  }

  const VI_ACCENT_PRESETS = Object.freeze({
    north_hanoi: {
      id: 'north_hanoi',
      label: 'Miền Bắc (Hà Nội chuẩn)',
      promptCue:
        'STRICTLY speak with Standard Northern Hanoi Vietnamese accent (giọng miền Bắc Hà Nội chuẩn, phát âm tròn vành rõ chữ, trầm ấm có độ vang ngực tự nhiên). NEVER switch to Southern or Central dialect.',
    },
    central_hue: {
      id: 'central_hue',
      label: 'Miền Trung (Huế / Đà Nẵng)',
      promptCue:
        'STRICTLY speak with authentic Central Vietnamese accent (giọng miền Trung trầm ấm). NEVER switch to Northern or Southern dialect.',
    },
    south_saigon: {
      id: 'south_saigon',
      label: 'Miền Nam (Sài Gòn)',
      promptCue:
        'STRICTLY speak with Standard Southern Saigon Vietnamese accent (giọng miền Nam Sài Gòn tự nhiên). NEVER switch to Northern or Central dialect.',
    },
  });

  function deriveVoiceSeed(profileId = 'voice_giongdang_primary', explicitSeed = 0) {
    if (Number.isFinite(Number(explicitSeed)) && Number(explicitSeed) > 0) {
      return Math.floor(Number(explicitSeed)) % 2147483000;
    }
    const str = String(profileId || 'voice_giongdang_primary');
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return (h % 2147480000) + 101;
  }

  function synthesizeBrowserSoftBreath(sampleRate = 24000, durationMs = 220, seed = 42, level = 0.011) {
    const sr = Number(sampleRate) || 24000;
    const n = Math.max(64, Math.round((sr * Math.max(110, Math.min(340, durationMs))) / 1000));
    const out = new Float32Array(n);
    let s = (Number(seed) >>> 0) || 1337;
    const nextRand = () => {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return (s / 4294967296) * 2 - 1;
    };
    // Band-limited breath texture (550–3000 Hz) via simple 1-pole highpass + lowpass
    let hpPrevIn = 0;
    let hpPrevOut = 0;
    let lpPrev = 0;
    const hpA = 0.84;
    const lpA = 0.42;
    let maxAbs = 1e-6;
    for (let i = 0; i < n; i += 1) {
      const x = nextRand();
      const hp = hpA * (hpPrevOut + x - hpPrevIn);
      hpPrevIn = x;
      hpPrevOut = hp;
      lpPrev = lpPrev + lpA * (hp - lpPrev);
      const t = i / Math.max(1, n - 1);
      const env = Math.pow(Math.sin(Math.PI * t), 1.65) * (0.65 + 0.35 * t);
      const v = lpPrev * env;
      out[i] = v;
      if (Math.abs(v) > maxAbs) maxAbs = Math.abs(v);
    }
    const scale = Math.max(0, Math.min(0.03, Number(level) || 0.011)) / maxAbs;
    for (let i = 0; i < n; i += 1) out[i] *= scale;
    return out;
  }

  function concatSegmentsWithBreath(segments, sampleRate = 24000, breathLevel = 0.55, seed = 42) {
    if (!Array.isArray(segments) || !segments.length) return new Float32Array(0);
    const sr = Number(sampleRate) || 24000;
    const fadeN = Math.max(16, Math.round(sr * 0.012)); // 12ms micro-fade bảo toàn phụ âm cuối
    const bLvl = Math.max(0, Math.min(1, Number(breathLevel) || 0));
    const parts = [];
    let totalLen = 0;

    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];
      if (!seg?.samples?.length) continue;
      const copy = new Float32Array(seg.samples.length);
      copy.set(seg.samples);
      const fl = Math.min(fadeN, Math.floor(copy.length / 6));
      for (let k = 0; k < fl; k += 1) {
        const g = Math.sin((k / Math.max(1, fl)) * (Math.PI * 0.5));
        copy[k] *= g;
        copy[copy.length - 1 - k] *= g;
      }
      parts.push(copy);
      totalLen += copy.length;

      if (i < segments.length - 1) {
        const pauseMs = Math.max(120, Math.min(1000, Number(seg.pauseAfterMs) || 260));
        const pLen = Math.round((sr * pauseMs) / 1000);
        const gap = new Float32Array(pLen);
        if (bLvl > 0.05 && pauseMs >= 290) {
          const bDur = Math.min(240, Math.max(145, Math.round(pauseMs * 0.44)));
          const breath = synthesizeBrowserSoftBreath(sr, bDur, seed + i * 97, 0.011 * bLvl);
          const insertAt = Math.max(0, pLen - breath.length - Math.round(sr * 0.032));
          for (let k = 0; k < breath.length && insertAt + k < pLen; k += 1) {
            gap[insertAt + k] += breath[k];
          }
        }
        parts.push(gap);
        totalLen += gap.length;
      }
    }

    const out = new Float32Array(totalLen);
    let offset = 0;
    for (let i = 0; i < parts.length; i += 1) {
      out.set(parts[i], offset);
      offset += parts[i].length;
    }
    return out;
  }

  const _browserGuideCache = new Map();
  const MAX_GUIDE_CACHE = 64;
  // v194: Khóa cố định hệ số chuyển đổi (pitchSt + 10-Band EQ) theo từng cặp (profileId, baseVoiceId)
  // để TUYỆT ĐỐI không bị đo lại F0/EQ nhảy loạn giữa các câu trong cùng một bài đọc!
  const _lockedSessionCalibration = new Map();

  function computeLockedCalibration(acousticPassport, timbreProfile, profileId = 'default') {
    const targetF0 = Number(acousticPassport?.medianF0Hz || timbreProfile?.medianF0Hz || 155);
    const spectralTiltDb = Number(acousticPassport?.spectralTiltDb ?? timbreProfile?.spectralTiltDb ?? 0);
    const baseVoice =
      timbreProfile?.recommendedGeminiVoice ||
      pickClosestCleanBaseVoice(targetF0, spectralTiltDb);
    const targetBands =
      Array.isArray(timbreProfile?.spectralBandsDb) && timbreProfile.spectralBandsDb.length === TIMBRE_BAND_FREQS.length
        ? timbreProfile.spectralBandsDb.map((v) => Number(Number(v).toFixed(2)))
        : null;
    return {
      version: 'v194_locked_calibration',
      profileId: String(profileId || 'default'),
      targetF0Hz: Number(targetF0.toFixed(1)),
      spectralTiltDb: Number(spectralTiltDb.toFixed(2)),
      lockedBaseVoice: baseVoice,
      lockedSpectralBandsDb: targetBands,
      speakingRateSps: Number(acousticPassport?.speakingRateSps || timbreProfile?.naturalSyllablesPerSec || 4.8),
      avgClausePauseMs: Number(acousticPassport?.avgClausePauseMs || timbreProfile?.avgClausePauseMs || 220),
      lockedAt: Date.now(),
    };
  }

  function applyCleanWsolaOrHermitePitchShift(samples, sampleRate, semitones) {
    if (!samples || !samples.length || Math.abs(semitones) <= 0.35) {
      return new Float32Array(samples || 0);
    }
    // Kẹp chặt ±2.5 nửa cung để bảo toàn 100% thanh điệu Tiếng Việt & 0% tiếng rè kim loại
    const clampedSt = Math.max(-2.5, Math.min(2.5, Number(semitones) || 0));

    // Ưu tiên 1: SoundTouchJS (WSOLA/TDHS phòng thu — sạch, không rè lọc lược)
    const stMod = global.soundtouch || global.SoundTouch;
    if (stMod?.SoundTouch && stMod?.SimpleFilter) {
      try {
        const st = new stMod.SoundTouch();
        st.pitchSemitones = clampedSt;
        st.tempo = 1.0;
        const src = {
          extract(target, numFrames, position) {
            const avail = Math.min(numFrames, samples.length - position);
            if (avail <= 0) return 0;
            for (let i = 0; i < avail; i += 1) {
              const v = samples[position + i];
              target[i * 2] = v;
              target[i * 2 + 1] = v;
            }
            return avail;
          },
        };
        const filter = new stMod.SimpleFilter(src, st);
        const out = new Float32Array(samples.length);
        const buf = new Float32Array(4096 * 2);
        let written = 0;
        while (written < samples.length) {
          const got = filter.extract(buf, Math.min(4096, samples.length - written));
          if (got <= 0) break;
          for (let i = 0; i < got && written < samples.length; i += 1) {
            out[written++] = buf[i * 2];
          }
        }
        if (written > samples.length * 0.85) return out;
      } catch (_eSt) {}
    }

    // Ưu tiên 2: Nội suy Catmull-Rom 4 điểm mượt không vỡ pha (kẹp ±1.6st tránh biến dạng nhịp)
    const safeSt = Math.max(-1.6, Math.min(1.6, clampedSt * 0.65));
    const ratio = Math.pow(2, safeSt / 12);
    const outLen = Math.max(64, Math.round(samples.length / ratio));
    const out = new Float32Array(outLen);
    const lastIdx = samples.length - 1;
    for (let i = 0; i < outLen; i += 1) {
      const pos = i * ratio;
      const i1 = Math.floor(pos);
      const t = pos - i1;
      const y0 = samples[Math.max(0, i1 - 1)];
      const y1 = samples[Math.min(lastIdx, i1)];
      const y2 = samples[Math.min(lastIdx, i1 + 1)];
      const y3 = samples[Math.min(lastIdx, i1 + 2)];
      const a0 = -0.5 * y0 + 1.5 * y1 - 1.5 * y2 + 0.5 * y3;
      const a1 = y0 - 2.5 * y1 + 2.0 * y2 - 0.5 * y3;
      const a2 = -0.5 * y0 + 0.5 * y2;
      const a3 = y1;
      out[i] = ((a0 * t + a1) * t + a2) * t + a3;
    }
    return out;
  }

  async function transferAudioToUserTimbre(samples, sampleRate, userTimbreProfile, opts = {}) {
    if (!samples || !samples.length || !userTimbreProfile) {
      return { samples, sampleRate, transferred: false };
    }
    const sr = Number(sampleRate) || 24000;
    const lightweightMode = opts.lightweightMode !== false;

    // Nạp trước SoundTouchJS từ OSS Hub để dịch pitch WSOLA sạch 0% rè
    if (!(global.soundtouch || global.SoundTouch) && NS.ossHub?.ensureLoaded) {
      try {
        await NS.ossHub.ensureLoaded('soundtouch_js');
      } catch (_eStLoad) {}
    }

    const calKey = `${opts.profileId || userTimbreProfile.profileId || 'default'}::${opts.baseVoiceId || opts.voiceName || 'base'}`;
    const targetF0 = Number(opts.acousticPassport?.medianF0Hz || userTimbreProfile.medianF0Hz) || 155;
    let lockedCal = _lockedSessionCalibration.get(calKey) || null;

    let semitones = 0;
    if (Number.isFinite(Number(userTimbreProfile.lockedPitchOffsetSt))) {
      semitones = Number(userTimbreProfile.lockedPitchOffsetSt);
    } else if (lockedCal && Number.isFinite(lockedCal.semitones)) {
      semitones = lockedCal.semitones;
    } else {
      const measuredSrcF0 = estimateMedianF0Hz(samples, sr);
      const srcF0 = measuredSrcF0 >= 75 && measuredSrcF0 <= 360 ? measuredSrcF0 : 155;
      const rawSt = 12 * Math.log2(Math.max(75, targetF0) / srcF0);
      // Dịch sạch trong biên độ tự nhiên ±2.5st (0% rè kim loại, giữ nguyên thanh điệu Tiếng Việt!)
      semitones = Math.max(-2.5, Math.min(2.5, rawSt * 0.65));
      lockedCal = { ...(lockedCal || {}), semitones, srcF0 };
      _lockedSessionCalibration.set(calKey, lockedCal);
    }

    // LUÔN dùng WSOLA / Catmull-Rom sạch — tuyệt đối KHÔNG rơi về TD-PSOLA JS thô gây rè!
    const shifted = applyCleanWsolaOrHermitePitchShift(samples, sr, semitones);

    const OfflineCtx = global.OfflineAudioContext || global.webkitOfflineAudioContext;
    if (!OfflineCtx) {
      return {
        samples: normalizePeakGentle(shifted, 0.90),
        sampleRate: sr,
        transferred: true,
        isSimulatedTimbre: true,
        appliedSemitones: Number(semitones.toFixed(2)),
      };
    }

    try {
      const offCtx = new OfflineCtx(1, shifted.length, sr);
      const buf = offCtx.createBuffer(1, shifted.length, sr);
      buf.getChannelData(0).set(shifted);
      const srcNode = offCtx.createBufferSource();
      srcNode.buffer = buf;

      // 1. Highpass 72Hz cắt ù nền
      const hp = offCtx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 72;
      srcNode.connect(hp);
      let chainHead = hp;

      // 2. 10-Band Formant Spectral EQ KHÓA CỐ ĐỊNH theo (profileId, baseVoiceId) — 0% dao động âm sắc giữa các câu!
      const targetBands = Array.isArray(userTimbreProfile.spectralBandsDb) && userTimbreProfile.spectralBandsDb.length === TIMBRE_BAND_FREQS.length
        ? userTimbreProfile.spectralBandsDb
        : null;
      if (targetBands) {
        let lockedDeltas = lockedCal?.bandDeltasDb || null;
        if (!lockedDeltas) {
          const srcBands = measureTenBandSpectralDb(shifted, sr);
          lockedDeltas = TIMBRE_BAND_FREQS.map((_, b) =>
            Number(Math.max(-4.2, Math.min(4.2, (Number(targetBands[b]) - Number(srcBands[b])) * 0.42)).toFixed(2))
          );
          lockedCal = { ...(lockedCal || {}), semitones, bandDeltasDb: lockedDeltas };
          _lockedSessionCalibration.set(calKey, lockedCal);
        }
        for (let b = 0; b < TIMBRE_BAND_FREQS.length; b += 1) {
          const freq = TIMBRE_BAND_FREQS[b];
          if (freq >= sr * 0.45) continue;
          const deltaDb = Number(lockedDeltas[b] || 0);
          if (Math.abs(deltaDb) < 0.35) continue;
          const eqNode = offCtx.createBiquadFilter();
          eqNode.type = b === 0 ? 'lowshelf' : b === TIMBRE_BAND_FREQS.length - 1 ? 'highshelf' : 'peaking';
          eqNode.frequency.value = freq;
          eqNode.Q.value = 1.35;
          eqNode.gain.value = deltaDb;
          chainHead.connect(eqNode);
          chainHead = eqNode;
        }
      } else {
        const warmChest = offCtx.createBiquadFilter();
        warmChest.type = 'peaking';
        warmChest.frequency.value = targetF0 < 155 ? 145 : 190;
        warmChest.Q.value = 1.1;
        warmChest.gain.value = targetF0 < 155 ? 1.4 : 0.6;
        chainHead.connect(warmChest);
        chainHead = warmChest;
      }

      // 3. De-Harshing dịu tai chống tiếng rít/rè dải cao (4.2 kHz peaking -1.8dB + lowpass 7.8 kHz)
      const deHarsh = offCtx.createBiquadFilter();
      deHarsh.type = 'peaking';
      deHarsh.frequency.value = 4200;
      deHarsh.Q.value = 1.4;
      deHarsh.gain.value = -1.8;
      chainHead.connect(deHarsh);
      chainHead = deHarsh;

      if (sr >= 18000) {
        const lpSmooth = offCtx.createBiquadFilter();
        lpSmooth.type = 'lowpass';
        lpSmooth.frequency.value = 7800;
        lpSmooth.Q.value = 0.7;
        chainHead.connect(lpSmooth);
        chainHead = lpSmooth;
      }

      if (!lightweightMode) {
        const comp = offCtx.createDynamicsCompressor();
        comp.threshold.value = -20;
        comp.knee.value = 14;
        comp.ratio.value = 2.0;
        comp.attack.value = 0.014;
        comp.release.value = 0.18;
        chainHead.connect(comp);
        comp.connect(offCtx.destination);
      } else {
        chainHead.connect(offCtx.destination);
      }

      srcNode.start(0);
      const rendered = await offCtx.startRendering();
      return {
        samples: normalizePeakGentle(new Float32Array(rendered.getChannelData(0)), 0.90),
        sampleRate: sr,
        transferred: true,
        isSimulatedTimbre: true,
        appliedSemitones: Number(semitones.toFixed(2)),
      };
    } catch (_eWebAudio) {
      return {
        samples: normalizePeakGentle(shifted, 0.90),
        sampleRate: sr,
        transferred: true,
        isSimulatedTimbre: true,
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

  let _geminiTtsSupportsSeed = true;
  let _geminiTtsSupportsTemp = true;

  function collectCandidateGeminiKeys(primaryApiKey) {
    const keys = [];
    const seen = new Set();
    const pushK = (k) => {
      const s = String(k || '').trim();
      if (s && !seen.has(s)) {
        seen.add(s);
        keys.push(s);
      }
    };
    try {
      const vaultKeys = NS.apiKeyVault?.getCandidateKeysForRequest?.();
      if (Array.isArray(vaultKeys)) {
        vaultKeys.forEach((item) => pushK(typeof item === 'string' ? item : item?.key || item?.apiKey));
      }
    } catch (_eVk) {}
    pushK(primaryApiKey);
    try {
      pushK(NS.geminiRouter?.getEffectiveActiveKey?.());
      pushK(NS.geminiRouter?.getApiKey?.());
    } catch (_eRk) {}
    return keys;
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
    const candidateKeys = collectCandidateGeminiKeys(apiKey);
    if (!candidateKeys.length) {
      return {
        ok: false,
        errorCode: 'NO_API_KEY',
        reason: 'Chưa có Gemini API Key. Hãy nhập API Key ở Cổng Kết Nối hoặc bật Trạm Giọng Thật (.BAT).',
      };
    }

    const lockedAccentId = String(options.lockedAccent || 'north_hanoi');
    const accentMeta = VI_ACCENT_PRESETS[lockedAccentId] || VI_ACCENT_PRESETS.north_hanoi;
    const voiceSeed = deriveVoiceSeed(options.profileId || voiceName, options.voiceSeed || 0);
    const cacheKey = `${options.profileId || 'p'}::${lang}::${voiceName}::${lockedAccentId}::${voiceSeed}::${text}`;
    if (!options.bypassCache && _browserGuideCache.has(cacheKey)) {
      const hit = _browserGuideCache.get(cacheKey);
      return { ok: true, samples: new Float32Array(hit.samples), sampleRate: hit.sampleRate, fromCache: true };
    }

    const accentDirective = lang === 'vi' ? accentMeta.promptCue : `Language: ${lang}. Keep exact native accent.`;
    const naturalCue =
      'Speak in a warm, resonant, unhurried real-human conversational voice with clear articulation, natural Vietnamese word transitions/coarticulation, gentle rising-falling intonation, and soft natural breath pauses at commas and clause boundaries. Maintain ONE locked consistent speaker voice across every sentence.';
    const promptText = `[Voice Lock: ${accentDirective} ${naturalCue} Mood: ${styleInstruction}]\n${text}`;

    let lastCode = 'NETWORK_ERROR';
    let lastReason = 'Không kết nối được máy chủ ngữ điệu Gemini TTS.';

    // Xoay vòng đa khóa từ mod15 (nếu Key #1 bị 429 lập tức đổi sang Key #2, #3...)
    for (let kIdx = 0; kIdx < candidateKeys.length; kIdx += 1) {
      const activeKey = candidateKeys[kIdx];
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(activeKey)}`;

      for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        if (isCancelled()) return { ok: false, errorCode: 'CANCELLED', reason: 'Đã hủy.' };
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_e) {} }, timeoutMs) : null;

        try {
          const genCfg = {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
          };
          if (_geminiTtsSupportsTemp) genCfg.temperature = 0.12;
          if (_geminiTtsSupportsSeed) genCfg.seed = voiceSeed;

          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: ctrl ? ctrl.signal : undefined,
            body: JSON.stringify({
              contents: [{ parts: [{ text: promptText }] }],
              generationConfig: genCfg,
            }),
          });
          if (timer) clearTimeout(timer);

          // Nhớ vĩnh viễn trong phiên nếu API không nhận seed/temperature (tránh đốt lượt retry!)
          if (res.status === 400 && (_geminiTtsSupportsSeed || _geminiTtsSupportsTemp)) {
            if (_geminiTtsSupportsSeed) {
              _geminiTtsSupportsSeed = false;
            } else {
              _geminiTtsSupportsTemp = false;
            }
            attempt -= 1;
            continue;
          }

          if (res.status === 429) {
            lastCode = 'RATE_LIMIT_429';
            lastReason = 'API Gemini TTS đang chạm giới hạn tốc độ phút (429).';
            try { NS.apiKeyVault?.markKeyRateLimited?.(activeKey); } catch (_eRl) {}
            // Nếu còn key dự phòng trong Kho Key -> lập tức xoay sang key kế tiếp (0ms chờ)!
            if (kIdx < candidateKeys.length - 1) break;
            if (attempt < 1) {
              const waitMs = 2200;
              if (typeof options.onRetryWait === 'function') options.onRetryWait(attempt + 1, 1, waitMs);
              await new Promise((r) => setTimeout(r, waitMs));
              continue;
            }
            return { ok: false, errorCode: lastCode, reason: lastReason };
          }

          if (res.status === 503 || res.status === 500) {
            lastCode = `HTTP_${res.status}`;
            lastReason = `Máy chủ ngữ điệu tạm bận (HTTP ${res.status}).`;
            if (attempt < maxRetries) {
              const waitMs = attempt === 0 ? 1200 : 2500;
              if (typeof options.onRetryWait === 'function') options.onRetryWait(attempt + 1, maxRetries, waitMs);
              await new Promise((r) => setTimeout(r, waitMs));
              continue;
            }
            break;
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
            _browserGuideCache.set(cacheKey, { samples: new Float32Array(samples), sampleRate });
            if (_browserGuideCache.size > MAX_GUIDE_CACHE) {
              const firstKey = _browserGuideCache.keys().next().value;
              if (firstKey) _browserGuideCache.delete(firstKey);
            }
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
    }

    return { ok: false, errorCode: lastCode, reason: lastReason };
  }

  NS.giongDangBrowserTransfer = {
    TIMBRE_BAND_FREQS,
    VI_ACCENT_PRESETS,
    deriveVoiceSeed,
    synthesizeBrowserSoftBreath,
    concatSegmentsWithBreath,
    clearGuideCache: () => {
      _browserGuideCache.clear();
      _lockedSessionCalibration.clear();
    },
    computeLockedCalibration,
    applyCleanWsolaOrHermitePitchShift,
    decodeWavPcm16Sync,
    decodeAudioBlobToMono,
    estimateMedianF0Hz,
    measureTenBandSpectralDb,
    countSyllablesApprox,
    pickClosestCleanBaseVoice,
    extractTimbreProfileFromClips,
    extractFullVoiceDnaFromClips: extractTimbreProfileFromClips,
    estimateLocalPeriodSamples,
    tdPsolaPitchShift,
    applyZeroBuzzPitchFineTune,
    pitchShiftPreserveDuration,
    normalizePeakGentle,
    concatSegmentsClean,
    transferAudioToUserTimbre,
    fetchGeminiGuideAudioWithRetry,
  };
})(typeof window !== 'undefined' ? window : globalThis);
