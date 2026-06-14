# Material Intake Specification

## 1. Purpose

StudyCatch distinguishes:

```text
Capture
≠
Material
```

### Capture

A Capture is usually a small learning fragment:

* text note
* voice transcript
* handwritten observation
* question
* idea
* reflection
* quote
* practice note

### Material

A Material is a learning source or source file:

* PDF
* Word document
* TXT
* Markdown
* image reference
* scanned document
* webpage archive
* cloud document reference
* messaging-app file
* folder reference

## 2. Core Principle

Material intake must be low friction.

```text
save original first
→ create MaterialRecord
→ extract later when needed
→ review when required
→ make eligible for Digest or Feynman scope
```

Parsing must not block initial storage.

## 3. Planned Material Types

```text
pdf
word
txt
markdown
image
scanned-pdf
web-archive
cloud-document-reference
folder-reference
other-file
```

## 4. MaterialRecord

Required fields:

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
```

Allowed values:

```text
extraction_status:
stored
pending
extracting
extracted
failed
not-required

review_status:
not-required
needs-review
confirmed
rejected

visibility:
private
local
shareable
```

## 5. Import Rules

### PDF

```text
save original file
→ MaterialRecord
→ extraction_status: pending
→ optional extractor
→ extracted Markdown
→ review when required
```

### TXT and Markdown

When imported as exact text:

```text
source fidelity preserved
→ extraction_status: not-required
→ review_status: not-required
```

### Word

```text
save original file
→ MaterialRecord
→ extraction_status: pending
→ extract text later
→ review_status: needs-review unless exact conversion is verified
```

### Scanned PDF

```text
save original file
→ MaterialRecord
→ extraction_status: pending
→ OCR extractor required
→ review_status: needs-review
```

### Image Material

```text
save original image
→ MaterialRecord
→ extraction optional
→ review_status depends on extracted-text usage
```

## 6. Digest Eligibility

A Material may appear in:

```text
material-index
pending-materials
```

immediately after import.

A Material may be used as confirmed semantic input for Digest only when:

```text
review_status: not-required
or
review_status: confirmed
```

A Material with:

```text
review_status: needs-review
```

may not be treated as verified source content.

## 7. Feynman Eligibility

A Material may enter Feynman scope only when:

```text
feynman_scope_enabled: true
and
review_status: not-required
or
review_status: confirmed
```

Unreviewed extracted text must not silently enter Feynman scope.

## 8. Planned Mobile Intake

StudyCatch should support Adapter-based mobile intake.

Planned stable WorkBuddy mobile workflow:

```text
mobile file
or
messaging-app file
or
cloud document
→ WorkBuddy Adapter
→ save original
→ MaterialRecord
```

Direct messaging-bot attachment behavior must be separately probed before being promised.

## 9. Planned Desktop Intake

```text
desktop file
drag-and-drop file
Agent-referenced file path
folder import
→ Portable Core material import
```

## 10. Deferred

Deferred:

* full-text search
* automated research expansion
* citation ranking
* source authority scoring
* external crawler
* automatic Wiki promotion
