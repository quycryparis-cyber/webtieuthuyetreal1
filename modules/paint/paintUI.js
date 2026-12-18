/**
 * ============================================================================
 * 🎨 MOD 56 — PAINT STUDIO: GIAO DIỆN ĐA NỀN TẢNG DESKTOP + MOBILE (v223)
 * (modules/paint/paintUI.js)
 * ============================================================================
 * - Chế độ Desktop Studio (>= 900px): Thanh trên 48px, Cột trái 56px, Cột phải 264px
 * - Chế độ Mobile Touch (< 900px): Thanh trên siêu gọn 44px, Thanh kéo cạnh trái
 *   (Cỡ nét / Độ đậm / Hút màu kiểu Procreate), Thanh đáy 52px + Bottom-Sheet trượt lên
 * - Nút `✕ Đóng` cố định góc phải trên (>= 44×44px, z-index cao nhất modal)
 * - 100% văn phong phổ thông cấp 3, không tràn viền, không bẹp chữ dọc!
 * ============================================================================
 */
(function initBiPaintUI(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  const Paint = (NS.paintModules = NS.paintModules || {});

  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const TOOL_ITEMS = [
    { id: 'brush', icon: '', label: 'Cọ vẽ', key: 'B', desc: 'Vẽ nét tự do bằng 8 đầu cọ (bút bi, bút máy, chì than, màu nước, bình xịt...)' },
    { id: 'pencil', icon: '', label: 'Bút chì', key: '', desc: 'Phác thảo nét mảnh sắc cạnh như bút chì thật trên giấy' },
    { id: 'eraser', icon: '', label: 'Tẩy', key: 'E', desc: 'Xóa sạch nét vẽ trên lớp hiện tại, hỗ trợ tẩy mềm hoặc tẩy viền cứng' },
    { id: 'fill', icon: '', label: 'Đổ màu', key: 'G', desc: 'Tô kín vùng cùng màu, chỉnh độ loang màu và giãn mép chống viền trắng' },
    { id: 'eyedropper', icon: '', label: 'Hút màu', key: 'I', desc: 'Chạm vào bất kỳ điểm nào trên tranh để lấy đúng mã màu tại đó' },
    { id: 'shape', icon: '', label: 'Hình khối', key: '', desc: 'Kéo vẽ nhanh đường thẳng, đường cong, hình tròn, mũi tên, ngôi sao, bong bóng thoại' },
    { id: 'text', icon: '', label: 'Chèn chữ', key: '', desc: 'Gõ chữ trực tiếp lên tranh, chỉnh cỡ chữ, đậm, nghiêng và viền nổi' },
    { id: 'select_rect', icon: '', label: 'Chọn vuông', key: '', desc: 'Khoanh chọn vùng hình chữ nhật để cắt, nhân bản, xoay hoặc xóa' },
    { id: 'select_lasso', icon: '', label: 'Chọn tự do', key: '', desc: 'Vẽ đường vòng tự do bao quanh chi tiết muốn tách hoặc sao chép' },
    { id: 'crop', icon: '', label: 'Cắt ảnh', key: '', desc: 'Kéo chọn khung hình mới để cắt gọn tranh hoặc xoay, lật toàn tranh' },
    { id: 'pan', icon: '', label: 'Di chuyển', key: 'Space', desc: 'Kéo trượt bàn vẽ đến vùng cần quan sát mà không làm lem nét vẽ' },
  ];

  const TOP_MENUS = Object.freeze({
    file: {
      id: 'file',
      icon: '',
      label: 'Tệp',
      tipTitle: 'Trình đơn Tệp',
      tipDesc: 'Tạo bản vẽ mới, mở kho tranh cũ, đổi tên, nhập ảnh hoặc xuất / gửi tranh',
      items: [
        { id: 'new', icon: '', label: 'Tạo bản vẽ mới', desc: 'Khởi tạo khung giấy trống với kích thước tùy chọn (A4, vuông, bìa truyện...)' },
        { id: 'gallery', icon: '', label: 'Mở kho tranh cũ', desc: 'Xem, mở lại hoặc xóa các bản vẽ đã lưu trên máy trong BiPaintVault' },
        { id: 'rename', icon: '', label: 'Đổi tên bản vẽ', desc: 'Đặt lại tiêu đề gọn gàng cho dự án tranh đang vẽ' },
        { id: 'import', icon: '', label: 'Nhập ảnh từ máy', desc: 'Chèn ảnh JPG/PNG từ thiết bị vào tranh dưới dạng khung biến đổi nổi' },
        { id: 'export', icon: '', label: 'Xuất ảnh / Gửi sang Mod 54 & Minh họa', desc: 'Tải PNG/JPG/.bipaint hoặc gửi thẳng sang ĐăngLườiChépTay & Minh họa truyện' },
      ],
    },
    edit: {
      id: 'edit',
      icon: '',
      label: 'Sửa',
      tipTitle: 'Trình đơn Sửa',
      tipDesc: 'Dán ảnh, sao chép, cắt khung tranh, đổi kích thước và xoay / lật tranh',
      items: [
        { id: 'paste', icon: '', label: 'Dán ảnh từ bộ nhớ (Ctrl+V)', desc: 'Dán nhanh ảnh chụp màn hình hoặc ảnh đã sao chép vào khung vẽ' },
        { id: 'copy', icon: '', label: 'Sao chép vùng chọn / toàn tranh (Ctrl+C)', desc: 'Đưa vùng đang chọn hoặc toàn bộ tranh vào bảng nhớ để dán nơi khác' },
        { id: 'crop', icon: '', label: 'Cắt ảnh (Crop)', desc: 'Bật công cụ kéo khung cắt bỏ phần thừa quanh bức tranh' },
        { id: 'resize', icon: '', label: 'Đổi cỡ khung vẽ', desc: 'Thay đổi chiều rộng và chiều cao khung giấy tính theo pixel' },
        { id: 'flip_h', icon: '', label: 'Lật ngang toàn tranh', desc: 'Lật đối xứng trái–phải toàn bộ các lớp vẽ để soi cân đối' },
        { id: 'flip_v', icon: '', label: 'Lật dọc toàn tranh', desc: 'Lật đảo trên–dưới toàn bộ các lớp vẽ hiện có' },
        { id: 'rotate_cw', icon: '', label: 'Xoay tranh 90° phải', desc: 'Xoay toàn bộ khung vẽ cùng các lớp 90 độ theo chiều kim đồng hồ' },
        { id: 'rotate_ccw', icon: '', label: 'Xoay tranh 90° trái', desc: 'Xoay toàn bộ khung vẽ cùng các lớp 90 độ ngược chiều kim đồng hồ' },
      ],
    },
    tools: {
      id: 'tools',
      icon: '',
      label: 'Tiện ích',
      tipTitle: 'Trình đơn Tiện ích',
      tipDesc: 'Bật thước đối xứng, lưới bố cục, chỉnh màu bộ lọc, cửa sổ ảnh mẫu và phát lại vẽ',
      items: [
        { id: 'symmetry', icon: '', label: 'Thước đối xứng', desc: 'Vẽ 1 nét tự nhân đôi đối xứng dọc, ngang, tứ giác hoặc kính vạn hoa' },
        { id: 'grid', icon: '', label: 'Bật / Tắt lưới bố cục', desc: 'Hiện hoặc ẩn lưới ô kẻ giúp căn thẳng hàng và chia tỷ lệ khung hình' },
        { id: 'filters', icon: '', label: 'Chỉnh màu & Bộ lọc', desc: 'Chỉnh độ sáng, tương phản, bão hòa, đen trắng, đảo màu hoặc làm mờ mịn' },
        { id: 'reference', icon: '', label: 'Cửa sổ ảnh mẫu nổi', desc: 'Mở khung ảnh mẫu nổi góc màn hình để vừa nhìn theo vừa hút màu trực tiếp' },
        { id: 'timelapse', icon: '', label: 'Phát lại quá trình vẽ', desc: 'Xem tua nhanh từng bước vẽ từ nét đầu tiên đến lúc hoàn thiện' },
        { id: 'zoom_fit', icon: '', label: 'Thu phóng vừa màn hình (Ctrl+0)', desc: 'Đưa toàn bộ khung tranh về đúng giữa màn hình với tỷ lệ vừa mắt' },
      ],
    },
  });

  function buildMainStudioHtml(state) {
    const tr = Paint.i18n.tr;
    const zoomPct = Math.round((state.zoom || 1) * 100);
    return `
      <div id="m56-studio-shell" data-ui-density="compact-raw" class="w-full h-full flex flex-col bg-zinc-950 text-zinc-100 select-none overflow-hidden" style="padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);">
        <!-- THANH TRÊN CÙNG v226: 3 Trình đơn thả xuống (Tệp / Sửa / Tiện ích) + 4 nút cố định + Tên co giãn an toàn (0px đè/bóp nút kể cả 375px!) -->
        <header id="m56-topbar" data-ui-density="compact-raw" class="shrink-0 h-11 lg:h-12 px-1.5 sm:px-2.5 border-b border-zinc-800 bg-zinc-900/95 flex items-center justify-between gap-1 sm:gap-1.5 overflow-hidden">
          <!-- Cụm Trái: 3 Trình đơn thả xuống gọn đẹp -->
          <div class="flex items-center gap-1 shrink-0">
            ${['file', 'edit', 'tools'].map((k) => {
              const def = TOP_MENUS[k];
              return `
                <button
                  type="button"
                  id="m56-menu-${def.id}"
                  data-m56-menu="${def.id}"
                  data-at-id="m56-menu-${def.id}"
                  aria-haspopup="menu"
                  aria-expanded="false"
                  data-bi-tip-title="${esc(tr(def.tipTitle))}"
                  data-bi-tip-desc="${esc(tr(def.tipDesc))}"
                  class="px-2 sm:px-2.5 h-8 sm:h-9 rounded-lg sm:rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-100 text-[11px] sm:text-xs font-bold whitespace-nowrap inline-flex items-center gap-0.5 sm:gap-1 cursor-pointer transition shrink-0"
                ><span>${esc(tr(def.label))}</span><span class="hidden sm:inline text-[9px] opacity-75">▾</span></button>
              `;
            }).join('')}
          </div>

          <!-- Cụm Giữa: 2 Nút dùng liên tục (Hoàn tác / Làm lại) + Tên bản vẽ co giãn an toàn -->
          <div class="flex items-center justify-center gap-1 min-w-0 flex-1 px-0.5">
            <button type="button" id="m56-btn-undo" data-at-id="m56-btn-undo" data-bi-tip-title="${esc(tr('Hoàn tác (Ctrl+Z)'))}" data-bi-tip-desc="${esc(tr('Quay lại 1 bước vẽ trước đó nếu lỡ vẽ nhầm nét'))}" class="w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-lg sm:rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-sm font-bold inline-flex items-center justify-center cursor-pointer">↶</button>
            <button type="button" id="m56-btn-redo" data-at-id="m56-btn-redo" data-bi-tip-title="${esc(tr('Làm lại (Ctrl+Y)'))}" data-bi-tip-desc="${esc(tr('Khôi phục lại bước vẽ vừa hoàn tác ngay trước đó'))}" class="w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-lg sm:rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-sm font-bold inline-flex items-center justify-center cursor-pointer">↷</button>
            <input
              id="m56-project-title"
              type="text"
              value="${esc(state.projectTitle)}"
              data-bi-tip-title="${esc(tr('Tên bản vẽ'))}"
              data-bi-tip-desc="${esc(tr('Bấm vào để đổi tên dự án tranh đang vẽ và tự động lưu vào kho tranh'))}"
              style="flex: 1 1 80px; min-width: 0; max-width: 180px;"
              class="hidden sm:block px-2.5 h-9 rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-bold text-amber-200 outline-none focus:border-amber-400 overflow-hidden text-ellipsis whitespace-nowrap"
            />
            <button type="button" id="m56-btn-zoom-fit" data-at-id="m56-btn-zoom-fit" data-bi-tip-title="${esc(tr('Thu phóng vừa màn hình'))}" data-bi-tip-desc="${esc(tr('Hiển thị tỷ lệ phóng đại hiện tại — bấm để đưa tranh về vừa khung hình (Ctrl+0)'))}" class="hidden md:inline-flex px-2 h-9 shrink-0 rounded-xl bg-zinc-950 border border-zinc-700 text-xs font-mono text-cyan-300 items-center justify-center whitespace-nowrap cursor-pointer"><span id="m56-zoom-label">${zoomPct}%</span></button>
          </div>

          <!-- Cụm Phải: Lưu & Đóng cố định bất khả xâm phạm -->
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" id="m56-btn-save" data-at-id="m56-btn-save" data-bi-tip-title="${esc(tr('Lưu dự án tranh'))}" data-bi-tip-desc="${esc(tr('Lưu toàn bộ lớp vẽ và màu sắc hiện tại an toàn vào bộ nhớ máy (Ctrl+S)'))}" class="px-2.5 h-8 sm:h-9 rounded-lg sm:rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap inline-flex items-center justify-center cursor-pointer shrink-0"><span>${esc(tr('Lưu'))}</span></button>
            <button type="button" id="m56-btn-close" data-at-id="m56-btn-close" aria-label="${esc(tr('Đóng'))}" data-bi-tip-title="${esc(tr('Đóng Xưởng Vẽ Paint'))}" data-bi-tip-desc="${esc(tr('Tự động lưu bản vẽ rồi đóng cửa sổ Paint và giải phóng RAM'))}" style="z-index:var(--z-modal-close-btn,2147483600)" class="min-w-[36px] sm:min-w-[44px] h-8 sm:h-9 px-2 sm:px-3 rounded-lg sm:rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold whitespace-nowrap inline-flex items-center justify-center gap-1 cursor-pointer shadow-lg shrink-0">✕ <span class="hidden sm:inline">${esc(tr('Đóng'))}</span></button>
          </div>
        </header>

        <!-- THÂN CHÍNH: DESKTOP 3 CỘT / MOBILE FULL CANVAS + THANH KÉO TRÁI -->
        <div class="flex-1 min-h-0 flex relative overflow-hidden">
          <!-- Cột trái Desktop (72px): Bộ công cụ MS Paint & Premium (nhãn chữ rõ nét, 0 emoji) -->
          <aside data-ui-density="compact-raw" class="hidden lg:flex w-[72px] shrink-0 flex-col items-center py-2 px-1 gap-1 border-r border-zinc-800 bg-zinc-900/90 overflow-y-auto">
            ${TOOL_ITEMS.map((t) => `
              <button
                type="button"
                data-m56-tool="${t.id}"
                data-bi-tip-title="${esc(tr(t.label))}${t.key ? ` (${t.key})` : ''}"
                data-bi-tip-desc="${esc(tr(t.desc))}"
                class="m56-tool-btn w-full min-h-[34px] px-1 py-1 rounded-xl border text-[10.5px] font-bold leading-tight text-center flex items-center justify-center transition cursor-pointer ${state.tool === t.id ? 'border-cyan-400 bg-cyan-500/25 text-white shadow' : 'border-transparent bg-zinc-800/60 hover:bg-zinc-700 text-zinc-200'}"
              >${esc(tr(t.label))}</button>
            `).join('')}
            <div class="mt-auto pt-2 flex flex-col items-center gap-1.5 border-t border-zinc-800 w-12">
              <button type="button" id="m56-btn-swap-colors-rail" data-bi-tip-title="${esc(tr('Đổi Màu chính / Màu phụ (X)'))}" data-bi-tip-desc="${esc(tr('Hoán đổi nhanh giữa màu đang vẽ (trên) và màu nền phụ (dưới)'))}" class="relative w-9 h-9 cursor-pointer">
                <span id="m56-swatch-secondary" class="absolute right-0.5 bottom-0.5 w-5 h-5 rounded-md border border-zinc-400 shadow" style="background:${state.secondaryColor}"></span>
                <span id="m56-swatch-primary" class="absolute left-0.5 top-0.5 w-6 h-6 rounded-md border-2 border-white shadow" style="background:${state.primaryColor}"></span>
              </button>
            </div>
          </aside>

          <!-- Khu vực bàn vẽ trung tâm (60fps Viewport + Overlay + Khung nổi thao tác) -->
          <main id="m56-viewport" data-ui-density="compact-raw" class="flex-1 min-w-0 min-h-0 relative bg-[#11131a] overflow-hidden">
            <canvas id="m56-display-canvas" class="absolute inset-0 w-full h-full block"></canvas>
            <canvas id="m56-overlay-canvas" class="absolute inset-0 w-full h-full block pointer-events-none"></canvas>

            <!-- Thanh kéo nổi cạnh trái cho Mobile (Procreate-style: Cỡ nét + Độ đậm + Hút màu) -->
            <div id="m56-mobile-left-sliders" class="lg:hidden absolute left-1.5 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-2 p-1.5 rounded-2xl bg-zinc-950/85 border border-zinc-700/70 backdrop-blur-sm">
              <div class="text-[9px] font-mono text-cyan-300" id="m56-mob-size-lbl">${state.brushSize}</div>
              <input id="m56-mob-size-rng" type="range" min="1" max="150" value="${state.brushSize}" class="accent-cyan-400 cursor-pointer" style="writing-mode:vertical-lr;direction:rtl;height:78px;width:22px;" title="${esc(tr('Cỡ nét'))}" />
              <button type="button" id="m56-mob-eyedrop-btn" data-bi-tip-title="${esc(tr('Hút màu'))}" data-bi-tip-desc="${esc(tr('Chạm điểm bất kỳ trên tranh để lấy đúng mã màu tại đó'))}" class="w-8 h-8 rounded-full border border-zinc-600 bg-zinc-900 flex items-center justify-center text-[10px] font-bold text-cyan-200 cursor-pointer">${esc(tr('Hút'))}</button>
              <input id="m56-mob-op-rng" type="range" min="5" max="100" value="${Math.round(state.brushOpacity * 100)}" class="accent-emerald-400 cursor-pointer" style="writing-mode:vertical-lr;direction:rtl;height:78px;width:22px;" title="${esc(tr('Độ đậm nhạt'))}" />
              <div class="text-[9px] font-mono text-emerald-300" id="m56-mob-op-lbl">${Math.round(state.brushOpacity * 100)}%</div>
            </div>

            <!-- Thanh thao tác nổi khi Dán ảnh / Biến đổi vùng chọn -->
            <div id="m56-floating-bar" class="hidden absolute top-2 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-2xl border border-emerald-400/70 bg-zinc-950/95 shadow-2xl max-w-[94%]">
              <button type="button" id="m56-fl-orig" data-bi-tip-title="100%" data-bi-tip-desc="${esc(tr('Đặt ảnh dán về đúng kích thước gốc ban đầu'))}" class="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-bold whitespace-nowrap cursor-pointer">100%</button>
              <button type="button" id="m56-fl-fliph" data-bi-tip-title="${esc(tr('Lật ngang'))}" data-bi-tip-desc="${esc(tr('Lật ngược ảnh nổi theo chiều trái–phải'))}" class="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-bold whitespace-nowrap cursor-pointer">${esc(tr('Lật ngang'))}</button>
              <button type="button" id="m56-fl-flipv" data-bi-tip-title="${esc(tr('Lật dọc'))}" data-bi-tip-desc="${esc(tr('Lật ngược ảnh nổi theo chiều trên–dưới'))}" class="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-bold whitespace-nowrap cursor-pointer">${esc(tr('Lật dọc'))}</button>
              <button type="button" id="m56-fl-rot" data-bi-tip-title="${esc(tr('Xoay 90°'))}" data-bi-tip-desc="${esc(tr('Xoay khung ảnh nổi thêm 90 độ theo chiều kim đồng hồ'))}" class="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-bold whitespace-nowrap cursor-pointer">⟳ 90°</button>
              <button type="button" id="m56-fl-commit-cur" data-bi-tip-title="${esc(tr('Dán vào lớp này'))}" data-bi-tip-desc="${esc(tr('Chốt gộp khung ảnh nổi trực tiếp vào lớp vẽ đang chọn'))}" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer">${esc(tr('Dán vào lớp này'))}</button>
              <button type="button" id="m56-fl-commit-new" data-bi-tip-title="${esc(tr('Tạo lớp mới'))}" data-bi-tip-desc="${esc(tr('Chốt khung ảnh nổi thành một lớp vẽ riêng để dễ chỉnh sửa sau'))}" class="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer">+ ${esc(tr('Tạo lớp mới'))}</button>
              <button type="button" id="m56-fl-cancel" data-bi-tip-title="${esc(tr('Hủy dán'))}" data-bi-tip-desc="${esc(tr('Bỏ khung ảnh đang dán và quay lại tranh trước đó'))}" class="px-2 py-1 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer">✕</button>
            </div>

            <!-- Thanh thao tác nhanh khi có Vùng chọn (Selection / Lasso) -->
            <div id="m56-selection-bar" class="hidden absolute top-2 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-2xl border border-sky-400/70 bg-zinc-950/95 shadow-2xl max-w-[94%]">
              <button type="button" id="m56-sel-move" data-bi-tip-title="${esc(tr('Cắt & Di chuyển'))}" data-bi-tip-desc="${esc(tr('Tách vùng đang chọn ra để kéo sang vị trí khác hoặc xoay lật'))}" class="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer">${esc(tr('Cắt & Di chuyển'))}</button>
              <button type="button" id="m56-sel-dup" data-bi-tip-title="${esc(tr('Nhân bản vùng'))}" data-bi-tip-desc="${esc(tr('Tạo bản sao của vùng đang chọn để đặt thêm vào vị trí mới'))}" class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer">${esc(tr('Nhân bản vùng'))}</button>
              <button type="button" id="m56-sel-copy" data-bi-tip-title="${esc(tr('Sao chép'))}" data-bi-tip-desc="${esc(tr('Sao chép vùng đang chọn vào bộ nhớ tạm của thiết bị'))}" class="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-bold whitespace-nowrap cursor-pointer">${esc(tr('Sao chép'))}</button>
              <button type="button" id="m56-sel-clear" data-bi-tip-title="${esc(tr('Xóa vùng'))}" data-bi-tip-desc="${esc(tr('Xóa sạch nội dung bên trong vùng đang khoanh chọn'))}" class="px-2 py-1 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer">${esc(tr('Xóa vùng'))}</button>
              <button type="button" id="m56-sel-cancel" data-bi-tip-title="${esc(tr('Bỏ chọn'))}" data-bi-tip-desc="${esc(tr('Tắt khung khoanh chọn hiện tại mà không thay đổi nét vẽ'))}" class="px-2 py-1 rounded-lg bg-zinc-800 text-[11px] font-bold whitespace-nowrap cursor-pointer">✕</button>
            </div>

            <!-- Thanh xác nhận Cắt ảnh Crop -->
            <div id="m56-crop-bar" class="hidden absolute top-2 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-3 py-1.5 rounded-2xl border border-amber-400/70 bg-zinc-950/95 shadow-2xl">
              <button type="button" id="m56-crop-apply" data-bi-tip-title="${esc(tr('Cắt theo khung này'))}" data-bi-tip-desc="${esc(tr('Giữ lại đúng phần tranh trong khung sáng và cắt bỏ toàn bộ viền ngoài'))}" class="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold whitespace-nowrap cursor-pointer">${esc(tr('Cắt theo khung này'))}</button>
              <button type="button" id="m56-crop-cancel" data-bi-tip-title="${esc(tr('Hủy cắt'))}" data-bi-tip-desc="${esc(tr('Bỏ khung cắt hiện tại và giữ nguyên kích thước tranh'))}" class="px-2.5 py-1 rounded-lg bg-zinc-800 text-xs font-bold whitespace-nowrap cursor-pointer">✕ ${esc(tr('Hủy'))}</button>
            </div>

            <!-- Cửa sổ Ảnh Tham Chiếu Nổi (Reference Window + Hút màu trực tiếp!) -->
            <div id="m56-ref-window" style="z-index:var(--z-studio-float,2147483200)" class="hidden absolute right-3 bottom-3 w-52 sm:w-64 rounded-2xl border border-amber-400/60 bg-zinc-950/95 shadow-2xl overflow-hidden">
              <div id="m56-ref-header" class="px-2.5 py-1.5 bg-zinc-900 border-b border-zinc-800 flex items-center justify-between gap-1 cursor-move">
                <span class="text-[11px] font-bold text-amber-300 truncate">${esc(tr('Ảnh mẫu (Chạm để hút màu)'))}</span>
                <div class="flex items-center gap-1 shrink-0">
                  <label data-bi-tip-title="${esc(tr('Chọn ảnh mẫu'))}" data-bi-tip-desc="${esc(tr('Mở ảnh từ máy vào cửa sổ mẫu để nhìn theo hoặc chấm hút màu'))}" class="px-2 py-0.5 rounded bg-sky-700 hover:bg-sky-600 text-[10px] font-bold text-white cursor-pointer">${esc(tr('Chọn ảnh'))}<input id="m56-ref-file" type="file" accept="image/*" class="hidden" /></label>
                  <button type="button" id="m56-ref-close" data-bi-tip-title="${esc(tr('Đóng ảnh mẫu'))}" data-bi-tip-desc="${esc(tr('Ẩn cửa sổ ảnh tham chiếu khỏi vùng bàn vẽ'))}" class="px-1.5 py-0.5 rounded bg-zinc-800 text-[10px] font-bold cursor-pointer">✕</button>
                </div>
              </div>
              <div class="p-1.5 bg-zinc-950 flex items-center justify-center min-h-[120px] max-h-[220px] overflow-hidden">
                <canvas id="m56-ref-canvas" class="max-w-full max-h-[205px] rounded-lg cursor-crosshair hidden"></canvas>
                <div id="m56-ref-empty" class="text-[11px] text-zinc-400 text-center py-4 px-2">${esc(tr('Bấm Chọn ảnh để mở ảnh mẫu đồ nét hoặc hút màu trực tiếp'))}</div>
              </div>
            </div>

            <!-- Thông báo nhẹ góc dưới trái trong bàn vẽ -->
            <div id="m56-toast" class="hidden pointer-events-none absolute bottom-3 left-3 z-30 px-3 py-1.5 rounded-xl border border-emerald-400/60 bg-zinc-950/95 text-emerald-200 text-xs font-bold shadow-xl"></div>
          </main>

          <!-- Cột phải Desktop (268px): Màu sắc + Tùy chỉnh công cụ + Nhiều Lớp -->
          <aside data-ui-density="compact-raw" class="hidden lg:flex w-[268px] shrink-0 flex-col border-l border-zinc-800 bg-zinc-900/95 overflow-y-auto p-2.5 space-y-3 text-xs">
            <div id="m56-desk-color-panel"></div>
            <div id="m56-desk-tool-panel"></div>
            <div id="m56-desk-layers-panel"></div>
          </aside>
        </div>

        <!-- THANH CÔNG CỤ ĐÁY CHO MOBILE (< 900px, cao 52px) + BOTTOM-SHEET -->
        <nav data-ui-density="compact-raw" class="lg:hidden shrink-0 h-[52px] px-1.5 border-t border-zinc-800 bg-zinc-900/98 flex items-center justify-around gap-1">
          <button type="button" data-m56-sheet="brushes" data-bi-tip-title="${esc(tr('Cọ vẽ & Tẩy'))}" data-bi-tip-desc="${esc(tr('Chọn đầu cọ vẽ, bút chì hoặc tẩy và chỉnh cỡ nét, chống run tay'))}" class="flex-1 h-10 rounded-xl bg-zinc-800/80 text-[11px] font-bold flex items-center justify-center leading-tight whitespace-nowrap cursor-pointer"><span>${esc(tr('Cọ/Tẩy'))}</span></button>
          <button type="button" data-m56-sheet="tools" data-bi-tip-title="${esc(tr('Bộ công cụ vẽ'))}" data-bi-tip-desc="${esc(tr('Chọn xô đổ màu, hình khối, chèn chữ, chọn vùng hoặc cắt ảnh'))}" class="flex-1 h-10 rounded-xl bg-zinc-800/80 text-[11px] font-bold flex items-center justify-center leading-tight whitespace-nowrap cursor-pointer"><span>${esc(tr('Công cụ'))}</span></button>
          <button type="button" data-m56-sheet="colors" data-bi-tip-title="${esc(tr('Bảng màu'))}" data-bi-tip-desc="${esc(tr('Chọn màu chính, màu phụ từ bảng màu chuẩn hoặc màu vừa dùng'))}" class="flex-1 h-10 rounded-xl bg-zinc-800/80 text-[11px] font-bold flex items-center justify-center gap-1 leading-tight whitespace-nowrap cursor-pointer"><span id="m56-mob-color-dot" class="w-3.5 h-3.5 rounded-full border border-white inline-block shrink-0" style="background:${state.primaryColor}"></span><span>${esc(tr('Màu'))}</span></button>
          <button type="button" data-m56-sheet="layers" data-bi-tip-title="${esc(tr('Các lớp vẽ'))}" data-bi-tip-desc="${esc(tr('Thêm, ẩn, đổi thứ tự hoặc gộp nhiều lớp vẽ chồng lên nhau'))}" class="flex-1 h-10 rounded-xl bg-zinc-800/80 text-[11px] font-bold flex items-center justify-center leading-tight whitespace-nowrap cursor-pointer"><span>${esc(tr('Lớp'))}</span></button>
          <button type="button" data-m56-sheet="more" data-bi-tip-title="${esc(tr('Tính năng mở rộng'))}" data-bi-tip-desc="${esc(tr('Mở nhanh đối xứng, lưới kẻ, chỉnh màu, ảnh mẫu và phát lại vẽ'))}" class="flex-1 h-10 rounded-xl bg-zinc-800/80 text-[11px] font-bold flex items-center justify-center leading-tight whitespace-nowrap cursor-pointer"><span>${esc(tr('Thêm'))}</span></button>
        </nav>

        <!-- Mobile Bottom-Sheet (tối đa 52% chiều cao, chạm ra ngoài tự đóng) -->
        <div id="m56-mobile-sheet-backdrop" style="z-index:var(--z-dropdown-portal,2147483300)" class="hidden lg:hidden fixed inset-0 bg-black/50 flex items-end">
          <div id="m56-mobile-sheet-card" class="w-full max-h-[52dvh] rounded-t-3xl border-t border-cyan-500/50 bg-zinc-900 p-3.5 overflow-y-auto space-y-3 shadow-2xl">
            <div class="flex items-center justify-between gap-2 pb-1.5 border-b border-zinc-800">
              <span id="m56-sheet-title" class="text-xs font-bold text-cyan-300"></span>
              <button type="button" id="m56-sheet-close" class="px-3 py-1 rounded-xl bg-zinc-800 text-xs font-bold cursor-pointer">✕ ${esc(tr('Đóng'))}</button>
            </div>
            <div id="m56-sheet-body" class="text-xs space-y-3"></div>
          </div>
        </div>

        <!-- Portal Trình đơn thả xuống (Desktop Collision-Aware / Mobile <=480px Bottom Action Sheet) -->
        <div id="m56-dropdown-portal-backdrop" data-noir-skip-stack="true" style="z-index:var(--z-dropdown-portal,2147483300)" class="hidden fixed inset-0 bg-black/35 sm:bg-transparent">
          <div id="m56-dropdown-portal" data-ui-density="compact-raw" role="menu" class="fixed rounded-2xl border border-cyan-500/45 bg-zinc-900/98 backdrop-blur-xl text-zinc-100 shadow-2xl p-1.5 overflow-y-auto"></div>
        </div>

        <!-- Container cho hộp thoại con (Kho tranh, Tạo mới, Chỉnh màu, Xuất/Gửi, Chèn chữ, Phát lại) -->
        <div id="m56-submodal-host"></div>
      </div>
    `;
  }

  function renderColorPanelHtml(state) {
    const tr = Paint.i18n.tr;
    return `
      <div class="p-2.5 rounded-xl border border-zinc-800 bg-zinc-950/80 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="font-bold text-cyan-300">${esc(tr('Bảng màu'))}</span>
          <div class="flex items-center gap-1.5">
            <input type="color" id="m56-inp-primary-color" value="${state.primaryColor}" class="w-7 h-7 rounded cursor-pointer border border-white/80 bg-transparent" title="${esc(tr('Màu chính'))}" />
            <input type="color" id="m56-inp-secondary-color" value="${state.secondaryColor}" class="w-6 h-6 rounded cursor-pointer border border-zinc-500 bg-transparent" title="${esc(tr('Màu phụ'))}" />
            <button type="button" id="m56-btn-swap-colors" class="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] font-bold cursor-pointer" title="${esc(tr('Đổi màu (X)'))}">⇄</button>
          </div>
        </div>
        <div class="grid grid-cols-7 gap-1">
          ${Paint.stateUtils.MS_PAINT_PALETTE.map((hex) => `
            <button type="button" data-m56-pick-color="${hex}" class="h-5 rounded border cursor-pointer ${state.primaryColor.toLowerCase() === hex.toLowerCase() ? 'border-white ring-1 ring-cyan-400' : 'border-zinc-700'}" style="background:${hex}" title="${hex}"></button>
          `).join('')}
        </div>
        <div class="space-y-1">
          <div class="text-[10px] text-zinc-400 font-bold">${esc(tr('Màu vừa dùng:'))}</div>
          <div class="flex flex-wrap gap-1">
            ${state.recentColors.slice(0, 12).map((hex) => `
              <button type="button" data-m56-pick-color="${hex}" class="w-5 h-5 rounded-full border border-zinc-600 cursor-pointer" style="background:${hex}" title="${hex}"></button>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderToolSettingsHtml(state) {
    const tr = Paint.i18n.tr;
    let extra = '';
    if (state.tool === 'brush' || state.tool === 'pencil' || state.tool === 'eraser') {
      extra = `
        ${state.tool === 'brush' ? `
          <div class="grid grid-cols-2 gap-1">
            ${Paint.i18n.BRUSH_PRESETS.map((b) => `
              <button type="button" data-m56-brush="${b.id}" class="px-2 py-1.5 rounded-lg border text-left text-[11px] font-bold truncate cursor-pointer ${state.brushType === b.id ? 'border-cyan-400 bg-cyan-500/20 text-white' : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'}">${esc(tr(b.label))}</button>
            `).join('')}
          </div>
        ` : ''}
        <label class="block space-y-0.5"><div class="flex justify-between"><span>${esc(tr('Cỡ nét'))}</span><b class="text-cyan-300" id="m56-lbl-size">${state.brushSize}px</b></div><input id="m56-rng-size" type="range" min="1" max="180" value="${state.brushSize}" class="w-full accent-cyan-400" /></label>
        <label class="block space-y-0.5"><div class="flex justify-between"><span>${esc(tr('Độ đậm nhạt'))}</span><b class="text-emerald-300" id="m56-lbl-op">${Math.round(state.brushOpacity * 100)}%</b></div><input id="m56-rng-op" type="range" min="5" max="100" value="${Math.round(state.brushOpacity * 100)}" class="w-full accent-emerald-400" /></label>
        <label class="block space-y-0.5"><div class="flex justify-between"><span>${esc(tr('Chống run tay'))}</span><b class="text-amber-300" id="m56-lbl-stab">${state.stabilizer}%</b></div><input id="m56-rng-stab" type="range" min="0" max="100" value="${state.stabilizer}" class="w-full accent-amber-400" /></label>
        ${state.tool === 'eraser'
          ? `<label class="inline-flex items-center gap-1.5 cursor-pointer text-[11px]"><input id="m56-chk-eraser-hard" type="checkbox" ${state.eraserHard ? 'checked' : ''} class="accent-cyan-400" /><span>${esc(tr('Tẩy viền sắc cứng'))}</span></label>`
          : `<label class="inline-flex items-center gap-1.5 cursor-pointer text-[11px]"><input id="m56-chk-quickshape" type="checkbox" ${state.quickShapeEnabled ? 'checked' : ''} class="accent-amber-400" /><span>${esc(tr('Giữ yên đầu bút để tự nắn hình'))}</span></label>`}
      `;
    } else if (state.tool === 'fill') {
      extra = `
        <label class="block space-y-0.5"><div class="flex justify-between"><span>${esc(tr('Độ loang màu'))}</span><b class="text-cyan-300" id="m56-lbl-tol">${state.fillTolerance}</b></div><input id="m56-rng-tol" type="range" min="0" max="100" value="${state.fillTolerance}" class="w-full accent-cyan-400" /></label>
        <label class="block space-y-0.5"><div class="flex justify-between"><span>${esc(tr('Giãn mép chống viền trắng'))}</span><b class="text-emerald-300" id="m56-lbl-exp">+${state.fillExpand}px</b></div><input id="m56-rng-exp" type="range" min="0" max="2" step="1" value="${state.fillExpand}" class="w-full accent-emerald-400" /></label>
        <label class="inline-flex items-center gap-1.5 cursor-pointer text-[11px]"><input id="m56-chk-fill-ref" type="checkbox" ${state.fillUseReference ? 'checked' : ''} class="accent-amber-400" /><span>${esc(tr('Tô theo Lớp nét chuẩn (nếu có)'))}</span></label>
        <label class="inline-flex items-center gap-1.5 cursor-pointer text-[11px]"><input id="m56-chk-fill-all" type="checkbox" ${state.fillSampleAll ? 'checked' : ''} class="accent-cyan-400" /><span>${esc(tr('Nhận biên từ tất cả các lớp'))}</span></label>
      `;
    } else if (state.tool === 'shape') {
      extra = `
        <div class="grid grid-cols-4 gap-1">
          ${Paint.i18n.SHAPE_LIST.map((sh) => `
            <button type="button" data-m56-shape="${sh.id}" class="py-1.5 rounded-lg border text-sm font-bold cursor-pointer ${state.shapeType === sh.id ? 'border-amber-400 bg-amber-500/20 text-white' : 'border-zinc-800 bg-zinc-900 text-zinc-300'}" title="${esc(tr(sh.label))}">${sh.icon}</button>
          `).join('')}
        </div>
        <div class="flex gap-1">
          ${[['stroke', 'Chỉ viền'], ['fill', 'Chỉ tô'], ['both', 'Cả hai']].map(([id, lb]) => `
            <button type="button" data-m56-shape-mode="${id}" class="flex-1 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${state.shapeMode === id ? 'border-cyan-400 bg-cyan-500/25 text-white' : 'border-zinc-800 bg-zinc-900 text-zinc-400'}">${esc(tr(lb))}</button>
          `).join('')}
        </div>
        <label class="block space-y-0.5"><div class="flex justify-between"><span>${esc(tr('Độ dày viền'))}</span><b id="m56-lbl-size">${state.brushSize}px</b></div><input id="m56-rng-size" type="range" min="1" max="60" value="${state.brushSize}" class="w-full accent-cyan-400" /></label>
        <div class="flex flex-wrap gap-3 text-[11px]">
          <label class="inline-flex items-center gap-1 cursor-pointer"><input id="m56-chk-shape-dash" type="checkbox" ${state.shapeDashed ? 'checked' : ''} class="accent-cyan-400" /><span>${esc(tr('Nét đứt'))}</span></label>
          <label class="inline-flex items-center gap-1 cursor-pointer"><input id="m56-chk-shape-ratio" type="checkbox" ${state.shapeLockRatio ? 'checked' : ''} class="accent-amber-400" /><span>${esc(tr('Khóa vuông/tròn đều'))}</span></label>
        </div>
      `;
    } else if (state.tool === 'text') {
      extra = `
        <div class="text-[11px] text-amber-200">${esc(tr('Chạm lên vị trí bất kỳ trên tranh để gõ chữ!'))}</div>
        <label class="block space-y-0.5"><div class="flex justify-between"><span>${esc(tr('Cỡ chữ'))}</span><b id="m56-lbl-txtsz">${state.textSize}px</b></div><input id="m56-rng-txtsz" type="range" min="14" max="140" value="${state.textSize}" class="w-full accent-amber-400" /></label>
        <div class="flex flex-wrap gap-1.5">
          <label class="inline-flex items-center gap-1 text-[11px] cursor-pointer"><input id="m56-chk-txt-bold" type="checkbox" ${state.textBold ? 'checked' : ''} /><b>${esc(tr('Đậm'))}</b></label>
          <label class="inline-flex items-center gap-1 text-[11px] cursor-pointer"><input id="m56-chk-txt-italic" type="checkbox" ${state.textItalic ? 'checked' : ''} /><i>${esc(tr('Nghiêng'))}</i></label>
          <label class="inline-flex items-center gap-1 text-[11px] cursor-pointer"><input id="m56-chk-txt-outline" type="checkbox" ${state.textOutline ? 'checked' : ''} /><span>${esc(tr('Viền chữ nổi'))}</span></label>
        </div>
      `;
    } else if (state.tool === 'select_rect' || state.tool === 'select_lasso') {
      extra = `
        <div class="text-[11px] text-sky-200">${esc(tr('Kéo quanh vùng cần chọn để cắt, nhân bản, xoay hoặc sao chép!'))}</div>
        <label class="inline-flex items-center gap-1.5 text-[11px] cursor-pointer"><input id="m56-chk-sel-trans" type="checkbox" ${state.selectTransparentBg ? 'checked' : ''} class="accent-sky-400" /><span>${esc(tr('Bỏ qua màu nền phụ khi cắt'))}</span></label>
      `;
    } else if (state.tool === 'crop') {
      extra = `
        <div class="text-[11px] text-amber-200">${esc(tr('Kéo khung cắt trên tranh hoặc thao tác nhanh toàn tranh:'))}</div>
        <div class="grid grid-cols-2 gap-1.5">
          <button type="button" data-m56-canvas-op="flip_h" class="py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold cursor-pointer">${esc(tr('Lật ngang'))}</button>
          <button type="button" data-m56-canvas-op="flip_v" class="py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold cursor-pointer">${esc(tr('Lật dọc'))}</button>
          <button type="button" data-m56-canvas-op="rotate_cw" class="py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold cursor-pointer">⟳ ${esc(tr('Xoay 90° phải'))}</button>
          <button type="button" data-m56-canvas-op="rotate_ccw" class="py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold cursor-pointer">⟲ ${esc(tr('Xoay 90° trái'))}</button>
          <button type="button" id="m56-btn-open-resize" class="col-span-2 py-1.5 rounded-lg bg-indigo-900/70 hover:bg-indigo-800 border border-indigo-500/50 text-indigo-100 font-bold cursor-pointer">${esc(tr('Đổi kích thước khung tranh'))}</button>
        </div>
      `;
    } else {
      extra = `<div class="text-[11px] text-zinc-400">${esc(tr('Kéo để di chuyển góc nhìn hoặc dùng 2 ngón tay phóng to / thu nhỏ / xoay tranh.'))}</div>`;
    }

    return `
      <div class="p-2.5 rounded-xl border border-zinc-800 bg-zinc-950/80 space-y-2">
        <div class="font-bold text-amber-300">${esc(tr('Tùy chỉnh công cụ'))}</div>
        ${extra}
      </div>
    `;
  }

  function renderLayersPanelHtml(state, layerMgr) {
    const tr = Paint.i18n.tr;
    const maxL = state.getMaxLayers();
    const remain = Math.max(0, maxL - layerMgr.layers.length);
    const active = layerMgr.getActiveLayer();
    const reversed = layerMgr.layers.slice().reverse();

    return `
      <div class="p-2.5 rounded-xl border border-zinc-800 bg-zinc-950/80 space-y-2">
        <div class="flex items-center justify-between gap-1">
          <span class="font-bold text-emerald-300">${esc(tr('Các lớp vẽ'))} (${layerMgr.layers.length}/${maxL})</span>
          <button type="button" id="m56-layer-add" class="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer">+ ${esc(tr('Thêm lớp'))}</button>
        </div>
        <div class="text-[10px] text-zinc-400">${esc(tr('Còn trống'))} <b class="text-emerald-300">${remain}</b> ${esc(tr('lớp an toàn'))} · ${state.width}×${state.height}px</div>

        ${active ? `
          <div class="p-2 rounded-lg bg-zinc-900 border border-zinc-800 space-y-1.5">
            <div class="flex items-center gap-1.5">
              <select id="m56-layer-blend" class="flex-1 px-2 py-1 rounded-lg bg-zinc-950 border border-zinc-700 text-[11px] font-bold text-zinc-100">
                ${Paint.i18n.BLEND_MODE_LABELS.map((bm) => `<option value="${bm.id}" ${active.blendMode === bm.id ? 'selected' : ''}>${esc(tr(bm.label))}</option>`).join('')}
              </select>
              <span class="text-[10px] font-mono text-cyan-300 w-9 text-right" id="m56-layer-op-lbl">${Math.round(active.opacity * 100)}%</span>
            </div>
            <input id="m56-layer-op-rng" type="range" min="0" max="100" value="${Math.round(active.opacity * 100)}" class="w-full accent-emerald-400" />
            <div class="flex flex-wrap gap-1.5 text-[10.5px]">
              <label class="inline-flex items-center gap-1 cursor-pointer"><input id="m56-layer-alphalock" type="checkbox" ${active.alphaLock ? 'checked' : ''} class="accent-cyan-400" /><span>${esc(tr('Khóa vùng đã tô'))}</span></label>
              <label class="inline-flex items-center gap-1 cursor-pointer"><input id="m56-layer-clip" type="checkbox" ${active.clippingMask ? 'checked' : ''} class="accent-amber-400" /><span>${esc(tr('Cắt theo lớp dưới'))}</span></label>
              <label class="inline-flex items-center gap-1 cursor-pointer"><input id="m56-layer-ref" type="checkbox" ${active.isReference ? 'checked' : ''} class="accent-emerald-400" /><span>${esc(tr('Lớp nét chuẩn'))}</span></label>
            </div>
          </div>
        ` : ''}

        <div class="space-y-1 max-h-48 overflow-y-auto pr-0.5">
          ${reversed.map((l) => {
            const isAct = l.id === layerMgr.activeLayerId;
            return `
              <div data-m56-select-layer="${l.id}" class="px-2 py-1.5 rounded-lg border flex items-center justify-between gap-1 cursor-pointer ${isAct ? 'border-emerald-400 bg-emerald-950/50 text-white' : 'border-zinc-800 bg-zinc-900/70 text-zinc-300'}">
                <div class="flex items-center gap-1.5 min-w-0">
                  <button type="button" data-m56-layer-vis="${l.id}" class="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] font-bold cursor-pointer" title="${esc(tr('Ẩn / Hiện lớp'))}">${esc(tr(l.visible ? 'Hiện' : 'Ẩn'))}</button>
                  <span class="truncate font-bold text-[11px]">${l.clippingMask ? '↳ ' : ''}${esc(l.name)}${l.isReference ? ` · ${esc(tr('Chuẩn'))}` : ''}${l.alphaLock ? ` · ${esc(tr('Khóa'))}` : ''}</span>
                </div>
                <div class="flex items-center gap-0.5 shrink-0">
                  <button type="button" data-m56-layer-up="${l.id}" class="px-1 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] cursor-pointer" title="${esc(tr('Đưa lên trên'))}">▲</button>
                  <button type="button" data-m56-layer-dn="${l.id}" class="px-1 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] cursor-pointer" title="${esc(tr('Đưa xuống dưới'))}">▼</button>
                  <button type="button" data-m56-layer-dup="${l.id}" class="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] font-bold cursor-pointer" title="${esc(tr('Nhân bản lớp'))}">+</button>
                  <button type="button" data-m56-layer-merge="${l.id}" class="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] font-bold cursor-pointer" title="${esc(tr('Gộp xuống dưới'))}">↓</button>
                  <button type="button" data-m56-layer-del="${l.id}" class="px-1 py-0.5 rounded bg-rose-950 hover:bg-rose-700 text-rose-200 text-[10px] cursor-pointer" title="${esc(tr('Xóa lớp'))}">✕</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="pt-1 border-t border-zinc-800 flex items-center justify-between gap-1 text-[11px]">
          <span class="text-zinc-400">${esc(tr('Nền giấy:'))}</span>
          <select id="m56-bg-type-sel" class="px-2 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-[11px] font-bold">
            <option value="white" ${state.bgType === 'white' ? 'selected' : ''}>${esc(tr('Trắng tinh'))}</option>
            <option value="transparent" ${state.bgType === 'transparent' ? 'selected' : ''}>${esc(tr('Trong suốt'))}</option>
            <option value="grid" ${state.bgType === 'grid' ? 'selected' : ''}>${esc(tr('Giấy kẻ ô ly'))}</option>
            <option value="color" ${state.bgType === 'color' ? 'selected' : ''}>${esc(tr('Màu tự chọn'))}</option>
          </select>
        </div>
      </div>
    `;
  }

  Paint.ui = Object.freeze({
    TOOL_ITEMS,
    TOP_MENUS,
    buildMainStudioHtml,
    renderColorPanelHtml,
    renderToolSettingsHtml,
    renderLayersPanelHtml,
    esc,
  });
})(typeof window !== 'undefined' ? window : globalThis);
