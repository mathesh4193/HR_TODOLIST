const jwt = require('jsonwebtoken');
const Settings = require('../models/Settings');

const JWT_SECRET = process.env.JWT_SECRET || 'suzaini-local-dev-secret-change-in-production';

async function optionalAuthLock(req, res, next) {
  try {
    const settings = await Settings.findOne({ key: 'personal_workspace' }).select('security').lean();

    const hasCredentials = Boolean(settings?.security?.isConfigured || settings?.security?.passcodeHash);

    // Only allow open access if credentials were set up and the owner explicitly disabled login
    if (hasCredentials && settings.security.lockEnabled === false) {
      return next();
    }

    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      return res.status(401).json({
        error: 'Authentication required. Please sign in to continue.',
        code: 'AUTH_REQUIRED',
      });
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      req.user = decoded;
      return next();
    } catch {
      return res.status(401).json({
        error: 'Session expired or invalid token. Please sign in again.',
        code: 'INVALID_TOKEN',
      });
    }
  } catch (err) {
    return next(err);
  }
}

function signPersonalToken(username = 'owner', rememberMe = true) {
  return jwt.sign(
    { scope: 'personal_owner', username },
    JWT_SECRET,
    { expiresIn: rememberMe ? '30d' : '24h' }
  );
}

module.exports = { optionalAuthLock, signPersonalToken, JWT_SECRET };
