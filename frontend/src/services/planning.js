import { toast } from 'sonner';
import { supabase } from './supabaseClient';
import { todayISODate } from '../lib/dates';

// Budgets, recurring rules, savings goals and accounts. Their tables come from the
// 20261217000000_budgets_recurring_goals_accounts migration: until it runs, every call here
// throws a SetupNeededError, and the screens show "needs a database update" instead of failing.

const MISSING_CODES = new Set(['PGRST205', 'PGRST202', 'PGRST204', '42P01', '42883', '42703']);

export class SetupNeededError extends Error {
    constructor() {
        super('This feature needs a one-time database update.');
        this.setupNeeded = true;
    }
}

export const isSetupNeeded = (err) => Boolean(err?.setupNeeded);

const fail = (error) => {
    if (MISSING_CODES.has(error.code) || /schema cache|does not exist/i.test(error.message || '')) {
        throw new SetupNeededError();
    }
    throw error;
};

const run = async (query) => {
    const { data, error } = await query;
    if (error) fail(error);
    return data;
};

const save = (table, id, fields) => run(
    id
        ? supabase.from(table).update(fields).eq('id', id).select().single()
        : supabase.from(table).insert(fields).select().single(),
);

const remove = (table, id) => run(supabase.from(table).delete().eq('id', id));

// ── Feature availability (cached for the session; cleared after a failure) ──
let available = null;
/** Whether the planning tables exist on this database. Never throws. */
export const planningAvailable = () => {
    available ??= supabase.from('recurring_rules').select('id', { head: true, count: 'exact' }).limit(1)
        .then(({ error }) => {
            if (!error) return true;
            available = null;
            return false;
        });
    return available;
};

// ── Accounts ─────────────────────────────────────────────────────────────────
export const ACCOUNT_KINDS = [
    { id: 'cash', label: 'Cash' },
    { id: 'upi', label: 'UPI' },
    { id: 'card', label: 'Card' },
    { id: 'bank', label: 'Bank' },
];

/** Accounts with their balance: opening balance + income − expenses booked on them. */
export const getMoneyAccounts = () =>
    run(supabase.from('account_balances').select('*').order('created_at'));

export const saveMoneyAccount = (id, fields) => save('accounts', id, fields);
export const deleteMoneyAccount = (id) => remove('accounts', id);

// ── Category budgets ─────────────────────────────────────────────────────────
export const getBudgets = () =>
    run(supabase.from('category_budgets').select('id, category_id, monthly_limit').order('created_at'));

export const saveBudget = (id, fields) => save('category_budgets', id, { ...fields, updated_at: new Date().toISOString() });
export const deleteBudget = (id) => remove('category_budgets', id);

/** Expenses per category between two dates (inclusive): { [categoryId]: total } */
export const getExpenseByCategory = async (from, to) => {
    const totals = {};
    const pageSize = 1000;
    for (let start = 0; ; start += pageSize) {
        const rows = await run(
            supabase.from('transactions').select('category_id, amount')
                .eq('type', 'EXPENSE').gte('date', from).lte('date', to)
                .order('id').range(start, start + pageSize - 1),
        );
        rows.forEach((r) => {
            const key = String(r.category_id ?? 'none');
            totals[key] = (totals[key] || 0) + Number(r.amount);
        });
        if (rows.length < pageSize) return totals;
    }
};

// ── Recurring rules ──────────────────────────────────────────────────────────
export const getRecurringRules = async () => {
    const rows = await run(
        supabase.from('recurring_rules').select('*, categories(name)').order('next_date').order('created_at'),
    );
    return rows.map((r) => ({ ...r, category_name: r.categories?.name ?? null }));
};

export const saveRecurringRule = (id, fields) => save('recurring_rules', id, fields);
export const deleteRecurringRule = (id) => remove('recurring_rules', id);

/** Creates the transactions of every due rule up to `today`. Returns how many were added. */
export const generateDueRecurring = (today) => run(supabase.rpc('generate_due_recurring', { p_today: today }));

/** Adds every due recurring transaction up to today, tells the user and the rest of the app. */
export const runDueRules = async () => {
    const made = await generateDueRecurring(todayISODate());
    if (made > 0) {
        toast.success(`Added ${made} recurring ${made === 1 ? 'transaction' : 'transactions'}`);
        window.dispatchEvent(new CustomEvent('transaction-updated'));
    }
    return made;
};

// ── Savings goals ────────────────────────────────────────────────────────────
export const getGoals = () => run(supabase.from('savings_goals').select('*').order('created_at'));
export const saveGoal = (id, fields) => save('savings_goals', id, fields);
export const deleteGoal = (id) => remove('savings_goals', id);
