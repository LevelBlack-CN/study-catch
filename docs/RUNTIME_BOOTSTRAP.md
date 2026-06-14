# Phase 6B.2B — Runtime Bootstrap

## Implemented

- Node.js ESM CLI entrypoint
- CLI help
- CLI version
- Doctor command
- Config resolution
- YAML parsing
- bootstrap-level config validation
- data-root boundary guard
- JSON Report
- optional JSON Report output inside private data root
- Bootstrap test suite

## Not Implemented

- Topic
- Capture
- Capture Review
- Correction
- Tags
- Material
- PDF Intake
- Digest
- Indexes
- Markdown frontmatter parser
- Canonical Markdown writer
- Renderer
- Mind Map
- Export
- Feynman runtime
- Scheduler
- Delivery
- Adapters
- SKILL.md
- Installers
- Hooks

## Doctor

```text
node src/cli.mjs doctor --config <path>
```

Doctor is read-only except for an optional JSON Report written inside the configured private data root.

Doctor does not create workspace directories. Directory creation belongs to an explicit future initialization command.

## Safety

```text
private data root
→ must exist
→ must be writable
→ must remain outside OSS root

report --out
→ must remain inside private data root
```
