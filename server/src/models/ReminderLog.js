const mongoose = require('mongoose');

const reminderLogSchema = new mongoose.Schema(
  {
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
    },
    reminderId: {
      type: String,
      required: true,
    },
    scheduledAt: {
      type: Date,
      required: true,
    },
    executedAt: {
      type: Date,
      default: Date.now,
    },
    deliveryStatus: {
      type: String,
      enum: ['delivered', 'pushed', 'failed', 'skipped'],
      default: 'delivered',
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

reminderLogSchema.index(
  { taskId: 1, reminderId: 1, scheduledAt: 1 },
  { unique: true }
);
reminderLogSchema.index({ executedAt: -1 });

module.exports = mongoose.model('ReminderLog', reminderLogSchema);
