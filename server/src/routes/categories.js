const express = require('express');
const Category = require('../models/Category');
const Task = require('../models/Task');

const router = express.Router();

// GET /api/categories
router.get('/', async (_req, res, next) => {
  try {
    const [categories, counts] = await Promise.all([
      Category.find({}).sort({ isDefault: -1, name: 1 }).lean(),
      Task.aggregate([
        { $group: { _id: '$category', count: { $sum: 1 } } },
      ]),
    ]);

    const countMap = Object.fromEntries(counts.map((c) => [c._id, c.count]));
    const enriched = categories.map((cat) => ({
      ...cat,
      taskCount: countMap[cat.name] || 0,
    }));

    res.json({ categories: enriched });
  } catch (err) {
    next(err);
  }
});

// POST /api/categories
router.post('/', async (req, res, next) => {
  try {
    const { name, description = '', color = '#8499EB' } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Category name is required' });
    }

    const trimmed = String(name).trim();
    const existing = await Category.findOne({ name: new RegExp(`^${trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
    if (existing) {
      return res.status(409).json({ error: 'A category with this name already exists' });
    }

    const category = await Category.create({
      name: trimmed,
      description: String(description || '').trim(),
      color: String(color || '#8499EB').trim(),
      isDefault: false,
    });

    res.status(201).json({ category });
  } catch (err) {
    next(err);
  }
});

// PUT /api/categories/:id
router.put('/:id', async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }

    const oldName = category.name;
    const { name, description, color } = req.body;

    if (name !== undefined && String(name).trim()) {
      category.name = String(name).trim();
    }
    if (description !== undefined) category.description = String(description || '').trim();
    if (color !== undefined) category.color = String(color || '#8499EB').trim();

    await category.save();

    if (oldName !== category.name) {
      await Task.updateMany({ category: oldName }, { $set: { category: category.name } });
    }

    res.json({ category });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/categories/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }

    if (category.name === 'Other') {
      return res.status(400).json({ error: 'The "Other" fallback category cannot be deleted' });
    }

    await Task.updateMany({ category: category.name }, { $set: { category: 'Other' } });
    await Category.deleteOne({ _id: category._id });

    res.json({ deleted: true, id: String(category._id), reassignedTo: 'Other' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
