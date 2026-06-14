# Capture, Tags and Digest Functional Specification

## 1. Scope

This specification defines the StudyCatch Portable Core contract for:

- topic routing
- multimodal capture
- capture review
- correction
- tagging
- digest generation
- plan references
- unrouted fallback
- agent intent mapping
- planned CLI behavior

This specification does not implement runtime behavior.

## 2. Design Principles

1. Markdown remains the canonical source.
2. Portable Core must not depend on one Agent.
3. Adapters may be enabled together.
4. Private runtime data must live outside the OSS repository.
5. User-derived content and Agent suggestions must remain distinguishable.
6. Handwritten OCR requires review before entering Digest.
7. User tags and Agent-suggested tags must remain distinguishable.
8. Relationship tags require user confirmation.
9. Shareable exports must exclude private exploration by default.
10. No silent routing when confidence is low.

## 3. Functional Modules

### 3.1 Topic Router

Supports:

- create topic
- list topics
- switch active topic
- show active topic
- one-time topic override
- unrouted fallback
- route clarification when confidence is low

### 3.2 Capture

Supports planned input types:

```text
text
voice
handwritten-photo
image
file
markdown-import
```

Validated conceptually from the private prototype:

```text
text
voice transcript
handwritten-photo
```

Do not copy or reference private prototype content.

### 3.3 Capture Review

Rules:

```text
text
→ review_status: not-required

voice
→ review_status: not-required

handwritten-photo
→ review_status: needs-review by default

image with extracted text
→ review_status: needs-review by default

file with extracted text
→ review_status: needs-review when extraction is uncertain
```

### 3.4 Correction

Correction must:

* preserve original extracted text
* preserve original attachment
* append corrected text
* update review status
* record correction timestamp
* never silently overwrite the original

### 3.5 Tags

Support:

```text
user_tags
agent_suggested_tags
system_tags
relationship_tags
```

### 3.6 Digest

Support profiles:

```text
daily-capture
topic-summary
review-sheet
action-list
material-index
cross-topic-links
```

### 3.7 Plan Reference

A topic may reference:

```text
learning_plan_html
learning_plan_markdown
material_index
```

Plan files remain external to the OSS repository.

### 3.8 Unrouted Fallback

When routing confidence is low:

```text
do not guess
→ create unrouted capture
→ ask user for clarification
```

### Material Intake

Capture and Material are distinct objects.

```text
Capture
→ small learning fragment

Material
→ source file or source reference
```

Supported planned Material types:

```text
PDF
Word
TXT
Markdown
image material
scanned PDF
web archive
cloud document reference
folder reference
```

Rules:

1. Save original first.
2. Extraction may happen later.
3. Import must not block on extraction.
4. Pending extraction may appear in material-index.
5. Unreviewed extraction must not silently enter verified Digest content.
6. Eligible Materials may enter future Feynman scope.

## 4. Privacy Boundary

Public OSS repository:

```text
code
specifications
templates
synthetic examples
```

Private runtime data:

```text
real topics
real captures
real digests
real attachments
real local config
private exploration
```

## 5. Deferred

* runtime implementation
* renderer
* mind map
* export
* Feynman runtime
* scheduler
* delivery
* research search
* Wiki promotion
