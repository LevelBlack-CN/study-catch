# Phase 6B.2D.4A.4 — Handwritten OCR Draft Normalization & Error Report Sanitization Patch

## Purpose

Align handwritten-photo import with the public OCR Draft contract.

## Canonical Handwritten Draft

```text
source_file_path
original_extracted_text
```

## Temporary Compatibility Aliases

```text
photo_path
content
```

New callers, adapters and examples must not depend on the compatibility aliases.

## OCR Trust Boundary

```text
original_extracted_text
→ provisional OCR text
→ saved
→ needs-review
→ not trusted until confirm or correct
```

## Conflict Guards

```text
CAPTURE_SOURCE_FILE_PATH_CONFLICT
CAPTURE_HANDWRITTEN_TEXT_CONFLICT
```

## Missing Fields

```text
CAPTURE_SOURCE_FILE_PATH_REQUIRED
CAPTURE_ORIGINAL_EXTRACTED_TEXT_REQUIRED
```

## Error Report Privacy

User-visible Reports must not expose:

```text
source_file_path
photo_path
original_extracted_text
content
absolute local paths
```

## OCR Text Normalization Rules

```text
original_extracted_text present and non-empty
→ use as canonical OCR text

original_extracted_text missing
+ content present and non-empty
→ use content as OCR text, save as original_extracted_text

both missing or empty
→ CAPTURE_ORIGINAL_EXTRACTED_TEXT_REQUIRED

both present with different values
→ CAPTURE_HANDWRITTEN_TEXT_CONFLICT

both present with identical values
→ allowed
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
