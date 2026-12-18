const cron = require('node-cron');
const dayjs = require('dayjs');
const Task = require('../models/Task');
const ReminderLog = require('../models/ReminderLog');
const TaskActivity = require('../models/TaskActivity');
const Settings = require('../models/Settings');
const { createNotification } = require('./notificationService');
const { emitEvent } = require('./socketService');

let scheduledJob = null;
let isRunningCycle = false;

async function processDueReminders(now) {
  const tasks = await Task.find({
    status: { $ne: 'Completed' },
    reminders: {
      $elemMatch: {
        sent: false,
        scheduledAt: { $ne: null, $lte: now },
      },
    },
  });

  for (const task of tasks) {
    let modified = false;

    for (const reminder of task.reminders) {
      if (reminder.sent || !reminder.scheduledAt) continue;
      if (new Date(reminder.scheduledAt).getTime() > now.getTime()) continue;

      const reminderId = String(reminder._id);
      const scheduledAt = new Date(reminder.scheduledAt);

      // Atomic insert into ReminderLog guarantees zero duplicate executions
      try {
        await ReminderLog.create({
          taskId: task._id,
          reminderId,
          scheduledAt,
          executedAt: now,
          deliveryStatus: 'delivered',
        });
      } catch (err) {
        if (err.code === 11000) {
          reminder.sent = true;
          reminder.sentAt = now;
          modified = true;
          continue;
        }
        console.error('[ReminderScheduler] Log error:', err.message);
        continue;
      }

      reminder.sent = true;
      reminder.sentAt = now;
      modified = true;

      const dueText = task.dueDate
        ? `Due ${dayjs(task.dueDate).format('MMM D, h:mm A')}`
        : 'Scheduled reminder reached';

      await createNotification({
        title: `Reminder: ${task.title}`,
        message: `${reminder.label || 'Task reminder'} — ${dueText}`,
        type: 'reminder_due',
        taskId: task._id,
        scheduledAt,
        dedupeKey: `reminder:${task._id}:${reminderId}:${scheduledAt.toISOString()}`,
        sendPush: true,
      });

      await TaskActivity.create({
        taskId: task._id,
        action: 'reminder_triggered',
        newValue: reminder.label || 'Reminder',
        description: `Reminder triggered (${reminder.label || dayjs(scheduledAt).format('MMM D, h:mm A')})`,
      });
    }

    if (modified) {
      await task.save();
    }
  }
}

async function processDeadlinesAndOverdue(now) {
  const settings = await Settings.findOne({ key: 'personal_workspace' }).select('notifications').lean();
  const warningMinutes = settings?.notifications?.deadlineWarningMinutes || 60;
  const overdueAlertsEnabled = settings?.notifications?.overdueAlerts !== false;

  const warningWindowEnd = dayjs(now).add(warningMinutes, 'minute').toDate();
  const upcomingWindowEnd = dayjs(now).add(24, 'hour').toDate();

  // 1. Deadline approaching (within configured warningMinutes)
  const approachingTasks = await Task.find({
    status: { $ne: 'Completed' },
    dueDate: { $gt: now, $lte: warningWindowEnd },
  }).lean();

  for (const task of approachingTasks) {
    const dueIso = new Date(task.dueDate).toISOString();
    const minsLeft = Math.max(1, Math.round((new Date(task.dueDate).getTime() - now.getTime()) / 60000));
    await createNotification({
      title: `Deadline Approaching: ${task.title}`,
      message: `Due in ${minsLeft < 60 ? `${minsLeft} min` : `${Math.round(minsLeft / 60)} hr`} (${dayjs(task.dueDate).format('h:mm A')})`,
      type: 'deadline_approaching',
      taskId: task._id,
      scheduledAt: task.dueDate,
      dedupeKey: `approaching:${task._id}:${dueIso}`,
      sendPush: true,
    });
  }

  // 2. Upcoming deadline (within 24 hours, beyond approaching window)
  const upcomingTasks = await Task.find({
    status: { $ne: 'Completed' },
    dueDate: { $gt: warningWindowEnd, $lte: upcomingWindowEnd },
  }).lean();

  for (const task of upcomingTasks) {
    const dueDateKey = dayjs(task.dueDate).format('YYYY-MM-DD');
    await createNotification({
      title: `Upcoming Deadline: ${task.title}`,
      message: `Scheduled due on ${dayjs(task.dueDate).format('MMM D [at] h:mm A')}`,
      type: 'upcoming_deadline',
      taskId: task._id,
      scheduledAt: task.dueDate,
      dedupeKey: `upcoming24h:${task._id}:${dueDateKey}`,
      sendPush: false,
    });
  }

  // 3. Overdue detection (never mutates task.status!)
  if (overdueAlertsEnabled) {
    const overdueTasks = await Task.find({
      status: { $ne: 'Completed' },
      dueDate: { $ne: null, $lt: now },
    }).lean();

    for (const task of overdueTasks) {
      const dueIso = new Date(task.dueDate).toISOString();
      const created = await createNotification({
        title: `Task Overdue: ${task.title}`,
        message: `Missed deadline (${dayjs(task.dueDate).format('MMM D, h:mm A')}) — currently ${task.status}`,
        type: 'task_overdue',
        taskId: task._id,
        scheduledAt: task.dueDate,
        dedupeKey: `overdue:${task._id}:${dueIso}`,
        sendPush: true,
      });

      if (created) {
        emitEvent('task:overdue', { taskId: String(task._id), title: task.title });
      }
    }
  }
}

async function runSchedulerCycle() {
  if (isRunningCycle) return;
  isRunningCycle = true;
  try {
    const now = new Date();
    await processDueReminders(now);
    await processDeadlinesAndOverdue(now);
  } catch (err) {
    console.error('[ReminderScheduler] Cycle error:', err.message);
  } finally {
    isRunningCycle = false;
  }
}

function startReminderScheduler() {
  if (scheduledJob) return;

  // Run every 30 seconds for responsive reminder accuracy
  scheduledJob = cron.schedule('*/30 * * * * *', () => {
    runSchedulerCycle();
  });

  // Initial check shortly after startup
  setTimeout(() => {
    runSchedulerCycle();
  }, 2000);

  console.log('[ReminderScheduler] Active (checking reminders & deadlines every 30s)');
}

function stopReminderScheduler() {
  if (scheduledJob) {
    scheduledJob.stop();
    scheduledJob = null;
  }
}

module.exports = {
  startReminderScheduler,
  stopReminderScheduler,
  runSchedulerCycle,
};
