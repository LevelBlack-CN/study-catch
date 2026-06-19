# Object Model

## 1. TopicRecord

Required fields:

```text
topic_id
title
aliases
status
created_at
updated_at
folder_path
learning_purpose
active
plan_references
default_tags
visibility
```

Allowed values:

```text
status:
  active
  paused
  archived
  demo

visibility:
  private
  local
  shareable
```

## 2. CaptureRecord

Required fields:

```text
capture_id
captured_at
topic_id
source
input_type
producer
routing_method
routing_confidence
attachment_refs
source_fidelity
review_status
write_authorization
derived_from_refs
status
content
original_extracted_text
corrected_text

OCR Trust Boundary:
```text
original_extracted_text → provisional OCR text
→ review_status must be needs-review
→ system_tags includes pending-review
→ not trusted until confirm or correct
```
user_tags
agent_suggested_tags
system_tags
relationship_tags
content_type
visibility
digest_refs
```

Allowed values:

```text
input_type:
  text
  voice
  handwritten-photo
  image
  file
  markdown-import

producer:
  user
  agent-faithful
  agent-derived
  agent-original
  external-extracted

write_authorization:
  direct-user-request
  explicit-user-confirmation
  legacy-unspecified   # read-only for pre-v0.1.1 captures

derived_from_refs:     # array of "<type>:<id>" strings
  capture:cap-123
  material:mat-456

routing_method:
  explicit-topic
  active-topic
  one-time-override
  agent-suggested
  unrouted

routing_confidence:
  high
  medium
  low

source_fidelity:
  text-original
  transcript-only
  original-preserved
  extracted-text-only
  file-original-preserved
  transformed
  generated

review_status:
  not-required
  needs-review
  confirmed
  corrected
  rejected

status:
  raw
  active
  archived

content_type:
  observation
  hypothesis
  question
  material
  quote
  practice
  reflection
  idea

visibility:
  private
  local
  shareable
```

Producer semantics (v0.1.1):

```text
user              — content written or transcribed by the human user
agent-faithful    — Host AI generated a faithful rewrite that can be traced
                    back to a specific source; source_fidelity MUST be `transformed`
agent-derived     — Host AI synthesized content from multiple sources;
                    source_fidelity MUST be `generated`
agent-original    — Host AI generated original content not tied to a
                    specific source; source_fidelity MUST be `generated`
external-extracted — text extracted from an external source declared by the
                    user (handwritten photo, scanned document, third-party
                    note export)
```

Cross-validation rules:

```text
1.  producer: user (text)        — source_fidelity defaults to text-original
2.  producer: agent-faithful     — source_fidelity MUST be `transformed`
                                   review_status MUST NOT default to not-required
                                   write_authorization MUST be supplied
3.  producer: agent-derived      — source_fidelity MUST be `generated`
                                   review_status MUST NOT default to not-required
                                   write_authorization MUST be supplied
                                   derived_from_refs MUST have ≥1 entry
4.  producer: agent-original     — source_fidelity MUST be `generated`
                                   review_status MUST NOT default to not-required
                                   write_authorization MUST be supplied
5.  producer: external-extracted — source_fidelity defaults to
                                   extracted-text-only or original-preserved
6.  When producer is any of {agent-faithful, agent-derived, agent-original}
    and review_status is not explicitly set, the runtime coerces it to
    `needs-review` so agent-generated content is always flagged for review.
7.  write_authorization defaults to `direct-user-request` only for producer
    in {user, external-extracted}. The default triggers a non-blocking
    CAPTURE_WRITE_AUTHORIZATION_DEFAULTED warning so Hosts can detect
    the missing explicit signal and re-issue with --write-authorization.
8.  write_authorization `legacy-unspecified` is read-only. Supplying it on a
    new write raises CAPTURE_WRITE_AUTHORIZATION_INVALID.
9.  derived_from_refs entries MUST use the format `<type>:<id>` where
    `<type>` is one of {capture, material}. Malformed entries raise
    CAPTURE_DERIVED_FROM_REFS_INVALID.
```

Hard errors raised BEFORE any Capture file or Capture ID is committed:

```text
CAPTURE_WRITE_AUTHORIZATION_REQUIRED
  — agent-faithful / agent-derived / agent-original without write_authorization
CAPTURE_WRITE_AUTHORIZATION_INVALID
  — value not in {direct-user-request, explicit-user-confirmation, legacy-unspecified}
  — value `legacy-unspecified` on a new write
CAPTURE_AGENT_DERIVED_REQUIRES_SOURCE_REFS
  — producer agent-derived without ≥1 non-empty entry in derived_from_refs
CAPTURE_DERIVED_FROM_REFS_INVALID
  — derived_from_refs is not an array, contains non-strings, or
    uses an unknown prefix
```

