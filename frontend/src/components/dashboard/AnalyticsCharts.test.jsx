// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AnalyticsPanels } from './AnalyticsCharts';

describe('dashboard analytics charts', () => {
  it('describes real values for assistive technology', () => {
    render(<AnalyticsPanels analytics={{
      monthlyRegistrations: [
        { key: '2026-10', label: 'Oct', count: 2 },
        { key: '2026-11', label: 'Nov', count: 5 },
      ],
      statusBreakdown: { UPCOMING: 3, RUNNING: 1, ENDED: 0, CANCELLED: 0 },
      topEvents: [{ id: 'e1', title: 'Founders meetup', registered: 5, capacity: 20 }],
    }}/>);
    expect(screen.getByRole('img', { name: /Oct 2 registrations, Nov 5 registrations/ })).toBeTruthy();
    expect(screen.getByRole('img', { name: /Upcoming 3, Running 1/ })).toBeTruthy();
    expect(screen.getByText('Founders meetup')).toBeTruthy();
    expect(screen.getByText('25% full')).toBeTruthy();
  });

  it('renders an empty state instead of invented analytics', () => {
    render(<AnalyticsPanels analytics={{ monthlyRegistrations: [], statusBreakdown: {}, topEvents: [] }}/>);
    expect(screen.getByText('No analytics yet.')).toBeTruthy();
  });
});
