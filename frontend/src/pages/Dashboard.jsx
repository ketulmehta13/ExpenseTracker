import React, { useState, useEffect, useCallback } from 'react';
import {
    TrendingUp, TrendingDown, Wallet, Calendar, RefreshCw, ArrowRight
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
    ResponsiveContainer, BarChart, Bar, XAxis, YAxis,
    Tooltip as RTooltip, PieChart, Pie, Cell, Legend
} from 'recharts';
import { getTransactions, getProfile, computeSummary } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, formatDate, getGreeting } from '../lib/formatters';
import { PERIODS, inRange, parseDate, periodRange, todayISODate } from '../lib/dates';
import { SkeletonDashboard } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import TransactionModal from '../components/TransactionModal';
import CategoryIcon from '../components/CategoryIcon';
import { chartCategoryColors } from '../lib/categories';
import { cssVar, useTheme } from '../lib/theme';
import QuickAdd from '../components/QuickAdd';
import SpendingInsights from '../components/SpendingInsights';
import { ML_ENABLED } from '../lib/features';
import MonthGlance from '../components/dashboard/MonthGlance';
import PlanningCards from '../components/dashboard/PlanningCards';
import { LoadError } from '../components/planning/PageStates';
import CountAmount from '../components/dashboard/CountAmount';
import AnimatedList from '../components/reactbits/AnimatedList';

/* ── Date range options ── */
const DATE_RANGES = PERIODS.filter((p) =>
    ['this_week', 'this_month', 'last_month', 'last_30', 'this_year', 'all'].includes(p.id));

/* ── Month-over-month trend helpers ── */
// Percent change, or null without a baseline. Tiny changes round to 0 so cards never show "-0.0%".
const percentChange = (current, previous) => {
    if (!previous) return null;
    const pct = ((current - previous) / Math.abs(previous)) * 100;
    return Math.abs(pct) < 0.05 ? 0 : pct;
};

// Arrow follows the direction of change; the colour says whether that change is good.
const describeTrend = (pct, higherIsBetter) => {
    if (pct === null) return {};
    if (pct === 0) return { trend: 'flat', tone: 'neutral', trendValue: 'No change vs last month' };
    const rising = pct > 0;
    return {
        trend: rising ? 'up' : 'down',
        tone: rising === higherIsBetter ? 'good' : 'bad',
        trendValue: `${rising ? '+' : ''}${pct.toFixed(1)}% vs last month`,
    };
};

const TREND_TONE = { good: 'text-income', bad: 'text-expense', neutral: 'text-muted-foreground' };

/* ── Summary card component ── */
// On phones the cards are compact (two side by side); the long trend text shortens to "−13.3%"
const SummaryCard = ({ label, value, subtext, icon: Icon, accentClass, trend, tone = 'neutral', trendValue, className = '' }) => (
    <div className={`relative rounded-2xl border border-border bg-card p-4 sm:p-5 overflow-hidden group hover:shadow-md transition-shadow ${className}`}>
        <div className="absolute top-0 right-0 w-24 h-24 rounded-full bg-current opacity-[0.04] -translate-y-6 translate-x-6 group-hover:opacity-[0.07] transition-opacity" />
        <div className="flex items-start justify-between mb-2 sm:mb-3">
            <p className="text-xs sm:text-sm font-medium text-muted-foreground">{label}</p>
            <div className={`flex h-7 w-7 lg:h-9 lg:w-9 items-center justify-center rounded-lg sm:rounded-xl ${accentClass}`}>
                <Icon className="h-3.5 w-3.5 sm:h-[18px] sm:w-[18px]" />
            </div>
        </div>
        <p className="text-2xl max-sm:text-lg font-bold text-foreground amount truncate">{value}</p>
        {subtext && <p className="mt-1 text-[11px] sm:text-xs text-muted-foreground truncate">{subtext}</p>}
        {trendValue && (
            <div className={`mt-1.5 sm:mt-2 flex items-center gap-1 text-[11px] sm:text-xs font-semibold ${TREND_TONE[tone]}`}>
                {trend === 'up' ? <TrendingUp size={12} /> : trend === 'down' ? <TrendingDown size={12} /> : null}
                <span className="hidden sm:inline">{trendValue}</span>
                <span className="sm:hidden">{trendValue.replace(' vs last month', '')}</span>
            </div>
        )}
    </div>
);

