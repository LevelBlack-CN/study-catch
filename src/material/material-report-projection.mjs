const IMPORT_SAFE_FIELDS = Object.freeze(['material_id', 'topic_id', 'routed', 'material_type', 'extraction_status', 'original_preserved']);
const LIST_SAFE_FIELDS = Object.freeze(['material_id', 'topic_id', 'material_type', 'extraction_status', 'imported_at']);
const GET_SAFE_FIELDS = Object.freeze(['material_id', 'topic_id', 'routed', 'material_type', 'extraction_status', 'review_status', 'visibility', 'imported_at', 'updated_at']);

export function projectImportReport(material) {
  const safe = {};
  for (const key of IMPORT_SAFE_FIELDS) {
    if (key === 'routed') {
      safe.routed = material.topic_id !== null && material.topic_id !== undefined;
    } else if (key === 'original_preserved') {
      safe.original_preserved = true;
    } else if (material[key] !== undefined) {
      safe[key] = material[key];
    }
  }
  safe.status = 'MATERIAL_IMPORTED';
  return safe;
}

export function projectListReport(material) {
  const safe = {};
  for (const key of LIST_SAFE_FIELDS) {
    if (material[key] !== undefined) safe[key] = material[key];
  }
  return safe;
}

export function projectGetReport(material) {
  const safe = {};
  for (const key of GET_SAFE_FIELDS) {
    if (key === 'routed') {
      safe.routed = material.topic_id !== null && material.topic_id !== undefined;
    } else if (material[key] !== undefined) {
      safe[key] = material[key];
    }
  }
  safe.status = 'MATERIAL_SHOWN';
  return safe;
}

// SC-6B2E3-001: Public list envelope projection.
// Internal scope "_unrouted" is a storage sentinel only — it must not appear
// in user-visible reports. The public form exposes:
//   formal topic  → { topic_id: <actual-id>, unrouted: false }
//   unrouted scope → { topic_id: null,        unrouted: true  }
export function projectMaterialsListedSummary(scope, items) {
  const isUnrouted = scope === '_unrouted';
  return {
    status: 'MATERIALS_LISTED',
    topic_id: isUnrouted ? null : scope,
    unrouted: isUnrouted,
    count: items.length,
    items: items.map(projectListReport)
  };
}
