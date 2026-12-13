@echo off
setlocal
cd /d "%~dp0"
title Vigil.OS - Local Demo

echo.
echo ================================================
echo  Vigil.OS - Local First-Run / Buyer Demo
echo ================================================
echo.
echo This runs on your own PC. No deployment and no
echo MetaMask account are required to browse the demo.
echo A wallet is ONLY needed to sign a NEW public
echo Ethereum Sepolia notarization transaction.
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js was not found.
  echo Install Node.js 22 LTS or newer from https://nodejs.org/
  echo Then double-click START-VIGIL.cmd again.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm was not found. Reinstall Node.js with npm.
  pause
  exit /b 1
)

if not exist "package.json" (
  echo [ERROR] package.json is missing. Extract the complete project ZIP.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [SETUP] Installing dependencies for this machine...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo [ERROR] Dependency installation failed. Review the output above.
    pause
    exit /b 1
  )
)

echo.
echo [READY] Launching Vigil.OS locally.
echo Open http://localhost:8080/login in Brave, Chrome or Edge.
echo Use a normal browser tab, not an embedded preview.
echo Stop the server with Ctrl+C.
echo.
call npm run dev
if errorlevel 1 (
  echo [ERROR] The local server stopped with an error.
  pause
  exit /b 1
)
endlocal
