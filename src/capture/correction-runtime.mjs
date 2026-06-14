import { join } from 'node:path';
import { existsSync, readdirSync } from 'node:fs';
import { writeCanonicalMarkdown, readCanonicalMarkdown } from '../lib/canonical-markdown.mjs';
import { generateCorrectionId } from '../lib/id-generator.mjs';
import { nowISO } from '../lib/object-utils.mjs';
import { StudyCatchError } from '../lib/errors.mjs';
import { getCapture, findCaptureFile, resolveCaptureTarget } from './capture-runtime.mjs';
import { appendCorrectionHistory, mergeCorrectionHistory } from './capture-body.mjs';

function requireNeedsReview(capture) {
  if (capture.input_type === 'handwritten-photo' && capture.review_status !== 'needs-review') {
    throw new StudyCatchError('CAPTURE_REVIEW_TRANSITION_INVALID', `Capture review_status is "${capture.review_status}", not "needs-review".`, {});
  }
}

function removePendingReviewTag(tags) {
  if (!Array.isArray(tags)) return tags;
  return tags.filter(t => t !== 'pending-review');
}

function appendCorrectionToCapture(filePath, correction, { allowedRoot } = {}) {
  const { frontmatter, body } = readCanonicalMarkdown(filePath);

  appendCorrectionHistory(frontmatter, correction);

  if (correction.correction_type === 'correct') {
    frontmatter.corrected_text = correction.corrected_text;
  }

  frontmatter.review_status = correction.review_status_after;
  frontmatter.updated_at = correction.corrected_at;
  frontmatter.system_tags = removePendingReviewTag(frontmatter.system_tags);

  writeCanonicalMarkdown(filePath, frontmatter, body, { allowedRoot: allowedRoot ?? undefined, errorCode: 'CORRECTION_WRITE_ERROR' });
  return frontmatter;
}

function resolveTarget(dataRoot, opts) {
  if (opts.latestHandwritten) {
    return resolveCaptureTarget({
      dataRoot,
      topicId: opts.topicId,
      latestHandwritten: true,
      topicsDirName: opts.topicsDirName ?? 'topics'
    });
  }
  return getCapture(dataRoot, opts.captureId, { topicsDirName: opts.topicsDirName ?? 'topics' });
}

export function confirmCapture(dataRoot, captureIdOrOpts, opts = {}) {
  let captureId, capture;

  if (captureIdOrOpts !== null && typeof captureIdOrOpts === 'object' && !Array.isArray(captureIdOrOpts)) {
    capture = resolveTarget(dataRoot, captureIdOrOpts);
    captureId = capture.capture_id;
    opts = captureIdOrOpts;
  } else {
    captureId = captureIdOrOpts;
    capture = getCapture(dataRoot, captureId, { topicsDirName: opts.topicsDirName ?? 'topics' });
  }

  requireNeedsReview(capture);

  const now = nowISO();
  const correction = {
    correction_id: generateCorrectionId(),
    capture_id: captureId,
    corrected_at: now,
    correction_type: 'confirm',
    original_text_preserved: capture.original_extracted_text ?? capture.content,
    corrected_text: null,
    review_status_after: 'confirmed',
    notes: opts.notes ?? null
  };

  const filePath = findCaptureFile(dataRoot, captureId, { topicsDirName: opts.topicsDirName ?? 'topics' });
  const updated = appendCorrectionToCapture(filePath, correction, { allowedRoot: opts.allowedRoot });
  return { correction, capture: updated };
}

export function correctCapture(dataRoot, captureIdOrText, correctedTextOrOpts, opts = {}) {
  let captureId, correctedText, capture;

  if (captureIdOrText !== null && typeof captureIdOrText === 'object' && !Array.isArray(captureIdOrText)) {
    const wrapper = captureIdOrText;
    capture = resolveTarget(dataRoot, wrapper);
    captureId = capture.capture_id;
    correctedText = wrapper.corrected_text;
    opts = wrapper;
  } else {
    captureId = captureIdOrText;
    correctedText = correctedTextOrOpts;
    capture = getCapture(dataRoot, captureId, { topicsDirName: opts.topicsDirName ?? 'topics' });
  }

  if (!correctedText || typeof correctedText !== 'string' || correctedText.trim() === '') {
    throw new StudyCatchError('CORRECTION_TEXT_REQUIRED', 'corrected_text is required for correction.', {});
  }

  requireNeedsReview(capture);

  const now = nowISO();
  const correction = {
    correction_id: generateCorrectionId(),
    capture_id: captureId,
    corrected_at: now,
    correction_type: 'correct',
    original_text_preserved: capture.original_extracted_text ?? capture.content,
    corrected_text: correctedText,
    review_status_after: 'corrected',
    notes: opts.notes ?? null
  };

  const filePath = findCaptureFile(dataRoot, captureId, { topicsDirName: opts.topicsDirName ?? 'topics' });
  const updated = appendCorrectionToCapture(filePath, correction, { allowedRoot: opts.allowedRoot });
  return { correction, capture: updated };
}

export function rejectCapture(dataRoot, captureIdOrOpts, opts = {}) {
  let captureId, capture;

  if (captureIdOrOpts !== null && typeof captureIdOrOpts === 'object' && !Array.isArray(captureIdOrOpts)) {
    capture = resolveTarget(dataRoot, captureIdOrOpts);
    captureId = capture.capture_id;
    opts = captureIdOrOpts;
  } else {
    captureId = captureIdOrOpts;
    capture = getCapture(dataRoot, captureId, { topicsDirName: opts.topicsDirName ?? 'topics' });
  }

  requireNeedsReview(capture);

  const now = nowISO();
  const correction = {
    correction_id: generateCorrectionId(),
    capture_id: captureId,
    corrected_at: now,
    correction_type: 'reject',
    original_text_preserved: capture.original_extracted_text ?? capture.content,
    corrected_text: null,
    review_status_after: 'rejected',
    notes: opts.notes ?? null
  };

  const filePath = findCaptureFile(dataRoot, captureId, { topicsDirName: opts.topicsDirName ?? 'topics' });
  const updated = appendCorrectionToCapture(filePath, correction, { allowedRoot: opts.allowedRoot });
  return { correction, capture: updated };
}
