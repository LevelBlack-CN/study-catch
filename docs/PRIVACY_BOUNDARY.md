# Privacy Boundary

## Public OSS Repository

Allowed:

- source code
- templates
- generic docs
- example config
- synthetic fixtures
- fictional demo topics
- fictional images
- tests

Forbidden:

- real learning topics
- real captures
- real digests
- real handwritten photos
- real absolute paths
- usernames
- private project names
- private attachments
- private HTML learning plans
- private Wiki content
- internal business exploration
- credentials
- tokens
- personal notes

## Runtime Data

Private runtime data must live outside the OSS repository.

## Local Config

Use:

`study-catch.config.local.yaml`

Never commit it.

## Source Boundary

Agent-added suggestions must remain distinguishable from user-derived content.

## Private Exploration

Private exploration notes may exist in local runtime data but must never be included in public fixtures.

## Commit Safety

Before every commit:

1. Inspect staged diff.
2. Search staged files for absolute paths.
3. Search staged files for usernames.
4. Search staged files for private project names.
5. Search staged files for real capture IDs and digest IDs.
6. Search staged files for attachment paths.
7. Confirm that only synthetic demo content is included.
8. Stop immediately if any private content is detected.
