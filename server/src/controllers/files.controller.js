'use strict';

const File = require('../models/File');
const ShareLink = require('../models/ShareLink');
const User = require('../models/User');
const config = require('../config/env');
const { ApiError, asyncHandler } = require('../utils/ApiError');
const { parse } = require('../utils/validate');
const { validateUpload } = require('../utils/fileValidation');
const { cleanFileName, splitName } = require('../utils/fileNames');
const { uploadBuffer, deleteStored, streamStoredFile } = require('../services/storage.service');
const { logActivity } = require('../services/activity.service');
const {
  uniqueFileName,
  serializeFile,
  findOwnedActiveFile,
  reserveStorage,
  releaseStorage,
  revokeSharesForFile,
} = require('../services/file.service');
const { renameFileSchema, listFilesQuerySchema } = require('../validation/schemas');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function mb(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const uploadFile = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(422, 'Choose a file to upload.', 'NO_FILE');
  }

  const meta = await validateUpload({
    buffer: req.file.buffer,
    originalName: req.file.originalname,
    declaredMime: req.file.mimetype,
  });

  const available = Math.max(0, req.user.storageLimit - req.user.storageUsed);
  if (meta.size > available) {
    throw new ApiError(
      507,
      `This upload needs ${mb(meta.size)}, but only ${mb(available)} is available. Empty your trash or remove files to free up space.`,
      'STORAGE_QUOTA_EXCEEDED'
    );
  }

  let stored = null;
  let reserved = false;
  let fileDoc = null;

  try {
    stored = await uploadBuffer(req.file.buffer, { ownerId: req.user._id, extension: meta.extension });

    const updatedUser = await reserveStorage(req.user._id, meta.size);
    if (!updatedUser) {
      throw new ApiError(
        507,
        'There is not enough storage space for this file. Empty your trash or remove files to free up space.',
        'STORAGE_QUOTA_EXCEEDED'
      );
    }
    reserved = true;

    let desiredName = await uniqueFileName(req.user._id, meta.originalName);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        fileDoc = await File.create({
          owner: req.user._id,
          name: desiredName,
          originalName: meta.originalName,
          type: meta.type,
          typeLabel: meta.typeLabel,
          mime: meta.mime,
          extension: meta.extension,
          previewKind: meta.previewKind,
          size: meta.size,
          checksum: meta.checksum,
          storage: stored,
        });
        break;
      } catch (error) {
        // A parallel upload of the same name won the unique index. Pick the next free name and retry.
        if (error.code === 11000 && attempt < 4) {
          desiredName = await uniqueFileName(req.user._id, meta.originalName);
          continue;
        }
        throw error;
      }
    }
    if (!fileDoc) throw new Error('Could not save the uploaded file record.');
  } catch (error) {
    if (reserved) await releaseStorage(req.user._id, meta.size).catch(() => {});
    if (stored) await deleteStored(stored).catch((cleanupError) => console.error('[upload rollback]', cleanupError.message));
    throw error;
  }

  await logActivity({
    owner: req.user._id,
    type: 'upload',
    message: `Uploaded “${fileDoc.name}”.`,
    file: fileDoc._id,
    fileName: fileDoc.name,
    meta: { size: fileDoc.size, type: fileDoc.type },
  });

  res.status(201).json({ file: serializeFile(fileDoc) });
});

const listFiles = asyncHandler(async (req, res) => {
  const query = parse(listFilesQuerySchema, req.query);
  const filter = { owner: req.user._id, isDeleted: false };

  if (query.type !== 'all') filter.type = query.type;
  if (query.search) filter.name = { $regex: escapeRegex(query.search), $options: 'i' };

  const sort = { [query.sort]: query.order === 'asc' ? 1 : -1, _id: -1 };
  const skip = (query.page - 1) * query.limit;

  const [files, total] = await Promise.all([
    File.find(filter).sort(sort).skip(skip).limit(query.limit),
    File.countDocuments(filter),
  ]);

  res.json({
    files: files.map(serializeFile),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
    maxFileSizeBytes: config.maxFileSize,
  });
});

