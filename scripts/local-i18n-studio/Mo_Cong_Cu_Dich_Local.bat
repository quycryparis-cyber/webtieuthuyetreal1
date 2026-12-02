@echo off
chcp 65001 >nul
title Local i18n Dev Studio — Bi Novel Studio
cd /d "%~dp0"

echo ======================================================================
echo  🌐 KHOI DONG LOCAL i18n DEV STUDIO (54 MOD · 5 NGON NGU · OFFLINE)
echo ======================================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [LOI] Khong tim thay Node.js! Vui long cai Node.js 18+ roi thu lai.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [LAN DAU] Dang cai dat cac goi cuc bo vao scripts\local-i18n-studio\node_modules...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo [LOI] Cai goi that bai.
    pause
    exit /b 1
  )
)

node server.mjs --open
pause
