import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  LayoutDashboard,
  CheckSquare,
  CalendarDays,
  CalendarClock,
  ListTodo,
  Clock,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  PauseCircle,
  BarChart3,
  Bell,
  Settings,
  Search,
  Plus,
  Menu,
  X,
  Compass,
  LogOut,
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import NotificationBell from './NotificationBell';
import TaskModal from './TaskModal';

export default function AppLayout({ children }) {
  const {
    taskCounts,
    unreadCount,
    settings,
    socketConnected,
    openTaskModal,
    toasts,
    dismissToast,
    authState,
    logoutWorkspace,
  } = useApp();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  // Global search debounce
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return undefined;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await api.getTasks({ q, limit: 6 });
        setSearchResults(res.tasks || []);
        setSearchOpen(true);
      } catch {
        setSearchResults([]);
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setSearchOpen(false);
      navigate(`/tasks/all?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const navGroups = [
    {
      label: 'Workspace',
      items: [
        { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
        { to: '/tasks/my', label: 'My Tasks', icon: CheckSquare, count: taskCounts.my },
        { to: '/tasks/today', label: 'Today', icon: CalendarDays, count: taskCounts.today },
        { to: '/tasks/upcoming', label: 'Upcoming', icon: CalendarClock, count: taskCounts.upcoming },
        { to: '/tasks/all', label: 'All Tasks', icon: ListTodo, count: taskCounts.all },
      ],
    },
    {
      label: 'By Status',
      items: [
        { to: '/tasks/pending', label: 'Pending', icon: Clock, count: taskCounts.pending },
        { to: '/tasks/in-progress', label: 'In Progress', icon: Loader2, count: taskCounts.inProgress },
        { to: '/tasks/completed', label: 'Completed', icon: CheckCircle2, count: taskCounts.completed },
        { to: '/tasks/overdue', label: 'Overdue', icon: AlertTriangle, count: taskCounts.overdue, danger: true },
        { to: '/tasks/on-hold', label: 'On Hold', icon: PauseCircle, count: taskCounts.onHold },
      ],
    },
    {
      label: 'Insights & System',
      items: [
        { to: '/calendar', label: 'Calendar', icon: CalendarDays },
        { to: '/analytics', label: 'Analytics', icon: BarChart3 },
        { to: '/notifications', label: 'Notifications', icon: Bell, count: unreadCount, danger: unreadCount > 0 },
        { to: '/settings', label: 'Settings', icon: Settings },
      ],
    },
  ];

  const todayFormatted = dayjs().format(settings.dateFormat || 'MMM D, YYYY');
  const initials = (settings.profile?.name || 'PW')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-shell">
      {/* Mobile Sidebar Backdrop */}
      <div
        className={`sidebar-backdrop ${drawerOpen ? 'open' : ''}`}
        onClick={() => setDrawerOpen(false)}
      />

      {/* Left Sidebar */}
      <aside className={`sidebar ${drawerOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <NavLink to="/" className="brand-mark">
            <div className="brand-icon">
              <Compass size={20} />
            </div>
            <div>
              <div className="brand-title">SUZAINI</div>
              <div className="brand-subtitle">Personal Work Suite</div>
            </div>
          </NavLink>
          <button
            type="button"
            className="mobile-menu-btn"
            style={{ background: 'rgba(255,255,255,0.12)', border: 'none', width: 32, height: 32 }}
            onClick={() => setDrawerOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={16} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {navGroups.map((group) => (
            <div key={group.label} className="nav-group">
              <div className="nav-group-label">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                  >
                    <span className="nav-item-left">
                      <Icon size={16} />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.count === 'number' && item.count > 0 && (
                      <span className={`nav-count ${item.danger ? 'danger' : ''}`}>
                        {item.count}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="connection-pill">
            <span className={`status-dot ${socketConnected ? '' : 'offline'}`} />
            <span>{socketConnected ? 'Real-time Sync Active' : 'Reconnecting...'}</span>
          </div>
          {authState.lockEnabled && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={logoutWorkspace}
            >
              <LogOut size={14} /> Sign Out
            </button>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="main-wrapper">
        {/* Top Navigation Bar */}
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={19} />
            </button>

            <form className="global-search" ref={searchRef} onSubmit={handleSearchSubmit}>
              <Search size={16} className="global-search-icon" />
              <input
                type="search"
                className="global-search-input"
                placeholder="Search tasks, notes, categories..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => searchResults.length > 0 && setSearchOpen(true)}
                aria-label="Global search"
              />
              {searchOpen && searchQuery.trim() && (
                <div className="search-dropdown">
                  {searchResults.length === 0 ? (
                    <div style={{ padding: '14px 16px', color: 'var(--muted-text)', fontSize: 13 }}>
                      No matching tasks found for "{searchQuery}".
                    </div>
                  ) : (
                    <>
                      {searchResults.map((t) => (
                        <button
                          key={t._id}
                          type="button"
                          className="search-result-item"
                          onClick={() => {
                            setSearchOpen(false);
                            setSearchQuery('');
                            navigate(`/tasks/${t._id}`);
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontWeight: 600,
                                fontSize: 13,
                                color: 'var(--white)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {t.title}
                            </div>
                            <div style={{ fontSize: 11.5, color: 'var(--muted-text)' }}>
                              {t.category} · {t.status}
                            </div>
                          </div>
                          <span className={`badge badge-priority-${t.priority}`}>{t.priority}</span>
                        </button>
                      ))}
                      <button
                        type="submit"
                        className="search-result-item"
                        style={{ justifyContent: 'center', color: 'var(--periwinkle)', fontWeight: 600, fontSize: 12.5 }}
                      >
                        View all results for "{searchQuery}"
                      </button>
                    </>
                  )}
                </div>
              )}
            </form>
          </div>

          <div className="topbar-right">
            <div className="date-chip">
              <CalendarDays size={14} color="#8499EB" />
              <span>{todayFormatted}</span>
            </div>

            <button
              type="button"
              className="btn btn-primary topbar-quick-add"
              onClick={() => openTaskModal(null)}
            >
              <Plus size={16} />
              <span className="quick-add-label">Quick Add Task</span>
            </button>

            <NotificationBell />

            {authState.lockEnabled && (
              <button
                type="button"
                className="icon-btn"
                title="Sign Out"
                aria-label="Sign Out"
                onClick={logoutWorkspace}
              >
                <LogOut size={16} />
              </button>
            )}

            <button
              type="button"
              className="profile-chip"
              onClick={() => navigate('/settings')}
              title="Workspace Settings"
            >
              <div className="profile-avatar">{initials}</div>
              <span className="profile-name">{settings.profile?.name || 'Personal'}</span>
            </button>
          </div>
        </header>

        {/* Active Page */}
        <main className="page-container">{children}</main>
      </div>

      {/* Mobile Sticky Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        <NavLink to="/" end className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
          <LayoutDashboard size={19} />
          <span>Home</span>
        </NavLink>
        <NavLink to="/tasks/today" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
          <CalendarDays size={19} />
          <span>Today</span>
        </NavLink>
        <button
          type="button"
          className="mobile-fab"
          aria-label="Quick add task"
          onClick={() => openTaskModal(null)}
        >
          <Plus size={22} />
        </button>
        <NavLink to="/tasks/my" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
          <CheckSquare size={19} />
          <span>Tasks</span>
        </NavLink>
        <NavLink to="/calendar" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
          <CalendarClock size={19} />
          <span>Calendar</span>
        </NavLink>
      </nav>

      {/* Global Task Create/Edit Modal */}
      <TaskModal />

      {/* Live Toast Stack */}
      <div className="toast-stack" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className="toast">
            <Bell size={16} color="#8499EB" style={{ marginTop: 2, flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 13 }}>{toast.title}</div>
              <div style={{ fontSize: 12.5, color: 'var(--silver-grey)', marginTop: 2 }}>
                {toast.message}
              </div>
              {toast.taskId && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ height: 24, padding: '0 4px', marginTop: 4, color: 'var(--periwinkle)' }}
                  onClick={() => {
                    dismissToast(toast.id);
                    navigate(`/tasks/${toast.taskId}`);
                  }}
                >
                  Open Task
                </button>
              )}
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ height: 24, width: 24, padding: 0 }}
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
