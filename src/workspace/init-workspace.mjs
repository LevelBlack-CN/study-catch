import { join } from 'node:path';
import { mkdirSync, existsSync } from 'node:fs';
import { ensureWorkspaceDirs } from '../lib/workspace-paths.mjs';
import { StudyCatchError } from '../lib/errors.mjs';

export function initWorkspace(dataRoot, workspaceConfig) {
  if (!existsSync(dataRoot)) {
    throw new StudyCatchError('INIT_DATA_ROOT_NOT_FOUND', 'Data root directory does not exist.', {});
  }

  const created = ensureWorkspaceDirs(dataRoot, workspaceConfig);

  const unroutedDir = join(dataRoot, workspaceConfig?.unrouted_dir ?? '_unrouted');
  const subdirs = [join(unroutedDir, 'captures'), join(unroutedDir, 'attachments'), join(unroutedDir, 'materials')];
  for (const sub of subdirs) {
    if (!existsSync(sub)) {
      mkdirSync(sub, { recursive: true });
      created.push(sub.split('/').slice(-2).join('/'));
    }
  }

  const stateDir = join(dataRoot, workspaceConfig?.state_dir ?? 'state');
  if (!existsSync(stateDir)) {
    mkdirSync(stateDir, { recursive: true });
    created.push('state');
  }

  const reviewSchedulesDir = join(stateDir, 'review-schedules');
  if (!existsSync(reviewSchedulesDir)) {
    mkdirSync(reviewSchedulesDir, { recursive: true });
    created.push('state/review-schedules');
  }

  const feynmanStateDir = join(stateDir, 'feynman-interactions');
  if (!existsSync(feynmanStateDir)) {
    mkdirSync(feynmanStateDir, { recursive: true });
    created.push('state/feynman-interactions');
  }

  const reportsDir = join(dataRoot, workspaceConfig?.reports_dir ?? 'reports');
  const digestPacketsDir = join(reportsDir, 'digest-source-packets');
  if (!existsSync(digestPacketsDir)) {
    mkdirSync(digestPacketsDir, { recursive: true });
    created.push('reports/digest-source-packets');
  }

  const exportsReportsDir = join(reportsDir, 'exports');
  if (!existsSync(exportsReportsDir)) {
    mkdirSync(exportsReportsDir, { recursive: true });
    created.push('reports/exports');
  }

  return { created, dataRoot };
}
