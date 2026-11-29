'use strict';

const bcrypt = require('bcryptjs');
const { prisma } = require('../config/prisma');
const adminRepository = require('../repositories/adminRepository');
const notificationService = require('./notificationService');
const emailService = require('./emailService');
const { notifySafely } = require('../utils/notify');
const { httpError } = require('../utils/httpError');
const {
  normalizeQuery,
  parseId,
  pagination,
  userUpdateSchema,
  eventUpdateSchema,
  categorySchema,
  activeSchema,
  rejectionSchema,
  passwordSchema,
  platformSettingsSchema,
} = require('../validators/adminValidators');

function paged(rows, total, page, limit) {
  return { items: rows, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

function requestParams(query = {}) {
  return { ...normalizeQuery(query), ...pagination(query) };
}

function log(tx, adminId, action, description) {
  return adminRepository.createActivityLog({ adminId, action, description }, tx);
}

function userWhere(params, role) {
  const search = params.search?.slice(0, 100);
  const selectedRole = !role && ['ADMIN', 'PARTICIPANT', 'SUPER_ADMIN'].includes(params.role)
    ? params.role
    : role;
  return {
    ...(selectedRole ? { role: selectedRole } : { role: { in: ['ADMIN', 'PARTICIPANT', 'SUPER_ADMIN'] } }),
    ...(params.status === 'active' ? { isActive: true } : params.status === 'inactive' ? { isActive: false } : {}),
    ...(search
      ? {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
        ],
      }
      : {}),
  };
}

async function stats() {
  const now = new Date();
  const [
    totalUsers,
    totalOrganizers,
    totalParticipants,
    totalEvents,
    upcomingEvents,
    completedEvents,
    totalRegistrations,
    pendingEventApprovals,
    recentUsers,
    recentEvents,
    pendingEvents,
    recentRegistrations,
    recentAdminActivities,
  ] = await Promise.all([
    adminRepository.countUsers(),
    adminRepository.countUsers({ role: 'ADMIN' }),
    adminRepository.countUsers({ role: 'PARTICIPANT' }),
    adminRepository.countEvents(),
    adminRepository.countEvents({ eventDate: { gte: now }, status: { in: ['APPROVED', 'PUBLISHED'] } }),
    adminRepository.countEvents({ OR: [{ eventDate: { lt: now } }, { status: 'COMPLETED' }] }),
    adminRepository.countRegistrations(),
    adminRepository.countEvents({ status: 'PENDING' }),
    adminRepository.findRecentUsers(),
    adminRepository.findRecentEvents(),
    adminRepository.findPendingEvents(),
    adminRepository.findRecentRegistrations(),
    adminRepository.findRecentActivityLogs(),
  ]);
  return {
    totalUsers,
    totalOrganizers,
    totalParticipants,
    totalEvents,
    upcomingEvents,
    completedEvents,
    totalRegistrations,
    pendingEventApprovals,
    recentUsers,
    recentEvents,
    pendingEvents,
    recentRegistrations,
    recentAdminActivities,
  };
}

async function analytics() {
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCMonth(start.getUTCMonth() - 11);
  start.setUTCHours(0, 0, 0, 0);
  const data = await adminRepository.analytics(start);
  return {
    monthlyUsers: data.users,
    monthlyEvents: data.events,
    monthlyRegistrations: data.registrations,
    eventsByCategory: data.categories.map((item) => ({ id: item.id, name: item.name, count: item._count.events })),
    organizerPerformance: data.organizers.map((item) => ({ id: item.id, name: item.name, events: item._count.events })),
    eventStatusBreakdown: [
      { name: 'Upcoming', count: data.upcoming },
      { name: 'Completed', count: data.completed },
    ],
  };
}

async function listUsers(query) {
  const params = requestParams(query);
  const where = userWhere(params);
  const [rows, total] = await Promise.all([
    adminRepository.findUsers(where, params),
    adminRepository.countUsers(where),
  ]);
  return paged(rows, total, params.page, params.limit);
}

async function listOrganizers(query) {
  const params = requestParams(query);
  const where = userWhere(params, 'ADMIN');
  const select = { ...adminRepository.userSelect, _count: { select: { events: true } } };
  const [rows, total] = await Promise.all([
    adminRepository.findUsers(where, params, select),
    adminRepository.countUsers(where),
  ]);
  return paged(rows, total, params.page, params.limit);
}

async function listPendingOrganizers(query) {
  const params = requestParams(query);
  const where = { role: 'ADMIN', organizerStatus: 'PENDING' };
  const [rows, total] = await Promise.all([
    adminRepository.findPendingOrganizers(params),
    adminRepository.countUsers(where),
  ]);
  return paged(rows, total, params.page, params.limit);
}

async function approveOrganizer(admin, params) {
  const id = parseId(params.id);
  const existing = await adminRepository.findOrganizerForAction(id);
  if (!existing || existing.organizerStatus !== 'PENDING') throw httpError(404, 'Pending organizer not found');
  const updated = await prisma.$transaction(async (tx) => {
    const result = await adminRepository.updateOrganizerApproval(id, {
      isActive: true,
      organizerStatus: 'APPROVED',
      organizerNote: null,
      organizerApprovedAt: new Date(),
      organizerApprovedById: admin.id,
    }, tx);
    await log(tx, admin.id, 'ORGANIZER_APPROVED', `Approved organizer application for ${existing.name} (${existing.email}).`);
    return result;
  });
  await Promise.all([
    notifySafely(notificationService.createNotification({
      userId: id,
      type: 'SYSTEM',
      title: 'Organizer account approved',
      message: 'Your organizer account has been approved. You can now log in and create events.',
    })),
    emailService.queueSafely(null, existing.email, 'ORGANIZER_NOTICE', {
      subject: 'Your Eventora organizer account is approved',
      message: 'Your organizer account has been approved. You can now log in and create events.',
    }),
  ]);
  return { user: updated };
}

async function rejectOrganizer(admin, params, body) {
  const id = parseId(params.id);
  const { reason } = rejectionSchema.parse(body);
  const existing = await adminRepository.findOrganizerForAction(id);
  if (!existing || existing.organizerStatus !== 'PENDING') throw httpError(404, 'Pending organizer not found');
  const updated = await prisma.$transaction(async (tx) => {
    const result = await adminRepository.updateOrganizerApproval(id, {
      isActive: false,
      organizerStatus: 'REJECTED',
      organizerNote: reason,
    }, tx);
    await log(tx, admin.id, 'ORGANIZER_REJECTED', `Rejected organizer application for ${existing.name} (${existing.email}): ${reason}`);
    return result;
  });
  await Promise.all([
    notifySafely(notificationService.createNotification({
      userId: id,
      type: 'SYSTEM',
      title: 'Organizer application update',
      message: `Your organizer application was not approved. ${reason}`,
    })),
    emailService.queueSafely(null, existing.email, 'ORGANIZER_NOTICE', {
      subject: 'Update on your Eventora organizer application',
      message: `Your organizer application was not approved. ${reason}`,
    }),
  ]);
  return { user: updated };
}

async function listParticipants(query) {
  const params = requestParams(query);
  const where = userWhere(params, 'PARTICIPANT');
  const select = { ...adminRepository.userSelect, _count: { select: { registrations: true } } };
  const [rows, total] = await Promise.all([
    adminRepository.findUsers(where, params, select),
    adminRepository.countUsers(where),
  ]);
  return paged(rows, total, params.page, params.limit);
}

async function getUser(params) {
  const user = await adminRepository.findUserById(parseId(params.id));
  if (!user) throw httpError(404, 'User not found');
  return { user };
}

async function updateUser(user, params, body) {
  const id = parseId(params.id);
  const input = userUpdateSchema.parse(body);
  const existing = await adminRepository.findUserForAction(id);
  if (!existing || existing.role === 'SUPER_ADMIN') throw httpError(404, 'User not found');
  const updated = await prisma.$transaction(async (tx) => {
    const result = await adminRepository.updateUser(id, input, tx);
    await log(tx, user.id, 'USER_UPDATED', `Updated account details for ${existing.name} (${id}).`);
    return result;
  });
  return { user: updated };
}

async function setUserStatus(user, params, body) {
  const id = parseId(params.id);
  const { active } = activeSchema.parse(body);
  if (id === user.id) throw httpError(400, 'You cannot deactivate your own account.');
  const existing = await adminRepository.findUserForAction(id);
  if (!existing || existing.role === 'SUPER_ADMIN') throw httpError(404, 'User not found');
  const updated = await prisma.$transaction(async (tx) => {
    const result = await adminRepository.updateUser(id, { isActive: active }, tx);
    await log(
      tx,
      user.id,
      active ? 'ACCOUNT_ACTIVATED' : 'ACCOUNT_DEACTIVATED',
      `${active ? 'Activated' : 'Deactivated'} ${existing.name}'s account.`,
    );
    return result;
  });
  return { user: updated };
}

async function deleteUser(user, params) {
  const id = parseId(params.id);
  if (id === user.id) throw httpError(400, 'You cannot delete your own account.');
  const existing = await adminRepository.findUserForAction(id);
  if (!existing || existing.role === 'SUPER_ADMIN') throw httpError(404, 'User not found');
  if (existing._count.events) {
    throw httpError(409, 'This organizer owns events. Deactivate the account instead of deleting it.');
  }
  await prisma.$transaction(async (tx) => {
    await log(tx, user.id, 'USER_DELETED', `Deleted ${existing.role.toLowerCase()} account ${existing.name} (${id}).`);
    await adminRepository.deleteUser(id, tx);
  });
}

async function listEvents(query) {
  const params = requestParams(query);
  const search = params.search?.slice(0, 100);
  const where = {
    ...(params.status && params.status !== 'all' ? { status: params.status } : {}),
    ...(params.categoryId ? { categoryId: parseId(params.categoryId) } : {}),
    ...(search
      ? {
        OR: [
          { title: { contains: search, mode: 'insensitive' } },
          { location: { contains: search, mode: 'insensitive' } },
        ],
      }
      : {}),
  };
  const [rows, total] = await Promise.all([
    adminRepository.findEvents(where, params),
    adminRepository.countEvents(where),
  ]);
  return paged(rows, total, params.page, params.limit);
}

async function updateEvent(user, params, body) {
  const id = parseId(params.id);
  const input = eventUpdateSchema.parse(body);
  if (input.categoryId && !(await adminRepository.findCategoryReference(input.categoryId))) {
    throw httpError(400, 'Event category not found');
  }
  const active = await adminRepository.countActiveRegistrations(id);
  if (input.capacity < active) {
    throw httpError(400, `Capacity cannot be lower than ${active} active registrations`);
  }
  const event = await prisma.$transaction(async (tx) => {
    const updated = await adminRepository.updateEvent(
      id,
      { ...input, eventDate: new Date(input.eventDate) },
      tx,
    );
    await log(tx, user.id, 'EVENT_UPDATED', `Updated event “${updated.title}”.`);
    return updated;
  });
  return { event };
}

async function approveEvent(user, params) {
  const id = parseId(params.id);
  const event = await prisma.$transaction(async (tx) => {
    const existing = await adminRepository.findEventForAction(id, tx);
    if (!existing) return null;
    if (!['PENDING', 'REJECTED'].includes(existing.status)) {
      throw httpError(409, 'Only pending or rejected events can be approved.');
    }
    const updated = await adminRepository.updateEvent(
      id,
      { status: 'APPROVED', rejectionReason: null },
      tx,
    );
    await log(tx, user.id, 'EVENT_APPROVED', `Approved event “${existing.title}”.`);
    return updated;
  });
  if (!event) throw httpError(404, 'Event not found');
  return { event };
}

async function publishEvent(user, params) {
  const id = parseId(params.id);
  const event = await prisma.$transaction(async (tx) => {
    const existing = await adminRepository.findEventForAction(id, tx);
    if (!existing) return null;
    if (existing.status !== 'APPROVED') throw httpError(409, 'Only approved events can be published.');
    const updated = await adminRepository.updateEvent(id, { status: 'PUBLISHED' }, tx);
    await log(tx, user.id, 'EVENT_PUBLISHED', `Published event “${existing.title}”.`);
    return updated;
  });
  if (!event) throw httpError(404, 'Event not found');
  return { event };
}

async function rejectEvent(user, params, body) {
  const id = parseId(params.id);
  const { reason } = rejectionSchema.parse(body);
  const event = await prisma.$transaction(async (tx) => {
    const existing = await adminRepository.findEventForAction(id, tx);
    if (!existing) return null;
    if (existing.status !== 'PENDING') throw httpError(409, 'Only pending events can be rejected.');
    const updated = await adminRepository.updateEvent(
      id,
      { status: 'REJECTED', rejectionReason: reason },
      tx,
    );
    await log(tx, user.id, 'EVENT_REJECTED', `Rejected event “${existing.title}”: ${reason}`);
    return updated;
  });
  if (!event) throw httpError(404, 'Event not found');
  return { event };
}

async function deleteEvent(user, params) {
  const id = parseId(params.id);
  const existing = await adminRepository.findEventForAction(id);
  if (!existing) throw httpError(404, 'Event not found');
  await prisma.$transaction(async (tx) => {
    await log(tx, user.id, 'EVENT_DELETED', `Deleted event “${existing.title}” (${id}).`);
    await adminRepository.deleteEvent(id, tx);
  });
}

async function listRegistrations(query) {
  const params = requestParams(query);
  const search = params.search?.slice(0, 100);
  const where = {
    ...(params.status && params.status !== 'all' ? { status: params.status } : {}),
    ...(params.eventId ? { eventId: parseId(params.eventId) } : {}),
    ...(params.participantId ? { participantId: parseId(params.participantId) } : {}),
    ...(search
      ? {
        OR: [
          { participant: { name: { contains: search, mode: 'insensitive' } } },
          { participant: { email: { contains: search, mode: 'insensitive' } } },
          { event: { title: { contains: search, mode: 'insensitive' } } },
        ],
      }
      : {}),
  };
  const [rows, total] = await Promise.all([
    adminRepository.findRegistrations(where, params),
    adminRepository.countRegistrations(where),
  ]);
  return paged(rows, total, params.page, params.limit);
}

async function listCategories() {
  const categories = await adminRepository.findCategoriesWithCounts();
  return {
    categories: categories.map((category) => ({
      ...category,
      eventCount: category._count.events,
      _count: undefined,
    })),
  };
}

async function createCategory(user, body) {
  const { name } = categorySchema.parse(body);
  const category = await prisma.$transaction(async (tx) => {
    const row = await adminRepository.createCategory(name, tx);
    await log(tx, user.id, 'CATEGORY_CREATED', `Created category “${name}”.`);
    return row;
  });
  return { category };
}

async function updateCategory(user, params, body) {
  const id = parseId(params.id);
  const { name } = categorySchema.parse(body);
  const category = await prisma.$transaction(async (tx) => {
    const row = await adminRepository.updateCategory(id, name, tx);
    await log(tx, user.id, 'CATEGORY_UPDATED', `Renamed category to “${name}”.`);
    return row;
  });
  return { category };
}

async function deleteCategory(user, params) {
  const id = parseId(params.id);
  const category = await adminRepository.findCategoryForAction(id);
  if (!category) throw httpError(404, 'Category not found');
  if (category._count.events) {
    throw httpError(409, 'This category is in use. Reassign its events before deleting it.');
  }
  await prisma.$transaction(async (tx) => {
    await log(tx, user.id, 'CATEGORY_DELETED', `Deleted category “${category.name}”.`);
    await adminRepository.deleteCategory(id, tx);
  });
}

async function activityLogs(query) {
  const params = pagination(query);
  const [items, total] = await Promise.all([
    adminRepository.findActivityLogs(params),
    adminRepository.countActivityLogs(),
  ]);
  return paged(items, total, params.page, params.limit);
}

async function reports(query) {
  const params = normalizeQuery(query);
  const from = params.from ? new Date(params.from) : new Date(0);
  const to = params.to ? new Date(params.to) : new Date();
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
    throw httpError(400, 'Choose a valid date range.');
  }
  const createdAt = { gte: from, lte: to };
  const data = await adminRepository.reportData(createdAt);
  const categoryMap = new Map(data.categoryNames.map((item) => [item.id, item.name]));
  const categories = data.categoryCounts.map((item) => ({
    id: item.categoryId,
    name: categoryMap.get(item.categoryId) || 'Uncategorized',
    eventCount: item._count._all,
  }));
  if (data.uncategorizedCount) {
    categories.push({ id: null, name: 'Uncategorized', eventCount: data.uncategorizedCount });
  }
  return {
    from,
    to,
    users: data.users,
    events: data.events,
    registrations: data.registrations,
    organizers: data.organizers.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      eventCount: user.events.length,
      registrations: user.events.reduce((sum, event) => sum + event._count.registrations, 0),
    })),
    categories,
  };
}

