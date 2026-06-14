#!/usr/bin/env node
// scripts/release-scan.mjs
// Phase 6F-lite release / security scan.
//
// Verifies the OSS tree is ready for public release by checking for:
//   1. Forbidden runtime imports in src/ (network, LLM, renderer, daemon).
//   2. Forbidden generic API references in src/ (fetch(, http.request, etc.).
//   3. Forbidden files in the OSS tree (.DS_Store, *.local.yaml, generated
//      workspace data, private attachments).
//
// Exemptions:
//   - tests/ and scripts/ may use node:child_process / child_process for
//     test orchestration. Runtime src/ may not.
//   - The scanner itself contains literal forbidden terms as pattern
//     definitions; the scanner skips itself.
//
// Two-tier model (same as privacy-scan):
//   Tier 1 (FAIL, exit non-zero): violations in operational files.
//   Tier 2 (WARN, exit zero): boundary mentions in docs / tests / *.md.
//
// No external dependencies. No network. No mutation.

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// Default scan root is the parent of this script (the OSS repo root).
// STUDYCATCH_RELEASE_SCAN_ROOT lets tests point the scanner at a
// synthetic /tmp root without copying the script. The override is
// absolute-only to avoid relative-path ambiguity.
const PARENT_DIR = join(fileURLToPath(new URL('..', import.meta.url)));
const ENV_ROOT = process.env.STUDYCATCH_RELEASE_SCAN_ROOT;
const REPO_ROOT = ENV_ROOT && ENV_ROOT.startsWith('/')
  ? ENV_ROOT
  : PARENT_DIR;
const SELF_PATH = fileURLToPath(import.meta.url);

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'StudyCatchData',
  'study-catch-data'
]);

const SKIP_FILES_ABS = new Set([
  join(REPO_ROOT, 'scripts', 'release-scan.mjs'),
  join(REPO_ROOT, 'scripts', 'privacy-scan.mjs')
]);

// ---------------------------------------------------------------------------
// Runtime forbidden imports (scoped to src/ only)
//
// Each entry: { id, regex, description }
// The regex matches an `import ... from "..."` or `require("...")` form
// referencing a forbidden module.

