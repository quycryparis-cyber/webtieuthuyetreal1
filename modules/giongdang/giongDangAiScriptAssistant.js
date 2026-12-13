/**
 * ============================================================================
 * 🎬 GIỌNG ĐĂNG — TRỢ LÝ ĐẠO DIỄN AI 6 NGÔN NGỮ "MỘT ĐƯỜNG COPY – DÁN NỐI TIẾP" (v234)
 * (modules/giongdang/giongDangAiScriptAssistant.js)
 * ============================================================================
 * SPEC-BNS-MOD55-BG-v230 · Gates G2, G3, G4:
 *   - `countWordsMultilingual(text, lang)`: đếm chuẩn từ/ký tự cho 6 ngôn ngữ
 *     (`vi, zh-CN, zh-TW, en, ja, ko`), bỏ qua mọi thẻ `[MÃ]`, `[hit]`, `^`.
 *   - `splitIntoSentenceSafeParts(rawText, lang, opts)`: chia chương siêu dài tới 70.000 từ
 *     với độ co giãn ±12%, KHÔNG cắt ngang câu, KHÔNG xé đôi lời thoại trong ngoặc kép
 *     (`"..."`, `“...”`, `「...」`, `『...』`), giữ nguyên 100% chữ & trích 2 câu neo cuối Phần k-1!
 *   - `buildPromptForPart(draft, partIndex, opts)`: sinh câu lệnh tự chứa văn bản (Init / Continue)
 *     theo đúng 6 ngôn ngữ, Chế độ A/B, 9 phong cách `[KE]..[THO]`, phân vai `|nu`, nhấn `^...^`,
 *     nghỉ `[nghi]`/`[nghi_dai]` & 6 nhãn sinh học có luật chống hen suyễn.
 *   - `cleanAiPastedOutput(rawPaste, anchorText)`: dọn lời chào mở đầu/kết thúc, code fence
 *     và câu neo bị AI lặp lại chỉ bằng 1 chạm.
 *   - `validatePartIntegrity(origText, pastedText, lang)`: kiểm duyệt toàn vẹn `[-10%, +18%]`
 *     (`0.90 <= ratio <= 1.18`), cảnh báo ngay nếu AI tóm tắt thiếu chữ hoặc viết thừa giải thích.
 *   - Lưu nháp bền vững trong IndexedDB (`BiNovelAiScriptDrafts_v1` + tương thích Vault v3) để
 *     F5 / đóng app giữa Phần 3/6 mở lại làm tiếp đúng Phần 4/6!
 *   - Tái sử dụng trực tiếp `NS.geminiBridge.copyPromptAndOpenGemini`, `copyTextToClipboard`,
 *     `NS.geminiSplitBridge.launchExternalSplitWindow`, `watchClipboardReturn` & `[data-ai-prompt-cta="true"]`.
 * ============================================================================
 */
