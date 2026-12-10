/**
 * ============================================================================
 * 📦 GIỌNG ĐĂNG — BỘ ĐÓNG GÓI & NHẬP TỆP GÓI GIỌNG (.GIONGDANG.ZIP) (v184)
 * (modules/giongdang/giongDangVoicePackCodec.js)
 * ============================================================================
 * - Đóng gói trọn vẹn hồ sơ giọng đã tạo thành 1 tệp `.giongdang.zip` chuẩn
 *   PKZIP STORE (CRC-32 + UTF-8, chạy 100% nội bộ trên cả Mobile & PC):
 *     1. `voice_pack_manifest.json` (tên giọng, ngôn ngữ, dấu vân tay F0, trạng thái đã train)
 *     2. `speaker_embedding.b64` (vector âm sắc thật OpenVoice v2 nếu đã tạo)
 *     3. `clips/<lang>/<anchorId>.wav` (toàn bộ 9+ mẫu thu ngữ khí sạch)
 * - Tự động lưu bản sao vào thư mục ổ cứng `08_Ho_So_Giong_Dang/` qua `NS.fsEngine`.
 * - Nhập lại `.giongdang.zip` ở máy tính/điện thoại khác trong 1 chạm không cần thu lại!
 * ============================================================================
 */
(function initGiongDangVoicePackCodec(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const VOICE_DISK_SUBFOLDER = '08_Ho_So_Giong_Dang';

  // Bảng CRC-32 chuẩn PKZIP
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function encodeUtf8(str) {
    return new TextEncoder().encode(String(str ?? ''));
  }

  function decodeUtf8(bytes) {
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  }

  function buildPureStoreZip(entries) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (let i = 0; i < entries.length; i += 1) {
      const nameBytes = encodeUtf8(entries[i].path);
      const dataBytes =
        entries[i].data instanceof Uint8Array
          ? entries[i].data
          : encodeUtf8(entries[i].data);
      const sum = crc32(dataBytes);

      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true); // STORE
      lv.setUint32(14, sum, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lh.set(nameBytes, 30);
      localParts.push(lh, dataBytes);

      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint32(16, sum, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);
      centralParts.push(ch);

      offset += lh.length + dataBytes.length;
    }

    const cdSize = centralParts.reduce((a, b) => a + b.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);

    const out = new Uint8Array(offset + cdSize + 22);
    let p = 0;
    for (const part of localParts) {
      out.set(part, p);
      p += part.length;
    }
    for (const part of centralParts) {
      out.set(part, p);
      p += part.length;
    }
    out.set(eocd, p);
    return new Blob([out.buffer], { type: 'application/zip' });
  }

  function parsePureStoreZip(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // Tìm EOCD từ cuối tệp
    let eocdOff = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i -= 1) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOff = i;
        break;
      }
    }
    if (eocdOff < 0) throw new Error('Tệp gói giọng không phải định dạng .giongdang.zip hợp lệ.');

    const entryCount = view.getUint16(eocdOff + 10, true);
    let cdOff = view.getUint32(eocdOff + 16, true);
    const files = [];

    for (let i = 0; i < entryCount && cdOff + 46 <= bytes.length; i += 1) {
      if (view.getUint32(cdOff, true) !== 0x02014b50) break;
      const compSize = view.getUint32(cdOff + 20, true);
      const nameLen = view.getUint16(cdOff + 28, true);
      const extraLen = view.getUint16(cdOff + 30, true);
      const commentLen = view.getUint16(cdOff + 32, true);
      const localOff = view.getUint32(cdOff + 42, true);
      const pathStr = decodeUtf8(bytes.subarray(cdOff + 46, cdOff + 46 + nameLen));

      const lhNameLen = view.getUint16(localOff + 26, true);
      const lhExtraLen = view.getUint16(localOff + 28, true);
      const dataStart = localOff + 30 + lhNameLen + lhExtraLen;
      const data = bytes.slice(dataStart, dataStart + compSize);
      files.push({ path: pathStr, data });
      cdOff += 46 + nameLen + extraLen + commentLen;
    }
    return files;
  }

  function sanitizePackSlug(name) {
    return String(name || 'Giong_Dang')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'Giong_Dang';
  }

  async function buildVoicePackZipBlob(profile, clips) {
    const entries = [];
    const clipMetas = [];

    for (let i = 0; i < clips.length; i += 1) {
      const c = clips[i];
      if (!c?.wavBlob) continue;
      const wavBuf = new Uint8Array(await c.wavBlob.arrayBuffer());
      const relPath = `clips/${c.lang || 'vi'}/${c.anchorId}.wav`;
      const txtPath = `clips/${c.lang || 'vi'}/${c.anchorId}.txt`;
      entries.push({ path: relPath, data: wavBuf });
      entries.push({ path: txtPath, data: String(c.promptText || '') });
      clipMetas.push({
        anchorId: c.anchorId,
        lang: c.lang || 'vi',
        promptText: c.promptText || '',
        durationSec: c.durationSec || 0,
        snrDb: c.snrDb || 25,
        metrics: c.metrics || {},
        relPath,
        txtPath,
      });
    }

    if (profile.speakerEmbeddingB64) {
      entries.push({
        path: 'speaker_embedding.b64',
        data: String(profile.speakerEmbeddingB64),
      });
    }

    // v188 V2: Luôn trích xuất & đính kèm đầy đủ Prosody DNA (tốc độ nói thật, dải F0, nhịp nghỉ, 9 trục ngữ khí)
    // + best_reference_clean.wav + best_reference_transcript.txt chuẩn cho mọi engine OSS (VieNeu-TTS/F5-TTS/OpenVoice v2)!
    let timbreProfile = profile.timbreProfile || null;
    if ((!timbreProfile || !timbreProfile.naturalSyllablesPerSec) && NS.giongDangBrowserTransfer?.extractTimbreProfileFromClips && Array.isArray(clips) && clips.length > 0) {
      try {
        timbreProfile = await NS.giongDangBrowserTransfer.extractTimbreProfileFromClips(clips);
      } catch (_eTp) {}
    }
    if (timbreProfile) {
      entries.push({
        path: 'voice_timbre_profile.json',
        data: JSON.stringify(timbreProfile, null, 2),
      });
      entries.push({
        path: 'prosody_dna.json',
        data: JSON.stringify(
          {
            version: timbreProfile.version || 'v188_prosody_dna_v2',
            medianF0Hz: timbreProfile.medianF0Hz,
            f0P10Hz: timbreProfile.f0P10Hz,
            f0P90Hz: timbreProfile.f0P90Hz,
            f0RangeSemitones: timbreProfile.f0RangeSemitones,
            naturalSyllablesPerSec: timbreProfile.naturalSyllablesPerSec,
            recommendedSpeed: timbreProfile.recommendedSpeed,
            avgClausePauseMs: timbreProfile.avgClausePauseMs,
            bestReferenceClipId: timbreProfile.bestReferenceClipId,
            recommendedGeminiVoice: timbreProfile.recommendedGeminiVoice,
            perAnchorDna: timbreProfile.perAnchorDna || {},
          },
          null,
          2
        ),
      });
    }

    // Đính kèm đoạn mẫu tham chiếu sạch nhất (Zero-Shot Reference Anchor chuẩn VieNeu-TTS / F5-TTS / CosyVoice 2)
    const bestClip =
      clips.find((c) => c?.wavBlob && c.anchorId === timbreProfile?.bestReferenceClipId) ||
      clips.find((c) => c?.wavBlob && c.anchorId === 'neutral_warm') ||
      clips.find((c) => c?.wavBlob);
    if (bestClip?.wavBlob) {
      const bestBuf = new Uint8Array(await bestClip.wavBlob.arrayBuffer());
      entries.push({ path: 'best_reference_clean.wav', data: bestBuf });
      entries.push({ path: 'best_reference_transcript.txt', data: String(bestClip.promptText || '') });
    }

    // v193: Luôn đính kèm Hộ Chiếu Âm Học 12 chỉ số (acoustic_passport.json)
    let acousticPassport = profile.acousticPassport || null;
    if (!acousticPassport && NS.giongDangVoiceAnalyzerPro?.buildAcousticPassportFromClips && Array.isArray(clips) && clips.length > 0) {
      try {
        acousticPassport = await NS.giongDangVoiceAnalyzerPro.buildAcousticPassportFromClips(clips, {
          lockedAccent: profile.lockedAccent || 'north_hanoi',
        });
      } catch (_eAp) {}
    }
    // v220: Chuẩn hóa Hộ Chiếu Âm Học Schema v3 (đủ f0MedianHz, chestEnergyRatio100_320Hz, recommendedBaseVoice, eq10BandGainsDb)
    const f0MedV3 = Number(
      acousticPassport?.f0MedianHz ||
      acousticPassport?.medianF0Hz ||
      timbreProfile?.medianF0Hz ||
      profile.fingerprint?.medianF0Hz ||
      0
    );
    const isMaleDeepV3 = f0MedV3 > 0 ? f0MedV3 <= 155 : true;
    const rawBandsV3 =
      (Array.isArray(acousticPassport?.eq10BandGainsDb) && acousticPassport.eq10BandGainsDb.length >= 10 && acousticPassport.eq10BandGainsDb) ||
      (Array.isArray(timbreProfile?.spectralBandsDb) && timbreProfile.spectralBandsDb.length >= 10 && timbreProfile.spectralBandsDb) ||
      (isMaleDeepV3 ? [1.8, 2.2, 1.5, 0.4, -0.5, -0.8, -0.4, 0.0, 0.2, 0.35] : [0.4, 0.6, 0.5, 0.2, 0.0, -0.3, -0.2, 0.1, 0.3, 0.4]);
    const normalizedPassportV3 = {
      ...(acousticPassport || {}),
      f0MedianHz: f0MedV3 > 0 ? Number(f0MedV3.toFixed(1)) : 120.0,
      medianF0Hz: f0MedV3 > 0 ? Number(f0MedV3.toFixed(1)) : 120.0,
      f0RangeSt: Number(acousticPassport?.f0RangeSt || timbreProfile?.f0RangeSt || 5.2),
      chestEnergyRatio100_320Hz: Number(acousticPassport?.chestEnergyRatio100_320Hz || (isMaleDeepV3 ? 0.44 : 0.28)),
      spectralTiltDbPerOct: Number(acousticPassport?.spectralTiltDbPerOct || (isMaleDeepV3 ? -7.8 : -5.6)),
      naturalSyllablesPerSec: Number(acousticPassport?.naturalSyllablesPerSec || timbreProfile?.naturalSyllablesPerSec || 4.2),
      recommendedBaseVoice: acousticPassport?.recommendedBaseVoice || (isMaleDeepV3 ? 'vi_VN-25hours_single-low' : 'vi_VN-vais1000-medium'),
      eq10BandGainsDb: rawBandsV3.slice(0, 10).map((x) => Number(Number(x || 0).toFixed(2))),
    };
    acousticPassport = normalizedPassportV3;
    entries.push({
      path: 'acoustic_passport.json',
      data: JSON.stringify(normalizedPassportV3, null, 2),
    });

    // v194: Chốt cứng bộ hiệu chuẩn cố định (lockedCalibration) từ 12 chỉ số + 10-Band EQ ngay khi xuất file!
    let lockedCalibration = profile.lockedCalibration || null;
    if (!lockedCalibration && NS.giongDangBrowserTransfer?.computeLockedCalibration && (acousticPassport || timbreProfile)) {
      try {
        lockedCalibration = NS.giongDangBrowserTransfer.computeLockedCalibration(
          acousticPassport,
          timbreProfile,
          profile.id
        );
      } catch (_eLc) {}
    }

    const sanitizedCloudClone = profile.cloudClone
      ? (NS.giongDangCloudClone?.sanitizeConfigForExport?.(profile.cloudClone) || {
          provider: profile.cloudClone.provider,
          voiceId: profile.cloudClone.voiceId,
          voiceName: profile.cloudClone.voiceName,
          modelId: profile.cloudClone.modelId,
          seed: profile.cloudClone.seed,
          voiceSettings: profile.cloudClone.voiceSettings,
        })
      : null;

    // v224 Schema v3.1: Tự trích xuất 3–5 mẫu hơi thở thật `breaths/breath_01..05.wav` từ bản ghi người dùng
    // (dùng Pure-JS RMS + Spectral Flatness fallback mượt 0ms khi Silero VAD ONNX chưa nạp)
    const dsp = NS.giongDangPureDsp || global.NoirGiongDangPureDsp;
    const breathPaths = [];
    if (dsp?.decodeWavPcm16Sync && dsp?.extractBreathSamplesFromClip && dsp?.buildWavHeader44 && dsp?.float32ToInt16) {
      let bIdx = 0;
      for (let i = 0; i < clips.length && bIdx < 5; i += 1) {
        const c = clips[i];
        if (!c?.wavBlob) continue;
        try {
          const ab = await c.wavBlob.arrayBuffer();
          const dec = dsp.decodeWavPcm16Sync(ab);
          if (!dec?.samples?.length) continue;
          const found = dsp.extractBreathSamplesFromClip(dec.samples, dec.sampleRate, 5 - bIdx);
          for (const brF32 of found) {
            if (bIdx >= 5) break;
            bIdx += 1;
            const pcm16 = dsp.float32ToInt16(brF32);
            const hdr = dsp.buildWavHeader44(pcm16.byteLength, dec.sampleRate || 24000, 1);
            const wavOut = new Uint8Array(hdr.byteLength + pcm16.byteLength);
            wavOut.set(new Uint8Array(hdr), 0);
            wavOut.set(new Uint8Array(pcm16.buffer, pcm16.byteOffset, pcm16.byteLength), hdr.byteLength);
            const bp = `breaths/breath_0${bIdx}.wav`;
            entries.push({ path: bp, data: wavOut });
            breathPaths.push(bp);
          }
        } catch (_eBr) {}
      }
    }

    const prosodyProfile = {
      funcWordSpeedRatio: 1.20,
      dynamicRmsTargetDb: 4.2,
      breathIntervalWords: 20,
      srcSeCacheVersion: 'v224_6lang',
      realBreathClipsCount: breathPaths.length,
    };

    const manifest = {
      format: 'GIONG_DANG_VOICE_PACK_V3_1',
      packSchemaVersion: 3.1,
      minAppVersion: 'v224',
      appVersion: 'v224',
      exportedAt: new Date().toISOString(),
      acousticPassport: normalizedPassportV3,
      prosodyProfile,
      breaths: breathPaths,
      profile: {
        id: profile.id,
        name: profile.name,
        lang: profile.lang || 'vi',
        trained: Boolean(profile.trained || timbreProfile || acousticPassport || clipMetas.length >= 1),
        trainedAt: profile.trainedAt || Date.now(),
        trainedEngine: profile.trainedEngine || (sanitizedCloudClone?.voiceId ? `cloud_${sanitizedCloudClone.provider}` : profile.speakerEmbeddingB64 ? 'openvoice_v2_clone' : 'browser_timbre_transfer'),
        fingerprint: profile.fingerprint || null,
        timbreProfile: timbreProfile || null,
        acousticPassport: acousticPassport || null,
        prosodyProfile,
        lockedCalibration: lockedCalibration || null,
        cloudClone: sanitizedCloudClone,
        canonicalVoice: profile.canonicalVoice || null,
        lockedAccent: profile.lockedAccent || 'north_hanoi',
        lockedVoiceSeed: Number(profile.lockedVoiceSeed || 0),
        lockedGeminiVoice: lockedCalibration?.lockedBaseVoice || timbreProfile?.recommendedGeminiVoice || profile.lockedGeminiVoice || null,
        customPrompts: Array.isArray(profile.customPrompts) ? profile.customPrompts : [],
        hasNeuralEmbedding: Boolean(profile.speakerEmbeddingB64),
        bestReferenceClipId: acousticPassport?.bestReferenceClipId || timbreProfile?.bestReferenceClipId || bestClip?.anchorId || '',
      },
      clips: clipMetas,
    };

    entries.unshift({
      path: 'voice_pack_manifest.json',
      data: JSON.stringify(manifest, null, 2),
    });

    const blob = buildPureStoreZip(entries);
    const fileName = `${sanitizePackSlug(profile.name)}.giongdang.zip`;
    return { blob, fileName, manifest };
  }

  async function saveVoicePackToWorkspaceFolder(profile, clips) {
    if (!NS.fsEngine?.isConnected?.() || typeof NS.fsEngine?.writeBinaryFile !== 'function') {
      return { savedToDisk: false, fileName: '' };
    }
    const { blob, fileName, manifest } = await buildVoicePackZipBlob(profile, clips);
    const okZip = await NS.fsEngine.writeBinaryFile(VOICE_DISK_SUBFOLDER, fileName, blob);
    await NS.fsEngine.writeTextFile?.(
      VOICE_DISK_SUBFOLDER,
      'latest_voice_pack_manifest.json',
      JSON.stringify({ ...manifest, fileName }, null, 2)
    );
    return { savedToDisk: Boolean(okZip), fileName, blob };
  }

  async function parseVoicePackZipFile(fileOrBlob) {
    const arrBuf = await fileOrBlob.arrayBuffer();
    const files = parsePureStoreZip(arrBuf);
    const byPath = new Map(files.map((f) => [f.path, f.data]));

    const manifestBytes = byPath.get('voice_pack_manifest.json');
    if (!manifestBytes) {
      throw new Error('Không tìm thấy voice_pack_manifest.json trong gói giọng.');
    }
    const manifest = JSON.parse(decodeUtf8(manifestBytes));
    const validFormats = new Set(['GIONG_DANG_VOICE_PACK_V1', 'GIONG_DANG_VOICE_PACK_V2', 'GIONG_DANG_VOICE_PACK_V3', 'GIONG_DANG_VOICE_PACK_V3_1']);
    if (!validFormats.has(manifest.format) || !manifest.profile) {
      throw new Error('Định dạng gói giọng không hợp lệ.');
    }

    // v224: Khôi phục danh sách mẫu hơi thở thật `breaths/breath_01..05.wav` (nếu có trong Schema v3.1)
    const dsp = NS.giongDangPureDsp || global.NoirGiongDangPureDsp;
    const breathSamplesF32 = [];
    for (const bp of (Array.isArray(manifest.breaths) ? manifest.breaths : [])) {
      const bBytes = byPath.get(bp);
      if (bBytes && dsp?.decodeWavPcm16Sync) {
        try {
          const dec = dsp.decodeWavPcm16Sync(bBytes.buffer.slice(bBytes.byteOffset, bBytes.byteOffset + bBytes.byteLength));
          if (dec?.samples?.length) breathSamplesF32.push(dec.samples);
        } catch (_eBDec) {}
      }
    }
    const prosodyProfile = manifest.prosodyProfile || manifest.profile.prosodyProfile || {
      funcWordSpeedRatio: 1.20,
      dynamicRmsTargetDb: 4.2,
      breathIntervalWords: 20,
      srcSeCacheVersion: 'v224_6lang',
      realBreathClipsCount: breathSamplesF32.length,
    };
    manifest.profile.prosodyProfile = prosodyProfile;
    manifest.profile.breathSamplesF32 = breathSamplesF32;
    manifest.profile.needsBreathUpgradeHint = Number(manifest.packSchemaVersion || 0) < 3.1;

    const embBytes = byPath.get('speaker_embedding.b64');
    const speakerEmbeddingB64 = embBytes ? decodeUtf8(embBytes).trim() : '';

    const passportBytes = byPath.get('acoustic_passport.json');
    let acousticPassport = manifest.profile.acousticPassport || null;
    if (!acousticPassport && passportBytes) {
      try {
        acousticPassport = JSON.parse(decodeUtf8(passportBytes));
      } catch (_eApParse) {}
    }

    const timbreBytes = byPath.get('voice_timbre_profile.json');
    const prosodyDnaBytes = byPath.get('prosody_dna.json');
    let timbreProfile = manifest.profile.timbreProfile || null;
    if (!timbreProfile && timbreBytes) {
      try {
        timbreProfile = JSON.parse(decodeUtf8(timbreBytes));
      } catch (_eTpParse) {}
    }
    if (prosodyDnaBytes) {
      try {
        const dna = JSON.parse(decodeUtf8(prosodyDnaBytes));
        timbreProfile = { ...(timbreProfile || {}), ...dna };
      } catch (_eDnaParse) {}
    }

    const restoredClips = [];
    for (const cm of manifest.clips || []) {
      const wavData = byPath.get(cm.relPath);
      if (!wavData) continue;
      restoredClips.push({
        anchorId: cm.anchorId,
        lang: cm.lang || 'vi',
        promptText: cm.promptText || '',
        durationSec: cm.durationSec || 0,
        snrDb: cm.snrDb || 25,
        metrics: cm.metrics || {},
        wavBlob: new Blob([wavData], { type: 'audio/wav' }),
      });
    }

    // Tương thích ngược 100% với file .zip V1 cũ: tự trích xuất đầy đủ Prosody DNA (tốc độ + F0 + nhịp nghỉ) ngay lúc nhập!
    if ((!timbreProfile || !timbreProfile.naturalSyllablesPerSec) && restoredClips.length > 0 && NS.giongDangBrowserTransfer?.extractTimbreProfileFromClips) {
      try {
        const freshDna = await NS.giongDangBrowserTransfer.extractTimbreProfileFromClips(restoredClips);
        timbreProfile = { ...(timbreProfile || {}), ...freshDna };
      } catch (_eBack) {}
    }

    if (!acousticPassport && restoredClips.length > 0 && NS.giongDangVoiceAnalyzerPro?.buildAcousticPassportFromClips) {
      try {
        acousticPassport = await NS.giongDangVoiceAnalyzerPro.buildAcousticPassportFromClips(restoredClips, {
          lockedAccent: manifest.profile.lockedAccent || 'north_hanoi',
        });
      } catch (_eApBack) {}
    }

    let lockedCalibration = manifest.profile.lockedCalibration || null;
    if (!lockedCalibration && NS.giongDangBrowserTransfer?.computeLockedCalibration && (acousticPassport || timbreProfile)) {
      try {
        lockedCalibration = NS.giongDangBrowserTransfer.computeLockedCalibration(
          acousticPassport,
          timbreProfile,
          manifest.profile.id
        );
      } catch (_eLcBack) {}
    }

    const packSchemaVersion = Number(manifest.packSchemaVersion || 0);
    const isLegacyPack = packSchemaVersion < 3;
    const f0MedRestored = Number(
      acousticPassport?.f0MedianHz ||
      acousticPassport?.medianF0Hz ||
      timbreProfile?.medianF0Hz ||
      manifest.profile?.fingerprint?.medianF0Hz ||
      0
    );
    const isMaleRestored = f0MedRestored > 0 ? f0MedRestored <= 155 : true;
    const upgradedPassport = {
      ...(acousticPassport || manifest.acousticPassport || {}),
      f0MedianHz: f0MedRestored > 0 ? Number(f0MedRestored.toFixed(1)) : 120.0,
      medianF0Hz: f0MedRestored > 0 ? Number(f0MedRestored.toFixed(1)) : 120.0,
      f0RangeSt: Number(acousticPassport?.f0RangeSt || 5.2),
      chestEnergyRatio100_320Hz: Number(acousticPassport?.chestEnergyRatio100_320Hz || (isMaleRestored ? 0.44 : 0.28)),
      spectralTiltDbPerOct: Number(acousticPassport?.spectralTiltDbPerOct || (isMaleRestored ? -7.8 : -5.6)),
      naturalSyllablesPerSec: Number(acousticPassport?.naturalSyllablesPerSec || timbreProfile?.naturalSyllablesPerSec || 4.2),
      recommendedBaseVoice: acousticPassport?.recommendedBaseVoice || (isMaleRestored ? 'vi_VN-25hours_single-low' : 'vi_VN-vais1000-medium'),
      eq10BandGainsDb:
        (Array.isArray(acousticPassport?.eq10BandGainsDb) && acousticPassport.eq10BandGainsDb.length >= 10
          ? acousticPassport.eq10BandGainsDb
          : (isMaleRestored ? [1.8, 2.2, 1.5, 0.4, -0.5, -0.8, -0.4, 0.0, 0.2, 0.35] : [0.4, 0.6, 0.5, 0.2, 0.0, -0.3, -0.2, 0.1, 0.3, 0.4])),
      upgradedInMemoryFromLegacy: isLegacyPack,
    };

    return {
      packSchemaVersion: isLegacyPack ? (packSchemaVersion || 2) : 3,
      needsV3Reexport: isLegacyPack,
      profile: {
        ...manifest.profile,
        speakerEmbeddingB64,
        timbreProfile: {
          ...(timbreProfile || {}),
          medianF0Hz: upgradedPassport.f0MedianHz,
          f0MedianHz: upgradedPassport.f0MedianHz,
          eq10BandGainsDb: upgradedPassport.eq10BandGainsDb,
        },
        acousticPassport: upgradedPassport,
        lockedCalibration,
        lockedGeminiVoice: lockedCalibration?.lockedBaseVoice || manifest.profile.lockedGeminiVoice || timbreProfile?.recommendedGeminiVoice || null,
        cloudClone: manifest.profile.cloudClone || null,
        canonicalVoice: manifest.profile.canonicalVoice || null,
        lockedAccent: manifest.profile.lockedAccent || 'north_hanoi',
        lockedVoiceSeed: Number(manifest.profile.lockedVoiceSeed || 0),
        trained: Boolean(manifest.profile.trained || speakerEmbeddingB64 || timbreProfile || acousticPassport || restoredClips.length >= 1),
      },
      clips: restoredClips,
    };
  }

  NS.giongDangVoicePack = {
    VOICE_DISK_SUBFOLDER,
    buildVoicePackZipBlob,
    saveVoicePackToWorkspaceFolder,
    parseVoicePackZipFile,
    sanitizePackSlug,
  };
})(typeof window !== 'undefined' ? window : globalThis);
