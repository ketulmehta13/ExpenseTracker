import React, { useState, useEffect } from 'react';
import {
    ResponsiveContainer, BarChart, Bar, CartesianGrid, XAxis, YAxis,
    Tooltip as RTooltip, PieChart, Pie, Cell, Legend
} from 'recharts';
import { addDays, startOfWeek, subWeeks } from 'date-fns';
import { getTransactions } from '../services/api';
import { usePlan } from '../context/PlanContext';
import { formatCurrency, formatDate } from '../lib/formatters';
import { toISODate } from '../lib/dates';
import { SkeletonChart } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import CategoryIcon from '../components/CategoryIcon';
import { chartCategoryColors } from '../lib/categories';
import { cssVar, useTheme } from '../lib/theme';
import { BarChart3, PiggyBank, TrendingDown, TrendingUp } from 'lucide-react';

// "₹1.3L" for the donut's centre, where a full amount doesn't fit
const compactINR = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 });
const formatCompact = (v) => compactINR.format(v);

const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    return (
        <div className="rounded-xl bg-card border border-border shadow-floating px-3 py-2.5 text-xs">
            <p className="font-semibold text-foreground mb-1">{label}</p>
            {payload.map((p) => (
                <div key={p.dataKey} className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: p.stroke || p.fill }} />
                    <span className="text-muted-foreground">{p.dataKey}:</span>
                    <span className="amount font-semibold text-foreground">{formatCurrency(p.value)}</span>
                </div>
            ))}
        </div>
    );
};

