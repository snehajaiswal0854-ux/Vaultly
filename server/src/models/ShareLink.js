'use strict';

const mongoose = require('mongoose');

const recipientSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    sentAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const shareLinkSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    file: { type: mongoose.Schema.Types.ObjectId, ref: 'File', required: true, index: true },
    token: { type: String, required: true, unique: true, index: true },
    passwordHash: { type: String, default: null, select: false },
    passwordProtected: { type: Boolean, default: false },
    accessVersion: { type: Number, default: 0 },
    expiresAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
    downloadCount: { type: Number, default: 0, min: 0 },
    lastDownloadedAt: { type: Date, default: null },
    recipients: { type: [recipientSchema], default: [] },
  },
  { timestamps: true }
);

shareLinkSchema.index({ owner: 1, createdAt: -1 });

module.exports = mongoose.model('ShareLink', shareLinkSchema);
