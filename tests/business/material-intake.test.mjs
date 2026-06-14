import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync, symlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execSync } from 'node:child_process';
import { stringify as stringifyYaml } from 'yaml';
import { createHash } from 'node:crypto';

import { initWorkspace } from '../../src/workspace/init-workspace.mjs';
import { createTopic } from '../../src/topic/topic-runtime.mjs';
import { writeActiveTopic, clearActiveTopic } from '../../src/topic/active-topic-state.mjs';
import { listPendingReview } from '../../src/capture/capture-runtime.mjs';
import { importMaterial, listMaterials, getMaterial, findMaterialRecordFile } from '../../src/material/material-runtime.mjs';
import {
  resolveMaterialTypeFromExt,
  resolveExtFromFilename,
  assertMaterialTypeCompatible,
  validateMaterialType,
  extractionStrategyFor,
  validateExtractionStatus,
  validateReviewStatus,
  validateVisibility
} from '../../src/material/material-body.mjs';
import {
  projectImportReport,
  projectListReport,
  projectGetReport
} from '../../src/material/material-report-projection.mjs';
import { StudyCatchError } from '../../src/lib/errors.mjs';
import { readCanonicalMarkdown } from '../../src/lib/canonical-markdown.mjs';

// ─── helpers ──────────────────────────────────────────────

function makeTemp() {
  return mkdtempSync(join(tmpdir(), 'sc-mat-'));
}

function makeDataRoot(tmp) {
  const dataRoot = join(tmp, 'StudyCatchData');
  mkdirSync(dataRoot, { recursive: true });
  return dataRoot;
}

function writeConfig(tmp, config) {
  const p = join(tmp, 'study-catch.config.local.yaml');
  writeFileSync(p, stringifyYaml(config), 'utf8');
  return p;
}

function initFreshWorkspace(tmp) {
  const dataRoot = makeDataRoot(tmp);
  writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
  initWorkspace(dataRoot, {});
  return dataRoot;
}

function writeSource(tmp, name, content) {
  const p = join(tmp, name);
  writeFileSync(p, content);
  return p;
}

function sha256OfPath(p) {
  return createHash('sha256').update(readFileSync(p)).digest('hex');
}

function sha256OfString(s) {
  return createHash('sha256').update(s).digest('hex');
}

function cliPath() {
  return resolve(import.meta.dirname, '../../src/cli.mjs');
}

function runCli(configPath, args) {
  return JSON.parse(execSync(`node "${cliPath()}" ${args} --config "${configPath}"`, { encoding: 'utf8' }));
}

const TMP_DIRS = [];
function track(tmp) { TMP_DIRS.push(tmp); return tmp; }

afterEach(() => {
  while (TMP_DIRS.length) {
    const t = TMP_DIRS.pop();
    try { rmSync(t, { recursive: true, force: true }); } catch {}
  }
});

// ─── body: type inference & validation ────────────────────

describe('MATERIAL-BODY: extension → type resolution', () => {
  it('MATERIAL-BODY-001: resolves pdf from .pdf', () => {
    assert.equal(resolveMaterialTypeFromExt('paper.pdf'), 'pdf');
  });

  it('MATERIAL-BODY-002: resolves markdown from .md and .markdown', () => {
    assert.equal(resolveMaterialTypeFromExt('notes.md'), 'markdown');
    assert.equal(resolveMaterialTypeFromExt('notes.markdown'), 'markdown');
  });

  it('MATERIAL-BODY-003: resolves txt from .txt', () => {
    assert.equal(resolveMaterialTypeFromExt('dump.txt'), 'txt');
  });

  it('MATERIAL-BODY-004: resolves image from .jpg .jpeg .png .webp .heic', () => {
    assert.equal(resolveMaterialTypeFromExt('a.jpg'), 'image');
    assert.equal(resolveMaterialTypeFromExt('a.JPEG'), 'image');
    assert.equal(resolveMaterialTypeFromExt('a.png'), 'image');
    assert.equal(resolveMaterialTypeFromExt('a.webp'), 'image');
    assert.equal(resolveMaterialTypeFromExt('a.heic'), 'image');
  });

  it('MATERIAL-BODY-005: returns null for unsupported extension', () => {
    assert.equal(resolveMaterialTypeFromExt('sheet.xlsx'), null);
    assert.equal(resolveMaterialTypeFromExt('doc.docx'), null);
    assert.equal(resolveMaterialTypeFromExt('noext'), null);
  });
});

describe('MATERIAL-BODY: extension extraction', () => {
  it('MATERIAL-BODY-006: resolveExtFromFilename returns lowercased ext', () => {
    assert.equal(resolveExtFromFilename('file.PDF'), '.pdf');
    assert.equal(resolveExtFromFilename('file.md'), '.md');
  });

  it('MATERIAL-BODY-007: resolveExtFromFilename returns empty for no extension', () => {
    assert.equal(resolveExtFromFilename('plain'), '');
  });
});

describe('MATERIAL-BODY: type compatibility', () => {
  it('MATERIAL-BODY-008: matching declared and inferred types passes', () => {
    assert.doesNotThrow(() => assertMaterialTypeCompatible('pdf', 'pdf'));
  });

  it('MATERIAL-BODY-009: mismatched declared and inferred types throws MATERIAL_TYPE_CONFLICT', () => {
    assert.throws(
      () => assertMaterialTypeCompatible('pdf', 'image'),
      (e) => e.code === 'MATERIAL_TYPE_CONFLICT'
    );
  });
});

describe('MATERIAL-BODY: validateMaterialType', () => {
  it('MATERIAL-BODY-010: accepts valid types', () => {
    for (const t of ['pdf', 'markdown', 'txt', 'image']) {
      assert.equal(validateMaterialType(t), t);
    }
  });

  it('MATERIAL-BODY-011: rejects unknown type with MATERIAL_TYPE_INVALID', () => {
    assert.throws(
      () => validateMaterialType('docx'),
      (e) => e.code === 'MATERIAL_TYPE_INVALID'
    );
  });
});

describe('MATERIAL-BODY: extraction strategy', () => {
  it('MATERIAL-BODY-012: markdown and txt use native extraction', () => {
    assert.equal(extractionStrategyFor('markdown'), 'native');
    assert.equal(extractionStrategyFor('txt'), 'native');
  });

  it('MATERIAL-BODY-013: pdf and image use deferred extraction', () => {
    assert.equal(extractionStrategyFor('pdf'), 'deferred');
    assert.equal(extractionStrategyFor('image'), 'deferred');
  });
});

