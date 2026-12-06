@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Giong Dang Local AI - VieNeu-TTS 48kHz + OpenVoice v2

set "PYTHONUTF8=1"
set "PYTHONIOENCODING=utf-8"
set "SERVER_DIR=%~dp0"
if "%SERVER_DIR:~-1%"=="\" set "SERVER_DIR=%SERVER_DIR:~0,-1%"
set "GD_HOME=%LOCALAPPDATA%\GiongDangLocalAI"
set "VENV_DIR=%GD_HOME%\.venv"
set "VENV_PY=%VENV_DIR%\Scripts\python.exe"
set "ASCII_BAT=%GD_HOME%\start_giongdang.bat"

if not exist "%GD_HOME%" mkdir "%GD_HOME%" >nul 2>&1

echo ============================================================================
echo   GIONG DANG LOCAL AI - NHAN BAN GIONG THAT 100%% OSS (PORT 7865)
echo   Loi uu tien: VieNeu-TTS v3 Turbo 48kHz + OpenVoice v2 + Market Proxy
echo ============================================================================

:: Ghi duong dan thu muc server bang UTF-8 an toan + tao launcher khong dau trong LOCALAPPDATA
:: de giao thuc 1-cham giongdang://start KHONG BAO GIO loi dau tieng Viet trong cmd.exe!
powershell -NoProfile -Command "[System.IO.File]::WriteAllText('%GD_HOME%\server_dir.txt', '%SERVER_DIR%', [System.Text.UTF8Encoding]::new($false))" >nul 2>&1

(
echo @echo off
echo chcp 65001 ^>nul
echo set "PYTHONUTF8=1"
echo set "PYTHONIOENCODING=utf-8"
echo title Giong Dang Local AI - VieNeu-TTS 48kHz + OpenVoice v2
echo set "GD_HOME=%%LOCALAPPDATA%%\GiongDangLocalAI"
echo set "VENV_PY=%%GD_HOME%%\.venv\Scripts\python.exe"
echo curl.exe -sf --max-time 1 http://127.0.0.1:7865/health ^>nul 2^>^&1
echo if not errorlevel 1 (
echo   echo [OK] Tram Giong That http://127.0.0.1:7865 dang chay san sang!
echo   timeout /t 2 ^>nul
echo   exit /b 0
echo ^)
echo "%%VENV_PY%%" -u -c "import os, pathlib, subprocess, sys; d=pathlib.Path(os.environ['GD_HOME'])/'server_dir.txt'; sd=d.read_text('utf-8').strip(); os.chdir(sd); sys.exit(subprocess.call([sys.executable, '-u', str(pathlib.Path(sd)/'server.py')]))"
echo pause
) > "%ASCII_BAT%"

:: Tu dong dang ky giao thuc 1-cham `giongdang://` tro thang vao ban ASCII-safe (0 quyen Admin!)
reg add "HKCU\Software\Classes\giongdang" /ve /d "URL:Giong Dang Local AI Launcher" /f >nul 2>&1
reg add "HKCU\Software\Classes\giongdang" /v "URL Protocol" /d "" /f >nul 2>&1
reg add "HKCU\Software\Classes\giongdang\shell\open\command" /ve /d "\"%ASCII_BAT%\" \"%%1\"" /f >nul 2>&1

:: Kiem tra cuc nhanh (< 100ms) neu may chu cong 7865 da chay san
curl.exe -sf --max-time 1 http://127.0.0.1:7865/health >nul 2>&1
if not errorlevel 1 (
    echo [OK] Tram Giong That (http://127.0.0.1:7865) dang chay san sang!
    echo Ban co the quay lai trinh duyet va bam Doc Bang Giong Cua Ban ngay bay gio.
    timeout /t 2 >nul
    exit /b 0
)

:: Neu chua co .venv thi chay setup_env.py KEM --install-base
if not exist "%VENV_PY%" (
    echo [1/2] Dang khoi tao moi truong Python OSS lan dau tai %VENV_DIR% ...
    where python >nul 2>&1
    if errorlevel 1 (
        echo [LOI] Khong tim thay Python 3.10+ tren may. Vui long cai Python tai https://www.python.org/downloads/
        pause
        exit /b 1
    )
    python -u "%SERVER_DIR%\setup_env.py" --install-base
    if errorlevel 1 (
        echo [LOI] Khong khoi tao duoc moi truong Python OSS.
        pause
        exit /b 1
    )
)

echo [2/2] Dang khoi dong may chu Giong Dang 48kHz tai http://127.0.0.1:7865 ...
echo (Giu cua so nay mo khi dung nhan ban giong that + du lieu Dau Tu khong bi CORS)
echo [MEO MOBILE HTTPS] Neu dung dien thoai truy cap ban Web HTTPS va muon noi ve PC 0 dong:
echo   Chay them trong cua so CMD khac: cloudflared tunnel --url http://127.0.0.1:7865
echo   roi dan link https://*.trycloudflare.com vao o Dia chi may chu trong Giong Dang!
echo.
cd /d "%SERVER_DIR%"
"%VENV_PY%" -u "%SERVER_DIR%\server.py"
if errorlevel 1 (
    echo.
    echo [LOI] May chu dung dot ngot. Kiem tra thong bao phia tren.
    pause
)
endlocal
