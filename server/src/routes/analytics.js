const express = require('express');
const dayjs = require('dayjs');
const Task = require('../models/Task');
const Category = require('../models/Category');
const { computeIsOverdue } = require('../utils/dateUtils');

const router = express.Router();

// GET /api/analytics
router.get('/', async (_req, res, next) => {
  try {
    const now = new Date();
    const [tasks, categories] = await Promise.all([
      Task.find({}).lean(),
      Category.find({}).lean(),
    ]);

    const categoryColorMap = Object.fromEntries(categories.map((c) => [c.name, c.color]));

    const totalCreated = tasks.length;
    const totalCompleted = tasks.filter((t) => t.status === 'Completed').length;
    const totalPending = tasks.filter((t) => t.status === 'Pending').length;
    const totalInProgress = tasks.filter((t) => t.status === 'In Progress').length;
    const totalOnHold = tasks.filter((t) => t.status === 'On Hold').length;
    const totalOverdue = tasks.filter((t) => computeIsOverdue(t, now)).length;
    const completionPercentage = totalCreated > 0
      ? Number(((totalCompleted / totalCreated) * 100).toFixed(1))
      : 0;

    // Average completion time (in hours) for completed tasks
    const completionDurationsMs = tasks
      .filter((t) => t.status === 'Completed' && t.completedAt && t.createdAt)
      .map((t) => {
        const start = t.startDate && new Date(t.startDate) < new Date(t.completedAt)
          ? new Date(t.startDate).getTime()
          : new Date(t.createdAt).getTime();
        return Math.max(0, new Date(t.completedAt).getTime() - start);
      });

    const avgCompletionMs = completionDurationsMs.length > 0
      ? completionDurationsMs.reduce((a, b) => a + b, 0) / completionDurationsMs.length
      : 0;
    const averageCompletionHours = Number((avgCompletionMs / (1000 * 60 * 60)).toFixed(1));

    // Daily productivity (last 14 days)
    const dailyProductivity = [];
    for (let i = 13; i >= 0; i--) {
      const day = dayjs(now).subtract(i, 'day');
      const key = day.format('YYYY-MM-DD');
      const created = tasks.filter((t) => dayjs(t.createdAt).format('YYYY-MM-DD') === key).length;
      const completed = tasks.filter(
        (t) => t.completedAt && dayjs(t.completedAt).format('YYYY-MM-DD') === key
      ).length;
      dailyProductivity.push({
        label: day.format('MMM D'),
        date: key,
        created,
        completed,
      });
    }

    // Weekly productivity (last 8 weeks)
    const weeklyProductivity = [];
    for (let i = 7; i >= 0; i--) {
      const start = dayjs(now).subtract(i, 'week').startOf('week');
      const end = start.endOf('week');
      const created = tasks.filter((t) => {
        const d = dayjs(t.createdAt);
        return d.isAfter(start.subtract(1, 'ms')) && d.isBefore(end.add(1, 'ms'));
      }).length;
      const completed = tasks.filter((t) => {
        if (!t.completedAt) return false;
        const d = dayjs(t.completedAt);
        return d.isAfter(start.subtract(1, 'ms')) && d.isBefore(end.add(1, 'ms'));
      }).length;
      weeklyProductivity.push({
        label: `Wk ${start.format('MMM D')}`,
        created,
        completed,
      });
    }

    // Monthly productivity (last 6 months)
    const monthlyProductivity = [];
    for (let i = 5; i >= 0; i--) {
      const m = dayjs(now).subtract(i, 'month');
      const key = m.format('YYYY-MM');
      const created = tasks.filter((t) => dayjs(t.createdAt).format('YYYY-MM') === key).length;
      const completed = tasks.filter(
        (t) => t.completedAt && dayjs(t.completedAt).format('YYYY-MM') === key
      ).length;
      monthlyProductivity.push({
        label: m.format('MMM YYYY'),
        shortLabel: m.format('MMM'),
        created,
        completed,
      });
    }

    // Category-wise distribution
    const categoryBuckets = {};
    for (const t of tasks) {
      const cat = t.category || 'Other';
      if (!categoryBuckets[cat]) {
        categoryBuckets[cat] = {
          name: cat,
          total: 0,
          completed: 0,
          pending: 0,
          color: categoryColorMap[cat] || '#8499EB',
        };
      }
      categoryBuckets[cat].total += 1;
      if (t.status === 'Completed') categoryBuckets[cat].completed += 1;
      else categoryBuckets[cat].pending += 1;
    }
    const categoryDistribution = Object.values(categoryBuckets).sort((a, b) => b.total - a.total);

    // Priority-wise distribution
    const priorityColors = {
      Urgent: '#F87171',
      High: '#A18BEE',
      Medium: '#8499EB',
      Low: '#38BDF8',
    };
    const priorityDistribution = ['Urgent', 'High', 'Medium', 'Low'].map((p) => {
      const matched = tasks.filter((t) => t.priority === p);
      return {
        name: p,
        total: matched.length,
        completed: matched.filter((t) => t.status === 'Completed').length,
        active: matched.filter((t) => t.status !== 'Completed').length,
        color: priorityColors[p],
      };
    });

    res.json({
      summary: {
        totalCreated,
        totalCompleted,
        totalPending,
        totalInProgress,
        totalOnHold,
        totalOverdue,
        completionPercentage,
        averageCompletionHours,
      },
      dailyProductivity,
      weeklyProductivity,
      monthlyProductivity,
      categoryDistribution,
      priorityDistribution,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
