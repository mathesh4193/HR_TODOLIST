# SUZAINI — Personal To-Do List & Work Management Web Application

A single-user Personal Productivity & Work Management Web Application backed by **MongoDB**, **Express.js**, **React.js**, **Socket.IO**, **Recharts**, and **Web Push** notifications.

## Architecture

- **`server/`** — Node.js + Express REST API, Mongoose models (`Task`, `Notification`, `Category`, `TaskActivity`, `ReminderLog`, `Settings`), Socket.IO real-time engine, `node-cron` reminder & deadline scheduler, Web Push VAPID delivery, Multer attachment validation, Helmet/CORS/rate-limiting, and optional JWT workspace passcode lock.
- **`client/`** — React + Vite SPA with lazy-loaded pages, responsive desktop sidebar + mobile drawer + bottom navigation, Recharts analytics, drag-and-drop interactive calendar, Web Audio chime, Service Worker Web Push (`/sw.js`), and the Premium Blue Palette design system.

## Prerequisites

- Node.js 18+
- MongoDB Server (local `mongodb://127.0.0.1:27017` or MongoDB Atlas connection string)

## Quick Start

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```

2. **Configure environment variables:**
   Copy `server/.env.example` to `server/.env` and set your `MONGODB_URI` and `JWT_SECRET`.
   *(VAPID keys for Web Push are auto-generated and stored in MongoDB if left blank, or you can provide your own `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`.)*

3. **Run in development:**
   - Terminal 1 (Backend API + Socket.IO + Reminder Scheduler on port `5000`):
     ```bash
     npm run dev:server
     ```
   - Terminal 2 (Frontend Vite dev server on port `5173`):
     ```bash
     npm run dev:client
     ```
   Open `http://localhost:5173` on desktop or your LAN IP on mobile.

4. **Production build:**
   ```bash
   npm run build
   npm start
   ```
   When `client/dist` exists, Express serves the built frontend directly on `http://localhost:5000`.

## Database Backup Recommendations

- Use **Settings → Backup, Export & Restore** inside the app to export CSV, full JSON backups, or Markdown productivity reports at any time.
- For automated infrastructure backups, schedule `mongodump --uri="$MONGODB_URI" --out=/backups/$(date +%F)` or enable MongoDB Atlas continuous cloud backups.
