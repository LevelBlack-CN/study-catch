const INTERACTION_LIST_SAFE_FIELDS = Object.freeze([
  'interaction_id',
  'topic_id',
  'interaction_type',
  'status',
  'has_digest',
  'created_at',
  'updated_at'
]);

const INTERACTION_SUMMARY_FIELDS = Object.freeze([
  'interaction_id',
  'topic_id',
  'digest_id',
  'interaction_type',
  'status',
  'has_learner_response',
  'has_agent_feedback',
  'has_user_correction',
  'feedback_verified',
  'revision_count',
  'created_at',
  'updated_at'
]);

const INTERACTION_DETAIL_FIELDS = Object.freeze([
  'object_type',
  'schema_version',
  'interaction_id',
  'topic_id',
  'digest_id',
  'interaction_type',
  'status',
  'prompt',
  'learner_response',
  'agent_feedback',
  'user_correction',
  'revision_history',
  'created_at',
  'updated_at'
]);

function projectInteractionListedItem(record) {
  const safe = {};
  for (const key of INTERACTION_LIST_SAFE_FIELDS) {
    if (key === 'has_digest') {
      safe.has_digest = Boolean(record.digest_id);
      continue;
    }
    if (record[key] !== undefined) safe[key] = record[key];
  }
  return safe;
}

export function projectInteractionSummary(record) {
  const safe = {};
  for (const key of INTERACTION_SUMMARY_FIELDS) {
    if (key === 'has_learner_response') {
      safe.has_learner_response = typeof record.learner_response === 'string' && record.learner_response.trim() !== '';
      continue;
    }
    if (key === 'has_agent_feedback') {
      safe.has_agent_feedback = typeof record.agent_feedback?.text === 'string' && record.agent_feedback.text.trim() !== '';
      continue;
    }
    if (key === 'has_user_correction') {
      safe.has_user_correction = typeof record.user_correction === 'string' && record.user_correction.trim() !== '';
      continue;
    }
    if (key === 'feedback_verified') {
      safe.feedback_verified = record.agent_feedback?.verified === true;
      continue;
    }
    if (key === 'revision_count') {
      safe.revision_count = Array.isArray(record.revision_history) ? record.revision_history.length : 0;
      continue;
    }
    if (record[key] !== undefined) safe[key] = record[key];
  }
  return safe;
}

export function projectInteractionDetail(record) {
  const safe = {};
  for (const key of INTERACTION_DETAIL_FIELDS) {
    if (record[key] !== undefined) safe[key] = record[key];
  }
  return safe;
}

export function projectInteractionsListed(topicId, items) {
  return {
    status: 'INTERACTIONS_LISTED',
    topic_id: topicId,
    count: items.length,
    items: items.map(projectInteractionListedItem)
  };
}

export function projectInteractionStarted(record) {
  return {
    status: 'INTERACTION_STARTED',
    interaction_id: record.interaction_id,
    topic_id: record.topic_id,
    ...(record.digest_id ? { digest_id: record.digest_id } : {}),
    interaction_type: record.interaction_type,
    status_field: record.status,
    has_prompt: true,
    created_at: record.created_at,
    updated_at: record.updated_at
  };
}

export function projectInteractionAnswered(record) {
  return {
    status: 'INTERACTION_ANSWERED',
    interaction_id: record.interaction_id,
    topic_id: record.topic_id,
    status_field: record.status,
    has_learner_response: true,
    updated_at: record.updated_at
  };
}

export function projectInteractionFeedback(record) {
  return {
    status: 'INTERACTION_FEEDBACK_RECORDED',
    interaction_id: record.interaction_id,
    topic_id: record.topic_id,
    status_field: record.status,
    feedback_source: record.agent_feedback?.source ?? 'agent-suggested',
    feedback_verified: false,
    has_agent_feedback: true,
    updated_at: record.updated_at
  };
}

export function projectInteractionCompleted(record) {
  return {
    status: 'INTERACTION_COMPLETED',
    interaction_id: record.interaction_id,
    topic_id: record.topic_id,
    status_field: record.status,
    has_user_correction: typeof record.user_correction === 'string' && record.user_correction.trim() !== '',
    updated_at: record.updated_at
  };
}
