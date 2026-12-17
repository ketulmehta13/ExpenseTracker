import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
    ArrowRight, CalendarDays, Check, ChevronDown, CornerDownLeft, Download, EyeOff, Lock, PieChart, PiggyBank,
    ShieldCheck, UserPlus, Zap,
} from 'lucide-react';
import logoIcon from '../assets/logo-icon.webp';
import { useAuth } from '../context/AuthContext';
import CategoryIcon from '../components/CategoryIcon';
import dashboardPreview from '../assets/dashboard-preview.jpg';
import { BILLING_ENABLED } from '../lib/features';
import { useTheme } from '../lib/theme';
import BlurText from '../components/reactbits/BlurText';
import ShinyText from '../components/reactbits/ShinyText';
import SpotlightCard from '../components/reactbits/SpotlightCard';
import CountUp from '../components/reactbits/CountUp';

// WebGL background: its own chunk, fetched only on the landing page, after the first paint,
// and never with "reduce motion" on. The app itself never loads it.
const Aurora = lazy(() => import('../components/reactbits/Aurora'));

/* Sentences the hero demo types, and what Quick Add makes of each */
const EXAMPLES = [
    { text: 'spent 450 on groceries yesterday', amount: '₹450', category: 'Groceries', when: 'Yesterday', income: false },
    { text: 'uber 320 to office today', amount: '₹320', category: 'Travel', when: 'Today', income: false },
    { text: 'got salary 52000 on 1st', amount: '₹52,000', category: 'Salary', when: '1 Dec', income: true },
    { text: 'pizza night 680 with friends', amount: '₹680', category: 'Food', when: 'Today', income: false },
];

