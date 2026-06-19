export const PRODUCT_NAME = 'StudyCatch';
export const CLI_NAME = 'study-catch';
export const VERSION = '0.1.1';

export const MINIMUM_NODE_MAJOR = 20;

export const SUPPORTED_ADAPTER_KEYS = Object.freeze([
  'claude_code',
  'codex',
  'openclaw',
  'workbuddy',
  'portable_core_only'
]);

export const RESERVED_NOT_IMPLEMENTED_COMMANDS = Object.freeze([
  'privacy'
]);

export const IMPLEMENTED_COMMANDS = Object.freeze([
  'doctor',
  'init',
  'topic',
  'capture',
  'material',
  'tag',
  'digest',
  'schedule',
  'feynman',
  'export'
]);

export const VALID_TOPIC_STATUS = Object.freeze(['active', 'paused', 'archived', 'demo']);
export const VALID_CAPTURE_INPUT_TYPES = Object.freeze(['text', 'voice', 'handwritten-photo']);
export const RESERVED_CAPTURE_INPUT_TYPES = Object.freeze(['image', 'file', 'markdown-import']);

export const CONFIG_FILE_NAME = 'study-catch.config.local.yaml';
