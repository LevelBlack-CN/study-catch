# Configuration Contract

## 1. Local Config

Future Setup Wizard generates:

```text
study-catch.config.local.yaml
```

This file must remain gitignored.

## 2. Workspace

Configurable:

```text
data_root
topics_dir
unrouted_dir
attachments_dir
exports_dir
reports_dir
```

Canonical keys:

```text
topics_dir
unrouted_dir
attachments_dir
exports_dir
reports_dir
```

Defaults:

```text
topics
_unrouted
attachments
exports
reports
```

Rules:

1. Values must be safe relative paths.
2. Values must not use traversal.
3. Values must not be absolute paths.
4. `loadConfig()` must remain read-only.
5. Directory creation belongs to an explicit future initialization command.

## 3. Runtime Adapters

Multi-select:

```text
claude_code
codex
openclaw
workbuddy
portable_core_only
```

## 4. Storage

Configurable:

```text
capture_storage_mode:
  one-file-per-capture
  append-only-inbox

digest_storage_mode:
  one-file-per-digest
  append-only-history
```

Recommended defaults:

```text
one-file-per-capture
one-file-per-digest
```

## 5. Capture

Configurable:

```text
preserve_text_original
voice_transcript_as_canonical
handwritten_preserve_original
handwritten_strict_review
image_extraction_requires_review
file_extraction_requires_review
```

## 6. Tags

Configurable:

```text
user_tags_enabled
agent_suggested_tags_enabled
relationship_tags_enabled
require_confirmation_for_agent_tags
require_confirmation_for_relationship_tags
tag_aliases_enabled
custom_content_types
```

## 7. Digest

Configurable:

```text
default_profile
include_agent_suggestions
include_private_exploration
max_next_actions
shareable_excludes_private
```

## 8. Feynman Placeholder

Reserved for future Phase 6E:

```text
default_scope
default_level
max_questions_per_session
cross_topic_requires_confirmation
internet_search_allowed
```

## 9. Scheduler Placeholder

Reserved for future Phase 6F:

```text
daily
weekly
delivery
```

## 10. Material Intake

Configurable:

```text
material_import_enabled
preserve_original_material
pdf_import_enabled
word_import_enabled
txt_import_enabled
markdown_import_enabled
image_material_import_enabled
scanned_pdf_import_enabled
default_extraction_mode
material_review_required_by_type
```

Allowed default extraction modes:

```text
later
immediate
manual
```

Recommended default:

```text
later
```

Rules:

1. Import must not block on extraction.
2. Original files must be preserved.
3. Unreviewed extracted text must not silently become verified content.
4. Extractor Adapters are optional.

## 11. Extractor Adapters

Configurable:

```text
extractors.handwritten_notes
extractors.scanned_pdf
extractors.text_pdf
```

Rules:

1. Extractors are optional.
2. Missing Extractor must not prevent original Material storage.
3. Each Extractor must declare fallback behavior.
4. External dependencies require license and security review before integration.

## 12. Safety

Local config must reject:

```text
data_root inside OSS repository
missing data_root
unknown storage mode
unknown adapter key
unknown Digest profile
```
