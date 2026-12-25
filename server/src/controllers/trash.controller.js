'use strict';

const File = require('../models/File');
const config = require('../config/env');
const { ApiError, asyncHandler } = require('../utils/ApiError');
const { deleteStored } = require('../services/storage.service');
const { logActivity } = require('../services/activity.service');
const {
  serializeFile,
  findOwnedTrashedFile,
  uniqueFileName,
  releaseStorage,
} = require('../services/file.service');

const listTrash = asyncHandler(async (req, res) => {
  const files = await File.find({ owner: req.user._id, isDeleted: true }).sort({ deletedAt: -1 });
  res.json({
    files: files.map(serializeFile),
    retentionDays: config.trashRetentionDays,
  });
});

const restoreFile = asyncHandler(async (req, res) => {
  const file = await findOwnedTrashedFile(req.user._id, req.params.id);
  const restoredName = await uniqueFileName(req.user._id, file.name, file._id);

  file.name = restoredName;
  file.isDeleted = false;
  file.deletedAt = null;
  try {
    await file.save();
  } catch (error) {
    if (error.code === 11000) {
      throw new ApiError(409, 'A file with this name was just uploaded. Try restoring again.', 'NAME_CONFLICT');
    }
    throw error;
  }

  await logActivity({
    owner: req.user._id,
    type: 'file_restored',
    message: `Restored “${file.name}” from trash.`,
    file: file._id,
    fileName: file.name,
  });

  res.json({ message: `“${file.name}” was restored to your files.`, file: serializeFile(file) });
});

const deleteForever = asyncHandler(async (req, res) => {
  const file = await findOwnedTrashedFile(req.user._id, req.params.id);

  // Remove the stored object first. If that fails, the record stays so the user can retry.
  await deleteStored(file.storage);
  const result = await File.deleteOne({ _id: file._id, owner: req.user._id, isDeleted: true });
  if (result.deletedCount !== 1) {
    throw new ApiError(404, 'This item is no longer in your trash.', 'FILE_NOT_FOUND');
  }
  await releaseStorage(req.user._id, file.size);

  await logActivity({
    owner: req.user._id,
    type: 'file_purged',
    message: `Permanently deleted “${file.name}”.`,
    file: file._id,
    fileName: file.name,
    meta: { freedBytes: file.size },
  });

  res.json({ message: `“${file.name}” was permanently deleted.`, freedBytes: file.size });
});

const emptyTrash = asyncHandler(async (req, res) => {
  const files = await File.find({ owner: req.user._id, isDeleted: true });
  if (files.length === 0) {
    res.json({ message: 'Your trash is already empty.', deleted: 0, failed: 0, freedBytes: 0 });
    return;
  }

  let deleted = 0;
  let freedBytes = 0;
  let failed = 0;

  for (const file of files) {
    try {
      await deleteStored(file.storage);
      const result = await File.deleteOne({ _id: file._id, owner: req.user._id, isDeleted: true });
      if (result.deletedCount === 1) {
        await releaseStorage(req.user._id, file.size);
        deleted += 1;
        freedBytes += file.size;
      }
    } catch (error) {
      failed += 1;
      console.error(`[trash] Could not permanently delete ${file._id}: ${error.message}`);
    }
  }

  if (deleted === 0 && failed > 0) {
    throw new ApiError(502, 'None of the trash items could be deleted right now. Please try again.', 'TRASH_EMPTY_FAILED');
  }

  if (deleted > 0) {
    await logActivity({
      owner: req.user._id,
      type: 'trash_emptied',
      message: `Emptied trash: permanently deleted ${deleted} ${deleted === 1 ? 'item' : 'items'}.`,
      meta: { deleted, failed, freedBytes },
    });
  }

  let message = `Permanently deleted ${deleted} ${deleted === 1 ? 'item' : 'items'}.`;
  if (failed > 0) message += ` ${failed} could not be removed and ${failed === 1 ? 'is' : 'are'} still in trash.`;
  res.json({ message, deleted, failed, freedBytes });
});

module.exports = { listTrash, restoreFile, deleteForever, emptyTrash };
