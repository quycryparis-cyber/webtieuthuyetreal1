/**
 * ============================================================================
 * 🎛️ BI NOVEL STUDIO — WIZARD 2 BƯỚC 6 CHẾ ĐỘ AI & TRÌNH DỰNG SƠ ĐỒ/BẢNG SỐNG ĐỘNG (v209)
 * (modules/ai/v209AiWizardAndRichViewer.js)
 * ============================================================================
 * 1. Wizard 2 bước cho `#modal-fullscreen-ai-command` (luôn có Quay lại & Đóng trên mọi màn hình):
 *    - Bước 1: Chọn Chế độ (1–6), Số từ đầu ra + 2 Checkbox:
 *        • Checkbox #1 (trên, mặc định UNTICK): "Dùng Gemini API (hơi lỏ, khuyên bạn copy lệnh đưa qua Gemini)"
 *          -> Chỉ hiện 2 ô Mô hình Gemini & Mức độ tư duy KHI TICK!
 *        • Checkbox #2 (dưới, mặc định UNTICK, ẩn ở Chế độ 1, hiện cho Chế độ 2–6):
 *          "Dạng câu trả lời của AI (Trả về đoạn mã cấu trúc)"
 *        • Khóa nút "Tiếp tục →" nếu chưa nhập đủ các trường đang hiển thị!
 *    - Bước 2: Chỉ hiện riêng khung nhập Prompt, Story Bible / Tham mưu, nút Quay lại / Đóng / Chia đôi Gemini / Tổng hợp.
 * 2. Luồng Chia đôi màn hình Gemini (cả 6 chế độ, tick hay untick):
 *    - Ghi nhận phiên mở Gemini -> khi người dùng quay lại web (hoặc bấm nút Dán trong hộp thoại cầu nối),
 *      tự bật Hộp thoại Dán Câu Trả Lời Gemini (`#modal-v209-gemini-paste-return`, có Quay lại & Đóng).
 *    - Tự động nhận diện đoạn mã `bi-visual-json` / JSON / Mermaid / Bảng Markdown / Prompt chia phần `Phần 1..N`
 *      -> nạp vào đúng Chế độ ở Tab 3, tự điều hướng sang Tab 3 và hiển thị sống động có màu sắc!
 * ============================================================================
 */
