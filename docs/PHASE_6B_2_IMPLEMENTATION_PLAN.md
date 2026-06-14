# Phase 6B.2 Runtime Implementation Plan

## 1. Scope

Implement only:

```text
config loader
path boundary guard
frontmatter parser
atomic writer
JSON report writer
ID generator
topic commands
capture commands
review and correction
tag proposal workflow
Digest prepare
Digest draft validation
Digest commit
indexes
privacy scanner
doctor command
MaterialRecord
material import
original file preservation
PDF intake
TXT import
Markdown import
Word intake placeholder
scanned PDF intake placeholder
pending extraction state
pending review state
material eligibility
optional Extractor Adapter interface
synthetic fixtures
tests
```

## 2. Deferred

Do not implement:

```text
Renderer
HTML
PDF
PNG
Mind Map
Feynman runtime
Scheduler
Delivery push
Research Search
Wiki Promotion
Agent adapters
SKILL.md
Installers
Hooks
```

## 3. Dependency Probe

Before implementation:

```text
check Node version
check npm version
check whether YAML parser already exists
do not install until user confirmation
```

## 3.1 Dependency Bootstrap

Completed:

```text
6B.2A — Dependency Probe → completed
6B.2A.1 — YAML Dependency Bootstrap → completed
```

Installed:

```text
yaml 2.9.0 (exact, ESM-native, zero transitive dependencies)
```

## 4. Implementation Order

```text
6B.2A — Dependency Probe → completed
6B.2A.1 — YAML Dependency Bootstrap → completed
6B.2B — Runtime Bootstrap → completed
6B.2C — Config + Paths + Frontmatter + Atomic Write → completed
6B.2C.1 — Core Foundation Contract Alignment Audit → completed
6B.2C.2 — Core Foundation Contract Alignment Patch → completed
6B.2D — Topic + Capture + Correction → completed
6B.2D.1 — Contract Audit → completed
6B.2D.2 — Contract Alignment Patch → completed
6B.2D.3 — Independent Post-Patch Audit → completed
6B.2D.4A — Contract Surface Patch → completed
6B.2D.4A.2 — Capture Import Field Normalization Patch → completed
6B.2D.4A.4 — Handwritten OCR Draft Normalization & Error Report Sanitization Patch → completed
6B.2D.4A.6 — Runtime Wrapper & Safe Import Report Patch → completed
6B.2D.4A.8 — Runtime Argument Normalizer Patch → completed
6B.2D.4B — Handwritten Review Contract Patch → completed
6B.2D.4B.1 — Milestone Independent Read-Only Audit → completed
6B.2D.4B.2 — Handwritten Review Milestone Alignment Patch → completed
6B.2D.4B.4 — Pending Review Active Topic & Public Report Contract Patch → completed
6B.2D.4B.5 — Final Milestone Independent Read-Only Verification → pending
6B.2E.0 — Local Workspace, Wiki LLM & Multi-Entry Fast Specification → completed (spec only)
6B.2E — Material Intake + Original Preservation + Extraction State → completed
6B.2E.2 — Material List CLI Contract Alignment Patch → completed
6B.2E.4 — Unrouted Material Public Projection & Scope Guard Patch → completed
6B.2F — Tags + Digest Prepare / Commit
6B.2G — Privacy Scanner + Doctor
6B.2H — Fixtures + Test Matrix + Coverage Gate
6B.2I — Clean Synthetic Smoke Test
```

## 4.1 Phase 6B.2E — P0 Material Intake Runtime (COMPLETE)

Implemented:

```text
src/material/material-body.mjs
src/material/material-runtime.mjs
src/material/material-report-projection.mjs
```

Commands:

```text
material import
material list
material get
```

Tests:

```text
tests/business/material-intake.test.mjs
→ 68 MATERIAL-* tests
```

Test totals:

```text
bootstrap_test_case_count = 20
foundation_test_case_count = 83
business_test_case_count = 311
material_test_case_count = 68
total_test_case_count = 482
total_test_fail_count = 0
```

Dependency:

```text
yaml@2.9.0 only
```

Bootstrap Contract Alignment:

```text
tests/bootstrap/runtime-bootstrap.test.mjs
```

Synced to declare `material` as implemented:

