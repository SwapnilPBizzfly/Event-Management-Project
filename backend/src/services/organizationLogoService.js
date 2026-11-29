'use strict';

const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const formidable = require('formidable').formidable;
const organizationRepository = require('../repositories/organizationRepository');
const { isOrganizer } = require('../utils/roles');
const { httpError } = require('../utils/httpError');
const { validateImageBuffer } = require('../utils/imageValidation');

const MAX_SIZE = 2 * 1024 * 1024;
const ALLOWED = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
]);
const MIME_TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.resolve(__dirname, '..', '..', 'uploads'), 'organizations');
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
    const bytes = await fs.readFile(file.filepath);
    if (bytes.length > MAX_SIZE) throw httpError(400, 'Logo must be 2 MB or smaller.');
    const { extension: actualExtension } = validateImageBuffer(bytes, ALLOWED.get(declaredType));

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
