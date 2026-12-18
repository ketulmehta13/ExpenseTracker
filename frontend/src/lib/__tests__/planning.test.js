import { describe, expect, it } from 'vitest';
import { BUDGET_TONE, budgetStatus, describeFrequency, goalPlan, nextOccurrence } from '../planning';

describe('budgetStatus', () => {
    it('is ok under 75% of the limit', () => {
        expect(budgetStatus(740, 1000)).toEqual({ pct: 74, tone: 'ok', left: 260 });
    });

    it('is near from 75% up to and including 100%', () => {
        expect(budgetStatus(750, 1000).tone).toBe('near');
        expect(budgetStatus(1000, 1000).tone).toBe('near');
    });

    it('is over above 100%, with a negative amount left', () => {
        expect(budgetStatus(1200, 1000)).toEqual({ pct: 120, tone: 'over', left: -200 });
    });

    it('treats a zero limit as 0% rather than dividing by zero', () => {
        expect(budgetStatus(50, 0)).toEqual({ pct: 0, tone: 'ok', left: -50 });
    });

    it('has a tone style for every status', () => {
        for (const tone of ['ok', 'near', 'over']) {
            expect(BUDGET_TONE[tone].bar).toBe(`bg-budget-${tone}`);
            expect(BUDGET_TONE[tone].label).toBeTruthy();
        }
    });
});

describe('nextOccurrence', () => {
    it('moves weekly rules on by seven days', () => {
        expect(nextOccurrence('2026-12-28', 'weekly')).toBe('2027-01-04');
    });

    it('clamps the anchor day to the length of the month', () => {
        expect(nextOccurrence('2026-01-31', 'monthly', 31)).toBe('2026-02-28');
        expect(nextOccurrence('2028-01-31', 'monthly', 31)).toBe('2028-02-29');
    });

    it('returns to the anchor day once the month is long enough', () => {
        expect(nextOccurrence('2026-02-28', 'monthly', 31)).toBe('2026-03-31');
        expect(nextOccurrence('2026-04-30', 'monthly', 30)).toBe('2026-05-30');
    });

    it('rolls over the year', () => {
        expect(nextOccurrence('2026-12-05', 'monthly', 5)).toBe('2027-01-05');
    });
});

describe('describeFrequency', () => {
    it('names the weekday of weekly rules', () => {
        expect(describeFrequency({ frequency: 'weekly', next_date: '2026-12-21' })).toBe('Every week on Monday');
    });

    it('uses ordinals for monthly rules and notes short months', () => {
        expect(describeFrequency({ frequency: 'monthly', anchor_day: 1 })).toBe('Every month on the 1st');
        expect(describeFrequency({ frequency: 'monthly', anchor_day: 12 })).toBe('Every month on the 12th');
        expect(describeFrequency({ frequency: 'monthly', anchor_day: 23 })).toBe('Every month on the 23rd');
        expect(describeFrequency({ frequency: 'monthly', anchor_day: 31 })).toBe('Every month on the 31st (or the last day)');
    });
});

describe('goalPlan', () => {
    const today = new Date('2026-01-01T00:00:00');

    it('spreads the remaining amount over the months to the deadline', () => {
        const plan = goalPlan({ target_amount: '12000', saved_amount: '0', deadline: '2026-12-31' }, today);
        expect(plan).toMatchObject({ remaining: 12000, overdue: false, reached: false });
        expect(plan.perMonth).toBeGreaterThanOrEqual(1000);
        expect(plan.perMonth).toBeLessThanOrEqual(1010);
    });

    it('asks for at least the full amount in the final month', () => {
        expect(goalPlan({ target_amount: 500, saved_amount: 100, deadline: '2026-01-10' }, today).perMonth).toBe(400);
    });

    it('marks a past deadline as overdue', () => {
        expect(goalPlan({ target_amount: 500, saved_amount: 100, deadline: '2025-12-01' }, today))
            .toEqual({ remaining: 400, perMonth: 400, overdue: true, reached: false });
    });

    it('is reached once saved meets the target, even past the deadline', () => {
        expect(goalPlan({ target_amount: 500, saved_amount: 600, deadline: '2025-12-01' }, today))
            .toEqual({ remaining: 0, perMonth: null, overdue: false, reached: true });
    });

    it('has no monthly amount without a deadline', () => {
        expect(goalPlan({ target_amount: 500, saved_amount: 0 }, today).perMonth).toBeNull();
    });
});
