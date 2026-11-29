require('../src/config/env');
const request = require('supertest');
const app = require('../src/app');
const { prisma } = require('../src/config/prisma');

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
let organizer, token, extraUser;

afterAll(async () => {
  if (!organizer) return prisma.$disconnect();
  const ids = [organizer.id, extraUser?.id].filter(Boolean);
  await prisma.activityLog.deleteMany({ where: { adminId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

describe('two-role self-service model', () => {
  it('activates organizer signup immediately with no approval step', async () => {
    const email = `organizer-${suffix}@example.test`;
    const applied = await request(app).post('/api/auth/register-organizer').send({
      name: 'New Organizer', email, password: 'StrongPass123!',
    });
    expect(applied.status).toBe(201);
    organizer = applied.body.data.user;
    expect(organizer).toMatchObject({
      role: 'ORGANIZER', isActive: true, organizerStatus: 'APPROVED',
    });

    const login = await request(app).post('/api/auth/login').send({ email, password: 'StrongPass123!' });
    expect(login.status).toBe(200);
    expect(login.body.data.user.role).toBe('ORGANIZER');
    token = login.body.data.token;

    const start = new Date(Date.now() + 7 * 86400000).toISOString();
    const created = await request(app).post('/api/events').set('Authorization', `Bearer ${token}`).send({
      title: `Self-service event ${suffix}`,
      description: 'An event created immediately after organizer signup.',
      eventDate: start,
      endAt: new Date(Date.now() + 8 * 86400000).toISOString(),
      registrationDeadline: new Date(Date.now() + 6 * 86400000).toISOString(),
      location: 'Test venue',
      capacity: 10,
    });
    expect(created.status).toBe(201);
    await prisma.event.deleteMany({ where: { id: created.body.data.event.id } });
  });

  it('does not expose a platform administrator surface', async () => {
    expect((await request(app).get('/api/admin/dashboard/stats').set('Authorization', `Bearer ${token}`)).status).toBe(404);
    expect((await request(app).get('/api/admin/settings/platform').set('Authorization', `Bearer ${token}`)).status).toBe(404);
    const forced = await request(app).post('/api/auth/register-organizer').send({
      name: 'Third Role', email: `third-${suffix}@example.test`, password: 'StrongPass123!', role: 'SUPER_ADMIN',
    });
    expect(forced.body.data.user.role).toBe('ORGANIZER');
    extraUser = forced.body.data.user;
  });
});
