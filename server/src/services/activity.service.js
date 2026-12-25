'use strict';

const { Activity } = require('../models/Activity');

/** Write an audit entry for the owner. Logging must never break the main action. */
async function logActivity({ owner, type, message, file = null, fileName = null, meta = {} }) {
  try {
    await Activity.create({ owner, type, message, file, fileName, meta });
  } catch (error) {
    console.error('[activity] Could not write activity:', error.message);
  }
}

function serializeActivity(activity) {
  return {
    id: String(activity._id),
    type: activity.type,
    message: activity.message,
    fileId: activity.file ? String(activity.file) : null,
    fileName: activity.fileName || null,
    meta: activity.meta || {},
    createdAt: activity.createdAt,
  };
}

module.exports = { logActivity, serializeActivity };
