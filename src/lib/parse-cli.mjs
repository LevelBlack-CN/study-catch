import { parseArgs } from 'node:util';
import { VERSION, RESERVED_NOT_IMPLEMENTED_COMMANDS, IMPLEMENTED_COMMANDS } from './constants.mjs';
import { StudyCatchError } from './errors.mjs';

const GLOBAL_OPTIONS = {
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
  config: { type: 'string' },
  out: { type: 'string' },
  input: { type: 'string' }
};

const ALLOW_POSITIONALS = true;

const TOPIC_SUBCOMMANDS = Object.freeze(['create', 'list', 'switch', 'current', 'link-plan']);
const CAPTURE_SUBCOMMANDS = Object.freeze(['add', 'list', 'pending-review', 'confirm', 'correct', 'reject', 'import']);
const MATERIAL_SUBCOMMANDS = Object.freeze(['import', 'list', 'get']);
const TAG_SUBCOMMANDS = Object.freeze(['add', 'propose', 'confirm', 'reject', 'list']);
const DIGEST_SUBCOMMANDS = Object.freeze(['prepare', 'create', 'revise', 'approve', 'list', 'get', 'render']);
const SCHEDULE_SUBCOMMANDS = Object.freeze(['add', 'list', 'due', 'complete']);
const FEYNMAN_SUBCOMMANDS = Object.freeze(['start', 'answer', 'feedback', 'complete', 'list', 'get']);
const EXPORT_SUBCOMMANDS = Object.freeze(['topic', 'digest', 'feynman', 'markmap']);

const MATERIAL_BOOLEAN_FLAGS = Object.freeze(['--unrouted']);