const Analytics = () => {
    useTheme(); // redraw the charts in the new colours when the theme changes
    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const { historyMonths } = usePlan();

    useEffect(() => {
        // Same history window as the Transactions page: the last 3 months on Free, everything on Pro
        getTransactions('', historyMonths)
            .then(setTransactions)
            .catch(console.error)
            .finally(() => setLoading(false));
    }, [historyMonths]);

    if (loading) {
        return (
            <div className="space-y-5 page-enter">
                <div>
                    <div className="h-8 w-36 rounded-lg bg-muted/60 animate-pulse mb-1" />
                    <div className="h-4 w-52 rounded-lg bg-muted/40 animate-pulse" />
                </div>
                <SkeletonChart height={320} />
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <SkeletonChart height={280} />
                    <SkeletonChart height={280} />
                </div>
            </div>
        );
    }

    /* ── Weekly bars: the last 12 weeks (Monday to Sunday), zero-filled. Daily points were
       mostly zero with a spike on payday; weeks show the actual rhythm of spending ── */
    const WEEKS = 12;
    const thisMonday = startOfWeek(new Date(), { weekStartsOn: 1 });
    const weeklyData = Array.from({ length: WEEKS }, (_, i) => {
        const start = subWeeks(thisMonday, WEEKS - 1 - i);
        return {
            key: toISODate(start),
            end: toISODate(addDays(start, 6)),
            date: start.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
            Income: 0,
            Expense: 0,
        };
    });
    transactions.forEach((t) => {
        const day = String(t.date).slice(0, 10);
        const bucket = weeklyData.find((w) => day >= w.key && day <= w.end);
        if (!bucket) return;
        if (t.type === 'INCOME') bucket.Income += parseFloat(t.amount);
        else bucket.Expense += parseFloat(t.amount);
    });
    const hasRecentActivity = weeklyData.some((d) => d.Income > 0 || d.Expense > 0);
    const avgWeeklySpend = weeklyData.reduce((s, w) => s + w.Expense, 0) / WEEKS;

    /* ── Category donut ── */
    const categoryMap = {};
    transactions.filter((t) => t.type === 'EXPENSE').forEach((t) => {
        const cat = t.category_name || 'Uncategorized';
        categoryMap[cat] = (categoryMap[cat] || 0) + parseFloat(t.amount);
    });
    const pieRows = Object.entries(categoryMap)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value);
    const pieTotal = pieRows.reduce((s, r) => s + r.value, 0);
    const pieColors = chartCategoryColors(pieRows.map((r) => r.name));
    const pieData = pieRows.map((r, i) => ({ ...r, color: pieColors[i], share: pieTotal ? (r.value / pieTotal) * 100 : 0 }));

    /* ── Summary stats ── */
    const totalIncome = transactions
        .filter((t) => t.type === 'INCOME')
        .reduce((s, t) => s + parseFloat(t.amount), 0);
    const totalExpense = transactions
        .filter((t) => t.type === 'EXPENSE')
        .reduce((s, t) => s + parseFloat(t.amount), 0);
    const countOf = (type) => transactions.filter((t) => t.type === type).length;
    const savingsRate = totalIncome > 0 ? ((totalIncome - totalExpense) / totalIncome) * 100 : 0;

    /* ── Top expenses ── */
    const topExpenses = transactions
        .filter((t) => t.type === 'EXPENSE')
        .sort((a, b) => parseFloat(b.amount) - parseFloat(a.amount))
        .slice(0, 6);

    if (transactions.length === 0) {
        return (
            <div className="page-enter">
                <h1 className="font-display text-3xl font-bold text-foreground mb-1">Reports</h1>
                <p className="text-sm text-muted-foreground mb-8">Deep dive into your expense trends and habits.</p>
                <EmptyState
                    icon={<BarChart3 size={32} />}
                    title="No data to report yet"
                    description="Add some transactions to start seeing your spending trends and analytics."
                />
            </div>
        );
    }

    return (
        <div className="space-y-5 page-enter">
            <div>
                <h1 className="font-display text-3xl font-bold text-foreground">Reports</h1>
                <p className="mt-0.5 text-sm text-muted-foreground">
                    Deep dive into your expense trends and habits.
                    {historyMonths ? ` Covers the last ${historyMonths} months on the Free plan.` : ''}
                </p>
            </div>

            {/* Summary tiles: label, then value (the E2E totals check reads them in that order) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                {[
                    { label: 'Total Income', value: formatCurrency(totalIncome), color: 'text-income', icon: TrendingUp, accent: 'bg-income/15 text-income', note: `${countOf('INCOME')} entries` },
                    { label: 'Total Expenses', value: formatCurrency(totalExpense), color: 'text-expense', icon: TrendingDown, accent: 'bg-expense/15 text-expense', note: `${countOf('EXPENSE')} entries` },
                    {
                        label: 'Net Savings',
                        value: `${totalIncome < totalExpense ? '−' : ''}${formatCurrency(Math.abs(totalIncome - totalExpense))}`,
                        color: totalIncome >= totalExpense ? 'text-income' : 'text-expense',
                        icon: PiggyBank,
                        accent: totalIncome >= totalExpense ? 'bg-income/15 text-income' : 'bg-expense/15 text-expense',
                        note: totalIncome > 0 ? `${savingsRate.toFixed(0)}% of income saved` : 'No income recorded',
                        wide: true,
                    },
                ].map((s) => (
                    <div key={s.label} className={`rounded-2xl border border-border bg-card shadow-card p-4 sm:p-5 ${s.wide ? 'col-span-2 sm:col-span-1' : ''}`}>
                        <div className="flex items-start justify-between gap-2 mb-2">
                            <p className="text-xs sm:text-sm font-medium text-muted-foreground">{s.label}</p>
                            <span className={`flex h-7 w-7 lg:h-8 lg:w-8 flex-shrink-0 items-center justify-center rounded-lg ${s.accent}`}>
                                <s.icon size={15} />
                            </span>
                        </div>
                        <p className={`text-lg sm:text-2xl font-bold amount truncate ${s.color}`}>{s.value}</p>
                        <p className="mt-1 text-[11px] sm:text-xs text-muted-foreground">{s.note}</p>
                    </div>
                ))}
            </div>

            {/* Weekly bar chart */}
            <div className="rounded-2xl border border-border bg-card shadow-card p-4 sm:p-5">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                    <div>
                        <h3 className="font-semibold text-foreground mb-0.5">Spending Over Time</h3>
                        <p className="text-xs text-muted-foreground">Weekly income vs expense (last 12 weeks)</p>
                    </div>
                    {hasRecentActivity && (
                        <div className="rounded-xl bg-muted/60 px-3 py-1.5 text-right">
                            <p className="text-[11px] text-muted-foreground">Avg. weekly spend</p>
                            <p className="amount text-sm font-bold text-foreground tabular-nums">{formatCurrency(avgWeeklySpend)}</p>
                        </div>
                    )}
                </div>
                {hasRecentActivity ? (
                    <div className="h-[240px] sm:h-[300px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={weeklyData} margin={{ top: 5, right: 4, left: -20, bottom: 0 }} barGap={2}>
                                <CartesianGrid vertical={false} stroke={cssVar('--border')} strokeDasharray="3 3" />
                                <XAxis dataKey="date" interval="preserveStartEnd" minTickGap={18} fontSize={11} tickLine={false} axisLine={false} tick={{ fill: cssVar('--muted-foreground') }} />
                                <YAxis fontSize={11} tickLine={false} axisLine={false} tick={{ fill: cssVar('--muted-foreground') }} tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v} />
                                <RTooltip content={<CustomTooltip />} cursor={{ fill: cssVar('--muted') }} />
                                <Legend formatter={(v) => <span style={{ color: 'var(--muted-foreground)', fontSize: 11 }}>{v}</span>} />
                                <Bar dataKey="Income" fill={cssVar('--income')} radius={[4, 4, 0, 0]} maxBarSize={18} />
                                <Bar dataKey="Expense" fill={cssVar('--expense')} radius={[4, 4, 0, 0]} maxBarSize={18} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                ) : (
                    <EmptyState title="Nothing in the last 12 weeks" description="Transactions from the last 12 weeks show up here." />
                )}
            </div>

            {/* Category donut + Top expenses */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Category breakdown */}
                <div className="rounded-2xl border border-border bg-card shadow-card p-4 sm:p-5">
                    <h3 className="font-semibold text-foreground mb-0.5">By Category</h3>
                    <p className="text-xs text-muted-foreground mb-4">Where your money went</p>
                    {pieData.length > 0 ? (
                        <div className="flex flex-col sm:flex-row items-center gap-5">
                            <div className="relative h-[180px] w-[180px] flex-shrink-0">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie data={pieData} cx="50%" cy="50%" innerRadius={58} outerRadius={84} paddingAngle={2} dataKey="value" stroke="none">
                                            {pieData.map((d) => <Cell key={d.name} fill={d.color} />)}
                                        </Pie>
                                        <RTooltip
                                            formatter={(v, n) => [formatCurrency(v), n]}
                                            contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 12 }}
                                        />
                                    </PieChart>
                                </ResponsiveContainer>
                                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                                    <span className="text-[11px] text-muted-foreground">Spent</span>
                                    <span className="text-sm font-bold text-foreground tabular-nums">{formatCompact(pieTotal)}</span>
                                </div>
                            </div>
                            <div className="w-full min-w-0 flex-1 space-y-3">
                                {pieData.slice(0, 6).map((d) => (
                                    <div key={d.name} className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="h-2.5 w-2.5 rounded-full flex-shrink-0" style={{ background: d.color }} />
                                            <span className="text-sm text-muted-foreground truncate">{d.name}</span>
                                            <span className="amount ml-auto text-sm font-semibold text-foreground flex-shrink-0 tabular-nums">{formatCurrency(d.value)}</span>
                                        </div>
                                        <div className="mt-1.5 ml-[18px] flex items-center gap-2">
                                            <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
                                                <div className="h-full rounded-full" style={{ width: `${d.share}%`, background: d.color }} />
                                            </div>
                                            <span className="w-9 text-right text-[11px] font-medium text-muted-foreground">{d.share.toFixed(0)}%</span>
                                        </div>
                                    </div>
                                ))}
                                {pieData.length > 6 && (
                                    <p className="text-xs text-muted-foreground">+ {pieData.length - 6} more categories</p>
                                )}
                            </div>
                        </div>
                    ) : (
                        <EmptyState title="No expense categories" description="Assign categories to your expenses to see this chart." />
                    )}
                </div>

                {/* Top expenses */}
                <div className="rounded-2xl border border-border bg-card shadow-card p-4 sm:p-5">
                    <h3 className="font-semibold text-foreground mb-0.5">Top Expenses</h3>
                    <p className="text-xs text-muted-foreground mb-3">Highest single transactions</p>
                    {topExpenses.length > 0 ? (
                        <div className="divide-y divide-border/60">
                            {topExpenses.map((t, i) => (
                                <div key={t.id} className="flex items-center gap-3 px-1 py-2.5">
                                    <span className="w-4 flex-shrink-0 text-center text-xs font-bold text-muted-foreground tabular-nums">{i + 1}</span>
                                    <CategoryIcon name={t.category_name || ''} className="h-9 w-9 rounded-xl" size={16} />
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-medium text-foreground truncate">{t.title}</p>
                                        <p className="text-xs text-muted-foreground truncate">
                                            {formatDate(t.date, 'short')}
                                            {t.category_name && ` · ${t.category_name}`}
                                        </p>
                                    </div>
                                    <span className="text-sm font-bold text-expense flex-shrink-0 tabular-nums">
                                        −{formatCurrency(t.amount)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <EmptyState title="No expenses" description="Record some expenses to see top transactions." />
                    )}
                </div>
            </div>
        </div>
    );
};

export default Analytics;
