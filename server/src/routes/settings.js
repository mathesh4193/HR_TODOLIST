const express = require('express');
const Settings = require('../models/Settings');

const router = express.Router();

function sanitizeSettings(doc) {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    profile: obj.profile,
    appearance: obj.appearance,
    notifications: obj.notifications,
    defaultReminder: obj.defaultReminder,
    timezone: obj.timezone,
    dateFormat: obj.dateFormat,
    timeFormat: obj.timeFormat,
    security: {
      isConfigured: Boolean(obj.security?.isConfigured || obj.security?.passcodeHash),
      lockEnabled: obj.security?.lockEnabled !== false,
      username: obj.security?.username || '',
    },
    pushSubscriptionCount: (obj.pushSubscriptions || []).length,
    updatedAt: obj.updatedAt,
  };
}

// GET /api/settings
router.get('/', async (_req, res, next) => {
  try {
    let settings = await Settings.findOne({ key: 'personal_workspace' });
    if (!settings) {
      settings = await Settings.create({ key: 'personal_workspace' });
    }
    res.json({ settings: sanitizeSettings(settings) });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings
router.put('/', async (req, res, next) => {
  try {
    let settings = await Settings.findOne({ key: 'personal_workspace' });
    if (!settings) {
      settings = await Settings.create({ key: 'personal_workspace' });
    }

    const {
      profile,
      appearance,
      notifications,
      defaultReminder,
      timezone,
      dateFormat,
      timeFormat,
    } = req.body;

    if (profile && typeof profile === 'object') {
      if (profile.name !== undefined) settings.profile.name = String(profile.name).trim() || 'Personal Workspace';
      if (profile.title !== undefined) settings.profile.title = String(profile.title).trim();
    }

    if (appearance && typeof appearance === 'object') {
      if (['comfortable', 'compact'].includes(appearance.density)) {
        settings.appearance.density = appearance.density;
      }
      if (['deep-navy', 'midnight-slate'].includes(appearance.surfaceStyle)) {
        settings.appearance.surfaceStyle = appearance.surfaceStyle;
      }
      if (typeof appearance.reducedMotion === 'boolean') {
        settings.appearance.reducedMotion = appearance.reducedMotion;
      }
    }

    if (notifications && typeof notifications === 'object') {
      if (typeof notifications.enabled === 'boolean') settings.notifications.enabled = notifications.enabled;
      if (typeof notifications.soundEnabled === 'boolean') settings.notifications.soundEnabled = notifications.soundEnabled;
      if (typeof notifications.browserPushEnabled === 'boolean') settings.notifications.browserPushEnabled = notifications.browserPushEnabled;
      if (typeof notifications.overdueAlerts === 'boolean') settings.notifications.overdueAlerts = notifications.overdueAlerts;
      if (typeof notifications.deadlineWarningMinutes === 'number' && notifications.deadlineWarningMinutes >= 5) {
        settings.notifications.deadlineWarningMinutes = Math.min(1440, notifications.deadlineWarningMinutes);
      }
    }

    if (defaultReminder && typeof defaultReminder === 'object') {
      if (typeof defaultReminder.enabled === 'boolean') settings.defaultReminder.enabled = defaultReminder.enabled;
      if (['at_start', '5m_before', '15m_before', '30m_before', '1h_before', '1d_before'].includes(defaultReminder.type)) {
        settings.defaultReminder.type = defaultReminder.type;
      }
    }

    if (timezone && typeof timezone === 'string') settings.timezone = timezone.trim();
    if (['MMM D, YYYY', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'].includes(dateFormat)) {
      settings.dateFormat = dateFormat;
    }
    if (['12h', '24h'].includes(timeFormat)) {
      settings.timeFormat = timeFormat;
    }

    await settings.save();
    res.json({ settings: sanitizeSettings(settings) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
