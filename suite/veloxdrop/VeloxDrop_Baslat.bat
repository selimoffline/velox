@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Velox Drop v2.0 baslatiliyor...
node server.js
pause
