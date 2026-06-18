# Planned Command Contract

This is a functional contract only.

No CLI is implemented in Phase 6B.0.

## 1. Topic Commands

```text
study-catch topic create
study-catch topic list
study-catch topic switch
study-catch topic current
study-catch topic link-plan
study-catch topic open-plan
```

## 2. Capture Commands

```text
study-catch capture add
study-catch capture import
study-catch capture list
study-catch capture pending-review
study-catch capture confirm
study-catch capture correct
study-catch capture reject
```

`capture pending-review` topic resolution:

```text
explicit --topic-id   → explicit topic
missing --topic-id    → active topic
missing + no active   → ACTIVE_TOPIC_NOT_SET
```

`capture pending-review` public report:

```text
status     = PENDING_REVIEW_LISTED
topic_id   = resolved topic id
count      = item count
items[]    = safe summaries (capture_id, topic_id, input_type, review_status, captured_at, source_fidelity)
```

## 3. Tag Commands

```text
study-catch tag add
study-catch tag suggest
study-catch tag accept
study-catch tag reject
study-catch tag list-pending
```

## 4. Digest Commands

```text
study-catch digest generate
study-catch digest list
study-catch digest show
```

## 5. Material Commands

### 5.1 Implemented (Phase 6B.2E P0)

```text
study-catch material import
study-catch material list
study-catch material get
```

`material import` routing:

```text
explicit --topic-id   → explicit topic
missing --topic-id + active topic
                       → active topic
missing --topic-id + no active topic
                       → _unrouted fallback (no error)
```

`material list` routing:

```text
--topic-id <id>        → list materials under that topic
--unrouted             → list materials under _unrouted (boolean, order-independent)
neither + active topic → active topic
neither + no active    → ACTIVE_TOPIC_NOT_SET
both                   → MATERIAL_LIST_SCOPE_CONFLICT
```

`--unrouted` is a presence-only boolean flag. It may appear before or after `--config`. The legacy `--topic-id _unrouted` form is also accepted and normalized to the same scope.

`material get` lookup:

```text
--material-id <id>     → fetch MaterialRecord (searches _unrouted then all topics)
```

Public report contract:

```text
MATERIAL_IMPORTED
→ status, material_id, topic_id, routed, material_type, extraction_status, original_preserved

MATERIALS_LISTED
→ status, topic_id (null when unrouted), unrouted (bool), count, items[] (material_id, topic_id, material_type, extraction_status, imported_at)

MATERIAL_SHOWN (status: MATERIAL_SHOWN)
→ status, material_id, topic_id, routed, material_type, extraction_status, review_status, visibility, imported_at, updated_at
```

`MATERIALS_LISTED` envelope (frozen Phase 6B.2E.4):

```text
formal topic scope
→ topic_id = <actual-id>, unrouted = false

unrouted scope
→ topic_id = null, unrouted = true
```

The internal `_unrouted` storage sentinel never appears in user-visible reports.

Public reports must not expose:

```text
source_file_path
original_ref
extracted_ref
sha256
original_filename
absolute paths
material body
```

### 5.2 Reserved (Future Phases)

```text
study-catch material show
study-catch material pending-extraction
study-catch material pending-review
study-catch material extract
study-catch material confirm
study-catch material reject
study-catch material enable-feynman
study-catch material disable-feynman
```

These subcommands are not yet implemented and fail closed with `UNKNOWN_SUBCOMMAND`.

Profiles:

```text
daily-capture
topic-summary
review-sheet
action-list
material-index
cross-topic-links
```

## 5. Agent Intent Mapping

StudyCatch Core only persists what the Host AI declares. It does NOT detect
whether text was written by a human or by an AI. When the Host routes
AI-generated content into a capture, it MUST pass `--producer` explicitly.

### 5.1 Topic intent

