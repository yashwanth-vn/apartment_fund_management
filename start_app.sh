#!/usr/bin/env bash
# Local development launcher: backend on :8000, frontend on :3000.
# Does NOT wipe data. For demo data run once: (cd backend && ./venv/bin/python seed.py --demo)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

cd "$ROOT/backend"
if [ ! -x venv/bin/python ]; then
  echo "Creating backend virtualenv..."
  python3 -m venv venv
  ./venv/bin/pip install -q -r requirements-dev.txt
fi
./venv/bin/python seed.py          # apply migrations + ensure a super admin exists
./venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload &
BACKEND_PID=$!

cd "$ROOT/frontend"
[ -d node_modules ] || npm install
npx vite --host 127.0.0.1 --port 3000 &
FRONTEND_PID=$!

trap 'kill $BACKEND_PID $FRONTEND_PID 2>/dev/null' EXIT INT TERM
echo "-------------------------------------------------------"
echo " App:      http://localhost:3000"
echo " API docs: http://localhost:8000/docs"
echo " Press Ctrl+C to stop."
echo "-------------------------------------------------------"
wait
