import React from 'react';
import { Download, Tag, Trash2, X } from 'lucide-react';
import { formatCurrency } from '../../lib/formatters';

/**
 * The bar that slides up while transactions are selected:
 * "N selected · Total ₹X · Change category · Export CSV · Delete · Clear".
 * Sits above the phone's bottom tab bar; every button is at least 44px tall on phones.
 */
const BulkActionBar = ({ count, total, onChangeCategory, onExport, onDelete, onClear, busy = false }) => {
    if (!count) return null;
    const button = 'flex min-h-11 sm:min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';
    return (
        <div className="fixed inset-x-0 bottom-20 lg:bottom-6 z-40 flex justify-center px-3 pointer-events-none">
            <div
                role="toolbar"
                aria-label="Bulk actions"
                className="pointer-events-auto w-full max-w-3xl rounded-2xl border border-border bg-card shadow-[0_12px_32px_-12px_rgba(31,31,31,0.35)] animate-in fade-in slide-in-from-bottom-4 duration-200"
            >
                <div className="flex flex-col gap-2 p-2.5 sm:flex-row sm:items-center sm:gap-3 sm:pl-4">
                    <div className="flex items-center justify-between gap-3 sm:justify-start" aria-live="polite">
                        <p className="text-sm text-foreground whitespace-nowrap">
                            <span className="font-semibold">{count} selected</span>
                            <span className="mx-1.5 text-muted-foreground">·</span>
                            <span className="text-muted-foreground">Total </span>
                            <span className="font-semibold tabular-nums">{formatCurrency(total)}</span>
                        </p>
                        <button type="button" onClick={onClear} aria-label="Clear selection" className={`${button} text-muted-foreground hover:bg-muted sm:hidden`}>
                            <X size={16} /> Clear
                        </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 sm:ml-auto sm:flex sm:items-center">
                        <button type="button" onClick={onChangeCategory} disabled={busy} className={`${button} bg-muted text-foreground hover:bg-muted/70`}>
                            <Tag size={15} /> <span className="hidden sm:inline">Change category</span><span className="sm:hidden">Category</span>
                        </button>
                        <button type="button" onClick={onExport} disabled={busy} className={`${button} bg-muted text-foreground hover:bg-muted/70`}>
                            <Download size={15} /> <span className="hidden sm:inline">Export CSV</span><span className="sm:hidden">CSV</span>
                        </button>
                        <button type="button" onClick={onDelete} disabled={busy} className={`${button} bg-destructive text-destructive-foreground hover:opacity-90`}>
                            <Trash2 size={15} /> Delete
                        </button>
                        <button type="button" onClick={onClear} aria-label="Clear selection" className={`${button} hidden text-muted-foreground hover:bg-muted sm:flex`}>
                            <X size={15} /> Clear
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default BulkActionBar;
