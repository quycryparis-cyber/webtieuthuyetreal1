/**
 * ============================================================================
 * 🎵 CLUSTER 4 OSS ENGINE — GIẢI TRÍ: WAVESURFER.JS A-B LOOP, ID3 METADATA,
 *    YOUTUBE AUTOSAVE SYNC & SMART BACKGROUND OPTIMIZER (MOD 21/22/32/39/40/43/47)
 * (modules/entertainment/ossCluster4EntertainmentEngine.js — v173.0)
 * ============================================================================
 * Tích hợp qua window.NoirOssHub (Cụm 4):
 *  - wavesurfer.js (BSD-3): Dạng sóng âm thanh thật tương tác chạm/kéo chọn đoạn A-B
 *    chính xác từng mili-giây (đồng bộ 2 chiều với Mod 21 #s11-slider/input-point-a/b).
 *  - music-metadata-browser / jsmediatags (MIT/BSD-3): Tự đọc ảnh bìa album, tên ca sĩ,
 *    tên bài hát, thời lượng từ thẻ ID3 tệp MP3 (kèm bộ giải mã ID3v2/v1 nhị phân nội bộ).
 *  - YouTube (Mod 39/40) ↔ AutoSave Chặng 2: Nhớ video xem cuối, giây đang phát,
 *    danh sách phát & chế độ nền.
 *  - Smart Background Optimizer: Tự điều chỉnh FPS / chế độ nền nhẹ theo RAM Mod 47,
 *    kèm thanh lọc ánh sáng & độ mờ nền hài hòa chữ đọc.
 * ============================================================================
 */
