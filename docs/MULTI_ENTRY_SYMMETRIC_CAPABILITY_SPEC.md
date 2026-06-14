# Multi-Entry Symmetric Capability Specification

## Principle

All connected channels are capability peers.

```text
WeChat
Feishu
WorkBuddy
Claude Code
Codex
OpenClaw
Desktop CLI

→ each channel declares its own capabilities
→ all channels may support: capture, import, review, edit, correct, feynman, scheduled delivery
```

Forbidden:

```text
hardcoding "WeChat can only capture"
hardcoding "Feishu can only review"
hardcoding "Desktop can only organize"
```

Channel differences are capability declarations, not fixed role assignments.

## Channel Capability Matrix

```yaml
channel_id: example-channel

capabilities:
  capture_text: true                  # required baseline
  capture_voice_transcript: optional
  capture_handwritten_photo: optional
  import_file: optional
  review_digest: optional
  correct_capture: optional
  edit_digest: optional
  feynman_interaction: optional
  scheduled_delivery: optional
  rich_document_projection: optional
```

Capability values:

```text
true      → channel supports this capability
optional  → channel may support this capability
false     → channel does not support this capability
```

## Channel Event Contract

Future event envelope (contract only, not implemented):

```yaml
event_id: evt-...
event_type: capture-created | material-imported | digest-generated | review-completed
channel_id: example-channel
topic_id: example-topic
created_at: 2026-06-13T10:00:00Z
payload_ref: topics/example-topic/captures/2026/06/cap-...md
```

Event types:

```text
capture-created
capture-reviewed
material-imported
material-extracted
digest-generated
digest-revised
wiki-promoted
feynman-session-completed
scheduled-delivery-sent
```

## Capability Discovery

```text
channel registers its capability matrix at startup
runtime queries capability matrix before routing
user sees a unified experience regardless of channel
```

## Local Markdown Workspace

```text
The Local Markdown Workspace remains the single source of truth.

All channels read from and write to the same workspace.
Channel-specific state is projection only.
No channel owns data exclusively.
```

## Symmetric Operations

Each channel may support any subset of:

```text
capture text
capture voice transcript
capture handwritten photo
import file
list captures
list pending review
confirm capture
correct capture
reject capture
list digests
review digest
edit digest
start feynman session
answer feynman question
receive scheduled delivery
```

## Boundary

This specification defines contracts only.

It does not implement:

```text
Channel Event Runtime
Adapter implementations
WeChat Adapter
Feishu Adapter
WorkBuddy Adapter
Claude Code Adapter
Codex Adapter
OpenClaw Adapter
```
