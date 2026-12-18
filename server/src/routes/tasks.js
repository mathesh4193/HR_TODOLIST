const express = require('express');
const fs = require('fs');
const path = require('path');
const dayjs = require('dayjs');
const Task = require('../models/Task');
const TaskActivity = require('../models/TaskActivity');
const Notification = require('../models/Notification');
const ReminderLog = require('../models/ReminderLog');
const { upload, UPLOAD_DIR } = require('../middleware/upload');
const { createNotification } = require('../services/notificationService');
const { emitEvent } = require('../services/socketService');
const {
  combineDateAndTime,
  computeIsOverdue,
  computeReminderScheduledAt,
  getReminderLabel,
  getStartOfDay,
  getEndOfDay,
} = require('../utils/dateUtils');

const router = express.Router();

const PRIORITY_RANK = { Urgent: 4, High: 3, Medium: 2, Low: 1 };

function normalizeReminders(remindersInput, startDate, dueDate) {
  if (!Array.isArray(remindersInput)) return [];

  return remindersInput
    .map((r) => {
      if (!r || typeof r !== 'object') return null;
      const type = r.type || '15m_before';
      const offsetMap = {
        at_start: 0,
        '5m_before': 5,
        '15m_before': 15,
        '30m_before': 30,
        '1h_before': 60,
        '1d_before': 1440,
      };
      const offsetMinutes =
        typeof r.offsetMinutes === 'number' ? r.offsetMinutes : (offsetMap[type] ?? 0);

      const scheduledAt = computeReminderScheduledAt(
        { ...r, type, offsetMinutes },
        startDate,
        dueDate
      );

      return {
        _id: r._id || undefined,
        type,
        offsetMinutes,
        customDate: r.customDate || '',
        customTime: r.customTime || '',
        label: r.label || getReminderLabel(type, r.customDate, r.customTime),
        scheduledAt,
        sent: Boolean(r.sent),
        sentAt: r.sentAt || null,
      };
    })
    .filter(Boolean);
}

function attachOverdueFlag(doc) {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  obj.isOverdue = computeIsOverdue(obj);
  return obj;
}

