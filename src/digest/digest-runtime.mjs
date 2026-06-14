import { join } from 'node:path';
import { mkdirSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { writeCanonicalMarkdown, readCanonicalMarkdown } from '../lib/canonical-markdown.mjs';
import { generateTimestampedId } from '../lib/id-generator.mjs';
import { nowISO, optionalString as optStr, optionalArray } from '../lib/object-utils.mjs';
import { StudyCatchError } from '../lib/errors.mjs';
import { readActiveTopicId } from '../topic/active-topic-state.mjs';
import { getTopic } from '../topic/topic-runtime.mjs';
import { listCaptures, getCapture } from '../capture/capture-runtime.mjs';
import { getEffectiveCaptureText } from '../capture/capture-body.mjs';
import { listMaterials, getMaterial, findMaterialRecordFile } from '../material/material-runtime.mjs';
import {
  validateProfile,
  validateStatus,
  emptySections,
  normalizeSections,
  mergeSections
} from './digest-body.mjs';

function resolveTopic(dataRoot, draft, { topicsDirName = 'topics' } = {}) {
  if (draft.topic_id && draft.topic_id !== '_unrouted') {
    getTopic(dataRoot, draft.topic_id, { topicsDirName });
    return draft.topic_id;
  }
  const activeId = readActiveTopicId(dataRoot);
  if (!activeId) {
    throw new StudyCatchError('ACTIVE_TOPIC_NOT_SET', 'No active topic set and no topic specified.', {});
  }
  getTopic(dataRoot, activeId, { topicsDirName });
  return activeId;
}

function digestsDir(dataRoot, topicId, { topicsDirName = 'topics' } = {}) {
  return join(dataRoot, topicsDirName, topicId, 'digests');
}

function digestFilePath(dataRoot, topicId, digestId, opts) {
  return join(digestsDir(dataRoot, topicId, opts), `${digestId}.md`);
}

function packetsDir(dataRoot) {
  return join(dataRoot, 'reports', 'digest-source-packets');
}

function packetFilePath(dataRoot, packetId) {
  return join(packetsDir(dataRoot), `${packetId}.md`);
}

function partitionCaptures(captures) {
  const eligible = [];
  const blocked = [];
  for (const cap of captures) {
    if (cap.review_status === 'rejected') {
      blocked.push({ capture_id: cap.capture_id, reason: 'rejected' });
      continue;
    }
    if (cap.input_type === 'handwritten-photo' && cap.review_status !== 'confirmed' && cap.review_status !== 'corrected') {
      blocked.push({ capture_id: cap.capture_id, reason: 'needs-review' });
      continue;
    }
    eligible.push(cap);
  }
  return { eligible, blocked };
}

function partitionMaterials(materials) {
  const eligible = [];
  const pending = [];
  for (const mat of materials) {
    if (mat.extraction_status !== 'extracted') {
      pending.push({ material_id: mat.material_id, reason: 'pending-extraction' });
      continue;
    }
    eligible.push(mat);
  }
  return { eligible, pending };
}

export function prepareDigest(arg1, arg2, arg3) {
  let dataRoot, draft, options;

  if (arguments.length === 1 && arg1 !== null && typeof arg1 === 'object' && !Array.isArray(arg1) && arg1.dataRoot) {
    dataRoot = arg1.dataRoot;
    draft = arg1.draft ?? {};
    const wp = arg1.workspacePaths ?? {};
    options = { ...wp, allowedRoot: arg1.allowedRoot };
  } else {
    dataRoot = arg1;
    draft = arg2 ?? {};
    const opts = (arg3 && typeof arg3 === 'object' && !Array.isArray(arg3)) ? arg3 : {};
    options = opts;
  }

  const topicsDirName = options.topicsDirName ?? 'topics';
  const allowedRoot = options.allowedRoot ?? dataRoot;
  const now = options.now ?? nowISO();
  const topicId = resolveTopic(dataRoot, draft, { topicsDirName });

  const captures = listCaptures(dataRoot, topicId, { topicsDirName });
  const materials = listMaterials(dataRoot, topicId, { topicsDirName });

  const { eligible: eligibleCaptures, blocked: blockedCaptures } = partitionCaptures(captures);
  const { eligible: eligibleMaterials, pending: pendingMaterials } = partitionMaterials(materials);

  const packetId = generateTimestampedId('pkt', { now: new Date(now) });

  const eligibleCaptureBodies = eligibleCaptures.map(cap => ({
    capture_id: cap.capture_id,
    input_type: cap.input_type,
    content_type: cap.content_type ?? null,
    effective_text: getEffectiveCaptureText(cap),
    captured_at: cap.captured_at
  }));

  const eligibleMaterialBodies = eligibleMaterials.map(mat => {
    const file = findMaterialRecordFile(dataRoot, mat.material_id, { topicsDirName });
    let extractedText = '';
    if (file) {
      const { frontmatter } = readCanonicalMarkdown(file);
      const extractedRef = frontmatter.extracted_ref;
      if (extractedRef) {
        try {
          extractedText = readFileSync(join(dataRoot, extractedRef), 'utf8');
        } catch {}
      }
    }
    return {
      material_id: mat.material_id,
      material_type: mat.material_type,
      extracted_text: extractedText
    };
  });

  const record = {
    object_type: 'digest-source-packet',
    schema_version: 1,
    packet_id: packetId,
    topic_id: topicId,
    eligible_capture_ids: eligibleCaptures.map(c => c.capture_id),
    eligible_material_ids: eligibleMaterials.map(m => m.material_id),
    blocked_capture_ids: blockedCaptures.map(b => b.capture_id),
    pending_material_ids: pendingMaterials.map(p => p.material_id),
    created_at: now
  };

  let body = '# Digest Source Packet\n\n';
  body += `topic: ${topicId}\npacket: ${packetId}\ncreated: ${now}\n\n`;
  body += `## Eligible Captures (${eligibleCaptureBodies.length})\n\n`;
  for (const cap of eligibleCaptureBodies) {
    body += `### ${cap.capture_id}\n\n${cap.effective_text}\n\n`;
  }
  body += `## Eligible Materials (${eligibleMaterialBodies.length})\n\n`;
  for (const mat of eligibleMaterialBodies) {
    body += `### ${mat.material_id}\n\n${mat.extracted_text}\n\n`;
  }

  mkdirSync(packetsDir(dataRoot), { recursive: true });
  writeCanonicalMarkdown(packetFilePath(dataRoot, packetId), record, body, { allowedRoot, errorCode: 'DIGEST_PACKET_WRITE_ERROR' });

  return {
    packet_id: packetId,
    topic_id: topicId,
    eligible_capture_ids: record.eligible_capture_ids,
    eligible_material_ids: record.eligible_material_ids,
    blocked_capture_ids: record.blocked_capture_ids,
    pending_material_ids: record.pending_material_ids,
    created_at: now
  };
}

export function findPacketFile(dataRoot, packetId) {
  const path = packetFilePath(dataRoot, packetId);
  if (!existsSync(path)) return null;
  return path;
}

export function getPacket(dataRoot, packetId) {
  const path = findPacketFile(dataRoot, packetId);
  if (!path) {
    throw new StudyCatchError('DIGEST_PACKET_NOT_FOUND', `Digest source packet not found: ${packetId}`, {});
  }
  const { frontmatter } = readCanonicalMarkdown(path);
  return frontmatter;
}

export function createDigest(arg1, arg2, arg3) {
  let dataRoot, draft, options;

  if (arguments.length === 1 && arg1 !== null && typeof arg1 === 'object' && !Array.isArray(arg1) && arg1.dataRoot) {
    dataRoot = arg1.dataRoot;
    draft = arg1.draft;
    const wp = arg1.workspacePaths ?? {};
    options = { ...wp, allowedRoot: arg1.allowedRoot };
  } else {
    dataRoot = arg1;
    draft = arg2;
    const opts = (arg3 && typeof arg3 === 'object' && !Array.isArray(arg3)) ? arg3 : {};
    options = opts;
  }

  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) {
    throw new StudyCatchError('DIGEST_DRAFT_REQUIRED', 'Digest payload is required.', {});
  }

  const topicsDirName = options.topicsDirName ?? 'topics';
  const allowedRoot = options.allowedRoot ?? dataRoot;
  const now = options.now ?? nowISO();

  const packetId = optStr(draft, 'packet_id');
  if (!packetId) {
    throw new StudyCatchError('DIGEST_PACKET_REQUIRED', 'packet_id is required to create a digest.', {});
  }
  const packet = getPacket(dataRoot, packetId);
  const topicId = packet.topic_id;

  const profile = validateProfile(draft.profile ?? 'quick-review');
  const sourceCaptureIds = optionalArray(draft, 'source_capture_ids');
  const sourceMaterialIds = optionalArray(draft, 'source_material_ids');

  const unknownCaptures = sourceCaptureIds.filter(id => !packet.eligible_capture_ids.includes(id));
  if (unknownCaptures.length > 0) {
    throw new StudyCatchError('DIGEST_SOURCE_CAPTURE_NOT_ELIGIBLE', `Captures not in packet eligible set: ${unknownCaptures.join(', ')}`, {});
  }
  const unknownMaterials = sourceMaterialIds.filter(id => !packet.eligible_material_ids.includes(id));
  if (unknownMaterials.length > 0) {
    throw new StudyCatchError('DIGEST_SOURCE_MATERIAL_NOT_ELIGIBLE', `Materials not in packet eligible set: ${unknownMaterials.join(', ')}`, {});
  }

  const tagIds = optionalArray(draft, 'tags');
  const confirmedTags = [];
  for (const tagId of tagIds) {
    if (typeof tagId !== 'string' || tagId.trim() === '') continue;
    const file = findTagFileInTopic(dataRoot, topicId, tagId, { topicsDirName });
    if (!file) {
      throw new StudyCatchError('DIGEST_TAG_NOT_FOUND', `Tag not found in topic: ${tagId}`, {});
    }
    const { frontmatter } = readCanonicalMarkdown(file);
    if (frontmatter.status !== 'confirmed') {
      throw new StudyCatchError('DIGEST_TAG_NOT_CONFIRMED', `Tag "${tagId}" is not confirmed (status="${frontmatter.status}").`, {});
    }
    confirmedTags.push(tagId);
  }

  const sections = normalizeSections(draft.sections);

  const digestId = generateTimestampedId('dig', { now: new Date(now) });

  const record = {
    object_type: 'digest',
    schema_version: 1,
    digest_id: digestId,
    topic_id: topicId,
    packet_id: packetId,
    profile,
    status: 'draft',
    source_capture_ids: sourceCaptureIds,
    source_material_ids: sourceMaterialIds,
    tags: confirmedTags,
    sections,
    revision_history: [{
      revision: 1,
      action: 'create',
      at: now
    }],
    created_at: now,
    updated_at: now
  };

  mkdirSync(digestsDir(dataRoot, topicId, { topicsDirName }), { recursive: true });
  writeCanonicalMarkdown(digestFilePath(dataRoot, topicId, digestId, { topicsDirName }), record, '', { allowedRoot, errorCode: 'DIGEST_WRITE_ERROR' });

  return record;
}

