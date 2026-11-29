const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^\+?[\d\s()-]{6,30}$/;

const trimmed = (value) => String(value ?? '').trim();
const hasError = (errors) => Object.keys(errors).length > 0;

function emailError(value, label = 'Email address') {
  return validateEmail(value, { label });
}

function passwordStrengthError(value) {
  return validatePasswordValue(value, { label: 'Password' });
}

export function validateLogin(values) {
  const errors = {};
  const email = emailError(values.email);
  if (email) errors.email = email;
  if (!String(values.password ?? '')) errors.password = 'Password is required.';
  return errors;
}

export function validateRegister(values) {
  const errors = {};
  const name = trimmed(values.name);
  if (!name) errors.name = 'Name is required.';
  else if (name.length < 2) errors.name = 'Name must be at least 2 characters.';
  else if (name.length > 100) errors.name = 'Name must be 100 characters or fewer.';
  const email = emailError(values.email);
  if (email) errors.email = email;
  const password = passwordStrengthError(values.password);
  if (password) errors.password = password;
  if (!String(values.confirm ?? '')) errors.confirm = 'Confirm your password.';
  else if (values.password !== values.confirm) errors.confirm = 'Passwords do not match.';
  return errors;
}

export function validateEvent(values) {
  const errors = {};
  const title = trimmed(values.title);
  if (!title) errors.title = 'Event title is required.';
  else if (title.length < 3) errors.title = 'Title must be at least 3 characters.';
  else if (title.length > 160) errors.title = 'Title must be 160 characters or fewer.';

  const description = trimmed(values.description);
  if (!description) errors.description = 'Description is required.';
  else if (description.length < 10) errors.description = 'Description must be at least 10 characters.';
  else if (description.length > 5000) errors.description = 'Description is too long.';

  const limited = [
    ['eventType', 100, 'Event type'],
    ['location', 250, 'Location'],
    ['venueName', 200, 'Venue name'],
    ['address', 500, 'Address'],
    ['city', 120, 'City'],
  ];
  limited.forEach(([field, max, label]) => {
    if (trimmed(values[field]).length > max) errors[field] = `${label} must be ${max} characters or fewer.`;
  });
  if (fieldRequired(values, 'location', 'Location is required.', errors)) {
    if (trimmed(values.location).length < 2) errors.location = 'Location is required.';
  }

  const start = new Date(values.eventDate);
  const end = new Date(values.endAt);
  const deadline = new Date(values.registrationDeadline);
  if (!values.eventDate || Number.isNaN(start.getTime())) errors.eventDate = 'Enter a valid event start date.';
  else if (start <= new Date()) errors.eventDate = 'Event date must be in the future.';
  if (!values.endAt || Number.isNaN(end.getTime())) errors.endAt = 'Enter a valid event end date.';
  else if (!errors.eventDate && end <= start) errors.endAt = 'End time must be after start time.';
  if (!values.registrationDeadline || Number.isNaN(deadline.getTime())) errors.registrationDeadline = 'Enter a valid registration deadline.';
  else if (!errors.eventDate && deadline >= start) errors.registrationDeadline = 'Registration deadline must be before event start.';

  const capacity = Number(values.capacity);
  if (!String(values.capacity ?? '').trim() || !Number.isInteger(capacity)) errors.capacity = 'Capacity must be a whole number.';
  else if (capacity < 1) errors.capacity = 'Capacity must be at least 1.';
  else if (capacity > 100000) errors.capacity = 'Capacity is too large.';

  if (values.collectMoney) {
    const amount = Number(values.amountPerPerson);
    if (!String(values.amountPerPerson ?? '').trim() || !Number.isFinite(amount)) errors.amountPerPerson = 'Enter the amount per person.';
    else if (amount < 0) errors.amountPerPerson = 'Amount cannot be negative.';
    else if (amount > 1000000) errors.amountPerPerson = 'Amount is too large.';
  }
  return errors;
}

function fieldRequired(values, field, message, errors) {
  if (trimmed(values[field])) return true;
  errors[field] = message;
  return false;
}

export function validateProfile(values) {
  const errors = {};
  const name = trimmed(values.name);
  if (!name) errors.name = 'Name is required.';
  else if (name.length < 2) errors.name = 'Name must be at least 2 characters.';
  else if (name.length > 100) errors.name = 'Name must be 100 characters or fewer.';
  const mobile = trimmed(values.mobile);
  if (mobile) {
    const phoneError = validatePhone(mobile, values.country || '', { label: 'Mobile number', required: false });
    if (phoneError) errors.mobile = phoneError;
  }
  return errors;
}

