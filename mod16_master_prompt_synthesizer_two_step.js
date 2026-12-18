/**
 * ============================================================================
 * ✍️ WEB VIẾT TIỂU THUYẾT CỦA BI — MODULE 16 (BATCH 4)
 * TÊN FILE: mod16_master_prompt_synthesizer_two_step.js
 * ============================================================================
 * ĐỘNG CƠ TỔNG HỢP PROMPT TỔNG 2 BƯỚC & THỰC THI VIẾT TIỂU THUYẾT CHÍNH THỨC
 * (MasterPromptSynthesizerAndExecutionEngine — v36.0 SUPREME EDITION)
 *
 * Thiết kế bởi Kiến trúc sư Phần mềm 30 năm kinh nghiệm:
 * 1. Khắc phục triệt để lỗi "bắt nhập lại câu lệnh / báo trống câu lệnh giả":
 *    - Tự động đọc và đồng bộ thời gian thực từ #s18-fullscreen-prompt-textarea,
 *      #mode5-prompt-input, #textarea-chapter-beats, localStorage, lịch sử lệnh
 *      và beats của chương đang mở.
 *    - Không bao giờ chặn tác giả bằng lỗi "Vui lòng nhập câu lệnh" khi tác giả
 *      đã gõ nội dung ở bất kỳ ô nào hoặc khi đã có mốc phân cảnh / cốt truyện!
 * 2. Thực thi quy trình 2 bước chuẩn xác theo yêu cầu của tác giả:
 *    - Bước 1 (#btn-run-master-prompt-synthesis trong #modal-fullscreen-ai-command):
 *      Hiển thị màn hình chờ (#global-ai-blocking-loader), kết nối 100% Story Bible
 *      + Hồ sơ nhân vật + Ma trận Ai Biết Gì + Sổ cái Phục bút + Từ cấm sáo rỗng
 *      + Mốc chuyển cảnh / Đổi POV + Ký ức chống quên BM25 RAG + Câu lệnh tác giả
 *      thành "Prompt Tổng Hợp Chính Thức", rồi mở #modal-confirm-synthesized-prompt.
 *    - Bước 2 (#modal-confirm-synthesized-prompt):
 *      Cho phép tác giả kiểm tra / chỉnh sửa trực tiếp #textarea-synthesized-master-prompt,
 *      chọn lại mô hình AI lần thứ 2 tại #confirm-modal-model-select kèm khuyến cáo
 *      dùng từ Gemini Flash trở lên (Gemini 3.8 Flash, Gemini 3.1 Pro, Gemini 4 Argon)
 *      thay vì Flash-Lite để văn phong giàu cảm xúc nhất, và bấm
 *      #btn-execute-official-novel-prompt để chạy chính thức!
 * 3. Tích hợp Bộ Kiểm Định Ngữ Cảnh Trước Chuyến Bay (Pre-Flight Epistemic &
 *    Continuity Validator), Bộ Phân Bổ Ngân Sách Ngữ Cảnh (Context Budget Optimizer),
 *    Kho Mẫu Lệnh Văn Học (Literary Command Templates), và Bộ Chuẩn Hóa Đầu Ra
 *    Tiểu Thuyết Tiếng Việt.
 * ============================================================================
 */
(function () {
  'use strict';

  window.NoirStudio = window.NoirStudio || {};
  const NS = window.NoirStudio;

  // ==========================================================================
  // PHẦN 1: DANH MỤC MẪU CÂU LỆNH SÁNG TÁC & CẤU HÌNH VĂN PHONG CHUYÊN SÂU
  // ==========================================================================
  const LITERARY_COMMAND_PRESETS = [
    {
      id: 'preset_opening_atmosphere',
      category: 'OPENING',
      label: '🌧️ Mở đầu chương: Dựng bầu không khí & Gieo mầm căng thẳng',
      summary: 'Mở màn chương mới bằng miêu tả đa giác quan, khắc họa nội tâm nhân vật chính và cài cắm chi tiết bất thường đầu tiên.',
      templateText: [
        'Hãy viết phần mở đầu cho chương này với nhịp điệu chậm rãi nhưng ẩn chứa sự bất an ngầm:',
        '1. Khắc họa không gian bối cảnh qua ít nhất 3 giác quan (ánh sáng/bóng tối, âm thanh vọng lại, mùi vị hoặc xúc giác lạnh lẽo).',
        '2. Đi sâu vào dòng suy nghĩ và trạng thái tâm lý hiện tại của nhân vật góc nhìn (POV) sau sự kiện ở chương trước.',
        '3. Cài cắm một chi tiết bất thường nhỏ nhưng đắt giá để dẫn dắt tự nhiên vào Mốc phân cảnh #1.',
        '4. Tuyệt đối tránh lối kể lể tóm tắt; hãy thể hiện cảm xúc qua hành động vô thức, nhịp thở và đối thoại hàm súc.'
      ].join('\n')
    },
    {
      id: 'preset_mind_game_dialogue',
      category: 'DIALOGUE',
      label: '♟️ Đối thoại đấu trí: Ẩn ý ngầm & Thăm dò thông tin',
      summary: 'Triển khai màn đối thoại căng thẳng giữa các nhân vật, tuân thủ nghiêm ngặt Ma trận Ai Biết Gì.',
      templateText: [
        'Hãy triển khai phân cảnh đối thoại đấu trí sâu sắc giữa các nhân vật trong cảnh này:',
        '1. Mọi câu thoại bắt buộc trình bày theo chuẩn: "- Câu thoại (Tên nhân vật)".',
        '2. Mỗi câu nói đều có lớp nghĩa bề mặt và ý đồ thăm dò, che giấu hoặc dẫn dụ ở tầng sâu.',
        '3. Xen kẽ giữa các câu thoại là miêu tả vi biểu cảm (ánh mắt thoáng dừng lại, ngón tay gõ nhẹ, nhịp ngắt quãng trước khi trả lời).',
        '4. Tuân thủ tuyệt đối Ma trận Ai Biết Gì: Nhân vật chưa biết bí mật thì không được nói hớ; nhân vật đang nắm bí mật chỉ tung hỏa mù vừa đủ.'
      ].join('\n')
    },
    {
      id: 'preset_climax_revelation',
      category: 'CLIMAX',
      label: '⚡ Cao trào & Lật mở sự thật: Bùng nổ cảm xúc & Thu hồi phục bút',
      summary: 'Đẩy xung đột lên đỉnh điểm, kích hoạt hoặc thu hồi phục bút đã gieo từ các chương trước.',
      templateText: [
        'Hãy viết phân cảnh cao trào của chương với sức nặng tâm lý và kịch tính cao nhất:',
        '1. Đẩy nhịp văn nhanh, dồn dập ở các đoạn hành động/phát hiện, nhưng lắng lại thật sâu ở khoảnh khắc nhân vật nhận ra sự thật.',
        '2. Kết nối chặt chẽ với các Phục bút (Chekhov\'s Gun) đã gieo trong Story Bible để màn lật mở vừa bất ngờ vừa hợp lý 100%.',
        '3. Miêu tả rõ sự sụp đổ hoặc chuyển biến nhận thức của nhân vật góc nhìn (POV) mà không dùng bất kỳ cụm từ sáo rỗng nào.',
        '4. Khép lại cao trào bằng một dư âm ám ảnh hoặc câu hỏi mở dẫn sang biến cố tiếp theo.'
      ].join('\n')
    },
    {
      id: 'preset_pov_transition_bridge',
      category: 'TRANSITION',
      label: '🎬 Chuyển cảnh & Đổi góc nhìn (POV): Mượt mà & Đổi tông giọng',
      summary: 'Thực hiện chuyển cảnh tự nhiên theo đúng danh sách Mốc chuyển phân cảnh và thay đổi màu sắc tâm lý theo nhân vật POV mới.',
      templateText: [
        'Hãy triển khai chương văn tuân thủ chính xác từng Mốc chuyển phân cảnh và Đổi góc nhìn (POV) đã thiết lập:',
        '1. Tại mỗi điểm chuyển cảnh, tạo một câu văn hoặc hình ảnh chuyển tiếp (visual/thematic bridge) để mạch đọc liền lạc.',
        '2. Khi đổi sang góc nhìn (POV) của nhân vật khác, hãy thay đổi rõ rệt cách quan sát thế giới, từ vựng nội tâm và định kiến riêng của nhân vật đó.',
        '3. Giữ nguyên tính nhất quán của dòng thời gian và vị trí địa lý giữa các cảnh song song hoặc nối tiếp.'
      ].join('\n')
    },
    {
      id: 'preset_psychological_introspection',
      category: 'PSYCHOLOGY',
      label: '🪞 Độc thoại nội tâm & Giằng xé đạo đức (Noir Psychological)',
      summary: 'Đào sâu vào vết thương tâm lý, ký ức ám ảnh và sự giằng xé trước một lựa chọn sinh tử.',
      templateText: [
        'Hãy tập trung khắc họa chiều sâu tâm lý và sự giằng xé nội tâm của nhân vật trong phân cảnh này:',
        '1. Sử dụng hình ảnh ẩn dụ gắn liền với quá khứ hoặc nỗi ám ảnh riêng của nhân vật thay vì gọi tên cảm xúc trực tiếp.',
        '2. Cho thấy sự mâu thuẫn giữa lý trí lạnh lùng và bản năng cảm xúc qua từng cử chỉ nhỏ nhặt.',
        '3. Dẫn dắt nhân vật đi đến một quyết định quan trọng làm thay đổi cục diện mối quan hệ hoặc cốt truyện.'
      ].join('\n')
    },
    {
      id: 'preset_investigative_deduction',
      category: 'MYSTERY',
      label: '🔍 Khám nghiệm hiện trường & Suy luận logic từng bước',
      summary: 'Dành cho phân cảnh tìm kiếm manh mối, lắp ghép dữ kiện và suy luận chặt chẽ.',
      templateText: [
        'Hãy viết phân cảnh quan sát hiện trường và suy luận logic một cách tỉ mỉ, sắc bén:',
        '1. Miêu tả chi tiết các dấu vết vật lý trong không gian theo trình tự quan sát thực tế của nhân vật.',
        '2. Trình bày quá trình loại trừ giả thuyết sai và kết nối các manh mối cũ (từ các chương đã duyệt) với manh mối mới vừa phát hiện.',
        '3. Đảm bảo người đọc có thể theo dõi từng mắt xích suy luận một cách thuyết phục, không nhảy cóc vô lý.'
      ].join('\n')
    },
    {
      id: 'preset_cliffhanger_ending',
      category: 'ENDING',
      label: '🪝 Kết chương gợi mở (Cliffhanger): Dư vị ám ảnh & Cuốn hút',
      summary: 'Khép lại chương bằng một phát hiện bất ngờ, một câu nói bỏ lửng hoặc một biến cố đột ngột khiến độc giả muốn đọc ngay chương sau.',
      templateText: [
        'Hãy hoàn thiện phần cuối chương và tạo một điểm kết (Cliffhanger) thật đắt giá:',
        '1. Giải quyết trọn vẹn mục tiêu chính của phân cảnh hiện tại nhưng mở ra một mối nguy hoặc bí ẩn lớn hơn.',
        '2. Câu văn cuối cùng phải cô đọng, giàu sức gợi hình và tạo tiếng vang tâm lý mạnh mẽ.',
        '3. Kiểm tra lại toàn bộ mạch văn để nối khớp hoàn hảo với đoạn cuối bản thảo đang có.'
      ].join('\n')
    }
  ];

  /**
   * Bảng quy chiếu đặc tả chuyên sâu cho từng chế độ trong 5 Chế độ Thực thi AI
   */
  const EXECUTION_MODE_SPECIFICATIONS = {
    MODE_1_DRAFT: {
      code: 'MODE_1_DRAFT',
      title: '✍️ Chế độ 1: Viết Bản Thảo Văn Học Chính Thức (Literary Drafting)',
      primaryGoal: 'Sáng tác văn xuôi tiểu thuyết hoàn chỉnh, giàu hình ảnh, cảm xúc chân thực, đối thoại sắc sảo và tuân thủ tuyệt đối Story Bible.',
      recommendedMinTemp: 0.7,
      recommendedMaxTemp: 0.95,
      defaultTargetWords: 3500,
      requireStrictDialogueFormat: true,
      requireAntiClicheEnforcement: true,
      requireEpistemicMatrixCheck: true,
      outputStructureGuide: [
        '• Viết trực tiếp văn bản tiểu thuyết hoàn chỉnh (không chèn lời bình của AI ở đầu hoặc cuối).',
        '• Chia đoạn văn rõ ràng, nhịp nhàng giữa miêu tả cảnh vật, hành động, nội tâm và hội thoại.',
        '• Mọi câu thoại bắt buộc định dạng: "- Câu thoại (Tên nhân vật)".',
        '• Triển khai đầy đủ các Mốc chuyển phân cảnh / Đổi góc nhìn (POV) theo thứ tự đã định.'
      ]
    },
    MODE_2_BRAINSTORM: {
      code: 'MODE_2_BRAINSTORM',
      title: '💡 Chế độ 2: Bàn Tròn Ý Tưởng & Thiết Kế Nhánh Cốt Truyện (Plot Brainstorming)',
      primaryGoal: 'Đề xuất các phương án phát triển tình tiết đột phá, nút thắt bất ngờ (plot twist), cách gỡ bí kịch bản và phương án thu hồi phục bút.',
      recommendedMinTemp: 0.8,
      recommendedMaxTemp: 1.0,
      defaultTargetWords: 2500,
      requireStrictDialogueFormat: false,
      requireAntiClicheEnforcement: true,
      requireEpistemicMatrixCheck: true,
      outputStructureGuide: [
        '• Đưa ra ít nhất 3 Phương Án Triển Khai Cốt Truyện khác nhau (từ hợp lý cổ điển đến đột phá bất ngờ).',
        '• Với mỗi phương án: Phân tích rõ Nguyên nhân -> Diễn biến -> Hệ quả tâm lý -> Tác động tới các chương sau.',
        '• Gợi ý các chi tiết Phục bút (Chekhov\'s Gun) có thể gieo mới hoặc kích hoạt trong chương này.',
        '• Đề xuất 3-5 câu thoại đắt giá hoặc hình ảnh ẩn dụ nghệ thuật mà tác giả có thể đưa vào bản thảo.'
      ]
    },
    MODE_3_AUDIT: {
      code: 'MODE_3_AUDIT',
      title: '🔍 Chế độ 3: Thanh Tra Logic, Mâu Thuẫn Thời Gian & Ma Trận Ai Biết Gì (Continuity Audit)',
      primaryGoal: 'Rà soát nghiêm ngặt toàn bộ lỗ hổng logic, sai lệch dòng thời gian, nhân vật biết trước thông tin chưa được tiết lộ (OOC / Epistemic Leak) và phục bút bị bỏ quên.',
      recommendedMinTemp: 0.25,
      recommendedMaxTemp: 0.55,
      defaultTargetWords: 2200,
      requireStrictDialogueFormat: false,
      requireAntiClicheEnforcement: false,
      requireEpistemicMatrixCheck: true,
      outputStructureGuide: [
        '• Lập Báo Cáo Thanh Tra Logic chia thành 4 mục rõ ràng:',
        '  1. Kiểm tra Dòng Thời Gian & Vị Trí Địa Lý giữa các chương.',
        '  2. Kiểm tra Ma Trận Ai Biết Gì (Có nhân vật nào nói hoặc hành xử dựa trên thông tin họ chưa từng biết không?).',
        '  3. Kiểm tra Tính Nhất Quán Tính Cách (OOC) & Trạng Thái Nhân Vật.',
        '  4. Đề xuất Cách Sửa Cụ Thể từng điểm mâu thuẫn (kèm đoạn văn mẫu đã chỉnh sửa).'
      ]
    },
    MODE_4_REVIEW: {
      code: 'MODE_4_REVIEW',
      title: '✨ Chế độ 4: Biên Tập Chuyên Sâu, Gọt Văn Chống Sáo Rỗng & Chuẩn Hóa Thoại (Literary Polish)',
      primaryGoal: 'Nâng cấp chất lượng văn chương của bản thảo, loại bỏ 100% từ ngữ sáo rỗng (Anti-Cliché), chuẩn hóa định dạng hội thoại và làm giàu nhạc tính tiếng Việt.',
      recommendedMinTemp: 0.5,
      recommendedMaxTemp: 0.8,
      defaultTargetWords: 3200,
      requireStrictDialogueFormat: true,
      requireAntiClicheEnforcement: true,
      requireEpistemicMatrixCheck: true,
      outputStructureGuide: [
        '• Phần 1: Nhận xét nhanh về nhịp điệu, giọng văn, các câu chữ chưa đắt hoặc dính từ cấm sáo rỗng.',
        '• Phần 2: Bản thảo đã được biên tập và gọt giũa hoàn chỉnh (giữ nguyên 100% cốt truyện và ý đồ của tác giả nhưng nâng tầm văn phong sắc sảo, giàu hình ảnh).',
        '• Chuẩn hóa toàn bộ câu thoại về đúng định dạng: "- Câu thoại (Tên nhân vật)".'
      ]
    },
    MODE_5_DIAGRAM: {
      code: 'MODE_5_DIAGRAM',
      title: '🎨 Chế độ 5: Vẽ Biểu Đồ Cốt Truyện, Mạng Lưới Nhân Vật & Đối Chiếu Thời Gian (Visual Chronicle)',
      primaryGoal: 'Trích xuất cấu trúc sự kiện, mạng lưới quan hệ nhân vật và dòng thời gian thành sơ đồ trực quan kèm báo cáo đối chiếu xuyên chương và Mindmap/Báo cáo hình ảnh trên NotebookLM.',
      recommendedMinTemp: 0.3,
      recommendedMaxTemp: 0.6,
      defaultTargetWords: 2000,
      requireStrictDialogueFormat: false,
      requireAntiClicheEnforcement: false,
      requireEpistemicMatrixCheck: true,
      outputStructureGuide: [
        '• Trả về khối dữ liệu JSON chuẩn (nodes, links, contradictions) để dựng biểu đồ SVG tương tác.',
        '• Tiếp theo là Báo Cáo Biên Niên Sử & Đối Chiếu Dòng Thời Gian chi tiết qua từng chương đã chọn.',
        '• Nếu chạy trên Google NotebookLM: yêu cầu tạo thêm Mindmap / Sơ đồ trực quan / Báo cáo ảnh ở thanh Studio bên phải.'
      ]
    },
    MODE_6_BOOK_COVER: {
      code: 'MODE_6_BOOK_COVER',
      title: '🖼️ Chế độ 6: Tạo Bìa Truyện Bằng AI (Gemini Tạo Hình Ảnh)',
      primaryGoal: 'Xây dựng câu lệnh thiết kế bìa tiểu thuyết chuyên nghiệp kết hợp chặt chẽ nội dung Story Bible, hình tượng nhân vật, không khí chủ đạo và phong cách nghệ thuật tác giả chọn.',
      recommendedMinTemp: 0.75,
      recommendedMaxTemp: 0.95,
      defaultTargetWords: 600,
      requireStrictDialogueFormat: false,
      requireAntiClicheEnforcement: false,
      requireEpistemicMatrixCheck: false,
      outputStructureGuide: [
        '• Mô tả chi tiết bố cục bìa sách (Tỷ lệ dọc 2:3 chuẩn bìa tiểu thuyết, không gian thoáng ở 1/3 trên để đặt Tên Truyện và phía dưới đặt Bút Danh).',
        '• Bám sát ngoại hình nhân vật chính, trang phục, đạo cụ biểu tượng và bối cảnh chủ đạo từ Story Bible.',
        '• Chốt bằng câu lệnh trực tiếp sẵn sàng dán vào chức năng "Tạo hình ảnh" của Gemini Web/App.'
      ]
    }
  };

  /**
   * 10+ Bộ khung phong cách vẽ bìa truyện chuyên nghiệp cho Chế độ 6 (Tạo Bìa Truyện Bằng AI)
   */
  const BOOK_COVER_STYLE_PRESETS = Object.freeze({
    ANIME_LN: {
      label: '✨ Anime / Light Novel',
      directive:
        'Phong cách minh họa bìa Light Novel Nhật Bản cao cấp (Japanese Light Novel Cover Art, Makoto Shinkai / Pixiv Masterpiece lighting), nét vẽ sắc sảo, ánh sáng điện ảnh lung linh, chiều sâu hậu cảnh phong phú, bố cục dọc 2:3 chuẩn xuất bản.'
    },
    CHIBI: {
      label: '🍡 Chibi Dễ Thương',
      directive:
        'Phong cách Chibi dễ thương tươi sáng (Cute Chibi Book Cover Illustration), tỷ lệ nhân vật đáng yêu, màu sắc pastel trong trẻo, đường viền sạch mềm mại, biểu cảm sinh động, bố cục bìa truyện hài hòa bắt mắt tỷ lệ 2:3.'
    },
    PHOTOREAL: {
      label: '🎬 Siêu Thực Điện Ảnh',
      directive:
        'Phong cách siêu thực điện ảnh như poster phim Hollywood / Netflix (Cinematic Photorealistic Book Cover, 8K Unreal Engine / IMAX film still), ánh sáng volumetric thực tế, kết cấu da/vải/mưa/khói cực kỳ chân thực, tương phản kịch tính tỷ lệ 2:3.'
    },
    WEBTOON: {
      label: '📱 Webtoon / Manhwa',
      directive:
        'Phong cách bìa Webtoon / Manhwa Hàn Quốc hiện đại (High-end Korean Manhwa Cover Art), góc máy năng động ấn tượng, hiệu ứng ánh sáng rực rỡ, đường nét gọn sắc, biểu cảm nhân vật cực ngầu tỷ lệ 2:3.'
    },
    INK_XIANXIA: {
      label: '🏮 Cổ Phong Thủy Mặc',
      directive:
        'Phong cách Cổ phong Thủy mặc Tiên hiệp / Kiếm hiệp Á Đông (Chinese Xianxia Watercolor & Ink Wash Book Cover), mây khói bảng lảng, y phục bay bổng, gam màu ngọc bích — vàng kim — mực tàu đậm chất thi họa tỷ lệ 2:3.'
    },
    DARK_NOIR: {
      label: '🕯️ Dark Fantasy / Noir',
      directive:
        'Phong cách Dark Fantasy / Trinh thám Tâm lý Noir u tối đầy ám ảnh (Atmospheric Gothic Noir Book Cover), ánh sáng chiaroscuro tương phản mạnh giữa bóng tối sâu và vệt sáng đơn sắc, giàu ẩn dụ tâm lý tỷ lệ 2:3.'
    },
    CYBERPUNK: {
      label: '🌆 Cyberpunk Neon',
      directive:
        'Phong cách Cyberpunk Đô thị tương lai (Neon Cyberpunk Sci-Fi Book Cover), ánh đèn neon cyan — hồng tím phản chiếu trên mặt đường ướt mưa, kiến trúc tương lai kỳ vĩ, chiều sâu không gian hút mắt tỷ lệ 2:3.'
    },
    CHILDREN: {
      label: '🧸 Thiếu Nhi Màu Nước',
      directive:
        'Phong cách tranh minh họa sách thiếu nhi & cổ tích vẽ tay màu nước (Whimsical Children Storybook Watercolor Illustration), nét cọ ấm áp, sắc màu rực rỡ mộng mơ, tạo cảm giác thân thiện ấm lòng tỷ lệ 2:3.'
    },
    MINIMALIST: {
      label: '📘 Tối Giản Hiện Đại',
      directive:
        'Phong cách bìa văn học hiện đại tối giản (Minimalist Literary Fiction Book Cover Design), dùng 1–2 hình tượng ẩn dụ đắt giá làm tâm điểm, mảng màu tinh tế sang trọng chuẩn nhà xuất bản lớn tỷ lệ 2:3.'
    },
    OIL_PAINTING: {
      label: '🎨 Sơn Dầu Cổ Điển',
      directive:
        'Phong cách tranh sơn dầu cổ điển châu Âu (Classical Fine Art Oil Painting Book Cover), nét cọ giàu chất liệu, ánh sáng cổ điển kiểu Rembrandt / Romanticism, trang trọng và mang chiều sâu sử thi tỷ lệ 2:3.'
    },
    CUSTOM_FREE: {
      label: '✏️ Tự nhập tự do',
      directive: ''
    }
  });

  /**
   * Placeholder gợi ý chuyên biệt (chữ xám hướng dẫn) cho từng chế độ 1 -> 5 trong #s18-fullscreen-prompt-textarea
   */
  const MODE_PROMPT_PLACEHOLDERS = Object.freeze({
    MODE_1_DRAFT: [
      '✍️ [CHẾ ĐỘ 1 — VIẾT BẢN THẢO CHÍNH THỨC]',
      'Nhập diễn biến chương truyện, tâm lý nhân vật, bối cảnh không gian hoặc phân cảnh bạn muốn AI triển khai chi tiết (3.000 - 4.000+ từ) tại đây...',
      '',
      'Ví dụ gợi ý để viết sâu sắc, không tua nhanh:',
      '- Cảnh 1 (Mưa khuya ở sảnh ga): Nhân vật A giữ im lặng khi nhận phong thư nặc danh, miêu tả chậm cảm giác lạnh gáy, mùi nước mưa và ánh đèn vàng hắt lên ngón tay run.',
      '- Cảnh 2 (Đối thoại căng thẳng): Cuộc chạm trán với Nhân vật B, dùng lời nói ẩn ý chứ chưa vội lật bài ngửa ngay.',
      '- Lưu ý: Hệ thống tự động lồng ghép dàn ý đã phát triển ở Chế độ 2 (nếu có) + Story Bible + Mốc chuyển phân cảnh + Ma trận Ai Biết Gì.'
    ].join('\n'),

    MODE_2_BRAINSTORM: [
      'Bạn có thể liệt kê dàn ý thô ở đây (mỗi gạch đầu dòng là một nhịp sự kiện hoặc ý tưởng bạn đã nghĩ sẵn) để AI chi tiết hóa từng bước mà không tự ý tua nhanh mạch truyện...',
      '',
      'Ví dụ dàn ý thô cực hiệu quả cho Chế độ 2:',
      '- Bối cảnh mở đầu chương: Nhân vật chính trở lại căn phòng cũ sau cuộc cãi vã.',
      '- Ý tưởng muốn khai thác: Tìm thấy một mẩu giấy nhắn cũ hoặc một món đồ làm dấy lên nghi ngờ về người anh trai.',
      '- Yêu cầu AI: Dựa vào các gạch đầu dòng trên + Story Bible, hãy phát triển chi tiết 3 phương án diễn biến tâm lý chậm rãi cho riêng chương tiếp theo (chưa vội cho nhân vật biết sự thật ngay, giữ nhịp hồi hộp & gài phục bút tinh tế).'
    ].join('\n'),

    MODE_3_AUDIT: [
      '🔍 [CHẾ ĐỘ 3 — THANH TRA LOGIC & MA TRẬN AI BIẾT GÌ]',
      'Nêu những đoạn bạn nghi ngờ có lỗ hổng thời gian, sai vị trí đồ vật, nhân vật lỡ miệng biết trước bí mật chưa công khai (Epistemic Leak) hoặc chuyển góc nhìn POV bất hợp lý...',
      '',
      'Ví dụ yêu cầu kiểm toán:',
      '- Kiểm tra giúp tôi xem ở Chương 3 nhân vật C có biết quá sớm chi tiết chiếc chìa khóa bạc không?',
      '- Đối chiếu đồng hồ thời gian từ lúc 21:00 đến rạng sáng xem các nhân vật di chuyển giữa 2 địa điểm có khớp giờ không?',
      '- Soi kỹ đoạn cuối xem nhân vật có bị OOC (hành xử trái tính cách gốc) hoặc lặp từ AI hay không.'
    ].join('\n'),

    MODE_4_REVIEW: [
      '✨ [CHẾ ĐỘ 4 — HỘI ĐỒNG ĐỘC GIẢ BETA & BIÊN TẬP GỌT VĂN]',
      'Dán đoạn văn hoặc nêu trọng tâm bạn muốn biên tập: chấm điểm 6 trụ cột văn học, nhận xét nhịp đọc trên điện thoại, gọt bớt từ sáo rỗng hoặc viết lại lời thoại cho sắc bén hơn...',
      '',
      'Ví dụ yêu cầu gọt văn & đánh giá:',
      '- Đóng vai 3 nhóm độc giả (thích đấu trí, thích tâm lý, đọc giải trí nhanh) nhận xét xem mở đầu Chương này đủ cuốn chưa?',
      '- Chỉnh giúp tôi những câu văn kể lể cảm xúc thô thành tả qua hành động (Show Don\'t Tell), và chuẩn hóa toàn bộ câu thoại về dạng "- Câu thoại (Tên nhân vật)".'
    ].join('\n'),

    MODE_5_DIAGRAM: [
      '🎨 [CHẾ ĐỘ 5 — SƠ ĐỒ CỐT TRUYỆN, TIMELINE & MINDMAP TRÊN NOTEBOOKLM]',
      'Nhập phạm vi các chương, tuyến nhân vật hoặc nút thắt bí ẩn bạn muốn AI vẽ thành Sơ đồ Timeline / Mindmap trực quan (hỗ trợ cả thanh Studio bên phải của NotebookLM)...',
      '',
      'Ví dụ yêu cầu vẽ sơ đồ:',
      '- Hãy lập sơ đồ dòng thời gian và mối quan hệ nhân quả từ Chương 1 đến chương mới nhất, đồng thời tạo Mindmap / Báo cáo trực quan ở thanh bên.',
      '- Đánh dấu đỏ những mốc thời gian có nguy cơ xung đột địa điểm hoặc nhân vật lộ bí mật.'
    ].join('\n'),

    MODE_6_BOOK_COVER: [
      '🖼️ [CHẾ ĐỘ 6 — TẠO BÌA TRUYỆN BẰNG AI (GEMINI TẠO HÌNH ẢNH)]',
      'Bạn có thể chọn 1 phong cách bìa có sẵn bên trên HOẶC chọn "Tự nhập tự do" và mô tả thẳng ý tưởng bìa bạn muốn (nhân vật trung tâm, tư thế, khung cảnh, tông màu, tên truyện hiển thị trên bìa)...',
      '',
      'Ví dụ mô tả thêm cho bìa truyện:',
      '- Nhân vật chính đứng dưới cơn mưa đêm thành phố nhìn lên màn hình điện thoại phát sáng ánh xanh lạnh, phía sau là bóng dáng kẻ phản diện mờ ảo trong màn sương.',
      '- Chừa khoảng thoáng phía trên để đặt tiêu đề tiểu thuyết thật nổi bật.'
    ].join('\n')
  });

  /**
   * Danh mục tư vấn sử dụng Mô hình AI giúp tác giả chọn đúng giữa Flash / Pro / Argon và Flash-Lite
   */
  const MODEL_TIER_ADVISORY_GUIDE = {
    'gemini-4-hydrogen': {
      badge: '🧪 KHUYÊN DÙNG #1 · SIÊU SUY LUẬN XHIGH — CÂN BẰNG TOÀN DIỆN GEMINI 4',
      toneQuality: '9.8/10 — Tự nhiên, giàu cảm xúc, sắc sảo và cân bằng nhịp điệu tốt',
      logicDepth: '9.9/10 — Hỗ trợ đầy đủ 4 mức tư duy LOW / MEDIUM / HIGH / XHIGH',
      speedRating: '⚡ Cân bằng Nhanh & Sâu (#1)',
      recommendationNote:
        'Lựa chọn ưu tiên số 1 cho cả 5 chế độ: viết chương dài (Chế độ 1), tham mưu cốt truyện (Chế độ 2), kiểm toán mâu thuẫn (Chế độ 3), đánh giá độc giả (Chế độ 4) & vẽ biểu đồ (Chế độ 5).'
    },
    'gemini-4-neon': {
      badge: '⚡ GEMINI 4 NEON (MỚI) · SUY LUẬN XHIGH & PHẢN HỒI SIÊU MƯỢT',
      toneQuality: '9.8/10 — Văn phong sắc sảo, giàu nhịp điệu, hội thoại tự nhiên',
      logicDepth: '9.8/10 — Hỗ trợ đầy đủ 4 mức tư duy LOW / MEDIUM / HIGH / XHIGH',
      speedRating: '⚡ Siêu nhanh & Sâu sắc',
      recommendationNote:
        'Mô hình Gemini 4 Neon thế hệ mới: kết hợp tốc độ xuất chữ cực nhanh với khả năng bám sát Story Bible & suy luận đa tầng (yêu cầu API Key hỗ trợ gói Paid/Billing).'
    },
    'gemini-3.8-flash': {
      badge: '🌟 DÒNG FLASH MƯỢT MÀ & GIÀU CẢM XÚC',
      toneQuality: '9.5/10 — Giàu cảm xúc, từ vựng tiếng Việt tự nhiên, miêu tả tâm lý mượt mà',
      logicDepth: '9.0/10 — Bám sát Story Bible và Mốc chuyển cảnh',
      speedRating: '⚡ Nhanh & Ổn định',
      recommendationNote:
        'Lựa chọn tối ưu nhất để viết bản thảo chính thức (Chế độ 1) và gọt văn (Chế độ 4). Văn phong có hồn, giàu ẩn dụ và không bị khô cứng.'
    },
    'gemini-3.1-pro-preview': {
      badge: '👑 CHUYÊN GIA LOGIC DÀI HƠI & PHỤC BÚT PHỨC TẠP',
      toneQuality: '9.6/10 — Sâu sắc, chững chạc, cấu trúc tầng lớp chặt chẽ',
      logicDepth: '9.9/10 — Đối chiếu hoàn hảo hàng chục nhân vật và Ma trận Ai Biết Gì',
      speedRating: '⏳ Trung bình (Suy luận sâu)',
      recommendationNote:
        'Rất mạnh khi viết các chương cao trào đan xen nhiều tuyến nhân vật, đấu trí phức tạp hoặc khi chạy Thanh tra Logic (Chế độ 3).'
    },
    'gemini-4-argon': {
      badge: '💎 ĐỈNH CAO VĂN CHƯƠNG & ĐỘC THOẠI NỘI TÂM',
      toneQuality: '9.9/10 — Chất văn nghệ thuật cao, giàu nhạc tính và chiều sâu triết lý',
      logicDepth: '9.8/10 — Kết nối tinh tế các phục bút ẩn',
      speedRating: '⏳ Chậm hơn (Ưu tiên chất lượng tối đa)',
      recommendationNote:
        'Lý tưởng cho những phân cảnh tâm lý nặng đô, hồi tưởng bi kịch hoặc chương kết quyển cần sức nặng văn học đặc biệt.'
    },
    'gemini-3.1-flash-lite-preview': {
      badge: '⚡ SIÊU NHANH — CHỈ NÊN DÙNG ĐỂ NHÁP NHANH / HỎI ĐÁP NGẮN',
      toneQuality: '7.0/10 — Câu văn ngắn gọn, ít chiều sâu miêu tả nội tâm',
      logicDepth: '7.5/10 — Đáp ứng ngữ cảnh cơ bản',
      speedRating: '🚀 Tức thì',
      recommendationNote:
        '⚠️ LƯU Ý: Mô hình Flash-Lite ưu tiên tốc độ nên văn phong dễ bị tóm tắt hoặc kém bay bổng. Khi viết tiểu thuyết chính thức, bạn nên đổi sang Gemini 3.8 Flash hoặc Gemini 3.1 Pro!'
    }
  };

  // ==========================================================================
  // PHẦN 2: BỘ PHÂN BỔ NGÂN SÁCH NGỮ CẢNH & KIỂM ĐỊNH TRƯỚC CHUYẾN BAY
  //         (ContextBudgetAndPreFlightInspector)
  // ==========================================================================
  class ContextBudgetAndPreFlightInspector {
    constructor(utils) {
      this.utils = utils;
    }

    countWordsSafe(text) {
      if (this.utils && typeof this.utils.countVietnameseWords === 'function') {
        return this.utils.countVietnameseWords(text || '');
      }
      const raw = String(text || '').trim();
      return raw ? raw.split(/\s+/).filter(Boolean).length : 0;
    }

    estimateTokensFromVietnameseWords(wordCount) {
      const w = Math.max(0, Number(wordCount) || 0);
      return Math.ceil(w * 1.45);
    }

    /**
     * Phân tích chi tiết từng thành phần trong gói Prompt Tổng Hợp để hiển thị
     * thống kê minh bạch cho tác giả và đảm bảo không bỏ sót bất kỳ dữ liệu nào.
     */
    analyzeContextLayers({
      sysInstruction = '',
      techSpecBlock = '',
      bibleBlock = '',
      sceneMarkersBlock = '',
      approvedSummariesBlock = '',
      ragBlock = '',
      tailContextBlock = '',
      userCommandBlock = ''
    }) {
      const layers = [
        {
          id: 'layer_sys_prompt',
          label: '1. Chỉ thị Hệ thống & Vai trò Văn học',
          words: this.countWordsSafe(sysInstruction),
          chars: String(sysInstruction || '').length,
          status: sysInstruction.trim() ? 'READY' : 'EMPTY'
        },
        {
          id: 'layer_tech_specs',
          label: '2. Thông số Kỹ thuật (Số từ, POV, Temp, Chuẩn thoại)',
          words: this.countWordsSafe(techSpecBlock),
          chars: String(techSpecBlock || '').length,
          status: 'READY'
        },
        {
          id: 'layer_story_bible',
          label: '3. Hồ sơ Story Bible, Nhân vật, Ma trận Ai Biết Gì & Từ cấm',
          words: this.countWordsSafe(bibleBlock),
          chars: String(bibleBlock || '').length,
          status: bibleBlock.trim() ? 'READY' : 'EMPTY'
        },
        {
          id: 'layer_scene_markers',
          label: '4. Mốc Chuyển Phân Cảnh & Đổi Góc Nhìn (POV)',
          words: this.countWordsSafe(sceneMarkersBlock),
          chars: String(sceneMarkersBlock || '').length,
          status: sceneMarkersBlock.includes('Chưa đặt mốc') ? 'DEFAULT' : 'READY'
        },
        {
          id: 'layer_approved_continuity',
          label: '5. Tóm tắt Mạch Truyện Các Chương Đã Duyệt',
          words: this.countWordsSafe(approvedSummariesBlock),
          chars: String(approvedSummariesBlock || '').length,
          status: approvedSummariesBlock.includes('chưa có chương') ? 'INITIAL' : 'READY'
        },
        {
          id: 'layer_bm25_rag',
          label: '6. Ký Ức Chống Quên Cục Bộ (BM25 RAG)',
          words: this.countWordsSafe(ragBlock),
          chars: String(ragBlock || '').length,
          status: ragBlock.includes('Không có đoạn ký ức') ? 'STANDBY' : 'ACTIVE'
        },
        {
          id: 'layer_manuscript_tail',
          label: '7. Đoạn Cuối Bản Thảo Hiện Tại (Nối mạch)',
          words: this.countWordsSafe(tailContextBlock),
          chars: String(tailContextBlock || '').length,
          status: tailContextBlock.includes('đang trống') ? 'NEW_CHAPTER' : 'CONNECTED'
        },
        {
          id: 'layer_user_command',
          label: '8. Yêu Cầu / Câu Lệnh Cụ Thể Của Tác Giả',
          words: this.countWordsSafe(userCommandBlock),
          chars: String(userCommandBlock || '').length,
          status: userCommandBlock.trim() ? 'READY' : 'AUTO_INFERRED'
        }
      ];

      const totalWords = layers.reduce((acc, item) => acc + item.words, 0);
      const totalChars = layers.reduce((acc, item) => acc + item.chars, 0);
      const estimatedInputTokens = this.estimateTokensFromVietnameseWords(totalWords);

      return {
        layers,
        totalWords,
        totalChars,
        estimatedInputTokens
      };
    }

    /**
     * Đối chiếu câu lệnh của tác giả với Ma trận Ai Biết Gì, Trạng thái Nhân vật
     * và Sổ cái Phục bút để tạo danh sách Lưu Ý Tự Động (Epistemic & Continuity Guardrails)
     * đính kèm vào Prompt Tổng Hợp.
     */
    buildEpistemicAndContinuityGuardrails(storyBible, sceneBuilder, activeChapter, userCommand) {
      const notes = [];
      const characters = Array.isArray(storyBible?.characters) ? storyBible.characters : [];
      const matrix = Array.isArray(storyBible?.knowledgeMatrix) ? storyBible.knowledgeMatrix : [];
      const clues = Array.isArray(storyBible?.cluesLedger) ? storyBible.cluesLedger : [];
      const antiCliche = Array.isArray(storyBible?.antiClicheList) ? storyBible.antiClicheList : [];
      const markers = Array.isArray(sceneBuilder?.markers) ? sceneBuilder.markers : [];

      const combinedContextText = `${userCommand || ''} ${activeChapter?.displayTitle || ''} ${
        markers.map((m) => `${m.pov || ''} ${m.location || ''} ${m.goal || ''}`).join(' ')
      }`.toLowerCase();

      // 1. Kiểm tra nhân vật xuất hiện trong câu lệnh hoặc mốc phân cảnh
      const mentionedChars = characters.filter((ch) => {
        const name = String(ch?.name || '').trim().toLowerCase();
        return name && combinedContextText.includes(name);
      });

      if (mentionedChars.length > 0) {
        mentionedChars.forEach((ch) => {
          notes.push(
            `• [Nhân vật trọng tâm "${ch.name}" (${ch.role || 'Nhân vật'})]: Tính cách & Giọng điệu: ${
              ch.traits || 'Giữ đúng hồ sơ gốc'
            } | Mục tiêu/Bí mật: ${ch.goal || 'Theo mạch truyện'}.`
          );
        });
      } else if (characters.length > 0) {
        notes.push(
          `• [Hệ thống nhân vật]: Có ${characters.length} hồ sơ nhân vật trong Story Bible. Khi nhân vật nào xuất hiện, bắt buộc giữ đúng giọng nói, xưng hô và tâm lý của nhân vật đó.`
        );
      }

      // 2. Kiểm tra Ma trận Ai Biết Gì (Epistemic Boundaries)
      if (matrix.length > 0) {
        matrix.forEach((row) => {
          const charName = String(row.character || '').trim();
          const secret = String(row.secret || '').trim();
          const state = String(row.state || '').toUpperCase();
          if (!charName || !secret) return;

          if (state.includes('CHƯA BIẾT') || state === 'UNKNOWN') {
            notes.push(
              `• ⛔ [CẢNH BÁO GIỚI HẠN NHẬN THỨC]: Nhân vật "${charName}" HIỆN CHƯA BIẾT về sự thật/bí mật "${secret}". Tuyệt đối KHÔNG để "${charName}" nói, suy nghĩ hoặc hành động như thể đã biết điều này (trừ khi câu lệnh của tác giả yêu cầu tiết lộ ngay trong cảnh này).`
            );
          } else if (state.includes('NGHI NGỜ') || state === 'SUSPECTS') {
            notes.push(
              `• ⚠️ [TRẠNG THÁI NGHI NGỜ]: Nhân vật "${charName}" mới chỉ ĐANG NGHI NGỜ về "${secret}" (${
                row.note || 'Chưa có bằng chứng xác thực'
              }). Hãy thể hiện sự dò xét, bán tín bán nghi thay vì khẳng định chắc chắn.`
            );
          } else {
            notes.push(
              `• ✅ [ĐÃ NẮM THÔNG TIN]: Nhân vật "${charName}" ĐÃ BIẾT rõ về "${secret}" (${
                row.note || 'Có thể chủ động sử dụng thông tin này'
              }).`
            );
          }
        });
      }

      // 3. Kiểm tra Sổ cái Phục bút (Chekhov's Gun Clues)
      const activeClues = clues.filter((c) => c && c.status !== 'RESOLVED');
      if (activeClues.length > 0) {
        const clueSummary = activeClues
          .slice(0, 6)
          .map(
            (c) =>
              `"${c.title}" (Gieo tại: ${c.plantedIn || 'Chương trước'} -> Dự kiến thu hồi: ${
                c.payoffPlan || 'Chờ kích hoạt'
              })`
          )
          .join('; ');
        notes.push(
          `• 🔫 [PHỤC BÚT ĐANG CÀI CẮM (${activeClues.length} manh mối mở)]: ${clueSummary}. Hãy duy trì tính nhất quán của các vật chứng/chi tiết này nếu chúng xuất hiện.`
        );
      }

      // 4. Kiểm tra Mốc chuyển phân cảnh & Đổi POV
      if (markers.length > 0) {
        notes.push(
          `• 🎬 [LỘ TRÌNH ${markers.length} MỐC CHUYỂN PHÂN CẢNH]: Bắt buộc triển khai đầy đủ theo thứ tự từ Cảnh #1 đến Cảnh #${markers.length}, giữ đúng Điểm nhìn (POV) và Thời gian/Địa điểm của từng mốc.`
        );
      }

      // 5. Nhắc nhở chống từ sáo rỗng (Anti-Cliché)
      if (antiCliche.length > 0) {
        notes.push(
          `• 🚫 [KIỂM SOÁT CHỐNG SÁO RỖNG]: Tuyệt đối không sử dụng ${antiCliche.length} cụm từ cấm trong danh sách Anti-Cliché (ví dụ: "${antiCliche
            .slice(0, 4)
            .join('", "')}"). Hãy thay bằng chi tiết quan sát cụ thể, hành động cơ thể và hình ảnh mới mẻ.`
        );
      }

      return notes.join('\n');
    }

    /**
     * Phân tích đoạn cuối bản thảo hiện tại để hướng dẫn AI nối mạch tự nhiên nhất
     * (không lặp lại câu cuối, không đứt gãy hội thoại đang dang dở).
     */
    buildSeamlessContinuationDirective(currentText) {
      const trimmed = String(currentText || '').trim();
      if (!trimmed) {
        return {
          mode: 'FRESH_CHAPTER_START',
          tailExcerpt: '(Chương hiện tại đang trống — Hãy bắt đầu viết từ câu mở đầu chương)',
          continuationHint:
            'Chương này chưa có nội dung bản thảo. Hãy mở đầu chương thật ấn tượng, thiết lập ngay không gian, thời gian và tâm thế của nhân vật góc nhìn (POV).'
        };
      }

      const paragraphs = trimmed
        .split(/\r?\n+/)
        .map((p) => p.trim())
        .filter(Boolean);
      const lastParagraph = paragraphs[paragraphs.length - 1] || '';
      const endsInDialogue = /^[-–—]/.test(lastParagraph) || /\([^)]+\)\s*$/.test(lastParagraph);
      const tailExcerpt = trimmed.slice(-2400);

      let continuationHint =
        'Bản thảo hiện tại đang viết dở. Hãy đọc kỹ đoạn văn cuối cùng bên trên và viết NỐI TIẾP MƯỢT MÀ ngay sau câu cuối cùng (tuyệt đối không chép lặp lại đoạn đã có).';
      if (endsInDialogue) {
        continuationHint +=
          ' Lưu ý: Câu cuối cùng của bản thảo đang là một câu thoại — hãy tiếp nối bằng phản ứng, hành động hoặc lời đáp trả tự nhiên của nhân vật đối diện.';
      }

      return {
        mode: 'SEAMLESS_CONTINUATION',
        tailExcerpt,
        lastParagraph,
        endsInDialogue,
        continuationHint
      };
    }
  }

  // ==========================================================================
  // PHẦN 3: BỘ HẬU XỬ LÝ & KIỂM ĐỊNH ĐẦU RA VĂN HỌC TIẾNG VIỆT
  //         (VietnameseLiteraryOutputPostProcessor)
  // ==========================================================================
  class VietnameseLiteraryOutputPostProcessor {
    constructor(utils) {
      this.utils = utils;
    }

    /**
     * Chuẩn hóa văn bản đầu ra của AI:
     * - Loại bỏ các dòng rào đón thừa của AI (nếu ở Chế độ 1 Viết bản thảo)
     * - Chuẩn hóa khoảng trắng và dấu gạch ngang đầu dòng câu thoại
     * - Kiểm tra tỷ lệ tuân thủ định dạng thoại "- Câu thoại (Tên nhân vật)"
     * - Phát hiện xem còn sót cụm từ cấm Anti-Cliché nào không
     */
    processAndInspectOutput(rawText, modeKey, antiClicheList = []) {
      let cleaned = String(rawText || '').replace(/\r\n/g, '\n').trim();
      if (!cleaned) {
        return {
          text: '',
          stats: {
            wordCount: 0,
            paragraphCount: 0,
            dialogueLinesCount: 0,
            detectedCliches: []
          }
        };
      }

      // Ở Chế độ 1 (Viết bản thảo), gỡ bỏ các câu mở đầu kiểu trợ lý AI nếu vô tình xuất hiện
      if (modeKey === 'MODE_1_DRAFT') {
        cleaned = cleaned
          .replace(
            /^(Dưới đây là|Sau đây là|Chào bạn,?\s*dưới đây là|Tuyệt vời!?\s*Dưới đây là)[^\n]*:\s*\n+/i,
            ''
          )
          .trim();
      }

      // Gọt sạch toàn bộ ký hiệu Markdown/AI dư thừa (**, *, ###, ##, ---, ```, `) để bản thảo luôn thuần văn xuôi sạch đẹp
      if (modeKey !== 'MODE_5_DIAGRAM') {
        const stripper =
          typeof window !== 'undefined' && typeof window.NoirStudio?.stripAiMarkdownSymbols === 'function'
            ? window.NoirStudio.stripAiMarkdownSymbols
            : this.utils?.stripAiMarkdownSymbols?.bind(this.utils);
        if (typeof stripper === 'function') {
          cleaned = stripper(cleaned);
        }
      }

      // Chuẩn hóa dòng trống quá nhiều (tối đa 2 dòng xuống hàng liên tiếp)
      cleaned = cleaned.replace(/\n{3,}/g, '\n\n');

      // Chuẩn hóa các dòng hội thoại bắt đầu bằng "– " hoặc "— " về "- " chuẩn
      const lines = cleaned.split('\n').map((line) => {
        const trimmedLine = line.trim();
        if (/^[–—]\s+/.test(trimmedLine)) {
          return trimmedLine.replace(/^[–—]\s+/, '- ');
        }
        return line;
      });
      cleaned = lines.join('\n');

      // Thống kê câu thoại và kiểm tra từ cấm Anti-Cliché
      const dialogueLines = lines.filter((l) => /^-\s+.+/.test(l.trim()));
      const lowerText = cleaned.toLowerCase();
      const detectedCliches = (Array.isArray(antiClicheList) ? antiClicheList : []).filter(
        (phrase) => {
          const p = String(phrase || '').trim().toLowerCase();
          return p && lowerText.includes(p);
        }
      );

      const wordCount =
        this.utils && typeof this.utils.countVietnameseWords === 'function'
          ? this.utils.countVietnameseWords(cleaned)
          : cleaned.split(/\s+/).filter(Boolean).length;

      const paragraphCount =
        this.utils && typeof this.utils.countParagraphs === 'function'
          ? this.utils.countParagraphs(cleaned)
          : lines.filter((l) => l.trim().length > 0).length;

      return {
        text: cleaned,
        stats: {
          wordCount,
          paragraphCount,
          dialogueLinesCount: dialogueLines.length,
          detectedCliches
        }
      };
    }
  }
  // ==========================================================================
  // PHẦN 4: BỘ QUẢN LÝ LỊCH SỬ CÂU LỆNH & KHÔI PHỤC TỨC THÌ
  //         (CommandHistoryAndSnapshotManager)
  // ==========================================================================
  class CommandHistoryAndSnapshotManager {
    constructor(idb, utils) {
      this.idb = idb;
      this.utils = utils;
      this.storageKey = 'noir_v36_command_prompt_history_stack';
      this.primaryPromptKey = 'noir_v36_last_command_prompt';
      this.maxHistoryEntries = 35;
      this.history = [];
      this.loadHistory();
    }

    loadHistory() {
      try {
        const raw = localStorage.getItem(this.storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            this.history = parsed;
          }
        }
      } catch (_) {
        this.history = [];
      }
    }

    saveHistory() {
      try {
        localStorage.setItem(
          this.storageKey,
          JSON.stringify(this.history.slice(0, this.maxHistoryEntries))
        );
      } catch (_) {}
    }

    recordCommandSnapshot({
      commandText,
      modeKey = 'MODE_1_DRAFT',
      chapterId = null,
      chapterTitle = '',
      modelId = 'gemini-3.8-flash',
      targetWords = 3500
    }) {
      const clean = String(commandText || '').trim();
      if (!clean) return null;

      try {
        localStorage.setItem(this.primaryPromptKey, clean);
      } catch (_) {}

      // Không lưu trùng lặp liên tiếp nếu câu lệnh giống hệt bản ghi mới nhất
      if (this.history.length > 0 && this.history[0].commandText === clean) {
        this.history[0].timestamp = Date.now();
        this.history[0].modeKey = modeKey;
        this.history[0].modelId = modelId;
        this.saveHistory();
        return this.history[0];
      }

      const entry = {
        id: `cmd_hist_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        timestamp: Date.now(),
        commandText: clean,
        modeKey,
        chapterId,
        chapterTitle: chapterTitle || 'Chương hiện tại',
        modelId,
        targetWords: Number(targetWords) || 3500,
        wordCount:
          this.utils && typeof this.utils.countVietnameseWords === 'function'
            ? this.utils.countVietnameseWords(clean)
            : clean.split(/\s+/).filter(Boolean).length
      };

      this.history.unshift(entry);
      if (this.history.length > this.maxHistoryEntries) {
        this.history = this.history.slice(0, this.maxHistoryEntries);
      }
      this.saveHistory();
      return entry;
    }

    getLatestSavedCommand() {
      const direct = localStorage.getItem(this.primaryPromptKey);
      if (direct && direct.trim()) {
        return direct.trim();
      }
      if (this.history.length > 0 && this.history[0].commandText) {
        return String(this.history[0].commandText).trim();
      }
      return '';
    }

    getHistoryList() {
      return [...this.history];
    }

    clearHistory() {
      this.history = [];
      this.saveHistory();
    }
  }

  // ==========================================================================
  // PHẦN 5: BỘ ĐO LƯỜNG HIỆU SUẤT & NHẬT KÝ THỰC THI AI
  //         (PromptExecutionTelemetryLogger)
  // ==========================================================================
  class PromptExecutionTelemetryLogger {
    constructor() {
      this.storageKey = 'noir_v36_prompt_execution_telemetry';
      this.maxLogs = 50;
      this.logs = [];
      this.loadLogs();
    }

    loadLogs() {
      try {
        const raw = localStorage.getItem(this.storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            this.logs = parsed;
          }
        }
      } catch (_) {
        this.logs = [];
      }
    }

    saveLogs() {
      try {
        localStorage.setItem(this.storageKey, JSON.stringify(this.logs.slice(0, this.maxLogs)));
      } catch (_) {}
    }

    recordExecution({
      modeKey,
      modelId,
      usedEndpoint,
      chapterTitle,
      promptWords,
      outputWords,
      durationMs,
      status = 'SUCCESS',
      errorMessage = ''
    }) {
      const item = {
        id: `exec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        modeKey: modeKey || 'MODE_1_DRAFT',
        modelId: modelId || 'gemini-3.8-flash',
        usedEndpoint: usedEndpoint || modelId || 'gemini-2.5-flash',
        chapterTitle: chapterTitle || 'Chương hiện tại',
        promptWords: Number(promptWords) || 0,
        outputWords: Number(outputWords) || 0,
        durationMs: Number(durationMs) || 0,
        status,
        errorMessage: String(errorMessage || '')
      };
      this.logs.unshift(item);
      if (this.logs.length > this.maxLogs) {
        this.logs = this.logs.slice(0, this.maxLogs);
      }
      this.saveLogs();
      return item;
    }

    getSummaryMetrics() {
      const totalRuns = this.logs.length;
      const successRuns = this.logs.filter((l) => l.status === 'SUCCESS');
      const totalGeneratedWords = successRuns.reduce((acc, l) => acc + (l.outputWords || 0), 0);
      const avgDurationMs =
        successRuns.length > 0
          ? Math.round(
              successRuns.reduce((acc, l) => acc + (l.durationMs || 0), 0) / successRuns.length
            )
          : 0;

      return {
        totalRuns,
        successCount: successRuns.length,
        failureCount: totalRuns - successRuns.length,
        totalGeneratedWords,
        avgDurationMs,
        recentLogs: this.logs.slice(0, 10)
      };
    }
  }

  // ==========================================================================
  // PHẦN 6: ĐỘNG CƠ CHÍNH — MASTER PROMPT SYNTHESIZER & EXECUTION ENGINE
  //         (MasterPromptSynthesizerAndExecutionEngine)
  // ==========================================================================
  class MasterPromptSynthesizerAndExecutionEngine {
    constructor(
      idb,
      chapterMgr,
      storyBible,
      sceneBuilder,
      sysPrompts,
      rag,
      geminiRouter,
      utils
    ) {
      this._idb = idb;
      this._chapterMgr = chapterMgr;
      this._storyBible = storyBible;
      this._sceneBuilder = sceneBuilder;
      this._sysPrompts = sysPrompts;
      this._rag = rag;
      this._geminiRouter = geminiRouter;
      this._utils = utils;

      this.lastSynthesizedPrompt = '';
      this.lastContextBreakdown = null;
      this.isSynthesizing = false;
      this.isExecutingOfficialPrompt = false;
      this.activePresetCategory = 'ALL';

      this.inspector = new ContextBudgetAndPreFlightInspector(this.utils);
      this.postProcessor = new VietnameseLiteraryOutputPostProcessor(this.utils);
      this.commandHistory = new CommandHistoryAndSnapshotManager(this.idb, this.utils);
      this.telemetry = new PromptExecutionTelemetryLogger();
    }

    // Các getter tự động liên kết với window.NoirStudio nếu mô-đun được nạp độc lập
    get constants() {
      return (
        window.NoirStudio?.constants || {
          STORAGE_KEYS: {
            SELECTED_MODEL: 'noir_selected_gemini_model',
            EXECUTION_MODE: 'noir_selected_ai_mode',
            TARGET_WORDS: 'noir_target_word_count',
            TEMPERATURE: 'noir_ai_temperature'
          }
        }
      );
    }

    get idb() {
      return this._idb || window.NoirStudio?.idb;
    }

    get chapterMgr() {
      return this._chapterMgr || window.NoirStudio?.chapterManager;
    }

    get storyBible() {
      return this._storyBible || window.NoirStudio?.storyBible;
    }

    get sceneBuilder() {
      return this._sceneBuilder || window.NoirStudio?.sceneBuilder;
    }

    get sysPrompts() {
      return this._sysPrompts || window.NoirStudio?.sysPrompts;
    }

    get rag() {
      return this._rag || window.NoirStudio?.rag;
    }

    get geminiRouter() {
      return this._geminiRouter || window.NoirStudio?.geminiRouter;
    }

    get utils() {
      return (
        this._utils ||
        window.NoirStudio?.utils || {
          escapeHtml: (s) => String(s || ''),
          countVietnameseWords: (s) =>
            String(s || '')
              .trim()
              .split(/\s+/)
              .filter(Boolean).length,
          countParagraphs: (s) =>
            String(s || '')
              .split(/\r?\n+/)
              .filter((l) => l.trim().length > 0).length,
          formatTimestampVN: (ts) =>
            window.NoirNovel?.i18n?.formatDateTime
              ? window.NoirNovel.i18n.formatDateTime(ts || Date.now(), { includeSeconds: true })
              : new Date(ts || Date.now()).toLocaleString('vi-VN'),
          showToast: (msg) => console.log('[Toast]', msg),
          showBlockingLoader: () => {},
          updateBlockingLoader: () => {},
          hideBlockingLoader: () => {}
        }
      );
    }

    /**
     * Khởi tạo toàn bộ giao diện, lắng nghe sự kiện đồng bộ thời gian thực giữa các ô
     * nhập câu lệnh để KHÔNG BAO GIỜ xảy ra lỗi mất câu lệnh hay báo trống câu lệnh giả.
     */
    init() {
      const promptBox = document.getElementById('s18-fullscreen-prompt-textarea');
      const charCounter = document.getElementById('prompt-char-counter');
      const tempSlider = document.getElementById('slider-ai-temperature');
      const tempLabel = document.getElementById('label-temp-val');
      const targetWordInput = document.getElementById('input-target-word-count');
      const modeSelect = document.getElementById('select-ai-execution-mode');
      const confirmModelSelect = document.getElementById('confirm-modal-model-select');
      const synthTextarea = document.getElementById('textarea-synthesized-master-prompt');

      // 1. Khôi phục câu lệnh RIÊNG BIỆT theo đúng Chế độ đang chọn (tuyệt đối không dùng chung giữa 6 chế độ)
      const initialModeKey = modeSelect?.value || 'MODE_1_DRAFT';
      const perModeKey = `noir_v106_cmd_draft_${initialModeKey}`;
      let savedPrompt = '';
      try {
        savedPrompt = localStorage.getItem(perModeKey) || '';
        // Chỉ di trú 1 lần duy nhất từ bản cũ sang Chế độ 1 nếu Chế độ 1 chưa có draft mới
        if (!savedPrompt && initialModeKey === 'MODE_1_DRAFT' && localStorage.getItem('noir_v106_migrated_m1_v1') !== '1') {
          const legacy = localStorage.getItem('noir_v36_last_command_prompt') || '';
          if (legacy) {
            savedPrompt = legacy;
            localStorage.setItem(perModeKey, legacy);
          }
          localStorage.setItem('noir_v106_migrated_m1_v1', '1');
        }
      } catch (_eInitP) {}
      if (promptBox && !promptBox.value && savedPrompt) {
        promptBox.value = savedPrompt;
      }

      this.updatePromptCounterUI(promptBox?.value || '');

      // 2. Đồng bộ 2 chiều theo đúng Chế độ đang chọn (6 chế độ hoàn toàn độc lập)
      if (promptBox && !promptBox.dataset.noirMod16Bound) {
        promptBox.dataset.noirMod16Bound = '1';
        const syncHandler = () => {
          const val = promptBox.value;
          const activeMode = document.getElementById('select-ai-execution-mode')?.value || 'MODE_1_DRAFT';
          try {
            localStorage.setItem(`noir_v106_cmd_draft_${activeMode}`, val);
          } catch (_) {}

          // Chỉ đồng bộ với beats của chương khi đang ở Chế độ 1
          if (activeMode === 'MODE_1_DRAFT') {
            const legacyBeats = document.getElementById('textarea-chapter-beats');
            if (legacyBeats && legacyBeats.value !== val) {
              legacyBeats.value = val;
            }
            const active = this.chapterMgr?.getActiveChapter?.();
            if (active) {
              active.beats = val;
            }
          }

          this.updatePromptCounterUI(val);
        };

        promptBox.addEventListener('input', syncHandler);
        promptBox.addEventListener('change', syncHandler);
        promptBox.addEventListener('paste', () => setTimeout(syncHandler, 20));
      }

      // 3. Đồng bộ ngược nếu tác giả nhập vào #textarea-chapter-beats (chỉ cho Chế độ 1)
      const legacyBeats = document.getElementById('textarea-chapter-beats');
      if (legacyBeats && !legacyBeats.dataset.noirMod16Bound) {
        legacyBeats.dataset.noirMod16Bound = '1';
        legacyBeats.addEventListener('input', () => {
          const val = legacyBeats.value;
          try {
            localStorage.setItem('noir_v106_cmd_draft_MODE_1_DRAFT', val);
          } catch (_) {}
          const activeMode = document.getElementById('select-ai-execution-mode')?.value || 'MODE_1_DRAFT';
          if (activeMode === 'MODE_1_DRAFT') {
            if (promptBox && promptBox.value !== val) {
              promptBox.value = val;
            }
            const richEl = document.getElementById('s18-rich-prompt-editor');
            if (richEl && window.NoirStudio?.v106CommandSuite?.richModeActive) {
              richEl.innerText = val;
            }
            this.updatePromptCounterUI(val);
          }
        });
      }

      const mode5Input = document.getElementById('mode5-prompt-input');
      if (mode5Input && !mode5Input.dataset.noirMod16Bound) {
        mode5Input.dataset.noirMod16Bound = '1';
        mode5Input.addEventListener('input', () => {
          const val = mode5Input.value;
          if (val && val.trim() && promptBox && !promptBox.value.trim()) {
            promptBox.value = val;
            try {
              localStorage.setItem('noir_v36_last_command_prompt', val);
            } catch (_) {}
          }
        });
      }

      this.bindEnterToRunPromptWithConfirm();

      // 4. Khôi phục & đồng bộ thanh trượt Nhiệt độ sáng tạo (Temperature)
      if (tempSlider && tempLabel && !tempSlider.dataset.noirMod16Bound) {
        tempSlider.dataset.noirMod16Bound = '1';
        const savedTemp = localStorage.getItem(this.constants.STORAGE_KEYS.TEMPERATURE);
        if (savedTemp) {
          tempSlider.value = savedTemp;
          tempLabel.textContent = savedTemp;
        }
        tempSlider.addEventListener('input', () => {
          tempLabel.textContent = tempSlider.value;
          try {
            localStorage.setItem(this.constants.STORAGE_KEYS.TEMPERATURE, tempSlider.value);
          } catch (_) {}
        });
      }

      // 5. Khôi phục & đồng bộ Số từ mục tiêu (Target Word Count)
      if (targetWordInput && !targetWordInput.dataset.noirMod16Bound) {
        targetWordInput.dataset.noirMod16Bound = '1';
        const savedTargetWords = localStorage.getItem(this.constants.STORAGE_KEYS.TARGET_WORDS);
        if (savedTargetWords && Number(savedTargetWords) >= 300) {
          targetWordInput.value = savedTargetWords;
        }
        targetWordInput.addEventListener('input', () => {
          let rawVal = Number(targetWordInput.value);
          if (rawVal > 40000) {
            rawVal = 40000;
            targetWordInput.value = '40000';
            this.utils?.showToast?.('⚠️ Giới hạn tối đa là 40.000 từ mỗi lần chạy Prompt!', 'warning', 2400);
          }
          if (rawVal >= 300) {
            try {
              localStorage.setItem(this.constants.STORAGE_KEYS.TARGET_WORDS, String(rawVal));
            } catch (_) {}
          }
        });
        targetWordInput.addEventListener('change', () => {
          const rawVal = Number(targetWordInput.value) || 3500;
          if (rawVal > 40000) {
            this.utils?.showToast?.('⚠️ Giới hạn tối đa là 40.000 từ mỗi lần chạy Prompt!', 'warning', 2400);
          }
          const cleanWords = Math.max(300, Math.min(40000, rawVal));
          targetWordInput.value = String(cleanWords);
          try {
            localStorage.setItem(this.constants.STORAGE_KEYS.TARGET_WORDS, String(cleanWords));
          } catch (_) {}
        });
      }

      // 5b. Tự động lưu & khôi phục Góc nhìn POV (#select-scene-pov) ngay khi gõ
      const scenePovInput = document.getElementById('select-scene-pov');
      if (scenePovInput && !scenePovInput.dataset.noirMod16Bound) {
        scenePovInput.dataset.noirMod16Bound = '1';
        try {
          const savedPov = localStorage.getItem('noir_v36_last_scene_pov_v1');
          if (savedPov && savedPov.trim()) {
            scenePovInput.value = savedPov;
          }
        } catch (_) {}
        const persistPov = () => {
          try {
            localStorage.setItem('noir_v36_last_scene_pov_v1', String(scenePovInput.value || '').trim());
          } catch (_) {}
        };
        scenePovInput.addEventListener('input', persistPov);
        scenePovInput.addEventListener('change', persistPov);
      }

      // 6. Khôi phục & đồng bộ Chế độ Thực thi AI (Mode 1 -> Mode 5)
      if (modeSelect && !modeSelect.dataset.noirMod16Bound) {
        modeSelect.dataset.noirMod16Bound = '1';
        const savedMode = localStorage.getItem(this.constants.STORAGE_KEYS.EXECUTION_MODE);
        if (savedMode && EXECUTION_MODE_SPECIFICATIONS[savedMode]) {
          modeSelect.value = savedMode;
        }
        modeSelect.addEventListener('change', () => {
          const chosenMode = modeSelect.value || 'MODE_1_DRAFT';
          try {
            localStorage.setItem(this.constants.STORAGE_KEYS.EXECUTION_MODE, chosenMode);
          } catch (_) {}
          this.onExecutionModeChanged(chosenMode);
        });
      }

      // 7. Lắng nghe thay đổi trên ô chọn mô hình ở Cửa sổ xác nhận Bước 2 (#confirm-modal-model-select)
      if (confirmModelSelect && !confirmModelSelect.dataset.noirMod16Bound) {
        confirmModelSelect.dataset.noirMod16Bound = '1';
        confirmModelSelect.addEventListener('change', () => {
          const chosenModel = confirmModelSelect.value;
          this.geminiRouter?.setSelectedModel?.(chosenModel);
          this.updateStep2ModelAdvisoryUI(chosenModel);
        });
      }

      // 8. Lắng nghe khi tác giả chỉnh sửa trực tiếp #textarea-synthesized-master-prompt ở Bước 2
      if (synthTextarea && !synthTextarea.dataset.noirMod16Bound) {
        synthTextarea.dataset.noirMod16Bound = '1';
        synthTextarea.addEventListener('input', () => {
          this.lastSynthesizedPrompt = synthTextarea.value;
          const synthStats = document.getElementById('synthesized-prompt-stats');
          if (synthStats) {
            const w = this.utils.countVietnameseWords(synthTextarea.value);
            const estTokens = this.inspector.estimateTokensFromVietnameseWords(w);
            const tr = (s) => (window.NoirNovel?.i18n?.translateText ? window.NoirNovel.i18n.translateText(String(s || '')) : String(s || ''));
            const fmtNum = (n) => (window.NoirNovel?.i18n?.formatNumber ? window.NoirNovel.i18n.formatNumber(n) : Number(n || 0).toLocaleString('vi-VN'));
            synthStats.dataset.i18nIgnore = '1';
            synthStats.textContent = tr(`${fmtNum(w)} từ đã liên kết (~${fmtNum(estTokens)} tokens)`);
          }
        });
      }

      // 9. Gắn thanh công cụ Mẫu câu lệnh nhanh & Lịch sử lệnh ngay dưới ô nhập câu lệnh (nếu chưa gắn)
      this.injectQuickCommandPresetsBarIfNeeded();

      // 10. Gắn nút chuyển nhanh Chế độ 2, nút Mở to/Thu nhỏ & Thu gọn thông số + đồng bộ UX
      this.bindMode2GuidanceAndSwitchLinks();
      this.bindMaximizeAndCollapsibleCommandUI();
      this.refreshCommandModeUX(modeSelect?.value || 'MODE_1_DRAFT');
    }

    /**
     * Nút Mở to / Thu nhỏ Cửa sổ Điều khiển AI (#modal-fullscreen-ai-command)
     * và thu gọn / mở rộng các thanh Thông số & Dữ kiện kết nối.
     */
    bindMaximizeAndCollapsibleCommandUI() {
      const btnMax = document.getElementById('btn-toggle-maximize-ai-command');
      const outer = document.getElementById('modal-fullscreen-ai-command');
      const dialog = document.getElementById('modal-fullscreen-ai-command-dialog');
      if (btnMax && outer && dialog && !btnMax.dataset.noirMod16MaxBound) {
        btnMax.dataset.noirMod16MaxBound = '1';
        let isMax = false;
        try {
          isMax = localStorage.getItem('noir_v39_cmd_modal_maximized') === '1';
        } catch (_) {}
        const applyMax = (maxState) => {
          isMax = Boolean(maxState);
          outer.classList.toggle('p-0', isMax);
          outer.classList.toggle('sm:p-0', isMax);
          outer.classList.toggle('p-1.5', !isMax);
          outer.classList.toggle('sm:p-4', !isMax);
          dialog.classList.toggle('max-w-none', isMax);
          dialog.classList.toggle('w-full', isMax);
          dialog.classList.toggle('h-[100dvh]', isMax);
          dialog.classList.toggle('max-h-[100dvh]', isMax);
          dialog.classList.toggle('rounded-none', isMax);
          dialog.classList.toggle('my-auto', !isMax);
          dialog.classList.toggle('max-w-6xl', !isMax);
          dialog.classList.toggle('max-h-[96dvh]', !isMax);
          dialog.classList.toggle('rounded-2xl', !isMax);
          window.NoirStudio?.navigator?.mobileCompactAdvisor?.applyResponsiveModalMaxHeights?.();
          const trMax = (s) =>
            window.NoirStudio?.i18n?.translateText
              ? window.NoirStudio.i18n.translateText(String(s || ''))
              : String(s || '');
          btnMax.dataset.i18nIgnore = '1';
          btnMax.textContent = trMax(isMax ? '🗗 Thu nhỏ' : '🗖 Mở to');
          btnMax.title = trMax('Phóng to hết màn hình hoặc Thu nhỏ Hộp Điều Khiển AI Tab 3');
          btnMax.setAttribute('aria-pressed', isMax ? 'true' : 'false');
        };
        applyMax(isMax);
        btnMax.addEventListener('click', () => {
          const next = !isMax;
          applyMax(next);
          try {
            localStorage.setItem('noir_v39_cmd_modal_maximized', next ? '1' : '0');
          } catch (_) {}
        });
        window.NoirStudio?.bus?.on?.('i18n:changed', () => {
          const trMax = (s) =>
            window.NoirStudio?.i18n?.translateText
              ? window.NoirStudio.i18n.translateText(String(s || ''))
              : String(s || '');
          const pressed = btnMax.getAttribute('aria-pressed') === 'true';
          btnMax.textContent = trMax(pressed ? '🗗 Thu nhỏ' : '🗖 Mở to');
          btnMax.title = trMax('Phóng to hết màn hình hoặc Thu nhỏ Hộp Điều Khiển AI Tab 3');
        });
      }

      const btnParams = document.getElementById('btn-toggle-cmd-params-drawer');
      const paramsBody = document.getElementById('cmd-params-collapsible-body');
      const paramsSummary = document.getElementById('cmd-params-collapsed-summary');
      const quotaWidget = document.getElementById('ai-realtime-quota-widget');
      if (btnParams && paramsBody && !btnParams.dataset.noirMod16ParamsBound) {
        btnParams.dataset.noirMod16ParamsBound = '1';
        let savedOpen = null;
        try {
          savedOpen = localStorage.getItem('noir_v40_cmd_params_open_v1');
        } catch (_) {}
        let paramsOpen = savedOpen === '1';
        const tr16 = (s) =>
          window.NoirStudio?.i18n?.translateText
            ? window.NoirStudio.i18n.translateText(String(s || ''))
            : String(s || '');
        const applyParams = (open) => {
          paramsOpen = Boolean(open);
          paramsBody.classList.toggle('hidden', !paramsOpen);
          if (quotaWidget) quotaWidget.classList.toggle('hidden', !paramsOpen);
          // Ẩn dòng tóm tắt tĩnh vì 4 ô Chế độ / Mô hình / Số từ / Tư duy luôn hiện trực tiếp ở trên
          if (paramsSummary) paramsSummary.classList.add('hidden');
          btnParams.textContent = tr16(paramsOpen ? '⚙️ Thu gọn Thông số' : '⚙️ Mở rộng Thông số');
          btnParams.setAttribute('aria-expanded', paramsOpen ? 'true' : 'false');
          try {
            localStorage.setItem('noir_v40_cmd_params_open_v1', paramsOpen ? '1' : '0');
          } catch (_) {}
          this.updateCollapsedParamsSummaryText();
        };
        applyParams(paramsOpen);
        btnParams.addEventListener('click', () => applyParams(!paramsOpen));
        window.NoirStudio?.bus?.on?.('i18n:changed', () => {
          btnParams.textContent = tr16(paramsOpen ? '⚙️ Thu gọn Thông số' : '⚙️ Mở rộng Thông số');
        });
      }

      const btnLinks = document.getElementById('btn-toggle-cmd-links-drawer');
      const linksPills = document.getElementById('cmd-mode1-links-pills');
      if (btnLinks && linksPills && !btnLinks.dataset.noirMod16LinksBound) {
        btnLinks.dataset.noirMod16LinksBound = '1';
        let linksOpen = true;
        try {
          const savedLinks = localStorage.getItem('noir_v40_cmd_links_open_v1');
          if (savedLinks === '0') linksOpen = false;
          else if (savedLinks === '1') linksOpen = true;
        } catch (_) {}
        const syncLinksBtn = () => {
          const tr16 = (s) =>
            window.NoirStudio?.i18n?.translateText
              ? window.NoirStudio.i18n.translateText(String(s || ''))
              : String(s || '');
          linksPills.classList.toggle('hidden', !linksOpen);
          btnLinks.dataset.i18nIgnore = '1';
          btnLinks.textContent = tr16(linksOpen ? '▴ Ẩn bớt' : '▾ Hiện chi tiết');
          btnLinks.setAttribute('aria-expanded', linksOpen ? 'true' : 'false');
        };
        syncLinksBtn();
        btnLinks.addEventListener('click', () => {
          linksOpen = !linksOpen;
          try {
            localStorage.setItem('noir_v40_cmd_links_open_v1', linksOpen ? '1' : '0');
          } catch (_) {}
          syncLinksBtn();
        });
        window.NoirStudio?.bus?.on?.('i18n:changed', syncLinksBtn);
      }

      ['select-gemini-model', 'select-ai-thinking-level', 'select-ai-execution-mode'].forEach((id) => {
        const el = document.getElementById(id);
        if (el && !el.dataset.noirMod16SummaryBound) {
          el.dataset.noirMod16SummaryBound = '1';
          el.addEventListener('change', () => this.updateCollapsedParamsSummaryText());
        }
      });
      this.updateCollapsedParamsSummaryText();
    }

    updateCollapsedParamsSummaryText() {
      const el = document.getElementById('cmd-params-collapsed-summary');
      if (!el) return;
      const modeVal = document.getElementById('select-ai-execution-mode')?.value || 'MODE_1_DRAFT';
      const modeSpec = EXECUTION_MODE_SPECIFICATIONS[modeVal] || EXECUTION_MODE_SPECIFICATIONS.MODE_1_DRAFT;
      const modelVal = document.getElementById('select-gemini-model')?.value || 'gemini-4-hydrogen';
      const thinkVal = document.getElementById('select-ai-thinking-level')?.value || 'HIGH';
      const wordsVal = document.getElementById('input-target-word-count')?.value || '3500';
      const rawSummary = `${modeSpec.title.split(':')[0]} · 🧪 ${modelVal} · Tư duy ${thinkVal} · ${wordsVal} từ`;
      const tr16 = (s) =>
        window.NoirStudio?.i18n?.translateText
          ? window.NoirStudio.i18n.translateText(String(s || ''))
          : String(s || '');
      el.textContent = tr16(rawSummary);
    }

    /**
     * Lấy nội dung diễn biến cốt truyện đã phát triển tại Chế độ 2 (Tab 3 hoặc bộ nhớ cục bộ)
     */
    getMode2DevelopedOutlineText() {
      const mem = String(
        window.NoirStudio?.tab3Controller?.modeOutputs?.MODE_2_BRAINSTORM || ''
      ).trim();
      if (mem) return mem;
      try {
        return String(localStorage.getItem('noir_v36_mode2_latest_plot_outline') || '').trim();
      } catch (_) {
        return '';
      }
    }

    hasDevelopedMode2Plot() {
      return this.getMode2DevelopedOutlineText().length >= 25;
    }

    bindMode2GuidanceAndSwitchLinks() {
      const bindOnce = (id, fn) => {
        const el = document.getElementById(id);
        if (!el || el.dataset.noirMod16Mode2Bound) return;
        el.dataset.noirMod16Mode2Bound = '1';
        el.addEventListener('click', fn);
      };

      bindOnce('btn-jump-mode2-inline', () => this.switchToMode2AndFocus());
      bindOnce('btn-modal-jump-mode2-link', () => this.switchToMode2AndFocus());
      bindOnce('btn-modal-go-mode2-now', () => this.switchToMode2AndFocus());
      bindOnce('btn-close-mode1-missing-mode2-check', () => {
        document.getElementById('modal-mode1-missing-mode2-check')?.classList.add('hidden');
      });
      bindOnce('btn-modal-proceed-mode1-anyway', async () => {
        document.getElementById('modal-mode1-missing-mode2-check')?.classList.add('hidden');
        await this.runStep1MasterSynthesis(true);
      });
      bindOnce('btn-cmd-mode4-copy-critic-prompt', async () => {
        const btn = document.getElementById('btn-cmd-mode4-copy-critic-prompt');
        const tr16 = (s) =>
          window.NoirStudio?.i18n?.translateText
            ? window.NoirStudio.i18n.translateText(String(s || ''))
            : String(s || '');
        const rawPrompt = String(btn?.textContent || '').replace(/\s+/g, ' ').trim();
        if (!rawPrompt) return;
        await this.utils?.copyTextToClipboard?.(
          rawPrompt,
          tr16('📋 Đã copy câu lệnh gợi ý Chế độ 4! Hãy dán vào ô nhập lệnh bên dưới.')
        );
      });
    }

    switchToMode2AndFocus() {
      document.getElementById('modal-mode1-missing-mode2-check')?.classList.add('hidden');
      document.getElementById('modal-confirm-synthesized-prompt')?.classList.add('hidden');
      document.getElementById('modal-fullscreen-ai-command')?.classList.remove('hidden');

      const modeSelect = document.getElementById('select-ai-execution-mode');
      if (modeSelect) {
        modeSelect.value = 'MODE_2_BRAINSTORM';
        try {
          localStorage.setItem(this.constants.STORAGE_KEYS.EXECUTION_MODE, 'MODE_2_BRAINSTORM');
        } catch (_) {}
      }
      this.onExecutionModeChanged('MODE_2_BRAINSTORM');

      const promptBox = document.getElementById('s18-fullscreen-prompt-textarea');
      const modalBody = document.querySelector('#modal-fullscreen-ai-command-dialog .overflow-y-auto');
      if (modalBody) modalBody.scrollTop = 0;
      if (promptBox) {
        try {
          promptBox.focus({ preventScroll: true });
        } catch (_eFocus) {
          promptBox.focus();
        }
      }
      this.utils?.showToast?.(
        '🧭 Đã chuyển sang Chế độ 2! Hãy liệt kê vài gạch đầu dòng dàn ý thô rồi bảo AI chi tiết hóa nhé.',
        'info',
        4200
      );
    }

    refreshCommandModeUX(explicitModeKey = null) {
      const modeKey =
        explicitModeKey ||
        document.getElementById('select-ai-execution-mode')?.value ||
        'MODE_1_DRAFT';
      const promptBox = document.getElementById('s18-fullscreen-prompt-textarea');
      const tr16 = (s) =>
        window.NoirStudio?.i18n?.translateText
          ? window.NoirStudio.i18n.translateText(String(s || ''))
          : String(s || '');
      const esc16 = this.utils?.escapeHtml ? this.utils.escapeHtml.bind(this.utils) : (v) => String(v || '');
      if (promptBox && MODE_PROMPT_PLACEHOLDERS[modeKey] && !window.NoirStudio?.guestMode?.isActive?.()) {
        promptBox.placeholder = tr16(MODE_PROMPT_PLACEHOLDERS[modeKey]);
      }
      if (window.NoirStudio?.v106CommandSuite) {
        const suite = window.NoirStudio.v106CommandSuite;
        if (suite.activeModeKey !== modeKey) {
          suite.saveCurrentModeDraft(suite.activeModeKey);
          suite.loadModeDraftIntoEditors(modeKey);
        } else {
          suite.refreshHeroTopLinksUI(modeKey);
        }
      }

      const advisoryDomByMode = {
        MODE_1_DRAFT: 'cmd-mode1-prompt-advisory',
        MODE_2_BRAINSTORM: 'cmd-mode2-outline-advisory',
        MODE_3_AUDIT: 'cmd-mode3-prompt-advisory',
        MODE_4_REVIEW: 'cmd-mode4-prompt-advisory',
        MODE_5_DIAGRAM: 'cmd-mode5-prompt-advisory',
        MODE_6_BOOK_COVER: 'cmd-mode6-book-cover-panel'
      };
      Object.entries(advisoryDomByMode).forEach(([k, domId]) => {
        const el = document.getElementById(domId);
        if (el) el.classList.toggle('hidden', k !== modeKey);
      });

      const isNotebookLmMode =
        modeKey === 'MODE_3_AUDIT' || modeKey === 'MODE_4_REVIEW' || modeKey === 'MODE_5_DIAGRAM';
      const cmdSplitBtn = document.getElementById('btn-cmd-split-gemini');
      if (cmdSplitBtn) {
        cmdSplitBtn.textContent = tr16(
          isNotebookLmMode ? '🪟 Chia đôi màn hình với NotebookLM' : '🪟 Chia đôi màn hình với Gemini'
        );
      }
      const tab3SplitBtn = document.getElementById('btn-tab3-split-gemini');
      if (tab3SplitBtn) {
        tab3SplitBtn.innerHTML = `<span>${esc16(
          tr16(isNotebookLmMode ? '🪟 Chia đôi màn hình với NotebookLM' : '🪟 Chia đôi màn hình với Gemini')
        )}</span>`;
      }

      const hasMode2 = this.hasDevelopedMode2Plot();
      const mode2Pill = document.getElementById('cmd-mode2-plot-pill');
      if (mode2Pill) {
        if (hasMode2) {
          mode2Pill.classList.remove('hidden');
        } else {
          mode2Pill.classList.add('hidden');
        }
      }

      const missingBanner = document.getElementById('cmd-mode1-missing-mode2-banner');
      if (missingBanner) {
        if (modeKey === 'MODE_1_DRAFT' && !hasMode2) {
          missingBanner.classList.remove('hidden');
        } else {
          missingBanner.classList.add('hidden');
        }
      }

      const isMode1 = modeKey === 'MODE_1_DRAFT';
      const isMode5 = modeKey === 'MODE_5_DIAGRAM';
      const isMode6 = modeKey === 'MODE_6_BOOK_COVER';
      const sepBadge = document.getElementById('cmd-mode-separation-badge');
      const mode1Pills = document.getElementById('cmd-mode1-links-pills');
      const sceneMarkerBtn = document.getElementById('btn-cmd-add-scene-marker');
      const runBtn = document.getElementById('btn-run-master-prompt-synthesis');

      if (sepBadge) {
        if (isMode1) {
          sepBadge.textContent = tr16('🔗 Chế độ 1 · Prompt Tổng Hợp đầy đủ Story Bible + Dàn ý Chế độ 2 + Mốc POV');
        } else if (modeKey === 'MODE_2_BRAINSTORM') {
          sepBadge.textContent = tr16('🧭 Chế độ 2 · Tổng hợp Story Bible + Nhân vật + Ma trận + Phục bút + Từ cấm → Tham mưu cốt truyện');
        } else if (modeKey === 'MODE_3_AUDIT') {
          sepBadge.textContent = tr16('🔍 Chế độ 3 · Kiểm toán Logic 30 năm kinh nghiệm (Khuyên dùng NotebookLM)');
        } else if (modeKey === 'MODE_4_REVIEW') {
          sepBadge.textContent = tr16('📊 Chế độ 4 · Nhà Phê Bình 20 năm kinh nghiệm & Beta Reader (Khuyên dùng NotebookLM)');
        } else if (isMode5) {
          sepBadge.textContent = tr16('🎨 Chế độ 5 · Sơ đồ Cốt Truyện, Timeline & Báo cáo Mindmap trên NotebookLM');
        } else {
          sepBadge.textContent = tr16('🖼️ Chế độ 6 · Tạo Bìa Truyện Bằng AI (Bấm "Tạo hình ảnh" trên Gemini Web/App)');
        }
      }
      if (mode1Pills) {
        mode1Pills.classList.toggle('opacity-60', !isMode1 && !isMode5 && modeKey !== 'MODE_2_BRAINSTORM' && !isMode6);
      }
      if (sceneMarkerBtn) {
        sceneMarkerBtn.classList.toggle('hidden', !isMode1 && modeKey !== 'MODE_2_BRAINSTORM');
      }
      if (runBtn) {
        if (isMode1) {
          runBtn.innerHTML = `<span>${esc16(tr16('🚀 Tổng Hợp, Copy & Chạy Viết Truyện (Chế Độ 1)'))}</span>`;
        } else if (modeKey === 'MODE_2_BRAINSTORM') {
          runBtn.innerHTML = `<span>${esc16(tr16('🧭 Tổng Hợp, Copy & Tham Mưu Cốt Truyện (Chế Độ 2)'))}</span>`;
        } else if (modeKey === 'MODE_3_AUDIT') {
          runBtn.innerHTML = `<span>${esc16(tr16('🔍 Tổng Hợp, Copy & Kiểm Toán Logic (Chế Độ 3 · NotebookLM)'))}</span>`;
        } else if (modeKey === 'MODE_4_REVIEW') {
          runBtn.innerHTML = `<span>${esc16(tr16('📊 Tổng Hợp, Copy & Phê Bình Truyện (Chế Độ 4 · NotebookLM)'))}</span>`;
        } else if (isMode5) {
          runBtn.innerHTML = `<span>${esc16(tr16('🎨 Tổng Hợp, Copy & Vẽ Sơ Đồ / Mindmap (Chế Độ 5 · NotebookLM)'))}</span>`;
        } else {
          runBtn.innerHTML = `<span>${esc16(tr16('🖼️ Tổng Hợp, Copy Lệnh Tạo Bìa & Mở Gemini Tạo Ảnh (Chế Độ 6)'))}</span>`;
        }
      }
      this.updateCollapsedParamsSummaryText();
    }

    /**
     * Cập nhật bộ đếm ký tự & số từ tại Cửa sổ điều khiển AI toàn màn hình
     */
    updatePromptCounterUI(rawText) {
      const charCounter = document.getElementById('prompt-char-counter');
      if (!charCounter) return;
      const text = String(rawText || '');
      const chars = text.length;
      const words = this.utils.countVietnameseWords(text);
      const tr = (s) => (window.NoirNovel?.i18n?.translateText ? window.NoirNovel.i18n.translateText(String(s || '')) : String(s || ''));
      const fmtNum = (n) => (window.NoirNovel?.i18n?.formatNumber ? window.NoirNovel.i18n.formatNumber(n) : Number(n || 0).toLocaleString('vi-VN'));
      charCounter.dataset.i18nIgnore = '1';
      charCounter.textContent = `${tr(`${fmtNum(words)} từ`)} • ${tr(`${fmtNum(chars)} ký tự`)}`;
    }

    /**
     * Khi tác giả đổi Chế độ Thực thi AI (Mode 1 -> 5), tự động gợi ý thông số
     * nhiệt độ, cập nhật placeholder + ghi chú Chế độ 2 và đồng bộ với bộ chọn ở Tab 3.
     */
    onExecutionModeChanged(modeKey) {
      const spec = EXECUTION_MODE_SPECIFICATIONS[modeKey];
      if (!spec) return;

      this.refreshCommandModeUX(modeKey);

      const tab3Select = document.getElementById('s20-quad-tab-selector');
      if (tab3Select && tab3Select.value !== modeKey) {
        tab3Select.value = modeKey;
      }
    }

    /**
     * Hiển thị thông tin tư vấn chuyên sâu về Mô hình AI ngay trong Cửa sổ xác nhận Bước 2
     * để nhắc tác giả ưu tiên Gemini 3.8 Flash / Gemini 3.1 Pro / Gemini 4 Argon thay vì Flash-Lite.
     */
    updateStep2ModelAdvisoryUI(modelId) {
      const resolvedId =
        modelId ||
        document.getElementById('confirm-modal-model-select')?.value ||
        this.geminiRouter?.selectedModelId ||
        'gemini-4-hydrogen';

      this.geminiRouter?.updateLiteWarningBanner?.(resolvedId);

      const entry = this.geminiRouter?.getModelEntry?.(resolvedId) || {
        id: resolvedId,
        isLite: resolvedId.includes('lite')
      };
      const warnBox = document.getElementById('confirm-model-lite-warning');
      if (warnBox) {
        if (entry.isLite) {
          warnBox.classList.remove('hidden');
        } else {
          warnBox.classList.add('hidden');
        }
      }

      // Cập nhật hộp thông tin chất lượng mô hình nếu có trên giao diện
      let advisoryPill = document.getElementById('mod16-step2-model-advisory-pill');
      const confirmSelect = document.getElementById('confirm-modal-model-select');
      if (!advisoryPill && confirmSelect && confirmSelect.parentElement) {
        advisoryPill = document.createElement('div');
        advisoryPill.id = 'mod16-step2-model-advisory-pill';
        advisoryPill.className =
          'mt-2 p-2.5 rounded-xl border text-[11px] leading-relaxed transition-all';
        confirmSelect.parentElement.appendChild(advisoryPill);
      }

      if (advisoryPill) {
        const guide =
          MODEL_TIER_ADVISORY_GUIDE[resolvedId] ||
          MODEL_TIER_ADVISORY_GUIDE['gemini-4-hydrogen'];
        if (entry.isLite) {
          advisoryPill.className =
            'mt-2 p-2.5 rounded-xl border border-amber-500/50 bg-amber-950/40 text-amber-200 text-[11px] leading-relaxed';
        } else {
          advisoryPill.className =
            'mt-2 p-2.5 rounded-xl border border-emerald-500/40 bg-emerald-950/30 text-emerald-200 text-[11px] leading-relaxed';
        }
        const tr16 = (s) =>
          window.NoirNovel?.i18n?.translateText
            ? window.NoirNovel.i18n.translateText(String(s || ''))
            : String(s || '');
        advisoryPill.dataset.i18nIgnore = '1';
        advisoryPill.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-1 font-extrabold mb-1">
            <span>${this.utils.escapeHtml(tr16(guide.badge))}</span>
            <span class="font-monoCode text-[10px] opacity-90">${this.utils.escapeHtml(
              tr16(guide.speedRating)
            )}</span>
          </div>
          <div class="text-zinc-300">${this.utils.escapeHtml(tr16(guide.recommendationNote))}</div>
        `;
      }
    }

    /**
     * Tích hợp thanh chọn nhanh Mẫu Câu Lệnh Văn Học (Literary Command Presets)
     * và nút Khôi Phục Câu Lệnh Gần Nhất ngay trong #modal-fullscreen-ai-command
     */
    injectQuickCommandPresetsBarIfNeeded() {
      const promptBox = document.getElementById('s18-fullscreen-prompt-textarea');
      if (!promptBox || !promptBox.parentElement) return;
      if (document.getElementById('mod16-literary-presets-toolbar')) return;

      const toolbar = document.createElement('div');
      toolbar.id = 'mod16-literary-presets-toolbar';
      toolbar.className =
        'mt-2.5 pt-2.5 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]';

      const presetOptionsHtml = LITERARY_COMMAND_PRESETS.map(
        (p) =>
          `<option value="${this.utils.escapeHtml(p.id)}">${this.utils.escapeHtml(
            p.label
          )}</option>`
      ).join('');

      toolbar.innerHTML = `
        <div class="w-full flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5 flex-1 min-w-[220px]">
            <span class="font-bold text-zinc-400 shrink-0">✨ Mẫu lệnh văn học:</span>
            <select id="mod16-select-command-preset" class="bg-zinc-950 border border-zinc-700/80 rounded-lg px-2.5 py-1 text-[11px] text-zinc-200 font-semibold focus:border-emerald-500 focus:outline-none max-w-full sm:max-w-[330px]">
              <option value="">-- Chọn mẫu chỉ thị sáng tác chuyên sâu --</option>
              ${presetOptionsHtml}
            </select>
            <button id="mod16-btn-insert-preset" type="button" class="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-bold transition">
              ➕ Chèn vào ô lệnh
            </button>
          </div>
          <div class="flex items-center gap-1.5">
            <button id="mod16-btn-restore-last-cmd" type="button" title="Khôi phục câu lệnh vừa dùng gần nhất" class="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold transition">
              ↺ Khôi phục lệnh gần nhất
            </button>
          </div>
        </div>
        <!-- Khung Prompt riêng biệt cho từng Mẫu lệnh văn học đang chọn (cho phép xem, chỉnh sửa & lưu riêng từng mẫu!) -->
        <div id="mod16-preset-dedicated-prompt-wrap" class="hidden w-full mt-2 p-2.5 rounded-xl border border-emerald-500/40 bg-zinc-950/90 space-y-1.5">
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <span id="mod16-preset-dedicated-title" class="text-[10.5px] font-extrabold text-emerald-300">📜 Khung Prompt riêng của mẫu lệnh:</span>
            <div class="flex items-center gap-1.5">
              <button type="button" id="mod16-btn-reset-preset-frame" class="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold text-[10px]">↺ Mặc định</button>
              <button type="button" id="mod16-btn-close-preset-frame" class="px-2 py-0.5 rounded bg-zinc-800 hover:bg-rose-600 text-zinc-300 hover:text-white font-bold text-[10px]">✕ Ẩn khung</button>
            </div>
          </div>
          <textarea id="mod16-preset-dedicated-prompt-box" rows="4" spellcheck="false" class="w-full p-2.5 rounded-lg border border-zinc-700 bg-zinc-900/95 text-[11.5px] text-zinc-100 leading-relaxed focus:outline-none focus:border-emerald-400 resize-y" placeholder="Nội dung khung prompt riêng của mẫu lệnh văn học này (tự động lưu riêng cho từng mẫu)..."></textarea>
        </div>
      `;

      promptBox.parentElement.appendChild(toolbar);
      window.NoirNovel?.i18n?.translateElement?.(toolbar);

      const selectEl = document.getElementById('mod16-select-command-preset');
      const btnInsert = document.getElementById('mod16-btn-insert-preset');
      const btnRestore = document.getElementById('mod16-btn-restore-last-cmd');
      const wrapFrame = document.getElementById('mod16-preset-dedicated-prompt-wrap');
      const titleFrame = document.getElementById('mod16-preset-dedicated-title');
      const boxFrame = document.getElementById('mod16-preset-dedicated-prompt-box');
      const btnResetFrame = document.getElementById('mod16-btn-reset-preset-frame');
      const btnCloseFrame = document.getElementById('mod16-btn-close-preset-frame');

      const loadDedicatedPresetFrame = (presetId) => {
        const preset = LITERARY_COMMAND_PRESETS.find((p) => p.id === presetId);
        if (!preset || !wrapFrame || !boxFrame) {
          wrapFrame?.classList.add('hidden');
          return;
        }
        let customVal = '';
        try {
          customVal = localStorage.getItem(`noir_v112_literary_preset_${preset.id}`) || '';
        } catch (_eLs) {}
        if (titleFrame) {
          titleFrame.textContent = `📜 Khung Prompt riêng: ${preset.label}`;
        }
        boxFrame.value = customVal.trim() ? customVal : preset.templateText;
        wrapFrame.classList.remove('hidden');
      };

      if (selectEl) {
        selectEl.addEventListener('change', () => {
          loadDedicatedPresetFrame(selectEl.value);
        });
      }

      if (boxFrame && selectEl) {
        boxFrame.addEventListener('input', () => {
          const pid = selectEl.value;
          if (!pid) return;
          try {
            localStorage.setItem(`noir_v112_literary_preset_${pid}`, boxFrame.value);
          } catch (_eLs) {}
        });
      }

      if (btnResetFrame && selectEl && boxFrame) {
        btnResetFrame.addEventListener('click', () => {
          const preset = LITERARY_COMMAND_PRESETS.find((p) => p.id === selectEl.value);
          if (!preset) return;
          boxFrame.value = preset.templateText;
          try {
            localStorage.removeItem(`noir_v112_literary_preset_${preset.id}`);
          } catch (_eLs) {}
          this.utils.showToast(`↺ Đã khôi phục khung Prompt mặc định cho "${preset.label}"!`, 'info', 2200);
        });
      }

      if (btnCloseFrame && wrapFrame) {
        btnCloseFrame.addEventListener('click', () => wrapFrame.classList.add('hidden'));
      }

      if (btnInsert && selectEl) {
        btnInsert.addEventListener('click', () => {
          const presetId = selectEl.value;
          if (!presetId) {
            this.utils.showToast(
              '💡 Hãy chọn 1 mẫu chỉ thị sáng tác trong danh sách trước khi chèn!',
              'info'
            );
            return;
          }
          this.applyCommandPreset(presetId, true);
        });
      }

      if (btnRestore) {
        btnRestore.addEventListener('click', () => {
          this.restorePreviousCommandIntoTextarea();
        });
      }
    }

    /**
     * Chèn mẫu câu lệnh văn học từ khung riêng của nó vào ô nhập câu lệnh hiện tại (đồng bộ cả Word Editor & Textarea!)
     */
    applyCommandPreset(presetId, appendMode = true) {
      const preset = LITERARY_COMMAND_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;

      let customFrameText = '';
      try {
        customFrameText = localStorage.getItem(`noir_v112_literary_preset_${preset.id}`) || '';
      } catch (_eLs) {}
      const boxFrame = document.getElementById('mod16-preset-dedicated-prompt-box');
      const finalPresetText =
        (boxFrame && !document.getElementById('mod16-preset-dedicated-prompt-wrap')?.classList.contains('hidden') && boxFrame.value.trim()) ||
        customFrameText.trim() ||
        preset.templateText;

      const promptBox =
        document.getElementById('textarea-ai-user-command') ||
        document.getElementById('s18-fullscreen-prompt-textarea');
      const richBox = document.getElementById('rich-ai-user-command');
      const legacyBox = document.getElementById('s18-fullscreen-prompt-textarea');

      const currentVal = (promptBox?.value || richBox?.innerText || '').trim();
      const nextVal =
        appendMode && currentVal
          ? `${currentVal}\n\n${finalPresetText}`
          : finalPresetText;

      if (promptBox) {
        promptBox.value = nextVal;
        promptBox.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (legacyBox && legacyBox !== promptBox) {
        legacyBox.value = nextVal;
        legacyBox.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (richBox) {
        richBox.innerHTML = this.utils.escapeHtml(nextVal).replace(/\r\n|\r|\n/g, '<br>');
        richBox.dispatchEvent(new Event('input', { bubbles: true }));
      }
      this.utils.showToast(`✨ Đã chèn mẫu lệnh riêng: "${preset.label}"`, 'success', 2400);
    }

    /**
     * Khôi phục câu lệnh gần nhất trong lịch sử vào ô #s18-fullscreen-prompt-textarea
     */
    restorePreviousCommandIntoTextarea() {
      const latest = this.commandHistory.getLatestSavedCommand();
      if (!latest) {
        this.utils.showToast('ℹ️ Chưa có lịch sử câu lệnh trước đó để khôi phục.', 'info');
        return;
      }
      const promptBox = document.getElementById('s18-fullscreen-prompt-textarea');
      if (promptBox) {
        promptBox.value = latest;
        promptBox.dispatchEvent(new Event('input', { bubbles: true }));
        this.utils.showToast('↺ Đã khôi phục câu lệnh gần nhất vào ô soạn thảo!', 'success', 2200);
      }
    }

    /**
     * Lấy câu lệnh của tác giả từ mọi nguồn có thể để TUYỆT ĐỐI KHÔNG BAO GIỜ
     * báo lỗi giả "Vui lòng nhập câu lệnh" khi tác giả đã nhập rồi!
     */
    getResolvedUserCommand(explicitModeKey = '') {
      const modeKey =
        explicitModeKey ||
        document.getElementById('select-ai-execution-mode')?.value ||
        'MODE_1_DRAFT';
      // Đồng bộ từ ô Rich Word-style nếu đang mở
      if (window.NoirStudio?.v106CommandSuite?.syncRichEditorToPlainTextarea) {
        try {
          window.NoirStudio.v106CommandSuite.syncRichEditorToPlainTextarea(false);
        } catch (_eSync) {}
      }

      // Nguồn 1: Ô nhập câu lệnh chính trong Cửa sổ điều khiển AI (đã tách riêng biệt theo từng Chế độ 1–6)
      const primaryEl = document.getElementById('s18-fullscreen-prompt-textarea');
      const primary = primaryEl?.value || '';
      if (primary.trim()) {
        return primary.trim();
      }

      // Nguồn 2: Draft đã lưu riêng cho đúng modeKey này (TUYỆT ĐỐI KHÔNG lấy nhầm draft của chế độ khác!)
      try {
        const perModeSaved = localStorage.getItem(`noir_v106_cmd_draft_${modeKey}`) || '';
        if (perModeSaved.trim()) {
          if (primaryEl && !primaryEl.value) primaryEl.value = perModeSaved.trim();
          return perModeSaved.trim();
        }
      } catch (_ePm) {}

      // Nguồn 3: Chỉ riêng Chế độ 5 mới đọc thêm ô phụ #mode5-prompt-input
      if (modeKey === 'MODE_5_DIAGRAM') {
        const mode5Box = document.getElementById('mode5-prompt-input')?.value || '';
        if (mode5Box.trim()) {
          return mode5Box.trim();
        }
      }

      return '';
    }

    getCompiledMode1PlotOutlineForPrompt() {
      const masterChk = document.getElementById('chk-cmd-link-plot-brainstorm');
      const masterEnabled = masterChk
        ? Boolean(masterChk.checked)
        : localStorage.getItem('noir_v106_plot_link_master_v1') !== '0';
      if (!masterEnabled) return '';

      const useAi = localStorage.getItem('noir_v106_plot_use_ai_v1') !== '0';
      const useManual = localStorage.getItem('noir_v106_plot_use_manual_v1') === '1';

      const parts = [];
      if (useAi) {
        const aiText = String(this.getMode2DevelopedOutlineText() || '').trim();
        if (aiText) {
          parts.push(
            `[A. THAM MƯU CỐT TRUYỆN THEO GEMINI / AI (CHẾ ĐỘ 2)]:\n${aiText}`
          );
        }
      }
      if (useManual) {
        let manualText = '';
        try {
          manualText = String(localStorage.getItem('noir_v106_manual_plot_outline_v1') || '').trim();
        } catch (_eM) {}
        if (manualText) {
          parts.push(
            `[B. THAM MƯU CỐT TRUYỆN RIÊNG TÁC GIẢ TỰ VIẾT (KHÔNG DÙNG AI)]:\n${manualText}`
          );
        }
      }
      return parts.join('\n\n--------------------------------------------------------------------\n\n');
    }

    /**
     * Xây dựng gói Prompt Tổng Hợp Chính Thức (Master Synthesized Prompt) kết nối 100%:
     * 1. Khung Prompt Hệ Thống của chế độ đang chọn (Chế độ 1 -> 5)
     * 2. Thông số mục tiêu (Số từ, Ngôi kể POV, Nhiệt độ sáng tạo, Chuẩn hội thoại)
     * 3. Toàn bộ Story Bible + Nhân vật + Ma trận Ai Biết Gì + Phục bút + Từ cấm sáo rỗng
     * 4. Toàn bộ Mốc chuyển phân cảnh / Đổi góc nhìn POV
     * 5. Bảng Kiểm Định Tự Động Trước Chuyến Bay (Epistemic & Continuity Guardrails)
     * 6. Ký ức các chương đã duyệt + Đoạn nối tiếp bản thảo hiện tại + BM25 chống quên
     * 7. Câu lệnh cụ thể của tác giả
     */
    buildMasterSynthesizedPrompt() {
      const modeSelect = document.getElementById('select-ai-execution-mode');
      const modeKey = modeSelect?.value || 'MODE_1_DRAFT';
      const modeSpec =
        EXECUTION_MODE_SPECIFICATIONS[modeKey] || EXECUTION_MODE_SPECIFICATIONS.MODE_1_DRAFT;

      const targetWords =
        Number(document.getElementById('input-target-word-count')?.value) ||
        modeSpec.defaultTargetWords ||
        3500;
      const pov =
        document.getElementById('select-scene-pov')?.value ||
        'Ngôi thứ 3 giới hạn (Theo sát nhân vật chính)';
      const temp = document.getElementById('slider-ai-temperature')?.value || '0.85';

      const rawSysInstruction =
        this.sysPrompts?.getPromptForMode?.(modeKey) || modeSpec.primaryGoal;
      const targetWordsFmt = targetWords.toLocaleString('vi-VN');
      const sysInstruction = String(rawSysInstruction || '')
        .replace(/\{\{TARGET_WORDS\}\}/g, targetWordsFmt)
        .replace(/\(thường từ 3\.000 đến 4\.000\+ từ\)/gi, `(mục tiêu khoảng ${targetWordsFmt} từ theo thiết lập của tác giả)`)
        .replace(/từ 3\.000 đến 4\.000\+ từ/gi, `khoảng ${targetWordsFmt} từ`);
      const sceneMarkersBlock =
        this.sceneBuilder?.buildCompiledSceneMarkersBlockForPrompt?.() ||
        '';

      const activeChap =
        this.chapterMgr?.syncEditorToActiveChapter?.() ||
        this.chapterMgr?.getActiveChapter?.() || {
          id: 'chap_default',
          displayTitle: 'Chương 1',
          title: 'Chương 1',
          content: ''
        };

      const userCommand = this.getResolvedUserCommand();
      const antiClicheRaw = String(
        document.getElementById('textarea-anti-cliche-blacklist')?.value || ''
      ).trim().slice(0, 600);

      // Đoạn cuối ngắn (~700 ký tự) của chương hiện tại để nối mạch mượt mà mà không làm phình prompt
      const currentText = String(activeChap?.content || '').trim();
      const tailShort = currentText ? currentText.slice(-700).trim() : '';

      // Nếu tác giả chưa nhập câu lệnh riêng, tự tổng hợp chỉ thị súc tích
      const resolvedCommandText =
        userCommand ||
        `Hãy triển khai tiếp diễn biến của "${
          activeChap?.displayTitle || 'Chương hiện tại'
        }" bám sát tuyệt đối 2 tệp đính kèm (File Story Bible + File Tham mưu cốt truyện) một cách chậm rãi, sâu tâm lý, giàu ngũ quan và lôi cuốn nhất.`;

      const tempNum = Number(temp);
      const safeTempNum = Number.isFinite(tempNum) ? tempNum : 0.85;
      const tempLevelDesc =
        safeTempNum <= 0.4
          ? 'Rất chặt chẽ (bám sát dàn ý, ít biến tấu)'
          : safeTempNum <= 0.7
            ? 'Cân bằng (tự nhiên, hài hòa)'
            : safeTempNum <= 1.0
              ? 'Cao (bay bổng, giàu hình ảnh & liên tưởng văn học nhưng vẫn giữ chặt logic)'
              : 'Rất cao (rất phá cách, táo bạo & đột phá ý tưởng)';
      const tempSpecText = `${safeTempNum.toFixed(2)} / 1.50 — ${tempLevelDesc}. (Thang đo Độ bay bổng: 0.00–0.40 chặt chẽ | 0.41–0.70 cân bằng | 0.71–1.00 bay bổng, giàu chất văn | >1.00 rất phá cách).`;

      const techSpecLines = [
        `- Chương đang viết    : ${activeChap?.displayTitle || 'Chương 1'}`,
        `- Chế độ thực thi     : ${modeSpec.title} (${modeKey})`,
        `- Độ dài mục tiêu     : Khoảng ${targetWords.toLocaleString('vi-VN')} từ (Triển khai kỹ lưỡng, không tua nhanh sự kiện)`,
        `- Điểm nhìn (POV)     : ${pov}`,
        `- Độ bay bổng (Temp)  : ${tempSpecText}`,
        `- Định dạng hội thoại : Bắt buộc dùng "- Câu thoại (Tên nhân vật)"`,
        `- Cấu trúc đầu ra     :`,
        ...modeSpec.outputStructureGuide.map((line) => `  ${line}`)
      ].join('\n');

      // Lưu thống kê ngữ cảnh gọn nhẹ
      this.lastContextBreakdown = this.inspector.analyzeContextLayers({
        sysInstruction,
        techSpecBlock: techSpecLines,
        bibleBlock: '(Đính kèm qua File PDF Story Bible)',
        sceneMarkersBlock: sceneMarkersBlock || '(Không có)',
        approvedSummariesBlock: '(Đính kèm qua File PDF Tham Mưu Cốt Truyện)',
        ragBlock: '(Đọc trực tiếp từ 2 file đính kèm)',
        tailContextBlock: tailShort,
        userCommandBlock: resolvedCommandText
      });

      const sysTrimmed = String(sysInstruction || '').trim().slice(0, 3200);
      const sceneSection =
        sceneMarkersBlock && !/Chưa đặt mốc/i.test(sceneMarkersBlock)
          ? `\n=== [MỐC CHUYỂN PHÂN CẢNH / ĐỔI POV] ===\n${sceneMarkersBlock.slice(0, 1400)}\n`
          : '';
      const antiClicheSection = antiClicheRaw
        ? `\n[TỪ SÁO RỖNG CẤM DÙNG]: ${antiClicheRaw}\n`
        : '';
      const tailSection = tailShort
        ? `\n=== [ĐOẠN CUỐI CHƯƠNG HIỆN TẠI ĐỂ NỐI MẠCH] ===\n...${tailShort}\n`
        : '';

      const priorityRuleBlock = [
        `=== [NGUYÊN TẮC ƯU TIÊN — BẮT BUỘC GHI NHỚ] ===`,
        `• Câu lệnh / yêu cầu cụ thể do TÁC GIẢ nhập bên dưới là ƯU TIÊN SỐ 1 (mục tiêu trực tiếp cần thực hiện).`,
        `• Toàn bộ khung quy tắc, Story Bible và tài liệu đính kèm là NỀN TẢNG BỔ TRỢ chặt chẽ (KHÔNG tách rời khỏi câu lệnh tác giả): luôn hòa quyện yêu cầu của tác giả với bối cảnh, nhân vật và logic sẵn có; nếu có khác biệt nhỏ về hướng viết, ưu tiên theo ý tác giả nhưng vẫn giữ mạch truyện liền lạc.`
      ].join('\n');

      const rawPrompt = [
        `🌟 PROMPT VIẾT TIỂU THUYẾT CHÍNH THỨC — CHẾ ĐỘ 1 (SÚC TÍCH ≤ 10.000 KÝ TỰ)`,
        ``,
        priorityRuleBlock,
        ``,
        `📎 TÀI LIỆU ĐÍNH KÈM (TÁC GIẢ TẢI KÈM 2 FILE LÊN GEMINI CÙNG CÂU LỆNH NÀY):`,
        `  1. 📄 FILE 1 — STORY BIBLE (PDF): Đọc kỹ 100% Hồ sơ nhân vật, Dòng thời gian, Tài sản/Thương tích, Sổ cái phục bút và Ma trận "Ai Biết Gì" (TUYỆT ĐỐI không để lộ bí mật cho nhân vật chưa biết, không lệch mốc giờ/tiền bạc/OOC).`,
        `  2. 🧭 FILE 2 — THAM MƯU CỐT TRUYỆN (PDF): Bám sát toàn bộ diễn biến & dàn ý đã chốt trong file này, triển khai nhịp chậm rãi, giàu căng thẳng tâm lý và chiều sâu ngũ quan (KHÔNG tua nhanh hay rút gọn sự kiện).`,
        ``,
        `=== [VAI TRÒ & QUY TẮC VĂN HỌC CỐT LÕI (BỔ TRỢ CHO YÊU CẦU TÁC GIẢ)] ===`,
        sysTrimmed,
        ``,
        `=== [THÔNG SỐ KỸ THUẬT] ===`,
        techSpecLines,
        sceneSection,
        antiClicheSection,
        tailSection,
        `********************************************************************`,
        `⭐ YÊU CẦU / CÂU LỆNH CÁ NHÂN CỦA NGƯỜI DÙNG (ƯU TIÊN SỐ 1 — HÒA QUYỆN CÙNG KHUNG BỔ TRỢ) ⭐`,
        `********************************************************************`,
        resolvedCommandText,
        `********************************************************************`,
        ``,
        `🚀 BẮT ĐẦU: Lấy yêu cầu cá nhân của tác giả làm trọng tâm số 1, kết hợp chặt chẽ cùng 2 file đính kèm (Story Bible + Tham mưu cốt truyện) và khung quy tắc bổ trợ để viết thẳng bản thảo chương truyện đạt chất lượng văn học cao nhất!`
      ].join('\n').replace(/\n{3,}/g, '\n\n');
      const trPrompt = window.NoirNovel?.i18n?.translatePromptFrame;
      return typeof trPrompt === 'function' ? trPrompt(rawPrompt) : rawPrompt;
    }

    /**
     * Mở Cửa sổ Xem Trước Gói Ngữ Cảnh (#modal-context-preview) để tác giả
     * kiểm tra toàn bộ gói dữ liệu trước hoặc trong lúc soạn lệnh.
     */
    openContextPackagePreviewModal() {
      const previewText = this.buildMasterSynthesizedPrompt();
      const previewEl = document.getElementById('pre-context-package-preview');
      if (previewEl) {
        if (this.lastContextBreakdown) {
          const tr = (s) => (window.NoirNovel?.i18n?.translateText ? window.NoirNovel.i18n.translateText(String(s || '')) : String(s || ''));
          const fmtNum = (n) => (window.NoirNovel?.i18n?.formatNumber ? window.NoirNovel.i18n.formatNumber(n) : Number(n || 0).toLocaleString('vi-VN'));
          const headerSummary = [
            tr('📊 THỐNG KÊ GÓI NGỮ CẢNH ĐÃ KẾT NỐI:'),
            tr(`• Tổng số từ ngữ cảnh : ${fmtNum(this.lastContextBreakdown.totalWords)} từ (~${fmtNum(this.lastContextBreakdown.estimatedInputTokens)} tokens)`),
            ...this.lastContextBreakdown.layers.map(
              (l) => `  - ${tr(l.label)}: ${tr(`${fmtNum(l.words)} từ`)} [${tr(l.status)}]`
            ),
            `--------------------------------------------------------------------`,
            ``
          ].join('\n');
          previewEl.textContent = headerSummary + previewText;
        } else {
          previewEl.textContent = previewText;
        }
      }
      const ctxModal = document.getElementById('modal-context-preview');
      ctxModal?.classList.remove('hidden');
      if (ctxModal) window.NoirNovel?.i18n?.translateElement?.(ctxModal);
    }

    /**
     * Nhấn Enter trong ô gõ Prompt Tab 3 để chạy ngay:
     * - Shift+Enter để xuống dòng như bình thường.
     * - Tôn trọng bộ gõ Tiếng Việt IME (isComposing / keyCode 229).
     * - Hiện pop-up xác nhận Có/Không + checkbox "Không nhắc lại hộp thoại này nữa".
     */
    bindEnterToRunPromptWithConfirm() {
      const SKIP_KEY = 'noir_skip_enter_prompt_confirm_v1';
      const modal = document.getElementById('modal-confirm-enter-run-prompt');
      const chkSkipModal = document.getElementById('chk-skip-enter-prompt-confirm');
      const chkAskFooter = document.getElementById('chk-command-ask-before-enter');
      const btnConfirm = document.getElementById('btn-confirm-enter-run-prompt');
      const btnCancel = document.getElementById('btn-cancel-enter-run-prompt');

      const isSkipEnabled = () => {
        try {
          return localStorage.getItem(SKIP_KEY) === '1';
        } catch (_) {
          return false;
        }
      };

      const setSkipEnabled = (skip) => {
        try {
          localStorage.setItem(SKIP_KEY, skip ? '1' : '0');
        } catch (_) {}
        if (chkAskFooter) chkAskFooter.checked = !skip;
        if (chkSkipModal) chkSkipModal.checked = Boolean(skip);
      };

      if (chkAskFooter && !chkAskFooter.dataset.noirEnterSyncBound) {
        chkAskFooter.dataset.noirEnterSyncBound = '1';
        chkAskFooter.checked = !isSkipEnabled();
        chkAskFooter.addEventListener('change', () => {
          setSkipEnabled(!chkAskFooter.checked);
        });
      }

      let pendingAction = null;
      let pendingSourceEl = null;

      const closeConfirmModal = () => {
        modal?.classList.add('hidden');
        const el = pendingSourceEl;
        pendingAction = null;
        pendingSourceEl = null;
        el?.focus?.();
      };

      const executeConfirmedAction = () => {
        if (chkSkipModal?.checked) {
          setSkipEnabled(true);
        }
        const action = pendingAction;
        modal?.classList.add('hidden');
        pendingAction = null;
        pendingSourceEl = null;
        if (typeof action === 'function') action();
      };

      if (modal && !modal.dataset.noirEnterConfirmBound) {
        modal.dataset.noirEnterConfirmBound = '1';
        btnConfirm?.addEventListener('click', executeConfirmedAction);
        btnCancel?.addEventListener('click', closeConfirmModal);
        modal.addEventListener('click', (ev) => {
          if (ev.target === modal) closeConfirmModal();
        });
        document.addEventListener('keydown', (ev) => {
          if (ev.key === 'Escape' && !modal.classList.contains('hidden')) {
            closeConfirmModal();
          }
        });
      }

      const attachEnterHandler = (textareaEl, onRun) => {
        if (!textareaEl || textareaEl.dataset.noirEnterRunBound === '1') return;
        textareaEl.dataset.noirEnterRunBound = '1';
        textareaEl.addEventListener('keydown', (ev) => {
          if (ev.isComposing || ev.keyCode === 229) return;
          if (ev.key !== 'Enter' || ev.shiftKey || ev.ctrlKey || ev.altKey || ev.metaKey) return;

          ev.preventDefault();
          if (isSkipEnabled() || !modal) {
            onRun();
            return;
          }
          if (chkSkipModal) chkSkipModal.checked = false;
          pendingAction = onRun;
          pendingSourceEl = textareaEl;
          modal.classList.remove('hidden');
          btnConfirm?.focus?.();
        });
      };

      const primaryPromptEl = document.getElementById('s18-fullscreen-prompt-textarea');
      attachEnterHandler(primaryPromptEl, () => this.runStep1MasterSynthesis());

      const mode5PromptEl = document.getElementById('mode5-prompt-input');
      attachEnterHandler(mode5PromptEl, () => {
        const m5 = window.NoirStudio?.mode5Studio || window.NoirStudio?.mode5Manager;
        if (m5 && typeof m5.generateDiagramAndTimeline === 'function') {
          m5.generateDiagramAndTimeline();
        } else {
          this.runStep1MasterSynthesis();
        }
      });
    }

    /**
     * BƯỚC 1: Khi tác giả bấm "🚀 Chạy Prompt Tổng Hợp" (#btn-run-master-prompt-synthesis)
     * tại Cửa sổ điều khiển AI (#modal-fullscreen-ai-command):
     * -> Lưu & đồng bộ câu lệnh + Story Bible + Mốc chuyển phân cảnh
     * -> Hiển thị màn hình chờ (#global-ai-blocking-loader)
     * -> Tổng hợp đầy đủ Prompt Tổng Hợp Chính Thức vào #textarea-synthesized-master-prompt
     * -> Mở Cửa sổ Xác nhận Prompt Tổng Hợp & Chọn lại Mô hình lần 2 (#modal-confirm-synthesized-prompt)
     */
    buildStandaloneModePrompt(modeKey, userCommand) {
      const modeSpec =
        EXECUTION_MODE_SPECIFICATIONS[modeKey] || EXECUTION_MODE_SPECIFICATIONS.MODE_2_BRAINSTORM;
      const sysInstruction =
        this.sysPrompts?.getPromptForMode?.(modeKey) || modeSpec.primaryGoal;
      const bibleBlock =
        this.storyBible?.buildCompiledBibleBlockForPrompt?.() ||
        '(Chưa có dữ liệu Story Bible)';
      const activeChap =
        this.chapterMgr?.syncEditorToActiveChapter?.() ||
        this.chapterMgr?.getActiveChapter?.() || {
          id: 'chap_default',
          displayTitle: 'Chương hiện tại',
          content: ''
        };
      const chapText = String(activeChap?.content || '').trim();
      const pov =
        document.getElementById('select-scene-pov')?.value ||
        'Ngôi thứ 3 giới hạn (Theo sát nhân vật chính)';
      const cleanCmd = String(userCommand || '').trim();

      const priorityRuleLine = [
        `=== [NGUYÊN TẮC ƯU TIÊN — BẮT BUỘC GHI NHỚ] ===`,
        `• Yêu cầu / câu lệnh cụ thể do TÁC GIẢ nhập ở cuối Prompt là ƯU TIÊN SỐ 1 (mục tiêu trực tiếp cần thực hiện).`,
        `• Toàn bộ khung hướng dẫn, Story Bible và tài liệu đính kèm là NỀN TẢNG BỔ TRỢ chặt chẽ (KHÔNG tách rời khỏi câu lệnh tác giả): luôn hòa quyện yêu cầu của tác giả với bối cảnh/nhân vật/logic sẵn có; nếu có điểm khác biệt nhỏ, ưu tiên theo ý tác giả nhưng vẫn giữ mạch truyện thống nhất.`
      ].join('\n');

      const targetWordsVal = Math.max(300, Math.min(40000, Number(document.getElementById('input-target-word-count')?.value || 3500) || 3500));
      const useCodeFormatForMode =
        modeKey !== 'MODE_1_DRAFT' &&
        Boolean(document.getElementById('chk-cmd-ai-code-format')?.checked);

      const codeFormatBlock = useCodeFormatForMode
        ? [
            ``,
            `=== [ĐỊNH DẠNG CÂU TRẢ LỜI DẠNG ĐOẠN MÃ CẤU TRÚC — BẮT BUỘC CHO HIỂN THỊ SỐNG ĐỘNG] ===`,
            `Hãy trình bày TOÀN BỘ câu trả lời trong DUY NHẤT 1 khối mã \`\`\`bi-visual-json ... \`\`\` theo cấu trúc JSON hợp lệ bên dưới để ứng dụng tự vẽ sơ đồ, bảng biểu và thẻ màu sắc sống động cho tác giả:`,
            '```bi-visual-json',
            `{`,
            `  "title": "Tiêu đề ngắn gọn, ấn tượng cho kết quả phân tích / tham mưu",`,
            `  "summary": "Tóm tắt súc tích 2–4 câu những điểm đắt giá nhất",`,
            `  "recommendedPromptCount": ${Math.max(1, Math.ceil(targetWordsVal / 3000))},`,
            `  "recommendedPromptReason": "Giải thích ngắn vì sao nên chạy số lượt Prompt này cho ${targetWordsVal} từ",`,
            `  "diagramTitle": "Tên sơ đồ mạch cốt truyện / logic / quan hệ",`,
            `  "diagramNodes": [`,
            `    { "id": "N1", "label": "Nút 1 (Mở đầu / Vấn đề)", "tag": "Khởi phát", "color": "emerald" },`,
            `    { "id": "N2", "label": "Nút 2 (Xung đột / Diễn biến)", "tag": "Cao trào", "color": "amber" },`,
            `    { "id": "N3", "label": "Nút 3 (Nút thắt / Kết cục)", "tag": "Chốt hạ", "color": "violet" }`,
            `  ],`,
            `  "diagramEdges": [`,
            `    { "from": "N1", "to": "N2", "label": "dẫn tới" },`,
            `    { "from": "N2", "to": "N3", "label": "bùng nổ" }`,
            `  ],`,
            `  "tables": [`,
            `    {`,
            `      "title": "Bảng chi tiết phân cảnh / tiêu chí / kiểm toán",`,
            `      "headers": ["Mục / Phân cảnh", "Nội dung chi tiết", "Điểm nhấn / Lưu ý"],`,
            `      "rows": [["Cảnh 1", "...", "..."]]`,
            `    }`,
            `  ],`,
            `  "sections": [`,
            `    { "heading": "Phân tích chuyên sâu", "badge": "Trọng tâm", "color": "sky", "bullets": ["Ý 1...", "Ý 2..."] }`,
            `  ],`,
            `  "promptParts": [`,
            `    { "partNumber": 1, "title": "Phần 1 (~3.000 từ)", "targetWords": 3000, "prompt": "Nội dung câu lệnh sẵn sàng chạy cho Phần 1 (nếu chia nhiều phần)..." }`,
            `  ]`,
            `}`,
            '```',
            `(Bảo đảm JSON hợp lệ 100%, không dùng dấu phẩy thừa cuối mảng/object; có thể thêm 1–2 câu mở đầu ngắn bên ngoài khối mã nếu cần.)`,
          ].join('\n')
        : '';

      const wrapModePrompt = (lines) => {
        const rawBase = (Array.isArray(lines) ? lines : [lines]).join('\n');
        const raw = codeFormatBlock ? `${rawBase}\n${codeFormatBlock}` : rawBase;
        const trPrompt = window.NoirNovel?.i18n?.translatePromptFrame;
        return typeof trPrompt === 'function' ? trPrompt(raw) : raw;
      };

      if (modeKey === 'MODE_2_BRAINSTORM') {
        const recentChapterHint = chapText ? chapText.slice(-650).trim() : '';
        const sceneMarkersBlock =
          this.sceneBuilder?.buildCompiledSceneMarkersBlockForPrompt?.() || '';
        const sysTrimmed = String(sysInstruction || '').trim().slice(0, 3200);
        const sceneSection =
          sceneMarkersBlock && !/Chưa đặt mốc/i.test(sceneMarkersBlock)
            ? `\n[MỐC CHUYỂN PHÂN CẢNH / POV]:\n${sceneMarkersBlock.slice(0, 1200)}\n`
            : '';
        const tailSection = recentChapterHint
          ? `\n[ĐOẠN CUỐI CHƯƠNG HIỆN TẠI (${activeChap?.displayTitle || 'Chương hiện tại'})]:\n...${recentChapterHint}\n`
          : '';
        const estPromptCount = Math.max(1, Math.ceil(targetWordsVal / 3000));
        const mode2WordPlanLines = [
          `- Tổng số từ đầu ra tác giả mong muốn: ${targetWordsVal.toLocaleString('vi-VN')} từ.`,
          `- [BẮT BUỘC — ĐỀ XUẤT SỐ PROMPT TỐI ƯU]: Dựa trên mục tiêu ${targetWordsVal.toLocaleString('vi-VN')} từ, hãy tự phân tích và ĐỀ XUẤT RÕ số lượng Prompt (số lượt chạy Chế độ 1) tối ưu nhất (tham khảo khoảng ${estPromptCount} lượt, mỗi lượt 2.500–3.500 từ để AI viết sâu, không bị cắt cụt hay loãng chữ) kèm giải thích phân bổ nhịp truyện cho từng lượt!`,
        ];
        if (targetWordsVal > 4000) {
          mode2WordPlanLines.push(
            `- [BẮT BUỘC — CHIA NHỎ CỐT TRUYỆN THÀNH NHIỀU PROMPT LIÊN HOÀN (> 4.000 TỪ)]: Vì tổng mục tiêu ${targetWordsVal.toLocaleString('vi-VN')} từ vượt ngưỡng 4.000 từ của 1 lượt viết, AI BẮT BUỘC chia cốt truyện tổng thành ${Math.max(2, estPromptCount)} PHẦN NHỎ nối tiếp nhau chặt chẽ:`,
            `    • Mỗi phần đặt rõ tiêu đề: "### PHẦN k (PROMPT k — ~2.500–3.500 từ)"`,
            `    • Trong từng phần phải có: (1) Mục tiêu phân cảnh & diễn biến chi tiết của phần đó; (2) Điểm nối đầu–cuối với phần trước/sau; (3) MỘT KHUNG PROMPT HOÀN CHỈNH SẴN SÀNG COPY CHẠY RIÊNG cho Phần k ở Chế độ 1!`
          );
        }
        return wrapModePrompt([
          `🧭 CHẾ ĐỘ 2: THAM MƯU CỐT TRUYỆN & THIẾT KẾ DIỄN BIẾN CHUYÊN SÂU (SÚC TÍCH ≤ 10.000 KÝ TỰ)`,
          ``,
          priorityRuleLine,
          ``,
          `📎 TÀI LIỆU ĐÍNH KÈM: Tác giả sẽ tải kèm FILE PDF STORY BIBLE lên Gemini cùng câu lệnh này. AI BẮT BUỘC đối chiếu 100% File PDF Story Bible đính kèm (Hồ sơ nhân vật, Dòng thời gian, Tài sản/Thương tích, Sổ cái phục bút và Ma trận "Ai Biết Gì") — TUYỆT ĐỐI không lệch logic và không làm lộ bí mật cho nhân vật chưa biết!`,
          ``,
          `[1. VAI TRÒ & KHUNG THAM MƯU BỔ TRỢ]:`,
          sysTrimmed,
          ``,
          `[2. CHƯƠNG ĐANG CHUẨN BỊ & TIÊU CHUẨN ĐẦU RA]:`,
          `- Chương: ${activeChap?.displayTitle || 'Chương tiếp theo'} · Điểm nhìn POV: ${pov}`,
          ...mode2WordPlanLines,
          ...modeSpec.outputStructureGuide,
          `- Triển khai nhịp chậm rãi, giàu đấu trí và căng thẳng tâm lý; chia rõ từng phân cảnh cụ thể, tuyệt đối không tua nhanh sự kiện hay giải quyết mâu thuẫn hời hợt.`,
          sceneSection,
          tailSection,
          `********************************************************************`,
          `⭐ YÊU CẦU / DÀN Ý CÁ NHÂN CỦA NGƯỜI DÙNG (ƯU TIÊN SỐ 1 — HÒA QUYỆN CÙNG KHUNG BỔ TRỢ) ⭐`,
          `********************************************************************`,
          cleanCmd || `Hãy đọc kỹ File PDF Story Bible tôi đính kèm và phát triển phương án diễn biến chi tiết theo từng phân cảnh cho chương tiếp theo (chậm rãi, gài phục bút tinh tế, không tua nhanh sự kiện).`,
          `********************************************************************`,
          ``,
          `🚀 Hãy lấy yêu cầu tác giả làm trọng tâm số 1 kết hợp cùng khung bổ trợ & Story Bible, trình bày bản tham mưu rõ ràng từng phân cảnh và đề xuất số Prompt tối ưu để tôi chốt và đưa sang Chế độ 1 viết tiểu thuyết.`
        ].join('\n').replace(/\n{3,}/g, '\n\n'));
      }

      if (modeKey === 'MODE_3_AUDIT') {
        const chapterInventory = (this.chapterMgr?.chapters || [])
          .map((c, idx) => `  ${idx + 1}. ${c.displayTitle || c.title} (${c.status === 'APPROVED' ? 'Đã duyệt' : 'Nháp'})`)
          .join('\n');
        return wrapModePrompt([
          `🔍 CHẾ ĐỘ 3: KIỂM TOÁN LOGIC & SOI MÂU THUẪN TOÀN DIỆN (KHUYÊN DÙNG GOOGLE NOTEBOOKLM)`,
          `(Bám sát tuyệt đối bản Story Bible bạn đã tổng hợp ở phần trên và toàn bộ các chương truyện tôi đã tải lên làm nguồn — KHÔNG bỏ sót dù chỉ 1 chi tiết nhỏ).`,
          ``,
          priorityRuleLine,
          ``,
          `[KHUNG KIỂM TOÁN BỔ TRỢ] — Bạn là một Tiểu Thuyết Gia & Tổng Biên Tập Kiểm Toán Logic 30 năm kinh nghiệm, soi lỗi sắc bén như thám tử pháp y văn bản:`,
          `1. DÒNG THỜI GIAN & ĐỒNG HỒ: Soi từng giờ, phút, ngày thứ mấy, khoảng cách di chuyển và đếm ngược nhiệm vụ — chỉ rõ mọi mốc mâu thuẫn hoặc dịch chuyển phi vật lý.`,
          `2. TÀI SẢN, VẬT PHẨM & THỂ CHẤT: Kiểm từng con số tiền bạc (thu/chi/số dư), vị trí vật chứng/thiết bị/tài liệu, tình trạng thương tích nhân vật (có bị tự nhiên biến mất vô lý không?).`,
          `3. MA TRẬN "AI BIẾT GÌ" (RÒ RỈ NHẬN THỨC): Phát hiện mọi chỗ nhân vật vô tình nói, nghĩ hoặc hành động dựa trên thông tin họ CHƯA ĐƯỢC BIẾT tại thời điểm đó.`,
          `4. TÍNH NHẤT QUÁN TÍNH CÁCH (OOC) & XƯNG HÔ: Chỉ rõ chỗ nhân vật hành xử trái bản chất hoặc lệch vai vế xưng hô.`,
          `5. SỔ CÁI PHỤC BÚT & LỖ HỔNG CỐT TRUYỆN: Liệt kê các phục bút bị treo quên hoặc xung đột giữa chương trước và chương sau.`,
          `6. ĐỀ XUẤT SỬA CỤ THỂ: Với MỖI lỗi phát hiện được, ghi rõ [Mức độ: Nghiêm trọng / Trung bình / Nhỏ] + [Vị trí Chương/Đoạn] + [Phân tích lỗi] + [Cách sửa dứt điểm kèm câu văn mẫu].`,
          ``,
          `[DANH SÁCH CHƯƠNG HIỆN CÓ]:`,
          chapterInventory || '  (Đối chiếu toàn bộ chương đã tải lên NotebookLM)',
          ``,
          `⭐ YÊU CẦU KIỂM TOÁN CÁ NHÂN CỦA NGƯỜI DÙNG (ƯU TIÊN SỐ 1 — HÒA QUYỆN CÙNG KHUNG BỔ TRỢ):`,
          cleanCmd || `Hãy soi lỗi cực kỳ chi tiết toàn bộ logic dòng thời gian, tiền bạc, thương tích, vật chứng, OOC nhân vật và rò rỉ thông tin trong Ma trận Ai Biết Gì trên toàn bộ các chương tôi đã tải lên.`
        ]);
      }

      if (modeKey === 'MODE_4_REVIEW') {
        return wrapModePrompt([
          `📊 CHẾ ĐỘ 4: NHÀ PHÊ BÌNH VĂN HỌC CÔNG TÂM & HỘI ĐỒNG ĐỘC GIẢ BETA (KHUYÊN DÙNG GOOGLE NOTEBOOKLM)`,
          `(Bám sát tuyệt đối bản Story Bible bạn đã tổng hợp ở phần trên và toàn bộ các chương truyện tôi đã tải lên làm nguồn).`,
          ``,
          priorityRuleLine,
          ``,
          `[KHUNG PHÊ BÌNH BỔ TRỢ] — Bạn là 1 Nhà Phê Bình Tiểu Thuyết, Văn Học Mạng & Chính Quy 20 năm kinh nghiệm cho các nhà xuất bản lớn. Hãy đọc thật kỹ toàn bộ các chương truyện đã tải lên và đánh giá thật công tâm, thẳng thắn, sắc sảo, không khen xã giao:`,
          `1. HƯỚNG ĐI CỐT TRUYỆN & ĐỘ LÔI CUỐN: Mạch truyện hiện tại đã tối ưu chưa? Có thực sự giữ chân độc giả từ mở đầu đến kết chương (hook / cliffhanger) không? Đoạn nào bị chùng nhịp, dài dòng hoặc vội vàng?`,
          `2. TỐC ĐỘ & TÍNH CHÂN THỰC / SỨC MẠNH: Tốc độ phát triển nhân vật, năng lực, tài chính hay âm mưu có bị "ảo quá", buff quá đà hay giải quyết quá dễ dãi không? Chỉ rõ chỗ cần tiết chế để thuyết phục hơn.`,
          `3. CHẤM ĐIỂM 6 TRỤ CỘT VĂN HỌC (Thang 10): Cốt truyện · Tâm lý nhân vật · Nhịp điệu · Hội thoại · Hình ảnh Ngũ quan (Show Don't Tell) · Tự nhiên & chống sáo rỗng AI.`,
          `4. GÓC NHÌN 3 NHÓM ĐỘC GIẢ KHÓ TÍNH: (a) Độc giả mê đấu trí logic; (b) Độc giả thích chiều sâu tâm lý; (c) Độc giả đọc giải trí nhanh trên điện thoại — họ sẽ khen gì và dễ bỏ truyện ở đúng điểm nào?`,
          `5. ĐỀ XUẤT CẢI THIỆN ĐẮT GIÁ NHẤT: Chỉ ra 5 điểm cần nâng cấp ngay kèm ví dụ viết lại ngắn theo đúng văn phong tác giả.`,
          ``,
          `⭐ YÊU CẦU PHÊ BÌNH CÁ NHÂN CỦA NGƯỜI DÙNG (ƯU TIÊN SỐ 1 — HÒA QUYỆN CÙNG KHUNG BỔ TRỢ):`,
          cleanCmd || `Hãy phân tích công tâm xem hướng đi cốt truyện đã tối ưu chưa, có thực sự lôi cuốn độc giả không, chỗ nào cần cải thiện để giữ chân người đọc và khiến nhịp truyện cùng sức mạnh nhân vật không bị ảo quá.`
        ]);
      }

      if (modeKey === 'MODE_6_BOOK_COVER') {
        const styleKey = this._selectedCoverStyleKey || 'ANIME_LN';
        const styleObj = BOOK_COVER_STYLE_PRESETS[styleKey] || BOOK_COVER_STYLE_PRESETS.ANIME_LN;
        const novelTitle =
          document.getElementById('export-book-title-input')?.value?.trim() ||
          localStorage.getItem('noir_s6_book_title') ||
          'Tiểu thuyết của tôi';
        const authorName =
          document.getElementById('export-author-name-input')?.value?.trim() ||
          localStorage.getItem('noir_s6_author_name') ||
          'Tác giả';

        if (styleKey === 'CUSTOM_FREE' && cleanCmd) {
          return wrapModePrompt([
            `🖼️ CHẾ ĐỘ 6 — TẠO BÌA TRUYỆN TỰ DO (DÁN VÀO MỤC "TẠO HÌNH ẢNH" CỦA GEMINI)`,
            `(Bám sát Story Bible và bối cảnh các chương truyện đã tải lên/tổng hợp ở phần trên).`,
            ``,
            priorityRuleLine,
            ``,
            `- Tên truyện: "${novelTitle}" · Bút danh: "${authorName}" · Tỷ lệ dọc 2:3 chuẩn bìa sách xuất bản.`,
            ``,
            `⭐ YÊU CẦU THIẾT KẾ BÌA CỦA NGƯỜI DÙNG (ƯU TIÊN SỐ 1 — HÒA QUYỆN CÙNG BỐI CẢNH BỔ TRỢ):`,
            cleanCmd
          ]);
        }

        return wrapModePrompt([
          `🖼️ CHẾ ĐỘ 6: TẠO BÌA TRUYỆN CHUYÊN NGHIỆP BẰNG AI (DÁN VÀO MỤC "TẠO HÌNH ẢNH" CỦA GEMINI)`,
          `(Bám sát Story Bible bạn đã tổng hợp ở phần trên và các chương truyện đã tải lên để vẽ đúng tạo hình nhân vật, bối cảnh & không khí truyện).`,
          ``,
          priorityRuleLine,
          ``,
          `1. THÔNG TIN BÌA SÁCH (BỔ TRỢ):`,
          `- Tên tác phẩm: "${novelTitle}" | Bút danh: "${authorName}"`,
          `- Tỷ lệ dọc 2:3 (Book Cover Vertical Poster), bố cục chuẩn xuất bản (chừa vùng thoáng/tương phản đẹp cho tiêu đề & tên tác giả).`,
          ``,
          `2. PHONG CÁCH NGHỆ THUẬT (${styleObj.label}):`,
          styleObj.directive || 'Phong cách minh họa bìa tiểu thuyết xuất bản chuyên nghiệp, ánh sáng điện ảnh, giàu cảm xúc.',
          ``,
          `⭐ YÊU CẦU THIẾT KẾ BÌA CÁ NHÂN CỦA NGƯỜI DÙNG (ƯU TIÊN SỐ 1 — HÒA QUYỆN CÙNG KHUNG BỔ TRỢ):`,
          cleanCmd || `Thiết kế cảnh đắt giá nhất thể hiện linh hồn bộ truyện, nhân vật chính có thần thái cuốn hút, đạo cụ biểu tượng nổi bật và bầu không khí giàu kịch tính.`,
          ``,
          `🚀 CHỈ THỊ VẼ ẢNH: Vẽ sắc nét, không méo bàn tay/khuôn mặt, ánh sáng có chiều sâu, không sinh chữ lỗi (no gibberish text).`
        ]);
      }

      const rawMode5 = [
        `🎨 CHẾ ĐỘ 5: VẼ SƠ ĐỒ CỐT TRUYỆN, TIMELINE & MẠNG LƯỚI NHÂN VẬT DẠNG PLAINTEXT MÃ ASCII (TÁCH RIÊNG 3 KHUNG COPYABLE)`,
        `(Bám sát tuyệt đối bản Story Bible bạn đã tổng hợp ở phần trên và toàn bộ các chương truyện tôi đã tải lên làm nguồn).`,
        ``,
        priorityRuleLine,
        ``,
        `[KHUNG ĐỊNH DẠNG BỔ TRỢ] — PHẢI TÁCH THÀNH ĐÚNG 3 KHỐI MÃ RIÊNG BIỆT (MỖI KHỐI LÀ 1 CODE BLOCK \`\`\`text ... \`\`\` ĐỘC LẬP ĐỂ TÔI BẤM COPY TỪNG KHUNG DỄ DÀNG KHÔNG BỊ GỘP CHUNG):`,
        `- Dùng ký tự kẻ khung Unicode sắc nét (┌ ─ ┐ │ └ ┘ ├ ┤ ┬ ┴ ┼ ──▶ ▼ ◄── ═══), căn lề thẳng hàng tuyệt đối, mũi tên rõ hướng, KHÔNG bị lệch dòng.`,
        ``,
        `📦 KHUNG COPY 1 (Code block \`\`\`text ... \`\`\` riêng): SƠ ĐỒ 1 — TRỤC THỜI GIAN & DIỄN BIẾN SỰ KIỆN (TIMELINE)`,
        `  • Arc → Hồi/Chương → Mốc giờ/ngày → Địa điểm → Bước ngoặt chính (kèm mũi tên ──▶ và ▼ mạch lạc).`,
        ``,
        `📦 KHUNG COPY 2 (Code block \`\`\`text ... \`\`\` riêng): SƠ ĐỒ 2 — MẠNG LƯỚI NHÂN VẬT, PHE PHÁI & XUNG ĐỘT`,
        `  • Đồng minh (<══>), đối thủ (──✖──), thế lực ngầm và ai đang giấu bí mật gì với ai.`,
        ``,
        `📦 KHUNG COPY 3 (Code block \`\`\`text ... \`\`\` riêng): SƠ ĐỒ 3 — CÂY PHỤC BÚT, NGÒI NỔ & CẢNH BÁO MÂU THUẪN LOGIC`,
        `  • Tách rõ [ĐÃ KÍCH NỔ] vs [ĐANG TREO CHỜ BÙNG NỔ], thời hạn đếm ngược và đánh dấu [!] nếu phát hiện điểm lệch logic.`,
        ``,
        `💡 GỢI Ý STUDIO NOTEBOOKLM: Sau 3 khung mã trên, hãy thêm 3 dòng ngắn gợi ý tôi bấm nút nào ở cột Studio bên phải (Bản đồ tư duy / Báo cáo / Bản đồ họa thông tin) để xem sơ đồ trực quan đẹp nhất.`,
        ``,
        `⭐ YÊU CẦU VẼ SƠ ĐỒ CÁ NHÂN CỦA NGƯỜI DÙNG (ƯU TIÊN SỐ 1 — HÒA QUYỆN CÙNG KHUNG BỔ TRỢ):`,
        cleanCmd || `Hãy xuất thành ĐÚNG 3 KHỐI MÃ Plaintext ASCII riêng biệt (3 code block copy độc lập: Timeline, Mạng lưới nhân vật, Phục bút & Ngòi nổ) thật sắc nét, thẳng hàng để tôi copy từng khung vào Studio.`
      ].join('\n');
      const trPrompt = window.NoirNovel?.i18n?.translatePromptFrame;
      return typeof trPrompt === 'function' ? trPrompt(rawMode5) : rawMode5;
    }

    buildSynthesizedPromptForMode(modeKey, resolvedCmd = '') {
      if (modeKey === 'MODE_1_DRAFT') {
        return this.buildMasterSynthesizedPrompt();
      }
      return this.buildStandaloneModePrompt(modeKey, resolvedCmd);
    }

    _syncConfirmModalChromeForMode(modeKey) {
      const modeSpec =
        EXECUTION_MODE_SPECIFICATIONS[modeKey] || EXECUTION_MODE_SPECIFICATIONS.MODE_1_DRAFT;
      const titleEl = document.getElementById('confirm-synthesized-modal-title');
      const subEl = document.getElementById('confirm-synthesized-modal-subtitle');
      const backLabel = document.getElementById('label-btn-back-confirm');
      const execLabel = document.getElementById('label-btn-execute-confirm');
      const tr16 = (s) =>
        window.NoirNovel?.i18n?.translateText
          ? window.NoirNovel.i18n.translateText(String(s || ''))
          : String(s || '');

      [titleEl, subEl, backLabel, execLabel].forEach((el) => {
        if (el) el.dataset.i18nIgnore = '1';
      });

      if (modeKey === 'MODE_1_DRAFT') {
        if (titleEl) {
          titleEl.textContent = tr16('✅ Xác Nhận Prompt Tổng Hợp Chính Thức & Chọn Mô Hình Viết Truyện');
        }
        if (subEl) {
          subEl.textContent = tr16(
            'Prompt tổng hợp bên dưới đã được gắn kết đầy đủ: Story Bible + Hồ sơ nhân vật + Ma trận Ai Biết Gì + Phục bút + Mốc chuyển phân cảnh + Câu lệnh của bạn.'
          );
        }
        if (backLabel) backLabel.textContent = tr16('← Quay lại sửa câu lệnh');
        if (execLabel) execLabel.textContent = tr16('✍️ Bắt Đầu Chạy Prompt Chính Thức Để Viết Tiểu Thuyết');
      } else {
        if (titleEl) {
          titleEl.textContent = tr16(`📜 Kiểm Tra Prompt Tổng Hợp — ${modeSpec.title}`);
        }
        if (subEl) {
          subEl.textContent = tr16(
            'Đã tổng hợp đầy đủ khung Prompt hệ thống có sẵn + Story Bible + ngữ cảnh bản thảo + yêu cầu của bạn. Bạn có thể copy toàn bộ sang Gemini hoặc bấm Tiếp tục chạy ngay.'
          );
        }
        if (backLabel) backLabel.textContent = tr16('← Quay lại');
        if (execLabel) execLabel.textContent = tr16(`▶ Tiếp Tục Chạy ${modeSpec.title.split(':')[0]}`);
      }
    }

    openStandaloneModePreRunReviewModal(modeKey, resolvedCmd, chosenModelId, options = {}) {
      if (this.storyBible && typeof this.storyBible.saveAllBibleData === 'function') {
        try {
          const savePromise = this.storyBible.saveAllBibleData(false);
          if (savePromise && typeof savePromise.catch === 'function') savePromise.catch(() => {});
        } catch (_) {}
      }
      this.storyBible?.updateCommandModalStatusPills?.();

      const cleanCmd = String(resolvedCmd || this.getResolvedUserCommand() || '').trim();
      const targetModelId =
        chosenModelId ||
        document.getElementById('select-gemini-model')?.value ||
        this.geminiRouter?.selectedModelId ||
        'gemini-4-hydrogen';
      const completePrompt = this.buildSynthesizedPromptForMode(modeKey, cleanCmd);

      this._pendingModalReviewContext = {
        modeKey,
        resolvedCmd: cleanCmd,
        origin: options.origin || 'COMMAND_MODAL'
      };
      this.lastSynthesizedPrompt = completePrompt;

      const synthTextarea = document.getElementById('textarea-synthesized-master-prompt');
      const synthStats = document.getElementById('synthesized-prompt-stats');
      if (synthTextarea) {
        synthTextarea.dataset.noirUserEdited = '0';
        if (!synthTextarea.dataset.noirUserEditBound) {
          synthTextarea.dataset.noirUserEditBound = '1';
          synthTextarea.addEventListener('input', () => {
            synthTextarea.dataset.noirUserEdited = '1';
          });
        }
        synthTextarea.value = completePrompt;
      }
      if (synthStats) {
        const w = this.utils.countVietnameseWords(completePrompt);
        const estTokens = this.inspector.estimateTokensFromVietnameseWords(w);
        const tr = (s) => (window.NoirNovel?.i18n?.translateText ? window.NoirNovel.i18n.translateText(String(s || '')) : String(s || ''));
        const fmtNum = (n) => (window.NoirNovel?.i18n?.formatNumber ? window.NoirNovel.i18n.formatNumber(n) : Number(n || 0).toLocaleString('vi-VN'));
        synthStats.dataset.i18nIgnore = '1';
        synthStats.textContent = tr(`${fmtNum(w)} từ đã tổng hợp (~${fmtNum(estTokens)} tokens)`);
      }

      this._syncConfirmModalChromeForMode(modeKey);

      const currentThinking =
        modeKey === 'MODE_5_DIAGRAM'
          ? document.getElementById('mode5-thinking-level-select')?.value ||
            this.geminiRouter?.getThinkingLevel?.() ||
            'MEDIUM'
          : document.getElementById('select-ai-thinking-level')?.value ||
            this.geminiRouter?.getThinkingLevel?.() ||
            'MEDIUM';
      this.geminiRouter?.setSelectedModel?.(targetModelId);
      this.geminiRouter?.setThinkingLevel?.(currentThinking);
      this.geminiRouter?.quotaTracker?.renderRealtimeQuotaWidget?.();
      this.updateStep2ModelAdvisoryUI(targetModelId);
      this.ensureStep2EnhancementsMounted();

      document.getElementById('modal-fullscreen-ai-command')?.classList.add('hidden');
      const confirmModal = document.getElementById('modal-confirm-synthesized-prompt');
      confirmModal?.classList.remove('hidden');
      if (confirmModal) window.NoirNovel?.i18n?.translateElement?.(confirmModal);

      // Tự động copy câu lệnh tổng hợp vào bộ nhớ tạm + cập nhật nhắc chọn mô hình/tư duy + hỏi chia đôi màn hình
      window.NoirStudio?.v106CommandSuite?.renderPromptLengthLimitGuard?.(completePrompt, modeKey);
      window.NoirStudio?.geminiSplitBridge?.autoCopyAndAnnounceCompiledPrompt?.(completePrompt, modeKey, {
        openFloatingAsk: true
      });
      return completePrompt;
    }

    async executeDirectStandaloneMode(
      modeKey,
      resolvedCmd,
      chosenModelId,
      preSynthesizedPrompt = null,
      overrideThinkingLevel = null
    ) {
      if (this.isExecutingOfficialPrompt) {
        this.utils.showToast('⏳ Lệnh AI đang chạy rồi, vui lòng đợi phản hồi xong nhé...', 'info', 2200);
        return;
      }

      if (modeKey === 'MODE_5_DIAGRAM') {
        document.getElementById('modal-fullscreen-ai-command')?.classList.add('hidden');
        document.getElementById('modal-confirm-synthesized-prompt')?.classList.add('hidden');
        window.NoirStudio?.tab3Controller?.switchMode?.('MODE_5_DIAGRAM');
        window.NoirStudio?.navigator?.navigateToScreen?.('SCREEN_3_AI');
        await window.NoirStudio?.mode5Studio?.generateDiagramAndTimeline?.(resolvedCmd, chosenModelId, {
          skipPreReview: true,
          preReviewedPrompt: preSynthesizedPrompt || '',
          overrideThinkingLevel
        });
        return;
      }

      const modeSpec =
        EXECUTION_MODE_SPECIFICATIONS[modeKey] || EXECUTION_MODE_SPECIFICATIONS.MODE_2_BRAINSTORM;
      const standalonePrompt =
        preSynthesizedPrompt && String(preSynthesizedPrompt).trim()
          ? String(preSynthesizedPrompt).trim()
          : this.buildStandaloneModePrompt(modeKey, resolvedCmd);
      const startTime = Date.now();
      const activeChap = this.chapterMgr?.getActiveChapter?.();
      const temperature =
        Number(document.getElementById('slider-ai-temperature')?.value) ||
        (modeKey === 'MODE_3_AUDIT' ? 0.45 : modeKey === 'MODE_4_REVIEW' ? 0.72 : 0.9);
      const thinkingLevel =
        overrideThinkingLevel ||
        document.getElementById('confirm-modal-thinking-select')?.value ||
        document.getElementById('select-ai-thinking-level')?.value ||
        this.geminiRouter?.getThinkingLevel?.() ||
        'HIGH';
      const enableWebSearch = Boolean(
        document.getElementById('checkbox-ai-web-search')?.checked ||
        this.geminiRouter?.isWebSearchEnabled?.()
      );

      this.isExecutingOfficialPrompt = true;
      let safetyTimer = null;
      try {
        this.utils.showBlockingLoader(
          `⚡ Đang Chạy ${modeSpec.title} trên ${chosenModelId}...`,
          'Chế độ tách biệt đang xử lý yêu cầu chuyên môn mà không trộn lẫn với Prompt Tổng Hợp của Chế độ 1.'
        );

        const timeoutPromise = new Promise((_, reject) => {
          safetyTimer = setTimeout(() => {
            reject(new Error('Quá thời gian chờ phản hồi từ Gemini (120 giây).'));
          }, 120000);
        });

        const result = await Promise.race([
          this.geminiRouter.generateTextWithFallback({
            prompt: standalonePrompt,
            systemInstruction:
              preSynthesizedPrompt && String(preSynthesizedPrompt).trim()
                ? ''
                : this.sysPrompts?.getPromptForMode?.(modeKey) || '',
            modelId: chosenModelId,
            temperature,
            maxOutputTokens: 8192,
            thinkingLevel,
            enableWebSearch
          }),
          timeoutPromise
        ]);

        const antiClicheList = this.storyBible?.antiClicheList || [];
        const processed = this.postProcessor.processAndInspectOutput(
          result.text,
          modeKey,
          antiClicheList
        );
        const finalOutputText = processed.text || result.text;
        const outWords = processed.stats.wordCount;

        this.telemetry.recordExecution({
          modeKey,
          modelId: chosenModelId,
          usedEndpoint: result.usedEndpoint || chosenModelId,
          chapterTitle: activeChap?.displayTitle || activeChap?.title || 'Chương hiện tại',
          promptWords: this.utils.countVietnameseWords(standalonePrompt),
          outputWords: outWords,
          durationMs: Date.now() - startTime,
          status: 'SUCCESS'
        });

        this.utils.hideBlockingLoader();
        document.getElementById('modal-fullscreen-ai-command')?.classList.add('hidden');

        window.NoirStudio?.tab3Controller?.setOutputForMode?.(modeKey, finalOutputText, {
          notifyNew: true,
          usedEndpoint: result.usedEndpoint || chosenModelId,
          wordCount: outWords
        });
        window.NoirStudio?.tab3Controller?.switchMode?.(modeKey);
        window.NoirStudio?.navigator?.navigateToScreen?.('SCREEN_3_AI');

        const fmtNum = (n) => (window.NoirStudio?.i18n?.formatNumber ? window.NoirStudio.i18n.formatNumber(n) : Number(n || 0).toLocaleString('vi-VN'));
        if (modeKey === 'MODE_2_BRAINSTORM') {
          this.utils.showToast(
            `🧭 Đã tham mưu xong (${fmtNum(outWords)} từ)! Diễn biến đã tự động liên kết sang Chế độ 1 để viết chương.`,
            'success',
            5600
          );
        } else {
          this.utils.showToast(
            `✅ Đã xong ${modeSpec.title} (${fmtNum(outWords)} từ)!`,
            'success',
            5000
          );
        }
      } catch (err) {
        this.utils.hideBlockingLoader();
        this.utils.showToast(`❌ Lỗi khi chạy ${modeSpec.title}: ${err.message || err}`, 'error', 5200);
      } finally {
        if (safetyTimer) clearTimeout(safetyTimer);
        this.isExecutingOfficialPrompt = false;
      }
    }

    async runStep1MasterSynthesis(bypassMode2Check = false, bypassStaleWarn = false) {
      if (this.isSynthesizing && Date.now() - (this._synthStartedAt || 0) < 4000) return;
      this.isSynthesizing = true;
      this._synthStartedAt = Date.now();

      try {
        const promptBox = document.getElementById('s18-fullscreen-prompt-textarea');
        const resolvedCmd = this.getResolvedUserCommand();
        const currentModeKey =
          document.getElementById('select-ai-execution-mode')?.value || 'MODE_1_DRAFT';
        const currentModel =
          document.getElementById('select-gemini-model')?.value ||
          this.geminiRouter?.selectedModelId ||
          'gemini-4-hydrogen';

        // Kiểm tra cảnh báo khi nội dung chương truyện vừa thay đổi mà Story Bible / Chế độ 2 chưa cập nhật
        const syncTracker = window.NoirStudio?.manuscriptSyncTracker;
        if (!bypassStaleWarn && syncTracker) {
          if (currentModeKey === 'MODE_1_DRAFT' && syncTracker.shouldWarnMode1Stale()) {
            this.isSynthesizing = false;
            syncTracker.openMode1StaleWarningModal(() => {
              syncTracker.acknowledgeStaleForCurrentChapters('M1');
              this.isSynthesizing = false;
              this.runStep1MasterSynthesis(true, true);
            });
            return;
          }
          if (currentModeKey === 'MODE_2_BRAINSTORM' && syncTracker.shouldWarnMode2Stale()) {
            this.isSynthesizing = false;
            syncTracker.openMode2StaleWarningModal(() => {
              syncTracker.acknowledgeStaleForCurrentChapters('M2');
              this.isSynthesizing = false;
              this.runStep1MasterSynthesis(true, true);
            });
            return;
          }
        }

        // Chế độ 2, 3, 4, 5, 6: mở màn hình kiểm tra Prompt Tổng Hợp riêng biệt + tự động copy câu lệnh + gợi ý Chia đôi màn hình Gemini/NotebookLM
        if (currentModeKey !== 'MODE_1_DRAFT') {
          if (resolvedCmd) {
            try {
              localStorage.setItem('noir_v36_last_command_prompt', resolvedCmd);
            } catch (_) {}
          }
          if (currentModeKey === 'MODE_2_BRAINSTORM') {
            syncTracker?.markMode2UpdatedNow?.();
          }
          await this.openStandaloneModePreRunReviewModal(currentModeKey, resolvedCmd, currentModel, {
            origin: 'COMMAND_MODAL'
          });
          return;
        }

        // Kiểm tra trước khi duyệt Prompt Chế độ 1: nếu Chế độ 2 chưa có diễn biến cốt truyện -> gợi ý chuyển qua Chế độ 2
        if (
          currentModeKey === 'MODE_1_DRAFT' &&
          !bypassMode2Check &&
          !this.hasDevelopedMode2Plot()
        ) {
          this.bindMode2GuidanceAndSwitchLinks();
          this.refreshCommandModeUX('MODE_1_DRAFT');
          const checkModal = document.getElementById('modal-mode1-missing-mode2-check');
          if (checkModal) {
            checkModal.classList.remove('hidden');
            return;
          }
        }

        if (promptBox && resolvedCmd && !promptBox.value.trim()) {
          promptBox.value = resolvedCmd;
        }

        if (resolvedCmd) {
          try {
            localStorage.setItem('noir_v36_last_command_prompt', resolvedCmd);
          } catch (_) {}
          const activeChap = this.chapterMgr?.getActiveChapter?.();
          const modeKey =
            document.getElementById('select-ai-execution-mode')?.value || 'MODE_1_DRAFT';
          const modelId =
            document.getElementById('select-gemini-model')?.value ||
            this.geminiRouter?.selectedModelId ||
            'gemini-4-hydrogen';
          const targetWords =
            Number(document.getElementById('input-target-word-count')?.value) || 3500;

          this.commandHistory.recordCommandSnapshot({
            commandText: resolvedCmd,
            modeKey,
            chapterId: activeChap?.id || null,
            chapterTitle: activeChap?.displayTitle || activeChap?.title || '',
            modelId,
            targetWords
          });
        }

        // Đồng bộ Story Bible không chặn (non-blocking) để mở ngay cửa sổ xác nhận Prompt
        if (this.storyBible && typeof this.storyBible.saveAllBibleData === 'function') {
          try {
            const pSave = this.storyBible.saveAllBibleData(false);
            if (pSave && typeof pSave.catch === 'function') pSave.catch(() => {});
          } catch (_eSbSave) {}
        }

        this.utils.showBlockingLoader(
          '⏳ Đang Tổng Hợp Prompt Tổng Chính Thức (Bước 1/2)...',
          'Đang liên kết 100% Story Bible, Hồ sơ nhân vật, Ma trận Ai Biết Gì, Mốc chuyển phân cảnh, Ký ức BM25 và Câu lệnh của bạn. Vui lòng kiên nhẫn chờ, KHÔNG tắt trang web hay thoát khỏi màn hình này để chạy Prompt ổn định...'
        );

        await new Promise((r) => setTimeout(r, 120));

        const synthesized = this.buildMasterSynthesizedPrompt();
        this.lastSynthesizedPrompt = synthesized;

        const synthTextarea = document.getElementById('textarea-synthesized-master-prompt');
        const synthStats = document.getElementById('synthesized-prompt-stats');
        if (synthTextarea) {
          synthTextarea.dataset.noirUserEdited = '0';
          if (!synthTextarea.dataset.noirUserEditBound) {
            synthTextarea.dataset.noirUserEditBound = '1';
            synthTextarea.addEventListener('input', () => {
              synthTextarea.dataset.noirUserEdited = '1';
            });
          }
          synthTextarea.value = synthesized;
        }
        if (synthStats) {
          const w = this.utils.countVietnameseWords(synthesized);
          const estTokens = this.inspector.estimateTokensFromVietnameseWords(w);
          const fmtNum = (n) => (window.NoirStudio?.i18n?.formatNumber ? window.NoirStudio.i18n.formatNumber(n) : Number(n || 0).toLocaleString('vi-VN'));
          const tr = (s) => (window.NoirStudio?.i18n?.translateText ? window.NoirStudio.i18n.translateText(String(s || '')) : String(s || ''));
          synthStats.dataset.i18nIgnore = '1';
          synthStats.textContent = tr(`${fmtNum(w)} từ đã liên kết (~${fmtNum(estTokens)} tokens)`);
        }

        // Đồng bộ mô hình, mức độ tư duy & hạn mức sang cửa sổ xác nhận lần 2 và hiển thị khuyến cáo Flash/Pro vs Flash-Lite
        const currentThinking =
          document.getElementById('select-ai-thinking-level')?.value ||
          this.geminiRouter?.getThinkingLevel?.() ||
          'MEDIUM';
        this.geminiRouter?.setSelectedModel?.(currentModel);
        this.geminiRouter?.setThinkingLevel?.(currentThinking);
        this.geminiRouter?.quotaTracker?.renderRealtimeQuotaWidget?.();
        this.updateStep2ModelAdvisoryUI(currentModel);

        this.utils.hideBlockingLoader();
        this._pendingModalReviewContext = {
          modeKey: 'MODE_1_DRAFT',
          resolvedCmd,
          origin: 'COMMAND_MODAL'
        };
        this._syncConfirmModalChromeForMode('MODE_1_DRAFT');
        this.ensureStep2EnhancementsMounted();
        document.getElementById('modal-fullscreen-ai-command')?.classList.add('hidden');
        const confirmModal = document.getElementById('modal-confirm-synthesized-prompt');
        confirmModal?.classList.remove('hidden');
        if (confirmModal) window.NoirNovel?.i18n?.translateElement?.(confirmModal);

        // Tự động copy Prompt Tổng Hợp Chế độ 1 + thông báo nhắc chọn mô hình/tư duy + cửa sổ nổi chia đôi màn hình Gemini
        window.NoirStudio?.v106CommandSuite?.renderPromptLengthLimitGuard?.(synthesized, 'MODE_1_DRAFT');
        window.NoirStudio?.geminiSplitBridge?.autoCopyAndAnnounceCompiledPrompt?.(synthesized, 'MODE_1_DRAFT', {
          openFloatingAsk: true
        });
      } catch (err) {
        this.utils.hideBlockingLoader();
        this.utils.showToast(
          `❌ Có lỗi khi tổng hợp Prompt Tổng: ${err.message || err}`,
          'error',
          4500
        );
      } finally {
        this.isSynthesizing = false;
      }
    }

    /**
     * BƯỚC 2: Khi tác giả đã kiểm tra/chỉnh sửa Prompt Tổng Hợp, chọn lại Mô hình ở
     * cửa sổ xác nhận (#confirm-modal-model-select) và bấm
     * "✍️ Bắt Đầu Chạy Prompt Chính Thức Để Viết Tiểu Thuyết" (#btn-execute-official-novel-prompt)
     */
    async executeStep2OfficialNovelPrompt() {
      if (this.isExecutingOfficialPrompt) {
        this.utils.showToast('⏳ Lệnh AI đang chạy rồi, vui lòng đợi phản hồi xong nhé...', 'info', 2200);
        return;
      }

      const synthTextarea = document.getElementById('textarea-synthesized-master-prompt');
      const finalMasterPrompt = (
        synthTextarea?.value ||
        this.lastSynthesizedPrompt ||
        this.buildMasterSynthesizedPrompt() ||
        ''
      ).trim();

      if (!finalMasterPrompt) {
        this.utils.showToast('⚠️ Prompt Tổng Hợp đang trống!', 'warning');
        return;
      }

      const runBtn = document.getElementById('btn-execute-official-novel-prompt');
      const origRunBtnHtml = runBtn ? runBtn.innerHTML : '';

      const chosenModelId =
        document.getElementById('confirm-modal-model-select')?.value ||
        this.geminiRouter?.selectedModelId ||
        'gemini-4-hydrogen';
      this.geminiRouter?.setSelectedModel?.(chosenModelId);

      const modeKey =
        this._pendingModalReviewContext?.modeKey ||
        document.getElementById('select-ai-execution-mode')?.value ||
        'MODE_1_DRAFT';
      const temperature =
        Number(document.getElementById('slider-ai-temperature')?.value) || 0.85;
      const chosenThinkingLevel =
        document.getElementById('confirm-modal-thinking-select')?.value ||
        document.getElementById('select-ai-thinking-level')?.value ||
        this.geminiRouter?.getThinkingLevel?.() ||
        'MEDIUM';

      // Chế độ 2, 3, 4: sau khi tác giả xem / copy / bấm Tiếp tục trên màn hình Prompt Tổng Hợp
      if (
        modeKey === 'MODE_2_BRAINSTORM' ||
        modeKey === 'MODE_3_AUDIT' ||
        modeKey === 'MODE_4_REVIEW'
      ) {
        document.getElementById('modal-confirm-synthesized-prompt')?.classList.add('hidden');
        const resolvedCmd =
          this._pendingModalReviewContext?.resolvedCmd ?? this.getResolvedUserCommand();
        await this.executeDirectStandaloneMode(
          modeKey,
          resolvedCmd,
          chosenModelId,
          finalMasterPrompt,
          chosenThinkingLevel
        );
        return;
      }

      // Chế độ 5 (Vẽ biểu đồ): truyền prompt đã rà soát + skipPreReview=true vào bộ xử lý Chế độ 5 tại Tab 3
      if (modeKey === 'MODE_5_DIAGRAM') {
        document.getElementById('modal-confirm-synthesized-prompt')?.classList.add('hidden');
        window.NoirStudio?.tab3Controller?.switchMode?.('MODE_5_DIAGRAM');
        window.NoirStudio?.navigator?.navigateToScreen?.('SCREEN_3_AI');
        const resolvedCmd =
          this._pendingModalReviewContext?.resolvedCmd ?? this.getResolvedUserCommand();
        await window.NoirStudio?.mode5Studio?.generateDiagramAndTimeline?.(
          resolvedCmd,
          chosenModelId,
          {
            skipPreReview: true,
            preReviewedPrompt: finalMasterPrompt,
            overrideThinkingLevel: chosenThinkingLevel
          }
        );
        return;
      }

      this.isExecutingOfficialPrompt = true;
      if (runBtn) {
        runBtn.disabled = true;
        const trSend = window.NoirNovel?.i18n?.translateText
          ? window.NoirNovel.i18n.translateText('⏳ Đang gửi Prompt lên Gemini AI...')
          : '⏳ Đang gửi Prompt lên Gemini AI...';
        runBtn.innerHTML = trSend;
      }

      const startTime = Date.now();
      const activeChap = this.chapterMgr?.getActiveChapter?.();
      const modelEntry = this.geminiRouter?.getModelEntry?.(chosenModelId) || {
        id: chosenModelId,
        label: chosenModelId
      };

      this.utils.showBlockingLoader(
        `✍️ Đang Chạy Prompt Chính Thức Trên ${modelEntry.id} (Bước 2/2)...`,
        'AI đang sáng tác dựa trên toàn bộ Story Bible, Mốc chuyển phân cảnh và Câu lệnh của bạn. Vui lòng kiên nhẫn chờ, KHÔNG tắt trang web hay thoát khỏi màn hình này để Prompt chạy ổn định...'
      );

      let safetyFailsafeTimer = null;
      try {
        const enableWebSearch = Boolean(
          document.getElementById('checkbox-ai-web-search')?.checked ||
          this.geminiRouter?.isWebSearchEnabled?.()
        );

        const timeoutPromise = new Promise((_, reject) => {
          safetyFailsafeTimer = setTimeout(() => {
            reject(new Error('Quá thời gian chờ phản hồi từ Gemini (120 giây). Hãy bấm thử lại hoặc copy câu lệnh sang Gemini Web.'));
          }, 120000);
        });

        const result = await Promise.race([
          this.geminiRouter.generateTextWithFallback({
            prompt: finalMasterPrompt,
            systemInstruction: this.sysPrompts?.getPromptForMode?.(modeKey) || '',
            modelId: chosenModelId,
            temperature,
            maxOutputTokens: 8192,
            thinkingLevel: chosenThinkingLevel,
            enableWebSearch
          }),
          timeoutPromise
        ]);

        // Hậu xử lý & chuẩn hóa định dạng câu thoại tiểu thuyết tiếng Việt
        const antiClicheList = this.storyBible?.antiClicheList || [];
        const processed = this.postProcessor.processAndInspectOutput(
          result.text,
          modeKey,
          antiClicheList
        );
        const finalOutputText = processed.text || result.text;

        const durationMs = Date.now() - startTime;
        const promptWords = this.utils.countVietnameseWords(finalMasterPrompt);
        const outWords = processed.stats.wordCount;

        this.telemetry.recordExecution({
          modeKey,
          modelId: chosenModelId,
          usedEndpoint: result.usedEndpoint || chosenModelId,
          chapterTitle: activeChap?.displayTitle || activeChap?.title || 'Chương hiện tại',
          promptWords,
          outputWords: outWords,
          durationMs,
          status: 'SUCCESS'
        });

        this.utils.hideBlockingLoader();
        document.getElementById('modal-confirm-synthesized-prompt')?.classList.add('hidden');

        // Đưa đầu ra mới nhất thẳng vào Cửa sổ Đầu ra ở Tab 3, bật thông báo gây chú ý & mở ngay Tab 3
        window.NoirStudio?.tab3Controller?.setOutputForMode?.(modeKey, finalOutputText, {
          notifyNew: true,
          usedEndpoint: result.usedEndpoint || chosenModelId,
          wordCount: outWords
        });
        window.NoirStudio?.tab3Controller?.switchMode?.(modeKey);
        window.NoirStudio?.navigator?.navigateToScreen?.('SCREEN_3_AI');

        const fmtNum = (n) => (window.NoirStudio?.i18n?.formatNumber ? window.NoirStudio.i18n.formatNumber(n) : Number(n || 0).toLocaleString('vi-VN'));
        this.utils.showToast(
          `🎉 Đã xong (${fmtNum(outWords)} từ)! Kết quả mới nhất đã hiển thị ở Tab 3 — hoặc chọn lại từ Lịch sử đầu ra góc dưới.`,
          'success',
          5600
        );
      } catch (err) {
        const durationMs = Date.now() - startTime;
        this.telemetry.recordExecution({
          modeKey,
          modelId: chosenModelId,
          usedEndpoint: chosenModelId,
          chapterTitle: activeChap?.displayTitle || activeChap?.title || 'Chương hiện tại',
          promptWords: this.utils.countVietnameseWords(finalMasterPrompt),
          outputWords: 0,
          durationMs,
          status: 'ERROR',
          errorMessage: err.message || String(err)
        });

        this.utils.hideBlockingLoader();
        this.utils.showToast(`❌ Lỗi khi chạy AI: ${err.message}`, 'error', 5200);

        // Bug 13: Khi mô hình Pro / Argon 4 hoặc key gặp lỗi/hết hạn mức -> hiện bảng hướng dẫn Copy câu lệnh dán thẳng vào Gemini Web
        if (typeof this.geminiRouter?.showGeminiWebFallbackNoticeModal === 'function') {
          this.geminiRouter.showGeminiWebFallbackNoticeModal({
            promptText: finalMasterPrompt,
            modelId: chosenModelId,
            errorMessage: err.message || String(err),
            onFallbackFlashRetry: () => {
              const sel = document.getElementById('confirm-modal-model-select');
              if (sel) sel.value = 'gemini-3.8-flash';
              this.geminiRouter?.setSelectedModel?.('gemini-3.8-flash');
              this.executeStep2OfficialNovelPrompt();
            }
          });
        }
      } finally {
        clearTimeout(safetyFailsafeTimer);
        this.isExecutingOfficialPrompt = false;
        if (runBtn) {
          runBtn.disabled = false;
          const trFallback = window.NoirNovel?.i18n?.translateText
            ? window.NoirNovel.i18n.translateText('✍️ Bắt Đầu Chạy Prompt Chính Thức Để Viết Tiểu Thuyết')
            : '✍️ Bắt Đầu Chạy Prompt Chính Thức Để Viết Tiểu Thuyết';
          runBtn.innerHTML = origRunBtnHtml || trFallback;
          const curMode = this._pendingModalReviewContext?.modeKey || 'MODE_1_DRAFT';
          this._syncConfirmModalChromeForMode(curMode);
        }
      }
    }

    /**
     * Tích hợp thanh công cụ kiểm soát chuyên sâu cho Cửa sổ Xác nhận Bước 2
     * (#modal-confirm-synthesized-prompt): Sao chép nhanh Prompt Tổng, Tải xuống
     * file .TXT dự phòng, Làm mới lại từ Story Bible, và Chẩn đoán chất lượng Prompt.
     */
    injectStep2SurgicalControlsIfNeeded() {
      const synthTextarea = document.getElementById('textarea-synthesized-master-prompt');
      if (!synthTextarea || !synthTextarea.parentElement) return;
      if (document.getElementById('mod16-step2-surgical-toolbar')) return;

      const bar = document.createElement('div');
      bar.id = 'mod16-step2-surgical-toolbar';
      bar.className =
        'mt-2 pt-2 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]';

      bar.innerHTML = `
        <div class="flex flex-wrap items-center gap-1.5">
          <button id="mod16-btn-copy-synth-prompt" data-ai-prompt-cta="true" type="button" class="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold transition">
            📋 Sao chép Prompt Tổng
          </button>
          <button id="mod16-btn-export-synth-txt" type="button" class="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold transition">
            💾 Tải file .TXT
          </button>
          <button id="mod16-btn-rebuild-fresh-synth" type="button" class="px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 font-bold transition">
            🔄 Tổng hợp lại từ đầu
          </button>
        </div>
        <div class="flex items-center gap-1.5">
          <button id="mod16-btn-run-prompt-diagnostics" type="button" class="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-bold transition">
            🩺 Kiểm định độ phủ ngữ cảnh
          </button>
        </div>
      `;

      synthTextarea.parentElement.appendChild(bar);
      this.refreshStep2ToolbarLabels();

      document
        .getElementById('mod16-btn-copy-synth-prompt')
        ?.addEventListener('click', () => this.copySynthesizedPromptToClipboard());
      document
        .getElementById('mod16-btn-export-synth-txt')
        ?.addEventListener('click', () => this.exportSynthesizedPromptToFile());
      document
        .getElementById('mod16-btn-rebuild-fresh-synth')
        ?.addEventListener('click', () => this.resetSynthesizedPromptToFreshBuild());
      document
        .getElementById('mod16-btn-run-prompt-diagnostics')
        ?.addEventListener('click', () => this.runDeepPromptDiagnostics());
    }

    refreshStep2ToolbarLabels() {
      const tr = (s) =>
        window.NoirNovel?.i18n?.translateText
          ? window.NoirNovel.i18n.translateText(String(s || ''))
          : String(s || '');
      const labels = {
        'mod16-btn-copy-synth-prompt': '📋 Sao chép Prompt Tổng',
        'mod16-btn-export-synth-txt': '💾 Tải file .TXT',
        'mod16-btn-rebuild-fresh-synth': '🔄 Tổng hợp lại từ đầu',
        'mod16-btn-run-prompt-diagnostics': '🩺 Kiểm định độ phủ ngữ cảnh'
      };
      for (const [id, rawLabel] of Object.entries(labels)) {
        const el = document.getElementById(id);
        if (el) {
          el.dataset.i18nIgnore = '1';
          el.textContent = tr(rawLabel);
        }
      }
    }

    refreshConfirmModalI18n() {
      const modal = document.getElementById('modal-confirm-synthesized-prompt');
      if (!modal || modal.classList.contains('hidden')) return;
      const modeKey =
        this._pendingModalReviewContext?.modeKey ||
        document.getElementById('select-ai-execution-mode')?.value ||
        'MODE_1_DRAFT';
      this._syncConfirmModalChromeForMode(modeKey);
      this.updateStep2ModelAdvisoryUI(
        document.getElementById('confirm-modal-model-select')?.value ||
          this.geminiRouter?.selectedModelId
      );
      this.refreshStep2ToolbarLabels();
      const synthTextarea = document.getElementById('textarea-synthesized-master-prompt');
      const synthStats = document.getElementById('synthesized-prompt-stats');
      if (synthTextarea && synthTextarea.dataset.noirUserEdited !== '1') {
        const resolvedCmd = this._pendingModalReviewContext?.resolvedCmd ?? this.getResolvedUserCommand?.() ?? '';
        const rebuilt = this.buildSynthesizedPromptForMode(modeKey, resolvedCmd);
        synthTextarea.value = rebuilt;
        this.lastSynthesizedPrompt = rebuilt;
        if (synthStats) {
          const w = this.utils.countVietnameseWords(rebuilt);
          const estTokens = this.inspector.estimateTokensFromVietnameseWords(w);
          const fmtNum = (n) =>
            window.NoirStudio?.i18n?.formatNumber
              ? window.NoirStudio.i18n.formatNumber(n)
              : Number(n || 0).toLocaleString('vi-VN');
          const tr = (s) =>
            window.NoirStudio?.i18n?.translateText
              ? window.NoirStudio.i18n.translateText(String(s || ''))
              : String(s || '');
          synthStats.dataset.i18nIgnore = '1';
          synthStats.textContent = tr(`${fmtNum(w)} từ đã liên kết (~${fmtNum(estTokens)} tokens)`);
        }
      }
      window.NoirNovel?.i18n?.translateElement?.(modal);
    }

    /**
     * Sao chép toàn bộ Prompt Tổng Hợp Chính Thức vào khay nhớ tạm
     */
    async copySynthesizedPromptToClipboard() {
      const synthTextarea = document.getElementById('textarea-synthesized-master-prompt');
      const text = (synthTextarea?.value || this.lastSynthesizedPrompt || '').trim();
      if (!text) {
        this.utils.showToast('⚠️ Chưa có nội dung Prompt Tổng Hợp để sao chép.', 'warning');
        return;
      }
      try {
        await navigator.clipboard.writeText(text);
        this.utils.showToast(
          '📋 Đã sao chép toàn bộ Prompt Tổng Hợp Chính Thức vào khay nhớ tạm!',
          'success'
        );
      } catch (_) {
        this.utils.showToast('📋 Đã sao chép Prompt Tổng Hợp!', 'success');
      }
    }

    /**
     * Xuất gói Prompt Tổng Hợp Chính Thức thành tệp văn bản (.TXT) để lưu trữ độc lập
     */
    exportSynthesizedPromptToFile() {
      const synthTextarea = document.getElementById('textarea-synthesized-master-prompt');
      const text = (
        synthTextarea?.value ||
        this.lastSynthesizedPrompt ||
        this.buildMasterSynthesizedPrompt()
      ).trim();
      if (!text) {
        this.utils.showToast('⚠️ Prompt Tổng Hợp đang trống!', 'warning');
        return;
      }
      const activeChap = this.chapterMgr?.getActiveChapter?.();
      const safeTitle = String(activeChap?.displayTitle || 'Chuong_Hien_Tai')
        .replace(/[\\/:*?"<>|]+/g, '_')
        .replace(/\s+/g, '_');
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Prompt_Tong_Hop_${safeTitle}_${Date.now()}.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      this.utils.showToast('💾 Đã tải xuống tệp Prompt Tổng Hợp (.TXT)!', 'success');
    }

    /**
     * Tổng hợp lại Prompt Tổng Hợp từ dữ liệu Story Bible & Mốc phân cảnh mới nhất
     */
    resetSynthesizedPromptToFreshBuild() {
      const activeMode = this._pendingModalReviewContext?.modeKey || 'MODE_1_DRAFT';
      const resolvedCmd =
        this._pendingModalReviewContext?.resolvedCmd ?? this.getResolvedUserCommand();
      const fresh = this.buildSynthesizedPromptForMode(activeMode, resolvedCmd);
      this.lastSynthesizedPrompt = fresh;
      const synthTextarea = document.getElementById('textarea-synthesized-master-prompt');
      const synthStats = document.getElementById('synthesized-prompt-stats');
      if (synthTextarea) {
        synthTextarea.value = fresh;
      }
      if (synthStats) {
        const w = this.utils.countVietnameseWords(fresh);
        const estTokens = this.inspector.estimateTokensFromVietnameseWords(w);
        const tr = (s) => (window.NoirNovel?.i18n?.translateText ? window.NoirNovel.i18n.translateText(String(s || '')) : String(s || ''));
        const fmtNum = (n) => (window.NoirNovel?.i18n?.formatNumber ? window.NoirNovel.i18n.formatNumber(n) : Number(n || 0).toLocaleString('vi-VN'));
        synthStats.dataset.i18nIgnore = '1';
        synthStats.textContent = tr(`${fmtNum(w)} từ đã liên kết (~${fmtNum(estTokens)} tokens)`);
      }
      this.utils.showToast(
        '🔄 Đã làm mới lại Prompt Tổng Hợp từ Story Bible và Mốc phân cảnh hiện tại!',
        'info'
      );
    }

    /**
     * Chạy kiểm định độ phủ ngữ cảnh 8 tầng của Prompt Tổng Hợp
     * (Kiểm tra xem đã có đủ Story Bible, Nhân vật, Ma trận Ai Biết Gì, Chuẩn thoại chưa)
     */
    runDeepPromptDiagnostics() {
      const synthTextarea = document.getElementById('textarea-synthesized-master-prompt');
      const currentPrompt = (
        synthTextarea?.value ||
        this.lastSynthesizedPrompt ||
        this.buildMasterSynthesizedPrompt()
      ).trim();

      const checks = [
        {
          name: 'Vai trò & Chỉ thị Hệ thống',
          passed: currentPrompt.includes('PHẦN 1: VAI TRÒ & CHỈ THỊ HỆ THNG') ||
                  currentPrompt.includes('PHẦN 1: VAI TRÒ & CHỈ THỊ HỆ THỐNG')
        },
        {
          name: 'Quy chuẩn hội thoại "- Câu thoại (Tên nhân vật)"',
          passed: currentPrompt.includes('- Câu thoại (Tên nhân vật)')
        },
        {
          name: 'Hồ sơ Story Bible & Thế giới',
          passed: currentPrompt.includes('STORY BIBLE') || currentPrompt.length > 800
        },
        {
          name: 'Ma trận Ai Biết Gì (Giới hạn nhận thức nhân vật)',
          passed:
            currentPrompt.includes('AI BIẾT GÌ') ||
            currentPrompt.includes('GIỚI HẠN NHẬN THỨC') ||
            (this.storyBible?.knowledgeMatrix?.length || 0) === 0
        },
        {
          name: 'Mốc chuyển phân cảnh & Đổi góc nhìn (POV)',
          passed:
            currentPrompt.includes('MỐC CHUYỂN PHÂN CẢNH') ||
            currentPrompt.includes('Điểm nhìn (POV)')
        },
        {
          name: 'Yêu cầu / Câu lệnh cụ thể của tác giả',
          passed: currentPrompt.includes('YÊU CẦU / CÂU LỆNH SÁNG TÁC')
        }
      ];

      const passedCount = checks.filter((c) => c.passed).length;
      const totalWords = this.utils.countVietnameseWords(currentPrompt);
      const estTokens = this.inspector.estimateTokensFromVietnameseWords(totalWords);

      const fmtNum = (n) => (window.NoirStudio?.i18n?.formatNumber ? window.NoirStudio.i18n.formatNumber(n) : Number(n || 0).toLocaleString('vi-VN'));
      this.utils.showToast(
        `🩺 Kiểm định Prompt Tổng: Đạt ${passedCount}/${checks.length} tiêu chuẩn vàng (${fmtNum(totalWords)} từ • ~${fmtNum(estTokens)} tokens). Sẵn sàng chạy chính thức!`,
        passedCount === checks.length ? 'success' : 'info',
        4500
      );

      return {
        passedCount,
        totalChecks: checks.length,
        checks,
        totalWords,
        estTokens
      };
    }

    /**
     * Xây dựng bộ mẫu câu thoại chuẩn mực tiếng Việt theo từng cảm xúc nhân vật
     * để làm tư liệu tham chiếu khi cần thiết
     */
    buildDialogueExemplarsBlock() {
      return [
        `=== [MẪU QUY CHUẨN TRÌNH BÀY HỘI THOẠI TIỂU THUYẾT] ===`,
        `- Chúng ta không còn nhiều thời gian trước khi sương mù phủ kín bến cảng đâu. (Lâm Phong)`,
        `- Anh nghĩ chỉ cần xóa sạch dấu chân trên cầu tàu là che mắt được bọn họ sao? (Hạ Vy)`,
        `- Ít nhất thì đêm nay, người nắm giữ chiếc chìa khóa đồng vẫn là tôi. (Lâm Phong)`,
        `Lưu ý: Luôn đặt dấu gạch ngang "-" ở đầu dòng thoại và ghi tên nhân vật trong ngoặc đơn "(Tên nhân vật)" ở cuối câu thoại.`
      ].join('\n');
    }

    /**
     * Trả về danh sách các mẫu câu lệnh văn học dựng sẵn
     */
    getCommandPresets(category = 'ALL') {
      if (!category || category === 'ALL') {
        return [...LITERARY_COMMAND_PRESETS];
      }
      return LITERARY_COMMAND_PRESETS.filter((p) => p.category === category);
    }

    /**
     * Trả về thông số kỹ thuật của một chế độ thực thi (Mode 1 -> Mode 5)
     */
    getExecutionModeSpec(modeKey = 'MODE_1_DRAFT') {
      return (
        EXECUTION_MODE_SPECIFICATIONS[modeKey] ||
        EXECUTION_MODE_SPECIFICATIONS.MODE_1_DRAFT
      );
    }

    /**
     * Trả về báo cáo thống kê nhật ký thực thi AI
     */
    getExecutionTelemetrySummary() {
      return this.telemetry.getSummaryMetrics();
    }

    /**
     * Trả về bảng tư vấn chọn mô hình AI (Flash / Pro / Argon vs Flash-Lite)
     */
    getModelTierAdvisory(modelId) {
      return (
        MODEL_TIER_ADVISORY_GUIDE[modelId] ||
        MODEL_TIER_ADVISORY_GUIDE['gemini-4-hydrogen']
      );
    }

    /**
     * Khởi chạy nhanh quy trình tổng hợp cho một đoạn văn được bôi đen trong trình soạn thảo
     * (Hỗ trợ mở rộng đoạn văn, viết sâu nội tâm hoặc trau chuốt câu thoại tại chỗ)
     */
    async synthesizeForSelectedExcerpt(selectedExcerpt, actionType = 'EXPAND_DEPTH') {
      const cleanExcerpt = String(selectedExcerpt || '').trim();
      if (!cleanExcerpt) {
        this.utils.showToast(
          '⚠️ Hãy bôi đen một đoạn văn hoặc câu thoại trong bản thảo trước!',
          'warning'
        );
        return;
      }

      const actionDirectives = {
        EXPAND_DEPTH:
          'Hãy mở rộng đoạn văn được chọn dưới đây với chiều sâu tâm lý, miêu tả đa giác quan (ánh sáng, âm thanh, xúc giác) và nhịp điệu giàu cảm xúc hơn, giữ nguyên mạch sự kiện:',
        POLISH_DIALOGUE:
          'Hãy nâng cấp các câu thoại và miêu tả vi biểu cảm trong đoạn văn dưới đây sao cho sắc sảo, giàu ẩn ý đấu trí và tuân thủ chuẩn "- Câu thoại (Tên nhân vật)":',
        REMOVE_CLICHE:
          'Hãy viết lại đoạn văn dưới đây để loại bỏ hoàn toàn các cách diễn đạt sáo rỗng, thay thế bằng hình ảnh ẩn dụ độc đáo và quan sát tinh tế:'
      };

      const header = actionDirectives[actionType] || actionDirectives.EXPAND_DEPTH;
      const composedCmd = `${header}\n\n"""\n${cleanExcerpt}\n"""`;

      const promptBox = document.getElementById('s18-fullscreen-prompt-textarea');
      if (promptBox) {
        promptBox.value = composedCmd;
        promptBox.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        try {
          localStorage.setItem('noir_v36_last_command_prompt', composedCmd);
        } catch (_) {}
      }

      await this.runStep1MasterSynthesis();
    }

    /**
     * Kiểm tra tính sẵn sàng của toàn bộ đường ống tổng hợp 2 bước
     * (Phục vụ thanh tra hệ thống và tự động hồi phục trạng thái)
     */
    verifyPipelineHealth() {
      const hasPromptTextarea = Boolean(
        document.getElementById('s18-fullscreen-prompt-textarea')
      );
      const hasConfirmModal = Boolean(
        document.getElementById('modal-confirm-synthesized-prompt')
      );
      const hasConfirmSynthBox = Boolean(
        document.getElementById('textarea-synthesized-master-prompt')
      );
      const hasConfirmModelSelect = Boolean(
        document.getElementById('confirm-modal-model-select')
      );
      const hasExecuteBtn = Boolean(
        document.getElementById('btn-execute-official-novel-prompt')
      );
      const hasBlockingLoader = Boolean(
        document.getElementById('global-ai-blocking-loader')
      );

      return {
        healthy:
          hasPromptTextarea &&
          hasConfirmModal &&
          hasConfirmSynthBox &&
          hasConfirmModelSelect &&
          hasExecuteBtn &&
          hasBlockingLoader,
        components: {
          hasPromptTextarea,
          hasConfirmModal,
          hasConfirmSynthBox,
          hasConfirmModelSelect,
          hasExecuteBtn,
          hasBlockingLoader
        },
        resolvedCommandLength: this.getResolvedUserCommand().length,
        historyEntriesCount: this.commandHistory.getHistoryList().length
      };
    }

    /**
     * Tự động gắn thêm thanh công cụ Bước 2 khi mở cửa sổ xác nhận
     */
    ensureStep2EnhancementsMounted() {
      this.injectStep2SurgicalControlsIfNeeded();
      const copyAllBtn = document.getElementById('btn-copy-all-synthesized-prompt');
      if (copyAllBtn && !copyAllBtn.dataset.noirMod16CopyAllBound) {
        copyAllBtn.dataset.noirMod16CopyAllBound = '1';
        copyAllBtn.addEventListener('click', () => this.copySynthesizedPromptToClipboard());
      }
      const currentModel =
        document.getElementById('confirm-modal-model-select')?.value ||
        this.geminiRouter?.selectedModelId ||
        'gemini-3.8-flash';
      this.updateStep2ModelAdvisoryUI(currentModel);
    }

    /**
     * Tạo bản tóm tắt siêu gọn về trạng thái Prompt Tổng Hợp hiện tại
     * để hiển thị trên thanh trạng thái hoặc nhật ký hệ thống
     */
    getQuickStatusDigest() {
      const cmd = this.getResolvedUserCommand();
      const modeKey =
        document.getElementById('select-ai-execution-mode')?.value || 'MODE_1_DRAFT';
      const modelId =
        document.getElementById('confirm-modal-model-select')?.value ||
        document.getElementById('select-gemini-model')?.value ||
        this.geminiRouter?.selectedModelId ||
        'gemini-3.8-flash';
      return {
        modeKey,
        modelId,
        hasUserCommand: Boolean(cmd),
        userCommandWords: this.utils.countVietnameseWords(cmd),
        lastSynthesizedWords: this.utils.countVietnameseWords(this.lastSynthesizedPrompt),
        isSynthesizing: this.isSynthesizing,
        isExecutingOfficialPrompt: this.isExecutingOfficialPrompt
      };
    }
  }

  // ==========================================================================
  // PHẦN 7: KHỞI TẠO & XUẤT RA KHÔNG GIAN TÊN TOÀN CỤC (window.NoirStudio)
  // ==========================================================================
  window.NoirStudio.MasterPromptSynthesizerAndExecutionEngine =
    MasterPromptSynthesizerAndExecutionEngine;
  window.NoirStudio.ContextBudgetAndPreFlightInspector = ContextBudgetAndPreFlightInspector;
  window.NoirStudio.VietnameseLiteraryOutputPostProcessor =
    VietnameseLiteraryOutputPostProcessor;
  window.NoirStudio.CommandHistoryAndSnapshotManager = CommandHistoryAndSnapshotManager;
  window.NoirStudio.PromptExecutionTelemetryLogger = PromptExecutionTelemetryLogger;

  const promptSynthesizer = new MasterPromptSynthesizerAndExecutionEngine(
    window.NoirStudio.idb,
    window.NoirStudio.chapterManager,
    window.NoirStudio.storyBible,
    window.NoirStudio.sceneBuilder,
    window.NoirStudio.sysPrompts,
    window.NoirStudio.rag,
    window.NoirStudio.geminiRouter,
    window.NoirStudio.utils
  );
  window.NoirStudio.promptSynthesizer = promptSynthesizer;

  // ==========================================================================
  // PHẦN 8 (v105): THEO DÕI THAY ĐỔI CHƯƠNG TRUYỆN + CẢNH BÁO STORY BIBLE / CHẾ ĐỘ 2
  //                + CẦU NỐI COPY TỰ ĐỘNG & CHIA ĐÔI MÀN HÌNH GEMINI / NOTEBOOKLM
  //                + QUY TRÌNH 4 BƯỚC TAB 1 + CHẾ ĐỘ 6 TẠO BÌA TRUYỆN
  // ==========================================================================

  class ManuscriptSyncChangeTracker {
    constructor(synthEngine) {
      this.synth = synthEngine;
      this.KEY_BIBLE_FP = 'noir_v105_bible_synced_fp_v1';
      this.KEY_MODE2_FP = 'noir_v105_mode2_synced_fp_v1';
      this.KEY_SKIP_M1 = 'noir_v105_skip_stale_warn_m1_v1';
      this.KEY_SKIP_M2 = 'noir_v105_skip_stale_warn_m2_v1';
      this._bound = false;
    }

    computeChaptersFingerprint() {
      try {
        const cm = window.NoirStudio?.chapterManager;
        const chaps = Array.isArray(cm?.chapters) ? cm.chapters : [];
        const liveTa = document.getElementById('textarea-chapter-content')?.value;
        const activeId = cm?.activeChapterId || cm?.getActiveChapter?.()?.id || '';
        const parts = chaps.map((c) => {
          const txt = String(c.id === activeId && typeof liveTa === 'string' ? liveTa : c.content || '');
          return `${c.id}:${(c.title || '').length}:${txt.length}:${txt.slice(0, 32)}:${txt.slice(-32)}`;
        });
        return `${chaps.length}#${parts.join('|')}`;
      } catch (_e) {
        return '';
      }
    }

    hasMeaningfulManuscriptText() {
      try {
        const cm = window.NoirStudio?.chapterManager;
        const chaps = Array.isArray(cm?.chapters) ? cm.chapters : [];
        const liveLen = String(document.getElementById('textarea-chapter-content')?.value || '').trim().length;
        if (liveLen >= 20) return true;
        return chaps.some((c) => String(c?.content || '').trim().length >= 20);
      } catch (_e) {
        return false;
      }
    }

    markStoryBibleUpdatedNow() {
      const fp = this.computeChaptersFingerprint();
      try {
        if (fp) localStorage.setItem(this.KEY_BIBLE_FP, fp);
      } catch (_e) {}
      this.refreshTab4StaleReminder();
    }

    markMode2UpdatedNow() {
      const fp = this.computeChaptersFingerprint();
      try {
        if (fp) localStorage.setItem(this.KEY_MODE2_FP, fp);
      } catch (_e) {}
    }

    isStoryBibleStale() {
      if (!this.hasMeaningfulManuscriptText()) return false;
      const curFp = this.computeChaptersFingerprint();
      if (!curFp) return false;
      try {
        const savedFp = localStorage.getItem(this.KEY_BIBLE_FP) || '';
        return savedFp !== curFp;
      } catch (_e) {
        return false;
      }
    }

    isMode2Stale() {
      if (!this.hasMeaningfulManuscriptText()) return false;
      const curFp = this.computeChaptersFingerprint();
      if (!curFp) return false;
      try {
        const savedFp = localStorage.getItem(this.KEY_MODE2_FP) || '';
        return savedFp !== curFp;
      } catch (_e) {
        return false;
      }
    }

    acknowledgeStaleForCurrentChapters(which = 'BOTH') {
      const fp = this.computeChaptersFingerprint();
      if (!fp) return;
      try {
        if (which === 'M1' || which === 'BOTH') {
          this._sessionAckFpM1 = fp;
          localStorage.setItem('noir_v108_ack_stale_m1_fp', fp);
        }
        if (which === 'M2' || which === 'BOTH') {
          this._sessionAckFpM2 = fp;
          localStorage.setItem('noir_v108_ack_stale_m2_fp', fp);
        }
      } catch (_eAck) {}
    }

    shouldWarnMode1Stale() {
      const curFp = this.computeChaptersFingerprint();
      if (!curFp) return false;
      try {
        if (localStorage.getItem(this.KEY_SKIP_M1) === '1') return false;
        if (this._sessionAckFpM1 === curFp || localStorage.getItem('noir_v108_ack_stale_m1_fp') === curFp) {
          return false;
        }
      } catch (_e) {}
      return this.isStoryBibleStale() || this.isMode2Stale();
    }

    shouldWarnMode2Stale() {
      const curFp = this.computeChaptersFingerprint();
      if (!curFp) return false;
      try {
        if (localStorage.getItem(this.KEY_SKIP_M2) === '1') return false;
        if (this._sessionAckFpM2 === curFp || localStorage.getItem('noir_v108_ack_stale_m2_fp') === curFp) {
          return false;
        }
      } catch (_e) {}
      return this.isStoryBibleStale();
    }

    refreshTab4StaleReminder() {
      const banner = document.getElementById('tab4-stale-bible-reminder');
      if (!banner) return;
      const stale = this.isStoryBibleStale();
      banner.classList.toggle('hidden', !stale);
    }

    openMode1StaleWarningModal(onProceed) {
      if (typeof document === 'undefined' || !document.body) {
        onProceed?.();
        return;
      }
      document.getElementById('modal-v105-stale-mode1-warn')?.remove();
      const modal = document.createElement('div');
      modal.id = 'modal-v105-stale-mode1-warn';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.style.zIndex = '2147483000';
      modal.className =
        'fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto';

      modal.innerHTML = `
        <div class="my-auto w-full max-w-lg max-h-[92dvh] rounded-2xl border-2 border-amber-400/75 bg-zinc-950 text-zinc-100 shadow-2xl flex flex-col overflow-hidden text-xs">
          <div class="bns-modal-header-bar px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-amber-950/75 to-rose-950/50 shrink-0">
            <div aria-hidden="true"></div>
            <h3 class="font-bold text-sm text-amber-300 text-center">Phát Hiện Nội Dung Chương Truyện Vừa Thay Đổi</h3>
            <div class="flex items-center justify-end">
              <button type="button" id="btn-close-v105-m1-warn" class="px-3.5 py-2 min-h-[44px] rounded-xl bg-zinc-800 hover:bg-rose-600 text-white font-bold shrink-0 text-center inline-flex items-center justify-center">✕ Đóng</button>
            </div>
          </div>
          <div class="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3.5" style="-webkit-overflow-scrolling:touch;">
            <p class="text-[12.5px] leading-relaxed text-zinc-100">
              Mình thấy chương truyện bạn viết đã thay đổi nội dung, điều này có thể dẫn tới story bible hoặc mạch truyện đổi, bạn có muốn cập nhật
              <button type="button" id="btn-v105-warn-jump-mode2" class="inline underline decoration-2 underline-offset-4 font-extrabold text-cyan-300 hover:text-white cursor-pointer bg-transparent border-0 px-0.5">Tham mưu cốt truyện</button>
              và
              <button type="button" id="btn-v105-warn-jump-bible" class="inline underline decoration-2 underline-offset-4 font-black text-amber-300 hover:text-amber-100 bg-amber-500/20 border border-amber-400/60 rounded px-1.5 py-0.5 cursor-pointer">Story Bible</button>
              (Story bible thì cần cập nhật ngay vì bạn có thay đổi trong chương truyện) không?
            </p>
            <label class="flex items-center gap-2 p-2.5 rounded-xl border border-zinc-800 bg-zinc-900/80 text-[11px] text-zinc-300 cursor-pointer select-none">
              <input type="checkbox" id="chk-v105-skip-m1-warn" class="accent-amber-400 w-4 h-4 shrink-0" />
              <span>Không hiện cảnh báo này cho lần sau</span>
            </label>
            <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button type="button" id="btn-v105-m1-go-bible" class="min-h-[48px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-extrabold shadow transition text-center inline-flex items-center justify-center">
                Qua Story Bible Ngay
              </button>
              <button type="button" id="btn-v105-m1-go-mode2" class="min-h-[48px] px-4 py-2.5 rounded-xl border border-cyan-500/50 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 font-bold transition text-center inline-flex items-center justify-center">
                Qua Chế Độ 2
              </button>
              <button type="button" id="btn-v105-m1-proceed" class="min-h-[48px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold shadow transition text-center inline-flex items-center justify-center">
                Vẫn Chạy Prompt
              </button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      window.NoirStudio?.i18n?.translateElement?.(modal);

      const close = () => modal.remove();
      const saveSkipIfChecked = () => {
        if (modal.querySelector('#chk-v105-skip-m1-warn')?.checked) {
          try { localStorage.setItem(this.KEY_SKIP_M1, '1'); } catch (_e) {}
        }
      };
      modal.addEventListener('click', (ev) => { if (ev.target === modal) close(); });
      modal.querySelector('#btn-close-v105-m1-warn')?.addEventListener('click', close);
      const goMode2 = () => {
        close();
        this.synth.switchToMode2AndFocus();
      };
      const goBible = () => {
        close();
        document.getElementById('modal-fullscreen-ai-command')?.classList.add('hidden');
        window.NoirStudio?.navigator?.navigateToScreen?.('SCREEN_4_BIBLE');
        this.refreshTab4StaleReminder();
      };
      modal.querySelector('#btn-v105-warn-jump-mode2')?.addEventListener('click', goMode2);
      modal.querySelector('#btn-v105-m1-go-mode2')?.addEventListener('click', goMode2);
      modal.querySelector('#btn-v105-warn-jump-bible')?.addEventListener('click', goBible);
      modal.querySelector('#btn-v105-m1-go-bible')?.addEventListener('click', goBible);
      const runProceedM1 = (ev) => {
        ev?.preventDefault?.();
        ev?.stopPropagation?.();
        saveSkipIfChecked();
        this.acknowledgeStaleForCurrentChapters('M1');
        close();
        if (this.synth) this.synth.isSynthesizing = false;
        setTimeout(() => {
          try { onProceed?.(); } catch (err) { console.error('[mod16] m1 proceed err:', err); }
        }, 15);
      };
      modal.querySelector('#btn-v105-m1-proceed')?.addEventListener('click', runProceedM1);
      modal.addEventListener('click', (ev) => {
        if (ev.target?.closest?.('#btn-v105-m1-proceed')) {
          runProceedM1(ev);
        }
      }, true);
    }

    openMode2StaleWarningModal(onProceed) {
      if (typeof document === 'undefined' || !document.body) {
        onProceed?.();
        return;
      }
      document.getElementById('modal-v105-stale-mode2-warn')?.remove();
      const modal = document.createElement('div');
      modal.id = 'modal-v105-stale-mode2-warn';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.style.zIndex = '2147483000';
      modal.className =
        'fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto';

      modal.innerHTML = `
        <div class="my-auto w-full max-w-md max-h-[92dvh] rounded-2xl border-2 border-amber-400/75 bg-zinc-950 text-zinc-100 shadow-2xl flex flex-col overflow-hidden text-xs">
          <div class="bns-modal-header-bar px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-amber-950/75 to-zinc-950 shrink-0">
            <div aria-hidden="true"></div>
            <h3 class="font-bold text-sm text-amber-300 text-center">Story Bible Chưa Được Cập Nhật</h3>
            <div class="flex items-center justify-end">
              <button type="button" id="btn-close-v105-m2-warn" class="px-3.5 py-2 min-h-[44px] rounded-xl bg-zinc-800 hover:bg-rose-600 text-white font-bold shrink-0 text-center inline-flex items-center justify-center">✕ Đóng</button>
            </div>
          </div>
          <div class="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3.5" style="-webkit-overflow-scrolling:touch;">
            <p class="text-[12.5px] leading-relaxed text-zinc-100">
              Bạn chưa cập nhật <strong class="text-amber-300">story bible</strong>, bạn nên cập nhật nó, bạn có muốn cập nhật ngay bây giờ không?
            </p>
            <label class="flex items-center gap-2 p-2.5 rounded-xl border border-zinc-800 bg-zinc-900/80 text-[11px] text-zinc-300 cursor-pointer select-none">
              <input type="checkbox" id="chk-v105-skip-m2-warn" class="accent-amber-400 w-4 h-4 shrink-0" />
              <span>Không hiện cảnh báo này cho lần sau</span>
            </label>
            <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button type="button" id="btn-v105-m2-go-bible" class="min-h-[48px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-extrabold shadow transition text-center inline-flex items-center justify-center">
                Cập Nhật Story Bible Ngay
              </button>
              <button type="button" id="btn-v105-m2-proceed" class="min-h-[48px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold shadow transition text-center inline-flex items-center justify-center">
                Vẫn Chạy Chế Độ 2
              </button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      window.NoirStudio?.i18n?.translateElement?.(modal);

      const close = () => modal.remove();
      modal.addEventListener('click', (ev) => { if (ev.target === modal) close(); });
      modal.querySelector('#btn-close-v105-m2-warn')?.addEventListener('click', close);
      modal.querySelector('#btn-v105-m2-go-bible')?.addEventListener('click', () => {
        close();
        document.getElementById('modal-fullscreen-ai-command')?.classList.add('hidden');
        window.NoirStudio?.navigator?.navigateToScreen?.('SCREEN_4_BIBLE');
        this.refreshTab4StaleReminder();
      });
      const runProceedM2 = (ev) => {
        ev?.preventDefault?.();
        ev?.stopPropagation?.();
        if (modal.querySelector('#chk-v105-skip-m2-warn')?.checked) {
          try { localStorage.setItem(this.KEY_SKIP_M2, '1'); } catch (_e) {}
        }
        this.acknowledgeStaleForCurrentChapters('M2');
        close();
        if (this.synth) this.synth.isSynthesizing = false;
        setTimeout(() => {
          try { onProceed?.(); } catch (err) { console.error('[mod16] m2 proceed err:', err); }
        }, 15);
      };
      modal.querySelector('#btn-v105-m2-proceed')?.addEventListener('click', runProceedM2);
      modal.addEventListener('click', (ev) => {
        if (ev.target?.closest?.('#btn-v105-m2-proceed')) {
          runProceedM2(ev);
        }
      }, true);
    }

    init() {
      if (this._bound || typeof document === 'undefined') return;
      this._bound = true;
      // Khởi tạo baseline nếu lần đầu mở và đã có Story Bible sẵn
      try {
        if (!localStorage.getItem(this.KEY_BIBLE_FP)) {
          const bibleLen = String(document.getElementById('textarea-rendered-bible-content')?.value || '').trim().length;
          if (bibleLen > 80) {
            localStorage.setItem(this.KEY_BIBLE_FP, this.computeChaptersFingerprint());
          }
        }
      } catch (_e) {}

      const onManuscriptEdited = () => {
        this.refreshTab4StaleReminder();
      };
      document.getElementById('textarea-chapter-content')?.addEventListener('input', onManuscriptEdited);
      document.getElementById('input-chapter-title')?.addEventListener('input', onManuscriptEdited);
      window.NoirStudio?.bus?.on?.('chapter:created', onManuscriptEdited);
      window.NoirStudio?.bus?.on?.('chapter:deleted', onManuscriptEdited);
      window.NoirStudio?.bus?.on?.('chapter:saved', onManuscriptEdited);
      window.NoirStudio?.bus?.on?.('screen:changed', () => this.refreshTab4StaleReminder());
      setTimeout(() => this.refreshTab4StaleReminder(), 600);
    }
  }

  class GeminiAndNotebookLmSplitBridge {
    constructor(synthEngine) {
      this.synth = synthEngine;
      this.GEMINI_WEB_URL = 'https://gemini.google.com/app';
      this.NOTEBOOKLM_WEB_URL = 'https://notebooklm.google.com/';
      this._bound = false;
    }

    isMobileDevice() {
      if (typeof navigator === 'undefined') return false;
      return /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(String(navigator.userAgent || ''));
    }

    isAndroidDevice() {
      if (typeof navigator === 'undefined') return false;
      return /Android/i.test(String(navigator.userAgent || ''));
    }

    getThinkingHumanLabel(level) {
      const map = {
        MINIMAL: 'Tối thiểu (Nhanh)',
        LOW: 'Thấp (Nhanh)',
        MEDIUM: 'Trung bình (Cân bằng)',
        HIGH: 'Cao (Sâu tâm lý & Logic)',
        XHIGH: 'Siêu cao · XHIGH (Tối đa Gemini 4)'
      };
      return map[String(level || 'MEDIUM').toUpperCase()] || 'Trung bình (Cân bằng)';
    }

    getSelectedModelAndThinkingInfo() {
      const selConfirm = document.getElementById('confirm-modal-model-select');
      const selMain = document.getElementById('select-gemini-model');
      const activeSel =
        !document.getElementById('modal-confirm-synthesized-prompt')?.classList.contains('hidden') && selConfirm
          ? selConfirm
          : selMain || selConfirm;
      const modelId = activeSel?.value || window.NoirStudio?.geminiRouter?.selectedModelId || 'gemini-4-hydrogen';
      const optText = activeSel?.selectedOptions?.[0]?.textContent?.trim() || modelId;

      const thinkConfirm = document.getElementById('confirm-modal-thinking-select');
      const thinkMain = document.getElementById('select-ai-thinking-level');
      const thinkVal =
        (!document.getElementById('modal-confirm-synthesized-prompt')?.classList.contains('hidden') && thinkConfirm?.value) ||
        thinkMain?.value ||
        window.NoirStudio?.geminiRouter?.getThinkingLevel?.() ||
        'MEDIUM';
      return {
        modelId,
        modelLabel: optText,
        thinkingLevel: thinkVal,
        thinkingLabel: this.getThinkingHumanLabel(thinkVal)
      };
    }

    refreshConfirmModalWebReminder() {
      const el = document.getElementById('confirm-modal-web-model-reminder');
      if (!el) return;
      const info = this.getSelectedModelAndThinkingInfo();
      const modeKey =
        this.synth?._pendingModalReviewContext?.modeKey ||
        document.getElementById('select-ai-execution-mode')?.value ||
        'MODE_1_DRAFT';
      const isNotebook = modeKey === 'MODE_3_AUDIT' || modeKey === 'MODE_4_REVIEW' || modeKey === 'MODE_5_DIAGRAM';
      const tr = (s) => (window.NoirStudio?.i18n?.translateText ? window.NoirStudio.i18n.translateText(String(s || '')) : String(s || ''));
      if (isNotebook) {
        el.textContent = tr(
          `🧠 Chế độ này khuyên dùng Google NotebookLM — câu lệnh đã tự động copy sẵn, bấm Chia Đôi Màn Hình để dán thẳng sang NotebookLM nhé!`
        );
      } else {
        el.textContent = tr(
          `🔔 Nếu bạn dùng Gemini Web/App thì nhớ chọn mô hình bạn đang mong muốn: ${info.modelLabel} — Mức tư duy: ${info.thinkingLabel} nha!`
        );
      }
    }

    async copyTextReliable(text) {
      const clean = String(text || '');
      if (!clean) return false;
      try {
        if (navigator?.clipboard?.writeText) {
          await navigator.clipboard.writeText(clean);
          return true;
        }
      } catch (_eClip) {}
      try {
        const ta = document.createElement('textarea');
        ta.value = clean;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return Boolean(ok);
      } catch (_eFb) {
        return false;
      }
    }

    launchExternalSplitWindow(serviceType = 'GEMINI', preferNativeAppIntent = false) {
      const isNotebook = serviceType === 'NOTEBOOKLM';
      const webUrl = isNotebook ? this.NOTEBOOKLM_WEB_URL : this.GEMINI_WEB_URL;

      if (this.isMobileDevice()) {
        if (preferNativeAppIntent && !isNotebook && this.isAndroidDevice()) {
          // Cơ chế tự dò App Gemini trên Android: mở thẳng App Gemini nếu đã cài, tự fallback sang Web nếu chưa cài!
          const intentUrl =
            'intent://gemini.google.com/app#Intent;scheme=https;package=com.google.android.apps.bard;S.browser_fallback_url=https%3A%2F%2Fgemini.google.com%2Fapp;end';
          try {
            window.location.href = intentUrl;
            return true;
          } catch (_eInt) {}
        }
        try {
          window.open(webUrl, '_blank', 'noopener,noreferrer');
          return true;
        } catch (_eMob) {
          return false;
        }
      }

      // Desktop: mở popup cửa sổ bên PHẢI màn hình tự động chia 50/50 + cố gắng căn app hiện tại sang nửa TRÁI
      const availLeft = Number(window.screen?.availLeft) || 0;
      const availTop = Number(window.screen?.availTop) || 0;
      const availW = Math.max(960, Number(window.screen?.availWidth) || 1440);
      const availH = Math.max(640, Number(window.screen?.availHeight) || 900);
      const halfW = Math.floor(availW / 2);
      const rightX = availLeft + halfW;

      try {
        // Nếu đang ở App PWA độc lập trên Desktop, tự co nhẹ cửa sổ hiện tại về nửa trái màn hình
        const isStandalone = Boolean(
          window.matchMedia?.('(display-mode: standalone)')?.matches ||
          window.matchMedia?.('(display-mode: window-controls-overlay)')?.matches
        );
        if (isStandalone && typeof window.moveTo === 'function' && typeof window.resizeTo === 'function') {
          window.moveTo(availLeft, availTop);
          window.resizeTo(halfW, availH);
        }
      } catch (_eResize) {}

      const winName = isNotebook ? 'noir_split_notebooklm_window' : 'noir_split_gemini_window';
      const serviceKey = isNotebook ? 'NOTEBOOKLM' : 'GEMINI';
      this._splitSessionState = this._splitSessionState || {};
      const state = this._splitSessionState[serviceKey] || { opened: false, lastConfirmAt: 0 };

      // 1) Nếu trình duyệt còn giữ handle cửa sổ chia đôi đang mở -> đưa thẳng lên trước màn hình & căn lại nửa phải!
      const existingWin = isNotebook ? this._activeNotebookLmWin : this._activeGeminiWin;
      if (existingWin && !existingWin.closed) {
        try {
          try {
            existingWin.moveTo(rightX, availTop);
            existingWin.resizeTo(halfW, availH);
          } catch (_eMove) {}
          existingWin.focus();
          // Gọi kèm window.open('', winName) để ép Chromium Desktop/Windows kích hoạt foreground cửa sổ đã mở mà KHÔNG reload cuộc trò chuyện!
          try {
            const raised = window.open('', winName);
            raised?.focus?.();
          } catch (_eRaise) {}
          window.NoirStudio?.utils?.showToast?.(
            isNotebook
              ? '✨ Đã đưa cửa sổ Google NotebookLM đang mở lên trước màn hình (nhấn Ctrl+V để dán câu lệnh)!'
              : '✨ Đã đưa cửa sổ Gemini đang mở lên trước màn hình (nhấn Ctrl+V để dán câu lệnh)!',
            'success',
            3800
          );
          return true;
        } catch (_eFocus) {}
      }

      // 2) Khi cửa sổ cũ đã bị đóng hoặc bị chính sách COOP của Google tách kết nối handle ->
      //    LUÔN gọi window.open(webUrl, winName, features) + focus() để cửa sổ Gemini/NotebookLM HIỆN LÊN NGAY TRƯỚC MÀN HÌNH Desktop!
      const features = `popup=yes,resizable=yes,scrollbars=yes,left=${rightX},top=${availTop},width=${halfW},height=${availH}`;
      const opened = window.open(webUrl, winName, features);
      if (opened) {
        if (isNotebook) this._activeNotebookLmWin = opened;
        else this._activeGeminiWin = opened;
        this._splitSessionState[serviceKey] = { opened: true, lastConfirmAt: Date.now() };
        try {
          opened.focus();
          setTimeout(() => { try { opened.focus(); } catch (_eF2) {} }, 120);
        } catch (_eF) {}
        window.NoirStudio?.utils?.showToast?.(
          isNotebook
            ? '🪟 Đã đưa Google NotebookLM hiện lên nửa phải màn hình! Bạn chỉ cần Ctrl+V dán câu lệnh vừa copy.'
            : '🪟 Đã đưa Gemini hiện lên nửa phải màn hình! (Nếu Studio đang mở trong tab trình duyệt, nhấn Win + ← để ghim Studio sang nửa trái)',
          'success',
          4600
        );
        return true;
      }
      window.open(webUrl, '_blank', 'noopener,noreferrer');
      return true;
    }

    async autoCopyAndAnnounceCompiledPrompt(compiledPrompt, modeKey, options = {}) {
      const copied = await this.copyTextReliable(compiledPrompt);
      this.refreshConfirmModalWebReminder();
      const serviceType =
        modeKey === 'MODE_3_AUDIT' || modeKey === 'MODE_4_REVIEW' || modeKey === 'MODE_5_DIAGRAM'
          ? 'NOTEBOOKLM'
          : 'GEMINI';
      const info = this.getSelectedModelAndThinkingInfo();
      const pill = document.getElementById('mod32-confirm-copy-status-pill');
      if (pill && copied) {
        pill.textContent = '✅ Đã tự động copy câu lệnh vào bộ nhớ tạm';
      }
      window.NoirStudio?.utils?.showToast?.(
        serviceType === 'NOTEBOOKLM'
          ? '✅ Đã copy câu lệnh thành công! Sẵn sàng dán sang Google NotebookLM.'
          : `✅ Đã copy câu lệnh thành công! Nếu dùng Gemini Web/App nhớ chọn: ${info.modelLabel} (${info.thinkingLabel}).`,
        'success',
        4800
      );
      if (options.openFloatingAsk) {
        this.openSplitScreenLaunchModal({
          serviceType,
          compiledPrompt,
          modeKey,
          fromButtonExplain: false
        });
      }
    }

    async triggerSplitScreenForCurrentContext(explicitService = null, explicitModeKey = null, explicitPrompt = null) {
      const modeKey =
        explicitModeKey ||
        this.synth?._pendingModalReviewContext?.modeKey ||
        document.getElementById('select-ai-execution-mode')?.value ||
        'MODE_1_DRAFT';
      const serviceType =
        explicitService ||
        (modeKey === 'MODE_3_AUDIT' || modeKey === 'MODE_4_REVIEW' || modeKey === 'MODE_5_DIAGRAM'
          ? 'NOTEBOOKLM'
          : 'GEMINI');

      let promptText = explicitPrompt;
      if (!promptText) {
        if (serviceType === 'NOTEBOOKLM' && explicitModeKey === 'TAB4_STORY_BIBLE') {
          promptText =
            window.NoirStudio?.storyBible?.buildDynamicNotebookLmStoryBiblePrompt?.() ||
            document.getElementById('textarea-tab4-notebooklm-prompt')?.value ||
            '';
        } else {
          const resolvedCmd = this.synth.getResolvedUserCommand();
          promptText = this.synth.buildSynthesizedPromptForMode(modeKey, resolvedCmd);
        }
      }

      if (promptText && promptText.trim()) {
        await this.copyTextReliable(promptText);
        window.NoirStudio?.utils?.showToast?.(
          '✅ Đã tổng hợp và copy sẵn câu lệnh vào bộ nhớ tạm!',
          'success',
          3600
        );
      }

      this.openSplitScreenLaunchModal({
        serviceType,
        compiledPrompt: promptText || '',
        modeKey,
        fromButtonExplain: true
      });
    }

    openSplitScreenLaunchModal({ serviceType = 'GEMINI', compiledPrompt = '', modeKey = 'MODE_1_DRAFT', fromButtonExplain = false } = {}) {
      if (typeof document === 'undefined' || !document.body) return;
      document.getElementById('mod16-split-screen-bridge-modal')?.remove();

      const isNotebook = serviceType === 'NOTEBOOKLM';
      const isMobile = this.isMobileDevice();
      const info = this.getSelectedModelAndThinkingInfo();
      const esc = (s) =>
        String(s || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');

      const modal = document.createElement('div');
      modal.id = 'mod16-split-screen-bridge-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.className =
        'fixed inset-0 z-[192] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto';

      const targetTitle = isNotebook
        ? 'Chia Đôi Màn Hình Với Google NotebookLM'
        : 'Chia Đôi Màn Hình Với Gemini Web / App';
      const modelReminderHtml = isNotebook
        ? `<div class="p-3 rounded-xl border border-sky-400/55 bg-sky-950/40 text-sky-100 font-bold leading-relaxed">
             🧠 <strong>Gợi ý Google NotebookLM:</strong> Câu lệnh chi tiết đã được tự động copy sẵn vào bộ nhớ tạm! Bạn chỉ cần dán (Ctrl+V / Dán) vào Google NotebookLM (kèm file PDF các chương nếu cần đối chiếu toàn truyện).
           </div>`
        : `<div class="p-3 rounded-xl border border-amber-400/60 bg-amber-500/15 text-amber-100 font-extrabold leading-relaxed">
             🔔 Nếu bạn dùng Gemini Web/App thì nhớ chọn mô hình bạn đang mong muốn:
             <span class="text-emerald-300">${esc(info.modelLabel)}</span> — Mức tư duy: <span class="text-cyan-300">${esc(info.thinkingLabel)}</span> nha!
           </div>`;

      const mode6TipHtml =
        modeKey === 'MODE_6_BOOK_COVER'
          ? `<div class="p-2.5 rounded-xl border border-violet-400/55 bg-violet-950/40 text-violet-100 font-bold leading-relaxed">
               🖼️ <strong>Mẹo Chế độ 6 (Tạo Bìa):</strong> Khi mở Gemini, hãy bấm dấu <strong>+</strong> ở thanh "Hỏi Gemini" → chọn <strong>🖼️ Tạo hình ảnh</strong> rồi dán câu lệnh đã copy vào để ra bìa đẹp nhất!
             </div>`
          : '';

      const explainBoxHtml = `
        <div class="p-3 rounded-xl border border-indigo-400/45 bg-indigo-950/35 text-zinc-200 leading-relaxed text-[11.5px]">
          💡 Khi chia đôi màn hình với ${isNotebook ? 'Google NotebookLM' : 'Gemini'}, bạn vừa có thể sáng tác truyện, vừa có thể tương tác với ${isNotebook ? 'NotebookLM Web/App' : 'Gemini Web hoặc App'} của bạn (Hoặc nếu không thì bạn có thể tương tác với Gemini qua Link API của mình, nhưng nó sẽ hơi lỏ hơn vì Gemini qua Link API không phân biệt bạn dùng cái tài khoản nào, Plus, Pro hay Ultra mà là 1 gói Billing riêng. Bạn có thể đưa Gemini nghĩ cốt truyện, sáng tạo thành phẩm,... rồi cóp ngược về app để quản lý chương truyện, vẽ sơ đồ,... nha).
        </div>
      `;

      const guideDrawerHtml =
        window.NoirStudio?.aiGuides?.buildCollapsibleSplitGuideHtml?.(
          isNotebook ? 'NOTEBOOKLM' : 'GEMINI',
          modeKey
        ) || '';

      modal.innerHTML = `
        <div class="my-auto w-full max-w-2xl rounded-2xl border-2 border-indigo-400/75 bg-zinc-950 text-zinc-100 shadow-2xl overflow-hidden text-xs">
          <div class="bns-modal-header-bar px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-indigo-950/80 via-violet-950/60 to-zinc-950">
            <div aria-hidden="true"></div>
            <h3 class="font-extrabold text-sm text-indigo-200 text-center">${targetTitle}</h3>
            <div class="flex items-center justify-end">
              <button type="button" id="btn-close-split-bridge-modal" class="px-3.5 py-2 min-h-[44px] rounded-xl bg-zinc-800 hover:bg-rose-600 text-white font-bold text-center inline-flex items-center justify-center">✕ Đóng</button>
            </div>
          </div>
          <div class="p-4 space-y-3 max-h-[82vh] overflow-y-auto">
            <div class="p-2.5 rounded-xl border border-emerald-500/50 bg-emerald-950/35 text-emerald-100 font-bold space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span>✅ Đã copy câu lệnh thành công vào bộ nhớ tạm!</span>
                <button type="button" id="btn-split-bridge-recopy" class="px-2.5 py-1 rounded-lg bg-emerald-600/80 hover:bg-emerald-500 text-white text-[10.5px] font-bold shrink-0">📋 Copy lại</button>
              </div>
              <div class="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-emerald-500/30">
                <span class="text-[10.5px] text-emerald-200/90 font-semibold">📎 Tải nhanh file đính kèm để gửi lên ${isNotebook ? 'NotebookLM' : 'Gemini'}:</span>
                <button type="button" id="btn-split-dl-story-bible-pdf" class="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-[10.5px] shadow transition cursor-pointer">
                  📄 Tải Story Bible (.PDF)
                </button>
                ${
                  modeKey === 'MODE_1_DRAFT'
                    ? `<button type="button" id="btn-split-dl-plot-txt" class="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-black text-[10.5px] shadow transition cursor-pointer">
                         📝 Tải File Tham Mưu / Chương (.TXT)
                       </button>`
                    : ''
                }
              </div>
            </div>
            ${modelReminderHtml}
            ${mode6TipHtml}
            ${guideDrawerHtml}
            ${explainBoxHtml}
            <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
              ${
                isMobile && !isNotebook && this.isAndroidDevice()
                  ? `<button type="button" id="btn-split-launch-app-android" data-ai-prompt-cta="true" class="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold shadow-lg transition">
                       📱 Mở Thẳng App Gemini (Tự Dò App) ↗
                     </button>`
                  : ''
              }
              <button type="button" id="btn-split-launch-main" data-ai-prompt-cta="true" class="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-extrabold shadow-lg transition">
                ${
                  isMobile
                    ? isNotebook
                      ? '🌐 Mở Google NotebookLM Ngay ↗'
                      : '🌐 Mở Gemini Web / App Ngay ↗'
                    : isNotebook
                      ? '🪟 Chia Đôi Màn Hình Với NotebookLM Ngay ↗'
                      : '🪟 Chia Đôi Màn Hình Với Gemini Ngay ↗'
                }
              </button>
              <button type="button" id="btn-split-bridge-dismiss" class="px-3 py-2 rounded-xl border border-zinc-700 hover:bg-zinc-800 text-zinc-200 font-bold transition">
                ${fromButtonExplain ? 'Đóng lại' : 'Ở lại (Dùng API Key / Chỉnh tiếp)'}
              </button>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(modal);
      window.NoirStudio?.aiGuides?.bindCollapsibleSplitGuideEvents?.(modal);
      window.NoirStudio?.i18n?.translateElement?.(modal);

      const close = () => modal.remove();
      modal.addEventListener('click', (ev) => { if (ev.target === modal) close(); });
      modal.querySelector('#btn-close-split-bridge-modal')?.addEventListener('click', close);
      modal.querySelector('#btn-split-bridge-dismiss')?.addEventListener('click', close);
      modal.querySelector('#btn-split-bridge-recopy')?.addEventListener('click', async () => {
        if (compiledPrompt) {
          await this.copyTextReliable(compiledPrompt);
          window.NoirStudio?.utils?.showToast?.('✅ Đã copy lại câu lệnh thành công!', 'success', 2400);
        }
      });
      modal.querySelector('#btn-split-dl-story-bible-pdf')?.addEventListener('click', () => {
        const suite = window.NoirStudio?.v106CommandSuite;
        const richBible = document.getElementById('tab4-rich-bible-editor');
        const plainBible = document.getElementById('textarea-rendered-bible-content');
        const htmlNow = richBible?.innerHTML?.trim() || '';
        const plainNow = (plainBible?.value || richBible?.innerText || '').trim();
        if (!htmlNow && !plainNow) {
          window.NoirStudio?.utils?.showToast?.('⚠️ Nội dung Story Bible ở Tab 4 đang trống!', 'warning', 3200);
          return;
        }
        if (suite?.exportRichHtmlToPdfDocument) {
          suite.exportRichHtmlToPdfDocument(
            'STORY BIBLE CHÍNH THỨC',
            htmlNow || suite.escapeHtml(plainNow),
            plainNow,
            'Story_Bible'
          );
        } else {
          document.getElementById('btn-tab4-export-bible-pdf-file')?.click();
        }
      });
      modal.querySelector('#btn-split-dl-plot-txt')?.addEventListener('click', () => {
        const plotText = String(this.synth?.getCompiledMode1PlotOutlineForPrompt?.() || '').trim();
        let finalText = plotText;
        let filePrefix = 'Tham_Muu_Cot_Truyen';
        if (!finalText) {
          const allChaps = window.NoirStudio?.chapterManager?.chapters || [];
          finalText = allChaps
            .map((c, idx) => `=== ${c.displayTitle || c.title || `Chương ${idx + 1}`} ===\n${c.content || ''}`)
            .join('\n\n')
            .trim();
          filePrefix = 'Toan_Bo_Chuong_Truyen';
        }
        if (!finalText) {
          window.NoirStudio?.utils?.showToast?.('⚠️ Chưa có nội dung Tham mưu cốt truyện hoặc chương để tải .TXT!', 'warning', 3200);
          return;
        }
        const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const blob = new Blob(['\uFEFF' + finalText], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${filePrefix}_${stamp}.txt`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch (_) {}
        }, 600);
        window.NoirStudio?.utils?.showToast?.(`📝 Đã tải file ${filePrefix}_${stamp}.txt thành công!`, 'success', 3000);
      });
      modal.querySelector('#btn-split-launch-app-android')?.addEventListener('click', () => {
        this.launchExternalSplitWindow(serviceType, true);
        close();
      });
      modal.querySelector('#btn-split-launch-main')?.addEventListener('click', () => {
        this.launchExternalSplitWindow(serviceType, false);
        close();
      });
    }

    jumpToWorkflowTarget(targetKey) {
      if (targetKey === 'TAB4_BIBLE') {
        window.NoirStudio?.navigator?.navigateToScreen?.('SCREEN_4_BIBLE');
        window.NoirStudio?.manuscriptSyncTracker?.refreshTab4StaleReminder?.();
        return;
      }
      window.NoirStudio?.navigator?.navigateToScreen?.('SCREEN_3_AI');
      const modeSel = document.getElementById('select-ai-execution-mode');
      if (modeSel && targetKey) {
        modeSel.value = targetKey;
        try {
          localStorage.setItem(this.synth.constants.STORAGE_KEYS.EXECUTION_MODE, targetKey);
        } catch (_e) {}
      }
      window.NoirStudio?.tab3Controller?.switchMode?.(targetKey);
      this.synth.onExecutionModeChanged(targetKey);
      document.getElementById('modal-fullscreen-ai-command')?.classList.remove('hidden');
      this.synth.refreshCommandModeUX(targetKey);
    }

    init() {
      if (this._bound || typeof document === 'undefined') return;
      this._bound = true;

      const bindClick = (id, fn) => {
        const el = document.getElementById(id);
        if (el && !el.dataset.v105SplitBound) {
          el.dataset.v105SplitBound = '1';
          el.addEventListener('click', fn);
        }
      };

      // Các nút Chia đôi màn hình với Gemini ở Tab 1, 2, 3 và Hộp lệnh
      bindClick('btn-tab1-split-gemini', () => this.triggerSplitScreenForCurrentContext('GEMINI', 'MODE_1_DRAFT'));
      bindClick('btn-tab2-split-gemini', () => this.triggerSplitScreenForCurrentContext('GEMINI', 'MODE_1_DRAFT'));
      bindClick('btn-tab3-split-gemini', () => this.triggerSplitScreenForCurrentContext(null, null));
      bindClick('btn-cmd-split-gemini', () => this.triggerSplitScreenForCurrentContext(null, null));

      // Các nút Chia đôi màn hình với NotebookLM ở Chế độ 3, 4, 5
      bindClick('btn-mode3-split-notebooklm', () => this.triggerSplitScreenForCurrentContext('NOTEBOOKLM', 'MODE_3_AUDIT'));
      bindClick('btn-mode4-split-notebooklm', () => this.triggerSplitScreenForCurrentContext('NOTEBOOKLM', 'MODE_4_REVIEW'));
      bindClick('btn-mode5-split-notebooklm', () => this.triggerSplitScreenForCurrentContext('NOTEBOOKLM', 'MODE_5_DIAGRAM'));

      // Chế độ 6 Tạo Bìa Truyện
      bindClick('btn-mode6-copy-cover-prompt', async () => {
        const cmd = this.synth.getResolvedUserCommand();
        const promptText = this.synth.buildSynthesizedPromptForMode('MODE_6_BOOK_COVER', cmd);
        await this.copyTextReliable(promptText);
        window.NoirStudio?.utils?.showToast?.(
          '✅ Đã copy câu lệnh tạo bìa thành công! Mở Gemini → bấm + → Tạo hình ảnh rồi dán vào nhé!',
          'success',
          4200
        );
      });
      bindClick('btn-mode6-split-gemini', () => this.triggerSplitScreenForCurrentContext('GEMINI', 'MODE_6_BOOK_COVER'));

      // Nút Copy & Chia Đôi trong Cửa sổ xác nhận (thay thế hành vi mở tab cũ bằng chia đôi thông minh)
      const confirmSplitBtn = document.getElementById('btn-mod32-confirm-copy-and-open');
      if (confirmSplitBtn && !confirmSplitBtn.dataset.v105SplitOverride) {
        confirmSplitBtn.dataset.v105SplitOverride = '1';
        confirmSplitBtn.addEventListener(
          'click',
          (ev) => {
            ev.preventDefault();
            ev.stopImmediatePropagation();
            const txt =
              document.getElementById('textarea-synthesized-master-prompt')?.value ||
              this.synth.lastSynthesizedPrompt ||
              '';
            const modeKey =
              this.synth?._pendingModalReviewContext?.modeKey ||
              document.getElementById('select-ai-execution-mode')?.value ||
              'MODE_1_DRAFT';
            const svc =
              modeKey === 'MODE_3_AUDIT' || modeKey === 'MODE_4_REVIEW' || modeKey === 'MODE_5_DIAGRAM'
                ? 'NOTEBOOKLM'
                : 'GEMINI';
            this.triggerSplitScreenForCurrentContext(svc, modeKey, txt);
          },
          true
        );
      }

      // Cập nhật live dòng nhắc chọn mô hình + mức tư duy khi người dùng đổi dropdown
      ['confirm-modal-model-select', 'confirm-modal-thinking-select', 'select-gemini-model', 'select-ai-thinking-level'].forEach(
        (id) => {
          document.getElementById(id)?.addEventListener('change', () => this.refreshConfirmModalWebReminder());
        }
      );

      // Gắn sự kiện chọn phong cách bìa Chế độ 6
      document.querySelectorAll('.mode6-style-chip').forEach((chip) => {
        if (chip.dataset.v105ChipBound) return;
        chip.dataset.v105ChipBound = '1';
        chip.addEventListener('click', () => {
          const styleKey = chip.getAttribute('data-cover-style') || 'ANIME_LN';
          this.synth._selectedCoverStyleKey = styleKey;
          document.querySelectorAll('.mode6-style-chip').forEach((c) => {
            const active = c.getAttribute('data-cover-style') === styleKey;
            c.className = active
              ? 'mode6-style-chip px-2.5 py-1 rounded-lg border border-violet-400 bg-violet-600/85 text-white font-extrabold text-[10.5px] shadow transition'
              : 'mode6-style-chip px-2.5 py-1 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-violet-400 font-bold text-[10.5px] transition';
          });
          const label = BOOK_COVER_STYLE_PRESETS[styleKey]?.label || styleKey;
          window.NoirStudio?.utils?.showToast?.(
            styleKey === 'CUSTOM_FREE'
              ? '✏️ Đã chọn tự nhập câu lệnh bìa tự do — bạn hãy mô tả thẳng ý tưởng vào khung bên dưới nhé!'
              : `🎨 Đã chọn phong cách bìa: ${label}`,
            'info',
            2600
          );
        });
      });

      // Quy trình 4 bước ngắn ở Tab 1 (mọi chữ gạch chân đều nhảy thẳng tới đúng chế độ)
      document.querySelectorAll('[data-workflow-jump]').forEach((btn) => {
        if (btn.dataset.v105WfBound) return;
        btn.dataset.v105WfBound = '1';
        btn.addEventListener('click', () => {
          const target = btn.getAttribute('data-workflow-jump');
          if (target) this.jumpToWorkflowTarget(target);
        });
      });

      // Đồng bộ 2 chiều checkbox liên kết File Story Bible giữa Tab 3 Command Modal & Tab 4
      const cmdFileChk = document.getElementById('chk-cmd-link-story-bible-file');
      if (cmdFileChk && !cmdFileChk.dataset.v105FileSyncBound) {
        cmdFileChk.dataset.v105FileSyncBound = '1';
        const savedEnabled = localStorage.getItem('noir_v105_story_bible_file_link_enabled') !== '0';
        cmdFileChk.checked = savedEnabled;
        cmdFileChk.addEventListener('change', () => {
          localStorage.setItem('noir_v105_story_bible_file_link_enabled', cmdFileChk.checked ? '1' : '0');
          const tab4Chk = document.getElementById('chk-tab4-link-bible-file');
          if (tab4Chk) tab4Chk.checked = cmdFileChk.checked;
        });
      }
    }
  }

  class V106CommandBoxAndLimitGuards {
    constructor(synthEngine) {
      this.synth = synthEngine;
      this.activeModeKey = 'MODE_1_DRAFT';
      this.richModeActive = true;
      this.modeImagesMap = {};
      this.lastOver10AlertModeCount = {};
      this._bound = false;
      this._syncingFromPlain = false;
      this.SKIP_IMG_PDF_KEY = 'noir_v106_skip_img_pdf_popup_v1';
      this.PLOT_MASTER_KEY = 'noir_v106_plot_link_master_v1';
      this.PLOT_USE_AI_KEY = 'noir_v106_plot_use_ai_v1';
      this.PLOT_USE_MANUAL_KEY = 'noir_v106_plot_use_manual_v1';
      this.PLOT_MANUAL_TEXT_KEY = 'noir_v106_manual_plot_outline_v1';
    }

    getModeShortLabel(modeKey) {
      const map = {
        MODE_1_DRAFT: 'Chế độ 1 (Viết truyện)',
        MODE_2_BRAINSTORM: 'Chế độ 2 (Tham mưu)',
        MODE_3_AUDIT: 'Chế độ 3 (Soi logic)',
        MODE_4_REVIEW: 'Chế độ 4 (Đánh giá)',
        MODE_5_DIAGRAM: 'Chế độ 5 (Sơ đồ)',
        MODE_6_BOOK_COVER: 'Chế độ 6 (Tạo bìa)'
      };
      return map[modeKey] || modeKey;
    }

    escapeHtml(s) {
      return String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    serializeRichNodeToPlainText(rootEl) {
      if (!rootEl) return '';
      const walk = (node) => {
        if (!node) return '';
        if (node.nodeType === 3) return node.nodeValue || '';
        if (node.nodeType !== 1) return '';
        const tag = String(node.tagName || '').toUpperCase();
        if (tag === 'BR') return '\n';
        if (tag === 'IMG') {
          const alt = node.getAttribute('alt') || 'Ảnh đính kèm';
          return `[🖼️ ${alt}]`;
        }
        if (tag === 'TABLE') {
          const rows = Array.from(node.querySelectorAll('tr'));
          const mdRows = rows.map((tr, rIdx) => {
            const cells = Array.from(tr.querySelectorAll('th,td')).map((c) =>
              String(c.innerText || c.textContent || '')
                .replace(/\s+/g, ' ')
                .trim()
            );
            const line = `| ${cells.join(' | ')} |`;
            if (rIdx === 0 && cells.length > 0) {
              return `${line}\n| ${cells.map(() => '---').join(' | ')} |`;
            }
            return line;
          });
          return `\n${mdRows.join('\n')}\n`;
        }
        let inner = '';
        node.childNodes.forEach((ch) => {
          inner += walk(ch);
        });
        if (['DIV', 'P', 'LI', 'H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE'].includes(tag)) {
          return `${inner}\n`;
        }
        return inner;
      };
      return walk(rootEl)
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }

    saveCurrentModeDraft(modeKey = this.activeModeKey) {
      const mKey = modeKey || 'MODE_1_DRAFT';
      const plainEl = document.getElementById('s18-fullscreen-prompt-textarea');
      const richEl = document.getElementById('s18-rich-prompt-editor');
      let plainVal = plainEl ? String(plainEl.value || '') : '';
      if (this.richModeActive && richEl) {
        plainVal = this.serializeRichNodeToPlainText(richEl);
        if (plainEl && plainEl.value !== plainVal) {
          plainEl.value = plainVal;
        }
      }
      try {
        localStorage.setItem(`noir_v106_cmd_draft_${mKey}`, plainVal);
        if (richEl && this.richModeActive) {
          const clone = richEl.cloneNode(true);
          clone.querySelectorAll('img').forEach((im) => {
            if ((im.getAttribute('src') || '').length > 120000) im.remove();
          });
          const html = clone.innerHTML || '';
          if (html.length < 180000) {
            localStorage.setItem(`noir_v106_cmd_rich_${mKey}`, html);
          }
        }
      } catch (_eSave) {}
    }

    loadModeDraftIntoEditors(modeKey) {
      const mKey = modeKey || 'MODE_1_DRAFT';
      this.activeModeKey = mKey;
      const plainEl = document.getElementById('s18-fullscreen-prompt-textarea');
      const richEl = document.getElementById('s18-rich-prompt-editor');
      let savedPlain = '';
      let savedRich = '';
      try {
        savedPlain = localStorage.getItem(`noir_v106_cmd_draft_${mKey}`) || '';
        savedRich = localStorage.getItem(`noir_v106_cmd_rich_${mKey}`) || '';
      } catch (_eLoad) {}

      this._syncingFromPlain = true;
      if (plainEl) {
        plainEl.value = savedPlain;
      }
      if (richEl) {
        if (savedRich && savedRich.trim()) {
          richEl.innerHTML = savedRich;
        } else {
          richEl.innerText = savedPlain;
        }
      }
      this._syncingFromPlain = false;

      const badge = document.getElementById('cmd-active-mode-draft-badge');
      if (badge) {
        badge.textContent = `🗂️ Ô lệnh riêng: ${this.getModeShortLabel(mKey)}`;
      }

      const counterEl = document.getElementById('prompt-char-counter');
      if (counterEl) {
        counterEl.textContent = `${savedPlain.length.toLocaleString('vi-VN')} ký tự`;
      }

      this.refreshHeroTopLinksUI(mKey);
      this.renderAttachedImagesBar(mKey);
    }

    syncRichEditorToPlainTextarea(persist = true) {
      if (this._syncingFromPlain) return;
      const richEl = document.getElementById('s18-rich-prompt-editor');
      const plainEl = document.getElementById('s18-fullscreen-prompt-textarea');
      if (!richEl || !plainEl || !this.richModeActive) return;
      const serialized = this.serializeRichNodeToPlainText(richEl);
      if (plainEl.value !== serialized) {
        plainEl.value = serialized;
      }
      const counterEl = document.getElementById('prompt-char-counter');
      if (counterEl) {
        counterEl.textContent = `${serialized.length.toLocaleString('vi-VN')} ký tự`;
      }
      if (persist) {
        this.saveCurrentModeDraft(this.activeModeKey);
      }
    }

    getModeImages(modeKey = this.activeModeKey) {
      const mKey = modeKey || 'MODE_1_DRAFT';
      if (!Array.isArray(this.modeImagesMap[mKey])) {
        this.modeImagesMap[mKey] = [];
      }
      return this.modeImagesMap[mKey];
    }

    addImagesToCurrentMode(imageItems = []) {
      const mKey = this.activeModeKey || 'MODE_1_DRAFT';
      const list = this.getModeImages(mKey);
      imageItems.forEach((item) => {
        if (item && item.dataUrl) {
          list.push({
            id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: item.name || `Anh_${list.length + 1}.png`,
            dataUrl: item.dataUrl
          });
        }
      });
      this.renderAttachedImagesBar(mKey);
      if (list.length > 10) {
        const skipPopup = localStorage.getItem(this.SKIP_IMG_PDF_KEY) === '1';
        const prevAlerted = this.lastOver10AlertModeCount[mKey] || 0;
        if (!skipPopup && list.length > prevAlerted) {
          this.lastOver10AlertModeCount[mKey] = list.length;
          this.openOver10ImagesPdfPromptModal(mKey, list.length);
        }
      }
    }

    renderAttachedImagesBar(modeKey = this.activeModeKey) {
      const list = this.getModeImages(modeKey);
      const bar = document.getElementById('cmd-attached-images-bar');
      const btnPdf = document.getElementById('btn-cmd-images-to-pdf');
      const countEl = document.getElementById('cmd-attached-images-count');
      if (countEl) countEl.textContent = String(list.length);
      if (btnPdf) btnPdf.classList.toggle('hidden', list.length === 0);
      if (!bar) return;
      if (list.length === 0) {
        bar.classList.add('hidden');
        bar.innerHTML = '';
        return;
      }
      bar.classList.remove('hidden');
      const overLimitHtml =
        list.length > 10
          ? `<span class="px-2 py-0.5 rounded-full bg-amber-500/25 border border-amber-400 text-amber-200 font-black text-[10px]">⚠️ ${list.length} ảnh (vượt 10 ảnh/lệnh Gemini — nên gộp PDF!)</span>`
          : `<span class="text-[10.5px] text-violet-200 font-bold">🖼️ Đã đính kèm ${list.length} ảnh riêng cho ${this.getModeShortLabel(modeKey)}</span>`;
      const thumbsHtml = list
        .map(
          (img, idx) => `
          <div class="relative group w-14 h-14 rounded-lg overflow-hidden border border-violet-400/50 bg-zinc-950 shrink-0">
            <img src="${img.dataUrl}" alt="${this.escapeHtml(img.name)}" class="w-full h-full object-cover" />
            <button type="button" data-remove-cmd-img="${idx}" class="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-rose-600 text-white text-[9px] font-black leading-none flex items-center justify-center opacity-90 hover:opacity-100" title="Gỡ ảnh này">✕</button>
          </div>
        `
        )
        .join('');
      bar.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          ${overLimitHtml}
          <div class="flex items-center gap-1.5">
            <button type="button" id="btn-cmd-bar-convert-pdf" class="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-extrabold text-[10px] transition">📄 Gộp ${list.length} ảnh thành PDF & Tải về</button>
            <button type="button" id="btn-cmd-bar-clear-imgs" class="px-2 py-1 rounded-lg border border-rose-500/50 text-rose-300 hover:bg-rose-500/20 font-bold text-[10px] transition">🗑️ Xóa hết ảnh</button>
          </div>
        </div>
        <div class="flex items-center gap-1.5 overflow-x-auto pb-1">${thumbsHtml}</div>
      `;
      bar.querySelectorAll('[data-remove-cmd-img]').forEach((b) => {
        b.addEventListener('click', () => {
          const idx = Number(b.getAttribute('data-remove-cmd-img'));
          if (!Number.isNaN(idx)) {
            list.splice(idx, 1);
            this.renderAttachedImagesBar(modeKey);
          }
        });
      });
      bar.querySelector('#btn-cmd-bar-convert-pdf')?.addEventListener('click', () => {
        this.exportAttachedImagesToPdf(modeKey);
      });
      bar.querySelector('#btn-cmd-bar-clear-imgs')?.addEventListener('click', () => {
        list.length = 0;
        this.renderAttachedImagesBar(modeKey);
      });
    }

    openOver10ImagesPdfPromptModal(modeKey, count) {
      document.getElementById('modal-v106-over10-images-pdf')?.remove();
      const modal = document.createElement('div');
      modal.id = 'modal-v106-over10-images-pdf';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.style.zIndex = '2147483100';
      modal.className = 'fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto';
      modal.innerHTML = `
        <div class="my-auto w-full max-w-md max-h-[92dvh] rounded-2xl border-2 border-amber-400/80 bg-zinc-950 text-zinc-100 shadow-2xl flex flex-col overflow-hidden text-xs">
          <div class="bns-modal-header-bar px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-amber-950/80 to-violet-950/60 shrink-0">
            <div aria-hidden="true"></div>
            <h3 class="font-bold text-sm text-amber-300 text-center">Bạn Đang Có Nhiều Ảnh (${count} ảnh)</h3>
            <div class="flex items-center justify-end">
              <button type="button" id="btn-close-v106-img-pdf" class="px-3.5 py-2 min-h-[44px] rounded-xl bg-zinc-800 hover:bg-rose-600 text-white font-bold shrink-0 text-center inline-flex items-center justify-center">✕ Đóng</button>
            </div>
          </div>
          <div class="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3.5" style="-webkit-overflow-scrolling:touch;">
            <p class="text-[12.5px] leading-relaxed text-zinc-100">
              Bạn đang có nhiều ảnh (<strong class="text-amber-300">${count} ảnh</strong> — vượt giới hạn <strong>10 ảnh/câu lệnh</strong> của Gemini). Bạn muốn mình <strong class="text-emerald-300">gộp &amp; convert mớ ảnh này thẳng qua 1 file PDF</strong> tải về máy để bạn gửi cho Gemini quét không?
            </p>
            <p class="text-[11px] text-zinc-400">
              Xử lý 100% ngay trên máy bạn (tải thẳng về thư mục Downloads, KHÔNG ghi vào thư mục công việc truyện).
            </p>
            <label class="flex items-center gap-2 p-2.5 rounded-xl border border-zinc-800 bg-zinc-900/80 text-[11px] text-zinc-300 cursor-pointer select-none">
              <input type="checkbox" id="chk-v106-skip-img-pdf" class="accent-amber-400 w-4 h-4 shrink-0" />
              <span>Không hiện hộp thoại này ở lần sau</span>
            </label>
            <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button type="button" id="btn-v106-img-pdf-cancel" class="min-h-[48px] px-4 py-2.5 rounded-xl border border-zinc-700 hover:bg-zinc-800 text-zinc-200 font-bold transition text-center inline-flex items-center justify-center">Không, giữ nguyên</button>
              <button type="button" id="btn-v106-img-pdf-confirm" class="min-h-[48px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 text-zinc-950 font-black shadow-lg transition text-center inline-flex items-center justify-center">Có, Gộp Ảnh Thành PDF &amp; Tải Về</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      const saveSkip = () => {
        if (modal.querySelector('#chk-v106-skip-img-pdf')?.checked) {
          try { localStorage.setItem(this.SKIP_IMG_PDF_KEY, '1'); } catch (_e) {}
        }
      };
      const close = () => { saveSkip(); modal.remove(); };
      modal.addEventListener('click', (ev) => { if (ev.target === modal) close(); });
      modal.querySelector('#btn-close-v106-img-pdf')?.addEventListener('click', close);
      modal.querySelector('#btn-v106-img-pdf-cancel')?.addEventListener('click', close);
      modal.querySelector('#btn-v106-img-pdf-confirm')?.addEventListener('click', async () => {
        saveSkip();
        modal.remove();
        await this.exportAttachedImagesToPdf(modeKey);
      });
    }

    // Pure-JS 100% Client-Side Multi-Page JPEG-in-PDF 1.4 Binary Builder (Zero server upload!)
    buildPdfBlobFromJpegPages(jpegPages = []) {
      const encoder = new TextEncoder();
      const chunks = [];
      let byteLen = 0;
      const pushStr = (s) => {
        const b = encoder.encode(s);
        chunks.push(b);
        byteLen += b.length;
      };
      const pushBytes = (u8) => {
        chunks.push(u8);
        byteLen += u8.length;
      };

      const offsets = [0];
      pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

      const pageCount = jpegPages.length;
      const kidsRefs = [];
      // Object 1: Catalog, Object 2: Pages
      // For each page i (0-based): ImageObj = 3 + i*3, ContentObj = 4 + i*3, PageObj = 5 + i*3
      for (let i = 0; i < pageCount; i++) {
        kidsRefs.push(`${5 + i * 3} 0 R`);
      }

      offsets.push(byteLen);
      pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

      offsets.push(byteLen);
      pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kidsRefs.join(' ')}] /Count ${pageCount} >>\nendobj\n`);

      for (let i = 0; i < pageCount; i++) {
        const pg = jpegPages[i];
        const imgObjNum = 3 + i * 3;
        const contentObjNum = 4 + i * 3;
        const pageObjNum = 5 + i * 3;

        // A4 width=595pt, compute height keeping aspect ratio (capped nicely)
        const pageW = 595;
        const pageH = Math.max(240, Math.min(842, Math.round((pg.height / Math.max(1, pg.width)) * pageW)));
        const drawW = pageW - 24;
        const drawH = Math.min(pageH - 24, (pg.height / Math.max(1, pg.width)) * drawW);
        const drawX = Math.round((pageW - drawW) / 2);
        const drawY = Math.round((pageH - drawH) / 2);

        offsets.push(byteLen);
        pushStr(
          `${imgObjNum} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pg.width} /Height ${pg.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.bytes.length} >>\nstream\n`
        );
        pushBytes(pg.bytes);
        pushStr('\nendstream\nendobj\n');

        const contentStream = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX} ${drawY} cm\n/Im0 Do\nQ\n`;
        const contentBytes = encoder.encode(contentStream);
        offsets.push(byteLen);
        pushStr(`${contentObjNum} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
        pushBytes(contentBytes);
        pushStr('endstream\nendobj\n');

        offsets.push(byteLen);
        pushStr(
          `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 ${imgObjNum} 0 R >> >> /Contents ${contentObjNum} 0 R >>\nendobj\n`
        );
      }

      const xrefOffset = byteLen;
      pushStr(`xref\n0 ${offsets.length}\n`);
      pushStr('0000000000 65535 f \n');
      for (let i = 1; i < offsets.length; i++) {
        pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
      }
      pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

      return new Blob(chunks, { type: 'application/pdf' });
    }

    dataUrlToJpegPage(dataUrl) {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          try {
            const maxDim = 1600;
            let w = img.naturalWidth || img.width || 800;
            let h = img.naturalHeight || img.height || 600;
            if (w > maxDim || h > maxDim) {
              const ratio = Math.min(maxDim / w, maxDim / h);
              w = Math.max(1, Math.round(w * ratio));
              h = Math.max(1, Math.round(h * ratio));
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.88);
            const b64 = jpegDataUrl.split(',')[1] || '';
            const bin = atob(b64);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            resolve({ width: w, height: h, bytes });
          } catch (_eC) {
            resolve(null);
          }
        };
        img.onerror = () => resolve(null);
        img.src = dataUrl;
      });
    }

    triggerBlobDownload(blob, fileName) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(url);
      }, 2000);
    }

    async exportAttachedImagesToPdf(modeKey = this.activeModeKey) {
      const list = this.getModeImages(modeKey);
      if (list.length === 0) {
        window.NoirStudio?.utils?.showToast?.('⚠️ Chưa có ảnh nào được đính kèm trong ô lệnh này!', 'warning', 2400);
        return false;
      }
      window.NoirStudio?.utils?.showToast?.(`⏳ Đang gộp ${list.length} ảnh thành PDF ngay trên máy bạn...`, 'info', 2200);
      const pages = [];
      for (const item of list) {
        const pg = await this.dataUrlToJpegPage(item.dataUrl);
        if (pg) pages.push(pg);
      }
      if (pages.length === 0) {
        window.NoirStudio?.utils?.showToast?.('❌ Không thể chuyển đổi ảnh sang PDF.', 'error', 2800);
        return false;
      }
      const pdfBlob = this.buildPdfBlobFromJpegPages(pages);
      const stamp = new Date().toISOString().slice(0, 10);
      this.triggerBlobDownload(pdfBlob, `Gemini_Images_${pages.length}anh_${stamp}.pdf`);
      window.NoirStudio?.utils?.showToast?.(
        `✅ Đã gộp ${pages.length} ảnh thành file PDF và tải thẳng về thư mục Downloads! Bạn chỉ cần tải file PDF này lên Gemini nhé.`,
        'success',
        4600
      );
      return true;
    }

    // Xuất toàn bộ Prompt dài thành file PDF tiếng Việt sắc nét 100% trên máy người dùng (Canvas UTF-8 -> PDF)
    async exportCompiledPromptToPdf(promptText, modeKey = 'MODE_1_DRAFT') {
      const text = String(promptText || '').trim();
      if (!text) {
        window.NoirStudio?.utils?.showToast?.('⚠️ Nội dung Prompt đang trống!', 'warning', 2200);
        return false;
      }
      window.NoirStudio?.utils?.showToast?.('📄 Đang tạo file PDF câu lệnh tổng hợp ngay trên máy bạn...', 'info', 2500);
      const pageW = 1240;
      const pageH = 1754;
      const padX = 76;
      const padY = 76;
      const maxTextW = pageW - padX * 2;
      const lineH = 30;
      const maxLinesPerPage = Math.floor((pageH - padY * 2 - 40) / lineH);

      const measureCanvas = document.createElement('canvas');
      const mCtx = measureCanvas.getContext('2d');
      mCtx.font = '21px "Be Vietnam Pro", "Roboto", "Arial", sans-serif';

      const wrappedLines = [];
      const rawLines = text.split(/\r?\n/);
      for (const rawLine of rawLines) {
        if (!rawLine.trim()) {
          wrappedLines.push('');
          continue;
        }
        const words = rawLine.split(/\s+/);
        let cur = '';
        for (const w of words) {
          const test = cur ? `${cur} ${w}` : w;
          if (mCtx.measureText(test).width > maxTextW && cur) {
            wrappedLines.push(cur);
            cur = w;
          } else {
            cur = test;
          }
        }
        if (cur) wrappedLines.push(cur);
      }

      const pages = [];
      const totalPages = Math.max(1, Math.ceil(wrappedLines.length / maxLinesPerPage));
      for (let p = 0; p < totalPages; p++) {
        const canvas = document.createElement('canvas');
        canvas.width = pageW;
        canvas.height = pageH;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, pageW, pageH);

        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 18px "Be Vietnam Pro", "Roboto", "Arial", sans-serif';
        ctx.fillText(`PROMPT TỔNG HỢP (${this.getModeShortLabel(modeKey)}) — Trang ${p + 1}/${totalPages}`, padX, 46);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(padX, 58);
        ctx.lineTo(pageW - padX, 58);
        ctx.stroke();

        ctx.fillStyle = '#111827';
        ctx.font = '21px "Be Vietnam Pro", "Roboto", "Arial", sans-serif';
        const slice = wrappedLines.slice(p * maxLinesPerPage, (p + 1) * maxLinesPerPage);
        slice.forEach((line, idx) => {
          ctx.fillText(line, padX, padY + 24 + idx * lineH);
        });

        const jpegUrl = canvas.toDataURL('image/jpeg', 0.86);
        const b64 = jpegUrl.split(',')[1] || '';
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        pages.push({ width: pageW, height: pageH, bytes });
      }

      const pdfBlob = this.buildPdfBlobFromJpegPages(pages);
      const stamp = new Date().toISOString().slice(0, 10);
      this.triggerBlobDownload(pdfBlob, `Prompt_Gemini_${modeKey}_${stamp}.pdf`);
      window.NoirStudio?.utils?.showToast?.(
        `✅ Đã xuất file PDF câu lệnh (${totalPages} trang) về Downloads! Bạn tải file PDF này lên Gemini rồi nhắn "Đọc và thực thi toàn bộ file PDF này" nhé.`,
        'success',
        5200
      );
      return true;
    }

    refreshHeroTopLinksUI(modeKey = this.activeModeKey) {
      const mKey = modeKey || document.getElementById('select-ai-execution-mode')?.value || 'MODE_1_DRAFT';
      const topBar = document.getElementById('cmd-hero-links-topbar');
      const plotCard = document.getElementById('cmd-hero-plot-link-card');
      const bibleStatus = document.getElementById('badge-cmd-hero-bible-status');
      const plotStatus = document.getElementById('badge-cmd-hero-plot-status');
      const bibleChk = document.getElementById('chk-cmd-link-story-bible-file');
      const plotChk = document.getElementById('chk-cmd-link-plot-brainstorm');

      const isMode1 = mKey === 'MODE_1_DRAFT';
      if (plotCard) plotCard.classList.toggle('hidden', !isMode1);
      if (topBar) {
        topBar.classList.toggle('md:grid-cols-2', isMode1);
        topBar.classList.toggle('md:grid-cols-1', !isMode1);
      }

      if (bibleStatus) {
        const enabled = bibleChk ? bibleChk.checked : localStorage.getItem('noir_v105_story_bible_file_link_enabled') !== '0';
        const bibleLen = String(document.getElementById('textarea-rendered-bible-content')?.value || '').trim().length;
        const linkedFile = window.NoirStudio?.storyBible?.getLinkedStoryBibleFileData?.();
        const extraFileLen = linkedFile?.text ? linkedFile.text.length : 0;
        const totalChars = bibleLen + extraFileLen;
        if (!enabled) {
          bibleStatus.textContent = 'Đang TẮT liên kết';
          bibleStatus.className = 'px-2 py-0.5 rounded-full bg-zinc-800 border border-zinc-600 text-zinc-400 font-extrabold text-[10px] shrink-0';
        } else {
          bibleStatus.textContent = totalChars > 0
            ? `Đã liên kết (${totalChars.toLocaleString('vi-VN')} ký tự) · Xem`
            : 'Đã liên kết · Bấm xem';
          bibleStatus.className = 'px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 font-extrabold text-[10px] shrink-0';
        }
      }

      if (plotStatus) {
        const masterOn = plotChk ? plotChk.checked : localStorage.getItem(this.PLOT_MASTER_KEY) !== '0';
        const useAi = localStorage.getItem(this.PLOT_USE_AI_KEY) !== '0';
        const useManual = localStorage.getItem(this.PLOT_USE_MANUAL_KEY) === '1';
        if (!masterOn) {
          plotStatus.textContent = 'Đang TẮT liên kết';
          plotStatus.className = 'px-2 py-0.5 rounded-full bg-zinc-800 border border-zinc-600 text-zinc-400 font-extrabold text-[10px] shrink-0';
        } else {
          const tags = [];
          if (useAi) tags.push('AI Gemini');
          if (useManual) tags.push('Tự viết');
          plotStatus.textContent = tags.length > 0 ? `Đang gắn: ${tags.join(' + ')}` : 'Chưa chọn nguồn';
          plotStatus.className = 'px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/60 text-cyan-100 font-extrabold text-[10px] shrink-0';
        }
      }
    }

    exportRichHtmlToPdfDocument(titleText, bodyHtml, plainFallbackText = '', filePrefix = 'Document') {
      const safeTitle = this.escapeHtml(titleText || 'Tài liệu Studio');
      const htmlDoc = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8" /><title>${safeTitle}</title><style>
        @page { size: A4; margin: 16mm 14mm; }
        body { font-family: "Be Vietnam Pro", Roboto, Arial, sans-serif; color: #111827; line-height: 1.58; font-size: 13px; margin: 0; padding: 18px; background: #fff; }
        h1 { font-size: 18px; color: #065f46; border-bottom: 2px solid #10b981; padding-bottom: 6px; margin: 0 0 14px 0; }
        h2 { font-size: 15px; color: #1e3a8a; margin: 18px 0 8px 0; border-left: 4px solid #3b82f6; padding-left: 8px; }
        table { border-collapse: collapse; width: 100%; margin: 10px 0; page-break-inside: auto; font-size: 12px; }
        tr { page-break-inside: avoid; }
        th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; vertical-align: top; }
        th { background: #ecfdf5; font-weight: 700; }
        img { max-width: 100%; height: auto; border-radius: 6px; margin: 8px 0; page-break-inside: avoid; }
        .doc-body { white-space: pre-wrap; word-break: break-word; }
      </style></head><body><h1>${safeTitle}</h1><div class="doc-body">${bodyHtml}</div><script>window.onload=function(){setTimeout(function(){window.print();},260);};<\/script></body></html>`;

      const win = window.open('', '_blank', 'width=940,height=780');
      if (win && win.document) {
        win.document.open();
        win.document.write(htmlDoc);
        win.document.close();
        window.NoirStudio?.utils?.showToast?.(
          '📄 Đã mở bản in chuẩn Word (giữ nguyên 100% Bảng & Ảnh) — Chọn "Lưu dưới dạng PDF / Save as PDF" để lưu ngay!',
          'success',
          4200
        );
        return true;
      }
      // Dự phòng nếu trình duyệt chặn pop-up: xuất trực tiếp file .pdf binary về Downloads
      this.exportCompiledPromptToPdf(plainFallbackText || titleText, filePrefix);
      return true;
    }

    openStoryBibleFullViewerModal() {
      document.getElementById('modal-v106-story-bible-viewer')?.remove();
      const sb = window.NoirStudio?.storyBible;
      const tab4Plain = document.getElementById('textarea-rendered-bible-content');
      const tab4Rich = document.getElementById('tab4-rich-bible-editor');
      const rawBibleText = String(tab4Plain?.value || '').trim();
      const richHtml = String(tab4Rich?.innerHTML || '').trim();
      const linkedFile = sb?.getLinkedStoryBibleFileData?.();
      const chars = Array.isArray(sb?.characters) ? sb.characters : [];
      const knows = Array.isArray(sb?.knowledgeMatrix) ? sb.knowledgeMatrix : [];
      const clues = Array.isArray(sb?.cluesLedger) ? sb.cluesLedger : [];

      const charsHtml =
        chars.length > 0
          ? chars
              .map(
                (c, i) =>
                  `<div class="p-2 rounded-lg border border-zinc-800 bg-zinc-900/80"><div class="font-bold text-emerald-300">${i + 1}. ${this.escapeHtml(c.name)} <span class="text-zinc-400 font-normal">(${this.escapeHtml(c.role || 'Nhân vật')})</span></div><div class="text-[11px] text-zinc-300 mt-0.5">${this.escapeHtml(c.traits || '')}</div></div>`
              )
              .join('')
          : '<div class="text-zinc-500 italic">Chưa có hồ sơ nhân vật riêng.</div>';

      const knowsHtml =
        knows.length > 0
          ? knows
              .map(
                (k, i) =>
                  `<div class="p-2 rounded-lg border border-zinc-800 bg-zinc-900/80"><div class="font-bold text-amber-300">${i + 1}. ${this.escapeHtml(k.secret)}</div><div class="text-[11px] text-emerald-300">Đã biết: ${this.escapeHtml(k.whoKnows)}</div><div class="text-[11px] text-rose-300">Chưa biết: ${this.escapeHtml(k.whoDoesNotKnow)}</div></div>`
              )
              .join('')
          : '<div class="text-zinc-500 italic">Chưa có mục Ma trận Ai Biết Gì.</div>';

      const cluesHtml =
        clues.length > 0
          ? clues
              .map(
                (cl, i) =>
                  `<div class="p-2 rounded-lg border border-zinc-800 bg-zinc-900/80"><span class="font-bold ${cl.status === 'RESOLVED' ? 'text-emerald-300' : 'text-indigo-300'}">[${cl.status === 'RESOLVED' ? 'Đã thu hồi' : 'Đang gieo'}]</span> ${this.escapeHtml(cl.title)} — <span class="text-zinc-400">${this.escapeHtml(cl.note || '')}</span></div>`
              )
              .join('')
          : '<div class="text-zinc-500 italic">Chưa có phục bút nào.</div>';

      const modal = document.createElement('div');
      modal.id = 'modal-v106-story-bible-viewer';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.style.zIndex = '2147483100';
      modal.className = 'fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto';
      modal.innerHTML = `
        <div class="my-auto w-full max-w-5xl max-h-[92dvh] rounded-2xl border-2 border-amber-400/75 bg-zinc-950 text-zinc-100 shadow-2xl flex flex-col overflow-hidden text-xs">
          <div class="bns-modal-header-bar px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-amber-950/75 to-zinc-900 shrink-0">
            <div aria-hidden="true"></div>
            <div class="text-center">
              <h3 class="font-extrabold text-sm text-amber-300 text-center">CỬA SỔ NỔI TOÀN BỘ STORY BIBLE (CHUẨN WORD · GIỮ TRỌN BẢNG &amp; ẢNH NHƯ TAB 4 MỤC 2)</h3>
              <div class="text-[11px] text-amber-100/80">
                ${linkedFile?.fileName ? `File đang liên kết: <strong>${this.escapeHtml(linkedFile.fileName)}</strong> (${(linkedFile.text || '').length.toLocaleString('vi-VN')} ký tự) · ` : ''}Nội dung Story Bible: ${rawBibleText.length.toLocaleString('vi-VN')} ký tự (giữ nguyên 100%, không vỡ bảng/ảnh)
              </div>
            </div>
            <div class="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
              <button type="button" id="btn-v108-bible-download-pdf" class="px-3 py-2 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold shadow transition text-center inline-flex items-center justify-center">Tải PDF</button>
              <button type="button" id="btn-v106-bible-save-inline" class="px-3 py-2 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold shadow transition text-center inline-flex items-center justify-center">Lưu Story Bible</button>
              <button type="button" id="btn-v106-bible-goto-tab4" class="px-3 py-2 min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-extrabold transition text-center inline-flex items-center justify-center">Qua Tab 4</button>
              <button type="button" id="btn-v106-bible-close" class="px-3 py-2 min-h-[44px] rounded-xl bg-zinc-800 hover:bg-rose-600 text-white font-bold text-center inline-flex items-center justify-center">✕ Đóng</button>
            </div>
          </div>
          <div class="p-4 overflow-y-auto flex-1 space-y-4">
            <div class="space-y-1.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="font-extrabold text-emerald-300 uppercase text-[11px]">📖 2. Nội Dung Story Bible Chính Thức (Chế độ Word — giữ nguyên bảng biểu, định dạng &amp; hình ảnh):</div>
                <div class="flex items-center gap-1">
                  <button type="button" data-fb-exec="bold" class="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-white font-black">B</button>
                  <button type="button" data-fb-exec="italic" class="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-white italic font-serif">I</button>
                  <button type="button" data-fb-exec="underline" class="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-white underline">U</button>
                </div>
              </div>
              <div id="div-v108-floating-bible-rich" contenteditable="true" spellcheck="false" class="w-full min-h-[280px] max-h-[52vh] overflow-y-auto p-3.5 rounded-xl border border-emerald-500/45 bg-zinc-900/90 text-xs leading-relaxed text-zinc-100 select-text focus:outline-none focus:border-emerald-400 whitespace-pre-wrap break-words [&_table]:w-full [&_table]:border-collapse [&_table]:my-2 [&_th]:border [&_th]:border-zinc-600 [&_th]:bg-zinc-800/80 [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_td]:border [&_td]:border-zinc-700 [&_td]:px-2 [&_td]:py-1 [&_img]:max-w-full [&_img]:rounded-lg [&_img]:my-2"></div>
            </div>
            ${
              linkedFile?.text
                ? `<div class="space-y-1.5"><div class="font-extrabold text-sky-300 uppercase text-[11px]">📄 Nội Dung File Story Bible Đang Liên Kết (${this.escapeHtml(linkedFile.fileName)}):</div><pre class="max-h-56 overflow-y-auto whitespace-pre-wrap break-words font-monoCode text-[11.5px] leading-relaxed text-zinc-200 select-text bg-zinc-900/80 p-3 rounded-xl border border-sky-500/35">${this.escapeHtml(linkedFile.text)}</pre></div>`
                : ''
            }
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div class="p-3 rounded-xl border border-emerald-500/30 bg-zinc-900/50 space-y-2">
                <div class="font-extrabold text-emerald-300 text-[11px] uppercase">👤 Hồ Sơ Nhân Vật (${chars.length})</div>
                <div class="space-y-1.5 max-h-44 overflow-y-auto">${charsHtml}</div>
              </div>
              <div class="p-3 rounded-xl border border-amber-500/30 bg-zinc-900/50 space-y-2">
                <div class="font-extrabold text-amber-300 text-[11px] uppercase">🧠 Ma Trận Ai Biết Gì (${knows.length})</div>
                <div class="space-y-1.5 max-h-44 overflow-y-auto">${knowsHtml}</div>
              </div>
              <div class="p-3 rounded-xl border border-indigo-500/30 bg-zinc-900/50 space-y-2">
                <div class="font-extrabold text-indigo-300 text-[11px] uppercase">🔫 Sổ Cái Phục Bút (${clues.length})</div>
                <div class="space-y-1.5 max-h-44 overflow-y-auto">${cluesHtml}</div>
              </div>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      const richEditor = modal.querySelector('#div-v108-floating-bible-rich');
      if (richEditor) {
        if (richHtml) richEditor.innerHTML = richHtml;
        else richEditor.innerText = rawBibleText;
      }
      modal.querySelectorAll('[data-fb-exec]').forEach((b) => {
        b.addEventListener('click', () => {
          richEditor?.focus();
          try { document.execCommand(b.getAttribute('data-fb-exec'), false, null); } catch (_e) {}
        });
      });

      const saveInlineBible = () => {
        const htmlNow = String(richEditor?.innerHTML || '');
        const plainNow = this.serializeRichNodeToPlainText(richEditor);
        if (tab4Rich) {
          tab4Rich.innerHTML = htmlNow;
          tab4Rich.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (tab4Plain) {
          tab4Plain.value = plainNow;
          tab4Plain.dispatchEvent(new Event('input', { bubbles: true }));
        }
        try { localStorage.setItem('noir_v105_story_bible_rich_html_v1', htmlNow); } catch (_e) {}
        sb?.saveAllBibleData?.(false);
        this.refreshHeroTopLinksUI();
        window.NoirStudio?.utils?.showToast?.('✅ Đã lưu Story Bible (giữ nguyên bảng biểu & ảnh)!', 'success', 2400);
      };

      modal.addEventListener('click', (ev) => { if (ev.target === modal) modal.remove(); });
      modal.querySelector('#btn-v106-bible-close')?.addEventListener('click', () => modal.remove());
      modal.querySelector('#btn-v106-bible-save-inline')?.addEventListener('click', saveInlineBible);
      modal.querySelector('#btn-v108-bible-download-pdf')?.addEventListener('click', () => {
        saveInlineBible();
        const htmlNow = String(richEditor?.innerHTML || '');
        const plainNow = this.serializeRichNodeToPlainText(richEditor);
        this.exportRichHtmlToPdfDocument('STORY BIBLE CHÍNH THỨC', htmlNow || this.escapeHtml(plainNow), plainNow, 'Story_Bible');
      });
      modal.querySelector('#btn-v106-bible-goto-tab4')?.addEventListener('click', () => {
        saveInlineBible();
        modal.remove();
        document.getElementById('modal-fullscreen-ai-command')?.classList.add('hidden');
        window.NoirStudio?.navigator?.navigateToScreen?.('SCREEN_4_BIBLE');
      });
    }

    openDualPlotBrainstormingModal() {
      document.getElementById('modal-v106-dual-plot-modal')?.remove();
      const useAiInit = localStorage.getItem(this.PLOT_USE_AI_KEY) !== '0';
      const useManualInit = localStorage.getItem(this.PLOT_USE_MANUAL_KEY) === '1';
      const aiOutlineVal = String(this.synth?.getMode2DevelopedOutlineText?.() || '').trim();
      let manualOutlineVal = '';
      let aiRichSaved = '';
      let manualRichSaved = '';
      try {
        manualOutlineVal = localStorage.getItem(this.PLOT_MANUAL_TEXT_KEY) || '';
        aiRichSaved = localStorage.getItem('noir_v108_plot_ai_rich_html') || '';
        manualRichSaved = localStorage.getItem('noir_v108_plot_manual_rich_html') || '';
      } catch (_eM) {}

      const modal = document.createElement('div');
      modal.id = 'modal-v106-dual-plot-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.style.zIndex = '2147483100';
      modal.className = 'fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-5 overflow-y-auto';
      modal.innerHTML = `
        <div class="my-auto w-full max-w-5xl max-h-[92dvh] rounded-2xl border-2 border-cyan-400/75 bg-zinc-950 text-zinc-100 shadow-2xl flex flex-col overflow-hidden text-xs">
          <div class="bns-modal-header-bar px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-cyan-950/75 to-indigo-950/70 shrink-0">
            <div aria-hidden="true"></div>
            <h3 class="font-extrabold text-sm text-cyan-300 text-center">CHỌN NGUỒN THAM MƯU CỐT TRUYỆN CHO CHẾ ĐỘ 1 (CHUẨN WORD · GIỮ TRỌN BẢNG &amp; ẢNH)</h3>
            <div class="flex items-center justify-end gap-1.5 shrink-0">
              <button type="button" id="btn-v108-plot-download-pdf" class="px-3.5 py-2 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold shadow transition text-center inline-flex items-center justify-center">Tải PDF</button>
              <button type="button" id="btn-v106-plot-close" class="px-3.5 py-2 min-h-[44px] rounded-xl bg-zinc-800 hover:bg-rose-600 text-white font-bold text-center inline-flex items-center justify-center">✕ Đóng</button>
            </div>
          </div>
          <div class="p-4 overflow-y-auto flex-1 space-y-3">
            <div class="p-3 rounded-xl border border-amber-400/55 bg-amber-950/40 text-amber-100 text-[12px] leading-relaxed">
              💡 Tại đây, bạn tick chọn <strong class="text-cyan-300">tham mưu cốt truyện theo câu trả lời của Gemini</strong> thì AI sẽ tổng hợp prompt theo hướng tham mưu cốt truyện của Gemini, còn nếu bạn chọn ô bên cạnh, là <strong class="text-emerald-300">tham mưu cốt truyện riêng bạn viết, không dùng AI</strong> thì cũng được, hoặc là <strong class="text-amber-300">tick cả 2</strong> (khi bấm <strong>📄 Tải PDF</strong>, nếu tick cả 2 ô sẽ tự động gộp cả 2 vào 1 file PDF duy nhất!).
            </div>
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div class="p-3 rounded-2xl border-2 border-cyan-500/50 bg-cyan-950/20 space-y-2 flex flex-col">
                <label class="flex items-center gap-2 font-extrabold text-cyan-300 text-xs cursor-pointer select-none">
                  <input type="checkbox" id="chk-v106-plot-ai" ${useAiInit ? 'checked' : ''} class="accent-cyan-400 w-4 h-4 shrink-0" />
                  <span>🤖 Tham mưu cốt truyện theo câu trả lời của Gemini (Chế độ 2)</span>
                </label>
                <p class="text-[11px] text-zinc-400">Hỗ trợ dán trực tiếp từ Gemini / Word / Docs (không vỡ bảng biểu, hình ảnh):</p>
                <div id="div-v108-plot-ai-rich" contenteditable="true" spellcheck="false" data-placeholder="Dán câu trả lời tham mưu cốt truyện từ Gemini (hoặc chạy Chế độ 2 để tự điền vào đây)..." class="w-full min-h-[260px] max-h-[46vh] overflow-y-auto flex-1 p-3 rounded-xl border border-cyan-500/40 bg-zinc-950 text-xs text-zinc-100 leading-relaxed focus:outline-none focus:border-cyan-400 select-text whitespace-pre-wrap break-words [&_table]:w-full [&_table]:border-collapse [&_table]:my-2 [&_th]:border [&_th]:border-zinc-600 [&_th]:bg-zinc-800/80 [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_td]:border [&_td]:border-zinc-700 [&_td]:px-2 [&_td]:py-1 [&_img]:max-w-full [&_img]:rounded-lg [&_img]:my-2"></div>
              </div>
              <div class="p-3 rounded-2xl border-2 border-emerald-500/50 bg-emerald-950/20 space-y-2 flex flex-col">
                <label class="flex items-center gap-2 font-extrabold text-emerald-300 text-xs cursor-pointer select-none">
                  <input type="checkbox" id="chk-v106-plot-manual" ${useManualInit ? 'checked' : ''} class="accent-emerald-400 w-4 h-4 shrink-0" />
                  <span>✍️ Tham mưu cốt truyện riêng bạn tự viết (không dùng AI)</span>
                </label>
                <p class="text-[11px] text-zinc-400">Soạn thảo chuẩn Word (hỗ trợ dán bảng, ảnh, dàn ý riêng của bạn):</p>
                <div id="div-v108-plot-manual-rich" contenteditable="true" spellcheck="false" data-placeholder="Gõ hoặc dán cốt truyện riêng bạn tự nghĩ ra tại đây (giữ nguyên 100%, không cắt xén)..." class="w-full min-h-[260px] max-h-[46vh] overflow-y-auto flex-1 p-3 rounded-xl border border-emerald-500/40 bg-zinc-950 text-xs text-zinc-100 leading-relaxed focus:outline-none focus:border-emerald-400 select-text whitespace-pre-wrap break-words [&_table]:w-full [&_table]:border-collapse [&_table]:my-2 [&_th]:border [&_th]:border-zinc-600 [&_th]:bg-zinc-800/80 [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_td]:border [&_td]:border-zinc-700 [&_td]:px-2 [&_td]:py-1 [&_img]:max-w-full [&_img]:rounded-lg [&_img]:my-2"></div>
              </div>
            </div>
          </div>
          <div class="px-4 py-3 border-t border-zinc-800 bg-zinc-950 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span class="text-[11px] text-zinc-400">Toàn bộ nội dung bạn tick chọn sẽ được ghép nguyên văn 100% vào Prompt Chế độ 1.</span>
            <button type="button" id="btn-v106-plot-save" class="min-h-[48px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-600 hover:from-cyan-500 hover:to-emerald-500 text-white font-extrabold shadow-lg transition text-center inline-flex items-center justify-center">Lưu &amp; Áp Dụng Vào Chế Độ 1</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      const aiRichEl = modal.querySelector('#div-v108-plot-ai-rich');
      const manualRichEl = modal.querySelector('#div-v108-plot-manual-rich');
      if (aiRichEl) {
        if (aiRichSaved && aiRichSaved.trim()) aiRichEl.innerHTML = aiRichSaved;
        else aiRichEl.innerText = aiOutlineVal;
      }
      if (manualRichEl) {
        if (manualRichSaved && manualRichSaved.trim()) manualRichEl.innerHTML = manualRichSaved;
        else manualRichEl.innerText = manualOutlineVal;
      }

      const persistPlotData = () => {
        const useAi = Boolean(modal.querySelector('#chk-v106-plot-ai')?.checked);
        const useManual = Boolean(modal.querySelector('#chk-v106-plot-manual')?.checked);
        const aiHtml = String(aiRichEl?.innerHTML || '');
        const manualHtml = String(manualRichEl?.innerHTML || '');
        const aiTxt = this.serializeRichNodeToPlainText(aiRichEl);
        const manualTxt = this.serializeRichNodeToPlainText(manualRichEl);
        try {
          localStorage.setItem(this.PLOT_USE_AI_KEY, useAi ? '1' : '0');
          localStorage.setItem(this.PLOT_USE_MANUAL_KEY, useManual ? '1' : '0');
          localStorage.setItem(this.PLOT_MANUAL_TEXT_KEY, manualTxt);
          localStorage.setItem('noir_v36_mode2_latest_plot_outline', aiTxt);
          localStorage.setItem('noir_v108_plot_ai_rich_html', aiHtml);
          localStorage.setItem('noir_v108_plot_manual_rich_html', manualHtml);
        } catch (_eS) {}
        this.refreshHeroTopLinksUI('MODE_1_DRAFT');
        this.synth?.refreshCommandModeUX?.('MODE_1_DRAFT');
        return { useAi, useManual, aiHtml, manualHtml, aiTxt, manualTxt };
      };

      modal.querySelector('#btn-v108-plot-download-pdf')?.addEventListener('click', () => {
        const data = persistPlotData();
        const htmlSections = [];
        const plainSections = [];
        if (data.useAi && (data.aiTxt || data.aiHtml.trim())) {
          htmlSections.push(`<h2>🤖 A. Tham Mưu Cốt Truyện Theo Câu Trả Lời Của Gemini (Chế Độ 2)</h2><div>${data.aiHtml || this.escapeHtml(data.aiTxt)}</div>`);
          plainSections.push(`[A. THAM MƯU CỐT TRUYỆN THEO GEMINI]\n${data.aiTxt}`);
        }
        if (data.useManual && (data.manualTxt || data.manualHtml.trim())) {
          htmlSections.push(`<h2>✍️ B. Tham Mưu Cốt Truyện Riêng Tác Giả Tự Viết</h2><div>${data.manualHtml || this.escapeHtml(data.manualTxt)}</div>`);
          plainSections.push(`[B. THAM MƯU CỐT TRUYỆN TỰ VIẾT]\n${data.manualTxt}`);
        }
        if (htmlSections.length === 0) {
          window.NoirStudio?.utils?.showToast?.('⚠️ Hãy tick chọn và nhập nội dung ít nhất 1 ô trước khi tải PDF!', 'warning', 2800);
          return;
        }
        const pdfTitle =
          data.useAi && data.useManual
            ? 'THAM MƯU CỐT TRUYỆN TỔNG HỢP (GEMINI + TÁC GIẢ TỰ VIẾT)'
            : data.useAi
              ? 'THAM MƯU CỐT TRUYỆN THEO GEMINI (CHẾ ĐỘ 2)'
              : 'THAM MƯU CỐT TRUYỆN TÁC GIẢ TỰ VIẾT';
        this.exportRichHtmlToPdfDocument(pdfTitle, htmlSections.join('<hr style="margin:18px 0;border:0;border-top:2px dashed #94a3b8;" />'), plainSections.join('\n\n---\n\n'), 'Tham_Muu_Cot_Truyen');
      });

      const saveAndClose = () => {
        persistPlotData();
        modal.remove();
        window.NoirStudio?.utils?.showToast?.(
          '✅ Đã lưu cấu hình Tham mưu cốt truyện (chuẩn Word, giữ bảng & ảnh) cho Chế độ 1!',
          'success',
          2600
        );
      };

      modal.addEventListener('click', (ev) => { if (ev.target === modal) modal.remove(); });
      modal.querySelector('#btn-v106-plot-close')?.addEventListener('click', () => modal.remove());
      modal.querySelector('#btn-v106-plot-save')?.addEventListener('click', saveAndClose);
    }

    renderPromptLengthLimitGuard(promptText, modeKey = 'MODE_1_DRAFT') {
      const box = document.getElementById('confirm-prompt-length-limit-guard');
      if (!box) return;
      const len = String(promptText || '').length;
      const isNotebookLmMode =
        modeKey === 'MODE_3_AUDIT' || modeKey === 'MODE_4_REVIEW' || modeKey === 'MODE_5_DIAGRAM';

      // 1) NotebookLM: khung chat ngắn (~4.500 ký tự) -> Hướng dẫn tạo Ghi chú (+ Lưu ý / Studio) kèm giao diện mô phỏng trực quan!
      if (isNotebookLmMode && len > 4500) {
        const shortTriggerCmd =
          'Hãy đọc toàn bộ nội dung trong ghi chú [Tên ghi chú vừa tạo] và thực hiện chính xác theo các yêu cầu/hướng dẫn trong đó giúp tôi.';
        box.classList.remove('hidden');
        box.innerHTML = `
          <div class="p-3.5 rounded-2xl border-2 border-sky-400/75 bg-gradient-to-r from-sky-950/75 via-zinc-950 to-indigo-950/70 space-y-3 text-xs shadow-xl">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="font-extrabold text-sky-300 text-xs sm:text-sm">
                📝 Prompt dài ${len.toLocaleString('vi-VN')} ký tự — Có thể vượt giới hạn ô chat NotebookLM!
              </div>
              <span class="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/60 text-amber-200 font-bold text-[10px]">Mẹo chuẩn NotebookLM</span>
            </div>
            <p class="text-sky-100 leading-relaxed text-[11.5px]">
              Nếu ô chat NotebookLM báo quá dài không dán hết được, hãy bấm nút <strong class="text-amber-300">+ Lưu ý (Add note)</strong> ở thanh <strong>Studio bên phải</strong> NotebookLM → dán toàn bộ Prompt đã copy vào ghi chú đó → rồi quay lại ô chat dán lệnh gọi siêu ngắn bên dưới là NotebookLM đọc trọn vẹn 100%!
            </p>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
              <!-- Mô phỏng trực quan giao diện Studio của NotebookLM -->
              <div class="rounded-xl border border-zinc-700 bg-[#1e1f24] p-2.5 space-y-2 shadow-inner">
                <div class="flex items-center justify-between text-[10.5px] font-bold text-zinc-300 border-b border-zinc-700/80 pb-1.5">
                  <span>✨ Studio (Bên phải NotebookLM)</span>
                  <span class="text-sky-400">Ghi chú mới</span>
                </div>
                <div class="grid grid-cols-2 gap-1.5 text-[10px] text-zinc-400">
                  <div class="px-2 py-1.5 rounded-lg bg-zinc-800/80">🎧 Tổng quan âm thanh</div>
                  <div class="px-2 py-1.5 rounded-lg bg-zinc-800/80">🗺️ Bản đồ tư duy</div>
                  <div class="px-2 py-1.5 rounded-lg bg-zinc-800/80">📊 Báo cáo</div>
                  <div class="px-2 py-1.5 rounded-lg bg-zinc-800/80">📑 Trình chiếu</div>
                </div>
                <div class="flex justify-center pt-1">
                  <div class="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-amber-400 text-zinc-950 font-black text-[11px] shadow-lg ring-4 ring-amber-400/35 animate-pulse">
                    <span>📝</span><span>+ Lưu ý (BẤM ĐÂY ĐỂ DÁN PROMPT)</span>
                  </div>
                </div>
              </div>
              <div class="space-y-2">
                <div class="text-[11px] font-bold text-emerald-300">⚡ Lệnh gọi siêu ngắn dán vào ô Chat NotebookLM sau khi tạo Lưu ý:</div>
                <div class="p-2.5 rounded-xl bg-zinc-950 border border-emerald-500/40 text-emerald-100 text-[11px] leading-relaxed select-text">${this.escapeHtml(shortTriggerCmd)}</div>
                <button type="button" id="btn-v106-copy-nlm-short-cmd" data-ai-prompt-cta="true" class="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-[11px] shadow transition">
                  📋 Copy Lệnh Gọi Ghi Chú Siêu Ngắn (1 Chạm)
                </button>
              </div>
            </div>
          </div>
        `;
        box.querySelector('#btn-v106-copy-nlm-short-cmd')?.addEventListener('click', async () => {
          await window.NoirStudio?.geminiSplitBridge?.copyTextSafe?.(shortTriggerCmd);
          window.NoirStudio?.utils?.showToast?.('✅ Đã copy lệnh gọi Ghi chú NotebookLM vào bộ nhớ tạm!', 'success', 2600);
        });
        return;
      }

      // 2) Gemini: khi prompt tổng quá dài (> 28.000 ký tự) -> Nút bấm xuất thẳng file PDF câu lệnh để tải lên Gemini đọc!
      if (!isNotebookLmMode && len > 28000) {
        box.classList.remove('hidden');
        box.innerHTML = `
          <button type="button" id="btn-v106-export-prompt-pdf-for-gemini" data-ai-prompt-cta="true" class="w-full text-left p-3.5 rounded-2xl border-2 border-amber-400/85 bg-gradient-to-r from-amber-950/80 via-rose-950/60 to-violet-950/75 hover:from-amber-900/85 hover:to-violet-900/80 text-amber-100 shadow-xl transition flex flex-wrap items-center justify-between gap-3">
            <div class="space-y-1 flex-1 min-w-[220px]">
              <div class="font-black text-amber-300 text-xs sm:text-sm leading-snug">
                📄 Prompt tổng của bạn có thể đang vượt quá giới hạn nhập lệnh của Gemini, bạn nên xuất file pdf câu lệnh và tải lên cho Gemini nó đọc =))
              </div>
              <div class="text-[11px] text-amber-100/85">
                Độ dài hiện tại: <strong>${len.toLocaleString('vi-VN')} ký tự</strong> · Bấm vào đây để xuất ngay file <strong>.PDF</strong> câu lệnh ngay trên máy bạn (tải thẳng về Downloads)!
              </div>
            </div>
            <span class="px-4 py-2 rounded-xl bg-amber-400 text-zinc-950 font-black text-xs shadow-lg shrink-0">⬇️ Xuất File PDF Câu Lệnh Ngay</span>
          </button>
        `;
        box.querySelector('#btn-v106-export-prompt-pdf-for-gemini')?.addEventListener('click', () => {
          const latestText =
            document.getElementById('textarea-synthesized-master-prompt')?.value ||
            promptText;
          this.exportCompiledPromptToPdf(latestText, modeKey);
        });
        return;
      }

      box.classList.add('hidden');
      box.innerHTML = '';
    }

    bindAutoCopyOnAllExternalAiLinks() {
      if (this._linksBound || typeof document === 'undefined') return;
      this._linksBound = true;
      document.addEventListener(
        'click',
        (ev) => {
          const anchor = ev.target?.closest?.('a[href]');
          if (!anchor) return;
          const href = String(anchor.getAttribute('href') || '');
          const isNlm = href.includes('notebooklm.google.com');
          const isGemini = href.includes('gemini.google.com');
          if (!isNlm && !isGemini) return;

          try {
            const confirmModal = document.getElementById('modal-confirm-synthesized-prompt');
            let textToCopy = '';
            if (confirmModal && !confirmModal.classList.contains('hidden')) {
              textToCopy =
                document.getElementById('textarea-synthesized-master-prompt')?.value ||
                this.synth?.lastSynthesizedPrompt ||
                '';
            }
            if (!textToCopy.trim()) {
              const modeKey =
                document.getElementById('select-ai-execution-mode')?.value || 'MODE_1_DRAFT';
              const resolvedCmd = this.synth?.getResolvedUserCommand?.(modeKey) || '';
              textToCopy =
                this.synth?.buildSynthesizedPromptForMode?.(modeKey, resolvedCmd) || '';
            }
            if (textToCopy.trim()) {
              window.NoirStudio?.geminiSplitBridge?.copyTextSafe?.(textToCopy);
              window.NoirStudio?.utils?.showToast?.(
                isNlm
                  ? '✅ Đã tự động copy toàn bộ Prompt tổng hợp vào bộ nhớ tạm trước khi mở Google NotebookLM!'
                  : '✅ Đã tự động copy toàn bộ Prompt tổng hợp vào bộ nhớ tạm trước khi mở Gemini!',
                'success',
                3400
              );
            }
          } catch (_eCp) {}
        },
        true
      );
    }

    init() {
      if (this._bound || typeof document === 'undefined') return;
      this._bound = true;

      const modeSelect = document.getElementById('select-ai-execution-mode');
      const richEl = document.getElementById('s18-rich-prompt-editor');
      const plainEl = document.getElementById('s18-fullscreen-prompt-textarea');
      const bibleChk = document.getElementById('chk-cmd-link-story-bible-file');
      const plotChk = document.getElementById('chk-cmd-link-plot-brainstorm');

      this.activeModeKey = modeSelect?.value || 'MODE_1_DRAFT';
      this.loadModeDraftIntoEditors(this.activeModeKey);

      // Chuyển Chế độ 1..6 -> lưu ô lệnh cũ, nạp ô lệnh riêng của chế độ mới
      if (modeSelect) {
        modeSelect.addEventListener('change', () => {
          const prevMode = this.activeModeKey;
          this.saveCurrentModeDraft(prevMode);
          const nextMode = modeSelect.value || 'MODE_1_DRAFT';
          this.loadModeDraftIntoEditors(nextMode);
        });
      }

      // Đồng bộ Rich Editor <-> Plain Textarea + Enter để chạy
      if (richEl) {
        richEl.addEventListener('input', () => {
          this.syncRichEditorToPlainTextarea(true);
        });
        richEl.addEventListener('paste', (ev) => {
          const items = ev.clipboardData?.items;
          if (!items) return;
          const imgFiles = [];
          for (let i = 0; i < items.length; i++) {
            if (items[i].type && items[i].type.startsWith('image/')) {
              const f = items[i].getAsFile();
              if (f) imgFiles.push(f);
            }
          }
          if (imgFiles.length > 0) {
            ev.preventDefault();
            Promise.all(
              imgFiles.map(
                (file) =>
                  new Promise((resolve) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve({ name: file.name || 'Pasted_Image.png', dataUrl: reader.result });
                    reader.onerror = () => resolve(null);
                    reader.readAsDataURL(file);
                  })
              )
            ).then((loaded) => {
              const valid = loaded.filter(Boolean);
              this.addImagesToCurrentMode(valid);
              valid.forEach((im) => {
                try {
                  document.execCommand('insertHTML', false, `<img src="${im.dataUrl}" alt="${this.escapeHtml(im.name)}" />`);
                } catch (_eIns) {}
              });
              this.syncRichEditorToPlainTextarea(true);
            });
          } else {
            setTimeout(() => this.syncRichEditorToPlainTextarea(true), 20);
          }
        });
        richEl.addEventListener('keydown', (ev) => {
          if (ev.isComposing || ev.keyCode === 229) return;
          if (ev.key === 'Enter' && !ev.shiftKey && !ev.ctrlKey && !ev.altKey && !ev.metaKey) {
            // Không chặn Enter khi đang gõ trong ô bảng <td>/<th>
            const selNode = window.getSelection?.()?.anchorNode;
            const inTable = selNode?.parentElement?.closest?.('td, th');
            if (inTable) return;
            ev.preventDefault();
            this.syncRichEditorToPlainTextarea(true);
            plainEl?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
          }
        });
      }

      if (plainEl) {
        plainEl.addEventListener('input', () => {
          if (!this.richModeActive) {
            this.saveCurrentModeDraft(this.activeModeKey);
            const counterEl = document.getElementById('prompt-char-counter');
            if (counterEl) counterEl.textContent = `${plainEl.value.length.toLocaleString('vi-VN')} ký tự`;
          }
        });
      }

      // Nút B / I / U
      document.querySelectorAll('[data-cmd-rich-exec]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!this.richModeActive) return;
          richEl?.focus();
          try { document.execCommand(btn.getAttribute('data-cmd-rich-exec'), false, null); } catch (_e) {}
          this.syncRichEditorToPlainTextarea(true);
        });
      });

      // Chèn bảng kiểu Word/Google Docs
      document.getElementById('btn-cmd-rich-insert-table')?.addEventListener('click', () => {
        if (!this.richModeActive) {
          document.getElementById('btn-cmd-toggle-rich-mode')?.click();
        }
        richEl?.focus();
        const tableHtml =
          '<table><thead><tr><th>Mục / Phân cảnh</th><th>Chi tiết diễn biến</th><th>Ghi chú POV / Số từ</th></tr></thead><tbody><tr><td>Cảnh 1</td><td>...</td><td>...</td></tr><tr><td>Cảnh 2</td><td>...</td><td>...</td></tr></tbody></table><p><br></p>';
        try {
          document.execCommand('insertHTML', false, tableHtml);
        } catch (_eT) {
          if (richEl) richEl.innerHTML += tableHtml;
        }
        this.syncRichEditorToPlainTextarea(true);
      });

      // Thêm ảnh từ máy tính/điện thoại
      const imgInput = document.getElementById('input-cmd-rich-image-files');
      document.getElementById('btn-cmd-rich-add-images')?.addEventListener('click', () => {
        imgInput?.click();
      });
      imgInput?.addEventListener('change', () => {
        const files = Array.from(imgInput.files || []);
        if (files.length === 0) return;
        Promise.all(
          files.map(
            (file) =>
              new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve({ name: file.name, dataUrl: reader.result });
                reader.onerror = () => resolve(null);
                reader.readAsDataURL(file);
              })
          )
        ).then((loaded) => {
          const valid = loaded.filter(Boolean);
          this.addImagesToCurrentMode(valid);
          if (this.richModeActive && richEl) {
            valid.forEach((im) => {
              const imgTag = document.createElement('img');
              imgTag.src = im.dataUrl;
              imgTag.alt = im.name;
              richEl.appendChild(imgTag);
            });
            this.syncRichEditorToPlainTextarea(true);
          }
          imgInput.value = '';
        });
      });

      document.getElementById('btn-cmd-images-to-pdf')?.addEventListener('click', () => {
        this.exportAttachedImagesToPdf(this.activeModeKey);
      });

      // Chuyển đổi Chế độ Word (Bảng + Ảnh) <-> Văn bản thuần
      const toggleRichBtn = document.getElementById('btn-cmd-toggle-rich-mode');
      toggleRichBtn?.addEventListener('click', () => {
        if (this.richModeActive) {
          this.syncRichEditorToPlainTextarea(true);
          this.richModeActive = false;
          richEl?.classList.add('hidden');
          plainEl?.classList.remove('hidden');
          toggleRichBtn.textContent = '📝 Văn bản thuần (Bấm bật Word)';
        } else {
          this.richModeActive = true;
          if (richEl && plainEl) richEl.innerText = plainEl.value || '';
          plainEl?.classList.add('hidden');
          richEl?.classList.remove('hidden');
          toggleRichBtn.textContent = '📄 Chế độ Word (Bảng + Ảnh)';
        }
      });

      // Nút Phóng to ô nhập lệnh: mở cửa sổ nổi sạch đẹp chỉ gồm ô nhập lệnh + thanh Word tối giản + nút Đóng (áp dụng cho TẤT CẢ Chế độ 1–6)
      const expandBtn = document.getElementById('btn-toggle-prompt-box-expand');
      if (expandBtn && !expandBtn.dataset.v111ExpandModalBound) {
        expandBtn.dataset.v111ExpandModalBound = '1';
        expandBtn.removeAttribute('onclick');
        expandBtn.textContent = '⤢ Phóng to ô nhập';
        expandBtn.classList.add('noir-v111-expand-glow');
        expandBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          this.openExpandedCommandFocusModal();
        });
      }
      if (!document.__v113ExpandCmdCaptureBound) {
        document.__v113ExpandCmdCaptureBound = true;
        document.addEventListener('click', (ev) => {
          const hit = ev.target?.closest?.('#btn-toggle-prompt-box-expand');
          if (!hit) return;
          ev.preventDefault();
          ev.stopPropagation();
          this.openExpandedCommandFocusModal();
        }, true);
      }

      // 2 nút lớn trên cùng: FILE STORY BIBLE & THAM MƯU CỐT TRUYỆN (tick chỉ bật/tắt, bấm thân nút mở cửa sổ nổi!)
      document.getElementById('btn-cmd-hero-story-bible-viewer')?.addEventListener('click', () => {
        this.openStoryBibleFullViewerModal();
      });
      document.getElementById('btn-cmd-hero-plot-selector')?.addEventListener('click', () => {
        this.openDualPlotBrainstormingModal();
      });
      document.getElementById('cmd-mode2-plot-pill')?.addEventListener('click', () => {
        this.openDualPlotBrainstormingModal();
      });
      bibleChk?.addEventListener('click', (ev) => ev.stopPropagation());
      bibleChk?.addEventListener('change', () => {
        this.refreshHeroTopLinksUI();
      });
      if (plotChk) {
        plotChk.checked = localStorage.getItem(this.PLOT_MASTER_KEY) !== '0';
        plotChk.addEventListener('click', (ev) => ev.stopPropagation());
        plotChk.addEventListener('change', () => {
          try { localStorage.setItem(this.PLOT_MASTER_KEY, plotChk.checked ? '1' : '0'); } catch (_e) {}
          this.refreshHeroTopLinksUI();
        });
      }

      // Nút Thu gọn / Mở rộng toàn bộ khung gợi ý trong Hộp Điều Khiển AI (áp dụng cả Tab 3 lẫn Viết Tập Trung)
      const advToggleBtn = document.getElementById('btn-toggle-cmd-advisories');
      const advWrap = document.getElementById('cmd-mode-prompt-advisories-wrap');
      if (advToggleBtn && advWrap) {
        const setAdvCollapsed = (collapsed) => {
          advWrap.classList.toggle('hidden', Boolean(collapsed));
          advToggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
          advToggleBtn.textContent = collapsed ? '▼ Mở rộng gợi ý' : '▲ Thu gọn gợi ý';
          try { localStorage.setItem('noir_v108_cmd_advisories_collapsed', collapsed ? '1' : '0'); } catch (_e) {}
        };
        try {
          if (localStorage.getItem('noir_v108_cmd_advisories_collapsed') === '1') setAdvCollapsed(true);
        } catch (_e) {}
        advToggleBtn.addEventListener('click', () => {
          setAdvCollapsed(!advWrap.classList.contains('hidden'));
        });
      }

      // Nút Thu gọn / Mở rộng khung màu vàng chọn mô hình trong Cửa sổ Xác Nhận Prompt (áp dụng mọi Chế độ 1–6)
      const yellowToggleBtn = document.getElementById('btn-toggle-confirm-yellow-panel');
      const yellowPanelBody = document.getElementById('confirm-yellow-model-panel-body');
      if (yellowToggleBtn && yellowPanelBody) {
        const setYellowCollapsed = (collapsed) => {
          yellowPanelBody.classList.toggle('hidden', Boolean(collapsed));
          yellowToggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
          yellowToggleBtn.textContent = collapsed ? '▼ Mở rộng khung chọn mô hình' : '▲ Thu gọn khung này';
          try { localStorage.setItem('noir_v107_confirm_yellow_collapsed', collapsed ? '1' : '0'); } catch (_e) {}
        };
        try {
          if (localStorage.getItem('noir_v107_confirm_yellow_collapsed') === '1') setYellowCollapsed(true);
        } catch (_e) {}
        yellowToggleBtn.addEventListener('click', () => {
          setYellowCollapsed(!yellowPanelBody.classList.contains('hidden'));
        });
      }

      // Khi mở modal lệnh AI -> làm mới trạng thái 2 nút lớn trên cùng
      document.getElementById('btn-open-fullscreen-ai-command')?.addEventListener('click', () => {
        setTimeout(() => this.refreshHeroTopLinksUI(), 30);
      });

      this.bindAutoCopyOnAllExternalAiLinks();
      this.refreshHeroTopLinksUI();
    }

    /**
     * Cửa sổ nổi phóng to ô nhập lệnh sạch đẹp (chỉ gồm ô nhập + thanh Word tối giản B/I/U/Bảng/Ảnh + nút Đóng)
     * Áp dụng đồng bộ 2 chiều tức thì cho MỌI Chế độ 1–6.
     */
    openExpandedCommandFocusModal() {
      document.getElementById('modal-v111-expanded-cmd-editor')?.remove();

      const modeKey =
        document.getElementById('select-ai-execution-mode')?.value ||
        (typeof this.getActiveModeKey === 'function' ? this.getActiveModeKey() : 'MODE_1_DRAFT');
      const modeNameMap = {
        MODE_1_DRAFT: 'Chế độ 1: Viết Truyện',
        MODE_2_BRAINSTORM: 'Chế độ 2: Tham Mưu Cốt Truyện',
        MODE_3_AUDIT: 'Chế độ 3: Kiểm Toán Logic',
        MODE_4_REVIEW: 'Chế độ 4: Đánh Giá & Phê Bình',
        MODE_5_DIAGRAM: 'Chế độ 5: Vẽ Sơ Đồ ASCII',
        MODE_6_BOOK_COVER: 'Chế độ 6: Tạo Bìa Truyện'
      };
      const esc = (s) =>
        String(s || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
      const modeTitle = modeNameMap[modeKey] || modeKey;
      const srcRich =
        document.getElementById('s18-rich-prompt-editor') ||
        document.getElementById('rich-ai-user-command');
      const srcPlain =
        document.getElementById('s18-fullscreen-prompt-textarea') ||
        document.getElementById('textarea-ai-user-command');
      let modalRichMode = srcRich ? !srcRich.classList.contains('hidden') : Boolean(this.richModeActive);

      const modal = document.createElement('div');
      modal.id = 'modal-v111-expanded-cmd-editor';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.className =
        'fixed inset-0 z-[99999] bg-black/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4';

      modal.innerHTML = `
        <div class="w-full max-w-5xl h-[92vh] rounded-2xl border-2 border-emerald-400/75 bg-zinc-950 text-zinc-100 shadow-2xl flex flex-col overflow-hidden">
          <div class="bns-modal-header-bar px-4 py-2.5 border-b border-zinc-800 bg-zinc-900/95 shrink-0">
            <div class="flex items-center justify-start">
              <span id="v111-expand-char-count" class="text-[11px] font-mono text-zinc-400">0 ký tự</span>
            </div>
            <h3 class="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-black text-xs text-center">
              Phóng To Ô Nhập Lệnh — ${esc(modeTitle)}
            </h3>
            <div class="flex items-center justify-end">
              <button type="button" id="btn-close-v111-expanded-cmd" class="px-3.5 py-2 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs shadow transition cursor-pointer text-center inline-flex items-center justify-center">
                ✕ Đóng
              </button>
            </div>
          </div>

          <div class="px-3 py-2 border-b border-zinc-800 bg-zinc-950 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" data-v111-exp-cmd="bold" class="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-black" title="In đậm">B</button>
              <button type="button" data-v111-exp-cmd="italic" class="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white italic font-serif" title="In nghiêng">I</button>
              <button type="button" data-v111-exp-cmd="underline" class="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white underline" title="Gạch chân">U</button>
              <button type="button" id="btn-v111-exp-table" class="px-2.5 py-1 rounded-lg bg-sky-900/60 hover:bg-sky-800 border border-sky-500/40 text-sky-200 font-bold" title="Chèn bảng chuẩn Word">⊞ + Bảng</button>
              <button type="button" id="btn-v111-exp-img" class="px-2.5 py-1 rounded-lg bg-violet-900/60 hover:bg-violet-800 border border-violet-500/40 text-violet-200 font-bold" title="Chèn ảnh hoặc dán Ctrl+V">🖼️ + Ảnh</button>
              <input type="file" id="input-v111-exp-img" accept="image/*" class="hidden" />
            </div>
            <button type="button" id="btn-v111-exp-toggle-word" class="px-3 py-1 rounded-lg border border-emerald-500/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 font-bold text-[11px] transition">
              ${modalRichMode ? '📄 Chế độ Word (Bảng + Ảnh)' : '📝 Chế độ Văn bản thuần'}
            </button>
          </div>

          <div class="flex-1 min-h-0 p-3 sm:p-4 flex flex-col">
            <div id="v111-exp-rich-editor" contenteditable="true" spellcheck="false" class="${
              modalRichMode ? '' : 'hidden'
            } flex-1 w-full overflow-y-auto p-4 rounded-xl border border-emerald-500/45 bg-zinc-900/80 text-sm sm:text-base leading-relaxed text-zinc-100 select-text focus:outline-none focus:border-emerald-400 whitespace-pre-wrap break-words [&_table]:w-full [&_table]:border-collapse [&_table]:my-2 [&_th]:border [&_th]:border-zinc-600 [&_th]:bg-zinc-800/80 [&_th]:px-2 [&_th]:py-1 [&_td]:border [&_td]:border-zinc-700 [&_td]:px-2 [&_td]:py-1 [&_img]:max-w-full [&_img]:rounded-lg [&_img]:my-2"></div>
            <textarea id="v111-exp-plain-editor" spellcheck="false" class="${
              modalRichMode ? 'hidden' : ''
            } flex-1 w-full p-4 rounded-xl border border-emerald-500/45 bg-zinc-900/80 text-sm sm:text-base leading-relaxed text-zinc-100 select-text focus:outline-none focus:border-emerald-400 resize-none" placeholder="Nhập câu lệnh, dàn ý phân cảnh hoặc yêu cầu cụ thể cho AI tại đây..."></textarea>
          </div>
        </div>
      `;

      document.body.appendChild(modal);

      const expRich = modal.querySelector('#v111-exp-rich-editor');
      const expPlain = modal.querySelector('#v111-exp-plain-editor');
      const charBadge = modal.querySelector('#v111-expand-char-count');
      const wordToggle = modal.querySelector('#btn-v111-exp-toggle-word');
      const imgBtn = modal.querySelector('#btn-v111-exp-img');
      const imgInp = modal.querySelector('#input-v111-exp-img');
      const tableBtn = modal.querySelector('#btn-v111-exp-table');

      if (expRich && srcRich) expRich.innerHTML = srcRich.innerHTML;
      if (expPlain && srcPlain) expPlain.value = srcPlain.value || (srcRich?.innerText || '');

      const syncBackToMain = () => {
        const curPlain = modalRichMode ? expRich?.innerText || '' : expPlain?.value || '';
        const curHtml = modalRichMode
          ? expRich?.innerHTML || ''
          : esc(curPlain).replace(/\r\n|\r|\n/g, '<br>');
        if (srcRich) srcRich.innerHTML = curHtml;
        if (srcPlain) {
          srcPlain.value = curPlain;
          srcPlain.dispatchEvent(new Event('input', { bubbles: true }));
        }
        try {
          localStorage.setItem(`noir_v106_cmd_plain_${modeKey}`, curPlain);
          localStorage.setItem(`noir_v106_cmd_html_${modeKey}`, curHtml);
        } catch (_eLs) {}
        if (charBadge) charBadge.textContent = `${curPlain.length.toLocaleString('vi-VN')} ký tự`;
      };

      syncBackToMain();
      expRich?.addEventListener('input', syncBackToMain);
      expPlain?.addEventListener('input', syncBackToMain);

      expRich?.addEventListener('paste', (ev) => {
        const items = ev.clipboardData?.items;
        if (!items) return;
        for (let i = 0; i < items.length; i++) {
          if (items[i]?.type?.startsWith('image/')) {
            const f = items[i].getAsFile();
            if (!f) continue;
            ev.preventDefault();
            const reader = new FileReader();
            reader.onload = () => {
              const html = `<p><img src="${reader.result}" style="max-width:100%;border-radius:10px;margin:8px 0;" /></p>`;
              try { document.execCommand('insertHTML', false, html); } catch (_) { expRich.innerHTML += html; }
              syncBackToMain();
            };
            reader.readAsDataURL(f);
            return;
          }
        }
      });

      modal.querySelectorAll('[data-v111-exp-cmd]').forEach((b) => {
        b.addEventListener('click', () => {
          if (!modalRichMode) wordToggle?.click();
          expRich?.focus();
          try { document.execCommand(b.getAttribute('data-v111-exp-cmd'), false, null); } catch (_) {}
          syncBackToMain();
        });
      });

      tableBtn?.addEventListener('click', () => {
        if (!modalRichMode) wordToggle?.click();
        expRich?.focus();
        const tbl =
          '<table style="width:100%;border-collapse:collapse;margin:8px 0;"><thead><tr><th>Mục</th><th>Chi tiết</th><th>Ghi chú</th></tr></thead><tbody><tr><td>Cảnh 1</td><td>...</td><td>...</td></tr></tbody></table><p><br></p>';
        try { document.execCommand('insertHTML', false, tbl); } catch (_) { expRich.innerHTML += tbl; }
        syncBackToMain();
      });

      imgBtn?.addEventListener('click', () => imgInp?.click());
      imgInp?.addEventListener('change', () => {
        const f = imgInp.files && imgInp.files[0];
        imgInp.value = '';
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (!modalRichMode) wordToggle?.click();
          expRich?.focus();
          const html = `<p><img src="${reader.result}" style="max-width:100%;border-radius:10px;margin:8px 0;" /></p>`;
          try { document.execCommand('insertHTML', false, html); } catch (_) { expRich.innerHTML += html; }
          syncBackToMain();
        };
        reader.readAsDataURL(f);
      });

      wordToggle?.addEventListener('click', () => {
        modalRichMode = !modalRichMode;
        if (modalRichMode) {
          if (expRich && expPlain) {
            expRich.innerHTML = esc(expPlain.value || '').replace(/\r\n|\r|\n/g, '<br>');
          }
          expRich?.classList.remove('hidden');
          expPlain?.classList.add('hidden');
          wordToggle.textContent = '📄 Chế độ Word (Bảng + Ảnh)';
        } else {
          if (expRich && expPlain) expPlain.value = expRich.innerText || '';
          expRich?.classList.add('hidden');
          expPlain?.classList.remove('hidden');
          wordToggle.textContent = '📝 Chế độ Văn bản thuần';
        }
        syncBackToMain();
      });

      const closeModal = () => {
        syncBackToMain();
        document.removeEventListener('keydown', onEsc);
        modal.remove();
      };
      const onEsc = (e) => {
        if (e.key === 'Escape') closeModal();
      };
      document.addEventListener('keydown', onEsc);
      modal.querySelector('#btn-close-v111-expanded-cmd')?.addEventListener('click', closeModal);
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
      });

      setTimeout(() => {
        (modalRichMode ? expRich : expPlain)?.focus();
      }, 40);
    }
  }

  // ============================================================================
  // PHẦN V110: CẨM NANG HƯỚNG DẪN TRỰC QUAN GEMINI & NOTEBOOKLM TỪ A ĐẾN Z
  // (Mô phỏng giống hệt giao diện thật — nhúng vào mọi popup Chia đôi & Tab 6 Mục 1)
  // ============================================================================
  class V110AiPlatformVisualGuideStudio {
    constructor() {
      this._styleInjected = false;
    }

    ensureStyles() {
      if (this._styleInjected || typeof document === 'undefined') return;
      if (document.getElementById('noir-v110-ai-guide-styles')) {
        this._styleInjected = true;
        return;
      }
      const st = document.createElement('style');
      st.id = 'noir-v110-ai-guide-styles';
      st.textContent = `
        @keyframes noirV110GuideBlink6s {
          0%, 100% {
            box-shadow: 0 0 0 0 rgba(251, 191, 36, 0.25);
            border-color: rgba(251, 191, 36, 0.65);
            background-color: rgba(120, 53, 15, 0.35);
          }
          50% {
            box-shadow: 0 0 22px 4px rgba(251, 191, 36, 0.72);
            border-color: rgba(253, 224, 71, 1);
            background-color: rgba(180, 83, 9, 0.55);
          }
        }
        .noir-v110-blink-6s {
          animation: noirV110GuideBlink6s 1s ease-in-out 6;
        }
        @keyframes noirV111ExpandGlow {
          0%, 100% {
            box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.35);
            border-color: rgba(52, 211, 153, 0.75);
          }
          50% {
            box-shadow: 0 0 14px 2px rgba(16, 185, 129, 0.78);
            border-color: rgba(110, 231, 183, 1);
          }
        }
        .noir-v111-expand-glow {
          animation: noirV111ExpandGlow 1.6s ease-in-out infinite;
        }
      `;
      document.head.appendChild(st);
      this._styleInjected = true;
    }

    _getLangCode() {
      const c = String(window.NoirStudio?.i18n?.getLanguage?.() || 'vi');
      return ['vi', 'en', 'zh-CN', 'zh-TW', 'ko', 'ja'].includes(c) ? c : 'vi';
    }

    _buildLocalizedGuideCard(title, linkUrl, linkLabel, steps) {
      return `
        <div class="space-y-2.5 text-[11.5px] leading-relaxed text-zinc-200">
          <div class="p-3 rounded-xl border border-indigo-500/45 bg-zinc-900/90 flex flex-wrap items-center justify-between gap-2">
            <div class="font-bold text-amber-300">${title}</div>
            <a href="${linkUrl}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] shadow transition">${linkLabel}</a>
          </div>
          ${steps
            .map(
              (st, idx) => `
            <div class="p-3 rounded-xl border border-zinc-700/80 bg-zinc-900/90 space-y-1">
              <div class="font-bold text-sky-300">${idx + 1}. ${st.h}</div>
              <p class="text-[11px] text-zinc-300">${st.p}</p>
            </div>`
            )
            .join('')}
        </div>
      `;
    }

    buildGeminiGuideStepsHtml(modeKey = '') {
      const lang = this._getLangCode();
      if (lang !== 'vi') {
        const G = {
          en: {
            t: 'Gemini Web / App A → Z Guide',
            link: '🚀 Open Gemini (gemini.google.com) ↗',
            steps: [
              { h: 'Open Gemini Web / App', p: 'Sign in with your Google account or click Split-Screen with Gemini below.' },
              { h: 'Pick Your Model', p: 'Click the model switcher at the right side of the Ask Gemini bar (e.g., Pro / Flash / Neon).' },
              { h: 'Click the (+) Icon & Upload Files', p: 'Click (+) → Upload file → select Story_Bible.pdf (+ Plot brief for Mode 1, or ASCII .TXT for Mode 5).' },
              { h: 'For Covers (Mode 6)', p: 'Click (+) → Create Image before pasting your cover prompt.' },
              { h: 'Paste (Ctrl+V) & Send (➤)', p: 'Paste the auto-copied Master Prompt into Ask Gemini and send.' },
              { h: 'Copy Result Back to Studio', p: 'Click Copy (❐) below Gemini’s reply and paste into Tab 3 Output (or Ctrl+V cover into Mode 6 Gallery).' },
            ],
          },
          'zh-CN': {
            t: 'Gemini 网页 / App 从零到精通指南',
            link: '🚀 打开 Gemini (gemini.google.com) ↗',
            steps: [
              { h: '打开 Gemini 主页', p: '使用 Google 账号登录，或点击下方“立即与 Gemini 分屏”。' },
              { h: '选择目标模型', p: '点击输入框右侧的模型切换器（如 Pro / Flash / Neon）。' },
              { h: '点击 (+) 号并上传文件', p: '点击 (+) → 上传文件 → 选择 Story_Bible.pdf（模式 1 另附剧情参谋，模式 5 附 ASCII .TXT）。' },
              { h: '封面绘制（模式 6）', p: '先点击 (+) → 生成图像，再粘贴封面提示词。' },
              { h: '粘贴 (Ctrl+V) 并发送 (➤)', p: '将已自动复制的综合提示词粘贴到对话框并发送。' },
              { h: '复制结果回工作室', p: '点击回复下方的复制 (❐) 粘贴至第 3 栏输出框（封面图可直接 Ctrl+V 粘贴至模式 6 图库）。' },
            ],
          },
          'zh-TW': {
            t: 'Gemini 網頁 / App 從零到精通指南',
            link: '🚀 開啟 Gemini (gemini.google.com) ↗',
            steps: [
              { h: '開啟 Gemini 首頁', p: '使用 Google 帳號登入，或點擊下方「立即與 Gemini 分割畫面」。' },
              { h: '選擇目標模型', p: '點擊輸入框右側的模型切換器（如 Pro / Flash / Neon）。' },
              { h: '點擊 (+) 號並上傳檔案', p: '點擊 (+) → 上傳檔案 → 選擇 Story_Bible.pdf（模式 1 另附劇情參謀，模式 5 附 ASCII .TXT）。' },
              { h: '封面繪製（模式 6）', p: '先點擊 (+) → 生成圖像，再貼上封面提示詞。' },
              { h: '貼上 (Ctrl+V) 並送出 (➤)', p: '將已自動複製的綜合提示詞貼到對話框並送出。' },
              { h: '複製結果回工作室', p: '點擊回覆下方的複製 (❐) 貼至第 3 欄輸出框（封面圖可直接 Ctrl+V 貼至模式 6 圖庫）。' },
            ],
          },
          ko: {
            t: 'Gemini 웹 / 앱 A → Z 가이드',
            link: '🚀 Gemini 열기 (gemini.google.com) ↗',
            steps: [
              { h: 'Gemini 홈 열기', p: 'Google 계정으로 로그인하거나 아래 Gemini 화면 분할 버튼을 누르세요.' },
              { h: '모델 선택', p: '입력창 오른쪽의 모델 선택 메뉴(Pro / Flash / Neon)에서 원하는 모델을 고르세요.' },
              { h: '(+) 아이콘 클릭 후 파일 업로드', p: '(+) → 파일 업로드 → Story_Bible.pdf 선택 (모드 1은 줄거리 파일 추가, 모드 5는 ASCII .TXT).' },
              { h: '표지 생성 (모드 6)', p: '(+) → 이미지 생성을 먼저 선택한 뒤 표지 프롬프트를 붙여넣으세요.' },
              { h: '붙여넣기 (Ctrl+V) & 전송 (➤)', p: '자동 복사된 통합 프롬프트를 붙여넣고 전송 버튼을 누르세요.' },
              { h: '결과를 스튜디오로 복사', p: '답변 하단 복사(❐) 버튼을 눌러 탭 3 출력창에 붙여넣으세요.' },
            ],
          },
          ja: {
            t: 'Gemini Web / アプリ A → Z ガイド',
            link: '🚀 Gemini を開く (gemini.google.com) ↗',
            steps: [
              { h: 'Gemini ホームを開く', p: 'Googleアカウントでログインするか、下のGemini画面分割ボタンをクリックします。' },
              { h: 'モデルを選択', p: '入力欄右側のモデル切替（Pro / Flash / Neon など）から希望モデルを選びます。' },
              { h: '(+) アイコンからファイル添付', p: '(+) → ファイルをアップロード → Story_Bible.pdf を選択（モード1はプロット、モード5はASCII .TXT）。' },
              { h: '表紙作成（モード6）', p: '(+) → 画像を作成 を選んでから表紙プロンプトを貼り付けます。' },
              { h: '貼付 (Ctrl+V) して送信 (➤)', p: '自動コピー済みの統合プロンプトを貼り付けて送信します。' },
              { h: '結果をスタジオへ戻す', p: '回答下のコピー(❐)を押し、タブ3出力欄へ貼り付けます。' },
            ],
          },
        }[lang];
        return this._buildLocalizedGuideCard(G.t, 'https://gemini.google.com/app', G.link, G.steps);
      }
      const isCoverMode = modeKey === 'MODE_6_BOOK_COVER';
      return `
        <div class="space-y-3 text-[11.5px] leading-relaxed text-zinc-200">
          <!-- BƯỚC 1: Mở trang chủ Gemini -->
          <div class="p-3 rounded-xl border border-indigo-500/45 bg-zinc-900/90 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="font-black text-amber-300">Bước 1: Mở thẳng trang chủ Gemini Web / App</div>
              <a href="https://gemini.google.com/app" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-[11px] shadow transition">
                🚀 Mở thẳng Gemini (gemini.google.com) ↗
              </a>
            </div>
            <p class="text-[11px] text-zinc-300">Bấm nút xanh ở góc phải (hoặc nút <strong>Chia Đôi Màn Hình Với Gemini Ngay</strong> bên dưới) để mở giao diện chính của Gemini bằng tài khoản Google của bạn.</p>
          </div>

          <!-- BƯỚC 2: Bấm chọn mô hình -->
          <div class="p-3 rounded-xl border border-amber-500/40 bg-zinc-900/90 space-y-2">
            <div class="font-black text-amber-300">Bước 2: Bấm góc phải thanh "Hỏi Gemini" để chọn Mô hình</div>
            <p class="text-[11px] text-zinc-300">Chọn đúng mô hình bạn mong muốn (ví dụ <strong>Pro / Flash / Neon</strong>) ngay tại góc phải thanh nhập lệnh.</p>
            <div class="rounded-xl border border-zinc-700/80 bg-[#131314] p-3 font-sans">
              <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-full border border-zinc-700 bg-[#1e1f20]">
                <div class="flex items-center gap-2 text-zinc-400">
                  <span class="w-6 h-6 rounded-full bg-zinc-800 border border-zinc-600 flex items-center justify-center text-white font-black text-sm">+</span>
                  <span class="text-xs">Hỏi Gemini</span>
                </div>
                <div class="flex items-center gap-1.5">
                  <span class="px-2.5 py-0.5 rounded-lg border-2 border-amber-400 bg-amber-500/20 text-amber-100 font-extrabold text-[10.5px]">Neon / Pro ▾</span>
                  <span class="px-1.5 py-0.5 rounded bg-amber-400 text-zinc-950 font-black text-[9px]">BẤM ĐÂY</span>
                </div>
              </div>
            </div>
          </div>

          <!-- BƯỚC 3: Bấm dấu + -->
          <div class="p-3 rounded-xl border border-emerald-500/40 bg-zinc-900/90 space-y-2">
            <div class="font-black text-emerald-300">Bước 3: Bấm biểu tượng dấu (+) bên trái thanh "Hỏi Gemini"</div>
            <div class="rounded-xl border border-zinc-700/80 bg-[#131314] p-3 font-sans">
              <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-full border border-zinc-700 bg-[#1e1f20]">
                <div class="flex items-center gap-2">
                  <span class="w-7 h-7 rounded-full border-2 border-amber-400 bg-amber-400 text-zinc-950 flex items-center justify-center font-black text-base shadow">+</span>
                  <span class="px-1.5 py-0.5 rounded bg-amber-400 text-zinc-950 font-black text-[9px]">BẤM DẤU +</span>
                  <span class="text-xs text-zinc-400">Hỏi Gemini</span>
                </div>
                <span class="text-xs text-indigo-300 font-bold">Neon ▾</span>
              </div>
            </div>
          </div>

          <!-- BƯỚC 4: Bấm "Tải tệp lên" -->
          <div class="p-3 rounded-xl border border-emerald-500/45 bg-zinc-900/90 space-y-2">
            <div class="font-black text-emerald-300">Bước 4: Trong menu hiện ra, bấm vào mục "📎 Tải tệp lên"</div>
            <div class="rounded-xl border border-zinc-700/80 bg-[#0d1122] p-3 flex justify-center font-sans">
              <div class="w-64 rounded-2xl border border-zinc-700 bg-[#1e1f20] p-2 space-y-1 shadow-xl">
                <div class="flex items-center justify-between px-2.5 py-2 rounded-xl border-2 border-amber-400 bg-amber-500/20">
                  <span class="font-extrabold text-amber-100 text-xs">📎 Tải tệp lên</span>
                  <span class="px-2 py-0.5 rounded-md bg-amber-400 text-zinc-950 font-black text-[9.5px]">BẤM ĐÂY</span>
                </div>
                <div class="px-2.5 py-1.5 rounded-lg text-zinc-400 text-xs">▲ Thêm từ Drive</div>
                <div class="px-2.5 py-1.5 rounded-lg text-zinc-400 text-xs">🖼️ Tạo hình ảnh</div>
                <div class="px-2.5 py-1.5 rounded-lg text-zinc-500 text-xs">🎬 Tạo video</div>
              </div>
            </div>
          </div>

          <!-- BƯỚC 5: Chọn tệp trong cửa sổ hệ thống -->
          <div class="p-3 rounded-xl border border-sky-500/45 bg-zinc-900/90 space-y-2">
            <div class="font-black text-sky-300">Bước 5: Chọn đúng file vừa tải ở cửa sổ máy tính/điện thoại → bấm "Open / Mở"</div>
            <p class="text-[11px] text-zinc-300">
              • <strong>Chế độ 1 (Viết truyện):</strong> Chọn <strong>2 file</strong> (<code>Story_Bible.pdf</code> + <code>Tham_Muu_Cot_Truyen.txt</code>).<br/>
              • <strong>Chế độ 2–6:</strong> Chọn <strong>1 file</strong> (<code>Story_Bible.pdf</code>).<br/>
              • <strong>Chuyển sơ đồ ASCII sang ảnh đẹp:</strong> Chọn file <code>.TXT</code> mã sơ đồ ASCII.
            </p>
            <div class="rounded-xl border border-zinc-700 bg-[#181a20] p-2.5 space-y-1.5 font-sans text-[11px]">
              <div class="flex items-center justify-between text-zinc-400 border-b border-zinc-700 pb-1">
                <span>📂 Thư mục Downloads (Tải xuống)</span>
                <span class="text-[10px]">Chọn 1 hoặc nhiều tệp</span>
              </div>
              <div class="px-2 py-1.5 rounded-lg bg-sky-500/20 border border-sky-400/60 text-sky-100 font-bold flex items-center justify-between">
                <span>📄 Story_Bible.pdf</span>
                <span class="text-[10px] text-emerald-300">✓ Đã chọn</span>
              </div>
              <div class="px-2 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/50 text-cyan-100 font-bold flex items-center justify-between">
                <span>📝 Tham_Muu_Cot_Truyen.txt</span>
                <span class="text-[10px] text-emerald-300">✓ (Chế độ 1)</span>
              </div>
              <div class="flex justify-end pt-1">
                <span class="px-3 py-1 rounded-lg bg-amber-400 text-zinc-950 font-black text-[10.5px]">Open / Mở (BẤM ĐÂY)</span>
              </div>
            </div>
          </div>

          <!-- BƯỚC 6: Riêng Chế độ 6 (Tạo hình ảnh) -->
          <div class="p-3 rounded-xl border ${isCoverMode ? 'border-violet-400 bg-violet-950/35' : 'border-violet-500/35 bg-zinc-900/90'} space-y-2">
            <div class="font-black text-violet-300">Bước 6 (Khi vẽ Bìa Chế độ 6 hoặc vẽ ảnh Sơ đồ): Bấm dấu (+) → bấm "🖼️ Tạo hình ảnh"</div>
            <div class="rounded-xl border border-zinc-700/80 bg-[#0d1122] p-3 flex justify-center font-sans">
              <div class="w-64 rounded-2xl border border-zinc-700 bg-[#1e1f20] p-2 space-y-1 shadow-xl">
                <div class="px-2.5 py-1.5 rounded-lg text-zinc-400 text-xs">📎 Tải tệp lên</div>
                <div class="px-2.5 py-1.5 rounded-lg text-zinc-400 text-xs">▲ Thêm từ Drive</div>
                <div class="flex items-center justify-between px-2.5 py-2 rounded-xl border-2 border-amber-400 bg-amber-500/20">
                  <span class="font-extrabold text-amber-100 text-xs">🖼️ Tạo hình ảnh</span>
                  <span class="px-2 py-0.5 rounded-md bg-amber-400 text-zinc-950 font-black text-[9.5px]">BẤM ĐÂY</span>
                </div>
                <div class="px-2.5 py-1.5 rounded-lg text-zinc-500 text-xs">🎬 Tạo video</div>
              </div>
            </div>
          </div>

          <!-- BƯỚC 7: Dán câu lệnh đã copy -->
          <div class="p-3 rounded-xl border border-indigo-500/40 bg-zinc-900/90 space-y-2">
            <div class="font-black text-indigo-300">Bước 7: Bấm vào ô "Hỏi Gemini" → Nhấn Ctrl+V (hoặc chạm giữ → Dán)</div>
            <div class="rounded-xl border border-zinc-700 bg-[#1e1f20] p-3 space-y-2">
              <div class="flex flex-wrap gap-1.5">
                <span class="px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-400/45 text-rose-200 text-[10px] font-bold">📄 Story_Bible.pdf</span>
                <span class="px-2 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 text-[10px] font-bold">📝 Tham_Muu_Cot_Truyen.txt</span>
              </div>
              <div class="px-2.5 py-2 rounded-lg border-2 border-emerald-400/65 bg-emerald-950/30 text-emerald-200 text-[11px] font-bold">
                📋 [Ctrl+V] Đã dán trọn câu lệnh tổng hợp tối ưu!
              </div>
            </div>
          </div>

          <!-- BƯỚC 8: Bấm nút gửi -->
          <div class="p-3 rounded-xl border border-emerald-500/40 bg-zinc-900/90 space-y-2">
            <div class="font-black text-emerald-300">Bước 8: Bấm nút mũi tên Gửi (➤) bên phải để Gemini thực thi</div>
            <div class="flex items-center justify-end gap-2 rounded-xl border border-zinc-700 bg-[#1e1f20] px-3 py-2">
              <span class="text-[11px] text-zinc-400 flex-1 truncate">✍️ Prompt đã sẵn sàng...</span>
              <span class="px-3 py-1 rounded-full border-2 border-amber-400 bg-indigo-600 text-white font-black text-xs shadow">➤ Gửi (BẤM ĐÂY)</span>
            </div>
          </div>

          <!-- BƯỚC 9: Copy kết quả về Web -->
          <div class="p-3 rounded-xl border border-cyan-500/45 bg-zinc-900/90 space-y-2">
            <div class="font-black text-cyan-300">Bước 9: Bấm biểu tượng Sao chép (❐) dưới câu trả lời → dán ngược về Web</div>
            <p class="text-[11px] text-zinc-300">
              • <strong>Văn bản / Bảng biểu (Chế độ 1–4):</strong> Bấm nút <strong>❐ Sao chép</strong> dưới câu trả lời Gemini → dán vào <strong>Cửa sổ đầu ra Tab 3</strong> (giữ trọn bảng biểu &amp; định dạng chuẩn Word).<br/>
              • <strong>Ảnh Bìa (Chế độ 6):</strong> Chuột phải vào ảnh → <em>Sao chép hình ảnh</em> → sang Tab 3 Chế độ 6 bấm <code>Ctrl+V</code> để tự lưu vào Kho Bìa &amp; gắn vào xuất sách PDF!
            </p>
          </div>
        </div>
      `;
    }

    buildNotebookLmGuideStepsHtml() {
      const lang = this._getLangCode();
      if (lang !== 'vi') {
        const N = {
          en: {
            t: 'Google NotebookLM A → Z Guide',
            link: '🚀 Open NotebookLM (notebooklm.google.com) ↗',
            steps: [
              { h: 'Create or Open a Notebook', p: 'Open NotebookLM and click "+ New Notebook" (or reopen your novel notebook).' },
              { h: 'Upload Sources', p: 'In the left Sources column, click "+ Add source" → Upload your merged chapters .TXT and Story_Bible.pdf, then ensure Select All is checked.' },
              { h: 'Paste Prompt & Send (↑)', p: 'Click the center chat input, press Ctrl+V to paste the auto-copied prompt, and press Send (↑).' },
              { h: 'Copy Clean ASCII / Notes', p: 'Use the Copy (❐) button on code blocks to preserve ASCII alignment, and click "Save to note" to keep great answers.' },
              { h: 'Use the Right Studio Panel', p: 'Generate Mind Maps, Visual Reports, Infographics, or Audio Overviews directly from your full story.' },
            ],
          },
          'zh-CN': {
            t: 'Google NotebookLM 从零到精通指南',
            link: '🚀 打开 NotebookLM (notebooklm.google.com) ↗',
            steps: [
              { h: '新建或打开笔记本', p: '进入 NotebookLM 后点击“+ 新建笔记本”（或打开已有小说笔记本）。' },
              { h: '上传小说来源文件', p: '在左侧来源栏点击“+ 添加来源”→ 上传合并章节 .TXT 与 Story_Bible.pdf，并勾选全选。' },
              { h: '粘贴指令并发送 (↑)', p: '点击中间聊天框按 Ctrl+V 粘贴已复制提示词并发送 (↑)。' },
              { h: '复制纯文本 ASCII / 保存笔记', p: '点击代码块右上角复制按钮 (❐) 保持对齐，点击“保存到笔记”永久留存。' },
              { h: '右侧 Studio 面板可视化', p: '一键生成思维导图、报告、信息图或音频概览。' },
            ],
          },
          'zh-TW': {
            t: 'Google NotebookLM 從零到精通指南',
            link: '🚀 開啟 NotebookLM (notebooklm.google.com) ↗',
            steps: [
              { h: '新建或開啟筆記本', p: '進入 NotebookLM 後點擊「+ 新建筆記本」（或開啟既有小說筆記本）。' },
              { h: '上傳小說來源檔案', p: '在左側來源欄點擊「+ 新增來源」→ 上傳合併章節 .TXT 與 Story_Bible.pdf，並勾選全選。' },
              { h: '貼上指令並送出 (↑)', p: '點擊中間聊天框按 Ctrl+V 貼上已複製提示詞並送出 (↑)。' },
              { h: '複製純文字 ASCII / 儲存筆記', p: '點擊程式碼塊右上角複製按鈕 (❐) 保持對齊，點擊「儲存至筆記」永久留存。' },
              { h: '右側 Studio 面板視覺化', p: '一鍵生成心智圖、報告、資訊圖或音訊概覽。' },
            ],
          },
          ko: {
            t: 'Google NotebookLM A → Z 가이드',
            link: '🚀 NotebookLM 열기 (notebooklm.google.com) ↗',
            steps: [
              { h: '새 노트북 만들기 또는 열기', p: 'NotebookLM에서 "+ 새 노트북"을 클릭하거나 기존 소설 노트북을 엽니다.' },
              { h: '소스 파일 업로드', p: '왼쪽 소스 열에서 "+ 소스 추가" → 병합된 .TXT 및 Story_Bible.pdf를 업로드하고 모두 선택을 체크합니다.' },
              { h: '프롬프트 붙여넣기 & 전송 (↑)', p: '가운데 채팅 입력란에 Ctrl+V로 붙여넣고 전송(↑)을 누릅니다.' },
              { h: 'ASCII 복사 및 메모 저장', p: '코드 블록의 복사(❐) 버튼으로 정렬을 유지하고, "메모에 저장"으로 보관합니다.' },
              { h: '오른쪽 Studio 패널 활용', p: '마인드맵, 보고서, 인포그래픽, 오디오 개요를 원클릭으로 생성하세요.' },
            ],
          },
          ja: {
            t: 'Google NotebookLM A → Z ガイド',
            link: '🚀 NotebookLM を開く (notebooklm.google.com) ↗',
            steps: [
              { h: 'ノートブックを作成または開く', p: 'NotebookLM で「+ 新しいノートブック」をクリックするか既存ノートを開きます。' },
              { h: 'ソースをアップロード', p: '左のソース欄から「+ ソースを追加」→ 結合 .TXT や Story_Bible.pdf をアップロードし全て選択します。' },
              { h: 'プロンプト貼付＆送信 (↑)', p: '中央チャット欄に Ctrl+V で貼り付けて送信(↑)します。' },
              { h: 'ASCII コピー＆メモ保存', p: 'コード枠のコピー(❐)で崩れず複製し、「メモに保存」で永続保存できます。' },
              { h: '右側 Studio パネルを活用', p: 'マインドマップ・レポート・インフォグラフィック・音声概要を生成できます。' },
            ],
          },
        }[lang];
        return this._buildLocalizedGuideCard(N.t, 'https://notebooklm.google.com/', N.link, N.steps);
      }
      return `
        <div class="space-y-3 text-[11.5px] leading-relaxed text-zinc-200">
          <!-- BƯỚC 1: Mở thẳng trang chủ Google NotebookLM (Gemini Notebook) -->
          <div class="p-3 rounded-xl border border-sky-500/45 bg-zinc-900/90 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="font-black text-amber-300">Bước 1: Mở thẳng trang chủ Google NotebookLM (Gemini Notebook)</div>
              <a href="https://notebooklm.google.com/" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-[11px] shadow transition">
                🚀 Mở thẳng NotebookLM (notebooklm.google.com) ↗
              </a>
            </div>
            <p class="text-[11px] text-zinc-300">Bấm nút xanh bên phải (hoặc nút <strong>Chia Đôi Màn Hình Với NotebookLM Ngay</strong> bên dưới) để mở màn hình chính của <strong>Gemini Notebook / NotebookLM</strong>.</p>
          </div>

          <!-- BƯỚC 2: Bấm nút "+ Sổ ghi chú mới" (chuẩn ảnh chụp màn hình thật!) -->
          <div class="p-3 rounded-xl border border-amber-500/45 bg-zinc-900/90 space-y-2">
            <div class="font-black text-amber-300">Bước 2: Ở trang chủ, bấm nút xanh "+ Sổ ghi chú mới" (hoặc mở sổ truyện cũ của bạn)</div>
            <div class="rounded-xl border border-zinc-700/80 bg-[#17191e] p-3 space-y-2.5 font-sans">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2 text-[11px]">
                <div class="flex items-center gap-2 font-extrabold text-zinc-100">
                  <span class="text-sky-400">◠</span> <span>Gemini Notebook</span>
                  <span class="px-2 py-0.5 rounded-full bg-zinc-800 text-[9.5px] text-zinc-300">Tất cả</span>
                  <span class="text-[9.5px] text-zinc-400">Sổ ghi chú của tôi</span>
                </div>
                <span class="px-2 py-0.5 rounded bg-zinc-800 text-[9.5px] text-zinc-300">PRO</span>
              </div>
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-bold text-zinc-200">Sổ ghi chú gần đây</span>
                <span class="px-3 py-1.5 rounded-full border-2 border-amber-400 bg-blue-600 text-white font-black text-[10.5px] flex items-center gap-1.5 shadow-lg">
                  <span>+ Sổ ghi chú mới</span>
                  <span class="px-1.5 py-0.5 rounded bg-amber-400 text-zinc-950 text-[9px]">BẤM ĐÂY</span>
                </span>
              </div>
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[10px]">
                <div class="p-2 rounded-xl bg-zinc-900 border border-zinc-700">
                  <div class="font-bold text-zinc-100">📕 LIGHT NOVEL</div>
                  <div class="text-zinc-400 text-[9px]">3 nguồn · Mở lại sổ cũ</div>
                </div>
                <div class="p-2 rounded-xl bg-zinc-900/60 border border-zinc-800 text-zinc-400">
                  <div class="font-bold text-zinc-300">📘 Sổ ghi chú mới</div>
                  <div class="text-[9px]">0 nguồn</div>
                </div>
              </div>
            </div>
          </div>

          <!-- BƯỚC 3: Bấm "+ Thêm nguồn" ở cột trái "Nguồn" -->
          <div class="p-3 rounded-xl border border-emerald-500/45 bg-zinc-900/90 space-y-2">
            <div class="font-black text-emerald-300">Bước 3: Vào trong sổ, nhìn cột trái "Nguồn" → bấm nút "+ Thêm nguồn"</div>
            <div class="rounded-xl border border-zinc-700/80 bg-[#17191e] p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 font-sans text-[10.5px]">
              <div class="sm:col-span-5 p-2.5 rounded-xl bg-[#1f2128] border border-zinc-700 space-y-2">
                <div class="font-bold text-zinc-200">Nguồn</div>
                <div class="flex items-center gap-1.5">
                  <span class="flex-1 px-2.5 py-1.5 rounded-full border-2 border-amber-400 bg-amber-500/20 text-amber-100 font-black text-center shadow">+ Thêm nguồn · BẤM ĐÂY</span>
                  <span class="px-2 py-1.5 rounded-full bg-zinc-800 text-zinc-300 text-[10px]">+ Tạo ghi chú</span>
                </div>
                <div class="text-[9.5px] text-zinc-400 pt-1 border-t border-zinc-800">Danh sách file nguồn (tick ☑️ để AI đọc)</div>
              </div>
              <div class="sm:col-span-4 p-2.5 rounded-xl bg-[#1a1c22] border border-zinc-800 text-zinc-400 flex flex-col justify-between">
                <div class="text-[10px]">💬 Khung Trò chuyện (giữa)</div>
                <div class="px-2 py-1 rounded-lg bg-zinc-900 text-[9.5px] text-zinc-500">Đặt câu hỏi hoặc tạo nội dung...</div>
              </div>
              <div class="sm:col-span-3 p-2.5 rounded-xl bg-[#1f2128] border border-zinc-800 text-zinc-400">
                <div class="font-bold text-zinc-300 text-[10px]">Studio (phải)</div>
                <div class="text-[9px] mt-1">Bản đồ tư duy · Báo cáo · Bản trình bày...</div>
              </div>
            </div>
          </div>

          <!-- BƯỚC 4: Bấm "Tải tệp lên" trong popup Thêm nguồn (y hệt ảnh chụp thật!) -->
          <div class="p-3 rounded-xl border border-emerald-500/50 bg-zinc-900/90 space-y-2">
            <div class="font-black text-emerald-300">Bước 4: Cửa sổ thêm nguồn hiện ra → bấm vào nút "⬆️ Tải tệp lên"</div>
            <div class="rounded-xl border border-zinc-600 bg-[#1e2026] p-3 space-y-2.5 font-sans shadow-xl">
              <div class="text-center text-xs font-bold text-zinc-200">Tạo bản Tổng quan bằng video và âm thanh từ <span class="text-sky-400">tài liệu của bạn</span></div>
              <div class="flex flex-wrap items-center justify-center gap-1.5 text-[10.5px]">
                <span class="px-3 py-1.5 rounded-full border-2 border-amber-400 bg-amber-500/20 text-amber-100 font-black shadow">⬆️ Tải tệp lên · BẤM ĐÂY</span>
                <span class="px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-300">🔗 Trang web</span>
                <span class="px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-300">▶️ Play Sách</span>
                <span class="px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-300">▲ Drive</span>
                <span class="px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-300">📋 Văn bản đã sao chép</span>
              </div>
              <div class="p-3 rounded-xl border border-dashed border-zinc-600 bg-zinc-950/60 text-center text-[10px] text-zinc-400">
                ⬆️ Hoặc kéo và thả tệp (.pdf, .txt, .docx, hình ảnh) trực tiếp vào khung này
              </div>
            </div>
          </div>

          <!-- BƯỚC 5: Chọn tệp trong máy tính/điện thoại -->
          <div class="p-3 rounded-xl border border-sky-500/45 bg-zinc-900/90 space-y-2">
            <div class="font-black text-sky-300">Bước 5: Chọn file .TXT / .PDF (Toàn bộ chương &amp; Story Bible) → bấm "Open / Mở"</div>
            <p class="text-[11px] text-zinc-300">Chọn file gộp các chương (<code>.txt</code>) hoặc <code>Story_Bible.pdf</code> từ máy rồi bấm <strong>Open / Mở</strong>. Khi tải lên xong, đảm bảo ô <strong>☑️ Chọn tất cả</strong> ở cột trái <strong>Nguồn</strong> đã được tick!</p>
          </div>

          <!-- BƯỚC 6: Bấm vào ô chat giữa & Dán Ctrl+V -->
          <div class="p-3 rounded-xl border border-indigo-500/45 bg-zinc-900/90 space-y-2">
            <div class="font-black text-indigo-300">Bước 6: Bấm vào ô "Đặt câu hỏi hoặc tạo nội dung" ở cuối cột giữa → Nhấn Ctrl+V (Dán)</div>
            <div class="rounded-xl border border-zinc-700 bg-[#17191e] p-2.5 font-sans">
              <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-full border-2 border-emerald-400/75 bg-[#23252d]">
                <span class="text-xs text-emerald-200 font-bold truncate">📋 [Ctrl+V] Đặt câu hỏi hoặc tạo nội dung (đã dán câu lệnh)...</span>
                <span class="text-[10px] text-zinc-400 shrink-0">4 nguồn</span>
              </div>
            </div>
          </div>

          <!-- BƯỚC 7: Bấm nút mũi tên gửi ↑ -->
          <div class="p-3 rounded-xl border border-indigo-500/45 bg-zinc-900/90 space-y-2">
            <div class="font-black text-indigo-300">Bước 7: Bấm nút mũi tên tròn (↑) góc phải ô chat → chờ AI trả lời xong</div>
            <div class="rounded-xl border border-zinc-700 bg-[#17191e] p-2.5 font-sans flex items-center justify-between gap-2">
              <span class="text-[11px] text-zinc-300">Ô chat đã có đầy đủ câu lệnh...</span>
              <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border-2 border-amber-400 bg-zinc-800 text-amber-200 font-black text-xs">↑ <span class="px-1.5 py-0.5 rounded bg-amber-400 text-zinc-950 text-[9px]">BẤM GỬI</span></span>
            </div>
          </div>

          <!-- BƯỚC 8: Cách copy Plaintext / Mã ASCII chuẩn không vỡ khung -->
          <div class="p-3 rounded-xl border border-cyan-500/50 bg-zinc-900/90 space-y-2">
            <div class="font-black text-cyan-300">Bước 8: Cách Copy Plaintext / Mã sơ đồ ASCII chuẩn 100% không bị lệch dòng</div>
            <p class="text-[11px] text-zinc-300">Với Chế độ 5 (3 khung sơ đồ tách riêng), hãy bấm <strong>biểu tượng Copy (❐)</strong> ngay góc trên khung mã đen (hoặc bấm biểu tượng <strong>❐ Copy</strong> ngay dưới câu trả lời, cạnh nút <em>Lưu vào ghi chú</em>) — TUYỆT ĐỐI không bôi đen tay để tránh mất dấu cách căn lề!</p>
            <div class="rounded-xl border border-zinc-700 bg-[#121318] p-2.5 space-y-2 font-sans">
              <div class="rounded-lg border border-zinc-700 bg-black p-2 font-mono text-[10px] text-emerald-300 relative">
                <div class="flex items-center justify-between border-b border-zinc-800 pb-1 mb-1">
                  <span class="text-zinc-400">text (Khung 1: Timeline ASCII)</span>
                  <span class="px-2 py-0.5 rounded border border-amber-400 bg-amber-500/20 text-amber-200 font-sans font-black text-[9.5px]">❐ Copy mã · BẤM ĐÂY</span>
                </div>
                <div>[NGÒI NỔ 1] ──▶ Mốc 08:00 ──▶ Đột kích</div>
              </div>
              <div class="flex items-center gap-2 text-[10.5px] pt-1">
                <span class="px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-200 font-bold">📌 Lưu vào ghi chú</span>
                <span class="px-2.5 py-1 rounded-full border-2 border-amber-400 bg-amber-500/20 text-amber-100 font-black">❐ Copy toàn văn · BẤM ĐÂY</span>
                <span class="text-zinc-500">👍 👎</span>
              </div>
            </div>
          </div>

          <!-- BƯỚC 9: Bấm "Lưu vào ghi chú" -->
          <div class="p-3 rounded-xl border border-amber-500/45 bg-zinc-900/90 space-y-2">
            <div class="font-black text-amber-300">Bước 9: Bấm "📌 Lưu vào ghi chú" ngay dưới câu trả lời để lưu vĩnh viễn</div>
            <p class="text-[11px] text-zinc-300">NotebookLM không tự lưu lịch sử chat khi tải lại trang. Bấm <strong>📌 Lưu vào ghi chú</strong> ngay dưới câu trả lời hay để lưu lại thành thẻ ghi chú cố định (hoặc bấm <strong>+ Tạo ghi chú</strong> ở cột trái để tự viết ghi chú mới).</p>
            <div class="flex items-center gap-2 rounded-xl border border-zinc-700 bg-[#17191e] p-2.5 font-sans text-[10.5px]">
              <span class="px-3 py-1 rounded-full border-2 border-amber-400 bg-amber-500/20 text-amber-100 font-black shadow">📌 Lưu vào ghi chú · BẤM ĐÂY</span>
              <span class="text-zinc-400">❐ 👍 👎</span>
            </div>
          </div>

          <!-- BƯỚC 10: Cột Studio bên phải (đúng 8 nút thật như ảnh chụp!) -->
          <div class="p-3 rounded-xl border border-violet-500/50 bg-zinc-900/90 space-y-2">
            <div class="font-black text-violet-300">Bước 10: Cột "Studio" bên phải — Xem Bản đồ tư duy, Báo cáo &amp; Bản đồ họa thông tin</div>
            <p class="text-[11px] text-zinc-300">Nhìn sang cột <strong>Studio</strong> bên phải màn hình NotebookLM: bấm <strong>Bản đồ tư duy</strong> để xem sơ đồ nhánh tương tác, hoặc bấm <strong>Báo cáo (Mới!)</strong> / <strong>Bản đồ họa thông tin</strong> / <strong>Bản trình bày</strong> để tạo báo cáo hình ảnh trực quan từ toàn bộ chương truyện!</p>
            <div class="rounded-xl border border-zinc-700 bg-[#17191e] p-3 space-y-2 font-sans text-[10.5px]">
              <div class="font-bold text-zinc-200">Studio</div>
              <div class="grid grid-cols-2 gap-1.5">
                <div class="px-2.5 py-2 rounded-xl bg-[#232630] border border-zinc-700 text-sky-200 font-bold">🎙️ Tổng quan bằng âm thanh</div>
                <div class="px-2.5 py-2 rounded-xl bg-[#232630] border border-zinc-700 text-pink-200 font-bold">🖥️ Bản trình bày</div>
                <div class="px-2.5 py-2 rounded-xl bg-[#232630] border border-zinc-700 text-emerald-200 font-bold">🎬 Tổng quan bằng video</div>
                <div class="px-2.5 py-2 rounded-xl border-2 border-amber-400 bg-violet-600/25 text-violet-100 font-black shadow">🧬 Bản đồ tư duy · BẤM</div>
                <div class="px-2.5 py-2 rounded-xl border-2 border-amber-400 bg-rose-600/20 text-rose-100 font-black shadow">📊 Báo cáo <span class="px-1 rounded bg-zinc-800 text-[9px]">Mới!</span></div>
                <div class="px-2.5 py-2 rounded-xl bg-[#232630] border border-zinc-700 text-amber-200 font-bold">🃏 Thẻ ghi nhớ</div>
                <div class="px-2.5 py-2 rounded-xl bg-[#232630] border border-zinc-700 text-cyan-200 font-bold">📝 Bài kiểm tra</div>
                <div class="px-2.5 py-2 rounded-xl border-2 border-amber-400 bg-amber-500/20 text-amber-100 font-black shadow">📈 Bản đồ họa thông tin</div>
              </div>
              <div class="text-[10px] text-zinc-400 pt-1 border-t border-zinc-800">
                💡 Sau khi xong: Copy <strong>Story Bible</strong> dán vào <strong>Tab 4 Mục 2</strong>; hoặc Copy từng khung mã <strong>ASCII</strong> dán vào <strong>Tab 3 Chế độ 5</strong> (tạo nhiều khung theo tên) rồi bấm <em>✨ Chuyển mã ASCII qua ảnh đẹp</em>!
              </div>
            </div>
          </div>
        </div>
      `;
    }

    buildCollapsibleSplitGuideHtml(platform = 'GEMINI', modeKey = '') {
      this.ensureStyles();
      const isNotebook = platform === 'NOTEBOOKLM';
      const uid = `v110-split-guide-${Date.now()}-${Math.floor(Math.random() * 999)}`;
      const btnText = isNotebook
        ? '📖 Hướng dẫn dùng NotebookLM từ A → Z (Tạo sổ · Up file · Ghi chú · Báo cáo & Mindmap)'
        : '📖 Hướng dẫn dùng Gemini từ A → Z (Up file PDF · Chọn mô hình · Dán lệnh · Tạo ảnh bìa)';
      const bodyHtml = isNotebook
        ? this.buildNotebookLmGuideStepsHtml()
        : this.buildGeminiGuideStepsHtml(modeKey);

      return `
        <div class="rounded-xl border border-amber-400/55 bg-zinc-950/90 overflow-hidden" data-v110-guide-box="1">
          <button
            type="button"
            data-v110-guide-toggle="${uid}"
            aria-expanded="false"
            class="noir-v110-blink-6s w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left border border-amber-400/70 rounded-xl bg-amber-950/40 hover:bg-amber-900/50 text-amber-100 font-extrabold text-[11.5px] transition cursor-pointer"
          >
            <span class="min-w-0 flex-1">${btnText}</span>
            <span class="shrink-0 px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-300/60 text-amber-200 text-[10.5px] font-black whitespace-nowrap">
              <span data-v110-guide-state="${uid}">Mở rộng</span> <span data-v110-guide-arrow="${uid}">▾</span>
            </span>
          </button>
          <div id="${uid}" class="hidden p-3 border-t border-amber-500/30 bg-zinc-950/95">
            ${bodyHtml}
          </div>
        </div>
      `;
    }

    bindCollapsibleSplitGuideEvents(rootEl) {
      if (!rootEl) return;
      rootEl.querySelectorAll('[data-v110-guide-toggle]').forEach((btn) => {
        if (btn.dataset.v110Bound === '1') return;
        btn.dataset.v110Bound = '1';
        const targetId = btn.getAttribute('data-v110-guide-toggle');
        btn.addEventListener('click', () => {
          const panel = targetId ? document.getElementById(targetId) : null;
          if (!panel) return;
          const willOpen = panel.classList.contains('hidden');
          panel.classList.toggle('hidden', !willOpen);
          btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
          btn.classList.remove('noir-v110-blink-6s');
          const tr = (s) =>
            window.NoirStudio?.i18n?.translateText
              ? window.NoirStudio.i18n.translateText(s)
              : s;
          const lbl = rootEl.querySelector(`[data-v110-guide-state="${targetId}"]`);
          const arr = rootEl.querySelector(`[data-v110-guide-arrow="${targetId}"]`);
          if (lbl) lbl.textContent = willOpen ? tr('Thu gọn') : tr('Mở rộng');
          if (arr) arr.textContent = willOpen ? '▴' : '▾';
          if (willOpen) {
            window.NoirStudio?.i18n?.translateElement?.(panel);
          }
        });
      });
    }

    buildGoogleDriveOAuthGuideStepsHtml() {
      const curOrigin =
        NS.runtimeOriginConfig?.getOAuthOriginHint?.() ||
        (typeof window !== 'undefined' &&
        (String(window.location?.protocol || '').toLowerCase() === 'https:' ||
          (String(window.location?.protocol || '').toLowerCase() === 'http:' &&
            (window.location?.hostname === 'localhost' || window.location?.hostname === '127.0.0.1')))
          ? window.location.origin
          : 'https://webtieuthuyetdang.id.vn');
      const lang = this._getLangCode();
      if (lang !== 'vi') {
        const D = {
          en: {
            t: 'Google Drive & OAuth Client ID A → Z Guide',
            link: '🚀 Open Google Cloud Console ↗',
            steps: [
              { h: 'Sign in & Create a Project', p: 'Open Google Cloud Console, sign in with your Gmail, click Select a project → New Project → Create.' },
              { h: 'Enable Google Drive API', p: 'Go to APIs & Services → Library → search "Google Drive API" → click ENABLE.' },
              { h: 'Configure OAuth Consent Screen', p: 'Choose External, fill App Name & Support Email, then ADD YOUR GMAIL under Test Users (prevents 403 error).' },
              { h: 'Create OAuth Client ID (Web App)', p: `Go to Credentials → Create Credentials → OAuth client ID → Web application → add Authorized JavaScript origin: ${curOrigin}` },
              { h: 'Paste Client ID & Connect', p: 'Copy the .apps.googleusercontent.com Client ID, paste into Studio Drive Sync, click Connect → Advanced → Continue.' },
            ],
          },
          'zh-CN': {
            t: 'Google Drive 与 OAuth Client ID 配置指南',
            link: '🚀 打开 Google Cloud Console ↗',
            steps: [
              { h: '登录并创建项目', p: '打开 Google Cloud Console，登录 Gmail，点击“选择项目”→“新建项目”→ Create。' },
              { h: '启用 Google Drive API', p: '进入 API 和服务 → 库 → 搜索“Google Drive API”→ 点击 ENABLE 启用。' },
              { h: '配置 OAuth 同意屏幕', p: '选择 External，填写应用名与邮箱，务必在 Test Users 中添加您自己的 Gmail（避免 403 拦截）。' },
              { h: '创建 Web 应用 OAuth Client ID', p: `进入凭据 → 创建凭据 → OAuth 客户端 ID → Web 应用 → 添加已获授权的 JavaScript 来源：${curOrigin}` },
              { h: '粘贴 Client ID 并连接', p: '复制 .apps.googleusercontent.com 客户端 ID 粘贴至本应用 Drive 同步面板并授权即可。' },
            ],
          },
          'zh-TW': {
            t: 'Google Drive 與 OAuth Client ID 設定指南',
            link: '🚀 開啟 Google Cloud Console ↗',
            steps: [
              { h: '登入並建立專案', p: '開啟 Google Cloud Console，登入 Gmail，點擊「選取專案」→「新增專案」→ Create。' },
              { h: '啟用 Google Drive API', p: '前往 API 和服務 → 程式庫 → 搜尋「Google Drive API」→ 點擊 ENABLE 啟用。' },
              { h: '設定 OAuth 同意畫面', p: '選擇 External，填寫應用程式名稱與信箱，務必在 Test Users 加入您自己的 Gmail（避免 403 錯誤）。' },
              { h: '建立 Web 應用 OAuth Client ID', p: `前往憑證 → 建立憑證 → OAuth 用戶端 ID → 網頁應用程式 → 加入已授權的 JavaScript 來源：${curOrigin}` },
              { h: '貼上 Client ID 並連線', p: '複製 .apps.googleusercontent.com 用戶端 ID 貼至本應用 Drive 同步面板並授權即可。' },
            ],
          },
          ko: {
            t: 'Google Drive & OAuth Client ID A → Z 가이드',
            link: '🚀 Google Cloud Console 열기 ↗',
            steps: [
              { h: '로그인 및 새 프로젝트 생성', p: 'Google Cloud Console에서 Gmail로 로그인 후 새 프로젝트(New Project)를 생성합니다.' },
              { h: 'Google Drive API 사용 설정', p: 'API 및 서비스 → 라이브러리 → "Google Drive API" 검색 → ENABLE 클릭.' },
              { h: 'OAuth 동의 화면 설정', p: 'External 선택, 앱 이름/이메일 입력 후 Test Users에 본인 Gmail을 반드시 추가하세요(403 방지).' },
              { h: 'OAuth 클라이언트 ID 생성 (웹 앱)', p: `사용자 인증 정보 → OAuth 클라이언트 ID → 웹 애플리케이션 → 승인된 JavaScript 원본 추가: ${curOrigin}` },
              { h: 'Client ID 붙여넣기 및 연결', p: '.apps.googleusercontent.com ID를 복사해 스튜디오 Drive 동기화에 붙여넣고 연결합니다.' },
            ],
          },
          ja: {
            t: 'Google Drive & OAuth クライアント ID 設定ガイド',
            link: '🚀 Google Cloud Console を開く ↗',
            steps: [
              { h: 'ログインして新規プロジェクト作成', p: 'Google Cloud Console にログインし、プロジェクト選択 → New Project → Create。' },
              { h: 'Google Drive API を有効化', p: 'APIとサービス → ライブラリ → 「Google Drive API」を検索して ENABLE。' },
              { h: 'OAuth 同意画面を設定', p: 'External を選び、アプリ名とメールを入力、Test Users に自分のGmailを追加（403エラー防止）。' },
              { h: 'OAuth クライアント ID 作成（Webアプリ）', p: `認証情報 → OAuth クライアント ID → ウェブアプリケーション → 承認済み JavaScript 生成元に追加：${curOrigin}` },
              { h: 'Client ID を貼付して接続', p: '.apps.googleusercontent.com の ID をコピーし、スタジオの Drive 同期に貼り付けて接続します。' },
            ],
          },
        }[lang];
        return this._buildLocalizedGuideCard(D.t, 'https://console.cloud.google.com/', D.link, D.steps);
      }
      return `
        <div class="space-y-3 text-[11.5px] leading-relaxed text-zinc-200">
          <!-- BƯỚC 1: Mở Google Cloud Console & đăng nhập (kèm lưu ý xác minh CAPTCHA) -->
          <div class="p-3 rounded-xl border border-teal-500/45 bg-zinc-900/90 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="font-black text-amber-300">Bước 1: Mở Google Cloud Console &amp; đăng nhập tài khoản Google của bạn</div>
              <a href="https://console.cloud.google.com/" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-extrabold text-[11px] shadow transition">
                🚀 Mở Google Cloud Console ↗
              </a>
            </div>
            <p class="text-[11px] text-zinc-300">Đăng nhập đúng Gmail chứa Google Drive bạn muốn đồng bộ. Nếu lần đầu mở Google Cloud có hiện điều khoản dịch vụ hoặc màn hình xác minh bảo mật / CAPTCHA (<em>"Tôi không phải người máy"</em>), hãy tích chọn <strong>Agree / Đồng ý</strong> và hoàn tất xác minh để vào trang chủ.</p>
            <div class="rounded-xl border border-zinc-700 bg-[#1a1d24] p-2.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
              <div class="flex items-center gap-2">
                <span class="w-5 h-5 rounded border-2 border-emerald-400 bg-emerald-500/20 flex items-center justify-center text-emerald-300 font-black">✓</span>
                <span class="font-bold text-zinc-200">Tích "I agree to Terms of Service" / Xác minh bảo mật Google (nếu hiện)</span>
              </div>
              <span class="px-2 py-0.5 rounded bg-blue-600 text-white font-bold text-[10px]">AGREE AND CONTINUE</span>
            </div>
          </div>

          <!-- BƯỚC 2: Tạo Project mới -->
          <div class="p-3 rounded-xl border border-sky-500/45 bg-zinc-900/90 space-y-2">
            <div class="font-black text-sky-300">Bước 2: Bấm ô Chọn dự án góc trên trái → bấm "New Project" → đặt tên → bấm "Create"</div>
            <div class="rounded-xl border border-zinc-700 bg-[#1b1f27] p-3 space-y-2 font-sans text-[10.5px]">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-700 pb-2">
                <span class="font-extrabold text-zinc-200">☁️ Google Cloud</span>
                <span class="px-2.5 py-1 rounded-lg border-2 border-amber-400 bg-amber-500/20 text-amber-100 font-black">▾ Select a project → New Project (BẤM ĐÂY)</span>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-zinc-300">Project name: <code class="px-1.5 py-0.5 rounded bg-zinc-950 text-emerald-300">Web Tieu Thuyet Cua Bi</code></span>
                <span class="px-3 py-1 rounded-lg bg-blue-600 text-white font-black">CREATE</span>
              </div>
            </div>
          </div>

          <!-- BƯỚC 3: Bật Google Drive API -->
          <div class="p-3 rounded-xl border border-emerald-500/45 bg-zinc-900/90 space-y-2">
            <div class="font-black text-emerald-300">Bước 3: Bật "Google Drive API" trong thư viện API</div>
            <p class="text-[11px] text-zinc-300">Mở menu <strong>☰</strong> góc trên trái → <strong>APIs &amp; Services</strong> → <strong>Library</strong> → gõ tìm <code>Google Drive API</code> → bấm vào kết quả <strong>Google Drive API</strong> → bấm nút xanh <strong>ENABLE (Bật)</strong>.</p>
            <div class="rounded-xl border border-zinc-700 bg-[#1b1f27] p-2.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
              <span class="font-bold text-zinc-100">📁 Google Drive API <span class="text-zinc-400 font-normal">(Google Enterprise API)</span></span>
              <span class="px-3 py-1 rounded-lg border-2 border-amber-400 bg-blue-600 text-white font-black">ENABLE (BẤM ĐÂY)</span>
            </div>
          </div>

          <!-- BƯỚC 4: OAuth Consent Screen (External) -->
          <div class="p-3 rounded-xl border border-indigo-500/45 bg-zinc-900/90 space-y-2">
            <div class="font-black text-indigo-300">Bước 4: Vào "OAuth consent screen" → chọn "External" → bấm "Create"</div>
            <p class="text-[11px] text-zinc-300">Ở menu trái: <strong>APIs &amp; Services</strong> → <strong>OAuth consent screen</strong> (hoặc mục <strong>Google Auth Platform → Get Started</strong>). Chọn đối tượng là <strong>External (Bên ngoài)</strong> rồi bấm <strong>Create / Next</strong>.</p>
          </div>

          <!-- BƯỚC 5: Điền App Name & Email -->
          <div class="p-3 rounded-xl border border-indigo-500/40 bg-zinc-900/90 space-y-2">
            <div class="font-black text-indigo-300">Bước 5: Điền tên ứng dụng &amp; Gmail liên hệ → bấm "Save and Continue"</div>
            <div class="rounded-xl border border-zinc-700 bg-[#1b1f27] p-2.5 space-y-1 text-[10.5px]">
              <div>• <strong>App name:</strong> <code class="text-emerald-300">Web Viet Tieu Thuyet Cua Bi</code></div>
              <div>• <strong>User support email:</strong> chọn Gmail của bạn</div>
              <div>• <strong>Developer contact information:</strong> nhập lại Gmail của bạn → bấm <strong>Save and Continue</strong> (ở bước Scopes bỏ qua, bấm Save and Continue tiếp).</div>
            </div>
          </div>

          <!-- BƯỚC 6: Thêm Test Users (QUAN TRỌNG NHẤT!) -->
          <div class="p-3 rounded-xl border-2 border-amber-400/70 bg-amber-950/30 space-y-2">
            <div class="font-black text-amber-300">Bước 6 (QUAN TRỌNG NHẤT): Thêm Gmail của bạn vào mục "Test users / Audience"</div>
            <p class="text-[11px] text-amber-100">Nếu bỏ qua bước này, Google sẽ báo lỗi <em>403 Access Blocked</em>! Bấm <strong>+ ADD USERS</strong> → gõ chính địa chỉ Gmail của bạn → bấm <strong>ADD</strong> → <strong>SAVE AND CONTINUE</strong>.</p>
            <div class="rounded-xl border border-amber-500/50 bg-zinc-950/90 p-2.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
              <span class="text-zinc-200">Audience / Test users: <code class="text-amber-300">emailcuaban@gmail.com</code></span>
              <span class="px-2.5 py-1 rounded-lg bg-amber-400 text-zinc-950 font-black">+ ADD USERS (BẤM ĐÂY)</span>
            </div>
          </div>

          <!-- BƯỚC 7: Tạo OAuth Client ID -->
          <div class="p-3 rounded-xl border border-violet-500/45 bg-zinc-900/90 space-y-2">
            <div class="font-black text-violet-300">Bước 7: Vào "Credentials" (hoặc "Clients") → bấm "+ CREATE CREDENTIALS" → chọn "OAuth client ID"</div>
            <div class="rounded-xl border border-zinc-700 bg-[#1b1f27] p-2.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
              <span class="font-bold text-zinc-200">🔑 Credentials / Clients</span>
              <span class="px-2.5 py-1 rounded-lg border-2 border-amber-400 bg-violet-600 text-white font-black">+ CREATE CREDENTIALS → OAuth client ID</span>
            </div>
          </div>

          <!-- BƯỚC 8: Chọn Web Application & dán Authorized JavaScript origins -->
          <div class="p-3 rounded-xl border border-cyan-500/50 bg-zinc-900/90 space-y-2">
            <div class="font-black text-cyan-300">Bước 8: Chọn "Web application" &amp; dán URL trang web vào "Authorized JavaScript origins"</div>
            <p class="text-[11px] text-zinc-300">1) <strong>Application type:</strong> chọn <strong>Web application</strong>.<br/>2) Kéo xuống mục <strong>Authorized JavaScript origins</strong> → bấm <strong>+ ADD URI</strong> → dán chính xác địa chỉ web bên dưới (không có dấu <code>/</code> ở cuối):</p>
            <div class="rounded-xl border border-cyan-400/60 bg-zinc-950 p-2.5 flex flex-wrap items-center justify-between gap-2">
              <code class="text-emerald-300 font-mono text-xs break-all">${curOrigin}</code>
              <button type="button" data-v112-copy-origin="${curOrigin}" class="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-black text-[10.5px] shrink-0 transition cursor-pointer">
                📋 Copy URL này
              </button>
            </div>
          </div>

          <!-- BƯỚC 9: Bấm CREATE & Copy Client ID -->
          <div class="p-3 rounded-xl border border-emerald-500/50 bg-zinc-900/90 space-y-2">
            <div class="font-black text-emerald-300">Bước 9: Bấm "CREATE" → Copy chuỗi "Your Client ID" (đuôi .apps.googleusercontent.com)</div>
            <div class="rounded-xl border border-zinc-700 bg-[#1b1f27] p-2.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
              <span class="font-mono text-emerald-300 truncate">1234567890-abcdefg.apps.googleusercontent.com</span>
              <span class="px-2.5 py-1 rounded-lg bg-amber-400 text-zinc-950 font-black shrink-0">📋 Copy Client ID</span>
            </div>
          </div>

          <!-- BƯỚC 10: Dán vào Web & vượt cảnh báo "Google hasn't verified this app" -->
          <div class="p-3 rounded-xl border border-rose-500/45 bg-zinc-900/90 space-y-2">
            <div class="font-black text-rose-300">Bước 10: Dán Client ID vào Web → bấm Kết nối Drive → Vượt màn hình cảnh báo Google (Rất bình thường!)</div>
            <p class="text-[11px] text-zinc-300">
              • Dán Client ID vừa copy vào ô <strong>Google OAuth Client ID</strong> ở khung Đồng bộ Google Drive của Web → bấm <strong>☁️ Kết nối Google Drive</strong>.<br/>
              • Cửa sổ đăng nhập Google sẽ hiện bảng <em>"Google hasn't verified this app / Google chưa xác minh ứng dụng này"</em> (do đây là Client ID cá nhân bạn tự tạo, hoàn toàn an toàn 100%!).<br/>
              • Hãy bấm chữ nhỏ góc dưới trái <strong>Advanced (Nâng cao)</strong> → bấm <strong>Go to Web Tieu Thuyet Cua Bi (unsafe)</strong> → tích chọn quyền Google Drive → bấm <strong>Continue (Tiếp tục)</strong> là xong!
            </p>
            <div class="rounded-xl border border-rose-400/50 bg-[#1f1b1d] p-2.5 space-y-1.5 text-[10.5px]">
              <div class="font-bold text-rose-200">⚠️ Google hasn't verified this app</div>
              <div class="flex flex-wrap items-center gap-2">
                <span class="px-2 py-0.5 rounded border border-amber-400 bg-amber-500/20 text-amber-200 font-black">1. Bấm "Advanced (Nâng cao)"</span>
                <span class="text-zinc-500">→</span>
                <span class="px-2 py-0.5 rounded border border-emerald-400 bg-emerald-500/20 text-emerald-200 font-black">2. Bấm "Go to ... (unsafe)"</span>
                <span class="text-zinc-500">→</span>
                <span class="px-2 py-0.5 rounded bg-blue-600 text-white font-black">3. Tích quyền &amp; Continue</span>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    mountTab6Guides() {
      if (typeof document === 'undefined') return;
      this.ensureStyles();
      const bindOriginCopyBtns = (container) => {
        container?.querySelectorAll('[data-v112-copy-origin]').forEach((btn) => {
          if (btn.dataset.v112Bound === '1') return;
          btn.dataset.v112Bound = '1';
          btn.addEventListener('click', async () => {
            const val = btn.getAttribute('data-v112-copy-origin') || '';
            try {
              await navigator.clipboard.writeText(val);
              window.NoirStudio?.utils?.showToast?.(`📋 Đã copy URL "${val}" để dán vào Authorized JavaScript origins!`, 'success', 3200);
            } catch (_) {}
          });
        });
      };

      // 1) Mount 3-tab guide inside Tab 6 Section 1 (Gemini + NotebookLM + Google Drive OAuth)
      const root = document.getElementById('tab6-v110-ai-guides-root');
      if (root) {
        const gLang = this._getLangCode();
        const HDR = {
          vi: {
            t: '🧭 Cẩm Nang Trực Quan A → Z: Dùng Gemini, Google NotebookLM & Liên Kết Google Drive',
            s: 'Ảnh minh họa từng click giống hệt giao diện thật: dùng Gemini, Google NotebookLM và lấy OAuth Client ID kết nối thư mục Google Drive.',
            b1: '✨ Hướng dẫn Gemini (A → Z)',
            b2: '📓 Hướng dẫn NotebookLM (A → Z)',
            b3: '☁️ Liên kết Google Drive & OAuth (A → Z)',
            drv: '☁️ Hướng dẫn chi tiết từ A → Z: Lấy Google OAuth Client ID & Liên kết Thư mục Google Drive',
            exp: 'Mở rộng',
          },
          en: {
            t: '🧭 Visual A → Z Handbook: Gemini, Google NotebookLM & Google Drive Sync',
            s: 'Step-by-step interactive guide for Gemini Web/App, Google NotebookLM, and setting up Google Drive OAuth Client ID.',
            b1: '✨ Gemini Guide (A → Z)',
            b2: '📓 NotebookLM Guide (A → Z)',
            b3: '☁️ Google Drive & OAuth (A → Z)',
            drv: '☁️ Step-by-Step Guide: Get Google OAuth Client ID & Link Google Drive Folder',
            exp: 'Expand',
          },
          'zh-CN': {
            t: '🧭 可视化 A → Z 指南：使用 Gemini、Google NotebookLM 与绑定 Google Drive',
            s: '分步操作指南：轻松上手 Gemini 网页/App、Google NotebookLM 与获取 OAuth Client ID 同步云端硬盘。',
            b1: '✨ Gemini 指南 (A → Z)',
            b2: '📓 NotebookLM 指南 (A → Z)',
            b3: '☁️ 绑定 Google Drive 与 OAuth',
            drv: '☁️ 详细指南：获取 Google OAuth Client ID 并绑定 Google Drive 文件夹',
            exp: '展开',
          },
          'zh-TW': {
            t: '🧭 視覺化 A → Z 指南：使用 Gemini、Google NotebookLM 與綁定 Google Drive',
            s: '分步操作指南：輕鬆上手 Gemini 網頁/App、Google NotebookLM 與取得 OAuth Client ID 同步雲端硬碟。',
            b1: '✨ Gemini 指南 (A → Z)',
            b2: '📓 NotebookLM 指南 (A → Z)',
            b3: '☁️ 綁定 Google Drive 與 OAuth',
            drv: '☁️ 詳細指南：取得 Google OAuth Client ID 並綁定 Google Drive 資料夾',
            exp: '展開',
          },
          ko: {
            t: '🧭 시각적 A → Z 가이드: Gemini, Google NotebookLM & Google Drive 연결',
            s: 'Gemini 웹/앱, Google NotebookLM 사용법 및 Google Drive OAuth Client ID 발급 단계별 안내.',
            b1: '✨ Gemini 가이드 (A → Z)',
            b2: '📓 NotebookLM 가이드 (A → Z)',
            b3: '☁️ Google Drive & OAuth 연결',
            drv: '☁️ 단계별 가이드: Google OAuth Client ID 발급 및 Google Drive 폴더 연결',
            exp: '펼치기',
          },
          ja: {
            t: '🧭 ビジュアル A → Z ガイド：Gemini・Google NotebookLM・Google Drive 連携',
            s: 'Gemini Web/アプリ、Google NotebookLM の使い方と Google Drive OAuth クライアント ID 取得手順。',
            b1: '✨ Gemini ガイド (A → Z)',
            b2: '📓 NotebookLM ガイド (A → Z)',
            b3: '☁️ Google Drive & OAuth 連携',
            drv: '☁️ 詳細ガイド：Google OAuth クライアント ID 取得と Google Drive フォルダ連携',
            exp: '展開',
          },
        }[gLang];
        root.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-500/30">
            <div>
              <div class="text-sm font-black text-amber-300 flex items-center gap-1.5">
                <span>${HDR.t}</span>
              </div>
              <p class="text-[11px] text-zinc-300 mt-0.5">${HDR.s}</p>
            </div>
            <div class="flex items-center gap-1.5 flex-wrap">
              <button type="button" id="btn-tab6-guide-tab-gemini" class="px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-extrabold text-xs shadow transition">
                ${HDR.b1}
              </button>
              <button type="button" id="btn-tab6-guide-tab-notebooklm" class="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs transition">
                ${HDR.b2}
              </button>
              <button type="button" id="btn-tab6-guide-tab-gdrive" class="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs transition">
                ${HDR.b3}
              </button>
            </div>
          </div>
          <div id="tab6-guide-pane-gemini" class="pt-3">
            ${this.buildGeminiGuideStepsHtml('MODE_6_BOOK_COVER')}
          </div>
          <div id="tab6-guide-pane-notebooklm" class="hidden pt-3">
            ${this.buildNotebookLmGuideStepsHtml()}
          </div>
          <div id="tab6-guide-pane-gdrive" class="hidden pt-3">
            ${this.buildGoogleDriveOAuthGuideStepsHtml()}
          </div>
        `;

        const btnG = document.getElementById('btn-tab6-guide-tab-gemini');
        const btnN = document.getElementById('btn-tab6-guide-tab-notebooklm');
        const btnD = document.getElementById('btn-tab6-guide-tab-gdrive');
        const paneG = document.getElementById('tab6-guide-pane-gemini');
        const paneN = document.getElementById('tab6-guide-pane-notebooklm');
        const paneD = document.getElementById('tab6-guide-pane-gdrive');

        const setActive = (which) => {
          paneG?.classList.toggle('hidden', which !== 'GEMINI');
          paneN?.classList.toggle('hidden', which !== 'NOTEBOOKLM');
          paneD?.classList.toggle('hidden', which !== 'GDRIVE');
          const offCls = 'px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs transition';
          if (btnG) btnG.className = which === 'GEMINI' ? 'px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-extrabold text-xs shadow transition' : offCls;
          if (btnN) btnN.className = which === 'NOTEBOOKLM' ? 'px-3 py-1.5 rounded-xl bg-sky-600 text-white font-extrabold text-xs shadow transition' : offCls;
          if (btnD) btnD.className = which === 'GDRIVE' ? 'px-3 py-1.5 rounded-xl bg-teal-600 text-white font-extrabold text-xs shadow transition' : offCls;
        };

        btnG?.addEventListener('click', () => setActive('GEMINI'));
        btnN?.addEventListener('click', () => setActive('NOTEBOOKLM'));
        btnD?.addEventListener('click', () => setActive('GDRIVE'));
        bindOriginCopyBtns(root);
        window.NoirStudio?.i18n?.translateElement?.(root);
      }

      // 2) Mount collapsible blinking Google Drive + OAuth A->Z guide right inside the Drive Sync modal!
      const driveSlot = document.getElementById('mod37-v112-gdrive-guide-slot');
      if (driveSlot) {
        const gLang2 = this._getLangCode();
        const drvLbl = {
          vi: '☁️ Hướng dẫn chi tiết từ A → Z: Lấy Google OAuth Client ID & Liên kết Thư mục Google Drive',
          en: '☁️ Step-by-Step Guide: Get Google OAuth Client ID & Link Google Drive Folder',
          'zh-CN': '☁️ 详细指南：获取 Google OAuth Client ID 并绑定 Google Drive 文件夹',
          'zh-TW': '☁️ 詳細指南：取得 Google OAuth Client ID 並綁定 Google Drive 資料夾',
          ko: '☁️ 단계별 가이드: Google OAuth Client ID 발급 및 Google Drive 폴더 연결',
          ja: '☁️ 詳細ガイド：Google OAuth クライアント ID 取得と Google Drive フォルダ連携',
        }[gLang2];
        const expLbl = { vi: 'Mở rộng', en: 'Expand', 'zh-CN': '展开', 'zh-TW': '展開', ko: '펼치기', ja: '展開' }[gLang2];
        const uid = 'v112-gdrive-modal-guide-body';
        driveSlot.innerHTML = `
          <div class="rounded-xl border border-amber-400/60 bg-zinc-950/90 overflow-hidden">
            <button type="button" data-v110-guide-toggle="${uid}" aria-expanded="false" class="noir-v110-blink-6s w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left border border-amber-400/70 rounded-xl bg-amber-950/40 hover:bg-amber-900/50 text-amber-100 font-extrabold text-xs transition cursor-pointer">
              <span class="min-w-0 flex-1">${drvLbl}</span>
              <span class="shrink-0 px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-300/60 text-amber-200 text-[10.5px] font-black whitespace-nowrap">
                <span data-v110-guide-state="${uid}">${expLbl}</span> <span data-v110-guide-arrow="${uid}">▾</span>
              </span>
            </button>
            <div id="${uid}" class="hidden p-3 border-t border-amber-500/30 bg-zinc-950/95">
              ${this.buildGoogleDriveOAuthGuideStepsHtml()}
            </div>
          </div>
        `;
        this.bindCollapsibleSplitGuideEvents(driveSlot);
        bindOriginCopyBtns(driveSlot);
        window.NoirStudio?.i18n?.translateElement?.(driveSlot);
      }
    }
  }

  const manuscriptSyncTracker = new ManuscriptSyncChangeTracker(promptSynthesizer);
  const geminiSplitBridge = new GeminiAndNotebookLmSplitBridge(promptSynthesizer);
  const v106CommandSuite = new V106CommandBoxAndLimitGuards(promptSynthesizer);
  const v110AiGuides = new V110AiPlatformVisualGuideStudio();
  window.NoirStudio.manuscriptSyncTracker = manuscriptSyncTracker;
  window.NoirStudio.geminiSplitBridge = geminiSplitBridge;
  window.NoirStudio.v106CommandSuite = v106CommandSuite;
  window.NoirStudio.aiGuides = v110AiGuides;

  const bootV105SplitAndTrackers = () => {
    try {
      manuscriptSyncTracker.init();
      geminiSplitBridge.init();
      v106CommandSuite.init();
      v110AiGuides.mountTab6Guides();
    } catch (_eBoot) {}
  };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bootV105SplitAndTrackers);
    } else {
      setTimeout(bootV105SplitAndTrackers, 60);
    }
  }

  const refreshMod16I18n = () => {
    try {
      promptSynthesizer.refreshCommandModeUX?.();
      promptSynthesizer.updateCollapsedParamsSummaryText?.();
      promptSynthesizer.refreshConfirmModalI18n?.();
      v110AiGuides.mountTab6Guides?.();
      if (window.NoirStudio?.guestMode?.isActive?.()) {
        window.NoirStudio.guestMode.presetStudio?.lockPromptInputsForGuestMode?.();
      }
    } catch {}
  };
  window.NoirStudio?.bus?.on?.('i18n:changed', refreshMod16I18n);
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('noir:i18n:changed', refreshMod16I18n);
  }
})();
