/**
 * ============================================================================
 * 🧩 NOIR OSS RUNTIME HUB — HẠ TẦNG THƯ VIỆN MÃ NGUỒN MỞ 6 CỤM (v169.0)
 * (modules/oss-hub/ossRuntimeHub.js)
 * ============================================================================
 * - 6 Cụm thư viện chuẩn MIT / Apache-2.0 / BSD-2 / BSD-3 / ISC (miễn phí trọn đời)
 * - Hỗ trợ Multi-Mirror CORS chuẩn (fix triệt để OpenCV.js Failed to fetch)
 * - Đo tiến độ % thật qua ReadableStream + Content-Length + Hủy tức thì (AbortController)
 * - Lưu Offline bền vững vào CacheStorage (`noir-oss-libs-v1`) + Nạp runtime (`ensureLoaded`)
 * - Điều hướng thẳng tới nơi tích hợp + Pop-up góc giải thích đã nâng cấp gì
 * - Hộp thoại Gợi ý Theo Nhu Cầu 4 nút (`promptFeatureUpgrade`) & Lần đầu (`showFirstRunPrompt`)
 * ============================================================================
 */
(function initNoirOssRuntimeHub(globalScope) {
  'use strict';

  const NS = (globalScope.NoirStudio = globalScope.NoirStudio || {});

  const OSS_CACHE_NAME = 'noir-oss-libs-v1';
  const OSS_IDB_NAME = 'noir_oss_permanent_blobs_v1';
  const OSS_IDB_STORE = 'asset_blobs';
  const OSS_DISK_SUBFOLDER = '07_Kho_Thu_Vien_OSS_Offline';
  const OSS_DISK_MANIFEST_FILE = 'oss_disk_manifest.json';
  const OSS_META_LS_KEY = 'noir_v169_oss_hub_meta_v1';
  const LEGACY_META_LS_KEY = 'noir_v168_oss_libs_meta_v1';
  const SUPPRESS_PROMPTS_KEY = 'noir_v169_oss_suppress_all_prompts_v1';
  const FIRST_RUN_SEEN_KEY = 'noir_v169_oss_first_run_seen_v1';
  const SEEN_OSS_CATALOG_SIGS_KEY = 'noir_v213_oss_seen_catalog_sigs_v1';

  const OSS_CLUSTERS = Object.freeze([
    {
      id: 'cluster_writing',
      icon: '✍️',
      name: 'Cụm 1 — Viết tiểu thuyết & Sơ đồ AI',
      shortName: 'Viết tiểu thuyết',
      accent: 'emerald',
      desc: 'So sánh bản sửa, tìm nhanh chi tiết cũ, vẽ sơ đồ cốt truyện và làm sạch định dạng chữ.',
    },
    {
      id: 'cluster_pdf',
      icon: '📄',
      name: 'Cụm 2 — Scan ảnh, Scan PDF & Hỗ trợ PDF / PDF Magic',
      shortName: 'PDF & PDF Magic',
      accent: 'sky',
      desc: 'Xuất sách PDF nghệ thuật, PDF Magic, Word/Excel/PPTX/EPUB, đọc PDF nét cao và nén ảnh PDF.',
    },
    {
      id: 'cluster_scan_handwrite',
      icon: '📸',
      name: 'Cụm 3 — Hỗ trợ ĐăngScammer & ĐăngLườiChépTay',
      shortName: 'Scammer & Chép Tay',
      accent: 'teal',
      desc: 'Nhận diện khung giấy, bẻ phẳng ảnh chụp, đọc chữ từ ảnh, quét mã vạch và tạo chữ viết tay.',
    },
    {
      id: 'cluster_entertainment',
      icon: '🎵',
      name: 'Cụm 4 — Giải trí (Nhạc, Video YouTube, Background)',
      shortName: 'Giải trí & Media',
      accent: 'violet',
      desc: 'Dạng sóng âm thanh A-B Loop trực quan và đọc ảnh bìa, thẻ ID3 nhạc MP3 hoàn toàn nội bộ.',
    },
    {
      id: 'cluster_finance_weather_news',
      icon: '📈',
      name: 'Cụm 5 — Đầu tư, Thời tiết & Tin tức',
      shortName: 'Đầu tư & Thời tiết',
      accent: 'amber',
      desc: 'Biểu đồ nến tài chính mượt mà, biểu đồ thời tiết 24h và phân bổ danh mục trực quan.',
    },
    {
      id: 'cluster_system',
      icon: '⚙️',
      name: 'Cụm 6 — Hệ thống khác (Tự động lưu, Toán, Ngoại ngữ, Bộ nhớ)',
      shortName: 'Hệ thống & Học tập',
      accent: 'indigo',
      desc: 'Tự động lưu nhanh, lưu trữ bền vững, hiển thị công thức Toán học và hỗ trợ phiên âm Nhật/Trung/Hàn.',
    },
  ]);

  const OSS_LIBRARY_CATALOG = Object.freeze([
    // ==================== CỤM 1: VIẾT TIỂU THUYẾT & SƠ ĐỒ AI ====================
    {
      id: 'diff_match_patch',
      clusterId: 'cluster_writing',
      name: 'diff-match-patch',
      version: '1.0.5',
      license: 'Apache-2.0',
      core: false,
      estKB: 24,
      mods: 'Mod 10, 11',
      desc: 'So sánh bản nháp cấp từng ký tự/câu chuẩn Google Docs và tạo bản vá lịch sử siêu gọn.',
      upgradeSummary: 'Nâng cấp đối chiếu bản nháp AI & Cỗ máy thời gian thành Diff từng ký tự siêu chính xác, tiết kiệm bộ nhớ lịch sử.',
      targetRoute: { action: 'cluster1_diff', screen: 'SCREEN_1_WRITE', modName: 'Trợ lý AI & Đối chiếu Diff (Mod 10/11)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/diff-match-patch@1.0.5/index.min.js',
          mirrors: ['https://unpkg.com/diff-match-patch@1.0.5/index.js'],
        },
      ],
    },
    {
      id: 'minisearch',
      clusterId: 'cluster_writing',
      name: 'MiniSearch',
      version: '7.1.1',
      license: 'MIT',
      core: false,
      estKB: 36,
      mods: 'Mod 07, 12',
      desc: 'Tìm kiếm nhanh toàn bộ chữ và tìm gần đúng trong Sổ Cốt Truyện và hàng trăm chương truyện.',
      upgradeSummary: 'Tìm nhanh nhân vật, tình tiết trong Sổ Cốt Truyện ngay cả khi gõ gần đúng.',
      targetRoute: { action: 'cluster1_minisearch', screen: 'SCREEN_4_BIBLE', modName: 'Sổ Cốt Truyện & Tìm kiếm nhanh (Mod 07/12)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/minisearch@7.1.1/dist/umd/index.min.js',
          mirrors: [
            'https://cdnjs.cloudflare.com/ajax/libs/minisearch/7.1.1/umd/index.min.js',
            'https://unpkg.com/minisearch@7.1.1/dist/umd/index.js',
          ],
        },
      ],
    },
    {
      id: 'mermaid',
      clusterId: 'cluster_writing',
      name: 'Mermaid.js',
      version: '10.9.3',
      license: 'MIT',
      core: false,
      estKB: 2650,
      mods: 'Mod 18, 27',
      desc: 'Biên dịch trực tiếp mã Markdown/Mermaid từ AI thành sơ đồ cốt truyện, timeline và mindmap sắc nét.',
      upgradeSummary: 'Tự chuyển văn bản thành sơ đồ cốt truyện, dòng thời gian, bản đồ tư duy xuất ảnh sắc nét.',
      targetRoute: { action: 'cluster1_mermaid', screen: 'SCREEN_3_AI', modName: 'Biên dịch Sơ đồ Cốt truyện (Mod 18)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/mermaid@10.9.3/dist/mermaid.min.js',
          mirrors: [
            'https://cdnjs.cloudflare.com/ajax/libs/mermaid/10.9.3/mermaid.min.js',
            'https://unpkg.com/mermaid@10.9.3/dist/mermaid.min.js',
          ],
        },
      ],
    },
    {
      id: 'cytoscape',
      clusterId: 'cluster_writing',
      name: 'Cytoscape.js',
      version: '3.30.2',
      license: 'MIT',
      core: false,
      estKB: 380,
      mods: 'Mod 18, 24',
      desc: 'Dựng đồ thị mạng lưới quan hệ nhân vật – phe phái tương tác kéo thả và thu phóng mượt.',
      upgradeSummary: 'Hiển thị bản đồ quan hệ nhân vật – phe phái tương tác kéo thả trực tiếp từ Sổ Cốt Truyện.',
      targetRoute: { action: 'cluster1_cytoscape', screen: 'SCREEN_4_BIBLE', modName: 'Bản đồ Quan hệ Nhân vật (Mod 18)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/cytoscape@3.30.2/dist/cytoscape.min.js',
          mirrors: [
            'https://cdnjs.cloudflare.com/ajax/libs/cytoscape/3.30.2/cytoscape.min.js',
            'https://unpkg.com/cytoscape@3.30.2/dist/cytoscape.min.js',
          ],
        },
      ],
    },
    {
      id: 'marked_turndown',
      clusterId: 'cluster_writing',
      name: 'Marked + Turndown',
      version: '12.0 / 7.1',
      license: 'MIT',
      core: false,
      estKB: 92,
      mods: 'Mod 08, 17, 46',
      desc: 'Chuyển đổi hai chiều HTML ⇄ Markdown sạch sẽ khi biên tập chương truyện và tài liệu.',
      upgradeSummary: 'Chuyển đổi hai chiều Markdown ⇄ HTML sắc nét không vỡ định dạng khi dán kết quả AI.',
      targetRoute: { action: 'cluster1_markdown', screen: 'SCREEN_1_WRITE', modName: 'Bàn Viết Truyện (Mod 08/23)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js',
          mirrors: [
            'https://cdnjs.cloudflare.com/ajax/libs/marked/12.0.2/marked.min.js',
            'https://unpkg.com/marked@12.0.2/marked.min.js',
          ],
        },
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/turndown@7.1.3/dist/turndown.js',
          mirrors: [
            'https://unpkg.com/turndown@7.1.3/dist/turndown.js',
            'https://cdnjs.cloudflare.com/ajax/libs/turndown/7.1.3/turndown.min.js',
          ],
        },
      ],
    },
    {
      id: 'dompurify',
      clusterId: 'cluster_writing',
      name: 'DOMPurify',
      version: '3.1.7',
      license: 'Apache-2.0',
      core: true,
      estKB: 24,
      mods: 'Mod 08, 46, 48, 50',
      desc: 'Bộ lọc bảo mật chống XSS hàng đầu giúp làm sạch HTML từ Markdown, Tin tức và tài liệu nhập vào.',
      upgradeSummary: 'Bảo vệ trình soạn thảo, bản xem trước tài liệu & tin tức bằng bộ lọc chống XSS chuẩn doanh nghiệp.',
      targetRoute: { action: 'cluster1_markdown', screen: 'SCREEN_1_WRITE', modName: 'Lá chắn Bảo mật Nội dung (DOMPurify)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/dompurify@3.1.7/dist/purify.min.js',
          mirrors: [
            'https://cdnjs.cloudflare.com/ajax/libs/dompurify/3.1.7/purify.min.js',
            'https://unpkg.com/dompurify@3.1.7/dist/purify.min.js',
          ],
        },
      ],
    },

    // ==================== CỤM 2: SCAN ẢNH, SCAN PDF & HỖ TRỢ PDF / PDF MAGIC ====================
    {
      id: 'pdf_lib',
      clusterId: 'cluster_pdf',
      name: '@cantoo/pdf-lib + fontkit (AES-256)',
      version: '2.5.2',
      license: 'MIT',
      core: true,
      estKB: 640,
      mods: 'Mod 26, 46, 52, 54',
      desc: 'Tạo, ghép, tách, ký tên, mã hóa mật khẩu PDF thật (AES-256), tạo PDF nghệ thuật và nhúng font tiếng Việt hoàn toàn nội bộ.',
      upgradeSummary: 'Nâng cấp lõi PDF hỗ trợ khóa/mở mật khẩu AES-256 thật, tạo PDF nghệ thuật (Mod 26) và nhúng font tiếng Việt 100% nội bộ.',
      targetRoute: { action: 'mod26_export', screen: 'SCREEN_6_SYSTEM', modName: 'Xuất Sách & Khóa Mật Khẩu PDF (Mod 26/46)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/@cantoo/pdf-lib@2.5.2/dist/pdf-lib.min.js',
          mirrors: [
            'https://cdn.jsdelivr.net/npm/@cantoo/pdf-lib@2.5.1/dist/pdf-lib.min.js',
            'https://unpkg.com/@cantoo/pdf-lib@2.5.2/dist/pdf-lib.min.js',
          ],
        },
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js',
          mirrors: ['https://unpkg.com/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js'],
        },
      ],
    },
    {
      id: 'pdf_js',
      clusterId: 'cluster_pdf',
      name: 'PDF.js (Mozilla)',
      version: '3.11.174',
      license: 'Apache-2.0',
      core: true,
      estKB: 1420,
      mods: 'Mod 06, 46, 52',
      desc: 'Đọc văn bản và dựng hình ảnh từng trang PDF độ nét cao không cần máy chủ (đủ cả worker offline).',
      upgradeSummary: 'Đọc & dựng ảnh trang PDF siêu nét 100% Offline với đầy đủ tệp worker trong bộ nhớ máy.',
      targetRoute: { action: 'danglovepdf', toolId: 'beautify_10_themes', screen: 'SCREEN_6_SYSTEM', modName: 'ĐăngLovePDF & PDF Magic (Mod 46)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
          mirrors: ['https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js'],
        },
        {
          kind: 'asset',
          primary: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
          mirrors: ['https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js'],
        },
      ],
    },
    {
      id: 'mammoth',
      clusterId: 'cluster_pdf',
      name: 'Mammoth.js',
      version: '1.8.0',
      license: 'BSD-2-Clause',
      core: false,
      estKB: 295,
      mods: 'Mod 06, 46, 54',
      desc: 'Chuyển đổi và đọc cấu trúc tệp Word (.DOCX) sang HTML/Text siêu nhanh.',
      upgradeSummary: 'Nhập & chuyển đổi tài liệu Word (.DOCX) sạch sẽ giữ nguyên tiêu đề, danh sách ngay cả khi Offline.',
      targetRoute: { action: 'danglovepdf', toolId: 'docx_convert', screen: 'SCREEN_2_FILES', modName: 'Nhập tài liệu Word (Mod 06/46)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js',
          mirrors: [
            'https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js',
            'https://unpkg.com/mammoth@1.8.0/mammoth.browser.min.js',
          ],
        },
      ],
    },
    {
      id: 'docx_js',
      clusterId: 'cluster_pdf',
      name: 'docx (OOXML Writer)',
      version: '8.5.0',
      license: 'MIT',
      core: false,
      estKB: 320,
      mods: 'Mod 26, 46',
      desc: 'Xuất tệp Word (.DOCX) chuẩn OOXML thật có mục lục, bảng biểu, tiêu đề đầu/cuối trang.',
      upgradeSummary: 'Xuất bản thảo & tài liệu sang file .DOCX thật mở chuẩn trên Microsoft Word / Google Docs.',
      targetRoute: { action: 'mod26_export', screen: 'SCREEN_6_SYSTEM', modName: 'Xuất Word chuẩn OOXML (Mod 26/46)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js',
          mirrors: ['https://unpkg.com/docx@8.5.0/build/index.umd.js'],
        },
      ],
    },
    {
      id: 'sheetjs_xlsx',
      clusterId: 'cluster_pdf',
      name: 'SheetJS (xlsx)',
      version: '0.18.5',
      license: 'Apache-2.0',
      core: false,
      estKB: 880,
      mods: 'Mod 46, 46b',
      desc: 'Đọc, phân tích và xuất bảng tính Excel (.XLSX / .CSV) hoàn toàn offline.',
      upgradeSummary: 'Xử lý bảng tính Excel (.XLSX/.CSV) & chuyển đổi PDF ↔ Excel hoàn toàn Offline.',
      targetRoute: { action: 'danglovepdf', screen: 'SCREEN_6_SYSTEM', modName: 'ĐăngLovePDF Excel Engine (Mod 46)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
          mirrors: [
            'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
            'https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js',
          ],
        },
      ],
    },
    {
      id: 'pptxgenjs',
      clusterId: 'cluster_pdf',
      name: 'PptxGenJS',
      version: '3.12.0',
      license: 'MIT',
      core: false,
      estKB: 650,
      mods: 'Mod 46b, 52',
      desc: 'Tạo bài thuyết trình PowerPoint (.PPTX) trực tiếp từ trang scan và báo cáo.',
      upgradeSummary: 'Đóng gói trực tiếp trang tài liệu & ảnh scan thành bài thuyết trình .PPTX không cần mạng.',
      targetRoute: { action: 'danglovepdf', screen: 'SCREEN_6_SYSTEM', modName: 'Xuất PowerPoint (Mod 46/52)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js',
          mirrors: ['https://unpkg.com/pptxgenjs@3.12.0/dist/pptxgen.bundle.js'],
        },
      ],
    },
    {
      id: 'jszip',
      clusterId: 'cluster_pdf',
      name: 'JSZip',
      version: '3.10.1',
      license: 'MIT',
      core: true,
      estKB: 105,
      mods: 'Mod 26, 37, 46, 54',
      desc: 'Nén nhiều trang ảnh, sách EPUB và gói đồng bộ dự án thành tệp .ZIP.',
      upgradeSummary: 'Đóng gói hàng loạt ảnh scan, bản thảo EPUB và bộ sao lưu dự án thành .ZIP mượt mà.',
      targetRoute: { screen: 'SCREEN_6_SYSTEM', modName: 'Xuất Sách EPUB & Gói ZIP (Mod 26/37)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
          mirrors: [
            'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',
            'https://unpkg.com/jszip@3.10.1/dist/jszip.min.js',
          ],
        },
      ],
    },
    {
      id: 'epub_js',
      clusterId: 'cluster_pdf',
      name: 'epub.js',
      version: '0.3.93',
      license: 'BSD-2-Clause',
      core: false,
      estKB: 180,
      mods: 'Mod 06, 26, 46',
      desc: 'Đọc và xem trước sách điện tử .EPUB trực tiếp trong trình duyệt không cần ứng dụng ngoài.',
      upgradeSummary: 'Mở và xem trước sách .EPUB trực quan ngay trong hệ thống đọc/xuất sách (Mod 26).',
      targetRoute: { action: 'mod26_export', screen: 'SCREEN_6_SYSTEM', modName: 'Trình đọc & Xuất EPUB (Mod 26/46)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/epubjs@0.3.93/dist/epub.min.js',
          mirrors: ['https://unpkg.com/epubjs@0.3.93/dist/epub.min.js'],
        },
      ],
    },
    {
      id: 'upng_js',
      clusterId: 'cluster_pdf',
      name: 'UPNG.js',
      version: '2.1.0',
      license: 'MIT',
      core: false,
      estKB: 38,
      mods: 'Mod 46, 52',
      desc: 'Nén ảnh PNG giảm 40–70% dung lượng chuẩn TinyPNG mà vẫn giữ nét chữ cực rõ.',
      upgradeSummary: 'Giảm mạnh dung lượng tệp PDF/ảnh chụp màn hình khi xuất ra mà không làm nhòe nét chữ.',
      targetRoute: { action: 'danglovepdf', toolId: 'compress', screen: 'SCREEN_6_SYSTEM', modName: 'Nén PDF & Ảnh sắc nét (Mod 46)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/upng-js@2.1.0/UPNG.js',
          mirrors: ['https://unpkg.com/upng-js@2.1.0/UPNG.js'],
        },
      ],
    },

    // ==================== CỤM 3: HỖ TRỢ ĐĂNGSCAMMER & ĐĂNGLƯỜICHÉPTAY ====================
    {
      id: 'opencv_js',
      clusterId: 'cluster_scan_handwrite',
      name: 'Công cụ xử lý ảnh & khung giấy',
      version: '4.9.0',
      license: 'Apache-2.0',
      core: false,
      estKB: 8400,
      mods: 'Mod 52, 54',
      desc: 'Nhận diện mép giấy, tách nền ảnh và làm phẳng tài liệu chụp nghiêng ngay trên máy.',
      upgradeSummary: 'Nhận diện 4 góc trang giấy, tách nền ảnh mẫu viết tay và nắn thẳng tài liệu chuẩn xác.',
      targetRoute: { action: 'dangscammer', screen: 'SCREEN_6_SYSTEM', modName: 'ĐăngScammer CamScanner HD (Mod 52)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.9.0-release.3/dist/opencv.js',
          mirrors: [
            'https://unpkg.com/@techstark/opencv-js@4.9.0-release.3/dist/opencv.js',
          ],
        },
      ],
    },
    {
      id: 'jscanify',
      clusterId: 'cluster_scan_handwrite',
      name: 'jscanify',
      version: '1.4.0',
      license: 'MIT',
      core: false,
      estKB: 28,
      mods: 'Mod 52',
      desc: 'Nhận diện khung giấy tự động và bẻ phẳng phối cảnh tài liệu kết hợp OpenCV.',
      upgradeSummary: 'Tự động bắt khung trang vở/tài liệu và nắn thẳng phối cảnh ngay sau khi chụp.',
      targetRoute: { action: 'dangscammer', screen: 'SCREEN_6_SYSTEM', modName: 'ĐăngScammer Quét tài liệu (Mod 52)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/gh/ColonelParrot/jscanify@master/src/jscanify.min.js',
          mirrors: ['https://cdn.jsdelivr.net/npm/jscanify@1.4.0/src/jscanify.min.js'],
        },
      ],
    },
    {
      id: 'tesseract_js',
      clusterId: 'cluster_scan_handwrite',
      name: 'Tesseract.js v5 (Full Core)',
      version: '5.1.1',
      license: 'Apache-2.0',
      core: false,
      estKB: 2950,
      mods: 'Mod 46, 52',
      desc: 'Đọc chữ in đa ngôn ngữ (Việt/Anh/Trung/Nhật/Hàn) hoàn toàn ngoại tuyến ngay trên thiết bị.',
      upgradeSummary: 'Đọc chữ in tiếng Việt & đa ngôn ngữ chạy trọn vẹn trên thiết bị không cần mạng.',
      targetRoute: { action: 'dangscammer', screen: 'SCREEN_6_SYSTEM', modName: 'Đọc chữ đa ngôn ngữ (Mod 46/52)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
          mirrors: ['https://unpkg.com/tesseract.js@5.1.1/dist/tesseract.min.js'],
        },
        {
          kind: 'asset',
          primary: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
          mirrors: ['https://unpkg.com/tesseract.js@5.1.1/dist/worker.min.js'],
        },
        {
          kind: 'asset',
          primary: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.0/tesseract-core-simd.wasm.js',
          mirrors: ['https://unpkg.com/tesseract.js-core@5.1.0/tesseract-core-simd.wasm.js'],
        },
      ],
    },
    {
      id: 'tesseract_best_vie',
      clusterId: 'cluster_scan_handwrite',
      name: 'Gói đọc chữ độ chính xác cao (Việt + Anh)',
      version: '4.0.0-best',
      license: 'Apache-2.0',
      core: false,
      estKB: 11600,
      mods: 'Mod 46, 52, 54',
      desc: 'Mô hình LSTM độ chính xác cao nhất (tessdata_best ~11.6 MB) chuyên nhận diện dấu tiếng Việt & chữ viết tay sau xóa ô ly.',
      upgradeSummary: 'Nâng độ chính xác nhận diện chữ Việt có dấu & vở ô ly vượt trội so với bản fast mặc định (tải 1 lần lưu vĩnh viễn vào Kho 3 tầng).',
      targetRoute: { action: 'dangscammer', screen: 'SCREEN_6_SYSTEM', modName: 'OCR / ICR Độ Chính Xác Cao (Mod 52)' },
      assets: [
        {
          kind: 'asset',
          primary: 'https://cdn.jsdelivr.net/gh/naptha/tessdata@gh-pages/4.0.0_best/vie.traineddata.gz',
          mirrors: ['https://fastly.jsdelivr.net/gh/naptha/tessdata@gh-pages/4.0.0_best/vie.traineddata.gz'],
        },
      ],
    },
    {
      id: 'jsqr',
      clusterId: 'cluster_scan_handwrite',
      name: 'jsQR',
      version: '1.4.0',
      license: 'Apache-2.0',
      core: false,
      estKB: 48,
      mods: 'Mod 52',
      desc: 'Giải mã QR tức thì từ camera/ảnh không cần cấp quyền mạng.',
      upgradeSummary: 'Quét mã QR siêu nhanh ngay trên luồng camera ĐăngScammer kể cả khi tắt mạng.',
      targetRoute: { action: 'dangscammer', screen: 'SCREEN_6_SYSTEM', modName: 'Quét mã QR ĐăngScammer (Mod 52)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js',
          mirrors: ['https://unpkg.com/jsqr@1.4.0/dist/jsQR.js'],
        },
      ],
    },
    {
      id: 'zxing_js',
      clusterId: 'cluster_scan_handwrite',
      name: 'ZXing-js (@zxing/library)',
      version: '0.21.2',
      license: 'MIT',
      core: false,
      estKB: 490,
      mods: 'Mod 52',
      desc: 'Giải mã đa chuẩn Barcode 1D (EAN-13, Code128, UPC) & DataMatrix / PDF417.',
      upgradeSummary: 'Quét thêm mã vạch sách EAN-13, Code128, thẻ sinh viên & PDF417 ngoài mã QR thông thường.',
      targetRoute: { action: 'dangscammer', toolId: 'scan_qr', screen: 'SCREEN_6_SYSTEM', modName: 'Quét mã vạch ZXing (Mod 52)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.2/umd/index.min.js',
          mirrors: ['https://unpkg.com/@zxing/library@0.21.2/umd/index.min.js'],
        },
      ],
    },
    {
      id: 'perfect_freehand',
      clusterId: 'cluster_scan_handwrite',
      name: 'perfect-freehand',
      version: '1.2.2',
      license: 'MIT',
      core: false,
      estKB: 18,
      mods: 'Mod 52, 54',
      desc: 'Mô phỏng nét bút bi/bút máy biến thiên áp lực đầu-cuối mượt tự nhiên cho chữ viết tay & ký tên.',
      upgradeSummary: 'Nâng cấp chữ ký & nét chữ viết tay có thanh đậm đầu-cuối tự nhiên thay vì nét vẽ đều cứng.',
      targetRoute: { action: 'dangluoicheptay', screen: 'SCREEN_6_SYSTEM', modName: 'ĐăngLườiChépTay (Mod 54)' },
      assets: [
        {
          kind: 'esm',
          globalExport: 'PerfectFreehand',
          primary: 'https://cdn.jsdelivr.net/npm/perfect-freehand@1.2.2/dist/esm/index.mjs',
          mirrors: [
            'https://cdn.jsdelivr.net/npm/perfect-freehand@1.2.2/+esm',
            'https://unpkg.com/perfect-freehand@1.2.2/dist/esm/index.mjs',
          ],
        },
      ],
    },
    {
      id: 'opentype_js',
      clusterId: 'cluster_scan_handwrite',
      name: 'opentype.js',
      version: '1.3.4',
      license: 'MIT',
      core: false,
      estKB: 145,
      mods: 'Mod 54',
      desc: 'Đọc cấu trúc vector glyph, độ cao chữ & kerning từ font .TTF/.OTF chữ viết tay tự tạo.',
      upgradeSummary: 'Phân tích trực tiếp tệp font viết tay .TTF/.OTF để tạo độ lệch nét tự nhiên như người thật viết.',
      targetRoute: { action: 'dangluoicheptay', screen: 'SCREEN_6_SYSTEM', modName: 'ĐăngLườiChépTay Font Engine (Mod 54)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/opentype.js@1.3.4/dist/opentype.min.js',
          mirrors: [
            'https://cdnjs.cloudflare.com/ajax/libs/opentype.js/1.3.4/opentype.min.js',
            'https://unpkg.com/opentype.js@1.3.4/dist/opentype.min.js',
          ],
        },
      ],
    },
    {
      id: 'cropper_js',
      clusterId: 'cluster_scan_handwrite',
      name: 'Cropper.js',
      version: '1.6.2',
      license: 'MIT',
      core: false,
      estKB: 68,
      mods: 'Mod 52, 54',
      desc: 'Cắt ảnh, xoay góc và chọn khung ảnh thẻ / ảnh mẫu chữ viết tay siêu mượt trên cả cảm ứng.',
      upgradeSummary: 'Bổ sung khung cắt ảnh tương tác cảm ứng mượt cho ảnh thẻ ID và ảnh mẫu chữ viết tay.',
      targetRoute: { action: 'dangscammer', screen: 'SCREEN_6_SYSTEM', modName: 'Cắt ảnh ĐăngScammer (Mod 52)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/cropperjs@1.6.2/dist/cropper.min.js',
          mirrors: [
            'https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.6.2/cropper.min.js',
            'https://unpkg.com/cropperjs@1.6.2/dist/cropper.min.js',
          ],
        },
        {
          kind: 'css',
          primary: 'https://cdn.jsdelivr.net/npm/cropperjs@1.6.2/dist/cropper.min.css',
          mirrors: [
            'https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.6.2/cropper.min.css',
            'https://unpkg.com/cropperjs@1.6.2/dist/cropper.min.css',
          ],
        },
      ],
    },
    {
      id: 'pica_js',
      clusterId: 'cluster_scan_handwrite',
      name: 'Pica (Lanczos Resize)',
      version: '9.0.1',
      license: 'MIT',
      core: false,
      estKB: 42,
      mods: 'Mod 46, 52, 54',
      desc: 'Thu phóng ảnh bằng bộ lọc Lanczos đa luồng giữ độ sắc nét chữ khi nén trang scan.',
      upgradeSummary: 'Nén & thay đổi kích thước ảnh scan mà không bị răng cưa hay mờ chữ nhỏ.',
      targetRoute: { action: 'dangscammer', screen: 'SCREEN_6_SYSTEM', modName: 'Nén ảnh sắc nét (Mod 52)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/pica@9.0.1/dist/pica.min.js',
          mirrors: ['https://unpkg.com/pica@9.0.1/dist/pica.min.js'],
        },
      ],
    },

    // ==================== CỤM 4: GIẢI TRÍ (NHẠC, YOUTUBE, BACKGROUND) ====================
    {
      id: 'wavesurfer_js',
      clusterId: 'cluster_entertainment',
      name: 'wavesurfer.js',
      version: '7.8.11',
      license: 'BSD-3-Clause',
      core: false,
      estKB: 86,
      mods: 'Mod 21',
      desc: 'Vẽ dạng sóng âm thanh thật trực quan để chạm kéo chọn đoạn lặp A-B chính xác từng mili-giây.',
      upgradeSummary: 'Hiển thị biểu đồ sóng âm MP3 thật giúp kéo chọn đoạn lặp A-B học ngoại ngữ & nghe nhạc siêu chuẩn.',
      targetRoute: { screen: 'SCREEN_5_AMBIENCE', modName: 'Trình phát MP3 & Âm thanh nền (Mod 21)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/wavesurfer.js@7.8.11/dist/wavesurfer.min.js',
          mirrors: ['https://unpkg.com/wavesurfer.js@7.8.11/dist/wavesurfer.min.js'],
        },
      ],
    },
    {
      id: 'music_metadata',
      clusterId: 'cluster_entertainment',
      name: 'music-metadata-browser (ID3)',
      version: '3.9.7',
      license: 'BSD-3-Clause',
      core: false,
      estKB: 52,
      mods: 'Mod 21',
      desc: 'Đọc ảnh bìa album, tên bài hát và ca sĩ từ thẻ ID3 trong tệp MP3 nội bộ.',
      upgradeSummary: 'Tự trích xuất ảnh bìa album, tên nghệ sĩ & tiêu đề bài hát từ tệp MP3 nội bộ.',
      targetRoute: { screen: 'SCREEN_5_AMBIENCE', modName: 'Trình phát MP3 ID3 (Mod 21)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/jsmediatags@3.9.7/dist/jsmediatags.min.js',
          mirrors: ['https://unpkg.com/jsmediatags@3.9.7/dist/jsmediatags.min.js'],
        },
      ],
    },

    // ==================== CỤM 5: ĐẦU TƯ, THỜI TIẾT & TIN TỨC ====================
    {
      id: 'lightweight_charts',
      clusterId: 'cluster_finance_weather_news',
      name: 'TradingView Lightweight Charts',
      version: '4.2.1',
      license: 'Apache-2.0',
      core: false,
      estKB: 165,
      mods: 'Mod 49',
      desc: 'Biểu đồ nến tài chính, khối lượng giao dịch và chỉ báo kỹ thuật mượt mà.',
      upgradeSummary: 'Nâng cấp Đầu Tư Hôm Nay lên biểu đồ nến tương tác có phóng to & xem chi tiết từng phiên.',
      targetRoute: { action: 'invest', screen: 'SCREEN_5_AMBIENCE', modName: 'Đầu Tư Hôm Nay (Mod 49)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/lightweight-charts@4.2.1/dist/lightweight-charts.standalone.production.js',
          mirrors: ['https://unpkg.com/lightweight-charts@4.2.1/dist/lightweight-charts.standalone.production.js'],
        },
      ],
    },
    {
      id: 'chart_js',
      clusterId: 'cluster_finance_weather_news',
      name: 'Chart.js',
      version: '4.4.3',
      license: 'MIT',
      core: false,
      estKB: 215,
      mods: 'Mod 42, 43, 44, 49, 50',
      desc: 'Vẽ biểu đồ thời tiết 24h (nhiệt độ/mưa/UV), phân bổ đầu tư, nhịp viết và phân tích dữ liệu.',
      upgradeSummary: 'Nâng cấp thời tiết chi tiết 24h (nhiệt độ, mưa, UV, độ ẩm, gió, AQI), dự báo 7 ngày đồng bộ Mod 43 & biểu đồ phân bổ danh mục đầu tư.',
      targetRoute: { action: 'weather', screen: 'SCREEN_5_AMBIENCE', modName: 'Thời tiết Chi tiết 24h/7 Ngày (Mod 42/43)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js',
          mirrors: [
            'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js',
            'https://unpkg.com/chart.js@4.4.3/dist/chart.umd.js',
          ],
        },
      ],
    },

    // ==================== CỤM 6: HỆ THỐNG KHÁC (AUTOSAVE, AUTOTESTER, TOÁN, NGOẠI NGỮ) ====================
    {
      id: 'fflate',
      clusterId: 'cluster_system',
      name: 'fflate (Nén siêu tốc)',
      version: '0.8.2',
      license: 'MIT',
      core: true,
      estKB: 34,
      mods: 'Mod 04, 09, 10, 37',
      desc: 'Nén gói dữ liệu siêu nhẹ (~34 KB), giúp tự động lưu và sao lưu dự án nhanh hơn.',
      upgradeSummary: 'Nén bản tự động lưu và sao lưu dự án siêu nhanh chỉ 34 KB, không làm chậm máy.',
      targetRoute: { action: 'mod47_autosave', screen: 'SCREEN_6_SYSTEM', modName: 'Tự Động Lưu Toàn Trang (Mod 09/47)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/fflate@0.8.2/umd/index.js',
          mirrors: ['https://unpkg.com/fflate@0.8.2/umd/index.js'],
        },
      ],
    },
    {
      id: 'dexie_js',
      clusterId: 'cluster_system',
      name: 'Dexie.js',
      version: '4.0.8',
      license: 'Apache-2.0',
      core: true,
      estKB: 98,
      mods: 'Mod 04, 09, 47',
      desc: 'Lưu trữ dữ liệu bền vững trên trình duyệt giúp tự động lưu và khôi phục lịch sử cực ổn định.',
      upgradeSummary: 'Nâng cấp bộ nhớ ứng dụng bền vững cho tự động lưu toàn trang và khôi phục lịch sử.',
      targetRoute: { action: 'mod47_autosave', screen: 'SCREEN_6_SYSTEM', modName: 'Bộ Nhớ Ứng Dụng & Tự Động Lưu (Mod 04/47)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/dexie@4.0.8/dist/dexie.min.js',
          mirrors: [
            'https://cdnjs.cloudflare.com/ajax/libs/dexie/4.0.8/dexie.min.js',
            'https://unpkg.com/dexie@4.0.8/dist/dexie.min.js',
          ],
        },
      ],
    },
    {
      id: 'katex',
      clusterId: 'cluster_system',
      name: 'KaTeX (Toán học)',
      version: '0.16.11',
      license: 'MIT',
      core: true,
      estKB: 315,
      mods: 'Mod 27, 45, 50, 52',
      desc: 'Hiển thị công thức Toán/Lý/Hóa/Tài chính LaTeX sắc nét chuẩn in ấn hoàn toàn Offline.',
      upgradeSummary: 'Hiển thị công thức Toán/Lý/Hóa LaTeX sắc nét chuẩn sách in ngay cả khi mất mạng.',
      targetRoute: { action: 'calc', screen: 'SCREEN_5_AMBIENCE', modName: 'Máy tính Casio & Công thức (Mod 45)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.11/katex.min.js',
          mirrors: ['https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js'],
        },
        {
          kind: 'css',
          primary: 'https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.11/katex.min.css',
          mirrors: ['https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css'],
        },
      ],
    },
    {
      id: 'mathjs',
      clusterId: 'cluster_system',
      name: 'mathjs',
      version: '13.2.0',
      license: 'Apache-2.0',
      core: false,
      estKB: 640,
      mods: 'Mod 45, 50',
      desc: 'Động cơ toán học chuyên sâu cho Casio FX-570: giải hệ, ma trận, số phức, đạo hàm & thống kê.',
      upgradeSummary: 'Mở rộng máy tính Casio FX-570 giải ma trận, số phức, đạo hàm và biểu thức phức hợp chuẩn xác.',
      targetRoute: { action: 'calc', screen: 'SCREEN_5_AMBIENCE', modName: 'Casio FX-570VN Plus (Mod 45)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/mathjs@13.2.0/lib/browser/math.min.js',
          mirrors: [
            'https://cdnjs.cloudflare.com/ajax/libs/mathjs/13.2.0/math.min.js',
            'https://unpkg.com/mathjs@13.2.0/lib/browser/math.js',
          ],
        },
      ],
    },
    {
      id: 'wanakana',
      clusterId: 'cluster_system',
      name: 'wanakana (Tiếng Nhật)',
      version: '5.3.1',
      license: 'MIT',
      core: false,
      estKB: 22,
      mods: 'Mod 51, 53',
      desc: 'Chuyển đổi hai chiều Romaji ↔ Hiragana ↔ Katakana 100% Offline cho học tiếng Nhật & dịch thuật.',
      upgradeSummary: 'Tự động hiển thị Romaji & chuyển đổi Hiragana/Katakana tức thì không cần Internet.',
      targetRoute: { action: 'lang', screen: 'SCREEN_5_AMBIENCE', modName: 'Học Ngoại Ngữ & Dịch Thuật (Mod 51/53)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/wanakana@5.3.1/wanakana.min.js',
          mirrors: ['https://unpkg.com/wanakana@5.3.1/wanakana.min.js'],
        },
      ],
    },
    {
      id: 'pinyin_pro',
      clusterId: 'cluster_system',
      name: 'pinyin-pro (Tiếng Trung)',
      version: '3.24.2',
      license: 'MIT',
      core: false,
      estKB: 185,
      mods: 'Mod 51, 53',
      desc: 'Tự động đánh phiên âm Pinyin chuẩn thanh điệu cho Hán tự Giản thể & Phồn thể 100% Offline.',
      upgradeSummary: 'Tự động hiện phiên âm Pinyin có thanh điệu cho từ vựng & đoạn dịch tiếng Trung Offline.',
      targetRoute: { action: 'lang', screen: 'SCREEN_5_AMBIENCE', modName: 'Học Ngoại Ngữ & Dịch Thuật (Mod 51/53)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/pinyin-pro@3.24.2/dist/index.js',
          mirrors: ['https://unpkg.com/pinyin-pro@3.24.2/dist/index.js'],
        },
      ],
    },
    {
      id: 'hangul_js',
      clusterId: 'cluster_system',
      name: 'hangul-js (Tiếng Hàn)',
      version: '0.2.6',
      license: 'MIT',
      core: false,
      estKB: 14,
      mods: 'Mod 51, 53',
      desc: 'Tách và ghép nguyên âm/phụ âm Jamo tiếng Hàn siêu nhẹ 100% Offline.',
      upgradeSummary: 'Tách cấu tạo chữ Hangul (Jamo) trực quan khi luyện viết & tra từ tiếng Hàn Offline.',
      targetRoute: { action: 'lang', screen: 'SCREEN_5_AMBIENCE', modName: 'Học Ngoại Ngữ & Dịch Thuật (Mod 51/53)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/hangul-js@0.2.6/hangul.min.js',
          mirrors: ['https://unpkg.com/hangul-js@0.2.6/hangul.min.js'],
        },
      ],
    },
    {
      id: 'sortablejs',
      clusterId: 'cluster_writing',
      name: 'SortableJS',
      version: '1.15.6',
      license: 'MIT',
      core: false,
      estKB: 45,
      mods: 'Mod 08, 46, 52',
      desc: 'Kéo-thả sắp xếp thứ tự Chương truyện, tệp/trang PDF và trang ảnh scan mượt trên cả cảm ứng lẫn chuột.',
      upgradeSummary: 'Nâng cấp kéo-thả sắp xếp mượt bằng ngón tay hoặc chuột cho Cây chương (Mod 08), ĐăngLovePDF (Mod 46) và ĐăngScammer (Mod 52).',
      targetRoute: { screen: 'SCREEN_2_FILES', modName: 'Cây Chương & Kéo-Thả Trang (Mod 08/46/52)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/sortablejs@1.15.6/Sortable.min.js',
          mirrors: ['https://cdnjs.cloudflare.com/ajax/libs/Sortable/1.15.6/Sortable.min.js'],
        },
      ],
    },
    {
      id: 'panzoom',
      clusterId: 'cluster_scan_handwrite',
      name: '@panzoom/panzoom',
      version: '4.6.0',
      license: 'MIT',
      core: false,
      estKB: 12,
      mods: 'Mod 18, 52, 54',
      desc: 'Kéo xem & chụm 2 ngón phóng to/thu nhỏ siêu mượt cho Sơ đồ cốt truyện, Bản viết tay và Ảnh scan.',
      upgradeSummary: 'Nâng cấp thu phóng đa chạm và kéo khung mượt mà cho Sơ đồ cốt truyện (Mod 18), ĐăngScammer (Mod 52) và ĐăngLườiChépTay (Mod 54).',
      targetRoute: { action: 'dangluoicheptay', screen: 'SCREEN_6_SYSTEM', modName: 'Phóng to / Kéo xem mượt (Mod 18/52/54)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/@panzoom/panzoom@4.6.0/dist/panzoom.min.js',
          mirrors: ['https://unpkg.com/@panzoom/panzoom@4.6.0/dist/panzoom.min.js'],
        },
      ],
    },
    {
      id: 'dayjs',
      clusterId: 'cluster_system',
      name: 'Day.js (+ relativeTime)',
      version: '1.11.13',
      license: 'MIT',
      core: false,
      estKB: 10,
      mods: 'Mod 10, 42, 50',
      desc: 'Hiển thị thời gian tương đối ("5 phút trước", "Hôm qua") & đếm ngược báo thức đa ngôn ngữ siêu nhẹ.',
      upgradeSummary: 'Chuẩn hóa thời gian tương đối & đếm ngược báo thức đa ngôn ngữ cho Đồng hồ/Báo thức (Mod 42), Lịch sử phiên bản (Mod 10) và Tin tức (Mod 50).',
      targetRoute: { action: 'weather', screen: 'SCREEN_5_AMBIENCE', modName: 'Đồng hồ, Phiên bản & Tin tức (Mod 10/42/50)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/dayjs@1.11.13/dayjs.min.js',
          mirrors: ['https://cdnjs.cloudflare.com/ajax/libs/dayjs/1.11.13/dayjs.min.js'],
        },
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/dayjs@1.11.13/plugin/relativeTime.js',
          mirrors: ['https://cdnjs.cloudflare.com/ajax/libs/dayjs/1.11.13/plugin/relativeTime.min.js'],
        },
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/dayjs@1.11.13/locale/vi.js',
          mirrors: ['https://cdnjs.cloudflare.com/ajax/libs/dayjs/1.11.13/locale/vi.min.js'],
        },
      ],
    },
    {
      id: 'qrcode_generator',
      clusterId: 'cluster_scan_handwrite',
      name: 'qrcode-generator',
      version: '1.4.4',
      license: 'MIT',
      core: false,
      estKB: 20,
      mods: 'Mod 26, 37, 52',
      desc: 'Tạo mã QR chia sẻ nhanh từ liên kết, ghi chú hoặc tóm tắt chương ngay trên máy không cần mạng.',
      upgradeSummary: 'Bổ sung nút tạo mã QR chia sẻ nhanh hoàn toàn nội bộ trong ĐăngScammer (Mod 52), Xuất Sách (Mod 26) và Sao Lưu/Chia Sẻ (Mod 37).',
      targetRoute: { action: 'dangscammer', screen: 'SCREEN_6_SYSTEM', modName: 'Tạo mã QR chia sẻ nhanh (Mod 26/37/52)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js',
          mirrors: ['https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'],
        },
      ],
    },

    // ==================== NHÓM KIỂM THỬ & CHẤT LƯỢNG (AUTOTESTER v3.0 — NẠP LƯỜI 0 KB) ====================
    {
      id: 'axe_core',
      clusterId: 'cluster_system',
      group: 'testing_qa',
      name: 'axe-core (Kiểm toán WCAG)',
      version: '4.10.2',
      license: 'MPL-2.0',
      core: false,
      estKB: 550,
      mods: 'Mod 48 (Kiểm thử & Chất lượng)',
      desc: 'Động cơ kiểm toán chuẩn WCAG/trợ năng thật (tương phản màu, nhãn nút, cấu trúc hộp thoại & vùng chạm Mobile) — chỉ nạp lười khi mở AutoTester.',
      upgradeSummary: 'Nâng cấp Bác sĩ App (Mod 48) chạy kiểm toán trợ năng WCAG 2.1 AA thật bằng axe-core (có fallback nội bộ khi Offline).',
      targetRoute: { action: 'autotester', screen: 'SCREEN_6_SYSTEM', modName: 'Bác sĩ App AutoTester v3.0 (Kiểm thử & Chất lượng)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/axe-core@4.10.2/axe.min.js',
          mirrors: [
            'https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.2/axe.min.js',
            'https://unpkg.com/axe-core@4.10.2/axe.min.js',
          ],
        },
      ],
    },
    {
      id: 'pixelmatch_js',
      clusterId: 'cluster_system',
      group: 'testing_qa',
      name: 'pixelmatch (Hồi quy ảnh)',
      version: '6.0.0',
      license: 'ISC',
      core: false,
      estKB: 10,
      mods: 'Mod 48 (Kiểm thử & Chất lượng)',
      desc: 'Động cơ so sánh hồi quy ảnh giao diện (Visual Regression) từng điểm ảnh có chống răng cưa — chỉ nạp lười khi mở AutoTester.',
      upgradeSummary: 'Nâng cấp động cơ so sánh lệch giao diện trong Bác sĩ App v3.0 chính xác từng điểm ảnh chống răng cưa bằng pixelmatch.',
      targetRoute: { action: 'autotester', screen: 'SCREEN_6_SYSTEM', modName: 'Bác sĩ App AutoTester v3.0 (Kiểm thử & Chất lượng)' },
      assets: [
        {
          kind: 'esm',
          globalExport: 'Pixelmatch',
          primary: 'https://cdn.jsdelivr.net/npm/pixelmatch@6.0.0/index.js',
          mirrors: [
            'https://unpkg.com/pixelmatch@6.0.0/index.js',
            'https://cdn.jsdelivr.net/npm/pixelmatch@6.0.0/+esm',
          ],
        },
      ],
    },
    {
      id: 'fast_check',
      clusterId: 'cluster_system',
      group: 'testing_qa',
      name: 'fast-check (Fuzzing biên)',
      version: '3.23.1',
      license: 'MIT',
      core: false,
      estKB: 172,
      mods: 'Mod 48 (Kiểm thử & Chất lượng)',
      desc: 'Bộ sinh dữ liệu biên thông minh (property-based fuzzing) kiểm tra form, YouTube URL, máy tính Casio, bộ lọc XSS & nạp tệp — chỉ nạp lười khi mở AutoTester.',
      upgradeSummary: 'Nâng cấp kiểm thử sức chịu đựng dữ liệu biên tự động trong Bác sĩ App v3.0 bằng fast-check (có fallback Mulberry32 nội bộ).',
      targetRoute: { action: 'autotester', screen: 'SCREEN_6_SYSTEM', modName: 'Bác sĩ App AutoTester v3.0 (Kiểm thử & Chất lượng)' },
      assets: [
        {
          kind: 'esm',
          globalExport: 'FastCheck',
          primary: 'https://cdn.jsdelivr.net/npm/fast-check@3.23.1/+esm',
          mirrors: [
            'https://cdn.jsdelivr.net/npm/fast-check@3.22.0/+esm',
          ],
        },
        {
          kind: 'asset',
          primary: 'https://cdn.jsdelivr.net/npm/pure-rand@6.1.0/+esm',
          mirrors: [
            'https://cdn.jsdelivr.net/npm/pure-rand@6.0.4/+esm',
          ],
        },
      ],
    },

    // ==================== GÓI NÂNG CẤP CHUYÊN SÂU v180 (VIDEO, PDF PRO, TIN TỨC, SÁCH IN, VIẾT TAY, EXIF) ====================
    {
      id: 'fabric_js',
      clusterId: 'cluster_pdf',
      name: 'Fabric.js (Sửa & Ký PDF Vector)',
      version: '5.3.0',
      license: 'MIT',
      core: false,
      estKB: 306,
      mods: 'Mod 46c, 52',
      desc: 'Bảng vẽ & chỉnh sửa đối tượng vector tương tác (kéo-thả chữ ký, đóng dấu, che đen bảo mật, ghi chú trực tiếp lên trang PDF/ảnh scan).',
      upgradeSummary: 'Mở khóa kéo-thả, xoay và phóng to/thu nhỏ chữ ký, khung che đen và ghi chú vector trên ĐăngLovePDF & ĐăngScammer.',
      targetRoute: { action: 'danglovepdf', screen: 'SCREEN_6_SYSTEM', modName: 'Chỉnh sửa & Ký tên PDF (Mod 46c/52)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/fabric@5.3.0/dist/fabric.min.js',
          mirrors: ['https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.0/fabric.min.js'],
        },
      ],
    },
    {
      id: 'exif_js',
      clusterId: 'cluster_scan_handwrite',
      name: 'EXIF.js (Tự xoay chiều ảnh chụp)',
      version: '2.3.0',
      license: 'MIT',
      core: false,
      estKB: 40,
      mods: 'Mod 52',
      desc: 'Đọc hướng xoay gốc (EXIF Orientation) từ camera điện thoại iPhone/Android để tự xoay đúng chiều trang tài liệu khi quét.',
      upgradeSummary: 'Tự động sửa ngược/nghiêng ảnh chụp dọc từ điện thoại trước khi bẻ phẳng và lọc nét trong ĐăngScammer.',
      targetRoute: { action: 'dangscammer', screen: 'SCREEN_6_SYSTEM', modName: 'Quét tài liệu ĐăngScammer (Mod 52)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/exif-js@2.3.0/exif.js',
          mirrors: ['https://unpkg.com/exif-js@2.3.0/exif.js'],
        },
      ],
    },
    {
      id: 'hls_js',
      clusterId: 'cluster_entertainment',
      name: 'hls.js (Phát luồng Video HLS)',
      version: '1.5.17',
      license: 'Apache-2.0',
      core: false,
      estKB: 404,
      mods: 'Mod 39, 40',
      desc: 'Phát trực tiếp luồng video .m3u8 / HLS qua thẻ video chuẩn hệ thống, mở khóa Cửa sổ nổi (PiP) và phát nền mượt trên mọi trình duyệt.',
      upgradeSummary: 'Hỗ trợ mở link luồng video trực tiếp (.m3u8) kèm Cửa sổ nổi thật và lặp đoạn A–B ngay tại Tab 5.',
      targetRoute: { screen: 'SCREEN_5_AMBIENCE', modName: 'Trình phát Video & Cửa sổ nổi (Mod 39)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js',
          mirrors: ['https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.17/hls.min.js'],
        },
      ],
    },
    {
      id: 'plyr_js',
      clusterId: 'cluster_entertainment',
      name: 'Plyr (Trình phát Video Đa Nguồn)',
      version: '3.7.8',
      license: 'MIT',
      core: false,
      estKB: 149,
      mods: 'Mod 39',
      desc: 'Giao diện trình phát video chuẩn hiện đại cho video cục bộ MP4/WebM, HLS và YouTube với phím tắt, chỉnh tốc độ và Cửa sổ nổi.',
      upgradeSummary: 'Nâng cấp trình phát video cục bộ & luồng HLS với giao diện điều khiển chuẩn, phím tắt và Cửa sổ nổi mượt mà.',
      targetRoute: { screen: 'SCREEN_5_AMBIENCE', modName: 'Trình phát Video Tab 5 (Mod 39)' },
      assets: [
        {
          kind: 'style',
          primary: 'https://cdn.jsdelivr.net/npm/plyr@3.7.8/dist/plyr.css',
          mirrors: ['https://cdnjs.cloudflare.com/ajax/libs/plyr/3.7.8/plyr.css'],
        },
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/plyr@3.7.8/dist/plyr.polyfilled.min.js',
          mirrors: ['https://cdnjs.cloudflare.com/ajax/libs/plyr/3.7.8/plyr.polyfilled.min.js'],
        },
      ],
    },
    {
      id: 'nosleep_js',
      clusterId: 'cluster_entertainment',
      name: 'NoSleep.js (Giữ sáng & Phát nền)',
      version: '0.12.0',
      license: 'MIT',
      core: false,
      estKB: 16,
      mods: 'Mod 20, 21, 39',
      desc: 'Chống tắt màn hình và giữ luồng âm thanh/video phát nền ổn định trên điện thoại iOS/Android khi nghe lặp hoặc chạy Pomodoro.',
      upgradeSummary: 'Giữ màn hình luôn sáng khi xem video/đọc truyện và chống ngắt nhạc nền trên điện thoại.',
      targetRoute: { screen: 'SCREEN_5_AMBIENCE', modName: 'Phát nền & Giữ sáng màn hình (Mod 21/39)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/nosleep.js@0.12.0/dist/NoSleep.min.js',
          mirrors: ['https://cdnjs.cloudflare.com/ajax/libs/nosleep/0.12.0/NoSleep.min.js'],
        },
      ],
    },
    {
      id: 'fast_xml_parser',
      clusterId: 'cluster_finance_weather_news',
      name: 'fast-xml-parser (Đọc RSS/Atom Đa Báo)',
      version: '4.5.1',
      license: 'MIT',
      core: false,
      estKB: 27,
      mods: 'Mod 49, 50',
      desc: 'Phân tích siêu tốc nguồn tin RSS/Atom từ nhiều tờ báo Việt Nam và Quốc tế mà không phụ thuộc một cổng trung gian duy nhất.',
      upgradeSummary: 'Tăng độ ổn định và tốc độ cập nhật tin tức đầu tư & tin tức hôm nay từ nhiều nguồn báo chính thống.',
      targetRoute: { action: 'invest', screen: 'SCREEN_5_AMBIENCE', modName: 'Tin tức Đầu tư & Hôm nay (Mod 49/50)' },
      assets: [
        {
          kind: 'esm',
          globalExport: 'FastXmlParser',
          primary: 'https://cdn.jsdelivr.net/npm/fast-xml-parser@4.5.1/+esm',
          mirrors: ['https://cdn.jsdelivr.net/npm/fast-xml-parser@4.5.0/+esm'],
        },
        {
          kind: 'asset',
          primary: 'https://cdn.jsdelivr.net/npm/strnum@1.0.5/+esm',
          mirrors: ['https://cdn.jsdelivr.net/npm/strnum@1.0.4/+esm'],
        },
      ],
    },
    {
      id: 'mozilla_readability',
      clusterId: 'cluster_finance_weather_news',
      name: 'Mozilla Readability (Đọc Báo Sạch)',
      version: '0.5.0',
      license: 'Apache-2.0',
      core: false,
      estKB: 82,
      mods: 'Mod 49, 50',
      desc: 'Lõi chế độ đọc sạch của trình duyệt Firefox giúp lọc bỏ quảng cáo, thanh bên và trích xuất trọn vẹn nội dung bài báo.',
      upgradeSummary: 'Mở khóa nút Đọc gọn không quảng cáo ngay trong khung Tin tức Hôm Nay & Đầu Tư.',
      targetRoute: { action: 'invest', screen: 'SCREEN_5_AMBIENCE', modName: 'Đọc báo sạch không quảng cáo (Mod 49/50)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/@mozilla/readability@0.5.0/Readability.js',
          mirrors: ['https://unpkg.com/@mozilla/readability@0.5.0/Readability.js'],
        },
      ],
    },
    {
      id: 'fuse_js',
      clusterId: 'cluster_finance_weather_news',
      name: 'Fuse.js (Tìm Kiếm Tin Tức Tức Thì)',
      version: '7.0.0',
      license: 'Apache-2.0',
      core: false,
      estKB: 23,
      mods: 'Mod 49, 50',
      desc: 'Tìm kiếm gần đúng tức thì theo từ khóa không cần gõ chính xác 100% và tự lọc gộp các bài báo trùng tiêu đề.',
      upgradeSummary: 'Thêm ô tìm kiếm tin tức tức thì theo chủ đề (vàng, nhà đất, chứng khoán, AI...) và khử tin trùng.',
      targetRoute: { action: 'invest', screen: 'SCREEN_5_AMBIENCE', modName: 'Tìm kiếm Tin tức nhanh (Mod 49/50)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/fuse.js@7.0.0/dist/fuse.min.js',
          mirrors: ['https://cdnjs.cloudflare.com/ajax/libs/fuse.js/7.0.0/fuse.min.js'],
        },
      ],
    },
    {
      id: 'technicalindicators',
      clusterId: 'cluster_finance_weather_news',
      name: 'technicalindicators (Chỉ Báo Tài Chính)',
      version: '3.1.0',
      license: 'MIT',
      core: false,
      estKB: 80,
      mods: 'Mod 49',
      desc: 'Tính chuẩn xác các chỉ báo RSI, MACD, Dải Bollinger, EMA/SMA phủ lên biểu đồ nến và chuyển thành nhận xét bình dân.',
      upgradeSummary: 'Bổ sung đường Dải Bollinger, MACD, RSI chuẩn tài chính kèm tóm tắt 1 câu dễ hiểu trên Đầu tư Hôm Nay.',
      targetRoute: { action: 'invest', screen: 'SCREEN_5_AMBIENCE', modName: 'Biểu đồ & Chỉ báo Đầu tư (Mod 49)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/technicalindicators@3.1.0/dist/browser.js',
          mirrors: ['https://unpkg.com/technicalindicators@3.1.0/dist/browser.js'],
        },
      ],
    },
    {
      id: 'rough_js',
      clusterId: 'cluster_scan_handwrite',
      name: 'Rough.js (Vẽ Bảng & Khung Tay Thật)',
      version: '4.6.6',
      license: 'MIT',
      core: false,
      estKB: 27,
      mods: 'Mod 54',
      desc: 'Vẽ bảng biểu, đường gạch chân, khung tiêu đề và nét gạch sửa bằng nét mực rung tự nhiên như kẻ thước bằng tay.',
      upgradeSummary: 'Nâng cấp bảng biểu, gạch chân và khung nhấn trong ĐăngLườiChépTay trông tự nhiên như vẽ tay trên giấy thật.',
      targetRoute: { action: 'dangluoicheptay', screen: 'SCREEN_6_SYSTEM', modName: 'ĐăngLườiChépTay (Mod 54)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/roughjs@4.6.6/bundled/rough.js',
          mirrors: ['https://unpkg.com/roughjs@4.6.6/bundled/rough.js'],
        },
      ],
    },
    {
      id: 'simplex_noise',
      clusterId: 'cluster_scan_handwrite',
      name: 'Simplex-Noise (Độ Tự Nhiên Chữ & Giấy)',
      version: '4.0.3',
      license: 'MIT',
      core: false,
      estKB: 5,
      mods: 'Mod 54',
      desc: 'Tạo độ nghiêng dòng viết, lực ấn bút thay đổi liên tục theo mạch chữ và ánh sáng giấy chụp ảnh mượt tự nhiên.',
      upgradeSummary: 'Giúp nét chữ và độ sáng tờ giấy trong ĐăngLườiChépTay có nhịp điệu tự nhiên như người thật viết.',
      targetRoute: { action: 'dangluoicheptay', screen: 'SCREEN_6_SYSTEM', modName: 'ĐăngLườiChépTay (Mod 54)' },
      assets: [
        {
          kind: 'esm',
          globalExport: 'SimplexNoise',
          primary: 'https://cdn.jsdelivr.net/npm/simplex-noise@4.0.3/+esm',
          mirrors: ['https://unpkg.com/simplex-noise@4.0.3/dist/esm/simplex-noise.js'],
        },
      ],
    },
    {
      id: 'paged_js',
      clusterId: 'cluster_pdf',
      name: 'Paged.js (Dàn Trang Sách In Chuẩn NXB)',
      version: '0.4.3',
      license: 'MIT',
      core: false,
      estKB: 900,
      mods: 'Mod 26',
      desc: 'Dàn trang sách in theo chuẩn CSS Paged Media: tiêu đề đầu trang tự động theo từng chương, đánh số trang chẵn/lẻ & chống dòng lẻ.',
      upgradeSummary: 'Mở khóa chế độ Dàn trang chuẩn Sách In có đầu trang theo chương và đánh số trang đẹp mắt trong Xuất truyện PDF (Mod 26).',
      targetRoute: { action: 'mod26_export', screen: 'SCREEN_6_SYSTEM', modName: 'Xuất Truyện PDF Nghệ Thuật (Mod 26)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/pagedjs@0.4.3/dist/paged.polyfill.js',
          mirrors: ['https://unpkg.com/pagedjs@0.4.3/dist/paged.polyfill.js'],
        },
      ],
    },

    // ==================== GÓI NÂNG CẤP CHUYÊN SÂU v181 (FONT VIẾT TAY THẬT, ICR ONNX, PDF VECTOR, ECHARTS, TIỂU THUYẾT GIA) ====================
    {
      id: 'imagetracer_js',
      clusterId: 'cluster_scan_handwrite',
      name: 'ImageTracerJS (Vector Hóa Nét Chữ Viết Tay)',
      version: '1.2.6',
      license: 'MIT',
      core: false,
      estKB: 15,
      mods: 'Mod 54',
      desc: 'Chuyển nét mực viết tay đã xóa nền ô ly thành đường cong vector SVG mượt để opentype.js biên dịch thành tệp Font .TTF thật.',
      upgradeSummary: 'Biến trực tiếp ảnh chữ viết tay của bạn thành đường nét vector để đóng gói thành Font .TTF dùng vĩnh viễn.',
      targetRoute: { action: 'dangluoicheptay', screen: 'SCREEN_6_SYSTEM', modName: 'ĐăngLườiChépTay Font Forge (Mod 54)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/imagetracerjs@1.2.6/imagetracer_v1.2.6.min.js',
          mirrors: ['https://unpkg.com/imagetracerjs@1.2.6/imagetracer_v1.2.6.js'],
        },
      ],
    },
    {
      id: 'transformers_js',
      clusterId: 'cluster_scan_handwrite',
      name: 'Bộ đọc chữ viết tay ngoại tuyến',
      version: '3.5.1',
      license: 'Apache-2.0',
      core: false,
      estKB: 520,
      mods: 'Mod 46, 52',
      desc: 'Đọc chữ viết tay trực tiếp trên trình duyệt không cần mạng và hoàn toàn miễn phí.',
      upgradeSummary: 'Mở khóa tính năng đọc chữ viết tay trực tiếp trên trình duyệt trong ĐăngScammer & ĐăngLovePDF.',
      targetRoute: { action: 'danglovepdf', screen: 'SCREEN_6_SYSTEM', modName: 'Đọc chữ viết tay ngoại tuyến (Mod 46/52)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/dist/transformers.min.js',
          mirrors: ['https://unpkg.com/@huggingface/transformers@3.5.1/dist/transformers.min.js'],
        },
      ],
    },
    {
      id: 'echarts_js',
      clusterId: 'cluster_finance_weather_news',
      name: 'Apache ECharts (Biểu Đồ 3× HiDPI Cho PDF & Báo Cáo)',
      version: '5.5.1',
      license: 'Apache-2.0',
      core: false,
      estKB: 980,
      mods: 'Mod 49, 50, Tab 4',
      desc: 'Dựng biểu đồ tài chính, vĩ mô, giá vàng, rủi ro Radar và nhịp độ chương truyện ở độ nét 3× HiDPI để xuất vào PDF đẹp chuẩn tạp chí.',
      upgradeSummary: 'Nâng cấp biểu đồ siêu nét cho Đầu Tư Hôm Nay (Mod 49), Tin Tức Mới Nhất (Mod 50) và Bản Đồ Nhịp Truyện (Tab 4).',
      targetRoute: { action: 'invest_today', screen: 'SCREEN_5_AMBIENCE', modName: 'Biểu đồ Báo Cáo ECharts (Mod 49/50)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/echarts@5.5.1/dist/echarts.min.js',
          mirrors: ['https://unpkg.com/echarts@5.5.1/dist/echarts.min.js'],
        },
      ],
    },
    {
      id: 'pdfmake_js',
      clusterId: 'cluster_pdf',
      name: 'pdfmake + Be Vietnam Pro TTF (PDF Vector Tiếng Việt)',
      version: '0.2.15',
      license: 'MIT',
      core: false,
      estKB: 1250,
      mods: 'Mod 49, 50, 46',
      desc: 'Xuất PDF Vector tiếng Việt chuẩn báo chí: bôi đen copy được, tìm kiếm Ctrl+F được, zoom vô hạn không vỡ chữ, tự ngắt bảng biểu & link nguồn bấm được.',
      upgradeSummary: 'Mở khóa xuất PDF Vector sắc nét tuyệt đối cho Đầu Tư Hôm Nay (Mod 49) & 30 Phút Thông Thái (Mod 50).',
      targetRoute: { action: 'invest_today', screen: 'SCREEN_5_AMBIENCE', modName: 'Xuất Báo Cáo PDF Vector (Mod 49/50)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/pdfmake@0.2.15/build/pdfmake.min.js',
          mirrors: ['https://unpkg.com/pdfmake@0.2.15/build/pdfmake.min.js'],
        },
        {
          kind: 'asset',
          primary: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/bevietnampro/BeVietnamPro-Regular.ttf',
          mirrors: ['https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/bevietnampro/BeVietnamPro-Regular.ttf'],
        },
        {
          kind: 'asset',
          primary: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/bevietnampro/BeVietnamPro-Bold.ttf',
          mirrors: ['https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/bevietnampro/BeVietnamPro-Bold.ttf'],
        },
      ],
    },
    {
      id: 'jspdf_autotable',
      clusterId: 'cluster_pdf',
      name: 'jsPDF-AutoTable (Bảng Biểu PDF Chuẩn)',
      version: '3.8.4',
      license: 'MIT',
      core: false,
      estKB: 36,
      mods: 'Mod 46, 49, 50',
      desc: 'Tự động dàn trang bảng biểu tài chính, danh mục nguồn tin và dữ liệu so sánh có màu xen kẽ đẹp mắt trong PDF.',
      upgradeSummary: 'Hỗ trợ xuất bảng biểu tài chính và thống kê gọn đẹp nhiều trang không bị cắt ngang dòng.',
      targetRoute: { action: 'danglovepdf', screen: 'SCREEN_6_SYSTEM', modName: 'Bảng Biểu PDF (Mod 46/49/50)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js',
          mirrors: ['https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.4/jspdf.plugin.autotable.min.js'],
        },
      ],
    },
    {
      id: 'diff_js',
      clusterId: 'cluster_writing',
      name: 'jsdiff (So Sánh Bản Nháp Từng Từ)',
      version: '7.0.0',
      license: 'BSD-3-Clause',
      core: false,
      estKB: 26,
      mods: 'Mod 10, Tab 1',
      desc: 'So sánh từng từ giữa 2 phiên bản bản thảo chương tiểu thuyết (tô xanh chữ thêm, gạch đỏ chữ xóa) ngay trên máy.',
      upgradeSummary: 'Giúp tác giả đối chiếu chi tiết thay đổi giữa các lần chỉnh sửa chương trước khi khôi phục.',
      targetRoute: { screen: 'SCREEN_1_WRITE', modName: 'So Sánh Phiên Bản Truyện (Tab 1/Mod 10)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/diff@7.0.0/dist/diff.min.js',
          mirrors: ['https://cdnjs.cloudflare.com/ajax/libs/jsdiff/7.0.0/diff.min.js'],
        },
      ],
    },
    {
      id: 'minisearch_js',
      clusterId: 'cluster_writing',
      name: 'MiniSearch (Tìm Toàn Truyện & Gọi @Nhân Vật)',
      version: '7.1.1',
      license: 'MIT',
      core: false,
      estKB: 20,
      mods: 'Tab 1, Tab 2, Tab 4',
      desc: 'Tìm kiếm toàn văn siêu tốc <5ms xuyên hàng trăm chương và Story Bible — hỗ trợ Tìm & Thay thế toàn truyện và gõ @ gọi nhanh nhân vật.',
      upgradeSummary: 'Đổi tên nhân vật/địa danh xuyên toàn bộ truyện trong 1 chạm và gợi ý @Nhân vật tức thì khi gõ Tab 1.',
      targetRoute: { screen: 'SCREEN_1_WRITE', modName: 'Tìm Toàn Truyện & Gọi @Lore (Tab 1–4)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/minisearch@7.1.1/dist/umd/index.min.js',
          mirrors: ['https://cdn.jsdelivr.net/npm/minisearch@7.1.1/dist/umd/index.js'],
        },
      ],
    },

    // ==================== CỤM GIỌNG ĐĂNG v182 (PHÂN TÍCH GIỌNG, VAD, F0, DSP & XUẤT MP3) ====================
    {
      id: 'meyda',
      clusterId: 'cluster_entertainment',
      name: 'Meyda (Phân tích âm sắc & MFCC)',
      version: '5.6.3',
      license: 'MIT',
      core: false,
      estKB: 58,
      mods: 'Mod 55 (Giọng Đăng)',
      desc: 'Trích xuất đặc trưng âm sắc giọng nói (RMS, Spectral Centroid, ZCR, MFCC) trực tiếp trên trình duyệt để lập hồ sơ giọng mẫu và chấm độ sạch.',
      upgradeSummary: 'Mở khóa phân tích âm sắc & chấm điểm chất lượng mẫu ghi âm chuyên sâu cho phòng thu Giọng Đăng (Mod 55).',
      targetRoute: { action: 'giongdang', screen: 'SCREEN_6_SYSTEM', modName: 'Phòng Thu Giọng Đăng (Mod 55)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/meyda@5.6.3/dist/web/meyda.min.js',
          mirrors: ['https://unpkg.com/meyda@5.6.3/dist/web/meyda.min.js'],
        },
      ],
    },
    {
      id: 'pitchy',
      clusterId: 'cluster_entertainment',
      name: 'Đo độ trầm bổng giọng nói trực tiếp',
      version: '4.0.2',
      license: 'MIT',
      core: false,
      estKB: 14,
      mods: 'Mod 55 (Giọng Đăng)',
      desc: 'Đo độ lên xuống giọng nói trực tiếp khi ghi âm để giúp bạn đọc tự nhiên, tránh đều đều.',
      upgradeSummary: 'Hiển thị biểu đồ lên xuống giọng trực tiếp khi ghi âm mẫu trong Giọng Đăng.',
      targetRoute: { action: 'giongdang', screen: 'SCREEN_6_SYSTEM', modName: 'Phòng Thu Giọng Đăng (Mod 55)' },
      assets: [
        {
          kind: 'esm',
          globalExport: 'Pitchy',
          primary: 'https://cdn.jsdelivr.net/npm/pitchy@4.0.2/+esm',
          mirrors: ['https://cdn.jsdelivr.net/npm/pitchy@4.0.1/+esm'],
        },
      ],
    },
    {
      id: 'vad_web_silero',
      clusterId: 'cluster_entertainment',
      name: 'Silero VAD Web (Tách khoảng lặng giọng nói)',
      version: '0.0.19',
      license: 'ISC',
      core: false,
      estKB: 420,
      mods: 'Mod 55 (Giọng Đăng)',
      desc: 'Nhận diện chính xác đoạn có tiếng nói để tự cắt sạch khoảng lặng đầu/cuối khi ghi âm.',
      upgradeSummary: 'Tự động cắt sạch khoảng lặng và tạp âm đầu/cuối mỗi mẫu thu trong Giọng Đăng.',
      targetRoute: { action: 'giongdang', screen: 'SCREEN_6_SYSTEM', modName: 'Phòng Thu Giọng Đăng (Mod 55)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.19.2/dist/ort.min.js',
          mirrors: ['https://unpkg.com/onnxruntime-web@1.19.2/dist/ort.min.js'],
        },
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/@ricky0123/vad-web@0.0.19/dist/bundle.min.js',
          mirrors: ['https://unpkg.com/@ricky0123/vad-web@0.0.19/dist/bundle.min.js'],
        },
      ],
    },
    {
      id: 'lamejs',
      clusterId: 'cluster_entertainment',
      name: 'lamejs (Xuất file âm thanh MP3)',
      version: '1.2.1',
      license: 'LGPL',
      core: false,
      estKB: 165,
      mods: 'Mod 55 (Giọng Đăng)',
      desc: 'Nén và xuất bản đọc tiểu thuyết / báo cáo thành tệp MP3 gọn nhẹ trực tiếp ngay trên trình duyệt không cần máy chủ.',
      upgradeSummary: 'Cho phép tải xuống bản đọc sách nói / podcast Giọng Đăng dưới dạng tệp MP3 siêu gọn ngay trên máy.',
      targetRoute: { action: 'giongdang', screen: 'SCREEN_6_SYSTEM', modName: 'Phòng Thu Giọng Đăng (Mod 55)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js',
          mirrors: ['https://unpkg.com/lamejs@1.2.1/lame.min.js'],
        },
      ],
    },
    {
      id: 'tone_js',
      clusterId: 'cluster_entertainment',
      name: 'Tone.js (Hậu kỳ DSP & Nén chuẩn Podcast)',
      version: '14.8.49',
      license: 'MIT',
      core: false,
      estKB: 310,
      mods: 'Mod 55 (Giọng Đăng)',
      desc: 'Bộ xử lý âm thanh Web Audio DSP chuyên nghiệp (EQ, Compressor, Pitch Shift, Limiter) cho hậu kỳ giọng đọc mượt như Podcast.',
      upgradeSummary: 'Áp bộ lọc hậu kỳ phòng thu mượt mà và chống vỡ tiếng cho đầu ra giọng đọc của Giọng Đăng.',
      targetRoute: { action: 'giongdang', screen: 'SCREEN_6_SYSTEM', modName: 'Phòng Thu Giọng Đăng (Mod 55)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/tone@14.8.49/build/Tone.js',
          mirrors: ['https://unpkg.com/tone@14.8.49/build/Tone.js'],
        },
      ],
    },
    {
      id: 'soundtouch_js',
      clusterId: 'cluster_entertainment',
      name: 'Tinh chỉnh tốc độ & độ trầm bổng giọng đọc',
      version: '0.2.1',
      license: 'LGPL-2.1 / MIT',
      core: false,
      estKB: 28,
      mods: 'Mod 55 (Giọng Đăng)',
      desc: 'Giúp chỉnh tốc độ và độ trầm bổng của giọng nói mượt mà, không bị rè tiếng.',
      upgradeSummary: 'Triệt tiêu hoàn toàn tiếng rè lọc lược khi tinh chỉnh cao độ và nhịp đọc giọng thật trên trình duyệt Mobile & PC.',
      targetRoute: { action: 'giongdang', screen: 'SCREEN_6_SYSTEM', modName: 'Phòng Thu Giọng Đăng (Mod 55)' },
      assets: [
        {
          kind: 'esm',
          globalExport: 'soundtouch',
          primary: 'https://cdn.jsdelivr.net/npm/soundtouchjs@0.2.1/+esm',
          mirrors: ['https://esm.sh/soundtouchjs@0.2.1'],
        },
      ],
    },
    {
      id: 'signature_pad',
      clusterId: 'cluster_scan_handwrite',
      name: 'Signature Pad (Vẽ Nét Bút Bézier Nhạy Lực Vuốt)',
      version: '5.0.4',
      license: 'MIT',
      core: false,
      estKB: 14,
      mods: 'Mod 54 (ĐăngLườiChépTay)',
      desc: 'Thư viện vẽ nét chữ tay & chữ ký cảm biến vận tốc vuốt mượt mà bằng ngón tay/chuột (nét thanh đậm tự nhiên như bút thật).',
      upgradeSummary: 'Nâng cấp Bảng Vẽ Chữ Tay Trực Tiếp của ĐăngLườiChépTay với đường cong Bézier thanh đậm siêu mượt.',
      targetRoute: { action: 'dangluoicheptay', screen: 'SCREEN_6_SYSTEM', modName: 'ĐăngLườiChépTay (Mod 54)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/signature_pad@5.0.4/dist/signature_pad.umd.min.js',
          mirrors: ['https://unpkg.com/signature_pad@5.0.4/dist/signature_pad.umd.min.js'],
        },
      ],
    },
    {
      id: 'hanzi_writer',
      clusterId: 'cluster_scan_handwrite',
      name: 'Hanzi Writer (Nét & Cấu Trúc Hán Tự Giản/Phồn Thể)',
      version: '3.5.0',
      license: 'MIT',
      core: false,
      estKB: 36,
      mods: 'Mod 54 (ĐăngLườiChépTay) · Mod 51 (Học Ngoại Ngữ)',
      desc: 'Cung cấp dữ liệu nét bút chuẩn cho chữ Hán Giản thể (zh-CN) và Phồn thể (zh-TW) dùng cho tờ mẫu viết tay & luyện viết.',
      upgradeSummary: 'Hỗ trợ tờ mẫu viết tay và minh họa thứ tự nét chuẩn cho tiếng Trung Giản thể & Phồn thể.',
      targetRoute: { action: 'dangluoicheptay', screen: 'SCREEN_6_SYSTEM', modName: 'ĐăngLườiChépTay (Mod 54)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/hanzi-writer@3.5.0/dist/hanzi-writer.min.js',
          mirrors: ['https://unpkg.com/hanzi-writer@3.5.0/dist/hanzi-writer.min.js'],
        },
      ],
    },
    {
      id: 'dash_js',
      clusterId: 'cluster_entertainment',
      name: 'dash.js (Phát Luồng MPEG-DASH Cho OS PiP & Phát Nền)',
      version: '4.7.4',
      license: 'BSD-3-Clause',
      core: false,
      estKB: 240,
      mods: 'Mod 39 (YouTube Phát Nền & Cửa Sổ Nổi Mobile)',
      desc: 'Trình phát chuẩn công nghiệp MPEG-DASH hỗ trợ luồng âm thanh/video trực tiếp từ Piped/Invidious/Local yt-dlp vào HTML5 Video để bật OS PiP & khóa màn hình.',
      upgradeSummary: 'Tăng cường độ ổn định khi dò luồng phát nền & cửa sổ nổi YouTube trên điện thoại.',
      targetRoute: { action: 'youtube', screen: 'SCREEN_5_AMBIENCE', modName: 'YouTube Phát Nền (Mod 39)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/dashjs@4.7.4/dist/dash.all.min.js',
          mirrors: ['https://unpkg.com/dashjs@4.7.4/dist/dash.all.min.js'],
        },
      ],
    },
    {
      id: 'yt_dlp_local',
      clusterId: 'cluster_entertainment',
      name: 'yt-dlp (Cầu Nối Giải Mã Stream YouTube OSS Cục Bộ · 0% Chặn Bot)',
      version: 'local-oss',
      license: 'Unlicense',
      core: false,
      estKB: 1,
      mods: 'Mod 39 (YouTube Phát Nền & Cửa Sổ Nổi Mobile)',
      desc: 'Tích hợp sẵn trên máy chủ OSS cục bộ (scripts/giong-dang-server) giúp điện thoại qua Wi-Fi LAN lấy luồng phát nền & PiP tức thì không bao giờ bị YouTube chặn bot.',
      upgradeSummary: 'Mở khóa tầng giải mã luồng YouTube siêu tốc qua máy chủ OSS cục bộ cho Mobile PiP & khóa màn hình.',
      targetRoute: { action: 'youtube', screen: 'SCREEN_5_AMBIENCE', modName: 'YouTube Phát Nền (Mod 39)' },
      builtinLocalBridge: true,
      assets: [],
    },
    {
      id: 'onnxruntime_web',
      clusterId: 'cluster_system',
      name: 'ONNX Runtime Web (Lõi Giọng Đọc Thật Mobile)',
      version: '1.20.1',
      addedInVersion: 'v213',
      license: 'MIT',
      core: true,
      estKB: 420,
      mods: 'Mod 55 (Giọng Đăng trên Điện thoại)',
      desc: 'Thư viện mã nguồn mở giúp chuyển đổi màu giọng thật trực tiếp trên điện thoại mà không cần máy tính hay máy chủ ngoài.',
      upgradeSummary: 'Tăng tốc nhân bản giọng nói thật trực tiếp trên trình duyệt điện thoại và lưu ngoại tuyến.',
      targetRoute: { action: 'giongdang', screen: 'SCREEN_1_WRITE', modName: 'Phòng thu Giọng Đăng (Mod 55)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.min.js',
          mirrors: ['https://unpkg.com/onnxruntime-web@1.20.1/dist/ort.min.js'],
        },
      ],
    },
    {
      id: 'prosody_lexicon_6lang',
      clusterId: 'cluster_system',
      name: 'Bộ Tách Cụm Từ Ghép & Nhấn Nhá 6 Ngôn Ngữ (Giọng Đăng v214)',
      version: '2.15.0',
      addedInVersion: 'v215',
      license: 'MIT',
      core: true,
      estKB: 18,
      mods: 'Mod 55 (Giọng Đăng — 6 Ngôn Ngữ)',
      desc: 'Tự động giữ liền cụm giờ, số, từ ghép và nhận diện từ láy, câu thoại, câu cảm thán cho đủ 6 ngôn ngữ để giọng đọc liền mạch, có nhấn nhá như người thật.',
      upgradeSummary: 'Chấm dứt ngắt vụn giữa từ ghép và tăng độ biểu cảm, nhấn nhá cho Giọng Đăng trên cả 6 ngôn ngữ.',
      targetRoute: { action: 'giongdang', screen: 'SCREEN_1_WRITE', modName: 'Phòng thu Giọng Đăng (Mod 55)' },
      assets: [
        {
          kind: 'script',
          primary: './modules/giongdang/giongDangProsodyLexicon6Lang.js',
          mirrors: ['./modules/giongdang/giongDangProsodyLexicon6Lang.js'],
        },
      ],
    },
    {
      id: 'budoux_cjk_ja',
      clusterId: 'cluster_system',
      name: 'BudouX (Chia Nhịp Ngắt Cụm Tiếng Trung & Tiếng Nhật)',
      version: '0.7.0',
      addedInVersion: 'v215',
      license: 'Apache-2.0',
      core: false,
      estKB: 224,
      mods: 'Mod 55 (Giọng Đăng — Trung · Nhật · Đài Loan)',
      desc: 'Thư viện mã nguồn mở của Google giúp chia nhịp hơi thở chính xác theo cụm ngữ nghĩa tiếng Trung và tiếng Nhật, không cắt đứt thành ngữ.',
      upgradeSummary: 'Bổ sung bộ chia cụm ngữ nghĩa siêu nhẹ của Google (bản ESM 0 phụ thuộc) cho giọng đọc tiếng Trung và tiếng Nhật tự nhiên hơn.',
      targetRoute: { action: 'giongdang', screen: 'SCREEN_1_WRITE', modName: 'Phòng thu Giọng Đăng (Mod 55)' },
      assets: [
        {
          kind: 'esm',
          globalExport: 'BudouX',
          primary: 'https://cdn.jsdelivr.net/npm/budoux@0.7.0/+esm',
          mirrors: ['https://fastly.jsdelivr.net/npm/budoux@0.7.0/+esm'],
        },
      ],
    },
    {
      id: 'decimal_js_light',
      clusterId: 'cluster_finance_weather_news',
      name: 'Decimal.js Light (Tính Toán Tài Chính Chính Xác Cao)',
      version: '2.5.1',
      addedInVersion: 'v219',
      license: 'MIT',
      core: false,
      estKB: 7,
      mods: 'Mod 45 (Máy Tính Khoa Học & 40 Công Thức Tài Chính)',
      desc: 'Thư viện số thập phân chính xác tùy ý siêu nhẹ (~6 KB) giúp tính dòng tiền đều, IRR, NPV, trái phiếu và lãi kép không bị sai số làm tròn.',
      upgradeSummary: 'Nâng cấp độ chính xác chuẩn bảng tính tài chính cho 40 công thức Toán Tài Chính trong Máy tính Mod 45.',
      targetRoute: { action: 'fx570', screen: 'SCREEN_1_WRITE', modName: 'Máy Tính Casio FX-570 & Đồ Thị (Mod 45)' },
      assets: [
        {
          kind: 'script',
          primary: 'https://cdn.jsdelivr.net/npm/decimal.js-light@2.5.1/decimal.min.js',
          mirrors: [
            'https://fastly.jsdelivr.net/npm/decimal.js-light@2.5.1/decimal.min.js',
            'https://unpkg.com/decimal.js-light@2.5.1/decimal.min.js',
          ],
        },
      ],
    },
    {
      id: 'perfect_freehand_mini_local',
      clusterId: 'cluster_scan_handwrite',
      name: 'Perfect Freehand Mini (Bản Nội Bộ Nét Bút Bi Biến Thiên Lực Nhấn)',
      version: '1.2.2',
      addedInVersion: 'v219',
      license: 'MIT',
      core: false,
      estKB: 4,
      mods: 'Mod 54 (ĐăngLườiChépTay — Viết Tay Siêu Thật)',
      desc: 'Biến đường tâm nét chữ thành nét bút bi có độ đậm nhạt mượt theo tốc độ tay và vuốt nhọn tự nhiên ở đầu/đuôi nét vẩy.',
      upgradeSummary: 'Tạo độ đậm nhạt tự nhiên ở từng đầu nét vẩy bút bi cho 4 họ chữ viết tay trong ĐăngLườiChépTay.',
      targetRoute: { action: 'dangluoicheptay', screen: 'SCREEN_6_SYSTEM', modName: 'ĐăngLườiChépTay (Mod 54)' },
      assets: [
        {
          kind: 'script',
          primary: './modules/dangluoicheptay/vendor/perfectFreehandMini.js',
          mirrors: [
            './modules/dangluoicheptay/vendor/perfectFreehandMini.js',
            'https://cdn.jsdelivr.net/npm/perfect-freehand@1.2.2/+esm',
          ],
        },
      ],
    },
  ]);

  const LIB_ID_ALIASES = Object.freeze({
    docx: 'docx_js',
    upng: 'upng_js',
    upng_pica: 'upng_js',
    pica: 'pica_js',
    opencv: 'opencv_js',
    tesseract: 'tesseract_js',
    zxing: 'zxing_js',
    cropper: 'cropper_js',
    opentype: 'opentype_js',
    xlsx: 'sheetjs_xlsx',
    wavesurfer: 'wavesurfer_js',
    music_metadata_browser: 'music_metadata',
    jsmediatags: 'music_metadata',
    'lightweight-charts': 'lightweight_charts',
    tradingview: 'lightweight_charts',
    chartjs: 'chart_js',
    chart: 'chart_js',
    sortable: 'sortablejs',
    sortable_js: 'sortablejs',
    SortableJS: 'sortablejs',
    '@panzoom/panzoom': 'panzoom',
    panzoom_js: 'panzoom',
    day_js: 'dayjs',
    qrcode: 'qrcode_generator',
    'qrcode-generator': 'qrcode_generator',
    'axe-core': 'axe_core',
    axe: 'axe_core',
    pixelmatch: 'pixelmatch_js',
    'fast-check': 'fast_check',
    fastcheck: 'fast_check',
    fabric: 'fabric_js',
    exif: 'exif_js',
    hls: 'hls_js',
    plyr: 'plyr_js',
    nosleep: 'nosleep_js',
    'fast-xml-parser': 'fast_xml_parser',
    readability: 'mozilla_readability',
    fuse: 'fuse_js',
    'technical-indicators': 'technicalindicators',
    rough: 'rough_js',
    roughjs: 'rough_js',
    'simplex-noise': 'simplex_noise',
    paged: 'paged_js',
    pagedjs: 'paged_js',
  });

  function resolveLibId(libId) {
    const key = String(libId || '').trim();
    return LIB_ID_ALIASES[key] || key;
  }

  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatSize(bytes) {
    const n = Math.max(0, Number(bytes) || 0);
    if (n < 1024) return `${Math.round(n)} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
    return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  class NoirOssRuntimeHub {
    constructor() {
      this.CACHE_NAME = OSS_CACHE_NAME;
      this.CLUSTERS = OSS_CLUSTERS;
      this.CATALOG = OSS_LIBRARY_CATALOG;
      this._listeners = new Set();
      this._loadedRuntime = new Map();
      this._cornerTimer = null;
      this._state = {
        checked: false,
        checking: false,
        busy: false,
        busyLibId: '',
        busyClusterId: '',
        busyMode: '',
        abortCtrl: null,
        totalCachedBytes: 0,
        statusMsg: '',
        progress: {
          percent: 0,
          loadedBytes: 0,
          totalBytes: 0,
          speedBps: 0,
          currentLibName: '',
          currentIndex: 0,
          totalCount: 0,
        },
        items: {},
      };
      this._hydrateMetaSync();
      this._idbPromise = null;
      this._diskManifestCache = null;
      this._dismissedBannerMissingCount = -1;
      this._requestPersistentBrowserStorage();
      // Khi người dùng vừa nối lại Thư mục ổ cứng hoặc mở khóa Gate → tự quét 07_Kho_Thu_Vien_OSS_Offline (0 KB tải lại!) & cập nhật thanh báo thiếu OSS ngay sau màn hình chính
      const busObj = NS.bus || NS.eventBus || NS.events;
      if (busObj?.on) {
        const triggerDiskRescan = () => {
          setTimeout(() => {
            this.scanAndReconcileAllStores()
              .then(() => this.refreshStatus())
              .catch(() => {})
              .finally(() => this.renderMainScreenMissingOssBanner());
          }, 350);
        };
        busObj.on('gate:unlocked', triggerDiskRescan);
        busObj.on(NS.constants?.EVENTS?.FS_CONNECTED || 'fs:connected', triggerDiskRescan);
      }
    }

    _requestPersistentBrowserStorage() {
      try {
        if (globalScope.navigator?.storage?.persist) {
          globalScope.navigator.storage.persist().catch(() => {});
        }
      } catch (_eP) {}
    }

    _openOssBlobIdb() {
      if (this._idbPromise) return this._idbPromise;
      this._idbPromise = new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
          reject(new Error('No IndexedDB'));
          return;
        }
        const req = indexedDB.open(OSS_IDB_NAME, 1);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(OSS_IDB_STORE)) {
            db.createObjectStore(OSS_IDB_STORE, { keyPath: 'url' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return this._idbPromise;
    }

    async _putAssetToIdb(url, libId, version, contentType, bytesBuf) {
      try {
        const db = await this._openOssBlobIdb();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(OSS_IDB_STORE, 'readwrite');
          tx.objectStore(OSS_IDB_STORE).put({
            url,
            libId,
            version,
            contentType: contentType || 'application/javascript;charset=utf-8',
            bytes: bytesBuf,
            size: bytesBuf?.byteLength || 0,
            savedAt: Date.now(),
          });
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        });
        return true;
      } catch (_e) {
        return false;
      }
    }

    async _getAssetFromIdb(url) {
      try {
        const db = await this._openOssBlobIdb();
        return await new Promise((resolve, reject) => {
          const tx = db.transaction(OSS_IDB_STORE, 'readonly');
          const req = tx.objectStore(OSS_IDB_STORE).get(url);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
        });
      } catch (_e) {
        return null;
      }
    }

    _assetDiskFileName(libId, assetIdx) {
      const safeId = String(libId || 'lib').replace(/[^a-zA-Z0-9_-]/g, '_');
      return `${safeId}__a${assetIdx}.bin`;
    }

    async _readDiskManifest() {
      if (!NS.fsEngine?.isConnected?.() || typeof NS.fsEngine?.readTextFile !== 'function') {
        return null;
      }
      try {
        const raw = await NS.fsEngine.readTextFile(OSS_DISK_SUBFOLDER, OSS_DISK_MANIFEST_FILE);
        if (!raw) return { version: 'v184', libs: {} };
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? { version: 'v184', libs: parsed.libs || {} } : { version: 'v184', libs: {} };
      } catch (_e) {
        return { version: 'v184', libs: {} };
      }
    }

    async _writeDiskManifest(manifest) {
      if (!NS.fsEngine?.isConnected?.() || typeof NS.fsEngine?.writeTextFile !== 'function') {
        return false;
      }
      try {
        this._diskManifestCache = manifest;
        return await NS.fsEngine.writeTextFile(
          OSS_DISK_SUBFOLDER,
          OSS_DISK_MANIFEST_FILE,
          JSON.stringify(manifest, null, 2)
        );
      } catch (_e) {
        return false;
      }
    }

    async _persistAssetToDisk(lib, assetIdx, url, contentType, bytesBuf) {
      if (!NS.fsEngine?.isConnected?.() || typeof NS.fsEngine?.writeBinaryFile !== 'function') {
        return false;
      }
      try {
        const fileName = this._assetDiskFileName(lib.id, assetIdx);
        const ok = await NS.fsEngine.writeBinaryFile(
          OSS_DISK_SUBFOLDER,
          fileName,
          new Blob([bytesBuf], { type: contentType || 'application/octet-stream' })
        );
        if (!ok) return false;
        const manifest = this._diskManifestCache || (await this._readDiskManifest()) || { version: 'v184', libs: {} };
        manifest.libs[lib.id] = manifest.libs[lib.id] || { version: lib.version, assets: {} };
        manifest.libs[lib.id].version = lib.version;
        manifest.libs[lib.id].updatedAt = Date.now();
        manifest.libs[lib.id].assets[String(assetIdx)] = {
          fileName,
          url,
          contentType: contentType || 'application/javascript;charset=utf-8',
          size: bytesBuf?.byteLength || 0,
        };
        await this._writeDiskManifest(manifest);
        return true;
      } catch (_e) {
        return false;
      }
    }

    /**
     * Quét & Đối Soát Kho OSS 3 Tầng (Thư mục Ổ cứng 07_Kho_Thu_Vien_OSS_Offline/ ↔ IndexedDB ↔ CacheStorage):
     * Nếu một thư viện đã từng được tải và nằm ở BẤT KỲ tầng nào → khôi phục thẳng sang CacheStorage (0 KB tải mạng!).
     */
    async scanAndReconcileAllStores() {
      let restoredFromIdb = 0;
      let restoredFromDisk = 0;
      try {
        const ossCache = globalScope.caches?.open ? await globalScope.caches.open(OSS_CACHE_NAME) : null;
        const diskManifest = await this._readDiskManifest();
        if (diskManifest) this._diskManifestCache = diskManifest;

        for (const lib of this.CATALOG) {
          for (let aIdx = 0; aIdx < lib.assets.length; aIdx++) {
            const asset = lib.assets[aIdx];
            const existingHit = ossCache
              ? await ossCache.match(asset.primary, { ignoreSearch: false }).catch(() => null)
              : null;

            if (existingHit) {
              // Tiện tay sao lưu sang IndexedDB / Ổ cứng nếu chưa có để lần sau đổi trình duyệt không mất!
              const idbHit = await this._getAssetFromIdb(asset.primary);
              if (!idbHit) {
                try {
                  const buf = await existingHit.clone().arrayBuffer();
                  const ct = existingHit.headers?.get?.('content-type') || 'application/javascript;charset=utf-8';
                  await this._putAssetToIdb(asset.primary, lib.id, lib.version, ct, buf);
                  if (diskManifest && !diskManifest.libs?.[lib.id]?.assets?.[String(aIdx)]) {
                    await this._persistAssetToDisk(lib, aIdx, asset.primary, ct, buf);
                  }
                } catch (_eBack) {}
              }
              continue;
            }

            // Thiếu trong CacheStorage → kiểm tra Tầng 2 (IndexedDB vĩnh viễn)
            const idbRec = await this._getAssetFromIdb(asset.primary);
            if (idbRec?.bytes && ossCache) {
              try {
                const resp = new Response(idbRec.bytes, {
                  status: 200,
                  headers: {
                    'Content-Type': idbRec.contentType || 'application/javascript;charset=utf-8',
                    'Content-Length': String(idbRec.bytes.byteLength || 0),
                  },
                });
                await ossCache.put(asset.primary, resp);
                restoredFromIdb += 1;
                continue;
              } catch (_eIdbRes) {}
            }

            // Thiếu ở cả CacheStorage & IDB → kiểm tra Tầng 1 (Thư mục ổ cứng 07_Kho_Thu_Vien_OSS_Offline/)
            const diskEntry = diskManifest?.libs?.[lib.id]?.assets?.[String(aIdx)];
            const candidateFile = diskEntry?.fileName || this._assetDiskFileName(lib.id, aIdx);
            if (NS.fsEngine?.isConnected?.() && typeof NS.fsEngine?.readBinaryFile === 'function') {
              const fileObj = await NS.fsEngine.readBinaryFile(OSS_DISK_SUBFOLDER, candidateFile);
              if (fileObj && fileObj.size > 0) {
                try {
                  const buf = await fileObj.arrayBuffer();
                  const ct = diskEntry?.contentType || 'application/javascript;charset=utf-8';
                  await this._putAssetToIdb(asset.primary, lib.id, lib.version, ct, buf);
                  if (ossCache) {
                    const resp = new Response(buf, {
                      status: 200,
                      headers: {
                        'Content-Type': ct,
                        'Content-Length': String(buf.byteLength),
                      },
                    });
                    await ossCache.put(asset.primary, resp);
                  }
                  restoredFromDisk += 1;
                } catch (_eDiskRes) {}
              }
            }
          }
        }
      } catch (_eScan) {}
      if (restoredFromIdb > 0 || restoredFromDisk > 0) {
        await this.refreshStatus({ skipReconcile: true });
      }
      return { restoredFromIdb, restoredFromDisk };
    }

    _hydrateMetaSync() {
      let meta = {};
      try {
        const cur = JSON.parse(localStorage.getItem(OSS_META_LS_KEY) || '{}') || {};
        const old = JSON.parse(localStorage.getItem(LEGACY_META_LS_KEY) || '{}') || {};
        meta = { ...old, ...cur };
      } catch (_e) {}
      const items = {};
      let total = 0;
      for (const lib of this.CATALOG) {
        const m = meta[lib.id];
        if (m && m.bytes > 0) {
          items[lib.id] = {
            downloaded: true,
            cachedBytes: Number(m.bytes) || lib.estKB * 1024,
            updatedAt: Number(m.updatedAt) || 0,
            usedMirror: m.usedMirror || '',
          };
          total += items[lib.id].cachedBytes;
        } else {
          items[lib.id] = { downloaded: false, cachedBytes: 0, updatedAt: 0, usedMirror: '' };
        }
      }
      this._state.items = items;
      this._state.totalCachedBytes = total;
    }

    _readMeta() {
      try {
        return JSON.parse(localStorage.getItem(OSS_META_LS_KEY) || '{}') || {};
      } catch (_e) {
        return {};
      }
    }

    _writeMeta(meta) {
      try {
        localStorage.setItem(OSS_META_LS_KEY, JSON.stringify(meta || {}));
      } catch (_e) {}
    }

    subscribe(fn) {
      if (typeof fn !== 'function') return () => {};
      this._listeners.add(fn);
      return () => this._listeners.delete(fn);
    }

    _emit() {
      const snap = this.getState();
      this._listeners.forEach((fn) => {
        try {
          fn(snap);
        } catch (_e) {}
      });
      try {
        NS.events?.emit?.('oss:updated', snap);
      } catch (_e) {}
      try {
        this.renderMainScreenMissingOssBanner();
      } catch (_eBan) {}
    }

    getMissingLibrariesSummary() {
      const totalCount = this.CATALOG.length;
      const missingLibs = this.CATALOG.filter((l) => !this.isInstalled(l.id));
      const missingCount = missingLibs.length;
      const installedCount = totalCount - missingCount;
      const estKB = missingLibs.reduce((sum, l) => sum + (Number(l.estKB) || 40), 0);
      return {
        installedCount,
        totalCount,
        missingCount,
        missingIds: missingLibs.map((l) => l.id),
        estMB: (estKB / 1024).toFixed(1),
      };
    }

    renderMainScreenMissingOssBanner() {
      if (typeof document === 'undefined') return;
      const slot = document.getElementById('noir-oss-missing-banner-slot');
      if (!slot) return;
      if (!this._state.checked) return;

      // Không che phủ khi đang ở Cổng Kết Nối hoặc Chế Độ Viết Tập Trung
      const gateLocked = document.body?.dataset?.appGateLocked === 'true';
      if (gateLocked || document.body?.classList?.contains('noir-focus-writing-mode')) {
        slot.innerHTML = '';
        return;
      }

      const info = this.getMissingLibrariesSummary();
      if (info.missingCount <= 0) {
        this._dismissedBannerMissingCount = -1;
        slot.innerHTML = '';
        return;
      }

      // Nếu người dùng đã bấm ẩn cho đúng số gói thiếu hiện tại (và không đang tải) → giữ ẩn;
      // nhưng hễ số gói thiếu thay đổi (xóa gói hoặc update thêm gói mới) → tự hiện lại ngay!
      if (!this._state.busy && this._dismissedBannerMissingCount === info.missingCount) {
        slot.innerHTML = '';
        return;
      }

      const isBusy = Boolean(this._state.busy);
      const pct = Math.max(0, Math.min(100, Number(this._state.progress?.percent || 0)));
      const curName = String(this._state.progress?.currentLibName || '');
      const tr = (s) => (typeof NS.i18n?.translateText === 'function' ? NS.i18n.translateText(String(s || '')) : String(s || ''));

      slot.innerHTML = `
        <div id="noir-oss-missing-banner" data-at-id="noir-oss-missing-banner" class="w-full px-3 sm:px-4 py-2 border-b border-amber-500/45 bg-gradient-to-r from-amber-950/90 via-zinc-950/95 to-emerald-950/85 text-xs flex flex-wrap items-center justify-between gap-2 shadow-md">
          <div class="flex items-center gap-2 min-w-0 flex-1">
            <span class="text-base shrink-0">📦</span>
            <div class="min-w-0">
              ${
                isBusy
                  ? `<div class="font-bold text-emerald-200 truncate">⏳ ${escapeHtml(tr(`Đang tải nốt các gói tiện ích còn thiếu (${pct}% · ${curName})...`))}</div>`
                  : `<div class="font-bold text-amber-200 leading-snug">${escapeHtml(tr(`Đã sẵn sàng ${info.installedCount}/${info.totalCount} gói tiện ích ngoại tuyến · Còn ${info.missingCount} gói chưa tải (~${info.estMB} MB)`))}</div>`
              }
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0 flex-wrap">
            ${
              isBusy
                ? `<button type="button" id="btn-oss-banner-cancel" class="px-3 py-1.5 min-h-[32px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] cursor-pointer">${escapeHtml(tr('⏹️ Hủy tải'))}</button>`
                : `<button type="button" id="btn-oss-banner-download-missing" data-at-id="btn-oss-banner-download-missing" class="px-3 py-1.5 min-h-[32px] rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-bold text-[11px] shadow cursor-pointer">${escapeHtml(tr(`⬇️ Tải nốt ${info.missingCount} gói còn thiếu`))}</button>
                   <button type="button" id="btn-oss-banner-open-hub" class="px-2.5 py-1.5 min-h-[32px] rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 font-bold text-[11px] cursor-pointer">${escapeHtml(tr('⚙️ Xem gói tiện ích'))}</button>
                   <button type="button" id="btn-oss-banner-dismiss" class="px-2 py-1.5 min-h-[32px] rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-rose-600/80 text-zinc-300 hover:text-white font-bold text-[11px] cursor-pointer" title="${escapeHtml(tr('Tạm ẩn thông báo này'))}">✕</button>`
            }
          </div>
        </div>`;

      slot.querySelector('#btn-oss-banner-download-missing')?.addEventListener('click', () => {
        this.downloadLibraries(info.missingIds, { mode: 'missing_delta' });
      });
      slot.querySelector('#btn-oss-banner-cancel')?.addEventListener('click', () => {
        this.cancelActiveDownload?.();
      });
      slot.querySelector('#btn-oss-banner-open-hub')?.addEventListener('click', () => {
        NS.navigator?.navigateToScreen?.('SCREEN_6_SYSTEM');
        setTimeout(() => {
          document.getElementById('tab6-oss-runtime-hub-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 180);
      });
      slot.querySelector('#btn-oss-banner-dismiss')?.addEventListener('click', () => {
        this._dismissedBannerMissingCount = info.missingCount;
        slot.innerHTML = '';
      });

      if (NS.i18n?.currentLang && NS.i18n.currentLang !== 'vi') {
        NS.i18n.translateElement?.(slot);
      }
    }

    getState() {
      return this._state;
    }

    getCluster(clusterId) {
      return this.CLUSTERS.find((c) => c.id === clusterId) || null;
    }

    getLibrary(libId) {
      const canonical = resolveLibId(libId);
      return this.CATALOG.find((l) => l.id === canonical) || null;
    }

    getLibrariesByCluster(clusterId) {
      return this.CATALOG.filter((l) => l.clusterId === clusterId);
    }

    getCoreLibraries() {
      return this.CATALOG.filter((l) => l.core);
    }

    isBuiltinLocalBridge(libOrId) {
      const lib = typeof libOrId === 'string' ? this.getLibrary(libOrId) : libOrId;
      if (!lib) return false;
      return Boolean(lib.builtinLocalBridge) || !Array.isArray(lib.assets) || lib.assets.length === 0;
    }

    isInstalled(libId) {
      const canonical = resolveLibId(libId);
      const lib = this.getLibrary(canonical);
      if (lib && this.isBuiltinLocalBridge(lib)) return true;
      return Boolean(this._state.items[canonical]?.downloaded);
    }

    areInstalled(libIds = []) {
      const list = Array.isArray(libIds) ? libIds : [libIds];
      return list.length > 0 && list.every((id) => this.isInstalled(id));
    }

    isPromptsSuppressed() {
      try {
        return localStorage.getItem(SUPPRESS_PROMPTS_KEY) === '1';
      } catch (_e) {
        return false;
      }
    }

    setPromptsSuppressed(flag) {
      try {
        if (flag) localStorage.setItem(SUPPRESS_PROMPTS_KEY, '1');
        else localStorage.removeItem(SUPPRESS_PROMPTS_KEY);
      } catch (_e) {}
      this._emit();
    }

    hasSeenFirstRunPrompt() {
      try {
        return localStorage.getItem(FIRST_RUN_SEEN_KEY) === '1';
      } catch (_e) {
        return false;
      }
    }

    markFirstRunSeen() {
      try {
        localStorage.setItem(FIRST_RUN_SEEN_KEY, '1');
      } catch (_e) {}
    }

    getLibCatalogSig(lib) {
      if (!lib) return '';
      return `${lib.id}@${lib.version || '1.0'}`;
    }

    getSeenCatalogSigs() {
      try {
        const raw = localStorage.getItem(SEEN_OSS_CATALOG_SIGS_KEY);
        if (!raw) return new Set();
        const arr = JSON.parse(raw);
        return new Set(Array.isArray(arr) ? arr.map(String) : []);
      } catch (_e) {
        return new Set();
      }
    }

    markCatalogSigsSeen(libIds = null) {
      try {
        const set = this.getSeenCatalogSigs();
        const list = Array.isArray(libIds) && libIds.length
          ? libIds.map((id) => this.getLibrary(id)).filter(Boolean)
          : this.CATALOG;
        for (const lib of list) {
          set.add(this.getLibCatalogSig(lib));
        }
        localStorage.setItem(SEEN_OSS_CATALOG_SIGS_KEY, JSON.stringify([...set]));
      } catch (_e) {}
    }

    resetSeenCatalogSigs() {
      try {
        localStorage.removeItem(SEEN_OSS_CATALOG_SIGS_KEY);
      } catch (_e) {}
    }

    /**
     * v213: Quét thực tế máy người dùng (CacheStorage + IndexedDB + Disk) để phát hiện mọi thư viện
     * mã nguồn mở mới tích hợp / nâng cấp trong bản cập nhật mà thiết bị chưa tải về!
     */
    async scanNewlyAddedMissingLibraries({ refresh = true, includeAllMissing = false } = {}) {
      if (refresh) {
        await Promise.race([
          this.refreshStatus().catch(() => {}),
          new Promise((r) => setTimeout(r, 1500)),
        ]);
      }
      const seenSigs = this.getSeenCatalogSigs();
      const downloadable = this.CATALOG.filter(
        (lib) => !lib.builtinLocalBridge && Array.isArray(lib.assets) && lib.assets.length > 0
      );
      const allMissingLibs = downloadable.filter((lib) => !this.isInstalled(lib.id));
      const newMissingLibs = allMissingLibs.filter((lib) => {
        if (includeAllMissing) return true;
        return !seenSigs.has(this.getLibCatalogSig(lib));
      });
      // Ưu tiên đưa các thư viện có gắn `addedInVersion` hoặc `core: true` lên đầu danh sách
      newMissingLibs.sort((a, b) => {
        const score = (x) => (x.addedInVersion ? 4 : 0) + (x.core ? 2 : 0);
        return score(b) - score(a);
      });
      return {
        newMissingLibs,
        allMissingLibs,
        totalDownloadable: downloadable.length,
        appVersion: globalScope.__BI_APP_VERSION_TAG__ || `v${globalScope.__BI_APP_VERSION__ || 213}`,
      };
    }

    toast(msg, type = 'info', ms = 3200) {
      try {
        NS.utils?.showToast?.(msg, type, ms);
      } catch (_e) {}
    }

    async refreshStatus(opts = {}) {
      if (this._state.checking) return this._state;
      if (!opts.skipReconcile) {
        await this.scanAndReconcileAllStores().catch(() => {});
      }
      this._state.checking = true;
      this._emit();

      const items = {};
      let totalCachedBytes = 0;
      const savedMeta = this._readMeta();

      try {
        const ossCache = globalScope.caches?.open ? await globalScope.caches.open(OSS_CACHE_NAME) : null;
        for (const lib of this.CATALOG) {
          let cachedBytes = 0;
          let matchedCount = 0;
          if (ossCache) {
            for (const asset of lib.assets) {
              try {
                let match = await ossCache.match(asset.primary, { ignoreSearch: false });
                if (!match && Array.isArray(asset.mirrors)) {
                  for (const mUrl of asset.mirrors) {
                    match = await ossCache.match(mUrl, { ignoreSearch: false });
                    if (match) break;
                  }
                }
                if (match) {
                  matchedCount++;
                  const cl = Number(match.headers?.get?.('content-length') || 0);
                  if (cl > 0) {
                    cachedBytes += cl;
                  } else {
                    try {
                      const blob = await match.clone().blob();
                      cachedBytes += blob.size || 0;
                    } catch (_eB) {}
                  }
                }
              } catch (_eM) {}
            }
          }
          const isBuiltinBridge = this.isBuiltinLocalBridge(lib);
          const downloaded = isBuiltinBridge ? true : matchedCount >= lib.assets.length && lib.assets.length > 0;
          const finalBytes = downloaded
            ? isBuiltinBridge
              ? Number(savedMeta[lib.id]?.bytes || 0) || Math.max(1024, (lib.estKB || 1) * 1024)
              : cachedBytes || Number(savedMeta[lib.id]?.bytes || 0) || lib.estKB * 1024
            : 0;
          items[lib.id] = {
            downloaded,
            builtinLocalBridge: isBuiltinBridge,
            cachedBytes: finalBytes,
            updatedAt: Number(savedMeta[lib.id]?.updatedAt || 0) || (isBuiltinBridge ? Date.now() : 0),
            usedMirror: savedMeta[lib.id]?.usedMirror || (isBuiltinBridge ? 'local-oss-bridge' : ''),
          };
          if (downloaded) totalCachedBytes += finalBytes;
        }
      } catch (_eAll) {}

      this._state = {
        ...this._state,
        checking: false,
        checked: true,
        totalCachedBytes,
        items,
      };
      this._emit();
      return this._state;
    }

    async _fetchAssetWithMirrors(asset, signal, onChunk) {
      const candidates = [asset.primary, ...(Array.isArray(asset.mirrors) ? asset.mirrors : [])].filter(Boolean);
      let lastErr = null;

      for (let idx = 0; idx < candidates.length; idx++) {
        const url = candidates[idx];
        if (signal?.aborted) throw new Error('USER_CANCELLED');
        try {
          const resp = await fetch(url, { mode: 'cors', cache: 'no-store', signal });
          if (!resp.ok || resp.type === 'opaque') {
            throw new Error(resp.type === 'opaque' ? 'OPAQUE_RESPONSE_REJECTED' : `HTTP ${resp.status}`);
          }
          const contentLength = Number(resp.headers.get('content-length') || 0);
          let bytes;

          if (resp.body && typeof resp.body.getReader === 'function') {
            const reader = resp.body.getReader();
            const chunks = [];
            let received = 0;
            while (true) {
              if (signal?.aborted) {
                try { await reader.cancel(); } catch (_eC) {}
                throw new Error('USER_CANCELLED');
              }
              const { done, value } = await reader.read();
              if (done) break;
              if (value && value.byteLength) {
                chunks.push(value);
                received += value.byteLength;
                onChunk?.(received, contentLength, value.byteLength);
              }
            }
            bytes = new Uint8Array(received);
            let offset = 0;
            for (const ch of chunks) {
              bytes.set(ch, offset);
              offset += ch.byteLength;
            }
          } else {
            const buf = await resp.arrayBuffer();
            bytes = new Uint8Array(buf);
            onChunk?.(bytes.byteLength, contentLength || bytes.byteLength, bytes.byteLength);
          }

          const headers = new Headers(resp.headers);
          headers.set('content-length', String(bytes.byteLength));
          if (!headers.get('content-type')) {
            headers.set(
              'content-type',
              asset.kind === 'css' ? 'text/css; charset=utf-8' : 'application/javascript; charset=utf-8'
            );
          }
          return {
            url,
            usedMirror: idx > 0 ? url : '',
            bytesLength: bytes.byteLength,
            response: new Response(bytes.buffer, {
              status: 200,
              statusText: 'OK',
              headers,
            }),
          };
        } catch (err) {
          if (err?.message === 'USER_CANCELLED' || err?.name === 'AbortError' || signal?.aborted) {
            throw new Error('USER_CANCELLED');
          }
          lastErr = new Error(`${url}: ${err?.message || err}`);
        }
      }
      throw lastErr || new Error('Tất cả mirror CDN đều không phản hồi');
    }

    async downloadLibrary(libId, opts = {}) {
      const lib = this.getLibrary(libId);
      if (!lib) return false;
      if (this.isBuiltinLocalBridge(lib)) {
        await this.refreshStatus({ skipReconcile: true });
        if (!opts.signal) {
          this.toast(`✅ ${lib.name} đã tích hợp sẵn qua cầu nối Local OSS!`, 'success', 2600);
        }
        return true;
      }
      if (!globalScope.caches?.open) {
        this.toast('⚠️ Trình duyệt hiện tại không hỗ trợ CacheStorage để lưu thư viện Offline.', 'warning');
        return false;
      }

      const ownSession = !opts.signal;
      const ctrl = ownSession && typeof AbortController !== 'undefined' ? new AbortController() : null;
      const signal = opts.signal || ctrl?.signal;
      const estTotal = Math.max(1024, (lib.estKB || 50) * 1024);
      const tStart = performance.now();

      if (ownSession) {
        this._state.busy = true;
        this._state.busyLibId = libId;
        this._state.busyClusterId = '';
        this._state.busyMode = 'single';
        this._state.abortCtrl = ctrl;
        this._state.statusMsg = `⏳ Đang tải ${lib.name} (${lib.version}) vào bộ nhớ Offline...`;
        this._state.progress = {
          percent: 2,
          loadedBytes: 0,
          totalBytes: estTotal,
          speedBps: 0,
          currentLibName: lib.name,
          currentIndex: 1,
          totalCount: 1,
        };
        this._emit();
      }

      try {
        const ossCache = await globalScope.caches.open(OSS_CACHE_NAME);
        let downloadedBytes = 0;
        let usedMirror = '';
        let assetDoneBytes = 0;

        for (let aIdx = 0; aIdx < lib.assets.length; aIdx++) {
          const asset = lib.assets[aIdx];
          if (signal?.aborted) throw new Error('USER_CANCELLED');
          const result = await this._fetchAssetWithMirrors(asset, signal, (curReceived, curTotal, delta) => {
            const totalLoadedNow = assetDoneBytes + curReceived;
            const denom = Math.max(estTotal, assetDoneBytes + (curTotal || curReceived));
            const elapsedSec = Math.max(0.15, (performance.now() - tStart) / 1000);
            const speedBps = totalLoadedNow / elapsedSec;
            if (ownSession) {
              this._state.progress = {
                percent: Math.min(99, Math.max(2, Math.round((totalLoadedNow / denom) * 100))),
                loadedBytes: totalLoadedNow,
                totalBytes: denom,
                speedBps,
                currentLibName: lib.name,
                currentIndex: 1,
                totalCount: 1,
              };
              this._emit();
            } else {
              opts.onByteDelta?.(delta, totalLoadedNow, denom, speedBps, lib);
            }
          });
          assetDoneBytes += result.bytesLength;
          downloadedBytes += result.bytesLength;
          if (result.usedMirror) usedMirror = result.usedMirror;

          // Lưu đồng bộ vào cả 3 tầng: CacheStorage + IndexedDB vĩnh viễn + Thư mục ổ cứng 07_Kho_Thu_Vien_OSS_Offline/
          const clonedForStores = result.response.clone();
          await ossCache.put(asset.primary, result.response.clone());
          if (result.url && result.url !== asset.primary) {
            await ossCache.put(result.url, result.response.clone());
          }
          try {
            const rawBytes = await clonedForStores.arrayBuffer();
            const cType = clonedForStores.headers?.get?.('content-type') || 'application/javascript;charset=utf-8';
            await this._putAssetToIdb(asset.primary, lib.id, lib.version, cType, rawBytes);
            await this._persistAssetToDisk(lib, aIdx, asset.primary, cType, rawBytes);
          } catch (_ePersist3) {}
        }

        const meta = this._readMeta();
        meta[lib.id] = {
          bytes: downloadedBytes,
          updatedAt: Date.now(),
          version: lib.version,
          usedMirror,
        };
        this._writeMeta(meta);

        await this.refreshStatus();
        if (ownSession) {
          this._state.progress = {
            percent: 100,
            loadedBytes: downloadedBytes,
            totalBytes: downloadedBytes,
            speedBps: 0,
            currentLibName: lib.name,
            currentIndex: 1,
            totalCount: 1,
          };
          this._state.statusMsg = `✅ Đã tải xong ${lib.name} (${formatSize(downloadedBytes)}) — sẵn sàng chạy 100% Offline!`;
          if (!opts.silent) {
            this.toast(`✅ Đã tải ${lib.name} (${formatSize(downloadedBytes)}) về bộ nhớ máy!`, 'success');
          }
        }
        return true;
      } catch (err) {
        if (err?.message === 'USER_CANCELLED' || err?.name === 'AbortError') {
          if (ownSession) {
            this._state.statusMsg = `🛑 Đã hủy tải ${lib.name}.`;
            if (!opts.silent) this.toast(`🛑 Đã hủy tải ${lib.name}.`, 'info');
          }
        } else {
          if (ownSession) {
            this._state.statusMsg = `❌ Lỗi tải ${lib.name}: ${err?.message || err}`;
            if (!opts.silent) this.toast(`❌ Lỗi tải ${lib.name}: ${err?.message || err}`, 'error', 4500);
          }
        }
        return false;
      } finally {
        if (ownSession) {
          this._state.busy = false;
          this._state.busyLibId = '';
          this._state.busyMode = '';
          this._state.abortCtrl = null;
          this._emit();
        }
      }
    }

    async downloadLibraries(libIds, opts = {}) {
      const requested = (Array.isArray(libIds) ? libIds : [])
        .map((id) => this.getLibrary(id))
        .filter(Boolean);
      if (!requested.length || this._state.busy) return { okCount: 0, skippedCount: 0, total: requested.length, cancelled: false };

      // v184 DELTA-ONLY: Quét rà soát 3 tầng (Ổ cứng 07_Kho_Thu_Vien_OSS_Offline + IndexedDB + CacheStorage)
      // rồi CHỈ tải đúng những gói chưa có — tuyệt đối KHÔNG tải lại toàn bộ gói cũ!
      if (!opts.forceRedownload) {
        await this.refreshStatus();
      }
      const targets = opts.forceRedownload
        ? requested
        : requested.filter((l) => !this.isInstalled(l.id));
      const skippedCount = requested.length - targets.length;
      if (!targets.length) {
        this._state.statusMsg = `✅ Toàn bộ ${requested.length}/${requested.length} thư viện đã có sẵn trên máy (0 KB cần tải lại)!`;
        this._emit();
        if (!opts.silent) {
          this.toast(this._state.statusMsg, 'success', 3200);
        }
        return { okCount: 0, skippedCount, total: requested.length, cancelled: false, failedNames: [] };
      }

      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const totalEstBytes = Math.max(
        1024,
        targets.reduce((sum, l) => sum + (l.estKB || 50) * 1024, 0)
      );
      const tStart = performance.now();
      let accumBytes = 0;

      this._state.busy = true;
      this._state.busyMode = opts.mode || 'batch';
      this._state.busyClusterId = opts.clusterId || '';
      this._state.abortCtrl = ctrl;
      this._state.progress = {
        percent: 1,
        loadedBytes: 0,
        totalBytes: totalEstBytes,
        speedBps: 0,
        currentLibName: targets[0].name,
        currentIndex: 1,
        totalCount: targets.length,
      };
      this._emit();

      let okCount = 0;
      const failedNames = [];

      for (let i = 0; i < targets.length; i++) {
        if (ctrl?.signal?.aborted) break;
        const lib = targets[i];
        this._state.busyLibId = lib.id;
        this._state.statusMsg = `⏳ Đang tải (${i + 1}/${targets.length}): ${lib.name}...`;
        this._state.progress = {
          ...this._state.progress,
          currentLibName: lib.name,
          currentIndex: i + 1,
          totalCount: targets.length,
        };
        this._emit();

        const ok = await this.downloadLibrary(lib.id, {
          silent: true,
          signal: ctrl?.signal,
          onByteDelta: (delta) => {
            accumBytes += delta;
            const elapsedSec = Math.max(0.15, (performance.now() - tStart) / 1000);
            const pct = Math.min(99, Math.max(2, Math.round((accumBytes / Math.max(totalEstBytes, accumBytes)) * 100)));
            this._state.progress = {
              percent: pct,
              loadedBytes: accumBytes,
              totalBytes: Math.max(totalEstBytes, accumBytes),
              speedBps: accumBytes / elapsedSec,
              currentLibName: lib.name,
              currentIndex: i + 1,
              totalCount: targets.length,
            };
            this._emit();
          },
        });
        if (ok) okCount++;
        else if (!ctrl?.signal?.aborted) failedNames.push(lib.name);
      }

      const cancelled = Boolean(ctrl?.signal?.aborted);
      this._state.busy = false;
      this._state.busyLibId = '';
      this._state.busyClusterId = '';
      this._state.busyMode = '';
      this._state.abortCtrl = null;

      await this.refreshStatus();
      this._state.progress = {
        percent: cancelled ? this._state.progress.percent : 100,
        loadedBytes: accumBytes,
        totalBytes: Math.max(totalEstBytes, accumBytes),
        speedBps: 0,
        currentLibName: '',
        currentIndex: targets.length,
        totalCount: targets.length,
      };
      this._state.statusMsg = cancelled
        ? `🛑 Đã hủy tải giữa chừng (đã lưu ${okCount}/${targets.length} gói mới).`
        : failedNames.length
          ? `⚠️ Đã tải ${okCount}/${targets.length} gói mới (giữ nguyên ${skippedCount} gói cũ · lỗi: ${failedNames.join(', ')}).`
          : skippedCount > 0
            ? `✅ Đã tải thêm ${okCount} gói mới (giữ nguyên ${skippedCount} gói đã lưu sẵn trên máy)!`
            : `✅ Đã tải thành công ${okCount}/${targets.length} thư viện vào Kho 3 tầng Offline!`;
      this._emit();
      if (!opts.silent) {
        this.toast(this._state.statusMsg, cancelled ? 'info' : failedNames.length ? 'warning' : 'success', 3800);
      }
      return { okCount, skippedCount, total: requested.length, cancelled, failedNames };
    }

    async downloadCluster(clusterId, opts = {}) {
      const ids = this.getLibrariesByCluster(clusterId).map((l) => l.id);
      return this.downloadLibraries(ids, { ...opts, mode: 'cluster', clusterId });
    }

    async downloadCoreBundle(opts = {}) {
      const ids = this.getCoreLibraries().map((l) => l.id);
      return this.downloadLibraries(ids, { ...opts, mode: 'core' });
    }

    async downloadAll(opts = {}) {
      const ids = this.CATALOG.map((l) => l.id);
      return this.downloadLibraries(ids, { ...opts, mode: 'all' });
    }

    cancelDownload() {
      try {
        this._state.abortCtrl?.abort();
      } catch (_e) {}
    }

    async deleteLibrary(libId, opts = {}) {
      const lib = this.getLibrary(libId);
      if (!lib || !globalScope.caches?.open) return false;
      try {
        const ossCache = await globalScope.caches.open(OSS_CACHE_NAME);
        for (const asset of lib.assets) {
          await ossCache.delete(asset.primary);
          for (const mUrl of asset.mirrors || []) {
            await ossCache.delete(mUrl);
          }
        }
        const meta = this._readMeta();
        delete meta[lib.id];
        this._writeMeta(meta);
        this._loadedRuntime.delete(lib.id);
        this._state.statusMsg = `🗑️ Đã xóa ${lib.name} khỏi bộ nhớ Offline.`;
        await this.refreshStatus();
        if (!opts.silent) this.toast(`🗑️ Đã xóa ${lib.name}!`, 'info');
        return true;
      } catch (err) {
        if (!opts.silent) this.toast(`❌ Lỗi xóa ${lib.name}: ${err?.message || err}`, 'error');
        return false;
      }
    }

    async deleteCluster(clusterId) {
      const cluster = this.getCluster(clusterId);
      const libs = this.getLibrariesByCluster(clusterId);
      if (!cluster || !libs.length) return false;
      for (const lib of libs) {
        await this.deleteLibrary(lib.id, { silent: true });
      }
      this._state.statusMsg = `🗑️ Đã dọn sạch ${cluster.shortName} (${libs.length} gói).`;
      this._emit();
      this.toast(this._state.statusMsg, 'info');
      return true;
    }

    async deleteAll() {
      if (!globalScope.caches?.delete) return false;
      const ok = globalScope.confirm(
        '🗑️ Xóa toàn bộ gói tiện ích ngoại tuyến đã tải?\n(Không ảnh hưởng truyện hay tài liệu của bạn — có thể tải lại bất cứ lúc nào.)'
      );
      if (!ok) return false;
      try {
        await globalScope.caches.delete(OSS_CACHE_NAME);
        try { localStorage.removeItem(OSS_META_LS_KEY); } catch (_e) {}
        try { localStorage.removeItem(LEGACY_META_LS_KEY); } catch (_e) {}
        this._loadedRuntime.clear();
        this._state.statusMsg = '🗑️ Đã dọn sạch toàn bộ 6 cụm tiện ích ngoại tuyến.';
        await this.refreshStatus();
        this.toast('🗑️ Đã xóa sạch toàn bộ kho thư viện Offline!', 'success');
        return true;
      } catch (err) {
        this.toast(`❌ Không thể xóa bộ nhớ cache OSS: ${err?.message || err}`, 'error');
        return false;
      }
    }

    async ensureLoaded(libId, opts = {}) {
      const lib = this.getLibrary(libId);
      if (!lib) return false;
      const canonicalId = lib.id;
      if (this._loadedRuntime.has(canonicalId)) return this._loadedRuntime.get(canonicalId);

      const loadTask = (async () => {
        const ossCache = globalScope.caches?.open ? await globalScope.caches.open(OSS_CACHE_NAME) : null;
        for (const asset of lib.assets) {
          if (asset.kind === 'asset') continue; // worker/wasm/esm-dep loaded by lib itself via SW/OSS cache
          let blobUrl = '';
          const tempBlobUrls = [];
          try {
            if (ossCache) {
              const cached = await ossCache.match(asset.primary, { ignoreSearch: false });
              if (cached) {
                if (asset.kind === 'esm') {
                  let esmCode = await cached.text();
                  // Rewrite root-relative jsDelivr ESM imports (e.g. from"/npm/pure-rand@6.1.0/+esm") so blob: import() works 100% Offline
                  const relSpecRx = /(from\s*["'])(\/npm\/[^"']+)(["'])/g;
                  const depPaths = new Set();
                  let mSpec;
                  while ((mSpec = relSpecRx.exec(esmCode)) !== null) {
                    depPaths.add(mSpec[2]);
                  }
                  for (const depPath of depPaths) {
                    const absUrl = `https://cdn.jsdelivr.net${depPath}`;
                    let replacement = absUrl;
                    try {
                      const depCached = await ossCache.match(absUrl, { ignoreSearch: false });
                      if (depCached) {
                        const depBlob = new Blob([await depCached.blob()], { type: 'text/javascript;charset=utf-8' });
                        const depBlobUrl = URL.createObjectURL(depBlob);
                        tempBlobUrls.push(depBlobUrl);
                        replacement = depBlobUrl;
                      }
                    } catch (_eDep) {}
                    esmCode = esmCode.split(`"${depPath}"`).join(`"${replacement}"`).split(`'${depPath}'`).join(`'${replacement}'`);
                  }
                  const blob = new Blob([esmCode], { type: 'text/javascript;charset=utf-8' });
                  blobUrl = URL.createObjectURL(blob);
                  tempBlobUrls.push(blobUrl);
                } else {
                  const rawBlob = await cached.blob();
                  blobUrl = URL.createObjectURL(rawBlob);
                  tempBlobUrls.push(blobUrl);
                }
              }
            }
          } catch (_eC) {}

          const urlsToTry = blobUrl
            ? [blobUrl, asset.primary, ...(asset.mirrors || [])]
            : [asset.primary, ...(asset.mirrors || [])];

          let ok = false;
          for (const srcUrl of urlsToTry) {
            try {
              if (asset.kind === 'css') {
                await new Promise((resolve, reject) => {
                  const link = document.createElement('link');
                  link.rel = 'stylesheet';
                  link.href = srcUrl;
                  link.onload = () => resolve();
                  link.onerror = () => reject(new Error(`CSS failed: ${srcUrl}`));
                  document.head.appendChild(link);
                });
              } else if (asset.kind === 'esm') {
                const dynImport = new Function('u', 'return import(u);');
                const esmTimeout = opts.timeoutMs || 15000;
                const mod = await Promise.race([
                  dynImport(srcUrl),
                  new Promise((_, rej) => setTimeout(() => rej(new Error(`ESM timeout: ${srcUrl}`)), esmTimeout)),
                ]);
                if (mod) {
                  if (asset.globalExport) {
                    globalScope[asset.globalExport] = mod;
                  }
                  if (canonicalId === 'perfect_freehand') {
                    const fn = mod.getStroke || mod.default?.getStroke || mod.default;
                    if (typeof fn === 'function') {
                      globalScope.PerfectFreehand = { ...mod, getStroke: fn };
                      globalScope.getStroke = fn;
                    }
                  } else if (canonicalId === 'pixelmatch_js') {
                    const fn = typeof mod.default === 'function' ? mod.default : (typeof mod.pixelmatch === 'function' ? mod.pixelmatch : null);
                    if (fn) {
                      globalScope.pixelmatch = fn;
                      globalScope.Pixelmatch = { ...mod, default: fn, pixelmatch: fn };
                    }
                  } else if (canonicalId === 'fast_check') {
                    const fcObj = mod.default && typeof mod.default.assert === 'function' ? mod.default : mod;
                    if (fcObj && typeof fcObj.assert === 'function') {
                      globalScope.fastCheck = fcObj;
                      globalScope.fc = fcObj;
                    }
                  }
                }
              } else {
                await new Promise((resolve, reject) => {
                  const s = document.createElement('script');
                  s.src = srcUrl;
                  s.async = true;
                  if (!srcUrl.startsWith('blob:')) s.crossOrigin = 'anonymous';
                  const timer = setTimeout(() => reject(new Error(`Timeout: ${srcUrl}`)), opts.timeoutMs || 22000);
                  s.onload = () => {
                    clearTimeout(timer);
                    resolve();
                  };
                  s.onerror = () => {
                    clearTimeout(timer);
                    reject(new Error(`Script failed: ${srcUrl}`));
                  };
                  document.head.appendChild(s);
                });
                if (canonicalId === 'opencv_js' && globalScope.cv && typeof globalScope.cv.then === 'function') {
                  try {
                    const resolvedCv = await globalScope.cv;
                    if (resolvedCv && typeof resolvedCv.Mat === 'function') globalScope.cv = resolvedCv;
                  } catch (_eCvInit) {}
                }
                if (canonicalId === 'dayjs' && typeof globalScope.dayjs === 'function' && globalScope.dayjs_plugin_relativeTime) {
                  try {
                    globalScope.dayjs.extend(globalScope.dayjs_plugin_relativeTime);
                    if (globalScope.dayjs_locale_vi) globalScope.dayjs.locale('vi');
                  } catch (_eDj) {}
                }
              }
              ok = true;
              break;
            } catch (_eTry) {}
          }
          if (asset.kind !== 'css' && tempBlobUrls.length) {
            for (const bUrl of tempBlobUrls) {
              try { URL.revokeObjectURL(bUrl); } catch (_eRev) {}
            }
          }
          if (!ok) throw new Error(`Không nạp được ${lib.name}`);
        }
        return true;
      })();

      this._loadedRuntime.set(canonicalId, loadTask);
      try {
        return await loadTask;
      } catch (err) {
        this._loadedRuntime.delete(canonicalId);
        throw err;
      }
    }

    // ========================================================================
    // ĐIỀU HƯỚNG THẲNG TỚI NƠI TÍCH HỢP + POP-UP GÓC GIẢI THÍCH NÂNG CẤP
    // ========================================================================
    showCornerIntegrationPopup(libOrId) {
      const lib = typeof libOrId === 'string' ? this.getLibrary(libOrId) : libOrId;
      if (!lib || typeof document === 'undefined') return null;

      document.getElementById('noir-oss-corner-popup')?.remove();
      if (this._cornerTimer) {
        clearTimeout(this._cornerTimer);
        this._cornerTimer = null;
      }

      const installed = this.isInstalled(lib.id);
      const popup = document.createElement('div');
      popup.id = 'noir-oss-corner-popup';
      popup.setAttribute('role', 'status');
      popup.className =
        'fixed bottom-16 right-3 sm:bottom-20 sm:right-5 z-[2147483145] w-[calc(100vw-24px)] max-w-sm rounded-2xl border border-emerald-400/60 bg-zinc-950/95 backdrop-blur-md shadow-2xl p-3.5 text-zinc-100 space-y-2';
      popup.style.fontFamily = '"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif';

      popup.innerHTML = `
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${installed ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200' : 'bg-amber-500/20 border border-amber-400/50 text-amber-200'}">
                ${installed ? '✅ Đã tích hợp Offline' : '🧩 Sẵn sàng tích hợp'}
              </span>
              <span class="text-[10.5px] text-cyan-300 font-bold truncate">${escHtml(lib.targetRoute?.modName || lib.mods)}</span>
            </div>
            <div class="text-xs sm:text-sm font-bold text-white mt-1 truncate">${escHtml(lib.name)} <span class="text-[10.5px] font-normal text-zinc-400">v${escHtml(lib.version)}</span></div>
          </div>
          <button type="button" id="btn-noir-oss-corner-close" class="px-2 py-1 min-h-[30px] rounded-lg bg-zinc-800 hover:bg-rose-600 text-zinc-200 hover:text-white text-xs font-bold shrink-0 cursor-pointer" aria-label="Đóng">✕</button>
        </div>
        <p class="text-[11.5px] text-zinc-300 leading-relaxed">${escHtml(lib.upgradeSummary || lib.desc)}</p>
      `;

      document.body.appendChild(popup);
      NS.i18n?.translateElement?.(popup);

      popup.querySelector('#btn-noir-oss-corner-close')?.addEventListener('click', () => {
        if (this._cornerTimer) clearTimeout(this._cornerTimer);
        popup.remove();
      });

      this._cornerTimer = setTimeout(() => {
        popup.remove();
      }, 9500);
      return popup;
    }

    navigateToIntegration(libId) {
      const lib = this.getLibrary(libId);
      if (!lib) return false;
      const route = lib.targetRoute || {};

      try {
        if (route.action === 'mod26_export' && typeof (NS.exporter || NS.customExporter)?.openModal === 'function') {
          (NS.exporter || NS.customExporter).openModal();
        } else if (route.action === 'danglovepdf' && typeof (NS.dangLovePdf?.openDangLovePdfStudio || NS.dangLovePdf?.openStudio) === 'function') {
          const fn = NS.dangLovePdf.openDangLovePdfStudio || NS.dangLovePdf.openStudio;
          fn.call(NS.dangLovePdf, route.toolId || null);
        } else if (route.action === 'dangscammer' && typeof NS.dangScammer?.openStudio === 'function') {
          NS.dangScammer.openStudio(route.toolId || null);
        } else if (route.action === 'dangluoicheptay' && typeof NS.dangLuoiChepTay?.openStudio === 'function') {
          NS.dangLuoiChepTay.openStudio();
        } else if (route.action === 'giongdang' && typeof NS.giongDang?.openStudio === 'function') {
          NS.giongDang.openStudio();
        } else if (route.action === 'weather' && typeof NS.worldClockStudio?.openModal === 'function') {
          NS.worldClockStudio.openModal('weather');
        } else if (route.action === 'invest' && typeof (NS.marketAdvisor?.openModal || NS.marketAdvisor?.openFromAnywhere) === 'function') {
          (NS.marketAdvisor.openModal || NS.marketAdvisor.openFromAnywhere).call(NS.marketAdvisor);
        } else if (route.action === 'news' && typeof NS.ossCluster5?.openNewsModal === 'function') {
          NS.ossCluster5.openNewsModal('finance');
        } else if (route.action === 'calc' && typeof NS.fx570GraphCalc?.openCalculatorModal === 'function') {
          NS.fx570GraphCalc.openCalculatorModal();
        } else if (route.action === 'lang' && typeof NS.langLearningStudio?.openModal === 'function') {
          NS.langLearningStudio.openModal();
        } else if (route.action === 'mod47_autosave' && typeof NS.perfManager?.openPerfManagerPanel === 'function') {
          NS.perfManager._activeSubTab = 'perf';
          NS.perfManager.openPerfManagerPanel();
        } else if (route.action === 'cluster1_diff' && typeof NS.ossWriting?.openCharDiffStudioModal === 'function') {
          NS.ossWriting.openCharDiffStudioModal();
        } else if (route.action === 'cluster1_minisearch' && typeof NS.ossWriting?.openPromptAssistantModal === 'function') {
          NS.ossWriting.openPromptAssistantModal('minisearch');
        } else if (route.action === 'cluster1_markdown' && typeof NS.ossWriting?.openPromptAssistantModal === 'function') {
          NS.ossWriting.openPromptAssistantModal('markdown');
        } else if (route.action === 'cluster1_mermaid' && typeof NS.ossDiagramCompiler?.openStudio === 'function') {
          NS.ossDiagramCompiler.openStudio({ tab: 'mermaid', autoScanTab3: true });
        } else if (route.action === 'cluster1_cytoscape' && typeof NS.ossDiagramCompiler?.openStudio === 'function') {
          NS.ossDiagramCompiler.openStudio({ tab: 'cytoscape' });
        } else if (route.action === 'autotester' && typeof NS.autoTesterLoader?.open === 'function') {
          NS.autoTesterLoader.open();
        } else if (route.screen) {
          if (typeof NS.navigator?.navigateToScreen === 'function') {
            NS.navigator.navigateToScreen(route.screen);
          } else {
            document.querySelector(`[data-s14-tab="${route.screen}"]`)?.click?.();
          }
          if (lib.id === 'wavesurfer_js' || lib.id === 'music_metadata') {
            setTimeout(() => {
              document.getElementById('mod21-oss-waveform-card')?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
            }, 120);
          }
        }
      } catch (_eNav) {}

      this.showCornerIntegrationPopup(lib);
      return true;
    }

    // ========================================================================
    // HỘP THOẠI GỢI Ý CÀI ĐẶT 4 NÚT (ON-DEMAND & FIRST-RUN CORE PROMPT)
    // ========================================================================
    promptFeatureUpgrade(options = {}) {
      const {
        featureId = 'feature',
        featureName = 'Tính năng nâng cao',
        libIds = [],
        headline = '',
        benefit = '',
        isFirstRun = false,
        isUpdateNewLibs = false,
        needsReload = false,
        force = false,
        onInstalled = null,
      } = options;

      const resolvedLibs = (Array.isArray(libIds) ? libIds : [libIds])
        .map((id) => this.getLibrary(id))
        .filter(Boolean);
      const missingLibs = resolvedLibs.filter((l) => !this.isInstalled(l.id));

      if (!force && resolvedLibs.length > 0 && missingLibs.length === 0) {
        return Promise.resolve({ status: 'already_installed' });
      }
      if (!force && this.isPromptsSuppressed()) {
        return Promise.resolve({ status: 'suppressed' });
      }

      const targets = missingLibs.length ? missingLibs : resolvedLibs;
      const estBytes = targets.reduce((s, l) => s + (l.estKB || 50) * 1024, 0);
      const allEstBytes = this.CATALOG.reduce((s, l) => s + (l.estKB || 50) * 1024, 0);

      document.getElementById('modal-noir-oss-prompt')?.remove();

      return new Promise((resolve) => {
        const modal = document.createElement('div');
        modal.id = 'modal-noir-oss-prompt';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.dataset.featureId = featureId;
        modal.dataset.promptMode = isUpdateNewLibs ? 'update_new_libs' : isFirstRun ? 'first_run' : 'on_demand';
        modal.className =
          'fixed inset-0 z-[2147483145] bg-black/80 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4 text-zinc-100';
        modal.style.cssText =
          'position:fixed;inset:0;width:100%;max-width:100vw;height:100dvh;font-family:"Be Vietnam Pro","Noto Sans SC","Noto Sans TC","Noto Sans JP","Noto Sans KR",system-ui,sans-serif;';

        let unsub = null;
        let finished = false;
        const onEscPrompt = (ev) => {
          if (ev.key === 'Escape' && !this._state.busy) closeAndResolve({ status: 'dismissed' });
        };
        const closeAndResolve = (res) => {
          if (finished) return;
          finished = true;
          document.removeEventListener('keydown', onEscPrompt);
          if (unsub) {
            try { unsub(); } catch (_e) {}
            unsub = null;
          }
          if (isFirstRun) this.markFirstRunSeen();
          if (isFirstRun || isUpdateNewLibs) {
            this.markCatalogSigsSeen(targets.map((l) => l.id));
          }
          modal.remove();
          resolve(res);
        };
        document.addEventListener('keydown', onEscPrompt);

        const localizedFeatureName = NS.i18n?.translateText ? NS.i18n.translateText(featureName) : featureName;
        const titleText =
          headline ||
          (isUpdateNewLibs
            ? '🧩 Bản cập nhật có thư viện mã nguồn mở mới — Tải về máy ngay?'
            : isFirstRun
              ? '✨ Tải sẵn gói hỗ trợ giúp ứng dụng chạy mượt & dùng được khi mất mạng?'
              : `✨ Tải gói hỗ trợ cho "${localizedFeatureName}"?`);

        const descText =
          benefit ||
          (isUpdateNewLibs
            ? 'Hệ thống vừa tự động quét máy bạn và phát hiện các thư viện mã nguồn mở mới tích hợp sau đây chưa được tải về. Tải miễn phí 1 lần để các tính năng mới chạy mượt ngay cả khi không có mạng!'
            : isFirstRun
              ? 'Tải sẵn các gói hỗ trợ miễn phí một lần về máy để tự động lưu nhanh, đọc/xuất tài liệu, giải toán và xem biểu đồ mượt mà ngay cả khi không có mạng.'
              : `Tải gói hỗ trợ miễn phí về máy để dùng "${localizedFeatureName}" đẹp và đầy đủ hơn. Bạn có thể quản lý hoặc xóa bất cứ lúc nào trong mục Quản lý Hiệu năng.`);

        const missingListHtml = isUpdateNewLibs
          ? `
            <div id="noir-oss-new-libs-list" class="p-3 rounded-xl bg-zinc-900/90 border border-emerald-500/40 space-y-2 max-h-[210px] overflow-y-auto">
              <div class="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-bold text-emerald-300">
                <span><span>📦 Thư viện mới chưa có trên máy bạn</span> <span>(${targets.length})</span></span>
                <span class="text-amber-300">~${formatSize(estBytes)}</span>
              </div>
              <div class="space-y-1.5">
                ${targets
                  .slice(0, 12)
                  .map(
                    (lib) => `
                  <div class="p-2 rounded-lg bg-zinc-950/85 border border-zinc-800 space-y-0.5">
                    <div class="flex flex-wrap items-center justify-between gap-1">
                      <span class="text-[11.5px] font-bold text-zinc-100 break-words">${escHtml(lib.name)}${lib.addedInVersion ? ` <span class="px-1.5 py-0.5 rounded-full text-[9.5px] bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">${escHtml(lib.addedInVersion)}</span>` : ''}</span>
                      <span class="text-[10.5px] text-amber-300 font-bold shrink-0">~${formatSize((lib.estKB || 50) * 1024)}</span>
                    </div>
                    <div class="text-[10.5px] text-zinc-400 leading-snug break-words">${escHtml(lib.desc || '')}</div>
                  </div>`
                  )
                  .join('')}
                ${targets.length > 12 ? `<div class="text-[10.5px] text-zinc-400 text-center pt-0.5">+ ${targets.length - 12} thư viện hỗ trợ khác</div>` : ''}
              </div>
            </div>`
          : '';

        const renderAskState = () => {
          modal.innerHTML = `
            <div class="w-full max-w-lg max-h-[92dvh] rounded-2xl border border-indigo-400/60 bg-zinc-950 shadow-2xl flex flex-col overflow-hidden">
              <div class="px-4 py-3 border-b border-zinc-800 bg-zinc-900 flex items-center justify-between gap-2 shrink-0">
                <h3 class="text-sm sm:text-base font-bold text-indigo-200 leading-snug min-w-0 flex-1 break-words">${escHtml(titleText)}</h3>
                <button type="button" id="btn-oss-prompt-close-top" data-at-expect="closes:#modal-noir-oss-prompt" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shrink-0 cursor-pointer">✕ Đóng</button>
              </div>
              <div class="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs">
                <p class="text-zinc-200 leading-relaxed">${escHtml(descText)}</p>
                ${missingListHtml}
                <div class="p-3 rounded-xl bg-zinc-900/85 border border-zinc-800 space-y-1.5">
                  <div class="flex items-center justify-between gap-2 text-[11px] font-bold text-cyan-300">
                    <span>✨ Lợi ích khi tải gói hỗ trợ này</span>
                    <span class="text-amber-300">~${formatSize(estBytes)}</span>
                  </div>
                  <div class="text-[11px] text-zinc-300 leading-relaxed space-y-1">
                    <div>• Miễn phí trọn đời, lưu ngay trên máy của bạn.</div>
                    <div>• Dùng mượt ngay cả khi mất kết nối mạng.</div>
                    <div>• Có thể xem dung lượng hoặc gỡ bỏ bất cứ lúc nào trong <b>Quản lý Hiệu năng</b>.</div>
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <button type="button" id="btn-oss-prompt-dl-one" class="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow cursor-pointer">
                    ⬇️ Tải về (~${formatSize(estBytes)})
                  </button>
                  <button type="button" id="btn-oss-prompt-dl-all" class="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow cursor-pointer">
                    📦 Tải về toàn bộ (~${formatSize(allEstBytes)})
                  </button>
                </div>

                <div class="flex flex-col gap-2 pt-1 border-t border-zinc-800">
                  <button type="button" id="btn-oss-prompt-close" data-at-expect="closes:#modal-noir-oss-prompt" class="w-full px-3.5 py-2 min-h-[38px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-bold cursor-pointer">
                    ✕ Đóng
                  </button>
                  <button type="button" id="btn-oss-prompt-suppress-all" class="w-full px-3.5 py-2 min-h-[38px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[11px] font-bold cursor-pointer">
                    🔕 Không hiện hộp thoại này nữa cho tất cả các chức năng trong web/app
                  </button>
                </div>
              </div>
            </div>
          `;
          NS.i18n?.translateElement?.(modal);

          modal.querySelector('#btn-oss-prompt-close-top')?.addEventListener('click', () => closeAndResolve({ status: 'dismissed' }));
          modal.querySelector('#btn-oss-prompt-close')?.addEventListener('click', () => closeAndResolve({ status: 'dismissed' }));
          modal.querySelector('#btn-oss-prompt-suppress-all')?.addEventListener('click', () => {
            this.setPromptsSuppressed(true);
            this.toast('🔕 Đã tắt hộp thoại gợi ý tải gói hỗ trợ cho toàn bộ web/app (có thể bật lại trong Quản lý Hiệu năng).', 'info', 3600);
            closeAndResolve({ status: 'suppressed_all' });
          });
          modal.querySelector('#btn-oss-prompt-dl-one')?.addEventListener('click', () => startDownloadFlow(targets.map((l) => l.id), 'feature'));
          modal.querySelector('#btn-oss-prompt-dl-all')?.addEventListener('click', () => startDownloadFlow(this.CATALOG.map((l) => l.id), 'all'));
        };

        const renderProgressState = (snap) => {
          const p = snap?.progress || {};
          const pct = Math.max(0, Math.min(100, Number(p.percent) || 0));
          const loadedTxt = formatSize(p.loadedBytes || 0);
          const totalTxt = formatSize(p.totalBytes || estBytes);
          const speedTxt = p.speedBps > 0 ? ` · ${formatSize(p.speedBps)}/s` : '';

          modal.innerHTML = `
            <div class="w-full max-w-lg rounded-2xl border border-cyan-400/60 bg-zinc-950 shadow-2xl overflow-hidden">
              <div class="px-4 py-3 border-b border-zinc-800 bg-zinc-900 flex items-center justify-between gap-2">
                <h3 class="text-sm font-bold text-cyan-200">⏳ Đang tải thư viện Mã Nguồn Mở Offline...</h3>
                <span class="text-xs font-bold text-emerald-300">${pct}%</span>
              </div>
              <div class="p-4 space-y-3 text-xs">
                <div class="text-zinc-200 font-bold truncate">
                  ${p.currentLibName ? `📦 (${p.currentIndex || 1}/${p.totalCount || 1}) ${escHtml(p.currentLibName)}` : '⏳ Đang chuẩn bị kết nối CDN...'}
                </div>
                <div class="w-full h-3 rounded-full bg-zinc-800 overflow-hidden">
                  <div id="noir-oss-prompt-bar" class="h-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-indigo-400 transition-all" style="width:${Math.max(3, pct)}%"></div>
                </div>
                <div class="flex items-center justify-between text-[11px] text-zinc-400">
                  <span>${loadedTxt} / ${totalTxt}${speedTxt}</span>
                  <span class="font-bold text-cyan-300">${pct}%</span>
                </div>
                <div class="pt-1 flex justify-end">
                  <button type="button" id="btn-oss-prompt-cancel" class="px-4 py-2 min-h-[38px] rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold cursor-pointer">✕ Hủy tải</button>
                </div>
              </div>
            </div>
          `;
          NS.i18n?.translateElement?.(modal);
          modal.querySelector('#btn-oss-prompt-cancel')?.addEventListener('click', () => {
            this.cancelDownload();
          });
        };

        const renderResultState = (res) => {
          const isOk = res.okCount > 0 && !res.cancelled && (!res.failedNames || res.failedNames.length === 0);
          modal.innerHTML = `
            <div class="w-full max-w-lg rounded-2xl border ${isOk ? 'border-emerald-400/60' : 'border-amber-400/60'} bg-zinc-950 shadow-2xl overflow-hidden">
              <div class="px-4 py-3 border-b border-zinc-800 bg-zinc-900 flex items-center justify-between gap-2">
                <h3 class="text-sm sm:text-base font-bold ${isOk ? 'text-emerald-300' : 'text-amber-300'}">
                  ${isOk ? '✅ Tải về thành công!' : res.cancelled ? '🛑 Đã hủy tải thư viện' : '⚠️ Tải hoàn tất một phần'}
                </h3>
                <button type="button" id="btn-oss-result-close-top" data-at-expect="closes:#modal-noir-oss-prompt" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shrink-0 cursor-pointer">✕ Đóng</button>
              </div>
              <div class="p-4 space-y-3 text-xs">
                <p class="text-zinc-200 leading-relaxed">
                  ${isOk
                    ? `Đã lưu thành công ${res.okCount}/${res.total} thư viện vào bộ nhớ Offline. Các chức năng tích hợp đã sẵn sàng hoạt động ngay lập tức.`
                    : res.cancelled
                      ? `Quá trình tải đã dừng theo yêu cầu (đã lưu ${res.okCount}/${res.total} gói).`
                      : `Đã lưu ${res.okCount}/${res.total} gói. Một số gói gặp lỗi kết nối: ${escHtml((res.failedNames || []).join(', '))}.`}
                </p>
                <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
                  ${isOk || needsReload ? '<button type="button" id="btn-oss-prompt-reload" class="px-4 py-2 min-h-[38px] rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold shadow cursor-pointer">🔄 Reload để cập nhật ngay</button>' : ''}
                  <button type="button" id="btn-oss-result-close" data-at-expect="closes:#modal-noir-oss-prompt" class="px-4 py-2 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">✕ Đóng</button>
                </div>
              </div>
            </div>
          `;
          NS.i18n?.translateElement?.(modal);

          const finishStatus = isOk ? 'installed' : res.cancelled ? 'cancelled' : 'partial';
          modal.querySelector('#btn-oss-result-close-top')?.addEventListener('click', () => closeAndResolve({ status: finishStatus, ...res }));
          modal.querySelector('#btn-oss-result-close')?.addEventListener('click', () => closeAndResolve({ status: finishStatus, ...res }));
          modal.querySelector('#btn-oss-prompt-reload')?.addEventListener('click', () => {
            if (isFirstRun) this.markFirstRunSeen();
            try {
              globalScope.location.reload();
            } catch (_eR) {
              closeAndResolve({ status: 'reloaded', ...res });
            }
          });
        };

        const startDownloadFlow = async (idsToDownload, modeLabel) => {
          renderProgressState(this.getState());
          unsub = this.subscribe((snap) => {
            if (snap.busy) renderProgressState(snap);
          });
          const res = await this.downloadLibraries(idsToDownload, { mode: modeLabel, silent: true });
          if (unsub) {
            unsub();
            unsub = null;
          }
          if (res.okCount > 0 && typeof onInstalled === 'function') {
            try {
              await onInstalled(res);
            } catch (_eCb) {}
          }
          renderResultState(res);
        };

        document.body.appendChild(modal);
        renderAskState();
      });
    }

    showFirstRunPrompt(opts = {}) {
      const coreIds = this.getCoreLibraries().map((l) => l.id);
      return this.promptFeatureUpgrade({
        featureId: 'first_run_core_oss',
        featureName: 'Bộ Lõi Hệ Thống',
        libIds: coreIds,
        isFirstRun: true,
        needsReload: false,
        force: Boolean(opts.force),
      });
    }

    openModal(initialTab = 'storage') {
      if (typeof NS.perfManager?.openPerfManagerPanel === 'function') {
        return NS.perfManager.openPerfManagerPanel(initialTab || 'storage');
      }
      if (typeof this.showFirstRunPrompt === 'function') {
        return this.showFirstRunPrompt({ force: true });
      }
      return false;
    }

    /**
     * v213: Tự động quét máy người dùng sau mỗi bản cập nhật để phát hiện & hỏi tải
     * các thư viện mã nguồn mở mới tích hợp mà máy chưa có!
     */
    async maybeShowNewLibrariesUpdatePrompt({ afterOtaUpdate = false, force = false, refresh = true } = {}) {
      try {
        const qs = String(globalScope.location?.search || '');
        if (!force && (/autotest=/i.test(qs) || globalScope.__AUTOTESTER_RUNNING__ || globalScope.__NOIR_AUTOTESTER_RUNNING__)) {
          return { shown: false, reason: 'autotest' };
        }
      } catch (_e) {}
      if (!force && this.isPromptsSuppressed()) {
        return { shown: false, reason: 'suppressed' };
      }

      const scan = await this.scanNewlyAddedMissingLibraries({ refresh, includeAllMissing: false });
      const newlyAdded = scan.newMissingLibs || [];
      if (!newlyAdded.length) {
        return { shown: false, reason: 'all_up_to_date', scan };
      }
      // Ưu tiên hỏi các gói lõi hoặc gói mới gắn `addedInVersion` (nếu có > 0), tránh làm choáng người dùng lần nâng cấp đầu
      const prioritized = newlyAdded.filter((l) => l.addedInVersion || l.core);
      const targets = prioritized.length ? prioritized : newlyAdded;

      const openPromptNow = () => {
        if (!force && (globalScope.__AUTOTESTER_RUNNING__ || globalScope.__NOIR_AUTOTESTER_RUNNING__ || this.isPromptsSuppressed())) return;
        if (!force && document.querySelector('[role="dialog"]:not(.hidden)')) return;
        this.promptFeatureUpgrade({
          featureId: afterOtaUpdate ? 'ota_update_new_oss_libs' : 'auto_scan_new_oss_libs',
          featureName: 'Thư viện Mã Nguồn Mở Mới',
          libIds: targets.map((l) => l.id),
          isUpdateNewLibs: true,
          needsReload: false,
          force,
        });
      };

      if (force) {
        openPromptNow();
        return { shown: true, count: targets.length, ids: targets.map((l) => l.id) };
      }

      const tryOpen = (attempt = 0) => {
        const gate = document.getElementById('app-entry-connection-gate');
        const gateVisible = gate && !gate.classList.contains('hidden') && gate.style.display !== 'none';
        if (gateVisible && attempt < 40) {
          setTimeout(() => tryOpen(attempt + 1), 1500);
          return;
        }
        openPromptNow();
      };
      setTimeout(() => tryOpen(0), afterOtaUpdate ? 900 : 1800);
      return { shown: true, scheduled: true, count: targets.length, ids: targets.map((l) => l.id) };
    }

    maybeShowFirstRunPrompt() {
      // Không bật popup chặn khi đang chạy AutoTester tự động
      try {
        const qs = String(globalScope.location?.search || '');
        if (/autotest=/i.test(qs) || globalScope.__AUTOTESTER_RUNNING__ || globalScope.__NOIR_AUTOTESTER_RUNNING__) return false;
      } catch (_e) {}
      if (this.isPromptsSuppressed()) return false;
      // v213 FIX: Nếu người dùng ĐÃ từng mở web trước đó -> chuyển sang quét thư viện OSS mới tích hợp trong bản cập nhật!
      if (this.hasSeenFirstRunPrompt()) {
        this.maybeShowNewLibrariesUpdatePrompt({ afterOtaUpdate: false });
        return true;
      }
      const coreIds = this.getCoreLibraries().map((l) => l.id);
      if (this.areInstalled(coreIds)) {
        this.markFirstRunSeen();
        this.maybeShowNewLibrariesUpdatePrompt({ afterOtaUpdate: false });
        return false;
      }
      // Chờ cổng vào (entry gate) đóng xong mới hiện hộp thoại nhẹ nhàng
      const tryOpen = (attempt = 0) => {
        const gate = document.getElementById('app-entry-connection-gate');
        const gateVisible = gate && !gate.classList.contains('hidden') && gate.style.display !== 'none';
        if (gateVisible && attempt < 40) {
          setTimeout(() => tryOpen(attempt + 1), 1500);
          return;
        }
        if (globalScope.__AUTOTESTER_RUNNING__ || globalScope.__NOIR_AUTOTESTER_RUNNING__ || this.hasSeenFirstRunPrompt() || this.isPromptsSuppressed()) return;
        if (document.querySelector('[role="dialog"]:not(.hidden)')) return;
        this.showFirstRunPrompt();
      };
      setTimeout(() => tryOpen(0), 1800);
      return true;
    }
  }

  const hub = new NoirOssRuntimeHub();
  globalScope.NoirOssHub = hub;
  NS.ossHub = hub;

  if (typeof document !== 'undefined') {
    const boot = () => {
      hub.refreshStatus().then(() => {
        hub.maybeShowFirstRunPrompt();
      });
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      setTimeout(boot, 250);
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
