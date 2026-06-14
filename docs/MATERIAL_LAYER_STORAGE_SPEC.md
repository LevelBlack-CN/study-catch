# Material Layer Storage Specification

## Topic-Level Material Directory

```text
topics/<topic-id>/materials/
├── originals/       → immutable original files
├── records/         → MaterialRecord metadata
└── extracted/       → derived Markdown (reviewable)
```

## Original Rules

```text
save original first
immutable
SHA-256 recorded
relative path only
no overwrite
no delete source
no absolute path in public report
```

## Supported Material Types

```text
PDF
scanned PDF
Markdown
TXT
Word
image
web reference
cloud document reference
```

## Extraction Status

```text
pending        → stored, extraction not started
extracted      → extraction complete, review passed
needs-review   → extraction complete, awaiting review
unsupported    → no extractor available
failed         → extraction attempted but failed
```

## v0.1 Implementation Priority

```text
P0 (first round):
  PDF
  Markdown
  TXT
  image

P1 (second round):
  Word
  scanned PDF

P2 (deferred):
  web reference
  cloud document reference
```

## MaterialRecord Contract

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
sha256
```

## Save-First Workflow

```text
1. user provides a file
2. save original to materials/originals/
3. compute SHA-256
4. create MaterialRecord
5. set extraction_status based on type
6. extraction may happen later
7. review when required
8. eligible for Digest or Feynman scope only after review
```

## Attachment Path Contract

```text
Canonical:
  topics/<topic-id>/materials/originals/<material-id>.<ext>

Unrouted:
  _unrouted/materials/originals/<material-id>.<ext>

attachment_ref:
  data-root-relative path only
  no absolute path
  no source_file_path in public report
```

## Boundary

This specification does not implement:

```text
Material Runtime
PDF Parser
OCR Engine
Word Extractor
Extraction CLI
```
