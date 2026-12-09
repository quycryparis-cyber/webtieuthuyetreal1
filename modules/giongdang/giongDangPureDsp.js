/**
 * ============================================================================
 * 🎛️ GIỌNG ĐĂNG — LÕI XỬ LÝ ÂM THANH THUẦN JS (ZERO WEBAUDIO, WORKER-SAFE) (v203)
 * (modules/giongdang/giongDangPureDsp.js)
 * ============================================================================
 * Chạy đồng nhất trong Web Worker, Main Thread và Node.js (0 phụ thuộc AudioContext):
 *  1. decodeWavPcm16Sync(): giải mã WAV PCM16/PCM32F thuần DataView.
 *  2. trimSilenceVietnamese(): Dual-Gate (-46 dBFS & peak 0.015) + hangover bắt buộc
 *     35ms đầu / 65ms đuôi bảo toàn phụ âm & 6 thanh điệu tiếng Việt + fade 8/10ms.
 *  3. applyFormantBiquad10Band(): 10 băng lọc Peaking Biquad Direct Form II Transposed
 *     + Highpass 72Hz nhẹ khớp đặc trưng âm sắc `.giongdang.zip`.
 *  4. pitchShiftWsola(): Pure-JS WSOLA (kẹp ±2.0 semitones, bypass <= 0.45 st) giữ tốc độ 1.0x.
 *  5. normalizeLoudnessClamped(): chuẩn hóa -18 LUFS kẹp gain [-6, +8 dB] + soft limiter.
 *  6. generateRoomTonePause(): nền nhiễu hồng êm -62 dBFS cho khoảng nghỉ 280–750ms.
 *  7. crossfadeJoin() + resampleLinear() + float32ToInt16() + buildWavHeader44().
 * ============================================================================
 */
