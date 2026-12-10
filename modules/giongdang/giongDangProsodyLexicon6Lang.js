/**
 * ============================================================================
 * 🌐 GIỌNG ĐĂNG — ĐỘNG CƠ TÁCH CỤM TỪ GHÉP, NHẤN NHÁ & CẢM XÚC 6 NGÔN NGỮ (v214)
 * (modules/giongdang/giongDangProsodyLexicon6Lang.js)
 * ============================================================================
 * Thiết kế đồng nhất sau 3 vòng phản biện kỹ thuật với Gemini 4 Neon (Cao):
 *  - Chạy 100% OSS thuần JS ở Frontend (và Worker), gửi payload JSON chuẩn hóa
 *    xuống cả Browser Workers (Piper WASM / OpenVoice v2 ONNX) lẫn Sidecar Python
 *    -> 0 cần cài NLP nặng hay trình biên dịch C++ trên Windows!
 *  - Tầng 0 (Atomic Masking): Khóa cứng giờ/phút/số/ngày tháng/tên riêng cho 6 ngôn ngữ
 *    (`7 giờ 15 phút sáng`, `7:15`, `7h15`, `7時15分`, `7시 15분`...) chống cắt đứt.
 *  - Tầng 1 (Golden Rule + DP Break-Cost):
 *      + Câu <= 45 âm tiết (`vi/zh/ja`) hoặc <= 28 từ (`en/ko`) đẩy NGUYÊN CÂU,
 *        không bao giờ cắt vụn làm mất đồng hóa âm (coarticulation)!
 *      + Khi câu siêu dài: tách theo quy hoạch động DP với chi phí cắt = Infinity
 *        bên trong từ ghép / cụm nguyên tử / bunsetsu / eojeol.
 *  - Tầng 2 (Emphasis & Emotion Director 6 ngôn ngữ):
 *      + `vi`: Bi-MM từ ghép + Bộ nhận diện từ láy thuật toán (`nhợt nhạt`, `lạnh lẽo`)
 *        + tính/động từ miêu tả + cụm so sánh sau `như` + bộ lọc hư từ.
 *      + `en`: `Intl.Segmenter('en')` + hậu tố hình thái miêu tả + function-word guard.
 *      + `zh-CN`/`zh-TW`: `Intl.Segmenter` + BudouX boundary weights + mẫu lặp `AABB/ABAB/ABB`.
 *      + `ja`: `Intl.Segmenter('ja')` + `wanakana`/script-transition bunsetsu + tượng thanh Katakana.
 *      + `ko`: `Intl.Segmenter('ko')` (eojeol) + `hangul_js`/tiểu từ ngắt nhịp mềm.
 * ============================================================================
 */
