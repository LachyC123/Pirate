#!/usr/bin/env bash
# Project 100 - launcher for macOS / Linux
set -e
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Node.js 22.13 or newer is required: https://nodejs.org/"; exit 1; }
[ -d node_modules ] || npm install
[ -f .env ] || cp .env.example .env
npm run build:client
echo "Open http://localhost:${P100_PORT:-8100}"
npm run server
