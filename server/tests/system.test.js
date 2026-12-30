'use strict';

/**
 * Isolated Vaultly system tests.
 * - Uses an in-memory MongoDB database (mongodb-memory-server) named vaultly_audit_mem.
 * - Uses a fake Cloudinary cloud name and an in-process mock for upload, lookup, delete, list and delivery.
 * - Never reads production credentials, never calls api.cloudinary.com, never touches production data.
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { Writable } = require('node:stream');
const { crc32 } = require('node:zlib');
const { MongoMemoryServer } = require('mongodb-memory-server');

const CLOUD_NAME = 'test-cloud';
const FOLDER = 'vaultly-test-folder';
const CLIENT_URL = 'https://vaultly-test.example';
const DB_NAME = 'vaultly_audit_mem';

const cloud = { store: new Map(), fetchLog: [], destroys: [], originalFetch: null };
const ctx = { users: {}, files: {}, tokens: {} };

let mongod;
let mongoose;
let config;
let models;
let cleanup;
let server;
let baseUrl;

/* ------------------------------- fixtures ------------------------------- */

const { pathToFileURL } = require('node:url');
const fileTypeUrl = pathToFileURL(require.resolve('file-type')).href;

function buildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + data.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, end]);
}

const contentTypes = (override) =>
  `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/>${override}</Types>`;

function makeFixtures() {
  const cfb = () => Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(1024)]);
  const mp3 = Buffer.alloc(417 * 2);
  Buffer.from('fffb9064', 'hex').copy(mp3, 0);
  Buffer.from('fffb9064', 'hex').copy(mp3, 417);
  return {
    pdf: Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n', 'latin1'),
    doc: cfb(),
    xls: cfb(),
    ppt: cfb(),
    docx: buildZip([
      { name: '[Content_Types].xml', data: contentTypes('<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>') },
      { name: 'word/document.xml', data: '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello Vaultly</w:t></w:r></w:p></w:body></w:document>' },
    ]),
    xlsx: buildZip([
      { name: '[Content_Types].xml', data: contentTypes('<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>') },
      { name: 'xl/workbook.xml', data: '<workbook/>' },
    ]),
    pptx: buildZip([
      { name: '[Content_Types].xml', data: contentTypes('<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>') },
      { name: 'ppt/presentation.xml', data: '<presentation/>' },
    ]),
    zip: buildZip([{ name: 'hello.txt', data: 'hello zip' }]),
    jpg: Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex'),
    png: Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from('0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082', 'hex')]),
    gif: Buffer.from('47494638396101000100800000000000ffffff21f90401000000002c00000000010001000002024401003b', 'hex'),
    webp: Buffer.concat([Buffer.from('52494646', 'hex'), Buffer.from('24000000', 'hex'), Buffer.from('5745425056503820', 'hex'), Buffer.alloc(32)]),
    mp4: Buffer.from('000000186674797069736f6d0000020069736f6d69736f32617663316d703431', 'hex'),
    mp3,
    wav: Buffer.concat([Buffer.from('52494646', 'hex'), Buffer.from('24000000', 'hex'), Buffer.from('57415645666d7420', 'hex'), Buffer.alloc(40)]),
    txt: Buffer.from('hello vaultly text file\n', 'utf8'),
    md: Buffer.from('# Vaultly notes\n\n- one\n- two\n', 'utf8'),
    csv: Buffer.from('name,size\nalpha,10\nbeta,20\n', 'utf8'),
    json: Buffer.from('{"service":"vaultly","ok":true}\n', 'utf8'),
  };
}

