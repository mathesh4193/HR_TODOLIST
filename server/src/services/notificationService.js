const Notification = require('../models/Notification');
const Settings = require('../models/Settings');
const { emitEvent } = require('./socketService');
const { sendWebPushNotification } = require('./webPushService');

/**
 * Creates a persistent notification in MongoDB (with optional deduplication),
 * broadcasts it over Socket.IO, and dispatches Web Push if configured.
 */
async function createNotification({
  title,
  message,
  type = 'system',
  taskId = null,
  scheduledAt = null,
  dedupeKey = undefined,
  sendPush = true,
}) {
  try {
    const settings = await Settings.findOne({ key: 'personal_workspace' }).select('notifications').lean();
    if (settings && settings.notifications && settings.notifications.enabled === false) {
      return null;
    }

    if (dedupeKey) {
      const existing = await Notification.findOne({ dedupeKey }).lean();
      if (existing) {
        return null;
      }
    }

    const notification = await Notification.create({
      title,
      message,
      type,
      taskId,
      isRead: false,
      scheduledAt,
      deliveredAt: new Date(),
      dedupeKey,
    });

    const unreadCount = await Notification.countDocuments({ isRead: false });

    emitEvent('notification:new', {
      notification: notification.toObject(),
      unreadCount,
    });

    if (sendPush) {
      await sendWebPushNotification(notification.toObject());
    }

    return notification;
  } catch (err) {
    // Handle race condition on unique dedupeKey gracefully
    if (err && err.code === 11000) {
      return null;
    }
    console.error('[NotificationService] Failed to create notification:', err.message);
    return null;
  }
}

module.exports = { createNotification };
