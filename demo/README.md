# StudyCatch Demo Workspace

This directory holds **fully synthetic** demo materials for the public StudyCatch
quickstart. Nothing here is real learning content. It exists so that a first-time
user can clone the repo and run a complete local demo in `/tmp` without producing
any of their own content yet.

## What's inside

```text
demo/
├── README.md                          (this file)
└── synthetic-materials/
    ├── plant-observation.md           (synthetic Markdown capture / material)
    ├── stone-composition.txt          (synthetic plain-text material)
    └── sample-image-placeholder.txt   (placeholder for an image attachment)
```

Every file is intentionally generic. None of the content references real people,
real projects, real paths, or any private workspace.

## How to use this demo

Run the end-to-end demo script. It will create a workspace under `/tmp`, ingest
these synthetic materials, run the Feynman loop once, and export Markdown +
Markmap output — all on synthetic data only.

From the repository root:

```bash
npm run demo:e2e
```

Or, if you want to clean up the generated workspace afterwards:

```bash
npm run demo:e2e -- --cleanup
```

The script never reads, writes, or references any directory outside `/tmp`.

## What this demo is NOT

- Not a benchmark.
- Not a tutorial dataset for any real subject.
- Not a sample of any real user's learning data.
- Not an example of correct domain knowledge — the content is intentionally
  generic so it can be safely published.

## Adding your own demo content

If you fork or repurpose this demo, replace the synthetic files in
`synthetic-materials/` with your own content **before** publishing. Never put
real learning data into this folder — keep real data outside the OSS repository,
in a separate local data root that StudyCatch manages via its `--config` flag.
