# Phase 6B.2D.4A.8 — Runtime Argument Normalizer Patch

## Purpose

Align handwritten-photo Runtime argument normalization with the frozen public API while preserving temporary and legacy compatibility.

## Canonical Public API

```javascript
importHandwrittenPhoto({
  dataRoot,
  workspacePaths,
  draft,
  now
})
```

## Temporary Positional Compatibility API

```javascript
importHandwrittenPhoto(
  dataRoot,
  workspacePaths,
  draft,
  now
)
```

## Legacy Compatibility

Existing older positional signatures remain temporarily accepted where required by existing callers.

New callers, adapters and examples must use the canonical object-wrapper API.

## Fail-Closed Guard

Object-wrapper calls missing the import payload fail with:

```text
CAPTURE_IMPORT_DRAFT_REQUIRED
```

They must not throw a raw TypeError.

## Disambiguation

```text
argCount === 1 + plain object → wrapper mode
argCount === 4 → four-arg positional mode
otherwise → legacy positional mode
```

## Boundary

This patch does not modify:

- Canonical Capture Storage
- Import Report Projection
- handwritten attachment storage path
- latest handwritten selector
- correction history field naming
- Material Runtime
- PDF Import
- Tags
- Digest
- Renderer
- Mind Map
- Feynman
- Scheduler
- Delivery
- Adapters
