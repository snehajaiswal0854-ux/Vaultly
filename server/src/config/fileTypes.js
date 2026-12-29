'use strict';

/**
 * The allow-list of file types Vaultly accepts.
 * `detected` lists the extensions that content sniffing may return for the type.
 * Text formats have `detected: null` and are validated with a UTF-8 text check instead.
 */
const FILE_TYPES = [
  {
    key: 'pdf',
    label: 'PDF',
    previewKind: 'pdf',
    detected: ['pdf'],
    variants: [{ extensions: ['pdf'], mimes: ['application/pdf'] }],
  },
  {
    key: 'doc',
    label: 'Document',
    previewKind: null,
    detected: ['cfb', 'docx'],
    variants: [
      { extensions: ['doc'], mimes: ['application/msword'], detected: ['cfb'], previewKind: null },
      {
        extensions: ['docx'],
        mimes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
        detected: ['docx'],
        previewKind: 'docx',
      },
    ],
  },
  {
    key: 'sheet',
    label: 'Spreadsheet',
    previewKind: null,
    detected: ['cfb', 'xlsx'],
    variants: [
      { extensions: ['xls'], mimes: ['application/vnd.ms-excel'], detected: ['cfb'] },
      {
        extensions: ['xlsx'],
        mimes: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
        detected: ['xlsx'],
      },
    ],
  },
  {
    key: 'slides',
    label: 'Presentation',
    previewKind: null,
    detected: ['cfb', 'pptx'],
    variants: [
      { extensions: ['ppt'], mimes: ['application/vnd.ms-powerpoint'], detected: ['cfb'] },
      {
        extensions: ['pptx'],
        mimes: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
        detected: ['pptx'],
      },
    ],
  },
  {
    key: 'image',
    label: 'Image',
    previewKind: 'image',
    detected: ['jpg', 'png', 'gif', 'webp'],
    variants: [
      { extensions: ['jpg', 'jpeg'], mimes: ['image/jpeg'], detected: ['jpg', 'jpeg'] },
      { extensions: ['png'], mimes: ['image/png'], detected: ['png'] },
      { extensions: ['gif'], mimes: ['image/gif'], detected: ['gif'] },
      { extensions: ['webp'], mimes: ['image/webp'], detected: ['webp'] },
    ],
  },
  {
    key: 'archive',
    label: 'Archive',
    previewKind: null,
    detected: ['zip'],
    variants: [{ extensions: ['zip'], mimes: ['application/zip', 'application/x-zip-compressed'], detected: ['zip'] }],
  },
  {
    key: 'text',
    label: 'Text',
    previewKind: 'text',
    detected: null,
    variants: [
      { extensions: ['txt', 'md'], mimes: ['text/plain', 'text/markdown'], canonicalMime: 'text/plain' },
      { extensions: ['csv'], mimes: ['text/csv'], canonicalMime: 'text/csv' },
      { extensions: ['json'], mimes: ['application/json'], canonicalMime: 'application/json', parseJson: true },
    ],
  },
  {
    key: 'video',
    label: 'Video',
    previewKind: 'video',
    detected: ['mp4', 'm4v'],
    variants: [{ extensions: ['mp4'], mimes: ['video/mp4'], detected: ['mp4', 'm4v'] }],
  },
  {
    key: 'audio',
    label: 'Audio',
    previewKind: 'audio',
    detected: ['mp3', 'wav'],
    variants: [
      { extensions: ['mp3'], mimes: ['audio/mpeg', 'audio/mp3'], detected: ['mp3'] },
      { extensions: ['wav'], mimes: ['audio/wav', 'audio/x-wav', 'audio/wave'], detected: ['wav'] },
    ],
  },
];

const FILE_TYPE_BY_KEY = Object.fromEntries(FILE_TYPES.map((type) => [type.key, type]));

const EXTENSION_INDEX = new Map();
for (const type of FILE_TYPES) {
  for (const variant of type.variants) {
    for (const extension of variant.extensions) {
      EXTENSION_INDEX.set(extension, { type, variant });
    }
  }
}

const ALLOWED_EXTENSIONS = [...EXTENSION_INDEX.keys()].sort();

/** Preview kind for a stored extension. Variant settings override the type setting. */
function previewKindForExtension(extension) {
  const normalized = String(extension || '').toLowerCase();
  const entry = EXTENSION_INDEX.get(normalized === 'jpeg' ? 'jpg' : normalized);
  if (!entry) return null;
  if (entry.variant && entry.variant.previewKind !== undefined) return entry.variant.previewKind;
  return entry.type.previewKind || null;
}

/** Preview kind for a file record. Old records without a stored value fall back to the extension. */
function previewKindForFile(file) {
  if (!file) return null;
  if (file.previewKind) return file.previewKind;
  return previewKindForExtension(file.extension);
}

const FILTER_TYPES = ['all', ...FILE_TYPES.map((type) => type.key)];

const SHARE_STATUSES = ['active', 'expired', 'revoked', 'unavailable'];

module.exports = {
  FILE_TYPES,
  FILE_TYPE_BY_KEY,
  EXTENSION_INDEX,
  ALLOWED_EXTENSIONS,
  previewKindForExtension,
  previewKindForFile,
  FILTER_TYPES,
  SHARE_STATUSES,
};
