const jwt = require('jsonwebtoken');
const Settings = require('../models/Settings');

const JWT_SECRET = process.env.JWT_SECRET || 'suzaini-local-dev-secret-change-in-production';

async function optionalAuthLock(req, res, next) {
  try {
    const settings = await Settings.findOne({ key: 'personal_workspace' }).select('security').lean();
    if (!settings || !settings.security || !settings.security.lockEnabled) {
      return next();
    }

    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      return res.status(401).json({
        error: 'Workspace is locked. Please unlock with your passcode.',
        code: 'LOCKED',
      });
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      req.user = decoded;
      return next();
    } catch {
      return res.status(401).json({
        error: 'Session expired or invalid token. Please unlock again.',
        code: 'INVALID_TOKEN',
      });
    }
  } catch (err) {
    return next(err);
  }
}

function signPersonalToken() {
  return jwt.sign({ scope: 'personal_owner' }, JWT_SECRET, { expiresIn: '7d' });
}

module.exports = { optionalAuthLock, signPersonalToken, JWT_SECRET };
