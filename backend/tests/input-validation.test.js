'use strict';

const { participantInput } = require('../src/utils/participantInput');
const { likePattern } = require('../src/repositories/eventRepository');

const user = {
  name: 'Ada Lovelace',
  email: 'Ada@Example.com',
  mobile: '15551234567',
};

describe('participant snapshot input', () => {
  it('derives missing names from the user profile', () => {
    expect(participantInput(user, {})).toMatchObject({
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
      mobile: '15551234567',
    });
  });

  it('does not let whitespace-only input erase derived values', () => {
    expect(participantInput(user, { firstName: '   ', lastName: '', mobile: ' ' })).toMatchObject({
      firstName: 'Ada',
      lastName: 'Lovelace',
      mobile: '15551234567',
    });
  });

  it('keeps explicit valid values and trims surrounding spaces', () => {
    expect(participantInput(user, {
      firstName: '  Grace  ',
      lastName: ' Hopper ',
      email: ' GRACE@EXAMPLE.COM ',
      organization: '  Navy  ',
    })).toMatchObject({
      firstName: 'Grace',
      lastName: 'Hopper',
      email: 'grace@example.com',
      organization: 'Navy',
    });
  });

  it('rejects invalid input instead of silently accepting it', () => {
    expect(() => participantInput(user, { mobile: 'abc', specialRequirements: 'x'.repeat(2001) })).toThrow();
  });
});

describe('search pattern escaping', () => {
  it('escapes LIKE wildcards and backslashes', () => {
    expect(likePattern('50%_off\\now')).toBe('%50\\%\\_off\\\\now%');
  });

  it('leaves ordinary text unchanged apart from the wrappers', () => {
    expect(likePattern('Summer Gala')).toBe('%Summer Gala%');
  });
});
