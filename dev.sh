#!/usr/bin/env bash
set -e
REPO="$(cd "$(dirname "$0")" && pwd)"

# Kill anything on our ports
lsof -ti:5174  | xargs kill -9 2>/dev/null || true
lsof -ti:8082  | xargs kill -9 2>/dev/null || true
lsof -ti:8083  | xargs kill -9 2>/dev/null || true
lsof -ti:50051 | xargs kill -9 2>/dev/null || true
sleep 1

# Build services
echo "Building services…"
go build -o /tmp/juno-content  "$REPO/services/content/cmd/server"
go build -o /tmp/juno-identity "$REPO/services/identity/cmd/server"
echo "Build OK"

# Start backend — restart automatically if they crash
restart() {
  local name=$1; shift
  local log=$1; shift
  while true; do
    echo "[$name] starting…"
    "$@" >> "$log" 2>&1
    echo "[$name] exited (status $?), restarting in 2s…"
    sleep 2
  done
}

restart content  /tmp/content-service.log \
  env CONTENT_DB_URL="postgres://lukemakhanu@localhost:5432/content" \
      IDENTITY_JWT_SECRET=juno-stage-dev-secret-32-bytes-ok \
  /tmp/juno-content &

restart identity /tmp/identity-service.log \
  env IDENTITY_DB_URL="postgres://lukemakhanu@localhost:5432/identity" \
      IDENTITY_JWT_SECRET=juno-stage-dev-secret-32-bytes-ok \
  /tmp/juno-identity &

# Wait for backends to be ready
echo "Waiting for backends…"
for port in 8082 8083; do
  for i in $(seq 1 20); do
    nc -z localhost $port 2>/dev/null && break
    sleep 0.5
  done
  nc -z localhost $port && echo "  :$port ready" || echo "  :$port TIMEOUT"
done

# Start frontend (foreground — Ctrl-C kills everything via trap)
trap 'echo "Shutting down…"; kill 0' INT TERM

cd "$REPO/frontend/client"
npm run dev