export function validatePassword(values) {
  const errors = {};
  if (!String(values.currentPassword ?? '')) errors.currentPassword = 'Current password is required.';
  const password = passwordStrengthError(values.newPassword);
  if (password) errors.newPassword = password;
  if (!String(values.confirmPassword ?? '')) errors.confirmPassword = 'Confirm your new password.';
  else if (values.newPassword !== values.confirmPassword) errors.confirmPassword = 'Passwords do not match.';
  return errors;
}

export function validateRegistration(values) {
  const errors = {};
  const firstName = trimmed(values.firstName);
  const lastName = trimmed(values.lastName);
  if (!firstName) errors.firstName = 'First name is required.';
  else if (firstName.length > 80) errors.firstName = 'First name is too long.';
  if (!lastName) errors.lastName = 'Last name is required.';
  else if (lastName.length > 80) errors.lastName = 'Last name is too long.';
  const email = emailError(values.email);
  if (email) errors.email = email;
  const mobile = trimmed(values.mobile);
  if (!mobile) errors.mobile = 'Mobile number is required.';
  else {
    const phoneError = validatePhone(mobile, values.country || '', { label: 'Mobile number' });
    if (phoneError) errors.mobile = phoneError;
  }
  const optionalLimits = [
    ['gender', 40, 'Gender'],
    ['organization', 160, 'Organization'],
    ['designation', 160, 'Designation'],
    ['specialRequirements', 2000, 'Special requirements'],
  ];
  optionalLimits.forEach(([field, max, label]) => {
    if (trimmed(values[field]).length > max) errors[field] = `${label} must be ${max} characters or fewer.`;
  });
  return errors;
}

export function validateFeedback(values) {
  const errors = {};
  const content = trimmed(values.content);
  if (!content) errors.content = 'Tell us about your experience.';
  else if (content.length < 5) errors.content = 'Write at least 5 characters.';
  else if (content.length > 2000) errors.content = 'Feedback must be 2000 characters or fewer.';
  const rating = trimmed(values.rating);
  if (rating && (!/^\d+$/.test(rating) || Number(rating) < 1 || Number(rating) > 5)) {
    errors.rating = 'Choose a rating between 1 and 5.';
  }
  return errors;
}

export function validateFilters(values) {
  const errors = {};
  if (trimmed(values.q).length > 100) errors.q = 'Search text must be 100 characters or fewer.';
  return errors;
}

export function serverErrors(error) {
  return error?.fields && typeof error.fields === 'object' ? error.fields : {};
}

export function mergeErrors(...sources) {
  return Object.assign({}, ...sources);
}

export { hasError };

/* ---------- Reusable validation primitives (Phase 2 foundation) ---------- */

// Dial codes are kept with realistic national-number lengths so validation
// never assumes that every country uses the same format.
export const COUNTRIES = [
  { code: 'AU', name: 'Australia', dial: '+61', min: 9, max: 9 },
  { code: 'BR', name: 'Brazil', dial: '+55', min: 10, max: 11 },
  { code: 'CA', name: 'Canada', dial: '+1', min: 10, max: 10 },
  { code: 'DE', name: 'Germany', dial: '+49', min: 8, max: 11 },
  { code: 'FR', name: 'France', dial: '+33', min: 9, max: 9 },
  { code: 'IN', name: 'India', dial: '+91', min: 10, max: 10 },
  { code: 'JP', name: 'Japan', dial: '+81', min: 9, max: 10 },
  { code: 'NL', name: 'Netherlands', dial: '+31', min: 9, max: 9 },
  { code: 'SG', name: 'Singapore', dial: '+65', min: 8, max: 8 },
  { code: 'ZA', name: 'South Africa', dial: '+27', min: 9, max: 9 },
  { code: 'AE', name: 'United Arab Emirates', dial: '+971', min: 8, max: 9 },
  { code: 'GB', name: 'United Kingdom', dial: '+44', min: 9, max: 10 },
  { code: 'US', name: 'United States', dial: '+1', min: 10, max: 10 },
];

export function normalizeEmail(value) {
  return trimmed(value).toLowerCase();
}

