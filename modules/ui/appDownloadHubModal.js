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

  const LIVE_WEB_URL =
    NS.runtimeOriginConfig?.getShareableWebUrl?.() ||
    NS.runtimeOriginConfig?.PRIMARY_CANONICAL_URL ||
    'https://webtieuthuyetdang.id.vn/';
  const ANDROID_APK_URL = 'https://github.com/quycryparis-cyber/webtieuthuyetreal1/releases/download/mobile-latest/BiNovelStudio-Android-AutoSync.apk';
  const VOICE_ENGINE_BUNDLE_URL = './downloads/BiNovel-GiongDang-VoiceEngine-Full-Installer.zip';
  const VOICE_ENGINE_MANIFEST_URL = './downloads/voice_engine_manifest.json';

  function detectIosNonSafariBrowser() {
    const ua = String(global.navigator?.userAgent || '');
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    if (!isIos) return { isIos: false, isNonSafari: false, browserName: '' };
    const isNonSafari = /CriOS|FxiOS|EdgiOS|Zalo|FBAN|FBAV|Brave|OPiOS/i.test(ua);
    let browserName = 'trình duyệt ngoài Safari';
    if (/CriOS/i.test(ua)) browserName = 'Chrome';
    else if (/Brave/i.test(ua)) browserName = 'Brave';
    else if (/Zalo/i.test(ua)) browserName = 'Zalo';
    else if (/FBAN|FBAV/i.test(ua)) browserName = 'Facebook';
    else if (/EdgiOS/i.test(ua)) browserName = 'Edge';
    else if (/FxiOS/i.test(ua)) browserName = 'Firefox';
    return { isIos, isNonSafari, browserName };
  }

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
          title: 'Bước 2: Gỡ bản thử nghiệm cũ (chỉ 1 lần) → Mở tệp .APK & chọn «Cài đặt»',
          desc: 'Nếu trước đây bạn từng cài bản APK thử nghiệm bị báo «Ứng dụng chưa được cài đặt», hãy gỡ bản cũ 1 lần duy nhất rồi mở tệp mới tải (từ v229 trở đi đã khóa chứng chỉ cố định vĩnh viễn và tự tạo thư mục Documents/00_App_Dang).',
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
      title: 'Bản iOS (iPhone / iPad — Safari PWA 2 Chạm)',
      fileName: 'BiNovelStudio-iOS-AutoSync.mobileconfig',
      downloadUrl: './downloads/BiNovelStudio-iOS-AutoSync.mobileconfig',
      badge: 'iOS 14+ · Không bao giờ bị Apple chặn',
      accent: 'sky',
      isIosSafariPrimary: true,
      steps: [
        {
          title: 'Bước 1: Mở đúng trang này bằng trình duyệt Safari trên iPhone / iPad',
          desc: 'Chế độ chuẩn của Apple (Safari PWA Native) chạy toàn màn hình không thanh địa chỉ, không cảnh báo hồ sơ chưa ký và tự đồng bộ mọi bản cập nhật mới nhất!',
          buildMockup: () => renderMockRow(`🧭 Safari → ${LIVE_WEB_URL}`, tr('MỞ BẰNG SAFARI'), 'emerald'),
        },
        {
          title: 'Bước 2: Bấm nút Chia sẻ (↑) ở thanh dưới cùng Safari',
          desc: 'Chạm vào biểu tượng hình vuông có mũi tên hướng lên (↑) nằm chính giữa thanh dưới của Safari.',
          buildMockup: () => renderMockRow(`⬆️ ${tr('Nút Chia sẻ (Share)')}`, tr('BẤM ĐÂY')),
        },
        {
          title: 'Bước 3: Cuộn xuống chọn «Thêm vào Màn hình chính» → Bấm «Thêm»',
          desc: 'Biểu tượng Bi Novel Studio xuất hiện ngay ngoài Màn hình chính iPhone/iPad như App gốc, 0 bị thu hồi chứng chỉ vĩnh viễn!',
          buildMockup: () => renderMockRow(`➕ ${tr('Thêm vào Màn hình chính')}`, `${tr('Thêm')} ✓`, 'emerald'),
        },
      ],
      unblockTitle: '🔧 Tùy chọn kỹ thuật nâng cao (Sideload .mobileconfig / .IPA)',
      unblockTabs: [
        {
          id: 'ios_profile',
          label: '🍎 Hồ sơ .mobileconfig (Phụ)',
          steps: [
            {
              title: 'Chỉ dùng nếu muốn cài qua hồ sơ cấu hình Apple:',
              desc: 'Bấm nút tải .mobileconfig bên dưới → Mở Cài đặt → Đã tải về hồ sơ (hoặc Cài đặt chung → Quản lý VPN & Thiết bị) → Cài đặt → Nhập mật mã.',
              buildMockup: () => renderMockRow(`⚙️ ${tr('Cài đặt chung')} → ${tr('Quản lý VPN & Thiết bị')}`, `${tr('Cài đặt')} · ${tr('BẤM ĐÂY')}`),
            },
          ],
        },
        {
          id: 'ios_ipa',
          label: '📦 File .IPA (AltStore / Sideloadly)',
          steps: [
            {
              title: 'Tin cậy ứng dụng & bật Chế độ nhà phát triển (iOS 16+):',
              desc: 'Vào Cài đặt → Cài đặt chung → Quản lý VPN & Thiết bị → chọn chứng chỉ → Tin cậy; sau đó bật Quyền riêng tư & Bảo mật → Chế độ nhà phát triển.',
              buildMockup: () => renderToggleMock(`${tr('Quyền riêng tư & Bảo mật')} → ${tr('Chế độ nhà phát triển')}`, tr('GẠT BẬT'), false),
            },
          ],
        },
      ],
    },
    pc_voice_engine: {
      id: 'pc_voice_engine',
      icon: '🎙️',
      title: 'Trọn Bộ Trình Xử Lý Giọng Nói (~2,7 GB · Tự Cập Nhật)',
      fileName: 'BiNovel-GiongDang-VoiceEngine-Full-Installer.zip',
      downloadUrl: VOICE_ENGINE_BUNDLE_URL,
      badge: 'Tùy chọn PC · Tự đồng bộ bản mới nhất',
      accent: 'emerald',
      parentPc: true,
      steps: [
        {
          title: 'Bước 1: Bấm «Tải về ngay (1 chạm)» tải gói cài đặt bản mới nhất',
          desc: 'Tệp .ZIP luôn chứa sẵn mã nguồn Trạm Đọc Giọng Đăng phiên bản mới nhất (kèm OpenVoice v2 In-Memory, Vi nhịp điệu người thật & cầu chì ngoại tuyến).',
          buildMockup: () => renderMockRow('🎙️ BiNovel-GiongDang-VoiceEngine-Full-Installer.zip', tr('BẤM TẢI XUỐNG'), 'emerald'),
        },
        {
          title: 'Bước 2: Giải nén & bấm chạy «CaiDat_va_CapNhat_GiongDang_2.7GB.bat»',
          desc: 'Lần đầu tự tải đủ bộ AI mã nguồn mở (~2,7 GB) chạy 100% nội bộ trên máy tính. Những lần cập nhật phiên bản mới sau này tự giữ nguyên 2,7 GB cũ và chỉ nâng cấp mã lõi trong ~5 giây!',
          buildMockup: () => renderMockRow('🚀 CaiDat_va_CapNhat_GiongDang_2.7GB.bat', tr('BẤM ĐÚP')),
        },
        {
          title: 'Bước 3: Không muốn tải 2,7 GB? Dùng Máy Chủ GPU Miễn Phí Google Colab!',
          desc: 'Gói này hoàn toàn tùy chọn — nếu dùng điện thoại hoặc máy ít dung lượng, bạn chỉ cần bật «☁️ Máy Chủ GPU Miễn Phí (Colab)» ngay trong Mod 55 (0 MB cài đặt).',
          buildMockup: () => renderMockRow(`✅ ${tr('Trạm Đọc Giọng Đăng Siêu Tốc sẵn sàng')}`, tr('MỞ NGAY'), 'emerald'),
        },
      ],
      unblockTitle: '🛡️ Gặp cảnh báo Windows SmartScreen khi chạy tệp .BAT?',
      unblockTabs: [
        {
          id: 'win_voice_smartscreen',
          label: '🪟 Mở khóa Windows SmartScreen',
          steps: [
            {
              title: 'Bấm «More info» (Thông tin thêm) → «Run anyway» (Vẫn chạy)',
              desc: 'Vì đây là bộ cài mã nguồn mở miễn phí, Windows hỏi xác nhận lần đầu — chỉ cần bấm More info rồi Run anyway.',
              buildMockup: () => renderMockRow('🛡️ Windows protected your PC → More info', 'Run anyway · BẤM ĐÂY'),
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

  async function triggerIosMobileconfigInstall(url, fileName) {
    // v241: Trên GitHub Pages tệp .mobileconfig trả MIME application/octet-stream và thuộc tính download
    // làm iOS Safari lưu chết vào ứng dụng Tệp thay vì bật bảng "Cho phép tải hồ sơ cấu hình".
    // Đóng gói Blob đúng chuẩn MIME Apple `application/x-apple-aspen-config` & điều hướng trực tiếp!
    try {
      const resp = await fetch(url, { cache: 'no-cache' });
      if (resp.ok) {
        const xmlText = await resp.text();
        if (xmlText && xmlText.includes('<plist')) {
          const blob = new Blob([xmlText], { type: 'application/x-apple-aspen-config' });
          const blobUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = blobUrl;
          // KHÔNG gắn a.download trên iOS Safari để iOS tự nhận dạng hồ sơ cấu hình!
          if (!/iPhone|iPad|iPod/i.test(String(global.navigator?.userAgent || ''))) {
            a.download = fileName || 'BiNovelStudio-iOS-AutoSync.mobileconfig';
          }
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => { try { URL.revokeObjectURL(blobUrl); } catch (_e) {} }, 25000);
          NS.utils?.showToast?.(tr('Đang tải hồ sơ iOS (.mobileconfig) — bấm Cho phép rồi mở Cài đặt → Đã tải về hồ sơ!'), 'success', 6500);
          return;
        }
      }
    } catch (_eFetch) {}
    try {
      global.location.assign(url);
    } catch (_eNav) {
      triggerOneTapDownload(url, fileName);
    }
  }

  function triggerOneTapDownload(url, fileName) {
    if (/\.mobileconfig$/i.test(String(fileName || url || ''))) {
      triggerIosMobileconfigInstall(url, fileName);
      return;
    }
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
      NS.utils?.showToast?.(`${tr('Đang tải')} ${fileName || 'ứng dụng'}...`, 'success', 3000);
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

      const iosUa = pf.isIosSafariPrimary ? detectIosNonSafariBrowser() : { isIos: false, isNonSafari: false, browserName: '' };
      const iosNonSafariBanner = pf.isIosSafariPrimary && iosUa.isNonSafari
        ? `
          <div id="v229-ios-non-safari-banner" data-at-id="v229-ios-non-safari-banner" class="p-3.5 rounded-2xl border-2 border-amber-400 bg-amber-950/35 space-y-2">
            <div class="text-xs sm:text-sm font-extrabold text-amber-200 leading-snug">⚠️ ${esc(tr('Bạn đang mở bằng trình duyệt ngoài Safari trên iPhone/iPad!'))}</div>
            <p class="text-[11.5px] text-zinc-200 leading-relaxed">${esc(tr('Apple chỉ cho phép thêm App toàn màn hình từ Safari. Bấm nút dưới để sao chép liên kết rồi dán vào Safari mở lên là cài xong trong 2 chạm:'))}</p>
            <button type="button" id="btn-v229-copy-safari-link" data-at-id="btn-v229-copy-safari-link" class="w-full px-3.5 py-2.5 min-h-[40px] rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-extrabold text-xs cursor-pointer">📋 ${esc(tr('Sao chép liên kết để mở bằng Safari'))}</button>
          </div>`
        : '';

      const uTabs = pf.unblockTabs || [];
      const curTab = uTabs.find((t) => t.id === activeUnblockId) || uTabs[0] || null;
      const unblockInnerHtml = curTab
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
      const unblockHtml = pf.isIosSafariPrimary && unblockInnerHtml
        ? `<details class="rounded-2xl border border-zinc-700 bg-zinc-900/60 p-2.5"><summary class="text-xs font-bold text-zinc-300 cursor-pointer select-none px-1 py-1">${esc(tr('🔧 Tùy chọn kỹ thuật nâng cao (Sideload .mobileconfig / .IPA)'))}</summary><div class="mt-2.5">${unblockInnerHtml}</div></details>`
        : unblockInnerHtml;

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
            ${iosNonSafariBanner}
            ${stepsHtml}
            ${unblockHtml}
          </div>

          <div class="px-4 py-3 border-t border-zinc-800 bg-zinc-950 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <button type="button" id="btn-v210-pf-back" class="px-3.5 py-2.5 min-h-[40px] rounded-xl border border-zinc-600 bg-zinc-900 hover:bg-zinc-800 text-zinc-100 font-bold text-xs cursor-pointer">← ${esc(tr('Quay lại'))}</button>
            <div class="flex flex-wrap items-center gap-2 ml-auto">
              <button type="button" id="btn-v210-pf-close" class="px-3.5 py-2.5 min-h-[40px] rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer">✕ ${esc(tr('Đóng'))}</button>
              ${pf.isIosSafariPrimary ? `<button type="button" id="btn-v241-ios-download-mobileconfig" data-at-id="btn-v241-ios-download-mobileconfig" class="px-4 py-2.5 min-h-[42px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs sm:text-sm shadow cursor-pointer">${esc(tr('Tải hồ sơ iOS (.mobileconfig)'))}</button>` : ''}
              <button type="button" id="btn-v210-pf-download-now" data-at-id="btn-v210-download-${pf.id}" class="bi-ai-prompt-pulse px-4 py-2.5 min-h-[42px] rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-extrabold text-xs sm:text-sm shadow-xl cursor-pointer">
                ${pf.isIosSafariPrimary ? esc(tr('Sao chép link mở Safari')) : esc(tr('Tải về ngay'))}
              </button>
            </div>
          </div>
        </div>
      `;

      modal.querySelector('#btn-v210-pf-close-x')?.addEventListener('click', close);
      modal.querySelector('#btn-v210-pf-close')?.addEventListener('click', close);
      modal.querySelector('#btn-v229-copy-safari-link')?.addEventListener('click', () => {
        navigator.clipboard?.writeText?.(LIVE_WEB_URL).catch(() => {});
        NS.utils?.showToast?.(tr('✅ Đã chép liên kết! Hãy mở Safari và dán vào thanh địa chỉ.'), 'success');
      });
      modal.querySelector('#btn-v210-pf-back')?.addEventListener('click', () => {
        close();
        if (typeof backFn === 'function') backFn();
        else openHubModal(pf.parentPc ? 'pc' : 'root');
      });
      modal.querySelector('#btn-v241-ios-download-mobileconfig')?.addEventListener('click', () => {
        triggerIosMobileconfigInstall(pf.downloadUrl, pf.fileName);
      });
      modal.querySelector('#btn-v210-pf-download-now')?.addEventListener('click', () => {
        if (pf.isIosSafariPrimary) {
          const fallbackCopy = () => {
            try {
              const ta = document.createElement('textarea');
              ta.value = LIVE_WEB_URL;
              ta.style.position = 'fixed';
              ta.style.opacity = '0';
              document.body.appendChild(ta);
              ta.select();
              document.execCommand('copy');
              ta.remove();
            } catch (_eC) {}
          };
          if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(LIVE_WEB_URL).catch(fallbackCopy);
          } else {
            fallbackCopy();
          }
          NS.utils?.showToast?.(tr('Đã chép liên kết Safari! Bấm Chia sẻ → Thêm vào Màn hình chính.'), 'success');
        } else {
          triggerOneTapDownload(pf.downloadUrl, pf.fileName);
        }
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
            { id: 'pc_voice_engine', icon: '🎙️', title: 'Trình Xử Lý Giọng Nói (~2,7 GB)', badge: 'Tùy chọn · Tự cập nhật', desc: 'Tải trọn bộ Trạm Đọc Giọng Đăng chạy 100% nội bộ trên máy tính, tự cập nhật mỗi khi có bản mới nhất.', cls: 'border-emerald-400/70 bg-emerald-950/35 hover:border-emerald-300' },
          ]
        : [
            { id: 'android', icon: '🤖', title: 'Bản Android (.APK)', badge: '1 chạm · SDK 34', desc: 'Tệp .APK cài trực tiếp trên Android (khóa chứng chỉ cố định, tự tạo Documents/00_App_Dang) + hướng dẫn mở khóa từng nút.', cls: 'border-emerald-400/70 bg-emerald-950/35 hover:border-emerald-300' },
            { id: 'ios', icon: '🍎', title: 'Bản iOS (Safari PWA 2 chạm)', badge: '0 bị Apple chặn', desc: 'Thêm ra Màn hình chính iPhone/iPad trực tiếp từ Safari — toàn màn hình, tự cập nhật bản mới, không cảnh báo hồ sơ.', cls: 'border-sky-400/70 bg-sky-950/35 hover:border-sky-300' },
            { id: 'pc', icon: '💻', title: 'Bản Máy Tính PC & Giọng Nói', badge: 'Win · Mac · Linux · 2,7GB', desc: 'Tải App cho Windows, macOS, Linux và gói Trình Xử Lý Giọng Nói (~2,7 GB) tự động đồng bộ bản mới nhất.', cls: 'border-indigo-400/70 bg-indigo-950/35 hover:border-indigo-300' },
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
            <div class="grid grid-cols-1 ${isPc ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3.5">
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
                ? `<button type="button" id="btn-v210-hub-back-root" class="px-3.5 py-2 min-h-[38px] rounded-xl border border-zinc-600 bg-zinc-900 hover:bg-zinc-800 text-zinc-100 font-bold text-xs cursor-pointer"><span>← </span><span>${esc(tr('Quay lại 3 nền tảng'))}</span></button>`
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
    const targetUrl = NS.runtimeOriginConfig?.getShareableWebUrl?.() || LIVE_WEB_URL;
    try {
      global.open(targetUrl, '_blank', 'noopener');
    } catch (_e) {
      global.location.href = targetUrl;
    }
  }

  const hubApi = Object.freeze({
    LIVE_WEB_URL,
    PLATFORMS,
    openHubModal,
    openPlatformGuideModal,
    openLiveWebVersion,
  });

  NS.appDownloadHub = hubApi;
  global.BiAppDownloadHub = hubApi;
})(typeof window !== 'undefined' ? window : globalThis);