const SIGNATURES = Object.fromEntries(
  Object.keys(makeFixtures()).map((ext) => [ext, { name: ext, mime: ext === 'txt' || ext === 'md' ? 'text/plain' : ext === 'csv' ? 'text/csv' : ext === 'json' ? 'application/json' : ext === 'jpg' ? 'image/jpeg' : ext === 'png' ? 'image/png' : ext === 'gif' ? 'image/gif' : ext === 'webp' ? 'image/webp' : ext === 'pdf' ? 'application/pdf' : ext === 'doc' ? 'application/msword' : ext === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : ext === 'xls' ? 'application/vnd.ms-excel' : ext === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : ext === 'ppt' ? 'application/vnd.ms-powerpoint' : ext === 'pptx' ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation' : ext === 'zip' ? 'application/zip' : ext === 'mp4' ? 'video/mp4' : ext === 'mp3' ? 'audio/mpeg' : ext === 'wav' ? 'audio/wav' : 'application/octet-stream' }])
);
const FIXTURES = makeFixtures();

const EXPECTED = {
  pdf: { type: 'pdf', preview: 'pdf', resource: 'raw' },
  doc: { type: 'doc', preview: null, resource: 'raw' },
  docx: { type: 'doc', preview: 'docx', resource: 'raw' },
  xls: { type: 'sheet', preview: null, resource: 'raw' },
  xlsx: { type: 'sheet', preview: null, resource: 'raw' },
  ppt: { type: 'slides', preview: null, resource: 'raw' },
  pptx: { type: 'slides', preview: null, resource: 'raw' },
  jpg: { type: 'image', preview: 'image', resource: 'image' },
  jpeg: { type: 'image', preview: 'image', resource: 'image' },
  png: { type: 'image', preview: 'image', resource: 'image' },
  gif: { type: 'image', preview: 'image', resource: 'image' },
  webp: { type: 'image', preview: 'image', resource: 'image' },
  zip: { type: 'archive', preview: null, resource: 'raw' },
  txt: { type: 'text', preview: 'text', resource: 'raw' },
  md: { type: 'text', preview: 'text', resource: 'raw' },
  csv: { type: 'text', preview: 'text', resource: 'raw' },
  json: { type: 'text', preview: 'text', resource: 'raw' },
  mp4: { type: 'video', preview: 'video', resource: 'video' },
  mp3: { type: 'audio', preview: 'audio', resource: 'raw' },
  wav: { type: 'audio', preview: 'audio', resource: 'raw' },
};
const ALLOWED_EXTENSIONS = ['csv', 'doc', 'docx', 'gif', 'jpeg', 'jpg', 'json', 'md', 'mp3', 'mp4', 'pdf', 'png', 'ppt', 'pptx', 'txt', 'wav', 'webp', 'xls', 'xlsx', 'zip'];

/* ----------------------------- cloud mock ------------------------------ */

function metaOf(entry) {
  return {
    public_id: entry.public_id,
    resource_type: entry.resource_type,
    type: entry.type,
    format: entry.format,
    bytes: entry.buffer.length,
    created_at: entry.createdAt,
  };
}

function putAsset({ public_id, resource_type, format = '', buffer, createdAt = new Date().toISOString(), type = 'authenticated' }) {
  cloud.store.set(`${resource_type}:${public_id}`, { public_id, resource_type, format, buffer, createdAt, type });
}

function installCloudMock(cloudinary) {
  cloudinary.uploader.upload_stream = (options, callback) => {
    const chunks = [];
    const stream = new Writable({
      write(chunk, _encoding, done) {
        chunks.push(chunk);
        done();
      },
    });
    stream.on('finish', async () => {
      try {
        if (options.type !== 'authenticated') throw new Error('mock requires authenticated uploads');
        const buffer = Buffer.concat(chunks);
        let detected = null;
        try {
          const ft = await import(fileTypeUrl);
          detected = await ft.fileTypeFromBuffer(buffer);
        } catch {
          detected = null;
        }
        let resourceType = options.resource_type;
        if (!resourceType || resourceType === 'auto') {
          if (detected && ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(detected.ext)) resourceType = 'image';
          else if (detected && detected.ext === 'mp4') resourceType = 'video';
          else resourceType = 'raw';
        }
        const publicId = options.folder ? `${options.folder}/${options.public_id}` : options.public_id;
        const format = resourceType === 'raw' ? '' : (detected ? detected.ext : '');
        const key = `${resourceType}:${publicId}`;
        if (cloud.store.has(key) && !options.overwrite) throw new Error('mock asset already exists');
        putAsset({ public_id: publicId, resource_type: resourceType, format, buffer, type: 'authenticated' });
        callback(null, { ...metaOf(cloud.store.get(key)) });
      } catch (error) {
        callback(error);
      }
    });
    return stream;
  };

  cloudinary.api.resource = async (publicId, options = {}) => {
    const entry = cloud.store.get(`${options.resource_type || 'image'}:${publicId}`);
    if (!entry || entry.type !== (options.type || 'upload')) {
      const error = new Error('Resource not found');
      error.error = { http_code: 404 };
      throw error;
    }
    return metaOf(entry);
  };

  cloudinary.api.resources = async (options = {}) => {
    const prefix = options.prefix || '';
    const resources = [...cloud.store.values()]
      .filter((entry) => entry.resource_type === (options.resource_type || 'image') && entry.type === (options.type || 'upload') && entry.public_id.startsWith(prefix))
      .map(metaOf);
    return { resources };
  };

  cloudinary.api.delete_resources = async (ids, options = {}) => {
    const deleted = {};
    for (const id of ids) {
      const key = `${options.resource_type || 'image'}:${id}`;
      const entry = cloud.store.get(key);
      if (entry && entry.type === (options.type || 'upload')) {
        cloud.store.delete(key);
        deleted[id] = 'deleted';
      } else {
        deleted[id] = 'not_found';
      }
    }
    return { deleted };
  };

  cloudinary.uploader.destroy = async (publicId, options = {}) => {
    const key = `${options.resource_type || 'image'}:${publicId}`;
    cloud.destroys.push({ publicId, resourceType: options.resource_type, type: options.type });
    const entry = cloud.store.get(key);
    if (entry && entry.type === (options.type || 'upload')) {
      cloud.store.delete(key);
      return { result: 'ok' };
    }
    return { result: 'not found' };
  };
}

async function mockCloudFetch(url, init) {
  const parsed = new URL(url);
  const pathName = decodeURIComponent(parsed.pathname);
  const match = /^\/[^/]+\/(raw|image|video)\/([^/]+)\/(?:s--[^/]+--\/)?(?:v\d+\/)?(.+)$/.exec(pathName);
  const range = init.headers?.Range || init.headers?.range || null;
  cloud.fetchLog.push({ url, resourceType: match?.[1], type: match?.[2], range });
  if (!match) return new Response('not found', { status: 404 });
  const [, resourceType, type, rest] = match;
  if (type !== 'authenticated') return new Response('not found', { status: 404 });
  const entry = [...cloud.store.values()].find(
    (item) =>
      item.resource_type === resourceType &&
      item.type === 'authenticated' &&
      (rest === item.public_id || (item.format && rest === `${item.public_id}.${item.format}`))
  );
  if (!entry) return new Response('not found', { status: 404 });

  if (range && resourceType === 'raw') {
    // Cloudinary ignores Range for raw assets and sends the full body with 200.
    return new Response(entry.buffer, { status: 200, headers: { 'content-length': String(entry.buffer.length) } });
  }
  if (range) {
    const parsedRange = /^bytes=(\d+)-(\d*)$/.exec(String(range));
    if (parsedRange) {
      const start = Number(parsedRange[1]);
      const end = parsedRange[2] ? Math.min(Number(parsedRange[2]), entry.buffer.length - 1) : entry.buffer.length - 1;
      const slice = entry.buffer.subarray(start, end + 1);
      return new Response(slice, {
        status: 206,
        headers: { 'content-length': String(slice.length), 'content-range': `bytes ${start}-${end}/${entry.buffer.length}` },
      });
    }
  }
  return new Response(entry.buffer, { status: 200, headers: { 'content-length': String(entry.buffer.length) } });
}

function installFetchMock() {
  cloud.originalFetch = global.fetch;
  global.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.startsWith('https://res.cloudinary.com/')) return mockCloudFetch(url, init);
    return cloud.originalFetch(input, init);
  };
}

/* ----------------------------- HTTP helpers ----------------------------- */

async function request(method, path, { token, body, form, headers = {}, raw = false } = {}) {
  const options = { method, headers: { ...headers } };
  if (token) options.headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const response = await cloud.originalFetch(`${baseUrl}/api${path}`, { ...options, body: payload });
  const type = response.headers.get('content-type') || '';
  const wantsBinary = raw && response.status < 400;
  const data = !wantsBinary && type.includes('application/json') ? await response.json() : Buffer.from(await response.arrayBuffer());
  return { status: response.status, data, headers: response.headers };
}

async function register(name, email) {
  const response = await request('POST', '/auth/register', {
    body: { name, email, password: 'Passw0rd!123' },
  });
  assert.equal(response.status, 201, `register ${email}: ${JSON.stringify(response.data)}`);
  return { token: response.data.token, id: response.data.user.id };
}

async function uploadMultipart(token, name, mime, buffer) {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mime }), name);
  return request('POST', '/files', { token, form });
}

function putDirect(publicId, ext, buffer, resourceType, format = ext, createdAt) {
  putAsset({ public_id: publicId, resource_type: resourceType, format, buffer, createdAt });
}

