@echo off
setlocal
cd /d "%~dp0"
title Vigil.OS - Offline UI Preview
echo Offline preview only. Do not upload real evidence. Cloud mode: START-VIGIL.cmd
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22 LTS or newer is required. Install it from https://nodejs.org/ and try again.
  pause
  exit /b 1
)
node -e "if (Number(process.versions.node.split('.')[0]) < 22) process.exit(1)"
if errorlevel 1 (
  echo Please install Node.js 22 LTS or newer.
  pause
  exit /b 1
)
if not exist "node_modules\vite\bin\vite.js" (
  echo Installing project dependencies, please wait...
  call npm.cmd install --no-audit --no-fund
  if errorlevel 1 (
    echo Dependency installation failed. Review the error above.
    pause
    exit /b 1
  )
)
node scripts/start-preview.mjs
if errorlevel 1 (
  echo Preview startup failed. Review the error above.
  pause
  exit /b 1
)
