#!/usr/bin/env sh
# No packages are installed by this script, no servers exposed publicly.
set -eu
cd "$(dirname "$0")/.."
if [ "${1:-}" = "--integration" ]; then
  : "${BAGYT_PG_BIN:?set BAGYT_PG_BIN to isolated PostgreSQL tools}"
  : "${BAGYT_MANAGED_WEB_DIST:?set BAGYT_MANAGED_WEB_DIST to the synthetic Web build in .cache}"
  [ "${BAGYT_WEB_SYNC:-}" = 1 ] || { echo 'Set BAGYT_WEB_SYNC=1 for a complete run' >&2; exit 64; }
  report=$(mktemp)
  trap 'rm -f -- "$report"' EXIT HUP INT TERM
  if ! (cd server && go test -buildvcs=false -race -p 1 -count=1 -timeout=75s -json ./internal/projects) > "$report"; then
    cat "$report" >&2
    exit 1
  fi
  node - "$report" <<'BAĞYT_JSON'
const fs = require('node:fs');
const lines = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse);
const required = ['TestPostgres','TestGuestSync','TestNativeSync','TestManagedLifecycle','TestManagedFamilyGrant','TestFamilyExpiry','TestBrowserSync'];
const completed = new Set(lines.filter(r => r.Action === 'pass' && r.Test).map(r => r.Test));
const missing = required.filter(test => !completed.has(test));
const skipped = lines.filter(r => r.Action === 'skip').map(r => r.Test || r.Package);
const nativeProof = process.env.BAGYT_NATIVE_GUEST_TEST ? [
  'Real Rust SQLite: stale selection rejected',
  'Web ↔ native frontend via simulated IPC + real pinned Go TLS',
  'Native consent withdrawal rejected before sending bytes',
] : [];
const browserOutput = lines.filter(r => r.Test === 'TestBrowserSync' && r.Action === 'output').map(r => r.Output).join('');
const missingProof = nativeProof.filter(mark => !browserOutput.includes(mark));
if (missing.length || skipped.length || missingProof.length) {
  console.error({missing, skipped, missingProof});
  process.exitCode = 1;
} else {
  console.log(required.concat(nativeProof).join('\n'));
  console.log('All required PostgreSQL/browser integrations passed; device QA is separate.');
}
BAĞYT_JSON
  exit
fi
[ "$#" -eq 0 ] || { echo 'Usage: check-foundation.sh [--integration]' >&2; exit 64; }
node node_modules/typescript/bin/tsc --noEmit
node --test packages/project-domain/test/*.test.ts packages/project-store/test/*.test.ts packages/scene/test/*.test.mjs
node --test packages/journeys/tests/*.test.mjs tests/reliability/project-fuzz.test.mjs
node --test packages/workspace/tests/*.test.mjs
node --test --test-isolation=none apps/native/store.test.mjs apps/mobile/mobile-home.test.mjs
node --test apps/site/tests/*.test.mjs
node node_modules/vite/bin/vite.js build apps/site
node node_modules/vite/bin/vite.js build apps/web
node node_modules/vite/bin/vite.js build apps/desktop
node node_modules/vite/bin/vite.js build apps/mobile
(cd server && go mod verify && go vet -buildvcs=false ./... && go test -buildvcs=false -count=1 ./...)
echo 'Foundation smoke is not integration acceptance. Without BAGYT_PG_BIN/BAGYT_WEB_SYNC, Go may skip PG and BrowserSync.'
# Full integration is a separate, single heavy job. Release evidence must list all
# required Test* pass events from go test -json; any skip or missing test is a hold.
# Native tests require Rust dependencies already fetched. Run explicitly with 1 job.
# cargo test --lib --locked --no-default-features -p bagyt-native -j1
# Browser test uses the built Web client on localhost; see tests/workspace-browser.cjs.
