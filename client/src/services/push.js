import { api } from './api';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getBrowserNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch {
    return null;
  }
}

export async function requestBrowserAndPushPermission() {
  if (!('Notification' in window)) {
    return { permission: 'unsupported', pushSubscribed: false };
  }

  const permission = await window.Notification.requestPermission();
  if (permission !== 'granted') {
    return { permission, pushSubscribed: false };
  }

  let pushSubscribed = false;
  if ('serviceWorker' in navigator && 'PushManager' in window) {
    try {
      const registration = await navigator.serviceWorker.ready;
      const { publicKey } = await api.getVapidPublicKey();
      if (publicKey) {
        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicKey),
          });
        }
        await api.subscribePush(subscription.toJSON());
        pushSubscribed = true;
      }
    } catch {
      pushSubscribed = false;
    }
  }

  return { permission, pushSubscribed };
}

/**
 * Displays a native OS notification with sound + vibration on both mobile (via Service Worker)
 * and desktop browsers. Android Chrome requires ServiceWorkerRegistration.showNotification.
 */
export async function showBrowserNotification(title, body, url = '/notifications', type = 'system') {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (window.Notification.permission !== 'granted') return;

  const isUrgent =
    type === 'reminder_due' || type === 'deadline_approaching' || type === 'task_overdue';

  // Prefer Service Worker notification so mobile Chrome/PWA plays native OS sound & vibrates
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          silent: false,
          vibrate: isUrgent ? [200, 80, 200] : [120],
          renotify: true,
          tag: `suzaini-${type}-${Date.now()}`,
          requireInteraction: isUrgent,
          data: { url },
        });
        return;
      }
    } catch {
      // Fall through to desktop Notification constructor
    }
  }

  try {
    const n = new window.Notification(title, {
      body,
      silent: false,
    });
    n.onclick = () => {
      window.focus();
      if (url) window.location.href = url;
      n.close();
    };
  } catch {
    // Ignore on browsers that only support SW notifications
  }
}
