'use strict';

const config = require('../config/env');
const File = require('../models/File');
const { deleteStored } = require('./storage.service');
const { releaseStorage, DAY_MS, claimFileForPurge, releasePurgeClaim, runWithTransaction } = require('./file.service');

const cloudinary = config.cloudinaryConfigured ? require('cloudinary').v2 : null;

if (cloudinary) {
  cloudinary.config({
    cloud_name: config.cloudinary.cloudName,
    api_key: config.cloudinary.apiKey,
    api_secret: config.cloudinary.apiSecret,
    secure: true,
  });
}

async function purgeOneExpiredFile(file) {
  const claimed = await claimFileForPurge(file._id);
  if (!claimed) return false;

  try {
    await deleteStored(file.storage);

    const { result } = await runWithTransaction(async (session) => {
      const opts = session ? { session } : {};
      const deleted = await File.deleteOne(
        { _id: file._id, isDeleted: true, purgeClaimedAt: claimed.purgeClaimedAt },
        opts
      );
      if (deleted.deletedCount === 1) {
        await releaseStorage(file.owner, file.size, opts);
      }
      return deleted;
    });

    return result.deletedCount === 1;
  } catch (error) {
    await releasePurgeClaim(file._id).catch(() => {});
    throw error;
  }
}

/**
 * Permanently remove trash items that passed the retention window.
 */
async function purgeExpiredTrash() {
  const cutoff = new Date(Date.now() - config.trashRetentionDays * DAY_MS);
  const expired = await File.find({ isDeleted: true, deletedAt: { $lte: cutoff } }).limit(500);
  let removed = 0;

  for (const file of expired) {
    try {
      const wasRemoved = await purgeOneExpiredFile(file);
      if (wasRemoved) removed += 1;
    } catch (error) {
      console.error(`[cleanup] Could not purge file ${file._id}: ${error.message}`);
    }
  }

  if (removed > 0) {
    console.log(`[cleanup] Permanently removed ${removed} trash item(s) past the retention window.`);
  }
  return removed;
}

const ABANDONED_UPLOAD_AGE_MS = 24 * 60 * 60 * 1000;

async function purgeAbandonedUploads() {
  if (!config.cloudinaryConfigured || !cloudinary) return 0;

  const known = new Set(
    (await File.find({ 'storage.provider': 'cloudinary' }).select('storage.key').lean()).map(
      (file) => file.storage && file.storage.key
    ).filter(Boolean)
  );

  const threshold = Date.now() - ABANDONED_UPLOAD_AGE_MS;
  let removed = 0;

  for (const resourceType of ['raw', 'image', 'video']) {
    let nextCursor;
    do {
      let result;
      try {
        result = await cloudinary.api.resources({
          type: 'authenticated',
          resource_type: resourceType,
          prefix: config.cloudinary.folder,
          max_results: 100,
          next_cursor: nextCursor,
        });
      } catch (error) {
        console.error(`[cleanup] Could not list Cloudinary ${resourceType} resources: ${error.message}`);
        break;
      }

      const toDelete = [];
      for (const resource of result.resources || []) {
        if (known.has(resource.public_id)) continue;
        const createdAt = resource.created_at ? new Date(resource.created_at).getTime() : 0;
        if (createdAt && createdAt <= threshold) {
          toDelete.push(resource.public_id);
        }
      }

      if (toDelete.length > 0) {
        try {
          await cloudinary.api.delete_resources(toDelete, { type: 'authenticated', resource_type: resourceType });
          removed += toDelete.length;
        } catch (error) {
          console.error(`[cleanup] Could not delete abandoned ${resourceType} uploads: ${error.message}`);
        }
      }

      nextCursor = result.next_cursor;
    } while (nextCursor);
  }

  if (removed > 0) {
    console.log(`[cleanup] Removed ${removed} abandoned Cloudinary upload(s).`);
  }
  return removed;
}

module.exports = { purgeExpiredTrash, purgeAbandonedUploads };
