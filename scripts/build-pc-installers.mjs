/**
 * ============================================================================
 * 💻 SCRIPT TẠO BỘ CÀI APP MÁY TÍNH PC 3 HỆ ĐIỀU HÀNH (.ZIP: WINDOWS / MACOS / LINUX)
 * (scripts/build-pc-installers.mjs)
 * ============================================================================
 * Tự động tạo 3 gói `.zip` tự đồng bộ phiên bản web mới nhất (vNNN) cho:
 *   1) Windows: BiNovelStudio-Windows-App.zip (.bat + .vbs chạy ẩn không cửa sổ đen + tạo lối tắt Desktop)
 *   2) macOS:   BiNovelStudio-macOS-App.zip   (Bi Novel Studio.command + hướng dẫn 1 chạm)
 *   3) Linux:   BiNovelStudio-Linux-App.zip   (launch-bi-novel-studio.sh + BiNovelStudio.desktop)
 * Lưu đồng thời vào:
 *   • d:\1. VƯỢT KHÓ LIGHT NOVEL\PC_App_Installers\   (đồng bộ Google Drive)
 *   • d:\1. VƯỢT KHÓ LIGHT NOVEL\Code\Code true\downloads\ (tải 1 chạm trực tiếp trên Web & GitHub Pages!)
 * ============================================================================
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..');
const WORKSPACE_ROOT = path.resolve(APP_ROOT, '..', '..');
const PC_OUT_DIR = path.join(WORKSPACE_ROOT, 'PC_App_Installers');
const MOBILE_OUT_DIR = path.join(WORKSPACE_ROOT, 'Mobile_App_Installers');
const WEB_DOWNLOADS_DIR = path.join(APP_ROOT, 'downloads');
const LIVE_URL = 'https://quycryparis-cyber.github.io/webtieuthuyetreal1/?app=pc';

function detectVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'package.json'), 'utf8'));
    const m = String(pkg.version || '').match(/(\d+)/);
    if (m) return `v${m[1]}`;
  } catch {}
  try {
    const html = fs.readFileSync(path.join(APP_ROOT, 'index.html'), 'utf8');
    const m = html.match(/id="app-boot-splash-version"[^>]*>(v\d+)/i);
    if (m) return m[1];
  } catch {}
  return 'v210';
}

function zipDirectory(sourceDir, outZipPath) {
  fs.mkdirSync(path.dirname(outZipPath), { recursive: true });
  if (fs.existsSync(outZipPath)) fs.rmSync(outZipPath, { force: true });
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `Compress-Archive -Path '${sourceDir}\\*' -DestinationPath '${outZipPath}' -Force`,
    ],
    { stdio: 'inherit' }
  );
}

const version = detectVersion();
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bi-pc-installers-'));

try {
  fs.mkdirSync(PC_OUT_DIR, { recursive: true });
  fs.mkdirSync(WEB_DOWNLOADS_DIR, { recursive: true });

  // --------------------------------------------------------------------------
  // 1. WINDOWS (.zip)
  // --------------------------------------------------------------------------
  const winDir = path.join(tmpRoot, 'windows');
  fs.mkdirSync(winDir, { recursive: true });

  fs.writeFileSync(
    path.join(winDir, 'Mo_Bi_Novel_Studio.bat'),
    [
      '@echo off',
      'chcp 65001 >nul',
      `title Bi Novel Studio (${version}) - PC Desktop App`,
      `set "APP_URL=${LIVE_URL}&os=windows"`,
      'set "PROFILE_DIR=%LOCALAPPDATA%\\BiNovelStudioAppProfile"',
      'set "EDGE=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"',
      'if not exist "%EDGE%" set "EDGE=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"',
      'set "CHROME=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"',
      'if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"',
      'if exist "%CHROME%" (',
      '  start "" "%CHROME%" --app="%APP_URL%" --user-data-dir="%PROFILE_DIR%" --window-size=1366,860',
      '  exit /b 0',
      ')',
      'if exist "%EDGE%" (',
      '  start "" "%EDGE%" --app="%APP_URL%" --user-data-dir="%PROFILE_DIR%" --window-size=1366,860',
      '  exit /b 0',
      ')',
      'start "" "%APP_URL%"',
      'exit /b 0',
    ].join('\r\n'),
    'utf8'
  );

  fs.writeFileSync(
    path.join(winDir, 'Bi_Novel_Studio_App.vbs'),
    [
      'Set fso = CreateObject("Scripting.FileSystemObject")',
      'Set sh = CreateObject("WScript.Shell")',
      'batPath = fso.GetParentFolderName(WScript.ScriptFullName) & "\\Mo_Bi_Novel_Studio.bat"',
      'sh.Run """" & batPath & """", 0, False',
    ].join('\r\n'),
    'utf8'
  );

  fs.writeFileSync(
    path.join(winDir, 'Tao_Loi_Tat_Desktop.bat'),
    [
      '@echo off',
      'chcp 65001 >nul',
      'set "CUR=%~dp0"',
      'powershell -NoProfile -Command "$ws=New-Object -ComObject WScript.Shell; $sc=$ws.CreateShortcut([Environment]::GetFolderPath(\'Desktop\')+\'\\Bi Novel Studio.lnk\'); $sc.TargetPath=\'%CUR%Bi_Novel_Studio_App.vbs\'; $sc.WorkingDirectory=\'%CUR%\'; $sc.Description=\'Bi Novel Studio Desktop App\'; $sc.Save()"',
      'echo ✅ Da tao bieu tuong "Bi Novel Studio" ngoai man hinh Desktop!',
      'pause',
    ].join('\r\n'),
    'utf8'
  );

  fs.writeFileSync(
    path.join(winDir, 'Huong_Dan_Cai_Windows.txt'),
    [
      `=== BI NOVEL STUDIO (${version}) — BẢN MÁY TÍNH WINDOWS ===`,
      '1. Giải nén tệp BiNovelStudio-Windows-App.zip vào một thư mục bất kỳ (vd: D:\\BiNovelStudio).',
      '2. Bấm đúp vào "Bi_Novel_Studio_App.vbs" (hoặc "Mo_Bi_Novel_Studio.bat") để mở ứng dụng ở cửa sổ riêng gọn đẹp như App cài đặt thật.',
      '3. Bấm đúp "Tao_Loi_Tat_Desktop.bat" 1 lần để ghim biểu tượng "Bi Novel Studio" ra ngoài màn hình Desktop.',
      '4. Ứng dụng tự đồng bộ phiên bản mới nhất mỗi khi bạn mở có mạng và chạy ngoại tuyến 43+ tính năng khi mất mạng!',
    ].join('\r\n'),
    'utf8'
  );

  const winZip = path.join(PC_OUT_DIR, 'BiNovelStudio-Windows-App.zip');
  zipDirectory(winDir, winZip);

  // --------------------------------------------------------------------------
  // 2. macOS (.zip)
  // --------------------------------------------------------------------------
  const macDir = path.join(tmpRoot, 'macos');
  fs.mkdirSync(macDir, { recursive: true });

  fs.writeFileSync(
    path.join(macDir, 'Bi Novel Studio.command'),
    [
      '#!/bin/bash',
      `APP_URL="${LIVE_URL}&os=macos"`,
      'PROFILE_DIR="$HOME/Library/Application Support/BiNovelStudioAppProfile"',
      'if [ -d "/Applications/Google Chrome.app" ]; then',
      '  open -na "Google Chrome" --args --app="$APP_URL" --user-data-dir="$PROFILE_DIR"',
      'elif [ -d "/Applications/Microsoft Edge.app" ]; then',
      '  open -na "Microsoft Edge" --args --app="$APP_URL" --user-data-dir="$PROFILE_DIR"',
      'else',
      '  open "$APP_URL"',
      'fi',
    ].join('\n'),
    'utf8'
  );

  fs.writeFileSync(
    path.join(macDir, 'Huong_Dan_Cai_macOS.txt'),
    [
      `=== BI NOVEL STUDIO (${version}) — BẢN MÁY TÍNH macOS ===`,
      '1. Giải nén tệp BiNovelStudio-macOS-App.zip.',
      '2. Nhấp chuột phải vào "Bi Novel Studio.command" → Chọn "Open" (Mở) cho lần đầu tiên.',
      '3. Nếu macOS hỏi quyền thực thi, mở Terminal và chạy: chmod +x "Bi Novel Studio.command" rồi mở lại.',
      '4. Kéo tệp vào thanh Dock để mở nhanh chỉ với 1 chạm!',
    ].join('\n'),
    'utf8'
  );

  const macZip = path.join(PC_OUT_DIR, 'BiNovelStudio-macOS-App.zip');
  zipDirectory(macDir, macZip);

  // --------------------------------------------------------------------------
  // 3. LINUX (.zip)
  // --------------------------------------------------------------------------
  const linDir = path.join(tmpRoot, 'linux');
  fs.mkdirSync(linDir, { recursive: true });

  fs.writeFileSync(
    path.join(linDir, 'launch-bi-novel-studio.sh'),
    [
      '#!/usr/bin/env bash',
      `APP_URL="${LIVE_URL}&os=linux"`,
      'PROFILE_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/bi-novel-studio-app"',
      'for BIN in google-chrome chromium chromium-browser microsoft-edge brave-browser; do',
      '  if command -v "$BIN" >/dev/null 2>&1; then',
      '    exec "$BIN" --app="$APP_URL" --user-data-dir="$PROFILE_DIR" >/dev/null 2>&1 &',
      '    exit 0',
      '  fi',
      'done',
      'xdg-open "$APP_URL" >/dev/null 2>&1 &',
    ].join('\n'),
    'utf8'
  );

  fs.writeFileSync(
    path.join(linDir, 'BiNovelStudio.desktop'),
    [
      '[Desktop Entry]',
      'Version=1.0',
      'Type=Application',
      'Name=Bi Novel Studio',
      `Comment=Web App Viet Tieu Thuyet & Bo Cong Cu Da Nang (${version})`,
      'Exec=sh -c \'"$(dirname "$0")/launch-bi-novel-studio.sh"\'',
      'Terminal=false',
      'Categories=Office;Education;Utility;',
    ].join('\n'),
    'utf8'
  );

  fs.writeFileSync(
    path.join(linDir, 'Huong_Dan_Cai_Linux.txt'),
    [
      `=== BI NOVEL STUDIO (${version}) — BẢN MÁY TÍNH LINUX ===`,
      '1. Giải nén tệp BiNovelStudio-Linux-App.zip.',
      '2. Cấp quyền chạy: chmod +x launch-bi-novel-studio.sh',
      '3. Chạy ./launch-bi-novel-studio.sh (hoặc chép BiNovelStudio.desktop vào ~/.local/share/applications/).',
    ].join('\n'),
    'utf8'
  );

  const linZip = path.join(PC_OUT_DIR, 'BiNovelStudio-Linux-App.zip');
  zipDirectory(linDir, linZip);

  // Mirror toàn bộ gói nhẹ vào Code/Code true/downloads/ để tải 1 chạm trực tiếp trên Web & GitHub Pages!
  fs.copyFileSync(winZip, path.join(WEB_DOWNLOADS_DIR, 'BiNovelStudio-Windows-App.zip'));
  fs.copyFileSync(macZip, path.join(WEB_DOWNLOADS_DIR, 'BiNovelStudio-macOS-App.zip'));
  fs.copyFileSync(linZip, path.join(WEB_DOWNLOADS_DIR, 'BiNovelStudio-Linux-App.zip'));

  const iosProfileSrc = path.join(MOBILE_OUT_DIR, 'BiNovelStudio-iOS-AutoSync.mobileconfig');
  if (fs.existsSync(iosProfileSrc)) {
    fs.copyFileSync(iosProfileSrc, path.join(WEB_DOWNLOADS_DIR, 'BiNovelStudio-iOS-AutoSync.mobileconfig'));
  }

  console.log(`✅ [build-pc-installers] Đã tạo & đồng bộ 3 gói PC .zip (${version}) vào PC_App_Installers/ & downloads/:`);
  for (const p of [winZip, macZip, linZip]) {
    console.log(`   • ${path.basename(p)} (${fs.statSync(p).size} bytes)`);
  }
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
