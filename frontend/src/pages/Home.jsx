import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
    ArrowRight, Check, FileDown, PieChart, ScanLine, ShieldCheck, Sparkles, Tags, Zap,
} from 'lucide-react';
import logoIcon from '../assets/logo-icon.webp';
import { useAuth } from '../context/AuthContext';
import CategoryIcon from '../components/CategoryIcon';

/* A small, static picture of the dashboard for the hero: made of HTML, so it stays sharp */
const PREVIEW_BARS = [38, 52, 44, 70, 58, 82];
const PREVIEW_ROWS = [
    { title: 'Big Bazaar groceries', meta: 'Today · Groceries', amount: '−₹1,240', category: 'Groceries' },
    { title: 'Uber to office', meta: 'Yesterday · Travel', amount: '−₹320', category: 'Travel' },
    { title: 'Salary', meta: '1 Dec · Salary', amount: '+₹52,000', category: 'Salary', income: true },
];

const Eyebrow = ({ children }) => (
    <p className="mb-4 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
        <span className="h-px w-7 bg-muted-foreground/50" />
        {children}
    </p>
);

const FEATURES = [
    { icon: Zap, title: 'Quick Add', desc: 'Type "spent 450 on groceries yesterday" and it fills in the amount, date and category.' },
    { icon: ScanLine, title: 'Bill scanning', desc: 'Take a photo of a bill; the total, date and shop are read for you.' },
    { icon: PieChart, title: 'Reports', desc: 'Weekly and monthly trends, where the money went, and your biggest expenses.' },
    { icon: Sparkles, title: 'Spending insights', desc: 'A month-end forecast, your subscriptions and bills, and unusual spending flagged.' },
    { icon: Tags, title: 'Categories', desc: 'Built-in categories with icons and colours, plus your own.' },
    { icon: FileDown, title: 'CSV & PDF export', desc: 'Download any filtered list of transactions for your records.' },
];

const DashboardPreview = () => (
    <div className="relative mx-auto w-full max-w-[520px]">
        <div className="rotate-[0.6deg] rounded-xl border border-border bg-card shadow-[0_18px_50px_-20px_rgba(31,31,31,0.25)]">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
                <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <PieChart size={14} /> This month
                </div>
                <div className="flex gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-border" />
                    <span className="h-2.5 w-2.5 rounded-full bg-border" />
                    <span className="h-2.5 w-2.5 rounded-full bg-border" />
                </div>
            </div>
            <div className="grid grid-cols-3 gap-3 px-5 pt-4">
                {[
                    ['Income', '₹52,000', 'text-income'],
                    ['Expenses', '₹18,760', 'text-expense'],
                    ['Saved', '64%', 'text-primary'],
                ].map(([label, value, color]) => (
                    <div key={label} className="rounded-lg border border-border px-3 py-2.5">
                        <p className="text-[10px] text-muted-foreground">{label}</p>
                        <p className={`font-display text-sm font-bold sm:text-base ${color}`}>{value}</p>
                    </div>
                ))}
            </div>
            <div className="flex h-24 items-end gap-2.5 px-5 pt-4">
                {PREVIEW_BARS.map((h, i) => (
                    <div key={i} className="flex h-full flex-1 items-end gap-1">
                        <div className="flex-1 rounded-t-sm bg-primary/80" style={{ height: `${h}%` }} />
                        <div className="flex-1 rounded-t-sm bg-expense/70" style={{ height: `${h * 0.45}%` }} />
                    </div>
                ))}
            </div>
            <div className="divide-y divide-border px-5 pb-2 pt-3">
                {PREVIEW_ROWS.map((r) => (
                    <div key={r.title} className="flex items-center gap-3 py-2.5">
                        <CategoryIcon name={r.category} className="h-8 w-8 rounded-lg" size={15} />
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-foreground">{r.title}</p>
                            <p className="text-[10px] text-muted-foreground">{r.meta}</p>
                        </div>
                        <span className={`text-xs font-bold ${r.income ? 'text-income' : 'text-expense'}`}>{r.amount}</span>
                    </div>
                ))}
            </div>
        </div>

        {/* The Quick Add sentence that produced the first row */}
        <div className="absolute -bottom-5 left-2 rotate-[-1.5deg] rounded-md bg-[#1f1f1f] px-3.5 py-2 text-xs font-semibold text-white shadow-lg sm:-left-6">
            spent 1240 on groceries today
        </div>
        <div className="absolute -bottom-3 right-2 flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-medium text-foreground shadow-sm sm:-right-4">
            <Check size={12} className="text-income" /> Added to Groceries
        </div>
    </div>
);

