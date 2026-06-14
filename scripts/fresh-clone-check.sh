#!/usr/bin/env bash
# scripts/fresh-clone-check.sh
# Phase 6F-lite fresh-clone simulation.
#
# Simulates what a public-clone user experiences by copying the StudyCatch
# OSS tree into a /tmp directory and running the full release gate there.
#
# Steps:
#   1. Create /tmp/studycatch-fresh-clone-*
#   2. rsync the OSS tree with excludes (no node_modules, no .git, no local
#      config, no workspace data, no .DS_Store)
#   3. Run npm test
#   4. Run npm run demo:e2e
#   5. Run npm run scan:privacy
#   6. Run npm run scan:release
#   7. Print PASS / FAIL
#
# Constraints honored:
#   * Only writes under /tmp/studycatch-fresh-clone-*
#   * Never reads the private prototype workspace (developer-local)
#   * Never copies parent OPC repo content
#   * Never copies node_modules
#   * Never copies .git from anywhere
#   * Never accesses network
#   * Never publishes anything

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

FRESH_DIR="$(mktemp -d /tmp/studycatch-fresh-clone-XXXXXX)"

echo "============================================================"
echo " StudyCatch — fresh-clone simulation"
echo "============================================================"
echo " source repo:  ${REPO_ROOT}"
echo " fresh clone:  ${FRESH_DIR}"
echo "============================================================"
echo

# ----------------------------------------------------------------------------
# Step 1: rsync with excludes

echo "--- step 1: rsync into fresh clone (excludes applied) ---"

# Use rsync if available; otherwise fall back to a tar pipeline.
RSYNC_EXCLUDES=(
  --exclude 'node_modules/'
  --exclude '.git/'
  --exclude 'StudyCatchData/'
  --exclude 'study-catch-data/'
  --exclude '*.local.yaml'
  --exclude '*.local.yml'
  --exclude '.DS_Store'
  --exclude '.env'
  --exclude '.env.*'
  --exclude 'data/'
  --exclude 'private/'
  --exclude 'runtime-data/'
  --exclude 'logs/'
  --exclude '*.log'
  --exclude '*.tmp'
  --exclude '*.cache'
  --exclude '.vscode/'
  --exclude '.idea/'
)

if command -v rsync >/dev/null 2>&1; then
  rsync -a "${RSYNC_EXCLUDES[@]}" "${REPO_ROOT}/" "${FRESH_DIR}/"
else
  # Fallback: tar with excludes piped into tar extract.
  # This is slower but works without rsync.
  tar -C "${REPO_ROOT}" -cf - \
    --exclude='node_modules' \
    --exclude='.git' \
    --exclude='StudyCatchData' \
    --exclude='study-catch-data' \
    --exclude='*.local.yaml' \
    --exclude='*.local.yml' \
    --exclude='.DS_Store' \
    --exclude='.env' \
    --exclude='.env.*' \
    --exclude='data' \
    --exclude='private' \
    --exclude='runtime-data' \
    --exclude='logs' \
    --exclude='*.log' \
    --exclude='*.tmp' \
    --exclude='.vscode' \
    --exclude='.idea' \
    . | tar -C "${FRESH_DIR}" -xf -
fi

# Defense in depth: nuke any excluded files that slipped through.
find "${FRESH_DIR}" -name '.DS_Store' -delete 2>/dev/null || true
find "${FRESH_DIR}" -name '*.local.yaml' -delete 2>/dev/null || true
find "${FRESH_DIR}" -name '*.local.yml' -delete 2>/dev/null || true
find "${FRESH_DIR}" -name '.env' -delete 2>/dev/null || true
rm -rf "${FRESH_DIR}/node_modules" 2>/dev/null || true
rm -rf "${FRESH_DIR}/.git" 2>/dev/null || true
rm -rf "${FRESH_DIR}/StudyCatchData" 2>/dev/null || true

echo "fresh clone content size:"
du -sh "${FRESH_DIR}" 2>/dev/null | head -1
echo

# ----------------------------------------------------------------------------
# Step 2: run release gates inside the fresh clone

FAIL=0

run_gate() {
  local label="$1"
  shift
  echo "--- gate: ${label}"
  if ( cd "${FRESH_DIR}" && "$@" ); then
    echo "[PASS] ${label}"
  else
    echo "[FAIL] ${label}"
    FAIL=1
  fi
  echo
}

# Note: npm test requires yaml@2.9.0 to be installed. The fresh clone has no
# node_modules (we excluded it). We re-install yaml from the existing
# node_modules cache (no network needed because the package-lock pins yaml
# and the cache contains it from the source install).
#
# If npm install needs network, this step will fail and the gate will report
# it. The gate intentionally does NOT bypass npm install — a real fresh
# clone user has to run it too.

echo "--- step 2a: install dependencies (offline cache, no network expected)"
if ( cd "${FRESH_DIR}" && npm install --no-audit --no-fund --prefer-offline ); then
  echo "[PASS] npm install"
else
  echo "[FAIL] npm install"
  FAIL=1
fi
echo

# Step 2b: npm test
run_gate "npm test" npm test

# Step 2c: npm run test:review-loop
run_gate "npm run test:review-loop" npm run test:review-loop

# Step 2d: npm run test:feynman-export
run_gate "npm run test:feynman-export" npm run test:feynman-export

# Step 2e: npm run demo:e2e (cleanup to keep /tmp tidy)
run_gate "npm run demo:e2e" npm run demo:e2e -- --cleanup

# Step 2f: npm run scan:privacy
run_gate "npm run scan:privacy" npm run scan:privacy

# Step 2g: npm run scan:release
run_gate "npm run scan:release" npm run scan:release

# ----------------------------------------------------------------------------
# Step 3: final summary

echo "============================================================"
if [[ ${FAIL} -eq 0 ]]; then
  echo " RESULT: PASS — fresh clone is release-ready"
  echo "============================================================"
  echo " Fresh clone preserved at: ${FRESH_DIR}"
  echo " Inspect it to verify a public user's first-run experience."
  exit 0
else
  echo " RESULT: FAIL — fresh clone failed one or more release gates"
  echo "============================================================"
  echo " Fresh clone preserved at: ${FRESH_DIR} for inspection."
  exit 1
fi
