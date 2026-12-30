'use strict';

const bcrypt = require('bcryptjs');
const config = require('../config/env');
const File = require('../models/File');
const ShareLink = require('../models/ShareLink');
const { ApiError, asyncHandler } = require('../utils/ApiError');
const { parse, isObjectId } = require('../utils/validate');
const { generateShareToken } = require('../utils/tokens');
const { cleanFileName } = require('../utils/fileNames');
const { findOwnedActiveFile } = require('../services/file.service');
const { logActivity } = require('../services/activity.service');
const { sendShareEmail } = require('../services/email.service');
const {
  computeExpiry,
  shareStatus,
  shareUrl,
  serializeShare,
} = require('../services/share.service');
const { createShareSchema, updateShareSchema, sendShareSchema } = require('../validation/schemas');

const hashPassword = (value) => bcrypt.hash(value, config.bcryptRounds);

async function findOwnedShare(ownerId, shareId) {
  if (!isObjectId(shareId)) throw new ApiError(404, 'Share link not found.', 'SHARE_NOT_FOUND');
  const share = await ShareLink.findOne({ _id: shareId, owner: ownerId });
  if (!share) throw new ApiError(404, 'Share link not found.', 'SHARE_NOT_FOUND');
  return share;
}

async function newUniqueToken() {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const token = generateShareToken();
    if (!(await ShareLink.exists({ token }))) return token;
  }
  throw new Error('Could not generate a unique share token.');
}

const createShare = asyncHandler(async (req, res) => {
  const data = parse(createShareSchema, req.body);
  const file = await findOwnedActiveFile(req.user._id, data.fileId);
  const expiresAt = computeExpiry(data.expiresIn, data.expiresAt);

  const password = typeof data.password === 'string' && data.password.length > 0 ? data.password : null;
  const passwordHash = password ? await hashPassword(password) : null;
  const token = await newUniqueToken();

  const share = await ShareLink.create({
    owner: req.user._id,
    file: file._id,
    token,
    passwordHash,
    passwordProtected: Boolean(password),
    expiresAt,
    recipients: [],
  });

  let email = null;
  if (data.recipientEmail) {
    email = await sendShareEmail({
      to: data.recipientEmail,
      senderName: req.user.name,
      fileName: file.name,
      fileSize: file.size,
      link: shareUrl(token),
      message: data.message || '',
      expiresAt,
      passwordProtected: Boolean(password),
    });
    if (email.delivered) {
      share.recipients.push({ email: data.recipientEmail, sentAt: new Date() });
      await share.save();
      await logActivity({
        owner: req.user._id,
        type: 'share_sent',
        message: `Sent “${file.name}” to ${data.recipientEmail}.`,
        file: file._id,
        fileName: file.name,
        meta: { email: data.recipientEmail },
      });
    }
  }

  await logActivity({
    owner: req.user._id,
    type: 'share_created',
    message: `Created a share link for “${file.name}”${password ? ' with password protection' : ''}.`,
    file: file._id,
    fileName: file.name,
    meta: { expiresAt, passwordProtected: Boolean(password), shareId: share._id },
  });

  res.status(201).json({ share: serializeShare(share, file), email });
});

const listShares = asyncHandler(async (req, res) => {
  const shares = await ShareLink.find({ owner: req.user._id }).sort({ createdAt: -1 }).limit(300);
  const fileIds = [...new Set(shares.map((share) => String(share.file)))];
  const files = await File.find({ _id: { $in: fileIds }, owner: req.user._id });
  const fileMap = new Map(files.map((file) => [String(file._id), file]));

  const serialized = shares.map((share) => serializeShare(share, fileMap.get(String(share.file)) || null));
  const counts = { all: serialized.length, active: 0, expired: 0, revoked: 0, unavailable: 0 };
  for (const share of serialized) counts[share.status] += 1;

  res.json({ shares: serialized, counts });
});

