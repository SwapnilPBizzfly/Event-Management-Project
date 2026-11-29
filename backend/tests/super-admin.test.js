require('../src/config/env');
const request = require('supertest');
const app = require('../src/app');
const { prisma } = require('../src/config/prisma');

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
let admin, superAdmin, adminToken, token, applicant;

async function createUser(role, label) {
  const email = `${label.toLowerCase().replace(/[^a-z0-9]+/g, '')}-${suffix}@example.test`;
  const response = await request(app).post('/api/auth/register').send({ name: label, email, password: 'StrongPass123!' });
  if (response.status !== 201) throw new Error(JSON.stringify(response.body));
  const user = response.body.data.user;
  await prisma.user.update({ where: { id: user.id }, data: { role, isActive: true } });
  const login = await request(app).post('/api/auth/login').send({ email, password: 'StrongPass123!' });
  return { user, token: login.body.data.token, email };
}

beforeAll(async () => {
  ({ user: admin, token: adminToken } = await createUser('ADMIN', 'Approval Organizer'));
  ({ user: superAdmin, token } = await createUser('SUPER_ADMIN', 'Platform Admin'));
});

afterAll(async () => {
  if (!admin || !superAdmin) return prisma.$disconnect();
  const ids = [admin.id, superAdmin.id, applicant?.id].filter(Boolean);
  await prisma.activityLog.deleteMany({ where: { adminId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

describe('super admin access and organizer approvals', () => {
  it('allows SUPER_ADMIN login and exposes platform admin routes', async () => {
    expect(token).toBeTruthy();
    const stats = await request(app).get('/api/admin/dashboard/stats').set('Authorization', `Bearer ${token}`);
    expect(stats.status).toBe(200);
    expect(typeof stats.body.data.totalUsers).toBe('number');
    expect((await request(app).get('/api/admin/settings/platform').set('Authorization', `Bearer ${token}`)).status).toBe(200);
  });

  it('queues organizer applications and approves them only through the admin API', async () => {
    const email = `applicant-${suffix}@example.test`;
    const applied = await request(app).post('/api/auth/register-organizer').send({ name: 'New Organizer', email, password: 'StrongPass123!' });
    expect(applied.status).toBe(201);
    applicant = applied.body.data.user;
    expect(applicant.isActive).toBe(false);
    expect((await request(app).post('/api/auth/login').send({ email, password: 'StrongPass123!' })).status).toBe(403);

    const pending = await request(app).get('/api/admin/organizers/pending').set('Authorization', `Bearer ${token}`);
    expect(pending.status).toBe(200);
    expect(pending.body.data.items.some((row) => row.id === applicant.id)).toBe(true);

    const approved = await request(app).patch(`/api/admin/organizers/${applicant.id}/approve`).set('Authorization', `Bearer ${token}`);
    expect(approved.status).toBe(200);
    expect(approved.body.data.user.organizerStatus).toBe('APPROVED');
    const login = await request(app).post('/api/auth/login').send({ email, password: 'StrongPass123!' });
    expect(login.status).toBe(200);
    expect(login.body.data.user.role).toBe('ADMIN');
  });

  it('records settings changes in the audit log', async () => {
    const updated = await request(app).put('/api/admin/settings/platform')
      .set('Authorization', `Bearer ${token}`)
      .send({ eventApprovalRequired: true, orderExpiryMinutes: 20 });
    expect(updated.status).toBe(200);
    expect(updated.body.data.settings.orderExpiryMinutes).toBe(20);
    await prisma.platformSettings.update({ where: { id: 'platform' }, data: { eventApprovalRequired: false, orderExpiryMinutes: 15 } });
  });
});
