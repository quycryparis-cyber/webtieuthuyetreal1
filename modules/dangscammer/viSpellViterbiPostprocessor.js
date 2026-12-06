/**
 * ============================================================================
 * 🧠 HẬU XỬ LÝ NGÔN NGỮ TIẾNG VIỆT & BẢO VỆ CÔNG THỨC (SYMSPELL + VITERBI)
 * File: modules/dangscammer/viSpellViterbiPostprocessor.js
 * ============================================================================
 * Thuật toán 100% Code thuần (không dùng AI đám mây):
 *  1. Token Protection Lock: Khóa vĩnh viễn công thức toán học ((5 . 100%), = 35,
 *     35 -> 50, 36h/tuần), mã viết hoa 2-6 ký tự (BCWS, BCWP, ACWP, GANTT, SV, CV),
 *     và viết tắt có dấu chấm/gạch (P/án, N.lực, K/h). Cấm viết hoa sai sau dấu chấm (E12).
 *  2. SymSpell + Weighted Visual Edit Matrix + Viterbi Bigram:
 *     - Phạt 0.25 khi nhầm dấu thanh, 0.30 khi nhầm dấu mũ/móc, 0.45 khi nhầm cặp chữ viết
 *       tay n/u, c/e, h/k, l/t.
 *     - Quy hoạch động Viterbi chọn cặp từ liền kề có xác suất tự nhiên cao nhất.
 *  3. Gắn cờ `lowConfidence: true` & 3 ứng viên sửa chạm 1 lần (Floating Suggestion Pill).
 *  4. Auto-Clean kết quả AI Thủ công: tách khối ```text ...```, xóa lời chào, chuyển
 *     LaTeX cơ bản (\rightarrow, \times, \le, \ge) sang Unicode, giữ vết [?từ_đoán?].
 * ============================================================================
 */