Compatibility (v0.1.0 → v0.1.1):

```text
- Captures written by v0.1.0 do NOT carry the producer field on disk.
- When the runtime loads them (getCapture / listCaptures / pending-review),
  the producer is resolved in-memory to the input_type default
  (text → user, voice → user, handwritten-photo → external-extracted).
- Captures written by v0.1.0 do NOT carry write_authorization either.
- When the runtime loads them, write_authorization is resolved in-memory
  to `legacy-unspecified`. The on-disk record is never rewritten.
- New captures written via the CLI without an explicit --producer flag
  still succeed, but the runtime emits a non-blocking
  CAPTURE_PRODUCER_DEFAULTED warning in the report so Host AIs can detect
  the missing provenance signal and re-issue with --producer.
- New captures written by user / external-extracted producers without an
  explicit --write-authorization flag still succeed, but the runtime emits
  a non-blocking CAPTURE_WRITE_AUTHORIZATION_DEFAULTED warning.
- Host AIs MUST pass --producer explicitly when routing AI-generated content.
- Host AIs MUST pass --write-authorization explicitly for any agent-*
  producer; the runtime hard-errors otherwise.
- Host AIs MUST supply derived_from_refs via --input JSON when persisting
  agent-derived content. There is no CLI shorthand.
```

Rules:

1. `text` defaults to `text-original`.
2. `voice` defaults to `transcript-only`.
3. `handwritten-photo` defaults to `original-preserved`.
4. `handwritten-photo` defaults to `review_status: needs-review`.
5. A handwritten-photo Capture may enter Digest only when:
   * `review_status: confirmed`
   * or `review_status: corrected`
6. Original extracted text must never be silently overwritten.
7. `digest_refs` records which Digest objects consumed the Capture.
8. The runtime cannot detect whether a body was authored by a human or an
   AI; it only validates the `producer`/`source_fidelity`/`review_status`/
   `write_authorization`/`derived_from_refs` combination that the Host
   declares. Host AIs are responsible for the truthfulness of these claims.
9. write_authorization is orthogonal to review_status. Confirming an
   explicit-user-confirmation does NOT auto-promote review_status to
   `confirmed`; agent-* captures still surface a CAPTURE_REVIEW_STATUS_COERCED
   warning when the caller passed `not-required`.

## 3. CorrectionRecord

Required fields:

```text
correction_id
capture_id
corrected_at
correction_type
original_text_preserved
corrected_text
review_status_after
notes
```

Allowed values:

```text
correction_type:
  confirm
  correct
  reject
```

## 4. TagProposal

Required fields:

```text
tag_id
tag_value
namespace
source
status
created_at
confirmed_at
```

Allowed values:

```text
namespace:
  user
  agent-suggested
  system
  relationship

source:
  user
  agent
  system

status:
  confirmed
  pending
  rejected
```

Rules:

1. User tags are confirmed immediately.
2. Agent-suggested tags remain pending until user confirmation.
3. Relationship tags remain pending until user confirmation.
4. System tags may be derived from workflow state.
5. Tags never rewrite source content.

## 5. DigestRecord

Required fields:

```text
digest_id
generated_at
topic_id
profile
source_capture_ids
excluded_capture_ids
blocked_capture_ids
visibility
status
sections
source_references
```

Allowed values:

```text
profile:
  daily-capture
  topic-summary
  review-sheet
  action-list
  material-index
  cross-topic-links

status:
  draft
  reviewed
  archived

visibility:
  private
  local
  shareable
```

Rules:

1. Digest must reference source Capture IDs.
2. Digest must record blocked Capture IDs.
3. User-derived content and Agent suggestions must remain separate.
4. Shareable Digest excludes private exploration by default.
5. Digest may not write to a formal Wiki automatically.

## 6. PlanReference

Required fields:

```text
reference_id
topic_id
reference_type
path
title
status
```

Allowed values:

```text
reference_type:
  html
  markdown
  file
  folder
  url

status:
  active
  archived
  missing
```

## 7. UnroutedCapture

An unrouted Capture uses:

```text
topic_id: _unrouted
routing_method: unrouted
routing_confidence: low
system_tags:
  - pending-routing
```

