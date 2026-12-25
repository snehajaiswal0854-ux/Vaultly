'use strict';

const mongoose = require('mongoose');

const storedObjectSchema = new mongoose.Schema(
  {
    provider: { type: String, enum: ['cloudinary', 'local'], required: true },
    key: { type: String, required: true },
    resourceType: { type: String, default: 'raw' },
    format: { type: String, default: '' },
  },
  { _id: false }
);

const fileSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, maxlength: 200 },
    originalName: { type: String, required: true },
    type: { type: String, required: true, index: true },
    typeLabel: { type: String, required: true },
    mime: { type: String, required: true },
    extension: { type: String, required: true },
    previewKind: { type: String, default: null },
    size: { type: Number, required: true, min: 1 },
    checksum: { type: String, required: true },
    storage: { type: storedObjectSchema, required: true },
    downloads: { type: Number, default: 0, min: 0 },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

fileSchema.index({ owner: 1, isDeleted: 1, createdAt: -1 });
fileSchema.index({ owner: 1, isDeleted: 1, type: 1 });
fileSchema.index(
  { 'storage.key': 1 },
  {
    unique: true,
    name: 'uniq_storage_key',
    partialFilterExpression: { 'storage.key': { $exists: true, $type: 'string' } },
  }
);
// Claim timestamp used to make permanent deletion atomic across restore and cleanup.
fileSchema.add({ purgeClaimedAt: { type: Date, default: null } });
fileSchema.index(
  { owner: 1, name: 1 },
  { unique: true, partialFilterExpression: { isDeleted: false }, name: 'uniq_active_file_name_per_owner' }
);

module.exports = mongoose.model('File', fileSchema);
