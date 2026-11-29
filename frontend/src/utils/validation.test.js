// @vitest-environment jsdom
import {
  normalizeEmail,
  countryFromPhone,
  validateEmail,
  validatePhone,
  passwordStrength,
  validatePasswordValue,
  validateNumber,
  validateDate,
  validateDateRange,
  validateText,
  validateFiles,
  detectImageExtension,
  validateImageContent,
  validateLogin,
  validateRegister,
  validatePassword,
  validateProfile,
  validateRegistration,
  validateEvent,
  validateFeedback,
  validateFilters,
  serverErrors,
  mergeErrors,
  hasError,
} from './validation';

describe('reusable validation primitives', () => {
  it('normalizes and validates email addresses', () => {
    expect(normalizeEmail('  Ada@Example.COM ')).toBe('ada@example.com');
    expect(validateEmail('')).toMatch(/required/);
    expect(validateEmail('  ada@example.com ')).toMatch(/leading or trailing/);
    expect(validateEmail('not-an-email')).toMatch(/valid email/);
    expect(validateEmail('ada@example.com')).toBe('');
  });

  it('validates phone numbers against the selected country', () => {
    expect(validatePhone('', 'US')).toMatch(/required/);
    expect(validatePhone('12345', 'US')).toMatch(/United States/);
    expect(validatePhone('2025550123', 'US')).toBe('');
    expect(validatePhone('9876543210', 'IN')).toBe('');
    expect(validatePhone('22-1234', 'SG')).toMatch(/Singapore/);
    expect(validatePhone('12abc34', '')).toMatch(/invalid characters/);
    expect(validatePhone('+1 202 555 0123', 'US')).toBe('');
    expect(countryFromPhone('+44 20 7183 8750')).toBe('GB');
    expect(countryFromPhone('+1 202 555 0123')).toBe('US');
  });

  it('scores password strength and enforces complexity', () => {
    expect(passwordStrength('').score).toBe(0);
    expect(passwordStrength('Password1!').label).toBe('Strong');
    expect(validatePasswordValue('short')).toMatch(/at least 8/);
    expect(validatePasswordValue('alllowercase')).toMatch(/uppercase/);
    expect(validatePasswordValue('NoNumbers!')).toMatch(/number/);
    expect(validatePasswordValue('Password1', { requireSpecial: true })).toMatch(/special character/);
    expect(validatePasswordValue('Password1!')).toBe('');
  });

  it('validates numeric rules without silent coercion', () => {
    expect(validateNumber('')).toMatch(/required/);
    expect(validateNumber('abc')).toMatch(/must be a number/);
    expect(validateNumber('-2', { min: 0 })).toMatch(/at least 0/);
    expect(validateNumber('3.5', { integer: true })).toMatch(/whole number/);
    expect(validateNumber('120', { min: 1, max: 100 })).toMatch(/100 or less/);
    expect(validateNumber('25', { min: 1, max: 100, integer: true })).toBe('');
  });

  it('validates dates and ranges', () => {
    expect(validateDate('')).toMatch(/required/);
    expect(validateDate('not-a-date')).toMatch(/valid date/);
    expect(validateDate('2020-01-01', { future: true })).toMatch(/future/);
    expect(validateDateRange('2026-06-10', '2026-06-09').end).toMatch(/must be after/);
    expect(validateDateRange('2026-06-09', '2026-06-10')).toEqual({});
  });

  it('validates text length and whitespace', () => {
    expect(validateText('   ', { label: 'Name', required: true })).toMatch(/required/);
    expect(validateText('ab', { label: 'Name', min: 3 })).toMatch(/at least 3/);
    expect(validateText('x'.repeat(81), { label: 'Name', max: 80 })).toMatch(/80 characters/);
    expect(validateText('  Ada  ', { label: 'Name', max: 80 })).toBe('');
  });

  it('validates files by type, size and duplication', () => {
    const png = new File(['image'], 'poster.png', { type: 'image/png', size: 5 });
    const huge = new File(['x'.repeat(6000000)], 'huge.png', { type: 'image/png' });
    const script = new File(['alert(1)'], 'bad.exe', { type: 'application/octet-stream' });

    expect(validateFiles([])).toMatch(/Choose a file/);
    expect(validateFiles([png], { accept: ['.png'], maxSize: 1000 })).toBe('');
    expect(validateFiles([huge], { accept: ['.png'], maxSize: 1000 })).toMatch(/larger than/);
    expect(validateFiles([script], { accept: ['.png'] })).toMatch(/not an allowed file type/);
    expect(validateFiles([png], { accept: ['.png'], existing: [{ name: 'poster.png', size: 5 }] })).toMatch(/already been selected/);
    expect(validateFiles([png, png], { accept: ['.png'], maxFiles: 1 })).toMatch(/at most 1 file/);
  });

  it('detects image content rather than trusting the declared type', async () => {
    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const realPng = new File([pngHeader], 'photo.png', { type: 'image/png' });
    const fakePng = new File(['not an image'], 'photo.png', { type: 'image/png' });
    const mismatched = new File([pngHeader], 'photo.jpg', { type: 'image/png' });

    expect(detectImageExtension(pngHeader)).toBe('png');
    expect(await validateImageContent(realPng, ['image/png'])).toBe('');
    expect(await validateImageContent(fakePng, ['image/png'])).toMatch(/not a valid image/);
    expect(await validateImageContent(mismatched, ['image/png'])).toMatch(/does not match/);
  });
});

