import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ListTodo,
  Clock,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  CalendarDays,
  Plus,
  ArrowRight,
  Activity,
  CalendarClock,
  Check,
  Bell,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { formatDate, formatRelative, statusClassName } from '../utils/formatters';

const chartTooltipStyle = {
  backgroundColor: '#141C30',
  border: '1px solid rgba(132, 153, 235, 0.35)',
  borderRadius: 10,
  color: '#FFFFFF',
  fontSize: 12.5,
};

export default function DashboardPage() {
  const { openTaskModal, dataVersion, settings, refreshCounts, bumpDataVersion, pushToast } = useApp();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [chartTab, setChartTab] = useState('daily');
  const [deadlineTab, setDeadlineTab] = useState('today');
  const navigate = useNavigate();

  const loadDashboard = useCallback(async () => {
    try {
      setError('');
      const data = await api.getDashboard();
      setDashboard(data);
    } catch (err) {
      setError(err.message || 'Unable to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, dataVersion]);

  const handleToggleComplete = async (task) => {
    try {
      const nextStatus = task.status === 'Completed' ? 'Pending' : 'Completed';
      await api.updateTaskStatus(task._id, nextStatus);
      await refreshCounts();
      bumpDataVersion();
      pushToast({
        title: nextStatus === 'Completed' ? 'Task Completed' : 'Task Reopened',
        message: `"${task.title}" marked as ${nextStatus}.`,
      });
    } catch (err) {
      pushToast({ title: 'Update Failed', message: err.message });
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', minHeight: 320 }}>
        <div className="spinner" />
      </div>
    );
  }

  if (error || !dashboard) {
    return (
      <div className="card">
        <h3>Unable to load dashboard</h3>
        <p style={{ color: 'var(--silver-grey)', marginTop: 8 }}>{error}</p>
        <button type="button" className="btn btn-primary" style={{ marginTop: 14 }} onClick={loadDashboard}>
          Retry
        </button>
      </div>
    );
  }

  const { kpis, todaysWork, upcomingDeadlines, recentActivities, productivity } = dashboard;

  const kpiCards = [
    {
      label: 'Total Tasks',
      value: kpis.totalTasks,
      desc: 'All personal work items',
      icon: ListTodo,
      color: '#8499EB',
      bg: 'rgba(132, 153, 235, 0.16)',
      to: '/tasks/all',
    },
    {
      label: 'Pending Tasks',
      value: kpis.pendingTasks,
      desc: 'Queued to start',
      icon: Clock,
      color: '#A18BEE',
      bg: 'rgba(161, 139, 238, 0.16)',
      to: '/tasks/pending',
    },
    {
      label: 'In Progress',
      value: kpis.inProgressTasks,
      desc: 'Currently underway',
      icon: Loader2,
      color: '#38BDF8',
      bg: 'rgba(56, 189, 248, 0.16)',
      to: '/tasks/in-progress',
    },
    {
      label: 'Completed Tasks',
      value: kpis.completedTasks,
      desc: 'Finished deliverables',
      icon: CheckCircle2,
      color: '#34D399',
      bg: 'rgba(52, 211, 153, 0.16)',
      to: '/tasks/completed',
    },
    {
      label: 'Overdue Tasks',
      value: kpis.overdueTasks,
      desc: 'Past due & unfinished',
      icon: AlertTriangle,
      color: '#F87171',
      bg: 'rgba(248, 113, 113, 0.16)',
      to: '/tasks/overdue',
    },
    {
      label: "Today's Tasks",
      value: kpis.todaysTasks,
      desc: 'Scheduled for today',
      icon: CalendarDays,
      color: '#7775E7',
      bg: 'rgba(119, 117, 231, 0.2)',
      to: '/tasks/today',
    },
  ];

  const activeProductivityData =
    chartTab === 'daily'
      ? productivity.daily
      : chartTab === 'weekly'
        ? productivity.weekly
        : productivity.monthly;

  const activeDeadlines =
    deadlineTab === 'today'
      ? upcomingDeadlines.today
      : deadlineTab === 'tomorrow'
        ? upcomingDeadlines.tomorrow
        : upcomingDeadlines.nextSevenDays;

  return (
    <div>
      {/* Executive Personal Hero & Quick Actions */}
      <div className="hero-strip">
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>
            {settings.profile?.name || 'Personal Workspace'}
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.82)', fontSize: 13.5, marginTop: 4 }}>
            {kpis.todaysTasks} task{kpis.todaysTasks === 1 ? '' : 's'} scheduled today · {kpis.inProgressTasks} active ·{' '}
            {kpis.overdueTasks > 0 ? `${kpis.overdueTasks} overdue requiring attention` : 'No overdue items'}
          </p>
        </div>

        <div className="page-actions">
          <button type="button" className="btn btn-primary" style={{ background: 'rgba(255,255,255,0.16)', borderColor: 'rgba(255,255,255,0.3)' }} onClick={() => openTaskModal(null)}>
            <Plus size={16} /> Create New Task
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/tasks/pending')}>
            View Pending
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/tasks/completed')}>
            View Completed
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/calendar')}>
            <CalendarDays size={15} /> Open Calendar
          </button>
        </div>
      </div>

      {/* 6 Dynamic KPI Cards */}
      <section className="kpi-grid" aria-label="Key Productivity Metrics">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="kpi-card"
              onClick={() => navigate(card.to)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && navigate(card.to)}
            >
              <div className="kpi-top">
                <div className="kpi-icon" style={{ background: card.bg, color: card.color }}>
                  <Icon size={18} />
                </div>
                <ArrowRight size={14} color="#8D9BB5" />
              </div>
              <div className="kpi-value">{card.value}</div>
              <div>
                <div className="kpi-label">{card.label}</div>
                <div className="kpi-desc">{card.desc}</div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Main Dashboard Columns */}
      <div className="dashboard-grid">
        {/* Left Column */}
        <div className="dashboard-stack">
          {/* A. Today's Work */}
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  <CalendarDays size={17} color="#8499EB" />
                  Today's Work
                </h2>
                <p className="card-subtitle">Today's priorities, statuses, and scheduled dates</p>
              </div>
              <Link to="/tasks/today" className="btn btn-ghost btn-sm" style={{ color: 'var(--periwinkle)' }}>
                View all <ArrowRight size={14} />
              </Link>
            </div>

            {todaysWork.length === 0 ? (
              <div className="empty-state" style={{ padding: '26px 16px' }}>
                <div className="empty-icon">
                  <CalendarDays size={22} />
                </div>
                <div style={{ fontWeight: 600, color: 'var(--white)' }}>No tasks scheduled for today</div>
                <p style={{ fontSize: 13 }}>Add a task for today to organize your schedule.</p>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ marginTop: 4 }}
                  onClick={() => openTaskModal(null, { dueDate: new Date().toISOString().slice(0, 10) })}
                >
                  <Plus size={14} /> Schedule Today's Task
                </button>
              </div>
            ) : (
              <div className="task-list">
                {todaysWork.map((task) => (
                  <div
                    key={task._id}
                    className={`task-row ${task.isOverdue ? 'overdue' : ''} ${task.status === 'Completed' ? 'completed' : ''}`}
                    style={{ padding: '12px 14px' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: 1, minWidth: 0 }}>
                      <button
                        type="button"
                        className={`task-check-btn ${task.status === 'Completed' ? 'checked' : ''}`}
                        onClick={() => handleToggleComplete(task)}
                        aria-label={task.status === 'Completed' ? 'Reopen task' : 'Complete task'}
                      >
                        {task.status === 'Completed' && <Check size={14} strokeWidth={3} />}
                      </button>

                      <div className="task-main">
                        <Link
                          to={`/tasks/${task._id}`}
                          className={`task-title-link ${task.status === 'Completed' ? 'completed' : ''}`}
                        >
                          {task.title}
                        </Link>
                        <div className="task-meta">
                          <span className={`badge badge-priority-${task.priority}`}>{task.priority}</span>
                          <span className={`badge ${statusClassName(task.status)}`}>{task.status}</span>
                          {task.isOverdue && <span className="badge badge-overdue">Overdue</span>}
                          <span className="badge badge-category">{task.category}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* D. Productivity Overview */}
          <section className="card">
            <div className="card-header" style={{ flexWrap: 'wrap' }}>
              <div>
                <h2 className="card-title">
                  <Activity size={17} color="#8499EB" />
                  Productivity Overview
                </h2>
                <p className="card-subtitle">Created vs completed tasks calculated from MongoDB</p>
              </div>

              <div className="tab-group">
                <button
                  type="button"
                  className={`tab-btn ${chartTab === 'daily' ? 'active' : ''}`}
                  onClick={() => setChartTab('daily')}
                >
                  Daily
                </button>
                <button
                  type="button"
                  className={`tab-btn ${chartTab === 'weekly' ? 'active' : ''}`}
                  onClick={() => setChartTab('weekly')}
                >
                  Weekly
                </button>
                <button
                  type="button"
                  className={`tab-btn ${chartTab === 'monthly' ? 'active' : ''}`}
                  onClick={() => setChartTab('monthly')}
                >
                  Monthly
                </button>
              </div>
            </div>

            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <AreaChart data={activeProductivityData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gradCompleted" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.42} />
                      <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="gradCreated" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8499EB" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#8499EB" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(132, 153, 235, 0.12)" />
                  <XAxis dataKey="label" stroke="#8D9BB5" fontSize={12} tickLine={false} />
                  <YAxis stroke="#8D9BB5" fontSize={12} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={chartTooltipStyle} />
                  <Area
                    type="monotone"
                    dataKey="created"
                    name="Created"
                    stroke="#8499EB"
                    strokeWidth={2}
                    fill="url(#gradCreated)"
                  />
                  <Area
                    type="monotone"
                    dataKey="completed"
                    name="Completed"
                    stroke="#38BDF8"
                    strokeWidth={2.5}
                    fill="url(#gradCompleted)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--silver-grey)', marginBottom: 10 }}>
                Status Breakdown (Pending vs Active vs Completed)
              </div>
              <div style={{ width: '100%', height: 155 }}>
                <ResponsiveContainer>
                  <BarChart data={productivity.comparison} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(132, 153, 235, 0.1)" />
                    <XAxis dataKey="name" stroke="#8D9BB5" fontSize={11.5} tickLine={false} />
                    <YAxis stroke="#8D9BB5" fontSize={11.5} tickLine={false} allowDecimals={false} />
                    <Tooltip contentStyle={chartTooltipStyle} />
                    <Bar dataKey="value" name="Tasks" radius={[6, 6, 0, 0]}>
                      {productivity.comparison.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column */}
        <div className="dashboard-stack">
          {/* B. Upcoming Deadlines */}
          <section className="card">
            <div className="card-header" style={{ flexWrap: 'wrap' }}>
              <div>
                <h2 className="card-title">
                  <CalendarClock size={17} color="#A18BEE" />
                  Upcoming Deadlines
                </h2>
                <p className="card-subtitle">Stay ahead of near-term milestones</p>
              </div>
              <div className="tab-group">
                <button
                  type="button"
                  className={`tab-btn ${deadlineTab === 'today' ? 'active' : ''}`}
                  onClick={() => setDeadlineTab('today')}
                >
                  Today ({upcomingDeadlines.today.length})
                </button>
                <button
                  type="button"
                  className={`tab-btn ${deadlineTab === 'tomorrow' ? 'active' : ''}`}
                  onClick={() => setDeadlineTab('tomorrow')}
                >
                  Tomorrow ({upcomingDeadlines.tomorrow.length})
                </button>
                <button
                  type="button"
                  className={`tab-btn ${deadlineTab === '7days' ? 'active' : ''}`}
                  onClick={() => setDeadlineTab('7days')}
                >
                  7 Days ({upcomingDeadlines.nextSevenDays.length})
                </button>
              </div>
            </div>

            {activeDeadlines.length === 0 ? (
              <div style={{ padding: '22px 12px', textAlign: 'center', color: 'var(--muted-text)', fontSize: 13 }}>
                No upcoming deadlines in this window.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {activeDeadlines.map((task) => (
                  <Link
                    key={task._id}
                    to={`/tasks/${task._id}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: 'rgba(20, 28, 48, 0.72)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: 13.5,
                          color: 'var(--white)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {task.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted-text)', marginTop: 2, display: 'flex', gap: 8 }}>
                        <span>{formatDate(task.dueDate, settings.dateFormat)}</span>
                        {task.reminders?.length > 0 && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#8499EB' }}>
                            <Bell size={11} /> {task.reminders.length}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className={`badge badge-priority-${task.priority}`}>{task.priority}</span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* C. Recent Activities */}
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  <Activity size={17} color="#8499EB" />
                  Recent Activities
                </h2>
                <p className="card-subtitle">Live audit trail of your task progress</p>
              </div>
            </div>

            {recentActivities.length === 0 ? (
              <div style={{ padding: '22px 12px', textAlign: 'center', color: 'var(--muted-text)', fontSize: 13 }}>
                Recent activity will appear here as you create and complete tasks.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {recentActivities.map((act) => (
                  <div
                    key={act._id}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 10,
                      paddingBottom: 10,
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        marginTop: 6,
                        flexShrink: 0,
                        background:
                          act.action === 'completed'
                            ? '#34D399'
                            : act.action === 'deadline_modified'
                              ? '#A18BEE'
                              : '#8499EB',
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, color: 'var(--white)', lineHeight: 1.4 }}>
                        {act.description}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--muted-text)', marginTop: 2 }}>
                        {formatRelative(act.createdAt)}
                        {act.taskId?._id && (
                          <>
                            {' · '}
                            <Link to={`/tasks/${act.taskId._id}`} style={{ color: 'var(--periwinkle)' }}>
                              Open task
                            </Link>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
