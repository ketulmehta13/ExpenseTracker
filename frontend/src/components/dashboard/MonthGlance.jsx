import React, { useMemo } from 'react';
import { Lightbulb } from 'lucide-react';
import { getDate, getDaysInMonth, subMonths } from 'date-fns';
import { periodRange, toISODate } from '../../lib/dates';
import { formatCurrencyWhole, formatDate } from '../../lib/formatters';
import CategoryIcon from '../CategoryIcon';

/**
 * This month so far: daily average, the biggest expense, the change against the same days of
 * last month, the top three categories and one plain-language insight.
 */
function summarizeMonth(transactions, monthlyBudget, now = new Date()) {
    const { from, to } = periodRange('this_month', now);
    const dayOfMonth = getDate(now);
    const lastStart = periodRange('last_month', now).from;
    const sameDayLastMonth = toISODate(subMonths(now, 1)); // 31 Mar → 28 Feb

    let spent = 0;
    let lastSoFar = 0;
    let biggest = null;
    const byCategory = {};
    transactions.forEach((t) => {
        if (t.type !== 'EXPENSE') return;
        const day = String(t.date).slice(0, 10);
        const amount = Number(t.amount);
        if (day >= from && day <= to) {
            spent += amount;
            const name = t.category_name || 'Uncategorized';
            byCategory[name] = (byCategory[name] || 0) + amount;
            if (!biggest || amount > Number(biggest.amount)) biggest = t;
        } else if (day >= lastStart && day <= sameDayLastMonth) {
            lastSoFar += amount;
        }
    });

    const top = Object.entries(byCategory)
        .map(([name, value]) => ({ name, value, share: spent ? (value / spent) * 100 : 0 }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 3);
    const dailyAverage = spent / dayOfMonth;
    const change = lastSoFar > 0 ? ((spent - lastSoFar) / lastSoFar) * 100 : null;
    const projected = dailyAverage * getDaysInMonth(now);

    let insight;
    if (!spent) {
        insight = 'No spending recorded this month yet. Add expenses as they happen to see where your money goes.';
    } else if (monthlyBudget > 0 && spent >= monthlyBudget) {
        insight = `You've gone ${formatCurrencyWhole(spent - monthlyBudget)} past your monthly budget. ${top[0].name} is the biggest share.`;
    } else if (monthlyBudget > 0 && projected > monthlyBudget) {
        const daysToLimit = Math.ceil((monthlyBudget - spent) / dailyAverage);
        const when = new Date(now.getFullYear(), now.getMonth(), dayOfMonth + daysToLimit);
        insight = `At this pace you'll reach your ${formatCurrencyWhole(monthlyBudget)} budget around ${formatDate(toISODate(when))}.`;
    } else if (change !== null && Math.abs(change) >= 5) {
        insight = `You've spent ${Math.abs(change).toFixed(0)}% ${change < 0 ? 'less' : 'more'} than by this day last month, mostly on ${top[0].name} (${top[0].share.toFixed(0)}%).`;
    } else {
        insight = `${top[0].name} is your biggest spend this month at ${formatCurrencyWhole(top[0].value)}, ${top[0].share.toFixed(0)}% of the total.`;
    }

    return { spent, dailyAverage, biggest, change, top, insight };
}

const Stat = ({ label, value, sub }) => (
    <div className="min-w-0 rounded-xl bg-muted/50 px-3 py-2.5">
        <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
        <p className="truncate text-base font-bold text-foreground">{value}</p>
        {sub && <p className="truncate text-[11px] text-muted-foreground">{sub}</p>}
    </div>
);

const MonthGlance = ({ transactions, monthlyBudget }) => {
    const m = useMemo(() => summarizeMonth(transactions, Number(monthlyBudget) || 0), [transactions, monthlyBudget]);
    return (
        <section aria-labelledby="glance-title" className="rounded-2xl border border-border bg-card shadow-card p-5">
            <h3 id="glance-title" className="font-semibold text-foreground">This month at a glance</h3>
            <p className="mt-2 flex gap-2 rounded-xl bg-primary/5 px-3 py-2.5 text-sm text-foreground">
                <Lightbulb size={16} className="mt-0.5 flex-shrink-0 text-primary" aria-hidden="true" />
                <span>{m.insight}</span>
            </p>
            {m.spent > 0 && (
                <>
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                        <Stat label="Daily average" value={formatCurrencyWhole(m.dailyAverage)} sub="spent per day" />
                        <Stat
                            label="Biggest expense"
                            value={formatCurrencyWhole(m.biggest.amount)}
                            sub={`${m.biggest.title} · ${formatDate(m.biggest.date, 'short')}`}
                        />
                        <Stat
                            label="vs last month"
                            value={m.change === null ? '—' : `${m.change > 0 ? '+' : m.change < 0 ? '−' : ''}${Math.abs(m.change).toFixed(0)}%`}
                            sub="spending, same days"
                        />
                    </div>
                    <ul className="mt-4 space-y-2.5" aria-label="Top categories this month">
                        {m.top.map((c) => (
                            <li key={c.name} className="flex items-center gap-3">
                                <CategoryIcon name={c.name === 'Uncategorized' ? '' : c.name} className="h-8 w-8 rounded-lg" size={15} />
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-baseline justify-between gap-2 text-sm">
                                        <span className="truncate text-foreground">{c.name}</span>
                                        <span className="amount flex-shrink-0 font-semibold text-foreground">{formatCurrencyWhole(c.value)}</span>
                                    </div>
                                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                                        <div className="h-full rounded-full bg-primary" style={{ width: `${c.share}%` }} />
                                    </div>
                                </div>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </section>
    );
};

export default MonthGlance;
