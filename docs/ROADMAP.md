# Roadmap

## Phase 6A — Architecture Skeleton
- repository skeleton
- configuration contract
- adapter matrix
- privacy boundary
- synthetic demo topic

## Phase 6B — Capture, Tags and Digest

### Phase 6B.0 — Functional Specification
- object model
- storage model
- tagging rules
- Digest profiles
- review and correction rules
- planned command contract
- config contract
- synthetic workflow example

### Phase 6B.1 — Runtime Design (SPECIFICATION ONLY)
- runtime language decision: Node.js ESM, minimum Node 20, macOS-first
- Portable Core boundary vs optional adapter boundary
- canonical Markdown + YAML frontmatter serialization design
- config loader design: resolution order (CLI > env > ./local.yaml > ~/.config/), path expansion
- 7-layer fail-closed validation design (Config → Path → Object → Semantic → Privacy → Atomic Write → Index)
- Agent-Core JSON handoff contract for capture drafts, digest bundles, tag proposals
- fixture plan: 13 positive fixtures + 23 negative fixtures + coverage gate metrics
- privacy scanner design: 4 scope modes (oss/shareable/staged/path), 9 detection categories
- Phase 6B.2 implementation plan with dependency probe and 8 sub-phases (6B.2A–6B.2H)

### Phase 6B.1.1 — StudyCatch Naming, Material Intake & Reuse Registry Patch

- public naming: StudyCatch
- public repository: study-catch
- public Skill: study-catch
- CLI: study-catch
- Slash Command: /study-catch
- MaterialRecord
- PDF intake
- save-first Material workflow
- optional Extractor Adapter boundary
- Quick Start specification
- Reuse Registry
- WorkBuddy mobile file intake planning

### Phase 6B.2A — Dependency Probe

- Node >= 20 available
- npm available
- yaml, js-yaml, notedmd, markmap, playwright not installed
- YAML installation confirmation required

### Phase 6B.2A.1 — YAML Dependency Bootstrap

Completed:

- minimal Node package manifest
- ESM package boundary
- Node >= 20 engine boundary
- exact-version YAML dependency
- package-lock generation
- YAML ESM import probe
- valid YAML parse probe
- invalid YAML rejection probe
- YAML round-trip probe
- dependency tree probe
- node_modules gitignore

Boundary:

```text
Dependency bootstrap only.
Portable Core runtime is not implemented.
```

Next:

```text
Phase 6B.2B — Runtime Bootstrap
```

### Phase 6B.2B — Runtime Bootstrap

Completed:

- minimal ESM CLI
- help
- version
- Doctor
- Config resolution
- YAML parsing
- bootstrap-level Config validation
- data-root boundary guard
- JSON Report
- optional report output inside data root
- Node built-in Bootstrap tests

Boundary:

```text
Infrastructure only.
No Topic, Capture, Material, Tag or Digest runtime exists yet.
```

Next:

```text
Phase 6B.2C — Config, Paths, Frontmatter and Canonical Atomic Write
```

### Phase 6B.2C — Config, Paths, Frontmatter & Canonical Atomic Write

Completed:

- yaml-safe: fail-closed YAML parsing with object shape guard
- workspace-paths: workspace root directory contract with normalization
- markdown-frontmatter: parse/stringify YAML frontmatter with canonical key ordering
- atomic-write: temp file + rename with symlink escape protection
- canonical-markdown: read/write canonical Markdown files
- paths additions: assertSafeRelativePath, resolveInsideRoot, redactAbsolutePath
- config-loader: storage_mode validation, workspacePaths
- json-report: refactored to use atomicWriteJson
- cli doctor: reports storage_mode and workspace_directories
- foundation tests

Boundary:

```text
Foundation infrastructure only.
No learning business object is implemented yet.
```

Next:

```text
Phase 6B.2C.1 — Core Foundation Contract Alignment Audit
```

### Phase 6B.2C.1 — Core Foundation Contract Alignment Audit

Completed:

- canonical API audit
- Doctor mutation boundary verification
- loadConfig read-only verification
- dependency boundary check
- privacy boundary check
- 6 canonical API gaps identified
- workspace directory contract drift identified

Next:

```text
Phase 6B.2C.2 — Core Foundation Contract Alignment Patch
```

### Phase 6B.2C.2 — Core Foundation Contract Alignment Patch

Completed:

- canonical YAML API alignment (stringifyYamlObject, sortObjectKeysDeep)
- canonical Workspace API alignment (DEFAULT_WORKSPACE_DIRECTORIES, normalizeWorkspaceConfig)
- canonical Markdown Frontmatter API alignment (parseMarkdownDocument, serializeMarkdownDocument)
- workspace-root directory contract (5 root-level dirs: topics, _unrouted, attachments, exports, reports)
- topic-level directory deferral
- permanent read-only Config Loader (ensureDirs removed)
- Doctor mutation boundary regression protection
- missing Foundation docs created

