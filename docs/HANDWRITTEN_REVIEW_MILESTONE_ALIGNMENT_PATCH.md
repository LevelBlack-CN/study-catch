# Phase 6B.2D.4B.2 — Handwritten Review Milestone Alignment Patch

## Purpose

Three alignment fixes following the Phase 6B.2D.4B.1 independent read-only audit.

## F-001 — Pending Review Safe Projection

Problem:

```text
capture pending-review
→ returned full CaptureRecord
→ exposed content and original_extracted_text
```

Fix:

```text
projectCaptureSafeSummary(capture)
→ whitelist fields only
→ capture_id, topic_id, input_type, review_status, captured_at, source_fidelity
```

CLI `pending-review` now projects each entry through the safe summary.

Not exposed:

```text
content
original_extracted_text
corrected_text
notes
attachment_refs
correction_history
corrections
```

## F-002 — Legacy Effective Text via Correction History

Problem:

```text
getEffectiveCaptureText(frontmatter)
→ only read top-level corrected_text / original_extracted_text / content
→ did not read legacy corrections[].corrected_text
→ did not read canonical correction_history[].corrected_text
```

Fix:

```text
resolution order:
  1. frontmatter.corrected_text          (top-level)
  2. merged correction_history           (latest action=correct entry)
  3. frontmatter.original_extracted_text
  4. frontmatter.content
```

Merge uses `mergeCorrectionHistory()` which deduplicates by `correction_id`.

Confirm and reject actions are ignored — only `action=correct` entries contribute.

## F-003 — Deterministic Tie Test

Problem:

```text
REVIEW-LATEST-007
→ relied on addCapture() to set captured_at via nowISO()
→ two calls could land on different timestamps
→ tie did not reliably occur
→ test was flaky
```

Fix:

```text
create captures via addCapture()
→ use updateCaptureRecord() to force identical captured_at
→ tie is deterministic
→ LATEST_CAPTURE_AMBIGUOUS fires reliably
```

## Canonical API

```javascript
projectCaptureSafeSummary(capture)
```

```javascript
getEffectiveCaptureText(frontmatter)
```

## Tests Added

```text
21 ALIGN-* tests
ALIGN-PENDING-001 .. ALIGN-PENDING-010   (10)
ALIGN-LEGACY-001  .. ALIGN-LEGACY-008    (8)
ALIGN-TIE-001     .. ALIGN-TIE-003       (3)
```

Total tests: 393.

Stability: 5× consecutive business test runs all pass.

## Smoke Tests

```text
CLI pending-review privacy smoke          → PASS
Legacy effective text smoke (5 cases)     → PASS
```

## Boundary

This patch does not implement:

```text
Material Runtime
PDF Import
Tags
Digest
Wiki LLM
Local Workspace Discovery
Multi-Entry Adapters
Channel Event Runtime
Feishu
WorkBuddy
Renderer
Mind Map
Feynman
Scheduler
Delivery
```