const getFile = asyncHandler(async (req, res) => {
  const file = await findOwnedActiveFile(req.user._id, req.params.id);
  const now = new Date();
  const activeShares = await ShareLink.countDocuments({
    owner: req.user._id,
    file: file._id,
    revokedAt: null,
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  });

  res.json({ file: serializeFile(file), activeShares });
});

const downloadFile = asyncHandler(async (req, res) => {
  const file = await findOwnedActiveFile(req.user._id, req.params.id);
  const completed = await streamStoredFile(res, file, { inline: false, rangeHeader: req.headers.range });

  if (completed && !req.headers.range) {
    await File.updateOne({ _id: file._id }, { $inc: { downloads: 1 } });
    await logActivity({
      owner: req.user._id,
      type: 'download',
      message: `You downloaded “${file.name}”.`,
      file: file._id,
      fileName: file.name,
    });
  }
});

const previewFile = asyncHandler(async (req, res) => {
  const file = await findOwnedActiveFile(req.user._id, req.params.id);
  if (!file.previewKind) {
    throw new ApiError(415, 'Preview is not available for this file type. Download it to open it.', 'PREVIEW_NOT_SUPPORTED');
  }
  await streamStoredFile(res, file, { inline: true, rangeHeader: req.headers.range });
});

const renameFile = asyncHandler(async (req, res) => {
  const { name } = parse(renameFileSchema, req.body);
  const file = await findOwnedActiveFile(req.user._id, req.params.id);

  let cleaned = cleanFileName(name);
  const parts = splitName(cleaned);
  const allowedExtensions = file.extension === 'jpg' ? ['jpg', 'jpeg'] : [file.extension.toLowerCase()];

  if (!parts.extension) {
    cleaned = cleanFileName(`${cleaned}.${file.extension}`);
  } else if (!allowedExtensions.includes(parts.extension.toLowerCase())) {
    throw new ApiError(422, `Keep the original .${file.extension} extension so the file stays valid.`, 'EXTENSION_CHANGE_NOT_ALLOWED');
  }

  if (cleaned === file.name) {
    res.json({ file: serializeFile(file) });
    return;
  }

  const duplicate = await File.exists({
    owner: req.user._id,
    name: cleaned,
    isDeleted: false,
    _id: { $ne: file._id },
  });
  if (duplicate) {
    throw new ApiError(409, 'You already have a file with that name. Choose a different name.', 'NAME_CONFLICT');
  }

  const oldName = file.name;
  file.name = cleaned;
  try {
    await file.save();
  } catch (error) {
    if (error.code === 11000) {
      throw new ApiError(409, 'You already have a file with that name. Choose a different name.', 'NAME_CONFLICT');
    }
    throw error;
  }

  await logActivity({
    owner: req.user._id,
    type: 'file_renamed',
    message: `Renamed “${oldName}” to “${cleaned}”.`,
    file: file._id,
    fileName: cleaned,
    meta: { oldName, newName: cleaned },
  });

  res.json({ file: serializeFile(file), message: 'File renamed.' });
});

const deleteFile = asyncHandler(async (req, res) => {
  const file = await findOwnedActiveFile(req.user._id, req.params.id);
  const now = new Date();

  // Soft delete: the file stays in trash and keeps using its storage until permanently removed.
  file.isDeleted = true;
  file.deletedAt = now;
  await file.save();

  // A link to a trashed file must never work.
  const revokedLinks = await revokeSharesForFile(req.user._id, file._id, now);

  const linkNote = revokedLinks > 0 ? ` and revoked ${revokedLinks} share ${revokedLinks === 1 ? 'link' : 'links'}` : '';
  await logActivity({
    owner: req.user._id,
    type: 'file_deleted',
    message: `Moved “${file.name}” to trash${linkNote}.`,
    file: file._id,
    fileName: file.name,
    meta: { revokedLinks },
  });

  res.json({
    message: `“${file.name}” was moved to trash.`,
    revokedLinks,
    file: serializeFile(file),
  });
});

module.exports = { uploadFile, listFiles, getFile, downloadFile, previewFile, renameFile, deleteFile };
