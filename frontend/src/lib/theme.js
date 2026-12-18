import { useSyncExternalStore } from 'react';

// Light or dark, saved per device. Without a saved choice the app follows the OS setting.
// index.html applies the class before the first paint, so there is no flash of the wrong theme.
const KEY = 'et-theme';
const listeners = new Set();
const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

export const getTheme = () => {
    const saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return media?.matches ? 'dark' : 'light';
};

export const applyTheme = (theme = getTheme()) => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0a0c10' : '#f8f9fb');
    listeners.forEach((fn) => fn());
};

export const setTheme = (theme) => {
    localStorage.setItem(KEY, theme);
    applyTheme(theme);
};

export const toggleTheme = () => setTheme(getTheme() === 'dark' ? 'light' : 'dark');

media?.addEventListener('change', () => {
    if (!localStorage.getItem(KEY)) applyTheme();
});

const subscribe = (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
};

/** The current theme, re-rendering when it changes. */
export const useTheme = () => useSyncExternalStore(subscribe, getTheme);

/**
 * A theme colour as a plain value, for chart libraries that draw SVG attributes and cannot
 * read CSS variables. Call it during render in a component that uses useTheme(), so the
 * chart redraws with the right colours when the theme changes.
 */
export const cssVar = (name) =>
    getComputedStyle(document.documentElement).getPropertyValue(name.startsWith('--') ? name : `--${name}`).trim();
