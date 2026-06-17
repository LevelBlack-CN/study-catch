# SKILL.md — StudyCatch

> Skill manifest for AI coding agents, adapter authors, and developers.
> This file is the canonical entry point for tools that need to understand
> what StudyCatch does and does not do.

## What this skill does

StudyCatch is a **local-first, Markdown-first, headless-first** learning loop
runtime. It captures fragments of learning (text, photos, voice transcripts,
PDFs, Markdown notes), organizes them into Topics, generates Digests, runs
scheduled reviews, supports a Feynman-style self-explanation interaction, and
exports the result as Markdown or Markmap-compatible Markdown.

The runtime is a Node.js ESM CLI. The canonical interface is the command line:

```text
node src/cli.mjs <command> <subcommand> [--flags]
```

Or, after `npm link`:

```text
studycatch <command> <subcommand> [--flags]
```

All output is a single JSON report on stdout, ending with `process.exit(0)`
on success or `process.exit(1)` on failure. The Core never writes anywhere
outside the configured data root.

## What this skill does NOT do

```text
Does NOT call any LLM.
Does NOT call any cloud API.
Does NOT install timers or background processes.
Does NOT send messages (Slack, email, push notifications).
Does NOT sync to mobile devices directly.
Does NOT auto-import from iPhone Notes, Apple Notes, or any other app.
Does NOT render PDF, PNG, HTML, or DOCX in v0.1.
Does NOT integrate with XHS / Xiaohongshu / WeChat in v0.1.
Does NOT implement WorkBuddy Adapter in v0.1.
Does NOT manage accounts, billing, or authentication.
```

External schedulers (cron, launchd, agent loops) call the CLI's `schedule due`
and `schedule complete` commands. External LLM agents read JSON drafts from
StudyCatch and write JSON drafts back. StudyCatch never initiates those calls.

## Installation sources

This Skill is designed so an AI host (WorkBuddy, Claude Code CLI, Codex, or
any other terminal agent) can install it from either a public GitHub URL or a
ZIP archive without any pre-existing global `studycatch` binary on the
machine.

### When the user provides a GitHub URL

The Agent MUST:

1. Clone or download the specified public repository into a fresh directory
   the user has agreed to.
2. Read the root `SKILL.md` of that clone.
3. Install runtime dependencies inside that clone (`npm install`).
4. Invoke the repo-local runtime via `node <clone>/src/cli.mjs ...`, not via a
   globally-linked `studycatch` binary, unless the user explicitly approves
   using the global link.
5. Enter FIRST_RUN (see below) and only then create a Workspace.
6. Complete the first Capture before declaring installation done.

### When WorkBuddy imports a ZIP

The Agent MUST:

1. Treat the unzipped Skill root as the current Skill source.
2. Locate the CLI runtime inside that directory (`src/cli.mjs`).
3. Verify the runtime is complete (`node src/cli.mjs --version` works).
4. Enter FIRST_RUN.
5. Never silently fall back to an older `npm link`-installed binary unless the
   user explicitly approves it.

### Runtime report format

After installation, the Agent emits a runtime report in this shape so the
user (and downstream tooling) can verify which binary actually ran:

```text
Skill source:    <clone path or ZIP extraction directory>
Runtime source:  <absolute path to src/cli.mjs that executed>
Config source:   explicit | cwd | home | env
Workspace:       <user-confirmed absolute data root>
Version:         <output of `studycatch --version`>
```

## Privacy boundary

```text
All learning data lives under a single local data root configured by --config.
The data root MUST live outside the OSS repository.
The data root MUST NOT be committed to git.
The OSS repository ships only synthetic demo content under demo/.
The Core never reads /Users/*, home directories, or other workspaces.
Public CLI reports redact absolute paths, SHA-256 hashes, original filenames,
and material bodies unless an explicit opt-in flag is passed (--content,
--include-private, --profile quick-review|topic-summary).
Markmap output is always shareable-safe: it refuses --include-private with
MARKMAP_INCLUDE_PRIVATE_FORBIDDEN, regardless of CLI intent.
```

A privacy scanner (`npm run scan:privacy`) checks the OSS tree for forbidden
patterns before release.

## Workspace structure

After `studycatch init`, the data root contains:

