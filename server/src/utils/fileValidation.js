'use strict';

const path = require('path');
const { TextDecoder } = require('util');
const { ApiError } = require('./ApiError');
const { EXTENSION_INDEX, FILE_TYPE_BY_KEY } = require('../config/fileTypes');
const { cleanFileName, splitName } = require('./fileNames');
const { sha256 } = require('./tokens');

let fileTypeLoader = null;
async function detectBinary(buffer) {
  if (!fileTypeLoader) fileTypeLoader = import('file-type');
  const mod = await fileTypeLoader;
  return mod.fileTypeFromBuffer(buffer);
}

function decodeText(buffer) {
  if (buffer.includes(0)) return null;
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    // Reject data that is mostly control characters even if it decodes as UTF-8.
    let suspicious = 0;
    const sample = text.slice(0, 4096);
    for (let i = 0; i < sample.length; i += 1) {
      const code = sample.charCodeAt(i);
      if (code < 9 || (code > 13 && code < 32)) suspicious += 1;
    }
    if (sample.length > 0 && suspicious / sample.length > 0.02) return null;
    return text.replace(/^\uFEFF/, '');
  } catch {
    return null;
  }
}

/**
 * Validate an uploaded buffer against its extension, client MIME type and real content.
 * Returns the metadata that is safe to store.
 */
async function validateUpload({ buffer, originalName, declaredMime }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ApiError(422, 'This file is empty. Choose a file with content.', 'EMPTY_FILE');
  }

  const safeName = cleanFileName(originalName);
  const rawExtension = splitName(safeName).extension.toLowerCase();
  const extension = rawExtension === 'jpeg' ? 'jpg' : rawExtension;
  const entry = EXTENSION_INDEX.get(extension);

  if (!entry) {
    throw new ApiError(
      415,
      `Files of type ${rawExtension ? `.${rawExtension}` : '(no extension)'} are not supported.`,
      'UNSUPPORTED_FILE_TYPE'
    );
  }

  const { type, variant } = entry;
  const clientMime = String(declaredMime || '').toLowerCase().split(';')[0].trim();
  const genericMime = !clientMime || clientMime === 'application/octet-stream';

  if (type.key === 'text') {
    const text = decodeText(buffer);
    if (text === null) {
      throw new ApiError(415, 'This text file does not contain valid UTF-8 text.', 'INVALID_FILE_CONTENT');
    }
    if (variant.parseJson) {
      try {
        JSON.parse(text);
      } catch {
        throw new ApiError(415, 'This file is not valid JSON.', 'INVALID_FILE_CONTENT');
      }
    }
  } else {
    const detected = await detectBinary(buffer);
    if (!detected) {
      throw new ApiError(415, 'The file content does not match a supported file type.', 'INVALID_FILE_CONTENT');
    }

    const legacyOffice = !variant.detected && type.detected && type.detected.includes('cfb');
    const expectedDetected = variant.detected || type.detected;
    // Legacy Office formats all share the Compound File Binary container. The extension picks the variant.
    const variantExpectsCfb = legacyOffice;
    const allowedDetected = variantExpectsCfb
      ? type.variants.find((item) => item.extensions.includes(rawExtension === 'jpeg' ? 'jpeg' : rawExtension))?.detected || []
      : expectedDetected || [];

    const detectedExt = detected.ext === 'jpeg' ? 'jpg' : detected.ext;
    const allowedNormalized = allowedDetected.map((ext) => (ext === 'jpeg' ? 'jpg' : ext));
    const extMatches = allowedNormalized.includes(detectedExt) || allowedNormalized.includes(detected.ext);

    if (!extMatches) {
      throw new ApiError(
        415,
        'The file content does not match its extension. Upload a genuine file of a supported type.',
        'FILE_TYPE_MISMATCH'
      );
    }

    if (!genericMime && !variant.mimes.includes(clientMime)) {
      throw new ApiError(415, 'The file MIME type does not match its extension.', 'MIME_TYPE_MISMATCH');
    }
  }

  const canonicalMime =
    variant.canonicalMime || (clientMime && variant.mimes.includes(clientMime) ? clientMime : variant.mimes[0]);

  return {
    originalName: safeName,
    extension,
    rawExtension,
    type: type.key,
    typeLabel: type.label,
    previewKind: type.previewKind,
    mime: canonicalMime,
    size: buffer.length,
    checksum: sha256(buffer),
  };
}

function isPreviewable(previewKind) {
  return Boolean(previewKind && FILE_TYPE_BY_KEY[previewKind]);
}

module.exports = { validateUpload, isPreviewable, decodeText };
