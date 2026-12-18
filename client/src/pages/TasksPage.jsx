import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Filter,
  Check,
  Edit3,
  Trash2,
  Calendar,
  Clock,
  Bell,
  Paperclip,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  ListTodo,
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import ConfirmModal from '../components/ConfirmModal';
import { formatDate, formatDuration, statusClassName } from '../utils/formatters';

const VIEW_CONFIG = {
  all: { title: 'All Tasks', subtitle: 'Every task in your personal workspace with full search and filters' },
  my: { title: 'My Tasks', subtitle: 'Your active personal work queue across all categories' },
  today: { title: "Today's Tasks", subtitle: 'Tasks scheduled to start or due today' },
  upcoming: { title: 'Upcoming Tasks', subtitle: 'Future tasks and upcoming deadlines' },
  pending: { title: 'Pending Tasks', subtitle: 'Tasks created and waiting to be started' },
  'in-progress': { title: 'In Progress', subtitle: 'Active work currently underway' },
  completed: { title: 'Completed Tasks', subtitle: 'Finished work with recorded completion timestamps' },
  overdue: { title: 'Overdue Tasks', subtitle: 'Unfinished tasks whose due date has passed (preserving workflow state)' },
  'on-hold': { title: 'On Hold', subtitle: 'Tasks temporarily paused for later resumption' },
};

