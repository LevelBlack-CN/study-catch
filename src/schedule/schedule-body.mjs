import { StudyCatchError } from '../lib/errors.mjs';

const VALID_CADENCE = Object.freeze(['daily', 'weekly']);
const VALID_PROFILES = Object.freeze(['quick-review', 'topic-summary', 'shareable-review']);

export function validateCadence(value) {
  if (!value) {
    throw new StudyCatchError('SCHEDULE_CADENCE_REQUIRED', 'cadence is required.', {});
  }
  if (!VALID_CADENCE.includes(value)) {
    throw new StudyCatchError('SCHEDULE_CADENCE_INVALID', `cadence must be one of: ${VALID_CADENCE.join(', ')}. Got: "${value}".`, {});
  }
  return value;
}

export function validateProfile(value) {
  if (!value) return 'quick-review';
  if (!VALID_PROFILES.includes(value)) {
    throw new StudyCatchError('SCHEDULE_PROFILE_INVALID', `digest_profile must be one of: ${VALID_PROFILES.join(', ')}. Got: "${value}".`, {});
  }
  return value;
}

export function advanceDate(isoBase, cadence) {
  const d = new Date(isoBase);
  if (Number.isNaN(d.getTime())) {
    throw new StudyCatchError('SCHEDULE_DATE_INVALID', `next_due_at is not a valid ISO timestamp: "${isoBase}".`, {});
  }
  if (cadence === 'daily') {
    d.setUTCDate(d.getUTCDate() + 1);
  } else if (cadence === 'weekly') {
    d.setUTCDate(d.getUTCDate() + 7);
  } else {
    throw new StudyCatchError('SCHEDULE_CADENCE_INVALID', `cadence must be daily or weekly. Got: "${cadence}".`, {});
  }
  return d.toISOString();
}

export { VALID_CADENCE, VALID_PROFILES };
