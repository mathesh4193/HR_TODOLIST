import React, { useState } from 'react';
import { Compass, Eye, EyeOff, Lock, LogIn, ShieldCheck, User, UserPlus } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function LoginPage() {
  const { authState, loginWorkspace, setupAccount } = useApp();
  const isSetupMode = !authState.configured;

  const [profileName, setProfileName] = useState(authState.profileName || 'SUZAINI Workspace');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (isSetupMode) {
      if (username.trim().length < 3) {
        setError('Username or email must be at least 3 characters.');
        return;
      }
      if (password.trim().length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setLoading(true);
    try {
      if (isSetupMode) {
        await setupAccount({
          username: username.trim(),
          password: password.trim(),
          profileName: profileName.trim() || 'SUZAINI Workspace',
        });
      } else {
        await loginWorkspace({
          username: username.trim(),
          password: password.trim(),
          rememberMe,
        });
      }
    } catch (err) {
      setError(err.message || (isSetupMode ? 'Setup failed.' : 'Invalid username or password.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px 14px',
        background: 'var(--brand-gradient)',
      }}
    >
      <div
        className="card"
        style={{
          width: '100%',
          maxWidth: 430,
          padding: '28px 24px',
          background: 'rgba(20, 28, 48, 0.94)',
          border: '1px solid rgba(132, 153, 235, 0.28)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 12,
          }}
        >
          <div
            className="brand-icon"
            style={{
              width: 54,
              height: 54,
              borderRadius: 14,
              background: 'var(--brand-gradient)',
              boxShadow: '0 8px 22px rgba(16, 34, 89, 0.5)',
            }}
          >
            <Compass size={27} />
          </div>
          <div>
            <h1 style={{ fontSize: 23, fontWeight: 800, letterSpacing: '-0.02em' }}>SUZAINI</h1>
            <p style={{ color: 'var(--silver-grey)', fontSize: 13, marginTop: 4 }}>
              {isSetupMode
                ? 'Create your private single-user login to protect your workspace'
                : `Sign in to ${authState.profileName || 'Personal Workspace'}`}
            </p>
          </div>
        </div>

        {isSetupMode && (
          <div
            style={{
              marginTop: 18,
              padding: '10px 12px',
              borderRadius: 10,
              background: 'rgba(25, 70, 157, 0.24)',
              border: '1px solid rgba(132, 153, 235, 0.28)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 9,
              fontSize: 12.5,
              color: 'var(--silver-grey)',
            }}
          >
            <ShieldCheck size={16} color="#8499EB" style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              One-time personal setup. Once created, public sign-ups are permanently disabled so only you can access your tasks.
            </span>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          {error && (
            <div
              role="alert"
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: 'rgba(248, 113, 113, 0.16)',
                border: '1px solid rgba(248, 113, 113, 0.38)',
                color: '#FCA5A5',
                fontSize: 13,
              }}
            >
              {error}
            </div>
          )}

          {isSetupMode && (
            <div className="form-field">
              <label className="form-label" htmlFor="setup-profile-name">
                Workspace Name
              </label>
              <input
                id="setup-profile-name"
                className="input"
                type="text"
                placeholder="e.g., Suzaini Personal Workspace"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                maxLength={80}
              />
            </div>
          )}

          {(isSetupMode || authState.hasUsername !== false) && (
            <div className="form-field">
              <label className="form-label" htmlFor="auth-username">
                Email or Username
              </label>
              <div style={{ position: 'relative' }}>
                <User
                  size={15}
                  style={{
                    position: 'absolute',
                    left: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--muted-text)',
                  }}
                />
                <input
                  id="auth-username"
                  className="input"
                  style={{ paddingLeft: 36 }}
                  type="text"
                  autoComplete="username"
                  placeholder="Enter your username or email"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  autoFocus
                />
              </div>
            </div>
          )}

          <div className="form-field">
            <label className="form-label" htmlFor="auth-password">
              Password
            </label>
            <div style={{ position: 'relative' }}>
              <Lock
                size={15}
                style={{
                  position: 'absolute',
                  left: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--muted-text)',
                }}
              />
              <input
                id="auth-password"
                className="input"
                style={{ paddingLeft: 36, paddingRight: 40 }}
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                placeholder={isSetupMode ? 'Create password (min 6 characters)' : 'Enter your password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoFocus={!isSetupMode && authState.hasUsername === false}
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                style={{
                  position: 'absolute',
                  right: 6,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: 30,
                  height: 30,
                  display: 'grid',
                  placeItems: 'center',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--muted-text)',
                }}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {isSetupMode ? (
            <div className="form-field">
              <label className="form-label" htmlFor="auth-confirm-password">
                Confirm Password
              </label>
              <input
                id="auth-confirm-password"
                className="input"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
          ) : (
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 13,
                color: 'var(--silver-grey)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                style={{ accentColor: '#1562BC', width: 15, height: 15 }}
              />
              Keep me signed in on this device (30 days)
            </label>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            style={{ height: 42, marginTop: 4 }}
            disabled={loading}
          >
            {isSetupMode ? <UserPlus size={16} /> : <LogIn size={16} />}
            {loading
              ? isSetupMode
                ? 'Creating Account...'
                : 'Signing In...'
              : isSetupMode
                ? 'Create Personal Login'
                : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
