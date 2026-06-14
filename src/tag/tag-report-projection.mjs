const TAG_SAFE_FIELDS = Object.freeze(['tag_id', 'topic_id', 'label', 'tag_type', 'status', 'visibility', 'target_refs', 'created_at', 'updated_at']);

export function projectTag(tag) {
  const safe = {};
  for (const key of TAG_SAFE_FIELDS) {
    if (tag[key] !== undefined) safe[key] = tag[key];
  }
  return safe;
}

export function projectTagListed(topicId, items) {
  return {
    status: 'TAGS_LISTED',
    topic_id: topicId,
    count: items.length,
    items: items.map(projectTag)
  };
}

export function projectTagTransition(statusLabel, tag) {
  return {
    status: statusLabel,
    tag_id: tag.tag_id,
    topic_id: tag.topic_id,
    label: tag.label,
    tag_type: tag.tag_type,
    status_field: tag.status
  };
}
