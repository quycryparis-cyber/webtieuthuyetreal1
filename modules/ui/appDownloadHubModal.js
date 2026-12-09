/**
 * ============================================================================
 * 📥 BI NOVEL STUDIO — KHO TẢI ỨNG DỤNG 3 NỀN TẢNG (ANDROID · iOS · PC WINDOWS/MAC/LINUX) (v210)
 * (modules/ui/appDownloadHubModal.js)
 * ============================================================================
 * - Card Grid ở cuối Tab 4 (Công cụ làm việc) & Nút Cổng Kết Nối (bản Web):
 *     1) Màn hình chính: 3 Card Grid (Android · iOS · Máy tính PC) + nút `✕ Đóng`.
 *     2) Khi bấm Card PC: Mở 3 Card Grid (Windows · macOS · Linux) + `← Quay lại` + `✕ Đóng`.
 *     3) Khi bấm bất kỳ nền tảng nào: Mở khung cửa sổ nổi gồm:
 *          • Phía trên: Hướng dẫn trực quan có MÔ PHỎNG GIAO DIỆN TƯƠNG TÁC từng bước
 *            (đồng bộ phong cách thẻ tối + nhãn vàng nhấp nháy "BẤM ĐÂY" như hướng dẫn Gemini!).
 *          • Nút 1 chạm "📥 Tải về ngay (1 chạm)" tải trực tiếp tệp cài đặt tương ứng!
 * ============================================================================
 */
