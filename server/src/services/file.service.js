'use strict';

const File = require('../models/File');
const User = require('../models/User');
const ShareLink = require('../models/ShareLink');
const config = require('../config/env');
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
    previewKind: file.previewKind || null,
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

/** Atomically release space, never going below zero. */
async function releaseStorage(ownerId, bytes) {
  await User.updateOne({ _id: ownerId }, [
    {
      $set: {
        storageUsed: {
          $max: [0, { $subtract: [{ $ifNull: ['$storageUsed', 0] }, bytes] }],
        },
      },
    },
  ]);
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
  uniqueFileName,
  serializeFile,
  findOwnedActiveFile,
  findOwnedTrashedFile,
  reserveStorage,
  releaseStorage,
  revokeSharesForFile,
};
