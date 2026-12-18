const dayjs = require('dayjs');

/**
 * Combines a date string (YYYY-MM-DD or ISO) and optional HH:mm time string into a Date object.
 * If isDueEndOfDay is true and time is omitted, defaults to 23:59:59.999 local time.
 */
function combineDateAndTime(dateInput, timeStr, isDueEndOfDay = false) {
  if (!dateInput) return null;

  let base;
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    const [y, m, d] = dateInput.trim().split('-').map(Number);
    base = new Date(y, m - 1, d, 0, 0, 0, 0);
  } else {
    const parsed = new Date(dateInput);
    if (Number.isNaN(parsed.getTime())) return null;
    base = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 0, 0, 0, 0);
  }

  if (timeStr && /^\d{1,2}:\d{2}$/.test(timeStr.trim())) {
    const [hours, minutes] = timeStr.trim().split(':').map(Number);
    if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
      base.setHours(hours, minutes, 0, 0);
      return base;
    }
  }

  if (isDueEndOfDay) {
    base.setHours(23, 59, 59, 999);
  } else {
    base.setHours(0, 0, 0, 0);
  }
  return base;
}

/**
 * Computes whether a task is overdue without mutating its workflow status.
 */
function computeIsOverdue(task, now = new Date()) {
  if (!task || task.status === 'Completed' || !task.dueDate) {
    return false;
  }
  const due = new Date(task.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  return due.getTime() < now.getTime();
}

/**
 * Computes the scheduledAt Date for a reminder item based on task start/due dates.
 */
function computeReminderScheduledAt(reminder, startDate, dueDate) {
  if (!reminder) return null;

  if (reminder.type === 'custom') {
    if (reminder.scheduledAt) {
      const d = new Date(reminder.scheduledAt);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    if (reminder.customDate) {
      return combineDateAndTime(reminder.customDate, reminder.customTime || '09:00', false);
    }
    return null;
  }

  const anchor = reminder.type === 'at_start'
    ? (startDate || dueDate)
    : (dueDate || startDate);

  if (!anchor) return null;
  const anchorDate = new Date(anchor);
  if (Number.isNaN(anchorDate.getTime())) return null;

  const offsetMap = {
    at_start: 0,
    '5m_before': 5,
    '15m_before': 15,
    '30m_before': 30,
    '1h_before': 60,
    '1d_before': 1440,
  };

  const minutes = typeof reminder.offsetMinutes === 'number'
    ? reminder.offsetMinutes
    : (offsetMap[reminder.type] ?? 0);

  return dayjs(anchorDate).subtract(minutes, 'minute').toDate();
}

function getReminderLabel(type, customDate, customTime) {
  const labels = {
    at_start: 'At task start time',
    '5m_before': '5 minutes before',
    '15m_before': '15 minutes before',
    '30m_before': '30 minutes before',
    '1h_before': '1 hour before',
    '1d_before': '1 day before',
    custom: customDate ? `Custom (${customDate}${customTime ? ` ${customTime}` : ''})` : 'Custom reminder',
  };
  return labels[type] || 'Custom reminder';
}

function getStartOfDay(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function getEndOfDay(date = new Date()) {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

module.exports = {
  combineDateAndTime,
  computeIsOverdue,
  computeReminderScheduledAt,
  getReminderLabel,
  getStartOfDay,
  getEndOfDay,
};
