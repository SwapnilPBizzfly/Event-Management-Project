'use strict';

const { z } = require('zod');

const idSchema = z.string().uuid();
const pageSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
const userUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().email().max(254).transform((value) => value.toLowerCase()),
});
const eventUpdateSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(5000),
  eventDate: z.string().datetime(),
  location: z.string().trim().min(2).max(250),
  capacity: z.coerce.number().int().min(1).max(100000),
  categoryId: z.string().uuid().nullable().optional(),
});
const categorySchema = z.object({ name: z.string().trim().min(2).max(80) });
const activeSchema = z.object({ active: z.boolean() });
const rejectionSchema = z.object({ reason: z.string().trim().min(5).max(500) });
const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(100),
  newPassword: z.string().min(12).max(100),
});
const boolInput = z.union([
  z.boolean(),
  z.literal('true').transform(() => true),
  z.literal('false').transform(() => false),
]);

// Every setting is optional so a partial update never wipes values that the
// administrator did not change.
const platformSettingsSchema = z.object({
  eventApprovalRequired: z.boolean().optional(),
  taxRate: z.coerce.number().min(0, 'Tax rate cannot be negative.').max(100, 'Tax rate must be at most 100.').optional(),
  taxLabel: z.string().trim().max(100).optional(),
  gstin: z.preprocess(
    (value) => (value === '' || value == null ? null : value),
    z.string().trim().max(30).nullable().optional(),
  ),
  currency: z.enum(['INR']).optional(),
  receiptPrefix: z.string().trim().min(2).max(20).regex(/^[A-Z0-9_-]+$/).optional(),
  invoicePrefix: z.string().trim().min(2).max(20).regex(/^[A-Z0-9_-]+$/).optional(),
  ticketPrefix: z.string().trim().min(2).max(20).regex(/^[A-Z0-9_-]+$/).optional(),
  registrationPrefix: z.string().trim().min(2).max(20).regex(/^[A-Z0-9_-]+$/).optional(),
  refundApprovalRequired: boolInput.optional(),
  orderExpiryMinutes: z.coerce.number().int().min(5).max(1440).optional(),
});

function normalizeQuery(params = {}) {
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => [key, String(value).trim()]),
  );
}

function parseId(value) {
  return idSchema.parse(value);
}

function pagination(params = {}) {
  return pageSchema.parse(params);
}

module.exports = {
  idSchema,
  pageSchema,
  userUpdateSchema,
  eventUpdateSchema,
  categorySchema,
  activeSchema,
  rejectionSchema,
  passwordSchema,
  platformSettingsSchema,
  normalizeQuery,
  parseId,
  pagination,
};