const updateShare = asyncHandler(async (req, res) => {
  const data = parse(updateShareSchema, req.body);
  const share = await findOwnedShare(req.user._id, req.params.id);
  const file = await File.findById(share.file);

  if (share.revokedAt) {
    throw new ApiError(409, 'Revoked links cannot be changed. Create a new link instead.', 'SHARE_REVOKED');
  }

  if (data.expiresIn !== undefined) {
    share.expiresAt = computeExpiry(data.expiresIn, data.expiresAt);
  }

  if (data.password !== undefined) {
    if (data.password === null || data.password === '') {
      share.passwordHash = null;
      share.passwordProtected = false;
    } else {
      share.passwordHash = await hashPassword(data.password);
      share.passwordProtected = true;
    }
    // Changing the lock invalidates access already granted under the old password.
    share.accessVersion = (share.accessVersion || 0) + 1;
  }

  await share.save();

  await logActivity({
    owner: req.user._id,
    type: 'share_updated',
    message: `Updated the sharing settings for “${file ? file.name : 'a file'}”.`,
    file: share.file,
    fileName: file ? file.name : null,
    meta: { shareId: share._id },
  });

  res.json({ share: serializeShare(share, file), message: 'Sharing settings updated.' });
});

const revokeShare = asyncHandler(async (req, res) => {
  const share = await findOwnedShare(req.user._id, req.params.id);
  const file = await File.findById(share.file);

  if (!share.revokedAt) {
    share.revokedAt = new Date();
    share.accessVersion = (share.accessVersion || 0) + 1;
    await share.save();

    await logActivity({
      owner: req.user._id,
      type: 'share_revoked',
      message: `Revoked the share link for “${file ? file.name : 'a removed file'}”.`,
      file: share.file,
      fileName: file ? file.name : null,
      meta: { shareId: share._id },
    });
  }

  res.json({ share: serializeShare(share, file), message: 'Share link revoked. It can no longer be used.' });
});

const deleteShare = asyncHandler(async (req, res) => {
  const share = await findOwnedShare(req.user._id, req.params.id);
  const file = await File.findById(share.file);

  // Delete only this share record. The file, its storage asset and other share links stay untouched.
  const deleted = await ShareLink.deleteOne({ _id: share._id, owner: req.user._id });
  if (deleted.deletedCount !== 1) {
    throw new ApiError(404, 'Share link not found.', 'SHARE_NOT_FOUND');
  }

  await logActivity({
    owner: req.user._id,
    type: 'share_deleted',
    message: `Deleted the share link for “${file ? file.name : 'a removed file'}”.`,
    file: share.file,
    fileName: file ? file.name : null,
    meta: { shareId: share._id },
  });

  res.json({ message: 'Share link deleted. It can no longer be used.', id: String(share._id) });
});

const sendShare = asyncHandler(async (req, res) => {
  const { email, message } = parse(sendShareSchema, req.body);
  const share = await findOwnedShare(req.user._id, req.params.id);
  const file = await File.findById(share.file);

  if (shareStatus(share, file) !== 'active') {
    throw new ApiError(409, 'This link is no longer active. Update its expiry or create a new link first.', 'SHARE_NOT_ACTIVE');
  }

  const result = await sendShareEmail({
    to: email,
    senderName: req.user.name,
    fileName: file.name,
    fileSize: file.size,
    link: shareUrl(share.token),
    message: message || '',
    expiresAt: share.expiresAt,
    passwordProtected: Boolean(share.passwordProtected),
  });

  if (result.delivered) {
    share.recipients.push({ email, sentAt: new Date() });
    await share.save();
    await logActivity({
      owner: req.user._id,
      type: 'share_sent',
      message: `Sent “${file.name}” to ${email}.`,
      file: file._id,
      fileName: file.name,
      meta: { email },
    });
  }

  res.json({ share: serializeShare(share, file), email: result });
});

module.exports = { createShare, listShares, updateShare, revokeShare, deleteShare, sendShare };
