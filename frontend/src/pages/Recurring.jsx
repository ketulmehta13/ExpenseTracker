import React, { useState } from 'react';
import { Pause, Pencil, Play, Repeat, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { getCategories } from '../services/api';
import {
    deleteRecurringRule, getMoneyAccounts, getRecurringRules, isSetupNeeded, runDueRules, saveRecurringRule,
} from '../services/planning';
import { useLoad } from '../hooks/useLoad';
import { parseDate, todayISODate } from '../lib/dates';
import { formatCurrency, formatDate } from '../lib/formatters';
import { describeFrequency, MAX_AMOUNT, TOO_LARGE } from '../lib/planning';
import CategoryIcon from '../components/CategoryIcon';
import ConfirmModal from '../components/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import Sheet, { Field, inputClass } from '../components/planning/Sheet';
import { IconButton, ListSkeleton, LoadError, PageHeader, SetupNeeded } from '../components/planning/PageStates';

const loadRules = async () => {
    const [rules, categories, accounts] = await Promise.all([
        getRecurringRules(),
        getCategories(),
        getMoneyAccounts().catch(() => []),
    ]);
    return { rules, categories, accounts };
};

const emptyRule = () => ({
    title: '', amount: '', type: 'EXPENSE', category_id: '', account_id: '', frequency: 'monthly', next_date: todayISODate(), active: true,
});

const Recurring = () => {
    const { data, error, loading, reload } = useLoad(loadRules);
    const [sheet, setSheet] = useState(null);
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(null);

    const rules = data?.rules || [];
    const accounts = data?.accounts || [];
    const monthlyOut = rules
        .filter((r) => r.active && r.type === 'EXPENSE')
        .reduce((sum, r) => sum + Number(r.amount) * (r.frequency === 'weekly' ? 52 / 12 : 1), 0);

    // Editing a field clears its error message
    const set = (key, value) => {
        setSheet((s) => ({ ...s, [key]: value }));
        setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
    };
    const openNew = () => { setErrors({}); setSheet(emptyRule()); };
    const openEdit = (r) => {
        setErrors({});
        setSheet({
            id: r.id, title: r.title, amount: String(r.amount), type: r.type, frequency: r.frequency, next_date: r.next_date,
            category_id: r.category_id == null ? '' : String(r.category_id), account_id: r.account_id || '', active: r.active,
        });
    };

    const submit = async () => {
        const amount = parseFloat(sheet.amount);
        const errs = {};
        if (!sheet.title.trim()) errs.title = 'Give it a name, like Rent or Netflix.';
        if (!(amount > 0)) errs.amount = 'Enter an amount above zero.';
        else if (amount > MAX_AMOUNT) errs.amount = TOO_LARGE;
        if (!sheet.next_date) errs.next_date = 'Pick the next date.';
        setErrors(errs);
        if (Object.keys(errs).length) return;
        setSaving(true);
        try {
            await saveRecurringRule(sheet.id, {
                title: sheet.title.trim(),
                amount: Math.round(amount * 100) / 100,
                type: sheet.type,
                category_id: sheet.category_id || null,
                account_id: sheet.account_id || null,
                frequency: sheet.frequency,
                anchor_day: parseDate(sheet.next_date).getDate(),
                next_date: sheet.next_date,
                active: sheet.active,
            });
            toast.success(sheet.id ? 'Recurring rule updated' : 'Recurring rule added');
            setSheet(null);
            await runDueRules().catch(() => 0);
            reload();
        } catch (err) {
            toast.error(err.message || 'Could not save the rule.');
        } finally {
            setSaving(false);
        }
    };

    const toggleActive = async (rule) => {
        try {
            await saveRecurringRule(rule.id, { active: !rule.active });
            toast.success(rule.active ? `Paused ${rule.title}` : `Resumed ${rule.title}`);
            if (!rule.active) await runDueRules().catch(() => 0);
            reload();
        } catch (err) {
            toast.error(err.message || 'Could not update the rule.');
        }
    };

    const confirmDelete = async () => {
        try {
            await deleteRecurringRule(deleting.id);
            toast.success(`Deleted ${deleting.title}. Transactions it already added stay.`);
            reload();
        } catch (err) {
            toast.error(err.message || 'Could not delete the rule.');
        } finally {
            setDeleting(null);
        }
    };

    const ready = data && !error;
    return (
        <div className="space-y-5 page-enter">
            <PageHeader
                title="Recurring"
                subtitle={ready && rules.length
                    ? `${rules.filter((r) => r.active).length} active · about ${formatCurrency(monthlyOut)} going out each month`
                    : 'Rent, subscriptions and salary, added for you on time'}
                actionLabel={ready ? 'Add rule' : undefined}
                onAction={openNew}
            />

            {loading ? <ListSkeleton /> : isSetupNeeded(error) ? <SetupNeeded feature="Recurring transactions" /> : error ? <LoadError onRetry={reload} /> : rules.length === 0 ? (
                <div className="rounded-2xl border border-border bg-card shadow-card">
                    <EmptyState
                        icon={<Repeat size={30} />}
                        title="No recurring transactions"
                        description="Add rent, a phone plan or your salary once. Each one is added to your transactions on its date."
                        ctaLabel="Add a recurring rule"
                        onCta={openNew}
                    />
                </div>
            ) : (
                <ul className="space-y-3">
                    {rules.map((r) => (
                        <li key={r.id} className={`rounded-2xl border border-border bg-card shadow-card p-4 ${r.active ? '' : 'opacity-60'}`}>
                            <div className="flex items-center gap-3">
                                <CategoryIcon name={r.category_name || r.title} className="h-10 w-10 rounded-xl" size={18} />
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-baseline justify-between gap-2">
                                        <p className="truncate text-sm font-semibold text-foreground">{r.title}</p>
                                        <p className={`amount flex-shrink-0 text-sm font-bold ${r.type === 'INCOME' ? 'text-income' : 'text-expense'}`}>
                                            {r.type === 'INCOME' ? '+' : '−'}{formatCurrency(r.amount)}
                                        </p>
                                    </div>
                                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                        {describeFrequency(r)}{r.category_name ? ` · ${r.category_name}` : ''}
                                    </p>
                                    <p className="mt-0.5 text-xs font-medium text-foreground">
                                        {r.active ? `Next: ${formatDate(r.next_date)}` : 'Paused'}
                                    </p>
                                </div>
                                <div className="flex flex-shrink-0 items-center">
                                    <IconButton label={r.active ? `Pause ${r.title}` : `Resume ${r.title}`} onClick={() => toggleActive(r)}>
                                        {r.active ? <Pause size={15} /> : <Play size={15} />}
                                    </IconButton>
                                    <IconButton label={`Edit ${r.title}`} onClick={() => openEdit(r)}><Pencil size={15} /></IconButton>
                                    <IconButton label={`Delete ${r.title}`} onClick={() => setDeleting(r)} tone="danger"><Trash2 size={15} /></IconButton>
                                </div>
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            <Sheet
                isOpen={Boolean(sheet)}
                title={sheet?.id ? 'Edit recurring rule' : 'Add recurring rule'}
                description="It's added to your transactions on each date. Past dates are filled in once."
                onClose={() => setSheet(null)}
                onSubmit={submit}
                saving={saving}
            >
                {sheet && (
                    <>
                        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Type">
                            {[['EXPENSE', 'Expense'], ['INCOME', 'Income']].map(([value, label]) => (
                                <button
                                    key={value}
                                    type="button"
                                    role="radio"
                                    aria-checked={sheet.type === value}
                                    onClick={() => set('type', value)}
                                    className={`min-h-11 rounded-lg text-sm font-semibold transition-colors ${sheet.type === value
                                        ? value === 'INCOME' ? 'bg-income text-income-foreground' : 'bg-expense text-expense-foreground'
                                        : 'bg-muted text-muted-foreground hover:text-foreground'}`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                        <Field id="rule-title" label="Name" error={errors.title}>
                            <input id="rule-title" value={sheet.title} onChange={(e) => set('title', e.target.value)} placeholder="Rent" maxLength={100} className={inputClass} />
                        </Field>
                        <div className="grid grid-cols-2 gap-3">
                            <Field id="rule-amount" label="Amount (₹)" error={errors.amount}>
                                <input id="rule-amount" type="number" inputMode="decimal" min="0.01" step="0.01" value={sheet.amount} onChange={(e) => set('amount', e.target.value)} placeholder="15000" className={inputClass} />
                            </Field>
                            <Field id="rule-frequency" label="Repeats">
                                <select id="rule-frequency" value={sheet.frequency} onChange={(e) => set('frequency', e.target.value)} className={inputClass}>
                                    <option value="monthly">Monthly</option>
                                    <option value="weekly">Weekly</option>
                                </select>
                            </Field>
                        </div>
                        <Field id="rule-date" label="Next date" error={errors.next_date} hint={sheet.frequency === 'monthly' ? 'Repeats on this day of every month.' : 'Repeats on this weekday.'}>
                            <input id="rule-date" type="date" value={sheet.next_date} onChange={(e) => set('next_date', e.target.value)} className={inputClass} />
                        </Field>
                        <Field id="rule-category" label="Category">
                            <select id="rule-category" value={sheet.category_id} onChange={(e) => set('category_id', e.target.value)} className={inputClass}>
                                <option value="">No category</option>
                                {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                        </Field>
                        {accounts.length > 0 && (
                            <Field id="rule-account" label="Account">
                                <select id="rule-account" value={sheet.account_id} onChange={(e) => set('account_id', e.target.value)} className={inputClass}>
                                    <option value="">No account</option>
                                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                                </select>
                            </Field>
                        )}
                    </>
                )}
            </Sheet>

            <ConfirmModal
                isOpen={Boolean(deleting)}
                title={`Delete ${deleting?.title || 'this rule'}?`}
                message="No new transactions will be added. The ones already added stay."
                confirmLabel="Delete"
                onConfirm={confirmDelete}
                onClose={() => setDeleting(null)}
            />
        </div>
    );
};

export default Recurring;
