#!/usr/bin/env bash
# scripts/demo-e2e.sh
# Phase 6E-lite end-to-end synthetic demo.
#
# Walks a fresh-clone user through the full StudyCatch lifecycle on
# /tmp/studycatch-demo-* using only synthetic content from demo/.
#
# Coverage:
#   init
#   topic create + switch + current
#   capture add
#   material import markdown
#   digest prepare + create + approve
#   schedule add
#   feynman start + answer + feedback + complete
#   export digest markdown
#   export markmap
#
# Default behavior: leaves the demo workspace on disk at the printed path
# so the user can inspect generated Markdown / Markmap.
#
# Pass --cleanup to delete the workspace on success.
#
# Constraints honored:
#   * Only writes under /tmp/studycatch-demo-*
#   * No network
#   * No external dependencies
#   * Never reads /Users/*, never reads private prototype workspaces
#   * Never mutates the OSS repo

set -uo pipefail

# ----------------------------------------------------------------------------
# Repo root (path has spaces — quote carefully).

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
CLI="${REPO_ROOT}/src/cli.mjs"

# ----------------------------------------------------------------------------
# Flags

CLEANUP=0
if [[ "${1:-}" == "--cleanup" ]]; then
  CLEANUP=1
fi

# ----------------------------------------------------------------------------
# Workspace

WORKDIR="$(mktemp -d /tmp/studycatch-demo-XXXXXX)"
DATA_ROOT="${WORKDIR}/StudyCatchData"
mkdir -p "${DATA_ROOT}"

CONFIG="${WORKDIR}/study-catch.config.local.yaml"
cat >"${CONFIG}" <<YAML
version: 1
workspace:
  data_root: ${DATA_ROOT}
YAML

echo "============================================================"
echo " StudyCatch — synthetic end-to-end demo"
echo "============================================================"
echo " workspace:      ${WORKDIR}"
echo " data root:      ${DATA_ROOT}"
echo " config:         ${CONFIG}"
echo " cleanup at end: $([[ ${CLEANUP} -eq 1 ]] && echo yes || echo no)"
echo "============================================================"
echo

# ----------------------------------------------------------------------------
# CLI helper: pretty-print the status field of each report.

run() {
  local label="$1"
  shift
  echo "--- ${label}"
  node "${CLI}" "$@"
}

extract_status() {
  grep -oE '"status": *"[^"]+"' | head -1 | sed -E 's/"status": *//; s/"//g'
}

extract_id() {
  local key="$1"
  grep -oE "\"${key}\": *\"[^\"]+\"" | head -1 | sed -E "s/\"${key}\": *//; s/\"//g"
}

# ----------------------------------------------------------------------------
# 01. doctor (probe workspace-readiness on uninitialized workspace)

echo "=== 01. doctor (pre-init) ==="
run "doctor" doctor --config "${CONFIG}" | head -8
echo

# ----------------------------------------------------------------------------
# 02. init workspace

echo "=== 02. init workspace ==="
INIT_OUT="$(run "init" init --config "${CONFIG}")"
echo "${INIT_OUT}" | head -16
echo

# ----------------------------------------------------------------------------
# 03. topic create + switch + current

echo "=== 03. topic create ==="
TOPIC_OUT="$(run "topic create" topic create \
  --config "${CONFIG}" \
  --title "Nature Observation Basics" \
  --topic-id "nature-observation-101")"
echo "${TOPIC_OUT}" | extract_status
echo

echo "=== 04. topic switch ==="
run "topic switch" topic switch --config "${CONFIG}" --topic-id "nature-observation-101" | extract_status
echo

echo "=== 05. topic current ==="
run "topic current" topic current --config "${CONFIG}" | extract_status
echo

# ----------------------------------------------------------------------------
# 06. capture add

echo "=== 06. capture add (text capture) ==="
CAPTURE_OUT="$(run "capture add" capture add \
  --config "${CONFIG}" \
  --input-type text \
  --topic-id "nature-observation-101" \
  --content "Today I noticed that plant leaf shape and stone placement both affect perceived rhythm.")"
