# Config Loader Design

## 1. Config Resolution Order

Future runtime resolves configuration in this order:

```text
1. CLI --config <path>
2. STUDYCATCH_CONFIG environment variable
3. ./study-catch.config.local.yaml
4. ~/.config/study-catch/config.yaml
```

If no config can be found:

```text
STOP
CONFIG_NOT_FOUND
```

## 2. Required Validation

Config loader must reject:

```text
missing data_root
data_root inside OSS repository
unknown storage mode
unknown adapter key
unknown Digest profile
invalid schedule shape
invalid export format
unknown content type
```

## 3. Path Expansion

Support:

```text
~
relative paths
absolute paths
```

Rules:

1. Resolve paths deterministically.
2. Normalize before validation.
3. Reject path traversal outside allowed roots.
4. Reject runtime data path inside OSS root.
5. Do not log sensitive absolute paths in shareable reports.

## 4. Adapter Multi-Select

Allowed adapter keys:

```text
claude_code
codex
openclaw
workbuddy
portable_core_only
```

Multiple adapters may be enabled.

Rules:

1. No single adapter is mandatory.
2. `portable_core_only` may coexist with other adapters.
3. Unknown adapter keys must fail closed.
4. Adapters do not alter canonical storage format.

## 5. Local Config

The Setup Wizard will generate:

```text
study-catch.config.local.yaml
```

This file must remain gitignored.

## 6. YAML Dependency Decision

Phase 6B.2 may evaluate one minimal YAML parser dependency.

Do not implement a partial custom YAML parser.

Candidate requirement:

```text
single-purpose YAML parser
small dependency footprint
ESM-compatible
maintained
```

No dependency is installed during Phase 6B.1.
