export const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

const TOKEN_KEY = 'suzaini_auth_token';

export function getAuthToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setAuthToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(path, options = {}) {
  const token = getAuthToken();
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    body: isFormData
      ? options.body
      : options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
  });

  if (!response.ok) {
    let payload = {};
    try {
      payload = await response.json();
    } catch {
      payload = { error: response.statusText || 'Request failed' };
    }
    const err = new Error(payload.error || 'Request failed');
    err.status = response.status;
    err.code = payload.code;
    if (response.status === 401 && !path.startsWith('/api/auth/')) {
      setAuthToken('');
      window.dispatchEvent(new CustomEvent('suzaini:unauthorized'));
    }
    throw err;
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json();
  }
  return response.text();
}

export const api = {
  // Health & Auth
  health: () => request('/api/health'),
  authStatus: () => request('/api/auth/status'),
  authSetup: (payload) => request('/api/auth/setup', { method: 'POST', body: payload }),
  authLogin: (payload) =>
    request('/api/auth/login', {
      method: 'POST',
      body: typeof payload === 'string' ? { passcode: payload } : payload,
    }),
  authChangeCredentials: (payload) =>
    request('/api/auth/credentials', { method: 'PUT', body: payload }),
  authEnable: (passcode) => request('/api/auth/enable', { method: 'POST', body: { passcode } }),
  authDisable: (passcode) => request('/api/auth/disable', { method: 'POST', body: { passcode } }),

  // Dashboard & Counts
  getDashboard: () => request('/api/tasks/dashboard'),
  getTaskCounts: () => request('/api/tasks/counts'),

  // Tasks
  getTasks: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    return request(`/api/tasks?${qs.toString()}`);
  },
  getCalendarTasks: (start, end) =>
    request(`/api/tasks/calendar?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`),
  getTask: (id) => request(`/api/tasks/${id}`),
  createTask: (data) => request('/api/tasks', { method: 'POST', body: data }),
  updateTask: (id, data) => request(`/api/tasks/${id}`, { method: 'PUT', body: data }),
  updateTaskStatus: (id, status) =>
    request(`/api/tasks/${id}/status`, { method: 'PATCH', body: { status } }),
  rescheduleTask: (id, payload) =>
    request(`/api/tasks/${id}/reschedule`, { method: 'PATCH', body: payload }),
  deleteTask: (id) => request(`/api/tasks/${id}`, { method: 'DELETE' }),
  uploadAttachments: (id, files) => {
    const formData = new FormData();
    Array.from(files).forEach((f) => formData.append('files', f));
    return request(`/api/tasks/${id}/attachments`, { method: 'POST', body: formData });
  },
  deleteAttachment: (taskId, attachmentId) =>
    request(`/api/tasks/${taskId}/attachments/${attachmentId}`, { method: 'DELETE' }),

  // Categories
  getCategories: () => request('/api/categories'),
  createCategory: (data) => request('/api/categories', { method: 'POST', body: data }),
  updateCategory: (id, data) => request(`/api/categories/${id}`, { method: 'PUT', body: data }),
  deleteCategory: (id) => request(`/api/categories/${id}`, { method: 'DELETE' }),

  // Notifications
  getNotifications: (filter = 'all', limit = 50) =>
    request(`/api/notifications?filter=${encodeURIComponent(filter)}&limit=${limit}`),
  markNotificationRead: (id) => request(`/api/notifications/${id}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () => request('/api/notifications/read-all', { method: 'PATCH' }),
  deleteNotification: (id) => request(`/api/notifications/${id}`, { method: 'DELETE' }),
  clearAllNotifications: () => request('/api/notifications/clear-all', { method: 'DELETE' }),
  getVapidPublicKey: () => request('/api/notifications/vapid-public-key'),
  subscribePush: (subscription) =>
    request('/api/notifications/push-subscribe', { method: 'POST', body: { subscription } }),
  unsubscribePush: (endpoint) =>
    request('/api/notifications/push-unsubscribe', { method: 'POST', body: { endpoint } }),
  sendTestNotification: () => request('/api/notifications/test', { method: 'POST' }),
  getReminderLogs: () => request('/api/notifications/reminder-logs'),

  // Analytics
  getAnalytics: () => request('/api/analytics'),

  // Settings
  getSettings: () => request('/api/settings'),
  updateSettings: (data) => request('/api/settings', { method: 'PUT', body: data }),

  // Backup & Export
  importBackup: (payload) => request('/api/backup/import', { method: 'POST', body: payload }),
  downloadExport: async (endpoint, fallbackFilename) => {
    const token = getAuthToken();
    const res = await fetch(`${API_BASE}${endpoint}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Export failed');
    const blob = await res.blob();
    const disposition = res.headers.get('content-disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/);
    const filename = match ? match[1] : fallbackFilename;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
