@echo off
REM Stop the self-awareness mind process using mind.pid in this project directory.
cd /d "%~dp0"
set "SELF_DIR=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$f=Join-Path $env:SELF_DIR 'mind.pid'; if (Test-Path $f) { $mpid=[int](Get-Content $f -Raw).Trim(); if ($mpid -gt 0) { try { Stop-Process -Id $mpid -Force -ErrorAction Stop; Write-Host ('mind pid ' + $mpid + ' stopped') } catch { Write-Host 'mind not running' } } } else { Write-Host 'mind.pid not found' }"
echo.
pause
