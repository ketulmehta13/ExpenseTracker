import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import logoIcon from '../../assets/logo-icon.webp';

/**
 * The frame of the sign-in and sign-up pages: a "Back to home" link and one compact card,
 * centred on the page. On phones the card loses its border and fills the width.
 */
const AuthShell = ({ children }) => (
    <div className="flex min-h-screen items-start justify-center bg-background px-5 py-8 sm:items-center sm:py-12">
        <div className="w-full max-w-[440px]">
            <Link
                to="/"
                className="mb-4 inline-flex items-center gap-2 rounded-md py-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
                <ArrowLeft size={16} />
                Back to home
            </Link>

            <div className="sm:rounded-2xl sm:border sm:border-border sm:bg-card sm:px-10 sm:py-9 sm:shadow-[0_1px_3px_rgba(31,31,31,0.06)]">
                {children}
            </div>

            <p className="mt-6 text-center text-xs text-muted-foreground">© 2026 Expense Tracker by Ketul Mehta</p>
        </div>
    </div>
);

/** The card's heading: the logo beside the title and a one-line subtitle. */
export const AuthHeader = ({ title, subtitle }) => (
    <div className="mb-7 flex items-center gap-3.5">
        <Link to="/" aria-label="Expense Tracker home" className="flex-shrink-0">
            <img src={logoIcon} alt="" className="h-11 w-11 rounded-xl object-contain" />
        </Link>
        <div className="min-w-0">
            <h2 className="font-display text-[1.75rem] font-bold leading-tight text-foreground">{title}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>
        </div>
    </div>
);

export default AuthShell;
