#!/usr/bin/env node

import { PRODUCT_NAME, VERSION, MINIMUM_NODE_MAJOR } from './lib/constants.mjs';
import { StudyCatchError, toErrorRecord } from './lib/errors.mjs';
import { parseCliArgs, buildHelpText } from './lib/parse-cli.mjs';
import { loadConfig } from './lib/config-loader.mjs';
import { createReport, writeJsonReport } from './lib/json-report.mjs';
import { readJsonObject } from './lib/read-json.mjs';
import { initWorkspace } from './workspace/init-workspace.mjs';
import { createTopic, listTopics, switchTopic, currentTopic } from './topic/topic-runtime.mjs';
import { addCapture, listCaptures, listPendingReview, importHandwrittenPhoto, resolveCaptureTarget, projectImportReport, projectCorrectionReport, buildCaptureAddWarnings } from './capture/capture-runtime.mjs';
import { confirmCapture, correctCapture, rejectCapture } from './capture/correction-runtime.mjs';
import { importMaterial, listMaterials, getMaterial } from './material/material-runtime.mjs';
import { projectImportReport as projectMaterialImportReport, projectListReport as projectMaterialListReport, projectGetReport as projectMaterialGetReport, projectMaterialsListedSummary } from './material/material-report-projection.mjs';
import { addTag, listTags, confirmTag, rejectTag } from './tag/tag-runtime.mjs';
import { projectTag, projectTagListed, projectTagTransition } from './tag/tag-report-projection.mjs';
import { prepareDigest, createDigest, reviseDigest, approveDigest, listDigests, getDigest } from './digest/digest-runtime.mjs';
import { renderDigestForOutput } from './digest/digest-render.mjs';
import { projectDigestPacket, projectDigestsListed, projectDigestSummary, projectDigestDetail, projectDigestRendered } from './digest/digest-report-projection.mjs';
import { addSchedule, listSchedules, listDue, completeSchedule } from './schedule/schedule-runtime.mjs';
import { projectSchedulesListed, projectSchedulesDue, projectScheduleCompleted } from './schedule/schedule-report-projection.mjs';
import { startInteraction, answerInteraction, recordFeedback, completeInteraction, listInteractions, getInteraction } from './feynman/feynman-runtime.mjs';
import {
  projectInteractionStarted,
  projectInteractionAnswered,
  projectInteractionFeedback,
  projectInteractionCompleted,
  projectInteractionsListed,
  projectInteractionSummary,
  projectInteractionDetail
} from './feynman/feynman-report-projection.mjs';
import { exportTopicMarkdown, exportDigestMarkdown, exportFeynmanMarkdown } from './export/markdown-export.mjs';
import { exportTopicMarkmap, exportDigestMarkmap, exportFeynmanMarkmap } from './export/markmap-export.mjs';
import {
  validateExportFormat,
  assertExportScope,
  assertMarkmapIncludePrivateAllowed
} from './export/export-body.mjs';
import { linkTopicPlan } from './topic/topic-runtime.mjs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function main() {
  const nodeMajor = process.versions.node.split('.').map(Number)[0];
  if (nodeMajor < MINIMUM_NODE_MAJOR) {
    const report = createReport({
      ok: false,
      command: 'bootstrap',
      status: 'NODE_VERSION_UNSUPPORTED',
      errors: [{ code: 'NODE_VERSION_UNSUPPORTED', message: `Node >= ${MINIMUM_NODE_MAJOR} required. Current: ${process.version}.` }]
    });
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    process.exit(1);
  }

  const argv = process.argv.slice(2);
  let parsed;

  try {
    parsed = parseCliArgs(argv);
  } catch (e) {
    const isNotImplemented = e.code === 'COMMAND_NOT_IMPLEMENTED';
    const isUnknown = e.code === 'UNKNOWN_COMMAND';
    const isUnknownSub = e.code === 'UNKNOWN_SUBCOMMAND';
    const isRenderUnknownFlag = e.code === 'DIGEST_RENDER_UNKNOWN_FLAG';
    const isFeynmanUnknownFlag = typeof e.code === 'string' && e.code.startsWith('FEYNMAN_') && e.code.endsWith('_UNKNOWN_FLAG');
    const isExportUnknownFlag = typeof e.code === 'string' && e.code.startsWith('EXPORT_') && e.code.endsWith('_UNKNOWN_FLAG');
    const status = isNotImplemented
      ? 'COMMAND_NOT_IMPLEMENTED'
      : isUnknown
        ? 'UNKNOWN_COMMAND'
        : isUnknownSub
          ? 'UNKNOWN_SUBCOMMAND'
          : isRenderUnknownFlag
            ? 'DIGEST_RENDER_UNKNOWN_FLAG'
            : isFeynmanUnknownFlag || isExportUnknownFlag
              ? e.code
              : 'CLI_PARSE_ERROR';
    const report = createReport({
      ok: false,
      command: argv[0] ?? 'none',
      status,
      errors: [toErrorRecord(e)]
    });
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    process.exit(1);
  }

  if (parsed.help) {
    process.stdout.write(buildHelpText() + '\n');
    process.exit(0);
  }

  if (parsed.version) {
    process.stdout.write(VERSION + '\n');
    process.exit(0);
  }

  if (parsed.command === 'doctor') {
    runDoctor(parsed);
  } else if (parsed.command === 'init') {
    runInit(parsed);
  } else if (parsed.command === 'topic') {
    runTopic(parsed);
  } else if (parsed.command === 'capture') {
    runCapture(parsed);
  } else if (parsed.command === 'material') {
    runMaterial(parsed);
  } else if (parsed.command === 'tag') {
    runTag(parsed);
  } else if (parsed.command === 'digest') {
    runDigest(parsed);
  } else if (parsed.command === 'schedule') {
    runSchedule(parsed);
  } else if (parsed.command === 'feynman') {
    runFeynman(parsed);
  } else if (parsed.command === 'export') {
    runExport(parsed);
  }
}

