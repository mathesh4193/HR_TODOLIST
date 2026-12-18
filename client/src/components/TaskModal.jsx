import React, { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import TaskForm from './TaskForm';

export default function TaskModal() {
  const { taskModalState, closeTaskModal, refreshCounts, bumpDataVersion, pushToast } = useApp();
  const [submitting, setSubmitting] = useState(false);

  if (!taskModalState.open) return null;

  const isEdit = Boolean(taskModalState.task);

  const handleSubmit = async (payload, files) => {
    setSubmitting(true);
    try {
      let savedTask;
      if (isEdit) {
        const res = await api.updateTask(taskModalState.task._id, payload);
        savedTask = res.task;
      } else {
        const res = await api.createTask(payload);
        savedTask = res.task;
      }

      if (files && files.length > 0 && savedTask?._id) {
        await api.uploadAttachments(savedTask._id, files);
      }

      await refreshCounts();
      bumpDataVersion();
      pushToast({
        title: isEdit ? 'Task Updated' : 'Task Created',
        message: `"${savedTask.title}" saved to MongoDB.`,
      });
      closeTaskModal();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={closeTaskModal}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 style={{ fontSize: 17 }}>{isEdit ? 'Edit Task' : 'Create New Task'}</h3>
            <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 2 }}>
              {isEdit ? 'Update schedule, status, reminders, or notes' : 'Plan your personal work with deadlines & reminders'}
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={closeTaskModal} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">
          <TaskForm
            task={taskModalState.task}
            initialValues={taskModalState.initialValues}
            submitting={submitting}
            onSubmit={handleSubmit}
            onCancel={closeTaskModal}
          />
        </div>
      </div>
    </div>
  );
}
