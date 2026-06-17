# StudyCatch

[简体中文](./README-CN.md) · English

> 随时收集，持续学习。

把桌面、手机和纸面上的学习碎片，养成自己的互动式学习项目脑。

```text
Catch anywhere. Learn continuously.
```

StudyCatch 是一个本地优先、Markdown 优先、可组合 Agent Adapter 的互动式学习系统。

它帮助用户：

- 从电脑端记录学习笔记
- 从手机端收集碎片想法
- 导入语音转写
- 拍摄并识别手写笔记
- 按 Topic 归档学习碎片和源文件
- 为 Capture 增加标签
- 生成阶段性 Digest
- 生成排版后的 Learning Note
- 导出 Markdown、HTML、PDF 与 PNG
- 生成交互式思维导图
- 使用费曼模式复习已有材料
- 按用户自定义时间生成回顾内容
- 按需接入 WorkBuddy，将手机变成低摩擦学习入口

## Principles

1. Local-first
2. Markdown as the canonical source
3. Portable Core before platform-specific adapters
4. User-controlled tags, folders and schedules
5. Source-derived content and agent suggestions must remain distinguishable
6. Handwritten OCR requires review before entering Digest
7. Private learning data must never enter the public repository
8. Research Search and Wiki Promotion are deferred by default

## Prerequisites

- **Node.js ≥ 20.** StudyCatch is a Node.js ESM CLI and the runtime
  enforces `MINIMUM_NODE_MAJOR = 20`. Check with `node --version` before
  installing. Node 18 and earlier are not supported in v0.1.1.
- **A terminal AI host** (WorkBuddy, Claude Code CLI, Codex, or any other
  terminal agent that can spawn a subprocess). StudyCatch does not
  distribute its own host; the Core only exposes the CLI.
- **Write access to a data root outside this repository.** The data root
  is where your Topics, Captures, Materials, Digests, and exports live.
  The repository itself is never a data root.

### Runtime availability

StudyCatch Core runs entirely on your local machine. There is **no cloud
component, no offline queue, no retry or replay layer** in v0.1.1. The
host (WorkBuddy, Claude Code CLI, etc.) must be running locally for
real-time message ingestion. If the host is offline, what can be
recovered from a chat surface depends on that surface's server-side
retention (typically hours to a few days). Offline reliability is
planned for a later phase.

## Installation for AI hosts

If an AI host (WorkBuddy, Claude Code CLI, Codex, or any other terminal
agent) is installing StudyCatch from a public GitHub URL or a ZIP archive,
the host MUST follow the FIRST_RUN protocol in [`SKILL.md`](./SKILL.md).
Quick summary:

- **From GitHub URL:** clone → `npm install` → invoke `node src/cli.mjs ...`
  from the clone. Do NOT rely on a pre-existing global `studycatch` binary
  unless the user explicitly approves it.
- **From ZIP:** treat the unzipped Skill root as the source. Locate
  `src/cli.mjs` inside it. Do NOT silently fall back to an older
  `npm link`-installed binary.
- **Workspace:** ask the user to confirm a path inside the host's writable
  workspace. Verify write access via `studycatch doctor --config <path>` —
  do not trust the host's file-write tool alone, because a CLI subprocess
  may have a different permission envelope.
- **`/tmp` rule:** the user MAY explicitly choose `/tmp` for tests. The
  Agent MUST NOT silently fall back to `/tmp` when the confirmed path is
  missing or unwritable.
- **Runtime report:** after installation, emit:
  ```text
  Skill source:    <clone path or ZIP extraction directory>
  Runtime source:  <absolute path to src/cli.mjs that executed>
  Config source:   explicit | cwd | home | env
  Workspace:       <user-confirmed absolute data root>
  Version:         <output of `studycatch --version`>
  ```

See [`SKILL.md`](./SKILL.md) for the full FIRST_RUN protocol, exact command
surface, and host-specific guidance.

## Quickstart — 10-minute local demo

The fastest way to see StudyCatch do something useful is the synthetic demo
script. It runs the full lifecycle (init → topic → capture → material →
digest → schedule → feynman → export) against a `/tmp/studycatch-demo-*`
workspace using only the synthetic materials bundled under `demo/`.

```bash
# from the repository root, after clone
npm install               # installs only yaml@2.9.0
npm run demo:e2e          # runs the full synthetic lifecycle
npm run demo:e2e -- --cleanup   # same, plus removes the /tmp workspace at end
```