```text
src/lib/constants.mjs
→ material moved from RESERVED_NOT_IMPLEMENTED_COMMANDS to IMPLEMENTED_COMMANDS

tests/bootstrap/runtime-bootstrap.test.mjs
→ BOOT-013 no longer lists material as reserved
```

This Bootstrap Contract Alignment is required surface bookkeeping, not scope expansion.

Infrastructure touched:

```text
src/lib/parse-cli.mjs
→ MATERIAL_SUBCOMMANDS = ['import', 'list', 'get']
→ material command parsing with --topic-id, --unrouted, --material-id,
  --source-file-path, --material-type, --description, --source,
  --review-status, --visibility, --input flags

src/cli.mjs
→ runMaterial() wires import/list/get to runtime + report projection

src/workspace/init-workspace.mjs
→ _unrouted/materials/ pre-created during workspace init

package.json
→ test:material script
→ aggregate test script includes material-intake.test.mjs
```

Public documentation synced:

```text
docs/MATERIAL_INTAKE_RUNTIME.md          → created
README.md                                 → Phase 6B.2E section
docs/OBJECT_MODEL.md                      → MaterialRecord P0 surface
docs/STORAGE_MODEL.md                     → Material layer runtime layout
docs/COMMAND_CONTRACT.md                  → Implemented vs reserved material commands
docs/VALIDATION_DESIGN.md                 → Material Intake validation + error codes
docs/ROADMAP.md                           → Phase 6B.2E COMPLETE + Fast Path
config/study-catch.config.example.yaml    → materials section verified
```

Next:

```text
Phase 6B.2E.1
→ Material Intake Runtime Independent Milestone Audit

Phase 6B.2E.2
→ Material List CLI Contract Alignment Patch
→ COMPLETE
```

## 4.2 Phase 6B.2E.2 — Material List CLI Contract Alignment Patch (COMPLETE)

Resolved three audit issues:

```text
SC-6B2E1-001 → material list defaults to Active Topic when --topic-id omitted
               ACTIVE_TOPIC_NOT_SET when no active topic and no --unrouted
SC-6B2E1-002 → --unrouted is presence-only boolean (order-independent with --config)
SC-6B2E1-003 → real CLI order tests replace masked legacy tests
```

Runtime:

```text
src/material/material-runtime.mjs
  listMaterials polymorphic:
    - wrapper ({dataRoot, workspacePaths, topicId, unrouted}) → {topic_id, items}
    - positional (dataRoot, topicId, opts) → items[]
  topic resolution: unrouted > explicit > active > ACTIVE_TOPIC_NOT_SET
  MATERIAL_LIST_SCOPE_CONFLICT for unrouted + topic_id combo
  wrapper path normalizes topicId='_unrouted' to unrouted=true (symmetry)
```

CLI parser:

```text
src/lib/parse-cli.mjs
  MATERIAL_BOOLEAN_FLAGS = ['--unrouted']
  parseExtraFlags(argv, knownFlags, booleanFlags) — presence-only booleans
```

CLI dispatcher:

```text
src/cli.mjs
  runMaterial list branch delegates to runtime listMaterials wrapper
  - dropped CLI-level MATERIAL_TOPIC_CONFLICT throw
  - dropped CLI-level MATERIAL_TOPIC_ID_REQUIRED throw
  + uses returned {topic_id, items} directly in report
```

Tests:

```text
tests/business/material-intake.test.mjs
→ 17 new MATERIAL-LIST-CONTRACT-* tests + 1 repurposed MATERIAL-CLI-006
→ 86 MATERIAL-* tests total (was 68)
```

Test totals:

```text
bootstrap_test_case_count = 19
foundation_test_case_count = 83
business_test_case_count = 311
material_test_case_count = 86
total_test_case_count = 499
total_test_fail_count = 0
```

Synthetic smoke:

```text
/tmp/sc-smoke-6b2e2/smoke.sh
→ 25 steps, 43 checks, all pass
→ covers init, topic create/switch, imports, all list paths,
  conflict, error paths, privacy leak scan, help text, get paths
```

Stability:

```text
3× test:material → all pass
2× npm test      → all pass
```

Public documentation synced:

