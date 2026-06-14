# Feynman Interaction + Export Runtime (Phase 6D.1)

## 1. Scope

Phase 6D.1 ships the headless runtime for Feynman interactions and the shareable Markdown / Markmap export surface. No LLM call, no UI, no rendering library beyond `yaml@2.9.0`.

## 2. Feynman Module

```text
src/feynman/
├── feynman-body.mjs            # validators, state machine, feedback helpers
├── feynman-runtime.mjs         # start / answer / feedback / complete / list / get
└── feynman-report-projection.mjs  # list / summary / detail projections
```

### 2.1 Storage layout

```text
topics/<topic-id>/feynman/<interaction_id>.md
state/feynman-interactions/   # reserved (created by init, not yet populated)
```

Each record carries the canonical `FeynmanInteractionRecord` schema (see `docs/OBJECT_MODEL.md` §8G). The revision_history is append-only; status transitions mutate the file in place.

### 2.2 State machine

```text
draft → answered → feedback → completed
abandoned (terminal, reserved)
```

`assertCanTransition` enforces forward-only transitions. Skipping a step (e.g. `draft → feedback`) raises `FEYNMAN_INVALID_TRANSITION`. Terminal statuses (`completed`, `abandoned`) reject all outgoing transitions.

### 2.3 Agent feedback contract

```text
{
  source: 'agent-suggested' | <caller-provided>,
  text:   <non-empty string>,
  verified: false   # hardcoded in v0.1
}
```

`buildAgentFeedback` forces `verified=false` regardless of caller input. The Core never promotes a feedback to trusted — that requires an external verification step that does not exist yet.

### 2.4 Privacy layers

| Projection | Body fields | Booleans / counts |
| --- | --- | --- |
| `projectInteractionListedItem` | none | `interaction_id`, `topic_id`, `interaction_type`, `status`, `has_digest`, `created_at`, `updated_at` |
| `projectInteractionSummary` | none | adds `has_learner_response`, `has_agent_feedback`, `has_user_correction`, `feedback_verified`, `revision_count` |
| `projectInteractionDetail` | all (opt-in via `--content`) | full record |

CLI JSON reports default to summary; `feynman get --content` opts into detail.

## 3. Export Module

```text
src/export/
├── export-body.mjs               # validators, path resolution, markmap-include-private guard
├── markdown-export.mjs           # topic / digest / feynman markdown exports
├── markmap-export.mjs            # zero-dependency heading-only Markmap-compatible output
└── export-report-projection.mjs  # export envelope
```

### 3.1 Output layout

```text
topics/<topic-id>/exports/topic-<id>.md
topics/<topic-id>/exports/digest-<id>.md
topics/<topic-id>/exports/feynman-<id>.md
topics/<topic-id>/exports/<scope>-<id>-markmap.md
reports/exports/                 # fallback for ad-hoc --out paths
```

`assertNoExistingFile` blocks second writes to the same path (no overwrite in v0.1).

### 3.2 Path safety

`resolveExportOutPath` rejects:

- absolute paths (`/etc/passwd`) → `EXPORT_PATH_NOT_RELATIVE`
- home-relative paths (`~/foo`) → `EXPORT_PATH_NOT_RELATIVE`
- any `..` segment → `EXPORT_PATH_OUTSIDE_DATA_ROOT`
- resolved paths that escape `dataRoot` → `EXPORT_PATH_OUTSIDE_DATA_ROOT`

### 3.3 Markmap output

Zero-dependency. Emits standard Markdown:

```text
# <topic title or id>

## Captures (N)

## Materials (N)

## Tags (N)

## Digests (N)

## Feynman Interactions (N)
```

Digest and feynman markmaps mirror their own section lists (observations, hypotheses, questions, next_actions for digests; metadata + status trail for feynman). No frontmatter, no private notes, no learner/feedback bodies.

`assertMarkmapIncludePrivateAllowed` refuses `--include-private` for markmap output with `MARKMAP_INCLUDE_PRIVATE_FORBIDDEN` — a privacy firebreak that prevents accidental exposure via the shareable surface.

### 3.4 Deferred formats

```text
pdf  → EXPORT_FORMAT_INVALID (deferred=true)
png  → EXPORT_FORMAT_INVALID (deferred=true)
html → EXPORT_FORMAT_INVALID (deferred=true)
docx → EXPORT_FORMAT_INVALID (deferred=true)
```

The Core never silently downgrades or skips a render request. The error message points users to working alternatives (`--format markdown` or `--format markmap`).

## 4. CLI wiring

`feynman` and `export` moved from `RESERVED_NOT_IMPLEMENTED_COMMANDS` to `IMPLEMENTED_COMMANDS` in `src/lib/constants.mjs`. The parser adds per-subcommand unknown-flag whitelists that fail closed:

```text
feynman start --bogus   → FEYNMAN_START_UNKNOWN_FLAG
feynman get --bogus     → FEYNMAN_GET_UNKNOWN_FLAG
export topic --bogus    → EXPORT_TOPIC_UNKNOWN_FLAG
export markmap --bogus  → EXPORT_MARKMAP_UNKNOWN_FLAG
```

Workspace init now creates `reports/exports/` and `state/feynman-interactions/` alongside the existing review-schedules and digest-source-packets directories.

## 5. Boundary constraints

```text
frozen dirs   → src/capture/, src/material/, src/tag/, src/digest/, src/schedule/
                (digest is imported only via renderDigestForOutput)
allowed wiring → src/cli.mjs, src/lib/parse-cli.mjs, src/lib/constants.mjs,
                src/workspace/init-workspace.mjs
dependency    → yaml@2.9.0 (no installs, no updates)
```

## 6. Validation summary

```text
130 FEYNMAN-* / EXPORT-* / PRIVACY-* / CLI-* / REGRESSION-* tests
749 total tests across the runtime
all pass with no skipped / no flaky
```

## 7. Stop conditions

- no SKILL.md / Installer / Adapter / UI work in this phase
- no LLM API / RAG / vector DB / MCP integration
- no Phase 6E work
- independent milestone audit must pass before Phase 6E
