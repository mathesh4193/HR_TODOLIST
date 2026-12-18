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
      // Browser notifications still work even if PushManager is unavailable on HTTP/local dev
      pushSubscribed = false;
    }
  }

  return { permission, pushSubscribed };
}

export function showBrowserNotification(title, body, url = '/notifications') {
  if (!('Notification' in window) || window.Notification.permission !== 'granted') {
    return;
  }
  try {
    const n = new window.Notification(title, { body });
    n.onclick = () => {
      window.focus();
      if (url) window.location.href = url;
      n.close();
    };
  } catch {
    // Fallback ignored when SW-only on mobile
  }
}
