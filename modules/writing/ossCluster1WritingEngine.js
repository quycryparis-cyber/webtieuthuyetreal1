/**
 * ============================================================================
 * ✍️ NOIR OSS CLUSTER 1 — VIẾT TIỂU THUYẾT, TÌM MỜ RAG, DIFF & TRỢ LÝ PROMPT
 * (modules/writing/ossCluster1WritingEngine.js)
 * ============================================================================
 * Tích hợp 4 lõi mã nguồn mở Cụm 1 qua window.NoirOssHub:
 * 1) diff-match-patch (Mod 10, 11): Diff từng ký tự/câu + Patch nén gọn 5–10x
 * 2) MiniSearch (Mod 07, 12): Tìm mờ tiếng Việt không dấu < 5ms + Gợi ý ngữ cảnh
 * 3) Marked + Turndown + DOMPurify (Mod 08, 17, 23): Markdown ⇄ HTML sạch chống XSS
 * 4) Trợ lý Tham vấn & Kiểm chuẩn Prompt + Khung Dàn Prompt Vẽ Biểu Đồ (Mod 14, 16, 17, 18)
 *    (Giữ nguyên 100% khung prompt sẵn có trong Mod 14 / Mod 16 / Mod 18)
 * ============================================================================
 */
(function initNoirOssCluster1WritingEngine(globalScope) {
  'use strict';

  const NS = (globalScope.NoirStudio = globalScope.NoirStudio || {});

  const DIAGRAM_PROMPT_PRESETS = Object.freeze({
    flowchart: {
      id: 'flowchart',
      label: '🔀 Sơ đồ Cốt truyện (Flowchart)',
      desc: 'Biểu diễn tuyến sự kiện, rẽ nhánh nhân quả và cao trào theo từng chương.',
      template: [
        '### YÊU CẦU XUẤT SƠ ĐỒ CỐT TRUYỆN CHUẨN MERMAID',
        'Hãy tổng hợp mạch sự kiện, nguyên nhân – hệ quả và các bước ngoặt chính từ ngữ cảnh bên dưới thành đúng 1 khối mã Markdown Mermaid dạng `flowchart TD`.',
        '- Quy tắc bắt buộc:',
        '  1. Bọc toàn bộ mã trong đúng cặp dấu ```mermaid ... ```.',
        '  2. Mọi nhãn nút tiếng Việt phải đặt trong ngoặc kép `["Nội dung ngắn gọn"]` để tránh lỗi cú pháp.',
        '  3. Dùng `subgraph` để chia theo Hồi / Chương và đánh dấu rõ nút Cao trào / Phục bút.',
        '  4. Sau khối ```mermaid, viết ngắn gọn 3 gạch đầu dòng kiểm tra mâu thuẫn logic thời gian.',
        '',
        '```mermaid',
        'flowchart TD',
        '  subgraph H1["Hồi 1: Khởi đầu & Biến cố"]',
        '    A["Chương 1: Sự kiện kích hoạt"] --> B{"Lựa chọn của nhân vật chính?"}',
        '    B -->|"Chấp nhận điều tra"| C["Phát hiện manh mối đầu tiên"]',
        '    B -->|"Trốn tránh"| D["Biến cố buộc phải nhập cuộc"]',
        '  end',
        '```',
      ].join('\n'),
    },
    timeline: {
      id: 'timeline',
      label: '⏳ Dòng thời gian (Timeline)',
      desc: 'Sắp xếp trình tự ngày giờ – sự kiện chống lệch mốc thời gian giữa các chương.',
      template: [
        '### YÊU CẦU XUẤT DÒNG THỜI GIAN CHUẨN MERMAID',
        'Hãy trích xuất toàn bộ mốc thời gian, sự kiện then chốt và nhân vật hiện diện theo trình tự thời gian vào đúng 1 khối ```mermaid dùng `timeline`.',
        '- Quy tắc bắt buộc:',
        '  1. Bọc trong ```mermaid ... ```.',
        '  2. Không dùng dấu hai chấm `:` thừa bên trong mô tả sự kiện.',
        '  3. Nhóm theo từng `section` (Quá khứ / Hiện tại / Cao trào) để dễ đối chiếu.',
        '',
        '```mermaid',
        'timeline',
        '  title Biên niên sử sự kiện chính',
        '  section Quá khứ',
        '    5 năm trước : Vụ mất tích bí ẩn tại bến cảng',
        '  section Hiện tại',
        '    Ngày 1 - Đêm mưa : Nhân vật chính nhận bức thư nặc danh',
        '    Ngày 2 - Sáng sớm : Đối chất nhân chứng đầu tiên',
        '```',
      ].join('\n'),
    },
    sequence: {
      id: 'sequence',
      label: '🎭 Trình tự Đối đầu / Giao tiếp (Sequence)',
      desc: 'Mô phỏng ai nói gì, biết gì, che giấu gì trong một cảnh đấu trí hoặc đối chất.',
      template: [
        '### YÊU CẦU XUẤT SƠ ĐỒ ĐỐI ĐẦU CHUẨN MERMAID',
        'Hãy vẽ diễn biến đấu trí, trao đổi thông tin và bí mật giữa các nhân vật trong cảnh này bằng đúng 1 khối ```mermaid dùng `sequenceDiagram`.',
        '- Quy tắc: ghi rõ mũi tên truyền tin thật (`->>`) và che giấu/nghi ngờ (`-->>`), kèm `Note over` cho thông tin mà nhân vật khác chưa biết.',
        '',
        '```mermaid',
        'sequenceDiagram',
        '  participant A as Nhân vật chính',
        '  participant B as Nghi phạm',
        '  participant C as Nhân chứng',
        '  A->>B: Đặt câu hỏi bẫy về khung giờ 21h',
        '  B-->>A: Trả lời quanh co, giấu chi tiết chìa khóa',
        '  Note over A,C: Chỉ C nhìn thấy B rời hiện trường lúc 20h50',
        '```',
      ].join('\n'),
    },
    mindmap: {
      id: 'mindmap',
      label: '🧠 Bản đồ Thế giới quan & Phục bút (Mindmap)',
      desc: 'Tổ chức thế lực, hệ thống sức mạnh, bối cảnh và mạng lưới phục bút.',
      template: [
        '### YÊU CẦU XUẤT MINDMAP THẾ GIỚI QUAN CHUẨN MERMAID',
        'Hãy hệ thống hóa thế giới quan, các phe phái, quy luật sức mạnh và chuỗi phục bút thành đúng 1 khối ```mermaid dùng `mindmap`.',
        '- Quy tắc: thụt đầu dòng đều 2 khoảng trắng cho từng tầng, nhãn ngắn gọn không chứa dấu ngoặc nhọn.',
        '',
        '```mermaid',
        'mindmap',
        '  root((Thế giới tiểu thuyết))',
        '    Phe phái',
        '      Hội Thủ Đèn',
        '      Nghị viện Bóng tối',
        '    Phục bút',
        '      Mảnh ngọc vỡ',
        '      Lời thề đêm trăng máu',
        '```',
      ].join('\n'),
    },
    state: {
      id: 'state',
      label: '⚡ Diễn biến Tâm lý / Trạng thái (State)',
      desc: 'Theo dõi vòng cung biến đổi tâm lý (Character Arc) của nhân vật qua các biến cố.',
      template: [
        '### YÊU CẦU XUẤT VÒNG CUNG TÂM LÝ CHUẨN MERMAID',
        'Hãy mô tả các giai đoạn chuyển biến tâm lý của nhân vật chính bằng đúng 1 khối ```mermaid dùng `stateDiagram-v2`.',
        '',
        '```mermaid',
        'stateDiagram-v2',
        '  [*] --> HoaiNghi: Biến cố đầu tiên',
        '  HoaiNghi --> QuyetTam: Tìm thấy manh mối thật',
        '  QuyetTam --> KhungHoang: Bị đồng minh phản bội',
        '  KhungHoang --> TruongThanh: Chấp nhận sự thật và phản công',
        '```',
      ].join('\n'),
    },
    json_graph: {
      id: 'json_graph',
      label: '🕸️ Mạng Quan Hệ Nhân Vật (JSON Graph → Cytoscape)',
      desc: 'Xuất JSON chuẩn để Cytoscape.js dựng bản đồ mạng nhân vật – phe phái tương tác kéo thả.',
      template: [
        '### YÊU CẦU XUẤT JSON MẠNG QUAN HỆ NHÂN VẬT CHUẨN CYTOSCAPE',
        'Hãy trích xuất toàn bộ nhân vật, phe phái và quan hệ giữa họ từ Story Bible / chương truyện dưới đây vào đúng 1 khối ```json theo đúng cấu trúc:',
        '- `nodes`: mỗi phần tử gồm `id`, `label` (tên nhân vật), `role` (vai trò ngắn), `faction` (phe phái), `status` (còn sống/mất tích/bí ẩn).',
        '- `edges`: mỗi phần tử gồm `source` (id), `target` (id), `label` (mối quan hệ ngắn: Đồng minh/Kẻ thù/Sư đồ/Bí mật), `polarity` (`ally` | `rival` | `secret` | `neutral`).',
        '',
        '```json',
        '{',
        '  "nodes": [',
        '    { "id": "nv1", "label": "Nhân vật chính", "role": "Chủ chốt", "faction": "Phe Ánh Sáng" },',
        '    { "id": "nv2", "label": "Quân sư bí ẩn", "role": "Đồng minh", "faction": "Phe Ánh Sáng" },',
        '    { "id": "nv3", "label": "Thủ lĩnh phản diện", "role": "Đối thủ", "faction": "Hội Bóng Tối" }',
        '  ],',
        '  "edges": [',
        '    { "source": "nv1", "target": "nv2", "label": "Cộng sự tin cậy", "polarity": "ally" },',
        '    { "source": "nv1", "target": "nv3", "label": "Kẻ thù truyền kiếp", "polarity": "rival" },',
        '    { "source": "nv2", "target": "nv3", "label": "Quá khứ che giấu", "polarity": "secret" }',
        '  ]',
        '}',
        '```',
      ].join('\n'),
    },
  });

  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function stripVietnameseDiacritics(input) {
    return String(input == null ? '' : input)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();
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

  // ==========================================================================
  // 1. DIFF-MATCH-PATCH WRAPPER (MOD 10 & MOD 11)
  // ==========================================================================
  function getDmpCtor() {
    if (typeof globalScope.diff_match_patch === 'function') return globalScope.diff_match_patch;
    if (globalScope.DiffMatchPatch && typeof globalScope.DiffMatchPatch === 'function') {
      return globalScope.DiffMatchPatch;
    }
    return null;
  }

  function computeFallbackWordDiff(oldText, newText) {
    const a = String(oldText || '').split(/(\s+)/);
    const b = String(newText || '').split(/(\s+)/);
    const diffs = [];
    let i = 0;
    let j = 0;
    while (i < a.length && j < b.length && a[i] === b[j]) {
      diffs.push([0, a[i]]);
      i++;
      j++;
    }
    let endA = a.length - 1;
    let endB = b.length - 1;
    const tail = [];
    while (endA >= i && endB >= j && a[endA] === b[endB]) {
      tail.unshift([0, a[endA]]);
      endA--;
      endB--;
    }
    const delMid = a.slice(i, endA + 1).join('');
    const insMid = b.slice(j, endB + 1).join('');
    if (delMid) diffs.push([-1, delMid]);
    if (insMid) diffs.push([1, insMid]);
    return diffs.concat(tail);
  }

  class NoirOssCluster1WritingEngine {
    constructor() {
      this._miniSearch = null;
      this._indexedDocs = [];
      this._indexVersionHash = '';
      this._lastPromptDiff = null;
      this._injectedHooks = false;
    }

    init() {
      this.injectWorkspaceEntryButtons();
      this.patchMod10AndMod11Helpers();
      // Quan sát DOM nhẹ để gắn nút nếu một số thanh công cụ render trễ
      if (typeof document !== 'undefined' && !this._domReadyBound) {
        this._domReadyBound = true;
        setTimeout(() => this.injectWorkspaceEntryButtons(), 900);
        setTimeout(() => this.injectWorkspaceEntryButtons(), 2500);
      }
      return this;
    }

    // ------------------------------------------------------------------------
    // A. DIFF-MATCH-PATCH (CẤP KÝ TỰ + PATCH NÉN GỌN 5–10X)
    // ------------------------------------------------------------------------
    async ensureDiffMatchPatch(promptIfMissing = false) {
      if (getDmpCtor()) return true;
      const hub = getHub();
      if (!hub) return false;
      if (hub.isInstalled('diff_match_patch')) {
        try {
          await hub.ensureLoaded('diff_match_patch');
          return !!getDmpCtor();
        } catch (_e) {
          return false;
        }
      }
      if (promptIfMissing) {
        const res = await hub.promptFeatureUpgrade({
          featureId: 'cluster1_diff_match_patch',
          featureName: 'So sánh bản nháp cấp ký tự & Patch nén (diff-match-patch)',
          libIds: ['diff_match_patch'],
          benefit:
            'Cài gói diff-match-patch (chỉ ~24 KB, Apache-2.0) giúp đối chiếu bản nháp AI và Cỗ máy thời gian chi tiết từng ký tự, đồng thời nén lịch sử phiên bản gọn nhẹ hơn 5–10 lần.',
        });
        if (res && res.status === 'installed') {
          try {
            await hub.ensureLoaded('diff_match_patch');
            return !!getDmpCtor();
          } catch (_e) {}
        }
      }
      return !!getDmpCtor();
    }

    computeCharDiff(oldText, newText) {
      const src = String(oldText == null ? '' : oldText);
      const dst = String(newText == null ? '' : newText);
      const Ctor = getDmpCtor();
      let diffs;
      let engine = 'fallback-word';

      if (Ctor) {
        try {
          const dmp = new Ctor();
          diffs = dmp.diff_main(src, dst);
          if (typeof dmp.diff_cleanupSemantic === 'function') {
            dmp.diff_cleanupSemantic(diffs);
          }
          engine = 'diff-match-patch';
        } catch (_e) {
          diffs = computeFallbackWordDiff(src, dst);
        }
      } else {
        diffs = computeFallbackWordDiff(src, dst);
      }

      let addedChars = 0;
      let deletedChars = 0;
      let unchangedChars = 0;
      for (const [op, chunk] of diffs) {
        const len = String(chunk || '').length;
        if (op === 1) addedChars += len;
        else if (op === -1) deletedChars += len;
        else unchangedChars += len;
      }
      const totalBase = Math.max(1, src.length + dst.length);
      const changeRatio = Math.min(100, Math.round(((addedChars + deletedChars) / totalBase) * 100));

      return {
        engine,
        diffs,
        stats: {
          addedChars,
          deletedChars,
          unchangedChars,
          oldLength: src.length,
          newLength: dst.length,
          changeRatio,
        },
      };
    }

    renderCharDiffHtml(oldText, newText) {
      const result = this.computeCharDiff(oldText, newText);
      const html = result.diffs
        .map(([op, text]) => {
          const safe = escHtml(text).replace(/\n/g, '<br>');
          if (op === 1) {
            return `<ins class="px-0.5 rounded bg-emerald-500/25 text-emerald-200 border-b border-emerald-400/70 no-underline">${safe}</ins>`;
          }
          if (op === -1) {
            return `<del class="px-0.5 rounded bg-rose-500/25 text-rose-300 line-through decoration-rose-400/80">${safe}</del>`;
          }
          return `<span class="text-zinc-200">${safe}</span>`;
        })
        .join('');
      return { ...result, html };
    }

    createCompactPatch(oldText, newText) {
      const src = String(oldText == null ? '' : oldText);
      const dst = String(newText == null ? '' : newText);
      const Ctor = getDmpCtor();
      if (Ctor) {
        try {
          const dmp = new Ctor();
          const patches = dmp.patch_make(src, dst);
          const patchText = dmp.patch_toText(patches);
          const rawBytes = Math.max(1, dst.length);
          const patchBytes = Math.max(1, patchText.length);
          const ratio = Number((rawBytes / patchBytes).toFixed(2));
          return {
            engine: 'diff-match-patch',
            patchText,
            rawBytes,
            patchBytes,
            compressionFactor: ratio,
          };
        } catch (_e) {}
      }
      // Fallback patch JSON gọn nhẹ khi chưa cài diff-match-patch
      const fallbackDiff = this.computeCharDiff(src, dst);
      let prefixLen = 0;
      while (prefixLen < src.length && prefixLen < dst.length && src[prefixLen] === dst[prefixLen]) {
        prefixLen++;
      }
      let suffixLen = 0;
      while (
        suffixLen < src.length - prefixLen &&
        suffixLen < dst.length - prefixLen &&
        src[src.length - 1 - suffixLen] === dst[dst.length - 1 - suffixLen]
      ) {
        suffixLen++;
      }
      const patchObj = {
        v: 1,
        p: prefixLen,
        d: src.length - prefixLen - suffixLen,
        i: dst.slice(prefixLen, dst.length - suffixLen),
      };
      const patchText = 'NOIR_PATCH_V1:' + JSON.stringify(patchObj);
      const rawBytes = Math.max(1, dst.length);
      const patchBytes = Math.max(1, patchText.length);
      return {
        engine: fallbackDiff.engine,
        patchText,
        rawBytes,
        patchBytes,
        compressionFactor: Number((rawBytes / patchBytes).toFixed(2)),
      };
    }

    applyCompactPatch(oldText, patchText) {
      const src = String(oldText == null ? '' : oldText);
      const pText = String(patchText == null ? '' : patchText);
      if (pText.startsWith('NOIR_PATCH_V1:')) {
        try {
          const obj = JSON.parse(pText.slice('NOIR_PATCH_V1:'.length));
          const head = src.slice(0, obj.p || 0);
          const tail = src.slice((obj.p || 0) + (obj.d || 0));
          return { ok: true, text: head + (obj.i || '') + tail, engine: 'fallback-patch' };
        } catch (err) {
          return { ok: false, text: src, error: String(err && err.message || err) };
        }
      }
      const Ctor = getDmpCtor();
      if (Ctor) {
        try {
          const dmp = new Ctor();
          const patches = dmp.patch_fromText(pText);
          const [appliedText, results] = dmp.patch_apply(patches, src);
          const allOk = Array.isArray(results) ? results.every(Boolean) : true;
          return { ok: allOk, text: appliedText, engine: 'diff-match-patch' };
        } catch (err) {
          return { ok: false, text: src, error: String(err && err.message || err) };
        }
      }
      return { ok: false, text: src, error: 'Chưa nạp diff-match-patch để giải nén bản vá DMP.' };
    }

    // ------------------------------------------------------------------------
    // B. MINISEARCH FUZZY SEARCH < 5MS (MOD 07 RAG & MOD 12 STORY BIBLE)
    // ------------------------------------------------------------------------
    async ensureMiniSearch(promptIfMissing = false) {
      if (typeof globalScope.MiniSearch === 'function') return true;
      const hub = getHub();
      if (!hub) return false;
      if (hub.isInstalled('minisearch')) {
        try {
          await hub.ensureLoaded('minisearch');
          return typeof globalScope.MiniSearch === 'function';
        } catch (_e) {
          return false;
        }
      }
      if (promptIfMissing) {
        const res = await hub.promptFeatureUpgrade({
          featureId: 'cluster1_minisearch',
          featureName: 'Tìm kiếm mờ MiniSearch < 5ms (Mod 07 & Mod 12)',
          libIds: ['minisearch'],
          benefit:
            'Cài gói MiniSearch (~36 KB, MIT) giúp tìm kiếm Story Bible và toàn bộ chương truyện dưới 5 ms, hỗ trợ gõ sai dấu tiếng Việt và tự gợi ý ngữ cảnh nạp vào Prompt.',
        });
        if (res && res.status === 'installed') {
          try {
            await hub.ensureLoaded('minisearch');
            return typeof globalScope.MiniSearch === 'function';
          } catch (_e) {}
        }
      }
      return typeof globalScope.MiniSearch === 'function';
    }

    collectStoryCorpusDocuments() {
      const docs = [];
      let seq = 1;
      const pushDoc = (type, badge, title, content, meta = {}) => {
        const cleanTitle = String(title || '').trim();
        const cleanContent = String(content || '').trim();
        if (!cleanTitle && !cleanContent) return;
        docs.push({
          id: `${type}_${seq++}`,
          type,
          badge,
          title: cleanTitle || badge,
          content: cleanContent,
          asciiTitle: stripVietnameseDiacritics(cleanTitle),
          asciiContent: stripVietnameseDiacritics(cleanContent),
          meta,
        });
      };

      // 1) Hồ sơ Nhân vật, Ma trận Ai Biết Gì, Phục bút, Quan hệ từ Story Bible (Mod 12)
      const bibleData =
        NS.storyBible?.data ||
        NS.state?.storyBible ||
        NS.state?.bible ||
        null;

      const characters = Array.isArray(bibleData?.characters)
        ? bibleData.characters
        : Array.isArray(NS.state?.characters)
        ? NS.state.characters
        : [];
      characters.forEach((c, idx) => {
        if (!c) return;
        const name = c.name || c.title || `Nhân vật #${idx + 1}`;
        const body = [c.role, c.faction, c.traits, c.speechStyle, c.innerWound, c.notes, c.description]
          .filter(Boolean)
          .join(' · ');
        pushDoc('character', '👤 Nhân vật', name, body, { entityIndex: idx, raw: c });
      });

      const knowledge = Array.isArray(bibleData?.knowledge)
        ? bibleData.knowledge
        : Array.isArray(bibleData?.knowledgeMatrix)
        ? bibleData.knowledgeMatrix
        : [];
      knowledge.forEach((k, idx) => {
        if (!k) return;
        const title = k.secret || k.title || k.topic || `Ma trận tri thức #${idx + 1}`;
        const body = [k.whoKnows, k.whoDoesNotKnow, k.detail, k.notes, k.chapterRef]
          .filter(Boolean)
          .join(' · ');
        pushDoc('knowledge', '🧠 Ai biết gì', title, body, { entityIndex: idx });
      });

      const clues = Array.isArray(bibleData?.clues)
        ? bibleData.clues
        : Array.isArray(bibleData?.chekhovClues)
        ? bibleData.chekhovClues
        : [];
      clues.forEach((cl, idx) => {
        if (!cl) return;
        const title = cl.title || cl.name || cl.clue || `Phục bút #${idx + 1}`;
        const body = [cl.status, cl.plantedIn, cl.payoffPlan, cl.detail, cl.notes]
          .filter(Boolean)
          .join(' · ');
        pushDoc('clue', '🧩 Phục bút', title, body, { entityIndex: idx });
      });

      // 2) Văn bản Story Bible chính thức (#textarea-rendered-bible-content)
      const renderedBibleEl = document.getElementById('textarea-rendered-bible-content');
      const renderedBibleText = String(renderedBibleEl?.value || '').trim();
      if (renderedBibleText) {
        const blocks = renderedBibleText.split(/\n{2,}/).filter((b) => b.trim().length > 12);
        blocks.slice(0, 60).forEach((blk, idx) => {
          const firstLine = blk.split('\n')[0].trim().slice(0, 90);
          pushDoc('bible', '🏛️ Story Bible', firstLine || `Mục Bible #${idx + 1}`, blk.trim(), { blockIndex: idx });
        });
      }

      // 3) Toàn bộ các chương truyện (Mod 08 / state.chapters)
      const chapters = Array.isArray(NS.state?.chapters)
        ? NS.state.chapters
        : typeof NS.chapterManager?.getChapters === 'function'
        ? NS.chapterManager.getChapters()
        : [];
      chapters.forEach((ch, idx) => {
        if (!ch) return;
        const chTitle = ch.title || `Chương ${idx + 1}`;
        const chContent = String(ch.content || ch.text || '').trim();
        const chBeats = String(ch.beats || ch.summary || '').trim();
        if (chBeats) {
          pushDoc('beats', '🎯 Dàn ý chương', `${chTitle} (Dàn ý)`, chBeats, { chapterId: ch.id || idx });
        }
        if (chContent) {
          // Chia đoạn 700 ký tự để RAG tìm chính xác đoạn văn liên quan
          const chunkSize = 700;
          for (let pos = 0; pos < chContent.length && pos < 28000; pos += chunkSize) {
            const snippet = chContent.slice(pos, pos + chunkSize).trim();
            if (snippet.length < 15) continue;
            pushDoc(
              'chapter',
              '📖 Chương truyện',
              `${chTitle}${pos > 0 ? ` (Đoạn ${Math.floor(pos / chunkSize) + 1})` : ''}`,
              snippet,
              { chapterId: ch.id || idx, offset: pos }
            );
          }
        }
      });

      // 4) Nếu đang gõ trực tiếp ở editor chưa sync vào state.chapters
      const editorEl = document.getElementById('textarea-chapter-content');
      const titleEl = document.getElementById('input-chapter-title');
      const liveText = String(editorEl?.value || '').trim();
      if (liveText && !docs.some((d) => d.type === 'chapter' && d.content.includes(liveText.slice(0, 60)))) {
        pushDoc('chapter', '✍️ Chương đang viết', titleEl?.value || 'Bản thảo hiện tại', liveText.slice(0, 1200), {
          live: true,
        });
      }

      return docs;
    }

    rebuildSearchIndex(force = false) {
      const docs = this.collectStoryCorpusDocuments();
      const fingerprint = `${docs.length}:${docs.reduce((s, d) => s + d.content.length + d.title.length, 0)}`;
      if (!force && this._indexVersionHash === fingerprint && this._indexedDocs.length === docs.length) {
        return { count: docs.length, engine: this._miniSearch ? 'minisearch' : 'fallback-fuzzy' };
      }

      this._indexedDocs = docs;
      this._indexVersionHash = fingerprint;
      this._miniSearch = null;

      if (typeof globalScope.MiniSearch === 'function') {
        try {
          const ms = new globalScope.MiniSearch({
            fields: ['title', 'content', 'asciiTitle', 'asciiContent', 'badge'],
            storeFields: ['id', 'type', 'badge', 'title', 'content', 'meta'],
            tokenize: (text) =>
              String(text || '')
                .toLowerCase()
                .split(/[\s,.;:!?()[\]{}"'“”\-–—/\\]+/)
                .filter((t) => t.length >= 2),
          });
          ms.addAll(docs);
          this._miniSearch = ms;
        } catch (_e) {
          this._miniSearch = null;
        }
      }

      return { count: docs.length, engine: this._miniSearch ? 'minisearch' : 'fallback-fuzzy' };
    }

    fuzzySearch(query, options = {}) {
      const qRaw = String(query || '').trim();
      const limit = Number(options.limit || 8);
      const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      this.rebuildSearchIndex(false);

      if (!qRaw) {
        return {
          engine: this._miniSearch ? 'minisearch' : 'fallback-fuzzy',
          durationMs: 0,
          totalIndexed: this._indexedDocs.length,
          results: this._indexedDocs.slice(0, limit).map((d) => ({
            ...d,
            score: 1,
            snippet: d.content.slice(0, 220),
          })),
        };
      }

      const qAscii = stripVietnameseDiacritics(qRaw);
      let results = [];
      let engine = 'fallback-fuzzy';

      if (this._miniSearch) {
        try {
          engine = 'minisearch';
          const rawHits = this._miniSearch.search(qRaw, {
            fuzzy: 0.25,
            prefix: true,
            boost: { title: 3, asciiTitle: 2.5, badge: 1.2 },
            combineWith: 'OR',
          });
          const asciiHits =
            qAscii !== qRaw.toLowerCase()
              ? this._miniSearch.search(qAscii, {
                  fuzzy: 0.25,
                  prefix: true,
                  boost: { asciiTitle: 3, asciiContent: 1.5 },
                  combineWith: 'OR',
                })
              : [];

          const merged = new Map();
          for (const h of [...rawHits, ...asciiHits]) {
            const prev = merged.get(h.id);
            if (!prev || h.score > prev.score) merged.set(h.id, h);
          }
          results = Array.from(merged.values())
            .sort((a, b) => b.score - a.score)
            .slice(0, limit)
            .map((h) => ({
              id: h.id,
              type: h.type,
              badge: h.badge,
              title: h.title,
              content: h.content,
              meta: h.meta,
              score: Number(h.score.toFixed(2)),
              snippet: String(h.content || '').slice(0, 240),
            }));
        } catch (_e) {
          engine = 'fallback-fuzzy';
        }
      }

      if (results.length === 0) {
        const tokens = qAscii.split(/\s+/).filter((t) => t.length >= 2);
        const scored = [];
        for (const doc of this._indexedDocs) {
          let score = 0;
          if (doc.asciiTitle.includes(qAscii)) score += 10;
          if (doc.asciiContent.includes(qAscii)) score += 6;
          for (const tk of tokens) {
            if (doc.asciiTitle.includes(tk)) score += 4;
            if (doc.asciiContent.includes(tk)) score += 2;
            else if (tk.length >= 4 && doc.asciiContent.includes(tk.slice(0, tk.length - 1))) {
              score += 0.9;
            }
          }
          if (score > 0) {
            scored.push({
              ...doc,
              score: Number(score.toFixed(2)),
              snippet: doc.content.slice(0, 240),
            });
          }
        }
        scored.sort((a, b) => b.score - a.score);
        results = scored.slice(0, limit);
      }

      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      return {
        engine,
        durationMs: Number(Math.max(0.1, t1 - t0).toFixed(2)),
        totalIndexed: this._indexedDocs.length,
        results,
      };
    }

    suggestContextForPrompt(goalText, limit = 5) {
      const seed =
        String(goalText || '').trim() ||
        String(document.getElementById('textarea-chapter-beats')?.value || '').trim() ||
        String(document.getElementById('input-chapter-title')?.value || '').trim() ||
        String(document.getElementById('textarea-chapter-content')?.value || '')
          .trim()
          .slice(-300);

      const searchRes = this.fuzzySearch(seed, { limit });
      return {
        ...searchRes,
        queryUsed: seed.slice(0, 120),
      };
    }

    // ------------------------------------------------------------------------
    // C. MARKED + TURNDOWN + DOMPURIFY (MARKDOWN ⇄ HTML SẠCH CHỐNG XSS)
    // ------------------------------------------------------------------------
    async ensureMarkdownAndSanitizer(promptIfMissing = false) {
      const hub = getHub();
      const loadedDomPurify = typeof globalScope.DOMPurify?.sanitize === 'function';
      const loadedMarked = typeof globalScope.marked?.parse === 'function' || typeof globalScope.marked === 'function';
      const loadedTurndown = typeof globalScope.TurndownService === 'function';
      if (loadedDomPurify && loadedMarked && loadedTurndown) return true;
      if (!hub) return loadedDomPurify;

      const missing = [];
      if (!hub.isInstalled('dompurify')) missing.push('dompurify');
      if (!hub.isInstalled('marked_turndown')) missing.push('marked_turndown');

      if (missing.length === 0) {
        try {
          await hub.ensureLoaded('dompurify');
          await hub.ensureLoaded('marked_turndown');
          return true;
        } catch (_e) {}
      } else if (promptIfMissing) {
        const res = await hub.promptFeatureUpgrade({
          featureId: 'cluster1_markdown_xss',
          featureName: 'Chuyển đổi Markdown ⇄ HTML sạch chống XSS (Marked + Turndown + DOMPurify)',
          libIds: missing,
          benefit:
            'Cài Marked + Turndown + DOMPurify (~116 KB, MIT/Apache-2.0) giúp dán kết quả AI sạch định dạng, chuyển đổi 2 chiều Markdown ⇄ HTML chuẩn xác và khóa chặt mã độc XSS.',
        });
        if (res && res.status === 'installed') {
          try {
            await hub.ensureLoaded('dompurify');
            await hub.ensureLoaded('marked_turndown');
            return true;
          } catch (_e) {}
        }
      }
      return typeof globalScope.DOMPurify?.sanitize === 'function';
    }

    sanitizeHtml(dirtyHtml) {
      const raw = String(dirtyHtml == null ? '' : dirtyHtml);
      if (globalScope.DOMPurify && typeof globalScope.DOMPurify.sanitize === 'function') {
        return globalScope.DOMPurify.sanitize(raw, {
          USE_PROFILES: { html: true },
          FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'style', 'form'],
          FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus'],
        });
      }
      // Fallback DOM sanitizer an toàn chống XSS
      const tpl = document.createElement('template');
      tpl.innerHTML = raw;
      tpl.content.querySelectorAll('script,iframe,object,embed,style,link,meta,base,form').forEach((n) => n.remove());
      tpl.content.querySelectorAll('*').forEach((el) => {
        Array.from(el.attributes).forEach((attr) => {
          const name = attr.name.toLowerCase();
          const val = String(attr.value || '').trim().toLowerCase();
          if (name.startsWith('on') || val.startsWith('javascript:') || val.startsWith('data:text/html')) {
            el.removeAttribute(attr.name);
          }
        });
      });
      return tpl.innerHTML;
    }

    markdownToSafeHtml(markdownText) {
      const md = String(markdownText == null ? '' : markdownText);
      let rawHtml = '';
      if (globalScope.marked && typeof globalScope.marked.parse === 'function') {
        rawHtml = globalScope.marked.parse(md, { breaks: true, gfm: true });
      } else if (typeof globalScope.marked === 'function') {
        rawHtml = globalScope.marked(md);
      } else {
        // Fallback Markdown -> HTML cơ bản sạch sẽ (gỡ thẻ HTML nguy hiểm trước khi escape)
        const preCleaned = this.sanitizeHtml(md);
        rawHtml = escHtml(preCleaned)
          .replace(/^###\s+(.+)$/gm, '<h3>$1</h3>')
          .replace(/^##\s+(.+)$/gm, '<h2>$1</h2>')
          .replace(/^#\s+(.+)$/gm, '<h1>$1</h1>')
          .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
          .replace(/\*(.+?)\*/g, '<em>$1</em>')
          .replace(/`([^`]+)`/g, '<code>$1</code>')
          .replace(/\n{2,}/g, '</p><p>')
          .replace(/\n/g, '<br>');
        rawHtml = `<p>${rawHtml}</p>`;
      }
      return this.sanitizeHtml(rawHtml);
    }

    htmlToCleanMarkdown(htmlInput) {
      const safeHtml = this.sanitizeHtml(htmlInput);
      if (typeof globalScope.TurndownService === 'function') {
        try {
          const td = new globalScope.TurndownService({
            headingStyle: 'atx',
            bulletListMarker: '-',
            codeBlockStyle: 'fenced',
          });
          return td.turndown(safeHtml).trim();
        } catch (_e) {}
      }
      // Fallback HTML -> Markdown cơ bản
      const div = document.createElement('div');
      div.innerHTML = safeHtml;
      div.querySelectorAll('h1,h2,h3').forEach((h) => {
        const prefix = h.tagName === 'H1' ? '# ' : h.tagName === 'H2' ? '## ' : '### ';
        h.replaceWith(document.createTextNode('\n' + prefix + h.textContent.trim() + '\n'));
      });
      div.querySelectorAll('strong,b').forEach((b) => {
        b.replaceWith(document.createTextNode('**' + b.textContent + '**'));
      });
      div.querySelectorAll('em,i').forEach((em) => {
        em.replaceWith(document.createTextNode('*' + em.textContent + '*'));
      });
      div.querySelectorAll('br').forEach((br) => br.replaceWith(document.createTextNode('\n')));
      div.querySelectorAll('p,div,li').forEach((el) => {
        el.appendChild(document.createTextNode('\n'));
      });
      return String(div.textContent || '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }

    // ------------------------------------------------------------------------
    // D. TRỢ LÝ THAM VẤN & KIỂM CHUẨN PROMPT (GIỮ NGUYÊN 100% KHUNG PROMPT CŨ)
    // ------------------------------------------------------------------------
    getCurrentPromptDraftText() {
      const cmdTextarea = document.getElementById('s18-fullscreen-prompt-textarea');
      const richCmd = document.getElementById('s18-rich-prompt-editor');
      const beatsEl = document.getElementById('textarea-chapter-beats');
      const raw =
        String(cmdTextarea?.value || '').trim() ||
        String(richCmd?.innerText || '').trim() ||
        String(beatsEl?.value || '').trim();
      return raw;
    }

    auditAndOptimizePrompt(rawPrompt, goalKey = 'draft_chapter') {
      const original = String(rawPrompt || '').trim();
      const lower = stripVietnameseDiacritics(original);
      const missingChecks = [];

      const hasGoal = original.length >= 25;
      if (!hasGoal) {
        missingChecks.push({
          id: 'goal',
          label: 'Thiếu mục tiêu cảnh / diễn biến chính',
          addition:
            '- Mục tiêu phân cảnh: Xác định rõ xung đột trung tâm, hành động mở đầu và điểm chốt cuối chương.',
        });
      }

      const hasPovOrChar = /(nhan vat|pov|goc nhin|doi thoai|tam ly|noi tam)/i.test(lower);
      if (!hasPovOrChar) {
        missingChecks.push({
          id: 'pov',
          label: 'Chưa khóa góc nhìn POV & tâm lý nhân vật',
          addition:
            '- Khóa góc nhìn & tính cách: Giữ nhất quán POV hiện tại, ưu tiên "tả thay vì kể" qua hành động nhỏ, nhịp thở và đối thoại tự nhiên.',
        });
      }

      const hasPacingOrStyle = /(nhip|ngu quan|van phong|khong sao rong|cam|do dai|tu)/i.test(lower);
      if (!hasPacingOrStyle) {
        missingChecks.push({
          id: 'style',
          label: 'Chưa có ràng buộc văn phong & chống câu sáo rỗng AI',
          addition:
            '- Ràng buộc văn phong: Loại bỏ cụm từ sáo rỗng AI, phân bổ đủ chi tiết ngũ quan (ánh sáng, âm thanh, xúc giác) và giữ nhịp câu biến hóa.',
        });
      }

      const ctx = this.suggestContextForPrompt(original, 4);
      const hasBibleRef = /(story bible|phuc but|manh moi|ma tran|chuong truoc)/i.test(lower);
      const suggestedFragments = ctx.results.slice(0, 3);
      if (!hasBibleRef && suggestedFragments.length > 0) {
        missingChecks.push({
          id: 'bible_rag',
          label: `Tìm thấy ${suggestedFragments.length} mảnh ngữ cảnh Story Bible/Chương liên quan (${ctx.durationMs} ms)`,
          addition:
            '### NGỮ CẢNH LIÊN KẾT TỪ STORY BIBLE & CHƯƠNG CŨ (MINISEARCH 0-TOKEN)\n' +
            suggestedFragments
              .map((r) => `- [${r.badge}] ${r.title}: ${r.snippet.replace(/\s+/g, ' ').slice(0, 170)}`)
              .join('\n'),
        });
      }

      const goalAddons = {
        draft_chapter: 'Viết liền mạch bằng tiếng Việt giàu hình ảnh, giữ nguyên mạch xưng hô và quy ước hội thoại `- Câu thoại`.',
        brainstorm_twist: 'Đề xuất 3 phương án bẻ lái cốt truyện bất ngờ nhưng hợp lý tuyệt đối với các phục bút đã gieo.',
        audit_logic: 'Soi kỹ mâu thuẫn mốc thời gian, tri thức nhân vật (ai biết/chưa biết) và chỉ rõ đoạn cần sửa.',
        diagram_mermaid: DIAGRAM_PROMPT_PRESETS.flowchart.template,
      };

      const sections = [];
      if (original) sections.push(original);
      else sections.push('Viết tiếp diễn biến chương hiện tại dựa trên bối cảnh đã thiết lập.');

      if (missingChecks.length > 0) {
        sections.push('\n### BỔ SUNG KIỂM CHUẨN TỪ TRỢ LÝ PROMPT OSS');
        missingChecks.forEach((c) => sections.push(c.addition));
      }

      if (goalAddons[goalKey]) {
        sections.push('\n### CHỈ THỊ ĐẦU RA MỤC TIÊU\n' + goalAddons[goalKey]);
      }

      const optimized = sections.join('\n').trim();
      const diff = this.renderCharDiffHtml(original, optimized);
      const score = Math.max(35, 100 - missingChecks.length * 16);

      return {
        original,
        optimized,
        score,
        missingChecks,
        contextHits: suggestedFragments,
        searchEngine: ctx.engine,
        searchMs: ctx.durationMs,
        diff,
      };
    }

    buildStandardizedDiagramPrompt(presetId = 'flowchart', extraInstruction = '') {
      const preset = DIAGRAM_PROMPT_PRESETS[presetId] || DIAGRAM_PROMPT_PRESETS.flowchart;
      const ctx = this.suggestContextForPrompt(extraInstruction, 4);
      const parts = [preset.template];

      const chTitle = String(document.getElementById('input-chapter-title')?.value || '').trim();
      const chBeats = String(document.getElementById('textarea-chapter-beats')?.value || '').trim();
      if (chTitle || chBeats) {
        parts.push(
          '\n### NGỮ CẢNH CHƯƠNG ĐANG MỞ\n' +
            (chTitle ? `- Tiêu đề: ${chTitle}\n` : '') +
            (chBeats ? `- Dàn ý / Beats: ${chBeats.slice(0, 600)}` : '')
        );
      }

      if (ctx.results.length > 0) {
        parts.push(
          '\n### TRÍCH XUẤT NHANH TỪ STORY BIBLE & CÁC CHƯƠNG\n' +
            ctx.results
              .slice(0, 4)
              .map((r) => `- [${r.badge}] ${r.title}: ${r.snippet.replace(/\s+/g, ' ').slice(0, 160)}`)
              .join('\n')
        );
      }

      if (String(extraInstruction || '').trim()) {
        parts.push('\n### YÊU CẦU BỔ SUNG CỦA TÁC GIẢ\n' + String(extraInstruction).trim());
      }

      return parts.join('\n').trim();
    }

    applyTextToAiCommandBox(text) {
      const clean = String(text || '').trim();
      if (!clean) return false;
      const ta = document.getElementById('s18-fullscreen-prompt-textarea');
      const rich = document.getElementById('s18-rich-prompt-editor');
      if (ta) {
        ta.value = clean;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (rich) {
        rich.textContent = clean;
        rich.dispatchEvent(new Event('input', { bubbles: true }));
      }
      showToast('Đã nạp câu lệnh tối ưu vào Ô lệnh AI (giữ nguyên toàn bộ khung Prompt gốc)!', 'success');
      return true;
    }

    // ------------------------------------------------------------------------
    // E. GIAO DIỆN MODAL TRỢ LÝ PROMPT, TÌM MỜ & MARKDOWN/XSS (MOBILE-FIRST)
    // ------------------------------------------------------------------------
    openPromptAssistantModal(initialTab = 'prompt') {
      document.getElementById('modal-noir-oss-prompt-assistant')?.remove();

      const modal = document.createElement('div');
      modal.id = 'modal-noir-oss-prompt-assistant';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('data-at-id', 'modal-oss-prompt-assistant');
      modal.className =
        'fixed inset-0 z-[2147483610] bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 text-zinc-100';
      modal.style.cssText =
        'position:fixed;inset:0;width:100%;max-width:100vw;height:100dvh;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';

      const hub = getHub();
      const dmpReady = !!(getDmpCtor() || hub?.isInstalled('diff_match_patch'));
      const msReady = !!(typeof globalScope.MiniSearch === 'function' || hub?.isInstalled('minisearch'));
      const mdReady = !!(hub?.isInstalled('marked_turndown') && hub?.isInstalled('dompurify'));

      const initialPrompt = this.getCurrentPromptDraftText();

      modal.innerHTML = `
        <div class="w-full max-w-4xl max-h-[94dvh] rounded-2xl border border-emerald-500/50 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden min-w-0">
          <!-- Header ghim nút Đóng -->
          <div class="px-3.5 sm:px-4 py-3 border-b border-zinc-800 bg-zinc-900 flex items-center justify-between gap-2 shrink-0 min-w-0">
            <div class="min-w-0">
              <h3 class="text-sm sm:text-base font-bold text-emerald-300 truncate">🧠 Trợ Lý Prompt, Tìm Mờ RAG &amp; Markdown OSS</h3>
              <p class="text-[11px] text-zinc-400 truncate">Cụm 1 · Bảo toàn 100% khung Prompt Mod 14/16/18 · Hỗ trợ MiniSearch, diff-match-patch &amp; DOMPurify</p>
            </div>
            <button type="button" id="btn-oss-pa-close" data-at-expect="closes:#modal-noir-oss-prompt-assistant" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shrink-0 cursor-pointer">✕ Đóng</button>
          </div>

          <!-- Thanh Tab cuộn ngang mượt Mobile 320–414px -->
          <div class="px-3 py-2 border-b border-zinc-800 bg-zinc-900/70 shrink-0 min-w-0 overflow-hidden">
            <div class="noir-m-scroll-x w-full max-w-full min-w-0 flex items-center gap-1.5">
              <button type="button" data-pa-tab="prompt" class="px-3 py-2 min-h-[36px] rounded-xl text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer">✨ Kiểm chuẩn Prompt &amp; Diff</button>
              <button type="button" data-pa-tab="diagram_prompt" class="px-3 py-2 min-h-[36px] rounded-xl text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer">📐 Khung Prompt Vẽ Biểu Đồ</button>
              <button type="button" data-pa-tab="minisearch" class="px-3 py-2 min-h-[36px] rounded-xl text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer">🔍 Tìm mờ Story Bible (${msReady ? 'MiniSearch' : 'Cơ bản'})</button>
              <button type="button" data-pa-tab="markdown" class="px-3 py-2 min-h-[36px] rounded-xl text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer">🛡️ Markdown ⇄ HTML (${mdReady ? 'OSS' : 'Cơ bản'})</button>
              <button type="button" id="btn-pa-open-diagram-studio" class="px-3 py-2 min-h-[36px] rounded-xl bg-cyan-700 hover:bg-cyan-600 text-white text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer">🎨 Mở Studio Biểu Đồ</button>
            </div>
          </div>

          <!-- Thân nội dung -->
          <div class="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 space-y-3 text-xs min-w-0">
            <!-- TAB 1: KIỂM CHUẨN PROMPT + DIFF PREVIEW -->
            <div data-pa-panel="prompt" class="space-y-3 min-w-0">
              <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                <div class="flex flex-wrap items-center gap-2">
                  <label for="select-oss-pa-goal" class="font-bold text-emerald-300">🎯 Mục tiêu:</label>
                  <select id="select-oss-pa-goal" class="px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700 text-zinc-100 text-xs font-bold">
                    <option value="draft_chapter">✍️ Viết bản nháp chương mới</option>
                    <option value="brainstorm_twist">🧭 Gỡ bí &amp; Tạo bước ngoặt cốt truyện</option>
                    <option value="audit_logic">🔍 Kiểm toán logic &amp; Chống mâu thuẫn</option>
                    <option value="diagram_mermaid">📐 Tạo sơ đồ Mermaid từ cốt truyện</option>
                  </select>
                </div>
                <div class="noir-m-scroll-x w-full sm:w-auto max-w-full min-w-0 flex items-center gap-1.5">
                  <button type="button" id="btn-oss-pa-analyze" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shrink-0 whitespace-nowrap cursor-pointer">⚡ Phân tích &amp; Tối ưu Prompt</button>
                  <button type="button" id="btn-oss-pa-upgrade-dmp" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-amber-300 font-bold shrink-0 whitespace-nowrap cursor-pointer">${dmpReady ? '✅ Diff OSS sẵn sàng' : '⬇️ Cài Diff OSS (24 KB)'}</button>
                </div>
              </div>

              <div class="space-y-1.5">
                <label class="font-bold text-zinc-300">📝 Prompt gốc của bạn (tự nạp từ Ô lệnh AI / Dàn ý chương):</label>
                <textarea id="ta-oss-pa-original" rows="4" class="w-full p-3 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100 text-xs leading-relaxed focus:outline-none focus:border-emerald-400" placeholder="Nhập hoặc dán câu lệnh AI bạn muốn kiểm chuẩn và bổ sung ngữ cảnh Story Bible...">${escHtml(initialPrompt)}</textarea>
              </div>

              <div id="oss-pa-audit-summary" class="p-3 rounded-xl bg-zinc-900/90 border border-emerald-500/35 space-y-2">
                <div class="text-zinc-400">Bấm "⚡ Phân tích &amp; Tối ưu Prompt" để quét ngữ cảnh Story Bible và xem bảng đối chiếu Diff.</div>
              </div>

              <div class="grid grid-cols-1 lg:grid-cols-2 gap-3 min-w-0">
                <div class="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2 min-w-0">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-bold text-cyan-300">🔬 Đối chiếu Diff (Gốc vs Tối ưu)</span>
                    <span id="oss-pa-diff-badge" class="text-[10.5px] text-zinc-400">Chưa chạy</span>
                  </div>
                  <div id="oss-pa-diff-preview" class="max-h-56 overflow-y-auto p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-[11.5px] leading-relaxed whitespace-pre-wrap break-words"></div>
                </div>
                <div class="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2 min-w-0">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-bold text-emerald-300">✅ Prompt hoàn chỉnh sau tối ưu</span>
                    <div class="flex items-center gap-1.5">
                      <button type="button" id="btn-oss-pa-copy-opt" class="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-[11px] cursor-pointer">📋 Chép</button>
                      <button type="button" id="btn-oss-pa-apply-cmd" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer">🚀 Nạp vào Ô lệnh AI</button>
                    </div>
                  </div>
                  <textarea id="ta-oss-pa-optimized" rows="8" class="w-full p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-100 text-[11.5px] leading-relaxed focus:outline-none focus:border-emerald-400"></textarea>
                </div>
              </div>
            </div>

            <!-- TAB 2: KHUNG DÀN PROMPT VẼ BIỂU ĐỒ CHUẨN HÓA -->
            <div data-pa-panel="diagram_prompt" class="hidden space-y-3 min-w-0">
              <div class="p-3 rounded-xl bg-cyan-950/30 border border-cyan-500/40 space-y-2">
                <div class="font-bold text-cyan-200">📐 Khung Dàn Prompt Vẽ Biểu Đồ Chuẩn Hóa (Markdown + Mermaid / JSON Graph)</div>
                <p class="text-[11px] text-zinc-300">Chọn loại sơ đồ muốn AI vẽ, hệ thống tự nhúng quy tắc xuất mã chuẩn và ngữ cảnh Story Bible để Trình Biên Dịch Biểu Đồ (Mermaid.js / Cytoscape.js) quét &amp; vẽ ngay lập tức.</p>
                <div class="noir-m-scroll-x w-full max-w-full min-w-0 flex items-center gap-1.5 pt-1">
                  ${Object.values(DIAGRAM_PROMPT_PRESETS)
                    .map(
                      (p) =>
                        `<button type="button" data-diagram-preset="${escHtml(p.id)}" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-zinc-900 hover:bg-cyan-700 border border-cyan-500/40 text-cyan-200 font-bold text-[11px] shrink-0 whitespace-nowrap cursor-pointer">${escHtml(p.label)}</button>`
                    )
                    .join('')}
                </div>
              </div>

              <div class="space-y-1.5">
                <label class="font-bold text-zinc-300">✍️ Ghi chú / Trọng tâm sơ đồ (không bắt buộc):</label>
                <input type="text" id="input-oss-diagram-extra" class="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100 text-xs focus:outline-none focus:border-cyan-400" placeholder="Ví dụ: Chỉ tập trung từ Chương 1 đến Chương 5 và mối quan hệ giữa 3 phe phái..." />
              </div>

              <div class="space-y-1.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="font-bold text-emerald-300">📄 Prompt Vẽ Biểu Đồ sẵn sàng gửi AI:</span>
                  <div class="noir-m-scroll-x w-full sm:w-auto max-w-full min-w-0 flex items-center gap-1.5">
                    <button type="button" id="btn-oss-dp-copy" class="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold text-[11px] shrink-0 whitespace-nowrap cursor-pointer">📋 Sao chép Prompt</button>
                    <button type="button" id="btn-oss-dp-apply" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shrink-0 whitespace-nowrap cursor-pointer">🚀 Nạp vào Ô lệnh AI</button>
                    <button type="button" id="btn-oss-dp-test-compile" class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] shrink-0 whitespace-nowrap cursor-pointer">🎨 Chạy thử mẫu trên Studio Biểu Đồ</button>
                  </div>
                </div>
                <textarea id="ta-oss-diagram-prompt-out" rows="11" class="w-full p-3 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100 font-monoCode text-[11.5px] leading-relaxed focus:outline-none focus:border-cyan-400"></textarea>
              </div>
            </div>

            <!-- TAB 3: TÌM MỜ STORY BIBLE & RAG < 5MS (MINISEARCH) -->
            <div data-pa-panel="minisearch" class="hidden space-y-3 min-w-0">
              <div class="flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                <input type="text" id="input-oss-ms-query" class="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-100 text-xs focus:outline-none focus:border-emerald-400" placeholder="Gõ từ khóa (kể cả gõ không dấu tiếng Việt, ví dụ: 'phuc but', 'nhan vat')..." />
                <button type="button" id="btn-oss-ms-search" class="px-3 py-2 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shrink-0 cursor-pointer">🔍 Tìm tức thì</button>
                <button type="button" id="btn-oss-ms-upgrade" class="px-3 py-2 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-amber-300 font-bold shrink-0 cursor-pointer">${msReady ? '✅ MiniSearch sẵn sàng' : '⬇️ Cài MiniSearch (36 KB)'}</button>
              </div>
              <div id="oss-ms-meta" class="text-[11px] text-zinc-400 px-1"></div>
              <div id="oss-ms-results" class="space-y-2 max-h-[48vh] overflow-y-auto pr-1"></div>
            </div>

            <!-- TAB 4: MARKDOWN <-> HTML SẠCH CHỐNG XSS -->
            <div data-pa-panel="markdown" class="hidden space-y-3 min-w-0">
              <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                <div class="text-[11.5px] text-zinc-300 font-bold">🛡️ Chuyển đổi 2 chiều Markdown ⇄ HTML sạch sẽ &amp; lọc mã độc XSS</div>
                <div class="noir-m-scroll-x w-full sm:w-auto max-w-full min-w-0 flex items-center gap-1.5">
                  <button type="button" id="btn-oss-md-to-html" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shrink-0 whitespace-nowrap cursor-pointer">Markdown → HTML sạch</button>
                  <button type="button" id="btn-oss-html-to-md" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] shrink-0 whitespace-nowrap cursor-pointer">HTML → Markdown gọn</button>
                  <button type="button" id="btn-oss-md-upgrade" class="px-3 py-1.5 min-h-[34px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-amber-300 font-bold text-[11px] shrink-0 whitespace-nowrap cursor-pointer">${mdReady ? '✅ OSS Markdown+XSS' : '⬇️ Cài Marked+DOMPurify'}</button>
                </div>
              </div>
              <div class="grid grid-cols-1 lg:grid-cols-2 gap-3 min-w-0">
                <div class="space-y-1.5">
                  <label class="font-bold text-zinc-300">📝 Đầu vào (Markdown hoặc HTML dán từ AI):</label>
                  <textarea id="ta-oss-md-input" rows="8" class="w-full p-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100 font-monoCode text-[11.5px] leading-relaxed" placeholder="Dán văn bản Markdown (## Tiêu đề, **in đậm**, - danh sách) hoặc HTML chứa thẻ lạ vào đây..."></textarea>
                </div>
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between gap-2">
                    <label class="font-bold text-emerald-300">✨ Kết quả đã làm sạch chống XSS:</label>
                    <button type="button" id="btn-oss-md-insert-chapter" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer">📥 Chèn vào Bàn viết</button>
                  </div>
                  <textarea id="ta-oss-md-output" rows="4" class="w-full p-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-emerald-200 font-monoCode text-[11.5px] leading-relaxed"></textarea>
                  <div id="oss-md-preview" class="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 max-h-36 overflow-y-auto text-xs text-zinc-200 leading-relaxed"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(modal);
      NS.i18n?.translateElement?.(modal);

      const switchTab = (tabId) => {
        modal.querySelectorAll('[data-pa-tab]').forEach((btn) => {
          const active = btn.getAttribute('data-pa-tab') === tabId;
          btn.className = active
            ? 'px-3 py-2 min-h-[36px] rounded-xl bg-emerald-600 text-white text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer shadow'
            : 'px-3 py-2 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer';
        });
        modal.querySelectorAll('[data-pa-panel]').forEach((panel) => {
          panel.classList.toggle('hidden', panel.getAttribute('data-pa-panel') !== tabId);
        });
      };

      modal.querySelectorAll('[data-pa-tab]').forEach((btn) => {
        btn.addEventListener('click', () => switchTab(btn.getAttribute('data-pa-tab')));
      });

      const close = () => modal.remove();
      modal.querySelector('#btn-oss-pa-close')?.addEventListener('click', close);
      modal.addEventListener('click', (e) => {
        if (e.target === modal) close();
      });

      modal.querySelector('#btn-pa-open-diagram-studio')?.addEventListener('click', () => {
        close();
        NS.ossDiagramCompiler?.openStudio?.({ tab: 'mermaid' });
      });

      // Tab 1: Prompt Audit + Diff
      const runAudit = async () => {
        if (hub?.isInstalled('diff_match_patch')) await this.ensureDiffMatchPatch(false);
        if (hub?.isInstalled('minisearch')) await this.ensureMiniSearch(false);
        const orig = modal.querySelector('#ta-oss-pa-original')?.value || '';
        const goal = modal.querySelector('#select-oss-pa-goal')?.value || 'draft_chapter';
        const res = this.auditAndOptimizePrompt(orig, goal);
        this._lastPromptDiff = res;

        const sumBox = modal.querySelector('#oss-pa-audit-summary');
        if (sumBox) {
          sumBox.innerHTML = `
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-bold text-emerald-300">Điểm độ đầy đủ Prompt: ${res.score}/100</span>
              <span class="text-[11px] text-cyan-300">RAG: ${escHtml(res.searchEngine)} (${res.searchMs} ms) · Diff: ${escHtml(res.diff.engine)}</span>
            </div>
            ${
              res.missingChecks.length === 0
                ? '<div class="text-emerald-300 font-bold">✅ Prompt đã đầy đủ cấu trúc ngữ cảnh, mục tiêu và ràng buộc văn phong!</div>'
                : `<ul class="list-disc pl-4 space-y-1 text-amber-200">${res.missingChecks
                    .map((c) => `<li>${escHtml(c.label)}</li>`)
                    .join('')}</ul>`
            }
          `;
          NS.i18n?.translateElement?.(sumBox);
        }

        const diffBadge = modal.querySelector('#oss-pa-diff-badge');
        if (diffBadge) {
          diffBadge.textContent = `+${res.diff.stats.addedChars} / -${res.diff.stats.deletedChars} ký tự (${res.diff.stats.changeRatio}%)`;
        }
        const diffBox = modal.querySelector('#oss-pa-diff-preview');
        if (diffBox) diffBox.innerHTML = res.diff.html;
        const optTa = modal.querySelector('#ta-oss-pa-optimized');
        if (optTa) optTa.value = res.optimized;
      };

      modal.querySelector('#btn-oss-pa-analyze')?.addEventListener('click', runAudit);
      modal.querySelector('#btn-oss-pa-upgrade-dmp')?.addEventListener('click', async () => {
        const ok = await this.ensureDiffMatchPatch(true);
        if (ok) runAudit();
      });
      modal.querySelector('#btn-oss-pa-copy-opt')?.addEventListener('click', () => {
        const val = modal.querySelector('#ta-oss-pa-optimized')?.value || '';
        navigator.clipboard?.writeText?.(val).catch(() => {});
        showToast('Đã sao chép Prompt tối ưu!', 'success');
      });
      modal.querySelector('#btn-oss-pa-apply-cmd')?.addEventListener('click', () => {
        const val = modal.querySelector('#ta-oss-pa-optimized')?.value || '';
        this.applyTextToAiCommandBox(val);
      });

      // Tab 2: Diagram Prompt Builder
      let activePreset = 'flowchart';
      const refreshDiagramPrompt = () => {
        const extra = modal.querySelector('#input-oss-diagram-extra')?.value || '';
        const out = this.buildStandardizedDiagramPrompt(activePreset, extra);
        const outEl = modal.querySelector('#ta-oss-diagram-prompt-out');
        if (outEl) outEl.value = out;
      };
      modal.querySelectorAll('[data-diagram-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activePreset = btn.getAttribute('data-diagram-preset') || 'flowchart';
          refreshDiagramPrompt();
        });
      });
      modal.querySelector('#input-oss-diagram-extra')?.addEventListener('input', refreshDiagramPrompt);
      modal.querySelector('#btn-oss-dp-copy')?.addEventListener('click', () => {
        const val = modal.querySelector('#ta-oss-diagram-prompt-out')?.value || '';
        navigator.clipboard?.writeText?.(val).catch(() => {});
        showToast('Đã sao chép Khung Prompt Vẽ Biểu Đồ!', 'success');
      });
      modal.querySelector('#btn-oss-dp-apply')?.addEventListener('click', () => {
        const val = modal.querySelector('#ta-oss-diagram-prompt-out')?.value || '';
        this.applyTextToAiCommandBox(val);
      });
      modal.querySelector('#btn-oss-dp-test-compile')?.addEventListener('click', () => {
        const val = modal.querySelector('#ta-oss-diagram-prompt-out')?.value || '';
        close();
        NS.ossDiagramCompiler?.openStudio?.({
          tab: activePreset === 'json_graph' ? 'cytoscape' : 'mermaid',
          sourceText: val,
        });
      });

      // Tab 3: MiniSearch Fuzzy Search
      const runMiniSearch = async () => {
        if (hub?.isInstalled('minisearch')) await this.ensureMiniSearch(false);
        const q = modal.querySelector('#input-oss-ms-query')?.value || '';
        const res = this.fuzzySearch(q, { limit: 12 });
        const metaEl = modal.querySelector('#oss-ms-meta');
        if (metaEl) {
          metaEl.textContent = `Động cơ: ${res.engine} · Thời gian quét: ${res.durationMs} ms · ${res.results.length} kết quả / ${res.totalIndexed} mảnh dữ liệu`;
        }
        const listEl = modal.querySelector('#oss-ms-results');
        if (listEl) {
          if (!res.results.length) {
            listEl.innerHTML =
              '<div class="p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400">Chưa tìm thấy mảnh ngữ cảnh phù hợp. Hãy thêm nhân vật vào Story Bible hoặc viết vài dòng ở Tab 1.</div>';
          } else {
            listEl.innerHTML = res.results
              .map(
                (r, idx) => `
              <div class="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <span class="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold">${escHtml(r.badge)}</span>
                    <span class="font-bold text-white ml-1.5">${escHtml(r.title)}</span>
                  </div>
                  <button type="button" data-ms-insert-idx="${idx}" class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10.5px] font-bold shrink-0 cursor-pointer">+ Nạp vào Prompt</button>
                </div>
                <p class="text-[11px] text-zinc-300 leading-relaxed">${escHtml(r.snippet)}</p>
              </div>`
              )
              .join('');
            listEl.querySelectorAll('[data-ms-insert-idx]').forEach((btn) => {
              btn.addEventListener('click', () => {
                const hit = res.results[Number(btn.getAttribute('data-ms-insert-idx'))];
                if (!hit) return;
                const ta = modal.querySelector('#ta-oss-pa-original');
                if (ta) {
                  ta.value = `${ta.value ? ta.value + '\n' : ''}- [${hit.badge}] ${hit.title}: ${hit.snippet}`;
                }
                switchTab('prompt');
                runAudit();
                showToast('Đã nạp mảnh ngữ cảnh vào khung kiểm chuẩn Prompt!', 'success');
              });
            });
          }
          NS.i18n?.translateElement?.(listEl);
        }
      };

      modal.querySelector('#btn-oss-ms-search')?.addEventListener('click', runMiniSearch);
      modal.querySelector('#input-oss-ms-query')?.addEventListener('input', runMiniSearch);
      modal.querySelector('#btn-oss-ms-upgrade')?.addEventListener('click', async () => {
        const ok = await this.ensureMiniSearch(true);
        if (ok) runMiniSearch();
      });

      // Tab 4: Markdown <-> HTML Clean + XSS
      modal.querySelector('#btn-oss-md-to-html')?.addEventListener('click', async () => {
        if (hub?.isInstalled('marked_turndown') || hub?.isInstalled('dompurify')) {
          await this.ensureMarkdownAndSanitizer(false);
        }
        const src = modal.querySelector('#ta-oss-md-input')?.value || '';
        const safeHtml = this.markdownToSafeHtml(src);
        const outEl = modal.querySelector('#ta-oss-md-output');
        if (outEl) outEl.value = safeHtml;
        const pv = modal.querySelector('#oss-md-preview');
        if (pv) pv.innerHTML = safeHtml;
      });
      modal.querySelector('#btn-oss-html-to-md')?.addEventListener('click', async () => {
        if (hub?.isInstalled('marked_turndown') || hub?.isInstalled('dompurify')) {
          await this.ensureMarkdownAndSanitizer(false);
        }
        const src = modal.querySelector('#ta-oss-md-input')?.value || '';
        const cleanMd = this.htmlToCleanMarkdown(src);
        const outEl = modal.querySelector('#ta-oss-md-output');
        if (outEl) outEl.value = cleanMd;
        const pv = modal.querySelector('#oss-md-preview');
        if (pv) pv.textContent = cleanMd;
      });
      modal.querySelector('#btn-oss-md-upgrade')?.addEventListener('click', async () => {
        await this.ensureMarkdownAndSanitizer(true);
      });
      modal.querySelector('#btn-oss-md-insert-chapter')?.addEventListener('click', () => {
        const val = String(modal.querySelector('#ta-oss-md-output')?.value || '').trim();
        const editor = document.getElementById('textarea-chapter-content');
        if (!val || !editor) return;
        const plain = val.includes('<') ? this.htmlToCleanMarkdown(val) : val;
        editor.value = editor.value ? `${editor.value}\n\n${plain}` : plain;
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        showToast('Đã chèn nội dung sạch vào Bàn viết Tab 1!', 'success');
      });

      // Khởi tạo dữ liệu ban đầu
      switchTab(initialTab);
      refreshDiagramPrompt();
      runAudit();
      runMiniSearch();
      return modal;
    }

    // ------------------------------------------------------------------------
    // F. MODAL SO SÁNH BẢN NHÁP CẤP KÝ TỰ & BẢN VÁ NÉN (MOD 10 & MOD 11)
    // ------------------------------------------------------------------------
    openCharDiffStudioModal(oldTextArg = null, newTextArg = null) {
      document.getElementById('modal-noir-oss-diff-studio')?.remove();

      const editorVal = String(document.getElementById('textarea-chapter-content')?.value || '');
      const aiOutVal =
        String(document.getElementById('s20-quad-output-textarea')?.value || '').trim() ||
        String(document.getElementById('tab3-rich-output-editor')?.innerText || '').trim();

      const initOld = oldTextArg != null ? String(oldTextArg) : editorVal;
      const initNew = newTextArg != null ? String(newTextArg) : aiOutVal || editorVal;

      const modal = document.createElement('div');
      modal.id = 'modal-noir-oss-diff-studio';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('data-at-id', 'modal-oss-diff-studio');
      modal.className =
        'fixed inset-0 z-[2147483610] bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 text-zinc-100';
      modal.style.cssText =
        'position:fixed;inset:0;width:100%;max-width:100vw;height:100dvh;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';

      const hub = getHub();
      const dmpReady = !!(getDmpCtor() || hub?.isInstalled('diff_match_patch'));

      modal.innerHTML = `
        <div class="w-full max-w-4xl max-h-[94dvh] rounded-2xl border border-indigo-500/50 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden min-w-0">
          <div class="px-3.5 sm:px-4 py-3 border-b border-zinc-800 bg-zinc-900 flex items-center justify-between gap-2 shrink-0 min-w-0">
            <div class="min-w-0">
              <h3 class="text-sm sm:text-base font-bold text-indigo-300 truncate">🔬 Đối Chiếu Bản Nháp Cấp Ký Tự &amp; Bản Vá Nén (Mod 10/11)</h3>
              <p class="text-[11px] text-zinc-400 truncate">Động cơ diff-match-patch (Apache-2.0) · Tiết kiệm dung lượng lưu lịch sử 5–10 lần</p>
            </div>
            <button type="button" id="btn-oss-diff-close" data-at-expect="closes:#modal-noir-oss-diff-studio" class="px-3 py-1.5 min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shrink-0 cursor-pointer">✕ Đóng</button>
          </div>

          <div class="px-3 py-2 border-b border-zinc-800 bg-zinc-900/70 shrink-0 min-w-0 overflow-hidden">
            <div class="noir-m-scroll-x w-full max-w-full min-w-0 flex items-center gap-1.5">
              <button type="button" id="btn-oss-diff-run" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer">⚡ So sánh &amp; Tạo Patch</button>
              <button type="button" id="btn-oss-diff-upgrade" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-amber-300 text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer">${dmpReady ? '✅ diff-match-patch sẵn sàng' : '⬇️ Cài diff-match-patch (24 KB)'}</button>
              <button type="button" id="btn-oss-diff-copy-patch" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer">📋 Chép Bản Vá (Patch)</button>
            </div>
          </div>

          <div class="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 space-y-3 text-xs min-w-0">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div class="space-y-1">
                <label class="font-bold text-zinc-300">📄 Bản gốc (Bản thảo Tab 1 / Phiên bản cũ):</label>
                <textarea id="ta-oss-diff-old" rows="5" class="w-full p-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100 text-xs leading-relaxed">${escHtml(initOld)}</textarea>
              </div>
              <div class="space-y-1">
                <label class="font-bold text-emerald-300">✨ Bản mới (Đầu ra AI Tab 3 / Bản chỉnh sửa):</label>
                <textarea id="ta-oss-diff-new" rows="5" class="w-full p-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100 text-xs leading-relaxed">${escHtml(initNew)}</textarea>
              </div>
            </div>

            <div id="oss-diff-metrics" class="p-2.5 rounded-xl bg-zinc-900 border border-indigo-500/35 text-[11.5px] text-cyan-200 font-bold"></div>

            <div class="space-y-1">
              <div class="font-bold text-zinc-300">🔍 Kết quả đối chiếu từng ký tự/câu:</div>
              <div id="oss-diff-stage" class="p-3 rounded-xl bg-zinc-900 border border-zinc-800 max-h-56 overflow-y-auto text-xs leading-relaxed whitespace-pre-wrap break-words"></div>
            </div>

            <div class="space-y-1">
              <div class="font-bold text-amber-300">🗜️ Mã Bản Vá Nén (Compact Patch cho Cỗ máy thời gian Mod 10):</div>
              <textarea id="ta-oss-diff-patch" rows="3" readonly class="w-full p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-amber-200 font-monoCode text-[11px]"></textarea>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(modal);
      NS.i18n?.translateElement?.(modal);

      const close = () => modal.remove();
      modal.querySelector('#btn-oss-diff-close')?.addEventListener('click', close);
      modal.addEventListener('click', (e) => {
        if (e.target === modal) close();
      });

      const runDiff = async () => {
        if (hub?.isInstalled('diff_match_patch')) await this.ensureDiffMatchPatch(false);
        const a = modal.querySelector('#ta-oss-diff-old')?.value || '';
        const b = modal.querySelector('#ta-oss-diff-new')?.value || '';
        const diff = this.renderCharDiffHtml(a, b);
        const patch = this.createCompactPatch(a, b);

        const metrics = modal.querySelector('#oss-diff-metrics');
        if (metrics) {
          metrics.textContent = `Động cơ: ${diff.engine} · Thêm +${diff.stats.addedChars} ký tự · Xóa -${diff.stats.deletedChars} ký tự · Khác biệt ${diff.stats.changeRatio}% · Patch gọn hơn ${patch.compressionFactor}x (${patch.patchBytes}/${patch.rawBytes} byte)`;
        }
        const stage = modal.querySelector('#oss-diff-stage');
        if (stage) stage.innerHTML = diff.html;
        const patchTa = modal.querySelector('#ta-oss-diff-patch');
        if (patchTa) patchTa.value = patch.patchText;
      };

      modal.querySelector('#btn-oss-diff-run')?.addEventListener('click', runDiff);
      modal.querySelector('#btn-oss-diff-upgrade')?.addEventListener('click', async () => {
        const ok = await this.ensureDiffMatchPatch(true);
        if (ok) runDiff();
      });
      modal.querySelector('#btn-oss-diff-copy-patch')?.addEventListener('click', () => {
        const val = modal.querySelector('#ta-oss-diff-patch')?.value || '';
        navigator.clipboard?.writeText?.(val).catch(() => {});
        showToast('Đã sao chép bản vá nén Patch!', 'success');
      });

      runDiff();
      return modal;
    }

    // ------------------------------------------------------------------------
    // G. TÍCH HỢP NHẸ NHÀNG VÀO MOD 07, 10, 11, 12, 16, 17, 18, 23 (0 PHÁ VỠ)
    // ------------------------------------------------------------------------
    patchMod10AndMod11Helpers() {
      // Bổ sung tiện ích diff/patch lên NS.aiDiff & NS.versionVault mà không phá method gốc
      if (NS.aiDiff && !NS.aiDiff.computeOssCharDiff) {
        NS.aiDiff.computeOssCharDiff = (oldT, newT) => this.computeCharDiff(oldT, newT);
        NS.aiDiff.openOssCharDiffStudio = (oldT, newT) => this.openCharDiffStudioModal(oldT, newT);
      }
      if (NS.versionVault && !NS.versionVault.createOssCompactPatch) {
        NS.versionVault.createOssCompactPatch = (oldT, newT) => this.createCompactPatch(oldT, newT);
        NS.versionVault.applyOssCompactPatch = (oldT, p) => this.applyCompactPatch(oldT, p);
      }
      if (NS.rag && !NS.rag.fuzzySearchOss) {
        NS.rag.fuzzySearchOss = (query, opts) => this.fuzzySearch(query, opts);
      }
    }

    injectWorkspaceEntryButtons() {
      // 1) Thanh Đầu Ra AI Tab 3 (#tab3-unified-output-topbar): nút Sơ đồ Mermaid & Trợ lý Prompt OSS
      const tab3Topbar = document.getElementById('tab3-unified-output-topbar');
      if (tab3Topbar && !document.getElementById('btn-tab3-oss-prompt-assistant')) {
        const btnWrap = tab3Topbar.lastElementChild;
        if (btnWrap) {
          const btnPrompt = document.createElement('button');
          btnPrompt.type = 'button';
          btnPrompt.id = 'btn-tab3-oss-prompt-assistant';
          btnPrompt.setAttribute('data-at-id', 'tab3-oss-prompt-assistant');
          btnPrompt.className =
            'px-2.5 py-1.5 rounded-xl border border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 font-bold text-xs transition cursor-pointer';
          btnPrompt.textContent = '🧠 Trợ lý Prompt OSS';
          btnPrompt.addEventListener('click', () => this.openPromptAssistantModal('prompt'));

          const btnDiagram = document.createElement('button');
          btnDiagram.type = 'button';
          btnDiagram.id = 'btn-tab3-oss-diagram-studio';
          btnDiagram.setAttribute('data-at-id', 'tab3-oss-diagram-studio');
          btnDiagram.className =
            'px-2.5 py-1.5 rounded-xl border border-cyan-500/45 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 font-bold text-xs transition cursor-pointer';
          btnDiagram.textContent = '🎨 Biên dịch Biểu đồ';
          btnDiagram.addEventListener('click', () => {
            NS.ossDiagramCompiler?.openStudio?.({ tab: 'mermaid', autoScanTab3: true });
          });

          btnWrap.appendChild(btnPrompt);
          btnWrap.appendChild(btnDiagram);
          NS.i18n?.translateElement?.(btnWrap);
        }
      }

      // 2) Thanh soạn thảo Câu lệnh AI (#cmd-rich-editor-toolbar)
      const cmdToolbar = document.getElementById('cmd-rich-editor-toolbar');
      if (cmdToolbar && !document.getElementById('btn-cmd-oss-prompt-helper')) {
        const rightGroup = cmdToolbar.lastElementChild;
        if (rightGroup) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.id = 'btn-cmd-oss-prompt-helper';
          btn.setAttribute('data-at-id', 'cmd-oss-prompt-helper');
          btn.className =
            'px-2 py-0.5 rounded-lg border border-cyan-500/45 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 font-bold text-[10px] cursor-pointer';
          btn.textContent = '🧠 Trợ lý Prompt & Sơ đồ';
          btn.addEventListener('click', () => this.openPromptAssistantModal('prompt'));
          rightGroup.appendChild(btn);
          NS.i18n?.translateElement?.(btn);
        }
      }

      // 3) Thanh Duyệt AI Diff Tab 1 (#ai-diff-review-toolbar)
      const diffToolbar = document.getElementById('ai-diff-review-toolbar');
      if (diffToolbar && !document.getElementById('btn-tab1-oss-char-diff')) {
        const actionBox = diffToolbar.lastElementChild;
        if (actionBox) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.id = 'btn-tab1-oss-char-diff';
          btn.setAttribute('data-at-id', 'tab1-oss-char-diff');
          btn.className =
            'px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow transition cursor-pointer';
          btn.textContent = '🔬 Diff Ký Tự OSS';
          btn.addEventListener('click', () => this.openCharDiffStudioModal());
          actionBox.appendChild(btn);
          NS.i18n?.translateElement?.(btn);
        }
      }

      // 4) Đầu trang Story Bible Tab 4: Thanh Tìm Mờ MiniSearch & Nút Bản Đồ Quan Hệ Cytoscape
      const bibleView = document.getElementById('s10-story-bible-main-view');
      if (bibleView && !document.getElementById('tab4-oss-cluster1-bar')) {
        const bar = document.createElement('div');
        bar.id = 'tab4-oss-cluster1-bar';
        bar.className =
          'w-full max-w-full min-w-0 overflow-hidden p-3 rounded-2xl border border-emerald-500/40 bg-zinc-900/90 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5';
        bar.innerHTML = `
          <div class="flex items-center gap-2 flex-1 min-w-0">
            <input type="text" id="input-tab4-oss-minisearch" class="flex-1 min-w-0 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-zinc-100 text-xs focus:outline-none focus:border-emerald-400" placeholder="🔍 Tìm mờ Story Bible & Chương (MiniSearch < 5ms, gõ không dấu vẫn ra)..." />
          </div>
          <div class="w-full sm:w-auto max-w-full min-w-0 flex flex-wrap items-center gap-1.5 shrink-0">
            <button type="button" id="btn-tab4-oss-minisearch-go" data-at-id="tab4-oss-minisearch-go" class="px-3 py-2 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shrink-0 cursor-pointer">🔍 Tìm mờ</button>
            <button type="button" id="btn-tab4-oss-cytoscape" data-at-id="tab4-oss-cytoscape" class="px-3 py-2 min-h-[36px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shrink-0 cursor-pointer">🕸️ Mạng Nhân Vật (Cytoscape)</button>
            <button type="button" id="btn-tab4-oss-prompt-assist" data-at-id="tab4-oss-prompt-assist" class="px-3 py-2 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-cyan-300 font-bold text-xs shrink-0 cursor-pointer">🧠 Trợ lý Prompt</button>
          </div>
        `;
        const firstChild = bibleView.firstElementChild;
        if (firstChild && firstChild.nextSibling) {
          bibleView.insertBefore(bar, firstChild.nextSibling);
        } else {
          bibleView.appendChild(bar);
        }
        NS.i18n?.translateElement?.(bar);

        bar.querySelector('#btn-tab4-oss-minisearch-go')?.addEventListener('click', () => {
          const q = bar.querySelector('#input-tab4-oss-minisearch')?.value || '';
          const m = this.openPromptAssistantModal('minisearch');
          const inp = m?.querySelector('#input-oss-ms-query');
          if (inp && q) {
            inp.value = q;
            inp.dispatchEvent(new Event('input', { bubbles: true }));
          }
        });
        bar.querySelector('#input-tab4-oss-minisearch')?.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            bar.querySelector('#btn-tab4-oss-minisearch-go')?.click();
          }
        });
        bar.querySelector('#btn-tab4-oss-cytoscape')?.addEventListener('click', () => {
          NS.ossDiagramCompiler?.openStudio?.({ tab: 'cytoscape' });
        });
        bar.querySelector('#btn-tab4-oss-prompt-assist')?.addEventListener('click', () => {
          this.openPromptAssistantModal('prompt');
        });
      }

      // 5) Mode 5 Vẽ Biểu Đồ (#mode5-plot-diagram-studio): Thẻ kích hoạt Mermaid + Cytoscape OSS
      const mode5 = document.getElementById('mode5-plot-diagram-studio');
      if (mode5 && !document.getElementById('mode5-oss-diagram-compiler-banner')) {
        const banner = document.createElement('div');
        banner.id = 'mode5-oss-diagram-compiler-banner';
        banner.className =
          'w-full max-w-full min-w-0 overflow-hidden p-3.5 rounded-2xl border-2 border-indigo-500/50 bg-gradient-to-r from-indigo-950/60 via-zinc-900 to-cyan-950/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 shadow-lg';
        banner.innerHTML = `
          <div class="min-w-0 space-y-0.5">
            <div class="text-xs sm:text-sm font-bold text-indigo-200">🧩 Trình Biên Dịch Biểu Đồ OSS (Mermaid.js &amp; Cytoscape.js)</div>
            <p class="text-[11px] text-zinc-300">Tự quét khối mã Markdown/Mermaid và JSON quan hệ từ đầu ra AI để dựng Flowchart, Timeline, Mindmap, State &amp; Mạng Nhân Vật kéo thả xuất SVG/PNG nét cao.</p>
          </div>
          <div class="w-full sm:w-auto max-w-full min-w-0 flex flex-wrap items-center gap-1.5 shrink-0">
            <button type="button" id="btn-mode5-open-oss-mermaid" data-at-id="mode5-oss-mermaid" class="px-3 py-2 min-h-[36px] rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shrink-0 cursor-pointer">🎨 Biên dịch Mermaid</button>
            <button type="button" id="btn-mode5-open-oss-cytoscape" data-at-id="mode5-oss-cytoscape" class="px-3 py-2 min-h-[36px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shrink-0 cursor-pointer">🕸️ Mạng Nhân Vật</button>
            <button type="button" id="btn-mode5-open-diagram-prompt" data-at-id="mode5-oss-diagram-prompt" class="px-3 py-2 min-h-[36px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-emerald-300 font-bold text-xs shrink-0 cursor-pointer">📐 Khung Prompt Biểu Đồ</button>
          </div>
        `;
        mode5.insertBefore(banner, mode5.firstElementChild);
        NS.i18n?.translateElement?.(banner);

        banner.querySelector('#btn-mode5-open-oss-mermaid')?.addEventListener('click', () => {
          NS.ossDiagramCompiler?.openStudio?.({ tab: 'mermaid', autoScanTab3: true });
        });
        banner.querySelector('#btn-mode5-open-oss-cytoscape')?.addEventListener('click', () => {
          NS.ossDiagramCompiler?.openStudio?.({ tab: 'cytoscape' });
        });
        banner.querySelector('#btn-mode5-open-diagram-prompt')?.addEventListener('click', () => {
          this.openPromptAssistantModal('diagram_prompt');
        });
      }
    }
  }

  const writingEngine = new NoirOssCluster1WritingEngine();
  NS.ossWriting = writingEngine;
  globalScope.NoirOssWriting = writingEngine;
  NS.DIAGRAM_PROMPT_PRESETS = DIAGRAM_PROMPT_PRESETS;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => writingEngine.init());
    } else {
      writingEngine.init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
