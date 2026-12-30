'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { Readable } = require('stream');
const cloudinary = require('cloudinary').v2;
const config = require('../config/env');
const { ApiError } = require('../utils/ApiError');
const { contentDisposition } = require('../utils/fileNames');

if (config.cloudinaryConfigured) {
  cloudinary.config({
    cloud_name: config.cloudinary.cloudName,
    api_key: config.cloudinary.apiKey,
    api_secret: config.cloudinary.apiSecret,
    secure: true,
  });
}

function localPathFor(key) {
  const root = path.resolve(config.storageDir);
  const resolved = path.resolve(root, key);
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    throw new ApiError(400, 'Invalid storage key.', 'INVALID_STORAGE_KEY');
  }
  return resolved;
}

/**
 * Store a validated buffer in private storage.
 * Cloudinary assets use the "authenticated" delivery type and are never publicly reachable.
 */
async function uploadBuffer(buffer, { ownerId, extension }) {
  if (config.storageProvider === 'cloudinary') {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `${config.cloudinary.folder}/${ownerId}`,
          public_id: crypto.randomUUID(),
          resource_type: 'auto',
          type: 'authenticated',
          overwrite: false,
        },
        (error, result) => {
          if (error || !result) {
            console.error('[storage] Cloudinary upload failed:', error?.message || 'unknown error');
            reject(new ApiError(502, 'The file could not be saved to cloud storage. Please try again.', 'STORAGE_UPLOAD_FAILED'));
            return;
          }
          resolve({
            provider: 'cloudinary',
            key: result.public_id,
            resourceType: result.resource_type || 'raw',
            format: result.format || '',
          });
        }
      );
      stream.end(buffer);
    });
  }

  const safeExtension = String(extension || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  const key = `${ownerId}/${crypto.randomUUID()}.${safeExtension}`;
  const target = localPathFor(key);
  try {
    await fsp.mkdir(path.dirname(target), { recursive: true });
    await fsp.writeFile(target, buffer, { flag: 'wx', mode: 0o600 });
  } catch (error) {
    console.error('[storage] Local write failed:', error.message);
    throw new ApiError(500, 'The file could not be saved. Please try again.', 'STORAGE_UPLOAD_FAILED');
  }
  return { provider: 'local', key, resourceType: 'raw', format: safeExtension };
}

async function deleteStored(storage) {
  if (!storage || !storage.key) return;

  if (storage.provider === 'local') {
    try {
      await fsp.unlink(localPathFor(storage.key));
    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.error('[storage] Local delete failed:', error.message);
        throw new ApiError(502, 'The stored file could not be removed. Please try again.', 'STORAGE_DELETE_FAILED');
      }
    }
    return;
  }

  try {
    const result = await cloudinary.uploader.destroy(storage.key, {
      resource_type: storage.resourceType || 'raw',
      type: 'authenticated',
      invalidate: true,
    });
    if (!['ok', 'not found'].includes(result.result)) {
      throw new Error(`Unexpected Cloudinary response: ${result.result}`);
    }
  } catch (error) {
    console.error('[storage] Cloudinary delete failed:', error.message);
    throw new ApiError(502, 'The stored file could not be removed from cloud storage. Please try again.', 'STORAGE_DELETE_FAILED');
  }
}

function cloudinarySignedUrl(storage) {
  const options = {
    type: 'authenticated',
    resource_type: storage.resourceType || 'raw',
    sign_url: true,
    secure: true,
  };
  const key = String(storage.key || '');
  const format = String(storage.format || '').toLowerCase();
  // Raw Cloudinary assets can already include the extension in the public id. Adding the format
  // again creates a URL such as "file.docx.docx", which Cloudinary answers with 404.
  const keyAlreadyHasFormat = Boolean(format) && key.toLowerCase().endsWith(`.${format}`);
  if (format && !keyAlreadyHasFormat) options.format = storage.format;
  return cloudinary.url(key, options);
}

function parseRange(rangeHeader, size) {
  if (!rangeHeader) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(rangeHeader).trim());
  if (!match || (match[1] === '' && match[2] === '')) return 'invalid';

  let start;
  let end;
  if (match[1] === '') {
    const suffix = Number(match[2]);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return 'invalid';
    start = Math.max(size - suffix, 0);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  }

  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= size) return 'invalid';
  return { start, end };
}

function setDeliveryHeaders(res, file, { status, contentLength, contentRange, inline }) {
  res.status(status);
  // Text and JSON are always stored as UTF-8. Say so, so browsers never guess another encoding.
  const isUtf8Text = file.mime.startsWith('text/') || file.mime === 'application/json';
  res.setHeader('Content-Type', isUtf8Text ? `${file.mime}; charset=utf-8` : file.mime);
  res.setHeader('Content-Length', String(contentLength));
  res.setHeader('Content-Disposition', contentDisposition(file.name, inline));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Accept-Ranges', 'bytes');
  if (contentRange) res.setHeader('Content-Range', contentRange);
}

/**
 * Stream a byte range from an upstream body when the storage provider ignored the Range header.
 * Stops reading upstream as soon as the requested bytes were sent.
 */
