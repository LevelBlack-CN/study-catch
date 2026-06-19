import { readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { CONFIG_FILE_NAME, SUPPORTED_ADAPTER_KEYS } from './constants.mjs';
import { StudyCatchError } from './errors.mjs';
import { expandHome, normalizeAbsolutePath, assertPathOutside, assertWritableDirectory } from './paths.mjs';
import { parseYamlObject } from './yaml-safe.mjs';
import { resolveWorkspacePaths } from './workspace-paths.mjs';

const VALID_STORAGE_MODES = Object.freeze(['default', 'compatibility']);

export function resolveConfigPath({ explicitConfigPath, env = {}, cwd, homeDir }) {
  if (explicitConfigPath) {
    return normalizeAbsolutePath(explicitConfigPath, { cwd });
  }
  if (env.STUDY_CATCH_CONFIG) {
    return normalizeAbsolutePath(env.STUDY_CATCH_CONFIG, { cwd });
  }
  const cwdConfig = join(cwd, CONFIG_FILE_NAME);
  const homeConfig = join(homeDir, '.config', 'study-catch', 'config.yaml');
  return { cwdConfig, homeConfig, searched: true };
}

function tryReadConfig(candidates, cwd) {
  if (!candidates.searched) {
    const p = typeof candidates === 'string' ? candidates : candidates;
    try {
      return { content: readFileSync(p, 'utf8'), source: 'explicit', path: p };
    } catch {
      throw new StudyCatchError('CONFIG_NOT_FOUND', 'Config file not found.', {});
    }
  }
  try {
    const resolved = normalizeAbsolutePath(candidates.cwdConfig, { cwd });
    return { content: readFileSync(resolved, 'utf8'), source: 'cwd', path: resolved };
  } catch {}
  try {
    return { content: readFileSync(candidates.homeConfig, 'utf8'), source: 'home', path: candidates.homeConfig };
  } catch {}
  throw new StudyCatchError('CONFIG_NOT_FOUND', 'No config file found. Run setup or provide --config.', {});
}

function validateConfig(config) {
  if (config === null || typeof config !== 'object' || Array.isArray(config)) {
    throw new StudyCatchError('CONFIG_SHAPE_INVALID', 'Config must be a YAML object.', {});
  }

  const ws = config.workspace;
  if (!ws || typeof ws.data_root !== 'string' || ws.data_root.trim() === '') {
    throw new StudyCatchError('CONFIG_DATA_ROOT_REQUIRED', 'workspace.data_root is required and must be a non-empty string.', {});
  }

  if (ws.storage_mode !== undefined) {
    if (typeof ws.storage_mode !== 'string' || !VALID_STORAGE_MODES.includes(ws.storage_mode)) {
      throw new StudyCatchError('CONFIG_STORAGE_MODE_INVALID', `workspace.storage_mode must be one of: ${VALID_STORAGE_MODES.join(', ')}.`, {});
    }
  }

  const adapters = config.runtime?.adapters;
  if (adapters !== undefined) {
    if (adapters === null || typeof adapters !== 'object' || Array.isArray(adapters)) {
      throw new StudyCatchError('CONFIG_ADAPTERS_SHAPE_INVALID', 'runtime.adapters must be an object.', {});
    }
    for (const [key, val] of Object.entries(adapters)) {
      if (!SUPPORTED_ADAPTER_KEYS.includes(key)) {
        throw new StudyCatchError('CONFIG_UNKNOWN_ADAPTER', `Unknown adapter: "${key}".`, {});
      }
      if (typeof val !== 'boolean') {
        throw new StudyCatchError('CONFIG_ADAPTER_VALUE_INVALID', `Adapter "${key}" value must be boolean.`, {});
      }
    }
  }
}

export function loadConfig({ explicitConfigPath, env = process.env, cwd = process.cwd(), homeDir, ossRoot }) {
  homeDir = homeDir ?? (env.HOME || env.USERPROFILE || '/');
  const effectiveHome = expandHome(homeDir);

  const candidates = resolveConfigPath({ explicitConfigPath, env, cwd, homeDir: effectiveHome });
  const { content, source, path: configPath } = tryReadConfig(candidates, cwd);

  const config = parseYamlObject(content, 'CONFIG_YAML_INVALID');
  validateConfig(config);

  const dataRootRaw = config.workspace.data_root;
  // Relative data_root resolves against the config file's directory, not
  // process.cwd(). This keeps the data root stable when the same config is
  // invoked from different working directories (e.g. a Host AI running in a
  // scratch CWD vs. the repo root). Absolute paths and ~ expansion still work.
  const configDir = dirname(configPath);
  const dataRoot = normalizeAbsolutePath(dataRootRaw, { cwd: configDir });

  assertWritableDirectory(dataRoot, {
    missing: 'DATA_ROOT_NOT_FOUND',
    notWritable: 'DATA_ROOT_NOT_WRITABLE'
  });

  if (ossRoot) {
    const normOss = normalizeAbsolutePath(ossRoot, { cwd });
    assertPathOutside(normOss, dataRoot, 'DATA_ROOT_INSIDE_OSS');
  }

  const adapters = config.runtime?.adapters ?? {};
  const enabledAdapters = Object.entries(adapters).filter(([, v]) => v === true).map(([k]) => k);
  const storageMode = config.workspace?.storage_mode ?? 'default';

  const workspacePaths = resolveWorkspacePaths(dataRoot, config.workspace);

  return {
    config,
    configSource: source,
    configPath,
    dataRoot,
    enabledAdapters,
    storageMode,
    workspacePaths
  };
}
