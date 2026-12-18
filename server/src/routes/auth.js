const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Settings = require('../models/Settings');
const { signPersonalToken, JWT_SECRET } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

// GET /api/auth/status
router.get('/status', async (req, res, next) => {
  try {
    let settings = await Settings.findOne({ key: 'personal_workspace' }).select('security profile').lean();
    if (!settings) {
      settings = await Settings.create({ key: 'personal_workspace' });
    }

    const lockEnabled = Boolean(settings.security?.lockEnabled);
    let authenticated = !lockEnabled;

    if (lockEnabled) {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
      if (token) {
        try {
          jwt.verify(token, JWT_SECRET);
          authenticated = true;
        } catch {
          authenticated = false;
        }
      }
    }

    res.json({
      lockEnabled,
      authenticated,
      profileName: settings.profile?.name || 'Personal Workspace',
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/enable - Enable JWT lock with personal passcode
router.post('/enable', authLimiter, async (req, res, next) => {
  try {
    const { passcode } = req.body;
    if (!passcode || String(passcode).trim().length < 4) {
      return res.status(400).json({ error: 'Passcode must be at least 4 characters long' });
    }

    let settings = await Settings.findOne({ key: 'personal_workspace' });
    if (!settings) settings = await Settings.create({ key: 'personal_workspace' });

    const hash = await bcrypt.hash(String(passcode).trim(), 10);
    settings.security = {
      lockEnabled: true,
      passcodeHash: hash,
    };
    await settings.save();

    const token = signPersonalToken();
    res.json({ lockEnabled: true, token });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/disable - Disable JWT lock after verifying current passcode
router.post('/disable', authLimiter, async (req, res, next) => {
  try {
    const { passcode } = req.body;
    const settings = await Settings.findOne({ key: 'personal_workspace' });
    if (!settings || !settings.security?.lockEnabled) {
      return res.json({ lockEnabled: false });
    }

    const valid = await bcrypt.compare(String(passcode || '').trim(), settings.security.passcodeHash || '');
    if (!valid) {
      return res.status(401).json({ error: 'Incorrect passcode' });
    }

    settings.security = { lockEnabled: false, passcodeHash: '' };
    await settings.save();

    res.json({ lockEnabled: false });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login - Unlock workspace
router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const { passcode } = req.body;
    const settings = await Settings.findOne({ key: 'personal_workspace' });
    if (!settings || !settings.security?.lockEnabled) {
      return res.json({ authenticated: true, token: signPersonalToken() });
    }

    const valid = await bcrypt.compare(String(passcode || '').trim(), settings.security.passcodeHash || '');
    if (!valid) {
      return res.status(401).json({ error: 'Invalid passcode. Please try again.' });
    }

    const token = signPersonalToken();
    res.json({ authenticated: true, token });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
