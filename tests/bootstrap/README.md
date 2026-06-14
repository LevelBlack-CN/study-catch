# Runtime Bootstrap Tests

These tests validate only:

- CLI help
- CLI version
- Doctor
- Config resolution
- YAML parsing
- bootstrap-level config validation
- data-root boundary protection
- JSON report output
- fail-closed unimplemented commands
- fail-closed unknown commands

These tests do not validate:

- Topic
- Capture
- Material
- Tags
- Digest
- Renderer
- Feynman
- Scheduler
- Delivery
- Agent adapters

All test data is synthetic.

Temporary runtime data must be created outside the OSS repository and removed after tests.
