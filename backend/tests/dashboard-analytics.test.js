'use strict';

// Vitest globals are enabled in vitest.config.mjs; requiring `vitest` from a
// CommonJS test file is not supported.
const { buildAnalytics } = require('../src/services/organizerService');

const now = new Date('2026-11-29T12:00:00.000Z');
const event = (overrides = {}) => ({
  id: 'event-id',
  title: 'Community meetup',
  status: 'PUBLISHED',
  eventDate: new Date('2026-12-10T10:00:00.000Z'),
  endAt: new Date('2026-12-10T12:00:00.000Z'),
  capacity: 10,
  registrations: [],
  ...overrides,
});

describe('organizer dashboard analytics', () => {
  it('buckets real registration timestamps into the last six calendar months', () => {
    const events = [event({
      registrations: [
        { registeredAt: new Date('2026-11-01T09:00:00.000Z') },
        { registeredAt: new Date('2026-11-20T09:00:00.000Z') },
        { registeredAt: new Date('2026-08-04T09:00:00.000Z') },
        { registeredAt: new Date('2026-05-04T09:00:00.000Z') }, // outside the six-month window
      ],
    })];
    const { monthlyRegistrations } = buildAnalytics(events, now);
    expect(monthlyRegistrations).toHaveLength(6);
    expect(monthlyRegistrations.at(-1)).toMatchObject({ key: '2026-11', count: 2 });
    expect(monthlyRegistrations.find((month) => month.key === '2026-08').count).toBe(1);
    expect(monthlyRegistrations.reduce((sum, month) => sum + month.count, 0)).toBe(3);
  });

  it('counts derived statuses and ranks events by real registration counts', () => {
    const events = [
      event({ id: 'a', title: 'Small', registrations: [{ registeredAt: now }] }),
      event({ id: 'b', title: 'Popular', registrations: Array.from({ length: 4 }, () => ({ registeredAt: now })) }),
      event({ id: 'c', title: 'Old', status: 'CANCELLED', eventDate: new Date('2026-01-01T00:00:00.000Z'), endAt: null }),
    ];
    const { statusBreakdown, topEvents } = buildAnalytics(events, now);
    expect(statusBreakdown).toEqual({ UPCOMING: 2, RUNNING: 0, ENDED: 0, CANCELLED: 1 });
    expect(topEvents.map((row) => row.title)).toEqual(['Popular', 'Small', 'Old']);
    expect(topEvents[0]).toMatchObject({ registered: 4, capacity: 10 });
  });
});
