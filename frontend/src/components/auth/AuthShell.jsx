import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import logoIcon from '../../assets/logo-icon.webp';
import ThemeToggle from '../ThemeToggle';

/**
 * The frame of the sign-in and sign-up pages: a "Back to home" link and one compact card,
 * centred on the page.
 */
const AuthShell = ({ children }) => (
    <div className="flex min-h-screen items-start justify-center px-5 py-8 sm:items-center sm:py-12">
        {/* Light / dark switch, pinned to the page's top-right corner */}
        <ThemeToggle className="fixed right-3 top-3 z-10 border border-border bg-card shadow-card sm:right-5 sm:top-5" />
        <div className="w-full max-w-[400px]">
            <Link
                to="/"
                className="mb-2 inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
                <ArrowLeft size={16} />
                Back to home
            </Link>

            <div className="rounded-2xl border border-border bg-card px-6 py-7 shadow-card sm:px-8 sm:py-8">
                {children}
            </div>

        </div>
    </div>
);

/** The card's heading: a title and a short line about what signing in gives you. */
export const AuthHeader = ({ title, subtitle }) => (
    <div className="mb-6">
        <Link to="/" className="mb-4 inline-flex min-h-11 items-center gap-2" aria-label="Expense Tracker home">
            <img src={logoIcon} alt="" className="h-8 w-8 rounded-lg object-contain" />
            <span className="font-display text-base font-bold tracking-tight text-foreground">Expense Tracker</span>
        </Link>
        <h2 className="font-display text-2xl font-bold leading-tight text-foreground">{title}</h2>
        <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{subtitle}</p>
    </div>
);

export default AuthShell;
