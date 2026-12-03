@echo off
chcp 65001 >nul
title 🎙️ GIỌNG ĐĂNG — LOCAL GPU SIDECAR (RTX 3060 6GB + WIFI LAN)
cd /d "%~dp0scripts\giong-dang-server"

echo ============================================================================
echo   🎙️ GIỌNG ĐĂNG LOCAL GPU SIDECAR — NHÂN BẢN GIỌNG THẬT 6 NGÔN NGỮ (v182)
echo ============================================================================
echo.
echo   [1] Khởi chạy máy chủ Giọng Đăng ngay (Cổng 7865 · Dùng cho cả PC & Điện thoại)
echo   [2] Cài đặt gói Nhân Bản Giọng Thật 95%%+ (PyTorch CUDA + F5-TTS-Vietnamese)
echo   [3] Kiểm tra phần cứng GPU / Driver / IP Wi-Fi LAN
echo.
set /p CHOICE="Chọn thao tác [1/2/3] (Nhấn Enter = 1): "
if "%CHOICE%"=="" set CHOICE=1

if "%CHOICE%"=="2" (
    python setup_env.py --install-gpu --run
    goto :end
)
if "%CHOICE%"=="3" (
    python -c "import json; from config import detect_hardware_profile; print(json.dumps(detect_hardware_profile().to_dict(), ensure_ascii=False, indent=2))"
    pause
    goto :end
)

python setup_env.py --run

:end
pause
