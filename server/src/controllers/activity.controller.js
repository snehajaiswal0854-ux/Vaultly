'use strict';

const { Activity } = require('../models/Activity');
const { asyncHandler } = require('../utils/ApiError');
const { parse } = require('../utils/validate');
const { serializeActivity } = require('../services/activity.service');
const { activityQuerySchema } = require('../validation/schemas');

const listActivity = asyncHandler(async (req, res) => {
  const { page, limit } = parse(activityQuerySchema, req.query);
  const filter = { owner: req.user._id };
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Activity.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Activity.countDocuments(filter),
  ]);

  res.json({
    activities: items.map(serializeActivity),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

module.exports = { listActivity };
