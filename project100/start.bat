@echo off
REM Project 100 - one-click launcher for Windows
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js 22.13 or newer is required: https://nodejs.org/ & pause & exit /b 1)
if not exist node_modules (
  echo Installing dependencies...
  call npm install || (pause & exit /b 1)
)
if not exist .env copy .env.example .env >nul
echo Building the observer interface...
call npm run build:client || (pause & exit /b 1)
start "" http://localhost:8100
call npm run server
pause
