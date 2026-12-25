'use strict';

const config = require('../config/env');
const File = require('../models/File');
const { deleteStored } = require('./storage.service');
const { releaseStorage, DAY_MS } = require('./file.service');

/**
 * Permanently remove trash items that passed the retention window.
 * Runs at startup and every six hours. Failed items stay in trash and are retried later.
 */
async function purgeExpiredTrash() {
  const cutoff = new Date(Date.now() - config.trashRetentionDays * DAY_MS);
  const expired = await File.find({ isDeleted: true, deletedAt: { $lte: cutoff } }).limit(500);
  let removed = 0;

  for (const file of expired) {
    try {
      await deleteStored(file.storage);
      const result = await File.deleteOne({ _id: file._id, isDeleted: true });
      if (result.deletedCount === 1) {
        await releaseStorage(file.owner, file.size);
        removed += 1;
      }
    } catch (error) {
      console.error(`[cleanup] Could not purge file ${file._id}: ${error.message}`);
    }
  }

  if (removed > 0) {
    console.log(`[cleanup] Permanently removed ${removed} trash item(s) past the retention window.`);
  }
  return removed;
}

module.exports = { purgeExpiredTrash };
