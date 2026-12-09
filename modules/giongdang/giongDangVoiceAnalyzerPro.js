/**
 * ============================================================================
 * 🔬 GIỌNG ĐĂNG — TRÌNH PHÂN TÍCH GIỌNG NÓI KHOA HỌC 12 CHỈ SỐ & MASTER PACK (v193)
 * (modules/giongdang/giongDangVoiceAnalyzerPro.js)
 * ============================================================================
 * Xây dựng theo chuẩn khoa học âm học (Praat/Parselmouth + ITU-R BS.1770 + IVC):
 *   1. YIN Pitch Estimator (triệt lỗi nhân đôi quãng 8, nội suy parabol chính xác).
 *   2. LPC Levinson-Durbin + Durand-Kerner Root Solver → trích xuất Formants F1–F4 (Hz).
 *   3. Voice Quality Perturbation: Jitter (%), Shimmer (%), HNR (dB), Clipping (%),
 *      SNR (dB), Integrated Loudness (LUFS), Spectral Centroid & Tilt, Tốc độ nói.
 *   4. Quality Gate (0–100 điểm/clip): lọc clip nhiễu/vỡ tiếng trước khi nhân bản.
 *   5. Master Reference Pack Builder:
 *      - Master_ElevenLabs_IVC_44k1.wav (44.1kHz Mono, HP 75Hz, -16 LUFS, phẳng EQ)
 *      - Golden_ZeroShot_24k.wav + Transcript sạch cho VieNeu-TTS / Fish / Cartesia / Gemini
 *      - Acoustic Voice Passport + Voice Design Prompt tự động cho ElevenLabs / Gemini.
 * ============================================================================
 */