```text
"I want to learn X."        → topic create ONLY
"Teach me X."               → topic create ONLY (Host must NOT auto-capture)
"Let's start studying X."   → topic create ONLY
"Switch to X."              → topic switch
"Use X as the active topic." → topic switch
```

`topic create` does NOT create a capture. The Host must wait for the topic to
exist before issuing `capture add`.

### 5.2 Capture intent — natural language authorization

```text
"Add a note: <exact words>."
  → capture add
  → input_type: text
  → producer: user
  → source_fidelity: text-original (default)

"记一下：<逐字内容>。"
  → capture add
  → input_type: text
  → producer: user
  → source_fidelity: text-original (default)

"Teach me X."               → NOT authorized to capture (Host must NOT auto-write)

"Please faithfully rewrite my note about X."
  → capture add
  → input_type: text
  → producer: agent-faithful
  → source_fidelity: transformed   (REQUIRED, not default)
  → review_status: needs-review    (REQUIRED, not default)

"Summarize my notes from today." (the digest call, not a capture)
  → digest generate --profile daily-capture
  → If the Host wants to persist the summary back as a capture:
    → capture add
    → producer: agent-derived
    → source_fidelity: generated   (REQUIRED)
    → review_status: needs-review  (REQUIRED)

"I had an idea about X, draft something for me."
  → capture add
  → input_type: text
  → producer: agent-original
  → source_fidelity: generated     (REQUIRED)
  → review_status: needs-review    (REQUIRED)
```

### 5.3 Handwritten photo intent

```text
"Import this handwritten photo."
  → capture import
  → canonical draft: source_file_path + original_extracted_text (content no longer required)
  → canonical runtime: importHandwrittenPhoto({ dataRoot, workspacePaths, draft })
  → success report: reduced safe summary (no OCR text, no paths)
  → temporary positional: importHandwrittenPhoto(dataRoot, workspacePaths, draft, now)
  → missing payload: CAPTURE_IMPORT_DRAFT_REQUIRED
  → producer: external-extracted (set by import path)
```

### 5.4 Correction and digest intent

```text
"Correct the latest handwritten note: ..."
  → capture correct

"Confirm the latest handwritten note."
  → capture confirm

"Summarize today."
  → digest generate --profile daily-capture
  → Note: the digest itself is generated content. If the Host persists the
    digest output as a new capture, it MUST use producer: agent-derived.

"Give me the next actions."
  → digest generate --profile action-list

"Suggest tags for the latest note."
  → tag suggest
```

### 5.5 Cross-cutting rules

```text
- Core cannot infer the true author of body text. The `producer` field is a
  Host declaration, not a Core inference.
- If producer is omitted, Core falls back to the input_type default
  (text → user, voice → user, handwritten-photo → external-extracted) and
  emits a non-blocking CAPTURE_PRODUCER_DEFAULTED warning.
- Host AIs MUST pass --producer explicitly when routing AI-generated content
  (agent-faithful / agent-derived / agent-original). Omitting it is treated
  as a user capture and will lose provenance.
- Core has no knowledge of Claw, WeChat, Feishu, or any specific upstream
  channel. Producer classification is the Host's responsibility.
```

## 7. Material Intent Mapping

Examples:

```text
"Import this PDF into urban tree observation."
  → material import

"Save this PDF first. I will process it later."
  → material import --extract later

"List materials waiting for extraction."
  → material pending-extraction

"Confirm this extracted Markdown."
  → material confirm

"Use this confirmed material in Feynman mode."
  → material enable-feynman
```

## 5D. Review Loop Commands (Phase 6C Runtime)

Implemented:

