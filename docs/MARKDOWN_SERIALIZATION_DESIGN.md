# Markdown Serialization Design

## 1. Canonical Format

Canonical objects use:

```text
Markdown
+
YAML Frontmatter
+
Human-readable body sections
```

## 2. TopicRecord File

Path:

```text
topics/<topic-id>/topic.md
```

Example:

```markdown
---
object_type: topic
schema_version: 1
topic_id: urban-tree-observation
title: Urban Tree Observation
aliases:
  - street-tree-study
status: active
created_at: 2026-01-01T09:00:00Z
updated_at: 2026-01-01T09:00:00Z
folder_path: topics/urban-tree-observation
active: true
visibility: local
plan_references: []
default_tags:
  - urban-nature
---

# Urban Tree Observation

## Learning Purpose

Observe how street trees affect shade, comfort and seasonal perception.
```

## 3. CaptureRecord File

Path:

```text
topics/<topic-id>/captures/YYYY/MM/<capture-id>.md
```

Example:

```markdown
---
object_type: capture
schema_version: 1
capture_id: demo-cap-002
captured_at: 2026-01-01T10:00:00Z
topic_id: urban-tree-observation
source: desktop
input_type: handwritten-photo
routing_method: explicit-topic
routing_confidence: high
attachment_refs:
  - attachments/demo-note.jpg
source_fidelity: original-preserved
review_status: needs-review
status: raw
user_tags: []
agent_suggested_tags: []
system_tags:
  - pending-review
relationship_tags: []
content_type: observation
visibility: local
digest_refs: []
---

# Capture

## Content

Street trees may influence perceived thermal comfort.

## Original Extracted Text

Street trees may influence perceived thermal comfort.

## Corrected Text

Waiting for review.

## Notes

Synthetic demo only.
```

## 4. CorrectionRecord File

Correction history may be embedded in the Capture Markdown body.

Example:

```markdown
## Correction History

### Correction demo-correction-001

- corrected_at: 2026-01-01T10:15:00Z
- correction_type: correct
- review_status_after: corrected

#### Original Text Preserved

Street trees may influence perceived termal comfort.

#### Corrected Text

Street trees may influence perceived thermal comfort.
```

Rules:

1. Original extracted text must remain preserved.
2. Correction history is append-only.
3. Frontmatter may update `review_status`.
4. Frontmatter may update current `corrected_text`.
5. Source evidence must never be deleted.

## 5. DigestRecord File

Path:

```text
topics/<topic-id>/digests/YYYY/MM/<digest-id>.md
```

Example:

```markdown
---
object_type: digest
schema_version: 1
digest_id: demo-dig-001
generated_at: 2026-01-01T21:30:00Z
topic_id: urban-tree-observation
profile: daily-capture
source_capture_ids:
  - demo-cap-001
excluded_capture_ids: []
blocked_capture_ids:
  - demo-cap-002
visibility: local
status: draft
---

# Daily Digest

## 1. Source-Derived Observations

- Tree canopy density appears to change perceived walking comfort.
  - source_capture_id: demo-cap-001

## 2. Source-Derived Hypotheses

暂无。

## 3. User Questions

暂无。

## 4. Agent Learning Suggestions

暂无。

## 5. Private Exploration Notes

暂无。

## 6. Open Questions

暂无。

## 7. Materials To Verify

暂无。

## 8. Next Actions

暂无。

## 9. Source References

- demo-cap-001

## 10. Blocked Captures

- demo-cap-002
  - reason: handwritten-photo requires review

## 11. Pending Tag Proposals

暂无。
```

## 6. TagProposal File

Recommended path:

```text
topics/<topic-id>/tags/pending/<tag-id>.md
```

## 7. PlanReference

Plan references live in TopicRecord frontmatter.

## 8. MaterialRecord File

Path:

```text
topics/<topic-id>/materials/records/YYYY/MM/<material-id>.md
```

Example:

```markdown
---
object_type: material
schema_version: 1
material_id: demo-material-001
topic_id: urban-tree-observation
imported_at: 2026-01-01T11:00:00Z
source_channel: desktop
material_type: pdf
mime_type: application/pdf
title: Synthetic Urban Tree Reading
description: Fictional PDF material for demo only.
original_attachment_ref: materials/original/demo-material-001.pdf
extraction_status: pending
review_status: needs-review
extracted_markdown_ref: ""
user_tags: []
agent_suggested_tags: []
system_tags:
  - pending-extraction
visibility: local
digest_refs: []
feynman_scope_enabled: false
---

# Material

Synthetic demo only.

## Extraction

Pending.

## Review

Pending.
```

## 9. Extracted Markdown File

Recommended path:

```text
topics/<topic-id>/materials/extracted/<material-id>.md
```

Rules:

1. Preserve a reference to original Material.
2. Record extraction timestamp.
3. Record extractor identity.
4. Record review status.
5. Do not silently treat extracted text as verified.

## 10. Serialization Safety

Parser must reject:

* missing frontmatter
* unknown object type
* malformed YAML
* duplicate object IDs
* path traversal
* absolute attachment paths in shareable output
* unknown enum values
