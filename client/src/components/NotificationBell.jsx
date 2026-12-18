import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, CheckCheck, ExternalLink, Trash2, Clock, AlertCircle, CheckCircle2, Volume2, VolumeX } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { formatDateTime } from '../utils/formatters';

function getNotificationIcon(type) {
  switch (type) {
    case 'task_overdue':
    case 'deadline_approaching':
      return <AlertCircle size={15} color="#FCA5A5" />;
    case 'reminder_due':
    case 'upcoming_deadline':
      return <Clock size={15} color="#A18BEE" />;
    case 'task_completed':
      return <CheckCircle2 size={15} color="#6EE7B7" />;
    default:
      return <Bell size={15} color="#8499EB" />;
  }
}

export default function NotificationBell() {
  const { notifications, unreadCount, refreshNotifications, settings, toggleNotificationSound } = useApp();
  const soundEnabled = settings?.notifications?.soundEnabled !== false;
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const onDocClick = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleMarkRead = async (id, e) => {
    e?.stopPropagation();
    await api.markNotificationRead(id);
    await refreshNotifications();
  };

  const handleMarkAllRead = async () => {
    await api.markAllNotificationsRead();
    await refreshNotifications();
  };

  const handleDelete = async (id, e) => {
    e?.stopPropagation();
    await api.deleteNotification(id);
    await refreshNotifications();
  };

  const handleClearAll = async () => {
    await api.clearAllNotifications();
    await refreshNotifications();
  };

  const handleOpenTask = async (notif) => {
    if (!notif.isRead) {
      await api.markNotificationRead(notif._id).catch(() => {});
      refreshNotifications();
    }
    setOpen(false);
    if (notif.taskId) {
      navigate(`/tasks/${notif.taskId}`);
    } else {
      navigate('/notifications');
    }
  };

  return (
    <div className="notif-wrapper" ref={wrapperRef}>
      <button
        type="button"
        className="icon-btn"
        aria-label="Notifications"
        onClick={() => setOpen((o) => !o)}
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="notif-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
        )}
      </button>

      {open && (
        <div className="notif-dropdown">
          <div className="notif-dropdown-header">
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>Notifications</div>
              <div style={{ fontSize: 11.5, color: 'var(--silver-grey)' }}>
                {unreadCount} unread
              </div>
            </div>
            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={toggleNotificationSound}
                title={soundEnabled ? 'Mute notification sound' : 'Enable notification sound'}
                style={{ color: soundEnabled ? '#8499EB' : 'var(--muted-text)' }}
              >
                {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleMarkAllRead}
                  title="Mark all as read"
                >
                  <CheckCheck size={14} /> Read all
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleClearAll}
                  style={{ color: '#FCA5A5' }}
                  title="Clear all"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="notif-dropdown-list">
            {notifications.length === 0 ? (
              <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--muted-text)', fontSize: 13 }}>
                All clear — no notifications yet.
              </div>
            ) : (
              notifications.slice(0, 15).map((notif) => (
                <div
                  key={notif._id}
                  className={`notif-item ${notif.isRead ? '' : 'unread'}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => handleOpenTask(notif)}
                >
                  <div style={{ marginTop: 2, flexShrink: 0 }}>{getNotificationIcon(notif.type)}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--white)' }}>
                        {notif.title}
                      </span>
                      {!notif.isRead && (
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            background: 'var(--periwinkle)',
                            flexShrink: 0,
                          }}
                        />
                      )}
                    </div>
                    <p style={{ fontSize: 12.5, color: 'var(--silver-grey)', marginTop: 2 }}>
                      {notif.message}
                    </p>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginTop: 6,
                        gap: 8,
                      }}
                    >
                      <span style={{ fontSize: 11, color: 'var(--muted-text)' }}>
                        {formatDateTime(notif.createdAt, settings.dateFormat, settings.timeFormat)}
                      </span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {notif.taskId && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ height: 24, padding: '0 6px', fontSize: 11 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenTask(notif);
                            }}
                          >
                            <ExternalLink size={12} /> Open
                          </button>
                        )}
                        {!notif.isRead && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ height: 24, padding: '0 6px' }}
                            onClick={(e) => handleMarkRead(notif._id, e)}
                            title="Mark as read"
                          >
                            <Check size={12} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ height: 24, padding: '0 6px', color: '#FCA5A5' }}
                          onClick={(e) => handleDelete(notif._id, e)}
                          title="Delete notification"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div
            style={{
              padding: '10px 14px',
              borderTop: '1px solid var(--border-subtle)',
              textAlign: 'center',
              background: 'rgba(16, 28, 56, 0.5)',
            }}
          >
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ width: '100%', color: 'var(--periwinkle)' }}
              onClick={() => {
                setOpen(false);
                navigate('/notifications');
              }}
            >
              View All Notification History
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
