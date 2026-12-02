/**
 * ============================================================================
 * 🎨 NOIR OSS DIAGRAM COMPILER — MERMAID.JS & CYTOSCAPE.JS STUDIO (v171.0)
 * (modules/writing/ossDiagramCompiler.js)
 * ============================================================================
 * - Tự quét văn bản AI / Markdown để tách khối ```mermaid ... ``` & ```json ... ```
 * - Mermaid.js: Biên dịch Flowchart, Sequence, Mindmap, Timeline, State Diagram
 *   kèm zoom, xuất SVG / PNG HD 2x, chèn vào báo cáo/chương truyện
 * - Cytoscape.js: Dựng Bản đồ Mạng Quan Hệ Nhân Vật – Phe Phái tương tác kéo thả
 *   trực tiếp từ Story Bible (Mod 12) & JSON biên dịch
 * - Tự gọi NS.ossHub.promptFeatureUpgrade (4 nút) khi mở tính năng nâng cao chưa cài OSS
 * ============================================================================
 */
(function initNoirOssDiagramCompiler(globalScope) {
  'use strict';

  const NS = (globalScope.NoirStudio = globalScope.NoirStudio || {});

  const DEFAULT_MERMAID_SAMPLE = [
    'flowchart TD',
    '  subgraph H1["Hồi 1: Biến cố mở màn"]',
    '    A["Chương 1: Bức thư nặc danh lúc nửa đêm"] --> B{"Nhân vật chính có điều tra?"}',
    '    B -->|"Có"| C["Phát hiện dấu vết tại bến cảng"]',
    '    B -->|"Do dự"| D["Nhân chứng quan trọng mất tích"]',
    '  end',
    '  C --> E["Chương 3: Đối chất nghi phạm & mở phục bút"]',
    '  D --> E',
  ].join('\n');

  const FACTION_PALETTE = [
    '#10b981',
    '#38bdf8',
    '#f59e0b',
    '#f43f5e',
    '#a855f7',
    '#14b8a6',
    '#ec4899',
  ];

  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg, type = 'info') {
    try {
      if (typeof NS.showToast === 'function') {
        NS.showToast(msg, type);
        return;
      }
      if (typeof NS.ui?.showToast === 'function') {
        NS.ui.showToast(msg, type);
        return;
      }
    } catch (_e) {}
  }

  function getHub() {
    return NS.ossHub || globalScope.NoirOssHub || null;
  }

  function detectMermaidDiagramType(code) {
    const first = String(code || '')
      .trim()
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith('%%'));
    if (!first) return 'Flowchart';
    const low = first.toLowerCase();
    if (low.startsWith('sequencediagram')) return 'Sequence Diagram';
    if (low.startsWith('mindmap')) return 'Mindmap';
    if (low.startsWith('timeline')) return 'Timeline';
    if (low.startsWith('statediagram')) return 'State Diagram';
    if (low.startsWith('erdiagram')) return 'ER Diagram';
    if (low.startsWith('classdiagram')) return 'Class Diagram';
    return 'Flowchart';
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 800);
  }

  class NoirOssDiagramCompiler {
    constructor() {
      this._mermaidInitialized = false;
      this._cyInstance = null;
      this._zoom = 1;
      this._lastRenderedSvg = '';
      this._renderSeq = 1;
    }

    // ------------------------------------------------------------------------
    // 1. TRÌNH QUÉT TỰ ĐỘNG (MARKDOWN -> MERMAID BLOCKS & JSON GRAPH)
    // ------------------------------------------------------------------------
    extractDiagramsFromText(rawText) {
      const text = String(rawText == null ? '' : rawText);
      const mermaidBlocks = [];
      const jsonGraphs = [];

      // Bóc mọi khối ```mermaid ... ```
      const mermaidRegex = /```mermaid\s*([\s\S]*?)```/gi;
      let m;
      while ((m = mermaidRegex.exec(text)) !== null) {
        const code = String(m[1] || '').trim();
        if (code) {
          mermaidBlocks.push({
            index: mermaidBlocks.length,
            type: detectMermaidDiagramType(code),
            code,
          });
        }
      }

      // Nếu người dùng dán trực tiếp mã Mermaid không có ```mermaid
      if (mermaidBlocks.length === 0) {
        const trimmed = text.trim();
        if (
          /^(flowchart|graph|sequenceDiagram|mindmap|timeline|stateDiagram(?:-v2)?|classDiagram|erDiagram)\b/i.test(
            trimmed
          )
        ) {
          mermaidBlocks.push({
            index: 0,
            type: detectMermaidDiagramType(trimmed),
            code: trimmed,
          });
        }
      }

      // Bóc mọi khối ```json ... ``` chứa nodes/edges hoặc relationships
      const jsonRegex = /```json\s*([\s\S]*?)```/gi;
      let j;
      while ((j = jsonRegex.exec(text)) !== null) {
        try {
          const parsed = JSON.parse(String(j[1] || '').trim());
          const normalized = this.normalizeGraphPayload(parsed);
          if (normalized && normalized.nodes.length > 0) {
            jsonGraphs.push(normalized);
          }
        } catch (_e) {}
      }

      // Hỗ trợ dán JSON thô không bọc ```json
      if (jsonGraphs.length === 0 && text.trim().startsWith('{') && text.trim().endsWith('}')) {
        try {
          const parsed = JSON.parse(text.trim());
          const normalized = this.normalizeGraphPayload(parsed);
          if (normalized && normalized.nodes.length > 0) {
            jsonGraphs.push(normalized);
          }
        } catch (_e) {}
      }

      return {
        mermaidBlocks,
        jsonGraphs,
        hasAny: mermaidBlocks.length > 0 || jsonGraphs.length > 0,
      };
    }

    normalizeGraphPayload(parsed) {
      if (!parsed || typeof parsed !== 'object') return null;
      const rawNodes = Array.isArray(parsed.nodes)
        ? parsed.nodes
        : Array.isArray(parsed.characters)
        ? parsed.characters
        : [];
      const rawEdges = Array.isArray(parsed.edges)
        ? parsed.edges
        : Array.isArray(parsed.relationships)
        ? parsed.relationships
        : [];

      const nodeMap = new Map();
      rawNodes.forEach((n, idx) => {
        if (!n) return;
        const id = String(n.id || n.name || `nv_${idx + 1}`).trim();
        const label = String(n.label || n.name || id).trim();
        nodeMap.set(id, {
          id,
          label,
          role: String(n.role || '').trim(),
          faction: String(n.faction || n.group || 'Trung lập').trim(),
          status: String(n.status || '').trim(),
        });
      });

      const edges = [];
      rawEdges.forEach((e, idx) => {
        if (!e) return;
        const source = String(e.source || e.from || '').trim();
        const target = String(e.target || e.to || '').trim();
        if (!source || !target) return;
        if (!nodeMap.has(source)) {
          nodeMap.set(source, { id: source, label: source, role: '', faction: 'Trung lập', status: '' });
        }
        if (!nodeMap.has(target)) {
          nodeMap.set(target, { id: target, label: target, role: '', faction: 'Trung lập', status: '' });
        }
        edges.push({
          id: String(e.id || `edge_${idx + 1}`),
          source,
          target,
          label: String(e.label || e.relation || e.type || 'Liên kết').trim(),
          polarity: String(e.polarity || 'neutral').trim().toLowerCase(),
        });
      });

      return {
        nodes: Array.from(nodeMap.values()),
        edges,
      };
    }

    buildGraphFromStoryBible() {
      const bibleData = NS.storyBible?.data || NS.state?.storyBible || NS.state?.bible || null;
      const chars = Array.isArray(bibleData?.characters)
        ? bibleData.characters
        : Array.isArray(NS.state?.characters)
        ? NS.state.characters
        : [];
      const rels = Array.isArray(bibleData?.relationships)
        ? bibleData.relationships
        : typeof NS.storyBible?.loadRelationships === 'function'
        ? NS.storyBible.loadRelationships() || []
        : [];

      const nodes = [];
      const idByName = new Map();
      chars.forEach((c, idx) => {
        if (!c) return;
        const name = String(c.name || c.title || `Nhân vật ${idx + 1}`).trim();
        const id = `char_${idx + 1}`;
        idByName.set(name.toLowerCase(), id);
        nodes.push({
          id,
          label: name,
          role: String(c.role || 'Nhân vật').trim(),
          faction: String(c.faction || c.group || (idx === 0 ? 'Nhân vật chính' : 'Tuyến truyện')).trim(),
          status: String(c.status || '').trim(),
        });
      });

      const edges = [];
      rels.forEach((r, idx) => {
        if (!r) return;
        const fromName = String(r.from || r.source || r.charA || r.characterA || '').trim();
        const toName = String(r.to || r.target || r.charB || r.characterB || '').trim();
        if (!fromName || !toName) return;
        let sId = idByName.get(fromName.toLowerCase());
        if (!sId) {
          sId = `rel_n_${nodes.length + 1}`;
          idByName.set(fromName.toLowerCase(), sId);
          nodes.push({ id: sId, label: fromName, role: 'Story Bible', faction: 'Tuyến truyện', status: '' });
        }
        let tId = idByName.get(toName.toLowerCase());
        if (!tId) {
          tId = `rel_n_${nodes.length + 1}`;
          idByName.set(toName.toLowerCase(), tId);
          nodes.push({ id: tId, label: toName, role: 'Story Bible', faction: 'Tuyến truyện', status: '' });
        }
        const label = String(r.label || r.relation || r.type || r.summary || 'Quan hệ').trim();
        const lowLabel = label.toLowerCase();
        const polarity = /(thù|đối|phản|kẻ địch|rival|enemy)/i.test(lowLabel)
          ? 'rival'
          : /(bí mật|ẩn|nghi|secret)/i.test(lowLabel)
          ? 'secret'
          : /(đồng minh|bạn|yêu|sư|gia đình|ally)/i.test(lowLabel)
          ? 'ally'
          : 'neutral';
        edges.push({ id: `bible_e_${idx + 1}`, source: sId, target: tId, label, polarity });
      });

      // Nếu người dùng chưa tạo nhân vật nào trong Story Bible -> dựng mạng mẫu sinh động để thử ngay
      if (nodes.length === 0) {
        return {
          isSample: true,
          nodes: [
            { id: 'nv1', label: 'Nhân vật chính', role: 'Chủ chốt', faction: 'Phe Ánh Sáng', status: 'Hoạt động' },
            { id: 'nv2', label: 'Quân sư đồng hành', role: 'Cộng sự', faction: 'Phe Ánh Sáng', status: 'Hoạt động' },
            { id: 'nv3', label: 'Nhân chứng bí ẩn', role: 'Mắt xích', faction: 'Trung lập', status: 'Đang ẩn náu' },
            { id: 'nv4', label: 'Thủ lĩnh bóng tối', role: 'Phản diện', faction: 'Hội Bóng Tối', status: 'Sau màn' },
          ],
          edges: [
            { id: 'e1', source: 'nv1', target: 'nv2', label: 'Tin cậy', polarity: 'ally' },
            { id: 'e2', source: 'nv1', target: 'nv4', label: 'Đối đầu trực diện', polarity: 'rival' },
            { id: 'e3', source: 'nv2', target: 'nv3', label: 'Liên hệ bí mật', polarity: 'secret' },
            { id: 'e4', source: 'nv3', target: 'nv4', label: 'Nắm bằng chứng', polarity: 'rival' },
          ],
        };
      }

      // Nếu có nhân vật nhưng chưa định nghĩa cạnh -> nối nhẹ theo tuyến trung tâm để đồ thị không rời rạc
      if (edges.length === 0 && nodes.length >= 2) {
        for (let i = 1; i < Math.min(nodes.length, 8); i++) {
          edges.push({
            id: `auto_e_${i}`,
            source: nodes[0].id,
            target: nodes[i].id,
            label: 'Cùng tuyến truyện',
            polarity: 'neutral',
          });
        }
      }

      return { isSample: false, nodes, edges };
    }

    collectTab3OutputText() {
      const rich = document.getElementById('tab3-rich-output-editor');
      const ta = document.getElementById('s20-quad-output-textarea');
      const mode5 = document.getElementById('mode5-prompt-input');
      return (
        String(ta?.value || '').trim() ||
        String(rich?.innerText || '').trim() ||
        String(mode5?.value || '').trim()
      );
    }

    // ------------------------------------------------------------------------
    // 2. MERMAID.JS RUNTIME & FALLBACK SVG PREVIEW
    // ------------------------------------------------------------------------
    async ensureMermaidLoaded(promptIfMissing = false) {
      if (globalScope.mermaid && typeof globalScope.mermaid.render === 'function') {
        if (!this._mermaidInitialized) {
          globalScope.mermaid.initialize({
            startOnLoad: false,
            theme: 'dark',
            securityLevel: 'strict',
            fontFamily: '"Be Vietnam Pro", "Noto Sans", system-ui, sans-serif',
          });
          this._mermaidInitialized = true;
        }
        return true;
      }
      const hub = getHub();
      if (!hub) return false;
      if (hub.isInstalled('mermaid')) {
        try {
          await hub.ensureLoaded('mermaid');
          if (globalScope.mermaid && typeof globalScope.mermaid.initialize === 'function') {
            globalScope.mermaid.initialize({
              startOnLoad: false,
              theme: 'dark',
              securityLevel: 'strict',
              fontFamily: '"Be Vietnam Pro", "Noto Sans", system-ui, sans-serif',
            });
            this._mermaidInitialized = true;
            return true;
          }
        } catch (_e) {}
      } else if (promptIfMissing) {
        const res = await hub.promptFeatureUpgrade({
          featureId: 'cluster1_mermaid',
          featureName: 'Vẽ sơ đồ cốt truyện & dòng thời gian sắc nét',
          libIds: ['mermaid'],
          headline: '🎨 Tải gói hỗ trợ vẽ sơ đồ cốt truyện, timeline & bản đồ tư duy?',
          benefit:
            'Giúp tự động biến phần tóm tắt từ AI thành sơ đồ cốt truyện, dòng thời gian, bản đồ tư duy rõ nét và lưu thành ảnh chất lượng cao.',
        });
        if (res && res.status === 'installed') {
          return this.ensureMermaidLoaded(false);
        }
      }
      return false;
    }

    normalizeDiagramSvg(svgString, opts = {}) {
      const raw = String(svgString || '').trim();
      if (!raw || !/<svg\b/i.test(raw)) return raw;
      const fitMode = opts.fitMode !== false;
      const zoom = Math.max(0.5, Math.min(3.0, Number(opts.zoom) || 1));

      return raw.replace(/<svg\b([^>]*)>/i, (_full, attrsRaw) => {
        let attrs = String(attrsRaw || '');
        const vbMatch = attrs.match(/\bviewBox\s*=\s*["']([^"']+)["']/i);
        const wMatch = attrs.match(/\bwidth\s*=\s*["']([0-9.]+)(?:px)?["']/i);
        const hMatch = attrs.match(/\bheight\s*=\s*["']([0-9.]+)(?:px)?["']/i);

        let viewBoxVal = vbMatch ? vbMatch[1].trim() : '';
        if (!viewBoxVal) {
          const nw = Math.max(240, Math.round(Number(wMatch?.[1]) || 680));
          const nh = Math.max(160, Math.round(Number(hMatch?.[1]) || 360));
          viewBoxVal = `0 0 ${nw} ${nh}`;
        }

        // Bỏ cứng width/height/style/preserveAspectRatio cũ để SVG luôn co giãn 100% vừa khung
        attrs = attrs
          .replace(/\s+\bwidth\s*=\s*["'][^"']*["']/gi, '')
          .replace(/\s+\bheight\s*=\s*["'][^"']*["']/gi, '')
          .replace(/\s+\bpreserveAspectRatio\s*=\s*["'][^"']*["']/gi, '')
          .replace(/\s+\bstyle\s*=\s*["'][^"']*["']/gi, '');

        if (!vbMatch) {
          attrs += ` viewBox="${viewBoxVal}"`;
        }
        const styleVal =
          fitMode && Math.abs(zoom - 1) < 0.01
            ? 'width:100%;max-width:100%;height:auto;display:block;'
            : `width:${Math.round(zoom * 100)}%;min-width:${Math.round(zoom * 100)}%;max-width:none;height:auto;display:block;`;

        return `<svg${attrs} preserveAspectRatio="xMidYMid meet" style="${styleVal}">`;
      });
    }

    buildFallbackMermaidPreviewSvg(code) {
      const lines = String(code || '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('%%') && !/^(subgraph|end)\b/i.test(l));
      const diagType = detectMermaidDiagramType(code);
      const items = lines.slice(1, 9);
      const height = Math.max(220, 96 + items.length * 46);
      const nodesSvg = items
        .map((line, i) => {
          const y = 70 + i * 44;
          const clean = escHtml(line.replace(/["[\]{}()]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 62));
          const arrow =
            i < items.length - 1
              ? `<line x1="340" y1="${y + 30}" x2="340" y2="${y + 44}" stroke="#38bdf8" stroke-width="2" />`
              : '';
          return `
            <rect x="24" y="${y}" width="632" height="30" rx="8" fill="#18181b" stroke="#06b6d4" stroke-width="1.4" />
            <text x="38" y="${y + 19}" fill="#e4e4e7" font-size="12" font-family="Be Vietnam Pro, Noto Sans, sans-serif">${clean}</text>
            ${arrow}
          `;
        })
        .join('');

      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 ${height}" preserveAspectRatio="xMidYMid meet" style="width:100%;max-width:100%;height:auto;display:block;">
        <rect width="100%" height="100%" rx="14" fill="#09090b" />
        <text x="24" y="30" fill="#67e8f9" font-size="14" font-weight="700" font-family="Be Vietnam Pro, Noto Sans, sans-serif">Bản xem trước (${escHtml(diagType)})</text>
        <text x="24" y="50" fill="#a1a1aa" font-size="11.5" font-family="Be Vietnam Pro, Noto Sans, sans-serif">Sơ đồ xem nhanh · Co giãn tự động vừa khung</text>
        ${nodesSvg}
      </svg>`;
    }

    async compileMermaidCode(code) {
      const clean = String(code || '').trim();
      if (!clean) {
        return { ok: false, engine: 'empty', error: 'Chưa có mã Mermaid để biên dịch.' };
      }
      const hasMermaid = await this.ensureMermaidLoaded(false);
      if (hasMermaid && globalScope.mermaid?.render) {
        try {
          const renderId = `noir_mermaid_svg_${Date.now()}_${this._renderSeq++}`;
          const out = await globalScope.mermaid.render(renderId, clean);
          const rawSvg = typeof out === 'string' ? out : out?.svg || '';
          const svg = this.normalizeDiagramSvg(rawSvg, { fitMode: true, zoom: 1 });
          this._lastRenderedSvg = svg;
          return {
            ok: true,
            engine: 'mermaid',
            diagramType: detectMermaidDiagramType(clean),
            svg,
          };
        } catch (err) {
          return {
            ok: false,
            engine: 'mermaid',
            error: String(err?.message || err || 'Lỗi cú pháp Mermaid'),
            fallbackSvg: this.buildFallbackMermaidPreviewSvg(clean),
          };
        }
      }

      const fallbackSvg = this.buildFallbackMermaidPreviewSvg(clean);
      this._lastRenderedSvg = fallbackSvg;
      return {
        ok: true,
        engine: 'fallback-svg',
        diagramType: detectMermaidDiagramType(clean),
        svg: fallbackSvg,
      };
    }

    async exportSvgToPng(svgString, filename = 'noir-diagram-hd.png') {
      const svg = String(svgString || this._lastRenderedSvg || '').trim();
      if (!svg) {
        showToast('Chưa có biểu đồ nào để xuất PNG.', 'warning');
        return false;
      }
      // Đọc viewBox để gán width/height tường minh khi rasterize PNG (tránh bị méo tỉ lệ khi SVG responsive bỏ width/height)
      let targetW = 960;
      let targetH = 540;
      const vbMatch = svg.match(/\bviewBox\s*=\s*["']([^"']+)["']/i);
      if (vbMatch) {
        const nums = vbMatch[1].trim().split(/[\s,]+/).map(Number);
        if (nums.length === 4 && nums[2] > 0 && nums[3] > 0) {
          const ratio = nums[3] / nums[2];
          targetW = Math.max(680, Math.min(2400, Math.round(nums[2])));
          targetH = Math.max(200, Math.round(targetW * ratio));
        }
      }
      const rasterSvg = svg.replace(/<svg\b([^>]*)>/i, (_full, attrsRaw) => {
        const cleaned = String(attrsRaw || '')
          .replace(/\s+\bwidth\s*=\s*["'][^"']*["']/gi, '')
          .replace(/\s+\bheight\s*=\s*["'][^"']*["']/gi, '')
          .replace(/\s+\bstyle\s*=\s*["'][^"']*["']/gi, '');
        return `<svg${cleaned} width="${targetW}" height="${targetH}">`;
      });
      const svgBlob = new Blob([rasterSvg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      try {
        const img = await new Promise((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = reject;
          el.src = url;
        });
        const scale = 2;
        const w = Math.max(targetW, img.naturalWidth || targetW);
        const h = Math.max(targetH, img.naturalHeight || targetH);
        const canvas = document.createElement('canvas');
        canvas.width = w * scale;
        canvas.height = h * scale;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#09090b';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0, w, h);
        const pngBlob = await new Promise((res) => canvas.toBlob(res, 'image/png', 1));
        if (pngBlob) {
          downloadBlob(pngBlob, filename);
          showToast('Đã xuất ảnh PNG HD (2x) thành công!', 'success');
          return true;
        }
      } catch (_e) {
        showToast('Không thể chuyển SVG sang PNG trên trình duyệt này, hãy dùng nút Xuất SVG.', 'warning');
      } finally {
        URL.revokeObjectURL(url);
      }
      return false;
    }

    // ------------------------------------------------------------------------
    // 3. CYTOSCAPE.JS RUNTIME & INTERACTIVE GRAPH
    // ------------------------------------------------------------------------
    async ensureCytoscapeLoaded(promptIfMissing = false) {
      if (typeof globalScope.cytoscape === 'function') return true;
      const hub = getHub();
      if (!hub) return false;
      if (hub.isInstalled('cytoscape')) {
        try {
          await hub.ensureLoaded('cytoscape');
          return typeof globalScope.cytoscape === 'function';
        } catch (_e) {}
      } else if (promptIfMissing) {
        const res = await hub.promptFeatureUpgrade({
          featureId: 'cluster1_cytoscape',
          featureName: 'Bản đồ quan hệ nhân vật kéo thả',
          libIds: ['cytoscape'],
          headline: '🕸️ Tải gói hỗ trợ dựng sơ đồ mạng quan hệ nhân vật kéo thả?',
          benefit:
            'Giúp dựng sơ đồ nhân vật và các phe phái kéo thả trực tiếp bằng tay, tự sắp xếp gọn đẹp và lưu thành ảnh sắc nét từ Story Bible.',
        });
        if (res && res.status === 'installed') {
          return this.ensureCytoscapeLoaded(false);
        }
      }
      return typeof globalScope.cytoscape === 'function';
    }

    renderCytoscapeGraph(containerEl, graphData, layoutName = 'cose', onSelectNode = null) {
      if (!containerEl) return { ok: false, engine: 'none' };
      if (this._cyInstance) {
        try {
          this._cyInstance.destroy();
        } catch (_e) {}
        this._cyInstance = null;
      }

      const nodes = Array.isArray(graphData?.nodes) ? graphData.nodes : [];
      const edges = Array.isArray(graphData?.edges) ? graphData.edges : [];

      if (typeof globalScope.cytoscape === 'function') {
        const factionColor = new Map();
        const getColor = (faction) => {
          const key = faction || 'Trung lập';
          if (!factionColor.has(key)) {
            factionColor.set(key, FACTION_PALETTE[factionColor.size % FACTION_PALETTE.length]);
          }
          return factionColor.get(key);
        };

        const elements = [
          ...nodes.map((n) => ({
            data: {
              id: n.id,
              label: n.label,
              role: n.role,
              faction: n.faction,
              status: n.status,
              color: getColor(n.faction),
            },
          })),
          ...edges.map((e) => ({
            data: {
              id: e.id,
              source: e.source,
              target: e.target,
              label: e.label,
              polarity: e.polarity || 'neutral',
              lineColor:
                e.polarity === 'rival'
                  ? '#f43f5e'
                  : e.polarity === 'ally'
                  ? '#10b981'
                  : e.polarity === 'secret'
                  ? '#a855f7'
                  : '#94a3b8',
            },
          })),
        ];

        containerEl.innerHTML = '';
        const cy = globalScope.cytoscape({
          container: containerEl,
          elements,
          style: [
            {
              selector: 'node',
              style: {
                'background-color': 'data(color)',
                label: 'data(label)',
                color: '#f4f4f5',
                'font-family': 'Be Vietnam Pro, sans-serif',
                'font-size': 11,
                'font-weight': 700,
                'text-valign': 'bottom',
                'text-margin-y': 6,
                'text-outline-color': '#09090b',
                'text-outline-width': 2,
                width: 38,
                height: 38,
                'border-width': 2,
                'border-color': '#ffffff',
              },
            },
            {
              selector: 'edge',
              style: {
                width: 2.2,
                'line-color': 'data(lineColor)',
                'target-arrow-color': 'data(lineColor)',
                'target-arrow-shape': 'triangle',
                'curve-style': 'bezier',
                label: 'data(label)',
                color: '#d4d4d8',
                'font-size': 10,
                'font-family': 'Be Vietnam Pro, sans-serif',
                'text-background-color': '#09090b',
                'text-background-opacity': 0.85,
                'text-background-padding': 2,
              },
            },
          ],
          layout: {
            name: layoutName || 'cose',
            padding: 28,
            animate: false,
          },
        });

        cy.on('tap', 'node', (evt) => {
          const d = evt.target.data();
          if (typeof onSelectNode === 'function') onSelectNode(d);
        });
        try {
          cy.resize();
          cy.fit(undefined, 24);
        } catch (_eFit) {}
        this._cyInstance = cy;
        return { ok: true, engine: 'cytoscape', nodeCount: nodes.length, edgeCount: edges.length };
      }

      // Chế độ danh sách nhân vật gọn nhẹ khi chưa bật đồ thị kéo thả
      containerEl.innerHTML = `
        <div class="p-3.5 space-y-3 text-xs h-full overflow-y-auto">
          <div class="p-2.5 rounded-xl bg-amber-950/35 border border-amber-500/40 text-amber-200">
            Đang hiển thị dạng thẻ danh sách gọn nhẹ. Bạn có thể bấm <b>⚡ Dựng mạng quan hệ</b> để xem sơ đồ nối dây trực quan hơn.
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${nodes
              .map(
                (n) => `
              <div class="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-0.5">
                <div class="font-bold text-white">${escHtml(n.label)}</div>
                <div class="text-[11px] text-cyan-300">${escHtml(n.faction || 'Trung lập')}${n.role ? ' · ' + escHtml(n.role) : ''}</div>
              </div>`
              )
              .join('')}
          </div>
          <div class="space-y-1">
            <div class="font-bold text-zinc-300">Liên kết quan hệ (${edges.length}):</div>
            ${edges
              .map((e) => {
                const sLabel = nodes.find((n) => n.id === e.source)?.label || e.source;
                const tLabel = nodes.find((n) => n.id === e.target)?.label || e.target;
                return `<div class="px-2.5 py-1.5 rounded-lg bg-zinc-900/90 border border-zinc-800 text-[11px] text-zinc-200"><b>${escHtml(sLabel)}</b> → <span class="text-emerald-300">${escHtml(e.label)}</span> → <b>${escHtml(tLabel)}</b></div>`;
              })
              .join('')}
          </div>
        </div>
      `;
      NS.i18n?.translateElement?.(containerEl);
      return { ok: true, engine: 'fallback-list', nodeCount: nodes.length, edgeCount: edges.length };
    }

    // ------------------------------------------------------------------------
    // 4. GIAO DIỆN STUDIO BIÊN DỊCH BIỂU ĐỒ (MERMAID + CYTOSCAPE)
    // ------------------------------------------------------------------------
    openStudio(options = {}) {
      const { tab = 'mermaid', sourceText = '', autoScanTab3 = false } = options;
      document.getElementById('modal-noir-oss-diagram-studio')?.remove();

      const rawSeed = sourceText || (autoScanTab3 ? this.collectTab3OutputText() : '');
      const extracted = this.extractDiagramsFromText(rawSeed);
      const initialMermaid =
        extracted.mermaidBlocks[0]?.code || DEFAULT_MERMAID_SAMPLE;
      const initialGraph =
        extracted.jsonGraphs[0] || this.buildGraphFromStoryBible();

      const hub = getHub();
      const mermaidInstalled = !!(globalScope.mermaid || hub?.isInstalled('mermaid'));
      const cyInstalled = !!(typeof globalScope.cytoscape === 'function' || hub?.isInstalled('cytoscape'));

      const modal = document.createElement('div');
      modal.id = 'modal-noir-oss-diagram-studio';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('data-at-id', 'modal-oss-diagram-studio');
      modal.className =
        'fixed inset-0 z-[2147483612] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 text-zinc-100';
      modal.style.cssText =
        'position:fixed;inset:0;width:100%;max-width:100vw;height:100dvh;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';

      modal.innerHTML = `
        <div class="w-full max-w-5xl max-h-[94dvh] rounded-2xl border border-cyan-500/55 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden min-w-0">
          <!-- Header ghim nút Đóng -->
          <div class="px-3.5 sm:px-4 py-3 border-b border-zinc-800 bg-zinc-900 flex items-center justify-between gap-2 shrink-0 min-w-0">
            <div class="min-w-0">
              <h3 class="text-sm sm:text-base font-bold text-cyan-300 truncate">🎨 Studio Vẽ Sơ Đồ &amp; Mạng Nhân Vật</h3>
              <p class="text-[11px] text-zinc-400 truncate">Tự đọc phần tóm tắt từ AI để vẽ sơ đồ cốt truyện, kéo thả mạng nhân vật &amp; lưu ảnh sắc nét</p>
            </div>
            <button type="button" id="btn-oss-diag-close" data-at-expect="closes:#modal-noir-oss-diagram-studio" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shrink-0 cursor-pointer">✕ Đóng</button>
          </div>

          <!-- Thanh Tab cuộn ngang mượt Mobile -->
          <div class="px-3 py-2 border-b border-zinc-800 bg-zinc-900/75 shrink-0 min-w-0 overflow-hidden">
            <div class="noir-m-scroll-x w-full max-w-full min-w-0 flex items-center gap-1.5">
              <button type="button" data-diag-tab="mermaid" class="px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer">🔀 Sơ đồ diễn biến</button>
              <button type="button" data-diag-tab="cytoscape" class="px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer">🕸️ Mạng nhân vật</button>
              <button type="button" id="btn-diag-scan-tab3" class="px-3 py-2 min-h-[38px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-emerald-300 text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer">🔎 Quét từ Tab 3</button>
              <button type="button" id="btn-diag-open-prompt-builder" class="px-3 py-2 min-h-[38px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-amber-300 text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer">📐 Mẫu câu lệnh sơ đồ</button>
            </div>
          </div>

          <!-- Nội dung chính -->
          <div class="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 space-y-3 text-xs min-w-0">
            <!-- PANEL 1: SƠ ĐỒ DIỄN BIẾN -->
            <div data-diag-panel="mermaid" class="space-y-3 min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <button type="button" id="btn-mermaid-compile" class="px-3.5 py-2 min-h-[40px] rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold shrink-0 whitespace-nowrap cursor-pointer">⚡ Vẽ sơ đồ</button>
                <button type="button" id="btn-mermaid-export-png" class="px-3.5 py-2 min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shrink-0 whitespace-nowrap cursor-pointer">🖼️ Lưu ảnh PNG</button>
                <details class="inline-block">
                  <summary class="list-none cursor-pointer select-none inline-flex items-center px-3 py-2 min-h-[40px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 font-bold text-xs">⚙️ Tùy chọn thêm ▾</summary>
                  <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <button type="button" id="btn-mermaid-export-svg" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shrink-0 whitespace-nowrap cursor-pointer">⬇️ Tải ảnh nét cao (SVG)</button>
                    <button type="button" id="btn-mermaid-insert-out" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-cyan-200 font-bold shrink-0 whitespace-nowrap cursor-pointer">📥 Chèn vào Tab 3</button>
                    <button type="button" id="btn-mermaid-zoom-out" class="px-2.5 py-1.5 min-h-[38px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold shrink-0 cursor-pointer">➖</button>
                    <button type="button" id="btn-mermaid-zoom-reset" class="px-2.5 py-1.5 min-h-[38px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold shrink-0 cursor-pointer">100%</button>
                    <button type="button" id="btn-mermaid-zoom-in" class="px-2.5 py-1.5 min-h-[38px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold shrink-0 cursor-pointer">➕</button>
                  </div>
                </details>
              </div>

              <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 min-w-0">
                <div class="lg:col-span-5 space-y-1.5 min-w-0">
                  <div class="flex items-center justify-between gap-2">
                    <label class="font-bold text-zinc-300">📝 Nội dung sơ đồ (dán cả bài AI trả về cũng tự lọc):</label>
                  </div>
                  <textarea id="ta-oss-mermaid-code" rows="12" class="w-full p-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-cyan-100 font-monoCode text-[11.5px] leading-relaxed focus:outline-none focus:border-cyan-400">${escHtml(initialMermaid)}</textarea>
                  <div id="oss-mermaid-status" class="text-[11px] text-zinc-400"></div>
                </div>
                <div class="lg:col-span-7 flex flex-col min-w-0" id="oss-mermaid-panel-shell">
                  <div class="flex flex-wrap items-center justify-between gap-1.5 mb-1.5 min-w-0">
                    <div class="font-bold text-emerald-300 text-xs">🖼️ Khung Hiển Thị Sơ Đồ:</div>
                    <div class="noir-m-scroll-x flex flex-nowrap items-center gap-1 overflow-x-auto max-w-full min-w-0">
                      <button type="button" id="btn-mermaid-stage-zin" data-at-id="oss-mermaid-stage-zin" class="shrink-0 whitespace-nowrap px-2.5 py-1.5 min-h-[36px] rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[11px] font-bold cursor-pointer">+ Phóng to</button>
                      <button type="button" id="btn-mermaid-stage-zout" data-at-id="oss-mermaid-stage-zout" class="shrink-0 whitespace-nowrap px-2.5 py-1.5 min-h-[36px] rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[11px] font-bold cursor-pointer">- Thu nhỏ</button>
                      <button type="button" id="btn-mermaid-stage-fit" data-at-id="oss-mermaid-stage-fit" class="shrink-0 whitespace-nowrap px-2.5 py-1.5 min-h-[36px] rounded-lg bg-cyan-900/70 hover:bg-cyan-700 border border-cyan-500/40 text-cyan-200 text-[11px] font-bold cursor-pointer">Vừa khung</button>
                      <button type="button" id="btn-mermaid-stage-fs" data-at-id="oss-mermaid-stage-fs" class="shrink-0 whitespace-nowrap px-2.5 py-1.5 min-h-[36px] rounded-lg bg-indigo-900/70 hover:bg-indigo-700 border border-indigo-500/40 text-indigo-200 text-[11px] font-bold cursor-pointer">Toàn màn hình</button>
                    </div>
                  </div>
                  <div id="oss-mermaid-stage-wrap" class="flex-1 min-h-[260px] max-h-[56vh] w-full max-w-full overflow-auto overscroll-contain rounded-2xl border border-zinc-800 bg-zinc-900/95 p-2 sm:p-3 block" style="-webkit-overflow-scrolling:touch;">
                    <div id="oss-mermaid-stage" class="w-full min-w-0"></div>
                  </div>
                </div>
              </div>
            </div>

            <!-- PANEL 2: MẠNG NHÂN VẬT -->
            <div data-diag-panel="cytoscape" class="hidden space-y-3 min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <button type="button" id="btn-cy-sync-bible" class="px-3 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shrink-0 whitespace-nowrap cursor-pointer">🏛️ Lấy từ Story Bible</button>
                <button type="button" id="btn-cy-render" class="px-3 py-2 min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shrink-0 whitespace-nowrap cursor-pointer">⚡ Dựng mạng quan hệ</button>
                <select id="select-cy-layout" class="px-2.5 py-2 min-h-[40px] rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100 text-xs font-bold shrink-0">
                  <option value="cose">Kiểu sắp xếp: Tự nhiên</option>
                  <option value="circle">Kiểu sắp xếp: Vòng tròn</option>
                  <option value="breadthfirst">Kiểu sắp xếp: Cây phân nhánh</option>
                  <option value="grid">Kiểu sắp xếp: Lưới đều</option>
                </select>
                <button type="button" id="btn-cy-export-png" class="px-3 py-2 min-h-[40px] rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold shrink-0 whitespace-nowrap cursor-pointer">🖼️ Lưu ảnh mạng PNG</button>
              </div>

              <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 min-w-0">
                <div class="lg:col-span-5 space-y-1.5 min-w-0">
                  <label class="font-bold text-zinc-300">📦 Danh sách Nhân vật – Phe phái – Quan hệ:</label>
                  <textarea id="ta-oss-cy-json" rows="12" class="w-full p-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-emerald-100 font-monoCode text-[11px] leading-relaxed focus:outline-none focus:border-indigo-400">${escHtml(JSON.stringify({ nodes: initialGraph.nodes, edges: initialGraph.edges }, null, 2))}</textarea>
                  <div id="oss-cy-node-inspector" class="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300">Bấm vào từng nút nhân vật trên bản đồ để xem vai trò &amp; phe phái.</div>
                </div>
                <div class="lg:col-span-7 flex flex-col min-w-0" id="oss-cy-panel-shell">
                  <div class="flex flex-wrap items-center justify-between gap-1.5 mb-1.5 min-w-0">
                    <div id="oss-cy-status" class="font-bold text-indigo-300 text-xs truncate">🕸️ Bản đồ Mạng Quan Hệ Nhân Vật (kéo thả &amp; thu phóng):</div>
                    <div class="noir-m-scroll-x flex flex-nowrap items-center gap-1 overflow-x-auto max-w-full min-w-0">
                      <button type="button" id="btn-cy-stage-zin" class="shrink-0 whitespace-nowrap px-2.5 py-1.5 min-h-[36px] rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[11px] font-bold cursor-pointer">+ Phóng to</button>
                      <button type="button" id="btn-cy-stage-zout" class="shrink-0 whitespace-nowrap px-2.5 py-1.5 min-h-[36px] rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[11px] font-bold cursor-pointer">- Thu nhỏ</button>
                      <button type="button" id="btn-cy-stage-fit" class="shrink-0 whitespace-nowrap px-2.5 py-1.5 min-h-[36px] rounded-lg bg-cyan-900/70 hover:bg-cyan-700 border border-cyan-500/40 text-cyan-200 text-[11px] font-bold cursor-pointer">Vừa khung</button>
                      <button type="button" id="btn-cy-stage-fs" class="shrink-0 whitespace-nowrap px-2.5 py-1.5 min-h-[36px] rounded-lg bg-indigo-900/70 hover:bg-indigo-700 border border-indigo-500/40 text-indigo-200 text-[11px] font-bold cursor-pointer">Toàn màn hình</button>
                    </div>
                  </div>
                  <div id="oss-cy-canvas" class="w-full max-w-full min-w-0 min-h-[300px] h-[52vh] rounded-2xl border border-indigo-500/40 bg-zinc-950 overflow-hidden"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(modal);
      NS.i18n?.translateElement?.(modal);

      let mermaidPz = null;
      const close = () => {
        try {
          mermaidPz?.destroy?.();
        } catch (_ePz) {}
        mermaidPz = null;
        if (this._cyInstance) {
          try {
            this._cyInstance.destroy();
          } catch (_e) {}
          this._cyInstance = null;
        }
        modal.remove();
      };
      modal.querySelector('#btn-oss-diag-close')?.addEventListener('click', close);
      modal.addEventListener('click', (e) => {
        if (e.target === modal) close();
      });

      const switchTab = (tabId) => {
        modal.querySelectorAll('[data-diag-tab]').forEach((btn) => {
          const active = btn.getAttribute('data-diag-tab') === tabId;
          btn.className = active
            ? 'px-3 py-2 min-h-[36px] rounded-xl bg-cyan-600 text-white text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer shadow'
            : 'px-3 py-2 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer';
        });
        modal.querySelectorAll('[data-diag-panel]').forEach((panel) => {
          panel.classList.toggle('hidden', panel.getAttribute('data-diag-panel') !== tabId);
        });
        if (tabId === 'cytoscape') {
          setTimeout(() => runCytoscapeRender(false), 60);
        }
      };

      modal.querySelectorAll('[data-diag-tab]').forEach((btn) => {
        btn.addEventListener('click', () => switchTab(btn.getAttribute('data-diag-tab')));
      });

      // --- Mermaid handlers ---
      const stageEl = modal.querySelector('#oss-mermaid-stage');
      const stageWrapEl = modal.querySelector('#oss-mermaid-stage-wrap');
      const mermaidShellEl = modal.querySelector('#oss-mermaid-panel-shell');
      const statusEl = modal.querySelector('#oss-mermaid-status');
      this._zoom = 1;
      let mermaidFsActive = false;

      const applyZoom = () => {
        const z = Math.max(0.5, Math.min(2.8, Number(this._zoom) || 1));
        this._zoom = z;
        const pct = `${Math.round(z * 100)}%`;
        const isFit = Math.abs(z - 1) < 0.01;
        // Chỉ co giãn stageEl theo % zoom, giữ svgEl luôn lấp đúng 100% stageEl để tránh nhân bình phương (z^2)
        if (stageEl) {
          stageEl.style.transform = '';
          stageEl.style.width = isFit ? '100%' : pct;
          stageEl.style.minWidth = isFit ? '' : pct;
        }
        const svgEl = stageEl?.querySelector('svg');
        if (svgEl) {
          svgEl.setAttribute('preserveAspectRatio', 'xMidYMid meet');
          svgEl.style.width = '100%';
          svgEl.style.minWidth = '';
          svgEl.style.maxWidth = '100%';
          svgEl.style.height = 'auto';
          svgEl.style.display = 'block';
        }
        const resetBtn = modal.querySelector('#btn-mermaid-zoom-reset');
        if (resetBtn) resetBtn.textContent = pct;
      };

      const toggleMermaidFullscreen = () => {
        if (!mermaidShellEl || !stageWrapEl) return;
        mermaidFsActive = !mermaidFsActive;
        const fsBtn = modal.querySelector('#btn-mermaid-stage-fs');
        const tLabel = (s) => (typeof NS.i18n?.t === 'function' ? NS.i18n.t(s) : s);
        if (mermaidFsActive) {
          mermaidShellEl.className = 'fixed inset-0 z-[2147483644] bg-zinc-950 p-3 sm:p-4 flex flex-col min-w-0';
          stageWrapEl.classList.remove('max-h-[56vh]');
          stageWrapEl.classList.add('h-full', 'max-h-none');
          if (fsBtn) fsBtn.textContent = tLabel('✕ Thu lại');
        } else {
          mermaidShellEl.className = 'lg:col-span-7 flex flex-col min-w-0';
          stageWrapEl.classList.add('max-h-[56vh]');
          stageWrapEl.classList.remove('h-full', 'max-h-none');
          if (fsBtn) fsBtn.textContent = tLabel('Toàn màn hình');
        }
      };

      const runMermaidCompile = async () => {
        const raw = modal.querySelector('#ta-oss-mermaid-code')?.value || '';
        const ext = this.extractDiagramsFromText(raw);
        const codeToRun = ext.mermaidBlocks[0]?.code || raw;
        const res = await this.compileMermaidCode(codeToRun);
        if (res.ok && stageEl) {
          stageEl.innerHTML = this.normalizeDiagramSvg(res.svg, { fitMode: Math.abs(this._zoom - 1) < 0.01, zoom: this._zoom });
          if (statusEl) {
            statusEl.textContent = `✅ Đã vẽ xong sơ đồ (${res.diagramType})`;
          }
        } else if (stageEl) {
          stageEl.innerHTML = res.fallbackSvg
            ? this.normalizeDiagramSvg(res.fallbackSvg, { fitMode: Math.abs(this._zoom - 1) < 0.01, zoom: this._zoom })
            : `<div class="text-rose-300 p-3">${escHtml(res.error)}</div>`;
          if (statusEl) statusEl.textContent = `Cảnh báo cú pháp: ${res.error}`;
        }
        applyZoom();
      };

      const doZoomOut = () => {
        this._zoom = Math.max(0.5, Number((this._zoom - 0.2).toFixed(2)));
        applyZoom();
      };
      const doZoomIn = () => {
        this._zoom = Math.min(2.8, Number((this._zoom + 0.2).toFixed(2)));
        applyZoom();
      };
      if (stageEl && NS.ossEnhancements?.attachPanzoom) {
        mermaidPz = NS.ossEnhancements.attachPanzoom(stageEl, {
          wheelContainer: stageWrapEl || stageEl.parentElement,
          minScale: 0.5,
          maxScale: 4,
          requireCtrlForWheel: false,
        });
      }

      const doZoomFit = () => {
        this._zoom = 1;
        mermaidPz?.reset?.();
        applyZoom();
        if (stageWrapEl) {
          stageWrapEl.scrollLeft = 0;
          stageWrapEl.scrollTop = 0;
        }
      };

      modal.querySelector('#btn-mermaid-compile')?.addEventListener('click', runMermaidCompile);
      modal.querySelector('#btn-mermaid-install')?.addEventListener('click', async () => {
        const ok = await this.ensureMermaidLoaded(true);
        if (ok) runMermaidCompile();
      });
      modal.querySelector('#btn-mermaid-zoom-out')?.addEventListener('click', doZoomOut);
      modal.querySelector('#btn-mermaid-zoom-in')?.addEventListener('click', doZoomIn);
      modal.querySelector('#btn-mermaid-zoom-reset')?.addEventListener('click', doZoomFit);
      modal.querySelector('#btn-mermaid-stage-zout')?.addEventListener('click', doZoomOut);
      modal.querySelector('#btn-mermaid-stage-zin')?.addEventListener('click', doZoomIn);
      modal.querySelector('#btn-mermaid-stage-fit')?.addEventListener('click', doZoomFit);
      modal.querySelector('#btn-mermaid-stage-fs')?.addEventListener('click', toggleMermaidFullscreen);
      modal.querySelector('#btn-mermaid-export-svg')?.addEventListener('click', () => {
        if (!this._lastRenderedSvg) return;
        downloadBlob(new Blob([this._lastRenderedSvg], { type: 'image/svg+xml;charset=utf-8' }), 'noir-diagram.svg');
        showToast('Đã tải tệp sơ đồ SVG!', 'success');
      });
      modal.querySelector('#btn-mermaid-export-png')?.addEventListener('click', () => {
        this.exportSvgToPng(this._lastRenderedSvg, 'noir-diagram-hd.png');
      });
      modal.querySelector('#btn-mermaid-insert-out')?.addEventListener('click', () => {
        const raw = String(modal.querySelector('#ta-oss-mermaid-code')?.value || '').trim();
        if (!raw) return;
        const block = raw.includes('```mermaid') ? raw : '```mermaid\n' + raw + '\n```';
        const ta = document.getElementById('s20-quad-output-textarea');
        const rich = document.getElementById('tab3-rich-output-editor');
        if (ta) {
          ta.value = ta.value ? `${ta.value}\n\n${block}` : block;
          ta.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (rich) {
          rich.innerText = rich.innerText ? `${rich.innerText}\n\n${block}` : block;
          rich.dispatchEvent(new Event('input', { bubbles: true }));
        }
        showToast('Đã chèn khối sơ đồ Markdown/Mermaid vào Đầu ra Tab 3!', 'success');
      });

      // --- Cytoscape handlers ---
      const runCytoscapeRender = async (promptUpgrade = false) => {
        if (promptUpgrade || hub?.isInstalled('cytoscape')) {
          await this.ensureCytoscapeLoaded(promptUpgrade);
        }
        const jsonTa = modal.querySelector('#ta-oss-cy-json');
        const canvasEl = modal.querySelector('#oss-cy-canvas');
        const statusCy = modal.querySelector('#oss-cy-status');
        const inspector = modal.querySelector('#oss-cy-node-inspector');
        const layout = modal.querySelector('#select-cy-layout')?.value || 'cose';

        let graphData;
        try {
          const parsed = JSON.parse(jsonTa?.value || '{}');
          graphData = this.normalizeGraphPayload(parsed) || this.buildGraphFromStoryBible();
        } catch (_e) {
          const ext = this.extractDiagramsFromText(jsonTa?.value || '');
          graphData = ext.jsonGraphs[0] || this.buildGraphFromStoryBible();
        }

        const res = this.renderCytoscapeGraph(canvasEl, graphData, layout, (nodeData) => {
          if (inspector && nodeData) {
            inspector.innerHTML = `<b class="text-white">${escHtml(nodeData.label)}</b> · <span class="text-cyan-300">${escHtml(nodeData.faction || 'Trung lập')}</span> · ${escHtml(nodeData.role || 'Nhân vật')}${nodeData.status ? ' (' + escHtml(nodeData.status) + ')' : ''}`;
          }
        });
        if (statusCy) {
          statusCy.textContent = `🕸️ Mạng Quan Hệ (${res.nodeCount} nhân vật · ${res.edgeCount} liên kết · Động cơ: ${res.engine})`;
        }
      };

      modal.querySelector('#btn-cy-sync-bible')?.addEventListener('click', () => {
        const g = this.buildGraphFromStoryBible();
        const ta = modal.querySelector('#ta-oss-cy-json');
        if (ta) ta.value = JSON.stringify({ nodes: g.nodes, edges: g.edges }, null, 2);
        runCytoscapeRender(false);
        showToast('Đã đồng bộ nhân vật & quan hệ từ Story Bible!', 'success');
      });
      modal.querySelector('#btn-cy-render')?.addEventListener('click', () => runCytoscapeRender(false));
      modal.querySelector('#select-cy-layout')?.addEventListener('change', () => runCytoscapeRender(false));
      modal.querySelector('#btn-cy-install')?.addEventListener('click', () => runCytoscapeRender(true));
      let cyFsActive = false;
      modal.querySelector('#btn-cy-stage-zin')?.addEventListener('click', () => {
        if (this._cyInstance) {
          this._cyInstance.zoom({ level: Math.min(3.5, this._cyInstance.zoom() * 1.2), renderedPosition: { x: (this._cyInstance.width() || 300) / 2, y: (this._cyInstance.height() || 240) / 2 } });
        }
      });
      modal.querySelector('#btn-cy-stage-zout')?.addEventListener('click', () => {
        if (this._cyInstance) {
          this._cyInstance.zoom({ level: Math.max(0.3, this._cyInstance.zoom() * 0.8), renderedPosition: { x: (this._cyInstance.width() || 300) / 2, y: (this._cyInstance.height() || 240) / 2 } });
        }
      });
      modal.querySelector('#btn-cy-stage-fit')?.addEventListener('click', () => {
        if (this._cyInstance) {
          this._cyInstance.resize();
          this._cyInstance.fit(undefined, 24);
        }
      });
      modal.querySelector('#btn-cy-stage-fs')?.addEventListener('click', () => {
        const shell = modal.querySelector('#oss-cy-panel-shell');
        const cv = modal.querySelector('#oss-cy-canvas');
        const fsBtn = modal.querySelector('#btn-cy-stage-fs');
        const tLabel = (s) => (typeof NS.i18n?.t === 'function' ? NS.i18n.t(s) : s);
        if (!shell || !cv) return;
        cyFsActive = !cyFsActive;
        if (cyFsActive) {
          shell.className = 'fixed inset-0 z-[2147483644] bg-zinc-950 p-3 sm:p-4 flex flex-col min-w-0';
          cv.classList.remove('h-[52vh]');
          cv.classList.add('flex-1', 'h-full');
          if (fsBtn) fsBtn.textContent = tLabel('✕ Thu lại');
        } else {
          shell.className = 'lg:col-span-7 flex flex-col min-w-0';
          cv.classList.add('h-[52vh]');
          cv.classList.remove('flex-1', 'h-full');
          if (fsBtn) fsBtn.textContent = tLabel('Toàn màn hình');
        }
        setTimeout(() => {
          if (this._cyInstance) {
            this._cyInstance.resize();
            this._cyInstance.fit(undefined, 24);
          }
        }, 60);
      });
      modal.querySelector('#btn-cy-export-png')?.addEventListener('click', () => {
        if (this._cyInstance && typeof this._cyInstance.png === 'function') {
          const dataUrl = this._cyInstance.png({ full: true, scale: 2, bg: '#09090b' });
          const a = document.createElement('a');
          a.href = dataUrl;
          a.download = 'noir-character-network-hd.png';
          document.body.appendChild(a);
          a.click();
          a.remove();
          showToast('Đã xuất ảnh PNG mạng quan hệ nhân vật!', 'success');
        } else {
          showToast('Hãy tải gói hỗ trợ dựng mạng nhân vật để xuất ảnh PNG.', 'warning');
          runCytoscapeRender(true);
        }
      });

      // --- Shared toolbar buttons ---
      modal.querySelector('#btn-diag-scan-tab3')?.addEventListener('click', () => {
        const txt = this.collectTab3OutputText();
        const ext = this.extractDiagramsFromText(txt);
        if (ext.mermaidBlocks.length > 0) {
          const ta = modal.querySelector('#ta-oss-mermaid-code');
          if (ta) ta.value = ext.mermaidBlocks[0].code;
          switchTab('mermaid');
          runMermaidCompile();
          showToast(`Đã tìm thấy ${ext.mermaidBlocks.length} khối Mermaid trong Đầu ra AI Tab 3!`, 'success');
        } else if (ext.jsonGraphs.length > 0) {
          const ta = modal.querySelector('#ta-oss-cy-json');
          if (ta) ta.value = JSON.stringify(ext.jsonGraphs[0], null, 2);
          switchTab('cytoscape');
          runCytoscapeRender(false);
          showToast('Đã trích xuất JSON mạng quan hệ từ Đầu ra AI Tab 3!', 'success');
        } else {
          showToast('Chưa thấy khối ```mermaid hoặc JSON Graph trong Đầu ra Tab 3. Bạn có thể bấm "📐 Tạo Prompt Vẽ Biểu Đồ".', 'info');
        }
      });

      modal.querySelector('#btn-diag-open-prompt-builder')?.addEventListener('click', () => {
        close();
        NS.ossWriting?.openPromptAssistantModal?.('diagram_prompt');
      });

      switchTab(tab);
      runMermaidCompile();
      return modal;
    }
  }

  const compiler = new NoirOssDiagramCompiler();
  NS.ossDiagramCompiler = compiler;
  globalScope.NoirOssDiagramCompiler = compiler;
})(typeof window !== 'undefined' ? window : globalThis);