export function parseCliArgs(argv) {
  let result;
  try {
    result = parseArgs({ args: argv, options: GLOBAL_OPTIONS, allowPositionals: ALLOW_POSITIONALS, strict: false });
  } catch (e) {
    throw new StudyCatchError('CLI_PARSE_ERROR', e.message, {});
  }

  const positionals = result.positionals ?? [];
  const values = result.values;

  if (values.help) {
    return { command: 'help', help: true, version: false, configPath: undefined, outPath: undefined, inputPath: undefined, subcommand: undefined, positionalArgs: [], flags: {} };
  }

  if (values.version) {
    return { command: 'version', help: false, version: true, configPath: undefined, outPath: undefined, inputPath: undefined, subcommand: undefined, positionalArgs: [], flags: {} };
  }

  const command = positionals[0];

  if (!command) {
    throw new StudyCatchError('UNKNOWN_COMMAND', 'No command specified.', {});
  }

  const configPath = values.config;
  const outPath = values.out;
  const inputPath = values.input;

  if (command === 'doctor') {
    return { command: 'doctor', help: false, version: false, configPath, outPath, inputPath: undefined, subcommand: undefined, positionalArgs: [], flags: {} };
  }

  if (command === 'init') {
    return { command: 'init', help: false, version: false, configPath, outPath: undefined, inputPath: undefined, subcommand: undefined, positionalArgs: [], flags: {} };
  }

  if (command === 'topic') {
    const subcommand = positionals[1];
    if (!subcommand) {
      throw new StudyCatchError('CLI_PARSE_ERROR', 'topic requires a subcommand: create, list, switch, current, link-plan.', {});
    }
    if (!TOPIC_SUBCOMMANDS.includes(subcommand)) {
      throw new StudyCatchError('UNKNOWN_SUBCOMMAND', `Unknown topic subcommand: "${subcommand}". Valid: ${TOPIC_SUBCOMMANDS.join(', ')}.`, {});
    }
    const positionalArgs = positionals.slice(2);
    return { command: 'topic', help: false, version: false, configPath, outPath: undefined, inputPath, subcommand, positionalArgs, flags: parseExtraFlags(argv, ['--title', '--topic-id', '--learning-purpose', '--status', '--visibility', '--content', '--input']) };
  }

  if (command === 'capture') {
    const subcommand = positionals[1];
    if (!subcommand) {
      throw new StudyCatchError('CLI_PARSE_ERROR', 'capture requires a subcommand: add, list, pending-review, confirm, correct, reject, import.', {});
    }
    if (!CAPTURE_SUBCOMMANDS.includes(subcommand)) {
      throw new StudyCatchError('UNKNOWN_SUBCOMMAND', `Unknown capture subcommand: "${subcommand}". Valid: ${CAPTURE_SUBCOMMANDS.join(', ')}.`, {});
    }
    const positionalArgs = positionals.slice(2);
    return { command: 'capture', help: false, version: false, configPath, outPath: undefined, inputPath, subcommand, positionalArgs, flags: parseExtraFlags(argv, ['--input-type', '--topic-id', '--content', '--corrected-text', '--notes', '--source', '--photo-path', '--producer', '--source-fidelity', '--review-status', '--write-authorization', '--input']) };
  }

  if (command === 'material') {
    const subcommand = positionals[1];
    if (!subcommand) {
      throw new StudyCatchError('CLI_PARSE_ERROR', 'material requires a subcommand: import, list, get.', {});
    }
    if (!MATERIAL_SUBCOMMANDS.includes(subcommand)) {
      throw new StudyCatchError('UNKNOWN_SUBCOMMAND', `Unknown material subcommand: "${subcommand}". Valid: ${MATERIAL_SUBCOMMANDS.join(', ')}.`, {});
    }
    const positionalArgs = positionals.slice(2);
    return { command: 'material', help: false, version: false, configPath, outPath: undefined, inputPath, subcommand, positionalArgs, flags: parseExtraFlags(argv, ['--topic-id', '--unrouted', '--material-id', '--source-file-path', '--material-type', '--description', '--source', '--review-status', '--visibility', '--input'], MATERIAL_BOOLEAN_FLAGS) };
  }

  if (command === 'tag') {
    const subcommand = positionals[1];
    if (!subcommand) {
      throw new StudyCatchError('CLI_PARSE_ERROR', 'tag requires a subcommand: add, propose, confirm, reject, list.', {});
    }
    if (!TAG_SUBCOMMANDS.includes(subcommand)) {
      throw new StudyCatchError('UNKNOWN_SUBCOMMAND', `Unknown tag subcommand: "${subcommand}". Valid: ${TAG_SUBCOMMANDS.join(', ')}.`, {});
    }
    const positionalArgs = positionals.slice(2);
    return { command: 'tag', help: false, version: false, configPath, outPath: undefined, inputPath, subcommand, positionalArgs, flags: parseExtraFlags(argv, ['--topic-id', '--label', '--tag-type', '--tag-id', '--visibility', '--target-refs', '--input']) };
  }

  if (command === 'digest') {
    const subcommand = positionals[1];
    if (!subcommand) {
      throw new StudyCatchError('CLI_PARSE_ERROR', 'digest requires a subcommand: prepare, create, revise, approve, list, get, render.', {});
    }
    if (!DIGEST_SUBCOMMANDS.includes(subcommand)) {
      throw new StudyCatchError('UNKNOWN_SUBCOMMAND', `Unknown digest subcommand: "${subcommand}". Valid: ${DIGEST_SUBCOMMANDS.join(', ')}.`, {});
    }
    const positionalArgs = positionals.slice(2);
    if (subcommand === 'render') {
      const knownRenderFlags = new Set(['--config', '--digest-id', '--profile', '--shareable', '--help', '--version', '--input']);
      const unknown = [];
      for (const tok of argv) {
        if (typeof tok !== 'string') continue;
        if (!tok.startsWith('--')) continue;
        const base = tok.split('=')[0];
        if (!knownRenderFlags.has(base)) {
          unknown.push(base);
        }
      }
      if (unknown.length > 0) {
        throw new StudyCatchError('DIGEST_RENDER_UNKNOWN_FLAG', `Unknown flag(s) for digest render: ${unknown.join(', ')}. Valid: --config, --digest-id, --profile, --shareable.`, { unknown });
      }
    }
    return { command: 'digest', help: false, version: false, configPath, outPath: undefined, inputPath, subcommand, positionalArgs, flags: parseExtraFlags(argv, ['--topic-id', '--packet-id', '--digest-id', '--profile', '--content', '--shareable', '--input'], ['--shareable']) };
  }

  if (command === 'schedule') {
    const subcommand = positionals[1];
    if (!subcommand) {
      throw new StudyCatchError('CLI_PARSE_ERROR', 'schedule requires a subcommand: add, list, due, complete.', {});
    }
    if (!SCHEDULE_SUBCOMMANDS.includes(subcommand)) {
      throw new StudyCatchError('UNKNOWN_SUBCOMMAND', `Unknown schedule subcommand: "${subcommand}". Valid: ${SCHEDULE_SUBCOMMANDS.join(', ')}.`, {});
    }
    const positionalArgs = positionals.slice(2);
    return { command: 'schedule', help: false, version: false, configPath, outPath: undefined, inputPath, subcommand, positionalArgs, flags: parseExtraFlags(argv, ['--topic-id', '--schedule-id', '--cadence', '--profile', '--at', '--next-due-at', '--enabled', '--input']) };
  }

  if (command === 'feynman') {
    const subcommand = positionals[1];
    if (!subcommand) {
      throw new StudyCatchError('CLI_PARSE_ERROR', 'feynman requires a subcommand: start, answer, feedback, complete, list, get.', {});
    }
    if (!FEYNMAN_SUBCOMMANDS.includes(subcommand)) {
      throw new StudyCatchError('UNKNOWN_SUBCOMMAND', `Unknown feynman subcommand: "${subcommand}". Valid: ${FEYNMAN_SUBCOMMANDS.join(', ')}.`, {});
    }
    const positionalArgs = positionals.slice(2);

    const feynmanKnownFlagsBySub = {
      start: ['--config', '--topic-id', '--digest-id', '--interaction-type', '--prompt', '--input', '--help', '--version'],
      answer: ['--config', '--interaction-id', '--answer', '--input', '--help', '--version'],
      feedback: ['--config', '--interaction-id', '--feedback', '--source', '--input', '--help', '--version'],
      complete: ['--config', '--interaction-id', '--user-correction', '--input', '--help', '--version'],
      list: ['--config', '--topic-id', '--help', '--version'],
      get: ['--config', '--interaction-id', '--content', '--help', '--version']
    };
    const knownSet = new Set(feynmanKnownFlagsBySub[subcommand] ?? []);
    const unknown = [];
    for (const tok of argv) {
      if (typeof tok !== 'string') continue;
      if (!tok.startsWith('--')) continue;
      const base = tok.split('=')[0];
      if (!knownSet.has(base)) {
        unknown.push(base);
      }
    }
    if (unknown.length > 0) {
      const upper = subcommand.toUpperCase().replace(/-/g, '_');
      throw new StudyCatchError(
        `FEYNMAN_${upper}_UNKNOWN_FLAG`,
        `Unknown flag(s) for feynman ${subcommand}: ${unknown.join(', ')}.`,
        { unknown }
      );
    }

    const feynmanKnownFlags = ['--topic-id', '--digest-id', '--interaction-type', '--prompt', '--interaction-id', '--answer', '--feedback', '--source', '--user-correction', '--content', '--input'];
    const feynmanBooleanFlags = subcommand === 'get' ? ['--content'] : [];
    return {
      command: 'feynman',
      help: false,
      version: false,
      configPath,
      outPath: undefined,
      inputPath,
      subcommand,
      positionalArgs,
      flags: parseExtraFlags(argv, feynmanKnownFlags, feynmanBooleanFlags)
    };
  }

  if (command === 'export') {
    const subcommand = positionals[1];
    if (!subcommand) {
      throw new StudyCatchError('CLI_PARSE_ERROR', 'export requires a subcommand: topic, digest, feynman, markmap.', {});
    }
    if (!EXPORT_SUBCOMMANDS.includes(subcommand)) {
      throw new StudyCatchError('UNKNOWN_SUBCOMMAND', `Unknown export subcommand: "${subcommand}". Valid: ${EXPORT_SUBCOMMANDS.join(', ')}.`, {});
    }
    const positionalArgs = positionals.slice(2);

    const exportKnownFlagsBySub = {
      topic: ['--config', '--topic-id', '--format', '--out', '--include-private', '--input', '--help', '--version'],
      digest: ['--config', '--digest-id', '--format', '--profile', '--shareable', '--include-private', '--out', '--input', '--help', '--version'],
      feynman: ['--config', '--interaction-id', '--format', '--out', '--include-private', '--input', '--help', '--version'],
      markmap: ['--config', '--topic-id', '--digest-id', '--interaction-id', '--include-private', '--out', '--input', '--help', '--version']
    };
    const knownSet = new Set(exportKnownFlagsBySub[subcommand] ?? []);
    const unknown = [];
    for (const tok of argv) {
      if (typeof tok !== 'string') continue;
      if (!tok.startsWith('--')) continue;
      const base = tok.split('=')[0];
      if (!knownSet.has(base)) {
        unknown.push(base);
      }
    }
    if (unknown.length > 0) {
      const upper = subcommand.toUpperCase().replace(/-/g, '_');
      throw new StudyCatchError(
        `EXPORT_${upper}_UNKNOWN_FLAG`,
        `Unknown flag(s) for export ${subcommand}: ${unknown.join(', ')}.`,
        { unknown }
      );
    }

    const exportKnownFlags = ['--topic-id', '--digest-id', '--interaction-id', '--format', '--profile', '--shareable', '--include-private', '--out', '--input'];
    const exportBooleanFlags = subcommand === 'markmap' ? ['--include-private'] : ['--shareable', '--include-private'];
    return {
      command: 'export',
      help: false,
      version: false,
      configPath,
      outPath,
      inputPath,
      subcommand,
      positionalArgs,
      flags: parseExtraFlags(argv, exportKnownFlags, exportBooleanFlags)
    };
  }

  if (RESERVED_NOT_IMPLEMENTED_COMMANDS.includes(command)) {
    throw new StudyCatchError('COMMAND_NOT_IMPLEMENTED', `Command "${command}" is reserved but not implemented yet.`, {});
  }

  throw new StudyCatchError('UNKNOWN_COMMAND', `Unknown command: "${command}".`, {});
}