(function initAppDownloadHubModal(global) {
  'use strict';

  const NS = (global.NoirStudio = global.NoirStudio || {});
  if (NS.__V210_APP_DOWNLOAD_HUB_READY__) return;
  NS.__V210_APP_DOWNLOAD_HUB_READY__ = true;

  const LIVE_WEB_URL = 'https://quycryparis-cyber.github.io/webtieuthuyetreal1/';
  const ANDROID_APK_URL = 'https://github.com/quycryparis-cyber/webtieuthuyetreal1/releases/download/mobile-latest/BiNovelStudio-Android-AutoSync.apk';

  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const tr = (s) =>
    NS.i18n?.translateText ? NS.i18n.translateText(String(s || '')) : String(s || '');

  const PLATFORMS = Object.freeze({
    android: {
      id: 'android',
      icon: '🤖',
      title: 'Bản Android (.APK)',
      fileName: 'BiNovelStudio-Android-AutoSync.apk',
      downloadUrl: ANDROID_APK_URL,
      badge: 'Android 8+ · Tự đồng bộ',
      accent: 'emerald',
      steps: [
        {
          title: 'Bước 1: Bấm nút «Tải về ngay (1 chạm)» bên dưới',
          desc: 'Trình duyệt sẽ tải tệp cài đặt BiNovelStudio-Android-AutoSync.apk về máy điện thoại.',
          mockup: `
            <div class="rounded-xl bg-[#131830] border border-zinc-700/80 p-3 flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2 text-xs text-zinc-200"><span>📦</span><span class="font-bold">BiNovelStudio-Android.apk</span></div>
              <span class="px-2.5 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[10px] font-black animate-pulse">BẤM TẢI XUỐNG</span>
            </div>`,
        },
        {
          title: 'Bước 2: Mở tệp .APK & chọn «Cài đặt»',
          desc: 'Bấm vào thông báo tải xong trên thanh trạng thái (hoặc mở thư mục Tải xuống / Downloads) rồi bấm Cài đặt.',
          mockup: `
            <div class="rounded-xl bg-[#131830] border border-zinc-700/80 p-3 space-y-2">
              <div class="text-[11px] text-zinc-300">Bạn có muốn cài đặt ứng dụng <strong>Bi Novel Studio</strong> không?</div>
              <div class="flex items-center justify-end gap-2">
                <span class="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-400 text-[10px] font-bold">Hủy</span>
                <span class="px-3 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[10px] font-black animate-pulse">Cài đặt · BẤM ĐÂY</span>
              </div>
            </div>`,
        },
        {
          title: 'Bước 3: Mở App & dùng mượt cả Ngoại tuyến!',
          desc: 'Nếu Android hỏi quyền "Cài đặt ứng dụng không xác định", chỉ cần gạt bật 1 lần. Từ sau app tự cập nhật bản mới nhất!',
          mockup: `
            <div class="rounded-xl bg-[#131830] border border-emerald-500/45 p-3 flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-emerald-300">✅ Đã cài xong · Mở Bi Novel Studio</span>
              <span class="px-2.5 py-1 rounded-lg bg-emerald-500 text-zinc-950 text-[10px] font-black">MỞ NGAY</span>
            </div>`,
        },
      ],
    },
    ios: {
      id: 'ios',
      icon: '🍎',
      title: 'Bản iOS (iPhone / iPad)',
      fileName: 'BiNovelStudio-iOS-AutoSync.mobileconfig',
      downloadUrl: './downloads/BiNovelStudio-iOS-AutoSync.mobileconfig',
      badge: 'iOS 14+ · Hồ sơ 1 chạm',
      accent: 'sky',
      steps: [
        {
          title: 'Bước 1: Mở bằng Safari & bấm «Tải về ngay (1 chạm)»',
          desc: 'Bấm tải hồ sơ cấu hình .mobileconfig (hoặc dùng nút Chia sẻ ở Safari → Thêm vào Màn hình chính).',
          mockup: `
            <div class="rounded-xl bg-[#131830] border border-zinc-700/80 p-3 space-y-2">
              <div class="text-[11px] text-zinc-200">Trang web đang cố gắng tải về một hồ sơ cấu hình. Bạn có muốn cho phép không?</div>
              <div class="flex items-center justify-end gap-2">
                <span class="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-400 text-[10px]">Bỏ qua</span>
                <span class="px-3 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[10px] font-black animate-pulse">Cho phép · BẤM ĐÂY</span>
              </div>
            </div>`,
        },
        {
          title: 'Bước 2: Vào Cài đặt iPhone → «Đã tải về hồ sơ»',
          desc: 'Mở ứng dụng Cài đặt (Settings) trên iPhone/iPad, bấm vào dòng "Đã tải về hồ sơ" ngay phía trên cùng.',
          mockup: `
            <div class="rounded-xl bg-[#131830] border border-zinc-700/80 p-3 flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-zinc-100">⚙️ Cài đặt → Đã tải về hồ sơ</span>
              <span class="px-2.5 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[10px] font-black animate-pulse">BẤM ĐÂY</span>
            </div>`,
        },
        {
          title: 'Bước 3: Bấm «Cài đặt» ở góc trên phải → Xong!',
          desc: 'Biểu tượng Bi Novel Studio lập tức xuất hiện trên màn hình chính iPhone/iPad như App gốc, tự đồng bộ mọi bản cập nhật!',
          mockup: `
            <div class="rounded-xl bg-[#131830] border border-sky-500/45 p-3 flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-sky-300">📱 Hồ sơ Bi Novel Studio</span>
              <span class="px-3 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[10px] font-black">Cài đặt ✓</span>
            </div>`,
        },
      ],
    },
    pc_windows: {
      id: 'pc_windows',
      icon: '🪟',
      title: 'Bản PC Windows (.ZIP)',
      fileName: 'BiNovelStudio-Windows-App.zip',
      downloadUrl: './downloads/BiNovelStudio-Windows-App.zip',
      badge: 'Windows 10 / 11 · Tự cập nhật',
      accent: 'indigo',
      parentPc: true,
      steps: [
        {
          title: 'Bước 1: Bấm «Tải về ngay (1 chạm)» & Giải nén tệp .ZIP',
          desc: 'Tải BiNovelStudio-Windows-App.zip về máy, nhấp chuột phải chọn "Extract All / Giải nén tại đây".',
          mockup: `
            <div class="rounded-xl bg-[#131830] border border-zinc-700/80 p-3 flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-bold text-indigo-200">🗜️ BiNovelStudio-Windows-App.zip</span>
              <span class="px-2.5 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[10px] font-black animate-pulse">Giải nén (Extract)</span>
            </div>`,
        },
        {
          title: 'Bước 2: Bấm đúp «Tao_Loi_Tat_Desktop.bat» để ghim ra màn hình chính',
          desc: 'Tạo biểu tượng "Bi Novel Studio" ngay ngoài Desktop Windows — chỉ cần làm đúng 1 lần!',
          mockup: `
            <div class="rounded-xl bg-[#131830] border border-zinc-700/80 p-3 flex items-center justify-between gap-2">
              <span class="text-xs font-monoCode text-zinc-200">📌 Tao_Loi_Tat_Desktop.bat</span>
              <span class="px-2.5 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[10px] font-black animate-pulse">BẤM ĐÚP</span>
            </div>`,
        },
        {
          title: 'Bước 3: Mở «Bi_Novel_Studio_App.vbs» (hoặc biểu tượng Desktop)',
          desc: 'Mở cửa sổ ứng dụng độc lập gọn đẹp không thanh trình duyệt, không hiện cửa sổ đen và tự cập nhật bản mới nhất!',
          mockup: `
            <div class="rounded-xl bg-[#131830] border border-emerald-500/45 p-3 flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-emerald-300">🖥️ Bi Novel Studio Desktop App</span>
              <span class="px-2.5 py-1 rounded-lg bg-emerald-500 text-zinc-950 text-[10px] font-black">SẴN SÀNG</span>
            </div>`,
        },
      ],
    },
    pc_macos: {
      id: 'pc_macos',
      icon: '🍏',
      title: 'Bản PC macOS (.ZIP)',
      fileName: 'BiNovelStudio-macOS-App.zip',
      downloadUrl: './downloads/BiNovelStudio-macOS-App.zip',
      badge: 'macOS Apple Silicon & Intel',
      accent: 'violet',
      parentPc: true,
      steps: [
        {
          title: 'Bước 1: Bấm «Tải về ngay (1 chạm)» & Giải nén tệp .ZIP',
          desc: 'Nhấp đúp vào BiNovelStudio-macOS-App.zip trong Finder để macOS tự động giải nén.',
          mockup: `
            <div class="rounded-xl bg-[#131830] border border-zinc-700/80 p-3 flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-violet-200">🗜️ BiNovelStudio-macOS-App.zip</span>
              <span class="px-2.5 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[10px] font-black animate-pulse">Mở trong Finder</span>
            </div>`,
        },
        {
          title: 'Bước 2: Nhấp chuột phải «Bi Novel Studio.command» → Chọn «Open»',
          desc: 'Ở lần mở đầu tiên, nhấp chuột phải → Open (Mở) để macOS xác nhận chạy ứng dụng ở cửa sổ riêng.',
          mockup: `
            <div class="rounded-xl bg-[#131830] border border-zinc-700/80 p-3 flex items-center justify-between gap-2">
              <span class="text-xs font-monoCode text-zinc-200">🍏 Bi Novel Studio.command</span>
              <span class="px-2.5 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[10px] font-black animate-pulse">Chuột phải → Open</span>
            </div>`,
        },
        {
          title: 'Bước 3: Ghim vào thanh Dock để mở 1 chạm',
          desc: 'Kéo biểu tượng ứng dụng vào Dock phía dưới màn hình Mac — tự đồng bộ phiên bản web mới nhất!',
          mockup: `
            <div class="rounded-xl bg-[#131830] border border-emerald-500/45 p-3 flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-emerald-300">✨ Đã ghim trên Dock macOS</span>
              <span class="px-2.5 py-1 rounded-lg bg-emerald-500 text-zinc-950 text-[10px] font-black">1 CHẠM MỞ</span>
            </div>`,
        },
      ],
    },
    pc_linux: {
      id: 'pc_linux',
      icon: '🐧',
      title: 'Bản PC Linux (.ZIP)',
      fileName: 'BiNovelStudio-Linux-App.zip',
      downloadUrl: './downloads/BiNovelStudio-Linux-App.zip',
      badge: 'Ubuntu · Fedora · Arch',
      accent: 'amber',
      parentPc: true,
      steps: [
        {
          title: 'Bước 1: Bấm «Tải về ngay (1 chạm)» & Giải nén tệp .ZIP',
          desc: 'Giải nén BiNovelStudio-Linux-App.zip vào thư mục bạn muốn lưu ứng dụng.',
          mockup: `
            <div class="rounded-xl bg-[#131830] border border-zinc-700/80 p-3 flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-amber-200">🗜️ BiNovelStudio-Linux-App.zip</span>
              <span class="px-2.5 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[10px] font-black animate-pulse">unzip</span>
            </div>`,
        },
        {
          title: 'Bước 2: Cấp quyền chạy cho tệp khởi động',
          desc: 'Chạy lệnh chmod +x launch-bi-novel-studio.sh (hoặc nhấp chuột phải → Properties → Allow executing file as program).',
          mockup: `
            <div class="rounded-xl bg-[#131830] border border-zinc-700/80 p-3 flex items-center justify-between gap-2">
              <code class="text-[11px] text-emerald-300">chmod +x launch-bi-novel-studio.sh</code>
              <span class="px-2.5 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[10px] font-black">CHẠY 1 LẦN</span>
            </div>`,
        },
        {
          title: 'Bước 3: Chạy ứng dụng hoặc thêm vào Menu Applications',
          desc: 'Mở ./launch-bi-novel-studio.sh hoặc chép BiNovelStudio.desktop vào ~/.local/share/applications/ để hiện trong menu ứng dụng.',
          mockup: `
            <div class="rounded-xl bg-[#131830] border border-emerald-500/45 p-3 flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-emerald-300">🐧 BiNovelStudio.desktop</span>
              <span class="px-2.5 py-1 rounded-lg bg-emerald-500 text-zinc-950 text-[10px] font-black">MỞ NGAY</span>
            </div>`,
        },
      ],
    },
  });

  function triggerOneTapDownload(url, fileName) {
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || '';
      a.rel = 'noopener';
      if (/^https?:\/\//i.test(url) && !url.startsWith(global.location?.origin || '')) {
        a.target = '_blank';
      }
      document.body.appendChild(a);
      a.click();
      a.remove();
      NS.utils?.showToast?.(`📥 Đang tải ${fileName || 'ứng dụng'}...`, 'success', 3000);
    } catch (_e) {
      try { global.open(url, '_blank', 'noopener'); } catch (_e2) {}
    }
  }

  function openPlatformGuideModal(platformKey, backFn = null) {
    const pf = PLATFORMS[platformKey];
    if (!pf) return;
    document.getElementById('modal-v210-platform-guide-modal')?.remove();

    const modal = document.createElement('div');
    modal.id = 'modal-v210-platform-guide-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('data-at-id', `modal-v210-platform-guide-${pf.id}`);
    modal.className = 'fixed inset-0 z-[10062] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4';

    const stepsHtml = pf.steps
      .map(
        (st, idx) => `
        <div class="p-3.5 rounded-2xl border border-zinc-800 bg-zinc-900/90 space-y-2.5">
          <div class="text-xs sm:text-sm font-extrabold ${idx === 0 ? 'text-amber-300' : idx === 1 ? 'text-emerald-300' : 'text-sky-300'} leading-snug">${esc(tr(st.title))}</div>
          <p class="text-xs text-zinc-300 leading-relaxed">${esc(tr(st.desc))}</p>
          ${st.mockup}
        </div>`
      )
      .join('');

    modal.innerHTML = `
      <div class="w-full max-w-xl max-h-[92dvh] rounded-2xl border-2 border-emerald-500/55 bg-zinc-950 text-zinc-100 shadow-2xl flex flex-col overflow-hidden">
        <div class="px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-emerald-950/75 via-zinc-900 to-indigo-950/60 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-2xl shrink-0">${pf.icon}</span>
            <div class="min-w-0">
              <div class="font-extrabold text-sm text-emerald-200 leading-tight break-words">${esc(tr(pf.title))}</div>
              <div class="text-[11px] text-zinc-400">${esc(tr(pf.badge))}</div>
            </div>
          </div>
          <button type="button" id="btn-v210-pf-close-x" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer shrink-0">✕ ${esc(tr('Đóng'))}</button>
        </div>

        <div class="p-4 overflow-y-auto flex-1 min-h-0 space-y-3">
          ${stepsHtml}
        </div>

        <div class="px-4 py-3 border-t border-zinc-800 bg-zinc-950 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button type="button" id="btn-v210-pf-back" class="px-3.5 py-2.5 min-h-[40px] rounded-xl border border-zinc-600 bg-zinc-900 hover:bg-zinc-800 text-zinc-100 font-bold text-xs cursor-pointer">← ${esc(tr('Quay lại'))}</button>
          <div class="flex flex-wrap items-center gap-2 ml-auto">
            <button type="button" id="btn-v210-pf-close" class="px-3.5 py-2.5 min-h-[40px] rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer">✕ ${esc(tr('Đóng'))}</button>
            <button type="button" id="btn-v210-pf-download-now" data-at-id="btn-v210-download-${pf.id}" class="bi-ai-prompt-pulse px-4 py-2.5 min-h-[42px] rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-extrabold text-xs sm:text-sm shadow-xl cursor-pointer">
              📥 ${esc(tr('Tải về ngay (1 chạm)'))}
            </button>
          </div>
        </div>
      </div>
    `;

    const close = () => modal.remove();
    modal.querySelector('#btn-v210-pf-close-x')?.addEventListener('click', close);
    modal.querySelector('#btn-v210-pf-close')?.addEventListener('click', close);
    modal.querySelector('#btn-v210-pf-back')?.addEventListener('click', () => {
      close();
      if (typeof backFn === 'function') backFn();
      else openHubModal(pf.parentPc ? 'pc' : 'root');
    });
    modal.querySelector('#btn-v210-pf-download-now')?.addEventListener('click', () => {
      triggerOneTapDownload(pf.downloadUrl, pf.fileName);
    });
    modal.addEventListener('click', (ev) => { if (ev.target === modal) close(); });
    document.body.appendChild(modal);
  }

  function openHubModal(initialView = 'root') {
    document.getElementById('modal-v210-app-download-hub')?.remove();
    let view = initialView === 'pc' ? 'pc' : 'root';

    const modal = document.createElement('div');
    modal.id = 'modal-v210-app-download-hub';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('data-at-id', 'modal-v210-app-download-hub');
    modal.className = 'fixed inset-0 z-[10060] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4';

    const close = () => modal.remove();

    const render = () => {
      const isPc = view === 'pc';
      const cards = isPc
        ? [
            { id: 'pc_windows', icon: '🪟', title: 'Windows (.ZIP)', badge: 'Win 10 / 11', desc: 'Mở cửa sổ ứng dụng độc lập, 1 chạm ghim biểu tượng ra Desktop & tự cập nhật bản mới nhất.', cls: 'border-indigo-400/70 bg-indigo-950/35 hover:border-indigo-300' },
            { id: 'pc_macos', icon: '🍏', title: 'macOS (.ZIP)', badge: 'M1/M2/M3 & Intel', desc: 'Bộ chạy ứng dụng riêng gọn đẹp cho MacBook / iMac, kéo thẳng vào thanh Dock.', cls: 'border-violet-400/70 bg-violet-950/35 hover:border-violet-300' },
            { id: 'pc_linux', icon: '🐧', title: 'Linux (.ZIP)', badge: 'Ubuntu · Fedora · Arch', desc: 'Kèm tệp chạy độc lập & lối tắt .desktop tích hợp thẳng vào menu ứng dụng.', cls: 'border-amber-400/70 bg-amber-950/35 hover:border-amber-300' },
          ]
        : [
            { id: 'android', icon: '🤖', title: 'Bản Android (.APK)', badge: '1 chạm cài đặt', desc: 'Tệp .APK cài trực tiếp trên điện thoại Android, chạy mượt cả Ngoại tuyến & tự đồng bộ web mới nhất.', cls: 'border-emerald-400/70 bg-emerald-950/35 hover:border-emerald-300' },
            { id: 'ios', icon: '🍎', title: 'Bản iOS (iPhone / iPad)', badge: '.mobileconfig / Safari', desc: 'Cài biểu tượng ra màn hình chính iPhone/iPad như App gốc, hỗ trợ toàn màn hình & tự cập nhật.', cls: 'border-sky-400/70 bg-sky-950/35 hover:border-sky-300' },
            { id: 'pc', icon: '💻', title: 'Bản Máy Tính PC', badge: 'Windows · macOS · Linux', desc: 'Chọn đúng hệ điều hành máy tính của bạn (Windows, macOS hoặc Linux) để tải bản .ZIP 1 chạm.', cls: 'border-indigo-400/70 bg-indigo-950/35 hover:border-indigo-300' },
          ];

      modal.innerHTML = `
        <div class="w-full max-w-3xl max-h-[92dvh] rounded-2xl border-2 border-emerald-500/50 bg-zinc-950 text-zinc-100 shadow-2xl flex flex-col overflow-hidden">
          <div class="px-4 py-3.5 border-b border-zinc-800 bg-zinc-900/95 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div class="min-w-0">
              <div class="font-extrabold text-sm sm:text-base text-emerald-300">
                ${isPc ? `💻 ${esc(tr('Tải Ứng Dụng Bản Máy Tính PC (Windows · macOS · Linux)'))}` : `📥 ${esc(tr('Tải Ứng Dụng Bi Novel Studio (Android · iOS · PC)'))}`}
              </div>
              <div class="text-[11px] text-zinc-400 mt-0.5">${esc(tr('Mọi bản cập nhật mới nhất trên web đều tự động đồng bộ đầy đủ cho cả 3 nền tảng!'))}</div>
            </div>
            <button type="button" id="btn-v210-hub-close-x" data-at-id="btn-v210-hub-close-x" class="px-3.5 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer shrink-0">✕ ${esc(tr('Đóng'))}</button>
          </div>

          <div class="p-4 overflow-y-auto flex-1 min-h-0">
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              ${cards
                .map(
                  (c) => `
                <button type="button" data-v210-dl-card="${c.id}" data-at-id="dl-card-${c.id}" class="text-left p-4 rounded-2xl border-2 ${c.cls} shadow-lg cursor-pointer transition flex flex-col justify-between gap-3 min-w-0">
                  <div class="space-y-2 min-w-0">
                    <div class="flex flex-wrap items-center justify-between gap-1.5">
                      <span class="text-3xl leading-none shrink-0">${c.icon}</span>
                      <span class="px-2 py-0.5 rounded-full bg-black/40 border border-white/15 text-[10px] font-bold text-zinc-200 max-w-full break-words">${esc(tr(c.badge))}</span>
                    </div>
                    <div class="text-sm font-extrabold text-white leading-snug break-words">${esc(tr(c.title))}</div>
                    <p class="text-xs text-zinc-300 leading-relaxed">${esc(tr(c.desc))}</p>
                  </div>
                  <div class="px-3 py-2 rounded-xl bg-white/10 text-center text-xs font-extrabold text-emerald-200">
                    ${c.id === 'pc' ? `${esc(tr('Chọn Windows / Mac / Linux'))} →` : `${esc(tr('Xem hướng dẫn & Tải 1 chạm'))} →`}
                  </div>
                </button>`
                )
                .join('')}
            </div>
          </div>

          <div class="px-4 py-3 border-t border-zinc-800 bg-zinc-950 flex flex-wrap items-center justify-between gap-2 shrink-0">
            ${
              isPc
                ? `<button type="button" id="btn-v210-hub-back-root" class="px-3.5 py-2 min-h-[38px] rounded-xl border border-zinc-600 bg-zinc-900 hover:bg-zinc-800 text-zinc-100 font-bold text-xs cursor-pointer">← ${esc(tr('Quay lại 3 nền tảng'))}</button>`
                : `<span class="text-[11px] text-zinc-400">✨ ${esc(tr('Chọn thiết bị của bạn để xem hướng dẫn trực quan & tải 1 chạm.'))}</span>`
            }
            <button type="button" id="btn-v210-hub-close" class="px-4 py-2 min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer ml-auto">✕ ${esc(tr('Đóng'))}</button>
          </div>
        </div>
      `;

      modal.querySelector('#btn-v210-hub-close-x')?.addEventListener('click', close);
      modal.querySelector('#btn-v210-hub-close')?.addEventListener('click', close);
      modal.querySelector('#btn-v210-hub-back-root')?.addEventListener('click', () => {
        view = 'root';
        render();
      });
      modal.querySelectorAll('[data-v210-dl-card]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cid = btn.getAttribute('data-v210-dl-card');
          if (cid === 'pc') {
            view = 'pc';
            render();
          } else {
            openPlatformGuideModal(cid, () => openHubModal(cid.startsWith('pc_') ? 'pc' : 'root'));
          }
        });
      });
    };

    modal.addEventListener('click', (ev) => { if (ev.target === modal) close(); });
    document.body.appendChild(modal);
    render();
  }

  function openLiveWebVersion() {
    try {
      global.open(LIVE_WEB_URL, '_blank', 'noopener');
    } catch (_e) {
      global.location.href = LIVE_WEB_URL;
    }
  }

  NS.appDownloadHub = Object.freeze({
    LIVE_WEB_URL,
    PLATFORMS,
    openHubModal,
    openPlatformGuideModal,
    openLiveWebVersion,
  });
})(typeof window !== 'undefined' ? window : globalThis);
