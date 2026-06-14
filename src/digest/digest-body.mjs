import { StudyCatchError } from '../lib/errors.mjs';

const VALID_PROFILES = Object.freeze(['quick-review', 'topic-summary', 'shareable-review']);
const VALID_STATUS = Object.freeze(['draft', 'approved', 'rejected']);
const VALID_SECTION_KEYS = Object.freeze([
  'observations',
  'hypotheses',
  'questions',
  'agent_suggestions',
  'next_actions',
  'private_notes'
]);

export function validateProfile(value) {
  if (!value) {
    throw new StudyCatchError('DIGEST_PROFILE_REQUIRED', 'digest profile is required.', {});
  }
  if (!VALID_PROFILES.includes(value)) {
    throw new StudyCatchError('DIGEST_PROFILE_INVALID', `profile must be one of: ${VALID_PROFILES.join(', ')}. Got: "${value}".`, {});
  }
  return value;
}

export function validateStatus(value) {
  if (!value) {
    throw new StudyCatchError('DIGEST_STATUS_REQUIRED', 'digest status is required.', {});
  }
  if (!VALID_STATUS.includes(value)) {
    throw new StudyCatchError('DIGEST_STATUS_INVALID', `status must be one of: ${VALID_STATUS.join(', ')}. Got: "${value}".`, {});
  }
  return value;
}

export function emptySections() {
  return {
    observations: [],
    hypotheses: [],
    questions: [],
    agent_suggestions: [],
    next_actions: [],
    private_notes: []
  };
}

export function normalizeSectionEntries(entries) {
  if (!Array.isArray(entries)) return [];
  const out = [];
  for (const entry of entries) {
    if (typeof entry === 'string' && entry.trim() !== '') {
      out.push({ text: entry.trim(), source: 'user', status: 'verified' });
      continue;
    }
    if (entry !== null && typeof entry === 'object' && !Array.isArray(entry)) {
      const text = typeof entry.text === 'string' ? entry.text.trim() : '';
      if (text === '') continue;
      out.push({
        text,
        source: typeof entry.source === 'string' ? entry.source : 'user',
        status: typeof entry.status === 'string' ? entry.status : 'verified'
      });
      continue;
    }
  }
  return out;
}

export function normalizeAgentSuggestions(entries) {
  if (!Array.isArray(entries)) return [];
  const out = [];
  for (const entry of entries) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new StudyCatchError('DIGEST_AGENT_SUGGESTION_LABEL_REQUIRED', 'Each agent_suggestion must be an object with a non-empty text field.', {});
    }
    const text = typeof entry.text === 'string' ? entry.text.trim() : '';
    if (text === '') {
      throw new StudyCatchError('DIGEST_AGENT_SUGGESTION_LABEL_REQUIRED', 'Each agent_suggestion must have a non-empty text field.', {});
    }
    out.push({
      text,
      source: 'agent-suggested',
      status: 'unverified'
    });
  }
  return out;
}

export function normalizeSections(sections) {
  const out = emptySections();
  if (!sections || typeof sections !== 'object' || Array.isArray(sections)) return out;
  for (const key of VALID_SECTION_KEYS) {
    if (key === 'agent_suggestions') {
      out.agent_suggestions = normalizeAgentSuggestions(sections.agent_suggestions);
      continue;
    }
    if (Array.isArray(sections[key])) {
      out[key] = normalizeSectionEntries(sections[key]);
    }
  }
  return out;
}

export function mergeSections(prev, next) {
  const merged = emptySections();
  for (const key of VALID_SECTION_KEYS) {
    const prevList = Array.isArray(prev?.[key]) ? prev[key] : [];
    const nextList = Array.isArray(next?.[key]) ? next[key] : [];
    const seen = new Set();
    const combined = [];
    for (const entry of [...prevList, ...nextList]) {
      const text = typeof entry === 'string' ? entry : entry?.text;
      if (typeof text !== 'string' || text.trim() === '') continue;
      const keyText = text.trim();
      if (seen.has(keyText)) continue;
      seen.add(keyText);
      combined.push(typeof entry === 'string'
        ? { text: text.trim(), source: 'user', status: 'verified' }
        : entry);
    }
    merged[key] = combined;
  }
  return merged;
}

export { VALID_PROFILES, VALID_STATUS, VALID_SECTION_KEYS };
