import { parse as yamlParse, stringify as yamlStringify } from 'yaml';
import { StudyCatchError } from './errors.mjs';

export function parseYamlObject(text, errorCode = 'CONFIG_YAML_INVALID') {
  let result;
  try {
    result = yamlParse(text);
  } catch {
    throw new StudyCatchError(errorCode, 'YAML could not be parsed.', {});
  }

  if (result === null || typeof result !== 'object' || Array.isArray(result)) {
    throw new StudyCatchError(errorCode, 'YAML must resolve to a plain object.', {});
  }

  return result;
}

export function sortObjectKeysDeep(value) {
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(sortObjectKeysDeep);
  const sorted = {};
  for (const key of Object.keys(value).sort()) {
    sorted[key] = sortObjectKeysDeep(value[key]);
  }
  return sorted;
}

export function stringifyYamlObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new StudyCatchError('YAML_OBJECT_REQUIRED', 'Top-level value must be a plain object.', {});
  }
  const sorted = sortObjectKeysDeep(value);
  return yamlStringify(sorted, { lineWidth: 0, sortMapEntries: true }) + '\n';
}

export const stringifyYaml = stringifyYamlObject;
