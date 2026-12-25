@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\public-server.ps1" -Action Stop
pause