function loadConfigForCommand(parsed) {
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const ossRoot = resolve(__dirname, '..');
  return loadConfig({ explicitConfigPath: parsed.configPath, ossRoot });
}

function readInputJson(parsed) {
  if (parsed.inputPath) {
    return readJsonObject(parsed.inputPath);
  }
  return null;
}

function runDoctor(parsed) {
  try {
    const result = loadConfigForCommand(parsed);

    const report = createReport({
      ok: true,
      command: 'doctor',
      status: 'BOOTSTRAP_READY',
      data: {
        product: PRODUCT_NAME,
        version: VERSION,
        yaml_parser: 'yaml',
        config_source: result.configSource,
        storage_mode: result.storageMode,
        data_root_exists: true,
        data_root_writable: true,
        enabled_adapters: result.enabledAdapters,
        workspace_directories: result.workspacePaths.relative
      }
    });

    if (parsed.outPath) {
      writeJsonReport(report, { outPath: parsed.outPath, allowedRoot: result.dataRoot });
    }

    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    process.exit(0);
  } catch (e) {
    const report = createReport({
      ok: false,
      command: 'doctor',
      status: e.code ?? 'UNEXPECTED_ERROR',
      errors: [toErrorRecord(e)]
    });
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    process.exit(1);
  }
}

function runInit(parsed) {
  try {
    const result = loadConfigForCommand(parsed);
    const wsConfig = result.config.workspace ?? {};
    const initResult = initWorkspace(result.dataRoot, wsConfig);

    const report = createReport({
      ok: true,
      command: 'init',
      status: 'WORKSPACE_INITIALIZED',
      data: {
        created_directories: initResult.created
      }
    });

    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    process.exit(0);
  } catch (e) {
    const report = createReport({
      ok: false,
      command: 'init',
      status: e.code ?? 'UNEXPECTED_ERROR',
      errors: [toErrorRecord(e)]
    });
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    process.exit(1);
  }
}