The demo never reads or writes anywhere outside `/tmp`. It never touches
your home directory, never touches any real learning data, and never
accesses the network. At the end it prints the path to a workspace you
can open in any text editor to inspect the produced Markdown and
Markmap exports.

### Manual walkthrough

If you prefer to drive the CLI yourself, here is the same lifecycle as
a sequence of explicit commands. Run these from the repository root.

```bash
# 1. Create a workspace config that points at an empty /tmp data root.
WORKDIR="$(mktemp -d /tmp/studycatch-demo-XXXXXX)"
DATA_ROOT="$WORKDIR/StudyCatchData"
mkdir -p "$DATA_ROOT"
cat >"$WORKDIR/study-catch.config.local.yaml" <<YAML
version: 1
workspace:
  data_root: $DATA_ROOT
YAML

# 2. Initialize the workspace skeleton.
node src/cli.mjs init --config "$WORKDIR/study-catch.config.local.yaml"

# 3. Create a Topic and switch to it.
node src/cli.mjs topic create --config "$WORKDIR/study-catch.config.local.yaml" \
  --title "Nature Observation Basics" --topic-id nature-observation-101
node src/cli.mjs topic switch --config "$WORKDIR/study-catch.config.local.yaml" \
  --topic-id nature-observation-101

# 4. Capture a text fragment.
node src/cli.mjs capture add --config "$WORKDIR/study-catch.config.local.yaml" \
  --input-type text --topic-id nature-observation-101 \
  --content "Plant leaf shape and stone placement both affect perceived rhythm."

# 5. Import one of the synthetic materials bundled in this repo.
node src/cli.mjs material import --config "$WORKDIR/study-catch.config.local.yaml" \
  --source-file-path ./demo/synthetic-materials/plant-observation.md \
  --topic-id nature-observation-101 --material-type markdown

# 6. Prepare a Digest Source Packet, then create and approve a Digest.
node src/cli.mjs digest prepare --config "$WORKDIR/study-catch.config.local.yaml" \
  --topic-id nature-observation-101

# Substitute the packet_id printed above into the JSON below.
cat >"$WORKDIR/digest-create-input.json" <<JSON
{
  "packet_id": "pkt-...",
  "profile": "topic-summary",
  "sections": {
    "observations": ["Leaf shape asymmetry visible across stone light/shade gradient."],
    "questions":     ["Does the asymmetry persist when the stone is rotated?"]
  }
}
JSON
node src/cli.mjs digest create --config "$WORKDIR/study-catch.config.local.yaml" \
  --input "$WORKDIR/digest-create-input.json"
node src/cli.mjs digest approve --config "$WORKDIR/study-catch.config.local.yaml" \
  --digest-id "dig-..."

# 7. Schedule a daily review (no timers are installed — the Core only records intent).
node src/cli.mjs schedule add --config "$WORKDIR/study-catch.config.local.yaml" \
  --cadence daily --topic-id nature-observation-101 --profile topic-summary

# 8. Run one Feynman self-explanation interaction.
node src/cli.mjs feynman start --config "$WORKDIR/study-catch.config.local.yaml" \
  --topic-id nature-observation-101 \
  --prompt "Explain why the contrast between soft plant texture and hard stone texture helps composition."
node src/cli.mjs feynman answer --config "$WORKDIR/study-catch.config.local.yaml" \
  --interaction-id "feyn-..." --answer "The contrast makes each element stand out."
node src/cli.mjs feynman feedback --config "$WORKDIR/study-catch.config.local.yaml" \
  --interaction-id "feyn-..." --feedback "Good direction — also tie this to scale."
node src/cli.mjs feynman complete --config "$WORKDIR/study-catch.config.local.yaml" \
  --interaction-id "feyn-..." --user-correction "Add explicit reference to scale."

# 9. Export Markdown and Markmap to the workspace.
node src/cli.mjs export digest --config "$WORKDIR/study-catch.config.local.yaml" \
  --digest-id "dig-..."
node src/cli.mjs export markmap --config "$WORKDIR/study-catch.config.local.yaml" \
  --topic-id nature-observation-101

# 10. Inspect the generated artifacts.
ls "$DATA_ROOT/topics/nature-observation-101/exports/"
```

### Install the CLI as `studycatch`

After clone:

```bash
npm install
npm link              # exposes the `studycatch` binary on your PATH
studycatch --help     # prints the full command catalog
studycatch --version
```