```text
tag add      --label <text> [--tag-type user|agent-suggested|system|relationship] [--topic-id <id>] [--target-refs <list>]
  → user / system           → status=confirmed
  → agent-suggested         → status=pending
  → relationship            → status=pending
tag propose  --label <text> [--topic-id <id>]                      (alias for tag add --tag-type agent-suggested)
tag confirm  --tag-id <id>
tag reject   --tag-id <id>
tag list     [--topic-id <id>]

digest prepare --topic-id <id>                                    (writes Source Packet)
digest create  --input <json>                                      (packet_id, profile, sections, source_*, tags)
  → default public report EXCLUDES sections.private_notes
digest revise  --digest-id <id> --input <json>                     (append-only revision_history)
  → default public report EXCLUDES sections.private_notes
digest approve --digest-id <id>
  → default public report EXCLUDES sections.private_notes
digest list    [--topic-id <id>]
digest get     --digest-id <id> [--content]
  → without --content: counts only
  → with    --content: explicit local opt-in (includes private_notes)
digest render  --digest-id <id> [--shareable] [--profile quick-review|topic-summary|shareable-review]
  → default:               privacy-safe (EXCLUDES private_notes)
  → --shareable:           privacy-safe (EXCLUDES private_notes), profile=shareable-review
  → --profile quick-review | topic-summary: explicit local opt-in (INCLUDES private_notes)
  → unknown flags:         fail closed with DIGEST_RENDER_UNKNOWN_FLAG

schedule add      --cadence daily|weekly [--topic-id <id>] [--profile <p>] [--next-due-at <iso>] [--enabled true|false]
schedule list     [--topic-id <id>]
schedule due      [--at <iso>]
schedule complete --schedule-id <id>                               (advances next_due_at by cadence)
```

Type-driven initial status:

```text
user              → confirmed
system            → confirmed
agent-suggested   → pending (requires confirm or reject)
relationship      → pending (requires confirm or reject)
```

Digest create guards:

```text
DIGEST_PACKET_REQUIRED              — packet_id missing
DIGEST_SOURCE_CAPTURE_NOT_ELIGIBLE  — source_capture_id not in packet.eligible_capture_ids
DIGEST_SOURCE_MATERIAL_NOT_ELIGIBLE — source_material_id not in packet.eligible_material_ids
DIGEST_TAG_NOT_CONFIRMED            — referenced tag status != confirmed
DIGEST_AGENT_SUGGESTION_LABEL_REQUIRED — agent_suggestion entry missing text
```

Schedule advance rule:

```text
daily  → next_due_at + 1 day (UTC)
weekly → next_due_at + 7 days (UTC)
```

Architecture boundary:

```text
Core does NOT call LLM
Core does NOT install timers
Core does NOT send messages
External schedulers (cron, launchd, agent loops) call `schedule due` and `schedule complete`.
```

## 5E. Feynman Commands (Phase 6D.1 Runtime)

Implemented subcommands:

```text
feynman start    --topic-id <id> --prompt <text> [--digest-id <id>] [--interaction-type <type>]
feynman start    --input <json>
                 # type defaults to explain
                 # topic_id falls back to active topic
                 # digest_id must exist when provided
                 # writes topics/<id>/feynman/<interaction_id>.md

feynman answer   --interaction-id <id> --answer <text>
feynman answer   --input <json>
                 # draft→answered transition
                 # answer must be non-empty

feynman feedback --interaction-id <id> --feedback <text> [--source agent-suggested|user-confirmed]
feynman feedback --input <json>
                 # answered→feedback transition
                 # agent_feedback.verified is hardcoded false

feynman complete --interaction-id <id> [--user-correction <text>]
feynman complete --input <json>
                 # feedback→completed transition
                 # user_correction optional

feynman list     [--topic-id <id>]
                 # falls back to active topic
                 # returns INTERACTION_LIST_SAFE_FIELDS only

feynman get      --interaction-id <id> [--content]
                 # default returns INTERACTION_SUMMARY_FIELDS (booleans + counts)
                 # --content returns INTERACTION_DETAIL_FIELDS (full bodies, opt-in)
```

Error codes:

