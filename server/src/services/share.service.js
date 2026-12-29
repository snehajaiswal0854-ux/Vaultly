'use strict';

const config = require('../config/env');
const { previewKindForFile } = require('../config/fileTypes');
const ShareLink = require('../models/ShareLink');
const File = require('../models/File');
const { ApiError } = require('../utils/ApiError');
const { verifyShareGrant } = require('../utils/tokens');

const EXPIRY_PRESETS = {
  '1d': 1 * 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
};
const MIN_CUSTOM_EXPIRY_MS = 5 * 60 * 1000;
const MAX_CUSTOM_EXPIRY_MS = 5 * 365 * 24 * 60 * 60 * 1000;

function computeExpiry(expiresIn = '7d', customExpiresAt = null) {
  if (expiresIn === 'never') return null;
  if (Object.prototype.hasOwnProperty.call(EXPIRY_PRESETS, expiresIn)) {
    return new Date(Date.now() + EXPIRY_PRESETS[expiresIn]);
  }
  if (expiresIn === 'custom') {
    const date = new Date(customExpiresAt);
    if (!customExpiresAt || Number.isNaN(date.getTime())) {
      throw new ApiError(422, 'Choose a valid expiry date and time.', 'INVALID_EXPIRY');
    }
    const delta = date.getTime() - Date.now();
    if (delta < MIN_CUSTOM_EXPIRY_MS) {
      throw new ApiError(422, 'The expiry time must be at least 5 minutes in the future.', 'INVALID_EXPIRY');
    }
    if (delta > MAX_CUSTOM_EXPIRY_MS) {
      throw new ApiError(422, 'The expiry time cannot be more than 5 years from now.', 'INVALID_EXPIRY');
    }
    return date;
  }
  throw new ApiError(422, 'Choose a valid link expiry option.', 'INVALID_EXPIRY');
}

function shareStatus(share, file, now = new Date()) {
  if (share.revokedAt) return 'revoked';
  if (!file || file.isDeleted) return 'unavailable';
  if (share.expiresAt && new Date(share.expiresAt).getTime() <= now.getTime()) return 'expired';
  return 'active';
}

function shareUrl(token) {
  return `${config.clientUrl}/share/${token}`;
}

function serializeShare(share, file) {
  return {
    id: String(share._id),
    token: share.token,
    url: shareUrl(share.token),
    fileId: String(share.file),
    fileName: file ? file.name : null,
    fileType: file ? file.type : null,
    fileTypeLabel: file ? file.typeLabel : null,
    fileSize: file ? file.size : null,
    filePreviewKind: file ? previewKindForFile(file) : null,
    fileExtension: file ? file.extension : null,
    status: shareStatus(share, file),
    passwordProtected: Boolean(share.passwordProtected),
    expiresAt: share.expiresAt || null,
    revokedAt: share.revokedAt || null,
    createdAt: share.createdAt,
    updatedAt: share.updatedAt,
    downloadCount: share.downloadCount || 0,
    lastDownloadedAt: share.lastDownloadedAt || null,
    recipients: (share.recipients || []).map((recipient) => ({
      email: recipient.email,
      sentAt: recipient.sentAt,
    })),
  };
}

/** Load a link and enforce revoked, unavailable and expired states. */
async function loadShareContext(token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 128 || !/^[A-Za-z0-9_-]+$/.test(token)) {
    throw new ApiError(404, 'This share link is not valid.', 'SHARE_NOT_FOUND');
  }

  const share = await ShareLink.findOne({ token });
  if (!share) throw new ApiError(404, 'This share link is not valid.', 'SHARE_NOT_FOUND');

  if (share.revokedAt) {
    throw new ApiError(410, 'This share link has been revoked by its owner.', 'SHARE_REVOKED');
  }

  const file = await File.findById(share.file);
  if (!file || file.isDeleted) {
    throw new ApiError(404, 'The shared file is no longer available.', 'SHARE_FILE_MISSING');
  }

  if (share.expiresAt && new Date(share.expiresAt).getTime() <= Date.now()) {
    throw new ApiError(410, 'This share link has expired.', 'SHARE_EXPIRED');
  }

  return { share, file };
}

/** Authorize a download or preview using a short-lived grant issued after password verification. */
async function authorizeShareAccess(token, grant) {
  const context = await loadShareContext(token);
  if (!grant || typeof grant !== 'string') {
    throw new ApiError(401, 'Request access to this file before downloading it.', 'SHARE_ACCESS_REQUIRED');
  }

  let payload;
  try {
    payload = verifyShareGrant(grant);
  } catch {
    throw new ApiError(401, 'Your access to this file has expired. Please verify the link again.', 'SHARE_ACCESS_EXPIRED');
  }

  if (
    payload.scope !== 'share_grant' ||
    payload.sid !== String(context.share._id) ||
    payload.fid !== String(context.share.file) ||
    (payload.av || 0) !== (context.share.accessVersion || 0)
  ) {
    throw new ApiError(401, 'Your access to this file is not valid. Please verify the link again.', 'SHARE_ACCESS_INVALID');
  }

  return context;
}

module.exports = {
  computeExpiry,
  shareStatus,
  shareUrl,
  serializeShare,
  loadShareContext,
  authorizeShareAccess,
};