const QuickAddDemo = () => {
    const reduce = useReducedMotion();
    const [index, setIndex] = useState(0);
    const [typed, setTyped] = useState(0);
    const example = EXAMPLES[index];
    const done = reduce || typed >= example.text.length;

    useEffect(() => {
        const next = () => { setTyped(0); setIndex((i) => (i + 1) % EXAMPLES.length); };
        if (reduce) {
            const t = setTimeout(next, 3500);
            return () => clearTimeout(t);
        }
        const t = typed < example.text.length
            ? setTimeout(() => setTyped((n) => n + 1), 42)
            : setTimeout(next, 2600);
        return () => clearTimeout(t);
    }, [typed, index, reduce, example.text.length]);

    const chips = [
        { key: 'amount', node: <span className={`font-display text-base font-bold ${example.income ? 'text-income' : 'text-expense'}`}>{example.income ? '+' : '−'}{example.amount}</span> },
        { key: 'category', node: <><CategoryIcon name={example.category} className="h-6 w-6 rounded-md" size={13} /><span>{example.category}</span></> },
        { key: 'when', node: <><CalendarDays size={14} className="text-muted-foreground" /><span>{example.when}</span></> },
        { key: 'kind', node: <span className={example.income ? 'text-income' : 'text-muted-foreground'}>{example.income ? 'Income' : 'Expense'}</span> },
    ];

    return (
        <div aria-hidden="true" className="mx-auto w-full max-w-2xl rounded-2xl border border-border bg-card p-2.5 text-left shadow-[0_1px_3px_rgba(31,31,31,0.06)] sm:p-3">
            <div className="flex items-center gap-3 rounded-xl border border-primary/25 bg-primary-light/50 px-4 py-3.5">
                <Zap size={18} className="flex-shrink-0 text-primary" />
                <p className="min-w-0 flex-1 truncate text-[15px] font-medium text-foreground sm:text-base">
                    {reduce ? example.text : example.text.slice(0, typed)}
                    <span className="ml-0.5 inline-block h-[1.1em] w-[2px] translate-y-[3px] animate-pulse bg-primary" />
                </p>
                <span className="hidden items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground sm:flex">
                    Add <CornerDownLeft size={12} />
                </span>
            </div>
            <div className="flex min-h-[60px] flex-wrap items-center gap-2 px-1.5 pb-1 pt-2.5">
                <AnimatePresence mode="wait">
                    {done ? (
                        <motion.div key={index} className="flex flex-wrap items-center gap-2" exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                            {chips.map((c, i) => (
                                <motion.span
                                    key={c.key}
                                    initial={{ opacity: 0, y: 6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: reduce ? 0 : i * 0.08 }}
                                    className="flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-sm font-medium text-foreground"
                                >
                                    {c.node}
                                </motion.span>
                            ))}
                        </motion.div>
                    ) : (
                        <motion.span key="reading" exit={{ opacity: 0 }} className="px-1 text-sm text-muted-foreground">
                            Reading your sentence…
                        </motion.span>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
};

/* Small, static pictures inside the feature cards */
const WEEK_BARS = [34, 48, 40, 62, 45, 70, 52, 58, 41, 76, 60, 54];

const ReportsVisual = () => (
    <div className="mt-6 rounded-xl border border-border bg-background p-4">
        <div className="mb-3 flex items-baseline justify-between">
            <p className="text-xs text-muted-foreground">Spent per week · last 12 weeks</p>
            <p className="font-display text-sm font-bold">avg ₹4,620</p>
        </div>
        <div className="relative flex h-28 items-end gap-1.5 sm:gap-2">
            <div className="absolute inset-x-0 border-t border-dashed border-primary/50" style={{ bottom: '52%' }} />
            {WEEK_BARS.map((h, i) => (
                <div key={i} className={`flex-1 rounded-t-[3px] ${i === 9 ? 'bg-primary' : 'bg-primary/30'}`} style={{ height: `${h}%` }} />
            ))}
        </div>
    </div>
);

const InsightsVisual = () => (
    <div className="mt-6 space-y-3">
        <div className="rounded-xl border border-border bg-background p-3.5">
            <div className="flex items-baseline justify-between text-xs">
                <span className="text-muted-foreground">Month-end forecast</span>
                <span className="font-display text-sm font-bold">₹21,400</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full w-[72%] rounded-full bg-primary" />
            </div>
            <p className="mt-1.5 text-[11px] text-muted-foreground">72% of your ₹30,000 budget</p>
        </div>
        <p className="flex items-center gap-2 text-xs font-medium text-foreground">
            <span className="h-2 w-2 rounded-full bg-expense" /> Food is up 38% on last month
        </p>
    </div>
);

const CATEGORY_SAMPLES = ['Groceries', 'Food', 'Rent', 'Travel', 'Shopping', 'Health', 'Utilities', 'Salary'];

const CategoriesVisual = () => (
    <div className="mt-6 flex flex-wrap gap-2">
        {CATEGORY_SAMPLES.map((name) => (
            <span key={name} className="flex items-center gap-1.5 rounded-full border border-border bg-background py-1 pl-1 pr-2.5 text-xs font-medium">
                <CategoryIcon name={name} className="h-5 w-5 rounded-full" size={11} />
                {name}
            </span>
        ))}
    </div>
);

const FEATURES = [
    {
        icon: Zap,
        title: 'Type it the way you say it',
        desc: '“Swiggy 450 yesterday” becomes an expense with the amount, date and category filled in. Or snap the bill.',
        Visual: CategoriesVisual,
    },
    {
        icon: PiggyBank,
        title: 'Budgets that warn you early',
        desc: 'Monthly limits per category turn amber at 70% and red when you cross them. Bills due this week show up first.',
        Visual: InsightsVisual,
    },
    {
        icon: PieChart,
        title: 'Reports that answer questions',
        desc: 'Where the money went, how this month compares with the last, and your biggest expenses, without a spreadsheet.',
        Visual: ReportsVisual,
    },
];

const STEPS = [
    { icon: UserPlus, title: 'Create your account', desc: 'Email or Google. It takes under a minute, and there is no card to enter.' },
    { icon: Zap, title: 'Add what you spend', desc: 'Type one line, scan a bill, or set rent and subscriptions to repeat on their own.' },
    { icon: PieChart, title: 'See where it goes', desc: 'Your dashboard explains the month in plain words, with budgets and goals alongside.' },
];

const STATS = [
    { to: 0, prefix: '₹', label: 'to use, with every feature included' },
    { to: 3, label: 'steps from sign-up to your first report' },
    { to: 8, label: 'ready-made categories, plus your own' },
    { to: 2, label: 'export formats for any list: CSV and PDF' },
];

const PRIVACY = [
    [Lock, 'Only you can see your entries', 'Every table is locked to your account by row-level security in the database.'],
    [EyeOff, 'No ads, no selling data', 'Your spending is never shared or used for advertising.'],
    [Download, 'Leave any time, with everything', 'Export to CSV or PDF, or delete your account and all of its data from Settings.'],
];

const FREE_FEATURES = ['Unlimited transactions and categories', 'Budgets, recurring bills, goals and accounts', 'Reports, CSV and PDF export', 'Dark theme, on phone and laptop'];

const FAQ = [
    ['Is it really free?', BILLING_ENABLED
        ? 'Yes. The free plan covers everyday tracking. Pro adds unlimited history and exports, with a 7-day trial.'
        : 'Yes. Every feature is free to use, with no trial and no card.'],
    ['Do I have to connect my bank?', 'No. You add entries yourself, by typing a line, scanning a bill or setting up recurring ones. Nothing reads your bank account.'],
    ['Does it work on my phone?', 'Yes. It runs in the browser on phone and laptop, and you can add it to your home screen like an app.'],
    ['Can I get my data out?', 'Any filtered list exports to CSV or PDF in one click, and you can delete your account and its data from Settings.'],
    ['Which currency does it use?', 'Indian rupees by default, with lakh and crore grouping. You can pick another currency in Settings.'],
];

const SectionTitle = ({ eyebrow, title, subtitle }) => (
    <div className="mx-auto max-w-2xl text-center">
        {eyebrow && <p className="text-sm font-semibold text-primary">{eyebrow}</p>}
        <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-[2.4rem] sm:leading-tight">{title}</h2>
        {subtitle && <p className="mt-3 text-muted-foreground">{subtitle}</p>}
    </div>
);

/** The animated hero background, started once the browser is idle. */
const HeroBackground = ({ dark }) => {
    const reduce = useReducedMotion();
    const [ready, setReady] = useState(false);
    useEffect(() => {
        if (reduce) return undefined;
        const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 600));
        const cancel = window.cancelIdleCallback || clearTimeout;
        const id = idle(() => setReady(true));
        return () => cancel(id);
    }, [reduce]);
    if (!ready) return null;
    return (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent)]" aria-hidden="true">
            <Suspense fallback={null}>
                <Aurora colorStops={['#1a73e8', '#8ab4f8', '#1a73e8']} amplitude={0.8} blend={0.6} speed={0.6} mouseInteraction={false} lightMode={!dark} />
            </Suspense>
        </div>
    );
};

