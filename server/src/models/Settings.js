const mongoose = require('mongoose');

const pushSubscriptionSchema = new mongoose.Schema(
  {
    endpoint: { type: String, required: true },
    expirationTime: { type: Number, default: null },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    userAgent: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const settingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'personal_workspace',
      unique: true,
    },
    profile: {
      name: { type: String, default: 'Personal Workspace', trim: true, maxlength: 80 },
      title: { type: String, default: 'Focus & Execution', trim: true, maxlength: 80 },
    },
    appearance: {
      density: { type: String, enum: ['comfortable', 'compact'], default: 'comfortable' },
      surfaceStyle: { type: String, enum: ['deep-navy', 'midnight-slate'], default: 'deep-navy' },
      reducedMotion: { type: Boolean, default: false },
    },
    notifications: {
      enabled: { type: Boolean, default: true },
      soundEnabled: { type: Boolean, default: true },
      browserPushEnabled: { type: Boolean, default: true },
      deadlineWarningMinutes: { type: Number, default: 60 },
      overdueAlerts: { type: Boolean, default: true },
    },
    defaultReminder: {
      enabled: { type: Boolean, default: true },
      type: {
        type: String,
        enum: ['at_start', '5m_before', '15m_before', '30m_before', '1h_before', '1d_before'],
        default: '15m_before',
      },
    },
    timezone: {
      type: String,
      default: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    },
    dateFormat: {
      type: String,
      enum: ['MMM D, YYYY', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'],
      default: 'MMM D, YYYY',
    },
    timeFormat: {
      type: String,
      enum: ['12h', '24h'],
      default: '12h',
    },
    security: {
      isConfigured: { type: Boolean, default: false },
      lockEnabled: { type: Boolean, default: true },
      username: { type: String, default: '', trim: true, maxlength: 80 },
      passcodeHash: { type: String, default: '' },
    },
    vapidKeys: {
      publicKey: { type: String, default: '' },
      privateKey: { type: String, default: '' },
    },
    pushSubscriptions: {
      type: [pushSubscriptionSchema],
      default: [],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Settings', settingsSchema);
