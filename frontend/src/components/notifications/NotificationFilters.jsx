import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { SearchFilter } from '../common/ui';

export const NOTIFICATION_CATEGORIES = ['EVENT_UPDATES', 'REGISTRATIONS', 'CANCELLATIONS', 'REMINDERS', 'SUBSCRIPTIONS', 'SYSTEM'];

export default function NotificationFilters({ filters, onChange, onClear }) {
  const set = (key) => (value) => onChange({ ...filters, [key]: value, page: 1 });
  return <div className="notification-filters">
    <div className="notification-filter-row">
      <SearchFilter value={filters.q} onChange={set('q')} placeholder="Search notifications…" label="Search"/>
      <label>Category<select value={filters.category} onChange={(event) => set('category')(event.target.value)}><option value="ALL">All categories</option>{NOTIFICATION_CATEGORIES.map((category) => <option key={category} value={category}>{category.replaceAll('_', ' ')}</option>)}</select></label>
      <label>Sort by<select value={filters.sort} onChange={(event) => set('sort')(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label>
      <label>From<input type="date" value={filters.from} onChange={(event) => set('from')(event.target.value)}/></label>
      <label>To<input type="date" value={filters.to} onChange={(event) => set('to')(event.target.value)}/></label>
      <button className="btn btn-outline btn-sm notification-clear" onClick={onClear}><SlidersHorizontal size={14}/> Clear</button>
    </div>
  </div>;
}
