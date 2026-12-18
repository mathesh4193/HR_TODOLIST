require('dotenv').config();
const http = require('http');
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');

const { connectDB } = require('./config/db');
const { initSocket } = require('./services/socketService');
const { initWebPush } = require('./services/webPushService');
const { startReminderScheduler, stopReminderScheduler } = require('./services/reminderScheduler');
const { optionalAuthLock } = require('./middleware/auth');
const { apiLimiter } = require('./middleware/rateLimiter');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const { UPLOAD_DIR } = require('./middleware/upload');

const authRoutes = require('./routes/auth');
const taskRoutes = require('./routes/tasks');
const categoryRoutes = require('./routes/categories');
const notificationRoutes = require('./routes/notifications');
const analyticsRoutes = require('./routes/analytics');
const settingsRoutes = require('./routes/settings');
const backupRoutes = require('./routes/backup');

const PORT = parseInt(process.env.PORT || '5000', 10);
const CLIENT_ORIGINS = (process.env.CLIENT_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const app = express();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || CLIENT_ORIGINS.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, true); // allow local LAN mobile access for personal use
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Health check (always public)
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
  });
});

// Rate limit API routes
app.use('/api', apiLimiter);

// Auth routes remain accessible even when workspace lock is enabled
app.use('/api/auth', authRoutes);

// Uploaded attachments
app.use('/uploads', express.static(UPLOAD_DIR));

// Protected workspace routes (open by default, JWT-enforced when user enables lock)
app.use('/api/tasks', optionalAuthLock, taskRoutes);
app.use('/api/categories', optionalAuthLock, categoryRoutes);
app.use('/api/notifications', optionalAuthLock, notificationRoutes);
app.use('/api/analytics', optionalAuthLock, analyticsRoutes);
app.use('/api/settings', optionalAuthLock, settingsRoutes);
app.use('/api/backup', optionalAuthLock, backupRoutes);

// Serve built frontend in production if present
const clientDistDir = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next();
    }
    return res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

app.use(notFoundHandler);
app.use(errorHandler);

const httpServer = http.createServer(app);
initSocket(httpServer, CLIENT_ORIGINS);

async function bootstrap() {
  try {
    await connectDB();
    await initWebPush();
    startReminderScheduler();

    httpServer.listen(PORT, () => {
      console.log(`[Suzaini Server] Listening on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('[Suzaini Server] Startup failed:', err.message);
    process.exit(1);
  }
}

process.on('SIGINT', async () => {
  stopReminderScheduler();
  await mongoose.disconnect();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  stopReminderScheduler();
  await mongoose.disconnect();
  process.exit(0);
});

bootstrap();