const Home = () => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const dark = useTheme() === 'dark';
    const start = () => navigate(user ? '/dashboard' : '/register');

    return (
        <div className="min-h-screen w-full bg-background font-sans text-foreground">
            {/* Header */}
            <header className="sticky top-0 z-50 border-b border-border/70 bg-background/85 backdrop-blur-md">
                <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3 sm:px-8">
                    <div className="flex items-center gap-2.5">
                        <img src={logoIcon} alt="" width="32" height="32" className="h-8 w-8 rounded-lg object-contain" />
                        <span className="whitespace-nowrap font-display text-lg font-bold tracking-tight">Expense Tracker</span>
                    </div>
                    <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
                        <a href="#features" className="hidden rounded-lg px-3 py-2 text-sm text-foreground/80 hover:text-foreground md:block">Features</a>
                        <a href="#how" className="hidden rounded-lg px-3 py-2 text-sm text-foreground/80 hover:text-foreground md:block">How it works</a>
                        <a href="#pricing" className="hidden rounded-lg px-3 py-2 text-sm text-foreground/80 hover:text-foreground md:block">Pricing</a>
                        <a href="#faq" className="hidden rounded-lg px-3 py-2 text-sm text-foreground/80 hover:text-foreground md:block">FAQ</a>
                        {user ? (
                            <button
                                onClick={() => navigate('/dashboard')}
                                className="flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                            >
                                Dashboard <ArrowRight size={14} />
                            </button>
                        ) : (
                            <>
                                <button
                                    onClick={() => navigate('/login')}
                                    className="min-h-11 whitespace-nowrap rounded-lg border border-border px-3.5 text-sm font-semibold text-foreground hover:bg-muted sm:border-transparent"
                                >
                                    Sign In
                                </button>
                                <button
                                    onClick={() => navigate('/register')}
                                    className="hidden min-h-11 whitespace-nowrap rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover sm:block"
                                >
                                    Get started
                                </button>
                            </>
                        )}
                    </nav>
                </div>
            </header>

            <main>
                {/* Hero */}
                <section className="relative overflow-hidden">
                    <HeroBackground dark={dark} />
                    <div className="relative mx-auto max-w-6xl px-5 pb-14 pt-14 text-center sm:px-8 sm:pt-20">
                        <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-card px-3.5 py-1.5 text-xs font-medium text-primary">
                            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                            Free, with no credit card
                        </span>
                        <h1 className="sr-only">Your money, in plain English.</h1>
                        <div aria-hidden="true">
                            <BlurText
                                text="Your money, in plain English."
                                animateBy="words"
                                delay={70}
                                stepDuration={0.25}
                                className="mx-auto mt-6 max-w-3xl justify-center font-display text-[2.6rem] font-bold leading-[1.05] tracking-tight sm:text-6xl"
                            />
                        </div>
                        <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                            Type what you spent the way you&apos;d say it. Expense Tracker fills in the amount, date and category,
                            keeps an eye on your budgets, and shows you where every rupee went.
                        </p>
                        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                            <button
                                onClick={start}
                                className="group flex min-h-12 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                            >
                                <ShinyText text="Get Started Free" color="#ffffff" shineColor="#bcd4fb" speed={3} />
                                <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
                            </button>
                            {!user && (
                                <button
                                    onClick={() => navigate('/login')}
                                    className="min-h-12 rounded-lg border border-border bg-card px-6 text-[15px] font-semibold text-foreground transition-colors hover:bg-muted"
                                >
                                    I have an account
                                </button>
                            )}
                        </div>

                        {/* The real dashboard, in a browser frame */}
                        <div className="mx-auto mt-14 max-w-5xl rounded-2xl border border-border bg-card p-1.5 shadow-[0_30px_80px_-30px_rgba(26,115,232,0.35)] sm:p-2">
                            <div className="flex items-center gap-1.5 px-2.5 pb-2 pt-1" aria-hidden="true">
                                <span className="h-2.5 w-2.5 rounded-full bg-border" />
                                <span className="h-2.5 w-2.5 rounded-full bg-border" />
                                <span className="h-2.5 w-2.5 rounded-full bg-border" />
                                <span className="ml-3 hidden h-5 flex-1 max-w-xs rounded-md bg-muted sm:block" />
                            </div>
                            <img
                                src={dashboardPreview}
                                width="1280"
                                height="800"
                                alt="The Expense Tracker dashboard: income, expenses and net balance for the month, with a plain-language summary of spending"
                                className="block h-auto w-full rounded-xl border border-border"
                                fetchPriority="high"
                            />
                        </div>
                    </div>
                </section>

                {/* Numbers */}
                <section aria-label="At a glance" className="mx-auto max-w-5xl px-5 sm:px-8">
                    <dl className="grid grid-cols-2 gap-6 border-y border-border py-8 sm:grid-cols-4">
                        {STATS.map((s) => (
                            <div key={s.label} className="text-center">
                                <dt className="sr-only">{s.label}</dt>
                                <dd>
                                    <span className="block font-display text-4xl font-bold text-primary">
                                        <CountUp to={s.to} prefix={s.prefix || ''} duration={1.2} />
                                    </span>
                                    <span className="mt-1 block text-sm text-muted-foreground">{s.label}</span>
                                </dd>
                            </div>
                        ))}
                    </dl>
                </section>

                {/* Three key features */}
                <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20 sm:px-8">
                    <SectionTitle eyebrow="Features" title="Less typing. More knowing." subtitle="Everything you need to understand your spending, and nothing you don't." />
                    <div className="mt-12 grid gap-4 lg:grid-cols-3">
                        {FEATURES.map(({ icon: Icon, title, desc, Visual }) => (
                            <SpotlightCard
                                key={title}
                                theme={dark ? 'dark' : 'light'}
                                spotlightColor="rgba(26, 115, 232, 0.18)"
                                className="flex flex-col rounded-2xl p-6"
                            >
                                <div className="flex items-center gap-2.5">
                                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                        <Icon size={17} />
                                    </span>
                                    <h3 className="font-display text-lg font-bold leading-tight">{title}</h3>
                                </div>
                                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{desc}</p>
                                <div className="mt-auto">
                                    <Visual />
                                </div>
                            </SpotlightCard>
                        ))}
                    </div>
                </section>

                {/* How it works */}
                <section id="how" className="scroll-mt-20 border-y border-border bg-card/50">
                    <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
                        <SectionTitle eyebrow="How it works" title="Three steps, then it runs itself" />
                        <ol className="mt-12 grid gap-6 md:grid-cols-3">
                            {STEPS.map(({ icon: Icon, title, desc }, i) => (
                                <li key={title} className="rounded-2xl border border-border bg-card p-6">
                                    <div className="flex items-center gap-3">
                                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{i + 1}</span>
                                        <Icon size={18} className="text-primary" aria-hidden="true" />
                                    </div>
                                    <h3 className="mt-4 font-display text-lg font-bold">{title}</h3>
                                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{desc}</p>
                                </li>
                            ))}
                        </ol>
                        <div className="mt-10">
                            <QuickAddDemo />
                            <p className="mt-3 text-center text-xs text-muted-foreground">Step two in action: one line in, one tidy entry out.</p>
                        </div>
                    </div>
                </section>

                {/* Privacy */}
                <section id="privacy" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20 sm:px-8">
                    <SectionTitle eyebrow="Privacy" title="Your money is nobody else's business" />
                    <div className="mt-12 grid gap-4 md:grid-cols-3">
                        {PRIVACY.map(([Icon, title, desc]) => (
                            <div key={title} className="flex items-start gap-3 rounded-2xl border border-border bg-card p-5">
                                <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                                    <Icon size={18} />
                                </span>
                                <div>
                                    <h3 className="font-semibold">{title}</h3>
                                    <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                {/* Pricing */}
                <section id="pricing" className="scroll-mt-20 border-y border-border bg-card/50">
                    <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
                        <SectionTitle eyebrow="Pricing" title={BILLING_ENABLED ? 'Start free, upgrade if you want more' : 'Free. All of it.'} />
                        <div className={`mx-auto mt-12 grid gap-4 ${BILLING_ENABLED ? 'max-w-3xl md:grid-cols-2' : 'max-w-md'}`}>
                            <div className="rounded-2xl border-2 border-primary bg-card p-6">
                                <p className="font-semibold">{BILLING_ENABLED ? 'Free' : 'Everything included'}</p>
                                <p className="mt-2 font-display text-4xl font-bold">₹0<span className="text-base font-medium text-muted-foreground"> / forever</span></p>
                                <ul className="mt-5 space-y-2.5 text-sm">
                                    {(BILLING_ENABLED ? ['3 months of history', 'Up to 5 custom categories', 'Budgets, recurring bills and goals'] : FREE_FEATURES).map((f) => (
                                        <li key={f} className="flex items-start gap-2"><Check size={16} className="mt-0.5 flex-shrink-0 text-primary" /> {f}</li>
                                    ))}
                                </ul>
                                <button onClick={start} className="mt-6 min-h-11 w-full rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary-hover">
                                    {user ? 'Open your dashboard' : 'Create a free account'}
                                </button>
                            </div>
                            {BILLING_ENABLED && (
                                <div className="rounded-2xl border border-border bg-card p-6">
                                    <p className="font-semibold">Pro</p>
                                    <p className="mt-2 font-display text-4xl font-bold">₹299<span className="text-base font-medium text-muted-foreground"> / month</span></p>
                                    <ul className="mt-5 space-y-2.5 text-sm">
                                        {['Unlimited history', 'Unlimited categories', 'CSV and PDF export', '7-day free trial'].map((f) => (
                                            <li key={f} className="flex items-start gap-2"><Check size={16} className="mt-0.5 flex-shrink-0 text-primary" /> {f}</li>
                                        ))}
                                    </ul>
                                    <button onClick={start} className="mt-6 min-h-11 w-full rounded-lg border border-border text-sm font-semibold hover:bg-muted">
                                        Start the free trial
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </section>

                {/* FAQ */}
                <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-5 py-20 sm:px-8">
                    <SectionTitle eyebrow="FAQ" title="Questions, answered" />
                    <div className="mt-10 divide-y divide-border rounded-2xl border border-border bg-card">
                        {FAQ.map(([q, a]) => (
                            <details key={q} className="group px-5">
                                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
                                    {q}
                                    <ChevronDown size={18} className="flex-shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
                                </summary>
                                <p className="pb-5 text-sm leading-relaxed text-muted-foreground">{a}</p>
                            </details>
                        ))}
                    </div>
                </section>

                {/* Closing call to action */}
                <section className="px-5 pb-20 sm:px-8">
                    <div className="relative mx-auto max-w-6xl overflow-hidden rounded-2xl bg-primary px-7 py-12 text-center text-primary-foreground sm:px-12 sm:py-16">
                        <ShieldCheck size={28} className="mx-auto opacity-80" aria-hidden="true" />
                        <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                            Your next expense is one sentence away.
                        </h2>
                        <p className="mx-auto mt-3 max-w-md text-primary-foreground/85">
                            Set up in under a minute, and see your first report today.
                        </p>
                        <button
                            onClick={start}
                            className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-lg bg-white px-6 text-[15px] font-semibold text-[#1a73e8] transition-colors hover:bg-[#e8f0fe]"
                        >
                            {user ? 'Open your dashboard' : 'Create your account'} <ArrowRight size={16} />
                        </button>
                    </div>
                </section>
            </main>
        </div>
    );
};

export default Home;
