#!/usr/bin/env node
/**
 * ============================================================================
 * 💡 BUILD TOOLTIP CATALOG v226 — TỔNG HỢP CHÚ THÍCH 56 MODULE × 6 NGÔN NGỮ
 * (scripts/build-tooltip-catalog.mjs)
 * ============================================================================
 * 1. Quét tự động toàn bộ nút/menu/card/pill trên index.html, mod01..mod56 & modules/.
 * 2. Kết hợp danh mục chú thích chuẩn phổ thông cho các nút lõi của 56 module.
 * 3. Dịch đồng bộ sang đủ 5 ngôn ngữ (en, zh-CN, zh-TW, ko, ja), xuất 6 tệp nén:
 *      modules/i18n/tooltips/tips_{vi,en,zh_cn,zh_tw,ko,ja}.json
 *    Kiểm tra cứng mỗi tệp <= 25 KB gzip (không ảnh hưởng thời gian tải trang đầu).
 * 4. Đồng bộ mọi khóa dịch mới vào 5 tệp i18n_lang_*.js (0 khóa thiếu/trùng).
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'modules', 'i18n', 'tooltips');

const LANG_SPECS = [
  { code: 'en', slug: 'en', file: 'i18n_lang_en.js' },
  { code: 'zh-CN', slug: 'zh_cn', file: 'i18n_lang_zh_cn.js' },
  { code: 'zh-TW', slug: 'zh_tw', file: 'i18n_lang_zh_tw.js' },
  { code: 'ko', slug: 'ko', file: 'i18n_lang_ko.js' },
  { code: 'ja', slug: 'ja', file: 'i18n_lang_ja.js' },
];

// Danh mục chú thích cốt lõi viết chuẩn phổ thông cấp 3 cho các nút chủ lực trên toàn App (Mod 1–56)
// Định dạng: id/key -> { vi: [title, desc], en: [...], 'zh-CN': [...], 'zh-TW': [...], ko: [...], ja: [...] }
const CURATED_ENTRIES = {
  // --- HEADER & ĐIỀU HƯỚNG TOÀN CỤC ---
  'brand-autosave-pill': {
    vi: ['Lưu tự động 3 lớp', 'Hiển thị trạng thái sao lưu vào IndexedDB, két sắt trình duyệt và thư mục ổ cứng'],
    en: ['3-Layer Auto-Save', 'Shows live backup status across IndexedDB, emergency vault, and local drive folder'],
    'zh-CN': ['三层自动保存', '显示 IndexedDB、浏览器保险箱与本地硬盘文件夹的实时备份状态'],
    'zh-TW': ['三層自動儲存', '顯示 IndexedDB、瀏覽器保險箱與本機硬碟資料夾的即時備份狀態'],
    ko: ['3중 자동 저장', 'IndexedDB, 비상 금고 및 로컬 드라이브 폴더의 실시간 백업 상태를 표시합니다'],
    ja: ['3層自動保存', 'IndexedDB・緊急保管庫・ローカルフォルダへのリアルタイム保存状態を表示します'],
  },
  'btn-manual-save-header': {
    vi: ['Lưu trạng thái ngay', 'Ghi toàn bộ chương truyện, cài đặt và bản nháp đang mở xuống máy (Ctrl+S)'],
    en: ['Save State Now', 'Save all open chapters, settings, and active drafts directly to your device (Ctrl+S)'],
    'zh-CN': ['立即保存状态', '将当前打开的章节、设置与草稿立刻写入本地设备（Ctrl+S）'],
    'zh-TW': ['立即儲存狀態', '將目前開啟的章節、設定與草稿立刻寫入本機裝置（Ctrl+S）'],
    ko: ['지금 상태 저장', '열려 있는 모든 장, 설정 및 초안을 기기에 즉시 저장합니다 (Ctrl+S)'],
    ja: ['今すぐ状態を保存', '開いている章・設定・下書きをデバイスに即時保存します（Ctrl+S）'],
  },
  'btn-header-tooltip-peek': {
    vi: ['Chế độ xem chú thích (?)', 'Bật lên để chạm vào bất kỳ nút nào và đọc tên cùng chức năng ở đáy màn hình mà không chạy lệnh'],
    en: ['Tooltip Peek Mode (?)', 'Turn on to tap any button and read its name and purpose at the bottom without triggering it'],
    'zh-CN': ['提示浏览模式 (?)', '开启后点击任意按钮即可在底部查看名称与功能，不会误触发操作'],
    'zh-TW': ['提示瀏覽模式 (?)', '開啟後點按任意按鈕即可在底部查看名稱與功能，不會誤觸執行'],
    ko: ['도움말 보기 모드 (?)', '켜면 버튼을 눌러도 실행되지 않고 화면 하단에서 이름과 기능을 바로 확인합니다'],
    ja: ['ヒント閲覧モード (?)', 'オンにすると任意のボタンをタップして実行せずに画面下部で名称と機能を確認できます'],
  },
  'btn-header-lang-switcher': {
    vi: ['Đổi ngôn ngữ giao diện', 'Chuyển nhanh toàn bộ giao diện và từ điển học tập giữa 6 ngôn ngữ (VI, EN, 中简, 中繁, KO, JA)'],
    en: ['Switch UI Language', 'Instantly switch the entire interface across 6 languages (VI, EN, ZH-CN, ZH-TW, KO, JA)'],
    'zh-CN': ['切换界面语言', '在 6 种语言（越、英、简中、繁中、韩、日）之间一键切换全站界面'],
    'zh-TW': ['切換介面語言', '在 6 種語言（越、英、簡中、繁中、韓、日）之間一鍵切換全站介面'],
    ko: ['인터페이스 언어 변경', '6개 언어(VI, EN, ZH-CN, ZH-TW, KO, JA)로 전체 화면을 즉시 전환합니다'],
    ja: ['表示言語を切り替え', '6言語（VI・EN・簡体中・繁体中・KO・JA）の間で画面全体を瞬時に切り替えます'],
  },
  'btn-header-font-scale-switcher': {
    vi: ['Chỉnh cỡ chữ toàn web', 'Phóng to hoặc thu nhỏ cỡ chữ đồng bộ trên tất cả các màn hình để dễ đọc hơn'],
    en: ['Global Font Size', 'Scale text size smoothly across every screen for more comfortable reading'],
    'zh-CN': ['全局字号调节', '同步放大或缩小全站文字大小，让阅读和编辑更舒适'],
    'zh-TW': ['全域字體大小', '同步放大或縮小全站文字大小，讓閱讀與編輯更舒適'],
    ko: ['전체 글자 크기', '모든 화면의 글자 크기를 일괄 확대하거나 축소해 편하게 읽습니다'],
    ja: ['全体の文字サイズ', 'すべての画面の文字サイズを一括で拡大・縮小して見やすくします'],
  },
  'btn-toggle-header-tools': {
    vi: ['Công cụ nhanh', 'Mở trình đơn chứa thư mục lưu máy, kết nối AI, giao diện sáng/tối và các tiện ích nhanh'],
    en: ['Quick Tools Menu', 'Open dropdown for local storage folder, AI connection, theme toggle, and quick utilities'],
    'zh-CN': ['快捷工具菜单', '打开下拉菜单，快速访问本地保存目录、AI 连接与明暗主题切换'],
    'zh-TW': ['快捷工具選單', '開啟下拉選單，快速存取本機儲存目錄、AI 連線與明暗主題切換'],
    ko: ['빠른 도구 메뉴', '로컬 저장 폴더, AI 연결, 테마 전환 등 빠른 도구가 담긴 메뉴를 엽니다'],
    ja: ['クイックツールメニュー', '保存フォルダ・AI接続・テーマ切替などの便利な機能メニューを開きます'],
  },
  'btn-header-return-home-4hubs': {
    vi: ['Quay về Trang Chủ (4 Cụm)', 'Trở về màn hình chính gồm 4 cụm chức năng lớn của Bi Novel Studio'],
    en: ['Return to Home (4 Hubs)', 'Go back to the main home screen with the 4 major Bi Novel Studio hubs'],
    'zh-CN': ['返回主页（四大模块）', '回到包含 Bi Novel Studio 四大核心功能区的主页面'],
    'zh-TW': ['返回主頁（四大模組）', '回到包含 Bi Novel Studio 四大核心功能區的主頁面'],
    ko: ['홈으로 돌아가기 (4대 허브)', 'Bi Novel Studio의 4대 핵심 기능 허브 메인 화면으로 돌아갑니다'],
    ja: ['ホームへ戻る（4つのハブ）', 'Bi Novel Studioの4大機能ハブがあるホーム画面へ戻ります'],
  },
  'mod42-header-live-clock': {
    vi: ['Đồng hồ & 5 tiện ích thời gian thực', 'Bấm để mở lịch vạn niên, thời tiết, báo thức, bấm giờ và đếm ngược ngay lập tức'],
    en: ['Live Clock & 5 Real-Time Tools', 'Click to open calendar, weather, alarm, stopwatch, and countdown timer'],
    'zh-CN': ['实时时钟与 5 项工具', '点击立即打开万年历、天气、闹钟、秒表和倒计时工具'],
    'zh-TW': ['即時時鐘與 5 項工具', '點擊立即開啟萬年曆、天氣、鬧鐘、碼錶與倒數計時工具'],
    ko: ['실시간 시계 및 5종 도구', '눌러서 달력, 날씨, 알람, 스톱워치, 타이머 기능을 바로 엽니다'],
    ja: ['ライブ時計＆5つのリアルタイム機能', 'クリックでカレンダー・天気・アラーム・ストップウォッチ・タイマーを開きます'],
  },

  // --- MOD 56 PAINT STUDIO (TOPBAR 3 DROPDOWN + 11 CÔNG CỤ) ---
  'm56-menu-file': {
    vi: ['Trình đơn Tệp', 'Tạo bản vẽ mới, mở kho tranh cũ, đổi tên, nhập ảnh hoặc xuất / gửi tranh'],
    en: ['File Menu', 'Create a new canvas, open saved drawings, rename, import images, or export / send'],
    'zh-CN': ['文件菜单', '新建画布、打开旧画作库、重命名、导入图片或导出/发送画作'],
    'zh-TW': ['檔案選單', '建立新畫布、開啟舊畫作庫、重新命名、匯入圖片或匯出/傳送畫作'],
    ko: ['파일 메뉴', '새 그림 만들기, 보관함 열기, 이름 변경, 이미지 가져오기 및 내보내기'],
    ja: ['ファイルメニュー', '新規キャンバス作成、保存済みギャラリー、名前変更、画像読込・書き出し'],
  },
  'm56-menu-edit': {
    vi: ['Trình đơn Sửa', 'Dán ảnh, sao chép, cắt khung tranh, đổi kích thước và xoay / lật tranh'],
    en: ['Edit Menu', 'Paste from clipboard, copy selection, crop canvas, resize, and rotate or flip'],
    'zh-CN': ['编辑菜单', '粘贴图片、复制选区/整图、裁剪画布、调整尺寸以及旋转与翻转'],
    'zh-TW': ['編輯選單', '貼上圖片、複製選區/整圖、裁剪畫布、調整尺寸以及旋轉與翻轉'],
    ko: ['편집 메뉴', '이미지 붙여넣기, 복사, 자르기, 캔버스 크기 조절 및 회전·뒤집기'],
    ja: ['編集メニュー', '貼り付け、コピー、トリミング、キャンバスサイズ変更、回転・反転を行います'],
  },
  'm56-menu-tools': {
    vi: ['Trình đơn Tiện ích', 'Bật thước đối xứng, lưới bố cục, chỉnh màu bộ lọc, cửa sổ ảnh mẫu và phát lại vẽ'],
    en: ['Utilities Menu', 'Toggle symmetry ruler, layout grid, color filters, floating reference image, and timelapse'],
    'zh-CN': ['工具菜单', '开启对称尺、构图网格、调色滤镜、悬浮参考图窗口及绘画回放'],
    'zh-TW': ['工具選單', '開啟對稱尺、構圖網格、調色濾鏡、懸浮參考圖視窗與繪畫回放'],
    ko: ['유틸리티 메뉴', '대칭 자, 격자, 색상 필터, 참고 이미지 창, 타임랩스 재생을 엽니다'],
    ja: ['ユーティリティメニュー', '対称定規、グリッド、色調フィルター、参考画像ウィンドウ、タイムラプスを開きます'],
  },
  'm56_tool_brush': {
    vi: ['Cọ vẽ (B)', 'Vẽ nét tự do bằng 8 đầu cọ (bút bi, bút máy, chì than, màu nước, bình xịt...)'],
    en: ['Brush (B)', 'Draw freely with 8 brush tips (ballpoint, calligraphy, charcoal, watercolor, airbrush...)'],
    'zh-CN': ['画笔 (B)', '使用 8 种笔头自由绘画（圆珠笔、钢笔、炭笔、水彩、喷枪等）'],
    'zh-TW': ['畫筆 (B)', '使用 8 種筆頭自由繪畫（原子筆、鋼筆、炭筆、水彩、噴槍等）'],
    ko: ['브러시 (B)', '8가지 브러시(볼펜, 캘리그래피, 목탄, 수채화, 에어브러시 등)로 자유롭게 그립니다'],
    ja: ['ブラシ (B)', '8種類のブラシ（ボールペン・カリグラフィ・水彩・エアブラシ等）で自由に描きます'],
  },
  'm56_tool_pencil': {
    vi: ['Bút chì', 'Phác thảo nét mảnh sắc cạnh như bút chì thật trên giấy'],
    en: ['Pencil', 'Sketch crisp, thin pixel-sharp lines just like a real pencil on paper'],
    'zh-CN': ['铅笔', '像真实铅笔一样勾勒清晰细腻的线条'],
    'zh-TW': ['鉛筆', '像真實鉛筆一樣勾勒清晰細膩的線條'],
    ko: ['연필', '실제 연필처럼 선명하고 가는 선으로 스케치합니다'],
    ja: ['鉛筆', '本物の鉛筆のようにシャープで細い線をスケッチします'],
  },
  'm56_tool_eraser': {
    vi: ['Tẩy (E)', 'Xóa sạch nét vẽ trên lớp hiện tại, hỗ trợ tẩy mềm hoặc tẩy viền cứng'],
    en: ['Eraser (E)', 'Erase strokes on the active layer with soft or crisp hard edges'],
    'zh-CN': ['橡皮擦 (E)', '擦除当前图层上的笔迹，支持柔和擦除或硬边擦除'],
    'zh-TW': ['橡皮擦 (E)', '擦除目前圖層上的筆跡，支援柔和擦除或硬邊擦除'],
    ko: ['지우개 (E)', '현재 레이어의 획을 부드럽게 또는 선명한 테두리로 지웁니다'],
    ja: ['消しゴム (E)', '現在のレイヤーの線をソフトまたはハードエッジで消去します'],
  },
  'm56_tool_fill': {
    vi: ['Đổ màu (G)', 'Tô kín vùng cùng màu, chỉnh độ loang màu và giãn mép chống viền trắng'],
    en: ['Paint Bucket Fill (G)', 'Fill contiguous regions with adjustable color tolerance and anti-halo edge expansion'],
    'zh-CN': ['油漆桶填充 (G)', '快速填充同色区域，可调节容差和扩边以消除白边'],
    'zh-TW': ['油漆桶填色 (G)', '快速填滿同色區域，可調整容差與擴邊以消除白邊'],
    ko: ['페인트 통 채우기 (G)', '같은 색 영역을 채우며 허용 오차와 흰 테두리 방지 확장을 조절합니다'],
    ja: ['塗りつぶしバケツ (G)', '同色領域を一括塗りつぶし。許容値と白フチ防止の拡張幅を調整できます'],
  },
  'm56_tool_eyedropper': {
    vi: ['Hút màu (I)', 'Chạm vào bất kỳ điểm nào trên tranh để lấy đúng mã màu tại đó'],
    en: ['Eyedropper (I)', 'Tap any point on the canvas to sample its exact color immediately'],
    'zh-CN': ['吸管取色 (I)', '点击画布任意位置即可精准吸取该点颜色'],
    'zh-TW': ['滴管取色 (I)', '點擊畫布任意位置即可精準吸取該點顏色'],
    ko: ['스포이드 (I)', '캔버스의 원하는 지점을 눌러 정확한 색상을 추출합니다'],
    ja: ['スポイト (I)', 'キャンバス上の任意の点をクリックして正確な色を抽出します'],
  },
  'm56_tool_shape': {
    vi: ['Hình khối', 'Kéo vẽ nhanh đường thẳng, đường cong, hình tròn, mũi tên, ngôi sao, bong bóng thoại'],
    en: ['Shapes', 'Drag to draw lines, curves, circles, arrows, stars, and comic speech bubbles'],
    'zh-CN': ['几何图形', '拖拽绘制直线、曲线、圆形、箭头、星形与对话气泡'],
    'zh-TW': ['幾何圖形', '拖曳繪製直線、曲線、圓形、箭頭、星形與對話氣泡'],
    ko: ['도형', '직선, 곡선, 원, 화살표, 별, 말풍선을 드래그로 빠르게 그립니다'],
    ja: ['図形', '直線・曲線・円・矢印・星・吹き出しをドラッグで素早く描きます'],
  },
  'm56_tool_text': {
    vi: ['Chèn chữ', 'Gõ chữ trực tiếp lên tranh, chỉnh cỡ chữ, đậm, nghiêng và viền nổi'],
    en: ['Text Tool', 'Type text directly onto the canvas with size, bold, italic, and outline controls'],
    'zh-CN': ['文字工具', '在画布上直接输入文字，支持字号、加粗、斜体与描边'],
    'zh-TW': ['文字工具', '在畫布上直接輸入文字，支援字號、粗體、斜體與外框描邊'],
    ko: ['텍스트 삽입', '캔버스에 글자를 입력하고 크기, 굵기, 기울임, 외곽선을 조절합니다'],
    ja: ['テキスト入力', 'キャンバス上に文字を直接配置し、サイズ・太字・斜体・縁取りを調整します'],
  },
  'm56_tool_select_rect': {
    vi: ['Chọn vuông', 'Khoanh chọn vùng hình chữ nhật để cắt, nhân bản, xoay hoặc xóa'],
    en: ['Rectangle Select', 'Drag a rectangular selection to move, duplicate, copy, or clear'],
    'zh-CN': ['矩形选择', '框选矩形区域以便移动、复制、旋转或清除'],
    'zh-TW': ['矩形選取', '框選矩形區域以便移動、複製、旋轉或清除'],
    ko: ['사각 선택', '사각형 영역을 지정해 이동, 복제, 복사 또는 삭제합니다'],
    ja: ['矩形選択', '四角形の範囲を選択して移動・複製・コピー・削除を行います'],
  },
  'm56_tool_select_lasso': {
    vi: ['Chọn tự do', 'Vẽ đường vòng tự do bao quanh chi tiết muốn tách hoặc sao chép'],
    en: ['Freeform Lasso', 'Draw a freehand loop around any detail to cut, move, or duplicate'],
    'zh-CN': ['自由套索', '手绘任意闭合选区，精准分离或复制细节'],
    'zh-TW': ['自由套索', '手繪任意閉合選區，精準分離或複製細節'],
    ko: ['자유 올가미 선택', '원하는 모양대로 자유롭게 둘러싸 영역을 분리하거나 복사합니다'],
    ja: ['投げ縄選択', '自由な線で囲んで細部を切り抜き・移動・複製します'],
  },
  'm56_tool_crop': {
    vi: ['Cắt ảnh (Crop)', 'Kéo chọn khung hình mới để cắt gọn tranh hoặc xoay, lật toàn tranh'],
    en: ['Crop Tool', 'Drag a crop frame to trim canvas edges or rotate and flip the entire drawing'],
    'zh-CN': ['裁剪画面', '拖动裁剪框去除多余边缘，或对整幅画进行旋转与翻转'],
    'zh-TW': ['裁剪畫面', '拖曳裁剪框去除多餘邊緣，或對整幅畫進行旋轉與翻轉'],
    ko: ['자르기 (Crop)', '프레임을 드래그해 그림 여백을 잘라내거나 전체를 회전·뒤집습니다'],
    ja: ['トリミング', '枠をドラッグして不要な余白を切り抜いたり全体を回転・反転します'],
  },
  'm56_tool_pan': {
    vi: ['Di chuyển (Space)', 'Kéo trượt bàn vẽ đến vùng cần quan sát mà không làm lem nét vẽ'],
    en: ['Pan Hand (Space)', 'Drag the canvas view smoothly without leaving accidental brush strokes'],
    'zh-CN': ['抓手平移 (Space)', '拖动画布视角查看细节，不会误触留下笔迹'],
    'zh-TW': ['抓手平移 (Space)', '拖曳畫布視角查看細節，不會誤觸留下筆跡'],
    ko: ['화면 이동 (Space)', '획을 남기지 않고 캔버스 시점을 자유롭게 이동합니다'],
    ja: ['手のひら移動 (Space)', '線を描かずにキャンバスの表示位置を滑らかに移動します'],
  },

  // --- MOD 55 GIỌNG ĐĂNG & VOICE CONTROL HUB ---
  'btn-gd-pk-voice-real': {
    vi: ['Đọc bằng Giọng Của Bạn', 'Dùng bản phân tích Giọng Đăng thật đã tạo từ mẫu ghi âm của chính bạn'],
    en: ['Read with Your Voice', 'Use your cloned Giọng Đăng voice profile built from your own recordings'],
    'zh-CN': ['用您的声音朗读', '使用根据您本人录音生成的 Giọng Đăng 克隆人声朗读'],
    'zh-TW': ['用您的聲音朗讀', '使用根據您本人錄音生成的 Giọng Đăng 克隆人聲朗讀'],
    ko: ['내 목소리로 읽기', '직접 녹음한 음성으로 생성한 Giọng Đăng 클론 보이스로 읽습니다'],
    ja: ['あなたの声で読み上げ', 'ご自身の録音から作成した Giọng Đăng クローン音声で読み上げます'],
  },
  'btn-gd-pk-voice-sys': {
    vi: ['Đọc bằng Giọng AI Hệ Thống', 'Phát ngay lập tức bằng giọng đọc có sẵn của trình duyệt mà không cần chờ xử lý'],
    en: ['Read with System AI Voice', 'Play immediately using the built-in browser voice with zero processing wait'],
    'zh-CN': ['用系统 AI 声音朗读', '直接使用浏览器内置语音立即朗读，无需等待合成'],
    'zh-TW': ['用系統 AI 聲音朗讀', '直接使用瀏覽器內建語音立即朗讀，無需等待合成'],
    ko: ['시스템 AI 음성으로 읽기', '대기 시간 없이 브라우저 기본 AI 음성으로 즉시 읽습니다'],
    ja: ['システムAI音声で読み上げ', '処理待ち時間ゼロでブラウザ標準AI音声を即時再生します'],
  },
  'btn-gd-pk-restart-all': {
    vi: ['Nghe từ đầu', 'Tua về câu số #1 và đọc liền mạch toàn bộ văn bản từ đầu đến cuối'],
    en: ['Listen from Start', 'Rewind to sentence #1 and read the entire text seamlessly from the beginning'],
    'zh-CN': ['从头朗读', '回到第 #1 句，从头到尾连续朗读全文'],
    'zh-TW': ['從頭朗讀', '回到第 #1 句，從頭到尾連續朗讀全文'],
    ko: ['처음부터 듣기', '1번 문장으로 되감아 처음부터 끝까지 끊김 없이 읽습니다'],
    ja: ['最初から聴く', '1文目に戻って最初から最後まで途切れなく読み上げます'],
  },
  'btn-gd-pk-play-selected': {
    vi: ['Phát từ vị trí đã chọn', 'Bắt đầu đọc ngay từ câu bạn vừa bấm chọn trở đi (hoặc đúng đoạn đã khoanh)'],
    en: ['Play from Selected Position', 'Start reading immediately from the sentence or range you picked'],
    'zh-CN': ['从选定位置播放', '立刻从您选中的句子或区间开始朗读'],
    'zh-TW': ['從選定位置播放', '立刻從您選中的句子或區間開始朗讀'],
    ko: ['선택한 위치부터 재생', '지정한 문장 또는 구간부터 즉시 읽기 시작합니다'],
    ja: ['選択位置から再生', '選んだ文または範囲からすぐに読み上げを開始します'],
  },
  'btn-gd-pk-mode-from': {
    vi: ['Nghe từ câu chọn đến hết', 'Chạm 1 câu bất kỳ để bắt đầu đọc từ câu đó liên tục tới cuối chương'],
    en: ['Read from Sentence to End', 'Tap any sentence to start reading continuously from there to the end'],
    'zh-CN': ['从选中句读至结尾', '点击任意一句，从该句连续朗读至全文末尾'],
    'zh-TW': ['從選中句讀至結尾', '點擊任意一句，從該句連續朗讀至全文末尾'],
    ko: ['선택 문장부터 끝까지', '원하는 문장을 누르면 그곳부터 끝까지 이어서 읽습니다'],
    ja: ['選んだ文から最後まで', '任意の文をタップするとそこから最後まで連続再生します'],
  },
  'btn-gd-pk-mode-range': {
    vi: ['Chỉ nghe đoạn chọn', 'Chạm câu mở đầu rồi chạm câu kết thúc để chỉ nghe đúng đoạn văn muốn rà soát'],
    en: ['Read Selected Range Only', 'Tap a start sentence and end sentence to listen only to that excerpt'],
    'zh-CN': ['仅朗读选定片段', '依次点击起始句和结束句，只听想核对的那一段'],
    'zh-TW': ['僅朗讀選定片段', '依序點擊起始句與結束句，只聽想核對的那一段'],
    ko: ['선택 구간만 듣기', '시작 문장과 끝 문장을 지정해 해당 구간만 집중해서 듣습니다'],
    ja: ['選択範囲のみ再生', '開始文と終了文をタップして指定区間だけを読み上げます'],
  },
  'mod55-open-colab-gpu': {
    vi: ['Máy Chủ GPU Miễn Phí (Colab)', 'Mở card GPU T4 miễn phí của Google để đọc giọng thật 95% trên cả Điện thoại và Máy tính mà không cần cài đặt nặng'],
    en: ['Free Cloud GPU Server (Colab)', 'Launch Google Colab free T4 GPU for 95% real voice cloning on both Mobile and PC with 0 MB local install'],
    'zh-CN': ['免费云端 GPU 服务器 (Colab)', '一键开启 Google Colab 免费 T4 GPU，手机与电脑免安装即享 95% 真人克隆音色'],
    'zh-TW': ['免費雲端 GPU 伺服器 (Colab)', '一鍵開啟 Google Colab 免費 T4 GPU，手機與電腦免安裝即享 95% 真人克隆音色'],
    ko: ['무료 클라우드 GPU 서버 (Colab)', 'Google Colab 무료 T4 GPU를 열어 모바일과 PC 모두 설치 없이 95% 실제 음성 복제를 실행합니다'],
    ja: ['無料クラウド GPU サーバー (Colab)', 'Google Colab 無料 T4 GPU を起動し、スマホでも PC でもインストール不要で 95% 本人音声クローンを実行'],
  },
  'gd-loader-speed-slider': {
    vi: ['Thanh trượt tốc độ đọc trực tiếp', 'Kéo để chỉnh tốc độ từ 0.6× đến 1.8× ngay trong lúc đang nghe, giữ nguyên 100% câu đã tạo không cần chờ lại'],
    en: ['Live Playback Speed Slider', 'Adjust reading speed from 0.6× to 1.8× instantly while listening with zero re-synthesis'],
    'zh-CN': ['实时语速滑块', '收听时即时调节 0.6×–1.8× 语速，100% 复用已生成缓存无需重做'],
    'zh-TW': ['即時語速滑桿', '收聽時即時調節 0.6×–1.8× 語速，100% 重用已生成快取無需重做'],
    ko: ['실시간 읽기 속도 슬라이더', '청취 중 0.6×~1.8× 속도를 즉시 조절하며 기존 캐시를 100% 유지합니다'],
    ja: ['リアルタイム再生速度スライダー', '再生中に 0.6×〜1.8× へ即座に変更でき、キャッシュを 100% 再利用します'],
  },
  'btn-gd-engmode-turbo': {
    vi: ['Chế độ Siêu tốc (Online)', 'Tải song song 20 luồng kết hợp ghép giọng thật trong bộ nhớ và vi nhịp điệu tự nhiên, giữ RAM nhẹ dưới 900 MB'],
    en: ['Turbo Mode (Online)', '20-way async pipeline with in-memory voice conversion and natural human micro-rhythm under 900 MB RAM'],
    'zh-CN': ['极速模式（联网）', '20 路异步并发结合内存音色转换与自然微节奏，内存稳控在 900 MB 内'],
    'zh-TW': ['極速模式（聯網）', '20 路非同步並發結合記憶體音色轉換與自然微節奏，記憶體穩控在 900 MB 內'],
    ko: ['초고속 모드 (온라인)', '20개 비동기 파이프라인과 메모리 내 음성 변환 및 자연스러운 미세 리듬을 900 MB 이하로 실행'],
    ja: ['超高速モード（オンライン）', '20並列非同期とメモリ内声質変換・自然な微リズムを 900 MB 以下の軽量メモリで処理'],
  },
  'btn-gd-engmode-offline': {
    vi: ['Chế độ Nguyên bản 48kHz (Không mạng)', 'Dùng mô hình chạy hoàn toàn ngoại tuyến ngay trên máy tính của bạn khi không có Wi-Fi hoặc 4G'],
    en: ['Original 48kHz Offline Mode', 'Run 100% offline locally on your computer whenever internet is unavailable'],
    'zh-CN': ['原版 48kHz 离线模式', '无网络时直接在本地电脑 100% 离线合成你的原声'],
    'zh-TW': ['原版 48kHz 離線模式', '無網路時直接在本地電腦 100% 離線合成你的原聲'],
    ko: ['오리지널 48kHz 오프라인 모드', '인터넷이 없을 때 PC 내부에서 100% 오프라인으로 음성을 생성합니다'],
    ja: ['オリジナル 48kHz オフラインモード', 'ネット接続なしでも PC 内で 100% オフライン合成します'],
  },
  'mod55-download-full-voice-27gb': {
    vi: ['Tải Trọn Bộ Trình Xử Lý Giọng Nói (~2,7 GB)', 'Tùy chọn tải bộ cài đầy đủ bản mới nhất chạy trên PC; các lần cập nhật sau tự giữ nguyên trọng số cũ và chỉ nâng cấp mã lõi trong 5 giây'],
    en: ['Download Full Voice Engine (~2.7 GB)', 'Optional PC full offline installer always synced to the latest version; future updates keep weights and refresh core code in 5s'],
    'zh-CN': ['下载完整语音引擎包 (~2.7 GB)', '可选电脑离线完整安装包，始终同步最新版本；后续更新保留旧权重仅 5 秒升级核心'],
    'zh-TW': ['下載完整語音引擎包 (~2.7 GB)', '可選電腦離線完整安裝包，始終同步最新版本；後續更新保留舊權重僅 5 秒升級核心'],
    ko: ['전체 음성 엔진 다운로드 (~2.7 GB)', 'PC용 선택형 오프라인 전체 설치 패키지(최신 버전 자동 동기화, 이후 업데이트 시 5초 만에 코어만 갱신)'],
    ja: ['音声処理エンジン完全版を取得 (~2.7 GB)', 'PC向け任意オフライン一括インストーラー（最新版同期、次回更新は重みを保持し5秒で更新）'],
  },
  'btn-v229-copy-safari-link': {
    vi: ['Sao chép liên kết mở bằng Safari', 'Sao chép đường dẫn trang web để dán vào trình duyệt Safari trên iPhone/iPad và thêm ra Màn hình chính không bị Apple chặn'],
    en: ['Copy Link for Safari', 'Copy the app URL to open in Safari on iPhone/iPad and Add to Home Screen cleanly'],
    'zh-CN': ['复制链接以在 Safari 打开', '复制网址并粘贴到 iPhone/iPad 的 Safari 浏览器，即可添加到主屏幕不被拦截'],
    'zh-TW': ['複製連結以在 Safari 開啟', '複製網址並貼上到 iPhone/iPad 的 Safari 瀏覽器，即可加入主畫面不被攔截'],
    ko: ['Safari에서 열 링크 복사', 'iPhone/iPad의 Safari에 붙여넣어 홈 화면에 차단 없이 앱을 추가할 링크를 복사합니다'],
    ja: ['Safari 用リンクをコピー', 'iPhone/iPad の Safari で開いてホーム画面に追加するための URL をコピーします'],
  },
  'btn-mod55-colab-open-voice-now': {
    vi: ['Mở & Đọc Giọng Thật Ngay', 'Chuyển thẳng tới nút Đọc Bằng Giọng Của Bạn khi Máy Chủ GPU đã nối sẵn'],
    en: ['Open & Speak Real Voice Now', 'Jump directly to Speak With Your Voice while the GPU server is already paired'],
    'zh-CN': ['立即打开真人朗读', 'GPU 服务器已连接就绪，一键直达真人语音朗读按钮'],
    'zh-TW': ['立即開啟真人朗讀', 'GPU 伺服器已連線就緒，一鍵直達真人語音朗讀按鈕'],
    ko: ['실제 목소리 바로 읽기', 'GPU 서버가 이미 연결되어 있어 내 목소리 읽기 버튼으로 바로 이동합니다'],
    ja: ['リアル音声ですぐ読む', 'GPU サーバー接続済みのまま自分の声で読む画面へ直接移動します'],
  },
  'btn-mod55-colab-autopaste': {
    vi: ['Tự dán & Nối ngay', 'Đọc mã nối nhanh vừa sao chép từ Google Colab trong bộ nhớ tạm và tự động kết nối ngay'],
    en: ['Auto-Paste & Connect', 'Read the Colab pair code from clipboard and connect automatically in one tap'],
    'zh-CN': ['自动粘贴并连接', '自动读取剪贴板中的 Colab 配对码并一键完成连接'],
    'zh-TW': ['自動貼上並連線', '自動讀取剪貼簿中的 Colab 配對碼並一鍵完成連線'],
    ko: ['자동 붙여넣기 및 연결', '클립보드의 Colab 연결 코드를 자동으로 읽어 한 번에 연결합니다'],
    ja: ['自動貼り付けして接続', 'クリップボードの Colab 接続コードを読み取りワンタップで自動接続します'],
  },
  'btn-colab-modal-download-27gb': {
    vi: ['Tải Máy Chủ Giọng Nói Về Máy (~2,7 GB)', 'Tùy chọn tải bộ cài máy chủ giọng nói đầy đủ bản mới nhất về máy tính để chạy 100% nội bộ'],
    en: ['Download Voice Server to PC (~2.7 GB)', 'Optional download of the latest full offline voice server installer for PC'],
    'zh-CN': ['下载本地语音服务器 (~2.7 GB)', '可选下载最新版电脑本地离线语音服务器完整安装包'],
    'zh-TW': ['下載本機語音伺服器 (~2.7 GB)', '可選下載最新版電腦本機離線語音伺服器完整安裝包'],
    ko: ['PC용 음성 서버 다운로드 (~2.7 GB)', 'PC에서 100% 로컬로 실행할 수 있는 최신 전체 음성 서버 설치 파일을 다운로드합니다'],
    ja: ['PC用音声サーバーを取得 (~2.7 GB)', 'PC内で100%ローカル動作する最新フル音声サーバー導入パックをダウンロードします'],
  },
  'btn-colab-modal-download-ipynb': {
    vi: ['Tải tệp Notebook Colab (.ipynb)', 'Lưu tệp sổ tay máy chủ GPU Google Colab về máy để tự mở hoặc sao lưu'],
    en: ['Download Colab Notebook (.ipynb)', 'Save the Google Colab GPU server notebook file locally for backup or self-hosting'],
    'zh-CN': ['下载 Colab 笔记本 (.ipynb)', '将 Google Colab GPU 服务器笔记本文件保存到本地以便备份或自用'],
    'zh-TW': ['下載 Colab 筆記本 (.ipynb)', '將 Google Colab GPU 伺服器筆記本檔案儲存至本機以便備份或自用'],
    ko: ['Colab 노트북(.ipynb) 다운로드', 'Google Colab GPU 서버 노트북 파일을 기기에 저장하여 백업하거나 직접 실행합니다'],
    ja: ['Colab ノートブック(.ipynb)を取得', 'Google Colab GPU サーバー用ノートブックを端末へ保存します'],
  },
  'chk-mod55-role-emotion-9': {
    vi: ['Tự phân vai thoại & chọn sắc thái từ 9 mẫu thu', 'Tự tách tên người nói cuối thoại để chuyển giọng Nam/Nữ và chọn đúng mẫu cảm xúc trong 9 bản ghi âm của bạn'],
    en: ['Auto Dialogue Roles & 9-Sample Moods', 'Detect trailing dialogue speaker tags to switch male/female roles and match the best mood from your 9 recordings'],
    'zh-CN': ['自动对话分角与 9 情绪样本匹配', '自动识别对话末尾角色名以切换男女声，并从 9 段录音中匹配最佳语气'],
    'zh-TW': ['自動對話分角與 9 情緒樣本比對', '自動辨識對話末尾角色名以切換男女聲，並從 9 段錄音中比對最佳語氣'],
    ko: ['대화 자동 역할 분배 및 9감정 샘플 매칭', '대화 끝 화자 표기를 감지해 남녀 음성을 전환하고 9개 녹음에서 알맞은 감정을 선택합니다'],
    ja: ['セリフ自動配役＆9感情サンプル選択', 'セリフ末尾の話者タグから男女役を自動切替し、9つの録音から最適な感情サンプルを選びます'],
  },
  'chk-mod55-auto-qa': {
    vi: ['Tự kiểm lỗi nuốt chữ & khoảng trống', 'Tự đo tốc độ âm tiết và khoảng lặng bất thường trước khi lưu; nếu lỗi sẽ tự đọc lại tối đa 2 lần'],
    en: ['Auto-QA Guard (No Swallowed Words)', 'Checks syllable timing and long internal pauses before saving; automatically retries faulty sentences up to twice'],
    'zh-CN': ['自动质检防吞字与防长停顿', '保存前自动检测音节时长与异常句内停顿，发现问题自动重读最多 2 次'],
    'zh-TW': ['自動品管防吞字與防長停頓', '儲存前自動偵測音節時長與異常句內停頓，發現問題自動重讀最多 2 次'],
    ko: ['발음 누락 및 긴 공백 자동 검사', '저장 전 음절 속도와 비정상적인 문장 내 공백을 검사해 오류 시 최대 2회 자동 재합성합니다'],
    ja: ['音抜け・空白自動チェック', '保存前に音節速度と不自然な無音を自動検査し、異常時は最大2回まで自動で再生成します'],
  },
};

function loadI18nExactPack(filePath) {
  const code = fs.readFileSync(filePath, 'utf8');
  const sandbox = { window: { NoirStudio: {} }, globalThis: null };
  sandbox.globalThis = sandbox.window;
  vm.runInNewContext(code, sandbox, { timeout: 5000 });
  const packs = sandbox.window.NoirStudio.i18nPacks || {};
  const firstKey = Object.keys(packs)[0];
  return (firstKey && packs[firstKey]?.exact) || {};
}

function cleanText(s) {
  return String(s || '')
    .replace(/\s+/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function scanRepoInteractiveTooltips() {
  const autoById = {};
  const autoByLabel = {};
  const files = [];

  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', '.git', 'dist-app', 'downloads', 'autotester', 'scripts', 'vendor'].includes(ent.name)) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.name.endsWith('.html') || ent.name.endsWith('.js')) {
        if (/^i18n_lang_/.test(ent.name) || ent.name === 'syncedUiVocabManifest.js') continue;
        files.push(full);
      }
    }
  }
  walk(ROOT);

  // 1. Quét các thẻ HTML có id/data-at-id + title hoặc data-bi-tip-title/desc
  const tagRe = /<(?:button|a|div|label|input|select)\b([^>]{10,700})>/gi;
  const attrVal = (attrs, name) => {
    const m = attrs.match(new RegExp(`\\b${name}\\s*=\\s*"([^"${'$'}]{1,220})"`, 'i'));
    return m ? cleanText(m[1]) : '';
  };

  for (const fp of files) {
    const src = fs.readFileSync(fp, 'utf8');
    let m;
    while ((m = tagRe.exec(src)) !== null) {
      const attrs = m[1];
      const id = attrVal(attrs, 'id') || attrVal(attrs, 'data-at-id');
      const tipTitle = attrVal(attrs, 'data-bi-tip-title') || attrVal(attrs, 'data-noir-tooltip-title');
      const tipDesc = attrVal(attrs, 'data-bi-tip-desc') || attrVal(attrs, 'data-noir-tooltip-desc');
      const title = attrVal(attrs, 'title');
      const aria = attrVal(attrs, 'aria-label');

      if (!id || id.includes('${') || id.includes('{{')) continue;
      if (CURATED_ENTRIES[id]) continue;

      if (tipTitle && tipDesc && !tipTitle.includes('${') && !tipDesc.includes('${')) {
        autoById[id] = [tipTitle, tipDesc];
      } else if (title && title.length >= 10 && !title.includes('${')) {
        const shortT = aria && aria.length >= 2 && aria.length <= 42 ? aria : title.split(/[—–:\-]/)[0].trim();
        const tFinal = shortT.length >= 2 && shortT.length <= 46 ? shortT : title.slice(0, 40).trim();
        autoById[id] = [tFinal, title];
      }
    }
  }

  // 2. Quét toàn bộ Card trong noirCardHubShell.js (id + title + desc của cả 56 module!)
  const hubPath = path.join(ROOT, 'modules', 'ui', 'noirCardHubShell.js');
  if (fs.existsSync(hubPath)) {
    const hubSrc = fs.readFileSync(hubPath, 'utf8');
    const cardRe = /id:\s*'([a-z0-9_]+)'[\s\S]{0,160}?title:\s*'([^']{2,90})'[\s\S]{0,220}?desc:\s*'([^']{8,240})'/g;
    let cm;
    while ((cm = cardRe.exec(hubSrc)) !== null) {
      const cid = `hub_card_${cm[1]}`;
      const cTitle = cleanText(cm[2]);
      const cDesc = cleanText(cm[3]);
      if (!CURATED_ENTRIES[cid]) {
        autoById[cid] = [cTitle, cDesc];
      }
      autoByLabel[cTitle] = [cTitle, cDesc];
    }
  }

  return { autoById, autoByLabel, scannedFiles: files.length };
}

function buildAll6LangCatalogs() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const { autoById, autoByLabel, scannedFiles } = scanRepoInteractiveTooltips();

  // Nạp 5 gói exact hiện có để dịch tự động mọi autoById / autoByLabel đã có trong i18n
  const exactByLang = {};
  for (const spec of LANG_SPECS) {
    exactByLang[spec.code] = loadI18nExactPack(path.join(ROOT, spec.file));
  }

  // Tập từ khóa mới cần đồng bộ vào 5 tệp i18n_lang_*.js để runtime tr(...) khớp 100%
  const newI18nByLang = {};
  for (const spec of LANG_SPECS) newI18nByLang[spec.code] = {};

  for (const entry of Object.values(CURATED_ENTRIES)) {
    const [viT, viD] = entry.vi;
    for (const spec of LANG_SPECS) {
      const pair = entry[spec.code];
      if (!pair) continue;
      if (!exactByLang[spec.code][viT]) newI18nByLang[spec.code][viT] = pair[0];
      if (!exactByLang[spec.code][viD]) newI18nByLang[spec.code][viD] = pair[1];
    }
  }

  // Xây 6 tệp tips_{lang}.json (siêu nhẹ, định dạng mảng [title, desc] không lặp tên khóa!)
  const reports = [];
  const allLangs = [{ code: 'vi', slug: 'vi' }, ...LANG_SPECS];
  for (const spec of allLangs) {
    const byId = {};
    const byLabel = {};
    const dict = spec.code === 'vi' ? null : exactByLang[spec.code];

    const trQuick = (s) => {
      if (!dict) return s;
      return dict[s] || newI18nByLang[spec.code]?.[s] || s;
    };

    // Curated entries (100% dịch chuẩn 6 ngôn ngữ)
    for (const [k, obj] of Object.entries(CURATED_ENTRIES)) {
      const pair = obj[spec.code] || obj.vi;
      byId[k] = [pair[0], pair[1]];
      byLabel[pair[0]] = [pair[0], pair[1]];
    }

    // Auto-extracted entries across 56 modules
    for (const [k, [vt, vd]] of Object.entries(autoById)) {
      if (byId[k]) continue;
      byId[k] = [trQuick(vt), trQuick(vd)];
    }
    for (const [vl, [vt, vd]] of Object.entries(autoByLabel)) {
      const tl = trQuick(vl);
      if (byLabel[tl]) continue;
      byLabel[tl] = [trQuick(vt), trQuick(vd)];
    }

    const payload = { v: 226, lang: spec.code, byId, byLabel };
    const jsonStr = JSON.stringify(payload);
    const outPath = path.join(OUT_DIR, `tips_${spec.slug}.json`);
    fs.writeFileSync(outPath, jsonStr, 'utf8');
    const gzBytes = zlib.gzipSync(Buffer.from(jsonStr, 'utf8'), { level: 9 }).length;
    reports.push({
      lang: spec.code,
      file: `tips_${spec.slug}.json`,
      idCount: Object.keys(byId).length,
      labelCount: Object.keys(byLabel).length,
      rawKB: (Buffer.byteLength(jsonStr, 'utf8') / 1024).toFixed(1),
      gzipKB: (gzBytes / 1024).toFixed(2),
      under25KB: gzBytes <= 25 * 1024,
    });
  }

  // Bổ sung đối xứng mọi khóa CURATED mới vào 5 tệp i18n_lang_*.js
  let addedToI18n = 0;
  for (const spec of LANG_SPECS) {
    const additions = newI18nByLang[spec.code];
    const keys = Object.keys(additions);
    if (!keys.length) continue;
    const filePath = path.join(ROOT, spec.file);
    let txt = fs.readFileSync(filePath, 'utf8');
    const anchor = /(\n  const promptExact = Object\.freeze\(\{)/;
    const closeExactRe = /(\n  \}\);\s*\r?\n\s*const promptExact = Object\.freeze\(\{)/;
    if (!closeExactRe.test(txt)) {
      throw new Error(`Could not locate exact closing brace in ${spec.file}`);
    }
    const blockLines = [];
    for (const k of keys) {
      const kLit = JSON.stringify(k);
      if (txt.includes(`${kLit}:`)) continue;
      blockLines.push(`    ${kLit}: ${JSON.stringify(additions[k])},`);
      if (spec.code === 'en') addedToI18n += 1;
    }
    if (blockLines.length) {
      txt = txt.replace(closeExactRe, `\n${blockLines.join('\n')}$1`);
      fs.writeFileSync(filePath, txt, 'utf8');
    }
  }

  console.log(`\n💡 [build-tooltip-catalog] Scanned ${scannedFiles} files across 56 modules | Added ${addedToI18n} new 5-lang i18n tooltip keys:`);
  for (const r of reports) {
    console.log(`  • ${r.lang.padEnd(5)} | ${r.file.padEnd(15)} | byId=${r.idCount} | byLabel=${r.labelCount} | raw=${r.rawKB} KB | gzip=${r.gzipKB} KB ${r.under25KB ? '✅ (<=25KB)' : '❌ OVER'}`);
    if (!r.under25KB) process.exitCode = 1;
  }
}

buildAll6LangCatalogs();
