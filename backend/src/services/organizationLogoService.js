'use strict';

const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const formidable = require('formidable').formidable;
const organizationRepository = require('../repositories/organizationRepository');
const { isOrganizer } = require('../utils/roles');
const { httpError } = require('../utils/httpError');

const MAX_SIZE = 2 * 1024 * 1024;
const ALLOWED = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
]);
const MIME_TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.resolve(__dirname, '..', '..', 'uploads'), 'organizations');
const STORED_NAME = /^[0-9a-f-]{36}\.(png|jpg|webp)$/i;

function imageExtension(header = Buffer.alloc(0)) {
  if (header.length >= 8 && header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) return 'jpg';
  if (header.length >= 12 && header.subarray(0, 4).toString() === 'RIFF' && header.subarray(8, 12).toString() === 'WEBP') return 'webp';
  return null;
}

async function readHeader(filePath) {
  const handle = await fs.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(12);
    const { bytesRead } = await handle.read(buffer, 0, 12, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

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
        const tooLarge = /maxFileSize|file size|too large/i.test(error.message || '');
        reject(httpError(400, tooLarge ? 'Logo must be 2 MB or smaller.' : 'Upload a valid PNG, JPEG or WebP image.'));
        return;
      }
      const uploaded = files.file || files.logo || files.image;
      resolve(Array.isArray(uploaded) ? uploaded[0] : uploaded);
    });
  });
}

function assertOrganizer(user) {
  if (!isOrganizer(user?.role)) throw httpError(403, 'Organization settings are available to organizers only.');
}

async function save(user, req) {
  assertOrganizer(user);
  const userId = user.id;
  const file = await parseMultipart(req);
  if (!file?.filepath) throw httpError(400, 'Choose an image to upload.');
  if (!file.size) throw httpError(400, 'The selected image is empty.');

  const declaredType = String(file.mimetype || '').toLowerCase();
  if (!ALLOWED.has(declaredType)) throw httpError(400, 'Only PNG, JPEG and WebP images are allowed.');

  let destination = null;
  try {
    const actualExtension = imageExtension(await readHeader(file.filepath));
    if (!actualExtension || actualExtension !== ALLOWED.get(declaredType)) {
      throw httpError(400, 'The file content does not match its declared image type.');
    }

    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const storedName = `${userId}.${actualExtension}`;
    destination = path.join(UPLOAD_DIR, storedName);
    await fs.rename(file.filepath, destination).catch(async (error) => {
      if (error.code !== 'EXDEV') throw error;
      await fs.copyFile(file.filepath, destination);
    });

    const previous = await organizationRepository.findByUser(userId);
    await organizationRepository.setLogo(userId, storedName);
    if (previous?.logoUrl && previous.logoUrl !== storedName) {
      await fs.unlink(path.join(UPLOAD_DIR, previous.logoUrl)).catch(() => {});
    }

    return { logoUrl: '/api/organization/logo', version: Date.now(), mimeType: declaredType };
  } catch (error) {
    if (destination) await fs.unlink(destination).catch(() => {});
    throw error;
  } finally {
    await fs.unlink(file.filepath).catch(() => {});
  }
}

async function get(user) {
  assertOrganizer(user);
  const organization = await organizationRepository.findByUser(user.id);
  if (!organization?.logoUrl) return null;
  if (!STORED_NAME.test(organization.logoUrl)) throw httpError(400, 'Stored logo reference is invalid.');
  const filePath = path.join(UPLOAD_DIR, organization.logoUrl);
  if (!fsSync.existsSync(filePath)) return null;
  return {
    bytes: await fs.readFile(filePath),
    mimeType: MIME_TYPES[organization.logoUrl.split('.').pop()],
  };
}

async function remove(user) {
  assertOrganizer(user);
  const organization = await organizationRepository.findByUser(user.id);
  if (organization?.logoUrl) {
    if (STORED_NAME.test(organization.logoUrl)) {
      await fs.unlink(path.join(UPLOAD_DIR, organization.logoUrl)).catch(() => {});
    }
    await organizationRepository.setLogo(user.id, null);
  }
  return { removed: true };
}

module.exports = { save, get, remove, MAX_SIZE };
