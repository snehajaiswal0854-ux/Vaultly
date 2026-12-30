'use strict';

const mongoose = require('mongoose');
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

const ABANDONED_UPLOAD_AGE_MS = 24 * 60 * 60 * 1000;
const ABANDONED_MAX_DELETES = 25;
const CLEANUP_FOLDER_RE = /^[A-Za-z0-9][A-Za-z0-9/_-]{1,80}$/;
const LOOKS_LIKE_TEST_DB_RE = /(^|[-_])(test|testing|dev|development|local|staging)($|[-_])/i;
const SAFE_PUBLIC_ID_RE = /^[A-Za-z0-9][A-Za-z0-9/_.-]*$/;

/**
 * Fail-closed check for every destructive cleanup or reconciliation action.
 * It requires production mode, explicit write opt-in, a confirmed database name and a safe folder name.
 */
function cleanupSafety() {
  const reasons = [];
  const dbName = mongoose.connection?.db?.databaseName || '';
  const folder = String(config.cloudinary.folder || '');

  if (!config.isProduction) reasons.push('not_production');
  if (!config.cleanupAllowWrites) reasons.push('writes_not_enabled');
  if (!dbName) reasons.push('database_unknown');
  else {
    if (LOOKS_LIKE_TEST_DB_RE.test(dbName)) reasons.push('database_looks_like_test');
    if (!config.cleanupExpectedDbName || dbName !== config.cleanupExpectedDbName) reasons.push('database_not_confirmed');
  }
  if (!CLEANUP_FOLDER_RE.test(folder) || folder.includes('..') || folder.endsWith('/')) reasons.push('folder_invalid');
  if (!config.cleanupExpectedFolder || config.cleanupExpectedFolder !== folder) reasons.push('folder_not_confirmed');

  return { ok: reasons.length === 0, reasons, dbName, folder };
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
 * Refuses to run unless the cleanup safety checks pass.
 */
async function purgeExpiredTrash() {
  const safety = cleanupSafety();
  if (!safety.ok) {
    console.warn(`[cleanup] Skipped expired-trash purge: ${safety.reasons.join(', ')}`);
    return 0;
  }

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

/**
 * Remove old unreferenced Cloudinary assets. Fail-closed:
 * - only runs in production with explicit write opt-in and confirmed DB/folder identity,
 * - reports candidates only when dry-run is on (the default),
 * - never touches assets referenced by any file record (including trashed files),
 * - aborts when too many candidates or no referenced files exist.
 */
async function purgeAbandonedUploads() {
  const safety = cleanupSafety();
  const dryRun = config.cleanupAbandonedDryRun !== false;
  const result = { scanned: 0, candidates: 0, removed: 0, dryRun, skipped: true, reason: '' };

  if (!config.cloudinaryConfigured || !cloudinary) {
    result.reason = 'not_configured';
    return result;
  }
  if (!safety.ok) {
    result.reason = safety.reasons.join(', ');
    console.warn(`[cleanup] Skipped abandoned-upload sweep: ${result.reason}`);
    return result;
  }

  const folder = safety.folder;
  const folderPrefix = `${folder}/`;
  const knownRows = await File.find({ 'storage.provider': 'cloudinary' }).select('storage.key').lean();
  const known = new Set(knownRows.map((file) => file.storage && file.storage.key).filter(Boolean));
  if (known.size === 0) {
    result.reason = 'no_referenced_files';
    console.warn('[cleanup] Skipped abandoned-upload sweep: the confirmed database has no Cloudinary file records.');
    return result;
  }

  const threshold = Date.now() - ABANDONED_UPLOAD_AGE_MS;
  const candidates = [];

  for (const resourceType of ['raw', 'image', 'video']) {
    let nextCursor;
    do {
      let listed;
      try {
        listed = await cloudinary.api.resources({
          type: 'authenticated',
          resource_type: resourceType,
          prefix: folderPrefix,
          max_results: 100,
          next_cursor: nextCursor,
        });
      } catch (error) {
        console.error(`[cleanup] Could not list Cloudinary ${resourceType} resources: ${error.message}`);
        result.reason = 'list_failed';
        return result;
      }

      for (const resource of listed.resources || []) {
        result.scanned += 1;
        const publicId = resource.public_id;
        if (typeof publicId !== 'string' || !publicId.startsWith(folderPrefix)) continue;
        if (!SAFE_PUBLIC_ID_RE.test(publicId) || publicId.includes('..')) continue;
        if (known.has(publicId)) continue;
        const createdAt = resource.created_at ? new Date(resource.created_at).getTime() : 0;
        if (!createdAt || createdAt > threshold) continue;
        candidates.push({ public_id: publicId, resource_type: resourceType });
      }

      nextCursor = listed.next_cursor;
    } while (nextCursor);
  }

  result.candidates = candidates.length;
  if (candidates.length === 0) {
    result.skipped = false;
    result.reason = 'nothing_to_remove';
    return result;
  }
  if (candidates.length > ABANDONED_MAX_DELETES) {
    result.reason = 'candidate_threshold_exceeded';
    console.warn(`[cleanup] Refusing abandoned-upload sweep: ${candidates.length} candidates exceed the safety limit of ${ABANDONED_MAX_DELETES}.`);
    return result;
  }
  if (dryRun) {
    result.skipped = false;
    result.reason = 'dry_run';
    console.log(`[cleanup] Dry run: ${candidates.length} old unreferenced Cloudinary asset(s) would be removed.`);
    return result;
  }

  const groups = new Map();
  for (const candidate of candidates) {
    if (!groups.has(candidate.resource_type)) groups.set(candidate.resource_type, []);
    groups.get(candidate.resource_type).push(candidate.public_id);
  }
  for (const [resourceType, ids] of groups) {
    try {
      const response = await cloudinary.api.delete_resources(ids, { type: 'authenticated', resource_type: resourceType });
      const deleted = response.deleted || {};
      for (const id of ids) {
        if (deleted[id] === 'deleted') result.removed += 1;
      }
    } catch (error) {
      console.error(`[cleanup] Could not delete abandoned ${resourceType} uploads: ${error.message}`);
      result.reason = 'delete_failed';
    }
  }

  if (result.removed > 0) {
    console.log(`[cleanup] Removed ${result.removed} abandoned Cloudinary upload(s).`);
  }
  result.skipped = false;
  if (!result.reason) result.reason = result.removed === candidates.length ? 'removed' : 'partial';
  return result;
}

module.exports = { purgeExpiredTrash, purgeAbandonedUploads, cleanupSafety };
