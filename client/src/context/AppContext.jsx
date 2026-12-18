import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, setAuthToken } from '../services/api';
import { getSocket } from '../services/socket';
import { initMobileAudioUnlock, playNotificationSound } from '../services/sound';
import { registerServiceWorker, showBrowserNotification } from '../services/push';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [authState, setAuthState] = useState({
    loading: true,
    configured: true,
    lockEnabled: true,
    authenticated: false,
    hasUsername: true,
    username: '',
    profileName: 'Personal Workspace',
  });
  const [settings, setSettings] = useState({
    profile: { name: 'Personal Workspace', title: 'Focus & Execution' },
    appearance: { density: 'comfortable', surfaceStyle: 'deep-navy', reducedMotion: false },
    notifications: { enabled: true, soundEnabled: true, browserPushEnabled: true, deadlineWarningMinutes: 60, overdueAlerts: true },
    defaultReminder: { enabled: true, type: '15m_before' },
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    dateFormat: 'MMM D, YYYY',
    timeFormat: '12h',
    security: { lockEnabled: false },
    pushSubscriptionCount: 0,
  });
  const [categories, setCategories] = useState([]);
  const [taskCounts, setTaskCounts] = useState({
    all: 0,
    my: 0,
    today: 0,
    upcoming: 0,
    pending: 0,
    inProgress: 0,
    completed: 0,
    overdue: 0,
    onHold: 0,
  });
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [socketConnected, setSocketConnected] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [dataVersion, setDataVersion] = useState(0);

  // Quick Task Modal state
  const [taskModalState, setTaskModalState] = useState({
    open: false,
    task: null,
    initialValues: null,
  });

  const seenNotifIdsRef = useRef(new Set());
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const pushToast = useCallback((toast) => {
    const id = toast.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, toast.duration || 4500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const bumpDataVersion = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  const refreshCounts = useCallback(async () => {
    try {
      const counts = await api.getTaskCounts();
      setTaskCounts(counts);
    } catch {
      // handled silently on network hiccups
    }
  }, []);

  const refreshCategories = useCallback(async () => {
    try {
      const { categories: cats } = await api.getCategories();
      setCategories(cats || []);
    } catch {
      // ignore
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const data = await api.getNotifications('all', 50);
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
      (data.notifications || []).forEach((n) => seenNotifIdsRef.current.add(n._id));
    } catch {
      // ignore
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const { settings: s } = await api.getSettings();
      if (s) setSettings(s);
    } catch {
      // ignore
    }
  }, []);

  const refreshBootstrap = useCallback(async () => {
    await Promise.all([
      refreshSettings(),
      refreshCategories(),
      refreshCounts(),
      refreshNotifications(),
    ]);
  }, [refreshSettings, refreshCategories, refreshCounts, refreshNotifications]);

  // Apply appearance attributes to document root
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.density = settings.appearance?.density || 'comfortable';
    root.dataset.surface = settings.appearance?.surfaceStyle || 'deep-navy';
    root.dataset.reducedMotion = String(Boolean(settings.appearance?.reducedMotion));
  }, [settings.appearance]);

  // Check authentication status on startup, register SW & unlock mobile audio on first tap
  useEffect(() => {
    initMobileAudioUnlock();
    registerServiceWorker();
    api
      .authStatus()
      .then((res) => {
        setAuthState({
          loading: false,
          configured: Boolean(res.configured),
          lockEnabled: res.lockEnabled !== false,
          authenticated: Boolean(res.authenticated),
          hasUsername: res.hasUsername !== false,
          username: res.username || '',
          profileName: res.profileName || 'Personal Workspace',
        });
      })
      .catch(() => {
        setAuthState({
          loading: false,
          configured: true,
          lockEnabled: true,
          authenticated: false,
          username: '',
          profileName: 'Personal Workspace',
        });
      });

    const onUnauthorized = () => {
      setAuthState((prev) => ({ ...prev, authenticated: false }));
    };
    window.addEventListener('suzaini:unauthorized', onUnauthorized);
    return () => window.removeEventListener('suzaini:unauthorized', onUnauthorized);
  }, []);

  // Load workspace data once authenticated
  useEffect(() => {
    if (!authState.loading && authState.authenticated) {
      refreshBootstrap();
    }
  }, [authState.loading, authState.authenticated, refreshBootstrap]);

  // Real-time Socket.IO connection
  useEffect(() => {
    if (!authState.authenticated) return undefined;

    const socket = getSocket();

    const onConnect = () => {
      setSocketConnected(true);
      refreshCounts();
      refreshNotifications();
    };
    const onDisconnect = () => setSocketConnected(false);

    const onNewNotification = ({ notification, unreadCount: nextUnread }) => {
      if (!notification || !notification._id) return;
      if (seenNotifIdsRef.current.has(notification._id)) return;
      seenNotifIdsRef.current.add(notification._id);

      setNotifications((prev) => [notification, ...prev.filter((n) => n._id !== notification._id)].slice(0, 80));
      if (typeof nextUnread === 'number') setUnreadCount(nextUnread);
      else setUnreadCount((c) => c + 1);

      const s = settingsRef.current;
      if (s?.notifications?.soundEnabled !== false) {
        playNotificationSound(notification.type);
      }

      pushToast({
        id: notification._id,
        title: notification.title,
        message: notification.message,
        type: notification.type,
        taskId: notification.taskId,
      });

      const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
      const isUrgent =
        notification.type === 'reminder_due' ||
        notification.type === 'deadline_approaching' ||
        notification.type === 'task_overdue';

      if (s?.notifications?.browserPushEnabled !== false && (document.hidden || (isMobile && isUrgent))) {
        showBrowserNotification(
          notification.title,
          notification.message,
          notification.taskId ? `/tasks/${notification.taskId}` : '/notifications',
          notification.type
        );
      }
    };

    const onNotificationUpdated = ({ notification, unreadCount: nextUnread }) => {
      setNotifications((prev) =>
        prev.map((n) => (n._id === notification._id ? notification : n))
      );
      if (typeof nextUnread === 'number') setUnreadCount(nextUnread);
    };

    const onNotificationReadAll = () => {
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    };

    const onNotificationDeleted = ({ id, unreadCount: nextUnread }) => {
      setNotifications((prev) => prev.filter((n) => n._id !== id));
      if (typeof nextUnread === 'number') setUnreadCount(nextUnread);
    };

    const onNotificationCleared = () => {
      setNotifications([]);
      setUnreadCount(0);
    };

    const onTaskChanged = () => {
      refreshCounts();
      bumpDataVersion();
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('notification:new', onNewNotification);
    socket.on('notification:updated', onNotificationUpdated);
    socket.on('notification:readAll', onNotificationReadAll);
    socket.on('notification:deleted', onNotificationDeleted);
    socket.on('notification:cleared', onNotificationCleared);
    socket.on('task:created', onTaskChanged);
    socket.on('task:updated', onTaskChanged);
    socket.on('task:deleted', onTaskChanged);
    socket.on('task:overdue', onTaskChanged);

    if (socket.connected) setSocketConnected(true);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('notification:new', onNewNotification);
      socket.off('notification:updated', onNotificationUpdated);
      socket.off('notification:readAll', onNotificationReadAll);
      socket.off('notification:deleted', onNotificationDeleted);
      socket.off('notification:cleared', onNotificationCleared);
      socket.off('task:created', onTaskChanged);
      socket.off('task:updated', onTaskChanged);
      socket.off('task:deleted', onTaskChanged);
      socket.off('task:overdue', onTaskChanged);
    };
  }, [authState.authenticated, pushToast, refreshCounts, refreshNotifications, bumpDataVersion]);

  const openTaskModal = useCallback((task = null, initialValues = null) => {
    setTaskModalState({ open: true, task, initialValues });
  }, []);

  const closeTaskModal = useCallback(() => {
    setTaskModalState({ open: false, task: null, initialValues: null });
  }, []);

  const setupAccount = useCallback(async (payload) => {
    const res = await api.authSetup(payload);
    setAuthToken(res.token);
    setAuthState({
      loading: false,
      configured: true,
      lockEnabled: true,
      authenticated: true,
      username: res.username || payload.username,
      profileName: res.profileName || payload.profileName || 'Personal Workspace',
    });
    return res;
  }, []);

  const loginWorkspace = useCallback(async (payload) => {
    const res = await api.authLogin(payload);
    setAuthToken(res.token);
    setAuthState((prev) => ({
      ...prev,
      configured: true,
      lockEnabled: true,
      authenticated: true,
      username: res.username || prev.username,
      profileName: res.profileName || prev.profileName,
    }));
    return res;
  }, []);

  const logoutWorkspace = useCallback(() => {
    setAuthToken('');
    setAuthState((prev) => ({ ...prev, authenticated: false }));
  }, []);

  const unlockWorkspace = loginWorkspace;
  const lockNow = logoutWorkspace;

  const toggleNotificationSound = useCallback(async () => {
    const current = settingsRef.current;
    const nextEnabled = !(current?.notifications?.soundEnabled !== false);
    const updatedNotifications = {
      ...current.notifications,
      soundEnabled: nextEnabled,
    };
    setSettings((prev) => ({ ...prev, notifications: updatedNotifications }));
    if (nextEnabled) {
      playNotificationSound('system');
    }
    try {
      const res = await api.updateSettings({ notifications: updatedNotifications });
      if (res?.settings) setSettings(res.settings);
    } catch {
      // Keep local toggle responsive even on brief network hiccup
    }
  }, []);

  const value = useMemo(
    () => ({
      authState,
      setAuthState,
      setupAccount,
      loginWorkspace,
      logoutWorkspace,
      unlockWorkspace,
      lockNow,
      settings,
      setSettings,
      refreshSettings,
      toggleNotificationSound,
      categories,
      refreshCategories,
      taskCounts,
      refreshCounts,
      notifications,
      unreadCount,
      refreshNotifications,
      socketConnected,
      toasts,
      pushToast,
      dismissToast,
      dataVersion,
      bumpDataVersion,
      taskModalState,
      openTaskModal,
      closeTaskModal,
      refreshBootstrap,
    }),
    [
      authState,
      setupAccount,
      loginWorkspace,
      logoutWorkspace,
      unlockWorkspace,
      lockNow,
      settings,
      refreshSettings,
      toggleNotificationSound,
      categories,
      refreshCategories,
      taskCounts,
      refreshCounts,
      notifications,
      unreadCount,
      refreshNotifications,
      socketConnected,
      toasts,
      pushToast,
      dismissToast,
      dataVersion,
      bumpDataVersion,
      taskModalState,
      openTaskModal,
      closeTaskModal,
      refreshBootstrap,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
