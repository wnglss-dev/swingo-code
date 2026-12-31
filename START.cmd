@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22.4+ required for Live and AI. Opening offline replay.
  start "" "index.html"
  pause
  exit /b
)
node server.cjs
pause
