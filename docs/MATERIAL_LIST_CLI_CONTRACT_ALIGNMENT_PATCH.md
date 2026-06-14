# Phase 6B.2E.2 — Material List CLI Contract Alignment Patch

## 1. Scope

Aligns `material list` CLI behavior with the canonical object-wrapper API used by `capture pending-review`. Three audit issues resolved:

```text
SC-6B2E1-001 — material list must default to Active Topic when --topic-id omitted
SC-6B2E1-002 — --unrouted must be a true order-independent boolean flag
SC-6B2E1-003 — existing tests masked bug by appending --config after --unrouted
```

## 2. Frozen Behavior After Patch

```text
study-catch material list
  → defaults to Active Topic
  → ACTIVE_TOPIC_NOT_SET if no active topic and no --unrouted

study-catch material list --topic-id <id>
  → explicit topic overrides Active Topic

study-catch material list --unrouted
  → returns _unrouted/ materials
  → order-independent boolean flag (--unrouted before or after --config)

study-catch material list --topic-id <id> --unrouted
  → MATERIAL_LIST_SCOPE_CONFLICT

study-catch material list --topic-id _unrouted
  → legacy positional form, still resolves to _unrouted scope
```

## 3. Imports vs List — Different Unrouted Semantics

```text
material import without topic_id + no active topic
  → falls back to _unrouted (preserve user data, never fail closed on intake)

material list without topic_id + no active topic + no --unrouted
  → ACTIVE_TOPIC_NOT_SET (user must declare scope, no implicit browsing)
```

Reasoning: import is a write — losing data is unacceptable. list is a read — implicit scope browsing leaks across topics, so it fails closed.

## 4. Files Touched

### Runtime

```text
src/lib/parse-cli.mjs
  + MATERIAL_BOOLEAN_FLAGS = ['--unrouted']
  + parseExtraFlags(argv, knownFlags, booleanFlags = [])
    → presence-only boolean, no token consumption

src/material/material-runtime.mjs
  ~ listMaterials rewritten as polymorphic:
    - object-wrapper ({dataRoot, workspacePaths, topicId, unrouted})
      → returns {topic_id, items}
    - positional (dataRoot, topicId, opts)
      → returns items[] (backward compat)
  + topic resolution: unrouted > explicit topic_id > active topic > ACTIVE_TOPIC_NOT_SET
  + MATERIAL_LIST_SCOPE_CONFLICT for unrouted + topic_id combo
  + wrapper path normalizes topicId='_unrouted' to unrouted=true (symmetry with positional)

src/cli.mjs
  ~ runMaterial list branch:
    - drops CLI-level MATERIAL_TOPIC_CONFLICT throw (runtime handles)
    - drops CLI-level MATERIAL_TOPIC_ID_REQUIRED throw (runtime handles via ACTIVE_TOPIC_NOT_SET)
    - calls listMaterials({dataRoot, workspacePaths, topicId, unrouted})
    - uses returned {topic_id, items} directly in report
```

### Tests

```text
tests/business/material-intake.test.mjs
  ~ MATERIAL-CLI-006: expectation updated
    MATERIAL_TOPIC_ID_REQUIRED → ACTIVE_TOPIC_NOT_SET (with clearActiveTopic)
  + MATERIAL-LIST-CONTRACT-001..006: wrapper contract
    001  defaults to active topic, returns {topic_id, items}
    002  explicit topic_id overrides active topic
    003  unrouted=true returns _unrouted scope
    004  no active + no flags → ACTIVE_TOPIC_NOT_SET
    005  unrouted + explicit topic_id → MATERIAL_LIST_SCOPE_CONFLICT
    006  unknown topic_id → TOPIC_NOT_FOUND (getTopic propagation)
  + MATERIAL-LIST-CONTRACT-007..008: positional backward compat
    007  positional returns array
    008  positional '_unrouted' returns array
  + MATERIAL-LIST-CONTRACT-009..014: CLI scope resolution paths
    009  CLI defaults to active topic
    010  CLI --topic-id overrides active
    011  CLI --unrouted before --config (boolean flag proof)
    012  CLI --unrouted after --config (order independence)
    013  CLI --topic-id + --unrouted → MATERIAL_LIST_SCOPE_CONFLICT
    014  CLI no active + no flags → ACTIVE_TOPIC_NOT_SET
  + MATERIAL-LIST-CONTRACT-015..016: import fallback semantics preserved
    015  runtime import falls back to _unrouted (different from list)
    016  CLI import without topic-id + no active → routed=false (_unrouted)
  + MATERIAL-LIST-CONTRACT-017: privacy regression
    CLI list output contains no sha256, original_ref, absolute paths
```

### Smoke Test

```text
/tmp/sc-smoke-6b2e2/smoke.sh
  25-step /tmp/ synthetic workspace exercise
  → 43 checks all pass
  → covers init, topic create/switch, imports, all list paths,
    conflict, error paths, privacy leak scan, help text, get paths
```

## 5. Test Counts

```text
bootstrap_test_case_count = 19
foundation_test_case_count = 83
business_test_case_count = 311
material_test_case_count = 86  (was 68 → +18 = 17 new + 1 repurposed)
total_test_case_count = 499
total_test_fail_count = 0
```

## 6. Stability

```text
test:material × 3  → all pass
npm test × 2       → all pass
smoke × 3          → all 43 checks pass
```

## 7. Public Report Contract — Unchanged

```text
{
  "ok": true,
  "command": "material",
  "status": "MATERIALS_LISTED",
  "data": {
    "status": "MATERIALS_LISTED",
    "topic_id": "<resolved-scope>",
    "count": <int>,
    "items": [projectMaterialListReport(item), ...]
  }
}
```

`topic_id` is now sourced from runtime resolution, not CLI argument. The CLI no longer throws MATERIAL_TOPIC_CONFLICT or MATERIAL_TOPIC_ID_REQUIRED — runtime owns topic resolution as the single source of truth.

## 8. Boundary

```text
Did NOT modify:
  - src/capture/*
  - Capture Review Runtime
  - latest_handwritten selector
  - correction_history append-only contract
  - Pending Review public contract
  - Material Import storage layout
  - MaterialRecord structure
  - SHA-256 integrity logic
  - original_ref save directory
  - extraction logic (native/deferred)
  - package.json dependencies
  - package-lock.json
```

## 9. Audit Issue Disposition

```text
SC-6B2E1-001 → RESOLVED. listMaterials wrapper reads Active Topic.
               CLI delegates via object-wrapper.
               ACTIVE_TOPIC_NOT_SET when no resolvable scope.

SC-6B2E1-002 → RESOLVED. --unrouted is presence-only boolean via
               MATERIAL_BOOLEAN_FLAGS allowlist. Order-independent.

SC-6B2E1-003 → RESOLVED. New CLI tests MATERIAL-LIST-CONTRACT-011/012
               exercise --unrouted both before and after --config.
               Legacy MATERIAL-CLI-004 (which masked the bug) still
               passes via the corrected flag parsing.
```
