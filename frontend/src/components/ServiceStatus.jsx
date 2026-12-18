import React, { useEffect, useRef, useState } from 'react';
import { CloudOff, Loader2, RefreshCw } from 'lucide-react';

const URL_BASE = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
const SLOW_MS = 4000; // show "connecting" when the server takes longer than this
const TIMEOUT_MS = 12000;
const RETRY_MS = [10000, 20000, 30000, 60000];

/** Whether Supabase answers: its auth health endpoint, which needs no session. */
async function ping() {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
        const res = await fetch(`${URL_BASE}/auth/v1/health`, { headers: { apikey: KEY }, signal: ctrl.signal });
        return res.ok;
    } catch {
        return false;
    } finally {
        clearTimeout(timer);
    }
}

/**
 * A banner for when the database can't be reached: a free Supabase project pauses after a
 * week without use and answers slowly, or not at all, until it is running again. The page
 * underneath still renders; this only explains why data doesn't load, and retries on its own.
 */
const ServiceStatus = () => {
    const [state, setState] = useState('ok'); // ok | slow | down
    const [checking, setChecking] = useState(false);
    const checkNow = useRef(() => {});

    useEffect(() => {
        if (!URL_BASE) return undefined;
        let cancelled = false;
        let retryTimer;
        let attempt = 0;

        const check = async () => {
            clearTimeout(retryTimer);
            const slowTimer = setTimeout(() => setState((s) => (s === 'ok' ? 'slow' : s)), SLOW_MS);
            const ok = await ping();
            clearTimeout(slowTimer);
            if (cancelled) return;
            setChecking(false);
            if (ok) {
                attempt = 0;
                setState('ok');
                return;
            }
            setState('down');
            retryTimer = setTimeout(check, RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)]);
            attempt += 1;
        };

        checkNow.current = () => {
            setChecking(true);
            check();
        };
        check();
        window.addEventListener('online', check);
        return () => {
            cancelled = true;
            clearTimeout(retryTimer);
            window.removeEventListener('online', check);
        };
    }, []);

    if (state === 'ok') return null;

    const down = state === 'down';
    return (
        <div
            role="status"
            aria-live="polite"
            className="fixed inset-x-3 bottom-3 z-[60] mx-auto flex max-w-xl items-start gap-3 rounded-lg border border-border bg-card p-3 text-sm shadow-floating sm:bottom-5"
        >
            {down
                ? <CloudOff className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
                : <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-primary" aria-hidden="true" />}
            <div className="min-w-0 flex-1">
                <p className="font-medium text-foreground">
                    {down ? "Can't reach the server right now" : 'Connecting to the server…'}
                </p>
                <p className="mt-0.5 text-muted-foreground">
                    {down
                        ? 'It may be waking up after a quiet spell. Your data is safe, and this page retries on its own.'
                        : 'This can take a few seconds when the server has been idle.'}
                </p>
            </div>
            {down && (
                <button
                    type="button"
                    onClick={() => checkNow.current()}
                    disabled={checking}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 font-medium text-foreground hover:bg-muted disabled:opacity-60 lg:min-h-9"
                >
                    <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
                    Retry
                </button>
            )}
        </div>
    );
};

export default ServiceStatus;