describe('MATERIAL-BODY: enum validators', () => {
  it('MATERIAL-BODY-014: validateExtractionStatus accepts known states', () => {
    for (const s of ['pending', 'extracted', 'needs-review', 'unsupported', 'failed']) {
      assert.equal(validateExtractionStatus(s), s);
    }
  });

  it('MATERIAL-BODY-015: validateExtractionStatus rejects unknown state', () => {
    assert.throws(
      () => validateExtractionStatus('completed'),
      (e) => e.code === 'MATERIAL_EXTRACTION_STATUS_INVALID'
    );
  });

  it('MATERIAL-BODY-016: validateReviewStatus accepts known states', () => {
    for (const s of ['not-required', 'needs-review', 'confirmed', 'rejected']) {
      assert.equal(validateReviewStatus(s), s);
    }
  });

  it('MATERIAL-BODY-017: validateReviewStatus rejects unknown state', () => {
    assert.throws(
      () => validateReviewStatus('done'),
      (e) => e.code === 'MATERIAL_REVIEW_STATUS_INVALID'
    );
  });

  it('MATERIAL-BODY-018: validateVisibility accepts known scopes', () => {
    for (const s of ['private', 'local', 'shareable']) {
      assert.equal(validateVisibility(s), s);
    }
  });

  it('MATERIAL-BODY-019: validateVisibility rejects unknown scope', () => {
    assert.throws(
      () => validateVisibility('public'),
      (e) => e.code === 'MATERIAL_VISIBILITY_INVALID'
    );
  });
});

// ─── report projection ────────────────────────────────────

describe('MATERIAL-REPORT: projectImportReport safe fields', () => {
  it('MATERIAL-REPORT-001: includes only whitelisted fields and MATERIAL_IMPORTED status', () => {
    const material = {
      material_id: 'mat-20260101-000000-ab12',
      topic_id: 'topic-abc',
      material_type: 'pdf',
      extraction_status: 'pending',
      original_filename: 'secret.pdf',
      original_ref: 'topics/topic-abc/materials/originals/x.pdf',
      sha256: 'abc',
      source: 'desktop-cli',
      imported_at: '2026-01-01T00:00:00.000Z'
    };
    const r = projectImportReport(material);
    assert.equal(r.status, 'MATERIAL_IMPORTED');
    assert.equal(r.material_id, material.material_id);
    assert.equal(r.topic_id, 'topic-abc');
    assert.equal(r.routed, true);
    assert.equal(r.material_type, 'pdf');
    assert.equal(r.extraction_status, 'pending');
    assert.equal(r.original_preserved, true);
    assert.equal(r.original_filename, undefined);
    assert.equal(r.original_ref, undefined);
    assert.equal(r.sha256, undefined);
    assert.equal(r.source, undefined);
  });

  it('MATERIAL-REPORT-002: unrouted material has routed=false', () => {
    const material = {
      material_id: 'mat-x',
      topic_id: null,
      material_type: 'pdf',
      extraction_status: 'pending'
    };
    const r = projectImportReport(material);
    assert.equal(r.routed, false);
    assert.equal(r.topic_id, null);
  });
});

describe('MATERIAL-REPORT: projectListReport safe fields', () => {
  it('MATERIAL-REPORT-003: list report excludes sha256, original_ref, source', () => {
    const material = {
      material_id: 'mat-x',
      topic_id: 'topic-x',
      material_type: 'pdf',
      extraction_status: 'pending',
      imported_at: '2026-01-01T00:00:00.000Z',
      original_ref: 'topics/topic-x/materials/originals/x.pdf',
      sha256: 'abc'
    };
    const r = projectListReport(material);
    assert.equal(r.material_id, 'mat-x');
    assert.equal(r.material_type, 'pdf');
    assert.equal(r.extraction_status, 'pending');
    assert.equal(r.imported_at, '2026-01-01T00:00:00.000Z');
    assert.equal(r.original_ref, undefined);
    assert.equal(r.sha256, undefined);
  });
});

describe('MATERIAL-REPORT: projectGetReport safe fields', () => {
  it('MATERIAL-REPORT-004: get report includes review_status and visibility but excludes sha256 and original_ref', () => {
    const material = {
      material_id: 'mat-x',
      topic_id: 'topic-x',
      material_type: 'pdf',
      extraction_status: 'pending',
      review_status: 'needs-review',
      visibility: 'local',
      imported_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
      original_ref: 'topics/topic-x/materials/originals/x.pdf',
      sha256: 'abc'
    };
    const r = projectGetReport(material);
    assert.equal(r.status, 'MATERIAL_SHOWN');
    assert.equal(r.routed, true);
    assert.equal(r.review_status, 'needs-review');
    assert.equal(r.visibility, 'local');
    assert.equal(r.original_ref, undefined);
    assert.equal(r.sha256, undefined);
  });
});

// ─── importMaterial: happy paths ──────────────────────────

describe('MATERIAL-IMPORT: PDF intake (deferred extraction)', () => {
  it('MATERIAL-IMPORT-001: imports PDF routed to topic with extraction_status=pending', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'PDF Topic', topic_id: 'pdf-topic' });
    const pdfSrc = writeSource(tmp, 'paper.pdf', '%PDF-1.4 fake pdf body');

    const m = importMaterial({ dataRoot, draft: { source_file_path: pdfSrc, topic_id: 'pdf-topic' } });
    assert.ok(m.material_id.startsWith('mat-'));
    assert.equal(m.object_type, 'material');
    assert.equal(m.schema_version, 1);
    assert.equal(m.topic_id, 'pdf-topic');
    assert.equal(m.material_type, 'pdf');
    assert.equal(m.extraction_status, 'pending');
    assert.equal(m.extracted_ref, null);
    assert.ok(m.original_ref.startsWith('topics/pdf-topic/materials/originals/'));
    assert.ok(m.original_ref.endsWith('.pdf'));
    assert.equal(m.sha256, sha256OfString('%PDF-1.4 fake pdf body'));
    assert.equal(m.review_status, 'not-required');
    assert.equal(m.visibility, 'local');
    assert.equal(m.source, 'desktop-cli');
  });

  it('MATERIAL-IMPORT-002: PDF original file is preserved byte-for-byte', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'PDF Topic 2', topic_id: 'pdf-topic-2' });
    const pdfSrc = writeSource(tmp, 'paper.pdf', 'PDF BODY BYTES');
    const m = importMaterial({ dataRoot, draft: { source_file_path: pdfSrc, topic_id: 'pdf-topic-2' } });

    const savedPath = join(dataRoot, m.original_ref);
    assert.equal(readFileSync(savedPath, 'utf8'), 'PDF BODY BYTES');
    assert.equal(sha256OfPath(savedPath), sha256OfString('PDF BODY BYTES'));
  });

  it('MATERIAL-IMPORT-003: PDF record is written to topics/<topic-id>/materials/records/', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'PDF Topic 3', topic_id: 'pdf-topic-3' });
    const pdfSrc = writeSource(tmp, 'p.pdf', 'abc');
    const m = importMaterial({ dataRoot, draft: { source_file_path: pdfSrc, topic_id: 'pdf-topic-3' } });

    const recordPath = join(dataRoot, 'topics', 'pdf-topic-3', 'materials', 'records', `${m.material_id}.md`);
    assert.ok(existsSync(recordPath));
    const { frontmatter } = readCanonicalMarkdown(recordPath);
    assert.equal(frontmatter.object_type, 'material');
    assert.equal(frontmatter.material_id, m.material_id);
  });
});

