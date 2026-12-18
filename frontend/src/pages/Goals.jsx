import React, { useState } from 'react';
import { Pencil, Plus, Target, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { deleteGoal, getGoals, isSetupNeeded, saveGoal } from '../services/planning';
import { useLoad } from '../hooks/useLoad';
import { todayISODate } from '../lib/dates';
import { formatCurrencyWhole, formatDate } from '../lib/formatters';
import { goalPlan, MAX_AMOUNT, TOO_LARGE } from '../lib/planning';
import ConfirmModal from '../components/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import Sheet, { Field, inputClass } from '../components/planning/Sheet';
import { IconButton, ListSkeleton, LoadError, PageHeader, SetupNeeded } from '../components/planning/PageStates';

const EMOJIS = ['🎯', '🏖️', '🏠', '🚗', '💍', '🎓', '💻', '📱', '🛡️', '✈️'];

/** A circular progress ring with the percentage in the middle. */
const ProgressRing = ({ pct, size = 76, stroke = 7, label }) => {
    const radius = (size - stroke) / 2;
    const circumference = 2 * Math.PI * radius;
    const shown = Math.min(100, Math.max(0, pct));
    return (
        <div className="relative flex-shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
            <svg width={size} height={size} className="-rotate-90">
                <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-muted" />
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    strokeWidth={stroke}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference * (1 - shown / 100)}
                    className={`transition-[stroke-dashoffset] duration-300 ${shown >= 100 ? 'stroke-income' : 'stroke-primary'}`}
                />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-foreground">{Math.round(shown)}%</span>
        </div>
    );
};

const GoalCard = ({ goal, onAdd, onEdit, onDelete }) => {
    const target = Number(goal.target_amount);
    const saved = Number(goal.saved_amount);
    const plan = goalPlan(goal);
    const pct = target ? (saved / target) * 100 : 0;
    return (
        <li className="flex flex-col rounded-2xl border border-border bg-card shadow-card p-4">
            <div className="flex items-start gap-4">
                <ProgressRing pct={pct} label={`${goal.name}: ${Math.round(pct)}% saved`} />
                <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold text-foreground">
                        <span className="mr-1.5" aria-hidden="true">{goal.emoji}</span>{goal.name}
                    </p>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                        <span className="amount font-semibold text-foreground">{formatCurrencyWhole(saved)}</span> of {formatCurrencyWhole(target)}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                        {goal.deadline ? `By ${formatDate(goal.deadline)}` : 'No deadline'}
                    </p>
                </div>
            </div>
            <p className={`mt-3 rounded-lg px-3 py-2 text-xs font-medium ${plan.reached ? 'bg-income/10 text-income' : plan.overdue ? 'bg-expense/10 text-expense' : 'bg-muted text-foreground'}`}>
                {plan.reached
                    ? 'Goal reached. Well done!'
                    : plan.overdue
                        ? `The deadline has passed · ${formatCurrencyWhole(plan.remaining)} to go`
                        : plan.perMonth
                            ? `${formatCurrencyWhole(plan.perMonth)}/month needed · ${formatCurrencyWhole(plan.remaining)} to go`
                            : `${formatCurrencyWhole(plan.remaining)} to go`}
            </p>
            <div className="mt-3 flex items-center gap-1">
                {!plan.reached && (
                    <button
                        type="button"
                        onClick={onAdd}
                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-border text-sm font-semibold text-foreground hover:bg-muted lg:min-h-9"
                    >
                        <Plus size={15} /> Add money
                    </button>
                )}
                <div className={plan.reached ? 'ml-auto flex' : 'flex'}>
                    <IconButton label={`Edit ${goal.name}`} onClick={onEdit}><Pencil size={15} /></IconButton>
                    <IconButton label={`Delete ${goal.name}`} onClick={onDelete} tone="danger"><Trash2 size={15} /></IconButton>
                </div>
            </div>
        </li>
    );
};

