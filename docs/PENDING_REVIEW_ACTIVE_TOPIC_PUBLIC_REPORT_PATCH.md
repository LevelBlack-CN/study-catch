# Phase 6B.2D.4B.4 — Pending Review Active Topic & Public Report Contract Patch

## Purpose

Align `pending-review` with the shortest user path:

```text
open
→ record
→ review
```

## Topic Resolution

```text
explicit topic_id
→ explicit topic

missing topic_id
→ active topic

missing topic_id + no active topic
→ ACTIVE_TOPIC_NOT_SET
```

The resolution logic lives in Core Runtime, not only in CLI.

All future adapters (WeChat, Feishu, WorkBuddy, Claude Code, Codex, OpenClaw) share the same default behavior.

## Canonical API

```javascript
listPendingReview({ dataRoot, workspacePaths, topicId })
```

Returns:

```javascript
{
  topic_id: '<resolved-topic-id>',
  items: [/* safe summaries */]
}
```

Internal full records:

```javascript
listPendingReviewRecords(dataRoot, topicId, opts)
```

## Public Report Contract

```text
status
topic_id
count
items[]
```

Each item in `items[]`:

```text
capture_id
topic_id
input_type
review_status
captured_at
source_fidelity
```

Public Reports do NOT expose:

```text
relative_path
content
original_extracted_text
corrected_text
notes
correction_history
corrections
attachment_refs
source_file_path
photo_path
data_root
config_path
absolute paths
```

## CLI Contract

```text
study-catch capture pending-review [--topic-id <id>]
```

Without `--topic-id`: reads Active Topic from `state/active-topic.md`.

With `--topic-id`: uses explicit topic, overriding active topic.

## Boundary

This patch does not implement:

- all-topics pending review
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
