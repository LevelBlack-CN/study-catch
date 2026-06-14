# Review Loop Runtime

> Phase 6C — Tags, Digest & Scheduled Review Core Runtime
>
> Minimal closed loop from fragment capture → stage归纳 (Digest) → scheduled review.

## Goals

```text
1. Tag records with type-driven initial status
2. Digest Source Packet for eligible text body aggregation
3. Digest create / revise / approve / render
4. Review schedule add / list / due / complete
5. Closed-loop regression guard for frozen runtimes
6. Headless, deterministic, local-first, model-agnostic
```

## Architecture Principle

```text
Portable Core does NOT call LLM
Portable Core does NOT install timers (cron / launchd)
Portable Core does NOT send messages (WeChat / Feishu / WorkBuddy)
Portable Core only reads / writes / projects local Markdown + YAML
```

Agents, Adapters and external schedulers consume Core JSON contracts.

## Object Model

### TagRecord

```yaml
object_type: tag
schema_version: 1
tag_id: tag-20260613T090000-abc
topic_id: spatial-rhythm
label: perception
tag_type: user              # user | agent-suggested | system | relationship
status: confirmed           # pending | confirmed | rejected
visibility: local           # private | local | shareable
target_refs:                # optional list of "<type>:<id>"
  - capture:cap-20260613T090000-abc
created_at: 2026-06-13T09:00:00.000Z
updated_at: 2026-06-13T09:00:00.000Z
```

Type-driven initial status:

```text
user / system           → confirmed
agent-suggested / relationship → pending
```

Storage:

```text
topics/<topic-id>/tags/<tag_id>.md
```

### DigestSourcePacketRecord

```yaml
object_type: digest-source-packet
schema_version: 1
packet_id: pkt-20260613T090000-abc
topic_id: spatial-rhythm
eligible_capture_ids:    # text/voice confirmed or corrected; handwritten confirmed or corrected
  - cap-20260613T090000-abc
eligible_material_ids:   # markdown/txt materials with extracted text
  - mat-20260613T090000-def
blocked_capture_ids:     # rejected captures
  - cap-20260613T090000-bad
pending_material_ids:    # PDF/image materials not yet extracted
  - mat-20260613T090000-ghi
effective_capture_texts: # map capture_id → effective text body
effective_material_texts:
created_at: 2026-06-13T09:00:00.000Z
```

Storage:

```text
reports/digest-source-packets/<packet_id>.md
```

### DigestRecord

```yaml
object_type: digest
schema_version: 1
digest_id: dig-20260613T090000-abc
topic_id: spatial-rhythm
packet_id: pkt-20260613T090000-abc
profile: quick-review     # quick-review | topic-summary | shareable-review
status: draft             # draft | approved | rejected
source_capture_ids: []
source_material_ids: []
tags: []                  # must be confirmed Tag IDs
sections:
  observations: []
  hypotheses: []
  questions: []
  agent_suggestions: []   # entries: { source, text }
  next_actions: []
  private_notes: []
revision_history: []      # append-only entries with at + summary
created_at: 2026-06-13T09:00:00.000Z
updated_at: 2026-06-13T09:00:00.000Z
```

Storage:

```text
topics/<topic-id>/digests/<digest_id>.md
```

Section keys:

```text
observations
hypotheses
questions
agent_suggestions
next_actions
private_notes
```

Shareable render excludes `private_notes`.

### Render profile & privacy semantics (Phase 6C.1A)

```text
digest render (default)          → privacy-safe, EXCLUDES private_notes
digest render --shareable        → privacy-safe, EXCLUDES private_notes, profile=shareable-review
digest render --profile quick-review  → explicit local opt-in, INCLUDES private_notes
digest render --profile topic-summary → explicit local opt-in, INCLUDES private_notes
digest render --profile shareable-review → privacy-safe, EXCLUDES private_notes
digest render --unknown-flag     → fail closed, DIGEST_RENDER_UNKNOWN_FLAG
```

Internal `DigestRecord` always preserves `sections.private_notes` on disk. Privacy is enforced at the public projection / render layer, never at the storage layer.

### ReviewScheduleRecord

```yaml
object_type: review-schedule
schema_version: 1
schedule_id: sch-20260613T090000-abc
topic_id: spatial-rhythm
cadence: daily            # daily | weekly
next_due_at: 2026-06-14T09:00:00.000Z
digest_profile: quick-review
enabled: true
last_completed_at: null
created_at: 2026-06-13T09:00:00.000Z
updated_at: 2026-06-13T09:00:00.000Z
```

Storage:

```text
state/review-schedules/<schedule_id>.md
```

Advance rule:

```text
daily  → next_due_at + 1 day (UTC)
weekly → next_due_at + 7 days (UTC)
```

## Commands

### Tag

```text
tag add      --label <text> [--tag-type user|agent-suggested|system|relationship] [--topic-id <id>] [--target-refs <list>]
  → user / system           → status=confirmed
  → agent-suggested         → status=pending
  → relationship            → status=pending
tag propose  --label <text> [--topic-id <id>]                       (alias for add --tag-type agent-suggested)
tag confirm  --tag-id <id>
tag reject   --tag-id <id>
tag list     [--topic-id <id>]
```

### Digest