Next:

```text
Phase 6B.2D — Topic, Capture and Correction Runtime
```

### Phase 6B.2D.4A — Contract Surface & Field Normalization Patches

- 6B.2D.4A — Canonical API, JSON Draft CLI, plan_references
- 6B.2D.4A.2 — Capture Import Field Normalization (source_file_path canonical, photo_path legacy)
- 6B.2D.4A.4 — Handwritten OCR Draft Normalization (original_extracted_text canonical, content legacy, error report sanitization)
- 6B.2D.4A.6 — Runtime Wrapper & Safe Import Report (canonical object-wrapper API, reduced report projection)
- 6B.2D.4A.8 — Runtime Argument Normalizer (four-arg positional, missing payload fail-closed)

### Phase 6B.2D.4B — Handwritten Review Contract Patch

Completed:

- Canonical attachment storage (topics/<topic-id>/attachments/, _unrouted/attachments/)
- Data-root-relative attachment_refs
- SHA-256 integrity verification
- latest_handwritten fail-closed selector
- correction_history append-only (legacy corrections migrated)
- Review transitions (confirm/correct/reject with pending-review tag removal)
- Safe CLI report projection (projectCorrectionReport)
- CLI latest_handwritten support in confirm/correct/reject
- 52 new REVIEW-* tests (372 total)

Next: 6B.2D.4B.1 — Milestone Independent Read-Only Audit

### Phase 6B.2D.4B.4 — Pending Review Active Topic & Public Report Contract Patch

Completed:

- pending-review defaults to active topic
- explicit topic_id overrides active topic
- ACTIVE_TOPIC_NOT_SET when both missing
- public report contract: status, topic_id, count, items[]
- no relative_path in public output
- listPendingReviewRecords (internal full records)
- listPendingReview (public safe summaries)
- 21 PENDING-CONTRACT tests (414 total)
- 5× stability runs all pass

Next: 6B.2D.4B.5 — Final Milestone Independent Read-Only Verification

### Phase 6B.2E.0 — Local Workspace, Wiki LLM & Multi-Entry Fast Specification

Specification only (no runtime implementation).

Created specs:

- `docs/V01_PRODUCT_BOUNDARY.md`
- `docs/LOCAL_WORKSPACE_DISCOVERY_SPEC.md`
- `docs/WIKI_LLM_PROGRESSIVE_ONBOARDING_SPEC.md`
- `docs/MATERIAL_LAYER_STORAGE_SPEC.md`
- `docs/MULTI_ENTRY_SYMMETRIC_CAPABILITY_SPEC.md`
- `docs/FUTURE_COMMERCIAL_INTERFACE_RESERVATION.md`
- `docs/V01_FAST_PATH_ROADMAP.md`

Frozen decisions:

```text
v0.1: headless-first, local-first, existing surfaces first
capture review runtime: FROZEN
material layer: save-original-first, SHA-256, deferred extraction
wiki LLM: optional, progressive, promotion gate enforced
multi-entry: symmetric capability model, no fixed channel roles
commercial: interface reservation only, no implementation
audit: milestone-level only, no micro-patch audits
```

Next: 6B.2E — Material Intake Runtime

### Phase 6B.2E — P0 Material Intake Runtime

Completed:

```text
Phase 6B.2E.0
→ Local Workspace, Wiki LLM & Multi-Entry Fast Specification
→ COMPLETE

Phase 6B.2E
→ P0 Material Intake Runtime
→ COMPLETE
```

Implemented:

- `src/material/material-body.mjs` — type/enum validation
- `src/material/material-runtime.mjs` — `importMaterial`, `listMaterials`, `getMaterial`, `findMaterialRecordFile`
- `src/material/material-report-projection.mjs` — safe public report projections
- CLI commands: `material import`, `material list`, `material get`
- Workspace init creates `_unrouted/materials/`
- Topic-level `materials/originals/`, `materials/records/`, `materials/extracted/` created on first import
- Bootstrap contract alignment: `material` moved from `RESERVED_NOT_IMPLEMENTED_COMMANDS` to `IMPLEMENTED_COMMANDS`

Supported types:

```text
PDF
Markdown
TXT
Image
```

Capabilities:

```text
save-original-first
SHA-256 preservation
active topic routing
_unrouted fallback
Markdown / TXT native extraction
PDF / Image deferred extraction
safe public reports
```

Tests:

```text
68 MATERIAL-* tests
482 total tests passing
5× stability runs all pass
```

Dependency:

```text
yaml@2.9.0 only
```

See `docs/MATERIAL_INTAKE_RUNTIME.md`.

