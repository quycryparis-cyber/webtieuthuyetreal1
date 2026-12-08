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
    const rmsGate = Number(opts.rmsGate) || 0.005;
    const peakGate = Number(opts.peakGate) || 0.015;
    const leadSamples = Math.round((Number(opts.leadMs ?? 35) / 1000) * sr);
    const trailSamples = Math.round((Number(opts.trailMs ?? 65) / 1000) * sr);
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
    if (opts.lightMode) return new Float32Array(samples);
    const st = clamp(Number(semitones) || 0, -2.0, 2.0);
    if (Math.abs(st) <= 0.45) return new Float32Array(samples);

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
  function normalizeLoudnessClamped(samples, _sampleRate = 22050, opts = {}) {
    if (!samples || !samples.length) return new Float32Array(0);
    const out = new Float32Array(samples.length);
    const targetRms = Math.pow(10, (Number(opts.targetLufs ?? -18)) / 20); // ~0.1259
    const minGain = Math.pow(10, (Number(opts.minGainDb ?? -6)) / 20);
    const maxGain = Math.pow(10, (Number(opts.maxGainDb ?? 8)) / 20);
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

  /**
   * Chuỗi xử lý hoàn chỉnh cho 1 câu âm thanh (chạy được trong Worker & Main Thread):
   * Trim 35/65ms -> WSOLA pitch shift (nếu cần) -> 10-Band Formant EQ -> Normalize -18 LUFS -> Resample đích.
   */
  function processVoiceChunk(rawSamples, sampleRate = 22050, timbreProfile = null, opts = {}) {
    if (!rawSamples || !rawSamples.length) {
      return { samples: new Float32Array(0), sampleRate: Number(opts.targetSampleRate) || sampleRate };
    }
    let sr = Math.max(8000, Number(sampleRate) || 22050);

    // v205: Hỗ trợ `softSidecarTrim` cho WAV đã master từ Sidecar VieNeu-TTS (-54 dBFS, hangover 55/85ms, fade 4/5ms)
    // để vừa không cắt đúp phụ âm đầu/cuối, vừa loại khoảng lặng dư giữ nhịp 280–360ms chuẩn!
    let audio;
    if (opts.skipTrim === true) {
      audio = new Float32Array(rawSamples);
    } else if (opts.softSidecarTrim === true) {
      audio = trimSilenceVietnamese(rawSamples, sr, {
        rmsGate: 0.002,
        peakGate: 0.008,
        leadMs: 55,
        trailMs: 85,
        fadeInMs: 4,
        fadeOutMs: 5,
        ...(opts.trimOpts || {}),
      });
    } else {
      audio = trimSilenceVietnamese(rawSamples, sr, opts.trimOpts || {});
    }

    // Áp âm sắc người dùng từ hồ sơ giọng (chỉ khi không phải giọng đã clone trực tiếp từ Sidecar GPU)
    if (timbreProfile && opts.applyTimbreTransfer !== false) {
      const targetF0 = Number(timbreProfile.medianF0Hz || 0);
      const baseF0 = Number(opts.baseVoiceF0Hz || 195); // vi_VN-vais1000-medium ~195Hz
      let deltaSt = 0;
      if (targetF0 >= 75 && targetF0 <= 320 && baseF0 >= 75) {
        deltaSt = 12 * Math.log2(targetF0 / baseF0);
      }
      if (opts.pitchOffsetSt) deltaSt += Number(opts.pitchOffsetSt) || 0;
      // Dịch cao độ nhẹ bằng WSOLA bảo toàn thanh điệu (kẹp ±2.0 semitones)
      if (!opts.lightMode && Math.abs(deltaSt) > 0.45) {
        audio = pitchShiftWsola(audio, sr, deltaSt, { lightMode: Boolean(opts.lightMode) });
      }
      // v205: Vá lệch tên khóa EQ -> đọc cả `spectralBandsDb` (BrowserVoiceTransfer) lẫn `bandDb`!
      const eqBands =
        (Array.isArray(timbreProfile.spectralBandsDb) && timbreProfile.spectralBandsDb.length && timbreProfile.spectralBandsDb) ||
        (Array.isArray(timbreProfile.bandDb) && timbreProfile.bandDb.length && timbreProfile.bandDb) ||
        [];
      if (eqBands.length) {
        audio = applyFormantBiquad10Band(audio, sr, eqBands, {
          strength: opts.eqStrength ?? 0.65,
          maxGainDb: 5.0,
          deHarshDb: -1.1,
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
      audio = resampleLinear(audio, sr, targetSr);
      sr = targetSr;
    }

    return { samples: audio, sampleRate: sr };
  }

  const api = Object.freeze({
    DSP_VERSION,
    TIMBRE_BAND_FREQS,
    decodeWavPcm16Sync,
    trimSilenceVietnamese,
    applyFormantBiquad10Band,
    pitchShiftWsola,
    timeStretchWsola,
    normalizeLoudnessClamped,
    generateRoomTonePause,
    crossfadeJoin,
    resampleLinear,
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