`npm link` only symlinks the local `src/cli.mjs` into your global `PATH`.
It does not download anything, does not modify your shell, and does not
require any release-time publish step.

### What this Quickstart does NOT do

```text
Does not call any LLM.
Does not access the network.
Does not install timers or background processes.
Does not require real learning data.
Does not touch any directory outside the workspace data root.
```

If you want the formal skill manifest (for AI coding agents, adapter
authors, or downstream tooling), read `SKILL.md` at the repository root.

## Architecture

```text
Input Channels
→ Agent Adapters
→ Portable Core
→ Local Markdown Data
→ Renderer / Mind Map / Export
→ Review Scheduler
→ Optional Delivery Adapters
```

## Planned Runtime Modes

Users may enable one or multiple adapters:

```text
[ ] Claude Code
[ ] Codex
[ ] OpenClaw
[ ] WorkBuddy
[ ] Portable Core Only
```

No single Agent is mandatory.

## Public Naming

```text
Repository: study-catch
Skill: study-catch
CLI: study-catch
Slash Command: /study-catch
```

## Capture vs Material

```text
Capture
→ small learning fragments

Material
→ PDF, Word, TXT, Markdown, image references, scanned documents and cloud document references
```

StudyCatch stores Material originals first.

```text
save original
→ create MaterialRecord
→ extract later
→ review when required
→ use in Digest or Feynman scope
```

## Quick Start Goal

```text
choose local data folder
→ create first Topic
→ optionally enable WorkBuddy
→ start collecting text, voice transcripts, handwritten photos and PDFs
```

## Reuse Before Rebuild

StudyCatch plans to evaluate mature upstream components before building replacements.

See:

```text
docs/REUSE_REGISTRY.md
```

## Current Repository Status

```text
Phase 6C
Review Loop Core (Tags + Digest + Schedule)
```

## Phase 6B.0 Specification

Defined:

- object model
- default storage model
- compatibility storage mode
- capture review policy
- correction safety
- tag namespaces
- Digest profiles
- planned commands
- config contract
- synthetic workflow example

## Phase 6B.1 Runtime Design

Defined:

- runtime language decision (Node.js ESM, minimum Node 20)
- Portable Core boundary vs adapter boundary
- canonical Markdown + YAML frontmatter serialization
- config loader design (resolution order, path expansion)
- 7-layer fail-closed validation design
- Agent-Core JSON handoff contract
- fixture plan (13 positive + 23 negative fixtures)
- privacy scanner design (4 scope modes)
- Phase 6B.2 implementation plan

## Phase 6B.1.1 Patch

Defined:

- public naming: StudyCatch
- MaterialRecord
- Material Intake specification
- Reuse Registry
- Quick Start specification
- WorkBuddy mobile file intake planning

Not implemented:

- runtime
- CLI
- parser
- validator
- renderer
- adapters

## Phase 6B.2A.1 YAML Dependency Bootstrap

Installed:

```text
yaml
```

Purpose:

```text
YAML config parsing and serialization
```

Boundary:

```text
Required direct runtime dependency
Installed with exact version pinning
Installed with lifecycle scripts disabled
No optional component installed
```

Still deferred:

```text
notedmd
markmap
playwright
PDF text extractor
CLI framework
database
```

Current implementation status:

```text
DEPENDENCY_BOOTSTRAP_ONLY
```

Portable Core runtime has not been implemented yet.

## Phase 6B.2B Runtime Bootstrap

Implemented:

```text
CLI
Config Loader
Doctor
JSON Report
Bootstrap tests
```

Doctor:

```text
node src/cli.mjs doctor --config <path>
```

Boundary:

```text
Bootstrap infrastructure only.
No learning business object is implemented yet.
```

Not implemented:

```text
Topic
Capture
Material
Tags
Digest
Renderer
Feynman
Scheduler
Adapters
SKILL.md
```

## Phase 6B.2C Config, Paths, Frontmatter & Canonical Atomic Write

Implemented:

```text
yaml-safe — fail-closed YAML parsing with object shape guard
workspace-paths — workspace root directory contract with normalization
markdown-frontmatter — parse/stringify YAML frontmatter with canonical key ordering
atomic-write — temp file + rename with symlink escape protection
canonical-markdown — read/write canonical Markdown files using atomic-write
paths additions — assertSafeRelativePath, resolveInsideRoot, redactAbsolutePath
config-loader — storage_mode validation, workspacePaths
json-report — refactored to use atomicWriteJson
cli doctor — reports storage_mode and workspace_directories
foundation tests
```

