// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import EventImage from './EventImage';
import { api } from '../../services/api';

const apiOrigin = new URL(api.defaults.baseURL || '/api', window.location.href).origin;

describe('EventImage', () => {
  afterEach(cleanup);

  it('resolves root-relative API paths against the API origin', () => {
    render(<EventImage src="/uploads/events/example.png" alt="Cover" />);
    expect(screen.getByAltText('Cover').getAttribute('src')).toBe(`${apiOrigin}/uploads/events/example.png`);
  });

  it('keeps absolute asset URLs unchanged', () => {
    const url = `${apiOrigin}/uploads/events/example.png`;
    render(<EventImage src={url} alt="Cover" />);
    expect(screen.getByAltText('Cover').getAttribute('src')).toBe(url);
  });

  it('replaces a failed image with the themed fallback instead of a broken icon', () => {
    render(<EventImage src="/uploads/events/missing.png" alt="Cover" fallbackLabel="Workshop" />);
    fireEvent.error(screen.getByAltText('Cover'));
    expect(screen.queryByAltText('Cover')).toBeNull();
    expect(screen.getByRole('img', { name: 'Workshop cover placeholder' })).toBeTruthy();
  });
});
