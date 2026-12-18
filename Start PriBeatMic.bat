@echo off
title PriBeatMic
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed yet.
  echo A web page will open. Download the LTS version, install it, then double-click this file again.
  start https://nodejs.org
  pause
  exit /b 1
)

if not exist node_modules (
  echo First start: installing PriBeatMic. This needs internet and takes a few minutes...
  call npm install
  if errorlevel 1 (
    echo Install failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

echo Starting PriBeatMic. You can close this window when you are done with the app.
call npm start
