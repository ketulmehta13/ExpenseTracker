import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatCurrency, formatCurrencyWhole, formatDate, formatPercent } from '../formatters';

const store = new Map();
beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
    });
});
afterEach(() => vi.unstubAllGlobals());

describe('formatCurrency', () => {
    it('formats rupees with Indian digit grouping and paise', () => {
        expect(formatCurrency(1234567.5)).toBe('₹12,34,567.50');
    });

    it('accepts numeric strings, as Supabase returns numeric columns', () => {
        expect(formatCurrency('250')).toBe('₹250.00');
    });

    it('keeps the sign of negative amounts', () => {
        expect(formatCurrency(-99.9)).toBe('-₹99.90');
    });

    it('shows a dash for values that are not numbers', () => {
        expect(formatCurrency('abc')).toBe('—');
        expect(formatCurrency(undefined)).toBe('—');
    });

    it('uses the currency saved in Settings, and an override over that', () => {
        localStorage.setItem('et-currency', 'USD');
        expect(formatCurrency(10)).toBe('$10.00');
        expect(formatCurrency(10, 'INR')).toBe('₹10.00');
    });

    it('rounds to whole units in formatCurrencyWhole', () => {
        expect(formatCurrencyWhole(1999.6)).toBe('₹2,000');
    });
});

describe('formatDate', () => {
    it('formats in the en-IN day-month-year order', () => {
        expect(formatDate('2026-01-31')).toBe('31 Jan 2026');
        expect(formatDate('2026-01-31', 'long')).toBe('31 January 2026');
        expect(formatDate('2026-01-31', 'short')).toBe('31 Jan');
    });

    it('shows a dash for missing or invalid dates', () => {
        expect(formatDate('')).toBe('—');
        expect(formatDate('not a date')).toBe('—');
    });

    it('describes recent dates relatively', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-03-10T12:00:00+05:30'));
        expect(formatDate('2026-03-10', 'relative')).toBe('Today');
        expect(formatDate('2026-03-09', 'relative')).toBe('Yesterday');
        expect(formatDate('2026-03-06', 'relative')).toBe('4 days ago');
        expect(formatDate('2026-02-01', 'relative')).toBe('1 Feb');
        vi.useRealTimers();
    });
});

describe('formatPercent', () => {
    it('adds a plus sign to gains only', () => {
        expect(formatPercent(12.345)).toBe('+12.3%');
        expect(formatPercent(-4)).toBe('-4.0%');
        expect(formatPercent(0)).toBe('0.0%');
        expect(formatPercent('x')).toBe('—');
    });
});
