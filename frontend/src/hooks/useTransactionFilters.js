import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * The Transactions page's filters, sort and page, kept in the URL query string so a view can
 * be shared, bookmarked, and survives a refresh. The URL is the only source of truth.
 *
 *   ?q=chai&type=EXPENSE&cat=12&from=2026-12-01&to=2026-12-31&min=100&max=500&sort=amount&dir=asc&page=2
 */
const PARAM = {
    search: 'q', type: 'type', categoryId: 'cat', from: 'from', to: 'to', min: 'min', max: 'max',
    sortBy: 'sort', sortDir: 'dir', page: 'page',
};

export function useTransactionFilters() {
    const [params, setParams] = useSearchParams();

    const filters = useMemo(() => ({
        search: params.get(PARAM.search) || '',
        type: ['INCOME', 'EXPENSE'].includes(params.get(PARAM.type)) ? params.get(PARAM.type) : '',
        categoryId: params.get(PARAM.categoryId) || '',
        from: params.get(PARAM.from) || '',
        to: params.get(PARAM.to) || '',
        min: params.get(PARAM.min) || '',
        max: params.get(PARAM.max) || '',
    }), [params]);

    const sort = useMemo(() => ({
        by: params.get(PARAM.sortBy) === 'amount' ? 'amount' : 'date',
        dir: params.get(PARAM.sortDir) === 'asc' ? 'asc' : 'desc',
    }), [params]);

    const page = Math.max(1, Number.parseInt(params.get(PARAM.page) || '1', 10) || 1);

    /**
     * Change some values ({ search: 'tea', page: 2 }...). An empty value removes the parameter.
     * Any change other than the page itself goes back to page 1.
     */
    const update = useCallback((changes) => {
        // Start from the live URL, not the last render's: two quick changes (a filter, then a
        // period chip) must not overwrite each other
        setParams(() => {
            const next = new URLSearchParams(window.location.search);
            Object.entries(changes).forEach(([name, value]) => {
                const key = PARAM[name];
                if (!key) return;
                if (value === '' || value == null || (name === 'page' && Number(value) <= 1)) next.delete(key);
                else next.set(key, String(value));
            });
            if (!('page' in changes)) next.delete(PARAM.page);
            return next;
        }, { replace: true });
    }, [setParams]);

    const clear = useCallback(() => {
        setParams(() => {
            const next = new URLSearchParams(window.location.search);
            ['search', 'type', 'categoryId', 'from', 'to', 'min', 'max', 'page'].forEach((name) => next.delete(PARAM[name]));
            return next;
        }, { replace: true });
    }, [setParams]);

    const hasActiveFilters = Object.values(filters).some(Boolean);

    return { filters, sort, page, update, clear, hasActiveFilters };
}
