/**
 * ============================================================================
 * 📡 BI NOVEL STUDIO — LÁ CHẮN NGOẠI TUYẾN & PHÂN LOẠI 55 MOD OFFLINE / ONLINE (v210)
 * (modules/system/offlineCapabilityGuard.js)
 * ============================================================================
 * - Liệt kê minh bạch toàn bộ 55 Mod (mod01..mod55):
 *     • 43 Mod CHẠY NGOẠI TUYẾN HOÀN TOÀN sau khi tải xong tài nguyên vào CacheStorage / RAM
 *       (Bàn viết, Quản lý chương, Story Bible, Nhạc MP3 & 7 âm thanh thiên nhiên, Ảnh nền/Nền động,
 *        Pomodoro, Máy tính Casio CalES & Đồ thị Desmos + Bảng Tuần Hoàn 118 nguyên tố,
 *        ĐăngLovePDF, ĐăngScammer, ĐăngLườiChépTay, Giọng Đăng Offline, Mini-game, Xuất PDF/Word/EPUB...).
 *     • 12 Mod / chức năng CẦN KẾT NỐI MẠNG (YouTube, Gemini API trực tiếp, Thời tiết/Tin tức/Thị trường
 *       thời gian thực, Google GTX Dịch mạng, Đồng bộ Google Drive, Gửi báo lỗi, Thống kê truy cập...).
 * - Khi thiết bị đang Offline (`!navigator.onLine`) mà người dùng bấm vào chức năng cần mạng,
 *   lập tức hiện pop-up thân thiện: "📡 Bạn cần kết nối mạng (Wi-Fi / 4G / 5G) để dùng tính năng này!".
 * ============================================================================
 */
