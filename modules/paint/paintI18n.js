/**
 * ============================================================================
 * 🎨 MOD 56 — PAINT STUDIO: TỪ ĐIỂN PHỔ THÔNG ĐA NGÔN NGỮ (v223)
 * (modules/paint/paintI18n.js)
 * ============================================================================
 * Văn phong phổ thông dễ hiểu cho học sinh cấp 3 (0% thuật ngữ khó hiểu):
 *  - Alpha Lock    -> Khóa vùng đã tô
 *  - Clipping Mask -> Cắt theo lớp dưới
 *  - Tolerance     -> Độ loang màu
 *  - Stabilizer    -> Chống run tay
 *  - Reference     -> Lớp nét chuẩn / Ảnh mẫu
 * ============================================================================
 */
(function initBiPaintI18n(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const Paint = (NS.paintModules = NS.paintModules || {});

  function tr(text) {
    const raw = String(text || '');
    if (!raw) return '';
    try {
      if (NS.i18n && typeof NS.i18n.translateText === 'function') {
        return NS.i18n.translateText(raw, NS.i18n.currentLang);
      }
    } catch (_e) {}
    return raw;
  }

  const BLEND_MODE_LABELS = Object.freeze([
    { id: 'source-over', label: 'Bình thường' },
    { id: 'multiply', label: 'Nhân tối' },
    { id: 'screen', label: 'Sáng màn' },
    { id: 'overlay', label: 'Phủ nổi' },
    { id: 'darken', label: 'Làm tối' },
    { id: 'lighten', label: 'Làm sáng' },
    { id: 'color-dodge', label: 'Cháy sáng' },
    { id: 'color-burn', label: 'Đốt tối' },
    { id: 'hard-light', label: 'Ánh sáng mạnh' },
    { id: 'soft-light', label: 'Ánh sáng dịu' },
    { id: 'difference', label: 'Đảo sai biệt' },
    { id: 'exclusion', label: 'Loại trừ' },
    { id: 'hue', label: 'Sắc độ' },
    { id: 'color', label: 'Độ màu' },
  ]);

  const BRUSH_PRESETS = Object.freeze([
    { id: 'ballpoint', icon: '🖊️', label: 'Bút bi mượt', defaultSize: 6, defaultOpacity: 1.0 },
    { id: 'calligraphy', icon: '✒️', label: 'Bút máy thanh đậm', defaultSize: 10, defaultOpacity: 1.0 },
    { id: 'pencil', icon: '✏️', label: 'Bút chì sắc nét', defaultSize: 3, defaultOpacity: 1.0 },
    { id: 'graphite', icon: '🖍️', label: 'Bút chì than', defaultSize: 16, defaultOpacity: 0.72 },
    { id: 'watercolor', icon: '💧', label: 'Màu nước loang', defaultSize: 28, defaultOpacity: 0.42 },
    { id: 'highlighter', icon: '🟨', label: 'Bút dạ quang', defaultSize: 24, defaultOpacity: 0.55 },
    { id: 'airbrush', icon: '💨', label: 'Bình xịt mịn', defaultSize: 36, defaultOpacity: 0.65 },
    { id: 'smudge', icon: '👆', label: 'Cọ làm nhòe', defaultSize: 26, defaultOpacity: 0.65 },
  ]);

  const SHAPE_LIST = Object.freeze([
    { id: 'line', icon: '╱', label: 'Đường thẳng' },
    { id: 'curve', icon: '∿', label: 'Đường cong' },
    { id: 'rect', icon: '▭', label: 'Hình chữ nhật' },
    { id: 'round_rect', icon: '▢', label: 'Chữ nhật bo góc' },
    { id: 'ellipse', icon: '◯', label: 'Hình tròn / Bầu dục' },
    { id: 'triangle', icon: '△', label: 'Tam giác cân' },
    { id: 'right_triangle', icon: '⊿', label: 'Tam giác vuông' },
    { id: 'diamond', icon: '◇', label: 'Hình thoi' },
    { id: 'pentagon', icon: '⬠', label: 'Ngũ giác' },
    { id: 'hexagon', icon: '⬡', label: 'Lục giác' },
    { id: 'arrow', icon: '➡', label: 'Mũi tên' },
    { id: 'star', icon: '☆', label: 'Ngôi sao' },
    { id: 'speech_bubble', icon: '💬', label: 'Bong bóng thoại' },
  ]);

  const CANVAS_PRESETS = Object.freeze([
    { id: 'quick_4_3', label: 'Vẽ nhanh (1024×768)', w: 1024, h: 768 },
    { id: 'square_1_1', label: 'Hình vuông 1:1 (1080×1080)', w: 1080, h: 1080 },
    { id: 'novel_cover', label: 'Ảnh bìa tiểu thuyết 2:3 (1200×1800)', w: 1200, h: 1800 },
    { id: 'a4_portrait', label: 'Khổ giấy A4 dọc (1240×1754)', w: 1240, h: 1754 },
    { id: 'a4_landscape', label: 'Khổ giấy A4 ngang (1754×1240)', w: 1754, h: 1240 },
    { id: 'hd_16_9', label: 'Màn hình ngang 16:9 (1920×1080)', w: 1920, h: 1080 },
  ]);

  Paint.i18n = Object.freeze({
    tr,
    BLEND_MODE_LABELS,
    BRUSH_PRESETS,
    SHAPE_LIST,
    CANVAS_PRESETS,
  });
})(typeof window !== 'undefined' ? window : globalThis);
