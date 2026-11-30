'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const formidable = require('formidable').formidable;
const { httpError } = require('../utils/httpError');
const { validateImageBuffer } = require('../utils/imageValidation');

// Event cover art is larger than avatars but still bounded. Both multipart
// uploads and JSON data URLs go through the same byte-level content check.
const MAX_SIZE = 5 * 1024 * 1024;
const ALLOWED = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/webp', 'webp'],
]);
const MIME_TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const STATIC_PREFIX = '/uploads/events';
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.resolve(__dirname, '..', '..', 'uploads'), 'events');
const STORED_NAME = /^[0-9a-f-]{36}\.(png|jpg|webp)$/i;

function firstValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

function parseMultipart(req) {
  const form = formidable({
    multiples: false,
    maxFiles: 1,
    maxFileSize: MAX_SIZE,
    maxTotalFileSize: MAX_SIZE,
    allowEmptyFiles: false,
  });
  return new Promise((resolve, reject) => {
    form.parse(req, (error, fields, files) => {
      if (error) {
        const tooLarge = /maxFileSize|maxTotalFileSize|file size|too large|exceed/i.test(error.message || '');
        reject(httpError(400, tooLarge ? 'Event image must be 5 MB or smaller.' : 'Upload a valid PNG, JPEG or WebP image.'));
        return;
      }
      const normalized = Object.fromEntries(
        Object.entries(fields || {}).map(([key, value]) => [key, firstValue(value)]),
      );
      const uploaded = firstValue(files.image || files.file || files.eventImage);
      resolve({ fields: normalized, uploaded });
    });
  });
}

function fromDataUrl(value) {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(String(value || ''));
  if (!match) throw httpError(400, 'Upload a valid PNG, JPEG or WebP image.');
  if (match[2].length > Math.ceil((MAX_SIZE * 4) / 3) + 4) {
    throw httpError(400, 'Event image must be 5 MB or smaller.');
  }
  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer.length || buffer.length > MAX_SIZE) throw httpError(400, 'Event image must be 5 MB or smaller.');
  const declaredType = match[1].toLowerCase();
  const expectedExtension = ALLOWED.get(declaredType);
  const { extension } = validateImageBuffer(buffer, expectedExtension);
  return { buffer, extension, mimeType: MIME_TYPES[extension] };
}

async function fromUpload(uploaded) {
  if (!uploaded?.filepath) throw httpError(400, 'Choose an image to upload.');
  if (!uploaded.size) throw httpError(400, 'The selected image is empty.');
  const declaredType = String(uploaded.mimetype || '').toLowerCase();
  if (!ALLOWED.has(declaredType)) throw httpError(400, 'Only PNG, JPEG and WebP images are allowed.');
  try {
    const buffer = await fs.readFile(uploaded.filepath);
    if (!buffer.length || buffer.length > MAX_SIZE) throw httpError(400, 'Event image must be 5 MB or smaller.');
    const { extension } = validateImageBuffer(buffer, ALLOWED.get(declaredType));
    return { buffer, extension, mimeType: MIME_TYPES[extension] };
  } finally {
    await fs.unlink(uploaded.filepath).catch(() => {});
  }
}

// Parses either multipart form data or a JSON body containing imageDataUrl.
// Images are written only after validation; callers receive an in-memory
// buffer so the database transaction and the filesystem write can be ordered
// safely (write first, roll the file back if the transaction fails).
async function prepare(req) {
  const multipart = Boolean(req.is && req.is('multipart/form-data'));
  if (!multipart) {
    const fields = req.body || {};
    const image = fields.imageDataUrl ? fromDataUrl(fields.imageDataUrl) : null;
    const { imageDataUrl, ...cleanFields } = fields;
    return { fields: cleanFields, image };
  }
  const { fields, uploaded } = await parseMultipart(req);
  const image = uploaded ? await fromUpload(uploaded) : null;
  return { fields, image };
}

async function write(buffer, extension) {
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  // The name is generated server-side from random bytes; client file names
  // never reach the filesystem or a public URL.
  const storedName = `${crypto.randomUUID()}.${extension}`;
  await fs.writeFile(path.join(UPLOAD_DIR, storedName), buffer, { flag: 'wx' });
  return storedName;
}

async function read(storedName) {
  if (!storedName || !STORED_NAME.test(storedName)) throw httpError(400, 'Stored image reference is invalid.');
  const filePath = path.join(UPLOAD_DIR, storedName);
  if (!fsSync.existsSync(filePath)) return null;
  return {
    bytes: await fs.readFile(filePath),
    mimeType: MIME_TYPES[storedName.split('.').pop().toLowerCase()],
  };
}

async function remove(storedName) {
  if (!storedName || !STORED_NAME.test(storedName)) return;
  await fs.unlink(path.join(UPLOAD_DIR, storedName)).catch(() => {});
}

module.exports = { prepare, write, read, remove, MAX_SIZE, UPLOAD_DIR, STATIC_PREFIX };
