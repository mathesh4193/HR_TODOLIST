const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Settings = require('../models/Settings');
const { optionalAuthLock, signPersonalToken, JWT_SECRET } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

// GET /api/auth/status
router.get('/status', async (req, res, next) => {
  try {
    let settings = await Settings.findOne({ key: 'personal_workspace' }).select('security profile').lean();
    if (!settings) {
      settings = await Settings.create({ key: 'personal_workspace' });
    }

    const hasHash = Boolean(settings.security?.passcodeHash);
    const configured = Boolean(settings.security?.isConfigured || hasHash);
    // Require setup/login by default unless owner configured credentials and explicitly disabled lock
    const lockEnabled = configured ? settings.security?.lockEnabled !== false : true;
    let authenticated = !lockEnabled;

    if (lockEnabled) {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
      if (token) {
        try {
          jwt.verify(token, JWT_SECRET);
          authenticated = configured;
        } catch {
          authenticated = false;
        }
      }
    }

    res.json({
      configured,
      lockEnabled,
      authenticated,
      hasUsername: Boolean(settings.security?.username),
      username: authenticated ? (settings.security?.username || '') : '',
      profileName: settings.profile?.name || 'Personal Workspace',
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/setup - One-time personal account creation for single owner
router.post('/setup', authLimiter, async (req, res, next) => {
  try {
    const { username, password, profileName } = req.body;

    let settings = await Settings.findOne({ key: 'personal_workspace' });
    if (!settings) {
      settings = await Settings.create({ key: 'personal_workspace' });
    }

    if (settings.security?.isConfigured || settings.security?.passcodeHash) {
      return res.status(403).json({
        error: 'Personal account is already configured. Please sign in.',
      });
    }

    const cleanUser = String(username || '').trim();
    const cleanPass = String(password || '').trim();

    if (cleanUser.length < 3) {
      return res.status(400).json({ error: 'Username or email must be at least 3 characters.' });
    }
    if (cleanPass.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const hash = await bcrypt.hash(cleanPass, 10);
    settings.security = {
      isConfigured: true,
      lockEnabled: true,
      username: cleanUser,
      passcodeHash: hash,
    };

    if (profileName && String(profileName).trim()) {
      settings.profile.name = String(profileName).trim().slice(0, 80);
    }

    await settings.save();

    const token = signPersonalToken(cleanUser, true);
    res.status(201).json({
      configured: true,
      lockEnabled: true,
      authenticated: true,
      username: cleanUser,
      profileName: settings.profile?.name || 'Personal Workspace',
      token,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login - Sign in to personal workspace
router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const { username, password, passcode, rememberMe = true } = req.body;
    const rawPassword = String(password ?? passcode ?? '').trim();
    const rawUsername = String(username || '').trim();

    const settings = await Settings.findOne({ key: 'personal_workspace' });
    if (!settings || (!settings.security?.isConfigured && !settings.security?.passcodeHash)) {
      return res.status(400).json({
        error: 'No login account has been set up yet. Please create your personal login first.',
        code: 'NOT_CONFIGURED',
      });
    }

    if (settings.security.lockEnabled === false) {
      const token = signPersonalToken(settings.security.username || 'owner', rememberMe);
      return res.json({
        authenticated: true,
        username: settings.security.username || 'owner',
        token,
      });
    }

    // If a username is saved, verify it case-insensitively
    const savedUser = (settings.security.username || '').trim();
    if (savedUser && rawUsername.toLowerCase() !== savedUser.toLowerCase()) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const valid = await bcrypt.compare(rawPassword, settings.security.passcodeHash || '');
    if (!valid) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const token = signPersonalToken(savedUser || 'owner', Boolean(rememberMe));
    res.json({
      authenticated: true,
      configured: true,
      lockEnabled: true,
      username: savedUser || 'owner',
      profileName: settings.profile?.name || 'Personal Workspace',
      token,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/auth/credentials - Change username or password (authenticated owner only)
router.put('/credentials', authLimiter, optionalAuthLock, async (req, res, next) => {
  try {
    const { currentPassword, newUsername, newPassword } = req.body;
    const settings = await Settings.findOne({ key: 'personal_workspace' });
    if (!settings || !settings.security?.passcodeHash) {
      return res.status(400).json({ error: 'Login account is not configured yet.' });
    }

    const valid = await bcrypt.compare(
      String(currentPassword || '').trim(),
      settings.security.passcodeHash
    );
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    if (newUsername !== undefined && String(newUsername).trim()) {
      const cleanUser = String(newUsername).trim();
      if (cleanUser.length < 3) {
        return res.status(400).json({ error: 'Username must be at least 3 characters.' });
      }
      settings.security.username = cleanUser;
    }

    if (newPassword !== undefined && String(newPassword).trim()) {
      const cleanPass = String(newPassword).trim();
      if (cleanPass.length < 6) {
        return res.status(400).json({ error: 'New password must be at least 6 characters.' });
      }
      settings.security.passcodeHash = await bcrypt.hash(cleanPass, 10);
    }

    settings.security.isConfigured = true;
    settings.security.lockEnabled = true;
    await settings.save();

    const token = signPersonalToken(settings.security.username || 'owner', true);
    res.json({
      updated: true,
      username: settings.security.username,
      token,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/enable - Legacy/quick enable with passcode
router.post('/enable', authLimiter, async (req, res, next) => {
  try {
    const { passcode, username } = req.body;
    if (!passcode || String(passcode).trim().length < 4) {
      return res.status(400).json({ error: 'Password must be at least 4 characters long' });
    }

    let settings = await Settings.findOne({ key: 'personal_workspace' });
    if (!settings) settings = await Settings.create({ key: 'personal_workspace' });

    const hash = await bcrypt.hash(String(passcode).trim(), 10);
    settings.security = {
      isConfigured: true,
      lockEnabled: true,
      username: String(username || settings.security?.username || 'owner').trim(),
      passcodeHash: hash,
    };
    await settings.save();

    const token = signPersonalToken(settings.security.username, true);
    res.json({ lockEnabled: true, configured: true, username: settings.security.username, token });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/disable - Disable login requirement after verifying current password
router.post('/disable', authLimiter, optionalAuthLock, async (req, res, next) => {
  try {
    const { passcode, password } = req.body;
    const settings = await Settings.findOne({ key: 'personal_workspace' });
    if (!settings || !settings.security?.lockEnabled) {
      return res.json({ lockEnabled: false });
    }

    const valid = await bcrypt.compare(
      String(password ?? passcode ?? '').trim(),
      settings.security.passcodeHash || ''
    );
    if (!valid) {
      return res.status(401).json({ error: 'Incorrect password' });
    }

    settings.security.lockEnabled = false;
    await settings.save();

    res.json({ lockEnabled: false });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
