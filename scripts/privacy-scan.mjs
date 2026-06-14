#!/usr/bin/env node
// scripts/privacy-scan.mjs
// Phase 6E-lite privacy scanner.
//
// Scans the OSS tree for forbidden patterns that would leak private data
// or private project references into the public repository.
//
// Two-tier model:
//   Tier 1 (FAIL, exit non-zero): forbidden pattern in operational files
//           (src/, scripts/, demo/, package.json).
//   Tier 2 (WARN, exit zero):     same pattern in docs / tests / *.md where
//           the pattern may legitimately appear inside a boundary statement
//           ("do not reference X"). The scanner prints these for human review
//           but does not fail.
//
// The scanner never reads outside the OSS repo. No network. No deps beyond
// Node built-ins.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(fileURLToPath(new URL('..', import.meta.url)));

// ---------------------------------------------------------------------------

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'StudyCatchData',
  'study-catch-data'
]);

// Files that are exempted entirely because they legitimately contain the
// literal patterns they scan for, or because they are test fixtures that
// exercise the privacy boundary by design.
const SKIP_FILES_ABS = new Set([
  // The scanner itself — contains the literal forbidden strings as pattern
  // definitions.
  join(REPO_ROOT, 'scripts', 'privacy-scan.mjs')
]);

// Tier-1: source / operational files. Zero tolerance for forbidden patterns.
function isTier1(relPath) {
  const parts = relPath.split(sep);
  if (parts[0] === 'src') return true;
  if (parts[0] === 'scripts') return true;
  if (parts[0] === 'demo') return true;
  if (relPath === 'package.json') return true;
  if (relPath === 'package-lock.json') return true;
  return false;
}

// Tier-2: docs / tests / *.md. Boundary mentions allowed; test fixtures
// using the privacy sentinel by design are allowed.
function isTier2(relPath) {
  if (relPath.endsWith('.md')) return true;
  const parts = relPath.split(sep);
  if (parts[0] === 'docs') return true;
  if (parts[0] === 'tests') return true;
  if (parts[0] === 'adapters') return true;
  if (parts[0] === 'examples') return true;
  if (parts[0] === 'installers') return true;
  if (parts[0] === 'config') return true;
  return false;
}

function isTestFile(relPath) {
  return relPath.startsWith('tests' + sep);
}

// ---------------------------------------------------------------------------
// Pattern catalog. Patterns are deliberately narrow to avoid false positives
// from common Node.js idioms (process.env, spread operators, etc.).

const PATTERNS = [
  {
    id: 'absolute-home-path',
    description: 'Real user home path embedded in repo',
    // Match /Users/<name>/ but not /Users/<placeholder>/ (template docs).
    regex: /\/Users\/[a-zA-Z][a-zA-Z0-9._-]*[\/\s"')](?![<])/,
    appliesToTests: true
  },
  {
    id: 'private-prototype-name',
    description: 'Reference to private prototype workspace learning-loop',
    regex: /\blearning-loop\b|\blearning_loop\b/,
    appliesToTests: true
  },
  {
    id: 'private-project-nature-studio',
    description: 'Reference to private Nature Studio project',
    regex: /\bNature[ _-]?Studio\b|\bnature-studio\b|\bNatureEnvironmentStudio\b|\bnature-environment-studio\b/i,
    appliesToTests: true
  },
  {
    id: 'private-notes-leak',
    description: 'private_notes sentinel in non-spec context',
    regex: /private_notes:\s*[^\s<][^\n]{4,}/,
    // Test fixtures legitimately use `private_notes: ['...']` to verify
    // projection boundary. They are not leaks.
    appliesToTests: false
  }
];

// Allow-list of contexts where Tier-2 mentions are documented boundary
// statements, not leaks. Matched against the surrounding ~3-line window.
const BOUNDARY_CONTEXT = [
  /do\s+not\s+(reference|read|write|include|use|access)/i,
  /must\s+not\s+(reference|read|write|include|use|access|contain|leak|appear)/i,
  /never\s+(reference|read|write|include|use|access|leak|appear)/i,
  /forbidden|forbid/i,
  /not\s+(reference|read|write|include|access|leak|appear)/i,
  /no\s+(reference|read|write|access|leak|appearance)/i,
  /prohibited|prohibit/i,
  /excluded?|exclude/i,
  /boundary/i,
  /leak/i,
  /privacy/i,
  /outside\s+the\s+(oss\s+)?repo/i,
  /private\s+(learning-loop|prototype|workspace|content|data|material)/i,
  /scan/i,
  /grep/i
];

function isBoundaryContext(lineWindow) {
  return BOUNDARY_CONTEXT.some(re => re.test(lineWindow));
}

// ---------------------------------------------------------------------------
// Walker

function walk(dir, acc = []) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return acc;
  }
  for (const name of entries) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      walk(full, acc);
    } else if (st.isFile()) {
      acc.push(full);
    }
  }
  return acc;
}

