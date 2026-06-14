const SCHEDULE_SAFE_FIELDS = Object.freeze([
  'schedule_id',
  'topic_id',
  'cadence',
  'next_due_at',
  'digest_profile',
  'enabled',
  'last_completed_at',
  'created_at',
  'updated_at'
]);

export function projectSchedule(schedule) {
  const safe = {};
  for (const key of SCHEDULE_SAFE_FIELDS) {
    if (schedule[key] !== undefined) safe[key] = schedule[key];
  }
  return safe;
}

export function projectSchedulesListed(items) {
  return {
    status: 'SCHEDULES_LISTED',
    count: items.length,
    items: items.map(projectSchedule)
  };
}

export function projectSchedulesDue(result) {
  return {
    status: 'SCHEDULES_DUE',
    at: result.at,
    count: result.count,
    items: result.items.map(projectSchedule)
  };
}

export function projectScheduleCompleted(schedule) {
  return {
    status: 'SCHEDULE_COMPLETED',
    schedule_id: schedule.schedule_id,
    topic_id: schedule.topic_id,
    last_completed_at: schedule.last_completed_at,
    next_due_at: schedule.next_due_at
  };
}