```text
<data-root>/
├── topics/
│   └── <topic-id>/
│       ├── captures/
│       ├── materials/
│       │   ├── originals/
│       │   ├── records/
│       │   └── extracted/
│       ├── attachments/
│       ├── digests/
│       ├── feynman/
│       ├── exports/
│       ├── topic.md
│       └── active-topic sentinel
├── _unrouted/
│   ├── captures/
│   ├── materials/
│   └── attachments/
├── state/
│   ├── review-schedules/
│   └── feynman-interactions/        (reserved, not yet populated)
├── reports/
│   ├── digest-source-packets/
│   └── exports/                      (fallback for ad-hoc --out paths)
└── study-catch.config.local.yaml     (created by the user)
```

All file paths in CLI output are data-root-relative. Absolute paths are never
leaked unless an internal-only error path is triggered and that path is fixed
on discovery.

## FIRST_RUN protocol

When ANY of the following is true, the Agent MUST enter FIRST_RUN and MUST
NOT silently guess paths or auto-write Workspace files:

- No local config (`study-catch.config.local.yaml`) is reachable.
- A Workspace has not been initialized at the configured `data_root`.
- `studycatch doctor` cannot return `BOOTSTRAP_READY`.
- The user says anything equivalent to "install / first-time setup / start
  using StudyCatch".

### FIRST_RUN steps

1. **Identify the AI Host.** Confirm which host is running (WorkBuddy, Claude
   Code CLI, Codex, or another terminal agent). Record this for the runtime
   report.
2. **Identify the runtime source.** Confirm whether the Agent will use:
   - the freshly cloned / unzipped repo-local runtime at
     `<source>/src/cli.mjs`, OR
   - a pre-existing global `studycatch` binary — only if the user explicitly
     approves it.
   The Agent MUST NOT silently borrow a global `npm link`.
3. **Verify dependencies.** Confirm Node >= 20 and that `npm install` has run
   inside the chosen source directory. Run `node src/cli.mjs --version`.
4. **Ask the user for usage mode:**
   - **A.** Standalone StudyCatch Workspace (recommended for first-time
     users).
   - **B.** Integrate with an existing Markdown / wiki-llm knowledge base
     (the user must point at its root and confirm that StudyCatch may write a
     `StudyCatchData/` subdirectory there).
5. **Ask the user for a Workspace path.** The Agent proposes a path inside
   the host's documented writable workspace, then waits for explicit
   confirmation.
6. **Verify write access via the StudyCatch CLI subprocess itself.** Run
   `studycatch doctor --config <candidate-config>`; if it fails with
   `DATA_ROOT_NOT_FOUND` or `DATA_ROOT_NOT_WRITABLE`, do NOT fall back to
   `/tmp` automatically — go back to step 5 with a clearer explanation.
7. **On confirmation, create the Workspace** by writing the local config and
   running `studycatch init --config <path>`.
8. **Synthetic verification round.** Run, in order:
   - `studycatch doctor --config <path>`
   - `studycatch topic create --title "FIRST_RUN Smoke" --topic-id first-run-smoke`
   - `studycatch topic switch --topic-id first-run-smoke`
   - `studycatch capture add --input-type text --topic-id first-run-smoke --content "FIRST_RUN synthetic capture."`
   - `studycatch capture list --topic-id first-run-smoke`
9. **Return to the user:** config path, data root, the synthetic Capture ID,
   the absolute path of the produced file, and the natural-language next
   steps.

### `/tmp` rule

The Core does not forbid `/tmp`. The user MAY explicitly choose a `/tmp`
Workspace for tests or temporary acceptance. The Agent MUST NOT silently
fall back to `/tmp` when the user-confirmed path is missing or unwritable.
If the confirmed path fails, the Agent reports the error and re-asks.

## Core commands (v0.1 implemented)

```text
doctor                                      # workspace health probe
init                                        # create workspace skeleton
topic create / list / switch / current      # Topic management
capture add / list / pending-review /
        confirm / correct / reject / import # Capture lifecycle
material import / list / get                # Material intake
tag add / propose / confirm / reject / list # Tag review loop
digest prepare / create / revise /
       approve / list / get / render        # Digest lifecycle
schedule add / list / due / complete        # Review scheduling
feynman start / answer / feedback /
        complete / list / get               # Feynman self-explanation loop
export topic / digest / feynman / markmap   # Markdown + Markmap export
```

