import React, { useEffect, useState } from 'react';
import {
  Save,
  Bell,
  Volume2,
  Palette,
  Clock,
  Tag,
  Plus,
  Trash2,
  Edit3,
  Download,
  Upload,
  Shield,
  FileSpreadsheet,
  FileJson,
  FileText,
  Check,
  X,
} from 'lucide-react';
import { api, setAuthToken } from '../services/api';
import { useApp } from '../context/AppContext';
import { playNotificationSound } from '../services/sound';
import {
  getBrowserNotificationPermission,
  requestBrowserAndPushPermission,
} from '../services/push';
import ConfirmModal from '../components/ConfirmModal';

const COLOR_SWATCHES = ['#8499EB', '#1562BC', '#A18BEE', '#7775E7', '#38BDF8', '#34D399', '#60A5FA', '#B5C0D2'];

export default function SettingsPage() {
  const {
    settings,
    setSettings,
    categories,
    refreshCategories,
    refreshCounts,
    bumpDataVersion,
    pushToast,
    authState,
    setAuthState,
  } = useApp();

  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [browserPerm, setBrowserPerm] = useState(getBrowserNotificationPermission());

  // Category CRUD state
  const [newCat, setNewCat] = useState({ name: '', description: '', color: '#8499EB' });
  const [editingCatId, setEditingCatId] = useState(null);
  const [editingCatData, setEditingCatData] = useState({ name: '', description: '', color: '#8499EB' });
  const [deleteCatTarget, setDeleteCatTarget] = useState(null);

  // Personal JWT Lock state
  const [passcodeInput, setPasscodeInput] = useState('');
  const [lockBusy, setLockBusy] = useState(false);

  // Import state
  const [importPayload, setImportPayload] = useState(null);
  const [importMode, setImportMode] = useState('merge');
  const [importConfirmOpen, setImportConfirmOpen] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateSettings(form);
      setSettings(res.settings);
      pushToast({ title: 'Settings Saved', message: 'Preferences persisted to MongoDB.' });
    } catch (err) {
      pushToast({ title: 'Save Failed', message: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleRequestBrowserPush = async () => {
    const res = await requestBrowserAndPushPermission();
    setBrowserPerm(res.permission);
    pushToast({
      title: res.permission === 'granted' ? 'Browser Notifications Active' : 'Permission Updated',
      message:
        res.permission === 'granted'
          ? res.pushSubscribed
            ? 'Subscribed for background Web Push alerts.'
            : 'Browser alerts granted.'
          : `Status: ${res.permission}`,
    });
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!newCat.name.trim()) return;
    try {
      await api.createCategory(newCat);
      setNewCat({ name: '', description: '', color: '#8499EB' });
      await refreshCategories();
      pushToast({ title: 'Category Added', message: `"${newCat.name.trim()}" is now available.` });
    } catch (err) {
      pushToast({ title: 'Category Error', message: err.message });
    }
  };

  const handleUpdateCategory = async (id) => {
    try {
      await api.updateCategory(id, editingCatData);
      setEditingCatId(null);
      await refreshCategories();
      bumpDataVersion();
      pushToast({ title: 'Category Updated', message: 'Category changes saved.' });
    } catch (err) {
      pushToast({ title: 'Update Error', message: err.message });
    }
  };

  const handleDeleteCategory = async () => {
    if (!deleteCatTarget) return;
    try {
      await api.deleteCategory(deleteCatTarget._id);
      setDeleteCatTarget(null);
      await refreshCategories();
      bumpDataVersion();
      pushToast({
        title: 'Category Deleted',
        message: `"${deleteCatTarget.name}" removed; existing tasks moved to Other.`,
      });
    } catch (err) {
      pushToast({ title: 'Delete Error', message: err.message });
    }
  };

  const handleToggleLock = async (e) => {
    e.preventDefault();
    if (!passcodeInput.trim()) return;
    setLockBusy(true);
    try {
      if (!authState.lockEnabled) {
        const res = await api.authEnable(passcodeInput.trim());
        setAuthToken(res.token);
        setAuthState((prev) => ({ ...prev, lockEnabled: true, authenticated: true }));
        setSettings((prev) => ({ ...prev, security: { lockEnabled: true } }));
        pushToast({ title: 'Workspace Lock Enabled', message: 'JWT passcode protection is now active.' });
      } else {
        await api.authDisable(passcodeInput.trim());
        setAuthToken('');
        setAuthState((prev) => ({ ...prev, lockEnabled: false, authenticated: true }));
        setSettings((prev) => ({ ...prev, security: { lockEnabled: false } }));
        pushToast({ title: 'Workspace Lock Disabled', message: 'Passcode protection turned off.' });
      }
      setPasscodeInput('');
    } catch (err) {
      pushToast({ title: 'Security Error', message: err.message });
    } finally {
      setLockBusy(false);
    }
  };

  const handleExport = async (endpoint, filename, label) => {
    try {
      await api.downloadExport(endpoint, filename);
      pushToast({ title: `${label} Downloaded`, message: 'Your backup file has been saved locally.' });
    } catch (err) {
      pushToast({ title: 'Export Failed', message: err.message });
    }
  };

  const handleImportFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.tasks)) {
          throw new Error('JSON must contain a valid "tasks" array.');
        }
        setImportPayload(parsed);
        pushToast({
          title: 'Backup File Validated',
          message: `Ready to import ${parsed.tasks.length} task(s).`,
        });
      } catch (err) {
        setImportPayload(null);
        pushToast({ title: 'Invalid Backup File', message: err.message });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const executeImport = async () => {
    if (!importPayload) return;
    setImporting(true);
    try {
      const res = await api.importBackup({
        data: importPayload,
        mode: importMode,
        confirmReplace: importMode === 'replace',
      });
      setImportPayload(null);
      setImportConfirmOpen(false);
      await Promise.all([refreshCategories(), refreshCounts()]);
      bumpDataVersion();
      pushToast({
        title: 'Import Completed',
        message: `Imported ${res.tasksImported} task(s) (${res.mode} mode).`,
      });
    } catch (err) {
      pushToast({ title: 'Import Failed', message: err.message });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">Settings & Data Management</h1>
          <p className="page-subtitle">Personalize appearance, reminders, categories, passcode lock, and MongoDB backups</p>
        </div>
      </div>

      {/* Main Preferences Form */}
      <form onSubmit={handleSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="dashboard-grid">
          {/* Profile & Appearance */}
          <section className="card">
            <h2 className="card-title" style={{ marginBottom: 14 }}>
              <Palette size={16} color="#8499EB" /> Profile & Appearance
            </h2>
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label">Workspace Display Name</label>
                <input
                  className="input"
                  value={form.profile?.name || ''}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, profile: { ...p.profile, name: e.target.value } }))
                  }
                />
              </div>
              <div className="form-field">
                <label className="form-label">Workspace Subtitle</label>
                <input
                  className="input"
                  value={form.profile?.title || ''}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, profile: { ...p.profile, title: e.target.value } }))
                  }
                />
              </div>
              <div className="form-field">
                <label className="form-label">Layout Density</label>
                <select
                  className="select"
                  value={form.appearance?.density || 'comfortable'}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, appearance: { ...p.appearance, density: e.target.value } }))
                  }
                >
                  <option value="comfortable">Comfortable</option>
                  <option value="compact">Compact</option>
                </select>
              </div>
              <div className="form-field">
                <label className="form-label">Surface Palette</label>
                <select
                  className="select"
                  value={form.appearance?.surfaceStyle || 'deep-navy'}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, appearance: { ...p.appearance, surfaceStyle: e.target.value } }))
                  }
                >
                  <option value="deep-navy">Deep Navy (#141C30 / #182336)</option>
                  <option value="midnight-slate">Midnight Slate (#1E293C / #20284D)</option>
                </select>
              </div>
              <div className="form-field full" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>Reduced Motion</div>
                  <div style={{ fontSize: 12, color: 'var(--muted-text)' }}>Minimize animations and transitions</div>
                </div>
                <button
                  type="button"
                  className={`toggle ${form.appearance?.reducedMotion ? 'on' : ''}`}
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      appearance: { ...p.appearance, reducedMotion: !p.appearance?.reducedMotion },
                    }))
                  }
                  aria-label="Toggle reduced motion"
                >
                  <span className="toggle-knob" />
                </button>
              </div>
            </div>
          </section>

          {/* Date, Time & Default Reminders */}
          <section className="card">
            <h2 className="card-title" style={{ marginBottom: 14 }}>
              <Clock size={16} color="#8499EB" /> Date, Time & Default Reminders
            </h2>
            <div className="form-grid">
              <div className="form-field full">
                <label className="form-label">Timezone</label>
                <input
                  className="input"
                  value={form.timezone || ''}
                  onChange={(e) => setForm((p) => ({ ...p, timezone: e.target.value }))}
                  placeholder="e.g., Asia/Kolkata or America/New_York"
                />
              </div>
              <div className="form-field">
                <label className="form-label">Date Format</label>
                <select
                  className="select"
                  value={form.dateFormat || 'MMM D, YYYY'}
                  onChange={(e) => setForm((p) => ({ ...p, dateFormat: e.target.value }))}
                >
                  <option value="MMM D, YYYY">Dec 18, 2026</option>
                  <option value="DD/MM/YYYY">18/12/2026</option>
                  <option value="MM/DD/YYYY">12/18/2026</option>
                  <option value="YYYY-MM-DD">2026-12-18</option>
                </select>
              </div>
              <div className="form-field">
                <label className="form-label">Time Format</label>
                <select
                  className="select"
                  value={form.timeFormat || '12h'}
                  onChange={(e) => setForm((p) => ({ ...p, timeFormat: e.target.value }))}
                >
                  <option value="12h">12-hour (2:30 PM)</option>
                  <option value="24h">24-hour (14:30)</option>
                </select>
              </div>
              <div className="form-field">
                <label className="form-label">Default Task Reminder</label>
                <select
                  className="select"
                  value={form.defaultReminder?.type || '15m_before'}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      defaultReminder: { ...p.defaultReminder, type: e.target.value },
                    }))
                  }
                >
                  <option value="at_start">At task start time</option>
                  <option value="5m_before">5 minutes before</option>
                  <option value="15m_before">15 minutes before</option>
                  <option value="30m_before">30 minutes before</option>
                  <option value="1h_before">1 hour before</option>
                  <option value="1d_before">1 day before</option>
                </select>
              </div>
              <div className="form-field">
                <label className="form-label">Deadline Approaching Window (min)</label>
                <input
                  className="input"
                  type="number"
                  min={5}
                  max={1440}
                  value={form.notifications?.deadlineWarningMinutes ?? 60}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      notifications: {
                        ...p.notifications,
                        deadlineWarningMinutes: Number(e.target.value) || 60,
                      },
                    }))
                  }
                />
              </div>
            </div>
          </section>
        </div>

        {/* Notifications & Sound Preferences */}
        <section className="card">
          <div className="card-header" style={{ flexWrap: 'wrap' }}>
            <div>
              <h2 className="card-title">
                <Bell size={16} color="#A18BEE" /> Notifications, Sound & Web Push
              </h2>
              <p className="card-subtitle">
                Browser Permission Status:{' '}
                <strong style={{ color: browserPerm === 'granted' ? '#6EE7B7' : '#8499EB' }}>
                  {browserPerm}
                </strong>
                {settings.pushSubscriptionCount > 0 && ` · ${settings.pushSubscriptionCount} device(s) subscribed for Web Push`}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => playNotificationSound('reminder_due')}>
                <Volume2 size={14} /> Preview Sound
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleRequestBrowserPush}>
                <Bell size={14} /> Enable Browser / Push
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 14 }}>
            {[
              { key: 'enabled', title: 'Master Notifications', desc: 'Generate real-time notifications for task events' },
              { key: 'soundEnabled', title: 'Notification Sound', desc: 'Play subtle chime on incoming alerts' },
              { key: 'browserPushEnabled', title: 'Browser & Web Push', desc: 'Deliver alerts even when tab is inactive or closed' },
              { key: 'overdueAlerts', title: 'Automatic Overdue Alerts', desc: 'Notify when an unfinished task passes due date' },
            ].map((item) => (
              <div
                key={item.key}
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: 'rgba(20, 28, 48, 0.72)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{item.title}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted-text)', marginTop: 2 }}>{item.desc}</div>
                </div>
                <button
                  type="button"
                  className={`toggle ${form.notifications?.[item.key] ? 'on' : ''}`}
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      notifications: {
                        ...p.notifications,
                        [item.key]: !p.notifications?.[item.key],
                      },
                    }))
                  }
                  aria-label={item.title}
                >
                  <span className="toggle-knob" />
                </button>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={15} /> {saving ? 'Saving Preferences...' : 'Save Preferences'}
            </button>
          </div>
        </section>
      </form>

      {/* Custom Category Management */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Tag size={16} color="#8499EB" /> Category Management
            </h2>
            <p className="card-subtitle">Create, edit, or delete personal work categories</p>
          </div>
        </div>

        <form onSubmit={handleCreateCategory} className="filter-row" style={{ marginBottom: 16 }}>
          <input
            className="input"
            style={{ flex: '1 1 180px' }}
            placeholder="New category name (e.g., Side Project)"
            value={newCat.name}
            onChange={(e) => setNewCat((c) => ({ ...c, name: e.target.value }))}
            required
          />
          <input
            className="input"
            style={{ flex: '2 1 220px' }}
            placeholder="Short description (optional)"
            value={newCat.description}
            onChange={(e) => setNewCat((c) => ({ ...c, description: e.target.value }))}
          />
          <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
            {COLOR_SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => setNewCat((c) => ({ ...c, color: swatch }))}
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  background: swatch,
                  border: newCat.color === swatch ? '2px solid #FFFFFF' : '1px solid transparent',
                }}
                aria-label={`Select color ${swatch}`}
              />
            ))}
          </div>
          <button type="submit" className="btn btn-primary btn-sm">
            <Plus size={14} /> Add Category
          </button>
        </form>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))', gap: 10 }}>
          {categories.map((cat) => {
            const isEditing = editingCatId === cat._id;
            return (
              <div
                key={cat._id}
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: 'rgba(20, 28, 48, 0.75)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                {isEditing ? (
                  <>
                    <input
                      className="input"
                      value={editingCatData.name}
                      onChange={(e) => setEditingCatData((d) => ({ ...d, name: e.target.value }))}
                    />
                    <input
                      className="input"
                      value={editingCatData.description}
                      onChange={(e) => setEditingCatData((d) => ({ ...d, description: e.target.value }))}
                      placeholder="Description"
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <input
                        type="color"
                        value={editingCatData.color}
                        onChange={(e) => setEditingCatData((d) => ({ ...d, color: e.target.value }))}
                        style={{ width: 32, height: 28, background: 'transparent', border: 'none' }}
                      />
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => handleUpdateCategory(cat._id)}>
                          <Check size={13} /> Save
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingCatId(null)}>
                          <X size={13} />
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ width: 10, height: 10, borderRadius: '50%', background: cat.color || '#8499EB' }} />
                        <span style={{ fontWeight: 600, fontSize: 13.5 }}>{cat.name}</span>
                        <span className="nav-count">{cat.taskCount || 0}</span>
                      </div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ height: 26, padding: '0 6px' }}
                          onClick={() => {
                            setEditingCatId(cat._id);
                            setEditingCatData({
                              name: cat.name,
                              description: cat.description || '',
                              color: cat.color || '#8499EB',
                            });
                          }}
                          title="Edit category"
                        >
                          <Edit3 size={13} />
                        </button>
                        {cat.name !== 'Other' && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ height: 26, padding: '0 6px', color: '#FCA5A5' }}
                            onClick={() => setDeleteCatTarget(cat)}
                            title="Delete category"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                    {cat.description && (
                      <div style={{ fontSize: 12, color: 'var(--muted-text)' }}>{cat.description}</div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Backup, Export & Personal Security */}
      <div className="dashboard-grid">
        {/* Data Backup & Export */}
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Download size={16} color="#8499EB" /> Backup, Export & Restore
              </h2>
              <p className="card-subtitle">Download permanent copies of your MongoDB tasks or restore from JSON</p>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 18 }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => handleExport('/api/backup/export/csv', 'suzaini-tasks.csv', 'CSV Export')}
            >
              <FileSpreadsheet size={15} color="#34D399" /> Export CSV
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => handleExport('/api/backup/export/json', 'suzaini-backup.json', 'JSON Backup')}
            >
              <FileJson size={15} color="#8499EB" /> Full JSON Backup
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => handleExport('/api/backup/report', 'suzaini-report.md', 'Task Report')}
            >
              <FileText size={15} color="#A18BEE" /> Download Report
            </button>
          </div>

          <div style={{ paddingTop: 14, borderTop: '1px solid var(--border-subtle)' }}>
            <div className="form-label" style={{ marginBottom: 8 }}>Validated JSON Restore / Import</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} /> Select Backup JSON
                <input type="file" accept=".json,application/json" hidden onChange={handleImportFileSelect} />
              </label>

              <select
                className="select"
                style={{ flex: '1 1 200px' }}
                value={importMode}
                onChange={(e) => setImportMode(e.target.value)}
              >
                <option value="merge">Merge (keep existing tasks)</option>
                <option value="replace">Replace all tasks (confirmation required)</option>
              </select>

              {importPayload && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setImportConfirmOpen(true)}
                >
                  Restore {importPayload.tasks.length} Task(s)
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Optional Personal JWT Lock */}
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Shield size={16} color="#A18BEE" /> Personal Passcode Lock (JWT)
              </h2>
              <p className="card-subtitle">
                Status:{' '}
                <strong style={{ color: authState.lockEnabled ? '#6EE7B7' : 'var(--silver-grey)' }}>
                  {authState.lockEnabled ? 'Enabled (JWT Protected)' : 'Disabled (Open Local Access)'}
                </strong>
              </p>
            </div>
          </div>

          <form onSubmit={handleToggleLock} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="form-field">
              <label className="form-label">
                {authState.lockEnabled ? 'Enter current passcode to disable lock' : 'Set a personal passcode (min 4 characters)'}
              </label>
              <input
                type="password"
                className="input"
                placeholder={authState.lockEnabled ? 'Current passcode' : 'Create personal passcode'}
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                minLength={4}
                required
              />
            </div>
            <div>
              <button
                type="submit"
                className={`btn ${authState.lockEnabled ? 'btn-danger' : 'btn-primary'}`}
                disabled={lockBusy}
              >
                {lockBusy
                  ? 'Updating...'
                  : authState.lockEnabled
                    ? 'Disable Passcode Lock'
                    : 'Enable Passcode Lock'}
              </button>
            </div>
          </form>
        </section>
      </div>

      <ConfirmModal
        open={Boolean(deleteCatTarget)}
        title="Delete Category"
        message={
          deleteCatTarget
            ? `Delete "${deleteCatTarget.name}"? Any tasks currently in this category will be safely reassigned to "Other".`
            : ''
        }
        confirmText="Delete Category"
        onConfirm={handleDeleteCategory}
        onCancel={() => setDeleteCatTarget(null)}
      />

      <ConfirmModal
        open={importConfirmOpen}
        title={importMode === 'replace' ? 'Confirm Full Replace Restore' : 'Confirm Backup Import'}
        message={
          importMode === 'replace'
            ? `WARNING: Replace mode will permanently overwrite existing tasks in MongoDB with ${importPayload?.tasks?.length || 0} task(s) from the backup file. Proceed?`
            : `Import ${importPayload?.tasks?.length || 0} task(s) from the selected backup file and merge them with your existing tasks?`
        }
        confirmText={importMode === 'replace' ? 'Yes, Replace Data' : 'Import Tasks'}
        danger={importMode === 'replace'}
        loading={importing}
        onConfirm={executeImport}
        onCancel={() => setImportConfirmOpen(false)}
      />
    </div>
  );
}
