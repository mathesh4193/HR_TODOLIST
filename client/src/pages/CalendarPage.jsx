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

const WEEKDAYS_FULL = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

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
  const [selectedDate, setSelectedDate] = useState(dayjs().format('YYYY-MM-DD'));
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

  const handleJumpToday = () => {
    const now = dayjs();
    setCursor(now);
    setSelectedDate(now.format('YYYY-MM-DD'));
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

  const selectedDayTasks = useMemo(() => tasksByDate[selectedDate] || [], [tasksByDate, selectedDate]);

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
        : cursor.format('ddd, MMM D, YYYY');

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Calendar</h1>
          <p className="page-subtitle">
            Tap or click any date to view or schedule tasks · Drag tasks on desktop to reschedule
          </p>
        </div>

        <div className="page-actions calendar-top-actions">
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
            onClick={() => openTaskModal(null, { dueDate: selectedDate || cursor.format('YYYY-MM-DD') })}
          >
            <Plus size={16} /> Add Task
          </button>
        </div>
      </div>

      {/* Calendar Card */}
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="calendar-toolbar">
          <div className="calendar-nav-controls">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button type="button" className="icon-btn" onClick={() => handleNavigate(-1)} aria-label="Previous">
                <ChevronLeft size={18} />
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleJumpToday}>
                Today
              </button>
              <button type="button" className="icon-btn" onClick={() => handleNavigate(1)} aria-label="Next">
                <ChevronRight size={18} />
              </button>
            </div>
            <h2 className="calendar-period-title">{headerTitle}</h2>
          </div>

          <div className="calendar-legend">
            <span>
              <i style={{ background: '#F87171' }} /> Urgent
            </span>
            <span>
              <i style={{ background: '#A18BEE' }} /> High
            </span>
            <span>
              <i style={{ background: '#8499EB' }} /> Medium
            </span>
            <span>
              <i style={{ background: '#60A5FA' }} /> Low
            </span>
          </div>
        </div>

        {loading ? (
          <div style={{ display: 'grid', placeItems: 'center', minHeight: 240 }}>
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
                              <Bell size={12} /> {task.reminders.length}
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
        ) : viewMode === 'week' ? (
          /* Weekly View: 7-col grid on desktop, clean vertical 7-day agenda stack on mobile (zero horizontal overflow!) */
          <>
            <div className="calendar-desktop-grid">
              <div className="calendar-grid-month" style={{ marginBottom: 6 }}>
                {WEEKDAYS_FULL.map((day) => (
                  <div key={day} className="calendar-weekday">
                    {day}
                  </div>
                ))}
              </div>
              <div className="calendar-grid-month">
                {calendarDays.map((day) => {
                  const key = day.format('YYYY-MM-DD');
                  const isToday = day.isSame(dayjs(), 'day');
                  const dayTasks = tasksByDate[key] || [];
                  return (
                    <div
                      key={key}
                      className={`calendar-cell ${isToday ? 'today' : ''} ${dragOverDate === key ? 'drag-over' : ''}`}
                      style={{ minHeight: 200 }}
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
                      <div className="calendar-cell-top">
                        <span className={`calendar-day-num ${isToday ? 'today' : ''}`}>
                          {day.format('D MMM')}
                        </span>
                        {dayTasks.length > 0 && (
                          <span className="calendar-day-count">{dayTasks.length}</span>
                        )}
                      </div>
                      {dayTasks.map((task) => (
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
                        >
                          <GripVertical size={10} style={{ flexShrink: 0, opacity: 0.65 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', flex: 1 }}>
                            {task.title}
                          </span>
                          {task.reminders?.length > 0 && <Bell size={10} color="#8499EB" style={{ flexShrink: 0 }} />}
                          {task.isOverdue && <AlertTriangle size={10} color="#FCA5A5" style={{ flexShrink: 0 }} />}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Mobile Vertical Week Agenda (zero horizontal scroll) */}
            <div className="calendar-mobile-week">
              {calendarDays.map((day) => {
                const key = day.format('YYYY-MM-DD');
                const isToday = day.isSame(dayjs(), 'day');
                const dayTasks = tasksByDate[key] || [];
                return (
                  <div
                    key={key}
                    className={`mobile-week-day ${isToday ? 'today' : ''}`}
                  >
                    <div className="mobile-week-day-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className={`calendar-day-num ${isToday ? 'today' : ''}`}>
                          {day.format('ddd, MMM D')}
                        </span>
                        {isToday && <span className="badge badge-status-InProgress">Today</span>}
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ height: 28, padding: '0 8px', color: 'var(--periwinkle)' }}
                        onClick={() => openTaskModal(null, { dueDate: key })}
                      >
                        <Plus size={14} /> Add
                      </button>
                    </div>
                    {dayTasks.length === 0 ? (
                      <div style={{ fontSize: 12.5, color: 'var(--muted-text)' }}>No tasks scheduled</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {dayTasks.map((task) => (
                          <Link
                            key={task._id}
                            to={`/tasks/${task._id}`}
                            className="calendar-task-pill"
                            style={{
                              padding: '7px 10px',
                              fontSize: 12.5,
                              borderLeftColor: getPriorityAccent(task.priority),
                              opacity: task.status === 'Completed' ? 0.6 : 1,
                              textDecoration: task.status === 'Completed' ? 'line-through' : 'none',
                            }}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', flex: 1 }}>
                              {task.title}
                            </span>
                            <span className={`badge badge-priority-${task.priority}`} style={{ fontSize: 10 }}>
                              {task.priority}
                            </span>
                            {task.reminders?.length > 0 && <Bell size={11} color="#8499EB" style={{ flexShrink: 0 }} />}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          /* Monthly View: fits all 7 columns cleanly on BOTH desktop and mobile with ZERO horizontal scrolling */
          <div>
            <div className="calendar-grid-month" style={{ marginBottom: 6 }}>
              {WEEKDAYS_FULL.map((day, idx) => (
                <div key={day} className="calendar-weekday">
                  <span className="weekday-full">{day}</span>
                  <span className="weekday-short">{WEEKDAYS_SHORT[idx]}</span>
                </div>
              ))}
            </div>

            <div className="calendar-grid-month">
              {calendarDays.map((day) => {
                const key = day.format('YYYY-MM-DD');
                const isToday = day.isSame(dayjs(), 'day');
                const isSelected = selectedDate === key;
                const isOtherMonth = day.month() !== cursor.month();
                const dayTasks = tasksByDate[key] || [];

                return (
                  <div
                    key={key}
                    className={`calendar-cell ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''} ${isOtherMonth ? 'other-month' : ''} ${dragOverDate === key ? 'drag-over' : ''}`}
                    onClick={() => {
                      setSelectedDate(key);
                      // On desktop open modal directly; on mobile select date to show agenda panel below
                      if (window.innerWidth > 768) {
                        openTaskModal(null, { dueDate: key });
                      }
                    }}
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
                    <div className="calendar-cell-top">
                      <span className={`calendar-day-num ${isToday ? 'today' : ''}`}>
                        {day.date()}
                      </span>
                      {dayTasks.length > 0 && (
                        <span className="calendar-day-count">{dayTasks.length}</span>
                      )}
                    </div>

                    {/* Desktop task pills */}
                    <div className="calendar-cell-pills">
                      {dayTasks.slice(0, 3).map((task) => (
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
                          title={`${task.title} (${task.priority} · ${task.status})`}
                        >
                          <GripVertical size={10} style={{ flexShrink: 0, opacity: 0.65 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', flex: 1 }}>
                            {task.title}
                          </span>
                          {task.reminders?.length > 0 && <Bell size={10} color="#8499EB" style={{ flexShrink: 0 }} />}
                          {task.isOverdue && <AlertTriangle size={10} color="#FCA5A5" style={{ flexShrink: 0 }} />}
                        </div>
                      ))}

                      {dayTasks.length > 3 && (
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
                          +{dayTasks.length - 3} more
                        </button>
                      )}
                    </div>

                    {/* Mobile compact priority dots */}
                    {dayTasks.length > 0 && (
                      <div className="calendar-mobile-dots">
                        {dayTasks.slice(0, 4).map((t) => (
                          <span
                            key={t._id}
                            className="calendar-dot"
                            style={{ background: getPriorityAccent(t.priority) }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Mobile Selected Day Agenda Panel (shown cleanly under the 7-column month grid) */}
            <div className="calendar-mobile-agenda">
              <div className="mobile-week-day-header" style={{ marginBottom: 10 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14.5 }}>
                    {dayjs(selectedDate).format('dddd, MMM D, YYYY')}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted-text)' }}>
                    {selectedDayTasks.length} task{selectedDayTasks.length === 1 ? '' : 's'} scheduled
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => openTaskModal(null, { dueDate: selectedDate })}
                >
                  <Plus size={14} /> Add Task
                </button>
              </div>

              {selectedDayTasks.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--muted-text)', padding: '6px 0' }}>
                  No tasks on this date. Tap "+ Add Task" to schedule one.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {selectedDayTasks.map((task) => (
                    <Link
                      key={task._id}
                      to={`/tasks/${task._id}`}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 10,
                        background: 'rgba(20, 28, 48, 0.82)',
                        border: '1px solid var(--border-subtle)',
                        borderLeft: `3px solid ${getPriorityAccent(task.priority)}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 13.5, wordBreak: 'break-word' }}>
                          {task.title}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--muted-text)', marginTop: 2 }}>
                          {task.category} · {task.status}
                        </div>
                      </div>
                      <span className={`badge badge-priority-${task.priority}`}>{task.priority}</span>
                    </Link>
                  ))}
                </div>
              )}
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
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))', gap: 10 }}>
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
                  <span style={{ fontWeight: 600, fontSize: 13.5, wordBreak: 'break-word' }}>{task.title}</span>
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
