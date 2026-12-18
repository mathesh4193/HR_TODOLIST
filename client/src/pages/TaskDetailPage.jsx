import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  CheckCircle2,
  RotateCcw,
  Edit3,
  Trash2,
  Bell,
  Paperclip,
  Download,
  Upload,
  Activity,
  FileText,
  PauseCircle,
  PlayCircle,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import ConfirmModal from '../components/ConfirmModal';
import {
  formatDate,
  formatDateTime,
  formatDuration,
  formatFileSize,
  statusClassName,
} from '../utils/formatters';

export default function TaskDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { settings, openTaskModal, dataVersion, refreshCounts, bumpDataVersion, pushToast } = useApp();

  const [task, setTask] = useState(null);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadTask = useCallback(async () => {
    try {
      setError('');
      const res = await api.getTask(id);
      setTask(res.task);
      setActivities(res.activities || []);
    } catch (err) {
      setError(err.message || 'Task not found');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadTask();
  }, [loadTask, dataVersion]);

  const handleStatusChange = async (nextStatus) => {
    try {
      await api.updateTaskStatus(task._id, nextStatus);
      await refreshCounts();
      bumpDataVersion();
      pushToast({
        title: nextStatus === 'Completed' ? 'Task Completed' : 'Status Updated',
        message: `"${task.title}" is now ${nextStatus}.`,
      });
    } catch (err) {
      pushToast({ title: 'Update Failed', message: err.message });
    }
  };

  const handleFileUpload = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      await api.uploadAttachments(task._id, files);
      bumpDataVersion();
      pushToast({ title: 'Attachments Uploaded', message: `${files.length} file(s) attached to task.` });
    } catch (err) {
      pushToast({ title: 'Upload Failed', message: err.message });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDeleteAttachment = async (attachmentId) => {
    try {
      await api.deleteAttachment(task._id, attachmentId);
      bumpDataVersion();
      pushToast({ title: 'Attachment Removed', message: 'File deleted from task.' });
    } catch (err) {
      pushToast({ title: 'Error', message: err.message });
    }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await api.deleteTask(task._id);
      await refreshCounts();
      bumpDataVersion();
      pushToast({ title: 'Task Deleted', message: `"${task.title}" deleted.` });
      navigate('/tasks/all');
    } catch (err) {
      pushToast({ title: 'Delete Failed', message: err.message });
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', minHeight: 300 }}>
        <div className="spinner" />
      </div>
    );
  }

  if (error || !task) {
    return (
      <div className="card">
        <h3>Task Not Found</h3>
        <p style={{ color: 'var(--silver-grey)', marginTop: 8 }}>{error}</p>
        <button type="button" className="btn btn-primary" style={{ marginTop: 14 }} onClick={() => navigate('/tasks/all')}>
          Back to All Tasks
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ paddingLeft: 0, marginBottom: 6 }}
            onClick={() => navigate(-1)}
          >
            <ArrowLeft size={15} /> Back
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 className="page-title">{task.title}</h1>
            {task.isOverdue && (
              <span className="badge badge-overdue">
                <AlertTriangle size={12} /> Overdue
              </span>
            )}
          </div>
          <div className="task-meta" style={{ marginTop: 8 }}>
            <span className={`badge badge-priority-${task.priority}`}>{task.priority} Priority</span>
            <span className={`badge ${statusClassName(task.status)}`}>{task.status}</span>
            <span className="badge badge-category">{task.category}</span>
            <span style={{ color: 'var(--muted-text)' }}>
              Created {formatDateTime(task.createdAt, settings.dateFormat, settings.timeFormat)}
            </span>
          </div>
        </div>

        <div className="page-actions">
          {task.status !== 'In Progress' && task.status !== 'Completed' && (
            <button type="button" className="btn btn-secondary" onClick={() => handleStatusChange('In Progress')}>
              <PlayCircle size={15} /> Start Work
            </button>
          )}
          {task.status !== 'On Hold' && task.status !== 'Completed' && (
            <button type="button" className="btn btn-secondary" onClick={() => handleStatusChange('On Hold')}>
              <PauseCircle size={15} /> Put On Hold
            </button>
          )}
          {task.status !== 'Completed' ? (
            <button type="button" className="btn btn-success" onClick={() => handleStatusChange('Completed')}>
              <CheckCircle2 size={15} /> Mark Completed
            </button>
          ) : (
            <button type="button" className="btn btn-secondary" onClick={() => handleStatusChange('Pending')}>
              <RotateCcw size={15} /> Reopen Task
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={() => openTaskModal(task)}>
            <Edit3 size={15} /> Edit
          </button>
          <button type="button" className="btn btn-danger" onClick={() => setDeleteOpen(true)}>
            <Trash2 size={15} /> Delete
          </button>
        </div>
      </div>

      <div className="dashboard-grid">
        {/* Left: Core Details, Notes, Attachments */}
        <div className="dashboard-stack">
          <section className="card">
            <h2 className="card-title" style={{ marginBottom: 12 }}>
              <FileText size={16} color="#8499EB" /> Description & Notes
            </h2>

            <div style={{ marginBottom: 18 }}>
              <div className="form-label" style={{ marginBottom: 6 }}>Description</div>
              <p style={{ color: task.description ? 'var(--white)' : 'var(--muted-text)', whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>
                {task.description || 'No description provided.'}
              </p>
            </div>

            <div style={{ paddingTop: 14, borderTop: '1px solid var(--border-subtle)' }}>
              <div className="form-label" style={{ marginBottom: 6 }}>Working Notes</div>
              <p style={{ color: task.notes ? 'var(--silver-grey)' : 'var(--muted-text)', whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>
                {task.notes || 'No personal notes added yet.'}
              </p>
            </div>
          </section>

          {/* Attachments */}
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">
                <Paperclip size={16} color="#8499EB" />
                Attachments ({task.attachments?.length || 0})
              </h2>
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} /> {uploading ? 'Uploading...' : 'Upload Files'}
                <input type="file" multiple hidden onChange={handleFileUpload} disabled={uploading} />
              </label>
            </div>

            {!task.attachments || task.attachments.length === 0 ? (
              <p style={{ color: 'var(--muted-text)', fontSize: 13 }}>
                No attachments uploaded for this task.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {task.attachments.map((att) => (
                  <div
                    key={att._id}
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
                      <div style={{ fontWeight: 600, fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {att.originalName}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--muted-text)' }}>
                        {formatFileSize(att.size)} · {att.mimetype}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <a
                        href={att.url}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-secondary btn-sm"
                        download={att.originalName}
                      >
                        <Download size={13} /> Open
                      </a>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: '#FCA5A5' }}
                        onClick={() => handleDeleteAttachment(att._id)}
                        aria-label="Remove attachment"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Activity Timeline */}
          <section className="card">
            <h2 className="card-title" style={{ marginBottom: 14 }}>
              <Activity size={16} color="#8499EB" /> Activity Timeline
            </h2>
            {activities.length === 0 ? (
              <p style={{ color: 'var(--muted-text)', fontSize: 13 }}>No activity recorded yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {activities.map((act) => (
                  <div
                    key={act._id}
                    style={{
                      display: 'flex',
                      gap: 12,
                      paddingBottom: 12,
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    <span
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: '50%',
                        marginTop: 6,
                        flexShrink: 0,
                        background: act.action === 'completed' ? '#34D399' : '#8499EB',
                      }}
                    />
                    <div>
                      <div style={{ fontSize: 13.5, color: 'var(--white)' }}>{act.description}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--muted-text)', marginTop: 2 }}>
                        {formatDateTime(act.createdAt, settings.dateFormat, settings.timeFormat)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right: Schedule, Metadata, Reminders */}
        <div className="dashboard-stack">
          <section className="card">
            <h2 className="card-title" style={{ marginBottom: 14 }}>
              <Calendar size={16} color="#8499EB" /> Schedule & Metadata
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ color: 'var(--muted-text)' }}>Start Date</span>
                <span style={{ fontWeight: 600 }}>
                  {task.startDate ? formatDate(task.startDate, settings.dateFormat) : 'Not set'}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ color: 'var(--muted-text)' }}>Due Date</span>
                <span style={{ fontWeight: 600, color: task.isOverdue ? '#FCA5A5' : 'var(--white)' }}>
                  {task.dueDate ? formatDate(task.dueDate, settings.dateFormat) : 'No deadline'}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ color: 'var(--muted-text)' }}>Estimated Duration</span>
                <span style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Clock size={13} color="#8499EB" /> {formatDuration(task.estimatedDuration)}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ color: 'var(--muted-text)' }}>Completion Timestamp</span>
                <span style={{ fontWeight: 600, color: task.completedAt ? '#6EE7B7' : 'var(--muted-text)' }}>
                  {task.completedAt
                    ? formatDateTime(task.completedAt, settings.dateFormat, settings.timeFormat)
                    : 'Not completed'}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ color: 'var(--muted-text)' }}>Last Updated</span>
                <span>{formatDateTime(task.updatedAt, settings.dateFormat, settings.timeFormat)}</span>
              </div>
            </div>
          </section>

          <section className="card">
            <h2 className="card-title" style={{ marginBottom: 12 }}>
              <Bell size={16} color="#A18BEE" /> Scheduled Reminders ({task.reminders?.length || 0})
            </h2>
            {!task.reminders || task.reminders.length === 0 ? (
              <p style={{ color: 'var(--muted-text)', fontSize: 13 }}>
                No reminders configured. Edit this task to schedule reminders.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {task.reminders.map((rem) => (
                  <div
                    key={rem._id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: 'rgba(20, 28, 48, 0.72)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{rem.label}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--muted-text)', marginTop: 2 }}>
                        {rem.scheduledAt
                          ? formatDateTime(rem.scheduledAt, settings.dateFormat, settings.timeFormat)
                          : 'Waiting for task date'}
                      </div>
                    </div>
                    <span className={`badge ${rem.sent ? 'badge-status-Completed' : 'badge-status-Pending'}`}>
                      {rem.sent ? 'Delivered' : 'Scheduled'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <ConfirmModal
        open={deleteOpen}
        title="Delete Task"
        message={`Permanently delete "${task.title}"? All activity history and attachments will be removed.`}
        confirmText="Delete Task"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
