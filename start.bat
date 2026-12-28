@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install Node.js 18 or newer first.
  pause
  exit /b 1
)
start "AI OFFICE Server" cmd /k "node server.js"
timeout /t 2 >nul
start "" http://localhost:4173
