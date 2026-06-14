# Phase 6B.2D.4B — Handwritten Review Contract Patch

## Purpose

Complete the handwritten-photo review loop before Material Runtime begins.

## Canonical Attachment Storage

```text
topics/<topic-id>/attachments/<capture-id>.<ext>
_unrouted/attachments/<capture-id>.<ext>
```

Original attachments remain immutable.

`attachment_refs` stores data-root-relative paths only.

Allowed extensions: `.jpg`, `.jpeg`, `.png`, `.webp`, `.heic`.

## Latest Pending Handwritten

```text
latest_handwritten
→ only handwritten-photo
→ only needs-review
→ newest captured_at
→ fail closed on ties (LATEST_CAPTURE_AMBIGUOUS)
→ fail closed on empty (PENDING_HANDWRITTEN_CAPTURE_NOT_FOUND)
→ conflict guard (CAPTURE_TARGET_CONFLICT)
→ required guard (CAPTURE_TARGET_REQUIRED)
```

## Canonical Correction History

```text
correction_history
→ append-only
```

Legacy:

```text
corrections
```

is read-compatible and migrated on the next legal write.

## Review Transitions

```text
needs-review → confirm → review_status: confirmed
needs-review → correct → review_status: corrected
needs-review → reject  → review_status: rejected
```

Post-review: `pending-review` tag removed from `system_tags`.

Invalid transitions: `CAPTURE_REVIEW_TRANSITION_INVALID`.

## Report Projection

Confirm, correct and reject reports use `projectCorrectionReport()`.

Safe summary fields: `status`, `capture_id`, `topic_id`, `input_type`, `review_status`, `captured_at`, `correction_id`.

Not exposed: `content`, `original_extracted_text`, `corrected_text`, `notes`, `correction_history`, absolute paths.

## Multi-Entry Future Boundary

All connected channels may support capture, import, review and edit.

Channel differences are capability declarations, not fixed role assignments.

The Local Markdown Workspace remains the single source of truth.

Multi-entry symmetric capability design remains deferred to Phase 6B.2E.0.

## Canonical Runtime API

```javascript
resolveCaptureTarget({
  dataRoot,
  topicId,
  captureId,
  latestHandwritten
})
```

Positional: `resolveCaptureTarget(dataRoot, captureId, opts)` retained.

```javascript
confirmCapture(dataRoot, { latestHandwritten, topicId, notes })
correctCapture(dataRoot, { latestHandwritten, topicId, corrected_text, notes })
rejectCapture(dataRoot, { latestHandwritten, topicId, notes })
```

Positional: `confirmCapture(dataRoot, captureId, opts)` retained.

## CLI Contract

```text
capture confirm --input <json>
capture correct --input <json>
capture reject --input <json>
```

JSON Draft supports `latest_handwritten: true` and `topic_id`.

## Boundary

This patch does not implement:

- Material Runtime
- PDF Import
- Tags
- Digest
- Wiki LLM
- Local Workspace Discovery
- Multi-Entry Adapters
- Channel Event Runtime
- Feishu
- WorkBuddy
- Renderer
- Mind Map
- Feynman
- Scheduler
- Delivery