(function initViSpellViterbiPostprocessor(globalScope) {
  'use strict';

  const NS = (globalScope.NoirStudio = globalScope.NoirStudio || {});

  const BASE_WORD_DICT = new Set([
    'a', 'à', 'á', 'ạ', 'ả', 'ã', 'ai', 'an', 'án', 'anh', 'ảnh', 'ánh', 'ào', 'áp', 'âm', 'ẩm', 'ân', 'ấn', 'ẩn', 'ất', 'âu', 'ấu',
    'bà', 'bác', 'bài', 'bản', 'bạn', 'bàn', 'bán', 'bảng', 'báo', 'bảo', 'bát', 'bảy', 'bắc', 'bắn', 'bằng', 'bắt', 'bận', 'bật',
    'bây', 'bên', 'bến', 'bệnh', 'bị', 'bì', 'bí', 'biến', 'biết', 'bình', 'bỏ', 'bộ', 'bố', 'bổ', 'bốn', 'bớt', 'bù', 'bút', 'bức', 'bước',
    'các', 'cách', 'cái', 'cam', 'cảm', 'cản', 'cạnh', 'cao', 'cáo', 'cáp', 'cắt', 'cầm', 'cần', 'cấp', 'cất', 'câu', 'cầu', 'cây',
    'cha', 'chắc', 'chăm', 'chậm', 'chân', 'chấp', 'chất', 'châu', 'che', 'chế', 'chết', 'chi', 'chỉ', 'chị', 'chia', 'chiến', 'chiết',
    'chiều', 'chính', 'chịu', 'cho', 'chỗ', 'chơi', 'chờ', 'chợ', 'chủ', 'chú', 'chục', 'chúng', 'chuẩn', 'chung', 'chuyên', 'chuyển',
    'chữ', 'chưa', 'chứa', 'chứng', 'chương', 'có', 'coi', 'còn', 'cỏ', 'cố', 'cơ', 'công', 'cộng', 'cột', 'của', 'cũ', 'cục', 'cùng',
    'cuộc', 'cuối', 'cuốn', 'cứ', 'cử', 'cửa', 'cực', 'cứng', 'cước', 'cười',
    'dài', 'dạy', 'dám', 'dán', 'dạng', 'dẫn', 'dần', 'dấu', 'dây', 'dễ', 'dịch', 'diện', 'diệt', 'do', 'dò', 'dọc', 'dòng', 'dù', 'dùng',
    'dự', 'dựa', 'dưới', 'dương', 'duy', 'dừng',
    'đã', 'đại', 'đang', 'đáng', 'đánh', 'đào', 'đạt', 'đầu', 'đây', 'đầy', 'đến', 'đều', 'để', 'đệ', 'đi', 'địa', 'điểm', 'điện', 'điều',
    'định', 'đo', 'đỏ', 'đó', 'đọc', 'đoạn', 'đòi', 'đổi', 'đối', 'độ', 'độc', 'đội', 'đồng', 'động', 'đủ', 'đưa', 'đức', 'đứng', 'đúng', 'được', 'đường',
    'em', 'ém', 'ép', 'ê',
    'gần', 'gặp', 'gấp', 'ghi', 'ghép', 'giá', 'giải', 'giảm', 'giản', 'giao', 'giáo', 'giáp', 'giấy', 'giờ', 'giới', 'giữ', 'giữa',
    'góc', 'gọi', 'gói', 'gồm', 'gốc', 'góp', 'gửi',
    'hạ', 'hai', 'hàm', 'hạn', 'hàng', 'hạng', 'hành', 'hạt', 'hay', 'hãy', 'hệ', 'hết', 'hiện', 'hiệu', 'hình', 'họ', 'hòa', 'hóa',
    'hoặc', 'hoàn', 'hoạt', 'học', 'hỏi', 'hơn', 'hợp', 'hướng', 'hữu',
    'ích', 'in', 'ít',
    'kẻ', 'kém', 'kéo', 'kết', 'kêu', 'khá', 'khác', 'khách', 'khai', 'kháng', 'khảo', 'khắc', 'khẩu', 'khen', 'khi', 'khiến', 'khó',
    'khoa', 'khoá', 'khoảng', 'khối', 'không', 'khu', 'khung', 'khuyên', 'kì', 'kí', 'kích', 'kiểm', 'kiến', 'kiện', 'kiểu', 'kín', 'kính', 'kịp', 'ký', 'kỹ',
    'là', 'lạ', 'làm', 'làn', 'làng', 'lãnh', 'lắp', 'lần', 'lập', 'lấy', 'lệ', 'lên', 'lịch', 'liên', 'liệu', 'lĩnh', 'lo', 'loại', 'lỗi', 'lời', 'lớn', 'lớp',
    'lúc', 'luôn', 'luận', 'luật', 'lực', 'lược', 'lưới', 'lượng', 'lưu', 'lý',
    'mà', 'mã', 'mạch', 'mài', 'mạng', 'mảnh', 'màu', 'mẫu', 'máu', 'may', 'máy', 'mấy', 'mất', 'mẫu', 'mẹ', 'mềm', 'mới', 'mở', 'một', 'mục', 'mức', 'mực', 'mười', 'mượn',
    'nào', 'này', 'năm', 'nằm', 'nắm', 'năng', 'nặng', 'nén', 'nét', 'nếu', 'nên', 'nền', 'ngà', 'ngắn', 'ngân', 'ngay', 'ngày', 'nghe',
    'nghệ', 'nghĩ', 'nghỉ', 'nghiệm', 'nghiên', 'nghĩa', 'ngoài', 'ngoại', 'ngòi', 'ngọn', 'ngồi', 'ngôn', 'nguồn', 'nguyên', 'người', 'ngược', 'nhà',
    'nhân', 'nhận', 'nhất', 'nhật', 'nhẹ', 'nhiều', 'nhiên', 'nhìn', 'nhịp', 'nhỏ', 'nhóm', 'nhờ', 'nhớ', 'nhu', 'như', 'nhưng', 'những',
    'nội', 'nối', 'nổi', 'nộp', 'nữa', 'nước',
    'ở', 'ổ', 'ôn', 'ổn', 'ông', 'ống',
    'phần', 'phân', 'pháp', 'phát', 'phép', 'phí', 'phía', 'phiếu', 'phòng', 'phó', 'phù', 'phụ', 'phương', 'phút',
    'qua', 'quá', 'quả', 'quan', 'quản', 'quang', 'quanh', 'quay', 'quen', 'quét', 'quy', 'quý', 'quyền', 'quyết',
    'ra', 'ràng', 'rất', 'rẽ', 'riêng', 'rõ', 'rồi', 'rộng', 'rút', 'rủi', 'rừng',
    'sai', 'sản', 'sang', 'sáng', 'sánh', 'sao', 'sát', 'sau', 'sâu', 'sẽ', 'so', 'số', 'sổ', 'sợi', 'sớm', 'sơn', 'suất', 'sức', 'sửa', 'sử', 'sự', 'suy',
    'tác', 'tải', 'tại', 'tạm', 'tăng', 'tập', 'tất', 'tạo', 'tay', 'tâm', 'tận', 'tầng', 'tên', 'thành', 'tháng', 'thao', 'thảo', 'thấp', 'thấy', 'thật',
    'thể', 'thêm', 'theo', 'thế', 'thi', 'thí', 'thì', 'thị', 'thiết', 'thiếu', 'thời', 'thông', 'thứ', 'thư', 'thử', 'thực', 'thu', 'thủ',
    'thuận', 'thuật', 'thuộc', 'thước', 'thường', 'tiền', 'tiến', 'tiếng', 'tiếp', 'tiêu', 'tìm', 'tin', 'tính', 'tình', 'tỉnh', 'tờ', 'tổ', 'tốc', 'tối', 'tôi',
    'tổng', 'tốt', 'trả', 'trái', 'trạng', 'trang', 'tránh', 'trên', 'trì', 'trí', 'trình', 'trong', 'trọng', 'trống', 'trở', 'trước', 'trường', 'trừ',
    'từ', 'tự', 'tư', 'tuần', 'túi', 'từng', 'tương', 'tuyến', 'tuyệt',
    'uốn', 'ứng', 'ưu',
    'và', 'vào', 'vài', 'vẫn', 'vấn', 'vận', 'vật', 'về', 'vẽ', 'vệt', 'vi', 'vì', 'vị', 'việc', 'viết', 'việt', 'với', 'vở', 'vốn', 'vừa', 'vượt',
    'xa', 'xác', 'xanh', 'xấu', 'xem', 'xét', 'xin', 'xong', 'xóa', 'xuất', 'xuống', 'xử',
    'y', 'ý', 'yên', 'yêu',
  ]);

  const CUSTOM_TERMS = new Set();

  // Cặp tần suất Bigram phổ biến (dùng tính P_LM(w_i | w_{i-1}) trong Viterbi)
  const BIGRAM_SCORES = new Map([
    ['chấp thuận', 9.5], ['duy nhất', 9.2], ['tuần lễ', 8.0], ['quản trị', 9.4], ['dự án', 9.6],
    ['kế hoạch', 9.5], ['nhân lực', 9.3], ['phương án', 9.4], ['thư kí', 9.0], ['thư ký', 9.2],
    ['quá tải', 9.1], ['cân bằng', 9.3], ['tiến độ', 9.5], ['chi phí', 9.5], ['hoàn thành', 9.4],
    ['công việc', 9.5], ['thực tế', 9.2], ['ngân sách', 9.1], ['kiểm tra', 9.2], ['chính xác', 9.1],
    ['văn bản', 9.2], ['tiếng việt', 9.6], ['viết tay', 9.5], ['biểu thức', 8.8], ['số liệu', 9.0],
    ['kết quả', 9.4], ['hệ thống', 9.3], ['một cách', 8.9], ['theo dõi', 9.0], ['bài tập', 9.2],
    ['phân tích', 9.3], ['báo cáo', 9.2], ['tổng hợp', 9.1], ['quy trình', 9.0], ['nghiệm thu', 8.9],
  ]);

  // Bảng ký tự cùng chữ cái gốc NFD
  function stripTone(ch) {
    const nfd = ch.normalize('NFD');
    return nfd.replace(/[\u0300\u0301\u0303\u0309\u0323]/g, '').normalize('NFC');
  }

  function stripAllViMarks(ch) {
    const nfd = ch.normalize('NFD');
    return nfd.replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  }

  // Khoảng cách chỉnh sửa có trọng số thị giác chữ viết tay (SymSpell-style weighted)
  function weightedVisualEditDistance(a, b) {
    if (a === b) return 0;
    const la = a.toLowerCase();
    const lb = b.toLowerCase();
    if (la === lb) return 0.05;
    // Khác độ dài > 2 -> bỏ qua nhanh
    if (Math.abs(la.length - lb.length) > 1) return 99;

    if (la.length === lb.length) {
      let cost = 0;
      const confusablePairs = new Set(['nu', 'un', 'ce', 'ec', 'hk', 'kh', 'lt', 'tl', 'mn', 'nm', 'rv', 'vr', 'dđ', 'đd']);
      for (let i = 0; i < la.length; i++) {
        const ca = la[i];
        const cb = lb[i];
        if (ca === cb) continue;
        if (stripTone(ca) === stripTone(cb)) {
          cost += 0.25; // Chỉ nhầm dấu thanh (rất hay gặp ở OCR)
        } else if (stripAllViMarks(ca) === stripAllViMarks(cb)) {
          cost += 0.30; // Nhầm dấu mũ / móc (ă/â/a, ơ/ô/o, ư/u)
        } else if (confusablePairs.has(ca + cb)) {
          cost += 0.45; // Nhầm nét viết tay giống nhau (n/u, c/e, h/k, l/t)
        } else {
          cost += 1.0;
        }
      }
      return cost;
    }

    // Chênh đúng 1 ký tự
    return 1.25;
  }

  function registerCustomTerms(terms = []) {
    if (!Array.isArray(terms)) return;
    terms.forEach((t) => {
      const clean = String(t || '').trim().toLowerCase();
      if (clean) CUSTOM_TERMS.add(clean);
    });
  }

  // --------------------------------------------------------------------------
  // 1. TOKEN PROTECTION LOCK (BẢO VỆ CÔNG THỨC TOÁN & TỪ VIẾT TẮT)
  // --------------------------------------------------------------------------
  function isProtectedToken(tok) {
    const t = String(tok || '').trim();
    if (!t) return true;
    // Số thuần, số thập phân, phần trăm, thời gian, mũi tên, toán tử
    if (/^[\d.,+\-*/=<>%()[\]{}:;→×÷≤≥≈≠]+$/.test(t)) return true;
    // Cụm biểu thức gắn đơn vị (36h/tuần, 100%, 24h)
    if (/^\d+(?:[.,]\d+)?\s*(?:%|h\/tuần|h\/ngày|h|ms|px|mm|cm|đ|vnđ)$/i.test(t)) return true;
    // Chuỗi viết hoa toàn bộ 2..6 ký tự (BCWS, BCWP, ACWP, GANTT, SV, CV, SD)
    if (/^[A-Z0-9]{2,8}$/.test(t)) return true;
    // Từ viết tắt có dấu gạch hoặc dấu chấm giữa (P/án, N.lực, Đ/c, T/g, P.án)
    if (/^[A-Za-zÀ-ỹ]{1,4}[/.][A-Za-zÀ-ỹ]{1,8}\.?$/.test(t)) return true;
    return false;
  }

  function findCandidates(word, maxCand = 4) {
    const low = word.toLowerCase();
    const candidates = [];
    const checkDict = (dict) => {
      for (const dw of dict) {
        if (Math.abs(dw.length - low.length) > 1) continue;
        const d = weightedVisualEditDistance(low, dw);
        if (d <= 0.95) {
          candidates.push({ word: dw, dist: d });
        }
      }
    };
    checkDict(BASE_WORD_DICT);
    if (CUSTOM_TERMS.size > 0) checkDict(CUSTOM_TERMS);

    candidates.sort((a, b) => a.dist - b.dist);
    const out = [];
    const seen = new Set();
    for (const c of candidates) {
      if (seen.has(c.word)) continue;
      seen.add(c.word);
      // Giữ hoa đầu từ nếu từ gốc viết hoa chữ cái đầu
      const cased = /^[A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂĐĨŨƠƯ]/.test(word)
        ? c.word.charAt(0).toUpperCase() + c.word.slice(1)
        : c.word;
      out.push({ text: cased, dist: c.dist });
      if (out.length >= maxCand) break;
    }
    return out;
  }

  /**
   * Chạy Token Protection + SymSpell + Viterbi trên văn bản từng dòng.
   * Trả về { text, tokens[], lowConfidenceCount }.
   */
  function processOcrText(rawText, opts = {}) {
    const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
    const outLines = [];
    const allTokens = [];
    let lowConfidenceCount = 0;

    const lineWordConfs = Array.isArray(opts.wordConfidences) ? opts.wordConfidences : null;
    let wcCursor = 0;

    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      if (!line.trim()) {
        outLines.push('');
        continue;
      }

      // Khóa an toàn nguyên cụm toán trong ngoặc (...) hoặc biểu thức A . B (E12)
      const safeLine = line
        .replace(/([a-zA-Z0-9])\s*\.\s*([0-9]+%)/g, '$1 . $2')
        .replace(/=\s*\)/g, '=)');

      const rawParts = safeLine.split(/(\s+)/);
      const wordIndices = [];
      const lineStates = [];

      for (let pi = 0; pi < rawParts.length; pi++) {
        const part = rawParts[pi];
        if (!part || /^\s+$/.test(part)) continue;

        // Tách dấu câu rìa phải trừ khi là token viết tắt P/án, N.lực
        let core = part;
        let trailPunct = '';
        let leadPunct = '';
        if (!isProtectedToken(core)) {
          const mL = core.match(/^([("“'«]+)(.+)$/);
          if (mL) { leadPunct = mL[1]; core = mL[2]; }
          const mR = core.match(/^(.+?)([,.;:!?)"”'»]+)$/);
          if (mR && !isProtectedToken(core)) { core = mR[1]; trailPunct = mR[2]; }
        }

        const locked = isProtectedToken(core);
        const inputConf = lineWordConfs ? Number(lineWordConfs[wcCursor++] ?? 0.85) : 0.85;
        let candidates = [{ text: core, dist: 0 }];
        let lowConfidence = false;

        if (!locked && /[A-Za-zÀ-ỹ]/.test(core)) {
          const low = core.toLowerCase();
          const inDict = BASE_WORD_DICT.has(low) || CUSTOM_TERMS.has(low);
          if (!inDict || inputConf < 0.88) {
            const cands = findCandidates(core, 4);
            if (cands.length > 0) {
              candidates = cands;
            }
            if (!inDict && (cands.length === 0 || cands[0].dist >= 0.45 || inputConf < 0.65)) {
              lowConfidence = true;
            }
          }
        }

        wordIndices.push(pi);
        lineStates.push({
          leadPunct,
          trailPunct,
          orig: core,
          locked,
          lowConfidence,
          confidence: inputConf,
          candidates,
          chosenText: candidates[0]?.text || core,
        });
      }

      // Quy hoạch động Viterbi chọn đường đi tối ưu theo Bigram lân cận
      if (lineStates.length >= 2) {
        let dp = lineStates[0].candidates.map((c) => -c.dist * 4.0);
        const back = [];
        for (let i = 1; i < lineStates.length; i++) {
          const prevCands = lineStates[i - 1].candidates;
          const curCands = lineStates[i].candidates;
          const nextDp = new Array(curCands.length).fill(-1e9);
          const bpRow = new Array(curCands.length).fill(0);
          for (let ci = 0; ci < curCands.length; ci++) {
            const curLow = curCands[ci].text.toLowerCase();
            const uniScore = -curCands[ci].dist * 4.0;
            for (let pi = 0; pi < prevCands.length; pi++) {
              const bg = `${prevCands[pi].text.toLowerCase()} ${curLow}`;
              const bgBonus = BIGRAM_SCORES.get(bg) || 0;
              const score = dp[pi] + uniScore + bgBonus;
              if (score > nextDp[ci]) {
                nextDp[ci] = score;
                bpRow[ci] = pi;
              }
            }
          }
          back.push(bpRow);
          dp = nextDp;
        }
        // Truy vết đáp án tốt nhất
        let bestLast = 0;
        for (let ci = 1; ci < dp.length; ci++) {
          if (dp[ci] > dp[bestLast]) bestLast = ci;
        }
        const chosenIdx = new Array(lineStates.length).fill(0);
        chosenIdx[lineStates.length - 1] = bestLast;
        for (let i = lineStates.length - 2; i >= 0; i--) {
          chosenIdx[i] = back[i][chosenIdx[i + 1]] || 0;
        }
        for (let i = 0; i < lineStates.length; i++) {
          if (!lineStates[i].locked) {
            lineStates[i].chosenText = lineStates[i].candidates[chosenIdx[i]]?.text || lineStates[i].orig;
            if (lineStates[i].lowConfidence) lowConfidenceCount++;
          }
        }
      }

      // Ghép lại dòng
      for (let i = 0; i < lineStates.length; i++) {
        const st = lineStates[i];
        rawParts[wordIndices[i]] = `${st.leadPunct}${st.chosenText}${st.trailPunct}`;
        allTokens.push({
          lineIndex: li,
          text: st.chosenText,
          orig: st.orig,
          locked: st.locked,
          lowConfidence: st.lowConfidence,
          candidates: st.candidates.slice(0, 3).map((c) => c.text),
        });
      }
      outLines.push(rawParts.join(''));
    }

    return {
      text: outLines.join('\n'),
      tokens: allTokens,
      lowConfidenceCount,
    };
  }

  // --------------------------------------------------------------------------
  // 2. BỘ LÀM SẠCH KẾT QUẢ AI THỦ CÔNG 0-TOKEN (AUTO-CLEAN)
  // --------------------------------------------------------------------------
  function cleanAiOcrReply(rawReply, opts = {}) {
    let txt = String(rawReply || '').replace(/\r\n/g, '\n').trim();
    if (!txt) return { text: '', uncertainWords: [] };

    // 1. Trích xuất khối ```text ... ``` hoặc ``` ... ``` nếu có
    const codeMatch = txt.match(/```(?:text|markdown|md)?\s*\n([\s\S]*?)\n```/i);
    if (codeMatch && codeMatch[1]) {
      txt = codeMatch[1].trim();
    } else {
      // 2. Cắt câu mở đầu / kết luận chào hỏi thường gặp của LLM
      txt = txt
        .replace(/^(?:Dưới đây là|Đây là|Mình đã đọc|Nội dung (?:viết tay )?trong ảnh|Kết quả trích xuất|Sure,? here is)[^\n]*:\s*\n+/i, '')
        .replace(/\n+(?:Nếu (?:bạn|cần)|Hy vọng|Chúc bạn)[^\n]*$/i, '')
        .trim();
    }

    // 3. Quy đổi LaTeX toán học đơn giản về Unicode chuẩn (đẩy sang Word / Chép tay không vỡ mã)
    if (opts.convertBasicLatex !== false) {
      txt = txt
        .replace(/\\rightarrow|\\to\b/g, '→')
        .replace(/\\leftarrow\b/g, '←')
        .replace(/\\Rightarrow\b/g, '⇒')
        .replace(/\\times\b/g, '×')
        .replace(/\\div\b/g, '÷')
        .replace(/\\le(?:q)?\b/g, '≤')
        .replace(/\\ge(?:q)?\b/g, '≥')
        .replace(/\\approx\b/g, '≈')
        .replace(/\\neq\b/g, '≠')
        .replace(/\\pm\b/g, '±');
    }

    // 4. Tùy chọn lọc ký hiệu Markdown thừa (**, ###)
    if (opts.stripMarkdownDecor === true) {
      txt = txt.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/^#{1,6}\s+/gm, '');
    }

    // 5. Thu thập các thẻ [?từ_đoán?] hoặc [?từ_mờ] để UI tô vàng giúp người dùng soát nhanh
    const uncertainWords = [];
    txt = txt.replace(/\[\?([^?\]]+)\??\]/g, (_all, guess) => {
      const cleanG = String(guess || '').trim();
      if (cleanG) uncertainWords.push(cleanG);
      return cleanG;
    });

    return { text: txt, uncertainWords };
  }

  const api = Object.freeze({
    isProtectedToken,
    weightedVisualEditDistance,
    registerCustomTerms,
    processOcrText,
    cleanAiOcrReply,
  });

  NS.viSpellViterbi = api;
  globalScope.NoirViSpellViterbi = api;
})(typeof window !== 'undefined' ? window : globalThis);
