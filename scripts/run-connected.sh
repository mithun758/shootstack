#!/bin/sh
# The four-person timing test needs a production build: a dev server compiles each route the first time it is used.
# Uses the database in DATABASE_URL / DIRECT_URL (point them at a local Postgres). Video: screenshots/stage-4d/video.
set -e
export NEXT_PUBLIC_LIVE_POLL_MS=1000
pnpm exec next build
OTP_TEST_NUMBERS='+919000*' DEMO_MODE=1 pnpm exec next start -p 3100 &
PID=$!
trap 'kill $PID' EXIT
until curl -s -o /dev/null http://localhost:3100/login; do sleep 1; done
E2E_CONNECTED=1 pnpm exec playwright test tests/e2e/connected-warehouse.spec.ts
