# Phase 6B.2C — Core Foundation

## Implemented

- safe YAML object parser
- duplicate YAML key rejection
- YAML alias rejection
- deterministic deep key sorting
- workspace-root directory contract
- workspace path normalization
- traversal protection
- symlink escape protection
- storage mode defaults and validation
- OSS / runtime data-root overlap protection
- Markdown + YAML Frontmatter parser
- deterministic Markdown serializer
- Atomic UTF-8 Writer
- generic Canonical Markdown reader
- generic Canonical Markdown writer
- JSON Report writer
- Bootstrap and Foundation Tests

## Workspace Root

```text
topics
_unrouted
attachments
exports
reports
```

## Topic-Level Directories

Implemented in Phase 6B.2D:

```text
captures
attachments
```

Deferred:

```text
materials
tags
indexes
digests
topic-level exports
```

## Read-Only Boundary

```text
loadConfig()
→ read-only

Doctor without --out
→ read-only

Doctor with --out
→ only writes the requested Report
```

## Not Implemented

- Material Runtime
- Tags
- Digest
- Renderer
- Mind Map
- Feynman Runtime
- Scheduler
- Delivery
- Agent Adapters
- SKILL.md
