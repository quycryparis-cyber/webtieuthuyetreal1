/**
 * ============================================================================
 * 📊 VECTOR REPORT PDF ENGINE (PDFMAKE + BE VIETNAM PRO TTF + APACHE ECHARTS 3×)
 * File: modules/shared/vectorReportPdfEngine.js
 * ============================================================================
 * Xuất báo cáo PDF Vector Tiếng Việt thực thụ cho:
 *  - Đầu Tư Hôm Nay (Mod 49)
 *  - 30 Phút Thông Thái / Tin Tức Mới Nhất (Mod 50)
 * Đặc điểm nổi trội:
 *  1. Chữ Vector tiếng Việt sắc nét vô hạn (bôi đen copy, Ctrl+F tìm kiếm được)
 *     nhờ nhúng trực tiếp BeVietnamPro-Regular.ttf & BeVietnamPro-Bold.ttf.
 *  2. Biểu đồ Apache ECharts xuất ở độ nét 3× HiDPI (pixelRatio: 3) sắc mịn.
 *  3. Tự động phân trang bảng biểu, thẻ KPI màu sắc, liên kết nguồn bấm mở được.
 * ============================================================================
 */
(function initVectorReportPdfEngine(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const FONT_REGULAR_URL = 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/bevietnampro/BeVietnamPro-Regular.ttf';
  const FONT_BOLD_URL = 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/bevietnampro/BeVietnamPro-Bold.ttf';

  let cachedFontVfs = null;

  function arrayBufferToBase64(buf) {
    const bytes = new Uint8Array(buf);
    const chunk = 0x8000;
    let bin = '';
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  async function ensurePdfMakeAndVietnameseFonts() {
    const hub = global.NoirOssHub || NS.ossHub;
    if (!global.pdfMake && hub?.ensureLoaded) {
      await hub.ensureLoaded('pdfmake_js', { timeoutMs: 18000 });
    }
    if (!global.pdfMake?.createPdf) {
      throw new Error('Không thể nạp bộ xuất PDF Vector (pdfmake).');
    }
    if (!cachedFontVfs) {
      const [regResp, boldResp] = await Promise.all([
        fetch(FONT_REGULAR_URL),
        fetch(FONT_BOLD_URL),
      ]);
      if (!regResp.ok || !boldResp.ok) {
        throw new Error('Không tải được bộ font tiếng Việt Be Vietnam Pro (.ttf) cho PDF Vector.');
      }
      const [regBuf, boldBuf] = await Promise.all([regResp.arrayBuffer(), boldResp.arrayBuffer()]);
      cachedFontVfs = {
        'BeVietnamPro-Regular.ttf': arrayBufferToBase64(regBuf),
        'BeVietnamPro-Bold.ttf': arrayBufferToBase64(boldBuf),
      };
    }
    global.pdfMake.vfs = { ...(global.pdfMake.vfs || {}), ...cachedFontVfs };
    global.pdfMake.fonts = {
      BeVietnamPro: {
        normal: 'BeVietnamPro-Regular.ttf',
        bold: 'BeVietnamPro-Bold.ttf',
        italics: 'BeVietnamPro-Regular.ttf',
        bolditalics: 'BeVietnamPro-Bold.ttf',
      },
    };
    return global.pdfMake;
  }

  async function ensureEchartsLoaded() {
    if (global.echarts?.init) return global.echarts;
    const hub = global.NoirOssHub || NS.ossHub;
    if (hub?.ensureLoaded) {
      try {
        await hub.ensureLoaded('echarts_js', { timeoutMs: 18000 });
      } catch (_e) {}
    }
    return global.echarts?.init ? global.echarts : null;
  }

  /**
   * Dựng 1 biểu đồ Apache ECharts ẩn ở độ nét 3× HiDPI -> trả về ảnh PNG DataURL sắc mịn để nhúng vào PDF
   */
  async function renderEchartToHiDpiPng(option, width = 620, height = 300) {
    const echarts = await ensureEchartsLoaded();
    if (!echarts || typeof document === 'undefined') return null;
    const host = document.createElement('div');
    host.style.cssText = `position:fixed;left:-9999px;top:-9999px;width:${width}px;height:${height}px;pointer-events:none;`;
    document.body.appendChild(host);
    let inst = null;
    try {
      inst = echarts.init(host, null, { renderer: 'canvas', width, height });
      inst.setOption({ animation: false, backgroundColor: '#ffffff', ...option });
      const dataUrl = inst.getDataURL({ type: 'png', pixelRatio: 3, backgroundColor: '#ffffff' });
      return dataUrl;
    } catch (_e) {
      return null;
    } finally {
      try { inst?.dispose?.(); } catch (_eD) {}
      host.remove();
    }
  }

  function cleanText(s) {
    return String(s ?? '').replace(/\*/g, '').replace(/`/g, '').replace(/#+\s*/g, '').trim();
  }

  function buildPdfBlobFromDocDef(pdfMake, docDefinition) {
    return new Promise((resolve, reject) => {
      try {
        pdfMake.createPdf(docDefinition).getBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('pdfmake không tạo được tệp Blob PDF.'));
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  /**
   * Xuất Báo Cáo PDF Vector cho ĐẦU TƯ HÔM NAY (Mod 49)
   */
  async function exportInvestVectorPdf({
    title = 'BÁO CÁO PHÂN TÍCH ĐẦU TƯ HÔM NAY',
    subtitle = '',
    metrics = [],
    allocation = null,
    riskScores = null,
    sections = [],
    sources = [],
    fileName = 'Bao_Cao_Dau_Tu_Vector.pdf',
  } = {}) {
    const pdfMake = await ensurePdfMakeAndVietnameseFonts();
    const todayStr = new Date().toLocaleDateString('vi-VN');

    // Dựng biểu đồ phân bổ vốn bằng ECharts 3x HiDPI nếu có dữ liệu
    let allocChartImg = null;
    if (allocation) {
      allocChartImg = await renderEchartToHiDpiPng({
        title: { text: 'Phân bổ vốn tham khảo (%)', left: 'center', textStyle: { fontSize: 15, fontFamily: 'Be Vietnam Pro, sans-serif', color: '#0f172a' } },
        series: [{
          type: 'pie',
          radius: ['42%', '70%'],
          center: ['50%', '56%'],
          label: { formatter: '{b}: {d}%', fontSize: 12, color: '#1e293b' },
          data: [
            { name: 'Tiền mặt / Tiết kiệm', value: Number(allocation.cash) || 30, itemStyle: { color: '#0ea5e9' } },
            { name: 'Vàng phòng thủ', value: Number(allocation.gold) || 25, itemStyle: { color: '#f59e0b' } },
            { name: 'Chứng khoán', value: Number(allocation.stock) || 25, itemStyle: { color: '#8b5cf6' } },
            { name: 'Nhà đất / BĐS', value: Number(allocation.real_estate) || 20, itemStyle: { color: '#10b981' } },
          ],
        }],
      }, 560, 260);
    }

    let riskChartImg = null;
    if (Array.isArray(riskScores) && riskScores.length >= 3) {
      riskChartImg = await renderEchartToHiDpiPng({
        title: { text: 'Bản đồ 6 Trục Rủi Ro Thị Trường', left: 'center', textStyle: { fontSize: 15, fontFamily: 'Be Vietnam Pro, sans-serif', color: '#0f172a' } },
        radar: {
          center: ['50%', '58%'],
          radius: '62%',
          indicator: riskScores.map((r) => ({ name: String(r.label || '').slice(0, 18), max: 100 })),
        },
        series: [{
          type: 'radar',
          data: [{
            value: riskScores.map((r) => Number(r.value) || 50),
            areaStyle: { color: 'rgba(20, 184, 166, 0.28)' },
            lineStyle: { color: '#0d9488', width: 2 },
            itemStyle: { color: '#0f766e' },
          }],
        }],
      }, 560, 280);
    }

    const content = [
      // Banner bìa trên trang 1
      {
        table: {
          widths: ['*'],
          body: [[{
            fillColor: '#0f2942',
            margin: [18, 18, 18, 18],
            stack: [
              { text: 'BÁO CÁO PHÂN TÍCH ĐẦU TƯ — BẢN VECTOR SẮC NÉT', color: '#5eead4', fontSize: 9.5, bold: true, margin: [0, 0, 0, 6] },
              { text: cleanText(title), color: '#ffffff', fontSize: 20, bold: true, margin: [0, 0, 0, 6] },
              subtitle ? { text: cleanText(subtitle), color: '#cbd5e1', fontSize: 10.5 } : '',
              { text: `Cập nhật ngày ${todayStr} · Xuất tự động từ Web Viết Tiểu Thuyết Của Bi`, color: '#94a3b8', fontSize: 9, margin: [0, 10, 0, 0] },
            ],
          }]],
        },
        layout: 'noBorders',
        margin: [0, 0, 0, 14],
      },
    ];

    // Bảng chỉ số KPI nổi bật (2 cột)
    if (metrics.length) {
      const kpiRows = [];
      for (let i = 0; i < metrics.length; i += 2) {
        const a = metrics[i];
        const b = metrics[i + 1];
        const cell = (m) => m ? {
          fillColor: '#f8fafc',
          margin: [8, 8, 8, 8],
          stack: [
            { text: cleanText(m.label), fontSize: 8.5, color: '#475569', bold: true },
            { text: cleanText(m.value || '—'), fontSize: 13.5, color: '#0f172a', bold: true, margin: [0, 3, 0, 2] },
            m.note ? { text: cleanText(m.note), fontSize: 8.5, color: '#0d9488' } : '',
          ],
        } : { text: '' };
        kpiRows.push([cell(a), cell(b)]);
      }
      content.push({
        table: { widths: ['*', '*'], body: kpiRows },
        layout: {
          hLineColor: () => '#cbd5e1',
          vLineColor: () => '#cbd5e1',
        },
        margin: [0, 0, 0, 14],
      });
    }

    if (allocChartImg) {
      content.push({ image: allocChartImg, width: 495, alignment: 'center', margin: [0, 0, 0, 10] });
    }
    if (riskChartImg) {
      content.push({ image: riskChartImg, width: 495, alignment: 'center', margin: [0, 0, 0, 12] });
    }

    // Các mục nội dung chi tiết & bảng dữ liệu
    for (const sec of sections) {
      if (sec.heading) {
        content.push({
          text: cleanText(sec.heading),
          fontSize: 13,
          bold: true,
          color: '#0f2942',
          margin: [0, 10, 0, 5],
        });
      }
      if (Array.isArray(sec.tableRows) && sec.tableRows.length) {
        const colCount = Math.max(...sec.tableRows.map((r) => r.length));
        const bodyRows = sec.tableRows.map((r, rIdx) =>
          Array.from({ length: colCount }, (_, cIdx) => ({
            text: cleanText(r[cIdx] ?? ''),
            bold: rIdx === 0,
            color: rIdx === 0 ? '#ffffff' : '#1e293b',
            fillColor: rIdx === 0 ? '#0f2942' : (rIdx % 2 === 0 ? '#f8fafc' : '#ffffff'),
            fontSize: rIdx === 0 ? 9 : 8.5,
            margin: [5, 5, 5, 5],
          }))
        );
        content.push({
          table: { headerRows: 1, widths: Array(colCount).fill('*'), body: bodyRows },
          layout: { hLineColor: () => '#cbd5e1', vLineColor: () => '#e2e8f0' },
          margin: [0, 2, 0, 10],
        });
      }
      if (sec.body) {
        const paras = String(sec.body).split(/\n+/).map((p) => cleanText(p)).filter(Boolean);
        paras.forEach((p) => {
          content.push({ text: p, fontSize: 10, color: '#1e293b', lineHeight: 1.42, margin: [0, 0, 0, 5] });
        });
      }
    }

    // Danh mục nguồn tham khảo bấm mở link được trực tiếp trong PDF!
    if (sources.length) {
      content.push({ text: 'Nguồn Dữ Liệu Tham Khảo (Bấm để mở liên kết gốc)', fontSize: 11.5, bold: true, color: '#0f2942', margin: [0, 12, 0, 5] });
      sources.slice(0, 18).forEach((s, idx) => {
        const label = cleanText(s.name || s.title || s.url || `Nguồn ${idx + 1}`);
        const url = String(s.url || '').trim();
        content.push(
          /^https?:\/\//i.test(url)
            ? { text: `${idx + 1}. ${label}`, link: url, color: '#0284c7', decoration: 'underline', fontSize: 9, margin: [0, 0, 0, 3] }
            : { text: `${idx + 1}. ${label}`, color: '#475569', fontSize: 9, margin: [0, 0, 0, 3] }
        );
      });
    }

    content.push({
      text: 'Lưu ý: Tất cả thông tin và phân tích trong báo cáo chỉ mang tính chất tham khảo.',
      fontSize: 8.5,
      color: '#64748b',
      italics: true,
      margin: [0, 14, 0, 0],
    });

    const docDefinition = {
      pageSize: 'A4',
      pageMargins: [38, 42, 38, 44],
      defaultStyle: { font: 'BeVietnamPro', fontSize: 10, color: '#0f172a' },
      footer: (currentPage, pageCount) => ({
        columns: [
          { text: `Đầu Tư Hôm Nay · ${todayStr}`, fontSize: 8.5, color: '#64748b', margin: [38, 0, 0, 0] },
          { text: `Trang ${currentPage} / ${pageCount}`, fontSize: 8.5, color: '#64748b', alignment: 'right', margin: [0, 0, 38, 0] },
        ],
      }),
      content,
    };

    const blob = await buildPdfBlobFromDocDef(pdfMake, docDefinition);
    if (NS.docVault?.triggerBlobDownload && fileName) {
      NS.docVault.triggerBlobDownload(blob, fileName);
    }
    return blob;
  }

  /**
   * Xuất Báo Cáo Tạp Chí PDF Vector cho 30 PHÚT THÔNG THÁI / TIN TỨC MỚI NHẤT (Mod 50)
   */
  async function exportWisdomVectorPdf({
    title = '30 PHÚT THÔNG THÁI MỖI NGÀY',
    dateStr = new Date().toLocaleDateString('vi-VN'),
    locationLabel = 'Việt Nam',
    headline = '',
    kpis = [],
    categories = [],
    aiNarrative = '',
    fileName = 'Ban_Tin_30_Phut_Thong_Thai_Vector.pdf',
  } = {}) {
    const pdfMake = await ensurePdfMakeAndVietnameseFonts();

    let pillarsChartImg = null;
    if (categories.length) {
      pillarsChartImg = await renderEchartToHiDpiPng({
        title: { text: 'Số lượng tin tức xác thực theo 8 Trụ cột Tri thức', left: 'center', textStyle: { fontSize: 14, fontFamily: 'Be Vietnam Pro, sans-serif', color: '#0f172a' } },
        grid: { left: 165, right: 28, top: 44, bottom: 26 },
        xAxis: { type: 'value', minInterval: 1 },
        yAxis: { type: 'category', data: categories.map((c) => cleanText(c.title).slice(0, 26)) },
        series: [{
          type: 'bar',
          barWidth: 16,
          data: categories.map((c) => ({
            value: Array.isArray(c.items) ? c.items.length : (Number(c.count) || 1),
            itemStyle: { color: c.color || '#0ea5e9', borderRadius: [0, 4, 4, 0] },
          })),
        }],
      }, 600, 280);
    }

    const content = [
      {
        table: {
          widths: ['*'],
          body: [[{
            fillColor: '#061a2e',
            margin: [20, 20, 20, 20],
            stack: [
              { text: `ẤN BẢN BÁO CHÍ CHÍNH THỐNG · NGÀY ${String(dateStr).toUpperCase()}`, color: '#38bdf8', fontSize: 9.5, bold: true, margin: [0, 0, 0, 6] },
              { text: cleanText(title), color: '#ffffff', fontSize: 22, bold: true, margin: [0, 0, 0, 6] },
              headline ? { text: cleanText(headline), color: '#6ee7b7', fontSize: 12, bold: true, margin: [0, 0, 0, 6] } : '',
              { text: `Khu vực ưu tiên: ${cleanText(locationLabel)} · Bản PDF Vector chọn được chữ & bấm được link gốc`, color: '#cbd5e1', fontSize: 9.5 },
            ],
          }]],
        },
        layout: 'noBorders',
        margin: [0, 0, 0, 14],
      },
    ];

    if (kpis.length) {
      const row = kpis.slice(0, 4).map((k) => ({
        fillColor: '#f1f5f9',
        margin: [6, 8, 6, 8],
        stack: [
          { text: cleanText(k.label), fontSize: 7.5, bold: true, color: '#475569' },
          { text: cleanText(k.val || k.value || '—'), fontSize: 12.5, bold: true, color: '#0f172a', margin: [0, 3, 0, 0] },
        ],
      }));
      content.push({
        table: { widths: Array(row.length).fill('*'), body: [row] },
        layout: { hLineColor: () => '#cbd5e1', vLineColor: () => '#cbd5e1' },
        margin: [0, 0, 0, 14],
      });
    }

    if (pillarsChartImg) {
      content.push({ image: pillarsChartImg, width: 505, alignment: 'center', margin: [0, 0, 0, 12] });
    }

    if (aiNarrative && String(aiNarrative).trim()) {
      content.push({ text: 'TỔNG HỢP BẢN TIN 30 PHÚT THÔNG THÁI', fontSize: 13, bold: true, color: '#0f2942', margin: [0, 8, 0, 6] });
      String(aiNarrative).split(/\n+/).map((p) => cleanText(p)).filter(Boolean).forEach((p) => {
        content.push({ text: p, fontSize: 10, color: '#1e293b', lineHeight: 1.44, margin: [0, 0, 0, 5] });
      });
    }

    for (const cat of categories) {
      const items = Array.isArray(cat.items) ? cat.items : [];
      if (!items.length) continue;
      content.push({
        text: cleanText(cat.title),
        fontSize: 12,
        bold: true,
        color: '#0f2942',
        margin: [0, 10, 0, 5],
      });
      items.slice(0, 10).forEach((it) => {
        const titleTxt = cleanText(it.title || it.headline || '');
        const sumTxt = cleanText(it.summary || it.description || '');
        const srcTxt = cleanText(it.source || '');
        const url = String(it.url || '').trim();
        content.push({
          margin: [0, 0, 0, 6],
          stack: [
            /^https?:\/\//i.test(url)
              ? { text: `• ${titleTxt}`, link: url, color: '#0369a1', bold: true, fontSize: 10 }
              : { text: `• ${titleTxt}`, color: '#0f172a', bold: true, fontSize: 10 },
            sumTxt ? { text: sumTxt, color: '#334155', fontSize: 9.2, lineHeight: 1.38, margin: [8, 2, 0, 0] } : '',
            srcTxt ? { text: `Nguồn: ${srcTxt}${it.publishedAt ? ` · ${it.publishedAt}` : ''}`, color: '#64748b', fontSize: 8.2, margin: [8, 1, 0, 0] } : '',
          ],
        });
      });
    }

    const docDefinition = {
      pageSize: 'A4',
      pageMargins: [38, 42, 38, 44],
      defaultStyle: { font: 'BeVietnamPro', fontSize: 10, color: '#0f172a' },
      footer: (currentPage, pageCount) => ({
        columns: [
          { text: `30 Phút Thông Thái Mỗi Ngày · ${dateStr}`, fontSize: 8.5, color: '#64748b', margin: [38, 0, 0, 0] },
          { text: `Trang ${currentPage} / ${pageCount}`, fontSize: 8.5, color: '#64748b', alignment: 'right', margin: [0, 0, 38, 0] },
        ],
      }),
      content,
    };

    const blob = await buildPdfBlobFromDocDef(pdfMake, docDefinition);
    if (NS.docVault?.triggerBlobDownload && fileName) {
      NS.docVault.triggerBlobDownload(blob, fileName);
    }
    return blob;
  }

  const api = Object.freeze({
    ensurePdfMakeAndVietnameseFonts,
    ensureEchartsLoaded,
    renderEchartToHiDpiPng,
    exportInvestVectorPdf,
    exportWisdomVectorPdf,
  });

  NS.vectorReportPdf = api;
  global.NoirVectorReportPdf = api;
})(typeof window !== 'undefined' ? window : globalThis);
