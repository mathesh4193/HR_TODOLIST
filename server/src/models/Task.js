const mongoose = require('mongoose');
const { computeIsOverdue } = require('../utils/dateUtils');

const reminderSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['at_start', '5m_before', '15m_before', '30m_before', '1h_before', '1d_before', 'custom'],
      default: '15m_before',
    },
    offsetMinutes: {
      type: Number,
      default: 15,
    },
    customDate: {
      type: String,
      default: '',
    },
    customTime: {
      type: String,
      default: '',
    },
    label: {
      type: String,
      default: '15 minutes before',
    },
    scheduledAt: {
      type: Date,
      default: null,
    },
    sent: {
      type: Boolean,
      default: false,
    },
    sentAt: {
      type: Date,
      default: null,
    },
  },
  { _id: true }
);

const attachmentSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    originalName: { type: String, required: true },
    mimetype: { type: String, required: true },
    size: { type: Number, required: true },
    url: { type: String, required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
      maxlength: [200, 'Task title cannot exceed 200 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [5000, 'Description cannot exceed 5000 characters'],
    },
    category: {
      type: String,
      trim: true,
      default: 'Personal',
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Urgent'],
      default: 'Medium',
    },
    status: {
      type: String,
      enum: ['Pending', 'In Progress', 'Completed', 'On Hold'],
      default: 'Pending',
    },
    startDate: {
      type: Date,
      default: null,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    reminders: {
      type: [reminderSchema],
      default: [],
    },
    estimatedDuration: {
      type: Number, // in minutes
      min: 0,
      default: 0,
    },
    notes: {
      type: String,
      default: '',
      maxlength: [10000, 'Notes cannot exceed 10000 characters'],
    },
    attachments: {
      type: [attachmentSchema],
      default: [],
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Automatically calculate overdue state without modifying stored workflow status
taskSchema.virtual('isOverdue').get(function () {
  return computeIsOverdue(this);
});

// Indexes for fast filtering, sorting, analytics, and reminder polling
taskSchema.index({ status: 1, dueDate: 1 });
taskSchema.index({ priority: 1, dueDate: 1 });
taskSchema.index({ category: 1 });
taskSchema.index({ startDate: 1 });
taskSchema.index({ dueDate: 1 });
taskSchema.index({ completedAt: 1 });
taskSchema.index({ createdAt: -1 });
taskSchema.index({ 'reminders.scheduledAt': 1, 'reminders.sent': 1 });
taskSchema.index({ title: 'text', description: 'text', category: 'text', notes: 'text' });

module.exports = mongoose.model('Task', taskSchema);