The runtime must ask for clarification before assigning a formal Topic.

## 8. MaterialRecord

Required fields:

```text
material_id
topic_id
imported_at
source_channel
material_type
mime_type
title
description
original_attachment_ref
extraction_status
review_status
extracted_markdown_ref
user_tags
agent_suggested_tags
system_tags
visibility
digest_refs
feynman_scope_enabled
```

Allowed values:

```text
material_type:
pdf
word
txt
markdown
image
scanned-pdf
web-archive
cloud-document-reference
folder-reference
other-file

extraction_status:
stored
pending
extracting
extracted
failed
not-required

review_status:
not-required
needs-review
confirmed
rejected

visibility:
private
local
shareable
```

Rules:

1. Original attachment must be preserved when available.
2. Initial import must not block on extraction.
3. PDF may be stored with `extraction_status: pending`.
4. TXT and Markdown exact imports may use `review_status: not-required`.
5. Scanned PDF extraction requires review.
6. Unreviewed extracted text may not be treated as verified Digest source content.
7. Unreviewed extracted text may not silently enter Feynman scope.
8. `feynman_scope_enabled` must remain false until eligibility rules are satisfied.

### 8.1 MaterialRecord — Phase 6B.2E P0 Runtime Surface

Phase 6B.2E implements the P0 save-original-first subset. The full field surface above remains the target model.

Implemented fields:

```yaml
object_type: material
schema_version: 1
material_id: mat-...
topic_id: spatial-rhythm        # nullable for unrouted material
source: desktop-cli
material_type: pdf              # pdf | markdown | txt | image
original_filename: example.pdf
original_ref: topics/spatial-rhythm/materials/originals/mat-....pdf
sha256: ...
extraction_status: pending      # pending | extracted | needs-review | unsupported | failed
extracted_ref: null             # topics/<id>/materials/extracted/<mat-id>.md for native extraction
review_status: not-required     # not-required | needs-review | confirmed | rejected
visibility: local               # private | local | shareable
imported_at: 2026-06-13T00:00:00.000Z
updated_at: 2026-06-13T00:00:00.000Z
```

Notes:

```text
topic_id
→ nullable for unrouted material

material_type (implemented)
→ pdf
→ markdown
→ txt
→ image

extraction_status (implemented)
→ pending
→ extracted
→ needs-review
→ unsupported
→ failed
```

The fields `mime_type`, `title`, `description`, `user_tags`, `agent_suggested_tags`, `system_tags`, `digest_refs`, `feynman_scope_enabled`, `extracted_markdown_ref` (renamed `extracted_ref` in P0) and the wider `material_type` enum (`word`, `scanned-pdf`, `web-archive`, `cloud-document-reference`, `folder-reference`, `other-file`) are reserved for later phases. See `docs/MATERIAL_INTAKE_RUNTIME.md`.

## 8C. TagRecord (Phase 6C)

```text
TagRecord
object_type: tag
schema_version: 1

tag_id (implemented)
→ sc-tag-<YYYYMMDDTHHMMSS>-<random>
→ lexically sortable by capture time

topic_id (implemented)
→ topic that owns the tag

label (implemented)
→ non-empty string
→ user-facing tag label

tag_type (implemented)
→ user              → auto-confirmed
→ agent-suggested   → auto-pending
→ system            → auto-confirmed
→ relationship      → auto-pending

status (implemented)
→ pending           → awaiting user decision
→ confirmed         → user-accepted
→ rejected          → user-discarded

visibility (implemented)
→ private
→ local (default)
→ shareable

target_refs (implemented, optional)
→ list of "<type>:<id>" entries
→ type ∈ {capture, material, digest, topic}
→ dedup on identical ref

created_at, updated_at (implemented)
```

Stored under `topics/<topic-id>/tags/<tag_id>.md`. Type-driven initial status: `user` and `system` start confirmed; `agent-suggested` and `relationship` start pending and require explicit confirm or reject.

## 8D. DigestSourcePacketRecord (Phase 6C)

```text
DigestSourcePacketRecord
object_type: digest-source-packet
schema_version: 1

packet_id (implemented)
→ pkt-<YYYYMMDDTHHMMSS>-<random>

topic_id (implemented)
→ topic the packet was prepared for

eligible_capture_ids (implemented)
→ text/voice captures unless rejected
→ handwritten-photo only when confirmed or corrected

eligible_material_ids (implemented)
→ markdown/txt materials with extraction_status=extracted

blocked_capture_ids (implemented)
→ rejected captures (visibility only)

pending_material_ids (implemented)
→ pdf/image materials not yet extracted

effective_capture_texts (internal)
→ map capture_id → effective text body

effective_material_texts (internal)
→ map material_id → extracted text body

created_at (implemented)
```

