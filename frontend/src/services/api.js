import { supabase } from './supabaseClient';
import { historyCutoffISODate, parseDate } from '../lib/dates';

// ============================================================
// EDGE FUNCTIONS
// ============================================================

/**
 * Invoke a Supabase Edge Function. Functions answer errors with JSON { error },
 * so surface that message instead of the client's generic "non-2xx status" one.
 */
const invokeFunction = async (name, body = {}) => {
    const { data, error } = await supabase.functions.invoke(name, { body });
    if (error) {
        const details = typeof error.context?.json === 'function'
            ? await error.context.json().catch(() => null)
            : null;
        throw new Error(details?.error || error.message);
    }
    if (data?.error) throw new Error(data.error);
    return data;
};

// ============================================================
// AUTH SERVICES (sign-up, sign-in and sign-out live in context/AuthContext.jsx)
// ============================================================

/**
 * Permanently delete the current user's account via the delete-account Edge Function:
 * it cancels any Razorpay subscription first, then deletes the auth user, which
 * cascades to profile, categories, transactions and subscription rows.
 * The caller should then clear the local session.
 */
export const deleteAccount = () => invokeFunction('delete-account');

/**
 * Check whether a username is free before signing up.
 * Returns null if the check itself fails, so signup can still proceed.
 */
export const checkUsernameAvailable = async (username) => {
    const { data, error } = await supabase.rpc('is_username_available', {
        p_username: username.trim().toLowerCase(),
    });
    if (error) {
        console.warn('Username availability check failed:', error.message);
        return null;
    }
    return data;
};

/**
 * Update the current user's password (Supabase handles old-password verification internally via session).
 */
