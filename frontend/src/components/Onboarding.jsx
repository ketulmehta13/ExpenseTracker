import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Plus, TrendingDown, TrendingUp, X } from 'lucide-react';
import { toast } from 'sonner';
import { countTransactions, createCategory, getCategories, updateProfile } from '../services/api';
import { useAuth } from '../context/AuthContext';
import CategoryIcon from './CategoryIcon';

const NEW_ACCOUNT_DAYS = 14;
const doneKey = (userId) => `et-onboarded:${userId}`;

const inputClass =
    'w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-ring focus:ring-2 focus:ring-ring/30';

/**
 * Three skippable steps for a new account: a monthly budget, a look at the categories, and
 * the first transaction. Shown once per device, only to accounts with no transactions yet.
 */
const Onboarding = ({ onAdd }) => {
    const { user } = useAuth();
    const [open, setOpen] = useState(false);
    const [step, setStep] = useState(0);
    const [budget, setBudget] = useState('');
    const [categories, setCategories] = useState([]);
    const [newCategory, setNewCategory] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!user?.id || localStorage.getItem(doneKey(user.id))) return undefined;
        const ageDays = (Date.now() - new Date(user.created_at).getTime()) / 86400000;
        if (!(ageDays <= NEW_ACCOUNT_DAYS)) return undefined;
        let alive = true;
        countTransactions()
            .then((n) => { if (alive && n === 0) setOpen(true); })
            .catch(() => {});
        getCategories().then((c) => { if (alive) setCategories(c || []); }).catch(() => {});
        return () => { alive = false; };
    }, [user]);

    const finish = () => {
        localStorage.setItem(doneKey(user.id), new Date().toISOString());
        setOpen(false);
    };

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') finish(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    });

    if (!open) return null;

    const saveBudget = async () => {
        const amount = parseFloat(budget);
        if (amount > 0) {
            setBusy(true);
            try {
                await updateProfile(user.id, { monthly_budget: amount });
            } catch {
                toast.error('Could not save the budget. You can set it later in Settings.');
            } finally {
                setBusy(false);
            }
        }
        setStep(1);
    };

    const addCategory = async (e) => {
        e.preventDefault();
        const name = newCategory.trim();
        if (!name) return;
        setBusy(true);
        try {
            const created = await createCategory({ name });
            setCategories((list) => [...list, created].sort((a, b) => a.name.localeCompare(b.name)));
            setNewCategory('');
        } catch (err) {
            toast.error(err.message || 'Could not add the category.');
        } finally {
            setBusy(false);
        }
    };

    const start = (type) => {
        finish();
        onAdd(type);
    };

    const steps = [
        {
            title: 'Set a monthly budget',
            body: (
                <>
                    <p className="text-sm text-muted-foreground">How much do you want to spend in a month? We&apos;ll show how close you are as the month goes on.</p>
                    <label htmlFor="onboarding-budget" className="mt-4 mb-1.5 block text-sm font-medium text-muted-foreground">Monthly budget (₹)</label>
                    <input id="onboarding-budget" type="number" inputMode="decimal" min="1" step="100" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="25000" className={inputClass} />
                </>
            ),
            next: { label: budget ? 'Save and continue' : 'Continue', run: saveBudget },
        },
        {
            title: 'Your categories',
            body: (
                <>
                    <p className="text-sm text-muted-foreground">These are ready to use. Add your own for anything missing.</p>
                    <ul className="mt-3 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                        {categories.map((c) => (
                            <li key={c.id} className="inline-flex items-center gap-1.5 rounded-full border border-border py-1 pl-1 pr-2.5 text-xs font-medium text-foreground">
                                <CategoryIcon name={c.name} className="h-6 w-6 rounded-full" size={12} /> {c.name}
                            </li>
                        ))}
                    </ul>
                    <form onSubmit={addCategory} className="mt-3 flex gap-2">
                        <label htmlFor="onboarding-category" className="sr-only">New category</label>
                        <input id="onboarding-category" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="e.g. Gym" maxLength={50} className={inputClass} />
                        <button type="submit" disabled={busy || !newCategory.trim()} aria-label="Add category" className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg border border-border text-foreground hover:bg-muted disabled:opacity-50">
                            <Plus size={16} />
                        </button>
                    </form>
                </>
            ),
            next: { label: 'Continue', run: () => setStep(2) },
        },
        {
            title: 'Add your first transaction',
            body: (
                <>
                    <p className="text-sm text-muted-foreground">Start with something from today, like lunch or a cab ride.</p>
                    <div className="mt-4 grid grid-cols-2 gap-2">
                        <button type="button" onClick={() => start('EXPENSE')} className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary-hover">
                            <TrendingDown size={16} /> Add an expense
                        </button>
                        <button type="button" onClick={() => start('INCOME')} className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-border text-sm font-semibold text-foreground hover:bg-muted">
                            <TrendingUp size={16} /> Add income
                        </button>
                    </div>
                </>
            ),
            next: null,
        },
    ];
    const current = steps[step];

    return createPortal(
        <div className="fixed inset-0 z-[65] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
            <div className="absolute inset-0 bg-scrim" />
            <div className="relative z-10 w-full rounded-t-2xl border border-border bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-floating animate-in slide-in-from-bottom-4 duration-200 sm:max-w-md sm:rounded-2xl">
                <div className="mb-3 flex items-center justify-between">
                    <p className="text-xs font-semibold text-primary">Step {step + 1} of 3</p>
                    <button type="button" onClick={finish} aria-label="Skip setup" className="flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted">
                        <X size={16} />
                    </button>
                </div>
                <div className="mb-4 flex gap-1.5" aria-hidden="true">
                    {steps.map((s, i) => <span key={s.title} className={`h-1 flex-1 rounded-full ${i <= step ? 'bg-primary' : 'bg-muted'}`} />)}
                </div>
                <h2 id="onboarding-title" className="font-display text-xl font-bold text-foreground">{current.title}</h2>
                <div className="mt-1">{current.body}</div>
                <div className="mt-6 flex items-center gap-2">
                    {step > 0 && (
                        <button type="button" onClick={() => setStep(step - 1)} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground">
                            Back
                        </button>
                    )}
                    <button type="button" onClick={finish} className="ml-auto min-h-11 rounded-lg px-3 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground">
                        Skip
                    </button>
                    {current.next && (
                        <button type="button" onClick={current.next.run} disabled={busy} className="flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">
                            {busy && <Loader2 size={15} className="animate-spin" />} {current.next.label}
                        </button>
                    )}
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default Onboarding;
