#!/usr/bin/env bash
# Use only with a disposable PostgreSQL instance on loopback port 55482.
set -euo pipefail
cd "$(dirname "$0")/.."
export DB_URL=jdbc:postgresql://127.0.0.1:55482/payflow
export DB_USER=payflow DB_PASS="${PGPASSWORD:-payflow}"
export SERVER_PORT=18080 SERVER_ADDRESS=127.0.0.1
export JWT_SECRET=disposable-local-test-secret-at-least-32-bytes
export POS_URL=http://localhost:18081 APP_URL=http://localhost:5173
export EXPO_PUBLIC_API_URL=http://127.0.0.1:18080 VITE_API_BASE_URL=http://127.0.0.1:18080

npm --prefix frontend run build
npm --prefix mobile run build
java -jar backend/target/backend-0.0.1.jar &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for attempt in {1..60}; do
  kill -0 "$server"
  if curl -fs "$EXPO_PUBLIC_API_URL/api/products" >/dev/null; then
    npm --prefix mobile run e2e
    exit 0
  fi
  sleep 1
done
echo "API did not start in 60 seconds" >&2
exit 1