describe('MATERIAL-IMPORT: Markdown intake (native extraction)', () => {
  it('MATERIAL-IMPORT-004: imports Markdown with extraction_status=extracted and extracted_ref', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'MD Topic', topic_id: 'md-topic' });
    const mdSrc = writeSource(tmp, 'notes.md', '# Title\n\nMarkdown body text.');

    const m = importMaterial({ dataRoot, draft: { source_file_path: mdSrc, topic_id: 'md-topic' } });
    assert.equal(m.material_type, 'markdown');
    assert.equal(m.extraction_status, 'extracted');
    assert.ok(m.extracted_ref.startsWith('topics/md-topic/materials/extracted/'));
    assert.ok(m.extracted_ref.endsWith('.md'));
  });

  it('MATERIAL-IMPORT-005: extracted Markdown matches source body', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'MD Topic 2', topic_id: 'md-topic-2' });
    const mdSrc = writeSource(tmp, 'notes.md', 'Extracted body content');
    const m = importMaterial({ dataRoot, draft: { source_file_path: mdSrc, topic_id: 'md-topic-2' } });

    const extractedPath = join(dataRoot, m.extracted_ref);
    assert.equal(readFileSync(extractedPath, 'utf8'), 'Extracted body content');
  });
});

describe('MATERIAL-IMPORT: TXT intake (native extraction)', () => {
  it('MATERIAL-IMPORT-006: imports TXT with extraction_status=extracted', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'TXT Topic', topic_id: 'txt-topic' });
    const txtSrc = writeSource(tmp, 'dump.txt', 'Plain text content');

    const m = importMaterial({ dataRoot, draft: { source_file_path: txtSrc, topic_id: 'txt-topic' } });
    assert.equal(m.material_type, 'txt');
    assert.equal(m.extraction_status, 'extracted');
    assert.ok(m.extracted_ref.startsWith('topics/txt-topic/materials/extracted/'));
  });
});

describe('MATERIAL-IMPORT: Image intake (deferred extraction)', () => {
  it('MATERIAL-IMPORT-007: imports image with extraction_status=pending and null extracted_ref', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'IMG Topic', topic_id: 'img-topic' });
    const imgSrc = writeSource(tmp, 'scan.jpg', 'JPEG-BYTES');

    const m = importMaterial({ dataRoot, draft: { source_file_path: imgSrc, topic_id: 'img-topic' } });
    assert.equal(m.material_type, 'image');
    assert.equal(m.extraction_status, 'pending');
    assert.equal(m.extracted_ref, null);
    assert.ok(m.original_ref.endsWith('.jpg'));
  });

  it('MATERIAL-IMPORT-008: image extensions (.png .webp .heic) all map to image type', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'IMG Topic 2', topic_id: 'img-topic-2' });
    for (const ext of ['png', 'webp', 'heic', 'jpeg']) {
      const src = writeSource(tmp, `scan.${ext}`, `${ext}-bytes`);
      const m = importMaterial({ dataRoot, draft: { source_file_path: src, topic_id: 'img-topic-2' } });
      assert.equal(m.material_type, 'image');
    }
  });
});

// ─── importMaterial: routing ──────────────────────────────

describe('MATERIAL-IMPORT: routing', () => {
  it('MATERIAL-IMPORT-009: explicit topic_id wins over active topic', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'A', topic_id: 'topic-a' });
    createTopic(dataRoot, { title: 'B', topic_id: 'topic-b' });
    writeActiveTopic(dataRoot, 'topic-a');
    const src = writeSource(tmp, 'doc.md', 'body');
    const m = importMaterial({ dataRoot, draft: { source_file_path: src, topic_id: 'topic-b' } });
    assert.equal(m.topic_id, 'topic-b');
  });

  it('MATERIAL-IMPORT-010: defaults to active topic when topic_id omitted', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Active', topic_id: 'topic-active' });
    writeActiveTopic(dataRoot, 'topic-active');
    const src = writeSource(tmp, 'doc.md', 'body');
    const m = importMaterial({ dataRoot, draft: { source_file_path: src } });
    assert.equal(m.topic_id, 'topic-active');
  });

  it('MATERIAL-IMPORT-011: unrouted fallback when no topic and no active topic', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'doc.md', 'body');
    const m = importMaterial({ dataRoot, draft: { source_file_path: src } });
    assert.equal(m.topic_id, null);
    assert.ok(m.original_ref.startsWith('_unrouted/materials/originals/'));
  });

  it('MATERIAL-IMPORT-012: explicit _unrouted topic_id stores in _unrouted', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const src = writeSource(tmp, 'doc.md', 'body');
    const m = importMaterial({ dataRoot, draft: { source_file_path: src, topic_id: '_unrouted' } });
    assert.equal(m.topic_id, null);
    assert.ok(m.original_ref.startsWith('_unrouted/materials/originals/'));
  });

  it('MATERIAL-IMPORT-013: explicit unknown topic_id throws TOPIC_NOT_FOUND', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const src = writeSource(tmp, 'doc.md', 'body');
    assert.throws(
      () => importMaterial({ dataRoot, draft: { source_file_path: src, topic_id: 'no-such-topic' } }),
      (e) => e.code === 'TOPIC_NOT_FOUND'
    );
  });
});

// ─── importMaterial: SHA-256 integrity ────────────────────

describe('MATERIAL-IMPORT: SHA-256 integrity', () => {
  it('MATERIAL-IMPORT-014: record.sha256 matches source file hash', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'SHA', topic_id: 'sha-topic' });
    const src = writeSource(tmp, 'doc.md', 'hash-check-content');
    const m = importMaterial({ dataRoot, draft: { source_file_path: src, topic_id: 'sha-topic' } });
    assert.equal(m.sha256, sha256OfString('hash-check-content'));
  });
});

// ─── importMaterial: error paths ──────────────────────────