See `docs/COMMAND_CONTRACT.md` for the full per-subcommand flag list and
error code catalog. See `docs/FEYNMAN_EXPORT_RUNTIME.md` for the Feynman
state machine and the export privacy layers.

## Exact command surface (v0.1.1)

The list above is the canonical surface. The following clarifications exist
because Agents frequently infer non-existent commands from naming symmetry.

### Digest

- **There is no `digest export`.** Use `digest render` for content output.
- `digest create --input <path>` accepts a JSON file containing:
  ```json
  {
    "packet_id": "pkt-YYYYMMDD-HHMMSS-xxxx",
    "profile": "quick-review",
    "source_capture_ids": ["cap-..."],
    "sections": {
      "observations": ["..."],
      "hypotheses": ["..."],
      "questions": ["..."],
      "agent_suggestions": ["..."],
      "next_actions": ["..."]
    }
  }
  ```
- Standard section keys (see `src/digest/digest-body.mjs`):
  `observations`, `hypotheses`, `questions`, `agent_suggestions`,
  `next_actions`, `private_notes`.
- `private_notes` is stripped from all default reports; pass `--include-private`
  to surface it in Markdown export only.

### Markmap

- **There is no `markmap export`.** Use `export markmap` (subcommand of
  `export`).
- Required: exactly one of `--topic-id`, `--digest-id`, `--interaction-id`.
- Markmap output is always shareable-safe; `--include-private` is refused
  with `MARKMAP_INCLUDE_PRIVATE_FORBIDDEN`.

### Feynman state machine

```text
draft      → answered       (feynman answer)
answered   → feedback       (feynman feedback)
feedback   → completed      (feynman complete)
*          → abandoned      (terminal; allowed from any non-terminal state)
```

- `feynman complete` is **only** valid from `feedback`.
- `draft → completed` (skipping feedback) is rejected with
  `FEYNMAN_TRANSITION_NOT_ALLOWED`.
- `agent_feedback.verified` is hardcoded `false` in v0.1.1; external
  verification is out of scope.

### Long content

- For any payload > 1 KB (long Capture text, Digest draft JSON, Feynman
  answer, etc.), use `--input <path-to-json-file>` instead of inlining into
  `--content` on the command line.
- The JSON file must use `\n` for newlines inside string values.
- v0.1.1 does not implement `--stdin`; this is documented as a future
  enhancement and is not part of this stabilization round.

## Typical flows

### 1. Quick text capture

```text
topic create --title "X" --topic-id x
topic switch --topic-id x
capture add --input-type text --topic-id x --content "..."
capture pending-review
capture confirm <capture-id>
```

### 2. Material intake (save-first)

```text
material import --source-file-path ./note.md --topic-id x
material list --topic-id x
material get --material-id <id>
```

PDF / Image originals are saved immediately. Text extraction is deferred
behind a separate extraction state that v0.1 does not auto-trigger.

### 3. Digest preparation

```text
digest prepare --topic-id x                # writes Source Packet
digest create --input <json>               # packet_id, profile, sections, source_*, tags
digest approve --digest-id <id>
digest render --digest-id <id>             # privacy-safe default
digest render --digest-id <id> --shareable # forces shareable-review profile
```

### 4. Scheduled review

```text
schedule add --cadence daily --topic-id x [--profile daily-capture]
schedule due
schedule complete --schedule-id <id>
```

External schedulers are responsible for invoking `schedule due`. StudyCatch
Core never installs timers.

### 5. Feynman interaction

```text
feynman start    --topic-id x --prompt "Explain Y in your own words."
feynman answer   --interaction-id <id> --answer "..."
feynman feedback --interaction-id <id> --feedback "..."
feynman complete --interaction-id <id> [--user-correction "..."]
feynman list     --topic-id x
feynman get      --interaction-id <id> [--content]
```

State machine is forward-only: `draft → answered → feedback → completed`.
`agent_feedback.verified` is hardcoded `false`. Promotion to trusted requires
an external verification step that does not exist in v0.1.

### 6. Markdown / Markmap export

```text
export topic   --topic-id <id>
export digest  --digest-id <id>
export feynman --interaction-id <id> [--include-private]
export markmap --topic-id <id>
```

