require('../src/config/env');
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
  return { id, email, token: login.body.data.token };
}

async function login(email, secretPassword = password, userAgent) {
  const call = request(app).post('/api/auth/login').send({ email, password: secretPassword });
  if (userAgent) call.set('User-Agent', userAgent);
  return call;
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

describe('participant account and settings APIs', () => {
  let participant;
  let organizer;

  beforeAll(async () => {
    participant = await registerUser('Account Participant');
    organizer = await registerUser('Account Organizer', 'ORGANIZER');
  });

  afterAll(async () => {
    const ids = [participant.id, organizer.id].filter(Boolean);
    if (!ids.length) return prisma.$disconnect();
    await prisma.privacyRequest.deleteMany({ where: { userId: { in: ids } } });
    await prisma.userSession.deleteMany({ where: { userId: { in: ids } } });
    await prisma.passwordHistory.deleteMany({ where: { userId: { in: ids } } });
    await prisma.twoFactorRecoveryCode.deleteMany({ where: { userId: { in: ids } } });
    await prisma.userPreference.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it('rejects anonymous and organizer access to every participant account route', async () => {
    const readRoutes = [
      '/api/participant/profile',
      '/api/participant/sessions',
      '/api/participant/preferences',
      '/api/participant/notification-preferences',
      '/api/participant/privacy-requests',
      '/api/participant/two-factor',
    ];
    for (const route of readRoutes) {
      expect((await request(app).get(route)).status).toBe(401);
      expect((await request(app).get(route).set(auth(organizer.token))).status).toBe(403);
    }
    expect((await request(app).put('/api/participant/profile').set(auth(organizer.token)).send({ name: 'Nope' })).status).toBe(403);
    expect((await request(app).delete('/api/participant/sessions').set(auth(organizer.token))).status).toBe(403);
  });

  it('persists participant profile fields without exposing secrets or trusting a supplied id', async () => {
    const updated = await request(app).put('/api/participant/profile').set(auth(participant.token)).send({
      name: 'Account Participant',
      mobile: '9876543210',
      dateOfBirth: '1997-06-15',
      city: 'Nashik',
      state: 'Maharashtra',
      countryName: 'India',
      bio: 'Software engineer and event enthusiast.',
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.profile).toMatchObject({
      city: 'Nashik',
      state: 'Maharashtra',
      country: 'India',
      dateOfBirth: '1997-06-15',
      bio: 'Software engineer and event enthusiast.',
      roleLabel: 'Participant',
    });
    expect(updated.body.data.profile.verification).toMatchObject({ email: false, phone: false, twoFactor: false });
    expect(updated.body.data.profile).not.toHaveProperty('password');
    expect(updated.body.data.profile).not.toHaveProperty('photoUrl');

    const refreshed = await request(app).get('/api/participant/profile').set(auth(participant.token));
    expect(refreshed.body.data.profile.city).toBe('Nashik');
    expect(refreshed.body.data.profile.bio).toContain('event enthusiast');

    expect((await request(app).put('/api/participant/profile').set(auth(participant.token))
      .send({ name: 'Bad Date', dateOfBirth: 'not-a-date' })).status).toBe(400);
    expect((await request(app).put('/api/participant/profile').set(auth(participant.token))
      .send({ name: 'Bad Role', role: 'ORGANIZER' })).status).toBe(400);
    expect((await request(app).put('/api/participant/profile').set(auth(participant.token))
      .send({ name: 'Other User', userId: organizer.id })).status).toBe(400);
  });

  it('persists regional display and appearance preferences across reloads', async () => {
    const saved = await request(app).put('/api/participant/preferences').set(auth(participant.token)).send({
      language: 'hi',
      timezone: 'Asia/Kolkata',
      dateFormat: 'YYYY-MM-DD',
      timeFormat: '24h',
      currency: 'USD',
      sidebarCollapsed: true,
      compactLayout: true,
      theme: 'dark',
    });
    expect(saved.status).toBe(200);
    expect(saved.body.data).toMatchObject({
      language: 'hi',
      timezone: 'Asia/Kolkata',
      dateFormat: 'YYYY-MM-DD',
      timeFormat: '24h',
      currency: 'USD',
      sidebarCollapsed: true,
    });

    const reloaded = await request(app).get('/api/participant/preferences').set(auth(participant.token));
    expect(reloaded.body.data).toMatchObject({
      language: 'hi',
      timezone: 'Asia/Kolkata',
      dateFormat: 'YYYY-MM-DD',
      timeFormat: '24h',
      currency: 'USD',
      sidebarCollapsed: true,
    });

    expect((await request(app).put('/api/participant/preferences').set(auth(participant.token))
      .send({ timezone: 'Mars/Olympus' })).status).toBe(400);
    expect((await request(app).put('/api/participant/preferences').set(auth(participant.token))
      .send({ language: 'fr' })).status).toBe(400);
    expect((await request(app).put('/api/participant/preferences').set(auth(participant.token))
      .send({ dateFormat: 'MM/DD/YYYY', currency: 'INR', sidebarCollapsed: false })).status).toBe(200);
  });

  it('enforces mandatory notification channels while persisting category preferences', async () => {
    const initial = await request(app).get('/api/participant/notification-preferences').set(auth(participant.token));
    expect(initial.status).toBe(200);
    expect(initial.body.data.categories.security).toMatchObject({ email: true, inApp: true, mandatory: true });
    expect(initial.body.data.categories.transactional).toMatchObject({ email: true, inApp: true, mandatory: true });

    const saved = await request(app).put('/api/participant/notification-preferences').set(auth(participant.token)).send({
      events: { email: false, inApp: true },
      tickets: { email: true, inApp: true },
      promotions: { email: true, inApp: false },
    });
    expect(saved.status).toBe(200);
    expect(saved.body.data.categories.events).toMatchObject({ email: false, inApp: true });
    expect(saved.body.data.categories.promotions).toMatchObject({ email: true, inApp: false });

    const reloaded = await request(app).get('/api/participant/notification-preferences').set(auth(participant.token));
    expect(reloaded.body.data.categories.events.email).toBe(false);
    expect(reloaded.body.data.categories.promotions.inApp).toBe(false);

    expect((await request(app).put('/api/participant/notification-preferences').set(auth(participant.token))
      .send({ security: { email: false, inApp: false } })).status).toBe(400);
    expect((await request(app).put('/api/participant/notification-preferences').set(auth(participant.token))
      .send({ transactional: { inApp: false } })).status).toBe(400);

    const restored = await request(app).get('/api/participant/preferences').set(auth(participant.token));
    expect(restored.body.data.securityEmail).toBe(true);
    expect(restored.body.data.securityInApp).toBe(true);
  });

  it('supports authenticator setup, verification, recovery codes and disable', async () => {
    const status = await request(app).get('/api/participant/two-factor').set(auth(participant.token));
    expect(status.body.data.enabled).toBe(false);

    const setup = await request(app).post('/api/participant/two-factor/setup').set(auth(participant.token))
      .send({ password });
    expect(setup.status).toBe(200);
    expect(setup.body.data.secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(setup.body.data.qrCode || setup.body.data.qrDataUrl).toBeTruthy();

    const pending = await prisma.user.findUnique({ where: { id: participant.id }, select: { twoFactorPendingSecret: true } });
    expect(pending.twoFactorPendingSecret).toBeTruthy();
    expect(pending.twoFactorPendingSecret).not.toBe(setup.body.data.secret);

    const verified = await request(app).post('/api/participant/two-factor/verify').set(auth(participant.token))
      .send({ code: totp.currentCode(setup.body.data.secret) });
    expect(verified.status).toBe(200);
    expect(verified.body.data.enabled).toBe(true);
    expect(verified.body.data.recoveryCodes).toHaveLength(8);

    const stored = await prisma.user.findUnique({ where: { id: participant.id }, select: { twoFactorSecret: true } });
    expect(stored.twoFactorSecret).toBeTruthy();
    expect(stored.twoFactorSecret).not.toBe(setup.body.data.secret);

    const enabled = await request(app).get('/api/participant/two-factor').set(auth(participant.token));
    expect(enabled.body.data).toMatchObject({ enabled: true, recoveryCodesRemaining: 8 });

    // A correct password alone must not create a session once 2FA is enabled.
    const challengeLogin = await login(participant.email);
    expect(challengeLogin.status).toBe(200);
    expect(challengeLogin.body.data.requiresTwoFactor).toBe(true);
    expect(challengeLogin.body.data.challengeToken).toBeTruthy();
    expect(challengeLogin.body.data.token).toBeUndefined();

    const challengeVerified = await request(app).post('/api/auth/two-factor/verify')
      .set('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edge/120.0')
      .send({ challengeToken: challengeLogin.body.data.challengeToken, code: totp.currentCode(setup.body.data.secret) });
    expect(challengeVerified.status).toBe(200);
    expect(challengeVerified.body.data.token).toBeTruthy();
    expect(challengeVerified.body.data.user.id).toBe(participant.id);

    const badChallenge = await request(app).post('/api/auth/two-factor/verify')
      .send({ challengeToken: 'not-a-challenge', code: totp.currentCode(setup.body.data.secret) });
    expect(badChallenge.status).toBe(401);

    const hashed = await prisma.twoFactorRecoveryCode.findFirst({ where: { userId: participant.id } });
    expect(hashed.codeHash).not.toBe(verified.body.data.recoveryCodes[0]);
    expect(hashed.codeHash).toHaveLength(64);

    const disabled = await request(app).post('/api/participant/two-factor/disable').set(auth(participant.token))
      .send({ password, code: totp.currentCode(setup.body.data.secret) });
    expect(disabled.status).toBe(200);
    expect(disabled.body.data.enabled).toBe(false);

    const setupAgain = await request(app).post('/api/participant/two-factor/setup').set(auth(participant.token))
      .send({ password });
    expect(setupAgain.status).toBe(200);
    const verifiedAgain = await request(app).post('/api/participant/two-factor/verify').set(auth(participant.token))
      .send({ code: totp.currentCode(setupAgain.body.data.secret) });
    expect(verifiedAgain.status).toBe(200);

    const recovered = await request(app).post('/api/participant/two-factor/recovery').set(auth(participant.token))
      .send({ password, code: verifiedAgain.body.data.recoveryCodes[0] });
    expect(recovered.status).toBe(200);
    expect(recovered.body.data.enabled).toBe(false);
  });

  it('exports personal data and records deletion requests without deleting the account', async () => {
    const exported = await request(app).post('/api/participant/data-export').set(auth(participant.token))
      .send({ password });
    expect(exported.status).toBe(200);
    expect(exported.body.data.profile.email).toBe(participant.email);
    expect(Array.isArray(exported.body.data.registrations)).toBe(true);

    expect((await request(app).post('/api/participant/data-export').set(auth(participant.token))
      .send({ password: 'wrong-password' })).status).toBe(400);

    const deletion = await request(app).post('/api/participant/deletion-request').set(auth(participant.token))
      .send({ password, reason: 'No longer using the account.' });
    expect(deletion.status).toBe(200);
    expect(deletion.body.data).toMatchObject({ type: 'DELETION', status: 'PENDING' });

    const requests = await request(app).get('/api/participant/privacy-requests').set(auth(participant.token));
    expect(requests.status).toBe(200);
    expect(requests.body.data.requests.some((row) => row.type === 'DELETION')).toBe(true);

    const stillThere = await prisma.user.findUnique({ where: { id: participant.id }, select: { isActive: true } });
    expect(stillThere?.isActive).toBe(true);
  });

  it('tracks sessions, revokes others, and revokes the active session on logout', async () => {
    const otherLogin = await login(participant.email, password, 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)');
    expect(otherLogin.status).toBe(200);
    const otherToken = otherLogin.body.data.token;

    const sessions = await request(app).get('/api/participant/sessions').set(auth(participant.token));
    expect(sessions.status).toBe(200);
    expect(sessions.body.data.sessions.length).toBeGreaterThanOrEqual(2);
    expect(sessions.body.data.sessions.some((row) => row.isCurrent && row.deviceLabel)).toBe(true);
    expect(JSON.stringify(sessions.body.data)).not.toContain(participant.token);
    expect(JSON.stringify(sessions.body.data)).not.toContain('tokenHash');

    const current = sessions.body.data.sessions.find((row) => row.isCurrent);
    expect((await request(app).delete(`/api/participant/sessions/${current.id}`).set(auth(participant.token))).status).toBe(400);

    const revoked = await request(app).delete('/api/participant/sessions').set(auth(participant.token));
    expect(revoked.status).toBe(200);
    expect(revoked.body.data.revokedCount).toBeGreaterThanOrEqual(1);
    expect((await request(app).get('/api/participant/profile').set(auth(otherToken))).status).toBe(401);

    const refreshed = await request(app).get('/api/participant/sessions').set(auth(participant.token));
    expect(refreshed.body.data.sessions).toHaveLength(1);

    expect((await request(app).post('/api/participant/logout').set(auth(participant.token))).status).toBe(200);
    expect((await request(app).get('/api/participant/profile').set(auth(participant.token))).status).toBe(401);
  });

  it('changes passwords, prevents recent reuse and revokes existing sessions', async () => {
    const user = await registerUser('Password Participant');
    const changed = await request(app).put('/api/participant/change-password').set(auth(user.token)).send({
      currentPassword: password,
      newPassword: 'EvenStronger123!',
    });
    expect(changed.status).toBe(200);
    expect((await request(app).get('/api/participant/profile').set(auth(user.token))).status).toBe(401);

    const newLogin = await login(user.email, 'EvenStronger123!');
    expect(newLogin.status).toBe(200);
    expect((await request(app).put('/api/participant/change-password').set(auth(newLogin.body.data.token)).send({
      currentPassword: 'EvenStronger123!',
      newPassword: password,
    })).status).toBe(400);

    await prisma.user.deleteMany({ where: { id: user.id } });
  });
});
