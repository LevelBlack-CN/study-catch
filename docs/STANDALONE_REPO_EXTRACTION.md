# Standalone Repository Extraction Plan

> Status: REQUIRED before any public release.
>
> **Do NOT release from the current nested-untracked OPC location.**
> The `study-catch/` subdirectory currently lives inside the parent OPC
> repository as an **untracked** directory. A public release must come
> from a clean, dedicated Git repository that does not carry parent-OPC
> history, parent-OPC files, parent-OPC private data, or parent-OPC
> paths.

## 0. Why this plan exists

Public-clone users expect a clean repository: clone, install, test,
demo. If the public repo carries any parent-OPC content, that content
becomes part of the public record. This plan guards against three
classes of leakage:

- Parent-OPC **Git history** (commits, blobs, trees from the parent repo)
- Parent-OPC **working files** (`.claude/`, sibling project directories,
  developer-local configs)
- Parent-OPC **paths** (real `/Users/<name>/…` paths in operational
  files)

The steps below produce a repository that contains **only** StudyCatch
public files with a **fresh** Git history.

## 1. Create a clean target directory outside OPC

Choose a path that is **not** inside the OPC workspace and **not**
inside any other Git repository. For example:

```bash
mkdir -p ~/repos/studycatch-oss
cd       ~/repos/studycatch-oss
```

Do not reuse the source directory. Do not `git clone` the parent OPC
repo and then strip files — that carries history.

## 2. Copy only StudyCatch public files

Use `rsync` with explicit excludes to copy the OSS surface from the
source directory into the clean target. The exclude list below is the
**minimum** required set; `scripts/fresh-clone-check.sh` ships the same
list and can be cross-checked.

```bash
SRC="/Users/<dev>/OPC/50 Research&Development/study-catch"
DST="$PWD"

rsync -a \
  --exclude 'node_modules/' \
  --exclude '.git/' \
  --exclude 'StudyCatchData/' \
  --exclude 'study-catch-data/' \
  --exclude '*.local.yaml' \
  --exclude '*.local.yml' \
  --exclude '.DS_Store' \
  --exclude '.env' \
  --exclude '.env.*' \
  --exclude 'data/' \
  --exclude 'private/' \
  --exclude 'runtime-data/' \
  --exclude 'logs/' \
  --exclude '*.log' \
  --exclude '*.tmp' \
  --exclude '*.cache' \
  --exclude '.vscode/' \
  --exclude '.idea/' \
  "${SRC}/" "${DST}/"
```

Notes:

- `--exclude '.git/'` is **mandatory**. Never copy parent-OPC Git
  objects, even if the source appears clean.
- `--exclude 'StudyCatchData/'` and `--exclude 'study-catch-data/'` are
  **mandatory**. The OSS repo must not contain real workspace data.
- `*.local.yaml` / `*.local.yml` are developer-local config overrides
  and must not ship.

## 3. Exclude private / generated / local files

After the rsync, run a defense-in-depth pass to nuke anything that
slipped through:

```bash
find . -name '.DS_Store' -delete
find . -name '*.local.yaml' -delete
find . -name '*.local.yml' -delete
find . -name '.env' -delete
rm -rf ./node_modules
rm -rf ./.git
rm -rf ./StudyCatchData
rm -rf ./study-catch-data
rm -rf ./data
rm -rf ./private
rm -rf ./runtime-data
rm -rf ./logs
```

Then verify no StudyCatch workspace data was carried over:

```bash
ls -la
find . -type d -name 'StudyCatchData' -o -name 'study-catch-data'
```

Both commands should print nothing relevant (no data-root directories,
no `.git`, no `node_modules`).

## 4. Initialize a NEW Git repository

Inside the clean target:

```bash
git init
git branch -M main
```

Do **not**:

- `git clone` the parent OPC repo (carries history)
- `git subtree split` (carries history, even if filtered)
- `git filter-repo` on the parent repo (carries the parent's commit
  graph)

The history of the standalone repo starts here. The initial public
commit is the baseline.

## 5. Run the full test gate

```bash
npm install --no-audit --no-fund
npm run test:review-loop
npm run test:feynman-export
npm test
```

All gates must pass at the documented baseline. Test counts must never
go DOWN from the previous release.

## 6. Run the synthetic demo gate

```bash
npm run demo:e2e
```

This creates a `/tmp/studycatch-demo-*` workspace, walks the full
lifecycle against synthetic materials only, and prints the 20 status
codes. All twenty must succeed.

## 7. Run the privacy scan and the release scan

```bash
npm run scan:privacy   # must exit 0
npm run scan:release   # must exit 0
```

Both scans run against the freshly-extracted repository, not the
source. If either scan reports Tier-1 findings, **stop and sanitize**
before proceeding. If Tier-2 advisories remain, each must be reviewed
and either resolved or explicitly accepted.

## 8. Confirm no private data

Run a manual spot check in addition to the scanners:

- [ ] `grep -RIn 'learning-loop' .` returns nothing operational
- [ ] `grep -RIn 'Nature Studio' .` returns nothing
- [ ] `grep -RIn '/Users/' .` returns only template / placeholder
      occurrences inside docs (never real names)
- [ ] No `.local.yaml`, no `.env`, no `.pem`, no `.key`, no `.log`,
      no `.tmp` files anywhere in the tree
- [ ] No `StudyCatchData/` or `study-catch-data/` directory present
- [ ] No real capture / material / digest content under
      `demo/synthetic-materials/` (only synthetic content)

If any of these fail, stop, sanitize, re-run from step 2.

## 9. Commit the initial public OSS baseline

```bash
git add .
git status              # eyeball the file list
git commit -m "Initial public OSS baseline — StudyCatch v0.1

Apache-2.0 licensed. Local-first, Markdown-first, headless-first.
Tests, demo, privacy scan, release scan all green on a fresh clone.
"
```

Before committing, eyeball `git status` for unexpected files. If any
file with a real `/Users/<name>/…` path appears, sanitize or remove
it before committing.

## 10. Create the GitHub repository

```bash
gh repo create studycatch --public --source=. --remote=origin --push
```

Or, if `gh` is not available:

1. Create an empty public repository `studycatch` on GitHub **without**
   initializing it (no README, no LICENSE — those already exist in the
   baseline commit).
2. Add the remote:

   ```bash
   git remote add origin git@github.com:<user>/studycatch.git
   git push -u origin main
   ```

After the push:

- Verify the GitHub web UI shows the expected file tree (no `node_modules/`,
  no `StudyCatchData/`, no `.git/` leak — which is impossible anyway, but
  the sanity check is free).
- Verify `LICENSE`, `README.md`, `SKILL.md`, `package.json` are at the
  repo root.
- Verify `npm run scan:privacy` and `npm run scan:release` exit 0 when
  run against the pushed state.

## 11. Post-extraction invariants

Once the standalone repo exists, the source directory inside OPC is
**no longer the release source**. All future v0.1.x releases flow from
the standalone repo. Updates to the source directory are mirrored to
the standalone repo via the same rsync + commit process, never via a
parent-OPC push.

```text
Source-of-truth for releases:   ~/repos/studycatch-oss  (standalone repo)
Source-of-truth for development: OPC/50 Research&Development/study-catch/
```

The two are kept in sync by re-running steps 2–9 for every release.
Never push the OPC parent repo as the public StudyCatch repository.
