@echo off
REM Start the local console. Close this window to stop the console server.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js not found. Please install Node.js 20 or newer.
  pause
  exit /b 1
)
echo Console: default http://127.0.0.1:3198/ (see console-config.json / CONSOLE_PORT)
echo Close this window to stop.
node "console\mind-console.mjs"
pause