const Goals = () => {
    const { data: goals, error, loading, reload } = useLoad(getGoals);
    const [sheet, setSheet] = useState(null);
    const [deposit, setDeposit] = useState(null); // { goal, amount }
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(null);

    // Editing a field clears its error message
    const set = (key, value) => {
        setSheet((s) => ({ ...s, [key]: value }));
        setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
    };
    const openNew = () => { setErrors({}); setSheet({ emoji: '🎯', name: '', target_amount: '', saved_amount: '', deadline: '' }); };
    const openEdit = (g) => {
        setErrors({});
        setSheet({ id: g.id, emoji: g.emoji, name: g.name, target_amount: String(g.target_amount), saved_amount: String(g.saved_amount), deadline: g.deadline || '' });
    };

    const submit = async () => {
        const target = parseFloat(sheet.target_amount);
        const saved = sheet.saved_amount === '' ? 0 : parseFloat(sheet.saved_amount);
        const errs = {};
        if (!sheet.name.trim()) errs.name = 'Name your goal, like "Goa trip".';
        if (!(target > 0)) errs.target_amount = 'Enter a target above zero.';
        else if (target > MAX_AMOUNT) errs.target_amount = TOO_LARGE;
        if (!(saved >= 0)) errs.saved_amount = 'Enter zero or more.';
        else if (saved > MAX_AMOUNT) errs.saved_amount = TOO_LARGE;
        if (sheet.deadline && sheet.deadline < todayISODate() && !sheet.id) errs.deadline = 'Pick a date in the future.';
        setErrors(errs);
        if (Object.keys(errs).length) return;
        setSaving(true);
        try {
            await saveGoal(sheet.id, {
                emoji: sheet.emoji || '🎯',
                name: sheet.name.trim(),
                target_amount: Math.round(target * 100) / 100,
                saved_amount: Math.round(saved * 100) / 100,
                deadline: sheet.deadline || null,
            });
            toast.success(sheet.id ? 'Goal updated' : 'Goal added');
            setSheet(null);
            reload();
        } catch (err) {
            toast.error(err.message || 'Could not save the goal.');
        } finally {
            setSaving(false);
        }
    };

    const submitDeposit = async () => {
        const amount = parseFloat(deposit.amount);
        if (!(amount > 0)) { setErrors({ deposit: 'Enter an amount above zero.' }); return; }
        if (Number(deposit.goal.saved_amount) + amount > MAX_AMOUNT) { setErrors({ deposit: TOO_LARGE }); return; }
        setSaving(true);
        try {
            const next = Math.round((Number(deposit.goal.saved_amount) + amount) * 100) / 100;
            await saveGoal(deposit.goal.id, { saved_amount: next });
            toast.success(next >= Number(deposit.goal.target_amount) ? `${deposit.goal.name}: goal reached!` : `Added ${formatCurrencyWhole(amount)} to ${deposit.goal.name}`);
            setDeposit(null);
            reload();
        } catch (err) {
            toast.error(err.message || 'Could not update the goal.');
        } finally {
            setSaving(false);
        }
    };

    const confirmDelete = async () => {
        try {
            await deleteGoal(deleting.id);
            toast.success(`Deleted ${deleting.name}`);
            reload();
        } catch (err) {
            toast.error(err.message || 'Could not delete the goal.');
        } finally {
            setDeleting(null);
        }
    };

    const ready = goals && !error;
    const totalSaved = (goals || []).reduce((s, g) => s + Number(g.saved_amount), 0);
    return (
        <div className="space-y-5 page-enter">
            <PageHeader
                title="Goals"
                subtitle={ready && goals.length ? `${formatCurrencyWhole(totalSaved)} saved across ${goals.length} ${goals.length === 1 ? 'goal' : 'goals'}` : 'Save up for the things that matter'}
                actionLabel={ready ? 'Add goal' : undefined}
                onAction={openNew}
            />

            {loading ? <ListSkeleton /> : isSetupNeeded(error) ? <SetupNeeded feature="Savings goals" /> : error ? <LoadError onRetry={reload} /> : goals.length === 0 ? (
                <div className="rounded-2xl border border-border bg-card shadow-card">
                    <EmptyState
                        icon={<Target size={30} />}
                        title="No goals yet"
                        description="A trip, a new phone or an emergency fund: set a target and a date, and we'll tell you how much to put aside each month."
                        ctaLabel="Add a goal"
                        onCta={openNew}
                    />
                </div>
            ) : (
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {goals.map((g) => (
                        <GoalCard
                            key={g.id}
                            goal={g}
                            onAdd={() => { setErrors({}); setDeposit({ goal: g, amount: '' }); }}
                            onEdit={() => openEdit(g)}
                            onDelete={() => setDeleting(g)}
                        />
                    ))}
                </ul>
            )}

            <Sheet isOpen={Boolean(sheet)} title={sheet?.id ? 'Edit goal' : 'Add goal'} onClose={() => setSheet(null)} onSubmit={submit} saving={saving}>
                {sheet && (
                    <>
                        <fieldset>
                            <legend className="mb-1.5 block text-sm font-medium text-muted-foreground">Icon</legend>
                            <div className="flex flex-wrap gap-1.5">
                                {EMOJIS.map((e) => (
                                    <button
                                        key={e}
                                        type="button"
                                        onClick={() => set('emoji', e)}
                                        aria-label={`Use ${e}`}
                                        aria-pressed={sheet.emoji === e}
                                        className={`flex h-11 w-11 items-center justify-center rounded-lg border text-lg ${sheet.emoji === e ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted'}`}
                                    >
                                        {e}
                                    </button>
                                ))}
                            </div>
                        </fieldset>
                        <Field id="goal-name" label="Name" error={errors.name}>
                            <input id="goal-name" value={sheet.name} onChange={(e) => set('name', e.target.value)} placeholder="Goa trip" maxLength={80} className={inputClass} />
                        </Field>
                        <div className="grid grid-cols-2 gap-3">
                            <Field id="goal-target" label="Target (₹)" error={errors.target_amount}>
                                <input id="goal-target" type="number" inputMode="decimal" min="1" step="1" value={sheet.target_amount} onChange={(e) => set('target_amount', e.target.value)} placeholder="50000" className={inputClass} />
                            </Field>
                            <Field id="goal-saved" label="Saved so far (₹)" error={errors.saved_amount}>
                                <input id="goal-saved" type="number" inputMode="decimal" min="0" step="1" value={sheet.saved_amount} onChange={(e) => set('saved_amount', e.target.value)} placeholder="0" className={inputClass} />
                            </Field>
                        </div>
                        <Field id="goal-deadline" label="Deadline (optional)" error={errors.deadline}>
                            <input id="goal-deadline" type="date" min={todayISODate()} value={sheet.deadline} onChange={(e) => set('deadline', e.target.value)} className={inputClass} />
                        </Field>
                    </>
                )}
            </Sheet>

            <Sheet
                isOpen={Boolean(deposit)}
                title={`Add money to ${deposit?.goal.name || ''}`}
                description={deposit ? `${formatCurrencyWhole(goalPlan(deposit.goal).remaining)} to go` : ''}
                onClose={() => setDeposit(null)}
                onSubmit={submitDeposit}
                submitLabel="Add"
                saving={saving}
            >
                {deposit && (
                    <Field id="goal-deposit" label="Amount (₹)" error={errors.deposit}>
                        <input id="goal-deposit" type="number" inputMode="decimal" min="1" step="1" value={deposit.amount} onChange={(e) => setDeposit({ ...deposit, amount: e.target.value })} placeholder="2000" className={inputClass} />
                    </Field>
                )}
            </Sheet>

            <ConfirmModal
                isOpen={Boolean(deleting)}
                title={`Delete ${deleting?.name || 'this goal'}?`}
                message="The goal and its progress are removed. Your transactions are not affected."
                confirmLabel="Delete"
                onConfirm={confirmDelete}
                onClose={() => setDeleting(null)}
            />
        </div>
    );
};

export default Goals;
