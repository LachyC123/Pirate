# Project 100 - launcher for Windows PowerShell
Set-Location -Path $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Write-Error "Node.js 22.13 or newer is required: https://nodejs.org/"; exit 1 }
if (-not (Test-Path node_modules)) { npm install; if ($LASTEXITCODE) { exit 1 } }
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run build:client; if ($LASTEXITCODE) { exit 1 }
Start-Process "http://localhost:8100"
npm run server
