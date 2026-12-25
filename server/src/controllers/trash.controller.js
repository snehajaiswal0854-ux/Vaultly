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
  claimFileForPurge,
  releasePurgeClaim,
  runWithTransaction,
  PURGE_CLAIM_TTL_MS,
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
  const staleBefore = new Date(Date.now() - PURGE_CLAIM_TTL_MS);
  const restoredName = await uniqueFileName(req.user._id, file.name, file._id);

  const restored = await File.findOneAndUpdate(
    {
      _id: file._id,
      owner: req.user._id,
      isDeleted: true,
      $or: [{ purgeClaimedAt: null }, { purgeClaimedAt: { $lt: staleBefore } }],
    },
    { $set: { name: restoredName, isDeleted: false, deletedAt: null, purgeClaimedAt: null } },
    { new: true }
  );

  if (!restored) {
    throw new ApiError(409, 'This item is being permanently deleted. Try again in a moment.', 'FILE_PURGE_IN_PROGRESS');
  }

  await logActivity({
    owner: req.user._id,
    type: 'file_restored',
    message: `Restored “${restored.name}” from trash.`,
    file: restored._id,
    fileName: restored.name,
  });

  res.json({ message: `“${restored.name}” was restored to your files.`, file: serializeFile(restored) });
});

const deleteForever = asyncHandler(async (req, res) => {
  const file = await findOwnedTrashedFile(req.user._id, req.params.id);

  const claimed = await claimFileForPurge(file._id, req.user._id);
  if (!claimed) {
    throw new ApiError(409, 'This item is already being permanently deleted.', 'DELETE_IN_PROGRESS');
  }

  try {
    await deleteStored(file.storage);

    const { result } = await runWithTransaction(async (session) => {
      const opts = session ? { session } : {};
      const deleted = await File.deleteOne(
        { _id: file._id, owner: req.user._id, isDeleted: true, purgeClaimedAt: claimed.purgeClaimedAt },
        opts
      );
      if (deleted.deletedCount === 1) {
        await releaseStorage(req.user._id, file.size, opts);
      }
      return deleted;
    });

    if (result.deletedCount !== 1) {
      await releasePurgeClaim(file._id).catch(() => {});
      throw new ApiError(404, 'This item is no longer in your trash.', 'FILE_NOT_FOUND');
    }

    await logActivity({
      owner: req.user._id,
      type: 'file_purged',
      message: `Permanently deleted “${file.name}”.`,
      file: file._id,
      fileName: file.name,
      meta: { freedBytes: file.size },
    });

    res.json({ message: `“${file.name}” was permanently deleted.`, freedBytes: file.size });
  } catch (error) {
    await releasePurgeClaim(file._id).catch(() => {});
    throw error;
  }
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
    const claimed = await claimFileForPurge(file._id, req.user._id);
    if (!claimed) {
      failed += 1;
      continue;
    }

    try {
      await deleteStored(file.storage);

      const { result } = await runWithTransaction(async (session) => {
        const opts = session ? { session } : {};
        const deletedResult = await File.deleteOne(
          { _id: file._id, owner: req.user._id, isDeleted: true, purgeClaimedAt: claimed.purgeClaimedAt },
          opts
        );
        if (deletedResult.deletedCount === 1) {
          await releaseStorage(req.user._id, file.size, opts);
        }
        return deletedResult;
      });

      if (result.deletedCount === 1) {
        deleted += 1;
        freedBytes += file.size;
      } else {
        await releasePurgeClaim(file._id).catch(() => {});
      }
    } catch (error) {
      failed += 1;
      await releasePurgeClaim(file._id).catch(() => {});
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
