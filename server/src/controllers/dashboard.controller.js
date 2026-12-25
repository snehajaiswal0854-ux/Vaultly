'use strict';

const File = require('../models/File');
const ShareLink = require('../models/ShareLink');
const User = require('../models/User');
const { Activity } = require('../models/Activity');
const { FILE_TYPE_BY_KEY } = require('../config/fileTypes');
const { asyncHandler } = require('../utils/ApiError');
const { serializeFile, DAY_MS } = require('../services/file.service');
const { serializeActivity } = require('../services/activity.service');

const getDashboard = asyncHandler(async (req, res) => {
  const owner = req.user._id;
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS);
  const activeFilter = { owner, isDeleted: false };

  const [user, totalFiles, uploadedThisWeek, totalDownloadsAgg, fileTypeRows, trashFiles, trashBytesAgg, recentFiles, recentActivity, activeFileIds] =
    await Promise.all([
      User.findById(owner),
      File.countDocuments(activeFilter),
      File.countDocuments({ ...activeFilter, createdAt: { $gte: weekAgo } }),
      ShareLink.aggregate([{ $match: { owner } }, { $group: { _id: null, total: { $sum: '$downloadCount' } } }]),
      File.aggregate([
        { $match: activeFilter },
        { $group: { _id: '$type', count: { $sum: 1 }, size: { $sum: '$size' } } },
        { $sort: { count: -1, size: -1 } },
      ]),
      File.countDocuments({ owner, isDeleted: true }),
      File.aggregate([{ $match: { owner, isDeleted: true } }, { $group: { _id: null, total: { $sum: '$size' } } }]),
      File.find(activeFilter).sort({ createdAt: -1 }).limit(5),
      Activity.find({ owner }).sort({ createdAt: -1 }).limit(6),
      File.distinct('_id', activeFilter),
    ]);

  let activeShares = [];
  if (activeFileIds.length > 0) {
    activeShares = await ShareLink.find({
      owner,
      revokedAt: null,
      file: { $in: activeFileIds },
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    })
      .select('file')
      .lean();
  }

  const sharedFiles = new Set(activeShares.map((share) => String(share.file))).size;
  const totalDownloads = totalDownloadsAgg[0]?.total || 0;
  const trashBytes = trashBytesAgg[0]?.total || 0;
  const storageUsed = user?.storageUsed || 0;
  const storageLimit = user?.storageLimit || 0;

  res.json({
    stats: {
      totalFiles,
      uploadedThisWeek,
      storageUsed,
      storageLimit,
      storageAvailable: Math.max(0, storageLimit - storageUsed),
      trashFiles,
      trashBytes,
      sharedFiles,
      activeLinks: activeShares.length,
      totalDownloads,
    },
    fileTypes: fileTypeRows.map((row) => ({
      key: row._id,
      label: FILE_TYPE_BY_KEY[row._id]?.label || 'Other',
      count: row.count,
      size: row.size,
    })),
    recentFiles: recentFiles.map(serializeFile),
    recentActivity: recentActivity.map(serializeActivity),
  });
});

module.exports = { getDashboard };
