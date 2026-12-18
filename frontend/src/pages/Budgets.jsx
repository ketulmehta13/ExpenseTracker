import React, { useMemo, useState } from 'react';
import { Pencil, PiggyBank, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { getCategories } from '../services/api';
import { deleteBudget, getBudgets, getExpenseByCategory, isSetupNeeded, saveBudget } from '../services/planning';
import { useLoad } from '../hooks/useLoad';
import { periodRange } from '../lib/dates';
import { formatCurrency, formatCurrencyWhole } from '../lib/formatters';
import { BUDGET_TONE, budgetStatus } from '../lib/planning';
import CategoryIcon from '../components/CategoryIcon';
import ConfirmModal from '../components/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import Sheet, { Field, inputClass } from '../components/planning/Sheet';
import { IconButton, ListSkeleton, LoadError, PageHeader, SetupNeeded } from '../components/planning/PageStates';

const monthLabel = () => new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

const loadBudgets = async () => {
    const { from, to } = periodRange('this_month');
    const [budgets, categories, spent] = await Promise.all([getBudgets(), getCategories(), getExpenseByCategory(from, to)]);
    return { budgets, categories, spent };
};

const BudgetRow = ({ budget, category, spent, onEdit, onDelete }) => {
    const limit = Number(budget.monthly_limit);
    const { pct, tone, left } = budgetStatus(spent, limit);
    const style = BUDGET_TONE[tone];
    return (
        <li className="rounded-2xl border border-border bg-card shadow-card p-4">
            <div className="flex items-center gap-3">
                <CategoryIcon name={category?.name || ''} className="h-10 w-10 rounded-xl" size={18} />
                <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-foreground">{category?.name || 'Category'}</p>
                        <p className="flex-shrink-0 text-sm text-muted-foreground">
                            <span className="amount font-semibold text-foreground">{formatCurrencyWhole(spent)}</span> of {formatCurrencyWhole(limit)}
                        </p>
                    </div>
                    <div
                        className="mt-2 h-2 overflow-hidden rounded-full bg-budget-track"
                        role="progressbar"
                        aria-label={`${category?.name} budget used`}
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
                    <IconButton label={`Edit ${category?.name} budget`} onClick={onEdit}><Pencil size={15} /></IconButton>
                    <IconButton label={`Delete ${category?.name} budget`} onClick={onDelete} tone="danger"><Trash2 size={15} /></IconButton>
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
    const budgeted = new Set(rows.map((r) => String(r.budget.category_id)));
    const freeCategories = (data?.categories || []).filter((c) => !budgeted.has(String(c.id)) || String(c.id) === String(sheet?.category_id));

    const openNew = () => { setErrors({}); setSheet({ category_id: '', monthly_limit: '' }); };
    const openEdit = (b) => { setErrors({}); setSheet({ id: b.id, category_id: String(b.category_id), monthly_limit: String(b.monthly_limit) }); };

    const submit = async () => {
        const limit = parseFloat(sheet.monthly_limit);
        const errs = {};
        if (!sheet.category_id) errs.category_id = 'Choose a category.';
        if (!(limit > 0)) errs.monthly_limit = 'Enter an amount above zero.';
        setErrors(errs);
        if (Object.keys(errs).length) return;
        setSaving(true);
        try {
            await saveBudget(sheet.id, { category_id: sheet.category_id, monthly_limit: Math.round(limit * 100) / 100 });
            toast.success(sheet.id ? 'Budget updated' : 'Budget added');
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
            await deleteBudget(deleting.budget.id);
            toast.success(`Removed the ${deleting.category?.name || ''} budget`);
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
                subtitle={ready && rows.length ? `${monthLabel()} · ${formatCurrencyWhole(totals.spent)} spent of ${formatCurrencyWhole(totals.limit)}` : 'Monthly limits for the categories you want to watch'}
                actionLabel={ready ? 'Add budget' : undefined}
                onAction={openNew}
            />

            {loading ? <ListSkeleton /> : isSetupNeeded(error) ? <SetupNeeded feature="Budgets" /> : error ? <LoadError onRetry={reload} /> : rows.length === 0 ? (
                <div className="rounded-2xl border border-border bg-card shadow-card">
                    <EmptyState
                        icon={<PiggyBank size={30} />}
                        title="No budgets yet"
                        description="Set a monthly limit for a category, like Food or Shopping, and see how close you are as the month goes."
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
                        {rows.map((r) => (
                            <BudgetRow key={r.budget.id} {...r} onEdit={() => openEdit(r.budget)} onDelete={() => setDeleting(r)} />
                        ))}
                    </ul>
                </>
            )}

            <Sheet
                isOpen={Boolean(sheet)}
                title={sheet?.id ? 'Edit budget' : 'Add budget'}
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
                                onChange={(e) => setSheet({ ...sheet, category_id: e.target.value })}
                                className={inputClass}
                            >
                                <option value="" disabled hidden>Choose a category</option>
                                {freeCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                        </Field>
                        <Field id="budget-limit" label="Monthly limit (₹)" error={errors.monthly_limit}>
                            <input
                                id="budget-limit"
                                type="number"
                                inputMode="decimal"
                                min="1"
                                step="1"
                                placeholder="5000"
                                value={sheet.monthly_limit}
                                onChange={(e) => setSheet({ ...sheet, monthly_limit: e.target.value })}
                                className={inputClass}
                            />
                        </Field>
                    </>
                )}
            </Sheet>

            <ConfirmModal
                isOpen={Boolean(deleting)}
                title={`Delete the ${deleting?.category?.name || ''} budget?`}
                message="Your transactions stay as they are; only the limit is removed."
                confirmLabel="Delete"
                onConfirm={confirmDelete}
                onClose={() => setDeleting(null)}
            />
        </div>
    );
};

export default Budgets;
