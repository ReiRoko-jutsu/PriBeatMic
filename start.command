#!/bin/sh
# Double-click launcher for macOS (as start.command) and Linux (as start.sh).
cd "$(dirname "$0")" || exit 1

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed yet."
  echo "Download the LTS version from https://nodejs.org, install it, then run this again."
  (open https://nodejs.org || xdg-open https://nodejs.org) >/dev/null 2>&1
  printf "Press Enter to close..."; read -r _
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "First start: installing PriBeatMic. This needs internet and takes a few minutes..."
  npm install || { echo "Install failed. Check your internet connection."; printf "Press Enter to close..."; read -r _; exit 1; }
fi

echo "Starting PriBeatMic..."
npm start
