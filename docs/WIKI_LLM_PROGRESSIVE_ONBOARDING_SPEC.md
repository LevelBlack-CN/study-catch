# Wiki LLM Progressive Onboarding Specification

## Reference Pattern

Karpathy LLM Wiki pattern:

```text
Raw Sources
→ immutable

Wiki
→ Agent-managed Markdown

Schema
→ defines conventions
```

## StudyCatch Four Layers

```text
Capture
→ raw fragment input

Material
→ raw learning source

Digest
→ stage-level organized summary

Wiki
→ long-term knowledge accumulation
```

Layer flow:

```text
Capture ──→ Digest ──→ Wiki
Material ──↗
```

Each layer has its own trust boundary.

## Promotion Gate

```text
Raw Capture
→ must not auto-promote to Wiki conclusion

Unreviewed OCR
→ must not enter trusted Digest
→ must not enter Wiki

Agent Suggestion
→ must be marked unverified

Approved Digest
+
Approved Material
→ only then Wiki Promotion is allowed
```

## Trust Levels

```text
Layer          Trust Level
─────────────────────────────
Capture        raw — not trusted
Material       stored — original preserved
Digest         reviewed — user-approved subset
Wiki           promoted — curated long-term knowledge
```

## Wiki Structure

```text
wiki/
├── SCHEMA.md       → conventions and rules
├── index.md        → wiki entry point
├── log.md          → promotion log (append-only)
├── concepts/       → concept articles
├── entities/       → entity articles
├── comparisons/    → comparison articles
└── queries/        → open questions
```

## Promotion Log

Each promotion records:

```text
promotion_id
source_digest_id
source_material_ids
promoted_at
promoted_by (user | agent-suggested)
wiki_path
status (draft | reviewed | promoted)
```

## Agent Role

```text
Agent may suggest Wiki edits.
Agent suggestions are marked unverified.
User must review before promotion.
Agent never writes to Wiki without user confirmation.
```

## Progressive Enablement

```text
Phase 0: no wiki (default)
Phase 1: wiki scaffold created, no content
Phase 2: user manually promotes approved digests
Phase 3: agent suggests promotions, user approves
Phase 4: cross-topic synthesis (future)
```

Wiki LLM is an optional module, not a v0.1 first-use barrier.

## Boundary

This specification does not implement:

```text
Wiki Runtime
Promotion CLI
Agent auto-write
Cross-topic auto-synthesis
```