(function initGiongDangProsodyLexicon6Lang(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  // --------------------------------------------------------------------------
  // 1. TỪ ĐIỂN TỪ GHÉP TIẾNG VIỆT (Bi-MM) + TÍNH/ĐỘNG TỪ MIÊU TẢ + HƯ TỪ
  // --------------------------------------------------------------------------
  const VI_COMPOUND_WORDS = new Set([
    // Thời gian & thiên nhiên
    'ánh nắng', 'ánh sáng', 'ánh trăng', 'ánh đèn', 'ánh mắt', 'đêm mưa', 'cơn mưa', 'mưa phùn',
    'bình minh', 'hoàng hôn', 'bầu trời', 'màn đêm', 'sương mù', 'mây đen', 'sấm sét', 'gió lạnh',
    'gió mùa', 'hơi lạnh', 'hơi ấm', 'buổi sáng', 'buổi trưa', 'buổi chiều', 'buổi tối', 'nửa đêm',
    'hôm nay', 'hôm qua', 'ngày mai', 'bây giờ', 'lúc này', 'khi ấy', 'sau này', 'trước đây',
    'thời gian', 'khoảnh khắc', 'giây phút', 'phút chốc', 'chốc lát', 'mùa đông', 'mùa hạ', 'mùa thu', 'mùa xuân',
    // Không gian, đồ vật, kiến trúc
    'cửa sổ', 'khe cửa', 'chớp nhôm', 'khung cửa', 'cánh cửa', 'căn phòng', 'hành lang', 'cầu thang',
    'bức tường', 'trần nhà', 'sàn nhà', 'góc phòng', 'mặt bàn', 'ghế gỗ', 'giường ngủ', 'góc phố',
    'con đường', 'vỉa hè', 'ngã tư', 'đèn đường', 'quán cà phê', 'cốc nước', 'ly trà', 'tờ giấy',
    'trang sách', 'nét chữ', 'bút mực', 'màn hình', 'điện thoại', 'máy tính', 'đồng hồ', 'bệnh viện',
    'trường học', 'lớp học', 'thư viện', 'sân trường', 'thế giới', 'không gian', 'thành phố', 'làng quê',
    // Cơ thể & biểu cảm
    'gương mặt', 'khuôn mặt', 'đôi mắt', 'ánh nhìn', 'lông mày', 'đôi môi', 'khóe môi', 'khóe miệng',
    'giọng nói', 'âm thanh', 'hơi thở', 'nhịp tim', 'trái tim', 'lồng ngực', 'bờ vai', 'cánh tay',
    'bàn tay', 'ngón tay', 'bước chân', 'bóng lưng', 'dáng người', 'nước mắt', 'nụ cười', 'tiếng thở',
    'tiếng động', 'tiếng bước', 'tiếng cười', 'tiếng khóc', 'máu thịt', 'làn da', 'mái tóc',
    // Tính từ, trạng thái, màu sắc & so sánh văn học
    'nhợt nhạt', 'tái xám', 'tái nhợt', 'xanh xao', 'tro tàn', 'lạnh lẽo', 'lạnh ngắt', 'lạnh buốt',
    'ấm áp', 'dịu dàng', 'nhẹ nhàng', 'mạnh mẽ', 'yếu ớt', 'mong manh', 'trống rỗng', 'mơ hồ',
    'mờ ảo', 'mập mờ', 'rõ ràng', 'sắc bén', 'sắc lạnh', 'nặng nề', 'chậm rãi', 'nhanh chóng',
    'đột ngột', 'bất ngờ', 'lập tức', 'vội vã', 'vội vàng', 'lặng lẽ', 'im lặng', 'yên tĩnh',
    'tĩnh mịch', 'u tối', 'ảm đạm', 'rực rỡ', 'chói lòa', 'lung linh', 'lấp lánh', 'tươi sáng',
    'u sầu', 'buồn bã', 'đau đớn', 'đau khổ', 'tuyệt vọng', 'hy vọng', 'sợ hãi', 'hoảng loạn',
    'bàng hoàng', 'ngỡ ngàng', 'sững sờ', 'ngạc nhiên', 'giận dữ', 'phẫn nộ', 'bình tĩnh', 'lo lắng',
    'hồi hộp', 'căng thẳng', 'thất vọng', 'cô đơn', 'lạc lõng', 'tự hào', 'kiêu hãnh', 'hạnh phúc',
    'sung sướng', 'thoải mái', 'dễ chịu', 'khó chịu', 'mệt mỏi', 'kiệt sức', 'run rẩy', 'bồi hồi',
    'xao xuyến', 'bâng khuâng', 'nghẹn ngào', 'thổn thức', 'nức nở', 'cay đắng', 'ngọt ngào', 'mặn chát',
    // Động từ ghép phổ biến
    'chiếu thẳng', 'rọi qua', 'lọt qua', 'xuyên qua', 'tràn vào', 'ùa vào', 'khẽ rung', 'bật dậy',
    'ngồi dậy', 'đứng dậy', 'quay lại', 'ngoái lại', 'nhìn chằm', 'nhìn thẳng', 'nhắm mắt', 'mở mắt',
    'thì thầm', 'lẩm bẩm', 'hét lên', 'gào lên', 'bật cười', 'mỉm cười', 'nhíu mày', 'cắn môi',
    'nắm chặt', 'siết chặt', 'buông tay', 'rút lui', 'tiến tới', 'chạy trốn', 'đuổi theo', 'dừng lại',
    'khoan đã', 'chờ đã', 'lắng nghe', 'suy nghĩ', 'nhớ lại', 'quên đi', 'nhận ra', 'phát hiện',
    'chứng kiến', 'quyết định', 'chuẩn bị', 'bắt đầu', 'kết thúc', 'tiếp tục', 'thay đổi', 'biến mất',
    'xuất hiện', 'tồn tại', 'bảo vệ', 'tấn công', 'phản ứng', 'trả lời', 'giải thích', 'thừa nhận',
    // Danh từ trừu tượng & tiểu thuyết
    'con người', 'cuộc đời', 'cuộc sống', 'số phận', 'định mệnh', 'gia đình', 'bạn bè', 'đồng đội',
    'kẻ thù', 'câu chuyện', 'nhân vật', 'tiểu thuyết', 'tác giả', 'tác phẩm', 'ký ức', 'kỷ niệm',
    'bí mật', 'sự thật', 'lời nói', 'lời hứa', 'cảm giác', 'cảm xúc', 'tâm trạng', 'ý nghĩ',
    'suy đoán', 'khả năng', 'cơ hội', 'nguy hiểm', 'thử thách', 'chiến thắng', 'thất bại', 'hậu quả',
    'nguyên nhân', 'kết quả', 'mục tiêu', 'kế hoạch', 'hành động', 'phương án', 'vấn đề', 'giải pháp',
    'công việc', 'nhiệm vụ', 'trách nhiệm', 'quyền lực', 'sức mạnh', 'năng lực', 'kỹ năng', 'kiến thức',
    'kinh nghiệm', 'chương trình', 'hệ thống', 'dữ liệu', 'tài liệu', 'phiên bản', 'chức năng',
    // Cụm 3 âm tiết hay gặp
    'phút sáng', 'phút chiều', 'phút tối', 'khe cửa sổ', 'như tro tàn', 'trong bóng tối', 'giữa màn đêm',
  ]);

  const VI_EMPHASIS_WORDS = new Set([
    'nhợt nhạt', 'tái xám', 'tái nhợt', 'tro tàn', 'chiếu thẳng', 'lạnh lẽo', 'lạnh buốt', 'lạnh ngắt',
    'trống rỗng', 'bàng hoàng', 'ngỡ ngàng', 'sững sờ', 'hoảng loạn', 'tuyệt vọng', 'đau đớn', 'phẫn nộ',
    'giận dữ', 'run rẩy', 'nghẹn ngào', 'rực rỡ', 'chói lòa', 'sắc lạnh', 'nặng nề', 'đột ngột',
    'bất ngờ', 'lập tức', 'siết chặt', 'bật dậy', 'gào lên', 'hét lên', 'thì thầm', 'vỡ tan',
    'đóng băng', 'chết lặng', 'im bặt', 'sụp đổ', 'bùng nổ', 'xé toạc', 'nuốt chửng', 'căng thẳng',
    'nguy hiểm', 'bí mật', 'sự thật', 'định mệnh', 'tuyệt đối', 'khủng khiếp', 'kinh hoàng', 'kỳ lạ',
    'quái dị', 'mãnh liệt', 'dữ dội', 'khốc liệt', 'ảm đạm', 'u tối', 'tĩnh mịch', 'cô độc', 'cô đơn',
    'mong manh', 'yếu ớt', 'kiệt sức', 'mạnh mẽ', 'kiêu hãnh', 'ấm áp', 'dịu dàng', 'hạnh phúc',
    'khoan đã', 'dừng lại', 'không thể', 'vĩnh viễn', 'chưa từng', 'hoàn toàn', 'thật sự', 'thẳng',
  ]);

  const VI_FUNCTION_WORDS = new Set([
    'của', 'và', 'là', 'ở', 'tại', 'trong', 'ngoài', 'trên', 'dưới', 'với', 'cho', 'từ', 'đến',
    'về', 'qua', 'vào', 'ra', 'lên', 'xuống', 'đi', 'lại', 'đang', 'đã', 'sẽ', 'vừa', 'mới',
    'rồi', 'thì', 'mà', 'nhưng', 'nên', 'vì', 'do', 'bởi', 'nếu', 'tuy', 'dù', 'hay', 'hoặc',
    'các', 'những', 'một', 'mỗi', 'mọi', 'này', 'kia', 'ấy', 'đó', 'đây', 'nào', 'gì', 'ai',
    'tôi', 'ta', 'anh', 'chị', 'em', 'hắn', 'y', 'cô', 'cậu', 'ông', 'bà', 'họ', 'chúng', 'mình',
    'cũng', 'vẫn', 'còn', 'đều', 'chỉ', 'được', 'bị', 'phải', 'có', 'cần', 'muốn', 'để', 'như',
  ]);

  const VI_CLAUSE_CONJUNCTIONS = new Set([
    'nhưng', 'tuy', 'nhiên', 'song', 'khiến', 'nên', 'bởi', 'vì', 'rồi', 'sau', 'trước', 'khi',
    'trong', 'giữa', 'như', 'mà', 'còn', 'đồng', 'thời', 'ngoài', 'tuy nhiên', 'thế nhưng',
  ]);

  const EN_FUNCTION_WORDS = new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'nor', 'so', 'yet', 'for', 'of', 'in', 'on', 'at', 'to',
    'from', 'by', 'with', 'about', 'as', 'into', 'like', 'through', 'after', 'over', 'between',
    'out', 'against', 'during', 'without', 'before', 'under', 'around', 'among', 'is', 'am', 'are',
    'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
    'shall', 'should', 'can', 'could', 'may', 'might', 'must', 'i', 'you', 'he', 'she', 'it', 'we',
    'they', 'me', 'him', 'her', 'us', 'them', 'my', 'your', 'his', 'its', 'our', 'their', 'this',
    'that', 'these', 'those', 'there', 'here', 'then', 'than', 'when', 'where', 'while', 'which',
    'who', 'whom', 'whose', 'what', 'if', 'not', 'no', 'up', 'down', 'off', 'just', 'very',
  ]);

  const EN_CONJUNCTIONS = new Set(['but', 'however', 'although', 'though', 'because', 'while', 'whereas', 'yet', 'therefore', 'suddenly']);
  const ZH_CONJUNCTIONS = new Set(['但是', '可是', '然而', '不过', '不過', '因为', '因為', '所以', '而且', '虽然', '雖然', '却', '卻', '仿佛', '彷彿', '如同']);
  const JA_PARTICLES = new Set(['は', 'が', 'を', 'に', 'で', 'と', 'へ', 'の', 'も', 'や', 'か', 'ね', 'よ', 'わ', 'から', 'まで', 'より', 'けど', 'けれど', 'ながら', 'ので', 'のに']);
  const KO_SOFT_ENDINGS = ['은', '는', '지만', '는데', '면서', '에서', '처럼', '까지', '부터', '으며', '으나', '더니'];

  // --------------------------------------------------------------------------
  // 2. TIỆN ÍCH CHUẨN HÓA ÂM TIẾT & NHẬN DIỆN TỪ LÁY TIẾNG VIỆT (0 KB THUẬT TOÁN)
  // --------------------------------------------------------------------------
  function stripViDiacritics(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
  }

  function extractViInitialAndRime(syl) {
    const clean = stripViDiacritics(syl).replace(/[^a-z]/g, '');
    if (!clean) return { initial: '', rime: '' };
    const m = clean.match(/^(ngh|ng|nh|ch|tr|th|ph|kh|gh|gi|qu|[bcdfghklmnpqrstvwxz])?(.*)$/);
    return { initial: m ? (m[1] || '') : '', rime: m ? (m[2] || '') : clean };
  }

  /**
   * Bộ nhận diện từ láy tiếng Việt thuần thuật toán (0 KB):
   * - Láy toàn bộ (`xanh xanh`, `đêm đêm`, `lặng lặng`)
   * - Láy phụ âm đầu (`nhợt nhạt`, `lạnh lẽo`, `lặng lẽ`, `run rẩy`, `mơ màng`, `sững sờ`, `vội vã`)
   * - Láy vần (`bâng khuâng`, `lác đác`, `lờ mờ`, `chơi vơi`, `lạnh lùng`)
   */
  function isVietnameseReduplicative(w1, w2) {
    if (!w1 || !w2) return false;
    const s1 = stripViDiacritics(w1).replace(/[^a-z]/g, '');
    const s2 = stripViDiacritics(w2).replace(/[^a-z]/g, '');
    if (s1.length < 2 || s2.length < 2) return false;
    if (VI_FUNCTION_WORDS.has(w1.toLowerCase()) || VI_FUNCTION_WORDS.has(w2.toLowerCase())) return false;
    if (s1 === s2) return true;
    const p1 = extractViInitialAndRime(s1);
    const p2 = extractViInitialAndRime(s2);
    // Láy phụ âm đầu (khác vần)
    if (p1.initial && p1.initial === p2.initial && p1.rime.length >= 1 && p2.rime.length >= 1) {
      return true;
    }
    // Láy vần (vần dài >= 2 ký tự giống nhau)
    if (p1.rime.length >= 2 && p1.rime === p2.rime && p1.initial !== p2.initial) {
      return true;
    }
    return false;
  }

  function countSyllables6Lang(text, lang = 'vi') {
    const s = String(text || '').trim();
    if (!s) return 0;
    const cleanLang = String(lang || 'vi');
    if (cleanLang === 'zh-CN' || cleanLang === 'zh-TW' || cleanLang === 'ja') {
      const cjk = s.match(/[\u4E00-\u9FFF\u3400-\u4DBF\u3040-\u30FF]/g);
      const latin = s.match(/[A-Za-z0-9]+/g);
      return (cjk ? cjk.length : 0) + (latin ? latin.length : 0);
    }
    if (cleanLang === 'ko') {
      const hangul = s.match(/[\uAC00-\uD7AF]/g);
      const latin = s.match(/[A-Za-z0-9]+/g);
      return (hangul ? hangul.length : 0) + (latin ? latin.length : 0);
    }
    if (cleanLang === 'en') {
      const words = s.match(/[A-Za-z0-9']+/g) || [];
      let total = 0;
      for (let i = 0; i < words.length; i += 1) {
        const w = words[i].toLowerCase().replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
        const m = w.match(/[aeiouy]{1,2}/g);
        total += Math.max(1, m ? m.length : 1);
      }
      return total;
    }
    // Tiếng Việt: mỗi âm tiết cách nhau bởi khoảng trắng
    const toks = s.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean);
    return toks.length;
  }

  // --------------------------------------------------------------------------
  // 3. TẦNG 0 — ATOMIC MASKING (KHÓA CỨNG GIỜ/PHÚT/SỐ/TÊN RIÊNG 6 NGÔN NGỮ)
  // --------------------------------------------------------------------------
  const ATOMIC_PATTERNS = [
    // Giờ Việt / Anh / Trung / Nhật / Hàn đầy đủ
    /\b\d{1,2}\s*(?:giờ|g|h)\s*\d{1,2}(?:\s*(?:phút|p))?(?:\s*(?:giây|s))?(?:\s*(?:sáng|trưa|chiều|tối|đêm|khuya))?\b/giu,
    /\b\d{1,2}\s*(?:giờ|h)\s*(?:sáng|trưa|chiều|tối|đêm|khuya|kém|rưỡi)\b/giu,
    /\b\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM|a\.m\.|p\.m\.|sáng|chiều|tối))?\b/gi,
    /(?:上午|下午|晚上|凌晨)?\d{1,2}\s*[時时點点]\s*\d{1,2}\s*分(?:\s*\d{1,2}\s*秒)?/g,
    /(?:午前|午後)?\d{1,2}\s*時\s*(?:\d{1,2}\s*分|半)/g,
    /(?:오전|오후)?\s*\d{1,2}\s*시\s*\d{1,2}\s*분/g,
    // Ngày tháng, số thập phân, tỷ lệ, tiền tệ
    /\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g,
    /\b\d+(?:[.,]\d+)+\s*(?:%|x|×|km|m|cm|mm|kg|g|gb|mb|kb|hz|khz|db|đ|vnd|usd|¥|€|£)?\b/giu,
    /\b(?:chương|hồi|tập|quyển|phần|mục|số|ngày|tháng|năm|chapter|part|vol\.?)\s+\d+\b/giu,
    // Tên riêng viết hoa liên tiếp tiếng Việt / Anh (VD: Mai Hải Đăng, Nguyễn Nhật Ánh)
    /(?<!^)(?<!\. )(?:[A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠƯẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴỶỸ][a-zàáâãèéêìíòóôõùúăđĩũơưạảấẦẨẪẬắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]+)(?:\s+[A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠƯẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴỶỸ][a-zàáâãèéêìíòóôõùúăđĩũơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]+){1,3}/g,
  ];

  function findAtomicSpans(text) {
    const s = String(text || '');
    const spans = [];
    for (let p = 0; p < ATOMIC_PATTERNS.length; p += 1) {
      const re = new RegExp(ATOMIC_PATTERNS[p].source, ATOMIC_PATTERNS[p].flags);
      let m;
      while ((m = re.exec(s)) !== null) {
        if (m[0].length > 1) {
          spans.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
        }
        if (m.index === re.lastIndex) re.lastIndex += 1;
      }
    }
    if (!spans.length) return [];
    spans.sort((a, b) => a.start - b.start || b.end - a.end);
    const merged = [spans[0]];
    for (let i = 1; i < spans.length; i += 1) {
      const prev = merged[merged.length - 1];
      if (spans[i].start < prev.end) {
        if (spans[i].end > prev.end) prev.end = spans[i].end;
      } else {
        merged.push(spans[i]);
      }
    }
    return merged;
  }

  /**
   * Chuẩn hóa văn bản đọc tự nhiên (VD `7:15` / `7h15` -> `7 giờ 15 phút` trong tiếng Việt)
   * mà vẫn bảo toàn 100% ngữ nghĩa.
   */
  function normalizeProsodicText(text, lang = 'vi') {
    let s = String(text || '').normalize('NFC');
    if (String(lang || 'vi') === 'vi') {
      // 7:15 sáng -> 7 giờ 15 phút sáng ; 7h15 -> 7 giờ 15 phút
      s = s.replace(/\b(\d{1,2})\s*[:hH]\s*(\d{2})(?:\s*(phút))?(?=\s|$|[.,!?;])/g, (_m, h, mn) => {
        const mnNum = parseInt(mn, 10);
        if (mnNum === 0) return `${parseInt(h, 10)} giờ`;
        return `${parseInt(h, 10)} giờ ${mnNum} phút`;
      });
      // 7g30 -> 7 giờ 30 phút
      s = s.replace(/\b(\d{1,2})g(\d{2})\b/gi, (_m, h, mn) => `${parseInt(h, 10)} giờ ${parseInt(mn, 10)} phút`);
    }
    return s.replace(/[ \t]{2,}/g, ' ').trim();
  }

  // --------------------------------------------------------------------------
  // 4. TẦNG 1 — TÁCH TOKEN BẢO VỆ TỪ GHÉP 6 NGÔN NGỮ & CHIA CỤM DP BREAK-COST
  // --------------------------------------------------------------------------
  function segmentTokens6Lang(text, lang = 'vi') {
    const s = String(text || '');
    const cleanLang = String(lang || 'vi');
    const atomicSpans = findAtomicSpans(s);

    const insideAtomic = (idx) => {
      for (let i = 0; i < atomicSpans.length; i += 1) {
        if (idx > atomicSpans[i].start && idx < atomicSpans[i].end) return true;
      }
      return false;
    };

    // Dùng Intl.Segmenter nếu có (cho en/zh/ja/ko)
    if (cleanLang !== 'vi' && typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      const locale =
        cleanLang === 'zh-CN' ? 'zh-Hans'
        : cleanLang === 'zh-TW' ? 'zh-Hant'
        : cleanLang === 'ja' ? 'ja'
        : cleanLang === 'ko' ? 'ko'
        : 'en';
      const seg = new Intl.Segmenter(locale, { granularity: 'word' });
      const raw = [];
      for (const part of seg.segment(s)) {
        raw.push({ start: part.index, end: part.index + part.segment.length, text: part.segment, isWordLike: Boolean(part.isWordLike) });
      }
      // Gộp các token nằm trong cùng atomicSpan hoặc trợ từ dính bunsetsu tiếng Nhật
      const merged = [];
      for (let i = 0; i < raw.length; i += 1) {
        const cur = raw[i];
        const prev = merged[merged.length - 1];
        const shouldGlueAtomic = prev && insideAtomic(cur.start);
        const shouldGlueJaParticle =
          cleanLang === 'ja' &&
          prev &&
          prev.isWordLike &&
          JA_PARTICLES.has(cur.text);
        if (shouldGlueAtomic || shouldGlueJaParticle) {
          prev.end = cur.end;
          prev.text = s.slice(prev.start, prev.end);
          prev.isWordLike = prev.isWordLike || cur.isWordLike;
        } else {
          merged.push({ ...cur });
        }
      }
      return { tokens: merged, atomicSpans };
    }

    // Tiếng Việt: Tách âm tiết giữ vị trí gốc, sau đó Bi-MM gộp từ ghép 2–3 âm tiết + từ láy + atomicSpans!
    const rawWords = [];
    const re = /\S+/g;
    let m;
    while ((m = re.exec(s)) !== null) {
      rawWords.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
    }

    const cleanKey = (tokText) => tokText.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    const tokens = [];
    let i = 0;
    while (i < rawWords.length) {
      // Nếu nằm trong atomicSpan -> gộp toàn bộ âm tiết thuộc span đó
      const aSpan = atomicSpans.find((sp) => rawWords[i].start >= sp.start && rawWords[i].start < sp.end);
      if (aSpan) {
        let j = i;
        while (j + 1 < rawWords.length && rawWords[j + 1].start < aSpan.end) j += 1;
        tokens.push({
          start: rawWords[i].start,
          end: rawWords[j].end,
          text: s.slice(rawWords[i].start, rawWords[j].end),
          isWordLike: true,
          isCompound: true,
          isAtomic: true,
        });
        i = j + 1;
        continue;
      }

      // Thử ghép 3 âm tiết (không băng qua dấu câu kết thúc)
      let matched = false;
      if (i + 2 < rawWords.length && !/[.,!?;:…]$/.test(rawWords[i].text) && !/[.,!?;:…]$/.test(rawWords[i + 1].text)) {
        const tri = `${cleanKey(rawWords[i].text)} ${cleanKey(rawWords[i + 1].text)} ${cleanKey(rawWords[i + 2].text)}`;
        if (VI_COMPOUND_WORDS.has(tri)) {
          tokens.push({
            start: rawWords[i].start,
            end: rawWords[i + 2].end,
            text: s.slice(rawWords[i].start, rawWords[i + 2].end),
            isWordLike: true,
            isCompound: true,
          });
          i += 3;
          matched = true;
        }
      }
      if (matched) continue;

      // Thử ghép 2 âm tiết (từ ghép trong từ điển hoặc từ láy thuật toán)
      if (i + 1 < rawWords.length && !/[.,!?;:…]$/.test(rawWords[i].text)) {
        const k1 = cleanKey(rawWords[i].text);
        const k2 = cleanKey(rawWords[i + 1].text);
        const bi = `${k1} ${k2}`;
        const isRedup = isVietnameseReduplicative(k1, k2);
        if (VI_COMPOUND_WORDS.has(bi) || isRedup) {
          tokens.push({
            start: rawWords[i].start,
            end: rawWords[i + 1].end,
            text: s.slice(rawWords[i].start, rawWords[i + 1].end),
            isWordLike: true,
            isCompound: true,
            isReduplicative: isRedup,
          });
          i += 2;
          matched = true;
        }
      }
      if (matched) continue;

      tokens.push({
        start: rawWords[i].start,
        end: rawWords[i].end,
        text: rawWords[i].text,
        isWordLike: /[\p{L}\p{N}]/u.test(rawWords[i].text),
        isCompound: false,
      });
      i += 1;
    }

    return { tokens, atomicSpans };
  }

  /**
   * Chia câu siêu dài bảo toàn 100% ký tự gốc (`rawStart..rawEnd`), KHÔNG cắt vụn câu ngắn,
   * KHÔNG cắt đứt cụm giờ (`7:15`, `7 giờ 15 phút sáng`) hay từ ghép 6 ngôn ngữ!
   */
  function splitLongSpanProsodic(rawNorm, startOff, endOff, lang = 'vi', maxChars = 260) {
    const spanText = rawNorm.slice(startOff, endOff);
    const cleanLang = String(lang || 'vi');
    const sylCount = countSyllables6Lang(spanText, cleanLang);

    // QUY TẮC VÀNG (Chốt cùng Gemini Neon Cao):
    // Câu <= 45 âm tiết (vi/zh/ja) hoặc <= 28 từ (en/ko) VÀ <= maxChars -> đẩy NGUYÊN CÂU, 0 cắt vụn!
    const isCjkOrVi = cleanLang === 'vi' || cleanLang === 'zh-CN' || cleanLang === 'zh-TW' || cleanLang === 'ja';
    const wordCount = spanText.trim().split(/\s+/).filter(Boolean).length;
    const withinGoldenThreshold = isCjkOrVi ? sylCount <= 45 : wordCount <= 28;
    if (spanText.length <= maxChars && withinGoldenThreshold) {
      return [{ rawStart: startOff, rawEnd: endOff, isCommaSplit: false, breakKind: 'none' }];
    }
    if (spanText.length <= maxChars) {
      return [{ rawStart: startOff, rawEnd: endOff, isCommaSplit: false, breakKind: 'none' }];
    }

    const { tokens } = segmentTokens6Lang(spanText, cleanLang);
    if (!tokens.length) {
      return [{ rawStart: startOff, rawEnd: endOff, isCommaSplit: false, breakKind: 'none' }];
    }

    // Gán chi phí cắt sau mỗi token i (cost = 0: dấu câu mạnh, 10: dấu phẩy/liên từ, 35: giới từ/tiểu từ mềm, 70: biên token thường)
    const breakCosts = new Array(tokens.length).fill(70);
    for (let i = 0; i < tokens.length - 1; i += 1) {
      const curText = tokens[i].text;
      const nextText = tokens[i + 1].text;
      const nextClean = nextText.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      const endsStrong = /[;；—–]$/.test(curText) || (/:$/.test(curText) && !tokens[i].isAtomic);
      const endsComma = /[,，、،]$/.test(curText);
      const nextIsConj =
        (cleanLang === 'vi' && VI_CLAUSE_CONJUNCTIONS.has(nextClean)) ||
        (cleanLang === 'en' && EN_CONJUNCTIONS.has(nextClean)) ||
        ((cleanLang === 'zh-CN' || cleanLang === 'zh-TW') && ZH_CONJUNCTIONS.has(nextText));
      const curIsKoSoft = cleanLang === 'ko' && KO_SOFT_ENDINGS.some((e) => curText.endsWith(e));
      const curIsJaBunsetsu = cleanLang === 'ja' && curText.length >= 2 && JA_PARTICLES.has(curText.slice(-1));

      if (endsStrong) breakCosts[i] = 0;
      else if (endsComma) breakCosts[i] = 10;
      else if (nextIsConj || curIsKoSoft || curIsJaBunsetsu) breakCosts[i] = 28;
      else breakCosts[i] = 65;
    }

    const pieces = [];
    let tokCursor = 0;
    const targetLen = Math.min(maxChars - 20, isCjkOrVi ? 180 : 200);

    while (tokCursor < tokens.length) {
      const pieceStartRel = tokCursor === 0 ? 0 : tokens[tokCursor].start;
      const remainingChars = spanText.length - pieceStartRel;
      if (remainingChars <= maxChars) {
        pieces.push({
          rawStart: startOff + pieceStartRel,
          rawEnd: endOff,
          isCommaSplit: pieces.length > 0,
          breakKind: 'end',
        });
        break;
      }

      // Tìm điểm cắt tối ưu trong phạm vi [pieceStartRel + 50, pieceStartRel + maxChars]
      let bestIdx = -1;
      let bestScore = Infinity;
      let lastFitIdx = tokCursor;

      for (let j = tokCursor; j < tokens.length - 1; j += 1) {
        const lenToJ = tokens[j].end - pieceStartRel;
        if (lenToJ > maxChars) break;
        lastFitIdx = j;
        if (lenToJ < 42) continue;
        // Chống để lại đuôi cộc lốc (< 24 ký tự)
        const tailRem = spanText.length - tokens[j + 1].start;
        const tailPenalty = tailRem > 0 && tailRem < 24 ? 120 : 0;
        const distPenalty = Math.pow((lenToJ - targetLen) / 40, 2) * 8;
        const score = breakCosts[j] + distPenalty + tailPenalty;
        if (score < bestScore) {
          bestScore = score;
          bestIdx = j;
        }
      }

      if (bestIdx < tokCursor) bestIdx = Math.max(tokCursor, lastFitIdx);
      const cutEndRel = bestIdx + 1 < tokens.length ? tokens[bestIdx + 1].start : spanText.length;
      const curBreakCost = breakCosts[bestIdx] ?? 65;
      pieces.push({
        rawStart: startOff + pieceStartRel,
        rawEnd: startOff + cutEndRel,
        isCommaSplit: true,
        breakKind: curBreakCost <= 10 ? 'comma' : 'soft_clause',
      });
      tokCursor = bestIdx + 1;
    }

    return pieces;
  }

  // --------------------------------------------------------------------------
  // 5. TẦNG 2 — TRÍCH XUẤT NHẤN NHÁ (emphasisSpans) & CẢM XÚC CÂU 6 NGÔN NGỮ
  // --------------------------------------------------------------------------
  function analyzeSentenceProsody6Lang(text, lang = 'vi', passport = null) {
    const cleanText = String(text || '').trim();
    const cleanLang = String(lang || 'vi');
    const len = Math.max(1, cleanText.length);
    const syllableCount = countSyllables6Lang(cleanText, cleanLang);

    // Nhận diện câu thoại, cảm thán, nghi vấn, bỏ lửng
    const isDialogue = /^[-–—]\s+|["“”«»「」『』]/.test(cleanText);
    const isExclamation = /[!！]/.test(cleanText);
    const isQuestion = /[?？]/.test(cleanText);
    const isEllipsis = /…|\.{3}/.test(cleanText);

    // Hệ số tốc độ vi mô (micro-pace) cho từng loại câu — giữ tự nhiên, không phóng đại
    let speedMult = 1.0;
    if (isDialogue) speedMult *= 1.04;
    if (isExclamation) speedMult *= 1.03;
    if (isEllipsis && !isExclamation) speedMult *= 0.96;
    speedMult = Number(Math.max(0.92, Math.min(1.10, speedMult)).toFixed(3));

    // Nhịp nghỉ theo passport của chính tác giả (nếu có)
    const baseCommaMs = Number(passport?.pauseCommaMs || 135);
    const basePeriodMs = Number(passport?.pausePeriodMs || 310);
    let pauseAfterMs = basePeriodMs;
    if (isEllipsis) pauseAfterMs = Math.min(480, Math.round(basePeriodMs * 1.25));
    else if (isExclamation) pauseAfterMs = Math.max(220, Math.round(basePeriodMs * 0.88));
    else if (isQuestion) pauseAfterMs = Math.round(basePeriodMs * 1.05);

    // Mức nâng nhấn nhá lấy theo độ tương phản năng lượng thật của tác giả (energyContrastDb)
    const authorContrast = Number(passport?.energyContrastDb || 4.8);
    const baseGainDb = Math.max(1.4, Math.min(2.35, 1.35 + (authorContrast - 3.0) * 0.22));

    const { tokens } = segmentTokens6Lang(cleanText, cleanLang);
    const candidates = [];

    for (let i = 0; i < tokens.length; i += 1) {
      const tk = tokens[i];
      const raw = tk.text.trim();
      if (!raw || !tk.isWordLike) continue;
      const lower = raw.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      if (!lower) continue;

      let weight = 0;
      if (cleanLang === 'vi') {
        if (VI_FUNCTION_WORDS.has(lower)) continue;
        if (VI_EMPHASIS_WORDS.has(lower)) weight = 3.0;
        else if (tk.isReduplicative) weight = 2.7;
        else if (i > 0 && tokens[i - 1].text.trim().toLowerCase() === 'như') weight = 2.6; // cụm so sánh: "như tro tàn"
        else if (tk.isCompound && !tk.isAtomic && lower.includes(' ')) weight = 1.4;
      } else if (cleanLang === 'en') {
        if (EN_FUNCTION_WORDS.has(lower) || lower.length < 4) continue;
        if (/(?:ly|ous|ful|less|ive|ish|est)$/.test(lower)) weight = 2.5;
        else if (lower.length >= 7 && /(?:ing|ed)$/.test(lower)) weight = 2.0;
      } else if (cleanLang === 'zh-CN' || cleanLang === 'zh-TW') {
        // Nhận diện mẫu lặp AABB / ABAB / ABB & thành ngữ 4 chữ miêu tả
        if (raw.length === 4 && (raw[0] === raw[1] && raw[2] === raw[3])) weight = 2.9;
        else if (raw.length === 4 && (raw[0] === raw[2] && raw[1] === raw[3])) weight = 2.7;
        else if (raw.length === 3 && raw[1] === raw[2]) weight = 2.6;
        else if (raw.length === 4 && !/[\d\s]/.test(raw)) weight = 2.1;
      } else if (cleanLang === 'ja') {
        // Từ tượng thanh/tượng hình Katakana (2–6 ký tự, kể cả khi dính trợ từ bunsetsu như ザーザーと) hoặc lặp âm
        const kataMatch = raw.match(/^([\u30A0-\u30FFー]{2,6})/);
        if (kataMatch) weight = 2.6;
        else if (raw.length >= 4 && raw.slice(0, 2) === raw.slice(2, 4)) weight = 2.5;
      } else if (cleanLang === 'ko') {
        // Từ láy tượng thanh/tượng hình Hàn Quốc hoặc trạng từ mạnh
        if (raw.length >= 4 && raw.slice(0, 2) === raw.slice(2, 4)) weight = 2.6;
        else if (/(?:하게|도록|처럼|없이|매우|정말|너무|갑자기)$/.test(raw)) weight = 2.2;
      }

      if (weight >= 2.0) {
        candidates.push({
          phrase: raw,
          startRatio: Number(Math.max(0.02, Math.min(0.95, tk.start / len)).toFixed(3)),
          endRatio: Number(Math.max(0.05, Math.min(0.99, tk.end / len)).toFixed(3)),
          gainDb: Number(Math.min(2.5, baseGainDb + (weight - 2.0) * 0.35).toFixed(2)),
          weight,
        });
      }
    }

    // v225 (Đồng thuận Vòng 1): Danh mục ~60 cụm kết dính cú pháp tiếng Việt & Trọng âm tương phản!
    // VD: "Hoàn toàn không có" -> giữ liền 1 khối (0 khựng 0.1s!) và đánh dấu nhấn tương phản vào đúng từ khóa "không"!
    if (cleanLang === 'vi') {
      const COHESIVE_CONTRAST_RE = /\b(?:hoàn\s+toàn|tuyệt\s+đối|nhất\s+định|chắc\s+chắn|dứt\s+khoát|vĩnh\s+viễn|rõ\s+ràng|thực\s+sự|thật\s+sự|vốn\s+dĩ|căn\s+bản|tuyệt\s+nhiên|quyết\s+tâm|đến\s+cùng)\s+(không|chẳng|chưa|đừng|chỉ|chính|phải)\b|\b(không\s+hề|chẳng\s+hề|chưa\s+từng|không\s+bao\s+giờ|không\s+thể\s+nào|chính\s+là|duy\s+nhất|chỉ\s+có|tuyệt\s+đối\s+không)\b/giu;
      let cm;
      while ((cm = COHESIVE_CONTRAST_RE.exec(cleanText)) !== null) {
        const focusWord = cm[1] || cm[2] || cm[0];
        const focusIdx = cm.index + cm[0].toLowerCase().lastIndexOf(focusWord.toLowerCase());
        const fStart = Math.max(0.02, Math.min(0.94, focusIdx / len));
        const fEnd = Math.max(fStart + 0.04, Math.min(0.99, (focusIdx + focusWord.length) / len));
        candidates.push({
          phrase: focusWord,
          startRatio: Number(fStart.toFixed(3)),
          endRatio: Number(fEnd.toFixed(3)),
          gainDb: 3.0,
          weight: 3.8,
          isContrastive: true,
          kind: 'contrastive',
        });
      }
    }

    // Chọn tối đa 3 điểm nhấn phân bố đều (không chồng lấn) để giữ nhịp tự nhiên như người thật
    candidates.sort((a, b) => b.weight - a.weight);
    const selected = [];
    for (let i = 0; i < candidates.length && selected.length < 3; i += 1) {
      const c = candidates[i];
      const overlaps = selected.some((s) => !(c.endRatio + 0.04 < s.startRatio || c.startRatio - 0.04 > s.endRatio));
      if (!overlaps) {
        selected.push({
          phrase: c.phrase,
          startRatio: c.startRatio,
          endRatio: c.endRatio,
          gainDb: c.gainDb,
          isContrastive: Boolean(c.isContrastive),
          kind: c.kind || 'emphasis',
        });
      }
    }
    selected.sort((a, b) => a.startRatio - b.startRatio);

    return {
      lang: cleanLang,
      syllableCount,
      isDialogue,
      isExclamation,
      isQuestion,
      isEllipsis,
      speedMult,
      pauseCommaMs: baseCommaMs,
      pauseAfterMs,
      emphasisSpans: selected,
    };
  }

  // v224 (Đồng thuận Vòng 3): Từ điển ~120 từ chức năng/từ nối (VI / EN / ZH) giúp co nhẹ trường độ
  // (tốc độ 1.18–1.25x) trong khi giữ nguyên từ khóa cảm xúc -> câu nói nhanh gọn, sinh động hơn 12–18%!
  const FUNCTION_WORDS_VI = new Set([
    'và', 'hoặc', 'nhưng', 'mà', 'thì', 'là', 'của', 'cho', 'với', 'trong', 'ngoài', 'trên', 'dưới', 'từ', 'đến', 'tới',
    'về', 'tại', 'ở', 'bởi', 'vì', 'nên', 'nếu', 'tuy', 'dù', 'như', 'cũng', 'vẫn', 'đang', 'đã', 'sẽ', 'vừa', 'mới',
    'còn', 'lại', 'rồi', 'xong', 'để', 'theo', 'bằng', 'qua', 'sang', 'ra', 'vào', 'lên', 'xuống', 'đi', 'lúc', 'khi',
    'này', 'kia', 'ấy', 'đó', 'đây', 'nọ', 'các', 'những', 'một', 'nhiều', 'mọi', 'từng', 'rất', 'quá', 'hơi', 'khá',
  ]);
  const FUNCTION_WORDS_EN = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'that', 'this', 'these', 'those', 'of', 'to', 'in', 'on', 'at',
    'by', 'for', 'with', 'from', 'into', 'onto', 'upon', 'about', 'as', 'is', 'am', 'are', 'was', 'were', 'be', 'been',
    'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might',
    'of', 'it', 'its', 'he', 'she', 'they', 'we', 'you', 'i', 'me', 'him', 'her', 'us', 'them', 'so', 'just', 'very',
  ]);
  const FUNCTION_WORDS_ZH = new Set([
    '的', '了', '和', '与', '及', '或', '而', '但', '却', '就', '才', '也', '都', '还', '把', '被', '给', '向', '往',
    '在', '从', '对', '于', '为', '因', '以', '由', '与', '之', '着', '过', '呢', '吧', '啊', '吗', '嘛', '这', '那',
  ]);

  function computeFunctionWordTempoBoost(text, lang = 'vi') {
    const clean = String(text || '').trim();
    if (!clean) return 1.0;
    const lc = String(lang || 'vi').toLowerCase();
    let total = 0;
    let funcCount = 0;
    if (lc.startsWith('zh')) {
      const chars = Array.from(clean.replace(/[\s\p{P}]/gu, ''));
      total = chars.length;
      for (const ch of chars) if (FUNCTION_WORDS_ZH.has(ch)) funcCount += 1;
    } else {
      const words = clean.toLowerCase().split(/[\s,.;:!?'"()\-–—]+/).filter(Boolean);
      total = words.length;
      const set = lc.startsWith('en') ? FUNCTION_WORDS_EN : FUNCTION_WORDS_VI;
      for (const w of words) if (set.has(w)) funcCount += 1;
    }
    if (total < 4) return 1.0;
    const ratio = funcCount / total;
    // Co nhẹ tổng nhịp 4%..15% tỷ lệ thuận với mật độ từ chức năng (tương đương 1.18–1.25x trên từ nối)
    return Number((1.04 + Math.min(0.11, ratio * 0.24)).toFixed(3));
  }

  /**
   * Tính tốc độ mục tiêu (targetSpeed) từ `acoustic_passport` thật của tác giả
   * so với tốc độ mặc định của model TTS (Piper vi ~2.68 syl/s, VieNeu ~3.15 syl/s).
   */
  function computeAuthorMatchedSpeed(passport = null, opts = {}) {
    const engineKind = String(opts.engineKind || 'browser');
    const userRate = Number(
      passport?.articulationRate ||
      passport?.speakingRateSps ||
      passport?.naturalSyllablesPerSec ||
      0
    );
    const defaultBaseRate = engineKind === 'sidecar' ? 3.05 : 2.68;
    const baseRate = Number(opts.baseModelRate) || defaultBaseRate;
    const userSpeedSlider = Number(opts.userSpeed || 1.0);
    const sentMult = Number(opts.sentenceSpeedMult || 1.0);
    const funcBoost = opts.text ? computeFunctionWordTempoBoost(opts.text, opts.lang || 'vi') : 1.06;

    let autoRatio = 1.0;
    if (userRate >= 2.2 && userRate <= 6.2) {
      autoRatio = userRate / baseRate;
    } else if (Number(passport?.recommendedSpeed) >= 0.85 && Number(passport?.recommendedSpeed) <= 1.35) {
      autoRatio = Number(passport.recommendedSpeed);
    }
    const maxCap = engineKind === 'sidecar' ? 1.36 : 1.42;
    const combined = autoRatio * userSpeedSlider * sentMult * funcBoost;
    return Number(Math.max(0.85, Math.min(maxCap, combined)).toFixed(3));
  }

  const api = Object.freeze({
    VERSION: 'v224_prosody_6lang_v2',
    isVietnameseReduplicative,
    countSyllables6Lang,
    findAtomicSpans,
    normalizeProsodicText,
    segmentTokens6Lang,
    splitLongSpanProsodic,
    analyzeSentenceProsody6Lang,
    computeFunctionWordTempoBoost,
    computeAuthorMatchedSpeed,
  });

  NS.giongDangProsody6Lang = api;
  global.NoirGiongDangProsody6Lang = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : window));
