import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Bell,
  Calendar as CalendarIcon,
  AlertTriangle,
  GripVertical,
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { formatDate, statusClassName } from '../utils/formatters';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getPriorityAccent(priority) {
  switch (priority) {
    case 'Urgent':
      return '#F87171';
    case 'High':
      return '#A18BEE';
    case 'Low':
      return '#60A5FA';
    default:
      return '#8499EB';
  }
}

export default function CalendarPage() {
  const { openTaskModal, dataVersion, settings, refreshCounts, bumpDataVersion, pushToast } = useApp();
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState('month'); // 'month' | 'week' | 'day'
  const [cursor, setCursor] = useState(dayjs());
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dragTaskId, setDragTaskId] = useState(null);
  const [dragOverDate, setDragOverDate] = useState('');

  const dateRange = useMemo(() => {
    if (viewMode === 'month') {
      const start = cursor.startOf('month').startOf('week');
      const end = cursor.endOf('month').endOf('week');
      return { start, end };
    }
    if (viewMode === 'week') {
      const start = cursor.startOf('week');
      const end = cursor.endOf('week');
      return { start, end };
    }
    return { start: cursor.startOf('day'), end: cursor.endOf('day') };
  }, [cursor, viewMode]);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getCalendarTasks(
        dateRange.start.toISOString(),
        dateRange.end.toISOString()
      );
      setTasks(res.tasks || []);
    } catch (err) {
      pushToast({ title: 'Calendar Load Error', message: err.message });
    } finally {
      setLoading(false);
    }
  }, [dateRange, pushToast]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks, dataVersion]);

  const tasksByDate = useMemo(() => {
    const map = {};
    for (const task of tasks) {
      const anchor = task.dueDate || task.startDate;
      if (!anchor) continue;
      const key = dayjs(anchor).format('YYYY-MM-DD');
      if (!map[key]) map[key] = [];
      map[key].push(task);
    }
    return map;
  }, [tasks]);

  const calendarDays = useMemo(() => {
    const days = [];
    let current = dateRange.start.startOf('day');
    const last = dateRange.end.startOf('day');
    while (current.isBefore(last) || current.isSame(last, 'day')) {
      days.push(current);
      current = current.add(1, 'day');
    }
    return days;
  }, [dateRange]);

  const handleNavigate = (dir) => {
    if (viewMode === 'month') setCursor((c) => c.add(dir, 'month'));
    else if (viewMode === 'week') setCursor((c) => c.add(dir, 'week'));
    else setCursor((c) => c.add(dir, 'day'));
  };

  const handleDropOnDate = async (dateKey) => {
    setDragOverDate('');
    if (!dragTaskId) return;
    const task = tasks.find((t) => t._id === dragTaskId);
    setDragTaskId(null);
    if (!task) return;

    try {
      await api.rescheduleTask(task._id, { dueDate: dateKey });
      await refreshCounts();
      bumpDataVersion();
      pushToast({
        title: 'Task Rescheduled',
        message: `"${task.title}" moved to ${dayjs(dateKey).format(settings.dateFormat || 'MMM D, YYYY')}.`,
      });
    } catch (err) {
      pushToast({ title: 'Reschedule Failed', message: err.message });
    }
  };

  const upcomingInRange = useMemo(
    () =>
      tasks
        .filter((t) => t.status !== 'Completed' && t.dueDate)
        .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
        .slice(0, 8),
    [tasks]
  );

  const headerTitle =
    viewMode === 'month'
      ? cursor.format('MMMM YYYY')
      : viewMode === 'week'
        ? `${dateRange.start.format('MMM D')} – ${dateRange.end.format('MMM D, YYYY')}`
        : cursor.format('dddd, MMMM D, YYYY');

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Calendar</h1>
          <p className="page-subtitle">
            Click any date to schedule a task · Drag and drop tasks onto dates to reschedule
          </p>
        </div>

        <div className="page-actions">
          <div className="tab-group">
            <button
              type="button"
              className={`tab-btn ${viewMode === 'month' ? 'active' : ''}`}
              onClick={() => setViewMode('month')}
            >
              Monthly
            </button>
            <button
              type="button"
              className={`tab-btn ${viewMode === 'week' ? 'active' : ''}`}
              onClick={() => setViewMode('week')}
            >
              Weekly
            </button>
            <button
              type="button"
              className={`tab-btn ${viewMode === 'day' ? 'active' : ''}`}
              onClick={() => setViewMode('day')}
            >
              Daily
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openTaskModal(null, { dueDate: cursor.format('YYYY-MM-DD') })}
          >
            <Plus size={16} /> Add Task
          </button>
        </div>
      </div>

      {/* Calendar Navigation Bar */}
      <div className="card" style={{ marginBottom: 18 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button type="button" className="icon-btn" onClick={() => handleNavigate(-1)} aria-label="Previous">
              <ChevronLeft size={18} />
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCursor(dayjs())}>
              Today
            </button>
            <button type="button" className="icon-btn" onClick={() => handleNavigate(1)} aria-label="Next">
              <ChevronRight size={18} />
            </button>
            <h2 style={{ fontSize: 18, marginLeft: 6 }}>{headerTitle}</h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 12, color: 'var(--silver-grey)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 9, height: 9, borderRadius: 2, background: '#F87171' }} /> Urgent
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 9, height: 9, borderRadius: 2, background: '#A18BEE' }} /> High
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 9, height: 9, borderRadius: 2, background: '#8499EB' }} /> Medium
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 9, height: 9, borderRadius: 2, background: '#60A5FA' }} /> Low
            </span>
          </div>
        </div>

        {loading ? (
          <div style={{ display: 'grid', placeItems: 'center', minHeight: 280 }}>
            <div className="spinner" />
          </div>
        ) : viewMode === 'day' ? (
          /* Daily View */
          <div>
            {(() => {
              const key = cursor.format('YYYY-MM-DD');
              const dayTasks = tasksByDate[key] || [];
              if (dayTasks.length === 0) {
                return (
                  <div className="empty-state">
                    <div className="empty-icon">
                      <CalendarIcon size={22} />
                    </div>
                    <div style={{ fontWeight: 600, color: 'var(--white)' }}>
                      No tasks scheduled for {cursor.format('MMMM D, YYYY')}
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => openTaskModal(null, { dueDate: key })}
                    >
                      <Plus size={14} /> Create Task for This Day
                    </button>
                  </div>
                );
              }
              return (
                <div className="task-list">
                  {dayTasks.map((task) => (
                    <div key={task._id} className={`task-row ${task.isOverdue ? 'overdue' : ''}`}>
                      <div className="task-main">
                        <Link to={`/tasks/${task._id}`} className="task-title-link">
                          {task.title}
                        </Link>
                        {task.description && (
                          <p style={{ fontSize: 13, color: 'var(--silver-grey)' }}>{task.description}</p>
                        )}
                        <div className="task-meta">
                          <span className={`badge badge-priority-${task.priority}`}>{task.priority}</span>
                          <span className={`badge ${statusClassName(task.status)}`}>{task.status}</span>
                          <span className="badge badge-category">{task.category}</span>
                          {task.reminders?.length > 0 && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#8499EB' }}>
                              <Bell size={12} /> {task.reminders.length} reminder{task.reminders.length > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => navigate(`/tasks/${task._id}`)}
                      >
                        Details
                      </button>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        ) : (
          /* Monthly & Weekly Grid View */
          <div style={{ overflowX: 'auto' }}>
            <div style={{ minWidth: viewMode === 'week' ? 680 : 620 }}>
              <div className="calendar-grid-month" style={{ marginBottom: 6 }}>
                {WEEKDAYS.map((day) => (
                  <div key={day} className="calendar-weekday">
                    {day}
                  </div>
                ))}
              </div>

              <div className="calendar-grid-month">
                {calendarDays.map((day) => {
                  const key = day.format('YYYY-MM-DD');
                  const isToday = day.isSame(dayjs(), 'day');
                  const isOtherMonth = viewMode === 'month' && day.month() !== cursor.month();
                  const dayTasks = tasksByDate[key] || [];

                  return (
                    <div
                      key={key}
                      className={`calendar-cell ${isToday ? 'today' : ''} ${isOtherMonth ? 'other-month' : ''} ${dragOverDate === key ? 'drag-over' : ''}`}
                      style={{ minHeight: viewMode === 'week' ? 220 : 114 }}
                      onClick={() => openTaskModal(null, { dueDate: key })}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverDate !== key) setDragOverDate(key);
                      }}
                      onDragLeave={() => setDragOverDate('')}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDropOnDate(key);
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: 4,
                        }}
                      >
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 12,
                            fontWeight: isToday ? 800 : 600,
                            color: isToday ? 'var(--white)' : 'var(--silver-grey)',
                            padding: isToday ? '2px 7px' : 0,
                            borderRadius: 999,
                            background: isToday ? 'var(--bright-blue)' : 'transparent',
                          }}
                        >
                          {viewMode === 'week' ? day.format('D MMM') : day.date()}
                        </span>
                        {dayTasks.length > 0 && (
                          <span style={{ fontSize: 10.5, color: 'var(--muted-text)' }}>
                            {dayTasks.length}
                          </span>
                        )}
                      </div>

                      {dayTasks.slice(0, viewMode === 'week' ? 8 : 3).map((task) => (
                        <div
                          key={task._id}
                          className="calendar-task-pill"
                          draggable
                          onDragStart={(e) => {
                            e.stopPropagation();
                            setDragTaskId(task._id);
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/tasks/${task._id}`);
                          }}
                          style={{
                            borderLeftColor: getPriorityAccent(task.priority),
                            opacity: task.status === 'Completed' ? 0.58 : 1,
                            textDecoration: task.status === 'Completed' ? 'line-through' : 'none',
                          }}
                          title={`${task.title} (${task.priority} · ${task.status}) — Drag to reschedule`}
                        >
                          <GripVertical size={10} style={{ flexShrink: 0, opacity: 0.65 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', flex: 1 }}>
                            {task.title}
                          </span>
                          {task.reminders?.length > 0 && <Bell size={10} color="#8499EB" style={{ flexShrink: 0 }} />}
                          {task.isOverdue && <AlertTriangle size={10} color="#FCA5A5" style={{ flexShrink: 0 }} />}
                        </div>
                      ))}

                      {dayTasks.length > (viewMode === 'week' ? 8 : 3) && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ height: 22, padding: '0 4px', fontSize: 11, color: 'var(--periwinkle)', justifyContent: 'flex-start' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setCursor(day);
                            setViewMode('day');
                          }}
                        >
                          +{dayTasks.length - (viewMode === 'week' ? 8 : 3)} more
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Upcoming Deadlines in Active Period */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Deadlines in Current View</h2>
            <p className="card-subtitle">Active tasks sorted chronologically</p>
          </div>
        </div>
        {upcomingInRange.length === 0 ? (
          <p style={{ color: 'var(--muted-text)', fontSize: 13 }}>No open deadlines in this date range.</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
            {upcomingInRange.map((task) => (
              <Link
                key={task._id}
                to={`/tasks/${task._id}`}
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: 'rgba(20, 28, 48, 0.72)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontWeight: 600, fontSize: 13.5 }}>{task.title}</span>
                  <span className={`badge badge-priority-${task.priority}`}>{task.priority}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: task.isOverdue ? '#FCA5A5' : 'var(--muted-text)' }}>
                  <span>{formatDate(task.dueDate, settings.dateFormat)}</span>
                  {task.reminders?.length > 0 && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#8499EB' }}>
                      <Bell size={11} /> {task.reminders.length}
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
