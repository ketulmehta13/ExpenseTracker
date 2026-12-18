import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, TrendingUp, TrendingDown, Loader2, Plus, Sparkles, ScanLine, Receipt } from 'lucide-react';
import { toast } from 'sonner';
import { createTransaction, updateTransaction, getCategories, createCategory } from '../services/api';
import { warnIfOverMonthlyBudget } from '../services/budgetAlert';
import { useAuth } from '../context/AuthContext';
import { todayISODate } from '../lib/dates';
import { suggestCategoryML } from '../services/mlService';
import { ML_ENABLED } from '../lib/features';
import { openReceipt, openReceiptScanner } from '../lib/receipts';
import { getMoneyAccounts, planningAvailable, runDueRules, saveRecurringRule } from '../services/planning';
import { nextOccurrence } from '../lib/planning';
import { parseDate } from '../lib/dates';

/**
 * A category suggestion from the ML service, in the chip's shape. The service checks the
 * user's own history before its model.
 */
async function fetchCategorySuggestion({ title, amount, type }, signal) {
    const suggestion = await suggestCategoryML({ title, amount, type }, signal);
    if (!suggestion) return null;
    return {
        category: suggestion.category_name,
        confidence: suggestion.confidence,
        matchedId: suggestion.category_id ?? null,
        isNew: suggestion.category_id == null,
        source: suggestion.source,
        label: suggestion.label,
        modelVersion: suggestion.model_version,
    };
}

/** Why the chip suggests what it does, so users can judge it */
function suggestionReason(suggestion) {
    if (suggestion.source === 'history') return 'from your history';
    if (suggestion.source === 'model') return `${Math.round(suggestion.confidence * 100)}% sure`;
    return null;
}

/**
 * TransactionModal — shared modal for Add and Edit transactions.
 *
 * Props:
 *   isOpen          — boolean
 *   onClose         — () => void
 *   onSuccess       — () => void  (called after successful save)
 *   defaultType     — 'INCOME' | 'EXPENSE'  (for Add mode)
 *   transaction     — object | null  (if set, opens in Edit mode)
 */