// Pick the most specific dial code present in a stored phone number. When
// multiple countries share a code (for example +1), US is the safe default and
// the user can still change it explicitly in the form.
export function countryFromPhone(value) {
  const digits = String(value ?? '').replace(/[^\d]/g, '');
  if (!digits) return 'US';
  const matches = COUNTRIES
    .filter((country) => digits.startsWith(country.dial.replace(/[^\d]/g, '')))
    .sort((a, b) => b.dial.length - a.dial.length);
  return matches.find((country) => country.code === 'US')?.code || matches[0]?.code || 'US';
}

export function validateEmail(value, { label = 'Email address', required = true } = {}) {
  if (!trimmed(value)) return required ? `${label} is required.` : '';
  if (trimmed(value).length > 254) return `${label} is too long.`;
  const raw = String(value ?? '');
  if (raw !== raw.trim()) return `${label} cannot contain leading or trailing spaces.`;
  return emailPattern.test(trimmed(value)) ? '' : `Enter a valid ${label.toLowerCase()}.`;
}

export function validatePhone(value, countryCode = '', { label = 'Phone number', required = true } = {}) {
  const raw = String(value ?? '');
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return required ? `${label} is required.` : '';
  if (/[^\d\s()+-]/.test(raw)) return `${label} contains invalid characters.`;

  const country = COUNTRIES.find((item) => item.code === countryCode);
  if (country) {
    const dialDigits = country.dial.replace(/[^\d]/g, '');
    const national = digits.startsWith(dialDigits) ? digits.slice(dialDigits.length) : digits;
    if (national.length < country.min || national.length > country.max) {
      return `Enter a valid ${country.name} number (${country.min}–${country.max} digits).`;
    }
    return '';
  }

  if (digits.length < 6 || digits.length > 15) return 'Enter a valid phone number.';
  return '';
}

export function passwordChecks(value = '') {
  const password = String(value ?? '');
  return {
    length: password.length >= 8 && password.length <= 100,
    lowercase: /[a-z]/.test(password),
    uppercase: /[A-Z]/.test(password),
    number: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };
}

export function passwordStrength(value = '') {
  const checks = passwordChecks(value);
  const score = Object.values(checks).filter(Boolean).length;
  if (!String(value ?? '')) return { score: 0, label: '', checks };
  if (score <= 2) return { score, label: 'Weak', checks };
  if (score === 3) return { score, label: 'Fair', checks };
  if (score === 4) return { score, label: 'Good', checks };
  return { score, label: 'Strong', checks };
}

export function validatePasswordValue(value, { label = 'Password', requireSpecial = false, required = true } = {}) {
  const password = String(value ?? '');
  if (!password) return required ? `${label} is required.` : '';
  if (password.length < 8) return `${label} must be at least 8 characters.`;
  if (password.length > 100) return `${label} must be 100 characters or fewer.`;
  const checks = passwordChecks(password);
  if (!checks.lowercase) return 'Include at least one lowercase letter.';
  if (!checks.uppercase) return 'Include at least one uppercase letter.';
  if (!checks.number) return 'Include at least one number.';
  if (requireSpecial && !checks.special) return 'Include at least one special character.';
  return '';
}

export function validateNumber(value, {
  label = 'Value', required = true, min = -Infinity, max = Infinity, integer = false,
} = {}) {
  const raw = String(value ?? '').trim();
  if (!raw) return required ? `${label} is required.` : '';
  if (!/^-?\d+(\.\d+)?$/.test(raw)) return `${label} must be a number.`;
  const number = Number(raw);
  if (!Number.isFinite(number)) return `Enter a valid ${label.toLowerCase()}.`;
  if (integer && !Number.isInteger(number)) return `${label} must be a whole number.`;
  if (number < min) return `${label} must be at least ${min}.`;
  if (number > max) return `${label} must be ${max} or less.`;
  return '';
}