```text
docs/MATERIAL_LIST_CLI_CONTRACT_ALIGNMENT_PATCH.md  → created
docs/COMMAND_CONTRACT.md                            → material list routing matrix
docs/MATERIAL_INTAKE_RUNTIME.md                     → import vs list routing split
README.md                                           → Phase 6B.2E.2 section
docs/ROADMAP.md                                     → Phase 6B.2E.2 COMPLETE
docs/PHASE_6B_2_IMPLEMENTATION_PLAN.md              → phase entry added
```

Boundary preserved:

```text
Did NOT modify:
  - src/capture/*
  - Capture Review Runtime
  - latest_handwritten selector
  - correction_history append-only contract
  - Pending Review public contract
  - Material Import storage layout
  - MaterialRecord structure
  - SHA-256 integrity logic
  - original_ref save directory
  - extraction logic
  - package.json dependencies
  - package-lock.json
```

Next:

```text
Phase 6B.2E.3
→ Material Layer Independent Milestone Audit

Phase 6B.2E.4
→ Unrouted Material Public Projection & Scope Guard Patch
→ COMPLETE
```

## 4.3 Phase 6B.2E.4 — Unrouted Material Public Projection & Scope Guard Patch (COMPLETE)

Resolved two same-root audit issues:

```text
SC-6B2E3-001 → Public Report shape
  formal topic  → topic_id = <id>, unrouted = false
  unrouted scope → topic_id = null,    unrouted = true
  internal "_unrouted" sentinel never leaks to user-visible output

SC-6B2E3-002 → Scope Conflict Guard order
  conflict check now runs BEFORE _unrouted normalization
  listMaterials({topicId: '_unrouted', unrouted: true}) → MATERIAL_LIST_SCOPE_CONFLICT
```

Runtime:

```text
src/material/material-runtime.mjs
  listMaterials wrapper:
    + callerPassedTopicId computed from RAW caller input
    + scope conflict check runs BEFORE _unrouted normalization
    - removed unreachable post-normalization conflict throw
    + positional listMaterials(dataRoot, '_unrouted') preserved
```

Projection:

```text
src/material/material-report-projection.mjs
  + projectMaterialsListedSummary(scope, items)
    scope === '_unrouted' → { topic_id: null,  unrouted: true,  ... }
    scope === <actual-id> → { topic_id: <id>,  unrouted: false, ... }
```

CLI:

```text
src/cli.mjs
  runMaterial list branch:
    + import projectMaterialsListedSummary
    + delegates envelope construction to projection helper
    - dropped inline report object literal
```

Tests:

```text
tests/business/material-intake.test.mjs
→ 16 new tests across 4 describe blocks:
  MATERIAL-UNROUTED-PROJECTION-001..005  (public envelope shape)
  MATERIAL-UNROUTED-GUARD-001..005       (conflict order + positional compat)
  MATERIAL-UNROUTED-PRIVACY-001..003     (no leak of paths, hashes, body, sentinel)
  MATERIAL-UNROUTED-REGRESSION-001..003  (import fallback, order independence, capture regression)
→ 3 existing tests updated (MATERIAL-CLI-004, MATERIAL-LIST-CONTRACT-011/012)
  topic_id === '_unrouted' → topic_id === null && unrouted === true
→ 102 MATERIAL-* tests total (was 86)
```

Test totals:

```text
bootstrap_test_case_count = 19
foundation_test_case_count = 83
business_test_case_count = 311
material_test_case_count = 102
total_test_case_count = 515
total_test_fail_count = 0
```

Stability:

```text
3× test:material → all pass
2× npm test      → all pass
```

Public documentation synced:

```text
docs/UNROUTED_MATERIAL_PUBLIC_PROJECTION_SCOPE_GUARD_PATCH.md  → created
docs/COMMAND_CONTRACT.md                                       → MATERIALS_LISTED envelope
docs/MATERIAL_INTAKE_RUNTIME.md                                → envelope + scope guard
README.md                                                      → Phase 6B.2E.4 section
docs/ROADMAP.md                                                → Phase 6B.2E.4 COMPLETE
docs/PHASE_6B_2_IMPLEMENTATION_PLAN.md                         → phase entry added
```

Boundary preserved:

```text
Did NOT modify:
  - src/capture/* (Capture Review Runtime untouched)
  - Material Import fallback (still save-first to _unrouted/)
  - MaterialRecord structure
  - Storage paths
  - SHA-256 / extraction logic
  - parse-cli.mjs (Boolean flag logic frozen from 6B.2E.2)
  - package.json dependencies (still yaml@2.9.0 only)
```

