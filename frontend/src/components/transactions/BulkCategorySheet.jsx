import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';

/**
 * Pick one category for every selected transaction. A bottom sheet on phones, a centred
 * dialog on larger screens. Escape or the backdrop closes it.
 */
const BulkCategorySheet = ({ isOpen, count, categories, onClose, onApply }) => {
    const [categoryId, setCategoryId] = useState('');
    const [saving, setSaving] = useState(false);
    const selectRef = useRef(null);

    useEffect(() => {
        if (!isOpen) return undefined;
        setCategoryId('');
        selectRef.current?.focus();
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const apply = async () => {
        setSaving(true);
        try {
            await onApply(categoryId);
        } finally {
            setSaving(false);
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="bulk-category-title">
            <div className="absolute inset-0 bg-scrim" onClick={onClose} />
            <div className="relative z-10 w-full rounded-t-2xl border border-border bg-card p-5 shadow-floating animate-in slide-in-from-bottom-4 duration-200 sm:max-w-sm sm:rounded-2xl sm:zoom-in-95">
                <div className="mb-4 flex items-start justify-between gap-3">
                    <div>
                        <h2 id="bulk-category-title" className="text-base font-semibold text-foreground">Change category</h2>
                        <p className="mt-0.5 text-sm text-muted-foreground">
                            For {count} selected {count === 1 ? 'transaction' : 'transactions'}
                        </p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted">
                        <X size={16} />
                    </button>
                </div>
                <label htmlFor="bulk-category" className="mb-1.5 block text-sm font-medium text-muted-foreground">New category</label>
                <select
                    id="bulk-category"
                    ref={selectRef}
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring/30"
                >
                    <option value="" disabled hidden>Choose a category</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    <option value="none">No category</option>
                </select>
                <div className="mt-5 flex gap-2">
                    <button type="button" onClick={onClose} className="min-h-11 flex-1 rounded-lg border border-border text-sm font-semibold text-foreground hover:bg-muted">
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={apply}
                        disabled={!categoryId || saving}
                        className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
                    >
                        {saving && <Loader2 size={15} className="animate-spin" />} Apply
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default BulkCategorySheet;
