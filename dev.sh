#!/usr/bin/env bash
set -e
REPO="$(cd "$(dirname "$0")" && pwd)"

# Kill anything on our ports
lsof -ti:5174 | xargs kill -9 2>/dev/null || true
lsof -ti:8082 | xargs kill -9 2>/dev/null || true
lsof -ti:8083 | xargs kill -9 2>/dev/null || true
lsof -ti:50051 | xargs kill -9 2>/dev/null || true
sleep 1

# Build services
echo "Building services…"
go build -o /tmp/juno-content  "$REPO/services/content/cmd/server"
go build -o /tmp/juno-identity "$REPO/services/identity/cmd/server"

# Start backend
CONTENT_DB_URL="postgres://lukemakhanu@localhost:5432/content" \
  IDENTITY_JWT_SECRET=juno-stage-dev-secret-32-bytes-ok \
  /tmp/juno-content > /tmp/content-service.log 2>&1 &

IDENTITY_DB_URL="postgres://lukemakhanu@localhost:5432/identity" \
  IDENTITY_JWT_SECRET=juno-stage-dev-secret-32-bytes-ok \
  /tmp/juno-identity > /tmp/identity-service.log 2>&1 &

# Start frontend
cd "$REPO/frontend/client"
npm run dev
