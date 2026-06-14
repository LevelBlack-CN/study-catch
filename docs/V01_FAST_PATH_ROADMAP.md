# StudyCatch v0.1 Fast Path Roadmap

## Frozen Milestones

```text
Phase 6B.2D.4B
→ Capture Review Runtime CLOSED
→ FROZEN

Phase 6B.2E.0
→ Specification only (this phase)

Phase 6B.2E
→ Material Intake Runtime

Phase 6C
→ Tags + Digest + Scheduled Review

Phase 6D
→ Mind Map + MD/PDF/PNG Export + Feynman

Phase 6E
→ Setup Wizard + SKILL.md + Installer + Optional Adapters

Phase 6F
→ License Gate + Privacy Scan + Security Review + Release Audit
→ Public OSS v0.1
```

## Audit Rule

```text
each complete milestone
→ Claude Code implements
→ Codex performs one independent milestone audit

no more micro-patch audits for every small function
unless Codex finds a blocker
```

## Phase Details

### Phase 6B.2E.0 — Specification (current)

```text
scope: specification only
deliverables:
  - product boundary spec
  - local workspace discovery spec
  - wiki LLM progressive onboarding spec
  - material layer storage spec
  - multi-entry symmetric capability spec
  - future commercial interface reservation
  - fast path roadmap (this document)

boundary:
  - no src/ modification
  - no tests/ modification
  - no runtime implementation
  - no dependency installation
```

### Phase 6B.2E — Material Intake Runtime

```text
scope: implement Material Layer
deliverables:
  - MaterialRecord runtime
  - save-original-first workflow
  - SHA-256 integrity
  - extraction status state machine
  - PDF / Markdown / TXT / image intake (P0)

audit: one Codex independent milestone audit
```

### Phase 6C — Tags + Digest + Scheduled Review   [COMPLETE — Phase 6C.1]

```text
scope: organize and review
status: COMPLETE (Phase 6C.1)
deliverables:
  ✓ Tags runtime (add / propose / confirm / reject / list)
  ✓ Digest Source Packet (prepare) + Digest (create / revise / approve / list / get / render)
  ✓ Scheduled review (add / list / due / complete)
  ✓ Privacy scanner integration (whitelist projections, no absolute paths in public output)

delivered:
  - src/tag/{tag-body,tag-runtime,tag-report-projection}.mjs
  - src/digest/{digest-body,digest-runtime,digest-render,digest-report-projection}.mjs
  - src/schedule/{schedule-body,schedule-runtime,schedule-report-projection}.mjs
  - CLI dispatch + workspace init
  - 90 tests in tests/business/review-loop.test.mjs
  - 605 total tests passing

architecture boundary:
  - Core does NOT call LLM
  - Core does NOT install timers (cron / launchd)
  - Core does NOT send messages (WeChat / Feishu / WorkBuddy)
  - Core only reads / writes / projects local Markdown + YAML

deferred to Phase 6C.2+:
  - Real LLM calls (behind adapter)
  - Mind Map
  - PDF / PNG export
  - Feynman Runtime
  - Setup Wizard
  - SKILL.md
  - Delivery Adapters
  - Cron / launchd installation

audit: one Codex independent milestone audit (Phase 6C.1)
```

### Phase 6D — Mind Map + Export + Feynman

```text
scope: visualize and test
deliverables:
  - Interactive mind map
  - MD / PDF / PNG export
  - Feynman Ladder runtime

audit: one Codex independent milestone audit
```

#### Phase 6D.1 — Feynman Interaction Runtime + Markdown/Markmap Export (v0.1 scope)

```text
scope: headless runtime for Feynman interactions + shareable Markdown/Markmap export
deliverables:
  - src/feynman/{body,runtime,report-projection}.mjs
  - src/export/{body,markdown-export,markmap-export,report-projection}.mjs
  - CLI wiring for `feynman` and `export` commands (moved from reserved to implemented)
  - Workspace init adds reports/exports/ and state/feynman-interactions/
  - 130 FEYNMAN/EXPORT/PRIVACY/CLI/REGRESSION tests

deferred from v0.1 (must fail explicitly):
  - pdf, png, html, docx → EXPORT_FORMAT_INVALID with deferred=true

stop conditions:
  - no SKILL.md / Installer / Adapter / UI
  - no LLM API / RAG / vector DB
  - no Phase 6E work

audit: one independent milestone audit before Phase 6E
```

### Phase 6E — Setup Wizard + SKILL.md + Installer + Adapters

```text
scope: user onboarding and adapters
deliverables:
  - Setup wizard
  - SKILL.md
  - Installer
  - Optional adapters (Claude Code, Codex, OpenClaw, WorkBuddy)

audit: one Codex independent milestone audit
```

### Phase 6F — License Gate + Release Audit

```text
scope: public release readiness
deliverables:
  - License decision
  - Privacy scan
  - Security review
  - Release audit
  - Clean clone test
  - Synthetic demo

exit: Public OSS v0.1
```

## Rule

```text
milestone_level_audit_only = true
micro_patch_audit_default_forbidden = true
```

Next:

```text
Phase 6C.1 → Independent Milestone Audit
```