// GET /api/tasks/dashboard - Dynamic MongoDB aggregation for dashboard
router.get('/dashboard', async (_req, res, next) => {
  try {
    const now = new Date();
    const todayStart = getStartOfDay(now);
    const todayEnd = getEndOfDay(now);
    const tomorrowStart = dayjs(todayStart).add(1, 'day').toDate();
    const tomorrowEnd = dayjs(todayEnd).add(1, 'day').toDate();
    const sevenDaysEnd = dayjs(todayEnd).add(7, 'day').toDate();

    const [
      totalTasks,
      pendingTasks,
      inProgressTasks,
      completedTasks,
      onHoldTasks,
      overdueTasks,
      todaysTasksCount,
      todaysTasks,
      upcomingTasksRaw,
      recentActivities,
      allTasksForCharts,
    ] = await Promise.all([
      Task.countDocuments({}),
      Task.countDocuments({ status: 'Pending' }),
      Task.countDocuments({ status: 'In Progress' }),
      Task.countDocuments({ status: 'Completed' }),
      Task.countDocuments({ status: 'On Hold' }),
      Task.countDocuments({ status: { $ne: 'Completed' }, dueDate: { $ne: null, $lt: now } }),
      Task.countDocuments({
        $or: [
          { dueDate: { $gte: todayStart, $lte: todayEnd } },
          { startDate: { $gte: todayStart, $lte: todayEnd } },
        ],
      }),
      Task.find({
        $or: [
          { dueDate: { $gte: todayStart, $lte: todayEnd } },
          { startDate: { $gte: todayStart, $lte: todayEnd } },
        ],
      })
        .sort({ startDate: 1, dueDate: 1, createdAt: -1 })
        .limit(20)
        .lean(),
      Task.find({
        status: { $ne: 'Completed' },
        dueDate: { $gte: todayStart, $lte: sevenDaysEnd },
      })
        .sort({ dueDate: 1 })
        .limit(30)
        .lean(),
      TaskActivity.find({})
        .sort({ createdAt: -1 })
        .limit(12)
        .populate('taskId', 'title status priority')
        .lean(),
      Task.find({})
        .select('status priority category createdAt completedAt dueDate')
        .lean(),
    ]);

    const upcomingDeadlines = {
      today: [],
      tomorrow: [],
      nextSevenDays: [],
    };

    for (const t of upcomingTasksRaw) {
      const task = attachOverdueFlag(t);
      const due = new Date(task.dueDate).getTime();
      if (due >= todayStart.getTime() && due <= todayEnd.getTime()) {
        upcomingDeadlines.today.push(task);
      } else if (due >= tomorrowStart.getTime() && due <= tomorrowEnd.getTime()) {
        upcomingDeadlines.tomorrow.push(task);
      } else {
        upcomingDeadlines.nextSevenDays.push(task);
      }
    }

    // Daily productivity (last 7 days)
    const dailyProductivity = [];
    for (let i = 6; i >= 0; i--) {
      const day = dayjs(now).subtract(i, 'day');
      const key = day.format('YYYY-MM-DD');
      const created = allTasksForCharts.filter(
        (t) => dayjs(t.createdAt).format('YYYY-MM-DD') === key
      ).length;
      const completed = allTasksForCharts.filter(
        (t) => t.completedAt && dayjs(t.completedAt).format('YYYY-MM-DD') === key
      ).length;
      dailyProductivity.push({
        label: day.format('ddd'),
        date: key,
        created,
        completed,
      });
    }

    // Weekly productivity (last 6 weeks)
    const weeklyProductivity = [];
    for (let i = 5; i >= 0; i--) {
      const start = dayjs(now).subtract(i, 'week').startOf('week');
      const end = start.endOf('week');
      const created = allTasksForCharts.filter((t) => {
        const d = dayjs(t.createdAt);
        return d.isAfter(start.subtract(1, 'millisecond')) && d.isBefore(end.add(1, 'millisecond'));
      }).length;
      const completed = allTasksForCharts.filter((t) => {
        if (!t.completedAt) return false;
        const d = dayjs(t.completedAt);
        return d.isAfter(start.subtract(1, 'millisecond')) && d.isBefore(end.add(1, 'millisecond'));
      }).length;
      weeklyProductivity.push({
        label: start.format('MMM D'),
        created,
        completed,
      });
    }

    // Monthly productivity (last 6 months)
    const monthlyProductivity = [];
    for (let i = 5; i >= 0; i--) {
      const month = dayjs(now).subtract(i, 'month');
      const key = month.format('YYYY-MM');
      const created = allTasksForCharts.filter(
        (t) => dayjs(t.createdAt).format('YYYY-MM') === key
      ).length;
      const completed = allTasksForCharts.filter(
        (t) => t.completedAt && dayjs(t.completedAt).format('YYYY-MM') === key
      ).length;
      monthlyProductivity.push({
        label: month.format('MMM'),
        created,
        completed,
      });
    }

    res.json({
      kpis: {
        totalTasks,
        pendingTasks,
        inProgressTasks,
        completedTasks,
        onHoldTasks,
        overdueTasks,
        todaysTasks: todaysTasksCount,
      },
      todaysWork: todaysTasks.map(attachOverdueFlag),
      upcomingDeadlines,
      recentActivities,
      productivity: {
        daily: dailyProductivity,
        weekly: weeklyProductivity,
        monthly: monthlyProductivity,
        comparison: [
          { name: 'Pending', value: pendingTasks, color: '#8499EB' },
          { name: 'In Progress', value: inProgressTasks, color: '#1562BC' },
          { name: 'Completed', value: completedTasks, color: '#38BDF8' },
          { name: 'On Hold', value: onHoldTasks, color: '#A18BEE' },
          { name: 'Overdue', value: overdueTasks, color: '#F87171' },
        ],
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/tasks/counts - Sidebar live counts
router.get('/counts', async (_req, res, next) => {
  try {
    const now = new Date();
    const todayStart = getStartOfDay(now);
    const todayEnd = getEndOfDay(now);

    const [all, my, today, upcoming, pending, inProgress, completed, overdue, onHold] =
      await Promise.all([
        Task.countDocuments({}),
        Task.countDocuments({ status: { $ne: 'Completed' } }),
        Task.countDocuments({
          $or: [
            { dueDate: { $gte: todayStart, $lte: todayEnd } },
            { startDate: { $gte: todayStart, $lte: todayEnd } },
          ],
        }),
        Task.countDocuments({
          status: { $ne: 'Completed' },
          dueDate: { $gt: todayEnd },
        }),
        Task.countDocuments({ status: 'Pending' }),
        Task.countDocuments({ status: 'In Progress' }),
        Task.countDocuments({ status: 'Completed' }),
        Task.countDocuments({ status: { $ne: 'Completed' }, dueDate: { $ne: null, $lt: now } }),
        Task.countDocuments({ status: 'On Hold' }),
      ]);

    res.json({
      all,
      my,
      today,
      upcoming,
      pending,
      inProgress,
      completed,
      overdue,
      onHold,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/tasks/calendar - Tasks for a calendar range
router.get('/calendar', async (req, res, next) => {
  try {
    const { start, end } = req.query;
    const rangeStart = start ? new Date(start) : dayjs().startOf('month').subtract(7, 'day').toDate();
    const rangeEnd = end ? new Date(end) : dayjs().endOf('month').add(7, 'day').toDate();

    const tasks = await Task.find({
      $or: [
        { dueDate: { $gte: rangeStart, $lte: rangeEnd } },
        { startDate: { $gte: rangeStart, $lte: rangeEnd } },
      ],
    })
      .sort({ dueDate: 1, startDate: 1 })
      .lean();

    res.json({ tasks: tasks.map(attachOverdueFlag) });
  } catch (err) {
    next(err);
  }
});

// GET /api/tasks - Search, Filter, Sort, Paginate
router.get('/', async (req, res, next) => {
  try {
    const {
      view = 'all',
      q = '',
      status = '',
      priority = '',
      category = '',
      startDateFrom = '',
      startDateTo = '',
      dueDateFrom = '',
      dueDateTo = '',
      completedFrom = '',
      completedTo = '',
      sort = 'newest',
      page = '1',
      limit = '20',
    } = req.query;

    const now = new Date();
    const todayStart = getStartOfDay(now);
    const todayEnd = getEndOfDay(now);

    const filter = {};
    const andClauses = [];

    // View presets
    switch (view) {
      case 'my':
        filter.status = { $ne: 'Completed' };
        break;
      case 'today':
        andClauses.push({
          $or: [
            { dueDate: { $gte: todayStart, $lte: todayEnd } },
            { startDate: { $gte: todayStart, $lte: todayEnd } },
          ],
        });
        break;
      case 'upcoming':
        filter.status = { $ne: 'Completed' };
        filter.dueDate = { $gt: todayEnd };
        break;
      case 'pending':
        filter.status = 'Pending';
        break;
      case 'in-progress':
        filter.status = 'In Progress';
        break;
      case 'completed':
        filter.status = 'Completed';
        break;
      case 'overdue':
        filter.status = { $ne: 'Completed' };
        filter.dueDate = { $ne: null, $lt: now };
        break;
      case 'on-hold':
        filter.status = 'On Hold';
        break;
      case 'all':
      default:
        break;
    }

    // Explicit filters
    if (status && status !== 'all') {
      if (status === 'Overdue') {
        andClauses.push({ status: { $ne: 'Completed' }, dueDate: { $ne: null, $lt: now } });
      } else {
        filter.status = status;
      }
    }

    if (priority && priority !== 'all') {
      filter.priority = priority;
    }

    if (category && category !== 'all') {
      filter.category = category;
    }

    if (startDateFrom || startDateTo) {
      const range = {};
      if (startDateFrom) range.$gte = getStartOfDay(new Date(startDateFrom));
      if (startDateTo) range.$lte = getEndOfDay(new Date(startDateTo));
      andClauses.push({ startDate: range });
    }

    if (dueDateFrom || dueDateTo) {
      const range = {};
      if (dueDateFrom) range.$gte = getStartOfDay(new Date(dueDateFrom));
      if (dueDateTo) range.$lte = getEndOfDay(new Date(dueDateTo));
      andClauses.push({ dueDate: range });
    }

    if (completedFrom || completedTo) {
      const range = {};
      if (completedFrom) range.$gte = getStartOfDay(new Date(completedFrom));
      if (completedTo) range.$lte = getEndOfDay(new Date(completedTo));
      andClauses.push({ completedAt: range });
    }

    // Global search across title, description, category, notes
    if (q && q.trim()) {
      const escaped = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      andClauses.push({
        $or: [
          { title: regex },
          { description: regex },
          { category: regex },
          { notes: regex },
        ],
      });
    }

    if (andClauses.length > 0) {
      filter.$and = andClauses;
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    let tasks;
    let total;

    if (sort === 'priority') {
      const allMatched = await Task.find(filter).lean();
      total = allMatched.length;
      allMatched.sort((a, b) => {
        const diff = (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
        if (diff !== 0) return diff;
        const aDue = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        const bDue = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        return aDue - bDue;
      });
      tasks = allMatched.slice(skip, skip + limitNum);
    } else {
      const sortMap = {
        newest: { createdAt: -1 },
        oldest: { createdAt: 1 },
        dueDate: { dueDate: 1, createdAt: -1 },
        updated: { updatedAt: -1 },
      };
      const sortSpec = sortMap[sort] || { createdAt: -1 };

      [tasks, total] = await Promise.all([
        Task.find(filter).sort(sortSpec).skip(skip).limit(limitNum).lean(),
        Task.countDocuments(filter),
      ]);
    }

    res.json({
      tasks: tasks.map(attachOverdueFlag),
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/tasks/:id - Full task details + Activity timeline
router.get('/:id', async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const [activities, reminderLogs] = await Promise.all([
      TaskActivity.find({ taskId: task._id }).sort({ createdAt: -1 }).limit(50).lean(),
      ReminderLog.find({ taskId: task._id }).sort({ executedAt: -1 }).limit(20).lean(),
    ]);

    res.json({
      task: attachOverdueFlag(task),
      activities,
      reminderLogs,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/tasks - Create new task
router.post('/', async (req, res, next) => {
  try {
    const {
      title,
      description = '',
      category = 'Personal',
      priority = 'Medium',
      status = 'Pending',
      startDate,
      dueDate,
      reminders = [],
      estimatedDuration = 0,
      notes = '',
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'Task title is required' });
    }

    const parsedStartDate = combineDateAndTime(startDate, '', false);
    const parsedDueDate = combineDateAndTime(dueDate, '', true);
    const normalizedReminders = normalizeReminders(reminders, parsedStartDate, parsedDueDate);

    const task = await Task.create({
      title: String(title).trim(),
      description: String(description || '').trim(),
      category: String(category || 'Personal').trim(),
      priority,
      status,
      startDate: parsedStartDate,
      dueDate: parsedDueDate,
      reminders: normalizedReminders,
      estimatedDuration: Math.max(0, Number(estimatedDuration) || 0),
      notes: String(notes || ''),
      completedAt: status === 'Completed' ? new Date() : null,
    });

    const activity = await TaskActivity.create({
      taskId: task._id,
      action: 'created',
      newValue: { status: task.status, priority: task.priority, category: task.category },
      description: `Created task "${task.title}" (${task.priority} priority)`,
    });

    await createNotification({
      title: 'New Task Created',
      message: `"${task.title}" added to ${task.category}${task.dueDate ? ` — due ${dayjs(task.dueDate).format('MMM D, YYYY')}` : ''}`,
      type: 'task_created',
      taskId: task._id,
      sendPush: false,
    });

    const payload = attachOverdueFlag(task);
    emitEvent('task:created', { task: payload, activity });

    res.status(201).json({ task: payload, activity });
  } catch (err) {
    next(err);
  }
});

// PUT /api/tasks/:id - Full update of task
router.put('/:id', async (req, res, next) => {
  try {
    const existing = await Task.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const prevStatus = existing.status;
    const prevPriority = existing.priority;
    const prevDueDate = existing.dueDate ? existing.dueDate.toISOString() : null;

    const {
      title,
      description,
      category,
      priority,
      status,
      startDate,
      dueDate,
      reminders,
      estimatedDuration,
      notes,
    } = req.body;

    if (title !== undefined) {
      if (!String(title).trim()) {
        return res.status(400).json({ error: 'Task title cannot be empty' });
      }
      existing.title = String(title).trim();
    }
    if (description !== undefined) existing.description = String(description || '').trim();
    if (category !== undefined) existing.category = String(category || 'Personal').trim();
    if (priority !== undefined) existing.priority = priority;
    if (estimatedDuration !== undefined) {
      existing.estimatedDuration = Math.max(0, Number(estimatedDuration) || 0);
    }
    if (notes !== undefined) existing.notes = String(notes || '');

    if (startDate !== undefined) {
      existing.startDate = startDate === null || startDate === ''
        ? null
        : combineDateAndTime(startDate, '', false);
    }

    if (dueDate !== undefined) {
      existing.dueDate = dueDate === null || dueDate === ''
        ? null
        : combineDateAndTime(dueDate, '', true);
    }

    if (reminders !== undefined) {
      existing.reminders = normalizeReminders(reminders, existing.startDate, existing.dueDate);
    } else if (startDate !== undefined || dueDate !== undefined) {
      // Recompute non-custom unsent reminders when dates change
      existing.reminders = normalizeReminders(
        existing.reminders.map((r) => ({ ...r.toObject(), sent: r.type === 'custom' ? r.sent : false })),
        existing.startDate,
        existing.dueDate
      );
    }

    if (status !== undefined) {
      existing.status = status;
      if (status === 'Completed' && prevStatus !== 'Completed') {
        existing.completedAt = new Date();
      } else if (status !== 'Completed' && prevStatus === 'Completed') {
        existing.completedAt = null;
      }
    }

    await existing.save();

    const activities = [];
    const nextDueIso = existing.dueDate ? existing.dueDate.toISOString() : null;

    if (prevStatus !== existing.status) {
      if (existing.status === 'Completed') {
        activities.push(
          await TaskActivity.create({
            taskId: existing._id,
            action: 'completed',
            previousValue: prevStatus,
            newValue: 'Completed',
            description: `Marked "${existing.title}" as Completed`,
          })
        );
        await createNotification({
          title: 'Task Completed',
          message: `"${existing.title}" has been marked completed.`,
          type: 'task_completed',
          taskId: existing._id,
          sendPush: false,
        });
      } else if (prevStatus === 'Completed') {
        activities.push(
          await TaskActivity.create({
            taskId: existing._id,
            action: 'reopened',
            previousValue: 'Completed',
            newValue: existing.status,
            description: `Reopened "${existing.title}" as ${existing.status}`,
          })
        );
        await createNotification({
          title: 'Task Reopened',
          message: `"${existing.title}" was reopened and moved to ${existing.status}.`,
          type: 'task_reopened',
          taskId: existing._id,
          sendPush: false,
        });
      } else {
        activities.push(
          await TaskActivity.create({
            taskId: existing._id,
            action: 'status_changed',
            previousValue: prevStatus,
            newValue: existing.status,
            description: `Status changed from ${prevStatus} to ${existing.status}`,
          })
        );
      }
    }

    if (prevPriority !== existing.priority) {
      activities.push(
        await TaskActivity.create({
          taskId: existing._id,
          action: 'priority_changed',
          previousValue: prevPriority,
          newValue: existing.priority,
          description: `Priority changed from ${prevPriority} to ${existing.priority}`,
        })
      );
      await createNotification({
        title: 'Task Priority Changed',
        message: `"${existing.title}" priority changed from ${prevPriority} to ${existing.priority}.`,
        type: 'priority_changed',
        taskId: existing._id,
        sendPush: false,
      });
    }

    if (prevDueDate !== nextDueIso) {
      activities.push(
        await TaskActivity.create({
          taskId: existing._id,
          action: 'deadline_modified',
          previousValue: prevDueDate,
          newValue: nextDueIso,
          description: existing.dueDate
            ? `Deadline updated to ${dayjs(existing.dueDate).format('MMM D, YYYY')}`
            : 'Deadline cleared',
        })
      );
    }

    if (activities.length === 0) {
      activities.push(
        await TaskActivity.create({
          taskId: existing._id,
          action: 'updated',
          description: `Updated details for "${existing.title}"`,
        })
      );
      await createNotification({
        title: 'Task Updated',
        message: `Details updated for "${existing.title}".`,
        type: 'task_updated',
        taskId: existing._id,
        sendPush: false,
      });
    }

    const payload = attachOverdueFlag(existing);
    emitEvent('task:updated', { task: payload, activities });

    res.json({ task: payload, activities });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/tasks/:id/status - Quick status change / complete / reopen
router.patch('/:id/status', async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!['Pending', 'In Progress', 'Completed', 'On Hold'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status value' });
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const prevStatus = task.status;
    if (prevStatus === status) {
      return res.json({ task: attachOverdueFlag(task) });
    }

    task.status = status;
    if (status === 'Completed') {
      task.completedAt = new Date();
    } else if (prevStatus === 'Completed') {
      task.completedAt = null;
    }
    await task.save();

    let action = 'status_changed';
    let notifType = 'task_updated';
    let notifTitle = 'Task Status Updated';
    let notifMsg = `"${task.title}" moved from ${prevStatus} to ${status}.`;

    if (status === 'Completed') {
      action = 'completed';
      notifType = 'task_completed';
      notifTitle = 'Task Completed';
      notifMsg = `"${task.title}" has been marked completed.`;
    } else if (prevStatus === 'Completed') {
      action = 'reopened';
      notifType = 'task_reopened';
      notifTitle = 'Task Reopened';
      notifMsg = `"${task.title}" was reopened (${status}).`;
    }

    const activity = await TaskActivity.create({
      taskId: task._id,
      action,
      previousValue: prevStatus,
      newValue: status,
      description: notifMsg,
    });

    await createNotification({
      title: notifTitle,
      message: notifMsg,
      type: notifType,
      taskId: task._id,
      sendPush: false,
    });

    const payload = attachOverdueFlag(task);
    emitEvent('task:updated', { task: payload, activities: [activity] });

    res.json({ task: payload, activity });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/tasks/:id/reschedule - Calendar drag-and-drop rescheduling
router.patch('/:id/reschedule', async (req, res, next) => {
  try {
    const { dueDate, startDate } = req.body;
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const prevDue = task.dueDate ? task.dueDate.toISOString() : null;

    if (dueDate) {
      task.dueDate = combineDateAndTime(dueDate, '', true);
    }
    if (startDate) {
      task.startDate = combineDateAndTime(startDate, '', false);
    }

    // Recalculate non-custom reminders for the new date
    if (task.reminders && task.reminders.length > 0) {
      task.reminders = normalizeReminders(
        task.reminders.map((r) => ({
          ...r.toObject(),
          sent: r.type === 'custom' ? r.sent : false,
        })),
        task.startDate,
        task.dueDate
      );
    }

    await task.save();

    const activity = await TaskActivity.create({
      taskId: task._id,
      action: 'rescheduled',
      previousValue: prevDue,
      newValue: task.dueDate ? task.dueDate.toISOString() : null,
      description: `Rescheduled "${task.title}" to ${dayjs(task.dueDate || task.startDate).format('MMM D, YYYY')}`,
    });

    await createNotification({
      title: 'Task Rescheduled',
      message: `"${task.title}" rescheduled to ${dayjs(task.dueDate || task.startDate).format('MMM D, YYYY')}.`,
      type: 'task_updated',
      taskId: task._id,
      sendPush: false,
    });

    const payload = attachOverdueFlag(task);
    emitEvent('task:updated', { task: payload, activities: [activity] });

    res.json({ task: payload, activity });
  } catch (err) {
    next(err);
  }
});

// POST /api/tasks/:id/attachments - Upload attachments safely
router.post('/:id/attachments', upload.array('files', 5), async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      // Remove uploaded files if task doesn't exist
      (req.files || []).forEach((f) => fs.unlink(f.path, () => {}));
      return res.status(404).json({ error: 'Task not found' });
    }

    const files = req.files || [];
    if (files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' });
    }

    const added = files.map((file) => ({
      filename: file.filename,
      originalName: file.originalname,
      mimetype: file.mimetype,
      size: file.size,
      url: `/uploads/${file.filename}`,
      uploadedAt: new Date(),
    }));

    task.attachments.push(...added);
    await task.save();

    await TaskActivity.create({
      taskId: task._id,
      action: 'attachment_added',
      newValue: added.map((a) => a.originalName),
      description: `Added ${added.length} attachment${added.length > 1 ? 's' : ''}: ${added.map((a) => a.originalName).join(', ')}`,
    });

    const payload = attachOverdueFlag(task);
    emitEvent('task:updated', { task: payload });

    res.status(201).json({ task: payload, attachments: task.attachments });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/tasks/:id/attachments/:attachmentId
router.delete('/:id/attachments/:attachmentId', async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const attachment = task.attachments.id(req.params.attachmentId);
    if (!attachment) {
      return res.status(404).json({ error: 'Attachment not found' });
    }

    const filePath = path.join(UPLOAD_DIR, path.basename(attachment.filename));
    const originalName = attachment.originalName;
    attachment.deleteOne();
    await task.save();

    fs.unlink(filePath, () => {});

    await TaskActivity.create({
      taskId: task._id,
      action: 'attachment_removed',
      previousValue: originalName,
      description: `Removed attachment "${originalName}"`,
    });

    const payload = attachOverdueFlag(task);
    emitEvent('task:updated', { task: payload });

    res.json({ task: payload });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/tasks/:id - Delete task and cleanup related records
router.delete('/:id', async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    // Delete physical attachment files
    for (const att of task.attachments || []) {
      const filePath = path.join(UPLOAD_DIR, path.basename(att.filename));
      fs.unlink(filePath, () => {});
    }

    await Promise.all([
      Task.deleteOne({ _id: task._id }),
      TaskActivity.deleteMany({ taskId: task._id }),
      ReminderLog.deleteMany({ taskId: task._id }),
      Notification.updateMany({ taskId: task._id }, { $set: { taskId: null } }),
    ]);

    emitEvent('task:deleted', { taskId: String(task._id) });

    res.json({ deleted: true, id: String(task._id) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
