import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import AppLayout from './components/AppLayout';
import LockScreen from './components/LockScreen';

const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const TasksPage = lazy(() => import('./pages/TasksPage'));
const CreateTaskPage = lazy(() => import('./pages/CreateTaskPage'));
const TaskDetailPage = lazy(() => import('./pages/TaskDetailPage'));
const CalendarPage = lazy(() => import('./pages/CalendarPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));

function PageLoader() {
  return (
    <div style={{ display: 'grid', placeItems: 'center', minHeight: 300 }}>
      <div className="spinner" />
    </div>
  );
}

function AuthenticatedApp() {
  const { authState } = useApp();

  if (authState.loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <div className="spinner" />
      </div>
    );
  }

  if (authState.lockEnabled && !authState.authenticated) {
    return <LockScreen />;
  }

  return (
    <AppLayout>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/tasks/my" element={<TasksPage view="my" />} />
          <Route path="/tasks/today" element={<TasksPage view="today" />} />
          <Route path="/tasks/upcoming" element={<TasksPage view="upcoming" />} />
          <Route path="/tasks/all" element={<TasksPage view="all" />} />
          <Route path="/tasks/pending" element={<TasksPage view="pending" />} />
          <Route path="/tasks/in-progress" element={<TasksPage view="in-progress" />} />
          <Route path="/tasks/completed" element={<TasksPage view="completed" />} />
          <Route path="/tasks/overdue" element={<TasksPage view="overdue" />} />
          <Route path="/tasks/on-hold" element={<TasksPage view="on-hold" />} />
          <Route path="/tasks/new" element={<CreateTaskPage />} />
          <Route path="/tasks/:id" element={<TaskDetailPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AppLayout>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AuthenticatedApp />
      </AppProvider>
    </BrowserRouter>
  );
}
