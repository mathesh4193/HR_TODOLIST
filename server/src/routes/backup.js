const express = require('express');
const dayjs = require('dayjs');
const Task = require('../models/Task');
const Category = require('../models/Category');
const Settings = require('../models/Settings');
const { computeIsOverdue } = require('../utils/dateUtils');

const router = express.Router();

function escapeCsvCell(val) {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// GET /api/backup/export/json
router.get('/export/json', async (_req, res, next) => {
  try {
    const [tasks, categories, settings] = await Promise.all([
      Task.find({}).sort({ createdAt: -1 }).lean(),
      Category.find({}).sort({ name: 1 }).lean(),
      Settings.findOne({ key: 'personal_workspace' })
        .select('profile appearance notifications defaultReminder timezone dateFormat timeFormat')
        .lean(),
    ]);

    const payload = {
      app: 'SUZAINI Personal Work Manager',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      counts: {
        tasks: tasks.length,
        categories: categories.length,
      },
      categories,
      tasks,
      settings,
    };

    const filename = `suzaini-backup-${dayjs().format('YYYY-MM-DD-HHmm')}.json`;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(JSON.stringify(payload, null, 2));
  } catch (err) {
    next(err);
  }
});

// GET /api/backup/export/csv
router.get('/export/csv', async (_req, res, next) => {
  try {
    const tasks = await Task.find({}).sort({ createdAt: -1 }).lean();

    const headers = [
      'ID',
      'Title',
      'Description',
      'Category',
      'Priority',
      'Status',
      'Overdue',
      'Start Date',
      'Due Date',
      'Estimated Duration (min)',
      'Notes',
      'Created At',
      'Completed At',
    ];

    const rows = tasks.map((t) => [
      t._id,
      t.title,
      t.description,
      t.category,
      t.priority,
      t.status,
      computeIsOverdue(t) ? 'Yes' : 'No',
      t.startDate ? dayjs(t.startDate).format('YYYY-MM-DD') : '',
      t.dueDate ? dayjs(t.dueDate).format('YYYY-MM-DD') : '',
      t.estimatedDuration || 0,
      t.notes || '',
      t.createdAt ? dayjs(t.createdAt).toISOString() : '',
      t.completedAt ? dayjs(t.completedAt).toISOString() : '',
    ]);

    const csv = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    ].join('\r\n');

    const filename = `suzaini-tasks-${dayjs().format('YYYY-MM-DD')}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

// GET /api/backup/report - Downloadable productivity report (Markdown)
router.get('/report', async (_req, res, next) => {
  try {
    const now = new Date();
    const tasks = await Task.find({}).sort({ dueDate: 1, createdAt: -1 }).lean();

    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === 'Completed').length;
    const pending = tasks.filter((t) => t.status === 'Pending').length;
    const inProgress = tasks.filter((t) => t.status === 'In Progress').length;
    const onHold = tasks.filter((t) => t.status === 'On Hold').length;
    const overdue = tasks.filter((t) => computeIsOverdue(t, now)).length;
    const pct = total > 0 ? ((completed / total) * 100).toFixed(1) : '0.0';

    const lines = [
      '# Personal Productivity & Task Report',
      `Generated: ${dayjs(now).format('MMMM D, YYYY h:mm A')}`,
      '',
      '## Summary',
      `- **Total Tasks**: ${total}`,
      `- **Completed**: ${completed} (${pct}%)`,
      `- **In Progress**: ${inProgress}`,
      `- **Pending**: ${pending}`,
      `- **On Hold**: ${onHold}`,
      `- **Overdue**: ${overdue}`,
      '',
      '## Task Register',
      '| Title | Category | Priority | Status | Due Date | Overdue |',
      '| --- | --- | --- | --- | --- | --- |',
      ...tasks.map((t) => {
        const dueStr = t.dueDate ? dayjs(t.dueDate).format('YYYY-MM-DD') : '—';
        const isOd = computeIsOverdue(t, now) ? 'Yes' : 'No';
        return `| ${String(t.title).replace(/\|/g, '\\|')} | ${t.category} | ${t.priority} | ${t.status} | ${dueStr} | ${isOd} |`;
      }),
      '',
    ];

    const filename = `suzaini-productivity-report-${dayjs(now).format('YYYY-MM-DD')}.md`;
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(lines.join('\n'));
  } catch (err) {
    next(err);
  }
});

// POST /api/backup/import - Validated restore / merge import
router.post('/import', async (req, res, next) => {
  try {
    const { data, mode = 'merge', confirmReplace = false } = req.body;

    if (!data || typeof data !== 'object' || !Array.isArray(data.tasks)) {
      return res.status(400).json({
        error: 'Invalid backup payload. Expected JSON with a "tasks" array.',
      });
    }

    const validPriorities = new Set(['Low', 'Medium', 'High', 'Urgent']);
    const validStatuses = new Set(['Pending', 'In Progress', 'Completed', 'On Hold']);

    // Validate all incoming tasks before touching MongoDB
    const sanitizedTasks = [];
    for (let i = 0; i < data.tasks.length; i++) {
      const item = data.tasks[i];
      if (!item || typeof item !== 'object' || !item.title || !String(item.title).trim()) {
        return res.status(400).json({
          error: `Validation failed: Task at index ${i} is missing a valid title.`,
        });
      }

      sanitizedTasks.push({
        title: String(item.title).trim().slice(0, 200),
        description: String(item.description || '').slice(0, 5000),
        category: String(item.category || 'Personal').trim().slice(0, 60),
        priority: validPriorities.has(item.priority) ? item.priority : 'Medium',
        status: validStatuses.has(item.status) ? item.status : 'Pending',
        startDate: item.startDate ? new Date(item.startDate) : null,
        dueDate: item.dueDate ? new Date(item.dueDate) : null,
        estimatedDuration: Math.max(0, Number(item.estimatedDuration) || 0),
        notes: String(item.notes || '').slice(0, 10000),
        completedAt: item.status === 'Completed'
          ? (item.completedAt ? new Date(item.completedAt) : new Date())
          : null,
        reminders: Array.isArray(item.reminders)
          ? item.reminders
              .filter((r) => r && typeof r === 'object')
              .map((r) => ({
                type: r.type || '15m_before',
                offsetMinutes: Number(r.offsetMinutes) || 15,
                customDate: String(r.customDate || ''),
                customTime: String(r.customTime || ''),
                label: String(r.label || 'Reminder'),
                scheduledAt: r.scheduledAt ? new Date(r.scheduledAt) : null,
                sent: Boolean(r.sent),
                sentAt: r.sentAt ? new Date(r.sentAt) : null,
              }))
          : [],
      });
    }

    if (mode === 'replace') {
      if (confirmReplace !== true) {
        return res.status(400).json({
          error: 'Replace mode requires explicit confirmation (confirmReplace: true).',
        });
      }
      await Task.deleteMany({});
    }

    // Import categories safely (upsert)
    let importedCategories = 0;
    if (Array.isArray(data.categories)) {
      for (const cat of data.categories) {
        if (cat && cat.name && String(cat.name).trim()) {
          await Category.updateOne(
            { name: String(cat.name).trim() },
            {
              $setOnInsert: {
                name: String(cat.name).trim(),
                description: String(cat.description || ''),
                color: String(cat.color || '#8499EB'),
                isDefault: Boolean(cat.isDefault),
              },
            },
            { upsert: true }
          );
          importedCategories += 1;
        }
      }
    }

    const inserted = sanitizedTasks.length > 0 ? await Task.insertMany(sanitizedTasks) : [];

    res.status(201).json({
      imported: true,
      mode,
      tasksImported: inserted.length,
      categoriesProcessed: importedCategories,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
