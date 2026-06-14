# Local Workspace Discovery Specification

## Purpose

Define how StudyCatch recognizes existing local material habits and creates default workspaces.

## A. Existing Workspace Mode

Suitable for users who already have:

```text
Obsidian Vault
Markdown folder
Personal wiki
Local document directory
```

Behavior:

```text
user selects a directory
→ StudyCatch reads it read-only
→ generates Mapping Preview
→ does not auto-migrate
→ does not auto-rename
→ does not auto-move files
→ does not modify existing wiki
→ writes local config only after user confirmation
```

Forbidden:

```text
default full-disk scan
auto-scan Home directory
auto-modify user's existing files
```

Mapping Preview content:

```text
detected topic candidates
detected capture candidates
detected material candidates
detected conflicts
proposed routing
→ user must approve before any write
```

## B. StudyCatch Default Mode

Suitable for users without fixed habits.

Creates a minimal default workspace:

```text
StudyCatchData/
├── state/
├── topics/
├── _unrouted/
├── attachments/
├── materials/
├── wiki/
├── exports/
└── reports/
```

This is the zero-config path.

## C. Wiki LLM Starter Mode

Suitable for users who want long-term knowledge accumulation.

Progressive wiki creation:

```text
wiki/
├── SCHEMA.md
├── index.md
├── log.md
├── concepts/
├── entities/
├── comparisons/
└── queries/
```

Wiki must not become a first-use prerequisite.

The user can start with zero wiki content and enable it later.

## Onboarding Decision Tree

```text
first launch
→ ask: do you have an existing notes folder?
  → yes → Existing Workspace Mode (read-only preview)
  → no  → StudyCatch Default Mode

later:
→ user may enable Wiki LLM Starter at any time
→ wiki is opt-in, never mandatory
```

## Read-Only Discovery Contract

```text
scan depth: user-selected root only
file modification: forbidden
file deletion: forbidden
file rename: forbidden
file move: forbidden
config write: only after explicit user confirmation
```

## Config Representation

```yaml
onboarding:
  mode: existing-workspace | studycatch-default | wiki-llm-starter
  existing_workspace_root: null
  wiki_llm_enabled: false
  mapping_preview_path: null
```