Boundary:

```text
Foundation infrastructure only.
No learning business object is implemented yet.
```

Not implemented:

```text
Topic
Capture
Material
Tags
Digest
Renderer
Feynman
Scheduler
Adapters
SKILL.md
```

## Phase 6B.2C.2 Core Foundation Contract Alignment Patch

Aligned:

```text
Canonical API Exports
Workspace Root Directory Contract
Read-Only Config Loader
Doctor Mutation Boundary
Foundation Documentation
```

Workspace root:

```text
topics
_unrouted
attachments
exports
reports
```

Topic-level business directories remain deferred.

Boundary:

```text
Foundation patch only.
No learning business object is implemented yet.
```

## Phase 6B.2D Topic, Capture & Correction Runtime

Implemented:

```text
ID generator (topic, capture, correction)
Object validation utilities
Safe JSON file reader
Atomic file copy
Workspace initialization
Active topic state (object_type: active-topic-state, schema_version: 1)
Topic runtime (create, list, get, switch, current, linkPlan, initializeDirectory)
Capture body validation
Capture runtime (add, list, get, listPendingReview, importHandwrittenPhoto, resolveCaptureTarget)
Correction runtime (confirm, correct, reject)
CLI commands: init, topic, capture
Canonical domain layout: src/workspace/, src/topic/, src/capture/
First topic auto-activation
Dynamic is_active in listTopics
Handwritten photo import with atomic file copy
Business tests (226 tests)
```

Capture types:

```text
text              → not-required, text-original
voice             → not-required, transcript-only
handwritten-photo → needs-review, original-preserved
```

Routing:

```text
explicit-topic, active-topic, one-time-override, unrouted
```

Correction is append-only. Original extracted text is never overwritten.

Boundary:

```text
No Material runtime.
No Tags.
No Digest.
No Renderer.
No Mind Map.
No Feynman.
No Scheduler.
No Adapters.
```

## Phase 6B.2D.4A Contract Surface Patch

Implemented:

```text
Canonical ID generator API (formatTimestampIdPart, generateTimestampedId, validateObjectId)
Canonical object utility API (isPlainObject, assertPlainObject, assertNonEmptyString, assertStringArray, assertAllowedEnum, assertOptionalBoolean, sanitizeRelativeReportPath, deepClone)
Canonical JSON reader API (readJsonObject with symlink, file, object validation)
JSON Draft CLI flow (--input flag for all topic/capture commands)
UNKNOWN_SUBCOMMAND alignment for unknown topic/capture subcommands
TopicRecord plan_references append in topic.md
topic.md as canonical TopicRecord source (plan.md creation removed)
link-plan Report path sanitization (relative paths only)
260 tests passing
```

## Phase 6B.2D.4A.2 Capture Import Field Normalization Patch

Implemented:

```text
source_file_path as canonical public field for importHandwrittenPhoto
photo_path as legacy compatibility alias
resolveSourceFilePath helper with conflict guard
Error code alignment (CAPTURE_SOURCE_FILE_PATH_REQUIRED, COPY_SOURCE_NOT_FOUND, CAPTURE_SOURCE_FILE_PATH_CONFLICT)
Both source_file_path and photo_path stripped from capture record
CLI capture import --input accepts source_file_path
9 FIELD-NORM tests
269 tests passing
```

## Phase 6B.2D.4A.4 Handwritten OCR Draft Normalization & Error Report Sanitization Patch

Implemented:

```text
original_extracted_text as canonical OCR transcript field (no longer requires content)
content demoted to temporary compatibility alias for handwritten import
resolveOcrText helper with conflict guard (CAPTURE_HANDWRITTEN_TEXT_CONFLICT)
OCR text normalization: original_extracted_text > content > error
Error report sanitization: no field names or absolute paths in user-visible messages
system_tags includes pending-review for all handwritten imports
20 OCR-NORM tests
289 tests passing
```

Next:

```text
Phase 6B.2D.4A.5 → Independent Read-Only Verification
```

## Phase 6B.2D.4A.6 Runtime Wrapper & Safe Import Report Patch

Implemented:

```text
Canonical Runtime API: importHandwrittenPhoto({ dataRoot, workspacePaths, draft, now })
Positional API: temporary compatibility only
Missing draft error: CAPTURE_IMPORT_DRAFT_REQUIRED
Import success report: reduced safe summary (no content, original_extracted_text, corrected_text, notes, paths)
projectImportReport helper for safe report projection
19 WRAPPER + REPORT-PROJ tests
308 tests passing
```

