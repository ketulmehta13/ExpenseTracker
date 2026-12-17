import { addDays, addMonths, differenceInCalendarDays, getDaysInMonth, setDate, startOfMonth } from 'date-fns';
import { parseDate, toISODate } from './dates';

/**
 * Where a category stands against its monthly budget:
 * ok under 70%, near from 70% to 100%, over above 100%.
 */
export const budgetStatus = (spent, limit) => {
    const pct = limit > 0 ? (spent / limit) * 100 : 0;
    const tone = pct > 100 ? 'over' : pct >= 70 ? 'near' : 'ok';
    return { pct, tone, left: limit - spent };
};

export const BUDGET_TONE = {
    ok: { bar: 'bg-income', text: 'text-income', label: 'On track' },
    near: { bar: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400', label: 'Near the limit' },
    over: { bar: 'bg-expense', text: 'text-expense', label: 'Over budget' },
};

/**
 * The date after `iso` for a recurring rule: a week later, or the anchor day of the next
 * month, clamped to the month's length (31 → 28 Feb → 31 Mar). Mirrors recurring_next_date().
 */
export const nextOccurrence = (iso, frequency, anchorDay) => {
    const date = parseDate(iso);
    if (frequency === 'weekly') return toISODate(addDays(date, 7));
    const month = startOfMonth(addMonths(date, 1));
    return toISODate(setDate(month, Math.min(anchorDay, getDaysInMonth(month))));
};

const ordinal = (n) => {
    const rest = n % 100;
    if (rest >= 11 && rest <= 13) return `${n}th`;
    return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
};

/** "Every month on the 5th" / "Every week on Monday" */
export const describeFrequency = (rule) => {
    if (rule.frequency === 'weekly') {
        const weekday = parseDate(rule.next_date).toLocaleDateString('en-IN', { weekday: 'long' });
        return `Every week on ${weekday}`;
    }
    return rule.anchor_day >= 29
        ? `Every month on the ${ordinal(rule.anchor_day)} (or the last day)`
        : `Every month on the ${ordinal(rule.anchor_day)}`;
};

/**
 * How much a goal needs each month to reach its target by the deadline.
 * Returns { remaining, perMonth, overdue, reached }; perMonth is null without a deadline.
 */
export const goalPlan = (goal, today = new Date()) => {
    const target = Number(goal.target_amount) || 0;
    const saved = Number(goal.saved_amount) || 0;
    const remaining = Math.max(0, target - saved);
    const reached = remaining === 0;
    if (!goal.deadline || reached) return { remaining, perMonth: null, overdue: false, reached };
    const days = differenceInCalendarDays(parseDate(goal.deadline), today);
    if (days <= 0) return { remaining, perMonth: remaining, overdue: true, reached };
    const months = Math.max(1, days / 30.44);
    return { remaining, perMonth: Math.ceil(remaining / months), overdue: false, reached };
};
