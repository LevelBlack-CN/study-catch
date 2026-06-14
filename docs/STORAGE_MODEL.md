# Storage Model

## 1. Default Storage Mode

The recommended Portable Core default is:

```text
one-file-per-capture
one-file-per-digest
generated indexes
```

Default layout:

```text
data-root/
├── registry.md
├── state/
│   └── active-topic.md
├── topics/
│   └── <topic-id>/
│       ├── topic.md
│       ├── captures/
│       │   └── YYYY/
│       │       └── MM/
│       │           └── <capture-id>.md
│       ├── materials/
│       │   ├── original/
│       │   ├── extracted/
│       │   ├── records/
│       │   └── indexes/
│       ├── digests/
│       │   └── YYYY/
│       │       └── MM/
│       │           └── <digest-id>.md
│       ├── indexes/
│       │   ├── captures.md
│       │   └── digests.md
│       ├── attachments/
│       └── exports/
└── _unrouted/
    └── captures/
```

## 2. Why One File Per Capture

* safer correction
* safer review status changes
* easier tagging
* easier source references
* safer concurrent writes
* easier generated indexes
* easier future search and export

## 3. Compatibility Mode

Support a planned compatibility mode:

```text
append-only-inbox
```

Use cases:

* migration from simple prototypes
* users who prefer one Markdown file
* lightweight manual workflows

Rules:

1. Compatibility mode must remain explicitly configured.
2. Compatibility mode must preserve the same object fields.
3. Compatibility mode must not silently rewrite historical entries.
4. Portable Core default remains `one-file-per-capture`.

## 4. Canonical vs Generated Files

Canonical:

```text
topic.md
capture files
digest files
local config
attachments
```

Generated:

```text
indexes
HTML
PDF
PNG
mind map
local notification payloads
delivery payloads
```

Generated files must never become the primary source.

## 5. Material Storage

Canonical:

```text
materials/original/
materials/records/
materials/extracted/
```

Rules:

1. Original Material must be stored before extraction.
2. MaterialRecord is canonical metadata.
3. Extracted Markdown is a derived but reviewable artifact.
4. Extracted Markdown must retain reference to original Material.
5. Indexes remain generated artifacts.
6. Original files must never be overwritten silently.

## 6. Workspace Root Directories

```text
data-root/
├── topics/
├── _unrouted/
├── attachments/
├── exports/
└── reports/
```

These directories belong to the workspace root.

## 7. Topic-Level Directories

```text
topics/<topic-id>/
├── captures/
├── materials/
│   ├── original/
│   ├── extracted/
│   ├── records/
│   └── indexes/
├── tags/
├── indexes/
├── digests/
├── attachments/
└── exports/
```

These directories belong to future Topic Business Runtime.

They must not be treated as workspace-root defaults.

## 8. Read-Only Loader Boundary

```text
loadConfig()
→ resolves and validates only
→ never creates directories
```

Directory creation must be triggered by an explicit future initialization command.

## 9. Private Runtime Boundary

Runtime data lives outside the OSS repository.

The OSS repository may contain only synthetic examples.

## 10. Material Layer (Phase 6B.2E.0 Spec)

See `docs/MATERIAL_LAYER_STORAGE_SPEC.md`.

```text
topics/<topic-id>/materials/
├── originals/       → immutable original files
├── records/         → MaterialRecord metadata
└── extracted/       → derived Markdown (reviewable)
```

Rules:

```text
save original first
immutable
SHA-256 recorded
relative path only
no overwrite
no absolute path in public report
```

## 11. Wiki Layer (Phase 6B.2E.0 Spec)

See `docs/WIKI_LLM_PROGRESSIVE_ONBOARDING_SPEC.md`.

```text
wiki/
├── SCHEMA.md
├── index.md
├── log.md
├── concepts/
├── entities/
├── comparisons/
└── queries/
```

Wiki is optional, never a first-use barrier.

## 12. Local Workspace Discovery (Phase 6B.2E.0 Spec)

See `docs/LOCAL_WORKSPACE_DISCOVERY_SPEC.md`.

Three onboarding modes:

```text
existing-workspace   → read-only discovery, no auto-migration
studycatch-default   → minimal default workspace
wiki-llm-starter     → progressive wiki scaffold
```

Full-disk scan is forbidden. Auto-modification of existing files is forbidden.

## 13. Material Layer (Phase 6B.2E P0 Runtime)

