'use strict';

const mongoose = require('mongoose');

const ACTIVITY_TYPES = [
  'upload',
  'download',
  'share_download',
  'share_created',
  'share_updated',
  'share_revoked',
  'share_deleted',
  'share_sent',
  'file_renamed',
  'file_deleted',
  'file_restored',
  'file_purged',
  'trash_emptied',
  'password_changed',
];

const activitySchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ACTIVITY_TYPES, required: true },
    message: { type: String, required: true, maxlength: 500 },
    file: { type: mongoose.Schema.Types.ObjectId, ref: 'File', default: null },
    fileName: { type: String, default: null },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

activitySchema.index({ owner: 1, createdAt: -1 });

const Activity = mongoose.model('Activity', activitySchema);

module.exports = { Activity, ACTIVITY_TYPES };
