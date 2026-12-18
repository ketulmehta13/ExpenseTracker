import { toast } from 'sonner';
import { getProfile } from './api';
import { getExpenseByCategory } from './planning';
import { periodRange } from '../lib/dates';
import { formatCurrencyWhole } from '../lib/formatters';

/**
 * After an expense is saved: when this month's spending is past the overall monthly budget
 * (Budgets → All spending, or Settings), say so; when it's within 10% of it, say what's left.
 * Never throws: a failed check just shows nothing.
 */
export async function warnIfOverMonthlyBudget(userId) {
    try {
        const profile = await getProfile(userId);
        const limit = Number(profile?.monthly_budget) || 0;
        if (limit <= 0) return;
        const { from, to } = periodRange('this_month');
        const spent = Object.values(await getExpenseByCategory(from, to)).reduce((sum, v) => sum + v, 0);
        if (spent > limit) {
            toast.warning(`You're ${formatCurrencyWhole(spent - limit)} over your monthly budget`, {
                description: `${formatCurrencyWhole(spent)} spent this month against a limit of ${formatCurrencyWhole(limit)}.`,
            });
        } else if (spent >= limit * 0.9) {
            toast.info(`Only ${formatCurrencyWhole(limit - spent)} left in this month's budget`, {
                description: `${formatCurrencyWhole(spent)} of ${formatCurrencyWhole(limit)} spent.`,
            });
        }
    } catch {
        // The expense is saved; the reminder is a nicety
    }
}
