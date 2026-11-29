import { describe, expect, it } from 'vitest';
import {
  buildCreateEventPayload,
  createEmptyEventForm,
  validateCreateEvent,
  validateImageFile,
} from './createEvent';

const pad = (value) => String(value).padStart(2, '0');
const localParts = (date) => ({
  date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
  time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
});

function validForm(overrides = {}) {
  const start = localParts(new Date(Date.now() + 3 * 86400000));
  const end = localParts(new Date(Date.now() + 3 * 86400000 + 3600000));
  const deadline = localParts(new Date(Date.now() + 86400000));
  return {
    ...createEmptyEventForm(),
    title: '  Golden Workshop  ',
    description: 'A practical workshop for event organizers.',
    category: 'WORKSHOP',
    capacity: '40',
    startDate: start.date, startTime: start.time,
    endDate: end.date, endTime: end.time,
    registrationDeadlineDate: deadline.date, registrationDeadlineTime: deadline.time,
    venueName: 'City Hall', address: '1 Main Street', city: 'Pune', state: 'MH', postalCode: '411001',
    meetingUrl: 'https://zoom.us/j/12345',
    ticketType: 'PAID', price: '49.50', minQuantity: '1', maxQuantity: '4',
    acceptTermsAndConditions: true,
    ...overrides,
  };
}

describe('create event validation', () => {
  it('requires all mandatory fields on an empty form', () => {
    const errors = validateCreateEvent(createEmptyEventForm());
    expect(errors.title).toBeTruthy();
    expect(errors.description).toBeTruthy();
    expect(errors.category).toBeTruthy();
    expect(errors.capacity).toBeTruthy();
    expect(errors.acceptTermsAndConditions).toBeTruthy();
  });

  it('accepts a complete hybrid paid event', () => {
    expect(validateCreateEvent(validForm({ venueType: 'HYBRID' }))).toEqual({});
  });

  it('rejects invalid capacity and reversed schedule', () => {
    const form = validForm();
    const start = localParts(new Date(Date.now() + 3 * 86400000));
    const errors = validateCreateEvent({
      ...form,
      capacity: '-2',
      endDate: start.date,
      endTime: '00:00',
      registrationDeadlineDate: localParts(new Date(Date.now() + 5 * 86400000)).date,
    });
    expect(errors.capacity).toBeTruthy();
    expect(errors.endDate).toBeTruthy();
    expect(errors.registrationDeadlineDate).toBeTruthy();
  });

  it('validates only the fields relevant to the selected venue type', () => {
    expect(validateCreateEvent(validForm({ venueType: 'ONLINE', venueName: '', address: '' }))).toEqual({});
    const onlineErrors = validateCreateEvent(validForm({ venueType: 'ONLINE', meetingUrl: 'ftp://bad' }));
    expect(onlineErrors.meetingUrl).toBeTruthy();
    const physicalErrors = validateCreateEvent(validForm({ venueType: 'PHYSICAL', meetingUrl: '' }));
    expect(physicalErrors.meetingUrl).toBeUndefined();
    expect(validateCreateEvent(validForm({ venueType: 'PHYSICAL', city: '' })).city).toBeTruthy();
  });

  it('enforces free and paid ticket rules', () => {
    expect(validateCreateEvent(validForm({ ticketType: 'FREE', price: '', minQuantity: '', maxQuantity: '' }))).toEqual({});
    expect(validateCreateEvent(validForm({ price: '0' })).price).toBeTruthy();
    expect(validateCreateEvent(validForm({ maxQuantity: '0' })).maxQuantity).toBeTruthy();
  });

  it('requires terms to be accepted', () => {
    expect(validateCreateEvent(validForm({ acceptTermsAndConditions: false })).acceptTermsAndConditions).toBeTruthy();
  });

  it('rejects unsupported and oversized images', () => {
    expect(validateImageFile({ type: 'application/pdf', size: 100 })).toMatch(/JPG/);
    expect(validateImageFile({ type: 'image/png', size: 6 * 1024 * 1024 })).toMatch(/5 MB/);
    expect(validateImageFile({ type: 'image/png', size: 1024 })).toBe('');
  });

  it('builds multipart payloads with stable field names and no client price for free tickets', () => {
    const payload = buildCreateEventPayload(validForm({ ticketType: 'FREE', price: '999', title: 'Free Summit' }));
    expect(payload.get('title')).toBe('Free Summit');
    expect(payload.get('ticketType')).toBe('FREE');
    expect(payload.get('price')).toBe('0');
    expect(payload.get('timezoneOffset')).toMatch(/^[+-]\d{2}:\d{2}$/);
    expect(payload.has('image')).toBe(false);
  });
});
