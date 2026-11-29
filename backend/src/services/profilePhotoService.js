'use strict';

const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const formidable = require('formidable').formidable;
const userRepository = require('../repositories/userRepository');
const { httpError } = require('../utils/httpError');
const { validateImageBuffer } = require('../utils/imageValidation');

const MAX_SIZE = 2 * 1024 * 1024;
const ALLOWED = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
]);
const MIME_TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
};
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.resolve(__dirname, '..', '..', 'uploads'), 'profiles');
const STORED_NAME = /^[0-9a-f-]{36}\.(png|jpg|webp)$/i;

function parseMultipart(req) {
  const form = formidable({
    multiples: false,
    maxFiles: 1,
    maxFileSize: MAX_SIZE,
    maxTotalFileSize: MAX_SIZE,
    allowEmptyFiles: false,
    filter: ({ mimetype }) => ALLOWED.has(String(mimetype || '').toLowerCase()),
  });
  return new Promise((resolve, reject) => {
    form.parse(req, (error, _fields, files) => {
      if (error) {
        const tooLarge = /maxFileSize|maxTotalFileSize|file size|too large|exceed/i.test(error.message || '');
        reject(httpError(400, tooLarge ? 'Image must be 2 MB or smaller.' : 'Upload a valid PNG, JPEG or WebP image.'));
        return;
      }
      const uploaded = files.file || files.photo || files.image;
      resolve(Array.isArray(uploaded) ? uploaded[0] : uploaded);
    });
  });
}

async function save(userId, req) {
  const uploaded = await parseMultipart(req);
  const file = uploaded;
  if (!file?.filepath) throw httpError(400, 'Choose an image to upload.');
  if (!file.size) throw httpError(400, 'The selected image is empty.');

  const declaredType = String(file.mimetype || '').toLowerCase();
  if (!ALLOWED.has(declaredType)) throw httpError(400, 'Only PNG, JPEG and WebP images are allowed.');

  let destination = null;
  try {
    const bytes = await fs.readFile(file.filepath);
    if (bytes.length > MAX_SIZE) throw httpError(400, 'Image must be 2 MB or smaller.');
    const { extension: actualExtension } = validateImageBuffer(bytes, ALLOWED.get(declaredType));

    // The server generates the name from the authenticated user id. Client
    // file names are never used for storage paths or URLs.
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const storedName = `${userId}.${actualExtension}`;
    destination = path.join(UPLOAD_DIR, storedName);
    await fs.rename(file.filepath, destination).catch(async (error) => {
      if (error.code !== 'EXDEV') throw error;
      await fs.copyFile(file.filepath, destination);
    });

    const previous = await userRepository.findById(userId);
    await userRepository.update(userId, { photoUrl: storedName });
    if (previous?.photoUrl && previous.photoUrl !== storedName) {
      await fs.unlink(path.join(UPLOAD_DIR, previous.photoUrl)).catch(() => {});
    }

    return { photoUrl: '/api/profile/photo', version: Date.now(), mimeType: declaredType };
  } catch (error) {
    if (destination) await fs.unlink(destination).catch(() => {});
    throw error;
  } finally {
    await fs.unlink(file.filepath).catch(() => {});
  }
}

async function get(userId) {
  const user = await userRepository.findById(userId);
  if (!user?.photoUrl) return null;
  if (!STORED_NAME.test(user.photoUrl)) throw httpError(400, 'Stored photo reference is invalid.');
  const filePath = path.join(UPLOAD_DIR, user.photoUrl);
  if (!fsSync.existsSync(filePath)) return null;
  const mimeType = MIME_TYPES[user.photoUrl.split('.').pop()];
  return { bytes: await fs.readFile(filePath), mimeType };
}

async function remove(userId) {
  const user = await userRepository.findById(userId);
  if (user?.photoUrl) {
    if (STORED_NAME.test(user.photoUrl)) {
      await fs.unlink(path.join(UPLOAD_DIR, user.photoUrl)).catch(() => {});
    }
    await userRepository.update(userId, { photoUrl: null });
  }
  return { removed: true, photoUrl: null };
}

module.exports = { save, get, remove, MAX_SIZE };
