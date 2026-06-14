# Fixture Plan

## 1. Fixture Principles

Fixtures must be synthetic.

Fixtures must never contain:

- private learning topics
- real captures
- real digests
- real attachment paths
- real usernames
- private project names
- private HTML plans

## 2. Planned Fixture Tree

```text
fixtures/
├── config/
├── topics/
├── captures/
├── corrections/
├── tags/
├── digests/
├── materials/
├── privacy/
└── integration/
```

Do not create the fixture tree during Phase 6B.1.

## 3. Positive Fixtures

Plan at least:

```text
POS-CONFIG-001  valid local config
POS-TOPIC-001   create topic
POS-TOPIC-002   switch active topic
POS-CAPTURE-001 text Capture
POS-CAPTURE-002 voice transcript Capture
POS-CAPTURE-003 handwritten-photo needs-review Capture
POS-CORRECTION-001 correct handwritten Capture
POS-TAG-001     user tag immediately confirmed
POS-TAG-002     Agent tag proposal pending
POS-DIGEST-001  daily Digest includes eligible text Capture
POS-DIGEST-002  daily Digest blocks handwritten needs-review Capture
POS-PRIVACY-001 shareable output excludes private exploration
POS-INTEGRATION-001 topic create → text Capture → Digest prepare → Digest commit
POS-MATERIAL-001  PDF import preserves original and records extraction_status: pending
POS-MATERIAL-002  TXT exact import uses extraction_status: not-required
POS-MATERIAL-003  Markdown exact import is eligible after exact import
POS-MATERIAL-004  scanned PDF import stores original and waits for OCR
POS-MATERIAL-005  confirmed extracted Material becomes Digest-eligible
POS-MATERIAL-006  confirmed Material becomes Feynman-scope eligible
```

## 4. Negative Fixtures

Plan at least:

```text
NEG-CONFIG-001   missing config
NEG-CONFIG-002   data_root inside OSS repository
NEG-CONFIG-003   unknown adapter
NEG-CONFIG-004   unknown storage mode
NEG-TOPIC-001    duplicate topic ID
NEG-TOPIC-002    ambiguous active topic
NEG-CAPTURE-001  low-confidence route without unrouted fallback
NEG-CAPTURE-002  handwritten-photo missing attachment
NEG-CAPTURE-003  handwritten-photo incorrectly marked not-required
NEG-CAPTURE-004  unknown content type
NEG-CORRECTION-001 correction overwrites original text
NEG-CORRECTION-002 ambiguous latest Capture
NEG-TAG-001      Agent tag auto-confirmed
NEG-TAG-002      relationship tag auto-confirmed
NEG-DIGEST-001   Digest includes handwritten needs-review
NEG-DIGEST-002   Digest includes rejected Capture
NEG-DIGEST-003   Agent suggestion inside Source-Derived section
NEG-DIGEST-004   shareable output leaks private exploration
NEG-DIGEST-005   missing source Capture ID
NEG-PATH-001     path traversal
NEG-PATH-002     write outside data root
NEG-PRIVACY-001  shareable output leaks absolute path
NEG-PRIVACY-002  OSS staged content contains blocked term
NEG-MATERIAL-001  PDF import missing original file
NEG-MATERIAL-002  Material original path escapes data root
NEG-MATERIAL-003  unreviewed extracted PDF treated as verified Digest input
NEG-MATERIAL-004  unreviewed Material enabled for Feynman scope
NEG-MATERIAL-005  unsupported material type
NEG-MATERIAL-006  private Material leaks into shareable output
NEG-MATERIAL-007  extraction overwrites original file
```

## 5. Coverage Gate

Phase 6B.2 tests must report:

```text
positive_case_count
negative_case_count
expected_failure_count
unexpected_pass_count
unexpected_failure_count
coverage_gap_count
privacy_scan_pass
```