```text
digest prepare --topic-id <id>                                     → writes Source Packet
digest create  --input <json>                                       (packet_id, profile, sections, source_*, tags)
  → default public report EXCLUDES sections.private_notes
digest revise  --digest-id <id> --input <json>                      (append-only revision_history)
  → default public report EXCLUDES sections.private_notes
digest approve --digest-id <id>
  → default public report EXCLUDES sections.private_notes
digest list    [--topic-id <id>]
digest get     --digest-id <id> [--content]
  → without --content: counts only
  → with    --content: explicit local opt-in (includes private_notes)
digest render  --digest-id <id> [--shareable] [--profile quick-review|topic-summary|shareable-review]
  → default:               privacy-safe (EXCLUDES private_notes)
  → --shareable:           privacy-safe (EXCLUDES private_notes), profile forced to shareable-review
  → --profile quick-review|topic-summary: explicit local opt-in (INCLUDES private_notes)
  → unknown flags:         fail closed with DIGEST_RENDER_UNKNOWN_FLAG
```

### Schedule

```text
schedule add      --cadence daily|weekly [--topic-id <id>] [--profile <p>] [--next-due-at <iso>] [--enabled true|false]
schedule list     [--topic-id <id>]
schedule due      [--at <iso>]
schedule complete --schedule-id <id>                                (advances next_due_at by cadence)
```

## Eligibility Rules

### Capture eligibility for Digest

```text
input_type=text              → eligible unless review_status=rejected
input_type=voice             → eligible unless rejected
input_type=handwritten-photo → eligible only when review_status in {confirmed, corrected}
review_status=rejected       → blocked
review_status=pending        → blocked (handwritten)
```

### Material eligibility for Digest

```text
material_type=markdown → eligible when extraction_status=extracted
material_type=txt      → eligible when extraction_status=extracted
material_type=pdf      → pending (not yet eligible)
material_type=image    → pending (not yet eligible)
```

### Digest create guards

```text
DIGEST_PACKET_REQUIRED             — packet_id missing
DIGEST_SOURCE_CAPTURE_NOT_ELIGIBLE — source_capture_id not in packet.eligible_capture_ids
DIGEST_SOURCE_MATERIAL_NOT_ELIGIBLE— source_material_id not in packet.eligible_material_ids
DIGEST_TAG_NOT_CONFIRMED           — referenced tag status != confirmed
DIGEST_AGENT_SUGGESTION_LABEL_REQUIRED — agent_suggestion entry missing text
```

## Public Report Projection

All CLI outputs go through whitelist-based projections:

```text
projectTag                — single tag safe envelope
projectTagListed          — { status, topic_id, count, items[] }
projectTagTransition      — confirm / reject

projectDigestPacket       — counts only (no source body text)
projectDigestsListed      — { status, topic_id, count, items[] }
projectDigestSummary      — full digest fields
projectDigestRendered     — markdown + profile + status_field

projectSchedule           — single schedule safe envelope
projectSchedulesListed    — { status, count, items[] }
projectSchedulesDue       — { status, at, count, items[] }
projectScheduleCompleted  — { status, schedule_id, topic_id, last_completed_at, next_due_at }
```

## Closed-Loop Regression Contract

```text
REVIEW-LOOP-REGRESSION-001 — capture list/pending-review projections unchanged
REVIEW-LOOP-REGRESSION-002 — material list unrouted envelope unchanged
REVIEW-LOOP-REGRESSION-003 — handwritten import preserves original bytes
REVIEW-LOOP-REGRESSION-004 — yaml is the only direct dependency
REVIEW-LOOP-REGRESSION-005 — source modules do not reference learning-loop private runtime
```

## Boundary

```text
✓ TagRecord add / confirm / reject / list
✓ DigestSourcePacket prepare
✓ DigestRecord create / revise / approve / list / get / render
✓ ReviewSchedule add / list / due / complete
✓ Public Report projection
✓ CLI dispatch
✓ Workspace init creates required directories

✗ Real LLM calls
✗ Research Search
✗ Wiki Promotion Runtime
✗ System Cron / launchd installation
✗ WeChat / Feishu / WorkBuddy Delivery Adapters
✗ Mind Map
✗ PDF / PNG export
✗ Feynman Runtime
✗ Setup Wizard
✗ SKILL.md
✗ Installer
✗ UI
✗ Studio
✗ Relay
✗ Cloud Sync
```

## Test Coverage

```text
tests/business/review-loop.test.mjs
  TAG-BODY-001..005        — tag body validators
  TAG-001..015             — add / list / confirm / reject / projection
  DIGEST-PREPARE-001..015  — capture eligibility / material eligibility / packet safety
  DIGEST-001..025          — create / revise / approve / list / get / render
  SCHEDULE-001..020        — add / list / due / complete / body / projection
  REVIEW-LOOP-REGRESSION-001..005
  CLI-TAG-001..002
  CLI-SCHEDULE-001..002
  CLI-DIGEST-001
  ≥ 80 tests
```

## Dependency Boundary

```text
yaml@2.9.0 only
node:test and node:assert/strict for testing
No npm install / npm ci / npm update / npm audit / npm fund / npm view / npm search / npx
No new runtime dependency
```

## Privacy Boundary

```text
All dynamic tests use /tmp synthetic data only
No read of private learning-loop/ workspace
No mutation of private learning-loop/ workspace
All public output is whitelist-projected
```

## Next

```text
Phase 6C.2
→ Real LLM calls (optional, behind adapter)
→ Mind Map render
→ PDF / PNG export
→ Feynman Runtime
→ Setup Wizard
→ SKILL.md
→ Delivery Adapters (WeChat / Feishu / WorkBuddy)
→ Cron / launchd installation (optional)
```