describe('MATERIAL-IMPORT: error paths', () => {
  it('MATERIAL-IMPORT-015: missing source_file_path throws MATERIAL/COPY source error', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(
      () => importMaterial({ dataRoot, draft: {} }),
      (e) => e.code === 'COPY_SOURCE_NOT_FOUND' || e.code === 'MATERIAL_IMPORT_DRAFT_REQUIRED'
    );
  });

  it('MATERIAL-IMPORT-016: non-existent source throws COPY_SOURCE_NOT_FOUND', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(
      () => importMaterial({ dataRoot, draft: { source_file_path: join(tmp, 'nope.pdf') } }),
      (e) => e.code === 'COPY_SOURCE_NOT_FOUND'
    );
  });

  it('MATERIAL-IMPORT-017: symlink source throws MATERIAL_SOURCE_SYMLINK_FORBIDDEN', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const real = writeSource(tmp, 'real.md', 'real');
    const linkPath = join(tmp, 'link.md');
    symlinkSync(real, linkPath);
    assert.throws(
      () => importMaterial({ dataRoot, draft: { source_file_path: linkPath } }),
      (e) => e.code === 'MATERIAL_SOURCE_SYMLINK_FORBIDDEN'
    );
  });

  it('MATERIAL-IMPORT-018: unsupported extension throws MATERIAL_FILE_TYPE_UNSUPPORTED', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const src = writeSource(tmp, 'sheet.xlsx', 'xlsx-bytes');
    assert.throws(
      () => importMaterial({ dataRoot, draft: { source_file_path: src } }),
      (e) => e.code === 'MATERIAL_FILE_TYPE_UNSUPPORTED'
    );
  });

  it('MATERIAL-IMPORT-019: declared material_type conflicting with extension throws MATERIAL_TYPE_CONFLICT', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const src = writeSource(tmp, 'paper.pdf', 'pdf-bytes');
    assert.throws(
      () => importMaterial({ dataRoot, draft: { source_file_path: src, material_type: 'image' } }),
      (e) => e.code === 'MATERIAL_TYPE_CONFLICT'
    );
  });

  it('MATERIAL-IMPORT-020: declared invalid material_type throws MATERIAL_TYPE_INVALID', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const src = writeSource(tmp, 'paper.pdf', 'pdf-bytes');
    assert.throws(
      () => importMaterial({ dataRoot, draft: { source_file_path: src, material_type: 'word' } }),
      (e) => e.code === 'MATERIAL_TYPE_INVALID'
    );
  });

  it('MATERIAL-IMPORT-021: invalid review_status throws MATERIAL_REVIEW_STATUS_INVALID', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const src = writeSource(tmp, 'paper.pdf', 'pdf-bytes');
    assert.throws(
      () => importMaterial({ dataRoot, draft: { source_file_path: src, review_status: 'done' } }),
      (e) => e.code === 'MATERIAL_REVIEW_STATUS_INVALID'
    );
  });

  it('MATERIAL-IMPORT-022: invalid visibility throws MATERIAL_VISIBILITY_INVALID', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const src = writeSource(tmp, 'paper.pdf', 'pdf-bytes');
    assert.throws(
      () => importMaterial({ dataRoot, draft: { source_file_path: src, visibility: 'public' } }),
      (e) => e.code === 'MATERIAL_VISIBILITY_INVALID'
    );
  });

  it('MATERIAL-IMPORT-023: declared material_type matching extension is accepted', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Compat', topic_id: 'compat-topic' });
    const src = writeSource(tmp, 'paper.pdf', 'pdf-bytes');
    const m = importMaterial({ dataRoot, draft: { source_file_path: src, topic_id: 'compat-topic', material_type: 'pdf' } });
    assert.equal(m.material_type, 'pdf');
  });
});

// ─── listMaterials ────────────────────────────────────────

describe('MATERIAL-LIST: collection', () => {
  it('MATERIAL-LIST-001: lists materials for a topic', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'List', topic_id: 'list-topic' });
    const a = writeSource(tmp, 'a.md', 'A');
    const b = writeSource(tmp, 'b.pdf', 'B');
    importMaterial({ dataRoot, draft: { source_file_path: a, topic_id: 'list-topic' } });
    importMaterial({ dataRoot, draft: { source_file_path: b, topic_id: 'list-topic' } });
    const items = listMaterials(dataRoot, 'list-topic');
    assert.equal(items.length, 2);
    assert.ok(items.every(i => i.object_type === 'material'));
  });

  it('MATERIAL-LIST-002: lists _unrouted materials', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    clearActiveTopic(dataRoot);
    const a = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: a } });
    const items = listMaterials(dataRoot, '_unrouted');
    assert.equal(items.length, 1);
  });

  it('MATERIAL-LIST-003: empty topic returns empty array', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Empty', topic_id: 'empty-topic' });
    const items = listMaterials(dataRoot, 'empty-topic');
    assert.deepEqual(items, []);
  });

  it('MATERIAL-LIST-004: unknown topic throws TOPIC_NOT_FOUND', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(
      () => listMaterials(dataRoot, 'no-such-topic'),
      (e) => e.code === 'TOPIC_NOT_FOUND'
    );
  });
});

// ─── getMaterial / findMaterialRecordFile ─────────────────

describe('MATERIAL-GET: lookup', () => {
  it('MATERIAL-GET-001: returns MaterialRecord by material_id', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Get', topic_id: 'get-topic' });
    const src = writeSource(tmp, 'a.md', 'A');
    const m = importMaterial({ dataRoot, draft: { source_file_path: src, topic_id: 'get-topic' } });
    const fetched = getMaterial(dataRoot, m.material_id);
    assert.equal(fetched.material_id, m.material_id);
    assert.equal(fetched.material_type, 'markdown');
  });

  it('MATERIAL-GET-002: unknown material_id throws MATERIAL_NOT_FOUND', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(
      () => getMaterial(dataRoot, 'mat-19700101-000000-xxxx'),
      (e) => e.code === 'MATERIAL_NOT_FOUND'
    );
  });

  it('MATERIAL-GET-003: findMaterialRecordFile locates routed material', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Find', topic_id: 'find-topic' });
    const src = writeSource(tmp, 'a.md', 'A');
    const m = importMaterial({ dataRoot, draft: { source_file_path: src, topic_id: 'find-topic' } });
    const found = findMaterialRecordFile(dataRoot, m.material_id);
    assert.ok(found);
    assert.ok(found.includes('topics/find-topic/materials/records/'));
  });

  it('MATERIAL-GET-004: findMaterialRecordFile locates _unrouted material', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'a.md', 'A');
    const m = importMaterial({ dataRoot, draft: { source_file_path: src } });
    const found = findMaterialRecordFile(dataRoot, m.material_id);
    assert.ok(found);
    assert.ok(found.includes('_unrouted/materials/records/'));
  });

  it('MATERIAL-GET-005: findMaterialRecordFile returns null for missing id', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const found = findMaterialRecordFile(dataRoot, 'mat-19700101-000000-xxxx');
    assert.equal(found, null);
  });
});