(function initV209AiWizardAndRichViewer(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  if (NS.__V209_AI_WIZARD_READY__) return;
  NS.__V209_AI_WIZARD_READY__ = true;

  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const tr = (s) =>
    NS.i18n?.translateText ? NS.i18n.translateText(String(s || '')) : String(s || '');

  const MODE_SHORT_NAMES = Object.freeze({
    MODE_1_DRAFT: '✍️ Chế độ 1: Viết Bản Nháp',
    MODE_2_BRAINSTORM: '🧭 Chế độ 2: Tham Mưu Cốt Truyện',
    MODE_3_AUDIT: '🔍 Chế độ 3: Kiểm Toán Logic',
    MODE_4_REVIEW: '📊 Chế độ 4: Đánh Giá Độc Giả',
    MODE_5_DIAGRAM: '🎨 Chế độ 5: Biểu Đồ Cốt Truyện',
    MODE_6_BOOK_COVER: '🖼️ Chế độ 6: Tạo Bìa Truyện AI',
  });

  const NODE_COLORS = Object.freeze({
    emerald: { fill: '#064e3b', stroke: '#34d399', text: '#d1fae5', badge: '#10b981' },
    amber: { fill: '#451a03', stroke: '#fbbf24', text: '#fef3c7', badge: '#f59e0b' },
    violet: { fill: '#2e1065', stroke: '#a78bfa', text: '#ede9fe', badge: '#8b5cf6' },
    sky: { fill: '#082f49', stroke: '#38bdf8', text: '#e0f2fe', badge: '#0ea5e9' },
    rose: { fill: '#4c0519', stroke: '#fb7185', text: '#ffe4e6', badge: '#f43f5e' },
    teal: { fill: '#042f2e', stroke: '#2dd4bf', text: '#ccfbf1', badge: '#14b8a6' },
  });

  const COLOR_CYCLE = ['emerald', 'sky', 'amber', 'violet', 'teal', 'rose'];

  const state = {
    currentStep: 1,
    pendingGeminiReturn: null, // { modeKey, useCodeFormat, targetWords, launchedAt, prompted }
    richDataByMode: Object.create(null), // modeKey -> { parsed, rawText, viewMode: 'rich' | 'raw' }
  };

  // ==========================================================================
  // 1. WIZARD 2 BƯỚC CHO #modal-fullscreen-ai-command
  // ==========================================================================
  function setCommandWizardStep(stepNum) {
    const s = stepNum === 2 ? 2 : 1;
    state.currentStep = s;
    const step1 = document.getElementById('cmd-wizard-step-1');
    const step2 = document.getElementById('cmd-wizard-step-2');
    const foot1 = document.getElementById('cmd-wizard-footer-step1');
    const foot2 = document.getElementById('cmd-wizard-footer-step2');
    if (step1) step1.classList.toggle('hidden', s !== 1);
    if (step2) step2.classList.toggle('hidden', s !== 2);
    if (foot1) foot1.classList.toggle('hidden', s !== 1);
    if (foot2) foot2.classList.toggle('hidden', s !== 2);

    const bodyScroll = document.querySelector('#modal-fullscreen-ai-command-dialog .overflow-y-auto');
    if (bodyScroll) bodyScroll.scrollTop = 0;

    if (s === 2) {
      updateStep2SummaryPill();
      const richEd = document.getElementById('s18-rich-prompt-editor');
      const taEd = document.getElementById('s18-fullscreen-prompt-textarea');
      const focusTarget = richEd && !richEd.classList.contains('hidden') ? richEd : taEd;
      if (focusTarget) {
        try { focusTarget.focus({ preventScroll: true }); } catch (_e) {}
      }
    } else {
      // Luôn bung sẵn thanh Chọn Chế Độ (1–6) & Số Từ Đầu Ra ở Bước 1 để người dùng thấy ngay không cần bấm "Mở rộng"
      const essentialBar = document.getElementById('cmd-params-essential-bar');
      if (essentialBar) {
        essentialBar.classList.remove('hidden');
        essentialBar.style.display = '';
      }
      const toggleEssentialBtn = document.getElementById('btn-toggle-cmd-essential-bar');
      if (toggleEssentialBtn) {
        toggleEssentialBtn.setAttribute('aria-expanded', 'true');
        const lbl = toggleEssentialBtn.querySelector('.noir-collapse-state-label');
        const arr = toggleEssentialBtn.querySelector('.noir-collapse-arrow');
        if (lbl) lbl.textContent = tr('Thu gọn');
        if (arr) arr.textContent = '▴';
      }
      syncWizardControlsAndValidation();
    }
  }

  function updateStep2SummaryPill() {
    const summaryEl = document.getElementById('cmd-wizard-step2-summary');
    if (!summaryEl) return;
    const modeKey = document.getElementById('select-ai-execution-mode')?.value || 'MODE_1_DRAFT';
    const words = Number(document.getElementById('input-target-word-count')?.value || 3500);
    const useApi = Boolean(document.getElementById('chk-cmd-use-gemini-api')?.checked);
    const useCode = modeKey !== 'MODE_1_DRAFT' && Boolean(document.getElementById('chk-cmd-ai-code-format')?.checked);
    const modeLabel = tr(MODE_SHORT_NAMES[modeKey] || modeKey);
    const parts = [
      `${modeLabel}`,
      `${words.toLocaleString('vi-VN')} ${tr('từ')}`,
      useApi ? tr('🔌 Dùng API') : tr('📋 Copy lệnh qua Gemini'),
    ];
    if (useCode) parts.push(tr('🎨 Dạng mã sống động'));
    summaryEl.textContent = `✨ ${tr('Bước 2 / 2')}: ${parts.join(' · ')}`;
  }

  function syncWizardControlsAndValidation() {
    const modeSel = document.getElementById('select-ai-execution-mode');
    const wordInp = document.getElementById('input-target-word-count');
    const apiChk = document.getElementById('chk-cmd-use-gemini-api');
    const codeChk = document.getElementById('chk-cmd-ai-code-format');
    const codeWrap = document.getElementById('cmd-v209-code-format-wrap');
    const modelWrap = document.getElementById('cmd-field-gemini-model');
    const thinkWrap = document.getElementById('cmd-field-thinking-level');
    const modelSel = document.getElementById('select-gemini-model');
    const thinkSel = document.getElementById('select-ai-thinking-level');
    const mode2Hint = document.getElementById('cmd-mode2-word-hint');
    const nextBtn = document.getElementById('btn-cmd-wizard-next');
    const warnEl = document.getElementById('cmd-wizard-step1-warn');

    const modeKey = String(modeSel?.value || '').trim();
    const useApi = Boolean(apiChk?.checked);
    const words = Number(wordInp?.value || 0);

    // 1. Ẩn/hiện 2 ô Mô hình Gemini & Mức độ tư duy theo Checkbox #1 (mặc định UNTICK -> ẨN!)
    if (modelWrap) modelWrap.classList.toggle('hidden', !useApi);
    if (thinkWrap) thinkWrap.classList.toggle('hidden', !useApi);

    // 2. Ẩn Checkbox #2 ở Chế độ 1, HIỆN ở Chế độ 2, 3, 4, 5, 6!
    if (codeWrap) {
      const showCodeOpt = modeKey !== 'MODE_1_DRAFT';
      codeWrap.classList.toggle('hidden', !showCodeOpt);
      if (!showCodeOpt && codeChk) codeChk.checked = false;
    }

    // 3. Gợi ý thông minh cho Chế độ 2 (Tham mưu cốt truyện): luôn hiện số Prompt đề xuất + cảnh báo chia nhỏ khi > 4000 từ!
    if (mode2Hint) {
      if (modeKey === 'MODE_2_BRAINSTORM' && Number.isFinite(words) && words >= 300) {
        const estPrompts = Math.max(1, Math.ceil(words / 3000));
        mode2Hint.classList.remove('hidden');
        mode2Hint.textContent =
          words > 4000
            ? tr('✨ Vượt 4.000 từ: AI sẽ tự đề xuất số Prompt tối ưu (~{n} lượt) & chia nhỏ cốt truyện thành {n} phần chạy riêng!').replaceAll('{n}', String(estPrompts))
            : tr('🧭 Chế độ 2: AI sẽ tự đề xuất số lượt Prompt tối ưu (~{n} lượt) dựa trên {words} từ bạn chọn.')
                .replaceAll('{n}', String(estPrompts))
                .replaceAll('{words}', words.toLocaleString('vi-VN'));
      } else {
        mode2Hint.classList.add('hidden');
        mode2Hint.textContent = '';
      }
    }

    // 4. Kiểm tra đầy đủ tất cả trường đang hiển thị trước khi mở khóa nút "Tiếp tục →"
    const missing = [];
    if (!modeKey) missing.push(tr('Chế độ chạy AI'));
    if (!Number.isFinite(words) || words < 300 || words > 40000) {
      missing.push(tr('Số từ đầu ra hợp lệ (300–40.000)'));
    }
    if (useApi) {
      if (!String(modelSel?.value || '').trim()) missing.push(tr('Mô hình Gemini'));
      if (!String(thinkSel?.value || '').trim()) missing.push(tr('Mức độ tư duy'));
    }

    const isValid = missing.length === 0;
    if (nextBtn) nextBtn.disabled = !isValid;
    if (warnEl) {
      if (isValid) {
        warnEl.className = 'text-[11px] font-bold text-emerald-300 min-w-0';
        warnEl.textContent = tr('✅ Đã đủ thông tin — bấm «Tiếp tục →» để sang khung nhập câu lệnh.');
      } else {
        warnEl.className = 'text-[11px] font-bold text-amber-300 min-w-0';
        warnEl.textContent = `⚠️ ${tr('Vui lòng chọn/nhập đủ')}: ${missing.join(', ')}.`;
      }
    }

    return { isValid, missing, modeKey, useApi, words };
  }

  function closeCommandModal() {
    document.getElementById('modal-fullscreen-ai-command')?.classList.add('hidden');
  }

  // ==========================================================================
  // 2. BỘ PHÂN TÍCH ĐOẠN MÃ / JSON / MERMAID / BẢNG / PHẦN PROMPT TỪ GEMINI
  // ==========================================================================
  function extractJsonBlock(rawText) {
    const s = String(rawText || '');
    const fenced =
      s.match(/```(?:bi-visual-json|json|bi-rich-json)\s*([\s\S]*?)```/i) ||
      s.match(/```\s*(\{[\s\S]*?\})\s*```/);
    const cand = fenced ? fenced[1].trim() : (s.trim().startsWith('{') && s.trim().endsWith('}') ? s.trim() : '');
    if (!cand) return null;
    try {
      const cleaned = cand.replace(/,\s*([}\]])/g, '$1');
      const obj = JSON.parse(cleaned);
      return obj && typeof obj === 'object' ? obj : null;
    } catch (_e) {
      return null;
    }
  }

  function extractMermaidGraph(rawText) {
    const m = String(rawText || '').match(/```mermaid\s*([\s\S]*?)```/i);
    if (!m) return null;
    const lines = m[1].split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const nodeMap = new Map();
    const edges = [];
    const ensureNode = (id, label) => {
      const cleanId = String(id || '').trim();
      if (!cleanId) return;
      if (!nodeMap.has(cleanId)) {
        nodeMap.set(cleanId, {
          id: cleanId,
          label: String(label || cleanId).replace(/^["'\[\(\{]+|["'\]\)\}]+$/g, '').trim(),
          color: COLOR_CYCLE[nodeMap.size % COLOR_CYCLE.length],
        });
      } else if (label && label !== cleanId) {
        nodeMap.get(cleanId).label = String(label).replace(/^["'\[\(\{]+|["'\]\)\}]+$/g, '').trim();
      }
    };
    const edgeRe = /^([A-Za-z0-9_]+)(?:\[([^\]]+)\]|\(([^)]+)\))?\s*(?:--+>|==+>|\.-+>)\s*(?:\|([^|]+)\|\s*)?([A-Za-z0-9_]+)(?:\[([^\]]+)\]|\(([^)]+)\))?/;
    for (let i = 0; i < lines.length; i += 1) {
      const ln = lines[i];
      if (/^(flowchart|graph|sequenceDiagram|stateDiagram|classDiagram|erDiagram|%%)/i.test(ln)) continue;
      const em = ln.match(edgeRe);
      if (em) {
        ensureNode(em[1], em[2] || em[3] || em[1]);
        ensureNode(em[5], em[6] || em[7] || em[5]);
        edges.push({ from: em[1], to: em[5], label: String(em[4] || '').trim() });
      }
    }
    if (!nodeMap.size) return null;
    return { nodes: Array.from(nodeMap.values()), edges };
  }

  function extractMarkdownTables(rawText) {
    const lines = String(rawText || '').split(/\r?\n/);
    const tables = [];
    for (let i = 0; i < lines.length - 1; i += 1) {
      const l1 = lines[i].trim();
      const l2 = lines[i + 1].trim();
      if (l1.includes('|') && /^\|?[\s:-]+\|[\s|:-]+$/.test(l2)) {
        const splitRow = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        const headers = splitRow(l1).filter((c, idx, arr) => c || idx < arr.length - 1);
        const rows = [];
        let j = i + 2;
        while (j < lines.length && lines[j].trim().includes('|')) {
          rows.push(splitRow(lines[j].trim()));
          j += 1;
        }
        if (headers.length >= 2 && rows.length >= 1) {
          tables.push({ title: `Bảng ${tables.length + 1}`, headers, rows });
        }
        i = j - 1;
      }
    }
    return tables;
  }

  function extractPromptPartsFromMarkdown(rawText) {
    const txt = String(rawText || '');
    const parts = [];
    const rx = /(?:^|\n)#{1,4}\s*(?:PHẦN|Phần|PART|Part)\s*(\d+)[^\n]*\n([\s\S]*?)(?=(?:\n#{1,4}\s*(?:PHẦN|Phần|PART|Part)\s*\d+)|$)/g;
    let m;
    while ((m = rx.exec(txt)) !== null) {
      const partNo = Number(m[1]) || parts.length + 1;
      const body = String(m[2] || '').trim();
      if (body.length > 20) {
        const headingLine = m[0].split('\n').find((l) => l.trim()) || `Phần ${partNo}`;
        parts.push({
          partNumber: partNo,
          title: headingLine.replace(/^#+\s*/, '').trim(),
          prompt: body,
        });
      }
    }
    return parts;
  }

  function parseGeminiResponseRich(rawText, modeKey = 'MODE_2_BRAINSTORM') {
    const raw = String(rawText || '').trim();
    const jsonObj = extractJsonBlock(raw);
    if (jsonObj) {
      return {
        isStructuredCode: true,
        sourceType: 'bi-visual-json',
        title: String(jsonObj.title || MODE_SHORT_NAMES[modeKey] || 'Kết quả phân tích AI'),
        summary: String(jsonObj.summary || ''),
        recommendedPromptCount: Number(jsonObj.recommendedPromptCount || 0),
        recommendedPromptReason: String(jsonObj.recommendedPromptReason || ''),
        diagramTitle: String(jsonObj.diagramTitle || 'Sơ đồ mạch triển khai'),
        diagramNodes: Array.isArray(jsonObj.diagramNodes) ? jsonObj.diagramNodes : [],
        diagramEdges: Array.isArray(jsonObj.diagramEdges) ? jsonObj.diagramEdges : [],
        tables: Array.isArray(jsonObj.tables) ? jsonObj.tables : [],
        sections: Array.isArray(jsonObj.sections) ? jsonObj.sections : [],
        promptParts: Array.isArray(jsonObj.promptParts) ? jsonObj.promptParts : [],
        plainTextFallback: raw,
      };
    }

    const mermaid = extractMermaidGraph(raw);
    const tables = extractMarkdownTables(raw);
    const promptParts = extractPromptPartsFromMarkdown(raw);
    const hasRichElements = Boolean(mermaid || tables.length || promptParts.length);

    // Tách các tiêu đề Markdown / đoạn thành thẻ dễ đọc
    const sections = [];
    const blocks = raw.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
    let currentSec = null;
    for (let i = 0; i < blocks.length; i += 1) {
      const b = blocks[i];
      if (/^```/.test(b) || (b.includes('|') && /^\|?[\s:-]+\|/m.test(b))) continue;
      const hm = b.match(/^#{1,4}\s+(.+)/);
      if (hm) {
        currentSec = {
          heading: hm[1].trim(),
          color: COLOR_CYCLE[sections.length % COLOR_CYCLE.length],
          bullets: [],
        };
        const rest = b.split('\n').slice(1).map((x) => x.replace(/^[-*•]\s*/, '').trim()).filter(Boolean);
        if (rest.length) currentSec.bullets.push(...rest);
        sections.push(currentSec);
      } else {
        const lines = b.split('\n').map((x) => x.replace(/^[-*•]\s*/, '').trim()).filter(Boolean);
        if (!currentSec) {
          currentSec = { heading: tr('Nội dung chi tiết'), color: 'emerald', bullets: [] };
          sections.push(currentSec);
        }
        currentSec.bullets.push(...lines);
      }
    }

    return {
      isStructuredCode: hasRichElements,
      sourceType: mermaid ? 'mermaid' : tables.length ? 'markdown_table' : promptParts.length ? 'split_prompts' : 'plain_text',
      title: MODE_SHORT_NAMES[modeKey] || 'Kết quả từ Gemini',
      summary: '',
      recommendedPromptCount: promptParts.length > 1 ? promptParts.length : 0,
      recommendedPromptReason: '',
      diagramTitle: tr('Sơ đồ cấu trúc & mạch diễn biến'),
      diagramNodes: mermaid?.nodes || [],
      diagramEdges: mermaid?.edges || [],
      tables,
      sections,
      promptParts,
      plainTextFallback: raw,
    };
  }

  // ==========================================================================
  // 3. DỰNG SƠ ĐỒ SVG MÀU SẮC, BẢNG BIỂU & THẺ PROMPT SỐNG ĐỘNG TRONG TAB 3
  // ==========================================================================
  function buildSvgFlowchartHtml(nodes = [], edges = []) {
    if (!Array.isArray(nodes) || !nodes.length) return '';
    const cardW = 224;
    const cardH = 68;
    const gapX = 96;
    const gapY = 44;
    const cols = Math.min(3, Math.max(1, nodes.length));
    const rows = Math.ceil(nodes.length / cols);
    const padX = 24;
    const padY = 24;
    const svgW = padX * 2 + cols * cardW + (cols - 1) * gapX;
    const svgH = padY * 2 + rows * cardH + (rows - 1) * gapY;

    const splitLabelTwoLines = (raw, maxLine = 25) => {
      const s = String(raw || '').trim();
      if (s.length <= maxLine) return [s, ''];
      const words = s.split(/\s+/);
      let l1 = '';
      let l2 = '';
      for (const w of words) {
        if (!l1 || (l1 + ' ' + w).length <= maxLine) {
          l1 = l1 ? `${l1} ${w}` : w;
        } else {
          l2 = l2 ? `${l2} ${w}` : w;
        }
      }
      if (!l2 && l1.length > maxLine) {
        l2 = l1.slice(maxLine);
        l1 = l1.slice(0, maxLine);
      }
      if (l2.length > maxLine + 2) l2 = `${l2.slice(0, maxLine + 1)}…`;
      return [l1, l2];
    };

    const posMap = new Map();
    nodes.forEach((nd, idx) => {
      const r = Math.floor(idx / cols);
      const c = r % 2 === 0 ? idx % cols : cols - 1 - (idx % cols); // bố cục rắn uốn lượn gọn gàng!
      const x = padX + c * (cardW + gapX);
      const y = padY + r * (cardH + gapY);
      posMap.set(String(nd.id || idx), { x, y, cx: x + cardW / 2, cy: y + cardH / 2, nd, idx });
    });

    const edgeLines = [];
    const edgeLabels = [];
    const safeEdges = edges.length
      ? edges
      : nodes.slice(0, -1).map((nd, i) => ({ from: nd.id || i, to: nodes[i + 1].id || i + 1, label: '' }));

    for (let i = 0; i < safeEdges.length; i += 1) {
      const e = safeEdges[i];
      const a = posMap.get(String(e.from));
      const b = posMap.get(String(e.to));
      if (!a || !b) continue;
      const sameRow = a.y === b.y;
      const startX = sameRow ? (b.cx > a.cx ? a.x + cardW : a.x) : a.cx;
      const startY = sameRow ? a.cy : (b.cy > a.cy ? a.y + cardH : a.y);
      const endX = sameRow ? (b.cx > a.cx ? b.x - 4 : b.x + cardW + 4) : b.cx;
      const endY = sameRow ? b.cy : (b.cy > a.cy ? b.y - 4 : b.y + cardH + 4);
      const mx = (startX + endX) / 2;
      const my = (startY + endY) / 2;
      edgeLines.push(
        `<path d="M ${startX} ${startY} L ${endX} ${endY}" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-opacity="0.88" marker-end="url(#bi-v209-arrow)" />`
      );
      if (e.label) {
        const lbl = String(e.label).trim().slice(0, 16);
        const pillW = Math.max(66, Math.min(88, lbl.length * 5.6 + 14));
        edgeLabels.push(
          `<rect x="${mx - pillW / 2}" y="${my - 22}" width="${pillW}" height="18" rx="6" fill="#09090b" stroke="#38bdf8" stroke-opacity="0.65" />` +
          `<text x="${mx}" y="${my - 10}" text-anchor="middle" fill="#bae6fd" font-size="9.5" font-weight="700">${esc(lbl)}</text>`
        );
      }
    }

    const nodeBoxes = Array.from(posMap.values()).map(({ x, y, nd, idx }) => {
      const pal = NODE_COLORS[nd.color] || NODE_COLORS[COLOR_CYCLE[idx % COLOR_CYCLE.length]];
      const labelStr = String(nd.label || nd.id || `Bước ${idx + 1}`);
      const [line1, line2] = splitLabelTwoLines(labelStr, 25);
      return `
        <g>
          <rect x="${x}" y="${y}" width="${cardW}" height="${cardH}" rx="12" fill="${pal.fill}" stroke="${pal.stroke}" stroke-width="2" />
          ${nd.tag ? `<rect x="${x + 12}" y="${y - 9}" width="72" height="18" rx="9" fill="${pal.badge}" /><text x="${x + 48}" y="${y + 3}" text-anchor="middle" fill="#09090b" font-size="9.5" font-weight="800">${esc(String(nd.tag).slice(0, 12))}</text>` : ''}
          <text x="${x + 14}" y="${y + (line2 ? 31 : 40)}" fill="${pal.text}" font-size="12" font-weight="700">${esc(line1)}</text>
          ${line2 ? `<text x="${x + 14}" y="${y + 49}" fill="${pal.text}" font-size="11.5" opacity="0.92">${esc(line2)}</text>` : ''}
        </g>`;
    });

    return `
      <div class="w-full overflow-x-auto rounded-xl border border-sky-500/35 bg-zinc-950/90 p-3">
        <svg viewBox="0 0 ${svgW} ${svgH}" style="width:min(100%, ${svgW}px); min-width:${Math.min(svgW, 320)}px; height:auto; display:block; margin:0 auto;" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <marker id="bi-v209-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
            </marker>
          </defs>
          ${edgeLines.join('\n')}
          ${nodeBoxes.join('\n')}
          ${edgeLabels.join('\n')}
        </svg>
      </div>
    `;
  }

  function renderRichVisualPanelInTab3(modeKey) {
    const outWrap = document.getElementById('tab3-standard-output-wrapper');
    if (!outWrap) return;
    const rec = state.richDataByMode[modeKey];
    let stage = document.getElementById('tab3-v209-rich-visual-stage');
    if (!rec || !rec.parsed) {
      if (stage) stage.classList.add('hidden');
      return;
    }

    if (!stage) {
      stage = document.createElement('div');
      stage.id = 'tab3-v209-rich-visual-stage';
      stage.setAttribute('data-at-id', 'tab3-v209-rich-visual-stage');
      stage.className = 'shrink-0 rounded-2xl border-2 border-emerald-500/45 bg-zinc-950/95 p-3 sm:p-4 space-y-3 shadow-xl max-h-[68vh] overflow-y-auto relative z-20';
      const compactBar = document.getElementById('tab3-v186-compact-bar');
      if (compactBar && compactBar.parentElement === outWrap) {
        compactBar.insertAdjacentElement('afterend', stage);
      } else {
        outWrap.prepend(stage);
      }
    }
    outWrap.classList.add('overflow-y-auto');

    const d = rec.parsed;
    const isRichView = rec.viewMode !== 'raw';
    stage.classList.remove('hidden');

    const recPromptCard = d.recommendedPromptCount > 0
      ? `
        <div class="p-3 rounded-xl border border-amber-400/55 bg-gradient-to-r from-amber-950/60 via-zinc-900 to-emerald-950/40 flex flex-wrap items-center justify-between gap-2">
          <div class="space-y-0.5 min-w-0 flex-1">
            <div class="text-xs font-extrabold text-amber-300">🧭 ${tr('Đề Xuất Số Lượt Prompt Tối Ưu')}: <span class="text-emerald-300 text-sm">${d.recommendedPromptCount} Prompt</span></div>
            ${d.recommendedPromptReason ? `<p class="text-[11.5px] text-zinc-200 leading-relaxed">${esc(d.recommendedPromptReason)}</p>` : ''}
          </div>
        </div>`
      : '';

    const diagramHtml = d.diagramNodes?.length
      ? `
        <div class="space-y-1.5">
          <div class="text-xs font-extrabold text-sky-300">🗺️ ${esc(d.diagramTitle || tr('Sơ đồ trực quan'))}</div>
          ${buildSvgFlowchartHtml(d.diagramNodes, d.diagramEdges || [])}
        </div>`
      : '';

    const tablesHtml = (d.tables || [])
      .map(
        (tb) => `
        <div class="space-y-1.5">
          <div class="text-xs font-extrabold text-violet-300">📊 ${esc(tb.title || tr('Bảng phân tích chi tiết'))}</div>
          <div class="w-full overflow-x-auto rounded-xl border border-zinc-800">
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="bg-gradient-to-r from-emerald-950/90 to-indigo-950/90 text-emerald-200">
                  ${(tb.headers || []).map((h) => `<th class="px-3 py-2 font-extrabold border-b border-zinc-700 whitespace-nowrap">${esc(h)}</th>`).join('')}
                </tr>
              </thead>
              <tbody>
                ${(tb.rows || [])
                  .map(
                    (row, rIdx) => `
                  <tr class="${rIdx % 2 === 0 ? 'bg-zinc-900/75' : 'bg-zinc-950/85'} hover:bg-emerald-950/25">
                    ${row.map((cell) => `<td class="px-3 py-2 border-b border-zinc-800/80 text-zinc-200 align-top leading-relaxed">${esc(cell)}</td>`).join('')}
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>`
      )
      .join('');

    const promptPartsHtml = (d.promptParts || []).length
      ? `
        <div class="space-y-2">
          <div class="text-xs font-extrabold text-emerald-300">🧩 ${tr('Các Phần Cốt Truyện & Prompt Chạy Riêng Từng Phần')} (${d.promptParts.length})</div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            ${d.promptParts
              .map(
                (pt, idx) => `
              <div class="p-3 rounded-xl border border-emerald-500/40 bg-zinc-900/90 space-y-2 flex flex-col justify-between">
                <div class="space-y-1">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-extrabold text-emerald-300">${esc(pt.title || `Phần ${pt.partNumber || idx + 1}`)}</span>
                    ${pt.targetWords ? `<span class="px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/50 text-indigo-200 text-[10px] font-bold">~${Number(pt.targetWords).toLocaleString('vi-VN')} từ</span>` : ''}
                  </div>
                  <div class="text-[11.5px] text-zinc-200 whitespace-pre-wrap leading-relaxed max-h-40 overflow-y-auto select-text">${esc(pt.prompt || '')}</div>
                </div>
                <div class="flex flex-wrap items-center gap-1.5 pt-1">
                  <button type="button" data-v209-copy-part="${idx}" class="px-3 py-1.5 min-h-[34px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer">📋 ${tr('Chép Prompt Phần')} ${pt.partNumber || idx + 1}</button>
                  <button type="button" data-v209-send-part-mode1="${idx}" class="px-3 py-1.5 min-h-[34px] rounded-lg border border-sky-400/60 bg-sky-500/15 hover:bg-sky-500/30 text-sky-200 text-[11px] font-bold cursor-pointer">✍️ ${tr('Đưa sang Chế độ 1')}</button>
                </div>
              </div>`
              )
              .join('')}
          </div>
        </div>`
      : '';

    const sectionsHtml = (d.sections || [])
      .map((sec, idx) => {
        const cName = sec.color || COLOR_CYCLE[idx % COLOR_CYCLE.length];
        const borderMap = {
          emerald: 'border-emerald-500/40 bg-emerald-950/20',
          amber: 'border-amber-500/40 bg-amber-950/20',
          violet: 'border-violet-500/40 bg-violet-950/20',
          sky: 'border-sky-500/40 bg-sky-950/20',
          rose: 'border-rose-500/40 bg-rose-950/20',
          teal: 'border-teal-500/40 bg-teal-950/20',
        };
        return `
          <div class="p-3 rounded-xl border ${borderMap[cName] || borderMap.sky} space-y-1.5">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="text-xs font-extrabold text-zinc-100">✦ ${esc(sec.heading || '')}</div>
              ${sec.badge ? `<span class="px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-700 text-amber-300 text-[10px] font-bold">${esc(sec.badge)}</span>` : ''}
            </div>
            <ul class="space-y-1 text-xs text-zinc-200 leading-relaxed list-disc pl-4 select-text">
              ${(sec.bullets || []).map((b) => `<li>${esc(b)}</li>`).join('')}
            </ul>
          </div>`;
      })
      .join('');

    stage.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800">
        <div class="flex items-center gap-2 flex-wrap min-w-0">
          <span class="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/55 text-emerald-200 text-[11px] font-extrabold">🎨 ${tr('Hiển Thị Sống Động (6 Chế Độ)')}</span>
          <span class="text-xs sm:text-sm font-extrabold text-white break-words">${esc(d.title || '')}</span>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" id="btn-v209-toggle-rich-raw" class="px-3 py-1.5 min-h-[34px] rounded-xl border border-cyan-400/60 bg-cyan-500/15 hover:bg-cyan-500/30 text-cyan-200 text-[11px] font-bold cursor-pointer">
            ${isRichView ? `📝 ${tr('Thu gọn để sửa văn bản gốc')}` : `🎨 ${tr('Mở lại Hiển thị sống động')}`}
          </button>
          <button type="button" id="btn-v209-hide-rich-stage" class="px-2.5 py-1.5 min-h-[34px] rounded-xl bg-zinc-800 hover:bg-rose-600 text-zinc-200 hover:text-white text-[11px] font-bold cursor-pointer">✕</button>
        </div>
      </div>
      ${
        isRichView
          ? `<div class="space-y-3 max-h-[58vh] overflow-y-auto pr-1">
               ${d.summary ? `<p class="text-xs sm:text-[13px] text-zinc-200 leading-relaxed bg-zinc-900/75 p-3 rounded-xl border border-zinc-800 select-text">${esc(d.summary)}</p>` : ''}
               ${recPromptCard}
               ${diagramHtml}
               ${tablesHtml}
               ${promptPartsHtml}
               ${sectionsHtml}
             </div>`
          : ''
      }
    `;

    try { NS.i18n?.translateElement?.(stage); } catch (_e) {}

    stage.querySelector('#btn-v209-toggle-rich-raw')?.addEventListener('click', () => {
      rec.viewMode = rec.viewMode === 'raw' ? 'rich' : 'raw';
      renderRichVisualPanelInTab3(modeKey);
    });
    stage.querySelector('#btn-v209-hide-rich-stage')?.addEventListener('click', () => {
      stage.classList.add('hidden');
    });
    stage.querySelectorAll('[data-v209-copy-part]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.getAttribute('data-v209-copy-part'));
        const part = d.promptParts?.[idx];
        if (!part?.prompt) return;
        try { await global.navigator.clipboard.writeText(part.prompt); } catch (_e) {}
        NS.utils?.showToast?.(`✅ Đã sao chép Prompt Phần ${part.partNumber || idx + 1}!`, 'success', 2600);
      });
    });
    stage.querySelectorAll('[data-v209-send-part-mode1]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-v209-send-part-mode1'));
        const part = d.promptParts?.[idx];
        if (!part?.prompt) return;
        const modeSel = document.getElementById('select-ai-execution-mode');
        if (modeSel) modeSel.value = 'MODE_1_DRAFT';
        const ta = document.getElementById('s18-fullscreen-prompt-textarea');
        const rich = document.getElementById('s18-rich-prompt-editor');
        if (ta) ta.value = part.prompt;
        if (rich) rich.innerText = part.prompt;
        document.getElementById('modal-fullscreen-ai-command')?.classList.remove('hidden');
        setCommandWizardStep(2);
        NS.utils?.showToast?.(`✍️ Đã nạp Prompt Phần ${part.partNumber || idx + 1} vào khung Chế độ 1!`, 'success', 3000);
      });
    });
  }

  // ==========================================================================
  // 4. HỘP THOẠI DÁN CÂU TRẢ LỜI GEMINI KHI QUAY VỀ WEB + TỰ CHUYỂN TAB 3
  // ==========================================================================
  function openGeminiPasteReturnModal(opts = {}) {
    if (typeof document === 'undefined' || !document.body) return;
    document.getElementById('modal-v209-gemini-paste-return')?.remove();

    const modeKey =
      opts.modeKey ||
      state.pendingGeminiReturn?.modeKey ||
      document.getElementById('select-ai-execution-mode')?.value ||
      'MODE_1_DRAFT';
    const modeLabel = tr(MODE_SHORT_NAMES[modeKey] || modeKey);

    const modal = document.createElement('div');
    modal.id = 'modal-v209-gemini-paste-return';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('data-at-id', 'modal-v209-gemini-paste-return');
    modal.className =
      'fixed inset-0 z-[215] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto';

    modal.innerHTML = `
      <div class="my-auto w-full max-w-2xl max-h-[92dvh] rounded-2xl border-2 border-emerald-400/75 bg-zinc-950 text-zinc-100 shadow-2xl flex flex-col overflow-hidden text-xs">
        <div class="px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-emerald-950/85 to-indigo-950/75 flex items-center justify-between gap-2 shrink-0">
          <div class="min-w-0 flex-1">
            <div class="font-extrabold text-sm text-emerald-300 break-words">📥 ${tr('Dán Câu Trả Lời Từ Gemini Để Phân Tích & Hiển Thị')}</div>
            <div class="text-[11px] text-zinc-300 mt-0.5">${esc(modeLabel)} · ${tr('Tự nhận diện đoạn mã, sơ đồ, bảng biểu & phần Prompt chia nhỏ')}</div>
          </div>
          <button type="button" id="btn-v209-paste-close-x" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer shrink-0">✕ ${tr('Đóng')}</button>
        </div>

        <div class="p-4 space-y-3 overflow-y-auto flex-1 min-h-0">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label for="ta-v209-gemini-paste-input" class="font-bold text-emerald-300 text-xs">✍️ ${tr('Dán toàn bộ câu trả lời (văn bản hoặc đoạn mã) từ Gemini vào đây:')}</label>
            <button type="button" id="btn-v209-paste-from-clip" class="px-3 py-1.5 min-h-[34px] rounded-xl border border-sky-400/60 bg-sky-500/15 hover:bg-sky-500/30 text-sky-200 font-bold text-[11px] cursor-pointer">📋 ${tr('Dán nhanh từ bộ nhớ tạm')}</button>
          </div>
          <textarea id="ta-v209-gemini-paste-input" rows="10" placeholder="${esc(tr('Nhấn Ctrl+V (hoặc nút Dán nhanh phía trên) để dán kết quả Gemini trả về... Hệ thống sẽ tự phân tích và chuyển thẳng sang Khung Câu Trả Lời 6 Chế Độ!'))}" class="w-full p-3 rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-100 text-xs sm:text-sm leading-relaxed font-monoCode select-text focus:outline-none focus:border-emerald-400"></textarea>
        </div>

        <div class="px-4 py-3 border-t border-zinc-800 bg-zinc-900/90 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button type="button" id="btn-v209-paste-back" class="px-3.5 py-2 min-h-[40px] rounded-xl border border-zinc-600 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 font-bold text-xs cursor-pointer">← ${tr('Quay lại')}</button>
          <div class="flex items-center gap-2 ml-auto">
            <button type="button" id="btn-v209-paste-close-bot" class="px-3.5 py-2 min-h-[40px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs cursor-pointer">${tr('Đóng')}</button>
            <button type="button" id="btn-v209-paste-analyze" data-at-id="btn-v209-paste-analyze" class="px-5 py-2 min-h-[40px] rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-extrabold text-xs sm:text-sm shadow-lg cursor-pointer">✨ ${tr('Phân tích & Mở Khung Câu Trả Lời 6 Chế Độ →')}</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    try { NS.i18n?.translateElement?.(modal); } catch (_e) {}

    const closeAll = () => modal.remove();
    modal.querySelector('#btn-v209-paste-close-x')?.addEventListener('click', closeAll);
    modal.querySelector('#btn-v209-paste-close-bot')?.addEventListener('click', closeAll);
    modal.addEventListener('click', (ev) => { if (ev.target === modal) closeAll(); });
    modal.querySelector('#btn-v209-paste-back')?.addEventListener('click', () => {
      closeAll();
      document.getElementById('modal-fullscreen-ai-command')?.classList.remove('hidden');
      setCommandWizardStep(2);
    });
    modal.querySelector('#btn-v209-paste-from-clip')?.addEventListener('click', async () => {
      try {
        const txt = await global.navigator.clipboard.readText();
        const ta = modal.querySelector('#ta-v209-gemini-paste-input');
        if (ta && txt) {
          ta.value = txt;
          NS.utils?.showToast?.('✅ Đã dán nội dung từ bộ nhớ tạm!', 'success', 2000);
        }
      } catch (_e) {
        NS.utils?.showToast?.('ℹ️ Hãy nhấn giữ ô nhập (hoặc Ctrl+V) để dán nội dung từ Gemini.', 'info', 2600);
      }
    });
    modal.querySelector('#btn-v209-paste-analyze')?.addEventListener('click', () => {
      const raw = String(modal.querySelector('#ta-v209-gemini-paste-input')?.value || '').trim();
      if (!raw) {
        NS.utils?.showToast?.('⚠️ Bạn chưa dán câu trả lời từ Gemini vào ô nhập!', 'warning', 2600);
        return;
      }
      applyPastedGeminiResponseToTab3(raw, modeKey);
      closeAll();
    });
  }

  function applyPastedGeminiResponseToTab3(rawText, modeKey = 'MODE_1_DRAFT') {
    const parsed = parseGeminiResponseRich(rawText, modeKey);
    // Tạo bản văn bản sạch để nạp vào trình soạn thảo đầu ra Tab 3 (giữ nguyên 100% dữ liệu để sửa/chèn/lưu Bible)
    let cleanTextForEditor = rawText;
    if (parsed.sourceType === 'bi-visual-json') {
      const lines = [];
      if (parsed.title) lines.push(`# ${parsed.title}`);
      if (parsed.summary) lines.push(parsed.summary);
      if (parsed.recommendedPromptCount) {
        lines.push(`\n🧭 Đề xuất số Prompt tối ưu: ${parsed.recommendedPromptCount} lượt. ${parsed.recommendedPromptReason || ''}`);
      }
      (parsed.tables || []).forEach((tb) => {
        lines.push(`\n## ${tb.title || 'Bảng chi tiết'}`);
        if (tb.headers?.length) lines.push(`| ${tb.headers.join(' | ')} |`);
        (tb.rows || []).forEach((r) => lines.push(`| ${r.join(' | ')} |`));
      });
      (parsed.sections || []).forEach((s) => {
        lines.push(`\n## ${s.heading || ''}`);
        (s.bullets || []).forEach((b) => lines.push(`- ${b}`));
      });
      (parsed.promptParts || []).forEach((p, idx) => {
        lines.push(`\n### PHẦN ${p.partNumber || idx + 1}: ${p.title || ''}\n${p.prompt || ''}`);
      });
      cleanTextForEditor = lines.join('\n').trim() || rawText;
    }

    state.richDataByMode[modeKey] = {
      parsed,
      rawText,
      viewMode: 'rich',
    };

    // Đóng các modal trung gian -> chuyển thẳng sang Khung Câu Trả Lời 6 Chế Độ (Tab 3)!
    document.getElementById('modal-fullscreen-ai-command')?.classList.add('hidden');
    document.getElementById('modal-confirm-synthesized-prompt')?.classList.add('hidden');
    document.getElementById('mod16-split-screen-bridge-modal')?.remove();

    try { NS.tab3Controller?.switchMode?.(modeKey); } catch (_e) {}
    try { NS.tab3Controller?.setModeOutputText?.(modeKey, cleanTextForEditor); } catch (_e) {}
    try { NS.navigator?.navigateToScreen?.('SCREEN_3_AI'); } catch (_e) {}

    renderRichVisualPanelInTab3(modeKey);
    NS.utils?.showToast?.(
      parsed.isStructuredCode
        ? '✨ Đã phân tích đoạn mã & dựng sơ đồ/bảng sống động tại Khung Câu Trả Lời 6 Chế Độ!'
        : '✅ Đã đưa câu trả lời Gemini vào Khung Câu Trả Lời 6 Chế Độ!',
      'success',
      3800
    );
    return parsed;
  }

  function markGeminiSessionLaunched(modeKey = null) {
    const mk =
      modeKey ||
      document.getElementById('select-ai-execution-mode')?.value ||
      'MODE_1_DRAFT';
    state.pendingGeminiReturn = {
      modeKey: mk,
      useCodeFormat: mk !== 'MODE_1_DRAFT' && Boolean(document.getElementById('chk-cmd-ai-code-format')?.checked),
      targetWords: Number(document.getElementById('input-target-word-count')?.value || 3500),
      launchedAt: Date.now(),
      prompted: false,
    };
  }

  // ==========================================================================
  // 5. GẮN SỰ KIỆN TOÀN CỤC & TỰ BỔ SUNG NÚT QUAY LẠI / DÁN KẾT QUẢ
  // ==========================================================================
  function injectBackAndPasteButtonsIntoDynamicModals() {
    // 1. Nút "← Quay lại nhập Prompt" trong hộp thoại xác nhận #modal-confirm-synthesized-prompt
    const confirmModal = document.getElementById('modal-confirm-synthesized-prompt');
    if (confirmModal && !confirmModal.querySelector('#btn-v209-confirm-back-step2')) {
      const cancelBtn = confirmModal.querySelector('#btn-cancel-synthesized-prompt, #btn-close-confirm-synthesized-x');
      if (cancelBtn && cancelBtn.parentElement) {
        const backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.id = 'btn-v209-confirm-back-step2';
        backBtn.className = 'px-3.5 py-2 min-h-[38px] rounded-xl border border-zinc-600 bg-zinc-900 hover:bg-zinc-800 text-zinc-100 font-bold text-xs cursor-pointer';
        backBtn.textContent = `← ${tr('Quay lại nhập Prompt')}`;
        backBtn.addEventListener('click', () => {
          confirmModal.classList.add('hidden');
          document.getElementById('modal-fullscreen-ai-command')?.classList.remove('hidden');
          setCommandWizardStep(2);
        });
        cancelBtn.parentElement.prepend(backBtn);
      }
    }

    // 2. Nút "← Quay lại" + "📥 Dán câu trả lời từ Gemini" trong #mod16-split-screen-bridge-modal
    const bridgeModal = document.getElementById('mod16-split-screen-bridge-modal');
    if (bridgeModal && !bridgeModal.querySelector('#btn-v209-bridge-paste-now')) {
      const dismissBtn = bridgeModal.querySelector('#btn-split-bridge-dismiss');
      if (dismissBtn && dismissBtn.parentElement) {
        const backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.id = 'btn-v209-bridge-back';
        backBtn.className = 'px-3 py-2 min-h-[38px] rounded-xl border border-zinc-600 bg-zinc-900 hover:bg-zinc-800 text-zinc-100 font-bold text-xs cursor-pointer';
        backBtn.textContent = `← ${tr('Quay lại')}`;
        backBtn.addEventListener('click', () => {
          bridgeModal.remove();
          document.getElementById('modal-fullscreen-ai-command')?.classList.remove('hidden');
          setCommandWizardStep(2);
        });

        const pasteNowBtn = document.createElement('button');
        pasteNowBtn.type = 'button';
        pasteNowBtn.id = 'btn-v209-bridge-paste-now';
        pasteNowBtn.className = 'px-3.5 py-2 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow cursor-pointer';
        pasteNowBtn.textContent = `📥 ${tr('Dán câu trả lời từ Gemini')}`;
        pasteNowBtn.addEventListener('click', () => {
          bridgeModal.remove();
          openGeminiPasteReturnModal();
        });

        dismissBtn.parentElement.prepend(pasteNowBtn);
        dismissBtn.parentElement.prepend(backBtn);
      }

      // Đánh dấu khi bấm nút mở Gemini/NotebookLM để tự mở hộp thoại Dán khi quay về trang web!
      bridgeModal.querySelector('#btn-split-launch-main')?.addEventListener('click', () => markGeminiSessionLaunched());
      bridgeModal.querySelector('#btn-split-launch-app-android')?.addEventListener('click', () => markGeminiSessionLaunched());
    }
  }

  function bootstrapV209Wizard() {
    if (typeof document === 'undefined' || !document.body) return;

    // Mặc định UNTICK cả 2 checkbox khi khởi chạy
    const apiChk = document.getElementById('chk-cmd-use-gemini-api');
    const codeChk = document.getElementById('chk-cmd-ai-code-format');
    if (apiChk) apiChk.checked = false;
    if (codeChk) codeChk.checked = false;

    const revalidate = () => {
      syncWizardControlsAndValidation();
      if (state.currentStep === 2) updateStep2SummaryPill();
    };

    ['chk-cmd-use-gemini-api', 'chk-cmd-ai-code-format', 'select-ai-execution-mode', 'select-gemini-model', 'select-ai-thinking-level'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', revalidate);
    });
    document.getElementById('input-target-word-count')?.addEventListener('input', revalidate);
    document.getElementById('input-target-word-count')?.addEventListener('change', revalidate);

    document.getElementById('btn-cmd-wizard-next')?.addEventListener('click', () => {
      const check = syncWizardControlsAndValidation();
      if (!check.isValid) {
        NS.utils?.showToast?.(`⚠️ ${tr('Vui lòng chọn/nhập đủ')}: ${check.missing.join(', ')}`, 'warning', 2800);
        return;
      }
      setCommandWizardStep(2);
    });
    document.getElementById('btn-cmd-wizard-back')?.addEventListener('click', () => setCommandWizardStep(1));
    document.getElementById('btn-cmd-wizard-back-top')?.addEventListener('click', () => setCommandWizardStep(1));
    document.getElementById('btn-cmd-wizard-close-1')?.addEventListener('click', closeCommandModal);
    document.getElementById('btn-cmd-wizard-close-2')?.addEventListener('click', closeCommandModal);

    // Khi mở lại #modal-fullscreen-ai-command -> luôn hiện Bước 1 trước (chọn chế độ, số từ & 2 checkbox)!
    const cmdModal = document.getElementById('modal-fullscreen-ai-command');
    if (cmdModal) {
      let wasHidden = cmdModal.classList.contains('hidden');
      const obs = new MutationObserver(() => {
        const nowHidden = cmdModal.classList.contains('hidden');
        if (wasHidden && !nowHidden) {
          setCommandWizardStep(1);
        }
        wasHidden = nowHidden;
      });
      obs.observe(cmdModal, { attributes: true, attributeFilter: ['class'] });
    }

    // Theo dõi mở các modal động (bridge modal, confirm modal) để tự gắn nút Quay lại & Dán kết quả
    const bodyObs = new MutationObserver(() => injectBackAndPasteButtonsIntoDynamicModals());
    bodyObs.observe(document.body, { childList: true });

    // Tự mở hộp thoại Dán câu trả lời Gemini khi người dùng quay lại tab web sau khi bấm Chia đôi màn hình Gemini!
    const maybeOpenReturnPaste = () => {
      const pend = state.pendingGeminiReturn;
      if (!pend || pend.prompted) return;
      if (Date.now() - pend.launchedAt < 1200) return;
      pend.prompted = true;
      state.pendingGeminiReturn = null;
      document.getElementById('mod16-split-screen-bridge-modal')?.remove();
      openGeminiPasteReturnModal({ modeKey: pend.modeKey });
    };
    global.addEventListener('focus', maybeOpenReturnPaste);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') maybeOpenReturnPaste();
    });

    // Khi bấm trực tiếp nút Chia đôi màn hình ở mọi nơi cũng đánh dấu phiên chờ
    ['btn-cmd-split-gemini', 'btn-tab3-split-gemini', 'btn-tab1-split-gemini', 'btn-mode6-split-gemini'].forEach((id) => {
      document.getElementById(id)?.addEventListener('click', () => markGeminiSessionLaunched());
    });

    syncWizardControlsAndValidation();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bootstrapV209Wizard, { once: true });
    } else {
      setTimeout(bootstrapV209Wizard, 50);
    }
  }

  const api = Object.freeze({
    setCommandWizardStep,
    syncWizardControlsAndValidation,
    parseGeminiResponseRich,
    openGeminiPasteReturnModal,
    applyPastedGeminiResponseToTab3,
    renderRichVisualPanelInTab3,
    markGeminiSessionLaunched,
    getState: () => ({ ...state }),
  });

  NS.v209AiWizard = api;
  global.NoirV209AiWizard = api;
})(typeof window !== 'undefined' ? window : globalThis);
