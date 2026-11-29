import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { SearchFilter } from '../common/ui';

export const NOTIFICATION_CATEGORIES = [
  'EVENT_UPDATES', 'REGISTRATIONS', 'CANCELLATIONS',
  'REMINDERS', 'SUBSCRIPTIONS', 'PAYMENTS', 'SYSTEM',
];

const CATEGORY_LABELS = {
  EVENT_UPDATES: 'Events',
  REGISTRATIONS: 'Registrations',
  CANCELLATIONS: 'Cancellations',
  REMINDERS: 'Reminders',
  SUBSCRIPTIONS: 'Subscriptions',
  PAYMENTS: 'Payments',
  SYSTEM: 'Other / system',
};

export default function NotificationFilters({ filters, onChange, onClear }) {
  const set = (key) => (value) => onChange({ ...filters, [key]: value, page: 1 });
  const invalidRange = Boolean(filters.from && filters.to && new Date(filters.from) > new Date(filters.to));
  const hasFilters = Boolean(filters.q || filters.category !== 'ALL' || filters.sort !== 'newest' || filters.from || filters.to);

  return <div className="notification-filters">
    <div className="notification-filter-row">
      <SearchFilter value={filters.q} onChange={set('q')} placeholder="Search title, description, event or participant…" label="Search"/>
      <label>Category<select value={filters.category} onChange={(event) => set('category')(event.target.value)}>
        <option value="ALL">All categories</option>
        {NOTIFICATION_CATEGORIES.map((category) => <option key={category} value={category}>{CATEGORY_LABELS[category]}</option>)}
      </select></label>
      <label>Sort by<select value={filters.sort} onChange={(event) => set('sort')(event.target.value)}>
        <option value="newest">Newest first</option>
        <option value="oldest">Oldest first</option>
      </select></label>
      <label>From<input
        type="date"
        value={filters.from}
        max={filters.to || undefined}
        aria-invalid={invalidRange}
        onChange={(event) => set('from')(event.target.value)}
      /></label>
      <label>To<input
        type="date"
        value={filters.to}
        min={filters.from || undefined}
        aria-invalid={invalidRange}
        onChange={(event) => set('to')(event.target.value)}
      /></label>
      <button type="button" className="btn btn-outline btn-sm notification-clear" onClick={onClear} disabled={!hasFilters}>
        <SlidersHorizontal size={14}/> Clear Filters
      </button>
    </div>
    {invalidRange && <small className="notification-filter-error" role="alert">The from date must be on or before the to date.</small>}
  </div>;
}
