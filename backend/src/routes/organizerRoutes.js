const router = require('express').Router(); const { PrismaClient } = require('@prisma/client'); const { authenticate } = require('../middleware/authMiddleware'); const { allowRoles } = require('../middleware/roleMiddleware'); const prisma = new PrismaClient();
router.get('/dashboard', authenticate, allowRoles('ADMIN'), async (req, res, next) => {
  try {
    const now = new Date();
    const [events, recentRegistrations] = await Promise.all([
      prisma.event.findMany({ where: { organizerId: req.user.id }, orderBy: { eventDate: 'asc' }, include: { registrations: { where: { status: 'REGISTERED' }, select: { id: true } } } }),
      prisma.registration.findMany({ where: { event: { organizerId: req.user.id } }, orderBy: { registeredAt: 'desc' }, take: 10, include: { event: { select: { id: true, title: true, eventDate: true } }, participant: { select: { name: true, email: true } } } }),
    ]);
    const upcoming = events.filter((event) => event.eventDate > now);
    const totalRegistrations = events.reduce((sum, event) => sum + event.registrations.length, 0);
    const totalAvailableSeats = upcoming.reduce((sum, event) => sum + Math.max(0, event.capacity - event.registrations.length), 0);
    res.json({ success: true, data: { totalEvents: events.length, upcomingEvents: upcoming.length, totalRegistrations, totalAvailableSeats, events: events.map((event) => ({ ...event, registrationCount: event.registrations.length, availableCapacity: Math.max(0, event.capacity - event.registrations.length), registrations: undefined })), recentRegistrations } });
  } catch (e) { next(e); }
});
module.exports = router;
