import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';

export const inputClass =
    'w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-ring focus:ring-2 focus:ring-ring/30';

/** A labelled form field; `error` shows under it. */
export const Field = ({ id, label, error, hint, children }) => {
    const noteId = error || hint ? `${id}-note` : undefined;
    // The field itself says when it's wrong, and screen readers read the message with it
    const control = React.isValidElement(children)
        ? React.cloneElement(children, {
            'aria-invalid': error ? true : undefined,
            'aria-describedby': noteId,
            className: `${children.props.className || ''}${error ? ' border-destructive focus:border-destructive focus:ring-destructive/30' : ''}`,
        })
        : children;
    return (
        <div>
            <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-muted-foreground">{label}</label>
            {control}
            {hint && !error && <p id={noteId} className="mt-1 text-xs text-muted-foreground">{hint}</p>}
            {error && <p id={noteId} role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
        </div>
    );
};

/**
 * A form dialog: a bottom sheet on phones, a centred card on larger screens. Escape or the
 * backdrop closes it; the first field gets focus.
 */
const Sheet = ({ isOpen, title, description, onClose, onSubmit, submitLabel = 'Save', saving = false, children }) => {
    const panelRef = useRef(null);
    // Pages pass a new onClose on every render. Reading it from a ref keeps the effect below
    // to opening only: before, each keystroke re-ran it and focus jumped back to the first field.
    const onCloseRef = useRef(onClose);
    useEffect(() => { onCloseRef.current = onClose; });

    useEffect(() => {
        if (!isOpen) return undefined;
        const first = panelRef.current?.querySelector('input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea');
        first?.focus();
        const onKey = (e) => { if (e.key === 'Escape') onCloseRef.current(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [isOpen]);

    if (!isOpen) return null;

    return createPortal(
        <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
            <div className="absolute inset-0 bg-scrim" onClick={onClose} />
            <form
                ref={panelRef}
                noValidate
                onSubmit={(e) => { e.preventDefault(); onSubmit(); }}
                className="relative z-10 max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl border border-border bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-floating animate-in slide-in-from-bottom-4 duration-200 sm:max-w-md sm:rounded-2xl sm:zoom-in-95"
            >
                <div className="mb-4 flex items-start justify-between gap-3">
                    <div>
                        <h2 id="sheet-title" className="text-base font-semibold text-foreground">{title}</h2>
                        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted">
                        <X size={16} />
                    </button>
                </div>
                <div className="space-y-4">{children}</div>
                <div className="mt-5 flex gap-2">
                    <button type="button" onClick={onClose} className="min-h-11 flex-1 rounded-lg border border-border text-sm font-semibold text-foreground hover:bg-muted">
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={saving}
                        className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
                    >
                        {saving && <Loader2 size={15} className="animate-spin" />} {submitLabel}
                    </button>
                </div>
            </form>
        </div>,
        document.body,
    );
};

export default Sheet;