Stored under `reports/digest-source-packets/<packet_id>.md`. Public projection exposes counts only — effective text bodies remain internal.

## 8E. DigestRecord (Phase 6C)

```text
DigestRecord
object_type: digest
schema_version: 1

digest_id (implemented)
→ dig-<YYYYMMDDTHHMMSS>-<random>

topic_id (implemented)
→ topic the digest belongs to

packet_id (implemented)
→ DigestSourcePacketRecord.packet_id this digest was built from

profile (implemented)
→ quick-review
→ topic-summary
→ shareable-review

status (implemented)
→ draft              → initial status on create
→ approved           → user-approved
→ rejected           → reserved (not yet exposed via CLI)

source_capture_ids (implemented)
→ subset of packet.eligible_capture_ids

source_material_ids (implemented)
→ subset of packet.eligible_material_ids

tags (implemented)
→ list of confirmed Tag IDs

sections (implemented)
→ observations
→ hypotheses
→ questions
→ agent_suggestions (entries: { source, text })
→ next_actions
→ private_notes (excluded from shareable render)

revision_history (implemented)
→ append-only entries: { at, summary }
→ never mutated after append

created_at, updated_at (implemented)
```

Stored under `topics/<topic-id>/digests/<digest_id>.md`. Section text entries are deduped by trimmed text. Agent suggestions require both `source` and `text`. `private_notes` is excluded when rendering shareable output.

## 8F. ReviewScheduleRecord (Phase 6C)

```text
ReviewScheduleRecord
object_type: review-schedule
schema_version: 1

schedule_id (implemented)
→ sch-<YYYYMMDDTHHMMSS>-<random>

topic_id (implemented)
→ topic the schedule applies to

cadence (implemented)
→ daily              → advance next_due_at by +1 day (UTC)
→ weekly             → advance next_due_at by +7 days (UTC)

next_due_at (implemented)
→ ISO 8601 timestamp
→ must be valid ISO

digest_profile (implemented, default quick-review)
→ quick-review
→ topic-summary
→ shareable-review

enabled (implemented, default true)
→ boolean gate for `schedule due` queries

last_completed_at (implemented)
→ null until first `schedule complete`

created_at, updated_at (implemented)
```

Stored under `state/review-schedules/<schedule_id>.md`. The Core never installs timers — external schedulers (cron, launchd, agent loops) read `next_due_at` and call `schedule complete` after acting.

## 8G. FeynmanInteractionRecord (Phase 6D.1)

```text
FeynmanInteractionRecord
object_type: feynman-interaction
schema_version: 1

interaction_id (implemented)
→ feyn-<YYYYMMDDTHHMMSS>-<random>

topic_id (required)
→ resolved from draft.topic_id or active topic
→ must point at an existing topic

digest_id (optional)
→ must point at an existing DigestRecord when provided

interaction_type (implemented, default explain)
→ explain | recall | apply | analyze | evaluate | teach

status (implemented, state machine)
→ draft → answered → feedback → completed
→ abandoned reserved for future use (terminal)

prompt (required, non-empty)
→ captured at startInteraction time

learner_response (implemented, default empty string)
→ set non-empty on draft→answered transition

agent_feedback (implemented)
→ { source: 'agent-suggested', text: '', verified: false }
→ verified is hardcoded false in v0.1 (Core never calls an LLM)

user_correction (implemented, default empty string)
→ optional, recorded on feedback→completed transition

revision_history (implemented)
→ append-only entries: { revision, action, at, summary }
→ actions: start | answer | feedback | complete

created_at, updated_at (implemented)
```

Stored under `topics/<topic-id>/feynman/<interaction_id>.md`. The state machine enforces forward-only transitions; the privacy layer (projectInteractionSummary vs projectInteractionDetail) controls whether prompt / learner_response / agent_feedback / user_correction bodies appear in public reports.

## 9. Object Overview

```text
TopicRecord
CaptureRecord
CorrectionRecord
TagRecord (Phase 6C, replaces TagProposal)
DigestSourcePacketRecord (Phase 6C)
DigestRecord
ReviewScheduleRecord (Phase 6C)
FeynmanInteractionRecord (Phase 6D.1)
PlanReference
UnroutedCapture
MaterialRecord
```
