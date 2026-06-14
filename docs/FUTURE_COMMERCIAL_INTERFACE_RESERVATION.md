# Future Commercial Interface Reservation

## Principle

```text
v0.1 user experience must not be complicated by commercial reservations.
```

## Core Runtime Boundary

```text
StudyCatch Core
→ open-source headless runtime
→ local-first
→ Markdown canonical
→ no mandatory cloud
→ no mandatory account
```

## Reserved Interfaces (Not Implemented)

```text
Core Runtime Boundary
Adapter Contract
Channel Capability Contract
Channel Event Contract
Digest Revision Contract
Review Projection Contract
Workspace Mapping Contract
Sync Interface Stub
Studio Interface Stub
Relay Interface Stub
Brand Boundary
Contribution Boundary
```

## Future Products

```text
StudyCatch Studio
→ Future Optional UI
→ independent boundary
→ current status: not implemented

StudyCatch Relay
→ Future Optional Sync / Hosted Service
→ independent boundary
→ current status: not implemented
```

## Sync Interface Stub

```text
direction: local → remote (opt-in)
trigger: user-initiated
conflict resolution: TBD
encryption: TBD
```

Contract reserved, not implemented.

## Studio Interface Stub

```text
reads from: local Markdown workspace
writes to: nothing (read-only projection)
rendering: local process
cloud dependency: none
```

Contract reserved, not implemented.

## Relay Interface Stub

```text
hosted sync: optional
multi-device: optional
collaboration: optional
pricing: TBD
```

Contract reserved, not implemented.

## Commercial Strategy

```text
Path 3:
  official ecosystem
  verified adapters
  compatible registry

Path 4:
  canonical repository
  brand
  content
  templates
  de-facto standard
```

Not dependent on:

```text
secret algorithms
non-copyable code
preemptive SaaS construction
```

## Brand Boundary

```text
StudyCatch name, logo, visual identity
→ brand assets reserved
→ usage policy: TBD before public release
```

## Contribution Boundary

```text
open-source contributions: welcome after license decision
contributor license agreement: TBD
code review: required
security review: required for core runtime
```

## License

```text
status: TBD
decision gate: separate License Decision Gate before public release
```

Do not add a LICENSE file until the license is confirmed.

## Boundary

This document reserves interfaces only.

It does not implement:

```text
Sync Runtime
Studio UI
Relay Service
Payment System
Account System
Authentication
Cloud Infrastructure
```
