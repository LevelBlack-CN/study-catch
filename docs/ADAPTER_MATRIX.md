# Adapter Matrix

## Runtime Selection

Adapters are optional and may be enabled together.

| Adapter | Role | Desktop Capture | File Import | Mobile Capture | Scheduled Review | Delivery Push | Status |
|---|---|---:|---:|---:|---:|---:|---|
| Portable Core Only | Deterministic local runtime | planned | planned | no | planned | local only | planned |
| Claude Code | Desktop Agent adapter | planned | planned | indirect | planned | local only | planned |
| Codex | Desktop Agent adapter | planned | planned | indirect | planned | local only | planned |
| OpenClaw | Agent / channel adapter | planned | planned | planned | planned | planned | planned |
| WorkBuddy | Desktop + mobile adapter | planned | planned | planned | planned | planned | planned |

## WorkBuddy Planned Capabilities

```text
planned mobile text capture
planned voice transcript capture
planned handwritten photo capture
planned mobile file import
planned PDF intake
planned messaging-app file intake
planned cloud document reference intake
```

Direct messaging-bot attachment support:

```text
requires separate probe
must not be promised before validation
```

## Adapter Principles

1. Adapters are optional.
2. Multiple adapters may be enabled together.
3. All adapters call the same Portable Core.
4. No adapter stores private runtime data in the OSS repository.
5. Adapter-specific installation paths must be verified during implementation.
6. Do not assume a single universal Skill directory.