```text
FEYNMAN_DRAFT_REQUIRED
FEYNMAN_PROMPT_REQUIRED
FEYNMAN_ANSWER_REQUIRED
FEYNMAN_FEEDBACK_REQUIRED
FEYNMAN_INTERACTION_TYPE_INVALID
FEYNMAN_STATUS_REQUIRED / FEYNMAN_STATUS_INVALID
FEYNMAN_INVALID_TRANSITION
FEYNMAN_INTERACTION_NOT_FOUND
FEYNMAN_INTERACTION_ID_REQUIRED
FEYNMAN_DIGEST_NOT_FOUND
FEYNMAN_<SUBCOMMAND>_UNKNOWN_FLAG  # e.g. FEYNMAN_START_UNKNOWN_FLAG
ACTIVE_TOPIC_NOT_SET
```

State machine:

```text
draft → answered → feedback → completed
abandoned (terminal, reserved for future use)
no skip, no backward transitions
```

Privacy boundary:

```text
projectInteractionListedItem   → never includes prompt/learner_response/feedback bodies
projectInteractionSummary      → adds boolean indicators and revision_count
projectInteractionDetail       → opt-in via --content
CLI JSON reports never reveal bodies unless --content is passed
```

## 5F. Export Commands (Phase 6D.1 Runtime)

Implemented subcommands:

```text
export topic   --topic-id <id> [--format markdown|markmap] [--out <relative-path>] [--include-private]
export digest  --digest-id <id> [--format markdown|markmap] [--profile quick-review|topic-summary|shareable-review] [--shareable] [--include-private] [--out <relative-path>]
export feynman --interaction-id <id> [--format markdown|markmap] [--out <relative-path>] [--include-private]
export markmap --topic-id <id> | --digest-id <id> | --interaction-id <id> [--out <relative-path>]
               # exactly one scope required (assertExportScope)
               # markmap is always shareable-safe — refuses --include-private
```

Default output:

```text
topics/<topic-id>/exports/{topic,digest,feynman}-<id>.md
topics/<topic-id>/exports/{topic,digest,feynman}-<id>-markmap.md
```

Error codes:

```text
EXPORT_TOPIC_ID_REQUIRED
EXPORT_DIGEST_ID_REQUIRED
EXPORT_INTERACTION_ID_REQUIRED
EXPORT_SCOPE_REQUIRED       # exactly one of topic/digest/interaction
EXPORT_SCOPE_CONFLICT       # more than one scope provided
EXPORT_PATH_NOT_RELATIVE    # absolute or home-relative paths
EXPORT_PATH_OUTSIDE_DATA_ROOT  # .. segments or symlink escapes
EXPORT_FILE_EXISTS          # no overwrite in v0.1
EXPORT_FORMAT_INVALID       # unknown format or deferred (pdf/png/html/docx)
EXPORT_DIGEST_NOT_FOUND
EXPORT_INTERACTION_NOT_FOUND
MARKMAP_INCLUDE_PRIVATE_FORBIDDEN
EXPORT_<SUBCOMMAND>_UNKNOWN_FLAG  # e.g. EXPORT_TOPIC_UNKNOWN_FLAG
```

Privacy boundary:

```text
default markdown export → hides prompt/learner_response/feedback bodies
--include-private       → reveals bodies; projection records included_private=true
--shareable             → forces shareable-review profile (excludes private notes)
markmap output          → always shareable-safe, refuses --include-private
```

Deferred formats (must fail explicitly):

```text
pdf, png, html, docx → EXPORT_FORMAT_INVALID with details.deferred=true
                     → message points users to --format markdown or --format markmap
```

## 6. Adapter Contract

Agent adapters:

```text
Claude Code
Codex
OpenClaw
WorkBuddy
```

must map natural-language intent to the same Portable Core commands.

Adapters must not invent separate storage formats.

## 7. Fail-Closed Behavior

The future runtime must stop when:

```text
topic is ambiguous
routing confidence is low
target Capture is ambiguous
handwritten OCR is unreviewed
private data would enter shareable output
local config is missing
runtime data path is inside OSS repository
```
