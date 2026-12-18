import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import TaskForm from '../components/TaskForm';

export default function CreateTaskPage() {
  const navigate = useNavigate();
  const { refreshCounts, bumpDataVersion, pushToast } = useApp();
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (payload, files) => {
    setSubmitting(true);
    try {
      const res = await api.createTask(payload);
      const created = res.task;
      if (files && files.length > 0 && created?._id) {
        await api.uploadAttachments(created._id, files);
      }
      await refreshCounts();
      bumpDataVersion();
      pushToast({
        title: 'Task Created',
        message: `"${created.title}" has been saved.`,
        taskId: created._id,
      });
      navigate(`/tasks/${created._id}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: 820, margin: '0 auto' }}>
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
          <h1 className="page-title">Create New Task</h1>
          <p className="page-subtitle">Define dates, priority, multiple reminders, notes, and attachments</p>
        </div>
      </div>

      <div className="card">
        <TaskForm
          submitting={submitting}
          onSubmit={handleSubmit}
          onCancel={() => navigate(-1)}
          submitLabel="Create Task"
        />
      </div>
    </div>
  );
}
