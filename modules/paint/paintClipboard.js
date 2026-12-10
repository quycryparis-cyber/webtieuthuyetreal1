/**
 * ============================================================================
 * 🎨 MOD 56 — PAINT STUDIO: COPY / PASTE ẢNH ĐA NỀN TẢNG (v223)
 * (modules/paint/paintClipboard.js)
 * ============================================================================
 * Ma trận tương thích đồng thuận Vòng 4:
 *  - Chrome / Edge / Electron: Ctrl+V paste event + navigator.clipboard.read/write
 *  - Safari / iOS WebClip: truyền Promise<Blob> trực tiếp vào new ClipboardItem
 *    ngay trong user gesture (KHÔNG await trước khi gọi clipboard.write!)
 *  - Fallback cấp cuối: hộp thoại ảnh preview để nhấn giữ Sao chép / Tải về!
 * ============================================================================
 */
(function initBiPaintClipboard(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const Paint = (NS.paintModules = NS.paintModules || {});

  async function blobToCanvas(blob) {
    if (!blob) return null;
    try {
      if (typeof createImageBitmap === 'function') {
        const bmp = await createImageBitmap(blob);
        const cv = document.createElement('canvas');
        cv.width = bmp.width;
        cv.height = bmp.height;
        cv.getContext('2d').drawImage(bmp, 0, 0);
        try { bmp.close(); } catch (_e) {}
        return cv;
      }
    } catch (_eBmp) {}
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const im = new Image();
      im.onload = () => {
        const cv = document.createElement('canvas');
        cv.width = im.naturalWidth || im.width;
        cv.height = im.naturalHeight || im.height;
        cv.getContext('2d').drawImage(im, 0, 0);
        URL.revokeObjectURL(url);
        resolve(cv);
      };
      im.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
      im.src = url;
    });
  }

  /**
   * Sao chép vùng chọn (hoặc toàn bộ tranh) vào Clipboard
   * QUAN TRỌNG CHO SAFARI iOS: gọi navigator.clipboard.write NGAY trong user gesture với Promise<Blob>!
   */
  async function copyCanvasToClipboard(engine, onFallbackPreview) {
    const buildPngBlobPromise = () => new Promise((resolve, reject) => {
      try {
        let srcCanvas = null;
        if (engine.floatingSession?.canvas) {
          srcCanvas = engine.floatingSession.canvas;
        } else if (engine.selection?.rect && engine.selection.rect.w > 2 && engine.selection.rect.h > 2) {
          const r = engine.selection.rect;
          const flat = engine.layers.renderFlattened(false);
          const crop = document.createElement('canvas');
          crop.width = Math.round(r.w);
          crop.height = Math.round(r.h);
          crop.getContext('2d').drawImage(flat, r.x, r.y, r.w, r.h, 0, 0, crop.width, crop.height);
          flat.width = 0; flat.height = 0;
          srcCanvas = crop;
        } else {
          srcCanvas = engine.layers.renderFlattened(true);
        }
        srcCanvas.toBlob((blob) => {
          if (srcCanvas !== engine.floatingSession?.canvas) {
            srcCanvas.width = 0;
            srcCanvas.height = 0;
          }
          if (blob) resolve(blob);
          else reject(new Error('Không tạo được ảnh PNG'));
        }, 'image/png');
      } catch (err) {
        reject(err);
      }
    });

    // Nhánh chuẩn đa nền tảng (tương thích cả Safari iOS bằng cách truyền Promise vào ClipboardItem!)
    if (global.navigator?.clipboard?.write && typeof global.ClipboardItem === 'function') {
      try {
        const item = new global.ClipboardItem({ 'image/png': buildPngBlobPromise() });
        await global.navigator.clipboard.write([item]);
        return { ok: true, method: 'clipboard_api' };
      } catch (_eClip) {}
    }

    // Fallback: hiển thị khung ảnh nhỏ để người dùng nhấn giữ / chuột phải Sao chép
    try {
      const blob = await buildPngBlobPromise();
      if (typeof onFallbackPreview === 'function') onFallbackPreview(blob);
      return { ok: false, fallbackShown: true, blob };
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  }

  /**
   * Đọc ảnh từ nút bấm "📋 Dán ảnh" (Chrome/Edge/Safari iOS/Android)
   */
  async function pasteFromClipboardButton(engine, onNeedFileFallback) {
    if (global.navigator?.clipboard?.read) {
      try {
        const items = await global.navigator.clipboard.read();
        for (const item of items) {
          const imgType = (item.types || []).find((t) => t.startsWith('image/'));
          if (imgType) {
            const blob = await item.getType(imgType);
            const cv = await blobToCanvas(blob);
            if (cv) {
              engine.startFloatingImage(cv, 'paste');
              return { ok: true, method: 'clipboard_read' };
            }
          }
        }
        return { ok: false, reason: 'Bảng nhớ tạm hiện không có ảnh nào. Hãy sao chép ảnh hoặc chụp màn hình trước nhé!' };
      } catch (_eRead) {
        // Trình duyệt chặn quyền clipboard-read -> nhắc bấm Ctrl+V hoặc chọn ảnh từ máy
        if (typeof onNeedFileFallback === 'function') onNeedFileFallback();
        return { ok: false, reason: 'Trình duyệt cần bạn bấm Ctrl+V trực tiếp hoặc chọn ảnh từ thư viện máy.' };
      }
    }
    if (typeof onNeedFileFallback === 'function') onNeedFileFallback();
    return { ok: false, reason: 'Hãy bấm Ctrl+V hoặc chọn ảnh từ máy.' };
  }

  /**
   * Bắt sự kiện Ctrl+V (`paste`) toàn cục khi Modal Mod 56 đang mở
   */
  async function handlePasteEvent(ev, engine) {
    const tag = String(ev.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || ev.target?.isContentEditable) return false;
    const items = ev.clipboardData?.items;
    if (!items || !items.length) return false;
    for (let i = 0; i < items.length; i += 1) {
      if (items[i].type && items[i].type.startsWith('image/')) {
        ev.preventDefault();
        const blob = items[i].getAsFile();
        const cv = await blobToCanvas(blob);
        if (cv) {
          engine.startFloatingImage(cv, 'paste');
          return true;
        }
      }
    }
    return false;
  }

  Paint.clipboard = Object.freeze({
    blobToCanvas,
    copyCanvasToClipboard,
    pasteFromClipboardButton,
    handlePasteEvent,
  });
})(typeof window !== 'undefined' ? window : globalThis);
