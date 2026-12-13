@echo off
cd /d "%~dp0"
echo ========================================
echo  Vigil.OS -- Supabase Project 2 Setup
echo ========================================
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-project2.ps1"
if errorlevel 1 (
  echo.
  echo Setup or startup failed. Review the message above.
  pause
)
