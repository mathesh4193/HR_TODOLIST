import React, { useEffect, useState } from 'react';
import { Bell, Paperclip, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { toDateInputValue } from '../utils/formatters';

const REMINDER_PRESETS = [
  { type: 'at_start', label: 'At task start time', offsetMinutes: 0 },
  { type: '5m_before', label: '5 minutes before', offsetMinutes: 5 },
  { type: '15m_before', label: '15 minutes before', offsetMinutes: 15 },
  { type: '30m_before', label: '30 minutes before', offsetMinutes: 30 },
  { type: '1h_before', label: '1 hour before', offsetMinutes: 60 },
  { type: '1d_before', label: '1 day before', offsetMinutes: 1440 },
  { type: 'custom', label: 'Custom reminder', offsetMinutes: 0 },
];

export default function TaskForm({
  task = null,
  initialValues = null,
  submitting = false,
  onSubmit,
  onCancel,
  submitLabel,
}) {
  const { categories, settings } = useApp();

  const buildInitialState = () => {
    if (task) {
      return {
        title: task.title || '',
        description: task.description || '',
        category: task.category || 'Personal',
        priority: task.priority || 'Medium',
        status: task.status || 'Pending',
        startDate: toDateInputValue(task.startDate),
        dueDate: toDateInputValue(task.dueDate),
        estimatedDuration: task.estimatedDuration || '',
        notes: task.notes || '',
        reminders: (task.reminders || []).map((r) => ({
          _id: r._id,
          type: r.type || '15m_before',
          offsetMinutes: r.offsetMinutes ?? 15,
          customDate: r.customDate || (r.type === 'custom' ? toDateInputValue(r.scheduledAt) : ''),
          customTime: r.customTime || '',
          label: r.label || '',
          sent: Boolean(r.sent),
          sentAt: r.sentAt || null,
        })),
      };
    }

    const defaultRem = settings?.defaultReminder?.enabled
      ? [
          {
            type: settings.defaultReminder.type || '15m_before',
            offsetMinutes:
              REMINDER_PRESETS.find((p) => p.type === settings.defaultReminder.type)?.offsetMinutes ?? 15,
            customDate: '',
            customTime: '',
          },
        ]
      : [];

    return {
      title: initialValues?.title || '',
      description: initialValues?.description || '',
      category: initialValues?.category || (categories[0]?.name || 'Personal'),
      priority: initialValues?.priority || 'Medium',
      status: initialValues?.status || 'Pending',
      startDate: initialValues?.startDate || '',
      dueDate: initialValues?.dueDate || '',
      estimatedDuration: initialValues?.estimatedDuration || '',
      notes: initialValues?.notes || '',
      reminders: defaultRem,
    };
  };

  const [form, setForm] = useState(buildInitialState);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    setForm(buildInitialState());
    setSelectedFiles([]);
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?._id, initialValues?.dueDate, initialValues?.startDate]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const addReminder = () => {
    setForm((prev) => ({
      ...prev,
      reminders: [
        ...prev.reminders,
        { type: '15m_before', offsetMinutes: 15, customDate: prev.dueDate || '', customTime: '09:00' },
      ],
    }));
  };

  const updateReminder = (index, patch) => {
    setForm((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r, i) => {
        if (i !== index) return r;
        const next = { ...r, ...patch };
        if (patch.type) {
          const preset = REMINDER_PRESETS.find((p) => p.type === patch.type);
          if (preset) next.offsetMinutes = preset.offsetMinutes;
        }
        return next;
      }),
    }));
  };

  const removeReminder = (index) => {
    setForm((prev) => ({
      ...prev,
      reminders: prev.reminders.filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.title.trim()) {
      setError('Please enter a task title.');
      return;
    }

    const payload = {
      title: form.title.trim(),
      description: form.description,
      category: form.category || 'Personal',
      priority: form.priority,
      status: form.status,
      startDate: form.startDate || null,
      dueDate: form.dueDate || null,
      estimatedDuration: form.estimatedDuration ? Number(form.estimatedDuration) : 0,
      notes: form.notes,
      reminders: form.reminders.map((r) => ({
        _id: r._id,
        type: r.type,
        offsetMinutes: r.offsetMinutes,
        customDate: r.type === 'custom' ? r.customDate : '',
        customTime: r.type === 'custom' ? r.customTime : '',
        sent: r.sent || false,
        sentAt: r.sentAt || null,
      })),
    };

    try {
      await onSubmit(payload, selectedFiles);
    } catch (err) {
      setError(err.message || 'Failed to save task.');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="form-grid">
      {error && (
        <div
          className="form-field full"
          style={{
            padding: '10px 14px',
            borderRadius: 8,
            background: 'rgba(248, 113, 113, 0.16)',
            border: '1px solid rgba(248, 113, 113, 0.4)',
            color: '#FCA5A5',
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      <div className="form-field full">
        <label className="form-label" htmlFor="task-title">
          Task Title *
        </label>
        <input
          id="task-title"
          className="input"
          type="text"
          placeholder="e.g., Finalize Q4 architecture proposal"
          value={form.title}
          onChange={(e) => updateField('title', e.target.value)}
          maxLength={200}
          required
          autoFocus
        />
      </div>

      <div className="form-field full">
        <label className="form-label" htmlFor="task-desc">
          Description
        </label>
        <textarea
          id="task-desc"
          className="textarea"
          placeholder="Outline deliverables, context, or key milestones..."
          value={form.description}
          onChange={(e) => updateField('description', e.target.value)}
        />
      </div>

      <div className="form-field">
        <label className="form-label" htmlFor="task-category">
          Category
        </label>
        <select
          id="task-category"
          className="select"
          value={form.category}
          onChange={(e) => updateField('category', e.target.value)}
        >
          {(categories.length > 0
            ? categories
            : [{ name: 'Personal' }, { name: 'Development' }, { name: 'Client Work' }, { name: 'Other' }]
          ).map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="form-field">
        <label className="form-label" htmlFor="task-priority">
          Priority
        </label>
        <select
          id="task-priority"
          className="select"
          value={form.priority}
          onChange={(e) => updateField('priority', e.target.value)}
        >
          <option value="Low">Low</option>
          <option value="Medium">Medium</option>
          <option value="High">High</option>
          <option value="Urgent">Urgent</option>
        </select>
      </div>

      <div className="form-field">
        <label className="form-label" htmlFor="task-status">
          Status
        </label>
        <select
          id="task-status"
          className="select"
          value={form.status}
          onChange={(e) => updateField('status', e.target.value)}
        >
          <option value="Pending">Pending</option>
          <option value="In Progress">In Progress</option>
          <option value="On Hold">On Hold</option>
          <option value="Completed">Completed</option>
        </select>
      </div>

      <div className="form-field">
        <label className="form-label" htmlFor="task-duration">
          Estimated Duration (minutes)
        </label>
        <input
          id="task-duration"
          className="input"
          type="number"
          min="0"
          step="5"
          placeholder="e.g., 45"
          value={form.estimatedDuration}
          onChange={(e) => updateField('estimatedDuration', e.target.value)}
        />
      </div>

      <div className="form-field">
        <label className="form-label" htmlFor="task-start-date">
          Start Date
        </label>
        <input
          id="task-start-date"
          className="input"
          type="date"
          value={form.startDate}
          onChange={(e) => updateField('startDate', e.target.value)}
        />
      </div>

      <div className="form-field">
        <label className="form-label" htmlFor="task-due-date">
          Due Date
        </label>
        <input
          id="task-due-date"
          className="input"
          type="date"
          value={form.dueDate}
          onChange={(e) => updateField('dueDate', e.target.value)}
        />
      </div>

      {/* Multi-Reminder Configuration */}
      <div className="form-field full">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Bell size={14} color="#8499EB" />
            Scheduled Reminders ({form.reminders.length})
          </label>
          <button type="button" className="btn btn-secondary btn-sm" onClick={addReminder}>
            <Plus size={14} /> Add Reminder
          </button>
        </div>

        {form.reminders.length === 0 ? (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              background: 'rgba(20, 28, 48, 0.7)',
              border: '1px dashed var(--border-default)',
              color: 'var(--muted-text)',
              fontSize: 12.5,
            }}
          >
            No reminders configured. Add one or more reminders to get notified automatically.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {form.reminders.map((rem, idx) => (
              <div
                key={rem._id || idx}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 8,
                  alignItems: 'center',
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: 'rgba(20, 28, 48, 0.85)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <select
                  className="select"
                  style={{ flex: '1 1 170px' }}
                  value={rem.type}
                  onChange={(e) => updateReminder(idx, { type: e.target.value })}
                >
                  {REMINDER_PRESETS.map((p) => (
                    <option key={p.type} value={p.type}>
                      {p.label}
                    </option>
                  ))}
                </select>

                {rem.type === 'custom' && (
                  <>
                    <input
                      className="input"
                      style={{ flex: '1 1 140px' }}
                      type="date"
                      value={rem.customDate || ''}
                      onChange={(e) => updateReminder(idx, { customDate: e.target.value })}
                    />
                    <input
                      className="input"
                      style={{ flex: '0 1 120px' }}
                      type="time"
                      value={rem.customTime || ''}
                      onChange={(e) => updateReminder(idx, { customTime: e.target.value })}
                    />
                  </>
                )}

                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => removeReminder(idx)}
                  aria-label="Remove reminder"
                  style={{ color: '#FCA5A5' }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="form-field full">
        <label className="form-label" htmlFor="task-notes">
          Notes
        </label>
        <textarea
          id="task-notes"
          className="textarea"
          style={{ minHeight: 72 }}
          placeholder="Links, checklists, or private working notes..."
          value={form.notes}
          onChange={(e) => updateField('notes', e.target.value)}
        />
      </div>

      <div className="form-field full">
        <label className="form-label" htmlFor="task-attachments" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Paperclip size={14} color="#8499EB" />
          Attachments (PDF, Docs, Images, Spreadsheets — up to 10MB each)
        </label>
        <input
          id="task-attachments"
          className="input"
          type="file"
          multiple
          onChange={(e) => setSelectedFiles(Array.from(e.target.files || []))}
        />
        {selectedFiles.length > 0 && (
          <div style={{ fontSize: 12, color: 'var(--periwinkle)' }}>
            {selectedFiles.length} file{selectedFiles.length > 1 ? 's' : ''} ready to upload:{' '}
            {selectedFiles.map((f) => f.name).join(', ')}
          </div>
        )}
      </div>

      <div
        className="form-field full"
        style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 10, paddingTop: 8 }}
      >
        {onCancel && (
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={submitting}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Saving...' : submitLabel || (task ? 'Save Changes' : 'Create Task')}
        </button>
      </div>
    </form>
  );
}
