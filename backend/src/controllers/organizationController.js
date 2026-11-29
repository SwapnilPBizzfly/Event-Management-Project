'use strict';

const organizationService = require('../services/organizationService');
const organizationLogoService = require('../services/organizationLogoService');
const { organizationUpdateSchema } = require('../validators');

async function get(req, res, next) {
  try {
    res.json({ success: true, data: { organization: await organizationService.get(req.user) } });
  } catch (error) {
    next(error);
  }
}

async function update(req, res, next) {
  try {
    const body = organizationUpdateSchema.parse(req.body || {});
    res.json({ success: true, data: { organization: await organizationService.update(req.user, body) } });
  } catch (error) {
    next(error);
  }
}

async function getLogo(req, res, next) {
  try {
    const logo = await organizationLogoService.get(req.user);
    if (!logo) {
      return res.status(404).json({ success: false, message: 'No organization logo has been uploaded.' });
    }
    res.set('Cache-Control', 'private, no-store');
    return res.type(logo.mimeType).send(logo.bytes);
  } catch (error) {
    next(error);
  }
}

async function uploadLogo(req, res, next) {
  try {
    const result = await organizationLogoService.save(req.user, req);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

async function removeLogo(req, res, next) {
  try {
    res.json({ success: true, data: await organizationLogoService.remove(req.user) });
  } catch (error) {
    next(error);
  }
}

module.exports = { get, update, getLogo, uploadLogo, removeLogo };
