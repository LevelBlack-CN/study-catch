# Agent ↔ Portable Core Handoff

## 1. Principle

Agents interpret.
Core validates and writes.

## 2. JSON Draft Contract

Adapters pass structured JSON payloads to Portable Core.

Portable Core does not trust Agent output automatically.

## 3. Capture Draft

Example:

```json
{
  "topic_id": "urban-tree-observation",
  "source": "desktop",
  "input_type": "text",
  "routing_method": "explicit-topic",
  "routing_confidence": "high",
  "attachment_refs": [],
  "source_fidelity": "text-original",
  "review_status": "not-required",
  "content": "Tree shade changes perceived walking comfort.",
  "original_extracted_text": "not-applicable",
  "corrected_text": "",
  "user_tags": ["shade"],
  "agent_suggested_tags": [],
  "system_tags": [],
  "relationship_tags": [],
  "content_type": "observation",
  "visibility": "local"
}
```

## 4. Handwritten Draft

Example:

```json
{
  "topic_id": "urban-tree-observation",
  "source": "manual-upload",
  "input_type": "handwritten-photo",
  "routing_method": "explicit-topic",
  "routing_confidence": "high",
  "attachment_refs": ["attachments/demo-note.jpg"],
  "source_fidelity": "original-preserved",
  "review_status": "needs-review",
  "content": "Street trees may influence perceived thermal comfort.",
  "original_extracted_text": "Street trees may influence perceived thermal comfort.",
  "corrected_text": "",
  "system_tags": ["pending-review"],
  "content_type": "observation",
  "visibility": "local"
}
```

## 5. Digest Prepare Bundle

Core emits:

```json
{
  "topic_id": "urban-tree-observation",
  "profile": "daily-capture",
  "eligible_captures": [],
  "blocked_captures": [],
  "confirmed_tags": [],
  "pending_tag_proposals": [],
  "semantic_boundary": {
    "source_derived_only": true,
    "agent_suggestions_marked_unverified": true,
    "private_exploration_marked_private": true
  }
}
```

## 6. Digest Draft

Agent returns:

```json
{
  "topic_id": "urban-tree-observation",
  "profile": "daily-capture",
  "source_capture_ids": ["demo-cap-001"],
  "excluded_capture_ids": [],
  "blocked_capture_ids": ["demo-cap-002"],
  "visibility": "local",
  "status": "draft",
  "sections": {
    "source_derived_observations": [],
    "source_derived_hypotheses": [],
    "user_questions": [],
    "agent_learning_suggestions": [],
    "private_exploration_notes": [],
    "open_questions": [],
    "materials_to_verify": [],
    "next_actions": [],
    "source_references": [],
    "blocked_captures": [],
    "pending_tag_proposals": []
  }
}
```

## 7. Digest Commit

Core validates:

```text
Capture eligibility
Source references
Semantic boundary
Privacy boundary
Blocked Capture records
Profile
Topic
```

Only after validation:

```text
Core
→ canonical Digest Markdown
→ generated index update
→ JSON report
```

## 8. Tag Suggestion Handoff

Agent returns pending proposals only.

Agent may not auto-confirm:

```text
agent_suggested_tags
relationship_tags
```

## 9. Material Import Draft

Example:

```json
{
  "topic_id": "urban-tree-observation",
  "source_channel": "desktop",
  "material_type": "pdf",
  "mime_type": "application/pdf",
  "title": "Synthetic Urban Tree Reading",
  "description": "Fictional demo only.",
  "original_attachment_ref": "incoming/demo-reading.pdf",
  "default_extraction_mode": "later",
  "user_tags": [],
  "agent_suggested_tags": [],
  "system_tags": [],
  "visibility": "local"
}
```

## 10. Material Import Report

Core emits:

```json
{
  "ok": true,
  "command": "material.import",
  "object_id": "demo-material-001",
  "extraction_status": "pending",
  "review_status": "needs-review",
  "written_files": [
    "materials/original/demo-material-001.pdf",
    "materials/records/2026/01/demo-material-001.md"
  ],
  "generated_files": []
}
```

## 11. Material Extraction Handoff

Optional Extractor Adapter:

```text
preserved original
→ extractor
→ extracted Markdown
→ extraction report
→ Core validation
→ MaterialRecord status update
```

Extractor output is not trusted automatically.

## 12. Future Feynman Handoff

Deferred to Phase 6E.

The same rule will apply:

```text
Agent conducts interaction
Core stores deterministic session record
```