describe('application-level validators', () => {
  it('validates login and registration forms', () => {
    expect(validateLogin({ email: 'ada@example.com', password: 'Password1!' })).toEqual({});
    expect(validateLogin({ email: 'bad', password: '' })).toMatchObject({ email: expect.any(String), password: 'Password is required.' });
    expect(validateRegister({
      name: 'Ada Lovelace', email: 'ada@example.com', password: 'Password1!', confirm: 'Password1!',
    })).toEqual({});
    expect(validateRegister({
      name: ' ', email: 'bad', password: 'weak', confirm: 'different',
    })).toMatchObject({ name: expect.any(String), email: expect.any(String), password: expect.any(String), confirm: 'Passwords do not match.' });
  });

  it('validates password changes and profile details', () => {
    expect(validatePassword({
      currentPassword: 'OldPassword1', newPassword: 'NewPassword1', confirmPassword: 'NewPassword1',
    })).toEqual({});
    expect(validatePassword({
      currentPassword: '', newPassword: 'short', confirmPassword: 'other',
    })).toMatchObject({ currentPassword: expect.any(String), newPassword: expect.any(String), confirmPassword: 'Passwords do not match.' });
    expect(validateProfile({ name: 'Ada Lovelace', mobile: '+1 202 555 0123', country: 'US' })).toEqual({});
    expect(validateProfile({ name: 'Ada', mobile: '12345', country: 'US' }).mobile).toMatch(/United States/);
  });

  it('validates event dates, capacity, and conditional amount', () => {
    const event = {
      title: 'Community Meetup', description: 'A friendly community meetup.', eventType: 'Meetup',
      eventDate: '2030-06-10T10:00', endAt: '2030-06-10T12:00', registrationDeadline: '2030-06-09T10:00',
      location: 'Central Hall', venueName: 'Main Room', address: '1 Main Street', city: 'Springfield',
      capacity: '25', collectMoney: false, amountPerPerson: '',
    };
    expect(validateEvent(event)).toEqual({});
    expect(validateEvent({ ...event, endAt: '2030-06-10T09:00' }).endAt).toMatch(/after start/);
    expect(validateEvent({ ...event, registrationDeadline: '2030-06-10T11:00' }).registrationDeadline).toMatch(/before event start/);
    expect(validateEvent({ ...event, capacity: '0' }).capacity).toMatch(/at least 1/);
    expect(validateEvent({ ...event, collectMoney: true, amountPerPerson: '-1' }).amountPerPerson).toMatch(/negative/);
  });

  it('validates registrations, feedback, filters, and server error mapping', () => {
    expect(validateRegistration({
      firstName: 'Grace', lastName: 'Hopper', email: 'grace@example.com', mobile: '9876543210', country: 'IN',
    })).toEqual({});
    expect(validateRegistration({
      firstName: '', lastName: '', email: 'bad', mobile: '12345', country: 'US', specialRequirements: 'x'.repeat(2001),
    })).toMatchObject({
      firstName: expect.any(String), lastName: expect.any(String), email: expect.any(String),
      mobile: expect.any(String), specialRequirements: expect.any(String),
    });
    expect(validateFeedback({ rating: '5', content: 'Great event.' })).toEqual({});
    expect(validateFeedback({ rating: '6', content: ' ' })).toMatchObject({ rating: expect.any(String), content: expect.any(String) });
    expect(validateFilters({ q: 'meetup' })).toEqual({});
    expect(validateFilters({ q: 'x'.repeat(101) }).q).toMatch(/100 characters/);
    expect(serverErrors({ fields: { email: 'Taken.' } })).toEqual({ email: 'Taken.' });
    expect(mergeErrors({ name: 'Required.' }, { email: 'Invalid.' })).toEqual({ name: 'Required.', email: 'Invalid.' });
    expect(hasError({ name: 'Required.' })).toBe(true);
    expect(hasError({})).toBe(false);
  });
});
