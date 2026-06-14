# StudyCatch Architecture

## 1. Product Boundary

StudyCatch is a local-first interactive learning system that helps users collect, organize, review and export learning fragments across desktop and mobile.

v0.1 boundary (frozen Phase 6B.2E.0):

```text
Headless-first
Local-first
Existing Surfaces First
No Standalone UI
No Cloud Service
No Account System
No Payment
No SaaS Deployment
```

It does not provide:

- Automated research search
- Automated wiki promotion
- Project management
- Business judgment
- Content publishing

## 2. Portable Core

The Portable Core is the Agent-neutral runtime layer. It provides:

- Topic registry and routing
- Capture append and validation
- Digest generation with semantic boundaries
- Tag management
- Export pipeline
- Feynman session orchestration
- Review scheduling

The Portable Core is independent of Claude Code, Codex, OpenClaw and WorkBuddy.

## 3. Agent Adapters

Agent Adapters translate natural language intents into Portable Core operations.

Each adapter is responsible for:

- Receiving user input in its native format
- Mapping to Portable Core API
- Returning results in the adapter's native format

Agent Adapters are optional and may be combined.

## 4. Channel Adapters

Channel Adapters handle input collection and result delivery.

Examples:

- Desktop file import
- Mobile text capture
- Voice transcript
- Handwritten photo OCR
- Scheduled notification
- Bot delivery

Channel Adapters may be paired with any Agent Adapter.

## 5. User Configuration

Users configure StudyCatch through a local YAML file.

This file is never committed to the public repository.

The configuration covers:

- Workspace paths
- Adapter selection
- Capture policies
- Topic folder rules
- Tag definitions
- Digest profiles
- Export formats
- Feynman defaults
- Review schedules
- Delivery options

## 6. Private Runtime Data

Private runtime data includes:

- Real learning topics
- Raw captures
- Digests
- Attachments
- Handwritten photos
- Exports
- Local config

Private runtime data must always live outside the OSS repository.

## 7. Canonical Markdown

All learning content is stored as Markdown files.

Markdown is the single source of truth.

All exports derive from the canonical Markdown.

## 8. Material Layer

StudyCatch separates:

```text
Capture
Material
```

Material import is save-first.

```text
save original
→ create MaterialRecord
→ extract later
→ review when required
→ use in Digest or Feynman scope
```

Extractor Adapters remain optional.

## 9. Export Pipeline

```text
Canonical Markdown
→ HTML Renderer
→ Interactive Mind Map
→ MD / PDF / PNG Export
```

Each export format reads from the same Markdown source.

## 9. Feynman Ladder

Feynman mode allows users to test their understanding using their own captured materials.

Boundaries:

- Only uses user's existing materials
- Internet search is disabled by default
- Scope controlled by Topic and Scope settings
- Difficulty controlled by L0–L6 levels
- Cross-topic linkage requires user confirmation

## 11. Scheduler and Delivery

The scheduler generates:

- Daily digest summaries
- Weekly topic reviews
- Pending OCR reminders
- Feynman review sessions

Delivery options:

- Local files only
- Local notification
- WorkBuddy Bot push
- Future adapter channels

## 12. Deferred Capabilities

The following are intentionally deferred:

- Automated Research Search
- Automated Wiki Promotion
- Windows validation
- Linux validation

## 13. macOS-First Boundary

The current implementation targets macOS.

The architecture avoids unnecessary macOS lock-in, but cross-platform validation is deferred.

## 14. Capture Review Runtime (Frozen)

Phase 6B.2D.4B is CLOSED.

Frozen capabilities:

```text
Topic, Active Topic
Text / Voice / Handwritten-photo Capture
Canonical Attachment Storage
SHA-256 Preservation
needs-review, latest_handwritten
confirm / correct / reject
correction_history (legacy corrections compatible)
Pending Review Active Topic Default
Safe Public Reports
```

This runtime must not be modified by later phases.

## 15. v0.1 Fast Path

See `docs/V01_FAST_PATH_ROADMAP.md`.

```text
Phase 6B.2E   → Material Intake Runtime
Phase 6C      → Tags + Digest + Scheduled Review
Phase 6D      → Mind Map + Export + Feynman
Phase 6E      → Setup Wizard + SKILL.md + Installer + Adapters
Phase 6F      → License Gate + Release Audit → v0.1
```

## 16. Future Commercial Interfaces

See `docs/FUTURE_COMMERCIAL_INTERFACE_RESERVATION.md`.

```text
StudyCatch Core   → open-source headless runtime
StudyCatch Studio → future optional UI (not implemented)
StudyCatch Relay  → future optional sync service (not implemented)
```

v0.1 user experience must not be complicated by commercial reservations.
