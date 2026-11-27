const { z } = require('zod');
const email = z.string().email().max(254).transform((v) => v.toLowerCase());
const registrationSchema = z.object({ name: z.string().trim().min(2).max(100), email, password: z.string().min(8).max(100) });
const loginSchema = z.object({ email, password: z.string().min(1).max(100) });
const eventSchema = z.object({ title: z.string().trim().min(3).max(160), description: z.string().trim().min(10).max(5000), eventDate: z.string().datetime().refine((v) => new Date(v) > new Date(), 'Event date must be in the future'), location: z.string().trim().min(2).max(250), capacity: z.coerce.number().int().min(1).max(100000) });
module.exports = { registrationSchema, loginSchema, eventSchema };
