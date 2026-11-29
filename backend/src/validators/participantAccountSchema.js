'use strict';

const { z } = require('zod');

const booleanValue = z.union([
  z.boolean(),
  z.literal('true').transform(() => true),
  z.literal('false').transform(() => false),
]);

const channelSchema = z.object({
  email: booleanValue.optional(),
  inApp: booleanValue.optional(),
});

const notificationPreferencesSchema = z.object({
  events: channelSchema.optional(),
  tickets: channelSchema.optional(),
  payments: channelSchema.optional(),
  account: channelSchema.optional(),
  reminders: channelSchema.optional(),
  promotions: channelSchema.optional(),
  transactional: channelSchema.optional(),
  security: channelSchema.optional(),
}).passthrough();

const sessionIdSchema = z.object({
  id: z.uuid('Invalid session.'),
});

const privacyRequestSchema = z.object({
  password: z.string({ error: 'Current password is required.' }).min(1, 'Current password is required.'),
  reason: z.string().trim().max(500, 'Reason must be 500 characters or fewer.').optional().default(''),
});

const twoFactorCodeSchema = z.object({
  code: z.string({ error: 'Enter the 6-digit code from your authenticator.' })
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator.'),
});

const twoFactorDisableSchema = z.object({
  password: z.string({ error: 'Current password is required.' }).min(1, 'Current password is required.'),
  code: z.string({ error: 'Enter the 6-digit code from your authenticator.' })
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator.'),
});

const twoFactorRecoverySchema = z.object({
  password: z.string({ error: 'Current password is required.' }).min(1, 'Current password is required.'),
  code: z.string({ error: 'Enter a recovery code.' })
    .trim()
    .min(8, 'Enter a valid recovery code.')
    .max(20, 'Enter a valid recovery code.'),
});

module.exports = {
  booleanValue,
  notificationPreferencesSchema,
  sessionIdSchema,
  privacyRequestSchema,
  twoFactorCodeSchema,
  twoFactorDisableSchema,
  twoFactorRecoverySchema,
};
