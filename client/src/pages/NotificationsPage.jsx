import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Check,
  CheckCheck,
  Trash2,
  ExternalLink,
  AlertCircle,
  Clock,
  CheckCircle2,
  Send,
  ShieldCheck,
  Volume2,
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { playNotificationSound } from '../services/sound';
import {
  getBrowserNotificationPermission,
  requestBrowserAndPushPermission,
} from '../services/push';
import { formatDateTime } from '../utils/formatters';

function getTypeMeta(type) {
  switch (type) {
    case 'task_overdue':
      return { label: 'Overdue', color: '#FCA5A5', icon: AlertCircle };
    case 'deadline_approaching':
    case 'upcoming_deadline':
      return { label: 'Deadline', color: '#A18BEE', icon: Clock };
    case 'reminder_due':
      return { label: 'Reminder', color: '#38BDF8', icon: Bell };
    case 'task_completed':
      return { label: 'Completed', color: '#6EE7B7', icon: CheckCircle2 };
    default:
      return { label: 'Task Update', color: '#8499EB', icon: Bell };
  }
}

export default function NotificationsPage() {
  const { settings, refreshNotifications, pushToast, dataVersion } = useApp();
  const navigate = useNavigate();

  const [filter, setFilter] = useState('all');
  const [items, setItems] = useState([]);
  const [reminderLogs, setReminderLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [permission, setPermission] = useState(getBrowserNotificationPermission());

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [notifRes, logsRes] = await Promise.all([
        api.getNotifications(filter, 100),
        api.getReminderLogs(),
      ]);
      setItems(notifRes.notifications || []);
      setReminderLogs(logsRes.logs || []);
    } catch (err) {
      pushToast({ title: 'Error', message: err.message });
    } finally {
      setLoading(false);
    }
  }, [filter, pushToast]);

  useEffect(() => {
    loadData();
  }, [loadData, dataVersion]);

  const handleMarkRead = async (id) => {
    await api.markNotificationRead(id);
    await Promise.all([loadData(), refreshNotifications()]);
  };

  const handleMarkAllRead = async () => {
    await api.markAllNotificationsRead();
    await Promise.all([loadData(), refreshNotifications()]);
  };

  const handleDelete = async (id) => {
    await api.deleteNotification(id);
    await Promise.all([loadData(), refreshNotifications()]);
  };

  const handleClearAll = async () => {
    await api.clearAllNotifications();
    await Promise.all([loadData(), refreshNotifications()]);
  };

  const handleEnableBrowserPush = async () => {
    const res = await requestBrowserAndPushPermission();
    setPermission(res.permission);
    pushToast({
      title: res.permission === 'granted' ? 'Notifications Enabled' : 'Permission Status',
      message:
        res.permission === 'granted'
          ? res.pushSubscribed
            ? 'Browser & background Web Push notifications are active.'
            : 'Browser notifications enabled for this device.'
          : `Browser notification permission is "${res.permission}".`,
    });
  };

  const handleSendTest = async () => {
    await api.sendTestNotification();
    await Promise.all([loadData(), refreshNotifications()]);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Notifications</h1>
          <p className="page-subtitle">Real-time Socket.IO alerts, scheduled reminders, and persistent MongoDB history</p>
        </div>

        <div className="page-actions">
          {permission !== 'granted' && permission !== 'unsupported' && (
            <button type="button" className="btn btn-secondary" onClick={handleEnableBrowserPush}>
              <ShieldCheck size={15} /> Enable Browser Push
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => playNotificationSound('reminder_due')}
          >
            <Volume2 size={14} /> Test Sound
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleSendTest}>
            <Send size={14} /> Send Test Alert
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleMarkAllRead}>
            <CheckCheck size={15} /> Mark All Read
          </button>
          <button type="button" className="btn btn-danger" onClick={handleClearAll} disabled={items.length === 0}>
            <Trash2 size={14} /> Clear All
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div style={{ marginBottom: 16 }}>
        <div className="tab-group">
          {[
            { id: 'all', label: 'All' },
            { id: 'unread', label: 'Unread' },
            { id: 'reminders', label: 'Reminders' },
            { id: 'deadlines', label: 'Deadlines & Overdue' },
            { id: 'tasks', label: 'Task Activity' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`tab-btn ${filter === tab.id ? 'active' : ''}`}
              onClick={() => setFilter(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="dashboard-grid">
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Notification Feed ({items.length})</h2>
          </div>

          {loading ? (
            <div style={{ display: 'grid', placeItems: 'center', minHeight: 200 }}>
              <div className="spinner" />
            </div>
          ) : items.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <Bell size={22} />
              </div>
              <div style={{ fontWeight: 600, color: 'var(--white)' }}>No notifications in this view</div>
              <p style={{ fontSize: 13 }}>
                Alerts appear instantly whenever tasks are created, completed, reminded, or approaching due dates.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {items.map((notif) => {
                const meta = getTypeMeta(notif.type);
                const Icon = meta.icon;
                return (
                  <div
                    key={notif._id}
                    className="notif-feed-card"
                    style={{
                      padding: '13px 14px',
                      borderRadius: 12,
                      background: notif.isRead ? 'rgba(20, 28, 48, 0.6)' : 'rgba(25, 70, 157, 0.25)',
                      border: `1px solid ${notif.isRead ? 'var(--border-subtle)' : 'var(--border-strong)'}`,
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', gap: 11, flex: '1 1 220px', minWidth: 0 }}>
                      <div style={{ marginTop: 2, flexShrink: 0 }}>
                        <Icon size={17} color={meta.color} />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 600, fontSize: 14 }}>{notif.title}</span>
                          <span className="badge badge-category" style={{ fontSize: 11 }}>{meta.label}</span>
                          {!notif.isRead && (
                            <span className="badge badge-status-InProgress" style={{ fontSize: 10.5 }}>Unread</span>
                          )}
                        </div>
                        <p style={{ fontSize: 13, color: 'var(--silver-grey)', marginTop: 4 }}>{notif.message}</p>
                        <div style={{ fontSize: 11.5, color: 'var(--muted-text)', marginTop: 5 }}>
                          {formatDateTime(notif.createdAt, settings.dateFormat, settings.timeFormat)}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      {notif.taskId && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => navigate(`/tasks/${notif.taskId}`)}
                        >
                          <ExternalLink size={13} /> Open
                        </button>
                      )}
                      {!notif.isRead && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleMarkRead(notif._id)}
                          title="Mark as read"
                        >
                          <Check size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: '#FCA5A5' }}
                        onClick={() => handleDelete(notif._id)}
                        title="Delete"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Backend Reminder Execution History */}
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Clock size={16} color="#A18BEE" /> Reminder Execution Logs
              </h2>
              <p className="card-subtitle">Deduplicated backend scheduler delivery history</p>
            </div>
          </div>

          {reminderLogs.length === 0 ? (
            <p style={{ color: 'var(--muted-text)', fontSize: 13 }}>
              No scheduled task reminders have executed yet. Add a reminder to a task and the backend scheduler will deliver it automatically.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {reminderLogs.map((log) => (
                <div
                  key={log._id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'rgba(20, 28, 48, 0.72)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      {log.taskId?.title || 'Task Reminder'}
                    </span>
                    <span className="badge badge-status-Completed">{log.deliveryStatus}</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted-text)', marginTop: 4 }}>
                    Executed {formatDateTime(log.executedAt, settings.dateFormat, settings.timeFormat)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