export const authChangePassword = async (newPassword) => {
    const { data, error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
    return data;
};

// ============================================================
// PROFILE SERVICES
// ============================================================

/**
 * Get the current user's profile from the profiles table.
 */
export const getProfile = async (userId) => {
    const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();
    if (error) throw error;
    return data;
};

/**
 * Update the current user's profile.
 */
export const updateProfile = async (userId, updates) => {
    const { data, error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', userId)
        .select()
        .single();
    if (error) throw error;
    // The header reads the name from the auth metadata: keep it in step, so the new
    // name shows everywhere at once (USER_UPDATED refreshes the signed-in user)
    if ('first_name' in updates || 'last_name' in updates) {
        const meta = {};
        if ('first_name' in updates) meta.first_name = updates.first_name;
        if ('last_name' in updates) meta.last_name = updates.last_name;
        const { error: metaError } = await supabase.auth.updateUser({ data: meta });
        if (metaError) console.warn('Profile saved, but the sign-in name did not update:', metaError.message);
        // The header listens for this and shows the new name at once
        window.dispatchEvent(new CustomEvent('profile-updated', { detail: data }));
    }
    return data;
};

// ============================================================
// TRANSACTION SERVICES
// ============================================================

// PostgREST caps every response at the project's "max rows" setting (1000 by default)
const FETCH_PAGE_SIZE = 1000;

/**
 * Get all transactions for the current user, with optional type and historyMonths filter.
 * Joins category name from categories table.
 * Fetches in pages: a single request is silently truncated at the max-rows limit.
 */
export const getTransactions = async (filterType = '', historyMonths = null) => {
    const buildQuery = (withCount) => {
        let query = supabase
            .from('transactions')
            .select('*, categories(name)', withCount ? { count: 'exact' } : undefined)
            .order('date', { ascending: false })
            .order('created_at', { ascending: false })
            // Unique tiebreaker so rows sharing a timestamp aren't skipped between pages
            .order('id', { ascending: false });

        if (filterType) {
            query = query.eq('type', filterType);
        }
        if (historyMonths) {
            query = query.gte('date', historyCutoffISODate(historyMonths));
        }
        return query;
    };

    const rows = [];
    let total = Infinity;
    while (rows.length < total) {
        const { data, count, error } = await buildQuery(rows.length === 0)
            .range(rows.length, rows.length + FETCH_PAGE_SIZE - 1);
        if (error) throw error;
        if (typeof count === 'number') total = count;
        if (!data.length) break;
        rows.push(...data);
    }

    // Flatten category name for frontend compatibility
    return rows.map(t => ({
        ...t,
        category_name: t.categories?.name || null,
    }));
};

// ── Server-side filtering for the Transactions page ─────────────────────────
// Filters: { search, type, categoryId, from, to, min, max, historyMonths }.
// `categories` (the user's list) lets the search also match category names.

/** Text safe inside a PostgREST or() filter: its separators and wildcards are dropped. */
const searchTerm = (text) => String(text || '').replace(/[%*,()\\"]/g, ' ').trim();

const applyTransactionFilters = (query, filters = {}, categories = []) => {
    const { search, type, categoryId, from, to, min, max, historyMonths } = filters;
    if (type) query = query.eq('type', type);
    if (categoryId) query = query.eq('category_id', categoryId);
    // A free plan's history cutoff wins over an earlier From date
    const cutoff = historyMonths ? historyCutoffISODate(historyMonths) : null;
    const start = [from, cutoff].filter(Boolean).sort().pop();
    if (start) query = query.gte('date', start);
    if (to) query = query.lte('date', to);
    if (min !== '' && min != null && !Number.isNaN(Number(min))) query = query.gte('amount', Number(min));
    if (max !== '' && max != null && !Number.isNaN(Number(max))) query = query.lte('amount', Number(max));
    const term = searchTerm(search);
    if (term) {
        const lower = term.toLowerCase();
        const categoryIds = categories.filter((c) => c.name?.toLowerCase().includes(lower)).map((c) => c.id);
        const parts = [`title.ilike.*${term}*`];
        if (categoryIds.length) parts.push(`category_id.in.(${categoryIds.join(',')})`);
        query = query.or(parts.join(','));
    }
    return query;
};

const applySort = (query, sort = {}) => {
    const ascending = sort.dir === 'asc';
    if (sort.by === 'amount') return query.order('amount', { ascending }).order('id', { ascending });
    return query
        .order('date', { ascending })
        .order('created_at', { ascending })
        .order('id', { ascending });
};

const withCategoryName = (t) => ({ ...t, category_name: t.categories?.name || null });

/**
 * One page of the user's transactions matching `filters`, sorted on the server.
 * @returns {Promise<{ rows: object[], count: number }>} count is every matching row
 */
export const getTransactionsPage = async (filters, { page = 1, pageSize = 25, sort } = {}, categories = []) => {
    const fromRow = (page - 1) * pageSize;
    const query = applySort(
        applyTransactionFilters(
            supabase.from('transactions').select('*, categories(name)', { count: 'exact' }),
            filters,
            categories,
        ),
        sort,
    ).range(fromRow, fromRow + pageSize - 1);
    const { data, count, error } = await query;
    if (error) throw error;
    return { rows: data.map(withCategoryName), count: count ?? 0 };
};

/** How many transactions the user has in all (within a free plan's history). */
export const countTransactions = async (historyMonths = null) => {
    let query = supabase.from('transactions').select('id', { count: 'exact', head: true });
    if (historyMonths) query = query.gte('date', historyCutoffISODate(historyMonths));
    const { count, error } = await query;
    if (error) throw error;
    return count ?? 0;
};

/** Read every row of a query in pages: one request is cut off at the max-rows limit. */
const fetchAllPages = async (build) => {
    const rows = [];
    for (let from = 0; ; from += FETCH_PAGE_SIZE) {
        const { data, error } = await build().range(from, from + FETCH_PAGE_SIZE - 1);
        if (error) throw error;
        rows.push(...data);
        if (data.length < FETCH_PAGE_SIZE) return rows;
    }
};

/**
 * Every matching transaction, but only id, title, type and amount: enough for the filtered
 * totals and for "select all matching", and light even at 10,000+ rows.
 */
export const getMatchingTransactionKeys = (filters, categories = []) => fetchAllPages(() =>
    applyTransactionFilters(supabase.from('transactions').select('id,title,type,amount'), filters, categories)
        .order('id', { ascending: true }));

/** Every matching transaction with its category name, sorted, for exports. */
export const getAllMatchingTransactions = async (filters, sort, categories = []) => {
    const rows = await fetchAllPages(() =>
        applySort(applyTransactionFilters(supabase.from('transactions').select('*, categories(name)'), filters, categories), sort));
    return rows.map(withCategoryName);
};

// Bulk requests go in chunks: a long id list would overflow the request URL
const BULK_CHUNK = 200;
const chunks = (list, size = BULK_CHUNK) => {
    const out = [];
    for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
    return out;
};

/** Full rows (with category names) for a list of ids, e.g. to export a selection. */
export const getTransactionsByIds = async (ids) => {
    const rows = [];
    for (const part of chunks(ids)) {
        const { data, error } = await supabase.from('transactions').select('*, categories(name)').in('id', part);
        if (error) throw error;
        rows.push(...data);
    }
    return rows.map(withCategoryName);
};

/**
 * Delete several transactions, 200 at a time, then remove scanned bills nothing uses any more.
 * @returns {Promise<number>} how many rows were deleted
 */
export const deleteTransactions = async (ids) => {
    const paths = new Set();
    let deleted = 0;
    for (const part of chunks(ids)) {
        // select() of every column: receipt_path exists only once the receipts migration ran
        const { data, error } = await supabase.from('transactions').delete().in('id', part).select();
        if (error) throw error;
        deleted += data.length;
        data.forEach((row) => row.receipt_path && paths.add(row.receipt_path));
    }
    for (const path of paths) await removeReceiptIfUnused(path);
    return deleted;
};

/** Move several transactions to one category (null for none), 200 at a time. */
export const updateTransactionsCategory = async (ids, categoryId) => {
    let updated = 0;
    for (const part of chunks(ids)) {
        const { data, error } = await supabase
            .from('transactions')
            .update({ category_id: categoryId || null })
            .in('id', part)
            .select('id');
        if (error) throw error;
        updated += data.length;
    }
    return updated;
};

/**
 * Create a new transaction.
 */
export const createTransaction = async (userId, transactionData) => {
    const { data, error } = await supabase
        .from('transactions')
        .insert({ ...transactionData, user_id: userId })
        .select()
        .single();
    if (error) throw error;
    return data;
};

/**
 * Update an existing transaction.
 */
export const updateTransaction = async (id, transactionData) => {
    const { data, error } = await supabase
        .from('transactions')
        .update(transactionData)
        .eq('id', id)
        .select()
        .single();
    if (error) throw error;
    return data;
};

/**
 * Delete a transaction.
 */
export const deleteTransaction = async (id) => {
    const { data: deleted, error } = await supabase
        .from('transactions')
        .delete()
        .eq('id', id)
        .select();
    if (error) throw error;
    const path = deleted?.[0]?.receipt_path;
    if (path) await removeReceiptIfUnused(path);
};

// ============================================================
// SCANNED BILLS (private storage: receipts/<user id>/...)
// ============================================================

/**
 * Store a scanned bill in the user's private folder.
 * @returns {Promise<string>} its path, for transactions.receipt_path
 */
export const uploadReceipt = async (file) => {
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) throw new Error('Not signed in');
    const extension = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/webp': 'webp' }[file.type] || 'jpg';
    const path = `${userId}/${crypto.randomUUID()}.${extension}`;
    const { error } = await supabase.storage
        .from('receipts')
        .upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false });
    if (error) throw error;
    return path;
};

/** A link to a stored bill that works for one minute. */
export const getReceiptUrl = async (path) => {
    const { data, error } = await supabase.storage.from('receipts').createSignedUrl(path, 60);
    if (error) throw error;
    return data.signedUrl;
};

/** Delete a stored bill once no transaction points at it (a split bill is shared). Best effort. */
const removeReceiptIfUnused = async (path) => {
    try {
        const { count, error } = await supabase
            .from('transactions')
            .select('id', { count: 'exact', head: true })
            .eq('receipt_path', path);
        if (!error && count === 0) await supabase.storage.from('receipts').remove([path]);
    } catch {
        // The transaction is already gone; a leftover file only costs a little storage
    }
};

/**
 * Insert several transactions at once (one bill split by category).
 * Before the receipts migration is applied the database has no receipt_path column:
 * the rows are then saved without the link, and `linked` says so.
 * @returns {Promise<{ rows: object[], linked: boolean }>}
 */
export const createTransactions = async (userId, rows) => {
    const insert = (list) => supabase.from('transactions').insert(list.map((row) => ({ ...row, user_id: userId }))).select();
    let { data, error } = await insert(rows);
    if (error && /receipt_path/.test(error.message || '')) {
        const withoutLink = rows.map((row) => {
            const copy = { ...row };
            delete copy.receipt_path;
            return copy;
        });
        ({ data, error } = await insert(withoutLink));
        if (error) throw error;
        return { rows: data, linked: false };
    }
    if (error) throw error;
    return { rows: data, linked: true };
};

// ============================================================
// CATEGORY SERVICES
// ============================================================

/**
 * Get all categories (user's own + global defaults).
 * RLS policy handles the filtering.
 */
export const getCategories = async () => {
    const { data, error } = await supabase
        .from('categories')
        .select('*')
        .order('name');
    if (error) throw error;
    return data;
};

/**
 * Create a new category owned by the current user.
 * RLS only accepts rows whose user_id is the caller, so it must be sent.
 */
export const createCategory = async ({ name, color, icon }) => {
    const { data: { session } } = await supabase.auth.getSession();
    const { data, error } = await supabase
        .from('categories')
        .insert({ name, color: color || null, icon: icon || null, user_id: session?.user?.id })
        .select()
        .single();
    if (error) throw error;
    return data;
};

/**
 * Update an existing category.
 */
export const updateCategory = async (id, updates) => {
    const { data, error } = await supabase
        .from('categories')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
    if (error) throw error;
    return data;
};

/**
 * Delete a category.
 * Call getTransactionCountByCategory first to check for linked transactions.
 */
export const deleteCategory = async (id) => {
    const { error } = await supabase
        .from('categories')
        .delete()
        .eq('id', id);
    if (error) throw error;
};

/**
 * Get the count of transactions linked to a category.
 */
export const getTransactionCountByCategory = async (categoryId) => {
    const { count, error } = await supabase
        .from('transactions')
        .select('id', { count: 'exact', head: true })
        .eq('category_id', categoryId);
    if (error) throw error;
    return count ?? 0;
};

/**
 * Reassign all transactions from one category to another.
 * Used before deleting a category that has linked transactions.
 */
export const reassignTransactionsCategory = async (oldCategoryId, newCategoryId) => {
    const { error } = await supabase
        .from('transactions')
        .update({ category_id: newCategoryId })
        .eq('category_id', oldCategoryId);
    if (error) throw error;
};

// ============================================================
// SUMMARY / ANALYTICS (Client-side computation)
// ============================================================

/**
 * Compute the dashboard summary (this and last month's totals, budget, category breakdown)
 * from the user's transactions, in the browser.
 */
export const computeSummary = (transactions, monthlyBudget = 0) => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0-indexed

    const prevMonth = currentMonth === 0 ? 11 : currentMonth - 1;
    const prevYear = currentMonth === 0 ? currentYear - 1 : currentYear;

    let curIncome = 0, curExpense = 0;
    let prevIncome = 0, prevExpense = 0;
    const categoryTotals = {};

    transactions.forEach(t => {
        const d = parseDate(t.date);
        const amount = parseFloat(t.amount);
        const tMonth = d.getMonth();
        const tYear = d.getFullYear();

        if (tYear === currentYear && tMonth === currentMonth) {
            if (t.type === 'INCOME') curIncome += amount;
            else curExpense += amount;

            // Category breakdown (expenses only, current month)
            if (t.type === 'EXPENSE') {
                const catName = t.category_name || 'Uncategorized';
                categoryTotals[catName] = (categoryTotals[catName] || 0) + amount;
            }
        } else if (tYear === prevYear && tMonth === prevMonth) {
            if (t.type === 'INCOME') prevIncome += amount;
            else prevExpense += amount;
        }
    });

    const budgetLimit = parseFloat(monthlyBudget) || 0;
    const budgetRemaining = budgetLimit - curExpense;

    // Generate insights text
    let insights = '';
    if (prevExpense > 0) {
        const pctChange = ((curExpense - prevExpense) / prevExpense * 100).toFixed(1);
        if (curExpense > prevExpense) {
            insights = `You spent ${pctChange}% more this month compared to last month.`;
        } else if (curExpense < prevExpense) {
            insights = `Great job! You spent ${Math.abs(pctChange)}% less this month compared to last month.`;
        } else {
            insights = 'Your spending is the same as last month.';
        }
    } else if (curExpense > 0) {
        insights = 'This is your first month tracking expenses. Keep it up!';
    }

    const category_breakdown = Object.entries(categoryTotals).map(([name, total]) => ({
        category__name: name,
        total,
    }));

    return {
        current_month: {
            income: curIncome,
            expense: curExpense,
            balance: curIncome - curExpense,
        },
        previous_month: {
            income: prevIncome,
            expense: prevExpense,
        },
        budget: {
            limit: budgetLimit,
            remaining: budgetRemaining,
            exceeded: budgetLimit > 0 && curExpense > budgetLimit,
        },
        insights,
        category_breakdown,
    };
};