Implemented runtime layout:

```text
topics/<topic-id>/materials/
├── originals/       → immutable original files
├── records/         → MaterialRecord metadata (.md with YAML frontmatter)
└── extracted/       → derived Markdown from native extraction (markdown/txt)

_unrouted/materials/
├── originals/
├── records/
└── extracted/
```

Directory roles:

```text
originals/
→ immutable evidence

records/
→ canonical MaterialRecord

extracted/
→ derived text only
```

Preservation rules enforced by the P0 runtime:

```text
save original first
no overwrite
no source deletion
SHA-256 verification (source hash === saved hash)
relative paths only (original_ref, extracted_ref)
```

Topic-level `materials/originals/`, `materials/records/`, `materials/extracted/` are created on first import via `mkdirSync({ recursive: true })`. `_unrouted/materials/` is created during workspace init.

## 14. Review Loop Layer (Phase 6C Runtime)

Implemented runtime layout:

```text
topics/<topic-id>/tags/<tag_id>.md
topics/<topic-id>/digests/<digest_id>.md
state/review-schedules/<schedule_id>.md
reports/digest-source-packets/<packet_id>.md
```

Directory roles:

```text
topics/<topic-id>/tags/
→ TagRecord (one file per tag)

topics/<topic-id>/digests/
→ DigestRecord (one file per digest)
→ append-only revision_history

state/review-schedules/
→ ReviewScheduleRecord (one file per schedule)
→ lives outside topic tree so external schedulers can scan without topic context

reports/digest-source-packets/
→ DigestSourcePacketRecord (one file per prepared packet)
→ lives under reports/ because packets are derived views, not canonical sources
```

Workspace init creates `state/review-schedules/` and `reports/digest-source-packets/` automatically. Topic-level `tags/` and `digests/` are created on first use via `mkdirSync({ recursive: true })`.

Preservation rules:

```text
tag files            → written once on add, mutated only on confirm / reject
digest files         → append-only revision_history, status transitions in-place
schedule files       → next_due_at advances on complete, last_completed_at updated
source packets       → immutable after prepare; effective texts are internal-only
```

Public output is whitelist-projected: absolute paths and source text bodies never appear in CLI JSON reports.

See `docs/MATERIAL_INTAKE_RUNTIME.md` for the runtime contract and `docs/MATERIAL_LAYER_STORAGE_SPEC.md` for the original spec.

## 15. Feynman + Export Layer (Phase 6D.1 Runtime)

Implemented runtime layout:

```text
topics/<topic-id>/feynman/<interaction_id>.md
topics/<topic-id>/exports/{topic,digest,feynman}-<id>.md
topics/<topic-id>/exports/{topic,digest,feynman}-<id>-markmap.md
reports/exports/
state/feynman-interactions/
```

Directory roles:

```text
topics/<topic-id>/feynman/
→ FeynmanInteractionRecord (one file per interaction)
→ append-only revision_history, status transitions in-place

topics/<topic-id>/exports/
→ markdown and markmap exports for topic/digest/feynman
→ default target when --out is not provided
→ assertNoExistingFile prevents accidental overwrite in v0.1

reports/exports/
→ top-level fallback for ad-hoc exports via --out

state/feynman-interactions/
→ reserved for future cross-topic interaction state
→ created by init, not yet populated by runtime
```

Workspace init creates `reports/exports/` and `state/feynman-interactions/` automatically. Topic-level `feynman/` and `exports/` directories are created on first use via `mkdirSync({ recursive: true })`.

Preservation rules:

```text
interaction files   → append-only revision_history, status transitions in-place
exported files      → no overwrite in v0.1 (EXPORT_FILE_EXISTS on second write)
markmap files       → derived shareable-safe view, never includes private notes
```

Public output is whitelist-projected: prompts, learner responses, agent feedback bodies, and user corrections never appear in default CLI JSON reports or in markmap output. The `--include-private` flag (markdown only) opts in to revealing bodies in the exported file; the projection envelope records `included_private` accordingly. Markmap output refuses `--include-private` with `MARKMAP_INCLUDE_PRIVATE_FORBIDDEN` as a privacy firebreak.

Deferred export formats (`pdf`, `png`, `html`, `docx`) all fail with `EXPORT_FORMAT_INVALID` and `details.deferred=true` so the Core never silently downgrades or skips a render request.
