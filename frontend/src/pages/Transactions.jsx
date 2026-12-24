import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Plus, Pencil, Trash2, Filter, Download, FileText,
    Search, ChevronUp, ChevronDown, ChevronLeft, ChevronRight,
    ReceiptText, X, Crown, Lock, ScanLine, Receipt, Check, RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import {
    getTransactionsPage, countTransactions, getMatchingTransactionKeys, getAllMatchingTransactions,
    getTransactionsByIds, deleteTransaction, deleteTransactions, updateTransactionsCategory,
    getCategories, exportTransactionsCSV,
} from '../services/api';
import { usePlan } from '../context/PlanContext';
import { formatCurrency, formatDate } from '../lib/formatters';
import { SkeletonTable } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import TransactionModal from '../components/TransactionModal';
import ConfirmModal from '../components/ConfirmModal';
import UnusualSpendingBadge from '../components/UnusualSpendingBadge';
import CategoryIcon from '../components/CategoryIcon';
import BulkActionBar from '../components/transactions/BulkActionBar';
import BulkCategorySheet from '../components/transactions/BulkCategorySheet';
import { categoryColor } from '../lib/categories';
import { getInsights } from '../services/mlService';
import { ML_ENABLED } from '../lib/features';
import { PERIODS, periodRange, todayISODate } from '../lib/dates';
import { openReceipt, openReceiptScanner } from '../lib/receipts';
import { useTransactionFilters } from '../hooks/useTransactionFilters';

const PAGE_SIZE = 25;
const UNDO_MS = 6000;
const LONG_PRESS_MS = 450;

const QUICK_PERIODS = PERIODS.filter((p) =>
    ['all', 'this_week', 'last_week', 'this_month', 'last_month', 'this_year'].includes(p.id));

// Rows deleted while their Undo toast is still showing. Module-level, so they stay hidden if
// the page is left and opened again before the delete is sent.
const pendingDeletes = new Set();

const SortIcon = ({ column, sortBy, sortDir }) => {
    if (sortBy !== column) return <span className="inline-block w-3.5 opacity-30">↕</span>;
    return sortDir === 'asc' ? <ChevronUp size={13} className="inline text-primary" /> : <ChevronDown size={13} className="inline text-primary" />;
};

const keyOf = (t) => String(t.id);
const sumAmounts = (items) => items.reduce((s, t) => s + (Number(t.amount) || 0), 0);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A checkbox that can show "some selected" (indeterminate), which has no HTML attribute. */
// It reacts to the click itself: React's change event doesn't say whether Shift was held.
const Checkbox = ({ checked, indeterminate = false, onToggle, label, className = '' }) => {
    const ref = useRef(null);
    useEffect(() => { if (ref.current) ref.current.indeterminate = indeterminate && !checked; }, [indeterminate, checked]);
    return (
        // The label gives the small box a 44px touch area; a tap on it reaches the checkbox
        <label className="hit-area inline-flex cursor-pointer items-center">
            <input
                ref={ref}
                type="checkbox"
                checked={checked}
                onChange={() => {}}
                onClick={(e) => onToggle(e.shiftKey)}
                aria-label={label}
                className={`h-4 w-4 cursor-pointer rounded accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${className}`}
            />
        </label>
    );
};