Next: 6B.2E.1 — Material Intake Runtime Independent Milestone Audit

### Phase 6B.2E.2 — Material List CLI Contract Alignment Patch

Completed:

```text
SC-6B2E1-001 → material list defaults to Active Topic when --topic-id omitted
SC-6B2E1-002 → --unrouted is presence-only boolean flag (order-independent)
SC-6B2E1-003 → real CLI order tests replace masked legacy tests
```

Aligned:

```text
src/lib/parse-cli.mjs
  + MATERIAL_BOOLEAN_FLAGS = ['--unrouted']
  + parseExtraFlags(argv, knownFlags, booleanFlags) — presence-only booleans

src/material/material-runtime.mjs
  ~ listMaterials rewritten as polymorphic:
    - object-wrapper ({dataRoot, workspacePaths, topicId, unrouted}) → {topic_id, items}
    - positional (dataRoot, topicId, opts) → items[] (backward compat)
  + topic resolution: unrouted > explicit > active > ACTIVE_TOPIC_NOT_SET
  + MATERIAL_LIST_SCOPE_CONFLICT for unrouted + topic_id combo
  + wrapper path normalizes topicId='_unrouted' to unrouted=true (symmetry)

src/cli.mjs
  ~ runMaterial list branch delegates to runtime listMaterials wrapper
  - dropped CLI-level MATERIAL_TOPIC_CONFLICT throw (runtime owns)
  - dropped CLI-level MATERIAL_TOPIC_ID_REQUIRED throw (runtime owns)
  + uses returned {topic_id, items} directly in report
```

Behavior matrix:

```text
material list                          → active topic (or ACTIVE_TOPIC_NOT_SET)
material list --topic-id <id>          → explicit topic
material list --unrouted               → _unrouted scope
material list --topic-id X --unrouted  → MATERIAL_LIST_SCOPE_CONFLICT
material list --topic-id _unrouted     → _unrouted scope (legacy form)
```

Material import retains save-first `_unrouted` fallback — write path preserves data, read path fails closed.

Tests:

```text
17 new MATERIAL-LIST-CONTRACT tests + 1 repurposed CLI test
86 MATERIAL-* tests total (was 68)
499 total tests passing
3× test:material + 2× npm test stability confirmed
```

Synthetic smoke:

```text
/tmp/sc-smoke-6b2e2/smoke.sh — 25 steps, 43 checks, all pass
```

See `docs/MATERIAL_LIST_CLI_CONTRACT_ALIGNMENT_PATCH.md`.

Next: 6B.2E.3 — Material Layer Independent Milestone Audit

### Phase 6B.2E.4 — Unrouted Material Public Projection & Scope Guard Patch

Completed:

```text
SC-6B2E3-001 → Public Report shape
  formal topic  → topic_id = <id>, unrouted = false
  unrouted scope → topic_id = null,    unrouted = true
  internal "_unrouted" sentinel never leaks

SC-6B2E3-002 → Scope Conflict Guard order
  conflict check runs BEFORE _unrouted normalization
  listMaterials({topicId: '_unrouted', unrouted: true}) → MATERIAL_LIST_SCOPE_CONFLICT
```

Aligned:

```text
src/material/material-runtime.mjs
  + callerPassedTopicId from RAW caller input
  + scope conflict check BEFORE _unrouted normalization
  - removed unreachable post-normalization throw
  + positional listMaterials(dataRoot, '_unrouted') preserved

src/material/material-report-projection.mjs
  + projectMaterialsListedSummary(scope, items)
    → translates internal _unrouted sentinel into public envelope
    → {topic_id: null, unrouted: true} when scope === '_unrouted'
    → {topic_id: <id>, unrouted: false} otherwise

src/cli.mjs
  ~ runMaterial list branch delegates envelope to projectMaterialsListedSummary
```

Behavior matrix:

```text
listMaterials({dataRoot, unrouted: true})                        → succeeds (internal scope=_unrouted)
listMaterials({dataRoot, topicId: '<id>', unrouted: true})       → MATERIAL_LIST_SCOPE_CONFLICT
listMaterials({dataRoot, topicId: '_unrouted', unrouted: true})  → MATERIAL_LIST_SCOPE_CONFLICT
listMaterials(dataRoot, '_unrouted')                             → positional backward compat

CLI material list --unrouted                                     → public {topic_id: null, unrouted: true}
CLI material list --topic-id <id>                                → public {topic_id: <id>, unrouted: false}
```

Tests:

