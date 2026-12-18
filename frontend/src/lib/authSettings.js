/**
 * Supabase Auth's public settings: which sign-in providers are switched on in the dashboard.
 * The Google button shows only when Google is enabled there, so the app never offers a
 * sign-in method that would end on an error page. Fetched once per page load.
 *
 * The request can take seconds on a cold start, so the last answer is remembered in the browser
 * and the button shows at once; it only disappears if Google turns out to be switched off.
 */
let settingsPromise = null;
const CACHE_KEY = 'et-google-auth';

/** The last known answer: true unless this browser has seen Google switched off. */
export const googleLikelyEnabled = () => {
    try { return localStorage.getItem(CACHE_KEY) !== 'off'; } catch { return true; }
};

export function getAuthSettings() {
    if (!settingsPromise) {
        const url = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
        settingsPromise = fetch(`${url}/auth/v1/settings`, {
            headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY || '' },
        })
            .then((response) => (response.ok ? response.json() : null))
            .catch(() => null)
            .then((settings) => {
                // No answer (offline, timeout): keep what we knew rather than hiding the button
                if (!settings) return { google: googleLikelyEnabled() };
                const google = Boolean(settings.external?.google);
                try { localStorage.setItem(CACHE_KEY, google ? 'on' : 'off'); } catch {/* private mode */}
                return { google };
            });
    }
    return settingsPromise;
}