Next:

```text
Phase 6B.2D.4A.7 → Independent Read-Only Verification
```

## Phase 6B.2D.4A.8 Runtime Argument Normalizer Patch

Implemented:

```text
Canonical wrapper: importHandwrittenPhoto({ dataRoot, workspacePaths, draft, now })
Temporary four-arg positional: importHandwrittenPhoto(dataRoot, workspacePaths, draft, now)
Legacy two-arg positional: importHandwrittenPhoto(dataRoot, draft) retained
Missing wrapper payload: CAPTURE_IMPORT_DRAFT_REQUIRED (no TypeError)
Disambiguation by argCount: 1=wrapper, 4=positional, 2-3=legacy
12 ARG-NORM tests
320 tests passing
```

Next:

```text
Phase 6B.2D.4A.9 → Independent Read-Only Verification
```

## Phase 6B.2D.4B Handwritten Review Contract Patch

Implemented:

```text
Canonical attachment storage (topics/<topic-id>/attachments/, _unrouted/attachments/)
Data-root-relative attachment_refs (no absolute paths)
SHA-256 integrity verification (fileSha256)
latest_handwritten fail-closed selector
resolveCaptureTarget object-wrapper API
correction_history append-only (legacy corrections migrated on write)
Review transitions (confirm/correct/reject with pending-review tag removal)
projectCorrectionReport safe report projection
CLI latest_handwritten support in confirm/correct/reject
52 new REVIEW-* tests
372 tests passing
```

Multi-Entry Future:

```text
All connected channels may support capture, import, review and edit.
Channel differences are capability declarations, not fixed role assignments.
Local Markdown Workspace remains the single source of truth.
Multi-entry symmetric capability design deferred to Phase 6B.2E.0.
```

Next:

```text
Phase 6B.2D.4B.1 → Milestone Independent Read-Only Audit
```

## Phase 6B.2D.4B.2 Handwritten Review Milestone Alignment Patch

Implemented:

```text
F-001: pending-review CLI returns safe summary (no content, original_extracted_text, corrected_text, notes, paths)
F-002: getEffectiveCaptureText reads merged correction_history (canonical + legacy corrections)
F-003: REVIEW-LATEST-007 tie test uses updateCaptureRecord for deterministic captured_at
projectCaptureSafeSummary helper (whitelist fields only)
21 ALIGN-* tests (10 PENDING + 8 LEGACY + 3 TIE)
393 tests passing
```

Pending review safe fields:

```text
capture_id, topic_id, input_type, review_status, captured_at, source_fidelity
```

Effective text resolution order:

```text
corrected_text → correction_history (latest action=correct) → original_extracted_text → content
```

Next:

```text
Phase 6B.2E — Material Intake + Original Preservation + Extraction State
```

## Phase 6B.2D.4B.4 Pending Review Active Topic & Public Report Contract Patch

Implemented:

```text
pending-review defaults to active topic when --topic-id omitted
explicit --topic-id overrides active topic
ACTIVE_TOPIC_NOT_SET when both missing
public report contract: status, topic_id, count, items[]
no relative_path in public output
listPendingReviewRecords (internal) vs listPendingReview (public safe summaries)
21 PENDING-CONTRACT tests
414 tests passing
```

Pending review topic resolution:

```text
explicit topic_id → explicit topic
missing topic_id  → active topic
missing + none    → ACTIVE_TOPIC_NOT_SET
```

Public report shape:

```text
status, topic_id, count, items[]
```

Next:

```text
Phase 6B.2D.4B.5 → Final Milestone Independent Read-Only Verification
```

## Phase 6B.2E.0 Local Workspace, Wiki LLM & Multi-Entry Fast Specification

Specification only — no runtime implementation.

```text
Capture Review Runtime → FROZEN
v0.1 → Headless-first, Local-first, Existing Surfaces First
```

Created specs:

```text
docs/V01_PRODUCT_BOUNDARY.md
docs/LOCAL_WORKSPACE_DISCOVERY_SPEC.md
docs/WIKI_LLM_PROGRESSIVE_ONBOARDING_SPEC.md
docs/MATERIAL_LAYER_STORAGE_SPEC.md
docs/MULTI_ENTRY_SYMMETRIC_CAPABILITY_SPEC.md
docs/FUTURE_COMMERCIAL_INTERFACE_RESERVATION.md
docs/V01_FAST_PATH_ROADMAP.md
```