export function parseDate(value) {
  if (!value || typeof value !== 'string') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function validateDate(value, {
  label = 'Date', required = true, future = false, past = false,
} = {}) {
  const raw = trimmed(value);
  if (!raw) return required ? `${label} is required.` : '';
  const date = parseDate(raw);
  if (!date) return `Enter a valid ${label.toLowerCase()}.`;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (future && date < today) return `${label} must be in the future.`;
  if (past && date > today) return `${label} cannot be in the future.`;
  return '';
}

export function validateDateRange(start, end, { startLabel = 'Start date', endLabel = 'End date', required = true } = {}) {
  const errors = {};
  const startError = validateDate(start, { label: startLabel, required });
  const endError = validateDate(end, { label: endLabel, required });
  if (startError) errors.start = startError;
  if (endError) errors.end = endError;
  const startDate = parseDate(start);
  const endDate = parseDate(end);
  if (startDate && endDate && endDate <= startDate) {
    errors.end = `${endLabel} must be after ${startLabel.toLowerCase()}.`;
  }
  return errors;
}

export function validateText(value, {
  label = 'Text', required = false, min = 0, max = Infinity,
} = {}) {
  const text = trimmed(value);
  if (!text) return required ? `${label} is required.` : '';
  if (text.length < min) return `${label} must be at least ${min} characters.`;
  if (text.length > max) return `${label} must be ${max} characters or fewer.`;
  return '';
}

// Used by both the reusable FileUpload component and its tests. Extension,
// MIME type and size are all checked; callers must repeat these on the server.
export function validateFiles(files, {
  accept = [], maxSize = 5 * 1024 * 1024, maxFiles = 1, existing = [],
} = {}) {
  const selected = Array.from(files || []);
  if (!selected.length) return 'Choose a file to upload.';
  const names = new Set(existing.map((file) => `${file.name}:${file.size}`));
  // A file that is already uploaded is reported explicitly, even when it
  // would also exceed the per-field limit.
  for (const file of selected) {
    if (names.has(`${file.name}:${file.size}`)) return `${file.name} has already been selected.`;
  }
  if (selected.length + existing.length > maxFiles) return `Select at most ${maxFiles} file${maxFiles === 1 ? '' : 's'}.`;
  const allowedTypes = accept.map((type) => type.toLowerCase());
  for (const file of selected) {
    const key = `${file.name}:${file.size}`;
    if (names.has(key)) return `${file.name} has already been selected.`;
    names.add(key);
    if (!file.size) return `${file.name} is empty.`;
    if (file.size > maxSize) return `${file.name} is larger than ${Math.round(maxSize / 1024 / 1024)} MB.`;
    const extension = `.${String(file.name).split('.').pop().toLowerCase()}`;
    const extensionRules = allowedTypes.filter((type) => type.startsWith('.'));
    const mimeRules = allowedTypes.filter((type) => !type.startsWith('.'));
    const extensionOk = !extensionRules.length || extensionRules.includes(extension);
    const mimeOk = !mimeRules.length || Boolean(file.type && mimeRules.includes(file.type.toLowerCase()));
    if (!extensionOk || !mimeOk) return `${file.name} is not an allowed file type.`;
  }
  return '';
}

/* ---------- Image content inspection (frontend pre-check) ---------- */
// The server always re-checks uploaded bytes. This client-side check gives
// immediate feedback and prevents obviously mismatched files from being sent.
export function detectImageExtension(header) {
  const bytes = header instanceof Uint8Array ? header : new Uint8Array(header || []);
  const startsWith = (values, offset = 0) => values.every((byte, index) => bytes[offset + index] === byte);
  if (bytes.length >= 8 && startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (bytes.length >= 3 && startsWith([0xff, 0xd8, 0xff])) return 'jpg';
  if (bytes.length >= 12 && startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) return 'webp';
  return null;
}

export async function readFileHeader(file, byteCount = 12) {
  if (!file?.slice) return null;
  try {
    // Blob.arrayBuffer is available in modern browsers and in jsdom; it also
    // avoids a duplicate read when a FileReader is not present.
    if (typeof file.slice(0, byteCount).arrayBuffer === 'function') {
      return new Uint8Array(await file.slice(0, byteCount).arrayBuffer());
    }
  } catch {
    return null;
  }
  if (typeof FileReader === 'undefined') return null;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result || []));
    reader.onerror = () => resolve(null);
    try {
      reader.readAsArrayBuffer(file.slice(0, byteCount));
    } catch {
      resolve(null);
    }
  });
}

const IMAGE_MIME_EXTENSION = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

export async function validateImageContent(file, accept = []) {
  const detected = detectImageExtension(await readFileHeader(file));
  if (!detected) return `${file.name} is not a valid image file.`;
  const allowedExtensions = accept
    .map((type) => (type.startsWith('image/') ? IMAGE_MIME_EXTENSION[type.toLowerCase()] : null))
    .filter(Boolean);
  const nameExtension = String(file.name).split('.').pop()?.toLowerCase();
  const declared = IMAGE_MIME_EXTENSION[String(file.type || '').toLowerCase()];
  const allowed = !allowedExtensions.length || allowedExtensions.includes(detected);
  if (!allowed || (declared && declared !== detected) || (nameExtension && nameExtension !== detected)) {
    return `${file.name} content does not match its file type.`;
  }
  return '';
}
