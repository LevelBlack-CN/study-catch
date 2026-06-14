# Privacy Scanner Design

## 1. Purpose

The privacy scanner protects:

```text
OSS repository
shareable exports
staged commits
```

## 2. Scanner Modes

Planned:

```text
study-catch privacy scan --scope oss
study-catch privacy scan --scope shareable
study-catch privacy scan --scope staged
study-catch privacy scan --scope path <path>
```

## 3. Default Detection Categories

Detect:

```text
absolute home-directory paths
private runtime paths
usernames
email-like values
secret-like values
private exploration markers in shareable output
blocked terms from local config
real attachment paths
credential filenames
environment files
```

## 4. Configurable Blocked Terms

Local config may define:

```yaml
privacy:
  blocked_terms:
    - "<private-project-name>"
    - "<private-topic-name>"
  allow_terms:
    - "private"
    - "visibility"
```

Do not place real private terms inside the public example config.

## 5. Shareable Export Rules

Shareable output must exclude:

```text
visibility: private
Private Exploration Notes
absolute local paths
local config
private attachments
pending private relationships
```

## 6. Staged Commit Safety

Before every public commit:

```text
scan staged diff
→ detect unsafe patterns
→ fail closed
→ print safe summary
```

## 7. Report Contract

Example:

```json
{
  "ok": false,
  "scope": "staged",
  "unsafe_match_count": 1,
  "matches": [
    {
      "category": "absolute-path",
      "file": "docs/example.md",
      "line": 10,
      "redacted_excerpt": "~/.../private-file"
    }
  ]
}
```

Reports should redact sensitive excerpts.
