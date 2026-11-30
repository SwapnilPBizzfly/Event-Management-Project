'use strict';

const platformService = require('../services/platformService');
const { config } = require('../config/env');
const {
  searchQuerySchema,
  historyQuerySchema,
  profileUpdateSchema,
  passwordChangeSchema,
  feedbackSchema,
  preferencesSchema,
  attendanceParamsSchema,
  attendanceBodySchema,
} = require('../validators');

async function search(req, res, next) {
  try {
    res.json({ success: true, data: await platformService.search(req.user, searchQuerySchema.parse(req.query)) });
  } catch (error) {
    next(error);
  }
}

async function participantDashboard(req, res, next) {
  try {
    res.json({ success: true, data: await platformService.participantDashboard(req.user) });
  } catch (error) {
    next(error);
  }
}

async function organizerHistory(req, res, next) {
  try {
    const query = historyQuerySchema.parse(req.query);
    const testRun = config.nodeEnv === 'test' || config.nodeEnv === 'testing' || process.env.VITEST === 'true';
    const result = await platformService.organizerHistory(req.user, {
      ...query,
      includeTestData: testRun && query.includeTestData,
    });
    res.json({ success: true, data: result.activities, pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

async function getSubscription(req, res, next) {
  try {
    res.json({ success: true, data: await platformService.getSubscription(req.user) });
  } catch (error) {
    next(error);
  }
}

async function subscribe(req, res, next) {
  try {
    res.status(201).json({ success: true, data: await platformService.subscribe(req.user) });
  } catch (error) {
    next(error);
  }
}

async function unsubscribe(req, res, next) {
  try {
    res.json({ success: true, data: await platformService.unsubscribe(req.user) });
  } catch (error) {
    next(error);
  }
}

async function subscribers(req, res, next) {
  try {
    res.json({ success: true, data: await platformService.subscribers(req.user) });
  } catch (error) {
    next(error);
  }
}

async function getProfile(req, res, next) {
  try {
    res.json({ success: true, data: { user: await platformService.getProfile(req.user) } });
  } catch (error) {
    next(error);
  }
}

async function updateProfile(req, res, next) {
  try {
    res.json({ success: true, data: { user: await platformService.updateProfile(req.user, profileUpdateSchema.parse(req.body)) } });
  } catch (error) {
    next(error);
  }
}

async function getProfileOverview(req, res, next) {
  try {
    res.json({ success: true, data: await platformService.getProfileOverview(req.user) });
  } catch (error) {
    next(error);
  }
}

async function exportAccountData(req, res, next) {
  try {
    res.json({ success: true, data: await platformService.exportAccountData(req.user) });
  } catch (error) {
    next(error);
  }
}

async function changePassword(req, res, next) {
  try {
    await platformService.changePassword(req.user, passwordChangeSchema.parse(req.body));
    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (error) {
    next(error);
  }
}

async function getPreferences(req, res, next) {
  try {
    res.json({ success: true, data: await platformService.getPreferences(req.user) });
  } catch (error) {
    next(error);
  }
}

async function updatePreferences(req, res, next) {
  try {
    res.json({ success: true, data: await platformService.updatePreferences(req.user, preferencesSchema.parse(req.body || {})) });
  } catch (error) {
    next(error);
  }
}

async function createFeedback(req, res, next) {
  try {
    const feedback = await platformService.createFeedback(req.user, feedbackSchema.parse(req.body || {}));
    res.status(201).json({ success: true, data: { feedback } });
  } catch (error) {
    next(error);
  }
}

async function getFeedback(req, res, next) {
  try {
    res.json({ success: true, data: { feedback: await platformService.getFeedback(req.user) } });
  } catch (error) {
    next(error);
  }
}

async function updateAttendance(req, res, next) {
  try {
    const registration = await platformService.updateAttendance(
      req.user,
      attendanceParamsSchema.parse(req.params),
      attendanceBodySchema.parse(req.body || {}),
    );
    res.json({ success: true, data: { registration } });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  search,
  participantDashboard,
  organizerHistory,
  getSubscription,
  subscribe,
  unsubscribe,
  subscribers,
  getProfile,
  updateProfile,
  getProfileOverview,
  exportAccountData,
  changePassword,
  getPreferences,
  updatePreferences,
  createFeedback,
  getFeedback,
  updateAttendance,
};