export default function TasksPage({ view = 'all' }) {
  const {
    categories,
    settings,
    openTaskModal,
    dataVersion,
    refreshCounts,
    bumpDataVersion,
    pushToast,
  } = useApp();

  const [searchParams, setSearchParams] = useSearchParams();
  const [tasks, setTasks] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  const [filters, setFilters] = useState({
    q: searchParams.get('q') || '',
    status: '',
    priority: '',
    category: '',
    startDateFrom: '',
    startDateTo: '',
    dueDateFrom: '',
    dueDateTo: '',
    completedFrom: '',
    completedTo: '',
    sort: 'newest',
    page: 1,
  });

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Sync URL ?q= param when navigating from top global search
  useEffect(() => {
    const urlQ = searchParams.get('q') || '';
    setFilters((prev) => ({
      ...prev,
      q: urlQ,
      status: '',
      page: 1,
    }));
  }, [view, searchParams]);

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getTasks({
        view,
        q: filters.q,
        status: filters.status,
        priority: filters.priority,
        category: filters.category,
        startDateFrom: filters.startDateFrom,
        startDateTo: filters.startDateTo,
        dueDateFrom: filters.dueDateFrom,
        dueDateTo: filters.dueDateTo,
        completedFrom: filters.completedFrom,
        completedTo: filters.completedTo,
        sort: filters.sort,
        page: filters.page,
        limit: 15,
      });
      setTasks(res.tasks || []);
      setPagination(res.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 });
    } catch (err) {
      setError(err.message || 'Failed to load tasks');
    } finally {
      setLoading(false);
    }
  }, [view, filters]);

  useEffect(() => {
    const timer = setTimeout(fetchTasks, 120);
    return () => clearTimeout(timer);
  }, [fetchTasks, dataVersion]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value, page: key === 'page' ? value : 1 }));
    if (key === 'q' && searchParams.has('q')) {
      setSearchParams(value ? { q: value } : {});
    }
  };

  const resetFilters = () => {
    setFilters({
      q: '',
      status: '',
      priority: '',
      category: '',
      startDateFrom: '',
      startDateTo: '',
      dueDateFrom: '',
      dueDateTo: '',
      completedFrom: '',
      completedTo: '',
      sort: 'newest',
      page: 1,
    });
    if (searchParams.has('q')) setSearchParams({});
  };

  const handleStatusChange = async (task, nextStatus) => {
    try {
      await api.updateTaskStatus(task._id, nextStatus);
      await refreshCounts();
      bumpDataVersion();
      pushToast({
        title: nextStatus === 'Completed' ? 'Task Completed' : 'Status Updated',
        message: `"${task.title}" moved to ${nextStatus}.`,
      });
    } catch (err) {
      pushToast({ title: 'Error', message: err.message });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteTask(deleteTarget._id);
      await refreshCounts();
      bumpDataVersion();
      pushToast({ title: 'Task Deleted', message: `"${deleteTarget.title}" permanently removed.` });
      setDeleteTarget(null);
    } catch (err) {
      pushToast({ title: 'Delete Failed', message: err.message });
    } finally {
      setDeleting(false);
    }
  };

  const meta = VIEW_CONFIG[view] || VIEW_CONFIG.all;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{meta.title}</h1>
          <p className="page-subtitle">
            {meta.subtitle} · <strong style={{ color: 'var(--white)' }}>{pagination.total}</strong> task
            {pagination.total === 1 ? '' : 's'}
          </p>
        </div>

        <div className="page-actions">
          <Link to="/tasks/new" className="btn btn-secondary">
            Full Task Form
          </Link>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              openTaskModal(
                null,
                view === 'today'
                  ? { dueDate: new Date().toISOString().slice(0, 10) }
                  : view === 'on-hold'
                    ? { status: 'On Hold' }
                    : view === 'in-progress'
                      ? { status: 'In Progress' }
                      : null
              )
            }
          >
            <Plus size={16} /> New Task
          </button>
        </div>
      </div>

      {/* Filter & Sort Toolbar */}
      <div className="filter-bar">
        <div className="filter-row">
          <div style={{ position: 'relative', flex: '1 1 240px' }}>
            <Search
              size={15}
              style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted-text)' }}
            />
            <input
              type="search"
              className="input"
              style={{ paddingLeft: 34 }}
              placeholder="Search title, description, category, notes..."
              value={filters.q}
              onChange={(e) => updateFilter('q', e.target.value)}
            />
          </div>

          <select
            className="select"
            style={{ flex: '0 1 150px' }}
            value={filters.priority}
            onChange={(e) => updateFilter('priority', e.target.value)}
            aria-label="Filter by priority"
          >
            <option value="">All Priorities</option>
            <option value="Urgent">Urgent</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          <select
            className="select"
            style={{ flex: '0 1 165px' }}
            value={filters.category}
            onChange={(e) => updateFilter('category', e.target.value)}
            aria-label="Filter by category"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          {(view === 'all' || view === 'my' || view === 'today' || view === 'upcoming') && (
            <select
              className="select"
              style={{ flex: '0 1 150px' }}
              value={filters.status}
              onChange={(e) => updateFilter('status', e.target.value)}
              aria-label="Filter by status"
            >
              <option value="">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="On Hold">On Hold</option>
              <option value="Completed">Completed</option>
              <option value="Overdue">Overdue</option>
            </select>
          )}

          <select
            className="select"
            style={{ flex: '0 1 170px' }}
            value={filters.sort}
            onChange={(e) => updateFilter('sort', e.target.value)}
            aria-label="Sort tasks"
          >
            <option value="newest">Sort: Newest First</option>
            <option value="oldest">Sort: Oldest First</option>
            <option value="dueDate">Sort: Due Date</option>
            <option value="priority">Sort: Priority</option>
            <option value="updated">Sort: Recently Updated</option>
          </select>

          <button
            type="button"
            className={`btn btn-secondary btn-sm ${showAdvancedFilters ? 'active' : ''}`}
            onClick={() => setShowAdvancedFilters((s) => !s)}
          >
            <SlidersHorizontal size={14} /> Dates
          </button>

          <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
            Reset
          </button>
        </div>

        {showAdvancedFilters && (
          <div
            className="filter-row"
            style={{ paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}
          >
            <div className="form-field" style={{ flex: '1 1 150px' }}>
              <label className="form-label">Start Date From</label>
              <input
                type="date"
                className="input"
                value={filters.startDateFrom}
                onChange={(e) => updateFilter('startDateFrom', e.target.value)}
              />
            </div>
            <div className="form-field" style={{ flex: '1 1 150px' }}>
              <label className="form-label">Start Date To</label>
              <input
                type="date"
                className="input"
                value={filters.startDateTo}
                onChange={(e) => updateFilter('startDateTo', e.target.value)}
              />
            </div>
            <div className="form-field" style={{ flex: '1 1 150px' }}>
              <label className="form-label">Due Date From</label>
              <input
                type="date"
                className="input"
                value={filters.dueDateFrom}
                onChange={(e) => updateFilter('dueDateFrom', e.target.value)}
              />
            </div>
            <div className="form-field" style={{ flex: '1 1 150px' }}>
              <label className="form-label">Due Date To</label>
              <input
                type="date"
                className="input"
                value={filters.dueDateTo}
                onChange={(e) => updateFilter('dueDateTo', e.target.value)}
              />
            </div>
            <div className="form-field" style={{ flex: '1 1 150px' }}>
              <label className="form-label">Completed From</label>
              <input
                type="date"
                className="input"
                value={filters.completedFrom}
                onChange={(e) => updateFilter('completedFrom', e.target.value)}
              />
            </div>
            <div className="form-field" style={{ flex: '1 1 150px' }}>
              <label className="form-label">Completed To</label>
              <input
                type="date"
                className="input"
                value={filters.completedTo}
                onChange={(e) => updateFilter('completedTo', e.target.value)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Task Results */}
      {error && (
        <div className="card" style={{ marginBottom: 14, color: '#FCA5A5' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'grid', placeItems: 'center', minHeight: 240 }}>
          <div className="spinner" />
        </div>
      ) : tasks.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-icon">
            {filters.q || filters.priority || filters.category || filters.status ? (
              <Filter size={22} />
            ) : (
              <ListTodo size={22} />
            )}
          </div>
          <h3 style={{ fontSize: 16 }}>No tasks found</h3>
          <p style={{ maxWidth: 400, fontSize: 13.5 }}>
            {filters.q || filters.priority || filters.category || filters.status
              ? 'Try clearing or adjusting your active search and filter criteria.'
              : 'Create a task to start organizing your personal work.'}
          </p>
          <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
            {(filters.q || filters.priority || filters.category || filters.status) && (
              <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                Clear Filters
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={() => openTaskModal(null)}>
              <Plus size={15} /> Create Task
            </button>
          </div>
        </div>
      ) : (
        <div className="task-list">
          {tasks.map((task) => (
            <div
              key={task._id}
              className={`task-row ${task.isOverdue ? 'overdue' : ''} ${task.status === 'Completed' ? 'completed' : ''}`}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: 1, minWidth: 0 }}>
                <button
                  type="button"
                  className={`task-check-btn ${task.status === 'Completed' ? 'checked' : ''}`}
                  onClick={() =>
                    handleStatusChange(task, task.status === 'Completed' ? 'Pending' : 'Completed')
                  }
                  title={task.status === 'Completed' ? 'Reopen task' : 'Mark as completed'}
                >
                  {task.status === 'Completed' && <Check size={14} strokeWidth={3} />}
                </button>

                <div className="task-main">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Link
                      to={`/tasks/${task._id}`}
                      className={`task-title-link ${task.status === 'Completed' ? 'completed' : ''}`}
                    >
                      {task.title}
                    </Link>
                    {task.isOverdue && <span className="badge badge-overdue">Overdue</span>}
                  </div>

                  {task.description && (
                    <p
                      style={{
                        fontSize: 13,
                        color: 'var(--silver-grey)',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {task.description}
                    </p>
                  )}

                  <div className="task-meta">
                    <span className={`badge badge-priority-${task.priority}`}>{task.priority}</span>
                    <span className={`badge ${statusClassName(task.status)}`}>{task.status}</span>
                    <span className="badge badge-category">{task.category}</span>

                    {task.dueDate && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          color: task.isOverdue ? '#FCA5A5' : 'var(--silver-grey)',
                        }}
                      >
                        <Calendar size={12} />
                        Due {formatDate(task.dueDate, settings.dateFormat)}
                      </span>
                    )}

                    {task.estimatedDuration > 0 && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={12} />
                        {formatDuration(task.estimatedDuration)}
                      </span>
                    )}

                    {task.reminders?.length > 0 && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#8499EB' }}>
                        <Bell size={12} /> {task.reminders.length}
                      </span>
                    )}

                    {task.attachments?.length > 0 && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Paperclip size={12} /> {task.attachments.length}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="task-actions">
                <select
                  className="select"
                  style={{ width: 126, padding: '5px 8px', fontSize: 12 }}
                  value={task.status}
                  onChange={(e) => handleStatusChange(task, e.target.value)}
                  aria-label="Change task status"
                >
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="On Hold">On Hold</option>
                  <option value="Completed">Completed</option>
                </select>

                {task.status === 'Completed' && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => handleStatusChange(task, 'Pending')}
                    title="Reopen task"
                  >
                    <RotateCcw size={14} />
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => openTaskModal(task)}
                  title="Edit task"
                >
                  <Edit3 size={14} />
                </button>

                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ color: '#FCA5A5' }}
                  onClick={() => setDeleteTarget(task)}
                  title="Delete task"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 18,
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <span style={{ fontSize: 13, color: 'var(--silver-grey)' }}>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} tasks)
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={pagination.page <= 1}
              onClick={() => updateFilter('page', pagination.page - 1)}
            >
              <ChevronLeft size={15} /> Previous
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => updateFilter('page', pagination.page + 1)}
            >
              Next <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Task"
        message={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title}" along with its activity log and attachments? This cannot be undone.`
            : ''
        }
        confirmText="Delete Task"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
