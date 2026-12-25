'use strict';

const MAX_NAME_LENGTH = 180;

/** Remove path parts, control characters and characters that are unsafe in file names. */
function cleanFileName(input) {
  let name = String(input || '');
  name = name.replace(/\\/g, '/');
  name = name.split('/').pop() || '';
  name = name
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .replace(/[. ]+$/, '');

  if (!name) name = 'untitled';
  return truncateName(name, MAX_NAME_LENGTH);
}

function splitName(name) {
  const clean = String(name || '');
  const index = clean.lastIndexOf('.');
  if (index <= 0 || index === clean.length - 1) return { base: clean, extension: '' };
  return { base: clean.slice(0, index), extension: clean.slice(index + 1) };
}

function truncateName(name, maxLength = MAX_NAME_LENGTH) {
  if (name.length <= maxLength) return name;
  const { base, extension } = splitName(name);
  const extPart = extension ? `.${extension.slice(0, 16)}` : '';
  const room = Math.max(1, maxLength - extPart.length);
  return `${base.slice(0, room).trimEnd()}${extPart}`;
}

function withSuffix(name, suffix) {
  const { base, extension } = splitName(name);
  const extPart = extension ? `.${extension}` : '';
  return truncateName(`${base}${suffix}${extPart}`);
}

/** Build an RFC 5987 safe Content-Disposition header value. */
function contentDisposition(name, inline = false) {
  const type = inline ? 'inline' : 'attachment';
  const fallback = cleanFileName(name).replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(cleanFileName(name)).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${type}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

module.exports = { MAX_NAME_LENGTH, cleanFileName, splitName, truncateName, withSuffix, contentDisposition };