function profile(user) {
  return adminRepository.findPublicUser(user.id);
}

async function getPlatformSettings() {
  return adminRepository.findPlatformSettings();
}

async function updatePlatformSettings(user, body) {
  const input = platformSettingsSchema.parse(body);
  const changes = Object.keys(input).filter((key) => input[key] !== undefined);
  if (!changes.length) throw httpError(400, 'No platform settings were provided.');
  const settings = await prisma.$transaction(async (tx) => {
    const updated = await adminRepository.upsertPlatformSettings(
      { ...input, updatedById: user.id },
      tx,
    );
    await log(
      tx,
      user.id,
      'PLATFORM_SETTINGS_UPDATED',
      `Updated platform settings: ${changes.join(', ')}.`,
    );
    return updated;
  });
  return { settings };
}

async function updateProfile(user, body) {
  const input = userUpdateSchema.parse(body);
  const updated = await adminRepository.updateUserPublic(user.id, input);
  await adminRepository.createActivityLog({
    adminId: user.id,
    action: 'ADMIN_PROFILE_UPDATED',
    description: 'Updated super admin profile.',
  });
  return { user: updated };
}

async function changePassword(user, body) {
  const input = passwordSchema.parse(body);
  const stored = await adminRepository.findUserWithPassword(user.id);
  if (!stored || !(await bcrypt.compare(input.currentPassword, stored.password))) {
    throw httpError(400, 'Current password is incorrect.');
  }
  await adminRepository.updatePassword(user.id, await bcrypt.hash(input.newPassword, 12));
}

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