Frozen decisions:

```text
material layer → save-original-first, SHA-256, deferred extraction
wiki LLM → optional, progressive, promotion gate enforced
multi-entry → symmetric capability, no fixed channel roles
commercial → interface reservation only
audit → milestone-level only
```

Next:

```text
Phase 6B.2E → Material Intake Runtime
```

## Phase 6B.2E P0 Material Intake Runtime

```text
Phase 6B.2D.4B
→ Capture Review Runtime FROZEN

Phase 6B.2E.0
→ Architecture Specification COMPLETE

Phase 6B.2E
→ P0 Material Intake Runtime COMPLETE
```

Implemented:

```text
src/material/material-body.mjs
src/material/material-runtime.mjs
src/material/material-report-projection.mjs
```

Supported material types:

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

Commands:

```text
study-catch material import
study-catch material list
study-catch material get
```

Tests:

```text
tests/business/material-intake.test.mjs
→ 102 MATERIAL-* tests (68 intake + 18 list-contract + 16 unrouted-projection-guard)
→ 515 total tests passing
```

## Phase 6B.2E.2 Material List CLI Contract Alignment Patch

Aligned `material list` with the canonical object-wrapper API used by `capture pending-review`:

```text
SC-6B2E1-001 → list defaults to Active Topic; ACTIVE_TOPIC_NOT_SET when none
SC-6B2E1-002 → --unrouted is presence-only boolean (order-independent)
SC-6B2E1-003 → real CLI order tests replace masked legacy tests
```

New behavior:

```text
study-catch material list                          → active topic (or ACTIVE_TOPIC_NOT_SET)
study-catch material list --topic-id <id>          → explicit topic
study-catch material list --unrouted               → _unrouted scope
study-catch material list --topic-id X --unrouted  → MATERIAL_LIST_SCOPE_CONFLICT
```

`material import` retains its save-first `_unrouted` fallback — the two commands have intentionally different unrouted semantics (write preserves data, read fails closed).

See `docs/MATERIAL_LIST_CLI_CONTRACT_ALIGNMENT_PATCH.md`.

## Phase 6B.2E.4 Unrouted Material Public Projection & Scope Guard Patch

Isolated the internal `_unrouted` storage sentinel from user-visible contracts:

```text
SC-6B2E3-001 → Public Report shape
  formal topic  → topic_id = <id>, unrouted = false
  unrouted scope → topic_id = null,    unrouted = true
  internal "_unrouted" string never leaks to public output

SC-6B2E3-002 → Scope Conflict Guard order
  conflict check now runs BEFORE _unrouted normalization
  listMaterials({topicId: '_unrouted', unrouted: true}) → MATERIAL_LIST_SCOPE_CONFLICT
```

New projection helper:

```text
src/material/material-report-projection.mjs
  projectMaterialsListedSummary(scope, items)
  → translates internal scope into public envelope
```

`material import` retains its save-first `_unrouted` fallback. The positional API `listMaterials(dataRoot, '_unrouted')` is preserved for backward compatibility.

See `docs/UNROUTED_MATERIAL_PUBLIC_PROJECTION_SCOPE_GUARD_PATCH.md`.

Dependency:

```text
yaml@2.9.0 only
```

See `docs/MATERIAL_INTAKE_RUNTIME.md`.

Next:

```text
Phase 6B.2E.1
→ Material Intake Runtime Independent Milestone Audit
```

## Phase 6C Review Loop Core Runtime (Tags + Digest + Schedule)

```text
Phase 6B.2D.4B
→ Capture Review Runtime FROZEN

Phase 6B.2E
→ P0 Material Intake Runtime FROZEN

Phase 6C
→ Review Loop Core Runtime COMPLETE
```

Implemented:

```text
src/tag/tag-body.mjs
src/tag/tag-runtime.mjs
src/tag/tag-report-projection.mjs
src/digest/digest-body.mjs
src/digest/digest-runtime.mjs
src/digest/digest-render.mjs
src/digest/digest-report-projection.mjs
src/schedule/schedule-body.mjs
src/schedule/schedule-runtime.mjs
src/schedule/schedule-report-projection.mjs
```

Capabilities:

