// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CreateEvent from './CreateEvent';

const { createDetailed, notify } = vi.hoisted(() => ({
  createDetailed: vi.fn(),
  notify: vi.fn(),
}));

vi.mock('../../services/eventService', () => ({
  eventService: { createDetailed: (...args) => createDetailed(...args) },
}));
vi.mock('../../context/ToastContext', () => ({ useToast: () => notify }));

const renderPage = () => render(<MemoryRouter><CreateEvent/></MemoryRouter>);

const localDate = (days) => {
  const date = new Date(Date.now() + days * 86400000);
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

function change(label, value) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function fillValidForm() {
  change(/Event title/, 'API Failure Event');
  change(/Event description/, 'A complete event used to verify API error handling.');
  change(/Event category/, 'WORKSHOP');
  change(/Event capacity/, '30');
  change(/Start date/, localDate(3));
  change(/End date/, localDate(3));
  change(/Registration deadline/, localDate(1));
  change(/Venue name/, 'Test Hall');
  change(/Complete address/, '1 Test Street');
  change(/City/, 'Pune');
  change(/State/, 'MH');
  change(/Postal code/, '411001');
  fireEvent.click(screen.getByLabelText(/Accept terms and conditions/));
}

describe('Create Event page', () => {
  beforeEach(() => {
    createDetailed.mockReset();
    notify.mockReset();
  });

  afterEach(cleanup);

  it('blocks an empty submit and shows field-level errors', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Publish event/i }));
    expect(screen.getByText('Event title is required.')).toBeTruthy();
    expect(screen.getByText('Capacity must be a positive whole number.')).toBeTruthy();
    expect(screen.getByText('You must accept the terms and conditions.')).toBeTruthy();
    expect(createDetailed).not.toHaveBeenCalled();
  });

  it('shows only venue- and ticket-specific fields for the selected options', () => {
    renderPage();

    change(/Venue type/, 'ONLINE');
    expect(screen.queryByLabelText(/Venue name/)).toBeNull();
    expect(screen.getByLabelText(/Meeting URL/)).toBeTruthy();

    change(/Venue type/, 'HYBRID');
    expect(screen.getByLabelText(/Venue name/)).toBeTruthy();
    expect(screen.getByLabelText(/Meeting URL/)).toBeTruthy();

    change(/Ticket type/, 'PAID');
    expect(screen.getByLabelText(/Ticket price/)).toBeTruthy();
    change(/Ticket type/, 'FREE');
    expect(screen.queryByLabelText(/Ticket price/)).toBeNull();
  });

  it('asks before discarding unsaved changes', () => {
    renderPage();
    change(/Event title/, 'Unsaved event');
    fireEvent.click(screen.getByRole('button', { name: /Back to events/i }));
    expect(screen.getByText('Leave without saving?')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Discard and leave/i })).toBeTruthy();
  });

  it('surfaces API failures without clearing the form', async () => {
    createDetailed.mockRejectedValueOnce(new Error('Network Error'));
    renderPage();
    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /Publish event/i }));

    expect(await screen.findByText(/Network Error/)).toBeTruthy();
    expect(screen.getByLabelText(/Event title/).value).toBe('API Failure Event');
    expect(notify).not.toHaveBeenCalled();
  });
});
