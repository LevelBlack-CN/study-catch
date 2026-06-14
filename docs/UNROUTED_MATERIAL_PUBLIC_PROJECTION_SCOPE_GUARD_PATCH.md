# Phase 6B.2E.4 — Unrouted Material Public Projection & Scope Guard Patch

## Purpose

Keep the internal `_unrouted` storage sentinel out of user-visible contracts.

Two same-root issues resolved:

```text
SC-6B2E3-001 → Public Report Shape
SC-6B2E3-002 → Scope Conflict Guard order
```

## Internal Scope

```text
"_unrouted"
→ internal storage sentinel only
→ never enters Public Report
```

## Public Report

```text
formal topic
→ topic_id = actual topic id
→ unrouted = false

unrouted scope
→ topic_id = null
→ unrouted = true
```

Frozen envelope:

```json
{
  "status": "MATERIALS_LISTED",
  "topic_id": "<actual-id-or-null>",
  "unrouted": <bool>,
  "count": <int>,
  "items": []
}
```

## Scope Guard

```text
caller passes topicId
+
caller passes unrouted = true
→ MATERIAL_LIST_SCOPE_CONFLICT
```

Conflict detection happens BEFORE internal normalization.

```text
topicId = "landscape-observation" + unrouted = true → MATERIAL_LIST_SCOPE_CONFLICT
topicId = "_unrouted"              + unrouted = true → MATERIAL_LIST_SCOPE_CONFLICT
topicId omitted                    + unrouted = true → succeeds (returns _unrouted scope)
```

## Files Touched

### Runtime

```text
src/material/material-runtime.mjs
  listMaterials wrapper:
    + callerPassedTopicId computed from RAW caller input
    + scope conflict check runs BEFORE _unrouted normalization
    + removed unreachable post-normalization conflict throw
    + positional listMaterials(dataRoot, '_unrouted') backward compat preserved
```

### Projection

```text
src/material/material-report-projection.mjs
  + projectMaterialsListedSummary(scope, items)
    - scope === '_unrouted' → { topic_id: null, unrouted: true, ... }
    - scope === <actual-id> → { topic_id: <actual-id>, unrouted: false, ... }
```

### CLI

```text
src/cli.mjs
  runMaterial list branch:
    + import projectMaterialsListedSummary
    + delegates envelope construction to projection helper
    - dropped inline report object literal
```

### Tests

```text
tests/business/material-intake.test.mjs
  ~ MATERIAL-CLI-004, MATERIAL-LIST-CONTRACT-011/012 expectations updated
    topic_id === '_unrouted' → topic_id === null && unrouted === true
  + MATERIAL-UNROUTED-PROJECTION-001..005  (public list envelope shape)
  + MATERIAL-UNROUTED-GUARD-001..005       (scope conflict order + positional compat)
  + MATERIAL-UNROUTED-PRIVACY-001..003     (no leak of paths, hashes, body, sentinel)
  + MATERIAL-UNROUTED-REGRESSION-001..003  (import fallback, order independence, capture regression)
  + new helper import: listPendingReview from src/capture/capture-runtime.mjs
```

## Behavior Matrix

| Caller input                                                         | Result                                              |
|----------------------------------------------------------------------|-----------------------------------------------------|
| `listMaterials({dataRoot, unrouted: true})`                          | returns `{topic_id: '_unrouted', items: [...]}`     |
| `listMaterials({dataRoot, topicId: '<id>', unrouted: true})`         | throws `MATERIAL_LIST_SCOPE_CONFLICT`               |
| `listMaterials({dataRoot, topicId: '_unrouted', unrouted: true})`    | throws `MATERIAL_LIST_SCOPE_CONFLICT`               |
| `listMaterials({dataRoot, topicId: '<id>'})`                         | returns `{topic_id: '<id>', items: [...]}`          |
| `listMaterials(dataRoot, '_unrouted')`                               | returns `items[]` (positional backward compat)      |
| CLI `material list --unrouted`                                       | public: `{topic_id: null, unrouted: true, ...}`     |
| CLI `material list --topic-id <id>`                                  | public: `{topic_id: '<id>', unrouted: false, ...}`  |
| CLI `material list --topic-id <id> --unrouted`                       | error: `MATERIAL_LIST_SCOPE_CONFLICT`               |

## Boundary

This patch does NOT change:

* Material Import fallback (still save-first to `_unrouted/`)
* MaterialRecord structure
* Storage paths (`topics/<id>/materials/`, `_unrouted/materials/`)
* SHA-256 integrity logic
* Native extraction (Markdown / TXT)
* Deferred extraction (PDF / Image)
* Capture Review Runtime (`src/capture/*` untouched)
* Pending Review contract
* Tags
* Digest
* Scheduler
* Adapters
* `parse-cli.mjs` (Boolean flag logic frozen from Phase 6B.2E.2)
* `package.json` dependencies (still `yaml@2.9.0` only)

## Test Counts

```text
bootstrap_test_case_count = 19
foundation_test_case_count = 83
business_test_case_count = 311
material_test_case_count = 102  (was 86 → +16 new)
total_test_case_count = 515
total_test_fail_count = 0
```

## Stability

```text
test:material × 3  → all pass
npm test × 2       → all pass
```

## Status

```text
Phase 6B.2E.4 → COMPLETE

Next:
Phase 6B.2E.5
→ Final Focused Independent Re-Audit
```
