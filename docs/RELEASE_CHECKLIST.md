# Release Gate Checklist (Phase 6F-lite)

Release gate for the public StudyCatch v0.1 OSS release.

Every item below is a **release gate**: each one must pass before
`v0.1` is tagged. Items that are intentionally out of scope for v0.1
are listed in Section 12 (Deferred) and do not block this release.

The checklist is consumed by:

- The maintainer preparing the release.
- `scripts/fresh-clone-check.sh` (which automates Sections 1–3 and 5–7
  inside a `/tmp/studycatch-fresh-clone-*` simulation).
- Reviewers auditing a release candidate.

## A. License gate (BLOCKING)

License decision: **Apache-2.0**.

- [x] `LICENSE` exists at repository root with the standard Apache-2.0
      text and `Copyright 2026 Havis Huang` in the appendix
- [x] `package.json` declares `"license": "Apache-2.0"`
- [x] `README.md` "Licensing" section states Apache-2.0 with the
      short boilerplate and points to `LICENSE`
- [x] No commercial addendum, no source-available clause, no
      additional restriction beyond Apache-2.0

Verification:

```bash
test -f LICENSE
grep -q '"license": "Apache-2.0"' package.json
grep -q 'Apache License 2.0' README.md
```

All three must succeed.

## B. Standalone repo extraction gate (BLOCKING)

The public repository must come from a **standalone** Git repository,
not from the nested-untracked OPC subdirectory. See
`docs/STANDALONE_REPO_EXTRACTION.md` for the full 10-step plan.

- [ ] Extraction plan exists at `docs/STANDALONE_REPO_EXTRACTION.md`
- [ ] The release is cut from a clean target directory outside OPC,
      not from `OPC/50 Research&Development/study-catch/`
- [ ] The standalone repo has a fresh Git history (no parent-OPC
      commits, no `git subtree split`)
- [ ] `rsync` excludes applied: `node_modules/`, `.git/`,
      `StudyCatchData/`, `study-catch-data/`, `*.local.yaml`,
      `*.local.yml`, `.DS_Store`, `.env*`, `data/`, `private/`,
      `runtime-data/`, `logs/`, `*.log`, `*.tmp`, `.vscode/`,
      `.idea/`
- [ ] No data root directory present after extraction

**Do NOT release from the current nested-untracked OPC location.**

## C. Fresh clone simulation gate (BLOCKING)

Run from the source repository:

```bash
npm run check:fresh-clone
```

This runs `scripts/fresh-clone-check.sh`, which:

1. Creates `/tmp/studycatch-fresh-clone-*`
2. rsyncs the OSS tree with excludes
3. Runs `npm install --prefer-offline --no-audit --no-fund`
4. Runs every gate below inside the fresh clone
5. Preserves the clone directory for inspection
6. Prints `RESULT: PASS` or `RESULT: FAIL`

The script must print `RESULT: PASS — fresh clone is release-ready`.

## D. Test gates (BLOCKING)

All gates run inside the fresh clone (or the standalone repo). All
must pass.

```bash
npm run test:review-loop
npm run test:feynman-export
npm test
```

Expected baseline (Phase 6F.1A):

```text
test:review-loop    → 101 / 101 pass
test:feynman-export → 131 / 131 pass (132 with 6D.1A MARKMAP-004B variant)
test:release-scan   →   5 /   5 pass (Phase 6F.1A forbidden-dir coverage)
npm test            → 755 / 755 pass
```

Test counts must never go DOWN from one release to the next. If a test
was removed, the diff must be reviewed before release.

## E. Synthetic demo gate (BLOCKING)

```bash
npm run demo:e2e
```

Runs `scripts/demo-e2e.sh`, which exercises the full lifecycle against
a `/tmp/studycatch-demo-*` workspace using only synthetic content from
`demo/synthetic-materials/`. All twenty status codes must succeed:

```text
WORKSPACE_INITIALIZED
TOPIC_CREATED
TOPIC_SWITCHED
ACTIVE_TOPIC
CAPTURE_ADDED
MATERIAL_IMPORTED
CAPTURE_CONFIRMED
TAG_ADDED
DIGEST_SOURCE_PACKET_PREPARED
DIGEST_CREATED
DIGEST_APPROVED
SCHEDULE_ADDED
INTERACTION_STARTED
INTERACTION_ANSWERED
INTERACTION_FEEDBACK_RECORDED
INTERACTION_COMPLETED
DIGEST_EXPORTED
MARKMAP_EXPORTED
FEYNMAN_EXPORTED
```

## F. Privacy scan gate (BLOCKING)

```bash
npm run scan:privacy
```

Exit code must be 0.

- Tier-1 failures (`src/`, `scripts/`, `demo/`, `package.json`,
  `package-lock.json`) must be zero.
- Tier-2 warnings (docs / tests / `*.md`) are advisory — each must be
  reviewed and either resolved or explicitly accepted before release.

Current Tier-2 state: **0 warnings** after the Phase 6F-lite sanitization
of `PHASE_6C_1_SELF_CHECK.md` (line 6 placeholder path).

## G. Release / security scan gate (BLOCKING — NEW)