(function initGiongDangPureDsp(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const DSP_VERSION = 'pure_dsp_v1';
  const TIMBRE_BAND_FREQS = Object.freeze([120, 220, 380, 620, 1000, 1600, 2500, 3800, 5600, 8000]);

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function decodeWavPcm16Sync(arrayBuffer) {
    try {
      if (!arrayBuffer || arrayBuffer.byteLength < 44) return null;
      const view = new DataView(arrayBuffer);
      const riff = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
      const wave = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
      if (riff !== 'RIFF' || wave !== 'WAVE') return null;

      let offset = 12;
      let audioFormat = 1;
      let numChannels = 1;
      let sampleRate = 22050;
      let bitsPerSample = 16;
      let dataOffset = -1;
      let dataSize = 0;

      while (offset + 8 <= view.byteLength) {
        const id = String.fromCharCode(
          view.getUint8(offset),
          view.getUint8(offset + 1),
          view.getUint8(offset + 2),
          view.getUint8(offset + 3)
        );
        const size = view.getUint32(offset + 4, true);
        if (id === 'fmt ') {
          audioFormat = view.getUint16(offset + 8, true) || 1;
          numChannels = Math.max(1, view.getUint16(offset + 10, true) || 1);
          sampleRate = view.getUint32(offset + 12, true) || 22050;
          bitsPerSample = view.getUint16(offset + 22, true) || 16;
        } else if (id === 'data') {
          dataOffset = offset + 8;
          dataSize = Math.min(size, view.byteLength - dataOffset);
          break;
        }
        offset += 8 + size + (size % 2);
      }

      if (dataOffset < 0 || dataSize <= 0) return null;
      const bytesPerSample = Math.max(1, Math.floor(bitsPerSample / 8));
      const totalFrames = Math.floor(dataSize / (bytesPerSample * numChannels));
      if (totalFrames <= 0) return null;

      const mono = new Float32Array(totalFrames);
      if (audioFormat === 3 && bitsPerSample === 32) {
        for (let i = 0; i < totalFrames; i += 1) {
          let sum = 0;
          for (let ch = 0; ch < numChannels; ch += 1) {
            const p = dataOffset + (i * numChannels + ch) * 4;
            sum += view.getFloat32(p, true);
          }
          mono[i] = clamp(sum / numChannels, -1, 1);
        }
      } else if (bitsPerSample === 16) {
        for (let i = 0; i < totalFrames; i += 1) {
          let sum = 0;
          for (let ch = 0; ch < numChannels; ch += 1) {
            const p = dataOffset + (i * numChannels + ch) * 2;
            sum += view.getInt16(p, true) / 32768;
          }
          mono[i] = sum / numChannels;
        }
      } else {
        return null;
      }
      return { samples: mono, sampleRate };
    } catch (_e) {
      return null;
    }
  }

  /**
   * Cắt khoảng lặng thừa đầu/cuối an toàn cho 6 thanh điệu & phụ âm tiếng Việt:
   * - Cửa sổ RMS 10ms, bước 5ms
   * - Dual-gate: rms < 0.0050 (-46 dBFS) AND peak < 0.015
   * - Hangover bắt buộc: 35ms đầu (kh-, th-, ph-, s-) & 65ms đuôi (-p, -t, -c, -ch)
   * - Raised-cosine fade: 8ms đầu / 10ms cuối
   */
  function trimSilenceVietnamese(samples, sampleRate = 22050, opts = {}) {
    if (!samples || samples.length < 32) return samples || new Float32Array(0);
    const sr = Math.max(8000, Number(sampleRate) || 22050);
    // v214 (chốt Gemini Neon Cao): Dynamic Silence Trim -42 dBFS (rmsGate=0.0079), đuôi 24–34ms + cosine fade 8/10ms
    const rmsGate = Number(opts.rmsGate) || 0.0079;
    const peakGate = Number(opts.peakGate) || 0.018;
    const leadSamples = Math.round((Number(opts.leadMs ?? 24) / 1000) * sr);
    const trailSamples = Math.round((Number(opts.trailMs ?? 34) / 1000) * sr);
    const win = Math.max(32, Math.round(sr * 0.01));
    const hop = Math.max(16, Math.round(sr * 0.005));

    let firstActive = -1;
    let lastActive = -1;
    const len = samples.length;

    for (let pos = 0; pos < len; pos += hop) {
      const end = Math.min(len, pos + win);
      let sumSq = 0;
      let peak = 0;
      for (let i = pos; i < end; i += 1) {
        const v = samples[i];
        const av = v < 0 ? -v : v;
        if (av > peak) peak = av;
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / Math.max(1, end - pos));
      if (rms >= rmsGate || peak >= peakGate) {
        if (firstActive < 0) firstActive = pos;
        lastActive = end;
      }
    }

    if (firstActive < 0 || lastActive <= firstActive) {
      return samples.slice();
    }

    const start = Math.max(0, firstActive - leadSamples);
    const end = Math.min(len, lastActive + trailSamples);
    const out = samples.slice(start, end);

    const fadeIn = Math.min(Math.round((Number(opts.fadeInMs ?? 8) / 1000) * sr), Math.floor(out.length / 4));
    const fadeOut = Math.min(Math.round((Number(opts.fadeOutMs ?? 10) / 1000) * sr), Math.floor(out.length / 4));

    for (let i = 0; i < fadeIn; i += 1) {
      const w = 0.5 - 0.5 * Math.cos((Math.PI * i) / Math.max(1, fadeIn));
      out[i] *= w;
    }
    for (let i = 0; i < fadeOut; i += 1) {
      const w = 0.5 - 0.5 * Math.cos((Math.PI * i) / Math.max(1, fadeOut));
      out[out.length - 1 - i] *= w;
    }
    return out;
  }

  function applyBiquadDf2t(buf, b0, b1, b2, a1, a2) {
    let z1 = 0;
    let z2 = 0;
    const n = buf.length;
    for (let i = 0; i < n; i += 1) {
      const x = buf[i];
      const y = b0 * x + z1;
      z1 = b1 * x - a1 * y + z2;
      z2 = b2 * x - a2 * y;
      buf[i] = y;
    }
  }

  function applyHighpassBiquad(buf, sampleRate, freqHz = 72, q = 0.707) {
    if (freqHz <= 10 || freqHz >= sampleRate * 0.45) return;
    const w0 = (2 * Math.PI * freqHz) / sampleRate;
    const cosW0 = Math.cos(w0);
    const sinW0 = Math.sin(w0);
    const alpha = sinW0 / (2 * q);
    const a0 = 1 + alpha;
    const b0 = ((1 + cosW0) * 0.5) / a0;
    const b1 = -(1 + cosW0) / a0;
    const b2 = ((1 + cosW0) * 0.5) / a0;
    const a1 = (-2 * cosW0) / a0;
    const a2 = (1 - alpha) / a0;
    applyBiquadDf2t(buf, b0, b1, b2, a1, a2);
  }

  function applyPeakingBiquad(buf, sampleRate, freqHz, gainDb, q = 1.45) {
    if (Math.abs(gainDb) < 0.2 || freqHz >= sampleRate * 0.45) return;
    const A = Math.pow(10, gainDb / 40);
    const w0 = (2 * Math.PI * freqHz) / sampleRate;
    const cosW0 = Math.cos(w0);
    const sinW0 = Math.sin(w0);
    const alpha = sinW0 / (2 * q);
    const a0 = 1 + alpha / A;
    const b0 = (1 + alpha * A) / a0;
    const b1 = (-2 * cosW0) / a0;
    const b2 = (1 - alpha * A) / a0;
    const a1 = (-2 * cosW0) / a0;
    const a2 = (1 - alpha / A) / a0;
    applyBiquadDf2t(buf, b0, b1, b2, a1, a2);
  }

  function applyFormantBiquad10Band(samples, sampleRate = 22050, gainDbList = [], opts = {}) {
    if (!samples || !samples.length) return new Float32Array(0);
    const out = new Float32Array(samples);
    const sr = Math.max(8000, Number(sampleRate) || 22050);

    // Lọc bỏ DC/rền trầm nhẹ dưới 72Hz
    if (opts.highpass !== false) {
      applyHighpassBiquad(out, sr, Number(opts.highpassHz) || 72, 0.707);
    }

    if (Array.isArray(gainDbList) && gainDbList.length) {
      const maxGain = Number(opts.maxGainDb) || 5.5;
      const strength = clamp(Number(opts.strength ?? 0.78), 0.1, 1.0);
      for (let b = 0; b < TIMBRE_BAND_FREQS.length && b < gainDbList.length; b += 1) {
        const g = clamp((Number(gainDbList[b]) || 0) * strength, -maxGain, maxGain);
        if (Math.abs(g) >= 0.25) {
          applyPeakingBiquad(out, sr, TIMBRE_BAND_FREQS[b], g, 1.45);
        }
      }
    }

    // Dịu nhẹ dải chói 3.4kHz nếu đầu ra hơi gắt
    if (opts.deHarshDb) {
      applyPeakingBiquad(out, sr, 3400, clamp(Number(opts.deHarshDb), -3.5, 0), 1.6);
    }
    return out;
  }

  function resampleLinear(samples, fromRate, toRate) {
    if (!samples || !samples.length) return new Float32Array(0);
    const srcSr = Number(fromRate) || 22050;
    const dstSr = Number(toRate) || srcSr;
    if (Math.abs(srcSr - dstSr) < 1) return new Float32Array(samples);

    const ratio = srcSr / dstSr;
    const outLen = Math.max(1, Math.round(samples.length / ratio));
    const out = new Float32Array(outLen);
    const n = samples.length;

    // Anti-alias nhẹ 3-tap khi downsample đáng kể (vd 48k -> 24k)
    let src = samples;
    if (ratio > 1.45 && n >= 4) {
      const filt = new Float32Array(n);
      filt[0] = samples[0];
      for (let i = 1; i < n - 1; i += 1) {
        filt[i] = 0.25 * samples[i - 1] + 0.5 * samples[i] + 0.25 * samples[i + 1];
      }
      filt[n - 1] = samples[n - 1];
      src = filt;
    }

    for (let i = 0; i < outLen; i += 1) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = src[idx < n ? idx : n - 1];
      const s1 = src[idx + 1 < n ? idx + 1 : n - 1];
      out[i] = s0 + (s1 - s0) * frac;
    }
    return out;
  }

  /**
   * v207: Cubic Catmull-Rom Upsampler (16kHz -> 22.05kHz sạch răng cưa dải cao cho model Nam 25hours_low)
   */
  function resampleCubicCatmullRom(samples, srcSr, dstSr) {
    if (!samples || !samples.length || !srcSr || !dstSr || Math.abs(srcSr - dstSr) < 10) {
      return new Float32Array(samples || 0);
    }
    if (dstSr < srcSr) return resampleLinear(samples, srcSr, dstSr);
    const n = samples.length;
    const ratio = srcSr / dstSr;
    const outLen = Math.max(1, Math.round(n / ratio));
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i += 1) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const t = pos - idx;
      const t2 = t * t;
      const t3 = t2 * t;
      const p0 = samples[idx > 0 ? idx - 1 : 0];
      const p1 = samples[idx < n ? idx : n - 1];
      const p2 = samples[idx + 1 < n ? idx + 1 : n - 1];
      const p3 = samples[idx + 2 < n ? idx + 2 : n - 1];
      const v =
        0.5 *
        (2 * p1 +
          (-p0 + p2) * t +
          (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
          (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
      out[i] = Number.isFinite(v) ? clamp(v, -1.05, 1.05) : 0;
    }
    return out;
  }

  /**
   * v207: Radix-2 Cooley-Tukey FFT tại chỗ (không cấp phát rác, kích thước lũy thừa 2 như 512)
   */
  function fftRadix2InPlace(re, im, inverse = false) {
    const n = re.length;
    let j = 0;
    for (let i = 1; i < n; i += 1) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        const tr = re[i]; re[i] = re[j]; re[j] = tr;
        const ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
    }
    const sign = inverse ? 1 : -1;
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1;
      const ang = (sign * 2 * Math.PI) / len;
      const wLenR = Math.cos(ang);
      const wLenI = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let wR = 1;
        let wI = 0;
        for (let k = 0; k < half; k += 1) {
          const uR = re[i + k];
          const uI = im[i + k];
          const vR = re[i + k + half] * wR - im[i + k + half] * wI;
          const vI = re[i + k + half] * wI + im[i + k + half] * wR;
          re[i + k] = uR + vR;
          im[i + k] = uI + vI;
          re[i + k + half] = uR - vR;
          im[i + k + half] = uI - vI;
          const nextWR = wR * wLenR - wI * wLenI;
          wI = wR * wLenI + wI * wLenR;
          wR = nextWR;
        }
      }
    }
    if (inverse) {
      const invN = 1 / n;
      for (let i = 0; i < n; i += 1) {
        re[i] *= invN;
        im[i] *= invN;
      }
    }
  }

  /**
   * v207: Zero-Pole-Explosion 512-pt FFT Cepstral Spectral Envelope Formant Warping
   * + Voiced/Unvoiced Gate (giữ sắc phụ âm xát s/x/kh/tr, 0% vòng hồi tiếp IIR -> 0% nổ NaN!).
   * @param {Float32Array} samples
   * @param {number} sampleRate
   * @param {number} warpAlpha  > 1 kéo Formant lên sáng/nữ; < 1 kéo Formant xuống trầm/nam (kẹp [0.85, 1.18])
   */
  function applyCepstralFormantWarp(samples, sampleRate = 22050, warpAlpha = 1.0) {
    if (!samples || samples.length < 512) return new Float32Array(samples || 0);
    const alpha = clamp(Number(warpAlpha) || 1.0, 0.85, 1.18);
    if (Math.abs(alpha - 1.0) < 0.025) return new Float32Array(samples);

    const n = samples.length;
    const fftSize = 512;
    const hop = 128; // 75% overlap-add Hann mượt tuyệt đối
    const half = fftSize >> 1;
    const cepOrder = 14;

    const win = new Float32Array(fftSize);
    for (let i = 0; i < fftSize; i += 1) {
      win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (fftSize - 1));
    }

    const out = new Float32Array(n);
    const norm = new Float32Array(n);
    const re = new Float32Array(fftSize);
    const im = new Float32Array(fftSize);
    const logMag = new Float32Array(fftSize);
    const cepIm = new Float32Array(fftSize);
    const envOrig = new Float32Array(half + 1);

    for (let pos = 0; pos < n; pos += hop) {
      // Tính ZCR & năng lượng cục bộ để làm Voiced/Unvoiced Gate
      let energy = 0;
      let zc = 0;
      let prevS = 0;
      for (let i = 0; i < fftSize; i += 1) {
        const idx = pos + i;
        const s = idx < n && Number.isFinite(samples[idx]) ? samples[idx] : 0;
        re[i] = s * win[i];
        im[i] = 0;
        energy += s * s;
        if (i > 0 && ((s >= 0 && prevS < 0) || (s < 0 && prevS >= 0))) zc += 1;
        prevS = s;
      }
      const zcr = zc / fftSize;
      const rms = Math.sqrt(energy / fftSize);

      // Phụ âm vô thanh (s, x, kh, ph) hoặc khoảng lặng -> giữ nguyên không biến dạng phổ!
      if (rms < 0.004 || zcr > 0.30) {
        for (let i = 0; i < fftSize && pos + i < n; i += 1) {
          const w = win[i];
          out[pos + i] += re[i] * w;
          norm[pos + i] += w * w;
        }
        continue;
      }

      // 1. FFT khung hữu thanh
      fftRadix2InPlace(re, im, false);

      // 2. Tính log-magnitude và Cepstrum bậc thấp (liftering 14 hệ số -> đường bao Formant mượt)
      for (let k = 0; k < fftSize; k += 1) {
        const mag = Math.hypot(re[k], im[k]);
        logMag[k] = Math.log(mag + 1e-6);
        cepIm[k] = 0;
      }
      fftRadix2InPlace(logMag, cepIm, true);
      // Cửa sổ liftering mượt
      for (let k = cepOrder + 1; k < fftSize - cepOrder; k += 1) {
        logMag[k] = 0;
        cepIm[k] = 0;
      }
      fftRadix2InPlace(logMag, cepIm, false);
      for (let k = 0; k <= half; k += 1) {
        envOrig[k] = logMag[k];
      }

      // 3. Kéo dịch đường bao phổ theo alpha (kẹp mức chỉnh ±9 dB tránh chói/rè)
      for (let k = 1; k < half; k += 1) {
        const srcK = clamp(k / alpha, 0, half);
        const k0 = Math.floor(srcK);
        const frac = srcK - k0;
        const eWarp = envOrig[k0] + (envOrig[Math.min(half, k0 + 1)] - envOrig[k0]) * frac;
        const deltaLog = clamp(eWarp - envOrig[k], -1.05, 1.05);
        const gain = Math.exp(deltaLog);
        re[k] *= gain;
        im[k] *= gain;
        re[fftSize - k] *= gain;
        im[fftSize - k] *= gain;
      }

      // 4. IFFT & Overlap-Add
      fftRadix2InPlace(re, im, true);
      for (let i = 0; i < fftSize && pos + i < n; i += 1) {
        const w = win[i];
        const v = Number.isFinite(re[i]) ? re[i] : 0;
        out[pos + i] += v * w;
        norm[pos + i] += w * w;
      }
    }

    for (let i = 0; i < n; i += 1) {
      const v = norm[i] > 1e-5 ? out[i] / norm[i] : samples[i];
      out[i] = Number.isFinite(v) ? clamp(v, -1.0, 1.0) : 0;
    }
    return out;
  }

  /**
   * Pure-JS WSOLA Time-Stretch giữ nguyên pha cục bộ (cửa sổ Hann 28ms, tìm tương quan ±6ms)
   * Dùng kết hợp resample để dịch cao độ ±2.0 semitones mà vẫn giữ nguyên tốc độ nói 1.0x!
   */
  function timeStretchWsola(samples, sampleRate, stretchFactor) {
    const n = samples.length;
    if (n < 512 || Math.abs(stretchFactor - 1) < 0.01) return new Float32Array(samples);

    const winSize = Math.max(256, Math.round(sampleRate * 0.028)) & ~1;
    const synHop = winSize >> 1;
    const anaHop = Math.max(16, Math.round(synHop / stretchFactor));
    const searchRad = Math.max(16, Math.round(sampleRate * 0.006));
    const outLen = Math.max(winSize, Math.round(n * stretchFactor));

    const out = new Float32Array(outLen + winSize);
    const weight = new Float32Array(outLen + winSize);
    const hann = new Float32Array(winSize);
    for (let i = 0; i < winSize; i += 1) {
      hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (winSize - 1));
    }

    let inPos = 0;
    let outPos = 0;

    // Khung đầu tiên
    const firstLen = Math.min(winSize, n);
    for (let i = 0; i < firstLen; i += 1) {
      const w = hann[i];
      out[i] += samples[i] * w;
      weight[i] += w;
    }
    inPos += anaHop;
    outPos += synHop;

    const stride = 2; // tăng tốc tìm tương quan gấp 2 lần mà vẫn giữ độ khớp cao
    while (outPos + winSize <= out.length && inPos + winSize < n) {
      const minCand = Math.max(0, inPos - searchRad);
      const maxCand = Math.min(n - winSize, inPos + searchRad);
      let bestPos = clamp(inPos, minCand, maxCand);
      let bestCorr = -Infinity;

      for (let cand = minCand; cand <= maxCand; cand += 2) {
        let dot = 0;
        let e1 = 1e-9;
        let e2 = 1e-9;
        for (let k = 0; k < synHop; k += stride) {
          const a = out[outPos + k];
          const b = samples[cand + k];
          dot += a * b;
          e1 += a * a;
          e2 += b * b;
        }
        const corr = dot / Math.sqrt(e1 * e2);
        if (corr > bestCorr) {
          bestCorr = corr;
          bestPos = cand;
        }
      }

      for (let i = 0; i < winSize; i += 1) {
        const w = hann[i];
        out[outPos + i] += samples[bestPos + i] * w;
        weight[outPos + i] += w;
      }

      inPos += anaHop;
      outPos += synHop;
    }

    const result = new Float32Array(outLen);
    for (let i = 0; i < outLen; i += 1) {
      result[i] = weight[i] > 1e-5 ? out[i] / weight[i] : 0;
    }
    return result;
  }

  function pitchShiftWsola(samples, sampleRate = 22050, semitones = 0, opts = {}) {
    if (!samples || samples.length < 512) return samples || new Float32Array(0);
    // v207: KHÔNG tắt pitch-shift trên Mobile (WSOLA 1 câu chỉ tốn ~18ms & ~2MB RAM) + mở rộng ngưỡng ±5.0 semitones!
    const maxSt = Number(opts.maxSemitones || 5.0);
    const st = clamp(Number(semitones) || 0, -maxSt, maxSt);
    if (Math.abs(st) <= 0.35) return new Float32Array(samples);

    const pitchFactor = Math.pow(2, st / 12);
    // Bước 1: giãn thời gian bằng WSOLA theo pitchFactor
    const stretched = timeStretchWsola(samples, sampleRate, pitchFactor);
    // Bước 2: resample ngược lại đúng độ dài ban đầu -> dịch cao độ giữ nguyên tốc độ 1.0x
    const outLen = samples.length;
    const out = new Float32Array(outLen);
    const ratio = (stretched.length - 1) / Math.max(1, outLen - 1);
    for (let i = 0; i < outLen; i += 1) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const a = stretched[idx];
      const b = stretched[idx + 1 < stretched.length ? idx + 1 : stretched.length - 1];
      out[i] = a + (b - a) * frac;
    }
    return out;
  }

  /**
   * Chuẩn hóa âm lượng mục tiêu -18 dBFS (~ -18 LUFS cho giọng nói mono)
   * Kẹp gain chặt trong [-6 dB, +8 dB] để không kích tiếng thở ở câu siêu ngắn + soft limiter -1 dBFS.
   */
  function normalizeLoudnessClamped(samples, sampleRate = 22050, opts = {}) {
    if (!samples || !samples.length) return new Float32Array(0);
    const out = new Float32Array(samples.length);
    const sr = Math.max(8000, Number(sampleRate) || 22050);
    const durationMs = (samples.length / sr) * 1000;
    // v212: Kẹp chặt gain cho câu ngắn (< 1.1s) tối đa +3.5 dB để không bị "nhảy âm lượng" giữa câu ngắn & câu dài
    const defaultMaxGainDb = durationMs < 1100 ? 3.5 : 8;
    const targetRms = Math.pow(10, (Number(opts.targetLufs ?? -18)) / 20); // ~0.1259
    const minGain = Math.pow(10, (Number(opts.minGainDb ?? -6)) / 20);
    const maxGain = Math.pow(10, (Number(opts.maxGainDb ?? defaultMaxGainDb)) / 20);
    const ceiling = Math.pow(10, (Number(opts.ceilingDb ?? -1.0)) / 20); // ~0.891

    let activeSumSq = 0;
    let activeCount = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const v = Number.isFinite(samples[i]) ? samples[i] : 0;
      const av = v < 0 ? -v : v;
      if (av >= 0.005) {
        activeSumSq += v * v;
        activeCount += 1;
      }
    }

    const activeRms = activeCount > 32 ? Math.sqrt(activeSumSq / activeCount) : 0;
    const gain = activeRms > 1e-5 ? clamp(targetRms / activeRms, minGain, maxGain) : 1.0;

    for (let i = 0; i < samples.length; i += 1) {
      const raw = (Number.isFinite(samples[i]) ? samples[i] : 0) * gain;
      const av = raw < 0 ? -raw : raw;
      if (av <= ceiling * 0.85) {
        out[i] = raw;
      } else {
        // Soft-knee tanh limiter
        out[i] = ceiling * Math.tanh(raw / ceiling);
      }
    }
    return out;
  }

  /**
   * Tạo nền Room Tone nhiễu hồng êm ở mức -62 dBFS cho khoảng nghỉ tự nhiên giữa các câu/đoạn
   * Giúp không bị cảm giác "tắt micro đột ngột" khi ghép nối câu.
   */
  function generateRoomTonePause(durationMs = 300, sampleRate = 22050, opts = {}) {
    const sr = Math.max(8000, Number(sampleRate) || 22050);
    const len = Math.max(0, Math.round((Math.max(0, Number(durationMs) || 0) / 1000) * sr));
    const out = new Float32Array(len);
    if (len === 0) return out;

    const amp = Math.pow(10, (Number(opts.levelDb ?? -62)) / 20); // ~0.00079
    let seed = (Number(opts.seed) || 202607) >>> 0;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;

    for (let i = 0; i < len; i += 1) {
      // LCG PRNG nhanh, hoàn toàn tất định
      seed = (1664525 * seed + 1013904223) >>> 0;
      const white = (seed / 4294967296) * 2 - 1;
      // Bộ lọc nhiễu hồng Paul Kellet rút gọn 3 cực (ấm, ít xì cao tần)
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      out[i] = (b0 + b1 + b2 + white * 0.012) * amp * 4.2;
    }

    const fade = Math.min(Math.round(sr * 0.008), Math.floor(len / 3));
    for (let i = 0; i < fade; i += 1) {
      const w = i / Math.max(1, fade);
      out[i] *= w;
      out[len - 1 - i] *= w;
    }
    return out;
  }

  /**
   * Ghép các mảnh âm thanh thuộc cùng 1 câu (bị tách đôi khi câu quá dài) bằng Equal-Power Crossfade 12–15ms.
   */
  function crossfadeJoin(chunksList, sampleRate = 22050, crossfadeMs = 14) {
    const valid = (Array.isArray(chunksList) ? chunksList : []).filter((c) => c && c.length > 0);
    if (!valid.length) return new Float32Array(0);
    if (valid.length === 1) return new Float32Array(valid[0]);

    const sr = Math.max(8000, Number(sampleRate) || 22050);
    const cfDesired = Math.max(16, Math.round((Number(crossfadeMs) / 1000) * sr));

    let totalLen = valid[0].length;
    const overlaps = [];
    for (let i = 1; i < valid.length; i += 1) {
      const ov = Math.min(cfDesired, Math.floor(valid[i - 1].length / 3), Math.floor(valid[i].length / 3));
      overlaps.push(ov);
      totalLen += valid[i].length - ov;
    }

    const out = new Float32Array(totalLen);
    out.set(valid[0], 0);
    let cursor = valid[0].length;

    for (let i = 1; i < valid.length; i += 1) {
      const cur = valid[i];
      const ov = overlaps[i - 1];
      const start = cursor - ov;
      for (let k = 0; k < ov; k += 1) {
        const t = k / Math.max(1, ov);
        const fadeOut = Math.cos(t * Math.PI * 0.5);
        const fadeIn = Math.sin(t * Math.PI * 0.5);
        out[start + k] = out[start + k] * fadeOut + cur[k] * fadeIn;
      }
      if (cur.length > ov) {
        out.set(cur.subarray(ov), cursor);
      }
      cursor += cur.length - ov;
    }
    return out;
  }

  function float32ToInt16(f32) {
    if (!f32 || !f32.length) return new Int16Array(0);
    const out = new Int16Array(f32.length);
    for (let i = 0; i < f32.length; i += 1) {
      const v = clamp(Number.isFinite(f32[i]) ? f32[i] : 0, -1, 1);
      out[i] = v < 0 ? Math.round(v * 32768) : Math.round(v * 32767);
    }
    return out;
  }

  function int16ToFloat32(i16) {
    if (!i16 || !i16.length) return new Float32Array(0);
    const out = new Float32Array(i16.length);
    for (let i = 0; i < i16.length; i += 1) {
      out[i] = i16[i] / 32768;
    }
    return out;
  }

  function buildWavHeader44(numSamples, sampleRate = 22050, numChannels = 1) {
    const sr = Math.max(8000, Math.round(Number(sampleRate) || 22050));
    const ch = Math.max(1, Math.round(Number(numChannels) || 1));
    const dataBytes = Math.max(0, Math.round(numSamples)) * ch * 2;
    const buf = new ArrayBuffer(44);
    const view = new DataView(buf);
    const writeStr = (off, str) => {
      for (let i = 0; i < str.length; i += 1) view.setUint8(off + i, str.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataBytes, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, ch, true);
    view.setUint32(24, sr, true);
    view.setUint32(28, sr * ch * 2, true);
    view.setUint16(32, ch * 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataBytes, true);
    return new Uint8Array(buf);
  }

  // --------------------------------------------------------------------------
  // 2B. ĐO PHỔ 10 DẢI THỰC TẾ CỦA SÓNG NGUỒN (v208 — ĐỂ TÍNH DELTA EQ CHÍNH XÁC!)
  // --------------------------------------------------------------------------
  function measure10BandSpectrumDb(samples, sampleRate) {
    const sr = Number(sampleRate) || 22050;
    if (!samples || samples.length < 512) return new Array(TIMBRE_BAND_FREQS.length).fill(0);
    const N = 512;
    const hop = 256;
    const maxFrames = Math.min(32, Math.max(1, Math.floor((samples.length - N) / hop)));
    const step = Math.max(1, Math.floor((samples.length - N) / Math.max(1, maxFrames * hop)));
    const re = new Float32Array(N);
    const im = new Float32Array(N);
    const win = new Float32Array(N);
    for (let i = 0; i < N; i += 1) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
    const acc = new Float64Array(TIMBRE_BAND_FREQS.length);
    let activeFrames = 0;
    for (let f = 0; f < maxFrames; f += 1) {
      const start = Math.min(samples.length - N, f * hop * step);
      let frameE = 0;
      for (let i = 0; i < N; i += 1) {
        const v = samples[start + i];
        frameE += v * v;
        re[i] = v * win[i];
        im[i] = 0;
      }
      if (frameE / N < 1e-6) continue;
      fftRadix2InPlace(re, im, false);
      activeFrames += 1;
      for (let b = 0; b < TIMBRE_BAND_FREQS.length; b += 1) {
        const fc = TIMBRE_BAND_FREQS[b];
        const fLo = fc / 1.38;
        const fHi = fc * 1.38;
        const kLo = Math.max(1, Math.floor((fLo * N) / sr));
        const kHi = Math.min(N / 2 - 1, Math.ceil((fHi * N) / sr));
        let bandE = 0;
        let cnt = 0;
        for (let k = kLo; k <= kHi; k += 1) {
          bandE += re[k] * re[k] + im[k] * im[k];
          cnt += 1;
        }
        acc[b] += bandE / Math.max(1, cnt);
      }
    }
    if (!activeFrames) return new Array(TIMBRE_BAND_FREQS.length).fill(0);
    const db = new Array(TIMBRE_BAND_FREQS.length);
    let mean = 0;
    for (let b = 0; b < TIMBRE_BAND_FREQS.length; b += 1) {
      db[b] = 10 * Math.log10(Math.max(1e-12, acc[b] / activeFrames));
      mean += db[b];
    }
    mean /= TIMBRE_BAND_FREQS.length;
    for (let b = 0; b < TIMBRE_BAND_FREQS.length; b += 1) {
      db[b] = Number((db[b] - mean).toFixed(2));
    }
    return db;
  }

  /**
   * v214: Nâng nhấn trọng âm mượt bằng cửa sổ Hann (40ms ramp) CHỈ trên vùng hữu thanh/active RMS
   * (trần +3.0 dB, tuyệt đối không phóng đại tiếng thở hay khoảng lặng!).
   */
  function applyHannEmphasisSpans(samples, sampleRate = 22050, emphasisSpans = []) {
    if (!samples || samples.length < 256 || !Array.isArray(emphasisSpans) || !emphasisSpans.length) {
      return samples;
    }
    const sr = Math.max(8000, Number(sampleRate) || 22050);
    const out = new Float32Array(samples);
    const n = out.length;
    const rampSamples = Math.max(64, Math.round(sr * 0.04)); // 40ms Hann ramp

    // Đo ngưỡng RMS hữu thanh để chỉ áp gain trên vùng thực sự có tiếng nói
    const win = Math.max(64, Math.round(sr * 0.015));
    let globalSq = 0;
    for (let i = 0; i < n; i += 1) globalSq += out[i] * out[i];
    const globalRms = Math.sqrt(globalSq / Math.max(1, n));
    const voicedRmsFloor = Math.max(0.012, globalRms * 0.35);

    for (let s = 0; s < emphasisSpans.length; s += 1) {
      const sp = emphasisSpans[s];
      if (!sp) continue;
      const rStart = clamp(Number(sp.startRatio || 0), 0, 0.96);
      const rEnd = clamp(Number(sp.endRatio || 0), rStart + 0.02, 1.0);
      const gainDb = clamp(Number(sp.gainDb || 1.8), 0.3, 3.0);
      const maxGain = Math.pow(10, gainDb / 20);
      const iStart = Math.max(0, Math.floor(rStart * n));
      const iEnd = Math.min(n, Math.ceil(rEnd * n));
      const spanLen = iEnd - iStart;
      if (spanLen < 128) continue;

      const localRamp = Math.min(rampSamples, Math.floor(spanLen / 3));
      // Kiểm tra từng khung 15ms xem có hữu thanh không
      for (let pos = iStart; pos < iEnd; pos += win) {
        const bEnd = Math.min(iEnd, pos + win);
        let sq = 0;
        for (let k = pos; k < bEnd; k += 1) sq += out[k] * out[k];
        const blockRms = Math.sqrt(sq / Math.max(1, bEnd - pos));
        if (blockRms < voicedRmsFloor) continue;

        for (let k = pos; k < bEnd; k += 1) {
          let env = 1.0;
          const distFromStart = k - iStart;
          const distFromEnd = iEnd - 1 - k;
          if (distFromStart < localRamp) {
            env = 0.5 - 0.5 * Math.cos((Math.PI * distFromStart) / Math.max(1, localRamp));
          } else if (distFromEnd < localRamp) {
            env = 0.5 - 0.5 * Math.cos((Math.PI * distFromEnd) / Math.max(1, localRamp));
          }
          const g = 1.0 + (maxGain - 1.0) * env;
          out[k] *= g;
        }
      }
    }
    return out;
  }

  /**
   * v214: Peaking Biquad Presence (+1.5 dB @ 3000 Hz, Q=1.1) + Soft-Clipper `tanh` ngưỡng -1 dBFS (0.89)
   * chạy TRƯỚC OpenVoice v2 ONNX để giữ rõ độ sắc nét nhấn nhá mà tuyệt đối 0 clipping!
   */
  function applyPresenceAndSoftLimiter(samples, sampleRate = 22050, opts = {}) {
    if (!samples || samples.length < 64) return samples || new Float32Array(0);
    const sr = Math.max(8000, Number(sampleRate) || 22050);
    const out = new Float32Array(samples);
    const gainDb = clamp(Number(opts.presenceGainDb ?? 1.5), -3.0, 3.5);
    const freqHz = clamp(Number(opts.presenceFreqHz ?? 3000), 1200, Math.min(5500, sr * 0.42));
    const q = clamp(Number(opts.presenceQ ?? 1.1), 0.5, 3.0);

    if (Math.abs(gainDb) >= 0.15) {
      const A = Math.pow(10, gainDb / 40);
      const w0 = (2 * Math.PI * freqHz) / sr;
      const cosW0 = Math.cos(w0);
      const alpha = Math.sin(w0) / (2 * q);
      const a0 = 1 + alpha / A;
      const b0 = (1 + alpha * A) / a0;
      const b1 = (-2 * cosW0) / a0;
      const b2 = (1 - alpha * A) / a0;
      const a1 = (-2 * cosW0) / a0;
      const a2 = (1 - alpha / A) / a0;
      applyBiquadDf2t(out, b0, b1, b2, a1, a2);
    }

    // Soft-clipper tanh ngưỡng -1 dBFS (~0.891)
    const ceiling = clamp(Number(opts.ceiling ?? 0.891), 0.75, 0.96);
    const invCeil = 1.0 / ceiling;
    for (let i = 0; i < out.length; i += 1) {
      const v = out[i];
      if (Math.abs(v) > ceiling * 0.78) {
        out[i] = ceiling * Math.tanh(v * invCeil);
      }
    }
    return out;
  }

  /**
   * Chuỗi xử lý hoàn chỉnh cho 1 câu âm thanh (chạy được trong Worker & Main Thread):
   * Trim -> WSOLA tempo/pitch -> Hann Emphasis -> Presence + Soft Limiter -> Formant EQ -> Normalize -> Resample đích.
   */
  function processVoiceChunk(rawSamples, sampleRate = 22050, timbreProfile = null, opts = {}) {
    if (!rawSamples || !rawSamples.length) {
      return { samples: new Float32Array(0), sampleRate: Number(opts.targetSampleRate) || sampleRate };
    }
    let sr = Math.max(8000, Number(sampleRate) || 22050);

    // v214: Siết Dynamic Silence Trim (-42 dBFS, 24/34ms) và `softSidecarTrim` gọn (25/35ms) xóa khoảng lặng cộng dồn!
    let audio;
    if (opts.skipTrim === true) {
      audio = new Float32Array(rawSamples);
    } else if (opts.softSidecarTrim === true) {
      audio = trimSilenceVietnamese(rawSamples, sr, {
        rmsGate: 0.0045,
        peakGate: 0.012,
        leadMs: 25,
        trailMs: 35,
        fadeInMs: 6,
        fadeOutMs: 8,
        ...(opts.trimOpts || {}),
      });
    } else {
      audio = trimSilenceVietnamese(rawSamples, sr, opts.trimOpts || {});
    }

    // v214: Bù tốc độ nói khớp tác giả nếu được yêu cầu qua WSOLA (kẹp chặt 0.88..1.42x)
    const reqTempo = Number(opts.tempoRatio || 1.0);
    if (Math.abs(reqTempo - 1.0) >= 0.025 && typeof timeStretchWsola === 'function' && audio.length > sr * 0.18) {
      const clampedTempo = clamp(reqTempo, 0.88, 1.42);
      audio = timeStretchWsola(audio, sr, clampedTempo);
    }

    // v214: Nhấn nhá Hann trên vùng hữu thanh theo emphasisSpans (nếu chưa áp trước OpenVoice)
    if (Array.isArray(opts.emphasisSpans) && opts.emphasisSpans.length && opts.skipEmphasis !== true) {
      audio = applyHannEmphasisSpans(audio, sr, opts.emphasisSpans);
    }
    if (opts.applyPresenceBoost === true) {
      audio = applyPresenceAndSoftLimiter(audio, sr, { presenceGainDb: 1.5, presenceFreqHz: 3000, ceiling: 0.891 });
    }

    // Áp âm sắc người dùng từ hồ sơ giọng (chỉ khi không phải giọng đã clone trực tiếp từ Sidecar GPU)
    if (timbreProfile && opts.applyTimbreTransfer !== false) {
      const targetF0 = Number(timbreProfile.medianF0Hz || 0);
      const baseF0 = Number(opts.baseVoiceF0Hz || 195); // 124Hz (Nam 25hours_low) hoặc 195Hz (Nữ vais1000)
      let deltaSt = 0;
      if (targetF0 >= 65 && targetF0 <= 340 && baseF0 >= 65) {
        deltaSt = 12 * Math.log2(targetF0 / baseF0);
      }
      if (opts.pitchOffsetSt) deltaSt += Number(opts.pitchOffsetSt) || 0;
      // v207: Bật lại WSOLA trên cả Mobile & Desktop (mở rộng ±5.0 semitones) + 512-pt Cepstral Formant Warping!
      const appliedSt = clamp(deltaSt, -5.0, 5.0);
      if (Math.abs(appliedSt) > 0.35) {
        audio = pitchShiftWsola(audio, sr, appliedSt, { maxSemitones: 5.0 });
        // Dịch nhẹ chiều dài thanh quản (Formant) về tỷ lệ sinh học thực của người dùng (tránh giọng bị nén hay méo)
        const pitchRatio = Math.pow(2, appliedSt / 12);
        const desiredVtAlpha = clamp(Math.pow(targetF0 / Math.max(65, baseF0), 0.26), 0.85, 1.18);
        // Vì WSOLA+Resample tự dịch phổ theo pitchRatio, ta bù bằng desiredVtAlpha / pitchRatio (kẹp an toàn)
        const cepstralCorr = clamp(desiredVtAlpha / Math.max(0.7, pitchRatio), 0.85, 1.18);
        if (Math.abs(cepstralCorr - 1.0) >= 0.03) {
          audio = applyCepstralFormantWarp(audio, sr, cepstralCorr);
        }
      }
      // v208: Đo phổ 10 dải thực tế của giọng nguồn rồi áp DELTA EQ (target[b] - src[b]) thay vì áp phổ tuyệt đối!
      const rawTargetBands =
        (Array.isArray(timbreProfile.spectralBandsDb) && timbreProfile.spectralBandsDb.length && timbreProfile.spectralBandsDb) ||
        (Array.isArray(timbreProfile.bandDb) && timbreProfile.bandDb.length && timbreProfile.bandDb) ||
        [];
      if (rawTargetBands.length) {
        const srcBands = measure10BandSpectrumDb(audio, sr);
        const deltaBands = rawTargetBands.map((v, idx) => {
          const tVal = Number(v || 0);
          const sVal = Number(srcBands[idx] || 0);
          return clamp(tVal - sVal, -9.0, 9.0);
        });
        audio = applyFormantBiquad10Band(audio, sr, deltaBands, {
          strength: opts.eqStrength ?? 0.72,
          maxGainDb: 7.0,
          deHarshDb: -0.9,
        });
      } else {
        audio = applyFormantBiquad10Band(audio, sr, [], { highpass: true, deHarshDb: -0.8 });
      }
    } else if (opts.softSidecarTrim !== true) {
      audio = applyFormantBiquad10Band(audio, sr, [], { highpass: true });
    }

    if (opts.skipNormalize !== true) {
      audio = normalizeLoudnessClamped(audio, sr, opts.loudnessOpts || {});
    }

    const targetSr = Number(opts.targetSampleRate) || sr;
    if (targetSr > 0 && Math.abs(targetSr - sr) >= 100) {
      audio = targetSr > sr ? resampleCubicCatmullRom(audio, sr, targetSr) : resampleLinear(audio, sr, targetSr);
      sr = targetSr;
    }

    return { samples: audio, sampleRate: sr };
  }

  const api = Object.freeze({
    DSP_VERSION,
    TIMBRE_BAND_FREQS,
    decodeWavPcm16Sync,
    trimSilenceVietnamese,
    measure10BandSpectrumDb,
    applyFormantBiquad10Band,
    applyCepstralFormantWarp,
    applyHannEmphasisSpans,
    applyPresenceAndSoftLimiter,
    pitchShiftWsola,
    timeStretchWsola,
    normalizeLoudnessClamped,
    generateRoomTonePause,
    crossfadeJoin,
    resampleLinear,
    resampleCubicCatmullRom,
    float32ToInt16,
    int16ToFloat32,
    buildWavHeader44,
    processVoiceChunk,
  });

  NS.giongDangPureDsp = api;
  global.NoirGiongDangPureDsp = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : window));