function runTopic(parsed) {
  try {
    const result = loadConfigForCommand(parsed);

    if (parsed.subcommand === 'create') {
      const draft = readInputJson(parsed);
      let topic;
      if (draft) {
        topic = createTopic(result.dataRoot, draft);
      } else {
        const title = parsed.flags.title;
        if (!title) {
          throw new StudyCatchError('TOPIC_TITLE_REQUIRED', '--title or --input is required for topic create.', {});
        }
        topic = createTopic(result.dataRoot, {
          title,
          topic_id: parsed.flags['topic-id'],
          learning_purpose: parsed.flags['learning-purpose']
        });
      }

      const report = createReport({
        ok: true,
        command: 'topic',
        status: 'TOPIC_CREATED',
        data: { topic }
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'list') {
      const topics = listTopics(result.dataRoot);
      const report = createReport({
        ok: true,
        command: 'topic',
        status: 'TOPICS_LISTED',
        data: { topics }
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'switch') {
      const topicId = parsed.flags['topic-id'] ?? parsed.positionalArgs[0];
      if (!topicId) {
        throw new StudyCatchError('TOPIC_ID_REQUIRED', '--topic-id is required for topic switch.', {});
      }
      switchTopic(result.dataRoot, topicId);

      const report = createReport({
        ok: true,
        command: 'topic',
        status: 'TOPIC_SWITCHED',
        data: { active_topic_id: topicId }
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'current') {
      const topic = currentTopic(result.dataRoot);
      const report = createReport({
        ok: true,
        command: 'topic',
        status: topic ? 'ACTIVE_TOPIC' : 'NO_ACTIVE_TOPIC',
        data: { active_topic: topic }
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'link-plan') {
      const draft = readInputJson(parsed);
      if (!draft) {
        throw new StudyCatchError('INPUT_JSON_PATH_REQUIRED', '--input is required for topic link-plan.', {});
      }
      const topicId = draft.topic_id ?? parsed.flags['topic-id'];
      if (!topicId) {
        throw new StudyCatchError('TOPIC_ID_REQUIRED', 'topic_id is required for topic link-plan.', {});
      }
      const linkResult = linkTopicPlan(result.dataRoot, topicId, draft);

      const report = createReport({
        ok: true,
        command: 'topic',
        status: 'TOPIC_PLAN_LINKED',
        data: linkResult
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }
  } catch (e) {
    const report = createReport({
      ok: false,
      command: 'topic',
      status: e.code ?? 'UNEXPECTED_ERROR',
      errors: [toErrorRecord(e)]
    });
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    process.exit(1);
  }
}

function runCapture(parsed) {
  try {
    const result = loadConfigForCommand(parsed);

    if (parsed.subcommand === 'add') {
      const draft = readInputJson(parsed);
      let capture;
      let producerDefaulted = false;
      let reviewStatusCoerced = false;
      let writeAuthDefaulted = false;
      if (draft) {
        capture = addCapture(result.dataRoot, draft);
        producerDefaulted = capture?.__producer_defaulted === true;
        reviewStatusCoerced = capture?.__review_status_coerced === true;
        writeAuthDefaulted = capture?.__write_auth_defaulted === true;
      } else {
        const inputType = parsed.flags['input-type'];
        const content = parsed.flags.content;
        if (!inputType) {
          throw new StudyCatchError('CAPTURE_INPUT_TYPE_REQUIRED', '--input-type or --input is required for capture add.', {});
        }
        if (!content) {
          throw new StudyCatchError('CAPTURE_CONTENT_REQUIRED', '--content or --input is required for capture add.', {});
        }
        capture = addCapture(result.dataRoot, {
          input_type: inputType,
          content,
          topic_id: parsed.flags['topic-id'],
          source: parsed.flags.source,
          producer: parsed.flags.producer,
          source_fidelity: parsed.flags['source-fidelity'],
          review_status: parsed.flags['review-status'],
          write_authorization: parsed.flags['write-authorization']
        });
        producerDefaulted = capture?.__producer_defaulted === true;
        reviewStatusCoerced = capture?.__review_status_coerced === true;
        writeAuthDefaulted = capture?.__write_auth_defaulted === true;
      }

      // Capture the producer for the coercion warning before stripping
      // internal flags. producer is part of the public record and remains.
      const producerForWarning = capture?.producer;

      // Strip internal flags before serializing the public report.
      if (capture && typeof capture === 'object') {
        delete capture.__producer_defaulted;
        delete capture.__review_status_coerced;
        delete capture.__write_auth_defaulted;
      }

      const warnings = buildCaptureAddWarnings({
        producerDefaulted,
        reviewStatusCoerced,
        writeAuthDefaulted,
        producer: producerForWarning
      });

      const report = createReport({
        ok: true,
        command: 'capture',
        status: 'CAPTURE_ADDED',
        data: { capture },
        warnings: warnings.length > 0 ? warnings : undefined
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'list') {
      const topicId = parsed.flags['topic-id'] ?? parsed.positionalArgs[0];
      if (!topicId) {
        throw new StudyCatchError('CAPTURE_TOPIC_ID_REQUIRED', '--topic-id is required for capture list.', {});
      }
      const captures = listCaptures(result.dataRoot, topicId);

      const report = createReport({
        ok: true,
        command: 'capture',
        status: 'CAPTURES_LISTED',
        data: { captures }
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'pending-review') {
      const topicId = parsed.flags['topic-id'] ?? parsed.positionalArgs[0];
      const pendingResult = listPendingReview(result.dataRoot, topicId);

      const report = createReport({
        ok: true,
        command: 'capture',
        status: 'PENDING_REVIEW_LISTED',
        data: {
          status: 'PENDING_REVIEW_LISTED',
          topic_id: pendingResult.topic_id,
          count: pendingResult.items.length,
          items: pendingResult.items
        }
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'confirm') {
      const draft = readInputJson(parsed);
      let correctionResult;
      if (draft && draft.latest_handwritten) {
        const opts = {
          latestHandwritten: true,
          topicId: draft.topic_id,
          notes: draft.notes
        };
        correctionResult = confirmCapture(result.dataRoot, opts);
      } else if (draft) {
        const captureId = draft.capture_id;
        if (!captureId) {
          throw new StudyCatchError('CAPTURE_ID_REQUIRED', 'capture-id is required for capture confirm.', {});
        }
        correctionResult = confirmCapture(result.dataRoot, captureId, { notes: draft.notes });
      } else {
        const captureId = parsed.positionalArgs[0];
        if (!captureId) {
          throw new StudyCatchError('CAPTURE_ID_REQUIRED', 'capture-id is required for capture confirm.', {});
        }
        const notes = parsed.flags.notes;
        correctionResult = confirmCapture(result.dataRoot, captureId, { notes });
      }

      const report = createReport({
        ok: true,
        command: 'capture',
        status: 'CAPTURE_CONFIRMED',
        data: projectCorrectionReport('CAPTURE_CONFIRMED', correctionResult.correction, correctionResult.capture)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'correct') {
      const draft = readInputJson(parsed);
      let correctionResult;
      if (draft && draft.latest_handwritten) {
        const opts = {
          latestHandwritten: true,
          topicId: draft.topic_id,
          corrected_text: draft.corrected_text,
          notes: draft.notes
        };
        correctionResult = correctCapture(result.dataRoot, opts);
      } else if (draft) {
        const captureId = draft.capture_id;
        const correctedText = draft.corrected_text;
        if (!captureId) {
          throw new StudyCatchError('CAPTURE_ID_REQUIRED', 'capture-id is required for capture correct.', {});
        }
        if (!correctedText) {
          throw new StudyCatchError('CORRECTION_TEXT_REQUIRED', 'corrected_text is required for capture correct.', {});
        }
        correctionResult = correctCapture(result.dataRoot, captureId, correctedText, { notes: draft.notes });
      } else {
        const captureId = parsed.positionalArgs[0];
        const correctedText = parsed.flags['corrected-text'];
        if (!captureId) {
          throw new StudyCatchError('CAPTURE_ID_REQUIRED', 'capture-id is required for capture correct.', {});
        }
        if (!correctedText) {
          throw new StudyCatchError('CORRECTION_TEXT_REQUIRED', 'corrected_text is required for capture correct.', {});
        }
        const notes = parsed.flags.notes;
        correctionResult = correctCapture(result.dataRoot, captureId, correctedText, { notes });
      }

      const report = createReport({
        ok: true,
        command: 'capture',
        status: 'CAPTURE_CORRECTED',
        data: projectCorrectionReport('CAPTURE_CORRECTED', correctionResult.correction, correctionResult.capture)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'reject') {
      const draft = readInputJson(parsed);
      let correctionResult;
      if (draft && draft.latest_handwritten) {
        const opts = {
          latestHandwritten: true,
          topicId: draft.topic_id,
          notes: draft.notes
        };
        correctionResult = rejectCapture(result.dataRoot, opts);
      } else if (draft) {
        const captureId = draft.capture_id;
        if (!captureId) {
          throw new StudyCatchError('CAPTURE_ID_REQUIRED', 'capture-id is required for capture reject.', {});
        }
        correctionResult = rejectCapture(result.dataRoot, captureId, { notes: draft.notes });
      } else {
        const captureId = parsed.positionalArgs[0];
        if (!captureId) {
          throw new StudyCatchError('CAPTURE_ID_REQUIRED', 'capture-id is required for capture reject.', {});
        }
        const notes = parsed.flags.notes;
        correctionResult = rejectCapture(result.dataRoot, captureId, { notes });
      }

      const report = createReport({
        ok: true,
        command: 'capture',
        status: 'CAPTURE_REJECTED',
        data: projectCorrectionReport('CAPTURE_REJECTED', correctionResult.correction, correctionResult.capture)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'import') {
      const draft = readInputJson(parsed);
      let captureInput;
      if (draft) {
        captureInput = draft;
      } else {
        const sourceFilePath = parsed.flags['source-file-path'];
        const photoPath = parsed.flags['photo-path'];
        const content = parsed.flags.content ?? '';
        if (!sourceFilePath && !photoPath) {
          throw new StudyCatchError('CAPTURE_SOURCE_FILE_PATH_REQUIRED', 'Original image source is required.', { input_type: 'handwritten-photo', reason: 'source-reference-missing' });
        }
        captureInput = {
          ...(sourceFilePath ? { source_file_path: sourceFilePath } : {}),
          ...(photoPath ? { photo_path: photoPath } : {}),
          content,
          topic_id: parsed.flags['topic-id']
        };
      }
      const capture = importHandwrittenPhoto(result.dataRoot, captureInput);

      const report = createReport({
        ok: true,
        command: 'capture',
        status: 'CAPTURE_IMPORTED',
        data: projectImportReport(capture)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }
  } catch (e) {
    const report = createReport({
      ok: false,
      command: 'capture',
      status: e.code ?? 'UNEXPECTED_ERROR',
      errors: [toErrorRecord(e)]
    });
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    process.exit(1);
  }
}

function runMaterial(parsed) {
  try {
    const result = loadConfigForCommand(parsed);

    if (parsed.subcommand === 'import') {
      const draft = readInputJson(parsed);
      let materialInput;
      if (draft) {
        materialInput = draft;
      } else {
        const sourceFilePath = parsed.flags['source-file-path'];
        if (!sourceFilePath) {
          throw new StudyCatchError('COPY_SOURCE_NOT_FOUND', 'Original material source is required.', { reason: 'source-reference-missing' });
        }
        materialInput = {
          source_file_path: sourceFilePath,
          material_type: parsed.flags['material-type'],
          topic_id: parsed.flags['topic-id'],
          description: parsed.flags.description,
          source: parsed.flags.source,
          review_status: parsed.flags['review-status'],
          visibility: parsed.flags.visibility
        };
      }
      const material = importMaterial({ dataRoot: result.dataRoot, draft: materialInput });

      const report = createReport({
        ok: true,
        command: 'material',
        status: 'MATERIAL_IMPORTED',
        data: projectMaterialImportReport(material)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'list') {
      const unrouted = parsed.flags.unrouted === true;
      const topicId = parsed.flags['topic-id'];
      const listResult = listMaterials({
        dataRoot: result.dataRoot,
        workspacePaths: result.workspacePaths,
        topicId,
        unrouted
      });
      const data = projectMaterialsListedSummary(listResult.topic_id, listResult.items);

      const report = createReport({
        ok: true,
        command: 'material',
        status: 'MATERIALS_LISTED',
        data
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'get') {
      const materialId = parsed.flags['material-id'] ?? parsed.positionalArgs[0];
      if (!materialId) {
        throw new StudyCatchError('MATERIAL_ID_REQUIRED', '--material-id is required for material get.', {});
      }
      const material = getMaterial(result.dataRoot, materialId);

      const report = createReport({
        ok: true,
        command: 'material',
        status: 'MATERIAL_SHOWN',
        data: projectMaterialGetReport(material)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }
  } catch (e) {
    const report = createReport({
      ok: false,
      command: 'material',
      status: e.code ?? 'UNEXPECTED_ERROR',
      errors: [toErrorRecord(e)]
    });
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    process.exit(1);
  }
}

function runTag(parsed) {
  try {
    const result = loadConfigForCommand(parsed);

    if (parsed.subcommand === 'add' || parsed.subcommand === 'propose') {
      const draft = readInputJson(parsed);
      let tagInput;
      if (draft) {
        tagInput = draft;
      } else {
        const label = parsed.flags.label;
        if (!label) {
          throw new StudyCatchError('TAG_LABEL_REQUIRED', '--label or --input is required for tag add.', {});
        }
        tagInput = {
          label,
          topic_id: parsed.flags['topic-id'],
          tag_type: parsed.flags['tag-type'],
          visibility: parsed.flags.visibility,
          target_refs: parsed.flags['target-refs'] ? String(parsed.flags['target-refs']).split(',') : undefined
        };
      }
      if (parsed.subcommand === 'propose') {
        tagInput.tag_type = tagInput.tag_type ?? 'agent-suggested';
      } else {
        tagInput.tag_type = tagInput.tag_type ?? 'user';
      }
      const tag = addTag({ dataRoot: result.dataRoot, draft: tagInput });

      const report = createReport({
        ok: true,
        command: 'tag',
        status: parsed.subcommand === 'propose' ? 'TAG_PROPOSED' : 'TAG_ADDED',
        data: projectTag(tag)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'confirm') {
      const tagId = parsed.flags['tag-id'] ?? parsed.positionalArgs[0];
      if (!tagId) {
        throw new StudyCatchError('TAG_ID_REQUIRED', '--tag-id is required for tag confirm.', {});
      }
      const tag = confirmTag(result.dataRoot, tagId);
      const report = createReport({
        ok: true,
        command: 'tag',
        status: 'TAG_CONFIRMED',
        data: projectTagTransition('TAG_CONFIRMED', tag)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'reject') {
      const tagId = parsed.flags['tag-id'] ?? parsed.positionalArgs[0];
      if (!tagId) {
        throw new StudyCatchError('TAG_ID_REQUIRED', '--tag-id is required for tag reject.', {});
      }
      const tag = rejectTag(result.dataRoot, tagId);
      const report = createReport({
        ok: true,
        command: 'tag',
        status: 'TAG_REJECTED',
        data: projectTagTransition('TAG_REJECTED', tag)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'list') {
      const topicId = parsed.flags['topic-id'];
      const items = listTags({ dataRoot: result.dataRoot, topicId });
      const data = projectTagListed(items[0]?.topic_id ?? topicId ?? null, items);

      const report = createReport({
        ok: true,
        command: 'tag',
        status: 'TAGS_LISTED',
        data
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }
  } catch (e) {
    const report = createReport({
      ok: false,
      command: 'tag',
      status: e.code ?? 'UNEXPECTED_ERROR',
      errors: [toErrorRecord(e)]
    });
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    process.exit(1);
  }
}

function runDigest(parsed) {
  try {
    const result = loadConfigForCommand(parsed);

    if (parsed.subcommand === 'prepare') {
      const draft = readInputJson(parsed) ?? { topic_id: parsed.flags['topic-id'] };
      const packet = prepareDigest({ dataRoot: result.dataRoot, draft });

      const report = createReport({
        ok: true,
        command: 'digest',
        status: 'DIGEST_SOURCE_PACKET_PREPARED',
        data: projectDigestPacket(packet)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'create') {
      const draft = readInputJson(parsed);
      if (!draft) {
        throw new StudyCatchError('DIGEST_DRAFT_REQUIRED', '--input is required for digest create.', {});
      }
      const digest = createDigest({ dataRoot: result.dataRoot, draft });

      const report = createReport({
        ok: true,
        command: 'digest',
        status: 'DIGEST_CREATED',
        data: projectDigestSummary(digest)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'revise') {
      const draft = readInputJson(parsed);
      const digestId = parsed.flags['digest-id'] ?? draft?.digest_id;
      if (!digestId) {
        throw new StudyCatchError('DIGEST_ID_REQUIRED', '--digest-id is required for digest revise.', {});
      }
      if (!draft) {
        throw new StudyCatchError('DIGEST_DRAFT_REQUIRED', '--input is required for digest revise.', {});
      }
      const digest = reviseDigest({ dataRoot: result.dataRoot, digestId, draft });

      const report = createReport({
        ok: true,
        command: 'digest',
        status: 'DIGEST_REVISED',
        data: projectDigestSummary(digest)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'approve') {
      const digestId = parsed.flags['digest-id'] ?? parsed.positionalArgs[0];
      if (!digestId) {
        throw new StudyCatchError('DIGEST_ID_REQUIRED', '--digest-id is required for digest approve.', {});
      }
      const digest = approveDigest(result.dataRoot, digestId);

      const report = createReport({
        ok: true,
        command: 'digest',
        status: 'DIGEST_APPROVED',
        data: projectDigestSummary(digest)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'list') {
      const topicId = parsed.flags['topic-id'];
      const items = listDigests({ dataRoot: result.dataRoot, topicId });
      const data = projectDigestsListed(items[0]?.topic_id ?? topicId ?? null, items);

      const report = createReport({
        ok: true,
        command: 'digest',
        status: 'DIGESTS_LISTED',
        data
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'get') {
      const digestId = parsed.flags['digest-id'] ?? parsed.positionalArgs[0];
      if (!digestId) {
        throw new StudyCatchError('DIGEST_ID_REQUIRED', '--digest-id is required for digest get.', {});
      }
      const digest = getDigest(result.dataRoot, digestId);
      const wantContent = parsed.flags.content === true || parsed.flags.content === 'true';
      const data = wantContent
        ? projectDigestDetail(digest)
        : {
            status: 'DIGEST_SHOWN',
            digest_id: digest.digest_id,
            topic_id: digest.topic_id,
            profile: digest.profile,
            status_field: digest.status,
            source_capture_count: digest.source_capture_ids.length,
            source_material_count: digest.source_material_ids.length,
            tag_count: digest.tags.length,
            created_at: digest.created_at,
            updated_at: digest.updated_at
          };

      const report = createReport({
        ok: true,
        command: 'digest',
        status: 'DIGEST_SHOWN',
        data
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'render') {
      const digestId = parsed.flags['digest-id'] ?? parsed.positionalArgs[0];
      if (!digestId) {
        throw new StudyCatchError('DIGEST_ID_REQUIRED', '--digest-id is required for digest render.', {});
      }
      const profileFlag = parsed.flags.profile;
      const shareableFlag = parsed.flags.shareable === true;
      const PRIVATE_NOTE_PROFILES = new Set(['quick-review', 'topic-summary']);
      let includePrivateNotes = false;
      let effectiveProfile = profileFlag;
      if (shareableFlag) {
        effectiveProfile = 'shareable-review';
        includePrivateNotes = false;
      } else if (profileFlag && PRIVATE_NOTE_PROFILES.has(profileFlag)) {
        includePrivateNotes = true;
      }
      const rendered = renderDigestForOutput(result.dataRoot, digestId, {
        profile: effectiveProfile,
        includePrivateNotes
      });
      const report = createReport({
        ok: true,
        command: 'digest',
        status: 'DIGEST_RENDERED',
        data: projectDigestRendered(rendered)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }
  } catch (e) {
    const report = createReport({
      ok: false,
      command: 'digest',
      status: e.code ?? 'UNEXPECTED_ERROR',
      errors: [toErrorRecord(e)]
    });
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    process.exit(1);
  }
}

function runSchedule(parsed) {
  try {
    const result = loadConfigForCommand(parsed);

    if (parsed.subcommand === 'add') {
      const draft = readInputJson(parsed);
      let scheduleInput;
      if (draft) {
        scheduleInput = draft;
      } else {
        const cadence = parsed.flags.cadence;
        if (!cadence) {
          throw new StudyCatchError('SCHEDULE_CADENCE_REQUIRED', '--cadence is required for schedule add.', {});
        }
        scheduleInput = {
          cadence,
          topic_id: parsed.flags['topic-id'],
          digest_profile: parsed.flags.profile,
          next_due_at: parsed.flags['next-due-at']
        };
      }
      const schedule = addSchedule({ dataRoot: result.dataRoot, draft: scheduleInput });

      const report = createReport({
        ok: true,
        command: 'schedule',
        status: 'SCHEDULE_ADDED',
        data: {
          status: 'SCHEDULE_ADDED',
          schedule_id: schedule.schedule_id,
          topic_id: schedule.topic_id,
          cadence: schedule.cadence,
          digest_profile: schedule.digest_profile,
          next_due_at: schedule.next_due_at,
          enabled: schedule.enabled
        }
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'list') {
      const topicId = parsed.flags['topic-id'];
      const items = listSchedules(result.dataRoot, { topicId });
      const data = projectSchedulesListed(items);

      const report = createReport({
        ok: true,
        command: 'schedule',
        status: 'SCHEDULES_LISTED',
        data
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'due') {
      const at = parsed.flags.at;
      const result2 = listDue({ dataRoot: result.dataRoot, at });
      const data = projectSchedulesDue(result2);

      const report = createReport({
        ok: true,
        command: 'schedule',
        status: 'SCHEDULES_DUE',
        data
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'complete') {
      const scheduleId = parsed.flags['schedule-id'] ?? parsed.positionalArgs[0];
      if (!scheduleId) {
        throw new StudyCatchError('SCHEDULE_ID_REQUIRED', '--schedule-id is required for schedule complete.', {});
      }
      const schedule = completeSchedule(result.dataRoot, scheduleId);

      const report = createReport({
        ok: true,
        command: 'schedule',
        status: 'SCHEDULE_COMPLETED',
        data: projectScheduleCompleted(schedule)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }
  } catch (e) {
    const report = createReport({
      ok: false,
      command: 'schedule',
      status: e.code ?? 'UNEXPECTED_ERROR',
      errors: [toErrorRecord(e)]
    });
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    process.exit(1);
  }
}

function runFeynman(parsed) {
  try {
    const result = loadConfigForCommand(parsed);

    if (parsed.subcommand === 'start') {
      const draft = readInputJson(parsed);
      let feynmanDraft;
      if (draft) {
        feynmanDraft = draft;
      } else {
        const prompt = parsed.flags.prompt;
        if (!prompt) {
          throw new StudyCatchError('FEYNMAN_PROMPT_REQUIRED', '--prompt or --input is required for feynman start.', {});
        }
        feynmanDraft = {
          prompt,
          topic_id: parsed.flags['topic-id'],
          digest_id: parsed.flags['digest-id'],
          interaction_type: parsed.flags['interaction-type']
        };
      }
      const record = startInteraction({ dataRoot: result.dataRoot, draft: feynmanDraft });

      const report = createReport({
        ok: true,
        command: 'feynman',
        status: 'INTERACTION_STARTED',
        data: projectInteractionStarted(record)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'answer') {
      const draft = readInputJson(parsed);
      let interactionId;
      let answer;
      if (draft) {
        interactionId = draft.interaction_id;
        answer = draft.answer ?? draft.learner_response;
      } else {
        interactionId = parsed.flags['interaction-id'] ?? parsed.positionalArgs[0];
        answer = parsed.flags.answer;
      }
      if (!interactionId) {
        throw new StudyCatchError('FEYNMAN_INTERACTION_ID_REQUIRED', '--interaction-id is required for feynman answer.', {});
      }
      if (!answer) {
        throw new StudyCatchError('FEYNMAN_ANSWER_REQUIRED', '--answer or --input is required for feynman answer.', {});
      }
      const record = answerInteraction({ dataRoot: result.dataRoot, interactionId, answer });

      const report = createReport({
        ok: true,
        command: 'feynman',
        status: 'INTERACTION_ANSWERED',
        data: projectInteractionAnswered(record)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'feedback') {
      const draft = readInputJson(parsed);
      let interactionId;
      let feedbackInput;
      let source;
      if (draft) {
        interactionId = draft.interaction_id;
        if (typeof draft.agent_feedback === 'object' && draft.agent_feedback !== null) {
          feedbackInput = draft.agent_feedback;
        } else if (typeof draft.feedback === 'string') {
          feedbackInput = draft.feedback;
        }
        source = draft.source;
      } else {
        interactionId = parsed.flags['interaction-id'] ?? parsed.positionalArgs[0];
        const feedbackText = parsed.flags.feedback;
        if (!feedbackText) {
          throw new StudyCatchError('FEYNMAN_FEEDBACK_REQUIRED', '--feedback or --input is required for feynman feedback.', {});
        }
        feedbackInput = feedbackText;
        source = parsed.flags.source;
      }
      if (!interactionId) {
        throw new StudyCatchError('FEYNMAN_INTERACTION_ID_REQUIRED', '--interaction-id is required for feynman feedback.', {});
      }
      const record = recordFeedback({ dataRoot: result.dataRoot, interactionId, feedback: feedbackInput, source });

      const report = createReport({
        ok: true,
        command: 'feynman',
        status: 'INTERACTION_FEEDBACK_RECORDED',
        data: projectInteractionFeedback(record)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'complete') {
      const draft = readInputJson(parsed);
      let interactionId;
      let userCorrection;
      if (draft) {
        interactionId = draft.interaction_id;
        userCorrection = draft.user_correction;
      } else {
        interactionId = parsed.flags['interaction-id'] ?? parsed.positionalArgs[0];
        userCorrection = parsed.flags['user-correction'];
      }
      if (!interactionId) {
        throw new StudyCatchError('FEYNMAN_INTERACTION_ID_REQUIRED', '--interaction-id is required for feynman complete.', {});
      }
      const record = completeInteraction({ dataRoot: result.dataRoot, interactionId, userCorrection });

      const report = createReport({
        ok: true,
        command: 'feynman',
        status: 'INTERACTION_COMPLETED',
        data: projectInteractionCompleted(record)
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'list') {
      const topicId = parsed.flags['topic-id'];
      const items = listInteractions({ dataRoot: result.dataRoot, topicId });
      const data = projectInteractionsListed(items[0]?.topic_id ?? topicId ?? null, items);

      const report = createReport({
        ok: true,
        command: 'feynman',
        status: 'INTERACTIONS_LISTED',
        data
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'get') {
      const interactionId = parsed.flags['interaction-id'] ?? parsed.positionalArgs[0];
      if (!interactionId) {
        throw new StudyCatchError('FEYNMAN_INTERACTION_ID_REQUIRED', '--interaction-id is required for feynman get.', {});
      }
      const { record } = getInteraction(result.dataRoot, interactionId);
      const wantContent = parsed.flags.content === true || parsed.flags.content === 'true';
      const data = wantContent
        ? projectInteractionDetail(record)
        : projectInteractionSummary(record);

      const report = createReport({
        ok: true,
        command: 'feynman',
        status: 'INTERACTION_SHOWN',
        data
      });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }
  } catch (e) {
    const report = createReport({
      ok: false,
      command: 'feynman',
      status: e.code ?? 'UNEXPECTED_ERROR',
      errors: [toErrorRecord(e)]
    });
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    process.exit(1);
  }
}

function runExport(parsed) {
  try {
    const result = loadConfigForCommand(parsed);
    const allowedRoot = result.dataRoot;

    if (parsed.subcommand === 'topic') {
      const draft = readInputJson(parsed);
      let topicId;
      let outPath;
      let includePrivate;
      let format = 'markdown';
      if (draft) {
        topicId = draft.topic_id;
        outPath = draft.out_path;
        includePrivate = draft.include_private === true || draft.include_private === 'true';
        format = draft.format ?? 'markdown';
      } else {
        topicId = parsed.flags['topic-id'] ?? parsed.positionalArgs[0];
        outPath = parsed.outPath ?? parsed.flags.out;
        includePrivate = parsed.flags['include-private'] === true || parsed.flags['include-private'] === 'true';
        format = parsed.flags.format ?? 'markdown';
      }
      if (!topicId) {
        throw new StudyCatchError('EXPORT_TOPIC_ID_REQUIRED', '--topic-id is required for export topic.', {});
      }
      validateExportFormat(format);

      if (format === 'markmap') {
        assertMarkmapIncludePrivateAllowed(includePrivate, format);
        const data = exportTopicMarkmap({ dataRoot: result.dataRoot, topicId, outPath, allowedRoot });
        const report = createReport({ ok: true, command: 'export', status: 'TOPIC_MARKMAP_EXPORTED', data });
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
        process.exit(0);
      }

      const data = exportTopicMarkdown({ dataRoot: result.dataRoot, topicId, outPath, includePrivate, allowedRoot });
      const report = createReport({ ok: true, command: 'export', status: 'TOPIC_EXPORTED', data });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'digest') {
      const draft = readInputJson(parsed);
      let digestId;
      let outPath;
      let includePrivate;
      let profile;
      let shareable;
      let format = 'markdown';
      if (draft) {
        digestId = draft.digest_id;
        outPath = draft.out_path;
        includePrivate = draft.include_private === true || draft.include_private === 'true';
        profile = draft.profile;
        shareable = draft.shareable === true || draft.shareable === 'true';
        format = draft.format ?? 'markdown';
      } else {
        digestId = parsed.flags['digest-id'] ?? parsed.positionalArgs[0];
        outPath = parsed.outPath ?? parsed.flags.out;
        includePrivate = parsed.flags['include-private'] === true || parsed.flags['include-private'] === 'true';
        profile = parsed.flags.profile;
        shareable = parsed.flags.shareable === true || parsed.flags.shareable === 'true';
        format = parsed.flags.format ?? 'markdown';
      }
      if (!digestId) {
        throw new StudyCatchError('EXPORT_DIGEST_ID_REQUIRED', '--digest-id is required for export digest.', {});
      }
      validateExportFormat(format);

      if (format === 'markmap') {
        assertMarkmapIncludePrivateAllowed(includePrivate, format);
        const data = exportDigestMarkmap({ dataRoot: result.dataRoot, digestId, outPath, allowedRoot });
        const report = createReport({ ok: true, command: 'export', status: 'DIGEST_MARKMAP_EXPORTED', data });
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
        process.exit(0);
      }

      const data = exportDigestMarkdown({
        dataRoot: result.dataRoot,
        digestId,
        outPath,
        includePrivate,
        profile,
        shareable,
        allowedRoot
      });
      const report = createReport({ ok: true, command: 'export', status: 'DIGEST_EXPORTED', data });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'feynman') {
      const draft = readInputJson(parsed);
      let interactionId;
      let outPath;
      let includePrivate;
      let format = 'markdown';
      if (draft) {
        interactionId = draft.interaction_id;
        outPath = draft.out_path;
        includePrivate = draft.include_private === true || draft.include_private === 'true';
        format = draft.format ?? 'markdown';
      } else {
        interactionId = parsed.flags['interaction-id'] ?? parsed.positionalArgs[0];
        outPath = parsed.outPath ?? parsed.flags.out;
        includePrivate = parsed.flags['include-private'] === true || parsed.flags['include-private'] === 'true';
        format = parsed.flags.format ?? 'markdown';
      }
      if (!interactionId) {
        throw new StudyCatchError('EXPORT_INTERACTION_ID_REQUIRED', '--interaction-id is required for export feynman.', {});
      }
      validateExportFormat(format);

      if (format === 'markmap') {
        assertMarkmapIncludePrivateAllowed(includePrivate, format);
        const data = exportFeynmanMarkmap({ dataRoot: result.dataRoot, interactionId, outPath, allowedRoot });
        const report = createReport({ ok: true, command: 'export', status: 'FEYNMAN_MARKMAP_EXPORTED', data });
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
        process.exit(0);
      }

      const data = exportFeynmanMarkdown({ dataRoot: result.dataRoot, interactionId, outPath, includePrivate, allowedRoot });
      const report = createReport({ ok: true, command: 'export', status: 'FEYNMAN_EXPORTED', data });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }

    if (parsed.subcommand === 'markmap') {
      const draft = readInputJson(parsed);
      let topicId;
      let digestId;
      let interactionId;
      let outPath;
      let includePrivate;
      if (draft) {
        topicId = draft.topic_id;
        digestId = draft.digest_id;
        interactionId = draft.interaction_id;
        outPath = draft.out_path;
        includePrivate = draft.include_private === true || draft.include_private === 'true';
      } else {
        topicId = parsed.flags['topic-id'];
        digestId = parsed.flags['digest-id'];
        interactionId = parsed.flags['interaction-id'];
        outPath = parsed.outPath ?? parsed.flags.out;
        includePrivate = parsed.flags['include-private'] === true || parsed.flags['include-private'] === 'true';
      }
      assertExportScope({ topicId, digestId, interactionId });
      assertMarkmapIncludePrivateAllowed(includePrivate, 'markmap');

      let data;
      if (topicId) {
        data = exportTopicMarkmap({ dataRoot: result.dataRoot, topicId, outPath, allowedRoot });
      } else if (digestId) {
        data = exportDigestMarkmap({ dataRoot: result.dataRoot, digestId, outPath, allowedRoot });
      } else {
        data = exportFeynmanMarkmap({ dataRoot: result.dataRoot, interactionId, outPath, allowedRoot });
      }
      const report = createReport({ ok: true, command: 'export', status: 'MARKMAP_EXPORTED', data });
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exit(0);
    }
  } catch (e) {
    const report = createReport({
      ok: false,
      command: 'export',
      status: e.code ?? 'UNEXPECTED_ERROR',
      errors: [toErrorRecord(e)]
    });
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    process.exit(1);
  }
}

main();