```text
Tag add / propose / confirm / reject / list
  — type-driven initial status (user/system → confirmed; agent/relationship → pending)

Digest Source Packet prepare
  — partitions captures/materials into eligible / blocked / pending
  — effective text body aggregation
  — counts-only public report

Digest create / revise / approve / list / get / render
  — guards: packet_id required, sources must be eligible, tags must be confirmed
  — append-only revision_history
  — render excludes private_notes for shareable output

Schedule add / list / due / complete
  — daily / weekly cadence
  — UTC-based next_due_at advance
  — due filters by enabled + next_due_at <= at

CLI dispatch (tag / digest / schedule)
Workspace init creates state/review-schedules/ and reports/digest-source-packets/
```

Storage:

```text
topics/<topic-id>/tags/<tag_id>.md
topics/<topic-id>/digests/<digest_id>.md
state/review-schedules/<schedule_id>.md
reports/digest-source-packets/<packet_id>.md
```

Commands:

```text
study-catch tag add | propose | confirm | reject | list
study-catch digest prepare | create | revise | approve | list | get | render
study-catch schedule add | list | due | complete
```

Architecture boundary:

```text
Core does NOT call LLM
Core does NOT install timers (cron / launchd)
Core does NOT send messages (WeChat / Feishu / WorkBuddy)
Core only reads / writes / projects local Markdown + YAML
```

Tests:

```text
tests/business/review-loop.test.mjs
→ 90 tests (TAG-BODY 5 + TAG 15 + DIGEST-PREPARE 15 + DIGEST 25 + SCHEDULE 20 + REGRESSION 5 + CLI 5)
→ 605 total tests passing
```

Dependency:

```text
yaml@2.9.0 only
```

See `docs/REVIEW_LOOP_RUNTIME.md`.

Next:

```text
Phase 6C.1
→ Review Loop Core Independent Milestone Audit
```

## Phase 6C.1A Digest Public Projection Privacy Narrow Patch

Fixed three issues identified by Phase 6C.1 audit:

```text
BLOCKER → Digest CLI public mutation reports (create / revise / approve) leaked sections.private_notes
MAJOR   → No CLI privacy regression tests covered the default public output boundary
MINOR   → tag add --tag-type documented flag was silently ignored by runTag()
```

Behavior after patch:

```text
digest create / revise / approve
  → default public report EXCLUDES sections.private_notes
  → internal DigestRecord still preserves private_notes on disk (no storage data loss)

digest render (default)
  → privacy-safe Markdown, EXCLUDES private_notes

digest render --shareable
  → privacy-safe Markdown, profile=shareable-review, EXCLUDES private_notes
  → flag is now honored (was silently ignored before)

digest render --profile quick-review | topic-summary
  → explicit local opt-in, INCLUDES private_notes

digest render --unknown-flag
  → fail closed with DIGEST_RENDER_UNKNOWN_FLAG

digest get --content
  → explicit local opt-in, uses projectDigestDetail (INCLUDES private_notes)

tag add --tag-type relationship
  → consumed by runTag(), produces pending relationship tag
```

Implementation notes:

```text
src/digest/digest-report-projection.mjs
  → projectDigestSummary now strips sections.private_notes (default public output)
  → projectDigestDetail added for explicit local opt-in (digest get --content)

src/digest/digest-render.mjs
  → renderDigestMarkdown now takes { includePrivateNotes } option (default false)
  → renderDigestForOutput default profile falls back to shareable-review

src/lib/parse-cli.mjs
  → --shareable added to digest known flags (boolean)
  → digest render unknown flags → DIGEST_RENDER_UNKNOWN_FLAG

src/cli.mjs
  → digest render consumes --shareable + --profile, decides includePrivateNotes
  → digest get --content uses projectDigestDetail
  → tag add consumes parsed.flags['tag-type']
  → main() recognizes DIGEST_RENDER_UNKNOWN_FLAG status
```

Tests added in `tests/business/review-loop.test.mjs`:

```text
CLI-DIGEST-PRIVACY-001 → create excludes private_notes
CLI-DIGEST-PRIVACY-002 → revise excludes private_notes
CLI-DIGEST-PRIVACY-003 → approve excludes private_notes
CLI-DIGEST-PRIVACY-004 → render default excludes private_notes
CLI-DIGEST-PRIVACY-005 → render --shareable excludes private_notes AND flag is honored
CLI-DIGEST-PRIVACY-006 → render --profile quick-review opts into private_notes
CLI-DIGEST-PRIVACY-007 → render --unknown-flag fails closed
CLI-DIGEST-PRIVACY-008 → internal storage still preserves private_notes
CLI-TAG-TYPE-001       → tag add --tag-type relationship → pending
CLI-TAG-TYPE-002       → tag add default → confirmed user
CLI-TAG-TYPE-003       → tag add --tag-type system → confirmed system
```

