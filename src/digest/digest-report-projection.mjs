const DIGEST_LIST_SAFE_FIELDS = Object.freeze(['digest_id', 'topic_id', 'profile', 'status', 'updated_at', 'created_at']);
const DIGEST_SAFE_FIELDS = Object.freeze([
  'digest_id',
  'topic_id',
  'packet_id',
  'profile',
  'status',
  'source_capture_ids',
  'source_material_ids',
  'tags',
  'sections',
  'revision_history',
  'created_at',
  'updated_at'
]);

function stripPrivateNotes(sections) {
  if (!sections || typeof sections !== 'object') return sections;
  const copy = { ...sections };
  delete copy.private_notes;
  return copy;
}

export function projectDigestListReport(digest) {
  const safe = {};
  for (const key of DIGEST_LIST_SAFE_FIELDS) {
    if (digest[key] !== undefined) safe[key] = digest[key];
  }
  return safe;
}

export function projectDigestsListed(topicId, items) {
  return {
    status: 'DIGESTS_LISTED',
    topic_id: topicId,
    count: items.length,
    items: items.map(projectDigestListReport)
  };
}

export function projectDigestSummary(digest) {
  const safe = {};
  for (const key of DIGEST_SAFE_FIELDS) {
    if (digest[key] !== undefined) safe[key] = digest[key];
  }
  safe.sections = stripPrivateNotes(safe.sections);
  return safe;
}

export function projectDigestDetail(digest) {
  const safe = {};
  for (const key of DIGEST_SAFE_FIELDS) {
    if (digest[key] !== undefined) safe[key] = digest[key];
  }
  return safe;
}

export function projectDigestPacket(packet) {
  return {
    status: 'DIGEST_SOURCE_PACKET_PREPARED',
    packet_id: packet.packet_id,
    topic_id: packet.topic_id,
    eligible_capture_count: packet.eligible_capture_ids.length,
    eligible_material_count: packet.eligible_material_ids.length,
    blocked_capture_count: packet.blocked_capture_ids.length,
    pending_material_count: packet.pending_material_ids.length
  };
}

export function projectDigestRendered(rendered) {
  return {
    status: 'DIGEST_RENDERED',
    digest_id: rendered.digest_id,
    topic_id: rendered.topic_id,
    profile: rendered.profile,
    status_field: rendered.status,
    markdown: rendered.markdown
  };
}
