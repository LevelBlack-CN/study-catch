# Core Foundation Tests

These tests validate:

- safe YAML parsing
- deterministic YAML serialization
- canonical API exports
- workspace-root directory contract
- workspace config normalization
- traversal protection
- symlink escape protection
- read-only Config Loader
- read-only Doctor without `--out`
- constrained Doctor Report output
- Markdown Frontmatter parsing
- deterministic Markdown serialization
- Canonical Markdown read / write
- Atomic Write
- JSON Report regression

These tests do not validate:

- Topic Runtime
- Capture Runtime
- Material Runtime
- Tags
- Digest
- Renderer
- Mind Map
- Feynman Runtime
- Scheduler
- Delivery
- Agent Adapters

All test data is synthetic.

Temporary runtime data must remain outside the OSS repository.
