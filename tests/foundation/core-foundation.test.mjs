import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync, symlinkSync } from 'node:fs';
import { join, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { stringify as stringifyYaml } from 'yaml';

import { parseYamlObject, stringifyYamlObject, sortObjectKeysDeep } from '../../src/lib/yaml-safe.mjs';
import { assertSafeRelativePath, resolveInsideRoot, redactAbsolutePath } from '../../src/lib/paths.mjs';
import {
  DEFAULT_WORKSPACE_DIRECTORIES,
  WORKSPACE_DIRS,
  normalizeWorkspaceConfig,
  resolveWorkspacePaths,
  ensureWorkspaceDirs
} from '../../src/lib/workspace-paths.mjs';
import { parseMarkdownDocument, serializeMarkdownDocument, parseFrontmatter, stringifyFrontmatter } from '../../src/lib/markdown-frontmatter.mjs';
import { atomicWriteUtf8, atomicWriteJson, assertNoSymlinkEscape } from '../../src/lib/atomic-write.mjs';
import { readCanonicalMarkdown, writeCanonicalMarkdown } from '../../src/lib/canonical-markdown.mjs';
import { loadConfig } from '../../src/lib/config-loader.mjs';

function makeTemp() {
  return mkdtempSync(join(tmpdir(), 'sc-found-'));
}

function makeSyntheticConfig(dataRoot, extra = {}) {
  return { version: 1, workspace: { data_root: dataRoot, ...extra } };
}

function writeConfig(tmp, config) {
  const p = join(tmp, 'study-catch.config.local.yaml');
  writeFileSync(p, stringifyYaml(config), 'utf8');
  return p;
}

// ─── yaml-safe ─────────────────────────────────────────────

describe('yaml-safe: parseYamlObject', () => {
  it('parses valid YAML object', () => {
    const obj = parseYamlObject('key: value\n');
    assert.deepEqual(obj, { key: 'value' });
  });

  it('rejects null result', () => {
    assert.throws(() => parseYamlObject('null'), (e) => e.code === 'CONFIG_YAML_INVALID');
  });

  it('rejects array result', () => {
    assert.throws(() => parseYamlObject('- a\n- b\n'), (e) => e.code === 'CONFIG_YAML_INVALID');
  });

  it('rejects scalar result', () => {
    assert.throws(() => parseYamlObject('42\n'), (e) => e.code === 'CONFIG_YAML_INVALID');
  });

  it('rejects invalid YAML syntax', () => {
    assert.throws(() => parseYamlObject('broken: [1, 2\n'), (e) => e.code === 'CONFIG_YAML_INVALID');
  });

  it('uses custom error code', () => {
    assert.throws(() => parseYamlObject('null', 'CUSTOM_ERR'), (e) => e.code === 'CUSTOM_ERR');
  });
});

describe('yaml-safe: stringifyYamlObject', () => {
  it('produces deterministic sorted YAML', () => {
    const result = stringifyYamlObject({ z: 1, a: 2 });
    assert.ok(typeof result === 'string');
    const aIdx = result.indexOf('a:');
    const zIdx = result.indexOf('z:');
    assert.ok(aIdx < zIdx, 'sorted key order');
  });

  it('rejects non-object top-level', () => {
    assert.throws(() => stringifyYamlObject(null), (e) => e.code === 'YAML_OBJECT_REQUIRED');
  });

  it('rejects array top-level', () => {
    assert.throws(() => stringifyYamlObject([1, 2]), (e) => e.code === 'YAML_OBJECT_REQUIRED');
  });

  it('outputs LF endings', () => {
    const result = stringifyYamlObject({ x: 1 });
    assert.ok(!result.includes('\r'), 'no CRLF');
    assert.ok(result.endsWith('\n'), 'ends with LF');
  });
});

describe('yaml-safe: sortObjectKeysDeep', () => {
  it('recursively sorts objects', () => {
    const input = { z: 1, a: { c: 3, b: 2 } };
    const result = sortObjectKeysDeep(input);
    assert.deepEqual(Object.keys(result), ['a', 'z']);
    assert.deepEqual(Object.keys(result.a), ['b', 'c']);
  });

  it('preserves array order', () => {
    const input = { items: ['z', 'a', 'm'] };
    const result = sortObjectKeysDeep(input);
    assert.deepEqual(result.items, ['z', 'a', 'm']);
  });

  it('does not mutate input', () => {
    const input = { z: 1, a: 2 };
    const keysBefore = Object.keys(input);
    sortObjectKeysDeep(input);
    assert.deepEqual(Object.keys(input), keysBefore);
  });

  it('handles primitives', () => {
    assert.equal(sortObjectKeysDeep('hello'), 'hello');
    assert.equal(sortObjectKeysDeep(42), 42);
    assert.equal(sortObjectKeysDeep(null), null);
  });
});

// ─── ALIGN-001 to ALIGN-003: yaml-safe canonical exports ──

describe('ALIGN: yaml-safe canonical exports', () => {
  it('ALIGN-001: exports parseYamlObject', () => {
    assert.equal(typeof parseYamlObject, 'function');
  });

  it('ALIGN-002: exports stringifyYamlObject', () => {
    assert.equal(typeof stringifyYamlObject, 'function');
  });

  it('ALIGN-003: exports sortObjectKeysDeep', () => {
    assert.equal(typeof sortObjectKeysDeep, 'function');
  });
});

// ─── paths additions ───────────────────────────────────────

describe('paths: assertSafeRelativePath', () => {
  it('accepts simple relative path', () => {
    assert.doesNotThrow(() => assertSafeRelativePath('topics/abc', 'E'));
  });

  it('rejects path with ..', () => {
    assert.throws(() => assertSafeRelativePath('../etc/passwd', 'E'), (e) => e.code === 'E');
  });

  it('rejects absolute path', () => {
    assert.throws(() => assertSafeRelativePath('/etc/passwd', 'E'), (e) => e.code === 'E');
  });

  it('rejects null bytes', () => {
    assert.throws(() => assertSafeRelativePath('foo\0bar', 'E'), (e) => e.code === 'E');
  });

  it('rejects empty string', () => {
    assert.throws(() => assertSafeRelativePath('', 'E'), (e) => e.code === 'E');
  });

  it('rejects non-string', () => {
    assert.throws(() => assertSafeRelativePath(123, 'E'), (e) => e.code === 'E');
  });
});

describe('paths: resolveInsideRoot', () => {
  it('resolves inside root', () => {
    const tmp = makeTemp();
    try {
      const result = resolveInsideRoot(tmp, 'topics/abc', 'E');
      assert.equal(result, join(tmp, 'topics/abc'));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('rejects traversal', () => {
    const tmp = makeTemp();
    try {
      assert.throws(() => resolveInsideRoot(tmp, '../../etc', 'E'), (e) => e.code === 'E');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('paths: redactAbsolutePath', () => {
  it('strips root prefix', () => {
    const result = redactAbsolutePath('/data/topics/abc', '/data');
    assert.equal(result, '/topics/abc');
  });

  it('returns / for root itself', () => {
    assert.equal(redactAbsolutePath('/data', '/data'), '/');
  });

  it('returns unchanged if not inside root', () => {
    assert.equal(redactAbsolutePath('/other/path', '/data'), '/other/path');
  });
});

// ─── workspace-paths ───────────────────────────────────────

describe('ALIGN: workspace-paths canonical exports', () => {
  it('ALIGN-005: exports DEFAULT_WORKSPACE_DIRECTORIES', () => {
    assert.ok(DEFAULT_WORKSPACE_DIRECTORIES);
    assert.equal(typeof DEFAULT_WORKSPACE_DIRECTORIES, 'object');
  });

  it('ALIGN-006: exports normalizeWorkspaceConfig', () => {
    assert.equal(typeof normalizeWorkspaceConfig, 'function');
  });
});

describe('workspace-paths: DEFAULT_WORKSPACE_DIRECTORIES', () => {
  it('ALIGN-007: has exact canonical keys', () => {
    const keys = Object.keys(DEFAULT_WORKSPACE_DIRECTORIES);
    assert.deepEqual(keys, ['topics_dir', 'unrouted_dir', 'attachments_dir', 'exports_dir', 'reports_dir', 'state_dir']);
  });

  it('workspace root count is 6', () => {
    assert.equal(Object.keys(DEFAULT_WORKSPACE_DIRECTORIES).length, 6);
  });

  it('ALIGN-008: no captures in root defaults', () => {
    const vals = Object.values(DEFAULT_WORKSPACE_DIRECTORIES);
    assert.ok(!vals.includes('captures'));
  });

  it('ALIGN-009: no materials in root defaults', () => {
    const vals = Object.values(DEFAULT_WORKSPACE_DIRECTORIES);
    assert.ok(!vals.includes('materials'));
  });

  it('ALIGN-010: no tags in root defaults', () => {
    const vals = Object.values(DEFAULT_WORKSPACE_DIRECTORIES);
    assert.ok(!vals.includes('tags'));
  });

  it('ALIGN-011: no indexes in root defaults', () => {
    const vals = Object.values(DEFAULT_WORKSPACE_DIRECTORIES);
    assert.ok(!vals.includes('indexes'));
  });

  it('ALIGN-012: no digests in root defaults', () => {
    const vals = Object.values(DEFAULT_WORKSPACE_DIRECTORIES);
    assert.ok(!vals.includes('digests'));
  });
});

describe('workspace-paths: normalizeWorkspaceConfig', () => {
  it('ALIGN-013: applies canonical defaults', () => {
    const result = normalizeWorkspaceConfig();
    assert.equal(result.topics_dir, 'topics');
    assert.equal(result.unrouted_dir, '_unrouted');
    assert.equal(result.attachments_dir, 'attachments');
    assert.equal(result.exports_dir, 'exports');
    assert.equal(result.reports_dir, 'reports');
  });

  it('ALIGN-014: preserves safe custom relative paths', () => {
    const result = normalizeWorkspaceConfig({ topics_dir: 'my-topics' });
    assert.equal(result.topics_dir, 'my-topics');
    assert.equal(result.unrouted_dir, '_unrouted');
  });

  it('ALIGN-015: rejects traversal', () => {
    assert.throws(() => normalizeWorkspaceConfig({ topics_dir: '../etc' }), (e) => e.code === 'WORKSPACE_DIR_TRAVERSAL');
  });

  it('rejects absolute path', () => {
    assert.throws(() => normalizeWorkspaceConfig({ topics_dir: '/absolute' }), (e) => e.code === 'WORKSPACE_DIR_TRAVERSAL');
  });

  it('rejects non-string', () => {
    assert.throws(() => normalizeWorkspaceConfig({ topics_dir: 123 }), (e) => e.code === 'WORKSPACE_DIR_INVALID');
  });

  it('rejects empty string', () => {
    assert.throws(() => normalizeWorkspaceConfig({ topics_dir: '' }), (e) => e.code === 'WORKSPACE_DIR_INVALID');
  });
});

describe('workspace-paths: resolveWorkspacePaths', () => {
  it('returns relative and absolute paths', () => {
    const result = resolveWorkspacePaths('/data');
    assert.ok(result.relative);
    assert.ok(result.absolute);
    assert.equal(result.relative.topics, 'topics');
    assert.ok(result.absolute.topicsDir.startsWith('/data' + sep));
  });
});

describe('workspace-paths: ensureWorkspaceDirs', () => {
  it('creates missing directories', () => {
    const tmp = makeTemp();
    try {
      const created = ensureWorkspaceDirs(tmp);
      assert.ok(created.length > 0);
      for (const dir of Object.values(DEFAULT_WORKSPACE_DIRECTORIES)) {
        assert.ok(existsSync(join(tmp, dir)), `Missing ${dir}`);
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('returns empty on second call', () => {
    const tmp = makeTemp();
    try {
      ensureWorkspaceDirs(tmp);
      const created = ensureWorkspaceDirs(tmp);
      assert.equal(created.length, 0);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

// ─── markdown-frontmatter ──────────────────────────────────

describe('ALIGN: markdown-frontmatter canonical exports', () => {
  it('ALIGN-016: exports parseMarkdownDocument', () => {
    assert.equal(typeof parseMarkdownDocument, 'function');
  });

  it('ALIGN-017: exports serializeMarkdownDocument', () => {
    assert.equal(typeof serializeMarkdownDocument, 'function');
  });
});

describe('frontmatter: parseMarkdownDocument', () => {
  it('parses valid frontmatter + body', () => {
    const text = '---\nid: abc\n---\nHello world\n';
    const { frontmatter, body } = parseMarkdownDocument(text);
    assert.equal(frontmatter.id, 'abc');
    assert.equal(body, 'Hello world\n');
  });

  it('returns empty frontmatter for no delimiter', () => {
    const { frontmatter, body } = parseMarkdownDocument('Just text\n');
    assert.deepEqual(frontmatter, {});
    assert.equal(body, 'Just text\n');
  });

  it('handles empty body', () => {
    const text = '---\nid: abc\n---\n';
    const { frontmatter, body } = parseMarkdownDocument(text);
    assert.equal(frontmatter.id, 'abc');
    assert.equal(body, '');
  });

  it('rejects unclosed frontmatter', () => {
    assert.throws(() => parseMarkdownDocument('---\nid: abc\n'), (e) => e.code === 'FRONTMATTER_PARSE_ERROR');
  });

  it('rejects non-string input', () => {
    assert.throws(() => parseMarkdownDocument(42), (e) => e.code === 'FRONTMATTER_PARSE_ERROR');
  });

  it('preserves multiline body', () => {
    const text = '---\nid: abc\n---\nLine 1\nLine 2\n';
    const { body } = parseMarkdownDocument(text);
    assert.ok(body.includes('Line 1'));
    assert.ok(body.includes('Line 2'));
  });

  it('normalizes CRLF to LF', () => {
    const text = '---\r\nid: abc\r\n---\r\nBody\r\n';
    const { frontmatter, body } = parseMarkdownDocument(text);
    assert.equal(frontmatter.id, 'abc');
    assert.ok(!body.includes('\r'));
  });
});

describe('frontmatter: serializeMarkdownDocument', () => {
  it('produces canonical format', () => {
    const result = serializeMarkdownDocument({ frontmatter: { id: 'abc', title: 'Test' }, body: 'Body text' });
    assert.ok(result.startsWith('---\n'));
    assert.ok(result.includes('---\n'));
    assert.ok(result.includes('Body text'));
  });

  it('orders canonical keys first', () => {
    const result = serializeMarkdownDocument({ frontmatter: { title: 'B', id: 'A', custom: 'C' }, body: '' });
    const idIdx = result.indexOf('id:');
    const titleIdx = result.indexOf('title:');
    const customIdx = result.indexOf('custom:');
    assert.ok(idIdx < titleIdx, 'id before title');
    assert.ok(titleIdx < customIdx, 'title before custom');
  });

  it('rejects non-object frontmatter', () => {
    assert.throws(() => serializeMarkdownDocument({ frontmatter: 'not an object', body: '' }), (e) => e.code === 'FRONTMATTER_SERIALIZE_ERROR');
  });

  it('rejects array frontmatter', () => {
    assert.throws(() => serializeMarkdownDocument({ frontmatter: [1, 2], body: '' }), (e) => e.code === 'FRONTMATTER_SERIALIZE_ERROR');
  });

  it('outputs stable sorted YAML', () => {
    const r1 = serializeMarkdownDocument({ frontmatter: { z: 1, a: 2 }, body: '' });
    const r2 = serializeMarkdownDocument({ frontmatter: { z: 1, a: 2 }, body: '' });
    assert.equal(r1, r2);
  });

  it('ends with exactly one newline', () => {
    const result = serializeMarkdownDocument({ frontmatter: { id: 'x' }, body: 'body' });
    assert.ok(result.endsWith('\n'));
    assert.ok(!result.endsWith('\n\n'));
  });
});

describe('frontmatter: round-trip', () => {
  it('round-trips frontmatter + body', () => {
    const original = { id: 'abc', title: 'Test', tags: ['a', 'b'] };
    const body = 'Some content here.\n';
    const serialized = serializeMarkdownDocument({ frontmatter: original, body });
    const { frontmatter, body: parsedBody } = parseMarkdownDocument(serialized);
    assert.equal(frontmatter.id, 'abc');
    assert.equal(frontmatter.title, 'Test');
    assert.deepEqual(frontmatter.tags, ['a', 'b']);
    assert.equal(parsedBody, body);
  });
});

// ─── atomic-write ──────────────────────────────────────────

describe('atomic-write: atomicWriteUtf8', () => {
  it('writes file atomically', () => {
    const tmp = makeTemp();
    try {
      const filePath = join(tmp, 'test.txt');
      atomicWriteUtf8(filePath, 'hello world');
      assert.equal(readFileSync(filePath, 'utf8'), 'hello world');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('creates parent directories', () => {
    const tmp = makeTemp();
    try {
      const filePath = join(tmp, 'sub', 'dir', 'file.txt');
      atomicWriteUtf8(filePath, 'content');
      assert.ok(existsSync(filePath));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('overwrites existing file', () => {
    const tmp = makeTemp();
    try {
      const filePath = join(tmp, 'test.txt');
      atomicWriteUtf8(filePath, 'first');
      atomicWriteUtf8(filePath, 'second');
      assert.equal(readFileSync(filePath, 'utf8'), 'second');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('writes UTF-8 content correctly', () => {
    const tmp = makeTemp();
    try {
      const filePath = join(tmp, 'utf8.txt');
      atomicWriteUtf8(filePath, '你好世界 🌍');
      assert.equal(readFileSync(filePath, 'utf8'), '你好世界 🌍');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('leaves no temp file on success', () => {
    const tmp = makeTemp();
    try {
      const filePath = join(tmp, 'test.txt');
      atomicWriteUtf8(filePath, 'data');
      const files = readdirSync(tmp).filter(f => f.startsWith('.study-catch-tmp-'));
      assert.equal(files.length, 0, 'Temp file should be cleaned up');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('atomic-write: atomicWriteJson', () => {
  it('writes valid JSON', () => {
    const tmp = makeTemp();
    try {
      const filePath = join(tmp, 'data.json');
      atomicWriteJson(filePath, { ok: true, value: 42 });
      const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
      assert.equal(parsed.ok, true);
      assert.equal(parsed.value, 42);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('atomic-write: assertNoSymlinkEscape', () => {
  it('allows normal path', () => {
    const tmp = makeTemp();
    try {
      assert.doesNotThrow(() => assertNoSymlinkEscape(tmp, tmp, 'E'));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('allows nested path', () => {
    const tmp = makeTemp();
    try {
      const nested = join(tmp, 'sub');
      mkdirSync(nested);
      assert.doesNotThrow(() => assertNoSymlinkEscape(nested, tmp, 'E'));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('rejects symlink escape', () => {
    const tmp = makeTemp();
    const tmp2 = makeTemp();
    try {
      const link = join(tmp, 'escape');
      symlinkSync(tmp2, link);
      assert.throws(() => assertNoSymlinkEscape(link, tmp, 'SYMLINK_ESCAPE'), (e) => e.code === 'SYMLINK_ESCAPE');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
      rmSync(tmp2, { recursive: true, force: true });
    }
  });

  it('allows non-existent path', () => {
    const tmp = makeTemp();
    try {
      assert.doesNotThrow(() => assertNoSymlinkEscape(join(tmp, 'nope'), tmp, 'E'));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

// ─── canonical-markdown ────────────────────────────────────

describe('canonical-markdown: write + read', () => {
  it('ALIGN-018: round-trips using canonical API', () => {
    const tmp = makeTemp();
    try {
      const filePath = join(tmp, 'note.md');
      const frontmatter = { id: 'cap-001', title: 'Test Note', created_at: '2026-01-01' };
      const body = 'This is the body.\n';
      writeCanonicalMarkdown(filePath, frontmatter, body, { allowedRoot: tmp });
      const { frontmatter: fm, body: b } = readCanonicalMarkdown(filePath);
      assert.equal(fm.id, 'cap-001');
      assert.equal(fm.title, 'Test Note');
      assert.equal(b, body);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('writes file with frontmatter delimiters', () => {
    const tmp = makeTemp();
    try {
      const filePath = join(tmp, 'note.md');
      writeCanonicalMarkdown(filePath, { id: 'x' }, 'body', { allowedRoot: tmp });
      const content = readFileSync(filePath, 'utf8');
      assert.ok(content.startsWith('---\n'));
      assert.ok(content.includes('\n---\n'));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

// ─── config-loader integration ─────────────────────────────

describe('config-loader: storage_mode validation', () => {
  it('accepts default storage_mode', () => {
    const tmp = makeTemp();
    try {
      const configPath = writeConfig(tmp, makeSyntheticConfig(tmp, { storage_mode: 'default' }));
      const result = loadConfig({ explicitConfigPath: configPath, ossRoot: '/nonexistent' });
      assert.equal(result.storageMode, 'default');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('accepts compatibility storage_mode', () => {
    const tmp = makeTemp();
    try {
      const configPath = writeConfig(tmp, makeSyntheticConfig(tmp, { storage_mode: 'compatibility' }));
      const result = loadConfig({ explicitConfigPath: configPath, ossRoot: '/nonexistent' });
      assert.equal(result.storageMode, 'compatibility');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('rejects invalid storage_mode', () => {
    const tmp = makeTemp();
    try {
      const configPath = writeConfig(tmp, makeSyntheticConfig(tmp, { storage_mode: 'invalid' }));
      assert.throws(() => loadConfig({ explicitConfigPath: configPath }), (e) => e.code === 'CONFIG_STORAGE_MODE_INVALID');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('defaults to default storage_mode when omitted', () => {
    const tmp = makeTemp();
    try {
      const configPath = writeConfig(tmp, makeSyntheticConfig(tmp));
      const result = loadConfig({ explicitConfigPath: configPath, ossRoot: '/nonexistent' });
      assert.equal(result.storageMode, 'default');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('config-loader: workspacePaths', () => {
  it('returns workspace paths with relative and absolute', () => {
    const tmp = makeTemp();
    try {
      const configPath = writeConfig(tmp, makeSyntheticConfig(tmp));
      const result = loadConfig({ explicitConfigPath: configPath, ossRoot: '/nonexistent' });
      assert.ok(result.workspacePaths);
      assert.ok(result.workspacePaths.relative);
      assert.ok(result.workspacePaths.absolute);
      assert.equal(result.workspacePaths.relative.topics, 'topics');
      assert.equal(result.workspacePaths.relative.unrouted, '_unrouted');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('config-loader: read-only boundary', () => {
  it('ALIGN-019: loadConfig does not create workspace directories', () => {
    const tmp = makeTemp();
    try {
      const dataDir = join(tmp, 'data');
      mkdirSync(dataDir);
      const configPath = writeConfig(tmp, makeSyntheticConfig(dataDir));
      const before = readdirSync(dataDir);
      loadConfig({ explicitConfigPath: configPath, ossRoot: '/nonexistent' });
      const after = readdirSync(dataDir);
      assert.deepEqual(before, after, 'loadConfig must not create any directories');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

// ─── Doctor mutation boundary tests ────────────────────────

import { resolve as resolvePath } from 'node:path';
const CLI_PATH = resolvePath(import.meta.dirname, '../../src/cli.mjs');

describe('Doctor mutation boundary', () => {
  it('ALIGN-020: Doctor without --out does not create workspace directories', async () => {
    const { spawnSync } = await import('node:child_process');
    const tmp = mkdtempSync(join(tmpdir(), 'sc-doctor-'));
    try {
      const dataDir = join(tmp, 'data');
      mkdirSync(dataDir);
      const configPath = join(tmp, 'study-catch.config.local.yaml');
      writeFileSync(configPath, stringifyYaml(makeSyntheticConfig(dataDir)), 'utf8');

      const before = readdirSync(dataDir);
      const result = spawnSync('node', [CLI_PATH, 'doctor', '--config', configPath], {
        encoding: 'utf8',
        env: process.env
      });
      assert.equal(result.status, 0);
      const after = readdirSync(dataDir);
      assert.deepEqual(before, after, 'Doctor must not create any files without --out');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('ALIGN-021: Doctor with --out creates only reports/ and requested Report', async () => {
    const { spawnSync } = await import('node:child_process');
    const tmp = mkdtempSync(join(tmpdir(), 'sc-doctor-out-'));
    try {
      const dataDir = join(tmp, 'data');
      mkdirSync(dataDir);
      const configPath = join(tmp, 'study-catch.config.local.yaml');
      writeFileSync(configPath, stringifyYaml(makeSyntheticConfig(dataDir)), 'utf8');

      const result = spawnSync('node', [CLI_PATH, 'doctor', '--config', configPath, '--out', join(dataDir, 'reports', 'doctor.json')], {
        encoding: 'utf8',
        env: process.env
      });
      assert.equal(result.status, 0);
      assert.ok(existsSync(join(dataDir, 'reports', 'doctor.json')), 'Report must exist');

      const unexpected = ['topics', '_unrouted', 'attachments', 'exports', 'captures', 'materials', 'tags', 'indexes', 'digests'];
      for (const d of unexpected) {
        assert.ok(!existsSync(join(dataDir, d)), `Unexpected workspace dir created: ${d}`);
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('ALIGN-022: Doctor output exposes only relative workspace directory names', async () => {
    const { spawnSync } = await import('node:child_process');
    const tmp = mkdtempSync(join(tmpdir(), 'sc-doctor-rel-'));
    try {
      const dataDir = join(tmp, 'data');
      mkdirSync(dataDir);
      const configPath = join(tmp, 'study-catch.config.local.yaml');
      writeFileSync(configPath, stringifyYaml(makeSyntheticConfig(dataDir)), 'utf8');

      const result = spawnSync('node', [CLI_PATH, 'doctor', '--config', configPath], {
        encoding: 'utf8',
        env: process.env
      });
      assert.equal(result.status, 0);
      const report = JSON.parse(result.stdout);
      const dirs = report.data.workspace_directories;
      assert.ok(dirs, 'workspace_directories must be present');
      for (const val of Object.values(dirs)) {
        assert.ok(!val.includes('/'), `Directory value must be relative, got: ${val}`);
        assert.ok(!val.startsWith('~'), `Directory value must not use home expansion, got: ${val}`);
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
