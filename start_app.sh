#!/bin/bash

echo "🚀 Starting AptKeep Apartment Maintenance SaaS..."

# Start Backend
cd /home/yash/Projects/apartment_fund_management/backend
./venv/bin/python seed.py
./venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000 &
BACKEND_PID=$!
echo "✅ Backend API running on http://localhost:8000 (PID: $BACKEND_PID)"

# Start Frontend
cd /home/yash/Projects/apartment_fund_management/frontend
npx vite --host 0.0.0.0 --port 3000 &
FRONTEND_PID=$!
echo "✅ Frontend Web App running on http://localhost:3000 (PID: $FRONTEND_PID)"

echo "-------------------------------------------------------"
echo "🌐 Open your browser at: http://localhost:3000"
echo "Press CTRL+C to stop both servers."
echo "-------------------------------------------------------"

trap "kill $BACKEND_PID $FRONTEND_PID" EXIT
wait
