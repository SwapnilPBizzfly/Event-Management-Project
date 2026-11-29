'use strict';

const profilePhotoService = require('../services/profilePhotoService');

async function upload(req, res, next) {
  try {
    res.json({ success: true, data: await profilePhotoService.save(req.user.id, req) });
  } catch (error) {
    next(error);
  }
}

async function get(req, res, next) {
  try {
    const photo = await profilePhotoService.get(req.user.id);
    if (!photo) {
      return res.status(404).json({ success: false, message: 'No profile photo has been uploaded.' });
    }
    res.set('Cache-Control', 'private, no-store');
    return res.type(photo.mimeType).send(photo.bytes);
  } catch (error) {
    next(error);
  }
}

async function remove(req, res, next) {
  try {
    res.json({ success: true, data: await profilePhotoService.remove(req.user.id) });
  } catch (error) {
    next(error);
  }
}

module.exports = { upload, get, remove };
