import { describe, expect, it } from 'vitest';
import { inRange, periodRange } from '../dates';
import { getAuthErrorMessage } from '../authErrors';

describe('periodRange', () => {
    const now = new Date('2026-03-18T10:00:00'); // a Wednesday

    it('starts weeks on Monday', () => {
        expect(periodRange('this_week', now)).toEqual({ from: '2026-03-16', to: '2026-03-22' });
        expect(periodRange('last_week', now)).toEqual({ from: '2026-03-09', to: '2026-03-15' });
    });

    it('covers whole calendar months', () => {
        expect(periodRange('this_month', now)).toEqual({ from: '2026-03-01', to: '2026-03-31' });
        expect(periodRange('last_month', now)).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    });

    it('leaves rolling periods open at the end', () => {
        expect(periodRange('last_30', now)).toEqual({ from: '2026-02-17', to: null });
    });

    it('is unbounded for all time', () => {
        expect(periodRange('all', now)).toEqual({ from: null, to: null });
    });
});

describe('inRange', () => {
    it('compares by day, for dates and timestamps alike', () => {
        const range = { from: '2026-03-01', to: '2026-03-31' };
        expect(inRange('2026-03-31T23:59:00Z', range)).toBe(true);
        expect(inRange('2026-04-01', range)).toBe(false);
        expect(inRange('2026-02-28', { from: '2026-03-01', to: null })).toBe(false);
        expect(inRange('2030-01-01', { from: null, to: null })).toBe(true);
    });
});

describe('getAuthErrorMessage', () => {
    it('turns a wrong password into plain words', () => {
        expect(getAuthErrorMessage(new Error('Invalid login credentials'))).toBe('Incorrect email or password.');
    });

    it('keeps messages that are already clear', () => {
        const msg = 'Password should be at least 8 characters.';
        expect(getAuthErrorMessage(new Error(msg))).toBe(msg);
    });

    it('falls back when there is no message', () => {
        expect(getAuthErrorMessage(null)).toBe('Something went wrong. Please try again.');
        expect(getAuthErrorMessage({}, 'Try again')).toBe('Try again');
    });
});
