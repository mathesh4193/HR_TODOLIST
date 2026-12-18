const mongoose = require('mongoose');

const taskActivitySchema = new mongoose.Schema(
  {
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
    },
    action: {
      type: String,
      enum: [
        'created',
        'updated',
        'status_changed',
        'completed',
        'reopened',
        'deadline_modified',
        'priority_changed',
        'rescheduled',
        'attachment_added',
        'attachment_removed',
        'reminder_triggered',
      ],
      required: true,
    },
    previousValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    newValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

taskActivitySchema.index({ taskId: 1, createdAt: -1 });
taskActivitySchema.index({ createdAt: -1 });

module.exports = mongoose.model('TaskActivity', taskActivitySchema);
