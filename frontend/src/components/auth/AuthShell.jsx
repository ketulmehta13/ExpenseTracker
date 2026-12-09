import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import logoIcon from '../../assets/logo-icon.webp';

/**
 * The frame of the sign-in and sign-up pages: one centred column on every screen size, with
 * the logo on top, the form in a card from tablet width up, and the same soft green glow as
 * the home page behind it.
 */
const AuthShell = ({ children }) => (
    <div className="relative min-h-screen overflow-hidden bg-background">
        <div className="pointer-events-none absolute -top-48 -left-40 h-[30rem] w-[30rem] rounded-full bg-primary/10 blur-[120px]" />
        <div className="pointer-events-none absolute -bottom-48 -right-40 h-[30rem] w-[30rem] rounded-full bg-emerald-400/10 blur-[120px]" />

        <Link
            to="/"
            className="absolute left-4 top-4 z-10 inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground sm:left-8 sm:top-6"
        >
            <ArrowLeft size={16} />
            Back to home
        </Link>

        <div className="relative flex min-h-screen flex-col items-center justify-center px-5 pb-10 pt-16 sm:py-10">
            <Link to="/" className="mb-7 flex flex-col items-center gap-3" aria-label="Expense Tracker home">
                <img src={logoIcon} alt="" className="h-12 w-12 rounded-2xl object-contain shadow-md shadow-primary/20" />
                <span className="font-display text-xl font-bold text-foreground">Expense Tracker</span>
            </Link>

            <div className="flex w-full max-w-md justify-center sm:rounded-3xl sm:border sm:border-border sm:bg-card sm:px-8 sm:py-9 sm:shadow-xl sm:shadow-primary/5">
                {children}
            </div>

            <p className="mt-8 text-xs text-muted-foreground">© 2026 Expense Tracker by Ketul Mehta</p>
        </div>
    </div>
);

export default AuthShell;
