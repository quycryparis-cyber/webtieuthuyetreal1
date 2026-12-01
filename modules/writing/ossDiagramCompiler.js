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
          featureName: 'Biên dịch Biểu đồ Mermaid.js (Flowchart, Timeline, Mindmap, State)',
          libIds: ['mermaid'],
          benefit:
            'Cài Mermaid.js (MIT, miễn phí trọn đời) để tự động biên dịch mã Markdown/Mermaid từ AI thành sơ đồ cốt truyện, timeline, mindmap sắc nét và xuất SVG/PNG HD.',
        });
        if (res && res.status === 'installed') {
          return this.ensureMermaidLoaded(false);
        }
      }
      return false;
    }

    buildFallbackMermaidPreviewSvg(code) {
      const lines = String(code || '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('%%') && !/^(subgraph|end)\b/i.test(l));
      const diagType = detectMermaidDiagramType(code);
      const items = lines.slice(1, 9);
      const height = Math.max(220, 88 + items.length * 46);
      const nodesSvg = items
        .map((line, i) => {
          const y = 66 + i * 44;
          const clean = escHtml(line.replace(/["[\]{}()]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 68));
          const arrow =
            i < items.length - 1
              ? `<line x1="340" y1="${y + 30}" x2="340" y2="${y + 44}" stroke="#38bdf8" stroke-width="2" />`
              : '';
          return `
            <rect x="40" y="${y}" width="600" height="30" rx="8" fill="#18181b" stroke="#06b6d4" stroke-width="1.4" />
            <text x="56" y="${y + 19}" fill="#e4e4e7" font-size="12" font-family="Be Vietnam Pro, sans-serif">${clean}</text>
            ${arrow}
          `;
        })
        .join('');

      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 ${height}" width="680" height="${height}">
        <rect width="100%" height="100%" rx="14" fill="#09090b" />
        <text x="40" y="34" fill="#67e8f9" font-size="15" font-weight="700" font-family="Be Vietnam Pro, sans-serif">Bản xem trước cấu trúc (${escHtml(diagType)}) — Cài Mermaid.js để vẽ đồ họa đầy đủ</text>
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
          const svg = typeof out === 'string' ? out : out?.svg || '';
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
      const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      try {
        const img = await new Promise((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = reject;
          el.src = url;
        });
        const scale = 2;
        const w = Math.max(640, img.naturalWidth || 960);
        const h = Math.max(360, img.naturalHeight || 540);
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
          featureName: 'Bản đồ Mạng Quan Hệ Nhân Vật kéo thả (Cytoscape.js)',
          libIds: ['cytoscape'],
          benefit:
            'Cài Cytoscape.js (~380 KB, MIT) để dựng bản đồ mạng nhân vật – phe phái tương tác kéo thả, đổi bố cục tự động và xuất ảnh PNG HD trực tiếp từ Story Bible.',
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
        this._cyInstance = cy;
        return { ok: true, engine: 'cytoscape', nodeCount: nodes.length, edgeCount: edges.length };
      }

      // Fallback hiển thị thẻ mạng quan hệ sạch sẽ khi chưa tải Cytoscape.js
      containerEl.innerHTML = `
        <div class="p-3.5 space-y-3 text-xs h-full overflow-y-auto">
          <div class="p-2.5 rounded-xl bg-amber-950/35 border border-amber-500/40 text-amber-200">
            Chế độ xem danh sách nhẹ (chưa tải Cytoscape.js). Bấm nút <b>⬇️ Cài Cytoscape.js</b> ở thanh trên để kéo thả mạng nhân vật tương tác 60FPS!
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
              <h3 class="text-sm sm:text-base font-bold text-cyan-300 truncate">🎨 Studio Quét &amp; Biên Dịch Biểu Đồ OSS (Mermaid.js + Cytoscape.js)</h3>
              <p class="text-[11px] text-zinc-400 truncate">Tự quét Markdown/Mermaid &amp; JSON từ đầu ra AI · Xuất SVG/PNG HD · Kéo thả mạng nhân vật</p>
            </div>
            <button type="button" id="btn-oss-diag-close" data-at-expect="closes:#modal-noir-oss-diagram-studio" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shrink-0 cursor-pointer">✕ Đóng</button>
          </div>

          <!-- Thanh Tab cuộn ngang mượt Mobile -->
          <div class="px-3 py-2 border-b border-zinc-800 bg-zinc-900/75 shrink-0 min-w-0 overflow-hidden">
            <div class="noir-m-scroll-x w-full max-w-full min-w-0 flex items-center gap-1.5">
              <button type="button" data-diag-tab="mermaid" class="px-3 py-2 min-h-[36px] rounded-xl text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer">🔀 Sơ đồ Mermaid (${mermaidInstalled ? 'OSS' : 'Xem trước'})</button>
              <button type="button" data-diag-tab="cytoscape" class="px-3 py-2 min-h-[36px] rounded-xl text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer">🕸️ Mạng Nhân Vật Cytoscape (${cyInstalled ? 'OSS' : 'Xem trước'})</button>
              <button type="button" id="btn-diag-scan-tab3" class="px-3 py-2 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-emerald-300 text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer">🔎 Quét từ Đầu ra AI Tab 3</button>
              <button type="button" id="btn-diag-open-prompt-builder" class="px-3 py-2 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-amber-300 text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer">📐 Tạo Prompt Vẽ Biểu Đồ</button>
            </div>
          </div>

          <!-- Nội dung chính -->
          <div class="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 space-y-3 text-xs min-w-0">
            <!-- PANEL 1: MERMAID -->
            <div data-diag-panel="mermaid" class="space-y-3 min-w-0">
              <div class="noir-m-scroll-x w-full max-w-full min-w-0 flex items-center gap-1.5">
                <button type="button" id="btn-mermaid-compile" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold shrink-0 whitespace-nowrap cursor-pointer">⚡ Biên dịch Sơ đồ</button>
                <button type="button" id="btn-mermaid-install" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-amber-300 font-bold shrink-0 whitespace-nowrap cursor-pointer">${mermaidInstalled ? '✅ Mermaid.js sẵn sàng' : '⬇️ Cài Mermaid.js (2.6 MB)'}</button>
                <button type="button" id="btn-mermaid-zoom-out" class="px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold shrink-0 cursor-pointer">➖</button>
                <button type="button" id="btn-mermaid-zoom-reset" class="px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold shrink-0 cursor-pointer">100%</button>
                <button type="button" id="btn-mermaid-zoom-in" class="px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold shrink-0 cursor-pointer">➕</button>
                <button type="button" id="btn-mermaid-export-svg" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shrink-0 whitespace-nowrap cursor-pointer">⬇️ Xuất SVG</button>
                <button type="button" id="btn-mermaid-export-png" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shrink-0 whitespace-nowrap cursor-pointer">🖼️ Xuất PNG HD</button>
                <button type="button" id="btn-mermaid-insert-out" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-cyan-200 font-bold shrink-0 whitespace-nowrap cursor-pointer">📥 Chèn mã vào Tab 3</button>
              </div>

              <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 min-w-0">
                <div class="lg:col-span-5 space-y-1.5 min-w-0">
                  <div class="flex items-center justify-between gap-2">
                    <label class="font-bold text-zinc-300">📝 Mã Markdown / Mermaid (dán cả bài AI trả về cũng tự lọc):</label>
                  </div>
                  <textarea id="ta-oss-mermaid-code" rows="12" class="w-full p-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-cyan-100 font-monoCode text-[11.5px] leading-relaxed focus:outline-none focus:border-cyan-400">${escHtml(initialMermaid)}</textarea>
                  <div id="oss-mermaid-status" class="text-[11px] text-zinc-400"></div>
                </div>
                <div class="lg:col-span-7 flex flex-col min-w-0">
                  <div class="font-bold text-emerald-300 mb-1.5">🖼️ Khung Hiển Thị Sơ Đồ:</div>
                  <div id="oss-mermaid-stage-wrap" class="flex-1 min-h-[280px] max-h-[56vh] overflow-auto rounded-2xl border border-zinc-800 bg-zinc-900/95 p-3 flex items-center justify-center">
                    <div id="oss-mermaid-stage" class="origin-top-left transition-transform"></div>
                  </div>
                </div>
              </div>
            </div>

            <!-- PANEL 2: CYTOSCAPE -->
            <div data-diag-panel="cytoscape" class="hidden space-y-3 min-w-0">
              <div class="noir-m-scroll-x w-full max-w-full min-w-0 flex items-center gap-1.5">
                <button type="button" id="btn-cy-sync-bible" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shrink-0 whitespace-nowrap cursor-pointer">🏛️ Nạp từ Story Bible</button>
                <button type="button" id="btn-cy-render" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shrink-0 whitespace-nowrap cursor-pointer">⚡ Dựng Mạng Quan Hệ</button>
                <button type="button" id="btn-cy-install" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-amber-300 font-bold shrink-0 whitespace-nowrap cursor-pointer">${cyInstalled ? '✅ Cytoscape.js sẵn sàng' : '⬇️ Cài Cytoscape.js (380 KB)'}</button>
                <select id="select-cy-layout" class="px-2.5 py-1.5 min-h-[36px] rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100 text-xs font-bold shrink-0">
                  <option value="cose">Bố cục: Cose (Tự nhiên)</option>
                  <option value="circle">Bố cục: Vòng tròn</option>
                  <option value="breadthfirst">Bố cục: Cây phân cấp</option>
                  <option value="grid">Bố cục: Lưới đều</option>
                </select>
                <button type="button" id="btn-cy-export-png" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold shrink-0 whitespace-nowrap cursor-pointer">🖼️ Xuất ảnh mạng PNG</button>
              </div>

              <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 min-w-0">
                <div class="lg:col-span-5 space-y-1.5 min-w-0">
                  <label class="font-bold text-zinc-300">📦 Dữ liệu JSON Nhân vật – Phe phái – Quan hệ:</label>
                  <textarea id="ta-oss-cy-json" rows="12" class="w-full p-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-emerald-100 font-monoCode text-[11px] leading-relaxed focus:outline-none focus:border-indigo-400">${escHtml(JSON.stringify({ nodes: initialGraph.nodes, edges: initialGraph.edges }, null, 2))}</textarea>
                  <div id="oss-cy-node-inspector" class="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300">Bấm vào từng nút nhân vật trên bản đồ để xem vai trò &amp; phe phái.</div>
                </div>
                <div class="lg:col-span-7 flex flex-col min-w-0">
                  <div id="oss-cy-status" class="font-bold text-indigo-300 mb-1.5">🕸️ Bản đồ Mạng Quan Hệ Nhân Vật (kéo thả &amp; thu phóng):</div>
                  <div id="oss-cy-canvas" class="w-full min-h-[320px] h-[52vh] rounded-2xl border border-indigo-500/40 bg-zinc-950 overflow-hidden"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(modal);
      NS.i18n?.translateElement?.(modal);

      const close = () => {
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
      const statusEl = modal.querySelector('#oss-mermaid-status');
      const applyZoom = () => {
        if (stageEl) stageEl.style.transform = `scale(${this._zoom})`;
        const resetBtn = modal.querySelector('#btn-mermaid-zoom-reset');
        if (resetBtn) resetBtn.textContent = `${Math.round(this._zoom * 100)}%`;
      };

      const runMermaidCompile = async () => {
        const raw = modal.querySelector('#ta-oss-mermaid-code')?.value || '';
        const ext = this.extractDiagramsFromText(raw);
        const codeToRun = ext.mermaidBlocks[0]?.code || raw;
        const res = await this.compileMermaidCode(codeToRun);
        if (res.ok && stageEl) {
          stageEl.innerHTML = res.svg;
          if (statusEl) {
            statusEl.textContent = `Đã biên dịch (${res.diagramType}) bằng động cơ: ${res.engine}`;
          }
        } else if (stageEl) {
          stageEl.innerHTML = res.fallbackSvg || `<div class="text-rose-300 p-3">${escHtml(res.error)}</div>`;
          if (statusEl) statusEl.textContent = `Cảnh báo cú pháp: ${res.error}`;
        }
        applyZoom();
      };

      modal.querySelector('#btn-mermaid-compile')?.addEventListener('click', runMermaidCompile);
      modal.querySelector('#btn-mermaid-install')?.addEventListener('click', async () => {
        const ok = await this.ensureMermaidLoaded(true);
        if (ok) runMermaidCompile();
      });
      modal.querySelector('#btn-mermaid-zoom-out')?.addEventListener('click', () => {
        this._zoom = Math.max(0.5, Number((this._zoom - 0.15).toFixed(2)));
        applyZoom();
      });
      modal.querySelector('#btn-mermaid-zoom-in')?.addEventListener('click', () => {
        this._zoom = Math.min(2.2, Number((this._zoom + 0.15).toFixed(2)));
        applyZoom();
      });
      modal.querySelector('#btn-mermaid-zoom-reset')?.addEventListener('click', () => {
        this._zoom = 1;
        applyZoom();
      });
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
          showToast('Hãy cài gói Cytoscape.js để xuất ảnh PNG mạng tương tác.', 'warning');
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