const Transactions = () => {
    const { isPro, historyMonths } = usePlan();
    const navigate = useNavigate();
    const { filters, sort, page, update, clear, hasActiveFilters } = useTransactionFilters();
    const filterKey = JSON.stringify(filters);

    const [categories, setCategories] = useState(null); // null until loaded: search needs their names
    const [reloadKey, setReloadKey] = useState(0);
    const reload = useCallback(() => setReloadKey((k) => k + 1), []);

    // What the server returned, tagged with the request it answers, so a slow old response
    // never overwrites a newer one and "loading" needs no extra state
    const requestKey = JSON.stringify([filterKey, sort.by, sort.dir, page, historyMonths, reloadKey]);
    const [result, setResult] = useState({ key: null, rows: [], count: 0, total: 0, error: null });
    const [keys, setKeys] = useState({ key: null, list: [] }); // every matching row: id, title, type, amount

    const [pending, setPending] = useState(() => new Set(pendingDeletes)); // deletes waiting on Undo
    const [gone, setGone] = useState(() => new Set());                      // deleted on the server
    const [unusualIds, setUnusualIds] = useState(() => new Set());

    // Selection belongs to one set of filters: changing a filter starts a new, empty one
    const [selection, setSelection] = useState({ key: filterKey, map: new Map() });
    const selected = selection.key === filterKey ? selection.map : new Map();
    const lastClicked = useRef(null);

    const [searchText, setSearchText] = useState(filters.search);
    const [showFilters, setShowFilters] = useState(false);
    const [txModal, setTxModal] = useState({ open: false, transaction: null, type: 'EXPENSE' });
    const [deleteModal, setDeleteModal] = useState({ open: false, id: null, title: '' });
    const [deleting, setDeleting] = useState(false);
    const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
    const [bulkCategoryOpen, setBulkCategoryOpen] = useState(false);
    const [bulkBusy, setBulkBusy] = useState(false);

    /* ── Loading ── */
    useEffect(() => {
        getCategories().then(setCategories).catch(() => setCategories([]));
    }, [reloadKey]);

    useEffect(() => {
        if (categories === null) return undefined;
        let cancelled = false;
        const query = { ...JSON.parse(filterKey), historyMonths };
        Promise.all([
            getTransactionsPage(query, { page, pageSize: PAGE_SIZE, sort: { by: sort.by, dir: sort.dir } }, categories),
            countTransactions(historyMonths),
        ])
            .then(([{ rows, count }, total]) => {
                if (!cancelled) setResult({ key: requestKey, rows, count, total, error: null });
            })
            .catch((error) => {
                console.error('Failed to load transactions', error);
                if (!cancelled) setResult((previous) => ({ ...previous, key: requestKey, error }));
            });
        return () => { cancelled = true; };
    }, [requestKey, filterKey, sort.by, sort.dir, page, historyMonths, categories]);

    // The light list behind the totals and "select all matching"
    useEffect(() => {
        if (categories === null) return undefined;
        let cancelled = false;
        getMatchingTransactionKeys({ ...JSON.parse(filterKey), historyMonths }, categories)
            .then((list) => { if (!cancelled) setKeys({ key: filterKey, list }); })
            .catch((error) => console.warn('Could not load the totals', error));
        return () => { cancelled = true; };
    }, [filterKey, historyMonths, categories, reloadKey]);

    useEffect(() => {
        const handler = () => reload();
        window.addEventListener('transaction-updated', handler);
        return () => window.removeEventListener('transaction-updated', handler);
    }, [reload]);

    useEffect(() => {
        if (!ML_ENABLED) return undefined;
        const controller = new AbortController();
        getInsights(todayISODate(), controller.signal).then((insights) => {
            if (insights && !controller.signal.aborted) {
                setUnusualIds(new Set(insights.unusual.map((p) => String(p.transaction_id))));
            }
        });
        return () => controller.abort();
    }, [reloadKey]);

    // The search box updates the URL a moment after typing stops
    useEffect(() => {
        if (searchText === filters.search) return undefined;
        const t = setTimeout(() => update({ search: searchText.trim() ? searchText : '' }), 250);
        return () => clearTimeout(t);
    }, [searchText, filters.search, update]);

    /* ── What is on screen ── */
    const hidden = useMemo(() => new Set([...pending, ...gone]), [pending, gone]);
    const rows = result.rows.filter((t) => !hidden.has(keyOf(t)));
    const keysCurrent = keys.key === filterKey;
    const matchingKeys = useMemo(
        () => (keysCurrent ? keys.list.filter((k) => !hidden.has(keyOf(k))) : null),
        [keysCurrent, keys.list, hidden],
    );
    const pendingInView = keysCurrent ? keys.list.filter((k) => pending.has(keyOf(k))).length : 0;
    const matchingCount = Math.max(0, result.count - pendingInView);
    const totalCount = Math.max(0, result.total - pending.size);
    const totalPages = Math.max(1, Math.ceil(matchingCount / PAGE_SIZE));
    const initialLoading = result.key === null;
    const loadFailed = Boolean(result.error) && result.key === requestKey;
    const refreshing = !initialLoading && result.key !== requestKey;

    const totals = useMemo(() => (matchingKeys ?? []).reduce((sum, t) => {
        sum[t.type === 'INCOME' ? 'income' : 'expense'] += Number(t.amount) || 0;
        return sum;
    }, { income: 0, expense: 0 }), [matchingKeys]);

    // A page past the end (after deleting its last rows): go to the last page
    useEffect(() => {
        if (!refreshing && !initialLoading && page > totalPages) update({ page: totalPages });
    }, [refreshing, initialLoading, page, totalPages, update]);

    /* ── Selection ── */
    const changeSelection = useCallback((change) => {
        setSelection((previous) => {
            const map = new Map(previous.key === filterKey ? previous.map : undefined);
            change(map);
            return { key: filterKey, map };
        });
    }, [filterKey]);
    const clearSelection = useCallback(() => setSelection({ key: filterKey, map: new Map() }), [filterKey]);

    const entry = (t) => ({ title: t.title, type: t.type, amount: Number(t.amount) || 0 });

    const toggleRow = (t, index, shiftKey = false) => {
        const select = !selected.has(keyOf(t));
        // Shift+click sets every row between the last clicked one and this one. The range is
        // worked out now: the state updater runs later, after lastClicked has moved on.
        const anchor = shiftKey && lastClicked.current !== null ? lastClicked.current : index;
        const range = rows.slice(Math.min(anchor, index), Math.max(anchor, index) + 1);
        changeSelection((map) => range.forEach((row) => (select ? map.set(keyOf(row), entry(row)) : map.delete(keyOf(row)))));
        lastClicked.current = index;
    };

    const pageSelectedCount = rows.filter((t) => selected.has(keyOf(t))).length;
    const allPageSelected = rows.length > 0 && pageSelectedCount === rows.length;
    const togglePage = () => changeSelection((map) => rows.forEach((t) => (
        allPageSelected ? map.delete(keyOf(t)) : map.set(keyOf(t), entry(t)))));

    const selectAllMatching = async () => {
        try {
            const list = matchingKeys ?? (await getMatchingTransactionKeys({ ...filters, historyMonths }, categories ?? []))
                .filter((k) => !hidden.has(keyOf(k)));
            changeSelection((map) => list.forEach((k) => map.set(keyOf(k), entry(k))));
        } catch {
            toast.error('Could not select every matching transaction. Please try again.');
        }
    };

    const selectedCount = selected.size;
    const selectedTotal = sumAmounts([...selected.values()]);
    const selectionMode = selectedCount > 0;

    // Escape clears the selection (dialogs handle their own Escape first)
    useEffect(() => {
        if (!selectionMode || bulkDeleteOpen || bulkCategoryOpen || txModal.open || deleteModal.open) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') clearSelection(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [selectionMode, bulkDeleteOpen, bulkCategoryOpen, txModal.open, deleteModal.open, clearSelection]);

    /* ── Long press on phones: enter selection mode; then a tap toggles ── */
    const press = useRef({ timer: null, x: 0, y: 0, fired: false });
    const pressHandlers = (t, index) => ({
        onPointerDown: (e) => {
            const p = press.current;
            p.fired = false;
            p.x = e.clientX;
            p.y = e.clientY;
            clearTimeout(p.timer);
            p.timer = setTimeout(() => {
                p.fired = true;
                navigator.vibrate?.(15);
                toggleRow(t, index);
            }, LONG_PRESS_MS);
        },
        onPointerMove: (e) => {
            const p = press.current;
            if (Math.abs(e.clientX - p.x) > 10 || Math.abs(e.clientY - p.y) > 10) clearTimeout(p.timer);
        },
        onPointerUp: () => clearTimeout(press.current.timer),
        onPointerCancel: () => clearTimeout(press.current.timer),
        onContextMenu: (e) => { if (press.current.fired || selectionMode) e.preventDefault(); },
        onClick: (e) => {
            if (press.current.fired) { press.current.fired = false; return; }
            if (selectionMode && !e.target.closest('button')) toggleRow(t, index);
        },
    });

    /* ── Single delete (unchanged flow: confirm, then delete) ── */
    const handleDeleteConfirm = async () => {
        setDeleting(true);
        try {
            await deleteTransaction(deleteModal.id);
            toast.success(`"${deleteModal.title}" deleted.`);
            reload();
        } catch {
            toast.error('Failed to delete transaction.');
        } finally {
            setDeleting(false);
            setDeleteModal({ open: false, id: null, title: '' });
        }
    };

    /* ── Bulk delete: hide now, send after the Undo window ── */
    const confirmBulkDelete = () => {
        const ids = [...selected.keys()];
        const count = ids.length;
        setBulkDeleteOpen(false);
        clearSelection();
        ids.forEach((id) => pendingDeletes.add(id));
        setPending((previous) => new Set([...previous, ...ids]));

        const restore = () => {
            ids.forEach((id) => pendingDeletes.delete(id));
            setPending((previous) => new Set([...previous].filter((id) => !ids.includes(id))));
        };
        const timer = setTimeout(async () => {
            try {
                await deleteTransactions(ids);
                setGone((previous) => new Set([...previous, ...ids]));
                restore();
                reload();
                window.dispatchEvent(new CustomEvent('transaction-updated'));
            } catch (error) {
                console.error('Bulk delete failed', error);
                restore();
                toast.error(`Could not delete ${plural(count, 'transaction')}. They are back in the list.`);
            }
        }, UNDO_MS);

        toast(`Deleted ${plural(count, 'transaction')}`, {
            duration: UNDO_MS,
            action: {
                label: 'Undo',
                onClick: () => {
                    clearTimeout(timer);
                    restore();
                    toast.success(`Restored ${plural(count, 'transaction')}`);
                },
            },
        });
    };

    const applyBulkCategory = async (categoryId) => {
        const ids = [...selected.keys()];
        const target = categoryId === 'none' ? null : categoryId;
        const name = categories?.find((c) => String(c.id) === String(categoryId))?.name;
        setBulkBusy(true);
        try {
            await updateTransactionsCategory(ids, target);
            toast.success(`Moved ${plural(ids.length, 'transaction')} to ${name || 'no category'}`);
            setBulkCategoryOpen(false);
            clearSelection();
            reload();
            window.dispatchEvent(new CustomEvent('transaction-updated'));
        } catch (error) {
            console.error('Bulk category change failed', error);
            toast.error('Could not change the category. Please try again.');
        } finally {
            setBulkBusy(false);
        }
    };

    /* ── Export ── */
    const requirePro = (what) => {
        if (isPro) return true;
        toast.error(`${what} export is a Pro feature. Upgrade to Pro to export your data!`);
        navigate('/dashboard/upgrade');
        return false;
    };

    const exportSelected = async () => {
        if (!requirePro('CSV')) return;
        setBulkBusy(true);
        try {
            const ids = [...selected.keys()];
            const onPage = rows.filter((t) => selected.has(keyOf(t)));
            const list = onPage.length === ids.length ? onPage : await getTransactionsByIds(ids);
            exportTransactionsCSV(list);
            toast.success(`Exported ${plural(list.length, 'transaction')} to CSV`);
        } catch {
            toast.error('Could not export the selection. Please try again.');
        } finally {
            setBulkBusy(false);
        }
    };

    const loadFilteredForExport = () => getAllMatchingTransactions({ ...filters, historyMonths }, sort, categories ?? [])
        .then((list) => list.filter((t) => !hidden.has(keyOf(t))));

    const handleExportCSV = async () => {
        if (!requirePro('CSV')) return;
        try {
            exportTransactionsCSV(await loadFilteredForExport());
            toast.success('CSV exported!');
        } catch {
            toast.error('Could not export the CSV. Please try again.');
        }
    };

    const handleExportPDF = async () => {
        if (!requirePro('PDF')) return;
        try {
            const [{ exportTransactionsPDF }, list] = await Promise.all([import('../lib/exportPdf'), loadFilteredForExport()]);
            await exportTransactionsPDF(list);
            toast.success('PDF exported!');
        } catch (err) {
            console.error('PDF export failed:', err);
            toast.error('Could not generate the PDF. Please try again.');
        }
    };

    /* ── Filters ── */
    const handleSort = (column) => {
        if (sort.by === column) update({ sortDir: sort.dir === 'asc' ? 'desc' : 'asc' });
        else update({ sortBy: column === 'date' ? '' : column, sortDir: '' });
    };

    const clearFilters = () => {
        setSearchText('');
        clear();
    };

    // A quick period just fills in the From/To dates, so it combines with the other filters
    const applyPeriod = (id) => {
        const { from, to } = periodRange(id);
        update({ from: from ?? '', to: to ?? '' });
    };
    const activePeriod = QUICK_PERIODS.find((p) => {
        const { from, to } = periodRange(p.id);
        return (from ?? '') === filters.from && (to ?? '') === filters.to;
    })?.id;

    const selectClass = 'w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring/30';
    const iconButton = 'flex items-center justify-center rounded-lg text-muted-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

    return (
        <div className={`space-y-5 page-enter ${selectionMode ? 'pb-28 lg:pb-20' : ''}`}>
            {/* Free Tier History Limit Banner */}
            {!isPro && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-3.5 rounded-2xl bg-primary/5 border border-primary/15 gap-3">
                    <div className="flex items-center gap-2.5 text-xs text-foreground">
                        <ReceiptText size={15} className="text-primary flex-shrink-0" />
                        <span>
                            Free Plan: Showing transactions from the <strong>last 3 months</strong>.
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => navigate('/dashboard/upgrade')}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                        <Crown size={12} />
                        Unlock all-time history with Pro →
                    </button>
                </div>
            )}

            {/* ── Page header ── */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="font-display text-3xl font-bold text-foreground">Transactions</h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                        {initialLoading ? 'Loading…' : `${matchingCount} of ${totalCount} transactions`}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setTxModal({ open: true, transaction: null, type: 'EXPENSE' })}
                        className="flex flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-xl bg-primary px-4 min-h-11 lg:min-h-9 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover transition whitespace-nowrap"
                    >
                        <Plus size={14} /> Add Transaction
                    </button>
                    {ML_ENABLED && (
                        <button
                            onClick={openReceiptScanner}
                            className="flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-3 min-h-11 lg:min-h-9 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors whitespace-nowrap"
                        >
                            <ScanLine size={13} /> Scan bill
                        </button>
                    )}
                    <button
                        onClick={handleExportCSV}
                        className="flex items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3 min-h-11 min-w-11 lg:min-h-9 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
                        title={!isPro ? 'Pro Feature: Export as CSV' : 'Export CSV'}
                        aria-label="CSV"
                    >
                        {!isPro ? <Lock size={12} className="text-muted-foreground" /> : <Download size={13} />}
                        <span className="hidden sm:inline">CSV</span>
                    </button>
                    <button
                        onClick={handleExportPDF}
                        className="flex items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3 min-h-11 min-w-11 lg:min-h-9 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
                        title={!isPro ? 'Pro Feature: Export as PDF' : 'Export PDF'}
                        aria-label="PDF"
                    >
                        {!isPro ? <Lock size={12} className="text-muted-foreground" /> : <FileText size={13} />}
                        <span className="hidden sm:inline">PDF</span>
                    </button>
                </div>
            </div>

            {/* ── Search + filter bar ── */}
            <div className="flex flex-col gap-3">
                <div className="flex gap-2">
                    <div className="relative flex-1">
                        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <input
                            type="search"
                            value={searchText}
                            onChange={(e) => setSearchText(e.target.value)}
                            placeholder="Search transactions…"
                            aria-label="Search transactions"
                            className="w-full rounded-xl border border-border bg-card pl-9 pr-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-ring/30 focus:border-ring transition"
                        />
                    </div>
                    <button
                        onClick={() => setShowFilters((v) => !v)}
                        aria-expanded={showFilters}
                        className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors ${showFilters || hasActiveFilters
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border bg-card text-muted-foreground hover:text-foreground'
                            }`}
                    >
                        <Filter size={15} />
                        Filters
                        {hasActiveFilters && (
                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground">
                                !
                            </span>
                        )}
                    </button>
                    {hasActiveFilters && (
                        <button
                            onClick={clearFilters}
                            className="flex items-center gap-1 rounded-xl border border-border px-3 py-2.5 text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                        >
                            <X size={14} />
                            Clear
                        </button>
                    )}
                </div>

                {/* ── Quick periods, and what was spent and earned in the filtered list ── */}
                <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
                    <div className="flex min-w-0 gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1">
                        {QUICK_PERIODS.map((p) => (
                            <button
                                key={p.id}
                                type="button"
                                onClick={() => applyPeriod(p.id)}
                                aria-pressed={activePeriod === p.id}
                                className={`shrink-0 min-h-11 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors lg:min-h-0 ${activePeriod === p.id
                                    ? 'bg-primary text-primary-foreground shadow-sm'
                                    : 'bg-muted text-muted-foreground hover:text-foreground'
                                    }`}
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>
                    {matchingKeys && (
                        <p className="text-xs text-muted-foreground whitespace-nowrap">
                            Spent <span className="amount font-semibold text-expense">{formatCurrency(totals.expense)}</span>
                            <span className="mx-1.5">·</span>
                            Earned <span className="amount font-semibold text-income">{formatCurrency(totals.income)}</span>
                        </p>
                    )}
                </div>

                {showFilters && (
                    <div className="rounded-2xl border border-border bg-card shadow-card p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 animate-in fade-in slide-in-from-top-2 duration-200">
                        <div>
                            <label htmlFor="f-type" className="block text-xs font-medium text-muted-foreground mb-1">Type</label>
                            <select id="f-type" value={filters.type} onChange={(e) => update({ type: e.target.value })} className={selectClass}>
                                <option value="">All</option>
                                <option value="INCOME">Income</option>
                                <option value="EXPENSE">Expense</option>
                            </select>
                        </div>
                        <div>
                            <label htmlFor="f-category" className="block text-xs font-medium text-muted-foreground mb-1">Category</label>
                            <select id="f-category" value={filters.categoryId} onChange={(e) => update({ categoryId: e.target.value })} className={selectClass}>
                                <option value="">All categories</option>
                                {(categories ?? []).map((c) => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label htmlFor="f-from" className="block text-xs font-medium text-muted-foreground mb-1">From date</label>
                            <input id="f-from" type="date" value={filters.from} onChange={(e) => update({ from: e.target.value })} className={selectClass} />
                        </div>
                        <div>
                            <label htmlFor="f-to" className="block text-xs font-medium text-muted-foreground mb-1">To date</label>
                            <input id="f-to" type="date" value={filters.to} onChange={(e) => update({ to: e.target.value })} className={selectClass} />
                        </div>
                        <div>
                            <label htmlFor="f-min" className="block text-xs font-medium text-muted-foreground mb-1">Min amount</label>
                            <input id="f-min" type="number" min="0" value={filters.min} onChange={(e) => update({ min: e.target.value })} placeholder="0" className={selectClass} />
                        </div>
                        <div>
                            <label htmlFor="f-max" className="block text-xs font-medium text-muted-foreground mb-1">Max amount</label>
                            <input id="f-max" type="number" min="0" value={filters.max} onChange={(e) => update({ max: e.target.value })} placeholder="∞" className={selectClass} />
                        </div>
                    </div>
                )}
            </div>

            {/* ── "All on this page selected" banner ── */}
            {allPageSelected && matchingCount > rows.length && (
                <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-xl bg-primary-light px-4 py-2.5 text-sm text-foreground" role="status">
                    {selectedCount >= matchingCount ? (
                        <>
                            <span>All {matchingCount} matching transactions selected.</span>
                            <button type="button" onClick={clearSelection} className="font-semibold text-primary hover:underline">Clear selection</button>
                        </>
                    ) : (
                        <>
                            <span>All {rows.length} on this page selected.</span>
                            <button type="button" onClick={selectAllMatching} className="font-semibold text-primary hover:underline">
                                Select all {matchingCount} matching?
                            </button>
                        </>
                    )}
                </div>
            )}

            {/* ── List ── */}
            {initialLoading ? (
                <SkeletonTable rows={8} />
            ) : loadFailed && rows.length === 0 ? (
                <div className="flex flex-col items-center rounded-2xl border border-border bg-card shadow-card px-6 py-14 text-center" role="alert">
                    <p className="text-base font-semibold text-foreground">Couldn't load your transactions</p>
                    <p className="mt-1 max-w-xs text-sm text-muted-foreground">Check your connection and try again.</p>
                    <button type="button" onClick={reload} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover">
                        <RefreshCw size={15} /> Retry
                    </button>
                </div>
            ) : rows.length === 0 && !refreshing ? (
                <EmptyState
                    icon={<ReceiptText size={32} />}
                    title={hasActiveFilters ? 'No results match your filters' : 'No transactions yet'}
                    description={
                        hasActiveFilters
                            ? 'Try adjusting your filters or clearing them to see all transactions.'
                            : 'Use the "+ Add Transaction" button above to record your first income or expense.'
                    }
                    ctaLabel={hasActiveFilters ? 'Clear filters' : '+ Add Transaction'}
                    onCta={hasActiveFilters ? clearFilters : () => setTxModal({ open: true, transaction: null, type: 'EXPENSE' })}
                />
            ) : (
                <div className={refreshing ? 'opacity-60 transition-opacity' : 'transition-opacity'} aria-busy={refreshing}>
                    {loadFailed && (
                        <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm" role="alert">
                            <span className="text-foreground">Couldn't refresh the list.</span>
                            <button type="button" onClick={reload} className="font-semibold text-primary hover:underline">Retry</button>
                        </div>
                    )}

                    {/* Desktop table */}
                    <div className="hidden md:block rounded-2xl border border-border bg-card shadow-card overflow-hidden">
                        <table className="w-full text-sm">
                            <thead className="border-b border-border bg-surface-muted">
                                <tr>
                                    <th className="w-12 pl-5 py-3.5 text-left">
                                        <Checkbox
                                            checked={allPageSelected}
                                            indeterminate={pageSelectedCount > 0}
                                            onToggle={togglePage}
                                            label="Select all on this page"
                                        />
                                    </th>
                                    <th className="px-5 py-3.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                                        <button type="button" onClick={() => handleSort('date')} className="hit-area uppercase tracking-wide hover:text-foreground">
                                            Date <SortIcon column="date" sortBy={sort.by} sortDir={sort.dir} />
                                        </button>
                                    </th>
                                    <th className="px-5 py-3.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wide">Title</th>
                                    <th className="px-5 py-3.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wide">Category</th>
                                    <th className="px-5 py-3.5 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                                        <button type="button" onClick={() => handleSort('amount')} className="hit-area uppercase tracking-wide hover:text-foreground">
                                            Amount <SortIcon column="amount" sortBy={sort.by} sortDir={sort.dir} />
                                        </button>
                                    </th>
                                    <th className="px-5 py-3.5 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wide">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border/50">
                                {rows.map((t, index) => {
                                    const isSelected = selected.has(keyOf(t));
                                    return (
                                        <tr key={t.id} className={`transition-colors group ${isSelected ? 'bg-primary-light/60' : 'hover:bg-muted/30'}`}>
                                            <td className="pl-5 py-3.5">
                                                <Checkbox
                                                    checked={isSelected}
                                                    onToggle={(shiftKey) => toggleRow(t, index, shiftKey)}
                                                    label={`Select ${t.title}`}
                                                />
                                            </td>
                                            <td className="px-5 py-3.5 text-muted-foreground text-xs whitespace-nowrap">{formatDate(t.date)}</td>
                                            <td className="px-5 py-3.5">
                                                <div className="flex items-center gap-2">
                                                    <div className={`h-2 w-2 rounded-full flex-shrink-0 ${t.type === 'INCOME' ? 'bg-income' : 'bg-expense'}`} />
                                                    <span className="font-medium text-foreground">{t.title}</span>
                                                    {t.receipt_path && (
                                                        <button
                                                            onClick={() => openReceipt(t.receipt_path)}
                                                            className="text-muted-foreground hover:text-primary transition-colors"
                                                            title="View the bill"
                                                            aria-label={`View the bill for ${t.title}`}
                                                        >
                                                            <Receipt size={13} />
                                                        </button>
                                                    )}
                                                    {unusualIds.has(keyOf(t)) && <UnusualSpendingBadge />}
                                                    {t.is_recurring && (
                                                        <span className="rounded-full bg-primary-light text-primary px-2 py-0.5 text-[10px] font-medium">Recurring</span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5">
                                                {t.category_name ? (
                                                    <span
                                                        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
                                                        style={{ background: `color-mix(in srgb, ${categoryColor(t.category_name)} 10%, transparent)`, color: categoryColor(t.category_name) }}
                                                    >
                                                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: categoryColor(t.category_name) }} />
                                                        {t.category_name}
                                                    </span>
                                                ) : (
                                                    <span className="text-muted-foreground/40 text-xs">—</span>
                                                )}
                                            </td>
                                            <td className={`amount px-5 py-3.5 text-right font-bold tabular-nums ${t.type === 'INCOME' ? 'text-income' : 'text-expense'}`}>
                                                {t.type === 'INCOME' ? '+' : '−'}{formatCurrency(t.amount)}
                                            </td>
                                            <td className="px-5 py-3.5">
                                                {/* Revealed on hover for mouse users; always visible on touch screens */}
                                                <div className="flex items-center justify-end gap-1 transition-opacity pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-within:opacity-100">
                                                    <button
                                                        onClick={() => setTxModal({ open: true, transaction: t, type: t.type })}
                                                        className={`${iconButton} h-11 w-11 lg:h-7 lg:w-7 hover:bg-muted hover:text-foreground`}
                                                        title="Edit"
                                                        aria-label={`Edit ${t.title}`}
                                                    >
                                                        <Pencil size={13} />
                                                    </button>
                                                    <button
                                                        onClick={() => setDeleteModal({ open: true, id: t.id, title: t.title })}
                                                        className={`${iconButton} h-11 w-11 lg:h-7 lg:w-7 hover:bg-destructive/10 hover:text-destructive`}
                                                        title="Delete"
                                                        aria-label={`Delete ${t.title}`}
                                                    >
                                                        <Trash2 size={13} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Mobile card list: long-press a card to start selecting, then tap to toggle */}
                    <div className="md:hidden space-y-2">
                        {selectionMode && (
                            <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
                                <span>Tap transactions to select them</span>
                                <button type="button" onClick={togglePage} className="min-h-11 px-2 font-semibold text-primary">
                                    {allPageSelected ? 'Unselect page' : 'Select page'}
                                </button>
                            </div>
                        )}
                        {rows.map((t, index) => {
                            const isSelected = selected.has(keyOf(t));
                            return (
                                <div
                                    key={t.id}
                                    {...pressHandlers(t, index)}
                                    aria-selected={selectionMode ? isSelected : undefined}
                                    className={`flex items-start gap-3 rounded-2xl border px-3.5 py-3 transition-colors ${isSelected ? 'border-primary bg-primary-light/60' : 'border-border bg-card'} ${selectionMode ? 'select-none cursor-pointer' : ''}`}
                                >
                                    {selectionMode ? (
                                        <span
                                            role="checkbox"
                                            aria-checked={isSelected}
                                            aria-label={`Select ${t.title}`}
                                            tabIndex={0}
                                            onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggleRow(t, index); } }}
                                            className={`mt-0.5 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl border-2 ${isSelected ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card'}`}
                                        >
                                            {isSelected && <Check size={18} />}
                                        </span>
                                    ) : (
                                        <CategoryIcon name={t.category_name || ''} className="mt-0.5 h-10 w-10 rounded-xl" size={18} />
                                    )}
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-baseline justify-between gap-3">
                                            <p className="font-medium text-foreground text-sm truncate">{t.title}</p>
                                            <span className={`amount text-sm font-bold flex-shrink-0 tabular-nums ${t.type === 'INCOME' ? 'text-income' : 'text-expense'}`}>
                                                {t.type === 'INCOME' ? '+' : '−'}{formatCurrency(t.amount)}
                                            </span>
                                        </div>
                                        <div className="mt-0.5 flex items-center justify-between gap-2">
                                            <p className="text-xs text-muted-foreground truncate">
                                                {formatDate(t.date, 'short')}
                                                {t.category_name && ` · ${t.category_name}`}
                                            </p>
                                            {!selectionMode && (
                                                <div className="-my-2 -mr-2 flex items-center flex-shrink-0">
                                                    {t.receipt_path && (
                                                        <button
                                                            onClick={() => openReceipt(t.receipt_path)}
                                                            className={`${iconButton} h-11 w-11 hover:bg-muted`}
                                                            aria-label={`View the bill for ${t.title}`}
                                                        >
                                                            <Receipt size={15} />
                                                        </button>
                                                    )}
                                                    <button
                                                        onClick={() => setTxModal({ open: true, transaction: t, type: t.type })}
                                                        className={`${iconButton} h-11 w-11 hover:bg-muted`}
                                                        aria-label={`Edit ${t.title}`}
                                                    >
                                                        <Pencil size={15} />
                                                    </button>
                                                    <button
                                                        onClick={() => setDeleteModal({ open: true, id: t.id, title: t.title })}
                                                        className={`${iconButton} h-11 w-11 hover:bg-destructive/10 hover:text-destructive`}
                                                        aria-label={`Delete ${t.title}`}
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                        {unusualIds.has(keyOf(t)) && <div className="mt-1"><UnusualSpendingBadge /></div>}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Pagination */}
                    {totalPages > 1 && (
                        <nav className="mt-4 flex items-center justify-between px-1" aria-label="Pages">
                            <p className="text-xs text-muted-foreground">
                                Page {Math.min(page, totalPages)} of {totalPages} · {matchingCount} results
                            </p>
                            <div className="flex items-center gap-1">
                                <button
                                    onClick={() => update({ page: Math.max(1, page - 1) })}
                                    disabled={page === 1}
                                    aria-label="Previous page"
                                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted disabled:opacity-40 transition-colors"
                                >
                                    <ChevronLeft size={15} />
                                </button>
                                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                    const p = Math.max(1, Math.min(totalPages - 4, page - 2)) + i;
                                    return (
                                        <button
                                            key={p}
                                            onClick={() => update({ page: p })}
                                            aria-current={p === page ? 'page' : undefined}
                                            className={`h-9 w-9 rounded-lg text-xs font-semibold transition-colors ${p === page
                                                ? 'bg-primary text-primary-foreground shadow-sm'
                                                : 'border border-border text-muted-foreground hover:bg-muted'
                                                }`}
                                        >
                                            {p}
                                        </button>
                                    );
                                })}
                                <button
                                    onClick={() => update({ page: Math.min(totalPages, page + 1) })}
                                    disabled={page >= totalPages}
                                    aria-label="Next page"
                                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted disabled:opacity-40 transition-colors"
                                >
                                    <ChevronRight size={15} />
                                </button>
                            </div>
                        </nav>
                    )}
                </div>
            )}

            {/* ── Bulk actions ── */}
            <BulkActionBar
                count={selectedCount}
                total={selectedTotal}
                busy={bulkBusy}
                onChangeCategory={() => setBulkCategoryOpen(true)}
                onExport={exportSelected}
                onDelete={() => setBulkDeleteOpen(true)}
                onClear={clearSelection}
            />

            {/* ── Modals ── */}
            <TransactionModal
                isOpen={txModal.open}
                transaction={txModal.transaction}
                defaultType={txModal.type}
                onClose={() => setTxModal({ open: false, transaction: null, type: 'EXPENSE' })}
                onSuccess={reload}
            />

            <ConfirmModal
                isOpen={deleteModal.open}
                onClose={() => setDeleteModal({ open: false, id: null, title: '' })}
                onConfirm={handleDeleteConfirm}
                isLoading={deleting}
                title="Delete transaction?"
                message={`"${deleteModal.title}" will be permanently removed. This action cannot be undone.`}
                confirmLabel="Delete"
            />

            <ConfirmModal
                isOpen={bulkDeleteOpen}
                onClose={() => setBulkDeleteOpen(false)}
                onConfirm={confirmBulkDelete}
                title={`Delete ${plural(selectedCount, 'transaction')} (${formatCurrency(selectedTotal)})?`}
                message="You'll have a few seconds to undo this."
                confirmLabel="Delete"
            />

            <BulkCategorySheet
                isOpen={bulkCategoryOpen}
                count={selectedCount}
                categories={categories ?? []}
                onClose={() => setBulkCategoryOpen(false)}
                onApply={applyBulkCategory}
            />
        </div>
    );
};

export default Transactions;
