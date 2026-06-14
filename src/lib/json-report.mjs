import { resolve, normalize, sep } from 'node:path';
import { StudyCatchError } from './errors.mjs';
import { atomicWriteJson } from './atomic-write.mjs';

export function createReport({ ok, command, status, warnings = [], errors = [], data = {}, writtenFiles = [], generatedFiles = [] }) {
  return {
    ok,
    command,
    status,
    warnings,
    errors,
    data,
    written_files: writtenFiles,
    generated_files: generatedFiles
  };
}

export function writeJsonReport(report, { outPath, allowedRoot }) {
  if (!outPath) return;

  const resolved = resolve(outPath);
  const normAllowed = normalize(allowedRoot) + sep;
  const normResolved = normalize(resolved) + sep;

  if (normResolved !== normAllowed && !normResolved.startsWith(normAllowed)) {
    throw new StudyCatchError('REPORT_OUTPUT_OUTSIDE_DATA_ROOT', 'Report output must be inside the configured data root.', {});
  }

  const relPath = resolved.slice(normalize(allowedRoot).length).replace(/^[/\\]+/, '');
  report.written_files.push(relPath);

  atomicWriteJson(resolved, report, { allowedRoot, errorCode: 'ATOMIC_WRITE_ERROR' });
}
