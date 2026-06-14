# Validation Design

## 1. Validation Layers

Portable Core uses fail-closed validation.

```text
Layer 1 — Config Validation
Layer 2 — Path Boundary Validation
Layer 3 — Object Structure Validation
Layer 4 — Semantic Validation
Layer 5 — Privacy Validation
Layer 6 — Atomic Write Validation
Layer 7 — Generated Index Validation
```

## 2. Config Validation

Reject:

* missing config
* missing data root
* runtime root inside OSS root
* unknown adapter
* unknown storage mode
* unknown profile
* malformed YAML

## 3. Path Boundary Validation

Reject:

* path traversal
* target outside data root
* attachment outside allowed roots
* runtime writes inside OSS repository
* shareable output containing unsafe local paths

## 4. Object Structure Validation

Validate:

* required fields
* enum values
* object type
* schema version
* timestamp format
* array fields
* ID uniqueness

## 5. Semantic Validation

### Topic

Reject:

* duplicate topic ID
* multiple active topics when configuration allows only one
* missing folder path
* invalid plan reference

### Capture

Reject:

* missing topic
* low-confidence routing without unrouted fallback
* handwritten-photo without attachment
* handwritten-photo not defaulting to needs-review
* correction that overwrites original extracted text
* unknown content type
* unknown visibility

### Tag Proposal

Reject:

* Agent-suggested tag auto-confirmed without user action
* relationship tag auto-confirmed without user action
* tag that rewrites source content

### Digest

Reject:

* Capture without Digest eligibility
* missing source Capture IDs
* handwritten-photo needs-review included
* rejected Capture included
* private exploration leaking into shareable output
* Agent suggestion mixed into Source-Derived section
* missing blocked Capture record when a Capture is excluded for review

### Material

Reject:

* missing Topic
* missing original attachment when file import requires preservation
* unsupported material type
* unsupported MIME type when strict MIME validation is enabled
* extraction overwriting original file
* extracted text treated as verified while review is required
* Feynman scope enabled while Material is ineligible
* private Material leaking into shareable output
* original file path escaping data root

### Material Intake (Phase 6B.2E P0 Runtime)

Validate:

```text
source exists
source is not symlink
extension supported
explicit material_type matches extension
atomic copy
SHA-256 source equals saved original
relative paths only
safe public projection
active topic default
explicit topic override
unrouted fallback
Markdown / TXT native extraction
PDF / Image deferred extraction
```

Reject with explicit error codes:

```text
COPY_SOURCE_NOT_FOUND
→ source missing or source_file_path empty

MATERIAL_SOURCE_SYMLINK_FORBIDDEN
→ symlink sources are not allowed

MATERIAL_FILE_TYPE_UNSUPPORTED
→ extension not in {pdf, md, markdown, txt, jpg, jpeg, png, webp, heic}

MATERIAL_TYPE_CONFLICT
→ declared material_type does not match inferred extension type

MATERIAL_TYPE_INVALID
→ declared material_type not in {pdf, markdown, txt, image}

MATERIAL_IMPORT_DRAFT_REQUIRED
→ object-wrapper payload missing or not a plain object

MATERIAL_SHA256_MISMATCH
→ SHA-256 of saved original differs from source

MATERIAL_EXTRACTION_STATUS_INVALID
→ extraction_status not in valid enum

MATERIAL_REVIEW_STATUS_INVALID
→ review_status not in valid enum

MATERIAL_VISIBILITY_INVALID
→ visibility not in {private, local, shareable}

MATERIAL_NOT_FOUND
→ material_id does not resolve to any record

MATERIAL_TOPIC_ID_REQUIRED
→ material list invoked without --topic-id and without --unrouted

MATERIAL_TOPIC_CONFLICT
→ material list invoked with both --topic-id and --unrouted

MATERIAL_ID_REQUIRED
→ material get invoked without --material-id
```



## 6. Privacy Validation

Reject:

* private runtime root copied into OSS tree
* shareable output containing absolute private path
* shareable output containing private exploration
* unsafe staged commit content
* secret-like values

## 7. Atomic Write Validation

Reject partial writes.

Every canonical write must either:

```text
complete fully
or
leave prior state unchanged
```

## 8. Report Contract

Every future CLI action emits JSON:

```json
{
  "ok": true,
  "command": "capture.add",
  "object_id": "demo-cap-001",
  "warnings": [],
  "errors": [],
  "written_files": [],
  "generated_files": []
}
```