```text
16 new tests (5 PROJECTION + 5 GUARD + 3 PRIVACY + 3 REGRESSION)
102 MATERIAL-* tests total (was 86)
515 total tests passing
3× test:material + 2× npm test stability confirmed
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

See `docs/UNROUTED_MATERIAL_PUBLIC_PROJECTION_SCOPE_GUARD_PATCH.md`.

Next: 6B.2E.5 — Final Focused Independent Re-Audit

### Phase 6B.2D.4B.2 — Handwritten Review Milestone Alignment Patch

Completed:

- F-001: pending-review CLI returns safe summary only
- F-002: getEffectiveCaptureText reads merged correction_history
- F-003: REVIEW-LATEST-007 uses deterministic captured_at
- projectCaptureSafeSummary helper
- 21 ALIGN-* tests (393 total)
- 5× stability runs all pass

Next: 6B.2E — Material Intake + Original Preservation + Extraction State

```text

### Phase 6B.2 — Runtime Implementation
- topic router
- capture storage
- review and correction
- tagging
- Digest generation
- indexes
- tests

## Phase 6C — Canonical Learning Note and HTML
- formatted Markdown
- HTML renderer
- mobile preview

## Phase 6D — Mind Map and Export
- interactive mind map
- Markdown export
- PDF export
- PNG export

### Phase 6D.1 — Feynman Interaction Runtime + Markdown/Markmap Export (v0.1 scope)

Implemented:

- `src/feynman/feynman-body.mjs` — validators, state machine, agent-feedback helpers
- `src/feynman/feynman-runtime.mjs` — start / answer / feedback / complete / list / get
- `src/feynman/feynman-report-projection.mjs` — list / summary / detail projections (privacy-layered)
- `src/export/export-body.mjs` — validators, path resolution, markmap-include-private guard
- `src/export/markdown-export.mjs` — topic / digest / feynman markdown exports
- `src/export/markmap-export.mjs` — zero-dependency heading-only Markmap-compatible output
- `src/export/export-report-projection.mjs` — export envelope
- CLI commands: `feynman start/answer/feedback/complete/list/get`, `export topic/digest/feynman/markmap`
- Workspace init adds `reports/exports/` and `state/feynman-interactions/`
- Bootstrap contract alignment: `feynman` and `export` moved from `RESERVED_NOT_IMPLEMENTED_COMMANDS` to `IMPLEMENTED_COMMANDS`

Scope decisions:

```text
FeynmanInteractionRecord scope:
  topic_id required (or active topic)
  digest_id optional (must exist when provided)

Markmap output:
  vanilla Markdown headings + bullets only
  no frontmatter, no private notes, no learner/feedback bodies
  refuses --include-private with MARKMAP_INCLUDE_PRIVATE_FORBIDDEN

Deferred from v0.1:
  pdf, png, html, docx — all fail with EXPORT_FORMAT_INVALID (deferred=true)
```

Tests:

```text
130 FEYNMAN-* / EXPORT-* / PRIVACY-* / CLI-* / REGRESSION-* tests
749 total tests passing across the runtime
```

Dependency:

```text
yaml@2.9.0 only
```

## Phase 6E — Feynman Ladder
- topic scope
- material scope
- L0–L6 levels
- session output

## Phase 6F — Scheduler and Delivery
- manual review
- local scheduler
- macOS launchd
- WorkBuddy Automation adapter
- Bot push smoke test

## Phase 6G — Open Source Packaging
- public README
- install docs
- clean clone test
- synthetic demo
- privacy audit
- release checklist

## Fast Path (Phase 6B.2E.0 Direction)

Per `docs/V01_FAST_PATH_ROADMAP.md`, the v0.1 fast path compresses downstream phases:

```text
Phase 6C
→ Tags + Digest + Scheduled Review           [COMPLETE — Phase 6C.1]

Phase 6D
→ Mind Map + MD/PDF/PNG Export + Feynman

Phase 6E
→ Setup Wizard + SKILL.md + Installer + Optional Adapters

Phase 6F-lite
→ License Gate + Privacy Scan + Release Audit + Public OSS v0.1
```

Phase 6C.1 (current milestone) implemented:

```text
TagRecord (add / propose / confirm / reject / list)
DigestSourcePacketRecord (prepare)
DigestRecord (create / revise / approve / list / get / render)
ReviewScheduleRecord (add / list / due / complete)
CLI dispatch + workspace init
90 new tests in tests/business/review-loop.test.mjs
605 total tests passing
```

Frozen boundary:

```text
v0.1: headless-first, local-first, existing surfaces first
capture review runtime: FROZEN
material layer: save-original-first, SHA-256, deferred extraction
wiki LLM: optional, progressive, promotion gate enforced
multi-entry: symmetric capability model, no fixed channel roles
commercial: interface reservation only, no implementation
review loop Core: headless / deterministic / no LLM / no timers / no messaging
```

## Deferred
- Research Search
- Wiki Promotion
- Windows validation
- Linux validation
