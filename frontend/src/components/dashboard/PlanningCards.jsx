import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock, PiggyBank } from 'lucide-react';
import { addDays, differenceInCalendarDays } from 'date-fns';
import { getCategories } from '../../services/api';
import { getBudgets, getRecurringRules } from '../../services/planning';
import { useLoad } from '../../hooks/useLoad';
import { parseDate, periodRange, toISODate } from '../../lib/dates';
import { formatCurrencyWhole } from '../../lib/formatters';
import { BUDGET_TONE, budgetStatus } from '../../lib/planning';
import { Skeleton } from '../ui/Skeleton';

const loadPlanning = async () => {
    const [budgets, rules, categories] = await Promise.all([getBudgets(), getRecurringRules(), getCategories()]);
    return { budgets, rules, names: Object.fromEntries(categories.map((c) => [String(c.id), c.name])) };
};

const dueLabel = (iso, today) => {
    const days = differenceInCalendarDays(parseDate(iso), today);
    if (days <= 0) return 'Today';
    if (days === 1) return 'Tomorrow';
    return parseDate(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};

const CardShell = ({ icon: Icon, title, subtitle, to, linkLabel, children }) => (
    <section className="flex flex-col rounded-2xl border border-border bg-card shadow-card p-5">
        <div className="mb-3 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon size={17} />
                </div>
                <div>
                    <h3 className="font-semibold text-foreground">{title}</h3>
                    <p className="text-xs text-muted-foreground">{subtitle}</p>
                </div>
            </div>
            <Link to={to} className="inline-flex min-h-11 lg:min-h-9 flex-shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-primary hover:bg-muted/60">
                {linkLabel} <ArrowRight size={14} />
            </Link>
        </div>
        {children}
    </section>
);

/**
 * Two dashboard cards: budgets near their limit this month, and bills due in the next 7 days.
 * Hidden until the planning tables exist.
 */
const PlanningCards = ({ transactions }) => {
    const { data, error, loading } = useLoad(loadPlanning);

    const budgetRows = useMemo(() => {
        if (!data) return [];
        const { from, to } = periodRange('this_month');
        const spent = {};
        transactions.forEach((t) => {
            const day = String(t.date).slice(0, 10);
            if (t.type === 'EXPENSE' && day >= from && day <= to && t.category_id != null) {
                spent[String(t.category_id)] = (spent[String(t.category_id)] || 0) + Number(t.amount);
            }
        });
        return data.budgets
            .map((b) => {
                const used = spent[String(b.category_id)] || 0;
                return { id: b.id, name: data.names[String(b.category_id)] || 'Category', spent: used, limit: Number(b.monthly_limit), ...budgetStatus(used, Number(b.monthly_limit)) };
            })
            .sort((a, b) => b.pct - a.pct);
    }, [data, transactions]);

    const bills = useMemo(() => {
        if (!data) return [];
        const today = new Date();
        const from = toISODate(today);
        const to = toISODate(addDays(today, 7));
        return data.rules.filter((r) => r.active && r.type === 'EXPENSE' && r.next_date >= from && r.next_date <= to);
    }, [data]);

    if (error) return null; // not set up yet, or offline: the rest of the dashboard still works
    if (loading) {
        return (
            <div className="grid gap-4 lg:grid-cols-2">
                <Skeleton className="h-40 rounded-2xl" />
                <Skeleton className="h-40 rounded-2xl" />
            </div>
        );
    }

    const watched = budgetRows.filter((b) => b.tone !== 'ok');
    const today = new Date();
    const billsTotal = bills.reduce((s, r) => s + Number(r.amount), 0);

    return (
        <div className="grid gap-4 lg:grid-cols-2">
            <CardShell
                icon={PiggyBank}
                title="Budgets"
                subtitle={budgetRows.length === 0
                    ? 'No category budgets yet'
                    : watched.length === 0
                        ? 'Every category is on track'
                        : `${watched.length} ${watched.length === 1 ? 'category is' : 'categories are'} near their limit`}
                to="/dashboard/budgets"
                linkLabel={budgetRows.length ? 'All budgets' : 'Set one'}
            >
                {budgetRows.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Set a monthly limit for Food, Shopping or any category to see it here.</p>
                ) : (
                    <ul className="space-y-3">
                        {budgetRows.slice(0, 3).map((b) => (
                            <li key={b.id}>
                                <div className="flex items-baseline justify-between gap-2 text-sm">
                                    <span className="truncate text-foreground">{b.name}</span>
                                    <span className={`amount flex-shrink-0 text-xs font-semibold ${BUDGET_TONE[b.tone].text}`}>
                                        {formatCurrencyWhole(b.spent)} / {formatCurrencyWhole(b.limit)}
                                    </span>
                                </div>
                                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-budget-track">
                                    <div className={`h-full rounded-full ${BUDGET_TONE[b.tone].bar}`} style={{ width: `${Math.min(100, b.pct)}%` }} />
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </CardShell>

            <CardShell
                icon={CalendarClock}
                title="Upcoming bills"
                subtitle={bills.length ? `${formatCurrencyWhole(billsTotal)} due in the next 7 days` : 'Nothing due in the next 7 days'}
                to="/dashboard/recurring"
                linkLabel={data.rules.length ? 'Recurring' : 'Add one'}
            >
                {bills.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {data.rules.length ? 'Your recurring bills are further out.' : 'Add rent, subscriptions or EMIs to see them before they are due.'}
                    </p>
                ) : (
                    <ul className="divide-y divide-border/60">
                        {bills.slice(0, 4).map((r) => (
                            <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                                <div className="min-w-0">
                                    <p className="truncate font-medium text-foreground">{r.title}</p>
                                    <p className="text-xs text-muted-foreground">{dueLabel(r.next_date, today)}</p>
                                </div>
                                <span className="amount flex-shrink-0 font-semibold text-expense">−{formatCurrencyWhole(r.amount)}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </CardShell>
        </div>
    );
};

export default PlanningCards;
