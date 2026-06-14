import { StudyCatchError } from '../lib/errors.mjs';
import { getDigest } from './digest-runtime.mjs';

const SHAREABLE_SECTIONS = Object.freeze(['observations', 'hypotheses', 'questions', 'agent_suggestions', 'next_actions']);

function renderSection(title, entries) {
  if (!Array.isArray(entries) || entries.length === 0) return '';
  const lines = [`## ${title}`, ''];
  for (const entry of entries) {
    if (typeof entry === 'string') {
      lines.push(`- ${entry}`);
      continue;
    }
    if (entry && typeof entry === 'object' && typeof entry.text === 'string') {
      const tag = entry.source === 'agent-suggested' ? ' (agent suggestion)' : '';
      const statusTag = entry.status === 'unverified' ? ' [unverified]' : '';
      lines.push(`- ${entry.text}${tag}${statusTag}`);
    }
  }
  lines.push('');
  return lines.join('\n');
}

export function renderDigestMarkdown(digest, { includePrivateNotes = false } = {}) {
  const profile = digest.profile ?? 'shareable-review';
  const lines = [
    `# Digest — ${digest.topic_id}`,
    '',
    `profile: ${profile}`,
    `digest_id: ${digest.digest_id}`,
    `status: ${digest.status}`,
    '',
    renderSection('Observations', digest.sections?.observations),
    renderSection('Hypotheses', digest.sections?.hypotheses),
    renderSection('Questions', digest.sections?.questions),
    renderSection('Agent Suggestions', digest.sections?.agent_suggestions),
    renderSection('Next Actions', digest.sections?.next_actions)
  ];

  if (includePrivateNotes) {
    lines.push(renderSection('Private Notes', digest.sections?.private_notes));
  }

  return lines.filter(s => s !== '').join('\n').trim() + '\n';
}

export function renderDigestForOutput(dataRoot, digestId, { topicsDirName = 'topics', profile, includePrivateNotes = false } = {}) {
  const digest = getDigest(dataRoot, digestId, { topicsDirName });
  const effectiveProfile = profile ?? digest.profile ?? 'shareable-review';
  const rendered = renderDigestMarkdown({ ...digest, profile: effectiveProfile }, { includePrivateNotes });
  return {
    digest_id: digest.digest_id,
    topic_id: digest.topic_id,
    profile: effectiveProfile,
    status: digest.status,
    markdown: rendered
  };
}
