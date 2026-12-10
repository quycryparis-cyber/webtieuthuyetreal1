/**
 * ============================================================================
 * 🎨 MOD 56 — PAINT STUDIO: 7 BỘ LỌC & CHỈNH MÀU NHANH (v223)
 * (modules/paint/paintFilters.js)
 * ============================================================================
 * Sáng (Brightness), Tương phản (Contrast), Độ rực màu (Saturation), Đổi tông
 * (Hue Shift), Làm mờ mịn (Separable Gaussian Blur), Đen trắng & Đảo màu!
 * ============================================================================
 */
(function initBiPaintFilters(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const Paint = (NS.paintModules = NS.paintModules || {});

  function clamp255(v) {
    return v < 0 ? 0 : v > 255 ? 255 : v;
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
      else if (max === gn) h = ((bn - rn) / d + 2) / 6;
      else h = ((rn - gn) / d + 4) / 6;
    }
    return [h, s, l];
  }

  function hslToRgb(h, s, l) {
    if (s === 0) {
      const v = Math.round(l * 255);
      return [v, v, v];
    }
    const hue2rgb = (p, q, t) => {
      let tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 1 / 2) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return [
      Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
      Math.round(hue2rgb(p, q, h) * 255),
      Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
    ];
  }

  /**
   * Làm mờ Gaussian tách trục 2 lượt (O(W*H*radius), siêu nhanh & nhẹ RAM)
   */
  function applySeparableBoxBlur(data, w, h, radius) {
    const r = Math.max(1, Math.min(18, Math.round(radius)));
    const tmp = new Uint8ClampedArray(data.length);
    const div = r * 2 + 1;
    // Pass ngang
    for (let y = 0; y < h; y += 1) {
      const row = y * w;
      for (let x = 0; x < w; x += 1) {
        let sr = 0, sg = 0, sb = 0, sa = 0;
        for (let k = -r; k <= r; k += 1) {
          const sx = x + k < 0 ? 0 : x + k >= w ? w - 1 : x + k;
          const idx = (row + sx) * 4;
          sr += data[idx]; sg += data[idx + 1]; sb += data[idx + 2]; sa += data[idx + 3];
        }
        const di = (row + x) * 4;
        tmp[di] = sr / div; tmp[di + 1] = sg / div; tmp[di + 2] = sb / div; tmp[di + 3] = sa / div;
      }
    }
    // Pass dọc
    for (let x = 0; x < w; x += 1) {
      for (let y = 0; y < h; y += 1) {
        let sr = 0, sg = 0, sb = 0, sa = 0;
        for (let k = -r; k <= r; k += 1) {
          const sy = y + k < 0 ? 0 : y + k >= h ? h - 1 : y + k;
          const idx = (sy * w + x) * 4;
          sr += tmp[idx]; sg += tmp[idx + 1]; sb += tmp[idx + 2]; sa += tmp[idx + 3];
        }
        const di = (y * w + x) * 4;
        data[di] = sr / div; data[di + 1] = sg / div; data[di + 2] = sb / div; data[di + 3] = sa / div;
      }
    }
  }

  function applyFiltersToImageData(srcImageData, params = {}) {
    const w = srcImageData.width;
    const h = srcImageData.height;
    const out = new ImageData(new Uint8ClampedArray(srcImageData.data), w, h);
    const d = out.data;

    const brightness = Number(params.brightness || 0); // -100..+100
    const contrast = Number(params.contrast || 0);     // -100..+100
    const saturation = Number(params.saturation || 0); // -100..+100
    const hueShift = Number(params.hueShift || 0);     // -180..+180
    const blurRadius = Number(params.blur || 0);       // 0..16
    const grayscale = Boolean(params.grayscale);
    const invert = Boolean(params.invert);

    const bOffset = brightness * 2.55;
    const cFactor = (259 * (contrast * 2.55 + 255)) / (255 * (259 - contrast * 2.55));
    const satMult = 1 + saturation / 100;
    const hueDelta = hueShift / 360;
    const needHsl = Math.abs(saturation) > 0.5 || Math.abs(hueShift) > 0.5;

    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];

      if (brightness !== 0) {
        r += bOffset; g += bOffset; b += bOffset;
      }
      if (contrast !== 0) {
        r = cFactor * (r - 128) + 128;
        g = cFactor * (g - 128) + 128;
        b = cFactor * (b - 128) + 128;
      }
      r = clamp255(r); g = clamp255(g); b = clamp255(b);

      if (needHsl) {
        const [hh, ss, ll] = rgbToHsl(r, g, b);
        let nh = (hh + hueDelta) % 1;
        if (nh < 0) nh += 1;
        const ns = Math.max(0, Math.min(1, ss * satMult));
        const rgb = hslToRgb(nh, ns, ll);
        r = rgb[0]; g = rgb[1]; b = rgb[2];
      }
      if (grayscale) {
        const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
        r = lum; g = lum; b = lum;
      }
      if (invert) {
        r = 255 - r; g = 255 - g; b = 255 - b;
      }
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }

    if (blurRadius >= 1) {
      applySeparableBoxBlur(d, w, h, blurRadius);
      if (blurRadius >= 4) applySeparableBoxBlur(d, w, h, Math.max(1, Math.round(blurRadius * 0.6)));
    }
    return out;
  }

  Paint.filters = Object.freeze({
    applyFiltersToImageData,
  });
})(typeof window !== 'undefined' ? window : globalThis);
