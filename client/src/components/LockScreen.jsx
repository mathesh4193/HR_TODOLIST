import React, { useState } from 'react';
import { Lock, Compass } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function LockScreen() {
  const { authState, unlockWorkspace } = useApp();
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await unlockWorkspace(passcode);
    } catch (err) {
      setError(err.message || 'Incorrect passcode.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 20,
        background: 'var(--brand-gradient)',
      }}
    >
      <div className="card" style={{ width: '100%', maxWidth: 400, padding: 28 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 12 }}>
          <div className="brand-icon" style={{ width: 52, height: 52, background: 'var(--brand-gradient)' }}>
            <Compass size={26} />
          </div>
          <div>
            <h2 style={{ fontSize: 21 }}>{authState.profileName}</h2>
            <p style={{ color: 'var(--silver-grey)', fontSize: 13, marginTop: 4 }}>
              Personal Workspace Locked — Enter your passcode to continue
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} style={{ marginTop: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {error && (
            <div
              style={{
                padding: '9px 12px',
                borderRadius: 8,
                background: 'rgba(248, 113, 113, 0.16)',
                border: '1px solid rgba(248, 113, 113, 0.35)',
                color: '#FCA5A5',
                fontSize: 13,
              }}
            >
              {error}
            </div>
          )}
          <div className="form-field">
            <label className="form-label" htmlFor="unlock-passcode">
              Personal Passcode
            </label>
            <input
              id="unlock-passcode"
              className="input"
              type="password"
              placeholder="Enter your passcode"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              autoFocus
              required
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            <Lock size={15} /> {loading ? 'Unlocking...' : 'Unlock Workspace'}
          </button>
        </form>
      </div>
    </div>
  );
}