// ─── workspace init: materials dir ────────────────────────

describe('MATERIAL-INIT: workspace scaffold', () => {
  it('MATERIAL-INIT-001: init creates _unrouted/materials directory', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const expected = join(dataRoot, '_unrouted', 'materials');
    assert.ok(existsSync(expected));
  });

  it('MATERIAL-INIT-002: init is idempotent and does not error when materials dir exists', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    assert.doesNotThrow(() => initWorkspace(dataRoot, {}));
  });
});

// ─── positional API compatibility ─────────────────────────

describe('MATERIAL-API: positional compatibility', () => {
  it('MATERIAL-API-001: four-arg positional (dataRoot, draft, opts, now) still works', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Pos', topic_id: 'pos-topic' });
    const src = writeSource(tmp, 'a.md', 'A');
    const fixedNow = '2026-01-01T00:00:00.000Z';
    const m = importMaterial(dataRoot, { source_file_path: src, topic_id: 'pos-topic' }, {}, fixedNow);
    assert.equal(m.imported_at, '2026-01-01T00:00:00.000Z');
    assert.equal(m.updated_at, '2026-01-01T00:00:00.000Z');
  });
});

// ─── listMaterials object-wrapper contract (SC-6B2E1) ────

describe('MATERIAL-LIST-CONTRACT: object-wrapper topic resolution', () => {
  it('MATERIAL-LIST-CONTRACT-001: wrapper defaults to active topic and returns {topic_id, items}', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Active', topic_id: 'active-topic' });
    writeActiveTopic(dataRoot, 'active-topic');
    const src = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: src, topic_id: 'active-topic' } });

    const result = listMaterials({ dataRoot, topicId: undefined, unrouted: false });
    assert.equal(result.topic_id, 'active-topic');
    assert.ok(Array.isArray(result.items));
    assert.equal(result.items.length, 1);
    assert.equal(result.items[0].object_type, 'material');
  });

  it('MATERIAL-LIST-CONTRACT-002: wrapper explicit topic_id overrides active topic', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Active', topic_id: 'active-topic' });
    createTopic(dataRoot, { title: 'Explicit', topic_id: 'explicit-topic' });
    writeActiveTopic(dataRoot, 'active-topic');
    const a = writeSource(tmp, 'a.md', 'A');
    const b = writeSource(tmp, 'b.md', 'B');
    importMaterial({ dataRoot, draft: { source_file_path: a, topic_id: 'active-topic' } });
    importMaterial({ dataRoot, draft: { source_file_path: b, topic_id: 'explicit-topic' } });

    const result = listMaterials({ dataRoot, topicId: 'explicit-topic', unrouted: false });
    assert.equal(result.topic_id, 'explicit-topic');
    assert.equal(result.items.length, 1);
  });

  it('MATERIAL-LIST-CONTRACT-003: wrapper unrouted=true returns _unrouted scope', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: src } });

    const result = listMaterials({ dataRoot, unrouted: true });
    assert.equal(result.topic_id, '_unrouted');
    assert.equal(result.items.length, 1);
  });

  it('MATERIAL-LIST-CONTRACT-004: wrapper no active topic + no flags throws ACTIVE_TOPIC_NOT_SET', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    clearActiveTopic(dataRoot);
    assert.throws(
      () => listMaterials({ dataRoot, topicId: undefined, unrouted: false }),
      (e) => e.code === 'ACTIVE_TOPIC_NOT_SET'
    );
  });

  it('MATERIAL-LIST-CONTRACT-005: wrapper unrouted + explicit topic_id throws MATERIAL_LIST_SCOPE_CONFLICT', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Conflict', topic_id: 'conflict-topic' });
    writeActiveTopic(dataRoot, 'conflict-topic');
    assert.throws(
      () => listMaterials({ dataRoot, topicId: 'conflict-topic', unrouted: true }),
      (e) => e.code === 'MATERIAL_LIST_SCOPE_CONFLICT'
    );
  });

  it('MATERIAL-LIST-CONTRACT-006: wrapper unknown topic_id propagates TOPIC_NOT_FOUND from getTopic', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(
      () => listMaterials({ dataRoot, topicId: 'no-such-topic', unrouted: false }),
      (e) => e.code === 'TOPIC_NOT_FOUND'
    );
  });
});

describe('MATERIAL-LIST-CONTRACT: positional backward compatibility', () => {
  it('MATERIAL-LIST-CONTRACT-007: positional listMaterials(dataRoot, topicId) returns array', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Pos', topic_id: 'pos-list-topic' });
    const a = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: a, topic_id: 'pos-list-topic' } });

    const items = listMaterials(dataRoot, 'pos-list-topic');
    assert.ok(Array.isArray(items));
    assert.equal(items.length, 1);
  });

  it('MATERIAL-LIST-CONTRACT-008: positional listMaterials(dataRoot, "_unrouted") returns array', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    clearActiveTopic(dataRoot);
    const a = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: a } });

    const items = listMaterials(dataRoot, '_unrouted');
    assert.ok(Array.isArray(items));
    assert.equal(items.length, 1);
  });
});

