'use strict';

const {
  participantRegistrationSchema,
  profileUpdateSchema,
  eventSchema,
  eventListQuerySchema,
  notificationListQuerySchema,
  preferencesSchema,
} = require('../src/validators');

const issues = (result) => result.success ? [] : result.error.issues;
const paths = (result) => issues(result).map((issue) => issue.path?.[0]);

describe('backend input schemas', () => {
  it('accepts national and international numbers using the selected country', () => {
    expect(profileUpdateSchema.safeParse({
      name: 'Ada Lovelace', mobile: '9876543210', country: 'in',
    }).success).toBe(true);
    expect(profileUpdateSchema.safeParse({
      name: 'Ada Lovelace', mobile: '+1 202 555 0123', country: 'US',
    }).success).toBe(true);

    const invalid = profileUpdateSchema.safeParse({
      name: 'Ada Lovelace', mobile: '123456', country: 'US',
    });
    expect(invalid.success).toBe(false);
    expect(issues(invalid).some((issue) => issue.path?.[0] === 'mobile' && /United States/.test(issue.message))).toBe(true);
  });

  it('validates country-aware participant registrations', () => {
    const valid = participantRegistrationSchema.safeParse({
      firstName: 'Grace', lastName: 'Hopper', email: 'GRACE@Example.com',
      mobile: '+44 20 7183 8750', country: 'GB', organization: 'Navy',
    });
    expect(valid.success).toBe(true);
    expect(valid.data.email).toBe('grace@example.com');
    expect(valid.data.country).toBe('GB');

    const invalid = participantRegistrationSchema.safeParse({
      firstName: 'Grace', lastName: 'Hopper', email: 'grace@example.com',
      mobile: '12345', country: 'SG',
    });
    expect(paths(invalid)).toContain('mobile');
  });

  it('rejects invalid event date ranges and conditional amounts', () => {
    const start = new Date(Date.now() + 3 * 86400000);
    const valid = {
      title: 'Community Workshop', description: 'A useful community workshop.',
      eventDate: start.toISOString(), endAt: new Date(start.getTime() + 3600000).toISOString(),
      registrationDeadline: new Date(start.getTime() - 3600000).toISOString(),
      location: 'Community hall', capacity: 20,
    };
    expect(eventSchema.safeParse(valid).success).toBe(true);
    expect(paths(eventSchema.safeParse({
      ...valid,
      endAt: new Date(start.getTime() - 3600000).toISOString(),
      registrationDeadline: new Date(start.getTime() + 7200000).toISOString(),
      collectMoney: true,
    }))).toEqual(expect.arrayContaining(['endAt', 'registrationDeadline', 'amountPerPerson']));
  });

  it('validates list filters, pagination, and date windows', () => {
    expect(eventListQuerySchema.safeParse({ q: 'meetup', limit: '12' }).success).toBe(true);
    expect(paths(eventListQuerySchema.safeParse({ limit: '101' }))).toContain('limit');
    const reversed = eventListQuerySchema.safeParse({ startDate: '2030-06-10', endDate: '2030-06-09' });
    expect(paths(reversed)).toContain('endDate');
    const badNotificationDates = notificationListQuerySchema.safeParse({ from: '2030-06-10', to: 'not-a-date' });
    expect(paths(badNotificationDates)).toContain('to');
  });

  it('accepts string boolean preference values and rejects unknown themes', () => {
    expect(preferencesSchema.safeParse({ theme: 'dark', notifyEvents: 'false' }).data.notifyEvents).toBe(false);
    expect(paths(preferencesSchema.safeParse({ theme: 'solarized' }))).toContain('theme');
  });
});