function parseExtraFlags(argv, knownFlags, booleanFlags = []) {
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (booleanFlags.includes(token)) {
      flags[token.slice(2)] = true;
      continue;
    }
    for (const flag of knownFlags) {
      if (booleanFlags.includes(flag)) continue;
      if (token === flag && i + 1 < argv.length) {
        flags[flag.slice(2)] = argv[i + 1];
        i++;
        break;
      }
    }
  }
  return flags;
}

export function buildHelpText() {
  return [
    'StudyCatch',
    'Catch anywhere. Learn continuously.',
    '',
    'Usage:',
    '  node src/cli.mjs --help',
    '  node src/cli.mjs --version',
    '  node src/cli.mjs init --config <path>',
    '  node src/cli.mjs doctor --config <path>',
    '  node src/cli.mjs doctor --config <path> --out <data-root-relative-or-absolute-path>',
    '',
    'Topic commands:',
    '  node src/cli.mjs topic create --config <path> --title <title> [--topic-id <id>] [--learning-purpose <text>]',
    '  node src/cli.mjs topic create --config <path> --input <json>',
    '  node src/cli.mjs topic list --config <path>',
    '  node src/cli.mjs topic switch --config <path> --topic-id <id>',
    '  node src/cli.mjs topic current --config <path>',
    '  node src/cli.mjs topic link-plan --config <path> --topic-id <id> --input <json>',
    '',
    'Capture commands:',
    '  node src/cli.mjs capture add --config <path> --input-type <type> --content <text> [--topic-id <id>] [--producer <p>] [--write-authorization <v>]',
    '  node src/cli.mjs capture add --config <path> --input <json>',
    '  node src/cli.mjs capture list --config <path> --topic-id <id>',
    '  node src/cli.mjs capture pending-review --config <path> --topic-id <id>',
    '  node src/cli.mjs capture confirm --config <path> <capture-id>',
    '  node src/cli.mjs capture confirm --config <path> --input <json>',
    '  node src/cli.mjs capture correct --config <path> <capture-id> --corrected-text <text>',
    '  node src/cli.mjs capture correct --config <path> --input <json>',
    '  node src/cli.mjs capture reject --config <path> <capture-id>',
    '  node src/cli.mjs capture import --config <path> --photo-path <path> --content <text> [--topic-id <id>]',
    '  node src/cli.mjs capture import --config <path> --input <json>',
    '    # --producer: user | agent-faithful | agent-derived | agent-original | external-extracted',
    '    # --write-authorization: direct-user-request | explicit-user-confirmation',
    '    #   (legacy-unspecified is read-only for pre-v0.1.1 captures)',
    '    # For agent-derived, derived_from_refs MUST be supplied via --input JSON',
    '',
    'Material commands:',
    '  node src/cli.mjs material import --config <path> --source-file-path <path> [--topic-id <id>] [--material-type <type>]',
    '  node src/cli.mjs material import --config <path> --input <json>',
    '  node src/cli.mjs material list --config <path> --topic-id <id>',
    '  node src/cli.mjs material list --config <path> --unrouted',
    '  node src/cli.mjs material get --config <path> --material-id <id>',
    '',
    'Tag commands:',
    '  node src/cli.mjs tag add --config <path> --label <text> [--tag-type user|agent-suggested|system|relationship] [--topic-id <id>]',
    '  node src/cli.mjs tag add --config <path> --input <json>',
    '  node src/cli.mjs tag propose --config <path> --label <text> [--topic-id <id>]',
    '  node src/cli.mjs tag confirm --config <path> --tag-id <id>',
    '  node src/cli.mjs tag reject --config <path> --tag-id <id>',
    '  node src/cli.mjs tag list --config <path> [--topic-id <id>]',
    '',
    'Digest commands:',
    '  node src/cli.mjs digest prepare --config <path> [--topic-id <id>]',
    '  node src/cli.mjs digest create --config <path> --input <json>',
    '  node src/cli.mjs digest revise --config <path> --digest-id <id> --input <json>',
    '  node src/cli.mjs digest approve --config <path> --digest-id <id>',
    '  node src/cli.mjs digest list --config <path> [--topic-id <id>]',
    '  node src/cli.mjs digest get --config <path> --digest-id <id> [--content]',
    '  node src/cli.mjs digest render --config <path> --digest-id <id> [--shareable] [--profile quick-review|topic-summary|shareable-review]',
    '    # default + --shareable → privacy-safe (excludes private_notes)',
    '    # --profile quick-review|topic-summary → local opt-in (includes private_notes)',
    '',
    'Schedule commands:',
    '  node src/cli.mjs schedule add --config <path> --cadence daily|weekly [--topic-id <id>] [--profile <p>] [--next-due-at <iso>]',
    '  node src/cli.mjs schedule list --config <path> [--topic-id <id>]',
    '  node src/cli.mjs schedule due --config <path> [--at <iso>]',
    '  node src/cli.mjs schedule complete --config <path> --schedule-id <id>',
    '',
    'Feynman commands:',
    '  node src/cli.mjs feynman start --config <path> --prompt <text> [--topic-id <id>] [--digest-id <id>] [--interaction-type <type>]',
    '  node src/cli.mjs feynman start --config <path> --input <json>',
    '  node src/cli.mjs feynman answer --config <path> --interaction-id <id> --answer <text>',
    '  node src/cli.mjs feynman answer --config <path> --input <json>',
    '  node src/cli.mjs feynman feedback --config <path> --interaction-id <id> --feedback <text> [--source agent-suggested|user-confirmed]',
    '  node src/cli.mjs feynman complete --config <path> --interaction-id <id> [--user-correction <text>]',
    '  node src/cli.mjs feynman list --config <path> [--topic-id <id>]',
    '  node src/cli.mjs feynman get --config <path> --interaction-id <id> [--content]',
    '',
    'Export commands:',
    '  node src/cli.mjs export topic --config <path> --topic-id <id> [--format markdown] [--out <relative-path>] [--include-private]',
    '  node src/cli.mjs export digest --config <path> --digest-id <id> [--format markdown] [--profile quick-review|topic-summary|shareable-review] [--shareable] [--include-private] [--out <relative-path>]',
    '  node src/cli.mjs export feynman --config <path> --interaction-id <id> [--format markdown] [--out <relative-path>] [--include-private]',
    '  node src/cli.mjs export markmap --config <path> (--topic-id <id> | --digest-id <id> | --interaction-id <id>) [--out <relative-path>]',
    '    # markmap output is always shareable-safe (no --include-private accepted)',
    '',
    'Implemented:',
    ...IMPLEMENTED_COMMANDS.map(c => `  ${c}`),
    '',
    'Reserved but not implemented:',
    ...RESERVED_NOT_IMPLEMENTED_COMMANDS.map(c => `  ${c}`)
  ].join('\n');
}