function findTagFileInTopic(dataRoot, topicId, tagId, { topicsDirName = 'topics' } = {}) {
  const candidate = join(dataRoot, topicsDirName, topicId, 'tags', `${tagId}.md`);
  if (existsSync(candidate)) return candidate;
  return null;
}

export function findDigestFile(dataRoot, digestId, { topicsDirName = 'topics' } = {}) {
  const topicsRoot = join(dataRoot, topicsDirName);
  if (!existsSync(topicsRoot)) return null;
  for (const entry of readdirSync(topicsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const candidate = join(topicsRoot, entry.name, 'digests', `${digestId}.md`);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function getDigest(dataRoot, digestId, { topicsDirName = 'topics' } = {}) {
  const file = findDigestFile(dataRoot, digestId, { topicsDirName });
  if (!file) {
    throw new StudyCatchError('DIGEST_NOT_FOUND', `Digest not found: ${digestId}`, {});
  }
  const { frontmatter } = readCanonicalMarkdown(file);
  return frontmatter;
}

export function listDigests(arg1, arg2, arg3) {
  let dataRoot, topicId, options;

  if (arguments.length === 1 && arg1 !== null && typeof arg1 === 'object' && !Array.isArray(arg1) && arg1.dataRoot) {
    dataRoot = arg1.dataRoot;
    topicId = arg1.topicId;
    const wp = arg1.workspacePaths ?? {};
    options = { ...wp };
  } else {
    dataRoot = arg1;
    topicId = arg2;
    const opts = (arg3 && typeof arg3 === 'object' && !Array.isArray(arg3)) ? arg3 : {};
    options = opts;
  }

  const topicsDirName = options.topicsDirName ?? 'topics';
  if (!topicId || (typeof topicId === 'string' && topicId.trim() === '')) {
    const activeId = readActiveTopicId(dataRoot);
    if (!activeId) {
      throw new StudyCatchError('ACTIVE_TOPIC_NOT_SET', 'No active topic set and no topic specified.', {});
    }
    topicId = activeId;
  }

  getTopic(dataRoot, topicId, { topicsDirName });
  const dir = digestsDir(dataRoot, topicId, { topicsDirName });
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.name.endsWith('.md')) continue;
    try {
      const { frontmatter } = readCanonicalMarkdown(join(dir, entry.name));
      if (frontmatter && frontmatter.object_type === 'digest') {
        out.push(frontmatter);
      }
    } catch {}
  }
  return out;
}

export function reviseDigest(arg1, arg2, arg3, arg4) {
  let dataRoot, digestId, draft, options;

  if (arguments.length === 1 && arg1 !== null && typeof arg1 === 'object' && !Array.isArray(arg1) && arg1.dataRoot) {
    dataRoot = arg1.dataRoot;
    digestId = arg1.digestId;
    draft = arg1.draft ?? {};
    const wp = arg1.workspacePaths ?? {};
    options = { ...wp, allowedRoot: arg1.allowedRoot };
  } else {
    dataRoot = arg1;
    digestId = arg2;
    draft = arg3 ?? {};
    const opts = (arg4 && typeof arg4 === 'object' && !Array.isArray(arg4)) ? arg4 : {};
    options = opts;
  }

  if (!digestId) {
    throw new StudyCatchError('DIGEST_ID_REQUIRED', 'digest_id is required for revise.', {});
  }

  const topicsDirName = options.topicsDirName ?? 'topics';
  const allowedRoot = options.allowedRoot ?? dataRoot;
  const now = options.now ?? nowISO();

  const file = findDigestFile(dataRoot, digestId, { topicsDirName });
  if (!file) {
    throw new StudyCatchError('DIGEST_NOT_FOUND', `Digest not found: ${digestId}`, {});
  }
  const { frontmatter } = readCanonicalMarkdown(file);

  const newSections = normalizeSections(draft.sections);
  frontmatter.sections = mergeSections(frontmatter.sections, newSections);

  if (Array.isArray(draft.source_capture_ids)) {
    const packet = getPacket(dataRoot, frontmatter.packet_id);
    const unknown = draft.source_capture_ids.filter(id => !packet.eligible_capture_ids.includes(id));
    if (unknown.length > 0) {
      throw new StudyCatchError('DIGEST_SOURCE_CAPTURE_NOT_ELIGIBLE', `Captures not in packet eligible set: ${unknown.join(', ')}`, {});
    }
    const merged = [...new Set([...frontmatter.source_capture_ids, ...draft.source_capture_ids])];
    frontmatter.source_capture_ids = merged;
  }
  if (Array.isArray(draft.source_material_ids)) {
    const packet = getPacket(dataRoot, frontmatter.packet_id);
    const unknown = draft.source_material_ids.filter(id => !packet.eligible_material_ids.includes(id));
    if (unknown.length > 0) {
      throw new StudyCatchError('DIGEST_SOURCE_MATERIAL_NOT_ELIGIBLE', `Materials not in packet eligible set: ${unknown.join(', ')}`, {});
    }
    const merged = [...new Set([...frontmatter.source_material_ids, ...draft.source_material_ids])];
    frontmatter.source_material_ids = merged;
  }

  if (Array.isArray(draft.tags)) {
    for (const tagId of draft.tags) {
      if (typeof tagId !== 'string' || tagId.trim() === '') continue;
      const tagFile = findTagFileInTopic(dataRoot, frontmatter.topic_id, tagId, { topicsDirName });
      if (!tagFile) {
        throw new StudyCatchError('DIGEST_TAG_NOT_FOUND', `Tag not found in topic: ${tagId}`, {});
      }
      const { frontmatter: tagFm } = readCanonicalMarkdown(tagFile);
      if (tagFm.status !== 'confirmed') {
        throw new StudyCatchError('DIGEST_TAG_NOT_CONFIRMED', `Tag "${tagId}" is not confirmed (status="${tagFm.status}").`, {});
      }
      if (!frontmatter.tags.includes(tagId)) {
        frontmatter.tags.push(tagId);
      }
    }
  }

  const nextRevision = (frontmatter.revision_history?.length ?? 0) + 1;
  frontmatter.revision_history = [
    ...(frontmatter.revision_history ?? []),
    { revision: nextRevision, action: 'revise', at: now }
  ];
  frontmatter.updated_at = now;

  writeCanonicalMarkdown(file, frontmatter, '', { allowedRoot, errorCode: 'DIGEST_WRITE_ERROR' });
  return frontmatter;
}

export function approveDigest(dataRoot, digestId, opts = {}) {
  const topicsDirName = opts.topicsDirName ?? 'topics';
  const allowedRoot = opts.allowedRoot ?? dataRoot;
  const now = opts.now ?? nowISO();

  const file = findDigestFile(dataRoot, digestId, { topicsDirName });
  if (!file) {
    throw new StudyCatchError('DIGEST_NOT_FOUND', `Digest not found: ${digestId}`, {});
  }
  const { frontmatter } = readCanonicalMarkdown(file);

  if (frontmatter.status === 'rejected') {
    throw new StudyCatchError('DIGEST_APPROVE_INVALID', `Cannot approve a rejected digest.`, {});
  }

  frontmatter.status = 'approved';
  const nextRevision = (frontmatter.revision_history?.length ?? 0) + 1;
  frontmatter.revision_history = [
    ...(frontmatter.revision_history ?? []),
    { revision: nextRevision, action: 'approve', at: now }
  ];
  frontmatter.updated_at = now;

  writeCanonicalMarkdown(file, frontmatter, '', { allowedRoot, errorCode: 'DIGEST_WRITE_ERROR' });
  return frontmatter;
}

export function latestDigestForTopic(dataRoot, topicId, { topicsDirName = 'topics' } = {}) {
  const items = listDigests(dataRoot, topicId, { topicsDirName });
  if (items.length === 0) return null;
  const sorted = [...items].sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''));
  return sorted[0];
}
