import { validateProfile } from './validation';

// Eventora uses exactly two role values, ORGANIZER and PARTICIPANT, in the UI
// and in API payloads.
export const ORGANIZER_ROLE = 'ORGANIZER';

export function accountRole(user) {
  return user?.role === ORGANIZER_ROLE ? 'ORGANIZER' : 'PARTICIPANT';
}

export const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'हिन्दी (Hindi)' },
  { value: 'es', label: 'Español' },
  { value: 'fr', label: 'Français' },
  { value: 'de', label: 'Deutsch' },
];

export const TIMEZONES = [
  { value: 'UTC', label: 'UTC' },
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT)' },
  { value: 'Europe/London', label: 'Europe/London' },
  { value: 'America/New_York', label: 'America/New_York' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles' },
  { value: 'Australia/Sydney', label: 'Australia/Sydney' },
];

export const DATE_FORMATS = [
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY' },
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
  { value: 'D MMM YYYY', label: 'D MMM YYYY' },
];

export const EVENT_CATEGORIES = [
  'Conference', 'Workshop', 'Seminar', 'Concert', 'Meetup',
  'Exhibition', 'Sports', 'Fundraiser', 'Other',
];

export const COUNTRY_NAMES = [
  'Australia', 'Brazil', 'Canada', 'France', 'Germany', 'India',
  'Japan', 'Netherlands', 'Singapore', 'South Africa',
  'United Arab Emirates', 'United Kingdom', 'United States',
];

export const VERIFICATION_LABELS = {
  APPROVED: 'Verified',
  PENDING: 'Pending review',
  REJECTED: 'Not verified',
};

export function formatDate(value, dateFormat = 'DD/MM/YYYY', timezone = 'UTC') {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: timezone,
  }).formatToParts(date).reduce((result, part) => ({ ...result, [part.type]: part.value }), {});
  const day = parts.day;
  const month = parts.month;
  const year = parts.year;
  if (dateFormat === 'MM/DD/YYYY') return `${month}/${day}/${year}`;
  if (dateFormat === 'YYYY-MM-DD') return `${year}-${day}-${month}`;
  if (dateFormat === 'D MMM YYYY') return `${Number(day)} ${month} ${year}`;
  return `${day}/${month}/${year}`;
}

export function validateProfileDetails(values, role) {
  const errors = validateProfile(values);
  const maxLength = (field, max, label) => {
    const value = String(values[field] ?? '').trim();
    if (value.length > max) errors[field] = `${label} must be ${max} characters or fewer.`;
  };

  if (role === 'ORGANIZER') {
    maxLength('designation', 120, 'Designation');
    maxLength('location', 160, 'Location');
  } else {
    maxLength('city', 120, 'City');
    maxLength('state', 120, 'State');
    maxLength('countryName', 80, 'Country');
    if (values.dateOfBirth) {
      const date = new Date(`${String(values.dateOfBirth).slice(0, 10)}T00:00:00`);
      if (Number.isNaN(date.getTime()) || date.getTime() > Date.now()) {
        errors.dateOfBirth = 'Enter a valid date of birth in the past.';
      }
    }
  }
  return errors;
}
