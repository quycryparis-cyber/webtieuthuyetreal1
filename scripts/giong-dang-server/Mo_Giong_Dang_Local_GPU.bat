@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Giọng Đăng Local AI — Nhân Bản Giọng Thật (VieNeu-TTS 48kHz + OpenVoice v2)

set "SERVER_DIR=%~dp0"
if "%SERVER_DIR:~-1%"=="\" set "SERVER_DIR=%SERVER_DIR:~0,-1%"
set "BAT_PATH=%~f0"
set "VENV_DIR=%LOCALAPPDATA%\GiongDangLocalAI\.venv"
set "VENV_PY=%VENV_DIR%\Scripts\python.exe"

echo ============================================================================
echo   GIONG DANG LOCAL AI — NHAN BAN GIONG THAT 100%% OSS (PORT 7865)
echo   Loi uu tien: VieNeu-TTS v3 Turbo 48kHz (Tieng Viet) + OpenVoice v2
echo ============================================================================

:: Tu dong dang ky giao thuc 1-cham `giongdang://` (khong can quyen Admin - HKCU)
:: Sau lan mo dau tien, bam nut tren web se goi thang file .bat nay chi voi 1 click!
reg add "HKCU\Software\Classes\giongdang" /ve /d "URL:Giong Dang Local AI Launcher" /f >nul 2>&1
reg add "HKCU\Software\Classes\giongdang" /v "URL Protocol" /d "" /f >nul 2>&1
reg add "HKCU\Software\Classes\giongdang\shell\open\command" /ve /d "\"%BAT_PATH%\" \"%%1\"" /f >nul 2>&1

:: Kiem tra neu may chu cong 7865 da chay san thi bao ngay
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 'http://127.0.0.1:7865/health'; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if %errorlevel%==0 (
    echo [OK] Tram Giong That (http://127.0.0.1:7865) dang chay san sang!
    echo Ban co the quay lai trinh duyet va bam Doc Bang Giong Cua Ban ngay bay gio.
    timeout /t 3 >nul
    exit /b 0
)

:: Neu chua co .venv thi chay setup_env.py tu dong cai moi truong OSS
if not exist "%VENV_PY%" (
    echo [1/2] Dang khoi tao moi truong Python OSS lan dau tai %VENV_DIR% ...
    where python >nul 2>&1
    if errorlevel 1 (
        echo [LOI] Khong tim thay Python 3.10+ tren may. Vui long cai Python tai https://www.python.org/downloads/
        pause
        exit /b 1
    )
    python "%SERVER_DIR%\setup_env.py"
    if errorlevel 1 (
        echo [LOI] Khong khoi tao duoc moi truong Python OSS.
        pause
        exit /b 1
    )
)

echo [2/2] Dang khoi dong may chu Giong Dang 48kHz tai http://127.0.0.1:7865 ...
echo (Giu cua so nay mo khi su dung nhan ban giong that tren trinh duyet)
echo.
cd /d "%SERVER_DIR%"
"%VENV_PY%" "%SERVER_DIR%\server.py"
if errorlevel 1 (
    echo.
    echo [LOI] May chu dung dot ngot. Kiem tra thong bao phia tren.
    pause
)
endlocal
