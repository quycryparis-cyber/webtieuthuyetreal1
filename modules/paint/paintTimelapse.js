/**
 * ============================================================================
 * 🎨 MOD 56 — PAINT STUDIO: PHÁT LẠI QUÁ TRÌNH VẼ (TIMELAPSE REPLAY) (v223)
 * (modules/paint/paintTimelapse.js)
 * ============================================================================
 * Ghi mốc nén WebP 720px (quality 0.72, mỗi mốc ~20-35KB, tối đa 250 mốc/tranh)
 * lưu vào `timelapse_chunks` của `BiPaintVault_v1` — cực nhẹ RAM!
 * ============================================================================
 */
(function initBiPaintTimelapse(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const Paint = (NS.paintModules = NS.paintModules || {});
  const MAX_FRAMES = 250;

  async function captureMilestoneFrame(state, layerMgr) {
    if (!state.timelapseEnabled || !state.projectId) return false;
    try {
      const flat = layerMgr.renderFlattened(true);
      const scale = Math.min(1, 720 / Math.max(1, flat.width, flat.height));
      const tw = Math.max(64, Math.round(flat.width * scale));
      const th = Math.max(64, Math.round(flat.height * scale));
      const cv = document.createElement('canvas');
      cv.width = tw;
      cv.height = th;
      cv.getContext('2d').drawImage(flat, 0, 0, tw, th);
      flat.width = 0;
      flat.height = 0;
      const blob = await new Promise((res) => {
        try {
          cv.toBlob((b) => (b ? res(b) : cv.toBlob((b2) => res(b2), 'image/jpeg', 0.75)), 'image/webp', 0.72);
        } catch (_e) {
          cv.toBlob((b2) => res(b2), 'image/jpeg', 0.75);
        }
      });
      cv.width = 0;
      cv.height = 0;
      if (!blob) return false;

      const existing = await Paint.vault.idbGetByIndex('timelapse_chunks', 'projectId', state.projectId);
      if (existing.length >= MAX_FRAMES) {
        const sorted = existing.sort((a, b) => (a.seq || 0) - (b.seq || 0));
        await Paint.vault.idbDelete('timelapse_chunks', sorted[0].id);
      }
      const seq = Date.now();
      await Paint.vault.idbPut('timelapse_chunks', {
        id: `${state.projectId}::tl_${seq}`,
        projectId: state.projectId,
        seq,
        blob,
      });
      return true;
    } catch (_e) {
      return false;
    }
  }

  async function loadFrames(projectId) {
    if (!projectId) return [];
    const list = await Paint.vault.idbGetByIndex('timelapse_chunks', 'projectId', projectId);
    return list.sort((a, b) => (a.seq || 0) - (b.seq || 0));
  }

  async function exportWebmVideo(frames, fps = 8) {
    if (!frames?.length || typeof global.MediaRecorder !== 'function') {
      return { ok: false, reason: 'Trình duyệt hiện tại chưa hỗ trợ xuất video WebM trực tiếp.' };
    }
    const bg = NS.biBackgroundRunner || global.BiBackgroundRunner;
    const bgTask = bg?.beginTask?.({
      id: `mod56_timelapse_${Date.now()}`,
      moduleId: 'mod56_paint_timelapse',
      title: `Xuất video Paint Timelapse (${frames.length} khung hình)`,
      totalSteps: frames.length,
      keepAudioAlive: false,
    });
    try {
      const firstBmp = await createImageBitmap(frames[0].blob);
      const cv = document.createElement('canvas');
      cv.width = firstBmp.width;
      cv.height = firstBmp.height;
      const ctx = cv.getContext('2d');
      ctx.drawImage(firstBmp, 0, 0);
      firstBmp.close();

      const stream = cv.captureStream(fps);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
      const rec = new MediaRecorder(stream, { mimeType });
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
      const donePromise = new Promise((res) => { rec.onstop = () => res(new Blob(chunks, { type: mimeType })); });
      rec.start();

      const frameMs = Math.max(40, Math.round(1000 / Math.max(1, fps)));
      for (let i = 0; i < frames.length; i++) {
        const fr = frames[i];
        const bmp = await createImageBitmap(fr.blob);
        ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
        bmp.close();
        if (bgTask) bg.updateTask(bgTask.id, { doneSteps: i + 1, totalSteps: frames.length, statusText: `${i + 1}/${frames.length}` });
        if (bg?.sleep) await bg.sleep(frameMs);
        else await new Promise((r) => setTimeout(r, frameMs));
      }
      rec.stop();
      const blob = await donePromise;
      cv.width = 0;
      cv.height = 0;
      return { ok: true, blob };
    } catch (err) {
      return { ok: false, reason: err?.message || String(err) };
    } finally {
      if (bgTask) bg.endTask(bgTask.id, { status: 'completed', clearCheckpoint: true });
    }
  }

  Paint.timelapse = Object.freeze({
    captureMilestoneFrame,
    loadFrames,
    exportWebmVideo,
  });
})(typeof window !== 'undefined' ? window : globalThis);