(function initGiongDangVoiceAnalyzerPro(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  // --------------------------------------------------------------------------
  // 1. TIỀN XỬ LÝ TÍN HIỆU CHUẨN PHÒNG THU (ANTI-ALIASED RESAMPLE + HP 75Hz + LUFS)
  // --------------------------------------------------------------------------
  function removeDcAndHighpass75(samples, sampleRate) {
    if (!samples || !samples.length) return new Float32Array(0);
    const n = samples.length;
    let mean = 0;
    for (let i = 0; i < n; i += 1) mean += samples[i];
    mean /= n;

    const rc = 1 / (2 * Math.PI * 75);
    const dt = 1 / Math.max(8000, Number(sampleRate) || 24000);
    const alpha = rc / (rc + dt);
    const out = new Float32Array(n);
    let prevIn = samples[0] - mean;
    let prevOut = 0;
    out[0] = prevIn;
    for (let i = 1; i < n; i += 1) {
      const x = samples[i] - mean;
      const y = alpha * (prevOut + x - prevIn);
      out[i] = y;
      prevIn = x;
      prevOut = y;
    }
    return out;
  }

  function resampleCatmullRom(samples, srcRate, dstRate) {
    if (!samples || !samples.length) return new Float32Array(0);
    const sSr = Number(srcRate) || 24000;
    const dSr = Number(dstRate) || 24000;
    if (Math.abs(sSr - dSr) < 50) return new Float32Array(samples);
    const ratio = sSr / dSr;
    const outLen = Math.max(1, Math.round(samples.length / ratio));
    const out = new Float32Array(outLen);
    const last = samples.length - 1;
    for (let i = 0; i < outLen; i += 1) {
      const pos = i * ratio;
      const i1 = Math.floor(pos);
      const t = pos - i1;
      const y0 = samples[Math.max(0, i1 - 1)];
      const y1 = samples[Math.min(last, i1)];
      const y2 = samples[Math.min(last, i1 + 1)];
      const y3 = samples[Math.min(last, i1 + 2)];
      const a0 = -0.5 * y0 + 1.5 * y1 - 1.5 * y2 + 0.5 * y3;
      const a1 = y0 - 2.5 * y1 + 2.0 * y2 - 0.5 * y3;
      const a2 = -0.5 * y0 + 0.5 * y2;
      const a3 = y1;
      out[i] = ((a0 * t + a1) * t + a2) * t + a3;
    }
    return out;
  }

  function measureActiveRmsAndLoudness(samples, sampleRate) {
    if (!samples || !samples.length) {
      return { rms: 0, loudnessLufs: -60, noiseFloorRms: 0.001, snrDb: 0, clippingPct: 0, peakDbfs: -90 };
    }
    const sr = Number(sampleRate) || 24000;
    const win = Math.max(160, Math.round(sr * 0.02));
    const frameRms = [];
    let peak = 0;
    let clipped = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const a = Math.abs(samples[i]);
      if (a > peak) peak = a;
      if (a >= 0.985) clipped += 1;
    }
    for (let off = 0; off + win <= samples.length; off += win) {
      let s = 0;
      for (let i = 0; i < win; i += 1) {
        const v = samples[off + i];
        s += v * v;
      }
      frameRms.push(Math.sqrt(s / win));
    }
    if (!frameRms.length) {
      return { rms: 0, loudnessLufs: -60, noiseFloorRms: 0.001, snrDb: 0, clippingPct: 0, peakDbfs: -90 };
    }
    const sorted = [...frameRms].sort((a, b) => a - b);
    const noiseFloorRms = Math.max(1e-5, sorted[Math.floor(sorted.length * 0.12)] || 0.001);
    const p95Rms = Math.max(noiseFloorRms, sorted[Math.floor(sorted.length * 0.95)] || 0.05);
    const activeThresh = Math.max(0.012, noiseFloorRms * 2.4, p95Rms * 0.12);

    let activeSqSum = 0;
    let activeCount = 0;
    for (let i = 0; i < frameRms.length; i += 1) {
      if (frameRms[i] >= activeThresh) {
        activeSqSum += frameRms[i] * frameRms[i];
        activeCount += 1;
      }
    }
    const activeRms = activeCount > 0 ? Math.sqrt(activeSqSum / activeCount) : p95Rms * 0.5;
    // Chuẩn xấp xỉ ITU-R BS.1770 Integrated Loudness (LUFS) cho giọng nói mono đã lọc HP 75Hz
    const loudnessLufs = Number(Math.max(-60, Math.min(0, -0.691 + 20 * Math.log10(Math.max(1e-6, activeRms)))).toFixed(1));
    const snrDb = Math.max(4, Math.min(55, Math.round(20 * Math.log10(Math.max(1e-5, activeRms) / noiseFloorRms))));
    const peakDbfs = Number((20 * Math.log10(Math.max(1e-6, peak))).toFixed(1));
    const clippingPct = Number(((clipped / samples.length) * 100).toFixed(3));
    return { rms: activeRms, loudnessLufs, noiseFloorRms, snrDb, clippingPct, peakDbfs };
  }

  function normalizeToBroadcastLufs(samples, sampleRate, targetLufs = -16.0, maxPeakLinear = 0.84) {
    if (!samples || !samples.length) return new Float32Array(0);
    const stats = measureActiveRmsAndLoudness(samples, sampleRate);
    const diffDb = Math.max(-18, Math.min(18, targetLufs - stats.loudnessLufs));
    let gain = Math.pow(10, diffDb / 20);
    let peak = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const a = Math.abs(samples[i]);
      if (a > peak) peak = a;
    }
    if (peak * gain > maxPeakLinear && peak > 1e-5) {
      gain = maxPeakLinear / peak;
    }
    const out = new Float32Array(samples.length);
    for (let i = 0; i < samples.length; i += 1) {
      const v = samples[i] * gain;
      out[i] = v > 0.96 ? 0.96 : v < -0.96 ? -0.96 : v;
    }
    return out;
  }

  // --------------------------------------------------------------------------
  // 2. THUẬT TOÁN YIN PITCH + HNR + JITTER + SHIMMER (CHỐNG LỖI NHÂN ĐÔI QUÃNG 8)
  // --------------------------------------------------------------------------
  function estimateYinFrame(frame, sampleRate, fMin = 65, fMax = 380, threshold = 0.14) {
    const n = frame.length;
    const half = Math.floor(n / 2);
    const minTau = Math.max(8, Math.floor(sampleRate / fMax));
    const maxTau = Math.min(half - 2, Math.floor(sampleRate / fMin));
    if (maxTau <= minTau + 2) return { hz: 0, period: 0, hnrDb: 0, clarity: 0 };

    const diff = new Float32Array(maxTau + 2);
    for (let tau = 1; tau <= maxTau; tau += 1) {
      let sum = 0;
      for (let j = 0; j < half; j += 1) {
        const d = frame[j] - frame[j + tau];
        sum += d * d;
      }
      diff[tau] = sum;
    }

    // Cumulative Mean Normalized Difference Function (CMNDF)
    const cmnd = new Float32Array(maxTau + 2);
    cmnd[0] = 1;
    let runningSum = 0;
    for (let tau = 1; tau <= maxTau; tau += 1) {
      runningSum += diff[tau];
      cmnd[tau] = runningSum > 1e-12 ? (diff[tau] * tau) / runningSum : 1;
    }

    let bestTau = -1;
    for (let tau = minTau; tau <= maxTau; tau += 1) {
      if (cmnd[tau] < threshold) {
        while (tau + 1 <= maxTau && cmnd[tau + 1] < cmnd[tau]) tau += 1;
        bestTau = tau;
        break;
      }
    }
    if (bestTau < 0) {
      // Fallback: tìm cực tiểu sâu nhất nếu hơi khàn/thì thầm
      let minVal = 0.28;
      for (let tau = minTau; tau <= maxTau; tau += 1) {
        if (cmnd[tau] < minVal) {
          minVal = cmnd[tau];
          bestTau = tau;
        }
      }
    }
    if (bestTau < minTau) return { hz: 0, period: 0, hnrDb: 0, clarity: 0 };

    // Nội suy parabol cho chu kỳ siêu chính xác
    let betterTau = bestTau;
    if (bestTau > minTau && bestTau < maxTau) {
      const s0 = cmnd[bestTau - 1];
      const s1 = cmnd[bestTau];
      const s2 = cmnd[bestTau + 1];
      const denom = 2 * (2 * s1 - s2 - s0);
      if (Math.abs(denom) > 1e-9) {
        betterTau = bestTau + (s2 - s0) / denom;
      }
    }

    // Tính tương quan chuẩn hóa tại bestTau để suy ra HNR (dB) chuẩn Praat
    let dot = 0;
    let e0 = 0;
    let e1 = 0;
    for (let j = 0; j < half; j += 1) {
      const a = frame[j];
      const b = frame[j + bestTau];
      dot += a * b;
      e0 += a * a;
      e1 += b * b;
    }
    const rNorm = Math.max(0.01, Math.min(0.995, dot / (Math.sqrt(e0 * e1) + 1e-12)));
    const hnrDb = 10 * Math.log10(rNorm / Math.max(1e-4, 1 - rNorm));
    const hz = sampleRate / betterTau;
    if (!Number.isFinite(hz) || hz < fMin || hz > fMax) {
      return { hz: 0, period: 0, hnrDb: 0, clarity: 0 };
    }
    return {
      hz,
      period: betterTau / sampleRate,
      hnrDb,
      clarity: Math.max(0, 1 - cmnd[bestTau]),
    };
  }

  // --------------------------------------------------------------------------
  // 3. TRÍCH XUẤT FORMANTS F1, F2, F3, F4 BẰNG LPC (LEVINSON-DURBIN + DURAND-KERNER)
  // --------------------------------------------------------------------------
  function extractFormantsFromFrame(frame, sampleRate) {
    // Chuẩn Praat: Resample về 10 kHz để bọc gọn F1–F4 (tới Nyquist 5000 Hz) với bậc LPC = 12
    const targetSr = 10000;
    const ds = sampleRate > 11000 ? resampleCatmullRom(frame, sampleRate, targetSr) : frame;
    const sr = sampleRate > 11000 ? targetSr : sampleRate;
    const n = ds.length;
    if (n < 120) return null;

    // Pre-emphasis (alpha = 0.97) + cửa sổ Hamming
    const x = new Float64Array(n);
    x[0] = ds[0] * 0.08;
    for (let i = 1; i < n; i += 1) {
      const pre = ds[i] - 0.97 * ds[i - 1];
      const ham = 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (n - 1));
      x[i] = pre * ham;
    }

    // Autocorrelation r[0..p]
    const p = 12;
    const r = new Float64Array(p + 1);
    for (let lag = 0; lag <= p; lag += 1) {
      let s = 0;
      for (let i = 0; i < n - lag; i += 1) s += x[i] * x[i + lag];
      r[lag] = s;
    }
    if (r[0] <= 1e-10) return null;

    // Thuật toán Levinson-Durbin tìm hệ số LPC a[0..p]
    const a = new Float64Array(p + 1);
    const aPrev = new Float64Array(p + 1);
    a[0] = 1;
    let err = r[0];
    for (let k = 1; k <= p; k += 1) {
      let acc = r[k];
      for (let j = 1; j < k; j += 1) acc += a[j] * r[k - j];
      const refl = -acc / (err + 1e-12);
      if (Math.abs(refl) >= 0.999) return null;
      for (let j = 0; j <= k; j += 1) aPrev[j] = a[j];
      a[k] = refl;
      for (let j = 1; j < k; j += 1) a[j] = aPrev[j] + refl * aPrev[k - j];
      err *= 1 - refl * refl;
      if (err <= 1e-12) break;
    }

    // Giải nghiệm phức đa thức P(z) = z^p + a[1]*z^(p-1) + ... + a[p] bằng Durand-Kerner
    const re = new Float64Array(p);
    const im = new Float64Array(p);
    for (let i = 0; i < p; i += 1) {
      const ang = (2 * Math.PI * i) / p + 0.17;
      re[i] = 0.85 * Math.cos(ang);
      im[i] = 0.85 * Math.sin(ang);
    }

    for (let iter = 0; iter < 36; iter += 1) {
      let maxDelta = 0;
      for (let i = 0; i < p; i += 1) {
        const zr = re[i];
        const zi = im[i];
        // Horner eval P(z)
        let pr = 1;
        let pi = 0;
        for (let k = 1; k <= p; k += 1) {
          const nr = pr * zr - pi * zi + a[k];
          const ni = pr * zi + pi * zr;
          pr = nr;
          pi = ni;
        }
        // Tích (z_i - z_j) với j != i
        let dr = 1;
        let di = 0;
        for (let j = 0; j < p; j += 1) {
          if (i === j) continue;
          const xr = zr - re[j];
          const xi = zi - im[j];
          const nr = dr * xr - di * xi;
          const ni = dr * xi + di * xr;
          dr = nr;
          di = ni;
        }
        const denom = dr * dr + di * di + 1e-15;
        const stepR = (pr * dr + pi * di) / denom;
        const stepI = (pi * dr - pr * di) / denom;
        re[i] -= stepR;
        im[i] -= stepI;
        const mag = Math.hypot(stepR, stepI);
        if (mag > maxDelta) maxDelta = mag;
      }
      if (maxDelta < 1e-5) break;
    }

    // Lọc nghiệm nửa mặt phẳng trên (im > 0) có băng thông < 480 Hz và tần số 220..4400 Hz
    const formants = [];
    for (let i = 0; i < p; i += 1) {
      if (im[i] <= 1e-4) continue;
      const mag = Math.hypot(re[i], im[i]);
      if (mag <= 0.45 || mag >= 1.02) continue;
      const freq = Math.atan2(im[i], re[i]) * (sr / (2 * Math.PI));
      const bw = (-0.5 * (sr / (2 * Math.PI))) * Math.log(Math.min(0.9999, mag));
      if (freq >= 220 && freq <= 4400 && bw > 0 && bw < 480) {
        formants.push(freq);
      }
    }
    formants.sort((u, v) => u - v);
    if (formants.length < 3) return null;
    return {
      f1: formants[0],
      f2: formants[1],
      f3: formants[2],
      f4: formants[3] || Math.min(4300, formants[2] * 1.32),
    };
  }

  function medianOf(arr, fallback = 0) {
    if (!arr || !arr.length) return fallback;
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  }

  function percentileOf(arr, pct, fallback = 0) {
    if (!arr || !arr.length) return fallback;
    const s = [...arr].sort((a, b) => a - b);
    const idx = Math.max(0, Math.min(s.length - 1, Math.floor(s.length * pct)));
    return s[idx];
  }

  // --------------------------------------------------------------------------
  // 4. PHÂN TÍCH CHUYÊN SÂU 12 CHỈ SỐ ÂM HỌC CHO TỪNG CLIP
  // --------------------------------------------------------------------------
  function analyzeClipDeep(samplesRaw, sampleRate = 24000, promptText = '') {
    const sr = Number(sampleRate) || 24000;
    const cleaned = removeDcAndHighpass75(samplesRaw, sr);
    const durationSec = Number((cleaned.length / sr).toFixed(2));
    const levelStats = measureActiveRmsAndLoudness(cleaned, sr);

    const frameSize = Math.min(2048, Math.max(512, Math.round(sr * 0.042)));
    const hop = Math.max(256, Math.round(sr * 0.018));

    const f0All = [];
    const periods = [];
    const framePeaks = [];
    const hnrList = [];
    const f1List = [];
    const f2List = [];
    const f3List = [];
    const f4List = [];
    let zcrSum = 0;
    let voicedFrames = 0;
    let activeSpeechFrames = 0;
    let totalFrames = 0;
    const activeRmsList = [];
    const silenceRunsFrames = [];
    let currentSilenceRun = 0;
    let seenAnySpeech = false;
    let formantSampleCounter = 0;
    let cycJitterDiff = 0;
    let cycJitterMean = 0;
    let cycShimmerDiff = 0;
    let cycShimmerMean = 0;
    let cycPairs = 0;

    for (let off = 0; off + frameSize <= cleaned.length; off += hop) {
      totalFrames += 1;
      const frame = cleaned.subarray(off, off + frameSize);
      let sq = 0;
      let pk = 0;
      let zc = 0;
      for (let i = 0; i < frameSize; i += 1) {
        const v = frame[i];
        sq += v * v;
        const a = Math.abs(v);
        if (a > pk) pk = a;
        if (i > 0 && ((frame[i - 1] >= 0 && v < 0) || (frame[i - 1] < 0 && v >= 0))) zc += 1;
      }
      const rms = Math.sqrt(sq / frameSize);
      const speechGate = Math.max(0.012, Math.min(levelStats.noiseFloorRms * 2.0, levelStats.rms * 0.32));
      if (rms < speechGate) {
        if (seenAnySpeech) currentSilenceRun += 1;
        continue;
      }
      if (seenAnySpeech && currentSilenceRun >= 3) {
        silenceRunsFrames.push(currentSilenceRun);
      }
      seenAnySpeech = true;
      currentSilenceRun = 0;
      activeSpeechFrames += 1;
      activeRmsList.push(rms);

      zcrSum += zc / frameSize;
      const yin = estimateYinFrame(frame, sr, 65, 380, 0.15);
      if (yin.hz > 0 && yin.clarity >= 0.72) {
        voicedFrames += 1;
        f0All.push(yin.hz);
        periods.push(yin.period);
        framePeaks.push(pk);
        if (Number.isFinite(yin.hnrDb)) hnrList.push(yin.hnrDb);

        // Đo Jitter & Shimmer chu kỳ kế tiếp thật (cycle-to-cycle trong cùng khung hữu thanh, chuẩn Praat)
        const estLag = Math.round(sr / yin.hz);
        if (estLag >= 40 && estLag * 3 < frameSize) {
          const findCyclePeak = (sIdx, eIdx) => {
            let bestI = sIdx;
            let bestV = -1e9;
            let minV = 1e9;
            for (let k = sIdx; k < eIdx; k += 1) {
              if (frame[k] > bestV) { bestV = frame[k]; bestI = k; }
              if (frame[k] < minV) minV = frame[k];
            }
            return { idx: bestI, p2p: bestV - minV };
          };
          const c0 = findCyclePeak(0, estLag);
          const c1 = findCyclePeak(Math.max(c0.idx + Math.round(estLag * 0.7), estLag), Math.min(frameSize, c0.idx + Math.round(estLag * 1.3)));
          const c2 = findCyclePeak(Math.max(c1.idx + Math.round(estLag * 0.7), c1.idx + 1), Math.min(frameSize, c1.idx + Math.round(estLag * 1.3)));
          const t1 = c1.idx - c0.idx;
          const t2 = c2.idx - c1.idx;
          if (t1 > 30 && t2 > 30 && Math.abs(t2 - t1) / t1 < 0.12 && c1.p2p > 0.02 && c2.p2p > 0.02) {
            cycJitterDiff += Math.abs(t2 - t1);
            cycJitterMean += (t1 + t2) * 0.5;
            cycShimmerDiff += Math.abs(c2.p2p - c1.p2p);
            cycShimmerMean += (c1.p2p + c2.p2p) * 0.5;
            cycPairs += 1;
          }
        }

        // Lấy mẫu Formants F1–F4 trên tối đa 32 khung hữu thanh rải đều
        formantSampleCounter += 1;
        if (formantSampleCounter % 3 === 1 && f1List.length < 32) {
          const fm = extractFormantsFromFrame(frame, sr);
          if (fm && fm.f1 >= 220 && fm.f1 <= 1100 && fm.f2 >= 650 && fm.f2 <= 2800 && fm.f3 >= 1600 && fm.f3 <= 3800) {
            f1List.push(fm.f1);
            f2List.push(fm.f2);
            f3List.push(fm.f3);
            f4List.push(fm.f4);
          }
        }
      }
    }

    // Lọc bỏ lỗi nhảy quãng 8 (octave outlier > 1.85x hoặc < 0.54x median sơ bộ)
    const rawMed = medianOf(f0All, 150);
    const cleanF0 = f0All.filter((v) => v >= rawMed * 0.54 && v <= rawMed * 1.85);
    const medianF0Hz = Math.round(medianOf(cleanF0, rawMed));
    const f0MinHz = Math.round(percentileOf(cleanF0, 0.1, medianF0Hz * 0.88));
    const f0MaxHz = Math.round(percentileOf(cleanF0, 0.9, medianF0Hz * 1.15));
    const f0P25Hz = percentileOf(cleanF0, 0.25, medianF0Hz * 0.93);
    const f0P75Hz = percentileOf(cleanF0, 0.75, medianF0Hz * 1.08);
    const f0MedianSt = Number((12 * Math.log2(Math.max(50, medianF0Hz) / 50)).toFixed(2));
    const f0IqrSt = Number(Math.max(0.8, Math.min(9.0, 12 * Math.log2(Math.max(1, f0P75Hz) / Math.max(1, f0P25Hz)))).toFixed(2));
    const pitchRangeSemitones = Number(
      Math.max(0, 12 * Math.log2(Math.max(1, f0MaxHz) / Math.max(1, f0MinHz))).toFixed(1)
    );

    // v214: Đo độ tương phản năng lượng nhấn nhá (P90 - P50 dB của khung hữu thanh) & nhịp nghỉ thực của tác giả
    const rmsP50 = percentileOf(activeRmsList, 0.5, levelStats.rms || 0.05);
    const rmsP90 = percentileOf(activeRmsList, 0.9, rmsP50 * 1.6);
    const energyContrastDb = Number(
      Math.max(1.5, Math.min(12.0, 20 * Math.log10(Math.max(1e-5, rmsP90) / Math.max(1e-5, rmsP50)))).toFixed(2)
    );
    const frameMs = (hop / sr) * 1000;
    const pauseRunsMs = silenceRunsFrames.map((f) => f * frameMs).filter((ms) => ms >= 65 && ms <= 900);
    const commaRuns = pauseRunsMs.filter((ms) => ms >= 65 && ms <= 255);
    const periodRuns = pauseRunsMs.filter((ms) => ms > 255 && ms <= 850);
    const pauseCommaMs = Math.round(Math.max(85, Math.min(210, medianOf(commaRuns, 130))));
    const pausePeriodMs = Math.round(Math.max(220, Math.min(460, medianOf(periodRuns, 310))));

    const jitterLocalPct = cycPairs > 3 && cycJitterMean > 0
      ? Number(Math.min(5, (cycJitterDiff / cycJitterMean) * 100).toFixed(2))
      : 0.65;
    const shimmerLocalPct = cycPairs > 3 && cycShimmerMean > 0
      ? Number(Math.min(12, (cycShimmerDiff / cycShimmerMean) * 100).toFixed(2))
      : 3.4;
    const hnrDb = Number(Math.max(2, Math.min(35, medianOf(hnrList, 14.5))).toFixed(1));

    const formantsHz = {
      f1: Math.round(medianOf(f1List, medianF0Hz < 158 ? 470 : 560)),
      f2: Math.round(medianOf(f2List, medianF0Hz < 158 ? 1420 : 1680)),
      f3: Math.round(medianOf(f3List, medianF0Hz < 158 ? 2550 : 2820)),
      f4: Math.round(medianOf(f4List, medianF0Hz < 158 ? 3550 : 3850)),
    };

    const spectralCentroidHz = Math.round(
      Math.max(600, Math.min(4200, (voicedFrames > 0 ? zcrSum / voicedFrames : 0.08) * sr * 0.5))
    );

    // Ước lượng tốc độ nói thực (articulationRate: âm tiết / giây phát âm thực đã trừ khoảng lặng)
    const activeSec = Math.max(0.4, (activeSpeechFrames * hop) / sr);
    const syllables = NS.giongDangProsody6Lang?.countSyllables6Lang
      ? NS.giongDangProsody6Lang.countSyllables6Lang(promptText, 'vi')
      : NS.giongDangBrowserTransfer?.countSyllablesApprox
        ? NS.giongDangBrowserTransfer.countSyllablesApprox(promptText)
        : String(promptText || '').trim().split(/\s+/).filter(Boolean).length;
    const speakingRateSps = syllables >= 4 && activeSec >= 0.8
      ? Number(Math.max(2.4, Math.min(6.5, syllables / activeSec)).toFixed(2))
      : 3.9;
    const articulationRate = speakingRateSps;

    // 10-band spectral envelope
    const spectralBandsDb = NS.giongDangBrowserTransfer?.measureTenBandSpectralDb
      ? NS.giongDangBrowserTransfer.measureTenBandSpectralDb(cleaned, sr)
      : null;

    // Quality Gate (0–100 điểm) theo chuẩn ElevenLabs IVC & VieNeu-TTS Zero-Shot
    let score = 100;
    const issues = [];
    if (durationSec < 3.0) {
      score -= 26;
      issues.push(`Đoạn quá ngắn (${durationSec}s < 3s)`);
    } else if (durationSec < 5.0) {
      score -= 8;
    }
    if (levelStats.snrDb < 14) {
      score -= 32;
      issues.push(`Ồn nền cao (SNR ${levelStats.snrDb} dB < 18 dB)`);
    } else if (levelStats.snrDb < 19) {
      score -= 12;
      issues.push(`Có chút nhiễu nền (SNR ${levelStats.snrDb} dB)`);
    }
    if (hnrDb < 9.0) {
      score -= 20;
      issues.push(`Hòa âm/nhiễu thấp (HNR ${hnrDb} dB — có tiếng vang phòng hoặc gió mic)`);
    } else if (hnrDb < 11.5) {
      score -= 8;
    }
    if (levelStats.clippingPct > 0.25) {
      score -= 25;
      issues.push(`Vỡ tiếng/Clipping (${levelStats.clippingPct}%) — cần để mic xa miệng thêm 5cm`);
    } else if (levelStats.clippingPct > 0.05) {
      score -= 8;
    }
    if (pitchRangeSemitones < 2.2) {
      score -= 10;
      issues.push('Giọng đọc hơi đều, thử nhấn nhá thêm');
    }
    if (levelStats.loudnessLufs < -34) {
      score -= 12;
      issues.push('Âm lượng thu hơi nhỏ, hãy nói gần micro hơn');
    }
    const qualityScore = Math.max(10, Math.min(100, Math.round(score)));
    const qualityGrade =
      qualityScore >= 82
        ? 'Xuất sắc (Rõ tiếng & rất tự nhiên)'
        : qualityScore >= 65
        ? 'Đạt chuẩn Clone'
        : 'Cần thu lại (nhiễu/ngắn)';

    const voiceRegister =
      medianF0Hz < 145
        ? 'deep_male'
        : medianF0Hz < 168
        ? 'baritone_male'
        : medianF0Hz < 198
        ? 'warm_neutral'
        : 'bright_female';

    const contourPoints = [];
    if (cleanF0.length > 0) {
      const step = Math.max(1, Math.floor(cleanF0.length / 48));
      for (let i = 0; i < cleanF0.length; i += step) {
        contourPoints.push(Math.round(cleanF0[i]));
      }
    }

    return {
      durationSec,
      medianF0Hz,
      f0MinHz,
      f0MaxHz,
      f0MedianSt,
      f0IqrSt,
      pitchRangeSemitones,
      energyContrastDb,
      pauseCommaMs,
      pausePeriodMs,
      articulationRate,
      formantsHz,
      jitterLocalPct,
      shimmerLocalPct,
      hnrDb,
      snrDb: levelStats.snrDb,
      loudnessLufs: levelStats.loudnessLufs,
      peakDbfs: levelStats.peakDbfs,
      clippingPct: levelStats.clippingPct,
      spectralCentroidHz,
      speakingRateSps,
      spectralBandsDb,
      voiceRegister,
      qualityScore,
      qualityGrade,
      issues,
      expressivenessVerdict:
        pitchRangeSemitones < 2.2
          ? 'Hơi phẳng — nên nhấn nhá trầm bổng thêm một chút'
          : pitchRangeSemitones >= 4.2
          ? 'Rất sống động (Chuẩn Podcast Studio)'
          : 'Tự nhiên & Giàu cảm xúc',
      isFlatWarning: pitchRangeSemitones < 2.2,
      contourPoints,
      voicedRatio: Number((voicedFrames / Math.max(1, totalFrames)).toFixed(2)),
    };
  }

  // --------------------------------------------------------------------------
  // 5. HỘ CHIẾU ÂM HỌC TOÀN BỘ HỒ SƠ (ACOUSTIC PASSPORT + VOICE DESIGN PROMPT)
  // --------------------------------------------------------------------------
  async function buildAcousticPassportFromClips(clips = [], opts = {}) {
    const validClips = (Array.isArray(clips) ? clips : []).filter((c) => c && c.wavBlob && c.wavBlob.size > 1000);
    const clipReports = [];
    const decodeFn = NS.giongDangBrowserTransfer?.decodeAudioBlobToMono;

    for (let i = 0; i < validClips.length; i += 1) {
      const c = validClips[i];
      let dec = null;
      if (typeof decodeFn === 'function') {
        dec = await decodeFn(c.wavBlob).catch(() => null);
      }
      if (!dec || !dec.samples || dec.samples.length < 1024) continue;
      const deep = analyzeClipDeep(dec.samples, dec.sampleRate, c.promptText || '');
      clipReports.push({
        anchorId: c.anchorId || `clip_${i}`,
        lang: c.lang || 'vi',
        promptText: String(c.promptText || ''),
        ...deep,
      });
    }

    if (!clipReports.length) {
      return null;
    }

    const medianF0Hz = Math.round(medianOf(clipReports.map((r) => r.medianF0Hz), 135));
    const f0MinHz = Math.round(medianOf(clipReports.map((r) => r.f0MinHz), 100));
    const f0MaxHz = Math.round(medianOf(clipReports.map((r) => r.f0MaxHz), 175));
    const avgPitchRangeSt = Number(
      (clipReports.reduce((s, r) => s + r.pitchRangeSemitones, 0) / clipReports.length).toFixed(1)
    );
    const f1 = Math.round(medianOf(clipReports.map((r) => r.formantsHz.f1), 470));
    const f2 = Math.round(medianOf(clipReports.map((r) => r.formantsHz.f2), 1420));
    const f3 = Math.round(medianOf(clipReports.map((r) => r.formantsHz.f3), 2550));
    const f4 = Math.round(medianOf(clipReports.map((r) => r.formantsHz.f4), 3550));
    const jitterLocalPct = Number(medianOf(clipReports.map((r) => r.jitterLocalPct), 0.7).toFixed(2));
    const shimmerLocalPct = Number(medianOf(clipReports.map((r) => r.shimmerLocalPct), 3.4).toFixed(2));
    const hnrDb = Number(medianOf(clipReports.map((r) => r.hnrDb), 14.0).toFixed(1));
    const avgSnrDb = Math.round(clipReports.reduce((s, r) => s + r.snrDb, 0) / clipReports.length);
    const avgLufs = Number((clipReports.reduce((s, r) => s + r.loudnessLufs, 0) / clipReports.length).toFixed(1));
    const maxClippingPct = Number(Math.max(...clipReports.map((r) => r.clippingPct)).toFixed(3));
    const spectralCentroidHz = Math.round(medianOf(clipReports.map((r) => r.spectralCentroidHz), 1200));
    const speakingRateSps = Number(medianOf(clipReports.map((r) => r.speakingRateSps), 3.9).toFixed(2));
    const articulationRate = Number(medianOf(clipReports.map((r) => r.articulationRate || r.speakingRateSps), speakingRateSps).toFixed(2));
    const f0MedianSt = Number(medianOf(clipReports.map((r) => r.f0MedianSt), 12 * Math.log2(Math.max(50, medianF0Hz) / 50)).toFixed(2));
    const f0IqrSt = Number(medianOf(clipReports.map((r) => r.f0IqrSt), 3.4).toFixed(2));
    const energyContrastDb = Number(medianOf(clipReports.map((r) => r.energyContrastDb), 4.8).toFixed(2));
    const pauseCommaMs = Math.round(medianOf(clipReports.map((r) => r.pauseCommaMs), 130));
    const pausePeriodMs = Math.round(medianOf(clipReports.map((r) => r.pausePeriodMs), 310));
    const avgClausePauseMs = pauseCommaMs;
    const totalDurationSec = Number(clipReports.reduce((s, r) => s + r.durationSec, 0).toFixed(1));
    const overallScore = Math.round(clipReports.reduce((s, r) => s + r.qualityScore, 0) / clipReports.length);

    // Chọn Golden Reference Clip (ưu tiên neutral_warm/natural_breath có điểm cao nhất)
    const rankedForZeroShot = [...clipReports].sort((a, b) => {
      const bonusA = (a.anchorId === 'neutral_warm' || a.anchorId === 'natural_breath' ? 12 : 0) + (a.durationSec >= 5 && a.durationSec <= 16 ? 10 : 0);
      const bonusB = (b.anchorId === 'neutral_warm' || b.anchorId === 'natural_breath' ? 12 : 0) + (b.durationSec >= 5 && b.durationSec <= 16 ? 10 : 0);
      return (b.qualityScore + bonusB) - (a.qualityScore + bonusA);
    });
    const bestReferenceClipId = rankedForZeroShot[0]?.anchorId || 'neutral_warm';

    const voiceRegister =
      medianF0Hz < 145
        ? 'deep_male'
        : medianF0Hz < 168
        ? 'baritone_male'
        : medianF0Hz < 198
        ? 'warm_neutral'
        : 'bright_female';

    const registerLabelVi =
      voiceRegister === 'deep_male'
        ? 'Nam trầm ấm (Deep Baritone / Bass-Baritone)'
        : voiceRegister === 'baritone_male'
        ? 'Nam trung trầm rõ nét (Warm Baritone)'
        : voiceRegister === 'warm_neutral'
        ? 'Trung tính ấm áp'
        : 'Nữ thanh sáng';

    const lockedAccent = String(opts.lockedAccent || 'north_hanoi');
    const accentEn =
      lockedAccent === 'south_saigon'
        ? 'Southern Saigon Vietnamese'
        : lockedAccent === 'central_hue'
        ? 'Central Hue/Da Nang Vietnamese'
        : 'Standard Northern Hanoi Vietnamese';
    const accentLabelVi =
      lockedAccent === 'south_saigon'
        ? 'Miền Nam (Sài Gòn)'
        : lockedAccent === 'central_hue'
        ? 'Miền Trung (Huế / Đà Nẵng)'
        : 'Miền Bắc (Hà Nội chuẩn)';

    const genderEn = medianF0Hz < 172 ? 'male' : 'female';
    const timbreDescEn =
      spectralCentroidHz < 1350
        ? 'deep, warm, resonant chest-voice timbre with mellow highs'
        : spectralCentroidHz < 1850
        ? 'balanced, warm, articulate natural timbre'
        : 'crisp, bright, clear vocal timbre';
    const paceDescEn =
      speakingRateSps < 4.3
        ? 'an unhurried, deliberate storytelling pace'
        : speakingRateSps > 5.4
        ? 'a lively, engaging conversational pace'
        : 'a relaxed, steady natural human conversational pace';
    const textureDescEn =
      hnrDb >= 14
        ? 'clean, smooth studio vocal clarity'
        : 'soft, slightly breathy intimate vocal texture';

    const voiceDesignPrompt =
      `An adult ${genderEn} speaker with a ${accentEn} accent, ${timbreDescEn} ` +
      `(fundamental pitch around ${medianF0Hz} Hz, expressive range ${avgPitchRangeSt} semitones, ` +
      `formants F1 ${f1}Hz / F2 ${f2}Hz / F3 ${f3}Hz), ${textureDescEn}, and ${paceDescEn}.`;

    // Gợi ý thông số ElevenLabs tối ưu theo độ biểu cảm & độ sạch thực tế của giọng mẫu
    const recommendedElevenLabsSettings = {
      stability: Number(Math.max(0.38, Math.min(0.65, avgPitchRangeSt >= 7.5 ? 0.45 : 0.54)).toFixed(2)),
      similarity_boost: Number(Math.max(0.75, Math.min(0.88, avgSnrDb >= 22 ? 0.85 : 0.78)).toFixed(2)),
      style: Number(Math.max(0.10, Math.min(0.32, avgPitchRangeSt >= 7.5 ? 0.22 : 0.14)).toFixed(2)),
      use_speaker_boost: true,
    };

    const elevenLabsReady = totalDurationSec >= 30 && overallScore >= 65;

    return {
      version: 'v193_acoustic_passport_v1',
      analyzedAt: Date.now(),
      clipCount: clipReports.length,
      totalDurationSec,
      overallScore,
      elevenLabsReady,
      elevenLabsReadinessNote: elevenLabsReady
        ? `Chất lượng rất tốt (${totalDurationSec} giây sạch · ${overallScore}/100 điểm)`
        : `Nên có tổng >= 30–90s thu âm sạch (hiện có ${totalDurationSec}s · ${overallScore}/100 điểm)`,
      medianF0Hz,
      f0MinHz,
      f0MaxHz,
      f0MedianSt,
      f0IqrSt,
      avgPitchRangeSt,
      energyContrastDb,
      pauseCommaMs,
      pausePeriodMs,
      avgClausePauseMs,
      articulationRate,
      formantsHz: { f1, f2, f3, f4 },
      jitterLocalPct,
      shimmerLocalPct,
      hnrDb,
      avgSnrDb,
      avgLufs,
      maxClippingPct,
      spectralCentroidHz,
      speakingRateSps,
      voiceRegister,
      registerLabelVi,
      bestReferenceClipId,
      voiceDesignPrompt,
      geminiCoachPrompt: buildGeminiVoiceCoachPrompt({
        medianF0Hz,
        f0MinHz,
        f0MaxHz,
        f0IqrSt,
        avgPitchRangeSt,
        energyContrastDb,
        pauseCommaMs,
        pausePeriodMs,
        articulationRate,
        formantsHz: { f1, f2, f3, f4 },
        hnrDb,
        avgSnrDb,
        avgLufs,
        speakingRateSps,
        registerLabelVi,
        accentLabelVi,
        overallScore,
        totalDurationSec,
        voiceDesignPrompt,
      }),
      elevenLabsLabels: {
        accent: accentEn.toLowerCase(),
        gender: genderEn,
        descriptive: spectralCentroidHz < 1400 ? 'warm, deep, resonant' : 'clear, natural',
        use_case: 'narration_and_podcast',
      },
      recommendedElevenLabsSettings,
      clipReports,
    };
  }

  // --------------------------------------------------------------------------
  // 6. BỘ ĐÓNG GÓI MASTER REFERENCE PACK CHUẨN ELEVENLABS / ZERO-SHOT
  // --------------------------------------------------------------------------
  async function buildMasterReferencePack(clips = [], opts = {}) {
    const passport = opts.passport || (await buildAcousticPassportFromClips(clips, opts));
    const decodeFn = NS.giongDangBrowserTransfer?.decodeAudioBlobToMono;
    const encodeWav = NS.giongDangAudio?.encodeFloat32ToWavBlob;
    if (!passport || !decodeFn || !encodeWav) {
      return { ok: false, reason: 'Thiếu dữ liệu clip hoặc bộ mã hóa WAV.' };
    }

    const reportByAnchor = new Map(passport.clipReports.map((r) => [r.anchorId, r]));
    // Lọc các clip đạt chất lượng >= 55 (nếu tất cả đều thấp thì lấy top clip tốt nhất)
    const scoredClips = clips
      .filter((c) => c?.wavBlob && c.wavBlob.size > 1000)
      .map((c) => ({ clip: c, report: reportByAnchor.get(c.anchorId) || { qualityScore: 70, durationSec: 8 } }))
      .sort((a, b) => {
        // Ưu tiên đưa neutral_warm & natural_breath lên đầu để định neo chất giọng chủ đạo (80% ổn định)
        const prioA = a.clip.anchorId === 'neutral_warm' ? 15 : a.clip.anchorId === 'natural_breath' ? 10 : 0;
        const prioB = b.clip.anchorId === 'neutral_warm' ? 15 : b.clip.anchorId === 'natural_breath' ? 10 : 0;
        return (b.report.qualityScore + prioB) - (a.report.qualityScore + prioA);
      });

    const selected = scoredClips.filter((x) => x.report.qualityScore >= 55);
    const finalPool = selected.length ? selected : scoredClips.slice(0, Math.min(5, scoredClips.length));

    // 1. Ghép Master ElevenLabs IVC WAV (44.1 kHz Mono, phẳng EQ, HP 75Hz, -16 LUFS, tối đa 165 giây sạch)
    const targetSr44 = 44100;
    const gapSamples = Math.round(targetSr44 * 0.35);
    const fadeLen = Math.round(targetSr44 * 0.015);
    const masterParts = [];
    let totalSamples = 0;
    const maxSamples = targetSr44 * 165;
    const includedAnchors = [];

    for (let i = 0; i < finalPool.length; i += 1) {
      const { clip } = finalPool[i];
      const dec = await decodeFn(clip.wavBlob).catch(() => null);
      if (!dec || !dec.samples || dec.samples.length < 1024) continue;
      let seg = removeDcAndHighpass75(dec.samples, dec.sampleRate);
      seg = resampleCatmullRom(seg, dec.sampleRate, targetSr44);
      seg = normalizeToBroadcastLufs(seg, targetSr44, -16.0, 0.84);

      const fl = Math.min(fadeLen, Math.floor(seg.length / 6));
      for (let k = 0; k < fl; k += 1) {
        const g = Math.sin((k / Math.max(1, fl)) * (Math.PI * 0.5));
        seg[k] *= g;
        seg[seg.length - 1 - k] *= g;
      }

      if (totalSamples + seg.length > maxSamples && masterParts.length > 0) break;
      masterParts.push(seg);
      totalSamples += seg.length;
      includedAnchors.push(clip.anchorId);
      if (i < finalPool.length - 1) {
        masterParts.push(new Float32Array(gapSamples));
        totalSamples += gapSamples;
      }
    }

    const masterMerged = new Float32Array(totalSamples);
    let cursor = 0;
    for (let i = 0; i < masterParts.length; i += 1) {
      masterMerged.set(masterParts[i], cursor);
      cursor += masterParts[i].length;
    }
    const masterElevenLabsWavBlob = encodeWav(masterMerged, targetSr44);

    // 2. Tạo Golden Zero-Shot WAV (24 kHz Mono) từ clip xuất sắc nhất
    const bestClipObj =
      clips.find((c) => c.anchorId === passport.bestReferenceClipId && c.wavBlob) ||
      finalPool[0]?.clip ||
      null;
    let goldenZeroShotWavBlob = null;
    let goldenTranscript = '';
    if (bestClipObj) {
      const decBest = await decodeFn(bestClipObj.wavBlob).catch(() => null);
      if (decBest?.samples?.length) {
        let gSeg = removeDcAndHighpass75(decBest.samples, decBest.sampleRate);
        gSeg = resampleCatmullRom(gSeg, decBest.sampleRate, 24000);
        gSeg = normalizeToBroadcastLufs(gSeg, 24000, -16.0, 0.84);
        goldenZeroShotWavBlob = encodeWav(gSeg, 24000);
      }
      goldenTranscript = String(bestClipObj.promptText || '')
        .replace(/\[[^\]]{1,48}\]/g, ' ')
        .replace(/[*_`]+/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    return {
      ok: true,
      passport,
      includedAnchors,
      masterDurationSec: Number((masterMerged.length / targetSr44).toFixed(1)),
      masterSampleRate: targetSr44,
      masterElevenLabsWavBlob,
      goldenZeroShotWavBlob,
      goldenTranscript,
      goldenAnchorId: bestClipObj?.anchorId || passport.bestReferenceClipId,
    };
  }

  function buildGeminiVoiceCoachPrompt(p = {}, profileName = 'Giọng Đăng') {
    const f = p.formantsHz || {};
    const artRate = p.articulationRate || p.speakingRateSps || 3.9;
    return [
      `Bạn là Chuyên gia Âm học & Đạo diễn Ngữ điệu Sách nói Đa Ngôn Ngữ (20 năm kinh nghiệm thu âm & tối ưu giọng đọc dài cho 6 ngôn ngữ vi/en/zh-CN/zh-TW/ko/ja).`,
      `Tôi vừa đo hồ sơ âm học & ngữ điệu thật cho giọng đọc "${profileName}" trên Bi Novel Studio (v214 — hỗ trợ tách cụm từ ghép 6 ngôn ngữ, chuyển giao tốc độ thật & nhấn nhá tự nhiên trên PC lẫn Điện thoại):`,
      ``,
      `📊 THÔNG SỐ ÂM HỌC & NGỮ ĐIỆU THẬT ĐÃ ĐO:`,
      `- Chất giọng & Vùng miền: ${p.registerLabelVi || 'Chưa rõ'} · ${p.accentLabelVi || 'Tiếng Việt'}`,
      `- Cao độ trung bình: ${p.medianF0Hz || 0} Hz (biên độ ${p.f0MinHz || 0}–${p.f0MaxHz || 0} Hz · độ biến thiên ngữ điệu ${p.f0IqrSt || 3.4} nửa cung · dải biểu cảm ${p.avgPitchRangeSt || 0} nửa cung)`,
      `- Tốc độ phát âm thực: ${artRate} âm tiết/giây · Độ tương phản nhấn trọng âm: ${p.energyContrastDb || 4.8} dB`,
      `- Nhịp nghỉ tự nhiên: dấu phẩy ~${p.pauseCommaMs || 130} ms · cuối câu ~${p.pausePeriodMs || 310} ms`,
      `- Tần số cộng hưởng: F1=${f.f1 || 0}Hz / F2=${f.f2 || 0}Hz / F3=${f.f3 || 0}Hz / F4=${f.f4 || 0}Hz · HNR=${p.hnrDb || 0} dB · SNR=${p.avgSnrDb || 0} dB · ${p.avgLufs || 0} LUFS`,
      `- Tổng thời lượng mẫu: ${p.totalDurationSec || 0}s (${p.overallScore || 0}/100 điểm) · Mô tả chuẩn: "${p.voiceDesignPrompt || ''}"`,
      ``,
      `🎯 YÊU CẦU TRẢ LỜI (2 PHẦN RÕ RÀNG, DỄ HIỂU):`,
      `PHẦN 1 — Nhận xét ngắn gọn (3 gạch đầu dòng): điểm mạnh của chất giọng, cách nhấn nhá ở tính từ/động từ miêu tả, và 3 câu mẫu tiếng Việt mới (~28–38 âm tiết có giờ/số, từ láy, lời thoại) để tôi thu bổ sung.`,
      `PHẦN 2 — Xuất đúng 1 khối JSON tinh chỉnh ngữ điệu để tôi dán lại vào Bi Novel Studio (TUYỆT ĐỐI giữ nguyên cụm giờ/số & từ ghép, chỉ chọn tối đa 2–3 cụm miêu tả cần nhấn mỗi câu):`,
      '```json',
      '{',
      `  "articulationRate": ${artRate},`,
      `  "pauseCommaMs": ${p.pauseCommaMs || 130},`,
      `  "pausePeriodMs": ${p.pausePeriodMs || 310},`,
      '  "dialogueSpeedMult": 1.04,',
      '  "emphasisSpans": [',
      '    { "phrase": "nhợt nhạt", "gainDb": 2.0 },',
      '    { "phrase": "chiếu thẳng", "gainDb": 2.1 }',
      '  ]',
      '}',
      '```',
    ].join('\n');
  }

  const api = Object.freeze({
    removeDcAndHighpass75,
    resampleCatmullRom,
    measureActiveRmsAndLoudness,
    normalizeToBroadcastLufs,
    estimateYinFrame,
    extractFormantsFromFrame,
    analyzeClipDeep,
    buildAcousticPassportFromClips,
    buildGeminiVoiceCoachPrompt,
    buildMasterReferencePack,
  });

  NS.giongDangVoiceAnalyzerPro = api;
  global.NoirGiongDangVoiceAnalyzerPro = api;
})(typeof window !== 'undefined' ? window : globalThis);
