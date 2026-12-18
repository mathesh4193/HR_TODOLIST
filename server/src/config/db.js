const mongoose = require('mongoose');
const Category = require('../models/Category');
const Settings = require('../models/Settings');

const DEFAULT_CATEGORIES = [
  { name: 'Personal', description: 'Personal errands, health, and daily life tasks', color: '#8499EB', isDefault: true },
  { name: 'Development', description: 'Coding, architecture, debugging, and shipping', color: '#1562BC', isDefault: true },
  { name: 'Client Work', description: 'Deliverables, reviews, and client commitments', color: '#A18BEE', isDefault: true },
  { name: 'Meetings', description: 'Scheduled calls, prep notes, and follow-ups', color: '#7775E7', isDefault: true },
  { name: 'Learning', description: 'Courses, reading, skill building, and practice', color: '#3B82F6', isDefault: true },
  { name: 'Research', description: 'Discovery, analysis, benchmarks, and notes', color: '#60A5FA', isDefault: true },
  { name: 'Finance', description: 'Invoices, budgets, bills, and financial planning', color: '#38BDF8', isDefault: true },
  { name: 'Other', description: 'Miscellaneous work and uncategorized items', color: '#B5C0D2', isDefault: true },
];

async function seedDefaults() {
  for (const cat of DEFAULT_CATEGORIES) {
    await Category.updateOne(
      { name: cat.name },
      { $setOnInsert: cat },
      { upsert: true }
    );
  }

  await Settings.updateOne(
    { key: 'personal_workspace' },
    { $setOnInsert: { key: 'personal_workspace' } },
    { upsert: true }
  );
}

async function connectDB() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/suzaini_personal_tasks';

  mongoose.set('strictQuery', true);

  mongoose.connection.on('error', (err) => {
    console.error('[MongoDB] Connection error:', err.message);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[MongoDB] Disconnected from database');
  });

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });

  console.log(`[MongoDB] Connected to ${mongoose.connection.host}/${mongoose.connection.name}`);
  await seedDefaults();
}

module.exports = { connectDB, seedDefaults, DEFAULT_CATEGORIES };