Markmap output is always shareable-safe. The default Markdown export also
hides prompt / learner_response / feedback bodies. Use `--include-private`
to opt into the full local export.

## Adapter boundary

Adapters (Claude Code, Codex, OpenClaw, WorkBuddy, future XHS / WeChat
integrations) MUST:

```text
Map natural-language intent to the canonical CLI commands above.
Use JSON drafts via --input for complex payloads.
Never invent separate storage formats.
Never bypass the privacy boundary.
Never pass --include-private in a context that will be shared externally.
Never write inside the OSS repository's source tree.
```

Adapters MAY:

```text
Wrap the CLI in any language or framework.
Provide UI on top of the headless Core.
Run external schedulers that invoke `schedule due` / `schedule complete`.
Run external LLMs that read JSON drafts and write JSON drafts back.
```

## Host guide

Generic guidance for the most common AI hosts. Nothing here hardcodes private
paths or host-specific binaries.

### WorkBuddy (ZIP import)

- WorkBuddy can import a Skill ZIP that contains `SKILL.md` at its root.
- After import, the Agent MUST still run FIRST_RUN. The ZIP is just a source
  delivery mechanism; it does not create a Workspace.
- The Workspace should live inside the WorkBuddy project directory the user
  has trusted for this session. **WorkBuddy's file-write tool being able to
  write a path does not imply that a CLI subprocess invoked from WorkBuddy
  has write access to that same path.** Always verify via
  `studycatch doctor --config <path>`.

### WeChat (Clawbot) templates

When WeChat (or any chat channel) is the input surface, the user-side prompt
can be in natural language. Examples the Agent can recognize and route:

- Capture:
  ```text
  请使用 StudyCatch，把下面的内容归档到主题「{topic}」。
  请通过正式 Capture 流程写入，不要直接手写 Markdown。
  完成后返回 Capture ID、本地落档状态和文件位置。
  ```
- Fragment memory:
  ```text
  请使用 StudyCatch，把这张笔记和我的补充说明归档到主题「碎片化记忆」。
  保留原始输入和我的总结。
  完成后返回 Capture ID 和本地保存状态。
  ```
- Feynman:
  ```text
  请使用 StudyCatch，围绕主题「{topic}」开始费曼学习。
  根据我的回答逐步追问、记录反馈并调整难度。
  完成后返回 Interaction ID 和当前状态。
  ```

### Offline boundary (current state)

- The local AI host (WorkBuddy, Claude Code CLI, etc.) MUST be running and
  online for real-time message ingestion.
- v0.1.1 does **not** provide an offline task queue, retry, replay, or
  idempotency layer.
- If the host is offline, chat-platform server-side retention (typically
  hours to a few days, surface-dependent) determines what can be recovered
  once the host returns.
- Offline reliability is intentionally out of scope for v0.1.1 and is
  planned for a separate phase after public release.

## Safe usage rules

```text
1. Keep the data root OUTSIDE the OSS repository.
2. Run `npm run scan:privacy` before any release or commit.
3. Treat all CLI JSON output without --content / --include-private as
   shareable by default; treat --content / --include-private output as
   private and never paste it into public channels.
4. Never commit /Users/* paths, real capture content, real attachment paths,
   or real MaterialRecord bodies.
5. Run `npm test` before publishing or merging non-trivial changes.
6. Do not add dependencies. The runtime depends on yaml@2.9.0 only.
7. Do not modify frozen runtime directories (src/capture/, src/material/,
   src/tag/, src/digest/, src/schedule/, src/feynman/, src/export/) without
   explicit phase-level authorization.
```

## Pointers

```text
README.md                              # Quickstart + project overview
docs/COMMAND_CONTRACT.md               # Full CLI command and error catalog
docs/FEYNMAN_EXPORT_RUNTIME.md         # Feynman state machine + export runtime
docs/PRIVACY_BOUNDARY.md               # Privacy boundary (canonical)
docs/PRIVACY_SCANNER_DESIGN.md         # Privacy scanner design
docs/RELEASE_CHECKLIST.md              # Pre-release checklist
docs/DEMO_STORYBOARD.md                # XHS / WorkBuddy demo storyboard (no impl)
demo/                                  # Synthetic demo materials
scripts/demo-e2e.sh                    # End-to-end synthetic demo
scripts/privacy-scan.mjs               # Privacy scanner
```