describe('MATERIAL-LIST-CONTRACT: CLI scope resolution paths', () => {
  it('MATERIAL-LIST-CONTRACT-009: CLI material list defaults to active topic', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    createTopic(dataRoot, { title: 'Default', topic_id: 'default-topic' });
    writeActiveTopic(dataRoot, 'default-topic');
    const src = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: src, topic_id: 'default-topic' } });

    const report = runCli(configPath, `material list`);
    assert.equal(report.ok, true);
    assert.equal(report.status, 'MATERIALS_LISTED');
    assert.equal(report.data.topic_id, 'default-topic');
    assert.equal(report.data.count, 1);
  });

  it('MATERIAL-LIST-CONTRACT-010: CLI material list --topic-id overrides active topic', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    createTopic(dataRoot, { title: 'Active', topic_id: 'cli-active' });
    createTopic(dataRoot, { title: 'Override', topic_id: 'cli-override' });
    writeActiveTopic(dataRoot, 'cli-active');
    const a = writeSource(tmp, 'a.md', 'A');
    const b = writeSource(tmp, 'b.md', 'B');
    importMaterial({ dataRoot, draft: { source_file_path: a, topic_id: 'cli-active' } });
    importMaterial({ dataRoot, draft: { source_file_path: b, topic_id: 'cli-override' } });

    const report = runCli(configPath, `material list --topic-id cli-override`);
    assert.equal(report.ok, true);
    assert.equal(report.data.topic_id, 'cli-override');
    assert.equal(report.data.count, 1);
  });

  it('MATERIAL-LIST-CONTRACT-011: CLI material list --unrouted before --config returns _unrouted', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: src } });

    const out = execSync(
      `node "${cliPath()}" material list --unrouted --config "${configPath}"`,
      { encoding: 'utf8' }
    );
    const report = JSON.parse(out);
    assert.equal(report.ok, true);
    assert.equal(report.data.topic_id, null);
    assert.equal(report.data.unrouted, true);
    assert.equal(report.data.count, 1);
  });

  it('MATERIAL-LIST-CONTRACT-012: CLI material list --unrouted after --config returns _unrouted', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: src } });

    const out = execSync(
      `node "${cliPath()}" material list --config "${configPath}" --unrouted`,
      { encoding: 'utf8' }
    );
    const report = JSON.parse(out);
    assert.equal(report.ok, true);
    assert.equal(report.data.topic_id, null);
    assert.equal(report.data.unrouted, true);
    assert.equal(report.data.count, 1);
  });

  it('MATERIAL-LIST-CONTRACT-013: CLI material list --topic-id + --unrouted fails with MATERIAL_LIST_SCOPE_CONFLICT', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    createTopic(dataRoot, { title: 'Conflict', topic_id: 'cli-conflict' });
    writeActiveTopic(dataRoot, 'cli-conflict');
    let report;
    try {
      execSync(
        `node "${cliPath()}" material list --topic-id cli-conflict --unrouted --config "${configPath}"`,
        { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }
      );
      assert.fail('expected CLI error');
    } catch (e) {
      report = JSON.parse(e.stdout.toString());
    }
    assert.equal(report.ok, false);
    assert.equal(report.status, 'MATERIAL_LIST_SCOPE_CONFLICT');
  });

  it('MATERIAL-LIST-CONTRACT-014: CLI material list with no active topic and no flags fails with ACTIVE_TOPIC_NOT_SET', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    clearActiveTopic(dataRoot);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    let report;
    try {
      execSync(
        `node "${cliPath()}" material list --config "${configPath}"`,
        { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }
      );
      assert.fail('expected CLI error');
    } catch (e) {
      report = JSON.parse(e.stdout.toString());
    }
    assert.equal(report.ok, false);
    assert.equal(report.status, 'ACTIVE_TOPIC_NOT_SET');
  });
});

describe('MATERIAL-LIST-CONTRACT: import fallback semantics preserved', () => {
  it('MATERIAL-LIST-CONTRACT-015: import without topic_id falls back to _unrouted (different from list)', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'a.md', 'A');
    const m = importMaterial({ dataRoot, draft: { source_file_path: src } });
    assert.equal(m.topic_id, null);
    assert.ok(m.original_ref.startsWith('_unrouted/materials/originals/'));

    const items = listMaterials(dataRoot, '_unrouted');
    assert.equal(items.length, 1);
  });

  it('MATERIAL-LIST-CONTRACT-016: CLI material import without topic-id or active topic succeeds and routes to _unrouted', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'a.md', 'A');

    const report = runCli(configPath, `material import --source-file-path "${src}"`);
    assert.equal(report.ok, true);
    assert.equal(report.data.routed, false);
    assert.equal(report.data.topic_id, null);
  });
});

describe('MATERIAL-LIST-CONTRACT: privacy regression', () => {
  it('MATERIAL-LIST-CONTRACT-017: CLI material list report contains no sha256, original_ref, absolute paths', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    createTopic(dataRoot, { title: 'Priv', topic_id: 'priv-list-topic' });
    writeActiveTopic(dataRoot, 'priv-list-topic');
    const src = writeSource(tmp, 'paper.pdf', 'pdf-bytes');
    importMaterial({ dataRoot, draft: { source_file_path: src, topic_id: 'priv-list-topic' } });

    const report = runCli(configPath, `material list`);
    const serialized = JSON.stringify(report);
    assert.ok(!serialized.includes(tmp), 'CLI list report must not leak temp dir');
    assert.ok(!serialized.includes('"sha256"'), 'CLI list report must not leak sha256');
    assert.ok(!serialized.includes('"original_ref"'), 'CLI list report must not leak original_ref');
    assert.ok(!serialized.includes('"source_file_path"'), 'CLI list report must not leak source path');
  });
});

// ─── SC-6B2E3 public projection & scope guard (Phase 6B.2E.4) ───

describe('MATERIAL-UNROUTED-PROJECTION: public list envelope', () => {
  it('MATERIAL-UNROUTED-PROJECTION-001: formal topic list report exposes actual topic_id and unrouted=false', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    createTopic(dataRoot, { title: 'Formal', topic_id: 'landscape-observation' });
    writeActiveTopic(dataRoot, 'landscape-observation');
    const src = writeSource(tmp, 'paper.pdf', 'pdf-bytes');
    importMaterial({ dataRoot, draft: { source_file_path: src, topic_id: 'landscape-observation' } });

    const report = runCli(configPath, `material list`);
    assert.equal(report.ok, true);
    assert.equal(report.data.topic_id, 'landscape-observation');
    assert.equal(report.data.unrouted, false);
    assert.equal(report.data.count, 1);
  });

  it('MATERIAL-UNROUTED-PROJECTION-002: unrouted list report exposes topic_id=null and unrouted=true', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: src } });

    const report = runCli(configPath, `material list --unrouted`);
    assert.equal(report.ok, true);
    assert.equal(report.data.topic_id, null);
    assert.equal(report.data.unrouted, true);
    assert.equal(report.data.count, 1);
  });

  it('MATERIAL-UNROUTED-PROJECTION-003: unrouted report JSON does not expose the _unrouted sentinel', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: src } });

    const report = runCli(configPath, `material list --unrouted`);
    const serialized = JSON.stringify(report);
    assert.ok(!serialized.includes('_unrouted'), 'unrouted report must not expose the _unrouted sentinel string');
  });

  it('MATERIAL-UNROUTED-PROJECTION-004: config-first --unrouted output shape aligned (topic_id=null, unrouted=true)', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: src } });

    const out = execSync(
      `node "${cliPath()}" material list --config "${configPath}" --unrouted`,
      { encoding: 'utf8' }
    );
    const report = JSON.parse(out);
    assert.equal(report.data.topic_id, null);
    assert.equal(report.data.unrouted, true);
    assert.equal(report.data.status, 'MATERIALS_LISTED');
  });

  it('MATERIAL-UNROUTED-PROJECTION-005: flag-first --unrouted output shape aligned (topic_id=null, unrouted=true)', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: src } });

    const out = execSync(
      `node "${cliPath()}" material list --unrouted --config "${configPath}"`,
      { encoding: 'utf8' }
    );
    const report = JSON.parse(out);
    assert.equal(report.data.topic_id, null);
    assert.equal(report.data.unrouted, true);
    assert.equal(report.data.status, 'MATERIALS_LISTED');
  });
});

