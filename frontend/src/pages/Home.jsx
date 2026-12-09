import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
    ArrowRight, CalendarDays, CornerDownLeft, FileDown, Laptop, Lock, PieChart, ScanLine, Sparkles, Tags, Zap,
} from 'lucide-react';
import logoIcon from '../assets/logo-icon.webp';
import { useAuth } from '../context/AuthContext';
import CategoryIcon from '../components/CategoryIcon';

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

const ScanVisual = () => (
    <div className="relative mx-auto mt-6 w-40 rounded-md border border-border bg-background px-4 py-3 shadow-sm">
        <p className="text-center text-[10px] font-semibold tracking-wide text-muted-foreground">FRESH MART</p>
        {[70, 55, 80, 45].map((w, i) => (
            <div key={i} className="mt-2 flex justify-between gap-3">
                <span className="h-1.5 rounded-full bg-border" style={{ width: `${w}%` }} />
                <span className="h-1.5 w-6 rounded-full bg-border" />
            </div>
        ))}
        <div className="mt-3 flex justify-between rounded bg-primary-light px-1.5 py-1 text-[11px] font-bold text-primary">
            <span>TOTAL</span><span>₹1,240</span>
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

const ExportVisual = () => (
    <div className="mt-6 flex gap-3">
        {[['CSV', 'text-income', 'December.csv'], ['PDF', 'text-expense', 'December.pdf']].map(([type, color, file]) => (
            <div key={type} className="flex flex-1 items-center gap-2.5 rounded-xl border border-border bg-background p-3">
                <span className={`font-display text-sm font-bold ${color}`}>{type}</span>
                <span className="min-w-0 truncate text-xs text-muted-foreground">{file}</span>
            </div>
        ))}
    </div>
);

const FEATURES = [
    { icon: PieChart, title: 'Reports that answer questions', desc: 'Weekly trends, where the money went, and your biggest expenses, without building a spreadsheet.', Visual: ReportsVisual, span: 'lg:col-span-4' },
    { icon: ScanLine, title: 'Snap a bill', desc: 'Take a photo; the total, date and shop are filled in for you.', Visual: ScanVisual, span: 'lg:col-span-2' },
    { icon: Sparkles, title: 'Heads-up, not hindsight', desc: 'A month-end forecast, and a note when a category jumps.', Visual: InsightsVisual, span: 'lg:col-span-2' },
    { icon: Tags, title: 'Sorted automatically', desc: 'Every entry gets a category, colour and icon. Add your own any time.', Visual: CategoriesVisual, span: 'lg:col-span-2' },
    { icon: FileDown, title: 'Take your data anywhere', desc: 'Export any filtered list to CSV or PDF in one click.', Visual: ExportVisual, span: 'lg:col-span-2' },
];

const Home = () => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const start = () => navigate(user ? '/dashboard' : '/register');

    return (
        <div className="min-h-screen w-full bg-background font-sans text-foreground">
            {/* Header */}
            <header className="sticky top-0 z-50 border-b border-border/70 bg-background/85 backdrop-blur-md">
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

            {/* Hero: the product explains itself */}
            <section className="relative overflow-hidden">
                <div className="relative mx-auto max-w-4xl px-5 pb-16 pt-14 text-center sm:px-8 sm:pt-20">
                    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                        <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-card px-3.5 py-1.5 text-xs font-medium text-primary">
                            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                            Free, with no credit card
                        </span>
                        <h1 className="mx-auto mt-6 max-w-3xl font-display text-[2.6rem] font-bold leading-[1.05] tracking-tight sm:text-6xl">
                            Your money, in <span className="text-primary">plain English.</span>
                        </h1>
                        <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                            Type what you spent the way you'd say it. Expense Tracker fills in the amount, date and category,
                            then shows you where every rupee went.
                        </p>
                        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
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
                    </motion.div>

                    <motion.div className="mt-12" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.5 }}>
                        <QuickAddDemo />
                        <p className="mt-3 text-xs text-muted-foreground">This is Quick Add: one line in, one tidy entry out.</p>
                    </motion.div>
                </div>
            </section>

            {/* Reassurance */}
            <section className="mx-auto max-w-4xl px-5 sm:px-8">
                <div className="grid gap-4 border-y border-border py-6 sm:grid-cols-3">
                    {[
                        [Lock, 'Private to you', 'Only your account can see your entries.'],
                        [Laptop, 'Phone and laptop', 'Add on the go, review on a big screen.'],
                        [Zap, 'Seconds per entry', 'No forms to fill for everyday spending.'],
                    ].map(([Icon, title, desc]) => (
                        <div key={title} className="flex items-start gap-3">
                            <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-primary-light text-primary">
                                <Icon size={17} />
                            </span>
                            <div>
                                <p className="text-sm font-semibold">{title}</p>
                                <p className="text-[13px] text-muted-foreground">{desc}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            {/* Features as a bento grid, each with a small picture of the real thing */}
            <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20 sm:px-8">
                <div className="mx-auto max-w-2xl text-center">
                    <h2 className="font-display text-3xl font-bold tracking-tight sm:text-[2.4rem] sm:leading-tight">
                        Less typing. More knowing.
                    </h2>
                    <p className="mt-3 text-muted-foreground">Everything you need to understand your spending, and nothing you don't.</p>
                </div>
                <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
                    {FEATURES.map(({ icon: Icon, title, desc, Visual, span }, i) => (
                        <motion.article
                            key={title}
                            initial={{ opacity: 0, y: 14 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true, margin: '-60px' }}
                            transition={{ delay: (i % 3) * 0.06, duration: 0.4 }}
                            className={`flex flex-col rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/40 ${span} ${i === 0 ? 'sm:col-span-2' : ''}`}
                        >
                            <div className="flex items-center gap-2.5">
                                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-light text-primary">
                                    <Icon size={16} />
                                </span>
                                <h3 className="font-display text-lg font-bold leading-tight">{title}</h3>
                            </div>
                            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{desc}</p>
                            <div className="mt-auto">
                                <Visual />
                            </div>
                        </motion.article>
                    ))}
                </div>
            </section>

            {/* Closing call to action */}
            <section className="px-5 pb-20 sm:px-8">
                <div className="relative mx-auto max-w-6xl overflow-hidden rounded-2xl bg-primary px-7 py-12 text-center text-primary-foreground sm:px-12 sm:py-16">
                    <h2 className="relative font-display text-3xl font-bold tracking-tight sm:text-4xl">
                        Your next expense is one sentence away.
                    </h2>
                    <p className="relative mx-auto mt-3 max-w-md text-primary-foreground/85">
                        Set up in under a minute, and see your first report today.
                    </p>
                    <button
                        onClick={start}
                        className="relative mt-8 inline-flex items-center gap-2 rounded-lg bg-white px-6 py-3 text-[15px] font-semibold text-primary transition-colors hover:bg-primary-light"
                    >
                        {user ? 'Open your dashboard' : 'Create your account'} <ArrowRight size={16} />
                    </button>
                </div>
            </section>

            <footer className="border-t border-border">
                <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 text-xs text-muted-foreground sm:px-8">
                    <span className="flex items-center gap-2 font-medium text-foreground">
                        <img src={logoIcon} alt="" className="h-5 w-5 rounded object-contain" /> Expense Tracker
                    </span>
                    <a href="#features" className="hover:text-foreground">Features</a>
                </div>
            </footer>
        </div>
    );
};

export default Home;
