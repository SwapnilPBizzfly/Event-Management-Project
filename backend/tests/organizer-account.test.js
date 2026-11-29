require('../src/config/env');
const { randomUUID } = require('node:crypto');
const request = require('supertest');
const app = require('../src/app');
const { prisma } = require('../src/config/prisma');
const totp = require('../src/utils/totp');

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const password = 'StrongPass123!';

async function registerUser(label, role = 'PARTICIPANT') {
  const email = `${label.toLowerCase().replace(/\s+/g, '-')}-${suffix}@example.test`;
  const registered = await request(app).post('/api/auth/register').send({ name: label, email, password });
  if (registered.status !== 201) throw new Error(JSON.stringify(registered.body));
  const id = registered.body.data.user.id;
  if (role !== 'PARTICIPANT') {
    await prisma.user.update({ where: { id }, data: { role } });
  }
  const login = await request(app).post('/api/auth/login')
    .set('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36')
    .send({ email, password });
  if (login.status !== 200) throw new Error(JSON.stringify(login.body));
  return { id, email, token: login.body.data.token };
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

describe('organizer account and settings APIs', () => {
  let organizer;
  let otherOrganizer;
  let participant;

  beforeAll(async () => {
    organizer = await registerUser('Account Settings Organizer', 'ORGANIZER');
    otherOrganizer = await registerUser('Other Account Organizer', 'ORGANIZER');
    participant = await registerUser('Account Settings Participant');
  });

  afterAll(async () => {
    const ids = [organizer, otherOrganizer, participant].filter(Boolean).map((row) => row.id);
    if (!ids.length) return prisma.$disconnect();
    await prisma.privacyRequest.deleteMany({ where: { userId: { in: ids } } });
    await prisma.userSession.deleteMany({ where: { userId: { in: ids } } });
    await prisma.passwordHistory.deleteMany({ where: { userId: { in: ids } } });
    await prisma.twoFactorRecoveryCode.deleteMany({ where: { userId: { in: ids } } });
    await prisma.userPreference.deleteMany({ where: { userId: { in: ids } } });
    await prisma.organization.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it('rejects anonymous users and participants on every organizer account route', async () => {
    const routes = [
      ['get', '/api/organizer/account/security'],
      ['get', '/api/organizer/account/sessions'],
      ['delete', '/api/organizer/account/sessions'],
      ['post', '/api/organizer/account/logout'],
      ['get', '/api/organizer/account/two-factor'],
      ['post', '/api/organizer/account/two-factor/setup'],
      ['post', '/api/organizer/account/two-factor/verify'],
      ['post', '/api/organizer/account/two-factor/disable'],
      ['post', '/api/organizer/account/two-factor/recovery-codes'],
      ['post', '/api/organizer/account/two-factor/recovery'],
      ['get', '/api/organizer/account/notification-preferences'],
      ['put', '/api/organizer/account/notification-preferences'],
      ['get', '/api/organizer/account/privacy'],
      ['post', '/api/organizer/account/privacy/export'],
      ['post', '/api/organizer/account/privacy/deactivate'],
      ['post', '/api/organizer/account/privacy/delete'],
    ];
    for (const [method, route] of routes) {
      expect((await request(app)[method](route)).status).toBe(401);
      expect((await request(app)[method](route).set(auth(participant.token))).status).toBe(403);
    }
    expect((await request(app).delete(`/api/organizer/account/sessions/${randomUUID()}`).set(auth(participant.token))).status).toBe(403);
  });

  it('reports a real verification overview and keeps session identifiers private', async () => {
    const secondLogin = await request(app).post('/api/auth/login')
      .set('User-Agent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1')
      .send({ email: organizer.email, password });
    expect(secondLogin.status).toBe(200);

    const overview = await request(app).get('/api/organizer/account/security').set(auth(organizer.token));
    expect(overview.status).toBe(200);
    expect(overview.body.data.twoFactor).toMatchObject({
      enabled: false,
      setupPending: false,
      recoveryCodesRemaining: 0,
    });
    expect(overview.body.data.activeSessionCount).toBeGreaterThanOrEqual(2);
    const sessions = overview.body.data.sessions;
    expect(sessions.some((row) => row.isCurrent && row.deviceLabel)).toBe(true);
    expect(sessions.every((row) => !row.tokenHash && !row.userAgent)).toBe(true);
    expect(JSON.stringify(overview.body.data)).not.toContain(organizer.token);
    expect(JSON.stringify(overview.body.data)).not.toContain(secondLogin.body.data.token);

    const current = sessions.find((row) => row.isCurrent);
    const other = sessions.find((row) => !row.isCurrent);
    expect((await request(app).delete(`/api/organizer/account/sessions/${current.id}`).set(auth(organizer.token))).status).toBe(400);
    expect((await request(app).delete(`/api/organizer/account/sessions/${randomUUID()}`).set(auth(organizer.token))).status).toBe(404);

    const revoked = await request(app).delete(`/api/organizer/account/sessions/${other.id}`).set(auth(organizer.token));
    expect(revoked.status).toBe(200);
    expect(revoked.body.data).toEqual({ revoked: true });
    expect((await request(app).get('/api/organizer/account/sessions').set(auth(secondLogin.body.data.token))).status).toBe(401);

    const remaining = await request(app).get('/api/organizer/account/sessions').set(auth(organizer.token));
    expect(remaining.body.data.sessions).toHaveLength(1);
    expect(remaining.body.data.sessions[0].isCurrent).toBe(true);
  });

  it('scopes revocation to the caller across organizer accounts', async () => {
    const foreignSessions = await request(app).get('/api/organizer/account/sessions').set(auth(otherOrganizer.token));
    const foreign = foreignSessions.body.data.sessions[0];
    expect(foreign).toBeTruthy();
    expect((await request(app).delete(`/api/organizer/account/sessions/${foreign.id}`).set(auth(organizer.token))).status).toBe(404);
    expect((await request(app).delete('/api/organizer/account/sessions').set(auth(organizer.token))).body.data).toEqual({ revokedCount: 0 });
    expect((await request(app).get('/api/organizer/account/sessions').set(auth(otherOrganizer.token))).body.data.sessions).toHaveLength(1);
  });

  it('persists notification channels without allowing mandatory channels to be disabled', async () => {
    const initial = await request(app).get('/api/organizer/account/notification-preferences').set(auth(organizer.token));
    expect(initial.status).toBe(200);
    expect(initial.body.data.categories.security).toMatchObject({ email: true, inApp: true, mandatory: true });
    expect(initial.body.data.categories.transactional).toMatchObject({ email: true, inApp: true, mandatory: true });

    const saved = await request(app).put('/api/organizer/account/notification-preferences').set(auth(organizer.token)).send({
      events: { email: false, inApp: true },
      promotions: { email: true },
    });
    expect(saved.status).toBe(200);
    expect(saved.body.data.categories.events).toMatchObject({ email: false, inApp: true });
    expect(saved.body.data.categories.promotions).toMatchObject({ email: true, inApp: false });

    const reloaded = await request(app).get('/api/organizer/account/notification-preferences').set(auth(organizer.token));
    expect(reloaded.body.data.categories.events.email).toBe(false);
    expect(reloaded.body.data.categories.promotions.email).toBe(true);

    expect((await request(app).put('/api/organizer/account/notification-preferences').set(auth(organizer.token))
      .send({ security: { email: false } })).status).toBe(400);
    expect((await request(app).put('/api/organizer/account/notification-preferences').set(auth(organizer.token))
      .send({ unknown: { email: true } })).status).toBe(400);
  });

  it('sets up, verifies, regenerates and disables two-factor authentication without exposing secrets', async () => {
    const badPassword = await request(app).post('/api/organizer/account/two-factor/setup').set(auth(organizer.token)).send({ password: 'WrongPass123!' });
    expect(badPassword.status).toBe(400);

    const setup = await request(app).post('/api/organizer/account/two-factor/setup').set(auth(organizer.token)).send({ password });
    expect(setup.status).toBe(200);
    expect(setup.body.data.secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(setup.body.data.otpauthUrl).toContain('secret=');
    expect(setup.body.data.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    const pending = await request(app).get('/api/organizer/account/two-factor').set(auth(organizer.token));
    expect(pending.body.data).toMatchObject({ enabled: false, setupPending: true });
    const storedPending = await prisma.user.findUnique({ where: { id: organizer.id }, select: { twoFactorPendingSecret: true } });
    expect(storedPending.twoFactorPendingSecret).toMatch(/^v1\./);
    expect(storedPending.twoFactorPendingSecret).not.toContain(setup.body.data.secret);

    expect((await request(app).post('/api/organizer/account/two-factor/verify').set(auth(organizer.token)).send({ code: '000000' })).status).toBe(400);
    const verified = await request(app).post('/api/organizer/account/two-factor/verify').set(auth(organizer.token))
      .send({ code: totp.currentCode(setup.body.data.secret) });
    expect(verified.status).toBe(200);
    expect(verified.body.data.enabled).toBe(true);
    expect(verified.body.data.recoveryCodes).toHaveLength(8);

    const stored = await prisma.user.findUnique({ where: { id: organizer.id }, select: { twoFactorSecret: true, twoFactorEnabledAt: true } });
    expect(stored.twoFactorSecret).toMatch(/^v1\./);
    expect(stored.twoFactorSecret).not.toContain(setup.body.data.secret);
    expect(stored.twoFactorEnabledAt).toBeTruthy();
    const codes = await prisma.twoFactorRecoveryCode.findMany({ where: { userId: organizer.id } });
    expect(codes).toHaveLength(8);
    expect(codes.every((row) => !verified.body.data.recoveryCodes.includes(row.codeHash))).toBe(true);
    expect(JSON.stringify(await request(app).get('/api/organizer/account/two-factor').set(auth(organizer.token)))).not.toContain(setup.body.data.secret);

    const challenge = await request(app).post('/api/auth/login').send({ email: organizer.email, password });
    expect(challenge.status).toBe(200);
    expect(challenge.body.data.requiresTwoFactor).toBe(true);
    expect((await request(app).get('/api/organizer/account/sessions').set(auth(challenge.body.data.challengeToken))).status).toBe(401);
    const challengeVerified = await request(app).post('/api/auth/two-factor/verify').send({
      challengeToken: challenge.body.data.challengeToken,
      code: totp.currentCode(setup.body.data.secret),
    });
    expect(challengeVerified.status).toBe(200);

    const regenerated = await request(app).post('/api/organizer/account/two-factor/recovery-codes').set(auth(challengeVerified.body.data.token))
      .send({ password, code: totp.currentCode(setup.body.data.secret) });
    expect(regenerated.status).toBe(200);
    expect(regenerated.body.data.recoveryCodes).toHaveLength(8);
    expect(regenerated.body.data.recoveryCodes[0]).not.toBe(verified.body.data.recoveryCodes[0]);

    expect((await request(app).post('/api/organizer/account/two-factor/disable').set(auth(challengeVerified.body.data.token))
      .send({ password, code: '000000' })).status).toBe(400);
    const disabled = await request(app).post('/api/organizer/account/two-factor/disable').set(auth(challengeVerified.body.data.token))
      .send({ password, code: regenerated.body.data.recoveryCodes[0] });
    expect(disabled.status).toBe(200);
    expect(disabled.body.data).toEqual({ enabled: false });
    const finalStatus = await request(app).get('/api/organizer/account/two-factor').set(auth(organizer.token));
    expect(finalStatus.body.data).toMatchObject({ enabled: false, recoveryCodesRemaining: 0 });
    expect(await prisma.twoFactorRecoveryCode.count({ where: { userId: organizer.id } })).toBe(0);
  });

  it('requires reauthentication for privacy requests and keeps deactivation request-only', async () => {
    expect((await request(app).post('/api/organizer/account/privacy/export').set(auth(organizer.token)).send({ password: 'wrong' })).status).toBe(400);

    const overview = await request(app).get('/api/organizer/account/privacy').set(auth(organizer.token));
    expect(overview.status).toBe(200);
    expect(overview.body.data.data.events).toContain('event record');
    expect(overview.body.data.retentionNotice).toContain('retained');

    const exported = await request(app).post('/api/organizer/account/privacy/export').set(auth(organizer.token)).send({ password });
    expect(exported.status).toBe(200);
    expect(exported.body.data.profile).toMatchObject({ email: organizer.email, roleLabel: 'Organizer' });
    expect(exported.body.data).not.toHaveProperty('profile.password');

    const deactivated = await request(app).post('/api/organizer/account/privacy/deactivate').set(auth(organizer.token))
      .send({ password, reason: 'Taking a break' });
    expect(deactivated.status).toBe(200);
    expect(deactivated.body.data).toMatchObject({ type: 'DEACTIVATION', status: 'PENDING' });
    expect(deactivated.body.data.message).toContain('remains active until our team confirms');

    const storedUser = await prisma.user.findUnique({ where: { id: organizer.id }, select: { isActive: true } });
    expect(storedUser.isActive).toBe(true);
    const preferences = await prisma.userPreference.findUnique({ where: { userId: organizer.id } });
    expect(preferences.accountClosureRequested).toBe(true);

    const requests = await request(app).get('/api/organizer/account/privacy').set(auth(organizer.token));
    const requestRow = requests.body.data.requests.find((row) => row.type === 'DEACTIVATION');
    expect(requestRow).toMatchObject({ status: 'PENDING', reason: 'Taking a break' });
    const foreignRequests = await request(app).get('/api/organizer/account/privacy').set(auth(otherOrganizer.token));
    expect(foreignRequests.body.data.requests.some((row) => row.id === requestRow.id)).toBe(false);

    const deleted = await request(app).post('/api/organizer/account/privacy/delete').set(auth(organizer.token))
      .send({ password, reason: 'Remove my data' });
    expect(deleted.body.data).toMatchObject({ type: 'DELETION', status: 'PENDING' });
    expect((await prisma.user.findUnique({ where: { id: organizer.id }, select: { id: true } }))).toBeTruthy();
  });

  it('updates only the caller-owned organization and rejects unsafe values', async () => {
    const invalid = await request(app).put('/api/organization').set(auth(organizer.token)).send({
      name: '', website: 'javascript:alert(1)', contactNumber: 'call me maybe',
    });
    expect(invalid.status).toBe(400);

    const saved = await request(app).put('/api/organization').set(auth(organizer.token)).send({
      name: 'Account Settings Events',
      email: 'hello@example.test',
      contactNumber: '1234567890',
      website: 'https://example.test',
      address: '12 Test Street',
      description: 'A test organizer workspace.',
      userId: otherOrganizer.id,
    });
    expect(saved.status).toBe(200);
    expect(saved.body.data.organization).toMatchObject({
      userId: organizer.id,
      name: 'Account Settings Events',
      website: 'https://example.test',
      hasLogo: false,
    });
    expect(saved.body.data.organization).not.toHaveProperty('logoUrl');

    const reloaded = await request(app).get('/api/organization').set(auth(organizer.token));
    expect(reloaded.body.data.organization.name).toBe('Account Settings Events');
    expect((await request(app).get('/api/organization').set(auth(participant.token))).status).toBe(403);
    expect((await request(app).get('/api/organization').set(auth(otherOrganizer.token))).body.data.organization.name).not.toBe('Account Settings Events');
  });
});
