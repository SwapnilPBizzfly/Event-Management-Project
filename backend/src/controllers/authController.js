const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const { registrationSchema, loginSchema } = require('../utils/validators');
const prisma = new PrismaClient();
const publicUser = ({ password, ...user }) => user;
async function register(req, res, next) {
  try { const input = registrationSchema.parse(req.body); const existing = await prisma.user.findUnique({ where: { email: input.email } }); if (existing) return res.status(409).json({ success: false, message: 'An account with this email already exists' }); const user = await prisma.user.create({ data: { ...input, password: await bcrypt.hash(input.password, 12), role: 'PARTICIPANT' } }); res.status(201).json({ success: true, data: { user: publicUser(user) } }); } catch (e) { next(e); }
}
async function login(req, res, next) {
  try { const input = loginSchema.parse(req.body); const user = await prisma.user.findUnique({ where: { email: input.email } }); if (!user || !(await bcrypt.compare(input.password, user.password))) return res.status(401).json({ success: false, message: 'Email or password is incorrect' }); const token = jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '7d' }); res.json({ success: true, data: { token, user: publicUser(user) } }); } catch (e) { next(e); }
}
async function me(req, res) { res.json({ success: true, data: { user: req.user } }); }
module.exports = { register, login, me };
