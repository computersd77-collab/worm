@echo off
cd /d "%~dp0"
if not exist "%~dp0.runtime\node.exe" (
  where node >nul 2>nul
  if errorlevel 1 (
    echo Node.js was not found. Install Node.js, then run this file again.
    pause
    exit /b 1
  )
)
if not exist "node_modules\ws" (
  call npm install --omit=dev
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\background-server.ps1" -OpenBrowser
if errorlevel 1 pause
