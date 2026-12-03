/**
 * ============================================================================
 * 🎙️ GIỌNG ĐĂNG — BỘ KỊCH BẢN ĐỌC MẪU 9 NGỮ KHÍ × 6 NGÔN NGỮ (v182)
 * (modules/giongdang/giongDangScripts6Lang.js)
 * ============================================================================
 * Thiết kế đủ 9 trục ngữ khí cốt lõi để hệ thống học trọn vẹn biên độ trầm bổng,
 * nhịp thở, điểm nhấn và đường cong kết câu đa dạng (tránh đọc đều phẳng và
 * tránh lặp 1 kiểu lên/xuống giọng ở mọi cuối câu).
 * Hỗ trợ chuẩn phát âm 6 ngôn ngữ: vi, en, zh-CN, zh-TW, ko, ja.
 * ============================================================================
 */
(function initGiongDangScripts6Lang(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});

  const VOICE_LANGUAGES = Object.freeze([
    { code: 'vi', bcp47: 'vi-VN', label: 'Tiếng Việt', flag: '🇻🇳', shortLabel: 'VI' },
    { code: 'en', bcp47: 'en-US', label: 'English', flag: '🇺🇸', shortLabel: 'EN' },
    { code: 'zh-CN', bcp47: 'zh-CN', label: '中文 (简体)', flag: '🇨🇳', shortLabel: 'ZH-CN' },
    { code: 'zh-TW', bcp47: 'zh-TW', label: '中文 (繁體)', flag: '🇹🇼', shortLabel: 'ZH-TW' },
    { code: 'ko', bcp47: 'ko-KR', label: '한국어', flag: '🇰🇷', shortLabel: 'KO' },
    { code: 'ja', bcp47: 'ja-JP', label: '日本語', flag: '🇯🇵', shortLabel: 'JA' },
  ]);

  const EMOTION_ANCHORS = Object.freeze([
    {
      id: 'neutral_warm',
      icon: '🎙️',
      name: 'Trần thuật ấm áp',
      badge: 'Cốt lõi',
      accent: 'emerald',
      idealSemitones: [3.2, 8.5],
      useCases: 'Đọc truyện thường, thuyết minh hướng dẫn, đọc tệp dài',
      cadenceRule: 'Câu 1 thả nhẹ cuối câu; câu 2 hạ dứt khoát — không lặp cùng 1 điệu lên xuống.',
    },
    {
      id: 'question_open',
      icon: '❓',
      name: 'Câu hỏi mở & Nghi vấn',
      badge: 'Lên giọng cuối',
      accent: 'sky',
      idealSemitones: [4.5, 11.0],
      useCases: 'Thoại hỏi đáp, dẫn dắt podcast, tương tác trợ lý AI',
      cadenceRule: 'Câu hỏi Có/Không nâng nhẹ cuối chữ; câu hỏi Tại sao nhấn từ hỏi rồi hạ nhẹ cuối.',
    },
    {
      id: 'rhetorical_witty',
      icon: '😏',
      name: 'Hóm hỉnh / Mỉa mai nhẹ',
      badge: 'Nhấn ngầm ý',
      accent: 'amber',
      idealSemitones: [4.0, 10.5],
      useCases: 'Thoại sắc sảo trong tiểu thuyết, bình luận dí dỏm',
      cadenceRule: 'Kéo nhẹ từ cảm thán đầu câu, nhấn châm biếm giữa câu rồi buông gọn.',
    },
    {
      id: 'dramatic_urgent',
      icon: '⚡',
      name: 'Kịch tính & Cao trào',
      badge: 'Năng lượng cao',
      accent: 'rose',
      idealSemitones: [5.0, 13.0],
      useCases: 'Cảnh hành động, xung đột cao trào, cảnh báo quan trọng',
      cadenceRule: 'Nhịp dồn dập, ngắt dứt khoát tại dấu chấm than, tăng lực hơi bụng.',
    },
    {
      id: 'whisper_intimate',
      icon: '🌙',
      name: 'Thì thầm & Nội tâm',
      badge: 'Sâu lắng',
      accent: 'indigo',
      idealSemitones: [2.4, 7.0],
      useCases: 'Độc thoại nội tâm, cảnh đêm khuya, tâm sự nhẹ nhàng',
      cadenceRule: 'Giữ miệng gần micro, hạ âm lượng dịu, thả hơi thở nhẹ giữa các cụm.',
    },
    {
      id: 'podcast_excited',
      icon: '🔥',
      name: 'Podcast hào hứng (NotebookLM)',
      badge: 'Sôi nổi',
      accent: 'orange',
      idealSemitones: [5.0, 12.5],
      useCases: 'Đọc kiểu podcast trò chuyện, điểm nhấn thông tin thú vị',
      cadenceRule: 'Nói như đang kể chuyện phấn khích cho bạn thân nghe, nhấn rõ từ khóa in đậm.',
    },
    {
      id: 'list_contrast',
      icon: '⚖️',
      name: 'Liệt kê & Tương phản',
      badge: 'Chống đều điệu',
      accent: 'teal',
      idealSemitones: [3.8, 9.5],
      useCases: 'Phân tích ưu nhược điểm, giải thích cấu trúc, đọc tài liệu học tập',
      cadenceRule: 'Vế A nâng lửng giữ mạch, nghỉ 0.35 giây, vế B nhấn dứt điểm ngược chiều.',
    },
    {
      id: 'report_authority',
      icon: '📊',
      name: 'Báo cáo Đầu tư & Tin tức',
      badge: 'Chuẩn xác',
      accent: 'cyan',
      idealSemitones: [3.0, 8.0],
      useCases: 'Đầu Tư Hôm Nay (Mod 49), Tin Tức Hôm Nay (Mod 50), đọc văn bản chính thức',
      cadenceRule: 'Đọc tròn vành rõ chữ ở con số và phần trăm, ngắt nghỉ đúng cụm chủ-vị.',
    },
    {
      id: 'natural_breath',
      icon: '😊',
      name: 'Hơi thở, Ngập ngừng & Cười nhẹ',
      badge: 'Siêu tự nhiên',
      accent: 'violet',
      idealSemitones: [3.5, 10.0],
      useCases: 'Chuyển mạch hội thoại tự nhiên, xóa hoàn toàn cảm giác giọng máy',
      cadenceRule: 'Thả lỏng tự nhiên như đang nói chuyện đời thường, có chút ngập ngừng và cười khẽ.',
    },
  ]);

  const SCRIPTS_BY_LANG = Object.freeze({
    vi: {
      neutral_warm: {
        text: 'Buổi chiều hôm ấy mưa rơi rất khẽ, [nghỉ] nhưng **không khí** trong căn phòng nhỏ lại ấm áp lạ thường. Tôi đặt ly trà xuống bàn, nhìn ra khung cửa kính mờ hơi nước và chợt thấy lòng bình yên đến lạ.',
        coach: 'Đọc chậm vừa tự nhiên. Ở chữ "rất khẽ" giữ hơi lửng nhẹ, nhấn ấm vào "không khí", rồi hạ giọng thật thả lỏng ở cuối câu hai.',
      },
      question_open: {
        text: 'Bạn có thực sự tin rằng **chỉ một quyết định nhỏ** hôm nay... có thể đổi hướng cả năm năm sau không? Thế tại sao nhiều lúc chúng ta vẫn chần chừ trước cánh cửa ấy?',
        coach: 'Câu 1 nâng nhẹ cuối chữ "không?" kiểu hỏi thật lòng. Câu 2 nhấn mạnh "tại sao" rồi hạ trầm tự nhiên ở "cánh cửa ấy".',
      },
      rhetorical_witty: {
        text: 'Ồ, **tuyệt vời** quá nhỉ! Bản kế hoạch nghe có vẻ "hoàn hảo không tì vết" ấy... [nghỉ] cuối cùng lại quên mất đúng chi tiết quan trọng nhất.',
        coach: 'Kéo nhẹ chữ "Ồ", nhấn hóm hỉnh vào "tuyệt vời" và "hoàn hảo", dừng 0.4 giây rồi buông giọng dứt khoát phần kết.',
      },
      dramatic_urgent: {
        text: 'Dừng lại ngay! Đừng mở cánh cửa đó ra — nếu anh bước thêm **một bước nữa**, toàn bộ dấu vết sẽ biến mất hoàn toàn trước khi trời sáng!',
        coach: 'Đẩy lực giọng cao hơn, nhịp nhanh và sắc. Ngắt gãy gọn sau "ngay!" và "ra", nhấn mạnh từng tiếng ở "một bước nữa".',
      },
      whisper_intimate: {
        text: '[thở khẽ] Thật ra... chưa bao giờ tôi nói điều này với ai cả. Có những lúc sự im lặng, [nghỉ] lại là cách duy nhất để giữ trái tim mình không vỡ vụn.',
        coach: 'Đưa miệng gần micro hơn một chút, nói nhỏ dịu đầy hơi thở, giãn nhịp chậm ở dấu ba chấm.',
      },
      podcast_excited: {
        text: 'Khoan đã, nghe đoạn này mới **cực kỳ thú vị** nè! Bạn tưởng thị trường đang đứng yên đúng không? [nghỉ] Không hề nha — ngay bên dưới là cả một làn sóng dịch chuyển khổng lồ!',
        coach: 'Đọc tươi sáng như hai người bạn trò chuyện trong podcast NotebookLM, mỉm cười nhẹ khi nói "Khoan đã" và "Không hề nha".',
      },
      list_contrast: {
        text: 'Không phải vì ta **thiếu thời gian**, cũng chẳng phải vì **thiếu công cụ**; điều duy nhất níu chân chúng ta lại... chính là thói quen trì hoãn mỗi sáng.',
        coach: 'Vế "thiếu thời gian" và "thiếu công cụ" đọc mạch liên kết hơi nâng nhẹ; dừng sau "lại..." rồi nhấn trầm chắc chắn ở vế kết.',
      },
      report_authority: {
        text: 'Trong phiên giao dịch hôm nay, giá vàng thế giới tăng **một phẩy tám phần trăm**, tiến sát vùng đỉnh mới. Giới phân tích khuyến nghị duy trì tỷ trọng tiền mặt hợp lý và tránh tâm lý mua đuổi.',
        coach: 'Giọng điềm đạm, đáng tin cậy như bản tin tài chính. Phát âm rõ ràng con số "một phẩy tám phần trăm" và ngắt nhịp chuẩn dấu phẩy.',
      },
      natural_breath: {
        text: 'À... để mình nhớ lại xem nào. [cười nhẹ] Đúng rồi! Hôm đó trời nắng chang chang, thế mà cả nhóm vẫn mang theo áo mưa mới tài chứ.',
        coach: 'Đọc thật đời thường: ngập ngừng tự nhiên ở "À...", bật một tiếng cười nhẹ thoáng qua trước "Đúng rồi!" rồi kể vui vẻ.',
      },
    },
    en: {
      neutral_warm: {
        text: 'Rain tapped softly against the windowpane, [pause] yet the **warmth** inside the quiet room felt strangely comforting. I set my teacup down and watched the city lights blur through the mist.',
        coach: 'Speak at an unhurried storytelling pace. Keep the first clause gently suspended, emphasize "warmth", and settle calmly at the period.',
      },
      question_open: {
        text: 'Do you truly believe that **one tiny choice** today... could reshape the next five years? Then why do we hesitate right in front of the open door?',
        coach: 'Lift naturally on "five years?" for a genuine yes/no question, then stress "why" and let the wh-question glide downward at "open door".',
      },
      rhetorical_witty: {
        text: 'Oh, **brilliant** idea! That supposedly "flawless master plan"... [pause] somehow forgot the single most important detail.',
        coach: 'Draw out "Oh" slightly with playful irony, stress "brilliant" and "flawless", pause 400ms, then drop cleanly on the punchline.',
      },
      dramatic_urgent: {
        text: 'Stop right there! Do not touch that handle — take **one more step**, and every trace of the truth vanishes before dawn!',
        coach: 'Raise vocal energy and crispness. Cut cleanly after "there!" and push urgent emphasis onto "one more step".',
      },
      whisper_intimate: {
        text: '[soft breath] Honestly... I have never told anyone this before. Sometimes silence, [pause] is the only shelter left for a tired heart.',
        coach: 'Move slightly closer to the microphone, lower volume with airy warmth, and stretch the pause gracefully.',
      },
      podcast_excited: {
        text: 'Wait a second, here is the **wild part**! You would think the market is standing still, right? [pause] Not even close — underneath the surface, everything is shifting fast!',
        coach: 'Smile while speaking like an engaging NotebookLM podcast host. Keep rhythm lively and conversational.',
      },
      list_contrast: {
        text: 'It is not a **lack of time**, nor a **lack of tools**; the real obstacle holding us back... is simply waiting for the perfect moment.',
        coach: 'Use rising anticipation on the first two items, pause right after "back...", and land firmly on the contrasting answer.',
      },
      report_authority: {
        text: 'In today’s session, global gold prices climbed **one point eight percent**, testing a fresh high. Analysts advise keeping balanced cash reserves and avoiding impulsive rallies.',
        coach: 'Deliver with calm newsroom clarity, crisp articulation on numbers, and clean breath breaks at commas.',
      },
      natural_breath: {
        text: 'Um... let me think for a second. [light chuckle] Oh right! The sky was completely clear that morning, and somehow we still packed three umbrellas.',
        coach: 'Relax completely as if chatting with a close friend—keep the hesitation and brief chuckle authentic, not theatrical.',
      },
    },
    'zh-CN': {
      neutral_warm: {
        text: '那天傍晚细雨轻轻落下，[停顿] 但小屋里的**暖意**却让人格外安心。我放下手里的茶杯，望着窗外被水雾晕开的灯光。',
        coach: '语速自然平缓，第一句尾音微留余韵，重读“暖意”，第二句结尾平稳落下，避免每句都用同一种降调。',
      },
      question_open: {
        text: '你真的相信今天的**一个小小决定**……能改变未来五年的方向吗？那为什么我们常常在门前犹豫不决呢？',
        coach: '第一句末尾“吗？”自然微扬；第二句重读“为什么”，尾音自然舒展。',
      },
      rhetorical_witty: {
        text: '哦，这主意可真是**太妙了**！那个号称“完美无缺”的计划……[停顿] 偏偏漏掉了最关键的一步。',
        coach: '“哦”略带调侃拉长，重读“太妙了”和“完美无缺”，停顿半拍后干脆收尾。',
      },
      dramatic_urgent: {
        text: '快停下！千万别推开那扇门——只要你再迈出**一步**，所有线索在天亮前都会彻底消失！',
        coach: '提高气息与能量，短句干脆利落，重音落在“快停下”与“一步”。',
      },
      whisper_intimate: {
        text: '[轻叹] 其实……我从来没有对别人说过这件事。有时候沉默，[停顿] 反而是保护内心最温柔的方式。',
        coach: '靠近麦克风轻柔发声，带一点气声与停顿，语速放慢。',
      },
      podcast_excited: {
        text: '等等，下面这段才**最有意思**！你以为市场风平浪静对吧？[停顿] 完全不是——水面之下早就暗流涌动了！',
        coach: '用轻松聊天的播客语气，面带微笑发声，节奏明快有起伏。',
      },
      list_contrast: {
        text: '不是因为**没有时间**，也不是因为**缺少工具**；真正拦住我们的……其实是每天早上的一点拖延。',
        coach: '前两个分句微扬连贯，停顿后重读并稳稳落在对比结论上。',
      },
      report_authority: {
        text: '在今日交易时段中，国际金价上涨**百分之一点八**，逼近阶段新高。分析机构建议保持合理现金比例，避免盲目追高。',
        coach: '咬字清晰稳重，数字“百分之一点八”吐字饱满，停顿规范。',
      },
      natural_breath: {
        text: '嗯……让我想一下啊。[轻笑] 对了！那天明明是大晴天，结果我们每个人竟然都带了雨伞。',
        coach: '像平时闲聊一样彻底放松，自然带出停顿和轻轻一笑。',
      },
    },
    'zh-TW': {
      neutral_warm: {
        text: '那天傍晚細雨輕輕落下，[停頓] 但小屋裡的**暖意**卻讓人格外安心。我放下手裡的茶杯，望著窗外被水霧暈開的燈光。',
        coach: '語速自然平緩，第一句尾音微留餘韻，重讀「暖意」，第二句結尾平穩落下，避免每句都用同一種語調。',
      },
      question_open: {
        text: '你真的相信今天的**一個小小決定**……能改變未來五年的方向嗎？那為什麼我們常常在門前猶豫不決呢？',
        coach: '第一句末尾「嗎？」自然微揚；第二句重讀「為什麼」，尾音自然舒展。',
      },
      rhetorical_witty: {
        text: '喔，這主意可真是**太妙了**！那個號稱「完美無缺」的計畫……[停頓] 偏偏漏掉了最關鍵的一步。',
        coach: '「喔」略帶調侃拉長，重讀「太妙了」和「完美無缺」，停頓半拍後俐落收尾。',
      },
      dramatic_urgent: {
        text: '快停下！千萬別推開那扇門——只要你再邁出**一步**，所有線索在天亮前都會徹底消失！',
        coach: '提高氣息與能量，短句俐落有力，重音落在「快停下」與「一步」。',
      },
      whisper_intimate: {
        text: '[輕嘆] 其實……我從來沒有對別人說過這件事。有時候沉默，[停頓] 反而是保護內心最溫柔的方式。',
        coach: '靠近麥克風輕柔發聲，帶一點氣聲與停頓，語速放慢。',
      },
      podcast_excited: {
        text: '等等，下面這段才**最有意思**！你以為市場風平浪靜對吧？[停頓] 完全不是——水面之下早就暗流湧動了！',
        coach: '用輕鬆聊天的 Podcast 語氣，帶著微笑發聲，節奏明快有起伏。',
      },
      list_contrast: {
        text: '不是因為**沒有時間**，也不是因為**缺少工具**；真正攔住我們的……其實是每天早上的一點拖延。',
        coach: '前兩個分句微揚連貫，停頓後重讀並穩穩落在對比結論上。',
      },
      report_authority: {
        text: '在今日交易時段中，國際金價上漲**百分之一點八**，逼近階段新高。分析機構建議維持合理現金比例，避免盲目追高。',
        coach: '咬字清晰穩重，數字「百分之一點八」吐字飽滿，停頓規範。',
      },
      natural_breath: {
        text: '嗯……讓我想一下喔。[輕笑] 對了！那天明明是大晴天，結果我們每個人竟然都帶了雨傘。',
        coach: '像平時聊天一樣完全放鬆，自然帶出停頓和輕輕一笑。',
      },
    },
    ko: {
      neutral_warm: {
        text: '그날 오후 비는 아주 조용히 내렸지만, [쉼] 작은 방 안의 **온기**만큼은 유난히 포근했습니다. 저는 찻잔을 내려놓고 김이 서린 창밖 불빛을 바라보았습니다.',
        coach: '편안한 낭독 속도로 읽으세요. 첫 문장은 부드럽게 여운을 남기고, 둘째 문장은 자연스럽게 내려 마무리합니다.',
      },
      question_open: {
        text: '오늘 내린 **작은 선택 하나**가… 앞으로 오 년의 방향을 바꿀 수 있다고 믿으시나요? 그런데 왜 우리는 문 앞에서 자꾸 망설일까요?',
        coach: '첫 의문문은 끝을 자연스럽게 올리고, 둘째 문장은 "왜"에 힘을 준 뒤 부드럽게 내려 주세요.',
      },
      rhetorical_witty: {
        text: '아, 정말 **대단한** 아이디어네요! 그렇게 "완벽하다"던 계획이… [쉼] 하필 제일 중요한 걸 빼먹었군요.',
        coach: '"아"를 살짝 길게 끌고 "대단한"에 재치 있는 억양을 실은 뒤, 잠깐 멈추고 담백하게 끝내세요.',
      },
      dramatic_urgent: {
        text: '당장 멈춰요! 그 문 열지 마세요 — 여기서 **한 걸음만** 더 가면 동트기 전에 모든 단서가 사라집니다!',
        coach: '에너지를 높이고 호흡을 짧게 끊어 긴박감을 살려 주세요.',
      },
      whisper_intimate: {
        text: '[작은 숨] 사실… 이 이야기는 아무에게도 한 적이 없어요. 가끔은 침묵이, [쉼] 마음을 지키는 유일한 방법일 때도 있거든요.',
        coach: '마이크에 조금 더 가까이 대고 속삭이듯 차분하고 천천히 읽어 주세요.',
      },
      podcast_excited: {
        text: '잠깐만요, 여기서부터가 **진짜 핵심**이에요! 시장이 조용한 것 같죠? [쉼] 전혀 아니에요 — 수면 아래서는 거대한 변화가 움직이고 있거든요!',
        coach: '친한 친구와 수다 떠는 팟캐스트 진행자처럼 밝고 생동감 있게 말하세요.',
      },
      list_contrast: {
        text: '**시간이 부족해서**도 아니고, **도구가 없어서**도 아닙니다; 우리를 붙잡는 진짜 이유는… 매일 아침의 작은 미룸일 뿐입니다.',
        coach: '앞의 두 조건은 리듬감 있게 올리고, 잠시 멈춘 뒤 결론을 단단하게 강조하세요.',
      },
      report_authority: {
        text: '오늘 거래에서 국제 금값은 **일 점 팔 퍼센트** 상승하며 새로운 고점에 근접했습니다. 전문가들은 현금 비중을 유지하고 추격 매수를 주의하라고 조언합니다.',
        coach: '뉴스 앵커처럼 숫자와 조사 발음을 또박또박 안정감 있게 읽어 주세요.',
      },
      natural_breath: {
        text: '음… 잠깐만 기억해 볼게요. [가벼운 웃음] 맞아요! 그날 분명 맑은 날씨였는데 다들 우산을 챙겨 나왔지 뭐예요.',
        coach: '연기하지 말고 실제 대화하듯 자연스러운 멈춤과 가벼운 웃음을 담아 주세요.',
      },
    },
    ja: {
      neutral_warm: {
        text: 'その日の午後、雨はとても静かに降っていましたが、[間] 小さな部屋の**ぬくもり**だけは不思議と心地よかったのです。私は湯呑みを置き、曇った窓の向こうの灯りを見つめました。',
        coach: '落ち着いた語り口で。一文目は余韻を残し、二文目の語尾を自然に下ろして単調さを避けます。',
      },
      question_open: {
        text: '今日の**たった一つの選択**が…五年後の未来を変えると本気で信じますか？では、なぜ私たちは扉の前で立ち止まってしまうのでしょう？',
        coach: '一つ目の疑問文は語尾を自然に上げ、二つ目は「なぜ」にアクセントを置いて柔らかく収めます。',
      },
      rhetorical_witty: {
        text: 'へえ、それは**見事な**計画ですね！あれほど「完璧」だったはずなのに…[間] 一番肝心なところを忘れていますよ。',
        coach: '「へえ」を少し遊ばせ、「見事な」に皮肉めいた抑揚をつけ、一拍置いてスパッと締めます。',
      },
      dramatic_urgent: {
        text: '待って、止まって！その扉を開けないで——あと**一歩**踏み出したら、夜明け前にすべての手がかりが消えてしまう！',
        coach: '声の張りを強め、テンポを上げて緊迫感をはっきり出してください。',
      },
      whisper_intimate: {
        text: '[小さな息] 実はね…このことは誰にも話したことがないんだ。時には沈黙こそが、[間] 心を守るたった一つの場所になるんだよ。',
        coach: 'マイクに少し近づき、息を混ぜた優しい小さな声でゆっくり語ります。',
      },
      podcast_excited: {
        text: 'ちょっと待って、ここからが**一番おもしろい**んです！市場は静かに見えますよね？[間] ところが全然違うんです——水面下では大きな波が動いているんですよ！',
        coach: 'ポッドキャストで友人に熱く語るように、笑顔の響きと弾むテンポで話します。',
      },
      list_contrast: {
        text: '**時間が足りない**わけでも、**道具がない**わけでもありません。本当に足を止めているのは…毎朝のちょっとした先延ばしなのです。',
        coach: '前半の二つをリズムよくつなぎ、「のは…」の後に間を置いて結論を力強く届けます。',
      },
      report_authority: {
        text: '本日の市場では、国際金価格が**一点八パーセント**上昇し、新たな高値圏に迫りました。専門家は現金比率を保ち、高値追いを避けるよう助言しています。',
        coach: 'ニュース原稿のように数字を明瞭に、句読点で丁寧に息継ぎしてください。',
      },
      natural_breath: {
        text: 'えっと…ちょっと待ってくださいね。[軽く笑う] そうそう！あの日すごく晴れていたのに、みんな傘を持ってきていたんですよ。',
        coach: '普段の会話のように力を抜き、自然な間と軽い笑い声をそのまま残します。',
      },
    },
  });

  function getScriptsForLang(langCode) {
    const clean = SCRIPTS_BY_LANG[langCode] ? langCode : 'vi';
    const map = SCRIPTS_BY_LANG[clean];
    return EMOTION_ANCHORS.map((anchor) => ({
      ...anchor,
      lang: clean,
      text: map[anchor.id]?.text || SCRIPTS_BY_LANG.vi[anchor.id].text,
      coach: map[anchor.id]?.coach || SCRIPTS_BY_LANG.vi[anchor.id].coach,
    }));
  }

  function getLangMeta(langCode) {
    return (
      VOICE_LANGUAGES.find((l) => l.code === langCode || l.bcp47 === langCode) ||
      VOICE_LANGUAGES[0]
    );
  }

  NS.giongDangScripts = Object.freeze({
    VOICE_LANGUAGES,
    EMOTION_ANCHORS,
    SCRIPTS_BY_LANG,
    getScriptsForLang,
    getLangMeta,
  });
})(typeof window !== 'undefined' ? window : globalThis);
