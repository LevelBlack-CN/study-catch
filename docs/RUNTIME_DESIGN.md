# Portable Core Runtime Design

## 1. Runtime Decision

```text
Language: Node.js
Module System: ESM
Minimum Node Version: 20
Platform: macOS-first
```

## 2. Runtime Boundary

Portable Core is deterministic.

Portable Core must:

* load configuration
* validate workspace boundaries
* parse commands
* validate object payloads
* resolve topics deterministically
* preserve original content
* enforce review status
* enforce privacy rules
* write canonical Markdown atomically
* generate indexes
* emit JSON reports

Portable Core must not:

* call an LLM directly
* depend on a specific Agent
* search the internet
* silently rewrite source content
* auto-promote content into a formal Wiki
* store private runtime data inside the OSS repository

## 3. Adapter Boundary

Agent Adapters may:

* map natural language to Portable Core commands
* perform OCR
* receive voice transcripts
* summarize eligible Capture records
* suggest tags
* prepare Digest drafts
* conduct future Feynman sessions

Agent Adapters must:

* call the same Portable Core
* pass structured JSON payloads
* obey Core validation failures
* never bypass review status
* never invent alternate storage formats

## 4. Planned Runtime Modules

```text
src/
├── cli.mjs
├── lib/
│   ├── paths.mjs
│   ├── read-json.mjs
│   ├── write-json-report.mjs
│   ├── config-loader.mjs
│   ├── markdown-frontmatter.mjs
│   ├── atomic-write.mjs
│   ├── id-generator.mjs
│   ├── privacy-scan.mjs
│   └── validation-report.mjs
│
├── topic/
│   ├── create-topic.mjs
│   ├── list-topics.mjs
│   ├── switch-topic.mjs
│   ├── current-topic.mjs
│   └── link-plan.mjs
│
├── capture/
│   ├── add-capture.mjs
│   ├── import-capture.mjs
│   ├── list-captures.mjs
│   ├── pending-review.mjs
│   ├── confirm-capture.mjs
│   ├── correct-capture.mjs
│   └── reject-capture.mjs
│
├── tag/
│   ├── add-tag.mjs
│   ├── propose-tags.mjs
│   ├── accept-tag.mjs
│   ├── reject-tag.mjs
│   └── list-pending-tags.mjs
│
├── digest/
│   ├── prepare-digest-bundle.mjs
│   ├── validate-digest-draft.mjs
│   ├── commit-digest.mjs
│   ├── list-digests.mjs
│   └── show-digest.mjs
│
└── index/
    ├── rebuild-capture-index.mjs
    └── rebuild-digest-index.mjs
```

Additional planned module:

```text
src/
└── material/
    ├── import-material.mjs
    ├── list-materials.mjs
    ├── show-material.mjs
    ├── pending-extraction.mjs
    ├── pending-review.mjs
    ├── extract-material.mjs
    ├── confirm-material.mjs
    ├── reject-material.mjs
    ├── enable-feynman.mjs
    └── disable-feynman.mjs
```

This is a design only.
Do not create the `src/` directory during Phase 6B.1.

## 5. Deterministic Core Commands

Portable Core commands are deterministic.

Examples:

```text
study-catch topic create
study-catch capture add
study-catch capture correct
study-catch tag propose
study-catch digest prepare
study-catch digest commit
study-catch material import
study-catch material extract
study-catch material confirm
study-catch privacy scan
study-catch doctor
```

## 6. Agent-Assisted Workflows

### Handwritten Photo

```text
Agent Adapter
→ receive image
→ save original attachment
→ perform OCR
→ call capture add
→ Core stores review_status: needs-review
```

### Digest

```text
Core digest prepare
→ eligible Capture bundle JSON
→ Agent generates Digest draft JSON
→ Core validates semantic boundary
→ Core digest commit
→ canonical Markdown Digest
```

### Tag Suggestions

```text
Core selects Capture
→ Agent suggests tags
→ Core stores pending TagProposal
→ user accepts or rejects
```

## 7. Atomic Write Policy

Every canonical Markdown write must:

1. validate target path
2. write to a temporary file
3. fsync when appropriate
4. rename atomically
5. rebuild generated indexes after success
6. emit a JSON report
7. fail without partial writes

## 8. Index Policy

Indexes are generated files.

Canonical files:

```text
topic.md
capture Markdown files
digest Markdown files
attachments
local config
```

Generated files:

```text
capture index
digest index
HTML
PDF
PNG
mind map
delivery payload
```

Generated files must never become the source of truth.

## Material Import Workflow

```text
Adapter
→ receive file or reference
→ Core validates topic and path
→ Core preserves original
→ Core writes MaterialRecord
→ Core emits JSON Report
→ optional extraction later
```

Import must not wait for extraction.

## Extractor Adapter Boundary

Extractor Adapters may:

```text
read preserved original
produce extracted Markdown
report extractor identity
report extraction status
```

Portable Core must:

```text
preserve original
record extraction status
record review status
block unreviewed extraction from verified use
```

## 9. Deferred Runtime Modules

Deferred:

* renderer
* mind map
* PDF export
* PNG export
* Feynman runtime
* scheduler
* delivery
* research search
* Wiki promotion
