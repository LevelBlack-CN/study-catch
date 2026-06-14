# Setup Wizard Specification

## Setup Modes

Choose:

```text
Quick Start
Advanced Setup
```

Quick Start is recommended for first-time users.

See:

```text
docs/QUICK_START_SPEC.md
```

> The Advanced Setup below is a specification only.
>
> Setup Wizard has NOT been implemented.

## Step 1 — Runtime Mode

Multi-select:

- Claude Code
- Codex
- OpenClaw
- WorkBuddy
- Portable Core Only

## Step 2 — Workspace

Ask the user to choose:

- data root
- topics directory
- attachments directory
- exports directory
- unrouted inbox directory

## Step 3 — Topic Folder Rules

Ask the user to choose:

- one folder per topic
- inbox split by day / week / single file
- digest split by day / week / single file
- preserve image originals
- preserve file attachments

## Step 4 — Tags

Ask the user to configure:

- user tags
- agent-suggested tags
- system tags
- relationship tags
- whether agent tags require confirmation
- custom content types

## Step 5 — Digest Profile

Choose default:

- daily-capture
- topic-summary
- review-sheet
- action-list
- material-index
- cross-topic-links

## Step 6 — Export Formats

Choose:

- Markdown
- HTML
- PDF
- PNG
- Interactive Mind Map

## Step 7 — Feynman Defaults

Choose:

- default scope
- default level
- max questions
- cross-topic confirmation
- internet search disabled by default

## Step 8 — Review Schedule

Choose:

- disabled
- daily
- weekly
- daily + weekly
- custom

Choose included content:

- daily digest
- next actions
- pending OCR review
- Feynman questions
- cross-topic suggestions
- unrouted inbox

## Step 9 — Delivery

Choose:

- local files only
- local notification
- WorkBuddy Bot push
- future adapters

## Step 10 — Generate Local Config

Generate:

`study-catch.config.local.yaml`

This file must be gitignored.

## Material Import Configuration

Additional setup options:

```text
Material Import enabled
PDF enabled
TXT enabled
Markdown enabled
Word enabled
Image Material enabled
Scanned PDF enabled
Default Extraction Mode: later
```

Extractor Adapters are optional.
Missing Extractor must not prevent initial Material storage.