const TransactionModal = ({
    isOpen,
    onClose,
    onSuccess,
    defaultType = 'EXPENSE',
    transaction = null,
    prefill = null,   // { title, amount, date, category_name_hint } from QuickAdd
}) => {
    const { user } = useAuth();
    const isEdit = Boolean(transaction);

    const [categories, setCategories] = useState([]);
    const [catLoading, setCatLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [errors, setErrors] = useState({});

    // Category suggestion state: { category, confidence, isNew, matchedId, source }
    const [aiSuggestion, setAiSuggestion] = useState(null);
    const [aiLoading, setAiLoading] = useState(false);

    // Accounts and recurring rules exist only once the planning migration has run
    const [accounts, setAccounts] = useState([]);
    const [rulesReady, setRulesReady] = useState(false);

    const [form, setForm] = useState({
        type: defaultType,
        title: '',
        amount: '',
        category_id: '',
        date: todayISODate(),
        is_recurring: false,
        account_id: '',
        repeat: 'monthly',
    });

    const firstInputRef = useRef(null);

    // Populate form when editing or when a QuickAdd prefill is provided
    useEffect(() => {
        if (isOpen) {
            if (transaction) {
                setForm({
                    type: transaction.type || defaultType,
                    title: transaction.title || '',
                    amount: transaction.amount?.toString() || '',
                    category_id: transaction.category_id || '',
                    date: transaction.date || todayISODate(),
                    is_recurring: transaction.is_recurring || false,
                    account_id: transaction.account_id || '',
                    repeat: 'monthly',
                });
            } else if (prefill) {
                // QuickAdd pre-fill; category_name_hint is matched once categories have loaded
                setForm({
                    type: defaultType,
                    title: prefill.title || '',
                    amount: prefill.amount || '',
                    category_id: '',
                    date: prefill.date || todayISODate(),
                    is_recurring: false,
                    account_id: '',
                    repeat: 'monthly',
                });
            } else {
                setForm({
                    type: defaultType,
                    title: '',
                    amount: '',
                    category_id: '',
                    date: todayISODate(),
                    is_recurring: false,
                    account_id: '',
                    repeat: 'monthly',
                });
            }
            setErrors({});
            setAiSuggestion(null);
            loadCategories(transaction ? null : prefill?.category_name_hint);
            getMoneyAccounts().then(setAccounts, () => setAccounts([]));
            planningAvailable().then(setRulesReady);
        }
    }, [isOpen, transaction, defaultType, prefill]);

    // Focus first field on open
    useEffect(() => {
        if (isOpen) {
            setTimeout(() => firstInputRef.current?.focus(), 80);
        }
    }, [isOpen]);

    // Escape key
    useEffect(() => {
        if (!isOpen) return;
        const handler = (e) => {
            if (e.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', handler);
        return () => document.removeEventListener('keydown', handler);
    }, [isOpen, onClose]);

    // categoryHint: a category name (e.g. from QuickAdd) to preselect if it exists
    const loadCategories = async (categoryHint) => {
        setCatLoading(true);
        try {
            const data = await getCategories();
            setCategories(data || []);
            const match = categoryHint
                ? (data || []).find((c) => c.name.toLowerCase() === categoryHint.toLowerCase())
                : null;
            if (match) setForm((f) => (f.category_id ? f : { ...f, category_id: match.id }));
        } catch {
            setCategories([]);
        } finally {
            setCatLoading(false);
        }
    };

    const set = (key, value) => {
        setForm((prev) => ({ ...prev, [key]: value }));
        setErrors((prev) => ({ ...prev, [key]: undefined }));
        // If user manually picks a category, dismiss AI suggestion
        if (key === 'category_id') setAiSuggestion(null);
    };

    // Debounced category suggestion: fires 500ms after the user stops typing
    useEffect(() => {
        const title = form.title.trim();
        // Only in Add mode, once a few characters are typed, while no category is picked
        if (!ML_ENABLED || isEdit || !isOpen || title.length < 3 || form.category_id) {
            setAiSuggestion(null);
            return;
        }
        // Each keystroke cancels the previous request, so a slow answer never overwrites a newer one
        const controller = new AbortController();
        const timer = setTimeout(async () => {
            setAiLoading(true);
            const suggestion = await fetchCategorySuggestion(
                { title, amount: form.amount, type: form.type },
                controller.signal,
            );
            if (!controller.signal.aborted) {
                setAiSuggestion(suggestion);
                setAiLoading(false);
            }
        }, 500);
        return () => {
            clearTimeout(timer);
            controller.abort();
            setAiLoading(false);
        };
    }, [isEdit, isOpen, form.title, form.amount, form.type, form.category_id]);

    /** Apply the AI suggested category — create it first if it's new */
    const applyAiSuggestion = async () => {
        if (!aiSuggestion) return;
        if (aiSuggestion.matchedId) {
            set('category_id', aiSuggestion.matchedId);
            setAiSuggestion(null);
            return;
        }
        // Category doesn't exist yet — create it, then apply
        try {
            const newCat = await createCategory({ name: aiSuggestion.category });
            setCategories((prev) => [...prev, newCat].sort((a, b) => a.name.localeCompare(b.name)));
            set('category_id', newCat.id);
            toast.success(`Category "${aiSuggestion.category}" created!`);
        } catch {
            toast.error('Could not create category.');
        }
        setAiSuggestion(null);
    };

    const validate = () => {
        const errs = {};
        if (!form.title.trim()) errs.title = 'Title is required.';
        const amt = parseFloat(form.amount);
        if (!form.amount || isNaN(amt) || amt <= 0)
            errs.amount = 'Enter a valid positive amount.';
        if (!form.date) errs.date = 'Date is required.';
        return errs;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const errs = validate();
        if (Object.keys(errs).length) {
            setErrors(errs);
            return;
        }

        setSubmitting(true);
        try {
            const payload = {
                type: form.type,
                title: form.title.trim(),
                amount: parseFloat(parseFloat(form.amount).toFixed(2)),
                category_id: form.category_id || null,
                date: form.date,
                is_recurring: form.is_recurring,
            };
            // Only sent when accounts exist, so saving still works before the planning migration
            if (accounts.length > 0) payload.account_id = form.account_id || null;

            // A new recurring transaction also gets a rule, which adds the next ones on their dates
            let ruleCreated = false;
            if (!isEdit && form.is_recurring && rulesReady) {
                try {
                    const anchorDay = parseDate(form.date).getDate();
                    const rule = await saveRecurringRule(null, {
                        title: payload.title,
                        amount: payload.amount,
                        type: payload.type,
                        category_id: payload.category_id,
                        account_id: payload.account_id ?? null,
                        frequency: form.repeat,
                        anchor_day: anchorDay,
                        next_date: nextOccurrence(form.date, form.repeat, anchorDay),
                    });
                    payload.recurring_rule_id = rule.id;
                    ruleCreated = true;
                } catch {
                    // The transaction is still saved, just without the rule
                }
            }

            if (isEdit) {
                await updateTransaction(transaction.id, payload);
                toast.success('Transaction updated successfully!');
            } else {
                await createTransaction(user.id, { ...payload, notes: '' });
                toast.success(
                    form.type === 'INCOME'
                        ? '💰 Income added!'
                        : '💸 Expense recorded!'
                );
                if (ruleCreated) {
                    toast.info(`It repeats ${form.repeat === 'weekly' ? 'every week' : 'every month'}. Manage it in Recurring.`);
                    await runDueRules().catch(() => 0);
                }
            }

            if (form.type === 'EXPENSE') warnIfOverMonthlyBudget(user.id);
            onSuccess?.();
            onClose();
        } catch (err) {
            toast.error(err.message || 'Failed to save transaction. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    if (!isOpen) return null;

    const isIncome = form.type === 'INCOME';

    // Portaled to <body> so the overlay always covers the whole viewport, whatever page renders it
    return createPortal(
        <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
            aria-modal="true"
            role="dialog"
            aria-labelledby="tx-modal-title"
        >
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-scrim backdrop-blur-sm"
                onClick={onClose}
            />

            {/* Modal panel */}
            <div className="relative z-10 w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-card border-t sm:border border-border shadow-floating animate-in fade-in slide-in-from-bottom-4 sm:zoom-in-95 duration-300">

                {/* Type toggle header */}
                <div className={`px-5 pt-5 pb-3 ${isIncome ? 'bg-income/10' : 'bg-expense/10'}`}>
                    <div className="flex items-center justify-between mb-3">
                        <h2 id="tx-modal-title" className="font-semibold text-foreground text-lg">
                            {isEdit ? 'Edit Transaction' : isIncome ? '+ Add Income' : '+ Add Expense'}
                        </h2>
                        <div className="flex items-center gap-1">
                            {!isEdit && ML_ENABLED && (
                                <button
                                    type="button"
                                    onClick={() => { onClose(); openReceiptScanner(); }}
                                    className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors"
                                >
                                    <ScanLine size={14} /> Scan a bill
                                </button>
                            )}
                            {isEdit && transaction?.receipt_path && (
                                <button
                                    type="button"
                                    onClick={() => openReceipt(transaction.receipt_path)}
                                    className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors"
                                >
                                    <Receipt size={14} /> View bill
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={onClose}
                                aria-label="Close"
                                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                            >
                                <X size={18} />
                            </button>
                        </div>
                    </div>

                    {/* Type toggle */}
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={() => set('type', 'INCOME')}
                            className={`flex-1 flex items-center justify-center gap-1.5 rounded-xl py-2 text-sm font-semibold transition-all ${
                                isIncome
                                    ? 'bg-income text-income-foreground shadow-sm'
                                    : 'bg-muted text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <TrendingUp size={15} />
                            Income
                        </button>
                        <button
                            type="button"
                            onClick={() => set('type', 'EXPENSE')}
                            className={`flex-1 flex items-center justify-center gap-1.5 rounded-xl py-2 text-sm font-semibold transition-all ${
                                !isIncome
                                    ? 'bg-expense text-expense-foreground shadow-sm'
                                    : 'bg-muted text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <TrendingDown size={15} />
                            Expense
                        </button>
                    </div>
                </div>

                {/* Form body */}
                <form onSubmit={handleSubmit} noValidate className="p-5 space-y-4">

                    {/* Title */}
                    <div>
                        <label htmlFor="tx-title" className="block text-sm font-medium text-foreground mb-1">
                            Title <span className="text-destructive">*</span>
                        </label>
                        <input
                            id="tx-title"
                            ref={firstInputRef}
                            type="text"
                            value={form.title}
                            onChange={(e) => set('title', e.target.value)}
                            placeholder={isIncome ? 'e.g. Freelance payment' : 'e.g. Groceries'}
                            className={`w-full rounded-xl border px-3.5 py-2.5 text-sm bg-background text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 transition ${
                                errors.title
                                    ? 'border-destructive focus:ring-destructive/30'
                                    : 'border-border focus:ring-ring/30 focus:border-ring'
                            }`}
                        />
                        {errors.title && <p className="mt-1 text-xs text-destructive">{errors.title}</p>}

                        {/* AI category suggestion chip */}
                        {(aiLoading || aiSuggestion) && (
                            <div className="mt-1.5 flex items-center gap-1.5">
                                <Sparkles size={11} className="text-primary flex-shrink-0" />
                                {aiLoading ? (
                                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                                        <Loader2 size={10} className="animate-spin" /> Suggesting category…
                                    </span>
                                ) : aiSuggestion ? (
                                    <span className="text-xs text-muted-foreground">
                                        Suggested:{' '}
                                        <button
                                            type="button"
                                            onClick={applyAiSuggestion}
                                            className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2 py-0.5 text-xs font-semibold hover:bg-primary/20 transition-colors"
                                        >
                                            {aiSuggestion.isNew && <Plus size={9} />}
                                            {aiSuggestion.category}
                                        </button>
                                        {suggestionReason(aiSuggestion) && <> · {suggestionReason(aiSuggestion)}</>}
                                        {' '}— {aiSuggestion.isNew ? 'tap to create & use' : 'tap to apply'}
                                        <button
                                            type="button"
                                            onClick={() => setAiSuggestion(null)}
                                            className="ml-1.5 text-muted-foreground/50 hover:text-muted-foreground transition-colors"
                                            aria-label="Dismiss suggestion"
                                        >
                                            <X size={10} />
                                        </button>
                                    </span>
                                ) : null}
                            </div>
                        )}
                    </div>

                    {/* Amount + Date row */}
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label htmlFor="tx-amount" className="block text-sm font-medium text-foreground mb-1">
                                Amount <span className="text-destructive">*</span>
                            </label>
                            <input
                                id="tx-amount"
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={form.amount}
                                onChange={(e) => set('amount', e.target.value)}
                                placeholder="0.00"
                                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm bg-background text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 transition ${
                                    errors.amount
                                        ? 'border-destructive focus:ring-destructive/30'
                                        : 'border-border focus:ring-ring/30 focus:border-ring'
                                }`}
                            />
                            {errors.amount && <p className="mt-1 text-xs text-destructive">{errors.amount}</p>}
                        </div>
                        <div>
                            <label htmlFor="tx-date" className="block text-sm font-medium text-foreground mb-1">
                                Date <span className="text-destructive">*</span>
                            </label>
                            <input
                                id="tx-date"
                                type="date"
                                value={form.date}
                                onChange={(e) => set('date', e.target.value)}
                                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm bg-background text-foreground outline-none focus:ring-2 transition ${
                                    errors.date
                                        ? 'border-destructive focus:ring-destructive/30'
                                        : 'border-border focus:ring-ring/30 focus:border-ring'
                                }`}
                            />
                            {errors.date && <p className="mt-1 text-xs text-destructive">{errors.date}</p>}
                        </div>
                    </div>

                    {/* Category */}
                    <div className="relative">
                        <label htmlFor="tx-category" className="block text-sm font-medium text-foreground mb-1">
                            Category
                        </label>
                        <div className="relative">
                            <select
                                id="tx-category"
                                value={form.category_id}
                                onChange={(e) => set('category_id', e.target.value)}
                                disabled={catLoading}
                                className="w-full rounded-xl border border-border px-3.5 py-2.5 text-sm bg-background text-foreground outline-none focus:ring-2 focus:ring-ring/30 focus:border-ring transition disabled:opacity-50 appearance-none cursor-pointer"
                            >
                                <option value="" disabled hidden>Select a category</option>
                                {categories.map((cat) => (
                                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                                ))}
                            </select>
                            <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">
                                ▼
                            </div>
                        </div>
                    </div>

                    {/* Account (once the user has added accounts) */}
                    {accounts.length > 0 && (
                        <div>
                            <label htmlFor="tx-account" className="block text-sm font-medium text-foreground mb-1">
                                Account
                            </label>
                            <select
                                id="tx-account"
                                value={form.account_id}
                                onChange={(e) => set('account_id', e.target.value)}
                                className="w-full rounded-xl border border-border px-3.5 py-2.5 text-sm bg-background text-foreground outline-none focus:ring-2 focus:ring-ring/30 focus:border-ring transition"
                            >
                                <option value="">No account</option>
                                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                            </select>
                        </div>
                    )}

                    {/* Recurring toggle */}
                    <label className="flex items-center gap-2.5 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            id="tx-recurring"
                            checked={form.is_recurring}
                            onChange={(e) => set('is_recurring', e.target.checked)}
                            className="h-4 w-4 rounded border-border text-primary focus:ring-ring"
                        />
                        <span className="text-sm text-foreground">Mark as recurring transaction</span>
                    </label>
                    {!isEdit && form.is_recurring && rulesReady && (
                        <div className="-mt-1 flex items-center gap-2 pl-6">
                            <label htmlFor="tx-repeat" className="text-sm text-muted-foreground">Repeats</label>
                            <select
                                id="tx-repeat"
                                value={form.repeat}
                                onChange={(e) => set('repeat', e.target.value)}
                                className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring/30"
                            >
                                <option value="monthly">Every month</option>
                                <option value="weekly">Every week</option>
                            </select>
                        </div>
                    )}

                    {/* Action buttons */}
                    <div className="flex gap-3 pt-1">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={submitting}
                            className="flex-1 rounded-xl border border-border py-2.5 text-sm font-semibold text-foreground transition hover:bg-muted disabled:opacity-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className={`flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition disabled:opacity-50 shadow-sm ${
                                isIncome
                                    ? 'bg-income text-income-foreground hover:opacity-90'
                                    : 'bg-expense text-expense-foreground hover:opacity-90'
                            }`}
                        >
                            {submitting ? (
                                <>
                                    <Loader2 size={15} className="animate-spin" />
                                    Saving…
                                </>
                            ) : isEdit ? 'Update' : 'Save'}
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
};

export default TransactionModal;