(function initGiongDangAiScriptAssistant(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const DRAFT_DB_NAME = 'BiNovelAiScriptDrafts_v1';
  const DRAFT_STORE = 'ai_script_drafts';
  const MODAL_ID = 'modal-gd-ai-script-assistant';

  const TARGET_UNITS_BY_LANG = Object.freeze({
    vi: 1800,
    en: 1500,
    'zh-CN': 2500,
    'zh-TW': 2500,
    ja: 2500,
    ko: 1600,
  });

  const ELASTICITY_RATIO = 0.12;
  const INTEGRITY_MIN_RATIO = 0.90;
  const INTEGRITY_MAX_RATIO = 1.18;
  const OVERLAP_ANCHOR_SENTENCES = 2;

  const VALID_STYLE_CODES = new Set(['KE', 'HOI', 'MIA', 'CANG', 'THAM', 'HAO', 'LIET', 'CHAC', 'THO']);

  const PHONETIC_MODE_GUIDE = Object.freeze({
    vi: {
      A: 'CHẾ ĐỘ A (Việt hóa tự nhiên): Phiên âm từ mượn tiếng Anh, thương hiệu, số giờ và đơn vị đo sang cách đọc tiếng Việt mượt mà (VD: Wave Alpha -> Uây An pha, decal -> đề can, 11h30 -> mười một giờ ba mươi, 80km/h -> tám mươi ki lô mét trên giờ).',
      B: 'CHẾ ĐỘ B (Giữ từ gốc học ngoại ngữ): Giữ nguyên chính tả từ tiếng Anh / thuật ngữ ngoại ngữ trong câu, chỉ mở rộng số giờ và đơn vị đo.',
    },
    'zh-CN': {
      A: 'CHẾ ĐỘ A (Tiếng Trung Giản thể chuẩn Đại lục): Giữ tiếng Trung Giản thể mượt mà; chuyển từ mượn Latinh/đơn vị sang cách đọc phổ thông Đại lục (VD: Wi-Fi -> 无线网, 80km/h -> 八十公里每小时).',
      B: 'CHẾ ĐỘ B (Học ngoại ngữ): Giữ nguyên từ tiếng Anh xen kẽ, chỉ chuẩn hóa số liệu và đơn vị đo sang tiếng Trung Giản thể.',
    },
    'zh-TW': {
      A: 'CHẾ ĐỘ A (Tiếng Trung Phồn thể chuẩn Đài Loan): Dùng từ vựng & cách đọc chuẩn Đài Loan (軟體, 網路, 公車, 影片, 公里每小時).',
      B: 'CHẾ ĐỘ B (Học ngoại ngữ): Giữ nguyên từ tiếng Anh xen kẽ, chuẩn hóa số liệu & đơn vị theo chuẩn Phồn thể Đài Loan.',
    },
    en: {
      A: 'CHẾ ĐỘ A (Tiếng Anh tự nhiên): Mở rộng viết tắt, đơn vị đo, tiền tệ (e.g. -> for example, Dr. -> Doctor, km/h -> kilometers per hour) để đọc tự nhiên như diễn viên lồng tiếng bản xứ.',
      B: 'CHẾ ĐỘ B (Bảo toàn tên riêng): Giữ nguyên tên riêng nước ngoài, chỉ mở rộng ký hiệu viết tắt và đơn vị đo.',
    },
    ja: {
      A: 'CHẾ ĐỘ A (Tiếng Nhật tự nhiên): Chuyển từ mượn Latinh sang Katakana tự nhiên theo chuẩn Nhật (Wi-Fi -> ワイファイ, cafe -> カフェ) và đọc rõ đơn vị đo.',
      B: 'CHẾ ĐỘ B (Học ngoại ngữ): Giữ nguyên từ tiếng Anh thông dụng trong câu tiếng Nhật, chỉ chuyển đơn vị đo và viết tắt.',
    },
    ko: {
      A: 'CHẾ ĐỘ A (Tiếng Hàn tự nhiên): Chuyển từ mượn ngoại lai sang Hangul chuẩn 외래어 표기법 (Wi-Fi -> 와이파이, cafe -> 카페) và đọc rõ đơn vị đo.',
      B: 'CHẾ ĐỘ B (Học ngoại ngữ): Giữ nguyên từ tiếng Anh xen kẽ, chỉ chuẩn hóa viết tắt và đơn vị đo sang tiếng Hàn.',
    },
  });

  const _memDrafts = new Map();
  let _draftDbPromise = null;

  function tr(s) {
    return typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || '');
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normLang(lang) {
    if (NS.giongDangLangPicker?.normalizeLang6) return NS.giongDangLangPicker.normalizeLang6(lang);
    const s = String(lang || 'vi').trim().toLowerCase();
    if (s === 'zh-tw' || s === 'zh_tw' || s === 'zh-hant' || s === 'tw') return 'zh-TW';
    if (s.startsWith('zh')) return 'zh-CN';
    if (s.startsWith('en')) return 'en';
    if (s.startsWith('ja') || s === 'jp') return 'ja';
    if (s.startsWith('ko') || s === 'kr') return 'ko';
    return 'vi';
  }

  function fastContentHash(str) {
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    const s = String(str || '').normalize('NFC').trim();
    for (let i = 0; i < s.length; i += 1) {
      const c = s.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (c + i) & 0xffff;
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
  }

  function makeDraftKey(sourceModule, docId, lang, rawText) {
    return `${String(sourceModule || 'generic')}:${String(docId || 'doc')}:${normLang(lang)}:${fastContentHash(rawText)}`;
  }

  /**
   * Đếm số đơn vị nói chuẩn hóa cho đủ 6 ngôn ngữ (loại bỏ sạch mọi nhãn đạo diễn `[...]`, `^`).
   */
  function countWordsMultilingual(text, lang = 'vi') {
    const clean = String(text || '')
      .replace(/\[[A-Za-z0-9_|]{2,20}\]/g, ' ')
      .replace(/\^/g, '')
      .trim();
    if (!clean) return 0;
    const nl = normLang(lang);
    if (nl === 'zh-CN' || nl === 'zh-TW' || nl === 'ja') {
      const cjk = clean.match(/[\u4e00-\u9fff\u3040-\u30ff]/g) || [];
      const latin = clean.match(/[A-Za-z0-9]+/g) || [];
      return cjk.length + latin.length;
    }
    const words = clean.match(/[^\s,.;:!?…"'()\[\]—–\-。，！？、；：「」『』《》]+/g) || [];
    return words.length;
  }

  /**
   * Tách văn bản thành danh sách câu bảo toàn 100% ký tự & KHÔNG cắt ngang bên trong ngoặc thoại!
   */
  function splitParagraphIntoAtomicSentences(paragraph) {
    const text = String(paragraph || '');
    if (!text.trim()) return [];

    const out = [];
    let start = 0;
    let inAsciiQuote = false;
    let curlyDepth = 0;
    let cjkQuoteDepth = 0;

    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (ch === '"') {
        inAsciiQuote = !inAsciiQuote;
      } else if (ch === '“') {
        curlyDepth += 1;
      } else if (ch === '”') {
        curlyDepth = Math.max(0, curlyDepth - 1);
      } else if (ch === '「' || ch === '『' || ch === '《') {
        cjkQuoteDepth += 1;
      } else if (ch === '」' || ch === '』' || ch === '》') {
        cjkQuoteDepth = Math.max(0, cjkQuoteDepth - 1);
      }

      const isEndPunct = ch === '.' || ch === '!' || ch === '?' || ch === '…' || ch === '。' || ch === '！' || ch === '？';
      if (!isEndPunct) continue;

      // Gộp các dấu câu kết thúc liên tiếp (VD: "?!", "...", "。”")
      let j = i;
      while (j + 1 < text.length && /[.!?…。！？"”」』》)\]]/.test(text[j + 1])) {
        const nextC = text[j + 1];
        if (nextC === '"') inAsciiQuote = !inAsciiQuote;
        else if (nextC === '”') curlyDepth = Math.max(0, curlyDepth - 1);
        else if (nextC === '」' || nextC === '』' || nextC === '》') cjkQuoteDepth = Math.max(0, cjkQuoteDepth - 1);
        j += 1;
      }

      // Chỉ cắt câu khi đang NGOÀI mọi ngoặc thoại và phía sau là khoảng trắng hoặc hết đoạn (hoặc dấu CJK)
      const insideQuote = inAsciiQuote || curlyDepth > 0 || cjkQuoteDepth > 0;
      const isCjkPunct = ch === '。' || ch === '！' || ch === '？';
      const nextChar = j + 1 < text.length ? text[j + 1] : '';
      const hasBoundaryAfter = !nextChar || /\s/.test(nextChar) || isCjkPunct;

      if (!insideQuote && hasBoundaryAfter) {
        const seg = text.slice(start, j + 1).trim();
        if (seg) out.push(seg);
        start = j + 1;
        while (start < text.length && /\s/.test(text[start])) start += 1;
        i = start - 1;
      } else {
        i = j;
      }
    }

    const tail = text.slice(start).trim();
    if (tail) out.push(tail);
    return out;
  }

  /**
   * SPEC Gate G3 — Chia văn bản dài (tới 70.000+ từ) thành N phần an toàn ranh giới câu (±12% co giãn),
   * kèm 2 câu neo cuối từ phần k-1 cho mỗi phần k >= 2 để giữ mạch cảm xúc liền lạc!
   */
  function splitIntoSentenceSafeParts(rawText, lang = 'vi', opts = {}) {
    const norm = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    const nl = normLang(lang);
    const targetUnits = Math.max(
      200,
      Number(opts.targetUnits || TARGET_UNITS_BY_LANG[nl] || 1800)
    );
    const maxUnits = Math.round(targetUnits * (1 + ELASTICITY_RATIO));
    const minTailUnits = Math.round(targetUnits * 0.25);

    if (!norm) return [];

    const totalUnits = countWordsMultilingual(norm, nl);
    if (totalUnits <= maxUnits) {
      return [
        {
          index: 0,
          rawText: norm,
          origWords: totalUnits,
          anchorText: '',
          aiOutput: '',
          cleanWords: 0,
          status: 'pending',
          updatedAt: Date.now(),
        },
      ];
    }

    // Chuyển từng đoạn thành khối câu nguyên tử (giữ dấu ngắt đoạn `\n\n`)
    const paragraphs = norm.split(/\n+/).map((p) => p.trim()).filter(Boolean);
    const atoms = [];
    for (let pIdx = 0; pIdx < paragraphs.length; pIdx += 1) {
      const sents = splitParagraphIntoAtomicSentences(paragraphs[pIdx]);
      for (let sIdx = 0; sIdx < sents.length; sIdx += 1) {
        atoms.push({
          text: sents[sIdx],
          units: countWordsMultilingual(sents[sIdx], nl),
          paraEnd: sIdx === sents.length - 1,
        });
      }
    }

    const parts = [];
    let curAtoms = [];
    let curUnits = 0;

    const flushPart = () => {
      if (!curAtoms.length) return;
      let built = '';
      for (let i = 0; i < curAtoms.length; i += 1) {
        built += curAtoms[i].text;
        if (i < curAtoms.length - 1) {
          built += curAtoms[i].paraEnd ? '\n\n' : ' ';
        }
      }
      parts.push({
        atoms: curAtoms.slice(),
        rawText: built.trim(),
        origWords: curUnits,
      });
      curAtoms = [];
      curUnits = 0;
    };

    for (let i = 0; i < atoms.length; i += 1) {
      const a = atoms[i];
      const projected = curUnits + a.units;
      if (curAtoms.length > 0 && projected > maxUnits) {
        // Ưu tiên cắt tại ranh giới đoạn nếu đang nằm trong khoảng [0.88T, 1.12T]
        flushPart();
      }
      curAtoms.push(a);
      curUnits += a.units;

      // Nếu đã đạt mục tiêu và đúng cuối đoạn văn -> cắt đẹp ngay tại cuối đoạn!
      if (curUnits >= targetUnits && a.paraEnd) {
        flushPart();
      }
    }
    flushPart();

    // Nếu phần cuối quá cụt (< 25% target) và ghép vào phần áp chót không vượt quá 1.24*target -> gộp gọn
    if (parts.length >= 2) {
      const last = parts[parts.length - 1];
      const prev = parts[parts.length - 2];
      if (last.origWords < minTailUnits && prev.origWords + last.origWords <= Math.round(targetUnits * 1.24)) {
        prev.atoms = prev.atoms.concat(last.atoms);
        prev.rawText = `${prev.rawText}\n\n${last.rawText}`;
        prev.origWords += last.origWords;
        parts.pop();
      }
    }

    return parts.map((p, idx) => {
      let anchorText = '';
      if (idx > 0) {
        const prevAtoms = parts[idx - 1].atoms || [];
        anchorText = prevAtoms
          .slice(-OVERLAP_ANCHOR_SENTENCES)
          .map((x) => x.text)
          .join(' ')
          .trim();
      }
      return {
        index: idx,
        rawText: p.rawText,
        origWords: countWordsMultilingual(p.rawText, nl),
        anchorText,
        aiOutput: '',
        cleanWords: 0,
        status: 'pending',
        updatedAt: Date.now(),
      };
    });
  }

  /**
   * Sinh câu lệnh Đạo diễn AI tự chứa văn bản cho Phần `partIndex` (Init nếu k=0, Continue kèm 2 câu neo nếu k>0).
   */
  function buildPromptForPart(draft, partIndex = 0, opts = {}) {
    const part = draft?.parts?.[partIndex];
    if (!part) return '';
    const nl = normLang(draft.lang || 'vi');
    const langMeta = NS.giongDangLangPicker?.LANG_MAP?.[nl] || { label: nl, nativeLabel: nl };
    const total = draft.parts.length;
    const partNum = partIndex + 1;
    const pMode = String(opts.phoneticMode || draft.phoneticMode || 'A').toUpperCase() === 'B' ? 'B' : 'A';
    const modeGuide = (PHONETIC_MODE_GUIDE[nl] || PHONETIC_MODE_GUIDE.vi)[pMode];
    const isContinue = partIndex > 0;

    const lines = [
      `Bạn là ĐẠO DIỄN THU ÂM SÁCH NÓI CHUYÊN NGHIỆP cho hệ thống Giọng Đăng (ngôn ngữ đích: ${langMeta.label} / ${langMeta.nativeLabel}).`,
      isContinue
        ? `Đây là PHẦN ${partNum}/${total} (TIẾP NỐI MẠCH TRUYỆN). Hãy giữ liền lạc 100% cảm xúc và nhân vật từ 2 câu neo bên dưới, KHÔNG viết lại 2 câu neo đó trong kết quả.`
        : `Đây là PHẦN ${partNum}/${total}. Hãy biên soạn KỊCH BẢN THU ÂM gắn thẻ ngữ khí & hơi thở sinh học cho toàn bộ văn bản bên dưới.`,
      '',
      '=== QUY TẮC BẮT BUỘC (TUYỆT ĐỐI KHÔNG VI PHẠM) ===',
      '1. GIỮ NGUYÊN 100% NỘI DUNG VĂN BẢN GỐC: Không tóm tắt, không cắt bớt câu, không viết thêm lời mở đầu/kết thúc, không giải thích. Chỉ xuất thẳng kịch bản từng dòng.',
      '2. GẮN ĐÚNG 1 MÃ PHONG CÁCH Ở ĐẦU MỖI CÂU/DÒNG trong đúng 9 mã sau:',
      '   - [KE] Kể chuyện điềm tĩnh | [HOI] Hỏi / Ngạc nhiên | [MIA] Mỉa mai / Lạnh lùng',
      '   - [CANG] Căng thẳng / Gấp gáp | [THAM] Thì thầm / Nội tâm | [HAO] Hào hứng / Rực rỡ',
      '   - [LIET] Liệt kê / Nhịp đều | [CHAC] Chắc nịch / Dứt khoát | [THO] Trầm lắng / Thở dài',
      '   - Nếu là lời thoại trực tiếp của nhân vật NỮ, ghi thêm hậu tố |nu (VD: [HOI|nu] "Anh đi đâu thế?").',
      '3. NHẤN TRỌNG ÂM & NGẮT NHỊP:',
      '   - Bọc từ khóa quan trọng cần nhấn nhẹ bằng dấu mũ ^từ nhấn^ (tối đa 1–2 cụm/câu).',
      '   - Chỉ dùng [nghi] (nghỉ 0.5s) hoặc [nghi_dai] (nghỉ 0.85s) ở chỗ chuyển cảnh/kịch tính.',
      '4. ÂM THANH SINH HỌC TỰ NHIÊN (LUẬT CHỐNG HEN SUYỄN):',
      '   - Chỉ dùng trong 6 thẻ: [hit], [hit_sau], [tho_dai], [cuoi_nhe], [moi_nhe], [ngap_ngung].',
      '   - TỐI ĐA 1 thẻ sinh học trong một câu, cách nhau ÍT NHẤT 2–3 câu mới dùng lại, KHÔNG BAO GIỜ chèn giữa từ ghép.',
      `5. QUY TẮC PHIÊN ÂM (${nl} · Chế độ ${pMode}):`,
      `   - ${modeGuide}`,
      '',
    ];

    if (isContinue && part.anchorText) {
      lines.push('--- 2 CÂU NEO CUỐI PHẦN TRƯỚC (CHỈ ĐỌC ĐỂ GIỮ MẠCH, KHÔNG VIẾT LẠI) ---');
      lines.push(part.anchorText);
      lines.push('');
    }

    lines.push(`<<<VAN_BAN_PHAN_${partNum}_${total}>>>`);
    lines.push(part.rawText);
    lines.push(`<<<HET_PHAN_${partNum}_${total}>>>`);

    return lines.join('\n');
  }

  /**
   * Dọn sạch lời chào AI, markdown fence và câu neo lặp lại chỉ trong 1 chạm.
   */
  function cleanAiPastedOutput(rawPaste, anchorText = '') {
    let s = String(rawPaste || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (!s) return '';

    // Bóc code block ```...``` nếu AI bọc toàn bộ trong fence
    const fenceMatch = s.match(/```(?:[a-zA-Z0-9_-]+)?\n([\s\S]*?)```/);
    if (fenceMatch && fenceMatch[1] && fenceMatch[1].trim().length > s.length * 0.55) {
      s = fenceMatch[1].trim();
    }

    const lines = s.split('\n');
    const styleLineRe = /^\s*\[(?:KE|HOI|MIA|CANG|THAM|HAO|LIET|CHAC|THO)(?:\|(?:nu|nam|female|male))?\]/i;
    const fillerStartRe = /^(?:chào bạn|dưới đây là|đây là kịch bản|mình đã|tôi đã|vâng|ok|sure|here is|below is|好的|以下是|了解|はい|네)/i;
    const fillerEndRe = /^(?:hy vọng|nếu bạn muốn|hãy gửi phần|bạn có muốn|chúc bạn|let me know|feel free|hope this|如果您需要|请继续|次のパート|다음 파트)/i;

    // Cắt dòng chào mở đầu cho tới dòng có mã [MÃ] đầu tiên (tối đa 5 dòng đầu)
    let startIdx = 0;
    const firstStyleIdx = lines.findIndex((ln, idx) => idx < 6 && styleLineRe.test(ln));
    if (firstStyleIdx > 0) {
      startIdx = firstStyleIdx;
    } else {
      while (startIdx < lines.length && startIdx < 4 && (!lines[startIdx].trim() || fillerStartRe.test(lines[startIdx].trim()))) {
        startIdx += 1;
      }
    }

    // Cắt dòng chúc/mời tiếp ở cuối (tối đa 4 dòng cuối)
    let endIdx = lines.length;
    while (endIdx > startIdx && lines.length - endIdx < 5) {
      const tailLn = lines[endIdx - 1].trim();
      if (!tailLn || fillerEndRe.test(tailLn) || /^[-=_*]{3,}$/.test(tailLn)) {
        endIdx -= 1;
      } else {
        break;
      }
    }

    let cleanedLines = lines.slice(startIdx, endIdx).map((ln) => ln.replace(/^<<<.*>>>$/g, '').trim()).filter(Boolean);

    // Nếu AI lỡ lặp lại câu neo ở dòng đầu tiên -> tự cắt bỏ câu neo trùng
    const normAnchor = String(anchorText || '').replace(/\s+/g, ' ').trim();
    if (normAnchor.length >= 20 && cleanedLines.length > 1) {
      const firstPlain = cleanedLines[0].replace(/\[[A-Za-z0-9_|]{2,20}\]/g, '').replace(/\^/g, '').replace(/\s+/g, ' ').trim();
      if (firstPlain && (normAnchor.includes(firstPlain) || firstPlain.includes(normAnchor.slice(0, 40)))) {
        cleanedLines = cleanedLines.slice(1);
      }
    }

    return cleanedLines.join('\n').trim();
  }

  /**
   * SPEC Gate G4 — Kiểm duyệt độ toàn vẹn đầu ra AI dán vào trong ngưỡng cứng [-10%, +18%] (0.90 .. 1.18).
   */
  function validatePartIntegrity(origText, pastedText, lang = 'vi', anchorText = '') {
    const cleaned = cleanAiPastedOutput(pastedText, anchorText);
    const origWords = countWordsMultilingual(origText, lang);
    const cleanWords = countWordsMultilingual(cleaned, lang);
    const ratio = origWords > 0 ? cleanWords / origWords : 0;

    const styleMatches = cleaned.match(/^\s*\[([A-Za-z_]{2,8})(?:\|(?:nu|nam|female|male))?\]/gm) || [];
    const validStyleCount = styleMatches.filter((m) => {
      const code = m.replace(/^\s*\[/, '').split(/[|\]]/)[0].toUpperCase();
      return VALID_STYLE_CODES.has(code);
    }).length;

    let status = 'done';
    let message = `✅ ${tr('Đạt chuẩn toàn vẹn')} (${Math.round(ratio * 100)}% · ${cleanWords}/${origWords})`;

    if (!cleaned || cleanWords === 0) {
      status = 'empty';
      message = `⚠️ ${tr('Chưa có nội dung kịch bản được dán.')}`;
    } else if (origWords >= 20 && ratio < INTEGRITY_MIN_RATIO) {
      status = 'warning_short';
      const pctDiff = Math.round((1 - ratio) * 100);
      message = `⚠️ ${tr('Thiếu khoảng')} ${pctDiff}% ${tr('nội dung')} (${cleanWords}/${origWords}) — ${tr('AI có thể đã tóm tắt hoặc cắt mất đoạn cuối! Kiểm tra lại hoặc bấm Tiếp tục vẫn dùng.')}`;
    } else if (origWords >= 20 && ratio > INTEGRITY_MAX_RATIO) {
      status = 'warning_long';
      const pctDiff = Math.round((ratio - 1) * 100);
      message = `⚠️ ${tr('Dư khoảng')} +${pctDiff}% ${tr('nội dung')} (${cleanWords}/${origWords}) — ${tr('Có thể còn lời giải thích thừa của AI. Hãy bấm Dọn lời chào 1 chạm!')}`;
    }

    return {
      ok: status === 'done',
      status,
      cleaned,
      origWords,
      cleanWords,
      ratio: Number(ratio.toFixed(3)),
      validStyleCount,
      missingStyleTags: validStyleCount === 0 && cleanWords > 0,
      message,
    };
  }

  // ==========================================================================
  // LƯU NHÁP BỀN VỮNG TRONG INDEXEDDB (KHÔNG MẤT KHI F5 / TẢI LẠI APP)
  // ==========================================================================
  function _openDraftDb() {
    if (_draftDbPromise) return _draftDbPromise;
    if (typeof global.indexedDB === 'undefined') return Promise.resolve(null);
    _draftDbPromise = new Promise((resolve) => {
      try {
        const req = global.indexedDB.open(DRAFT_DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(DRAFT_STORE)) {
            const st = db.createObjectStore(DRAFT_STORE, { keyPath: 'draftKey' });
            st.createIndex('by_doc', 'docId', { unique: false });
            st.createIndex('by_updated', 'updatedAt', { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_e) {
        resolve(null);
      }
    });
    return _draftDbPromise;
  }

  async function saveDraft(draft) {
    if (!draft || !draft.draftKey) return null;
    const doneParts = (draft.parts || []).filter((p) => p.status === 'done' || p.status === 'accepted_warning');
    const isComplete = (draft.parts || []).length > 0 && doneParts.length === draft.parts.length;
    const compiledScript = isComplete
      ? draft.parts.map((p) => String(p.aiOutput || '').trim()).filter(Boolean).join('\n')
      : '';
    const rec = {
      ...draft,
      doneCount: doneParts.length,
      totalParts: (draft.parts || []).length,
      isComplete,
      compiledScript,
      updatedAt: Date.now(),
    };
    _memDrafts.set(rec.draftKey, rec);
    if (NS.giongDangJobVault?.saveAiScriptDraft) {
      try { await NS.giongDangJobVault.saveAiScriptDraft(rec); return rec; } catch (_eV3) {}
    }
    try {
      const db = await _openDraftDb();
      if (db) {
        await new Promise((resolve, reject) => {
          const tx = db.transaction(DRAFT_STORE, 'readwrite');
          tx.objectStore(DRAFT_STORE).put(rec);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        });
      }
    } catch (_eDb) {}
    return rec;
  }

  async function loadDraft(draftKey) {
    if (!draftKey) return null;
    if (_memDrafts.has(draftKey)) return _memDrafts.get(draftKey);
    if (NS.giongDangJobVault?.getAiScriptDraft) {
      try {
        const v3Found = await NS.giongDangJobVault.getAiScriptDraft(draftKey);
        if (v3Found) {
          _memDrafts.set(draftKey, v3Found);
          return v3Found;
        }
      } catch (_eV3) {}
    }
    try {
      const db = await _openDraftDb();
      if (db) {
        const found = await new Promise((resolve) => {
          const tx = db.transaction(DRAFT_STORE, 'readonly');
          const req = tx.objectStore(DRAFT_STORE).get(draftKey);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        });
        if (found) {
          _memDrafts.set(draftKey, found);
          return found;
        }
      }
    } catch (_eDb) {}
    return null;
  }

  async function deleteDraft(draftKey) {
    if (!draftKey) return;
    _memDrafts.delete(draftKey);
    if (NS.giongDangJobVault?.deleteAiScriptDraft) {
      try { await NS.giongDangJobVault.deleteAiScriptDraft(draftKey); } catch (_eV3) {}
    }
    try {
      const db = await _openDraftDb();
      if (db) {
        await new Promise((resolve) => {
          const tx = db.transaction(DRAFT_STORE, 'readwrite');
          tx.objectStore(DRAFT_STORE).delete(draftKey);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        });
      }
    } catch (_eDb) {}
  }

  async function createOrResumeDraft(opts = {}) {
    const rawText = String(opts.rawText || '').trim();
    const lang = normLang(opts.lang || 'vi');
    const sourceModule = String(opts.sourceModule || 'voice_studio');
    const docId = String(opts.docId || 'doc');
    const draftKey = makeDraftKey(sourceModule, docId, lang, rawText);
    const existing = await loadDraft(draftKey);
    if (existing && Array.isArray(existing.parts) && existing.parts.length > 0) {
      return existing;
    }
    const parts = splitIntoSentenceSafeParts(rawText, lang, { targetUnits: opts.targetUnits });
    const draft = {
      draftKey,
      sourceModule,
      docId,
      title: String(opts.title || tr('Văn bản cần đọc')),
      lang,
      contextType: String(opts.contextType || 'novel'),
      phoneticMode: String(opts.phoneticMode || (opts.contextType === 'language_learning' ? 'B' : 'A')).toUpperCase(),
      contentHash: fastContentHash(rawText),
      totalUnits: countWordsMultilingual(rawText, lang),
      totalParts: parts.length,
      doneCount: 0,
      parts,
      compiledScript: '',
      isComplete: false,
      updatedAt: Date.now(),
    };
    return saveDraft(draft);
  }

  // ==========================================================================
  // CỬA SỔ NỔI TRỢ LÝ AI "MỘT ĐƯỜNG COPY – DÁN NỐI TIẾP" (UI TÁI SỬ DỤNG 100%)
  // ==========================================================================
  async function openAssistantModal(opts = {}) {
    if (typeof document === 'undefined') return null;
    const draft = await createOrResumeDraft(opts);
    if (!draft || !draft.parts.length) {
      NS.utils?.showToast?.(`⚠️ ${tr('Chưa có văn bản để biên soạn kịch bản AI.')}`, 'warning', 2600);
      return null;
    }

    document.getElementById(MODAL_ID)?.remove();

    let curIdx = draft.parts.findIndex((p) => p.status !== 'done' && p.status !== 'accepted_warning');
    if (curIdx < 0) curIdx = draft.parts.length - 1;

    const modal = document.createElement('div');
    modal.id = MODAL_ID;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('data-at-id', 'modal-gd-ai-script-assistant');
    modal.className = 'fixed inset-0 z-[2147483220] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto';

    let unwatchFocus = null;
    const cleanup = () => {
      try { if (typeof unwatchFocus === 'function') unwatchFocus(); } catch (_e) {}
      modal.remove();
    };

    const copyTextSafe = async (txt) => {
      if (NS.geminiBridge?.copyTextToClipboard) {
        return Boolean(await NS.geminiBridge.copyTextToClipboard(txt));
      }
      try {
        await global.navigator?.clipboard?.writeText?.(txt);
        return true;
      } catch (_e) {
        return false;
      }
    };

    const render = () => {
      const part = draft.parts[curIdx];
      const total = draft.parts.length;
      const doneCount = draft.parts.filter((p) => p.status === 'done' || p.status === 'accepted_warning').length;
      const allDone = doneCount === total;
      const promptText = buildPromptForPart(draft, curIdx, { phoneticMode: draft.phoneticMode });
      const langMeta = NS.giongDangLangPicker?.LANG_MAP?.[draft.lang] || { flag: '🌐', label: draft.lang };

      const chipsHtml = draft.parts.map((p, idx) => {
        const isCur = idx === curIdx;
        const isOk = p.status === 'done' || p.status === 'accepted_warning';
        const cls = isCur
          ? 'border-cyan-400 bg-cyan-600/35 text-white ring-1 ring-cyan-400/60'
          : isOk
            ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-200'
            : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-zinc-200';
        return `<button type="button" data-gd-ai-part="${idx}" class="px-2.5 py-1 min-h-[30px] rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${cls}">${isOk ? '✅' : '⏳'} ${esc(tr('Phần'))} ${idx + 1}/${total}</button>`;
      }).join('');

      modal.innerHTML = `
        <div class="my-auto w-full max-w-3xl max-h-[93dvh] rounded-2xl border-2 border-cyan-400/60 bg-zinc-950 text-zinc-100 shadow-2xl flex flex-col overflow-hidden">
          <!-- Header -->
          <div class="px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-cyan-950/90 via-zinc-900 to-violet-950/85 flex items-center justify-between gap-2 shrink-0">
            <div class="min-w-0 flex-1">
              <div class="text-sm sm:text-base font-extrabold text-cyan-200 leading-tight">🎬 ${esc(tr('Trợ Lý Đạo Diễn AI 6 Ngôn Ngữ (Miễn Phí)'))}</div>
              <div class="text-[11px] text-zinc-300 mt-0.5 truncate">${langMeta.flag} ${esc(tr(langMeta.label))} · ${esc(draft.title)} · ${draft.totalUnits.toLocaleString()} ${esc(tr('đơn vị'))} (${doneCount}/${total} ${esc(tr('phần xong'))})</div>
            </div>
            <button type="button" id="btn-gd-ai-close" data-at-id="btn-gd-ai-close" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer shrink-0">✕ ${esc(tr('Đóng'))}</button>
          </div>

          <!-- Body -->
          <div class="p-3.5 sm:p-4 overflow-y-auto flex-1 min-h-0 space-y-3">
            <!-- Stepper & Phonetic Mode -->
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5">${chipsHtml}</div>
              <div class="flex items-center gap-1.5 text-[11px]">
                <span class="text-zinc-400 font-bold">${esc(tr('Phiên âm'))}:</span>
                <button type="button" id="btn-gd-ai-mode-a" class="px-2 py-1 min-h-[28px] rounded-lg border font-bold cursor-pointer ${draft.phoneticMode === 'A' ? 'border-emerald-400 bg-emerald-600/30 text-emerald-100' : 'border-zinc-700 bg-zinc-900 text-zinc-400'}">${esc(tr('Chế độ A (Tự nhiên)'))}</button>
                <button type="button" id="btn-gd-ai-mode-b" class="px-2 py-1 min-h-[28px] rounded-lg border font-bold cursor-pointer ${draft.phoneticMode === 'B' ? 'border-sky-400 bg-sky-600/30 text-sky-100' : 'border-zinc-700 bg-zinc-900 text-zinc-400'}">${esc(tr('Chế độ B (Giữ từ gốc)'))}</button>
              </div>
            </div>

            <!-- Bước 1: Sao chép & Mở Gemini -->
            <div class="p-3 rounded-xl border border-cyan-500/40 bg-cyan-950/20 space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="text-xs font-extrabold text-cyan-200">1️⃣ ${esc(tr('Bước 1: Chép câu lệnh Phần'))} ${curIdx + 1}/${total} (${part.origWords.toLocaleString()} ${esc(tr('đơn vị'))}) ${esc(tr('& Gửi Gemini'))}</div>
                <button type="button" id="btn-gd-ai-toggle-preview" class="px-2.5 py-1 min-h-[28px] rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-[11px] font-bold text-zinc-200 cursor-pointer">👁 ${esc(tr('Xem trước câu lệnh'))}</button>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <button type="button" id="btn-gd-ai-copy-open" data-ai-prompt-cta="true" data-at-id="btn-gd-ai-copy-open" class="flex-1 sm:flex-initial px-4 py-2.5 min-h-[42px] rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 hover:from-cyan-400 hover:to-violet-500 text-white font-extrabold text-xs sm:text-sm cursor-pointer shadow-lg">📋 ${esc(tr('Sao chép lệnh Phần'))} ${curIdx + 1}/${total} ${esc(tr('& Mở Gemini'))}</button>
                <button type="button" id="btn-gd-ai-split-gemini" data-at-id="btn-gd-ai-split-gemini" class="px-3 py-2.5 min-h-[42px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-violet-400/50 text-violet-200 font-bold text-xs cursor-pointer">🪟 ${esc(tr('Chia đôi màn hình với Gemini'))}</button>
              </div>
              <pre id="gd-ai-prompt-preview" class="hidden max-h-44 overflow-y-auto p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-[11px] text-zinc-300 whitespace-pre-wrap break-words">${esc(promptText)}</pre>
            </div>

            <!-- Bước 2: Dán kết quả AI & Kiểm duyệt vẹn nguyên -->
            <div class="p-3 rounded-xl border border-emerald-500/40 bg-emerald-950/15 space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="text-xs font-extrabold text-emerald-200">2️⃣ ${esc(tr('Bước 2: Dán kịch bản AI trả về cho Phần'))} ${curIdx + 1}/${total}</div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <button type="button" id="btn-gd-ai-clean-filler" data-at-id="btn-gd-ai-clean-filler" class="px-2.5 py-1 min-h-[30px] rounded-lg bg-amber-600/30 hover:bg-amber-600/45 border border-amber-400/50 text-amber-100 text-[11px] font-bold cursor-pointer">✨ ${esc(tr('Dọn lời chào 1 chạm'))}</button>
                  <button type="button" id="btn-gd-ai-paste-clip" class="px-2.5 py-1 min-h-[30px] rounded-lg bg-emerald-600/30 hover:bg-emerald-600/45 border border-emerald-400/50 text-emerald-100 text-[11px] font-bold cursor-pointer">📥 ${esc(tr('Dán nhanh'))}</button>
                </div>
              </div>
              <div class="text-[11px] text-amber-200/90 bg-amber-950/35 border border-amber-500/35 rounded-lg px-2.5 py-1.5 leading-snug">
                📱 <strong>${esc(tr('Mẹo trên điện thoại (Samsung / Gboard / iOS)'))}:</strong> ${esc(tr('Bấm nút Sao chép ở cuối câu trả lời của Gemini rồi chạm giữ vào ô dưới chọn Dán để lấy đủ 100% dòng không bị cắt đoạn.'))}
              </div>
              <textarea id="ta-gd-ai-output" rows="7" class="w-full p-2.5 rounded-xl bg-zinc-950 border border-zinc-700 focus:border-emerald-400 text-xs sm:text-sm text-zinc-100 leading-relaxed focus:outline-none" placeholder="${esc(tr('Dán toàn bộ kịch bản có nhãn [KE], [CANG], ^từ nhấn^... mà Gemini vừa trả về vào đây...'))}">${esc(part.aiOutput || '')}</textarea>
              <div id="gd-ai-integrity-bar" class="text-xs font-bold min-h-[20px]"></div>
            </div>
          </div>

          <!-- Footer -->
          <div class="px-4 py-3 border-t border-zinc-800 bg-zinc-900/95 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <button type="button" id="btn-gd-ai-reset-draft" class="px-3 py-2 min-h-[38px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-300 text-xs font-bold cursor-pointer">🗑️ ${esc(tr('Làm lại từ đầu'))}</button>
            <div class="flex flex-wrap items-center gap-2 ml-auto">
              ${curIdx < total - 1
                ? `<button type="button" id="btn-gd-ai-save-next" data-at-id="btn-gd-ai-save-next" class="px-4 py-2 min-h-[40px] rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-extrabold text-xs sm:text-sm cursor-pointer shadow-lg">✅ ${esc(tr('Lưu Phần'))} ${curIdx + 1} ${esc(tr('& Chép sẵn Phần'))} ${curIdx + 2}</button>`
                : `<button type="button" id="btn-gd-ai-save-part" data-at-id="btn-gd-ai-save-part" class="px-3.5 py-2 min-h-[40px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer">💾 ${esc(tr('Lưu Phần'))} ${curIdx + 1}/${total}</button>`
              }
              <button type="button" id="btn-gd-ai-finish-play" data-at-id="btn-gd-ai-finish-play" class="${allDone ? '' : 'opacity-60'} px-4 py-2 min-h-[40px] rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white font-extrabold text-xs sm:text-sm cursor-pointer shadow-lg">🎙️ ${esc(tr('Hoàn tất & Đọc Giọng Đăng ngay'))}</button>
            </div>
          </div>
        </div>
      `;

      const ta = modal.querySelector('#ta-gd-ai-output');
      const intBar = modal.querySelector('#gd-ai-integrity-bar');

      const updateIntegrityBar = () => {
        const val = validatePartIntegrity(part.rawText, ta.value, draft.lang, part.anchorText);
        if (val.status === 'empty') {
          intBar.className = 'text-xs font-semibold text-zinc-400';
          intBar.textContent = val.message;
        } else if (val.ok) {
          intBar.className = 'text-xs font-bold text-emerald-300';
          intBar.textContent = `${val.message}${val.validStyleCount > 0 ? ` · ${val.validStyleCount} ${tr('dòng ngữ khí')}` : ''}`;
        } else {
          intBar.className = 'text-xs font-bold text-amber-300';
          intBar.textContent = val.message;
        }
        return val;
      };

      updateIntegrityBar();
      ta?.addEventListener('input', updateIntegrityBar);

      modal.querySelector('#btn-gd-ai-close')?.addEventListener('click', () => {
        if (typeof opts.onCancel === 'function') opts.onCancel(draft);
        cleanup();
      });

      modal.querySelectorAll('button[data-gd-ai-part]').forEach((btn) => {
        btn.addEventListener('click', () => {
          curIdx = Number(btn.dataset.gdAiPart || 0);
          render();
        });
      });

      modal.querySelector('#btn-gd-ai-mode-a')?.addEventListener('click', async () => {
        draft.phoneticMode = 'A';
        await saveDraft(draft);
        render();
      });
      modal.querySelector('#btn-gd-ai-mode-b')?.addEventListener('click', async () => {
        draft.phoneticMode = 'B';
        await saveDraft(draft);
        render();
      });

      modal.querySelector('#btn-gd-ai-toggle-preview')?.addEventListener('click', () => {
        modal.querySelector('#gd-ai-prompt-preview')?.classList.toggle('hidden');
      });

      modal.querySelector('#btn-gd-ai-copy-open')?.addEventListener('click', async () => {
        const msg = `✅ ${tr('Đã chép lệnh Phần')} ${curIdx + 1}/${total}! ${tr('Đang mở Gemini để bạn dán...')}`;
        if (NS.geminiBridge?.copyPromptAndOpenGemini) {
          await NS.geminiBridge.copyPromptAndOpenGemini(promptText, { toastMsg: msg });
        } else {
          await copyTextSafe(promptText);
          NS.utils?.showToast?.(msg, 'success', 3800);
          try { global.open('https://gemini.google.com/app', '_blank', 'noopener,noreferrer'); } catch (_e) {}
        }
      });

      modal.querySelector('#btn-gd-ai-split-gemini')?.addEventListener('click', async () => {
        await copyTextSafe(promptText);
        if (NS.geminiSplitBridge?.launchExternalSplitWindow) {
          NS.geminiSplitBridge.launchExternalSplitWindow('GEMINI', false);
        } else {
          try { global.open('https://gemini.google.com/app', '_blank', 'noopener,noreferrer'); } catch (_e) {}
        }
        NS.utils?.showToast?.(`🪟 ${tr('Đã chép sẵn lệnh & mở cửa sổ chia đôi với Gemini!')}`, 'info', 3400);
      });

      modal.querySelector('#btn-gd-ai-clean-filler')?.addEventListener('click', () => {
        const cleaned = cleanAiPastedOutput(ta.value, part.anchorText);
        ta.value = cleaned;
        updateIntegrityBar();
        NS.utils?.showToast?.(`✨ ${tr('Đã dọn sạch lời chào thừa & giữ nguyên kịch bản!')}`, 'success', 2400);
      });

      modal.querySelector('#btn-gd-ai-paste-clip')?.addEventListener('click', async () => {
        try {
          const clipTxt = await global.navigator?.clipboard?.readText?.();
          if (clipTxt) {
            ta.value = cleanAiPastedOutput(clipTxt, part.anchorText);
            updateIntegrityBar();
          }
        } catch (_e) {
          ta?.focus();
          NS.utils?.showToast?.(`ℹ️ ${tr('Hãy bấm Ctrl+V hoặc chạm giữ vào khung để dán.')}`, 'info', 2500);
        }
      });

      const persistCurrentPart = async (allowWarning = true) => {
        const check = updateIntegrityBar();
        if (check.status === 'empty') {
          NS.utils?.showToast?.(`⚠️ ${tr('Bạn chưa dán kết quả AI cho phần này.')}`, 'warning', 2600);
          return false;
        }
        if (!check.ok && !allowWarning) return false;
        part.aiOutput = check.cleaned;
        part.cleanWords = check.cleanWords;
        part.status = check.ok ? 'done' : 'accepted_warning';
        part.updatedAt = Date.now();
        await saveDraft(draft);
        return true;
      };

      modal.querySelector('#btn-gd-ai-save-next')?.addEventListener('click', async () => {
        const ok = await persistCurrentPart(true);
        if (!ok) return;
        curIdx = Math.min(total - 1, curIdx + 1);
        const nextPrompt = buildPromptForPart(draft, curIdx, { phoneticMode: draft.phoneticMode });
        await copyTextSafe(nextPrompt);
        NS.utils?.showToast?.(
          `✅ ${tr('Đã lưu Phần')} ${curIdx}/${total} & ${tr('tự động chép sẵn lệnh Phần')} ${curIdx + 1}/${total}!`,
          'success',
          4200
        );
        render();
      });

      modal.querySelector('#btn-gd-ai-save-part')?.addEventListener('click', async () => {
        const ok = await persistCurrentPart(true);
        if (!ok) return;
        NS.utils?.showToast?.(`✅ ${tr('Đã lưu Phần')} ${curIdx + 1}/${total}!`, 'success', 2600);
        render();
      });

      modal.querySelector('#btn-gd-ai-finish-play')?.addEventListener('click', async () => {
        if (ta.value.trim()) {
          await persistCurrentPart(true);
        }
        const saved = await saveDraft(draft);
        if (!saved?.isComplete) {
          const firstMissing = draft.parts.findIndex((p) => p.status !== 'done' && p.status !== 'accepted_warning');
          if (firstMissing >= 0) curIdx = firstMissing;
          NS.utils?.showToast?.(
            `⚠️ ${tr('Còn phần chưa dán xong')} (${tr('Phần')} ${curIdx + 1}/${total}). ${tr('Hãy dán đủ tất cả phần trước khi phát!')}`,
            'warning',
            3800
          );
          render();
          return;
        }
        cleanup();
        if (typeof opts.onComplete === 'function') {
          opts.onComplete({
            draft: saved,
            compiledScript: saved.compiledScript,
            lang: saved.lang,
            phoneticMode: saved.phoneticMode,
            hasAiScript: true,
          });
        }
      });

      modal.querySelector('#btn-gd-ai-reset-draft')?.addEventListener('click', async () => {
        await deleteDraft(draft.draftKey);
        const fresh = await createOrResumeDraft(opts);
        Object.assign(draft, fresh);
        curIdx = 0;
        NS.utils?.showToast?.(`🔄 ${tr('Đã đặt lại bản nháp kịch bản AI về ban đầu.')}`, 'info', 2500);
        render();
      });
    };

    document.body.appendChild(modal);
    render();

    if (NS.geminiBridge?.watchClipboardReturn) {
      try {
        unwatchFocus = NS.geminiBridge.watchClipboardReturn(() => {
          if (!document.getElementById(MODAL_ID)) return;
          NS.utils?.showToast?.(`📥 ${tr('Đã quay lại từ Gemini! Chạm vào ô Bước 2 để dán kịch bản.')}`, 'info', 2800);
        });
      } catch (_eW) {}
    }

    return draft;
  }

  const api = {
    TARGET_UNITS_BY_LANG,
    ELASTICITY_RATIO,
    INTEGRITY_MIN_RATIO,
    INTEGRITY_MAX_RATIO,
    OVERLAP_ANCHOR_SENTENCES,
    countWordsMultilingual,
    splitParagraphIntoAtomicSentences,
    splitIntoSentenceSafeParts,
    buildPromptForPart,
    cleanAiPastedOutput,
    validatePartIntegrity,
    makeDraftKey,
    saveDraft,
    loadDraft,
    deleteDraft,
    createOrResumeDraft,
    openAssistantModal,
  };

  NS.giongDangAiScript = api;
  global.GiongDangAiScriptAssistant = api;
})(typeof window !== 'undefined' ? window : globalThis);