// ---------------------------------------------------------------------------
// Main

function scan() {
  const files = walk(REPO_ROOT);
  const findings = [];

  for (const absPath of files) {
    if (SKIP_FILES_ABS.has(absPath)) continue;
    const relPath = relative(REPO_ROOT, absPath);

    const tier1 = isTier1(relPath);
    const tier2 = isTier2(relPath);
    if (!tier1 && !tier2) continue;

    let content;
    try {
      content = readFileSync(absPath, 'utf8');
    } catch {
      continue;
    }
    if (!content) continue;

    const inTest = isTestFile(relPath);
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const p of PATTERNS) {
        if (inTest && !p.appliesToTests) continue;
        const match = p.regex.exec(line);
        if (!match) continue;

        // Tier-2 boundary context carve-out: if the line or its immediate
        // neighbors are clearly documenting the boundary, the match is a
        // reviewed mention, not a leak.
        let window = line;
        if (i > 0) window = lines[i - 1] + ' | ' + window;
        if (i < lines.length - 1) window = window + ' | ' + lines[i + 1];

        if (tier2 && isBoundaryContext(window)) {
          continue;
        }

        // Redact: never echo the actual matched text in the public report.
        const redacted = line
          .replace(/\/Users\/[a-zA-Z0-9._-]+/g, '/Users/<redacted>')
          .replace(/\blearning-loop\b|\blearning_loop\b/g, '<redacted-prototype>')
          .replace(/\bNature[ _-]?Studio\b|\bnature-studio\b/gi, '<redacted-project>')
          .slice(0, 120);

        findings.push({
          tier: tier1 ? 'TIER_1_FAIL' : 'TIER_2_WARN',
          file: relPath,
          line: i + 1,
          pattern_id: p.id,
          pattern_description: p.description,
          redacted_excerpt: redacted
        });
      }
    }
  }

  return findings;
}

function formatReport(findings) {
  const tier1 = findings.filter(f => f.tier === 'TIER_1_FAIL');
  const tier2 = findings.filter(f => f.tier === 'TIER_2_WARN');

  return {
    ok: tier1.length === 0,
    scanner: 'scripts/privacy-scan.mjs',
    scope: 'oss',
    summary: {
      total_matches: findings.length,
      tier_1_fail_count: tier1.length,
      tier_2_warn_count: tier2.length
    },
    tier_1_failures: tier1,
    tier_2_warnings: tier2
  };
}

function main() {
  const findings = scan();
  const report = formatReport(findings);

  process.stdout.write(JSON.stringify(report, null, 2) + '\n');

  if (report.tier_2_warnings.length > 0) {
    process.stderr.write(
      `\n[privacy-scan] ${report.tier_2_warnings.length} tier-2 warning(s) ` +
      `need human review (see JSON above). Exit code is 0 unless tier-1 fails.\n`
    );
  }

  process.exit(report.ok ? 0 : 1);
}

main();