// ============================================================
// CSV EXPORT (Client-side)
// ============================================================

/**
 * Quote a CSV text cell. Values starting with = + - @ would run as formulas when
 * the file is opened in Excel/Sheets, so they are prefixed with an apostrophe.
 */
const csvTextCell = (value) => {
    let text = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
};

/**
 * Generate and download a CSV file from transactions array.
 */
export const exportTransactionsCSV = (transactions) => {

    const headers = ['Date', 'Title', 'Category', 'Type', 'Amount', 'Is Recurring'];
    const rows = transactions.map(t => [
        t.date,
        csvTextCell(t.title),
        csvTextCell(t.category_name),
        t.type,
        t.amount,
        t.is_recurring ? 'Yes' : 'No',
    ]);

    // The byte-order mark makes Excel read the file as UTF-8 (₹, Hindi text, emoji)
    const csv = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'transactions.csv');
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
};

// ============================================================
// SUBSCRIPTION SERVICES
// ============================================================

/**
 * Fetch subscription record for the given user.
 */
export const getSubscription = async (userId) => {
    const { data, error } = await supabase
        .from('subscriptions')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

    if (error) throw error;
    return data;
};

/**
 * Call razorpay-checkout Edge Function to create a subscription and get subscriptionId + keyId.
 */
export const createCheckoutSubscription = (plan = 'monthly') => invokeFunction('razorpay-checkout', { plan });

/**
 * Call razorpay-cancel Edge Function to cancel subscription at cycle end.
 */
export const cancelSubscription = () => invokeFunction('razorpay-cancel');

/**
 * Call check-plan Edge Function for server-side verification of features and limits.
 */
export const checkUserPlan = () => invokeFunction('check-plan');
