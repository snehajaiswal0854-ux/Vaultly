'use strict';

const mongoose = require('mongoose');
const config = require('../config/env');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    storageUsed: { type: Number, default: 0, min: 0 },
    storageLimit: { type: Number, default: () => config.defaultStorageLimit, min: 1024 },
    tokenVersion: { type: Number, default: 0 },
    resetPasswordTokenHash: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
  },
  { timestamps: true }
);

userSchema.methods.toPublic = function toPublic() {
  return {
    id: String(this._id),
    name: this.name,
    email: this.email,
    storageUsed: this.storageUsed,
    storageLimit: this.storageLimit,
    plan: 'Starter',
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