(function initNoirOssCluster4Entertainment(globalScope) {
  'use strict';

  const NS = (globalScope.NoirStudio = globalScope.NoirStudio || {});

  const BG_OPT_LS_KEY = 'noir_v173_smart_bg_optimizer_v1';
  const ENT_STATE_LS_KEY = 'noir_v173_entertainment_state_v1';
  const YT_RESUME_LS_KEY = 'noir_v170_last_youtube_state_v1';

  const DEFAULT_BG_OPT = Object.freeze({
    perfMode: 'auto_ram', // 'auto_ram' | 'ultra_60fps' | 'eco_light'
    lightFilterPct: 24, // 0..65 (%) lớp lọc ánh sáng hài hòa chữ đọc
    blurPx: 2, // 0..18 (px) độ mờ nền
    pauseWhenHidden: true,
  });

  function escHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function clamp(v, lo, hi) {
    const n = Number(v);
    if (!Number.isFinite(n)) return lo;
    return Math.max(lo, Math.min(hi, n));
  }

  function formatMsClock(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const rem = Math.floor(s % 60);
    const ms = Math.floor((s - Math.floor(s)) * 1000);
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
  }

  function formatMmSs(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  // --------------------------------------------------------------------------
  // 1. BỘ GIẢI MÃ ID3V2.3/V2.4 + ID3V1 THUẦN JS (FALLBACK KHI CHƯA TẢI OSS)
  // --------------------------------------------------------------------------
  function decodeId3TextFrame(bytes) {
    if (!bytes || bytes.length < 2) return '';
    const enc = bytes[0];
    const payload = bytes.subarray(1);
    try {
      if (enc === 3) {
        return new TextDecoder('utf-8').decode(payload).replace(/\u0000+$/g, '').trim();
      }
      if (enc === 1 || enc === 2) {
        let isLe = false;
        let offset = 0;
        if (payload.length >= 2 && payload[0] === 0xff && payload[1] === 0xfe) {
          isLe = true;
          offset = 2;
        } else if (payload.length >= 2 && payload[0] === 0xfe && payload[1] === 0xff) {
          isLe = false;
          offset = 2;
        }
        return new TextDecoder(isLe ? 'utf-16le' : 'utf-16be')
          .decode(payload.subarray(offset))
          .replace(/\u0000+$/g, '')
          .trim();
      }
      let out = '';
      for (let i = 0; i < payload.length; i++) {
        if (payload[i] === 0) break;
        out += String.fromCharCode(payload[i]);
      }
      return out.trim();
    } catch (_e) {
      return '';
    }
  }

  function decodeId3ApicFrame(bytes) {
    if (!bytes || bytes.length < 10) return null;
    try {
      const enc = bytes[0];
      let p = 1;
      let mime = '';
      while (p < bytes.length && bytes[p] !== 0) {
        mime += String.fromCharCode(bytes[p++]);
      }
      p++; // null byte after mime
      if (!mime || !mime.includes('/')) mime = 'image/jpeg';
      p++; // picture type byte
      // Skip description (null-terminated, 2 null bytes for UTF-16)
      if (enc === 1 || enc === 2) {
        while (p + 1 < bytes.length && !(bytes[p] === 0 && bytes[p + 1] === 0)) p += 2;
        p += 2;
      } else {
        while (p < bytes.length && bytes[p] !== 0) p++;
        p++;
      }
      if (p >= bytes.length) return null;
      const imgBytes = bytes.subarray(p);
      if (imgBytes.length < 16) return null;
      let bin = '';
      const chunk = 0x8000;
      for (let i = 0; i < imgBytes.length; i += chunk) {
        bin += String.fromCharCode.apply(null, imgBytes.subarray(i, i + chunk));
      }
      return `data:${mime};base64,${btoa(bin)}`;
    } catch (_e) {
      return null;
    }
  }

  function parseId3TagsFromArrayBuffer(arrayBuffer, fallbackFileName = '') {
    const cleanName = String(fallbackFileName || '').replace(/\.[^.]+$/, '').trim();
    const result = {
      title: cleanName || 'Bản nhạc cục bộ',
      artist: 'Chưa rõ nghệ sĩ',
      album: '',
      coverDataUrl: null,
      durationSec: 0,
      hasId3: false,
      engineUsed: 'ID3 Binary Parser (Nội bộ)',
    };
    if (!arrayBuffer || arrayBuffer.byteLength < 10) return result;
    const u8 = new Uint8Array(arrayBuffer);

    // ID3v2 header: "ID3"
    if (u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) {
      const verMajor = u8[3];
      const tagSize =
        ((u8[6] & 0x7f) << 21) |
        ((u8[7] & 0x7f) << 14) |
        ((u8[8] & 0x7f) << 7) |
        (u8[9] & 0x7f);
      const limit = Math.min(u8.length, 10 + tagSize);
      let pos = 10;
      result.hasId3 = true;

      while (pos + 10 <= limit) {
        const frameId = String.fromCharCode(u8[pos], u8[pos + 1], u8[pos + 2], u8[pos + 3]);
        if (!/^[A-Z0-9]{4}$/.test(frameId)) break;
        const frameSize =
          verMajor >= 4
            ? ((u8[pos + 4] & 0x7f) << 21) |
              ((u8[pos + 5] & 0x7f) << 14) |
              ((u8[pos + 6] & 0x7f) << 7) |
              (u8[pos + 7] & 0x7f)
            : (u8[pos + 4] << 24) | (u8[pos + 5] << 16) | (u8[pos + 6] << 8) | u8[pos + 7];
        pos += 10;
        if (frameSize <= 0 || pos + frameSize > limit) break;
        const body = u8.subarray(pos, pos + frameSize);
        if (frameId === 'TIT2') {
          const t = decodeId3TextFrame(body);
          if (t) result.title = t;
        } else if (frameId === 'TPE1' || frameId === 'TPE2') {
          const a = decodeId3TextFrame(body);
          if (a) result.artist = a;
        } else if (frameId === 'TALB') {
          const al = decodeId3TextFrame(body);
          if (al) result.album = al;
        } else if (frameId === 'APIC' && !result.coverDataUrl) {
          result.coverDataUrl = decodeId3ApicFrame(body);
        }
        pos += frameSize;
      }
      return result;
    }

    // ID3v1 tail: last 128 bytes starting with "TAG"
    if (u8.length >= 128) {
      const tail = u8.subarray(u8.length - 128);
      if (tail[0] === 0x54 && tail[1] === 0x41 && tail[2] === 0x47) {
        const readStr = (s, e) => {
          let out = '';
          for (let i = s; i < e; i++) {
            if (tail[i] === 0) break;
            out += String.fromCharCode(tail[i]);
          }
          return out.trim();
        };
        const t = readStr(3, 33);
        const a = readStr(33, 63);
        const al = readStr(63, 93);
        if (t) result.title = t;
        if (a) result.artist = a;
        if (al) result.album = al;
        result.hasId3 = Boolean(t || a || al);
      }
    }
    return result;
  }

  // --------------------------------------------------------------------------
  // 2. BỘ ĐỘNG CƠ GIẢI TRÍ CỤM 4 (WAVESURFER + ID3 + YOUTUBE AUTOSAVE + BG OPT)
  // --------------------------------------------------------------------------
  class NoirOssCluster4Engine {
    constructor() {
      this._wavesurfer = null;
      this._peaks = this._generateFallbackPeaks(96);
      this._durationSec = 180;
      this._pointASec = 0;
      this._pointBSec = 60;
      this._abActive = false;
      this._dragHandle = null; // 'A' | 'B' | 'range' | null
      this._dragStartSec = 0;
      this._lastMetadata = null;
      this._bgOpt = this._loadBgOpt();
      this._ramObserverTimer = null;
      this._lastRamInfo = { tier: 'balanced', targetFps: 30, usedMb: 0, limitMb: 0, label: 'Cân bằng (30 FPS)' };
      this._mounted = false;
    }

    getHub() {
      return globalScope.NoirOssHub || NS.ossHub || null;
    }

    getCluster4Status() {
      const hub = this.getHub();
      return {
        wavesurfer_js: {
          id: 'wavesurfer_js',
          installed: Boolean(hub?.isInstalled?.('wavesurfer_js')),
          loaded: typeof globalScope.WaveSurfer?.create === 'function',
        },
        music_metadata: {
          id: 'music_metadata',
          installed: Boolean(hub?.isInstalled?.('music_metadata')),
          loaded: typeof globalScope.jsmediatags?.read === 'function',
        },
      };
    }

    _generateFallbackPeaks(count = 96) {
      const arr = [];
      for (let i = 0; i < count; i++) {
        const w = Math.sin(i * 0.34) * 0.35 + Math.cos(i * 0.87) * 0.28 + Math.sin(i * 0.13) * 0.22;
        arr.push(Number(clamp(0.45 + w * 0.55, 0.12, 0.96).toFixed(3)));
      }
      return arr;
    }

    // ------------------------------------------------------------------------
    // A. TRÍCH XUẤT METADATA ID3 (music-metadata-browser / jsmediatags + Fallback)
    // ------------------------------------------------------------------------
    async extractAudioMetadata(fileOrBlob, fallbackName = '') {
      const name = fileOrBlob?.name || fallbackName || 'Bản nhạc cục bộ';
      const hub = this.getHub();

      // Ưu tiên nạp thư viện OSS music_metadata (jsmediatags) nếu đã cài
      if (hub?.isInstalled?.('music_metadata') && typeof globalScope.jsmediatags?.read !== 'function') {
        try {
          await hub.ensureLoaded('music_metadata');
        } catch (_e) {}
      }

      if (typeof globalScope.jsmediatags?.read === 'function' && fileOrBlob instanceof Blob) {
        try {
          const meta = await new Promise((resolve, reject) => {
            globalScope.jsmediatags.read(fileOrBlob, {
              onSuccess: (tagObj) => {
                const tags = tagObj?.tags || {};
                let coverDataUrl = null;
                if (tags.picture && Array.isArray(tags.picture.data) && tags.picture.data.length > 16) {
                  try {
                    const bytes = new Uint8Array(tags.picture.data);
                    let bin = '';
                    const chunk = 0x8000;
                    for (let i = 0; i < bytes.length; i += chunk) {
                      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
                    }
                    coverDataUrl = `data:${tags.picture.format || 'image/jpeg'};base64,${btoa(bin)}`;
                  } catch (_ePic) {}
                }
                resolve({
                  title: String(tags.title || name.replace(/\.[^.]+$/, '') || 'Bản nhạc cục bộ').trim(),
                  artist: String(tags.artist || 'Chưa rõ nghệ sĩ').trim(),
                  album: String(tags.album || '').trim(),
                  coverDataUrl,
                  durationSec: 0,
                  hasId3: Boolean(tags.title || tags.artist || tags.album || coverDataUrl),
                  engineUsed: 'music-metadata-browser (jsmediatags OSS)',
                });
              },
              onError: (err) => reject(err),
            });
          });
          this._lastMetadata = meta;
          this._renderId3MetaBanner();
          return meta;
        } catch (_eLib) {}
      }

      // Fallback giải mã ID3v2/v1 nhị phân trực tiếp
      try {
        const buf =
          fileOrBlob instanceof ArrayBuffer
            ? fileOrBlob
            : typeof fileOrBlob?.arrayBuffer === 'function'
              ? await fileOrBlob.arrayBuffer()
              : null;
        const parsed = parseId3TagsFromArrayBuffer(buf, name);
        this._lastMetadata = parsed;
        this._renderId3MetaBanner();
        return parsed;
      } catch (_eBuf) {
        const fallback = {
          title: String(name).replace(/\.[^.]+$/, '') || 'Bản nhạc cục bộ',
          artist: 'Chưa rõ nghệ sĩ',
          album: '',
          coverDataUrl: null,
          durationSec: 0,
          hasId3: false,
          engineUsed: 'ID3 Fallback',
        };
        this._lastMetadata = fallback;
        this._renderId3MetaBanner();
        return fallback;
      }
    }

    // ------------------------------------------------------------------------
    // B. WAVESURFER.JS & DẠNG SÓNG CHỌN ĐOẠN LẶP A-B CHÍNH XÁC TỪNG MILI-GIÂY
    // ------------------------------------------------------------------------
    setAbLoopPoints(aSec, bSec, opts = {}) {
      const audioEl = document.getElementById('s8-native-audio-bar');
      const dur = Number.isFinite(audioEl?.duration) && audioEl.duration > 0 ? audioEl.duration : this._durationSec || 180;
      this._durationSec = dur;

      let a = clamp(aSec, 0, Math.max(0.1, dur - 0.05));
      let b = clamp(bSec, a + 0.05, dur);
      this._pointASec = Number(a.toFixed(3));
      this._pointBSec = Number(b.toFixed(3));
      if (typeof opts.enabled === 'boolean') this._abActive = opts.enabled;

      // Đồng bộ 2 chiều với Mod 21
      if (NS.audioStudio) {
        NS.audioStudio.pointASec = this._pointASec;
        NS.audioStudio.pointBSec = this._pointBSec;
        if (typeof opts.enabled === 'boolean') NS.audioStudio.abLoopEnabled = this._abActive;
      }
      if (!opts.skipDomSync) {
        const slA = document.getElementById('s11-slider-point-a');
        const slB = document.getElementById('s11-slider-point-b');
        const inA = document.getElementById('s11-input-point-a');
        const inB = document.getElementById('s11-input-point-b');
        if (slA) {
          slA.max = String(Math.ceil(dur));
          slA.value = String(Math.floor(this._pointASec));
        }
        if (slB) {
          slB.max = String(Math.ceil(dur));
          slB.value = String(Math.ceil(this._pointBSec));
        }
        if (inA) inA.value = formatMmSs(this._pointASec);
        if (inB) inB.value = formatMmSs(this._pointBSec);
      }

      this._updateAbReadoutDom();
      this._drawFallbackWaveformCanvas();
      this.syncEntertainmentToAutoSave();
      return { pointASec: this._pointASec, pointBSec: this._pointBSec, enabled: this._abActive, durationSec: dur };
    }

    async tryAttachWaveSurferToAudio() {
      const host = document.getElementById('mod21-oss-wavesurfer-host');
      const audioEl = document.getElementById('s8-native-audio-bar');
      if (!host || !audioEl) return false;

      const hub = this.getHub();
      if (hub?.isInstalled?.('wavesurfer_js') && typeof globalScope.WaveSurfer?.create !== 'function') {
        try {
          await hub.ensureLoaded('wavesurfer_js');
        } catch (_e) {}
      }

      if (typeof globalScope.WaveSurfer?.create !== 'function' || !audioEl.src) {
        this._drawFallbackWaveformCanvas();
        this._updateAudioEngineBadges();
        return false;
      }

      try {
        if (this._wavesurfer) {
          try { this._wavesurfer.destroy(); } catch (_eD) {}
          this._wavesurfer = null;
        }
        host.innerHTML = '';
        this._wavesurfer = globalScope.WaveSurfer.create({
          container: host,
          media: audioEl,
          height: 58,
          waveColor: '#475569',
          progressColor: '#10b981',
          cursorColor: '#f59e0b',
          barWidth: 2,
          barGap: 1,
          barRadius: 2,
          normalize: true,
        });
        this._wavesurfer.on('ready', (dur) => {
          if (Number.isFinite(dur) && dur > 0) {
            this._durationSec = dur;
            if (this._pointBSec > dur || this._pointBSec <= this._pointASec) {
              this.setAbLoopPoints(0, Math.min(dur, 60));
            }
          }
          this._updateAbReadoutDom();
        });
        this._updateAudioEngineBadges();
        return true;
      } catch (_eWs) {
        this._drawFallbackWaveformCanvas();
        return false;
      }
    }

    async decodePeaksFromFile(file) {
      if (!file || typeof file.arrayBuffer !== 'function') return;
      try {
        const AudioCtx = globalScope.AudioContext || globalScope.webkitAudioContext;
        if (!AudioCtx) return;
        const buf = await file.arrayBuffer();
        const actx = new AudioCtx();
        try {
          const decoded = await actx.decodeAudioData(buf.slice(0));
          if (decoded && decoded.duration > 0) {
            this._durationSec = decoded.duration;
            const ch = decoded.getChannelData(0);
            const buckets = 110;
            const step = Math.max(1, Math.floor(ch.length / buckets));
            const peaks = [];
            for (let i = 0; i < buckets; i++) {
              let maxAbs = 0;
              const start = i * step;
              const end = Math.min(ch.length, start + step);
              for (let j = start; j < end; j += Math.max(1, Math.floor(step / 64))) {
                const a = Math.abs(ch[j]);
                if (a > maxAbs) maxAbs = a;
              }
              peaks.push(Number(clamp(maxAbs, 0.08, 1).toFixed(3)));
            }
            this._peaks = peaks;
            if (this._lastMetadata) {
              this._lastMetadata.durationSec = decoded.duration;
              this._renderId3MetaBanner();
            }
            this.setAbLoopPoints(0, Math.min(decoded.duration, Math.max(5, decoded.duration * 0.35)));
          }
        } finally {
          actx.close?.().catch?.(() => {});
        }
      } catch (_eDec) {}
    }

    _drawFallbackWaveformCanvas() {
      const cv = document.getElementById('mod21-oss-waveform-canvas');
      if (!cv) return;
      const rect = cv.getBoundingClientRect();
      const cssW = Math.max(220, Math.round(rect.width || 320));
      const cssH = 62;
      if (cv.width !== cssW || cv.height !== cssH) {
        cv.width = cssW;
        cv.height = cssH;
      }
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, cssW, cssH);

      const audioEl = document.getElementById('s8-native-audio-bar');
      const dur = Math.max(1, Number(audioEl?.duration) || this._durationSec || 180);
      const cur = clamp(audioEl?.currentTime || 0, 0, dur);
      const aX = (this._pointASec / dur) * cssW;
      const bX = (this._pointBSec / dur) * cssW;
      const playX = (cur / dur) * cssW;

      // Vùng lặp A-B nổi bật
      ctx.fillStyle = this._abActive ? 'rgba(16, 185, 129, 0.24)' : 'rgba(245, 158, 11, 0.14)';
      ctx.fillRect(Math.min(aX, bX), 0, Math.max(4, Math.abs(bX - aX)), cssH);

      // Vẽ cột sóng âm
      const peaks = this._peaks || [];
      const barW = Math.max(1.5, cssW / Math.max(1, peaks.length) - 1);
      for (let i = 0; i < peaks.length; i++) {
        const x = (i / peaks.length) * cssW;
        const h = Math.max(4, peaks[i] * (cssH - 12));
        const y = (cssH - h) / 2;
        const inRegion = x >= Math.min(aX, bX) && x <= Math.max(aX, bX);
        ctx.fillStyle = x <= playX ? '#10b981' : inRegion ? '#34d399' : '#52525b';
        ctx.fillRect(x, y, barW, h);
      }

      // Vạch mốc A (xanh ngọc) & B (hổ phách)
      ctx.fillStyle = '#10b981';
      ctx.fillRect(Math.max(0, aX - 1), 0, 2.5, cssH);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(Math.min(cssW - 2.5, bX - 1), 0, 2.5, cssH);

      // Con trỏ đang phát
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(playX, 0, 2, cssH);

      // Nhãn nhỏ A / B
      ctx.font = '700 10px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillStyle = '#6ee7b7';
      ctx.fillText('A', Math.min(cssW - 14, Math.max(3, aX + 3)), 11);
      ctx.fillStyle = '#fcd34d';
      ctx.fillText('B', Math.max(3, bX - 11), 11);
    }

    _updateAbReadoutDom() {
      const readout = document.getElementById('mod21-oss-ab-ms-readout');
      if (readout) {
        readout.textContent = `A: ${formatMsClock(this._pointASec)} ➔ B: ${formatMsClock(this._pointBSec)}`;
      }
      const btnLoop = document.getElementById('btn-mod21-oss-toggle-ab');
      if (btnLoop) {
        btnLoop.textContent = this._tr(this._abActive ? '🔁 Đang lặp A-B' : '🔁 Lặp A-B');
        btnLoop.className = this._abActive
          ? 'px-3 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer'
          : 'px-3 py-2 min-h-[40px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-100 text-xs font-bold cursor-pointer';
      }
    }

    _renderId3MetaBanner() {
      const host = document.getElementById('mod21-oss-id3-meta-bar');
      if (!host) return;
      const m = this._lastMetadata;
      if (!m) {
        host.classList.add('hidden');
        return;
      }
      host.classList.remove('hidden');
      const durText = m.durationSec > 0 ? formatMmSs(m.durationSec) : '--:--';
      host.innerHTML = `
        <div class="flex items-center gap-2.5 min-w-0">
          ${
            m.coverDataUrl
              ? `<img src="${escHtml(m.coverDataUrl)}" alt="Ảnh bìa nhạc" class="w-10 h-10 rounded-lg object-cover border border-emerald-400/50 shrink-0" />`
              : `<div class="w-10 h-10 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-lg shrink-0">🎵</div>`
          }
          <div class="min-w-0 flex-1">
            <div class="text-xs font-bold text-zinc-100 truncate">${escHtml(m.title)}</div>
            <div class="text-[11px] text-zinc-400 truncate">${escHtml(m.artist)}${m.album ? ` · ${escHtml(m.album)}` : ''} · ⏱️ ${durText}</div>
          </div>
        </div>
      `;
    }

    _updateAudioEngineBadges() {
      // Đợt 2/6: Ẩn hoàn toàn badge đếm gói OSS trên mặt tiền Tab 5 (chỉ quản lý trong Mod 47)
    }

    promptCluster4Upgrade(force = false) {
      const hub = this.getHub();
      if (!hub?.promptFeatureUpgrade) return Promise.resolve({ status: 'no_hub' });
      return hub.promptFeatureUpgrade({
        featureId: 'mod21_audio_oss',
        featureName: 'Sóng nhạc & Thông tin bài hát chi tiết',
        libIds: ['wavesurfer_js', 'music_metadata'],
        headline: '🎵 Tải gói hỗ trợ xem sóng nhạc rõ nét & hiện ảnh bìa bài hát?',
        benefit:
          'Hiển thị sóng âm thanh rõ nét để kéo tay chọn đoạn lặp A-B mượt hơn và tự động hiện ảnh bìa, tên ca sĩ, tên bài hát từ tệp MP3 trên máy của bạn.',
        force,
        onInstalled: async () => {
          await this.tryAttachWaveSurferToAudio();
          this._updateAudioEngineBadges();
        },
      });
    }

    // ------------------------------------------------------------------------
    // C. YOUTUBE (MOD 39/40) ↔ AUTOSAVE CHẶNG 2 SYNC
    // ------------------------------------------------------------------------
    syncEntertainmentToAutoSave(extra = {}) {
      try {
        const audioEl = document.getElementById('s8-native-audio-bar');
        const prevYt = JSON.parse(localStorage.getItem(YT_RESUME_LS_KEY) || '{}') || {};
        const ytInput = document.getElementById('mod39-youtube-url-input')?.value || '';
        const ytState = {
          ...prevYt,
          ...(extra.youtube || {}),
          videoId: extra.youtube?.videoId || prevYt.videoId || (ytInput.match(/(?:v=|youtu\.be\/)([A-Za-z0-9_-]{11})/)?.[1] || ''),
          updatedAt: Date.now(),
        };
        if (ytState.videoId) {
          localStorage.setItem(YT_RESUME_LS_KEY, JSON.stringify(ytState));
        }

        const snapshot = {
          updatedAt: Date.now(),
          youtube: ytState,
          mp3: {
            pointASec: this._pointASec,
            pointBSec: this._pointBSec,
            abActive: this._abActive,
            currentTime: Number(audioEl?.currentTime || 0),
            title: this._lastMetadata?.title || '',
          },
          backdrop: { ...this._bgOpt, activeTier: this._lastRamInfo.tier, targetFps: this._lastRamInfo.targetFps },
        };
        localStorage.setItem(ENT_STATE_LS_KEY, JSON.stringify(snapshot));
        return snapshot;
      } catch (_e) {
        return null;
      }
    }

    getSavedEntertainmentState() {
      try {
        return JSON.parse(localStorage.getItem(ENT_STATE_LS_KEY) || 'null');
      } catch (_e) {
        return null;
      }
    }

    // ------------------------------------------------------------------------
    // D. SMART BACKGROUND OPTIMIZER (THEO RAM MOD 47 + LỌC ÁNH SÁNG + ĐỘ MỜ)
    // ------------------------------------------------------------------------
    _loadBgOpt() {
      try {
        const saved = JSON.parse(localStorage.getItem(BG_OPT_LS_KEY) || 'null');
        if (saved && typeof saved === 'object') {
          return {
            perfMode: ['auto_ram', 'ultra_60fps', 'eco_light'].includes(saved.perfMode) ? saved.perfMode : DEFAULT_BG_OPT.perfMode,
            lightFilterPct: clamp(saved.lightFilterPct ?? DEFAULT_BG_OPT.lightFilterPct, 0, 65),
            blurPx: clamp(saved.blurPx ?? DEFAULT_BG_OPT.blurPx, 0, 18),
            pauseWhenHidden: saved.pauseWhenHidden !== false,
          };
        }
      } catch (_e) {}
      return { ...DEFAULT_BG_OPT };
    }

    _saveBgOpt() {
      try {
        localStorage.setItem(BG_OPT_LS_KEY, JSON.stringify(this._bgOpt));
      } catch (_e) {}
      this.syncEntertainmentToAutoSave();
    }

    evaluateRamProfile() {
      const mem = globalScope.performance?.memory;
      const usedMb = mem?.usedJSHeapSize ? Math.round(mem.usedJSHeapSize / (1024 * 1024)) : 0;
      const limitMb = mem?.jsHeapSizeLimit ? Math.round(mem.jsHeapSizeLimit / (1024 * 1024)) : 0;
      const devMemGb = Number(globalScope.navigator?.deviceMemory || 0);
      const ratio = limitMb > 0 ? usedMb / limitMb : 0;

      let tier = 'ultra';
      let targetFps = 60;
      let label = 'Mượt cao';

      if (this._bgOpt.perfMode === 'eco_light') {
        tier = 'eco';
        targetFps = 18;
        label = 'Nhẹ máy tiết kiệm pin';
      } else if (this._bgOpt.perfMode === 'ultra_60fps') {
        tier = 'ultra';
        targetFps = 60;
        label = 'Mượt tối đa';
      } else {
        // Tự động theo tình trạng máy
        if (ratio >= 0.68 || (devMemGb > 0 && devMemGb <= 2)) {
          tier = 'eco';
          targetFps = 18;
          label = 'Tự động · Nhẹ máy';
        } else if (ratio >= 0.42 || (devMemGb > 0 && devMemGb <= 4)) {
          tier = 'balanced';
          targetFps = 30;
          label = 'Tự động · Cân bằng';
        } else {
          tier = 'ultra';
          targetFps = 60;
          label = 'Tự động · Mượt';
        }
      }

      if (this._bgOpt.pauseWhenHidden && typeof document !== 'undefined' && document.hidden) {
        targetFps = 0;
      }

      this._lastRamInfo = {
        tier,
        targetFps,
        usedMb,
        limitMb,
        devMemGb,
        label,
        mod47RamText: NS.perfManager?.getRamBadgeText?.() || '',
      };
      globalScope.__NOIR_BG_TARGET_FPS__ = targetFps;
      globalScope.__NOIR_BG_PERF_TIER__ = tier;
      return this._lastRamInfo;
    }

    applySmartBackdropSettings(patch = {}) {
      if (patch.perfMode && ['auto_ram', 'ultra_60fps', 'eco_light'].includes(patch.perfMode)) {
        this._bgOpt.perfMode = patch.perfMode;
      }
      if (patch.lightFilterPct !== undefined) {
        this._bgOpt.lightFilterPct = clamp(patch.lightFilterPct, 0, 65);
      }
      if (patch.blurPx !== undefined) {
        this._bgOpt.blurPx = clamp(patch.blurPx, 0, 18);
      }
      if (typeof patch.pauseWhenHidden === 'boolean') {
        this._bgOpt.pauseWhenHidden = patch.pauseWhenHidden;
      }
      this._saveBgOpt();

      const ram = this.evaluateRamProfile();
      const backdrop = document.getElementById('ambient-backdrop-layer');
      const weatherLayer = document.getElementById('mod43-web-weather-bg-layer');
      const artCanvas = document.getElementById('mod32-procedural-art-canvas');
      const ytFrame = document.getElementById('mod39-youtube-bg-iframe');
      const veil = document.getElementById('mod43-darkness-veil');

      const blurCss = this._bgOpt.blurPx > 0 ? `blur(${this._bgOpt.blurPx}px)` : '';
      const brightnessVal = Number((1 - this._bgOpt.lightFilterPct / 140).toFixed(2));
      const filterStr = `${blurCss} brightness(${brightnessVal})`.trim();

      [weatherLayer, artCanvas, ytFrame].forEach((el) => {
        if (!el) return;
        el.style.filter = filterStr;
        if (ram.tier === 'eco') {
          el.dataset.noirEcoMode = 'true';
        } else {
          delete el.dataset.noirEcoMode;
        }
      });

      if (veil) {
        veil.style.background = `rgba(6, 10, 18, ${(0.12 + this._bgOpt.lightFilterPct / 100).toFixed(2)})`;
      }
      if (backdrop) {
        backdrop.dataset.noirBgPerfTier = ram.tier;
        backdrop.dataset.noirBgTargetFps = String(ram.targetFps);
      }

      this._refreshBgOptimizerCardDom();
      return { ...this._bgOpt, ram };
    }

    _tr(text) {
      const raw = String(text ?? '');
      return NS.i18n?.translateText ? NS.i18n.translateText(raw) : raw;
    }

    _refreshBgOptimizerCardDom() {
      const titleSpan = document.getElementById('mod22-oss-bg-title');
      const ramBadge = document.getElementById('mod22-oss-bg-ram-badge');
      const lightVal = document.getElementById('mod22-oss-bg-light-val');
      const blurVal = document.getElementById('mod22-oss-bg-blur-val');
      if (titleSpan) {
        titleSpan.textContent = this._tr('✨ Chỉnh độ sáng & độ mượt nền ▾');
      }
      if (ramBadge) {
        const rawLabel = this._lastRamInfo.label || 'Tự động · Mượt';
        ramBadge.dataset.i18nVi = rawLabel;
        ramBadge.textContent = this._tr(rawLabel);
      }
      if (lightVal) lightVal.textContent = `${Math.round(this._bgOpt.lightFilterPct)}%`;
      if (blurVal) blurVal.textContent = `${Math.round(this._bgOpt.blurPx)}px`;

      document.querySelectorAll('[data-bg-opt-mode]').forEach((btn) => {
        const active = btn.getAttribute('data-bg-opt-mode') === this._bgOpt.perfMode;
        btn.className = active
          ? 'px-2.5 py-1.5 min-h-[34px] rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer'
          : 'px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-[11px] font-bold cursor-pointer';
      });
    }

    // ------------------------------------------------------------------------
    // E. GẮN GIAO DIỆN GỌN ĐẸP (0 TRÀN NGANG MOBILE 320-414PX) VÀO TAB 5
    // ------------------------------------------------------------------------
    mountTab5Ui() {
      if (typeof document === 'undefined') return;
      this._mountMod21WaveformCard();
      this._mountSmartBgOptimizerCard();
      this._mountProVideoPipAndHlsCard();
      this._bindAudioAndYouTubeHooks();
      this.applySmartBackdropSettings();

      if (!this._i18nListenerBound && typeof globalScope.addEventListener === 'function') {
        this._i18nListenerBound = true;
        globalScope.addEventListener('noir:i18n:changed', () => {
          this._refreshBgOptimizerCardDom();
          this._updateAbReadoutDom();
        });
      }

      if (!this._ramObserverTimer) {
        this._ramObserverTimer = setInterval(() => {
          if (this._bgOpt.perfMode === 'auto_ram') {
            this.evaluateRamProfile();
            this._refreshBgOptimizerCardDom();
          }
        }, 12000);
        document.addEventListener('visibilitychange', () => {
          this.evaluateRamProfile();
        });
      }
      this._mounted = true;
    }

    _mountMod21WaveformCard() {
      const anchor =
        document.getElementById('s8-native-audio-bar') ||
        document.getElementById('mod21-mobile-bg-status-bar');
      if (!anchor || document.getElementById('mod21-oss-waveform-card')) return;

      const card = document.createElement('div');
      card.id = 'mod21-oss-waveform-card';
      card.setAttribute('data-at-id', 'mod21-oss-waveform-card');
      card.className =
        'p-3 rounded-xl border border-emerald-500/35 bg-zinc-950/85 space-y-2.5 text-xs min-w-0 max-w-full overflow-hidden';
      card.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-bold text-emerald-300 text-xs sm:text-sm">🎵 Sóng Nhạc &amp; Chọn Đoạn Lặp</span>
          <span id="mod21-oss-ab-ms-readout" class="font-monoCode font-bold text-emerald-300 text-[11px]">A: 00:00.000 ➔ B: 01:00.000</span>
        </div>

        <div id="mod21-oss-id3-meta-bar" class="hidden p-2 rounded-lg bg-zinc-900/90 border border-zinc-800"></div>

        <div class="relative rounded-lg bg-zinc-900/90 border border-zinc-800 p-1.5">
          <div id="mod21-oss-wavesurfer-host" class="w-full"></div>
          <canvas id="mod21-oss-waveform-canvas" class="w-full h-[62px] block cursor-crosshair rounded" aria-label="Biểu đồ sóng nhạc chọn đoạn lặp A-B"></canvas>
          <p class="mt-1.5 text-[11px] text-zinc-400">Kéo ngón tay trên sóng để nghe lặp lại đúng đoạn bạn thích.</p>
        </div>

        <div class="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5">
          <button type="button" id="btn-mod21-oss-mark-a" class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-emerald-500/40 text-emerald-200 text-xs font-bold cursor-pointer">📍 Đặt đầu A</button>
          <button type="button" id="btn-mod21-oss-mark-b" class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-amber-500/40 text-amber-200 text-xs font-bold cursor-pointer">📍 Đặt cuối B</button>
          <button type="button" id="btn-mod21-oss-toggle-ab" class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-100 text-xs font-bold cursor-pointer">🔁 Lặp A-B</button>
          <button type="button" id="btn-mod21-oss-reset-ab" class="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-xs font-bold cursor-pointer">↺ Đặt lại</button>
        </div>
      `;

      anchor.insertAdjacentElement('afterend', card);
      this._updateAudioEngineBadges();
      this._drawFallbackWaveformCanvas();

      // Kéo chọn vùng A-B trên Canvas bằng chuột hoặc cảm ứng
      const cv = card.querySelector('#mod21-oss-waveform-canvas');
      if (cv) {
        const secFromClientX = (clientX) => {
          const r = cv.getBoundingClientRect();
          const frac = clamp((clientX - r.left) / Math.max(1, r.width), 0, 1);
          const audioEl = document.getElementById('s8-native-audio-bar');
          const dur = Number.isFinite(audioEl?.duration) && audioEl.duration > 0 ? audioEl.duration : this._durationSec || 180;
          return frac * dur;
        };
        const onStart = (clientX) => {
          const sec = secFromClientX(clientX);
          this._dragHandle = 'range';
          this._dragStartSec = sec;
          this.setAbLoopPoints(sec, Math.min(this._durationSec, sec + 0.5), { enabled: true });
        };
        const onMove = (clientX) => {
          if (!this._dragHandle) return;
          const sec = secFromClientX(clientX);
          const lo = Math.min(this._dragStartSec, sec);
          const hi = Math.max(this._dragStartSec, sec);
          if (hi - lo >= 0.05) {
            this.setAbLoopPoints(lo, hi, { enabled: true });
          }
        };
        const onEnd = () => {
          if (!this._dragHandle) return;
          this._dragHandle = null;
          const audioEl = document.getElementById('s8-native-audio-bar');
          if (audioEl && audioEl.src) {
            try { audioEl.currentTime = this._pointASec; } catch (_e) {}
          }
        };
        cv.addEventListener('mousedown', (e) => onStart(e.clientX));
        window.addEventListener('mousemove', (e) => onMove(e.clientX));
        window.addEventListener('mouseup', onEnd);
        cv.addEventListener('touchstart', (e) => {
          if (e.touches[0]) onStart(e.touches[0].clientX);
        }, { passive: true });
        cv.addEventListener('touchmove', (e) => {
          if (e.touches[0]) onMove(e.touches[0].clientX);
        }, { passive: true });
        cv.addEventListener('touchend', onEnd, { passive: true });
      }

      card.querySelector('#btn-mod21-oss-mark-a')?.addEventListener('click', () => {
        const audioEl = document.getElementById('s8-native-audio-bar');
        const t = Number(audioEl?.currentTime || 0);
        this.setAbLoopPoints(t, Math.max(t + 1, this._pointBSec));
      });
      card.querySelector('#btn-mod21-oss-mark-b')?.addEventListener('click', () => {
        const audioEl = document.getElementById('s8-native-audio-bar');
        const t = Number(audioEl?.currentTime || Math.min(this._durationSec, this._pointASec + 5));
        this.setAbLoopPoints(Math.min(this._pointASec, Math.max(0, t - 0.5)), Math.max(t, this._pointASec + 0.5));
      });
      card.querySelector('#btn-mod21-oss-toggle-ab')?.addEventListener('click', () => {
        this.setAbLoopPoints(this._pointASec, this._pointBSec, { enabled: !this._abActive });
      });
      card.querySelector('#btn-mod21-oss-reset-ab')?.addEventListener('click', () => {
        this.setAbLoopPoints(0, Math.min(this._durationSec || 60, 60), { enabled: false });
      });

      NS.i18n?.translateElement?.(card);
    }

    _mountSmartBgOptimizerCard() {
      const visSlider = document.getElementById('mod22-bg-visibility-slider');
      const subAccHost = visSlider?.closest?.('details.tab5-bg-sub-acc') || null;
      const bgPanelBox = document.getElementById('s14-panel-background-box');
      const fallbackHost =
        visSlider?.closest?.('div.p-3, div.p-4, div.rounded-xl, div.rounded-2xl') ||
        document.getElementById('mod21-oss-waveform-card');
      if ((!subAccHost && !bgPanelBox && !fallbackHost) || document.getElementById('mod22-oss-bg-optimizer-card')) return;

      const card = document.createElement('details');
      card.id = 'mod22-oss-bg-optimizer-card';
      card.setAttribute('data-at-id', 'mod22-oss-bg-optimizer-card');
      card.className =
        'relative z-0 mt-2.5 rounded-xl border border-indigo-500/35 bg-zinc-950/85 text-xs min-w-0 max-w-full overflow-hidden';
      card.innerHTML = `
        <summary class="cursor-pointer select-none px-3 py-2.5 min-h-[40px] flex items-center justify-between gap-2 font-bold text-indigo-300 hover:bg-indigo-500/10">
          <span id="mod22-oss-bg-title">✨ Chỉnh độ sáng &amp; độ mượt nền ▾</span>
          <span id="mod22-oss-bg-ram-badge" class="text-[11px] font-semibold text-zinc-400 shrink-0">Tự động</span>
        </summary>
        <div class="p-3 pt-2 border-t border-zinc-800/80 space-y-2.5">
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-bg-opt-mode="auto_ram" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">🤖 Tự động</button>
            <button type="button" data-bg-opt-mode="ultra_60fps" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-bold cursor-pointer">⚡ Mượt tối đa</button>
            <button type="button" data-bg-opt-mode="eco_light" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-bold cursor-pointer">🍃 Nhẹ máy tiết kiệm pin</button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label class="flex flex-col gap-1 p-2 rounded-lg bg-zinc-900/80 border border-zinc-800">
              <span class="flex items-center justify-between text-[11px] text-zinc-300">
                <span>🌗 Độ dịu sáng nền cho dễ đọc chữ</span>
                <strong id="mod22-oss-bg-light-val" class="text-cyan-300">${Math.round(this._bgOpt.lightFilterPct)}%</strong>
              </span>
              <input id="mod22-oss-bg-light-slider" type="range" min="0" max="65" step="1" value="${Math.round(this._bgOpt.lightFilterPct)}" class="w-full accent-cyan-500 cursor-pointer" />
            </label>
            <label class="flex flex-col gap-1 p-2 rounded-lg bg-zinc-900/80 border border-zinc-800">
              <span class="flex items-center justify-between text-[11px] text-zinc-300">
                <span>🌫️ Độ mờ hình nền</span>
                <strong id="mod22-oss-bg-blur-val" class="text-indigo-300">${Math.round(this._bgOpt.blurPx)}px</strong>
              </span>
              <input id="mod22-oss-bg-blur-slider" type="range" min="0" max="18" step="1" value="${Math.round(this._bgOpt.blurPx)}" class="w-full accent-indigo-500 cursor-pointer" />
            </label>
          </div>
        </div>
      `;

      // Gắn gọn BÊN TRONG khung 6 (#s14-panel-background-box) ngay dưới Cụm 6.1 để không bị trồi ra ngoài khi khung 6 thu gọn và không chồng lấn thanh nổi Tab 5
      if (subAccHost) {
        subAccHost.insertAdjacentElement('afterend', card);
      } else if (bgPanelBox) {
        bgPanelBox.appendChild(card);
      } else {
        fallbackHost.insertAdjacentElement('afterend', card);
      }

      card.querySelectorAll('[data-bg-opt-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.applySmartBackdropSettings({ perfMode: btn.getAttribute('data-bg-opt-mode') });
        });
      });
      card.querySelector('#mod22-oss-bg-light-slider')?.addEventListener('input', (e) => {
        this.applySmartBackdropSettings({ lightFilterPct: Number(e.target.value) });
      });
      card.querySelector('#mod22-oss-bg-blur-slider')?.addEventListener('input', (e) => {
        this.applySmartBackdropSettings({ blurPx: Number(e.target.value) });
      });

      NS.i18n?.translateElement?.(card);
    }

    /**
     * Trình phát Video cục bộ / Luồng HLS (.m3u8) tích hợp Plyr + hls.js + NoSleep.js
     * kèm nút Cửa sổ nổi (PiP) 1 chạm, Giữ sáng màn hình & Thanh kéo Lặp đoạn A–B trực quan!
     */
    async toggleWakeLockNoSleep(forceState = null) {
      const target = forceState === null ? !this._wakeLockActive : Boolean(forceState);
      if (target) {
        try {
          if (globalScope.navigator?.wakeLock?.request) {
            this._screenWakeLock = await globalScope.navigator.wakeLock.request('screen');
          }
        } catch (_eWl) {}
        try {
          const hub = this.getHub();
          if (!globalScope.NoSleep && hub?.ensureLoaded) {
            await hub.ensureLoaded('nosleep_js', { timeoutMs: 8000 });
          }
          if (typeof globalScope.NoSleep === 'function') {
            if (!this._noSleepInstance) this._noSleepInstance = new globalScope.NoSleep();
            await this._noSleepInstance.enable();
          }
        } catch (_eNs) {}
        this._wakeLockActive = true;
      } else {
        try { await this._screenWakeLock?.release?.(); } catch (_eR) {}
        this._screenWakeLock = null;
        try { this._noSleepInstance?.disable?.(); } catch (_eD) {}
        this._wakeLockActive = false;
      }
      const btn = document.getElementById('btn-c4-nosleep-toggle');
      if (btn) {
        btn.textContent = this._wakeLockActive ? '🔋 Đang giữ sáng & phát nền' : '🔋 Giữ sáng & phát nền';
        btn.className = this._wakeLockActive
          ? 'px-3 py-2 min-h-[38px] rounded-xl bg-emerald-600 text-white border border-emerald-400 text-xs font-bold cursor-pointer'
          : 'px-3 py-2 min-h-[38px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-bold cursor-pointer';
      }
      return this._wakeLockActive;
    }

    async triggerUniversalPiP() {
      const localVid = document.getElementById('c4-local-hls-video');
      if (localVid && localVid.readyState >= 1 && !localVid.paused) {
        try {
          if (document.pictureInPictureElement === localVid) {
            await document.exitPictureInPicture();
            return { ok: true, mode: 'exited-video-pip' };
          }
          if (typeof localVid.requestPictureInPicture === 'function') {
            await localVid.requestPictureInPicture();
            return { ok: true, mode: 'native-video-pip' };
          }
        } catch (_eVp) {}
      }
      if (NS.youtubePlayer?.bgManager?.openDesktopFloatingWindow) {
        return NS.youtubePlayer.bgManager.openDesktopFloatingWindow();
      }
      const btn = document.getElementById('btn-mod39-system-pip');
      if (btn) {
        btn.click();
        return { ok: true, mode: 'mod39-pip-btn' };
      }
      NS.utils?.showToast?.('💡 Hãy mở 1 video YouTube hoặc chọn tệp video trên máy trước khi bật Cửa sổ nổi!', 'info', 2800);
      return { ok: false };
    }

    _mountProVideoPipAndHlsCard() {
      const stageWrap = document.getElementById('mod39-player-stage-wrapper');
      const anchor = stageWrap?.closest?.('.space-y-3, .space-y-4, section, div.rounded-2xl') || stageWrap;
      if (!anchor || document.getElementById('mod39-oss-video-toolkit-card')) return;

      const card = document.createElement('div');
      card.id = 'mod39-oss-video-toolkit-card';
      card.setAttribute('data-at-id', 'mod39-oss-video-toolkit-card');
      card.className = 'mt-3 p-3 rounded-2xl border border-violet-500/35 bg-zinc-950/90 space-y-2.5 text-xs min-w-0 max-w-full overflow-hidden';
      card.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-bold text-violet-200 text-xs sm:text-sm">🎬 Cửa Sổ Nổi, Phát Nền &amp; Video Trên Máy</span>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" id="btn-c4-video-pip" data-at-id="c4-video-pip" class="px-3 py-2 min-h-[38px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold cursor-pointer shadow">🖼️ Cửa sổ nổi (PiP)</button>
            <button type="button" id="btn-c4-nosleep-toggle" data-at-id="c4-nosleep-toggle" class="px-3 py-2 min-h-[38px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-bold cursor-pointer">🔋 Giữ sáng &amp; phát nền</button>
          </div>
        </div>

        <details id="c4-local-hls-accordion" class="rounded-xl border border-zinc-800 bg-zinc-900/70">
          <summary class="cursor-pointer select-none px-3 py-2 min-h-[38px] flex items-center justify-between gap-2 font-bold text-zinc-200 hover:text-white">
            <span>🎞️ Xem Video từ máy (.MP4/.WebM) hoặc Link luồng (.m3u8) có Lặp A–B ▾</span>
          </summary>
          <div class="p-3 pt-2 border-t border-zinc-800 space-y-2.5">
            <div class="flex flex-wrap items-center gap-2">
              <label class="px-3 py-2 min-h-[38px] inline-flex items-center rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">
                📂 Chọn Video từ máy
                <input id="inp-c4-local-video-file" type="file" accept="video/*,.mp4,.webm,.mkv,.mov" class="hidden" />
              </label>
              <input id="inp-c4-hls-url" type="url" placeholder="Hoặc dán link video .mp4 / .m3u8 trực tiếp..." class="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-100 text-xs" />
              <button type="button" id="btn-c4-load-hls" class="px-3 py-2 min-h-[38px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer">▶ Phát ngay</button>
            </div>
            <div id="c4-video-stage" class="hidden space-y-2">
              <video id="c4-local-hls-video" controls playsinline class="w-full max-h-[340px] rounded-xl bg-black"></video>
              <div class="p-2.5 rounded-xl bg-zinc-950/90 border border-zinc-800 space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span class="font-bold text-emerald-300">🔁 Thanh kéo Lặp đoạn A–B trực quan</span>
                  <span id="c4-vid-ab-readout" class="font-monoCode text-zinc-300">A: 00:00 ➔ B: 00:30</span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label class="flex items-center gap-2 text-[11px] text-zinc-300">
                    <span class="font-bold text-emerald-300">Đầu A</span>
                    <input id="c4-vid-ab-a" type="range" min="0" max="100" step="0.5" value="0" class="flex-1 accent-emerald-500" />
                  </label>
                  <label class="flex items-center gap-2 text-[11px] text-zinc-300">
                    <span class="font-bold text-amber-300">Cuối B</span>
                    <input id="c4-vid-ab-b" type="range" min="0" max="100" step="0.5" value="30" class="flex-1 accent-amber-500" />
                  </label>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <button type="button" id="btn-c4-vid-mark-a" class="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 text-emerald-200 font-bold cursor-pointer">📍 Đặt A tại đây</button>
                  <button type="button" id="btn-c4-vid-mark-b" class="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 text-amber-200 font-bold cursor-pointer">📍 Đặt B tại đây</button>
                  <button type="button" id="btn-c4-vid-loop-toggle" class="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold cursor-pointer">🔁 Lặp A–B: Tắt</button>
                  <button type="button" id="btn-c4-vid-native-pip" class="ml-auto px-3 py-1.5 min-h-[34px] rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-bold cursor-pointer">🖼️ Cửa sổ nổi</button>
                </div>
              </div>
            </div>
          </div>
        </details>
      `;

      anchor.insertAdjacentElement('afterend', card);

      let vidAbA = 0, vidAbB = 30, vidAbOn = false;
      const vidEl = card.querySelector('#c4-local-hls-video');
      const stageEl = card.querySelector('#c4-video-stage');
      const slA = card.querySelector('#c4-vid-ab-a');
      const slB = card.querySelector('#c4-vid-ab-b');
      const readout = card.querySelector('#c4-vid-ab-readout');
      const loopBtn = card.querySelector('#btn-c4-vid-loop-toggle');

      const fmtClk = (sec) => {
        const s = Math.max(0, Math.floor(sec || 0));
        return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      };
      const syncVidAbUi = () => {
        if (slA) slA.value = String(vidAbA);
        if (slB) slB.value = String(vidAbB);
        if (readout) readout.textContent = `A: ${fmtClk(vidAbA)} ➔ B: ${fmtClk(vidAbB)}`;
        if (loopBtn) {
          loopBtn.textContent = vidAbOn ? '🔁 Lặp A–B: Bật' : '🔁 Lặp A–B: Tắt';
          loopBtn.className = vidAbOn
            ? 'px-2.5 py-1.5 min-h-[34px] rounded-lg bg-emerald-600 text-white font-bold cursor-pointer'
            : 'px-2.5 py-1.5 min-h-[34px] rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold cursor-pointer';
        }
      };

      const attachPlyrIfReady = async () => {
        if (!vidEl || this._c4PlyrInstance) return;
        try {
          const hub = this.getHub();
          if (!globalScope.Plyr && hub?.ensureLoaded) {
            await hub.ensureLoaded('plyr_js', { timeoutMs: 8000 });
          }
          if (typeof globalScope.Plyr === 'function') {
            this._c4PlyrInstance = new globalScope.Plyr(vidEl, {
              controls: ['play-large', 'play', 'progress', 'current-time', 'mute', 'volume', 'settings', 'pip', 'fullscreen'],
              speed: { selected: 1, options: [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] },
            });
          }
        } catch (_ePl) {}
      };

      const loadVideoSource = async (srcUrl, isHls = false) => {
        if (!vidEl || !srcUrl) return;
        stageEl?.classList.remove('hidden');
        try { this._c4HlsInstance?.destroy?.(); } catch (_eDh) {}
        this._c4HlsInstance = null;
        if (isHls || /\.m3u8(\?|$)/i.test(srcUrl)) {
          try {
            const hub = this.getHub();
            if (!globalScope.Hls && hub?.ensureLoaded) {
              await hub.ensureLoaded('hls_js', { timeoutMs: 10000 });
            }
            if (globalScope.Hls?.isSupported?.()) {
              const hls = new globalScope.Hls({ enableWorker: true, lowLatencyMode: true });
              hls.loadSource(srcUrl);
              hls.attachMedia(vidEl);
              this._c4HlsInstance = hls;
            } else {
              vidEl.src = srcUrl;
            }
          } catch (_eH) {
            vidEl.src = srcUrl;
          }
        } else {
          vidEl.src = srcUrl;
        }
        await attachPlyrIfReady();
        try { await vidEl.play(); } catch (_ePlay) {}
      };

      vidEl?.addEventListener('loadedmetadata', () => {
        const dur = Number.isFinite(vidEl.duration) && vidEl.duration > 1 ? Math.floor(vidEl.duration) : 100;
        if (slA) slA.max = String(dur);
        if (slB) slB.max = String(dur);
        vidAbA = 0;
        vidAbB = Math.min(dur, Math.max(10, Math.round(dur * 0.25)));
        syncVidAbUi();
      });
      vidEl?.addEventListener('timeupdate', () => {
        if (vidAbOn && vidAbB > vidAbA + 0.5 && vidEl.currentTime >= vidAbB) {
          vidEl.currentTime = vidAbA;
        }
      });

      card.querySelector('#inp-c4-local-video-file')?.addEventListener('change', (ev) => {
        const f = ev.target?.files?.[0];
        if (!f) return;
        if (this._c4ObjUrl) { try { URL.revokeObjectURL(this._c4ObjUrl); } catch (_e) {} }
        this._c4ObjUrl = URL.createObjectURL(f);
        loadVideoSource(this._c4ObjUrl, false);
      });
      card.querySelector('#btn-c4-load-hls')?.addEventListener('click', () => {
        const u = String(card.querySelector('#inp-c4-hls-url')?.value || '').trim();
        if (!u) return NS.utils?.showToast?.('💡 Hãy dán đường dẫn video (.mp4 / .m3u8) trước.', 'info');
        loadVideoSource(u, /\.m3u8/i.test(u));
      });
      slA?.addEventListener('input', () => { vidAbA = Number(slA.value); if (vidAbB <= vidAbA + 1) vidAbB = vidAbA + 1; syncVidAbUi(); });
      slB?.addEventListener('input', () => { vidAbB = Number(slB.value); if (vidAbA >= vidAbB - 1) vidAbA = Math.max(0, vidAbB - 1); syncVidAbUi(); });
      card.querySelector('#btn-c4-vid-mark-a')?.addEventListener('click', () => { vidAbA = Number(vidEl?.currentTime || 0); if (vidAbB <= vidAbA + 1) vidAbB = vidAbA + 5; syncVidAbUi(); });
      card.querySelector('#btn-c4-vid-mark-b')?.addEventListener('click', () => { vidAbB = Number(vidEl?.currentTime || vidAbA + 5); if (vidAbB <= vidAbA + 1) vidAbA = Math.max(0, vidAbB - 5); syncVidAbUi(); });
      loopBtn?.addEventListener('click', () => { vidAbOn = !vidAbOn; if (vidAbOn && vidEl) vidEl.currentTime = vidAbA; syncVidAbUi(); });
      card.querySelector('#btn-c4-vid-native-pip')?.addEventListener('click', () => this.triggerUniversalPiP());
      card.querySelector('#btn-c4-video-pip')?.addEventListener('click', () => this.triggerUniversalPiP());
      card.querySelector('#btn-c4-nosleep-toggle')?.addEventListener('click', () => this.toggleWakeLockNoSleep());

      // Thanh mở rộng YouTube Phát Nền (Mobile + Desktop) & Cửa Sổ Nổi Document PiP
      if (!card.querySelector('#c4-yt-bg-pip-bar')) {
        const ytBar = document.createElement('div');
        ytBar.id = 'c4-yt-bg-pip-bar';
        ytBar.className = 'mt-2 pt-2.5 border-t border-zinc-800/80 space-y-2';
        ytBar.innerHTML = `
          <div class="text-[11px] font-bold text-amber-200">🎬 YouTube Phát Nền &amp; Cửa Sổ Nổi (Mobile + Desktop):</div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" id="btn-c4-yt-doc-pip" data-at-id="c4-yt-doc-pip" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer shadow">🪟 Cửa Sổ Nổi YouTube (PiP)</button>
            <button type="button" id="btn-c4-yt-bg-audio" data-at-id="c4-yt-bg-audio" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer shadow">🎧 Phát Nhạc Nền (Tắt Màn Hình)</button>
          </div>
          <div id="c4-yt-bg-status" class="hidden text-[11px] text-emerald-200 px-2.5 py-1.5 rounded-xl bg-emerald-950/50 border border-emerald-500/35"></div>
          <audio id="c4-yt-bg-native-audio" controls playsinline class="hidden w-full h-9 rounded-lg"></audio>
        `;
        card.appendChild(ytBar);

        ytBar.querySelector('#btn-c4-yt-doc-pip')?.addEventListener('click', () => this.openYoutubeFloatingPiP());
        ytBar.querySelector('#btn-c4-yt-bg-audio')?.addEventListener('click', () => {
          const st = ytBar.querySelector('#c4-yt-bg-status');
          const au = ytBar.querySelector('#c4-yt-bg-native-audio');
          this.startYoutubeBackgroundStream(au, st);
        });
      }

      NS.i18n?.translateElement?.(card);
    }

    /**
     * Trích ID video YouTube hiện đang phát trong Mod 39 / ô dán link Tab 5
     */
    getActiveYoutubeVideoId() {
      const inputs = [
        document.getElementById('input-mod39-step2-url')?.value,
        document.getElementById('input-mod39-guide-url')?.value,
        document.getElementById('inp-c4-hls-url')?.value,
      ];
      try {
        const curRaw = globalScope.localStorage?.getItem('noir_v39_mod39_current_video_v1');
        if (curRaw) {
          const parsed = JSON.parse(curRaw);
          if (parsed?.videoId) inputs.unshift(parsed.videoId);
        }
      } catch (_e) {}
      for (const raw of inputs) {
        const s = String(raw || '').trim();
        if (!s) continue;
        if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
        const m = s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/);
        if (m) return m[1];
      }
      return '';
    }

    /**
     * Tầng 1 + Tầng 2: Cửa sổ nổi PiP YouTube cho cả Desktop (Document PiP) & Mobile (Direct Stream Video PiP)
     */
    async openYoutubeFloatingPiP() {
      const vidId = this.getActiveYoutubeVideoId();
      // Ưu tiên Document Picture-in-Picture trên Desktop (Chrome / Edge / Brave — nổi luôn trên mọi app kể cả dùng iframe chính chủ!)
      if (globalScope.documentPictureInPicture && typeof globalScope.documentPictureInPicture.requestWindow === 'function') {
        const playerHost =
          document.querySelector('#s14-panel-youtube-box iframe[src*="youtube"]')?.parentElement ||
          document.getElementById('s14-panel-youtube-box');
        if (playerHost) {
          try {
            const pipWin = await globalScope.documentPictureInPicture.requestWindow({ width: 440, height: 300 });
            const origParent = playerHost.parentElement;
            const origNext = playerHost.nextSibling;
            pipWin.document.body.style.cssText = 'margin:0;background:#09090b;color:#f4f4f5;display:flex;flex-direction:column;height:100vh;font-family:"Be Vietnam Pro",sans-serif;';
            const hdr = pipWin.document.createElement('div');
            hdr.style.cssText = 'padding:6px 10px;background:#18181b;font-size:11px;font-weight:700;color:#34d399;display:flex;justify-content:space-between;align-items:center;';
            hdr.textContent = '🪟 Cửa Sổ Nổi YouTube — Đóng cửa sổ để trả về Tab 5';
            pipWin.document.body.appendChild(hdr);
            const wrap = pipWin.document.createElement('div');
            wrap.style.cssText = 'flex:1;min-height:0;overflow:auto;';
            wrap.appendChild(playerHost);
            pipWin.document.body.appendChild(wrap);
            pipWin.addEventListener('pagehide', () => {
              if (origParent) {
                if (origNext) origParent.insertBefore(playerHost, origNext);
                else origParent.appendChild(playerHost);
              }
            });
            NS.utils?.showToast?.('🪟 Đã mở Cửa Sổ Nổi YouTube luôn ở trên cùng!', 'success', 3000);
            return true;
          } catch (_eDocPip) {}
        }
      }
      // Dự phòng Mobile & Safari: lấy luồng video trực tiếp nạp vào thẻ <video> rồi bật Video PiP gốc hệ điều hành!
      if (vidId) {
        const stream = await this.resolveYoutubeDirectStream(vidId, 'video');
        const vidEl = document.getElementById('c4-local-video-el');
        if (stream?.url && vidEl) {
          vidEl.src = stream.url;
          vidEl.classList.remove('hidden');
          await vidEl.play().catch(() => {});
          this.syncOsMediaSession({ title: stream.title || 'YouTube Video', artist: stream.author || 'YouTube', artworkUrl: stream.thumbnailUrl, mediaEl: vidEl });
          return this.triggerUniversalPiP();
        }
      }
      return this.triggerUniversalPiP();
    }

    /**
     * Tách luồng audio/video trực tiếp qua các máy chủ Piped/Invidious mã nguồn mở sống để phát nền tắt màn hình trên Mobile!
     */
    async resolveYoutubeDirectStream(videoId, prefer = 'audio') {
      if (!videoId) return null;
      const endpoints = [
        { type: 'piped', url: `https://api.piped.private.coffee/streams/${videoId}` },
        { type: 'piped', url: `https://pipedapi.ducks.party/streams/${videoId}` },
        { type: 'piped', url: `https://pipedapi.reallyaweso.me/streams/${videoId}` },
        { type: 'invidious', url: `https://inv.nadeko.net/api/v1/videos/${videoId}` },
        { type: 'invidious', url: `https://invidious.nerdvpn.de/api/v1/videos/${videoId}` },
      ];
      for (const ep of endpoints) {
        try {
          const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const timer = setTimeout(() => ctrl?.abort?.(), 4800);
          const resp = await fetch(ep.url, { signal: ctrl?.signal });
          clearTimeout(timer);
          if (!resp.ok) continue;
          const data = await resp.json();
          if (ep.type === 'piped') {
            if (prefer === 'audio' && Array.isArray(data.audioStreams) && data.audioStreams.length) {
              const best = data.audioStreams.find((s) => /mp4|m4a/i.test(s.mimeType || '')) || data.audioStreams[0];
              if (best?.url) return { url: best.url, title: data.title, author: data.uploader, thumbnailUrl: data.thumbnailUrl, hls: false };
            }
            if (data.hls) return { url: data.hls, title: data.title, author: data.uploader, thumbnailUrl: data.thumbnailUrl, hls: true };
            if (Array.isArray(data.videoStreams) && data.videoStreams[0]?.url) {
              return { url: data.videoStreams[0].url, title: data.title, author: data.uploader, thumbnailUrl: data.thumbnailUrl, hls: false };
            }
          } else {
            const list = prefer === 'audio'
              ? (data.adaptiveFormats || []).filter((f) => /audio/i.test(f.type || ''))
              : (data.formatStreams || []);
            if (list[0]?.url) {
              return { url: list[0].url, title: data.title, author: data.author, thumbnailUrl: data.videoThumbnails?.[0]?.url, hls: false };
            }
          }
        } catch (_eEp) {}
      }
      return null;
    }

    syncOsMediaSession({ title, artist, artworkUrl, mediaEl }) {
      if (typeof navigator === 'undefined' || !navigator.mediaSession) return;
      try {
        if (typeof globalScope.MediaMetadata === 'function') {
          navigator.mediaSession.metadata = new globalScope.MediaMetadata({
            title: title || 'Đang phát từ Tab 5',
            artist: artist || 'Web Viết Tiểu Thuyết Của Bi',
            artwork: artworkUrl ? [{ src: artworkUrl, sizes: '512x512', type: 'image/jpeg' }] : [],
          });
        }
        navigator.mediaSession.setActionHandler('play', () => mediaEl?.play?.().catch(() => {}));
        navigator.mediaSession.setActionHandler('pause', () => mediaEl?.pause?.());
        navigator.mediaSession.setActionHandler('seekbackward', () => { if (mediaEl) mediaEl.currentTime = Math.max(0, mediaEl.currentTime - 10); });
        navigator.mediaSession.setActionHandler('seekforward', () => { if (mediaEl) mediaEl.currentTime = (mediaEl.currentTime || 0) + 10; });
      } catch (_eMs) {}
    }

    async startYoutubeBackgroundStream(audioEl, statusEl) {
      const vidId = this.getActiveYoutubeVideoId();
      if (!vidId) {
        NS.utils?.showToast?.('💡 Hãy mở hoặc dán link 1 video YouTube ở khung phía trên trước khi bật Phát Nhạc Nền!', 'info', 3400);
        return false;
      }
      if (statusEl) {
        statusEl.classList.remove('hidden');
        statusEl.textContent = '⏳ Đang tách luồng âm thanh sạch cho chế độ Nghe Nền & Màn hình khóa...';
      }
      const stream = await this.resolveYoutubeDirectStream(vidId, 'audio');
      if (stream?.url && audioEl) {
        audioEl.src = stream.url;
        audioEl.classList.remove('hidden');
        await audioEl.play().catch(() => {});
        this.syncOsMediaSession({ title: stream.title, artist: stream.author, artworkUrl: stream.thumbnailUrl, mediaEl: audioEl });
        if (statusEl) {
          statusEl.textContent = `🎧 Đang phát nền: "${stream.title || vidId}" (hỗ trợ tắt màn hình & nút điều khiển tai nghe / màn hình khóa!)`;
        }
        NS.utils?.showToast?.('🎧 Đã bật Phát Nhạc Nền YouTube + điều khiển màn hình khóa!', 'success', 3200);
        return true;
      }
      if (statusEl) {
        statusEl.textContent = 'ℹ️ Video này đang giới hạn tách luồng công cộng. Bạn có thể bật "🪟 Cửa Sổ Nổi YouTube (PiP)" hoặc bật "Giữ sáng màn hình" để nghe liên tục.';
      }
      return false;
    }

    _bindAudioAndYouTubeHooks() {
      const mp3Input = document.getElementById('s8-custom-mp3-input');
      if (mp3Input && !mp3Input.dataset.ossC4Bound) {
        mp3Input.dataset.ossC4Bound = 'true';
        mp3Input.addEventListener('change', async (ev) => {
          const file = ev.target?.files?.[0];
          if (!file) return;
          await this.extractAudioMetadata(file, file.name);
          await this.decodePeaksFromFile(file);
          setTimeout(() => this.tryAttachWaveSurferToAudio(), 260);
        });
      }

      const audioEl = document.getElementById('s8-native-audio-bar');
      if (audioEl && !audioEl.dataset.ossC4Bound) {
        audioEl.dataset.ossC4Bound = 'true';
        audioEl.addEventListener('loadedmetadata', () => {
          if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
            this._durationSec = audioEl.duration;
            if (this._lastMetadata) {
              this._lastMetadata.durationSec = audioEl.duration;
              this._renderId3MetaBanner();
            }
            this._drawFallbackWaveformCanvas();
          }
          this.tryAttachWaveSurferToAudio();
        });
        audioEl.addEventListener('timeupdate', () => {
          if (this._abActive && this._pointBSec > this._pointASec + 0.05 && audioEl.currentTime >= this._pointBSec) {
            audioEl.currentTime = this._pointASec;
          }
          this._drawFallbackWaveformCanvas();
        });
      }

      // Đồng bộ từ thanh trượt A-B gốc của Mod 21 sang WaveSurfer
      const slA = document.getElementById('s11-slider-point-a');
      const slB = document.getElementById('s11-slider-point-b');
      if (slA && !slA.dataset.ossC4Bound) {
        slA.dataset.ossC4Bound = 'true';
        slA.addEventListener('input', () => {
          this.setAbLoopPoints(Number(slA.value), Math.max(Number(slA.value) + 0.5, this._pointBSec), { skipDomSync: true });
        });
      }
      if (slB && !slB.dataset.ossC4Bound) {
        slB.dataset.ossC4Bound = 'true';
        slB.addEventListener('input', () => {
          this.setAbLoopPoints(Math.min(this._pointASec, Math.max(0, Number(slB.value) - 0.5)), Number(slB.value), { skipDomSync: true });
        });
      }
    }
  }

  const engine = new NoirOssCluster4Engine();
  engine.parseId3TagsFromArrayBuffer = parseId3TagsFromArrayBuffer;
  engine.formatMsClock = formatMsClock;

  NS.ossCluster4 = engine;
  globalScope.NoirOssCluster4 = engine;

  if (typeof document !== 'undefined') {
    const init = () => engine.mountTab5Ui();
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      setTimeout(init, 180);
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
