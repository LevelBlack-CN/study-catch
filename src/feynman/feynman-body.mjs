import { StudyCatchError } from '../lib/errors.mjs';

const VALID_INTERACTION_TYPES = Object.freeze([
  'explain',
  'recall',
  'apply',
  'analyze',
  'evaluate',
  'teach'
]);

const VALID_INTERACTION_STATUS = Object.freeze([
  'draft',
  'answered',
  'feedback',
  'completed',
  'abandoned'
]);

const VALID_TRANSITIONS = Object.freeze({
  draft: ['answered'],
  answered: ['feedback'],
  feedback: ['completed'],
  completed: [],
  abandoned: []
});

export function validateInteractionType(value) {
  if (!value) return 'explain';
  if (!VALID_INTERACTION_TYPES.includes(value)) {
    throw new StudyCatchError(
      'FEYNMAN_INTERACTION_TYPE_INVALID',
      `interaction_type must be one of: ${VALID_INTERACTION_TYPES.join(', ')}. Got: "${value}".`,
      {}
    );
  }
  return value;
}

export function validateInteractionStatus(value) {
  if (!value) {
    throw new StudyCatchError('FEYNMAN_STATUS_REQUIRED', 'interaction status is required.', {});
  }
  if (!VALID_INTERACTION_STATUS.includes(value)) {
    throw new StudyCatchError(
      'FEYNMAN_STATUS_INVALID',
      `status must be one of: ${VALID_INTERACTION_STATUS.join(', ')}. Got: "${value}".`,
      {}
    );
  }
  return value;
}

export function assertCanTransition(fromStatus, toStatus) {
  if (!VALID_INTERACTION_STATUS.includes(fromStatus)) {
    throw new StudyCatchError(
      'FEYNMAN_STATUS_INVALID',
      `current status must be one of: ${VALID_INTERACTION_STATUS.join(', ')}. Got: "${fromStatus}".`,
      {}
    );
  }
  const allowed = VALID_TRANSITIONS[fromStatus] ?? [];
  if (!allowed.includes(toStatus)) {
    throw new StudyCatchError(
      'FEYNMAN_INVALID_TRANSITION',
      `Cannot transition from "${fromStatus}" to "${toStatus}". Allowed transitions from ${fromStatus}: ${allowed.length > 0 ? allowed.join(', ') : '(none — terminal status)'}.`,
      { from_status: fromStatus, to_status: toStatus, allowed }
    );
  }
  return true;
}

export function assertPrompt(value) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new StudyCatchError('FEYNMAN_PROMPT_REQUIRED', 'prompt is required and must be a non-empty string.', {});
  }
  return value.trim();
}

export function assertAnswer(value) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new StudyCatchError('FEYNMAN_ANSWER_REQUIRED', 'answer is required and must be a non-empty string.', {});
  }
  return value.trim();
}

export function assertFeedback(value) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new StudyCatchError('FEYNMAN_FEEDBACK_REQUIRED', 'feedback is required and must be a non-empty string.', {});
  }
  return value.trim();
}

export function emptyAgentFeedback() {
  return {
    source: 'agent-suggested',
    text: '',
    verified: false
  };
}

export function buildAgentFeedback({ text, source } = {}) {
  const feedbackSource = typeof source === 'string' && source.trim() !== '' ? source.trim() : 'agent-suggested';
  return {
    source: feedbackSource,
    text: typeof text === 'string' ? text.trim() : '',
    verified: false
  };
}

export {
  VALID_INTERACTION_TYPES,
  VALID_INTERACTION_STATUS,
  VALID_TRANSITIONS
};
