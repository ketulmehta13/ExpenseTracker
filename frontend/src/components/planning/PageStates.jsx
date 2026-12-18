import React from 'react';
import { AlertTriangle, DatabaseZap, Plus, RefreshCw } from 'lucide-react';
import { Skeleton } from '../ui/Skeleton';

/** Page title, subtitle and the page's main action. */
export const PageHeader = ({ title, subtitle, actionLabel, onAction }) => (
    <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
            <h1 className="font-display text-3xl font-bold text-foreground">{title}</h1>
            {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {actionLabel && (
            <button
                type="button"
                onClick={onAction}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover lg:min-h-10"
            >
                <Plus size={16} /> {actionLabel}
            </button>
        )}
    </div>
);

/** Rows of placeholder cards while a list loads. */
export const ListSkeleton = ({ rows = 3 }) => (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
        {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="rounded-2xl border border-border bg-card shadow-card p-4">
                <div className="flex items-center gap-3">
                    <Skeleton className="h-10 w-10 rounded-xl" />
                    <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-1/3" />
                        <Skeleton className="h-3 w-1/2" />
                    </div>
                </div>
            </div>
        ))}
    </div>
);

/** Shown when the database has not had this feature's migration yet. */
export const SetupNeeded = ({ feature }) => (
    <div className="rounded-2xl border border-border bg-card shadow-card px-6 py-12 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <DatabaseZap size={26} />
        </div>
        <h2 className="text-base font-semibold text-foreground">{feature} needs a quick setup</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            The database for this feature hasn&apos;t been created yet. Run the latest migration in the
            Supabase SQL editor, then reload this page.
        </p>
    </div>
);

/** A failed load, with one way out. */
export const LoadError = ({ onRetry, message = "We couldn't load this. Check your connection and try again." }) => (
    <div role="alert" className="rounded-2xl border border-border bg-card shadow-card px-6 py-12 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            <AlertTriangle size={26} />
        </div>
        <h2 className="text-base font-semibold text-foreground">Something went wrong</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{message}</p>
        <button
            type="button"
            onClick={onRetry}
            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted"
        >
            <RefreshCw size={15} /> Retry
        </button>
    </div>
);

/** Icon button for row actions: 44px on phones and tablets, 36px on laptops. */
export const IconButton = ({ label, onClick, children, tone = 'default' }) => (
    <button
        type="button"
        onClick={onClick}
        aria-label={label}
        title={label}
        className={`flex h-11 w-11 items-center justify-center rounded-lg transition-colors lg:h-9 lg:w-9 ${
            tone === 'danger'
                ? 'text-muted-foreground hover:bg-destructive/10 hover:text-destructive'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
        }`}
    >
        {children}
    </button>
);