echo "${CAPTURE_OUT}" | extract_status
CAPTURE_ID="$(echo "${CAPTURE_OUT}" | extract_id 'capture_id')"
echo "capture_id = ${CAPTURE_ID}"
echo

# ----------------------------------------------------------------------------
# 07. material import markdown

SYNTHETIC_MATERIAL="${REPO_ROOT}/demo/synthetic-materials/plant-observation.md"

echo "=== 07. material import (markdown) ==="
MATERIAL_OUT="$(run "material import" material import \
  --config "${CONFIG}" \
  --source-file-path "${SYNTHETIC_MATERIAL}" \
  --topic-id "nature-observation-101" \
  --material-type markdown)"
echo "${MATERIAL_OUT}" | extract_status
MATERIAL_ID="$(echo "${MATERIAL_OUT}" | extract_id 'material_id')"
echo "material_id = ${MATERIAL_ID}"
echo

# ----------------------------------------------------------------------------
# 08. capture confirm (move capture out of pending-review)

echo "=== 08. capture confirm ==="
run "capture confirm" capture confirm --config "${CONFIG}" "${CAPTURE_ID}" | extract_status
echo

# ----------------------------------------------------------------------------
# 09. tag add (one user tag)

echo "=== 09. tag add (user tag) ==="
TAG_OUT="$(run "tag add" tag add \
  --config "${CONFIG}" \
  --topic-id "nature-observation-101" \
  --label "observation" \
  --tag-type user)"
echo "${TAG_OUT}" | extract_status
TAG_ID="$(echo "${TAG_OUT}" | extract_id 'tag_id')"
echo "tag_id = ${TAG_ID}"
echo

# ----------------------------------------------------------------------------
# 10. digest prepare (Source Packet)

echo "=== 10. digest prepare (Source Packet) ==="
PACKET_OUT="$(run "digest prepare" digest prepare \
  --config "${CONFIG}" \
  --topic-id "nature-observation-101")"
echo "${PACKET_OUT}" | extract_status
PACKET_ID="$(echo "${PACKET_OUT}" | extract_id 'packet_id')"
echo "packet_id = ${PACKET_ID}"
echo

# ----------------------------------------------------------------------------
# 11. digest create (with --input JSON)

DIGEST_INPUT="${WORKDIR}/digest-create-input.json"
cat >"${DIGEST_INPUT}" <<JSON
{
  "packet_id": "${PACKET_ID}",
  "profile": "topic-summary",
  "source_capture_ids": ["${CAPTURE_ID}"],
  "source_material_ids": ["${MATERIAL_ID}"],
  "tags": ["${TAG_ID}"],
  "sections": {
    "observations": [
      "Leaf shape asymmetry was visible across the stone light/shade gradient."
    ],
    "hypotheses": [
      "Light gradient may drive incremental asymmetry in leaf shape."
    ],
    "questions": [
      "Does the asymmetry persist when the stone is rotated?"
    ],
    "next_actions": [
      "Repeat the observation with two contrasting stone placements."
    ],
    "private_notes": [
      "Sentinel — must never appear in shareable exports."
    ]
  }
}
JSON

echo "=== 11. digest create (with --input JSON) ==="
DIGEST_OUT="$(run "digest create" digest create \
  --config "${CONFIG}" \
  --input "${DIGEST_INPUT}")"
echo "${DIGEST_OUT}" | extract_status
DIGEST_ID="$(echo "${DIGEST_OUT}" | extract_id 'digest_id')"
echo "digest_id = ${DIGEST_ID}"
echo

# ----------------------------------------------------------------------------
# 12. digest approve

echo "=== 12. digest approve ==="
run "digest approve" digest approve --config "${CONFIG}" --digest-id "${DIGEST_ID}" | extract_status
echo

