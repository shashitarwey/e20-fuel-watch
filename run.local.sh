#!/usr/bin/env bash
# Run E20 Fuel Watch locally — backend (Express API) + frontend (static site)
# are served by the same Node process on http://localhost:3000
set -euo pipefail

cd "$(dirname "$0")"

PORT="${PORT:-3006}"

# Install dependencies on first run
if [ ! -d node_modules ]; then
  echo "Installing dependencies…"
  npm install
fi

# Make sure MongoDB is running (skip check if using a remote MONGODB_URI)
if [ -z "${MONGODB_URI:-}" ] && ! lsof -ti tcp:27017 >/dev/null 2>&1; then
  echo "MongoDB is not running — starting it via Homebrew…"
  brew services start mongodb-community
  for i in $(seq 1 15); do
    lsof -ti tcp:27017 >/dev/null 2>&1 && break
    sleep 1
  done
  if ! lsof -ti tcp:27017 >/dev/null 2>&1; then
    echo "Could not start MongoDB. Start it manually, or set MONGODB_URI to a remote instance." >&2
    exit 1
  fi
fi

# Free the port if a previous instance is still running
if lsof -ti tcp:"$PORT" >/dev/null 2>&1; then
  echo "Port $PORT is busy — stopping the existing process…"
  lsof -ti tcp:"$PORT" | xargs kill 2>/dev/null || true
  sleep 1
fi

echo "Starting E20 Fuel Watch on http://localhost:$PORT"
PORT="$PORT" exec node server.js