async function pipeRangeSlice(res, upstreamBody, start, end) {
  const reader = upstreamBody.getReader();
  const total = end - start + 1;
  let offset = 0;
  let written = 0;
  let clientClosed = false;
  const onClose = () => {
    clientClosed = true;
  };
  res.on('close', onClose);

  try {
    while (written < total && !clientClosed) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
      const chunkStart = offset;
      offset += chunk.length;
      if (offset <= start) continue;
      const from = Math.max(0, start - chunkStart);
      const take = Math.min(chunk.length - from, total - written);
      if (take <= 0) continue;
      written += take;
      if (!res.write(chunk.subarray(from, from + take))) {
        await new Promise((resolve) => res.once('drain', resolve));
      }
    }
  } catch (error) {
    console.error('[storage] Cloudinary stream failed:', error.message);
    if (!res.writableEnded) res.destroy(error);
    return false;
  } finally {
    res.off('close', onClose);
    reader.cancel().catch(() => {});
  }

  if (clientClosed) return false;
  if (written < total) {
    res.destroy(new Error('The stored file ended before the requested range.'));
    return false;
  }

  return new Promise((resolve) => {
    const finish = (value) => {
      res.off('finish', onFinish);
      res.off('close', onDone);
      resolve(value);
    };
    const onFinish = () => finish(true);
    const onDone = () => finish(false);
    res.on('finish', onFinish);
    res.on('close', onDone);
    res.end();
  });
}

/**
 * Stream a stored file through the API, with Range support for audio, video and PDF previews.
 * Resolves true when the response finished, false when the client closed early.
 */
async function streamStoredFile(res, file, { inline = false, rangeHeader } = {}) {
  const size = file.size;
  const range = parseRange(rangeHeader, size);
  if (range === 'invalid') {
    res.status(416).setHeader('Content-Range', `bytes */${size}`);
    res.end();
    return false;
  }

  if (file.storage.provider === 'local') {
    const target = localPathFor(file.storage.key);
    let stat;
    try {
      stat = await fsp.stat(target);
    } catch {
      throw new ApiError(404, 'The stored file is no longer available.', 'STORED_FILE_MISSING');
    }

    const actualSize = stat.size;
    if (range && range.end >= actualSize) {
      range.end = actualSize - 1;
      if (range.start > range.end) {
        res.status(416).setHeader('Content-Range', `bytes */${actualSize}`);
        res.end();
        return false;
      }
    }

    const status = range ? 206 : 200;
    const contentLength = range ? range.end - range.start + 1 : actualSize;
    const contentRange = range ? `bytes ${range.start}-${range.end}/${actualSize}` : undefined;
    setDeliveryHeaders(res, file, { status, contentLength, contentRange, inline });

    return new Promise((resolve) => {
      const stream = fs.createReadStream(target, range ? { start: range.start, end: range.end } : undefined);
      let settled = false;
      const finish = (value) => {
        if (!settled) {
          settled = true;
          resolve(value);
        }
      };
      stream.on('error', (error) => {
        console.error('[storage] Local read failed:', error.message);
        if (!res.headersSent) finish(false);
        res.destroy(error);
        finish(false);
      });
      res.on('finish', () => finish(true));
      res.on('close', () => finish(false));
      stream.pipe(res);
    });
  }

  if (!config.cloudinaryConfigured) {
    throw new ApiError(502, 'Cloud storage is not configured on this server.', 'STORAGE_NOT_CONFIGURED');
  }

  const signedUrl = cloudinarySignedUrl(file.storage);
  const upstreamHeaders = {};
  if (range) upstreamHeaders.Range = `bytes=${range.start}-${range.end}`;

  let upstream;
  try {
    upstream = await fetch(signedUrl, { headers: upstreamHeaders });
  } catch (error) {
    console.error('[storage] Cloudinary fetch failed:', error.message);
    throw new ApiError(502, 'Cloud storage is temporarily unavailable. Please try again.', 'STORAGE_UNAVAILABLE');
  }

  if (upstream.status === 401) {
    console.error('[storage] Cloudinary delivery denied:', upstream.headers.get('x-cld-error') || 'unknown');
    throw new ApiError(
      502,
      'Cloud storage blocks PDF and ZIP delivery. In Cloudinary Settings > Security, turn on "Allow delivery of PDF and ZIP files", then try again.',
      'STORAGE_DELIVERY_BLOCKED'
    );
  }

  if (![200, 206].includes(upstream.status) || !upstream.body) {
    console.error('[storage] Cloudinary returned an unexpected status:', upstream.status);
    throw new ApiError(502, 'Cloud storage could not deliver this file. Please try again.', 'STORAGE_UNAVAILABLE');
  }

  // Cloudinary ignores the Range header for raw assets and sends the whole body with 200.
  // Slice the requested bytes here so text previews stay small and 206 responses are accurate.
  if (range && upstream.status === 200) {
    setDeliveryHeaders(res, file, {
      status: 206,
      contentLength: range.end - range.start + 1,
      contentRange: `bytes ${range.start}-${range.end}/${size}`,
      inline,
    });
    return pipeRangeSlice(res, upstream.body, range.start, range.end);
  }

  const usePartial = Boolean(range) && upstream.status === 206;
  if (usePartial) {
    setDeliveryHeaders(res, file, {
      status: 206,
      contentLength: upstream.headers.get('content-length') || range.end - range.start + 1,
      contentRange: upstream.headers.get('content-range') || `bytes ${range.start}-${range.end}/${size}`,
      inline,
    });
  } else {
    setDeliveryHeaders(res, file, {
      status: 200,
      contentLength: upstream.headers.get('content-length') || size,
      inline,
    });
  }

  return new Promise((resolve) => {
    const stream = Readable.fromWeb(upstream.body);
    let settled = false;
    const finish = (value) => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };
    stream.on('error', (error) => {
      console.error('[storage] Cloudinary stream failed:', error.message);
      res.destroy(error);
      finish(false);
    });
    res.on('finish', () => finish(true));
    res.on('close', () => finish(false));
    stream.pipe(res);
  });
}

function storageLocationLabel(provider) {
  return provider === 'cloudinary' ? 'Cloudinary private storage' : 'Local private storage';
}

module.exports = { uploadBuffer, deleteStored, cloudinarySignedUrl, streamStoredFile, storageLocationLabel };