Errors must emit:

```json
{
  "ok": false,
  "command": "digest.commit",
  "warnings": [],
  "errors": [
    {
      "code": "HANDWRITTEN_REVIEW_REQUIRED",
      "message": "A handwritten-photo Capture requires review before Digest."
    }
  ],
  "written_files": [],
  "generated_files": []
}
```

## Pending Review Active Topic Default

```text
capture pending-review without --topic-id
→ resolves to active topic
→ ACTIVE_TOPIC_NOT_SET when no active topic exists
```

Public report contract (Phase 6B.2D.4B.4):

```text
status, topic_id, count, items[]
→ no relative_path
→ no content, original_extracted_text, corrected_text, notes
→ no correction_history, corrections, attachment_refs
→ no absolute paths
```

## Review Loop Validation (Phase 6C)

Tag body validation:

```text
TAG_TYPE_REQUIRED          — tag_type missing
TAG_TYPE_INVALID           — tag_type not in {user, agent-suggested, system, relationship}
TAG_STATUS_REQUIRED        — status missing
TAG_STATUS_INVALID         — status not in {pending, confirmed, rejected}
TAG_VISIBILITY_INVALID     — visibility not in {private, local, shareable}
TAG_LABEL_REQUIRED         — label missing or non-string
TAG_TARGET_REF_INVALID     — target_ref missing ":" separator
TAG_TARGET_REF_TYPE_INVALID— target_ref prefix not in {capture, material, digest, topic}
TAG_NOT_PENDING            — confirm / reject attempted on non-pending tag
ACTIVE_TOPIC_NOT_SET       — tag add / list without topic_id and no active topic
```

Digest body validation:

```text
DIGEST_PROFILE_INVALID     — profile not in {quick-review, topic-summary, shareable-review}
DIGEST_STATUS_INVALID      — status not in {draft, approved, rejected}
DIGEST_SECTION_KEY_INVALID — section key not in canonical set
DIGEST_AGENT_SUGGESTION_LABEL_REQUIRED — agent_suggestion entry missing text
```

Digest runtime validation:

```text
DIGEST_PACKET_REQUIRED              — create called without packet_id
DIGEST_SOURCE_CAPTURE_NOT_ELIGIBLE  — source_capture_id not in packet.eligible_capture_ids
DIGEST_SOURCE_MATERIAL_NOT_ELIGIBLE — source_material_id not in packet.eligible_material_ids
DIGEST_TAG_NOT_CONFIRMED            — referenced tag status != confirmed
DIGEST_NOT_FOUND                    — get / render on missing digest
ACTIVE_TOPIC_NOT_SET                — prepare without topic_id and no active topic
```

Schedule body validation:

```text
SCHEDULE_CADENCE_REQUIRED   — cadence missing
SCHEDULE_CADENCE_INVALID    — cadence not in {daily, weekly}
SCHEDULE_PROFILE_INVALID    — digest_profile not in canonical set
SCHEDULE_DATE_INVALID       — next_due_at or --at not valid ISO 8601
```

Schedule runtime validation:

```text
SCHEDULE_NOT_FOUND          — complete called on missing schedule
ACTIVE_TOPIC_NOT_SET        — add without topic_id and no active topic
```

Initial status by tag_type:

```text
user, system           → confirmed
agent-suggested, relationship → pending
```

Initial schedule defaults:

```text
cadence        → required (no default)
digest_profile → quick-review (default)
enabled        → true (default)
next_due_at    → now (default when omitted)
```

Public projection whitelists (all CLI outputs):

```text
projectTag              → tag_id, topic_id, label, tag_type, status, visibility, target_refs, created_at, updated_at
projectTagListed        → { status, topic_id, count, items[] }
projectDigestPacket     → counts only (no source text bodies, no absolute paths)
projectDigestsListed    → { status, topic_id, count, items[] } with whitelist fields
projectDigestSummary    → digest_id, topic_id, packet_id, profile, status, source_*, tags, sections, revision_history, created_at, updated_at
projectDigestRendered   → digest_id, topic_id, profile, status_field, markdown (private_notes excluded)
projectSchedule         → schedule_id, topic_id, cadence, next_due_at, digest_profile, enabled, last_completed_at, created_at, updated_at
projectSchedulesListed  → { status, count, items[] }
projectSchedulesDue     → { status, at, count, items[] }
projectScheduleCompleted → schedule_id, topic_id, last_completed_at, next_due_at
```
