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
