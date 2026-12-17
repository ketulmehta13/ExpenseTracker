import { useCallback, useEffect, useMemo, useState } from 'react';

/**
 * Runs `loader` (keep it stable with useCallback) and keeps its latest result.
 * Returns { data, error, loading, reload }: `loading` is true only until the first answer,
 * so a reload after a save refreshes the page in place instead of flashing a skeleton.
 * Also reloads when any transaction changes elsewhere in the app.
 */
export function useLoad(loader) {
    const [version, setVersion] = useState(0);
    const token = useMemo(() => ({ loader, version }), [loader, version]);
    const [result, setResult] = useState({ token: null, data: undefined, error: null });

    useEffect(() => {
        let alive = true;
        loader().then(
            (data) => { if (alive) setResult({ token, data, error: null }); },
            (error) => { if (alive) setResult({ token, data: undefined, error }); },
        );
        return () => { alive = false; };
    }, [loader, token]);

    const reload = useCallback(() => setVersion((v) => v + 1), []);

    useEffect(() => {
        window.addEventListener('transaction-updated', reload);
        return () => window.removeEventListener('transaction-updated', reload);
    }, [reload]);

    return {
        data: result.data,
        error: result.error,
        loading: result.token === null,
        reload,
    };
}
