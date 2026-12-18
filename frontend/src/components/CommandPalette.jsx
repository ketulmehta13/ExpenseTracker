import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
    ArrowRight, BarChart3, CalendarClock, LayoutDashboard, Moon, PiggyBank, ReceiptText, ScanLine, Search,
    Settings, Sun, Tag, Target, TrendingDown, TrendingUp, Wallet,
} from 'lucide-react';
import { toggleTheme, useTheme } from '../lib/theme';
import { ML_ENABLED } from '../lib/features';

const PAGES = [
    ['Dashboard', '/dashboard', LayoutDashboard, 'home overview'],
    ['Transactions', '/dashboard/transactions', ReceiptText, 'history list'],
    ['Reports', '/dashboard/analytics', BarChart3, 'analytics charts'],
    ['Budgets', '/dashboard/budgets', PiggyBank, 'limits'],
    ['Recurring', '/dashboard/recurring', CalendarClock, 'bills subscriptions rent'],
    ['Goals', '/dashboard/goals', Target, 'savings'],
    ['Accounts', '/dashboard/accounts', Wallet, 'wallets cash upi card bank balance'],
    ['Categories', '/dashboard/categories', Tag, ''],
    ['Settings', '/dashboard/settings', Settings, 'profile account budget password'],
];

/**
 * Ctrl/Cmd+K: add an expense or income, search transactions, jump to a page or switch theme,
 * from anywhere in the app. Arrow keys move, Enter runs, Escape closes.
 */
const CommandPalette = ({ onAdd, onScan }) => {
    const navigate = useNavigate();
    const theme = useTheme();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const inputRef = useRef(null);
    const restoreFocus = useRef(null);

    useEffect(() => {
        const show = () => {
            restoreFocus.current = document.activeElement;
            setQuery('');
            setActive(0);
            setOpen(true);
        };
        const onKey = (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                if (open) setOpen(false);
                else show();
            }
        };
        document.addEventListener('keydown', onKey);
        window.addEventListener('open-command-palette', show);
        return () => {
            document.removeEventListener('keydown', onKey);
            window.removeEventListener('open-command-palette', show);
        };
    }, [open]);

    useEffect(() => {
        if (open) inputRef.current?.focus();
        else restoreFocus.current?.focus?.();
    }, [open]);

    const items = useMemo(() => {
        const q = query.trim().toLowerCase();
        const all = [
            { id: 'add-expense', group: 'Actions', label: 'Add expense', icon: TrendingDown, keywords: 'new spend', run: () => onAdd('EXPENSE') },
            { id: 'add-income', group: 'Actions', label: 'Add income', icon: TrendingUp, keywords: 'new salary earn', run: () => onAdd('INCOME') },
            ...(ML_ENABLED ? [{ id: 'scan', group: 'Actions', label: 'Scan a bill', icon: ScanLine, keywords: 'receipt photo', run: onScan }] : []),
            {
                id: 'theme',
                group: 'Actions',
                label: theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
                icon: theme === 'dark' ? Sun : Moon,
                keywords: 'theme dark light mode appearance',
                run: toggleTheme,
            },
            ...PAGES.map(([label, path, icon, keywords]) => ({
                id: path, group: 'Go to', label, icon, keywords, run: () => navigate(path),
            })),
        ];
        const matches = q ? all.filter((i) => `${i.label} ${i.keywords}`.toLowerCase().includes(q)) : all;
        if (!q) return matches;
        return [
            {
                id: 'search', group: 'Search', label: `Search transactions for “${query.trim()}”`, icon: Search,
                run: () => navigate(`/dashboard/transactions?q=${encodeURIComponent(query.trim())}`),
            },
            ...matches,
        ];
    }, [query, theme, onAdd, onScan, navigate]);

    if (!open) return null;

    const current = Math.min(active, items.length - 1);
    const runItem = (item) => {
        setOpen(false);
        item.run();
    };

    const onInputKey = (e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setActive((current + 1) % items.length); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((current - 1 + items.length) % items.length); }
        else if (e.key === 'Enter' && items[current]) { e.preventDefault(); runItem(items[current]); }
        else if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
    };

    return createPortal(
        <div className="fixed inset-0 z-[70] flex items-start justify-center p-3 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Command palette">
            <div className="absolute inset-0 bg-scrim" onClick={() => setOpen(false)} />
            <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-border bg-popover shadow-floating animate-in fade-in zoom-in-95 duration-150">
                <div className="flex items-center gap-2.5 border-b border-border px-4">
                    <Search size={17} className="flex-shrink-0 text-muted-foreground" aria-hidden="true" />
                    <input
                        ref={inputRef}
                        value={query}
                        onChange={(e) => { setQuery(e.target.value); setActive(0); }}
                        onKeyDown={onInputKey}
                        placeholder="Type a command or search transactions…"
                        role="combobox"
                        aria-expanded="true"
                        aria-controls="command-list"
                        aria-activedescendant={items[current] ? `cmd-${current}` : undefined}
                        aria-label="Command"
                        className="h-14 flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
                    />
                    <kbd className="hidden rounded border border-border px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground sm:inline">Esc</kbd>
                </div>
                <ul id="command-list" role="listbox" aria-label="Commands" className="max-h-[50vh] overflow-y-auto p-2">
                    {items.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">No matching commands</li>}
                    {items.map((item, index) => {
                        const Icon = item.icon;
                        const header = index === 0 || items[index - 1].group !== item.group ? item.group : null;
                        return (
                            <React.Fragment key={item.id}>
                                {header && <li role="presentation" className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{header}</li>}
                                <li
                                    id={`cmd-${index}`}
                                    role="option"
                                    aria-selected={index === current}
                                    onMouseMove={() => setActive(index)}
                                    onClick={() => runItem(item)}
                                    className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm ${index === current ? 'bg-primary/10 text-primary' : 'text-foreground'}`}
                                >
                                    <Icon size={16} className="flex-shrink-0" aria-hidden="true" />
                                    <span className="flex-1 truncate">{item.label}</span>
                                    {index === current && <ArrowRight size={14} aria-hidden="true" />}
                                </li>
                            </React.Fragment>
                        );
                    })}
                </ul>
            </div>
        </div>,
        document.body,
    );
};

export default CommandPalette;
