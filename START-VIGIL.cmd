@echo off
setlocal
cd /d "%~dp0"
title Vigil.OS - Supabase Cloud
echo Starting the Supabase-connected Vigil.OS application.
echo Local-only uploads are disabled. A separate offline demo is available via npm run dev:demo.
call "%~dp0Start-Project2-Windows.cmd"
exit /b %errorlevel%
