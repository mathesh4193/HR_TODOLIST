import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';

dayjs.extend(relativeTime);

export function formatDate(dateVal, dateFormat = 'MMM D, YYYY') {
  if (!dateVal) return '—';
  const d = dayjs(dateVal);
  if (!d.isValid()) return '—';
  return d.format(dateFormat);
}

export function formatTime(timeStr, timeFormat = '12h') {
  if (!timeStr) return '';
  const match = String(timeStr).match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return timeStr;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (timeFormat === '24h') {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatDateTime(dateVal, dateFormat = 'MMM D, YYYY', timeFormat = '12h') {
  if (!dateVal) return '—';
  const d = dayjs(dateVal);
  if (!d.isValid()) return '—';
  const tFmt = timeFormat === '24h' ? 'HH:mm' : 'h:mm A';
  return d.format(`${dateFormat} · ${tFmt}`);
}

export function formatRelative(dateVal) {
  if (!dateVal) return '';
  const d = dayjs(dateVal);
  if (!d.isValid()) return '';
  return d.fromNow();
}

export function formatDuration(minutes) {
  const m = Number(minutes) || 0;
  if (m <= 0) return '—';
  if (m < 60) return `${m}m`;
  const hrs = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export function formatFileSize(bytes) {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

export function toDateInputValue(dateVal) {
  if (!dateVal) return '';
  const d = dayjs(dateVal);
  return d.isValid() ? d.format('YYYY-MM-DD') : '';
}

export function statusClassName(status) {
  return `badge-status-${String(status || 'Pending').replace(/\s+/g, '')}`;
}
