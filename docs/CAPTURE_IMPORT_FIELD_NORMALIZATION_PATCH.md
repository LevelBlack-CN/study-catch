# Phase 6B.2D.4A.2 — Capture Import Field Normalization Patch

## Implemented

- `source_file_path` as canonical public field for `importHandwrittenPhoto`
- `photo_path` as temporary legacy compatibility alias
- `resolveSourceFilePath` helper with conflict guard (both fields differ → CONFLICT)
- Error code alignment:
  - `CAPTURE_SOURCE_FILE_PATH_REQUIRED` — missing or blank source path
  - `COPY_SOURCE_NOT_FOUND` — source file does not exist
  - `CAPTURE_SOURCE_FILE_PATH_CONFLICT` — both fields present with different values
- Both `source_file_path` and `photo_path` stripped from capture record before write
- CLI `capture import --input` accepts `source_file_path` in JSON Draft
- 9 new FIELD-NORM tests (FIELD-NORM-001 through FIELD-NORM-009)

## Error Code Transition

| Old Code | New Code | Reason |
|----------|----------|--------|
| `CAPTURE_PHOTO_PATH_REQUIRED` | `CAPTURE_SOURCE_FILE_PATH_REQUIRED` | Canonical field rename |
| `CAPTURE_PHOTO_NOT_FOUND` | `COPY_SOURCE_NOT_FOUND` | Shared with atomic-copy module |

## Boundary

This patch does not implement:

- Material Runtime
- Tags
- Digest
- Renderer
- Mind Map
- Feynman
- Scheduler
- Delivery
- Adapters
