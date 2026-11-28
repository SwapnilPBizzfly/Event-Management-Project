const { PrismaClient, Prisma } = require('@prisma/client'); const { eventSchema } = require('../utils/validators');
const prisma = new PrismaClient();
async function list(req, res, next) {
  try {
    const { q = '', location = '', startDate, endDate, availableOnly = 'false' } = req.query;
    const page = Number(req.query.page || 1), take = Number(req.query.limit || 12);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(take) || take < 1 || take > 50) return res.status(400).json({ success: false, message: 'Page must be positive and limit must be between 1 and 50' });
    if (String(q).length > 100 || String(location).length > 100) return res.status(400).json({ success: false, message: 'Search filters must be 100 characters or fewer' });
    if (!['true', 'false'].includes(String(availableOnly))) return res.status(400).json({ success: false, message: 'availableOnly must be true or false' });
    const filters = [Prisma.sql`event_date > NOW()`];
    if (q) filters.push(Prisma.sql`(title ILIKE ${`%${q}%`} OR description ILIKE ${`%${q}%`})`);
    if (location) filters.push(Prisma.sql`location ILIKE ${`%${location}%`}`);
    for (const [field, value, operator] of [['startDate', startDate, Prisma.sql`>=`], ['endDate', endDate, Prisma.sql`<`]]) {
      if (!value) continue;
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return res.status(400).json({ success: false, message: `Invalid ${field}` });
      if (field === 'endDate' && /^\d{4}-\d{2}-\d{2}$/.test(value)) date.setUTCDate(date.getUTCDate() + 1);
      // Prisma's event_date column is TIMESTAMP WITHOUT TIME ZONE and stores UTC.
      // Bind a timezone-free UTC value so PostgreSQL does not shift the boundary
      // through the connection's local timezone during comparison.
      const utcTimestamp = date.toISOString().slice(0, 19).replace('T', ' ');
      filters.push(Prisma.sql`event_date ${operator} ${utcTimestamp}::timestamp`);
    }
    if (startDate && endDate && new Date(startDate) > new Date(endDate)) return res.status(400).json({ success: false, message: 'endDate must be on or after startDate' });
    if (availableOnly === 'true') filters.push(Prisma.sql`capacity > (SELECT COUNT(*) FROM registrations r WHERE r.event_id = events.id AND r.status = 'REGISTERED')`);
    const where = Prisma.join(filters, ' AND ');
    const skip = (page - 1) * take;
    const [ids, counts] = await Promise.all([
      prisma.$queryRaw(Prisma.sql`SELECT id FROM events WHERE ${where} ORDER BY event_date ASC LIMIT ${take} OFFSET ${skip}`),
      prisma.$queryRaw(Prisma.sql`SELECT COUNT(*)::int AS total FROM events WHERE ${where}`),
    ]);
    const events = ids.length ? await prisma.event.findMany({ where: { id: { in: ids.map((row) => row.id) } }, orderBy: { eventDate: 'asc' }, include: { organizer: { select: { name: true } }, registrations: { where: { status: 'REGISTERED' }, select: { id: true } } } }) : [];
    res.json({ success: true, data: { events: events.map((event) => ({ ...event, availableCapacity: Math.max(0, event.capacity - event.registrations.length), registrationCount: event.registrations.length, registrations: undefined })), pagination: { page, limit: take, total: counts[0].total } } });
  } catch (e) { next(e); }
}
async function get(req, res, next) { try { const event = await prisma.event.findUnique({ where: { id: req.params.id }, include: { organizer: { select: { name: true } }, registrations: { where: { status: 'REGISTERED' }, select: { id: true } } } }); if (!event) return res.status(404).json({ success: false, message: 'Event not found' }); res.json({ success: true, data: { event: { ...event, registrationCount: event.registrations.length, availableCapacity: Math.max(0, event.capacity - event.registrations.length), registrations: undefined } } }); } catch(e) { next(e); } }
async function create(req, res, next) { try { const data = eventSchema.parse(req.body); const event = await prisma.event.create({ data: { ...data, eventDate: new Date(data.eventDate), organizerId: req.user.id } }); res.status(201).json({ success: true, data: { event } }); } catch(e) { next(e); } }
async function update(req, res, next) { try { const data = eventSchema.parse(req.body); const current = await prisma.event.findFirst({ where: { id: req.params.id, organizerId: req.user.id }, select: { id: true } }); if (!current) return res.status(404).json({ success: false, message: 'Event not found' }); const event = await prisma.$transaction(async (tx) => { await tx.$queryRaw`SELECT id FROM events WHERE id = ${current.id}::uuid FOR UPDATE`; const count = await tx.registration.count({ where: { eventId: current.id, status: 'REGISTERED' } }); if (data.capacity < count) { const e = new Error(`Capacity cannot be lower than ${count} active registrations`); e.status = 400; throw e; } return tx.event.update({ where: { id: current.id }, data: { ...data, eventDate: new Date(data.eventDate) } }); }); res.json({ success: true, data: { event } }); } catch(e) { next(e); } }
async function remove(req, res, next) { try { const event = await prisma.event.findFirst({ where: { id: req.params.id, organizerId: req.user.id }, select: { id: true } }); if (!event) return res.status(404).json({ success: false, message: 'Event not found' }); await prisma.$transaction(async (tx) => { await tx.$queryRaw`SELECT id FROM events WHERE id = ${event.id}::uuid FOR UPDATE`; if (await tx.registration.count({ where: { eventId: event.id, status: 'REGISTERED' } })) { const e = new Error('Cancel active registrations before deleting this event'); e.status = 409; throw e; } await tx.event.delete({ where: { id: event.id } }); }); res.json({ success: true, message: 'Event deleted' }); } catch(e) { next(e); } }
async function attendees(req, res, next) { try { const event = await prisma.event.findFirst({ where: { id: req.params.eventId, organizerId: req.user.id }, include: { registrations: { where: { status: 'REGISTERED' }, include: { participant: { select: { name: true, email: true } } }, orderBy: { registeredAt: 'asc' } } } }); if (!event) return res.status(404).json({ success: false, message: 'Event not found' }); res.json({ success: true, data: { count: event.registrations.length, registrations: event.registrations } }); } catch(e) { next(e); } }
module.exports = { list, get, create, update, remove, attendees };