describe('MATERIAL-UNROUTED-GUARD: scope conflict runs before normalization', () => {
  it('MATERIAL-UNROUTED-GUARD-001: wrapper topicId=actual + unrouted=true → MATERIAL_LIST_SCOPE_CONFLICT', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Topic', topic_id: 'landscape-observation' });
    assert.throws(
      () => listMaterials({ dataRoot, topicId: 'landscape-observation', unrouted: true }),
      (e) => e.code === 'MATERIAL_LIST_SCOPE_CONFLICT'
    );
  });

  it('MATERIAL-UNROUTED-GUARD-002: wrapper topicId="_unrouted" + unrouted=true → MATERIAL_LIST_SCOPE_CONFLICT', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    assert.throws(
      () => listMaterials({ dataRoot, topicId: '_unrouted', unrouted: true }),
      (e) => e.code === 'MATERIAL_LIST_SCOPE_CONFLICT'
    );
  });

  it('MATERIAL-UNROUTED-GUARD-003: wrapper unrouted=true + topicId omitted succeeds', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: src } });

    const result = listMaterials({ dataRoot, unrouted: true });
    assert.ok(Array.isArray(result.items));
    assert.equal(result.items.length, 1);
  });

  it('MATERIAL-UNROUTED-GUARD-004: pure unrouted wrapper returns internal _unrouted scope marker', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: src } });

    const result = listMaterials({ dataRoot, unrouted: true });
    assert.equal(result.topic_id, '_unrouted');
    assert.ok(Array.isArray(result.items));
  });

  it('MATERIAL-UNROUTED-GUARD-005: positional listMaterials(dataRoot, "_unrouted") backward compatibility preserved', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: src } });

    const items = listMaterials(dataRoot, '_unrouted');
    assert.ok(Array.isArray(items));
    assert.equal(items.length, 1);
    assert.equal(items[0].object_type, 'material');
  });
});

describe('MATERIAL-UNROUTED-PRIVACY: public report safety', () => {
  it('MATERIAL-UNROUTED-PRIVACY-001: formal report is safe (no sha256 / original_ref / absolute path)', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    createTopic(dataRoot, { title: 'Priv', topic_id: 'priv-formal' });
    writeActiveTopic(dataRoot, 'priv-formal');
    const src = writeSource(tmp, 'paper.pdf', 'pdf-bytes');
    importMaterial({ dataRoot, draft: { source_file_path: src, topic_id: 'priv-formal' } });

    const report = runCli(configPath, `material list`);
    const serialized = JSON.stringify(report);
    assert.ok(!serialized.includes(tmp));
    assert.ok(!serialized.includes('"sha256"'));
    assert.ok(!serialized.includes('"original_ref"'));
    assert.ok(!serialized.includes('"extracted_ref"'));
    assert.ok(!serialized.includes('"original_filename"'));
  });

  it('MATERIAL-UNROUTED-PRIVACY-002: unrouted report is safe (no sha256 / original_ref / absolute path)', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'paper.pdf', 'pdf-bytes');
    importMaterial({ dataRoot, draft: { source_file_path: src } });

    const report = runCli(configPath, `material list --unrouted`);
    const serialized = JSON.stringify(report);
    assert.ok(!serialized.includes(tmp));
    assert.ok(!serialized.includes('"sha256"'));
    assert.ok(!serialized.includes('"original_ref"'));
    assert.ok(!serialized.includes('"extracted_ref"'));
    assert.ok(!serialized.includes('"original_filename"'));
    assert.ok(!serialized.includes('_unrouted'));
  });

  it('MATERIAL-UNROUTED-PRIVACY-003: reports expose no original_ref / extracted_ref / sha256 / original_filename / absolute paths / body', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    createTopic(dataRoot, { title: 'Priv', topic_id: 'priv-multi' });
    writeActiveTopic(dataRoot, 'priv-multi');
    const pdfSrc = writeSource(tmp, 'paper.pdf', 'SECRET-PDF-BODY');
    const mdSrc = writeSource(tmp, 'notes.md', 'SECRET-MD-BODY');
    importMaterial({ dataRoot, draft: { source_file_path: pdfSrc, topic_id: 'priv-multi' } });
    importMaterial({ dataRoot, draft: { source_file_path: mdSrc, topic_id: 'priv-multi' } });

    const formalReport = runCli(configPath, `material list`);
    clearActiveTopic(dataRoot);
    const unroutedReport = runCli(configPath, `material list --unrouted`);

    for (const report of [formalReport, unroutedReport]) {
      const serialized = JSON.stringify(report);
      assert.ok(!serialized.includes('SECRET-PDF-BODY'), 'report must not leak PDF body');
      assert.ok(!serialized.includes('SECRET-MD-BODY'), 'report must not leak MD body');
      assert.ok(!serialized.includes(tmp), 'report must not leak temp dir');
      assert.ok(!serialized.match(/"original_ref"\s*:/), 'report must not leak original_ref field');
      assert.ok(!serialized.match(/"extracted_ref"\s*:/), 'report must not leak extracted_ref field');
      assert.ok(!serialized.match(/"sha256"\s*:/), 'report must not leak sha256 field');
      assert.ok(!serialized.match(/"original_filename"\s*:/), 'report must not leak original_filename field');
    }
  });
});

describe('MATERIAL-UNROUTED-REGRESSION: prior contracts preserved', () => {
  it('MATERIAL-UNROUTED-REGRESSION-001: Material Import missing Topic → _unrouted fallback preserved', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'a.md', 'A');
    const m = importMaterial({ dataRoot, draft: { source_file_path: src } });
    assert.equal(m.topic_id, null);
    assert.ok(m.original_ref.startsWith('_unrouted/materials/originals/'));
  });

  it('MATERIAL-UNROUTED-REGRESSION-002: --unrouted argument-order independence preserved', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: src } });

    const before = JSON.parse(execSync(
      `node "${cliPath()}" material list --unrouted --config "${configPath}"`,
      { encoding: 'utf8' }
    ));
    const after = JSON.parse(execSync(
      `node "${cliPath()}" material list --config "${configPath}" --unrouted`,
      { encoding: 'utf8' }
    ));
    assert.deepEqual(before.data, after.data);
  });

  it('MATERIAL-UNROUTED-REGRESSION-003: Capture Review Runtime regression remains clean (pending-review contract intact)', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Capture', topic_id: 'capture-topic' });
    writeActiveTopic(dataRoot, 'capture-topic');

    const pending = listPendingReview(dataRoot);
    assert.ok(pending, 'listPendingReview wrapper shape intact');
    assert.equal(pending.topic_id, 'capture-topic');
    assert.ok(Array.isArray(pending.items));
    assert.equal(pending.items.length, 0);
  });
});

// ─── CLI integration ──────────────────────────────────────

