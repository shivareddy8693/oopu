#!/bin/sh
set -eu
cd "$(dirname "$0")"
(cd frontend && npm ci && node assets.mjs && npm run build)
exec python -m uvicorn backend.main:app --host 127.0.0.1 --port 8001