# ----------------------------------------------------------------------------
# 13. schedule add (daily review)

echo "=== 13. schedule add (daily review) ==="
SCHED_OUT="$(run "schedule add" schedule add \
  --config "${CONFIG}" \
  --cadence daily \
  --topic-id "nature-observation-101" \
  --profile "topic-summary")"
echo "${SCHED_OUT}" | extract_status
SCHEDULE_ID="$(echo "${SCHED_OUT}" | extract_id 'schedule_id')"
echo "schedule_id = ${SCHEDULE_ID}"
echo

# ----------------------------------------------------------------------------
# 14. feynman start

echo "=== 14. feynman start ==="
FEYNMAN_OUT="$(run "feynman start" feynman start \
  --config "${CONFIG}" \
  --topic-id "nature-observation-101" \
  --prompt "Explain why the contrast between soft plant texture and hard stone texture helps composition.")"
echo "${FEYNMAN_OUT}" | extract_status
INTERACTION_ID="$(echo "${FEYNMAN_OUT}" | extract_id 'interaction_id')"
echo "interaction_id = ${INTERACTION_ID}"
echo

# ----------------------------------------------------------------------------
# 15. feynman answer

echo "=== 15. feynman answer ==="
run "feynman answer" feynman answer \
  --config "${CONFIG}" \
  --interaction-id "${INTERACTION_ID}" \
  --answer "The contrast makes each element stand out — soft plants read as alive, hard stones read as anchoring." | extract_status
echo

# ----------------------------------------------------------------------------
# 16. feynman feedback

echo "=== 16. feynman feedback ==="
run "feynman feedback" feynman feedback \
  --config "${CONFIG}" \
  --interaction-id "${INTERACTION_ID}" \
  --feedback "Good direction — also tie this back to scale and color." | extract_status
echo

# ----------------------------------------------------------------------------
# 17. feynman complete

echo "=== 17. feynman complete ==="
run "feynman complete" feynman complete \
  --config "${CONFIG}" \
  --interaction-id "${INTERACTION_ID}" \
  --user-correction "Add explicit reference to scale dependency." | extract_status
echo

# ----------------------------------------------------------------------------
# 18. export digest markdown

echo "=== 18. export digest markdown ==="
run "export digest" export digest \
  --config "${CONFIG}" \
  --digest-id "${DIGEST_ID}" | extract_status
echo

# ----------------------------------------------------------------------------
# 19. export markmap (topic scope)

echo "=== 19. export markmap (topic scope) ==="
run "export markmap" export markmap \
  --config "${CONFIG}" \
  --topic-id "nature-observation-101" | extract_status
echo

# ----------------------------------------------------------------------------
# 20. export feynman markdown (include-private, local-only)

echo "=== 20. export feynman markdown (include-private) ==="
run "export feynman" export feynman \
  --config "${CONFIG}" \
  --interaction-id "${INTERACTION_ID}" \
  --include-private | extract_status
echo

# ----------------------------------------------------------------------------
# 21. Final summary — list exported artifacts

echo "============================================================"
echo " Generated artifacts"
echo "============================================================"
echo " topics/nature-observation-101/exports/:"
ls -1 "${DATA_ROOT}/topics/nature-observation-101/exports/" 2>/dev/null | sed 's/^/   /'
echo " reports/exports/:"
ls -1 "${DATA_ROOT}/reports/exports/" 2>/dev/null | sed 's/^/   /'
echo "============================================================"
echo
echo " Demo workspace preserved at:"
echo "   ${WORKDIR}"
echo
echo " Inspect generated Markdown / Markmap there."
echo

# ----------------------------------------------------------------------------
# Cleanup (optional)

if [[ ${CLEANUP} -eq 1 ]]; then
  rm -rf "${WORKDIR}"
  echo " Cleanup complete — workspace removed."
fi

echo "============================================================"
echo " Phase 6E-lite synthetic demo: COMPLETE"
echo "============================================================"
