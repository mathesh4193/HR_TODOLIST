const webpush = require('web-push');
const Settings = require('../models/Settings');

let configuredPublicKey = '';
let isWebPushConfigured = false;

async function initWebPush() {
  try {
    let publicKey = process.env.VAPID_PUBLIC_KEY;
    let privateKey = process.env.VAPID_PRIVATE_KEY;
    const subject = process.env.VAPID_SUBJECT || 'mailto:personal@suzaini.local';

    if (!publicKey || !privateKey) {
      let settings = await Settings.findOne({ key: 'personal_workspace' });
      if (!settings) {
        settings = await Settings.create({ key: 'personal_workspace' });
      }

      if (settings.vapidKeys && settings.vapidKeys.publicKey && settings.vapidKeys.privateKey) {
        publicKey = settings.vapidKeys.publicKey;
        privateKey = settings.vapidKeys.privateKey;
      } else {
        const generated = webpush.generateVAPIDKeys();
        publicKey = generated.publicKey;
        privateKey = generated.privateKey;
        settings.vapidKeys = { publicKey, privateKey };
        await settings.save();
        console.log('[WebPush] Generated and persisted VAPID keys in MongoDB settings.');
      }
    }

    webpush.setVapidDetails(subject, publicKey, privateKey);
    configuredPublicKey = publicKey;
    isWebPushConfigured = true;
  } catch (err) {
    console.warn('[WebPush] Could not configure VAPID keys:', err.message);
    isWebPushConfigured = false;
  }
}

function getVapidPublicKey() {
  return configuredPublicKey;
}

async function sendWebPushNotification(payload) {
  if (!isWebPushConfigured) return { sent: 0, failed: 0 };

  const settings = await Settings.findOne({ key: 'personal_workspace' });
  if (!settings || !settings.notifications?.enabled || !settings.notifications?.browserPushEnabled) {
    return { sent: 0, failed: 0 };
  }

  const subscriptions = settings.pushSubscriptions || [];
  if (subscriptions.length === 0) return { sent: 0, failed: 0 };

  const body = JSON.stringify({
    title: payload.title,
    body: payload.message,
    tag: payload.dedupeKey || `notif-${payload._id || Date.now()}`,
    url: payload.taskId ? `/tasks/${payload.taskId}` : '/notifications',
    type: payload.type,
    taskId: payload.taskId ? String(payload.taskId) : null,
  });

  let sent = 0;
  let failed = 0;
  const staleEndpoints = [];

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            expirationTime: sub.expirationTime,
            keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
          },
          body
        );
        sent += 1;
      } catch (err) {
        failed += 1;
        if (err.statusCode === 404 || err.statusCode === 410) {
          staleEndpoints.push(sub.endpoint);
        }
      }
    })
  );

  if (staleEndpoints.length > 0) {
    await Settings.updateOne(
      { key: 'personal_workspace' },
      { $pull: { pushSubscriptions: { endpoint: { $in: staleEndpoints } } } }
    );
  }

  return { sent, failed };
}

module.exports = {
  initWebPush,
  getVapidPublicKey,
  sendWebPushNotification,
};
