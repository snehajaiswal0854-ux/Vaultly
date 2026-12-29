'use strict';

const bcrypt = require('bcryptjs');
const config = require('../config/env');
const { previewKindForFile } = require('../config/fileTypes');
const File = require('../models/File');
const ShareLink = require('../models/ShareLink');
const User = require('../models/User');
const { ApiError, asyncHandler } = require('../utils/ApiError');
const { parse } = require('../utils/validate');
const { signShareGrant } = require('../utils/tokens');
const { streamStoredFile } = require('../services/storage.service');
const { logActivity } = require('../services/activity.service');
const { loadShareContext, authorizeShareAccess } = require('../services/share.service');
const { shareMetaSchema } = require('../validation/schemas');

function publicOwnerName(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'A Vaultly member';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

const getShareMeta = asyncHandler(async (req, res) => {
  const { share, file } = await loadShareContext(req.params.token);
  const owner = await User.findById(share.owner).select('name');

  res.setHeader('Cache-Control', 'no-store');
  res.json({
    share: {
      requiresPassword: Boolean(share.passwordProtected),
      sharedBy: publicOwnerName(owner?.name),
      createdAt: share.createdAt,
      expiresAt: share.expiresAt || null,
      downloadCount: share.downloadCount || 0,
      lastDownloadedAt: share.lastDownloadedAt || null,
      file: {
        name: file.name,
        size: file.size,
        type: file.type,
        typeLabel: file.typeLabel,
        mime: file.mime,
        extension: file.extension,
        previewKind: previewKindForFile(file),
      },
    },
  });
});

const verifyShare = asyncHandler(async (req, res) => {
  const { share } = await loadShareContext(req.params.token);
  const { password } = parse(shareMetaSchema, req.body || {});

  if (share.passwordProtected) {
    const secret = await ShareLink.findById(share._id).select('+passwordHash');
    const valid = Boolean(secret?.passwordHash) && typeof password === 'string' && password.length > 0
      ? await bcrypt.compare(password, secret.passwordHash)
      : false;
    if (!valid) {
      throw new ApiError(401, 'That password is not correct. Check it with the person who shared the file.', 'INVALID_PASSWORD');
    }
  }

  res.setHeader('Cache-Control', 'no-store');
  res.json({
    grant: signShareGrant(share),
    expiresInSeconds: config.shareGrantTtlSeconds,
  });
});

const downloadSharedFile = asyncHandler(async (req, res) => {
  const { share, file } = await authorizeShareAccess(req.params.token, req.query.grant);
  const completed = await streamStoredFile(res, file, { inline: false, rangeHeader: req.headers.range });

  // Count one download per completed, non-range request.
  if (completed && !req.headers.range) {
    const now = new Date();
    await ShareLink.updateOne({ _id: share._id }, { $inc: { downloadCount: 1 }, $set: { lastDownloadedAt: now } });
    await File.updateOne({ _id: file._id }, { $inc: { downloads: 1 } });
    await logActivity({
      owner: share.owner,
      type: 'share_download',
      message: `Someone downloaded “${file.name}” from your share link.`,
      file: file._id,
      fileName: file.name,
      meta: { shareId: share._id },
    });
  }
});

const previewSharedFile = asyncHandler(async (req, res) => {
  const { file } = await authorizeShareAccess(req.params.token, req.query.grant);
  if (!previewKindForFile(file)) {
    throw new ApiError(415, 'Preview is not available for this file type.', 'PREVIEW_NOT_SUPPORTED');
  }
  await streamStoredFile(res, file, { inline: true, rangeHeader: req.headers.range });
});

module.exports = { getShareMeta, verifyShare, downloadSharedFile, previewSharedFile };
