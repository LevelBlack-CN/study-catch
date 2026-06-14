# Phase 6B.2E — P0 Material Intake Runtime

## Purpose

Preserve learning materials locally before extraction and downstream processing.

This phase implements only the save-original-first flow. It does not implement parsing, OCR, review workflow, Tags, Digest or any downstream consumer.

## Supported Types

```text
PDF
Markdown
TXT
Image
```

## Canonical Topic Storage

```text
topics/<topic-id>/materials/
├── originals/
├── records/
└── extracted/
```

## Canonical Unrouted Storage

```text
_unrouted/materials/
├── originals/
├── records/
└── extracted/
```

`_unrouted/materials/` is created during workspace init. Topic-level `materials/originals/`, `materials/records/`, `materials/extracted/` are created on first import.

## Save-Original-First

```text
validate source
→ reject symlink
→ copy original atomically
→ compute SHA-256
→ verify saved bytes
→ write MaterialRecord
→ optionally extract text
```

The source file remains unchanged.

Public Reports do not expose:

```text
source_file_path
original_ref
extracted_ref
sha256
original_filename
data_root
config_path
absolute paths
material body
```

## Routing

### material import (write path — data preservation)

```text
explicit topic_id
→ explicit topic

missing topic_id + active topic
→ active topic

missing topic_id + no active topic
→ _unrouted fallback
```

Materials are preserved even when routing is uncertain. Unlike `capture pending-review`, unrouted fallback does NOT raise an error — the original is always saved.

### material list (read path — explicit scope)

```text
--unrouted                         → _unrouted scope
--topic-id <id>                    → explicit topic
neither + active topic             → active topic
neither + no active topic          → ACTIVE_TOPIC_NOT_SET
--unrouted + --topic-id            → MATERIAL_LIST_SCOPE_CONFLICT
```

`material list` fails closed when scope is ambiguous because implicit browsing across topics would leak across learning contexts. This differs from `material import`, where data preservation wins over fail-closed scope discipline.

`--unrouted` is a presence-only boolean flag (order-independent with `--config`). The legacy `--topic-id _unrouted` form is normalized to the same scope for backward compatibility.

## Native Extraction

```text
Markdown
→ extracted

TXT
→ extracted
```

Native extraction reads the source as UTF-8 and writes `extracted/<material-id>.md`. The original file remains untouched.

## Deferred Extraction

```text
PDF
→ pending

Image
→ pending
```

`extraction_status: pending` and `extracted_ref: null`. Future extractor adapters may consume the preserved original.

## Commands

```text
study-catch material import
study-catch material list
study-catch material get
```

Other `material` subcommands are reserved and fail closed with `UNKNOWN_SUBCOMMAND` or `COMMAND_NOT_IMPLEMENTED`.

## Public Report Contract

```text
MATERIAL_IMPORTED
→ material_id, topic_id, routed, material_type, extraction_status, original_preserved

MATERIALS_LISTED
→ topic_id (null when unrouted), unrouted (bool), count, items[] (material_id, topic_id, material_type, extraction_status, imported_at)

MATERIAL_SHOWN
→ material_id, topic_id, routed, material_type, extraction_status, review_status, visibility, imported_at, updated_at
```

No absolute paths, no `source_file_path`, no `original_ref`, no `extracted_ref`, no `sha256`, no `original_filename`, no material body.

### MATERIALS_LISTED envelope (Phase 6B.2E.4 frozen)

The internal `_unrouted` storage sentinel never appears in user-visible reports.

```text
formal topic scope
→ topic_id = <actual-id>, unrouted = false

unrouted scope
→ topic_id = null, unrouted = true
```

The runtime wrapper still returns `{topic_id: '_unrouted', items: [...]}` internally — this is a storage sentinel only. The CLI passes the wrapper's `topic_id` through `projectMaterialsListedSummary` to translate the sentinel into the public form.

### material list scope guard (Phase 6B.2E.4 frozen)

The conflict check runs BEFORE `_unrouted` normalization:

```text
caller passes topicId (any non-empty string, including "_unrouted")
+
caller passes unrouted = true
→ MATERIAL_LIST_SCOPE_CONFLICT
```

This catches both `listMaterials({topicId: 'landscape', unrouted: true})` and `listMaterials({topicId: '_unrouted', unrouted: true})`.

## MaterialRecord (P0 Surface)

```yaml
object_type: material
schema_version: 1
material_id: mat-...
topic_id: spatial-rhythm        # null for unrouted
source: desktop-cli
material_type: pdf              # pdf | markdown | txt | image
original_filename: example.pdf
original_ref: topics/spatial-rhythm/materials/originals/mat-....pdf
sha256: ...
extraction_status: pending      # pending | extracted | needs-review | unsupported | failed
extracted_ref: null             # topics/<id>/materials/extracted/<mat-id>.md for native
review_status: not-required     # not-required | needs-review | confirmed | rejected
visibility: local               # private | local | shareable
imported_at: 2026-06-13T...
updated_at: 2026-06-13T...
```

## Boundary

This phase does not implement:

* PDF parsing
* OCR
* Word import
* scanned PDF extraction
* Tags
* Digest
* Wiki Promotion
* Mind Map
* Feynman
* Scheduler
* Delivery
* Adapters
* SKILL.md
* Installer
* UI

## Related Specs

* `docs/MATERIAL_LAYER_STORAGE_SPEC.md` — storage layer design
* `docs/MATERIAL_INTAKE_SPEC.md` — intake specification
* `docs/OBJECT_MODEL.md` — full MaterialRecord field surface
* `docs/STORAGE_MODEL.md` — workspace layout
* `docs/COMMAND_CONTRACT.md` — material command surface
