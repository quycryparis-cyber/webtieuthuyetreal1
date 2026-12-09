/**
 * ============================================================================
 * 📥 BI NOVEL STUDIO — KHO TẢI ỨNG DỤNG 3 NỀN TẢNG & HƯỚNG DẪN MỞ KHÓA 5 OS (v212)
 * (modules/ui/appDownloadHubModal.js)
 * ============================================================================
 * - Card Grid ở cuối Tab 4 (Công cụ làm việc) & Nút Cổng Kết Nối (bản Web):
 *     1) Màn hình chính: 3 Card Grid (Android · iOS · Máy tính PC) + nút `✕ Đóng`.
 *     2) Khi bấm Card PC: Mở 3 Card Grid (Windows · macOS · Linux) + `← Quay lại` + `✕ Đóng`.
 *     3) Khi bấm bất kỳ nền tảng nào: Mở khung cửa sổ nổi gồm:
 *          • Hướng dẫn cài đặt 3 bước trực quan + MÔ PHỎNG GIAO DIỆN TƯƠNG TÁC (`aria-hidden="true"`).
 *          • Mục «🛡️ Gặp thông báo chặn cài đặt / Ứng dụng không xác định?» từng nút cụ thể cho:
 *              - Samsung One UI 6+ («Tự động chặn»: Cài đặt → Bảo mật và quyền riêng tư → Tự động chặn → Gạt TẮT)
 *              - Android khác (Xiaomi/Oppo/Pixel) & Google Play Protect
 *              - iPhone/iPad (`.mobileconfig` 1 chạm & `.IPA` Quản lý VPN/Thiết bị → Tin cậy + Chế độ nhà phát triển)
 *              - Windows (SmartScreen: More info → Run anyway)
 *              - macOS (Gatekeeper: Chuột phải → Open / Privacy & Security → Open Anyway)
 *              - Linux (Permissions → Allow executing file as program / chmod +x)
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

  function renderMockRow(leftText, badgeText, accent = 'amber') {
    const badgeCls =
      accent === 'emerald'
        ? 'bg-emerald-500 text-zinc-950'
        : accent === 'rose'
          ? 'bg-rose-500 text-white'
          : 'bg-amber-400 text-zinc-950 animate-pulse';
    return `
      <div aria-hidden="true" class="rounded-xl bg-[#131830] border border-zinc-700/80 p-2.5 flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs font-bold text-zinc-100 min-w-0 flex-1 break-words leading-snug">${esc(leftText)}</span>
        <span class="px-2.5 py-1 rounded-lg ${badgeCls} text-[10px] font-black whitespace-nowrap shrink-0">${esc(badgeText)}</span>
      </div>`;
  }

  function renderToggleMock(labelText, stateText, isOffAction = false) {
    return `
      <div aria-hidden="true" class="rounded-xl bg-[#131830] border ${isOffAction ? 'border-amber-400/60' : 'border-emerald-400/60'} p-2.5 flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs font-bold text-zinc-100 min-w-0 flex-1 break-words">${esc(labelText)}</span>
        <div class="flex items-center gap-2 shrink-0">
          <span class="inline-flex items-center w-10 h-5 rounded-full p-0.5 ${isOffAction ? 'bg-zinc-700 justify-start' : 'bg-emerald-500 justify-end'}">
            <span class="w-4 h-4 rounded-full bg-white shadow"></span>
          </span>
          <span class="px-2 py-0.5 rounded-md bg-amber-400 text-zinc-950 text-[10px] font-black whitespace-nowrap">${esc(stateText)}</span>
        </div>
      </div>`;
  }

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
          buildMockup: () => renderMockRow('📦 BiNovelStudio-Android-AutoSync.apk', tr('BẤM TẢI XUỐNG')),
        },
        {
          title: 'Bước 2: Mở tệp .APK & chọn «Cài đặt»',
          desc: 'Bấm vào thông báo tải xong trên thanh trạng thái (hoặc mở thư mục Tải xuống / Downloads) rồi bấm Cài đặt.',
          buildMockup: () => `
            <div aria-hidden="true" class="rounded-xl bg-[#131830] border border-zinc-700/80 p-3 space-y-2">
              <div class="text-[11px] text-zinc-300 break-words">${esc(tr('Bạn có muốn cài đặt ứng dụng Bi Novel Studio không?'))}</div>
              <div class="flex flex-wrap items-center justify-end gap-2">
                <span class="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-400 text-[10px] font-bold">${esc(tr('Hủy'))}</span>
                <span class="px-3 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[10px] font-black animate-pulse">${esc(tr('Cài đặt'))} · ${esc(tr('BẤM ĐÂY'))}</span>
              </div>
            </div>`,
        },
        {
          title: 'Bước 3: Mở App & tự động cập nhật bản mới!',
          desc: 'Mở ứng dụng từ màn hình chính — khi web có bản mới, ứng dụng sẽ tự hiện màn hình tải tài nguyên phiên bản mới cho bạn!',
          buildMockup: () => renderMockRow('✅ Bi Novel Studio', tr('MỞ NGAY'), 'emerald'),
        },
      ],
      unblockTitle: '🛡️ Máy báo «Đã chặn ứng dụng không xác định»? Mở khóa theo 3 chạm:',
      unblockTabs: [
        {
          id: 'samsung',
          label: '📱 Samsung (Tự động chặn)',
          steps: [
            {
              title: 'Khi gặp bảng «Đã chặn ứng dụng không xác định» (Tự động chặn):',
              desc: 'Trên điện thoại Samsung (One UI 6+), tính năng «Tự động chặn» mặc định chặn mọi tệp .APK ngoài cửa hàng. Bạn chỉ cần tắt tạm 10 giây để cài rồi bật lại sau!',
              buildMockup: () => `
                <div aria-hidden="true" class="rounded-xl bg-zinc-900 border border-sky-500/45 p-3 space-y-1.5 text-center">
                  <div class="text-base">🛡️</div>
                  <div class="text-xs font-extrabold text-white">${esc(tr('Đã chặn ứng dụng không xác định'))}</div>
                  <div class="text-[10.5px] text-zinc-400 break-words">${esc(tr('Tính năng Tự động chặn không cho phép cài tệp .APK ngoài cửa hàng.'))}</div>
                </div>`,
            },
            {
              title: 'Nút 1: Mở ⚙️ Cài đặt → chọn «Bảo mật và quyền riêng tư»',
              desc: 'Mở ứng dụng Cài đặt trên điện thoại Samsung, cuộn xuống tìm mục có biểu tượng khiên «Bảo mật và quyền riêng tư».',
              buildMockup: () => renderMockRow(`⚙️ ${tr('Cài đặt')} → 🛡️ ${tr('Bảo mật và quyền riêng tư')}`, tr('BẤM ĐÂY')),
            },
            {
              title: 'Nút 2: Bấm vào mục «Tự động chặn»',
              desc: 'Trong trang Bảo mật và quyền riêng tư, bấm thẳng vào dòng «Tự động chặn» (Auto Blocker).',
              buildMockup: () => renderMockRow(`🛡️ ${tr('Tự động chặn')} (Auto Blocker)`, tr('BẤM ĐÂY')),
            },
            {
              title: 'Nút 3: Gạt TẮT công tắc «Tự động chặn» → Quay lại bấm file .APK!',
              desc: 'Gạt công tắc sang TẮT (xác nhận mật mã/vân tay nếu máy hỏi), sau đó mở lại file BiNovelStudio-Android-AutoSync.apk để cài đặt bình thường.',
              buildMockup: () => renderToggleMock(tr('Tự động chặn'), tr('GẠT TẮT'), true),
            },
          ],
        },
        {
          id: 'android_other',
          label: '🤖 Android khác & Play Protect',
          steps: [
            {
              title: 'Nút 1: Bấm «Cài đặt» ngay trên bảng thông báo chặn của trình duyệt',
              desc: 'Trên Xiaomi, Oppo, Vivo, Realme, Pixel... khi bấm file .APK lần đầu, máy sẽ hỏi quyền cài ứng dụng từ Chrome / Brave / Tệp của bạn.',
              buildMockup: () => renderMockRow(`⚠️ ${tr('Không được phép cài ứng dụng không xác định')}`, tr('Cài đặt · BẤM ĐÂY')),
            },
            {
              title: 'Nút 2: Gạt BẬT «Cho phép từ nguồn này» → Bấm mũi tên Quay lại',
              desc: 'Gạt công tắc «Cho phép từ nguồn này» (Allow from this source) sang màu xanh, rồi bấm quay lại là nút «Cài đặt» hiện ngay.',
              buildMockup: () => renderToggleMock(tr('Cho phép từ nguồn này'), tr('GẠT BẬT'), false),
            },
            {
              title: 'Nút 3 (Nếu gặp Google Play Protect): Bấm «Chi tiết khác» → «Vẫn cài đặt»',
              desc: 'Vì ứng dụng phát hành trực tiếp miễn phí ngoài Google Play, hãy bấm dòng chữ nhỏ «Chi tiết khác» rồi chọn «Vẫn cài đặt».',
              buildMockup: () => renderMockRow(`🛡️ Play Protect → ${tr('Chi tiết khác')}`, tr('Vẫn cài đặt · BẤM ĐÂY')),
            },
          ],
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
          desc: 'Bấm tải hồ sơ cấu hình .mobileconfig (hoặc bấm nút Chia sẻ ở Safari → Thêm vào Màn hình chính).',
          buildMockup: () => renderMockRow(`🌐 ${tr('Cho phép tải về hồ sơ cấu hình?')}`, `${tr('Cho phép')} · ${tr('BẤM ĐÂY')}`),
        },
        {
          title: 'Bước 2: Mở ⚙️ Cài đặt iPhone → bấm «Đã tải về hồ sơ»',
          desc: 'Mở ứng dụng Cài đặt (Settings) trên iPhone/iPad, bấm dòng «Đã tải về hồ sơ» ngay trên đầu danh sách.',
          buildMockup: () => renderMockRow(`⚙️ ${tr('Cài đặt')} → ${tr('Đã tải về hồ sơ')}`, tr('BẤM ĐÂY')),
        },
        {
          title: 'Bước 3: Bấm «Cài đặt» góc trên phải → Nhập mật mã → Xong!',
          desc: 'Biểu tượng Bi Novel Studio xuất hiện trên màn hình chính iPhone/iPad như App gốc và tự động cập nhật bản mới!',
          buildMockup: () => renderMockRow(`📱 ${tr('Hồ sơ Bi Novel Studio')}`, `${tr('Cài đặt')} ✓`, 'emerald'),
        },
      ],
      unblockTitle: '🛡️ Gặp cảnh báo «Hồ sơ chưa ký» hoặc cài bản .IPA trên iPhone?',
      unblockTabs: [
        {
          id: 'ios_profile',
          label: '🍎 Hồ sơ .mobileconfig (Khuyên dùng)',
          steps: [
            {
              title: 'Nếu iPhone hiện chữ đỏ «Chưa được ký» (Not Signed):',
              desc: 'Hoàn toàn bình thường với Web App độc lập! Chỉ cần bấm «Cài đặt» góc trên phải → nhập mật mã mở khóa iPhone → bấm «Cài đặt» lần 2 → bấm «Xong».',
              buildMockup: () => renderMockRow(`⚠️ ${tr('Chưa được ký')} → ${tr('Góc trên phải')}`, `${tr('Cài đặt')} · ${tr('BẤM ĐÂY')}`),
            },
            {
              title: 'Nếu không thấy dòng «Đã tải về hồ sơ» ở đầu Cài đặt:',
              desc: 'Vào Cài đặt → Cài đặt chung → Quản lý VPN & Thiết bị → bấm vào hồ sơ Bi Novel Studio để cài đặt.',
              buildMockup: () => renderMockRow(`⚙️ ${tr('Cài đặt chung')} → ${tr('Quản lý VPN & Thiết bị')}`, tr('BẤM ĐÂY')),
            },
          ],
        },
        {
          id: 'ios_ipa',
          label: '📦 Nếu cài file .IPA (Sideload)',
          steps: [
            {
              title: 'Nút 1: Tin cậy ứng dụng nhà phát triển',
              desc: 'Khi mở file .IPA bị báo «Nhà phát triển không được tin cậy», hãy vào Cài đặt → Cài đặt chung → Quản lý VPN & Thiết bị → chọn chứng chỉ → bấm «Tin cậy».',
              buildMockup: () => renderMockRow(`⚙️ ${tr('Quản lý VPN & Thiết bị')} → ${tr('Chứng chỉ')}`, `${tr('Tin cậy')} · ${tr('BẤM ĐÂY')}`),
            },
            {
              title: 'Nút 2 (iOS 16+): Bật «Chế độ nhà phát triển»',
              desc: 'Vào Cài đặt → Quyền riêng tư & Bảo mật → cuộn xuống cuối chọn «Chế độ nhà phát triển» → Gạt BẬT và khởi động lại máy theo yêu cầu.',
              buildMockup: () => renderToggleMock(`${tr('Quyền riêng tư & Bảo mật')} → ${tr('Chế độ nhà phát triển')}`, tr('GẠT BẬT'), false),
            },
          ],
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
          desc: 'Tải BiNovelStudio-Windows-App.zip về máy, nhấp chuột phải chọn «Extract All / Giải nén tại đây».',
          buildMockup: () => renderMockRow('🗜️ BiNovelStudio-Windows-App.zip', tr('Giải nén (Extract)')),
        },
        {
          title: 'Bước 2: Bấm đúp «Tao_Loi_Tat_Desktop.bat» để ghim ra màn hình chính',
          desc: 'Tạo biểu tượng Bi Novel Studio ngay ngoài Desktop Windows — chỉ cần làm đúng 1 lần!',
          buildMockup: () => renderMockRow('📌 Tao_Loi_Tat_Desktop.bat', tr('BẤM ĐÚP')),
        },
        {
          title: 'Bước 3: Mở «Bi_Novel_Studio_App.vbs» (hoặc biểu tượng Desktop)',
          desc: 'Mở cửa sổ ứng dụng độc lập gọn đẹp, không hiện cửa sổ đen và tự báo cập nhật bản mới!',
          buildMockup: () => renderMockRow('🖥️ Bi Novel Studio Desktop App', tr('SẴN SÀNG'), 'emerald'),
        },
      ],
      unblockTitle: '🛡️ Gặp màn hình xanh «Windows protected your PC» (SmartScreen)?',
      unblockTabs: [
        {
          id: 'win_smartscreen',
          label: '🪟 Mở khóa Windows SmartScreen (2 chạm)',
          steps: [
            {
              title: 'Nút 1: Bấm chữ gạch chân «More info» (Thông tin khác)',
              desc: 'Windows SmartScreen thường cảnh báo với mọi tệp tiện ích cá nhân mới tạo. Hãy bấm vào dòng chữ «More info» (Thông tin khác) ở bên trái hộp thoại xanh.',
              buildMockup: () => renderMockRow(`🛡️ Windows protected your PC → ${tr('Thông tin khác')} (More info)`, tr('BẤM ĐÂY')),
            },
            {
              title: 'Nút 2: Bấm nút «Run anyway» (Vẫn chạy)',
              desc: 'Nút «Run anyway» (Vẫn chạy) sẽ hiện ra ở góc dưới cùng — bấm vào đó 1 lần duy nhất để mở ứng dụng!',
              buildMockup: () => renderMockRow(`✅ ${tr('Vẫn chạy')} (Run anyway)`, tr('BẤM ĐÂY'), 'emerald'),
            },
          ],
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
          buildMockup: () => renderMockRow('🗜️ BiNovelStudio-macOS-App.zip', tr('Mở trong Finder')),
        },
        {
          title: 'Bước 2: Nhấp chuột phải «Bi Novel Studio.command» → Chọn «Open»',
          desc: 'Ở lần mở đầu tiên, nhấp chuột phải → Open (Mở) để macOS xác nhận chạy ứng dụng ở cửa sổ riêng.',
          buildMockup: () => renderMockRow('🍏 Bi Novel Studio.command', tr('Chuột phải → Open')),
        },
        {
          title: 'Bước 3: Ghim vào thanh Dock để mở 1 chạm',
          desc: 'Kéo biểu tượng ứng dụng vào Dock phía dưới màn hình Mac — tự đồng bộ phiên bản web mới nhất!',
          buildMockup: () => renderMockRow(`✨ ${tr('Đã ghim trên Dock macOS')}`, tr('1 CHẠM MỞ'), 'emerald'),
        },
      ],
      unblockTitle: '🛡️ Gặp chặn macOS Gatekeeper («Nhà phát triển chưa xác định»)?',
      unblockTabs: [
        {
          id: 'mac_gatekeeper',
          label: '🍏 Mở khóa Gatekeeper trên Mac (2 cách)',
          steps: [
            {
              title: 'Cách 1 (Nhanh nhất): Chuột phải (Control + Click) → chọn «Open» (Mở)',
              desc: 'Thay vì bấm đúp, hãy bấm chuột phải vào tệp → chọn «Open» → bấm tiếp nút «Open» trên hộp thoại xác nhận.',
              buildMockup: () => renderMockRow(`🖱️ ${tr('Chuột phải vào tệp')} → Open`, `${tr('Mở')} · ${tr('BẤM ĐÂY')}`),
            },
            {
              title: 'Cách 2 (macOS Sequoia/Sonoma): Mở Cài đặt hệ thống → Quyền riêng tư & Bảo mật',
              desc: 'Vào  System Settings → Privacy & Security → cuộn xuống phần Security sẽ thấy tên Bi Novel Studio → bấm nút «Open Anyway» (Vẫn mở).',
              buildMockup: () => renderMockRow(`⚙️ System Settings → Privacy & Security`, `Open Anyway · ${tr('BẤM ĐÂY')}`),
            },
          ],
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
          buildMockup: () => renderMockRow('🗜️ BiNovelStudio-Linux-App.zip', 'unzip'),
        },
        {
          title: 'Bước 2: Cấp quyền chạy cho tệp khởi động',
          desc: 'Chạy lệnh chmod +x launch-bi-novel-studio.sh (hoặc nhấp chuột phải → Properties → Allow executing file as program).',
          buildMockup: () => renderMockRow('chmod +x launch-bi-novel-studio.sh', tr('CHẠY 1 LẦN')),
        },
        {
          title: 'Bước 3: Chạy ứng dụng hoặc thêm vào Menu Applications',
          desc: 'Mở ./launch-bi-novel-studio.sh hoặc chép BiNovelStudio.desktop vào ~/.local/share/applications/ để hiện trong menu ứng dụng.',
          buildMockup: () => renderMockRow('🐧 BiNovelStudio.desktop', tr('MỞ NGAY'), 'emerald'),
        },
      ],
      unblockTitle: '🛡️ Nếu bấm đúp tệp trên Linux không chạy (thiếu quyền thực thi)?',
      unblockTabs: [
        {
          id: 'linux_perm',
          label: '🐧 Cấp quyền chạy tệp trên Linux',
          steps: [
            {
              title: 'Cách 1 (Chuột phải, không cần dòng lệnh):',
              desc: 'Nhấp chuột phải vào launch-bi-novel-studio.sh → chọn Properties (Thuộc tính) → thẻ Permissions (Quyền) → tích bật «Allow executing file as program».',
              buildMockup: () => renderToggleMock('Properties → Permissions → Allow executing file as program', tr('GẠT BẬT'), false),
            },
            {
              title: 'Cách 2 (Với lối tắt .desktop trên Ubuntu GNOME):',
              desc: 'Nhấp chuột phải vào tệp BiNovelStudio.desktop → chọn «Allow Launching» (Cho phép khởi chạy) để hiện biểu tượng đầy đủ.',
              buildMockup: () => renderMockRow('🖱️ BiNovelStudio.desktop → Allow Launching', tr('BẤM ĐÂY'), 'emerald'),
            },
          ],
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
      NS.utils?.showToast?.(`📥 ${tr('Đang tải')} ${fileName || 'ứng dụng'}...`, 'success', 3000);
    } catch (_e) {
      try { global.open(url, '_blank', 'noopener'); } catch (_e2) {}
    }
  }

  function detectDefaultUnblockTab(pf) {
    const tabs = pf?.unblockTabs || [];
    if (!tabs.length) return '';
    if (pf.id === 'android') {
      const ua = String(global.navigator?.userAgent || '');
      return /samsung|sm-|galaxy/i.test(ua) ? 'samsung' : tabs[0].id;
    }
    return tabs[0].id;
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

    let activeUnblockId = detectDefaultUnblockTab(pf);
    const close = () => modal.remove();

    const renderBody = () => {
      const stepsHtml = pf.steps
        .map(
          (st, idx) => `
          <div class="p-3.5 rounded-2xl border border-zinc-800 bg-zinc-900/90 space-y-2">
            <div class="text-xs sm:text-sm font-extrabold ${idx === 0 ? 'text-amber-300' : idx === 1 ? 'text-emerald-300' : 'text-sky-300'} leading-snug break-words">${esc(tr(st.title))}</div>
            <p class="text-xs text-zinc-300 leading-relaxed break-words">${esc(tr(st.desc))}</p>
            ${typeof st.buildMockup === 'function' ? st.buildMockup() : (st.mockup || '')}
          </div>`
        )
        .join('');

      const uTabs = pf.unblockTabs || [];
      const curTab = uTabs.find((t) => t.id === activeUnblockId) || uTabs[0] || null;
      const unblockHtml = curTab
        ? `
          <div id="v212-unblock-guide-box" data-at-id="v212-unblock-guide-${pf.id}" class="p-3.5 rounded-2xl border-2 border-amber-400/55 bg-amber-950/20 space-y-3">
            <div class="text-xs sm:text-sm font-extrabold text-amber-200 leading-snug break-words">${esc(tr(pf.unblockTitle || '🛡️ Hướng dẫn mở khóa khi bị chặn cài đặt'))}</div>
            ${uTabs.length > 1 ? `
              <div class="flex flex-wrap items-center gap-1.5">
                ${uTabs.map((t) => `
                  <button type="button" data-v212-unblock-tab="${esc(t.id)}" data-at-id="btn-v212-unblock-${esc(t.id)}" class="px-3 py-1.5 min-h-[34px] rounded-xl border text-xs font-bold cursor-pointer transition ${t.id === curTab.id ? 'border-amber-400 bg-amber-500/30 text-amber-100' : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500'}">${esc(tr(t.label))}</button>
                `).join('')}
              </div>
            ` : ''}
            <div class="space-y-2.5">
              ${curTab.steps.map((us) => `
                <div class="p-3 rounded-xl border border-zinc-800 bg-zinc-950/85 space-y-2">
                  <div class="text-xs font-extrabold text-emerald-300 leading-snug break-words">${esc(tr(us.title))}</div>
                  <p class="text-[11.5px] text-zinc-300 leading-relaxed break-words">${esc(tr(us.desc))}</p>
                  ${typeof us.buildMockup === 'function' ? us.buildMockup() : ''}
                </div>
              `).join('')}
            </div>
          </div>`
        : '';

      modal.innerHTML = `
        <div class="w-full max-w-xl max-h-[92dvh] rounded-2xl border-2 border-emerald-500/55 bg-zinc-950 text-zinc-100 shadow-2xl flex flex-col overflow-hidden">
          <div class="px-4 py-3 border-b border-zinc-800 bg-gradient-to-r from-emerald-950/75 via-zinc-900 to-indigo-950/60 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div class="flex items-center gap-2 min-w-0 flex-1">
              <span class="text-2xl shrink-0">${pf.icon}</span>
              <div class="min-w-0">
                <div class="font-extrabold text-sm text-emerald-200 leading-tight break-words">${esc(tr(pf.title))}</div>
                <div class="text-[11px] text-zinc-400 break-words">${esc(tr(pf.badge))}</div>
              </div>
            </div>
            <button type="button" id="btn-v210-pf-close-x" class="px-3 py-1.5 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer shrink-0">✕ ${esc(tr('Đóng'))}</button>
          </div>

          <div class="p-4 overflow-y-auto flex-1 min-h-0 space-y-3">
            ${stepsHtml}
            ${unblockHtml}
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
      modal.querySelectorAll('[data-v212-unblock-tab]').forEach((tb) => {
        tb.addEventListener('click', () => {
          activeUnblockId = tb.getAttribute('data-v212-unblock-tab') || activeUnblockId;
          renderBody();
          modal.querySelector('#v212-unblock-guide-box')?.scrollIntoView?.({ block: 'nearest' });
        });
      });
    };

    modal.addEventListener('click', (ev) => { if (ev.target === modal) close(); });
    document.body.appendChild(modal);
    renderBody();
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
            { id: 'android', icon: '🤖', title: 'Bản Android (.APK)', badge: '1 chạm cài đặt', desc: 'Tệp .APK cài trực tiếp trên điện thoại Android, kèm hướng dẫn mở khóa từng nút (Samsung, Xiaomi, Oppo...).', cls: 'border-emerald-400/70 bg-emerald-950/35 hover:border-emerald-300' },
            { id: 'ios', icon: '🍎', title: 'Bản iOS (iPhone / iPad)', badge: '.mobileconfig / Safari', desc: 'Cài biểu tượng ra màn hình chính iPhone/iPad như App gốc, hỗ trợ toàn màn hình & tự cập nhật.', cls: 'border-sky-400/70 bg-sky-950/35 hover:border-sky-300' },
            { id: 'pc', icon: '💻', title: 'Bản Máy Tính PC', badge: 'Windows · macOS · Linux', desc: 'Chọn đúng hệ điều hành máy tính của bạn (Windows, macOS hoặc Linux) để tải bản .ZIP 1 chạm.', cls: 'border-indigo-400/70 bg-indigo-950/35 hover:border-indigo-300' },
          ];

      modal.innerHTML = `
        <div class="w-full max-w-3xl max-h-[92dvh] rounded-2xl border-2 border-emerald-500/50 bg-zinc-950 text-zinc-100 shadow-2xl flex flex-col overflow-hidden">
          <div class="px-4 py-3.5 border-b border-zinc-800 bg-zinc-900/95 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div class="min-w-0 flex-1">
              <div class="font-extrabold text-sm sm:text-base text-emerald-300 break-words">
                ${isPc ? `💻 ${esc(tr('Tải Ứng Dụng Bản Máy Tính PC (Windows · macOS · Linux)'))}` : `📥 ${esc(tr('Tải Ứng Dụng Bi Novel Studio (Android · iOS · PC)'))}`}
              </div>
              <div class="text-[11px] text-zinc-400 mt-0.5 break-words">${esc(tr('Mọi bản cập nhật mới nhất trên web đều tự động đồng bộ đầy đủ cho cả 3 nền tảng!'))}</div>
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
                : `<button type="button" id="btn-v212-check-ota-now" data-at-id="btn-v212-check-ota-now" class="px-3 py-2 min-h-[38px] rounded-xl border border-emerald-500/50 bg-emerald-950/40 hover:bg-emerald-900/55 text-emerald-200 font-bold text-xs cursor-pointer">🔄 ${esc(tr('Kiểm tra cập nhật bản mới'))}</button>`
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
      modal.querySelector('#btn-v212-check-ota-now')?.addEventListener('click', () => {
        NS.appOtaUpdater?.checkForUpdate?.({ manual: true, silent: false });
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