/** Counters are updated just after the response finishes, so poll briefly instead of racing. */
async function waitFor(check, timeoutMs = 3000) {
  const started = Date.now();
  for (;;) {
    if (await check()) return true;
    if (Date.now() - started > timeoutMs) return false;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
}

/* -------------------------------- setup --------------------------------- */

before(async () => {
  mongod = await MongoMemoryServer.create({ binary: { version: '8.3.16' } });
  const uri = mongod.getUri(DB_NAME);

  Object.assign(process.env, {
    NODE_ENV: 'test',
    PORT: '0',
    CLIENT_URL,
    JWT_SECRET: 'test-only-jwt-secret-that-is-at-least-32-chars',
    SHARE_GRANT_SECRET: 'test-only-share-grant-secret-32-chars',
    MONGODB_URI: uri,
    CLOUDINARY_CLOUD_NAME: CLOUD_NAME,
    CLOUDINARY_API_KEY: 'test-key',
    CLOUDINARY_API_SECRET: 'test-secret',
    CLOUDINARY_FOLDER: FOLDER,
    MAX_FILE_SIZE_BYTES: String(50 * 1024 * 1024),
    DEFAULT_STORAGE_LIMIT_BYTES: String(512 * 1024 * 1024),
    TRASH_RETENTION_DAYS: '30',
    TRUST_PROXY: 'false',
    CRON_SECRET: '',
    CLEANUP_ALLOW_WRITES: 'false',
    CLEANUP_ABANDONED_DRY_RUN: 'true',
    CLEANUP_EXPECTED_DB_NAME: '',
    CLEANUP_EXPECTED_FOLDER: '',
    SMTP_HOST: '',
    SMTP_FROM: '',
  });

  mongoose = require('mongoose');
  await mongoose.connect(uri);

  const cloudinary = require('cloudinary').v2;
  installCloudMock(cloudinary);
  installFetchMock();

  config = require('../src/config/env');
  if (config.cloudinary.cloudName !== CLOUD_NAME || !config.mongoUri.includes('127.0.0.1')) {
    throw new Error('Test safety guard failed: refusing to run with real credentials.');
  }
  cleanup = require('../src/services/cleanup.service');
  models = {
    File: require('../src/models/File'),
    ShareLink: require('../src/models/ShareLink'),
    User: require('../src/models/User'),
    Activity: require('../src/models/Activity'),
  };

  const app = require('../src/app');
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  ctx.users.owner = await register('Owner User', 'owner@example.com');
  ctx.users.other = await register('Other User', 'other@example.com');
  ctx.users.quota = await register('Quota User', 'quota@example.com');
  ctx.users.cleanup = await register('Cleanup User', 'cleanup@example.com');
  ctx.users.race = await register('Race User', 'race@example.com');
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (mongoose) await mongoose.disconnect();
  if (mongod) await mongod.stop();
  if (cloud.originalFetch) global.fetch = cloud.originalFetch;
});

/* --------------------------------- tests -------------------------------- */

test('meta reports the exact supported file types and 50 MB limit without secrets', async () => {
  const response = await request('GET', '/meta');
  assert.equal(response.status, 200);
  assert.deepEqual(response.data.allowedExtensions, ALLOWED_EXTENSIONS);
  assert.equal(response.data.maxFileSizeBytes, 50 * 1024 * 1024);
  assert.equal(response.data.maxFileSizeMb, 50);
  assert.equal(response.data.storageProvider, 'cloudinary');
  assert.equal(response.data.emailConfigured, false);
  const text = JSON.stringify(response.data);
  assert.ok(!text.includes('test-secret'));
  assert.ok(!text.includes(CLOUD_NAME));
});

test('every declared file type uploads, previews when supported, downloads, shares and deletes the link safely', async (t) => {
  const owner = ctx.users.owner;
  for (const ext of ALLOWED_EXTENSIONS) {
    await t.test(`.${ext}`, async () => {
      const fixtureExt = ext === 'jpeg' ? 'jpg' : ext;
      const buffer = FIXTURES[fixtureExt];
      const mime = ext === 'jpeg' ? 'image/jpeg' : SIGNATURES[fixtureExt].mime;
      const expected = EXPECTED[ext];
      const name = `sample-${ext}.${ext}`;

      const beforeUser = await models.User.findById(owner.id);
      const beforeCount = await models.File.countDocuments({ owner: owner.id });

      const upload = await uploadMultipart(owner.token, name, mime, buffer);
      assert.equal(upload.status, 201, `${name}: ${JSON.stringify(upload.data)}`);
      const file = upload.data.file;
      assert.equal(file.extension, fixtureExt);
      assert.equal(file.type, expected.type);
      assert.equal(file.previewKind, expected.preview);
      assert.equal(file.size, buffer.length);
      assert.match(file.storageLocation, /Cloudinary/);

      const afterCount = await models.File.countDocuments({ owner: owner.id });
      assert.equal(afterCount, beforeCount + 1, 'exactly one record created');
      const record = await models.File.findById(file.id);
      assert.equal(record.checksum.length, 64);
      assert.equal(record.storage.provider, 'cloudinary');
      assert.equal(record.storage.resourceType, expected.resource);
      const assetKey = `${record.storage.resourceType}:${record.storage.key}`;
      assert.ok(cloud.store.has(assetKey), 'asset stored with authenticated type');
      assert.equal(cloud.store.get(assetKey).type, 'authenticated');
      const afterUser = await models.User.findById(owner.id);
      assert.equal(afterUser.storageUsed - beforeUser.storageUsed, buffer.length, 'storage quota is exact');

      // Details
      const details = await request('GET', `/files/${file.id}`, { token: owner.token });
      assert.equal(details.status, 200);
      assert.equal(details.data.file.name, name);

      // Preview (never changes download counters)
      const preview = await request('GET', `/files/${file.id}/preview`, { token: owner.token, raw: true });
      if (expected.preview) {
        assert.equal(preview.status, 200, `preview ${name}: ${JSON.stringify(preview.data)}`);
        assert.ok(Buffer.isBuffer(preview.data) && preview.data.equals(buffer), 'preview bytes match');
      } else {
        assert.equal(preview.status, 415);
        assert.equal(preview.data.code, 'PREVIEW_NOT_SUPPORTED');
      }
      assert.equal((await models.File.findById(file.id)).downloads, 0, 'preview does not count as a download');

      // Download
      const download = await request('GET', `/files/${file.id}/download`, { token: owner.token, raw: true });
      assert.equal(download.status, 200);
      assert.ok(download.data.equals(buffer), 'download bytes match');
      assert.ok(await waitFor(async () => (await models.File.findById(file.id)).downloads === 1), 'download counter increments once');

      // Secure sharing
      const created = await request('POST', '/shares', { token: owner.token, body: { fileId: file.id, expiresIn: '7d' } });
      assert.equal(created.status, 201, `share ${name}: ${JSON.stringify(created.data)}`);
      const share = created.data.share;
      assert.equal(share.status, 'active');
      assert.equal(share.url, `${CLIENT_URL}/share/${share.token}`);
      assert.ok(share.token.length >= 40);
      assert.equal(share.fileName, name);
      assert.equal(share.passwordProtected, false);
      assert.ok(share.expiresAt && share.createdAt);

      const sharedMeta = await request('GET', `/share/${share.token}`);
      assert.equal(sharedMeta.status, 200);
      assert.equal(sharedMeta.data.share.file.name, name);
      assert.equal(sharedMeta.data.share.file.previewKind, expected.preview);
      assert.ok(!JSON.stringify(sharedMeta.data).toLowerCase().includes('cloudinary'), 'share meta never exposes storage details');
      assert.ok(!JSON.stringify(sharedMeta.data).includes(record.storage.key), 'share meta never exposes private keys');

      const verified = await request('POST', `/share/${share.token}/verify`, { body: {} });
      assert.equal(verified.status, 200);
      const grant = verified.data.grant;
      assert.ok(grant);

      const sharePreview = await request('GET', `/share/${share.token}/preview?grant=${encodeURIComponent(grant)}`, { raw: true });
      if (expected.preview) {
        assert.equal(sharePreview.status, 200);
        assert.ok(sharePreview.data.equals(buffer));
      } else {
        assert.equal(sharePreview.status, 415);
        assert.equal(sharePreview.data.code, 'PREVIEW_NOT_SUPPORTED');
      }
      assert.equal((await models.File.findById(file.id)).downloads, 1, 'shared preview does not increment counters');
      assert.equal((await models.ShareLink.findById(share.id)).downloadCount, 0);

      const shareDownload = await request('GET', `/share/${share.token}/download?grant=${encodeURIComponent(grant)}`, { raw: true });
      assert.equal(shareDownload.status, 200);
      assert.ok(shareDownload.data.equals(buffer));
      assert.ok(await waitFor(async () => (await models.File.findById(file.id)).downloads === 2), 'shared download increments file counter');
      assert.ok(await waitFor(async () => (await models.ShareLink.findById(share.id)).downloadCount === 1), 'shared download increments link counter');

      // Delete the share link only. The file and asset must stay.
      const deleted = await request('DELETE', `/shares/${share.id}`, { token: owner.token });
      assert.equal(deleted.status, 200);
      assert.equal((await models.ShareLink.findById(share.id)), null);
      const deadMeta = await request('GET', `/share/${share.token}`);
      assert.equal(deadMeta.status, 404);
      assert.equal(deadMeta.data.code, 'SHARE_NOT_FOUND');
      assert.ok(await models.File.findById(file.id), 'file record stays after share delete');
      assert.ok(cloud.store.has(assetKey), 'asset stays after share delete');

      ctx.files[ext] = file;
      if (!ctx.tokens[ext]) ctx.tokens[ext] = share.token;
    });
  }
});

test('range requests return 206 for video and for raw files that upstream sends as 200', async () => {
  for (const ext of ['mp4', 'pdf', 'docx', 'txt']) {
    const file = ctx.files[ext];
    const buffer = FIXTURES[ext];
    const response = await request('GET', `/files/${file.id}/preview`, {
      token: ctx.users.owner.token,
      headers: { Range: 'bytes=0-9' },
      raw: true,
    });
    assert.equal(response.status, 206, `${ext} range status`);
    assert.equal(response.headers.get('content-range'), `bytes 0-9/${buffer.length}`);
    assert.equal(response.headers.get('accept-ranges'), 'bytes');
    assert.ok(response.data.equals(buffer.subarray(0, 10)), `${ext} range bytes`);
    const invalid = await request('GET', `/files/${file.id}/preview`, {
      token: ctx.users.owner.token,
      headers: { Range: `bytes=${buffer.length + 10}-` },
    });
    assert.equal(invalid.status, 416);
  }
});

test('upload validation rejects mismatched content, MIME mismatches and unsupported formats', async () => {
  const owner = ctx.users.owner;
  const beforeCount = await models.File.countDocuments({ owner: owner.id });
  const beforeAssets = cloud.store.size;

  const mismatch = await uploadMultipart(owner.token, 'fake.pdf', 'application/pdf', FIXTURES.png);
  assert.equal(mismatch.status, 415);
  assert.equal(mismatch.data.code, 'FILE_TYPE_MISMATCH');

  const mimeMismatch = await uploadMultipart(owner.token, 'wrong-mime.pdf', 'image/png', FIXTURES.pdf);
  assert.equal(mimeMismatch.status, 415);
  assert.equal(mimeMismatch.data.code, 'MIME_TYPE_MISMATCH');

  for (const [name, mime, buffer] of [
    ['photo.svg', 'image/svg+xml', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')],
    ['note.rtf', 'application/rtf', Buffer.from('{\\rtf1\\ansi hello}')],
    ['clip.mov', 'video/quicktime', Buffer.from('0000001466747970717420200000020071742020', 'hex')],
    ['clip.webm', 'video/webm', Buffer.from('1a45dfa3', 'hex')],
    ['clip.mkv', 'video/x-matroska', Buffer.from('1a45dfa3', 'hex')],
    ['pack.rar', 'application/vnd.rar', Buffer.from('Rar!\x1a\x07\x00', 'latin1')],
    ['pack.7z', 'application/x-7z-compressed', Buffer.from('377abcaf271c', 'hex')],
    ['tool.exe', 'application/octet-stream', Buffer.from('4d5a9000', 'hex')],
    ['page.html', 'text/html', Buffer.from('<html></html>')],
  ]) {
    const response = await uploadMultipart(owner.token, name, mime, buffer);
    assert.equal(response.status, 415, `${name} should be rejected`);
    assert.equal(response.data.code, 'UNSUPPORTED_FILE_TYPE', `${name} code`);
    const signature = await request('POST', '/files/upload-signature', {
      token: owner.token,
      body: { originalName: name, size: buffer.length },
    });
    assert.equal(signature.status, 415, `${name} signature should be rejected`);
  }

  const badJson = await uploadMultipart(owner.token, 'bad.json', 'application/json', Buffer.from('{not json'));
  assert.equal(badJson.status, 415);
  assert.equal(badJson.data.code, 'INVALID_FILE_CONTENT');

  const badText = await uploadMultipart(owner.token, 'binary.txt', 'text/plain', Buffer.from([0, 1, 2, 3, 0, 255]));
  assert.equal(badText.status, 415);

  assert.equal(await models.File.countDocuments({ owner: owner.id }), beforeCount, 'no record for rejected files');
  assert.equal(cloud.store.size, beforeAssets, 'no orphan assets for rejected files');
});

test('direct upload signature and finalize create exactly one record and reject bad finalization safely', async () => {
  const owner = ctx.users.owner;
  const buffer = Buffer.from('finalize flow text content\n', 'utf8');
  const sig = await request('POST', '/files/upload-signature', {
    token: owner.token,
    body: { originalName: 'finalize.txt', size: buffer.length },
  });
  assert.equal(sig.status, 200);
  assert.equal(sig.data.type, 'authenticated');
  assert.equal(sig.data.resourceType, 'auto');
  assert.ok(sig.data.publicId.startsWith(`${FOLDER}/${owner.id}/`));
  assert.equal(sig.data.cloudName, CLOUD_NAME);

  const tooLarge = await request('POST', '/files/upload-signature', {
    token: owner.token,
    body: { originalName: 'big.txt', size: 50 * 1024 * 1024 + 1 },
  });
  assert.equal(tooLarge.status, 413);

  // Missing asset: finalize must fail and create nothing.
  const missing = await request('POST', '/files/upload-finalize', {
    token: owner.token,
    body: { publicId: sig.data.publicId, resourceType: 'raw', originalName: 'finalize.txt' },
  });
  assert.equal(missing.status, 404);
  assert.equal(missing.data.code, 'STORED_FILE_MISSING');

  // Another user's public ID must be rejected.
  const foreign = await request('POST', '/files/upload-finalize', {
    token: ctx.users.other.token,
    body: { publicId: sig.data.publicId, resourceType: 'raw', originalName: 'finalize.txt' },
  });
  assert.equal(foreign.status, 403);

  // Valid direct upload.
  putDirect(sig.data.publicId, 'txt', buffer, 'raw');
  const before = await models.User.findById(owner.id);
  const finalize = await request('POST', '/files/upload-finalize', {
    token: owner.token,
    body: { publicId: sig.data.publicId, resourceType: 'raw', originalName: 'finalize.txt' },
  });
  assert.equal(finalize.status, 201, JSON.stringify(finalize.data));
  const file = finalize.data.file;
  const record = await models.File.findById(file.id);
  assert.equal(record.storage.key, sig.data.publicId);
  assert.equal(record.storage.resourceType, 'raw');
  assert.equal(record.storage.format, 'txt');
  assert.equal(record.size, buffer.length);
  assert.equal(record.checksum, require('node:crypto').createHash('sha256').update(buffer).digest('hex'));
  const after = await models.User.findById(owner.id);
  assert.equal(after.storageUsed - before.storageUsed, buffer.length);

  // Duplicate finalize: 409, no duplicate record, quota unchanged, asset kept.
  const duplicate = await request('POST', '/files/upload-finalize', {
    token: owner.token,
    body: { publicId: sig.data.publicId, resourceType: 'raw', originalName: 'finalize.txt' },
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.data.code, 'UPLOAD_ALREADY_FINALIZED');
  assert.equal(await models.File.countDocuments({ 'storage.key': sig.data.publicId }), 1);
  assert.equal((await models.User.findById(owner.id)).storageUsed, after.storageUsed);
  assert.ok(cloud.store.has(`raw:${sig.data.publicId}`), 'duplicate finalize must not delete the asset');

  // Failed finalization (PNG bytes named .pdf): rejected and the just-uploaded asset is rolled back.
  const badBytes = FIXTURES.png;
  const badSig = await request('POST', '/files/upload-signature', {
    token: owner.token,
    body: { originalName: 'bad.pdf', size: badBytes.length },
  });
  putDirect(badSig.data.publicId, 'pdf', badBytes, 'raw');
  const badBefore = await models.User.findById(owner.id);
  const badFinalize = await request('POST', '/files/upload-finalize', {
    token: owner.token,
    body: { publicId: badSig.data.publicId, resourceType: 'raw', originalName: 'bad.pdf' },
  });
  assert.equal(badFinalize.status, 415);
  assert.equal(badFinalize.data.code, 'FILE_TYPE_MISMATCH');
  assert.equal(cloud.store.has(`raw:${badSig.data.publicId}`), false, 'failed finalize removes its own asset');
  assert.equal((await models.User.findById(owner.id)).storageUsed, badBefore.storageUsed, 'failed finalize releases quota');
  assert.equal(await models.File.exists({ 'storage.key': badSig.data.publicId }), null);

  // Concurrent finalize of the same upload: exactly one succeeds.
  const raceBuf = Buffer.from('race upload text\n', 'utf8');
  const raceSig = await request('POST', '/files/upload-signature', {
    token: owner.token,
    body: { originalName: 'race.txt', size: raceBuf.length },
  });
  putDirect(raceSig.data.publicId, 'txt', raceBuf, 'raw');
  const raceBefore = await models.User.findById(owner.id);
  const body = { publicId: raceSig.data.publicId, resourceType: 'raw', originalName: 'race.txt' };
  const [a, b] = await Promise.all([
    request('POST', '/files/upload-finalize', { token: owner.token, body }),
    request('POST', '/files/upload-finalize', { token: owner.token, body }),
  ]);
  const statuses = [a.status, b.status].sort((x, y) => x - y);
  assert.deepEqual(statuses, [201, 409], `concurrent finalize: ${JSON.stringify([a.data, b.data])}`);
  assert.equal(await models.File.countDocuments({ 'storage.key': raceSig.data.publicId }), 1);
  assert.equal((await models.User.findById(owner.id)).storageUsed - raceBefore.storageUsed, raceBuf.length);
  assert.ok(cloud.store.has(`raw:${raceSig.data.publicId}`), 'asset survives the losing finalize');
});

test('storage quota is enforced for sequential and concurrent uploads without orphan assets', async () => {
  const quota = ctx.users.quota;
  await models.User.updateOne({ _id: quota.id }, { $set: { storageUsed: 0, storageLimit: 100 } });
  const small = Buffer.from('a'.repeat(60), 'utf8');

  const first = await uploadMultipart(quota.token, 'one.txt', 'text/plain', small);
  assert.equal(first.status, 201);
  const second = await uploadMultipart(quota.token, 'two.txt', 'text/plain', small);
  assert.equal(second.status, 507);
  assert.equal(second.data.code, 'STORAGE_QUOTA_EXCEEDED');
  assert.equal(await models.File.countDocuments({ owner: quota.id }), 1);
  assert.equal((await models.User.findById(quota.id)).storageUsed, 60);

  const race = ctx.users.race;
  await models.User.updateOne({ _id: race.id }, { $set: { storageUsed: 0, storageLimit: 100 } });
  const [a, b] = await Promise.all([
    uploadMultipart(race.token, 'race-a.txt', 'text/plain', small),
    uploadMultipart(race.token, 'race-b.txt', 'text/plain', small),
  ]);
  const statuses = [a.status, b.status].sort((x, y) => x - y);
  assert.deepEqual(statuses, [201, 507], JSON.stringify([a.data, b.data]));
  assert.equal(await models.File.countDocuments({ owner: race.id }), 1);
  assert.equal((await models.User.findById(race.id)).storageUsed, 60);
  const raceUser = await models.User.findById(race.id);
  assert.ok(raceUser.storageUsed <= raceUser.storageLimit);
});

test('users cannot access, change, share or delete another user’s files or share links', async () => {
  const owner = ctx.users.owner;
  const other = ctx.users.other;
  const ownFile = ctx.files.txt;

  assert.equal((await request('GET', `/files/${ownFile.id}`, { token: other.token })).status, 404);
  assert.equal((await request('GET', `/files/${ownFile.id}/download`, { token: other.token })).status, 404);
  assert.equal((await request('GET', `/files/${ownFile.id}/preview`, { token: other.token })).status, 404);
  assert.equal((await request('PATCH', `/files/${ownFile.id}`, { token: other.token, body: { name: 'stolen.txt' } })).status, 404);
  assert.equal((await request('DELETE', `/files/${ownFile.id}`, { token: other.token })).status, 404);
  assert.equal((await request('POST', '/shares', { token: other.token, body: { fileId: ownFile.id, expiresIn: '7d' } })).status, 404);

  const ownerShare = await request('POST', '/shares', { token: owner.token, body: { fileId: ownFile.id, expiresIn: '1d' } });
  assert.equal(ownerShare.status, 201);
  const shareId = ownerShare.data.share.id;

  assert.equal((await request('POST', `/shares/${shareId}/revoke`, { token: other.token })).status, 404);
  assert.equal((await request('DELETE', `/shares/${shareId}`, { token: other.token })).status, 404);
  assert.equal((await request('PATCH', `/shares/${shareId}`, { token: other.token, body: { expiresIn: 'never' } })).status, 404);
  const otherList = await request('GET', '/shares', { token: other.token });
  assert.equal(otherList.status, 200);
  assert.ok(!otherList.data.shares.some((share) => share.id === shareId), 'other user cannot see the share');

  // Owner still sees and can delete it.
  await request('DELETE', `/shares/${shareId}`, { token: owner.token });
});

test('revoke, password grants, expiry and delete work as designed without touching the file', async () => {
  const owner = ctx.users.owner;
  const file = ctx.files.txt;
  const record = await models.File.findById(file.id);
  const assetKey = `${record.storage.resourceType}:${record.storage.key}`;

  // Password-protected share.
  const created = await request('POST', '/shares', { token: owner.token, body: { fileId: file.id, expiresIn: '7d', password: 'secret123' } });
  assert.equal(created.status, 201);
  const share = created.data.share;
  assert.equal(share.passwordProtected, true);
  assert.ok(share.url.endsWith(`/share/${share.token}`));

  const wrong = await request('POST', `/share/${share.token}/verify`, { body: { password: 'wrong-password' } });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.data.code, 'INVALID_PASSWORD');
  assert.equal((await request('POST', `/share/${share.token}/verify`, { body: {} })).status, 401);

  const verified = await request('POST', `/share/${share.token}/verify`, { body: { password: 'secret123' } });
  assert.equal(verified.status, 200);
  const oldGrant = verified.data.grant;
  assert.equal((await request('GET', `/share/${share.token}/download?grant=${encodeURIComponent(oldGrant)}`)).status, 200);

  const revoked = await request('POST', `/shares/${share.id}/revoke`, { token: owner.token });
  assert.equal(revoked.status, 200);
  assert.equal(revoked.data.share.status, 'revoked');
  assert.ok(revoked.data.share.revokedAt);

  // Revoked link is dead everywhere, including the old grant.
  const deadMeta = await request('GET', `/share/${share.token}`);
  assert.equal(deadMeta.status, 410);
  assert.equal(deadMeta.data.code, 'SHARE_REVOKED');
  assert.equal((await request('POST', `/share/${share.token}/verify`, { body: { password: 'secret123' } })).status, 410);
  const oldGrantDownload = await request('GET', `/share/${share.token}/download?grant=${encodeURIComponent(oldGrant)}`);
  assert.equal(oldGrantDownload.status, 410);
  assert.equal(oldGrantDownload.data.code, 'SHARE_REVOKED');
  assert.equal((await request('GET', `/share/${share.token}/preview?grant=${encodeURIComponent(oldGrant)}`)).status, 410);

  // Revoked link can never become active again.
  const edit = await request('PATCH', `/shares/${share.id}`, { token: owner.token, body: { expiresIn: 'never', password: null } });
  assert.equal(edit.status, 409);
  assert.equal(edit.data.code, 'SHARE_REVOKED');
  assert.equal((await request('POST', `/shares/${share.id}/revoke`, { token: owner.token })).status, 200, 'revoke is idempotent');

  // Revoke never deletes the file or asset.
  assert.ok(await models.File.findById(file.id));
  assert.ok(cloud.store.has(assetKey));

  // Expired link.
  const expiring = await request('POST', '/shares', { token: owner.token, body: { fileId: file.id, expiresIn: '1d' } });
  assert.equal(expiring.status, 201);
  const expShare = expiring.data.share;
  const preExpiryGrant = (await request('POST', `/share/${expShare.token}/verify`, { body: {} })).data.grant;
  await models.ShareLink.updateOne({ _id: expShare.id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  const expiredMeta = await request('GET', `/share/${expShare.token}`);
  assert.equal(expiredMeta.status, 410);
  assert.equal(expiredMeta.data.code, 'SHARE_EXPIRED');
  assert.equal((await request('POST', `/share/${expShare.token}/verify`, { body: {} })).status, 410);
  const expiredGrant = await request('GET', `/share/${expShare.token}/download?grant=${encodeURIComponent(preExpiryGrant)}`);
  assert.equal(expiredGrant.status, 410);
  assert.equal(expiredGrant.data.code, 'SHARE_EXPIRED');
  const listed = await request('GET', '/shares', { token: owner.token });
  const listedExpired = listed.data.shares.find((item) => item.id === expShare.id);
  assert.equal(listedExpired.status, 'expired');

  // An expired (not revoked) link can be given a new expiry, as before.
  const renewed = await request('PATCH', `/shares/${expShare.id}`, { token: owner.token, body: { expiresIn: 'never' } });
  assert.equal(renewed.status, 200);
  assert.equal(renewed.data.share.status, 'active');

  // Share list exposes every management field.
  const list = await request('GET', '/shares', { token: owner.token });
  assert.equal(list.status, 200);
  assert.ok(Array.isArray(list.data.shares));
  const one = list.data.shares.find((item) => item.id === expShare.id);
  for (const field of ['id', 'url', 'fileName', 'createdAt', 'expiresAt', 'passwordProtected', 'status']) {
    assert.ok(Object.prototype.hasOwnProperty.call(one, field), `share list has ${field}`);
  }
  assert.deepEqual(Object.keys(list.data.counts).sort(), ['active', 'all', 'expired', 'revoked', 'unavailable']);

  // Delete one share; another share on the same file must keep working.
  const keep = await request('POST', '/shares', { token: owner.token, body: { fileId: file.id, expiresIn: '7d' } });
  await request('DELETE', `/shares/${expShare.id}`, { token: owner.token });
  const keepMeta = await request('GET', `/share/${keep.data.share.token}`);
  assert.equal(keepMeta.status, 200);
  assert.equal((await request('DELETE', `/shares/${expShare.id}`, { token: owner.token })).status, 404);
  await request('DELETE', `/shares/${keep.data.share.id}`, { token: owner.token });
  assert.ok(await models.File.findById(file.id));
  assert.ok(cloud.store.has(assetKey));
});

test('trash, restore and permanent delete keep records, assets and quota in sync', async () => {
  const owner = ctx.users.owner;
  const buffer = Buffer.from('trash lifecycle content\n', 'utf8');
  const uploaded = await uploadMultipart(owner.token, 'trash-me.txt', 'text/plain', buffer);
  assert.equal(uploaded.status, 201);
  const file = uploaded.data.file;
  const record = await models.File.findById(file.id);
  const assetKey = `${record.storage.resourceType}:${record.storage.key}`;

  const share = await request('POST', '/shares', { token: owner.token, body: { fileId: file.id, expiresIn: '7d' } });
  assert.equal(share.status, 201);

  const trashed = await request('DELETE', `/files/${file.id}`, { token: owner.token });
  assert.equal(trashed.status, 200);
  assert.equal(trashed.data.file.isDeleted, true);
  assert.equal(trashed.data.revokedLinks, 1);
  assert.equal((await request('GET', `/share/${share.data.share.token}`)).status, 410, 'trashing revokes links');
  assert.equal((await request('GET', `/files/${file.id}/download`, { token: owner.token })).status, 404);
  assert.equal((await request('GET', `/files/${file.id}/preview`, { token: owner.token })).status, 404);
  assert.equal((await request('GET', `/files/${file.id}`, { token: owner.token })).status, 404);
  const trashList = await request('GET', '/trash', { token: owner.token });
  assert.ok(trashList.data.files.some((item) => item.id === file.id));
  assert.ok(cloud.store.has(assetKey), 'trash keeps the asset until permanent delete');
  const usedWhileTrashed = (await models.User.findById(owner.id)).storageUsed;

  const restored = await request('POST', `/trash/${file.id}/restore`, { token: owner.token });
  assert.equal(restored.status, 200);
  assert.equal(restored.data.file.isDeleted, false);
  assert.equal((await models.User.findById(owner.id)).storageUsed, usedWhileTrashed);

  await request('DELETE', `/files/${file.id}`, { token: owner.token });
  const purged = await request('DELETE', `/trash/${file.id}`, { token: owner.token });
  assert.equal(purged.status, 200);
  assert.equal(purged.data.freedBytes, buffer.length);
  assert.equal(await models.File.exists({ _id: file.id }), null);
  assert.equal(cloud.store.has(assetKey), false, 'permanent delete removes the asset');
  assert.equal((await models.User.findById(owner.id)).storageUsed, usedWhileTrashed - buffer.length);
});

test('rename protects the extension and duplicate names', async () => {
  const owner = ctx.users.owner;
  const file = ctx.files.txt;
  const bad = await request('PATCH', `/files/${file.id}`, { token: owner.token, body: { name: 'notes.pdf' } });
  assert.equal(bad.status, 422);
  assert.equal(bad.data.code, 'EXTENSION_CHANGE_NOT_ALLOWED');
  const good = await request('PATCH', `/files/${file.id}`, { token: owner.token, body: { name: 'renamed-notes.txt' } });
  assert.equal(good.status, 200);
  assert.equal(good.data.file.name, 'renamed-notes.txt');
  // Rename back so later assertions keep their original reference name.
  await request('PATCH', `/files/${file.id}`, { token: owner.token, body: { name: 'sample-txt.txt' } });
});

test('signed delivery URLs are private and never expose Cloudinary assets publicly', async () => {
  const owner = ctx.users.owner;
  const file = ctx.files.mp4;
  const record = await models.File.findById(file.id);
  const start = cloud.fetchLog.length;
  const preview = await request('GET', `/files/${file.id}/preview`, { token: owner.token, raw: true });
  assert.equal(preview.status, 200);
  const fetched = cloud.fetchLog.slice(start);
  assert.ok(fetched.length >= 1);
  for (const entry of fetched) {
    assert.equal(entry.type, 'authenticated');
    assert.match(entry.url, /\/authenticated\//);
    assert.match(entry.url, /s--[^/]+--\//);
  }
  for (const entry of cloud.store.values()) assert.equal(entry.type, 'authenticated');
  assert.ok(record.storage.key.startsWith(`${FOLDER}/${owner.id}/`));

  // A non-authenticated upload-type URL for the same asset is not served by the mock.
  const publicUrl = require('cloudinary').v2.url(record.storage.key, {
    resource_type: record.storage.resourceType,
    type: 'upload',
    format: record.storage.format,
    secure: true,
  });
  const pub = await fetch(publicUrl);
  assert.equal(pub.status, 404, 'asset is not reachable through a public delivery URL');
});

test('cleanup is fail-closed by default and refuses to delete referenced assets or unconfirmed targets', async () => {
  const beforeStore = new Map(cloud.store);
  const beforeDestroys = cloud.destroys.length;

  // Default test configuration: never write.
  const safety = cleanup.cleanupSafety();
  assert.equal(safety.ok, false);
  assert.ok(safety.reasons.includes('not_production'));
  assert.ok(safety.reasons.includes('writes_not_enabled'));
  const skipped = await cleanup.purgeAbandonedUploads();
  assert.equal(skipped.skipped, true);
  assert.equal(skipped.removed, 0);
  assert.equal(cloud.destroys.length, beforeDestroys);
  assert.equal(cloud.store.size, beforeStore.size);
  const endpoint = await request('GET', '/internal/cleanup');
  assert.equal(endpoint.status, 200);
  assert.equal(endpoint.data.skipped, true);
  assert.equal(endpoint.data.removed, 0);
  assert.equal(endpoint.data.abandonedRemoved, 0);
  assert.equal(cloud.destroys.length, beforeDestroys, 'cleanup endpoint made no deletes');
  const reconcile = await request('GET', '/internal/reconcile-storage');
  assert.equal(reconcile.status, 200);
  assert.equal(reconcile.data.skipped, true);
  assert.equal(reconcile.data.reconciled, 0);

  // Simulate a carefully confirmed production setup (still against the in-memory DB and mock cloud only).
  const saved = {
    isProduction: config.isProduction,
    cleanupAllowWrites: config.cleanupAllowWrites,
    cleanupAbandonedDryRun: config.cleanupAbandonedDryRun,
    cleanupExpectedDbName: config.cleanupExpectedDbName,
    cleanupExpectedFolder: config.cleanupExpectedFolder,
  };
  const orphanId = (suffix) => `${FOLDER}/orphan-${suffix}`;
  const oldDate = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
  try {
    config.isProduction = true;
    config.cleanupAllowWrites = true;
    config.cleanupExpectedDbName = DB_NAME;
    config.cleanupExpectedFolder = FOLDER;
    config.cleanupAbandonedDryRun = true;
    assert.equal(cleanup.cleanupSafety().ok, true);

    putAsset({ public_id: orphanId('dry'), resource_type: 'raw', buffer: Buffer.from('old orphan'), createdAt: oldDate });

    // Dry-run default: reports the candidate, deletes nothing.
    const dry = await cleanup.purgeAbandonedUploads();
    assert.equal(dry.dryRun, true);
    assert.equal(dry.skipped, false);
    assert.equal(dry.reason, 'dry_run');
    assert.equal(dry.candidates, 1);
    assert.equal(dry.removed, 0);
    assert.ok(cloud.store.has(`raw:${orphanId('dry')}`));

    // Wrong folder confirmation: skip everything.
    config.cleanupExpectedFolder = 'some-other-folder';
    const wrongFolder = await cleanup.purgeAbandonedUploads();
    assert.equal(wrongFolder.skipped, true);
    assert.ok(wrongFolder.reason.includes('folder_not_confirmed'));
    assert.equal(cloud.destroys.length, beforeDestroys);
    config.cleanupExpectedFolder = FOLDER;

    // Wrong database confirmation: skip everything.
    config.cleanupExpectedDbName = 'some_production_db';
    const wrongDb = await cleanup.purgeAbandonedUploads();
    assert.equal(wrongDb.skipped, true);
    assert.ok(wrongDb.reason.includes('database_not_confirmed'));
    assert.equal(cloud.destroys.length, beforeDestroys);
    config.cleanupExpectedDbName = DB_NAME;

    // Explicit apply: removes only the unreferenced old orphan, never referenced files.
    config.cleanupAbandonedDryRun = false;
    const applied = await cleanup.purgeAbandonedUploads();
    assert.equal(applied.skipped, false);
    assert.equal(applied.removed, 1);
    assert.equal(cloud.store.has(`raw:${orphanId('dry')}`), false);
    for (const [key, entry] of beforeStore) assert.ok(cloud.store.has(key), `referenced asset kept: ${entry.public_id}`);

    // Too many candidates: abort without deleting any.
    for (let i = 0; i < 26; i += 1) {
      putAsset({ public_id: orphanId(`bulk-${i}`), resource_type: 'raw', buffer: Buffer.from('bulk orphan'), createdAt: oldDate });
    }
    const destroysBeforeBulk = cloud.destroys.length;
    const bulk = await cleanup.purgeAbandonedUploads();
    assert.equal(bulk.skipped, true);
    assert.equal(bulk.reason, 'candidate_threshold_exceeded');
    assert.equal(bulk.removed, 0);
    assert.equal(cloud.destroys.length, destroysBeforeBulk);
    for (let i = 0; i < 26; i += 1) cloud.store.delete(`raw:${orphanId(`bulk-${i}`)}`);

    // Expired trash purge also requires the confirmed production setup.
    const cleanupUser = ctx.users.cleanup;
    const oldTrash = await uploadMultipart(cleanupUser.token, 'old-trash.txt', 'text/plain', Buffer.from('old trash content\n'));
    assert.equal(oldTrash.status, 201);
    const trashRecord = await models.File.findById(oldTrash.data.file.id);
    const trashKey = `${trashRecord.storage.resourceType}:${trashRecord.storage.key}`;
    await models.File.updateOne({ _id: trashRecord._id }, { $set: { isDeleted: true, deletedAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000) } });

    // Non-production cannot purge trash, even with flags set.
    config.isProduction = false;
    assert.equal(await cleanup.purgeExpiredTrash(), 0);
    assert.ok(await models.File.exists({ _id: trashRecord._id }));
    assert.ok(cloud.store.has(trashKey));

    config.isProduction = true;
    assert.equal(await cleanup.purgeExpiredTrash(), 1);
    assert.equal(await models.File.exists({ _id: trashRecord._id }), null);
    assert.equal(cloud.store.has(trashKey), false);
  } finally {
    Object.assign(config, saved);
    for (const key of [...cloud.store.keys()]) {
      const entry = cloud.store.get(key);
      if (entry.public_id.startsWith(`${FOLDER}/orphan-`)) cloud.store.delete(key);
    }
  }

  // Back to safe defaults.
  assert.equal(cleanup.cleanupSafety().ok, false);
});

test('no test left assets outside the mocked cloud store or referenced records inconsistent', async () => {
  const totalFiles = await models.File.countDocuments({});
  const ownerFiles = await models.File.find({});
  for (const file of ownerFiles) {
    const storage = file.storage;
    assert.equal(storage.provider, 'cloudinary');
    assert.ok(cloud.store.has(`${storage.resourceType}:${storage.key}`), `asset exists for ${file.name}`);
  }
  assert.ok(totalFiles > ALLOWED_EXTENSIONS.length);
  // All generated assets belong to the isolated folder.
  for (const entry of cloud.store.values()) {
    assert.ok(entry.public_id.startsWith(`${FOLDER}/`), `unexpected asset outside test folder: ${entry.public_id}`);
  }
  // No cleanup HTTP endpoint could have used a real cloud account: every destroy targeted test assets only.
  for (const destroy of cloud.destroys) {
    assert.ok(destroy.publicId.startsWith(`${FOLDER}/`), `unexpected destroy target: ${destroy.publicId}`);
    assert.equal(destroy.type, 'authenticated');
  }
});