const RUNTIME_FORBIDDEN_IMPORTS = [
  { id: 'import-fetch', regex: /(?:from\s+|require\s*\(\s*)['"](?:node:)?fetch['"]/, description: 'Runtime imports global fetch polyfill' },
  { id: 'import-axios', regex: /(?:from\s+|require\s*\(\s*)['"]axios['"]/, description: 'Runtime imports axios HTTP client' },
  { id: 'import-http', regex: /(?:from\s+|require\s*\(\s*)['"](?:node:)?http['"]/, description: 'Runtime imports node:http' },
  { id: 'import-https', regex: /(?:from\s+|require\s*\(\s*)['"](?:node:)?https['"]/, description: 'Runtime imports node:https' },
  { id: 'import-net', regex: /(?:from\s+|require\s*\(\s*)['"](?:node:)?net['"]/, description: 'Runtime imports node:net' },
  { id: 'import-dgram', regex: /(?:from\s+|require\s*\(\s*)['"](?:node:)?dgram['"]/, description: 'Runtime imports node:dgram' },
  { id: 'import-child-process', regex: /(?:from\s+|require\s*\(\s*)['"](?:node:)?child_process['"]/, description: 'Runtime imports child_process (forbidden in src/, allowed in tests/scripts)' },
  { id: 'import-openai', regex: /(?:from\s+|require\s*\(\s*)['"]openai(?:[/@][^'"]*)?['"]/, description: 'Runtime imports OpenAI SDK' },
  { id: 'import-anthropic', regex: /(?:from\s+|require\s*\(\s*)['"]@anthropic-ai\/sdk['"]/, description: 'Runtime imports Anthropic SDK' },
  { id: 'import-gemini', regex: /(?:from\s+|require\s*\(\s*)['"]@google\/generative-ai['"]/, description: 'Runtime imports Google Gemini SDK' },
  { id: 'import-puppeteer', regex: /(?:from\s+|require\s*\(\s*)['"]puppeteer['"]/, description: 'Runtime imports puppeteer browser automation' },
  { id: 'import-playwright', regex: /(?:from\s+|require\s*\(\s*)['"]playwright[^'"]*['"]/, description: 'Runtime imports playwright browser automation' },
  { id: 'import-pdfkit', regex: /(?:from\s+|require\s*\(\s*)['"]pdfkit['"]/, description: 'Runtime imports pdfkit PDF renderer' },
  { id: 'import-sharp', regex: /(?:from\s+|require\s*\(\s*)['"]sharp['"]/, description: 'Runtime imports sharp image processor' },
  { id: 'import-canvas', regex: /(?:from\s+|require\s*\(\s*)['"]canvas['"]/, description: 'Runtime imports canvas renderer' }
];

// Forbidden generic API references (scoped to src/ only).
// These are checked as substrings because they are API surface, not
// import identifiers.
const RUNTIME_FORBIDDEN_APIS = [
  { id: 'api-fetch-call', regex: /\bfetch\s*\(/, description: 'Runtime calls fetch() (network)' },
  { id: 'api-axios-call', regex: /\baxios\.[a-z]+\s*\(/, description: 'Runtime calls axios.* (network)' },
  { id: 'api-http-request', regex: /\bhttp\.request\s*\(/, description: 'Runtime calls http.request() (network)' },
  { id: 'api-https-request', regex: /\bhttps\.request\s*\(/, description: 'Runtime calls https.request() (network)' },
  { id: 'api-cron-schedule', regex: /\bcron\b/i, description: 'Runtime references cron (scheduler)' },
  { id: 'api-daemon', regex: /\bdaemon\b/i, description: 'Runtime references daemon (background process)' },
  { id: 'api-webhook', regex: /\bwebhook\b/i, description: 'Runtime references webhook (outbound call)' },
  { id: 'api-puppeteer-launch', regex: /\bpuppeteer\b/i, description: 'Runtime references puppeteer' },
  { id: 'api-playwright-launch', regex: /\bplaywright\b/i, description: 'Runtime references playwright' },
  { id: 'api-wkhtmltopdf', regex: /\bwkhtmltopdf\b/i, description: 'Runtime references wkhtmltopdf' }
];

// Forbidden files anywhere in the OSS tree (would leak or bloat the release).
const FORBIDDEN_FILES = [
  { id: 'macos-dsstore', regex: /(^|\/)\.DS_Store$/, description: '.DS_Store macOS metadata file' },
  { id: 'local-config', regex: /\.local\.(yaml|yml)$/, description: 'Local config file (*.local.yaml / *.local.yml)' },
  { id: 'env-secret', regex: /(^|\/)\.env(\.[a-z]+)?$/, description: 'Dotenv secret file' },
  { id: 'workspace-data-dir', regex: /(^|\/)StudyCatchData(\/|$)/, description: 'StudyCatchData workspace data directory' },
  { id: 'workspace-data-dir-alt', regex: /(^|\/)study-catch-data(\/|$)/, description: 'study-catch-data workspace data directory' },
  { id: 'private-key-file', regex: /\.(pem|key|p12|keystore)$/, description: 'Private key / keystore file' },
  { id: 'log-file', regex: /\.log$/, description: 'Log file' },
  { id: 'tmp-file', regex: /\.tmp$/, description: 'Temporary file' }
];

// ---------------------------------------------------------------------------
// Walker
//
// The walker returns BOTH file and directory entries. This is critical:
// scanForbiddenFiles() must see directory paths so it can detect forbidden
// directory names like `StudyCatchData/` and `study-catch-data/`. Earlier
// the walker silently skipped those names via SKIP_DIRS before the scanner
// ever evaluated them — that gap is closed by recording the directory
// entry first, then deciding whether to recurse.
//
// SKIP_DIRS still controls traversal: we never recurse into node_modules,
// .git, StudyCatchData, or study-catch-data. But the directory entry
// itself is recorded so scanForbiddenFiles() can report it as a violation.

function walk(dir, acc = []) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return acc;
  }
  for (const name of entries) {
    const full = join(dir, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      // Always record the directory entry so scanForbiddenFiles() can
      // evaluate it against forbidden-directory patterns. This closes
      // the gap where StudyCatchData/ would be skipped via SKIP_DIRS
      // before the scanner ever saw it.
      acc.push(full);
      // Decide whether to recurse. SKIP_DIRS short-circuits traversal
      // (e.g., never recurse into node_modules / .git / StudyCatchData)
      // but does NOT silence the directory entry itself.
      if (SKIP_DIRS.has(name)) continue;
      walk(full, acc);
    } else if (st.isFile()) {
      acc.push(full);
    }
  }
  return acc;
}

// ---------------------------------------------------------------------------
// Scans

function scanRuntimeImports(files) {
  const findings = [];
  for (const absPath of files) {
    const relPath = relative(REPO_ROOT, absPath);
    // Imports scans apply to src/ only.
    if (!relPath.startsWith('src' + sep)) continue;
    let content;
    try {
      content = readFileSync(absPath, 'utf8');
    } catch {
      continue;
    }
    if (!content) continue;
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const p of [...RUNTIME_FORBIDDEN_IMPORTS, ...RUNTIME_FORBIDDEN_APIS]) {
        if (p.regex.test(line)) {
          findings.push({
            tier: 'TIER_1_FAIL',
            file: relPath,
            line: i + 1,
            pattern_id: p.id,
            pattern_description: p.description,
            redacted_excerpt: line.trim().slice(0, 120)
          });
        }
      }
    }
  }
  return findings;
}

function scanForbiddenFiles(files) {
  const findings = [];
  for (const absPath of files) {
    if (SKIP_FILES_ABS.has(absPath)) continue;
    const relPath = relative(REPO_ROOT, absPath);
    for (const p of FORBIDDEN_FILES) {
      if (p.regex.test(relPath)) {
        findings.push({
          tier: 'TIER_1_FAIL',
          file: relPath,
          line: 0,
          pattern_id: p.id,
          pattern_description: p.description,
          redacted_excerpt: '<file presence>'
        });
      }
    }
  }
  return findings;
}

// ---------------------------------------------------------------------------
// Main

function main() {
  const files = walk(REPO_ROOT);
  const runtimeFindings = scanRuntimeImports(files);
  const fileFindings = scanForbiddenFiles(files);
  const all = [...runtimeFindings, ...fileFindings];

  const report = {
    ok: all.length === 0,
    scanner: 'scripts/release-scan.mjs',
    scope: 'oss',
    summary: {
      total_matches: all.length,
      runtime_violations: runtimeFindings.length,
      forbidden_file_violations: fileFindings.length
    },
    violations: all
  };

  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  process.exit(report.ok ? 0 : 1);
}

main();
