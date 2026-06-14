# Phase 6B.2D.4A.6 — Runtime Wrapper & Safe Import Report Patch

## Purpose

Align handwritten-photo import with the canonical Runtime object-wrapper API and separate canonical storage from user-visible Reports.

## Canonical Runtime API

```javascript
importHandwrittenPhoto({
  dataRoot,
  workspacePaths,
  draft,
  now
})
```

## Temporary Compatibility API

```javascript
importHandwrittenPhoto(
  dataRoot,
  input,
  options
)
```

New callers, adapters and examples must use the object-wrapper API.

## Storage Boundary

Canonical Capture Storage preserves:

```text
content
original_extracted_text
review_status
source_fidelity
system_tags
attachment_refs
```

## Report Boundary

User-visible import Reports return a reduced safe summary.

Reports must not expose:

```text
content
original_extracted_text
corrected_text
notes
source_file_path
photo_path
absolute local paths
```

## Error Code

```text
CAPTURE_IMPORT_DRAFT_REQUIRED — missing draft in object-wrapper call
```

## Boundary

This patch does not modify:

- handwritten attachment storage path
- latest handwritten selector
- correction history field naming
- Material Runtime
- PDF Import
- Tags
- Digest
- Renderer
- Mind Map
- Feynman
- Scheduler
- Delivery
- Adapters
