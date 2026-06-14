import { join } from 'node:path';
import { mkdirSync, existsSync } from 'node:fs';
import { assertSafeRelativePath } from './paths.mjs';
import { StudyCatchError } from './errors.mjs';

export const DEFAULT_WORKSPACE_DIRECTORIES = Object.freeze({
  topics_dir: 'topics',
  unrouted_dir: '_unrouted',
  attachments_dir: 'attachments',
  exports_dir: 'exports',
  reports_dir: 'reports',
  state_dir: 'state'
});

export const WORKSPACE_DIRS = Object.freeze(
  Object.values(DEFAULT_WORKSPACE_DIRECTORIES)
);

export function normalizeWorkspaceConfig(workspaceConfig = {}) {
  if (workspaceConfig === null || typeof workspaceConfig !== 'object' || Array.isArray(workspaceConfig)) {
    throw new StudyCatchError('WORKSPACE_CONFIG_INVALID', 'workspace config must be a plain object.', {});
  }

  const result = {};
  for (const [key, defaultDir] of Object.entries(DEFAULT_WORKSPACE_DIRECTORIES)) {
    const custom = workspaceConfig[key];
    if (custom !== undefined) {
      if (typeof custom !== 'string' || custom.trim() === '') {
        throw new StudyCatchError('WORKSPACE_DIR_INVALID', `workspace.${key} must be a non-empty string.`, {});
      }
      assertSafeRelativePath(custom, 'WORKSPACE_DIR_TRAVERSAL');
      result[key] = custom;
    } else {
      result[key] = defaultDir;
    }
  }
  return result;
}

export function resolveWorkspacePaths(dataRoot, workspaceConfig) {
  const normalized = normalizeWorkspaceConfig(workspaceConfig);
  const relative = {};
  const absolute = {};
  for (const [key, dir] of Object.entries(normalized)) {
    const relKey = key.replace(/_dir$/, '');
    relative[relKey] = dir;
    absolute[relKey + 'Dir'] = join(dataRoot, dir);
  }
  return { relative, absolute };
}

export function ensureWorkspaceDirs(dataRoot, workspaceConfig) {
  const normalized = normalizeWorkspaceConfig(workspaceConfig);
  const created = [];
  for (const dir of Object.values(normalized)) {
    const full = join(dataRoot, dir);
    if (!existsSync(full)) {
      mkdirSync(full, { recursive: true });
      created.push(dir);
    }
  }
  return created;
}