```bash
npm run scan:release
```

Runs `scripts/release-scan.mjs`. Exit code must be 0.

The release scan enforces:

- No runtime imports of network / HTTP / SDK / renderer / daemon
  modules in `src/` (Tier-1)
- No runtime API references to `fetch(`, `axios.*`, `http.request`,
  `https.request`, `cron`, `daemon`, `webhook`, `puppeteer`,
  `playwright`, `wkhtmltopdf` in `src/` (Tier-1)
- No forbidden files anywhere in the OSS tree: `.DS_Store`,
  `*.local.yaml`, `.env`, `StudyCatchData/`, `study-catch-data/`,
  `*.pem`, `*.key`, `*.log`, `*.tmp` (Tier-1)
- Scanner skips itself and `privacy-scan.mjs` (which contain literal
  forbidden strings as pattern definitions)
- `tests/` and `scripts/` are exempted from the
  `child_process` import ban (test orchestration uses it legitimately)

Output JSON `ok: true` and exit 0 are required.

## H. Boundary compliance gate (BLOCKING)

- [ ] No new dependencies (`yaml@2.9.0` is the only runtime dep)
- [ ] No new dev dependencies
- [ ] No network calls introduced in `src/`
- [ ] No LLM API calls introduced in `src/`
- [ ] No timer / background process introduced in `src/`
- [ ] No file system access outside the configured data root
- [ ] No PDF / PNG / HTML / DOCX renderer added (must remain deferred
      with `EXPORT_FORMAT_INVALID`)
- [ ] No Adapter implementation added (Claude Code / Codex / OpenClaw /
      WorkBuddy / XHS / WeChat are spec-only)
- [ ] No Cloud / SaaS / Account / Payment surface added
- [ ] No real user paths in operational files
- [ ] No real capture / material / digest content in the OSS tree
- [ ] No real attachment paths in the OSS tree
- [ ] No private prototype references (`learning-loop`) in `src/`
- [ ] No private project references (`Nature Studio` family) anywhere

The release scan (Section G) automates the network / SDK / renderer /
forbidden-file subset. The remaining items are human-reviewed.

## I. Frozen runtime discipline gate (BLOCKING)

The following directories must NOT be modified for the v0.1 release:

```text
src/capture/
src/material/
src/tag/
src/digest/
src/schedule/
src/feynman/
src/export/
```

Verify before release:

```bash
git diff --stat -- src/capture/ src/material/ src/tag/ src/digest/ src/schedule/ src/feynman/ src/export/
```

Output must be empty for a clean release.

## J. Public surface sanity gate

- [ ] `README.md` Quickstart works on a fresh `/tmp` workspace
- [ ] `SKILL.md` is present at the repo root
- [ ] `package.json` `bin` field is set (`studycatch` → `src/cli.mjs`)
- [ ] `npm link` produces a working `studycatch` command
- [ ] `studycatch --help` prints the help text
- [ ] `studycatch --version` prints the version
- [ ] `studycatch init --config <path>` initializes a workspace

## K. GitHub release dry-run gate (BLOCKING before tagging)

Before tagging `v0.1`:

- [ ] Standalone repo is the source of truth (Section B cleared)
- [ ] `git tag --list` shows no `v0.1` tag yet
- [ ] `npm pack` produces a tarball whose contents match the expected
      public surface (no `node_modules/`, no `StudyCatchData/`,
      no `.git/`, no `*.local.yaml`)
- [ ] Tarball installs cleanly into a second fresh clone and all
      gates (Sections D–G) pass there too
- [ ] A draft GitHub release is created from the tagged commit and
      the tarball is attached; the release stays in **draft** until
      final sign-off (Section L)

## L. Sign-off

A v0.1 public release requires:

- [ ] Section A — License gate cleared
- [ ] Section B — Standalone repo extraction plan followed
- [ ] Section C — Fresh clone simulation prints `RESULT: PASS`
- [ ] Sections D–G — All gates exit 0 in the fresh clone
- [ ] Section H — Boundary compliance reviewed
- [ ] Section I — Frozen runtime diff is empty
- [ ] Section J — Public surface sanity checked
- [ ] Section K — GitHub release dry-run clean
- [ ] Maintainer sign-off recorded in `docs/RELEASE_LOG.md` (to be
      created when the first public release is cut)

## Deferred (NOT blocking v0.1)

These are explicitly out of v0.1 scope but recorded here so future
maintainers know what was intentionally deferred:

- XHS / Xiaohongshu platform mounting rules — to be verified with
  platform terms-of-service before any integration
- WorkBuddy Adapter implementation — design only
- Claude Code Adapter implementation — contract only
- OpenClaw Adapter implementation — contract only
- WeChat / 微信小程序 integration — not started
- iOS / Android native apps — not started
- Cloud sync — explicitly out of scope
- Account system — explicitly out of scope
- Payment / billing — explicitly out of scope
- Real LLM calls — model-agnostic Core; adapters add LLM later
- System cron / launchd installation — not started
- PDF / PNG / HTML renderer — deferred, returns `EXPORT_FORMAT_INVALID`

Each of these requires its own phase-level spec and gate before
implementation begins.
