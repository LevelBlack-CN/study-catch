# Phase 6B.2D — Topic, Capture & Correction Runtime

## Implemented

- ID generator (topic, capture, correction)
- Object validation utilities
- Safe JSON file reader
- Atomic file copy
- Workspace initialization command
- Active topic state (read/write/clear via state/active-topic.md)
- Topic runtime (create, list, get, switch, current, linkPlan, initializeDirectory)
- Capture body validation (text, voice, handwritten-photo)
- Capture runtime (add, list, get, updateRecord, listPendingReview, findCaptureFile, importHandwrittenPhoto, resolveCaptureTarget)
- Correction runtime (confirm, correct, reject)
- CLI commands: init, topic (create/list/switch/current/link-plan), capture (add/list/pending-review/confirm/correct/reject/import)
- Canonical attachment storage (topics/<topic-id>/attachments/, _unrouted/attachments/)
- SHA-256 integrity verification
- latest_handwritten fail-closed selector
- correction_history append-only (legacy corrections migrated)
- Review transitions with pending-review tag removal
- Safe CLI report projection (projectCorrectionReport)
- Pending review safe projection (projectCaptureSafeSummary)
- Effective text resolution via merged correction history
- Pending review active topic default + public report contract
- Business tests (414 tests)

## Capture Types

```text
text              → review_status: not-required, source_fidelity: text-original
voice             → review_status: not-required, source_fidelity: transcript-only
handwritten-photo → review_status: needs-review,  source_fidelity: original-preserved
```

Handwritten OCR Draft Contract:

```text
Canonical fields:
  source_file_path → original image
  original_extracted_text → OCR transcript

Temporary compatibility aliases:
  photo_path → alias for source_file_path
  content → alias for original_extracted_text

OCR text is provisional. review_status remains needs-review until confirm or correct.
system_tags includes pending-review for all handwritten imports.

Error report privacy:
  User-visible messages do not expose field names or absolute paths.

Canonical Runtime API:
  importHandwrittenPhoto({ dataRoot, workspacePaths, draft, now })
  → canonical object-wrapper signature

Temporary four-arg positional API:
  importHandwrittenPhoto(dataRoot, workspacePaths, draft, now)

Legacy positional API:
  importHandwrittenPhoto(dataRoot, draft)
  → retained for existing callers only

Missing payload guard:
  CAPTURE_IMPORT_DRAFT_REQUIRED (no TypeError)

Import success report:
  Returns reduced safe summary only.
  Does not expose: content, original_extracted_text, corrected_text, notes, paths.
```

```text
image
file
markdown-import
```

## Routing Methods

```text
explicit-topic   → topic_id provided directly
active-topic     → uses state/active-topic.md
one-time-override → routing_override provided, does not change active
unrouted         → no topic specified and no active topic → _unrouted/captures/
```

## Correction Operations

```text
confirm  → review_status: confirmed
correct  → review_status: corrected, corrected_text set
reject   → review_status: rejected
```

Error code for invalid transitions: `CAPTURE_REVIEW_TRANSITION_INVALID`

Correction history is append-only. Original extracted text is never overwritten.

## Canonical Attachment Storage

```text
Formal Topic:
  topics/<topic-id>/attachments/<capture-id>.<ext>

Unrouted:
  _unrouted/attachments/<capture-id>.<ext>

attachment_refs:
  data-root-relative paths only
  no absolute paths
  no source_file_path

Allowed extensions:
  .jpg .jpeg .png .webp .heic
```

## latest_handwritten Selector

```text
resolveCaptureTarget({
  dataRoot,
  topicId,
  captureId,
  latestHandwritten
})

Target modes:
  captureId              → direct lookup
  latestHandwritten      → newest pending handwritten-photo

Filters:
  input_type = handwritten-photo
  review_status = needs-review

Errors:
  CAPTURE_TARGET_CONFLICT              → both provided
  CAPTURE_TARGET_REQUIRED              → neither provided
  LATEST_CAPTURE_AMBIGUOUS             → tied captured_at
  PENDING_HANDWRITTEN_CAPTURE_NOT_FOUND → no candidates
  ACTIVE_TOPIC_NOT_SET                 → no active topic and no topicId
```

## correction_history

```text
Canonical field:
  correction_history → append-only array

Legacy compatibility:
  corrections → read-compatible, migrated on next legal write

Migration:
  merge both fields
  remove duplicates by correction_id
  write canonical correction_history
  delete legacy corrections
```

## Review Transitions

```text
Handwritten:
  needs-review → confirm  → review_status: confirmed
  needs-review → correct  → review_status: corrected
  needs-review → reject   → review_status: rejected

Post-review:
  system_tags → remove pending-review

Text and Voice:
  correct → supported (preserves original, adds corrected_text)
```

## Active Topic

Single source of truth via `state/active-topic.md`.

TopicRecord does NOT store an `active` or `is_active` field.

`listTopics` computes `is_active` dynamically by comparing each topic's `topic_id` against the active topic state.

First topic auto-activates if no active topic exists and `activate` option is not explicitly `false`.

## Topic-Level Directories

```text
topics/<topic-id>/
├── topic.md
├── plan.md           (via linkTopicPlan)
├── captures/
│   └── YYYY/MM/<capture-id>.md
└── attachments/
```

## Canonical Source Layout

```text
src/workspace/init-workspace.mjs
src/topic/active-topic-state.mjs
src/topic/topic-runtime.mjs
src/capture/capture-body.mjs
src/capture/capture-runtime.mjs
src/capture/correction-runtime.mjs
```

No domain runtime files remain in `src/lib/`.

## CLI Commands

```text
node src/cli.mjs init --config <path>
node src/cli.mjs topic create --config <path> --title <title> [--topic-id <id>]
node src/cli.mjs topic list --config <path>
node src/cli.mjs topic switch --config <path> --topic-id <id>
node src/cli.mjs topic current --config <path>
node src/cli.mjs topic link-plan --config <path> --topic-id <id> --content <plan-text>
node src/cli.mjs capture add --config <path> --input-type <type> --content <text> [--topic-id <id>]
node src/cli.mjs capture import --config <path> --photo-path <path> --content <text> [--topic-id <id>]
node src/cli.mjs capture list --config <path> --topic-id <id>
node src/cli.mjs capture pending-review --config <path> --topic-id <id>
node src/cli.mjs capture confirm <capture-id> --config <path>
node src/cli.mjs capture correct <capture-id> --corrected-text <text> --config <path>
node src/cli.mjs capture reject <capture-id> --config <path>
```

## Not Implemented

- Material Runtime
- Tags
- Digest
- Renderer
- Mind Map
- Feynman Runtime
- Scheduler
- Delivery
- Agent Adapters
- SKILL.md
- Multi-Entry Symmetric Capability Model
