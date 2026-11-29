'use strict';

const adminService = require('../services/adminService');

function handle(handler) {
  return async (req, res, next) => {
    try {
      await handler(req, res);
    } catch (error) {
      next(error);
    }
  };
}

const stats = handle(async (_req, res) => {
  res.json({ success: true, data: await adminService.stats() });
});

const analytics = handle(async (_req, res) => {
  res.json({ success: true, data: await adminService.analytics() });
});

const listUsers = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.listUsers(req.query) });
});

const listOrganizers = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.listOrganizers(req.query) });
});

const listPendingOrganizers = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.listPendingOrganizers(req.query) });
});

const approveOrganizer = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.approveOrganizer(req.user, req.params) });
});

const rejectOrganizer = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.rejectOrganizer(req.user, req.params, req.body) });
});

const listParticipants = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.listParticipants(req.query) });
});

const getUser = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.getUser(req.params) });
});

const updateUser = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.updateUser(req.user, req.params, req.body) });
});

const setUserStatus = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.setUserStatus(req.user, req.params, req.body) });
});

const deleteUser = handle(async (req, res) => {
  await adminService.deleteUser(req.user, req.params);
  res.json({ success: true, message: 'User deleted' });
});

const listEvents = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.listEvents(req.query) });
});

const updateEvent = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.updateEvent(req.user, req.params, req.body) });
});

const approveEvent = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.approveEvent(req.user, req.params) });
});

const publishEvent = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.publishEvent(req.user, req.params) });
});

const rejectEvent = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.rejectEvent(req.user, req.params, req.body) });
});

const deleteEvent = handle(async (req, res) => {
  await adminService.deleteEvent(req.user, req.params);
  res.json({ success: true, message: 'Event deleted' });
});

const listRegistrations = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.listRegistrations(req.query) });
});

const listCategories = handle(async (_req, res) => {
  res.json({ success: true, data: await adminService.listCategories() });
});

const createCategory = handle(async (req, res) => {
  res.status(201).json({ success: true, data: await adminService.createCategory(req.user, req.body) });
});

const updateCategory = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.updateCategory(req.user, req.params, req.body) });
});

const deleteCategory = handle(async (req, res) => {
  await adminService.deleteCategory(req.user, req.params);
  res.json({ success: true, message: 'Category deleted' });
});

const activityLogs = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.activityLogs(req.query) });
});

const reports = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.reports(req.query) });
});

const profile = handle(async (req, res) => {
  res.json({ success: true, data: { user: await adminService.profile(req.user) } });
});

const getPlatformSettings = handle(async (_req, res) => {
  res.json({ success: true, data: { settings: await adminService.getPlatformSettings() } });
});

const updatePlatformSettings = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.updatePlatformSettings(req.user, req.body) });
});

const updateProfile = handle(async (req, res) => {
  res.json({ success: true, data: await adminService.updateProfile(req.user, req.body) });
});

const changePassword = handle(async (req, res) => {
  await adminService.changePassword(req.user, req.body);
  res.json({ success: true, message: 'Password updated. Sign in again on other devices.' });
});

module.exports = {
  stats,
  analytics,
  listUsers,
  listOrganizers,
  listPendingOrganizers,
  approveOrganizer,
  rejectOrganizer,
  listParticipants,
  getUser,
  updateUser,
  setUserStatus,
  deleteUser,
  listEvents,
  updateEvent,
  approveEvent,
  publishEvent,
  rejectEvent,
  deleteEvent,
  listRegistrations,
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  activityLogs,
  reports,
  profile,
  getPlatformSettings,
  updatePlatformSettings,
  updateProfile,
  changePassword,
};