describe('MATERIAL-CLI: integration', () => {
  it('MATERIAL-CLI-001: material import via CLI succeeds', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    createTopic(dataRoot, { title: 'CLI Topic', topic_id: 'cli-topic' });
    const src = writeSource(tmp, 'paper.pdf', 'CLI PDF body');

    const report = runCli(configPath, `material import --source-file-path "${src}" --topic-id cli-topic`);
    assert.equal(report.ok, true);
    assert.equal(report.status, 'MATERIAL_IMPORTED');
    assert.equal(report.data.status, 'MATERIAL_IMPORTED');
    assert.equal(report.data.material_type, 'pdf');
    assert.equal(report.data.extraction_status, 'pending');
    assert.equal(report.data.routed, true);
    assert.equal(report.data.original_preserved, true);
    assert.ok(report.data.material_id.startsWith('mat-'));
    assert.equal(report.data.original_ref, undefined);
    assert.equal(report.data.sha256, undefined);
  });

  it('MATERIAL-CLI-002: material import via --input JSON', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    createTopic(dataRoot, { title: 'CLI Input', topic_id: 'cli-input' });
    const src = writeSource(tmp, 'note.md', 'CLI MD body');
    const inputPath = join(tmp, 'input.json');
    writeFileSync(inputPath, JSON.stringify({ source_file_path: src, topic_id: 'cli-input' }));

    const report = runCli(configPath, `material import --input "${inputPath}"`);
    assert.equal(report.ok, true);
    assert.equal(report.data.material_type, 'markdown');
    assert.equal(report.data.extraction_status, 'extracted');
  });

  it('MATERIAL-CLI-003: material list via CLI returns safe items', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    createTopic(dataRoot, { title: 'List', topic_id: 'cli-list' });
    const src = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: src, topic_id: 'cli-list' } });

    const report = runCli(configPath, `material list --topic-id cli-list`);
    assert.equal(report.ok, true);
    assert.equal(report.status, 'MATERIALS_LISTED');
    assert.equal(report.data.status, 'MATERIALS_LISTED');
    assert.equal(report.data.topic_id, 'cli-list');
    assert.equal(report.data.count, 1);
    assert.equal(report.data.items[0].sha256, undefined);
    assert.equal(report.data.items[0].original_ref, undefined);
  });

  it('MATERIAL-CLI-004: material list --unrouted returns _unrouted items', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    clearActiveTopic(dataRoot);
    const src = writeSource(tmp, 'a.md', 'A');
    importMaterial({ dataRoot, draft: { source_file_path: src } });

    const report = runCli(configPath, `material list --unrouted`);
    assert.equal(report.ok, true);
    assert.equal(report.data.topic_id, null);
    assert.equal(report.data.unrouted, true);
    assert.equal(report.data.count, 1);
  });

  it('MATERIAL-CLI-005: material get via CLI returns safe report', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    createTopic(dataRoot, { title: 'Get', topic_id: 'cli-get' });
    const src = writeSource(tmp, 'a.md', 'A');
    const m = importMaterial({ dataRoot, draft: { source_file_path: src, topic_id: 'cli-get' } });

    const report = runCli(configPath, `material get --material-id ${m.material_id}`);
    assert.equal(report.ok, true);
    assert.equal(report.data.status, 'MATERIAL_SHOWN');
    assert.equal(report.data.material_id, m.material_id);
    assert.equal(report.data.original_ref, undefined);
    assert.equal(report.data.sha256, undefined);
  });

  it('MATERIAL-CLI-006: material list without topic-id, unrouted, or active topic fails with ACTIVE_TOPIC_NOT_SET', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    clearActiveTopic(dataRoot);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    let report;
    try {
      execSync(`node "${cliPath()}" material list --config "${configPath}"`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
      assert.fail('expected CLI error');
    } catch (e) {
      report = JSON.parse(e.stdout.toString());
    }
    assert.equal(report.ok, false);
    assert.equal(report.status, 'ACTIVE_TOPIC_NOT_SET');
  });

  it('MATERIAL-CLI-007: unknown material subcommand returns UNKNOWN_SUBCOMMAND', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    const configPath = writeConfig(tmp, { version: 1, workspace: { data_root: dataRoot } });
    let report;
    try {
      execSync(`node "${cliPath()}" material frobnicate --config "${configPath}"`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
      assert.fail('expected CLI error');
    } catch (e) {
      report = JSON.parse(e.stdout.toString());
    }
    assert.equal(report.ok, false);
    assert.equal(report.status, 'UNKNOWN_SUBCOMMAND');
  });

  it('MATERIAL-CLI-008: material command appears in help text', () => {
    const out = execSync(`node "${cliPath()}" --help`, { encoding: 'utf8' });
    assert.ok(out.includes('Material commands:'));
    assert.ok(out.includes('material import'));
    assert.ok(out.includes('material list'));
    assert.ok(out.includes('material get'));
  });

  it('MATERIAL-CLI-009: material not in RESERVED_NOT_IMPLEMENTED list (no COMMAND_NOT_IMPLEMENTED)', () => {
    const out = execSync(`node "${cliPath()}" --help`, { encoding: 'utf8' });
    const reservedSection = out.split('Reserved but not implemented:')[1] ?? '';
    assert.ok(!reservedSection.includes('material'));
  });
});

// ─── privacy / boundary ───────────────────────────────────

describe('MATERIAL-PRIVACY: report sanitization', () => {
  it('MATERIAL-PRIVACY-001: import report JSON contains no absolute paths', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Priv', topic_id: 'priv-topic' });
    const src = writeSource(tmp, 'paper.pdf', 'pdf-bytes');
    const m = importMaterial({ dataRoot, draft: { source_file_path: src, topic_id: 'priv-topic' } });
    const report = JSON.stringify(projectImportReport(m));
    assert.ok(!report.includes(tmp), 'import report must not leak temp dir absolute path');
    assert.ok(!report.includes(src), 'import report must not leak source absolute path');
  });

  it('MATERIAL-PRIVACY-002: material record frontmatter stores only relative original_ref', () => {
    const tmp = track(makeTemp());
    const dataRoot = initFreshWorkspace(tmp);
    createTopic(dataRoot, { title: 'Priv 2', topic_id: 'priv-topic-2' });
    const src = writeSource(tmp, 'paper.pdf', 'pdf-bytes');
    const m = importMaterial({ dataRoot, draft: { source_file_path: src, topic_id: 'priv-topic-2' } });
    const recordPath = findMaterialRecordFile(dataRoot, m.material_id);
    const { frontmatter } = readCanonicalMarkdown(recordPath);
    assert.ok(!frontmatter.original_ref.startsWith('/'));
    assert.ok(!frontmatter.original_ref.includes(tmp));
  });
});