Next:

```text
Phase 6B.2E.5
→ Final Focused Independent Re-Audit
```

## 4G. Phase 6C — Review Loop Core Runtime (Tags + Digest + Schedule)

Spec (Phase 6C.0):

```text
Implement minimal closed loop from fragment capture → stage归纳 → scheduled review.
Core does NOT call LLM, does NOT install timers, does NOT send messages.
Defer: real LLM, Research Search, Wiki Promotion, Cron/launchd, Delivery Adapters,
       Mind Map, PDF/PNG export, Feynman, Setup Wizard, SKILL.md, Installer, UI.
```

Implemented (Phase 6C.1):

```text
src/tag/tag-body.mjs               — type/status/visibility/target_refs/label validators
src/tag/tag-runtime.mjs            — addTag / listTags / findTagFile / getTag / confirmTag / rejectTag
src/tag/tag-report-projection.mjs  — projectTag / projectTagListed / projectTagTransition

src/digest/digest-body.mjs         — profile/status/section validators + section merge
src/digest/digest-runtime.mjs      — prepareDigest / getPacket / createDigest / reviseDigest / approveDigest / listDigests / getDigest
src/digest/digest-render.mjs       — renderDigestMarkdown (excludes private_notes) / renderDigestForOutput
src/digest/digest-report-projection.mjs — packet/listed/summary/rendered projections

src/schedule/schedule-body.mjs     — cadence/profile validators + advanceDate (UTC)
src/schedule/schedule-runtime.mjs  — addSchedule / listSchedules / listDue / completeSchedule / getSchedule
src/schedule/schedule-report-projection.mjs — schedule/listed/due/completed projections

src/cli.mjs                        — runTag / runDigest / runSchedule dispatch
src/workspace/init-workspace.mjs   — creates state/review-schedules/ and reports/digest-source-packets/
src/lib/constants.mjs              — tag/digest/schedule moved from RESERVED → IMPLEMENTED
src/lib/parse-cli.mjs              — TAG/DIGEST/SCHEDULE subcommand parsing
package.json                       — test:review-loop script + aggregate test
```

Object model additions:

```text
TagRecord (object_type: tag, schema_version: 1)
  — type-driven initial status (user/system → confirmed; agent/relationship → pending)

DigestSourcePacketRecord (object_type: digest-source-packet, schema_version: 1)
  — partitions captures/materials into eligible / blocked / pending
  — effective_capture_texts / effective_material_texts remain internal

DigestRecord (object_type: digest, schema_version: 1)
  — append-only revision_history
  — shareable render excludes private_notes

ReviewScheduleRecord (object_type: review-schedule, schema_version: 1)
  — daily / weekly cadence
  — UTC-based next_due_at advance
```

Storage additions:

```text
topics/<topic-id>/tags/<tag_id>.md
topics/<topic-id>/digests/<digest_id>.md
state/review-schedules/<schedule_id>.md
reports/digest-source-packets/<packet_id>.md
```

Tests:

```text
tests/business/review-loop.test.mjs — 90 tests
  TAG-BODY-001..005        (5)
  TAG-001..015             (15)
  DIGEST-PREPARE-001..015  (15)
  DIGEST-001..025          (25)
  SCHEDULE-001..020        (20)
  REVIEW-LOOP-REGRESSION-001..005  (5)
  CLI-TAG / CLI-SCHEDULE / CLI-DIGEST  (5)

Total project tests: 605 passing
```

Did NOT modify:

```text
src/capture/* (Capture Review Runtime untouched)
src/material/* (Material Intake Runtime untouched)
tests/business/topic-capture-correction.test.mjs
tests/business/material-intake.test.mjs
package.json dependencies (still yaml@2.9.0 only)
```

Boundary:

```text
Core does NOT call LLM
Core does NOT install timers (cron / launchd)
Core does NOT send messages (WeChat / Feishu / WorkBuddy)
All dynamic tests use /tmp synthetic data only
No access to private learning-loop/ workspace
```

Next:

```text
Phase 6C.1
→ Review Loop Core Independent Milestone Audit
```

## 5. Safety

Implementation must never:

```text
read private runtime body
write into private runtime during synthetic tests
copy real notes
copy real attachments
initialize Git
commit files
```
