'use strict';

const { httpError } = require('./httpError');

const MAX_DIMENSION = 8192;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_END = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);

function validDimensions(width, height) {
  return Number.isInteger(width) && Number.isInteger(height)
    && width > 0 && height > 0
    && width <= MAX_DIMENSION && height <= MAX_DIMENSION;
}

function detectExtension(buffer) {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return 'png';
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF'
    && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null;
}

function validatePng(buffer) {
  if (buffer.length < 33 || buffer.readUInt32BE(8) !== 13 || buffer.subarray(12, 16).toString('ascii') !== 'IHDR') {
    throw corrupt();
  }
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (!validDimensions(width, height)) throw corrupt();
  if (!buffer.subarray(buffer.length - 12).equals(PNG_END)) throw corrupt();
  return { width, height };
}

function hasJpegEnd(buffer) {
  // Entropy-coded data can contain 0xFF bytes, so look for EOI at the very end
  // (allowing a few trailing bytes) instead of scanning from the beginning.
  for (let offset = buffer.length - 2; offset >= Math.max(0, buffer.length - 6); offset -= 1) {
    if (buffer[offset] === 0xff && buffer[offset + 1] === 0xd9) return true;
  }
  return false;
}

function validateJpeg(buffer) {
  let offset = 2;
  let width = 0;
  let height = 0;

  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) throw corrupt();
    while (offset < buffer.length && buffer[offset] === 0xff) offset += 1;
    if (offset >= buffer.length) throw corrupt();
    const marker = buffer[offset];
    offset += 1;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xd8) continue;
    if (marker === 0xda) break; // Compressed image data follows; SOF was read above when present.
    if (offset + 2 > buffer.length) throw corrupt();
    const length = buffer.readUInt16BE(offset);
    if (length < 2 || offset + length > buffer.length) throw corrupt();
    const sof = [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf];
    if (sof.includes(marker) && length >= 8) {
      height = buffer.readUInt16BE(offset + 3);
      width = buffer.readUInt16BE(offset + 5);
    }
    offset += length;
  }

  if (!validDimensions(width, height) || !hasJpegEnd(buffer)) throw corrupt();
  return { width, height };
}

function validateWebp(buffer) {
  const expectedLength = buffer.readUInt32LE(4) + 8;
  if (Math.abs(expectedLength - buffer.length) > 1) throw corrupt();
  const chunk = buffer.subarray(12, 16).toString('ascii');
  let width = 0;
  let height = 0;

  if (chunk === 'VP8 ') {
    if (buffer.length < 30 || buffer.subarray(23, 26).toString('hex') !== '9d012a') throw corrupt();
    width = buffer.readUInt16LE(26) & 0x3fff;
    height = buffer.readUInt16LE(28) & 0x3fff;
  } else if (chunk === 'VP8L') {
    if (buffer.length < 26 || buffer[20] !== 0x2f) throw corrupt();
    const bits = buffer.readUInt32LE(21);
    width = (bits & 0x3fff) + 1;
    height = ((bits >>> 14) & 0x3fff) + 1;
  } else if (chunk === 'VP8X') {
    if (buffer.length < 30) throw corrupt();
    width = buffer.readUIntLE(24, 3) + 1;
    height = buffer.readUIntLE(27, 3) + 1;
  } else {
    throw corrupt();
  }

  if (!validDimensions(width, height)) throw corrupt();
  return { width, height };
}

function corrupt() {
  return httpError(400, 'The selected image is corrupted or unsupported.');
}

// Verifies the declared type, the real file signature and the basic structure
// of the image. Magic bytes alone are not enough: a truncated or malformed file
// could otherwise be persisted and break every future preview.
function validateImageBuffer(buffer, expectedExtension = null) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw corrupt();
  const extension = detectExtension(buffer);
  if (!extension) throw httpError(400, 'The selected file is not a valid PNG, JPEG or WebP image.');
  if (expectedExtension && extension !== expectedExtension) {
    throw httpError(400, 'The file content does not match its declared image type.');
  }
  const dimensions = extension === 'png' ? validatePng(buffer)
    : extension === 'jpg' ? validateJpeg(buffer) : validateWebp(buffer);
  return { extension, ...dimensions };
}

module.exports = { validateImageBuffer, detectExtension, MAX_DIMENSION };
