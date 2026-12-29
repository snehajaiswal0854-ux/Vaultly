'use strict';

const mongoose = require('mongoose');
const File = require('../models/File');
const User = require('../models/User');
const ShareLink = require('../models/ShareLink');
const config = require('../config/env');
const { previewKindForFile } = require('../config/fileTypes');
const { ApiError } = require('../utils/ApiError');
const { cleanFileName, withSuffix } = require('../utils/fileNames');
const { storageLocationLabel } = require('./storage.service');
const { isObjectId } = require('../utils/validate');

const DAY_MS = 24 * 60 * 60 * 1000;

/** Pick a name that is not used by another active file of the same owner. */
async function uniqueFileName(ownerId, desiredName, excludeId = null) {
  const baseName = cleanFileName(desiredName);
  let candidate = baseName;
  let counter = 1;

  for (;;) {
    const query = { owner: ownerId, name: candidate, isDeleted: false };
    if (excludeId) query._id = { $ne: excludeId };
    const exists = await File.exists(query);
    if (!exists) return candidate;
    counter += 1;
    candidate = withSuffix(baseName, ` (${counter})`);
    if (counter > 9999) {
      throw new ApiError(409, 'Too many files share this name. Rename one of them first.', 'NAME_CONFLICT');
    }
  }
}

function serializeFile(file) {
  const data = {
    id: String(file._id),
    name: file.name,
    originalName: file.originalName,
    type: file.type,
    typeLabel: file.typeLabel,
    mime: file.mime,
    extension: file.extension,
    previewKind: previewKindForFile(file),
    size: file.size,
    downloads: file.downloads || 0,
    storageLocation: storageLocationLabel(file.storage?.provider),
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
    isDeleted: Boolean(file.isDeleted),
    deletedAt: file.deletedAt || null,
  };

  if (file.isDeleted && file.deletedAt) {
    data.purgeAt = new Date(new Date(file.deletedAt).getTime() + config.trashRetentionDays * DAY_MS);
  }

  return data;
}

async function findOwnedActiveFile(ownerId, fileId) {
  if (!isObjectId(fileId)) throw new ApiError(404, 'File not found.', 'FILE_NOT_FOUND');
  const file = await File.findOne({ _id: fileId, owner: ownerId, isDeleted: false });
  if (!file) throw new ApiError(404, 'File not found. It may have been moved to trash.', 'FILE_NOT_FOUND');
  return file;
}

async function findOwnedTrashedFile(ownerId, fileId) {
  if (!isObjectId(fileId)) throw new ApiError(404, 'File not found in trash.', 'FILE_NOT_FOUND');
  const file = await File.findOne({ _id: fileId, owner: ownerId, isDeleted: true });
  if (!file) throw new ApiError(404, 'File not found in trash.', 'FILE_NOT_FOUND');
  return file;
}

/** Atomically reserve space so concurrent uploads cannot exceed the quota. */
async function reserveStorage(ownerId, bytes) {
  const user = await User.findOneAndUpdate(
    {
      _id: ownerId,
      $expr: {
        $lte: [
          { $add: [{ $ifNull: ['$storageUsed', 0] }, bytes] },
          { $ifNull: ['$storageLimit', config.defaultStorageLimit] },
        ],
      },
    },
    { $inc: { storageUsed: bytes } },
    { new: true }
  );
  return user;
}

/** Atomically release space, never going below zero. Supports an optional Mongo session. */
async function releaseStorage(ownerId, bytes, options = {}) {
  const updateOptions = options.session ? { session: options.session } : {};
  await User.updateOne(
    { _id: ownerId },
    [
      {
        $set: {
          storageUsed: {
            $max: [0, { $subtract: [{ $ifNull: ['$storageUsed', 0] }, bytes] }],
          },
        },
      },
    ],
    updateOptions
  );
}

const PURGE_CLAIM_TTL_MS = 5 * 60 * 1000;

/** Claim a trashed file for permanent deletion. Returns the claimed document or null. */
async function claimFileForPurge(fileId, ownerId = null, staleAfterMs = PURGE_CLAIM_TTL_MS) {
  const staleBefore = new Date(Date.now() - staleAfterMs);
  const query = {
    _id: fileId,
    isDeleted: true,
    $or: [{ purgeClaimedAt: null }, { purgeClaimedAt: { $lt: staleBefore } }],
  };
  if (ownerId) query.owner = ownerId;
  return File.findOneAndUpdate(query, { $set: { purgeClaimedAt: new Date() } }, { new: true });
}

/** Clear a purge claim so the file can be retried or restored. */
async function releasePurgeClaim(fileId) {
  await File.updateOne({ _id: fileId }, { $set: { purgeClaimedAt: null } });
}

/** Whether an error means MongoDB transactions are not supported. */
function isTransactionUnsupported(error) {
  const message = String(error?.message || '');
  return (
    /replica set/i.test(message) ||
    /transaction numbers are only allowed/i.test(message) ||
    error?.code === 20 ||
    error?.codeName === 'IllegalOperation'
  );
}

/**
 * Run work inside a transaction when the database supports it.
 * Falls back to non-transactional execution with a warning when it does not.
 */
async function runWithTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    let supported = true;
    try {
      await session.withTransaction(async () => {
        result = await work(session);
      });
    } catch (error) {
      if (isTransactionUnsupported(error)) {
        supported = false;
        console.warn('[storage] Transactions are not supported by this database; using non-transactional fallback.');
        result = await work(null);
      } else {
        throw error;
      }
    }
    return { result, transactionSupported: supported };
  } finally {
    session.endSession();
  }
}

/** Reconcile one user's stored usage against all retained file records. */
async function reconcileStorage(ownerId) {
  const files = await File.find({ owner: ownerId }).select('size').lean();
  const total = files.reduce((sum, file) => sum + (Number(file.size) || 0), 0);
  await User.updateOne({ _id: ownerId }, { $set: { storageUsed: total } });
  return total;
}

/** Reconcile storage for every user. */
async function reconcileAllStorage() {
  const users = await User.find({}).select('_id').lean();
  let reconciled = 0;
  for (const user of users) {
    await reconcileStorage(user._id);
    reconciled += 1;
  }
  return reconciled;
}

async function revokeSharesForFile(ownerId, fileId, now = new Date()) {
  const result = await ShareLink.updateMany(
    { owner: ownerId, file: fileId, revokedAt: null },
    { $set: { revokedAt: now } }
  );
  return result.modifiedCount || 0;
}

module.exports = {
  DAY_MS,
  PURGE_CLAIM_TTL_MS,
  uniqueFileName,
  serializeFile,
  findOwnedActiveFile,
  findOwnedTrashedFile,
  reserveStorage,
  releaseStorage,
  revokeSharesForFile,
  claimFileForPurge,
  releasePurgeClaim,
  runWithTransaction,
  isTransactionUnsupported,
  reconcileStorage,
  reconcileAllStorage,
};
