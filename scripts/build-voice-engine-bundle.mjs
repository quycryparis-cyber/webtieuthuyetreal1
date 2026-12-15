/**
 * ============================================================================
 * 🎙️ SCRIPT ĐÓNG GÓI TRỌN BỘ TRÌNH XỬ LÝ GIỌNG NÓI (~2.7 GB · TỰ CẬP NHẬT vNNN)
 * (scripts/build-voice-engine-bundle.mjs)
 * ============================================================================
 * Chạy tự động trong mỗi đợt phát hành (`/LanguageGraphicBi` Pha 4):
 *  1. Gom toàn bộ mã nguồn Python Trạm Đọc Giọng Đăng mới nhất (`server.py`,
 *     `engines.py`, `openvoice_cloner.py`, `audio_pipeline.py`, `config.py`,
 *     `ocr_icr_engine.py`, `requirements.txt`).
 *  2. Sinh trình cài đặt & tự cập nhật 1 chạm cho Windows (`.bat`) và macOS/Linux (`.sh`):
 *     - Lần đầu: Tự cài `.venv` + tải trọn bộ trọng số OSS `~2.7 GB` (`OpenVoice v2`
 *       125 MB + `VieNeu-TTS-v3-Turbo` 1.04 GB + `MOSS-Audio-Tokenizer` 86 MB + `cloudflared`).
 *     - Các lần cập nhật sau (`v229 -> v230...`): Tự giữ nguyên `2.7 GB` trọng số đã tải,
 *       CHỈ cập nhật mã nguồn lõi mới trong ~5–10 giây!
 *  3. Xuất đồng thời:
 *     - `downloads/BiNovel-GiongDang-VoiceEngine-Full-Installer.zip`
 *     - `downloads/voice_engine_manifest.json` (so khớp phiên bản & thông báo update trên Web/App)
 *     - `PC_App_Installers/BiNovel-GiongDang-VoiceEngine-Full-Installer.zip`
 * ============================================================================
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..');
const WORKSPACE_ROOT = path.resolve(APP_ROOT, '..', '..');
const SERVER_SRC_DIR = path.join(APP_ROOT, 'scripts', 'giong-dang-server');
const PC_OUT_DIR = path.join(WORKSPACE_ROOT, 'PC_App_Installers');
const WEB_DOWNLOADS_DIR = path.join(APP_ROOT, 'downloads');

function detectVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'package.json'), 'utf8'));
    const m = String(pkg.version || '').match(/(\d+)/);
    if (m) return `v${m[1]}`;
  } catch {}
  return 'v229';
}

function detectServerVersion() {
  try {
    const cfg = fs.readFileSync(path.join(SERVER_SRC_DIR, 'config.py'), 'utf8');
    const m = cfg.match(/SERVER_VERSION\s*=\s*"([^"]+)"/);
    if (m) return m[1];
  } catch {}
  return '2.5.0';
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
const serverVersion = detectServerVersion();
const SERVER_FILES = [
  'server.py',
  'engines.py',
  'openvoice_cloner.py',
  'audio_pipeline.py',
  'code_switch_splitter.py',
  'director_runtime.py',
  'bio_cue_extractor.py',
  'memory_telemetry.py',
  'job_queue_sqlite.py',
  'setup_env.py',
  'vi_loanword_phonetics.json',
  'config.py',
  'ocr_icr_engine.py',
  'requirements-base.txt',
  'requirements-gpu-cloning.txt',
];
const SHARED_JSON_FILES = [
  'giongdang_prosody_spec.json',
  'foreign_phonetic_lexicon_6lang.json',
];
const SHARED_DIR = path.join(APP_ROOT, 'shared');

const hasher = crypto.createHash('sha256');
const includedFiles = [];
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bi-voice-bundle-'));
const bundleDir = path.join(tmpRoot, 'bundle');
const serverCopyDir = path.join(bundleDir, 'server');
fs.mkdirSync(serverCopyDir, { recursive: true });

try {
  for (const fname of SERVER_FILES) {
    const srcPath = path.join(SERVER_SRC_DIR, fname);
    if (!fs.existsSync(srcPath)) continue;
    const raw = fs.readFileSync(srcPath);
    hasher.update(fname);
    hasher.update(raw);
    fs.writeFileSync(path.join(serverCopyDir, fname), raw);
    includedFiles.push(fname);
  }
  // Đảm bảo có cả requirements.txt (bản sao của requirements-base.txt) cho tương thích ngược 100%
  const reqBaseCopy = path.join(serverCopyDir, 'requirements-base.txt');
  if (fs.existsSync(reqBaseCopy)) {
    fs.copyFileSync(reqBaseCopy, path.join(serverCopyDir, 'requirements.txt'));
    includedFiles.push('requirements.txt');
  }
  for (const jname of SHARED_JSON_FILES) {
    const srcPath = path.join(SHARED_DIR, jname);
    if (!fs.existsSync(srcPath)) continue;
    const raw = fs.readFileSync(srcPath);
    hasher.update(jname);
    hasher.update(raw);
    fs.writeFileSync(path.join(serverCopyDir, jname), raw);
    includedFiles.push(jname);
  }
  const bundleHash = hasher.digest('hex').slice(0, 16);

  const metaObj = {
    version,
    serverVersion,
    bundleHash,
    totalOfflineSizeGb: 2.7,
    fileName: 'BiNovel-GiongDang-VoiceEngine-Full-Installer.zip',
    downloadUrl: './downloads/BiNovel-GiongDang-VoiceEngine-Full-Installer.zip',
    includedFiles,
    builtAt: new Date().toISOString(),
  };

  fs.writeFileSync(path.join(bundleDir, 'voice_engine_manifest.json'), JSON.stringify(metaObj, null, 2), 'utf8');

  // 0. Biên dịch / đóng gói Trình chạy nền Windows 0-.bat (BiNovelVoiceEngine.exe — khay hệ thống, 0 cửa sổ CMD đen!)
  const csSrc = path.join(SERVER_SRC_DIR, 'BiNovelVoiceEngineLauncher.cs');
  const exeCompiled = path.join(SERVER_SRC_DIR, 'BiNovelVoiceEngine.exe');
  const cscWin = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe';
  if (fs.existsSync(csSrc) && fs.existsSync(cscWin)) {
    try {
      execFileSync(
        cscWin,
        [
          '/nologo',
          '/target:winexe',
          '/optimize+',
          '/utf8output',
          '/r:System.Windows.Forms.dll',
          '/r:System.Drawing.dll',
          `/out:${exeCompiled}`,
          csSrc,
        ],
        { stdio: 'pipe' }
      );
    } catch (_eCsc) {}
  }
  if (fs.existsSync(exeCompiled)) {
    fs.copyFileSync(exeCompiled, path.join(bundleDir, 'BiNovelVoiceEngine.exe'));
  }

  // 1. Trình cài đặt & tự cập nhật Windows (dự phòng .bat gọi sang BiNovelVoiceEngine.exe 0 cửa sổ đen)
  const winBat = [
    '@echo off',
    'chcp 65001 >nul',
    `title Bi Novel Studio - Cai Dat & Cap Nhat Trinh Xu Ly Giong Noi (${version} · ~2.7GB)`,
    'setlocal EnableDelayedExpansion',
    'echo ===========================================================================',
    `echo   TRINH XU LY GIONG NOI GIONG DANG (${version} · ${serverVersion})`,
    'echo   - Lan dau: Cai dat moi truong + tai tron bo AI (~2.7 GB) chay 100% tren may.',
    'echo   - Cap nhat ban moi: Giu nguyen 2.7 GB da tai, chi cap nhat loi moi (~5s)!',
    'echo ===========================================================================',
    'set "AI_HOME=%LOCALAPPDATA%\\GiongDangLocalAI"',
    'set "SRV_DST=%AI_HOME%\\server"',
    'set "VENV_DIR=%AI_HOME%\\.venv"',
    'if not exist "%AI_HOME%" mkdir "%AI_HOME%"',
    'if not exist "%SRV_DST%" mkdir "%SRV_DST%"',
    'echo [1/4] Dang dong bo ma nguon Tram Doc ban moi nhat...',
    'xcopy /E /Y /I "%~dp0server\\*" "%SRV_DST%\\" >nul',
    'copy /Y "%~dp0voice_engine_manifest.json" "%AI_HOME%\\installed_manifest.json" >nul',
    'echo %SRV_DST%> "%AI_HOME%\\server_dir.txt"',
    'echo [2/4] Kiem tra Python 3.10 - 3.12 (loc bo stub Microsoft Store) & moi truong .venv...',
    'set "PY_CMD="',
    'where py >nul 2>&1 && (py -3.12 -c "import sys; assert sys.version_info >= (3,10)" >nul 2>&1 && set "PY_CMD=py -3.12")',
    'if not defined PY_CMD where py >nul 2>&1 && (py -3.11 -c "import sys; assert sys.version_info >= (3,10)" >nul 2>&1 && set "PY_CMD=py -3.11")',
    'if not defined PY_CMD where py >nul 2>&1 && (py -3.10 -c "import sys; assert sys.version_info >= (3,10)" >nul 2>&1 && set "PY_CMD=py -3.10")',
    'if not defined PY_CMD (python -c "import sys; assert (3,10) <= sys.version_info < (3,13)" >nul 2>&1 && set "PY_CMD=python")',
    'if not defined PY_CMD (',
    '  echo [!] May ban chua cai Python 3.10-3.12. Dang thu tu dong cai Python 3.12 qua winget...',
    '  where winget >nul 2>&1 && winget install -e --id Python.Python.3.12 --accept-source-agreements --accept-package-agreements',
    '  where py >nul 2>&1 && (py -3.12 -c "import sys" >nul 2>&1 && set "PY_CMD=py -3.12")',
    ')',
    'if not defined PY_CMD (',
    '  echo [LOI] Khong tim thay Python 3.10 - 3.12 hop le tren may.',
    '  echo       Hay tai Python 3.12 tai https://www.python.org/downloads/ (nho tick "Add python.exe to PATH") roi chay lai tep nay!',
    '  pause',
    '  exit /b 1',
    ')',
    'if not exist "%VENV_DIR%\\Scripts\\python.exe" (',
    '  echo       Dang tao moi truong ao .venv (chi lam 1 lan duy nhat)...',
    '  %PY_CMD% -m venv "%VENV_DIR%"',
    '  if errorlevel 1 (',
    '    echo [LOI] Tao moi truong ao .venv that bai!',
    '    pause',
    '    exit /b 1',
    '  )',
    ')',
    'set "VPY=%VENV_DIR%\\Scripts\\python.exe"',
    'echo [3/4] Cai dat day du goi AI (~2.7 GB, 0 can Git: FastAPI, PyTorch, OpenVoice v2, VieNeu-TTS v3 Turbo, gTTS)...',
    'set "PYTHONUTF8=1"',
    'set "PYTHONIOENCODING=utf-8"',
    '"%VPY%" -u "%SRV_DST%\\setup_env.py" --install-full-27gb',
    'if errorlevel 1 (',
    '  echo ===========================================================================',
    '  echo [LOI] Cai dat goi AI hoac tai trong so chua hoan tat! Hay kiem tra ket noi mang',
    '  echo       va dung luong o C (can trong >= 4 GB), sau do bam chay lai tep nay.',
    '  echo ===========================================================================',
    '  pause',
    '  exit /b 1',
    ')',
    'echo [4/4] Dang ky giao thuc 1 cham giongdang://start & khoi dong Tram Doc...',
    'set "LAUNCHER=%AI_HOME%\\start_giongdang.bat"',
    '(',
    '  echo @echo off',
    '  echo chcp 65001 ^>nul',
    '  echo set "PYTHONUTF8=1"',
    '  echo set "PYTHONIOENCODING=utf-8"',
    `  echo title Tram Doc Giong Dang (${version})`,
    '  echo curl.exe -sf --max-time 2 http://127.0.0.1:7865/health ^>nul 2^>^&1',
    '  echo if not errorlevel 1 (',
    '  echo   echo [OK] Tram Giong That http://127.0.0.1:7865 dang chay san sang!',
    '  echo   timeout /t 2 ^>nul',
    '  echo   exit /b 0',
    '  echo ^)',
    '  echo for /f "tokens=5" %%%%P in (\'netstat -ano ^^^| findstr ":7865 " ^^^| findstr "LISTENING"\') do taskkill /F /PID %%%%P ^>nul 2^>^&1',
    '  echo cd /d "%SRV_DST%"',
    '  echo "%VPY%" -u "%SRV_DST%\\server.py"',
    '  echo pause',
    ') > "%LAUNCHER%"',
    'reg add "HKCU\\Software\\Classes\\giongdang" /ve /d "URL:Giong Dang Local AI Protocol" /f >nul 2>&1',
    'reg add "HKCU\\Software\\Classes\\giongdang" /v "URL Protocol" /d "" /f >nul 2>&1',
    'reg add "HKCU\\Software\\Classes\\giongdang\\shell\\open\\command" /ve /d "\\"%LAUNCHER%\\" \\"%%1\\"" /f >nul 2>&1',
    'echo ===========================================================================',
    `echo   HOAN TAT! Dang bat Tram Doc Giong Dang (${version})...`,
    'echo   Giu cua so nay mo khi nghe truyen bang Giong Dang tren Web/App!',
    'echo ===========================================================================',
    'call "%LAUNCHER%"',
    'pause',
  ].join('\r\n');
  fs.writeFileSync(path.join(bundleDir, 'CaiDat_va_CapNhat_GiongDang_2.7GB.bat'), winBat, 'utf8');

  // 2. Trình cài đặt & tự cập nhật macOS / Linux (.sh)
  const unixSh = [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    `echo "=== BI NOVEL STUDIO — TRINH XU LY GIONG NOI (${version} · ~2.7 GB) ==="`,
    'SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"',
    'AI_HOME="${HOME}/.giongdang_local_ai/GiongDangLocalAI"',
    'SRV_DST="${AI_HOME}/server"',
    'VENV_DIR="${AI_HOME}/.venv"',
    'mkdir -p "${SRV_DST}"',
    'cp -rf "${SCRIPT_DIR}/server/." "${SRV_DST}/"',
    'cp -f "${SCRIPT_DIR}/voice_engine_manifest.json" "${AI_HOME}/installed_manifest.json"',
    'if [ ! -x "${VENV_DIR}/bin/python" ]; then python3 -m venv "${VENV_DIR}"; fi',
    'export PYTHONUTF8=1 PYTHONIOENCODING=utf-8',
    '"${VENV_DIR}/bin/python" -u "${SRV_DST}/setup_env.py" --install-full-27gb',
    'cd "${SRV_DST}"',
    'exec "${VENV_DIR}/bin/python" -u "${SRV_DST}/server.py"',
  ].join('\n');
  fs.writeFileSync(path.join(bundleDir, 'install_giong_dang_2.7gb.sh'), unixSh, 'utf8');

  // 3. Hướng dẫn tiếng Việt phổ thông
  const readme = [
    `BI NOVEL STUDIO — TRỌN BỘ TRÌNH XỬ LÝ GIỌNG NÓI (${version} · ${serverVersion})`,
    '============================================================================',
    '1. Giải nén tệp ZIP này ra bất kỳ thư mục nào.',
    '2. Trên Windows: Bấm đúp tệp "CaiDat_va_CapNhat_GiongDang_2.7GB.bat".',
    '   Trên macOS/Linux: Mở Terminal chạy "chmod +x install_giong_dang_2.7gb.sh && ./install_giong_dang_2.7gb.sh".',
    '3. Lần cài đầu tiên sẽ tự tải đủ bộ AI mã nguồn mở (~2.7 GB) dùng mãi mãi.',
    '   Mỗi lần Bi Novel Studio ra bản cập nhật mới, chỉ cần tải lại ZIP này và bấm chạy:',
    '   hệ thống tự giữ nguyên 2.7 GB trọng số cũ và chỉ cập nhật mã lõi mới trong vài giây!',
    '4. Nếu bạn KHÔNG muốn cài 2.7 GB lên máy, hãy bấm nút "☁️ Máy Chủ GPU Miễn Phí (Google Colab)" ngay trong Mod 55!',
  ].join('\r\n');
  fs.writeFileSync(path.join(bundleDir, 'HUONG_DAN_CAI_DAT.txt'), readme, 'utf8');

  fs.mkdirSync(PC_OUT_DIR, { recursive: true });
  fs.mkdirSync(WEB_DOWNLOADS_DIR, { recursive: true });

  const zipName = metaObj.fileName;
  const webZipPath = path.join(WEB_DOWNLOADS_DIR, zipName);
  const pcZipPath = path.join(PC_OUT_DIR, zipName);
  zipDirectory(bundleDir, webZipPath);
  fs.copyFileSync(webZipPath, pcZipPath);

  const webManifestPath = path.join(WEB_DOWNLOADS_DIR, 'voice_engine_manifest.json');
  fs.writeFileSync(webManifestPath, JSON.stringify(metaObj, null, 2), 'utf8');

  if (fs.existsSync(exeCompiled)) {
    fs.copyFileSync(exeCompiled, path.join(WEB_DOWNLOADS_DIR, 'BiNovelVoiceEngine.exe'));
    fs.copyFileSync(exeCompiled, path.join(PC_OUT_DIR, 'BiNovelVoiceEngine.exe'));
  }

  const colabNbSrc = path.join(SERVER_SRC_DIR, 'GiongDang_Colab_GPU_Free.ipynb');
  if (fs.existsSync(colabNbSrc)) {
    fs.copyFileSync(colabNbSrc, path.join(WEB_DOWNLOADS_DIR, 'GiongDang_Colab_GPU_Free.ipynb'));
  }

  const sz = fs.statSync(webZipPath).size;
  console.log(`✅ [build-voice-engine-bundle] Đã đóng gói Trình Xử Lý Giọng Nói (${version} · hash=${bundleHash}):`);
  console.log(`   • ${zipName} (${(sz / 1024).toFixed(1)} KB · tự tải đủ ~2.7 GB AI cục bộ & tự cập nhật)`);
  console.log(`   • voice_engine_manifest.json -> downloads/ & PC_App_Installers/`);
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
