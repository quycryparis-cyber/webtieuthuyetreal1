#!/usr/bin/env node
/**
 * ============================================================================
 * 📱 TẠO HỒ SƠ CÀI APP iOS TỰ ĐỒNG BỘ (.mobileconfig — APPLE WEB CLIP)
 * (scripts/generate-ios-mobileconfig.mjs)
 * ============================================================================
 * Tạo tệp `BiNovelStudio-iOS-AutoSync.mobileconfig` chính chuẩn Apple:
 *   - Nhúng sẵn biểu tượng HD (assets/app-icon-192.png) ở dạng Base64.
 *   - Mở toàn màn hình không thanh địa chỉ Safari (FullScreen: true).
 *   - Trỏ thẳng về https://quycryparis-cyber.github.io/webtieuthuyetreal1/
 *     nên MỌI bản cập nhật mới sau này đều TỰ ĐỘNG ĐỒNG BỘ 100%, không hết hạn,
 *     không cần cài lại, không cần Apple Developer $99/năm hay AltStore!
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CODE_ROOT = path.resolve(__dirname, '..');
const WORKSPACE_ROOT = path.resolve(CODE_ROOT, '..', '..');

const LIVE_URL = 'https://quycryparis-cyber.github.io/webtieuthuyetreal1/?app=ios';
const ICON_PATH = path.join(CODE_ROOT, 'assets', 'app-icon-192.png');

const outDirArg = process.argv[2];
const OUT_DIR = outDirArg
  ? path.resolve(outDirArg)
  : path.join(WORKSPACE_ROOT, 'Mobile_App_Installers');

fs.mkdirSync(OUT_DIR, { recursive: true });

if (!fs.existsSync(ICON_PATH)) {
  console.error(`❌ Không tìm thấy icon tại: ${ICON_PATH}`);
  process.exit(1);
}

const iconB64 = fs.readFileSync(ICON_PATH).toString('base64');
const iconB64Wrapped = iconB64.replace(/(.{76})/g, '$1\n\t\t\t');

const mobileConfigXml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
\t<key>PayloadContent</key>
\t<array>
\t\t<dict>
\t\t\t<key>FullScreen</key>
\t\t\t<true/>
\t\t\t<key>Icon</key>
\t\t\t<data>
\t\t\t${iconB64Wrapped}
\t\t\t</data>
\t\t\t<key>IgnoreManifestScope</key>
\t\t\t<false/>
\t\t\t<key>IsRemovable</key>
\t\t\t<true/>
\t\t\t<key>Label</key>
\t\t\t<string>Tiểu Thuyết Bi</string>
\t\t\t<key>PayloadDescription</key>
\t\t\t<string>Cài đặt Sổ Tay Tiểu Thuyết Của Bi toàn màn hình trên iPhone/iPad — tự động đồng bộ mọi bản cập nhật mới nhất.</string>
\t\t\t<key>PayloadDisplayName</key>
\t\t\t<string>Sổ Tay Tiểu Thuyết Bi (App iOS)</string>
\t\t\t<key>PayloadIdentifier</key>
\t\t\t<string>com.maihaidang.binovelstudio.webclip.v1</string>
\t\t\t<key>PayloadType</key>
\t\t\t<string>com.apple.webClip.managed</string>
\t\t\t<key>PayloadUUID</key>
\t\t\t<string>A9E4C1B2-58F0-4E7D-9B31-1990B1C0DE01</string>
\t\t\t<key>PayloadVersion</key>
\t\t\t<integer>1</integer>
\t\t\t<key>Precomposed</key>
\t\t\t<true/>
\t\t\t<key>URL</key>
\t\t\t<string>${LIVE_URL}</string>
\t\t</dict>
\t</array>
\t<key>PayloadDescription</key>
\t<string>Cài đặt Sổ Tay Tiểu Thuyết Của Bi thành ứng dụng độc lập toàn màn hình trên iPhone / iPad. Mọi bản nâng cấp trên web đều tự động đồng bộ mà không cần cài lại!</string>
\t<key>PayloadDisplayName</key>
\t<string>Sổ Tay Tiểu Thuyết Của Bi (Auto-Sync)</string>
\t<key>PayloadIdentifier</key>
\t<string>com.maihaidang.binovelstudio.profile</string>
\t<key>PayloadOrganization</key>
\t<string>Mai Hải Đăng (Bi Novel Studio)</string>
\t<key>PayloadRemovalDisallowed</key>
\t<false/>
\t<key>PayloadType</key>
\t<string>Configuration</string>
\t<key>PayloadUUID</key>
\t<string>F7D2E9A1-84C3-41B5-A026-1990B1C0DE00</string>
\t<key>PayloadVersion</key>
\t<integer>1</integer>
</dict>
</plist>
`;

const outConfigPath = path.join(OUT_DIR, 'BiNovelStudio-iOS-AutoSync.mobileconfig');
fs.writeFileSync(outConfigPath, mobileConfigXml, 'utf8');

const guideText = `===============================================================================
📱 HƯỚNG DẪN CÀI APP "SỔ TAY TIỂU THUYẾT CỦA BI" LÊN ĐIỆN THOẠI (TỰ ĐỒNG BỘ)
===============================================================================
Địa chỉ máy chủ đồng bộ tự động:
  ${LIVE_URL}

MỌI BẢN CẬP NHẬT MỚI TRÊN WEB (v199, v200, v201...) SẼ TỰ ĐỘNG ĐỒNG BỘ NGAY
TRONG ỨNG DỤNG MÀ KHÔNG CẦN TẢI HAY CÀI ĐẶT LẠI!

-------------------------------------------------------------------------------
1. ĐIỆN THOẠI ANDROID (.APK)
-------------------------------------------------------------------------------
  • Tệp cài đặt: BiNovelStudio-Android-AutoSync.apk
  • Cách cài (3 bước):
    1) Mở Google Drive trên điện thoại Android → tải tệp BiNovelStudio-Android-AutoSync.apk.
    2) Chạm mở tệp → nếu máy hỏi quyền "Cài đặt ứng dụng không rõ nguồn gốc"
       thì gạt Cho phép → bấm Cài đặt (Install).
    3) Mở ứng dụng "Sổ Tay Tiểu Thuyết Bi" ngay trên màn hình chính!
  • Tích hợp sẵn quyền Camera (ĐăngScammer), Micro (Giọng Đăng), Lưu file (PDF/DOCX)
    và tự cập nhật mỗi khi web có bản mới.

-------------------------------------------------------------------------------
2. ĐIỆN THOẠI iPHONE / iPAD (iOS)
-------------------------------------------------------------------------------
  ★ CÁCH DỄ NHẤT — KHUYÊN DÙNG (2 chạm, KHÔNG bao giờ hết hạn, KHÔNG cần máy tính):
    • Tệp cài đặt: BiNovelStudio-iOS-AutoSync.mobileconfig
    • Cách cài:
      1) Mở tệp BiNovelStudio-iOS-AutoSync.mobileconfig bằng Safari trên iPhone/iPad
         (nếu mở từ Google Drive hãy bấm nút Chia sẻ / Mở trong Safari) → bấm Cho phép (Allow).
      2) Vào Cài đặt (Settings) → chọn mục "Đã tải về hồ sơ" (Profile Downloaded) ngay trên cùng
         → bấm Cài đặt (Install) → nhập mật mã máy → Xong!
      3) Biểu tượng "Tiểu Thuyết Bi" xuất hiện ngay trên Màn hình chính, mở toàn màn hình
         như app gốc (không thanh Safari) và TỰ ĐỒNG BỘ MỌI BẢN CẬP NHẬT MÃI MÃI!

  • Tùy chọn nâng cao (tệp .IPA thuần cho AltStore / Sideloadly / Xcode):
    • Tệp: BiNovelStudio-iOS-Unsigned.ipa (dành cho người dùng có AltStore/Sideloadly).
===============================================================================
`;

fs.writeFileSync(path.join(OUT_DIR, 'Huong_Dan_Cai_App_Android_va_iOS.txt'), guideText, 'utf8');
console.log(`✅ Đã tạo thành công: ${outConfigPath} (${fs.statSync(outConfigPath).size} bytes)`);
