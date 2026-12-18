import React, { useMemo, useState } from 'react';
import { Pencil, PiggyBank, Trash2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { getCategories, getProfile, updateProfile } from '../services/api';
import { supabase } from '../services/supabaseClient';
import { deleteBudget, getBudgets, getExpenseByCategory, isSetupNeeded, saveBudget } from '../services/planning';
import { useLoad } from '../hooks/useLoad';
import { periodRange } from '../lib/dates';
import { formatCurrency, formatCurrencyWhole } from '../lib/formatters';
import { BUDGET_TONE, budgetStatus, MAX_AMOUNT, TOO_LARGE } from '../lib/planning';
import CategoryIcon from '../components/CategoryIcon';
import ConfirmModal from '../components/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import Sheet, { Field, inputClass } from '../components/planning/Sheet';
import { IconButton, ListSkeleton, LoadError, PageHeader, SetupNeeded } from '../components/planning/PageStates';

const monthLabel = () => new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

// The overall limit isn't a category: it is the profile's monthly budget (also set in Settings)
const OVERALL = 'overall';

const loadBudgets = async () => {
    const { from, to } = periodRange('this_month');
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    const [budgets, categories, spent, profile] = await Promise.all([
        getBudgets(), getCategories(), getExpenseByCategory(from, to), getProfile(userId),
    ]);
    const totalSpent = Object.values(spent).reduce((sum, v) => sum + v, 0);
    return { budgets, categories, spent, totalSpent, overall: Number(profile?.monthly_budget) || 0, userId };
};

const BudgetRow = ({ budget, category, spent, onEdit, onDelete, overall = false }) => {
    const limit = Number(budget.monthly_limit);
    const name = overall ? 'All spending' : category?.name;
    const { pct, tone, left } = budgetStatus(spent, limit);
    const style = BUDGET_TONE[tone];
    return (
        <li className={`rounded-2xl border bg-card shadow-card p-4 ${overall ? 'border-primary/40 lg:col-span-2' : 'border-border'}`}>
            <div className="flex items-center gap-3">
                {overall ? (
                    <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Wallet size={18} /></div>
                ) : (
                    <CategoryIcon name={category?.name || ''} className="h-10 w-10 rounded-xl" size={18} />
                )}
                <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-foreground">
                            {name || 'Category'}
                            {overall && <span className="ml-2 text-xs font-normal text-muted-foreground">Overall limit</span>}
                        </p>
                        <p className="flex-shrink-0 text-sm text-muted-foreground">
                            <span className="amount font-semibold text-foreground">{formatCurrencyWhole(spent)}</span> of {formatCurrencyWhole(limit)}
                        </p>
                    </div>
                    <div
                        className="mt-2 h-2 overflow-hidden rounded-full bg-budget-track"
                        role="progressbar"
                        aria-label={`${name} budget used`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.min(100, Math.round(pct))}
                    >
                        <div className={`h-full rounded-full transition-all duration-300 ${style.bar}`} style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                    <p className={`mt-1.5 text-xs font-medium ${style.text}`}>
                        {tone === 'over'
                            ? `${formatCurrency(-left)} over · ${Math.round(pct)}%`
                            : `${formatCurrency(left)} left · ${Math.round(pct)}% used`}
                    </p>
                </div>
                <div className="flex flex-shrink-0 items-center">
                    <IconButton label={overall ? 'Edit overall budget' : `Edit ${name} budget`} onClick={onEdit}><Pencil size={15} /></IconButton>
                    <IconButton label={overall ? 'Delete overall budget' : `Delete ${name} budget`} onClick={onDelete} tone="danger"><Trash2 size={15} /></IconButton>
                </div>
            </div>
        </li>
    );
};

const Budgets = () => {
    const { data, error, loading, reload } = useLoad(loadBudgets);
    const [sheet, setSheet] = useState(null); // { id?, category_id, monthly_limit }
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(null);

    const categoriesById = useMemo(
        () => Object.fromEntries((data?.categories || []).map((c) => [String(c.id), c])),
        [data],
    );
    const rows = useMemo(() => (data?.budgets || [])
        .map((b) => ({ budget: b, category: categoriesById[String(b.category_id)], spent: data.spent[String(b.category_id)] || 0 }))
        .sort((a, b) => b.spent / b.budget.monthly_limit - a.spent / a.budget.monthly_limit), [data, categoriesById]);

    const totals = rows.reduce((t, r) => ({ limit: t.limit + Number(r.budget.monthly_limit), spent: t.spent + r.spent }), { limit: 0, spent: 0 });
    const overallLimit = data?.overall || 0;
    const budgeted = new Set(rows.map((r) => String(r.budget.category_id)));
    const freeCategories = (data?.categories || []).filter((c) => !budgeted.has(String(c.id)) || String(c.id) === String(sheet?.category_id));
    const offerOverall = !overallLimit || sheet?.category_id === OVERALL;

    const set = (key, value) => {
        setSheet((s) => ({ ...s, [key]: value }));
        setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
    };
    const openNew = () => { setErrors({}); setSheet({ category_id: overallLimit ? '' : OVERALL, monthly_limit: '' }); };
    const openEdit = (b) => { setErrors({}); setSheet({ id: b.id, category_id: String(b.category_id), monthly_limit: String(b.monthly_limit) }); };
    const openEditOverall = () => { setErrors({}); setSheet({ id: OVERALL, category_id: OVERALL, monthly_limit: String(overallLimit) }); };

    const submit = async () => {
        const limit = parseFloat(sheet.monthly_limit);
        const errs = {};
        if (!sheet.category_id) errs.category_id = 'Choose a category, or All spending.';
        if (!(limit > 0)) errs.monthly_limit = 'Enter an amount above zero.';
        else if (limit > MAX_AMOUNT) errs.monthly_limit = TOO_LARGE;
        setErrors(errs);
        if (Object.keys(errs).length) return;
        setSaving(true);
        try {
            const amount = Math.round(limit * 100) / 100;
            if (sheet.category_id === OVERALL) {
                await updateProfile(data.userId, { monthly_budget: amount });
                toast.success(overallLimit ? 'Overall budget updated' : 'Overall budget set');
            } else {
                await saveBudget(sheet.id, { category_id: sheet.category_id, monthly_limit: amount });
                toast.success(sheet.id ? 'Budget updated' : 'Budget added');
            }
            setSheet(null);
            reload();
        } catch (err) {
            toast.error(/duplicate/i.test(err.message) ? 'That category already has a budget.' : err.message || 'Could not save the budget.');
        } finally {
            setSaving(false);
        }
    };

    const confirmDelete = async () => {
        try {
            if (deleting.overall) {
                await updateProfile(data.userId, { monthly_budget: 0 });
                toast.success('Removed the overall budget');
            } else {
                await deleteBudget(deleting.budget.id);
                toast.success(`Removed the ${deleting.category?.name || ''} budget`);
            }
            reload();
        } catch (err) {
            toast.error(err.message || 'Could not delete the budget.');
        } finally {
            setDeleting(null);
        }
    };

    const ready = data && !error;
    return (
        <div className="space-y-5 page-enter">
            <PageHeader
                title="Budgets"
                subtitle={ready && overallLimit
                    ? `${monthLabel()} · ${formatCurrencyWhole(data.totalSpent)} spent of ${formatCurrencyWhole(overallLimit)}`
                    : ready && rows.length
                        ? `${monthLabel()} · ${formatCurrencyWhole(totals.spent)} spent of ${formatCurrencyWhole(totals.limit)}`
                        : 'A limit for the whole month, and for the categories you want to watch'}
                actionLabel={ready ? 'Add budget' : undefined}
                onAction={openNew}
            />

            {loading ? <ListSkeleton /> : isSetupNeeded(error) ? <SetupNeeded feature="Budgets" /> : error ? <LoadError onRetry={reload} /> : rows.length === 0 && !overallLimit ? (
                <div className="rounded-2xl border border-border bg-card shadow-card">
                    <EmptyState
                        icon={<PiggyBank size={30} />}
                        title="No budgets yet"
                        description="Set a limit for all your spending this month, like ₹20,000, or for a category like Food, and see how close you are as the month goes."
                        ctaLabel="Add a budget"
                        onCta={openNew}
                    />
                </div>
            ) : (
                <>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-hidden="true">
                        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-budget-ok" /> Under 75%</span>
                        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-budget-near" /> 75–100%</span>
                        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-budget-over" /> Over budget</span>
                    </div>
                    <ul className="grid gap-3 lg:grid-cols-2">
                        {overallLimit > 0 && (
                            <BudgetRow
                                overall
                                budget={{ monthly_limit: overallLimit }}
                                spent={data.totalSpent}
                                onEdit={openEditOverall}
                                onDelete={() => setDeleting({ overall: true })}
                            />
                        )}
                        {rows.map((r) => (
                            <BudgetRow key={r.budget.id} {...r} onEdit={() => openEdit(r.budget)} onDelete={() => setDeleting(r)} />
                        ))}
                    </ul>
                </>
            )}

            <Sheet
                isOpen={Boolean(sheet)}
                title={sheet?.id === OVERALL ? 'Edit overall budget' : sheet?.id ? 'Edit budget' : 'Add budget'}
                description="A limit for every month. Spending resets on the 1st."
                onClose={() => setSheet(null)}
                onSubmit={submit}
                saving={saving}
            >
                {sheet && (
                    <>
                        <Field id="budget-category" label="Category" error={errors.category_id}>
                            <select
                                id="budget-category"
                                value={sheet.category_id}
                                disabled={Boolean(sheet.id)}
                                onChange={(e) => set('category_id', e.target.value)}
                                className={inputClass}
                            >
                                <option value="" disabled hidden>Choose a category</option>
                                {offerOverall && <option value={OVERALL}>All spending (overall limit)</option>}
                                {freeCategories.length > 0 && (
                                    <optgroup label="One category">
                                        {freeCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                                    </optgroup>
                                )}
                            </select>
                        </Field>
                        <Field
                            id="budget-limit"
                            label="Monthly limit (₹)"
                            error={errors.monthly_limit}
                            hint={sheet.category_id === OVERALL
                                ? `Everything you spend this month counts${totals.limit ? `; your category budgets add up to ${formatCurrencyWhole(totals.limit)}` : ''}. You'll be warned when you go past it.`
                                : undefined}
                        >
                            <input
                                id="budget-limit"
                                type="number"
                                inputMode="decimal"
                                min="1"
                                step="1"
                                placeholder="5000"
                                value={sheet.monthly_limit}
                                onChange={(e) => set('monthly_limit', e.target.value)}
                                className={inputClass}
                            />
                        </Field>
                    </>
                )}
            </Sheet>

            <ConfirmModal
                isOpen={Boolean(deleting)}
                title={deleting?.overall ? 'Delete the overall budget?' : `Delete the ${deleting?.category?.name || ''} budget?`}
                message="Your transactions stay as they are; only the limit is removed."
                confirmLabel="Delete"
                onConfirm={confirmDelete}
                onClose={() => setDeleting(null)}
            />
        </div>
    );
};

export default Budgets;
