'use strict';

const { validateImageBuffer, detectExtension } = require('../src/utils/imageValidation');

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
  'base64',
);

// Minimal JPEG: SOI + SOF0 (1x1) + SOS + entropy byte + EOI.
const jpeg = Buffer.from([
  0xff, 0xd8,
  0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00,
  0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00,
  0x00,
  0xff, 0xd9,
]);

describe('image validation', () => {
  it('accepts a structurally valid PNG with its detected extension', () => {
    expect(validateImageBuffer(png, 'png')).toMatchObject({ extension: 'png', width: 1, height: 1 });
    expect(detectExtension(png)).toBe('png');
  });

  it('accepts a JPEG with compressed data after the SOS marker', () => {
    expect(validateImageBuffer(jpeg, 'jpg')).toMatchObject({ extension: 'jpg', width: 1, height: 1 });
  });

  it('rejects files whose bytes are not a supported image', () => {
    expect(() => validateImageBuffer(Buffer.from('not an image'), 'png')).toThrow(/not a valid PNG/);
  });

  it('rejects a declared type that does not match the file signature', () => {
    expect(() => validateImageBuffer(png, 'webp')).toThrow(/does not match its declared image type/);
  });

  it('rejects images with a valid signature but truncated or corrupt data', () => {
    expect(() => validateImageBuffer(png.subarray(0, 20), 'png')).toThrow(/corrupted or unsupported/);
    expect(() => validateImageBuffer(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04]), 'jpg'))
      .toThrow(/corrupted or unsupported/);
  });

  it('rejects WebP files whose RIFF length does not match the uploaded bytes', () => {
    const webp = Buffer.alloc(40);
    webp.write('RIFF', 0, 'ascii');
    webp.writeUInt32LE(16, 4); // deliberately wrong: should be 32
    webp.write('WEBPVP8 ', 8, 'ascii');
    expect(() => validateImageBuffer(webp, 'webp')).toThrow(/corrupted or unsupported/);
  });
});
