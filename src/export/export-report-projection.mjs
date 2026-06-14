export function projectExportResult({
  status,
  objectType,
  objectId,
  topicId,
  format,
  profile,
  relativePath,
  bytes,
  sections,
  included_private
}) {
  const safe = {
    status,
    object_type: objectType,
    object_id: objectId
  };
  if (topicId !== undefined) safe.topic_id = topicId;
  if (format !== undefined) safe.format = format;
  if (profile !== undefined) safe.profile = profile;
  safe.out_path = relativePath;
  if (typeof bytes === 'number') safe.bytes = bytes;
  if (sections !== undefined) safe.sections = sections;
  if (included_private !== undefined) safe.included_private = included_private === true || included_private === 'true';
  return safe;
}

export function projectExportTopicScope({ topicId, digestId, interactionId }) {
  return {
    has_topic_scope: Boolean(topicId),
    has_digest_scope: Boolean(digestId),
    has_interaction_scope: Boolean(interactionId)
  };
}