Test totals:

```text
review-loop: 101 tests (was 90; +11 privacy/tag-type regression tests)
full suite:  621 tests passing
```

Boundary:

```text
src/capture/ untouched
src/material/ untouched
yaml@2.9.0 only (no dependency changes)
no network, no LLM, no timers, no messaging
internal DigestRecord storage unchanged — privacy enforced at projection layer only
```

## Phase 6D.1 Feynman Interaction + Export Runtime

Implemented:

```text
src/feynman/
├── feynman-body.mjs
├── feynman-runtime.mjs
└── feynman-report-projection.mjs

src/export/
├── export-body.mjs
├── markdown-export.mjs
├── markmap-export.mjs
└── export-report-projection.mjs

CLI wiring: feynman + export moved from RESERVED to IMPLEMENTED
Workspace init: reports/exports/, state/feynman-interactions/
130 FEYNMAN-* / EXPORT-* / PRIVACY-* / CLI-* / REGRESSION-* tests
749 total tests passing
```

Feynman commands:

```text
feynman start    --topic-id <id> --prompt <text> [--digest-id <id>] [--interaction-type <type>]
feynman answer   --interaction-id <id> --answer <text>
feynman feedback --interaction-id <id> --feedback <text> [--source agent-suggested|user-confirmed]
feynman complete --interaction-id <id> [--user-correction <text>]
feynman list     [--topic-id <id>]
feynman get      --interaction-id <id> [--content]
```

Export commands:

```text
export topic   --topic-id <id> [--format markdown|markmap] [--out <relative-path>] [--include-private]
export digest  --digest-id <id> [--format markdown|markmap] [--profile quick-review|topic-summary|shareable-review] [--shareable] [--include-private] [--out <relative-path>]
export feynman --interaction-id <id> [--format markdown|markmap] [--out <relative-path>] [--include-private]
export markmap (--topic-id <id> | --digest-id <id> | --interaction-id <id>) [--out <relative-path>]
```

Scope decisions:

```text
FeynmanInteractionRecord scope: topic_id required, digest_id optional
Markmap output: vanilla Markdown only (no frontmatter, no private notes, no learner/feedback bodies)
Deferred formats (pdf/png/html/docx): all fail with EXPORT_FORMAT_INVALID (deferred=true)
Privacy firebreak: markmap refuses --include-private (MARKMAP_INCLUDE_PRIVATE_FORBIDDEN)
agent_feedback.verified hardcoded false (Core never calls LLM)
```

State machine:

```text
draft → answered → feedback → completed
abandoned (terminal, reserved)
no skip, no backward transitions
```

See `docs/FEYNMAN_EXPORT_RUNTIME.md` for the runtime contract.

## Deferred

## Platform Status

```text
macOS-first
```

The architecture should avoid unnecessary macOS lock-in, but Windows and Linux are not yet validated.

## Licensing

StudyCatch is released under the **Apache License 2.0**.

```text
Copyright 2026 Havis Huang

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0
```

The full license text is in `LICENSE` at the repository root. Unless
required by applicable law or agreed to in writing, software distributed
under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES
OR CONDITIONS OF ANY KIND, either express or implied.

No commercial addendum, no source-available clause, no additional
restriction beyond Apache-2.0.

## Release readiness

This repository is a **local-first OSS Skill**. It ships as:

```text
Local-first          — your learning data never leaves your machine
Markdown-first       — every Capture / Material / Digest is a .md file
Headless-first       — the canonical surface is a CLI, not a GUI
Existing-surfaces    — no app install required to try it
```

It is explicitly **not**:

```text
Cloud service        — no servers, no sync
SaaS                 — no account, no subscription
Account system       — no login, no identity
Mobile app           — no native iOS / Android binary in v0.1
XHS / Xiaohongshu    — platform integration NOT implemented
WorkBuddy Adapter    — design / storyboard only
Claude Code Adapter  — design / contract only
OpenClaw Adapter     — design / contract only
```

A public v0.1 release requires passing `docs/RELEASE_CHECKLIST.md`. The
release gate covers tests, the synthetic demo, the privacy scan, the
release / security scan, a fresh-clone simulation, and the Apache-2.0
license gate.

Anything shown in `docs/DEMO_STORYBOARD.md` is **narrative only** — it
describes how StudyCatch could be demoed on different surfaces. It does
not imply that any platform integration is implemented.
