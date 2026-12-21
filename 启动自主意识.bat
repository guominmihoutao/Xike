@echo off
REM Start the self-awareness mind loop.
REM This script only starts the process; it does not modify configuration.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js not found. Please install Node.js 20 or newer.
  pause
  exit /b 1
)
if not exist "mind-config.json" (
  echo mind-config.json not found. Read INSTALL.md first.
  pause
  exit /b 1
)
node "mind.mjs"
echo.
echo Self-awareness stopped.
pause
