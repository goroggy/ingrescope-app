@echo off
rem Starts the built app on this computer and opens it in the default browser. Closing this window stops it.
title IngreScope
cd /d "%~dp0"
if not exist dist\index.html (
  echo The app is not built yet. Run: npm run build
  pause
  exit /b 1
)
call npm start
pause