/* ── Custom Recharts tooltip ── */
const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    return (
        <div className="rounded-xl bg-card border border-border shadow-floating px-3 py-2.5 text-xs">
            <p className="font-semibold text-foreground mb-1">{label}</p>
            {payload.map((p) => (
                <div key={p.dataKey} className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: p.fill || p.color }} />
                    <span className="text-muted-foreground capitalize">{p.dataKey}:</span>
                    <span className="amount font-semibold text-foreground">{formatCurrency(p.value)}</span>
                </div>
            ))}
        </div>
    );
};

/* ─────────────────────────────────────
   Main Dashboard component
───────────────────────────────────── */
const Dashboard = () => {
    const { user } = useAuth();
    const userId = user?.id;
    const navigate = useNavigate();
    const theme = useTheme();
    const [allTransactions, setAllTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const [profile, setProfile] = useState(null);
    const [dateRange, setDateRange] = useState('this_month');
    const [txModal, setTxModal] = useState({ open: false, type: 'EXPENSE', prefill: null });

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [txs, prof] = await Promise.all([
                getTransactions(),
                getProfile(userId),
            ]);
            setAllTransactions(txs);
            setProfile(prof);
            setLoadFailed(false);
        } catch (err) {
            console.error('Dashboard fetch error', err);
            setLoadFailed(true);
        } finally {
            setLoading(false);
        }
    }, [userId]);

    useEffect(() => { fetchData(); }, [fetchData]);

    // Re-fetch when a transaction is added/edited from the sidebar modal
    useEffect(() => {
        const handler = () => fetchData();
        window.addEventListener('transaction-updated', handler);
        return () => window.removeEventListener('transaction-updated', handler);
    }, [fetchData]);

    /* ── Filter transactions by date range ── */
    const filteredTransactions = React.useMemo(() => {
        const range = periodRange(dateRange);
        return allTransactions.filter((t) => inRange(t.date, range));
    }, [allTransactions, dateRange]);

    const summary = React.useMemo(
        () => computeSummary(allTransactions, profile?.monthly_budget),
        [allTransactions, profile]
    );

    /* ── 6-month bar chart data ── */
    const barData = React.useMemo(() => {
        const months = [];
        const now = new Date();
        for (let i = 5; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const label = d.toLocaleDateString('en-IN', { month: 'short' });
            let income = 0, expense = 0;
            allTransactions.forEach((t) => {
                const td = parseDate(t.date);
                if (td.getMonth() === d.getMonth() && td.getFullYear() === d.getFullYear()) {
                    if (t.type === 'INCOME') income += parseFloat(t.amount);
                    else expense += parseFloat(t.amount);
                }
            });
            months.push({ name: label, Income: income, Expense: expense });
        }
        return months;
    }, [allTransactions]);

    /* ── Category donut data ── */
    const pieRows = React.useMemo(() => {
        const map = {};
        filteredTransactions
            .filter((t) => t.type === 'EXPENSE')
            .forEach((t) => {
                const cat = t.category_name || 'Uncategorized';
                map[cat] = (map[cat] || 0) + parseFloat(t.amount);
            });
        const rows = Object.entries(map)
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value);
        const total = rows.reduce((s, r) => s + r.value, 0);
        return rows.map((r) => ({ ...r, share: total ? (r.value / total) * 100 : 0 }));
    }, [filteredTransactions]);
    // Colours are read from the theme on every render, so the donut follows light and dark
    const pieColors = chartCategoryColors(pieRows.map((r) => r.name));
    const pieData = pieRows.map((r, i) => ({ ...r, color: pieColors[i] }));

    /* ── Recent activity (last 8) ── */
    const recentActivity = React.useMemo(
        () => allTransactions.slice(0, 5),
        [allTransactions]
    );

    /* ── Summary values ── */
    const curIncome = filteredTransactions
        .filter((t) => t.type === 'INCOME')
        .reduce((s, t) => s + parseFloat(t.amount), 0);
    const curExpense = filteredTransactions
        .filter((t) => t.type === 'EXPENSE')
        .reduce((s, t) => s + parseFloat(t.amount), 0);
    const netBalance = curIncome - curExpense;

    const prevIncome = summary?.previous_month?.income ?? 0;
    const prevExpense = summary?.previous_month?.expense ?? 0;
    const prevNet = prevIncome - prevExpense;

    // Comparing against last month only makes sense for the "This month" range
    const showTrends = dateRange === 'this_month';
    const incomeTrend = showTrends ? describeTrend(percentChange(curIncome, prevIncome), true) : {};
    const expenseTrend = showTrends ? describeTrend(percentChange(curExpense, prevExpense), false) : {};
    const netTrend = showTrends ? describeTrend(percentChange(netBalance, prevNet), true) : {};

    const rangeLabel = DATE_RANGES.find((r) => r.id === dateRange)?.label;
    const countEntries = (type) => {
        const n = filteredTransactions.filter((t) => t.type === type).length;
        return `${n} ${n === 1 ? 'entry' : 'entries'}`;
    };

    const displayName =
        profile?.first_name ||
        user?.user_metadata?.username ||
        user?.email?.split('@')[0] ||
        'there';

    const today = new Date().toLocaleDateString('en-IN', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
    });

    /**
     * Called when QuickAdd successfully parses a natural language string.
     * Opens TransactionModal pre-filled with the parsed data.
     */
    const handleQuickAddParsed = (parsed) => {
        // Find matching category ID from the parsed category name (best-effort)
        setTxModal({
            open: true,
            type: parsed.type || 'EXPENSE',
            prefill: {
                title: parsed.description || '',
                amount: parsed.amount?.toString() || '',
                date: parsed.date || todayISODate(),
                notes: '',
                // category matching is handled inside TransactionModal via prefill prop
                category_name_hint: parsed.category || '',
            },
        });
    };

    if (loading) return <SkeletonDashboard />;
    if (loadFailed && allTransactions.length === 0) {
        return <LoadError onRetry={fetchData} message="We couldn't load your dashboard. Check your connection and try again." />;
    }

    return (
        <div className="space-y-6 page-enter">
            {/* ── Greeting header ── */}
            <div className="flex items-start justify-between gap-4">
                <div>
                    <h1 className="font-display text-3xl font-bold text-foreground">
                        {getGreeting()}, {displayName}.
                    </h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">{today}</p>
                </div>
            </div>

            {/* ── Quick Add (natural-language entry, read by the ML service) ── */}
            {ML_ENABLED && <QuickAdd onParsed={handleQuickAddParsed} />}

            {/* ── Date range selector ── */}
            <div className="flex items-center gap-2 flex-wrap">
                <Calendar size={15} className="text-muted-foreground" />
                {DATE_RANGES.map((r) => (
                    <button
                        key={r.id}
                        onClick={() => setDateRange(r.id)}
                        className={`min-h-11 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all lg:min-h-0 ${dateRange === r.id
                            ? 'bg-primary text-primary-foreground shadow-sm'
                            : 'bg-muted text-muted-foreground hover:text-foreground'
                            }`}
                    >
                        {r.label}
                    </button>
                ))}
                <button
                    onClick={fetchData}
                    className="ml-auto flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors lg:h-8 lg:w-8"
                    title="Refresh"
                    aria-label="Refresh"
                >
                    <RefreshCw size={15} />
                </button>
            </div>

            {/* ── Summary cards ── */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                <SummaryCard
                    label="Income"
                    value={<CountAmount value={curIncome} />}
                    subtext={`${rangeLabel} · ${countEntries('INCOME')}`}
                    icon={TrendingUp}
                    accentClass="bg-income/15 text-income"
                    {...incomeTrend}
                />
                <SummaryCard
                    label="Expenses"
                    value={<CountAmount value={curExpense} />}
                    subtext={`${rangeLabel} · ${countEntries('EXPENSE')}`}
                    icon={TrendingDown}
                    accentClass="bg-expense/15 text-expense"
                    {...expenseTrend}
                />
                <SummaryCard
                    label="Net balance"
                    value={<CountAmount value={netBalance} negative={netBalance < 0} />}
                    subtext={`${rangeLabel} · ${netBalance >= 0 ? 'positive balance' : 'spending exceeds income'}`}
                    icon={Wallet}
                    accentClass={netBalance >= 0 ? 'bg-income/15 text-income' : 'bg-expense/15 text-expense'}
                    className="col-span-2 lg:col-span-1"
                    {...netTrend}
                />
            </div>

            {/* ── This month at a glance, then budgets and upcoming bills ── */}
            {allTransactions.length > 0 && <MonthGlance transactions={allTransactions} monthlyBudget={profile?.monthly_budget} />}
            <PlanningCards transactions={allTransactions} />

            {/* ── Charts row ── */}
            {allTransactions.length === 0 ? (
                <EmptyState
                    icon={<Wallet size={32} />}
                    title="No transactions yet"
                    description="Add your first income or expense to see your overview, charts and insights here."
                    ctaLabel="Add a transaction"
                    onCta={() => setTxModal({ open: true, type: 'EXPENSE' })}
                />
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Income vs Expense bar chart */}
                    <div className="flex flex-col rounded-2xl border border-border bg-card shadow-card p-5">
                        <h3 className="font-semibold text-foreground mb-0.5">Income vs Expenses</h3>
                        <p className="text-xs text-muted-foreground mb-3">Last 6 months</p>
                        <div className="min-h-[220px] flex-1">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={barData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                                    <XAxis
                                        dataKey="name"
                                        fontSize={11}
                                        tickLine={false}
                                        axisLine={false}
                                        tick={{ fill: cssVar('--muted-foreground') }}
                                    />
                                    <YAxis
                                        fontSize={11}
                                        tickLine={false}
                                        axisLine={false}
                                        tick={{ fill: cssVar('--muted-foreground') }}
                                        tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}
                                    />
                                    <RTooltip content={<CustomTooltip />} cursor={{ fill: cssVar('--muted') }} />
                                    <Legend
                                        formatter={(v) => (
                                            <span style={{ color: 'var(--muted-foreground)', fontSize: 11 }}>{v}</span>
                                        )}
                                    />
                                    <Bar dataKey="Income" fill={cssVar('--income')} radius={[4, 4, 0, 0]} maxBarSize={28} />
                                    <Bar dataKey="Expense" fill={cssVar('--expense')} radius={[4, 4, 0, 0]} maxBarSize={28} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    {/* Recent Activity */}
                    <div className="rounded-2xl border border-border bg-card shadow-card p-5">
                        <div className="mb-3 flex items-start justify-between gap-3">
                            <div>
                                <h3 className="font-semibold text-foreground mb-0.5">Recent Activity</h3>
                                <p className="text-xs text-muted-foreground">Your latest transactions</p>
                            </div>
                            <Link
                                to="/dashboard/transactions"
                                className="inline-flex min-h-11 lg:min-h-0 flex-shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-primary hover:bg-muted/60 transition-colors"
                            >
                                View all <ArrowRight size={14} />
                            </Link>
                        </div>
                        {recentActivity.length === 0 ? (
                            <EmptyState
                                title="No activity yet"
                                description="Your recent transactions will appear here."
                            />
                        ) : (
                            <AnimatedList
                                items={recentActivity}
                                theme={theme}
                                frame={false}
                                width="100%"
                                maxHeight="none"
                                gap={4}
                                radius={10}
                                animation="slide"
                                animateOnce
                                selectOnHover={false}
                                showGradients={false}
                                displayScrollbar={false}
                                className="-mx-1.5"
                                itemClassName="!py-2"
                                onItemSelect={(t) => navigate(`/dashboard/transactions?q=${encodeURIComponent(t.title)}`)}
                                renderItem={(t) => (
                                    <>
                                        <div className="flex min-w-0 flex-1 items-center gap-3">
                                            <CategoryIcon name={t.category_name || ''} className="h-9 w-9 rounded-xl" size={17} />
                                            <div className="min-w-0">
                                                <p className="text-sm font-medium text-foreground truncate">{t.title}</p>
                                                <p className="text-xs text-muted-foreground">
                                                    {formatDate(t.date, 'short')}
                                                    {t.category_name && ` · ${t.category_name}`}
                                                </p>
                                            </div>
                                        </div>
                                        <span className={`amount text-sm font-bold flex-shrink-0 ml-3 ${t.type === 'INCOME' ? 'text-income' : 'text-expense'}`}>
                                            {t.type === 'INCOME' ? '+' : '−'}{formatCurrency(t.amount)}
                                        </span>
                                    </>
                                )}
                            />
                        )}
                    </div>
                </div>
            )}

            {/* ── Category donut chart ── */}
            {pieData.length > 0 && (
                <div className="rounded-2xl border border-border bg-card shadow-card p-5">
                    <h3 className="font-semibold text-foreground mb-0.5">Expense Breakdown</h3>
                    <p className="text-xs text-muted-foreground mb-4">By category — {DATE_RANGES.find(r => r.id === dateRange)?.label}</p>
                    <div className="flex flex-col sm:flex-row items-center gap-6">
                        <div style={{ width: 220, height: 220 }} className="flex-shrink-0">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={pieData}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={60}
                                        outerRadius={90}
                                        paddingAngle={2}
                                        dataKey="value"
                                    >
                                        {pieData.map((item) => (
                                            <Cell key={item.name} fill={item.color} />
                                        ))}
                                    </Pie>
                                    <RTooltip
                                        formatter={(v) => [formatCurrency(v), '']}
                                        contentStyle={{
                                            background: 'var(--card)',
                                            border: '1px solid var(--border)',
                                            borderRadius: 12,
                                            fontSize: 12,
                                        }}
                                    />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                        {/* Legend */}
                        <div className="w-full flex-1 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                            {pieData.map((item) => (
                                <div key={item.name} className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className="h-2.5 w-2.5 rounded-full flex-shrink-0" style={{ background: item.color }} />
                                        <span className="text-sm text-muted-foreground truncate">{item.name}</span>
                                        <span className="ml-auto text-sm font-semibold text-foreground flex-shrink-0">
                                            {formatCurrency(item.value)}
                                        </span>
                                    </div>
                                    <div className="mt-1.5 ml-[18px] flex items-center gap-2">
                                        <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
                                            <div className="h-full rounded-full" style={{ width: `${item.share}%`, background: item.color }} />
                                        </div>
                                        <span className="w-9 text-right text-[11px] font-medium text-muted-foreground">{item.share.toFixed(0)}%</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* ── ML insights: month-end forecast, subscriptions & bills, unusual spending.
                 Below the charts, and drawn only once the service answers, so a sleeping server
                 never holds up or shifts the page ── */}
            {ML_ENABLED && <SpendingInsights refreshKey={allTransactions} />}

            {/* Add/Edit modal driven from dashboard buttons */}
            <TransactionModal
                isOpen={txModal.open}
                defaultType={txModal.type}
                prefill={txModal.prefill ?? null}
                onClose={() => setTxModal({ open: false, type: 'EXPENSE', prefill: null })}
                onSuccess={fetchData}
            />
        </div>
    );
};

export default Dashboard;