const Home = () => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const start = () => navigate(user ? '/dashboard' : '/register');

    return (
        <div className="min-h-screen w-full bg-background font-sans text-foreground">
            {/* Header */}
            <header className="sticky top-0 z-50 border-b border-border bg-background/85 backdrop-blur-md">
                <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3 sm:px-8">
                    <div className="flex items-center gap-2.5">
                        <img src={logoIcon} alt="" className="h-8 w-8 rounded-lg object-contain" />
                        <span className="whitespace-nowrap font-display text-lg font-bold tracking-tight">Expense Tracker</span>
                    </div>
                    <nav className="flex items-center gap-1 sm:gap-2">
                        <a href="#features" className="hidden rounded-lg px-3 py-2 text-sm text-foreground/80 hover:text-foreground sm:block">Features</a>
                        {user ? (
                            <button
                                onClick={() => navigate('/dashboard')}
                                className="flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                            >
                                Dashboard <ArrowRight size={14} />
                            </button>
                        ) : (
                            <>
                                <button
                                    onClick={() => navigate('/login')}
                                    className="whitespace-nowrap rounded-lg border border-border px-3.5 py-2 text-sm font-semibold text-foreground hover:bg-muted sm:border-transparent"
                                >
                                    Sign In
                                </button>
                                <button
                                    onClick={() => navigate('/register')}
                                    className="hidden whitespace-nowrap rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover sm:block"
                                >
                                    Get started
                                </button>
                            </>
                        )}
                    </nav>
                </div>
            </header>

            {/* Hero */}
            <section className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pt-24">
                <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                    <Eyebrow>Personal finance tracker</Eyebrow>
                    <h1 className="font-display text-[2.6rem] font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-[3.4rem]">
                        Know where every{' '}
                        <span className="bg-[linear-gradient(transparent_62%,hsl(var(--primary-light))_62%)]">rupee goes.</span>
                    </h1>
                    <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                        Expense Tracker turns a sentence like <span className="font-medium text-foreground">"spent 450 on groceries yesterday"</span> into
                        a categorised entry, reads your bills, and shows you <span className="font-semibold text-foreground">clear reports</span>,
                        not a spreadsheet.
                    </p>
                    <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                        <button
                            onClick={start}
                            className="group flex items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                        >
                            Get Started Free
                            <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
                        </button>
                        {!user && (
                            <button
                                onClick={() => navigate('/login')}
                                className="rounded-lg border border-border bg-card px-6 py-3 text-[15px] font-semibold text-foreground transition-colors hover:bg-muted"
                            >
                                I have an account
                            </button>
                        )}
                    </div>
                    <p className="mt-5 text-[13px] text-muted-foreground">
                        Free to use · no credit card · your data stays private to your account
                    </p>
                </motion.div>

                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.5 }}>
                    <DashboardPreview />
                </motion.div>
            </section>

            {/* Strip */}
            <section className="border-y border-border bg-card">
                <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-3 px-5 py-5 sm:px-8">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Built for everyday money</p>
                    {[
                        [Zap, 'Plain-English entry'],
                        [ScanLine, 'Bill scanning'],
                        [PieChart, 'Reports'],
                        [ShieldCheck, 'Private by default'],
                    ].map(([Icon, label]) => (
                        <span key={label} className="flex items-center gap-2 text-sm font-medium text-foreground">
                            <Icon size={16} className="text-primary" /> {label}
                        </span>
                    ))}
                </div>
            </section>

            {/* Features */}
            <section id="features" className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
                <Eyebrow>Everything in one place</Eyebrow>
                <h2 className="max-w-2xl font-display text-3xl font-bold tracking-tight sm:text-[2.35rem] sm:leading-tight">
                    Less time typing numbers, more time knowing them.
                </h2>
                <div className="mt-10 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
                    {FEATURES.map(({ icon: Icon, title, desc }) => (
                        <div key={title} className="bg-card p-6">
                            <span className="mb-4 flex h-9 w-9 items-center justify-center rounded-lg bg-primary-light text-primary">
                                <Icon size={18} />
                            </span>
                            <h3 className="font-display text-lg font-bold">{title}</h3>
                            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{desc}</p>
                        </div>
                    ))}
                </div>
            </section>

            {/* Closing call to action */}
            <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
                <div className="flex flex-col items-start justify-between gap-6 rounded-xl border border-border bg-card p-8 sm:flex-row sm:items-center sm:p-10">
                    <div>
                        <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Your next expense is one sentence away.</h2>
                        <p className="mt-2 text-sm text-muted-foreground">Set up in under a minute. Free, with no credit card.</p>
                    </div>
                    <button
                        onClick={start}
                        className="flex flex-shrink-0 items-center gap-2 rounded-lg bg-primary px-6 py-3 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                    >
                        {user ? 'Open your dashboard' : 'Create your account'} <ArrowRight size={16} />
                    </button>
                </div>
            </section>

            <footer className="border-t border-border">
                <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 text-xs text-muted-foreground sm:px-8">
                    <span>© 2026 Expense Tracker by Ketul Mehta</span>
                </div>
            </footer>
        </div>
    );
};

export default Home;
