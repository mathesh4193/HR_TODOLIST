const express = require('express');
const Notification = require('../models/Notification');
const Settings = require('../models/Settings');
const ReminderLog = require('../models/ReminderLog');
const { emitEvent } = require('../services/socketService');
const { getVapidPublicKey } = require('../services/webPushService');
const { createNotification } = require('../services/notificationService');

const router = express.Router();

// GET /api/notifications
router.get('/', async (req, res, next) => {
  try {
    const { filter = 'all', limit = '50' } = req.query;
    const query = {};

    if (filter === 'unread') query.isRead = false;
    else if (filter === 'reminders') query.type = 'reminder_due';
    else if (filter === 'deadlines') {
      query.type = { $in: ['upcoming_deadline', 'deadline_approaching', 'task_overdue'] };
    } else if (filter === 'tasks') {
      query.type = { $in: ['task_created', 'task_updated', 'task_completed', 'task_reopened', 'priority_changed'] };
    }

    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));

    const [notifications, unreadCount, total] = await Promise.all([
      Notification.find(query).sort({ createdAt: -1 }).limit(limitNum).lean(),
      Notification.countDocuments({ isRead: false }),
      Notification.countDocuments(query),
    ]);

    res.json({ notifications, unreadCount, total });
  } catch (err) {
    next(err);
  }
});

// GET /api/notifications/vapid-public-key
router.get('/vapid-public-key', (_req, res) => {
  res.json({ publicKey: getVapidPublicKey() });
});

// POST /api/notifications/push-subscribe
router.post('/push-subscribe', async (req, res, next) => {
  try {
    const { subscription } = req.body;
    if (!subscription || !subscription.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) {
      return res.status(400).json({ error: 'Valid PushSubscription object is required' });
    }

    const settings = await Settings.findOne({ key: 'personal_workspace' });
    if (!settings) {
      return res.status(404).json({ error: 'Workspace settings not initialized' });
    }

    const exists = (settings.pushSubscriptions || []).some(
      (s) => s.endpoint === subscription.endpoint
    );

    if (!exists) {
      settings.pushSubscriptions.push({
        endpoint: subscription.endpoint,
        expirationTime: subscription.expirationTime || null,
        keys: {
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
        },
        userAgent: req.headers['user-agent'] || '',
      });
      await settings.save();
    }

    res.status(201).json({ subscribed: true, count: settings.pushSubscriptions.length });
  } catch (err) {
    next(err);
  }
});

// POST /api/notifications/push-unsubscribe
router.post('/push-unsubscribe', async (req, res, next) => {
  try {
    const { endpoint } = req.body;
    if (!endpoint) {
      return res.status(400).json({ error: 'Subscription endpoint is required' });
    }

    await Settings.updateOne(
      { key: 'personal_workspace' },
      { $pull: { pushSubscriptions: { endpoint } } }
    );

    res.json({ unsubscribed: true });
  } catch (err) {
    next(err);
  }
});

// POST /api/notifications/test
router.post('/test', async (_req, res, next) => {
  try {
    const notification = await createNotification({
      title: 'Test Notification',
      message: 'Real-time Socket.IO & notification delivery is active and working properly.',
      type: 'system',
      sendPush: true,
    });
    res.json({ notification });
  } catch (err) {
    next(err);
  }
});

// GET /api/notifications/reminder-logs
router.get('/reminder-logs', async (_req, res, next) => {
  try {
    const logs = await ReminderLog.find({})
      .sort({ executedAt: -1 })
      .limit(50)
      .populate('taskId', 'title dueDate status')
      .lean();
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/notifications/read-all
router.patch('/read-all', async (_req, res, next) => {
  try {
    await Notification.updateMany({ isRead: false }, { $set: { isRead: true } });
    emitEvent('notification:readAll', { unreadCount: 0 });
    res.json({ updated: true, unreadCount: 0 });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/notifications/:id/read
router.patch('/:id/read', async (req, res, next) => {
  try {
    const notification = await Notification.findByIdAndUpdate(
      req.params.id,
      { $set: { isRead: true } },
      { new: true }
    );
    if (!notification) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    const unreadCount = await Notification.countDocuments({ isRead: false });
    emitEvent('notification:updated', { notification, unreadCount });

    res.json({ notification, unreadCount });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/notifications/clear-all
router.delete('/clear-all', async (_req, res, next) => {
  try {
    await Notification.deleteMany({});
    emitEvent('notification:cleared', { unreadCount: 0 });
    res.json({ cleared: true, unreadCount: 0 });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/notifications/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const result = await Notification.deleteOne({ _id: req.params.id });
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    const unreadCount = await Notification.countDocuments({ isRead: false });
    emitEvent('notification:deleted', { id: req.params.id, unreadCount });

    res.json({ deleted: true, id: req.params.id, unreadCount });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