(function initOfflineCapabilityGuard(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  if (NS.__V210_OFFLINE_GUARD_READY__) return;
  NS.__V210_OFFLINE_GUARD_READY__ = true;

  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const tr = (s) =>
    NS.i18n?.translateText ? NS.i18n.translateText(String(s || '')) : String(s || '');

  // ==========================================================================
  // DANH MỤC ĐẦY ĐỦ 55 MOD PHÂN LOẠI OFFLINE / ONLINE
  // ==========================================================================
  const MOD_55_MATRIX = Object.freeze([
    // --- 43 MOD CHẠY NGOẠI TUYẾN HOÀN TOÀN (SAU KHI LOAD XONG VÀO CACHE/RAM) ---
    { mod: 'mod01', name: 'Nhân sự kiện lõi Studio', offline: true },
    { mod: 'mod03', name: 'Thông báo UI & Xử lý tiếng Việt', offline: true },
    { mod: 'mod04', name: 'Kho lưu trữ IndexedDB & Két khẩn cấp', offline: true },
    { mod: 'mod05', name: 'Quản lý thư mục tệp nội bộ trên máy', offline: true },
    { mod: 'mod06', name: 'Nhập tệp DOCX / PDF / TXT nội bộ', offline: true },
    { mod: 'mod07', name: 'Tìm kiếm nhanh chi tiết truyện (BM25 RAG)', offline: true },
    { mod: 'mod08', name: 'Cây chương, Duyệt bản thảo & Khóa chương', offline: true },
    { mod: 'mod09', name: 'Tự lưu 3 tầng & Hoàn tác (Undo/Redo)', offline: true },
    { mod: 'mod10', name: 'Kho phiên bản Time-Machine', offline: true },
    { mod: 'mod11', name: 'So sánh bản sửa AI (Diff Review)', offline: true },
    { mod: 'mod12', name: 'Sổ Cốt Truyện (Story Bible) & Ma trận nhân vật', offline: true },
    { mod: 'mod13', name: 'Mốc chuyển phân cảnh & Ngôi kể POV', offline: true },
    { mod: 'mod14', name: 'Khung Prompt hệ thống 6 chế độ', offline: true },
    { mod: 'mod16', name: 'Tổng hợp Prompt & Wizard AI 2 bước (Copy lệnh)', offline: true },
    { mod: 'mod17', name: 'Khung hiển thị kết quả 6 chế độ & Sơ đồ sống động', offline: true },
    { mod: 'mod18', name: 'Biểu đồ cốt truyện & Dòng thời gian', offline: true },
    { mod: 'mod19', name: 'Chốt chương & Trích xuất dữ liệu Story Bible', offline: true },
    { mod: 'mod20', name: 'Đồng hồ Pomodoro tập trung', offline: true },
    { mod: 'mod21', name: 'Trình phát nhạc MP3 lặp A-B & 7 âm thanh thiên nhiên', offline: true },
    { mod: 'mod22', name: 'Phông chữ, cỡ chữ & Nền động 60fps', offline: true },
    { mod: 'mod23', name: 'Chuẩn hóa hội thoại & Công cụ biên tập tiếng Việt', offline: true },
    { mod: 'mod24', name: 'Quét sáo ngữ & Biểu đồ nhịp truyện', offline: true },
    { mod: 'mod25', name: 'Công cụ viết tiểu thuyết chuyên sâu & Nhắc cốt truyện', offline: true },
    { mod: 'mod26', name: 'Xuất sách PDF / Word (.DOCX) / EPUB', offline: true },
    { mod: 'mod27', name: 'Linh vật Bi Số 8 & Ghi chú đồng hành', offline: true },
    { mod: 'mod28', name: 'Hướng dẫn sử dụng & Lịch sử phiên bản', offline: true },
    { mod: 'mod29', name: 'Giao diện đa thiết bị Mobile/PC & Điều hướng', offline: true },
    { mod: 'mod30', name: 'Bộ khởi động chính & Đa ngôn ngữ 6 thứ tiếng', offline: true },
    { mod: 'mod31', name: 'Danh mục toàn bộ tính năng', offline: true },
    { mod: 'mod32', name: 'Ảnh nền trang trí Ambient cục bộ', offline: true },
    { mod: 'mod35', name: 'Thông tin tác giả & Tri ân', offline: true },
    { mod: 'mod36', name: 'Lá chắn chống mất dữ liệu khi tải lại trang', offline: true },
    { mod: 'mod38', name: 'Điểm danh & Thống kê viết bài nội bộ', offline: true },
    { mod: 'mod41', name: 'Chế độ Khách dùng thử (Sandbox)', offline: true },
    { mod: 'mod45', name: 'Máy tính Casio CalES 2D, Đồ thị Desmos & Bảng Tuần Hoàn 118 nguyên tố', offline: true },
    { mod: 'mod46', name: 'ĐăngLovePDF (Gộp, tách, nén, chuyển PDF/Word/Ảnh nội bộ)', offline: true },
    { mod: 'mod47', name: 'Quản lý hiệu năng RAM & Dọn bộ nhớ tạm', offline: true },
    { mod: 'mod48', name: 'Bác sĩ App tự kiểm tra nội bộ (AutoTester)', offline: true },
    { mod: 'mod51', name: 'Học ngoại ngữ (Flashcard & Bài học đã nạp)', offline: true },
    { mod: 'mod52', name: 'ĐăngScammer (Quét tài liệu & OCR nội bộ)', offline: true },
    { mod: 'mod54', name: 'ĐăngLườiChépTay (Giả lập chữ viết tay & Giấy Scan/Cũ)', offline: true },
    { mod: 'mod55', name: 'Giọng Đăng (Đọc ngoại tuyến khi đã tải sẵn gói giọng)', offline: true },

    // --- 12 MOD / CHỨC NĂNG YÊU CẦU KẾT NỐI MẠNG (ONLINE) ---
    { mod: 'mod02', name: 'Danh mục & định tuyến mô hình Gemini Cloud', offline: false },
    { mod: 'mod15', name: 'Gọi trực tiếp Gemini API qua mạng', offline: false },
    { mod: 'mod33', name: 'Kiểm tra kết nối mã AI & Đọc trực tuyến', offline: false },
    { mod: 'mod34', name: 'Gửi báo lỗi & góp ý trực tuyến', offline: false },
    { mod: 'mod37', name: 'Đồng bộ dữ liệu đám mây Google Drive', offline: false },
    { mod: 'mod39', name: 'Phát YouTube nền không quảng cáo', offline: false },
    { mod: 'mod40', name: 'Hình nền video YouTube chuyển động 16:9', offline: false },
    { mod: 'mod42', name: 'Thời tiết trực tiếp theo vị trí (Đồng hồ vẫn chạy offline)', offline: false },
    { mod: 'mod43', name: 'Bầu trời thời tiết thời gian thực', offline: false },
    { mod: 'mod44', name: 'Thống kê lượt truy cập trực tuyến', offline: false },
    { mod: 'mod49', name: 'Đầu tư hôm nay (Giá vàng, BĐS, Chứng khoán trực tuyến)', offline: false },
    { mod: 'mod50', name: '30 Phút Thông Thái (Tin tức & tri thức cập nhật mạng)', offline: false },
    { mod: 'mod53', name: 'Dịch nhanh trực tuyến (Google GTX / Gemini)', offline: false },
  ]);

  // Bản đồ các Card ID / Selector yêu cầu có mạng khi bấm vào
  const ONLINE_REQUIRED_CARD_IDS = Object.freeze({
    ent_youtube: 'Phát YouTube không quảng cáo',
    ent_yt_bg: 'Hình nền Video YouTube 16:9',
    learn_invest: 'Đầu Tư Hôm Nay (Giá vàng · Chứng khoán)',
    learn_wisdom: '30 Phút Thông Thái (Tin tức trực tuyến)',
    learn_weather: 'Thời Tiết & Bầu Trời Thời Gian Thực',
    learn_translator: 'Dịch Thuật Thông Minh Trực Tuyến',
    sys_bug_report: 'Gửi Báo Lỗi Trực Tuyến',
  });

  const ONLINE_REQUIRED_BUTTON_IDS = Object.freeze({
    'btn-gate-verify-api-key': 'Xác thực mã kết nối Gemini API',
    'btn-sync-gdrive-now': 'Đồng bộ Google Drive',
    'btn-mod49-refresh-live': 'Cập nhật giá thị trường trực tuyến',
    'btn-mod50-fetch-live': 'Tải tin tức 30 Phút Thông Thái',
    'btn-open-gemini-split-screen': 'Mở Gemini Web / App trực tuyến',
  });

  function isOnline() {
    return typeof global.navigator === 'undefined' ? true : global.navigator.onLine !== false;
  }

  function showOfflineRequiredModal(featureName = '') {
    document.getElementById('modal-v210-offline-required')?.remove();
    const offlineCount = MOD_55_MATRIX.filter((m) => m.offline).length;
    const modal = document.createElement('div');
    modal.id = 'modal-v210-offline-required';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('data-at-id', 'modal-v210-offline-required');
    modal.className = 'fixed inset-0 z-[10065] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3';
    modal.innerHTML = `
      <div class="w-full max-w-md rounded-2xl border-2 border-amber-400/75 bg-zinc-950 text-zinc-100 shadow-2xl overflow-hidden">
        <div class="px-4 py-3 border-b border-zinc-800 bg-amber-950/35 flex items-center justify-between gap-2">
          <div class="font-extrabold text-sm text-amber-300">📡 ${esc(tr('Cần Kết Nối Mạng'))}</div>
          <button type="button" id="btn-v210-offline-close-x" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer shrink-0">✕ ${esc(tr('Đóng'))}</button>
        </div>
        <div class="p-4 space-y-3 text-xs leading-relaxed">
          <div class="p-3 rounded-xl border border-amber-500/40 bg-amber-950/25 text-amber-100 font-semibold">
            ⚠️ ${esc(tr('Bạn cần kết nối mạng (Wi-Fi / 4G / 5G) để sử dụng chức năng này!'))}
            ${featureName ? `<div class="mt-1 text-amber-300 font-extrabold">• ${esc(tr(featureName))}</div>` : ''}
          </div>
          <div class="p-3 rounded-xl border border-emerald-500/35 bg-emerald-950/20 text-emerald-100 space-y-1">
            <div class="font-extrabold text-emerald-300">✅ ${offlineCount} ${esc(tr('chức năng ngoại tuyến vẫn đang sẵn sàng dùng ngay:'))}</div>
            <p class="text-[11px] text-zinc-300">${esc(tr('Viết truyện, Quản lý chương, Story Bible, Nhạc MP3 & âm thanh thiên nhiên, Hình nền, Pomodoro, Máy tính Casio & Bảng Tuần Hoàn, ĐăngLovePDF, ĐăngScammer, ĐăngLườiChépTay, Mini-game...'))}</p>
          </div>
        </div>
        <div class="px-4 py-3 border-t border-zinc-800 flex flex-wrap items-center justify-end gap-2">
          <button type="button" id="btn-v210-offline-retry" class="px-3.5 py-2 min-h-[38px] rounded-xl border border-emerald-500/55 bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-200 font-bold text-xs cursor-pointer">🔄 ${esc(tr('Kiểm tra lại mạng'))}</button>
          <button type="button" id="btn-v210-offline-close" class="px-4 py-2 min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs cursor-pointer">✕ ${esc(tr('Đóng'))}</button>
        </div>
      </div>
    `;
    const close = () => modal.remove();
    modal.querySelector('#btn-v210-offline-close-x')?.addEventListener('click', close);
    modal.querySelector('#btn-v210-offline-close')?.addEventListener('click', close);
    modal.querySelector('#btn-v210-offline-retry')?.addEventListener('click', () => {
      if (isOnline()) {
        NS.utils?.showToast?.('✅ Đã có kết nối mạng trở lại! Bạn có thể dùng bình thường.', 'success', 2600);
        close();
      } else {
        NS.utils?.showToast?.('📡 Thiết bị vẫn đang ngoại tuyến. Hãy bật Wi-Fi hoặc 4G/5G nhé!', 'warning', 2600);
      }
    });
    modal.addEventListener('click', (ev) => { if (ev.target === modal) close(); });
    document.body.appendChild(modal);
  }

  function requireOnline(featureName = '', onOnline = null) {
    if (isOnline()) {
      if (typeof onOnline === 'function') return onOnline();
      return true;
    }
    showOfflineRequiredModal(featureName);
    return false;
  }

  function bindGlobalOfflineClickGuard() {
    if (typeof document === 'undefined') return;
    document.addEventListener(
      'click',
      (ev) => {
        if (isOnline()) return;
        const target = ev.target?.closest?.('[data-subhub-card-id], [data-requires-online="true"], button[id]');
        if (!target) return;
        const cardId = target.getAttribute('data-subhub-card-id') || '';
        const btnId = target.id || '';
        const explicitOnline = target.getAttribute('data-requires-online') === 'true';
        const featName =
          ONLINE_REQUIRED_CARD_IDS[cardId] ||
          ONLINE_REQUIRED_BUTTON_IDS[btnId] ||
          (explicitOnline ? target.textContent?.trim()?.slice(0, 60) : '');
        if (!featName) return;
        ev.preventDefault();
        ev.stopPropagation();
        showOfflineRequiredModal(featName);
      },
      true
    );

    global.addEventListener('offline', () => {
      NS.utils?.showToast?.(
        '📴 Đã chuyển sang chế độ Ngoại tuyến — các công cụ viết, nhạc MP3, nền, Casio, PDF & chép tay vẫn chạy bình thường!',
        'info',
        4200
      );
    });
    global.addEventListener('online', () => {
      NS.utils?.showToast?.('🌐 Đã khôi phục kết nối mạng!', 'success', 2400);
    });
  }

  function getSummaryCounts() {
    const offline = MOD_55_MATRIX.filter((m) => m.offline).length;
    const online = MOD_55_MATRIX.filter((m) => !m.offline).length;
    return { total: MOD_55_MATRIX.length, offline, online };
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bindGlobalOfflineClickGuard, { once: true });
    } else {
      bindGlobalOfflineClickGuard();
    }
  }

  NS.offlineGuard = Object.freeze({
    MOD_55_MATRIX,
    ONLINE_REQUIRED_CARD_IDS,
    isOnline,
    requireOnline,
    showOfflineRequiredModal,
    getSummaryCounts,
  });
})(typeof window !== 'undefined' ? window : globalThis);
